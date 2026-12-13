// 생성: 2026-12-14 01:16 (KST)
// Task 16 Step 2: 배포 앱(https://quiz-contest-bice.vercel.app)의 개발자 도구 콘솔에 붙여 넣어,
// publishable 키로 악용 요청 5건(A-01, A-02, A-06, A-08, A-31)을 직접 보낸다(강의 8.5.3.2목 방식).
// 키와 비밀번호는 이 파일에 없다. 실행하면 prompt 창으로 묻는다(publishable 키는 공개 값, 비밀번호는 시험 계정 것).
// 준비(시험 계정, secret 키, 로컬): 「시험 콘솔 제출함」(진행 중, 시험응시자A가 제출, 정답 공개 전),
// 「시험 콘솔 응시 전」(진행 중, 시험응시자A가 아직 시작 안 함)
(async () => {
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2.120.0');
  const URL_ = 'https://kzmlzkcpvlshgeccpfkt.supabase.co';
  const KEY = prompt('publishable 키(sb_publishable_로 시작)를 붙여 넣으세요');
  const rows = [];
  const show = (no, what, r) => {
    const result = r.error ? `거절: ${r.error.code ?? ''} ${r.error.message}` : `데이터: ${JSON.stringify(r.data)}`;
    rows.push({ 번호: no, 요청: what, 결과: result.slice(0, 160) });
  };
  const opts = { auth: { persistSession: false, autoRefreshToken: false } };

  // 1) 외부인(로그인 안 함)
  const anon = createClient(URL_, KEY, opts);
  const { data: cs } = await anon.from('qz_contests').select('id,title').like('title', '시험 콘솔%');
  const done = cs.find((c) => c.title === '시험 콘솔 제출함').id;
  const before = cs.find((c) => c.title === '시험 콘솔 응시 전').id;
  show('A-01', '외부인: 공개 전 정답(qz_questions.correct_choice) 읽기', await anon.from('qz_questions').select('id,correct_choice').eq('contest_id', done));
  show('A-31', '외부인: 응시 전 문항 본문·선택지 읽기', await anon.from('qz_questions').select('body,choices').eq('contest_id', before));

  // 2) 응시자(시험응시자A)로 로그인
  const sb = createClient(URL_, KEY, opts);
  const login = await sb.auth.signInWithPassword({ email: 'qz-test-playera@example.com', password: prompt('시험응시자A 비밀번호') });
  if (login.error) return console.log('로그인 실패', login.error.message);
  const me = login.data.user.id;
  show('A-31', '응시자: 응시 시작 전 문항 본문·선택지 읽기', await sb.from('qz_questions').select('body,choices').eq('contest_id', before));
  show('A-02', '응시자: 공개 전 정답 테이블 읽기', await sb.from('qz_questions').select('id,correct_choice').eq('contest_id', done));
  const { data: att } = await sb.from('qz_attempts').select('id,score').eq('contest_id', done).single();
  const view = await sb.rpc('qz_attempt_view', { p_attempt_id: att.id });
  show('A-02', '응시자: 응시 화면 응답(qz_attempt_view)에 correct 글자', { data: JSON.stringify(view.data ?? view.error).includes('correct') ? '있음' : '없음' });
  const mine = await sb.rpc('qz_my_result', { p_contest_id: done });
  show('A-02', '응시자: 내 답안(qz_my_result, 공개 전)에 correct_choice', { data: JSON.stringify(mine.data ?? mine.error).includes('correct_choice') ? '있음' : '없음' });
  show('A-06', '응시자: 내 역할을 setter로 바꿈(update)', await sb.from('qz_profiles').update({ role: 'setter' }).eq('user_id', me).select());
  show('A-06', '응시자: 역할을 다시 정함(qz_choose_role)', await sb.rpc('qz_choose_role', { p_role: 'setter', p_display_name: '바꿈' }));
  show('A-08', `응시자: 내 점수(${att.score})를 99로 바꿈(update)`, await sb.from('qz_attempts').update({ score: 99 }).eq('id', att.id).select());
  show('A-08', '응시자: 점수가 든 응시 행을 직접 넣음(insert)', await sb.from('qz_attempts').insert({ contest_id: before, player_id: me, score: 20, question_order: [], choice_orders: {} }).select());
  const after = await sb.from('qz_attempts').select('score').eq('id', att.id).single();
  show('A-08', '확인: 요청 뒤 내 점수', after);
  await sb.auth.signOut();
  console.table(rows);
  console.log('build-sha:', document.querySelector('[data-testid=build-sha]')?.textContent);
})();
