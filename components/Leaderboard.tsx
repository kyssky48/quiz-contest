// 생성: 2026-12-10 21:34 (KST)
// 순위표(공고 2.6.8항, R-LB). 모든 방문자에게 보인다. rank, score, elapsed에는 숫자만 쓴다(단위는 머리 칸에)
import type { LeaderboardRow } from '../lib/types.ts';

export default function Leaderboard({ rows }: { rows: LeaderboardRow[] }) {
  return (
    <section className="leaderboard">
      <h2>순위표</h2>
      {rows.length === 0 ? (
        <p>아직 순위에 오른 응시가 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>순위</th>
              <th>이름</th>
              <th>점수</th>
              <th>걸린 시간(초)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} data-testid="leaderboard-row">
                <td data-testid="rank">{r.rank}</td>
                <td data-testid="name">{r.display_name}</td>
                <td data-testid="score">{r.score}</td>
                <td data-testid="elapsed">{r.elapsed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p>제한 시간(5분) 안에 제출한 응시만 오릅니다. 점수가 높은 순, 같으면 걸린 시간이 짧은 순입니다.</p>
    </section>
  );
}
