import { ENEMIES, WORLD } from './config.js';

export class Enemy {
  constructor(g, type, x, y) {
    const d = ENEMIES[type];
    Object.assign(this, { g, type, d, x, y, w: d.w, h: d.h, vx: 0, vy: 0, face: -1, t: 0, st: 'move', stun: 0, flash: 0, giantCd: 0, struck: 0, dead: false, floor: null, dropT: 0, lost: 0, phase: g.rng() * 6.28, seed: g.rng() });
    this.hp = this.maxHp = d.hp * g.diff.hp * (d.heavy ? 1 : g.scaleHp);
    this.power = d.power || 1; this.pace = d.pace || 1;
    this.cd = (40 + g.rng() * 80) / this.pace;
    if (d.fly) { this.orbit = 170 + g.rng() * 190; this.rise = 130 + g.rng() * 190; }
    this.anim = 'run'; this.at = 0;
  }

  go(st) { this.st = st; this.t = 0; }
  setAnim(a) { if (a !== this.anim) { this.anim = a; this.at = 0; } }
  // Bees dive freely; ground attackers share a small pool of tokens so a crowd stays readable.
  get attacking() { return this.st === 'windup' || this.st === 'dive' || this.st === 'strike'; }

  step() {
    this.t++; this.at++;
    if (this.flash > 0) this.flash--;
    if (this.giantCd > 0) this.giantCd--;
    if (this.dropT > 0) this.dropT--;
    if (this.cd > 0) this.cd--;
    this.keepInPlay();
    if (this.stun > 0) { this.stun--; this.ballistic(); if (!this.d.fly) this.setAnim('hurt'); if (this.stun === 0) this.go('move'); return; }
    const p = this.g.player;
    this[this.d.ai](p, p.x - this.x, p.cy - (this.y - this.h / 2));
  }

  keepInPlay() {
    const g = this.g;
    const b = g.bounds, inside = this.d.fly || (this.x > b.l + 10 && this.x < b.r - 10);
    this.lost = inside && g.onScreen(this, 90) ? 0 : this.lost + 1;
    if (this.lost > 260) { this.lost = 0; const s = g.spawnPoint(this.type, 'side'); this.x = s.x; this.y = s.y; this.vx = this.vy = 0; this.floor = null; this.go('move'); }
  }

  ballistic() {
    this.vx *= 0.97;
    this.vy = Math.min(this.vy + (this.d.fly ? 0.5 : 0.8), 18);
    this.walk(true);
  }

  // Shared ground movement. Flying enemies only touch floors while stunned.
  walk() {
    this.x += this.vx + (this.floor && this.floor.vx ? this.floor.vx : 0);
    const prev = this.y; this.y += this.vy;
    const f = this.vy >= 0 ? this.g.floorAt(this.x, prev, this.y, this.dropT > 0) : null;
    if (f) { this.y = f.y; this.vy = this.stun > 0 && this.vy > 7 ? -this.vy * 0.35 : 0; this.floor = f; if (this.stun > 0) this.vx *= 0.8; } else this.floor = null;
    if (!f && this.x > WORLD.shore && this.y > WORLD.water + 40 && !this.d.fly) {
      this.g.splash(this.x);
      if (this.d.heavy) { this.vy = -20; return; }
      this.g.kill(this, { src: 'water' });
    }
  }

  separate(gap) {
    for (const o of this.g.enemies) if (o !== this && !o.dead && o.d.fly === this.d.fly) {
      const dx = this.x - o.x, dy = this.y - o.y;
      if (Math.abs(dx) < gap && Math.abs(dy) < gap) { this.x += (dx || this.seed - 0.5 || 0.1) > 0 ? 0.7 : -0.7; if (this.d.fly) this.y += dy > 0 ? 0.5 : -0.5; }
    }
  }

  hover(tx, ty, k = 0.0045, max = 5.5) {
    max *= this.d.speed || 1;
    this.vx = Math.max(-max, Math.min(max, (this.vx + (tx - this.x) * k) * 0.95));
    this.vy = Math.max(-max, Math.min(max, (this.vy + (ty - this.y) * k) * 0.95));
    this.x += this.vx; this.y += this.vy;
    this.separate(54);
  }

  bee(p, dx) {
    const g = this.g;
    if (this.st === 'move') {
      this.phase += 0.018;
      this.face = Math.sign(dx) || 1;
      this.hover(p.x + Math.cos(this.phase) * this.orbit, p.y - this.rise + Math.sin(this.phase * 2) * 40);
      if (this.cd <= 0 && Math.abs(dx) < 420 && g.count('dive') < 2 + g.diff.attackers) this.go('windup');
    } else if (this.st === 'windup') {
      this.face = Math.sign(dx) || 1; this.x -= this.face * 1.4; this.y -= 0.9;
      if (this.t === 1) g.sfx('buzz');
      if (this.t > 30) { const a = Math.atan2(p.cy - (this.y - 22), dx); const v = 11.5 * (this.d.speed || 1); this.vx = Math.cos(a) * v; this.vy = Math.sin(a) * v; this.go('dive'); }
    } else {
      this.x += this.vx; this.y += this.vy;
      if (this.y > WORLD.ground - 4) { this.y = WORLD.ground - 4; this.vy = -5; }
      if (this.touch(p)) p.hurt(8 * this.power, this.x);
      if (this.t > 44) { this.cd = (90 + g.rng() * 110) / this.pace; this.vy = -5; this.go('move'); }
    }
  }

  stinger(p, dx) {
    const g = this.g;
    this.face = Math.sign(dx) || 1;
    if (this.st === 'move') {
      const side = this.seed > 0.5 ? 1 : -1;
      this.hover(g.clampX(p.x + side * (300 + this.seed * 120)), p.y - 170 - this.seed * 130 + Math.sin(this.phase += 0.04) * 24);
      if (this.cd <= 0 && g.onScreen(this, -20)) this.go('windup');
    } else {
      this.vx *= 0.9; this.x += this.vx; this.y += Math.sin(this.t * 0.9) * 1.2;
      if (this.t > 34) {
        const a = Math.atan2(p.cy - (this.y - 22), dx);
        g.hostile({ x: this.x, y: this.y - 16, a, speed: 6.6, kind: 'sting', dmg: 8 * this.power });
        this.cd = (110 + g.rng() * 90) / this.pace; this.go('move');
      }
    }
  }

  boom(p, dx, dy) {
    const g = this.g;
    this.face = Math.sign(dx) || 1;
    if (this.st === 'move') {
      this.hover(p.x, p.cy + 22 + Math.sin(this.phase += 0.05) * 60, 0.003, 3.8 + this.seed);
      if (Math.hypot(dx, dy) < 105) { this.go('windup'); g.sfx('fuse'); }
    } else {
      this.x += this.face * 1.1; this.y += Math.sign(dy) * 0.7;
      if (this.t > 46) g.kill(this, { src: 'fuse' });
    }
  }

  navigate(p, dx) {
    if (!this.floor) return;
    const above = this.y - p.y, g = this.g;
    if (above > 70 && p.grounded && Math.abs(dx) < 280 && g.rng() < 0.035) { this.vy = -19.5; this.floor = null; g.dust(this.x, this.y, 3); }
    else if (above < -60 && this.floor.oneWay && g.rng() < 0.05 && !(this.x > WORLD.shore && !g.floorAt(this.x, this.y + 4, 760, false))) { this.dropT = 14; this.floor = null; this.y += 2; }
  }

  // Never stroll off a deck into the swamp.
  edge() { if (this.floor && this.x > WORLD.shore - 60) { const nx = this.x + Math.sign(this.vx) * 26; if (nx > WORLD.shore && !this.g.floorAt(nx, this.y - 4, 762, false)) this.vx = 0; } }

  fall() { this.vy = Math.min(this.vy + 0.85, 18); this.edge(); this.walk(); }

  bro(p, dx) {
    const g = this.g, ad = Math.abs(dx), level = Math.abs(p.y - this.y) < 70;
    if (this.st === 'move') {
      this.face = Math.sign(dx) || 1;
      const ready = this.cd <= 0 && g.count('ground') < g.diff.attackers;
      const keep = ready ? 58 : 110 + this.seed * 110;
      const want = ad > keep + 14 ? this.face : ad < keep - 26 && !ready ? -this.face * 0.6 : 0;
      this.vx += (want * this.d.speed * (0.85 + this.seed * 0.4) - this.vx) * 0.16;
      this.navigate(p, dx); this.separate(46);
      if (ready && level && ad < 80 && this.floor) { this.go('windup'); this.vx = 0; }
      this.setAnim(!this.floor ? 'jump' : Math.abs(this.vx) > 0.8 ? 'run' : 'ready');
    } else if (this.st === 'windup') { this.setAnim('wind'); this.vx *= 0.7; if (this.t > 24) { this.go('strike'); this.vx = this.face * 7; g.sfx('swing'); } }
    else {
      this.setAnim('punch'); this.vx *= 0.88;
      if (this.t < 9 && Math.abs(dx) < 84 && Math.sign(dx) === this.face && Math.abs(p.y - this.y) < 90 && p.h > 70) p.hurt(9 * this.power, this.x);
      if (this.t > 22) { this.cd = (55 + g.rng() * 80) / this.pace; this.go('move'); }
    }
    this.fall();
  }

  gunner(p, dx) {
    const g = this.g, ad = Math.abs(dx);
    if (this.st === 'move') {
      this.face = Math.sign(dx) || 1;
      const want = ad > 460 ? this.face : ad < 250 ? -this.face : 0;
      const nx = this.x + want * 40;
      const { l, r } = g.bounds, inward = this.x < l + 40 ? 1 : this.x > r - 40 ? -1 : 0;
      this.vx += ((inward || (nx > l + 30 && nx < r - 30 ? want : 0)) * this.d.speed - this.vx) * 0.15;
      if (this.seed > 0.4) this.navigate(p, dx);
      this.separate(60);
      if (this.cd <= 0 && this.floor && g.onScreen(this, -30) && Math.abs(p.y - this.y) < 260) { this.go('windup'); this.vx = 0; }
      this.setAnim(!this.floor ? 'jump' : Math.abs(this.vx) > 0.8 ? 'run' : 'ready');
    } else {
      this.vx *= 0.7; this.setAnim(this.t < 34 ? 'wind' : 'punch');
      if (this.t === 35) {
        const flat = Math.abs(p.y - this.y) < 60;
        const a = flat ? (this.face > 0 ? 0 : Math.PI) : Math.atan2(p.cy - (this.y - 66), dx);
        g.hostile({ x: this.x + this.face * 36, y: this.y - 72, a, speed: 7.4, kind: 'marker', dmg: 9 * this.power }); g.sfx('shoot');
      }
      if (this.t > 52) { this.cd = (100 + g.rng() * 100) / this.pace; this.go('move'); }
    }
    this.fall();
  }

  big(p, dx) {
    const g = this.g, ad = Math.abs(dx);
    if (this.st === 'move') {
      this.face = Math.sign(dx) || 1;
      this.vx += ((ad > 90 ? this.face : 0) * this.d.speed - this.vx) * 0.1;
      this.navigate(p, dx);
      this.setAnim(!this.floor ? 'jump' : Math.abs(this.vx) > 0.6 ? 'run' : 'ready');
      if (this.cd <= 0 && this.floor && ad < 620) { this.move = ad < 150 ? 'slam' : g.rng() < 0.5 ? 'charge' : 'slam'; this.go('windup'); this.vx = 0; g.sfx('growl'); }
    } else if (this.st === 'windup') {
      this.setAnim('wind'); this.vx = 0;
      if (this.t > 44) { this.go('strike'); if (this.move === 'charge') this.vx = this.face * 13; }
    } else if (this.move === 'charge') {
      this.setAnim('run'); this.at++; this.vx = this.face * 12.5;
      if (this.t % 4 === 0) g.dust(this.x, this.y, 2);
      if (this.touch(p)) p.hurt(16 * this.power, this.x);
      const nx = this.x + this.vx;
      if (this.t > 52 || nx < g.bounds.l + 40 || nx > g.bounds.r - 40) { this.vx = 0; this.cd = 90 / this.pace; this.go('move'); }
    } else {
      this.setAnim('punch'); this.vx = 0;
      if (this.t === 4) {
        g.shake(12); g.sfx('boom'); g.dust(this.x + this.face * 60, this.y, 12);
        for (const s of [-1, 1]) g.hostile({ x: this.x + s * 40, y: this.y - 20, a: s > 0 ? 0 : Math.PI, speed: 7.5, kind: 'wave', dmg: 13 * this.power, floor: this.y });
        if (ad < 130 && Math.abs(p.y - this.y) < 100) p.hurt(15 * this.power, this.x);
      }
      if (this.t > 46) { this.cd = (80 + g.rng() * 60) / this.pace; this.go('move'); }
    }
    this.fall();
  }

  touch(p) { return Math.abs(p.x - this.x) < (p.w + this.w) / 2 - 6 && this.y > p.y - p.h && this.y - this.h < p.y; }
}

export class Dragon {
  constructor(g, x) {
    Object.assign(this, { g, type: 'dragon', d: { score: 5000, heavy: true, fly: true, boss: true }, homeX: x, x: x + 520, y: 520, w: 250, h: 190, face: -1, t: 0, st: 'enter', flash: 0, giantCd: 0, struck: 0, stun: 0, dead: false, lost: 0, vx: 0, vy: 0, angle: 0, phaseNo: 1, bag: [], sweepY: 0, jaw: 0 });
    this.hp = this.maxHp = 1700 * g.diff.hp;
  }

  get attacking() { return false; }
  go(st) { this.st = st; this.t = 0; }
  glide(x, y, k) { this.x += (x - this.x) * k; this.y += (y - this.y) * k; }

  step() {
    const g = this.g, p = g.player; this.t++;
    if (this.flash > 0) this.flash--;
    if (this.giantCd > 0) this.giantCd--;
    const frac = this.hp / this.maxHp, ph = frac < 0.33 ? 3 : frac < 0.66 ? 2 : 1;
    if (ph !== this.phaseNo) { this.phaseNo = ph; this.go('roar'); g.shout(ph === 3 ? 'NOW IT\'S MAD' : 'IT FELT THAT'); this.bag = []; }
    const quick = 1 + (this.phaseNo - 1) * 0.22;
    const bobY = 560 + Math.sin(g.time * 0.035) * 46;
    this.angle *= 0.92; this.jaw *= 0.9;
    switch (this.st) {
      case 'enter': this.glide(this.homeX, bobY, 0.03); if (this.t > 110) this.go('roar'); break;
      case 'roar': this.angle = 0.18; this.jaw = 1;
        if (this.t === 1) g.sfx('roar'); if (this.t < 46) g.shake(6);
        this.glide(this.homeX, 470, 0.08);
        if (this.t > 60) { if (this.phaseNo > 1) for (let i = 0; i < 2 + this.phaseNo; i++) g.spawnQueue.push({ type: i % 2 ? 'boom' : 'bee', how: 'side' }); this.go('idle'); } break;
      case 'idle': this.glide(this.homeX, bobY, 0.06); if (this.t > 60 / quick) this.next(); break;
      case 'aim': // rear back, then bite where the player was standing
        this.glide(this.homeX + 90, p.cy + 30, 0.09); this.angle = 0.12; this.jaw = this.t / 45;
        if (this.t > 44 / quick + 6) { this.tx = Math.max(g.bounds.l + 160, p.x + 40); this.ty = p.cy + 70; this.go('bite'); g.sfx('roar'); } break;
      case 'bite': this.glide(this.tx, this.ty, 0.17); this.jaw = this.t < 12 ? 1 : 0;
        if (this.t < 24 && Math.abs(p.x - this.x) < 150 && Math.abs(p.cy - (this.y - 95)) < 100) p.hurt(17, this.x + 100);
        if (this.t === 13) { g.sfx('chomp'); g.shake(9); }
        if (this.t > 28) this.go('tired'); break;
      case 'tired': this.y += Math.sin(this.t * 0.2) * 0.8; this.angle = -0.1; if (this.t > 78 / quick) this.go('idle'); break;
      case 'spit': {
        this.glide(this.homeX + 20, p.cy + 50, 0.05); this.jaw = 0.7;
        const gap = Math.round(26 / quick), n = 2 + this.phaseNo * 2;
        if (this.t > 24 && this.t % gap === 0) {
          const mx = this.x - 170, my = this.y - 70, a = Math.atan2(p.cy - my, p.x - mx);
          g.hostile({ x: mx, y: my, a: a + (g.rng() - 0.5) * 0.24, speed: 7 * quick, kind: 'fireball', dmg: 11 });
          if (this.phaseNo === 3) g.hostile({ x: mx, y: my, a: a + 0.32, speed: 6.5, kind: 'fireball', dmg: 11 });
          g.sfx('fire'); this.angle = 0.15;
        }
        if (this.t > 24 + gap * n) this.go('idle'); break;
      }
      case 'inhale': // a line of embers marks the lane before it burns
        if (this.t === 1) { this.sweepY = p.y > 610 ? 655 : p.y > 400 ? 430 : 300; g.sfx('growl'); }
        this.glide(this.homeX, this.sweepY + 70, 0.12); this.jaw = this.t / 60; g.laneWarning(this.sweepY, this.x - 170);
        if (this.t > 62 / quick + 10) this.go('burn'); break;
      case 'burn': this.jaw = 1; this.angle = Math.sin(this.t) * 0.03;
        g.flameJet(this.x - 170, this.sweepY, -1, true); if (this.t % 6 === 0) { g.sfx('fire'); g.shake(3); }
        if (p.x < this.x - 100 && p.y - p.h < this.sweepY + 26 && p.y > this.sweepY - 26) p.hurt(14, this.x);
        if (this.t > 42) this.go('idle'); break;
    }
  }

  next() {
    if (!this.bag.length) this.bag = ['aim', 'spit', 'inhale', this.phaseNo > 1 ? 'roar' : 'spit', 'aim'].sort(() => this.g.rng() - 0.5);
    this.go(this.bag.pop());
  }
}
