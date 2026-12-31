// Custom heroes, NPCs and levels. They come from two places and take the same path:
//   docs/content/content.json   committed to the repo, everyone gets it
//   localStorage                made in the Workshop on this device
// Everything is checked and clamped here, so a bad pack can't break the game.
import { HEROES, ENEMIES, WORLD, BOAT, WEAPONS, STORY } from './config.js';
import { DIAL } from './songs.js';

export const PACK_KEY = 'last-action-hero.pack.v1';
export const HERO_BASES = ['bro', 'rex', 'shade', 'bun', 'dev'];
export const SHOTS = ['marker', 'ember', 'shuriken', 'carrot', 'semicolon'];
export const SPECIALS = { supersize: ['Supersize', 'Go giant and trample everyone.'], flame: ['Hot Breath', 'Three seconds of fire in front of you.'], strike: ['Shadow Strike', 'Time stops. Eight cuts, eight targets.'], storm: ['Carrot Storm', 'Exploding carrots rain down.'], debug: ['debugger;', 'Everyone else freezes and takes damage.'] };
export const AIS = { bee: 'Circles, then dives', stinger: 'Hovers and shoots', boom: 'Flies in and explodes', bro: 'Runs up and punches', gunner: 'Keeps away and throws', big: 'Heavy: slams and charges' };
export const FLY_LOOKS = ['bee', 'stinger', 'boom'];
export const WALK_LOOKS = ['foe_bro', 'foe_gunner', 'foe_big', 'rex', 'shade', 'bun', 'dev'];
const BUILTIN_HEROES = { ...HEROES }, BUILTIN_ENEMIES = { ...ENEMIES };
export const LEVELS = {};
const JUMP_REACH = 332; // height of the default double jump

// [min, max, default]. The Workshop builds its sliders from these.
export const HERO_RANGES = { hp: [50, 200, 100], speed: [4, 10, 6.4], jump: [15, 22, 18.5], jumps: [1, 3, 2], melee: [0.5, 2, 1], defense: [0.6, 1.5, 1], size: [0.7, 1.4, 1] };
export const SHOT_RANGES = { dmg: [3, 24, 9], speed: [8, 22, 16], cd: [5, 40, 11], blast: [0, 110, 0] };
export const NPC_RANGES = { hp: [5, 600, 34], speed: [0.4, 7, 1], power: [0.3, 3, 1], pace: [0.4, 3, 1], size: [0.6, 1.8, 1], score: [10, 2000, 100] };
export const TINT_RANGES = { hue: [-180, 180, 0], sat: [0, 2, 1], light: [0.6, 1.5, 1] };

const num = (v, [lo, hi, d]) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const nums = (o, ranges) => Object.fromEntries(Object.entries(ranges).map(([k, r]) => [k, num(o && o[k], r)]));
const text = (v, d, n = 40) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : d);
const one = (v, list, d) => (list.includes(v) ? v : d);
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);
const obj = (v) => (v && typeof v === 'object' ? v : {});
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'item';

export function cleanHero(raw) {
  const h = obj(raw);
  const base = one(h.base, HERO_BASES, 'bro'), b = BUILTIN_HEROES[base], n = nums(h, HERO_RANGES), shot = nums(h.shot, SHOT_RANGES);
  const special = one(h.special, Object.keys(SPECIALS), b.special);
  n.jumps = Math.round(n.jumps); shot.cd = Math.round(shot.cd);
  return { base, song: one(h.song, DIAL, b.song), tint: nums(h.tint, TINT_RANGES), name: text(h.name, 'New hero', 18), tag: text(h.tag, 'Made in the Workshop.', 70), ...n, h: Math.round(b.h * n.size), w: Math.round(b.w * n.size),
    shot: { kind: one(h.shot && h.shot.kind, SHOTS, b.shot.kind), ...shot, twin: !!(h.shot && h.shot.twin) }, special, specialName: SPECIALS[special][0], specialText: SPECIALS[special][1],
    stats: [n.hp / 40 + (1 - n.defense), (n.speed - 3.5) * 0.95, n.melee * 2.4 + shot.dmg / 20].map((v) => Math.max(1, Math.min(5, Math.round(v)))), custom: true };
}

export function cleanNpc(raw) {
  const e = obj(raw);
  const ai = one(e.ai, Object.keys(AIS), 'bro'), b = BUILTIN_ENEMIES[ai], n = nums(e, NPC_RANGES);
  if (b.fly) n.speed = Math.min(2, n.speed);
  return { ...n, name: text(e.name, 'New NPC', 18), ai, look: one(e.look, b.fly ? FLY_LOOKS : WALK_LOOKS, b.look), tint: nums(e.tint, TINT_RANGES), fly: b.fly, heavy: b.heavy, w: Math.round(b.w * n.size), h: Math.round(b.h * n.size), custom: true };
}

export function cleanLevel(raw) {
  const l = obj(raw);
  const X = (v, d = 0) => Math.round(num(v, [0, WORLD.w, d])), Y = (v) => Math.round(num(v, [120, 720, 560]));
  const platforms = list(l.platforms).slice(0, 80).map((p) => ({ x1: Math.min(X(p.x1), X(p.x2)), x2: Math.max(X(p.x1), X(p.x2)), y: Y(p.y) })).filter((p) => p.x2 - p.x1 >= 40);
  const rafts = list(l.rafts).slice(0, 20).map((p) => ({ x1: X(p.x1), x2: X(p.x2), y: 694 })).filter((p) => p.x2 - p.x1 >= 40);
  const fries = list(l.fries).slice(0, 60).map((f) => [X(f && f[0]), Y(f && f[1])]);
  const arenas = list(l.arenas).slice(0, 20).map((a, i) => {
    const x1 = X(a.x1), x2 = Math.min(WORLD.w, Math.max(x1 + 900, X(a.x2, x1 + 1400))), wet = x2 > WORLD.shore + 60;
    const out = { name: text(a.name, `Area ${i + 1}`, 26), x1: Math.min(x1, WORLD.w - 900), x2, trigger: Math.round(num(a.trigger, [x1 + 150, x2 - 150, x1 + 400])), capsule: one(a.capsule, Object.keys(WEAPONS), undefined), boss: !!a.boss && x2 >= WORLD.w - 200,
      waves: list(a.waves).slice(0, 12).map((g) => list(g).slice(0, 8).filter((s) => has(ENEMIES, s.type)).map((s) => ({ type: s.type, n: Math.round(num(s.n, [1, 24, 3])), how: s.how === 'drop' ? 'drop' : undefined }))).filter((g) => g.length) };
    if (wet) out.boat = Math.round(num(a.boat, [Math.max(x1 + 230, 6900), x2 - 230, (x1 + x2) / 2]));
    return out;
  }).filter((a) => a.boss || a.waves.length).sort((a, b) => a.x1 - b.x1);
  return { name: text(l.name, 'New level', 26), platforms, rafts, fries, arenas, custom: true };
}

// Human-readable problems, for the Workshop and the test suite.
export function levelProblems(l) {
  const out = [];
  if (!l.arenas.length) out.push('Add at least one area with a wave.');
  l.arenas.forEach((a, i) => { const p = l.arenas[i - 1]; if (p && a.trigger <= p.trigger) out.push(`${a.name} starts before ${p.name} does.`); if (p && !a.boat && a.x1 > p.x2 + 400) out.push(`There is a long empty walk before ${a.name}.`); if (a.boss && i < l.arenas.length - 1) out.push('The boss area has to come last.'); if (p && p.boat && !a.boat) out.push(`${a.name} is back on land after a boat ride.`); if (!a.boat && a.x2 > WORLD.shore + 60) out.push(`${a.name} runs into the swamp without a boat.`); });
  for (const p of l.platforms) if (p.y < (p.x1 > WORLD.shore ? BOAT.deck : WORLD.ground) - JUMP_REACH && !l.platforms.some((q) => q !== p && q.y > p.y && q.y - p.y < 300 && q.x1 < p.x2 + 160 && q.x2 > p.x1 - 160)) out.push(`The platform at ${p.x1}, ${p.y} is too high to reach.`);
  return out;
}

export function register(pack, prefix = '') {
  const p = obj(pack), key = (id) => `${prefix}${slug(id)}`;
  for (const [id, h] of Object.entries(obj(p.heroes))) HEROES[key(id)] = cleanHero(h);
  for (const [id, e] of Object.entries(obj(p.npcs))) ENEMIES[key(id)] = cleanNpc(e);
  for (const [id, raw] of Object.entries(obj(p.levels))) {
    const l = obj(raw);
    const local = (s) => (has(ENEMIES, key(s.type)) && !has(BUILTIN_ENEMIES, s.type) ? { ...s, type: key(s.type) } : s);
    LEVELS[key(id)] = { id: key(id), ...cleanLevel({ ...l, arenas: list(l.arenas).map((a) => ({ ...a, waves: list(a.waves).map((w) => list(w).map(local)) })) }) };
  }
}

export const emptyPack = () => ({ version: 1, heroes: {}, npcs: {}, levels: {} });
export function readPack() { try { return { ...emptyPack(), ...JSON.parse(localStorage.getItem(PACK_KEY)) }; } catch { return emptyPack(); } }
export function writePack(p) { try { localStorage.setItem(PACK_KEY, JSON.stringify(p)); return true; } catch { return false; } }

export async function loadContent() {
  try { const r = await fetch(new URL('../../content/content.json', import.meta.url)); if (r.ok) register(await r.json(), 'x-'); } catch { /* no shared pack: built-in content only */ }
  register(readPack(), 'my-');
}
export { STORY };
