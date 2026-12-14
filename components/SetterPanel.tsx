// 생성: 2026-12-10 17:15 (KST)
// 대회 화면의 출제자 구역(DESIGN 5.2절). 자료 칸과 문항 칸을 양식 하나에 두어 question-save만 눌러도 자료가 함께 저장되고,
// 초안 카드의 단추도 이 양식으로 보내 화면의 result가 하나가 되게 한다
'use client';

import { startTransition, useActionState, useEffect, useState, type FormEvent } from 'react';
import { setterAction, type SetterState } from '../app/actions/questions.ts';
import type { SetterData, SetterQuestion } from '../lib/setter.ts';
import AttemptList from './AttemptList.tsx';
import { ApprovedList, DraftList } from './DraftList.tsx';
import QuestionForm, { EMPTY_QUESTION, type QuestionFields } from './QuestionForm.tsx';
import ResultBox from './ResultBox.tsx';

export default function SetterPanel({ contestId, editable, data }: { contestId: string; editable: boolean; data: SetterData }) {
  const formId = `setter-form-${contestId}`;
  const [state, dispatch, pending] = useActionState(setterAction, { result: '', clear: false, seq: 0 } as SetterState);
  const [source, setSource] = useState(data.source);
  const [question, setQuestion] = useState<QuestionFields>(EMPTY_QUESTION);
  // 화면이 연결(hydration)되기 전에는 onSubmit이 없어 브라우저 기본 제출이 일어나므로 단추를 막아 둔다
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const busy = pending || !ready;
  // 마지막으로 누른 단추의 intent. AI 초안은 20~60초 걸리므로 그동안 처리 중 안내를 보인다(result 칸 밖)
  const [intent, setIntent] = useState('');

  // 문항 저장에 성공하면 문항 칸을 비운다(자료 칸은 그대로). 칸이 풀린 화면이 그려지기 전에 비우도록
  // effect가 아니라 그리는 중에 새 결과(seq)를 알아챈다(React 「이전 렌더의 값을 저장」 방식)
  const [seenSeq, setSeenSeq] = useState(state.seq);
  if (state.seq !== seenSeq) {
    setSeenSeq(state.seq);
    if (state.clear) setQuestion(EMPTY_QUESTION);
  }

  // React의 <form action>은 처리 뒤 칸을 비우므로, 「막힘」일 때 넣은 값이 남도록 직접 보낸다
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const fd = new FormData(e.currentTarget, submitter);
    setIntent(String(fd.get('intent') ?? ''));
    startTransition(() => dispatch(fd));
  }

  function edit(q: SetterQuestion) {
    setQuestion({
      questionId: q.id,
      origin: q.origin,
      body: q.body,
      choices: [q.choices[0] ?? '', q.choices[1] ?? '', q.choices[2] ?? '', q.choices[3] ?? ''],
      correct: String(q.correct),
      criterion: q.criterion,
      evidence: q.evidence,
      evidenceSource: q.evidenceSource,
    });
  }

  return (
    <section className="setter-panel">
      <h2>출제자 구역</h2>
      {editable ? (
        <form id={formId} method="post" onSubmit={onSubmit} noValidate>
          <input type="hidden" name="contest_id" value={contestId} />
          <input type="hidden" name="source_before" value={data.source} />
          {/* 연결 전과 처리 중에는 칸도 막는다. 연결 전에 넣은 값은 연결될 때, 처리 중에 넣은 값은 저장 성공의
              칸 비우기로 지워질 수 있다(자동화 도구는 칸이 풀리기를 기다린다). 보낼 값은 막기 전에 onSubmit에서 만든다 */}
          <fieldset disabled={busy} className="plain">
          <fieldset>
            <legend>대회의 자료</legend>
            <label>
              자료(붙여 넣은 글, 20,000자 이하). 근거 문장은 이 글에서 그대로 따와야 합니다
              <textarea data-testid="source-text" name="source_text" value={source} onChange={(e) => setSource(e.target.value)} rows={8} />
            </label>
            <button data-testid="source-save" type="submit" name="intent" value="save_source" disabled={busy}>
              자료 저장
            </button>{' '}
            <button data-testid="ai-draft" type="submit" name="intent" value="ai_draft" disabled={busy}>
              AI 초안 만들기
            </button>
            <p>
              AI 초안은 이 자료로 문항을 만들어 초안 목록에 더합니다(최대 90초). 근거의 출처는 비어 있으니 채운 뒤 승인하세요. AI가
              실패하면 아래 칸에 직접 넣으면 됩니다.
            </p>
            {pending && intent === 'ai_draft' ? (
              <p role="status" className="pending-note">
                처리 중: AI 초안을 만드는 중입니다(최대 90초). 끝나면 아래 결과 칸에 결과가 나옵니다.
              </p>
            ) : null}
          </fieldset>
          <QuestionForm value={question} onChange={setQuestion} pending={busy} />
          </fieldset>
        </form>
      ) : (
        <p>대회가 시작되어 고칠 수 없습니다. 자료와 문항은 아래에서 볼 수만 있습니다.</p>
      )}
      <DraftList formId={formId} drafts={data.drafts} editable={editable} pending={busy} onEdit={edit} />
      <ApprovedList formId={formId} approved={data.approved} editable={editable} pending={busy} />
      <AttemptList attempts={data.attempts} />
      {/* 처리 중에는 비운다. 같은 성공 글이 연달아 와도, 새 글이 보이면 처리가 끝난 것이 되게 */}
      <ResultBox message={pending ? '' : state.result} />
    </section>
  );
}
