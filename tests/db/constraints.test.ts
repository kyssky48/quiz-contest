// 생성: 2026-12-08 22:31 (KST)
// Task 3: 테이블 check 제약(스키마 검사).
// 주의: 이 파일은 secret 키(admin)로 이상한 값을 직접 넣어 「제약이 거절하는가」를 본다.
//       RLS를 거치지 않으므로 「publishable 키 요청이 막힌다」의 증거가 아니다. 그 증거는 tables.test.ts다.
//       제약은 Task 4~6의 DB 함수가 실수했을 때 잡는 2차 방어선이다.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { admin, deleteContestsTitled } from './helpers.ts';
import { ensureAccounts } from './setup-accounts.ts';
import type { TestUser } from './helpers.ts';

const FIXTURE_TITLE = '시험용 제약 검사';
// 제목 제약 시험에 쓰는 값. 제약이 없을 때 들어가 버린 행도 after에서 지운다
const BAD_TITLES = ['가'.repeat(101), '　\t'];
const CHECK_VIOLATION = '23514';

let ids = {} as Record<TestUser, string>;
let contestId = '';

const QUESTION_IDS = [1, 2, 3, 4, 5].map((n) => `00000000-0000-4000-8000-00000000000${n}`);
const CHOICE_ORDERS = Object.fromEntries(QUESTION_IDS.map((id) => [id, [1, 2, 3, 4]]));

async function expectCheckViolation(p: PromiseLike<{ error: { code?: string; message: string } | null }>) {
  const { error } = await p;
  assert.ok(error, '제약에 걸려야 하는데 들어감');
  assert.equal(error.code, CHECK_VIOLATION, `check 위반(23514)이 아님: ${error.code} ${error.message}`);
}

async function expectOk(p: PromiseLike<{ error: { message: string } | null }>) {
  const { error } = await p;
  assert.equal(error, null, `들어가야 하는데 거절됨: ${error?.message}`);
}

before(async () => {
  ids = await ensureAccounts();
  await deleteContestsTitled(FIXTURE_TITLE);
  const { data, error } = await admin()
    .from('qz_contests')
    .insert({
      setter_id: ids.setterA,
      title: FIXTURE_TITLE,
      starts_at: new Date(Date.now() + 60 * 60_000).toISOString(),
      ends_at: new Date(Date.now() + 2 * 60 * 60_000).toISOString(),
    })
    .select('id')
    .single();
  if (error) throw new Error(`준비: 대회 넣기 실패 ${error.message}`);
  contestId = data.id;
});

after(async () => {
  for (const title of [FIXTURE_TITLE, ...BAD_TITLES]) await deleteContestsTitled(title);
  // 프로필 이름 시험이 바꾼 값이 있으면 되돌린다
  await ensureAccounts();
});

// 앞뒤 공백, 탭·줄바꿈, 전각 공백(U+3000), NBSP, 폭 없는 공백
const INVISIBLE = [' ', '\t', '\n\r', '　', ' ', '​'];

describe('글 열: 원래 값의 길이 제한과 보이는 글자', () => {
  const setName = (name: string) => admin().from('qz_profiles').update({ display_name: name }).eq('user_id', ids.playerC);

  test('표시 이름 30자는 들어가고 31자는 거절', async () => {
    await expectOk(setName('가'.repeat(30)));
    await expectCheckViolation(setName('가'.repeat(31)));
  });

  test('표시 이름 뒤에 공백을 붙여 30자를 넘기면 거절', async () => {
    await expectCheckViolation(setName('a' + ' '.repeat(1000)));
  });

  for (const s of INVISIBLE) {
    test(`보이지 않는 글자만 있는 표시 이름 거절: ${JSON.stringify(s)}`, async () => {
      await expectCheckViolation(setName(s));
    });
  }

  const insertContest = (title: string) =>
    admin().from('qz_contests').insert({
      setter_id: ids.setterA,
      title,
      starts_at: new Date(Date.now() + 60 * 60_000).toISOString(),
      ends_at: new Date(Date.now() + 2 * 60 * 60_000).toISOString(),
    });

  test('대회 제목 101자, 보이지 않는 글자만 있는 제목은 거절', async () => {
    for (const title of BAD_TITLES) await expectCheckViolation(insertContest(title));
  });

  test('자료 20,001자는 거절', async () => {
    await expectCheckViolation(
      admin().from('qz_contest_sources').insert({ contest_id: contestId, source_text: '가'.repeat(20001) }),
    );
  });
});

describe('문항: 본문과 선택지', () => {
  const insertQuestion = (body: string, choices: unknown) =>
    admin().from('qz_questions').insert({ contest_id: contestId, body, choices, correct_choice: 1 });

  test('정상 문항은 들어간다(대조군)', async () => {
    await expectOk(insertQuestion('정상 문항', ['가', '나', '다', '라']));
  });

  test('빈 배열 선택지는 거절', async () => {
    await expectCheckViolation(insertQuestion('문항', []));
  });

  test('선택지 3개, 5개는 거절', async () => {
    await expectCheckViolation(insertQuestion('문항', ['가', '나', '다']));
    await expectCheckViolation(insertQuestion('문항', ['가', '나', '다', '라', '마']));
  });

  test('null 선택지, 보이지 않는 글자만 있는 선택지, 201자 선택지는 거절', async () => {
    await expectCheckViolation(insertQuestion('문항', ['가', '나', '다', null]));
    await expectCheckViolation(insertQuestion('문항', ['가', '나', '다', '　']));
    await expectCheckViolation(insertQuestion('문항', ['가', '나', '다', '라'.repeat(201)]));
  });

  test('보이지 않는 글자만 있는 본문, 501자 본문은 거절', async () => {
    await expectCheckViolation(insertQuestion('\n\t　', ['가', '나', '다', '라']));
    await expectCheckViolation(insertQuestion('가'.repeat(501), ['가', '나', '다', '라']));
  });
});

describe('응시: 행 안의 정합성', () => {
  const started = new Date(Date.now() - 10 * 60_000);
  const insertAttempt = (fields: Record<string, unknown>) =>
    admin()
      .from('qz_attempts')
      .insert({
        contest_id: contestId,
        player_id: ids.playerB,
        started_at: started.toISOString(),
        question_order: QUESTION_IDS,
        choice_orders: CHOICE_ORDERS,
        ...fields,
      })
      .select('id');

  test('지각 제출(0점)은 들어간다(대조군)', async () => {
    const r = await insertAttempt({ submitted_at: new Date().toISOString(), score: 0, is_late: true });
    assert.equal(r.error, null, r.error?.message);
    await admin().from('qz_attempts').delete().eq('id', r.data![0].id);
  });

  test('지각인데 점수가 0이 아니면 거절', async () => {
    await expectCheckViolation(insertAttempt({ submitted_at: new Date().toISOString(), score: 3, is_late: true }));
  });

  test('제출하지 않았는데 지각이면 거절', async () => {
    await expectCheckViolation(insertAttempt({ is_late: true }));
  });

  test('제출 시각이 시작 시각보다 이르면 거절', async () => {
    const before = new Date(started.getTime() - 60_000).toISOString();
    await expectCheckViolation(insertAttempt({ submitted_at: before, score: 1 }));
  });

  test('점수가 문항 수보다 크면 거절', async () => {
    await expectCheckViolation(insertAttempt({ submitted_at: new Date().toISOString(), score: 6 }));
  });

  test('문항 순서가 4개나 21개면 거절', async () => {
    await expectCheckViolation(insertAttempt({ question_order: QUESTION_IDS.slice(0, 4) }));
    const many = Array.from({ length: 21 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`);
    await expectCheckViolation(insertAttempt({ question_order: many }));
  });

  test('선택지 순서(choice_orders)가 객체가 아니면 거절', async () => {
    await expectCheckViolation(insertAttempt({ choice_orders: [] }));
  });
});
