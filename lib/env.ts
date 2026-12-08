// 생성: 2026-12-08 17:42 (KST)
// 공고 2.6.9항: build-sha는 NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA의 앞 7자리
export function buildShaLabel(sha: string | undefined): string {
  return sha ? sha.slice(0, 7) : 'local';
}
