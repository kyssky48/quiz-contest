// 생성: 2026-12-09 10:38 (KST)
// Task 5: 문항 저장과 승인 조건 검사. 검사 요청은 publishable 키(anon, signedIn)로 보낸다.
// secret 키(admin)는 준비(시각 옮기기)에만 쓴다. DESIGN 4.3·4.4절, PRD R-Q, R-APP, A-17·18·19·21·32
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addApprovedQuestions,
  anon,
  deleteTestContests,
  expectBlocked,
  expectQzError,
  makeContest,
  openNow,
  signedIn,
  type TestUser,
} from './helpers.ts';
import { ensureAccounts } from './setup-accounts.ts';

// PLAN Task 5의 자료(줄바꿈이 \r\n)
const SOURCE = '한라산은 남한에서 가장 높은 산이다.\r\n높이는 1947미터이다.';

type QuestionArgs = {
  p_contest_id: string;
  p_question_id: string | null;
  p_body: string;
  p_choices: unknown;
  p_correct: unknown;
  p_criterion: string;
  p_evidence: string;
  p_evidence_source: string;
  p_origin: string;
};

// 모든 승인 조건을 지킨 문항
function question(contestId: string, overrides: Partial<QuestionArgs> = {}): QuestionArgs {
  return {
    p_contest_id: contestId,
    p_question_id: null,
    p_body: '한라산의 높이는?',
    p_choices: ['1947미터', '1950미터', '2000미터', '1900미터'],
    p_correct: 1,
    p_criterion: '',
    p_evidence: '높이는 1947미터이다.',
    p_evidence_source: '시험 자료',
    p_origin: 'manual',
    ...overrides,
  };
}

async function rpc(user: TestUser, fn: string, args: Record<string, unknown>) {
  return (await signedIn(user)).rpc(fn, args);
}

/** setterA의 대회를 만들고 자료를 저장한다 */
async function contestWithSource(source = SOURCE): Promise<string> {
  const id = await makeContest('setterA');
  const { error } = await rpc('setterA', 'qz_save_source', { p_contest_id: id, p_text: source });
  if (error) throw new Error(`준비: 자료 저장 실패 ${error.message}`);
  return id;
}

/** setterA가 문항을 저장하고 id를 돌려준다 */
async function saveQuestion(args: QuestionArgs): Promise<string> {
  const { data, error } = await rpc('setterA', 'qz_save_question', args);
  if (error) throw new Error(`준비: 문항 저장 실패 ${error.message}`);
  return data as string;
}

async function problemsOf(questionId: string): Promise<string[]> {
  const { data, error } = await rpc('setterA', 'qz_question_problems', { p_id: questionId });
  assert.equal(error, null, error?.message);
  return data as string[];
}

/** 출제자(setterA)가 읽은 문항의 승인 상태 */
async function isApproved(questionId: string): Promise<boolean> {
  const { data, error } = await (await signedIn('setterA')).from('qz_questions').select('approved').eq('id', questionId).single();
  assert.equal(error, null, error?.message);
  return data.approved;
}

before(async () => {
  await ensureAccounts();
  await deleteTestContests();
});

after(async () => {
  await deleteTestContests();
});

describe('승인 조건 검사(R-APP-2, A-19)', () => {
  let contestId = '';
  before(async () => {
    contestId = await contestWithSource();
  });

  test('모든 조건을 지키면 문제 없음([])이고 승인된다', async () => {
    const id = await saveQuestion(question(contestId));
    assert.deepEqual(await problemsOf(id), []);
    const { error } = await rpc('setterA', 'qz_approve_question', { p_id: id });
    assert.equal(error, null, error?.message);
    assert.equal(await isApproved(id), true);
  });

  test('(가) 본문에 최상급(「가장」)이 있고 기준이 비면 superlative_without_criterion, 승인은 QZ_PROBLEMS', async () => {
    const id = await saveQuestion(question(contestId, { p_body: '남한에서 가장 높은 산은?', p_evidence: '한라산은 남한에서 가장 높은 산이다.' }));
    assert.deepEqual(await problemsOf(id), ['superlative_without_criterion']);
    await expectQzError(rpc('setterA', 'qz_approve_question', { p_id: id }), 'QZ_PROBLEMS');
    assert.equal(await isApproved(id), false);
  });

  test('(가) 선택지 하나에만 「최대」가 있어도 같다', async () => {
    const id = await saveQuestion(question(contestId, { p_choices: ['1947미터', '1950미터', '최대 2000미터', '1900미터'] }));
    assert.deepEqual(await problemsOf(id), ['superlative_without_criterion']);
  });

  test('(가) 최상급 6낱말 모두 잡고, 기준을 채우면 문제 없음', async () => {
    for (const word of ['가장', '최초', '최고', '제일', '최대', '최소']) {
      const id = await saveQuestion(question(contestId, { p_body: `${word} 알맞은 높이는?` }));
      assert.deepEqual(await problemsOf(id), ['superlative_without_criterion'], word);
      const fixed = await saveQuestion(question(contestId, { p_body: `${word} 알맞은 높이는?`, p_criterion: '자료에 적힌 높이 기준' }));
      assert.deepEqual(await problemsOf(fixed), [], `${word} + 기준`);
    }
  });

  test('(나) 근거가 자료와 줄바꿈·공백만 다르면 통과(Review Focus 3)', async () => {
    for (const evidence of [
      '한라산은 남한에서 가장 높은 산이다. 높이는 1947미터이다.',
      '한라산은 남한에서 가장 높은 산이다.\n높이는 1947미터이다.',
      '  한라산은  남한에서 가장 높은 산이다.\n\n 높이는　1947미터이다. ',
    ]) {
      const id = await saveQuestion(question(contestId, { p_evidence: evidence }));
      assert.deepEqual(await problemsOf(id), [], JSON.stringify(evidence));
    }
  });

  test('(나) 낱말이 하나라도 다르면 evidence_not_in_source', async () => {
    const id = await saveQuestion(question(contestId, { p_evidence: '한라산은 남한에서 제일 높은 산이다.' }));
    assert.deepEqual(await problemsOf(id), ['evidence_not_in_source']);
  });

  test('(나) 근거의 %, _는 와일드카드가 아니다', async () => {
    for (const evidence of ['높이는 %미터이다.', '높이는 ____미터이다.']) {
      const id = await saveQuestion(question(contestId, { p_evidence: evidence }));
      assert.deepEqual(await problemsOf(id), ['evidence_not_in_source'], evidence);
    }
  });

  test('(나) 근거가 공백을 뺀 5자 미만이면 evidence_too_short, 5자 이상이면 통과', async () => {
    for (const evidence of ['다', '1947', '산이 다.']) {
      const id = await saveQuestion(question(contestId, { p_evidence: evidence }));
      assert.deepEqual(await problemsOf(id), ['evidence_too_short'], evidence);
    }
    const ok = await saveQuestion(question(contestId, { p_evidence: '1947미터이' }));
    assert.deepEqual(await problemsOf(ok), []);
  });

  test('(나) 근거가 비면 evidence_missing만', async () => {
    const id = await saveQuestion(question(contestId, { p_evidence: '  ' }));
    assert.deepEqual(await problemsOf(id), ['evidence_missing']);
  });

  test('(나) 자료가 없는 대회는 evidence_not_in_source', async () => {
    const noSource = await makeContest('setterA');
    const id = await saveQuestion(question(noSource));
    assert.deepEqual(await problemsOf(id), ['evidence_not_in_source']);
  });

  test("(다) 출처가 공백뿐('   ')이면 evidence_source_missing", async () => {
    const id = await saveQuestion(question(contestId, { p_evidence_source: '   ' }));
    assert.deepEqual(await problemsOf(id), ['evidence_source_missing']);
  });

  test("(라) 앞뒤 공백만 다른 선택지(['1947','1950',' 1947 ','2000'])는 duplicate_choices", async () => {
    const id = await saveQuestion(question(contestId, { p_choices: ['1947', '1950', ' 1947 ', '2000'] }));
    assert.deepEqual(await problemsOf(id), ['duplicate_choices']);
  });

  test('어긴 조건이 여럿이면 모두 돌려준다', async () => {
    const id = await saveQuestion(
      question(contestId, { p_body: '가장 높은 것은?', p_evidence: '', p_evidence_source: '', p_choices: ['1', '1', '2', '3'] }),
    );
    assert.deepEqual((await problemsOf(id)).sort(), [
      'duplicate_choices', 'evidence_missing', 'evidence_source_missing', 'superlative_without_criterion',
    ]);
  });
});

describe('보이지 않는 글자로 승인 조건 우회(Task 5 보안 검토에서 재현)', () => {
  let contestId = '';
  before(async () => {
    contestId = await contestWithSource();
  });

  test('(라) 가운데에 폭 없는 글자·NBSP·이중 공백을 넣거나 풀어 쓴 자모로 쓴 선택지도 중복', async () => {
    for (const choices of [
      ['1947미터', '1947​미터', '1947⁠미터', '1947­미터'],
      ['1947 미터', '1947  미터', '1947 미터', '2000미터'],
      ['가', '가', '나', '다'],
    ]) {
      const id = await saveQuestion(question(contestId, { p_choices: choices }));
      assert.deepEqual(await problemsOf(id), ['duplicate_choices'], JSON.stringify(choices));
    }
  });

  test('(가) 보이지 않는 글자로 쪼개거나 풀어 쓴 자모로 쓴 최상급도 잡는다', async () => {
    for (const body of ['남한에서 가​장 높은 산은?', '남한에서 가­장 높은 산은?', '남한에서 가장 높은 산은?']) {
      const id = await saveQuestion(question(contestId, { p_body: body, p_evidence: '한라산은 남한에서 가장 높은 산이다.' }));
      assert.deepEqual(await problemsOf(id), ['superlative_without_criterion'], JSON.stringify(body));
    }
  });

  test('(가)·(다) 보이지 않는 글자뿐인 판단 기준과 출처는 빈 것으로 본다', async () => {
    for (const invisible of ['­', '͏', '️', '\u{e0020}', 'ㅤ']) {
      const id = await saveQuestion(
        question(contestId, {
          p_body: '가장 높은 산은?',
          p_evidence: '한라산은 남한에서 가장 높은 산이다.',
          p_criterion: invisible,
          p_evidence_source: invisible,
        }),
      );
      assert.deepEqual((await problemsOf(id)).sort(), ['evidence_source_missing', 'superlative_without_criterion'], JSON.stringify(invisible));
    }
  });

  test('본문이나 선택지가 보이지 않는 글자뿐이면 QZ_INVALID', async () => {
    for (const bad of [
      { p_body: '­' },
      { p_body: '\u{e0020}️' },
      { p_choices: ['­', '1950미터', '2000미터', '1900미터'] },
      { p_choices: ['1947미터', '͏', '2000미터', '1900미터'] },
    ]) {
      await expectQzError(rpc('setterA', 'qz_save_question', question(contestId, bad)), 'QZ_INVALID');
    }
  });

  test('본문·선택지·기준·근거·출처에 방향 제어 문자가 있으면 QZ_INVALID', async () => {
    for (const bad of [
      { p_body: '높이‮는?' },
      { p_choices: ['1‮749', '1950미터', '2000미터', '1900미터'] },
      { p_criterion: '기준⁦' },
      { p_evidence: '높이는 1947미터이다.‏' },
      { p_evidence_source: '시험؜ 자료' },
    ]) {
      await expectQzError(rpc('setterA', 'qz_save_question', question(contestId, bad)), 'QZ_INVALID');
    }
  });
});

describe('문항 저장 형식(R-Q-1·2·3)', () => {
  let contestId = '';
  before(async () => {
    contestId = await contestWithSource();
  });

  test('정답 번호 5, 0, 선택지 3개·5개는 QZ_INVALID', async () => {
    for (const bad of [
      { p_correct: 5 },
      { p_correct: 0 },
      { p_choices: ['1', '2', '3'] },
      { p_choices: ['1', '2', '3', '4', '5'] },
    ]) {
      await expectQzError(rpc('setterA', 'qz_save_question', question(contestId, bad)), 'QZ_INVALID');
    }
  });

  test('빈 본문, 보이지 않는 글자뿐인 선택지, 201자 선택지, 잘못된 origin은 QZ_INVALID', async () => {
    for (const bad of [
      { p_body: '　\t' },
      { p_body: '가'.repeat(501) },
      { p_choices: ['1947미터', '1950미터', 'ㅤ', '1900미터'] },
      { p_choices: ['1947미터', '1950미터', '가'.repeat(201), '1900미터'] },
      { p_origin: 'admin' },
    ]) {
      await expectQzError(rpc('setterA', 'qz_save_question', question(contestId, bad)), 'QZ_INVALID');
    }
  });

  test('null 인자는 거절(본문·선택지·선택지 안의 null·정답은 QZ_INVALID, 대회 id는 QZ_NOT_FOUND)', async () => {
    for (const bad of [{ p_body: null }, { p_choices: null }, { p_choices: ['1', '2', null, '4'] }, { p_correct: null }]) {
      await expectQzError(rpc('setterA', 'qz_save_question', question(contestId, bad as Partial<QuestionArgs>)), 'QZ_INVALID');
    }
    await expectQzError(
      rpc('setterA', 'qz_save_question', question(contestId, { p_contest_id: null } as unknown as Partial<QuestionArgs>)),
      'QZ_NOT_FOUND',
    );
  });

  test('저장한 문항은 AI 초안도 승인되지 않은 초안이고, 글 앞뒤 공백은 지워진다', async () => {
    const id = await saveQuestion(
      question(contestId, { p_body: '  한라산의 높이는? ', p_choices: [' 1947미터', '1950미터 ', '2000미터', '1900미터'], p_origin: 'ai' }),
    );
    const { data } = await (await signedIn('setterA')).from('qz_questions').select('body, choices, approved, origin').eq('id', id).single();
    assert.deepEqual(data, {
      body: '한라산의 높이는?',
      choices: ['1947미터', '1950미터', '2000미터', '1900미터'],
      approved: false,
      origin: 'ai',
    });
  });
});

describe('수정과 승인 상태(A-21, R-APP-4)', () => {
  let contestId = '';
  before(async () => {
    contestId = await contestWithSource();
  });

  test('승인한 문항을 qz_save_question으로 고치면 다시 초안(approved = false)', async () => {
    const id = await saveQuestion(question(contestId));
    await rpc('setterA', 'qz_approve_question', { p_id: id });
    assert.equal(await isApproved(id), true);

    const { data, error } = await rpc('setterA', 'qz_save_question', question(contestId, { p_question_id: id, p_correct: 2 }));
    assert.equal(error, null, error?.message);
    assert.equal(data, id);
    assert.equal(await isApproved(id), false);
  });

  test('이미 승인한 문항을 다시 승인하면 QZ_ALREADY, 승인 취소 뒤에는 다시 승인된다', async () => {
    const id = await saveQuestion(question(contestId));
    await rpc('setterA', 'qz_approve_question', { p_id: id });
    await expectQzError(rpc('setterA', 'qz_approve_question', { p_id: id }), 'QZ_ALREADY');

    const { error } = await rpc('setterA', 'qz_unapprove_question', { p_id: id });
    assert.equal(error, null, error?.message);
    assert.equal(await isApproved(id), false);

    const { error: e2 } = await rpc('setterA', 'qz_approve_question', { p_id: id });
    assert.equal(e2, null, e2?.message);
    assert.equal(await isApproved(id), true);
  });

  test('다른 대회의 문항 id로 고치면 QZ_NOT_FOUND', async () => {
    const other = await contestWithSource();
    const id = await saveQuestion(question(other));
    await expectQzError(rpc('setterA', 'qz_save_question', question(contestId, { p_question_id: id })), 'QZ_NOT_FOUND');
  });

  test('다른 출제자(setterB)가 자기 대회 id와 setterA의 문항 id로 고치면 QZ_NOT_FOUND', async () => {
    const id = await saveQuestion(question(contestId));
    const setterBContest = await makeContest('setterB');
    await expectQzError(
      rpc('setterB', 'qz_save_question', question(setterBContest, { p_question_id: id, p_body: '빼앗은 문항' })),
      'QZ_NOT_FOUND',
    );
    const { data } = await (await signedIn('setterA')).from('qz_questions').select('body, contest_id').eq('id', id).single();
    assert.deepEqual(data, { body: '한라산의 높이는?', contest_id: contestId });
  });

  test('초안을 저장한 뒤 자료를 바꾸면, 승인할 때는 바뀐 자료로 검사한다', async () => {
    const other = await contestWithSource();
    const id = await saveQuestion(question(other));
    await rpc('setterA', 'qz_save_source', { p_contest_id: other, p_text: '높이는 1950미터이다.' });
    await expectQzError(rpc('setterA', 'qz_approve_question', { p_id: id }), 'QZ_PROBLEMS');
    assert.deepEqual(await problemsOf(id), ['evidence_not_in_source']);
  });

  test('없는 문항은 모든 함수가 QZ_NOT_FOUND', async () => {
    const missing = crypto.randomUUID();
    for (const fn of ['qz_delete_question', 'qz_approve_question', 'qz_unapprove_question', 'qz_question_problems']) {
      await expectQzError(rpc('setterA', fn, { p_id: missing }), 'QZ_NOT_FOUND');
    }
    await expectQzError(rpc('setterA', 'qz_save_question', question(contestId, { p_question_id: missing })), 'QZ_NOT_FOUND');
  });

  test('삭제하면 문항이 사라진다', async () => {
    const id = await saveQuestion(question(contestId));
    const { error } = await rpc('setterA', 'qz_delete_question', { p_id: id });
    assert.equal(error, null, error?.message);
    const { data } = await (await signedIn('setterA')).from('qz_questions').select('id').eq('id', id);
    assert.deepEqual(data, []);
  });
});

describe('남의 대회와 외부인(A-17·32)', () => {
  let contestId = '';
  let questionId = '';
  before(async () => {
    contestId = await contestWithSource();
    questionId = await saveQuestion(question(contestId));
    // 승인된 문항으로 시험해야 「남의 승인 취소」가 막혔는지 승인 상태로도 확인할 수 있다
    const { error } = await rpc('setterA', 'qz_approve_question', { p_id: questionId });
    if (error) throw new Error(`준비: 승인 실패 ${error.message}`);
  });

  test('다른 출제자(setterB)와 응시자(playerA)는 저장·삭제·승인·승인 취소·문제 조회 모두 QZ_NOT_OWNER', async () => {
    for (const user of ['setterB', 'playerA'] as const) {
      await expectQzError(rpc(user, 'qz_save_question', question(contestId)), 'QZ_NOT_OWNER');
      await expectQzError(rpc(user, 'qz_save_question', question(contestId, { p_question_id: questionId })), 'QZ_NOT_OWNER');
      for (const fn of ['qz_delete_question', 'qz_approve_question', 'qz_unapprove_question', 'qz_question_problems']) {
        await expectQzError(rpc(user, fn, { p_id: questionId }), 'QZ_NOT_OWNER');
      }
    }
    // 승인 취소도 삭제도 되지 않았다
    assert.equal(await isApproved(questionId), true);
  });

  test('응시자(playerA)는 문항 테이블을 읽어도 0행', async () => {
    const { data, error } = await (await signedIn('playerA')).from('qz_questions').select('id, correct_choice').eq('contest_id', contestId);
    assert.equal(error, null, error?.message);
    assert.deepEqual(data, []);
  });

  test('외부인은 문항 함수 5개 모두 부를 수 없다(42501)', async () => {
    const a = anon();
    await expectBlocked(a.rpc('qz_save_question', question(contestId)), '42501');
    for (const fn of ['qz_delete_question', 'qz_approve_question', 'qz_unapprove_question', 'qz_question_problems']) {
      await expectBlocked(a.rpc(fn, { p_id: questionId }), '42501');
    }
  });
});

describe('시작한 뒤(R-APP-4, A-18)', () => {
  test('저장·고치기·삭제·승인·승인 취소 모두 QZ_STARTED', async () => {
    const contestId = await contestWithSource();
    const draft = await saveQuestion(question(contestId));
    const approved = await saveQuestion(question(contestId, { p_correct: 2 }));
    await rpc('setterA', 'qz_approve_question', { p_id: approved });
    await openNow(contestId);

    await expectQzError(rpc('setterA', 'qz_save_question', question(contestId)), 'QZ_STARTED');
    await expectQzError(rpc('setterA', 'qz_save_question', question(contestId, { p_question_id: approved, p_correct: 3 })), 'QZ_STARTED');
    await expectQzError(rpc('setterA', 'qz_delete_question', { p_id: draft }), 'QZ_STARTED');
    await expectQzError(rpc('setterA', 'qz_approve_question', { p_id: draft }), 'QZ_STARTED');
    await expectQzError(rpc('setterA', 'qz_unapprove_question', { p_id: approved }), 'QZ_STARTED');
    assert.equal(await isApproved(approved), true);
    assert.equal(await isApproved(draft), false);
  });
});

describe('자료를 바꾸면(Task 4 보안 검토)', () => {
  test('같은 자료를 다시 저장하면 승인이 그대로이고, 근거가 사라진 문항만 승인이 풀린다', async () => {
    const contestId = await contestWithSource();
    const keeps = await saveQuestion(question(contestId, { p_body: '한라산은 어떤 산인가?', p_evidence: '한라산은 남한에서 가장 높은 산이다.' }));
    const loses = await saveQuestion(question(contestId));
    for (const id of [keeps, loses]) {
      const { error } = await rpc('setterA', 'qz_approve_question', { p_id: id });
      assert.equal(error, null, error?.message);
    }

    await rpc('setterA', 'qz_save_source', { p_contest_id: contestId, p_text: SOURCE });
    assert.equal(await isApproved(keeps), true, '같은 자료: keeps');
    assert.equal(await isApproved(loses), true, '같은 자료: loses');

    const { error } = await rpc('setterA', 'qz_save_source', {
      p_contest_id: contestId,
      p_text: '한라산은 남한에서 가장 높은 산이다.\n높이는 1950미터이다.',
    });
    assert.equal(error, null, error?.message);
    assert.equal(await isApproved(keeps), true, '바뀐 자료: 근거가 남은 문항');
    assert.equal(await isApproved(loses), false, '바뀐 자료: 근거가 사라진 문항');

    // 자료를 비우면 남은 승인도 모두 풀린다
    await rpc('setterA', 'qz_save_source', { p_contest_id: contestId, p_text: '' });
    assert.equal(await isApproved(keeps), false, '빈 자료: 모든 승인 문항');
  });
});

describe('시험 도우미 addApprovedQuestions', () => {
  test('승인 문항 5개를 만든다', async () => {
    const contestId = await makeContest('setterA');
    const ids = await addApprovedQuestions('setterA', contestId, 5);
    assert.equal(ids.length, 5);
    for (const id of ids) assert.equal(await isApproved(id), true);
  });
});
