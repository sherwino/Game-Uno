// The scoreboard's rules. No cookies, no player ids, and nothing about the visitor is
// ever stored: only posted scores and a count of fights started per day.
export const ORIGIN = 'https://sherwino.github.io';
export const KEEP = 10;
const MODES = ['story', 'survival'], HEROES = ['bro', 'rex', 'shade', 'bun', 'dev'], DIFFICULTY = { chill: 0.75, bro: 1, legend: 1.5 };
const RUDE = new Set('ASS FAG FGT KKK NIG NGR NGA NGG CUM KUM TIT FUK FUC FUX FCK FUQ CUK DIK DIC DCK COK COC KOK COQ VAG JEW NZI NAZ SLT CNT CUN KNT HOE PUS TWT RAP RPE PED PDO GAY LEZ DYK SEX PIS SHT WOG GOK SPC SPK KIK KYS RTD TRD'.split(' '));

const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
export const cleanName = (v) => { const s = String(v ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3); return s.length === 3 && !RUDE.has(s) ? s : null; };

// Returns a stored entry, or a reason it can't be real. The limits are loose: about
// three times what the test bots manage, so a brilliant run always gets through.
export function checkScore(b) {
  if (!b || typeof b !== 'object') return { error: 'bad request' };
  const name = cleanName(b.name); if (!name) return { error: 'name' };
  if (!MODES.includes(b.mode) || !HEROES.includes(b.hero) || !Object.hasOwn(DIFFICULTY, b.difficulty)) return { error: 'bad request' };
  if (!whole(b.score, 1, 1e7) || !whole(b.kills, 0, 20000) || !whole(b.steps, 60, 60 * 60 * 60 * 6) || !whole(b.wave, 0, 999)) return { error: 'bad request' };
  const waves = b.mode === 'survival' ? b.wave : 0, most = b.kills * 1500 * DIFFICULTY[b.difficulty] + 20000 + waves * waves * 50;
  if (b.score > most || b.kills > b.steps / 6 || waves > b.kills + 1 || (b.mode === 'story' && b.kills > 1500)) return { error: 'implausible' };
  return { entry: { name, score: b.score, hero: b.hero, difficulty: b.difficulty, ...(b.mode === 'survival' ? { wave: b.wave } : {}) } };
}

export async function update(store, file, fn) {
  for (let i = 0; i < 5; i++) {
    const { data, tag } = await store.read(file), next = fn(data);
    if (!next) return data; if (await store.write(file, next, tag)) return next;
    await new Promise((ok) => setTimeout(ok, 40 + Math.random() * 120 * (i + 1)));
  }
  throw new Error('too much contention on ' + file);
}

// Limits live in memory only and are forgotten when the function goes idle.
const seen = new Map();
function limited(key, most, windowMs) {
  const t = Date.now(); if (seen.size > 5000) seen.clear();
  const hits = (seen.get(key) || []).filter((x) => t - x < windowMs); hits.push(t); seen.set(key, hits); return hits.length > most;
}
export const resetLimits = () => seen.clear();

const reply = (data, status = 200, extra = {}) => new Response(data === null ? null : JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'x-content-type-options': 'nosniff', ...extra } });
const day = () => new Date().toISOString().slice(0, 10);
const boards = (d) => ({ story: (d && d.story) || [], survival: (d && d.survival) || [] });

async function body(request, kind, most) {
  if (request.headers.get('origin') !== ORIGIN) return { stop: reply({ error: 'origin' }, 403) };
  const ip = request.headers.get('x-real-ip') || 'unknown';
  if (limited(`${kind}:${ip}`, most, 60000) || limited(kind, 120, 60000)) return { stop: reply({ error: 'slow down' }, 429) };
  const text = await request.text(); if (text.length > 500) return { stop: reply({ error: 'bad request' }, 400) };
  try { return { data: JSON.parse(text) }; } catch { return { stop: reply({ error: 'bad request' }, 400) }; }
}

export async function getBoard(store) {
  const [s, p] = await Promise.all([store.read('scores.json'), store.read('plays.json')]);
  return reply({ ...boards(s.data), plays: (p.data && p.data.total) || 0 }, 200, { 'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300' });
}

export async function postScore(request, store) {
  const { data, stop } = await body(request, 'score', 5); if (stop) return stop;
  const { entry, error } = checkScore(data); if (error) return reply({ error }, 422);
  let rank = 0;
  const all = await update(store, 'scores.json', (d) => {
    const b = boards(d), list = [...b[data.mode], entry].sort((x, y) => y.score - x.score).slice(0, KEEP); rank = list.indexOf(entry) + 1;
    return rank ? { ...b, [data.mode]: list } : null;
  });
  return reply({ rank, ...boards(all) });
}

export async function postPlay(request, store) {
  const { data, stop } = await body(request, 'play', 10); if (stop) return stop;
  if (!data || !whole(data.n, 1, 50)) return reply({ error: 'bad request' }, 400);
  await update(store, 'plays.json', (d) => {
    const days = { ...((d && d.days) || {}) }; days[day()] = (days[day()] || 0) + data.n;
    for (const k of Object.keys(days).sort().slice(0, -400)) delete days[k];
    return { total: ((d && d.total) || 0) + data.n, days };
  });
  return reply(null, 204);
}

// A plain page for the owner: how many fights were started each day.
export async function getStats(store) {
  const { data } = await store.read('plays.json'), days = Object.entries((data && data.days) || {}).sort().reverse().slice(0, 60), most = Math.max(1, ...days.map((d) => d[1]));
  const rows = days.map(([d, n]) => `<tr><th scope="row">${d}</th><td>${Number(n)}</td><td><meter min="0" max="${most}" value="${Number(n)}"></meter></td></tr>`).join('');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Last Action Hero: fights started</title><style>body{background:#14110f;color:#f6ecd6;font:17px/1.5 system-ui;margin:0;padding:6vw;max-width:640px}h1{font-size:52px;margin:0;color:#ffc83d}table{border-collapse:collapse;width:100%;margin-top:24px}th,td{text-align:left;font-weight:400;padding:5px 16px 5px 0;font-variant-numeric:tabular-nums}meter{width:100%}</style><h1>${Number((data && data.total) || 0).toLocaleString('en')}</h1><p>fights started. Runs, not people: nobody is tracked. Days are UTC.</p><table>${rows}</table></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, s-maxage=60', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } });
}

export const guard = (fn) => async (request) => { try { return await fn(request); } catch (e) { console.error(e.message); return reply({ error: 'unavailable' }, 503); } };
export const preflight = () => new Response(null, { status: 204, headers: { 'access-control-allow-origin': ORIGIN, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' } });
