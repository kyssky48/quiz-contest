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
  const { data, error } = await admin().from('qz_contests').select('id').eq('title', title);
  if (error) throw new Error(`시험 대회 조회 실패: ${error.message}`);
  await deleteContests((data ?? []).map((r) => r.id as string));
}

/** 준비 단계: 시험 출제자(setterA, setterB)가 만든 대회를 모두 지운다(secret 키) */
export async function deleteTestContests(): Promise<void> {
  const setters = [await userId('setterA'), await userId('setterB')];
  const { data, error } = await admin().from('qz_contests').select('id').in('setter_id', setters);
  if (error) throw new Error(`시험 대회 조회 실패: ${error.message}`);
  await deleteContests((data ?? []).map((r) => r.id as string));
}

async function deleteContests(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const a = admin();
  // 응답은 응시가 지워질 때 함께 지워진다(on delete cascade). 자료도 대회와 함께 지워진다
  for (const table of ['qz_attempts', 'qz_questions']) {
    const { error: e } = await a.from(table).delete().in('contest_id', ids);
    if (e) throw new Error(`${table} 지우기 실패: ${e.message}`);
  }
  const { error: e } = await a.from('qz_contests').delete().in('id', ids);
  if (e) throw new Error(`qz_contests 지우기 실패: ${e.message}`);
}

const minutes = (n: number) => n * 60_000;

/**
 * 출제자 owner가 publishable 키로 qz_create_contest를 불러 대회를 만든다.
 * 시작은 지금부터 startsInMin분 뒤, 길이는 lengthMin분
 */
export async function makeContest(
  owner: TestUser,
  startsInMin = 10,
  lengthMin = 60,
  title = '시험용 대회',
): Promise<string> {
  const startsAt = new Date(Date.now() + minutes(startsInMin));
  const endsAt = new Date(startsAt.getTime() + minutes(lengthMin));
  const c = await signedIn(owner);
  const { data, error } = await c.rpc('qz_create_contest', {
    p_title: title,
    p_starts_at: startsAt.toISOString(),
    p_ends_at: endsAt.toISOString(),
  });
  if (error) throw new Error(`준비: ${owner}의 대회 만들기 실패 ${error.message}`);
  return data as string;
}

/** 준비 단계: 대회를 지금 진행 중으로 옮긴다(시작 1분 전, 종료 59분 뒤). secret 키 */
export async function openNow(contestId: string): Promise<void> {
  const { error } = await admin()
    .from('qz_contests')
    .update({
      starts_at: new Date(Date.now() - minutes(1)).toISOString(),
      ends_at: new Date(Date.now() + minutes(59)).toISOString(),
    })
    .eq('id', contestId);
  if (error) throw new Error(`준비: 대회 시각 옮기기 실패 ${error.message}`);
}

/**
 * 출제자 owner가 publishable 키로 자료를 저장하고, 근거가 자료에 있는 문항 n개를 저장·승인한다.
 * 자료는 「시험 사실 i번은 i입니다.」 문장 n개. 돌려주는 값은 문항 id 목록
 */
export async function addApprovedQuestions(owner: TestUser, contestId: string, n: number): Promise<string[]> {
  const c = await signedIn(owner);
  const sentences = Array.from({ length: n }, (_, i) => `시험 사실 ${i + 1}번은 ${i + 1}입니다.`);
  const { error: e1 } = await c.rpc('qz_save_source', { p_contest_id: contestId, p_text: sentences.join('\n') });
  if (e1) throw new Error(`준비: 자료 저장 실패 ${e1.message}`);

  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const { data, error } = await c.rpc('qz_save_question', {
      p_contest_id: contestId,
      p_question_id: null,
      p_body: `시험 사실 ${i + 1}번의 값은?`,
      p_choices: [`${i + 1}`, `${i + 101}`, `${i + 201}`, `${i + 301}`],
      p_correct: 1,
      p_criterion: '',
      p_evidence: sentences[i],
      p_evidence_source: '시험 자료',
      p_origin: 'manual',
    });
    if (error) throw new Error(`준비: 문항 저장 실패 ${error.message}`);
    const { error: e2 } = await c.rpc('qz_approve_question', { p_id: data });
    if (e2) throw new Error(`준비: 문항 승인 실패 ${e2.message}`);
    ids.push(data as string);
  }
  return ids;
}

/** DB의 지금 시각(qz_contest_overview의 server_now). 시험 PC 시계와 DB 시계가 어긋나도 경계 시험이 흔들리지 않게 쓴다 */
export async function serverNow(contestId: string): Promise<Date> {
  const { data, error } = await anon().rpc('qz_contest_overview', { p_contest_id: contestId });
  if (error) throw new Error(`준비: 서버 시각 조회 실패 ${error.message}`);
  return new Date((data as { server_now: string }).server_now);
}

/** 준비 단계: 응시를 시작한 지 seconds초가 지난 것으로 만든다(secret 키로 started_at = 서버 시각 - seconds) */
export async function ageAttempt(attemptId: string, seconds: number): Promise<void> {
  const a = admin();
  const { data, error } = await a.from('qz_attempts').select('contest_id').eq('id', attemptId).single();
  if (error) throw new Error(`준비: 응시 조회 실패 ${error.message}`);
  const now = await serverNow(data.contest_id as string);
  const { error: e2 } = await a
    .from('qz_attempts')
    .update({ started_at: new Date(now.getTime() - seconds * 1000).toISOString() })
    .eq('id', attemptId);
  if (e2) throw new Error(`준비: started_at 옮기기 실패 ${e2.message}`);
}

/** DB 함수가 'QZ_<코드>: 설명'으로 거절했는지 확인한다 */
export async function expectQzError(
  p: PromiseLike<{ error: { code?: string; message: string } | null; data?: unknown }>,
  code: string,
): Promise<void> {
  const { error, data } = await p;
  assert.ok(error, `${code}로 거절돼야 하는데 성공함: ${JSON.stringify(data)}`);
  assert.ok(error.message.startsWith(`${code}:`), `거절 코드가 다름(기대 ${code}): ${error.code} ${error.message}`);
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
