// Player-to-player network. The first player in a world hosts it in their browser; the others
// connect straight to them over WebRTC. PeerJS's free public broker only introduces the browsers.
// When the host leaves, the player next in line takes over with the latest save of the world.
import { Sim } from './host/sim.js';
import { TICK, PROTOCOL } from './shared/defs.js';

const PREFIX = 'evolved-world-', PART = 5000; // the same name for every version: a player whose page is older is told to reload, instead of quietly opening a world of their own
const sleep = ms => new Promise(r => setTimeout(r, ms));
// What the player is told when a shared world cannot be reached. Never open a world of one's own instead: friends who
// typed the same code would then each play alone, and their chat would go nowhere
const NO_NET = 'Could not reach the game network. Check your internet connection and try again.';
const BLOCKED = 'The world is there, but your computer could not connect to its host. Some networks (mobile data, school or office Wi-Fi, VPNs) block direct connections between players. Try another network, or let the other player host.';
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch { /* private mode or full */ } },
};
export { store };

async function sha(s) {
  s = 'first-step ' + s; // the game's old name; changing it would cut everybody off from their base
  if (globalThis.crypto?.subtle) return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
  let a = 0x811c9dc5, b = 5381; for (const c of s) { a = Math.imul(a ^ c.charCodeAt(0), 16777619); b = Math.imul(b, 33) ^ c.charCodeAt(0); } return (a >>> 0).toString(16) + (b >>> 0).toString(16) + 'weak';
}

// Timers in hidden tabs slow down to once a second, which would freeze the world for everybody.
// Timers inside a worker do not.
const ticks = new Set();
try { new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),25)'], { type: 'text/javascript' }))).onmessage = () => ticks.forEach(f => f()); }
catch { setInterval(() => ticks.forEach(f => f()), 25); }

// long texts travel in numbered parts
function sendText(conn, s) {
  if (s.length <= PART) return conn.send(s);
  const n = Math.ceil(s.length / PART);
  for (let i = 0; i < n; i++) conn.send(`~${i}/${n}:` + s.slice(i * PART, (i + 1) * PART));
}
function joiner(use, maxParts) {
  let parts = [];
  return d => {
    if (typeof d !== 'string' || d[0] !== '~') return use(d);
    const c = d.indexOf(':'), [i, n] = d.slice(1, c).split('/').map(Number);
    if (!(n <= maxParts)) return;
    if (i === 0) parts = [];
    if (i !== parts.length) return;
    parts.push(d.slice(c + 1));
    if (parts.length === n) { const s = parts.join(''); parts = []; use(s); }
  };
}

class Host {
  constructor(room, peer, opt) {
    this.room = room; this.peer = peer; this.remote = new Map(); this.last = performance.now(); this.beat = 0;
    this.sim = new Sim(store.get('fs-world-' + room), opt);
    this.tick = () => {
      const now = performance.now(); let n = 0; if (this.paused) { this.last = now; return; }
      while (now - this.last >= 1000 / TICK) { this.last += 1000 / TICK; if (n++ < 6) this.sim.tick(); }
      if (now - this.beat > 10000) { this.beat = now; this.share(); }
    };
    ticks.add(this.tick);
    peer?.on('connection', c => this.accept(c));
    peer?.on('disconnected', () => setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 3000));
  }
  async receive(cid, d) {
    if (typeof d === 'string' && d.startsWith('{"t":"hello"')) { // saves never hold the secret itself, only its fingerprint
      try { const m = JSON.parse(d); m.key = await sha(String(m.key)); d = JSON.stringify(m); } catch { return; }
    }
    this.sim.receive(cid, d);
  }
  accept(c) {
    c.on('open', () => {
      const cid = this.sim.connect(m => { if (c.open) typeof m === 'string' ? sendText(c, m) : c.send(m); }), info = { c, seen: performance.now() };
      this.sim.conns.get(cid).busy = () => (c.dataChannel?.bufferedAmount ?? 0) > 200000;
      this.remote.set(cid, info);
      const take = joiner(d => this.receive(cid, d), 8), drop = () => { if (this.remote.delete(cid)) this.sim.disconnect(cid); };
      c.on('data', d => { info.seen = performance.now(); take(d); });
      c.on('close', drop); c.on('error', drop); info.drop = drop;
    });
  }
  share() {
    const s = this.sim.save(), text = JSON.stringify(s); store.set('fs-world-' + this.room, text);
    const now = performance.now(); let rank = 0; this.round = (this.round ?? 0) + 1;
    for (const r of [...this.remote.values()]) {
      if (now - r.seen > 15000) { r.c.close(); r.drop(); continue; }
      if (rank < 2 || this.round % 4 === 0) sendText(r.c, `{"t":"save","save":${text}}`);
      sendText(r.c, `{"t":"rank","r":${rank++}}`);
    }
  }
  stop(cid) {
    if (this.stopped) return; this.stopped = true; ticks.delete(this.tick); this.beat = 1e15; this.sim.disconnect(cid); this.share(); // the host's own body stays behind too
    for (const r of this.remote.values()) sendText(r.c, '{"t":"bye"}');
    setTimeout(() => this.peer?.destroy(), 150);
  }
}

export class Net {
  // on: { message(data), status(text), joined({room, hosting, online}), lost() }
  constructor(on, token, name, recKey = 'fs-rec') { this.on = on; this.baseKey = recKey; this.solo = false; this.token = token; this.name = name; this.rank = 0; this.gen = 0; addEventListener('pagehide', () => this.leave()); }

  get recKey() { return this.baseKey + (this.solo ? '-solo' : ''); } // the island you play alone keeps its own record
  pause(on) { if (this.solo && this.host) this.host.paused = on; }
  send(m) { const s = typeof m === 'string' || m instanceof ArrayBuffer ? m : JSON.stringify(m); if (this.host) this.host.receive(this.cid, s); else if (this.conn?.open) typeof s === 'string' ? sendText(this.conn, s) : this.conn.send(s); }
  hello() { this.send({ t: 'hello', v: PROTOCOL, key: this.token, name: this.name, look: this.look, rec: store.get(this.recKey) }); }

  // room: 'w1', 'w2'… for public worlds (moves on when full) or a private code
  async play(room, isPublic, solo = false) {
    const gen = ++this.gen; this.isPublic = isPublic; this.solo = solo; if (solo) return this.offline(room);
    if (typeof Peer === 'undefined' || !navigator.onLine) return this.on.lost(NO_NET);
    let k = isPublic ? +room.slice(1) || 1 : 0;
    for (let i = 0; i < 12 && gen === this.gen; i++) {
      const r = await this.enter(isPublic ? 'w' + k : room, 0, gen);
      if (r === 'ok' || gen !== this.gen) return;
      if (r === 'offline') return this.on.lost(NO_NET);
      if (isPublic && (r === 'full' || r === 'unreachable')) { k++; continue; }
      return this.on.lost(r === 'full' ? 'This world is full (30 players).' : r === 'version' ? 'Someone in this world has another version of the game. Everyone should reload the page (F5).' : r === 'blocked' ? BLOCKED : 'Could not reach this world. Try again, or pick another code.');
    }
  }
  async enter(room, rank, gen) {
    let stuck = 0, down = 0; // stuck: the host is there but does not answer; down: the broker did not answer
    for (let i = 0; i < 5 && gen === this.gen; i++) {
      this.on.status(i ? 'Still looking for the world…' : 'Looking for the world…');
      const j = await this.join(room); if (j === 'offline') { if (++down >= 3) return 'offline'; await sleep(1500); continue; } if (j !== 'none' && j !== 'timeout') return j;
      if (j === 'none' && rank) { await sleep(rank * 1600); rank = 0; continue; } // give the player before us a chance
      this.on.status('Opening the world…');
      const h = await this.open(room); if (h === 'ok') return h;
      if (h === 'taken' && j === 'timeout') stuck++; else if (h === 'offline' && ++down >= 3) return 'offline';
      await sleep(1200 + Math.random() * 1500);
    }
    return stuck >= 2 ? 'blocked' : 'unreachable';
  }
  me() { // our own line to the broker
    if (this.peer && !this.peer.destroyed && this.peer.open) return Promise.resolve(this.peer);
    this.peer?.destroy();
    return new Promise(res => { const p = this.peer = new Peer(), t = setTimeout(() => res(null), 9000); p.on('open', () => { clearTimeout(t); res(p); }); p.on('error', e => { if (!p.open) { clearTimeout(t); res(null); } this.peerError?.(e); }); });
  }
  async join(room) {
    const p = await this.me(); if (!p) return 'offline';
    return new Promise(res => {
      const c = p.connect(PREFIX + room, { reliable: true, serialization: 'raw' }); let done = false;
      const end = r => { if (done) return; done = true; clearTimeout(t); this.peerError = null; if (r !== 'ok') c.close(); res(r); };
      const t = setTimeout(() => end('timeout'), 10000);
      this.peerError = e => { if (e.type === 'peer-unavailable') end('none'); };
      c.on('open', () => {
        this.conn = c; this.room = room; this.heard = performance.now(); const gen = this.gen;
        c.on('data', joiner(d => {
          this.heard = performance.now();
          if (typeof d === 'string') {
            if (!done) { const m = JSON.parse(d); if (m.t === 'no') return end(m.why === 'twice' ? 'full' : m.why); if (m.t === 'welcome') { end('ok'); this.watch(gen); this.on.joined({ room, hosting: false, online: true }); } else return; }
            if (d.startsWith('{"t":"save"')) return store.set('fs-world-' + room, d.slice('{"t":"save","save":'.length, -1));
            if (d.startsWith('{"t":"rank"')) { this.rank = JSON.parse(d).r; return; }
            if (d.startsWith('{"t":"bye"')) return this.hostGone(gen);
            if (d.startsWith('{"t":"no"')) { this.leave(); return this.on.lost('You opened the game in another tab.'); }
          }
          this.on.message(d);
        }, 4000));
        c.on('close', () => done && this.conn === c && this.hostGone(gen));
        this.hello();
      });
    });
  }
  watch(gen) { // a host that says nothing for 8 seconds is gone
    let ping = 0; const f = () => {
      if (gen !== this.gen || this.host) return ticks.delete(f);
      const now = performance.now(); if (now > ping) { ping = now + 2000; this.send({ t: 'ping', c: now }); }
      if (now - this.heard > 8000) { ticks.delete(f); this.hostGone(gen); }
    }; ticks.add(f);
  }
  async hostGone(gen) {
    if (gen !== this.gen) return; const now = ++this.gen, room = this.room; this.conn?.close(); this.conn = null;
    this.on.moving?.();
    const r = await this.enter(room, this.rank, now); if (r === 'ok' || now !== this.gen) return;
    if (this.isPublic && r !== 'offline') return this.play('w1', true);
    this.on.lost(r === 'offline' ? NO_NET : r === 'blocked' ? BLOCKED : 'The host left and the world could not be moved.');
  }
  open(room) { // become the host: whoever gets the name on the broker first wins
    return new Promise(res => {
      const p = new Peer(PREFIX + room); let done = false; const end = r => { if (!done) { done = true; clearTimeout(t); if (r !== 'ok') p.destroy(); res(r); } }, t = setTimeout(() => end('offline'), 9000);
      p.on('error', e => end(e.type === 'unavailable-id' ? 'taken' : 'offline'));
      p.on('open', () => { if (done) return; end('ok'); this.peer?.destroy(); this.peer = null; this.start(room, p); });
    });
  }
  offline(room) { this.start(room, null); }
  start(room, peer) {
    this.host = new Host(room, peer, { bots: !this.solo }); this.room = room;
    this.cid = this.host.sim.connect(m => { if (typeof m === 'string' && m.startsWith('{"t":"no"')) return this.on.lost('You opened the game in another tab. This tab still hosts the world, keep it open.'); this.on.message(m); }); this.host.sim.conns.get(this.cid).here = true;
    this.on.joined({ room, hosting: true, online: !!peer, solo: this.solo }); this.hello();
  }
  get players() { return this.host ? this.host.sim.players.length : 0; }
  leave() { this.gen++; this.host?.stop(this.cid); this.host = null; this.conn?.close(); this.conn = null; this.peer?.destroy(); this.peer = null; }
}
