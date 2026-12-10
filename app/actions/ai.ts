// 생성: 2026-12-10 20:03 (KST)
// AI 문항 초안 서버 액션(공고 2.5절, DESIGN 5.6절). 오픈라우터를 부르기 전에 그 대회의 출제자이고 시작 전인지 확인한다(A-24).
// 실행 시간 상한(maxDuration)은 이 액션을 쓰는 화면 app/contests/[id]/page.tsx에 둔다(Next.js 문서: 서버 액션은 page 단위)
'use server';

import { refresh } from 'next/cache';
import { AI_TIMEOUT_MS, requestDrafts, parseDrafts } from '../../lib/ai.ts';
import { getViewer } from '../../lib/auth.ts';
import { getContestOverview } from '../../lib/contests.ts';
import { toResultMessage } from '../../lib/errors.ts';
import { createClient } from '../../lib/supabase/server.ts';
import type { SetterState } from './questions.ts';

const FAILED = '실패: AI 초안을 만들지 못했습니다. 아래 칸에 문항을 직접 넣어 주세요.';

const NO_SOURCE = '실패: 자료 칸에 글을 먼저 넣어 주세요. 아래 칸에 문항을 직접 넣어도 됩니다.';

export async function generateDrafts(prev: SetterState, fd: FormData): Promise<SetterState> {
  const done = (result: string): SetterState => ({ result, clear: false, seq: prev.seq + 1 });
  // 로그인 확인이나 DB 접속이 예외를 던져도 오류 화면(표지가 모두 사라짐) 대신 「실패」와 손으로 넣는 칸 안내를 보인다
  try {
    return await runGenerate(fd, done);
  } catch (e) {
    console.error('AI 초안 처리 중 예외:', e instanceof Error ? e.message : String(e));
    return done(FAILED);
  }
}

async function runGenerate(fd: FormData, done: (result: string) => SetterState): Promise<SetterState> {
  // 1. 그 대회의 출제자이고 시작 전인지(오픈라우터를 부르기 전에)
  const viewer = await getViewer();
  if (!viewer) return done('막힘: 로그인이 필요함');
  if (viewer.role !== 'setter') return done('막힘: 출제자만 할 수 있음');
  const contestId = String(fd.get('contest_id') ?? '');
  const contest = await getContestOverview(contestId).catch(() => null);
  if (!contest || !contest.is_setter) return done('막힘: 자기 대회에서만 AI 초안을 만들 수 있음');
  if (new Date(contest.server_now).getTime() >= new Date(contest.starts_at).getTime()) {
    return done('막힘: 시작한 대회는 바꿀 수 없음');
  }

  // 2. 자료를 먼저 저장한다(근거 문장 검사가 저장된 자료와 비교하므로)
  const source = String(fd.get('source_text') ?? '');
  // 자료가 없으면 AI 초안을 만들 수 없으므로 AI 초안 실패로 알린다(공고 2.6.4항). 오픈라우터는 부르지 않는다
  if (!source.trim()) return done(NO_SOURCE);
  const supabase = await createClient();
  const saved = await supabase.rpc('qz_save_source', { p_contest_id: contestId, p_text: source });
  if (saved.error) return done(toResultMessage(saved.error));

  // 3~5. AI를 부르고, 형식이 맞는 것만 초안으로 저장한다. 근거의 출처는 비워 두어 출제자가 채우게 한다
  let count = 0;
  try {
    const drafts = parseDrafts(await requestDrafts(source, AbortSignal.timeout(AI_TIMEOUT_MS)));
    for (const d of drafts) {
      const { error } = await supabase.rpc('qz_save_question', {
        p_contest_id: contestId,
        p_question_id: null,
        p_body: d.body,
        p_choices: d.choices,
        p_correct: d.correct,
        p_criterion: d.criterion,
        p_evidence: d.evidence,
        p_evidence_source: '',
        p_origin: 'ai',
      });
      if (!error) count += 1;
    }
  } catch (e) {
    // 키 값이 남지 않도록 원인 글만 남긴다
    console.error('AI 초안 실패:', e instanceof Error ? e.message : String(e));
  }
  refresh();

  // 6. 0개면 실패와 손으로 넣는 칸 안내(R-AI-2)
  if (count === 0) return done(FAILED);
  return done(`AI 초안 ${count}개를 만들었습니다: 근거의 출처를 채우고 내용을 확인한 뒤 승인하세요`);
}
