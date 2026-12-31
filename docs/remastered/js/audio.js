// Sound effects and most music are synthesised at run time. Songs live in songs.js.
import { SONGS, CUES, compile } from './songs.js';

let ctx, master, musicBus, pump, echo, sfxBus, noiseBuf, timer, step = 0, nextT = 0, track = null, song = null, held = false, muted = false;
const last = {};

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.8; master.connect(comp);
    musicBus = ctx.createGain(); musicBus.gain.value = 0.34; musicBus.connect(master);
    // Bass and pads go through `pump`, which ducks on every kick. `echo` is a dark tape delay.
    pump = ctx.createGain(); pump.connect(musicBus);
    echo = ctx.createDelay(1); const back = ctx.createGain(), dull = ctx.createBiquadFilter(); back.gain.value = 0.38; dull.type = 'lowpass'; dull.frequency.value = 2200; echo.connect(dull); dull.connect(back); back.connect(echo); dull.connect(musicBus);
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
function startClock() { nextT = Math.max(nextT, ctx.currentTime + 0.05); timer = setInterval(tick, 30); }
function tick() {
  if (!song || ctx.state !== 'running') return;
  if (nextT < ctx.currentTime - 0.3) nextT = ctx.currentTime + 0.05; // resumed from the background
  while (nextT < ctx.currentTime + 0.14) {
    // `accel` songs get faster and faster over two passes, then drop back.
    const bpm = song.bpm * (1 + (song.accel || 0) * (step % (song.steps * 2)) / (song.steps * 2));
    play(song, step, nextT, 60 / bpm / 4); nextT += 60 / bpm / 4 * (step % 2 ? 0.96 : 1.04); step++;
  }
}
// One synth voice: saws or squares a few cents apart through a filter that closes, with some echo.
function lead(k, f, t, dur, vol) {
  const g = ctx.createGain(), send = ctx.createGain(), lp = ctx.createBiquadFilter(), pluck = k.voice === 'pluck', moog = k.voice === 'moog';
  const len = pluck ? Math.min(dur, 0.2) : dur; lp.type = 'lowpass'; lp.Q.value = moog ? 9 : pluck ? 5 : 2;
  lp.frequency.setValueAtTime(k.cutoff * (moog ? 0.5 : 1), t); if (moog) lp.frequency.linearRampToValueAtTime(k.cutoff * 1.3, t + 0.05); lp.frequency.exponentialRampToValueAtTime(k.cutoff * 0.35, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.setTargetAtTime(vol * 0.7, t + 0.02, 0.08); g.gain.setTargetAtTime(0, t + len * 0.85, 0.035);
  const parts = k.voice === 'organ' ? [['square', 1, 0.5], ['sawtooth', 0.5, 0.5], ['triangle', 2, 0.7], ['sawtooth', 1.006, 0.4]] : k.voice === 'square' ? [['square', 1, 0.7], ['square', 1.007, 0.4], ['sawtooth', 0.5, 0.25]] : moog ? [['sawtooth', 1, 0.7], ['sawtooth', 0.5, 0.6], ['square', 1.006, 0.3]] : [['sawtooth', 0.994, 0.6], ['sawtooth', 1.006, 0.6], ['square', 1, 0.25]];
  for (const [type, m, v] of parts) { const o = ctx.createOscillator(), a = ctx.createGain(); o.type = type; o.frequency.value = f * m; a.gain.value = v; o.connect(a); a.connect(lp); o.start(t); o.stop(t + len + 0.25); }
  send.gain.value = 0.4; lp.connect(g); g.connect(musicBus); g.connect(send); send.connect(echo);
}
function pad(root, third, t, dur, open) {
  const lp = ctx.createBiquadFilter(), g = ctx.createGain(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(open, t + dur * 0.7);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.055, t + 0.06); g.gain.setTargetAtTime(0, t + dur * 0.92, 0.06); lp.connect(g); g.connect(pump);
  for (const n of [0, third, 7]) for (const d of [-7, 7]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(root + 12 + n); o.detune.value = d; o.connect(lp); o.start(t); o.stop(t + dur + 0.4); }
}
// The big 80s snare: a loud room that's cut off dead.
function gated(t) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 0.5;
  g.gain.setValueAtTime(0.62, t); g.gain.linearRampToValueAtTime(0.26, t + 0.05); g.gain.setValueAtTime(0.26, t + 0.17); g.gain.linearRampToValueAtTime(0, t + 0.19); s.connect(f); f.connect(g); g.connect(musicBus); s.start(t, Math.random() * 0.5); s.stop(t + 0.2);
  tone(musicBus, 'triangle', 230, 130, t, 0.12, 0.34);
}
function play(k, s, t, q) {
  const i = s % 16, at = s % k.steps, pass = Math.floor(s / k.steps) % 3, [root, third] = k.chords[Math.floor(at / 8) % k.chords.length], M = musicBus, fill = at >= k.steps - 8;
  if (i === 0) echo.delayTime.setTargetAtTime(Math.min(0.9, q * 3), t, 0.05);
  if (k.kick[i] === 'x') { tone(M, 'sine', 165, 44, t, 0.17, 0.95); pump.gain.setValueAtTime(0.3, t); pump.gain.linearRampToValueAtTime(1, t + q * 3); }
  const b = k.bass[i]; if (b !== null) { const f = hz(root - 12 + b); tone(pump, 'sawtooth', f, f, t, q * 1.25, 0.4, 900); tone(pump, 'square', f, f, t, q * 1.1, 0.16, 500); }
  if (at % 8 === 0) pad(root, third, t, q * 8, 900 + pass * 500);
  const n = k.notes.get(at);
  if (n) { const v = 0.15 * (k.gain || 1), dur = q * Math.max(1.5, n[1] * 1.02); lead(k, hz(n[0]), t, dur, v); if (pass === 2) tone(M, 'triangle', hz(n[0] + 12), hz(n[0] + 12), t, dur, 0.08); }
  // A sixteenth-note arpeggio joins on the second time round.
  if (pass && i % 2 === 1 || pass === 2) { const c = [0, third, 7, 12, 7, third][(s % 6)]; tone(M, 'square', hz(root + 24 + c), hz(root + 24 + c), t, q * 0.9, 0.045, 2600); }
  if (k.snare[i] === 'x') gated(t);
  if (fill && i % 2 === 0) { const f = 230 - (i % 8) * 18; tone(M, 'sine', f, f * 0.5, t, 0.2, 0.4); }
  if (k.hat[i] === 'x') noise(M, t, i % 4 === 2 ? 0.09 : 0.03, 0.12, 8500, 'highpass');
}
