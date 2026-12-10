// 생성: 2026-12-10 17:15 (KST)
// Task 10: 대회 화면 출제자 구역. 채점 순서(자료 → 양식 1개 → question-save → 그 본문이 보이는 초안의 question-approve, 공고 2.6.10항),
// 승인 조건(2.5절 3번), 수정·승인 취소·삭제, 시작 뒤 잠김(A-18), 응시 목록의 leave-count, 남의 대회(A-17·32)
// 실행: npm run test:e2e:local. 시각 옮기기·응시 만들기는 시험 준비용(secret 키, .env.test)
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  addApprovedQuestions,
  admin,
  deleteTestContests,
  emailOf,
  makeContest,
  serverNow,
  signedIn,
  testPassword,
  type TestUser,
} from '../db/helpers.ts';

const SOURCE = [
  '한라산은 제주도에 있는 산이다.',
  '한라산의 높이는 1947미터로 남한에서 가장 높은 산이다.',
  '백록담은 한라산 꼭대기에 있는 화구호이다.',
].join('\n');

async function login(page: Page, user: TestUser) {
  await page.goto('/');
  await page.getByTestId('login-email').fill(emailOf(user));
  await page.getByTestId('login-password').fill(testPassword());
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('logout')).toBeVisible();
}

type Q = { body: string; choices: [string, string, string, string]; correct: string; criterion?: string; evidence: string; source: string };

async function fillQuestion(page: Page, q: Q) {
  await page.getByTestId('question-body').fill(q.body);
  for (let i = 0; i < 4; i++) await page.getByTestId(`question-choice-${i + 1}`).fill(q.choices[i]);
  await page.getByTestId('question-correct').selectOption(q.correct);
  await page.getByTestId('question-criterion').fill(q.criterion ?? '');
  await page.getByTestId('question-evidence').fill(q.evidence);
  await page.getByTestId('question-evidence-source').fill(q.source);
}

function card(page: Page, body: string): Locator {
  return page.locator('article').filter({ has: page.getByText(body, { exact: true }) });
}

// 시험 준비: 대회를 DB 시각 기준으로 진행 중으로 옮긴다
async function openByServerTime(contestId: string) {
  const now = (await serverNow(contestId)).getTime();
  const { error } = await admin()
    .from('qz_contests')
    .update({ starts_at: new Date(now - 60_000).toISOString(), ends_at: new Date(now + 59 * 60_000).toISOString() })
    .eq('id', contestId);
  if (error) throw new Error(error.message);
}

test.beforeAll(async () => {
  await deleteTestContests();
});
test.afterAll(async () => {
  await deleteTestContests();
});

test('채점 순서: 자료를 넣고 양식 1개를 채워 저장하면 초안이 되고, 그 초안의 승인 단추로 승인된다', async ({ page }) => {
  const id = await makeContest('setterA', 60 * 24, 60, '시험 출제자 구역');
  await login(page, 'setterA');
  await page.goto(`/contests/${id}`);

  // 자료는 source-save를 누르지 않고 question-save와 함께 저장된다(DESIGN 5.2절)
  await page.getByTestId('source-text').fill(SOURCE);
  const body = '한라산은 어느 섬에 있는가?';
  await fillQuestion(page, {
    body,
    choices: ['제주도', '울릉도', '거제도', '강화도'],
    correct: '1',
    evidence: '한라산은 제주도에 있는 산이다.',
    source: '시험용 자료',
  });
  await page.getByTestId('question-save').click();
  await expect(page.getByTestId('result')).toHaveText(/^저장함/);
  // 저장에 성공하면 문항 칸은 비고 자료 칸은 남는다
  await expect(page.getByTestId('question-body')).toHaveValue('');
  await expect(page.getByTestId('source-text')).toHaveValue(SOURCE);

  const c = card(page, body);
  await expect(c).toHaveCount(1);
  await expect(c.getByTestId('question-approve')).toBeEnabled();
  await page.screenshot({ path: 'report/evidence/2026-12-10-task10-draft.png', fullPage: true });

  await c.getByTestId('question-approve').click();
  await expect(page.getByTestId('result')).toHaveText('승인함');
  await expect(card(page, body)).toHaveCount(0);
  await expect(page.locator('.approved li').filter({ hasText: body })).toHaveCount(1);
  await expect(page.getByText('승인한 문항 1개(응시하려면 5~20개)')).toBeVisible();
  await page.screenshot({ path: 'report/evidence/2026-12-10-task10-approved.png', fullPage: true });

  // 새로 고침해도 자료와 승인이 남는다
  await page.reload();
  await expect(page.getByTestId('source-text')).toHaveValue(SOURCE);
  await expect(page.locator('.approved li').filter({ hasText: body })).toHaveCount(1);
});

test('승인 조건을 어긴 초안은 승인 단추가 막히고 남은 문제가 글로 보인다(공고 2.5절 3번)', async ({ page }) => {
  const id = await makeContest('setterA', 60 * 24, 60, '시험 승인 조건');
  await login(page, 'setterA');
  await page.goto(`/contests/${id}`);

  // 자료 없이 저장: 근거가 자료에 없음
  await fillQuestion(page, {
    body: '자료 없이 저장한 문항',
    choices: ['가', '나', '다', '라'],
    correct: '2',
    evidence: '한라산은 제주도에 있는 산이다.',
    source: '시험용 자료',
  });
  await page.getByTestId('question-save').click();
  await expect(page.getByTestId('result')).toHaveText(/^저장함/);
  const noSource = card(page, '자료 없이 저장한 문항');
  await expect(noSource.getByTestId('question-approve')).toBeDisabled();
  await expect(noSource).toContainText('근거 문장이 자료에 그대로 없음');

  // 자료를 넣은 뒤: 최상급인데 기준 없음, 출처 없음, 선택지 겹침
  await page.getByTestId('source-text').fill(SOURCE);
  await page.getByTestId('source-save').click();
  await expect(page.getByTestId('result')).toHaveText('자료를 저장함');
  await fillQuestion(page, {
    body: '남한에서 가장 높은 산은?',
    choices: ['한라산', '지리산', '한라산 ', '설악산'],
    correct: '1',
    evidence: '한라산의 높이는 1947미터로 남한에서 가장 높은 산이다.',
    source: '',
  });
  await page.getByTestId('question-save').click();
  await expect(page.getByTestId('result')).toHaveText(/^저장함/);
  const bad = card(page, '남한에서 가장 높은 산은?');
  await expect(bad.getByTestId('question-approve')).toBeDisabled();
  await expect(bad).toContainText('판단 기준이 없음');
  await expect(bad).toContainText('근거의 출처가 없음');
  await expect(bad).toContainText('선택지 4개 가운데 같은 것이 있음');
  // 자료를 저장한 뒤에는 앞 초안의 근거가 자료에 있으므로 승인할 수 있다
  await expect(noSource.getByTestId('question-approve')).toBeEnabled();
  await page.screenshot({ path: 'report/evidence/2026-12-10-task10-problems.png', fullPage: true });

  // 수정: 카드 밖의 양식에 값이 채워지고, 고쳐 저장하면 승인 단추가 풀린다
  await bad.getByRole('button', { name: '수정' }).click();
  await expect(page.getByTestId('question-body')).toHaveValue('남한에서 가장 높은 산은?');
  await page.getByTestId('question-choice-3').fill('한라봉');
  await page.getByTestId('question-criterion').fill('해발 높이, 2026년 기준');
  await page.getByTestId('question-evidence-source').fill('시험용 자료');
  await page.getByTestId('question-save').click();
  await expect(page.getByTestId('result')).toHaveText(/^고쳐 저장함/);
  await expect(card(page, '남한에서 가장 높은 산은?')).toHaveCount(1);
  await expect(card(page, '남한에서 가장 높은 산은?').getByTestId('question-approve')).toBeEnabled();
});

test('빈칸 문항 저장은 result에 「막힘」이고 넣은 값이 남는다(Review Focus 5)', async ({ page }) => {
  const id = await makeContest('setterA', 60 * 24, 60, '시험 빈칸 문항');
  await login(page, 'setterA');
  await page.goto(`/contests/${id}`);
  await page.getByTestId('question-body').fill('선택지가 빈 문항');
  await page.getByTestId('question-save').click();
  await expect(page.getByTestId('result')).toHaveText(/^막힘: /);
  await expect(page.getByTestId('question-body')).toHaveValue('선택지가 빈 문항');
  await expect(page.locator('article')).toHaveCount(0);
});

test('승인 취소와 삭제', async ({ page }) => {
  const id = await makeContest('setterA', 60 * 24, 60, '시험 승인 취소');
  await addApprovedQuestions('setterA', id, 1);
  await login(page, 'setterA');
  await page.goto(`/contests/${id}`);

  await page.getByTestId('question-unapprove').click();
  await expect(page.getByTestId('result')).toHaveText(/^승인을 취소함/);
  await expect(page.getByTestId('question-unapprove')).toHaveCount(0);
  const c = page.locator('article');
  await expect(c).toHaveCount(1);
  // 승인한 문항에는 question-approve가 없고, 초안으로 돌아온 뒤에만 있다(공고 2.6.5항)
  await expect(c.getByTestId('question-approve')).toHaveCount(1);

  await c.getByRole('button', { name: '삭제' }).click();
  await expect(page.getByTestId('result')).toHaveText('삭제함');
  await expect(page.locator('article')).toHaveCount(0);
});

test('처리 중에는 result에 앞 글이 남지 않고, 넣은 칸이 처리 결과로 지워지지 않는다', async ({ page }) => {
  const id = await makeContest('setterA', 60 * 24, 60, '시험 처리 중');
  const ids = await addApprovedQuestions('setterA', id, 2);
  const sa = await signedIn('setterA');
  for (const q of ids) {
    const r = await sa.rpc('qz_unapprove_question', { p_id: q });
    if (r.error) throw new Error(r.error.message);
  }
  await login(page, 'setterA');
  await page.goto(`/contests/${id}`);
  const result = page.getByTestId('result');

  // 같은 성공 글이 연달아 와도, 처리 중에는 앞 글이 보이지 않는다
  await page.getByTestId('question-approve').first().click();
  await expect(result).toHaveText('승인함');
  await page.getByTestId('question-approve').first().click();
  await expect(result).toHaveText('');
  await expect(result).toHaveText('승인함');
  await expect(page.getByTestId('question-approve')).toHaveCount(0);

  // 저장 결과를 기다리지 않고 다음 문항을 넣어도, 그 값은 앞 저장의 「칸 비우기」로 지워지지 않는다
  await fillQuestion(page, {
    body: '첫 문항',
    choices: ['보기1', '보기2', '보기3', '보기4'],
    correct: '1',
    evidence: '시험 사실 1번은 1입니다.',
    source: '시험용 자료',
  });
  await page.getByTestId('question-save').click();
  await page.getByTestId('question-body').fill('둘째 문항');
  await expect(result).toHaveText(/^저장함/);
  await expect(page.getByTestId('question-body')).toHaveValue('둘째 문항');
});

test('시작한 대회는 입력 칸과 단추가 없고, 응시 목록에 화면 이탈 횟수가 보인다(A-18, R-LEAVE-4)', async ({ page }) => {
  const id = await makeContest('setterA', 60 * 24, 60, '시험 시작한 대회');
  await addApprovedQuestions('setterA', id, 5);
  await openByServerTime(id);
  const player = await signedIn('playerA');
  const { data: attemptId, error } = await player.rpc('qz_start_attempt', { p_contest_id: id });
  if (error) throw new Error(error.message);
  for (let i = 0; i < 2; i++) {
    const r = await player.rpc('qz_record_leave', { p_attempt_id: attemptId });
    if (r.error) throw new Error(r.error.message);
  }

  await login(page, 'setterA');
  await page.goto(`/contests/${id}`);
  await expect(page.getByText('대회가 시작되어 고칠 수 없습니다')).toBeVisible();
  for (const tid of ['source-text', 'source-save', 'ai-draft', 'question-body', 'question-save', 'question-approve', 'question-unapprove']) {
    await expect(page.getByTestId(tid), tid).toHaveCount(0);
  }
  const row = page.locator('tr').filter({ hasText: '시험응시자A' });
  await expect(row.getByTestId('leave-count')).toHaveText('2');
  await page.screenshot({ path: 'report/evidence/2026-12-10-task10-started.png', fullPage: true });
});

test('다른 출제자와 응시자, 외부인에게는 출제자 구역과 자료가 없다(A-17·32)', async ({ page }) => {
  const id = await makeContest('setterA', 60 * 24, 60, '시험 남의 대회');
  await addApprovedQuestions('setterA', id, 1);
  for (const user of ['setterB', 'playerA'] as const) {
    await login(page, user);
    await page.goto(`/contests/${id}`);
    await expect(page.getByRole('heading', { name: '시험 남의 대회' })).toBeVisible();
    await expect(page.getByText('출제자 구역')).toHaveCount(0);
    await expect(page.getByTestId('source-text')).toHaveCount(0);
    await expect(page.getByText('시험 사실 1번은 1입니다.')).toHaveCount(0);
    await page.goto('/');
    await page.getByTestId('logout').click();
    await expect(page.getByTestId('login-email')).toBeVisible();
  }
  await page.goto(`/contests/${id}`);
  await expect(page.getByText('출제자 구역')).toHaveCount(0);
});
