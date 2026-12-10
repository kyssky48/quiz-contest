// 생성: 2026-12-10 17:02 (KST)
// 대회 읽기(서버 전용). qz_contests는 외부인도 읽을 수 있다(RLS qz_contests_select_all)
import { createClient } from './supabase/server.ts';
import type { ContestOverview } from './types.ts';

export type ContestListRow = { id: string; title: string; starts_at: string; ends_at: string };

// 보충 2번(R-UI-1): 시작 전·진행 중·끝난 대회를 모두 한 화면에. Data API는 한 번에 돌려주는 행 수에 상한(Max rows)이
// 있으므로, 빈 결과가 올 때까지 이어서 읽어 모두 모은다(화면에는 쪽 나누기가 없음)
export async function listContests(): Promise<ContestListRow[]> {
  const supabase = await createClient();
  const rows: ContestListRow[] = [];
  const chunk = 1000;
  for (;;) {
    const { data, error } = await supabase
      .from('qz_contests')
      .select('id, title, starts_at, ends_at')
      .order('starts_at', { ascending: false })
      .order('id', { ascending: true })
      .range(rows.length, rows.length + chunk - 1);
    if (error) {
      throw new Error('대회 목록을 읽지 못함');
    }
    if (!data || data.length === 0) {
      return rows;
    }
    rows.push(...data);
  }
}

// 대회 화면의 공개 정보. 없는 대회(또는 uuid가 아닌 id)면 null
export async function getContestOverview(id: string): Promise<ContestOverview | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_contest_overview', { p_contest_id: id });
  if (error) {
    if (error.message?.startsWith('QZ_NOT_FOUND') || error.code === '22P02') {
      return null;
    }
    throw new Error('대회를 읽지 못함');
  }
  return data as ContestOverview;
}
