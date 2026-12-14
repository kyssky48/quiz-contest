// 생성: 2026-12-10 21:34 (KST)
// 응시 화면에서 쓰는 계산(브라우저와 시험에서 함께 씀. 타입 제거만으로 실행되는 문법만)

/**
 * 화면 이탈 세기(R-LEAVE-1·3, DESIGN 5.3절). 「자리 비움」 = 탭이 숨었거나 창이 포커스를 잃음.
 * 「있음 → 자리 비움」으로 바뀔 때만 onLeave를 부른다(탭 전환에서 blur와 visibilitychange가 함께 와도 1번).
 * 페이지를 내리는 중(onUnload 뒤: 새로 고침, 다른 주소로 이동)에 오는 숨김·blur는 세지 않는다.
 * 다른 탭이나 창으로 옮겨 간 것이 아니고(공고 2.2절 4·8번), 내리는 중의 기록 요청은 닿기도 끊기기도 해 횟수가 들쭉날쭉했음
 */
export function createLeaveTracker(
  onLeave: () => void,
  initial: { hidden: boolean; focused: boolean } = { hidden: false, focused: true },
): {
  onVisibility(hidden: boolean): void;
  onBlur(): void;
  onFocus(): void;
  onUnload(): void;
  onShow(now: { hidden: boolean; focused: boolean }): void;
} {
  let hidden = initial.hidden;
  let focused = initial.focused;
  let away = hidden || !focused;
  let unloading = false;

  function update() {
    const nowAway = hidden || !focused;
    if (nowAway && !away && !unloading) onLeave();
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
    /** beforeunload·pagehide: 이제부터 오는 숨김·blur는 페이지를 내리는 것이므로 세지 않는다 */
    onUnload() {
      unloading = true;
    },
    /** pageshow(bfcache로 다시 보임): 지금 상태에서 다시 세기 시작한다 */
    onShow(now: { hidden: boolean; focused: boolean }) {
      unloading = false;
      hidden = now.hidden;
      focused = now.focused;
      away = hidden || !focused;
    },
  };
}

/** 남은 시간(초). 서버가 준 마감 시각과 서버 시각의 차에서 화면을 연 뒤 지난 시간만 뺀다(A-29: 브라우저 시계 안 씀) */
export function remainingSeconds(deadlineAt: string, serverNow: string, elapsedMs: number): number {
  const ms = new Date(deadlineAt).getTime() - new Date(serverNow).getTime() - elapsedMs;
  return Math.max(0, Math.floor(ms / 1000));
}
