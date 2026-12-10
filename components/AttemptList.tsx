// 생성: 2026-12-10 17:15 (KST)
// 출제자가 보는 응시 목록(공고 2.6.1·2.6.6항, R-LEAVE-4). 응시마다 화면을 벗어난 횟수(leave-count)
import { formatKst } from '../lib/time.ts';
import type { ContestAttemptRow } from '../lib/types.ts';

function statusText(a: ContestAttemptRow): string {
  if (!a.submitted_at) return '응시 중';
  return a.is_late ? '늦게 냄(0점)' : '냄';
}

export default function AttemptList({ attempts }: { attempts: ContestAttemptRow[] }) {
  return (
    <section className="attempts">
      <h3>응시 목록({attempts.length}명)</h3>
      {attempts.length === 0 ? (
        <p>아직 응시한 사람이 없습니다.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>이름</th>
              <th>시작</th>
              <th>제출</th>
              <th>상태</th>
              <th>점수</th>
              <th>화면 이탈 횟수</th>
            </tr>
          </thead>
          <tbody>
            {attempts.map((a) => (
              <tr key={a.attempt_id}>
                <td>{a.display_name}</td>
                <td>{formatKst(a.started_at)}</td>
                <td>{a.submitted_at ? formatKst(a.submitted_at) : '-'}</td>
                <td>{statusText(a)}</td>
                <td>{a.score ?? '-'}</td>
                <td data-testid="leave-count">{a.leave_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p>화면 이탈 횟수는 응시 화면의 탭을 바꾸거나 창을 떠난 횟수입니다.</p>
    </section>
  );
}
