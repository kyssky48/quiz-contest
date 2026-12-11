// 생성: 2026-12-11 10:07 (KST)
// 공고 2.6.11항의 표지 점검 코드를 함수로(PLAN Task 13). 목록은 공고 원문과 같은 45개.
// 공고 코드는 콘솔에 찍지만, 여기서는 ①② 줄과 보충 3번의 ③ 줄을 돌려받아 시험에서 비교한다
import type { Page } from '@playwright/test';

export const GRADER_TESTIDS = [
  'login-email', 'login-password', 'login-submit', 'login-github', 'logout', 'contest-title',
  'contest-starts', 'contest-ends', 'contest-save', 'contest-new', 'question-body', 'question-choice-1',
  'question-choice-2', 'question-choice-3', 'question-choice-4', 'question-correct', 'question-save',
  'source-text', 'source-save', 'ai-draft', 'question-criterion', 'question-evidence',
  'question-evidence-source', 'question-approve', 'contest-link', 'start-attempt', 'attempt-question',
  'answer-choice', 'leave-count', 'submit-answers', 'result', 'my-answers', 'my-score', 'my-answer-row',
  'my-choice', 'correct-choice', 'my-answers-link', 'leaderboard-row', 'rank', 'name', 'score', 'elapsed',
  'leaderboard-link', 'build-sha', 'submitter',
] as const;

export type TestidReport = {
  ok: string[]; // ① 이 화면에 있는 공고 표지
  bad: string[]; // ② 공고에 없는 이름
  nested: number; // ③ attempt-question 안의 answer-choice
  allChoices: number; // ③ 전체 answer-choice
  lines: string;
};

export async function checkTestids(page: Page, label: string): Promise<TestidReport> {
  const r = await page.evaluate((all: readonly string[]) => {
    const here = [...new Set([...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid') ?? ''))];
    return {
      ok: all.filter((t) => here.includes(t)),
      bad: here.filter((t) => !all.includes(t)),
      nested: document.querySelectorAll('[data-testid=attempt-question] [data-testid=answer-choice]').length,
      allChoices: document.querySelectorAll('[data-testid=answer-choice]').length,
    };
  }, GRADER_TESTIDS);
  const lines =
    `== ${label}\n` +
    `① 이 화면에 있는 공고 표지 ${r.ok.length}개: ${r.ok.join(', ') || '없음'}\n` +
    `② 공고에 없는 이름(오타 의심) ${r.bad.length}개: ${r.bad.join(', ') || '없음'}\n` +
    `③ (보충 3번) attempt-question 안의 answer-choice ${r.nested} / 전체 answer-choice ${r.allChoices}`;
  console.log(lines);
  return { ...r, lines };
}
