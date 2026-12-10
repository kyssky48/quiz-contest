// 생성: 2026-12-10 16:40 (KST)
// 오류 → result 글(공고 2.6.6항). 거절은 모두 「막힘: …」. DB 함수의 거절 글은 이미 한국어라 그대로 쓰고,
// 그 밖의 오류 글(DB 내부 오류, 네트워크)은 화면에 내보내지 않는다

import { problemLabel } from './problems.ts';

const FALLBACK = '막힘: 요청을 처리하지 못했습니다';

// DB 함수가 코드만 보낸 경우의 기본 글
const DEFAULT_TEXT: Record<string, string> = {
  QZ_AUTH: '로그인이 필요함',
  QZ_ROLE: '그 역할로는 할 수 없음',
  QZ_NOT_FOUND: '찾을 수 없음',
  QZ_NOT_OWNER: '자기 것만 할 수 있음',
  QZ_NOT_OPEN: '진행 중인 대회가 아님',
  QZ_ALREADY: '이미 했음',
  QZ_STARTED: '시작한 대회는 바꿀 수 없음',
  QZ_SUBMITTED: '이미 제출했음',
  QZ_TIME: '시각이 규칙에 맞지 않음',
  QZ_QUESTION_COUNT: '승인한 문항이 5~20개인 대회만 응시할 수 있음',
  QZ_PROBLEMS: '승인 조건을 지키지 않았음',
  QZ_INVALID: '입력값이 규칙에 맞지 않음',
};

export function toResultMessage(err: unknown): string {
  if (err === null || typeof err !== 'object') {
    return FALLBACK;
  }
  const { code, message } = err as { code?: unknown; message?: unknown };

  if (code === '42501') {
    return '막힘: 권한이 없음';
  }
  if (code === 'invalid_credentials' || message === 'Invalid login credentials') {
    return '막힘: 이메일이나 비밀번호가 맞지 않음';
  }
  if (typeof message === 'string') {
    const m = /^(QZ_[A-Z_]+)(?::([\s\S]*))?$/.exec(message);
    if (m) {
      let text = (m[2] ?? '').trim();
      // 승인 거절은 문제 코드 목록(예: evidence_missing, duplicate_choices)이라 한국어로 바꾼다
      if (m[1] === 'QZ_PROBLEMS' && text) {
        text = text.split(',').map((code) => problemLabel(code.trim())).join(', ');
      }
      return `막힘: ${text || DEFAULT_TEXT[m[1]] || '규칙에 맞지 않는 요청'}`;
    }
  }
  return FALLBACK;
}
