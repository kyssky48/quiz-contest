// 생성: 2026-12-10 17:02 (KST)
// Task 9 Step 5·6: 첫 화면 대회 목록, 대회 개최, 「막힘」(Review Focus 5), 제목의 스크립트가 실행되지 않음(A-25)
// 실행: npm run test:e2e:local(로컬 개발 서버). 만든 대회는 끝에 지운다(시험 준비용 secret 키, .env.test)
import { expect, test, type Page } from '@playwright/test';
import { deleteTestContests, emailOf, testPassword, type TestUser } from '../db/helpers.ts';

// 지금부터 minutes분 뒤의 한국 시각을 datetime-local 형식(2026-12-15T09:00)으로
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

async function fillContest(page: Page, title: string, starts: string, ends: string) {
  await page.goto('/contests/new');
  await page.getByTestId('contest-title').fill(title);
  await page.getByTestId('contest-starts').fill(starts);
  await page.getByTestId('contest-ends').fill(ends);
  await page.getByTestId('contest-save').click();
}

test.beforeAll(async () => {
  await deleteTestContests();
});

test.afterAll(async () => {
  await deleteTestContests();
});

test('출제자가 대회를 저장하면 대회 화면으로 가고, 넣은 한국 시각이 그대로 보인다(R-CON-5·6)', async ({ page }) => {
  await login(page, 'setterA');
  await page.getByTestId('contest-new').click();
  await expect(page).toHaveURL(/\/contests\/new$/);

  const starts = kstLocal(24 * 60);
  const ends = kstLocal(25 * 60);
  await fillContest(page, '시험 대회 목록 확인', starts, ends);

  await expect(page).toHaveURL(/\/contests\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: '시험 대회 목록 확인' })).toBeVisible();
  await expect(page.getByText(`시작 ${starts.replace('T', ' ')} · 종료 ${ends.replace('T', ' ')} (한국 시각)`)).toBeVisible();
  await expect(page.getByText(/상태: 시작 전/)).toBeVisible();
  await page.screenshot({ path: 'report/evidence/2026-12-10-task9-contest-page.png', fullPage: true });

  // 첫 화면 목록에 그 대회의 링크가 있다
  await page.goto('/');
  const link = page.getByTestId('contest-link').filter({ hasText: '시험 대회 목록 확인' });
  await expect(link).toHaveCount(1);
  await link.click();
  await expect(page.getByRole('heading', { name: '시험 대회 목록 확인' })).toBeVisible();
});

test('빈칸·틀린 값은 500 오류가 아니라 result에 「막힘」(Review Focus 5, A-20)', async ({ page }) => {
  await login(page, 'setterA');
  const cases: [string, string, string, RegExp][] = [
    ['', kstLocal(60), kstLocal(120), /^막힘: 대회 이름은 1~100자여야 함$/],
    ['시험 빈 시작', '', kstLocal(120), /^막힘: 시작 시각 형식이 맞지 않음/],
    ['시험 빈 종료', kstLocal(60), '', /^막힘: 종료 시각 형식이 맞지 않음/],
    ['시험 종료가 앞', kstLocal(120), kstLocal(60), /^막힘: 대회 길이는 6분 이상 24시간 이하여야 함$/],
    ['시험 과거 시작', kstLocal(-60), kstLocal(60), /^막힘: 시작 시각은 지금 이후여야 함$/],
    ['시험 5분 대회', kstLocal(60), kstLocal(65), /^막힘: 대회 길이는 6분 이상 24시간 이하여야 함$/],
  ];
  for (const [title, starts, ends, expected] of cases) {
    await fillContest(page, title, starts, ends);
    await expect(page.getByTestId('result'), title).toHaveText(expected);
    await expect(page).toHaveURL(/\/contests\/new$/);
  }
  await page.screenshot({ path: 'report/evidence/2026-12-10-task9-blocked.png', fullPage: true });
});

test('제목의 HTML은 목록과 대회 화면에 글자 그대로 보이고 실행되지 않는다(A-25)', async ({ page }) => {
  let dialogs = 0;
  page.on('dialog', async (d) => {
    dialogs += 1;
    await d.dismiss();
  });
  const title = '<img src=x onerror=alert(1)>';
  await login(page, 'setterA');
  await fillContest(page, title, kstLocal(24 * 60), kstLocal(25 * 60));
  await expect(page.getByRole('heading', { name: title })).toBeVisible();

  await page.goto('/');
  await expect(page.getByTestId('contest-link').filter({ hasText: title })).toHaveCount(1);
  await expect(page.locator('img')).toHaveCount(0);
  await page.screenshot({ path: 'report/evidence/2026-12-10-task9-xss-list.png', fullPage: true });
  expect(dialogs).toBe(0);
});

test('응시자에게는 대회 개최 링크가 없고, /contests/new에는 양식이 없다(R-CON-1)', async ({ page }) => {
  await login(page, 'playerA');
  await expect(page.getByTestId('contest-new')).toHaveCount(0);
  await page.goto('/contests/new');
  await expect(page.getByText('출제자만 대회를 열 수 있습니다')).toBeVisible();
  await expect(page.getByTestId('contest-save')).toHaveCount(0);
});

test('외부인도 첫 화면에서 대회 목록과 대회 화면을 본다(공고 2.6.1항)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('contest-new')).toHaveCount(0);
  const links = page.getByTestId('contest-link');
  await expect(links.first()).toBeVisible();
  await links.first().click();
  await expect(page).toHaveURL(/\/contests\/[0-9a-f-]{36}$/);
  await expect(page.getByText(/^시작 .* \(한국 시각\)$/)).toBeVisible();

  // 로그아웃 상태로 /contests/new에 오면 첫 화면으로
  await page.goto('/contests/new');
  await expect(page).toHaveURL(/\/$/);
});

test('없는 대회는 404 화면', async ({ page }) => {
  const res = await page.goto('/contests/00000000-0000-0000-0000-000000000000');
  expect(res?.status()).toBe(404);
  const res2 = await page.goto('/contests/not-a-uuid');
  expect(res2?.status()).toBe(404);
});
