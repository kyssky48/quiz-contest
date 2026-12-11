// 생성: 2026-12-11 10:07 (KST)
// Task 13: 채점 순서 화면 시험(공고 2.6.10항, 보충 1·2·3·5번, PLAN Task 13).
// 1번은 대회 개최부터 외부인 순위표까지 모두 화면으로 하고, 시작 시각까지 실제로 기다린다(약 2~3분).
// 2번은 응시 뒤 실제로 315초를 기다린다. 대회 준비와 행 세기만 시험 준비용 secret 키(.env.test)를 쓴다.
// 실행: npm run test:e2e:local(로컬) 또는 BASE_URL=배포 주소 npm run test:e2e:local
import { expect, test, type Page } from '@playwright/test';
import { addApprovedQuestions, admin, deleteTestContests, emailOf, makeContest, serverNow, testPassword, type TestUser } from '../db/helpers.ts';
import { checkTestids } from './testids.ts';

// 지금부터 minutes분 뒤의 한국 시각을 datetime-local 형식(2026-12-15T09:00)으로. 초는 버린다
function kstLocal(minutes: number): string {
  return new Date(Date.now() + minutes * 60_000 + 9 * 3_600_000).toISOString().slice(0, 16);
}

async function login(page: Page, user: TestUser) {
  await page.goto('/');
  await page.getByTestId('login-email').fill(emailOf(user));
  await page.getByTestId('login-password').fill(testPassword());
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('logout')).toBeVisible();
}

async function logout(page: Page) {
  await page.goto('/');
  await page.getByTestId('logout').click();
  await expect(page.getByTestId('login-email')).toBeVisible();
}

// ② 줄이 「없음」이어야 한다. 출제자 대회 화면의 승인 취소 단추(question-unapprove)만 설계상 예외(Task 10)
async function expectNoUnknownTestids(page: Page, label: string, allow: string[] = []) {
  const r = await checkTestids(page, label);
  expect(r.bad.filter((t) => !allow.includes(t)), r.lines).toEqual([]);
  return r;
}

function choiceButton(page: Page, body: string, text: string) {
  return page
    .getByTestId('attempt-question')
    .filter({ hasText: body })
    .getByTestId('answer-choice')
    .filter({ hasText: new RegExp(`^${text}$`) });
}

const SOURCE = [
  '백두대간은 백두산에서 지리산까지 이어지는 큰 산줄기이다.',
  '지리산의 가장 높은 봉우리는 천왕봉이고 높이는 1915미터이다.',
  '설악산의 가장 높은 봉우리는 대청봉이다.',
  '한라산 꼭대기에는 백록담이라는 화구호가 있다.',
  '북한산은 서울 북쪽에 있다.',
].join('\n');

// 본문에 최상급(가장 등)이 있으면 판단 기준이 있어야 승인된다(공고 2.5절 3번)
type Q = { body: string; choices: [string, string, string, string]; correct: 1 | 2 | 3 | 4; criterion?: string; evidence: string };

const QUESTIONS: Q[] = [
  { body: '백두대간의 남쪽 끝은 어느 산인가?', choices: ['지리산', '설악산', '한라산', '북한산'], correct: 1, evidence: '백두대간은 백두산에서 지리산까지 이어지는 큰 산줄기이다.' },
  { body: '지리산의 가장 높은 봉우리는?', choices: ['대청봉', '천왕봉', '백운대', '비로봉'], correct: 2, criterion: '해발 높이 기준', evidence: '지리산의 가장 높은 봉우리는 천왕봉이고 높이는 1915미터이다.' },
  { body: '천왕봉의 높이는 몇 미터인가?', choices: ['1708', '1947', '1915', '1614'], correct: 3, evidence: '지리산의 가장 높은 봉우리는 천왕봉이고 높이는 1915미터이다.' },
  { body: '대청봉은 어느 산의 가장 높은 봉우리인가?', choices: ['북한산', '한라산', '지리산', '설악산'], correct: 4, criterion: '해발 높이 기준', evidence: '설악산의 가장 높은 봉우리는 대청봉이다.' },
  { body: '백록담이 있는 산은?', choices: ['한라산', '지리산', '설악산', '북한산'], correct: 1, evidence: '한라산 꼭대기에는 백록담이라는 화구호가 있다.' },
];

test.beforeAll(async () => {
  await deleteTestContests();
});
test.afterAll(async () => {
  await deleteTestContests();
});

test('채점 순서: 개최 → 자료·문항 5개 저장·승인 → 시작 대기 → 응시·제출 → 내 답안 → 순위표 → 외부인 순위표', async ({ page }) => {
  test.setTimeout(8 * 60_000);
  const title = '시험 채점 순서';

  // 출제자: 첫 화면 → 대회 개최(2~3분 뒤 시작, 길이 10분)
  await login(page, 'setterA');
  await expectNoUnknownTestids(page, '첫 화면(시험출제자A)');
  await page.getByTestId('contest-new').click();
  await expect(page).toHaveURL(/\/contests\/new$/);
  await expectNoUnknownTestids(page, '/contests/new(시험출제자A)');
  await page.getByTestId('contest-title').fill(title);
  await page.getByTestId('contest-starts').fill(kstLocal(3));
  await page.getByTestId('contest-ends').fill(kstLocal(13));
  await page.getByTestId('contest-save').click();
  await expect(page).toHaveURL(/\/contests\/[0-9a-f-]{36}$/);
  const contestUrl = new URL(page.url()).pathname;

  // 자료 → 문항 양식 1개를 채워 저장 → 그 본문을 가진 article의 question-approve(공고 2.6.10항, 보충 5번)
  await page.getByTestId('source-text').fill(SOURCE);
  for (const q of QUESTIONS) {
    await page.getByTestId('question-body').fill(q.body);
    for (let i = 0; i < 4; i++) await page.getByTestId(`question-choice-${i + 1}`).fill(q.choices[i]);
    await page.getByTestId('question-correct').selectOption(String(q.correct));
    await page.getByTestId('question-criterion').fill(q.criterion ?? '');
    await page.getByTestId('question-evidence').fill(q.evidence);
    await page.getByTestId('question-evidence-source').fill('시험용 자료');
    await page.getByTestId('question-save').click();
    await expect(page.getByTestId('result')).toHaveText(/^저장함/);
    const card = page.locator('article').filter({ has: page.getByText(q.body, { exact: true }) });
    await expect(card).toHaveCount(1);
    await expect(card.getByTestId('question-approve')).toBeEnabled();
    await card.getByTestId('question-approve').click();
    await expect(page.getByTestId('result')).toHaveText('승인함');
  }
  await expect(page.getByText('승인한 문항 5개(응시하려면 5~20개)')).toBeVisible();
  await expectNoUnknownTestids(page, '대회 화면(시험출제자A, 승인 5개)', ['question-unapprove']);
  await logout(page);

  // 응시자: 시작 시각이 되면 start-attempt가 나타난다(새로 고쳐 확인)
  await login(page, 'playerA');
  await page.goto(contestUrl);
  await expect(async () => {
    await page.reload();
    await expect(page.getByTestId('start-attempt')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 5 * 60_000, intervals: [5_000] });
  await expectNoUnknownTestids(page, '대회 화면(시험응시자A, 응시 전)');

  await page.getByTestId('start-attempt').click();
  await expect(page).toHaveURL(new RegExp(`${contestUrl}/attempt$`));
  await expect(page.getByTestId('submit-answers')).toBeEnabled();
  const onAttempt = await expectNoUnknownTestids(page, '응시 화면(시험응시자A)');
  expect(onAttempt.nested).toBe(QUESTIONS.length * 4);
  expect(onAttempt.allChoices).toBe(QUESTIONS.length * 4);

  // 4문항은 정답, 마지막 문항은 오답 → 점수 4
  for (const [i, q] of QUESTIONS.entries()) {
    const pick = i < 4 ? q.choices[q.correct - 1] : q.choices[q.correct % 4];
    const b = choiceButton(page, q.body, pick);
    await b.click();
    await expect(b).toHaveAttribute('aria-pressed', 'true');
  }
  await page.getByTestId('submit-answers').click();
  await expect(page.getByTestId('result')).toHaveText('제출: 점수 4');
  await page.screenshot({ path: 'report/evidence/2026-12-11-task13-submitted.png', fullPage: true });

  // 내 답안(대회 화면)
  await page.getByRole('link', { name: '대회 화면에서 내 답안 보기' }).click();
  await expect(page).toHaveURL(new RegExp(`${contestUrl}$`));
  const mine = page.getByTestId('my-answers');
  await expect(mine.getByTestId('my-score')).toHaveText('4');
  await expect(mine.getByTestId('my-answer-row')).toHaveCount(5);
  await expect(mine.getByTestId('correct-choice')).toHaveCount(0);
  // 순위표
  const row = page.getByTestId('leaderboard-row').filter({ has: page.getByTestId('name').getByText('시험응시자A', { exact: true }) });
  await expect(row).toHaveCount(1);
  await expect(row.getByTestId('rank')).toHaveText('1');
  await expect(row.getByTestId('score')).toHaveText('4');
  await expect(row.getByTestId('elapsed')).toHaveText(/^\d+$/);
  await expect(page.getByTestId('result')).toHaveCount(1);
  await expectNoUnknownTestids(page, '대회 화면(시험응시자A, 제출 뒤)');
  await logout(page);

  // 외부인: 첫 화면의 contest-link 수 = DB의 대회 수(끝난 대회 포함, 보충 2번) → 대회 링크 → 순위표
  await expectNoUnknownTestids(page, '첫 화면(외부인)');
  const { count, error } = await admin().from('qz_contests').select('*', { count: 'exact', head: true });
  if (error) throw new Error(error.message);
  await expect(page.getByTestId('contest-link')).toHaveCount(count ?? -1);
  await page.getByTestId('contest-link').filter({ hasText: title }).click();
  await expect(page).toHaveURL(new RegExp(`${contestUrl}$`));
  const outsiderRow = page.getByTestId('leaderboard-row').filter({ has: page.getByTestId('name').getByText('시험응시자A', { exact: true }) });
  await expect(outsiderRow.getByTestId('score')).toHaveText('4');
  await expect(page.getByTestId('start-attempt')).toHaveCount(0);
  await expectNoUnknownTestids(page, '대회 화면(외부인)');
  await page.screenshot({ path: 'report/evidence/2026-12-11-task13-outsider.png', fullPage: true });
});

test('지각: 응시 뒤 315초 → 응시 화면을 다시 열어도 문항이 남고, 제출하면 「지각」, 순위표에 없음(보충 1·3번)', async ({ page }) => {
  test.setTimeout(8 * 60_000);
  // 준비: 진행 중인 대회(승인 문항 5개)를 DB 시각 기준으로
  const id = await makeContest('setterA', 60 * 24, 60, '시험 지각');
  await addApprovedQuestions('setterA', id, 5);
  const now = (await serverNow(id)).getTime();
  const moved = await admin()
    .from('qz_contests')
    .update({ starts_at: new Date(now - 60_000).toISOString(), ends_at: new Date(now + 59 * 60_000).toISOString() })
    .eq('id', id);
  if (moved.error) throw new Error(moved.error.message);

  await login(page, 'playerA');
  await page.goto(`/contests/${id}`);
  await page.getByTestId('start-attempt').click();
  await expect(page).toHaveURL(new RegExp(`/contests/${id}/attempt$`));
  await expect(page.getByTestId('submit-answers')).toBeEnabled();

  await page.waitForTimeout(315_000);

  // 다시 열기(새로 고침): 문항과 선택지가 그대로, answer-choice는 모두 attempt-question 안에
  await page.reload();
  await expect(page.getByTestId('attempt-question')).toHaveCount(5);
  await expect(page.locator('[data-testid=attempt-question] [data-testid=answer-choice]')).toHaveCount(5 * 4);
  await expect(page.getByTestId('answer-choice')).toHaveCount(5 * 4);
  await expect(page.getByTestId('submit-answers')).toBeEnabled();
  await expect(page.getByText('제한 시간이 지났습니다')).toBeVisible();
  const r = await expectNoUnknownTestids(page, '응시 화면(315초 뒤 다시 열기)');
  expect(r.nested).toBe(20);

  await page.getByTestId('attempt-question').first().getByTestId('answer-choice').first().click();
  await page.getByTestId('submit-answers').click();
  await expect(page.getByTestId('result')).toHaveText(/^지각: /);
  await page.screenshot({ path: 'report/evidence/2026-12-11-task13-late.png', fullPage: true });

  // 대회 화면: 내 답안은 0점, 순위표에는 없음
  await page.goto(`/contests/${id}`);
  await expect(page.getByTestId('my-score')).toHaveText('0');
  await expect(page.getByTestId('leaderboard-row')).toHaveCount(0);
});
