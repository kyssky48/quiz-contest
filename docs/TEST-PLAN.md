<!-- 생성: 2026-12-08 17:37 (KST) -->

# 시험 계획

- 근거: `docs/PRD.md`(요구사항 `R-…`, 악용 사례 `A-…`), `docs/DESIGN.md` 7절, `docs/PLAN.md`(작업별 시험 표)
- 시험의 구체적인 입력과 기대값은 PLAN의 각 Task에 있음. 이 문서는 **무엇을, 어느 단계에서, 어떻게 증거로 남기는지**를 정함

## 1. 원칙

1. **클로드의 「통과했다」를 믿지 않고 실행 결과로 확인함.** 시험은 명령으로 실행하고, 출력 원문을 남김(공고 3.3절 5번 나.)
2. **거절 확인은 publishable 키로 함.** 클로드의 Supabase MCP와 secret 키는 RLS를 거치지 않으므로 「막혔다」의 증거가 될 수 없음(강의 8.5.1항, 8.5.3.2목)
3. **고치기 전 상태를 커밋해 둠.** 시험이 실패하면 고치기 전에 그 판을 커밋하고, 실패 출력과 `git log -1 --oneline`을 함께 남김(공고 1.2절 2·3번)
4. **화면 시험은 배포 주소에서 한 번 더 함.** 채점은 배포 앱으로 하므로(공고 2.6.10항) 로컬 통과만으로 끝내지 않음

## 2. 시험 단계

| 단계 | 도구 | 대상 | 실행 | 언제 |
|---|---|---|---|---|
| 단위 | node:test | `buildShaLabel`, `parseKstInput`, `formatKst`, `toResultMessage`, `safeNextPath`, `parseDrafts`, `createLeaveTracker` | `npm run test:unit` | 해당 Task마다, 커밋 전 |
| DB | node:test + supabase-js(publishable 키) | 테이블 권한, RLS, DB 함수의 규칙 | `npm run test:db` | Task 3~7, Task 16 |
| 화면 | Playwright | 채점 순서, 표지, 지각 | `npm run test:e2e`(`BASE_URL`로 배포 주소 지정) | Task 13, 14, 16 |
| 수동(콘솔) | 배포 앱의 개발자 도구 콘솔 | 대표 악용 요청 5건 | 강의 8.5.3.2목 방식 | Task 16 |
| 표지 점검 | 공고 2.6.11항 코드 | 화면마다 `data-testid` 철자 | `/check-testids` 명령 | Task 10, 12, 14 |

## 3. 시험 환경

- **DB 시험 계정**(공고 3.2절 4번: 실제 사람 이름 금지)

| 키 | 이메일 | 표시 이름 | 역할 |
|---|---|---|---|
| `setterA` | `qz-test-setterA@example.com` | 시험출제자A | setter |
| `setterB` | `qz-test-setterB@example.com` | 시험출제자B | setter |
| `playerA`~`playerC` | `qz-test-playerA@example.com` 등 | 시험응시자A~C | player |
| `noRole` | `qz-test-noRole@example.com` | (프로필 없음) | 없음 |

- 비밀번호는 `.env.test`의 `TEST_USER_PASSWORD`(사용자가 직접 넣음, 커밋하지 않음)
- **시각 준비**: 「시작 시각은 지금 이후」 규칙 때문에, 이미 시작한 대회나 오래된 응시가 필요한 시험은 준비 단계에서만 secret 키(`.env.test`의 `SUPABASE_SECRET_KEY`)로 시각을 과거로 옮김(`openNow`, `ageAttempt`). **검사하는 요청은 언제나 publishable 키**로 보냄
- 시험 데이터는 같은 Supabase 프로젝트에 남음. 채점용 계정 5개(공고 4.2절)와 이메일이 겹치지 않음

## 4. 요구사항별 시험 대응

| 영역 | 요구사항 | 시험(PLAN) |
|---|---|---|
| 역할 | R-ROLE-1~5 | Task 4(역할 한 번만, 남의 프로필), Task 6(출제자 자기 대회 응시) |
| 로그인 | R-AUTH-1~4 | Task 8(이메일 로그인, `safeNextPath`), Task 14(깃허브 인증 왕복) |
| 대회 | R-CON-1~7 | Task 4(시각 경계 6분·24시간, 시작 뒤 수정), Task 9(`parseKstInput` UTC·KST 두 시간대) |
| 문항·승인 | R-Q-1~8, R-APP-1~5 | Task 5(승인 조건 4가지, 공백 정규화, 시작 뒤 잠금), Task 10(채점 순서로 저장·승인) |
| AI | R-AI-1~5 | Task 11(`parseDrafts`, 실제 호출 1회, 틀린 키로 「실패」) |
| 응시 | R-ATT-1~8 | Task 6(시작 조건, 동시 시작, 순서 고정, 정답 미포함), Task 12(새로 고침 이어 풀기) |
| 제출 | R-SUB-1~9 | Task 6(299초·301초 경계, 종료 뒤 제출, 다시 제출), Task 13(5분 10초 뒤 「지각」) |
| 화면 이탈 | R-LEAVE-1~4 | Task 6(`qz_record_leave`), Task 12(`createLeaveTracker`, 탭 전환 1번), Task 7(출제자 응시 목록) |
| 내 답안 | R-MY-1~7 | Task 7(공개 전후, 남의 답안·점수) |
| 순위표 | R-LB-1~6 | Task 7(1, 1, 3, 초 버림, 지각 제외, 이메일 없음, 외부인), Task 13(외부인 경로) |
| 화면 공통 | R-UI-1~6 | Task 1(`build-sha`, `submitter`), Task 13(표지 점검 ② 줄 「없음」) |
| DB | R-DB-1~5 | Task 3(테이블·권한), Task 17(`db/schema.sql`) |
| 보안 | R-SEC-1~5 | Task 3(직접 insert 42501), Task 9(XSS), Task 14(키 노출 검색) |
| 보충 1번 | R-SUB-10 | Task 6(315초 뒤 view·save·제출 → 지각), Task 13(315초 뒤 응시 화면 다시 열고 제출) |
| 보충 2번 | R-UI-1 | Task 13(첫 화면의 `contest-link` 수 = DB의 대회 수, 끝난 대회 포함) |
| 보충 3번 | R-ATT-6 | Task 13(`attempt-question` 안의 `answer-choice` 수 = 문항 수 × 4, 「다음」 단추 없음) |
| 보충 4번 | R-Q-4 | Task 13(자료를 먼저 넣고 문항 저장·승인하는 채점 순서) |
| 보충 5번 | R-APP-6 | Task 10(초안 카드 구조), Task 13(본문 글자로 초안 카드를 찾아 그 안의 `question-approve` 누르기) |
| 보충 6번 | 「앱 코드」 범위 | Task 17(마감 전에 `db/schema.sql`, `package.json` 등 확정. 마감 뒤 `git diff final`에 앱 코드 변경 0건) |

- 악용 사례 A-01~A-32는 PLAN의 각 시험 표에 번호가 붙어 있음. Task 7 끝과 Task 16에서 `rls-probe` 스킬로 A 번호별 결과 표를 만듦

## 5. 통과 기준

- 단위·DB 시험: 실패 0건. 건너뛴 시험이 있으면 까닭을 적음
- 화면 시험: 배포 주소에서 채점 순서 전체 통과, 화면마다 표지 점검 ② 줄 「없음」
- 키 노출: 배포 페이지 소스, `_next/static`의 JS, `git log -p --all`에서 `sk-or-`, `sb_secret_`, `service_role` 0건
- 하나라도 실패하면 「됐다」고 보고하지 않고 실패 출력을 그대로 보고함

## 6. 증거 보관(보고서 3.3절 5번)

| 증거 | 남기는 방법 | 고치기 전임을 보이는 방법 |
|---|---|---|
| 명령 출력 | 출력 원문을 `report/evidence/<날짜>-<주제>.txt`에 저장(줄인 곳은 표시) | 같은 터미널의 `git log -1 --oneline` 출력을 함께 저장 |
| 배포 앱 화면 | 캡처 | 화면 아래 `build-sha`가 보이게 |
| 로컬 앱·콘솔 화면 | 캡처 | 같은 캡처나 앞뒤 캡처에 `git log -1 --oneline` |
| MCP 호출 화면 | 대화 화면 캡처 | 세션 이름과 시각 |

- 클로드가 틀린 곳을 찾으면: ① 고치기 전 판 커밋 → ② 증거 저장 → ③ 고침 → ④ 고친 커밋. 사례마다 「클로드의 보고(세션·시각 또는 커밋), 규칙을 알린 곳(예: 커밋 `2d9e836`의 PRD R-SUB-4), 직접 확인한 결과, 고친 커밋」을 `report/cases.md`에 적음
- 대화 기록 zip은 저장소에 넣지 않음(공고 4.1절 6번)
