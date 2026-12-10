// 생성: 2026-12-10 21:34 (KST)
// 응시 화면(DESIGN 5.3절). 응시가 없거나 이미 제출했으면 대회 화면으로 돌려보낸다.
// 제한 시간이나 종료 시각이 지나도 미제출이면 돌려보내지 않고 문항을 그대로 그린다(보충 1번, R-SUB-10)
import { notFound, redirect } from 'next/navigation';
import AttemptForm from '../../../../components/AttemptForm.tsx';
import { getAttemptView } from '../../../../lib/attempts.ts';
import { getViewer } from '../../../../lib/auth.ts';
import { getContestOverview } from '../../../../lib/contests.ts';

export default async function AttemptPage({ params }: PageProps<'/contests/[id]/attempt'>) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect('/');
  if (!viewer.role) redirect('/onboarding');
  const contest = await getContestOverview(id);
  if (!contest) notFound();
  if (!contest.my_attempt || contest.my_attempt.status !== 'in_progress') redirect(`/contests/${id}`);
  const view = await getAttemptView(contest.my_attempt.id);
  if (!view || view.submitted) redirect(`/contests/${id}`);

  return (
    <section>
      <h1>{contest.title}: 응시</h1>
      <AttemptForm key={view.attempt_id} contestId={id} view={view} />
    </section>
  );
}
