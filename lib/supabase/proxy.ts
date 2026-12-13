// 생성: 2026-12-10 16:40 (KST)
// proxy.ts에서 요청마다 로그인 세션을 확인·갱신하고, 바뀐 쿠키를 요청과 응답 양쪽에 싣는다
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_COOKIE_OPTIONS, supabaseEnv } from './server.ts';

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  const { url, key } = supabaseEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, key, {
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        // 같은 요청 안의 서버 컴포넌트가 새 토큰을 읽도록 요청 쿠키도 고친다
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        // 토큰이 든 응답을 CDN이 다른 사람에게 주지 않게 하는 캐시 금지 머리말
        for (const [name, value] of Object.entries(headers)) {
          response.headers.set(name, value);
        }
      },
    },
  });

  // 응답을 만들기 전에 토큰을 검증하고, 만료가 가까우면 갱신한다
  await supabase.auth.getClaims();
  return response;
}
