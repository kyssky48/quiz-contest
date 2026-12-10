// 생성: 2026-12-10 16:40 (KST)
// 역할 선택 화면(DESIGN 5.1절). 로그인했고 역할이 없는 사용자만
import { redirect } from 'next/navigation';
import RoleForm from '../../components/RoleForm.tsx';
import { getViewer } from '../../lib/auth.ts';

export default async function OnboardingPage() {
  const viewer = await getViewer();
  if (!viewer || viewer.role) {
    redirect('/');
  }

  return (
    <section>
      <h1>역할 선택</h1>
      <RoleForm defaultName={viewer.suggestedName ?? ''} />
    </section>
  );
}
