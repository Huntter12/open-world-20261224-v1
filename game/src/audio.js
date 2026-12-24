// Sunfall Vale synth audio: a warm plucked-string loop, soft bass, and
// hand-made sound effects. Everything is WebAudio oscillators and noise;
// no samples, no network. Audio starts on the first player input.

let ctx = null;
let master = null;
let musicGain = null;
let engine = null;
let engineGain = null;
let muted = false;
let step = 0;
let nextNoteAt = 0;

// A sunny pentatonic figure in D major, two bars of eighth notes.
const MELODY = [587.33, 739.99, 880.0, 739.99, 659.25, 587.33, 493.88, 587.33,
  587.33, 739.99, 987.77, 880.0, 739.99, 659.25, 587.33, 0];
const BASS = [146.83, 0, 220.0, 0, 196.0, 0, 220.0, 0,
  146.83, 0, 220.0, 0, 164.81, 0, 146.83, 0];

export function startAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.9;
  master.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.34;
  musicGain.connect(master);
  nextNoteAt = ctx.currentTime + 0.1;
  // The sun-cart engine: a low sawtooth hum whose pitch follows speed.
  engine = ctx.createOscillator();
  engine.type = 'sawtooth';
  engine.frequency.value = 55;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  engine.connect(filter).connect(engineGain).connect(master);
  engine.start();
}

function pluck(freq, at, dur, gain, dest) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, at);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(dest);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

export function updateMusic() {
  if (!ctx) return;
  const eighth = 0.27;
  while (nextNoteAt < ctx.currentTime + 0.35) {
    const i = step % 16;
    if (MELODY[i]) pluck(MELODY[i], nextNoteAt, 0.5, 0.5, musicGain);
    if (BASS[i]) pluck(BASS[i], nextNoteAt, 0.8, 0.55, musicGain);
    if (i % 4 === 2) pluck(MELODY[i] * 2, nextNoteAt, 0.3, 0.1, musicGain);
    nextNoteAt += eighth;
    step++;
  }
}

export function setEngine(speedRatio, driving) {
  if (!ctx || !engine) return;
  const t = ctx.currentTime;
  engine.frequency.setTargetAtTime(52 + Math.abs(speedRatio) * 95, t, 0.08);
  engineGain.gain.setTargetAtTime(driving ? 0.05 + Math.abs(speedRatio) * 0.05 : 0, t, 0.1);
}

function tone(freq, dur, gain, type = 'sine', slideTo = null, delay = 0) {
  if (!ctx) return;
  const at = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, at);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(gain, at + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(master);
  osc.start(at);
  osc.stop(at + dur + 0.05);
}

function noiseBurst(dur, gain, freqFrom, freqTo) {
  if (!ctx) return;
  const at = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(freqFrom, at);
  filter.frequency.exponentialRampToValueAtTime(freqTo, at + dur);
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(at);
}

export const sfx = {
  coin() { tone(1318.5, 0.16, 0.16, 'sine'); tone(1760, 0.24, 0.14, 'sine', null, 0.06); },
  pickup() { tone(880, 0.18, 0.18, 'triangle', 1318.5); },
  talk() { tone(659.25, 0.12, 0.12, 'triangle'); tone(880, 0.14, 0.1, 'triangle', null, 0.07); },
  quest() { [587.33, 739.99, 880, 1174.66].forEach((f, i) => tone(f, 0.4, 0.18, 'triangle', null, i * 0.11)); },
  bell() { tone(1046.5, 1.4, 0.2, 'sine'); tone(1568, 1.1, 0.08, 'sine'); tone(2093, 0.7, 0.04, 'sine'); },
  dash() { noiseBurst(0.22, 0.16, 500, 1800); },
  hop() { tone(392, 0.16, 0.1, 'sine', 659.25); },
  bump() { tone(130, 0.14, 0.16, 'sine', 82); noiseBurst(0.08, 0.06, 300, 140); },
  splash() { noiseBurst(0.35, 0.1, 900, 300); },
  win() { [587.33, 739.99, 880, 1174.66, 1479.98, 1760].forEach((f, i) => tone(f, 0.7, 0.2, 'triangle', null, i * 0.16)); },
  click() { tone(987.77, 0.07, 0.08, 'triangle'); },
};

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.9;
  return muted;
}
export function isMuted() { return muted; }
