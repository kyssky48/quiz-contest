-- 생성: 2026-12-09 10:14 (KST)
-- Task 4 보강: security-reviewer 지적(2026-12-08) 가운데 받아들인 것
--   1. 보이지 않는 글자(한글 채움 U+3164·U+115F·U+1160·U+FFA0, 점자 공백 U+2800, U+200C·U+200D·U+2060,
--      방향 제어 문자)만으로 된 이름·제목이 통과함 → 직접 재현함. 글자 묶음을 넓히고,
--      표시 이름과 대회 이름에는 방향 제어 문자를 아예 받지 않음
--   2. 익명 로그인 사용자도 authenticated라서 쓰기 함수를 부를 수 있음(지금 설정은 꺼짐을 확인함, 설정과 상관없이 막음)
--   3. 잠금을 기다린 뒤 트랜잭션 시작 시각(now())으로 「시작했나」를 판단함 → 잠근 뒤 clock_timestamp()로 비교
--
-- 보이지 않는 글자 묶음(이 파일의 정규식 모두 같음):
--   [:space:], U+00A0, U+115F, U+1160, U+1680, U+180E, U+2000~200F, U+2028~202F, U+205F~206F,
--   U+2800, U+3000, U+3164, U+FEFF, U+FFA0
-- 방향 제어 문자: U+200E, U+200F, U+202A~202E, U+2066~2069

-- ---------------------------------------------------------------
-- 1. 테이블 제약(Task 3)의 글자 묶음을 넓힘
-- ---------------------------------------------------------------

alter table public.qz_profiles drop constraint qz_profiles_display_name_check;
alter table public.qz_profiles add constraint qz_profiles_display_name_check check (
  char_length(display_name) between 1 and 30
  and display_name ~ '[^[:space:] ᅟᅠ ᠎ -‏ -  -⁯⠀　ㅤ﻿ﾠ]'
  and display_name !~ '[‎‏‪-‮⁦-⁩]'
);

alter table public.qz_contests drop constraint qz_contests_title_check;
alter table public.qz_contests add constraint qz_contests_title_check check (
  char_length(title) between 1 and 100
  and title ~ '[^[:space:] ᅟᅠ ᠎ -‏ -  -⁯⠀　ㅤ﻿ﾠ]'
  and title !~ '[‎‏‪-‮⁦-⁩]'
);

alter table public.qz_questions drop constraint qz_questions_body_check;
alter table public.qz_questions add constraint qz_questions_body_check check (
  char_length(body) between 1 and 500
  and body ~ '[^[:space:] ᅟᅠ ᠎ -‏ -  -⁯⠀　ㅤ﻿ﾠ]'
);

alter table public.qz_questions drop constraint qz_questions_choices;
alter table public.qz_questions add constraint qz_questions_choices check (
  coalesce(
    cardinality(choices) = 4
    and array_ndims(choices) = 1
    and array_lower(choices, 1) = 1
    and array_position(choices, null) is null
    and char_length(choices[1]) between 1 and 200
    and char_length(choices[2]) between 1 and 200
    and char_length(choices[3]) between 1 and 200
    and char_length(choices[4]) between 1 and 200
    and choices[1] ~ '[^[:space:] ᅟᅠ ᠎ -‏ -  -⁯⠀　ㅤ﻿ﾠ]'
    and choices[2] ~ '[^[:space:] ᅟᅠ ᠎ -‏ -  -⁯⠀　ㅤ﻿ﾠ]'
    and choices[3] ~ '[^[:space:] ᅟᅠ ᠎ -‏ -  -⁯⠀　ㅤ﻿ﾠ]'
    and choices[4] ~ '[^[:space:] ᅟᅠ ᠎ -‏ -  -⁯⠀　ㅤ﻿ﾠ]',
    false
  )
);

-- ---------------------------------------------------------------
-- 2. 내부 도우미
-- ---------------------------------------------------------------

create or replace function qz_private.trim_space(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    p,
    '^[[:space:] ᅟᅠ ᠎ -‏ -  -⁯⠀　ㅤ﻿ﾠ]+|[[:space:] ᅟᅠ ᠎ -‏ -  -⁯⠀　ㅤ﻿ﾠ]+$',
    '',
    'g'
  )
$$;

-- 쓰기 함수의 첫 줄: 로그인했고 익명 사용자가 아님을 확인하고 사용자 id를 돌려준다
create function qz_private.require_user()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'QZ_AUTH: 로그인이 필요함';
  end if;
  if coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'QZ_AUTH: 익명 사용자는 쓸 수 없음';
  end if;
  return v_uid;
end;
$$;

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
  if v_title ~ '[‎‏‪-‮⁦-⁩]' then
    raise exception 'QZ_INVALID: 대회 이름에 방향 제어 문자를 쓸 수 없음';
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
revoke execute on function qz_private.require_user() from public, anon, authenticated;
revoke execute on function qz_private.check_contest_input(text, timestamptz, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- 3. 쓰기 함수: require_user()로 로그인 검사, 표시 이름의 방향 제어 문자 거절,
--    수정·자료 저장은 잠근 뒤 clock_timestamp()로 시작 여부 판단
-- ---------------------------------------------------------------

create or replace function public.qz_choose_role(p_role text, p_display_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := qz_private.require_user();
  v_name text := qz_private.trim_space(p_display_name);
begin
  if exists (select 1 from public.qz_profiles where user_id = v_uid) then
    raise exception 'QZ_ALREADY: 역할을 이미 정했음';
  end if;
  if p_role is null or p_role not in ('setter', 'player') then
    raise exception 'QZ_INVALID: 역할은 setter 또는 player여야 함';
  end if;
  if v_name is null or char_length(v_name) not between 1 and 30 then
    raise exception 'QZ_INVALID: 표시 이름은 1~30자여야 함';
  end if;
  if v_name ~ '[‎‏‪-‮⁦-⁩]' then
    raise exception 'QZ_INVALID: 표시 이름에 방향 제어 문자를 쓸 수 없음';
  end if;

  insert into public.qz_profiles (user_id, display_name, role) values (v_uid, v_name, p_role);
exception
  -- 두 요청이 동시에 와도 둘째는 기본 키에 걸린다
  when unique_violation then
    raise exception 'QZ_ALREADY: 역할을 이미 정했음';
end;
$$;

create or replace function public.qz_create_contest(p_title text, p_starts_at timestamptz, p_ends_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := qz_private.require_user();
  v_title text;
  v_id    uuid;
begin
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

create or replace function public.qz_update_contest(p_id uuid, p_title text, p_starts_at timestamptz, p_ends_at timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := qz_private.require_user();
  v_contest public.qz_contests%rowtype;
  v_title   text;
begin
  -- 수정과 시작 시각 검사 사이에 다른 요청이 끼지 않게 잠근다
  select * into v_contest from public.qz_contests where id = p_id for update;
  if not found then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;
  if v_contest.setter_id <> v_uid then
    raise exception 'QZ_NOT_OWNER: 그 대회의 출제자만 고칠 수 있음';
  end if;
  -- 잠금을 기다리는 동안 시작 시각이 지났을 수 있으므로 지금 벽시계로 비교한다
  if clock_timestamp() >= v_contest.starts_at then
    raise exception 'QZ_STARTED: 시작한 대회는 고칠 수 없음';
  end if;

  v_title := qz_private.check_contest_input(p_title, p_starts_at, p_ends_at);

  update public.qz_contests
  set title = v_title, starts_at = p_starts_at, ends_at = p_ends_at
  where id = p_id;
end;
$$;

create or replace function public.qz_save_source(p_contest_id uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := qz_private.require_user();
  v_contest public.qz_contests%rowtype;
begin
  select * into v_contest from public.qz_contests where id = p_contest_id for update;
  if not found then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;
  if v_contest.setter_id <> v_uid then
    raise exception 'QZ_NOT_OWNER: 그 대회의 출제자만 자료를 저장할 수 있음';
  end if;
  if clock_timestamp() >= v_contest.starts_at then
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

-- create or replace는 권한을 그대로 두지만, 같은 상태를 다시 적어 둔다
revoke execute on function
  public.qz_choose_role(text, text),
  public.qz_create_contest(text, timestamptz, timestamptz),
  public.qz_update_contest(uuid, text, timestamptz, timestamptz),
  public.qz_save_source(uuid, text)
from public, anon, authenticated;

grant execute on function
  public.qz_choose_role(text, text),
  public.qz_create_contest(text, timestamptz, timestamptz),
  public.qz_update_contest(uuid, text, timestamptz, timestamptz),
  public.qz_save_source(uuid, text)
to authenticated;
