// 생성: 2026-12-10 17:02 (KST)
// R-CON-5, 공고 2.6.10항: 시각 칸의 값은 한국 시각으로 읽는다. 서버 시간대(UTC, Asia/Seoul)와 상관없이 같아야 한다.
// 두 시간대로 돌린다: $env:TZ='UTC'; npm run test:unit  /  $env:TZ='Asia/Seoul'; npm run test:unit
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { contestStatus, formatKst, parseKstInput } from '../../lib/time.ts';

describe('contestStatus', () => {
  const s = '2026-12-15T00:00:00Z';
  const e = '2026-12-15T01:00:00Z';
  test('시작 전·진행 중·끝남(시작 시각 포함, 종료 시각부터 끝남)', () => {
    assert.equal(contestStatus(s, e, new Date('2026-12-14T23:59:59Z')), '시작 전');
    assert.equal(contestStatus(s, e, new Date(s)), '진행 중');
    assert.equal(contestStatus(s, e, new Date('2026-12-15T00:59:59Z')), '진행 중');
    assert.equal(contestStatus(s, e, new Date(e)), '끝남');
  });
});

describe('parseKstInput', () => {
  test('datetime-local 형식(시간대 없음)은 한국 시각', () => {
    assert.equal(parseKstInput('2026-12-15T09:00').toISOString(), '2026-12-15T00:00:00.000Z');
    assert.equal(parseKstInput('2026-12-15T09:00:30').toISOString(), '2026-12-15T00:00:30.000Z');
    // 한국 시각 자정 이전은 UTC로 전날
    assert.equal(parseKstInput('2026-12-15T08:59').toISOString(), '2026-12-14T23:59:00.000Z');
  });

  test('시간대가 있으면 그 시간대로', () => {
    assert.equal(parseKstInput('2026-12-15T09:00:00+09:00').toISOString(), '2026-12-15T00:00:00.000Z');
    assert.equal(parseKstInput('2026-12-15T00:00:00Z').toISOString(), '2026-12-15T00:00:00.000Z');
    assert.equal(parseKstInput('2026-12-15T01:30:00+01:30').toISOString(), '2026-12-15T00:00:00.000Z');
    assert.equal(parseKstInput('2026-12-14T19:00:00-05:00').toISOString(), '2026-12-15T00:00:00.000Z');
  });

  test('앞뒤 공백은 무시', () => {
    assert.equal(parseKstInput(' 2026-12-15T09:00 ').toISOString(), '2026-12-15T00:00:00.000Z');
  });

  test('형식이 틀리면 QZ_INVALID', () => {
    for (const bad of [
      '',
      '   ',
      '12/15 09:00',
      '2026-12-15',
      '2026-12-15T9:00',
      '2026-02-30T09:00',
      '2026-13-01T09:00',
      '2026-12-15T24:00',
      '2026-12-15T09:60',
      '2026-12-15T09:00:60',
      '2026-12-15T09:00+15:00',
      '2026-12-15T09:00+0900',
      'not a date',
    ]) {
      assert.throws(() => parseKstInput(bad), /QZ_INVALID/, JSON.stringify(bad));
    }
  });
});

describe('formatKst', () => {
  test('한국 시각 「YYYY-MM-DD HH:mm」', () => {
    assert.equal(formatKst('2026-12-15T00:00:00Z'), '2026-12-15 09:00');
    assert.equal(formatKst(new Date('2026-12-14T15:00:00Z')), '2026-12-15 00:00');
    assert.equal(formatKst('2026-12-15T09:00:00+09:00'), '2026-12-15 09:00');
  });

  test('읽고 다시 쓰면 같다', () => {
    assert.equal(formatKst(parseKstInput('2026-12-31T23:59')), '2026-12-31 23:59');
  });
});
