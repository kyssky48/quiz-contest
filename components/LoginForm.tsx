// 생성: 2026-12-10 16:40 (KST)
// 첫 화면의 로그인 칸(공고 2.6.1·2.6.2항). 이메일·비밀번호 로그인과 깃허브 로그인을 한 양식에 두어 result가 하나가 되게 한다
'use client';

import { useActionState } from 'react';
import { signIn, type ActionState } from '../app/actions/auth.ts';
import ResultBox from './ResultBox.tsx';

export default function LoginForm({ initialResult }: { initialResult: string }) {
  const [state, action, pending] = useActionState(signIn, { result: initialResult } as ActionState);

  return (
    <section className="login">
      <h2>로그인</h2>
      <form action={action}>
        <label>
          이메일
          <input data-testid="login-email" name="email" type="email" autoComplete="username" required />
        </label>
        <label>
          비밀번호
          <input data-testid="login-password" name="password" type="password" autoComplete="current-password" required />
        </label>
        <button data-testid="login-submit" type="submit" name="intent" value="email" disabled={pending}>
          로그인
        </button>
        {/* 깃허브 로그인은 이메일 칸이 비어 있어도 되므로 칸 검사를 건너뛴다 */}
        <button data-testid="login-github" type="submit" name="intent" value="github" formNoValidate disabled={pending}>
          깃허브로 로그인
        </button>
      </form>
      <ResultBox message={state.result} />
    </section>
  );
}
