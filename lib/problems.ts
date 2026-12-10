// 생성: 2026-12-10 17:15 (KST)
// 승인을 막는 문제(DB의 qz_private.question_problems 코드)의 화면 글. 검사 규칙 자체는 DB 한 곳에만 있다(DESIGN 4.4절)

const LABELS: Record<string, string> = {
  superlative_without_criterion: '최상급 표현(가장, 최초, 최고, 제일, 최대, 최소)이 있는데 판단 기준이 없음',
  evidence_missing: '근거 문장이 없음',
  evidence_too_short: '근거 문장이 너무 짧음(공백 빼고 5자 이상)',
  evidence_not_in_source: '근거 문장이 자료에 그대로 없음',
  evidence_source_missing: '근거의 출처가 없음',
  duplicate_choices: '선택지 4개 가운데 같은 것이 있음',
};

export function problemLabel(code: string): string {
  return LABELS[code] ?? '승인 조건을 지키지 않음';
}
