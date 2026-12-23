// Web Audio 효과음 — 파일 없이 합성
let ctx = null;
let muted = false;
let windNode = null;

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function setMuted(m) { muted = m; if (m) stopWind(); }
export function unlock() { ac(); }

function tone(freq, dur, { type = 'sine', vol = 0.15, delay = 0, slide = 0 } = {}) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
  tap() { tone(520 + Math.random() * 120, 0.09, { type: 'triangle', vol: 0.12, slide: 200 }); },
  click() { tone(700, 0.05, { type: 'square', vol: 0.04 }); },
  upgrade() { [523, 659, 784].forEach((f, i) => tone(f, 0.18, { type: 'triangle', vol: 0.12, delay: i * 0.07 })); },
  levelUp() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.5, { type: 'sine', vol: 0.14, delay: i * 0.11 })); [1568, 2093].forEach((f, i) => tone(f, 0.8, { type: 'triangle', vol: 0.05, delay: 0.55 + i * 0.12 })); },
  heart() { tone(660, 0.15, { type: 'sine', vol: 0.14 }); tone(990, 0.3, { type: 'sine', vol: 0.12, delay: 0.12 }); },
  comment() { tone(880, 0.08, { type: 'triangle', vol: 0.1 }); tone(1175, 0.14, { type: 'triangle', vol: 0.1, delay: 0.08 }); },
  error() { tone(220, 0.18, { type: 'sawtooth', vol: 0.06, slide: -60 }); },
  warn() { [0, 0.35].forEach((d) => tone(440, 0.25, { type: 'square', vol: 0.05, delay: d, slide: -120 })); },
  success() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, { type: 'triangle', vol: 0.12, delay: i * 0.09 })); },
  fire() { tone(140, 0.25, { type: 'sawtooth', vol: 0.05, slide: 200 }); },
};

// 눈보라 바람(노이즈) — 이벤트 중에만 재생
export function startWind() {
  if (muted || windNode) return;
  const a = ac(); if (!a) return;
  const len = a.sampleRate * 2;
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
  const src = a.createBufferSource(); src.buffer = buf; src.loop = true;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.8;
  const lfo = a.createOscillator(), lg = a.createGain();
  lfo.frequency.value = 0.15; lg.gain.value = 300; lfo.connect(lg).connect(f.frequency);
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.35, a.currentTime + 2);
  src.connect(f).connect(g).connect(a.destination);
  src.start(); lfo.start();
  windNode = { src, lfo, g };
}
export function stopWind() {
  if (!windNode || !ctx) { windNode = null; return; }
  const { src, lfo, g } = windNode;
  windNode = null;
  try {
    g.gain.cancelScheduledValues(ctx.currentTime);
    g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.5);
    src.stop(ctx.currentTime + 1.6); lfo.stop(ctx.currentTime + 1.6);
  } catch {}
}
