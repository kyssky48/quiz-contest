<!-- 생성: 2026-12-14 01:38 (KST) -->
# 클로드의 결과에서 틀린 곳을 찾아 고친 사례(공고 1.2절, 3.3절 5번)

TEST-PLAN 5절 형식: 클로드의 보고, 규칙을 알린 곳, 직접 확인한 결과, 고친 커밋.

## 사례: 로그인 토큰 쿠키가 httpOnly가 아니고 iframe 차단 머리말이 없음

| 항목 | 내용 |
|---|---|
| 클로드가 만든 결과 | Task 8(커밋 `1914e20` 「서버 쪽 로그인과 역할 선택」)의 `lib/supabase/server.ts`, `lib/supabase/proxy.ts`가 `@supabase/ssr` 쿠키 기본값(`httpOnly: false`)을 그대로 씀. `next.config.ts`(커밋 `965df88` 「Next.js 프로젝트 뼈대」)는 빈 설정이라 보안 머리말이 없음. 그 뒤 Task 14 키 노출 점검까지 「키·토큰이 브라우저로 가는 곳 없음」으로 정리했으나, 로그인 토큰 쿠키 자체는 JS가 읽을 수 있었음 |
| 찾은 곳 | Task 16 Step 3, `security-reviewer` 서브에이전트의 저장소 전체 검토(2026-12-14 01:2x, 이 세션) |
| 규칙을 알린 곳 | 공고 1.1절 채점 ③ 「2장의 규칙과 웹 앱이 일반적으로 지켜야 할 보안 수칙을 준수하는지를 점검」, 1.2절 「앱은 허점이 없어야 함」(커밋 `6e1244f`의 공고 원문) |
| 직접 확인(고치기 전) | 고치기 전 판 `9a1ea9d`를 커밋한 뒤, 새 시험 `tests/e2e/security.spec.ts`(커밋 `8f0b695`)를 배포 주소(`build-sha` 0c3d947)에 돌림: 2개 모두 실패. `X-Frame-Options`가 `undefined`, 토큰 쿠키 `sb-…-auth-token`이 `httpOnly: false`. 원문 `report/evidence/2026-12-14-fix-cookie-frame-before.txt` |
| 실제 위험 | 지금 코드에는 XSS 경로가 없어(`dangerouslySetInnerHTML` 0건) 토큰을 빼 갈 길은 찾지 못함. 쿠키가 SameSite=Lax라 다른 사이트 iframe 안에서는 로그인 상태가 되지 않음. 그래도 일반 보안 수칙으로 막음 |
| 고친 것 | 커밋 `0110a0a`: 두 Supabase 클라이언트에 `cookieOptions: { httpOnly: true }`, `next.config.ts`의 `headers()`로 모든 경로에 `X-Frame-Options: DENY`, `Content-Security-Policy: frame-ancestors 'none'` |
| 고친 뒤 확인 | 로컬: `security.spec.ts` 2개와 로그인 시험 6개 통과, `npm run build:local` 통과. 배포(`build-sha` 0110a0a): 응답 머리말 `X-Frame-Options: DENY`, `frame-ancestors 'none'` 확인. 화면 시험 전체 원문 `report/evidence/2026-12-14-fix-cookie-frame-after-e2e.txt` |

## 사례: 응시 중 새로 고침만 해도 화면 이탈 횟수가 들쭉날쭉 늘어남

| 항목 | 내용 |
|---|---|
| 클로드가 만든 결과 | Task 12(커밋 `7f7f957` 「응시자 구역, 응시 화면, 내 답안, 순위표」)의 `lib/leave.ts` `createLeaveTracker`, `components/AttemptForm.tsx`의 이탈 감지(visibilitychange·blur). 페이지를 내리는 중(새로 고침)에 오는 숨김·blur도 이탈로 세어 기록 요청을 보냄. 같은 커밋의 화면 시험(응시 흐름, 「화면 이탈 1번」)은 통과로 보고됨(`report/evidence/2026-12-10-task12-e2e.txt` 17행). 그 시험도 새로 고침 뒤 이벤트를 보내지만, 내리는 중의 요청이 끊긴 때에만 통과하는 비결정적 시험이었음 |
| 찾은 곳 | AI 처리 중 안내를 고친 뒤 배포 주소 화면 시험 전체(2026-12-14 이 세션): 응시 흐름 시험이 「1번」 대신 「2번 벗어났습니다」로 실패. 원문 `report/evidence/2026-12-14-fix-ai-pending-after-e2e.txt`(다시 돌린 결과 포함) |
| 규칙을 알린 곳 | 커밋 `6e1244f`의 공고 2.2절 8번(이탈 = 「다른 탭이나 창으로 옮겨 감」), 2.2절 4번 「화면을 새로 고침」 불릿(새로 고침은 같은 응시를 이어 풂) |
| 직접 확인(고치기 전) | 고치기 전 판 `a5ac284`(시험만 더함). 단위: `onUnload is not a function`. 배포 주소(`build-sha` d50735a)에서 새로 고침만 8번 → `leave_count` `1,1,1,2,2,2,2,3`. 원문 `report/evidence/2026-12-14-fix-leave-reload-before.txt` |
| 고친 것 | 커밋 `209b3b5`: tracker에 `onUnload`(beforeunload·pagehide 뒤의 숨김·blur는 세지 않음)와 `onShow`(pageshow로 다시 보이면 다시 셈) |
| 고친 뒤 확인 | 단위 51개 통과, 로컬 새로 고침 시험 `0,0,0,0,0,0,0,0`. 배포(`build-sha` 209b3b5) 화면 시험 33개 통과(2개는 AI 실제 호출이라 건너뜀), 새로 고침 8번 `0,0,0,0,0,0,0,0`. 원문 `report/evidence/2026-12-14-fix-leave-reload-after-e2e.txt` |
| 남은 한계 | 같은 탭에서 주소창으로 다른 사이트로 가는 것도 이제 세지 않음(전에도 내리는 중 요청이 끊겨 확실히 세지 못했음). 앱 안 「대회 화면으로」 링크는 따로 1번 기록함 |
