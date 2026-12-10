-- 생성: 2026-12-10 00:43 (KST)
-- Task 7: 내 답안, 순위표, 응시 목록 함수. DESIGN 4.3절, PRD R-MY, R-LB, R-LEAVE-4, A-01~05·28·30
-- 공통: security definer, search_path = ''. 필요한 열만 돌려준다(이메일, 남의 응시 id, 공개 전 정답 없음)
-- 정답 공개 시각 = 종료 시각 + 5분(R-MY-1). 시각은 DB의 now()

-- ---------------------------------------------------------------
-- 1. qz_my_result: 내 응시의 점수와 답안. 정답은 공개 시각 뒤에만(R-MY-1~5, A-01·02·04)
--    미제출 응시는 공개 뒤에도 문항 행과 정답을 돌려주지 않는다(Task 7 결정: 답안은 제출한 뒤에 보는 것)
-- ---------------------------------------------------------------

create function public.qz_my_result(p_contest_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := qz_private.require_user();
  v_ends_at  timestamptz;
  v_attempt  public.qz_attempts%rowtype;
  v_revealed boolean;
begin
  select ends_at into v_ends_at from public.qz_contests where id = p_contest_id;
  if not found then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;

  select * into v_attempt from public.qz_attempts where contest_id = p_contest_id and player_id = v_uid;
  if not found then
    return null;  -- 이 대회에 응시하지 않음(출제자 포함)
  end if;

  v_revealed := now() >= v_ends_at + interval '5 minutes';

  if v_attempt.submitted_at is null then
    return jsonb_build_object('status', 'in_progress', 'score', null, 'revealed', v_revealed, 'rows', '[]'::jsonb);
  end if;

  -- 행은 응시 화면에서 본 문항 순서. 공개 전에는 correct_choice 키 자체를 넣지 않는다
  return jsonb_build_object(
    'status', case when v_attempt.is_late then 'late' else 'submitted' end,
    'score', v_attempt.score,
    'revealed', v_revealed,
    'rows', coalesce((
      select jsonb_agg(
               jsonb_build_object(
                 'question_id', q.id,
                 'body', q.body,
                 'my_choice', case when r.choice is null then null
                                   else jsonb_build_object('no', r.choice, 'text', q.choices[r.choice]) end
               )
               || case when v_revealed
                       then jsonb_build_object('correct_choice',
                              jsonb_build_object('no', q.correct_choice, 'text', q.choices[q.correct_choice]))
                       else '{}'::jsonb end
               order by o.pos)
      from unnest(v_attempt.question_order) with ordinality as o(question_id, pos)
      join public.qz_questions q on q.id = o.question_id
      left join public.qz_responses r on r.attempt_id = v_attempt.id and r.question_id = q.id
    ), '[]'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------
-- 2. qz_leaderboard: 제한 시간 안에 제출한 응시만, 순위·이름·점수·걸린 시간(R-LB-1~6, A-05·28)
-- ---------------------------------------------------------------

create function public.qz_leaderboard(p_contest_id uuid)
returns table (rank int, display_name text, score int, elapsed int)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not exists (select 1 from public.qz_contests where id = p_contest_id) then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;

  -- 걸린 시간은 초 단위, 소수점 아래 버림(R-SUB-8). 점수와 걸린 시간이 모두 같으면 같은 순위, 다음은 건너뜀(R-LB-4)
  return query
  select (rank() over (order by a.score desc, e.elapsed asc))::int,
         pr.display_name,
         a.score::int,
         e.elapsed
  from public.qz_attempts a
  join public.qz_profiles pr on pr.user_id = a.player_id
  cross join lateral (select floor(extract(epoch from a.submitted_at - a.started_at))::int as elapsed) e
  where a.contest_id = p_contest_id
    and a.submitted_at is not null
    and not a.is_late
  order by 1, 2;
end;
$$;

-- ---------------------------------------------------------------
-- 3. qz_contest_attempts: 그 대회의 출제자에게만 응시 목록과 화면 이탈 횟수(R-LEAVE-4, A-03)
-- ---------------------------------------------------------------

create function public.qz_contest_attempts(p_contest_id uuid)
returns table (
  attempt_id   uuid,
  display_name text,
  started_at   timestamptz,
  submitted_at timestamptz,
  is_late      boolean,
  score        int,
  leave_count  int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid    uuid := qz_private.require_user();
  v_setter uuid;
begin
  select setter_id into v_setter from public.qz_contests where id = p_contest_id;
  if not found then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;
  if v_setter <> v_uid then
    raise exception 'QZ_NOT_OWNER: 그 대회의 출제자만 응시 목록을 볼 수 있음';
  end if;

  return query
  select a.id, pr.display_name, a.started_at, a.submitted_at, a.is_late, a.score::int, a.leave_count
  from public.qz_attempts a
  join public.qz_profiles pr on pr.user_id = a.player_id
  where a.contest_id = p_contest_id
  order by a.started_at, pr.display_name;
end;
$$;

-- ---------------------------------------------------------------
-- 4. 실행 권한
-- ---------------------------------------------------------------

revoke execute on function
  public.qz_my_result(uuid),
  public.qz_leaderboard(uuid),
  public.qz_contest_attempts(uuid)
from public, anon, authenticated;

grant execute on function public.qz_my_result(uuid), public.qz_contest_attempts(uuid) to authenticated;
-- 순위표는 외부인도 본다(R-LB-6)
grant execute on function public.qz_leaderboard(uuid) to anon, authenticated;
