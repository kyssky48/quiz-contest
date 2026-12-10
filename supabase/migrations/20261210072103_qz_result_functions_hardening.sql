-- 생성: 2026-12-10 16:19 (KST)
-- Task 7 보강: security-reviewer 전체 검토(2026-12-10)와 그 재현에서 받아들인 것
--   1. 정답 공개 시각 뒤의 제출이 정상 제출(점수, 순위표)이 될 수 있음: 응시 시작 시각을 그대로 두고 대회 시각만
--      공개 뒤로 옮긴 상태에서 publishable 키로 재현함(「제출, 1점」, 순위표에 오름). 정상 흐름에서는 응시가 종료 전에만
--      시작되고 시작 뒤에는 대회 시각을 바꿀 수 없어 생기지 않지만, DB가 직접 지키게 함
--      → 「시작 뒤 5분 초과」 또는 「정답 공개 시각(종료 + 5분) 이후」면 지각
--   2. qz_update_contest와 qz_private.lock_own_contest가 주인 확인 전에 남의 대회 행을 잠금(코드로 확인).
--      남이 거절될 요청을 반복하면 그 대회의 응시 시작(FOR SHARE)을 잠깐 막을 수 있음
--      → 잠금 없이 주인부터 확인한 뒤 FOR NO KEY UPDATE로 잠금. qz_update_contest는 lock_own_contest를 씀
--   3. 「시작 시각은 지금 이후」를 잠금 대기 전 시각(now())으로 비교함(코드로 확인) → clock_timestamp()

-- ---------------------------------------------------------------
-- 1. lock_own_contest: 잠금 없이 있음·주인을 먼저 확인하고, 그 뒤에 잠근다
-- ---------------------------------------------------------------

create or replace function qz_private.lock_own_contest(p_contest_id uuid, p_uid uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_setter  uuid;
  v_contest public.qz_contests%rowtype;
begin
  -- 주인은 바뀌지 않으므로 잠그기 전에 확인한다: 남의 대회 행은 잠그지 않는다
  select setter_id into v_setter from public.qz_contests where id = p_contest_id;
  if not found then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;
  if v_setter <> p_uid then
    raise exception 'QZ_NOT_OWNER: 그 대회의 출제자만 할 수 있음';
  end if;

  -- 행을 지우거나 키를 바꾸지 않으므로 FOR NO KEY UPDATE. 응시 시작(FOR SHARE)과는 차례로 실행된다
  select * into v_contest from public.qz_contests where id = p_contest_id for no key update;
  if not found then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;
  -- 잠금을 기다리는 동안 시작 시각이 지났을 수 있으므로 지금 벽시계로 비교한다
  if clock_timestamp() >= v_contest.starts_at then
    raise exception 'QZ_STARTED: 시작한 대회는 바꿀 수 없음';
  end if;
end;
$$;

revoke execute on function qz_private.lock_own_contest(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- 2. check_contest_input: 「시작 시각은 지금 이후」를 잠금 뒤의 벽시계로
-- ---------------------------------------------------------------

create or replace function qz_private.check_contest_input(p_title text, p_starts_at timestamptz, p_ends_at timestamptz)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_title text := qz_private.trim_space(p_title);
begin
  if v_title is null or char_length(v_title) not between 1 and 100 then
    raise exception 'QZ_INVALID: 대회 이름은 1~100자여야 함';
  end if;
  if qz_private.has_bidi(v_title) then
    raise exception 'QZ_INVALID: 대회 이름에 방향 제어 문자를 쓸 수 없음';
  end if;
  if p_starts_at is null or p_ends_at is null then
    raise exception 'QZ_INVALID: 시작 시각과 종료 시각이 필요함';
  end if;
  -- R-CON-3: 시작 시각은 지금(서버 시각) 이후. 잠금을 기다린 뒤에도 맞게 트랜잭션 시작 시각이 아닌 벽시계로
  if p_starts_at <= clock_timestamp() then
    raise exception 'QZ_TIME: 시작 시각은 지금 이후여야 함';
  end if;
  -- R-CON-4: 길이 6분 이상 24시간 이하
  if p_ends_at - p_starts_at not between interval '6 minutes' and interval '24 hours' then
    raise exception 'QZ_TIME: 대회 길이는 6분 이상 24시간 이하여야 함';
  end if;
  return v_title;
end;
$$;

revoke execute on function qz_private.check_contest_input(text, timestamptz, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- 3. qz_update_contest: 공통 잠금(lock_own_contest)을 쓴다
-- ---------------------------------------------------------------

create or replace function public.qz_update_contest(p_id uuid, p_title text, p_starts_at timestamptz, p_ends_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := qz_private.require_user();
  v_title text;
begin
  -- 있음 → 주인(잠금 없이) → 잠금 → 시작 전(잠근 뒤의 벽시계)
  perform qz_private.lock_own_contest(p_id, v_uid);

  v_title := qz_private.check_contest_input(p_title, p_starts_at, p_ends_at);

  update public.qz_contests
  set title = v_title, starts_at = p_starts_at, ends_at = p_ends_at
  where id = p_id;
end;
$$;

-- ---------------------------------------------------------------
-- 4. qz_submit_attempt: 정답 공개 시각 이후의 제출은 지각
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
  v_ends_at timestamptz;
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

  select c.ends_at into v_ends_at from public.qz_contests c where c.id = v_attempt.contest_id;

  -- 제출 시각과 지각은 서버 시각으로. 시작 뒤 정확히 5분까지는 정상(R-SUB-1·4).
  -- 정답 공개 시각(종료 + 5분, R-MY-1) 이후의 제출도 지각: 정답이 공개된 뒤에는 정상 제출이 생기지 않는다
  v_now  := clock_timestamp();
  v_late := v_now > v_attempt.started_at + interval '5 minutes'
            or v_now >= v_ends_at + interval '5 minutes';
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
  public.qz_update_contest(uuid, text, timestamptz, timestamptz),
  public.qz_submit_attempt(uuid, jsonb)
from public, anon, authenticated;

grant execute on function
  public.qz_update_contest(uuid, text, timestamptz, timestamptz),
  public.qz_submit_attempt(uuid, jsonb)
to authenticated;
