// 생성: 2026-12-10 21:34 (KST)
// Task 12: 응시자 구역, 응시 화면, 내 답안, 순위표(공고 2.6.6~2.6.8항, 보충 1·3번, PLAN Task 12 Step 7)
// 실행: npm run test:e2e:local. 대회 시각·응시 시각 옮기기는 시험 준비용(secret 키, .env.test)
import { expect, test, type Page } from '@playwright/test';
import {
  addApprovedQuestions,
  admin,
  ageAttempt,
  deleteTestContests,
  emailOf,
  makeContest,
  serverNow,
  signedIn,
  testPassword,
  type TestUser,
} from '../db/helpers.ts';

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

// 시험 준비: 대회를 DB 시각 기준으로 옮긴다(시작 startMin분 뒤, 종료 endMin분 뒤. 음수면 과거)
async function moveContest(contestId: string, startMin: number, endMin: number) {
  const now = (await serverNow(contestId)).getTime();
  const { error } = await admin()
    .from('qz_contests')
    .update({ starts_at: new Date(now + startMin * 60_000).toISOString(), ends_at: new Date(now + endMin * 60_000).toISOString() })
    .eq('id', contestId);
  if (error) throw new Error(error.message);
}

// 진행 중인 대회(승인 문항 5개). 문항 본문 「시험 사실 i번의 값은?」, 정답 선택지 글 「i」
async function openContest(title: string): Promise<string> {
  const id = await makeContest('setterA', 60 * 24, 60, title);
  await addApprovedQuestions('setterA', id, 5);
  await moveContest(id, -1, 59);
  return id;
}

// API로 응시를 시작하고(시험 준비) 응시 id를 돌려준다
async function startByApi(user: TestUser, contestId: string): Promise<string> {
  const c = await signedIn(user);
  const { data, error } = await c.rpc('qz_start_attempt', { p_contest_id: contestId });
  if (error) throw new Error(error.message);
  return data as string;
}

async function responseCount(attemptId: string): Promise<number> {
  const { count, error } = await admin().from('qz_responses').select('*', { count: 'exact', head: true }).eq('attempt_id', attemptId);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

test.beforeAll(async () => {
  await deleteTestContests();
});
test.afterAll(async () => {
  await deleteTestContests();
});

// 배포 주소 재현(2026-12-14): 새로 고침만 했는데 leave_count가 가끔 1 늘어남(5번 중 1번). 페이지를 내리는 중의 숨김·blur를 이탈로 셈
test('응시 중 새로 고침은 화면 이탈로 세지 않는다(공고 2.2절 4·8번)', async ({ page }) => {
  test.setTimeout(150_000);
  const id = await openContest('시험 새로 고침 이탈');
  await login(page, 'playerA');
  await page.goto(`/contests/${id}`);
  await page.getByTestId('start-attempt').click();
  await expect(page.getByTestId('submit-answers')).toBeEnabled();
  const leaveCount = async () => {
    const { data, error } = await admin().from('qz_attempts').select('leave_count').eq('contest_id', id).single();
    if (error) throw new Error(error.message);
    return data.leave_count as number;
  };
  const seen: number[] = [];
  for (let i = 0; i < 8; i++) {
    await page.reload();
    await expect(page.getByTestId('submit-answers')).toBeEnabled();
    // 내리는 중에 보낸 기록 요청이 서버에 닿을 시간을 준다
    await page.waitForTimeout(1500);
    seen.push(await leaveCount());
  }
  console.log('새로 고침마다 leave_count:', seen.join(','));
  expect(seen.every((n) => n === 0), seen.join(',')).toBe(true);
  await page.reload();
  await expect(page.getByText('응시 화면을 0번 벗어났습니다')).toBeVisible();
});

test('응시 시작 → 고른 답 유지 → 화면 이탈 1번 → 제출 → 내 답안·순위표·leave-count(PLAN Task 12 Step 7)', async ({ page }) => {
  test.setTimeout(120_000);
  const id = await openContest('시험 응시 흐름');
  await login(page, 'playerA');
  await page.goto(`/contests/${id}`);
  await page.getByTestId('start-attempt').click();
  await expect(page).toHaveURL(new RegExp(`/contests/${id}/attempt$`));

  // 문항 5개 전체가 한 화면에, 선택지 4개는 그 문항 안에(보충 3번)
  const questions = page.getByTestId('attempt-question');
  await expect(questions).toHaveCount(5);
  for (let i = 0; i < 5; i++) await expect(questions.nth(i).getByTestId('answer-choice')).toHaveCount(4);
  await expect(page.getByTestId('answer-choice')).toHaveCount(20);
  const order = await questions.locator('p').allTextContents();

  // 앞 3문항은 정답, 4번째는 오답, 5번째는 고르지 않음
  for (let i = 0; i < 4; i++) {
    const q = questions.nth(i);
    const n = /시험 사실 (\d+)번/.exec((await q.locator('p').textContent()) ?? '')![1];
    const pick = i < 3 ? n : String(Number(n) + 100);
    await q.getByTestId('answer-choice').filter({ hasText: new RegExp(`^${pick}$`) }).click();
    await expect(q.getByTestId('answer-choice').filter({ hasText: new RegExp(`^${pick}$`) })).toHaveAttribute('aria-pressed', 'true');
  }
  const { data: att } = await admin().from('qz_attempts').select('id').eq('contest_id', id).single();
  const attemptId = att!.id as string;
  await expect.poll(() => responseCount(attemptId)).toBe(4);

  // 새로 고침해도 같은 순서와 고른 답(R-ATT-4·5)
  await page.reload();
  expect(await page.getByTestId('attempt-question').locator('p').allTextContents()).toEqual(order);
  await expect(page.locator('[data-testid=answer-choice][aria-pressed=true]')).toHaveCount(4);

  // 화면 이탈: blur와 숨김이 함께 와도 1번(R-LEAVE-1·3). 화면이 연결된 뒤(단추가 풀린 뒤)에 이벤트를 보낸다
  await expect(page.getByTestId('submit-answers')).toBeEnabled();
  await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));
  });
  await expect(page.getByText('응시 화면을 1번 벗어났습니다')).toBeVisible();
  await page.screenshot({ path: 'report/evidence/2026-12-10-task12-attempt.png', fullPage: true });

  await page.getByTestId('submit-answers').click();
  await expect(page.getByTestId('result')).toHaveText('제출: 점수 3');
  // 두 번 제출은 막힘(A-09). 막힘 뒤에도 화면은 제출한 상태 그대로(선택지 막힘, 내 답안 링크)
  await page.getByTestId('submit-answers').click();
  await expect(page.getByTestId('result')).toHaveText(/^막힘: /);
  await expect(page.getByTestId('answer-choice').first()).toBeDisabled();
  await expect(page.getByRole('link', { name: '대회 화면에서 내 답안 보기' })).toBeVisible();

  // 대회 화면: 새 응시 단추 없음, 내 답안(공개 전이라 정답 없음), 순위표(숫자만)
  await page.goto(`/contests/${id}`);
  await expect(page.getByTestId('start-attempt')).toHaveCount(0);
  const mine = page.getByTestId('my-answers');
  await expect(mine.getByTestId('my-score')).toHaveText('3');
  const rows = mine.getByTestId('my-answer-row');
  await expect(rows).toHaveCount(5);
  await expect(page.getByTestId('correct-choice')).toHaveCount(0);
  // 공개 전에는 내 답안 영역 전체에 정답·맞고 틀림 글이 없고, 행에는 문항 본문(채점 문항의 글)도 두지 않는다
  expect(await mine.textContent()).not.toMatch(/정답|오답|맞음|틀림|✓/);
  for (const t of await rows.allTextContents()) expect(t).not.toContain('시험 사실');
  await expect(rows.last().getByTestId('my-choice')).toHaveText('고르지 않음');
  const lb = page.getByTestId('leaderboard-row');
  await expect(lb).toHaveCount(1);
  await expect(lb.getByTestId('rank')).toHaveText('1');
  await expect(lb.getByTestId('name')).toHaveText('시험응시자A');
  await expect(lb.getByTestId('score')).toHaveText('3');
  await expect(lb.getByTestId('elapsed')).toHaveText(/^\d+$/);
  await expect(page.getByTestId('result')).toHaveCount(1);
  await page.screenshot({ path: 'report/evidence/2026-12-10-task12-my-answers.png', fullPage: true });

  // 출제자 화면의 응시 목록에 같은 이탈 횟수
  await logout(page);
  await login(page, 'setterA');
  await page.goto(`/contests/${id}`);
  await expect(page.locator('tr').filter({ hasText: '시험응시자A' }).getByTestId('leave-count')).toHaveText('1');
});

test('5분이 지난 미제출 응시: 이어 풀기 링크, 문항 그대로, 제출하면 「지각」, 순위표에 없음(보충 1번, R-SUB-4)', async ({ page }) => {
  const id = await openContest('시험 지각');
  const attemptId = await startByApi('playerA', id);
  await ageAttempt(attemptId, 6 * 60);
  await login(page, 'playerA');
  await page.goto(`/contests/${id}`);
  await expect(page.getByTestId('start-attempt')).toHaveCount(0);
  await page.getByRole('link', { name: '이어 풀기' }).click();
  await expect(page).toHaveURL(new RegExp(`/contests/${id}/attempt$`));
  await expect(page.getByTestId('attempt-question')).toHaveCount(5);
  await expect(page.getByText('제한 시간이 지났습니다')).toBeVisible();
  await expect(page.getByTestId('submit-answers')).toBeEnabled();
  await page.getByTestId('attempt-question').first().getByTestId('answer-choice').first().click();
  await page.getByTestId('submit-answers').click();
  await expect(page.getByTestId('result')).toHaveText(/^지각: /);
  await page.screenshot({ path: 'report/evidence/2026-12-10-task12-late.png', fullPage: true });

  await page.goto(`/contests/${id}`);
  await expect(page.getByTestId('my-score')).toHaveText('0');
  await expect(page.getByTestId('leaderboard-row')).toHaveCount(0);
});

test('응시 화면에서 「대회 화면으로」 링크로 나가면 화면 이탈 1번(R-LEAVE-1)', async ({ page }) => {
  const id = await openContest('시험 링크로 나감');
  const attemptId = await startByApi('playerA', id);
  await login(page, 'playerA');
  await page.goto(`/contests/${id}/attempt`);
  await expect(page.getByTestId('submit-answers')).toBeEnabled();
  await page.getByRole('link', { name: '대회 화면으로' }).click();
  await expect(page).toHaveURL(new RegExp(`/contests/${id}$`));
  await expect
    .poll(async () => (await admin().from('qz_attempts').select('leave_count').eq('id', attemptId).single()).data?.leave_count)
    .toBe(1);
});

test('정답 공개 시각 뒤에는 행마다 correct-choice(R-MY-1)', async ({ page }) => {
  const id = await openContest('시험 정답 공개');
  const attemptId = await startByApi('playerA', id);
  const player = await signedIn('playerA');
  const { data: qs } = await admin().from('qz_questions').select('id').eq('contest_id', id);
  const answers = Object.fromEntries((qs ?? []).map((q) => [q.id as string, 1]));
  const { error } = await player.rpc('qz_submit_attempt', { p_attempt_id: attemptId, p_answers: answers });
  if (error) throw new Error(error.message);
  await moveContest(id, -30, -10);

  await login(page, 'playerA');
  await page.goto(`/contests/${id}`);
  await expect(page.getByTestId('my-score')).toHaveText('5');
  const rows = page.getByTestId('my-answer-row');
  await expect(rows).toHaveCount(5);
  await expect(rows.getByTestId('correct-choice')).toHaveCount(5);
  // 모두 정답(선택 1)을 냈으므로 행마다 내 선택과 정답이 같다
  expect(await rows.getByTestId('correct-choice').allTextContents()).toEqual(await rows.getByTestId('my-choice').allTextContents());
  await page.screenshot({ path: 'report/evidence/2026-12-10-task12-revealed.png', fullPage: true });
});

test('외부인: 첫 화면 → 대회 링크 → 순위표, 응시 단추 없음(공고 2.6.1·2.6.8항)', async ({ page }) => {
  const id = await openContest('시험 외부인 순위표');
  const attemptId = await startByApi('playerB', id);
  const { data: qs } = await admin().from('qz_questions').select('id').eq('contest_id', id);
  const answers = Object.fromEntries((qs ?? []).map((q) => [q.id as string, 1]));
  const { error } = await (await signedIn('playerB')).rpc('qz_submit_attempt', { p_attempt_id: attemptId, p_answers: answers });
  if (error) throw new Error(error.message);

  await page.goto('/');
  await page.getByTestId('contest-link').filter({ hasText: '시험 외부인 순위표' }).click();
  await expect(page).toHaveURL(new RegExp(`/contests/${id}$`));
  const lb = page.getByTestId('leaderboard-row');
  await expect(lb).toHaveCount(1);
  await expect(lb.getByTestId('name')).toHaveText('시험응시자B');
  await expect(lb.getByTestId('score')).toHaveText('5');
  await expect(page.getByTestId('start-attempt')).toHaveCount(0);
  await expect(page.getByTestId('my-answers')).toHaveCount(0);
  await page.screenshot({ path: 'report/evidence/2026-12-10-task12-outsider.png', fullPage: true });
});

test('시작 전 대회와 승인 문항이 모자란 대회에는 start-attempt가 없다(R-ATT-2·3)', async ({ page }) => {
  const before = await makeContest('setterA', 60 * 24, 60, '시험 시작 전 응시');
  await addApprovedQuestions('setterA', before, 5);
  const few = await makeContest('setterA', 60 * 24, 60, '시험 문항 모자람');
  await addApprovedQuestions('setterA', few, 4);
  await moveContest(few, -1, 59);

  await login(page, 'playerA');
  await page.goto(`/contests/${before}`);
  await expect(page.getByText('대회가 시작되면 여기서 응시를 시작할 수 있습니다')).toBeVisible();
  await expect(page.getByTestId('start-attempt')).toHaveCount(0);
  await page.goto(`/contests/${few}`);
  await expect(page.getByText('승인한 문항이 5~20개가 아니어서')).toBeVisible();
  await expect(page.getByTestId('start-attempt')).toHaveCount(0);
  // 응시 화면 주소로 바로 와도 응시가 없으면 대회 화면으로 돌아간다
  await page.goto(`/contests/${few}/attempt`);
  await expect(page).toHaveURL(new RegExp(`/contests/${few}$`));
});
