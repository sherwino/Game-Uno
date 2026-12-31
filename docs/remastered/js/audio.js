// Every sound is synthesised at run time: no audio files, nothing to licence.
let ctx, master, musicBus, sfxBus, noiseBuf, timer, step = 0, nextT = 0, track = null, muted = false;
const last = {};

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(comp);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.34; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.6; sfxBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (track && !timer) startClock();
}
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.02); }
export function suspend(on) { if (!ctx) return; if (on) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); }

function tone(bus, type, f0, f1, t, dur, vol, cutoff) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  let out = o;
  if (cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(Math.max(80, cutoff * 0.3), t + dur); f.Q.value = 4; o.connect(f); out = f; }
  out.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.03);
}
function noise(bus, t, dur, vol, freq, type = 'bandpass', to) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noiseBuf; s.loop = true; f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}

const T = (...a) => tone(sfxBus, ...a), N = (...a) => noise(sfxBus, ...a);
const SFX = {
  jump: (t) => T('square', 210, 520, t, 0.13, 0.13), jump2: (t) => T('square', 330, 780, t, 0.13, 0.12), land: (t) => N(t, 0.07, 0.16, 260, 'lowpass'),
  dash: (t) => N(t, 0.24, 0.3, 700, 'bandpass', 2600), swing: (t) => N(t, 0.09, 0.2, 1500, 'bandpass', 700), swingBig: (t) => N(t, 0.16, 0.3, 1100, 'bandpass', 380),
  hit: (t) => { N(t, 0.08, 0.45, 900); T('square', 190, 70, t, 0.09, 0.22); }, hitBig: (t) => { N(t, 0.18, 0.6, 520, 'lowpass'); T('square', 150, 38, t, 0.22, 0.4); }, tick: (t) => T('square', 760, 340, t, 0.045, 0.08),
  shoot: (t) => { T('square', 880, 220, t, 0.09, 0.1); N(t, 0.04, 0.12, 3200); }, fire: (t) => N(t, 0.26, 0.24, 900, 'lowpass', 240),
  boom: (t) => { N(t, 0.6, 0.8, 1500, 'lowpass', 70); T('sine', 130, 30, t, 0.5, 0.6); }, pop: (t) => { N(t, 0.16, 0.34, 1700, 'lowpass', 300); T('square', 420, 90, t, 0.12, 0.14); },
  hurt: (t) => { T('sawtooth', 330, 90, t, 0.24, 0.3); N(t, 0.12, 0.3, 700); }, ko: (t) => T('sawtooth', 420, 60, t, 0.34, 0.2, 1800), eat: (t) => [523, 659, 784].forEach((f, i) => T('triangle', f, f, t + i * 0.06, 0.1, 0.3)),
  power: (t) => [392, 523, 659, 784, 1047].forEach((f, i) => T('square', f, f, t + i * 0.05, 0.12, 0.12)), ready: (t) => [784, 1175].forEach((f, i) => T('triangle', f, f, t + i * 0.09, 0.2, 0.3)),
  special: (t) => { T('sawtooth', 90, 900, t, 0.45, 0.3, 3000); N(t, 0.5, 0.3, 300, 'bandpass', 4000); }, deflect: (t) => { T('triangle', 1400, 2100, t, 0.16, 0.34); T('square', 700, 1400, t, 0.1, 0.1); },
  gong: (t) => { T('triangle', 196, 192, t, 0.9, 0.4); T('sine', 294, 290, t, 0.7, 0.24); N(t, 0.2, 0.2, 4000, 'highpass'); }, clear: (t) => [523, 659, 784, 1047].forEach((f, i) => T('square', f, f, t + i * 0.1, i > 2 ? 0.4 : 0.12, 0.14)),
  call: (t) => [660, 990].forEach((f, i) => T('square', f, f, t + i * 0.05, 0.1, 0.1)), buzz: (t) => T('sawtooth', 190, 280, t, 0.34, 0.1, 1400), fuse: (t) => { for (let i = 0; i < 7; i++) T('square', 900 + i * 90, 900 + i * 90, t + i * 0.1, 0.05, 0.1); },
  growl: (t) => { T('sawtooth', 92, 58, t, 0.6, 0.36, 700); N(t, 0.5, 0.16, 240, 'lowpass'); }, roar: (t) => { T('sawtooth', 170, 46, t, 1.1, 0.5, 1500); T('sawtooth', 121, 38, t, 1.2, 0.4, 900); N(t, 1, 0.4, 900, 'bandpass', 200); },
  chomp: (t) => { N(t, 0.1, 0.7, 1300); T('square', 110, 40, t, 0.16, 0.4); }, stomp: (t) => { T('sine', 110, 34, t, 0.24, 0.6); N(t, 0.14, 0.3, 300, 'lowpass'); }, splash: (t) => N(t, 0.4, 0.4, 2200, 'bandpass', 500),
  capsule: (t) => [880, 988, 880, 988].forEach((f, i) => T('triangle', f, f, t + i * 0.09, 0.08, 0.18)), motor: (t) => { for (let i = 0; i < 6; i++) T('sawtooth', 60 + i * 12, 50 + i * 12, t + i * 0.12, 0.13, 0.26, 500); }, putt: (t) => T('sawtooth', 78, 60, t, 0.16, 0.1, 360),
  click: (t) => T('square', 620, 880, t, 0.06, 0.12), move: (t) => T('square', 440, 440, t, 0.03, 0.07),
};
const GAP = { hit: 0.03, tick: 0.04, shoot: 0.05, pop: 0.04, boom: 0.06, ko: 0.05, fire: 0.07, swing: 0.05, buzz: 0.12, splash: 0.1, land: 0.05 };

export function sfx(name) {
  if (!ctx || ctx.state !== 'running' || muted) return;
  const t = ctx.currentTime; if (t - (last[name] || -9) < (GAP[name] || 0.02)) return;
  last[name] = t; const f = SFX[name]; if (f) f(t + 0.001);
}

// ---- music: a small step sequencer --------------------------------------
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const _ = null;
const TRACKS = {
  menu: { bpm: 104, roots: [45, 41, 48, 43], bass: [0, _, _, 0, _, _, 12, _, 0, _, _, 0, _, 7, _, _], lead: [
    [69, _, _, 72, _, _, 76, _, 74, _, 72, _, _, _, _, _], [69, _, _, 72, _, _, 77, _, 76, _, 72, _, _, _, _, _], [67, _, _, 72, _, _, 76, _, 79, _, 76, _, 74, _, 72, _], [71, _, _, 74, _, _, 79, _, 78, _, 74, _, _, _, _, _]], kick: 'x.......x.......', snare: '....x.......x...', hat: '..x...x...x...x.' },
  stage: { bpm: 156, roots: [45, 45, 41, 43], bass: [0, 0, 12, 0, 0, 12, 0, 7, 0, 0, 12, 0, 10, 0, 7, 0], lead: [
    [69, _, 69, _, 72, _, 74, 76, _, 76, _, 74, 72, _, 69, _], [69, _, 69, _, 72, _, 74, 79, _, 76, _, 74, 76, _, _, _], [77, _, 76, _, 72, _, 69, 72, _, 69, _, 65, 69, _, 72, _], [74, _, 71, _, 74, _, 79, 78, _, 79, _, 74, 71, _, 74, _],
    [81, _, _, 79, _, _, 76, _, 74, _, 76, _, _, _, 72, _], [76, _, _, 74, _, _, 72, _, 69, _, _, _, 72, 74, 76, _], [77, _, _, 76, _, _, 72, _, 77, _, 81, _, _, _, 77, _], [79, _, _, 78, _, _, 74, _, 71, _, 74, _, 79, _, 83, _]], kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.xx' },
  boat: { bpm: 168, roots: [40, 43, 45, 47], bass: [0, _, 12, 0, _, 0, 12, _, 0, _, 12, 0, _, 7, 10, 12], lead: [
    [76, _, 79, _, 83, _, _, 81, _, 79, _, 76, _, _, _, _], [74, _, 79, _, 83, _, _, 86, _, 83, _, 79, _, _, _, _], [76, _, 81, _, 84, _, _, 83, _, 81, _, 76, _, _, 79, _], [78, _, 83, _, 87, _, _, 83, _, 78, _, 75, _, 78, _, 83]], kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.' },
  boss: { bpm: 178, roots: [40, 40, 41, 38], bass: [0, 0, 0, 12, 0, 0, 13, 0, 0, 0, 12, 0, 0, 10, 0, 1], lead: [
    [64, _, _, 65, _, _, 64, _, 71, _, 70, _, 65, _, 64, _], [64, _, _, 65, _, _, 64, _, 76, _, 75, _, 71, _, 70, _], [65, _, _, 69, _, _, 72, _, 77, _, 76, _, 72, _, 69, _], [62, _, 65, _, 69, _, 74, _, 72, _, 69, _, 68, _, 71, _]], kick: 'x.x...x.x.x...x.', snare: '....x..x....x.x.', hat: 'xxxxxxxxxxxxxxxx' },
};

export function music(name) { if (track === name) return; track = name; step = 0; if (ctx) { nextT = ctx.currentTime + 0.06; if (name) startClock(); } if (!name && timer) { clearInterval(timer); timer = null; } }
function startClock() { if (timer) return; nextT = Math.max(nextT, ctx.currentTime + 0.05); timer = setInterval(pump, 30); }
function pump() {
  if (!track || !ctx || ctx.state !== 'running') return;
  if (nextT < ctx.currentTime - 0.3) nextT = ctx.currentTime + 0.05; // resumed from the background
  while (nextT < ctx.currentTime + 0.14) { play(TRACKS[track], step, nextT); nextT += 60 / TRACKS[track].bpm / 4 * (step % 2 ? 0.96 : 1.04); step++; }
}
function play(k, s, t) {
  const i = s % 16, bar = Math.floor(s / 16), root = k.roots[bar % k.roots.length], q = 60 / k.bpm / 4, M = musicBus;
  const b = k.bass[i]; if (b !== null) tone(M, 'sawtooth', hz(root - 12 + b), hz(root - 12 + b), t, q * 1.3, 0.42, 620);
  // Two bars of lead, then it breathes: the tune sits out every fourth pass.
  const l = k.lead[bar % k.lead.length][i], pass = Math.floor(bar / k.lead.length) % 4;
  if (l !== null && pass !== 3) { tone(M, 'square', hz(l), hz(l), t, q * 2.2, 0.15, 3200); tone(M, 'square', hz(l) * 1.006, hz(l) * 1.006, t, q * 2.2, 0.08, 2600); if (pass === 2) tone(M, 'triangle', hz(l + 12), hz(l + 12), t, q * 2, 0.1); }
  if (i % 2 === 0) { const third = root === 45 || root === 40 ? 3 : 4, n = [0, third, 7, 12][(i / 2 + bar) % 4]; tone(M, 'triangle', hz(root + 24 + n), hz(root + 24 + n), t, q * 1.1, 0.11); }
  if (k.kick[i] === 'x') tone(M, 'sine', 150, 42, t, 0.13, 0.85);
  if (k.snare[i] === 'x') { noise(M, t, 0.13, 0.42, 1900, 'highpass'); tone(M, 'triangle', 210, 120, t, 0.08, 0.3); }
  if (k.hat[i] === 'x') noise(M, t, 0.035, 0.13, 8000, 'highpass');
}
