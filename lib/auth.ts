// 생성: 2026-12-10 16:40 (KST)
// 서버에서 「지금 누구인가」를 정한다. 쿠키의 세션을 그대로 믿지 않고 getClaims()로 토큰의 서명과 만료를 검증한다
// (DESIGN 5.4절, @supabase/ssr 0.12의 권장 방식)
import { cache } from 'react';
import { createClient } from './supabase/server.ts';
import type { Role } from './types.ts';

export type Viewer = {
  userId: string;
  role: Role | null;
  displayName: string | null;
  // 역할 선택 화면의 표시 이름 기본값(깃허브 이름). 이메일은 쓰지 않음(DESIGN 4.5절, R-LB-2)
  suggestedName: string | null;
};

function suggestName(meta: unknown): string | null {
  if (!meta || typeof meta !== 'object') return null;
  const m = meta as Record<string, unknown>;
  for (const key of ['user_name', 'preferred_username', 'full_name', 'name']) {
    const v = m[key];
    if (typeof v === 'string' && v.trim() !== '' && !v.includes('@')) {
      return v.trim().slice(0, 30);
    }
  }
  return null;
}

// 한 요청 안에서는 한 번만 확인한다
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  // 익명 사용자는 쓰기 함수가 모두 거절하므로(qz_private.require_user) 로그인하지 않은 것으로 본다
  if (error || !claims?.sub || claims.is_anonymous) {
    return null;
  }

  const { data: profile, error: profileError } = await supabase
    .from('qz_profiles')
    .select('display_name, role')
    .eq('user_id', claims.sub)
    .maybeSingle();
  if (profileError) {
    throw new Error('프로필을 읽지 못함');
  }

  return {
    userId: claims.sub,
    role: (profile?.role as Role | undefined) ?? null,
    displayName: profile?.display_name ?? null,
    suggestedName: suggestName(claims.user_metadata),
  };
});
