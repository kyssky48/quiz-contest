// 생성: 2026-12-10 21:34 (KST)
// Task 12: 화면 이탈 세기(R-LEAVE-1·3, DESIGN 5.3절)와 남은 시간 계산(A-29: 브라우저 시계를 쓰지 않음)
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createLeaveTracker, remainingSeconds } from '../../lib/leave.ts';

function counter() {
  const f = () => {
    f.calls += 1;
  };
  f.calls = 0;
  return f;
}

describe('createLeaveTracker', () => {
  test('탭 전환으로 blur와 숨김이 함께 와도 1번, 돌아왔다가 다시 나가면 2번(PLAN Task 12)', () => {
    const f = counter();
    const t = createLeaveTracker(f);
    t.onBlur();
    t.onVisibility(true);
    assert.equal(f.calls, 1);
    t.onVisibility(false);
    t.onFocus();
    t.onBlur();
    assert.equal(f.calls, 2);
  });

  test('순서가 바뀌어도(숨김 → blur) 1번', () => {
    const f = counter();
    const t = createLeaveTracker(f);
    t.onVisibility(true);
    t.onBlur();
    assert.equal(f.calls, 1);
  });

  test('보이게 되었지만 포커스가 아직 안 왔으면 여전히 자리 비움(다시 세지 않음)', () => {
    const f = counter();
    const t = createLeaveTracker(f);
    t.onBlur();
    t.onVisibility(true);
    t.onVisibility(false);
    t.onVisibility(true);
    assert.equal(f.calls, 1);
  });

  test('숨김만 오고(blur 없이) 다시 보이면 「있음」으로 돌아오고, 다음 숨김에서 다시 센다', () => {
    const f = counter();
    const t = createLeaveTracker(f);
    t.onVisibility(true);
    t.onVisibility(false);
    t.onVisibility(true);
    assert.equal(f.calls, 2);
  });

  test('같은 신호가 반복되면 한 번만', () => {
    const f = counter();
    const t = createLeaveTracker(f);
    t.onBlur();
    t.onBlur();
    t.onFocus();
    t.onFocus();
    assert.equal(f.calls, 1);
  });

  test('포커스 없이 열린 화면은 처음에 세지 않고, 돌아온 뒤 다시 나갈 때 센다', () => {
    const f = counter();
    const t = createLeaveTracker(f, { hidden: false, focused: false });
    t.onBlur();
    assert.equal(f.calls, 0);
    t.onFocus();
    t.onBlur();
    assert.equal(f.calls, 1);
  });

  // 배포 주소 재현(2026-12-14 21:2x): 응시 중 새로 고침만 5번 해도 leave_count가 0,0,0,1,1로 늘어남.
  // 페이지를 내릴 때(beforeunload·pagehide 뒤) 오는 숨김·blur는 다른 탭이나 창으로 옮겨 간 것이 아니다(공고 2.2절 4·8번)
  test('페이지를 내리는 중(onUnload 뒤)에 오는 숨김과 blur는 세지 않는다(새로 고침은 이탈이 아님)', () => {
    const f = counter();
    const t = createLeaveTracker(f);
    t.onUnload();
    t.onVisibility(true);
    t.onBlur();
    assert.equal(f.calls, 0);
  });

  test('bfcache로 다시 보이면(onShow) 다시 세기 시작한다', () => {
    const f = counter();
    const t = createLeaveTracker(f);
    t.onUnload();
    t.onVisibility(true);
    t.onShow({ hidden: false, focused: true });
    t.onBlur();
    assert.equal(f.calls, 1);
  });
});

describe('remainingSeconds', () => {
  const serverNow = '2026-12-15T00:01:00Z';
  const deadline = '2026-12-15T00:05:00Z'; // 서버 시각 기준 4분 남음

  test('서버가 준 마감 시각과 서버 시각의 차에서, 화면을 연 뒤 지난 시간만 뺀다', () => {
    assert.equal(remainingSeconds(deadline, serverNow, 0), 240);
    assert.equal(remainingSeconds(deadline, serverNow, 10_500), 229);
  });

  test('0 아래로 내려가지 않는다', () => {
    assert.equal(remainingSeconds(deadline, serverNow, 300_000), 0);
    assert.equal(remainingSeconds('2026-12-15T00:00:00Z', serverNow, 0), 0);
  });

  test('브라우저 시계(Date.now)와 무관하다', () => {
    const real = Date.now;
    Date.now = () => 0;
    try {
      assert.equal(remainingSeconds(deadline, serverNow, 0), 240);
    } finally {
      Date.now = real;
    }
  });
});
