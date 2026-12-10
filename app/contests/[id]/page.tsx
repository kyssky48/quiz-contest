// 생성: 2026-12-10 17:02 (KST)
// 대회 화면(DESIGN 5.2절). 공개 정보, 출제자 구역(Task 10), 응시자 구역·내 답안·순위표(Task 12).
// 응시 시작 단추, 내 답안, 순위표를 모두 이 화면에 두므로 my-answers-link, leaderboard-link는 두지 않는다
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Leaderboard from '../../../components/Leaderboard.tsx';
import MyAnswers from '../../../components/MyAnswers.tsx';
import PlayerPanel, { type PlayerMode } from '../../../components/PlayerPanel.tsx';
import SetterPanel from '../../../components/SetterPanel.tsx';
import { getLeaderboard, getMyResult } from '../../../lib/attempts.ts';
import { getViewer } from '../../../lib/auth.ts';
import { getContestOverview } from '../../../lib/contests.ts';
import { getSetterData } from '../../../lib/setter.ts';
import { contestStatus, formatKst } from '../../../lib/time.ts';
import type { ContestOverview } from '../../../lib/types.ts';

// 이 화면의 서버 액션 실행 시간 상한(초). AI 초안이 오픈라우터를 최대 90초 기다린다(DESIGN 5.6절, Vercel Hobby 상한 300초)
export const maxDuration = 120;

// 응시자 구역에 무엇을 보일지. 시각은 모두 DB 시각(server_now) 기준. DB 함수(qz_start_attempt)가 다시 검사한다
function playerMode(c: ContestOverview): PlayerMode {
  if (c.my_attempt) return c.my_attempt.status === 'in_progress' ? 'resume' : 'done';
  const status = contestStatus(c.starts_at, c.ends_at, new Date(c.server_now));
  if (status === '시작 전') return 'not_open';
  if (status === '끝남') return 'ended';
  if (c.approved_count < 5 || c.approved_count > 20) return 'bad_count';
  return 'start';
}

export default async function ContestPage({ params }: PageProps<'/contests/[id]'>) {
  const { id } = await params;
  const [contest, viewer] = await Promise.all([getContestOverview(id), getViewer()]);
  if (!contest) {
    notFound();
  }
  // 출제자 구역은 그 대회의 출제자에게만. 시작 여부는 DB 시각(server_now)으로 정한다(R-APP-4, R-CON-7)
  const editable = new Date(contest.server_now).getTime() < new Date(contest.starts_at).getTime();
  const isPlayer = viewer?.role === 'player';
  const mode = isPlayer ? playerMode(contest) : null;
  const [setterData, myResult, leaderboard] = await Promise.all([
    contest.is_setter ? getSetterData(contest.id) : null,
    mode === 'done' ? getMyResult(contest.id) : null,
    getLeaderboard(contest.id),
  ]);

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
      {mode && (
        <PlayerPanel contestId={contest.id} mode={mode}>
          {myResult && myResult.status !== 'in_progress' && <MyAnswers result={myResult} revealAt={contest.reveal_at} />}
        </PlayerPanel>
      )}
      {!viewer && (
        <p>
          응시하려면 <Link href="/">첫 화면</Link>에서 응시자 계정으로 로그인하세요.
        </p>
      )}
      <Leaderboard rows={leaderboard} />
    </section>
  );
}
