// Everything drawn with HTML: hotbar, inventory, crafting, map, tribe, chat.
import * as D from '../shared/defs.js';
import { play } from './sound.js';
import { makePlanIcons } from './models.js';
const CANCEL = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="38" fill="#fff" stroke="#d42a2a" stroke-width="8"/><path d="M35 35L65 65M65 35L35 65" stroke="#d42a2a" stroke-width="10" stroke-linecap="round"/></svg>');
const { ITEMS, SLOTS, STRUCTS } = D, $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const PINS = ['', '#ffd23f', '#ff7a5c', '#7ee081', '#6cc7ff', '#e59bff', '#ffa8c9', '#f4f1e6', '#7df0dc', '#ffa53d'];
const GHOST = { head: 'iron_helmet', chest: 'leather_shirt', legs: 'leather_pants', feet: 'leather_boots', hands: 'leather_gloves' }, SLOT_NAMES = { head: 'Head', chest: 'Body', legs: 'Legs', feet: 'Feet', hands: 'Hands' };

export class UI {
  constructor(G, send) {
    this.G = G; this.send = send; this.icons = {}; this.panel = null; this.tab = 'Tools'; this.pick = 'stone_hatchet';
    $('tabs').append(...D.RECIPE_TABS.map(t => { const b = el('button', '', t); b.onclick = () => { this.tab = t; this.pick = D.RECIPES.find(r => r.tab === t).id; this.craft(); }; return b; }));
    for (const id of ['hot', 'bag', 'bar', 'eq', 'cslots']) $(id).oncontextmenu = e => e.preventDefault();
    $('panels').addEventListener('pointerdown', e => this.grab(e)); addEventListener('pointermove', e => this.dragTo(e)); addEventListener('pointerup', e => this.drop(e));
    $('panels').addEventListener('pointermove', e => { this.mouse = [e.clientX, e.clientY]; const d = e.target.closest?.('.slot'); if (d !== this.tipOn) { this.tipOn = d; this.tip(d); } });
    $('takeall').onclick = () => { const c = this.G.cont; if (c) c.inv.forEach((s, i) => s && send({ t: 'qm', a: 'cont', i })); };
    const map = $('map').querySelector('canvas'); map.onclick = map.oncontextmenu = e => { e.preventDefault(); const b = map.getBoundingClientRect(); this.mark(((e.clientX - b.left) / b.width - .5) * D.WORLD, ((e.clientY - b.top) / b.height - .5) * D.WORLD, e.button === 2, 16 / b.width * D.WORLD); };
    const inp = $('digits'), done = () => { const c = inp.value; if (!/^\d{4}$/.test(c)) return this.toast('The code has four digits'); const f = this.onCode; this.onCode = null; this.open(null); this.G.lock(); f?.(c); };
    $('code4').onsubmit = e => { e.preventDefault(); done(); }; inp.oninput = () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 4); }; inp.onkeydown = e => { if (e.key === 'Escape') { this.open(null); this.G.lock(); } };
    $('pad').append(...[1, 2, 3, 4, 5, 6, 7, 8, 9, 'Clear', 0].map(n => { const b = el('button', '', n); b.type = 'button'; b.onclick = () => { inp.value = n === 'Clear' ? '' : (inp.value + n).slice(0, 4); play('click'); }; return b; })); this.padGo = el('button', 'go', 'Open'); $('pad').append(this.padGo);
    $('chat').querySelector('form').onsubmit = e => { e.preventDefault(); const t = $('say').value.trim(); if (/^!dev\b/i.test(t)) { $('say').value = ''; this.chat(false); return this.G.devKey?.(t.slice(4).trim()); } if (/^\/kill$/i.test(t)) { $('say').value = ''; this.chat(false); return send({ t: 'kill' }); } /* stuck somewhere: start a new life */ if (t) send({ t: 'chat', text: t.replace(/^\//, ''), tribe: t[0] === '/' ? 1 : 0 }); this.chat(false); };
  }
  code(title, go, f) { // four digits for a code lock
    this.open('code'); document.exitPointerLock?.(); $('codepanel').querySelector('h2').textContent = title; this.padGo.textContent = go; this.onCode = f; $('digits').value = ''; setTimeout(() => $('digits').focus());
  }
  mark(x, z, off, near) { // a click on the map sets a mark, a click on a mark takes it away
    const l = this.G.marks, old = l.findIndex(m => Math.hypot(m.x - x, m.z - z) < near); if (old >= 0) l.splice(old, 1);
    else if (!off) { const n = [1, 2, 3, 4, 5, 6, 7, 8, 9].find(i => !l.some(m => m.n === i)); if (!n) return this.toast('Nine marks at most. Click one to remove it'); l.push({ x: Math.round(x), z: Math.round(z), n }); }
    this.G.saveMarks(); play('click'); this.map();
  }
  // ------------------------------------------------------------ slots
  slot(s, where, i, extra) {
    const d = el('div', 'slot' + (extra ?? '')); d.dataset.a = where; d.dataset.i = i; d.sig = [extra, i, s?.id, s?.n, s?.d, s?.a, s?.sc, s && this.icons[s.id]?.length].join();
    if (s) {
      const im = el('img'); if (this.icons[s.id]) im.src = this.icons[s.id]; im.alt = ITEMS[s.id].name; d.append(im);
      if (s.n > 1) d.append(el('b', '', Math.round(s.n))); if (s.sc) d.append(el('u', '', s.sc + 'x')); /* the scope on a rifle */ const max = ITEMS[s.id].dur;
      if (max && s.d < max) { const u = el('u'), b = el('i'); b.style.width = s.d / max * 100 + '%'; b.style.background = s.d / max < .25 ? 'var(--bad)' : s.d / max < .5 ? 'var(--sun)' : ''; u.append(b); d.append(u); }
      if (s.a) d.append(el('s', '', D.magOf(s.id) > 1 ? String(s.a) : '●')); // a magazine shows how many shots are left
    } else if (where === 'eq') { const im = el('img', 'ghost'); im.alt = ''; if (this.icons[GHOST[i]]) { im.src = this.icons[GHOST[i]]; d.append(im); } d.sig += !!im.src; d.append(el('em', '', SLOT_NAMES[i])); } // a faint picture of what goes there
    return d;
  }
  fill(box, list) { // swaps only the slots that really changed, so nothing under the cursor flickers
    const old = [...box.children]; if (old.length !== list.length) return box.replaceChildren(...list); list.forEach((d, i) => { if (old[i].sig !== d.sig) old[i].replaceWith(d); });
  }
  throwOut() { // Q over a thing drops it
    const d = this.mouse && document.elementFromPoint(...this.mouse)?.closest('.slot'); if (!d || this.drag) return; const s = this.at(d.dataset.a, d.dataset.i); if (!s) return; this.send({ t: 'drop', a: d.dataset.a, i: this.idx(d), n: s.n }); play('click');
  }
  inv() { // inventory changed
    const { inv, eq } = this.G.me; this.hot();
    if (this.panel !== 'inv' || this.drag) { if (this.drag) this.dirty = true; return; }
    this.fill($('eq'), SLOTS.map(k => this.slot(eq[k], 'eq', k))); this.fill($('bag'), inv.slice(D.HOTBAR).map((s, i) => this.slot(s, 'inv', i + D.HOTBAR))); this.fill($('bar'), inv.slice(0, D.HOTBAR).map((s, i) => this.slot(s, 'inv', i)));
    const c = this.G.cont; $('cont').hidden = !c; $('craft').hidden = !!c;
    if (c) {
      $('cont').querySelector('h2').textContent = c.k === 'bag' ? (c.name ? `Bag of ${c.name}` : 'Bag') : STRUCTS[c.k].name; this.fill($('cslots'), c.inv.map((s, i) => this.slot(s, 'cont', i))); const [h, r] = D.birds(c.inv);
      $('cont').querySelector('.tip').textContent = c.k === 'campfire' ? (c.lit ? 'Cooking…' : 'Put in wood and raw meat. It lights by itself.') : c.k === 'smelter' ? (c.lit ? 'Burning…' : 'Put in wood with iron ore or raw meat. Burnt wood leaves charcoal.') : c.k === 'recycler' ? (c.lit ? 'Recycling…' : 'Put in metal tubes and road signs. They turn into scrap and iron bars, no fuel needed.') : c.k === 'coop' ? (h + r >= D.COOP.max ? `The coop is full: ${D.COOP.max} birds.` : h && r ? 'They are breeding. Hens lay eggs.' : h ? 'Hens lay eggs. Add a rooster and they breed.' : 'Put hens and a rooster in here.') : c.k === 'toolbox' ? this.upkeep(c) : c.k === 'net' ? `Fish swim in by themselves, up to ${D.NET.max}.` : 'Shift+click to take things out, or hover and press Q to drop them.';
    } else this.craft();
  }
  upkeep(c) { // what the toolbox takes and how long it lasts
    const l = Object.entries(c.need ?? {}).filter(e => e[1] > 0); if (!l.length) return `Only those who opened this box can build within ${D.TOOLBOX.r} m. Put wood, stone and iron bars in it: they keep the base standing.`;
    const days = Math.min(...l.map(([k, n]) => D.count(c.inv, k) / n)), min = days * D.DAY / 60;
    return `The base takes ${l.map(([k, n]) => `${n < 10 ? n.toFixed(1) : Math.round(n)} ${ITEMS[k].name.toLowerCase()}`).join(', ')} every ${D.DAY / 60} minutes. ` + (c.low?.length || !min ? `It is falling apart: put in ${l.filter(([k]) => !D.count(c.inv, k)).map(([k]) => ITEMS[k].name.toLowerCase()).join(' and ') || 'more'}.` : `This is enough for ${min > 120 ? `${Math.floor(min / 60)} hours` : `${Math.floor(min)} minutes`}.`);
  }
  hot() {
    const { inv, eq, sel } = this.G.me; this.fill($('hot'), inv.slice(0, D.HOTBAR).map((s, i) => { const d = this.slot(s, 'inv', i, i === sel ? ' sel' : ''); if (!s?.a) d.prepend(el('s', '', i + 1)); return d; }));
    const p = D.armorPts(eq), slow = Math.round((1 - D.slowOf(eq)) * 100); $('arm').textContent = p ? `Armour ${p}%${slow ? ` · speed −${slow}%` : ''}` : '';
    const it = ITEMS[inv[sel]?.id], key = (it?.id ?? '') + sel; if (key !== this.heldKey) { this.heldKey = key; const h = $('heldname'); h.textContent = it?.name ?? ''; h.style.opacity = 1; clearTimeout(this.hT); this.hT = setTimeout(() => h.style.opacity = 0, 1400); }
    $('buildbar').classList.toggle('on', !!(it?.build || it?.plan)); if (it?.build || it?.plan) this.build();
  }
  build() { // the plan shows its piece and what it takes; the hammer what it does
    const b = $('buildbar'), me = this.G.me, it = ITEMS[me.inv[me.sel]?.id];
    if (it?.build) { const p = el('p'); p.append('Hit a piece to repair it, or to make it stone, then iron · ', el('kbd', '', 'X'), ' takes it down'); return b.replaceChildren(p); }
    const k = this.G.piece, top = el('div', 'piece'); top.append(el('b', '', STRUCTS[k].name), ...Object.entries(D.planCost(k)).map(([id, n]) => el('span', D.count(me.inv, id) < n ? 'short' : '', `${n} ${ITEMS[id].name.toLowerCase()}`)));
    const keys = el('div', 'keys'); keys.append(el('i', 'mouse l'), el('em', '', 'Place (hold left)'), el('s'), el('i', 'mouse r'), el('em', '', 'Change (hold right)')); b.replaceChildren(top, keys);
  }
  holdRing(p) { p = Math.max(0, Math.min(1, p)); if (p === this.ring) return; this.ring = p; const h = $('hold') ?? $('hud').appendChild(Object.assign(el('div'), { id: 'hold' })); h.classList.toggle('on', p > 0); h.style.setProperty('--p', p); }
  wheel(on) { // hold the right button with the plan: what it can build, in a ring, the way back at the top
    let w = $('wheel'); const L = ['cancel', ...D.PLAN], A = Math.PI * 2 / L.length, P = (r, a) => `${(300 + r * Math.sin(a)).toFixed(1)} ${(300 - r * Math.cos(a)).toFixed(1)}`;
    if (!w) { w = el('div'); w.id = 'wheel'; const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), ring = document.createElementNS(ns, 'circle'); svg.setAttribute('viewBox', '0 0 600 600'); Object.entries({ cx: 300, cy: 300, r: 292, class: 'ring' }).forEach(([a, v]) => ring.setAttribute(a, v)); svg.append(ring);
      L.forEach((k, i) => { const a0 = (i - .5) * A, a1 = (i + .5) * A, p = document.createElementNS(ns, 'path'); p.setAttribute('d', `M${P(291, a0)} A291 291 0 0 1 ${P(291, a1)} L${P(146, a1)} A146 146 0 0 0 ${P(146, a0)}Z`); p.dataset.k = k; svg.append(p); });
      w.append(svg); L.forEach((k, i) => { const im = el('img', 'pic'); im.alt = ''; im.dataset.k = k; im.style.left = (300 + 219 * Math.sin(i * A)) + 'px'; im.style.top = (300 - 219 * Math.cos(i * A)) + 'px'; if (k === 'cancel') im.src = CANCEL; w.append(im); });
      w.append(el('div', 'mid')); $('hud').append(w); makePlanIcons(D.PLAN).then(o => { for (const im of w.querySelectorAll('img.pic')) if (o[im.dataset.k]) im.src = o[im.dataset.k]; });
    }
    w.classList.toggle('on', on); $('hud').classList.toggle('wheeling', on); if (on) { w.style.scale = Math.min(1, innerHeight * .84 / 600); this.wk = undefined; this.wheelAim(0, 0); }
  }
  wheelAim(x, y) {
    const L = ['cancel', ...D.PLAN], w = $('wheel'); let a = Math.atan2(x, -y); if (a < 0) a += Math.PI * 2; const k = Math.hypot(x, y) > 34 ? L[Math.round(a / (Math.PI * 2 / L.length)) % L.length] : null;
    if (k === this.wk) return k; this.wk = k; for (const e of w.querySelectorAll('[data-k]')) e.classList.toggle('sel', e.dataset.k === k);
    const show = k ?? this.G.piece, mid = w.querySelector('.mid'), inv = this.G.me.inv; if (show === 'cancel') return mid.replaceChildren(el('h2', '', 'Cancel'), el('p', '', 'Close the building menu')), k;
    const cost = Object.entries(D.planCost(show)), short = cost.find(([id, n]) => D.count(inv, id) < n); mid.replaceChildren(el('h2', '', STRUCTS[show].name), el('p', '', D.PLAN_TELL[show]), el('p', 'cost', cost.map(([id, n]) => `${n} ${ITEMS[id].name.toLowerCase()}`).join(' · ')));
    if (short) mid.append(el('p', 'warn', `⚠ You don't have enough ${ITEMS[short[0]].name.toLowerCase()}!`)); return k;
  }
  hp(v) { $('hp').style.setProperty('--v', Math.max(0, v)); $('hp').lastChild.textContent = Math.ceil(v); $('hp').classList.toggle('low', v <= 25); }
  air(v) { const n = Math.ceil(v); if (n === this.aKey) return; this.aKey = n; const e = $('air'); e.hidden = n >= 100; e.firstChild.style.width = v + '%'; e.classList.toggle('low', n <= 25); } // breath under water: a thin line over the hotbar, only while it is not full
  need(f, w) { for (const [id, v] of [['food', f], ['water', w]]) { const e = $(id); e.style.setProperty('--v', Math.max(0, v)); e.lastChild.textContent = Math.ceil(v); e.classList.toggle('low', v <= 20); } }
  focus(t) { // [name, left, full] of what the crosshair is on
    const k = t ? t.join() : ''; if (k === this.fKey) return; this.fKey = k; const f = $('focus'); f.classList.toggle('on', !!t); if (!t) return; const n = Math.max(0, Math.round(t[1])), q = Math.max(0, Math.min(1, t[1] / t[2])); f.firstChild.textContent = t[0]; const b = f.children[1]; b.firstChild.style.width = q * 100 + '%'; b.firstChild.style.background = q > .6 ? '' : q > .3 ? 'var(--sun)' : 'var(--bad)'; b.lastChild.textContent = `${n} / ${t[2]}`;
  }
  tip(d) { const s = d && this.at(d.dataset.a, d.dataset.i); $('tip').textContent = s ? this.facts(s.id, s) : 'Drag to move, right-drag for half, Shift+click to send across. Hover and press Q to drop.'; }
  facts(id, s) {
    const i = ITEMS[id], l = []; if (i.kind === 'tool' || i.kind === 'bow' || i.kind === 'gun') l.push(`${i.dmg} damage`); if (i.mag) l.push(`${i.mag} shots, then reload`); if (D.UNLOCK[id]?.scrap) l.push(`learnt once at a workbench for ${D.UNLOCK[id].scrap} scrap`); if (id === 'cartridge') l.push('for every rifle'); if (i.rail) l.push(s?.sc ? `a ${s.sc}x scope is on it. Double-click to take it off` : 'a 2x or 3x scope fits on it'); if (i.sc) l.push('double-click it to put it on a rifle in your bag. Aim through it with the right button'); if (Array.isArray(i.optic)) l.push(`its scope zooms ${i.optic[0]}x to ${i.optic[1]}x: aim with the right button and turn the mouse wheel`); else if (i.optic) l.push(`a ${i.optic}x telescope`); if (i.auto) l.push('keeps firing while you hold the button'); if (i.reload) l.push(`${i.reload} s to reload`); if (i.gather && i.gather[0] > 9) l.push('cuts trees fast'); if (i.gather && i.gather[1] > 9) l.push('mines rock fast'); if (i.skin) l.push('takes more from animals'); if (i.weapon) l.push('hurts only people and animals'); if (i.build) l.push('repairs what it hits, then makes it stone, then iron. X takes a piece down'); if (i.plan) l.push('builds: hold the left button where the outline is green. Hold the right one to choose what'); if (i.row) l.push('hold it in a boat and press W A S D to row. Two people with a paddle each are faster'); if (id === 'boat') l.push('put it on water that is deep enough. Room for three. You need a paddle to row it');
    if (i.pts) l.push(`${i.pts}% less damage`); if (i.slow) l.push(`speed −${Math.round(i.slow * 100)}%`); if (i.heal) l.push(i.heal > 0 ? `heals ${i.heal}` : `costs ${-i.heal} health, cook it first`); if (i.fill) l.push(`hunger +${i.fill}`); if (i.water) l.push(`thirst +${i.water}`); if (id === 'raw_egg') l.push('can be eaten raw, cooked it is better'); if (i.kind === 'live') l.push('put it into a chicken coop'); if (id === 'coop') l.push('hens lay eggs inside. A hen and a rooster breed, up to 10 birds'); if (id === 'smelter') l.push('melts iron ore and cooks meat faster than a fire'); if (id === 'toolbox') l.push(`only those who opened it can build within ${D.TOOLBOX.r} m. Keep wood, stone and iron bars in it, or the base falls apart. They can also knock down any piece there with a tool or a fist: keep hitting and every blow hits twice as hard`); if (id === 'bed') l.push('you can wake up in it after you die'); if (id === 'ladder') l.push('hangs on a wall. W climbs up, S climbs down'); if (id === 'torch') l.push('gives light in your hand, and on any wall of a house'); if (id === 'net') l.push(`fix it at the edge of the water and fish swim in, one in about ${D.NET.every} s`); if (i.kind === 'place') l.push('hold it and click to place'); if (s?.d) l.push(`${s.d} uses left`); if (i.kind === 'lock') l.push(i.code ? 'click your door or chest with it and choose four digits. Whoever knows them can open it' : 'click your door or chest with it. Only you and your tribe can open it then'); if (i.kind === 'bomb') l.push(`the only thing that breaks walls and doors. Blows up ${D.BLAST.fuse} s after you stick it on. Wood needs 1, stone 2 or 3, iron 4 or 5`); if (id === 'chest') l.push('keeps 18 things'); if (id === 'collector') l.push('fills up when it rains, as long as no roof is above it. E to drink'); if (id === 'fence') l.push('pieces join end to end and follow the ground'); if (id === 'gate') l.push('joins to a fence. E to open, and it takes a lock'); if (id === 'iron_bar') l.push('also makes stone walls into iron ones');
    if (id === 'metal_pipe' || id === 'metal_sign') l.push('put it in a recycler for scrap'); if (id === 'scrap') l.push('old metal, worth keeping'); if (id === 'gear' || id === 'spring') l.push('parts of old machines');
    if (id === 'iron_ore') l.push('melt it in a smelter'); if (id === 'charcoal') l.push('left behind by burnt wood');
    return i.name + (l.length ? ': ' + l.join(', ') : '');
  }
  at(a, i) { return a === 'eq' ? this.G.me.eq[i] : a === 'cont' ? this.G.cont?.inv[i] : this.G.me.inv[i]; }
  idx(d) { return d.dataset.a === 'eq' ? d.dataset.i : +d.dataset.i; }
  grab(e) {
    const d = e.target.closest?.('.slot'); if (!d || e.button > 2) return; const s = this.at(d.dataset.a, d.dataset.i); if (!s) return; e.preventDefault();
    if (e.shiftKey) { this.send({ t: 'qm', a: d.dataset.a, i: this.idx(d) }); play('click'); return; }
    const im = el('img'); im.id = 'dragged'; im.src = this.icons[s.id]; document.body.append(im); d.classList.add('drag'); this.drag = { d, a: d.dataset.a, i: this.idx(d), n: e.button === 2 ? Math.ceil(s.n / 2) : s.n, im, x: e.clientX, y: e.clientY }; this.dragTo(e);
  }
  dragTo(e) { const g = this.drag; if (!g) return; g.im.style.left = e.clientX + 'px'; g.im.style.top = e.clientY + 'px'; document.querySelectorAll('.slot.over').forEach(s => s.classList.remove('over')); document.elementFromPoint(e.clientX, e.clientY)?.closest('.slot')?.classList.add('over'); }
  drop(e) {
    const g = this.drag; if (!g) return; this.drag = null; g.im.remove(); g.d.classList.remove('drag'); document.querySelectorAll('.slot.over').forEach(s => s.classList.remove('over')); const t = document.elementFromPoint(e.clientX, e.clientY), d = t?.closest('.slot');
    if (d && !(d.dataset.a === g.a && this.idx(d) === g.i)) { this.send({ t: 'mv', a: g.a, i: g.i, b: d.dataset.a, j: this.idx(d), n: g.n }); play('click'); } else if (!d && !t?.closest('.panel')) this.send({ t: 'drop', a: g.a, i: g.i, n: g.n });
    else if (d && this.lastTap?.d === d.dataset.i + d.dataset.a && performance.now() - this.lastTap.t < 400) { const s = this.at(g.a, g.i); this.lastTap = null; if (g.a === 'inv' && !this.G.cont && ITEMS[s?.id]?.kind === 'food') this.G.eatSlot(g.i); else if (g.a === 'inv' && !this.G.cont && ITEMS[s?.id]?.sc) { this.send({ t: 'scope', i: g.i }); play('click'); } else if (g.a === 'inv' && !this.G.cont && s?.sc) { this.send({ t: 'unscope', g: g.i }); play('click'); } /* a scope onto a rifle, or off it again */ else { this.send({ t: 'qm', a: g.a, i: g.i }); play('click'); } return; } // twice: eat it, or send it across to the box
    if (d) this.lastTap = { d: d.dataset.i + d.dataset.a, t: performance.now() };
    if (this.dirty) { this.dirty = false; this.inv(); }
  }
  // ------------------------------------------------------------ crafting
  craft() {
    const inv = this.G.me.inv; [...$('tabs').children].forEach(b => b.classList.toggle('sel', b.textContent === this.tab));
    const learnt = this.G.me.learnt ?? [];
    $('recipes').replaceChildren(...D.RECIPES.filter(r => r.tab === this.tab).map((r, i, l) => { const b = el('button', (D.knows(learnt, r.id) ? D.hasAll(inv, r.cost) ? '' : 'no' : 'no locked') + (r.id === this.pick ? ' sel' : '')), im = el('img'); im.src = this.icons[r.id] ?? ''; im.alt = ''; b.title = b.ariaLabel = ITEMS[r.id].name; if (i && ITEMS[r.id].set !== ITEMS[l[i - 1].id].set) b.style.gridColumnStart = 1; b.append(im); b.onclick = () => { this.pick = r.id; this.craft(); }; b.ondblclick = () => this.make(r); return b; }));
    const r = D.RECIPES.find(r => r.id === this.pick), d = $('detail'), near = !r.near || this.G.near(r.near), all = D.hasAll(inv, r.cost); const ul = el('ul'); for (const [k, n] of Object.entries(r.cost)) { const h = D.count(inv, k); ul.append(el('li', h < n ? 'no' : '', `${ITEMS[k].name} ${h}/${n}`)); } if (r.near) ul.append(el('li', near ? '' : 'no', `Next to a ${STRUCTS[r.near].name.toLowerCase()}`));
    const b = el('button', 'go', r.n > 1 ? `Make ${r.n}` : 'Make'); b.disabled = !all || !near; b.onclick = () => this.make(r); const f = this.facts(r.id); d.replaceChildren(el('h3', '', ITEMS[r.id].name), el('p', '', f.includes(': ') ? f.slice(f.indexOf(': ') + 2) : r.tab === 'Materials' ? 'used to make other things' : ''), ul, b);
    const u = D.UNLOCK[r.id]; if (u && !D.knows(learnt, r.id)) { // locked: learnt once at a workbench for scrap
      b.disabled = true; b.textContent = r.n > 1 ? `Make ${r.n}` : 'Make'; const has = D.count(inv, 'scrap'), wb = this.G.near('workbench'), q = el('div', 'lock');
      if (u.by) q.append(el('p', '', `🔒 Comes with ${u.by.map(k => ITEMS[k].name.toLowerCase()).join(' or ')}: unlock one of them first`));
      else { const go = el('button', 'go', `Unlock for ${u.scrap} scrap`); go.disabled = has < u.scrap || !wb; go.onclick = () => { this.send({ t: 'learn', id: r.id }); play('metal', 10); }; q.append(el('p', '', `🔒 Locked. Learn it once at a workbench and you can make it for good, also after you die`), el('ul', '', ''), go); q.children[1].append(el('li', has < u.scrap ? 'no' : '', `Scrap metal ${has}/${u.scrap}`), el('li', wb ? '' : 'no', 'Next to a workbench')); }
      d.insertBefore(q, ul);
    }
  }
  make(r) { this.send({ t: 'craft', id: r.id }); play('build', 10); }
  // ------------------------------------------------------------ short messages
  toast(text) { // what the game has to say goes into the chat, in blue. The same thing twice in a row only flashes again
    const last = $('log').lastChild; if (last?.className === 'note' && last.textContent === text) { last.replaceWith(last.cloneNode(true)); return; } this.write(el('div', 'note', text));
  }
  write(node) { const l = $('log'), end = l.scrollHeight - l.scrollTop - l.clientHeight < 40; l.append(node); while (l.children.length > 80) l.firstChild.remove(); if (end || !this.chatOn) l.scrollTop = l.scrollHeight; }
  line(box, node, ms, max) { $(box).append(node); while ($(box).children.length > max) $(box).firstChild.remove(); if (ms) setTimeout(() => node.remove(), ms); }
  feed(v, by, how) { const d = el('div'); if (by) d.append(el('b', '', by), ' killed ', el('b', '', v), how ? ` · ${how}` : ''); else if (how !== undefined) d.append(el('b', '', v), how ? ` died: ${how}` : ' died'); else d.textContent = v; this.line('feed', d, 7000, 6); }
  delta(id, n) { // +4 Wood, -1 Catfish: the same thing again soon after adds up
    const box = $('delta'), up = n > 0, old = [...box.children].find(c => c.dataset.id === id && c.dataset.up === String(up)); if (old) { old.dataset.n = +old.dataset.n + n; old.firstChild.textContent = (up ? '+' : '') + old.dataset.n; clearTimeout(old.T); old.T = setTimeout(() => old.remove(), 3200); return; }
    const d = el('div', up ? 'plus' : 'minus'); d.append(el('b', '', (up ? '+' : '') + n), ' ' + ITEMS[id].name); d.dataset.id = id; d.dataset.up = up; d.dataset.n = n; d.T = setTimeout(() => d.remove(), 3200); box.append(d); while (box.children.length > 6) box.firstChild.remove();
  }
  got(id, n) { const old = [...$('got').children].find(c => c.dataset.id === id); if (old) { old.dataset.n = +old.dataset.n + n; old.textContent = `+${old.dataset.n} ${ITEMS[id].name}`; clearTimeout(old.T); old.T = setTimeout(() => old.remove(), 2600); return; } const d = el('div', '', `+${n} ${ITEMS[id].name}`); d.dataset.id = id; d.dataset.n = n; d.T = setTimeout(() => d.remove(), 2600); this.line('got', d, 0, 6); }
  said(m) { const d = el('div'); if (m.sys) { d.className = 'sys'; d.textContent = m.text; } else d.append(el('b', '', m.n + (m.tr ? ' (tribe)' : '') + ': '), m.text); this.write(d); }
  chat(on) { this.chatOn = on; $('chat').classList.toggle('on', on); $('log').scrollTop = $('log').scrollHeight; if (on) { $('say').value = ''; setTimeout(() => $('say').focus()); } else { $('say').blur(); this.G.lock(); } }
  hit(kill) { const h = $('hitm'); h.className = kill ? 'kill' : ''; h.animate([{ opacity: 1, scale: 1.25 }, { opacity: 0, scale: 1 }], kill ? 450 : 220); }
  hurt(dir) { $('hurt').animate([{ opacity: .95 }, { opacity: 0 }], 500); if (dir !== null) { $('dirm').style.rotate = dir + 'rad'; $('dirm').animate([{ opacity: 1 }, { opacity: 0 }], 1100); } }
  prompt(key, text) { const k = key + text; if (k === this.pKey) return; this.pKey = k; const p = $('prompt'); p.replaceChildren(); if (text) { if (key) p.append(el('kbd', '', key)); p.append(text); } }
  board() {
    const l = this.G.roster, me = this.G.me.id, b = $('board'), top = l.slice(0, 5), mine = l.find(r => r[0] === me); if (mine && !top.includes(mine)) top.push(mine);
    const wc = this.G.info?.room?.[0] === 'x' ? this.G.info.room.slice(1) + ' · ' : ''; /* the world code, so friends see they share one world */ b.replaceChildren(el('h3', '', wc + (l.length === 1 ? 'Alone on the island' : `${l.length} on the island`)), ...top.map(r => { const d = el('div', r[0] === me ? 'me' : ''); d.append(el('span', '', r[1]), el('b', '', r[2])); return d; })); if (this.panel === 'tribe') this.tribe();
  }
  // ------------------------------------------------------------ panels
  open(p) {
    if (this.panel === p) return; this.panel = p; this.onPanel?.(p); $('panels').hidden = p !== 'inv'; for (const [id, k] of [['map', 'map'], ['tribe', 'tribe'], ['pause', 'pause'], ['settings', 'settings'], ['codepanel', 'code']]) $(id).hidden = p !== k; if (p !== 'code') $('digits').blur();
    if (this.drag) { this.drag.im.remove(); this.drag = null; }
    if (p === 'inv') this.inv(); if (p === 'tribe') this.tribe(); if (p === 'map') this.map();
  }
  chart() { // the island drawn once from above, for both maps
    if (this.mapImg) return this.mapImg; const N = 840, w = this.G.world, t = document.createElement('canvas'), x = t.getContext('2d'); t.width = t.height = N; const im = x.createImageData(N, N), crag = new Map(w.caves.map(s => [s, new Map()])), top = (s, X, Z) => { const k = Math.round(X * 2) * 4096 + Math.round(Z * 2), m = crag.get(s); if (!m.has(k)) m.set(k, w.crown(X, Z)); return m.get(k); };
    for (let j = 0, o = 0; j < N; j++) for (let i = 0; i < N; i++, o += 4) {
      const X = (i / N - .5) * D.WORLD, Z = (j / N - .5) * D.WORLD, h = w.h(X, Z), s = Math.max(-40, Math.min(40, (w.h(X + 2, Z + 2) - h) * 15)), sand = w.inland(X, Z) < 45 ? 2.4 : 1; let q;
      if (h < 0) { const k = Math.min(1, -h / 6); q = [72 - 50 * k, 178 - 78 * k, 198 - 46 * k]; } else { const k = Math.min(1, h / 30); q = h < sand ? [231, 211, 156] : h < 30 ? [112 + 20 * k, 158 - 18 * k, 68 + 22 * k] : h < 44 ? [146, 143, 134] : [238, 243, 246]; const dd = h > 0 && w.dry(X, Z); if (dd) { const dq = w.slope(X, Z) > .55 ? [170, 118, 84] : [224, 190, 138]; q = q.map((v, k) => v + (dq[k] - v) * dd); } const cave = w.caveAt(X, Z), c = cave && top(cave, X, Z); if (c) { const a = Math.max(-34, Math.min(34, ((w.crown(X + 1.5, Z + 1.5) ?? h) - c) * 9)); q = [146 - a, 143 - a, 134 - a]; } else q = q.map(v => v - s); } /* the rock of a cave looks like the mountains */
      im.data[o] = q[0]; im.data[o + 1] = q[1]; im.data[o + 2] = q[2]; im.data[o + 3] = 255;
    }
    x.putImageData(im, 0, 0); x.fillStyle = '#31592b66'; for (const n of w.nodes) if (D.isTree(n.t)) x.fillRect((n.x / D.WORLD + .5) * N - 1, (n.z / D.WORLD + .5) * N - 1, 2.4, 2.4);
    x.lineCap = x.lineJoin = 'round'; for (const [c, k] of [['#4a463f', 4.2], ['#77726a', 2.2]]) { x.strokeStyle = c; x.lineWidth = k * N / 840; for (const l of w.roads) { x.beginPath(); l.forEach(([a, , b], i) => x[i ? 'lineTo' : 'moveTo']((a / D.WORLD + .5) * N, (b / D.WORLD + .5) * N)); x.stroke(); } } // the roads
    x.fillStyle = '#9b968c'; for (const s of w.sites) if (s.t === 'station') { x.save(); x.translate((s.x / D.WORLD + .5) * N, (s.z / D.WORLD + .5) * N); x.rotate(-s.rot); x.scale(N / D.WORLD, N / D.WORLD); x.fillRect(-14, -11, 28, 23); x.fillStyle = '#6f6a62'; x.fillRect(-8, 4, 17.5, 6.5); x.fillStyle = '#9b968c'; x.restore(); } // the concrete of the old stations, seen from above
    x.fillStyle = '#7a5532'; for (const s of w.sites) if (s.t === 'dock') { const k = N / D.WORLD, a = (s.x / D.WORLD + .5) * N, b = (s.z / D.WORLD + .5) * N; x.fillRect(a - s.L * k, b - 1.8, s.L * 2 * k, 3.6); x.fillRect(a - 3, b, 6, 4.6); } return this.mapImg = t;
  }
  arrow(x, a, b, yaw, k = 1) { x.save(); x.translate(a, b); x.rotate(-yaw); x.scale(k, k); x.fillStyle = '#ffb52e'; x.strokeStyle = '#3b2200'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, -11); x.lineTo(7, 8); x.lineTo(0, 4); x.lineTo(-7, 8); x.closePath(); x.fill(); x.stroke(); x.restore(); }

  pin(x, m, a, b, k = 1) { // a mark: a coloured drop with its number
    x.save(); x.translate(a, b); x.scale(k, k); x.fillStyle = PINS[m.n]; x.strokeStyle = '#0a2028'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-3, -6, -8, -9, -8, -14); x.arc(0, -14, 8, Math.PI, 0); x.bezierCurveTo(8, -9, 3, -6, 0, 0); x.closePath(); x.fill(); x.stroke(); x.fillStyle = '#0a2028'; x.font = '700 11px Rubik, system-ui, sans-serif'; x.textAlign = 'center'; x.fillText(m.n, 0, -10); x.restore();
  }
  mini() { // the surroundings, top right
    const c = $('mini').querySelector('canvas'), x = c.getContext('2d'), N = c.width, me = this.G.me, R = 95, img = this.chart(), k = img.width / D.WORLD, u = (me.x / D.WORLD + .5) * img.width, v = (me.z / D.WORLD + .5) * img.width, at = (X, Z) => [(X - me.x) / R * N / 2 + N / 2, (Z - me.z) / R * N / 2 + N / 2];
    x.fillStyle = '#16648a'; x.fillRect(0, 0, N, N); x.drawImage(img, u - R * k, v - R * k, 2 * R * k, 2 * R * k, 0, 0, N, N); x.strokeStyle = '#ffffff70'; x.lineWidth = 1.5; const S = D.WORLD / D.BOARD;
    for (let i = 0; i <= D.BOARD; i++) { const [a, b] = at(i * S - D.WORLD / 2, i * S - D.WORLD / 2); x.beginPath(); x.moveTo(a, 0); x.lineTo(a, N); x.moveTo(0, b); x.lineTo(N, b); x.stroke(); }
    this.mine(x, at, 8);
    for (const m of this.G.marks) { const [a, b] = at(m.x, m.z), far = Math.max(Math.abs(a - N / 2), Math.abs(b - N / 2)) / (N / 2 - 12), q = Math.max(1, far); this.pin(x, m, N / 2 + (a - N / 2) / q, N / 2 + (b - N / 2) / q + (far > 1 ? 8 : 0), .85); } // far ones wait at the edge
    this.arrow(x, N / 2, N / 2, me.yaw, .95); const q = D.square(me.x, me.z); if (q !== this.sq) { this.sq = q; $('mini').lastChild.textContent = q; }
  }
  mine(x, at, f) { // your house, your beds, your tribe and where you fell
    x.fillStyle = '#5b3a1e'; for (const s of this.G.world.structs.values()) if (s.k === 'foundation' && this.G.friend(s.o)) { const [a, b] = at(s.x, s.z); x.fillRect(a - f / 2, b - f / 2, f, f); }
    for (const s of this.G.world.structs.values()) if (s.k === 'bed' && s.o === this.G.me.pid) { const [a, b] = at(s.x, s.z); x.fillStyle = '#e8e2d0'; x.strokeStyle = '#2c2118'; x.lineWidth = 2; x.beginPath(); x.rect(a - 6, b - 3, 12, 6); x.stroke(); x.fill(); x.fillStyle = '#b8433a'; x.fillRect(a - 1, b - 3, 7, 6); }
    if (this.G.grave) { const [a, b] = at(...this.G.grave); x.strokeStyle = '#e8483d'; x.lineWidth = 3; x.beginPath(); x.moveTo(a - 6, b - 6); x.lineTo(a + 6, b + 6); x.moveTo(a + 6, b - 6); x.lineTo(a - 6, b + 6); x.stroke(); }
    for (const e of this.G.mates()) { const [a, b] = at(e.x, e.z); x.fillStyle = '#a4f26d'; x.strokeStyle = '#0e3138'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, 5, 0, 7); x.fill(); x.stroke(); }
  }
  compass(yaw, hour) {
    const h = ((-yaw * 180 / Math.PI) % 360 + 360) % 360, m = Math.floor(hour * 60); if (m !== this.min) { this.min = m; const H = Math.floor(hour), q = H % 12 || 12; $('clock').textContent = `${q}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; }
    const me = this.G.me, marks = this.G.marks.map(m => ({ n: m.n, d: Math.round(Math.hypot(m.x - me.x, m.z - me.z)), a: Math.atan2(m.x - me.x, me.z - m.z) * 180 / Math.PI })), sig = marks.map(m => m.n + ':' + m.d).join();
    if (Math.abs(h - (this.head ?? -9)) < .2 && sig === this.sig) return; this.head = h; this.sig = sig; const c = $('compass').querySelector('canvas'), x = c.getContext('2d'), W = c.width, H = 52, P = W / 130; x.clearRect(0, 0, W, c.height); x.textAlign = 'center'; x.lineJoin = 'round';
    for (let d = Math.ceil((h - 64) / 5) * 5; d <= h + 64; d += 5) {
      const a = W / 2 + (d - h) * P, q = ((d % 360) + 360) % 360, big = q % 45 === 0, mid = q % 15 === 0; x.globalAlpha = Math.min(1, (64 - Math.abs(d - h)) / 18); x.fillStyle = q === 0 ? '#ffb52e' : '#fff'; x.fillRect(a - 1, H - (big ? 14 : mid ? 10 : 6), 2, big ? 14 : mid ? 10 : 6);
      if (mid) { x.font = `${big ? 700 : 500} ${big ? 22 : 15}px Rubik, system-ui, sans-serif`; const t = big ? ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][q / 45] : String(q); x.lineWidth = 4; x.strokeStyle = '#0a2a30b0'; x.strokeText(t, a, H - 20); x.fillText(t, a, H - 20); }
    } x.globalAlpha = 1;
    const used = []; for (const m of marks.map(q => ({ ...q, off: ((q.a - h) % 360 + 540) % 360 - 180 })).sort((p, q) => Math.abs(p.off) - Math.abs(q.off))) { const off = m.off, out = Math.abs(off) > 58, a = W / 2 + Math.max(-58, Math.min(58, off)) * P; x.globalAlpha = out ? .6 : 1; x.fillStyle = PINS[m.n]; x.strokeStyle = '#0a2028'; x.lineWidth = 2; x.beginPath(); if (out) { const k = Math.sign(off); x.moveTo(a + 9 * k, 64); x.lineTo(a - 5 * k, 56); x.lineTo(a - 5 * k, 72); } else { x.moveTo(a, 54); x.lineTo(a + 8, 63); x.lineTo(a, 72); x.lineTo(a - 8, 63); } x.closePath(); x.stroke(); x.fill(); x.font = '700 14px Rubik, system-ui, sans-serif'; x.lineWidth = 4; x.strokeStyle = '#0a2a30d0'; const t = `${m.n} · ${m.d} m`, l = out ? off > 0 : a > W - 90; const s = x.measureText(t).width + 15, e = l ? [a - s, a + 11] : [a - 11, a + s]; if (used.some(u => e[0] < u[1] && e[1] > u[0])) { used.push([a - 11, a + 11]); continue; } used.push(e); x.textAlign = l ? 'right' : 'left'; x.strokeText(t, a + (l ? -13 : 13), 69); x.fillStyle = '#fff'; x.fillText(t, a + (l ? -13 : 13), 69); } // the marks of the map
    x.globalAlpha = 1; $('compass').lastChild.textContent = Math.round(h) % 360 + '°';
  }
  map() { // a chess board: A to H from west to east, 1 to 8 from south to north
    const c = $('map').querySelector('canvas'), x = c.getContext('2d'), N = c.width, w = this.G.world; x.drawImage(this.chart(), 0, 0, N, N); const at = (X, Z) => [(X / D.WORLD + .5) * N, (Z / D.WORLD + .5) * N], me = this.G.me, B = D.BOARD, S = N / B;
    for (let i = 0; i < B; i++) for (let j = 0; j < B; j++) { if ((i + j) % 2) { x.fillStyle = '#0e313824'; x.fillRect(i * S, j * S, S, S); } x.font = '700 13px Rubik, system-ui, sans-serif'; x.textAlign = 'left'; x.fillStyle = '#ffffffb8'; x.fillText('ABCDEFGH'[i] + (B - j), i * S + 5, j * S + 16); }
    x.strokeStyle = '#ffffff50'; x.lineWidth = 1; for (let i = 1; i < B; i++) { x.beginPath(); x.moveTo(i * S, 0); x.lineTo(i * S, N); x.moveTo(0, i * S); x.lineTo(N, i * S); x.stroke(); }
    $('map').querySelector('h2').lastChild.textContent = D.square(me.x, me.z); this.mine(x, at, 5); for (const m of this.G.marks) this.pin(x, m, ...at(m.x, m.z), 1.15); this.arrow(x, ...at(me.x, me.z), me.yaw);
  }
  tribe() {

    const t = this.G.tribe, box = $('tribebody'), me = this.G.me, kids = []; const row = (name, sub, btn, f) => { const d = el('div', 'who'); d.append(el('span', '', name + sub)); if (btn) { const b = el('button', '', btn); b.onclick = f; d.append(b); } return d; };
    if (document.activeElement?.id === 'tname') return;
    if (!t) { const f = el('form', 'row'), i = el('input'), b = el('button', '', 'Found a tribe'); i.id = 'tname'; i.maxLength = 16; i.placeholder = 'Tribe name'; i.ariaLabel = 'Tribe name'; f.append(i, b); f.onsubmit = e => { e.preventDefault(); i.blur(); if (i.value.trim()) this.send({ t: 'tribe', op: 'new', name: i.value }); }; kids.push(el('p', 'tip', 'Tribe mates open each other\'s doors, build together and see each other on the map. Weapons still hurt them.'), f); }
    else {
      kids.push(el('h3', '', t.name), ...t.who.map(w => row(w.name, w.boss ? ' · chief' : w.id ? '' : ' · away', t.boss && !w.boss ? 'Remove' : '', () => this.send({ t: 'tribe', op: 'kick', pid: w.pid })))); const list = el('div', 'list'); list.append(...this.G.roster.filter(r => r[0] !== me.id && r[4] !== t.id).map(r => row(r[1], '', 'Invite', e => { e.target.disabled = true; this.send({ t: 'tribe', op: 'invite', id: r[0] }); }))); kids.push(el('h3', '', 'Invite'), list); const b = el('button', '', 'Leave the tribe'); b.onclick = () => this.send({ t: 'tribe', op: 'leave' }); kids.push(b);
    }
    box.replaceChildren(...kids);
  }
}
