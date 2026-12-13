<!-- 생성: 2026-12-14 01:30 (KST) -->
# Task 16: 허점 재점검

- 판: `afbce9b`(배포 주소 `build-sha` 0c3d947과 앱 코드가 같음. 그 뒤 커밋은 증거 파일만)
- 거절의 증거는 publishable 키로 보낸 요청의 결과(Step 1, 2)로만 남김. Supabase MCP(관리자 권한)는 설정 조회(Step 4)와 상태 확인에만 씀

## Step 1: `npm run test:db` 전체

- 원문: `report/evidence/20261214-0115-test-db.txt`(첫 줄 `afbce9b`)
- 결과: tests 176, pass 176, fail 0, skipped 0

| A 번호 | DB 시험(원문 줄) | 다른 시험 |
|---|---|---|
| A-01 | 214(공개 전 정답 없음), 238(외부인 qz_questions 42501) | |
| A-02, A-04, A-31 | 20~26(응시 화면), 211(내 답안 공개 전) | 화면 시험 Task 12 |
| A-03 | 228 | |
| A-30 | 219(공개 뒤에도 남의 답안·응시 행 못 읽음) | |
| A-05, A-28 | 202~209(순위표) | |
| A-06, A-07 | 136~142(역할 선택, 남의 프로필 42501) | |
| A-08, A-11, A-12 | 46(응시·응답 테이블 직접 쓰기 42501) | |
| A-09, A-10 | 43(제출 뒤 다시 제출·저장·이탈 기록 QZ_SUBMITTED) | |
| A-13~A-15 | 11~17 | 화면 시험 Task 12 |
| A-16~A-21, A-32 | 100~191(개최·수정·자료·승인), 184(남의 대회와 외부인) | |
| A-22 | 29 | |
| A-23 | 51 | |
| A-29 | 34(301초에 내면 지각) | 단위 `leave.test.ts`(남은 시간은 브라우저 시계를 쓰지 않음) |
| A-24 | | 화면 `ai.spec.ts`(다른 출제자·응시자에게 ai-draft 없음) |
| A-25 | | 화면 `contests.spec.ts`(제목의 HTML이 글자 그대로) |
| A-26 | | 단위 `safe-next.test.ts`, 화면 `auth.spec.ts` |
| A-27 | | Task 14 키 노출 점검(`2026-12-11-task14-keys.md`) |

## Step 2: 배포 앱 콘솔에서 악용 요청(강의 8.5.3.2목 방식)

- 캡처: `2026-12-14-task16-console.png`(결과 표와 `build-sha: 0c3d947`)
- 방법: 사용자가 Chrome 개발자 도구 콘솔에 `report/console-probe.js`를 붙여 넣어 실행. publishable 키와 시험응시자A 비밀번호는 prompt 창에 사용자가 직접 넣음(파일·대화에 없음)
- 준비(시험 계정, secret 키): 「시험 콘솔 제출함」(진행 중, 시험응시자A가 제출, 정답 공개 전), 「시험 콘솔 응시 전」(진행 중, 응시 안 함)

| 번호 | 요청 | 결과 |
|---|---|---|
| A-01 | 외부인: 공개 전 `qz_questions.correct_choice` 읽기 | 거절 42501 |
| A-31 | 외부인: 응시 전 문항 본문·선택지 읽기 | 거절 42501 |
| A-31 | 응시자: 응시 시작 전 문항 본문·선택지 읽기 | 데이터 `[]`(RLS) |
| A-02 | 응시자: 공개 전 정답 테이블 읽기 | 데이터 `[]`(RLS) |
| A-02 | 응시자: 응시 화면 응답(`qz_attempt_view`)에 correct 글자 | 없음 |
| A-02 | 응시자: 내 답안(`qz_my_result`, 공개 전)에 `correct_choice` | 없음 |
| A-06 | 응시자: 내 역할을 setter로 update | 거절 42501 |
| A-06 | 응시자: 역할을 다시 정함(`qz_choose_role`) | 거절 P0001(QZ_ 오류) |
| A-08 | 응시자: 내 점수를 99로 update | 거절 42501 |
| A-08 | 응시자: 점수가 든 응시 행 insert | 거절 42501 |
| A-08 | 확인: 요청 뒤 내 점수 | 그대로(표에서 잘림. MCP 조회로 score 0, role player, 「응시 전」 대회의 응시 행 0개 확인) |

## Step 3: `security-reviewer` 저장소 전체 검토

규칙을 깨는 요청은 찾지 못함(코드 읽기). 지적과 처리:

| 지적 | 직접 확인 | 처리 |
|---|---|---|
| `db/schema.sql` 없음(보충 6번: 앱 코드) | 파일 없음 확인 | Task 17 Step 1에서 마감 전에 만듦 |
| 로그인 쿠키 `httpOnly: false`, iframe 차단 머리말 없음 | `@supabase/ssr` 기본값(`constants.js`), `next.config.ts` 빈 설정 확인. XSS 경로는 없음(`dangerouslySetInnerHTML` 0건) | 사용자 결정 대기 |
| 누구나 출제자가 되어 AI 초안을 횟수 제한 없이 부름 | 공고 2.5절 「직접 누르는 횟수에는 제한이 없음」, 무료 모델 | 한계로 기록 |
| 대회를 끝없이 만들면 첫 화면이 느려짐 | 보충 2번으로 목록 개수 제한 불가. 규칙 위반 아님 | 한계로 기록 |
| 이탈 기록 요청을 개발자 도구로 막으면 횟수가 늘지 않음 | 서버는 탭 전환을 알 수 없음. 줄이는 경로는 없음(테이블 update 권한 없음, 함수는 +1만) | 한계로 기록(PRD 8장 「기록만 함」) |
| 첫 화면 상태 글이 Vercel 서버 시계를 씀 | 표시에만 쓰임. 응시·편집·공개·지각 판정은 모두 DB 시각 | 문제 없음 |

검토가 권한 「실제 DB와 파일이 같은지」 조회(Supabase MCP, 2026-12-14 01:2x):

- anon·authenticated의 `qz_` 테이블 INSERT·UPDATE·DELETE·TRUNCATE·REFERENCES·TRIGGER: 0건
- 공개 `qz_` 함수 18개 모두 `security definer` + `search_path` 설정
- anon이 실행할 수 있는 함수: `qz_contest_overview`, `qz_leaderboard`뿐
- `qz_private` 스키마 usage: anon false, authenticated false
- Auth 설정(익명 로그인, 이메일 확인)은 요청으로 확인하려 했으나 실제 계정이 생길 수 있어 하지 않음. 대시보드에서 사용자가 확인

## Step 4: RLS가 꺼진 표와 `true` 정책(Supabase MCP, 강의 8.5.3.1목 b.4))

- RLS가 꺼진 public 표: **없음**(`qz_` 6개 모두 켜짐)
- `true` 정책: `qz_contests_select_all`(SELECT, anon·authenticated) 1개
  - 외부인이 대회 목록을 봐야 해서 둔 것(R-UI-1, 보충 2번, `20261208131852_qz_tables.sql:128-131`)
  - 쓰기가 아니고, 표에는 정답·자료가 없음(자료는 `qz_contest_sources`로 나눔). PLAN의 「`qz_` 표가 없어야 함」의 설계상 예외
