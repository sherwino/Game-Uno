import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SONGS, CUES, compile } from '../docs/remastered/js/songs.js';
import { HEROES } from '../docs/remastered/js/config.js';
import { cleanHero } from '../docs/remastered/js/content.js';

test('every tune fills whole bars and has a chord for each half bar', () => {
  for (const [id, k] of Object.entries({ ...SONGS, ...CUES })) {
    if (k.file) { assert.ok(fs.existsSync(new URL('../docs/remastered/' + k.file, import.meta.url)), id); continue; }
    const c = compile(k); let at = 0;
    k.lead.split('|').filter((b) => b.trim()).forEach((b, i) => { const n = b.trim().split(/\s+/).reduce((s, t) => s + +t.split(':')[1], 0); assert.equal(n, 16, `${id} bar ${i + 1}`); at += n; });
    assert.equal(c.steps, at); assert.equal(c.chords.length, c.steps / 8, id + ' chords');
    for (const [m] of c.notes.values()) assert.ok(m >= 48 && m <= 96, id + ' range'); for (const r of ['kick', 'snare', 'hat', 'bass']) assert.equal(k[r].length, 16, id);
  }
});

test('each hero has their own song, and custom heroes get a valid one', () => {
  const s = ['bro', 'rex', 'shade', 'bun', 'dev'].map((h) => HEROES[h].song); assert.equal(new Set(s).size, 5); for (const k of s) assert.ok(SONGS[k]);
  assert.equal(cleanHero({ base: 'rex' }).song, 'hall'); assert.equal(cleanHero({ base: 'rex', song: 'constructor' }).song, 'hall'); assert.equal(cleanHero({ song: 'turca' }).song, 'turca');
});
