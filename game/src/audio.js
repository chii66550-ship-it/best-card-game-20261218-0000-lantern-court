// audio.js — every sound is synthesised with WebAudio; no audio files.
// A soft pentatonic pluck loop under the duel, card swishes, chimes that
// climb with your combo, and a low drum when a blow lands through guard.

let ctx = null;
let master = null;
let muted = false;
let musicTimer = null;
let step = 0;

export function ensureAudio() {
  if (ctx) { if (ctx.state === "suspended") ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, { type = "sine", at = 0, dur = 0.25, gain = 0.16, slide = 0 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t); osc.stop(t + dur + 0.05);
}

function noise({ at = 0, dur = 0.18, gain = 0.12, freq = 1400 } = {}) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + at;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = "bandpass"; filter.frequency.value = freq; filter.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t);
}

export const sfx = {
  draw()    { noise({ dur: 0.12, gain: 0.07, freq: 2200 }); },
  play()    { noise({ dur: 0.16, gain: 0.13, freq: 1100 }); tone(392, { type: "triangle", dur: 0.14, gain: 0.08 }); },
  strike()  { noise({ dur: 0.2, gain: 0.16, freq: 700 }); tone(120, { type: "sine", dur: 0.32, gain: 0.22, slide: -60 }); },
  blocked() { tone(660, { type: "square", dur: 0.1, gain: 0.05 }); tone(880, { type: "square", at: 0.05, dur: 0.12, gain: 0.045 }); },
  mend()    { [523, 659, 784].forEach((f, i) => tone(f, { type: "sine", at: i * 0.07, dur: 0.3, gain: 0.09 })); },
  guard()   { tone(262, { type: "triangle", dur: 0.3, gain: 0.12 }); tone(392, { type: "triangle", at: 0.06, dur: 0.3, gain: 0.09 }); },
  fortune() { [880, 1175, 1568].forEach((f, i) => tone(f, { type: "triangle", at: i * 0.05, dur: 0.22, gain: 0.08 })); },
  combo(n)  { const base = 523 * Math.pow(2, Math.min(n, 8) / 12); tone(base, { type: "triangle", dur: 0.2, gain: 0.11 }); tone(base * 1.5, { at: 0.06, dur: 0.24, gain: 0.09 }); },
  hurt()    { tone(196, { type: "sawtooth", dur: 0.25, gain: 0.07, slide: -70 }); },
  turn()    { tone(440, { type: "sine", dur: 0.16, gain: 0.07 }); tone(587, { at: 0.09, dur: 0.2, gain: 0.07 }); },
  denied()  { tone(185, { type: "square", dur: 0.14, gain: 0.05 }); },
  win()     { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, { type: "triangle", at: i * 0.13, dur: 0.42, gain: 0.12 })); },
  lose()    { [392, 370, 349, 311].forEach((f, i) => tone(f, { type: "triangle", at: i * 0.2, dur: 0.5, gain: 0.11 })); },
};

// A quiet lantern-lit loop: plucked pentatonic notes over a slow bass pulse.
const SCALE = [262, 294, 330, 392, 440, 523, 587, 659];
const PATTERN = [0, 2, 4, 3, 5, 4, 2, 1, 0, 2, 4, 6, 5, 4, 3, 2];
export function startMusic() {
  ensureAudio();
  if (!ctx || musicTimer) return;
  musicTimer = setInterval(() => {
    if (muted || !ctx) return;
    const note = SCALE[PATTERN[step % PATTERN.length]];
    tone(note, { type: "triangle", dur: 0.9, gain: 0.035 });
    if (step % 8 === 0) tone(131, { type: "sine", dur: 1.6, gain: 0.05 });
    if (step % 8 === 4) tone(98, { type: "sine", dur: 1.6, gain: 0.045 });
    step++;
  }, 430);
}
