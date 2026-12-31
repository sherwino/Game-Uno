import { HEROES, WEAPONS, WORLD } from './config.js';

const GRAVITY = 0.9;
const COMBO = [
  { kind: 'punch', dur: 14, from: 3, to: 7, dmg: 12, reach: 84, kx: 4, ky: -2, stop: 3 },
  { kind: 'punch2', dur: 14, from: 3, to: 7, dmg: 12, reach: 92, kx: 4, ky: -3, stop: 3 },
  { kind: 'kick', dur: 22, from: 5, to: 11, dmg: 24, reach: 96, kx: 13, ky: -8, stop: 7 },
];
const HEAVY = { kind: 'heavy', dur: 27, from: 7, to: 14, dmg: 28, reach: 88, kx: 3, ky: -16, stop: 7 };
const AIR = { kind: 'air', dur: 16, from: 2, to: 11, dmg: 14, reach: 86, kx: 5, ky: -7, stop: 4 };
const LOW = { kind: 'low', dur: 15, from: 3, to: 8, dmg: 13, reach: 88, kx: 3, ky: -9, stop: 4 };
const POUND = { kind: 'pound', dur: 999, from: 0, to: 999, dmg: 22, reach: 50, kx: 5, ky: -6, stop: 4 };

export class Player {
  constructor(game, id, x, y) {
    this.g = game; this.id = id; this.def = HEROES[id];
    this.maxHp = this.def.hp; this.hp = this.maxHp;
    this.x = x; this.y = y; this.vx = 0; this.vy = 0; this.face = 1;
    this.lives = game.diff.lives; this.meter = 0; this.weapon = null; this.ammo = 0;
    this.reset();
  }

  reset() {
    this.state = 'normal'; this.t = 0; this.atk = null; this.hits = new Set(); this.chain = 0; this.chainT = 0;
    this.inv = 90; this.jumps = 0; this.coyote = 0; this.buffer = 0; this.dropT = 0; this.dashCd = 0; this.shotCd = 0;
    this.floor = null; this.giant = 0; this.flame = 0; this.strike = null; this.storm = 0; this.crouch = false;
    this.anim = 'idle'; this.at = 0; this.shootT = 0; this.landT = 0; this.runPhase = 0; this.sliding = 0; this.queued = null; this.spinT = 0;
  }

  get scale() { return this.giant > 0 ? Math.min(1.9, 1 + (420 - this.giant) * 0.05, 1 + this.giant * 0.04) : 1; }
  get h() { return this.def.h * this.scale * (this.crouch || this.state === 'dash' ? 0.58 : 1); }
  get w() { return this.def.w * this.scale; }
  get cy() { return this.y - this.h / 2; }
  get grounded() { return this.floor !== null; }
  get safe() { return this.inv > 0 || this.giant > 0 || !!this.strike || this.state === 'dead' || (this.state === 'dash' && this.t < 14); }

  step(inp) {
    const g = this.g;
    this.t++; this.at++;
    for (const k of ['inv', 'coyote', 'buffer', 'dropT', 'dashCd', 'shotCd', 'shootT', 'chainT', 'landT', 'spinT', 'giant', 'flame', 'storm']) if (this[k] > 0) this[k]--;
    if (this.chainT === 0) this.chain = 0;

    if (this.state === 'dead') { this.physics(); this.setAnim(this.grounded ? 'lie' : 'ko'); if (this.t > 100) g.playerDown(); return; }
    if (this.strike) { this.stepStrike(); return; }

    if (inp.pressed.has('jump')) this.buffer = 8;
    if (inp.pressed.has('special')) this.useSpecial();
    if (this.strike) return;

    const dir = inp.x;
    const free = this.state === 'normal';
    this.crouch = free && inp.down && this.grounded;

    if (free || (this.state === 'atk' && this.grounded && this.atk.kind !== 'pound')) {
      const sprint = inp.held.dash && this.grounded ? 1.35 : 1;
      const max = this.def.speed * sprint;
      const want = this.crouch ? 0 : dir * max * (this.state === 'atk' ? 0.35 : 1);
      this.vx += (want - this.vx) * (this.grounded ? 0.32 : 0.14);
    } else if (this.state === 'atk') {
      this.vx += (dir * this.def.speed - this.vx) * 0.1;
    }
    if (dir && (free || (this.state === 'atk' && this.t < 3))) this.face = Math.sign(dir);

    if (this.buffer > 0 && (free || this.state === 'atk' || this.state === 'dash') && !(this.atk && this.atk.kind === 'pound')) this.tryJump(inp);
    if (free && !inp.held.jump && this.vy < -7 && this.jumped) { this.vy = -7; this.jumped = false; }

    if (inp.pressed.has('dash') && this.dashCd === 0 && (free || this.state === 'atk')) this.dash(dir);
    if (inp.pressed.has('punch')) this.melee('punch', inp);
    else if (inp.pressed.has('heavy')) this.melee('heavy', inp);
    else if (inp.held.punch && free && this.t > 2) this.melee('punch', inp);
    if (inp.held.shoot && this.shotCd === 0 && this.state !== 'hurt' && this.state !== 'dash') this.shoot();

    if (this.state === 'atk') this.stepAttack(inp);
    if (this.state === 'dash') this.stepDash();
    if (this.state === 'hurt' && this.t > 18) this.setState('normal');
    if (this.flame > 0) this.stepFlame();
    if (this.storm > 0 && this.storm % 4 === 0) g.dropCarrot();
    if (this.giant > 0) this.trample();

    this.physics();
    this.pickAnim(dir);
  }

  setState(s) { this.state = s; this.t = 0; if (s !== 'atk') this.atk = null; }
  setAnim(a) { if (a !== this.anim) { this.anim = a; this.at = 0; } }

  tryJump(inp) {
    if (inp.down && this.grounded && this.floor.oneWay) {
      this.dropT = 14; this.floor = null; this.buffer = 0; this.y += 2; return;
    }
    const first = this.grounded || this.coyote > 0;
    if (!first && this.jumps >= this.def.jumps) return;
    if (!first && this.jumps === 0) this.jumps = 1;
    this.jumps++;
    this.vy = -this.def.jump * (first ? 1 : 0.88);
    this.jumped = true; this.buffer = 0; this.coyote = 0; this.floor = null;
    if (this.state !== 'normal') this.setState('normal');
    this.g.sfx(first ? 'jump' : 'jump2');
    this.g.dust(this.x, this.y, first ? 5 : 8);
    if (!first) this.spinT = 20;
    this.setAnim('jump'); this.at = 0;
  }

  dash(dir) {
    if (dir) this.face = Math.sign(dir);
    this.setState('dash'); this.hits = new Set(); this.sliding = 0;
    this.dashCd = 42; this.vy = this.grounded ? 0 : Math.min(this.vy, -1);
    this.vx = this.face * 15 * (this.def.dash || 1);
    this.g.sfx('dash'); this.g.dust(this.x, this.y, 6);
  }

  stepDash() {
    this.vx *= 0.965;
    if (!this.grounded) this.vy = Math.min(this.vy, 1);
    const box = { l: this.x - 40, r: this.x + 40, t: this.y - 70, b: this.y + 6 };
    for (const e of this.g.targets(box)) {
      if (this.hits.has(e)) continue;
      this.hits.add(e);
      this.g.hitEnemy(e, 14 * this.def.melee, { kx: this.face * 5, ky: -12, stop: 2, src: 'slide' });
      if (++this.sliding === 3) this.g.shout('SICK SLIDE BRO');
    }
    if (this.t % 3 === 0) this.g.ghost(this);
    if (this.t > 18) { this.vx *= 0.5; this.setState('normal'); }
  }

  melee(type, inp) {
    if (this.state === 'atk') {
      if (this.atk.kind !== 'pound' && this.t > this.atk.to - 1) this.queued = type;
      return;
    }
    if (this.state !== 'normal') return;
    let a;
    if (!this.grounded) {
      if (type === 'heavy') { a = POUND; this.vy = 20; this.vx *= 0.3; } else a = AIR;
    } else if (type === 'heavy') a = HEAVY;
    else if (inp.down) a = LOW;
    else { a = COMBO[this.chain % 3]; this.chain++; this.chainT = 40; }
    this.setState('atk'); this.atk = a; this.hits = new Set(); this.at = 0; this.queued = null;
    if (this.grounded && a.kind !== 'low') this.vx += this.face * 4;
    this.g.sfx(a === HEAVY || a.kind === 'kick' ? 'swingBig' : 'swing');
  }

  stepAttack(inp) {
    const a = this.atk;
    if (this.t >= a.from && this.t <= a.to) {
      const s = this.scale, reach = a.reach * s;
      const box = {
        l: this.face > 0 ? this.x - 22 * s : this.x - reach, r: this.face > 0 ? this.x + reach : this.x + 22 * s,
        t: this.y - (a.kind === 'low' ? 62 : a.kind === 'heavy' ? 170 : 118) * s, b: this.y + (a.kind === 'pound' ? 46 : 10),
      };
      for (const e of this.g.targets(box)) {
        if (this.hits.has(e)) continue;
        this.hits.add(e);
        this.g.hitEnemy(e, a.dmg * this.def.melee, { kx: this.face * a.kx, ky: a.ky, stop: a.stop, big: a.stop > 5, src: 'melee' });
        if (!this.grounded && a.kind === 'air') this.vy = Math.min(this.vy, -5);
      }
      this.g.deflect(box, this.face);
    }
    if (a.kind === 'pound') {
      this.vy = Math.max(this.vy, 18);
      if (this.grounded) { this.g.shockwave(this.x, this.y, 170, 26 * this.def.melee); this.setState('normal'); this.landT = 12; }
      return;
    }
    if ((a.kind === 'air' && this.grounded) || this.t > a.dur) {
      const next = this.queued || (inp.held.punch ? 'punch' : null);
      this.setState('normal'); this.queued = null;
      if (next) this.melee(next, inp);
    }
  }

  shoot() {
    const d = this.def.shot, g = this.g, wpn = this.weapon;
    this.shotCd = d.cd + (wpn === 'spread' ? 5 : wpn === 'blast' ? 8 : 0);
    this.shootT = 14;
    const x = this.x + this.face * 38 * this.scale, y = this.y - this.h * 0.66;
    let ang = this.face > 0 ? 0 : Math.PI;
    const aim = g.aimTarget(x, y, this.face);
    if (aim !== null) ang = aim;
    const fire = (a, off = 0) => g.bullets.push({
      x, y: y + off, vx: Math.cos(a) * d.speed, vy: Math.sin(a) * d.speed, kind: d.kind, dmg: d.dmg * (wpn === 'spread' ? 0.7 : wpn === 'blast' ? 1.2 : 1),
      blast: wpn === 'blast' ? 95 : d.blast || 0, homing: wpn === 'homing', weapon: wpn, life: 80, mine: true, t: 0, r: 10,
    });
    if (wpn === 'spread') for (const o of [-0.3, -0.15, 0, 0.15, 0.3]) fire(ang + o);
    else if (d.twin) { fire(ang - 0.03, -7); fire(ang + 0.03, 7); } else fire(ang);
    g.sfx(d.kind === 'ember' ? 'fire' : 'shoot'); g.muzzle(x, y, this.face); this.at = this.anim === 'shoot' ? 0 : this.at;
    if (wpn && --this.ammo <= 0) { this.weapon = null; g.emit('hud'); }
  }

  giveWeapon(w) { this.weapon = w; this.ammo = WEAPONS[w].ammo; this.g.shout(WEAPONS[w].name.toUpperCase()); this.g.sfx('power'); }

  useSpecial() {
    if (this.meter < 100 || this.state === 'hurt') return;
    const g = this.g;
    this.meter = 0; g.shout(this.def.specialName.toUpperCase()); g.sfx('special'); g.flash = 10; g.shake(10);
    switch (this.def.special) {
      case 'supersize': this.giant = 420; break;
      case 'flame': this.flame = 180; this.inv = Math.max(this.inv, 60); break;
      case 'storm': this.storm = 110; this.inv = Math.max(this.inv, 60); break;
      case 'debug': g.freeze = 230; for (const e of [...g.enemies]) g.hitEnemy(e, 34, { kx: 0, ky: 0, src: 'special' }); break;
      case 'strike': this.strike = { n: 0, home: { x: this.x, y: this.y } }; g.freeze = 110; this.t = 0; break;
    }
  }

  stepStrike() {
    const g = this.g, s = this.strike;
    this.setAnim('punch');
    if (this.t % 8 !== 0) return;
    const list = g.enemies.filter((e) => !e.dead && g.onScreen(e, 40)).sort((a, b) => a.struck - b.struck || Math.abs(a.x - this.x) - Math.abs(b.x - this.x));
    if (s.n >= 8 || !list.length) {
      this.strike = null; this.x = s.home.x; this.y = s.home.y; this.vx = 0; this.vy = -6; this.floor = null; this.inv = 50; this.setState('normal'); return;
    }
    const e = list[0]; e.struck++; s.n++; this.at = 0;
    g.ghost(this);
    this.face = s.n % 2 ? 1 : -1;
    this.x = g.clampX(e.x - this.face * 50); this.y = Math.min(e.y + 6, WORLD.ground);
    g.slash(e.x, e.y - e.h / 2);
    g.hitEnemy(e, 58, { kx: this.face * 6, ky: -6, stop: 0, big: true, src: 'special' });
  }

  stepFlame() {
    const g = this.g;
    g.flameJet(this.x + this.face * 44, this.y - this.h * 0.74, this.face);
    if (this.flame % 6 === 0) {
      g.sfx('fire');
      const box = { l: this.face > 0 ? this.x : this.x - 380, r: this.face > 0 ? this.x + 380 : this.x, t: this.y - 175, b: this.y + 20 };
      for (const e of g.targets(box)) g.hitEnemy(e, 11, { kx: this.face * 3, ky: -2, stop: 0, src: 'special' });
      g.deflect(box, this.face);
    }
  }

  trample() {
    const g = this.g, box = { l: this.x - 62, r: this.x + 62, t: this.y - this.h, b: this.y + 10 };
    for (const e of g.targets(box)) if (e.giantCd <= 0) {
      e.giantCd = 22; g.hitEnemy(e, 34, { kx: this.face * 10, ky: -12, stop: 2, big: true, src: 'special' });
    }
    if (this.grounded && Math.abs(this.vx) > 2 && this.giant % 16 === 0) { g.shake(4); g.sfx('stomp'); g.dust(this.x, this.y, 5); }
  }

  hurt(dmg, fromX) {
    if (this.safe) return false;
    const g = this.g;
    dmg *= g.diff.dmg * this.def.defense * (this.flame > 0 ? 0.5 : 1);
    this.hp -= dmg; g.hurtTotal += dmg;
    this.setState('hurt'); this.inv = 75; this.crouch = false;
    const d = Math.sign(this.x - fromX) || -this.face;
    this.vx = d * 7; this.vy = -6; this.floor = null;
    g.combo = 0; g.shake(8); g.hitstop = 5; g.redFlash = 14; g.sfx('hurt'); g.spark(this.x, this.cy, 10, '#ff5a4a');
    if (this.hp <= 0) { this.hp = 0; this.setState('dead'); this.vy = -11; this.vx = d * 6; g.sfx('ko'); g.slowmo = 40; }
    return true;
  }

  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }
  charge(n) { if (this.giant <= 0 && this.flame <= 0) { const full = this.meter >= 100; this.meter = Math.min(100, this.meter + n); if (!full && this.meter >= 100) { this.g.sfx('ready'); this.g.emit('ready'); } } }

  physics() {
    const g = this.g, wasGrounded = this.grounded;
    if (this.floor && this.floor.vx) this.x += this.floor.vx;
    this.x = g.clampX(this.x + this.vx);
    if (this.state === 'hurt' || this.state === 'dead') this.vx *= 0.95;
    this.vy = Math.min(this.vy + GRAVITY, this.atk && this.atk.kind === 'pound' ? 26 : 19);
    const prev = this.y; this.y += this.vy;
    const f = this.vy >= 0 ? g.floorAt(this.x, prev, this.y, this.dropT > 0) : null;
    if (f) {
      if (!wasGrounded && this.vy > 6) { this.landT = 8; g.dust(this.x, f.y, 4); g.sfx('land'); }
      this.y = f.y; this.vy = 0; this.floor = f; this.jumps = 0; this.jumped = false;
    } else {
      if (wasGrounded && this.vy >= 0) this.coyote = 7;
      this.floor = null;
      if (this.y > WORLD.water + 34 && this.x > WORLD.shore) this.splash();
    }
  }

  splash() {
    const g = this.g;
    g.splash(this.x);
    if (this.state !== 'dead') {
      if (!this.safe) { this.hp -= 6 * g.diff.dmg; g.hurtTotal += 6; g.redFlash = 10; }
      if (this.hp <= 0) { this.hp = 0; this.setState('dead'); g.sfx('ko'); }
      else { this.setState('normal'); this.inv = Math.max(this.inv, 40); }
    }
    this.vy = this.state === 'dead' ? -8 : -22; this.jumps = 1; this.y = WORLD.water + 30; this.jumped = false;
  }

  pickAnim(dir) {
    this.runPhase += Math.abs(this.vx) * 0.034;
    if (this.state === 'hurt') return this.setAnim('hurt');
    if (this.state === 'dash') return this.setAnim('slide');
    if (this.state === 'atk') return this.setAnim(this.atk.kind);
    if (!this.grounded) return this.setAnim(this.shootT > 0 ? 'airshoot' : 'jump');
    if (this.crouch) return this.setAnim(this.shootT > 0 ? 'lowshoot' : 'crouch');
    if (dir && Math.abs(this.vx) > 1) return this.setAnim(this.shootT > 0 || this.flame > 0 ? 'runshoot' : 'run');
    if (this.g.won || (this.g.boss && this.g.boss.dead)) return this.setAnim('win');
    if (this.landT > 3 && !this.shootT) return this.setAnim('land');
    this.setAnim(this.shootT > 0 || this.flame > 0 ? 'shoot' : 'idle');
  }
}
