// 생성: 2026-12-10 17:02 (KST)
// 대회 개최 서버 액션(R-CON-1~5). 첫 겹: 로그인·역할·시각 형식. 둘째 겹: qz_create_contest가 모든 규칙을 다시 검사
'use server';

import { redirect } from 'next/navigation';
import { getViewer } from '../../lib/auth.ts';
import { toResultMessage } from '../../lib/errors.ts';
import { createClient } from '../../lib/supabase/server.ts';
import { parseKstInput } from '../../lib/time.ts';
import type { ActionState } from './auth.ts';

export async function createContest(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) {
    return { result: '막힘: 로그인이 필요함' };
  }
  if (viewer.role !== 'setter') {
    return { result: '막힘: 출제자만 대회를 개최할 수 있음' };
  }

  const title = String(formData.get('title') ?? '');
  let startsAt: Date;
  let endsAt: Date;
  try {
    startsAt = parseKstInput(String(formData.get('starts_at') ?? ''));
  } catch {
    return { result: '막힘: 시작 시각 형식이 맞지 않음(예: 2026-12-15T09:00)' };
  }
  try {
    endsAt = parseKstInput(String(formData.get('ends_at') ?? ''));
  } catch {
    return { result: '막힘: 종료 시각 형식이 맞지 않음(예: 2026-12-15T10:00)' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc('qz_create_contest', {
    p_title: title,
    p_starts_at: startsAt.toISOString(),
    p_ends_at: endsAt.toISOString(),
  });
  if (error || typeof data !== 'string') {
    return { result: toResultMessage(error) };
  }
  redirect(`/contests/${data}`);
}
