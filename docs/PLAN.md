<!-- 생성: 2026-12-04 21:27 (KST) -->

# 퀴즈 대회 웹 앱 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 공고의 규칙을 지키고 규칙을 어기는 직접 요청을 DB가 막는 퀴즈 대회 앱을 Vercel에 배포한다.

**Architecture:** Next.js 서버가 publishable 키와 로그인한 사용자의 토큰으로 Supabase에 접속한다. 모든 `qz_` 테이블은 RLS를 켜고 쓰기 권한을 회수하며, 쓰기와 교차 역할 읽기는 규칙을 검사하는 `security definer` DB 함수로만 한다. AI 초안은 서버 액션이 오픈라우터를 부른다.

**Tech Stack:** Next.js(App Router, TypeScript), `@supabase/ssr`, `@supabase/supabase-js`, Supabase(Postgres, Auth), node:test(Node 내장), Playwright, Vercel, 오픈라우터

**Spec:** `docs/기말 과제 공고 보충 261208.md`(보충 1~6번), `docs/DESIGN.md`(커밋 `37845d8`), `docs/PRD.md`(커밋 `2d9e836`), 공고 `docs/기말 과제 공고 261126.md`(커밋 `6e1244f`)

## Global Constraints

- `data-testid` 이름은 공고 2.6절 철자 그대로 쓴다. 대회 화면에 `leaderboard-link`, `my-answers-link`는 두지 않는다(순위표와 내 답안이 대회 화면에 있음). 승인 취소 단추는 `question-unapprove`
- 테이블과 열 이름은 공고 2.7.3항 그대로, 모든 테이블 이름은 `qz_`로 시작한다. `qz_profiles.role`은 옮기지 않는다
- `result`의 첫 낱말: 제출 `제출`, 지각 `지각`, 거절 `막힘`, AI 실패 `실패`. 그 밖의 성공 글은 이 4개로 시작하지 않는다. 화면마다 `result`는 1개
- 제한 시간 5분, 정답 공개 시각 = `ends_at + 5분`, 대회 길이 6분 이상 24시간 이하, 승인 문항 5~20개일 때만 응시 시작
- 최상급 표현: 「가장」, 「최초」, 「최고」, 「제일」, 「최대」, 「최소」
- 시각 칸의 시간대 없는 값은 한국 시각(`+09:00`)으로 해석한다. 화면 표시는 `Asia/Seoul`
- 앱 코드는 Supabase secret 키를 쓰지 않는다. secret 키는 로컬 `.env.test`에서 DB 시험 준비에만 쓴다
- `OPENROUTER_API_KEY`, `SUPABASE_SECRET_KEY`는 `NEXT_PUBLIC_`을 붙이지 않고, 커밋하지 않는다
- 자동 제출을 하지 않는다
- 새 파일 맨 위에 생성 시각(KST) 주석을 단다(JSON 등 주석 없는 형식은 뺀다)
- 커밋과 푸시는 사용자 승인 뒤에 한다. `main`에는 작업 브랜치를 합쳐서만 올린다
- 문항, 계정, 캡처에 실제 사람의 이름이나 학번을 쓰지 않는다(시험 계정은 「시험출제자A」 등)
- Supabase MCP로 DB를 바꾸는 단계는 승인 창의 SQL을 사용자가 읽고 승인한다(강의 8.4.2.2목). 거절 확인은 MCP가 아니라 publishable 키 요청으로 한다
- **시험 도구 변경(2026-12-08, Task 1에서 확인)**: 이 PC의 스마트 앱 컨트롤이 Vitest의 네이티브 번들러(rolldown)를 막아, 단위·DB 시험은 Node 내장 `node:test`와 `node:assert/strict`로 쓴다. 아래 시험 코드의 `expect` 표기는 그대로 옮겨 쓴다: `toBe`→`assert.equal`, `toEqual`→`assert.deepEqual`, `toMatch`→`assert.match`, `toThrow`→`assert.throws`, `toHaveLength(n)`→`assert.equal(x.length, n)`, `vi.fn()`→`mock.fn()`(`node:test`). `lib/`와 `tests/`는 `.ts` 확장자를 붙인 상대 경로로 import한다

## Review Focus

1. **경계값의 대회 길이와 시작 시각**: 길이가 정확히 6분·24시간이면 저장되고, 5분 59초·24시간 1초는 「막힘」이어야 함 → Task 4에 시험 추가
2. **제한 시간 경계의 제출**: 시작 뒤 299초 제출은 정상, 301초 제출은 지각이어야 함 → Task 6에 시험 추가
3. **줄바꿈이 다른 근거 문장**: 자료는 `\r\n`, 근거는 `\n`이나 공백 2칸이어도 같은 문장이면 승인되어야 함 → Task 5에 시험 추가
4. **AI 응답이 코드 블록(```json)에 싸여 오거나 문항 일부만 형식이 맞음**: 맞는 문항만 초안이 되고 0개면 「실패」 → Task 11에 시험 추가
5. **빈 칸이나 형식이 틀린 값으로 저장**(제목 빈칸, 시각 빈칸, 선택지 빈칸): 500 오류 화면이 아니라 `result`에 「막힘」 → Task 8의 `toResultMessage` 시험과 Task 9의 화면 시험에 추가

---

## 사용자 작업(클로드가 대신하지 않음)

클로드는 이 작업이 필요한 Task 앞에서 멈추고 안내한다.

| 번호 | 작업 | 필요한 Task | 근거 |
|---|---|---|---|
| U-1 | Supabase 프로젝트 정하기(새로 만들기 권장: `quiz-contest`, 지역 Seoul, Data access 기본값). 프로젝트 ID를 알려 줌 | Task 3 | 강의 8.4.2.1목 |
| U-2 | Supabase MCP를 이 폴더에 `project_ref`로 한정해 연결하고 `/mcp`에서 인증 | Task 3 | 강의 8.4.2.2목 |
| U-3 | `.env.local`과 `.env.test`에 URL, publishable 키, secret 키(`.env.test`만), 오픈라우터 키를 **직접** 넣음(대화창에 붙여 넣지 않음) | Task 3, 11 | 공고 2.7.1항 |
| U-4 | Vercel에서 저장소 가져오기, 환경 변수 넣기 | Task 14 | 강의 8.2.2.1목 |
| U-5 | 깃허브 OAuth App 만들고 Supabase GitHub 공급자 켜기, URL Configuration에 배포 주소 등록 | Task 14 | 강의 8.5.2.1목 |
| U-6 | 채점용 계정 5개를 대시보드 Add user(Auto confirm)로 만들기. 비밀번호는 e-class 쪽지 값 | Task 15 | 공고 4.2절 1번 |
| U-7 | `submitter`의 학번 끝 4자리와 이름 알려 주기 | Task 1 | 공고 2.6.9항 |

## 일정(마감 12/14 23:59)

| 날짜 | Task |
|---|---|
| 12/4(금)~12/5(토) | TEST-PLAN 작성, Task 1~3 |
| 12/6(일)~12/7(월) | Task 4~7(DB 규칙 전부) |
| 12/8(화)~12/10(목) | Task 8~13(화면, AI) |
| 12/11(금) | Task 14~15(배포, 채점용 계정) |
| 12/12(토)~12/13(일) | Task 16(허점 재점검, 리뷰어), 보고서 |
| 12/14(월) | Task 17(마감 처리), 대화 기록 내보내기 |

## 파일 구조

| 파일 | 책임 |
|---|---|
| `lib/env.ts` | 환경 변수 읽기, `buildShaLabel` |
| `lib/submitter.ts` | `SUBMITTER` 상수 |
| `lib/time.ts` | `parseKstInput`, `formatKst` |
| `lib/errors.ts` | DB 오류 → `result` 글 |
| `lib/safe-next.ts` | 로그인 뒤 돌아갈 상대 경로 검사 |
| `lib/supabase/server.ts` | 서버 컴포넌트·서버 액션용 클라이언트 |
| `lib/supabase/middleware.ts`, `middleware.ts` | 세션 갱신 |
| `lib/auth.ts` | `getViewer()`: 검증된 사용자와 프로필 |
| `lib/types.ts` | DB 함수가 돌려주는 JSON의 타입 |
| `lib/ai.ts` | 오픈라우터 호출, `parseDrafts` |
| `app/actions/*.ts` | 서버 액션(인증, 대회, 문항, AI, 응시) |
| `app/**/page.tsx`, `components/*.tsx` | 화면 |
| `supabase/migrations/*.sql` | DB 변경 |
| `tests/unit/*.test.ts` | 순수 함수 시험 |
| `tests/db/*.test.ts`, `tests/db/helpers.ts` | publishable 키로 보내는 DB 규칙 시험 |
| `tests/e2e/*.spec.ts` | Playwright 화면 시험 |

---

### Task 1: 프로젝트 뼈대, 공통 아래쪽, 개발 문서

**Files:**
- Create: `package.json` 등 Next.js 기본 파일(`create-next-app`, TypeScript, App Router, ESLint, `src/` 없음, import 별칭 `@/*`)
- Create: `scripts/next-local.mjs`, `playwright.config.ts`, `.env.example`, `CLAUDE.md`, `README.md`(뼈대)
- Create: `lib/env.ts`, `lib/submitter.ts`, `components/Footer.tsx`
- Modify: `app/layout.tsx`, `app/page.tsx`(기본 내용 지움)
- Test: `tests/unit/env.test.ts`

**Interfaces:**
- Produces: `buildShaLabel(sha: string | undefined): string`, `SUBMITTER: string`, `<Footer />`
- Produces: npm 스크립트 `test:unit`(node --test tests/unit), `test:db`(node --env-file=.env.test --test --test-concurrency=1 tests/db), `test:e2e`(playwright test)

- [x] **Step 1:** (실제로는 이 세션에 Context7 MCP가 없어 `npm view`로 최신 판을 확인함) Next.js, `@supabase/ssr`, Playwright 최신 설치 문서를 확인하고, 쓸 판을 `CLAUDE.md`에 적는다
- [ ] **Step 2:** 빈 폴더가 아니므로 임시 폴더에 `create-next-app`을 만든 뒤 파일을 옮긴다(`docs/`, `.gitignore` 보존). `npm run build`가 성공하는지 확인
- [ ] **Step 3: 실패하는 시험 작성** `tests/unit/env.test.ts`

```ts
expect(buildShaLabel('a1b2c3d4e5f6')).toBe('a1b2c3d');
expect(buildShaLabel(undefined)).toBe('local');
expect(buildShaLabel('')).toBe('local');
```

- [ ] **Step 4:** `npm run test:unit` → FAIL(함수 없음)
- [ ] **Step 5:** `lib/env.ts`에 `buildShaLabel` 구현. `components/Footer.tsx`는 `<footer>` 안에 `<span data-testid="build-sha">`와 `<span data-testid="submitter">`를 나란히 둠. `SUBMITTER`는 U-7 값(받기 전에는 `0000 이름미정`이고, 받으면 바로 고침)
- [ ] **Step 6:** `npm run test:unit` → PASS. `npm run dev`로 첫 화면 아래쪽에 `local`과 제출자가 보이는지 Playwright MCP로 확인
- [ ] **Step 7:** `CLAUDE.md`(명령어, 규칙 요약, 비밀 값 수칙, 공고·PRD·DESIGN 경로), `.env.example`(키 이름만), `README.md` 뼈대(앱 주소 칸, 문서 경로) 작성
- [ ] **Step 8: 커밋** `chore: Next.js 프로젝트 뼈대와 공통 아래쪽`

### Task 2: 클로드 작업 도구(서브에이전트, 스킬, 커스텀 명령어)

공고 3.3절 3번과 3.2절 7번. 이후 Task에서 바로 쓰도록 먼저 만든다.

**Files:**
- Create: `.claude/agents/security-reviewer.md` — PRD 7장 A-01~A-32와 DESIGN 4.2·4.3절을 기준으로 마이그레이션 SQL과 서버 액션을 읽고, 막지 못한 요청을 「번호, 파일:줄, 재현 요청」 형식으로 보고. 코드를 고치지 않음(도구: Read, Grep, Glob)
- Create: `.claude/agents/testid-checker.md` — 화면 코드에서 공고 2.6절 표지의 철자, 위치(첫 화면, 대회 화면), `my-answer-row` 안 금지 낱말, 보충 3번(`answer-choice`가 `attempt-question` 안)과 보충 5번(초안 카드에 본문 글자와 `question-approve`만)을 점검(도구: Read, Grep, Glob)
- Create: `.claude/skills/rls-probe/SKILL.md` — 「publishable 키로 거절 확인」 절차: `npm run test:db` 실행, 실패 항목을 A 번호와 함께 표로 정리, 원문 출력 보존(보고서 증거용)
- Create: `.claude/commands/check-testids.md` — 공고 2.6.11항 점검 코드를 Playwright MCP로 지정한 화면에서 실행하고 ①②줄을 그대로 보여 주는 명령

- [ ] **Step 1:** 네 파일 작성. 서브에이전트(독립된 맥락에서 읽고 판단)와 스킬(정해진 절차를 이 세션에서 실행)의 구분 원칙을 `CLAUDE.md`에 3줄로 적음
- [ ] **Step 2:** `/check-testids`를 로컬 첫 화면에 실행해 ①줄에 `build-sha`, `submitter`가 나오는지 확인
- [ ] **Step 3: 커밋** `chore: 리뷰어 에이전트, 거절 확인 스킬, 표지 점검 명령`

### Task 3: 테이블, RLS, 권한과 DB 시험 준비

사용자 작업 U-1~U-3이 끝난 뒤 시작한다.

**Files:**
- Create: `supabase/migrations/<시각>_qz_tables.sql`
- Create: `tests/db/helpers.ts`, `tests/db/setup-accounts.ts`, `tests/db/tables.test.ts`
- Modify: `package.json`의 `test:db`(순차 실행, `.env.test` 읽기는 이미 Task 1에서 정함)

**Interfaces:**
- Produces(`tests/db/helpers.ts`):
  - `type TestUser = 'setterA' | 'setterB' | 'playerA' | 'playerB' | 'playerC' | 'noRole'`
  - `anon(): SupabaseClient` — publishable 키, 로그인 안 함
  - `signedIn(user: TestUser): Promise<SupabaseClient>` — publishable 키로 `signInWithPassword`
  - `admin(): SupabaseClient` — secret 키. **준비(시각 옮기기, 계정 만들기)에만** 씀
  - `userId(user: TestUser): Promise<string>`
  - `expectBlocked(p: PromiseLike<{ error: unknown; data?: unknown }>, code?: string): Promise<void>` — `error`가 있거나(코드 일치), 쓰기 결과가 0행임을 확인
- 시험 계정 이메일: `qz-test-<user>@example.com`, 비밀번호는 `.env.test`의 `TEST_USER_PASSWORD`. 표시 이름: 시험출제자A, 시험출제자B, 시험응시자A, 시험응시자B, 시험응시자C(noRole은 프로필 없음)

- [ ] **Step 1:** DESIGN 4.1절의 6개 테이블, 제약, `unique (contest_id, player_id)`를 마이그레이션에 씀. 모든 테이블 `enable row level security`, `revoke insert, update, delete on ... from anon, authenticated`, DESIGN 4.2절 표대로 select 권한과 select 정책. `qz_private` 스키마 생성
- [ ] **Step 2:** 사용자 승인 뒤 Supabase MCP `apply_migration`으로 적용
- [ ] **Step 3:** `setup-accounts.ts`(admin으로 시험 계정 만들기, email_confirm true, 프로필 insert)를 실행
- [ ] **Step 4: 시험 작성** `tests/db/tables.test.ts`

```ts
test('외부인은 대회 목록을 읽는다', async () => {
  const { error } = await anon().from('qz_contests').select('id');
  expect(error).toBeNull();
});
test.each(['qz_profiles','qz_contests','qz_contest_sources','qz_questions','qz_attempts','qz_responses'])(
  '로그인한 사용자도 %s에 직접 insert하지 못한다', async (t) => {
    await expectBlocked((await signedIn('setterA')).from(t).insert({}), '42501');
  });
test('외부인은 문항·자료·응시·응답을 읽어도 0행', async () => { /* 4개 테이블 select → error 또는 [] */ });
test('응시자는 남의 프로필을 읽지 못한다', async () => { /* playerA로 qz_profiles select → 자기 행 1개만 */ });
```

- [ ] **Step 5:** `npm run test:db -- tables` → PASS. 원문 출력을 보관(보고서용). 실패하면 원인 확인 뒤 고침
- [ ] **Step 6:** Supabase MCP로 테이블별 RLS 켜짐과 권한을 조회해 대화 화면을 남김(공고 3.3절 4번 둘째 화면)
- [ ] **Step 7:** `security-reviewer` 에이전트에게 마이그레이션을 검토시키고, 지적마다 시험으로 재현해 받아들일지 정함
- [ ] **Step 8: 커밋** `feat(db): qz 테이블, RLS, 권한 회수`

### Task 4: 프로필과 대회 함수

**Files:**
- Create: `supabase/migrations/<시각>_qz_contest_functions.sql`
- Test: `tests/db/contests.test.ts`

**Interfaces:**
- Produces(DB 함수, 오류는 `raise exception 'QZ_<코드>: <설명>'`)
  - `qz_choose_role(p_role text, p_display_name text) returns void` — `QZ_AUTH`, `QZ_ALREADY`, `QZ_INVALID`
  - `qz_create_contest(p_title text, p_starts_at timestamptz, p_ends_at timestamptz) returns uuid` — `QZ_ROLE`, `QZ_TIME`, `QZ_INVALID`
  - `qz_update_contest(p_id uuid, p_title text, p_starts_at timestamptz, p_ends_at timestamptz) returns void` — 위에 더해 `QZ_NOT_OWNER`, `QZ_STARTED`
  - `qz_save_source(p_contest_id uuid, p_text text) returns void`
  - `qz_contest_overview(p_contest_id uuid) returns jsonb` — 키: `id, title, starts_at, ends_at, reveal_at, server_now, setter_name, approved_count, is_setter, my_attempt`(`null | {id, status: 'in_progress'|'submitted'|'late'}`)
- Produces(시험 도우미, `helpers.ts`에 추가): `makeContest(owner: TestUser, startsInMin = 10, lengthMin = 60): Promise<string>`, `openNow(contestId: string): Promise<void>`(admin으로 `starts_at = now() - 1분`, `ends_at = now() + 59분`)

- [ ] **Step 1: 실패하는 시험 작성** — 기대값

| 시험 | 기대 |
|---|---|
| noRole이 `qz_choose_role('player','새이름')` 두 번 | 첫째 성공, 둘째 `QZ_ALREADY` (A-06) |
| playerA가 `qz_choose_role('setter', …)` | `QZ_ALREADY` (A-06) |
| `qz_choose_role('admin', …)` | `QZ_INVALID` |
| playerA가 `qz_profiles`의 setterB 행을 update(표시 이름, 역할) | 42501 (A-07) |
| playerA가 `qz_create_contest` | `QZ_ROLE` (A-16) |
| setterA가 시작 1분 전(과거) | `QZ_TIME` (A-20) |
| 길이 정확히 6분, 정확히 24시간 | 성공 (Review Focus 1) |
| 길이 5분 59초, 24시간 1초 | `QZ_TIME` 또는 check 위반 (A-20) |
| setterB가 setterA 대회 `qz_update_contest` | `QZ_NOT_OWNER` (A-17) |
| `openNow` 뒤 setterA가 `qz_update_contest` | `QZ_STARTED` (A-18) |
| anon이 `qz_contest_overview` | 성공, `is_setter = false`, `my_attempt = null` |
| anon이 `qz_create_contest` | 권한 오류(42501) |

- [ ] **Step 2:** `npm run test:db -- contests` → FAIL(함수 없음)
- [ ] **Step 3:** DESIGN 4.3절대로 함수 작성. 공통 머리말: `security definer`, `set search_path = ''`, `auth.uid()` null이면 `QZ_AUTH`. 함수마다 `revoke execute ... from public, anon, authenticated` 뒤 필요한 역할에만 `grant`
- [ ] **Step 4:** 사용자 승인 뒤 MCP로 적용, `npm run test:db -- contests` → PASS
- [ ] **Step 5: 커밋** `feat(db): 역할 선택과 대회 함수`

### Task 5: 문항과 승인 함수

**Files:**
- Create: `supabase/migrations/<시각>_qz_question_functions.sql`
- Test: `tests/db/questions.test.ts`

**Interfaces:**
- Produces
  - `qz_private.question_problems(p_question_id uuid) returns text[]` — 원소는 `'superlative_without_criterion' | 'evidence_missing' | 'evidence_not_in_source' | 'evidence_source_missing' | 'duplicate_choices'`
  - `qz_save_question(p_contest_id uuid, p_question_id uuid, p_body text, p_choices text[], p_correct int, p_criterion text, p_evidence text, p_evidence_source text, p_origin text) returns uuid`
  - `qz_delete_question(p_id uuid) returns void`, `qz_approve_question(p_id uuid) returns void`(`QZ_PROBLEMS`), `qz_unapprove_question(p_id uuid) returns void`
  - `qz_question_problems(p_id uuid) returns text[]`
- Produces(시험 도우미): `addApprovedQuestions(owner: TestUser, contestId: string, n: number): Promise<string[]>` — 자료 저장 뒤 근거가 자료에 있는 문항 n개를 저장·승인

- [ ] **Step 1: 실패하는 시험 작성** — 자료: `'한라산은 남한에서 가장 높은 산이다.\r\n높이는 1947미터이다.'`

| 시험 | 기대 |
|---|---|
| 본문 「가장 높은 산은?」, 기준 빈칸 | problems에 `superlative_without_criterion`, 승인 `QZ_PROBLEMS` (A-19) |
| 선택지 하나에만 「최대」가 있고 기준 빈칸 | 같은 문제 |
| 근거 「한라산은 남한에서 가장 높은 산이다. 높이는 1947미터이다.」(줄바꿈 대신 공백) | `evidence_not_in_source` 없음 (Review Focus 3) |
| 근거 「한라산은 남한에서 제일 높은 산이다.」 | `evidence_not_in_source` |
| 출처 `'   '` | `evidence_source_missing` |
| 선택지 `['1947','1950',' 1947 ','2000']` | `duplicate_choices` |
| 모든 조건 충족 | `[]`, 승인 성공 |
| setterB가 setterA 대회에 저장·승인·삭제 | `QZ_NOT_OWNER` (A-17) |
| 승인한 문항을 `qz_save_question`으로 고침 | 저장 뒤 `approved = false` (A-21) |
| `openNow` 뒤 저장·삭제·승인·승인 취소 | 모두 `QZ_STARTED` (A-18) |
| playerA가 `qz_question_problems`, `qz_questions` select | 막힘 또는 0행 (A-32) |
| `p_correct = 5`, 선택지 3개 | `QZ_INVALID` |

- [ ] **Step 2:** FAIL 확인 → **Step 3:** DESIGN 4.4절대로 구현(공백 정규화: `regexp_replace(trim(x), '\s+', ' ', 'g')`) → **Step 4:** 승인 뒤 적용, PASS 확인
- [ ] **Step 5: 커밋** `feat(db): 문항 저장과 승인 조건 검사`

### Task 6: 응시, 응답, 제출, 화면 이탈 함수

**Files:**
- Create: `supabase/migrations/<시각>_qz_attempt_functions.sql`
- Test: `tests/db/attempts.test.ts`

**Interfaces:**
- Produces
  - `qz_start_attempt(p_contest_id uuid) returns uuid` — `QZ_ROLE`, `QZ_NOT_OPEN`, `QZ_QUESTION_COUNT`, `QZ_ALREADY`
  - `qz_attempt_view(p_attempt_id uuid) returns jsonb` — 키: `attempt_id, contest_id, started_at, deadline_at, server_now, submitted, leave_count, questions: [{question_id, body, choices: [{no, text}], my_choice}]`. **`correct_choice` 키가 어디에도 없음**
  - `qz_save_response(p_attempt_id uuid, p_question_id uuid, p_choice int) returns void` — `QZ_SUBMITTED`, `QZ_INVALID`
  - `qz_submit_attempt(p_attempt_id uuid, p_answers jsonb) returns jsonb` — `p_answers`는 `{"<question_id>": 1~4}`. 돌려줌: `{status: 'submitted'|'late', score}`
  - `qz_record_leave(p_attempt_id uuid) returns int`
- Produces(시험 도우미): `ageAttempt(attemptId: string, seconds: number): Promise<void>`(admin으로 `started_at = now() - seconds`)

- [ ] **Step 1: 실패하는 시험 작성**

| 시험 | 기대 |
|---|---|
| 시작 전 대회에 playerA 시작 | `QZ_NOT_OPEN` (A-13) |
| admin으로 종료 시각을 과거로 옮긴 뒤 시작 | `QZ_NOT_OPEN` (A-13) |
| 승인 4개, 21개 | `QZ_QUESTION_COUNT` (A-14) |
| setterA가 자기 대회 시작 | `QZ_ROLE` (A-15) |
| playerA가 같은 대회 `Promise.all`로 2번 시작 | 하나 성공, 하나 `QZ_ALREADY`, 응시 행 1개 (A-12) |
| `qz_attempt_view`의 JSON 문자열 | `correct_choice`, `correct` 글자가 없음 (A-02) |
| 같은 응시 `qz_attempt_view` 2번 | 문항·선택지 순서 같음 (R-ATT-5) |
| playerB가 playerA 응시로 view·save·submit·leave | 모두 막힘 (A-04·23) |
| 다른 대회 문항 id, 선택 0, 5로 save | `QZ_INVALID` (A-22) |
| `ageAttempt(299)` 뒤 제출 | `status = 'submitted'` (Review Focus 2) |
| `ageAttempt(301)` 뒤 제출 | `status = 'late'`, `score = 0` (A-11·29) |
| `ageAttempt(315)`, admin으로 `ends_at`도 과거로 옮긴 뒤 `qz_attempt_view` → `qz_save_response` → 제출 | 문항 그대로 보이고 저장 성공, `status = 'late'` (보충 1번, R-SUB-10) |
| 응시 시작 뒤 admin으로 `ends_at`을 1분 전으로 옮기고 바로 제출 | `status = 'submitted'` (R-SUB-5) |
| 제출 뒤 다시 제출, save | `QZ_SUBMITTED` (A-09·10) |
| playerA가 `qz_attempts`를 update(score)·delete | 42501 (A-08·12) |
| `qz_record_leave` 2번 | 1, 2를 돌려줌. 제출 뒤 `QZ_SUBMITTED` |
| 응시 시작 전 playerB가 `qz_attempt_view`로 문항을 읽으려 함(자기 응시 없음) | 막힘 (A-31) |

- [ ] **Step 2:** FAIL → **Step 3:** 구현(섞기는 `order by random()`, 제출은 응시 행 `for update`) → **Step 4:** 적용, PASS
- [ ] **Step 5: 커밋** `feat(db): 응시, 제출, 채점, 화면 이탈 기록`

### Task 7: 결과, 순위표, 응시 목록 함수

**Files:**
- Create: `supabase/migrations/<시각>_qz_result_functions.sql`
- Test: `tests/db/results.test.ts`

**Interfaces:**
- Produces
  - `qz_my_result(p_contest_id uuid) returns jsonb` — `null`(응시 없음) 또는 `{status, score, revealed, rows: [{question_id, body, my_choice: {no, text} | null, correct_choice?: {no, text}}]}`. `revealed = false`면 `correct_choice` 키 자체가 없음
  - `qz_leaderboard(p_contest_id uuid) returns table(rank int, display_name text, score int, elapsed int)`
  - `qz_contest_attempts(p_contest_id uuid) returns table(attempt_id uuid, display_name text, started_at timestamptz, submitted_at timestamptz, is_late boolean, score int, leave_count int)`

- [ ] **Step 1: 실패하는 시험 작성**

| 시험 | 기대 |
|---|---|
| 응시자 3명: (3점, 100초), (3점, 100초), (2점, 50초) | rank `[1, 1, 3]` (R-LB-4) |
| (3점, 100.9초)와 (3점, 100.2초) | 둘 다 elapsed 100, 같은 순위 |
| 지각 1명, 미제출 1명 | 순위표에 없음 (A-28) |
| 순위표 결과의 키 | `rank, display_name, score, elapsed`뿐(이메일 없음) (A-05) |
| anon이 순위표 | 성공 (R-LB-6) |
| 공개 시각 전 `qz_my_result` | `revealed=false`, 어느 행에도 `correct_choice` 없음 (A-02) |
| admin으로 `ends_at`을 6분 전으로 옮긴 뒤 | `revealed=true`, 행마다 `correct_choice` (R-MY-4) |
| playerB가 playerA의 `qz_responses` select(공개 뒤) | 0행 (A-04) |
| playerB가 `qz_attempts` select | 자기 행만, playerA 지각 응시 안 보임 (A-30) |
| setterB가 setterA 대회 `qz_contest_attempts` | 막힘 또는 0행 (A-03) |
| setterA가 자기 대회 | `leave_count` 포함 (R-LEAVE-4) |

- [ ] **Step 2~4:** FAIL → 구현 → 적용, PASS. 이어서 `npm run test:db` 전체 PASS
- [ ] **Step 5:** `rls-probe` 스킬로 전체 결과를 A 번호 표로 정리, `security-reviewer`로 Task 3~7 마이그레이션 검토
- [ ] **Step 6: 커밋** `feat(db): 내 답안, 순위표, 응시 목록`

### Task 8: 서버 쪽 Supabase, 로그인, 역할 선택

**Files:**
- Create: `lib/supabase/server.ts`, `lib/supabase/middleware.ts`, `middleware.ts`, `lib/auth.ts`, `lib/errors.ts`, `lib/safe-next.ts`, `lib/types.ts`
- Create: `app/actions/auth.ts`, `app/auth/callback/route.ts`, `app/onboarding/page.tsx`
- Test: `tests/unit/errors.test.ts`, `tests/unit/safe-next.test.ts`

**Interfaces:**
- Produces
  - `createClient(): Promise<SupabaseClient>`(server.ts)
  - `getViewer(): Promise<{ userId: string; role: 'setter' | 'player' | null; displayName: string | null } | null>`(검증된 사용자 기준)
  - `toResultMessage(err: unknown): string` — `QZ_` 코드 → `막힘: …`, 그 밖 → `막힘: 요청을 처리하지 못했습니다`
  - `safeNextPath(next: string | null): string`
  - 서버 액션: `signInWithEmail(formData)`, `signInWithGithub()`, `signOut()`, `chooseRole(formData)` — 모두 `{ result: string }` 또는 redirect

- [ ] **Step 1: 실패하는 시험 작성**(A-26)

```ts
expect(safeNextPath('/contests/1')).toBe('/contests/1');
expect(safeNextPath('https://evil.example')).toBe('/');
expect(safeNextPath('//evil.example')).toBe('/');
expect(safeNextPath('/\\evil.example')).toBe('/');
expect(safeNextPath(null)).toBe('/');
expect(toResultMessage({ message: 'QZ_ALREADY: already' })).toMatch(/^막힘/);
expect(toResultMessage({ code: '42501' })).toMatch(/^막힘/);
expect(toResultMessage(new Error('x'))).toMatch(/^막힘/);
```

- [ ] **Step 2:** FAIL → **Step 3:** 구현. 사용자 검증은 Context7로 확인한 `@supabase/ssr` 권장 방식(`getUser` 또는 `getClaims`). `/auth/callback`은 `exchangeCodeForSession` 뒤 `safeNextPath`로 이동. 역할 없는 사용자는 `/onboarding`으로 보냄 → **Step 4:** PASS
- [ ] **Step 5:** 로컬에서 시험 계정으로 이메일 로그인 → 첫 화면에 이름·역할·`logout`, noRole 계정 → `/onboarding`으로 감을 Playwright MCP로 확인
- [ ] **Step 6: 커밋** `feat: 서버 쪽 로그인과 역할 선택`

### Task 9: 첫 화면과 대회 개최

**Files:**
- Modify: `app/page.tsx`
- Create: `app/contests/new/page.tsx`, `app/actions/contests.ts`, `lib/time.ts`, `components/ResultBox.tsx`
- Test: `tests/unit/time.test.ts`

**Interfaces:**
- Produces: `parseKstInput(text: string): Date`(형식이 틀리면 `throw new Error('QZ_INVALID: 시각 형식')`), `formatKst(d: Date | string): string`(예: `2026-12-15 09:00`), 서버 액션 `createContest(prev, formData)`, `<ResultBox message />`(`data-testid="result"`, `aria-live="polite"`)

- [ ] **Step 1: 실패하는 시험 작성**

```ts
expect(parseKstInput('2026-12-15T09:00').toISOString()).toBe('2026-12-15T00:00:00.000Z');
expect(parseKstInput('2026-12-15T09:00:30').toISOString()).toBe('2026-12-15T00:00:30.000Z');
expect(parseKstInput('2026-12-15T09:00:00+09:00').toISOString()).toBe('2026-12-15T00:00:00.000Z');
expect(parseKstInput('2026-12-15T00:00:00Z').toISOString()).toBe('2026-12-15T00:00:00.000Z');
expect(() => parseKstInput('')).toThrow(/QZ_INVALID/);
expect(() => parseKstInput('12/15 09:00')).toThrow(/QZ_INVALID/);
expect(formatKst('2026-12-15T00:00:00Z')).toBe('2026-12-15 09:00');
```

- [ ] **Step 2:** FAIL → **Step 3:** 구현. 시험은 `TZ=UTC`와 `TZ=Asia/Seoul` 두 번 돌려 결과가 같아야 함(`TZ=UTC npm run test:unit`과 `TZ=Asia/Seoul npm run test:unit`) → **Step 4:** PASS
- [ ] **Step 5:** 첫 화면: 대회 목록(시작 시각이 늦은 순, 각 행 `contest-link`. 시작 전·진행 중·끝난 대회 모두, `.limit()`·쪽 나누기·「더 보기」 없음, 보충 2번), 로그아웃 상태면 로그인 칸과 `login-github`, 출제자면 `contest-new` 링크. `/contests/new`: `contest-title`, `contest-starts`(`datetime-local`), `contest-ends`, `contest-save`. 저장 성공 → 대회 화면으로 이동, 실패 → `result`에 「막힘」
- [ ] **Step 6:** 로컬에서 제목 빈칸, 종료가 시작보다 앞, 과거 시작으로 저장해 각각 「막힘」이 나오는지 확인(Review Focus 5). 제목을 `<img src=x onerror=alert(1)>`로 저장해 목록과 대회 화면에 글자 그대로 보이고 경고 창이 뜨지 않는지 확인(A-25)
- [ ] **Step 7:** 모든 화면 위쪽에 「첫 화면으로」 링크(R-UI-6)를 `app/layout.tsx`에 둠
- [ ] **Step 8: 커밋** `feat: 첫 화면과 대회 개최`

### Task 10: 대회 화면 — 출제자 구역

**Files:**
- Create: `app/contests/[id]/page.tsx`, `components/SetterPanel.tsx`, `components/QuestionForm.tsx`, `components/DraftList.tsx`, `components/AttemptList.tsx`, `app/actions/questions.ts`

**Interfaces:**
- Consumes: `qz_contest_overview`, `qz_question_problems`, `qz_contest_attempts`, 문항 함수(Task 5)
- Produces: 서버 액션 `saveSource(prev, fd)`, `saveQuestion(prev, fd)`(`source-text` 값이 있으면 `qz_save_source`를 먼저 부름), `approveQuestion(prev, fd)`, `unapproveQuestion(prev, fd)`, `deleteQuestion(prev, fd)`. 수정은 초안의 「수정」 단추가 `QuestionForm`에 그 값을 채우고 숨은 칸 `question_id`를 둠

- [ ] **Step 1:** 화면 구성은 DESIGN 5.2절. 모든 방문자에게 대회 머리(이름, 시작·종료 시각을 `formatKst`로, 상태: 시작 전/진행 중/종료, R-CON-6)를 보임. `question-correct`는 `<select>`(1~4). 초안마다 남은 문제를 한국어로 보이고, 문제가 있으면 `question-approve`를 `disabled`. 승인한 문항에는 `question-approve` 없이 `question-unapprove`. 시작 뒤에는 입력 칸과 단추를 숨기고 「대회가 시작되어 고칠 수 없습니다」를 보임. 응시 목록은 행마다 `<td data-testid="leave-count">`
- [ ] **Step 2:** 초안 카드는 `<article>` 1개에 본문 `<p>`(글자)와 `question-approve`만 함께 두고, 카드 안에 입력 칸이나 다른 초안의 본문을 두지 않음(보충 5번, R-APP-6). 로컬에서 시험출제자A로 채점 순서(양식 1개 채움 → `question-save` → 그 본문이 보이는 초안의 `question-approve`)를 Playwright MCP로 따라가 승인됨을 확인. 자료 없이 저장한 문항은 승인 단추가 막히는지 확인
- [ ] **Step 3:** `testid-checker` 에이전트로 이 화면 검토
- [ ] **Step 4: 커밋** `feat: 대회 화면 출제자 구역`

### Task 11: AI 문항 초안

**Files:**
- Create: `lib/ai.ts`, `app/actions/ai.ts`
- Modify: `components/SetterPanel.tsx`(`ai-draft` 단추)
- Test: `tests/unit/ai.test.ts`

**Interfaces:**
- Produces
  - `type Draft = { body: string; choices: [string, string, string, string]; correct: 1|2|3|4; criterion: string; evidence: string }`
  - `parseDrafts(raw: string): Draft[]`(형식이 맞는 것만, 코드 블록 울타리 제거)
  - `requestDrafts(source: string, signal: AbortSignal): Promise<string>`(오픈라우터 응답의 본문 글)
  - 서버 액션 `generateDrafts(prev, fd): Promise<{ result: string }>`

- [ ] **Step 1: 실패하는 시험 작성**

```ts
const ok = { body: 'Q', choices: ['a','b','c','d'], correct: 2, criterion: '', evidence: 'e' };
expect(parseDrafts(JSON.stringify([ok]))).toHaveLength(1);
expect(parseDrafts('```json\n' + JSON.stringify([ok]) + '\n```')).toHaveLength(1);
expect(parseDrafts(JSON.stringify([ok, { ...ok, choices: ['a','b','c'] }, { ...ok, correct: 5 }]))).toHaveLength(1);
expect(parseDrafts('죄송합니다')).toEqual([]);
```

- [ ] **Step 2:** FAIL → **Step 3:** 구현. `generateDrafts`는 오픈라우터를 부르기 **전에** 그 대회 출제자이고 시작 전인지 `qz_contest_overview`로 확인하고, 아니면 「막힘」(A-24). 모델 `process.env.OPENROUTER_MODEL ?? 'nvidia/nemotron-3.5-super-vl:free'`, `max_tokens: 4096`, 제한 시간 90초(`AbortSignal.timeout`, 처음 45초에서 실제 호출 결과로 늘림), `export const maxDuration = 120`을 `app/contests/[id]/page.tsx`에(서버 액션은 page 단위, Vercel Hobby 상한 300초). 저장은 `qz_save_question(..., p_evidence_source => '', p_origin => 'ai')`. 0개거나 예외면 `실패: AI 초안을 만들지 못했습니다. 아래 칸에 문항을 직접 넣어 주세요.` → **Step 4:** PASS
- [ ] **Step 5:** 로컬에서 실제 호출 1회(초안 생김 또는 「실패」), `OPENROUTER_API_KEY`를 일부러 틀리게 한 실행 1회(「실패」와 안내)를 확인. 키 값은 출력하지 않음
- [ ] **Step 6: 커밋** `feat: AI 문항 초안과 실패 처리`

### Task 12: 응시자 구역, 응시 화면, 내 답안, 순위표

**Files:**
- Create: `components/PlayerPanel.tsx`, `components/MyAnswers.tsx`, `components/Leaderboard.tsx`, `app/contests/[id]/attempt/page.tsx`, `components/AttemptForm.tsx`(클라이언트), `app/actions/attempts.ts`
- Test: `tests/unit/leave.test.ts`

**Interfaces:**
- Produces
  - 서버 액션 `startAttempt(prev, fd)`(성공하면 응시 화면으로), `saveResponse(attemptId, questionId, choice)`, `submitAttempt(prev, fd)`, `recordLeave(attemptId): Promise<number>`
  - `createLeaveTracker(onLeave: () => void): { onVisibility(hidden: boolean): void; onBlur(): void; onFocus(): void }` — 「있음 → 자리 비움」 전환에서만 `onLeave`

- [ ] **Step 1: 실패하는 시험 작성** `tests/unit/leave.test.ts`

```ts
const f = vi.fn(); const t = createLeaveTracker(f);
t.onBlur(); t.onVisibility(true);      // 탭 전환: 둘이 함께 와도
expect(f).toHaveBeenCalledTimes(1);    // 1번
t.onVisibility(false); t.onFocus(); t.onBlur();
expect(f).toHaveBeenCalledTimes(2);
```

- [ ] **Step 2:** FAIL → **Step 3:** 구현 → **Step 4:** PASS
- [ ] **Step 5:** 대회 화면 응시자 구역: 조건(진행 중, 승인 5~20, 응시 없음)일 때만 `start-attempt`. 진행 중 응시가 있으면 표지 없는 「이어 풀기」 링크. 제출 뒤 `my-answers`(`my-score`, 행마다 `my-answer-row` 안에 `my-choice`, 공개 뒤에만 `correct-choice`). 공개 전 행에는 「정답」, 「오답」, 「맞음」, 「틀림」, ✓를 쓰지 않음. 순위표 `leaderboard-row` 안 `rank`, `name`, `score`, `elapsed`는 숫자만. 순위표는 모든 방문자에게 보임
- [ ] **Step 6:** 응시 화면은 DESIGN 5.3절. 문항 전체를 한 화면에, `answer-choice` 4개는 그 문항의 `attempt-question` 요소 안에(보충 3번). 제한 시간·종료 시각이 지나도 미제출이면 대회 화면으로 돌려보내지 않고 문항을 그대로 그림(보충 1번). 남은 시간은 `deadline_at - server_now`를 기준으로 셈. 5분이 지나도 `submit-answers`는 그대로. 결과 `제출: 점수 n` / `지각: …`
- [ ] **Step 7:** 로컬에서 시험응시자A로 응시 → 새로 고침해 같은 순서와 고른 답 유지 → 다른 탭 갔다 오기(횟수 1) → 제출 → 대회 화면의 내 답안과 순위표 확인. 외부인 창으로 첫 화면 → 대회 링크 → 순위표 확인
- [ ] **Step 8: 커밋** `feat: 응시, 내 답안, 순위표`

### Task 13: 화면 흐름 시험(Playwright)

**Files:**
- Create: `tests/e2e/grader-flow.spec.ts`, `tests/e2e/testids.ts`(공고 2.6.11항 점검 코드를 함수로)
- Modify: `playwright.config.ts`(`BASE_URL` 환경 변수, 없으면 `http://localhost:3000`)

- [ ] **Step 1:** 시험 작성 — 시험출제자A 로그인 → 대회 개최(시작 2분 뒤, 길이 10분) → 자료 저장 → 문항 5개 저장·승인 → 시작까지 대기 → 시험응시자A 응시·제출 → `result` 「제출」 → 내 답안 → 순위표 → 외부인으로 순위표. 화면마다 `testids.ts` 결과의 ② 줄이 「없음」. 승인은 「본문 글자를 가진 `article`」을 찾아 그 안의 `question-approve`를 누름(보충 5번). 첫 화면의 `contest-link` 수가 admin으로 센 `qz_contests` 행 수와 같은지 확인(끝난 대회 포함, 보충 2번)
- [ ] **Step 2:** 지각 시험(별도, `test.slow()`): 응시 뒤 315초 기다림 → 응시 화면을 **다시 열어**(새로 고침) 문항·선택지가 남아 있는지 확인 → 답을 고르고 제출 → 「지각」(보충 1번). 같은 시험에서 `answer-choice`가 모두 어떤 `attempt-question` 안에 있는지 `locator('[data-testid=attempt-question] [data-testid=answer-choice]')` 수 = 문항 수 × 4로 확인(보충 3번), 순위표에 없음
- [ ] **Step 3:** `npm run test:e2e` → PASS(로컬)
- [ ] **Step 4: 커밋** `test: 채점 순서 화면 시험`

### Task 14: 배포와 깃허브 로그인

사용자 작업 U-4, U-5가 필요하다.

- [ ] **Step 1:** 작업 브랜치들을 `main`에 합치고 푸시(사용자 승인 뒤) → Vercel Production 배포
- [ ] **Step 2:** 배포 주소에서 `build-sha`가 최신 커밋 앞 7자리인지 확인. 다르면 Vercel의 System Environment Variables 노출 설정을 확인
- [ ] **Step 3:** `login-github` → 깃허브 인증 화면 → 배포 주소로 복귀, 역할 선택까지 확인(보고서 3.3절 7번 화면)
- [ ] **Step 4:** `BASE_URL=<배포 주소> npm run test:e2e` → PASS
- [ ] **Step 5:** 키 노출 점검: 배포 페이지 소스와 `_next/static/**/*.js`를 내려받아 `sk-or-`, `sb_secret_`, `service_role` 검색 → 0건. `git log -p --all`에서 같은 검색 → 0건 (A-27)
- [ ] **Step 6:** `README.md`에 앱 주소, 역할별 쓰는 법(3줄 안팎), 접근 제한 방식(「2가지 방식을 함께 씀」), 바꾼 DB 구조(DESIGN 4.1절의 더한 열·테이블) 작성 → 커밋

### Task 15: 채점용 계정

사용자 작업 U-6 뒤에 한다.

- [ ] **Step 1:** Supabase MCP로 공고 4.2절 표의 이메일 5개가 `auth.users`에 있고 이메일 확인됨인지 조회
- [ ] **Step 2:** 사용자 승인 뒤 MCP로 `qz_profiles`에 넣음: 출제자1·출제자2(`setter`), 응시자1~3(`player`)
- [ ] **Step 3:** 사용자가 배포 앱에서 출제자1, 응시자1로 로그인해 역할이 맞는지 확인(비밀번호는 사용자가 입력)

### Task 16: 허점 재점검

- [ ] **Step 1:** `npm run test:db` 전체를 다시 실행하고 원문 출력을 `git log -1 --oneline`과 함께 보관
- [ ] **Step 2:** 배포 앱 브라우저 콘솔에서 publishable 키로 A-01, A-02, A-06, A-08, A-31을 직접 요청(강의 8.5.3.2목 방식)해 화면을 캡처(`build-sha`가 보이게)
- [ ] **Step 3:** `security-reviewer`로 저장소 전체 검토. 지적마다 직접 재현해 보고, 맞으면 시험 → 고침 → 커밋, 틀리면 확인 결과를 남김
- [ ] **Step 4:** Supabase MCP로 public 스키마에서 RLS가 꺼진 표와 `true` 정책이 있는 표를 조회 → `qz_` 표가 없어야 함(강의 8.5.3.1목 b.4))

### Task 17: 마감 처리(12/14)

- [ ] **Step 1:** Supabase MCP로 테이블, 제약, 정책, 함수, 권한을 SQL로 내보내 `db/schema.sql` 작성 → 커밋
- [ ] **Step 2:** `git status`가 깨끗한지 확인 → `git tag final` → `git push origin main --tags`
- [ ] **Step 3:** 공고 4.1절 4번 ④~⑤로 zip 만들기(`git clone . ../제출용`, `tar -a -c -f`), `tar -tf ... | Select-String '.git/HEAD'`로 `.git` 확인
- [ ] **Step 4:** 마감 뒤에는 아무것도 바꾸지 않음. 특히 「앱 코드」(보충 6번: `*.md`, 맨 위 `docs/`·`report/`·`.claude/`·`tests/`, `*.test.*`·`*.spec.*` 밖의 모든 파일. `package.json`, 잠금 파일, 설정 파일, `db/schema.sql`, `public/` 포함)는 마감 전에 확정함. 12/15 08:00 전에 저장소 공개 전환, 채점 기간 DB 일시정지 여부 확인(사용자)
