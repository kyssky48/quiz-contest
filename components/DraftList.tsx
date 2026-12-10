// 생성: 2026-12-10 17:15 (KST)
// 초안 카드와 승인 목록(보충 5번, R-APP-5·6). 카드 하나에 그 초안의 본문(글자)과 question-approve만 함께 두고,
// 카드 안에 입력 칸을 두지 않는다. 단추는 form 속성으로 출제자 구역의 양식에 보낸다
'use client';

import { problemLabel } from '../lib/problems.ts';
import type { SetterQuestion } from '../lib/setter.ts';

export function DraftList({
  formId,
  drafts,
  editable,
  pending,
  onEdit,
}: {
  formId: string;
  drafts: SetterQuestion[];
  editable: boolean;
  pending: boolean;
  onEdit: (q: SetterQuestion) => void;
}) {
  return (
    <section className="drafts">
      <h3>초안 목록({drafts.length}개)</h3>
      {drafts.length === 0 && <p>초안이 없습니다. 위 칸에 문항을 넣어 저장하세요.</p>}
      {drafts.map((q) => (
        <article key={q.id} className="draft-card">
          <p>{q.body}</p>
          <ol>
            {q.choices.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ol>
          <p>
            정답 번호 {q.correct}
            {q.origin === 'ai' ? ' · AI 초안' : ''}
          </p>
          {q.problems.length > 0 ? (
            <div>
              승인하려면 고칠 것:
              <ul>
                {q.problems.map((p) => (
                  <li key={p}>{problemLabel(p)}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p>승인 조건을 모두 지켰습니다.</p>
          )}
          {editable && (
            <>
              <button
                data-testid="question-approve"
                type="submit"
                form={formId}
                name="approve"
                value={q.id}
                disabled={pending || q.problems.length > 0}
              >
                승인
              </button>{' '}
              <button type="button" onClick={() => onEdit(q)} disabled={pending}>
                수정
              </button>{' '}
              <button type="submit" form={formId} name="delete" value={q.id} disabled={pending}>
                삭제
              </button>
            </>
          )}
        </article>
      ))}
    </section>
  );
}

export function ApprovedList({
  formId,
  approved,
  editable,
  pending,
}: {
  formId: string;
  approved: SetterQuestion[];
  editable: boolean;
  pending: boolean;
}) {
  return (
    <section className="approved">
      <h3>승인한 문항 {approved.length}개(응시하려면 5~20개)</h3>
      <ul>
        {approved.map((q) => (
          <li key={q.id}>
            {q.body}{' '}
            {editable && (
              <button data-testid="question-unapprove" type="submit" form={formId} name="unapprove" value={q.id} disabled={pending}>
                승인 취소
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
