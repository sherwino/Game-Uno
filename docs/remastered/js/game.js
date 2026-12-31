// The simulation. No DOM, no canvas, no audio: those subscribe through hooks,
// which is what lets the test suite play the whole game in Node.
import { WORLD, STORY, SURVIVAL, BOAT, DIFFICULTY, CALLOUTS, WEAPONS, ENEMIES } from './config.js';
import { Player } from './player.js';
import { Enemy, Dragon } from './enemies.js';

const GROUND = { y: WORLD.ground, oneWay: false };
const MAX_ALIVE = 18;
const MAX_PARTICLES = 420;

export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export class Game {
  constructor({ hero = 'bro', difficulty = 'bro', mode = 'story', level = STORY, only = null, arena = 0, seed = Date.now(), viewW = 1366, viewH = 768, onEvent = () => {}, sfx = () => {} } = {}) {
    this.rng = seeded(seed); this.mode = mode; this.level = level; this.only = only; this.diff = DIFFICULTY[difficulty]; this.hero = hero;
    this.emit = (type, data) => onEvent(type, data); this.sfx = sfx;
    this.viewW = viewW; this.viewH = viewH;
    this.time = 0; this.score = 0; this.kills = 0; this.maxCombo = 0; this.hurtTotal = 0; this.continues = 0; this.stepsPlayed = 0;
    this.scaleHp = 1; this.wave = 0;
    this.platforms = level.platforms.map((p) => ({ ...p, oneWay: true }));
    this.rafts = (level.rafts || []).map((p) => ({ ...p, oneWay: true }));
    this.player = new Player(this, hero, 200, 300);
    if (mode === 'survival') this.beginSurvival(); else this.startAt(arena);
  }

  // ---- stage flow -------------------------------------------------------
  startAt(i) {
    this.clearField();
    this.arenaIdx = i; this.arena = null; this.phase = 'travel'; this.over = false; this.won = false;
    const a = this.level.arenas[i], p = this.player;
    this.boat = { x: a.boat && i > 0 && this.level.arenas[i - 1].boat ? this.level.arenas[i - 1].boat : BOAT.dock, y: BOAT.deck, vx: 0, oneWay: true, state: 'docked', board: 0 };
    p.x = a.boat ? this.boat.x : Math.max(180, a.trigger - 260); p.y = a.boat ? BOAT.deck - 40 : 260; p.vx = p.vy = 0; p.reset();
    this.camMin = Math.max(0, p.x - this.viewW * 0.45);
    if (p.x < 500) this.camMin = 0;
    this.fries = (this.level.fries || []).filter(([x]) => x > p.x - 300).map(([x, y]) => this.item('fries', x, y, true));
    this.snapCamera();
    this.emit('stage', { name: a.name, index: i });
  }

  beginSurvival() {
    this.clearField(); this.arenaIdx = 0; this.phase = 'arena'; this.arena = SURVIVAL; this.over = false;
    this.boat = { x: BOAT.dock, y: BOAT.deck, vx: 0, oneWay: true, state: 'docked', board: 0 };
    this.player.x = 3640; this.player.y = 200; this.camMin = SURVIVAL.x1; this.wave = 0; this.waveIdx = -1; this.pause = 90;
    this.fries = []; this.snapCamera(); this.emit('stage', { name: SURVIVAL.name, index: 0 });
  }

  clearField() {
    this.enemies = []; this.bullets = []; this.foes = []; this.items = []; this.parts = []; this.texts = []; this.ghosts = []; this.spawnQueue = []; this.fries = [];
    this.combo = 0; this.comboT = 0; this.freeze = 0; this.hitstop = 0; this.slowmo = 0; this.shakeAmt = 0; this.flash = 0; this.redFlash = 0; this.lane = null;
    this.capsule = null; this.cam = { x: 0, y: 0 }; this.boss = null; this.spawnT = 0; this.waveIdx = 0; this.waveT = 0; this.clearT = 0; this.callIdx = 0;
  }

  // Continue after a game over: same arena, fresh lives, score forfeited.
  retry() {
    this.score = 0; this.continues++;
    const p = this.player; p.hp = p.maxHp; p.lives = this.diff.lives; p.meter = 50;
    if (this.mode === 'survival') { this.kills = 0; this.maxCombo = 0; p.weapon = null; p.reset(); this.beginSurvival(); } else this.startAt(this.arenaIdx);
  }

  get bounds() {
    if (this.arena) return { l: this.arena.x1, r: this.arena.x2 };
    const a = this.level.arenas[this.arenaIdx];
    return { l: this.cam.x, r: a.boat && !this.arena ? (this.boat.state === 'docked' ? this.boat.x + 210 : this.cam.x + this.viewW) : a.x2 };
  }
  clampX(x) { const b = this.bounds; return Math.max(b.l + 28, Math.min(b.r - 28, x)); }
  onScreen(e, pad = 0) { return e.x > this.cam.x - pad && e.x < this.cam.x + this.viewW + pad && e.y > -pad - 60 && e.y < WORLD.h + pad + 60; }

  floorAt(x, prev, now, dropping) {
    let best = null;
    const test = (f, x1, x2) => { if (x >= x1 - 12 && x <= x2 + 12 && prev <= f.y + 2 && now >= f.y && (!best || f.y < best.y)) best = f; };
    if (!dropping) {
      for (const p of this.platforms) test(p, p.x1, p.x2);
      if (this.boat) test(this.boat, this.boat.x - BOAT.w / 2, this.boat.x + BOAT.w / 2);
      for (const r of this.rafts) test(r, r.x1, r.x2);
    } else if (this.boat) {
      // The boat and rafts are the last thing above open water, so you cannot drop through them.
      test(this.boat, this.boat.x - BOAT.w / 2, this.boat.x + BOAT.w / 2);
      for (const r of this.rafts) test(r, r.x1, r.x2);
    }
    if (x <= WORLD.shore + 10 && now >= GROUND.y) { if (!best) best = GROUND; }
    return best;
  }

  startArena(a) {
    this.arena = a; this.phase = 'arena'; this.waveIdx = -1; this.pause = 40; this.clearT = 0;
    this.emit('arena', { name: a.name, boss: !!a.boss, boat: !!a.boat });
    this.shout(a.boss ? 'BOSS FIGHT' : 'COME AT ME BRO'); this.sfx('gong');
    if (a.boss) { this.boss = new Dragon(this, a.x2 - 346); this.enemies.push(this.boss); }
  }

  nextWave() {
    const a = this.arena;
    this.waveIdx++; this.waveT = 0;
    let groups;
    if (this.mode === 'survival') {
      this.wave++; this.scaleHp = 1 + this.wave * 0.035;
      groups = this.survivalWave(this.wave);
      this.shout('WAVE ' + this.wave); this.sfx('gong');
      if (this.wave > 1) { this.player.heal(14); this.score += this.wave * 100; }
      if (this.wave % 2 === 0) this.launchCapsule(['spread', 'blast', 'homing'][Math.floor(this.rng() * 3)]);
    } else {
      groups = a.waves[this.waveIdx];
      if (this.waveIdx === 1 && a.capsule) this.launchCapsule(a.capsule);
    }
    const q = [];
    for (const { type, n, how } of groups) for (let i = 0; i < n; i++) q.push({ type, how: how || (this.rng() < 0.18 ? 'drop' : 'side') });
    for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
    this.spawnQueue.push(...q);
    this.emit('wave', { wave: this.mode === 'survival' ? this.wave : this.waveIdx + 1, of: a.waves.length });
  }

  survivalWave(n) {
    if (this.only) return [{ type: this.only, n: ENEMIES[this.only].heavy ? Math.ceil(n / 2) : 2 + n }];
    const out = [], add = (type, k) => { if (k > 0) out.push({ type, n: Math.floor(k) }); };
    add('bee', 3 + n * 0.8); add('bro', 1 + n * 0.7);
    if (n > 1) add('gunner', n * 0.4 + 0.5);
    if (n > 2) add('boom', n * 0.5);
    if (n > 3) add('stinger', n * 0.45);
    if (n % 5 === 0) add('big', n / 5);
    return out;
  }

  updateFlow() {
    const p = this.player;
    if (this.phase === 'arena') {
      if (this.arena.boss) {
        if (this.boss.dead) { if (++this.clearT > 200) this.win(); return; }
        if (this.time % 900 === 899) this.launchCapsule(['spread', 'homing', 'blast'][Math.floor(this.rng() * 3)]);
        if (this.time % 700 === 350) this.item('fries', this.arena.x1 + 200 + this.rng() * 700, -30);
        return;
      }
      this.waveT++;
      if (this.pause > 0) { if (--this.pause === 0) this.nextWave(); return; }
      const alive = this.enemies.length, last = this.mode === 'story' && this.waveIdx >= this.arena.waves.length - 1;
      if (this.spawnQueue.length || alive > (last ? 0 : 1)) return;
      if (!last) { this.pause = this.mode === 'survival' ? 70 : 24; return; }
      if (++this.clearT > 30) this.arenaCleared();
      return;
    }
    const a = this.level.arenas[this.arenaIdx];
    if (!a.boat) { if (p.x > a.trigger) this.startArena(a); return; }
    // Boat legs: wait for the hero to board, sail, then drop into the next arena.
    const b = this.boat;
    if (b.state !== 'sailing') {
      b.board = p.floor === b ? b.board + 1 : 0;
      if (b.board > 25) { b.state = 'sailing'; this.sfx('motor'); this.emit('sail'); this.shout('FULL SEND'); }
    } else {
      b.vx += (Math.min(BOAT.speed, Math.max(0.6, (a.boat - b.x) * 0.02)) - b.vx) * 0.04;
      if (this.time % 80 === 0 && a.boat - b.x > 420) this.spawnQueue.push({ type: this.rng() < 0.3 ? 'boom' : 'bee', how: 'side' });
      if (this.time % 24 === 0) this.sfx('putt');
      if (b.x >= a.boat - 3) { b.x = a.boat; b.vx = 0; b.state = 'moored'; b.board = 0; this.startArena(a); }
    }
    b.x += b.vx;
  }

  arenaCleared() {
    this.score += 500 * this.diff.score;
    if (this.arenaIdx === this.level.arenas.length - 1) { this.win(); return; }
    this.camMin = this.cam.x; this.arena = null; this.phase = 'travel'; this.arenaIdx++;
    this.player.heal(20); this.foes = [];
    this.sfx('clear'); this.shout('CLEARED'); this.emit('cleared', { next: this.level.arenas[this.arenaIdx] });
  }

  win() {
    if (this.won) return;
    this.won = true; this.over = true;
    this.score += Math.max(0, Math.round((this.player.hp + this.player.lives * 100) * 10));
    this.emit('win', this.summary());
  }

  playerDown() {
    const p = this.player;
    if (this.over) return;
    if (p.lives <= 1) { p.lives = 0; this.over = true; this.emit('gameover', this.summary()); return; }
    p.lives--; p.hp = p.maxHp; p.meter = Math.max(p.meter, 50); p.vx = 0; p.vy = 0; p.floor = null;
    if (p.x > WORLD.shore) p.x = this.boat.x;
    p.y = 40; p.reset(); p.inv = 170;
    this.foes = [];
    for (const e of this.enemies) if (!e.d.boss && Math.abs(e.x - p.x) < 340) { e.stun = 40; e.vx = Math.sign(e.x - p.x || 1) * 11; e.vy = -8; e.floor = null; }
    this.flash = 8; this.sfx('power');
  }

  summary() {
    const mins = this.stepsPlayed / 3600, clean = this.hurtTotal / Math.max(1, mins + 1);
    let pts = (this.maxCombo >= 50 ? 3 : this.maxCombo >= 30 ? 2 : this.maxCombo >= 15 ? 1 : 0) + (clean < 25 ? 3 : clean < 55 ? 2 : clean < 100 ? 1 : 0) + (mins < 7 ? 2 : mins < 11 ? 1 : 0) - this.continues * 2;
    const rank = pts >= 7 ? 'S' : pts >= 5 ? 'A' : pts >= 3 ? 'B' : pts >= 1 ? 'C' : 'D';
    return { score: Math.round(this.score), kills: this.kills, combo: this.maxCombo, steps: this.stepsPlayed, wave: this.wave, rank, continues: this.continues };
  }

  // ---- spawning ---------------------------------------------------------
  spawnPoint(type, how) {
    const flying = ENEMIES[type].fly, side = this.rng() < 0.5 ? -1 : 1, p = this.player;
    const l = this.cam.x, r = this.cam.x + this.viewW;
    if (flying) return { x: side < 0 ? l - 60 : r + 60, y: 120 + this.rng() * 260 };
    if (how === 'drop' || p.x > WORLD.shore - 200) {
      const spots = [this.boat, ...this.platforms, ...this.rafts].map((f) => (f === this.boat ? { a: f.x - 180, b: f.x + 180 } : { a: f.x1, b: f.x2 })).filter((s) => (s.a + s.b) / 2 > this.bounds.l + 40 && (s.a + s.b) / 2 < this.bounds.r - 40 && s.b > l && s.a < r);
      if (spots.length) { const s = spots[Math.floor(this.rng() * spots.length)]; return { x: s.a + 20 + this.rng() * (s.b - s.a - 40), y: -20 }; }
    }
    return { x: side < 0 ? Math.max(l - 60, -70) : r + 60, y: WORLD.ground };
  }

  updateSpawns() {
    if (!this.spawnQueue.length || this.freeze > 0) return;
    if (--this.spawnT > 0 || this.enemies.length >= MAX_ALIVE) return;
    this.spawnT = 16;
    const s = this.spawnQueue.shift(), at = this.spawnPoint(s.type, s.how);
    const e = new Enemy(this, s.type, at.x, at.y);
    this.enemies.push(e);
    if (e.d.heavy) { this.emit('big', e); this.shout(e.d.name.toUpperCase()); this.sfx('growl'); }
  }

  launchCapsule(weapon) { this.capsule = { x: this.cam.x - 40, y: 250, t: 0, weapon }; this.sfx('capsule'); }

  item(kind, x, y, placed = false, extra) {
    const it = { kind, x, y, vx: placed ? 0 : (this.rng() - 0.5) * 4, vy: placed ? 0 : -7, t: 0, placed, life: placed ? Infinity : 720, ...extra };
    if (!placed) this.items.push(it);
    return it;
  }

  // ---- combat -----------------------------------------------------------
  count(group) { let n = 0; for (const e of this.enemies) if (e.attacking && (group === 'dive' ? e.d.ai === 'bee' : !e.d.fly)) n++; return n; }

  targets(box) {
    const out = this.enemies.filter((e) => !e.dead && e.x + e.w / 2 > box.l && e.x - e.w / 2 < box.r && e.y > box.t && e.y - e.h < box.b);
    const c = this.capsule;
    if (c && c.x > box.l - 24 && c.x < box.r + 24 && c.y > box.t - 20 && c.y < box.b + 20) this.popCapsule();
    return out;
  }

  hitEnemy(e, dmg, { kx = 0, ky = 0, stop = 0, big = false, src = '' } = {}) {
    if (e.dead) return;
    dmg *= 0.92 + this.rng() * 0.16;
    if (e.d.boss && e.st === 'tired') dmg *= 1.5;
    e.hp -= dmg; e.flash = 5;
    this.combo++; this.comboT = 140; this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.callout();
    this.player.charge(src === 'special' ? 0 : dmg * (src === 'shot' ? 0.16 : 0.3));
    this.score += Math.round(dmg) * this.mult * this.diff.score;
    const y = e.y - e.h * 0.55;
    this.spark(e.x - Math.sign(kx) * 10, y, big ? 14 : 6, big ? '#fff3b0' : '#ffd24a');
    this.texts.push({ x: e.x + (this.rng() - 0.5) * 30, y: e.y - e.h - 6, vy: -2.4, t: 0, s: String(Math.round(dmg)), big });
    if (stop) this.hitstop = Math.max(this.hitstop, stop);
    if (big) this.shake(5);
    this.sfx(src === 'shot' ? 'tick' : big ? 'hitBig' : 'hit');
    if (e.d.boss) { if (e.hp <= 0) this.killBoss(e); return; }
    if (e.hp <= 0) { this.kill(e, { kx, ky, src }); return; }
    const heavy = e.d.heavy;
    if (heavy && !big) return;
    if (heavy && e.st === 'strike') return;
    const k = heavy ? 0.35 : src === 'shot' ? 0.4 : 1;
    e.vx = kx * k; e.vy = ky * k; e.stun = Math.max(e.stun, heavy ? 12 : src === 'shot' ? 8 : 22);
    if (ky < -4) e.floor = null;
    if (e.d.ai === 'boom' && e.st === 'windup' && src !== 'shot') e.t = 0;
    e.st = 'move'; e.cd = Math.max(e.cd, 30);
  }

  kill(e, { kx = 0, ky = 0, src = '' } = {}) {
    if (e.dead) return;
    e.dead = true;
    if (src !== 'fuse') {
      this.kills++; this.score += e.d.score * this.mult * this.diff.score; this.player.charge(3);
      if (src === 'water') { this.shout('SPLASH OUT'); this.score += 100; }
    }
    if (e.d.ai === 'boom') this.explode(e.x, e.y - 20, 118, 62, src === 'fuse' ? 17 * e.power : 0);
    else if (e.d.fly) { this.boom(e.x, e.y - 22, 1.1); this.sfx('pop'); }
    else {
      this.parts.push({ kind: 'corpse', type: e.type, x: e.x, y: e.y, vx: kx * 1.1 + (this.rng() - 0.5) * 3, vy: Math.min(-9, ky), t: 0, life: 70, face: e.face, seed: e.seed });
      this.sfx('ko');
    }
    if (e.d.heavy) { this.shake(14); this.slowmo = 24; this.boom(e.x, e.y - 80, 2.4); this.item('fries', e.x, e.y - 60); this.emit('bigdown', e); }
    else if (this.rng() < (this.player.hp < this.player.maxHp * 0.4 ? 0.14 : 0.06)) this.item('fries', e.x, e.y - 40);
  }

  killBoss(b) {
    b.dead = true; b.st = 'dying'; b.t = 0; this.slowmo = 90; this.flash = 16; this.shake(22);
    this.score += 5000 * this.diff.score; this.kills++; this.foes = []; this.spawnQueue = [];
    this.player.inv = 9999;
    for (const e of [...this.enemies]) if (e !== b) this.kill(e);
    this.sfx('roar'); this.shout('DRAGON SLAIN'); this.emit('bossdown');
  }

  explode(x, y, r, dmg, playerDmg = 0) {
    this.boom(x, y, r / 46); this.shake(6); this.sfx('boom');
    for (const e of [...this.enemies]) if (!e.dead && Math.hypot(e.x - x, e.y - e.h / 2 - y) < r + e.w / 3) this.hitEnemy(e, dmg, { kx: Math.sign(e.x - x) * 9, ky: -9, big: true, src: 'blast' });
    const p = this.player;
    if (playerDmg && Math.hypot(p.x - x, p.cy - y) < r) p.hurt(playerDmg, x);
  }

  shockwave(x, y, r, dmg) {
    this.shake(10); this.sfx('stomp'); this.dust(x, y, 16);
    this.parts.push({ kind: 'ring', x, y, t: 0, life: 16, r, vx: 0, vy: 0 });
    for (const e of this.targets({ l: x - r, r: x + r, t: y - 90, b: y + 20 })) this.hitEnemy(e, dmg, { kx: Math.sign(e.x - x) * 7, ky: -13, big: true, src: 'melee' });
  }

  get mult() { return Math.min(5, 1 + Math.floor(this.combo / 10) * 0.5); }

  callout() {
    const next = CALLOUTS[this.callIdx];
    if (next && this.combo >= next[0]) { this.callIdx++; this.shout(next[1]); this.sfx('call'); }
  }

  aimTarget(x, y, face) {
    let best = null, score = 1e9;
    const look = (ex, ey) => {
      const dx = (ex - x) * face, dy = ey - y;
      if (dx < 10 || dx > this.viewW * 0.8 || Math.abs(dy) > dx * 0.85 + 20) return;
      const s = dx + Math.abs(dy) * 1.6; if (s < score) { score = s; best = Math.atan2(dy, ex - x); }
    };
    for (const e of this.enemies) if (!e.dead && this.onScreen(e, 10)) look(e.x - (e.d.boss ? 60 : 0), e.y - e.h / 2);
    if (this.capsule) look(this.capsule.x, this.capsule.y);
    return best;
  }

  hostile({ x, y, a, speed, kind, dmg, floor }) {
    const r = { fireball: 20, wave: 26, marker: 9, sting: 8 }[kind];
    this.foes.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, kind, dmg, r, t: 0, life: kind === 'wave' ? 85 : 220, floor });
  }

  // Punching a projectile sends it home.
  deflect(box, face) {
    for (const f of this.foes) if (f.kind !== 'wave' && f.x > box.l - 14 && f.x < box.r + 14 && f.y > box.t && f.y < box.b) {
      f.gone = true; this.score += 25;
      this.bullets.push({ x: f.x, y: f.y, vx: face * 17, vy: -1 + this.rng() * 2, kind: f.kind, dmg: 32, blast: f.kind === 'fireball' ? 70 : 0, homing: true, life: 90, mine: true, t: 0, r: f.r });
      this.sfx('deflect'); this.spark(f.x, f.y, 10, '#fff'); this.hitstop = 4; this.player.charge(6);
      this.texts.push({ x: f.x, y: f.y - 20, vy: -2, t: 0, s: 'RETURNED', big: true });
    }
  }

  popCapsule() {
    const c = this.capsule; if (!c) return;
    this.capsule = null; this.boom(c.x, c.y, 1); this.sfx('pop');
    this.item('weapon', c.x, c.y, false, { weapon: c.weapon });
  }

  dropCarrot() { this.bullets.push({ x: this.cam.x + this.rng() * this.viewW, y: -30, vx: (this.rng() - 0.5) * 3, vy: 13, kind: 'carrot', dmg: 26, blast: 85, life: 120, mine: true, t: 0, r: 14, rain: true, special: true }); }

  updateBullets() {
    for (const b of this.bullets) {
      b.t++; b.life--;
      if (b.homing && b.t > 4) {
        let best = null, d2 = 640 * 640;
        for (const e of this.enemies) if (!e.dead) { const d = (e.x - b.x) ** 2 + (e.y - e.h / 2 - b.y) ** 2; if (d < d2) { d2 = d; best = e; } }
        if (best) { const sp = Math.hypot(b.vx, b.vy), a = Math.atan2(best.y - best.h / 2 - b.y, best.x - b.x); b.vx += Math.cos(a) * 2.4; b.vy += Math.sin(a) * 2.4; const n = Math.hypot(b.vx, b.vy) || 1; b.vx *= sp / n; b.vy *= sp / n; }
      }
      b.x += b.vx; b.y += b.vy;
      const hit = this.targets({ l: b.x - b.r, r: b.x + b.r, t: b.y - b.r, b: b.y + b.r })[0];
      const floor = b.rain && b.y > 640 && b.t > 6;
      if (hit || floor) {
        b.life = 0;
        if (hit) this.hitEnemy(hit, b.dmg, { kx: Math.sign(b.vx) * 5, ky: -3, src: b.special ? 'special' : 'shot' });
        if (b.blast) this.explode(b.x, b.y, b.blast, b.special ? 26 : b.blast > 60 ? 13 : 5);
      }
      if (b.x < this.cam.x - 60 || b.x > this.cam.x + this.viewW + 60 || b.y > WORLD.h + 40 || b.y < -120) b.life = 0;
    }
    this.bullets = this.bullets.filter((b) => b.life > 0);
    if (this.freeze > 0) return;
    const p = this.player;
    for (const f of this.foes) {
      f.t++; f.life--; f.x += f.vx; f.y += f.vy;
      const pw = p.w / 2 + f.r - 6;
      if (Math.abs(f.x - p.x) < pw && f.y + f.r > p.y - p.h + 6 && f.y - f.r < p.y && p.hurt(f.dmg, f.x - f.vx * 4)) f.gone = true;
      if (f.kind === 'fireball') { if (f.t % 3 === 0) this.parts.push({ kind: 'ember', x: f.x, y: f.y, vx: 0, vy: -0.6, t: 0, life: 18, s: 9 }); if (f.y > WORLD.water + 10) { f.gone = true; this.splash(f.x, 0.5); } }
      if (f.kind === 'wave' && f.t % 3 === 0) this.dust(f.x, f.floor, 1);
    }
    this.foes = this.foes.filter((f) => !f.gone && f.life > 0 && f.x > this.cam.x - 200 && f.x < this.cam.x + this.viewW + 200);
  }

  updateItems() {
    const p = this.player;
    const near = (i) => p.state !== 'dead' && Math.abs(i.x - p.x) < 40 + p.w / 2 && i.y > p.y - p.h - 26 && i.y - 40 < p.y + 6;
    for (const i of [...this.items, ...this.fries]) {
      i.t++; i.life--;
      if (!i.placed) {
        i.vy = Math.min(i.vy + 0.4, 9); i.x = this.clampX(i.x + i.vx); i.vx *= 0.97;
        const prev = i.y; i.y += i.vy; const f = i.vy > 0 ? this.floorAt(i.x, prev, i.y, false) : null;
        if (f) { i.y = f.y; i.vy = 0; i.vx = f.vx || 0; } else if (i.y > WORLD.water + 10) { i.y = WORLD.water + 10; i.vy = 0; }
      }
      if (i.t > 12 && near(i)) {
        i.life = 0; i.got = true;
        if (i.kind === 'fries') { p.heal(22); p.charge(26); this.score += 100; this.sfx('eat'); this.texts.push({ x: i.x, y: i.y - 50, vy: -2, t: 0, s: '+22', heal: true }); this.spark(i.x, i.y - 20, 10, '#ffd24a'); } else p.giveWeapon(i.weapon);
        this.emit('hud');
      }
    }
    this.items = this.items.filter((i) => i.life > 0 && !i.got); this.fries = this.fries.filter((i) => !i.got);
    const c = this.capsule;
    if (c) { c.t++; c.x += 3.1; c.y = 250 + Math.sin(c.t * 0.06) * 80; if (c.x > this.cam.x + this.viewW + 80) this.capsule = null; }
  }

  // ---- effects (plain data; the renderer decides how they look) ----------
  shout(s) { this.emit('shout', s); }
  shake(n) { this.shakeAmt = Math.min(24, Math.max(this.shakeAmt, n)); }
  part(p) { if (this.parts.length < MAX_PARTICLES) this.parts.push(p); }
  spark(x, y, n, color) { for (let i = 0; i < n; i++) { const a = this.rng() * 6.28, s = 2 + this.rng() * 7; this.part({ kind: 'spark', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: 10 + this.rng() * 12, color }); } }
  dust(x, y, n) { for (let i = 0; i < n; i++) this.part({ kind: 'dust', x: x + (this.rng() - 0.5) * 30, y: y - 3, vx: (this.rng() - 0.5) * 4, vy: -this.rng() * 1.8, t: 0, life: 18 + this.rng() * 14, s: 5 + this.rng() * 8 }); }
  boom(x, y, s) { this.parts.push({ kind: 'boom', x, y, vx: 0, vy: 0, t: 0, life: 27, s }); }
  // Muzzle flash plus a spent marker cap tumbling out behind.
  muzzle(x, y, face) { this.part({ kind: 'muzzle', x, y, vx: 0, vy: 0, t: 0, life: 5, face }); this.part({ kind: 'cap', x: x - face * 26, y, vx: -face * (2 + this.rng() * 2.5), vy: -5 - this.rng() * 2.5, t: 0, life: 46 }); }
  slash(x, y) { this.parts.push({ kind: 'slash', x, y, vx: 0, vy: 0, t: 0, life: 14, a: this.rng() * 3.14 }); }
  splash(x, k = 1) { this.sfx('splash'); for (let i = 0; i < 16 * k; i++) this.part({ kind: 'drop', x: x + (this.rng() - 0.5) * 40, y: WORLD.water, vx: (this.rng() - 0.5) * 7, vy: -4 - this.rng() * 9 * k, t: 0, life: 40, s: 3 + this.rng() * 4 }); }
  ghost(p) { this.ghosts.push({ x: p.x, y: p.y, anim: p.anim, at: p.at, face: p.face, scale: p.scale, runPhase: p.runPhase, spin: 0, t: 0 }); }
  flameJet(x, y, face, long = false) { for (let i = 0; i < (long ? 7 : 4); i++) this.part({ kind: 'flame', x, y: y + (this.rng() - 0.5) * 16, vx: face * ((long ? 17 : 11) + this.rng() * (long ? 14 : 7)), vy: (this.rng() - 0.5) * (long ? 1.6 : 3.4), t: 0, life: (long ? 38 : 22) + this.rng() * 8, s: 12 + this.rng() * 12 }); }
  laneWarning(y, x) { this.lane = { y, x, t: 4 }; }

  updateFx() {
    for (const p of this.parts) {
      p.t++; p.x += p.vx; p.y += p.vy;
      if (p.kind === 'spark') { p.vx *= 0.9; p.vy = p.vy * 0.9 + 0.15; } else if (p.kind === 'drop' || p.kind === 'corpse' || p.kind === 'cap') { p.vy += 0.55; if (p.kind === 'cap' && p.y > WORLD.ground && p.vy > 0 && p.x < WORLD.shore) { p.y = WORLD.ground; p.vy *= -0.4; p.vx *= 0.6; } } else if (p.kind === 'dust') { p.vx *= 0.93; p.vy *= 0.95; } else if (p.kind === 'flame') { p.vx *= 0.96; p.vy -= 0.06; }
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
    for (const t of this.texts) { t.t++; t.y += t.vy; t.vy *= 0.93; }
    this.texts = this.texts.filter((t) => t.t < 42);
    for (const g of this.ghosts) g.t++;
    this.ghosts = this.ghosts.filter((g) => g.t < 14);
    this.shakeAmt *= 0.87; if (this.shakeAmt < 0.3) this.shakeAmt = 0;
    if (this.flash > 0) this.flash--; if (this.redFlash > 0) this.redFlash--;
    if (this.lane && --this.lane.t <= 0) this.lane = null;
  }

  // ---- camera -----------------------------------------------------------
  cameraTarget() {
    const p = this.player, max = WORLD.w - this.viewW, vw = this.viewW;
    let x, lo = 0, hi = max;
    if (this.arena) {
      const w = this.arena.x2 - this.arena.x1;
      if (w <= vw) { x = this.arena.x1 - (vw - w) / 2; } else { x = p.x - vw / 2 + p.face * 60; lo = this.arena.x1; hi = this.arena.x2 - vw; }
    } else if (this.boat.state === 'sailing') x = this.boat.x - vw / 2 + 60;
    else { x = p.x - vw * 0.42; lo = this.camMin; hi = Math.max(lo, this.level.arenas[this.arenaIdx].boat ? this.boat.x + 260 - vw : max); }
    const y = this.viewH >= WORLD.h ? (WORLD.h - this.viewH) / 2 : Math.max(0, Math.min(WORLD.h - this.viewH, p.y - this.viewH * 0.66));
    return { x: Math.max(0, Math.min(max, Math.max(lo, Math.min(hi, x)))), y };
  }
  snapCamera() { const t = this.cameraTarget(); this.cam.x = t.x; this.cam.y = t.y; }
  moveCamera() {
    const t = this.cameraTarget(), dx = t.x - this.cam.x;
    this.cam.x += Math.max(-16, Math.min(16, dx * 0.09)); this.cam.y += (t.y - this.cam.y) * 0.1;
    if (!this.arena && this.boat.state !== 'sailing') this.camMin = Math.max(this.camMin, this.cam.x - 200);
  }
  resize(vw, vh) { this.viewW = vw; this.viewH = vh; this.camMin = Math.min(this.camMin, this.player.x - 60); this.snapCamera(); }

  // ---- main step --------------------------------------------------------
  step(inp) {
    this.updateFx();
    if (this.hitstop > 0) { this.hitstop--; return; }
    if (this.slowmo > 0 && this.slowmo-- % 3) return;
    this.time++;
    if (!this.over) this.stepsPlayed++;
    if (this.freeze > 0) this.freeze--;
    if (this.comboT > 0 && --this.comboT === 0) { this.combo = 0; }
    if (this.combo === 0) this.callIdx = 0;
    if (!this.over) this.updateFlow();
    this.updateSpawns();
    this.player.step(inp);
    if (this.freeze === 0) for (const e of [...this.enemies]) if (!e.dead) e.step(); else if (e.d.boss) this.bossDying(e);
    this.updateBullets(); this.updateItems();
    this.enemies = this.enemies.filter((e) => !e.dead || (e.d.boss && e.t < 190));
    this.moveCamera();
  }

  bossDying(b) {
    b.t++; b.y += 0.7; b.x += Math.sin(b.t) * 3; b.jaw = 1;
    if (b.t % 9 === 0 && b.t < 170) { this.boom(b.x + (this.rng() - 0.5) * 300, b.y - 60 + (this.rng() - 0.5) * 200, 1.4 + this.rng() * 1.6); this.sfx('boom'); this.shake(9); }
    if (b.t === 172) { this.flash = 14; this.boom(b.x, b.y - 90, 6); this.shake(24); this.sfx('boom'); }
  }
}

export { WEAPONS };
