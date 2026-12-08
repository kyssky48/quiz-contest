-- 생성: 2026-12-08 22:16 (KST)
-- Task 3: qz 테이블 6개, 제약, RLS, 권한. DESIGN 4.1·4.2절
-- 원칙: 모든 qz_ 테이블은 RLS를 켜고 anon/authenticated의 쓰기 권한을 회수한다.
--       쓰기는 Task 4~6의 security definer 함수로만 한다. 읽기는 select 정책으로만 한다.

-- ---------------------------------------------------------------
-- 1. 테이블
-- ---------------------------------------------------------------

create table public.qz_profiles (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 30),
  role         text not null check (role in ('setter', 'player')),
  created_at   timestamptz not null default now()
);

create table public.qz_contests (
  id         uuid primary key default gen_random_uuid(),
  setter_id  uuid not null references public.qz_profiles (user_id),
  title      text not null check (char_length(btrim(title)) between 1 and 100),
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  created_at timestamptz not null default now(),
  -- 대회 길이 6분 이상 24시간 이하(R-CON-4). 「시작 시각은 지금 이후」는 함수에서 검사(R-CON-3)
  constraint qz_contests_length check (ends_at - starts_at between interval '6 minutes' and interval '24 hours')
);

-- 자료는 출제자만 읽어야 해서 공개 테이블인 qz_contests와 나눔(R-Q-7)
create table public.qz_contest_sources (
  contest_id  uuid primary key references public.qz_contests (id) on delete cascade,
  source_text text not null check (char_length(source_text) <= 20000),
  updated_at  timestamptz not null default now()
);

create table public.qz_questions (
  id              uuid primary key default gen_random_uuid(),
  contest_id      uuid not null references public.qz_contests (id),
  body            text not null check (char_length(btrim(body)) between 1 and 500),
  choices         text[] not null,
  correct_choice  smallint not null check (correct_choice between 1 and 4),
  approved        boolean not null default false,
  criterion       text not null default '',
  evidence        text not null default '',
  evidence_source text not null default '',
  origin          text not null default 'manual' check (origin in ('manual', 'ai')),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- 선택지는 1번부터 4개, 각 1~200자(null 없음)
  constraint qz_questions_choices check (
    array_ndims(choices) = 1
    and array_lower(choices, 1) = 1
    and array_length(choices, 1) = 4
    and array_position(choices, null) is null
    and char_length(btrim(choices[1])) between 1 and 200
    and char_length(btrim(choices[2])) between 1 and 200
    and char_length(btrim(choices[3])) between 1 and 200
    and char_length(btrim(choices[4])) between 1 and 200
  )
);

create table public.qz_attempts (
  id             uuid primary key default gen_random_uuid(),
  contest_id     uuid not null references public.qz_contests (id),
  player_id      uuid not null references public.qz_profiles (user_id),
  started_at     timestamptz not null default now(),
  submitted_at   timestamptz,
  score          smallint check (score >= 0),
  is_late        boolean not null default false,
  leave_count    integer not null default 0 check (leave_count >= 0),
  question_order uuid[] not null,
  choice_orders  jsonb not null,
  -- 한 대회에 한 번만 응시(R-ATT-3, A-12)
  constraint qz_attempts_once unique (contest_id, player_id),
  -- 미제출이면 제출 시각과 점수가 둘 다 null, 제출했으면 둘 다 있음
  constraint qz_attempts_submitted check ((submitted_at is null) = (score is null))
);

create table public.qz_responses (
  attempt_id  uuid not null references public.qz_attempts (id) on delete cascade,
  question_id uuid not null references public.qz_questions (id),
  choice      smallint not null check (choice between 1 and 4),
  updated_at  timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

-- 외래 키와 RLS 정책에서 찾는 열
create index qz_contests_setter_id_idx on public.qz_contests (setter_id);
create index qz_questions_contest_id_idx on public.qz_questions (contest_id);
create index qz_attempts_player_id_idx on public.qz_attempts (player_id);
create index qz_responses_question_id_idx on public.qz_responses (question_id);

-- ---------------------------------------------------------------
-- 2. 권한(1단계): anon/authenticated는 select만, 그것도 표에 있는 테이블만
-- ---------------------------------------------------------------

revoke all on table
  public.qz_profiles, public.qz_contests, public.qz_contest_sources,
  public.qz_questions, public.qz_attempts, public.qz_responses
from public, anon, authenticated;

grant select on table public.qz_contests to anon, authenticated;
grant select on table
  public.qz_profiles, public.qz_contest_sources,
  public.qz_questions, public.qz_attempts, public.qz_responses
to authenticated;

-- service_role(secret 키)은 DB 시험 준비(계정 프로필, 시각 옮기기)에만 쓴다. 앱 코드는 쓰지 않는다
grant select, insert, update, delete on table
  public.qz_profiles, public.qz_contests, public.qz_contest_sources,
  public.qz_questions, public.qz_attempts, public.qz_responses
to service_role;

-- ---------------------------------------------------------------
-- 3. RLS(2단계): 켜고, select 정책만 둔다(쓰기 정책 없음)
-- ---------------------------------------------------------------

alter table public.qz_profiles        enable row level security;
alter table public.qz_contests        enable row level security;
alter table public.qz_contest_sources enable row level security;
alter table public.qz_questions       enable row level security;
alter table public.qz_attempts        enable row level security;
alter table public.qz_responses       enable row level security;

create policy qz_profiles_select_own on public.qz_profiles
  for select to authenticated
  using (user_id = (select auth.uid()));

-- 대회 목록은 공개(R-UI-1)
create policy qz_contests_select_all on public.qz_contests
  for select to anon, authenticated
  using (true);

create policy qz_contest_sources_select_setter on public.qz_contest_sources
  for select to authenticated
  using (exists (
    select 1 from public.qz_contests c
    where c.id = qz_contest_sources.contest_id and c.setter_id = (select auth.uid())
  ));

-- 정답(correct_choice)이 있으므로 그 대회의 출제자만
create policy qz_questions_select_setter on public.qz_questions
  for select to authenticated
  using (exists (
    select 1 from public.qz_contests c
    where c.id = qz_questions.contest_id and c.setter_id = (select auth.uid())
  ));

create policy qz_attempts_select_own_or_setter on public.qz_attempts
  for select to authenticated
  using (
    player_id = (select auth.uid())
    or exists (
      select 1 from public.qz_contests c
      where c.id = qz_attempts.contest_id and c.setter_id = (select auth.uid())
    )
  );

create policy qz_responses_select_own_or_setter on public.qz_responses
  for select to authenticated
  using (exists (
    select 1 from public.qz_attempts a
    join public.qz_contests c on c.id = a.contest_id
    where a.id = qz_responses.attempt_id
      and (a.player_id = (select auth.uid()) or c.setter_id = (select auth.uid()))
  ));

-- ---------------------------------------------------------------
-- 4. 내부 도우미 스키마: Data API에 노출하지 않고, 앱 역할은 쓸 수 없다
-- ---------------------------------------------------------------

create schema qz_private;
revoke all on schema qz_private from public, anon, authenticated;
alter default privileges in schema qz_private revoke execute on functions from public;
