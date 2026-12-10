// 생성: 2026-12-10 17:02 (KST)
// 대회 개최 양식(공고 2.6.3항). 빈칸·틀린 형식도 서버로 보내 result에 「막힘」을 보이도록 브라우저 필수 검사(required)를 두지 않는다
'use client';

import { useActionState } from 'react';
import { createContest } from '../app/actions/contests.ts';
import type { ActionState } from '../app/actions/auth.ts';
import ResultBox from './ResultBox.tsx';

export default function ContestForm() {
  const [state, action, pending] = useActionState(createContest, { result: '' } as ActionState);

  return (
    <>
      <form action={action} noValidate>
        <label>
          대회 이름(1~100자)
          <input data-testid="contest-title" name="title" maxLength={100} />
        </label>
        <label>
          시작 시각(한국 시각)
          <input data-testid="contest-starts" name="starts_at" type="datetime-local" />
        </label>
        <label>
          종료 시각(한국 시각)
          <input data-testid="contest-ends" name="ends_at" type="datetime-local" />
        </label>
        <p>시작 시각은 지금 이후, 대회 길이는 6분 이상 24시간 이하여야 합니다. 시작 시각이 지나면 고칠 수 없습니다.</p>
        <button data-testid="contest-save" type="submit" disabled={pending}>
          저장
        </button>
      </form>
      <ResultBox message={state.result} />
    </>
  );
}
