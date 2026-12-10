// 생성: 2026-12-10 20:03 (KST)
// AI 문항 초안(공고 2.5절, DESIGN 5.6절). 오픈라우터 chat/completions를 서버에서 부르고, 응답에서 형식이 맞는 문항만 고른다.
// 키는 서버 환경 변수 OPENROUTER_API_KEY에만 있다(NEXT_PUBLIC_ 아님, R-AI-5). 서버 액션 app/actions/ai.ts만 이 파일을 쓴다

export type Draft = {
  body: string;
  choices: [string, string, string, string];
  correct: 1 | 2 | 3 | 4;
  criterion: string;
  evidence: string;
};

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_MODEL = 'nvidia/nemotron-3.5-super-vl:free';
const MAX_DRAFTS = 10;
/** 오픈라우터를 기다리는 시간. 무료 추론 모델은 20~46초로 들쭉날쭉해 90초로 둔다(화면의 maxDuration은 120초) */
export const AI_TIMEOUT_MS = 90_000;

const SYSTEM_PROMPT = [
  '너는 퀴즈 대회 출제를 돕는다. 사용자가 준 자료만 보고 4지선다 문항 5개를 만든다.',
  '반드시 JSON 배열 하나만 출력한다. 설명 글이나 코드 블록 울타리를 붙이지 않는다.',
  '배열의 각 원소는 {"body": 문제 글, "choices": [선택지 4개], "correct": 정답 번호(1~4의 정수), "criterion": 판단 기준, "evidence": 근거 문장}이다.',
  '규칙:',
  '- evidence는 자료에 있는 문장을 한 글자도 바꾸지 않고 그대로 복사한다.',
  '- 문제나 선택지에 「가장」「최초」「최고」「제일」「최대」「최소」가 들어가면 criterion에 무엇으로 잰 것인지와 언제 기준인지를 적는다. 그렇지 않으면 criterion은 빈 글("")이다.',
  '- 선택지 4개는 서로 달라야 하고, 정답은 자료로 확인할 수 있어야 한다.',
  '- 모든 글은 한국어로 쓴다.',
].join('\n');

/** AI 응답 글에서 형식이 맞는 문항만 고른다. 코드 블록 울타리와 앞뒤 설명 글은 건너뛴다 */
export function parseDrafts(raw: string): Draft[] {
  const items = findArray(raw);
  if (!items) return [];
  const drafts: Draft[] = [];
  for (const item of items) {
    const d = toDraft(item);
    if (d) drafts.push(d);
    if (drafts.length === MAX_DRAFTS) break;
  }
  return drafts;
}

function findArray(raw: string): unknown[] | null {
  const text = raw.replace(/```[a-zA-Z]*\s*/g, '').replace(/```/g, '').trim();
  const candidates = [text];
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start >= 0 && end > start) candidates.push(text.slice(start, end + 1));
  for (const c of candidates) {
    let value: unknown;
    try {
      value = JSON.parse(c);
    } catch {
      continue;
    }
    if (Array.isArray(value)) return value;
    if (value && typeof value === 'object') {
      const inner = Object.values(value).find(Array.isArray);
      if (inner) return inner;
    }
  }
  return null;
}

function toDraft(item: unknown): Draft | null {
  if (!item || typeof item !== 'object') return null;
  const o = item as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : null);
  const body = str(o.body);
  const evidence = str(o.evidence);
  const criterion = o.criterion === undefined || o.criterion === null ? '' : str(o.criterion);
  if (!body || evidence === null || criterion === null) return null;
  if (!Array.isArray(o.choices) || o.choices.length !== 4) return null;
  const choices = o.choices.map(str);
  if (choices.some((c) => !c)) return null;
  const correct = o.correct;
  if (typeof correct !== 'number' || !Number.isInteger(correct) || correct < 1 || correct > 4) return null;
  return {
    body,
    choices: choices as Draft['choices'],
    correct: correct as Draft['correct'],
    criterion,
    evidence,
  };
}

/** 오픈라우터에 자료를 보내고 응답의 본문 글을 돌려준다. 키가 없거나 HTTP 오류, 빈 응답이면 예외 */
export async function requestDrafts(source: string, signal: AbortSignal): Promise<string> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error('OPENROUTER_API_KEY가 없음');
  try {
    return await callOpenRouter(key, source, signal);
  } catch (e) {
    // 오픈라우터는 머리말(200)을 먼저 보내고 본문을 나중에 보내므로, 시간 제한은 본문을 읽는 도중에도 걸린다
    if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) {
      throw new Error('오픈라우터 시간 초과', { cause: e });
    }
    throw e;
  }
}

async function callOpenRouter(key: string, source: string, signal: AbortSignal): Promise<string> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OPENROUTER_MODEL || DEFAULT_MODEL,
      // 추론 모델은 출력 토큰 대부분을 추론에 쓰므로 넉넉히(DESIGN 5.6절)
      max_tokens: 4096,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: `자료:\n${source}` },
      ],
    }),
    signal,
  });
  if (!res.ok) throw new Error(`오픈라우터 HTTP ${res.status}`);
  const text = await res.text(); // 시간 초과는 여기서 그대로 위로 올린다
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('오픈라우터 응답이 JSON이 아님');
  }
  const content = (data as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('오픈라우터 응답에 본문 글이 없음');
  return content;
}
