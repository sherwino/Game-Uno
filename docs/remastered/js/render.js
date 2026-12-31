import { WORLD, BOAT, WEAPONS, ENEMIES } from './config.js';
import { img, sheets, drawActor, white } from './sprites.js';

const FONT = '"Permanent Marker", "Marker Felt", Impact, sans-serif';
const TAU = Math.PI * 2;

export class Renderer {
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false }); this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches; this.motes = Array.from({ length: 26 }, (_, i) => ({ x: i * 173, y: (i * 97) % 640, s: 1 + (i % 3), p: i })); }

  // Picks how much world to show. Small screens zoom in so the action stays readable.
  resize(cssW, cssH) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2, 1440 / Math.max(1, cssH) || 1);
    this.canvas.width = Math.max(1, Math.round(cssW * dpr)); this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    const aspect = cssW / cssH; let vh = cssH < 520 && aspect > 1.2 ? 610 : 768, vw = vh * aspect;
    if (vw < 760) { vw = 760; vh = Math.min(768, vw / aspect); vw = vh * aspect; }
    if (vw > 1900) { vw = 1900; vh = vw / aspect; }
    this.vw = vw; this.vh = vh; this.scale = this.canvas.height / vh;
    return { vw, vh };
  }

  draw(g, opts = {}) {
    const c = this.ctx, s = this.scale, cam = g.cam;
    const k = this.calm ? 0.25 : 1, sx = (Math.random() - 0.5) * g.shakeAmt * k, sy = (Math.random() - 0.5) * g.shakeAmt * k;
    c.setTransform(s, 0, 0, s, 0, 0); c.imageSmoothingEnabled = true;
    const ox = Math.round((cam.x + sx) * s) / s, oy = Math.round((cam.y + sy) * s) / s;
    c.translate(-ox, -oy);
    this.background(c, g);
    this.water(c, g, false);
    this.boat(c, g);
    for (const f of [...g.fries, ...g.items]) this.item(c, f, g.time);
    if (g.capsule) this.capsule(c, g.capsule);
    if (g.boss) this.dragon(c, g.boss, g);
    for (const e of g.enemies) if (!e.d.boss && g.onScreen(e, 140)) this.enemy(c, e, g);
    for (const p of g.parts) if (p.kind === 'corpse') this.corpse(c, p);
    this.player(c, g);
    this.water(c, g, true);
    for (const b of g.bullets) this.shot(c, b, false);
    for (const f of g.foes) this.shot(c, f, true);
    if (g.lane) this.lane(c, g.lane, g);
    this.particles(c, g);
    this.motesDraw(c, g);
    this.numbers(c, g);
    c.setTransform(s, 0, 0, s, 0, 0);
    this.screenFx(c, g, opts);
  }

  background(c, g) {
    c.fillStyle = '#6f8b8f'; c.fillRect(g.cam.x - 30, -80, this.vw + 60, 80);
    c.fillStyle = '#17220f'; c.fillRect(g.cam.x - 30, WORLD.h, this.vw + 60, 200);
    for (let i = 0; i < 6; i++) { const x = i * 1820, t = img['bg' + i]; if (x < g.cam.x + this.vw + 30 && x + t.width > g.cam.x - 30) c.drawImage(t, x, 0, t.width + 0.6, WORLD.h); }
  }

  water(c, g, front) {
    const from = Math.max(WORLD.shore + 40, g.cam.x - 20), to = g.cam.x + this.vw + 20; if (to < from) return;
    const t = g.time;
    if (front) {
      c.globalAlpha = 0.5; c.fillStyle = '#26360f'; c.beginPath(); c.moveTo(from, 800);
      for (let x = from; x <= to + 24; x += 24) c.lineTo(x, 734 + Math.sin(x * 0.02 + t * 0.05) * 4);
      c.lineTo(to + 24, 800); c.fill(); c.globalAlpha = 1;
    }
    c.strokeStyle = 'rgba(206,232,190,.22)'; c.lineWidth = 2.5; c.beginPath();
    for (let i = Math.floor(from / 90); i < to / 90; i++) { const y = (front ? 744 : 690) + ((i * 37) % 24), w = 20 + ((i * 53) % 40), x = i * 90 + Math.sin(t * 0.02 + i) * 16; c.moveTo(x, y); c.lineTo(x + w, y); }
    c.stroke();
  }

  boat(c, g) {
    const b = g.boat, bob = Math.sin(g.time * 0.05) * 2;
    if (b.x > g.cam.x - 300 && b.x < g.cam.x + this.vw + 300) {
      c.imageSmoothingEnabled = false;
      const s = 2.7; c.drawImage(img.boat, b.x - 83 * s, b.y - 57 * s + bob, 166 * s, 100 * s);
      c.fillStyle = '#5b3c1f'; c.fillRect(b.x - BOAT.w / 2, b.y + bob, BOAT.w, 9); c.fillStyle = '#9a6b38'; c.fillRect(b.x - BOAT.w / 2, b.y + bob, BOAT.w, 4);
      if (b.state === 'sailing') { c.save(); c.translate(b.x - 46 * s, b.y - 24 * s + bob); c.scale(0.28, 1); c.rotate(g.time * 0.9); c.fillStyle = 'rgba(230,240,240,.4)'; for (let i = 0; i < 3; i++) { c.rotate(TAU / 3); c.fillRect(-7, 0, 14, 76); } c.restore(); }
      c.imageSmoothingEnabled = true;
    }
    for (const r of g.rafts) if (r.x2 > g.cam.x && r.x1 < g.cam.x + this.vw) {
      for (let x = r.x1; x < r.x2; x += 20) { c.fillStyle = (x / 20) % 2 < 1 ? '#8a6234' : '#775229'; c.fillRect(x, r.y + bob * 0.5, 19, 22); c.fillStyle = 'rgba(255,230,170,.22)'; c.fillRect(x, r.y + bob * 0.5, 19, 3); }
      c.fillStyle = '#c9a65c'; c.fillRect(r.x1 + 14, r.y + 5, 6, 18); c.fillRect(r.x2 - 22, r.y + 5, 6, 18);
    }
  }

  shadow(c, x, y, w) { c.fillStyle = 'rgba(20,14,4,.28)'; c.beginPath(); c.ellipse(x, y + 2, w, 5, 0, 0, TAU); c.fill(); }

  player(c, g) {
    const p = g.player;
    for (const h of g.ghosts) { c.save(); c.translate(h.x, h.y); drawActor(c, p.id, { anim: h.anim, at: h.at, face: h.face, scale: h.scale, run: h.runPhase, alpha: 0.34 * (1 - h.t / 14) }); c.restore(); }
    if (p.floor) this.shadow(c, p.x, p.y, 30 * p.scale);
    const blink = p.inv > 0 && p.state !== 'dead' && !p.strike && !g.won && Math.floor(g.time / 4) % 2;
    c.save(); c.translate(p.x, p.y);
    if (p.meter >= 100) { const r = c.createRadialGradient(0, -50, 8, 0, -50, 86); r.addColorStop(0, `rgba(255,210,74,${0.34 + Math.sin(g.time * 0.2) * 0.12})`); r.addColorStop(1, 'rgba(255,210,74,0)'); c.fillStyle = r; c.fillRect(-90, -140, 180, 180); }
    drawActor(c, p.id, { anim: p.anim, at: p.at, face: p.face, scale: p.scale, run: p.runPhase, vy: p.vy, spin: p.spinT && p.anim === 'jump' ? (1 - p.spinT / 20) * TAU : 0, alpha: blink ? 0.35 : 1, flash: p.state === 'hurt' && p.t < 4 });
    const a = p.atk;
    if (a && p.t >= a.from && p.t <= a.to + 2 && a.kind !== 'pound') {
      const q = (p.t - a.from) / (a.to - a.from + 2), s = p.scale; c.scale(p.face, 1);
      c.globalAlpha = 1 - q; c.strokeStyle = '#fff6d2'; c.lineCap = 'round'; c.lineWidth = (a.stop > 5 ? 13 : 8) * (1 - q * 0.6) * s; c.beginPath();
      if (a.kind === 'heavy') c.arc(18 * s, -74 * s, 62 * s, 0.9 - q * 0.4, -1.3 - q * 0.6, true); else c.arc(8 * s, (a.kind === 'low' ? -34 : -66) * s, a.reach * 0.82 * s, -0.75 + q * 0.6, 0.35 + q * 0.4);
      c.stroke();
    }
    c.restore();
  }

  enemy(c, e, g) {
    c.save();
    const wind = e.st === 'windup';
    if (e.d.fly) {
      const list = sheets[e.d.look], z = 1.72 * (e.d.size || 1), f = list[Math.floor(g.time / 2 + e.seed * 6) % 6];
      let a = 0; if (e.st === 'dive') a = Math.atan2(e.vy, Math.abs(e.vx)) * -1; if (e.stun > 0) a = e.stun * 0.3;
      const puff = e.d.ai === 'boom' && wind ? 1 + e.t * 0.012 + Math.sin(e.t * 1.3) * 0.06 : 1;
      c.translate(e.x + (wind ? Math.sin(g.time * 1.9) * 2 : 0), e.y - 22); c.scale(-e.face * z * puff, z * puff); c.rotate(a); c.imageSmoothingEnabled = false;
      c.drawImage(e.flash > 2 || (wind && e.d.ai === 'boom' && Math.floor(e.t / 4) % 2) ? white(f.c) : f.c, -23, -18);
      c.restore();
      if (wind && e.d.ai !== 'boom') this.alert(c, e.x, e.y - 62);
      return;
    }
    if (e.floor) this.shadow(c, e.x, e.y, e.w * 0.7);
    c.translate(e.x + (wind ? Math.sin(g.time * 1.7) * 2 : 0), e.y);
    drawActor(c, e.d.look, { scale: e.d.size || 1, anim: e.anim, at: e.at, face: e.face, run: (e.d.heavy ? 0.13 : 0.24) * e.t + e.seed * 8, vy: e.vy, flash: e.flash > 2 });
    c.restore();
    if (wind) this.alert(c, e.x, e.y - e.h - 18, e.d.heavy ? 1.6 : 1);
    if (e.d.heavy) { const w = 90; c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(e.x - w / 2 - 2, e.y - e.h - 14, w + 4, 9); c.fillStyle = '#e8262c'; c.fillRect(e.x - w / 2, e.y - e.h - 12, w * Math.max(0, e.hp / e.maxHp), 5); }
  }

  alert(c, x, y, s = 1) { c.font = `${30 * s}px ${FONT}`; c.textAlign = 'center'; c.lineWidth = 6; c.strokeStyle = '#200'; c.strokeText('!', x, y); c.fillStyle = '#ff4338'; c.fillText('!', x, y); }

  corpse(c, p) {
    c.save(); c.translate(p.x, p.y); c.globalAlpha = Math.min(1, (p.life - p.t) / 20);
    drawActor(c, ENEMIES[p.type].look, { scale: ENEMIES[p.type].size || 1, anim: 'ko', at: p.t, face: -Math.sign(p.vx) || p.face, flash: p.t < 3 }); c.restore();
  }

  dragon(c, b, g) {
    if (b.dead && b.t >= 190) return;
    const s = 1.15, x = b.x, y = b.y - 95, px = 3 * s;
    this.neck(c, b, x + 192 * s, y + 26 * s + b.angle * 60, px);
    c.save(); c.translate(x + 150, y + 30); c.rotate(b.angle + (b.jaw > 0.6 ? Math.sin(g.time * 0.8) * 0.02 : 0)); c.translate(-150, -30); c.scale(px, px);
    c.imageSmoothingEnabled = false; const hot = b.flash > 3 && !this.calm, glint = (im) => { if (!hot) return; c.globalAlpha = 0.3; c.drawImage(white(im), -76, -49); c.globalAlpha = 1; };
    // Jaw first, hinged at the cheek: jaw = 1 is the artist's wide-open pose, 0 is shut.
    c.save(); c.translate(-20, 9); c.rotate((1 - Math.min(1, Math.max(0.12, b.jaw))) * 0.56); c.translate(20, -9);
    c.fillStyle = '#7a0208'; c.fillRect(-32, 3, 16, 13); c.drawImage(img.jaw, -76, -49); glint(img.jaw); c.restore();
    c.drawImage(img.dragon, -76, -49); glint(img.dragon); c.imageSmoothingEnabled = true;
    if (b.jaw > 0.3) { const r = c.createRadialGradient(-43, 17, 1, -43, 17, 30 * b.jaw); r.addColorStop(0, 'rgba(255,236,150,.95)'); r.addColorStop(0.4, 'rgba(255,140,30,.6)'); r.addColorStop(1, 'rgba(255,80,0,0)'); c.fillStyle = r; c.fillRect(-77, -17, 70, 70); }
    if (b.phaseNo === 3 && !b.dead) { c.fillStyle = `rgba(255,244,120,${0.6 + Math.sin(g.time * 0.3) * 0.4})`; c.fillRect(-45, -11, 4, 3); }
    c.restore();
    if (b.st === 'aim') this.alert(c, x - 60, y - 190, 2);
    if (b.st === 'tired') { c.font = `30px ${FONT}`; c.textAlign = 'center'; c.fillStyle = '#ffd24a'; c.strokeStyle = '#220'; c.lineWidth = 6; c.strokeText('HIT IT!', x - 40, y - 172); c.fillText('HIT IT!', x - 40, y - 172); }
  }

  // The original art stops at the neck. The rest is drawn on a grid as coarse as the
  // head's, continuing the same stripes down into the plunge pool.
  neck(c, b, sx, sy, px) {
    const W = 300, H = 250, k = this.neckCanvas || (this.neckCanvas = Object.assign(document.createElement('canvas'), { width: W, height: H })), n = k.getContext('2d');
    const ox = sx - 60, oy = sy - 260; n.clearRect(0, 0, W, H);
    const P = [[sx, sy], [sx + 150, sy + 62], [b.homeX + 330, sy + 150], [b.homeX + 300, 840]].map(([x, y]) => [(x - ox) / px, (y - oy) / px]), pts = [];
    for (let i = 0; i <= 26; i++) { const t = i / 26, u = 1 - t, q = (j) => u ** 3 * P[0][j] + 3 * u * u * t * P[1][j] + 3 * u * t * t * P[2][j] + t ** 3 * P[3][j], d = (j) => 3 * u * u * (P[1][j] - P[0][j]) + 6 * u * t * (P[2][j] - P[1][j]) + 3 * t * t * (P[3][j] - P[2][j]); const L = Math.hypot(d(0), d(1)) || 1; pts.push([q(0), q(1), -d(1) / L, d(0) / L]); }
    const band = (from, to, col) => { n.fillStyle = col; n.beginPath(); for (const [x, y, nx, ny] of pts) n.lineTo(x + nx * from, y + ny * from); for (const [x, y, nx, ny] of [...pts].reverse()) n.lineTo(x + nx * to, y + ny * to); n.fill(); };
    n.fillStyle = '#e9dfa6'; for (let i = 3; i < 26; i += 3) { const [x, y, nx, ny] = pts[i]; n.beginPath(); n.moveTo(x - ny * 3 - nx * 25, y + nx * 3 - ny * 25); n.lineTo(x + ny * 3 - nx * 25, y - nx * 3 - ny * 25); n.lineTo(x - nx * 38 + ny * 3, y - ny * 38 - nx * 3); n.fill(); }
    band(-28, 29, '#380408'); band(-27, -16, '#d40a10'); band(-16, 28, '#ff3b3b'); band(-16, -15, '#8d060b'); band(-1, 1.4, '#a5070d'); band(7, 12, '#d40a10'); band(19, 28, '#e52228');
    c.imageSmoothingEnabled = false; c.drawImage(k, ox, oy, W * px, H * px); c.imageSmoothingEnabled = true;
  }

  lane(c, l, g) { c.fillStyle = `rgba(255,70,20,${0.16 + Math.sin(g.time * 0.6) * 0.09})`; c.fillRect(g.cam.x, l.y - 26, l.x - g.cam.x, 52); c.fillStyle = 'rgba(255,190,80,.7)'; for (let x = l.x - 30; x > g.cam.x; x -= 70) c.fillRect(x - (g.time * 9) % 70, l.y - 2, 26, 4); }

  item(c, i, time) {
    if (i.x < 0 || (i.life < 120 && Math.floor(i.life / 6) % 2)) return;
    const y = i.y + Math.sin(time * 0.07 + i.x) * 4 - 4;
    c.save(); c.translate(i.x, y);
    if (i.kind === 'weapon') {
      const w = WEAPONS[i.weapon]; c.fillStyle = '#1d1b19'; c.strokeStyle = w.color; c.lineWidth = 5; c.beginPath(); c.arc(0, -24, 21, 0, TAU); c.fill(); c.stroke();
      c.font = `26px ${FONT}`; c.textAlign = 'center'; c.fillStyle = w.color; c.fillText(w.letter, 0, -15);
    } else {
      c.fillStyle = 'rgba(255,220,90,.22)'; c.beginPath(); c.arc(0, -20, 34, 0, TAU); c.fill();
      c.fillStyle = '#ffd24a'; for (let k = -2; k <= 2; k++) { c.save(); c.translate(k * 5.4, -20); c.rotate(k * 0.12); c.fillRect(-2.6, -24 + Math.abs(k) * 3, 5.2, 24); c.restore(); }
      c.fillStyle = '#d3222a'; c.beginPath(); c.moveTo(-15, -24); c.quadraticCurveTo(0, -16, 15, -24); c.lineTo(11, 4); c.lineTo(-11, 4); c.fill();
      c.fillStyle = '#fff3dc'; c.fillRect(-7, -18, 3, 21); c.fillRect(4, -18, 3, 21);
    }
    c.restore();
  }

  capsule(c, k) {
    const w = WEAPONS[k.weapon], f = Math.sin(k.t * 0.5) * 12;
    c.save(); c.translate(k.x, k.y); c.fillStyle = '#eee'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 20, 0); c.lineTo(s * 50, -14 - f); c.lineTo(s * 40, 6 - f * 0.3); c.fill(); }
    c.fillStyle = '#2b2724'; c.strokeStyle = w.color; c.lineWidth = 5; c.beginPath(); c.ellipse(0, 0, 30, 19, 0, 0, TAU); c.fill(); c.stroke();
    c.font = `24px ${FONT}`; c.textAlign = 'center'; c.fillStyle = w.color; c.fillText(w.letter, 0, 9); c.restore();
  }

  shot(c, b, foe) {
    c.save(); c.translate(b.x, b.y); const a = Math.atan2(b.vy, b.vx);
    if (b.weapon) { c.fillStyle = WEAPONS[b.weapon].color; c.globalAlpha = 0.35; c.beginPath(); c.arc(0, 0, 17, 0, TAU); c.fill(); c.globalAlpha = 1; }
    if (foe && b.kind !== 'wave') { c.fillStyle = 'rgba(255,60,40,.32)'; c.beginPath(); c.arc(0, 0, b.r + 9, 0, TAU); c.fill(); }
    switch (b.kind) {
      case 'marker': c.rotate(a); c.drawImage(img.marker, -23, -6); break;
      case 'shuriken': c.rotate(b.t * 0.6); c.fillStyle = '#cbb5ff'; c.strokeStyle = '#3b1a6b'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 8; i++) { const r = i % 2 ? 4 : 13, q = i * TAU / 8; c.lineTo(Math.cos(q) * r, Math.sin(q) * r); } c.closePath(); c.fill(); c.stroke(); break;
      case 'carrot': c.rotate(a); c.scale(b.rain ? 1.5 : 1, b.rain ? 1.5 : 1); c.fillStyle = '#4fae3a'; c.fillRect(-24, -5, 9, 10); c.fillStyle = '#ff7e22'; c.strokeStyle = '#7a2f05'; c.lineWidth = 2; c.beginPath(); c.moveTo(-15, -8); c.lineTo(20, 0); c.lineTo(-15, 8); c.closePath(); c.fill(); c.stroke(); break;
      case 'semicolon': c.font = 'bold 34px ui-monospace, Menlo, Consolas, monospace'; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = '#04252b'; c.strokeText(';', 0, 10); c.fillStyle = '#7ff0c8'; c.fillText(';', 0, 10); break;
      case 'sting': c.rotate(a); c.fillStyle = '#fff2c4'; c.strokeStyle = '#4a1208'; c.lineWidth = 2; c.beginPath(); c.moveTo(-13, -5); c.lineTo(15, 0); c.lineTo(-13, 5); c.closePath(); c.fill(); c.stroke(); break;
      case 'wave': c.globalAlpha = Math.min(1, b.life / 20); c.scale(Math.sign(b.vx), 1); c.fillStyle = '#e6c584'; c.beginPath(); c.moveTo(-30, 20); c.quadraticCurveTo(4, -52, 26, 20); c.fill(); c.fillStyle = '#8d6a35'; c.beginPath(); c.moveTo(-18, 20); c.quadraticCurveTo(6, -20, 18, 20); c.fill(); break;
      default: { const r = b.kind === 'fireball' ? 23 : 14, q = c.createRadialGradient(0, 0, 1, 0, 0, r); q.addColorStop(0, '#fffbd6'); q.addColorStop(0.45, '#ffa52a'); q.addColorStop(1, 'rgba(214,40,10,.15)'); c.fillStyle = q; c.beginPath(); c.arc(0, 0, r + Math.sin(b.t) * 2, 0, TAU); c.fill(); }
    }
    c.restore();
  }

  particles(c, g) {
    for (const p of g.parts) {
      const q = p.t / p.life;
      switch (p.kind) {
        case 'spark': c.strokeStyle = p.color; c.lineWidth = 4 * (1 - q); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 2, p.y - p.vy * 2); c.stroke(); break;
        case 'dust': c.fillStyle = `rgba(226,204,150,${0.5 * (1 - q)})`; c.beginPath(); c.arc(p.x, p.y, p.s * (0.6 + q), 0, TAU); c.fill(); break;
        case 'muzzle': c.save(); c.translate(p.x, p.y); c.scale(p.face, 1); c.fillStyle = '#ffb02e'; c.fillRect(-4, -9, 22 - p.t * 3, 18); c.fillStyle = '#fff7d0'; c.fillRect(-4, -5, 34 - p.t * 5, 10); c.restore(); break;
        case 'cap': c.save(); c.translate(p.x, p.y - 3); c.rotate(p.t * 0.5); c.fillStyle = '#1c1816'; c.fillRect(-6, -3, 12, 6); c.fillStyle = '#e8262c'; c.fillRect(-6, -3, 6, 6); c.restore(); break;
        case 'drop': c.fillStyle = `rgba(214,238,214,${0.9 * (1 - q)})`; c.fillRect(p.x, p.y, p.s, p.s * 1.6); break;
        case 'ember': c.fillStyle = `rgba(255,${190 - q * 140 | 0},40,${0.7 * (1 - q)})`; c.beginPath(); c.arc(p.x, p.y, p.s * (1 - q * 0.5), 0, TAU); c.fill(); break;
        case 'flame': c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(255,${200 - q * 170 | 0},${70 - q * 60 | 0},${0.5 * (1 - q)})`; c.beginPath(); c.arc(p.x, p.y, p.s * (0.7 + q * 1.5), 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over'; break;
        case 'boom': { const f = Math.min(8, Math.floor(q * 9)), s = 80 * p.s * 1.25; c.imageSmoothingEnabled = false; c.drawImage(img.xplo, f * 40, 0, 40, 40, p.x - s / 2, p.y - s / 2, s, s); c.imageSmoothingEnabled = true; break; }
        case 'ring': c.strokeStyle = `rgba(255,240,190,${1 - q})`; c.lineWidth = 10 * (1 - q); c.beginPath(); c.ellipse(p.x, p.y, p.r * q, p.r * q * 0.24, 0, 0, TAU); c.stroke(); break;
        case 'slash': c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.fillStyle = `rgba(214,190,255,${1 - q})`; c.beginPath(); c.ellipse(0, 0, 130, 9 * (1 - q), 0, 0, TAU); c.fill(); c.restore(); break;
      }
    }
  }

  motesDraw(c, g) {
    if (this.calm) return;
    const swamp = g.cam.x > 5600; c.fillStyle = swamp ? 'rgba(214,255,140,.65)' : 'rgba(255,246,206,.4)';
    for (const m of this.motes) { const x = g.cam.x + (((m.x + g.time * 0.3 * m.s - g.cam.x * 0.25) % (this.vw + 60)) + this.vw + 60) % (this.vw + 60) - 30, y = m.y + Math.sin(g.time * 0.02 + m.p) * 22; if (swamp && Math.sin(g.time * 0.05 + m.p * 2) < 0) continue; c.fillRect(x, y, m.s + 1, m.s + 1); }
  }

  numbers(c, g) {
    c.textAlign = 'center';
    for (const t of g.texts) { const q = t.t / 42; c.globalAlpha = 1 - q * q; c.font = `${t.big ? 32 : 21}px ${FONT}`; c.lineWidth = 5; c.strokeStyle = '#1b120a'; c.strokeText(t.s, t.x, t.y); c.fillStyle = t.heal ? '#8dff7a' : t.big ? '#ffd24a' : '#fff'; c.fillText(t.s, t.x, t.y); }
    c.globalAlpha = 1;
  }

  screenFx(c, g, { dim }) {
    const w = this.vw, h = this.vh;
    if (g.freeze > 0) { c.fillStyle = 'rgba(40,20,90,.34)'; c.fillRect(0, 0, w, h); }
    if (g.redFlash > 0) { const r = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.65); r.addColorStop(0, 'rgba(200,0,0,0)'); r.addColorStop(1, `rgba(200,0,0,${g.redFlash / 26})`); c.fillStyle = r; c.fillRect(0, 0, w, h); }
    if (g.flash > 0) { c.fillStyle = `rgba(255,250,225,${(g.flash / 16) * (this.calm ? 0.25 : 0.6)})`; c.fillRect(0, 0, w, h); }
    // An arrow back to anyone attacking from outside the frame.
    for (const e of g.enemies) if (!e.dead && !e.d.boss && (e.x < g.cam.x - 10 || e.x > g.cam.x + w + 10)) { const left = e.x < g.cam.x, x = left ? 16 : w - 16, y = Math.max(90, Math.min(h - 60, e.y - g.cam.y - 40)); c.fillStyle = 'rgba(232,38,44,.75)'; c.beginPath(); c.moveTo(x + (left ? -10 : 10), y); c.lineTo(x + (left ? 7 : -7), y - 11); c.lineTo(x + (left ? 7 : -7), y + 11); c.fill(); }
    if (dim) { c.fillStyle = `rgba(16,14,12,${dim})`; c.fillRect(0, 0, w, h); }
  }
}
