import Link from 'next/link';
import LoginForm from '../components/LoginForm.tsx';
import { signOut } from './actions/auth.ts';
import { getViewer } from '../lib/auth.ts';

const ROLE_LABEL = { setter: '출제자', player: '응시자' } as const;

export default async function Home({ searchParams }: PageProps<'/'>) {
  const viewer = await getViewer();
  const { login } = await searchParams;

  return (
    <section>
      <h1>퀴즈 대회</h1>
      {viewer ? (
        <section className="account">
          <p>
            {viewer.displayName ?? '(이름 없음)'} · {viewer.role ? ROLE_LABEL[viewer.role] : '역할 없음'}
          </p>
          {!viewer.role && <Link href="/onboarding">역할 선택</Link>}
          <form action={signOut}>
            <button data-testid="logout" type="submit">
              로그아웃
            </button>
          </form>
        </section>
      ) : (
        <LoginForm initialResult={login === 'failed' ? '막힘: 로그인하지 못했습니다' : ''} />
      )}
      <p>대회 목록은 Task 9에서 만듭니다.</p>
    </section>
  );
}
