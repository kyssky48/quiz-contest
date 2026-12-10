// 생성: 2026-12-10 16:40 (KST)
// Next.js 16에서 middleware.ts의 새 이름(node_modules/next/dist/docs/messages/middleware-to-proxy.md).
// 로그인 세션 갱신만 한다. 권한 확인은 서버 액션과 DB 함수가 각각 한다
import type { NextRequest } from 'next/server';
import { updateSession } from './lib/supabase/proxy.ts';

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
