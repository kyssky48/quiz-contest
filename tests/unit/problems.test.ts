// 생성: 2026-12-10 17:15 (KST)
// 공고 2.5절 3번: 승인을 막는 문제(qz_question_problems의 코드)를 화면에 한국어로 보인다
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { problemLabel } from '../../lib/problems.ts';
import { toResultMessage } from '../../lib/errors.ts';

describe('problemLabel', () => {
  test('DB의 문제 코드 6개는 모두 한국어 설명이 있다', () => {
    for (const code of [
      'superlative_without_criterion',
      'evidence_missing',
      'evidence_too_short',
      'evidence_not_in_source',
      'evidence_source_missing',
      'duplicate_choices',
    ]) {
      const label = problemLabel(code);
      assert.match(label, /[가-힣]/, code);
      assert.doesNotMatch(label, /_/, code);
    }
  });

  test('주요 설명', () => {
    assert.equal(problemLabel('evidence_not_in_source'), '근거 문장이 자료에 그대로 없음');
    assert.equal(problemLabel('superlative_without_criterion'), '최상급 표현(가장, 최초, 최고, 제일, 최대, 최소)이 있는데 판단 기준이 없음');
  });

  test('모르는 코드는 코드를 그대로 보이지 않는다', () => {
    assert.equal(problemLabel('something_new'), '승인 조건을 지키지 않음');
  });
});

describe('toResultMessage(QZ_PROBLEMS)', () => {
  test('승인 거절의 문제 코드도 한국어로', () => {
    assert.equal(
      toResultMessage({ message: 'QZ_PROBLEMS: evidence_not_in_source, evidence_source_missing' }),
      '막힘: 근거 문장이 자료에 그대로 없음, 근거의 출처가 없음',
    );
  });
});
