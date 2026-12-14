// 생성: 2026-12-10 21:34 (KST)
// 응시 화면의 문항과 제출(DESIGN 5.3절). 문항 전체를 한 화면에, answer-choice 4개는 그 문항의 attempt-question 안에(보충 3번).
// 자동 제출은 하지 않는다: 5분이 지나도 submit-answers를 그대로 두고 지각 안내만 보인다(R-SUB-4)
'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { recordLeave, saveResponse, submitAttempt, type AttemptActionState } from '../app/actions/attempts.ts';
import { createLeaveTracker, remainingSeconds } from '../lib/leave.ts';
import type { AttemptView } from '../lib/types.ts';
import ResultBox from './ResultBox.tsx';
import { useHydrated } from './useHydrated.ts';

function formatRemaining(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}분 ${String(s).padStart(2, '0')}초`;
}

export default function AttemptForm({ contestId, view }: { contestId: string; view: AttemptView }) {
  const [answers, setAnswers] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const q of view.questions) if (q.my_choice !== null) init[q.question_id] = q.my_choice;
    return init;
  });
  const [state, dispatch, pending] = useActionState(submitAttempt, { result: '' } as AttemptActionState);
  const [saveError, setSaveError] = useState<{ text: string; after: AttemptActionState } | null>(null);
  const [leaveCount, setLeaveCount] = useState(view.leave_count);
  const [remaining, setRemaining] = useState(() => remainingSeconds(view.deadline_at, view.server_now, 0));
  const ready = useHydrated();
  // 한 번 제출에 성공하면, 뒤에 다시 눌러 「막힘」이 와도 제출한 상태로 둔다(그리는 단계에서 기록)
  const [submittedOnce, setSubmittedOnce] = useState(false);
  const justSubmitted = state.result.startsWith('제출') || state.result.startsWith('지각');
  if (justSubmitted && !submittedOnce) setSubmittedOnce(true);
  const submitted = submittedOnce || justSubmitted;
  const submittedRef = useRef(false);
  useEffect(() => {
    submittedRef.current = submitted;
  }, [submitted]);

  // 남은 시간: 서버가 준 마감 시각 - 서버 시각에서, 화면을 연 뒤 지난 시간(performance.now)만 뺀다(A-29)
  useEffect(() => {
    const opened = performance.now();
    const timer = setInterval(() => {
      setRemaining(remainingSeconds(view.deadline_at, view.server_now, performance.now() - opened));
    }, 1000);
    return () => clearInterval(timer);
  }, [view.deadline_at, view.server_now]);

  // 화면 이탈: 「있음 → 자리 비움」으로 바뀔 때만 1번 기록(R-LEAVE-1·3). 제출 뒤에는 세지 않는다
  useEffect(() => {
    const tracker = createLeaveTracker(
      () => {
        if (submittedRef.current) return;
        void recordLeave(view.attempt_id).then((n) => {
          if (n !== null) setLeaveCount(n);
        });
      },
      { hidden: document.hidden, focused: document.hasFocus() },
    );
    const onVisibility = () => tracker.onVisibility(document.hidden);
    const onBlur = () => tracker.onBlur();
    const onFocus = () => tracker.onFocus();
    // 새로 고침·주소 이동으로 페이지를 내릴 때 오는 숨김·blur는 이탈이 아니다(beforeunload·pagehide가 먼저 온다)
    const onUnload = () => tracker.onUnload();
    const onShow = () => tracker.onShow({ hidden: document.hidden, focused: document.hasFocus() });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    window.addEventListener('beforeunload', onUnload);
    window.addEventListener('pagehide', onUnload);
    window.addEventListener('pageshow', onShow);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('beforeunload', onUnload);
      window.removeEventListener('pagehide', onUnload);
      window.removeEventListener('pageshow', onShow);
    };
  }, [view.attempt_id]);

  // 앱 안 링크로 대회 화면에 가는 것도 응시 화면을 벗어나는 것이므로, 제출 전이면 1번 기록한다(R-LEAVE-1)
  function leaveByLink() {
    if (!submittedRef.current) void recordLeave(view.attempt_id);
  }

  function choose(questionId: string, no: number) {
    setAnswers((prev) => ({ ...prev, [questionId]: no }));
    void saveResponse(view.attempt_id, questionId, no).then((r) => {
      setSaveError(r.result ? { text: r.result, after: state } : null);
    });
  }

  // result는 하나. 답 저장이 거절되면 그 글을, 아니면 제출 결과를 보인다. 처리 중에는 비운다
  const message = pending ? '' : saveError && saveError.after === state ? saveError.text : state.result;

  return (
    <>
      <p>
        <Link href={`/contests/${contestId}`} onClick={leaveByLink}>
          대회 화면으로
        </Link>
      </p>
      <p>
        문항 {view.questions.length}개 · 남은 시간 {formatRemaining(remaining)}
      </p>
      {remaining === 0 && !submitted && <p className="warning">제한 시간이 지났습니다. 지금 내면 지각(0점)으로 기록됩니다.</p>}
      <p>응시 화면을 {leaveCount}번 벗어났습니다. 이 횟수는 출제자에게 보입니다.</p>
      {view.questions.map((q, i) => (
        <section key={q.question_id} data-testid="attempt-question" className="attempt-question">
          <p>
            {i + 1}. {q.body}
          </p>
          {q.choices.map((c) => (
            <button
              key={c.no}
              type="button"
              data-testid="answer-choice"
              className="answer-choice"
              aria-pressed={answers[q.question_id] === c.no}
              disabled={!ready || submitted}
              onClick={() => choose(q.question_id, c.no)}
            >
              {c.text}
            </button>
          ))}
        </section>
      ))}
      <form action={dispatch}>
        <input type="hidden" name="attempt_id" value={view.attempt_id} />
        <input type="hidden" name="answers" value={JSON.stringify(answers)} />
        <button data-testid="submit-answers" type="submit" disabled={!ready || pending}>
          답안 제출
        </button>
      </form>
      <ResultBox message={message} />
      {submitted && (
        <p>
          <Link href={`/contests/${contestId}`}>대회 화면에서 내 답안 보기</Link>
        </p>
      )}
    </>
  );
}
