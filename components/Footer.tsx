// 생성: 2026-12-08 17:42 (KST)
// 모든 화면 아래쪽: 커밋 번호와 제출자(공고 2.6.9항, PRD R-UI-4)
import { buildShaLabel } from '../lib/env.ts';
import { SUBMITTER } from '../lib/submitter.ts';

export default function Footer() {
  return (
    <footer className="site-footer">
      <span data-testid="build-sha">{buildShaLabel(process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA)}</span>
      {' · '}
      <span data-testid="submitter">{SUBMITTER}</span>
    </footer>
  );
}
