-- 생성: 2026-12-09 21:57 (KST)
-- Task 6 보강: security-reviewer 지적(2026-12-09) 가운데 받아들인 것
--   1. 대소문자만 다른 같은 문항 id 두 개로 제출하면 QZ_INVALID가 아니라 원시 오류 21000이 남(publishable 키로 재현함)
--      → uuid로 바꾼 문항 id가 겹치면 QZ_INVALID
--   2. qz_start_attempt가 시각·중복 검사보다 먼저 대회 행을 FOR SHARE로 잡아, 응시자 누구나 시작 전 대회의 행을
--      잠가 출제자의 문항 저장을 늦출 수 있음(잠금 순서는 코드로 확인, 지연 정도는 재현하지 않음)
--      → 잠그기 전에 잠금 없이 열림 여부와 이미 응시했는지를 먼저 검사하고, 잠근 뒤 다시 검사
--   3. lock_own_attempt가 잠금 조회 결과가 없는 경우를 검사하지 않음 → QZ_NOT_FOUND

-- ---------------------------------------------------------------
-- 1. lock_own_attempt: 잠금 조회 결과가 없으면 거절
-- ---------------------------------------------------------------

create or replace function qz_private.lock_own_attempt(p_attempt_id uuid, p_uid uuid)
returns public.qz_attempts
language plpgsql
set search_path = ''
as $$
declare
  v_player  uuid;
  v_attempt public.qz_attempts%rowtype;
begin
  select player_id into v_player from public.qz_attempts where id = p_attempt_id;
  if not found then
    raise exception 'QZ_NOT_FOUND: 응시가 없음';
  end if;
  if v_player <> p_uid then
    raise exception 'QZ_NOT_OWNER: 자기 응시만 할 수 있음';
  end if;
  -- 답 저장, 제출, 이탈 기록이 서로 차례로 실행되게 한다(행을 지우거나 키를 바꾸지 않으므로 NO KEY UPDATE)
  select * into v_attempt from public.qz_attempts where id = p_attempt_id for no key update;
  -- 주인 확인과 잠금 사이에 행이 지워졌으면(secret 키로만 가능) 빈 값을 돌려주지 않는다
  if not found then
    raise exception 'QZ_NOT_FOUND: 응시가 없음';
  end if;
  return v_attempt;
end;
$$;

revoke execute on function qz_private.lock_own_attempt(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- 2. qz_start_attempt: 잠그기 전에 잠금 없이 먼저 거절할 수 있는 것은 거절
-- ---------------------------------------------------------------

create or replace function public.qz_start_attempt(p_contest_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid           uuid := qz_private.require_user();
  v_contest       public.qz_contests%rowtype;
  v_now           timestamptz;
  v_order         uuid[];
  v_choice_orders jsonb := '{}';
  v_q             uuid;
  v_id            uuid;
begin
  if not exists (select 1 from public.qz_profiles where user_id = v_uid and role = 'player') then
    raise exception 'QZ_ROLE: 응시자만 응시할 수 있음';
  end if;

  -- 먼저 잠금 없이 검사한다: 시작 전·종료 뒤 대회와 이미 응시한 대회는 행을 잠그지 않고 끝낸다
  select * into v_contest from public.qz_contests where id = p_contest_id;
  if not found then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;
  if v_contest.setter_id = v_uid then
    raise exception 'QZ_ROLE: 자기 대회에는 응시할 수 없음';
  end if;
  v_now := clock_timestamp();
  if v_now < v_contest.starts_at or v_now >= v_contest.ends_at then
    raise exception 'QZ_NOT_OPEN: 진행 중인 대회가 아님';
  end if;
  if exists (select 1 from public.qz_attempts where contest_id = p_contest_id and player_id = v_uid) then
    raise exception 'QZ_ALREADY: 이 대회에 이미 응시했음';
  end if;

  -- 문항 저장·승인(qz_private.lock_own_contest의 FOR NO KEY UPDATE)과 차례로 실행되게 FOR SHARE로 잡고,
  -- 잠근 뒤의 값과 시각으로 다시 검사한다(잠금을 기다리는 동안 대회 시각이 바뀌었을 수 있음)
  select * into v_contest from public.qz_contests where id = p_contest_id for share;
  if not found then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;
  v_now := clock_timestamp();
  if v_now < v_contest.starts_at or v_now >= v_contest.ends_at then
    raise exception 'QZ_NOT_OPEN: 진행 중인 대회가 아님';
  end if;

  -- 승인 문항을 무작위 순서로
  select array_agg(q.id order by random())
  into v_order
  from public.qz_questions q
  where q.contest_id = p_contest_id and q.approved;
  if coalesce(cardinality(v_order), 0) not between 5 and 20 then
    raise exception 'QZ_QUESTION_COUNT: 승인한 문항이 5~20개인 대회만 응시할 수 있음';
  end if;

  -- 문항마다 선택지 번호 [1,2,3,4]를 따로 섞는다(반복마다 질의를 새로 실행)
  foreach v_q in array v_order loop
    v_choice_orders := v_choice_orders
      || jsonb_build_object(v_q::text, (select jsonb_agg(n order by random()) from generate_series(1, 4) as n));
  end loop;

  insert into public.qz_attempts (contest_id, player_id, started_at, question_order, choice_orders)
  values (p_contest_id, v_uid, v_now, v_order, v_choice_orders)
  returning id into v_id;
  return v_id;
exception
  -- 같은 응시자가 동시에 두 번 시작하면 둘째는 unique (contest_id, player_id)에 걸린다(A-12)
  when unique_violation then
    raise exception 'QZ_ALREADY: 이 대회에 이미 응시했음';
end;
$$;

-- ---------------------------------------------------------------
-- 3. qz_submit_attempt: uuid로 바꾼 문항 id가 겹치면 거절
-- ---------------------------------------------------------------

create or replace function public.qz_submit_attempt(p_attempt_id uuid, p_answers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := qz_private.require_user();
  v_attempt public.qz_attempts%rowtype;
  v_key     text;
  v_value   jsonb;
  v_now     timestamptz;
  v_late    boolean;
  v_score   int;
begin
  -- 행을 잠가 두 번 제출(동시 포함)과 제출 뒤 답 저장을 막는다(A-09·10)
  v_attempt := qz_private.lock_own_attempt(p_attempt_id, v_uid);
  if v_attempt.submitted_at is not null then
    raise exception 'QZ_SUBMITTED: 이미 제출했음';
  end if;

  -- 답안 형식: {"<이 응시의 문항 id>": 1~4 정수}. 하나라도 틀리면 전체를 거절하고 아무것도 저장하지 않는다
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'QZ_INVALID: 답안은 {문항 id: 선택} 객체여야 함';
  end if;
  for v_key, v_value in select e.key, e.value from jsonb_each(p_answers) as e loop
    if v_key !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
       or not (v_key::uuid = any (v_attempt.question_order)) then
      raise exception 'QZ_INVALID: 이 응시의 문항이 아닌 답이 있음';
    end if;
    if jsonb_typeof(v_value) <> 'number' or v_value::numeric not in (1, 2, 3, 4) then
      raise exception 'QZ_INVALID: 선택은 1~4 정수여야 함';
    end if;
  end loop;
  -- jsonb는 대소문자만 다른 키를 다른 키로 보지만 uuid로는 같은 문항이다
  if (select count(distinct e.key::uuid) from jsonb_each(p_answers) as e)
     <> (select count(*) from jsonb_each(p_answers)) then
    raise exception 'QZ_INVALID: 같은 문항의 답이 두 번 들어 있음';
  end if;

  insert into public.qz_responses (attempt_id, question_id, choice, updated_at)
  select p_attempt_id, e.key::uuid, (e.value::numeric)::smallint, now()
  from jsonb_each(p_answers) as e
  on conflict (attempt_id, question_id) do update
    set choice = excluded.choice, updated_at = excluded.updated_at;

  -- 제출 시각과 지각은 서버 시각으로. 시작 뒤 정확히 5분까지는 정상(R-SUB-1·4)
  v_now  := clock_timestamp();
  v_late := v_now > v_attempt.started_at + interval '5 minutes';
  if v_late then
    v_score := 0;
  else
    -- 점수 = 맞힌 문항 수. 미리 저장한 답도 들어간다(R-SUB-7)
    select count(*) into v_score
    from public.qz_responses r
    join public.qz_questions q on q.id = r.question_id
    where r.attempt_id = p_attempt_id
      and r.question_id = any (v_attempt.question_order)
      and r.choice = q.correct_choice;
  end if;

  update public.qz_attempts
  set submitted_at = v_now, is_late = v_late, score = v_score
  where id = p_attempt_id;

  return jsonb_build_object('status', case when v_late then 'late' else 'submitted' end, 'score', v_score);
end;
$$;

-- create or replace는 권한을 그대로 두지만, 같은 상태를 다시 적어 둔다
revoke execute on function
  public.qz_start_attempt(uuid),
  public.qz_submit_attempt(uuid, jsonb)
from public, anon, authenticated;

grant execute on function
  public.qz_start_attempt(uuid),
  public.qz_submit_attempt(uuid, jsonb)
to authenticated;
