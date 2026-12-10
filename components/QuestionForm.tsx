// 생성: 2026-12-10 17:15 (KST)
// 문항 칸(공고 2.6.4·2.6.5항). 값은 SetterPanel이 갖고 있어 「수정」이 채우고, 저장에 성공하면 비운다
'use client';

export type QuestionFields = {
  questionId: string;
  origin: 'manual' | 'ai';
  body: string;
  choices: [string, string, string, string];
  correct: string;
  criterion: string;
  evidence: string;
  evidenceSource: string;
};

export const EMPTY_QUESTION: QuestionFields = {
  questionId: '',
  origin: 'manual',
  body: '',
  choices: ['', '', '', ''],
  correct: '',
  criterion: '',
  evidence: '',
  evidenceSource: '',
};

export default function QuestionForm({
  value,
  onChange,
  pending,
}: {
  value: QuestionFields;
  onChange: (next: QuestionFields) => void;
  pending: boolean;
}) {
  const set = (patch: Partial<QuestionFields>) => onChange({ ...value, ...patch });

  return (
    <fieldset className="question-form">
      <legend>{value.questionId ? '초안 고치기' : '문항 넣기'}</legend>
      <input type="hidden" name="question_id" value={value.questionId} />
      <input type="hidden" name="origin" value={value.origin} />
      <label>
        본문(1~500자)
        <textarea data-testid="question-body" name="body" value={value.body} onChange={(e) => set({ body: e.target.value })} />
      </label>
      {value.choices.map((c, i) => (
        <label key={i}>
          선택지 {i + 1}
          <input
            data-testid={`question-choice-${i + 1}`}
            name={`choice_${i + 1}`}
            value={c}
            onChange={(e) => {
              const choices = [...value.choices] as QuestionFields['choices'];
              choices[i] = e.target.value;
              set({ choices });
            }}
          />
        </label>
      ))}
      <label>
        정답
        <select data-testid="question-correct" name="correct" value={value.correct} onChange={(e) => set({ correct: e.target.value })}>
          <option value="">고르세요</option>
          <option value="1">1</option>
          <option value="2">2</option>
          <option value="3">3</option>
          <option value="4">4</option>
        </select>
      </label>
      <label>
        판단 기준(최상급 표현이 있으면 무엇으로 잰 것인지, 언제 기준인지)
        <input data-testid="question-criterion" name="criterion" value={value.criterion} onChange={(e) => set({ criterion: e.target.value })} />
      </label>
      <label>
        근거 문장(자료에서 그대로 따옴)
        <textarea data-testid="question-evidence" name="evidence" value={value.evidence} onChange={(e) => set({ evidence: e.target.value })} />
      </label>
      <label>
        근거의 출처(자료를 어디서 가져왔는지)
        <input
          data-testid="question-evidence-source"
          name="evidence_source"
          value={value.evidenceSource}
          onChange={(e) => set({ evidenceSource: e.target.value })}
        />
      </label>
      <p>저장하면 초안이 됩니다. 아래 초안 목록에서 승인 조건을 확인하고 승인하세요.</p>
      <button data-testid="question-save" type="submit" name="intent" value="save_question" disabled={pending}>
        문항 저장
      </button>
      {value.questionId && (
        <button type="button" onClick={() => onChange(EMPTY_QUESTION)} disabled={pending}>
          고치기 그만두기
        </button>
      )}
    </fieldset>
  );
}
