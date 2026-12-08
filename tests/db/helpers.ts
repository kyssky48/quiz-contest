// 생성: 2026-12-08 22:16 (KST)
// DB 규칙 시험의 공통 도구. 검사하는 요청은 언제나 publishable 키(anon, signedIn)로 보낸다.
// admin()은 secret 키라 RLS를 거치지 않으므로 준비(계정 만들기, 시각 옮기기)에만 쓴다.
import assert from 'node:assert/strict';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type TestUser = 'setterA' | 'setterB' | 'playerA' | 'playerB' | 'playerC' | 'noRole';

export const TEST_USERS: TestUser[] = ['setterA', 'setterB', 'playerA', 'playerB', 'playerC', 'noRole'];

// noRole은 프로필이 없다(역할을 아직 고르지 않은 사용자)
export const TEST_PROFILES: Record<Exclude<TestUser, 'noRole'>, { display_name: string; role: 'setter' | 'player' }> = {
  setterA: { display_name: '시험출제자A', role: 'setter' },
  setterB: { display_name: '시험출제자B', role: 'setter' },
  playerA: { display_name: '시험응시자A', role: 'player' },
  playerB: { display_name: '시험응시자B', role: 'player' },
  playerC: { display_name: '시험응시자C', role: 'player' },
};

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} 값이 .env.test에 없음`);
  return value;
}

const clientOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

// Supabase Auth는 이메일을 소문자로 저장한다
export function emailOf(user: TestUser): string {
  return `qz-test-${user}@example.com`.toLowerCase();
}

export function testPassword(): string {
  return env('TEST_USER_PASSWORD');
}

/** publishable 키, 로그인 안 함(외부인) */
export function anon(): SupabaseClient {
  return createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'), clientOptions);
}

/** secret 키. 준비 단계에서만 쓴다. 이 클라이언트로 「막혔다」를 확인하지 않는다 */
export function admin(): SupabaseClient {
  return createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), clientOptions);
}

const sessions = new Map<TestUser, Promise<SupabaseClient>>();

/** publishable 키로 시험 계정에 로그인한 클라이언트 */
export function signedIn(user: TestUser): Promise<SupabaseClient> {
  let client = sessions.get(user);
  if (!client) {
    client = (async () => {
      const c = anon();
      const { error } = await c.auth.signInWithPassword({ email: emailOf(user), password: testPassword() });
      if (error) throw new Error(`${user} 로그인 실패: ${error.message}`);
      return c;
    })();
    sessions.set(user, client);
  }
  return client;
}

export async function userId(user: TestUser): Promise<string> {
  const c = await signedIn(user);
  const { data, error } = await c.auth.getUser();
  if (error || !data.user) throw new Error(`${user}의 id를 얻지 못함: ${error?.message}`);
  return data.user.id;
}

/** 준비 단계: 제목이 title인 시험용 대회와 딸린 행을 지운다(secret 키) */
export async function deleteContestsTitled(title: string): Promise<void> {
  const a = admin();
  const { data, error } = await a.from('qz_contests').select('id').eq('title', title);
  if (error) throw new Error(`시험 대회 조회 실패: ${error.message}`);
  const ids = (data ?? []).map((r) => r.id as string);
  if (ids.length === 0) return;
  // 응답은 응시가 지워질 때 함께 지워진다(on delete cascade). 자료도 대회와 함께 지워진다
  for (const table of ['qz_attempts', 'qz_questions']) {
    const { error: e } = await a.from(table).delete().in('contest_id', ids);
    if (e) throw new Error(`${table} 지우기 실패: ${e.message}`);
  }
  const { error: e } = await a.from('qz_contests').delete().in('id', ids);
  if (e) throw new Error(`qz_contests 지우기 실패: ${e.message}`);
}

/**
 * 요청이 막혔는지 확인한다.
 * - 오류가 있으면 막힌 것. code를 주면 오류 코드까지 맞아야 한다
 * - 오류가 없으면 돌려받은 행이 0개여야 한다(쓰기 시험은 .select()를 붙여 행을 돌려받는다)
 */
export async function expectBlocked(
  p: PromiseLike<{ error: unknown; data?: unknown }>,
  code?: string,
): Promise<void> {
  const { error, data } = await p;
  if (error) {
    if (code) {
      const actual = (error as { code?: string }).code;
      assert.equal(actual, code, `오류 코드가 다름: ${JSON.stringify(error)}`);
    }
    return;
  }
  assert.ok(code === undefined, `오류 ${code}를 기대했으나 성공함: ${JSON.stringify(data)}`);
  const rows = Array.isArray(data) ? data.length : data == null ? 0 : 1;
  assert.equal(rows, 0, `막히지 않음: ${JSON.stringify(data)}`);
}
