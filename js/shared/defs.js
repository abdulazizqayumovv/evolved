// Every number that shapes the game lives here. Host and client both read it.

export const PROTOCOL = 14;          // bump when messages or saves change shape
export const ISLAND = 6;            // saves from before this version stood on an island of another shape
export const TICK = 20;             // host simulation steps per second
export const SNAP_EVERY = 2;        // send positions every N ticks (10 per second) to other computers; the own screen gets every tick
export const MAX_PLAYERS = 30;      // real players in one world
// The game's maker holds the private half of this key (dev-key.txt, never in the repository). A player who signs the
// host's random word with it gets the dev cheats: F2 noclip, F3 speed, F4 full bars. Nobody else can make that signature
export const DEV_PUB = { kty: 'EC', crv: 'P-256', x: 'JrDEtUmQvkZOc1flll7Pk3Wli0DAapAm6jBOC0UsY8o', y: 'S__Pdr5qKnk7I7VXesx_DAZmQ2HzaHIkb0pOfG5Oc8w' };
export const DEV_WORD = w => 'evolved-dev:' + w;
export const OXYGEN = { secs: 45, back: 3, hurt: 8 }; // seconds of air under water, seconds to fill up again at the surface, damage each second without air
export const underwater = (w, p) => { const e = p.y + eye(p); return !p.boat && e < -.15 && w.h(p.x, p.z) < e - .1; }; // the head under the surface
export const NUT_SHAKE = { chance: .15, most: 2 }; // each blow on a palm with coconuts may knock one down, at most two before it falls
export const POPULATION = 21;       // bots fill the world up to this: 19 players -> 2 bots, 21 -> 0
export const VIEW_DIST = 140;       // positions further away are not sent

export const WORLD = 1680;          // metres, square, centred on 0,0
export const GRID = 700;            // terrain cells per side
export const POS = 38;              // positions travel as 1/38 m, which reaches 862 m: past the corners of the island
export const BOARD = 8;             // the map is a chess board: A1 to H8
export const DAY = 1440;            // seconds from one sunrise to the next: one minute is an hour on the island
export const CELL = 3;              // building grid
export const STOREY = 3;            // wall height

export const HP_MAX = 100;
export const EYE = 1.6, BODY_H = 1.75, BODY_R = 0.35;
export const WALK = 4.5, SPRINT = 6.9, SWIM = 2.9, JUMP = 6.6, GRAVITY = 18;
export const INV = 30, HOTBAR = 6;
export const HEAD = { blow: 1.5, shot: 1.75 }; // how much more a hit on the head does: by hand, and by arrow or ball
export const REACH_USE = 3.6;       // how far E works
export const REACH_BUILD = 7;
export const SLEEP = 60;            // seconds a body stays lying where its player left the game

export const square = (x, z) => { const c = v => Math.max(0, Math.min(BOARD - 1, Math.floor((v / WORLD + .5) * BOARD))); return 'ABCDEFGH'[c(x)] + (BOARD - c(z)); }; // A1 is the south-west corner
export const clock = ms => (ms / 1000 / DAY * 24 + 8) % 24; // hour of the day, the same for everybody

// Rain comes by chance, but at the same moments for everybody: every `slot` seconds holds one shower or none. Returns how hard it rains, 0 to 1
export const RAIN = { slot: 720, chance: .64, least: 120, most: 300, fade: 20 };
export function rain(ms) {
  const R = RAIN, n = Math.floor(ms / 1000 / R.slot), at = ms / 1000 - n * R.slot, dice = k => { let t = Math.imul(n * 5 + k ^ 0x5bd1e995, 0x2c1b3c6d); t ^= t >>> 15; t = Math.imul(t, 0x297a2d39); t ^= t >>> 14; return (t >>> 0) / 4294967296; };
  if (dice(1) > R.chance) return 0; const long = R.least + dice(2) * (R.most - R.least), from = dice(3) * (R.slot - long), k = Math.min(at - from, from + long - at) / R.fade; return k <= 0 ? 0 : Math.min(1, k) * (.45 + .55 * dice(4));
}
export const COLLECTOR = { full: 130, sip: 10, water: 25 }; // seconds of the hardest rain that fill it; a drink takes `sip` of 100 and gives `water`

// Hunger and thirst go from 100 to 0 in this many seconds. Empty costs health, but never the last `floor` points.
export const NEEDS = { food: 1700, water: 1200, hurt: .25, floor: 12, good: 45, heal: .5, slow: .2, rest: 8 };

// A ridden horse. seat: how high its back is. Speeds in metres a second; turn: radians a second, when slow and at full gallop
export const HORSE = { seat: 1.5, trot: 5.8, gallop: 11, back: 1.5, swim: 2.3, acc: 5.5, brake: 9, jump: 7.3, turn: [2.7, 1.45], r: .55, h: 2.4, days: 14, most: 60 };
export const eye = p => p.boat ? 1.02 : p.horse ? HORSE.seat + .76 : EYE, tall = p => p.boat ? 1.27 : p.horse ? HORSE.seat + 1.02 : BODY_H; // how high the eyes and the top of the head are above the feet, or above the seat
// A boat floats on any water deep enough. Whoever sits in it and holds a paddle rows it; every further paddle adds `more` to the speed.
export const BOAT = { num: 20, hp: 250, each: 3, seats: [1.2, .05, -1.1], floor: .1, v: 4.4, more: .4, turn: .95, stroke: .78, drag: .75 }; // seats: metres behind the middle

// Falling: the first metres are free, then every metre costs health. About 12 metres kill, whatever you wear. Water catches you.
export const FALL = { free: 3.6, each: 11.5 }, fallHurt = drop => Math.max(0, drop - FALL.free) * FALL.each;
// Ground steeper than this does not hold anybody: you slide down and cannot jump off it
export const STEEP = .85;   // where the ground turns to bare rock
export const CLIMB = 1.0;   // the slope people can still walk up (about 45 degrees); steeper, they slide back down

export const botCount = players => Math.max(0, POPULATION - players);

// ---------------------------------------------------------------- items
// kind: res | tool | gun | bow | ammo | food | armor | place | lock | bomb | live
// melee stats: dmg, cd (seconds between swings), reach
// gather: [tree, ore, leaf] amount per swing, [least, most] for a random one; 0 = this tool is no good for it. weapon: hurts people and animals only. sd: [damage to chests, fires and other loose things]; walls need dynamite
const it = {};
const add = (id, name, o) => { it[id] = { id, name, stack: 1, ...o }; };

add('wood', 'Wood', { kind: 'res', stack: 500 });
add('stone', 'Stone', { kind: 'res', stack: 500 });
add('leaf', 'Leaf', { kind: 'res', stack: 200 });
add('rope', 'Rope', { kind: 'res', stack: 50 });
add('iron_ore', 'Iron ore', { kind: 'res', stack: 200 });
add('iron_bar', 'Iron bar', { kind: 'res', stack: 100 });
add('steel_bar', 'Steel bar', { kind: 'res', stack: 100 });
add('charcoal', 'Charcoal', { kind: 'res', stack: 200 });
add('sulfur', 'Sulfur', { kind: 'res', stack: 200 });
add('gunpowder', 'Gunpowder', { kind: 'res', stack: 200 });
add('leather', 'Leather', { kind: 'res', stack: 100 });
add('bone', 'Bone', { kind: 'res', stack: 100 });
add('feather', 'Feather', { kind: 'res', stack: 100 });

// An iron axe fells a tree, and an iron pickaxe breaks a rock, in about 10 blows; stone ones need about 15.
add('rock', 'Rock', { kind: 'tool', dmg: 8, cd: .7, reach: 2.4, gather: [4, [2, 3], 4], sd: [2, 0] });
add('stone_hatchet', 'Stone hatchet', { kind: 'tool', dmg: 12, cd: .75, reach: 2.5, gather: [11, 0, 5], sd: [12, 1], dur: 150 });
add('stone_pickaxe', 'Stone pickaxe', { kind: 'tool', dmg: 11, cd: .8, reach: 2.5, gather: [4, 10, 5], sd: [6, 5], dur: 150 });
add('iron_hatchet', 'Iron hatchet', { kind: 'tool', dmg: 17, cd: .7, reach: 2.6, gather: [17, 0, 6], sd: [22, 2], dur: 350 });
add('iron_pickaxe', 'Iron pickaxe', { kind: 'tool', dmg: 15, cd: .75, reach: 2.6, gather: [6, 15, 6], sd: [10, 14], dur: 350 });
add('hammer', 'Building hammer', { kind: 'tool', dmg: 7, cd: .7, reach: 2.4, gather: [2, 2, 2], sd: [0, 0], build: true }); // repairs, upgrades and takes down; it builds nothing
add('plan', 'Building plan', { kind: 'tool', dmg: 0, cd: .5, reach: 2, gather: [0, 0, 0], sd: [0, 0], plan: true }); // builds: hold the left button, the right one chooses what

add('paddle', 'Paddle', { kind: 'tool', dmg: 7, cd: .8, reach: 2.6, gather: [2, 0, 3], sd: [1, 0], row: true });
add('knife', 'Bone knife', { kind: 'tool', dmg: 15, cd: .48, reach: 2.4, gather: [0, 0, 6], sd: [0, 0], dur: 160, skin: true, weapon: true });
add('machete', 'Machete', { kind: 'tool', dmg: 21, cd: .62, reach: 2.7, gather: [0, 0, 10], sd: [0, 0], dur: 260, skin: true, weapon: true }); // clears bushes quickly, but no weapon gets wood or stone
add('spear', 'Stone spear', { kind: 'tool', dmg: 20, cd: .95, reach: 3.5, gather: [0, 0, 3], sd: [0, 0], dur: 120, thrust: true, weapon: true });
add('iron_spear', 'Iron spear', { kind: 'tool', dmg: 26, cd: .95, reach: 3.6, gather: [0, 0, 3], sd: [0, 0], dur: 240, thrust: true, weapon: true });
add('bow', 'Wooden bow', { kind: 'bow', dmg: 17, cd: .55, draw: .8, speed: 52, ammo: 'arrow', sd: [0, 0], dur: 160, weapon: true });
add('pistol', 'Flintlock pistol', { kind: 'gun', dmg: 25, cd: .5, reload: 2.4, spread: .03, range: 60, ammo: 'bullet', sd: [0, 0], dur: 120, weapon: true });
add('musket', 'Musket', { kind: 'gun', dmg: 40, cd: .5, reload: 3.8, spread: .005, range: 150, ammo: 'bullet', sd: [0, 0], dur: 100, zoom: true, weapon: true, long: true });
// rifles: a magazine (mag shots before reloading), learnt first at a workbench with scrap (UNLOCK)
add('repeater', 'Lever-action rifle', { kind: 'gun', dmg: 30, cd: .6, reload: 3.6, mag: 7, spread: .012, range: 110, ammo: 'cartridge', sd: [0, 0], dur: 220, zoom: true, weapon: true, long: true, kick: .04, rail: true });
add('rifle', 'Bolt-action rifle', { kind: 'gun', dmg: 48, cd: 1.25, reload: 3.2, mag: 5, spread: .002, range: 220, ammo: 'cartridge', sd: [0, 0], dur: 180, zoom: true, weapon: true, long: true, kick: .06, optic: 4 });
add('carbine', 'Semi-auto carbine', { kind: 'gun', dmg: 27, cd: .28, reload: 2.8, mag: 12, spread: .009, range: 130, ammo: 'cartridge', sd: [0, 0], dur: 260, zoom: true, weapon: true, long: true, kick: .028, rail: true });
add('assault', 'Assault rifle', { kind: 'gun', dmg: 21, cd: .11, reload: 3, mag: 25, spread: .02, range: 120, ammo: 'cartridge', sd: [0, 0], dur: 450, zoom: true, weapon: true, long: true, kick: .013, auto: true, rail: true }); // keeps firing while the button is held
add('sniper', 'Sniper rifle', { kind: 'gun', dmg: 85, cd: 1.9, reload: 3.8, mag: 4, spread: .0005, range: 400, ammo: 'cartridge', sd: [0, 0], dur: 150, zoom: true, weapon: true, long: true, kick: .1, optic: [2, 6] }); // its own scope: the mouse wheel turns it from 2x to 6x
// optic: how many times closer things look through it (a range: the wheel sets it). rail: a 2x or 3x scope can be put on it
add('arrow', 'Arrow', { kind: 'ammo', stack: 100 });
add('bullet', 'Musket ball', { kind: 'ammo', stack: 100 });
add('cartridge', 'Rifle cartridge', { kind: 'ammo', stack: 100 });
add('scope2', '2x scope', { kind: 'res', stack: 1, sc: 2 }); // goes onto a rifle: double-click it in the bag
add('scope3', '3x scope', { kind: 'res', stack: 1, sc: 3 });
export const RIFLES = ['repeater', 'rifle', 'carbine', 'assault', 'sniper'];
// how many times closer things look when aiming: a scope on the rail, the gun's own optic, or plain sights. lvl: where the wheel has turned a zoom scope
export const opticOf = (s, lvl = 2) => { const d = it[s?.id]; if (d?.kind !== 'gun') return 1; if (Array.isArray(d.optic)) return Math.max(d.optic[0], Math.min(d.optic[1], lvl)); return d.optic ?? (d.rail && s.sc ? s.sc : d.long ? 1.35 : 1.2); };

// heal: health, fill: hunger, water: thirst. Raw meat hurts, raw fish and eggs do not; cooking makes everything better.
const food = (id, name, look, raw, cooked) => {
  add('raw_' + id, 'Raw ' + name, { kind: 'food', stack: 20, heal: raw[0], fill: raw[1], cook: 'cooked_' + id, look });
  add('cooked_' + id, 'Cooked ' + name, { kind: 'food', stack: 20, heal: cooked[0], fill: cooked[1], look });
};
food('boar', 'boar meat', 'steak', [-10, 5], [25, 30]);
food('bear', 'bear meat', 'steak', [-14, 6], [35, 40]);
food('chicken', 'chicken', 'leg', [-8, 3], [15, 18]);
food('gull', 'seagull', 'leg', [-8, 2], [10, 12]);
food('sardine', 'sardine', 'fish', [2, 4], [8, 10]);
food('salmon', 'salmon', 'fish', [4, 8], [18, 20]);
food('tuna', 'tuna', 'fish', [6, 12], [28, 32]);
food('egg', 'egg', 'egg', [2, 4], [8, 10]);
// Fruit is for a dry mouth: no health, hardly any hunger
add('melon', 'Watermelon', { kind: 'food', stack: 10, heal: 0, fill: 5, water: 10, look: 'melon' });
add('coconut', 'Coconut', { kind: 'food', stack: 10, heal: 0, fill: 3, water: 8, look: 'fruit' });
export const BERRIES = ['berry', 'blueberry', 'blackberry'];
for (const [i, name] of ['Raspberries', 'Blueberries', 'Blackberries'].entries()) add(BERRIES[i], name, { kind: 'food', stack: 20, heal: 0, fill: 1, water: 4, look: 'fruit' });
add('cactus', 'Cactus flesh', { kind: 'food', stack: 20, heal: 0, fill: 1, water: 5, look: 'fruit' }); // bitter, but wet
add('hen', 'Live hen', { kind: 'live', stack: 10, animal: 'chicken' });
add('rooster', 'Live rooster', { kind: 'live', stack: 10, animal: 'rooster' });
// what a seagull dares to snatch out of a hand
const LIGHT = ['leaf', 'rope', 'feather', 'bone', 'leather'];
export const isLight = id => !!it[id] && (it[id].kind === 'food' || it[id].kind === 'ammo' || LIGHT.includes(id));

export const SLOTS = ['head', 'chest', 'legs', 'feet', 'hands'];
export const SETS = ['leather', 'woodplate', 'chain', 'iron', 'brig'];
const armor = (id, name, set, slot, pts, dur, slow = 0) => add(id, name, { kind: 'armor', set, slot, pts, dur, slow });
armor('leather_shirt', 'Leather shirt', 'leather', 'chest', 4, 35);
armor('leather_pants', 'Leather pants', 'leather', 'legs', 3, 35);
armor('leather_boots', 'Leather boots', 'leather', 'feet', 2, 30);
armor('leather_gloves', 'Leather gloves', 'leather', 'hands', 2, 35);
armor('wood_helmet', 'Wooden helmet', 'woodplate', 'head', 4, 25);
armor('wood_chest', 'Wooden chestplate', 'woodplate', 'chest', 7, 40);
armor('wood_legs', 'Wooden leggings', 'woodplate', 'legs', 5, 30);
armor('wood_boots', 'Wooden boots', 'woodplate', 'feet', 4, 25);
armor('chain_helmet', 'Chainmail coif', 'chain', 'head', 5, 35);
armor('chain_chest', 'Chainmail shirt', 'chain', 'chest', 12, 55);
armor('chain_legs', 'Chainmail leggings', 'chain', 'legs', 8, 45);
armor('chain_boots', 'Chainmail boots', 'chain', 'feet', 5, 35);
armor('iron_helmet', 'Iron helmet', 'iron', 'head', 7, 60);
armor('iron_chest', 'Iron chestplate', 'iron', 'chest', 15, 100);
armor('iron_legs', 'Iron leggings', 'iron', 'legs', 11, 60);
armor('iron_boots', 'Iron boots', 'iron', 'feet', 7, 60);
// Iron-and-leather armour: small iron plates riveted onto thick leather. The best protection, and warm; the full set slows you 5%.
armor('brig_helmet', 'Iron-leather helmet', 'brig', 'head', 10, 120);
armor('brig_chest', 'Iron-leather coat', 'brig', 'chest', 20, 170, .02);
armor('brig_legs', 'Iron-leather leggings', 'brig', 'legs', 15, 130, .02);
armor('brig_boots', 'Iron-leather boots', 'brig', 'feet', 9, 110, .01);
armor('brig_gloves', 'Iron-leather gloves', 'brig', 'hands', 6, 110);
const OLD_IDS = { steel_helmet: 'brig_helmet', steel_chest: 'brig_chest', steel_legs: 'brig_legs', steel_boots: 'brig_boots', steel_gloves: 'brig_gloves' }; // the knight's armour that was

add('campfire', 'Campfire', { kind: 'place', stack: 5 });
add('chest', 'Chest', { kind: 'place', stack: 5 });
add('workbench', 'Workbench', { kind: 'place', stack: 2 });
add('smelter', 'Smelter', { kind: 'place', stack: 2 });
add('coop', 'Chicken coop', { kind: 'place', stack: 2 });
add('toolbox', 'Toolbox', { kind: 'place', stack: 2 });
add('bed', 'Bed', { kind: 'place', stack: 2 });
add('ladder', 'Ladder', { kind: 'place', stack: 10 });
add('net', 'Fishing net', { kind: 'place', stack: 5 });
add('collector', 'Rain collector', { kind: 'place', stack: 2 });
add('fence', 'Fence', { kind: 'place', stack: 50 });
add('gate', 'Gate', { kind: 'place', stack: 5 });
add('boat', 'Boat', { kind: 'place', stack: 1 });
add('lock', 'Lock', { kind: 'lock', stack: 10 });
add('code_lock', 'Code lock', { kind: 'lock', stack: 10, code: true });
add('dynamite', 'Dynamite', { kind: 'bomb', stack: 10 });
add('torch', 'Torch', { kind: 'place', stack: 10 });
// old metal from the roads: scrap is worth keeping, tubes and signs go into a recycler
add('recycler', 'Recycler', { kind: 'place', stack: 2 }); // never made by anybody: one stands in every gas station
add('scrap', 'Scrap metal', { kind: 'res', stack: 1000 });
add('metal_pipe', 'Metal tube', { kind: 'res', stack: 20 });
add('metal_sign', 'Metal sign', { kind: 'res', stack: 10 });
add('gear', 'Gears', { kind: 'res', stack: 50 });
add('spring', 'Springs', { kind: 'res', stack: 50 });

export const ITEMS = it;
export const ITEM_IDS = Object.keys(it);                       // index in this list is the wire id
export const ITEM_NUM = Object.fromEntries(ITEM_IDS.map((k, i) => [k, i + 1])); // 0 = empty hand
// Things that must be learnt before they can be made: scrap paid once at a workbench, kept for good, also after death.
// by: learnt together with any of these instead
export const UNLOCK = { repeater: { scrap: 120 }, rifle: { scrap: 250 }, carbine: { scrap: 300 }, assault: { scrap: 450 }, sniper: { scrap: 600 }, cartridge: { by: ['repeater', 'rifle', 'carbine', 'assault', 'sniper'] }, scope2: { by: ['repeater', 'rifle', 'carbine', 'assault', 'sniper'] }, scope3: { by: ['repeater', 'rifle', 'carbine', 'assault', 'sniper'] } };
export const knows = (learnt, id) => { const u = UNLOCK[id]; return !u || (u.by ? u.by.some(k => learnt?.includes(k)) : !!learnt?.includes(id)); };
export const cleanLearnt = l => Array.isArray(l) ? [...new Set(l.filter(k => typeof k === 'string' && UNLOCK[k]?.scrap))] : [];
export const magOf = id => it[id]?.mag ?? 1;
export const FIST = { id: '', name: 'Fist', kind: 'tool', dmg: 3, cd: .55, reach: 2.2, gather: [2, 0, 4], sd: [0, 0] };

// ---------------------------------------------------------------- recipes
// near: a structure that must stand within 4 m
const R = (id, cost, n = 1, near = null, tab = 'Tools') => ({ id, cost, n, near, tab });
export const RECIPES = [
  R('rope', { leaf: 5 }, 1, null, 'Materials'),
  R('steel_bar', { iron_bar: 2, charcoal: 2 }, 1, 'smelter', 'Materials'),
  R('gunpowder', { sulfur: 4, charcoal: 4 }, 4, null, 'Materials'),
  R('stone_hatchet', { wood: 30, stone: 20, rope: 1 }),
  R('stone_pickaxe', { wood: 30, stone: 25, rope: 1 }),
  R('plan', { wood: 10, leaf: 5 }),
  R('hammer', { wood: 40, stone: 10 }),
  R('iron_hatchet', { wood: 40, iron_bar: 5, rope: 1 }),
  R('iron_pickaxe', { wood: 40, iron_bar: 5, rope: 1 }),
  R('spear', { wood: 50, stone: 10, rope: 1 }, 1, null, 'Weapons'),
  R('knife', { wood: 10, bone: 3, rope: 1 }, 1, null, 'Weapons'),
  R('bow', { wood: 60, rope: 3 }, 1, null, 'Weapons'),
  R('arrow', { wood: 10, stone: 5, feather: 2 }, 5, null, 'Weapons'),
  R('iron_spear', { wood: 40, iron_bar: 4, rope: 2 }, 1, null, 'Weapons'),
  R('machete', { wood: 20, iron_bar: 4, leather: 1 }, 1, null, 'Weapons'),
  R('pistol', { wood: 30, iron_bar: 10, steel_bar: 2 }, 1, 'workbench', 'Weapons'),
  R('musket', { wood: 60, iron_bar: 14, steel_bar: 5 }, 1, 'workbench', 'Weapons'),
  R('bullet', { iron_bar: 1, gunpowder: 4 }, 4, null, 'Weapons'),
  R('repeater', { wood: 50, steel_bar: 4, metal_pipe: 1, spring: 2, gear: 2 }, 1, 'workbench', 'Weapons'),
  R('rifle', { wood: 60, steel_bar: 8, metal_pipe: 2, spring: 2, gear: 4 }, 1, 'workbench', 'Weapons'),
  R('carbine', { wood: 50, steel_bar: 10, metal_pipe: 2, spring: 3, gear: 3 }, 1, 'workbench', 'Weapons'),
  R('assault', { wood: 20, steel_bar: 16, metal_pipe: 3, spring: 5, gear: 6, scrap: 40 }, 1, 'workbench', 'Weapons'),
  R('sniper', { wood: 40, steel_bar: 18, metal_pipe: 4, spring: 3, gear: 6 }, 1, 'workbench', 'Weapons'),
  R('scope2', { steel_bar: 2, metal_pipe: 1, scrap: 25 }, 1, 'workbench', 'Weapons'),
  R('scope3', { steel_bar: 3, metal_pipe: 1, scrap: 50 }, 1, 'workbench', 'Weapons'),
  R('cartridge', { iron_bar: 1, gunpowder: 6, scrap: 1 }, 4, 'workbench', 'Weapons'),
  R('torch', { wood: 20, leaf: 8 }, 1, null, 'Base'),
  R('campfire', { wood: 50, stone: 20 }, 1, null, 'Base'),
  R('chest', { wood: 120, rope: 2 }, 1, null, 'Base'),
  R('workbench', { wood: 100, stone: 50, rope: 2 }, 1, null, 'Base'),
  R('smelter', { stone: 150, wood: 60 }, 1, null, 'Base'),

  R('coop', { wood: 140, rope: 3, leaf: 20 }, 1, null, 'Base'),

  R('bed', { wood: 60, leaf: 40, rope: 3 }, 1, null, 'Base'),

  R('net', { rope: 8, wood: 30 }, 1, null, 'Base'),
  R('collector', { wood: 80, leaf: 20, rope: 2 }, 1, null, 'Base'),

  R('boat', { wood: 250, rope: 6 }, 1, null, 'Base'),
  R('paddle', { wood: 40, rope: 1 }, 1, null, 'Base'),
  R('lock', { iron_bar: 3, wood: 10 }, 1, null, 'Base'),
  R('code_lock', { iron_bar: 6, steel_bar: 1 }, 1, null, 'Base'),
  R('dynamite', { gunpowder: 40, steel_bar: 2, rope: 3 }, 1, 'workbench', 'Base'),
  R('leather_shirt', { leather: 8, rope: 1 }, 1, null, 'Clothing'),
  R('leather_pants', { leather: 6, rope: 1 }, 1, null, 'Clothing'),
  R('leather_boots', { leather: 4 }, 1, null, 'Clothing'),
  R('leather_gloves', { leather: 3 }, 1, null, 'Clothing'),
  R('wood_helmet', { wood: 60, rope: 1 }, 1, null, 'Clothing'),
  R('wood_chest', { wood: 120, rope: 2 }, 1, null, 'Clothing'),
  R('wood_legs', { wood: 90, rope: 2 }, 1, null, 'Clothing'),
  R('wood_boots', { wood: 50, rope: 1 }, 1, null, 'Clothing'),
  R('chain_helmet', { iron_bar: 6 }, 1, 'workbench', 'Clothing'),
  R('chain_chest', { iron_bar: 12 }, 1, 'workbench', 'Clothing'),
  R('chain_legs', { iron_bar: 9 }, 1, 'workbench', 'Clothing'),
  R('chain_boots', { iron_bar: 5 }, 1, 'workbench', 'Clothing'),
  R('iron_helmet', { iron_bar: 10, leather: 2 }, 1, 'workbench', 'Clothing'),
  R('iron_chest', { iron_bar: 20, leather: 4 }, 1, 'workbench', 'Clothing'),
  R('iron_legs', { iron_bar: 15, leather: 3 }, 1, 'workbench', 'Clothing'),
  R('iron_boots', { iron_bar: 8, leather: 2 }, 1, 'workbench', 'Clothing'),
  R('brig_helmet', { leather: 6, iron_bar: 8, rope: 1 }, 1, 'workbench', 'Clothing'),
  R('brig_chest', { leather: 14, iron_bar: 18, steel_bar: 4, rope: 2 }, 1, 'workbench', 'Clothing'),
  R('brig_legs', { leather: 10, iron_bar: 12, steel_bar: 2, rope: 1 }, 1, 'workbench', 'Clothing'),
  R('brig_boots', { leather: 6, iron_bar: 6 }, 1, 'workbench', 'Clothing'),
  R('brig_gloves', { leather: 4, iron_bar: 4 }, 1, 'workbench', 'Clothing'),
];
export const RECIPE_TABS = ['Tools', 'Weapons', 'Base', 'Clothing', 'Materials'];

// ---------------------------------------------------------------- resource nodes
// tree: falls over, leaves a stump and grows back. pick: taken with E. crown: how low and how wide the branches are
export const NODES = {
  palm:   { name: 'Palm', g: 0, hp: 155, gives: 'wood',     r: .34, h: 8,   time: 200, tree: true, crown: [5, 2.6], drops: ['coconut', 2, 3], felled: [5, 9] }, // only the one in four that bears nuts; felled: leaves from the crown when it comes down
  pine:   { name: 'Pine', g: 0, hp: 170, gives: 'wood',     r: .42, h: 12,  time: 240, tree: true, crown: [3.3, 3] },
  oak:    { name: 'Oak', g: 0, hp: 190, gives: 'wood',     r: .5,  h: 9,   time: 260, tree: true, crown: [3.4, 3.2], felled: [8, 14] }, // a pine's needles are no use, so it gives none
  stone:  { name: 'Stone', g: 1, hp: 150, gives: 'stone',    r: 1.0, h: 1.3, time: 240 },
  iron:   { name: 'Iron ore', g: 1, hp: 66,  gives: 'iron_ore', r: 1.0, h: 1.4, time: 300, rate: .45 },
  sulfur: { name: 'Sulfur', g: 1, hp: 60,  gives: 'sulfur',   r: 1.0, h: 1.4, time: 320, rate: .45 },
  leaf:   { name: 'Bush', g: 2, hp: 12,  gives: 'leaf',     r: 0,   h: 1,   time: 150, pick: true },
  melon:  { name: 'Watermelon', g: 2, hp: 1, gives: 'melon', r: 0, h: .5,  time: 300, pick: true, take: 'Take the watermelon' },
  coconut: { name: 'Coconut', g: 2, hp: 1, gives: 'coconut', r: 0, h: .35, time: 260, pick: true, take: 'Pick up the coconut' }, // fallen, under palms
  berry:      { name: 'Raspberry bush', g: 2, hp: 4, gives: 'berry', r: 0, h: .95, time: 300, pick: true, take: 'Pick the raspberries' },
  blueberry:  { name: 'Blueberry bush', g: 2, hp: 4, gives: 'blueberry', r: 0, h: .7, time: 300, pick: true, take: 'Pick the blueberries' },
  blackberry: { name: 'Blackberry bush', g: 2, hp: 4, gives: 'blackberry', r: 0, h: 1.1, time: 300, pick: true, take: 'Pick the blackberries' },
  cactus: { name: 'Cactus', g: 2, hp: 14, gives: 'cactus', r: .3, h: 3, time: 300, rate: .3 }, // in the desert: cut it for something to drink
  scrub:  { name: 'Dry bush', g: 2, hp: 8, gives: 'leaf', r: 0, h: .8, time: 200, pick: true },
  barrel: { name: 'Barrel', g: 3, hp: 35,  r: .42, h: 1,   time: 260 },     // any blow breaks it, see BARREL
  crate:  { name: 'Crate', g: 3, hp: 60,  r: .44, h: .72, time: 420 },     // in broken cars, caves, ruins and wrecks, see CRATE
  drum:   { name: 'Metal barrel', g: 3, hp: 70, r: .34, h: .92, time: 480, metal: true }, // rusting by the roads, see LOOT
  roadsign: { name: 'Road sign', g: 3, hp: 90, r: .1, h: 2.5, time: 900, metal: true },
  bow_part:   { name: 'Shipwreck', g: 0, hp: 420, gives: 'wood', r: 1.75, h: 2.3, time: 900 },
  stern_part: { name: 'Shipwreck', g: 0, hp: 520, gives: 'wood', r: 1.9,  h: 2.9, time: 900 },
};
export const isTree = t => !!NODES[t].tree;
// What a barrel may hold: [item, least, most, weight]. It spills 1 or 2 different things, mostly plain ones.
export const BARREL = [
  ['wood', 20, 50, 10], ['stone', 15, 40, 10], ['rope', 1, 3, 8], ['leaf', 5, 12, 6], ['leather', 1, 3, 5], ['bone', 1, 3, 5], ['feather', 3, 6, 5], ['charcoal', 4, 8, 5], ['iron_ore', 4, 10, 5],
  ['arrow', 3, 6, 4], ['cooked_chicken', 1, 1, 3], ['coconut', 1, 1, 3], ['sulfur', 3, 6, 2.5], ['iron_bar', 1, 2, 1.5], ['gunpowder', 2, 5, .8], ['bullet', 1, 3, .6], ['lock', 1, 1, .3], ['steel_bar', 1, 1, .15],
];

// A crate holds 2 things, worth more. Weapons and armour are rare, a pistol about one crate in 80; a musket is only ever made.
export const CRATE = [
  ['iron_ore', 8, 16, 10], ['iron_bar', 3, 7, 8], ['leather', 4, 8, 8], ['rope', 3, 7, 8], ['charcoal', 8, 16, 7], ['arrow', 6, 12, 6], ['sulfur', 6, 14, 5], ['cooked_boar', 1, 2, 5],
  ['gunpowder', 5, 12, 2.5], ['bullet', 3, 8, 2], ['lock', 1, 1, 1.5], ['steel_bar', 1, 2, 1.2], ['iron_hatchet', 1, 1, .6], ['iron_pickaxe', 1, 1, .6], ['iron_spear', 1, 1, .5], ['code_lock', 1, 1, .5],
  ['scrap', 5, 12, 4], ['gear', 1, 3, 2.5], ['spring', 1, 3, 2.5], ['metal_pipe', 1, 2, 1.5], ['cartridge', 3, 6, .8],
  ['pistol', 1, 1, .4], ['chain_chest', 1, 1, .4], ['iron_helmet', 1, 1, .35], ['iron_legs', 1, 1, .25], ['iron_chest', 1, 1, .2], ['dynamite', 1, 1, .2], ['brig_helmet', 1, 1, .08],
];

// An old metal barrel always holds scrap, sometimes one more thing; a road sign breaks into its tube and its plate
export const DRUM = [['gear', 1, 3, 5], ['spring', 1, 3, 5], ['metal_pipe', 1, 1, 3], ['iron_bar', 1, 2, 3], ['bullet', 1, 3, .6], ['gunpowder', 2, 5, .6], ['cartridge', 2, 4, .5]];
// sure: always in it; pool: [item, least, most, weight] to draw from; n: how many draws (else 1 or 2, one less when something is sure)
export const LOOT = { barrel: { pool: BARREL }, crate: { pool: CRATE, n: 2 }, drum: { sure: [['scrap', 4, 9]], pool: DRUM, n: 1 }, roadsign: { sure: [['metal_pipe', 1, 2], ['metal_sign', 1, 1]] } };
// what a recycler makes of a thing: [[item, how many], ...], seconds. Old guns give back their metal parts
export const RECYCLE = { metal_pipe: [[['scrap', 3], ['iron_bar', 1]], 5], metal_sign: [[['scrap', 5]], 5], pistol: [[['scrap', 10], ['spring', 1]], 8], musket: [[['scrap', 15], ['metal_pipe', 1], ['gear', 1]], 10] };

// ---------------------------------------------------------------- structures
// Three tiers: wood, stone, iron. cost: what placing it and each upgrade takes, in TIER_ITEM of that tier.
// Only dynamite harms these. One stick takes BLAST.wall: a wall falls after 1 (wood), 3 (stone) or 5 (iron).
export const TIERS = ['wood', 'stone', 'iron'], TIER_ITEM = ['wood', 'stone', 'iron_bar'];
export const BLAST = { fuse: 8, wall: 300, side: .35, r: 2.2, dmg: 150, reach: 6 }; // side: share that other pieces within r metres take; dmg, reach: people and animals
export const STRUCTS = {
  foundation: { name: 'Foundation', hp: [500, 1500, 2700], cost: [50, 60, 14] },
  wall:       { name: 'Wall',       hp: [260, 800, 1450],  cost: [30, 40, 10], edge: true },
  doorway:    { name: 'Doorway',    hp: [240, 750, 1400],  cost: [25, 35, 8], edge: true },
  door:       { name: 'Door',       hp: [200, 600, 1150],  cost: [40, 50, 10], lock: true },
  window:     { name: 'Window',     hp: [240, 750, 1400],  cost: [28, 38, 9], edge: true },
  floor:      { name: 'Ceiling',    hp: [240, 750, 1400],  cost: [25, 35, 8] },
  stairs:     { name: 'Stairs',     hp: [260, 800, 1450],  cost: [40, 50, 10] },
  campfire:   { name: 'Campfire',   hp: [120], r: .55, h: .4, slots: 6, place: true },
  chest:      { name: 'Chest',      hp: [200], r: .55, h: .8, slots: 18, place: true, lock: true },
  workbench:  { name: 'Workbench',  hp: [250], r: .8,  h: 1,  place: true },
  smelter:    { name: 'Smelter',    hp: [400], r: .8,  h: 1.9, slots: 8, place: true },
  recycler:   { name: 'Recycler',   hp: [450], r: .75, h: 1.45, slots: 10, place: true }, // needs no fuel, belongs to nobody (owner 0)
  coop:       { name: 'Chicken coop', hp: [300], r: 1.15, h: 1.5, slots: 12, place: true, lock: true },
  toolbox:    { name: 'Toolbox',    hp: [350], r: .6,  h: 1.3, slots: 12, place: true, lock: true },
  bed:        { name: 'Bed',        hp: [180], r: .85, h: .45, place: true },
  ladder:     { name: 'Ladder',     hp: [120], r: .3,  h: 3,   place: true },  // hangs on a wall
  torch:      { name: 'Torch',      hp: [40],  r: .12, h: .6,  place: true },  // hangs on a wall too, and burns for ever
  net:        { name: 'Fishing net', hp: [120], r: .7, h: .9, slots: 6, place: true }, // stands in shallow water
  collector:  { name: 'Rain collector', hp: [160], r: .62, h: 1.15, place: true }, // fills when it rains, not under a roof
  fence:      { name: 'Fence',      hp: [150], r: 1.3, h: 1.25, place: true }, // people jump over it, animals cannot
  gate:       { name: 'Gate',       hp: [200], r: 1.3, h: 1.25, place: true, lock: true },
  boat:       { name: 'Boat',       hp: [250], r: 2.1, h: .7, place: true }, // put on the water; from then on it lives in World.boats
};
export const FENCE = 1.25, isFence = k => k === 'fence' || k === 'gate'; // half the length of one piece; they join end to end
// A toolbox covers everything within r metres. Only those who have opened it can build there. Every island day it takes
// `share` of what each piece cost; pieces it cannot pay for, and pieces without any toolbox, fall apart in `days` (wood, stone, iron).
export const WRECK = { least: 3, gap: 1.5 }; // your own base, inside your toolbox: the first blow does at least this, each next one within gap seconds twice the last
export const TOOLBOX = { r: 20, share: .08, days: [4, 8, 12], grace: 24, takes: ['wood', 'stone', 'iron_bar'] }; // grace: minutes a new piece stands by itself
export const NET = { every: 70, max: 8, fish: ['raw_sardine', 'raw_salmon', 'raw_tuna'] };  // every: seconds for one fish
export const fishIn = inv => NET.fish.reduce((t, k) => t + count(inv, k), 0);
export const MAX_BEDS = 5;
// Every hen lays an egg in `egg` seconds. A hen and a rooster together hatch a chick every `hatch` seconds, up to `max` birds.
export const COOP = { egg: 75, hatch: 120, max: 10, eggs: 40 };
export const birds = inv => [count(inv, 'hen'), count(inv, 'rooster'), count(inv, 'raw_egg')];
export const BUILD_ORDER = ['foundation', 'wall', 'doorway', 'door', 'window', 'floor', 'stairs'];
// what the building plan makes, round its wheel from the top, and what each takes from the bag: grid pieces their wood, the rest what making them used to take
export const PLAN = ['foundation', 'wall', 'window', 'doorway', 'floor', 'stairs', 'fence', 'gate', 'door', 'ladder', 'toolbox'];
const PLAN_COST = { toolbox: { wood: 100, stone: 30, rope: 2 }, ladder: { wood: 60, rope: 2 }, fence: { wood: 15 }, gate: { wood: 40, rope: 1 } };
export const planCost = k => PLAN_COST[k] ?? { wood: STRUCTS[k].cost[0] };
export const PLAN_TELL = { foundation: 'The ground floor. Everything else stands on it', wall: 'Keeps people out', window: 'A wall you can look and shoot through', doorway: 'A wall with room for a door', floor: 'A ceiling, and the floor of the storey above', stairs: 'Up to the next storey', fence: 'People jump over it, animals cannot', gate: 'A fence you can open and lock', door: 'Goes in a doorway. Put a lock on it', ladder: 'Hangs on a wall', toolbox: 'Claims the ground around it. Feed it or the base falls apart' };
export const DECAY_MS = 30 * 86400e3;     // whatever belongs to somebody who has not played here this long disappears
export const MAX_STRUCTS_EACH = 400;

// what burns in what: input -> [output, seconds]
const cooking = secs => Object.fromEntries(Object.values(it).filter(i => i.cook).map(i => [i.id, [i.cook, secs]]));
export const BURN = { campfire: cooking(6), smelter: { iron_ore: ['iron_bar', 2.5], ...cooking(4) } };

// ---------------------------------------------------------------- animals
// fights: attacks whoever hurt it, and any player who comes closer than `near` metres
export const ANIMALS = {
  boar:    { num: 10, name: 'Boar',    hp: 55,  walk: 1.3, run: 6.1, n: 26, r: .55, h: .95, fights: true, near: 5.5, dmg: 14, cd: 1.1, reach: 1.9, time: 70,
             loot: { raw_boar: 4, leather: 5, bone: 3 }, parts: 3 },
  bear:    { num: 11, name: 'Bear',    hp: 150, walk: 1.1, run: 6.4, n: 15, r: .8,  h: 1.5, fights: true, near: 8, dmg: 27, cd: 1.35, reach: 2.4, time: 110,
             loot: { raw_bear: 6, leather: 10, bone: 6 }, parts: 4 },
  horse:   { num: 18, name: 'Horse', hp: 130, walk: 1.25, run: 9, n: 14, r: .62, h: 1.7, ride: true, time: 240, loot: { leather: 12, bone: 6 }, parts: 4 }, // E to ride. Lives in small herds
  chicken: { num: 12, name: 'Hen', hp: 10,  walk: .8,  run: 4.6, n: 40, r: .32, h: .55, time: 45, live: 'hen', loot: { raw_chicken: 2, feather: 6, bone: 1 }, parts: 1 },
  rooster: { num: 17, name: 'Rooster', hp: 14,  walk: .9,  run: 5,   n: 12, r: .34, h: .68, time: 60, live: 'rooster', loot: { raw_chicken: 3, feather: 9, bone: 1 }, parts: 1 },
  gull:    { num: 13, name: 'Seagull', hp: 10,  walk: .6,  run: 7,   n: 34, r: .35, h: .5, fly: true, time: 45, loot: { raw_gull: 1, feather: 8, bone: 1 }, parts: 1 },
  sardine: { num: 14, name: 'Sardine', hp: 6,   walk: 1.2, run: 4.2, n: 150, school: 5, r: .32, h: .3, swim: true, time: 40, loot: { raw_sardine: 2 }, parts: 1 }, // school: how many swim together
  salmon:  { num: 15, name: 'Salmon',  hp: 12,  walk: 1.4, run: 4.6, n: 90, school: 3, r: .38, h: .4, swim: true, time: 50, loot: { raw_salmon: 2 }, parts: 1 },
  tuna:    { num: 16, name: 'Tuna',    hp: 18,  walk: 1.6, run: 5,   n: 45, school: 3, r: .5,  h: .5, swim: true, time: 70, loot: { raw_tuna: 2 }, parts: 1 },
};
export const ANIMAL_BY_NUM = Object.fromEntries(Object.entries(ANIMALS).map(([k, a]) => [a.num, k]));

// ---------------------------------------------------------------- bots
// Bots have no houses. Each is born with random gear and attacks any player it catches sight of.
// With the same weapon and armour a real player should win. Bots react late, swing slower,
// miss often and aim badly. tests.html plays hundreds of duels to keep this true.
export const BOT = {
  react: .45,          // seconds before the first blow
  swing: 1.4,          // attack interval compared with a player
  miss: .31,           // melee blows that go wide
  aim: .065,           // aiming error in radians (bow and guns)
  reload: 1.5,         // reload time compared with a player
  sight: 30,           // metres at which a bot spots a player in front of it (anywhere within 6 m), if nothing is in between
  pack: 2,             // at most this many bots go after the same player
  grace: 15,           // seconds after (re)spawning during which bots leave a player alone
  odds: [.24, .3, .24, .15, .07], // chance of each tier of BOT_TIERS at birth
  wear: .55,           // chance of each piece of its tier's armour
  pockets: [           // [item, least, most, chance, from tier]: what it carries and drops
    ['wood', 10, 45, .8], ['stone', 8, 30, .7], ['cooked_boar', 1, 3, .45], ['cooked_chicken', 1, 2, .35], ['rope', 1, 3, .4], ['leather', 2, 6, .35],
    ['feather', 3, 10, .3], ['scrap', 3, 14, .45], ['sulfur', 4, 12, .2, 1], ['arrow', 4, 12, .4, 2], ['iron_bar', 2, 8, .35, 2],
    ['gear', 1, 2, .15, 2], ['bullet', 2, 6, .3, 3], ['gunpowder', 3, 10, .25, 3], ['cartridge', 2, 5, .15, 4]],
};
export const BOT_TIERS = [
  { w: ['rock', 'spear'], eq: [] },
  { w: ['spear', 'knife', 'stone_hatchet'], eq: ['leather_shirt', 'leather_pants', 'leather_boots'] },
  { w: ['bow', 'spear', 'knife'], eq: ['wood_helmet', 'wood_chest', 'wood_legs', 'wood_boots'] },
  { w: ['iron_spear', 'pistol', 'bow'], eq: ['chain_helmet', 'chain_chest', 'chain_legs', 'chain_boots'] },
  { w: ['musket', 'iron_spear', 'pistol'], eq: ['iron_helmet', 'iron_chest', 'iron_legs', 'iron_boots'] },
];
export const BOT_NAMES = ['Koda', 'Mango', 'Rex_77', 'stonefist', 'Lumi', 'bigfoot', 'Nilo', 'Tarzan1', 'coconut', 'Vex', 'Oskar', 'palmtree',
  'Zuri', 'Grog', 'shellback', 'Tiko', 'RawFish', 'Moss', 'driftwood', 'Juno', 'Ragnar', 'sandy', 'Pike', 'Uma', 'Crabby', 'Bolt', 'Yaro', 'wildboar', 'Ember', 'Nox'];

// ---------------------------------------------------------------- faces. A look is [skin, hair, hair colour, beard]
export const HAIRS = ['Bald', 'Short', 'Buzz cut', 'Mohawk', 'Long', 'Ponytail', 'Afro', 'Spiky', 'Curly', 'Top knot'];
export const BEARDS = ['No beard', 'Stubble', 'Moustache', 'Goatee', 'Full beard', 'Long beard', 'Braided beard', 'Sideburns'];
export const SKINS = [0xdcab8b, 0xbf8c6b, 0x86593f, 0xeac5a9, 0xa06f51, 0x66432f];
export const HAIR_COLORS = [0x2e211a, 0x5b3a21, 0x9c6a34, 0x1b1a1c, 0xa5431f, 0xd9b35f, 0xb9bcbd, 0x3f6fb0];
const LOOK_MAX = [SKINS.length, HAIRS.length, HAIR_COLORS.length, BEARDS.length];
export const cleanLook = l => LOOK_MAX.map((n, i) => { const v = Array.isArray(l) ? l[i] : -1; return Number.isInteger(v) && v >= 0 && v < n ? v : [0, 1, 0, 0][i]; });
export const randomLook = (r = Math.random) => LOOK_MAX.map(n => Math.floor(r() * n));

// ---------------------------------------------------------------- inventory helpers (slot = {id,n,d,a} or null)
export const makeSlot = (id, n = 1) => { const s = { id, n: Math.max(1, Math.round(n)) }, d = it[id]; if (d.dur) s.d = d.dur; if (d.kind === 'gun') s.a = 0; return s; };
export const count = (inv, id) => { let n = 0; for (const s of inv) if (s && s.id === id) n += s.n; return n; };
export const hasAll = (inv, cost) => Object.entries(cost).every(([k, n]) => count(inv, k) >= n);
export function take(inv, id, n) {
  for (let i = inv.length - 1; i >= 0 && n > 0; i--) {
    const s = inv[i];
    if (!s || s.id !== id) continue;
    const k = Math.min(n, s.n); s.n -= k; n -= k;
    if (!s.n) inv[i] = null;
  }
  return n;
}
// Puts a slot into inv, filling stacks first. Returns how many did not fit.
export function give(inv, slot) {
  const max = it[slot.id].stack; let n = Math.round(slot.n); // whole things only
  if (max > 1) for (const s of inv) if (n && s && s.id === slot.id && s.n < max) { const k = Math.min(n, max - s.n); s.n += k; n -= k; }
  for (let i = 0; i < inv.length && n; i++) if (!inv[i]) { const k = Math.min(n, max); inv[i] = { ...slot, n: k }; n -= k; }
  return n;
}
// Anything that arrives from disk or another computer goes through here.
export function cleanSlot(s) {
  if (s && OLD_IDS[s.id]) s = { ...s, id: OLD_IDS[s.id] };
  if (!s || typeof s !== 'object' || !Object.hasOwn(it, s.id)) return null;
  const d = it[s.id], o = { id: s.id, n: Math.max(1, Math.min(d.stack, s.n | 0)) };
  if (d.dur) o.d = Math.max(1, Math.min(d.dur, s.d | 0 || d.dur));
  if (d.kind === 'gun') o.a = Math.max(0, Math.min(d.mag ?? 1, s.a | 0));
  if (d.rail && (s.sc === 2 || s.sc === 3)) o.sc = s.sc; // a scope on it
  return o;
}
export const cleanInv = (a, n) => Array.from({ length: n }, (_, i) => cleanSlot(Array.isArray(a) ? a[i] : null));
export const armorPts = eq => SLOTS.reduce((t, k) => t + (eq[k] ? it[eq[k].id].pts : 0), 0);
export const slowOf = eq => 1 - SLOTS.reduce((t, k) => t + (eq[k] ? it[eq[k].id].slow : 0), 0);
