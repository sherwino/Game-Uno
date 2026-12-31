// The radio. Every hero has a song, and the dial can put any song on for anyone.
// Tunes are written as notes and played by audio.js. All of them are public-domain
// compositions or written for this game, except `file` songs, which are recordings.
//
// lead:   "C#5:2" is a note and its length in sixteenths, "-:2" is a rest, "|" is ignored.
// chords: one per half bar. bass: semitones above the chord root, one per sixteenth.
const _ = null;
const OOMPAH = [0, _, _, _, 7, _, _, _, 0, _, _, _, 7, _, _, _], GALLOP = [0, _, 0, 0, 12, _, 0, 0, 0, _, 0, 0, 12, _, 7, 7], DRIVE = [0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 0, 0, 12, 0, 7];

const cancan = 'D5:8 E5:2 G5:2 F#5:2 E5:2 | A5:4 A5:4 A5:2 B5:2 F#5:2 G5:2 | E5:4 E5:4 E5:2 G5:2 F#5:2 E5:2 |';
const tell = 'D5:2 D5:1 D5:1 D5:2 D5:1 D5:1 G5:2 A5:2 B5:2 D5:1 D5:1 | D5:2 D5:1 D5:1 G5:2 B5:1 B5:1 A5:2 F#5:2 D5:2 D5:1 D5:1 | D5:2 D5:1 D5:1 D5:2 D5:1 D5:1 G5:2 A5:2 B5:2 G5:1 B5:1 |';
const turca = 'C5:2 -:2 D5:1 C5:1 B4:1 C5:1 E5:2 -:2 F5:1 E5:1 D#5:1 E5:1 | B5:1 A5:1 G#5:1 A5:1 B5:1 A5:1 G#5:1 A5:1 C6:4 A5:2 C6:2 | B5:2 A5:2 G5:2 A5:2 B5:2 A5:2 G5:2 A5:2 | B5:2 A5:2 G5:2 F#5:2 E5:4';
const king = (a, b, c, d, e, f, g, h, i, j) => `${a}:2 ${b}:2 ${c}:2 ${d}:2 ${e}:2 ${c}:2 ${e}:4 | ${f}:2 ${g}:2 ${f}:4 ${h}:2 ${i}:2 ${h}:4 | ${a}:2 ${b}:2 ${c}:2 ${d}:2 ${e}:2 ${c}:2 ${e}:2 ${j}:2 |`;
const hall = king('B3', 'C#4', 'D4', 'E4', 'F#4', 'F4', 'C#4', 'E4', 'C4', 'B4') + ' A4:2 F#4:2 D4:2 F#4:2 A4:8 |';
const hall5 = 'F#4:2 G#4:2 A#4:2 B4:2 C#5:2 A#4:2 C#5:4 | D5:2 A#4:2 D5:4 C#5:2 A#4:2 C#5:4 | F#4:2 G#4:2 A#4:2 B4:2 C#5:2 A#4:2 C#5:4 | D5:2 A#4:2 D5:4 C#5:8 |';

export const SONGS = {
  reaching: { title: 'Reaching Out', by: 'Nero', file: '../original/aud/reaching.mp3', vol: 1.1 },
  hall: { title: 'In the Hall of the Mountain King', by: 'Grieg, 1875', bpm: 126, accel: 0.55, gain: 1.7, voice: 'sawtooth', cutoff: 2000, bass: OOMPAH,
    lead: `${hall} ${hall} ${hall5} ${hall5} ${hall} ${hall}`,
    chords: ['Bm Bm C# C Bm Bm D D', 'Bm Bm C# C Bm Bm D D', 'F# F# F# F# F# F# F# F#', 'F# F# F# F# F# F# F# F#', 'Bm Bm C# C Bm Bm D D', 'Bm Bm C# C Bm Bm D D'].join(' '),
    kick: 'x.......x.......', snare: '....x.......x...', hat: '..x...x...x...x.' },
  toccata: { title: 'Toccata and Fugue', by: 'Bach, about 1704', bpm: 144, voice: 'organ', cutoff: 3600, bass: DRIVE,
    lead: 'A5:1 G5:1 A5:14 | G5:2 F5:2 E5:2 D5:2 C#5:4 D5:4 | A4:1 G4:1 A4:14 | E4:4 F4:4 C#4:4 D4:4 |'
      + ' A5:1 G5:1 A5:14 | G5:2 F5:2 E5:2 D5:2 C#5:4 D5:4 | C#5:4 E5:4 G5:4 A#5:4 | A5:8 F#5:8 |'
      + ' A4:1 A5:1 G5:1 A5:1 F5:1 A5:1 E5:1 A5:1 D5:1 A5:1 C#5:1 A5:1 D5:1 A5:1 E5:1 A5:1 | F5:1 A5:1 A4:1 A5:1 B4:1 A5:1 C#5:1 A5:1 D5:1 A5:1 C#5:1 A5:1 D5:1 A5:1 E5:1 A5:1 |'
      + ' F5:1 D6:1 E5:1 D6:1 F5:1 D6:1 G5:1 D6:1 A5:1 D6:1 G5:1 D6:1 A5:1 D6:1 A#5:1 D6:1 | C6:1 A5:1 A#5:1 G5:1 A5:1 F5:1 G5:1 E5:1 F5:1 D5:1 E5:1 C#5:1 D5:4 |',
    chords: 'Dm Dm Gm A Dm Dm A Dm Dm Dm Gm A A A A D Dm A Dm A Dm Gm F A',
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.xx' },
  cancan: { title: 'Can-Can and William Tell', by: 'Offenbach, 1858, and Rossini, 1829', bpm: 148, voice: 'square', cutoff: 3400, bass: GALLOP,
    lead: `${cancan} D5:2 D6:2 C#6:2 B5:2 A5:2 G5:2 F#5:2 E5:2 | ${cancan} D5:4 A5:4 E5:2 F#5:2 D5:4 | ${cancan} D5:2 D6:2 C#6:2 B5:2 A5:2 G5:2 F#5:2 E5:2 | ${cancan} D5:4 A5:4 E5:2 F#5:2 D5:2 D5:1 D5:1 |`
      + `${tell} D6:5 C6:1 B5:1 A5:1 G5:2 B5:2 G5:2 D5:1 D5:1 | ${tell} D6:5 C6:1 B5:1 A5:1 G5:2 B5:2 G5:4 |`,
    chords: 'D D D D A A D A D D D D A A D D D D D D A A D A D D D D A A D D G G G D G G D G G G G D G G D G',
    kick: 'x...x...x...x...', snare: '..x...x...x...xx', hat: 'x.xxx.xxx.xxx.xx' },
  turca: { title: 'Rondo alla Turca', by: 'Mozart, about 1783', bpm: 136, voice: 'square', cutoff: 5200, bass: [0, _, 12, _, 12, _, 12, _, 0, _, 12, _, 12, _, 12, _],
    lead: `${turca} B4:1 A4:1 G#4:1 A4:1 | ${turca} E5:2 F5:2 |`
      + ' G5:2 G5:2 A5:1 G5:1 F5:1 E5:1 D5:4 E5:2 F5:2 | G5:2 G5:2 A5:1 G5:1 F5:1 E5:1 D5:4 C5:2 D5:2 | E5:2 E5:2 F5:1 E5:1 D5:1 C5:1 B4:4 C5:2 D5:2 | E5:2 E5:2 F5:1 E5:1 D5:1 C5:1 B4:4 B4:1 A4:1 G#4:1 A4:1 |',
    chords: 'Am Am Am Am Em Em Em Em Am Am Am Am Em Em Em Em C G C G Am E Am E',
    kick: 'x...x...x...x...', snare: '....x.......x.x.', hat: '..x...x...x...x.' },
  comeatme: { title: 'Come At Me Bro', by: 'Last Action Hero', bpm: 156, voice: 'square', cutoff: 3200, chords: 'Am Am Am Am F F G G Am Am Am Am F F G G', bass: [0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 0, 10, 0, 7, 0],
    lead: 'A4:2 A4:2 C5:2 D5:1 E5:2 E5:2 D5:1 C5:2 A4:2 | A4:2 A4:2 C5:2 D5:1 G5:2 E5:2 D5:1 E5:4 | F5:2 E5:2 C5:2 A4:1 C5:2 A4:2 F4:1 A4:2 C5:2 | D5:2 B4:2 D5:2 G5:1 F#5:2 G5:2 D5:1 B4:2 D5:2 |'
      + ' A5:3 G5:3 E5:2 D5:2 E5:4 C5:2 | E5:3 D5:3 C5:2 A4:4 C5:1 D5:1 E5:2 | F5:3 E5:3 C5:2 F5:2 A5:4 F5:2 | G5:3 F#5:3 D5:2 B4:2 D5:2 G5:2 B5:2 |',
    kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.xx' },
  swamp: { title: 'Swamp Run', by: 'Last Action Hero', bpm: 168, voice: 'square', cutoff: 3200, chords: 'Em Em G G Am Am B B', bass: [0, _, 12, 0, _, 0, 12, _, 0, _, 12, 0, _, 7, 10, 12],
    lead: 'E5:2 G5:2 B5:3 A5:2 G5:2 E5:5 | D5:2 G5:2 B5:3 D6:2 B5:2 G5:5 | E5:2 A5:2 C6:3 B5:2 A5:2 E5:3 G5:2 | F#5:2 B5:2 D#6:3 B5:2 F#5:2 D#5:2 F#5:2 B5:1 |',
    kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.' },
};
export const DIAL = Object.keys(SONGS);

// Played by the game itself, not on the dial.
export const CUES = {
  menu: { bpm: 104, voice: 'square', cutoff: 3200, chords: 'Am Am F F C C G G', bass: [0, _, _, 0, _, _, 12, _, 0, _, _, 0, _, 7, _, _],
    lead: 'A4:3 C5:3 E5:2 D5:2 C5:6 | A4:3 C5:3 F5:2 E5:2 C5:6 | G4:3 C5:3 E5:2 G5:2 E5:2 D5:2 C5:2 | B4:3 D5:3 G5:2 F#5:2 D5:6 |', kick: 'x.......x.......', snare: '....x.......x...', hat: '..x...x...x...x.' },
  boss: { bpm: 178, voice: 'square', cutoff: 3200, chords: 'Em Em Em Em F F D D', bass: [0, 0, 0, 12, 0, 0, 13, 0, 0, 0, 12, 0, 0, 10, 0, 1],
    lead: 'E4:3 F4:3 E4:2 B4:2 A#4:2 F4:2 E4:2 | E4:3 F4:3 E4:2 E5:2 D#5:2 B4:2 A#4:2 | F4:3 A4:3 C5:2 F5:2 E5:2 C5:2 A4:2 | D4:2 F4:2 A4:2 D5:2 C5:2 A4:2 G#4:2 B4:2 |', kick: 'x.x...x.x.x...x.', snare: '....x..x....x.x.', hat: 'xxxxxxxxxxxxxxxx' },
};

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = (s) => SEMI[s[0]] + (s[1] === '#' ? 1 : 0);
// Turns the written tune into step -> [midi note, length] and one [root, third] per half bar.
export function compile(k) {
  const notes = new Map(); let at = 0;
  for (const t of k.lead.split(/[\s|]+/).filter(Boolean)) { const [n, l] = t.split(':'), len = +l; if (n !== '-') notes.set(at, [12 * (+n.at(-1) + 1) + pitch(n), len]); at += len; }
  const chords = k.chords.split(' ').map((c) => { const p = pitch(c); return [(p < 4 ? 48 : 36) + p, c.endsWith('m') ? 3 : 4]; });
  return { ...k, notes, chords, steps: at };
}
