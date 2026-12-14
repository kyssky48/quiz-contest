// 생성: 2026-12-10 20:03 (KST)
// Task 11: AI 문항 초안(공고 2.5절, 2.6.4·2.6.6항). 늘 도는 시험은 오픈라우터를 부르지 않는다.
// 실제 호출: E2E_AI=1 npm run test:e2e:local -- ai  (초안이 생기거나 「실패」)
// 틀린 키:  OPENROUTER_API_KEY를 틀리게 한 개발 서버에서 E2E_AI_BADKEY=1 npm run test:e2e:local -- ai  (「실패」와 안내)
import { expect, test, type Page } from '@playwright/test';
import { deleteTestContests, emailOf, makeContest, testPassword, type TestUser } from '../db/helpers.ts';

const SOURCE = [
  '한라산은 제주도에 있는 산이다.',
  '한라산의 높이는 1947미터로 남한에서 가장 높은 산이다.',
  '백록담은 한라산 꼭대기에 있는 화구호이다.',
  '제주도는 1946년에 전라남도에서 분리되어 도가 되었다.',
  '성산일출봉은 2007년에 유네스코 세계자연유산으로 등재되었다.',
].join('\n');

async function login(page: Page, user: TestUser) {
  await page.goto('/');
  await page.getByTestId('login-email').fill(emailOf(user));
  await page.getByTestId('login-password').fill(testPassword());
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('logout')).toBeVisible();
}

test.beforeAll(async () => {
  await deleteTestContests();
});
test.afterAll(async () => {
  await deleteTestContests();
});

// 자료가 비어 AI 초안을 만들 수 없는 것도 AI 초안 실패로 본다(공고 2.6.4항: 실패하면 「실패」와 손으로 넣는 칸 안내)
test('출제자 구역에 ai-draft 단추가 있고, 자료가 비면 AI를 부르지 않고 「실패」와 손으로 넣는 칸 안내', async ({ page }) => {
  const id = await makeContest('setterA', 60 * 24, 60, '시험 AI 빈 자료');
  await login(page, 'setterA');
  await page.goto(`/contests/${id}`);
  await expect(page.getByTestId('ai-draft')).toHaveCount(1);
  await page.getByTestId('ai-draft').click();
  await expect(page.getByTestId('result')).toHaveText('실패: 자료 칸에 글을 먼저 넣어 주세요. 아래 칸에 문항을 직접 넣어도 됩니다.');
  await expect(page.locator('article')).toHaveCount(0);
});

// 사용자 보고(2026-12-14): AI 초안은 20~60초 걸리는데 그동안 화면에 바뀌는 글이 없어 「아무것도 바뀌지 않는」 것처럼 보임.
// 서버 액션 요청(POST)을 브라우저에서 붙잡아 처리 중 상태를 만든다. 자료는 비워 오픈라우터는 부르지 않는다
test('AI 초안을 기다리는 동안 「처리 중」 안내가 보이고(result 밖), 끝나면 사라진다', async ({ page }) => {
  const id = await makeContest('setterA', 60 * 24, 60, '시험 AI 처리 중');
  await login(page, 'setterA');
  await page.goto(`/contests/${id}`);
  let release = () => {};
  const gate = new Promise<void>((r) => (release = r));
  await page.route(
    (url) => url.pathname === `/contests/${id}`,
    async (route) => {
      if (route.request().method() === 'POST') await gate;
      await route.continue();
    },
  );
  await expect(page.getByTestId('ai-draft')).toBeEnabled();
  await page.getByTestId('ai-draft').click();
  // 개발 서버에는 Next.js 표시기의 role=status(「Rendering...」)가 따로 있어 출제자 구역 안으로 좁힌다
  const status = page.locator('section.setter-panel').getByRole('status');
  await expect(status).toHaveText('처리 중: AI 초안을 만드는 중입니다(최대 90초). 끝나면 아래 결과 칸에 결과가 나옵니다.');
  // result의 첫 낱말 규칙(제출·지각·막힘·실패)을 건드리지 않게 안내는 result 칸 밖에 둔다
  await expect(page.getByTestId('result')).toHaveText('');
  release();
  await expect(page.getByTestId('result')).toHaveText('실패: 자료 칸에 글을 먼저 넣어 주세요. 아래 칸에 문항을 직접 넣어도 됩니다.');
  await expect(status).toHaveCount(0);
});

test('다른 출제자와 응시자에게는 ai-draft가 없다(A-24)', async ({ page }) => {
  const id = await makeContest('setterA', 60 * 24, 60, '시험 AI 남의 대회');
  for (const user of ['setterB', 'playerA'] as const) {
    await login(page, user);
    await page.goto(`/contests/${id}`);
    await expect(page.getByRole('heading', { name: '시험 AI 남의 대회' })).toBeVisible();
    await expect(page.getByTestId('ai-draft')).toHaveCount(0);
    await page.goto('/');
    await page.getByTestId('logout').click();
    await expect(page.getByTestId('login-email')).toBeVisible();
  }
});

test('실제 호출: 초안이 생기거나 「실패」와 손으로 넣는 칸 안내(공고 3.1.1항 ⑧)', async ({ page }) => {
  test.skip(!process.env.E2E_AI, 'E2E_AI=1일 때만(오픈라우터 호출)');
  test.setTimeout(180_000);
  const id = await makeContest('setterA', 60 * 24, 60, '시험 AI 실제 호출');
  await login(page, 'setterA');
  await page.goto(`/contests/${id}`);
  await page.getByTestId('source-text').fill(SOURCE);
  await page.getByTestId('ai-draft').click();
  const result = page.getByTestId('result');
  await expect(result).toHaveText(/^(AI 초안 \d+개를 만들었습니다|실패: )/, { timeout: 110_000 });
  const text = (await result.textContent()) ?? '';
  console.log('AI 결과:', text, '/ 초안 카드', await page.locator('article').count());
  await page.screenshot({ path: 'report/evidence/2026-12-10-task11-ai-real.png', fullPage: true });
  if (text.startsWith('실패')) {
    await expect(result).toContainText('아래 칸에 문항을 직접 넣어 주세요');
    await expect(page.getByTestId('question-body')).toBeEnabled();
    return;
  }
  // AI 초안도 같은 승인 조건을 거친다: 근거의 출처가 비어 있어 승인 단추가 막힌다(R-AI-3)
  const cards = page.locator('article');
  expect(await cards.count()).toBeGreaterThan(0);
  await expect(cards.first()).toContainText('AI 초안');
  await expect(cards.first()).toContainText('근거의 출처가 없음');
  await expect(cards.first().getByTestId('question-approve')).toBeDisabled();
});

test('틀린 키: 「실패」와 손으로 넣는 칸 안내, 손으로 넣기는 그대로 된다(R-AI-2)', async ({ page }) => {
  test.skip(!process.env.E2E_AI_BADKEY, 'E2E_AI_BADKEY=1, 틀린 키의 개발 서버일 때만');
  test.setTimeout(180_000);
  const id = await makeContest('setterA', 60 * 24, 60, '시험 AI 틀린 키');
  await login(page, 'setterA');
  await page.goto(`/contests/${id}`);
  await page.getByTestId('source-text').fill(SOURCE);
  await page.getByTestId('ai-draft').click();
  const result = page.getByTestId('result');
  await expect(result).toHaveText('실패: AI 초안을 만들지 못했습니다. 아래 칸에 문항을 직접 넣어 주세요.', { timeout: 110_000 });
  await expect(page.locator('article')).toHaveCount(0);
  await page.screenshot({ path: 'report/evidence/2026-12-10-task11-ai-badkey.png', fullPage: true });

  // 실패 뒤에도 손으로 넣는 칸으로 등록할 수 있다(공고 2.5절 2번). 자료는 AI 초안 단추가 이미 저장함
  await page.getByTestId('question-body').fill('한라산은 어느 섬에 있는가?');
  for (const [i, c] of ['제주도', '울릉도', '거제도', '강화도'].entries()) await page.getByTestId(`question-choice-${i + 1}`).fill(c);
  await page.getByTestId('question-correct').selectOption('1');
  await page.getByTestId('question-evidence').fill('한라산은 제주도에 있는 산이다.');
  await page.getByTestId('question-evidence-source').fill('시험용 자료');
  await page.getByTestId('question-save').click();
  await expect(result).toHaveText(/^저장함/);
  await expect(page.locator('article').getByTestId('question-approve')).toBeEnabled();
});
