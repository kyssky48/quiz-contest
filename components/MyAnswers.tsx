// 생성: 2026-12-10 21:34 (KST)
// 내 답안(공고 2.6.7항, R-MY). 정답 공개 시각 전에는 my-answers 안에 정답이나 맞고 틀림에 관한 글을 두지 않는다.
// correct-choice는 DB(qz_my_result)가 공개 시각 뒤에만 보내므로, 공개 전에는 화면에 그릴 값 자체가 없다.
// 문항 본문은 채점 문항의 글이라 어떤 낱말이든 들어올 수 있으므로 my-answer-row 밖에 둔다
import { formatKst } from '../lib/time.ts';
import type { MyResult } from '../lib/types.ts';

export default function MyAnswers({ result, revealAt }: { result: MyResult; revealAt: string }) {
  return (
    <>
      <section data-testid="my-answers" className="my-answers">
        <h3>내 답안</h3>
        <p>
          점수 <span data-testid="my-score">{result.score ?? 0}</span>
          {result.status === 'late' ? ' · 제한 시간이 지나 제출해 0점으로 기록되었고 순위표에는 오르지 않습니다' : ''}
        </p>
        <ol>
          {result.rows.map((r) => (
            <li key={r.question_id}>
              <p>{r.body}</p>
              <div data-testid="my-answer-row">
                <p>
                  내가 고른 것: <span data-testid="my-choice">{r.my_choice ? r.my_choice.text : '고르지 않음'}</span>
                </p>
                {result.revealed && r.correct_choice && (
                  <p>
                    정답: <span data-testid="correct-choice">{r.correct_choice.text}</span>
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>
      {!result.revealed && <p>문항별 정답은 {formatKst(revealAt)}(종료 시각 + 5분) 뒤에 내 답안에 함께 보입니다.</p>}
    </>
  );
}
