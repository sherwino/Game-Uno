import { HEROES, ENEMIES, DIFFICULTY, WEAPONS, STORY } from './config.js';
import { LEVELS, loadContent } from './content.js';
import { Game } from './game.js';
import { makeBot } from './bot.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { loadArt, dressCustom, sheets, drawActor } from './sprites.js';
import * as audio from './audio.js';
import { SONGS, DIAL } from './songs.js';
import { online, getBoard, postScore, countPlay } from './online.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const KEY = 'last-action-hero.v1';
const STEP = 1000 / 60;

const save = Object.assign({ hero: 'bro', difficulty: 'bro', muted: false, dev: false, best: 0, wave: 0, rank: '' }, readSave());
function readSave() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } }
function writeSave() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode: progress just isn't kept */ } }
if (!DIFFICULTY[save.difficulty]) save.difficulty = 'bro';

const stage = $('#stage'), renderer = new Renderer($('#game')), input = new Input();
let game, demo = true, bot = makeBot(), paused = false, mode = 'story', level = STORY, only = null, screen = null, view = { vw: 1366, vh: 768 }, shoutTimer = 0, bannerTimer = 0, tuneTimer = 0, dial = null;

// ---- layout ----------------------------------------------------------------
function layout() { const r = stage.getBoundingClientRect(); view = renderer.resize(r.width, r.height); if (game) game.resize(view.vw, view.vh); }
new ResizeObserver(layout).observe(stage);

// ---- screens ---------------------------------------------------------------
function show(name) {
  screen = name; document.body.dataset.screen = name || 'play';
  for (const s of $$('.screen')) s.hidden = s.id !== 'screen-' + name;
  input.enabled = !name; input.clear();
  if (name) { const s = $('#screen-' + name), f = s.querySelector('[data-first]:not([disabled])') || s.querySelector('button:not([disabled])'); s.scrollTop = 0; if (f) f.focus({ preventScroll: true }); }
}

function startDemo() {
  demo = true; paused = false; bot = makeBot();
  const ids = ['bro', 'rex', 'shade', 'bun'];
  game = new Game({ mode: 'survival', hero: ids[Math.floor(Math.random() * ids.length)], difficulty: 'chill', viewW: view.vw, viewH: view.vh });
  audio.music('menu'); show('title'); refreshTitle();
}

function play(arena = 0) {
  demo = false; paused = false;
  game = new Game({ mode, level, only, hero: save.hero, difficulty: save.difficulty, arena, viewW: view.vw, viewH: view.vh, onEvent, sfx: audio.sfx });
  show(null); hudReset(); tuneIn(); hud(true); countPlay();
  banner(mode === 'survival' ? 'Come At Me Bro' : level.arenas[arena].name, mode === 'survival' ? 'Survive as long as you can' : 'Clear every wave to move on');
}

function setPaused(on) {
  if (demo || !game || game.over || screen === 'over' || screen === 'win' || paused === on) return;
  paused = on; show(on ? 'pause' : null); audio.suspend(on && !save.muted);
}

function onEvent(type, d) {
  switch (type) {
    case 'shout': shout(d); break;
    case 'arena': banner(d.name, d.boss ? 'Something is behind the waterfall' : ''); if (d.boss) audio.music('boss'); else tuneIn(true); $('#go').hidden = true; $('#boss').hidden = !d.boss; break;
    case 'wave': $('#wave').textContent = mode === 'survival' ? `Wave ${d.wave}` : `Wave ${d.wave}/${d.of}`; break;
    case 'cleared': $('#wave').textContent = ''; $('#go').hidden = false; $('#go b').textContent = d.next && d.next.boat ? 'GET TO THE BOAT' : 'GO'; break;
    case 'sail': $('#go').hidden = true; break;
    case 'bossdown': audio.music(null); $('#boss').hidden = true; break;
    case 'gameover': audio.music(null); setTimeout(() => finish(d, false), 500); break;
    case 'win': finish(d, true); break;
    case 'ready': shout('SPECIAL READY'); break;
  }
}

function finish(d, won) {
  if (demo) return;
  const best = d.score > save.best; if (best) save.best = d.score;
  if (mode === 'survival') save.wave = Math.max(save.wave, d.wave);
  let unlocked = false; if (won) { unlocked = !save.dev; save.dev = true; if (!save.rank || 'SABCD'.indexOf(d.rank) < 'SABCD'.indexOf(save.rank)) save.rank = d.rank; }
  writeSave();
  const time = `${Math.floor(d.steps / 3600)}:${String(Math.floor(d.steps / 60) % 60).padStart(2, '0')}`;
  const rows = [['Score', d.score.toLocaleString() + (best ? ' (best yet)' : '')], ['Knocked out', d.kills], ['Best combo', d.combo], ['Time', time]];
  if (mode === 'survival') rows.unshift(['Wave reached', d.wave]);
  const dl = $(won ? '#win-stats' : '#over-stats'); dl.replaceChildren(...rows.map(([k, v]) => { const r = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; r.append(a, b); return r; }));
  if (won) { $('#rank').textContent = d.rank; $('#unlock').hidden = !unlocked; audio.music('menu'); audio.sfx('clear'); }
  else $('#retry').textContent = mode === 'survival' ? 'Run it back' : 'Continue from here';
  $('#go').hidden = true; show(won ? 'win' : 'over'); offerPost(d, won);
}

// ---- scoreboard --------------------------------------------------------------
let posting = null;
// Only the standard game counts: no custom heroes, NPCs or levels.
async function offerPost(d, won) {
  for (const f of $$('.post')) f.hidden = true; posting = null;
  if (!online() || only || level !== STORY || HEROES[save.hero].custom || d.score < 1) return;
  const entry = { mode, hero: save.hero, difficulty: save.difficulty, score: d.score, kills: d.kills, steps: d.steps, wave: d.wave || 0 }, at = game;
  try {
    const list = (await getBoard())[mode]; if (game !== at || !['win', 'over'].includes(screen) || (list.length >= 10 && d.score <= list[9].score)) return;
    const f = $(`#screen-${won ? 'win' : 'over'} .post`); posting = entry; f.hidden = false; f.querySelector('p').textContent = ''; f.querySelector('input').value = save.initials || ''; f.querySelector('button').disabled = false;
  } catch { /* offline: nothing to offer */ }
}
for (const f of $$('.post')) f.addEventListener('submit', async (e) => {
  e.preventDefault(); const i = f.querySelector('input'), b = f.querySelector('button'), p = f.querySelector('p'), name = i.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!posting || b.disabled) return; if (name.length !== 3) { p.textContent = 'Three letters or numbers, arcade rules.'; i.focus(); return; }
  b.disabled = true; p.textContent = 'Posting';
  try { const m = posting.mode, r = await postScore({ ...posting, name }); posting = null; save.initials = name; writeSave(); f.hidden = true; audio.sfx('power'); drawBoard(r, r.rank && { mode: m, rank: r.rank }); show('board'); } catch (x) { b.disabled = false; p.textContent = x.message === 'name' ? 'Pick different initials.' : 'The scoreboard didn\'t answer. Try again in a minute.'; }
});
function drawBoard(d, mine) {
  $('#board-note').textContent = d.plays ? `${d.plays.toLocaleString()} fights started so far` : mine ? `You're number ${mine.rank}` : '';
  for (const m of ['story', 'survival']) $('#board-' + m).replaceChildren(...(d[m].length ? d[m].map((s, i) => {
    const li = document.createElement('li'), put = (t, x) => { const n = document.createElement(t); n.textContent = x; li.append(n); };
    put('span', i + 1); put('b', s.name); put('small', [HEROES[s.hero] ? HEROES[s.hero].name : s.hero, DIFFICULTY[s.difficulty] ? DIFFICULTY[s.difficulty].name : '', s.wave ? `wave ${s.wave}` : ''].filter(Boolean).join(', ')); put('span', Number(s.score).toLocaleString());
    if (mine && mine.mode === m && mine.rank === i + 1) li.className = 'mine'; return li;
  }) : [Object.assign(document.createElement('li'), { textContent: '', className: 'none' })]));
  for (const li of $$('.boards .none')) { const t = document.createElement('small'); t.textContent = 'Nobody yet. Go and be first.'; t.style.gridColumn = '1 / -1'; li.append(t); }
}
async function openBoard() {
  show('board'); for (const o of $$('.boards ol')) o.replaceChildren(); $('#board-note').textContent = 'Loading';
  try { drawBoard(await getBoard()); } catch { $('#board-note').textContent = 'The scoreboard didn\'t answer. Try again in a minute.'; }
}
// Arcade-style entry for arrows and gamepads: up and down change the letter, left and right move.
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
function spell(dx, dy) {
  const i = document.activeElement; if (!i || i.tagName !== 'INPUT') return false;
  const v = i.value.toUpperCase().padEnd(3, 'A').slice(0, 3).split(''), at = Math.max(0, Math.min(2, (+i.dataset.at || 0) + dx));
  if (dx && at === (+i.dataset.at || 0)) { i.dataset.at = 0; return false; }
  if (dy) v[at] = ABC[(ABC.indexOf(v[at]) - dy + 36) % 36];
  i.value = v.join(''); i.dataset.at = at; i.setSelectionRange(at, at + 1); audio.sfx('move'); return true;
}

// ---- HUD ------------------------------------------------------------------
const H = {}; let hudLast = {};
function hudReset() { hudLast = {}; $('#go').hidden = true; $('#boss').hidden = true; $('#wave').textContent = ''; $('#shout').textContent = ''; for (const id of ['hp', 'meter', 'lives', 'score', 'combo', 'mult', 'weapon', 'bosshp', 'name']) H[id] = $('#h-' + id); H.name.textContent = HEROES[save.hero].name; portrait($('#h-face'), save.hero); $('#b-special').title = HEROES[save.hero].specialName; }
const set = (k, v, fn) => { if (hudLast[k] !== v) { hudLast[k] = v; fn(v); } };
function hud() {
  const p = game.player;
  set('hp', Math.ceil(p.hp / p.maxHp * 100), (v) => { H.hp.style.transform = `scaleX(${v / 100})`; H.hp.parentElement.classList.toggle('low', v < 30); });
  set('meter', Math.floor(p.meter), (v) => { H.meter.style.transform = `scaleX(${v / 100})`; document.body.classList.toggle('charged', v >= 100); });
  set('lives', p.lives, (v) => { H.lives.textContent = `x${v}`; });
  set('score', Math.round(game.score), (v) => { H.score.textContent = v.toLocaleString(); });
  set('combo', game.combo, (v) => { const c = H.combo.parentElement; c.classList.toggle('on', v > 2); H.combo.textContent = v; if (v > 2) { c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); } });
  set('mult', game.mult, (v) => { H.mult.textContent = v > 1 ? `score x${v}` : 'hits'; });
  set('weapon', p.weapon ? `${WEAPONS[p.weapon].name} ${p.ammo}` : '', (v) => { H.weapon.textContent = v; });
  if (game.boss) set('boss', Math.max(0, Math.ceil(game.boss.hp / game.boss.maxHp * 200)), (v) => { H.bosshp.style.transform = `scaleX(${v / 200})`; });
}
function shout(s) { const e = $('#shout'); e.textContent = s; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); clearTimeout(shoutTimer); shoutTimer = setTimeout(() => { e.textContent = ''; }, 1100); }
function banner(t, sub) { const e = $('#banner'); e.querySelector('b').textContent = t; e.querySelector('span').textContent = sub || ''; e.classList.remove('in'); void e.offsetWidth; e.classList.add('in'); clearTimeout(bannerTimer); bannerTimer = setTimeout(() => e.classList.remove('in'), 2600); }

function portrait(cv, id) { const d = HEROES[id], base = d.base || id, c = cv.getContext('2d'), s = { bro: 1.5, rex: 1.05, shade: 1.25, bun: 1.05, dev: 1.35 }[base] / (d.size || 1), top = { bro: 46, rex: 61, shade: 59, bun: 72, dev: 60 }[base]; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 64, 64); c.translate(base === 'rex' ? 22 : 32, 4 + top * s * sheets[id].scale); drawActor(c, id, { scale: s }); }

// ---- radio -----------------------------------------------------------------
// Picking a hero puts their song on. Turning the dial keeps your choice until you change hero.
const station = () => dial || HEROES[save.hero].song;
function tuneIn(quiet) {
  const s = SONGS[station()]; audio.music(station());
  for (const e of $$('[data-song]')) if (e.textContent !== s.title) e.textContent = s.title;
  for (const e of $$('[data-by]')) if (e.textContent !== s.by) e.textContent = s.by;
  if (!quiet) { const e = $('#tune'); e.classList.add('in'); clearTimeout(tuneTimer); tuneTimer = setTimeout(() => e.classList.remove('in'), 4200); }
}
function turnDial(by) {
  dial = DIAL[(DIAL.indexOf(station()) + by + DIAL.length) % DIAL.length];
  if (paused) audio.suspend(false); // so you can hear what you're choosing
  audio.sfx('static'); tuneIn();
}

// ---- hero select -------------------------------------------------------------
const cards = {};
function buildSelect() {
  const wrap = $('#heroes');
  for (const [id, d] of Object.entries(HEROES)) {
    const b = document.createElement('button'); b.className = 'hero'; b.type = 'button'; b.dataset.hero = id; b.setAttribute('role', 'radio');
    const cv = document.createElement('canvas'); cv.width = 180; cv.height = 170; const n = document.createElement('b'); n.textContent = d.name; b.append(cv, n); wrap.append(b);
    b.addEventListener('click', () => { if (b.getAttribute('aria-disabled') === 'true') { audio.sfx('tick'); describe(id); return; } if (save.hero === id && matchMedia('(hover:hover)').matches && b.dataset.armed) { play(); return; } pick(id); });
    if (d.custom) b.classList.add('custom');
    b.addEventListener('focus', () => { if (b.getAttribute('aria-disabled') !== 'true') pick(id, true); else describe(id); });
    cards[id] = { b, cv, c: cv.getContext('2d'), t: 0 };
  }
}
function pick(id, quiet) { const was = save.hero; save.hero = id; if (was !== id) { dial = null; audio.sfx('static'); } tuneIn(true); writeSave(); if (was !== id || !quiet) audio.sfx('click'); for (const k in cards) { cards[k].b.setAttribute('aria-checked', String(k === id)); if (k === id) { setTimeout(() => { cards[k].b.dataset.armed = '1'; }, 250); cards[k].t = 0; } else delete cards[k].b.dataset.armed; } describe(id); }
function describe(id) {
  const d = HEROES[id], locked = d.locked && !save.dev;
  $('#d-name').textContent = locked ? '???' : d.name; $('#d-tag').textContent = locked ? 'Finish the story to unlock.' : d.tag;
  $('#d-special').textContent = locked ? '' : `${d.specialName}: ${d.specialText}`;
  ['power', 'speed', 'tough'].forEach((k, i) => { const v = locked ? 0 : [d.stats[2], d.stats[1], d.stats[0]][i]; $('#s-' + k).style.transform = `scaleX(${v / 5})`; $('#s-' + k).parentElement.setAttribute('aria-label', `${v} of 5`); });
}
function openSelect(m, l = STORY) { mode = m; level = l; only = null; $('#select-mode').textContent = m === 'survival' ? 'Come At Me Bro' : l.name; for (const id in cards) { const locked = HEROES[id].locked && !save.dev; cards[id].b.setAttribute('aria-disabled', String(!!locked)); cards[id].b.querySelector('b').textContent = locked ? 'Locked' : HEROES[id].name; } show('select'); pick(save.hero, true); cards[save.hero].b.focus({ preventScroll: true }); syncDifficulty(); }
function buildLevels() {
  const all = Object.values(LEVELS).filter((l) => l.arenas.length); $('[data-do=levels]').hidden = !all.length;
  $('#level-list').replaceChildren(...all.map((l) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = l.name; b.addEventListener('click', () => openSelect('story', l)); return b; }));
}
// The Workshop opens the game with ?test=hero|npc|level&id=... to try something straight away.
function testDrive() {
  const q = new URLSearchParams(location.search), kind = q.get('test'), id = 'my-' + q.get('id'); if (!kind) return;
  mode = 'story'; level = STORY; only = null;
  if (kind === 'hero' && HEROES[id]) { save.hero = id; mode = 'survival'; } else if (kind === 'npc' && ENEMIES[id]) { mode = 'survival'; only = id; } else if (kind === 'level' && LEVELS[id] && LEVELS[id].arenas.length) level = LEVELS[id]; else return;
  play();
}
function drawCards() {
  const demoAnims = ['idle', 'run', 'punch', 'punch2', 'kick', 'run', 'jump', 'heavy', 'win'];
  for (const id in cards) {
    const k = cards[id], on = save.hero === id, c = k.c, locked = HEROES[id].locked && !save.dev; k.t++;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 180, 170); c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.ellipse(90, 154, 38, 6, 0, 0, 7); c.fill();
    const a = on ? demoAnims[Math.floor(k.t / 45) % demoAnims.length] : 'idle', at = k.t % 45, up = a === 'jump' ? Math.sin(at / 45 * Math.PI) * 34 : 0;
    c.translate(90, 154 - up); if (locked) c.filter = 'brightness(0)';
    drawActor(c, id, { anim: a, at: ['punch', 'punch2', 'kick', 'heavy'].includes(a) ? at % 23 : a === 'idle' ? tick : at, run: k.t * 0.22, scale: on ? 1.2 : 1, vy: a === 'jump' ? at / 3 - 7 : 0 }); c.filter = 'none';
  }
}

// ---- menus ---------------------------------------------------------------
function refreshTitle() { const bits = []; if (save.best) bits.push(`Best ${save.best.toLocaleString()}`); if (save.rank) bits.push(`Rank ${save.rank}`); if (save.wave) bits.push(`Wave ${save.wave}`); $('#records').textContent = bits.join('   '); }
function syncDifficulty() { for (const b of $$('[data-diff]')) b.setAttribute('aria-checked', String(b.dataset.diff === save.difficulty)); }
function syncMute() { for (const b of $$('[data-mute]')) { b.setAttribute('aria-pressed', String(save.muted)); b.textContent = save.muted ? 'Sound: off' : 'Sound: on'; } }
const actions = {
  story: () => openSelect('story'), survival: () => openSelect('survival'), help: () => show('help'), title: () => { if (demo) { show('title'); audio.music('menu'); } else { audio.suspend(false); startDemo(); } },
  start: () => play(), resume: () => setPaused(false), pause: () => setPaused(true),
  restart: () => { const a = game.arenaIdx; audio.suspend(false); play(mode === 'story' ? a : 0); },
  retry: () => { game.retry(); show(null); hudReset(); tuneIn(); }, again: () => openSelect(mode, level),
  levels: () => show('levels'), board: openBoard, tune: () => turnDial(1), tuneback: () => turnDial(-1),
  mute: () => { save.muted = !save.muted; writeSave(); audio.setMuted(save.muted); syncMute(); },
};
document.addEventListener('click', (e) => {
  audio.unlock(); const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.do) { audio.sfx('click'); actions[b.dataset.do](); }
  if (b.dataset.diff) { save.difficulty = b.dataset.diff; writeSave(); syncDifficulty(); audio.sfx('click'); }
});
addEventListener('pointerdown', () => audio.unlock()); addEventListener('keydown', () => audio.unlock());
addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') document.body.classList.add('touch'); });
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

// Arrow keys and the pad move between menu buttons by where they sit on screen.
function moveFocus(dx, dy) {
  if (spell(dx, dy)) return;
  const s = screen && $('#screen-' + screen); if (!s) return;
  const list = [...s.querySelectorAll('button, a[href], input')].filter((b) => !b.disabled && b.offsetParent), cur = document.activeElement;
  if (!list.includes(cur)) { if (list[0]) list[0].focus(); return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best = null, score = 1e9;
  for (const b of list) if (b !== cur) { const r = b.getBoundingClientRect(), x = r.left + r.width / 2 - ax, y = r.top + r.height / 2 - ay, along = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx); if (along > 6 && along + off * 2.2 < score) { score = along + off * 2.2; best = b; } }
  if (best) { best.focus(); audio.sfx('move'); }
}
addEventListener('keydown', (e) => {
  if (!screen) return; const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (d) { e.preventDefault(); moveFocus(...d); } else if (e.code === 'KeyZ' && document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.click();
  else if (screen === 'select' && e.key === 'Enter' && document.activeElement.classList.contains('hero') && document.activeElement.getAttribute('aria-disabled') !== 'true') { e.preventDefault(); play(); }
});
function padMenu() { if (!screen) return; for (const k of input.padEdges) { if (k === 'left' || k === 'b14') moveFocus(-1, 0); else if (k === 'right' || k === 'b15') moveFocus(1, 0); else if (k === 'up' || k === 'b12') moveFocus(0, -1); else if (k === 'down' || k === 'b13') moveFocus(0, 1); else if (k === 'b0' && document.activeElement && document.activeElement.click) { audio.unlock(); if (document.activeElement.form) { document.activeElement.form.requestSubmit(); return; } const h = document.activeElement.classList.contains('hero'); if (h && document.activeElement.getAttribute('aria-disabled') !== 'true') play(); else document.activeElement.click(); return; } } }

input.onPause = () => { if (['help', 'select', 'levels', 'board'].includes(screen)) { audio.sfx('click'); show('title'); audio.music('menu'); } else setPaused(!paused); };
input.onTune = () => { if (screen === 'select' || screen === 'pause' || (!screen && !demo)) turnDial(1); };
input.onTouch = () => audio.unlock();
input.bindTouch($('#touch'));
document.addEventListener('visibilitychange', () => { if (document.hidden) { setPaused(true); audio.suspend(true); } else if (!paused) audio.suspend(false); });
addEventListener('blur', () => setPaused(true));

// ---- loop: fixed 60 Hz simulation, render as fast as the display allows -----
let last = 0, acc = 0, tick = 0;
function loop(now) {
  requestAnimationFrame(loop);
  acc += Math.min(100, now - last); last = now;
  input.pollPad(); padMenu();
  if (!paused && game) {
    let n = 0;
    while (acc >= STEP && n < 5) { acc -= STEP; n++; tick++; game.step(demo ? bot(game) : screen ? { x: 0, down: false, held: {}, pressed: new Set() } : input.read()); if (demo && game.over) { startDemoQuiet(); } }
    if (n === 5) acc = 0;
    if (n || !renderer.once) { renderer.once = true; renderer.draw(game, { dim: demo ? 0.35 : 0 }); if (!demo) hud(); }
  } else acc = 0;
  if (screen === 'select') drawCards();
}
function startDemoQuiet() { game = new Game({ mode: 'survival', hero: ['bro', 'rex', 'shade', 'bun'][tick % 4], difficulty: 'chill', viewW: view.vw, viewH: view.vh }); }

$('[data-do=board]').hidden = !online();
audio.setMuted(save.muted); syncMute(); syncDifficulty(); layout();
Promise.all([loadArt((p) => { $('#load').style.transform = `scaleX(${p})`; }), document.fonts ? document.fonts.load('20px "Permanent Marker"').catch(() => {}) : null, loadContent()])
  .then(() => { dressCustom(HEROES, ENEMIES); if (!HEROES[save.hero] || (HEROES[save.hero].locked && !save.dev)) save.hero = 'bro'; buildSelect(); buildLevels(); startDemo(); testDrive(); last = performance.now(); requestAnimationFrame(loop); if (new URLSearchParams(location.search).has('debug')) window.LAH = { get game() { return game; }, save, play: (a, m = 'story') => { mode = m; level = STORY; only = null; play(a); }, view: () => view, bot: () => makeBot(), song: () => audio.playing() }; })
  .catch((e) => { $('#loading p').textContent = 'The art didn\'t load. Check your connection and refresh.'; console.error(e); });
