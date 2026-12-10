// 생성: 2026-12-10 16:40 (KST)
// A-26: 로그인 뒤 돌아갈 주소는 이 앱 안의 상대 경로만 허용한다
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { safeNextPath } from '../../lib/safe-next.ts';

describe('safeNextPath', () => {
  test('이 앱 안의 상대 경로는 그대로', () => {
    assert.equal(safeNextPath('/contests/1'), '/contests/1');
    assert.equal(safeNextPath('/contests/1?tab=a#x'), '/contests/1?tab=a#x');
    assert.equal(safeNextPath('/'), '/');
  });

  test('다른 사이트로 가는 값은 첫 화면으로(A-26)', () => {
    for (const bad of [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      '\\\\evil.example',
      '/%5Cevil.example',
      '/%2F/evil.example',
      'javascript:alert(1)',
      'evil.example',
      ' /contests/1',
      '/\tevil',
      '/\nevil',
      '',
    ]) {
      assert.equal(safeNextPath(bad), '/', JSON.stringify(bad));
    }
  });

  test('값이 없으면 첫 화면으로', () => {
    assert.equal(safeNextPath(null), '/');
    assert.equal(safeNextPath(undefined), '/');
  });
});
