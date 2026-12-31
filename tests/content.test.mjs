import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { register, cleanHero, cleanNpc, cleanLevel, levelProblems, LEVELS } from '../docs/remastered/js/content.js';
import { HEROES, ENEMIES, STORY } from '../docs/remastered/js/config.js';
import { Game, seeded } from '../docs/remastered/js/game.js';
import { makeBot } from '../docs/remastered/js/bot.js';

const finish = (o, seed = 3) => { const g = new Game({ seed, difficulty: 'chill', ...o }), b = makeBot(seeded(seed)); for (let i = 0; i < 60 * 60 * 15 && !g.won; i++) { if (g.over) g.retry(); g.step(b(g)); } return g; };
const shared = JSON.parse(fs.readFileSync(new URL('../docs/content/content.json', import.meta.url)));

test('hostile or broken packs are clamped, never thrown', () => {
  for (const bad of [null, 7, 'x', [], { heroes: { a: null, b: { hp: 1e9, speed: NaN, base: '__proto__', shot: 5 } }, npcs: { c: { ai: 'constructor', hp: -4 } }, levels: { d: { arenas: [null, { x1: 'q', waves: [[{ type: 'nope' }, null]] }], platforms: [null, { x1: 5 }], fries: [null, 'a'] } } }]) register(bad, 'bad-');
  assert.equal(cleanHero({ hp: 1e9 }).hp, 200); assert.equal(cleanNpc({ ai: 'toString' }).ai, 'bro'); assert.equal(HEROES['bad-b'].base, 'bro'); assert.equal(LEVELS['bad-d'].arenas.length, 0);
});

test('a custom hero, NPC and level play through together', () => {
  register({ heroes: { zed: { name: 'Zed', base: 'rex', hp: 90, special: 'storm' } }, npcs: { nerd: { name: 'Nerd', ai: 'gunner', look: 'dev', hp: 20 } }, levels: { yard: { name: 'Yard', platforms: STORY.platforms, fries: [[500, 560]], arenas: [{ name: 'One', x1: 0, x2: 1480, trigger: 400, waves: [[{ type: 'nerd', n: 4 }]] }, { name: 'Boat', x1: 6880, x2: 8260, boat: 7560, waves: [[{ type: 'bee', n: 3 }]] }] } } }, 't-');
  assert.equal(LEVELS['t-yard'].arenas[0].waves[0][0].type, 't-nerd'); assert.ok(finish({ hero: 't-zed', level: LEVELS['t-yard'] }).won);
});

test('the story passes its own level checks', () => assert.deepEqual(levelProblems(cleanLevel(STORY)), []));

test('everything in docs/content/content.json is valid and beatable', () => {
  register(shared, 'x-');
  for (const id of Object.keys(HEROES).filter((k) => k.startsWith('x-'))) assert.ok(finish({ hero: id }).won, id);
  for (const id of Object.keys(ENEMIES).filter((k) => k.startsWith('x-'))) assert.ok(finish({ level: { ...STORY, arenas: [{ ...STORY.arenas[0], waves: [[{ type: id, n: 3 }]] }] } }).won, id);
  for (const id of Object.keys(LEVELS).filter((k) => k.startsWith('x-'))) { assert.deepEqual(levelProblems(LEVELS[id]), [], id); assert.ok(finish({ level: LEVELS[id] }).won, id); }
});
