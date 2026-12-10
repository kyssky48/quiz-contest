// 생성: 2026-12-10 16:40 (KST)
// 깃허브 인증 뒤 돌아오는 곳. 인증 코드를 세션으로 바꾸고, next는 이 앱 안의 상대 경로만 따른다(A-26)
import { NextResponse, type NextRequest } from 'next/server';
import { safeNextPath } from '../../../lib/safe-next.ts';
import { createClient } from '../../../lib/supabase/server.ts';

export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get('code');
  const next = safeNextPath(searchParams.get('next'));

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user) {
      // 처음 로그인했으면 프로필이 없으므로 역할 선택 화면으로(DESIGN 4.5절)
      const { data: profile } = await supabase.from('qz_profiles').select('role').eq('user_id', data.user.id).maybeSingle();
      return NextResponse.redirect(new URL(profile ? next : '/onboarding', origin));
    }
  }
  return NextResponse.redirect(new URL('/?login=failed', origin));
}
