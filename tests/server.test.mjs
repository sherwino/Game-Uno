import test from 'node:test';
import assert from 'node:assert/strict';
import { checkScore, cleanName, getBoard, postScore, postPlay, getStats, resetLimits, ORIGIN } from '../server/lib/board.js';
import { blobStore } from '../server/lib/store.js';
import { Game, seeded } from '../docs/remastered/js/game.js';
import { makeBot } from '../docs/remastered/js/bot.js';

const memory = () => { const f = {}; let n = 0; return { f, async read(k) { await 0; return f[k] ? { data: structuredClone(f[k].data), tag: f[k].tag } : { data: null, tag: null }; }, async write(k, data, tag) { await 0; if ((f[k] ? f[k].tag : null) !== tag) return false; f[k] = { data: structuredClone(data), tag: String(++n) }; return true; } }; };
const post = (data, o = {}) => new Request('https://x/api', { method: 'POST', body: typeof data === 'string' ? data : JSON.stringify(data), headers: { origin: ORIGIN, 'x-real-ip': o.ip || '1.1.1.1', ...o.headers } });
const run = { name: 'zed', mode: 'story', hero: 'rex', difficulty: 'bro', score: 50000, kills: 200, steps: 9000, wave: 0 };

test('scores are ranked, trimmed to ten, and hold nothing about the visitor', async () => {
  const s = memory(); for (let i = 1; i <= 12; i++) { const r = await (await postScore(post({ ...run, score: i * 1000, email: 'x', ip: '9' }, { ip: `2.2.2.${i}` }), s)).json(); assert.equal(r.rank, 1); }
  assert.equal((await (await postScore(post({ ...run, score: 10 }), s)).json()).rank, 0); const b = await (await getBoard(s)).json();
  assert.equal(b.story.length, 10); assert.deepEqual(b.story[0], { name: 'ZED', score: 12000, hero: 'rex', difficulty: 'bro' }); assert.ok(!JSON.stringify(s.f).includes('2.2.2'));
});

test('fake, malformed, rude, foreign and rapid posts are refused', async () => {
  resetLimits(); const s = memory(), code = async (d, o) => (await postScore(post(d, o), s)).status; let ip = 0; const from = () => ({ ip: `3.3.3.${++ip}` });
  for (const bad of [{ score: 9e6 }, { kills: 5000 }, { score: 1.5 }, { score: '5' }, { hero: 'constructor' }, { difficulty: 'toString' }, { mode: 'x' }, { name: 'ab' }, { name: 'KkK' }, { steps: -1 }]) assert.equal(await code({ ...run, ...bad }, from()), 422, JSON.stringify(bad));
  assert.equal(await code('{', from()), 400); assert.equal(await code('null', from()), 422); assert.equal(await code('x'.repeat(600), from()), 400);
  assert.equal(await code(run, { headers: { origin: 'https://evil.example' } }), 403); assert.deepEqual(s.f, {});
  for (let i = 0; i < 5; i++) assert.equal(await code(run, { ip: '4.4.4.4' }), 200); assert.equal(await code(run, { ip: '4.4.4.4' }), 429); assert.equal(cleanName('<b>'), null);
});

test('play counts add up under contention', async () => {
  resetLimits(); const s = memory(); await Promise.all([1, 2, 3, 4].map((n) => postPlay(post({ n }, { ip: `5.5.5.${n}` }), s)));
  assert.equal(s.f['plays.json'].data.total, 10); assert.equal((await postPlay(post({ n: 1e9 }), s)).status, 400); assert.match(await (await getStats(s)).text(), /<h1>10<\/h1>/);
});

test('real runs are always accepted', () => {
  for (const [mode, difficulty] of [['story', 'chill'], ['story', 'legend'], ['survival', 'bro'], ['survival', 'legend']]) {
    let d = null; const g = new Game({ mode, hero: 'bro', difficulty, seed: 4, onEvent: (t, x) => { if (t === 'win' || t === 'gameover') d = x; } }), b = makeBot(seeded(4)); for (let i = 0; i < 60 * 60 * 6 && !d; i++) g.step(b(g)); d = d || g.summary();
    assert.ok(checkScore({ name: 'BOT', mode, hero: 'bro', difficulty, score: d.score, kills: d.kills, steps: d.steps, wave: d.wave }).entry, mode + difficulty + JSON.stringify(d));
  }
});

test('the store sends the right requests and reports conflicts', async () => {
  const old = globalThis.fetch, calls = []; process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_STORE_secret';
  try {
    const s = blobStore(new Request('https://x')); globalThis.fetch = async (u, o) => { calls.push([String(u), o]); return new Response('{"error":{"code":"precondition_failed"}}', { status: 412 }); };
    assert.equal(await s.write('scores.json', { a: 1 }, '"t"'), false); assert.equal(calls[0][1].headers['x-if-match'], '"t"'); assert.match(calls[0][0], /pathname=scores\.json/);
    globalThis.fetch = async (u) => { calls.push([String(u)]); return new Response('', { status: 404 }); }; assert.deepEqual(await s.read('scores.json'), { data: null, tag: null }); assert.match(calls[1][0], /^https:\/\/STORE\.private\.blob/);
  } finally { globalThis.fetch = old; delete process.env.BLOB_READ_WRITE_TOKEN; }
});
