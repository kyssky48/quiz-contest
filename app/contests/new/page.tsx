// 생성: 2026-12-10 17:02 (KST)
// 대회 개최 화면(DESIGN 5.1절). 출제자만 양식을 본다
import { redirect } from 'next/navigation';
import ContestForm from '../../../components/ContestForm.tsx';
import { getViewer } from '../../../lib/auth.ts';

export default async function NewContestPage() {
  const viewer = await getViewer();
  if (!viewer) {
    redirect('/');
  }
  if (!viewer.role) {
    redirect('/onboarding');
  }

  return (
    <section>
      <h1>대회 개최</h1>
      {viewer.role === 'setter' ? <ContestForm /> : <p>출제자만 대회를 열 수 있습니다. 첫 화면에서 대회 목록을 볼 수 있습니다.</p>}
    </section>
  );
}
