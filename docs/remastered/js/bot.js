// A competent-ish player. Drives the title screen demo and the end-to-end tests.
export function makeBot(rng = Math.random) {
  let jumpHold = 0;
  return function think(g) {
    const p = g.player, press = new Set(), held = { jump: false, punch: false, shoot: false, dash: false, heavy: false };
    let x = 0, down = false;
    const foes = g.enemies.filter((e) => !e.dead && g.onScreen(e, 20)).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    const e = foes[0], boss = foes.find((f) => f.d.boss);
    if (jumpHold > 0) { jumpHold--; held.jump = true; }
    const jump = () => { press.add('jump'); jumpHold = 14; held.jump = true; };
    if (!e) {
      if (g.phase === 'travel') {
        const b = g.boat;
        if (g.level.arenas[g.arenaIdx].boat) { const dx = b.x - p.x; x = Math.abs(dx) > 30 ? Math.sign(dx) : 0; if (p.floor !== b && p.grounded && p.floor.oneWay && Math.abs(dx) < 200) { down = true; jump(); } else if (x && p.grounded && p.floor !== b && rng() < 0.08) jump(); }
        else { x = 1; if (rng() < 0.008) jump(); }
      }
    } else {
      const dx = e.x - p.x, dy = e.y - p.y, ad = Math.abs(dx);
      x = ad > 64 ? Math.sign(dx) : 0;
      if (!x && Math.sign(dx) !== p.face) x = Math.sign(dx) * 0.5;
      held.shoot = ad > 90 && Math.sign(dx) === p.face;
      if (ad < 110 && dy > -130 && dy < 60) { if (rng() < 0.3) press.add(rng() < 0.75 ? 'punch' : 'heavy'); }
      else if (dy < -90 && ad < 220 && rng() < 0.06) jump();
      if (dy > 90 && p.grounded && p.floor.oneWay && p.floor !== g.boat && rng() < 0.08) { down = true; jump(); }
      if (foes.some((f) => f.attacking && Math.abs(f.x - p.x) < 170) && rng() < 0.1) press.add('dash');
      if (p.meter >= 100 && (foes.length > 3 || boss)) press.add('special');
      if (boss) {
        const lane = g.lane && Math.abs(g.lane.y - (p.y - 40)) < 80;
        x = boss.st === 'tired' && Math.abs(boss.x - p.x) > 120 ? Math.sign(boss.x - p.x) : Math.abs(g.boat.x - p.x) > 60 ? Math.sign(g.boat.x - p.x) : 0;
        if (!x && p.face < 0) x = 0.5;
        held.shoot = p.face > 0;
        if ((boss.st === 'burn' || boss.st === 'bite' || lane) && rng() < 0.12) jump();
      }
      for (const f of g.foes) if (Math.abs(f.x - p.x) < 95 && Math.sign(f.x - p.x) === p.face && f.y > p.y - 120 && rng() < 0.35) press.add('punch');
      if (p.x > 6440 && Math.abs(p.x - g.boat.x) > 230 && !p.grounded) x = Math.sign(g.boat.x - p.x);
    }
    return { x, down, held, pressed: press };
  };
}
