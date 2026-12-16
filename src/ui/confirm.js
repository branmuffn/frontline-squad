// Second look, point 3 (2026-12): "tap again to confirm" for the pause menu buttons that throw a match away (end it
// for everyone, leave it, quit it, restart it). The first tap only arms the button; a second tap on the SAME button
// within `ms` does the action. After `ms` the button is no longer armed and the next tap starts over.
// No imports, so node can test it: tests/secondlook.mjs.
export const CONFIRM_MS = 4000;
export function makeConfirm(now = () => Date.now(), ms = CONFIRM_MS) {
  let armed = null, at = 0;
  return {
    // true: do it now (second tap in time); false: this tap only armed the button
    tap(id) {
      const t = now();
      if (armed === id && t - at <= ms) { armed = null; return true; }
      armed = id; at = t; return false;
    },
    isArmed(id) { return armed === id && now() - at <= ms; },
    reset() { armed = null; },
  };
}
