-- 생성: 2026-12-08 22:52 (KST)
-- Task 4: 역할 선택과 대회 함수. DESIGN 4.3절
-- 공통: security definer, search_path = '', 첫 줄에서 auth.uid() 확인(읽기 함수 overview는 외부인도 부름)
-- 거절: raise exception 'QZ_<코드>: 설명'. 서버는 코드를 보고 「막힘: …」 글로 바꾼다(DESIGN 5.4절)
-- 실행 권한: public, anon, authenticated에서 모두 회수한 뒤 필요한 역할에만 다시 준다

-- ---------------------------------------------------------------
-- 내부 도우미(qz_private: Data API에 노출하지 않음)
-- ---------------------------------------------------------------

-- 앞뒤의 공백류(탭, 줄바꿈, NBSP, 전각 공백 U+3000, 폭 없는 공백 등)를 지운다. Task 3 제약의 「보이는 글자」와 같은 문자 묶음
create function qz_private.trim_space(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    p,
    '^[[:space:]  ᠎ -​    　﻿]+|[[:space:]  ᠎ -​    　﻿]+$',
    '',
    'g'
  )
$$;

-- 대회 입력 검사(개최와 수정이 함께 씀). 앞뒤 공백을 지운 제목을 돌려준다
create function qz_private.check_contest_input(p_title text, p_starts_at timestamptz, p_ends_at timestamptz)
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
  if p_starts_at is null or p_ends_at is null then
    raise exception 'QZ_INVALID: 시작 시각과 종료 시각이 필요함';
  end if;
  -- R-CON-3: 시작 시각은 지금(서버 시각) 이후
  if p_starts_at <= now() then
    raise exception 'QZ_TIME: 시작 시각은 지금 이후여야 함';
  end if;
  -- R-CON-4: 길이 6분 이상 24시간 이하
  if p_ends_at - p_starts_at not between interval '6 minutes' and interval '24 hours' then
    raise exception 'QZ_TIME: 대회 길이는 6분 이상 24시간 이하여야 함';
  end if;
  return v_title;
end;
$$;

revoke execute on function qz_private.trim_space(text) from public, anon, authenticated;
revoke execute on function qz_private.check_contest_input(text, timestamptz, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- qz_choose_role: 역할은 한 번만 정한다(R-ROLE-2·3, A-06)
-- ---------------------------------------------------------------

create function public.qz_choose_role(p_role text, p_display_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_name text := qz_private.trim_space(p_display_name);
begin
  if v_uid is null then
    raise exception 'QZ_AUTH: 로그인이 필요함';
  end if;
  if exists (select 1 from public.qz_profiles where user_id = v_uid) then
    raise exception 'QZ_ALREADY: 역할을 이미 정했음';
  end if;
  if p_role is null or p_role not in ('setter', 'player') then
    raise exception 'QZ_INVALID: 역할은 setter 또는 player여야 함';
  end if;
  if v_name is null or char_length(v_name) not between 1 and 30 then
    raise exception 'QZ_INVALID: 표시 이름은 1~30자여야 함';
  end if;

  insert into public.qz_profiles (user_id, display_name, role) values (v_uid, v_name, p_role);
exception
  -- 두 요청이 동시에 와도 둘째는 기본 키에 걸린다
  when unique_violation then
    raise exception 'QZ_ALREADY: 역할을 이미 정했음';
end;
$$;

-- ---------------------------------------------------------------
-- qz_create_contest: 출제자만, setter_id는 부른 사람(R-CON-1·3·4, A-16·20)
-- ---------------------------------------------------------------

create function public.qz_create_contest(p_title text, p_starts_at timestamptz, p_ends_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_title text;
  v_id    uuid;
begin
  if v_uid is null then
    raise exception 'QZ_AUTH: 로그인이 필요함';
  end if;
  if not exists (select 1 from public.qz_profiles where user_id = v_uid and role = 'setter') then
    raise exception 'QZ_ROLE: 출제자만 대회를 개최할 수 있음';
  end if;

  v_title := qz_private.check_contest_input(p_title, p_starts_at, p_ends_at);

  insert into public.qz_contests (setter_id, title, starts_at, ends_at)
  values (v_uid, v_title, p_starts_at, p_ends_at)
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------
-- qz_update_contest: 그 대회 출제자, 시작 전에만(R-CON-7, A-17·18)
-- ---------------------------------------------------------------

create function public.qz_update_contest(p_id uuid, p_title text, p_starts_at timestamptz, p_ends_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_contest public.qz_contests%rowtype;
  v_title   text;
begin
  if v_uid is null then
    raise exception 'QZ_AUTH: 로그인이 필요함';
  end if;

  -- 수정과 시작 시각 검사 사이에 다른 요청이 끼지 않게 잠근다
  select * into v_contest from public.qz_contests where id = p_id for update;
  if not found then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;
  if v_contest.setter_id <> v_uid then
    raise exception 'QZ_NOT_OWNER: 그 대회의 출제자만 고칠 수 있음';
  end if;
  if now() >= v_contest.starts_at then
    raise exception 'QZ_STARTED: 시작한 대회는 고칠 수 없음';
  end if;

  v_title := qz_private.check_contest_input(p_title, p_starts_at, p_ends_at);

  update public.qz_contests
  set title = v_title, starts_at = p_starts_at, ends_at = p_ends_at
  where id = p_id;
end;
$$;

-- ---------------------------------------------------------------
-- qz_save_source: 그 대회 출제자, 시작 전에만. 있으면 덮어씀(R-Q-4, A-17·18)
-- ---------------------------------------------------------------

create function public.qz_save_source(p_contest_id uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_contest public.qz_contests%rowtype;
begin
  if v_uid is null then
    raise exception 'QZ_AUTH: 로그인이 필요함';
  end if;

  select * into v_contest from public.qz_contests where id = p_contest_id for update;
  if not found then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;
  if v_contest.setter_id <> v_uid then
    raise exception 'QZ_NOT_OWNER: 그 대회의 출제자만 자료를 저장할 수 있음';
  end if;
  if now() >= v_contest.starts_at then
    raise exception 'QZ_STARTED: 시작한 대회의 자료는 고칠 수 없음';
  end if;
  -- 빈 글('')은 자료를 비우는 것으로 허용한다
  if p_text is null or char_length(p_text) > 20000 then
    raise exception 'QZ_INVALID: 자료는 20,000자 이하여야 함';
  end if;

  insert into public.qz_contest_sources (contest_id, source_text, updated_at)
  values (p_contest_id, p_text, now())
  on conflict (contest_id) do update
    set source_text = excluded.source_text, updated_at = excluded.updated_at;
end;
$$;

-- ---------------------------------------------------------------
-- qz_contest_overview: 대회 화면에 필요한 공개 정보와 「나」의 상태(R-CON-6, R-ATT-1)
-- 정답, 자료, 남의 응시는 돌려주지 않는다
-- ---------------------------------------------------------------

create function public.qz_contest_overview(p_contest_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();  -- 외부인이면 null
  v_contest record;
  v_attempt jsonb;
begin
  select c.id, c.title, c.starts_at, c.ends_at, c.setter_id, p.display_name as setter_name
  into v_contest
  from public.qz_contests c
  join public.qz_profiles p on p.user_id = c.setter_id
  where c.id = p_contest_id;
  if not found then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;

  if v_uid is not null then
    select jsonb_build_object(
             'id', a.id,
             'status', case
                         when a.submitted_at is null then 'in_progress'
                         when a.is_late then 'late'
                         else 'submitted'
                       end)
    into v_attempt
    from public.qz_attempts a
    where a.contest_id = p_contest_id and a.player_id = v_uid;
  end if;

  return jsonb_build_object(
    'id', v_contest.id,
    'title', v_contest.title,
    'starts_at', v_contest.starts_at,
    'ends_at', v_contest.ends_at,
    'reveal_at', v_contest.ends_at + interval '5 minutes',  -- 정답 공개 시각(R-MY-1)
    'server_now', now(),
    'setter_name', v_contest.setter_name,
    'approved_count', (select count(*) from public.qz_questions q where q.contest_id = p_contest_id and q.approved),
    'is_setter', coalesce(v_uid = v_contest.setter_id, false),
    'my_attempt', v_attempt
  );
end;
$$;

-- ---------------------------------------------------------------
-- 실행 권한
-- ---------------------------------------------------------------

revoke execute on function
  public.qz_choose_role(text, text),
  public.qz_create_contest(text, timestamptz, timestamptz),
  public.qz_update_contest(uuid, text, timestamptz, timestamptz),
  public.qz_save_source(uuid, text),
  public.qz_contest_overview(uuid)
from public, anon, authenticated;

grant execute on function
  public.qz_choose_role(text, text),
  public.qz_create_contest(text, timestamptz, timestamptz),
  public.qz_update_contest(uuid, text, timestamptz, timestamptz),
  public.qz_save_source(uuid, text)
to authenticated;

grant execute on function public.qz_contest_overview(uuid) to anon, authenticated;
