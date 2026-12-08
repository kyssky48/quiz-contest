-- 생성: 2026-12-08 22:31 (KST)
-- Task 3 보강: security-reviewer 지적 중 직접 재현된 제약 누락 3건(2026-12-08)
--   1. choices가 빈 배열이면 식이 NULL이 되어 check를 통과함
--   2. btrim 뒤 길이만 검사해 원래 값의 길이 제한이 없고, 탭·전각 공백만 있는 값도 통과함
--   3. qz_attempts에 행 안의 정합성(지각이면 0점 등) 제약이 없음
-- 「보이는 글자」: 공백류([:space:], NBSP, 전각 공백 U+3000, 폭 없는 공백 등)가 아닌 글자가 하나 이상 있음.
-- 앞뒤 공백 지우기는 Task 4·5의 DB 함수가 저장 전에 한다. 이 제약은 함수가 실수했을 때 잡는 2차 방어선이다.

-- ---------------------------------------------------------------
-- 1·2. 글 열: 원래 값에 길이 제한, 보이는 글자 1개 이상
-- ---------------------------------------------------------------

alter table public.qz_profiles drop constraint qz_profiles_display_name_check;
alter table public.qz_profiles add constraint qz_profiles_display_name_check check (
  char_length(display_name) between 1 and 30
  and display_name ~ '[^[:space:]  ᠎ -​    　﻿]'
);

alter table public.qz_contests drop constraint qz_contests_title_check;
alter table public.qz_contests add constraint qz_contests_title_check check (
  char_length(title) between 1 and 100
  and title ~ '[^[:space:]  ᠎ -​    　﻿]'
);

alter table public.qz_questions drop constraint qz_questions_body_check;
alter table public.qz_questions add constraint qz_questions_body_check check (
  char_length(body) between 1 and 500
  and body ~ '[^[:space:]  ᠎ -​    　﻿]'
);

-- 빈 배열이나 null 원소로 식이 NULL이 되면 거절되도록 coalesce(..., false)로 감쌈
alter table public.qz_questions drop constraint qz_questions_choices;
alter table public.qz_questions add constraint qz_questions_choices check (
  coalesce(
    cardinality(choices) = 4
    and array_ndims(choices) = 1
    and array_lower(choices, 1) = 1
    and array_position(choices, null) is null
    and char_length(choices[1]) between 1 and 200
    and char_length(choices[2]) between 1 and 200
    and char_length(choices[3]) between 1 and 200
    and char_length(choices[4]) between 1 and 200
    and choices[1] ~ '[^[:space:]  ᠎ -​    　﻿]'
    and choices[2] ~ '[^[:space:]  ᠎ -​    　﻿]'
    and choices[3] ~ '[^[:space:]  ᠎ -​    　﻿]'
    and choices[4] ~ '[^[:space:]  ᠎ -​    　﻿]',
    false
  )
);

-- ---------------------------------------------------------------
-- 3. qz_attempts: 행 안의 정합성(R-SUB-4·7, A-08·11·28)
--    「5분 넘으면 지각」의 시각 경계는 보충 1번 규칙과 얽혀 있어 Task 6 함수가 맡는다
-- ---------------------------------------------------------------

alter table public.qz_attempts
  -- 지각은 제출한 응시에만 있고, 점수는 0
  add constraint qz_attempts_late_zero check (not is_late or (submitted_at is not null and score = 0)),
  add constraint qz_attempts_submitted_after_start check (submitted_at is null or submitted_at >= started_at),
  add constraint qz_attempts_score_max check (score is null or score <= cardinality(question_order)),
  -- 승인 문항 5~20개일 때만 응시를 시작한다(R-ATT-2)
  add constraint qz_attempts_question_count check (cardinality(question_order) between 5 and 20),
  -- 문항 id → 선택지 순서 객체
  add constraint qz_attempts_choice_orders_object check (jsonb_typeof(choice_orders) = 'object');
