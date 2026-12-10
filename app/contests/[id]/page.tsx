// 생성: 2026-12-10 17:02 (KST)
// 대회 화면(DESIGN 5.2절). Task 9에서는 공개 정보만. 출제자·응시자 구역과 순위표는 Task 10·12에서 더한다
import { notFound } from 'next/navigation';
import { getContestOverview } from '../../../lib/contests.ts';
import { contestStatus, formatKst } from '../../../lib/time.ts';

export default async function ContestPage({ params }: PageProps<'/contests/[id]'>) {
  const { id } = await params;
  const contest = await getContestOverview(id);
  if (!contest) {
    notFound();
  }

  return (
    <section>
      <h1>{contest.title}</h1>
      <p>
        시작 {formatKst(contest.starts_at)} · 종료 {formatKst(contest.ends_at)} (한국 시각)
      </p>
      <p>
        상태: {contestStatus(contest.starts_at, contest.ends_at, new Date(contest.server_now))} · 출제자: {contest.setter_name}
      </p>
      <p>정답 공개: {formatKst(contest.reveal_at)} (종료 시각 + 5분)</p>
    </section>
  );
}
