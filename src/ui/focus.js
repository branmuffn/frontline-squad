// Where the keyboard and screen readers are in the menus (DR-E7, deep review 2026-12). Nothing here is visible: titles get
// no ring, and buttons only get focus back for someone who is using the keyboard.
import { input } from '../core/input.js';
let pointer = false; // the last thing used was a mouse or a finger
let started = false; // the first menu of a visit: leave the focus at the top of the page
const path = []; // open screens, first to last; { id, from: the button that opened the next one }

export function initFocus() {
  document.addEventListener('pointerdown', () => { pointer = true; }, true);
  document.addEventListener('keydown', () => { if (!input.capture) pointer = false; }, true); // not the key picked for a binding
}
const active = () => (document.activeElement && document.activeElement !== document.body ? document.activeElement : null);
const go = (el) => { if (el && el.isConnected) el.focus({ preventScroll: true }); return !!el && document.activeElement === el; };

// Called just before the screens switch: remembers the button that was pressed.
export function leaveScreen() { const top = path[path.length - 1], a = active(); if (top && a && a.closest('#' + top.id)) top.from = a; }
// Called after: a new screen starts at its title (so it is read out), going back returns to the button you came from.
export function enterScreen(id) {
  if (!id) { path.length = 0; return; }
  const at = path.findIndex((s) => s.id === id), back = at >= 0;
  if (at === path.length - 1 && back) return; // the same screen, drawn again
  if (back) path.length = at + 1; else path.push({ id, from: null });
  const top = path[path.length - 1];
  if (back && !pointer && go(top.from)) return;
  if (!started) { started = true; return; }
  const el = document.getElementById(id), h = el && el.querySelector('h2, h1'); if (h) { h.tabIndex = -1; go(h); }
}
// For lists that are rebuilt when one of their buttons is pressed: the new copy of that button gets the focus.
export const keepFocus = (rebuild) => (...args) => {
  const a = pointer ? null : active(), box = a && !a.id && a.parentElement && a.parentElement.closest('[id]');
  const sel = !a ? '' : a.id ? '#' + a.id : box ? `#${box.id} ${a.tagName.toLowerCase()}${[...a.attributes].filter((t) => t.name.startsWith('data-')).map((t) => `[${t.name}="${t.value}"]`).join('')}` : '';
  const r = rebuild(...args);
  if (sel && !a.isConnected) go(document.querySelector(sel));
  return r;
};
// DR-E8: a chosen button (class "sel") also says so to screen readers
export const markSel = (b, on) => { b.classList.toggle('sel', !!on); b.setAttribute('aria-pressed', String(!!on)); };
