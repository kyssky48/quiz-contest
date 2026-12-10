import Link from 'next/link';
import LoginForm from '../components/LoginForm.tsx';
import { signOut } from './actions/auth.ts';
import { getViewer } from '../lib/auth.ts';
import { listContests } from '../lib/contests.ts';
import { contestStatus, formatKst } from '../lib/time.ts';

const ROLE_LABEL = { setter: '출제자', player: '응시자' } as const;

export default async function Home({ searchParams }: PageProps<'/'>) {
  const [viewer, contests, { login }] = await Promise.all([getViewer(), listContests(), searchParams]);
  // 상태 글은 표시용이라 이 서버의 시각으로 정한다. 응시 가능 여부는 DB가 DB 시각으로 판정한다
  const now = new Date();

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
      <section className="contests">
        <h2>대회 목록</h2>
        {viewer?.role === 'setter' && (
          <p>
            <Link data-testid="contest-new" href="/contests/new">
              대회 개최
            </Link>
          </p>
        )}
        {contests.length === 0 ? (
          <p>아직 대회가 없습니다.</p>
        ) : (
          <ul>
            {contests.map((c) => (
              <li key={c.id}>
                <Link data-testid="contest-link" href={`/contests/${c.id}`}>
                  {c.title}
                </Link>{' '}
                · {formatKst(c.starts_at)} ~ {formatKst(c.ends_at)} · {contestStatus(c.starts_at, c.ends_at, now)}
              </li>
            ))}
          </ul>
        )}
        <p>시각은 모두 한국 시각입니다. 대회 이름을 누르면 대회 화면(문항, 응시, 순위표)으로 갑니다.</p>
      </section>
    </section>
  );
}
