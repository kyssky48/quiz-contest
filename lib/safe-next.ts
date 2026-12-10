// 생성: 2026-12-10 16:40 (KST)
// A-26: 로그인 뒤 돌아갈 주소(next)는 이 앱 안의 상대 경로만 허용한다. 그 밖에는 첫 화면

const BASE = 'http://local.invalid';
// 역슬래시(브라우저가 /로 바꿈)와 제어 문자(브라우저가 지움)는 경로를 다른 사이트로 바꿀 수 있다
const UNSAFE_CHAR = /[\\\u0000-\u001f\u007f]/;

export function safeNextPath(next: string | null | undefined): string {
  if (typeof next !== 'string' || !next.startsWith('/') || next.startsWith('//') || UNSAFE_CHAR.test(next)) {
    return '/';
  }
  // 한 번 풀어서(%2F, %5C) 다시 봐도 상대 경로여야 한다
  let decoded: string;
  try {
    decoded = decodeURIComponent(next);
  } catch {
    return '/';
  }
  if (/^\/[/\\]/.test(decoded) || UNSAFE_CHAR.test(decoded)) {
    return '/';
  }
  if (new URL(next, BASE).origin !== BASE) {
    return '/';
  }
  return next;
}
