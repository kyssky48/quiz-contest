-- 생성: 2026-12-09 11:01 (KST)
-- Task 5 보강: security-reviewer 지적(2026-12-09) 가운데 직접 재현하고 받아들인 것
--   1. (라) 가운데에 폭 없는 글자·NBSP·이중 공백을 넣거나 풀어 쓴 자모(NFD)로 쓰면 같아 보이는 선택지가 중복 검사를 지남
--   2. (가) 최상급 낱말을 보이지 않는 글자로 쪼개거나 풀어 쓴 자모로 쓰면 판단 기준 없이 승인됨
--   3. (가)·(다) 판단 기준과 출처를 글자 묶음에 없는 보이지 않는 글자(U+00AD 등) 하나로 「채움」.
--      본문·선택지도 그런 글자뿐이면 테이블 제약을 지남
--   4. (나) 근거로 자료의 한 글자만 넣어도 통과함 → 공백을 뺀 5자 미만이면 evidence_too_short(사용자 결정)
--   5. 본문·선택지에 방향 제어 문자를 넣으면 다른 값처럼 보이게 할 수 있음 → 저장할 때 거절
--   6. 주인 확인 전에 남의 대회 행을 FOR UPDATE로 잠가, 응시 시작(외래 키 검사)을 잠깐 막을 수 있음
--      → FOR NO KEY UPDATE(외래 키 검사의 FOR KEY SHARE와 충돌하지 않음)
--
-- 보이지 않는 글자 묶음(이 파일의 정규식 모두 같음, 앞 마이그레이션의 묶음에 더함):
--   [:space:], U+00A0, U+00AD, U+034F, U+061C, U+115F, U+1160, U+1680, U+17B4, U+17B5, U+180B~180F,
--   U+2000~200F, U+2028~202F, U+205F~206F, U+2800, U+3000, U+3164, U+FE00~FE0F, U+FEFF, U+FFA0,
--   U+1BCA0~1BCA3, U+E0000~E007F
-- 방향 제어 문자: U+061C, U+200E, U+200F, U+202A~202E, U+2066~2069

-- ---------------------------------------------------------------
-- 1. 테이블 제약의 글자 묶음을 넓힘
-- ---------------------------------------------------------------

alter table public.qz_profiles drop constraint qz_profiles_display_name_check;
alter table public.qz_profiles add constraint qz_profiles_display_name_check check (
  char_length(display_name) between 1 and 30
  and display_name ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'
  and display_name !~ '[؜‎‏‪-‮⁦-⁩]'
);

alter table public.qz_contests drop constraint qz_contests_title_check;
alter table public.qz_contests add constraint qz_contests_title_check check (
  char_length(title) between 1 and 100
  and title ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'
  and title !~ '[؜‎‏‪-‮⁦-⁩]'
);

alter table public.qz_questions drop constraint qz_questions_body_check;
alter table public.qz_questions add constraint qz_questions_body_check check (
  char_length(body) between 1 and 500
  and body ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'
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
    and choices[1] ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'
    and choices[2] ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'
    and choices[3] ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'
    and choices[4] ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]',
    false
  )
);

-- ---------------------------------------------------------------
-- 2. 내부 도우미
-- ---------------------------------------------------------------

-- 앞뒤의 보이지 않는 글자를 지운다(넓힌 묶음)
create or replace function qz_private.trim_space(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(
    p,
    '^[[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]+|[[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]+$',
    '',
    'g'
  )
$$;

-- 방향 제어 문자가 들어 있는가(null이면 null)
create function qz_private.has_bidi(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p ~ '[؜‎‏‪-‮⁦-⁩]'
$$;

-- 승인 조건 비교용 표준형: 폭 없는 글자·형식 문자를 지우고, NFC로 합치고(풀어 쓴 자모 → 완성형),
-- 연속된 공백류를 공백 하나로 줄이고 앞뒤를 지운다.
-- NFC는 모양이 같은 글자만 합치므로 전각 숫자 등 모양이 다른 글자는 그대로 다르게 본다(DESIGN 4.4절 (나))
create function qz_private.canon(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      normalize(
        regexp_replace(
          coalesce(p, ''),
          '[­͏؜ᅟᅠ឴឵᠋-᠏​-‏‪-‮⁠-⁯ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]',
          '',
          'g'
        ),
        NFC
      ),
      '[[:space:]   -     ⠀　]+',
      ' ',
      'g'
    ),
    ' '
  )
$$;

-- 대회 잠금: 행을 지우거나 키를 바꾸지 않으므로 FOR NO KEY UPDATE.
-- 외래 키 검사(FOR KEY SHARE)와 충돌하지 않고, Task 6 응시 시작의 FOR SHARE와는 충돌해 차례로 실행된다
create or replace function qz_private.lock_own_contest(p_contest_id uuid, p_uid uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_contest public.qz_contests%rowtype;
begin
  select * into v_contest from public.qz_contests where id = p_contest_id for no key update;
  if not found then
    raise exception 'QZ_NOT_FOUND: 대회가 없음';
  end if;
  if v_contest.setter_id <> p_uid then
    raise exception 'QZ_NOT_OWNER: 그 대회의 출제자만 할 수 있음';
  end if;
  -- 잠금을 기다리는 동안 시작 시각이 지났을 수 있으므로 지금 벽시계로 비교한다
  if clock_timestamp() >= v_contest.starts_at then
    raise exception 'QZ_STARTED: 시작한 대회의 문항과 자료는 바꿀 수 없음';
  end if;
end;
$$;

-- 승인 조건 검사(R-APP-2, DESIGN 4.4절). 모든 비교를 canon()으로 한다
create or replace function qz_private.question_problems(p_question_id uuid)
returns text[]
language plpgsql
stable
set search_path = ''
as $$
declare
  v_q        public.qz_questions%rowtype;
  v_source   text;
  v_evidence text;
  v_problems text[] := '{}';
begin
  select * into v_q from public.qz_questions where id = p_question_id;
  if not found then
    raise exception 'QZ_NOT_FOUND: 문항이 없음';
  end if;

  -- (가) 본문이나 선택지 하나에 최상급 표현이 있으면 판단 기준이 있어야 함
  if exists (
       select 1 from unnest(array[v_q.body] || v_q.choices) as t(s)
       where qz_private.canon(t.s) ~ '(가장|최초|최고|제일|최대|최소)'
     )
     and qz_private.canon(v_q.criterion) = '' then
    v_problems := array_append(v_problems, 'superlative_without_criterion');
  end if;

  -- (나) 근거 문장이 있고, 공백을 뺀 5자 이상이며, 자료에 그대로 들어 있어야 함
  v_evidence := qz_private.canon(v_q.evidence);
  if v_evidence = '' then
    v_problems := array_append(v_problems, 'evidence_missing');
  elsif char_length(replace(v_evidence, ' ', '')) < 5 then
    v_problems := array_append(v_problems, 'evidence_too_short');
  else
    select s.source_text into v_source from public.qz_contest_sources s where s.contest_id = v_q.contest_id;
    -- like 대신 strpos: 근거의 %, _가 와일드카드로 해석되지 않게
    if v_source is null or strpos(qz_private.canon(v_source), v_evidence) = 0 then
      v_problems := array_append(v_problems, 'evidence_not_in_source');
    end if;
  end if;

  -- (다) 근거의 출처
  if qz_private.canon(v_q.evidence_source) = '' then
    v_problems := array_append(v_problems, 'evidence_source_missing');
  end if;

  -- (라) 표준형으로 바꾼 선택지 4개가 서로 달라야 함
  if (select count(distinct qz_private.canon(c)) from unnest(v_q.choices) as c) < 4 then
    v_problems := array_append(v_problems, 'duplicate_choices');
  end if;

  return v_problems;
end;
$$;

-- canon()으로 바꿨으므로 더 쓰지 않는다
drop function qz_private.normalize_space(text);

-- 대회 이름 검사: 방향 제어 문자 묶음에 U+061C를 더함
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

revoke execute on function qz_private.has_bidi(text) from public, anon, authenticated;
revoke execute on function qz_private.canon(text) from public, anon, authenticated;
revoke execute on function qz_private.trim_space(text) from public, anon, authenticated;
revoke execute on function qz_private.lock_own_contest(uuid, uuid) from public, anon, authenticated;
revoke execute on function qz_private.question_problems(uuid) from public, anon, authenticated;
revoke execute on function qz_private.check_contest_input(text, timestamptz, timestamptz) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- 3. 공개 함수
-- ---------------------------------------------------------------

-- 표시 이름 검사: 방향 제어 문자 묶음에 U+061C를 더함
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
  if qz_private.has_bidi(v_name) then
    raise exception 'QZ_INVALID: 표시 이름에 방향 제어 문자를 쓸 수 없음';
  end if;

  insert into public.qz_profiles (user_id, display_name, role) values (v_uid, v_name, p_role);
exception
  -- 두 요청이 동시에 와도 둘째는 기본 키에 걸린다
  when unique_violation then
    raise exception 'QZ_ALREADY: 역할을 이미 정했음';
end;
$$;

-- 문항 저장: 본문·선택지·기준·근거·출처의 방향 제어 문자를 거절(앞뒤 손질 전의 원래 값으로 검사)
create or replace function public.qz_save_question(
  p_contest_id uuid,
  p_question_id uuid,
  p_body text,
  p_choices text[],
  p_correct int,
  p_criterion text,
  p_evidence text,
  p_evidence_source text,
  p_origin text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := qz_private.require_user();
  v_body      text := qz_private.trim_space(p_body);
  v_criterion text := coalesce(qz_private.trim_space(p_criterion), '');
  v_evidence  text := coalesce(qz_private.trim_space(p_evidence), '');
  v_ev_source text := coalesce(qz_private.trim_space(p_evidence_source), '');
  v_origin    text := coalesce(p_origin, 'manual');
  v_choices   text[];
  v_id        uuid;
begin
  perform qz_private.lock_own_contest(p_contest_id, v_uid);

  if v_body is null or char_length(v_body) not between 1 and 500 then
    raise exception 'QZ_INVALID: 문항 본문은 1~500자여야 함';
  end if;
  if p_choices is null or array_ndims(p_choices) <> 1 or cardinality(p_choices) <> 4 then
    raise exception 'QZ_INVALID: 선택지는 4개여야 함';
  end if;
  select array_agg(qz_private.trim_space(t.c) order by t.ord)
  into v_choices
  from unnest(p_choices) with ordinality as t(c, ord);
  if exists (select 1 from unnest(v_choices) as c where c is null or char_length(c) not between 1 and 200) then
    raise exception 'QZ_INVALID: 선택지는 각각 1~200자여야 함';
  end if;
  if coalesce(qz_private.has_bidi(p_body), false)
     or coalesce(qz_private.has_bidi(p_criterion), false)
     or coalesce(qz_private.has_bidi(p_evidence), false)
     or coalesce(qz_private.has_bidi(p_evidence_source), false)
     or exists (select 1 from unnest(p_choices) as c where qz_private.has_bidi(c)) then
    raise exception 'QZ_INVALID: 문항에 방향 제어 문자를 쓸 수 없음';
  end if;
  if p_correct is null or p_correct not between 1 and 4 then
    raise exception 'QZ_INVALID: 정답 번호는 1~4여야 함';
  end if;
  if v_origin not in ('manual', 'ai') then
    raise exception 'QZ_INVALID: origin은 manual 또는 ai여야 함';
  end if;
  if char_length(v_criterion) > 500 or char_length(v_ev_source) > 500 or char_length(v_evidence) > 20000 then
    raise exception 'QZ_INVALID: 판단 기준·출처는 500자, 근거 문장은 20,000자 이하여야 함';
  end if;

  if p_question_id is null then
    -- 새 문항은 언제나 초안(R-Q-3)
    insert into public.qz_questions
      (contest_id, body, choices, correct_choice, approved, criterion, evidence, evidence_source, origin)
    values
      (p_contest_id, v_body, v_choices, p_correct, false, v_criterion, v_evidence, v_ev_source, v_origin)
    returning id into v_id;
  else
    -- 고치면 승인을 되돌린다(A-21). 다른 대회의 문항 id는 찾지 못한 것으로 본다
    update public.qz_questions
    set body = v_body, choices = v_choices, correct_choice = p_correct, approved = false,
        criterion = v_criterion, evidence = v_evidence, evidence_source = v_ev_source,
        origin = v_origin, updated_at = now()
    where id = p_question_id and contest_id = p_contest_id
    returning id into v_id;
    if not found then
      raise exception 'QZ_NOT_FOUND: 이 대회에 그 문항이 없음';
    end if;
  end if;
  return v_id;
end;
$$;

-- create or replace는 권한을 그대로 두지만, 같은 상태를 다시 적어 둔다
revoke execute on function
  public.qz_choose_role(text, text),
  public.qz_save_question(uuid, uuid, text, text[], int, text, text, text, text)
from public, anon, authenticated;

grant execute on function
  public.qz_choose_role(text, text),
  public.qz_save_question(uuid, uuid, text, text[], int, text, text, text, text)
to authenticated;
