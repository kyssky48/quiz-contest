// 생성: 2026-12-09 21:40 (KST)
// Task 6: 응시, 응답, 제출, 화면 이탈 함수. 검사 요청은 publishable 키(anon, signedIn)로 보낸다.
// secret 키(admin)는 준비(시각 옮기기, 행 수 세기)에만 쓴다. DESIGN 4.3절, PRD R-ATT, R-SUB, R-LEAVE-1,
// A-02·04·08~15·22·23·29·31, 공고 보충 1번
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

type Choice = { no: number; text: string };
type ViewQuestion = { question_id: string; body: string; choices: Choice[]; my_choice: number | null };
type AttemptView = {
  attempt_id: string;
  contest_id: string;
  started_at: string;
  deadline_at: string;
  server_now: string;
  submitted: boolean;
  leave_count: number;
  questions: ViewQuestion[];
};

const RANDOM_ID = '00000000-0000-4000-8000-000000000000';

async function rpc(user: TestUser, fn: string, args: Record<string, unknown>) {
  return (await signedIn(user)).rpc(fn, args);
}

/** setterA가 승인 문항 n개인 대회를 만들고 지금 진행 중으로 옮긴다. addApprovedQuestions의 정답은 언제나 1번 */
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

async function start(user: TestUser, contestId: string): Promise<string> {
  const { data, error } = await rpc(user, 'qz_start_attempt', { p_contest_id: contestId });
  if (error) throw new Error(`준비: 응시 시작 실패 ${error.message}`);
  return data as string;
}

async function view(user: TestUser, attemptId: string): Promise<AttemptView> {
  const { data, error } = await rpc(user, 'qz_attempt_view', { p_attempt_id: attemptId });
  assert.equal(error, null, error?.message);
  return data as AttemptView;
}

/** 준비 단계에서 응시 행을 읽는다(secret 키) */
async function attemptRow(attemptId: string) {
  const { data, error } = await admin().from('qz_attempts').select('*').eq('id', attemptId).single();
  if (error) throw new Error(`준비: 응시 행 조회 실패 ${error.message}`);
  return data as {
    started_at: string;
    submitted_at: string | null;
    score: number | null;
    is_late: boolean;
    leave_count: number;
    question_order: string[];
    choice_orders: Record<string, number[]>;
  };
}

async function responseCount(attemptId: string): Promise<number> {
  const { count, error } = await admin()
    .from('qz_responses')
    .select('*', { count: 'exact', head: true })
    .eq('attempt_id', attemptId);
  if (error) throw new Error(`준비: 응답 수 조회 실패 ${error.message}`);
  return count ?? 0;
}

/** 모든 문항에 정답(1번)을 고른 답안 */
function allCorrect(questionIds: string[]): Record<string, number> {
  return Object.fromEntries(questionIds.map((id) => [id, 1]));
}

before(async () => {
  await ensureAccounts();
  await deleteTestContests();
});

after(async () => {
  await deleteTestContests();
});

describe('응시 시작(R-ATT-2·3, A-12~15)', () => {
  test('시작 전 대회는 QZ_NOT_OPEN(A-13)', async () => {
    const contestId = await makeContest('setterA');
    await addApprovedQuestions('setterA', contestId, 5);
    await expectQzError(rpc('playerA', 'qz_start_attempt', { p_contest_id: contestId }), 'QZ_NOT_OPEN');
  });

  test('종료 시각이 지난 대회는 QZ_NOT_OPEN(A-13)', async () => {
    const { contestId } = await openContest();
    await moveContest(contestId, 30, 1);
    await expectQzError(rpc('playerA', 'qz_start_attempt', { p_contest_id: contestId }), 'QZ_NOT_OPEN');
  });

  test('승인 문항 4개(승인 취소한 문항은 세지 않음)는 QZ_QUESTION_COUNT(A-14)', async () => {
    const contestId = await makeContest('setterA');
    const ids = await addApprovedQuestions('setterA', contestId, 5);
    const { error } = await rpc('setterA', 'qz_unapprove_question', { p_id: ids[0] });
    assert.equal(error, null, error?.message);
    await openNow(contestId);
    await expectQzError(rpc('playerA', 'qz_start_attempt', { p_contest_id: contestId }), 'QZ_QUESTION_COUNT');
  });

  test('승인 문항 21개는 QZ_QUESTION_COUNT, 하나를 승인 취소해 20개가 되면 시작된다(A-14)', async () => {
    const contestId = await makeContest('setterA');
    const ids = await addApprovedQuestions('setterA', contestId, 21);
    const { error } = await rpc('setterA', 'qz_unapprove_question', { p_id: ids[20] });
    assert.equal(error, null, error?.message);
    // 승인 취소는 시작 전에만 되므로, 21개 시험은 별도 대회로 한다
    const over = await makeContest('setterA');
    await addApprovedQuestions('setterA', over, 21);
    await openNow(over);
    await expectQzError(rpc('playerA', 'qz_start_attempt', { p_contest_id: over }), 'QZ_QUESTION_COUNT');

    await openNow(contestId);
    const attemptId = await start('playerA', contestId);
    assert.equal((await attemptRow(attemptId)).question_order.length, 20);
  });

  test('출제자(자기 대회·남의 대회)와 역할 없는 사용자는 QZ_ROLE(A-15)', async () => {
    const { contestId } = await openContest();
    for (const user of ['setterA', 'setterB', 'noRole'] as const) {
      await expectQzError(rpc(user, 'qz_start_attempt', { p_contest_id: contestId }), 'QZ_ROLE');
    }
  });

  test('없는 대회는 QZ_NOT_FOUND', async () => {
    await expectQzError(rpc('playerA', 'qz_start_attempt', { p_contest_id: RANDOM_ID }), 'QZ_NOT_FOUND');
  });

  test('같은 응시자가 동시에 두 번 시작하면 하나만 성공하고 응시 행은 1개(A-12)', async () => {
    const { contestId } = await openContest();
    const c = await signedIn('playerA');
    const results = await Promise.all([
      c.rpc('qz_start_attempt', { p_contest_id: contestId }),
      c.rpc('qz_start_attempt', { p_contest_id: contestId }),
    ]);
    const ok = results.filter((r) => r.error === null);
    const failed = results.filter((r) => r.error !== null);
    assert.equal(ok.length, 1, JSON.stringify(results));
    assert.ok(failed[0].error!.message.startsWith('QZ_ALREADY:'), failed[0].error!.message);

    const { count } = await admin()
      .from('qz_attempts')
      .select('*', { count: 'exact', head: true })
      .eq('contest_id', contestId);
    assert.equal(count, 1);

    // 제출하지 않았어도 다시 시작할 수 없다(R-ATT-3)
    await expectQzError(rpc('playerA', 'qz_start_attempt', { p_contest_id: contestId }), 'QZ_ALREADY');
  });

  test('응시 행: 승인 문항을 모두 담은 순서, 문항마다 [1,2,3,4]를 섞은 선택지 순서, 서버가 정한 시작 시각', async () => {
    const { contestId, questionIds } = await openContest();
    const before = await serverNow(contestId);
    const attemptId = await start('playerA', contestId);
    const row = await attemptRow(attemptId);

    assert.deepEqual([...row.question_order].sort(), [...questionIds].sort());
    assert.deepEqual(Object.keys(row.choice_orders).sort(), [...questionIds].sort());
    for (const order of Object.values(row.choice_orders)) {
      assert.deepEqual([...order].sort(), [1, 2, 3, 4]);
    }
    const startedMs = new Date(row.started_at).getTime();
    assert.ok(Math.abs(startedMs - before.getTime()) < 10_000, `started_at ${row.started_at}, 서버 시각 ${before.toISOString()}`);
    assert.equal(row.submitted_at, null);
    assert.equal(row.score, null);
  });
});

describe('응시 화면(qz_attempt_view, R-ATT-4·5·7·8, A-02·04·31)', () => {
  let contestId = '';
  let questionIds: string[] = [];
  let attemptId = '';
  before(async () => {
    ({ contestId, questionIds } = await openContest());
    attemptId = await start('playerA', contestId);
  });

  test('정해진 키만 돌려주고, 응답 어디에도 정답(correct) 글자가 없다(A-02)', async () => {
    const v = await view('playerA', attemptId);
    assert.deepEqual(
      Object.keys(v).sort(),
      ['attempt_id', 'contest_id', 'deadline_at', 'leave_count', 'questions', 'server_now', 'started_at', 'submitted'],
    );
    for (const q of v.questions) {
      assert.deepEqual(Object.keys(q).sort(), ['body', 'choices', 'my_choice', 'question_id']);
      for (const ch of q.choices) assert.deepEqual(Object.keys(ch).sort(), ['no', 'text']);
    }
    assert.doesNotMatch(JSON.stringify(v), /correct/i);
    assert.equal(v.attempt_id, attemptId);
    assert.equal(v.contest_id, contestId);
    assert.equal(v.submitted, false);
    assert.equal(v.leave_count, 0);
    assert.equal(new Date(v.deadline_at).getTime() - new Date(v.started_at).getTime(), 300_000);
  });

  test('문항은 저장한 순서대로, 선택지는 섞은 순서대로 섞기 전 번호(no)와 함께 나오고, 다시 불러도 같다(R-ATT-5)', async () => {
    const row = await attemptRow(attemptId);
    const v1 = await view('playerA', attemptId);
    const v2 = await view('playerA', attemptId);
    assert.deepEqual(v1.questions, v2.questions);
    assert.deepEqual(v1.questions.map((q) => q.question_id), row.question_order);
    for (const q of v1.questions) {
      assert.deepEqual(q.choices.map((c) => c.no), row.choice_orders[q.question_id]);
      // addApprovedQuestions의 i번 문항(1부터) 선택지는 i, i+100, i+200, i+300
      const i = questionIds.indexOf(q.question_id) + 1;
      for (const c of q.choices) assert.equal(c.text, String(i + (c.no - 1) * 100));
      assert.equal(q.body, `시험 사실 ${i}번의 값은?`);
      assert.equal(q.my_choice, null);
    }
  });

  test('응시자마다 순서를 따로 섞는다(세 응시의 문항·선택지 순서가 모두 같을 확률은 무시할 만큼 작음)', async () => {
    const b = await start('playerB', contestId);
    const c = await start('playerC', contestId);
    const orders = await Promise.all([attemptId, b, c].map(async (id) => {
      const r = await attemptRow(id);
      return JSON.stringify([r.question_order, r.question_order.map((q) => r.choice_orders[q])]);
    }));
    assert.ok(new Set(orders).size > 1, '세 응시의 순서가 모두 같음');
  });

  test('남의 응시는 다른 응시자도 그 대회의 출제자도 볼 수 없다(QZ_NOT_OWNER), 없는 응시는 QZ_NOT_FOUND(A-04)', async () => {
    for (const user of ['playerB', 'setterA', 'setterB'] as const) {
      await expectQzError(rpc(user, 'qz_attempt_view', { p_attempt_id: attemptId }), 'QZ_NOT_OWNER');
    }
    await expectQzError(rpc('playerA', 'qz_attempt_view', { p_attempt_id: RANDOM_ID }), 'QZ_NOT_FOUND');
  });

  test('응시를 시작하지 않은 응시자는 문항을 읽을 수 없다(A-31)', async () => {
    const other = await openContest();
    // playerA는 이 대회 응시가 없다: 테이블은 0행, 남의 응시로 보는 길도 막힘
    await expectBlocked((await signedIn('playerA')).from('qz_questions').select('id, body, choices').eq('contest_id', other.contestId));
    await expectBlocked(anon().from('qz_questions').select('id').eq('contest_id', other.contestId));
  });
});

describe('응답 저장(qz_save_response, R-ATT-4, R-SUB-9, A-22)', () => {
  let contestId = '';
  let questionIds: string[] = [];
  let attemptId = '';
  let draftId = '';
  let otherQuestionId = '';
  before(async () => {
    contestId = await makeContest('setterA');
    questionIds = await addApprovedQuestions('setterA', contestId, 5);
    // 같은 대회의 승인 안 된 문항(초안)
    const { data, error } = await rpc('setterA', 'qz_save_question', {
      p_contest_id: contestId,
      p_question_id: null,
      p_body: '초안 문항',
      p_choices: ['가', '나', '다', '라'],
      p_correct: 1,
      p_criterion: '',
      p_evidence: '',
      p_evidence_source: '',
      p_origin: 'manual',
    });
    if (error) throw new Error(`준비: 초안 저장 실패 ${error.message}`);
    draftId = data as string;
    await openNow(contestId);
    attemptId = await start('playerA', contestId);
    otherQuestionId = (await openContest()).questionIds[0];
  });

  test('고른 답이 저장되어 다시 불러도 남고, 다시 고르면 바뀐다(R-ATT-4)', async () => {
    const q = questionIds[0];
    for (const choice of [3, 2]) {
      const { error } = await rpc('playerA', 'qz_save_response', { p_attempt_id: attemptId, p_question_id: q, p_choice: choice });
      assert.equal(error, null, error?.message);
      const v = await view('playerA', attemptId);
      assert.equal(v.questions.find((x) => x.question_id === q)!.my_choice, choice);
    }
    assert.equal(await responseCount(attemptId), 1);
  });

  test('다른 대회의 문항, 같은 대회의 승인 안 된 문항, 없는 문항, 선택 0·5·null은 QZ_INVALID(A-22)', async () => {
    const before = await responseCount(attemptId);
    for (const [q, choice] of [
      [otherQuestionId, 1],
      [draftId, 1],
      [RANDOM_ID, 1],
      [questionIds[1], 0],
      [questionIds[1], 5],
      [questionIds[1], null],
      [null, 1],
    ] as const) {
      await expectQzError(
        rpc('playerA', 'qz_save_response', { p_attempt_id: attemptId, p_question_id: q, p_choice: choice }),
        'QZ_INVALID',
      );
    }
    assert.equal(await responseCount(attemptId), before);
  });

  test('남의 응시에 답을 저장할 수 없다(QZ_NOT_OWNER), 없는 응시는 QZ_NOT_FOUND', async () => {
    await expectQzError(
      rpc('playerB', 'qz_save_response', { p_attempt_id: attemptId, p_question_id: questionIds[0], p_choice: 1 }),
      'QZ_NOT_OWNER',
    );
    await expectQzError(
      rpc('playerA', 'qz_save_response', { p_attempt_id: RANDOM_ID, p_question_id: questionIds[0], p_choice: 1 }),
      'QZ_NOT_FOUND',
    );
  });
});

describe('제출과 채점(qz_submit_attempt, R-SUB-1~10, A-08~11·22·29)', () => {
  test('시작 뒤 299초에 내면 제출, 점수는 맞힌 수(Review Focus 2)', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    await ageAttempt(attemptId, 299);
    // 3개는 정답(1), 2개는 오답(2)
    const answers = Object.fromEntries(questionIds.map((id, i) => [id, i < 3 ? 1 : 2]));
    const { data, error } = await rpc('playerA', 'qz_submit_attempt', { p_attempt_id: attemptId, p_answers: answers });
    assert.equal(error, null, error?.message);
    assert.deepEqual(data, { status: 'submitted', score: 3 });

    const row = await attemptRow(attemptId);
    assert.equal(row.score, 3);
    assert.equal(row.is_late, false);
    const elapsed = (new Date(row.submitted_at!).getTime() - new Date(row.started_at).getTime()) / 1000;
    assert.ok(elapsed >= 299 && elapsed < 300, `걸린 시간 ${elapsed}초`);
    assert.equal(await responseCount(attemptId), 5);
  });

  test('시작 뒤 301초에 내면 지각, 모두 맞혀도 0점이고 답은 접수된다(A-11·29, R-SUB-4)', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    await ageAttempt(attemptId, 301);
    const { data, error } = await rpc('playerA', 'qz_submit_attempt', { p_attempt_id: attemptId, p_answers: allCorrect(questionIds) });
    assert.equal(error, null, error?.message);
    assert.deepEqual(data, { status: 'late', score: 0 });
    const row = await attemptRow(attemptId);
    assert.equal(row.is_late, true);
    assert.equal(row.score, 0);
    assert.equal(await responseCount(attemptId), 5);
  });

  test('제한 시간과 종료 시각이 모두 지난 뒤에도 문항이 보이고 답을 저장할 수 있으며, 제출은 지각(보충 1번, R-SUB-10)', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    await ageAttempt(attemptId, 315);
    await moveContest(contestId, 30, 1);

    const v = await view('playerA', attemptId);
    assert.equal(v.questions.length, 5);
    assert.equal(v.submitted, false);
    const { error: e1 } = await rpc('playerA', 'qz_save_response', { p_attempt_id: attemptId, p_question_id: questionIds[0], p_choice: 1 });
    assert.equal(e1, null, e1?.message);
    const { data, error } = await rpc('playerA', 'qz_submit_attempt', { p_attempt_id: attemptId, p_answers: {} });
    assert.equal(error, null, error?.message);
    assert.deepEqual(data, { status: 'late', score: 0 });
  });

  test('종료 시각 전에 시작했으면 종료 시각이 지나도 제한 시간 안의 제출은 정상(R-SUB-5)', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    await moveContest(contestId, 10, 1);
    const { data, error } = await rpc('playerA', 'qz_submit_attempt', { p_attempt_id: attemptId, p_answers: allCorrect(questionIds) });
    assert.equal(error, null, error?.message);
    assert.deepEqual(data, { status: 'submitted', score: 5 });
  });

  test('미리 저장한 답도 채점에 들어가고, 제출 답안이 미리 저장한 답을 덮어쓴다', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    // 0번: 미리 정답 저장 뒤 제출에서 빠짐 → 정답, 1번: 미리 오답 저장 뒤 제출에서 정답 → 정답, 2번: 미리 정답 뒤 제출에서 오답 → 오답
    for (const [q, choice] of [[questionIds[0], 1], [questionIds[1], 4], [questionIds[2], 1]] as const) {
      const { error } = await rpc('playerA', 'qz_save_response', { p_attempt_id: attemptId, p_question_id: q, p_choice: choice });
      assert.equal(error, null, error?.message);
    }
    const { data, error } = await rpc('playerA', 'qz_submit_attempt', {
      p_attempt_id: attemptId,
      p_answers: { [questionIds[1]]: 1, [questionIds[2]]: 3 },
    });
    assert.equal(error, null, error?.message);
    assert.deepEqual(data, { status: 'submitted', score: 2 });
  });

  test('qz_attempt_view가 준 선택지 번호(no)로 답하면 섞기 전 번호로 채점된다(R-SUB-9)', async () => {
    const { contestId } = await openContest();
    const attemptId = await start('playerA', contestId);
    const v = await view('playerA', attemptId);
    // 화면에서 맨 앞에 보이는 선택지를 고른다: 그 no가 1이면 정답
    const answers = Object.fromEntries(v.questions.map((q) => [q.question_id, q.choices[0].no]));
    const expected = v.questions.filter((q) => q.choices[0].no === 1).length;
    const { data, error } = await rpc('playerA', 'qz_submit_attempt', { p_attempt_id: attemptId, p_answers: answers });
    assert.equal(error, null, error?.message);
    assert.deepEqual(data, { status: 'submitted', score: expected });
    const { data: saved } = await (await signedIn('playerA')).from('qz_responses').select('question_id, choice').eq('attempt_id', attemptId);
    assert.deepEqual(Object.fromEntries((saved ?? []).map((r) => [r.question_id, r.choice])), answers);
  });

  test('틀린 형식의 답안은 QZ_INVALID이고 아무것도 저장되지 않는다(A-22)', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    const other = (await openContest()).questionIds[0];
    for (const bad of [
      { [questionIds[0]]: 1, [other]: 1 },
      { [questionIds[0]]: 0 },
      { [questionIds[0]]: 5 },
      { [questionIds[0]]: 1.5 },
      { [questionIds[0]]: '1' },
      { [questionIds[0]]: null },
      { 'not-a-uuid': 1 },
      [1, 2, 3],
      null,
      'x',
      3,
      true,
      { [questionIds[0]]: {} },
      { [questionIds[0]]: true },
      // 대소문자만 다른 같은 문항 id 두 개(Task 6 보안 검토에서 재현: 원시 오류 21000이 났음)
      { [questionIds[0]]: 1, [questionIds[0].toUpperCase()]: 2 },
    ]) {
      await expectQzError(rpc('playerA', 'qz_submit_attempt', { p_attempt_id: attemptId, p_answers: bad }), 'QZ_INVALID');
    }
    assert.equal(await responseCount(attemptId), 0);
    assert.equal((await attemptRow(attemptId)).submitted_at, null);
  });

  test('대문자로 쓴 문항 id도 같은 문항으로 받아 채점한다', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    const answers = Object.fromEntries(questionIds.map((id) => [id.toUpperCase(), 1]));
    const { data, error } = await rpc('playerA', 'qz_submit_attempt', { p_attempt_id: attemptId, p_answers: answers });
    assert.equal(error, null, error?.message);
    assert.deepEqual(data, { status: 'submitted', score: 5 });
  });

  test('제출과 답 저장을 동시에 보내도, 제출 뒤에 저장되는 답은 없다(A-09)', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    const c = await signedIn('playerA');
    const [submit, save] = await Promise.all([
      c.rpc('qz_submit_attempt', { p_attempt_id: attemptId, p_answers: allCorrect(questionIds) }),
      c.rpc('qz_save_response', { p_attempt_id: attemptId, p_question_id: questionIds[0], p_choice: 2 }),
    ]);
    assert.equal(submit.error, null, submit.error?.message);
    const { data: saved } = await c.from('qz_responses').select('choice, updated_at').eq('attempt_id', attemptId).eq('question_id', questionIds[0]).single();
    const row = await attemptRow(attemptId);
    if (save.error) {
      // 제출이 먼저: 저장은 거절되고 제출 답안(1)이 남는다
      assert.ok(save.error.message.startsWith('QZ_SUBMITTED:'), save.error.message);
      assert.equal(saved!.choice, 1);
    } else {
      // 저장이 먼저: 제출 답안이 덮어쓴다. 어느 쪽이든 답이 바뀐 시각은 제출 시각을 넘지 않는다
      assert.equal(saved!.choice, 1);
    }
    assert.ok(new Date(saved!.updated_at).getTime() <= new Date(row.submitted_at!).getTime());
    assert.equal(row.score, 5);
  });

  test('제출 뒤의 응시 화면에도 정답(correct) 글자가 없다(A-02)', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    const { error } = await rpc('playerA', 'qz_submit_attempt', { p_attempt_id: attemptId, p_answers: allCorrect(questionIds) });
    assert.equal(error, null, error?.message);
    const v = await view('playerA', attemptId);
    assert.equal(v.submitted, true);
    assert.doesNotMatch(JSON.stringify(v), /correct/i);
  });

  test('제출 뒤에는 다시 제출, 답 저장, 이탈 기록 모두 QZ_SUBMITTED이고 답안과 제출 시각이 그대로다(A-09·10)', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    const { error } = await rpc('playerA', 'qz_submit_attempt', { p_attempt_id: attemptId, p_answers: allCorrect(questionIds) });
    assert.equal(error, null, error?.message);
    const before = await attemptRow(attemptId);

    const wrong = Object.fromEntries(questionIds.map((id) => [id, 2]));
    await expectQzError(rpc('playerA', 'qz_submit_attempt', { p_attempt_id: attemptId, p_answers: wrong }), 'QZ_SUBMITTED');
    await expectQzError(
      rpc('playerA', 'qz_save_response', { p_attempt_id: attemptId, p_question_id: questionIds[0], p_choice: 2 }),
      'QZ_SUBMITTED',
    );
    await expectQzError(rpc('playerA', 'qz_record_leave', { p_attempt_id: attemptId }), 'QZ_SUBMITTED');

    assert.deepEqual(await attemptRow(attemptId), before);
    const v = await view('playerA', attemptId);
    assert.equal(v.submitted, true);
    assert.ok(v.questions.every((q) => q.my_choice === 1));
  });

  test('같은 응시를 동시에 두 번 제출하면 하나만 성공한다(A-10)', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    const c = await signedIn('playerA');
    const results = await Promise.all([
      c.rpc('qz_submit_attempt', { p_attempt_id: attemptId, p_answers: allCorrect(questionIds) }),
      c.rpc('qz_submit_attempt', { p_attempt_id: attemptId, p_answers: Object.fromEntries(questionIds.map((id) => [id, 2])) }),
    ]);
    const ok = results.filter((r) => r.error === null);
    const failed = results.filter((r) => r.error !== null);
    assert.equal(ok.length, 1, JSON.stringify(results));
    assert.ok(failed[0].error!.message.startsWith('QZ_SUBMITTED:'), failed[0].error!.message);
    // 성공한 제출의 점수와 저장된 점수가 같다
    assert.equal((await attemptRow(attemptId)).score, (ok[0].data as { score: number }).score);
  });

  test('남의 응시는 제출할 수 없다(QZ_NOT_OWNER), 없는 응시는 QZ_NOT_FOUND', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    for (const user of ['playerB', 'setterA'] as const) {
      await expectQzError(rpc(user, 'qz_submit_attempt', { p_attempt_id: attemptId, p_answers: allCorrect(questionIds) }), 'QZ_NOT_OWNER');
    }
    await expectQzError(rpc('playerA', 'qz_submit_attempt', { p_attempt_id: RANDOM_ID, p_answers: {} }), 'QZ_NOT_FOUND');
    assert.equal((await attemptRow(attemptId)).submitted_at, null);
  });

  test('응시자는 응시·응답 테이블을 직접 넣거나 고치거나 지울 수 없다(42501, A-08·11·12)', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    const c = await signedIn('playerA');
    await expectBlocked(c.from('qz_attempts').update({ score: 5 }).eq('id', attemptId).select(), '42501');
    await expectBlocked(c.from('qz_attempts').update({ started_at: new Date().toISOString() }).eq('id', attemptId).select(), '42501');
    await expectBlocked(c.from('qz_attempts').delete().eq('id', attemptId).select(), '42501');
    await expectBlocked(
      c.from('qz_responses').insert({ attempt_id: attemptId, question_id: questionIds[0], choice: 1 }).select(),
      '42501',
    );
    const row = await attemptRow(attemptId);
    assert.equal(row.score, null);
  });
});

describe('화면 이탈 기록(qz_record_leave, R-LEAVE-1, A-23)', () => {
  test('부를 때마다 1씩 늘어난 값을 돌려주고, 남은 늘리지 못한다', async () => {
    const { contestId } = await openContest();
    const attemptId = await start('playerA', contestId);
    for (const expected of [1, 2]) {
      const { data, error } = await rpc('playerA', 'qz_record_leave', { p_attempt_id: attemptId });
      assert.equal(error, null, error?.message);
      assert.equal(data, expected);
    }
    for (const user of ['playerB', 'setterA'] as const) {
      await expectQzError(rpc(user, 'qz_record_leave', { p_attempt_id: attemptId }), 'QZ_NOT_OWNER');
    }
    await expectQzError(rpc('playerA', 'qz_record_leave', { p_attempt_id: RANDOM_ID }), 'QZ_NOT_FOUND');
    await expectBlocked((await signedIn('playerA')).from('qz_attempts').update({ leave_count: 0 }).eq('id', attemptId).select(), '42501');
    assert.equal((await attemptRow(attemptId)).leave_count, 2);
    assert.equal((await view('playerA', attemptId)).leave_count, 2);
  });

  test('동시에 5번 보내도 빠짐없이 5번 센다', async () => {
    const { contestId } = await openContest();
    const attemptId = await start('playerA', contestId);
    const c = await signedIn('playerA');
    const results = await Promise.all(Array.from({ length: 5 }, () => c.rpc('qz_record_leave', { p_attempt_id: attemptId })));
    assert.ok(results.every((r) => r.error === null), JSON.stringify(results.map((r) => r.error)));
    assert.deepEqual(results.map((r) => r.data as number).sort(), [1, 2, 3, 4, 5]);
    assert.equal((await attemptRow(attemptId)).leave_count, 5);
  });
});

describe('주인이 아닌 사용자와 빈 응시 id', () => {
  test('출제자와 역할 없는 사용자는 남의 응시 함수 4개 모두 QZ_NOT_OWNER, 응시 id가 null이면 QZ_NOT_FOUND', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    const calls = (id: string | null) =>
      [
        ['qz_attempt_view', { p_attempt_id: id }],
        ['qz_save_response', { p_attempt_id: id, p_question_id: questionIds[0], p_choice: 1 }],
        ['qz_submit_attempt', { p_attempt_id: id, p_answers: {} }],
        ['qz_record_leave', { p_attempt_id: id }],
      ] as const;
    for (const user of ['setterA', 'noRole'] as const) {
      for (const [fn, args] of calls(attemptId)) {
        await expectQzError(rpc(user, fn, args), 'QZ_NOT_OWNER');
      }
    }
    for (const [fn, args] of calls(null)) {
      await expectQzError(rpc('playerA', fn, args), 'QZ_NOT_FOUND');
    }
    const row = await attemptRow(attemptId);
    assert.equal(row.submitted_at, null);
    assert.equal(row.leave_count, 0);
    assert.equal(await responseCount(attemptId), 0);
  });
});

describe('외부인', () => {
  test('응시 함수 5개 모두 부를 수 없다(42501)', async () => {
    const { contestId, questionIds } = await openContest();
    const attemptId = await start('playerA', contestId);
    const a = anon();
    for (const [fn, args] of [
      ['qz_start_attempt', { p_contest_id: contestId }],
      ['qz_attempt_view', { p_attempt_id: attemptId }],
      ['qz_save_response', { p_attempt_id: attemptId, p_question_id: questionIds[0], p_choice: 1 }],
      ['qz_submit_attempt', { p_attempt_id: attemptId, p_answers: {} }],
      ['qz_record_leave', { p_attempt_id: attemptId }],
    ] as const) {
      await expectBlocked(a.rpc(fn, args), '42501');
    }
  });
});
