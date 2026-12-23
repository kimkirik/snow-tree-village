// 설원의 세계수 — 게임 상태 & 시뮬레이션 (서버 호출 없음)
import { FACILITIES, WORKER_FACS, SAVE_KEY, OFFLINE_CAP_SEC, treeCost, facCost, facMaxLevel, workerCap, housingCap, ACHIEVEMENTS, calcPower } from './data.js';

export const BLIZZARD_DURATION = 60;
export const BLIZZARD_WARN = 30;
export const BLIZZARD_SAFE_TEMP = -15;
export const BOOST_COST = 10;
export const BOOST_HEAT = 8;
export const BOOST_SEC = 8;

function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
function secretKey() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const b = crypto.getRandomValues(new Uint8Array(12));
  let s = '';
  for (let i = 0; i < 12; i++) s += abc[b[i] % abc.length];
  return s;
}

export function newState(nickname, villageName) {
  const now = Date.now();
  return {
    v: 1,
    playerId: uuid(),
    secret: secretKey(),
    nickname, villageName,
    intro: '세계수와 함께 겨울을 나는 마을입니다.',
    title: '',
    res: { wood: 50, water: 30, food: 40, ore: 15, essence: 3 },
    tree: 1,
    fac: { lumber: 1, well: 1, greenhouse: 1, furnace: 1, housing: 1, mine: 0 },
    workers: { lumber: 1, well: 1, greenhouse: 1, mine: 0 },
    residents: 4,
    furnacePower: 2,
    sat: 60,
    temp: -7,
    titlePoints: 0,
    stats: { taps: 0, blizzards: 0, blizzardFails: 0, heartsSent: 0, heartsReceived: 0, comments: 0, maxTemp: -99, bestRank: 0 },
    achievements: {},
    nextBlizzardAt: now + 180 * 1000,
    lastTick: now,
    registered: false,
    lastSyncAt: 0,
    lastSeenCommentAt: now,
    unreadComments: 0,
    muted: false,
    heartLog: {},
    commentLog: { day: '', count: 0, lastAt: 0 },
    localGuestbook: {},
    growAcc: 0,
    leaveAcc: 0,
  };
}

export function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !s.playerId) return null;
    return migrate(s);
  } catch { return null; }
}
export function migrate(s) {
  const base = newState(s.nickname || '여행자', s.villageName || '설원 마을');
  const out = { ...base, ...s };
  out.res = { ...base.res, ...(s.res || {}) };
  out.fac = { ...base.fac, ...(s.fac || {}) };
  out.workers = { ...base.workers, ...(s.workers || {}) };
  out.stats = { ...base.stats, ...(s.stats || {}) };
  out.commentLog = { ...base.commentLog, ...(s.commentLog || {}) };
  return out;
}
export function save(s) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch {}
}

// ---- 파생 수치 ----
export const facTotal = (s) => Object.values(s.fac).reduce((a, b) => a + b, 0);
export const assigned = (s) => WORKER_FACS.reduce((a, k) => a + (s.workers[k] || 0), 0);
export const idle = (s) => Math.max(0, s.residents - assigned(s));
export const satMult = (s) => 0.6 + s.sat / 125;
export const treeWarmth = (s) => 6 + s.tree * 3;
export const furnaceHeat = (s, woodOk = true) => (woodOk ? s.fac.furnace * 3 * s.furnacePower : 0);
export const furnaceBurn = (s) => s.fac.furnace * 0.08 * s.furnacePower;
export const foodUse = (s) => s.residents * 0.04;
export const myPower = (s, hearts = s.stats.heartsReceived) => calcPower(s.tree, facTotal(s), s.stats.blizzards, hearts);

export function outsideTemp(now, rt) {
  let t = -22 + 3 * Math.sin(now / 300000);
  if (rt.blizzard) t -= 12 + rt.blizzardTree * 1.5;
  return t;
}
export function prodRates(s) {
  const r = { wood: 0, water: 0, food: 0, ore: 0, essence: 0 };
  const m = satMult(s);
  for (const id of WORKER_FACS) {
    const lv = s.fac[id];
    if (!lv) continue;
    const w = Math.min(s.workers[id] || 0, workerCap(lv));
    for (const [k, v] of Object.entries(FACILITIES[id].prod)) r[k] += v * lv * (0.4 + 0.3 * w) * m;
  }
  return r;
}
export function netRates(s) {
  const r = prodRates(s);
  r.food -= foodUse(s);
  r.wood -= furnaceBurn(s);
  return r;
}

// ---- 1틱 시뮬레이션 ----
export function tick(s, dt, rt, now = Date.now()) {
  const r = prodRates(s);
  for (const k in r) s.res[k] += r[k] * dt;
  // 화로 장작 소모
  const burn = furnaceBurn(s) * dt;
  let woodOk = true;
  if (s.furnacePower > 0) {
    if (s.res.wood >= burn) s.res.wood -= burn; else { woodOk = false; s.res.wood = 0; }
  }
  // 식량 소모
  s.res.food -= foodUse(s) * dt;
  const fed = s.res.food > 0;
  if (!fed) s.res.food = 0;
  // 온도
  const boost = rt.boostUntil > now ? BOOST_HEAT : 0;
  s.temp = outsideTemp(now, rt) + treeWarmth(s) + furnaceHeat(s, woodOk) + boost;
  rt.woodOk = woodOk;
  if (!rt.blizzard) s.stats.maxTemp = Math.max(s.stats.maxTemp, s.temp);
  // 만족도
  let target = 50;
  if (s.temp >= 5) target += 30; else if (s.temp >= -10) target += 8; else if (s.temp >= -18) target -= 15; else target -= 35;
  target += fed ? 15 : -35;
  if (idle(s) > 0 && s.residents > 6) target -= 3;
  target = Math.max(0, Math.min(100, target));
  const step = 0.5 * dt;
  if (Math.abs(target - s.sat) <= step) s.sat = target; else s.sat += Math.sign(target - s.sat) * step;
  // 주민 증감
  const cap = housingCap(s.fac.housing);
  if (s.residents < cap && s.sat >= 50 && s.res.food > 10) {
    s.growAcc += dt;
    if (s.growAcc >= 20) { s.growAcc = 0; s.residents++; rt.events.push({ type: 'resident' }); }
  } else s.growAcc = 0;
  if (s.sat < 15 && s.residents > 2) {
    s.leaveAcc += dt;
    if (s.leaveAcc >= 30) { s.leaveAcc = 0; s.residents--; fixWorkers(s); rt.events.push({ type: 'leave' }); }
  } else s.leaveAcc = 0;
  if (s.residents > cap) { s.residents = cap; fixWorkers(s); }
}

export function fixWorkers(s) {
  for (const id of WORKER_FACS) s.workers[id] = Math.min(s.workers[id] || 0, workerCap(s.fac[id]));
  let over = assigned(s) - s.residents;
  for (const id of [...WORKER_FACS].reverse()) {
    while (over > 0 && s.workers[id] > 0) { s.workers[id]--; over--; }
  }
}

// 오프라인 보상: 최대 8시간을 60초 단위로 시뮬레이션
export function applyOffline(s, rt) {
  const now = Date.now();
  const sec = Math.min(OFFLINE_CAP_SEC, Math.max(0, (now - (s.lastTick || now)) / 1000));
  const before = { ...s.res };
  if (sec > 30) {
    let left = sec;
    let t = now - sec * 1000;
    while (left > 0) {
      const d = Math.min(60, left);
      t += d * 1000;
      tick(s, d, rt, t);
      left -= d;
    }
  }
  s.lastTick = now;
  if (s.nextBlizzardAt < now + 60000) s.nextBlizzardAt = now + 120000;
  const gained = {};
  for (const k in s.res) gained[k] = Math.max(0, s.res[k] - before[k]);
  return { sec, gained };
}

export function canAfford(s, cost) {
  return Object.entries(cost).every(([k, v]) => s.res[k] >= v);
}
export function pay(s, cost) {
  for (const [k, v] of Object.entries(cost)) s.res[k] -= v;
}
export function feedTree(s) {
  if (s.tree >= 10) return false;
  const c = treeCost(s.tree);
  if (!canAfford(s, c)) return false;
  pay(s, c);
  s.tree++;
  return true;
}
export function upgradeFac(s, id) {
  const lv = s.fac[id];
  if (lv >= facMaxLevel(s.tree)) return 'max';
  const c = facCost(id, lv);
  if (!canAfford(s, c)) return 'cost';
  pay(s, c);
  s.fac[id]++;
  return 'ok';
}
export function tapFacility(s, id) {
  const tap = FACILITIES[id]?.tap || {};
  const lv = Math.max(1, s.fac[id] || 0);
  const gain = {};
  for (const [k, v] of Object.entries(tap)) {
    gain[k] = v * (1 + Math.floor(lv / 3)) * (1 + s.tree * 0.1);
    s.res[k] += gain[k];
  }
  s.stats.taps++;
  return gain;
}
export function tapTree(s) {
  const gain = { wood: 1 + s.tree * 0.5, water: 1 + s.tree * 0.4 };
  if (Math.random() < 0.08) gain.essence = 1;
  for (const k in gain) s.res[k] += gain[k];
  s.stats.taps++;
  return gain;
}

export function checkAchievements(s) {
  const unlocked = [];
  for (const a of ACHIEVEMENTS) {
    if (!s.achievements[a.id] && a.check(s)) {
      s.achievements[a.id] = Date.now();
      s.titlePoints += 5;
      unlocked.push(a);
    }
  }
  return unlocked;
}

// 서버에 공개되는 마을 스냅샷(방문 화면용)
export function snapshot(s) {
  return {
    tree: s.tree,
    fac: s.fac,
    temp: Math.round(s.temp),
    sat: Math.round(s.sat),
    residents: s.residents,
    blizzards: s.stats.blizzards,
    achievements: Object.keys(s.achievements),
    furnacePower: s.furnacePower,
  };
}
