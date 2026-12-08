<!-- 생성: 2026-12-08 17:42 (KST) -->

# CLAUDE.md

기말 과제 「공정한 온라인 퀴즈 대회 웹 앱」 저장소. 마감 2026-12-14 23:59(KST).

@AGENTS.md

## 먼저 읽을 문서

- 공고 원문: `docs/기말 과제 공고 261126.md` — 규칙의 최종 기준
- `docs/PRD.md` — 요구사항 `R-…`, 막아야 할 요청 `A-01`~`A-32`
- `docs/DESIGN.md` — DB 구조, 권한, DB 함수, 화면
- `docs/PLAN.md` — 작업 순서(Task 1~17), 작업별 시험
- `docs/TEST-PLAN.md` — 시험 단계와 증거 보관

## 명령어

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 로컬 개발 서버(webpack, WASM 컴파일러) |
| `npm run build:local` | 로컬 빌드(아래 「Windows 주의」 참고) |
| `npm run build` | Vercel이 쓰는 빌드 |
| `npm run test:unit` | 단위 시험(`node --test`, `tests/unit/`) |
| `npm run test:db` | DB 규칙 시험(`.env.test` 필요, `tests/db/`) |
| `npm run test:e2e` | Playwright 화면 시험(`BASE_URL`로 배포 주소 지정) |
| `npx tsc --noEmit` | 타입 검사 |

## 판(버전)

- Next.js 16.5.1(App Router), React 19.3.1, `@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.120.0, `@playwright/test` 1.65.2, Node 26
- 이 판의 Next.js는 학습 자료와 다를 수 있음. 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 해당 문서를 읽음(AGENTS.md)
- `create-next-app` 기본값의 `cacheComponents`, `partialPrefetching`은 끔(로그인 쿠키를 읽는 동적 화면이 대부분이라 단순한 기본 동작을 씀)

## Windows 주의(이 PC)

- 스마트 앱 컨트롤이 서명되지 않은 네이티브 모듈(`@next/swc-win32-x64-msvc`, `@rolldown/binding-win32-x64-msvc`)을 막음. **보안 설정은 끄지 않음**
- 그래서 로컬 Next.js는 `scripts/next-local.mjs`가 WASM 컴파일러(`@next/swc-wasm-nodejs`)를 쓰게 하고, Turbopack 대신 webpack(`--webpack`)으로 실행함. 첫 컴파일이 느림
- Vitest(vite 8, rolldown)는 같은 까닭으로 돌지 않아, 단위·DB 시험은 Node 내장 `node:test`와 TypeScript 타입 제거로 실행함
  - 그래서 `lib/`와 `tests/`는 `@/` 별칭 대신 `.ts` 확장자를 붙인 상대 경로로 import함(`tsconfig.json`의 `allowImportingTsExtensions`)
  - `lib/`에는 타입 제거만으로 실행되는 문법만 씀(enum, 매개변수 속성, namespace 금지)
- KST 확인: `[System.TimeZoneInfo]::ConvertTimeFromUtc([DateTime]::UtcNow, [System.TimeZoneInfo]::FindSystemTimeZoneById('Korea Standard Time'))`

## 규칙 요약(자세한 것은 PRD)

- 접근 제한: Next.js 서버가 publishable 키 + 로그인한 사용자의 토큰으로 접속. 모든 `qz_` 테이블은 RLS를 켜고 쓰기 권한을 회수함. 쓰기는 `security definer` DB 함수로만
- 앱 코드는 Supabase secret 키를 쓰지 않음. secret 키는 로컬 `.env.test`에서 DB 시험 준비에만 씀
- `data-testid`는 공고 2.6절 철자 그대로. `result`의 첫 낱말은 `제출`, `지각`, `막힘`, `실패`
- 시각: 서버(DB `now()`) 기준. 시간대 없는 입력은 KST로 해석
- 자동 제출 없음

## 비밀 값

- `.env.local`, `.env.test`는 커밋하지 않음(`.gitignore`). 키 이름은 `.env.example`에 있음
- 키 값이 출력되는 명령(`cat .env*` 등)을 쓰지 않음. 키는 사용자가 파일에 직접 넣음
- Supabase MCP는 관리자 권한이라 RLS를 거치지 않음. 「막힌다」의 증거는 publishable 키로 보낸 요청의 결과로만 남김

## 서브에이전트와 스킬을 나누는 원칙

- 서브에이전트(`.claude/agents/`): 독립된 맥락에서 코드를 읽고 **판단**하는 일(보안 검토, 표지 검토). 코드를 고치지 않고 보고만 함
- 스킬(`.claude/skills/`): 정해진 **절차를 이 세션에서 실행**하는 일(거절 확인 시험 실행과 결과 정리)
- 서브에이전트의 지적은 그대로 받아들이지 않고, 직접 재현한 결과로 받아들일지 정함

## git

- `main`에 바로 커밋하지 않음. 작업 브랜치에서 커밋하고 사용자 승인 뒤 합침
- 커밋과 푸시는 사용자가 요청할 때만 함
- 새 파일 맨 위에 생성 시각(KST) 주석
