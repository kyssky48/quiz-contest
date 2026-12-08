// 생성: 2026-12-08 17:42 (KST)
// 로컬 Windows에서 next를 실행하는 래퍼.
// 까닭: 이 PC의 스마트 앱 컨트롤이 Next.js의 네이티브 컴파일러(@next/swc-win32-x64-msvc)를 막는다.
// 보안 설정을 끄지 않고, 설치한 WASM 컴파일러(@next/swc-wasm-nodejs)를 쓰게 한다.
// NEXT_TEST_WASM_DIR은 next/dist/build/swc/index.js의 loadWasmRawBindings가 읽는 값이다.
// Vercel(리눅스)은 이 파일을 쓰지 않고 package.json의 "build"를 그대로 실행한다.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const env = { ...process.env };
if (process.platform === 'win32' && !env.NEXT_TEST_WASM_DIR) {
  env.NEXT_TEST_WASM_DIR = path.dirname(require.resolve('@next/swc-wasm-nodejs/wasm.js'));
}
const nextBin = require.resolve('next/dist/bin/next');
const child = spawn(process.execPath, [nextBin, ...process.argv.slice(2)], { stdio: 'inherit', env });
child.on('exit', (code) => process.exit(code ?? 1));
