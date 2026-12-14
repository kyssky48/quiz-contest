-- 생성: 2026-12-14 02:26 (KST)
-- 마감 판의 DB 정의(공고 2.7.2항). Supabase MCP(execute_sql)로 실제 DB(프로젝트 kzmlzkcpvlshgeccpfkt)의 카탈로그에서 내보냄
-- 내용: qz_private 스키마, qz_ 테이블 6개(열, 기본값), 제약(기본 키, unique, check, 외래 키), 인덱스, RLS, 정책,
--       anon·authenticated 권한, DB 함수 26개(public qz_ 18개는 security definer, qz_private 8개)와 실행 권한
-- 순서: 스키마 → 테이블 → 제약 → 인덱스 → RLS → 정책 → 권한 → 함수. 변경 이력은 supabase/migrations/에 있음
-- 이 파일의 본문(이 머리말 아래)은 내보낸 결과 그대로이며, md5가 DB에서 계산한 값과 같음을 확인함
create schema if not exists qz_private;
revoke all on schema qz_private from public, anon, authenticated;

create table public.qz_profiles (
  user_id uuid not null,
  display_name text not null,
  role text not null,
  created_at timestamp with time zone not null default now()
);

create table public.qz_contests (
  id uuid not null default gen_random_uuid(),
  setter_id uuid not null,
  title text not null,
  starts_at timestamp with time zone not null,
  ends_at timestamp with time zone not null,
  created_at timestamp with time zone not null default now()
);

create table public.qz_contest_sources (
  contest_id uuid not null,
  source_text text not null,
  updated_at timestamp with time zone not null default now()
);

create table public.qz_questions (
  id uuid not null default gen_random_uuid(),
  contest_id uuid not null,
  body text not null,
  choices text[] not null,
  correct_choice smallint not null,
  approved boolean not null default false,
  criterion text not null default ''::text,
  evidence text not null default ''::text,
  evidence_source text not null default ''::text,
  origin text not null default 'manual'::text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create table public.qz_attempts (
  id uuid not null default gen_random_uuid(),
  contest_id uuid not null,
  player_id uuid not null,
  started_at timestamp with time zone not null default now(),
  submitted_at timestamp with time zone,
  score smallint,
  is_late boolean not null default false,
  leave_count integer not null default 0,
  question_order uuid[] not null,
  choice_orders jsonb not null
);

create table public.qz_responses (
  attempt_id uuid not null,
  question_id uuid not null,
  choice smallint not null,
  updated_at timestamp with time zone not null default now()
);

alter table public.qz_profiles add constraint qz_profiles_pkey PRIMARY KEY (user_id);

alter table public.qz_contests add constraint qz_contests_pkey PRIMARY KEY (id);

alter table public.qz_contest_sources add constraint qz_contest_sources_pkey PRIMARY KEY (contest_id);

alter table public.qz_questions add constraint qz_questions_pkey PRIMARY KEY (id);

alter table public.qz_attempts add constraint qz_attempts_pkey PRIMARY KEY (id);

alter table public.qz_responses add constraint qz_responses_pkey PRIMARY KEY (attempt_id, question_id);

alter table public.qz_attempts add constraint qz_attempts_once UNIQUE (contest_id, player_id);

alter table public.qz_profiles add constraint qz_profiles_display_name_check CHECK ((((char_length(display_name) >= 1) AND (char_length(display_name) <= 30)) AND (display_name ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'::text) AND (display_name !~ '[؜‎‏‪-‮⁦-⁩]'::text)));

alter table public.qz_profiles add constraint qz_profiles_role_check CHECK ((role = ANY (ARRAY['setter'::text, 'player'::text])));

alter table public.qz_contests add constraint qz_contests_length CHECK ((((ends_at - starts_at) >= '00:06:00'::interval) AND ((ends_at - starts_at) <= '24:00:00'::interval)));

alter table public.qz_contests add constraint qz_contests_title_check CHECK ((((char_length(title) >= 1) AND (char_length(title) <= 100)) AND (title ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'::text) AND (title !~ '[؜‎‏‪-‮⁦-⁩]'::text)));

alter table public.qz_contest_sources add constraint qz_contest_sources_source_text_check CHECK ((char_length(source_text) <= 20000));

alter table public.qz_questions add constraint qz_questions_body_check CHECK ((((char_length(body) >= 1) AND (char_length(body) <= 500)) AND (body ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'::text)));

alter table public.qz_questions add constraint qz_questions_choices CHECK (COALESCE(((cardinality(choices) = 4) AND (array_ndims(choices) = 1) AND (array_lower(choices, 1) = 1) AND (array_position(choices, NULL::text) IS NULL) AND ((char_length(choices[1]) >= 1) AND (char_length(choices[1]) <= 200)) AND ((char_length(choices[2]) >= 1) AND (char_length(choices[2]) <= 200)) AND ((char_length(choices[3]) >= 1) AND (char_length(choices[3]) <= 200)) AND ((char_length(choices[4]) >= 1) AND (char_length(choices[4]) <= 200)) AND (choices[1] ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'::text) AND (choices[2] ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'::text) AND (choices[3] ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'::text) AND (choices[4] ~ '[^[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]'::text)), false));

alter table public.qz_questions add constraint qz_questions_correct_choice_check CHECK (((correct_choice >= 1) AND (correct_choice <= 4)));

alter table public.qz_questions add constraint qz_questions_origin_check CHECK ((origin = ANY (ARRAY['manual'::text, 'ai'::text])));

alter table public.qz_attempts add constraint qz_attempts_choice_orders_object CHECK ((jsonb_typeof(choice_orders) = 'object'::text));

alter table public.qz_attempts add constraint qz_attempts_late_zero CHECK (((NOT is_late) OR ((submitted_at IS NOT NULL) AND (score = 0))));

alter table public.qz_attempts add constraint qz_attempts_leave_count_check CHECK ((leave_count >= 0));

alter table public.qz_attempts add constraint qz_attempts_question_count CHECK (((cardinality(question_order) >= 5) AND (cardinality(question_order) <= 20)));

alter table public.qz_attempts add constraint qz_attempts_score_check CHECK ((score >= 0));

alter table public.qz_attempts add constraint qz_attempts_score_max CHECK (((score IS NULL) OR (score <= cardinality(question_order))));

alter table public.qz_attempts add constraint qz_attempts_submitted CHECK (((submitted_at IS NULL) = (score IS NULL)));

alter table public.qz_attempts add constraint qz_attempts_submitted_after_start CHECK (((submitted_at IS NULL) OR (submitted_at >= started_at)));

alter table public.qz_responses add constraint qz_responses_choice_check CHECK (((choice >= 1) AND (choice <= 4)));

alter table public.qz_profiles add constraint qz_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.qz_contests add constraint qz_contests_setter_id_fkey FOREIGN KEY (setter_id) REFERENCES qz_profiles(user_id);

alter table public.qz_contest_sources add constraint qz_contest_sources_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES qz_contests(id) ON DELETE CASCADE;

alter table public.qz_questions add constraint qz_questions_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES qz_contests(id);

alter table public.qz_attempts add constraint qz_attempts_contest_id_fkey FOREIGN KEY (contest_id) REFERENCES qz_contests(id);

alter table public.qz_attempts add constraint qz_attempts_player_id_fkey FOREIGN KEY (player_id) REFERENCES qz_profiles(user_id);

alter table public.qz_responses add constraint qz_responses_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES qz_attempts(id) ON DELETE CASCADE;

alter table public.qz_responses add constraint qz_responses_question_id_fkey FOREIGN KEY (question_id) REFERENCES qz_questions(id);

CREATE INDEX qz_contests_setter_id_idx ON public.qz_contests USING btree (setter_id);

CREATE INDEX qz_questions_contest_id_idx ON public.qz_questions USING btree (contest_id);

CREATE INDEX qz_attempts_player_id_idx ON public.qz_attempts USING btree (player_id);

CREATE INDEX qz_responses_question_id_idx ON public.qz_responses USING btree (question_id);

alter table public.qz_profiles enable row level security;

alter table public.qz_contests enable row level security;

alter table public.qz_contest_sources enable row level security;

alter table public.qz_questions enable row level security;

alter table public.qz_attempts enable row level security;

alter table public.qz_responses enable row level security;

create policy qz_profiles_select_own on public.qz_profiles
  as permissive for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));

create policy qz_contests_select_all on public.qz_contests
  as permissive for select to anon, authenticated
  using (true);

create policy qz_contest_sources_select_setter on public.qz_contest_sources
  as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM qz_contests c
  WHERE ((c.id = qz_contest_sources.contest_id) AND (c.setter_id = ( SELECT auth.uid() AS uid))))));

create policy qz_questions_select_setter on public.qz_questions
  as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM qz_contests c
  WHERE ((c.id = qz_questions.contest_id) AND (c.setter_id = ( SELECT auth.uid() AS uid))))));

create policy qz_attempts_select_own_or_setter on public.qz_attempts
  as permissive for select to authenticated
  using (((player_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM qz_contests c
  WHERE ((c.id = qz_attempts.contest_id) AND (c.setter_id = ( SELECT auth.uid() AS uid)))))));

create policy qz_responses_select_own_or_setter on public.qz_responses
  as permissive for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM (qz_attempts a
     JOIN qz_contests c ON ((c.id = a.contest_id)))
  WHERE ((a.id = qz_responses.attempt_id) AND ((a.player_id = ( SELECT auth.uid() AS uid)) OR (c.setter_id = ( SELECT auth.uid() AS uid)))))));

revoke all on table public.qz_profiles from public, anon, authenticated;
grant select on table public.qz_profiles to authenticated;

revoke all on table public.qz_contests from public, anon, authenticated;
grant select on table public.qz_contests to anon;
grant select on table public.qz_contests to authenticated;

revoke all on table public.qz_contest_sources from public, anon, authenticated;
grant select on table public.qz_contest_sources to authenticated;

revoke all on table public.qz_questions from public, anon, authenticated;
grant select on table public.qz_questions to authenticated;

revoke all on table public.qz_attempts from public, anon, authenticated;
grant select on table public.qz_attempts to authenticated;

revoke all on table public.qz_responses from public, anon, authenticated;
grant select on table public.qz_responses to authenticated;

CREATE OR REPLACE FUNCTION qz_private.canon(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function qz_private.canon(p text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION qz_private.check_contest_input(p_title text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function qz_private.check_contest_input(p_title text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION qz_private.has_bidi(p text)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select p ~ '[؜‎‏‪-‮⁦-⁩]'
$function$;
revoke all on function qz_private.has_bidi(p text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION qz_private.lock_own_attempt(p_attempt_id uuid, p_uid uuid)
 RETURNS qz_attempts
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function qz_private.lock_own_attempt(p_attempt_id uuid, p_uid uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION qz_private.lock_own_contest(p_contest_id uuid, p_uid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function qz_private.lock_own_contest(p_contest_id uuid, p_uid uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION qz_private.question_problems(p_question_id uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function qz_private.question_problems(p_question_id uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION qz_private.require_user()
 RETURNS uuid
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function qz_private.require_user() from public, anon, authenticated;

CREATE OR REPLACE FUNCTION qz_private.trim_space(p text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO ''
AS $function$
  select regexp_replace(
    p,
    '^[[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]+|[[:space:] ­͏؜ᅟᅠ ឴឵᠋-᠏ -‏ -  -⁯⠀　ㅤ︀-️﻿ﾠ\U0001bca0-\U0001bca3\U000e0000-\U000e007f]+$',
    '',
    'g'
  )
$function$;
revoke all on function qz_private.trim_space(p text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.qz_approve_question(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid      uuid := qz_private.require_user();
  v_contest  uuid;
  v_approved boolean;
  v_problems text[];
begin
  select contest_id into v_contest from public.qz_questions where id = p_id;
  if not found then
    raise exception 'QZ_NOT_FOUND: 문항이 없음';
  end if;
  perform qz_private.lock_own_contest(v_contest, v_uid);

  select approved into v_approved from public.qz_questions where id = p_id for update;
  if not found then
    raise exception 'QZ_NOT_FOUND: 문항이 없음';
  end if;
  if v_approved then
    raise exception 'QZ_ALREADY: 이미 승인한 문항임';
  end if;

  v_problems := qz_private.question_problems(p_id);
  if cardinality(v_problems) > 0 then
    raise exception 'QZ_PROBLEMS: %', array_to_string(v_problems, ', ');
  end if;

  update public.qz_questions set approved = true, updated_at = now() where id = p_id;
end;
$function$;
revoke all on function public.qz_approve_question(p_id uuid) from public, anon, authenticated;
grant execute on function public.qz_approve_question(p_id uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_attempt_view(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_attempt_view(p_attempt_id uuid) from public, anon, authenticated;
grant execute on function public.qz_attempt_view(p_attempt_id uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_choose_role(p_role text, p_display_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_choose_role(p_role text, p_display_name text) from public, anon, authenticated;
grant execute on function public.qz_choose_role(p_role text, p_display_name text) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_contest_attempts(p_contest_id uuid)
 RETURNS TABLE(attempt_id uuid, display_name text, started_at timestamp with time zone, submitted_at timestamp with time zone, is_late boolean, score integer, leave_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_contest_attempts(p_contest_id uuid) from public, anon, authenticated;
grant execute on function public.qz_contest_attempts(p_contest_id uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_contest_overview(p_contest_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_contest_overview(p_contest_id uuid) from public, anon, authenticated;
grant execute on function public.qz_contest_overview(p_contest_id uuid) to anon;
grant execute on function public.qz_contest_overview(p_contest_id uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_create_contest(p_title text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_create_contest(p_title text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone) from public, anon, authenticated;
grant execute on function public.qz_create_contest(p_title text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_delete_question(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid     uuid := qz_private.require_user();
  v_contest uuid;
begin
  select contest_id into v_contest from public.qz_questions where id = p_id;
  if not found then
    raise exception 'QZ_NOT_FOUND: 문항이 없음';
  end if;
  perform qz_private.lock_own_contest(v_contest, v_uid);

  delete from public.qz_questions where id = p_id;
end;
$function$;
revoke all on function public.qz_delete_question(p_id uuid) from public, anon, authenticated;
grant execute on function public.qz_delete_question(p_id uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_leaderboard(p_contest_id uuid)
 RETURNS TABLE(rank integer, display_name text, score integer, elapsed integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_leaderboard(p_contest_id uuid) from public, anon, authenticated;
grant execute on function public.qz_leaderboard(p_contest_id uuid) to anon;
grant execute on function public.qz_leaderboard(p_contest_id uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_my_result(p_contest_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_my_result(p_contest_id uuid) from public, anon, authenticated;
grant execute on function public.qz_my_result(p_contest_id uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_question_problems(p_id uuid)
 RETURNS text[]
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid    uuid := qz_private.require_user();
  v_setter uuid;
begin
  select c.setter_id into v_setter
  from public.qz_questions q join public.qz_contests c on c.id = q.contest_id
  where q.id = p_id;
  if not found then
    raise exception 'QZ_NOT_FOUND: 문항이 없음';
  end if;
  if v_setter <> v_uid then
    raise exception 'QZ_NOT_OWNER: 그 대회의 출제자만 볼 수 있음';
  end if;
  return qz_private.question_problems(p_id);
end;
$function$;
revoke all on function public.qz_question_problems(p_id uuid) from public, anon, authenticated;
grant execute on function public.qz_question_problems(p_id uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_record_leave(p_attempt_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_record_leave(p_attempt_id uuid) from public, anon, authenticated;
grant execute on function public.qz_record_leave(p_attempt_id uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_save_question(p_contest_id uuid, p_question_id uuid, p_body text, p_choices text[], p_correct integer, p_criterion text, p_evidence text, p_evidence_source text, p_origin text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_save_question(p_contest_id uuid, p_question_id uuid, p_body text, p_choices text[], p_correct integer, p_criterion text, p_evidence text, p_evidence_source text, p_origin text) from public, anon, authenticated;
grant execute on function public.qz_save_question(p_contest_id uuid, p_question_id uuid, p_body text, p_choices text[], p_correct integer, p_criterion text, p_evidence text, p_evidence_source text, p_origin text) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_save_response(p_attempt_id uuid, p_question_id uuid, p_choice integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_save_response(p_attempt_id uuid, p_question_id uuid, p_choice integer) from public, anon, authenticated;
grant execute on function public.qz_save_response(p_attempt_id uuid, p_question_id uuid, p_choice integer) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_save_source(p_contest_id uuid, p_text text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid uuid := qz_private.require_user();
begin
  perform qz_private.lock_own_contest(p_contest_id, v_uid);
  -- 빈 글('')은 자료를 비우는 것으로 허용한다
  if p_text is null or char_length(p_text) > 20000 then
    raise exception 'QZ_INVALID: 자료는 20,000자 이하여야 함';
  end if;

  insert into public.qz_contest_sources (contest_id, source_text, updated_at)
  values (p_contest_id, p_text, now())
  on conflict (contest_id) do update
    set source_text = excluded.source_text, updated_at = excluded.updated_at;

  -- 새 자료에서 근거 문장을 찾을 수 없게 된 승인 문항만 초안으로 되돌린다(같은 자료면 그대로)
  update public.qz_questions q
  set approved = false, updated_at = now()
  where q.contest_id = p_contest_id
    and q.approved
    and 'evidence_not_in_source' = any (qz_private.question_problems(q.id));
end;
$function$;
revoke all on function public.qz_save_source(p_contest_id uuid, p_text text) from public, anon, authenticated;
grant execute on function public.qz_save_source(p_contest_id uuid, p_text text) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_start_attempt(p_contest_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_start_attempt(p_contest_id uuid) from public, anon, authenticated;
grant execute on function public.qz_start_attempt(p_contest_id uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_submit_attempt(p_attempt_id uuid, p_answers jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_submit_attempt(p_attempt_id uuid, p_answers jsonb) from public, anon, authenticated;
grant execute on function public.qz_submit_attempt(p_attempt_id uuid, p_answers jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_unapprove_question(p_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_uid     uuid := qz_private.require_user();
  v_contest uuid;
begin
  select contest_id into v_contest from public.qz_questions where id = p_id;
  if not found then
    raise exception 'QZ_NOT_FOUND: 문항이 없음';
  end if;
  perform qz_private.lock_own_contest(v_contest, v_uid);

  update public.qz_questions set approved = false, updated_at = now() where id = p_id;
end;
$function$;
revoke all on function public.qz_unapprove_question(p_id uuid) from public, anon, authenticated;
grant execute on function public.qz_unapprove_question(p_id uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.qz_update_contest(p_id uuid, p_title text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
$function$;
revoke all on function public.qz_update_contest(p_id uuid, p_title text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone) from public, anon, authenticated;
grant execute on function public.qz_update_contest(p_id uuid, p_title text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone) to authenticated;
