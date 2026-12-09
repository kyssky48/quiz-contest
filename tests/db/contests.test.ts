// 생성: 2026-12-08 22:49 (KST)
// Task 4: 역할 선택과 대회 함수. 검사 요청은 publishable 키(anon, signedIn)로 보낸다.
// secret 키(admin)는 준비(시각 옮기기, 응시 행 만들기)에만 쓴다. DESIGN 4.3절, PRD R-ROLE, R-CON, A-06·07·16~18·20
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  admin,
  anon,
  deleteTestContests,
  expectBlocked,
  expectQzError,
  makeContest,
  openNow,
  signedIn,
  userId,
} from './helpers.ts';
import { ensureAccounts } from './setup-accounts.ts';

const MIN = 60_000;
const future = (min: number) => new Date(Date.now() + min * MIN);
const iso = (d: Date) => d.toISOString();

function createArgs(startsAt: Date, endsAt: Date, title = '시험용 대회') {
  return { p_title: title, p_starts_at: iso(startsAt), p_ends_at: iso(endsAt) };
}

// 공백 목록에 없던 「보이지 않는 글자」(보안 검토 2026-12-08에서 재현): 한글 채움 문자, 점자 공백,
// 폭 없는 연결자, 단어 연결자, 방향 바꿈 문자
// Task 5 보안 검토(2026-12-09)에서 더함: 소프트 하이픈, 결합 자소 연결 방지자, 이체자 선택자, 태그 문자
const INVISIBLE = ['ㅤ', 'ᅟ', 'ᅠ', 'ﾠ', '⠀', '‌', '‍', '⁠', '‮', '­', '͏', '️', '\u{e0020}'];
// 이름 가운데에 든 방향 제어 문자(글자 순서를 뒤집어 보이게 함). U+061C(아랍 글자 표시)는 Task 5 보안 검토에서 더함
const BIDI_INSIDE = ['가‮나', '가⁦나', '가‏나', '가؜나'];

// 6분 미만, 24시간 초과
const BAD_LENGTHS_MS = [6 * MIN - 1000, 24 * 60 * MIN + 1000];

before(async () => {
  await ensureAccounts();
  await deleteTestContests();
});

after(async () => {
  await deleteTestContests();
  await ensureAccounts(); // noRole의 프로필을 다시 지운다
});

describe('대회 개최: 역할(R-CON-1, A-16)', () => {
  test('외부인은 qz_create_contest를 부를 수 없다(42501)', async () => {
    await expectBlocked(anon().rpc('qz_create_contest', createArgs(future(10), future(70))), '42501');
  });

  test('프로필이 없는 사용자(noRole)는 개최하지 못한다', async () => {
    const c = await signedIn('noRole');
    await expectQzError(c.rpc('qz_create_contest', createArgs(future(10), future(70))), 'QZ_ROLE');
  });

  test('응시자(playerA)는 개최하지 못한다', async () => {
    const c = await signedIn('playerA');
    await expectQzError(c.rpc('qz_create_contest', createArgs(future(10), future(70))), 'QZ_ROLE');
  });

  test('setter_id를 인자로 끼워 넣으면 함수를 찾지 못해 거절(PGRST202)', async () => {
    const c = await signedIn('setterA');
    await expectBlocked(
      c.rpc('qz_create_contest', { ...createArgs(future(10), future(70)), p_setter_id: await userId('setterB') }),
      'PGRST202',
    );
  });

  test('출제자가 개최하면 setter_id는 부른 사람이고, 제목 앞뒤 공백은 지워진다', async () => {
    const c = await signedIn('setterA');
    const { data: id, error } = await c.rpc('qz_create_contest', createArgs(future(10), future(70), '　 시험용 대회\t'));
    assert.equal(error, null, error?.message);
    const { data } = await anon().from('qz_contests').select('setter_id, title').eq('id', id).single();
    assert.deepEqual(data, { setter_id: await userId('setterA'), title: '시험용 대회' });
  });
});

describe('대회 개최: 시각과 제목(R-CON-3·4, A-20)', () => {
  test('시작 시각이 과거(1분 전)이면 QZ_TIME', async () => {
    const c = await signedIn('setterA');
    await expectQzError(c.rpc('qz_create_contest', createArgs(future(-1), future(59))), 'QZ_TIME');
  });

  test('길이 정확히 6분과 정확히 24시간은 저장된다', async () => {
    const c = await signedIn('setterA');
    const s = future(10);
    for (const lengthMs of [6 * MIN, 24 * 60 * MIN]) {
      const { error } = await c.rpc('qz_create_contest', createArgs(s, new Date(s.getTime() + lengthMs)));
      assert.equal(error, null, `${lengthMs / MIN}분: ${error?.message}`);
    }
  });

  test('길이 5분 59초와 24시간 1초는 QZ_TIME', async () => {
    const c = await signedIn('setterA');
    const s = future(10);
    for (const lengthMs of BAD_LENGTHS_MS) {
      await expectQzError(c.rpc('qz_create_contest', createArgs(s, new Date(s.getTime() + lengthMs))), 'QZ_TIME');
    }
  });

  test("'infinity' 시각은 거절", async () => {
    const c = await signedIn('setterA');
    for (const args of [
      { p_title: '시험용 대회', p_starts_at: 'infinity', p_ends_at: 'infinity' },
      { p_title: '시험용 대회', p_starts_at: iso(future(10)), p_ends_at: 'infinity' },
    ]) {
      const { error, data } = await c.rpc('qz_create_contest', args);
      assert.ok(error, `거절돼야 하는데 성공함: ${JSON.stringify(data)}`);
    }
  });

  test('시각이 비어 있으면 QZ_INVALID', async () => {
    const c = await signedIn('setterA');
    await expectQzError(
      c.rpc('qz_create_contest', { p_title: '시험용 대회', p_starts_at: null, p_ends_at: iso(future(70)) }),
      'QZ_INVALID',
    );
  });

  test('제목이 보이지 않는 글자뿐이거나 101자이면 QZ_INVALID', async () => {
    const c = await signedIn('setterA');
    for (const title of ['　 \t', '가'.repeat(101)]) {
      await expectQzError(c.rpc('qz_create_contest', createArgs(future(10), future(70), title)), 'QZ_INVALID');
    }
  });

  test('제목이 그 밖의 보이지 않는 글자뿐이거나, 가운데에 방향 제어 문자가 있으면 QZ_INVALID', async () => {
    const c = await signedIn('setterA');
    for (const title of [...INVISIBLE, ...BIDI_INSIDE]) {
      await expectQzError(c.rpc('qz_create_contest', createArgs(future(10), future(70), title)), 'QZ_INVALID');
    }
  });
});

describe('대회 수정(R-CON-7, A-17·18)', () => {
  test('주인은 시작 전에 고칠 수 있다', async () => {
    const id = await makeContest('setterA');
    const c = await signedIn('setterA');
    const s = future(20);
    const e = future(50);
    const { error } = await c.rpc('qz_update_contest', { p_id: id, ...createArgs(s, e, '고친 제목') });
    assert.equal(error, null, error?.message);
    const { data } = await anon().from('qz_contests').select('title, starts_at, ends_at').eq('id', id).single();
    assert.equal(data?.title, '고친 제목');
    assert.equal(Date.parse(data!.starts_at), s.getTime());
    assert.equal(Date.parse(data!.ends_at), e.getTime());
  });

  test('다른 출제자, 응시자, 프로필 없는 사용자가 고치면 QZ_NOT_OWNER, 외부인은 42501', async () => {
    const id = await makeContest('setterA');
    const args = { p_id: id, ...createArgs(future(20), future(50)) };
    for (const user of ['setterB', 'playerA', 'noRole'] as const) {
      await expectQzError((await signedIn(user)).rpc('qz_update_contest', args), 'QZ_NOT_OWNER');
    }
    await expectBlocked(anon().rpc('qz_update_contest', args), '42501');
  });

  test('고칠 때도 길이(5분 59초, 24시간 1초)와 제목 규칙을 지킨다', async () => {
    const id = await makeContest('setterA');
    const c = await signedIn('setterA');
    const s = future(20);
    for (const lengthMs of BAD_LENGTHS_MS) {
      await expectQzError(
        c.rpc('qz_update_contest', { p_id: id, ...createArgs(s, new Date(s.getTime() + lengthMs)) }),
        'QZ_TIME',
      );
    }
    for (const title of ['　', '가'.repeat(101), 'ㅤ', '가‮나']) {
      await expectQzError(c.rpc('qz_update_contest', { p_id: id, ...createArgs(future(20), future(50), title) }), 'QZ_INVALID');
    }
  });

  test('시작한 뒤에는 주인도 고치지 못한다(QZ_STARTED)', async () => {
    const id = await makeContest('setterA');
    await openNow(id);
    const c = await signedIn('setterA');
    await expectQzError(c.rpc('qz_update_contest', { p_id: id, ...createArgs(future(20), future(50)) }), 'QZ_STARTED');
  });

  test('고칠 때도 시각 규칙을 지킨다(과거 시작 → QZ_TIME)', async () => {
    const id = await makeContest('setterA');
    const c = await signedIn('setterA');
    await expectQzError(c.rpc('qz_update_contest', { p_id: id, ...createArgs(future(-1), future(59)) }), 'QZ_TIME');
  });

  test('없는 대회와 null id는 QZ_NOT_FOUND', async () => {
    const c = await signedIn('setterA');
    for (const pid of [crypto.randomUUID(), null]) {
      await expectQzError(c.rpc('qz_update_contest', { p_id: pid, ...createArgs(future(20), future(50)) }), 'QZ_NOT_FOUND');
    }
  });
});

describe('자료 저장(R-Q-4·7, A-17·18·32)', () => {
  test('주인이 저장하면 주인만 읽고, 응시자와 다른 출제자는 0행', async () => {
    const id = await makeContest('setterA');
    const { error } = await (await signedIn('setterA')).rpc('qz_save_source', { p_contest_id: id, p_text: '첫 자료' });
    assert.equal(error, null, error?.message);
    // 다시 저장하면 덮어쓴다
    const { error: e2 } = await (await signedIn('setterA')).rpc('qz_save_source', { p_contest_id: id, p_text: '고친 자료' });
    assert.equal(e2, null, e2?.message);

    const read = async (user: 'setterA' | 'setterB' | 'playerA') =>
      (await (await signedIn(user)).from('qz_contest_sources').select('source_text').eq('contest_id', id)).data;
    assert.deepEqual(await read('setterA'), [{ source_text: '고친 자료' }]);
    assert.deepEqual(await read('setterB'), []);
    assert.deepEqual(await read('playerA'), []);
  });

  test('빈 자료도 저장된다', async () => {
    const id = await makeContest('setterA');
    const { error } = await (await signedIn('setterA')).rpc('qz_save_source', { p_contest_id: id, p_text: '' });
    assert.equal(error, null, error?.message);
  });

  test('다른 출제자와 응시자는 QZ_NOT_OWNER, 외부인은 42501', async () => {
    const id = await makeContest('setterA');
    for (const user of ['setterB', 'playerA'] as const) {
      await expectQzError((await signedIn(user)).rpc('qz_save_source', { p_contest_id: id, p_text: '남의 자료' }), 'QZ_NOT_OWNER');
    }
    await expectBlocked(anon().rpc('qz_save_source', { p_contest_id: id, p_text: '외부인 자료' }), '42501');
  });

  test('정확히 20,000자는 저장되고, 20,001자와 null은 QZ_INVALID', async () => {
    const id = await makeContest('setterA');
    const c = await signedIn('setterA');
    const { error } = await c.rpc('qz_save_source', { p_contest_id: id, p_text: '가'.repeat(20000) });
    assert.equal(error, null, error?.message);
    await expectQzError(c.rpc('qz_save_source', { p_contest_id: id, p_text: '가'.repeat(20001) }), 'QZ_INVALID');
    await expectQzError(c.rpc('qz_save_source', { p_contest_id: id, p_text: null }), 'QZ_INVALID');
  });

  test('없는 대회는 QZ_NOT_FOUND', async () => {
    await expectQzError(
      (await signedIn('setterA')).rpc('qz_save_source', { p_contest_id: crypto.randomUUID(), p_text: '자료' }),
      'QZ_NOT_FOUND',
    );
  });

  test('시작한 뒤에는 QZ_STARTED', async () => {
    const id = await makeContest('setterA');
    await openNow(id);
    await expectQzError((await signedIn('setterA')).rpc('qz_save_source', { p_contest_id: id, p_text: '늦은 자료' }), 'QZ_STARTED');
  });
});

describe('대회 개요 qz_contest_overview(R-CON-6, R-ATT-1)', () => {
  test('외부인: 대회 정보, is_setter = false, my_attempt = null', async () => {
    const id = await makeContest('setterA', 10, 60, '개요 시험');
    const { data, error } = await anon().rpc('qz_contest_overview', { p_contest_id: id });
    assert.equal(error, null, error?.message);
    assert.deepEqual(Object.keys(data).sort(), [
      'approved_count', 'ends_at', 'id', 'is_setter', 'my_attempt', 'reveal_at', 'server_now', 'setter_name', 'starts_at', 'title',
    ]);
    assert.equal(data.id, id);
    assert.equal(data.title, '개요 시험');
    assert.equal(data.setter_name, '시험출제자A');
    assert.equal(data.approved_count, 0);
    assert.equal(data.is_setter, false);
    assert.equal(data.my_attempt, null);
    assert.equal(Date.parse(data.reveal_at) - Date.parse(data.ends_at), 5 * MIN);
    assert.ok(Math.abs(Date.parse(data.server_now) - Date.now()) < 5 * MIN, '서버 시각이 크게 다름');
  });

  test('그 대회의 출제자: is_setter = true', async () => {
    const id = await makeContest('setterA');
    const { data } = await (await signedIn('setterA')).rpc('qz_contest_overview', { p_contest_id: id });
    assert.equal(data.is_setter, true);
    const { data: other } = await (await signedIn('setterB')).rpc('qz_contest_overview', { p_contest_id: id });
    assert.equal(other.is_setter, false);
  });

  test('응시자의 my_attempt: 진행 중 → 제출 → 지각', async () => {
    const id = await makeContest('setterA');
    await openNow(id);
    const qids = Array.from({ length: 5 }, () => crypto.randomUUID());
    // 시작 시각을 2분 전으로 두어, PC 시계가 DB보다 조금 늦어도 제출 시각이 시작보다 이르지 않게 한다
    const { data: attempt, error } = await admin()
      .from('qz_attempts')
      .insert({
        contest_id: id,
        player_id: await userId('playerA'),
        started_at: new Date(Date.now() - 2 * MIN).toISOString(),
        question_order: qids,
        choice_orders: Object.fromEntries(qids.map((q) => [q, [1, 2, 3, 4]])),
      })
      .select('id')
      .single();
    if (error) throw new Error(`준비: 응시 넣기 실패 ${error.message}`);

    const overview = async () =>
      (await (await signedIn('playerA')).rpc('qz_contest_overview', { p_contest_id: id })).data.my_attempt;
    const prepare = async (fields: Record<string, unknown>) => {
      const { error: e } = await admin().from('qz_attempts').update(fields).eq('id', attempt.id);
      if (e) throw new Error(`준비: 응시 고치기 실패 ${e.message}`);
    };
    assert.deepEqual(await overview(), { id: attempt.id, status: 'in_progress' });

    await prepare({ submitted_at: new Date().toISOString(), score: 3 });
    assert.deepEqual(await overview(), { id: attempt.id, status: 'submitted' });

    await prepare({ score: 0, is_late: true });
    assert.deepEqual(await overview(), { id: attempt.id, status: 'late' });

    // 남의 응시는 보이지 않는다
    const { data } = await (await signedIn('playerB')).rpc('qz_contest_overview', { p_contest_id: id });
    assert.equal(data.my_attempt, null);
  });

  test('approved_count는 승인 문항만 세고, 로그인한 응시자에게도 정답·자료 키가 없다', async () => {
    const id = await makeContest('setterA');
    const { error } = await admin()
      .from('qz_questions')
      .insert([
        { contest_id: id, body: '승인 문항', choices: ['가', '나', '다', '라'], correct_choice: 1, approved: true },
        // 여러 행을 한 번에 넣을 때 빠진 열은 null로 보내지므로 approved를 직접 적는다
        { contest_id: id, body: '초안 문항', choices: ['가', '나', '다', '라'], correct_choice: 2, approved: false },
      ]);
    if (error) throw new Error(`준비: 문항 넣기 실패 ${error.message}`);
    const { data } = await (await signedIn('playerA')).rpc('qz_contest_overview', { p_contest_id: id });
    assert.equal(data.approved_count, 1);
    assert.deepEqual(Object.keys(data).sort(), [
      'approved_count', 'ends_at', 'id', 'is_setter', 'my_attempt', 'reveal_at', 'server_now', 'setter_name', 'starts_at', 'title',
    ]);
  });

  test('없는 대회는 QZ_NOT_FOUND', async () => {
    await expectQzError(anon().rpc('qz_contest_overview', { p_contest_id: crypto.randomUUID() }), 'QZ_NOT_FOUND');
  });
});

describe('내부 도우미 qz_private', () => {
  test('외부인도 로그인한 사용자도 부를 수 없다', async () => {
    for (const c of [anon(), await signedIn('setterA')]) {
      const { error, data } = await c.schema('qz_private').rpc('trim_space', { p: ' x ' });
      assert.ok(error, `거절돼야 하는데 성공함: ${JSON.stringify(data)}`);
    }
  });
});

describe('역할 선택 qz_choose_role(R-ROLE-2·3·5, A-06·07)', () => {
  test('외부인은 부를 수 없다(42501)', async () => {
    await expectBlocked(anon().rpc('qz_choose_role', { p_role: 'player', p_display_name: '외부인' }), '42501');
  });

  test('잘못된 역할과 이름은 QZ_INVALID', async () => {
    const c = await signedIn('noRole');
    await expectQzError(c.rpc('qz_choose_role', { p_role: 'admin', p_display_name: '새이름' }), 'QZ_INVALID');
    await expectQzError(c.rpc('qz_choose_role', { p_role: 'player', p_display_name: '　 \t' }), 'QZ_INVALID');
    await expectQzError(c.rpc('qz_choose_role', { p_role: 'player', p_display_name: '가'.repeat(31) }), 'QZ_INVALID');
    for (const name of [...INVISIBLE, ...BIDI_INSIDE]) {
      await expectQzError(c.rpc('qz_choose_role', { p_role: 'player', p_display_name: name }), 'QZ_INVALID');
    }
  });

  test('noRole: 동시에 두 번 불러도 하나만 성공(앞뒤 공백 지움), 나머지는 QZ_ALREADY', async () => {
    const c = await signedIn('noRole');
    const results = await Promise.all([
      c.rpc('qz_choose_role', { p_role: 'player', p_display_name: ' 새이름　' }),
      c.rpc('qz_choose_role', { p_role: 'player', p_display_name: ' 새이름　' }),
    ]);
    const ok = results.filter((r) => r.error === null);
    const failed = results.filter((r) => r.error !== null);
    assert.equal(ok.length, 1, JSON.stringify(results.map((r) => r.error)));
    assert.ok(failed[0].error!.message.startsWith('QZ_ALREADY:'), failed[0].error!.message);

    const { data } = await c.from('qz_profiles').select('display_name, role');
    assert.deepEqual(data, [{ display_name: '새이름', role: 'player' }]);
    await expectQzError(c.rpc('qz_choose_role', { p_role: 'setter', p_display_name: '다른이름' }), 'QZ_ALREADY');
  });

  test('이미 응시자인 playerA가 출제자를 고르면 QZ_ALREADY', async () => {
    const c = await signedIn('playerA');
    await expectQzError(c.rpc('qz_choose_role', { p_role: 'setter', p_display_name: '바꿈' }), 'QZ_ALREADY');
  });

  test('playerA가 setterB의 프로필을 직접 고치지 못한다(42501)', async () => {
    const c = await signedIn('playerA');
    await expectBlocked(
      c.from('qz_profiles').update({ display_name: '바꿈', role: 'player' }).eq('user_id', await userId('setterB')).select(),
      '42501',
    );
  });
});
