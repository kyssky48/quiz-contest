// 생성: 2026-12-10 16:40 (KST)
// 로그인, 로그아웃, 역할 선택 서버 액션. 실패는 { result: '막힘: …' }, 성공은 redirect
'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getViewer } from '../../lib/auth.ts';
import { toResultMessage } from '../../lib/errors.ts';
import { createClient } from '../../lib/supabase/server.ts';

export type ActionState = { result: string };

// R-AUTH-2: 채점용 이메일·비밀번호 로그인
export async function signInWithEmail(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  if (!email || !password) {
    return { result: '막힘: 이메일과 비밀번호를 넣어 주세요' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    return { result: toResultMessage(error) };
  }

  // 역할이 없으면 역할 선택 화면으로(R-ROLE-3)
  const { data: profile } = await supabase.from('qz_profiles').select('role').eq('user_id', data.user.id).maybeSingle();
  redirect(profile ? '/' : '/onboarding');
}

// R-AUTH-1: 깃허브 인증 화면으로 보내고, 인증 뒤 /auth/callback으로 돌아온다
export async function signInWithGithub(_prev: ActionState): Promise<ActionState> {
  // 서버 액션은 Next.js가 Origin과 Host가 같은지 확인한 요청만 받는다. 돌아올 주소는 Supabase의 Redirect URLs에도 있어야 한다
  const origin = (await headers()).get('origin');
  if (!origin) {
    return { result: '막힘: 깃허브 로그인을 시작하지 못했습니다' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'github',
    options: { redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data.url) {
    return { result: '막힘: 깃허브 로그인을 시작하지 못했습니다' };
  }
  redirect(data.url);
}

// 첫 화면 로그인 양식 하나에서 누른 단추(intent)에 따라 나눈다
export async function signIn(prev: ActionState, formData: FormData): Promise<ActionState> {
  return formData.get('intent') === 'github' ? signInWithGithub(prev) : signInWithEmail(prev, formData);
}

// R-AUTH-3: 이 브라우저의 세션만 끝낸다(scope local). 같은 계정의 다른 브라우저는 그대로
export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: 'local' });
  redirect('/');
}

// R-ROLE-2·3: 첫 로그인 뒤 역할과 표시 이름을 한 번 정한다. 규칙 검사는 qz_choose_role이 다시 한다
export async function chooseRole(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) {
    return { result: '막힘: 로그인이 필요함' };
  }
  if (viewer.role) {
    return { result: '막힘: 역할을 이미 정했음' };
  }

  const role = String(formData.get('role') ?? '');
  const displayName = String(formData.get('display_name') ?? '');
  if (role !== 'setter' && role !== 'player') {
    return { result: '막힘: 출제자나 응시자를 골라 주세요' };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_choose_role', { p_role: role, p_display_name: displayName });
  if (error) {
    return { result: toResultMessage(error) };
  }
  redirect('/');
}
