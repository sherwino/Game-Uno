// Run with: node --test tests/*.mjs    (no dependencies)
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, seeded } from '../docs/remastered/js/game.js';
import { makeBot } from '../docs/remastered/js/bot.js';
import { HEROES, ARENAS, ENEMIES, WORLD } from '../docs/remastered/js/config.js';
import { Enemy } from '../docs/remastered/js/enemies.js';

const idle = (o = {}) => ({ x: 0, down: false, held: {}, pressed: new Set(), ...o });
const run = (g, n, o) => { for (let i = 0; i < n; i++) g.step(idle(o)); };
const quiet = (hero = 'bro', o = {}) => { const g = new Game({ hero, seed: 1, ...o }); run(g, 120); g.player.inv = 0; return g; };
const put = (g, type, dx, y = g.player.y) => { const e = new Enemy(g, type, g.player.x + dx, y); e.cd = 9999; g.enemies.push(e); return e; };

for (const [hero, d] of Object.entries(HEROES)) {
  test(`${hero}: runs, multi-jumps, punches, shoots and fires a special`, () => {
    const g = quiet(hero), p = g.player;
    assert.equal(p.maxHp, d.hp);
    const x = p.x; run(g, 15, { x: 1 }); assert.ok(p.x > x + 30);
    run(g, 30);
    let jumps = 0;
    for (let i = 0; i < 5; i++) { const vy = p.vy; g.step(idle({ pressed: new Set(['jump']), held: { jump: true } })); if (p.vy < vy - 1) jumps++; run(g, 7, { held: { jump: true } }); }
    assert.equal(jumps, d.jumps);
    run(g, 120);
    const e = put(g, 'bro', 60); p.face = 1; const hp = e.hp;
    g.step(idle({ pressed: new Set(['punch']) })); run(g, 12); assert.ok(e.hp < hp, 'punch lands');
    g.enemies = []; const far = put(g, 'big', 420); const fhp = far.hp;
    p.face = 1; run(g, 40, { held: { shoot: true } }); assert.ok(far.hp < fhp, 'shot lands');
    p.meter = 100; g.step(idle({ pressed: new Set(['special']) }));
    assert.equal(p.meter, 0); const after = far.hp; p.face = 1; run(g, 130, { x: p.def.special === 'supersize' ? 1 : 0 });
    assert.ok(far.dead || far.hp < after, 'special does damage');
  });
}

test('heroes land on, and drop through, the hand-drawn platforms', () => {
  const g = quiet(); const p = g.player; g.arena = ARENAS[2]; g.phase = 'travel'; g.arenaIdx = 3; g.cam.x = 2900; p.x = 3500; p.y = 380; p.vy = 0; p.floor = null;
  run(g, 30); assert.equal(p.y, 430);
  g.step(idle({ down: true, pressed: new Set(['jump']) })); run(g, 60); assert.equal(p.y, WORLD.ground);
});

test('punching a projectile returns it', () => {
  const g = quiet(); const p = g.player; p.face = 1;
  g.hostile({ x: p.x + 70, y: p.y - 60, a: Math.PI, speed: 1, kind: 'marker', dmg: 9 });
  g.step(idle({ pressed: new Set(['punch']) })); run(g, 8);
  assert.equal(g.foes.length, 0); assert.ok(g.bullets.some((b) => b.kind === 'marker')); assert.equal(p.hp, p.maxHp);
});

test('fries heal and charge; capsules arm; ammo runs out', () => {
  const g = quiet(); const p = g.player; p.hp = 40;
  g.item('fries', p.x, p.y); run(g, 40); assert.ok(p.hp > 55 && p.meter > 0);
  p.giveWeapon('spread'); p.ammo = 1; g.step(idle({ held: { shoot: true } })); assert.equal(g.bullets.length, 5); assert.equal(p.weapon, null);
});

test('running out of lives ends the game, and continue restarts the same arena', () => {
  const ev = []; const g = quiet('bro', { arena: 2, onEvent: (t) => ev.push(t) }); const p = g.player;
  for (let i = 0; i < 3; i++) { p.inv = 0; p.hp = 1; p.hurt(50, p.x + 10); run(g, 400); }
  assert.ok(ev.includes('gameover')); assert.equal(p.lives, 0);
  g.retry(); assert.equal(p.lives, 3); assert.equal(g.arenaIdx, 2); assert.equal(g.over, false);
});

test('water bites but never traps the hero', () => {
  const g = quiet('bro', { arena: 5 }); const p = g.player; g.boat.state = 'sailing'; g.boat.x = 7400; g.cam.x = 6800; p.x = 7000; p.y = 700; p.floor = null; p.inv = 0;
  run(g, 14); assert.ok(p.hp < p.maxHp); let top = 999; for (let i = 0; i < 40; i++) { g.step(idle()); top = Math.min(top, p.y); } assert.ok(top < 560);
});

for (const [hero, seed] of [['bro', 11], ['rex', 12], ['shade', 13], ['bun', 14], ['dev', 15]]) {
  test(`${hero}: the whole story can be finished`, () => {
    const events = []; const g = new Game({ hero, seed, difficulty: 'chill', onEvent: (t, d) => events.push([t, d]) });
    const bot = makeBot(seeded(seed)); let steps = 0;
    while (!g.won && steps < 60 * 60 * 40) {
      if (g.over) g.retry();
      g.step(bot(g)); steps++;
      const p = g.player; assert.ok(Number.isFinite(p.x + p.y + p.vx + p.vy + g.score), 'state stays finite');
      assert.ok(p.x >= 0 && p.x <= WORLD.w && p.y < WORLD.h + 60, `in bounds ${p.x},${p.y}`);
    }
    assert.ok(g.won, `stuck in arena ${g.arenaIdx} ${g.phase} wave ${g.waveIdx} enemies ${g.enemies.map((e) => e.type + '@' + Math.round(e.x) + ',' + Math.round(e.y)).join(' ')}`);
    assert.equal(events.filter(([t]) => t === 'arena').length - g.continues >= 0, true);
    console.log(`# ${hero}: ${(g.stepsPlayed / 3600).toFixed(1)} min, continues ${g.continues}, kills ${g.kills}, combo ${g.maxCombo}, rank ${g.summary().rank}`);
  });
}

test('survival escalates', () => {
  const g = new Game({ mode: 'survival', seed: 5, difficulty: 'chill' }); const bot = makeBot(seeded(5));
  for (let i = 0; i < 60 * 60 * 5 && !g.over; i++) g.step(bot(g));
  assert.ok(g.wave >= 3, `wave ${g.wave}`); console.log('# survival wave', g.wave, 'over', g.over);
});

test('every wave uses a real enemy type', () => { for (const a of ARENAS) for (const v of a.waves) for (const s of v) assert.ok(ENEMIES[s.type] && s.n > 0); });

test('a retry in the boat section puts the hero back on the boat', () => {
  for (const arena of [5, 6, 7]) { const g = new Game({ arena, seed: 3 }); run(g, 90); assert.equal(g.player.floor, g.boat); run(g, 60); assert.equal(g.boat.state, 'sailing'); }
});

test('no seed soft-locks any hero on any difficulty', () => {
  for (const difficulty of ['chill', 'bro', 'legend']) for (const hero of Object.keys(HEROES)) for (let seed = 1; seed <= 12; seed++) {
    const g = new Game({ hero, difficulty, seed }), bot = makeBot(seeded(seed)); let n = 0;
    while (!g.won && n++ < 60 * 60 * 15) { if (g.over) g.retry(); g.step(bot(g)); }
    assert.ok(g.won, `${difficulty}/${hero}/${seed} stuck in arena ${g.arenaIdx} (${g.phase}) at ${Math.round(g.player.x)},${Math.round(g.player.y)}`);
  }
});
