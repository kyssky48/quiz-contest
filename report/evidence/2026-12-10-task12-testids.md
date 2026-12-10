<!-- 생성: 2026-12-10 22:16 (KST) -->
# Task 12 표지 점검과 검토 처리

- 판: `820a7ce` 위 작업 트리(브랜치 `feat/attempts`, Task 12 파일은 커밋 전), 로컬 개발 서버, `build-sha=local`
- 방법: 공고 2.6.11항 점검 코드를 Playwright(Edge)로 각 화면에서 실행. 계정은 시험용 `playerA`(응시자)와 로그아웃 상태(외부인)
- 시험 대회는 점검 뒤 지움(남은 시험 대회 없음)

## 1. 화면별 점검 결과(고친 뒤 다시 실행한 결과, 고치지 않고 옮김)

```
== /contests/[id] 응시 전(playerA)
① 이 화면에 있는 공고 표지 4개: start-attempt, result, build-sha, submitter
② 공고에 없는 이름(오타 의심) 0개: 없음
③ (보충 3번) attempt-question 안의 answer-choice 0 / 전체 answer-choice 0
result 수=1
== /contests/[id]/attempt 응시 화면(playerA)
① 이 화면에 있는 공고 표지 6개: attempt-question, answer-choice, submit-answers, result, build-sha, submitter
② 공고에 없는 이름(오타 의심) 0개: 없음
③ (보충 3번) attempt-question 안의 answer-choice 20 / 전체 answer-choice 20
attempt-question 수=5, result 수=1
== /contests/[id] 제출 뒤(playerA, 정답 공개 전)
① 이 화면에 있는 공고 표지 12개: result, my-answers, my-score, my-answer-row, my-choice, leaderboard-row, rank, name, score, elapsed, build-sha, submitter
② 공고에 없는 이름(오타 의심) 0개: 없음
③ (보충 3번) attempt-question 안의 answer-choice 0 / 전체 answer-choice 0
my-answer-row 수=5, my-choice 수=5, correct-choice 수=0, leaderboard-row 수=1, result 수=1
leaderboard-row 1행: ["1","시험응시자A","0","1"]
== /contests/[id] 외부인(첫 화면 → contest-link)
① 이 화면에 있는 공고 표지 7개: leaderboard-row, rank, name, score, elapsed, build-sha, submitter
② 공고에 없는 이름(오타 의심) 0개: 없음
③ (보충 3번) attempt-question 안의 answer-choice 0 / 전체 answer-choice 0
result 수=0
build-sha=local
```

- 빠진 표지 없음. `my-answers-link`, `leaderboard-link`는 내 답안(제출 뒤)과 순위표가 대회 화면에 있으므로 두지 않음(2.6.7·2.6.8항은 「대회 화면에 없으면」 요구)
- 정답 공개 뒤의 `correct-choice`(행마다 1개)는 화면 시험 「정답 공개 시각 뒤에는 행마다 correct-choice」로 확인

## 2. 검토(testid-checker, security-reviewer)와 처리

두 검토 모두 규칙(A-02·04, A-09~15, A-22, A-28~31)을 깨는 요청은 찾지 못함. 나머지 지적은 직접 재현하거나 코드로 확인한 뒤 아래처럼 처리함(사용자가 A·B·C 수정을 승인).

| | 지적 | 재현(고치기 전) | 처리 | 고친 뒤 |
|---|---|---|---|---|
| A | 제출 뒤 제출 단추를 다시 누르면 화면이 제출 전 상태로 돌아감 | 다시 누른 뒤 `{"result":"막힘: 이미 제출했음","choiceDisabled":false,"link":0}` | 제출에 한 번 성공하면 뒤에 「막힘」이 와도 제출한 상태를 유지(`AttemptForm`) | `{"result":"막힘: 이미 제출했음","choiceDisabled":true,"link":1}`. 화면 시험 1번에 확인 추가 |
| B | 응시 화면의 「대회 화면으로」 링크로 나가면 이탈로 세지 않음 | 링크로 나간 뒤 대회 화면에서 숨김을 보내도 `leave_count` 0 | 링크를 `AttemptForm`으로 옮기고, 제출 전에 누르면 `recordLeave` 1번 | `leave_count` 1. 화면 시험 「링크로 나가면 화면 이탈 1번」 추가(고치기 전 실패 확인) |
| C① | `answer-choice` 글 앞의 `1) ` 때문에 선택지 글 완전 일치로 못 찾음 | 시험을 완전 일치(`^글$`)로 바꾸자 실패 | 번호를 CSS(`counter`)로 붙이고 단추 글은 선택지 글 그대로 | 화면 시험 통과, 캡처에서 번호 표시 확인 |
| C② | `my-answer-row` 안의 문항 본문에 채점 문항의 낱말(「정답」 등)이 들어올 수 있음 | 코드로 확인 | 본문을 행 밖(같은 `li`)으로 옮김 | 화면 시험: 행 글에 본문 없음 |
| C③ | 「문항별 정답은 … 뒤에」 안내가 `my-answers` 안에 있음 | 코드로 확인 | 안내를 `my-answers` 밖으로 옮김 | 화면 시험: 공개 전 `my-answers` 전체에 정답·오답·맞음·틀림 없음 |

### 고치지 않고 한계로 남긴 것

- 선택지의 섞기 전 번호(`no`)가 브라우저로 감: 정답은 아님. 감추려면 DB 함수(마이그레이션)를 바꿔야 해 Task 12 범위 밖. 보고서에 적음
- 남은 시간 표시가 서버 처리·전송 시간만큼(1~2초) 길게 보일 수 있음: 지각 판정은 DB `clock_timestamp()`라 채점에 영향 없음
- 뒤로 가기, 주소창 이동으로 응시 화면을 벗어나는 것은 모두 잡지 못함(브라우저가 알려 주지 않음, PRD 8장 「기록만 함」)
- 외부인 대회 화면의 `result` 0개: 그 화면에서 할 동작이 없음. DESIGN 5.2절 그림은 문구 수정 때 맞춤
- 연결 전 단추를 막는 것(`useHydrated`): Playwright `click`은 풀리기를 기다리므로 일반 흐름에 문제없음(화면 시험 27개 통과)
