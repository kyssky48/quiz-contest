// 생성: 2026-12-10 16:40 (KST)
// 역할 선택 양식(R-ROLE-3). 한 번 정하면 바꿀 수 없다(R-ROLE-2)
'use client';

import { useActionState } from 'react';
import { chooseRole, type ActionState } from '../app/actions/auth.ts';
import ResultBox from './ResultBox.tsx';

export default function RoleForm({ defaultName }: { defaultName: string }) {
  const [state, action, pending] = useActionState(chooseRole, { result: '' } as ActionState);

  return (
    <>
      <form action={action}>
        <fieldset>
          <legend>역할</legend>
          <label>
            <input type="radio" name="role" value="setter" required /> 출제자(대회를 열고 문항을 만듦)
          </label>
          <label>
            <input type="radio" name="role" value="player" required /> 응시자(대회에 응시함)
          </label>
        </fieldset>
        <label>
          표시 이름(순위표에 보임, 1~30자)
          <input name="display_name" defaultValue={defaultName} maxLength={30} required />
        </label>
        <p>역할과 표시 이름은 한 번 정하면 바꿀 수 없습니다.</p>
        <button type="submit" disabled={pending}>
          정하기
        </button>
      </form>
      <ResultBox message={state.result} />
    </>
  );
}
