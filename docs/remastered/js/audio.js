// Sound effects and most music are synthesised at run time. Songs live in songs.js.
import { SONGS, CUES, compile } from './songs.js';

let ctx, master, musicBus, sfxBus, noiseBuf, timer, step = 0, nextT = 0, track = null, song = null, held = false, muted = false;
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
  sync();
}
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.02); }
export function suspend(on) { held = on; if (!ctx) return; sync(); if (on) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {}); }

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
  static: (t) => { N(t, 0.2, 0.26, 1200, 'bandpass', 5200); N(t + 0.1, 0.16, 0.2, 4200, 'bandpass', 900); T('sine', 1900, 520, t, 0.2, 0.05); },
  click: (t) => T('square', 620, 880, t, 0.06, 0.12), move: (t) => T('square', 440, 440, t, 0.03, 0.07),
};
const GAP = { hit: 0.03, tick: 0.04, shoot: 0.05, pop: 0.04, boom: 0.06, ko: 0.05, fire: 0.07, swing: 0.05, buzz: 0.12, splash: 0.1, land: 0.05 };

export function sfx(name) {
  if (!ctx || ctx.state !== 'running' || muted) return;
  const t = ctx.currentTime; if (t - (last[name] || -9) < (GAP[name] || 0.02)) return;
  last[name] = t; const f = SFX[name]; if (f) f(t + 0.001);
}

// ---- music: a small step sequencer, plus a player for recorded songs -----
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const compiled = {}, players = {};
const find = (id) => SONGS[id] || CUES[id];

export function music(name) {
  if (track === name) return;
  track = name; song = null; step = 0; if (ctx) nextT = ctx.currentTime + 0.06; sync();
}
export const playing = () => track;

// Makes what is sounding match `track`. Safe to call at any time, any number of times.
function sync() {
  if (!ctx) return;
  const k = track && find(track), rec = k && k.file && !(players[track] && players[track].dead) ? player(track, k) : null;
  for (const p of Object.values(players)) if (p !== rec && !p.el.paused) { p.el.pause(); p.el.currentTime = 0; }
  // If a recording can't load, the game's own theme fills in.
  song = !k || rec ? null : (compiled[track] = compiled[track] || compile(k.file ? SONGS.comeatme : k));
  if (rec && !held && rec.el.paused) rec.el.play().catch(() => { /* blocked until the next tap, when unlock() tries again */ });
  if (rec && held) rec.el.pause();
  if (song && !timer) startClock(); else if (!song && timer) { clearInterval(timer); timer = null; }
}
function player(id, k) {
  if (players[id]) return players[id];
  const el = new Audio(new URL('../' + k.file, import.meta.url).href), g = ctx.createGain(), p = { el, dead: false };
  el.loop = true; g.gain.value = k.vol || 1; ctx.createMediaElementSource(el).connect(g); g.connect(musicBus);
  el.addEventListener('error', () => { p.dead = true; if (track === id) { step = 0; sync(); } });
  return (players[id] = p);
}
function startClock() { nextT = Math.max(nextT, ctx.currentTime + 0.05); timer = setInterval(pump, 30); }
function pump() {
  if (!song || ctx.state !== 'running') return;
  if (nextT < ctx.currentTime - 0.3) nextT = ctx.currentTime + 0.05; // resumed from the background
  while (nextT < ctx.currentTime + 0.14) {
    // `accel` songs get faster and faster over two passes, then drop back.
    const bpm = song.bpm * (1 + (song.accel || 0) * (step % (song.steps * 2)) / (song.steps * 2));
    play(song, step, nextT, 60 / bpm / 4); nextT += 60 / bpm / 4 * (step % 2 ? 0.96 : 1.04); step++;
  }
}
function play(k, s, t, q) {
  const i = s % 16, at = s % k.steps, pass = Math.floor(s / k.steps) % 3, [root, third] = k.chords[Math.floor(at / 8) % k.chords.length], M = musicBus;
  const b = k.bass[i]; if (b !== null) tone(M, 'sawtooth', hz(root - 12 + b), hz(root - 12 + b), t, q * 1.3, 0.42, 620);
  const n = k.notes.get(at);
  if (n) {
    const f = hz(n[0]), dur = q * Math.max(1.6, n[1] * 1.05), v = k.gain || 1;
    if (k.voice === 'organ') { tone(M, 'square', f, f, t, dur * 1.3, 0.12, k.cutoff); tone(M, 'triangle', f * 2, f * 2, t, dur * 1.3, 0.1); tone(M, 'sawtooth', f / 2, f / 2, t, dur * 1.3, 0.09, 1800); }
    else { tone(M, k.voice, f, f, t, dur, 0.15 * v, k.cutoff); tone(M, k.voice, f * 1.006, f * 1.006, t, dur, 0.08 * v, k.cutoff * 0.8); }
    if (pass) tone(M, 'triangle', f * 2, f * 2, t, dur, 0.1 * v);
  }
  if (i % 2 === 0) { const c = [0, third, 7, 12][(i / 2 + Math.floor(s / 16)) % 4]; tone(M, 'triangle', hz(root + 24 + c), hz(root + 24 + c), t, q * 1.1, pass === 2 ? 0.13 : 0.09); }
  if (k.kick[i] === 'x') tone(M, 'sine', 150, 42, t, 0.13, 0.85);
  if (k.snare[i] === 'x') { noise(M, t, 0.13, 0.42, 1900, 'highpass'); tone(M, 'triangle', 210, 120, t, 0.08, 0.3); }
  if (k.hat[i] === 'x') noise(M, t, 0.035, 0.13, 8000, 'highpass');
}
