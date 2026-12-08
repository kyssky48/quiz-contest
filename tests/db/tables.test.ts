// 생성: 2026-12-08 22:16 (KST)
// Task 3: qz 테이블의 권한과 RLS. 모든 검사 요청은 publishable 키로 보낸다.
// 준비 데이터만 secret 키(admin)로 넣는다. PRD R-SEC(직접 쓰기 금지), R-DB, DESIGN 4.2절
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, anon, deleteContestsTitled, expectBlocked, signedIn, userId } from './helpers.ts';
import { ensureAccounts } from './setup-accounts.ts';

// 테이블마다 실제로 있는 열 하나(update 시험용)와, 모든 행에서 null이 아닌 열(필터용)
const TABLES = [
  { table: 'qz_profiles', column: 'display_name', value: '바꿈', key: 'user_id' },
  { table: 'qz_contests', column: 'title', value: '바꿈', key: 'id' },
  { table: 'qz_contest_sources', column: 'source_text', value: '바꿈', key: 'contest_id' },
  { table: 'qz_questions', column: 'body', value: '바꿈', key: 'id' },
  { table: 'qz_attempts', column: 'score', value: 99, key: 'id' },
  { table: 'qz_responses', column: 'choice', value: 1, key: 'attempt_id' },
] as const;

// 외부인이 읽으면 안 되는 테이블(대회 목록 qz_contests만 공개). 외부인에게는 select 권한 자체가 없다
const NOT_PUBLIC = TABLES.filter((t) => t.table !== 'qz_contests');

const FIXTURE_TITLE = '시험용 RLS 읽기';

// setterA의 대회 1개, 자료 1개, 문항 5개, playerA의 응시 1개와 응답 1개
const fixture = { contestId: '', attemptId: '', questionIds: [] as string[] };

before(async () => {
  const ids = await ensureAccounts();
  await deleteContestsTitled(FIXTURE_TITLE);
  const a = admin();

  const { data: contest, error: e1 } = await a
    .from('qz_contests')
    .insert({
      setter_id: ids.setterA,
      title: FIXTURE_TITLE,
      starts_at: new Date(Date.now() + 60 * 60_000).toISOString(),
      ends_at: new Date(Date.now() + 2 * 60 * 60_000).toISOString(),
    })
    .select('id')
    .single();
  if (e1) throw new Error(`준비: 대회 넣기 실패 ${e1.message}`);
  fixture.contestId = contest.id;

  const { error: e2 } = await a.from('qz_contest_sources').insert({ contest_id: contest.id, source_text: '시험 자료' });
  if (e2) throw new Error(`준비: 자료 넣기 실패 ${e2.message}`);

  const { data: questions, error: e3 } = await a
    .from('qz_questions')
    .insert(
      [1, 2, 3, 4, 5].map((n) => ({
        contest_id: contest.id,
        body: `시험 문항 ${n}`,
        choices: ['가', '나', '다', '라'],
        correct_choice: 1,
      })),
    )
    .select('id');
  if (e3) throw new Error(`준비: 문항 넣기 실패 ${e3.message}`);
  fixture.questionIds = questions.map((q) => q.id);

  const { data: attempt, error: e4 } = await a
    .from('qz_attempts')
    .insert({
      contest_id: contest.id,
      player_id: ids.playerA,
      question_order: fixture.questionIds,
      choice_orders: Object.fromEntries(fixture.questionIds.map((id) => [id, [1, 2, 3, 4]])),
    })
    .select('id')
    .single();
  if (e4) throw new Error(`준비: 응시 넣기 실패 ${e4.message}`);
  fixture.attemptId = attempt.id;

  const { error: e5 } = await a
    .from('qz_responses')
    .insert({ attempt_id: attempt.id, question_id: fixture.questionIds[0], choice: 2 });
  if (e5) throw new Error(`준비: 응답 넣기 실패 ${e5.message}`);
});

after(async () => {
  await deleteContestsTitled(FIXTURE_TITLE);
});

describe('외부인(로그인 안 함)', () => {
  test('대회 목록(qz_contests)을 읽는다', async () => {
    const { data, error } = await anon().from('qz_contests').select('id').eq('id', fixture.contestId);
    assert.equal(error, null, JSON.stringify(error));
    assert.equal(data?.length, 1);
  });

  for (const { table, key } of NOT_PUBLIC) {
    test(`${table}을 읽으면 권한 없음(42501)`, async () => {
      await expectBlocked(anon().from(table).select(key), '42501');
    });
  }
});

describe('로그인한 사용자도 테이블에 직접 쓰지 못한다(42501)', () => {
  for (const { table, column, value, key } of TABLES) {
    test(`${table} insert`, async () => {
      const c = await signedIn('setterA');
      await expectBlocked(c.from(table).insert({}).select(), '42501');
    });

    test(`${table} update`, async () => {
      const c = await signedIn('setterA');
      await expectBlocked(c.from(table).update({ [column]: value }).not(key, 'is', null).select(), '42501');
    });

    test(`${table} delete`, async () => {
      const c = await signedIn('setterA');
      await expectBlocked(c.from(table).delete().not(key, 'is', null).select(), '42501');
    });
  }
});

describe('프로필 읽기', () => {
  test('응시자는 자기 프로필 1행만 읽는다', async () => {
    const c = await signedIn('playerA');
    const { data, error } = await c.from('qz_profiles').select('user_id, display_name, role');
    assert.equal(error, null, JSON.stringify(error));
    assert.deepEqual(data, [{ user_id: await userId('playerA'), display_name: '시험응시자A', role: 'player' }]);
  });

  test('프로필이 없는 사용자(noRole)는 0행', async () => {
    const c = await signedIn('noRole');
    const { data, error } = await c.from('qz_profiles').select('user_id');
    assert.equal(error, null, JSON.stringify(error));
    assert.deepEqual(data, []);
  });
});

// 대회 하나에 딸린 행을 테이블마다 센다
async function countRows(user: 'setterA' | 'setterB' | 'playerA' | 'playerB') {
  const c = await signedIn(user);
  const count = async (table: string, column: string, value: string) => {
    const { data, error } = await c.from(table).select(column).eq(column, value);
    assert.equal(error, null, `${user} ${table}: ${JSON.stringify(error)}`);
    return data.length;
  };
  return {
    sources: await count('qz_contest_sources', 'contest_id', fixture.contestId),
    questions: await count('qz_questions', 'contest_id', fixture.contestId),
    attempts: await count('qz_attempts', 'contest_id', fixture.contestId),
    responses: await count('qz_responses', 'attempt_id', fixture.attemptId),
  };
}

describe('남의 행 읽기(RLS select 정책)', () => {
  test('그 대회의 출제자(setterA)는 자료·문항·응시·응답을 모두 읽는다', async () => {
    assert.deepEqual(await countRows('setterA'), { sources: 1, questions: 5, attempts: 1, responses: 1 });
  });

  test('다른 출제자(setterB)는 아무것도 읽지 못한다', async () => {
    assert.deepEqual(await countRows('setterB'), { sources: 0, questions: 0, attempts: 0, responses: 0 });
  });

  test('응시자(playerA)는 자기 응시·응답만 읽고, 정답이 든 문항과 자료는 읽지 못한다', async () => {
    assert.deepEqual(await countRows('playerA'), { sources: 0, questions: 0, attempts: 1, responses: 1 });
  });

  test('다른 응시자(playerB)는 남의 응시·응답을 읽지 못한다', async () => {
    assert.deepEqual(await countRows('playerB'), { sources: 0, questions: 0, attempts: 0, responses: 0 });
  });
});
