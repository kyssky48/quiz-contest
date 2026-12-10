// 생성: 2026-12-10 16:40 (KST)
// 화면 시험 설정. BASE_URL이 없으면 로컬 개발 서버(npm run dev, 3000번)를 본다.
// 이 PC는 Playwright 브라우저를 내려받지 않고 설치된 Edge를 쓴다(channel)
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  expect: { timeout: 30_000 },
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    channel: 'msedge',
    navigationTimeout: 120_000,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
  },
});
