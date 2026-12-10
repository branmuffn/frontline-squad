// PH-8 (Duet find pass, option C; Brian 2026-12-10): ask the browser to keep the profile (navigator.storage.persist)
// without a surprise question at the player's first tap. Firefox shows a "store data on this device?" question while
// the permission is still open ('prompt'); Chromium and Safari decide silently and never ask. So the first tap asks
// only where no question can show; otherwise the ask waits for Export profile, when the player is already thinking
// about keeping their progress. Firefox on iPhone (FxiOS) is Safari underneath, so it counts as silent.

// state: the 'persistent-storage' permission ('granted' | 'denied' | 'prompt' | 'unknown'); gecko: real Firefox.
// Returns 'now' (ask at the first tap), 'export' (ask only on Export profile) or 'never'.
export function persistPlan(state, gecko) {
  if (state === 'granted') return 'now'; // already allowed: asking is silent
  if (state === 'denied') return 'never'; // the player said no; never ask again
  return gecko ? 'export' : 'now'; // 'prompt' or unknown: only Firefox would show a question
}

export const isGecko = (ua) => /\bFirefox\//.test(String(ua || ''));

// firstTap: true for the game's first pointerdown, false for the Export profile button.
export function requestPersist(firstTap) {
  try {
    const st = navigator.storage;
    if (!st || !st.persist || !st.persisted) return Promise.resolve('none');
    return st.persisted().then((kept) => {
      if (kept) return 'kept';
      const perm = navigator.permissions && navigator.permissions.query
        ? navigator.permissions.query({ name: 'persistent-storage' }).then((r) => r.state, () => 'unknown')
        : Promise.resolve('unknown');
      return perm.then((state) => {
        const plan = persistPlan(state, isGecko(navigator.userAgent));
        if (plan === 'now' || (plan === 'export' && !firstTap)) return st.persist().then(() => 'asked');
        return plan === 'export' ? 'waiting' : 'never';
      });
    }).catch(() => 'error');
  } catch (e) { return Promise.resolve('error'); }
}
