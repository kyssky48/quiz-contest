<!-- 생성: 2026-12-10 21:10 (KST) -->

# Task 11 표지 점검과 검토(ai-draft)

- 판: 로컬 개발 서버(`http://localhost:3000`), `build-sha` = `local`, 브랜치 `feat/ai-draft`(Task 11 파일은 커밋 전, 직전 커밋 `cdcd85d`)
- 방법: Task 10과 같은 임시 Playwright 스크립트(Edge)로 setterA 로그인 뒤 공고 2.6.11항 코드 실행. 대회·문항·응시는 시험 준비 도우미로 만들고 끝에 지움(2026-12-10 20:22 실행)

## 대회 화면, 시작 전(setterA)

```
① 이 화면에 있는 공고 표지 17개: question-body, question-choice-1, question-choice-2, question-choice-3, question-choice-4, question-correct, question-save, source-text, source-save, ai-draft, question-criterion, question-evidence, question-evidence-source, question-approve, result, build-sha, submitter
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

- Task 10과 비교해 시작 전 화면에 `ai-draft`가 더해짐(2.6.4항). 시작 뒤에는 없음. `question-unapprove`는 설계상 표지

## 검토(에이전트 지적은 직접 확인한 뒤 처리)

### security-reviewer

- 확실히 통과하는 요청 없음(A-24: 오픈라우터 호출 전에 앱이 출제자·자기 대회·시작 전을 확인하고, `qz_save_source`가 다시 막음. R-AI-5: 키는 서버 환경 변수와 Authorization 머리말에만, 기록에는 원인 글만)
- 받아들여 고침: `.claude/launch.json`의 틀린 키 값이 오픈라우터 키 접두어로 시작해, 저장소의 키 문자열 0건 검사(PLAN Task 17)에 걸림 → 접두어 없는 값으로 바꾸고 틀린 키 시험을 다시 돌림(`task11-ai-badkey.txt`, HTTP 401)
- 고치지 않음: 출제자가 자기 대회에서 여러 번 누를 수 있음(공고 2.5절 「학생이 직접 누르는 횟수에는 제한이 없음」), `server-only` 보강(지금 클라이언트 파일이 `lib/ai.ts`를 import하지 않음)

### testid-checker

- 확실히 어긋난 곳 없음(철자, 위치, result 1개, 성공·실패 글의 첫 낱말, AI 초안 카드 구조)
- 받아들여 고침
  - 빈 자료로 `ai-draft`를 누르면 「막힘」이던 것을 `실패: 자료 칸에 글을 먼저 넣어 주세요. 아래 칸에 문항을 직접 넣어도 됩니다.`로(2.6.4항). 시험을 먼저 바꿔 실패를 본 뒤 고침(`tests/e2e/ai.spec.ts`)
  - 서버 액션 안의 예외(로그인 확인, DB 접속)가 오류 화면이 되던 것을 「실패」와 안내로. 화면에서 예외를 일으킬 방법이 없어 자동 시험은 없음(코드로 확인)
- 고치지 않음
  - AI 처리 중(최대 90초) 손으로 넣는 칸이 막힘: Next.js의 서버 액션은 하나씩 차례로 처리되어 칸을 풀어도 저장이 AI 뒤에 줄을 섬. 실측 응답 20~46초, Playwright는 칸이 풀리기를 기다림
  - AI 초안 본문이 채점 문항 본문과 겹칠 위험: 구조는 보충 5번을 지킴. 알고 있을 위험으로만 기록
