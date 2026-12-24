// The phone's Back button or gesture, and the browser's (2026-12-24): it closes what is open, as Esc does. It used to leave
// the game, also from Settings or in the middle of a match. On the main menu with nothing open it leaves, as on any page.
// One spare entry in the browser's history is all it needs: Back uses it up, and the next tap puts one there again.
let armed = false, home = null;

function arm() {
  if (armed || home()) return;
  try { history.pushState({ fl: 1 }, ''); armed = true; } catch (e) { /* embedded page: Back stays the browser's */ }
}
// atHome(): the main menu with nothing open. onBack(): close one thing.
export function initBack(atHome, onBack) {
  home = atHome;
  // after the tap has done its work: a tap that opened something, and any tap in a match
  for (const t of ['click', 'pointerup', 'keyup']) window.addEventListener(t, () => setTimeout(arm, 0), true);
  window.addEventListener('popstate', () => {
    if (!armed) return;
    armed = false;
    if (home()) { history.back(); return; }
    onBack(); arm();
  });
}
