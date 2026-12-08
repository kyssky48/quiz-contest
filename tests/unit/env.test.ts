// 생성: 2026-12-08 17:42 (KST)
// PRD R-UI-4: 화면 아래 build-sha는 커밋 번호 앞 7자리
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { buildShaLabel } from '../../lib/env.ts';

describe('buildShaLabel', () => {
  test('커밋 번호는 앞 7자리만 보인다', () => {
    assert.equal(buildShaLabel('a1b2c3d4e5f6'), 'a1b2c3d');
  });
  test('값이 없으면(로컬) local', () => {
    assert.equal(buildShaLabel(undefined), 'local');
    assert.equal(buildShaLabel(''), 'local');
  });
});
