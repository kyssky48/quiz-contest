// 생성: 2026-12-10 16:40 (KST)
// 공고 2.6.6항, R-UI-3: 거절은 result에 「막힘」으로 시작하는 글. 500 오류 화면이나 원래 오류 글을 내보내지 않는다
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { toResultMessage } from '../../lib/errors.ts';

describe('toResultMessage', () => {
  test('DB 함수의 거절(QZ_코드: 글)은 「막힘: 글」', () => {
    assert.equal(toResultMessage({ message: 'QZ_ALREADY: 이 대회에 이미 응시했음' }), '막힘: 이 대회에 이미 응시했음');
    assert.equal(toResultMessage({ code: 'P0001', message: 'QZ_TIME: 시작 시각은 지금 이후여야 함' }), '막힘: 시작 시각은 지금 이후여야 함');
    assert.equal(toResultMessage(new Error('QZ_INVALID: 시각 형식')), '막힘: 시각 형식');
  });

  test('코드만 있고 글이 비었으면 코드별 기본 글', () => {
    assert.match(toResultMessage({ message: 'QZ_ROLE' }), /^막힘: \S/);
    assert.match(toResultMessage({ message: 'QZ_ROLE:   ' }), /^막힘: \S/);
  });

  test('권한 없음(42501)은 「막힘: 권한이 없음」', () => {
    assert.equal(toResultMessage({ code: '42501', message: 'permission denied for function qz_x' }), '막힘: 권한이 없음');
  });

  test('로그인 실패는 「막힘: 이메일이나 비밀번호가 맞지 않음」', () => {
    assert.equal(
      toResultMessage({ name: 'AuthApiError', code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 }),
      '막힘: 이메일이나 비밀번호가 맞지 않음',
    );
  });

  test('그 밖의 오류는 원래 글을 내보내지 않는다', () => {
    for (const err of [
      new Error('x'),
      { code: '23505', message: 'duplicate key value violates unique constraint "qz_attempts_pkey"' },
      { message: 'TypeError: fetch failed' },
      'string error',
      null,
      undefined,
      42,
    ]) {
      assert.equal(toResultMessage(err), '막힘: 요청을 처리하지 못했습니다', JSON.stringify(err));
    }
  });

  test('글 중간의 QZ_는 코드로 보지 않는다', () => {
    assert.equal(toResultMessage({ message: 'wrapped QZ_ALREADY: x' }), '막힘: 요청을 처리하지 못했습니다');
  });

  test('결과는 언제나 「막힘」으로 시작한다(공고 2.6.6항)', () => {
    for (const err of [{ message: 'QZ_PROBLEMS: evidence_missing' }, { code: '42501' }, new Error('x')]) {
      assert.match(toResultMessage(err), /^막힘/);
    }
  });
});
