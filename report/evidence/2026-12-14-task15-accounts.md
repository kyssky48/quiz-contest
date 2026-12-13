<!-- 생성: 2026-12-14 01:12 (KST) -->
# Task 15: 채점용 계정(공고 4.2절 1번)

- 계정 만들기(U-6): 사용자가 Supabase 대시보드 Authentication → Users → Add user(Auto Confirm User)로 5개를 만듦. 비밀번호는 e-class 쪽지 값이고 클로드는 받지 않음(이 문서와 대화에 없음)
- 역할 넣기: 클로드가 Supabase MCP로 `qz_profiles`에만 5행을 넣음(`auth.users`는 건드리지 않음). MCP는 관리자 권한이라 RLS를 거치지 않으며, 계정 준비 작업에만 씀

## 1. 계정 확인(Supabase MCP, 넣기 전)

| 이메일 | `auth.users`에 있음 | 이메일 확인됨 | 넣기 전 프로필 |
|---|---|---|---|
| `haewoong150+setter1@gmail.com` | 예 | 예 | 없음 |
| `haewoong150+setter2@gmail.com` | 예 | 예 | 없음 |
| `haewoong150+player1@gmail.com` | 예 | 예 | 없음 |
| `haewoong150+player2@gmail.com` | 예 | 예 | 없음 |
| `haewoong150+player3@gmail.com` | 예 | 예 | 없음 |

## 2. 넣은 프로필(`insert ... on conflict (user_id) do nothing returning`)

| 표시 이름 | 역할 |
|---|---|
| 출제자1, 출제자2 | `setter` |
| 응시자1, 응시자2, 응시자3 | `player` |

5행이 들어감.

## 3. 배포 앱에서 로그인 확인(https://quiz-contest-bice.vercel.app, `build-sha` 0c3d947)

비밀번호는 사용자가 미리보기 창에 직접 입력함.

| 계정 | 로그인 뒤 경로 | 화면 | 표지 |
|---|---|---|---|
| 출제자1 | `/`(역할 선택으로 가지 않음) | 「출제자1 · 출제자」, 「대회 개최」 링크 | `logout, contest-new, build-sha, submitter` |
| 응시자1 | `/`(역할 선택으로 가지 않음) | 「응시자1 · 응시자」 | `logout, build-sha, submitter`(`contest-new` 없음) |

- 확인 뒤 두 계정 모두 로그아웃함
- 출제자2, 응시자2·3은 같은 방법으로 만들고 같은 SQL로 프로필을 넣어, 1·2절의 조회 결과로만 확인함(로그인은 하지 않음)
- 채점 기간(12/15~16)에 이 계정들의 비밀번호를 바꾸지 않음(공고). 자동 시험에는 이 계정들을 쓰지 않음(시험은 시험출제자A·B, 시험응시자A·B만 씀)
