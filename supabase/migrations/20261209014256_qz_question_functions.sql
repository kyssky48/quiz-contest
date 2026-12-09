-- 생성: 2026-12-09 10:40 (KST)
-- Task 5: 문항 저장과 승인 조건 검사. DESIGN 4.3·4.4절
-- 공통: security definer, search_path = '', 첫 줄 qz_private.require_user()(익명 사용자 거절),
--       대회 행을 잠근 뒤 clock_timestamp()로 시작 여부 판단(Task 4 보안 검토)
-- 또 qz_save_source가 자료를 바꾸면 근거 문장이 사라진 승인 문항의 승인을 푼다(Task 4 보안 검토)

-- ---------------------------------------------------------------
-- 1. 내부 도우미
-- ---------------------------------------------------------------

-- 연속된 공백(줄바꿈, 탭, NBSP, 전각 공백 포함)을 공백 하나로 바꾸고 앞뒤를 지운다(DESIGN 4.4절 (나))
create function qz_private.normalize_space(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(coalesce(p, ''), '[[:space:] 　]+', ' ', 'g'), ' ')
$$;

-- 출제자 쓰기의 공통 검사: 대회 행을 잠그고, 있음 → 주인 → 시작 전 순서로 확인한다
create function qz_private.lock_own_contest(p_contest_id uuid, p_uid uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_contest public.qz_contests%rowtype;
begin
  select * into v_contest from public.qz_contests where id = p_contest_id for update;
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

-- 승인 조건 검사(R-APP-2, DESIGN 4.4절). 어긴 조건의 목록, 빈 배열이면 승인 가능
create function qz_private.question_problems(p_question_id uuid)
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
       where t.s ~ '(가장|최초|최고|제일|최대|최소)'
     )
     and qz_private.trim_space(v_q.criterion) = '' then
    v_problems := array_append(v_problems, 'superlative_without_criterion');
  end if;

  -- (나) 근거 문장이 있고, 공백만 정규화했을 때 자료에 그대로 들어 있어야 함(그 밖의 변형은 허용하지 않음)
  v_evidence := qz_private.normalize_space(v_q.evidence);
  if v_evidence = '' then
    v_problems := array_append(v_problems, 'evidence_missing');
  else
    select s.source_text into v_source from public.qz_contest_sources s where s.contest_id = v_q.contest_id;
    -- like 대신 strpos: 근거의 %, _가 와일드카드로 해석되지 않게
    if v_source is null or strpos(qz_private.normalize_space(v_source), v_evidence) = 0 then
      v_problems := array_append(v_problems, 'evidence_not_in_source');
    end if;
  end if;

  -- (다) 근거의 출처(공백만 있으면 비었다고 봄)
  if qz_private.trim_space(v_q.evidence_source) = '' then
    v_problems := array_append(v_problems, 'evidence_source_missing');
  end if;

  -- (라) 앞뒤 공백을 지운 선택지 4개가 서로 달라야 함
  if (select count(distinct qz_private.trim_space(c)) from unnest(v_q.choices) as c) < 4 then
    v_problems := array_append(v_problems, 'duplicate_choices');
  end if;

  return v_problems;
end;
$$;

revoke execute on function qz_private.normalize_space(text) from public, anon, authenticated;
revoke execute on function qz_private.lock_own_contest(uuid, uuid) from public, anon, authenticated;
revoke execute on function qz_private.question_problems(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------
-- 2. qz_save_question: 새 초안 또는 고치기. 고치면 다시 초안(R-Q-1·3, A-17·18·21)
-- ---------------------------------------------------------------

create function public.qz_save_question(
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

-- ---------------------------------------------------------------
-- 3. 삭제, 승인, 승인 취소(R-APP-2·4, A-17·18·19)
-- ---------------------------------------------------------------

create function public.qz_delete_question(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function public.qz_approve_question(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

create function public.qz_unapprove_question(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- ---------------------------------------------------------------
-- 4. qz_question_problems: 화면이 보여 줄 문제 목록(그 대회의 출제자만). 검사 규칙은 DB 한 곳에만 둔다
-- ---------------------------------------------------------------

create function public.qz_question_problems(p_id uuid)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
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
$$;

-- ---------------------------------------------------------------
-- 5. qz_save_source: 자료를 바꾸면 근거가 사라진 승인 문항의 승인을 푼다
-- ---------------------------------------------------------------

create or replace function public.qz_save_source(p_contest_id uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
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
$$;

-- ---------------------------------------------------------------
-- 6. 실행 권한
-- ---------------------------------------------------------------

revoke execute on function
  public.qz_save_question(uuid, uuid, text, text[], int, text, text, text, text),
  public.qz_delete_question(uuid),
  public.qz_approve_question(uuid),
  public.qz_unapprove_question(uuid),
  public.qz_question_problems(uuid),
  public.qz_save_source(uuid, text)
from public, anon, authenticated;

grant execute on function
  public.qz_save_question(uuid, uuid, text, text[], int, text, text, text, text),
  public.qz_delete_question(uuid),
  public.qz_approve_question(uuid),
  public.qz_unapprove_question(uuid),
  public.qz_question_problems(uuid),
  public.qz_save_source(uuid, text)
to authenticated;
