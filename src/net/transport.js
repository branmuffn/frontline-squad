import { encodeSn, encodeSt, decode } from './codec.js';
import { within, loadRelay as askRelay, relayServers, iceList, hasTurn, relayWhy, noRouteMsg, NO_ROUTE } from './ice.js';
// WebRTC transport. Two ways to connect, both ending in a Link (reliable channel + unreliable "fast" channel):
//  1. Room code: a free public signaling broker (PeerJS cloud, library bundled) introduces the peers, then all
//     game traffic flows peer to peer. Google public STUN finds a direct route.
//  2. Manual codes: copy-paste an invite code and a reply code (no server at all; works offline on a LAN).
// The library opens a test connection of its own when it starts, so it only starts with the Multiplayer screen (every
// start of the game paid for that, solo too).
let lib = null;
export const peerLib = () => lib || (lib = import('./peerlib.js').then((m) => m.Peer, (e) => { lib = null; throw e; }));

const opts = () => window.__NET_OPTS || {}; // test hook: { signal: 'localhost:9000', nostun: true, nobroker: true, loopback: true }
// Test-only (__NET_OPTS.loopback): both pages run on one machine, so point our IPv4/mDNS host candidates at 127.0.0.1.
// Lets the mp tests connect where a firewall drops UDP to the LAN address (macOS firewall + headless Chromium). Real play
// never sets __NET_OPTS, so codes are untouched. Manual codes don't trickle: every candidate is in the SDP.
const HOST_CAND = /^(a=candidate:\S+ \d+ \S+ \d+ )(\d{1,3}(?:\.\d{1,3}){3}|[\w-]+\.local)( \d+ typ host)/gm;
const loSdp = (sdp) => (opts().loopback ? sdp.replace(HOST_CAND, (_, head, addr, tail) => head + '127.0.0.1' + tail) : sdp);
// STUN finds a direct route (works for most home networks). When both sides sit behind strict NATs (mobile hotspots,
// carrier-grade NAT, some office/school Wi-Fi) only a TURN relay can forward the traffic. PeerJS's free relay
// (eu-0/us-0.turn.peerjs.com) was shut down by the PeerJS team (late 2023; the names no longer resolve, checked
// 2026-11-15). Built-in relay (2026-11-19): the game's own Vercel function /api/turn hands out short-lived Cloudflare TURN
// logins (api/turn.js), asked for in ice.js when multiplayer starts and kept for the session. It's skipped quietly when
// it isn't set up or can't be reached (offline file, local dev, tests): then only direct links work, as before. A slow
// answer no longer means no relay for the whole session (MP-9): rooms wait at most 2.5 s, and connections made after
// the answer comes in use it (the ICE servers are read per connection).
const STUN = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
export const loadRelay = () => askRelay(opts().nostun || !/^https?:$/.test(location.protocol));
export function customTurn() {
  try { const t = (JSON.parse(localStorage.getItem('frontline_mp_v1')) || {}).turn; if (t && /^turns?:/.test(t.url || '')) return { urls: t.url.trim(), username: (t.user || '').trim(), credential: (t.pass || '').trim() }; } catch {}
  return null;
}
// MP-16: with the relay there, its own STUN does Google's job: fewer addresses (Firefox warns at 5+, gathers slower)
export const iceServers = () => (opts().nostun ? [] : iceList(STUN, customTurn(), relayServers()));
// 'direct' or 'relay' once a link is up (shown next to the player's ping)
export async function routeOf(pc) {
  try {
    const st = await pc.getStats(); let pair = null; const by = new Map();
    st.forEach((r) => { by.set(r.id, r); if (r.type === 'transport' && r.selectedCandidatePairId) pair = r.selectedCandidatePairId; });
    if (!pair) st.forEach((r) => { if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) pair = r.id; });
    const lc = pair && by.get(by.get(pair).localCandidateId), rc = pair && by.get(by.get(pair).remoteCandidateId);
    if (!lc) return '';
    return lc.candidateType === 'relay' || (rc && rc.candidateType === 'relay') ? 'relay' : lc.candidateType === 'host' && rc && rc.candidateType === 'host' ? 'lan' : 'direct';
  } catch { return ''; }
}
const PREFIX = 'frontline-solo-ops-v1-';
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 5 }, () => ALPHA[(Math.random() * ALPHA.length) | 0]).join('');
// A joiner's own name at the broker. Asking the broker for one cost an extra trip (two to four seconds from far away).
const ownId = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : 'p' + newCode() + newCode() + newCode() + newCode());
const FAST = { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 };

function peerOpts() {
  const o = { config: { get iceServers() { return iceServers(); } }, debug: 0 }; // PeerJS reads this for each new connection (MP-9)
  const s = opts().signal;
  if (s) { const [host, port] = s.split(':'); Object.assign(o, { host, port: +port || 9000, path: '/', secure: false, key: 'peerjs' }); }
  return o;
}

// One connection to one peer. send() = reliable + ordered (events), sendFast() = unreliable (snapshots, states).
export class Link {
  constructor(sendRel, relOpen, pc, fast) {
    this._sendRel = sendRel; this._relOpen = relOpen; this.pc = pc; this.fast = fast;
    this.onmsg = null; this.onclose = null; this.closed = false; this.rtt = 0;
    this.heard = Date.now(); // last time anything arrived (net.js drops a link that goes silent)
    if (fast) { fast.binaryType = 'arraybuffer'; fast.onmessage = (e) => this._recv(e.data); }
    this.bytesOut = 0; this.bytesJson = 0; // traffic counters (binary vs what JSON would have cost)
    if (pc) pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') this._end(); });
  }
  _recv(data) { if (this.closed) return; this.heard = Date.now(); if (!this.onmsg) return; let m; try { m = typeof data === 'string' ? JSON.parse(data) : decode(data); } catch { return; } if (!m) return; try { this.onmsg(m); } catch (e) { console.error(e); } }
  _end() { if (this.closed) return; this.closed = true; if (this.onclose) this.onclose(); }
  send(o) { if (!this.closed && this._relOpen()) { const j = JSON.stringify(o); this.bytesRel = (this.bytesRel || 0) + j.length; this._sendRel(j); } }
  sendFast(o) {
    const f = this.fast;
    if (f && f.readyState === 'open') {
      if (f.bufferedAmount >= 65536) return;
      const bin = o.t === 'sn' ? encodeSn(o) : o.t === 'st' ? encodeSt(o) : null; // the 30 Hz traffic goes binary
      if (bin) { f.send(bin); this.bytesOut += bin.byteLength; if (this.measure) this.bytesJson += JSON.stringify(o).length; } else f.send(JSON.stringify(o));
    } else this.send(o);
  }
  close() { try { this._close && this._close(); } catch {} try { this.pc && this.pc.close(); } catch {} this._end(); }
}

function fromPeerConn(conn, noRoute = NO_ROUTE) {
  return new Promise((resolve, reject) => {
    // The broker found the other device but no network route opened between them (no relay, see the relay notes above).
    const t = setTimeout(() => reject(new Error(noRoute)), 20000);
    conn.on('open', () => {
      clearTimeout(t);
      const pc = conn.peerConnection;
      let fast = null; try { fast = pc.createDataChannel('fast', FAST); } catch { fast = null; }
      const L = new Link((s) => conn.send(s), () => conn.open, pc, fast);
      L._close = () => conn.close();
      conn.on('data', (d) => L._recv(typeof d === 'string' ? d : String(d)));
      conn.on('close', () => L._end());
      conn.on('error', () => L._end());
      resolve(L);
    });
    conn.on('error', (e) => { clearTimeout(t); reject(e); });
  });
}

const brokerMsg = (e) => e && e.type === 'peer-unavailable' ? 'Room not found. Check the code (and that the host is still in the lobby).'
  : e && ['network', 'server-error', 'socket-error', 'socket-closed', 'unavailable-id'].includes(e.type) ? 'Can’t reach the matchmaking server. Use the copy-paste codes.'
  : e && e.type === 'browser-incompatible' ? 'This browser doesn’t support WebRTC.' : (e && e.message) || 'Connection failed';

// Host: register a room code with the broker; every joiner arrives as a Link through onLink.
export function hostRoom(onLink, onStatus, want) {
  let peer = null, code = null, dead = false, Peer = null;
  const relay = loadRelay(), takeover = !!want;
  const start = () => {
    if (dead) return;
    code = want || newCode(); want = null; // a migrating host takes over a known code
    const mine = code;
    peer = new Peer(PREFIX + code, peerOpts());
    peer.on('open', () => relay.then(() => { if (!dead && code === mine) onStatus('ready', code); })); // the code shows once the relay is known too
    peer.on('connection', (conn) => { loadRelay(); fromPeerConn(conn).then(onLink).catch(() => {}); }); // a room open past the reuse window asks for a fresh relay login (MP-9)
    peer.on('error', (e) => {
      if (dead) return;
      if (e.type === 'unavailable-id') { peer.destroy(); start(); return; }
      if (e.type === 'peer-unavailable') return;
      onStatus('error', brokerMsg(e));
    });
    peer.on('disconnected', () => { if (!dead) setTimeout(() => { try { if (!dead && peer.disconnected && !peer.destroyed) peer.reconnect(); } catch {} }, 2000); });
  };
  // The relay is asked for while the room opens; only a host who takes over waits for it first (the others come back at once).
  Promise.all([peerLib(), takeover ? relay : null]).then(([P]) => { Peer = P; start(); }, () => { if (!dead) onStatus('error', brokerMsg()); });
  return { get code() { return code; }, close() { dead = true; try { peer && peer.destroy(); } catch {} } };
}

// Client: connect to a room code. Resolves with a Link. Second look, point 4 (2026-12): onStep('found') tells the lobby
// when the host has answered (the room exists), so the status can change during the up to 20 s wait for a route.
// Errors carry the broker's type (err.type), so net.js can tell "that room is gone" (peer-unavailable) from "can't reach
// the broker" (our own network). Test hook __NET_OPTS.fakeRooms: { CODE: 'gone' | 'down' } answers without a broker.
const brokerErr = (e) => Object.assign(new Error(brokerMsg(e)), { type: e && e.type });
export function joinRoom(code, onStep) {
  let peer = null, cancelled = false;
  const fake = opts().fakeRooms && opts().fakeRooms[code.trim().toUpperCase()];
  if (fake) { const p = Promise.reject(brokerErr({ type: fake === 'gone' ? 'peer-unavailable' : 'network' })); p.cancel = () => {}; return p; }
  const relay = loadRelay(); // asked for while the broker answers; read when the connection is made, just below
  const p = peerLib().then((Peer) => new Promise((resolve, reject) => {
    if (cancelled) return reject(new Error('Cancelled.'));
    let conn = null;
    peer = new Peer(ownId(), peerOpts());
    const t = setTimeout(() => reject(new Error('No answer from the host. Check the code, and that the host is still in the lobby.')), 25000);
    peer.on('open', () => relay.then(() => {
      if (cancelled || conn) return; // left meanwhile, or the broker's line came back
      // point 4: was a relay on offer for THIS try? (PeerJS reads the ICE servers when it makes the connection, just below)
      const relayOn = hasTurn(iceServers()), why = relayWhy();
      conn = peer.connect(PREFIX + code.trim().toUpperCase(), { serialization: 'raw', reliable: true });
      const pc = conn.peerConnection; // made at once by PeerJS; its answer arrives only when the host is really there
      if (pc && onStep) pc.addEventListener('signalingstatechange', () => { if (pc.signalingState === 'stable' && pc.remoteDescription) { try { onStep('found'); } catch {} } });
      fromPeerConn(conn, noRouteMsg(relayOn, why)).then((L) => { clearTimeout(t); L.peer = peer; resolve(L); }).catch((e) => { clearTimeout(t); reject(brokerErr(e)); });
    }));
    peer.on('error', (e) => { clearTimeout(t); reject(brokerErr(e)); });
  }));
  p.cancel = () => { cancelled = true; try { peer && peer.destroy(); } catch {} };
  return p;
}

// ---------- manual copy-paste codes ----------
async function pack(obj) {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let out = bytes, tag = 'FL1';
  if (typeof CompressionStream !== 'undefined') {
    out = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); tag = 'FL1Z';
  }
  let s = ''; for (const b of out) s += String.fromCharCode(b);
  return tag + '.' + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function unpack(code) {
  const [tag, body] = String(code).trim().replace(/\s+/g, '').split('.');
  if (!body || (tag !== 'FL1' && tag !== 'FL1Z')) throw new Error('That isn’t a Frontline connection code.');
  const bin = atob(body.replace(/-/g, '+').replace(/_/g, '/'));
  let bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  if (tag === 'FL1Z') bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  return JSON.parse(new TextDecoder().decode(bytes));
}
function gathered(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((r) => {
    const t = setTimeout(r, 4500); // relay candidates can take a moment
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r(); } });
  });
}
function rawPair() {
  const pc = new RTCPeerConnection({ iceServers: iceServers() });
  const rel = pc.createDataChannel('rel', { negotiated: true, id: 0 });
  const fast = pc.createDataChannel('fast', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 });
  const L = new Link((s) => rel.send(s), () => rel.readyState === 'open', pc, fast);
  rel.onmessage = (e) => L._recv(e.data);
  rel.onclose = () => L._end();
  const up = new Promise((res) => { rel.onopen = () => res(L); });
  // MP-7: the wait starts when asked (the host's Accept, the joiner's finished reply), not when the code was made, so a
  // code that sat in a chat app for a minute still works; a link that misses it is closed (no half-connected player).
  let wait = null, quit = false;
  const opened = (ms) => wait || (wait = within(up, ms, 'Couldn’t connect. Make a fresh code and try again.', () => { try { pc.close(); } catch {} })
    .catch((e) => { if (quit) return new Promise(() => {}); throw e; })); // closed on purpose (Back, a fresh code): no error later
  const stop = () => { quit = true; try { pc.close(); } catch {} };
  return { pc, L, opened, stop };
}
const ACCEPT_WAIT = 30000, REPLY_WAIT = 5 * 60000; // host: from Accept; joiner: the host may take minutes to paste the reply
// Host side: make an invite code; accept(replyCode) resolves with the Link.
export async function manualInvite() {
  await Promise.all([loadRelay(), peerLib().catch(() => {})]); // peerjs brings the browser fixes for WebRTC along
  const { pc, opened, stop } = rawPair();
  await pc.setLocalDescription(await pc.createOffer());
  await gathered(pc);
  const code = await pack({ k: 'o', sdp: loSdp(pc.localDescription.sdp) });
  return {
    code,
    async accept(reply) {
      const r = await unpack(reply); if (r.k !== 'a') throw new Error('Paste the REPLY code from your friend here.');
      if (pc.signalingState === 'closed') throw new Error('That invite code has run out. Make a fresh one.');
      await pc.setRemoteDescription({ type: 'answer', sdp: r.sdp });
      return opened(ACCEPT_WAIT);
    },
    close: stop,
  };
}
// Joiner side: take the invite code, return a reply code plus a promise of the Link.
export async function manualReply(invite) {
  const r = await unpack(invite); if (r.k !== 'o') throw new Error('Paste the INVITE code from the host here.');
  await Promise.all([loadRelay(), peerLib().catch(() => {})]); // peerjs brings the browser fixes for WebRTC along
  const { pc, opened, stop } = rawPair();
  await pc.setRemoteDescription({ type: 'offer', sdp: r.sdp });
  await pc.setLocalDescription(await pc.createAnswer());
  await gathered(pc);
  return { code: await pack({ k: 'a', sdp: loSdp(pc.localDescription.sdp) }), link: opened(REPLY_WAIT), close: stop };
}
