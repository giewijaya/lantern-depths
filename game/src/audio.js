// Tiny synthesized sound: footsteps, pickups, the key, a shade's whisper and
// the gate opening. Everything is WebAudio oscillators and filtered noise, so
// the game ships no audio files and stays offline. Sound starts on the first
// user gesture, as browsers require; staged screenshots stay silent.

let ctx = null;
let master = null;
let muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone(freq, dur, { type = 'sine', gain = 0.15, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.08, freq = 800, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  step() { noise(0.05, { gain: 0.03, freq: 500 }); },
  bump() { tone(90, 0.09, { type: 'triangle', gain: 0.1, slide: -30 }); },
  gem(n = 0) { tone(880 + n * 90, 0.14, { gain: 0.12 }); tone(1320 + n * 90, 0.18, { gain: 0.08, delay: 0.05 }); },
  key() { [660, 880, 1180].forEach((f, i) => tone(f, 0.16, { type: 'triangle', gain: 0.14, delay: i * 0.08 })); },
  oil() { tone(420, 0.2, { gain: 0.1, slide: 260 }); },
  hurt() { tone(220, 0.25, { type: 'sawtooth', gain: 0.12, slide: -140 }); noise(0.15, { gain: 0.06, freq: 1400 }); },
  shadeNear() { noise(0.5, { gain: 0.05, freq: 1900 }); },
  gate() { tone(130, 0.7, { type: 'triangle', gain: 0.16, slide: 60 }); noise(0.6, { gain: 0.05, freq: 300 }); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, { type: 'triangle', gain: 0.15, delay: i * 0.12 })); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, { type: 'triangle', gain: 0.13, delay: i * 0.16 })); },
  click() { tone(700, 0.06, { type: 'triangle', gain: 0.08 }); },
};
