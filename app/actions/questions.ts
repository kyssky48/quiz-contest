// 생성: 2026-12-10 17:15 (KST)
// 출제자 구역의 서버 액션(자료, 문항 저장, 승인, 승인 취소, 삭제). 첫 겹: 로그인·출제자 역할.
// 둘째 겹: DB 함수가 그 대회의 출제자인지, 시작 전인지, 승인 조건을 모두 다시 검사한다
'use server';

import { refresh } from 'next/cache';
import { generateDrafts } from './ai.ts';
import { getViewer } from '../../lib/auth.ts';
import { toResultMessage } from '../../lib/errors.ts';
import { createClient } from '../../lib/supabase/server.ts';

// clear: 문항 칸을 비울지(저장 성공), seq: 같은 글이 연달아 와도 화면이 알아채게
export type SetterState = { result: string; clear: boolean; seq: number };

const text = (fd: FormData, name: string) => String(fd.get(name) ?? '');

function done(prev: SetterState, result: string, clear = false): SetterState {
  return { result, clear, seq: prev.seq + 1 };
}

async function requireSetter(prev: SetterState): Promise<SetterState | null> {
  const viewer = await getViewer();
  if (!viewer) return done(prev, '막힘: 로그인이 필요함');
  if (viewer.role !== 'setter') return done(prev, '막힘: 출제자만 할 수 있음');
  return null;
}

// 자료 칸이 화면에 처음 그린 값과 다르면 저장한다(question-save만 눌러도 자료가 함께 저장되게, DESIGN 5.2절)
async function saveSourceIfChanged(fd: FormData): Promise<unknown | null> {
  const contestId = text(fd, 'contest_id');
  const source = text(fd, 'source_text');
  if (source === text(fd, 'source_before')) return null;
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_save_source', { p_contest_id: contestId, p_text: source });
  return error;
}

export async function saveSource(prev: SetterState, fd: FormData): Promise<SetterState> {
  const denied = await requireSetter(prev);
  if (denied) return denied;
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_save_source', { p_contest_id: text(fd, 'contest_id'), p_text: text(fd, 'source_text') });
  if (error) return done(prev, toResultMessage(error));
  refresh();
  return done(prev, '자료를 저장함');
}

export async function saveQuestion(prev: SetterState, fd: FormData): Promise<SetterState> {
  const denied = await requireSetter(prev);
  if (denied) return denied;

  const sourceError = await saveSourceIfChanged(fd);
  if (sourceError) return done(prev, toResultMessage(sourceError));

  const questionId = text(fd, 'question_id') || null;
  const correct = Number(text(fd, 'correct'));
  const supabase = await createClient();
  const { error } = await supabase.rpc('qz_save_question', {
    p_contest_id: text(fd, 'contest_id'),
    p_question_id: questionId,
    p_body: text(fd, 'body'),
    p_choices: [1, 2, 3, 4].map((n) => text(fd, `choice_${n}`)),
    p_correct: Number.isInteger(correct) ? correct : 0,
    p_criterion: text(fd, 'criterion'),
    p_evidence: text(fd, 'evidence'),
    p_evidence_source: text(fd, 'evidence_source'),
    p_origin: text(fd, 'origin') === 'ai' ? 'ai' : 'manual',
  });
  if (error) {
    refresh(); // 자료는 저장됐을 수 있다
    return done(prev, toResultMessage(error));
  }
  refresh();
  return done(prev, questionId ? '고쳐 저장함: 초안으로 돌아갔으니 다시 승인해 주세요' : '저장함: 초안 목록에 더했습니다', true);
}

async function questionCall(
  prev: SetterState,
  fn: 'qz_approve_question' | 'qz_unapprove_question' | 'qz_delete_question',
  id: string,
  ok: string,
): Promise<SetterState> {
  const denied = await requireSetter(prev);
  if (denied) return denied;
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, { p_id: id });
  refresh();
  return error ? done(prev, toResultMessage(error)) : done(prev, ok);
}

export async function approveQuestion(prev: SetterState, fd: FormData): Promise<SetterState> {
  return questionCall(prev, 'qz_approve_question', text(fd, 'approve'), '승인함');
}

export async function unapproveQuestion(prev: SetterState, fd: FormData): Promise<SetterState> {
  return questionCall(prev, 'qz_unapprove_question', text(fd, 'unapprove'), '승인을 취소함: 초안 목록으로 돌아갔습니다');
}

export async function deleteQuestion(prev: SetterState, fd: FormData): Promise<SetterState> {
  return questionCall(prev, 'qz_delete_question', text(fd, 'delete'), '삭제함');
}

// 출제자 구역의 양식 하나에서 누른 단추에 따라 나눈다(화면의 result가 하나가 되게)
export async function setterAction(prev: SetterState, fd: FormData): Promise<SetterState> {
  if (fd.has('approve')) return approveQuestion(prev, fd);
  if (fd.has('unapprove')) return unapproveQuestion(prev, fd);
  if (fd.has('delete')) return deleteQuestion(prev, fd);
  if (fd.get('intent') === 'save_source') return saveSource(prev, fd);
  if (fd.get('intent') === 'ai_draft') return generateDrafts(prev, fd);
  return saveQuestion(prev, fd);
}
