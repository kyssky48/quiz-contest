// 생성: 2026-12-10 17:02 (KST)
// 대회 화면(DESIGN 5.2절). 공개 정보와 출제자 구역(Task 10). 응시자 구역과 순위표는 Task 12에서 더한다
import { notFound } from 'next/navigation';
import SetterPanel from '../../../components/SetterPanel.tsx';
import { getContestOverview } from '../../../lib/contests.ts';
import { getSetterData } from '../../../lib/setter.ts';
import { contestStatus, formatKst } from '../../../lib/time.ts';

// 이 화면의 서버 액션 실행 시간 상한(초). AI 초안이 오픈라우터를 최대 90초 기다린다(DESIGN 5.6절, Vercel Hobby 상한 300초)
export const maxDuration = 120;

export default async function ContestPage({ params }: PageProps<'/contests/[id]'>) {
  const { id } = await params;
  const contest = await getContestOverview(id);
  if (!contest) {
    notFound();
  }
  // 출제자 구역은 그 대회의 출제자에게만. 시작 여부는 DB 시각(server_now)으로 정한다(R-APP-4, R-CON-7)
  const setterData = contest.is_setter ? await getSetterData(contest.id) : null;
  const editable = new Date(contest.server_now).getTime() < new Date(contest.starts_at).getTime();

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
      {setterData && <SetterPanel key={contest.id} contestId={contest.id} editable={editable} data={setterData} />}
    </section>
  );
}
