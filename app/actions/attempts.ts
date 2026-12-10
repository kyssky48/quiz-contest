// 생성: 2026-12-10 21:34 (KST)
// 응시 서버 액션(응시 시작, 답 저장, 제출, 화면 이탈 기록). 첫 겹: 로그인·응시자 역할.
// 둘째 겹: DB 함수가 자기 응시, 진행 중, 승인 문항 수, 미제출, 서버 시각 기준 지각을 모두 다시 검사한다
'use server';

import { redirect } from 'next/navigation';
import { getViewer } from '../../lib/auth.ts';
import { toResultMessage } from '../../lib/errors.ts';
import { createClient } from '../../lib/supabase/server.ts';
import type { SubmitResult } from '../../lib/types.ts';

export type AttemptActionState = { result: string };

async function playerDenied(): Promise<string | null> {
  const viewer = await getViewer();
  if (!viewer) return '막힘: 로그인이 필요함';
  if (viewer.role !== 'player') return '막힘: 응시자만 할 수 있음';
  return null;
}

export async function startAttempt(_prev: AttemptActionState, fd: FormData): Promise<AttemptActionState> {
  const denied = await playerDenied();
  if (denied) return { result: denied };
  const contestId = String(fd.get('contest_id') ?? '');
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_start_attempt', { p_contest_id: contestId });
  if (error) return { result: toResultMessage(error) };
  redirect(`/contests/${contestId}/attempt`);
}

/** 선택지를 누를 때마다 저장(새로 고침해도 남음, R-ATT-4). 실패하면 화면에 보일 글 */
export async function saveResponse(attemptId: string, questionId: string, choice: number): Promise<{ result: string | null }> {
  const denied = await playerDenied();
  if (denied) return { result: denied };
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_save_response', {
    p_attempt_id: attemptId,
    p_question_id: questionId,
    p_choice: choice,
  });
  return { result: error ? toResultMessage(error) : null };
}

export async function submitAttempt(_prev: AttemptActionState, fd: FormData): Promise<AttemptActionState> {
  const denied = await playerDenied();
  if (denied) return { result: denied };
  let answers: unknown;
  try {
    answers = JSON.parse(String(fd.get('answers') ?? '{}'));
  } catch {
    return { result: '막힘: 답안 형식이 맞지 않음' };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_submit_attempt', {
    p_attempt_id: String(fd.get('attempt_id') ?? ''),
    p_answers: answers,
  });
  if (error) return { result: toResultMessage(error) };
  const r = data as SubmitResult;
  return { result: r.status === 'late' ? '지각: 제한 시간이 지나 0점으로 기록됨' : `제출: 점수 ${r.score}` };
}

/** 화면 이탈 1번 기록하고 새 횟수를 돌려준다. 기록하지 못하면 null(제출 뒤 등) */
export async function recordLeave(attemptId: string): Promise<number | null> {
  if (await playerDenied()) return null;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_record_leave', { p_attempt_id: attemptId });
  if (error) return null;
  return data as number;
}
