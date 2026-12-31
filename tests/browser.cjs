// End-to-end check in a real browser: node tests/browser.cjs [screenshot-dir]
// Needs Playwright on the machine. The game itself has no dependencies.
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', 'docs'), out = process.argv[2];
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', jpg: 'image/jpeg', woff2: 'font/woff2', mp3: 'audio/mpeg', json: 'application/json' };
const LIVE = 'https://game-uno-server.vercel.app', BOARD = 'https://scores.test'; const posted = [];
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (f.endsWith('/')) f += 'index.html'; fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[f.split('.').pop()] || 'text/plain' }); r.end(e ? '' : d); }); });

(async () => {
  await new Promise((ok) => server.listen(0, ok)); const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch(); const problems = [];
  const open = async (opts, url) => {
    const ctx = await browser.newContext(opts), p = await ctx.newPage();
    p.on('pageerror', (e) => problems.push(url + ' ' + e.message)); p.on('console', (m) => { if (m.type() === 'error') problems.push(url + ' ' + m.text()); });
    p.on('request', (r) => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url()) && !r.url().startsWith(LIVE + '/api/board')) problems.push('third-party request ' + r.url()); });
    await p.route(LIVE + '/**', (r) => r.fulfill({ json: { story: [], survival: [], plays: 0 }, headers: { 'access-control-allow-origin': '*' } })); // tests never touch the real scoreboard
    await p.goto(base + url); return p;
  };
  const snap = async (p, n) => { if (out) await p.screenshot({ path: path.join(out, n + '.png') }); };
  const fits = (p, n) => p.evaluate(() => [...document.querySelectorAll('.screen:not([hidden]) button, .screen:not([hidden]) a')].filter((b) => { const r = b.getBoundingClientRect(); return b.offsetParent && (r.left < -1 || r.right > innerWidth + 1); }).map((b) => b.textContent)).then((l) => assert.deepEqual(l, [], n + ' overflows sideways'));

  // Launcher offers both games.
  let p = await open({ viewport: { width: 1280, height: 720 } }, ''); await p.waitForTimeout(400); await snap(p, 'launcher');
  assert.equal(await p.locator('a[href="original/"]').count(), 1); await p.click('a[href="remastered/"]'); await p.waitForSelector('#screen-title:not([hidden])');
  await p.close();
  p = await open({ viewport: { width: 1280, height: 720 } }, 'original/'); await p.waitForTimeout(1500); await p.click('button.newGame'); await p.waitForTimeout(1500);
  const x0 = await p.evaluate(() => dude.sprite.position.x); await p.keyboard.down('ArrowRight'); await p.waitForTimeout(900); assert.ok(await p.evaluate(() => dude.sprite.position.x) > x0 + 60, 'original hero runs'); await p.close();

  // Keyboard-only run through the menus into a fight with each hero.
  p = await open({ viewport: { width: 1366, height: 768 } }, 'remastered/?debug'); await p.waitForSelector('#screen-title:not([hidden])');
  await p.keyboard.press('Enter'); await p.waitForSelector('#screen-select:not([hidden])'); await p.keyboard.press('ArrowRight'); await snap(p, 'select');
  assert.equal(await p.evaluate(() => LAH.save.hero), 'rex');
  assert.equal(await p.evaluate(() => LAH.song()), 'hall'); await p.keyboard.press('KeyT'); assert.equal(await p.evaluate(() => LAH.song()), 'toccata'); await p.keyboard.press('ArrowLeft'); assert.equal(await p.evaluate(() => LAH.song()), 'reaching'); await p.waitForResponse((r) => r.url().endsWith('reaching.mp3'), { timeout: 4000 }).catch(() => {}); await p.keyboard.press('ArrowRight'); assert.equal(await p.evaluate(() => LAH.song()), 'hall');
  await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  assert.equal(await p.evaluate(() => LAH.game.player.id), 'rex'); const x = await p.evaluate(() => LAH.game.player.x);
  await p.keyboard.down('KeyD'); await p.waitForTimeout(600); await p.keyboard.up('KeyD'); assert.ok(await p.evaluate(() => LAH.game.player.x) > x + 60, 'runs');
  await p.keyboard.press('KeyP'); await p.waitForSelector('#screen-pause:not([hidden])'); const t = await p.evaluate(() => LAH.game.time); await p.waitForTimeout(250); assert.equal(await p.evaluate(() => LAH.game.time), t, 'pause freezes the sim'); await snap(p, 'pause'); await p.keyboard.press('KeyP');
  for (const [hero, arena, steps] of [['bro', 3, 700], ['shade', 4, 800], ['bun', 6, 900], ['rex', 7, 800], ['dev', 7, 1300]]) { await p.evaluate(([h, a, n]) => { LAH.save.hero = h; LAH.play(a); const b = LAH.bot(); for (let i = 0; i < n && !LAH.game.over; i++) LAH.game.step(b(LAH.game)); }, [hero, arena, steps]); await p.waitForTimeout(350); await snap(p, `play-${hero}`); }
  await p.evaluate(() => { LAH.game.win(); }); await p.waitForSelector('#screen-win:not([hidden])'); await snap(p, 'win'); assert.equal(await p.evaluate(() => LAH.save.dev), true, 'the Dev unlocks');
  await p.evaluate(() => { LAH.play(2); const q = LAH.game.player; q.lives = 1; q.inv = 0; q.hp = 1; q.hurt(50, 0); }); await p.waitForSelector('#screen-over:not([hidden])', { timeout: 9000 }); await snap(p, 'over'); await p.click('#retry'); assert.equal(await p.evaluate(() => LAH.game.arenaIdx), 2);
  const fps = await p.evaluate(() => new Promise((ok) => { let n = 0; const s = performance.now(); const f = () => { n++; performance.now() - s < 1500 ? requestAnimationFrame(f) : ok(Math.round(n / 1.5)); }; f(); })); console.log('fps (software rendering)', fps); await p.close();

  // Scoreboard, against a stand-in for the service: post a score, see it, survive an outage.
  const boarded = async (opts, down) => {
    const ctx = await browser.newContext(opts), q = await ctx.newPage(); q.on('pageerror', (e) => problems.push('board ' + e.message)); let b = { story: Array.from({ length: 9 }, (_, i) => ({ name: 'CPU', score: 9e6 - i, hero: 'bun', difficulty: 'legend' })), survival: [], plays: 1234 };
    await q.route('**/js/config.js', async (r) => { const f = await r.fetch(); await r.fulfill({ response: f, body: (await f.text()).replace(/SCOREBOARD = '[^']*'/, `SCOREBOARD = '${BOARD}'`) }); });
    await q.route('**/remastered/?debug', async (r) => { const f = await r.fetch(); await r.fulfill({ response: f, body: (await f.text()).replace(/connect-src 'self'[^;]*/, `connect-src 'self' ${BOARD}`) }); });
    await q.route(BOARD + '/**', async (r) => { if (down) return r.abort(); const d = r.request().postDataJSON(); if (d) { posted.push(d); b = { ...b, story: [...b.story, { name: d.name, score: d.score, hero: d.hero, difficulty: d.difficulty }], rank: 10 }; } await r.fulfill({ json: b, headers: { 'access-control-allow-origin': '*' } }); });
    await q.goto(base + 'remastered/?debug'); await q.waitForSelector('#screen-title:not([hidden])'); return q;
  };
  p = await boarded({ viewport: { width: 1366, height: 768 } }); await p.evaluate(() => { LAH.save.hero = 'rex'; LAH.play(0); LAH.game.score = 4200; LAH.game.win(); }); await p.waitForSelector('#screen-win .post:not([hidden])'); await snap(p, 'post-score');
  await p.focus('#initials-win'); for (const k of ['ArrowUp', 'ArrowRight', 'ArrowDown']) await p.keyboard.press(k); assert.equal(await p.inputValue('#initials-win'), 'B9A'); await p.fill('#initials-win', 'zp'); await p.keyboard.press('Enter'); assert.equal(posted.length, 0); await p.fill('#initials-win', 'ztp'); await p.keyboard.press('Enter'); await p.waitForSelector('.boards .mine'); assert.equal(posted[0].name, 'ZTP'); assert.equal(posted[0].hero, 'rex'); await snap(p, 'board');
  await p.keyboard.press('Escape'); await p.waitForSelector('#screen-title:not([hidden])'); await p.close();
  p = await boarded(devices['iPhone 13']); await p.tap('[data-do=board]'); await p.waitForFunction(() => document.querySelectorAll('#board-story li').length === 9); await snap(p, 'board-phone'); await fits(p, 'board'); await p.close();
  p = await boarded({ viewport: { width: 1000, height: 700 } }, true); await p.click('[data-do=board]'); await p.waitForFunction(() => /answer/.test(document.querySelector('#board-note').textContent)); await p.close();

  // Workshop: build one of each, test-play them, and use them in the game.
  p = await open({ viewport: { width: 1366, height: 820 } }, 'workshop/'); await p.waitForTimeout(500); await p.click('#new'); await p.getByLabel('Name', { exact: true }).fill('Zed'); await p.getByLabel('Body').selectOption('rex'); await p.click('text=Punch >> nth=0'); await p.waitForTimeout(150); await snap(p, 'workshop-hero');
  await p.click('#test'); await p.waitForFunction(() => document.body.dataset.screen === 'play'); assert.equal(await p.locator('#h-name').textContent(), 'Zed');
  await p.goto(base + 'workshop/'); await p.waitForTimeout(400); await p.click('#tab-npcs'); await p.click('#new'); await p.waitForTimeout(150); await snap(p, 'workshop-npc'); await p.click('#test'); await p.waitForFunction(() => document.body.dataset.screen === 'play'); await p.waitForTimeout(400);
  await p.goto(base + 'workshop/'); await p.waitForTimeout(400); await p.click('#tab-levels'); await p.click('#new'); await p.click('[data-tool=platform]'); const m = await p.locator('#mapcv').boundingBox(), count = () => p.evaluate(() => JSON.parse(localStorage['last-action-hero.pack.v1']).levels['new-level'].platforms.length), n0 = await count();
  await p.mouse.move(m.x + 300, m.y + 200); await p.mouse.down(); await p.mouse.move(m.x + 440, m.y + 205, { steps: 4 }); await p.mouse.up(); assert.equal(await count(), n0 + 1); await p.locator('.group select').first().selectOption('new-npc'); await snap(p, 'workshop-level');
  await p.keyboard.press('Tab'); await p.click('#test'); await p.waitForFunction(() => document.body.dataset.screen === 'play'); await p.waitForTimeout(400); await p.goto(base + 'remastered/'); await p.waitForSelector('[data-do=levels]:not([hidden])'); await p.click('[data-do=story]'); await p.waitForTimeout(250); assert.equal(await p.locator('.hero').count(), 6); await snap(p, 'select-custom'); await p.close();
  p = await open({ ...devices['iPhone 13'], defaultBrowserType: undefined }, 'workshop/'); await p.waitForTimeout(400); await p.click('#new'); await p.waitForTimeout(200); await snap(p, 'workshop-phone'); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'workshop fits a phone'); await p.close();

  // Screens of every shape.
  for (const [n, o] of Object.entries({ 'phone-portrait': devices['iPhone 13'], 'phone-landscape': devices['iPhone 13 landscape'], 'small-phone': devices['iPhone SE'], tablet: devices['iPad Mini'], ultrawide: { viewport: { width: 2560, height: 1080 } }, tiny: { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true } })) {
    const { defaultBrowserType, ...opts } = o; p = await open(opts, 'remastered/?debug'); await p.waitForSelector('#screen-title:not([hidden])'); await p.waitForTimeout(250); await snap(p, n + '-title'); await fits(p, n + ' title');
    const press = (s) => (opts.hasTouch ? p.tap(s) : p.click(s)); await press('[data-do=story]'); await p.waitForTimeout(250); await snap(p, n + '-select'); await fits(p, n + ' select'); await press('[data-do=start]'); await p.waitForTimeout(500);
    if (opts.hasTouch) {
      const c = await p.locator('[data-act=jump]').boundingBox(), s = await p.locator('.stick').boundingBox(); assert.ok(c && c.width >= 44 && s, n + ' touch controls'); assert.ok(c.x + c.width <= opts.viewport.width && (await p.locator('.ring').boundingBox()).x + (await p.locator('.ring').boundingBox()).width <= (await p.locator('.pads').boundingBox()).x, n + ' controls fit');
      await p.locator('[data-act=jump]').dispatchEvent('pointerdown', { pointerId: 5, pointerType: 'touch' }); await p.waitForTimeout(120); assert.ok(await p.evaluate(() => LAH.game.player.vy < 0 || !LAH.game.player.grounded), n + ' jump button');
    }
    await p.evaluate(() => { const b = LAH.bot(); for (let i = 0; i < 420; i++) LAH.game.step(b(LAH.game)); }); await p.waitForTimeout(250); await snap(p, n + '-play'); await p.close();
  }
  await browser.close(); server.close(); assert.deepEqual([...new Set(problems)], []); console.log('browser checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
