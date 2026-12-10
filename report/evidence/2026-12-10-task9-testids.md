<!-- 생성: 2026-12-10 17:09 (KST) -->

# Task 9 표지 점검(공고 2.6.11항 코드, check-testids)

- 판: 로컬 개발 서버(`http://localhost:3000`), `build-sha` = `local`, 브랜치 `feat/contests`(Task 9 파일은 커밋 전, 직전 커밋 `1914e20`)
- 로그아웃 첫 화면: 내장 브라우저에서 실행. 그때 DB에 대회가 없어 `contest-link`는 0개
- 출제자 화면: 비밀번호를 대화에 남기지 않으려고 `.env.test`를 읽는 임시 Playwright 스크립트(Edge)로 setterA 로그인 뒤 같은 코드를 실행. 대회 1개를 만든 뒤 첫 화면을 점검하고 그 대회는 지움

## 로그아웃 첫 화면 `/`

```
① 이 화면에 있는 공고 표지 7개: login-email, login-password, login-submit, login-github, result, build-sha, submitter
② 공고에 없는 이름(오타 의심) 0개: 없음
③ (보충 3번) attempt-question 안의 answer-choice 0 / 전체 answer-choice 0
```

## `/contests/new` (setterA)

```
① 이 화면에 있는 공고 표지 7개: contest-title, contest-starts, contest-ends, contest-save, result, build-sha, submitter
② 공고에 없는 이름(오타 의심) 0개: 없음
③ (보충 3번) attempt-question 안의 answer-choice 0 / 전체 answer-choice 0
```

## 첫 화면 `/` (setterA, 대회 1개)

```
① 이 화면에 있는 공고 표지 5개: logout, contest-new, contest-link, build-sha, submitter
② 공고에 없는 이름(오타 의심) 0개: 없음
③ (보충 3번) attempt-question 안의 answer-choice 0 / 전체 answer-choice 0
```

## 비교

- 빠진 표지 없음: 로그인 4개(2.6.2항), 개최 4개(2.6.3항), `contest-new`(출제자, 개최 칸이 첫 화면에 없음), `contest-link`(대회마다), `logout`, `build-sha`·`submitter`(2.6.9항)가 각 화면에 있음
- 로그아웃 첫 화면의 `contest-link` 0개는 그때 대회가 없었기 때문. 대회가 있을 때는 출제자 화면 점검과 화면 시험(외부인 목록)에서 확인함
- 로그인한 첫 화면에는 `result`가 없음(그 화면에 결과를 내는 동작이 로그아웃뿐이라 둘 곳이 없음)
