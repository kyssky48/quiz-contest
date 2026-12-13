// 생성: 2026-12-14 01:35 (KST)
// Task 16 Step 3 지적(security-reviewer): 웹 앱 일반 보안 수칙(공고 1.1절 ③).
// 로그인 토큰 쿠키는 브라우저 JS가 읽지 못하게(httpOnly), 다른 사이트가 이 앱을 iframe으로 띄우지 못하게(X-Frame-Options, CSP frame-ancestors).
// 이 앱은 브라우저용 Supabase 클라이언트를 쓰지 않아 JS가 토큰을 읽을 일이 없다. 실행: npm run test:e2e:local(BASE_URL로 배포 주소 지정 가능)
import { expect, test } from '@playwright/test';
import { emailOf, testPassword } from '../db/helpers.ts';

test('응답에 iframe 차단 머리말이 있다(X-Frame-Options: DENY, CSP frame-ancestors none)', async ({ request }) => {
  for (const path of ['/', '/contests/00000000-0000-0000-0000-000000000000']) {
    const res = await request.get(path);
    const h = res.headers();
    expect(h['x-frame-options'], `${path} X-Frame-Options`).toBe('DENY');
    expect(h['content-security-policy'] ?? '', `${path} CSP`).toContain("frame-ancestors 'none'");
  }
});

test('로그인 토큰 쿠키는 httpOnly라 브라우저 JS(document.cookie)로 읽을 수 없다', async ({ page, context }) => {
  await page.goto('/');
  await page.getByTestId('login-email').fill(emailOf('playerA'));
  await page.getByTestId('login-password').fill(testPassword());
  await page.getByTestId('login-submit').click();
  await expect(page.getByTestId('logout')).toBeVisible();

  const auth = (await context.cookies()).filter((c) => c.name.startsWith('sb-') && c.name.includes('auth-token'));
  // 값은 출력하지 않고 이름과 속성만 본다
  const flags = auth.map((c) => ({ name: c.name, httpOnly: c.httpOnly, sameSite: c.sameSite }));
  console.log('로그인 토큰 쿠키:', JSON.stringify(flags));
  expect(auth.length).toBeGreaterThan(0);
  expect(flags.every((f) => f.httpOnly), JSON.stringify(flags)).toBe(true);
  expect(await page.evaluate(() => document.cookie.includes('auth-token'))).toBe(false);

  // httpOnly여도 서버가 쿠키를 읽어 로그인이 유지된다(새로 고침, 로그아웃)
  await page.reload();
  await expect(page.getByTestId('logout')).toBeVisible();
  await page.getByTestId('logout').click();
  await expect(page.getByTestId('login-email')).toBeVisible();
});
