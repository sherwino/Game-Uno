import { HEROES, ENEMIES, STORY, WEAPONS, WORLD, BOAT, ARENAS } from '../remastered/js/config.js';
import { loadArt, sheets, tintedSheet, drawActor, img } from '../remastered/js/sprites.js';
import { SONGS } from '../remastered/js/songs.js';
import * as C from '../remastered/js/content.js';

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const { data, ...rest } = props, n = Object.assign(document.createElement(tag), rest); if (data) Object.assign(n.dataset, data); n.append(...kids.filter((k) => k !== null)); return n; };
const clone = (o) => JSON.parse(JSON.stringify(o));
let pack = C.readPack(), tab = 'heroes', id = null, anim = 'idle', tick = 0, sheetKey = '', tool = 'select', sel = null, drag = null, timer = 0, npcBuiltins = Object.keys(ENEMIES);

const START = {
  heroes: () => ({ name: 'New hero', tag: 'Fresh off the drawing board.', base: 'bro', tint: { hue: 90, sat: 1, light: 1 }, hp: 100, speed: 6.4, jump: 18.5, jumps: 2, melee: 1, defense: 1, size: 1, shot: { kind: 'marker', dmg: 9, speed: 16, cd: 11, blast: 0, twin: false }, special: 'supersize' }),
  npcs: () => ({ name: 'New NPC', ai: 'bro', look: 'dev', tint: { hue: 0, sat: 1, light: 1 }, hp: 40, speed: 4.4, power: 1, pace: 1, size: 1, score: 120 }),
  // Starts from the first two story areas, which is quicker to learn from than a blank map.
  levels: () => ({ name: 'New level', platforms: clone(STORY.platforms), rafts: clone(STORY.rafts), fries: clone(STORY.fries), arenas: ARENAS.slice(0, 2).map((a) => clone(a)) }),
};
const cur = () => pack[tab][id];

function save(msg = 'Saved') { const ok = C.writePack(pack); say(ok ? msg : 'This browser is blocking storage. Export to keep your work.'); if (tab === 'levels') problems(); }
function say(s) { $('#status').textContent = s; clearTimeout(timer); timer = setTimeout(() => { $('#status').textContent = ''; }, 2600); }
function add(item) { let k = C.slug(item.name), n = 2; while (pack[tab][k] || (tab === 'npcs' && npcBuiltins.includes(k))) k = `${C.slug(item.name)}-${n++}`; pack[tab][k] = item; id = k; sel = null; save('Created'); refresh(); }

function refresh() {
  const keys = Object.keys(pack[tab]); if (!pack[tab][id]) id = keys[0] || null;
  $('#pick').replaceChildren(...(keys.length ? keys.map((k) => el('option', { value: k, textContent: pack[tab][k].name || k, selected: k === id })) : [el('option', { textContent: 'Nothing yet', value: '' })]));
  for (const b of ['copy', 'del', 'test']) $('#' + b).disabled = !id;
  for (const t of document.querySelectorAll('[data-tab]')) t.setAttribute('aria-selected', String(t.dataset.tab === tab));
  const map = tab === 'levels'; $('#map').hidden = !map || !id; $('#preview').hidden = map; $('#anims').hidden = map; $('main').classList.toggle('wide', map);
  $('#form').replaceChildren(); if (!id) { $('#form').append(el('p', { className: 'hint', textContent: `Press New to make your first ${{ heroes: 'hero', npcs: 'NPC', levels: 'level' }[tab]}.` })); return; }
  ({ heroes: heroForm, npcs: npcForm, levels: levelForm })[tab](); sheetKey = ''; animButtons(); if (map) { drawMap(); problems(); }
}

// ---- form pieces ---------------------------------------------------------------
const uid = (() => { let n = 0; return () => 'f' + ++n; })();
function row(label, input, out) { input.id = uid(); return el('div', { className: 'row' }, el('label', { htmlFor: input.id, textContent: label }), input, out || null); }
function slider(label, obj, key, [lo, hi, d], step) {
  if (typeof obj[key] !== 'number') obj[key] = d; const st = step || (hi - lo > 20 ? 1 : hi - lo > 5 ? 0.1 : 0.05), show = () => String(Math.round(obj[key] * 100) / 100), o = el('output', { textContent: show() }), i = el('input', { type: 'range', min: lo, max: hi, step: st }); i.value = obj[key];
  i.addEventListener('input', () => { obj[key] = +i.value; o.textContent = show(); sheetKey = ''; save(''); }); return row(label, i, o);
}
function textbox(label, obj, key, max, after) { const i = el('input', { type: 'text', value: obj[key] || '', maxLength: max }); i.addEventListener('input', () => { obj[key] = i.value; save(''); if (after) after(); }); return row(label, i); }
function choice(label, obj, key, options, after) { const s = el('select', {}, ...Object.entries(options).map(([v, t]) => el('option', { value: v, textContent: t, selected: String(obj[key] || '') === v }))); s.addEventListener('change', () => { obj[key] = s.value; sheetKey = ''; save(''); if (after) after(); }); return row(label, s); }
function group(title, ...rows) { return el('fieldset', {}, el('legend', { textContent: title }), ...rows); }
const renamed = () => { const o = $('#pick').selectedOptions[0]; if (o) o.textContent = cur().name || id; };
const tint = (o) => { o.tint = o.tint || {}; return [slider('Hue', o.tint, 'hue', C.TINT_RANGES.hue, 1), slider('Saturation', o.tint, 'sat', C.TINT_RANGES.sat), slider('Brightness', o.tint, 'light', C.TINT_RANGES.light)]; };

function heroForm() {
  const h = cur(); h.shot = h.shot || {}; const R = C.HERO_RANGES, S = C.SHOT_RANGES;
  $('#form').append(
    group('Who', textbox('Name', h, 'name', 18, renamed), textbox('Tagline', h, 'tag', 70), choice('Body', h, 'base', Object.fromEntries(C.HERO_BASES.map((b) => [b, HEROES[b].name]))), choice('Song', h, 'song', { '': 'Same as the body', ...Object.fromEntries(Object.entries(SONGS).map(([k, s]) => [k, s.title])) }), slider('Size', h, 'size', R.size), ...tint(h)),
    group('Fighter', slider('Health', h, 'hp', R.hp), slider('Run speed', h, 'speed', R.speed), slider('Jump power', h, 'jump', R.jump), slider('Jumps', h, 'jumps', R.jumps, 1), slider('Punch power', h, 'melee', R.melee), slider('Damage taken', h, 'defense', R.defense)),
    group('Shot', choice('Fires', h.shot, 'kind', { marker: 'Markers', ember: 'Embers', shuriken: 'Shurikens', carrot: 'Carrots', semicolon: 'Semicolons' }), slider('Damage', h.shot, 'dmg', S.dmg), slider('Bullet speed', h.shot, 'speed', S.speed), slider('Delay', h.shot, 'cd', S.cd), slider('Blast size', h.shot, 'blast', S.blast)),
    group('Special', choice('Move', h, 'special', Object.fromEntries(Object.entries(C.SPECIALS).map(([k, v]) => [k, v[0]])), () => refresh()), el('p', { className: 'hint', textContent: (C.SPECIALS[h.special] || [])[1] || '' })),
    budget(h));
}
// A rough strength score so custom heroes stay in the same league as the built-in five.
function budget(h) {
  const p = el('p', { className: 'hint' }), rate = (x) => { const s = x.shot; return x.hp / x.defense / 100 + x.speed / 6.4 + x.melee + (s.dmg * (s.twin ? 2 : 1) * (1 + (s.blast || 0) / 220)) / s.cd / 0.8 + (x.jumps - 2) * 0.25; };
  const base = C.HERO_BASES.map((b) => rate(HEROES[b])), lo = Math.min(...base), hi = Math.max(...base);
  const show = () => { const v = rate(C.cleanHero(h)); p.textContent = `Balance: ${v.toFixed(1)}. The built-in heroes sit between ${lo.toFixed(1)} and ${hi.toFixed(1)}. ${v > hi + 0.35 ? 'This one is overpowered.' : v < lo - 0.35 ? 'This one will struggle.' : 'Good to go.'}`; };
  show(); $('#form').oninput = show; return group('Balance', p);
}

function npcForm() {
  const e = cur(), R = C.NPC_RANGES, fly = ENEMIES[e.ai] && ENEMIES[e.ai].fly, looks = fly ? { bee: 'Bee', stinger: 'Red bee', boom: 'Green bee' } : { foe_bro: 'Rival Bro', foe_gunner: 'Marker Man', foe_big: 'Big Bro', rex: 'Rex', shade: 'Shade', bun: 'Bun', dev: 'The Dev' };
  $('#form').oninput = null;
  $('#form').append(
    group('Who', textbox('Name', e, 'name', 18, renamed), choice('Behaviour', e, 'ai', C.AIS, () => { const b = ENEMIES[e.ai]; e.look = b.look; e.speed = b.speed || 1; e.hp = b.hp; refresh(); }), choice('Looks like', e, 'look', looks), slider('Size', e, 'size', R.size), ...tint(e)),
    group('Threat', slider('Health', e, 'hp', R.hp), fly ? slider('Speed', e, 'speed', [0.4, 2, 1]) : slider('Speed', e, 'speed', [0.4, 7, 4]), slider('Damage', e, 'power', R.power), slider('Attack rate', e, 'pace', R.pace), slider('Score', e, 'score', R.score, 10)),
    el('p', { className: 'hint', textContent: 'Test play starts a survival run with only this NPC. To use it in a level, pick it in a wave on the Levels tab.' }));
}

const npcNames = () => ({ ...Object.fromEntries(npcBuiltins.map((k) => [k, ENEMIES[k].name])), ...Object.fromEntries(Object.entries(pack.npcs).map(([k, n]) => [k, n.name])) });
function levelForm() {
  const l = cur(); $('#form').oninput = null;
  $('#form').append(group('Level', textbox('Name', l, 'name', 26, renamed), el('p', { className: 'hint', textContent: 'Heroes are locked into each area until every wave is beaten. Beyond the shore (x 6440) areas are reached by boat.' })));
  l.arenas.forEach((a, i) => {
    const waves = (a.waves || []).map((w, wi) => el('div', { className: 'wave' }, el('span', { className: 'hint', textContent: `Wave ${wi + 1}` }), ...w.map((s, si) => {
      const t = el('select', { ariaLabel: 'NPC' }, ...Object.entries(npcNames()).map(([v, n]) => el('option', { value: v, textContent: n, selected: v === s.type }))), n = el('input', { type: 'number', min: 1, max: 24, value: s.n, ariaLabel: 'How many' }), d = el('input', { type: 'checkbox', checked: s.how === 'drop' });
      t.addEventListener('change', () => { s.type = t.value; save(''); }); n.addEventListener('change', () => { s.n = Math.max(1, Math.min(24, Math.round(+n.value) || 1)); n.value = s.n; save(''); }); d.addEventListener('change', () => { if (d.checked) s.how = 'drop'; else delete s.how; save(''); });
      return el('div', { className: 'group' }, t, n, el('label', {}, d, 'Drop in'), btn('X', () => { w.splice(si, 1); if (!w.length) a.waves.splice(wi, 1); redo(); }, 'Remove this group'));
    }), btn('Add to wave', () => { w.push({ type: 'bee', n: 3 }); redo(); })));
    $('#form').append(el('fieldset', { className: 'area' + (sel && sel.kind === 'area' && sel.i === i ? ' sel' : '') }, el('legend', { textContent: `Area ${i + 1}` }), textbox('Name', a, 'name', 26, drawMap), choice('Capsule', a, 'capsule', { '': 'None', ...Object.fromEntries(Object.entries(WEAPONS).map(([k, w]) => [k, w.name])) }),
      a.x2 >= WORLD.w - 200 ? check('Dragon fight', a, 'boss') : null, ...waves, el('div', { className: 'bar' }, btn('Add wave', () => { (a.waves = a.waves || []).push([{ type: 'bro', n: 4 }]); redo(); }), btn('Show on map', () => { sel = { kind: 'area', i }; $('#scroll').scrollLeft = a.x1 * zoom() - 20; drawMap(); }), btn('Delete area', () => { l.arenas.splice(i, 1); sel = null; redo(); }))));
  });
}
const redo = () => { save(''); const y = scrollY; refresh(); scrollTo(0, y); };
const btn = (t, fn, label) => { const b = el('button', { type: 'button', className: 'small', textContent: t }); if (label) b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; };
function check(label, o, k) { const i = el('input', { type: 'checkbox', checked: !!o[k] }); i.addEventListener('change', () => { o[k] = i.checked; redo(); }); return row(label, i); }
function problems() { if (!id) return; const l = C.cleanLevel({ ...cur(), arenas: cur().arenas.map((a) => ({ ...a, waves: (a.waves || []).map((w) => w.map((s) => ({ ...s, type: ENEMIES[s.type] ? s.type : 'bee' }))) })) }); $('#problems').replaceChildren(...C.levelProblems(l).map((t) => el('li', { textContent: t }))); }

// ---- preview -------------------------------------------------------------------
function animButtons() {
  const fly = tab === 'npcs' && ENEMIES[cur().ai].fly, names = fly ? { idle: 'Fly' } : { idle: 'Idle', run: 'Run', jump: 'Jump', crouch: 'Crouch', punch: 'Punch', punch2: 'Cross', kick: 'Kick', heavy: 'Heavy', air: 'Air', shoot: 'Shoot', runshoot: 'Run + shoot', slide: 'Slide', hurt: 'Hurt', win: 'Win' };
  if (!names[anim]) anim = 'idle';
  $('#anims').replaceChildren(...Object.entries(names).map(([k, t]) => { const b = el('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', String(k === anim)); b.addEventListener('click', () => { anim = k; tick = 0; for (const o of $('#anims').children) o.setAttribute('aria-pressed', String(o === b)); }); return b; }));
}
function preview() {
  requestAnimationFrame(preview); if (tab === 'levels' || !id) return; tick++;
  const c = $('#preview').getContext('2d'), o = tab === 'heroes' ? C.cleanHero(cur()) : C.cleanNpc(cur()), src = tab === 'heroes' ? o.base : o.look, key = src + JSON.stringify(o.tint);
  if (key !== sheetKey) { sheetKey = key; sheets.__preview = tintedSheet(src, o.tint); }
  c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(img.bg2, 300, 768 - 420 / 960 * 900, 900, 420 / 960 * 900, 0, 0, 960, 420); c.setTransform(1.07, 0, 0, 1.07, 0, 0);
  const body = (sid, x, y, size, a, at) => { c.save(); c.translate(x, y); c.fillStyle = 'rgba(20,14,4,.3)'; c.beginPath(); c.ellipse(0, 2, 32 * size, 5, 0, 0, 7); c.fill(); drawActor(c, sid, { anim: a, at, run: tick * 0.22, scale: size }); c.restore(); };
  body('bro', 200, 350, 1, 'idle', tick); c.font = '15px system-ui'; c.textAlign = 'center'; c.fillStyle = '#14110f'; c.fillText('The Bro, for scale', 200, 380);
  if (o.fly) { const f = sheets.__preview[Math.floor(tick / 2) % 6], z = 1.72 * o.size * 1.6; c.save(); c.translate(500, 210 + Math.sin(tick * 0.06) * 14); c.scale(z, z); c.imageSmoothingEnabled = false; c.drawImage(f.c, -23, -18); c.restore(); } else { let size = o.size; if (o.heavy && o.look !== 'foe_big') size *= 1.55; if (!o.heavy && o.look === 'foe_big') size *= 0.57; const loop = ['idle', 'run', 'runshoot', 'win', 'crouch', 'slide'].includes(anim) ? tick : tick % 40; body('__preview', 500, 350 - (anim === 'jump' || anim === 'air' ? 60 : 0), size, anim, loop); }
}

// ---- level map -------------------------------------------------------------------
const zoom = () => +$('#zoom').value;
function drawMap() {
  if (tab !== 'levels' || !id) return; const cv = $('#mapcv'), z = zoom(), l = cur(); cv.width = Math.round(WORLD.w * z); cv.height = Math.round(WORLD.h * z); const c = cv.getContext('2d'); c.scale(z, z);
  for (let i = 0; i < 6; i++) c.drawImage(img['bg' + i], i * 1820, 0);
  l.arenas.forEach((a, i) => { const on = sel && sel.kind === 'area' && sel.i === i; c.fillStyle = on ? 'rgba(255,200,61,.26)' : i % 2 ? 'rgba(20,17,15,.3)' : 'rgba(232,38,44,.2)'; c.fillRect(a.x1, 0, a.x2 - a.x1, 120); c.strokeStyle = on ? '#ffc83d' : '#f6ecd6'; c.lineWidth = 4; c.strokeRect(a.x1 + 2, 2, a.x2 - a.x1 - 4, 764); c.fillStyle = '#fff'; c.font = '44px "Permanent Marker"'; c.fillText(`${i + 1}. ${a.name || ''}`, a.x1 + 22, 60);
    const wet = a.x2 > WORLD.shore + 60, x = wet ? a.boat || (a.x1 + a.x2) / 2 : a.trigger || a.x1 + 400; c.fillStyle = '#ffc83d'; c.fillRect(x - 3, 0, 6, 768); c.font = '26px system-ui'; c.fillText(wet ? 'Boat stops here' : 'Fight starts here', x + 12, 106); });
  l.platforms.forEach((p, i) => { c.fillStyle = sel && sel.kind === 'platform' && sel.i === i ? '#ffc83d' : '#e8262c'; c.fillRect(p.x1, p.y - 2, p.x2 - p.x1, 13); });
  (l.rafts || []).forEach((p) => { c.fillStyle = '#8a6234'; c.fillRect(p.x1, p.y, p.x2 - p.x1, 20); });
  l.fries.forEach(([x, y], i) => { c.fillStyle = sel && sel.kind === 'fries' && sel.i === i ? '#fff' : '#ffc83d'; c.fillRect(x - 13, y - 40, 26, 20); c.fillStyle = '#d3222a'; c.fillRect(x - 13, y - 22, 26, 24); });
  c.strokeStyle = 'rgba(255,255,255,.6)'; c.setLineDash([16, 12]); c.lineWidth = 3; c.beginPath(); c.moveTo(0, WORLD.ground); c.lineTo(WORLD.shore, WORLD.ground); c.stroke(); c.setLineDash([]);
  if (drag && drag.make) { c.strokeStyle = '#ffc83d'; c.lineWidth = 6; if (drag.make === 'platform') { c.beginPath(); c.moveTo(drag.x0, drag.y0); c.lineTo(drag.x, drag.y0); c.stroke(); } else c.strokeRect(Math.min(drag.x0, drag.x), 4, Math.abs(drag.x - drag.x0), 760); }
  $('#map-del').disabled = !sel;
}
function at(e) { const r = $('#mapcv').getBoundingClientRect(), z = zoom(); return { x: Math.round((e.clientX - r.left) / z), y: Math.round((e.clientY - r.top) / z) }; }
function hit({ x, y }) {
  const l = cur(), f = l.fries.findIndex(([a, b]) => Math.abs(a - x) < 28 && y > b - 56 && y < b + 16); if (f >= 0) return { kind: 'fries', i: f };
  const p = l.platforms.findIndex((q) => x > q.x1 - 14 && x < q.x2 + 14 && Math.abs(y - q.y - 4) < 22); if (p >= 0) { const q = l.platforms[p]; return { kind: 'platform', i: p, edge: x < q.x1 + 26 ? 'x1' : x > q.x2 - 26 ? 'x2' : null }; }
  for (let i = l.arenas.length - 1; i >= 0; i--) { const a = l.arenas[i], wet = a.x2 > WORLD.shore + 60, m = wet ? a.boat || (a.x1 + a.x2) / 2 : a.trigger || a.x1 + 400; if (Math.abs(x - m) < 18) return { kind: 'area', i, edge: wet ? 'boat' : 'trigger' }; if (Math.abs(x - a.x1) < 20) return { kind: 'area', i, edge: 'x1' }; if (Math.abs(x - a.x2) < 20) return { kind: 'area', i, edge: 'x2' }; }
  const k = l.arenas.findIndex((a) => x > a.x1 && x < a.x2 && y < 120); return k >= 0 ? { kind: 'area', i: k } : null;
}
const map = $('#mapcv');
map.addEventListener('pointerdown', (e) => {
  const p = at(e), l = cur(); if (tool === 'fries') { l.fries.push([p.x, Math.max(120, Math.min(720, p.y))]); sel = { kind: 'fries', i: l.fries.length - 1 }; save('Fries placed'); drawMap(); return; }
  if (tool === 'select') { const was = sel; sel = hit(p); if (sel) { drag = { ...p, sx: p.x, sy: p.y, from: clone(sel.kind === 'platform' ? l.platforms[sel.i] : sel.kind === 'area' ? l.arenas[sel.i] : l.fries[sel.i]) }; e.preventDefault(); map.setPointerCapture(e.pointerId); } if ((was && was.kind) === 'area' || (sel && sel.kind === 'area')) { const y = scrollY; $('#form').replaceChildren(); levelForm(); scrollTo(0, y); } } else { drag = { make: tool, x0: p.x, y0: Math.max(120, Math.min(700, p.y)), x: p.x }; map.setPointerCapture(e.pointerId); }
  drawMap();
});
map.addEventListener('pointermove', (e) => {
  if (!drag) return; const p = at(e), l = cur(); drag.x = p.x; if (drag.make) { drawMap(); return; } const dx = p.x - drag.sx, dy = p.y - drag.sy, f = drag.from, lim = (v) => Math.max(0, Math.min(WORLD.w, v));
  if (sel.kind === 'fries') l.fries[sel.i] = [lim(f[0] + dx), Math.max(120, Math.min(720, f[1] + dy))];
  else if (sel.kind === 'platform') { const q = l.platforms[sel.i]; if (sel.edge) q[sel.edge] = lim(f[sel.edge] + dx); else { q.x1 = lim(f.x1 + dx); q.x2 = lim(f.x2 + dx); q.y = Math.max(120, Math.min(700, f.y + dy)); } }
  else { const a = l.arenas[sel.i]; if (sel.edge) a[sel.edge] = lim((f[sel.edge] || (sel.edge === 'boat' ? (f.x1 + f.x2) / 2 : f.x1 + 400)) + dx); else for (const k of ['x1', 'x2', 'trigger', 'boat']) if (typeof f[k] === 'number') a[k] = lim(f[k] + dx); }
  drawMap();
});
function drop() {
  if (!drag) return; const d = drag, l = cur(); drag = null;
  if (d.make) { const x1 = Math.max(0, Math.min(d.x0, d.x)), x2 = Math.min(WORLD.w, Math.max(d.x0, d.x)); if (d.make === 'platform' && x2 - x1 >= 40) { l.platforms.push({ x1, x2, y: d.y0 }); sel = { kind: 'platform', i: l.platforms.length - 1 }; } else if (d.make === 'area' && x2 - x1 > 60) { const a = { name: `Area ${l.arenas.length + 1}`, x1, x2: Math.min(WORLD.w, Math.max(x2, x1 + 900)), waves: [[{ type: 'bee', n: 4 }], [{ type: 'bro', n: 4 }]] }; if (a.x2 > WORLD.shore + 60) a.boat = Math.round((a.x1 + a.x2) / 2); else a.trigger = a.x1 + 400; l.arenas.push(a); l.arenas.sort((p, q) => p.x1 - q.x1); sel = { kind: 'area', i: l.arenas.indexOf(a) }; } setTool('select'); }
  for (const p of l.platforms) if (p.x1 > p.x2) [p.x1, p.x2] = [p.x2, p.x1]; for (const a of l.arenas) if (a.x2 < a.x1 + 900) a.x2 = Math.min(WORLD.w, a.x1 + 900); save(''); if (d.make === 'area') redo(); else drawMap();
}
map.addEventListener('pointerup', drop); map.addEventListener('pointercancel', () => { drag = null; drawMap(); });
function remove() { if (!sel) return; cur()[{ platform: 'platforms', fries: 'fries', area: 'arenas' }[sel.kind]].splice(sel.i, 1); const a = sel.kind === 'area'; sel = null; save('Deleted'); if (a) redo(); else drawMap(); }
$('#map-del').addEventListener('click', remove); $('#zoom').addEventListener('input', drawMap);
$('#scroll').addEventListener('keydown', (e) => { if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); } });
function setTool(t) { tool = t; for (const b of document.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset.tool === t)); map.style.touchAction = t === 'select' ? 'pan-x pan-y' : 'none'; map.style.cursor = t === 'select' ? 'default' : 'crosshair'; }
for (const b of document.querySelectorAll('[data-tool]')) b.addEventListener('click', () => setTool(b.dataset.tool));

// ---- toolbar -------------------------------------------------------------------
for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => { tab = b.dataset.tab; id = null; sel = null; refresh(); });
$('#pick').addEventListener('change', (e) => { id = e.target.value; sel = null; refresh(); });
$('#new').addEventListener('click', () => add(START[tab]())); $('#copy').addEventListener('click', () => { const c = clone(cur()); c.name = `${c.name || id} 2`.slice(0, 18); add(c); });
$('#del').addEventListener('click', () => { if (!confirm(`Delete ${cur().name || id}? This can't be undone.`)) return; delete pack[tab][id]; id = null; save('Deleted'); refresh(); });
$('#test').addEventListener('click', () => { if (tab === 'levels' && !cur().arenas.some((a) => a.boss || (a.waves || []).length)) { say('Add an area with a wave first.'); return; } C.writePack(pack); location.href = `../remastered/?test=${{ heroes: 'hero', npcs: 'npc', levels: 'level' }[tab]}&id=${encodeURIComponent(id)}`; });
$('#export').addEventListener('click', () => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(pack, null, 2) + '\n'], { type: 'application/json' })), download: 'last-action-hero-pack.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); say('Exported'); });
$('#import').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const p = JSON.parse(await f.text()); let n = 0; for (const k of ['npcs', 'heroes', 'levels']) for (const [i, v] of Object.entries((p && p[k]) || {})) { if (k === 'levels') { v.arenas = Array.isArray(v.arenas) ? v.arenas.map((a) => ({ ...a, waves: Array.isArray(a.waves) ? a.waves.filter(Array.isArray) : [] })) : []; for (const q of ['platforms', 'rafts', 'fries']) if (!Array.isArray(v[q])) v[q] = []; } pack[k][C.slug(i)] = k === 'heroes' ? C.cleanHero(v) : k === 'npcs' ? C.cleanNpc(v) : v; n++; } if (!n) throw new Error('empty'); id = null; save(`Imported ${n}`); refresh(); } catch { say('That file isn\'t a Last Action Hero pack.'); }
});
addEventListener('storage', () => { pack = C.readPack(); refresh(); });

loadArt().then(() => { for (const k of ['heroes', 'npcs', 'levels']) pack[k] = pack[k] || {}; refresh(); setTool('select'); preview(); }).catch(() => say('The art didn\'t load. Refresh to try again.'));
