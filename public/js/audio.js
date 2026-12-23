// Web Audio 효과음 v2.0 — 도끼 타격, 나무 쓰러짐, 줍기 팝, 코인 짤랑, 건설 팡파레
let ctx = null;
let muted = false;
let windNode = null;
let bgmEl = null;

function ensureBgm() {
  if (!bgmEl) {
    bgmEl = new Audio('./audio/bgm.mp3');
    bgmEl.loop = true;
    bgmEl.volume = 0.36;
  }
  return bgmEl;
}

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}
export function setMuted(m) {
  muted = m;
  if (m) {
    stopWind();
    if (bgmEl) bgmEl.pause();
  } else {
    startBgm();
  }
}
export function startBgm() {
  if (muted || document.hidden) return;
  const b = ensureBgm();
  if (b.paused) b.play().catch(() => {});
}
export function pauseBgm() {
  if (bgmEl && !bgmEl.paused) bgmEl.pause();
}
export function unlock() {
  ac();
  startBgm();
}

function tone(freq, dur, { type = 'sine', vol = 0.14, delay = 0, slide = 0 } = {}) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.04);
}

export const sfx = {
  chop() { tone(190 + Math.random() * 40, 0.08, { type: 'triangle', vol: 0.18, slide: -95 }); tone(420, 0.04, { type: 'square', vol: 0.04 }); },
  mine() { tone(980 + Math.random() * 160, 0.09, { type: 'triangle', vol: 0.12, slide: -300 }); },
  hunt() { tone(310, 0.09, { type: 'sawtooth', vol: 0.09, slide: -150 }); },
  timber() { tone(140, 0.22, { type: 'triangle', vol: 0.2, slide: -80 }); tone(90, 0.28, { type: 'sine', vol: 0.16, delay: 0.08, slide: -40 }); },
  pop() { tone(520 + Math.random() * 180, 0.07, { type: 'sine', vol: 0.12, slide: 260 }); },
  coin() { tone(1318, 0.09, { type: 'sine', vol: 0.12 }); tone(1760, 0.16, { type: 'sine', vol: 0.12, delay: 0.06 }); },
  throwItem() { tone(440 + Math.random() * 90, 0.05, { type: 'triangle', vol: 0.07, slide: 140 }); },
  click() { tone(680, 0.045, { type: 'triangle', vol: 0.06 }); },
  upgrade() { [523, 659, 784].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.13, delay: i * 0.06 })); },
  levelUp() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.42, { type: 'sine', vol: 0.14, delay: i * 0.09 })); },
  heart() { tone(660, 0.15, { type: 'sine', vol: 0.14 }); tone(990, 0.28, { type: 'sine', vol: 0.12, delay: 0.11 }); },
  comment() { tone(880, 0.08, { type: 'triangle', vol: 0.1 }); tone(1175, 0.14, { type: 'triangle', vol: 0.1, delay: 0.08 }); },
  error() { tone(210, 0.16, { type: 'sawtooth', vol: 0.06, slide: -50 }); },
  warn() { [0, 0.32].forEach((d) => tone(440, 0.22, { type: 'square', vol: 0.05, delay: d, slide: -120 })); },
  success() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, { type: 'triangle', vol: 0.12, delay: i * 0.08 })); },
  fire() { tone(140, 0.22, { type: 'sawtooth', vol: 0.06, slide: 200 }); },
};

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
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.32, a.currentTime + 2);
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
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
    src.stop(ctx.currentTime + 1.3); lfo.stop(ctx.currentTime + 1.3);
  } catch {}
}
