// 생성: 2026-12-10 21:34 (KST)
// 대회 화면의 응시자 구역(DESIGN 5.2절). start-attempt는 응시 전 + 진행 중 + 승인 5~20일 때만.
// 이어 풀기 링크에는 표지를 붙이지 않는다(공고 2.6.6항). 내 답안은 서버 컴포넌트(MyAnswers)로 children에 받는다
'use client';

import Link from 'next/link';
import { useActionState, type ReactNode } from 'react';
import { startAttempt, type AttemptActionState } from '../app/actions/attempts.ts';
import ResultBox from './ResultBox.tsx';
import { useHydrated } from './useHydrated.ts';

export type PlayerMode = 'start' | 'resume' | 'done' | 'not_open' | 'ended' | 'bad_count';

const MESSAGES: Record<Exclude<PlayerMode, 'start' | 'resume' | 'done'>, string> = {
  not_open: '대회가 시작되면 여기서 응시를 시작할 수 있습니다.',
  ended: '끝난 대회라 응시할 수 없습니다.',
  bad_count: '출제자가 승인한 문항이 5~20개가 아니어서 아직 응시할 수 없습니다.',
};

export default function PlayerPanel({ contestId, mode, children }: { contestId: string; mode: PlayerMode; children?: ReactNode }) {
  const [state, dispatch, pending] = useActionState(startAttempt, { result: '' } as AttemptActionState);
  const ready = useHydrated();

  return (
    <section className="player-panel">
      <h2>응시</h2>
      {mode === 'start' && (
        <form action={dispatch}>
          <input type="hidden" name="contest_id" value={contestId} />
          <p>응시를 시작하면 5분 안에 제출해야 합니다. 한 대회에 한 번만 응시할 수 있습니다.</p>
          <button data-testid="start-attempt" type="submit" disabled={!ready || pending}>
            응시 시작
          </button>
        </form>
      )}
      {mode === 'resume' && (
        <p>
          아직 제출하지 않은 응시가 있습니다. <Link href={`/contests/${contestId}/attempt`}>이어 풀기</Link>
        </p>
      )}
      {mode !== 'start' && mode !== 'resume' && mode !== 'done' && <p>{MESSAGES[mode]}</p>}
      {children}
      <ResultBox message={pending ? '' : state.result} />
    </section>
  );
}
