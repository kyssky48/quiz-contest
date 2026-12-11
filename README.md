<!-- 생성: 2026-12-08 17:42 (KST) -->

# 공정한 온라인 퀴즈 대회

- 제출자: 1929 김연서
- 앱 주소: https://quiz-contest-bice.vercel.app

## 쓰는 법

처음 로그인(이메일·비밀번호 또는 깃허브)하면 역할(출제자/응시자)과 표시 이름을 고릅니다. 한 번 정하면 바꿀 수 없습니다.

- **출제자**
  - 첫 화면의 「대회 개최」에서 제목과 시작·종료 시각(한국 시각)을 저장합니다.
  - 대회 화면에서 자료를 붙여 넣고, 문항을 직접 저장하거나 「AI 초안」으로 초안을 만듭니다. 문항에는 본문, 선택지 4개, 정답, 판단 기준, 근거 문장, 근거 출처가 들어갑니다.
  - 확인한 문항을 5~20개 승인합니다. 대회가 시작되면 문항을 바꿀 수 없고, 응시 목록에서 점수와 화면 이탈 횟수를 봅니다.
- **응시자**
  - 첫 화면에서 대회를 골라, 진행 중일 때 「응시 시작」을 누릅니다.
  - 한 화면에 나온 문항을 모두 풀고 5분 안에 직접 제출합니다. 자동 제출은 없습니다. 5분이 지나 내면 지각(0점)이고 순위표에 오르지 않습니다.
  - 제출 뒤 대회 화면에서 내 답안을 보고, 정답은 종료 5분 뒤부터 함께 보입니다.
- **외부인**(로그인 안 함): 첫 화면의 대회 링크에서 순위표를 봅니다.

## 접근 제한 방식

**2가지 방식을 함께 씀.** 자세한 것은 `docs/DESIGN.md` 2~4절.

1. **강의 7장 방식**
   - Next.js 서버가 publishable 키와 로그인한 사용자의 토큰으로 Supabase에 접속합니다.
   - 화면에 필요한 값만 골라 브라우저로 보냅니다.
   - Supabase secret 키는 앱 코드와 Vercel에 두지 않습니다.
2. **강의 8장 방식**
   - 모든 `qz_` 테이블에 RLS를 켜고 쓰기 권한을 회수했습니다.
   - 쓰기와 규칙 검사(시각, 문항 수, 한 번 응시, 정답 공개 시각, 지각 등)는 `security definer` DB 함수에서만 합니다.
   - 그래서 publishable 키로 DB에 직접 요청해도 규칙이 지켜집니다.

## DB 구조의 변경

공고 2.7.3항의 테이블과 열은 이름 그대로 두고, 아래만 더했습니다(`docs/DESIGN.md` 4.1절).

| 테이블 | 더한 것 | 까닭 |
|---|---|---|
| `qz_profiles` | `created_at` | 만든 시각 |
| `qz_contests` | `created_at` | 만든 시각 |
| `qz_contest_sources`(**새 테이블**) | `contest_id`(PK), `source_text`, `updated_at` | 대회의 자료. 대회 목록은 외부인도 읽지만 자료는 출제자만 읽게 하려고 테이블을 나눔 |
| `qz_questions` | `criterion`, `evidence`, `evidence_source`, `origin`, `created_at`, `updated_at` | 판단 기준, 근거 문장, 근거 출처, 초안을 만든 방법(`manual`/`ai`) |
| `qz_attempts` | `is_late`, `leave_count`, `question_order`, `choice_orders` | 지각 제출, 화면 이탈 횟수, 이 응시의 문항 순서와 선택지 순서 |
| `qz_responses` | `updated_at` | 답을 바꾼 시각 |

- `qz_questions.correct_choice`와 `qz_responses.choice`는 섞기 전 선택지 번호(1~4)입니다.
- `qz_attempts`에 `unique (contest_id, player_id)`를 두어 한 대회에 한 번만 응시합니다.

## 문서 경로

| 문서 | 경로 |
|---|---|
| PRD | `docs/PRD.md` |
| 설계 | `docs/DESIGN.md` |
| 구현 계획 | `docs/PLAN.md` |
| 시험 계획 | `docs/TEST-PLAN.md` |
| 커스텀 명령어 | `.claude/commands/` |
| 서브에이전트 | `.claude/agents/` |
| 스킬 | `.claude/skills/` |
