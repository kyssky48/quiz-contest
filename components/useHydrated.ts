// 생성: 2026-12-10 21:34 (KST)
// 화면이 연결(hydration)되었는지. 연결 전에는 단추의 처리 함수가 없어 누른 것이 사라지거나 브라우저 기본 제출이 일어나므로,
// 단추를 막아 두는 데 쓴다(자동화 도구는 단추가 풀리기를 기다린다)
'use client';

import { useEffect, useState } from 'react';

export function useHydrated(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready;
}
