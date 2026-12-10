// 생성: 2026-12-10 17:15 (KST)
// 대회 화면 출제자 구역의 데이터(서버 전용). 자료·문항은 RLS가 그 대회 출제자에게만 보여 준다
import { createClient } from './supabase/server.ts';
import type { ContestAttemptRow } from './types.ts';

export type SetterQuestion = {
  id: string;
  body: string;
  choices: string[];
  correct: number;
  criterion: string;
  evidence: string;
  evidenceSource: string;
  origin: 'manual' | 'ai';
  approved: boolean;
  problems: string[]; // 초안에만. 승인 조건 검사(qz_question_problems)의 코드
};

export type SetterData = {
  source: string;
  drafts: SetterQuestion[];
  approved: SetterQuestion[];
  attempts: ContestAttemptRow[];
};

export async function getSetterData(contestId: string): Promise<SetterData> {
  const supabase = await createClient();
  const [sourceRes, questionRes, attemptRes] = await Promise.all([
    supabase.from('qz_contest_sources').select('source_text').eq('contest_id', contestId).maybeSingle(),
    supabase
      .from('qz_questions')
      .select('id, body, choices, correct_choice, criterion, evidence, evidence_source, origin, approved, created_at')
      .eq('contest_id', contestId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: true }),
    supabase.rpc('qz_contest_attempts', { p_contest_id: contestId }),
  ]);
  if (sourceRes.error || questionRes.error || attemptRes.error) {
    throw new Error('출제자 구역을 읽지 못함');
  }

  const questions: SetterQuestion[] = (questionRes.data ?? []).map((q) => ({
    id: q.id,
    body: q.body,
    choices: q.choices,
    correct: q.correct_choice,
    criterion: q.criterion ?? '',
    evidence: q.evidence ?? '',
    evidenceSource: q.evidence_source ?? '',
    origin: q.origin,
    approved: q.approved,
    problems: [],
  }));

  // 초안마다 남은 문제를 DB 함수로 받는다(검사 규칙을 TypeScript로 다시 짜지 않음)
  const drafts = questions.filter((q) => !q.approved);
  await Promise.all(
    drafts.map(async (q) => {
      const { data, error } = await supabase.rpc('qz_question_problems', { p_id: q.id });
      if (error) throw new Error('승인 조건을 읽지 못함');
      q.problems = (data as string[] | null) ?? [];
    }),
  );

  return {
    source: sourceRes.data?.source_text ?? '',
    drafts,
    approved: questions.filter((q) => q.approved),
    attempts: (attemptRes.data as ContestAttemptRow[] | null) ?? [],
  };
}
