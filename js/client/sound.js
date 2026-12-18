// All sounds are made on the spot: filtered noise for air, water, stone and leaves, and a voice with a throat for animals.
let ctx, out, dry, earth, noise, pink, vol = .6, made = 1, land = 1; // out: what people, tools and animals do; earth: sea, rain, birds, crickets
const R = (a, b) => a + Math.random() * (b - a);
export function wake() {
  if (ctx) return ctx.resume();
  try { ctx = new AudioContext(); } catch { return; }
  dry = ctx.createGain(); dry.gain.value = vol; const squeeze = ctx.createDynamicsCompressor(); squeeze.threshold.value = -14; squeeze.ratio.value = 4; dry.connect(squeeze).connect(ctx.destination); out = ctx.createGain(); out.gain.value = made; out.connect(dry); earth = ctx.createGain(); earth.gain.value = land; earth.connect(dry);
  const N = ctx.sampleRate * 2, make = () => ctx.createBuffer(1, N, ctx.sampleRate); noise = make(); pink = make(); const d = noise.getChannelData(0), p = pink.getChannelData(0); let a = 0, b = 0, c = 0;
  for (let i = 0; i < N; i++) { const w = d[i] = Math.random() * 2 - 1; a = .997 * a + w * .04; b = .965 * b + w * .11; c = .6 * c + w * .3; p[i] = (a + b + c) * .85; }
  const air = ctx.createConvolver(), ir = ctx.createBuffer(2, ctx.sampleRate * .9, ctx.sampleRate), send = ctx.createGain(); for (let k = 0; k < 2; k++) { const q = ir.getChannelData(k); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * Math.exp(-i / ctx.sampleRate * 7); } air.buffer = ir; send.gain.value = .07; out.connect(send).connect(air).connect(dry); // a little of the open air around every sound
}
// ---------------------------------------------------------------- the surf and the rain never stop, they only get louder and softer
let beds = null;
const bed = (low, type, f, q, rate = 1) => { const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = low ? pink : noise; s.loop = true; s.playbackRate.value = rate; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b).connect(g).connect(p).connect(earth); s.start(0, Math.random() * 1.9); return { g: g.gain, f: b.frequency, p: p.pan }; };
// shore: 1 on the beach, 0 far inland. rain: how hard it rains. roof: 1 when something is above you. Called every frame
export function nature(shore, rain, roof, listening) {
  if (!ctx || ctx.state !== 'running') return; const now = ctx.currentTime, to = (p, v, t = .09) => p.setTargetAtTime(v, now, t);
  if (!beds) { beds = { waves: [0, 1].map(i => ({ T: [8.6, 6.3][i], k: [1, .6][i], deep: bed(true, 'lowpass', 240, .5, .82 + i * .1), wash: bed(true, 'bandpass', 800, .45, 1 - i * .07), foam: bed(false, 'highpass', 3600, .4, .9 + i * .1) })), calm: bed(true, 'lowpass', 420, .4, .7), hush: bed(false, 'bandpass', 1900, .35, .93), patter: bed(true, 'lowpass', 700, .4, 1.1), drops: bed(false, 'highpass', 4800, .5, .8) }; for (const w of [0, 1]) { beds.waves[w].wash.p.value = w ? .35 : -.3; beds.waves[w].foam.p.value = w ? -.4 : .4; } }
  const L = listening ? 1 : 0, s = shore * L, r = rain * L, dull = 1 - roof * .72; to(beds.calm.g, s * .075, .4);
  for (const w of beds.waves) { // it swells, breaks with a thump, and the water hisses back over the sand
    const q = now / w.T % 1, up = q < .34 ? (q / .34) ** 2.4 : Math.exp((.34 - q) * 7), back = q < .3 ? 0 : Math.min(1, (q - .3) * 7) * Math.exp((.3 - q) * 3.6), v = s * w.k;
    to(w.deep.g, v * .34 * up); to(w.wash.g, v * (.015 + .24 * up)); to(w.wash.f, 480 + 900 * up); to(w.foam.g, v * .034 * back); to(w.foam.f, 3000 + 2600 * q);
  }
  to(beds.hush.g, r * .085 * dull * (roof ? .5 : 1), .25); to(beds.patter.g, r * (.16 + roof * .22), .25); to(beds.patter.f, 700 - roof * 260, .25); to(beds.drops.g, r * .028 * dull * dull, .25); // on a roof it drums
}
export const volume = (all, things = 1, nature = 1) => { vol = all; made = things; land = nature; if (dry) { dry.gain.value = vol; out.gain.value = made; earth.gain.value = land; } };

// ---------------------------------------------------------------- building blocks
const sweep = (p, f, n, t) => { p.setValueAtTime(f[0], n); f.slice(1).forEach((x, i) => p.exponentialRampToValueAtTime(x, n + t * (i + 1) / (f.length - 1))); };
const swell = (p, v, n, a, t) => { p.setValueAtTime(.0001, n); p.linearRampToValueAtTime(v, n + a); p.exponentialRampToValueAtTime(Math.min(.0004, v / 2), n + t); };
function flutter(g, am, deep, n, t, wave = 'sine') { // makes a sound rattle, am times a second
  if (!am) return g.connect(out); const m = ctx.createGain(), o = ctx.createOscillator(), k = ctx.createGain(); m.gain.value = 1 - deep / 2; k.gain.value = deep / 2; o.type = wave; o.frequency.value = am; o.connect(k).connect(m.gain); g.connect(m).connect(out); o.start(n); o.stop(n + t + .05);
}
// filtered noise. f: the frequencies it moves through, a: how slowly it starts, low: softer, deeper noise
function air(v, t, type, f, { q = 1, at = 0, a = .003, low = false, am = 0, deep = .9, wave } = {}) {
  const n = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = low ? pink : noise; s.loop = true; b.type = type; b.Q.value = q; sweep(b.frequency, f, n, t); swell(g.gain, v, n, a, t); s.connect(b).connect(g); flutter(g, am, deep, n, t, wave); s.start(n, Math.random() * 1.8); s.stop(n + t + .05);
}
// a voice: a buzzing tone through the hollows of a throat. F: [frequency, sharpness, loudness] of each
function voice(v, t, f, F, { at = 0, a = .03, am = 0, deep = .6, vib = 0, rate = 7, type = 'sawtooth', wave } = {}) {
  const n = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; sweep(o.frequency, f, n, t); swell(g.gain, v, n, a, t);
  if (vib) { const l = ctx.createOscillator(), k = ctx.createGain(); l.frequency.value = rate; k.gain.value = vib; l.connect(k).connect(o.frequency); l.start(n); l.stop(n + t + .05); }
  for (const [h, q, k] of F) { const b = ctx.createBiquadFilter(), e = ctx.createGain(); b.type = 'bandpass'; b.Q.value = q; b.frequency.value = h; e.gain.value = k; o.connect(b).connect(e).connect(g); } flutter(g, am, deep, n, t, wave); o.start(n); o.stop(n + t + .05);
}
const hiss = (v, t, type, f0, f1, q = 1, at = 0) => air(v, t, type, [f0, f1], { q, at });
function tone(v, t, type, f0, f1, at = 0, a = .002) { const n = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; sweep(o.frequency, [f0, f1], n, t); swell(g.gain, v, n, a, t); o.connect(g).connect(out); o.start(n); o.stop(n + t + .03); }
const crumbs = (v, n, from, to, lo, hi, len = .02, type = 'bandpass') => { for (let i = 0; i < n; i++) { const f = R(lo, hi); air(v * R(.3, 1), len * R(.6, 1.6), type, [f, f * .7], { q: 2, at: R(from, to) }); } }; // many tiny clicks: gravel, crisp leaves, food between teeth
const bubbles = (v, n, from, to) => { for (let i = 0; i < n; i++) { const f = R(280, 900); tone(v * R(.3, 1), R(.04, .09), 'sine', f, f * R(1.4, 2.1), R(from, to), .01); } };

const THROAT = { boar: [[320, 2.5, 1], [760, 4, .7], [1500, 5, .35]], bear: [[190, 1.6, 1.2], [430, 2.5, 1], [900, 4, .4]], bird: [[1100, 3, 1], [2300, 4, .6]] };
const snore = (v, at) => { air(1.1 * v, .95, 'bandpass', [240, 420, 300], { q: 2.2, at, a: .4, low: true, am: 24, deep: 1, wave: 'sawtooth' }); voice(.5 * v, .9, [62, 74, 58], [[230, 3, 1], [520, 4, .5]], { at, a: .4, am: 24, deep: .9 }); air(.16 * v, .8, 'bandpass', [900, 600], { q: 1.5, at: at + 1.15, a: .3, low: true }); }; // in with a rattle, out with a sigh
const snort = (v, at = 0) => { air(1.3 * v, .17, 'bandpass', [520, 260], { q: 1.4, at, a: .02, low: true, am: 46, deep: .8 }); voice(.6 * v, .16, [120, 85], THROAT.boar, { at, a: .02, am: 40 }); };
const squeal = (v, at, t, f) => { voice(1.1 * v, t, f, [[900, 2, .8], [1900, 3, 1], [3300, 4, .5]], { at, a: .04, am: 31, deep: .45, vib: 55, rate: 13 }); air(.3 * v, t, 'bandpass', [1800, 2600, 1500], { q: 1.2, at, a: .05 }); };
const roar = (v, t, at = 0) => { voice(2.1 * v, t, [88, 128, 104, 56], THROAT.bear, { at, a: t * .18, am: 27, deep: .75, wave: 'triangle', vib: 6, rate: 9 }); voice(1.1 * v, t, [131, 190, 152, 84], THROAT.bear, { at: at + .015, a: t * .2, am: 33, deep: .6 }); air(1.5 * v, t, 'bandpass', [340, 620, 280], { q: .9, at, a: t * .2, low: true, am: 29, deep: .6 }); };

const S = {
  swing: v => air(.22 * v, .2, 'bandpass', [380, 1300, 600], { q: 1.1, a: .08 }),
  wood: v => { air(.75 * v, .05, 'bandpass', [1500, 500], { q: 1.2 }); tone(.42 * v, .11, 'triangle', R(205, 235), 120); tone(.2 * v, .07, 'sine', R(480, 560), 390); air(.5 * v, .13, 'lowpass', [420, 130], { low: true }); crumbs(.14 * v, 4, .05, .22, 1200, 3200, .012); }, // a dull knock, then chips
  stone: v => { const k = R(.92, 1.1); air(.95 * v, .022, 'highpass', [2600, 1800]); for (const [f, a, t] of [[1870, .12, .09], [2790, .1, .12], [4130, .07, .16], [5620, .035, .1]]) tone(a * v, t, 'sine', f * k, f * k * .992); tone(.5 * v, .075, 'sine', 175 * k, 80); air(.6 * v, .09, 'bandpass', [900, 420], { q: .9, low: true }); crumbs(.24 * v, 9, .045, .36, 900, 3600, .014); crumbs(.2 * v, 3, .18, .55, 450, 1000, .022); }, // steel on rock, a short ring, gravel rolling down
  metal: v => { const k = R(.94, 1.07); air(.8 * v, .03, 'bandpass', [3400, 1700], { q: .8 }); for (const [f, a, t] of [[212, .34, .34], [347, .26, .42], [563, .2, .5], [921, .13, .4], [1480, .08, .28], [2390, .05, .2]]) tone(a * v, t * R(.8, 1.1), 'triangle', f * k, f * k * .985); air(.55 * v, .2, 'bandpass', [620, 380], { q: 2.2, low: true, am: 61, deep: .75 }); crumbs(.1 * v, 5, .06, .35, 1800, 4200, .016); }, // a blow on sheet metal: it booms and rattles
  shatter: v => { air(1.1 * v, .05, 'highpass', [2200, 1200]); air(1.2 * v, .5, 'lowpass', [1300, 170], { low: true }); tone(.5 * v, .2, 'sine', 120, 44); crumbs(.5 * v, 16, .02, .35, 500, 2600, .03); crumbs(.3 * v, 20, .25, 1.1, 900, 3400, .018); for (const t of [.22, .34, .5, .72]) { const f = R(150, 260); tone(.22 * v, .06, 'sine', f, f * .5, t); air(.3 * v, .04, 'bandpass', [R(800, 1400), 500], { q: 1.2, at: t, low: true }); } }, // it splits, and the pieces tumble down
  leaf: v => { air(.16 * v, .36, 'bandpass', [2400, 4200, 2800], { q: .7, a: .1, am: 19, deep: .8 }); crumbs(.2 * v, 17, 0, .34, 2300, 6500, .016); air(.3 * v, .018, 'bandpass', [1700, 900], { q: 3, at: .2 }); tone(.07 * v, .03, 'triangle', 420, 240, .2); }, // rustling, and the stem snaps
  blood: v => { air(.9 * v, .09, 'lowpass', [800, 180], { low: true }); tone(.4 * v, .1, 'sine', 140, 55); air(.16 * v, .07, 'bandpass', [1300, 500], { q: 1.5, at: .015 }); },
  hurt: v => { voice(1 * v, .24, [190, 225, 130], [[620, 3, 1], [1150, 4, .6]], { a: .02, am: 38, deep: .3 }); air(.5 * v, .1, 'lowpass', [700, 200], { low: true }); },
  break: v => { air(1 * v, .4, 'lowpass', [1500, 160], { low: true }); tone(.4 * v, .22, 'triangle', 125, 48); crumbs(.45 * v, 14, 0, .42, 500, 2600, .035); for (const t of [.04, .13, .27]) tone(.16 * v, .07, 'triangle', R(190, 330), 130, t); },
  build: v => { for (const t of [0, .17]) { air(.7 * v, .035, 'bandpass', [2200, 900], { q: 1.1, at: t }); tone(.3 * v, .08, 'triangle', R(250, 290), 170, t); tone(.07 * v, .09, 'sine', 2350, 2300, t); } },
  bow: v => { tone(.3 * v, .16, 'triangle', 330, 90); air(.22 * v, .24, 'bandpass', [2200, 900], { a: .01 }); },
  pistol: v => { air(1 * v, .32, 'lowpass', [4200, 180]); tone(.6 * v, .16, 'sine', 170, 38); air(.4 * v, .7, 'lowpass', [700, 120], { low: true, at: .03 }); },
  repeater: v => { air(1.2 * v, .26, 'highpass', [2600, 900]); air(1 * v, .42, 'lowpass', [6000, 160]); tone(.7 * v, .14, 'sine', 190, 45); air(.6 * v, 1.1, 'lowpass', [900, 100], { low: true, at: .04 }); setTimeout(() => S.click?.(.5 * v), 330); }, // a sharp crack, then the lever
  rifle: v => { air(1.5 * v, .22, 'highpass', [3200, 1100]); air(1.2 * v, .5, 'lowpass', [7000, 140]); tone(.9 * v, .2, 'sine', 160, 32); air(.9 * v, 1.6, 'lowpass', [1000, 80], { low: true, at: .05 }); setTimeout(() => S.click?.(.45 * v), 650); }, // the loudest: a crack that rolls away, then the bolt
  carbine: v => { air(1.25 * v, .24, 'highpass', [2900, 1000]); air(1.05 * v, .45, 'lowpass', [6500, 150]); tone(.75 * v, .16, 'sine', 175, 40); air(.7 * v, 1.2, 'lowpass', [900, 90], { low: true, at: .04 }); },
  assault: v => { air(1.1 * v, .13, 'highpass', [3000, 1200]); air(1 * v, .24, 'lowpass', [6000, 170]); tone(.7 * v, .09, 'sine', 205, 50); air(.45 * v, .55, 'lowpass', [800, 100], { low: true, at: .03 }); }, // short, so a burst stays clear
  sniper: v => { air(1.7 * v, .25, 'highpass', [3600, 1200]); air(1.45 * v, .6, 'lowpass', [7500, 120]); tone(1.1 * v, .26, 'sine', 140, 26); air(1.1 * v, 2.4, 'lowpass', [900, 60], { low: true, at: .06 }); air(.5 * v, 1.8, 'lowpass', [500, 60], { low: true, at: .55 }); setTimeout(() => S.bolt?.(.45 * v), 900); }, // the loudest crack, an echo off the hills, then the bolt
  magout: v => { tone(.2 * v, .035, 'square', 900, 620); air(.4 * v, .045, 'bandpass', [2600, 1800], { q: 2 }); air(.32 * v, .09, 'bandpass', [1300, 700], { q: 1.4, at: .05 }); }, // the catch, and the magazine sliding out
  magin: v => { air(.45 * v, .07, 'bandpass', [1700, 900], { q: 1.3 }); tone(.32 * v, .05, 'triangle', 520, 300, .05); air(.65 * v, .028, 'bandpass', [3700, 2500], { q: 2.6, at: .08 }); }, // in, and the click as it locks
  rack: v => { for (const t of [0, .15]) { air(.6 * v, .04, 'bandpass', [3000, 1500], { q: 1.8, at: t }); tone(.24 * v, .05, 'triangle', t ? 650 : 480, 300, t); } }, // back and home again
  bolt: v => { air(.3 * v, .03, 'bandpass', [3000, 2200], { q: 2.2 }); air(.35 * v, .1, 'bandpass', [2400, 1400], { q: 1.2, at: .05 }); air(.4 * v, .11, 'bandpass', [1600, 2600], { q: 1.2, at: .2 }); air(.55 * v, .03, 'bandpass', [3400, 2600], { q: 2.5, at: .33 }); tone(.2 * v, .04, 'triangle', 720, 500, .33); }, // up, back, forward, down
  lever: v => { for (const t of [0, .13]) { air(.55 * v, .05, 'bandpass', [2700, 1400], { q: 1.6, at: t }); tone(.22 * v, .05, 'triangle', t ? 560 : 420, 280, t); } },
  feed: v => { air(.28 * v, .04, 'bandpass', [2200, 3000], { q: 2 }); tone(.12 * v, .03, 'triangle', 1300, 900, .035); }, // a round pushed in through the gate
  pour: v => air(.16 * v, .32, 'highpass', [3500, 5000], { am: 30, deep: .6 }), // powder down the barrel
  rodout: v => air(.22 * v, .18, 'bandpass', [1400, 2300], { q: 1 }),
  ram: v => { air(.35 * v, .08, 'bandpass', [900, 500], { q: 1.2, low: true }); tone(.25 * v, .06, 'sine', 180, 120, .05); },
  musket: v => { air(1.3 * v, .5, 'lowpass', [5200, 130]); tone(.9 * v, .28, 'sine', 125, 28); air(.8 * v, 1.3, 'lowpass', [800, 90], { low: true, at: .03 }); },
  boom: v => { air(1.6 * v, 1.4, 'lowpass', [3000, 60]); tone(1.2 * v, .9, 'sine', 95, 24); air(1.6 * v, 2.4, 'lowpass', [600, 50], { low: true, at: .04 }); crumbs(.5 * v, 18, .3, 1.5, 400, 2000, .04); },
  thunder: v => { const k = R(.5, 1); air(.5 * k * v, .5, 'bandpass', [1500, 300], { q: .6, low: true, am: 23, deep: .7 }); air(2.1 * v, 3.6, 'lowpass', [240, 130, 60], { low: true, at: .12, a: .25, am: 6.3, deep: .6 }); air(1.4 * v, 5, 'lowpass', [150, 70], { low: true, at: 1.2, a: .9, am: 3.1, deep: .7 }); tone(.5 * k * v, 1.6, 'sine', 58, 28, .1, .12); },
  fuse: v => air(.16 * v, .3, 'highpass', [4500, 7000], { am: 37, deep: .7 }),
  lock: v => { air(.3 * v, .015, 'bandpass', [3200, 2500], { q: 3 }); tone(.12 * v, .05, 'triangle', 1400, 900); air(.5 * v, .03, 'bandpass', [1500, 900], { q: 2, at: .1 }); tone(.2 * v, .07, 'triangle', 520, 300, .1); },
  wrong: v => { for (const t of [0, .17]) tone(.1 * v, .13, 'square', 196, 190, t); },
  click: v => hiss(.2 * v, .025, 'bandpass', 3200, 2600, 2),

  // feet
  step: v => { air(.2 * v, .08, 'lowpass', [520, 180], { low: true, a: .008 }); crumbs(.05 * v, 4, 0, .1, 2200, 5200, .012); },
  sand: v => air(.085 * v, .15, 'bandpass', [1500, 2600, 1300], { q: .6, a: .04 }),
  gravel: v => { air(.2 * v, .07, 'lowpass', [600, 200], { low: true }); crumbs(.13 * v, 8, 0, .14, 1100, 4200, .014); },
  plank: v => { tone(.15 * v, .09, 'triangle', R(125, 150), 80); air(.3 * v, .06, 'bandpass', [520, 260], { low: true, q: 1.2 }); },
  wade: v => { air(.2 * v, .3, 'bandpass', [600, 1500, 700], { q: .7, a: .08 }); bubbles(.04 * v, 3, .05, .25); },
  // water
  swim: v => { air(.36 * v, .95, 'lowpass', [260, 950, 320], { low: true, a: .3 }); air(.11 * v, .7, 'bandpass', [900, 2100, 1100], { q: .6, a: .26, at: .06 }); bubbles(.055 * v, 7, .3, .95); air(.07 * v, .35, 'bandpass', [2600, 1500], { q: .8, a: .05, at: .62 }); }, // the arm pulls through, bubbles, drops fall back
  paddle: v => { air(.3 * v, .62, 'lowpass', [300, 880, 340], { low: true, a: .14 }); air(.1 * v, .4, 'bandpass', [800, 1800, 1000], { q: .7, a: .1 }); bubbles(.05 * v, 5, .12, .55); air(.05 * v, .25, 'bandpass', [2500, 1500], { q: .8, a: .04, at: .6 }); }, // the blade goes in, pulls, drips
  splash: v => { air(.5 * v, .5, 'bandpass', [700, 1900, 800], { q: .6, a: .02 }); air(.7 * v, .3, 'lowpass', [500, 150], { low: true }); bubbles(.08 * v, 8, .08, .55); crumbs(.08 * v, 10, .15, .6, 2000, 5000, .018); },
  drink: v => { for (let i = 0; i < 3; i++) { const t = i * .36; air(.14 * v, .16, 'bandpass', [900, 1700], { q: 1.4, at: t, a: .06 }); tone(.17 * v, .075, 'sine', R(190, 230), 330, t + .19, .015); tone(.08 * v, .05, 'sine', 420, 250, t + .24, .01); } },
  // horses
  hoof: v => { const f = R(.9, 1.1); air(.42 * v, .07, 'lowpass', [420, 130], { low: true, a: .004 }); tone(.2 * v, .06, 'sine', 150 * f, 62); air(.1 * v, .022, 'bandpass', [1500 * f, 800], { q: 2 }); crumbs(.03 * v, 3, .02, .12, 1800, 4200, .012); },
  hoofwood: v => { const f = R(.92, 1.08); tone(.34 * v, .13, 'triangle', 178 * f, 104); tone(.2 * v, .09, 'sine', 355 * f, 290); air(.36 * v, .05, 'bandpass', [820 * f, 420], { low: true, q: 1.6 }); air(.1 * v, .018, 'bandpass', [2300, 1300], { q: 2 }); tone(.08 * v, .16, 'sine', 92, 74, .03); }, // a hollow knock: there is nothing under the planks
  hoofstone: v => { const f = R(.92, 1.1); air(.4 * v, .016, 'highpass', [2300, 1500]); tone(.13 * v, .05, 'sine', 1480 * f, 1420 * f); tone(.07 * v, .07, 'sine', 2650 * f, 2600 * f); tone(.22 * v, .05, 'sine', 210 * f, 90); crumbs(.05 * v, 4, .03, .16, 1200, 3600, .012); }, // iron on rock
  hoofsand: v => { air(.3 * v, .09, 'lowpass', [300, 110], { low: true, a: .008 }); air(.09 * v, .16, 'bandpass', [1500, 2400, 1200], { q: .6, a: .03 }); },
  neigh: v => { voice(1.1 * v, 1.25, [620, 1180, 1050, 820, 430], [[900, 2, 1], [1900, 3, .8], [3100, 4, .4]], { a: .07, vib: 70, rate: 12, am: 12, deep: .55 }); air(.25 * v, 1, 'bandpass', [1500, 2400, 1000], { q: 1, a: .1 }); air(.8 * v, .5, 'bandpass', [420, 260], { q: 1.1, at: 1.25, a: .04, low: true, am: 24, deep: .9 }); },
  nicker: v => { voice(.6 * v, .75, [150, 205, 165, 120], [[420, 2, 1], [950, 3, .6]], { a: .12, am: 17, deep: .85, vib: 9, rate: 8 }); air(.5 * v, .45, 'bandpass', [380, 230], { q: 1, at: .8, a: .05, low: true, am: 27, deep: .9 }); }, // low and friendly, then it blows through its lips
  // food: four bites, each a little softer and wetter, then it goes down
  eat: v => { air(.34 * v, .022, 'highpass', [3400, 2600]); crumbs(.62 * v, 20, 0, .075, 1500, 6200, .008); for (let i = 1; i < 5; i++) { const t = .04 + i * .215 + R(0, .025), k = 1 - i * .15; crumbs(.5 * k * v, 17 - i * 2, t, t + .08, 1200, 5600 - i * 620, .009); crumbs(.17 * k * v, 5, t + .1, t + .17, 1000, 2900, .008); air(.17 * k * v, .024, 'bandpass', [620, 480], { q: .8, at: t }); } }, // a crisp bite, then dry chewing
  door: v => { voice(.35 * v, .34, [82, 118, 96], [[620, 5, 1], [1250, 6, .7]], { a: .08, am: 43, deep: .9 }); air(.8 * v, .09, 'lowpass', [420, 140], { low: true, at: .33 }); tone(.2 * v, .07, 'triangle', 150, 90, .33); },
  pick: v => { air(.14 * v, .09, 'bandpass', [1200, 2400], { q: .8, a: .03 }); tone(.07 * v, .07, 'sine', 520, 800, .02); },
  die: v => { voice(1.1 * v, .9, [205, 175, 95, 62], [[560, 3, 1], [1050, 4, .5]], { a: .05, am: 22, deep: .35 }); air(.9 * v, .3, 'lowpass', [380, 90], { low: true, at: .75 }); },
  crack: v => { air(.8 * v, .05, 'bandpass', [2600, 900], { q: 1.6 }); for (const t of [.25, .55, .8, 1, 1.15, 1.3]) { air(.5 * v, .035, 'bandpass', [R(1500, 2600), 700], { q: 1.8, at: t }); tone(.16 * v, .06, 'triangle', R(170, 230), 100, t); } voice(.25 * v, 1.1, [58, 74, 49], [[430, 4, 1], [900, 5, .6]], { at: .3, a: .4, am: 29, deep: .9 }); air(.4 * v, 1.1, 'bandpass', [500, 1900], { q: .7, at: .8, a: .7 }); air(1.6 * v, .6, 'lowpass', [800, 70], { low: true, at: 1.9 }); tone(.8 * v, .35, 'sine', 80, 34, 1.9); crumbs(.25 * v, 20, 1.88, 2.5, 1800, 5000, .02); },

  // animals
  cluck: v => { const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) voice(.75 * v, .075, [R(430, 520), 620, 330], THROAT.bird, { at: i * R(.17, .24), a: .012 }); if (Math.random() < .4) voice(.9 * v, .3, [480, 900, 560], THROAT.bird, { at: n * .22, a: .05, vib: 20, rate: 21 }); }, chicken: v => S.cluck(v),
  rooster: v => { for (const [t, f, l] of [[0, [420, 560], .16], [.2, [560, 720], .17], [.4, [690, 980, 900], .5], [.92, [880, 620, 400], .6]]) voice(1.1 * v, l, f, THROAT.bird, { at: t, a: .03, vib: 16, rate: 17 }); },
  gull: v => { for (const [t, l] of [[0, .34], [.4, .24], [.68, .2], [.92, .18]]) voice(.8 * v, l, [900, 1380, 820], [[1500, 2.5, 1], [2900, 4, .6]], { at: t, a: .04, vib: 24, rate: 15 }); },
  snore: v => snore(v, 0), // a boar with nothing to worry about
  snort: v => { snort(v); snort(v * .8, .24); },
  boar: v => { snort(v); squeal(v * 1.1, .12, .75, [520, 1150, 900, 420]); snort(v, .9); }, // it has seen you
  boarhit: v => { snort(1.2 * v); if (Math.random() < .5) squeal(v * .7, .1, .3, [640, 980, 560]); },
  squeal: v => squeal(1.3 * v, 0, .62, [760, 1480, 1250, 520]), // hurt
  bear: v => roar(.8 * v, 1.35),
  bearhit: v => { roar(.72 * v, .62); air(.3 * v, .22, 'bandpass', [400, 1200, 500], { a: .09, at: .08 }); },
  huff: v => { air(.75 * v, .5, 'lowpass', [260, 520, 240], { low: true, a: .18 }); air(.6 * v, .6, 'lowpass', [420, 200], { low: true, a: .12, at: .7 }); voice(.4 * v, .5, [58, 66, 50], THROAT.bear, { at: .7, a: .15, am: 21, deep: .8 }); },
  mark: v => tone(.16 * v, .06, 'sine', 1300, 900),
};
const FAR = { musket: 260, pistol: 260, repeater: 280, rifle: 320, carbine: 290, assault: 290, sniper: 420, boom: 260, bear: 80, boar: 60, crack: 70, rooster: 90, neigh: 90, hoof: 38, hoofwood: 48, hoofstone: 46, hoofsand: 30, metal: 60, shatter: 60, nicker: 26, snore: 24, huff: 22, cluck: 26 };
export function play(name, dist = 0) { if (!ctx || ctx.state !== 'running' || !S[name]) return; const v = Math.max(0, 1 - dist / (FAR[name] ?? 45)) ** 1.6; if (v > .01) S[name](v); }

// ---------------------------------------------------------------- birds by day, crickets by night
// So soft that you only notice them when you listen. Silent while another window is in front.
const WILD = { birds: .03, crickets: .011 }; // loudness
let wild, heard = false, birdAt = 0, crickets;
const whistle = (v, t, f, at) => { const n = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); sweep(o.frequency, f, n, t); swell(g.gain, v, n, t * .3, t); o.connect(g).connect(out); o.start(n); o.stop(n + t + .03); };
const BIRDS = [
  v => { const k = R(.85, 1.15); let t = 0; for (let i = 3 + Math.floor(R(0, 3)); i > 0; i--) { const f = R(2300, 3500) * k, l = R(.12, .26); whistle(v, l, [f, f * R(.85, 1.25), f * R(.8, 1.1)], t); t += l + R(.04, .12); } }, // a song of a few whistles
  v => { const f = R(3900, 4700), n = 8 + Math.floor(R(0, 7)); for (let i = 0; i < n; i++) whistle(v * .7 * (.5 + i / n), .05, [f * 1.12, f * (.94 - i * .008)], i * .068); }, // a trill
  v => { const f = R(3000, 3700); for (let i = 1 + Math.floor(R(1, 4)); i > 0; i--) whistle(v * .8, .09, [f, f * 1.5, f * .95], i * .19); }, // tweet, tweet
  v => { const f = R(480, 560); for (const [t, l] of [[0, .22], [.3, .5], [.95, .28], [1.35, .28]]) whistle(v * 1.3, l, [f, f * 1.1, f * .97], t); }, // a dove, far away
];
function from(side, f) { const keep = out, p = ctx.createStereoPanner(); p.pan.value = side; p.connect(wild); out = p; try { f(); } finally { out = keep; } } // left, right or ahead
export function wilds(hour, listening) { // called every frame
  if (!ctx || ctx.state !== 'running') return; const now = ctx.currentTime;
  if (!wild) { wild = ctx.createGain(); wild.gain.value = 0; wild.connect(earth); crickets = [0, 1, 2].map(i => ({ f: 4150 + i * 290 + R(-60, 60), side: [-.8, .7, .1][i], gap: R(.5, .85), v: R(.5, 1), next: 0, till: 0 })); }
  if (listening !== heard) { heard = listening; wild.gain.cancelScheduledValues(now); wild.gain.setTargetAtTime(heard ? 1 : 0, now, heard ? .8 : .1); }
  if (!heard || !Number.isFinite(hour)) return; const ramp = x => Math.max(0, Math.min(1, x)), day = Math.min(ramp(hour - 5), ramp(20 - hour)), night = Math.max(ramp(hour - 19.5), ramp(5.5 - hour));
  if (day > 0 && now > birdAt) { const dawn = hour < 8; if (birdAt) from(R(-.9, .9), () => BIRDS[Math.floor(Math.random() * BIRDS.length)](WILD.birds * day * R(.35, 1))); birdAt = now + (dawn ? R(1.2, 4) : R(2.5, 9)); }
  if (night > 0) for (const c of crickets) {
    if (now > c.till) { c.next = now + R(1, 6); c.till = c.next + R(9, 24); } // sings for a while, then rests
    if (now >= c.next) { c.next = now + c.gap * R(.94, 1.06); from(c.side, () => { for (let i = 0; i < 4; i++) whistle(WILD.crickets * c.v * night * (.6 + i * .13), .024, [c.f, c.f * 1.015], i * .034); }); }
  }
}

// for listening tests: draws one sound into a buffer without a speaker
export async function render(name, secs = 3) { const live = [ctx, out, dry, noise, pink], C = new OfflineAudioContext(1, 44100 * secs, 44100); if (!noise) { noise = C.createBuffer(1, 88200, 44100); pink = C.createBuffer(1, 88200, 44100); const d = noise.getChannelData(0), p = pink.getChannelData(0); let a = 0, b = 0, c = 0; for (let i = 0; i < d.length; i++) { const w = d[i] = Math.random() * 2 - 1; a = .997 * a + w * .04; b = .965 * b + w * .11; c = .6 * c + w * .3; p[i] = (a + b + c) * .85; } } ctx = C; out = C.createGain(); out.connect(C.destination); S[name](1); const r = C.startRendering(); [ctx, out, dry, noise, pink] = live; return (await r).getChannelData(0); }
export const NAMES = Object.keys(S);
