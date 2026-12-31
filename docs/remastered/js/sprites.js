// Loads the art and turns it into animated actors. The Bro uses his original sheet;
// the other heroes use sheets baked by tools/build_sprites.py from their single 2017 pose.
import { CELL, FRAMES, REX_FRAMES } from './frames.js';

const DIR = new URL('../img/', import.meta.url).href;
const FILES = ['bro.png', 'rex.png', 'shade.png', 'bun.png', 'dev.png', 'bee.png', 'xplo.png', 'boat.png', 'dragon.png', 'jaw.png', 'marker.png', 'bg0.jpg', 'bg1.jpg', 'bg2.jpg', 'bg3.jpg', 'bg4.jpg', 'bg5.jpg'];

export const img = {};
export const sheets = {};

export async function loadArt(onProgress = () => {}) {
  let done = 0;
  await Promise.all(FILES.map((f) => new Promise((ok, fail) => {
    const i = new Image();
    i.onload = () => { img[f.split('.')[0]] = i; onProgress(++done / FILES.length); ok(); };
    i.onerror = () => fail(new Error('Could not load ' + f));
    i.src = DIR + f;
  })));
  build();
}

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const cut = (src, x, y, w, h) => { const c = canvas(w, h); c.getContext('2d').drawImage(src, x, y, w, h, 0, 0, w, h); return c; };
const frame = (c, ax, ay) => ({ c, ax, ay });

function recolor(src, fn) {
  const c = canvas(src.width, src.height), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(src, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) if (p[i + 3]) { const o = fn(p[i], p[i + 1], p[i + 2]); if (o) { p[i] = o[0]; p[i + 1] = o[1]; p[i + 2] = o[2]; } }
  x.putImageData(d, 0, 0); return c;
}

// Swap the denim (and hair) for a rival's colours.
function pants(mid, dark, light, hair) {
  const map = { '91,110,225': mid, '63,63,116': dark, '203,219,252': light, '102,57,49': hair, '69,40,60': hair && hair.map((v) => v * 0.6) };
  return (r, g, b) => map[`${r},${g},${b}`];
}

// Only the trousers and boots: drops any forearm that hangs below the belt.
function denim(src) {
  const c = canvas(src.width, src.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) if (p[i] > p[i + 2] + 15 || (p[i] === 69 && p[i + 1] === 40)) p[i + 3] = 0;
  x.putImageData(d, 0, 0); return c;
}

function broSheet(src, scale, clean) {
  const f = (r, c) => frame(cut(src, c * 46, r * 50, 46, 50), 23, r === 1 ? 49 : 48);
  // Split at the belt so the top half can act on its own, Metal Slug style.
  const split = (top, legs, dx, dy, belt = 26) => {
    const c = canvas(50, 54), x = c.getContext('2d');
    x.drawImage((clean ? denim(legs.c) : legs.c), 0, belt, 46, 50 - belt, 2, belt + 2, 46, 50 - belt); x.drawImage(top.c, 0, 0, 46, belt + 1, 2 + dx, 2 + dy, 46, belt + 1);
    return frame(c, 25, legs.ay + 2);
  };
  const run = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => f(3, i)), stand = f(0, 0), breathe = split(stand, stand, 0, 1);
  return { scale, frames: {
    idle: [stand, stand, breathe, breathe], ready: [f(0, 5), split(f(0, 5), f(0, 5), 0, 1)], crouch: [f(0, 1)], run,
    jump: [f(0, 6)], fall: [f(0, 7)], land: [f(1, 1)], wind: [f(0, 2)], punch: [f(0, 2), f(0, 3), f(0, 3), f(0, 4)], punch2: [f(0, 5), f(0, 4), f(0, 3), f(0, 5)], kick: [f(1, 2), f(1, 3), f(1, 3), f(1, 4)],
    heavy: [f(2, 2), f(1, 3), f(1, 3), f(1, 5)], air: [f(1, 2), f(1, 3), f(1, 4)], low: [f(2, 2), f(2, 3), f(2, 4)], pound: [f(2, 3)],
    shoot: [f(0, 3), f(0, 4)], runshoot: run.map((r) => split(f(0, 3), r, 2, 2)), airshoot: [f(1, 3)], lowshoot: [f(2, 3)], hurt: [f(1, 0)], slide: [f(2, 1)], ko: [f(2, 0)], lie: [f(2, 1)], win: [f(0, 5), f(0, 2)],
  } };
}

function bakedSheet(src, scale, index) {
  const frames = {};
  for (const [name, list] of Object.entries(index)) frames[name] = list.map((i) => frame(cut(src, (i % CELL.cols) * CELL.w, Math.floor(i / CELL.cols) * CELL.h, CELL.w, CELL.h), CELL.ax, CELL.ay));
  frames.ready = frames.idle;
  return { scale, baked: true, frames };
}

function build() {
  sheets.bro = broSheet(img.bro, 2.15, true);
  sheets.foe_bro = broSheet(recolor(img.bro, pants([214, 60, 60], [120, 28, 46], [255, 190, 170], [40, 36, 40])), 2.1);
  sheets.foe_gunner = broSheet(recolor(img.bro, pants([70, 160, 84], [30, 84, 62], [200, 240, 170], [206, 160, 70])), 2.1);
  sheets.foe_big = broSheet(recolor(img.bro, pants([150, 80, 200], [78, 40, 120], [226, 190, 255], [230, 230, 235])), 3.7);

  sheets.rex = bakedSheet(img.rex, 1.8, REX_FRAMES);
  sheets.shade = bakedSheet(img.shade, 1.75, FRAMES);
  sheets.bun = bakedSheet(img.bun, 1.55, FRAMES);
  sheets.dev = bakedSheet(img.dev, 1.75, FRAMES);

  const bee = (fn) => { const s = fn ? recolor(img.bee, fn) : img.bee; return [0, 1, 2, 3, 4, 5].map((i) => frame(cut(s, i * 46, 0, 46, 36), 23, 18)); };
  const orange = (r, g, b) => r > 150 && r - b > 60;
  sheets.bee = bee();
  sheets.stinger = bee((r, g, b) => orange(r, g, b) && [r * 0.98, g * 0.42, b * 0.6 + 20]);
  sheets.boom = bee((r, g, b) => orange(r, g, b) && [g * 0.55, r * 0.72, b * 0.7 + 60]);
}

// Recolours a whole sheet for custom heroes and NPCs, leaving ink and skin-pale pixels readable.
export function tintedSheet(id, { hue = 0, sat = 1, light = 1 } = {}) {
  const base = sheets[id]; if (!hue && sat === 1 && light === 1) return base;
  const h = hue * Math.PI / 180, cs = Math.cos(h), sn = Math.sin(h), clamp = (v) => Math.max(0, Math.min(255, v));
  const fn = (r, g, b) => {
    if (r + g + b < 90) return null;
    const y = 0.299 * r + 0.587 * g + 0.114 * b, i = (0.596 * r - 0.274 * g - 0.322 * b) * sat, q = (0.211 * r - 0.523 * g + 0.312 * b) * sat, I = i * cs - q * sn, Q = i * sn + q * cs;
    return [y + 0.956 * I + 0.621 * Q, y - 0.272 * I - 0.647 * Q, y - 1.106 * I + 1.703 * Q].map((v) => clamp(v * light));
  };
  const done = new Map(), swap = (f) => { if (!done.has(f)) done.set(f, { ...f, c: recolor(f.c, fn) }); return done.get(f); };
  return Array.isArray(base) ? base.map(swap) : { ...base, frames: Object.fromEntries(Object.entries(base.frames).map(([k, l]) => [k, l.map(swap)])) };
}

// Gives every custom hero and NPC a sheet of its own.
export function dressCustom(heroes, enemies) {
  for (const [id, d] of Object.entries(heroes)) if (d.custom && !sheets[id]) { const s = tintedSheet(d.base, d.tint); sheets[id] = { ...s, scale: s.scale * d.size }; }
  for (const [id, d] of Object.entries(enemies)) if (d.custom && !d.dressed) { sheets['npc_' + id] = tintedSheet(d.look, d.tint); if (d.heavy && d.look !== 'foe_big') d.size *= 1.55; if (!d.heavy && d.look === 'foe_big') d.size *= 0.57; d.look = 'npc_' + id; d.dressed = true; }
}

const whites = new WeakMap();
export function white(c) {
  let o = whites.get(c);
  if (!o) { o = canvas(c.width, c.height); const x = o.getContext('2d'); x.drawImage(c, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); whites.set(c, o); }
  return o;
}

// Animations that cycle, and how many steps each frame holds. Everything else plays once.
const LOOPS = { idle: 14, ready: 16, win: 14, crouch: 24, ko: 9, pound: 5, slide: 5 };
const ONCE = { punch: 3.4, punch2: 3.4, kick: 4.5, heavy: 5.5, air: 4, low: 3.8, shoot: 5, hurt: 8, jump: 7, fall: 8 };

export function pickFrame(id, anim, at, run, vy) {
  const F = sheets[id].frames, key = anim === 'jump' && vy > 2 ? 'fall' : anim, list = F[key] || F.idle, n = list.length;
  if (key === 'run' || key === 'runshoot') return list[Math.floor(Math.abs(run)) % n];
  if (LOOPS[key]) return list[Math.floor(at / LOOPS[key]) % n];
  return list[Math.min(n - 1, Math.floor(at / (ONCE[key] || 4)))];
}

// Draws an actor with feet at (0,0) of the current transform.
export function drawActor(ctx, id, { anim = 'idle', at = 0, face = 1, scale = 1, run = 0, flash = false, alpha = 1, vy = 0, spin = 0 }) {
  const sh = sheets[id], f = pickFrame(id, anim, at, run, vy), s = sh.scale * scale;
  let rot = spin;
  if (!sh.baked) { // the Bro's sheet has no uppercut or slam, so tilt what it does have
    if (anim === 'pound') rot = 0.5; if (anim === 'heavy') rot = -0.3 * Math.min(1, at / 8); if (anim === 'ko') rot = -at * 0.05;
  }
  ctx.save();
  ctx.globalAlpha *= alpha; ctx.imageSmoothingEnabled = false;
  ctx.scale(face, 1);
  if (anim === 'heavy' && !sh.baked) ctx.translate(0, -Math.min(8, at) * 1.2);
  if (rot) { const pivot = 50 * scale; ctx.translate(0, -pivot); ctx.rotate(rot); ctx.translate(0, pivot); }
  ctx.scale(s, s);
  ctx.drawImage(flash ? white(f.c) : f.c, -f.ax, -f.ay);
  ctx.restore();
}
