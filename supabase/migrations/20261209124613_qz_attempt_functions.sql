-- 생성: 2026-12-09 21:44 (KST)
-- Task 6: 응시, 응답, 제출, 화면 이탈 함수. DESIGN 4.3절, PRD R-ATT, R-SUB, R-LEAVE-1, 공고 보충 1번
-- 공통: security definer, search_path = '', 첫 줄 qz_private.require_user()(익명 사용자 거절).
--       시각은 잠금을 얻은 뒤의 서버 벽시계(clock_timestamp())로 정한다(R-SUB-2, A-11·29)
-- 응시 화면 읽기·답 저장은 시각을 검사하지 않는다: 제한 시간·종료 시각이 지나도 미제출이면 문항이 보이고
-- 답을 저장할 수 있어야 함(보충 1번, R-SUB-10). 제출은 언제든 접수하되 5분이 지났으면 지각(0점)

-- ---------------------------------------------------------------
-- 1. 내부 도우미
-- ---------------------------------------------------------------

-- 자기 응시를 잠가 돌려준다. 남의 응시 행은 잠그지 않도록 주인을 먼저 확인한다
create function qz_private.lock_own_attempt(p_attempt_id uuid, p_uid uuid)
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
  return v_attempt;
end;
$$;

revoke execute on function qz_private.lock_own_attempt(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- 2. qz_start_attempt: 응시 시작(R-ATT-2·3·5, A-12~15)
-- ---------------------------------------------------------------

create function public.qz_start_attempt(p_contest_id uuid)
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

  -- 문항 저장·승인(qz_private.lock_own_contest의 FOR NO KEY UPDATE)과 차례로 실행되게 FOR SHARE로 잡는다.
  -- 그래서 시작 직전에 들어온 문항 변경이 끝난 뒤의 승인 문항으로 응시가 만들어진다(Task 5 보안 검토)
  select * into v_contest from public.qz_contests where id = p_contest_id for share;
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
-- 3. qz_attempt_view: 자기 응시의 문항(정답 없음, R-ATT-4·5·7·8, A-02·04·31)
-- ---------------------------------------------------------------

create function public.qz_attempt_view(p_attempt_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := qz_private.require_user();
  v_attempt public.qz_attempts%rowtype;
begin
  select * into v_attempt from public.qz_attempts where id = p_attempt_id;
  if not found then
    raise exception 'QZ_NOT_FOUND: 응시가 없음';
  end if;
  if v_attempt.player_id <> v_uid then
    raise exception 'QZ_NOT_OWNER: 자기 응시만 볼 수 있음';
  end if;

  -- correct_choice는 읽지도 돌려주지도 않는다. 선택지의 no는 섞기 전 번호(답을 저장할 때 그대로 보냄)
  return jsonb_build_object(
    'attempt_id', v_attempt.id,
    'contest_id', v_attempt.contest_id,
    'started_at', v_attempt.started_at,
    'deadline_at', v_attempt.started_at + interval '5 minutes',
    'server_now', now(),
    'submitted', v_attempt.submitted_at is not null,
    'leave_count', v_attempt.leave_count,
    'questions', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'question_id', q.id,
                 'body', q.body,
                 'choices', (
                   select jsonb_agg(jsonb_build_object('no', c.n::int, 'text', q.choices[c.n::int]) order by c.pos)
                   from jsonb_array_elements(v_attempt.choice_orders -> (q.id::text)) with ordinality as c(n, pos)
                 ),
                 'my_choice', r.choice
               )
               order by o.pos)
      from unnest(v_attempt.question_order) with ordinality as o(question_id, pos)
      join public.qz_questions q on q.id = o.question_id
      left join public.qz_responses r on r.attempt_id = v_attempt.id and r.question_id = q.id
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------
-- 4. qz_save_response: 고른 답 저장(R-ATT-4, R-SUB-9, A-09·22). 시각은 검사하지 않는다(보충 1번)
-- ---------------------------------------------------------------

create function public.qz_save_response(p_attempt_id uuid, p_question_id uuid, p_choice int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := qz_private.require_user();
  v_attempt public.qz_attempts%rowtype;
begin
  v_attempt := qz_private.lock_own_attempt(p_attempt_id, v_uid);
  if v_attempt.submitted_at is not null then
    raise exception 'QZ_SUBMITTED: 제출한 응시의 답은 고칠 수 없음';
  end if;
  -- 이 응시에 나온 문항(그 대회의 승인 문항)만
  if p_question_id is null or not (p_question_id = any (v_attempt.question_order)) then
    raise exception 'QZ_INVALID: 이 응시의 문항이 아님';
  end if;
  if p_choice is null or p_choice not between 1 and 4 then
    raise exception 'QZ_INVALID: 선택은 1~4여야 함';
  end if;

  insert into public.qz_responses (attempt_id, question_id, choice, updated_at)
  values (p_attempt_id, p_question_id, p_choice, now())
  on conflict (attempt_id, question_id) do update
    set choice = excluded.choice, updated_at = excluded.updated_at;
end;
$$;

-- ---------------------------------------------------------------
-- 5. qz_submit_attempt: 제출과 채점(R-SUB-1~10, A-08~11·22·29)
-- ---------------------------------------------------------------

create function public.qz_submit_attempt(p_attempt_id uuid, p_answers jsonb)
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

-- ---------------------------------------------------------------
-- 6. qz_record_leave: 화면 이탈 횟수 1 늘림(R-LEAVE-1, A-23). 줄이는 함수는 없다
-- ---------------------------------------------------------------

create function public.qz_record_leave(p_attempt_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := qz_private.require_user();
  v_attempt public.qz_attempts%rowtype;
  v_count   int;
begin
  v_attempt := qz_private.lock_own_attempt(p_attempt_id, v_uid);
  if v_attempt.submitted_at is not null then
    raise exception 'QZ_SUBMITTED: 제출한 응시임';
  end if;

  update public.qz_attempts
  set leave_count = leave_count + 1
  where id = p_attempt_id
  returning leave_count into v_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------
-- 7. 실행 권한
-- ---------------------------------------------------------------

revoke execute on function
  public.qz_start_attempt(uuid),
  public.qz_attempt_view(uuid),
  public.qz_save_response(uuid, uuid, int),
  public.qz_submit_attempt(uuid, jsonb),
  public.qz_record_leave(uuid)
from public, anon, authenticated;

grant execute on function
  public.qz_start_attempt(uuid),
  public.qz_attempt_view(uuid),
  public.qz_save_response(uuid, uuid, int),
  public.qz_submit_attempt(uuid, jsonb),
  public.qz_record_leave(uuid)
to authenticated;
