// All tunable data lives here: world geometry, heroes, enemies, waves.
// Units are world pixels and simulation steps (60 steps = 1 second).

// Address of the scoreboard service in server/. Empty hides the scoreboard. When it's set,
// the same address has to be in connect-src in index.html.
export const SCOREBOARD = 'https://game-uno-server.vercel.app';

export const WORLD = { w: 10906, h: 768, ground: 728, shore: 6440, water: 722 };

// One-way platforms traced from the original hand-drawn collision.png.
export const PLATFORMS = [
  [180, 590, 588], [830, 1480, 574], [1505, 2325, 602],
  [2945, 3155, 566], [3200, 3810, 430], [3785, 4025, 566], [4010, 4490, 430],
  [4640, 5210, 428], [5210, 5450, 564],
  [6990, 7125, 596], [7090, 7340, 446], [7390, 7535, 285], [7725, 7995, 454],
  [8045, 8690, 300], [8750, 9110, 424], [9220, 9395, 284],
  [9600, 9890, 448], [9890, 9995, 556], [10340, 10810, 342],
].map(([x1, x2, y]) => ({ x1, x2, y }));

// Floating rafts give the boss fight some footing beside the boat.
export const RAFTS = [{ x1: 9560, x2: 9740, y: 694 }, { x1: 10190, x2: 10390, y: 694 }];

export const HEROES = {
  bro: {
    name: 'The Bro', song: 'reaching', tag: 'All-rounder. No shirt, no problem.',
    hp: 100, speed: 6.4, jump: 18.5, jumps: 2, melee: 1, defense: 1, h: 98, w: 40,
    shot: { kind: 'marker', dmg: 9, speed: 16, cd: 11 },
    special: 'supersize', specialName: 'Supersize', specialText: 'Fries kick in. Go giant and trample everyone.',
    stats: [3, 3, 3],
  },
  rex: {
    name: 'Rex', song: 'hall', tag: 'Slow, stubborn, mostly teeth.',
    hp: 140, speed: 5.3, jump: 17.5, jumps: 2, melee: 1.4, defense: 0.85, h: 104, w: 54,
    shot: { kind: 'ember', dmg: 14, speed: 13, cd: 19 },
    special: 'flame', specialName: 'Hot Breath', specialText: 'Three seconds of fire in whatever direction you face.',
    stats: [5, 2, 5],
  },
  shade: {
    name: 'Shade', song: 'toccata', tag: 'Fast hands, long dash, bad attitude.',
    hp: 80, speed: 7.8, jump: 19, jumps: 2, melee: 0.95, defense: 1.1, h: 92, w: 36, dash: 1.3,
    shot: { kind: 'shuriken', dmg: 6, speed: 18, cd: 12, twin: true },
    special: 'strike', specialName: 'Shadow Strike', specialText: 'Time stops. Eight cuts, eight targets.',
    stats: [2, 5, 3],
  },
  bun: {
    name: 'Bun', song: 'cancan', tag: 'Triple jump. Explosive vegetables.',
    hp: 90, speed: 7, jump: 19.5, jumps: 3, melee: 0.9, defense: 1, h: 106, w: 38,
    shot: { kind: 'carrot', dmg: 8, speed: 14, cd: 14, blast: 55 },
    special: 'storm', specialName: 'Carrot Storm', specialText: 'The sky fills with carrots. They explode.',
    stats: [3, 4, 2],
  },
  dev: {
    name: 'The Dev', song: 'turca', tag: 'Drew himself into the game in 2017.', locked: true,
    hp: 100, speed: 6.6, jump: 18.5, jumps: 2, melee: 1.1, defense: 1, h: 102, w: 40,
    shot: { kind: 'semicolon', dmg: 6, speed: 17, cd: 7 },
    special: 'debug', specialName: 'debugger;', specialText: 'Pause everyone else and find the bugs.',
    stats: [3, 3, 4],
  },
};

export const DIFFICULTY = {
  chill: { name: 'Chill', dmg: 0.6, hp: 0.8, attackers: 1, lives: 5, score: 0.75 },
  bro: { name: 'Bro', dmg: 1, hp: 1, attackers: 2, lives: 3, score: 1 },
  legend: { name: 'Legend', dmg: 1.45, hp: 1.25, attackers: 4, lives: 2, score: 1.5 },
};

// `ai` picks the behaviour in enemies.js, `look` the sprite sheet in sprites.js.
// Optional: size (drawing scale), power (damage), pace (attack rate), speed.
export const ENEMIES = {
  bee: { name: 'Bee', ai: 'bee', look: 'bee', hp: 14, w: 58, h: 44, fly: true, score: 50 },
  stinger: { name: 'Stinger', ai: 'stinger', look: 'stinger', hp: 18, w: 58, h: 44, fly: true, score: 80 },
  boom: { name: 'Boom Bee', ai: 'boom', look: 'boom', hp: 10, w: 58, h: 44, fly: true, score: 70 },
  bro: { name: 'Rival Bro', ai: 'bro', look: 'foe_bro', hp: 34, w: 40, h: 96, score: 100, speed: 4.4 },
  gunner: { name: 'Marker Man', ai: 'gunner', look: 'foe_gunner', hp: 26, w: 40, h: 96, score: 120, speed: 3.4 },
  big: { name: 'Big Bro', ai: 'big', look: 'foe_big', hp: 260, w: 74, h: 160, score: 800, speed: 2.7, heavy: true },
};

export const WEAPONS = {
  spread: { name: 'Spread', letter: 'S', ammo: 45, color: '#4cc3ff' },
  blast: { name: 'Blast', letter: 'B', ammo: 30, color: '#ff8a1f' },
  homing: { name: 'Homing', letter: 'H', ammo: 50, color: '#59e36b' },
};

const w = (...groups) => groups.map(([type, n, how]) => ({ type, n, how }));

// "Fixed in a certain region, able to move on only if he can handle the
// immense amount of NPCs." - the design note hidden in the 2017 title slide.
export const ARENAS = [
  { name: 'The Old Temple', x1: 0, x2: 1480, trigger: 330, waves: [
    w(['bee', 4]), w(['bro', 3]), w(['bee', 5], ['bro', 4]) ] },
  { name: 'Fisherman\'s Pier', x1: 1450, x2: 2920, trigger: 1850, capsule: 'spread', waves: [
    w(['bro', 4], ['bee', 3]), w(['gunner', 3], ['bro', 3]), w(['bee', 9]), w(['bro', 8], ['gunner', 2]) ] },
  { name: 'The Wreck', x1: 2880, x2: 4400, trigger: 3280, capsule: 'blast', waves: [
    w(['gunner', 3, 'drop'], ['bro', 3]), w(['stinger', 4], ['bro', 5]), w(['bee', 12]), w(['big', 1], ['bro', 5]) ] },
  { name: 'Engine Room', x1: 4180, x2: 5660, trigger: 4650, capsule: 'homing', waves: [
    w(['boom', 6], ['bro', 3]), w(['gunner', 5, 'drop'], ['stinger', 3]), w(['bro', 9], ['boom', 4]), w(['stinger', 6], ['gunner', 4], ['bee', 5]) ] },
  { name: 'Last Dry Land', x1: 4960, x2: 6430, trigger: 5750, capsule: 'spread', waves: [
    w(['bro', 8], ['bee', 6]), w(['big', 1], ['gunner', 4], ['boom', 3]), w(['bro', 12], ['stinger', 3]), w(['big', 2], ['bee', 8]) ] },
  { name: 'Stilt Village', x1: 6880, x2: 8260, boat: 7560, capsule: 'homing', waves: [
    w(['bee', 8], ['stinger', 2]), w(['bro', 5, 'drop'], ['boom', 5]), w(['stinger', 6], ['bro', 5, 'drop']) ] },
  { name: 'The Lookout', x1: 8200, x2: 9560, boat: 8900, capsule: 'blast', waves: [
    w(['boom', 8], ['bee', 5]), w(['bro', 5, 'drop'], ['stinger', 4]), w(['bee', 14], ['boom', 6]), w(['gunner', 4, 'drop'], ['bro', 6, 'drop'], ['stinger', 4]) ] },
  { name: 'Waterfall', x1: 9540, x2: 10906, boat: 9960, capsule: 'spread', boss: true, waves: [] },
];

export const SURVIVAL = { name: 'Come At Me Bro', x1: 2880, x2: 4400, waves: [] };

export const STORY = { id: 'story', name: 'Story', platforms: PLATFORMS, rafts: RAFTS, arenas: ARENAS };

export const BOAT = { w: 420, deck: 672, dock: 6660, speed: 3.4 };

export const FRIES = [[380, 560], [1150, 546], [1900, 574], [3500, 402], [3900, 538], [4250, 402], [4900, 400],
  [5330, 536], [7215, 418], [7460, 257], [7860, 426], [8350, 272], [8930, 396], [9305, 256], [9745, 420], [10460, 314]];

STORY.fries = FRIES;

export const CALLOUTS = [[5, 'NICE'], [10, 'SICK'], [20, 'RADICAL'], [35, 'SAVAGE'], [50, 'COME AT ME BRO'], [80, 'LAST ACTION HERO']];
