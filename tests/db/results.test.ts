// 생성: 2026-12-10 00:42 (KST)
// Task 7: 내 답안, 순위표, 응시 목록 함수. 검사 요청은 publishable 키(anon, signedIn)로 보낸다.
// secret 키(admin)는 준비(시각 옮기기)에만 쓴다. DESIGN 4.3절, PRD R-MY, R-LB, R-LEAVE-4, A-01~05·28·30
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addApprovedQuestions,
  admin,
  ageAttempt,
  anon,
  deleteTestContests,
  expectBlocked,
  expectQzError,
  makeContest,
  openNow,
  serverNow,
  signedIn,
  type TestUser,
} from './helpers.ts';
import { ensureAccounts } from './setup-accounts.ts';

type ChoiceRef = { no: number; text: string };
type ResultRow = { question_id: string; body: string; my_choice: ChoiceRef | null; correct_choice?: ChoiceRef };
type MyResult = { status: string; score: number | null; revealed: boolean; rows: ResultRow[] };
type LeaderRow = { rank: number; display_name: string; score: number; elapsed: number };

const RANDOM_ID = '00000000-0000-4000-8000-000000000000';

async function rpc(user: TestUser, fn: string, args: Record<string, unknown>) {
  return (await signedIn(user)).rpc(fn, args);
}

/** setterA가 승인 문항 n개인 대회를 만들고 지금 진행 중으로 옮긴다. 정답은 언제나 1번, i번 문항(1부터) 1번 선택지 글은 String(i) */
async function openContest(n = 5): Promise<{ contestId: string; questionIds: string[] }> {
  const contestId = await makeContest('setterA');
  const questionIds = await addApprovedQuestions('setterA', contestId, n);
  await openNow(contestId);
  return { contestId, questionIds };
}

/** 준비: 대회 시각을 서버 시각 기준으로 옮긴다(secret 키) */
async function moveContest(contestId: string, startsAgoMin: number, endsAgoMin: number): Promise<void> {
  const now = (await serverNow(contestId)).getTime();
  const { error } = await admin()
    .from('qz_contests')
    .update({
      starts_at: new Date(now - startsAgoMin * 60_000).toISOString(),
      ends_at: new Date(now - endsAgoMin * 60_000).toISOString(),
    })
    .eq('id', contestId);
  if (error) throw new Error(`준비: 대회 시각 옮기기 실패 ${error.message}`);
}

/** 정답 공개 시각(종료 + 5분)이 지난 대회로 만든다 */
async function reveal(contestId: string): Promise<void> {
  await moveContest(contestId, 30, 6);
}

async function start(user: TestUser, contestId: string): Promise<string> {
  const { data, error } = await rpc(user, 'qz_start_attempt', { p_contest_id: contestId });
  if (error) throw new Error(`준비: 응시 시작 실패 ${error.message}`);
  return data as string;
}

/** 앞의 nCorrect 문항은 정답(1), 나머지는 오답(2)으로 제출한다 */
async function submit(user: TestUser, attemptId: string, questionIds: string[], nCorrect: number): Promise<void> {
  const answers = Object.fromEntries(questionIds.map((id, i) => [id, i < nCorrect ? 1 : 2]));
  const { error } = await rpc(user, 'qz_submit_attempt', { p_attempt_id: attemptId, p_answers: answers });
  if (error) throw new Error(`준비: 제출 실패 ${error.message}`);
}

/** 준비: 걸린 시간을 seconds초로 만든다(secret 키로 started_at = submitted_at - seconds) */
async function setElapsed(attemptId: string, seconds: number): Promise<void> {
  const a = admin();
  const { data, error } = await a.from('qz_attempts').select('submitted_at').eq('id', attemptId).single();
  if (error) throw new Error(`준비: 응시 조회 실패 ${error.message}`);
  const submitted = new Date(data.submitted_at as string).getTime();
  const { error: e2 } = await a
    .from('qz_attempts')
    .update({ started_at: new Date(submitted - seconds * 1000).toISOString() })
    .eq('id', attemptId);
  if (e2) throw new Error(`준비: started_at 옮기기 실패 ${e2.message}`);
}

async function leaderboard(contestId: string): Promise<LeaderRow[]> {
  const { data, error } = await anon().rpc('qz_leaderboard', { p_contest_id: contestId });
  assert.equal(error, null, error?.message);
  return data as LeaderRow[];
}

async function myResult(user: TestUser, contestId: string): Promise<MyResult | null> {
  const { data, error } = await rpc(user, 'qz_my_result', { p_contest_id: contestId });
  assert.equal(error, null, error?.message);
  return data as MyResult | null;
}

before(async () => {
  await ensureAccounts();
  await deleteTestContests();
});

after(async () => {
  await deleteTestContests();
});

describe('순위표(qz_leaderboard, R-LB-1~6, A-05·28)', () => {
  test('(3점, 100초), (3점, 100초), (2점, 50초)는 순위 1, 1, 3(R-LB-4)', async () => {
    const { contestId, questionIds } = await openContest();
    const ids: Record<string, string> = {};
    for (const [user, correct] of [['playerA', 3], ['playerB', 3], ['playerC', 2]] as const) {
      ids[user] = await start(user, contestId);
      await submit(user, ids[user], questionIds, correct);
    }
    await setElapsed(ids.playerA, 100);
    await setElapsed(ids.playerB, 100);
    await setElapsed(ids.playerC, 50);

    const rows = await leaderboard(contestId);
    assert.deepEqual(
      rows.map((r) => [r.rank, r.display_name, r.score, r.elapsed]),
      [
        [1, '시험응시자A', 3, 100],
        [1, '시험응시자B', 3, 100],
        [3, '시험응시자C', 2, 50],
      ],
    );
  });

  test('걸린 시간은 초 아래를 버린다: (3점, 100.9초)와 (3점, 100.2초)는 둘 다 100초, 같은 순위(R-SUB-8)', async () => {
    const { contestId, questionIds } = await openContest();
    const a = await start('playerA', contestId);
    const b = await start('playerB', contestId);
    await submit('playerA', a, questionIds, 3);
    await submit('playerB', b, questionIds, 3);
    await setElapsed(a, 100.9);
    await setElapsed(b, 100.2);
    const rows = await leaderboard(contestId);
    assert.deepEqual(rows.map((r) => [r.rank, r.elapsed]), [[1, 100], [1, 100]]);
  });

  test('점수가 같으면 걸린 시간이 짧은 쪽이 앞(R-LB-3)', async () => {
    const { contestId, questionIds } = await openContest();
    const a = await start('playerA', contestId);
    const b = await start('playerB', contestId);
    await submit('playerA', a, questionIds, 4);
    await submit('playerB', b, questionIds, 4);
    await setElapsed(a, 120);
    await setElapsed(b, 80);
    const rows = await leaderboard(contestId);
    assert.deepEqual(rows.map((r) => [r.rank, r.display_name]), [[1, '시험응시자B'], [2, '시험응시자A']]);
  });

  test('지각과 미제출은 순위표에 없고, 다른 대회의 응시도 섞이지 않는다(A-28, R-LB-1)', async () => {
    const { contestId, questionIds } = await openContest();
    const a = await start('playerA', contestId);
    await submit('playerA', a, questionIds, 5);
    const b = await start('playerB', contestId);
    await ageAttempt(b, 301);
    await submit('playerB', b, questionIds, 5);
    await start('playerC', contestId); // 미제출

    const rows = await leaderboard(contestId);
    assert.deepEqual(rows.map((r) => r.display_name), ['시험응시자A']);
  });

  test('행의 키는 rank, display_name, score, elapsed뿐이고 값은 숫자·이름이다(A-05, R-LB-2·5)', async () => {
    const { contestId, questionIds } = await openContest();
    const a = await start('playerA', contestId);
    await submit('playerA', a, questionIds, 2);
    const rows = await leaderboard(contestId);
    assert.equal(rows.length, 1);
    assert.deepEqual(Object.keys(rows[0]).sort(), ['display_name', 'elapsed', 'rank', 'score']);
    assert.equal(typeof rows[0].rank, 'number');
    assert.equal(typeof rows[0].score, 'number');
    assert.equal(typeof rows[0].elapsed, 'number');
    assert.doesNotMatch(JSON.stringify(rows), /@/);
  });

  test('외부인도 볼 수 있다(R-LB-6). 응시가 없으면 빈 목록, 없는 대회는 QZ_NOT_FOUND', async () => {
    const contestId = await makeContest('setterA');
    assert.deepEqual(await leaderboard(contestId), []);
    await expectQzError(anon().rpc('qz_leaderboard', { p_contest_id: RANDOM_ID }), 'QZ_NOT_FOUND');
  });
});

describe('내 답안(qz_my_result, R-MY-1~5, A-01·02·04)', () => {
  let contestId = '';
  let questionIds: string[] = [];
  let attemptA = '';
  let viewOrder: string[] = [];
  before(async () => {
    ({ contestId, questionIds } = await openContest());
    attemptA = await start('playerA', contestId);
    const { data, error } = await rpc('playerA', 'qz_attempt_view', { p_attempt_id: attemptA });
    if (error) throw new Error(`준비: 응시 화면 실패 ${error.message}`);
    viewOrder = (data as { questions: { question_id: string }[] }).questions.map((q) => q.question_id);
    await submit('playerA', attemptA, questionIds, 3);
    // playerB는 지각 제출, playerC는 미제출
    const b = await start('playerB', contestId);
    await ageAttempt(b, 301);
    await submit('playerB', b, questionIds, 5);
    await start('playerC', contestId);
  });

  test('공개 시각 전: 점수는 보이고, 어느 행에도 correct_choice 키가 없다(A-02, R-MY-2·3)', async () => {
    const r = (await myResult('playerA', contestId))!;
    assert.equal(r.status, 'submitted');
    assert.equal(r.score, 3);
    assert.equal(r.revealed, false);
    assert.deepEqual(Object.keys(r).sort(), ['revealed', 'rows', 'score', 'status']);
    assert.equal(r.rows.length, 5);
    for (const row of r.rows) {
      assert.deepEqual(Object.keys(row).sort(), ['body', 'my_choice', 'question_id']);
    }
    assert.doesNotMatch(JSON.stringify(r), /correct/i);
  });

  test('행은 응시 화면에서 본 순서이고, my_choice는 내가 고른 섞기 전 번호와 그 글이다(R-MY-4)', async () => {
    const r = (await myResult('playerA', contestId))!;
    assert.deepEqual(r.rows.map((row) => row.question_id), viewOrder);
    for (const row of r.rows) {
      const i = questionIds.indexOf(row.question_id); // 0부터
      const no = i < 3 ? 1 : 2;
      assert.deepEqual(row.my_choice, { no, text: String(i + 1 + (no - 1) * 100) });
      assert.equal(row.body, `시험 사실 ${i + 1}번의 값은?`);
    }
  });

  test('미제출 응시는 공개 전에도 문항 행과 정답이 없다(R-MY-3)', async () => {
    const r = (await myResult('playerC', contestId))!;
    assert.deepEqual(r, { status: 'in_progress', score: null, revealed: false, rows: [] });
  });

  test('종료 시각이 지났어도 공개 시각(종료 + 5분) 전이면 정답이 없다(A-01·02, R-MY-1)', async () => {
    await moveContest(contestId, 30, 4); // 종료 4분 뒤, 공개 1분 전
    const r = (await myResult('playerA', contestId))!;
    assert.equal(r.revealed, false);
    assert.doesNotMatch(JSON.stringify(r), /correct/i);
  });

  test('공개 시각 뒤: revealed = true이고 행마다 정답 선택지가 있다(R-MY-4)', async () => {
    await reveal(contestId);
    const r = (await myResult('playerA', contestId))!;
    assert.equal(r.revealed, true);
    assert.equal(r.score, 3);
    for (const row of r.rows) {
      const i = questionIds.indexOf(row.question_id);
      assert.deepEqual(row.correct_choice, { no: 1, text: String(i + 1) });
    }
  });

  test('지각 응시도 공개 뒤 자기 답안과 정답을 보고, 점수는 0이다', async () => {
    const r = (await myResult('playerB', contestId))!;
    assert.equal(r.status, 'late');
    assert.equal(r.score, 0);
    assert.equal(r.revealed, true);
    assert.equal(r.rows.length, 5);
    assert.ok(r.rows.every((row) => row.correct_choice?.no === 1 && row.my_choice?.no === 1));
  });

  test('미제출 응시는 공개 뒤에도 문항 행과 정답이 없다(Task 7 결정)', async () => {
    const r = (await myResult('playerC', contestId))!;
    assert.deepEqual(r, { status: 'in_progress', score: null, revealed: true, rows: [] });
    assert.doesNotMatch(JSON.stringify(r), /correct/i);
  });

  test('응시하지 않은 사람(출제자 포함)은 null, 없는 대회는 QZ_NOT_FOUND, 외부인은 부를 수 없다(A-01)', async () => {
    const other = await openContest();
    assert.equal(await myResult('playerA', other.contestId), null);
    assert.equal(await myResult('setterA', contestId), null);
    await expectQzError(rpc('playerA', 'qz_my_result', { p_contest_id: RANDOM_ID }), 'QZ_NOT_FOUND');
    await expectBlocked(anon().rpc('qz_my_result', { p_contest_id: contestId }), '42501');
  });

  test('공개 뒤에도 남의 답안·응시 행은 테이블로 읽을 수 없다(A-04·30, R-MY-5·7)', async () => {
    const b = await signedIn('playerB');
    await expectBlocked(b.from('qz_responses').select('*').eq('attempt_id', attemptA));
    const { data, error } = await (await signedIn('playerA')).from('qz_attempts').select('player_id, is_late, score').eq('contest_id', contestId);
    assert.equal(error, null, error?.message);
    // playerA는 자기 행 1개만: playerB의 지각, playerC의 미제출은 보이지 않는다
    assert.equal(data!.length, 1);
    assert.equal(data![0].is_late, false);
    await expectBlocked(anon().from('qz_attempts').select('*').eq('contest_id', contestId));
  });
});

describe('정답 공개 뒤의 제출(R-MY-1, R-SUB-4, A-28)', () => {
  test('공개 뒤 미제출 응시가 답을 저장하고 내면 지각 0점이고, 내 답안에는 답과 정답이 보이며 순위표에는 없다', async () => {
    const { contestId, questionIds } = await openContest();
    const c = await start('playerC', contestId);
    // 실제 흐름처럼 종료 전(20분 전)에 시작했고, 지금은 공개 시각 뒤
    await ageAttempt(c, 20 * 60);
    await reveal(contestId);

    const { error: e1 } = await rpc('playerC', 'qz_save_response', { p_attempt_id: c, p_question_id: questionIds[0], p_choice: 1 });
    assert.equal(e1, null, e1?.message);
    const { data, error } = await rpc('playerC', 'qz_submit_attempt', { p_attempt_id: c, p_answers: {} });
    assert.equal(error, null, error?.message);
    assert.deepEqual(data, { status: 'late', score: 0 });

    const r = (await myResult('playerC', contestId))!;
    assert.equal(r.status, 'late');
    assert.equal(r.rows.length, 5);
    assert.ok(r.rows.every((row) => row.correct_choice?.no === 1));
    assert.deepEqual(await leaderboard(contestId), []);
  });

  test('정답 공개 시각 뒤의 제출은 시작한 지 5분이 안 됐어도 지각이다(공개 뒤에 정상 제출이 생기지 않게)', async () => {
    const { contestId, questionIds } = await openContest();
    const a = await start('playerA', contestId);
    // 응시 시작 시각은 그대로 두고 대회 시각만 공개 뒤로 옮긴다(Task 7 재현에서 「제출, 1점」으로 순위표에 오른 상태)
    await reveal(contestId);
    const answers = Object.fromEntries(questionIds.map((id) => [id, 1]));
    const { data, error } = await rpc('playerA', 'qz_submit_attempt', { p_attempt_id: a, p_answers: answers });
    assert.equal(error, null, error?.message);
    assert.deepEqual(data, { status: 'late', score: 0 });
    assert.deepEqual(await leaderboard(contestId), []);
  });
});

describe('응시 목록(qz_contest_attempts, R-LEAVE-4, A-03)', () => {
  let contestId = '';
  before(async () => {
    let questionIds: string[];
    ({ contestId, questionIds } = await openContest());
    const a = await start('playerA', contestId);
    for (let i = 0; i < 2; i++) {
      const { error } = await rpc('playerA', 'qz_record_leave', { p_attempt_id: a });
      if (error) throw new Error(`준비: 이탈 기록 실패 ${error.message}`);
    }
    await submit('playerA', a, questionIds, 4);
    await start('playerB', contestId);
  });

  test('그 대회의 출제자는 응시마다 이름, 시각, 지각, 점수, 이탈 횟수를 본다(R-LEAVE-4)', async () => {
    const { data, error } = await rpc('setterA', 'qz_contest_attempts', { p_contest_id: contestId });
    assert.equal(error, null, error?.message);
    const rows = data as Record<string, unknown>[];
    assert.equal(rows.length, 2);
    assert.deepEqual(
      Object.keys(rows[0]).sort(),
      ['attempt_id', 'display_name', 'is_late', 'leave_count', 'score', 'started_at', 'submitted_at'],
    );
    const a = rows.find((r) => r.display_name === '시험응시자A')!;
    const b = rows.find((r) => r.display_name === '시험응시자B')!;
    assert.equal(a.leave_count, 2);
    assert.equal(a.score, 4);
    assert.equal(a.is_late, false);
    assert.ok(a.submitted_at);
    assert.equal(b.leave_count, 0);
    assert.equal(b.score, null);
    assert.equal(b.submitted_at, null);
  });

  test('응시 목록과 대회 개요 어디에도 이메일(@)이 없다(A-05)', async () => {
    const { data: list } = await rpc('setterA', 'qz_contest_attempts', { p_contest_id: contestId });
    assert.doesNotMatch(JSON.stringify(list), /@/);
    for (const user of ['setterA', 'playerA'] as const) {
      const { data, error } = await rpc(user, 'qz_contest_overview', { p_contest_id: contestId });
      assert.equal(error, null, error?.message);
      assert.doesNotMatch(JSON.stringify(data), /@/);
    }
    const { data: pub } = await anon().rpc('qz_contest_overview', { p_contest_id: contestId });
    assert.doesNotMatch(JSON.stringify(pub), /@/);
  });

  test('다른 출제자와 응시자는 QZ_NOT_OWNER, 외부인은 42501, 없는 대회는 QZ_NOT_FOUND(A-03)', async () => {
    for (const user of ['setterB', 'playerA'] as const) {
      await expectQzError(rpc(user, 'qz_contest_attempts', { p_contest_id: contestId }), 'QZ_NOT_OWNER');
    }
    await expectBlocked(anon().rpc('qz_contest_attempts', { p_contest_id: contestId }), '42501');
    await expectQzError(rpc('setterA', 'qz_contest_attempts', { p_contest_id: RANDOM_ID }), 'QZ_NOT_FOUND');
  });
});
