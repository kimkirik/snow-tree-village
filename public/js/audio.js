// Web Audio API 순수 코드 합성 효과음 + 경량 힐링 펜타토닉 루프 (외부 음원 파일 없음 · 보이스 풀 제한)
let ctx = null;
let muted = false;
let unlocked = false;
let windNode = null;
let bgmTimer = null;
let bgmStep = 0;
let bgmAudio = null;
let bgmFailed = false;
let bgmTension = false;
let activeVoices = 0;
const MAX_VOICES = 8;
const lastPlayed = {};

const BGM_NOTES = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 440.0, 392.0];

function ac() {
  if (!ctx) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

export function setMuted(m) {
  muted = !!m;
  if (muted) {
    stopWind();
    pauseBgm();
  } else if (unlocked) {
    startBgm();
  }
}

export function setBgmTension(isBlizzard) {
  bgmTension = !!isBlizzard;
  if (bgmAudio) bgmAudio.volume = bgmTension ? 0.08 : 0.20;
}

export function startBgm() {
  if (muted || !unlocked || document.hidden) return;
  if (!bgmFailed) {
    if (!bgmAudio) {
      bgmAudio = new Audio('./audio/bgm.mp3');
      bgmAudio.loop = true;
      bgmAudio.preload = 'none';
      bgmAudio.volume = bgmTension ? 0.08 : 0.20;
      bgmAudio.onerror = () => { bgmFailed = true; startBgm(); };
    }
    if (bgmAudio.paused) {
      bgmAudio.play().catch(() => {
        bgmFailed = true;
        if (!bgmTimer) startSynthBgm();
      });
    }
    return;
  }
  startSynthBgm();
}

function startSynthBgm() {
  if (muted || !unlocked || document.hidden || bgmTimer) return;
  bgmTimer = setInterval(() => {
    if (muted || document.hidden || !unlocked) return;
    const f = BGM_NOTES[bgmStep % BGM_NOTES.length];
    bgmStep++;
    tone(f, 0.75, { type: 'sine', vol: bgmTension ? 0.015 : 0.025, slide: 0 });
  }, 1150);
}

export function pauseBgm() {
  if (bgmAudio && !bgmAudio.paused) bgmAudio.pause();
  if (bgmTimer) {
    clearInterval(bgmTimer);
    bgmTimer = null;
  }
}

export function unlock() {
  unlocked = true;
  ac();
  if (!muted) startBgm();
}

function canPlay(tag, minGapMs = 45) {
  if (muted || !unlocked || activeVoices >= MAX_VOICES) return false;
  const now = performance.now();
  if (tag && lastPlayed[tag] && now - lastPlayed[tag] < minGapMs) return false;
  if (tag) lastPlayed[tag] = now;
  return true;
}

function tone(freq, dur, { type = 'sine', vol = 0.14, delay = 0, slide = 0 } = {}) {
  if (muted || !unlocked || activeVoices >= MAX_VOICES) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(Math.max(30, freq), t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  activeVoices++;
  o.onended = () => { activeVoices = Math.max(0, activeVoices - 1); };
  o.start(t); o.stop(t + dur + 0.04);
}

export const sfx = {
  click() { if (canPlay('click', 40)) tone(680, 0.045, { type: 'triangle', vol: 0.07, slide: 120 }); },
  chop() {
    if (!canPlay('chop', 70)) return;
    const p = 180 + Math.random() * 55;
    tone(p, 0.075, { type: 'triangle', vol: 0.17, slide: -95 });
    tone(p * 2.1, 0.035, { type: 'square', vol: 0.035 });
  },
  woodGain() {
    if (!canPlay('woodGain', 55)) return;
    tone(560, 0.07, { type: 'sine', vol: 0.12, slide: 240 });
    tone(1046, 0.11, { type: 'triangle', vol: 0.08, delay: 0.04 });
  },
  bagFull() {
    if (!canPlay('bagFull', 400)) return;
    tone(160, 0.15, { type: 'sawtooth', vol: 0.08, slide: -40 });
    tone(130, 0.18, { type: 'sawtooth', vol: 0.07, delay: 0.12, slide: -30 });
  },
  mine() { if (canPlay('mine', 70)) tone(980 + Math.random() * 160, 0.09, { type: 'triangle', vol: 0.12, slide: -300 }); },
  hunt() { if (canPlay('hunt', 70)) tone(310, 0.09, { type: 'sawtooth', vol: 0.09, slide: -150 }); },
  timber() {
    if (!canPlay('timber', 120)) return;
    tone(140, 0.22, { type: 'triangle', vol: 0.19, slide: -80 });
    tone(90, 0.28, { type: 'sine', vol: 0.15, delay: 0.08, slide: -40 });
  },
  pop() { if (canPlay('pop', 45)) tone(520 + Math.random() * 180, 0.07, { type: 'sine', vol: 0.11, slide: 240 }); },
  coin() {
    if (!canPlay('coin', 50)) return;
    tone(1318, 0.08, { type: 'sine', vol: 0.11 });
    tone(1760, 0.14, { type: 'sine', vol: 0.11, delay: 0.05 });
    tone(2093, 0.16, { type: 'triangle', vol: 0.07, delay: 0.1 });
  },
  throwItem() { if (canPlay('throw', 45)) tone(440 + Math.random() * 90, 0.05, { type: 'triangle', vol: 0.07, slide: 140 }); },
  upgrade() {
    if (!canPlay('upg', 150)) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.15, { type: 'triangle', vol: 0.12, delay: i * 0.055 }));
  },
  questDone() {
    if (!canPlay('quest', 200)) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.13, delay: i * 0.07 }));
  },
  levelUp() {
    if (!canPlay('lvl', 300)) return;
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.36, { type: 'sine', vol: 0.13, delay: i * 0.085 }));
  },
  blizzardSurvive() {
    if (!canPlay('bzok', 300)) return;
    [392, 493.88, 587.33, 784].forEach((f, i) => tone(f, 0.32, { type: 'sine', vol: 0.12, delay: i * 0.1 }));
  },
  heart() {
    if (!canPlay('heart', 120)) return;
    tone(660, 0.15, { type: 'sine', vol: 0.13 });
    tone(990, 0.26, { type: 'sine', vol: 0.11, delay: 0.11 });
  },
  comment() {
    if (!canPlay('comment', 120)) return;
    tone(880, 0.08, { type: 'triangle', vol: 0.1 });
    tone(1175, 0.14, { type: 'triangle', vol: 0.1, delay: 0.08 });
  },
  error() { if (canPlay('err', 150)) tone(210, 0.16, { type: 'sawtooth', vol: 0.06, slide: -50 }); },
  warn() {
    if (!canPlay('warn', 500)) return;
    [0, 0.28].forEach((d) => tone(460, 0.22, { type: 'square', vol: 0.055, delay: d, slide: -130 }));
  },
  success() {
    if (!canPlay('ok', 200)) return;
    [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, { type: 'triangle', vol: 0.12, delay: i * 0.08 }));
  },
  fire() {
    if (!canPlay('fire', 120)) return;
    tone(140, 0.22, { type: 'sawtooth', vol: 0.07, slide: 210 });
    tone(260, 0.18, { type: 'triangle', vol: 0.06, delay: 0.05, slide: 180 });
  },
};

export function startWind() {
  if (muted || !unlocked || windNode) return;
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
  const g = a.createGain(); g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.24, a.currentTime + 2);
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
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.0);
    src.stop(ctx.currentTime + 1.1); lfo.stop(ctx.currentTime + 1.1);
  } catch {}
}
