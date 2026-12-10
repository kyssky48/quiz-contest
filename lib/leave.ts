// 생성: 2026-12-10 21:34 (KST)
// 응시 화면에서 쓰는 계산(브라우저와 시험에서 함께 씀. 타입 제거만으로 실행되는 문법만)

/**
 * 화면 이탈 세기(R-LEAVE-1·3, DESIGN 5.3절). 「자리 비움」 = 탭이 숨었거나 창이 포커스를 잃음.
 * 「있음 → 자리 비움」으로 바뀔 때만 onLeave를 부른다(탭 전환에서 blur와 visibilitychange가 함께 와도 1번)
 */
export function createLeaveTracker(
  onLeave: () => void,
  initial: { hidden: boolean; focused: boolean } = { hidden: false, focused: true },
): { onVisibility(hidden: boolean): void; onBlur(): void; onFocus(): void } {
  let hidden = initial.hidden;
  let focused = initial.focused;
  let away = hidden || !focused;

  function update() {
    const nowAway = hidden || !focused;
    if (nowAway && !away) onLeave();
    away = nowAway;
  }

  return {
    onVisibility(h: boolean) {
      hidden = h;
      // 다시 보이면 대개 포커스도 함께 돌아온다. 포커스가 안 왔다면 blur 상태로 남는다
      update();
    },
    onBlur() {
      focused = false;
      update();
    },
    onFocus() {
      focused = true;
      update();
    },
  };
}

/** 남은 시간(초). 서버가 준 마감 시각과 서버 시각의 차에서 화면을 연 뒤 지난 시간만 뺀다(A-29: 브라우저 시계 안 씀) */
export function remainingSeconds(deadlineAt: string, serverNow: string, elapsedMs: number): number {
  const ms = new Date(deadlineAt).getTime() - new Date(serverNow).getTime() - elapsedMs;
  return Math.max(0, Math.floor(ms / 1000));
}
