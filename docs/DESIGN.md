<!-- 생성: 2026-12-04 21:21 (KST) -->

# 설계: 공정한 온라인 퀴즈 대회 웹 앱

- 근거: `docs/PRD.md`(커밋 `2d9e836`), `docs/기말 과제 공고 261126.md`(커밋 `6e1244f`, 이하 「공고」), `docs/기말 과제 공고 보충 261208.md`(이하 「보충」)
- 요구사항 번호(`R-…`)와 악용 사례 번호(`A-…`)는 PRD의 번호임
- 「제안」 표시는 사용자 확인 없이 설계자가 정한 것임. 다르게 원하면 고침

## 1. 목표와 반목표

- 목표: PRD의 요구사항을 모두 지키고, A-01~A-32의 직접 요청을 **DB가** 막는 앱
- 반목표(기능은 돌아가도 실패로 보는 것)
  - 화면에서 단추만 숨기고 DB는 열려 있음
  - 서버 코드가 secret 키로 DB에 접속해 RLS가 실제로는 걸리지 않음(강의 8.6.1항)
  - 채점 프로그램이 표지를 못 찾거나, 자동 제출 같은 친절한 동작이 채점 순서를 깨뜨림(4.6절)
  - 클로드의 「확인했다」를 직접 실행 결과 없이 믿음

## 2. 접근 방식(Approaches)

| 방식 | 내용 | 장점 | 단점 | 결정 |
|---|---|---|---|---|
| A. 강의 7장 방식만 | 서버 코드가 관리자 권한으로 DB에 접속하고, 규칙은 서버 코드에서만 검사 | 익숙함 | publishable 키가 제출물로 공개되므로(공고 4.1절 3번) RLS가 없으면 DB가 그대로 열림. 서버 코드 한 곳만 빠져도 뚫림 | 버림 |
| B. 강의 8장 방식 중심 | 브라우저가 publishable 키로 DB에 직접 접속하고 RLS로만 막음 | 서버 코드가 적음 | 5분 제한, 지각 판정, 채점, 정답 숨기기는 정책만으로 표현하기 어려워 결국 DB 함수가 필요함. AI 키를 둘 서버가 따로 필요함 | 버림 |
| **C. 두 방식을 함께(사용자 토큰)** | Next.js 서버가 **publishable 키 + 로그인한 사용자의 토큰**으로 DB에 접속. 읽기는 RLS, 쓰기는 규칙을 검사하는 DB 함수로만 | 서버 코드의 검사와 DB 검사가 두 겹이 됨(강의 8.6.1항). 브라우저 콘솔에서 직접 보낸 요청도 같은 DB 함수를 거침 | 규칙을 서버와 DB 두 곳에 두므로 바꿀 때 함께 맞춰야 함 | **사용자가 선택(2026-12-04)** |

- 앱은 Supabase secret 키를 **쓰지 않음**. secret 키는 로컬 시험의 준비 단계(7.3절)에서만 쓰고, 저장소와 Vercel에는 두지 않음

## 3. 전체 구조

```
브라우저 ──(쿠키: Supabase 로그인 세션)──▶ Next.js 서버 (Vercel)
                                          │  서버 컴포넌트: 화면 데이터 읽기
                                          │  서버 액션: 쓰기 요청 → DB 함수 호출
                                          │  AI 초안: 오픈라우터 호출(서버 환경 변수의 키)
                                          ▼
                     Supabase (publishable 키 + 사용자 토큰 → anon/authenticated 역할)
                       ├─ qz_ 테이블: RLS 켬, 쓰기 권한 회수(revoke)
                       ├─ public 스키마의 qz_ 함수: 규칙 검사 후 쓰기(security definer)
                       └─ qz_private 스키마: 내부 도우미 함수(공개 API에 노출 안 됨)
```

- 기술: Next.js(App Router, TypeScript), `@supabase/ssr`, Supabase(Postgres, Auth), Vercel, 오픈라우터
  - 판(버전)은 구현 계획 단계에서 Context7로 최신 문서를 확인해 정함
- 브라우저 코드는 Supabase에 직접 접속하지 않음. 모든 DB 요청은 Next.js 서버에서 그 사용자의 토큰으로 보냄
  - 그래도 publishable 키는 공개된 것으로 간주함(채점이 이 키로 직접 요청할 수 있음, PRD R-SEC-2). 그래서 **보호의 기준선은 DB**임
- 환경 변수

| 이름 | 어디에 | 브라우저로 가는가 |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Vercel, `.env.local` | 감(공개 값) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel, `.env.local` | 감(공개 값) |
| `OPENROUTER_API_KEY` | Vercel, `.env.local` | **안 감** |
| `OPENROUTER_MODEL` | Vercel, `.env.local` | 안 감 |
| `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA` | Vercel이 자동으로 넣음 | 감 |
| `SUPABASE_SECRET_KEY` | **로컬 `.env.test`에만**(시험 준비용) | 안 감, Vercel에 넣지 않음 |

## 4. DB 설계

### 4.1 테이블

공고 2.7.3항의 열은 이름 그대로 두고, 필요한 열과 테이블을 더함. 바꾼 것은 `README.md`에 적음(R-DB-4).

**`qz_profiles`** — 사용자 1명당 1행

| 열 | 형 | 제약 | 비고 |
|---|---|---|---|
| `user_id` | uuid | PK, `auth.users(id)` 참조, on delete cascade | 공고 열 |
| `display_name` | text | not null, 1~30자(앞뒤 공백 제거 후) | 공고 열 |
| `role` | text | not null, `setter` 또는 `player` | 공고 열. 역할을 고를 때 행을 만들므로 null이 없음 |
| `created_at` | timestamptz | default `now()` | 더함 |

**`qz_contests`**

| 열 | 형 | 제약 | 비고 |
|---|---|---|---|
| `id` | uuid | PK, default `gen_random_uuid()` | 공고 열 |
| `setter_id` | uuid | not null, `qz_profiles(user_id)` 참조 | 공고 열 |
| `title` | text | not null, 1~100자 | 공고 열 |
| `starts_at` | timestamptz | not null | 공고 열 |
| `ends_at` | timestamptz | not null, `ends_at - starts_at` between 6분 and 24시간 | 공고 열 |
| `created_at` | timestamptz | default `now()` | 더함 |

- 「시작 시각은 지금 이후」(R-CON-3)는 저장하는 순간에만 맞는 조건이라 check 제약이 아니라 DB 함수에서 검사함

**`qz_contest_sources`** — 대회의 자료(새 테이블)

| 열 | 형 | 제약 | 비고 |
|---|---|---|---|
| `contest_id` | uuid | PK, `qz_contests(id)` 참조, on delete cascade | |
| `source_text` | text | not null, 최대 20,000자 | 붙여 넣은 자료(R-Q-4) |
| `updated_at` | timestamptz | default `now()` | |

- 자료를 `qz_contests`에 두지 않고 나눈 까닭: 대회 목록(`qz_contests`)은 외부인도 읽어야 하지만 자료는 출제자만 읽어야 함(R-Q-7). 테이블을 나누면 RLS를 행 단위로 따로 걸 수 있음

**`qz_questions`**

| 열 | 형 | 제약 | 비고 |
|---|---|---|---|
| `id` | uuid | PK | 공고 열 |
| `contest_id` | uuid | not null, `qz_contests(id)` 참조 | 공고 열 |
| `body` | text | not null, 1~500자 | 공고 열 |
| `choices` | text[] | `array_length = 4`, 각 1~200자 | 공고 열 |
| `correct_choice` | smallint | 1~4 | 공고 열(섞기 전 번호) |
| `approved` | boolean | not null, default false | 공고 열 |
| `criterion` | text | not null, default `''` | 판단 기준(더함) |
| `evidence` | text | not null, default `''` | 근거 문장(더함) |
| `evidence_source` | text | not null, default `''` | 근거의 출처(더함) |
| `origin` | text | `manual` 또는 `ai` | 어떻게 만든 초안인지(더함) |
| `created_at`, `updated_at` | timestamptz | | 더함 |

- `correct_choice`는 이 테이블에 그대로 둠. 이 테이블은 RLS로 **그 대회의 출제자만** 읽을 수 있어 정답이 새지 않음(4.2절). 응시자와 외부인은 이 테이블 대신 DB 함수가 돌려주는 「정답을 뺀 결과」만 받음

**`qz_attempts`**

| 열 | 형 | 제약 | 비고 |
|---|---|---|---|
| `id` | uuid | PK | 공고 열 |
| `contest_id` | uuid | not null | 공고 열 |
| `player_id` | uuid | not null, `qz_profiles(user_id)` 참조 | 공고 열 |
| `started_at` | timestamptz | not null, default `now()` | 공고 열. DB 함수만 넣음 |
| `submitted_at` | timestamptz | null이면 미제출 | 공고 열 |
| `score` | smallint | null이면 미제출 | 공고 열 |
| `is_late` | boolean | not null, default false | 지각 제출(더함) |
| `leave_count` | integer | not null, default 0, 0 이상 | 화면 이탈 횟수(더함) |
| `question_order` | uuid[] | not null | 이 응시의 문항 순서(더함) |
| `choice_orders` | jsonb | not null | 문항 id → 선택지 순서 `[3,1,4,2]`(더함) |

- `unique (contest_id, player_id)`: 한 대회에 한 번만 응시(R-ATT-3). 동시에 두 번 눌러도 둘째 요청은 제약에 걸림(A-12)
- 순서를 응시 시작 때 정해 저장하므로 새로 고쳐도 순서가 같음(R-ATT-5)

**`qz_responses`**

| 열 | 형 | 제약 | 비고 |
|---|---|---|---|
| `attempt_id` | uuid | `qz_attempts(id)` 참조 | 공고 열 |
| `question_id` | uuid | `qz_questions(id)` 참조 | 공고 열 |
| `choice` | smallint | 1~4 | 공고 열(섞기 전 번호) |
| `updated_at` | timestamptz | | 더함 |

- PK `(attempt_id, question_id)`

### 4.2 권한과 RLS

원칙: **모든 `qz_` 테이블은 RLS를 켜고, `anon`과 `authenticated`의 insert, update, delete 권한을 회수함.** 쓰기는 4.3절의 DB 함수로만 함. 읽기는 아래 select 정책으로만 함.

| 테이블 | select 권한 | select 정책(RLS) | 쓰기 |
|---|---|---|---|
| `qz_profiles` | authenticated | 자기 행만(`user_id = auth.uid()`) | 함수만 |
| `qz_contests` | anon, authenticated | 모두(대회 목록은 공개, R-UI-1) | 함수만 |
| `qz_contest_sources` | authenticated | 그 대회의 출제자만 | 함수만 |
| `qz_questions` | authenticated | 그 대회의 출제자만 | 함수만 |
| `qz_attempts` | authenticated | 자기 응시, 또는 그 대회의 출제자 | 함수만 |
| `qz_responses` | authenticated | 자기 응시의 응답, 또는 그 대회의 출제자 | 함수만 |

- 남의 이름, 순위, 문항(응시 중)처럼 테이블 정책만으로는 나눌 수 없는 읽기는 4.3절의 읽기 함수가 **필요한 열만** 돌려줌
- 왜 쓰기 정책 대신 권한 회수인가: 강의 8.5.3.1목은 정책이 막는지 확인하려고 revoke를 하지 않았음. 이 앱은 쓰기 규칙(시각, 횟수, 승인 조건)이 정책으로 표현하기 어려우므로, 쓰기 자체를 함수로 모으고 테이블 쓰기는 1단계(권한)와 2단계(RLS, 쓰기 정책 없음) 모두에서 막음
- 뷰는 만들지 않음. Postgres 뷰는 기본적으로 만든 사람의 권한으로 실행되어 RLS를 건너뛸 수 있기 때문임

### 4.3 DB 함수

- 공개 함수(`public` 스키마, 이름이 `qz_`로 시작)는 브라우저 콘솔에서도 부를 수 있다고 보고, **함수 안에서** 모든 규칙을 검사함
- 모두 `security definer`, `set search_path = ''`(스키마 이름을 붙여 씀). 함수 첫 줄에서 `auth.uid()`를 확인함
- 실행 권한: Postgres는 새 함수의 execute를 `public`에 주고, Supabase는 `public` 스키마의 새 함수에 `anon`, `authenticated` 권한을 기본으로 줌. 그래서 모든 함수에서 `public`, `anon`, `authenticated`의 execute를 먼저 회수한 뒤, 표의 「부르는 역할」에만 다시 줌. 적용 뒤 Supabase MCP로 함수별 권한을 조회해 확인함
- 시각은 모두 DB의 `now()`(서버 시각)임(R-SUB-2)
- 거절은 `raise exception 'QZ_코드: 설명'`으로 함. 서버는 코드를 보고 「막힘: …」 글로 바꿈(5.4절)

**쓰기 함수**

| 함수 | 부르는 역할 | 검사 | 하는 일 | 요구·악용 |
|---|---|---|---|---|
| `qz_choose_role(p_role, p_display_name)` | authenticated | 로그인함, 프로필이 아직 없음, 역할이 `setter`/`player` | 프로필 행 만듦 | R-ROLE-2·3, A-06·07 |
| `qz_create_contest(p_title, p_starts_at, p_ends_at)` | authenticated | 역할 `setter`, `p_starts_at > now()`, 길이 6분~24시간 | 대회 만듦. `setter_id`는 `auth.uid()`로 채움(인자로 받지 않음) | R-CON-1·3·4, A-16·20 |
| `qz_update_contest(p_id, p_title, p_starts_at, p_ends_at)` | authenticated | 그 대회 출제자, `now() < 기존 starts_at`, 새 시각도 위 조건 | 대회 고침 | R-CON-7, A-18 |
| `qz_save_source(p_contest_id, p_text)` | authenticated | 그 대회 출제자, 시작 전 | 자료 저장(있으면 덮어씀) | R-Q-4, A-17·18 |
| `qz_save_question(p_contest_id, p_question_id, p_body, p_choices, p_correct, p_criterion, p_evidence, p_evidence_source, p_origin)` | authenticated | 그 대회 출제자, 시작 전, 형식(4개, 1~4) | `p_question_id`가 null이면 새 초안, 아니면 고침. **고치면 `approved = false`로 되돌림** | R-Q-1·3, A-17·18·21 |
| `qz_delete_question(p_id)` | authenticated | 그 대회 출제자, 시작 전 | 문항 지움 | R-APP-4, A-18 |
| `qz_approve_question(p_id)` | authenticated | 그 대회 출제자, 시작 전, 초안 상태, `qz_private.question_problems()`가 빈 배열 | `approved = true` | R-APP-2·4, A-19 |
| `qz_unapprove_question(p_id)` | authenticated | 그 대회 출제자, 시작 전 | `approved = false` | R-APP-4 |
| `qz_start_attempt(p_contest_id)` | authenticated | 역할 `player`, 그 대회 출제자 아님, `starts_at <= now() < ends_at`, 승인 문항 5~20개, 이 대회 응시 없음 | 승인 문항을 무작위로 섞은 `question_order`, 문항마다 `[1,2,3,4]`를 섞은 `choice_orders`를 만들어 응시 행 만듦 | R-ATT-2·3·5, A-12~15 |
| `qz_save_response(p_attempt_id, p_question_id, p_choice)` | authenticated | 자기 응시, 미제출, 문항이 그 응시의 `question_order`에 있음, 선택 1~4 | 응답 저장(있으면 고침) | R-ATT-4, A-09·22 |
| `qz_submit_attempt(p_attempt_id, p_answers jsonb)` | authenticated | 자기 응시, 미제출(행을 `for update`로 잠금), 각 답이 위와 같은 조건 | 답을 저장하고 `submitted_at = now()`, `is_late = now() > started_at + 5분`, `score = 지각이면 0, 아니면 맞힌 수`. 결과(`submitted`/`late`, 점수) 돌려줌 | R-SUB-1~9, A-08~11·22·29 |
| `qz_record_leave(p_attempt_id)` | authenticated | 자기 응시, 미제출 | `leave_count = leave_count + 1`, 새 값 돌려줌. 줄이는 함수는 없음 | R-LEAVE-1, A-23 |

**읽기 함수**

| 함수 | 부르는 역할 | 돌려주는 것 | 요구·악용 |
|---|---|---|---|
| `qz_contest_overview(p_contest_id)` | anon, authenticated | 대회 이름·시각, 출제자 표시 이름, 승인 문항 수, 지금 서버 시각, 정답 공개 시각, 그리고 로그인했으면 「내가 출제자인가」, 「내 응시 상태(없음/진행 중/제출/지각)」 | R-CON-6, R-ATT-1 |
| `qz_leaderboard(p_contest_id)` | anon, authenticated | 제출했고 지각이 아닌 응시만: `rank`, `display_name`, `score`, `elapsed`. `rank()`로 매김 | R-LB-1~5, A-05·28·30 |
| `qz_attempt_view(p_attempt_id)` | authenticated | 자기 응시일 때만: 문항을 `question_order` 순서로, 선택지를 `choice_orders` 순서로(글과 섞기 전 번호), 지금까지 고른 답, `started_at`, 마감 시각, 서버 시각, `leave_count`, 제출 여부. **정답은 없음** | R-ATT-4~8, A-02·31 |
| `qz_my_result(p_contest_id)` | authenticated | 내 응시의 점수, 지각 여부, 문항마다 본문과 내 선택. **정답 공개 시각 뒤에만** 문항마다 정답 선택지를 더함 | R-MY-1~5, A-02·04 |
| `qz_contest_attempts(p_contest_id)` | authenticated | 그 대회 출제자일 때만: 응시마다 표시 이름, 시작·제출 시각, 지각 여부, 점수, `leave_count` | R-LEAVE-4, A-03 |
| `qz_question_problems(p_id)` | authenticated | 그 대회 출제자일 때만: 승인을 막는 문제 목록(4.4절) | R-APP-2 |

- 걸린 시간: `floor(extract(epoch from submitted_at - started_at))::int`(R-SUB-8)
- 순위: `rank() over (order by score desc, elapsed asc)`. 점수와 걸린 시간(초)이 모두 같으면 같은 순위이고 다음 순위는 건너뜀(1, 1, 3)(R-LB-4)
- 정답 공개 시각: `ends_at + interval '5 minutes'`(R-MY-1)
- 내부 도우미는 `qz_private` 스키마에 둠. 이 스키마는 Data API에 노출하지 않으므로 브라우저에서 부를 수 없음

### 4.4 승인 조건 검사(`qz_private.question_problems`)

문항 1개와 그 대회의 자료를 받아, 어긴 조건의 목록을 돌려줌. 빈 목록이면 승인 가능(R-APP-2).

| 조건 | 검사 방법 |
|---|---|
| (가) 최상급이면 판단 기준 | 본문이나 선택지 4개 가운데 하나에 「가장」, 「최초」, 「최고」, 「제일」, 「최대」, 「최소」가 들어 있고 `criterion`이 비어 있으면 문제 |
| (나) 근거 문장이 자료에 그대로 | `evidence`가 비어 있거나, 자료에 들어 있지 않으면 문제. 비교 전에 양쪽의 연속된 공백(줄바꿈 포함)을 공백 하나로 바꾸고 앞뒤 공백을 지움. **그 밖의 변형(대소문자, 문장부호)은 허용하지 않음** |
| (다) 근거의 출처 | `evidence_source`가 비어 있으면(공백만 있어도) 문제 |
| (라) 선택지 4개가 서로 다름 | 앞뒤 공백을 지운 값이 겹치면 문제 |

- 화면(5.3절)도 같은 함수(`qz_question_problems`)의 결과를 보여 줌. 검사 규칙을 TypeScript로 다시 짜지 않아 두 곳이 어긋나지 않게 함
- 「그대로」의 공백 처리: 자료를 붙여 넣을 때 줄바꿈이 바뀌는 일이 흔해 공백만 정규화함(제안)

### 4.5 계정과 프로필

- 깃허브 로그인: 처음 로그인하면 프로필이 없으므로 역할 선택 화면(`/onboarding`)으로 보냄. 표시 이름 칸은 깃허브 이름으로 미리 채움(사용자가 고칠 수 있음). **이메일은 표시 이름 기본값으로 쓰지 않음**(R-LB-2)
- 채점용 계정 5개(공고 4.2절 1번)
  - 사용자가 Supabase 대시보드 → Authentication → Add user로 직접 만들고, Auto confirm을 켬. **비밀번호는 클로드에게 알려 주지 않음**
  - 프로필 행(표시 이름, 역할)은 클로드가 Supabase MCP로 넣음(이메일로 `auth.users`의 id를 찾아 넣음)
- 이메일 가입: 앱에 가입 화면을 두지 않고, Supabase의 「Confirm email」을 켠 채로 둠. 누가 publishable 키로 가입 API를 불러도 메일 확인 전에는 로그인되지 않음(제안. PRD 10장의 열린 항목)

## 5. 화면과 서버 코드

### 5.1 경로

| 경로 | 누가 | 화면 | 주요 표지 |
|---|---|---|---|
| `/` | 모두 | 대회 목록, 로그인(이메일·비밀번호, 깃허브), 로그인했으면 이름·역할·로그아웃, 출제자에게는 대회 개최 링크 | `contest-link`, `login-*`, `logout`, `contest-new` |
| `/auth/callback` | 모두 | 깃허브 인증 뒤 세션 교환. `next`는 `/`로 시작하는 상대 경로만 허용(A-26) | |
| `/onboarding` | 역할 없는 사용자 | 역할 선택(출제자/응시자), 표시 이름. 「한 번 정하면 바꿀 수 없음」 안내 | |
| `/contests/new` | 출제자 | 대회 이름, 시작·종료 시각, 저장 | `contest-title`, `contest-starts`, `contest-ends`, `contest-save` |
| `/contests/[id]` | 모두 | 대회 화면(5.2절) | 아래 |
| `/contests/[id]/attempt` | 응시 중인 응시자 | 응시 화면(5.3절) | `attempt-question`, `answer-choice`, `submit-answers`, `result` |

- 모든 화면의 아래쪽 공통 영역(`app/layout.tsx`)에 `build-sha`와 `submitter`를 둠(R-UI-4)
  - `build-sha`: `NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA`의 앞 7자리. 값이 없으면(로컬) `local`
  - `submitter`: 코드의 상수(학번 끝 4자리와 이름. 사용자에게 받을 값)
- `/login`은 두지 않고 첫 화면에 로그인 칸을 둠(공고 2.6.1항이 둘 다 허용)
- 화면마다 위쪽에 「첫 화면으로」 링크를 둠(R-UI-6)

### 5.2 대회 화면(`/contests/[id]`)

한 화면에 역할별 구역을 둠. 채점 프로그램이 대회 링크로 연 화면에서 문항 칸, 승인 단추, 응시 시작 단추를 찾으므로(공고 2.6.1항) 다른 화면으로 나누지 않음.

```
┌ 대회 이름 / 시작 12-15 09:00 · 종료 12-15 10:00 (한국 시각) / 상태: 진행 중
├ [출제자 구역 — 그 대회 출제자에게만, 시작 전에만 입력 가능]
│   자료  [source-text            ] [source-save] [ai-draft]
│   문항  [question-body] [choice-1..4] [question-correct] [criterion] [evidence] [evidence-source] [question-save]
│   초안 목록: 초안마다 카드 1개 { 본문(글자) · 남은 문제(4.4절) · [question-approve] · [수정] · [삭제] }
│   승인 목록: 본문 · [승인 취소(question-unapprove)]   (승인 문항 수 n / 5~20)
│   응시 목록: 이름 · 시작 · 제출 · 지각 · 점수 · [leave-count]
├ [응시자 구역 — 응시자에게만]
│   응시 전 + 진행 중 + 승인 5~20: [start-attempt 응시 시작]
│   응시 중(미제출): [이어 풀기] (start-attempt 표지 없음. 제한 시간이나 종료 시각이 지나도 미제출이면 보임)
│   제출 뒤: my-answers { my-score, my-answer-row × n { my-choice, (공개 뒤) correct-choice } }
├ 순위표: leaderboard-row × n { rank · name · score · elapsed }
└ [result]
```

- 순위표와 내 답안을 대회 화면에 두므로 `leaderboard-link`, `my-answers-link`는 두지 않음(공고 2.6.7·2.6.8항: 화면에 없을 때만 필요)
- `question-save`는 `source-text`에 바뀐 내용이 있으면 자료도 함께 저장함. 채점 프로그램이 `source-save`를 누르지 않고 문항을 저장해도 근거 검사가 자료를 볼 수 있게 함
- 저장한 초안은 곧바로 초안 목록에 본문과 함께 보임(R-APP-5). 남은 문제가 있으면 `question-approve`를 누를 수 없게 하고(disabled) 문제를 글로 보여 줌(2.4절)
- 초안 카드(보충 5번, R-APP-6): 카드 1개(`<article>`)에 그 초안의 본문을 `<p>` 글자로 두고, 같은 카드에 `question-approve`를 둠. 카드 안에 입력 칸이나 다른 초안의 본문을 두지 않음. 「수정」은 카드 밖의 문항 양식에 값을 채움
- 첫 화면의 대회 목록(보충 2번, R-UI-1): 상태(시작 전·진행 중·끝남)와 상관없이 `qz_contests`의 모든 행을 한 화면에 보임. 조회에 `.limit()`, `.range()`, 쪽 나누기를 쓰지 않음. 정렬은 시작 시각이 늦은 순(새 대회가 위). Supabase Data API의 기본 최대 행 수(Max rows)보다 대회가 많아질 일은 없다고 보지만, 배포 전에 그 설정값을 확인함
- `question-correct`는 `<select>`(1~4)로 함(제안. 공고는 「넣거나 고름」 둘 다 허용)
- 시각 표시는 모두 `Intl.DateTimeFormat`에 `timeZone: 'Asia/Seoul'`을 넣어 만듦(서버 시간대와 무관)
- 금지된 동작의 단추는 숨김(시작 전 응시, 시작 뒤 문항 편집 등). 화면이 오래되어 서버가 거절하면 `result`에 「막힘: …」(R-UI-3)

### 5.3 응시 화면(`/contests/[id]/attempt`)

- 서버 컴포넌트가 `qz_attempt_view`로 문항을 받아 보이는 순서대로 그림. 응시가 없거나 제출했으면 대회 화면으로 돌려보냄
- **제한 시간이나 종료 시각이 지나도 미제출이면 돌려보내지 않고 문항과 선택지를 그대로 그림**(보충 1번, R-SUB-10). `qz_attempt_view`와 `qz_save_response`는 시각을 검사하지 않고 「자기 응시, 미제출」만 검사함
- 문항 전체를 한 화면에 그림. 「다음」 단추는 없음(보충 3번). 구조:

```
<section data-testid="attempt-question">      ← 문항마다 1개, 보이는 순서대로
  <p>본문</p>
  <button data-testid="answer-choice">…</button> × 4   ← 반드시 그 문항의 section 안
</section>
```

- 선택지는 `<button type="button" data-testid="answer-choice" aria-pressed>`로 함. 누르면 화면에 바로 표시하고, 서버 액션으로 `qz_save_response`를 불러 저장함(새로 고침해도 남음, R-ATT-4. PRD 10장의 열린 항목에 대한 제안)
- 남은 시간은 서버가 준 「마감 시각」과 「서버 시각」의 차로 계산해 보여 줌. 브라우저 시계는 쓰지 않음(A-29)
- **자동 제출은 하지 않음.** 5분이 지나면 「제한 시간이 지났습니다. 지금 내면 지각(0점)으로 기록됩니다」를 보이고 제출 단추는 그대로 둠
  - 까닭: 채점 프로그램은 5분 뒤 제출 단추를 눌러 `result`의 「지각」을 확인함. 자동 제출이 먼저 일어나면 그 시험이 실패함(R-SUB-4)
- 제출하면 `result`에 「제출: 점수 n」 또는 「지각: 제한 시간이 지나 0점으로 기록됨」을 보이고, 「대회 화면에서 내 답안 보기」 링크를 둠
- 화면 이탈 기록(R-LEAVE-1·3)
  - 「자리 비움」 = `document.hidden` 또는 창이 포커스를 잃음(`blur`)
  - 「있음 → 자리 비움」으로 바뀔 때만 1번 셈(탭 전환에서 `blur`와 `visibilitychange`가 함께 와도 1번)
  - 셀 때마다 `qz_record_leave`를 부르고, 돌려받은 값으로 「응시 화면을 n번 벗어났습니다. 이 횟수는 출제자에게 보입니다.」를 고침

### 5.4 서버 액션과 오류 표시

- 모든 쓰기는 서버 액션 → DB 함수 순서임. 서버 액션은 먼저 로그인과 역할을 확인하고(첫 겹), DB 함수가 다시 모두 확인함(둘째 겹)
- 서버에서 로그인한 사용자를 확인할 때는 쿠키의 세션을 그대로 믿지 않고 Supabase Auth 서버에 검증받는 함수(`getUser` 또는 `getClaims`)를 씀. 어느 함수가 맞는지는 구현 때 `@supabase/ssr` 최신 문서로 확인함
- 역할이 없는 로그인 사용자가 `/onboarding` 밖의 쓰기 화면(`/contests/new`, 응시)에 오면 `/onboarding`으로 보냄
- `result` 글의 첫 낱말(공고 2.6.6항)

| 상황 | `result` |
|---|---|
| 제출(제한 시간 안) | `제출: 점수 3` |
| 지각 제출 | `지각: 제한 시간이 지나 0점으로 기록됨` |
| DB 함수가 거절 | `막힘: 이미 응시했음` 등(오류 코드 → 한국어) |
| AI 초안 실패 | `실패: AI 초안을 만들지 못했습니다. 아래 칸에 문항을 직접 넣어 주세요.` |
| 그 밖의 성공 | `저장됨`, `승인됨` 등(첫 낱말이 위 4개와 겹치지 않게 함) |

- 화면마다 `result` 요소는 1개만 둠

### 5.5 한국 시각 해석

- 함수 `parseKstInput(text): Date`(서버에서만 씀)
  - `YYYY-MM-DDTHH:mm` 또는 `YYYY-MM-DDTHH:mm:ss`(시간대 없음) → 뒤에 `+09:00`을 붙여 해석
  - `+09:00`, `Z` 같은 시간대가 붙은 값 → 그대로 해석
  - 그 밖의 형식 → 「막힘: 시각 형식이 올바르지 않음」
- 서버(Vercel)의 시간대에 기대지 않음. `new Date('2026-12-15T09:00')`처럼 시간대 없는 문자열을 그대로 넣지 않음
- DB에는 `timestamptz`로 넣음

### 5.6 AI 문항 초안

- 서버 액션 `generateDrafts(contestId)`
  1. 로그인한 사용자가 그 대회 출제자이고 시작 전인지 확인(A-24)
  2. `source-text`의 자료를 먼저 저장(`qz_save_source`)
  3. 오픈라우터 `chat/completions`를 서버에서 호출. 모델은 `OPENROUTER_MODEL`(기본값 `nvidia/nemotron-3.5-super-vl:free`, `study_04`에서 동작 확인한 무료 모델)
  4. 자료에서 문항 5개를 JSON으로 달라고 요청(본문, 선택지 4개, 정답 번호, 판단 기준, 근거 문장). **근거의 출처는 AI에게 받지 않고 비워 둠**(AI는 자료를 어디서 가져왔는지 모름). 출제자가 채워야 승인됨
  5. 응답을 검사(JSON 형식, 선택지 4개, 정답 1~4)해 맞는 것만 `qz_save_question(..., origin = 'ai')`로 초안 저장
  6. 호출 실패, 시간 초과(90초), 형식 오류, 저장된 초안 0개 → `result`에 「실패: …」와 손으로 넣는 칸 안내(R-AI-2)
- 추론 모델이라 출력 토큰 대부분이 추론에 쓰이므로 `max_tokens`를 넉넉히(4096) 잡음(`study_04/CLAUDE.md`의 경험)
- 제한 시간: 처음에는 45초로 정했으나, Task 11에서 기본 모델의 응답이 20~46초로 들쭉날쭉해 45초에 걸려 실패한 일이 있어 90초로 늘림(2026-12-10). 오픈라우터는 머리말(200)을 먼저 보내고 본문을 나중에 보내므로 시간 제한은 본문을 읽는 중에도 걸리며, 이때도 「시간 초과」로 기록함
- 실행 시간 상한(`maxDuration`)은 120초. 서버 액션은 그것을 쓰는 page에 둠(Next.js 문서), 곧 `app/contests/[id]/page.tsx`. Vercel Hobby 상한은 300초(Fluid compute, Vercel 문서 2026-08-24 갱신판)

### 5.7 웹 보안 수칙

- 사용자가 넣은 글은 React가 이스케이프해 보임. `dangerouslySetInnerHTML`은 쓰지 않음(A-25)
- 로그인 뒤 돌아갈 주소는 상대 경로만 허용(A-26)
- 서버 액션은 Next.js의 기본 출처(Origin) 검사를 그대로 둠
- 키 검사: 배포 뒤 페이지 소스와 `_next/static`의 JS에서 `sk-or-`, `sb_secret_` 같은 문자열이 없는지 확인함(A-27, 시험 계획에 넣음)

## 6. 저장소 구조

```
app/                      화면(서버 컴포넌트)과 서버 액션
  layout.tsx              공통 아래쪽: build-sha, submitter
  page.tsx                첫 화면
  auth/callback/route.ts
  onboarding/page.tsx
  contests/new/page.tsx
  contests/[id]/page.tsx
  contests/[id]/attempt/page.tsx
lib/
  supabase/               서버용 Supabase 클라이언트(@supabase/ssr), 세션 갱신
  time.ts                 parseKstInput, formatKst
  errors.ts               DB 오류 코드 → 「막힘: …」
  ai.ts                   오픈라우터 호출과 응답 검사
middleware.ts             로그인 세션 갱신
supabase/migrations/      DB 변경 SQL(시각이 붙은 파일)
db/schema.sql             마감 판 DB 정의(공고 2.7.2항)
tests/unit/               순수 함수 시험(node:test)
tests/db/                 DB 규칙·악용 사례 시험(node:test + supabase-js, publishable 키)
tests/e2e/                화면 흐름 시험(Playwright)
docs/                     PRD, DESIGN, PLAN, TEST-PLAN
.claude/agents/           역할별 서브에이전트(리뷰어 등)
.claude/skills/           스킬
.claude/commands/         커스텀 명령어
CLAUDE.md, README.md
```

## 7. 시험 방법(자세한 것은 `docs/TEST-PLAN.md`)

1. **단위 시험**: `parseKstInput`, 오류 코드 변환, AI 응답 검사
2. **DB 시험**: 시험용 계정(실제 사람 이름이 아닌 「시험출제자A」 등)으로 로그인해 **publishable 키로** DB 함수와 테이블에 직접 요청을 보내, PRD의 규칙과 A-01~A-32가 막히는지 확인함. 클로드의 Supabase MCP는 관리자 권한이라 RLS를 거치지 않으므로 거절 확인에 쓰지 않음(강의 8.5.3.2목)
3. **시각 준비**: 「시작 시각은 지금 이후」 규칙 때문에 이미 시작한 대회를 바로 만들 수 없음. DB 시험의 준비 단계에서만 로컬 `.env.test`의 secret 키로 시험용 대회의 시각을 과거로 옮김. 검사 요청 자체는 언제나 publishable 키로 보냄
4. **화면 시험**: Playwright로 배포 주소에서 채점 순서(개최 → 문항 저장·승인 → 응시·제출 → 내 답안 → 순위표 → 외부인 순위표)를 따라가고, 공고 2.6.11항의 표지 점검 코드를 화면마다 실행함

## 8. 본문에 번호가 없는 요구사항의 대응

| 요구사항 | 설계 |
|---|---|
| R-AUTH-1 깃허브 로그인 | 5.1절 `/`의 `login-github` → Supabase `signInWithOAuth` → `/auth/callback`. Supabase의 Site URL과 Redirect URLs에 배포 주소를 등록함(강의 8.5.2.1목) |
| R-AUTH-2 이메일·비밀번호 로그인 | 5.1절 `/`의 `login-email`, `login-password`, `login-submit` → 서버 액션 `signInWithPassword` |
| R-AUTH-3 로그아웃 | 5.1절 `/`의 `logout` → 서버 액션 `signOut` |
| R-AUTH-4 확인 메일 없이 로그인 | 4.5절 Add user에서 Auto confirm |
| R-AI-1·3·4·5 | 5.6절. AI 초안도 `qz_approve_question`의 같은 검사를 거침(4.3·4.4절). 호출 코드는 `lib/ai.ts`. 키는 서버 환경 변수(3절) |
| R-UI-2 문항 칸·승인·응시 시작의 위치 | 5.2절(모두 대회 화면) |
| R-UI-5 표지 철자 | 공고 2.6.11항의 점검 코드를 화면 시험(7절 4번)에서 화면마다 실행해 ② 줄이 「없음」인지 확인 |
| R-DB-1·2·3 | 4.1절(공고 열 이름 그대로, `role`은 `qz_profiles`에 둠) |
| R-DB-5 | 6절 `db/schema.sql`. 마감 전에 Supabase MCP로 현재 테이블, 제약, 정책, 함수를 SQL로 내보냄 |
| R-SEC-1 | 4.2·4.3절(쓰기 권한 회수, DB 함수 검사) |
| R-SEC-3 | 3절 환경 변수 표, 5.7절 키 검사 |
| R-SEC-4 | 4.2절(모든 `qz_` 테이블 RLS) |
| R-SEC-5 | 5.7절 |

## 9. 정해진 것과 남은 것

**사용자가 정한 것**
- 접근 제한: C 방식(사용자 토큰 + DB 함수 + RLS)(2026-12-04)
- 저장소: 새 비공개 저장소 `kyssky48/quiz-contest`, 폴더 `C:\Users\kyssk\projects\quiz-contest`

**설계자 제안(확인 바람)**
- 역할은 첫 로그인 뒤 화면에서 선택(PRD R-ROLE-3)
- 자료를 `qz_contest_sources`로 분리, `qz_questions`에 기준·근거·출처 열 추가(4.1절)
- 쓰기는 모두 DB 함수, 테이블 쓰기 권한 회수(4.2절)
- 근거 문장 비교 때 공백만 정규화(4.4절)
- 응시 중 고른 답을 바로 저장, 자동 제출 없음(5.3절)
- 이메일 가입은 화면에 두지 않고 Confirm email을 켜 둠(4.5절)
- AI 초안의 근거 출처는 비워 두고 출제자가 채움(5.6절)

**구현하면서 정할 것**
- Next.js, `@supabase/ssr`, Playwright의 판(2026-12-08 확정: CLAUDE.md「판」). 시험 도구는 Vitest 대신 `node:test`(CLAUDE.md「Windows 주의」)
- 화면의 꾸밈새(색, 배치)

**사용자에게 받을 것**
- `submitter`의 학번 끝 4자리와 이름
- 쓸 Supabase 프로젝트(새로 만들지, 6·8장 것을 쓸지)와 그 프로젝트 ID
- 깃허브 OAuth App 설정(Client secret은 대화에 붙여 넣지 않고 대시보드에 직접 넣음, 강의 8.5.2.1목)
- 채점용 계정 5개 만들기(비밀번호는 대시보드에 직접 입력)
