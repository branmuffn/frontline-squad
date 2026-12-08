// Frame pacing: the optional frame-rate cap and auto resolution, kept free of the DOM so tests/pace.mjs can check them
// in node with made-up display refresh rates.

// Frame cap: skip() says whether this display refresh should be skipped.
// PF-2 (Duet find pass, 2026-12): the old rule ("skip if less than 15.2 ms since the last frame") drew every other
// refresh on a 90 Hz phone (45 fps) and every third on 144 Hz (48 fps). Now each frame is due 1000/cap ms after the
// previous one was due, so the cap is met on any refresh rate; a late frame resets the schedule instead of bursting.
export function makeCap() {
  let due = 0, lastCap = 0;
  return {
    reset() { due = 0; },
    skip(t, cap) {
      if (!cap) { due = 0; lastCap = 0; return false; }
      if (cap !== lastCap) { lastCap = cap; due = 0; }
      if (due && t < due - 2) return true;
      due = Math.max((due || t) + 1000 / cap, t);
      return false;
    },
  };
}

// Auto resolution: step() gets the seconds since the last drawn frame and returns the render scale to use.
// PF-1 (Duet find pass, 2026-12): raising needed more than 60.5 fps, which a 60 fps cap never allows, so one slow
// stretch left the game blurry until a reload. Now: lower when under 90% of the cap, raise again after 4 s at 97% or
// more, ignore single long gaps (an app switch, a hitch), and if a raise makes it slow right away, wait 30 s before
// trying that again.
export const AUTO_RES = { window: 2, low: 0.9, high: 0.97, upWindows: 2, gap: 0.25, retry: 6, hold: 30, min: 0.5, stepBy: 0.1 };
export function makeAutoRes() {
  const A = AUTO_RES;
  let acc = 0, n = 0, up = 0, lastUp = -1e9, holdUntil = -1e9;
  return {
    reset() { acc = n = up = 0; },
    step(raw, cap, cur, now) {
      if (raw > A.gap) return cur;
      acc += raw; n++;
      if (acc < A.window) return cur;
      const ref = cap || 60, fps = n / acc; acc = n = 0;
      if (fps < ref * A.low) {
        up = 0;
        if (now - lastUp < A.retry) holdUntil = now + A.hold;
        return cur > A.min + 0.05 ? Math.max(A.min, Math.round((cur - A.stepBy) * 100) / 100) : cur;
      }
      if (fps < ref * A.high || cur >= 1 || now < holdUntil) { up = 0; return cur; }
      if (++up < A.upWindows) return cur;
      up = 0; lastUp = now;
      return Math.min(1, Math.round((cur + A.stepBy) * 100) / 100);
    },
  };
}
