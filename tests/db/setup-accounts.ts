// 생성: 2026-12-08 22:16 (KST)
// 시험 계정 6개와 프로필 5개를 준비한다. 여러 번 실행해도 결과가 같다.
// secret 키(admin)를 쓰는 준비 단계다. 단독 실행: node --env-file=.env.test tests/db/setup-accounts.ts
import { admin, emailOf, testPassword, TEST_PROFILES, TEST_USERS, type TestUser } from './helpers.ts';

export async function ensureAccounts(): Promise<Record<TestUser, string>> {
  const a = admin();
  const password = testPassword();

  const { data: list, error: listError } = await a.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw new Error(`계정 목록 조회 실패: ${listError.message}`);

  const ids = {} as Record<TestUser, string>;
  for (const user of TEST_USERS) {
    const email = emailOf(user);
    const found = list.users.find((u) => u.email === email);
    if (found) {
      // .env.test의 비밀번호가 바뀌었을 수 있으므로 맞춰 둔다
      const { error } = await a.auth.admin.updateUserById(found.id, { password, email_confirm: true });
      if (error) throw new Error(`${user} 비밀번호 갱신 실패: ${error.message}`);
      ids[user] = found.id;
    } else {
      const { data, error } = await a.auth.admin.createUser({ email, password, email_confirm: true });
      if (error || !data.user) throw new Error(`${user} 계정 만들기 실패: ${error?.message}`);
      ids[user] = data.user.id;
    }
  }

  const rows = Object.entries(TEST_PROFILES).map(([user, p]) => ({
    user_id: ids[user as TestUser],
    display_name: p.display_name,
    role: p.role,
  }));
  const { error: upsertError } = await a.from('qz_profiles').upsert(rows, { onConflict: 'user_id' });
  if (upsertError) throw new Error(`프로필 넣기 실패: ${upsertError.message}`);

  const { error: deleteError } = await a.from('qz_profiles').delete().eq('user_id', ids.noRole);
  if (deleteError) throw new Error(`noRole 프로필 지우기 실패: ${deleteError.message}`);

  return ids;
}

if (import.meta.main) {
  const ids = await ensureAccounts();
  console.log(`시험 계정 ${Object.keys(ids).length}개 준비됨: ${Object.keys(ids).join(', ')}`);
}
