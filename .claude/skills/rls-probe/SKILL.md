---
name: rls-probe
description: publishable 키로 DB에 직접 요청을 보내 규칙 위반이 막히는지 확인하는 절차(거절 확인). DB 작업(Task 3~7)을 마쳤을 때, 클로드나 리뷰어가 「막았다」고 보고했을 때, 마감 전 재점검(Task 16)에서 쓴다. Supabase MCP나 secret 키로 확인한 결과는 거절의 증거로 쓰지 않는다.
---

<!-- 생성: 2026-12-08 18:37 (KST) -->

# 거절 확인(rls-probe)

## 왜 이 절차인가

- Supabase MCP와 secret 키는 관리자 권한이라 RLS를 거치지 않는다(강의 8.5.1항). 그래서 「막혔다」는 증거는 **publishable 키와 시험 계정의 로그인 토큰으로 보낸 요청의 결과**로만 남긴다
- 공고 3.3절 5번 나.는 「명령과 그 출력을 고치지 않고 붙인 원문」과 「고치기 전 상태임을 보이는 `git log -1 --oneline`」을 요구한다

## 절차

1. 작업 트리 상태를 확인한다: `git status --short`. 고치기 전 판의 증거가 필요하면 변경을 먼저 커밋한다
2. 같은 터미널에서 차례로 실행하고 출력을 **고치지 않고** 파일로 남긴다

   ```powershell
   $d = [System.TimeZoneInfo]::ConvertTimeFromUtc([DateTime]::UtcNow, [System.TimeZoneInfo]::FindSystemTimeZoneById('Korea Standard Time')).ToString('yyyyMMdd-HHmm')
   New-Item -ItemType Directory -Force report/evidence | Out-Null
   & { git log -1 --oneline; npm run test:db 2>&1 } | Tee-Object -FilePath "report/evidence/$d-test-db.txt"
   ```

   - `.env.test`가 없으면 멈추고 사용자에게 알린다. 키 값을 출력하는 명령은 쓰지 않는다
3. 출력에서 실패한 시험을 찾아, 시험 이름에 붙은 악용 사례 번호(A-xx)나 요구사항 번호(R-xx)로 표를 만든다

   | 번호 | 시험 이름 | 결과 | 출력 파일의 줄 |
   |---|---|---|---|

4. 실패가 있으면
   - 「됐다」, 「막았다」고 보고하지 않는다. 실패 출력을 그대로 보여 준다
   - 원인을 먼저 찾고(추측으로 고치지 않음), 고치기 전 판이 커밋되어 있는지 확인한다
   - `report/cases.md`에 사례를 적을 준비를 한다: 클로드의 보고(세션 이름·시각 또는 커밋), 규칙을 알린 곳(공고·보충·PRD의 커밋과 번호), 이 출력 파일, 고친 커밋
5. 모두 통과하면 통과 수, 건너뛴 수, 출력 파일 경로를 보고한다. 건너뛴 시험이 있으면 그 까닭을 적는다

## 하지 않는 것

- Supabase MCP의 `execute_sql`로 거절을 「확인」하지 않는다(관리자 권한이라 항상 통과함)
- 출력을 요약만 하고 원문을 버리지 않는다
- `report/evidence/`에 키나 비밀번호가 찍힌 출력을 남기지 않는다. 찍혔으면 그 파일을 커밋하지 말고 사용자에게 알린다
