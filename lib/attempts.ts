// 생성: 2026-12-10 21:34 (KST)
// 응시 화면, 내 답안, 순위표의 데이터(서버 전용). 모두 DB 함수가 자기 응시인지, 정답 공개 시각이 지났는지 등을 검사한다
import { createClient } from './supabase/server.ts';
import type { AttemptView, LeaderboardRow, MyResult } from './types.ts';

// 자기 응시가 아니거나 없으면 null(qz_attempt_view가 거절)
export async function getAttemptView(attemptId: string): Promise<AttemptView | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_attempt_view', { p_attempt_id: attemptId });
  if (error) return null;
  return data as AttemptView;
}

// 로그인한 사용자의 이 대회 응시 결과(응시가 없으면 null). 정답은 공개 시각 뒤에만 들어 있다
export async function getMyResult(contestId: string): Promise<MyResult | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_my_result', { p_contest_id: contestId });
  if (error) throw new Error('내 답안을 읽지 못함');
  return (data as MyResult | null) ?? null;
}

// 제출했고 지각이 아닌 응시만, 순위 순서로. 외부인도 부를 수 있다
export async function getLeaderboard(contestId: string): Promise<LeaderboardRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_leaderboard', { p_contest_id: contestId });
  if (error) throw new Error('순위표를 읽지 못함');
  return (data as LeaderboardRow[] | null) ?? [];
}
