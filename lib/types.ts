// 생성: 2026-12-10 16:40 (KST)
// DB 함수가 돌려주는 값의 타입(supabase/migrations의 함수 정의와 맞춤)

export type Role = 'setter' | 'player';
export type AttemptStatus = 'in_progress' | 'submitted' | 'late';

// qz_contest_overview
export type ContestOverview = {
  id: string;
  title: string;
  starts_at: string;
  ends_at: string;
  reveal_at: string;
  server_now: string;
  setter_name: string;
  approved_count: number;
  is_setter: boolean;
  my_attempt: { id: string; status: AttemptStatus } | null;
};

export type Choice = { no: number; text: string };

// qz_attempt_view
export type AttemptView = {
  attempt_id: string;
  contest_id: string;
  started_at: string;
  deadline_at: string;
  server_now: string;
  submitted: boolean;
  leave_count: number;
  questions: { question_id: string; body: string; choices: Choice[]; my_choice: number | null }[];
};

// qz_submit_attempt
export type SubmitResult = { status: Exclude<AttemptStatus, 'in_progress'>; score: number };

// qz_my_result(응시가 없으면 null)
export type MyResult = {
  status: AttemptStatus;
  score: number | null;
  revealed: boolean;
  rows: { question_id: string; body: string; my_choice: Choice | null; correct_choice?: Choice }[];
};

// qz_leaderboard
export type LeaderboardRow = { rank: number; display_name: string; score: number; elapsed: number };

// qz_contest_attempts
export type ContestAttemptRow = {
  attempt_id: string;
  display_name: string;
  started_at: string;
  submitted_at: string | null;
  is_late: boolean | null;
  score: number | null;
  leave_count: number;
};
