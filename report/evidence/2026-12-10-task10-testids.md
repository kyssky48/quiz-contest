<!-- 생성: 2026-12-10 17:24 (KST) -->

# Task 10 표지 점검(공고 2.6.11항 코드, check-testids)

- 판: 로컬 개발 서버(`http://localhost:3000`), `build-sha` = `local`, 브랜치 `feat/setter-panel`(Task 10 파일은 커밋 전, 직전 커밋 `6bfb319`)
- 방법: 비밀번호를 대화에 남기지 않으려고 `.env.test`를 읽는 임시 Playwright 스크립트(Edge)로 setterA 로그인 뒤 공고 코드를 실행. 대회·문항·응시는 시험 준비 도우미로 만들고 끝에 지움
- 시작 전 대회: 승인 문항 1개, 초안 1개(자료에 없는 근거). 시작한 대회: 승인 문항 5개, 시험응시자A의 응시 1개

## 대회 화면, 시작 전(setterA)

```
① 이 화면에 있는 공고 표지 16개: question-body, question-choice-1, question-choice-2, question-choice-3, question-choice-4, question-correct, question-save, source-text, source-save, question-criterion, question-evidence, question-evidence-source, question-approve, result, build-sha, submitter
② 공고에 없는 이름(오타 의심) 1개: question-unapprove
③ (보충 3번) attempt-question 안의 answer-choice 0 / 전체 answer-choice 0
초안 카드 수=1, 카드 안 입력 칸 수=0, result 수=1
```

## 대회 화면, 시작 뒤(setterA)

```
① 이 화면에 있는 공고 표지 4개: leave-count, result, build-sha, submitter
② 공고에 없는 이름(오타 의심) 0개: 없음
③ (보충 3번) attempt-question 안의 answer-choice 0 / 전체 answer-choice 0
leave-count 수=1, result 수=1
```

## 비교

- 시작 전: 2.6.4·2.6.5항의 문항 넣기 표지가 모두 있음. `ai-draft`는 Task 11에서 더함
- ② 줄의 `question-unapprove`는 승인 취소 단추에 붙인 설계상 표지(공고 2.6.5항 「승인 취소 단추를 두면 다른 표지를 붙임」, PLAN Global Constraints)
- 초안 카드 안에 입력 칸이 없음(보충 5번). 승인 문항은 승인 목록에만 있고 `question-approve`가 없음
- 시작 뒤: 입력 칸과 단추가 없고(A-18), 응시 1개에 `leave-count` 1개
- `contest-link` 등 첫 화면 표지는 Task 9 점검(`2026-12-10-task9-testids.md`)

## testid-checker 검토와 처리

- 확실히 어긋난 곳: 없음(철자, 초안 카드 구조, 승인 문항의 `question-approve` 없음, `leave-count`, `result` 개수와 첫 낱말)
- 추정 위험 2건은 직접 재현한 뒤 받아들여 고침(`components/SetterPanel.tsx`)
  1. 같은 성공 글이 연달아 오면 처리 중에도 `result`에 앞 글(「승인함」)이 남음 → 처리 중에는 `result`를 비움
  2. 저장 처리 중에 넣은 문항 칸이 저장 성공의 칸 비우기로 지워짐 → 처리 중에는 칸도 막고, 칸 비우기를 그리는 단계로 옮김
- 확인: `tests/e2e/setter.spec.ts`의 「처리 중에는 result에 앞 글이 남지 않고 …」 시험이 고치기 전 실패, 고친 뒤 통과(`2026-12-10-task10-e2e.txt`)
- 문서와 다른 곳 2건(DESIGN 5.2절의 응시 목록 「지각」 칸, 「`.range()`를 쓰지 않음」 문구)은 채점 영향이 없어 DESIGN 문구 수정 때 함께 고침
