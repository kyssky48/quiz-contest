// 생성: 2026-12-10 16:40 (KST)
// Task 8 Step 5: 로그인, 로그아웃, 역할 없는 사용자의 역할 선택 화면(R-AUTH-2·3, R-ROLE-3)
// 비밀번호는 .env.test의 TEST_USER_PASSWORD에서 읽고 출력하지 않는다. 실행: npm run test:e2e:local
import { expect, test, type Page } from '@playwright/test';
import { emailOf, testPassword, type TestUser } from '../db/helpers.ts';

async function login(page: Page, user: TestUser, password = testPassword()) {
  await page.goto('/');
  await page.getByTestId('login-email').fill(emailOf(user));
  await page.getByTestId('login-password').fill(password);
  await page.getByTestId('login-submit').click();
}

test('로그아웃 상태의 첫 화면에 로그인 칸 4개가 있다(공고 2.6.2항)', async ({ page }) => {
  await page.goto('/');
  for (const id of ['login-email', 'login-password', 'login-submit', 'login-github']) {
    await expect(page.getByTestId(id)).toHaveCount(1);
  }
  await expect(page.getByTestId('logout')).toHaveCount(0);
});

test('출제자로 로그인하면 이름·역할·로그아웃이 보이고, 로그아웃하면 로그인 칸으로 돌아온다', async ({ page }) => {
  await login(page, 'setterA');
  await expect(page.getByTestId('logout')).toBeVisible();
  await expect(page.getByText('시험출제자A · 출제자')).toBeVisible();
  await expect(page.getByTestId('login-email')).toHaveCount(0);
  await page.screenshot({ path: 'report/evidence/2026-12-10-task8-login-setter.png', fullPage: true });

  await page.getByTestId('logout').click();
  await expect(page.getByTestId('login-email')).toBeVisible();
  await expect(page.getByTestId('logout')).toHaveCount(0);
});

test('역할이 없는 계정은 로그인 뒤 역할 선택 화면으로 간다(R-ROLE-3)', async ({ page }) => {
  await login(page, 'noRole');
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(page.getByRole('radio', { name: /출제자/ })).toBeVisible();
  await expect(page.getByRole('radio', { name: /응시자/ })).toBeVisible();
  await expect(page.getByText('한 번 정하면 바꿀 수 없습니다')).toBeVisible();
  // 이메일 계정이라 표시 이름 기본값이 비어 있다(이메일을 기본값으로 쓰지 않음)
  await expect(page.locator('input[name="display_name"]')).toHaveValue('');
  await page.screenshot({ path: 'report/evidence/2026-12-10-task8-onboarding.png', fullPage: true });
});

test('틀린 비밀번호는 result에 「막힘」', async ({ page }) => {
  await login(page, 'setterA', 'wrong-password-for-test');
  await expect(page.getByTestId('result')).toHaveText('막힘: 이메일이나 비밀번호가 맞지 않음');
  await expect(page.getByTestId('logout')).toHaveCount(0);
});

test('역할이 있는 사용자가 /onboarding에 오면 첫 화면으로 돌아간다', async ({ page }) => {
  await login(page, 'playerA');
  await expect(page.getByTestId('logout')).toBeVisible();
  await page.goto('/onboarding');
  await expect(page).toHaveURL(/\/$/);
});

test('인증 코드가 틀린 callback은 다른 사이트로 가지 않고 첫 화면에 「막힘」(A-26)', async ({ page }) => {
  await page.goto('/auth/callback?code=bad-code&next=//evil.example');
  await expect(page).toHaveURL(/\/\?login=failed$/);
  await expect(page.getByTestId('result')).toHaveText('막힘: 로그인하지 못했습니다');
});
