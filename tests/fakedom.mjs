// A tiny stand-in for the page (document, window, localStorage) so game modules that touch the DOM can be imported
// and run in plain node, no browser. Elements remember innerHTML / textContent so a test can read what the player would
// see: dom.killfeed.children[0].innerHTML, dom.deathTitle.innerHTML. Import this BEFORE any game module.
// any-object: every property is itself, callable
const any = () => { const f = function () { return p; }; const p = new Proxy(f, { get(t, k) { if (k === Symbol.toPrimitive) return () => 0; if (k === 'then') return undefined; if (k in t && k !== 'name' && k !== 'length') return t[k]; return p; }, set() { return true; }, apply() { return p; }, construct() { return p; } }); return p; };
class El { constructor(tag) { this.tagName = tag; this.children = []; this.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } }; this.classList = { _s: new Set(), add: (...c) => c.forEach((x) => this.classList._s.add(x)), remove: (...c) => c.forEach((x) => this.classList._s.delete(x)), toggle: (c, on) => (on ?? !this.classList._s.has(c)) ? this.classList._s.add(c) : this.classList._s.delete(c), contains: (c) => this.classList._s.has(c) }; this.innerHTML = ''; this.textContent = ''; this.dataset = {}; }
  prepend(e) { this.children.unshift(e); } appendChild(e) { this.children.push(e); return e; } append(e) { this.children.push(e); }
  get lastChild() { const me = this; const c = this.children[this.children.length - 1]; return c ? Object.assign(c, { remove: () => me.children.pop() }) : null; }
  get firstChild() { return this.children[0] || null; }
  remove() {} addEventListener() {} removeEventListener() {} setAttribute() {} getAttribute() { return null; } querySelector() { return new El('div'); } querySelectorAll() { return []; } getBoundingClientRect() { return { width: 0, height: 0, left: 0, top: 0 }; } getContext() { return any(); } insertAdjacentHTML() {} focus() {} blur() {} closest() { return null; } contains() { return false; }
}
const els = {};
globalThis.document = { getElementById: (id) => els[id] || (els[id] = new El('div')), createElement: (t) => new El(t), querySelector: () => new El('div'), querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, body: new El('body'), documentElement: new El('html'), hidden: false, fonts: { ready: Promise.resolve() }, head: new El('head') };
globalThis.window = globalThis; globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.requestAnimationFrame = () => 0; globalThis.innerWidth = 800; globalThis.innerHeight = 400;
try { globalThis.navigator = globalThis.navigator || {}; } catch {}
globalThis.AudioContext = function () { return any(); }; globalThis.Image = function () { return new El('img'); };
export const dom = els;
