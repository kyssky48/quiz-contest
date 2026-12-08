---
description: 지정한 화면에서 공고 2.6.11항의 표지 점검 코드를 실행하고 결과를 그대로 보인다
argument-hint: <화면 주소, 예: http://localhost:3000/ 또는 배포 주소/contests/…>
---

<!-- 생성: 2026-12-08 18:37 (KST) -->

화면 `$ARGUMENTS`에서 채점용 표지를 점검해 줘.

1. Playwright MCP가 있으면 그것으로, 없으면 이 앱의 내장 브라우저로 `$ARGUMENTS`를 연다. 로그인이 필요한 화면이면 어느 계정으로 열었는지 적는다
2. 페이지에서 아래 코드를 실행한다. 공고 2.6.11항의 코드와 같은 목록이고, 콘솔 대신 결과를 돌려받도록 마지막 줄만 바꿨다

```js
(() => {
  const ALL = ['login-email', 'login-password', 'login-submit', 'login-github', 'logout', 'contest-title',
    'contest-starts', 'contest-ends', 'contest-save', 'contest-new', 'question-body', 'question-choice-1',
    'question-choice-2', 'question-choice-3', 'question-choice-4', 'question-correct', 'question-save',
    'source-text', 'source-save', 'ai-draft', 'question-criterion', 'question-evidence',
    'question-evidence-source', 'question-approve', 'contest-link', 'start-attempt', 'attempt-question',
    'answer-choice', 'leave-count', 'submit-answers', 'result', 'my-answers', 'my-score', 'my-answer-row',
    'my-choice', 'correct-choice', 'my-answers-link', 'leaderboard-row', 'rank', 'name', 'score', 'elapsed',
    'leaderboard-link', 'build-sha', 'submitter'];
  const here = [...new Set([...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')))];
  const ok = ALL.filter((t) => here.includes(t));
  const bad = here.filter((t) => !ALL.includes(t));
  const nested = document.querySelectorAll('[data-testid=attempt-question] [data-testid=answer-choice]').length;
  const allChoices = document.querySelectorAll('[data-testid=answer-choice]').length;
  return `① 이 화면에 있는 공고 표지 ${ok.length}개: ${ok.join(', ') || '없음'}\n`
    + `② 공고에 없는 이름(오타 의심) ${bad.length}개: ${bad.join(', ') || '없음'}\n`
    + `③ (보충 3번) attempt-question 안의 answer-choice ${nested} / 전체 answer-choice ${allChoices}`;
})();
```

3. 돌려받은 ①②③ 줄을 **고치지 않고** 코드 블록으로 보여 준다
4. 그 화면에 있어야 할 표지(공고 2.6.1~2.6.9항, `docs/DESIGN.md` 5.1~5.3절)와 ① 줄을 비교해 빠진 표지를 적는다. ② 줄에 `question-unapprove`만 있으면 설계상 의도한 것이라고 적는다
5. 화면 아래 `build-sha` 값을 함께 적는다(어느 판을 점검했는지 남기기 위함)
