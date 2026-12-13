// 생성: 2026-12-10 16:40 (KST)
// 서버 컴포넌트·서버 액션·라우트 핸들러용 Supabase 클라이언트.
// publishable 키 + 로그인한 사용자의 쿠키 토큰으로 접속한다(secret 키는 쓰지 않음). 요청마다 새로 만든다
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export function supabaseEnv(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL과 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY가 필요함');
  }
  return { url, key };
}

// 로그인 토큰 쿠키는 서버만 읽는다(브라우저용 Supabase 클라이언트를 쓰지 않음). 그래서 브라우저 JS가 읽지 못하게 httpOnly로 둔다.
// @supabase/ssr의 기본값은 httpOnly: false(나머지 path, sameSite: lax, maxAge는 기본값 그대로)
export const AUTH_COOKIE_OPTIONS = { httpOnly: true } as const;

export async function createClient() {
  const { url, key } = supabaseEnv();
  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookieOptions: AUTH_COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // 서버 컴포넌트를 그리는 중에는 쿠키를 쓸 수 없다. 토큰 갱신은 proxy.ts가 요청마다 먼저 한다
        }
      },
    },
  });
}
