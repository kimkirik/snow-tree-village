// 설원의 세계수 — 메인 컨트롤러 (퀘스트 대화창 · 도움말 · 일시정지 · 등짐 유지 · 눈보라 결과)
import { SAVE_KEY, OFFLINE_CAP_SEC, RES, TREE_NAMES, TREE_UNLOCKS, ZONES, OUTER_ZONES, outerZoneCost, SPECIAL_CROPS, CRAFT_WEAPONS, WORKER_FOODS, WORKER_FOOD_LABELS, makeWorker, boostWoodCost, generateLiveQuest, CAMP_INFO, MARKET_EXCHANGES, WEAPONS, UPGRADES, COSMETICS, ACHIEVEMENTS, NPC_VILLAGES, NPC_COMMENTS, POWER_FORMULA, treeCost, zoneCost, upgCost, bagCapForLevel, BAG_MAX_CAP, formatDuration, calcPower, villageTrades, getDailySpecials, isTestVillage, hasBadWord, esc, fmt, timeAgo, todayKey } from './data.js';
import { SnowWorld } from './world.js';
import { sfx, setMuted, unlock, startWind, stopWind, startBgm, pauseBgm, setBgmTension } from './audio.js';
import { icon } from './icons.js';
import { api } from './api.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

let S = null;
let world = null;
let visitData = null;
let activeSheet = '';
let rankSort = 'power';
let rankState = { loading: false, list: null, offline: false };
let myGuestbook = null;
let dirty = false, syncTimer = null, syncing = false;
let paused = false;
let codeRevealed = false;
const rt = { blizzard: false, blizzardEnd: 0, warned: false, safeSec: 0, totalSec: 0, boostUntil: 0, boostedOnce: false, droppedOnce: false };

// ---------- 8단계 촌장 퀘스트 안내 ----------
const QUEST_STEPS = [
  { id: 'welcome', text: '설원에 온 걸 환영해요! 세계수를 키우고 마을을 Lv.10까지 발전시키는 게 목표예요.', manual: true },
  { id: 'move', text: '빈 땅을 눌러 표시된 곳까지 이동해 보세요.', target: { x: 85, y: 275, r: 28 }, reward: { gold: 10 }, rewardText: '+10G' },
  { id: 'chop', text: '빛나는 소나무를 눌러 목재 3개를 모아 보세요. (등짐 0/12 → 3/12)', target: { kind: 'pine' }, reward: { gold: 15 }, rewardText: '+15G' },
  { id: 'drop', text: '등짐이 차면 마을(교역소·세계수)로 돌아와 자원을 내려놓을 수 있어요.', target: { x: 200, y: 114, r: 34 }, manual: true },
  { id: 'boost', text: '목재 1개로 장작을 넣어 화로를 데워 보세요. 눈보라 전에 온도를 올려야 해요.', hl: '#btn-boost', reward: { gold: 25 }, rewardText: '+25G' },
  { id: 'resources', text: '고기(사냥)·작물(밭)·생선(낚시)·조개(해루질)를 모아 교역소에서 골드를 벌고, 업적·눈보라로 P와 태양 정수를 얻어요.', manual: true },
  { id: 'upgrade', text: '강화에서 등짐을 넓혀 보세요! 퀘스트 보상 골드로 바로 강화할 수 있어요.', hl: '[data-sheet="upgrade"]', reward: { titlePoints: 10 }, rewardText: '+10P' },
  { id: 'outro', text: '업적·랭킹·꾸미기(P로 해금)·방명록도 즐겨 보세요! 우상단 일시정지·도움말(?)·저장·소리 버튼을 언제든 누를 수 있어요.', manual: true },
];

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

function newState(nickname, villageName) {
  const now = Date.now();
  return {
    v: 3,
    playerId: uuid(),
    secret: secretKey(),
    nickname, villageName,
    intro: '직접 나무 베고 낚시하며 키우는 설원 마을이에요!',
    title: '',
    res: { wood: 15, meat: 6, crop: 4, fish: 0, shell: 0, gold: 40, ore: 0, essence: 2 },
    bag: [],
    tree: 1,
    treeProg: {},
    fac: { furnace: 1, market: 1, lumber: 0, kitchen: 0, housing: 1, mine: 0 },
    zoneProg: {},
    upg: { axe: 0, bag: 0, speed: 0, workers: 0 },
    temp: 4,
    furnaceTemp: 14,
    sat: 75,
    titlePoints: 15,
    tutStep: 0,
    tutDone: false,
    tutChopStart: 0,
    seenCamps: {},
    buildingTasks: {},
    liveQuest: generateLiveQuest(0, 1),
    workers: [makeWorker(0), makeWorker(1)],
    autoFeed: false,
    outerFac: { powerplant: 0, weapon_factory: 0, barracks: 0 },
    power: { current: 0, max: 0, fuel: 'canola', gridOn: true },
    specialCrops: { canola: 4, potato: 6, strawberry: 0, sweetpotato: 3 },
    craftedWeapons: {},
    morale: 80,
    stats: { treesChopped: 0, hunted: 0, harvested: 0, seaCaught: 0, mined: 0, boosts: 0, trades: 0, goldEarned: 0, blizzards: 0, heartsSent: 0, heartsReceived: 0, comments: 0, bestRank: 0 },
    achievements: {},
    style: { sky: 'aurora', light: 'gold', decor: [] },
    unlockedCosmetics: { sky: ['aurora'], light: ['gold'], decor: [] },
    pet: { name: '리치', enabled: true },
    warmthGiven: {},
    nextBlizzardAt: now + 240 * 1000,
    lastTick: now,
    registered: false,
    lastSyncAt: 0,
    lastSeenCommentAt: now,
    unreadComments: 0,
    muted: false,
    heartLog: {},
    commentLog: { day: '', count: 0, lastAt: 0 },
    localGuestbook: {},
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem('stv_save_v1');
    if (!raw) return null;
    const old = JSON.parse(raw);
    if (!old || !old.playerId) return null;
    const base = newState(old.nickname || '촌장', old.villageName || '설원 마을');
    const s = { ...base, ...old };
    s.res = { ...base.res, ...(old.res || {}) };
    s.fac = { ...base.fac, ...(old.fac || {}) };
    s.upg = { ...base.upg, ...(old.upg || {}) };
    s.stats = { ...base.stats, ...(old.stats || {}) };
    s.bag = Array.isArray(old.bag) ? old.bag : [];
    // 기존 저장 데이터에서는 튜토리얼이 다시 뜨지 않도록 보호
    if (old.tutDone === undefined) {
      s.tutDone = (s.tree > 1 || (s.stats.treesChopped || 0) > 0 || (s.stats.goldEarned || 0) > 0);
    }
    s.style = { ...base.style, ...(old.style || {}), decor: Array.isArray(old.style?.decor) ? old.style.decor : [] };
    s.pet = { name: (old.pet?.name || '리치').slice(0, 8), enabled: old.pet?.enabled !== false, bag: Array.isArray(old.pet?.bag) ? old.pet.bag : [] };
    s.liveQuest = old.liveQuest && typeof old.liveQuest === 'object' ? old.liveQuest : generateLiveQuest(0, s.tree || 1);
    s.workers = Array.isArray(old.workers) && old.workers.length ? old.workers : [makeWorker(0), makeWorker(1)];
    s.autoFeed = !!old.autoFeed;
    s.outerFac = { powerplant: 0, weapon_factory: 0, barracks: 0, ...(old.outerFac || {}) };
    s.power = { current: 0, max: 0, fuel: 'canola', gridOn: true, ...(old.power || {}) };
    s.specialCrops = { canola: 4, potato: 6, strawberry: 0, sweetpotato: 3, ...(old.specialCrops || {}) };
    s.craftedWeapons = (old.craftedWeapons && typeof old.craftedWeapons === 'object') ? old.craftedWeapons : {};
    s.morale = typeof old.morale === 'number' ? old.morale : 80;
    s.warmthGiven = (old.warmthGiven && typeof old.warmthGiven === 'object') ? old.warmthGiven : {};
    s.unlockedCosmetics = {
      sky: [...new Set(['aurora', ...(old.unlockedCosmetics?.sky || [])])],
      light: [...new Set(['gold', ...(old.unlockedCosmetics?.light || [])])],
      decor: [...new Set(old.unlockedCosmetics?.decor || [])],
    };
    return s;
  } catch { return null; }
}
let isResetting = false;
function saveState() {
  if (!S || isResetting) return;
  if (world) {
    S.bag = [...world.player.bag];
    if (S.pet && Array.isArray(world.dog?.bag)) S.pet.bag = [...world.dog.bag];
  }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch {}
}

const facTotal = (s) => ZONES.reduce((a, z) => a + (s.fac[z.id] || 0), 0);
const myPower = (s) => calcPower(s.tree, facTotal(s), s.stats.blizzards || 0, s.stats.heartsReceived || 0);

// ---------- 토스트 & 모달 ----------
let toastTimer = null;
function toast(msg, type = '') {
  const t = $('#toast');
  t.textContent = msg; t.className = 'show ' + type;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), 2600);
}
const modalQueue = [];
function showModalNow(title, html, buttons, resolve) {
  const m = $('#modal');
  m.innerHTML = `<div class="modal-card"><h3>${title}</h3><div class="modal-body">${html}</div><div class="modal-btns">${buttons.map((b, i) => `<button class="btn ${b.cls || (i === buttons.length - 1 ? 'primary' : '')}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
  m.classList.remove('hidden');
  m.onclick = (e) => {
    const b = e.target.closest('button[data-i]');
    if (!b) return;
    sfx.click();
    const i = +b.dataset.i;
    m.classList.add('hidden'); m.onclick = null; resolve(i);
    if (modalQueue.length) {
      const next = modalQueue.shift();
      setTimeout(() => showModalNow(next.title, next.html, next.buttons, next.resolve), 80);
    }
  };
}
function modal(title, html, buttons = [{ label: '확인' }]) {
  return new Promise((resolve) => {
    const m = $('#modal');
    const busy = m && !m.classList.contains('hidden');
    if (busy) {
      modalQueue.push({ title, html, buttons, resolve });
    } else {
      showModalNow(title, html, buttons, resolve);
    }
  });
}
function flashLevelUpScreen() {
  const el = document.createElement('div');
  el.className = 'levelup-flash';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1400);
}

// ---------- 퀘스트 대화창 & 상단 체크리스트 ----------
let questDoneFlag = false;
function renderQuestUI() {
  if (!S) return;
  $$('.hl').forEach((el) => el.classList.remove('hl'));
  const dlg = $('#quest-dialog');
  const trk = $('#quest-tracker');

  if (S.tutDone || visitData) {
    dlg.classList.add('hidden');
    if (S && !visitData && S.tree < 20) {
      const tTask = S.buildingTasks?.worldtree;
      if (tTask) {
        const leftSec = Math.max(0, Math.ceil((tTask.durationMs - (Date.now() - tTask.startedAt)) / 1000));
        trk.textContent = `세계수 Lv.${tTask.targetLv} 성장 중… (${formatDuration(leftSec)})`;
        trk.style.cursor = 'pointer';
        trk.onclick = () => { openCampInfo('worldtree'); };
        trk.classList.remove('hidden');
        return;
      }
      const c = treeCost(S.tree);
      const p = S.treeProg || {};
      const labelMap = { wood: '목재', meat: '고기', crop: '작물(밭)', fish: '생선(낚시터)', shell: '조개(해변)', gold: 'G', essence: '정수' };
      const parts = [];
      let allMet = true;
      for (const [k, need] of Object.entries(c)) {
        if (!need || need <= 0) continue;
        const rem = Math.max(0, need - (p[k] || 0));
        if (rem <= 0) continue;
        const have = Math.floor(S.res[k] || 0);
        if (have < rem) allMet = false;
        parts.push(k === 'gold' ? `${Math.min(rem, have)}/${rem}G` : `${labelMap[k] || k} ${Math.min(rem, have)}/${rem}`);
      }
      const raidTag = S.tree >= 10
        ? (world?.raidActive ? ' · ⚔️ 침공 진행 중!' : ` · ⚔️ 다음 침공 ${formatDuration(Math.max(0, ((world?.nextRaidAt || 0) - performance.now()) / 1000))}`)
        : ' · ⚔️ 침공: Lv.10부터 (5분)';
      if (allMet || !parts.length) {
        trk.textContent = `★ 세계수 Lv.${S.tree + 1} 성장 가능! 눌러서 이동${raidTag}`;
        trk.style.cursor = 'pointer';
        trk.onclick = () => {
          if (world) { world.tapGoal = null; world.moveTarget = { x: 0, y: 46 }; }
          openCampInfo('worldtree');
        };
      } else {
        trk.textContent = `목표 Lv.${S.tree + 1}: ${parts.join(' · ')}${raidTag}`;
        trk.style.cursor = 'pointer';
        trk.onclick = () => { openCampInfo('worldtree'); };
      }
      trk.classList.remove('hidden');
    } else if (S && !visitData && S.tree >= 20 && (S.territoryTier || 0) < 1) {
      trk.textContent = '🗺️ Lv.20 달성! 눌러서 영토 확장하기 (1.5배)';
      trk.style.cursor = 'pointer';
      trk.onclick = () => {
        if (world?.expandTerritory(S)) { saveState(); renderQuestUI(); }
      };
      trk.classList.remove('hidden');
    } else {
      trk.classList.add('hidden');
    }
    return;
  }

  trk.classList.add('hidden');
  $('#build-prompt')?.classList.add('hidden');
  const step = QUEST_STEPS[S.tutStep] || QUEST_STEPS[0];
  if (step.hl) $(step.hl)?.classList.add('hl');

  const canNext = step.manual || questDoneFlag;
  const isLast = S.tutStep >= QUEST_STEPS.length - 1;
  dlg.innerHTML = `<div class="quest-card">
    <div class="quest-head">
      <span class="quest-speaker">촌장</span>
      <span class="quest-step">${S.tutStep + 1} / ${QUEST_STEPS.length} ${questDoneFlag ? '✓ 완료!' : ''}</span>
    </div>
    <p class="quest-text">${esc(step.text)}</p>
    ${step.rewardText ? `<div class="quest-reward">완료 보상: ${step.rewardText}</div>` : ''}
    <div class="quest-btns">
      <button class="btn sm" data-q="skip">건너뛰기</button>
      <button class="btn primary sm" data-q="next" ${canNext ? '' : 'disabled'}>${isLast ? '완료' : '다음'}</button>
    </div>
  </div>`;
  dlg.classList.remove('hidden');
}

function advanceQuest(auto = false) {
  if (!S || S.tutDone) return;
  const step = QUEST_STEPS[S.tutStep];
  if (!step) { S.tutDone = true; saveState(); renderQuestUI(); return; }
  if (step.reward && !questDoneFlag) {
    if (step.reward.gold) { S.res.gold += step.reward.gold; S.stats.goldEarned += step.reward.gold; }
    if (step.reward.titlePoints) S.titlePoints += step.reward.titlePoints;
    sfx.questDone();
    toast(`퀘스트 완료! ${step.rewardText}`, 'good');
  }
  if (auto) {
    questDoneFlag = true;
    renderHUD(); renderQuestUI();
    return;
  }
  questDoneFlag = false;
  if (S.tutStep >= QUEST_STEPS.length - 1) {
    S.tutDone = true;
    toast('기본 안내를 모두 마쳤어요! 자유롭게 마을을 키워 보세요.', 'good');
  } else {
    S.tutStep++;
    if (QUEST_STEPS[S.tutStep]?.id === 'chop') S.tutChopStart = S.res.wood;
    // 화로 단계 진입 전에는 첫 눈보라가 오지 않게 넉넉히 유지
    if (S.tutStep <= 4 && S.nextBlizzardAt < Date.now() + 180000) {
      S.nextBlizzardAt = Date.now() + 180000;
    }
  }
  saveState(); renderHUD(); renderQuestUI();
}

function checkQuestProgress() {
  if (!S || S.tutDone || questDoneFlag || !world) return;
  const step = QUEST_STEPS[S.tutStep];
  if (!step || step.manual) return;
  const p = world.player;
  if (step.id === 'move' && Math.hypot(p.x - step.target.x, p.y - step.target.y) < 34) {
    advanceQuest(true);
  } else if (step.id === 'chop' && (S.res.wood - (S.tutChopStart || 0) >= 3 || world.player.bag.filter((x) => x === 'wood').length >= 3)) {
    advanceQuest(true);
  } else if (step.id === 'boost' && rt.boostedOnce) {
    advanceQuest(true);
  } else if (step.id === 'upgrade' && (S.upg.bag || 0) >= 1) {
    advanceQuest(true);
  }
}

// ---------- HUD ----------
function titleBadge(t) { return t ? `<span class="title-badge">${icon('medal', 12)}${esc(t)}</span>` : ''; }
function updateHudFoldUI() {
  const details = $('#hud-details');
  const btn = $('#btn-hud-fold');
  if (!details || !btn || !S) return;
  const folded = S.hudFolded !== false; // 기본값: 접힘 (넓은 게임 화면!)
  details.classList.toggle('collapsed', folded);
  const activeAlerts = ['banner-blizzard', 'banner-raid', 'banner-event', 'banner-star', 'banner-visit']
    .filter((id) => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); }).length;
  btn.classList.toggle('has-alert', folded && activeAlerts > 0);
  btn.textContent = folded
    ? (activeAlerts > 0 ? `상태 ▼ ·${activeAlerts}` : '상태 ▼')
    : '상태 ▲';
}

function renderHUD() {
  if (!S) return;
  const v = visitData?.v;
  $('#hud-vname').innerHTML = v
    ? `${icon('home', 14)} ${esc(v.villageName)}`
    : `${icon('tree', 14)} ${esc(S.villageName)} · Lv.${S.tree}`;

  const fTemp = Math.round(S.furnaceTemp ?? 14);
  const tCls = fTemp >= 18 ? 'warm' : fTemp >= 12 ? 'cold' : 'freeze';
  const chips = [
    ['wood', fmt(S.res.wood)],
    ['meat', fmt(S.res.meat)],
    ['crop', fmt(S.res.crop)],
    ['fish', fmt(S.res.fish)],
    ['shell', fmt(S.res.shell)],
    ['gold', fmt(S.res.gold)],
    ['essence', fmt(S.res.essence)],
  ];
  const powerMax = (S.outerFac?.powerplant || 0) * 35;
  const powerNow = Math.round(S.power?.current || 0);
  const pChip = powerMax > 0 ? `<span class="rchip" data-res="power">⚡${powerNow}/${powerMax}</span>` : '';
  $('#hud-res').innerHTML = chips.map(([k, val]) => `<span class="rchip" data-res="${k}"><img class="hud-ic" src="./sprites/item_${k}.webp" alt="${RES[k].name}" />${val}</span>`).join('')
    + pChip
    + `<span class="rchip ${tCls}" id="hud-ftemp">${icon('temp', 14)}화로 ${fTemp}°C</span>`;

  if (world) $('#hud-bag').textContent = `등짐 ${world.player.bag.length}/${world.bagCap(S)}`;
  const boostBtn = $('#btn-boost');
  if (boostBtn) {
    const bCost = boostWoodCost(S.tree);
    boostBtn.textContent = `장작 투입 +12°C (목재 ${bCost})`;
  }
  $('#btn-pause').innerHTML = icon(paused ? 'play' : 'pause', 18);
  $('#btn-help').innerHTML = icon('help', 18);
  $('#btn-save').innerHTML = icon('save', 18);
  const muteBtn = $('#btn-mute');
  muteBtn.innerHTML = icon(S.muted ? 'mute' : 'sound', 18);
  muteBtn.classList.toggle('muted-on', !!S.muted);
  updateHudFoldUI();

  const b = $('#guest-badge');
  b.classList.toggle('hidden', !S.unreadComments);
  b.textContent = S.unreadComments > 9 ? '9+' : S.unreadComments || '';
  renderQuestUI();
  renderLiveQuest();
  const prEl = $('#prod-rate');
  if (prEl && S && !visitData) {
    const wPm = Math.round(((S.fac.lumber || 0) * 0.14 + (S.upg?.workers || 0) * 0.12) * 60);
    const mPm = Math.round(((S.fac.kitchen || 0) * 0.12 + (S.upg?.workers || 0) * 0.08) * 60);
    const oPm = Math.round((S.fac.mine || 0) * 0.14 * 60);
    const parts = [];
    if (wPm > 0) parts.push(`목재 +${wPm}`);
    if (mPm > 0) parts.push(`고기 +${mPm}`);
    if (oPm > 0) parts.push(`광석 +${oPm}`);
    if (parts.length) {
      prEl.textContent = `분당 ${parts.join(' · ')}`;
      prEl.classList.remove('hidden');
    } else {
      prEl.classList.add('hidden');
    }
  } else prEl?.classList.add('hidden');
}

let liveQuestAdvanceTimer = null;
function liveQuestProgressValue(q) {
  if (!q || !S) return 0;
  if (q.kind === 'fac') return S.fac?.[q.key] || 0;
  if (q.kind === 'stat') return S.stats?.[q.key] || 0;
  if (q.kind === 'stat_delta') {
    if (q.base === null || q.base === undefined) q.base = S.stats?.[q.key] || 0;
    return Math.max(0, (S.stats?.[q.key] || 0) - q.base);
  }
  return 0;
}
function renderLiveQuest() {
  const el = $('#live-quest');
  if (!el || !S || visitData) { el?.classList.add('hidden'); return; }
  if (!S.liveQuest) S.liveQuest = generateLiveQuest(0, S.tree);
  const q = S.liveQuest;
  const cur = Math.min(q.goal, liveQuestProgressValue(q));
  el.classList.remove('hidden');
  el.classList.toggle('done', !!q.done);
  el.innerHTML = q.done
    ? `<span>✨ ${esc(q.title)}</span> <span class="lq-rw">완료! +${q.reward}G</span>`
    : `<span>📜 ${esc(q.title)}</span> <span class="lq-prog">${cur}/${q.goal}</span> <span class="lq-rw">+${q.reward}G</span>`;
  el.onclick = () => {
    if (q.hint === 'pine') world?.highlightNearestPine?.(5);
    else if (q.hint === 'boost') $('#btn-boost')?.focus();
    else if (CAMP_INFO[q.hint]) openCampInfo(q.hint);
  };
}
function checkLiveQuest() {
  if (!S || visitData) return;
  if (!S.liveQuest) S.liveQuest = generateLiveQuest(0, S.tree);
  const q = S.liveQuest;
  if (q.done) return;
  const cur = liveQuestProgressValue(q);
  if (cur >= q.goal) {
    q.done = true;
    S.res.gold = (S.res.gold || 0) + q.reward;
    S.stats.goldEarned = (S.stats.goldEarned || 0) + q.reward;
    sfx.questDone?.();
    sfx.coin?.();
    if (world) world.spawnParticles(world.player.x, world.player.y - 36, '#ffd84d', 18, 120, 'spark');
    toast(`✨ 퀘스트 완료! +${q.reward}G`, 'good');
    renderHUD();
    saveState();
    clearTimeout(liveQuestAdvanceTimer);
    liveQuestAdvanceTimer = setTimeout(() => {
      if (!S) return;
      const nextSeq = (q.seq || 0) + 1;
      S.liveQuest = generateLiveQuest(nextSeq, S.tree);
      saveState();
      renderLiveQuest();
    }, 1000);
  }
}

function flashRes(key, delta, reason = '') {
  renderHUD();
  const chip = document.querySelector(`#hud-res .rchip[data-res="${key}"]`);
  const host = $('#hud-top');
  if (chip && host) {
    chip.classList.remove('rchip-up', 'rchip-down');
    void chip.offsetWidth;
    chip.classList.add(delta >= 0 ? 'rchip-up' : 'rchip-down');
    const cr = chip.getBoundingClientRect();
    const hr = host.getBoundingClientRect();
    const pop = document.createElement('span');
    pop.className = `res-delta ${delta >= 0 ? 'up' : 'down'}`;
    pop.style.left = `${Math.round(cr.left - hr.left + cr.width / 2)}px`;
    pop.style.top = `${Math.round(cr.bottom - hr.top + 2)}px`;
    pop.textContent = delta >= 0 ? `+${delta}` : `${delta}`;
    host.appendChild(pop);
    setTimeout(() => pop.remove(), 1100);
  }
  if (delta < 0 && reason) {
    const label = RES[key]?.name || key;
    toast(`${label} ${delta} (${reason})`, 'bad');
  }
}

function renderActionStatus(text) {
  const el = $('#action-status');
  if (!el) return;
  if (!text) {
    el.classList.add('hidden');
    el.textContent = '';
  } else {
    el.textContent = text;
    el.classList.remove('hidden');
  }
}

function campGiveLine(campId, costEntries) {
  if (costEntries && costEntries.length) {
    return costEntries.map(([k, v]) => {
      const have = Math.floor(S.res[k] || 0);
      const ok = have >= v;
      return `<span style="color:${ok ? '#9ef5c0' : '#ff9c9c'}">${RES[k]?.name || k} ${v}개 (보유 ${have}개)</span>`;
    }).join(' · ');
  }
  return esc(CAMP_INFO[campId]?.give || '별도 소모 없음');
}

function handleCampMeet(campId) {
  if (!S || !CAMP_INFO[campId]) return;
  if (!S.seenCamps) S.seenCamps = {};
  if (S.seenCamps[campId]) return;
  S.seenCamps[campId] = true;
  saveState();
  toast(CAMP_INFO[campId].intro, 'good');
}

function openCampInfo(campId) {
  if (!S || !CAMP_INFO[campId]) return;
  // 촌장 안내 대화창이 떠 있을 때는 창 겹침 교착 방지를 위해 건설 창을 열지 않음
  if (!S.tutDone && !visitData) {
    toast('먼저 아래 촌장 안내를 [다음] 또는 [건너뛰기]로 닫아 주세요.', 'bad');
    return;
  }
  const info = CAMP_INFO[campId];
  sfx.click();
  if (campId === 'worldtree') {
    const cost = S.tree < 20 ? treeCost(S.tree) : {};
    const prog = S.treeProg || {};
    const rem = {};
    let totNeed = 0, curDone = 0, addNow = 0;
    for (const [k, v] of Object.entries(cost)) {
      if (v <= 0) continue;
      totNeed += v;
      const done = Math.min(v, prog[k] || 0);
      curDone += done;
      const left = Math.max(0, v - done);
      if (left > 0) { rem[k] = left; addNow += Math.min(left, Math.floor(S.res[k] || 0)); }
    }
    const curPct = Math.round((curDone / Math.max(1, totNeed)) * 100);
    const nextPct = Math.round(((curDone + addNow) / Math.max(1, totNeed)) * 100);
    const readyToGrow = S.tree < 20 && Object.keys(rem).length === 0;
    renderZonePrompt({ id: 'worldtree', name: '세계수', treePreview: { curPct, nextPct, deltaPct: nextPct - curPct, addNow, readyToGrow }, moveTarget: { x: 0, y: 46 } }, S.tree + 1, rem);
    return;
  }
  const z = ZONES.find((item) => item.id === campId);
  if (z) {
    const lv = S.fac[z.id] || 0;
    const cost = zoneCost(z.id, lv);
    renderZonePrompt({ ...z, moveTarget: { x: z.x, y: z.y + (z.id === 'market' ? -44 : 44) } }, lv + 1, cost);
    return;
  }
  renderZonePrompt({ id: campId, name: info.name, isPlace: true, moveTarget: { x: info.x, y: info.y } }, 1, {});
}

function renderZonePrompt(zone, nextLv, cost) {
  const el = $('#build-prompt');
  if (!el) return;
  if (!zone || !S) {
    el.classList.add('hidden');
    el.innerHTML = '';
    return;
  }
  const info = CAMP_INFO[zone.id] || {};
  const isTree = zone.id === 'worldtree';
  const isPlace = !!zone.isPlace;
  const entries = Object.entries(cost || {}).filter(([, v]) => v > 0);
  const tp = zone.treePreview;
  const canAfford = isTree ? (tp ? (tp.addNow > 0 || !!tp.readyToGrow) : false) : (!isPlace && entries.every(([k, v]) => Math.floor(S.res[k] || 0) >= v));
  const giveHtml = campGiveLine(zone.id, entries);
  const treeGaugeLine = isTree && tp
    ? `<div class="build-prompt-cost" style="color:#ffe599">성장 게이지: <b>${tp.curPct}% → ${tp.nextPct}%</b> (+${tp.deltaPct}%)</div>`
    : '';
  const curLv = isTree ? S.tree : (S.fac[zone.id] || 0);
  const task = S.buildingTasks?.[zone.id];
  const taskPct = task ? Math.min(100, Math.round(((Date.now() - task.startedAt) / task.durationMs) * 100)) : 0;
  const taskLeft = task ? Math.max(0, Math.ceil((task.durationMs - (Date.now() - task.startedAt)) / 1000)) : 0;
  const taskLeftStr = formatDuration(taskLeft);
  const titleSuffix = task ? ` Lv.${task.targetLv} 공사 중 (${taskPct}%)` : (isPlace ? '' : (isTree ? ` Lv.${curLv} → Lv.${nextLv}` : (curLv === 0 ? ' (미건설)' : ` Lv.${curLv} → Lv.${nextLv}`)));
  const actionBtn = isPlace
    ? `<button class="btn primary sm" data-bp="move">이동하기</button>`
    : task
      ? `<button class="btn primary sm" disabled>업그레이드 중 (${taskLeftStr})</button>`
      : `<button class="btn primary sm" data-bp="build" ${canAfford ? '' : 'disabled'}>${isTree ? (tp?.readyToGrow ? '성장 시작하기' : '바치기 (성장)') : (curLv === 0 ? '건설 확정하기' : '강화하기')}</button>`;
  const moveBtn = !isPlace && zone.moveTarget ? `<button class="btn sm" data-bp="move">이동</button>` : '';
  const extraBtn = zone.id === 'market'
    ? `<button class="btn primary sm" data-bp="open-market">교환소 열기</button>`
    : zone.id === 'mine'
      ? `<button class="btn sm" data-bp="deposit-gold" ${Math.floor(S.res.gold || 0) >= 100 ? '' : 'disabled'}>골드 100G → 정수 +2</button>`
      : '';

  el.innerHTML = `
    <div class="build-prompt-head">
      <span>${esc(zone.name)}${titleSuffix}</span>
      <span class="small muted">${task ? '완료 후 바치기 가능' : (isPlace ? '시설 안내' : (canAfford ? (isTree ? (tp?.readyToGrow ? '성장 가능' : '바치기 가능') : '건설 가능') : '자원 부족'))}</span>
    </div>
    <div class="build-prompt-cost"><b>1. 하는 일:</b> ${esc(info.role || zone.desc || '')}</div>
    <div class="build-prompt-cost"><b>2. 갖다줄 것:</b> ${giveHtml}</div>
    <div class="build-prompt-cost"><b>3. 받는 것:</b> ${esc(info.get || '')}</div>
    ${treeGaugeLine}
    <div class="build-prompt-btns">
      <button class="btn sm" data-bp="cancel">닫기</button>
      ${moveBtn}
      ${extraBtn}
      ${actionBtn}
    </div>`;
  el.classList.remove('hidden');
  el.querySelector('[data-bp="cancel"]').onclick = () => {
    el.classList.add('hidden');
  };
  const om = el.querySelector('[data-bp="open-market"]');
  if (om) {
    om.onclick = () => { el.classList.add('hidden'); openSheet('market'); };
  }
  const dg = el.querySelector('[data-bp="deposit-gold"]');
  if (dg) {
    dg.onclick = () => {
      if (Math.floor(S.res.gold || 0) < 100) return toast('골드 100G가 필요해요!', 'bad');
      S.res.gold -= 100;
      S.res.essence = (S.res.essence || 0) + 2;
      S.titlePoints = (S.titlePoints || 0) + 1;
      sfx.upgrade();
      world?.spawnParticles(0, -220, '#b4a5ff', 14, 95, 'spark');
      world?.addFloater(0, -245, '정수 +2 · +1P!', '#d8cfff');
      toast('폐광에 골드 100G를 납품해 태양 정수 +2, 칭호 +1P를 얻었어요!', 'good');
      saveState(); renderHUD(); openCampInfo('mine');
    };
  }
  const mv = el.querySelector('[data-bp="move"]');
  if (mv && zone.moveTarget && world) {
    mv.onclick = () => {
      world.tapGoal = null;
      world.moveTarget = { ...zone.moveTarget };
      el.classList.add('hidden');
      toast(`${zone.name}(으)로 이동합니다.`);
    };
  }
  const bd = el.querySelector('[data-bp="build"]');
  if (bd) {
    bd.onclick = () => {
      if (!world) return;
      const ok = isTree ? world.confirmTreeUpgrade(S) : world.confirmZoneBuild(S, zone.id);
      if (ok) {
        el.classList.add('hidden');
        saveState();
      }
    };
  }
}

// ---------- 도움말 & 일시정지 모달 ----------
function openHelp() {
  sfx.click();
  const campRows = Object.values(CAMP_INFO).map((c) => `
    <div class="card" style="padding:8px 10px;gap:3px">
      <b style="color:#ffe599">${esc(c.name)}</b>
      <div class="small"><b>하는 일:</b> ${esc(c.role)}</div>
      <div class="small muted"><b>갖다줄 것:</b> ${esc(c.give)}</div>
      <div class="small" style="color:#9ef5c0"><b>받는 것:</b> ${esc(c.get)}</div>
    </div>
  `).join('');
  modal('도움말 · 캠프 및 조작 안내', `
    <div class="help-table">
      <div class="help-row"><b>조작법</b><span>소나무·자원·캠프 터치 · 드래그 조이스틱 · WASD</span></div>
      <div class="help-row"><b>내려놓기</b><span>등짐이 차면 교역소(판매)나 세계수(성장)로 이동</span></div>
      <div class="help-row"><b>목재</b><span>소나무 벌목 · 벌목 캠프 · AI 일꾼 채집</span></div>
      <div class="help-row"><b>고기</b><span>순록·멧돼지 사냥 · 사냥꾼 주방</span></div>
      <div class="help-row"><b>작물</b><span>서남쪽 온실 농장 밭 밟아 수확</span></div>
      <div class="help-row"><b>생선·조개</b><span>남쪽 얼음 낚시터 · 해변 갯벌 해루질</span></div>
      <div class="help-row"><b>골드(G)</b><span>교역소 자원 판매 · 퀘스트 보상</span></div>
      <div class="help-row"><b>태양 정수</b><span>수정 광맥 채광 · 수정 채광소 · 눈보라 생존</span></div>
      <div class="help-row"><b>눈보라 주기</b><span>약 7분마다 한파 경보 (화로 18°C 미만 시 손실)</span></div>
      <div class="help-row"><b>침공 페이즈</b><span>세계수 Lv.10부터 5분마다 멧돼지→늑대→옆 마을 사람들 (무한 순환)</span></div>
      <div class="help-row"><b>침공 무기</b><span>강화 메뉴에서 돌 → 농기구 → 창 → 화살 순 진화</span></div>
      <div class="help-row"><b>칭호 P</b><span>업적 달성 · 눈보라 생존 · 침공 격퇴 · 퀘스트 보상</span></div>
    </div>
    <b style="color:#ffe599;font-size:14px">캠프 · 건물 목록 (하는 일 / 갖다줄 것 / 받는 것)</b>
    <div style="display:flex;flex-direction:column;gap:6px">${campRows}</div>
    <button class="btn primary wide" id="help-replay">퀘스트 안내 다시보기</button>
  `, [{ label: '닫기' }]);
  const rb = $('#help-replay');
  if (rb) rb.onclick = () => {
    $('#modal').classList.add('hidden');
    if (S) { S.tutDone = false; S.tutStep = 0; questDoneFlag = false; saveState(); renderQuestUI(); }
  };
}

async function openPause() {
  sfx.click();
  paused = true;
  renderHUD();
  const i = await modal('일시정지', '<p>게임이 잠시 멈췄어요. 이어서 하시겠어요?</p>', [
    { label: '처음부터 다시 하기', cls: 'danger' },
    { label: '계속하기', cls: 'primary' },
  ]);
  paused = false;
  renderHUD();
  if (i === 0) confirmReset();
}

async function confirmReset() {
  const i = await modal('처음부터 다시 하기', '<p>현재 기기의 모든 진행 상황이 삭제돼요. 정말 초기화할까요?</p>', [
    { label: '취소' },
    { label: '삭제하고 초기화', cls: 'danger' },
  ]);
  if (i === 1) {
    isResetting = true;
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem('stv_save_v1');
    localStorage.removeItem('stv_rankings_cache');
    location.reload();
  }
}

// ---------- 슬라이드 시트 ----------
function openSheet(name) {
  activeSheet = name;
  $('#sheet').classList.remove('hidden');
  renderSheet();
  if (name === 'rank') loadRankings();
  if (name === 'guest' && (myGuestbook === null || S.unreadComments > 0)) loadMyGuestbook();
}
function closeSheet() { activeSheet = ''; $('#sheet').classList.add('hidden'); }

function renderSheet() {
  const titleMap = { upgrade: '장비 강화 · 업적', rank: '설원 랭킹 · 마을 방문', cosmetic: '마을 꾸미기', guest: '방명록 · 설정', market: '교역소 물품 · 골드 교환', trade: '이웃 마을 특산품 거래', visitgb: '마을 방명록' };
  $('#sheet-title').textContent = titleMap[activeSheet] || '메뉴';
  const body = $('#sheet-body');

  if (activeSheet === 'upgrade') {
    const wLv = Math.min(WEAPONS.length - 1, Math.max(0, S.weaponLv || 0));
    const curW = WEAPONS[wLv];
    const nextW = WEAPONS[wLv + 1];
    const wepCard = `<div class="card" style="border-color:rgba(255,214,120,0.55)"><div class="row-sp">
      <div class="grow"><b>무기: ${curW.name}</b> <span class="pill warm">${wLv + 1}/${WEAPONS.length}단계</span><div class="small muted">${nextW ? `${curW.name} → <b>${nextW.name}</b> (${nextW.desc})` : `${curW.desc} · 최고 무기 달성!`}</div></div>
      <button class="btn primary sm" data-wep-upg="1" ${!nextW || Math.floor(S.res.gold || 0) < nextW.cost ? 'disabled' : ''}>${nextW ? `${nextW.cost.toLocaleString('ko-KR')}G` : 'MAX'}</button>
    </div></div>`;
    // 일꾼 하루 3끼 · 선호 음식 · 질병 관리 섹션
    const wList = Array.isArray(S.workers) ? S.workers : [];
    const hasKitchen = (S.fac.kitchen || 0) > 0;
    const workerSection = `
      <div class="row-sp" style="margin-top:8px">
        <b style="font-size:15px;color:#ffe6a8">일꾼 식사 · 건강 관리 (사기 ${Math.round(S.morale ?? 80)}%)</b>
        ${hasKitchen ? `<button class="btn sm ${S.autoFeed ? 'primary' : ''}" data-act="toggle-autofeed">자동 배식: ${S.autoFeed ? 'ON' : 'OFF'}</button>` : '<span class="small muted">식량창고 건설 시 자동 배식</span>'}
      </div>
      ${wList.map((wk, idx) => {
        const favLabel = WORKER_FOOD_LABELS[wk.favFood] || wk.favFood;
        const haveFav = Math.floor(S.res[wk.favFood] || 0);
        const stBadge = wk.sick ? '<span class="pill" style="background:rgba(255,90,90,0.28);color:#ff9e9e">🤒 아픔 (작업 중지)</span>'
          : `<span class="pill ${wk.mealsToday >= 3 ? 'warm' : ''}">식사 ${wk.mealsToday}/3 · ${Math.round(wk.fullness || 80)}%</span>`;
        return `<div class="card"><div class="row-sp">
          <div class="grow"><b>${esc(wk.name)}</b> ${stBadge}${wk.armed ? ' <span class="pill warm">⚔️ 민병대</span>' : ''}
            <div class="small muted">선호 음식: <b>${favLabel}</b> (보유 ${haveFav}) · 선호 식사 시 속도 +20%</div>
          </div>
          <div style="display:flex;gap:4px">
            <button class="btn primary sm" data-feed="${idx}">배식</button>
            ${(S.outerFac?.barracks || 0) > 0 ? `<button class="btn sm" data-arm="${idx}" ${wk.sick ? 'disabled' : ''}>${wk.armed ? '해제' : '무장'}</button>` : ''}
          </div>
        </div></div>`;
      }).join('')}`;

    // 영토 확장 외곽 특수 시설 (발전소 · 무기공장 · 병영)
    const outerUnlocked = (S.territoryTier || 0) >= 1;
    const outerSection = outerUnlocked ? `
      <h3 style="margin:8px 0 0;font-size:15px;color:#8ce6ff">외곽 특수 시설 (영토 확장 해금!)</h3>
      ${OUTER_ZONES.map((oz) => {
        const lv = S.outerFac?.[oz.id] || 0;
        const cost = outerZoneCost(oz.id, lv);
        const costStr = Object.entries(cost).map(([k, v]) => `${RES[k]?.name || k} ${v}`).join(' · ');
        const can = Object.entries(cost).every(([k, v]) => Math.floor(S.res[k] || 0) >= v);
        return `<div class="card"><div class="row-sp">
          <div class="grow"><b>${oz.name}</b> <span class="pill">Lv.${lv}</span><div class="small muted">${oz.desc}<br/>비용: ${costStr}</div></div>
          <button class="btn primary sm" data-outer="${oz.id}" ${can ? '' : 'disabled'}>${lv > 0 ? '강화' : '건설'}</button>
        </div></div>`;
      }).join('')}
      ${(S.outerFac?.powerplant || 0) > 0 ? `<div class="card"><div class="row-sp">
        <div class="grow"><b>⚡ 전력 배분 (발전소)</b><div class="small muted">우선순위: 1. 화로 난방 → 2. 무기공장 → 3. 전기 온실 · 현재 ${Math.round(S.power?.current || 0)}/${(S.outerFac?.powerplant || 0) * 35}</div>
          <div class="small muted">특수 작물: 유채꽃 ${Math.floor(S.specialCrops?.canola || 0)} · 감자 ${Math.floor(S.specialCrops?.potato || 0)} · 고구마 ${Math.floor(S.specialCrops?.sweetpotato || 0)} · 설원 딸기 ${Math.floor(S.specialCrops?.strawberry || 0)}</div>
        </div>
        <button class="btn primary sm" data-act="charge-power">연료 투입</button>
      </div></div>` : ''}
      ${(S.outerFac?.weapon_factory || 0) > 0 ? `
      <b style="color:#ffbe8a;font-size:14px">무기공장 제작 · 수리</b>
      ${CRAFT_WEAPONS.map((cw) => {
        const own = S.craftedWeapons?.[cw.id] || { qty: 0, dur: cw.maxDur };
        const can = Math.floor(S.res.wood || 0) >= cw.cost.wood && Math.floor(S.res.ore || 0) >= cw.cost.ore && (S.power?.current || 0) >= cw.cost.power;
        return `<div class="card"><div class="row-sp">
          <div class="grow"><b>${cw.name}</b> <span class="pill">보유 ${own.qty} · 내구 ${own.dur}/${cw.maxDur}</span><div class="small muted">${cw.desc} · 나무 ${cw.cost.wood} · 광석 ${cw.cost.ore} · ⚡${cw.cost.power}</div></div>
          <div style="display:flex;gap:4px">
            <button class="btn primary sm" data-craft="${cw.id}" ${can ? '' : 'disabled'}>제작</button>
            ${own.qty > 0 && own.dur < cw.maxDur ? `<button class="btn sm" data-repair="${cw.id}">수리</button>` : ''}
          </div>
        </div></div>`;
      }).join('')}` : ''}
    ` : `<div class="card" style="opacity:0.78"><div class="small muted">🗺️ 세계수 Lv.20 달성 후 <b>영토 확장</b>을 완료하면 외곽 <b>발전소 · 무기공장 · 병영</b>을 건설할 수 있어요!</div></div>`;

    body.innerHTML = `
      <div class="row-sp"><span class="muted small">골드 획득: 교역소 판매 · 퀘스트</span><span class="pill warm">${icon('gold', 13)} ${Math.floor(S.res.gold).toLocaleString('ko-KR')}G</span></div>
      ${wepCard}
      ${UPGRADES.map((u) => {
        const lv = S.upg[u.id] || 0;
        const cost = upgCost(u.id, lv);
        const max = lv >= u.max;
        let desc = u.desc;
        if (u.id === 'bag') {
          const curCap = bagCapForLevel(lv);
          const nextCap = bagCapForLevel(lv + 1);
          desc = max
            ? `현재 ${curCap}칸 · 최대 ${BAG_MAX_CAP}칸 달성`
            : `현재 ${curCap}칸 → 다음 ${nextCap}칸 (최대 ${BAG_MAX_CAP}칸)`;
        }
        return `<div class="card"><div class="row-sp">
          <div class="grow"><b>${u.name}</b> <span class="pill">Lv.${lv}/${u.max}</span><div class="small muted">${desc}</div></div>
          <button class="btn primary sm" data-upg="${u.id}" ${max || S.res.gold < cost ? 'disabled' : ''}>${max ? 'MAX' : `${cost.toLocaleString('ko-KR')}G`}</button>
        </div></div>`;
      }).join('')}
      ${workerSection}
      ${outerSection}
      <h3 style="margin:6px 0 0;font-size:15px;color:#ffe6a8">업적 & 칭호 (${Object.keys(S.achievements).length}/${ACHIEVEMENTS.length})</h3>
      ${ACHIEVEMENTS.map((a) => {
        const done = !!S.achievements[a.id];
        return `<div class="card" style="opacity:${done ? 1 : 0.68}"><div class="row-sp">
          <div class="grow"><b>${a.name}</b><div class="small muted">${a.desc}</div></div>
          ${titleBadge(a.title)}
        </div></div>`;
      }).join('')}`;
  } else if (activeSheet === 'cosmetic') {
    const sec = (label, cat) => `
      <b style="color:#ffdf9a;font-size:14px">${label}</b>
      <div class="cos-grid">${COSMETICS[cat].map((it) => {
        const has = (S.unlockedCosmetics[cat] || []).includes(it.id);
        const on = cat === 'decor' ? (S.style.decor || []).includes(it.id) : S.style[cat] === it.id;
        return `<button class="cos-item ${on ? 'on' : ''}" data-cos-cat="${cat}" data-cos-id="${it.id}">
          <b>${esc(it.name)}</b><small class="muted small">${esc(it.desc)}</small>
          <span class="pill ${on ? 'warm' : ''}">${on ? '적용 중' : has ? '적용' : `${it.cost}P 해금`}</span>
        </button>`;
      }).join('')}</div>`;
    body.innerHTML = `
      <div class="row-sp"><span class="muted small">P 획득: 업적 · 눈보라 생존 · 퀘스트</span><span class="pill warm">${icon('medal', 12)} ${S.titlePoints}P</span></div>
      <div class="card"><div class="row-sp"><div class="grow"><b>갈색 스탠다드 푸들 펫 이름</b><div class="small muted">보조 등짐 ${(S.pet?.bag?.length || 0)}/6칸 나눠 들기 · 반경 110px 줍기 · 알림</div></div><input id="pet-name-in" maxlength="8" value="${esc(S.pet?.name || '리치')}" style="width:92px;padding:6px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.22);background:rgba(10,16,38,0.85);color:#fff" /><button class="btn primary sm" data-act="save-pet-name">저장</button></div></div>
      ${sec('설원 하늘 테마', 'sky')}${sec('세계수 불빛 색', 'light')}${sec('마을 장식 (실제 버프 적용)', 'decor')}`;
  } else if (activeSheet === 'rank') {
    const server = (rankState.list || []).filter((p) => p.id !== S.playerId && !isTestVillage(p));
    const me = { id: S.playerId, nickname: S.nickname, villageName: S.villageName, title: S.title, tree: S.tree, facTotal: facTotal(S), blizzards: S.stats.blizzards || 0, hearts: S.stats.heartsReceived || 0, power: myPower(S), me: true };
    const rawAll = [me, ...server, ...NPC_VILLAGES];
    const dedupMap = new Map();
    for (const p of rawAll) {
      const k = `${String(p.nickname || '').trim().toLowerCase()}|${String(p.villageName || '').trim().toLowerCase()}`;
      const prev = dedupMap.get(k);
      if (!prev || (!prev.me && (p.me || p.power > prev.power))) dedupMap.set(k, p);
    }
    const all = [...dedupMap.values()];
    const sk = { power: 'power', tree: 'tree', hearts: 'hearts' }[rankSort];
    all.sort((a, b) => b[sk] - a[sk] || b.power - a.power);
    const myIdx = all.findIndex((p) => p.me);
    const val = (p) => rankSort === 'power' ? fmt(p.power) : rankSort === 'tree' ? `Lv.${p.tree}` : p.hearts;
    body.innerHTML = `
      <div class="seg">${[['power', '전투력'], ['tree', '세계수 Lv'], ['hearts', '받은 하트']].map(([k, n]) => `<button data-sort="${k}" class="${rankSort === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      <div class="small muted">${POWER_FORMULA}</div>
      <div class="card" style="border-color:rgba(255,205,100,0.55)"><div class="row-sp">
        <span class="rk">${myIdx < 50 ? myIdx + 1 : '50+'}</span>
        <div class="grow"><b>${esc(me.nickname)}</b> ${titleBadge(me.title)}<div class="small muted">${esc(me.villageName)} · 내 순위</div></div>
        <span class="rv">${val(me)}</span>
      </div></div>
      <div class="row-sp"><span class="small muted">줄을 누르면 그 마을에 방문해 거래·방명록 가능!</span><button class="btn sm" data-act="rank-refresh">새로고침</button></div>
      <div class="rank-list">${all.slice(0, 50).map((p, i) => `<button class="rank-row ${p.me ? 'me' : ''}" data-visit="${esc(p.id)}">
        <span class="rk ${i < 3 ? 'top' + (i + 1) : ''}">${i + 1}</span>
        <span class="grow"><b>${esc(p.nickname)}</b> ${titleBadge(p.title)}${p.npc ? '<span class="npc">NPC</span>' : ''}<small>${esc(p.villageName)} · 세계수 Lv.${p.tree} · 시설 ${p.facTotal}</small></span>
        <span class="rv">${val(p)}</span>
      </button>`).join('')}</div>`;
  } else if (activeSheet === 'market') {
    const mktLv = S.fac.market || 0;
    const bonus = mktLv * 2;
    const specials = getDailySpecials(todayKey());
    const specialNames = specials.map((k) => RES[k]?.name || k).join(' · ');
    const sec = (title, cat) => `
      <b style="color:#ffdf9a;font-size:14px">${title}</b>
      ${MARKET_EXCHANGES.map((tr, i) => ({ tr, i })).filter(({ tr }) => tr.cat === cat).map(({ tr, i }) => {
        const isSpec = tr.cat === 'sell' && specials.includes(tr.give);
        const giveAmt = tr.giveAmt;
        const rawGet = tr.cat === 'sell' ? tr.getAmt + bonus : tr.getAmt;
        const getAmt = isSpec ? Math.round(rawGet * 1.8) : rawGet;
        const have = Math.floor(S.res[tr.give] || 0);
        const ok = have >= giveAmt;
        return `<div class="card" style="${isSpec ? 'border-color:rgba(255,214,100,0.75)' : ''}"><div class="row-sp">
          <div class="grow"><b>${RES[tr.give].name} ${giveAmt} → ${RES[tr.get].name} ${getAmt}</b> ${isSpec ? '<span class="pill warm">🔥 ×1.8</span>' : ''}<div class="small muted">보유: ${have.toLocaleString('ko-KR')}</div></div>
          <button class="btn primary sm" data-mkt="${i}" ${ok ? '' : 'disabled'}>교환</button>
        </div></div>`;
      }).join('')}`;
    body.innerHTML = `
      <div class="row-sp"><span class="pill warm">🔥 오늘 시세 ×1.8: ${specialNames}</span><span class="pill warm">${icon('gold', 13)} ${Math.floor(S.res.gold || 0).toLocaleString('ko-KR')}G</span></div>
      ${sec('1. 물품 → 골드 판매', 'sell')}
      ${sec('2. 골드 → 물품 구매', 'buy')}
      ${sec('3. 물품 ↔ 물품 직접 교환', 'barter')}
    `;
  } else if (activeSheet === 'trade' && visitData?.v) {
    const v = visitData.v;
    const trades = villageTrades(v.id, v.tree);
    body.innerHTML = `
      <div class="card"><b>${esc(v.villageName)} 특산품 교역소</b><p class="small muted" style="margin:0">이 마을에서는 아래 물품을 특별 시세로 교환해 줍니다!</p></div>
      ${trades.map((tr, i) => {
        const have = Math.floor(S.res[tr.give] || 0);
        const ok = have >= tr.giveAmt;
        return `<div class="card"><div class="row-sp">
          <div class="grow"><b>${tr.label}</b><div class="small muted">${RES[tr.give].name} ${tr.giveAmt}개 (보유 ${have}) → <b class="gold">${RES[tr.get].name} +${tr.getAmt}</b></div></div>
          <button class="btn primary sm" data-trade="${i}" ${ok ? '' : 'disabled'}>거래</button>
        </div></div>`;
      }).join('')}`;
  } else if (activeSheet === 'visitgb' && visitData?.v) {
    const v = visitData.v;
    body.innerHTML = `
      <div class="card"><b>${esc(v.nickname)}</b> ${titleBadge(v.title)}<p class="small muted" style="margin:0">“${esc(v.intro || '')}”</p></div>
      <div class="card form">
        <textarea id="gb-input" maxlength="80" rows="2" placeholder="따뜻한 한마디를 남겨 주세요 (최대 80자)"></textarea>
        <div class="row-sp"><span class="small muted" id="gb-count">0/80</span><button class="btn primary sm" data-act="post-comment">남기기</button></div>
      </div>
      <div class="gb-list">${(visitData.comments || []).slice(0, 30).map((c) => `<div class="gb-item"><div class="gb-meta"><b>${esc(c.authorName)}</b><span>${timeAgo(c.createdAt)}</span></div><p>${esc(c.text)}</p></div>`).join('') || '<div class="muted center pad">첫 방명록을 남겨 보세요!</div>'}</div>`;
  } else if (activeSheet === 'guest') {
    const unlockedTitles = ACHIEVEMENTS.filter((a) => S.achievements[a.id]);
    const gbHtml = myGuestbook === null ? '<div class="muted center pad">불러오는 중…</div>'
      : myGuestbook.list.length ? `<div class="gb-list">${myGuestbook.list.map((c) => `<div class="gb-item"><div class="gb-meta"><b>${esc(c.authorName)}</b><span>${timeAgo(c.createdAt)}</span>${c.id ? `<button class="gb-del" data-del="${esc(c.id)}">${icon('trash', 14)}</button>` : ''}</div><p>${esc(c.text)}</p></div>`).join('')}</div>`
      : '<div class="muted center pad">아직 방명록이 비어 있어요.</div>';
    const shownCode = codeRevealed ? syncCode() : 'STV-••••••••••••••••-••••';
    body.innerHTML = `
      <div class="row-sp"><b>내 마을 방명록</b><button class="btn sm" data-act="gb-refresh">새로고침</button></div>
      ${gbHtml}
      <b style="margin-top:6px">마을 설정</b>
      <div class="card form">
        <label>닉네임 (2~12자)<input id="set-nick" maxlength="12" value="${esc(S.nickname)}" /></label>
        <label>마을 이름 (2~12자)<input id="set-vname" maxlength="12" value="${esc(S.villageName)}" /></label>
        <label>마을 한줄 소개 (최대 40자)<input id="set-intro" maxlength="40" value="${esc(S.intro)}" /></label>
        <label>대표 칭호<select id="set-title"><option value="">칭호 없음</option>${unlockedTitles.map((a) => `<option value="${esc(a.title)}" ${S.title === a.title ? 'selected' : ''}>${esc(a.title)}</option>`).join('')}</select></label>
        <div class="row-sp"><span class="small muted">저사양 폰 이펙트 최적화 (눈·빛번짐 줄이기)</span><button class="btn sm ${S.lowFx ? 'primary' : ''}" data-act="toggle-lowfx">${S.lowFx ? '줄이기 ON' : '기본'}</button></div>
        <button class="btn primary wide" data-act="save-settings">설정 저장</button>
      </div>
      <b>동기화 코드 (다른 기기/APK 이어하기)</b>
      <div class="card form">
        <div class="code-box"><code id="sync-code">${esc(shownCode)}</code>
          <button class="btn sm" data-act="toggle-code">${codeRevealed ? '숨김' : '보기'}</button>
          <button class="btn sm" data-act="copy-code">복사</button>
        </div>
        <button class="btn wide" data-act="manual-save">지금 서버에 저장</button>
        <input id="restore-code" placeholder="STV-... 코드 입력" autocomplete="off" />
        <button class="btn wide" data-act="restore">동기화 코드로 불러오기</button>
        <button class="btn danger wide" data-act="reset">처음부터 다시 하기</button>
      </div>
      <div class="credit">만든이 kimkirik</div>`;
  }
}

// ---------- 동기화 / 랭킹 / 방문 ----------
const syncCode = () => `STV-${S.playerId.replace(/-/g, '')}-${S.secret}`;
function markDirty() {
  dirty = true;
  if (syncTimer) return;
  const wait = Math.max(3000, 30000 - (Date.now() - S.lastSyncAt));
  syncTimer = setTimeout(() => { syncTimer = null; doSync(); }, wait);
}
async function doSync(manual = false, keepalive = false) {
  if (syncing) return false;
  if (manual && Date.now() - S.lastSyncAt < 10000) { toast('방금 저장했어요. 잠시 후 다시 시도해 주세요.'); return false; }
  syncing = true;
  try {
    const d = await api.sync({
      playerId: S.playerId, secret: S.secret,
      nickname: S.nickname, villageName: S.villageName, intro: S.intro, title: S.title,
      tree: S.tree, facTotal: facTotal(S), blizzards: S.stats.blizzards || 0,
      lastSeenCommentAt: S.lastSeenCommentAt,
      snapshot: {
        tree: S.tree, fac: S.fac, upg: S.upg, temp: Math.round(S.temp), sat: Math.round(S.sat),
        residents: 4 + (S.fac.housing || 1) * 3, blizzards: S.stats.blizzards || 0,
        style: S.style, unlockedCosmetics: S.unlockedCosmetics,
        res: S.res, bag: S.bag, stats: S.stats, titlePoints: S.titlePoints, achievementsAt: S.achievements,
      },
    }, keepalive);
    dirty = false; S.registered = true; S.lastSyncAt = Date.now();
    if (typeof d.hearts === 'number') S.stats.heartsReceived = d.hearts;
    if (d.giftWood > 0) { S.res.wood += d.giftWood; toast(`이웃이 보낸 온기로 통나무 +${d.giftWood}!`, 'good'); }
    if (d.newComments > 0) S.unreadComments = d.newComments;
    checkAch(); saveState(); renderHUD();
    if (manual) toast('서버에 저장했어요.', 'good');
    return true;
  } catch (e) {
    if (manual) toast(e.message, 'bad');
    return false;
  } finally { syncing = false; }
}

async function loadRankings(force = false) {
  if (rankState.loading) return;
  rankState.loading = true;
  try {
    const d = await api.rankings(rankSort, force);
    rankState = { loading: false, list: d.players || [], offline: false };
  } catch {
    rankState = { loading: false, list: rankState.list || [], offline: true };
  }
  if (activeSheet === 'rank') renderSheet();
}

async function loadMyGuestbook() {
  if (!S.registered) { myGuestbook = { list: [] }; if (activeSheet === 'guest') renderSheet(); return; }
  try {
    const d = await api.village(S.playerId);
    myGuestbook = { list: d.comments || [] };
    S.unreadComments = 0; S.lastSeenCommentAt = Date.now(); saveState(); renderHUD();
  } catch { myGuestbook = { list: myGuestbook?.list || [] }; }
  if (activeSheet === 'guest') renderSheet();
}

async function openVisit(id) {
  if (id === S.playerId) { closeSheet(); return toast('내 마을이에요!'); }
  sfx.click(); closeSheet();
  const npc = NPC_VILLAGES.find((n) => n.id === id);
  try {
    const d = await api.village(id);
    visitData = npc
      ? { id, npc: true, v: npc, comments: [...(d.comments || []), ...(NPC_COMMENTS[id] || []).map((c) => ({ authorName: c.name, text: c.text, createdAt: Date.now() - c.ago * 1000 }))], online: true }
      : { id, v: d.village, comments: d.comments || [], online: true };
  } catch {
    if (npc) visitData = { id, npc: true, v: npc, comments: (NPC_COMMENTS[id] || []).map((c) => ({ authorName: c.name, text: c.text, createdAt: Date.now() - c.ago * 1000 })), online: false };
    else return toast('마을을 불러올 수 없어요.', 'bad');
  }
  world.player.x = 0; world.player.y = 190;
  $('#hud-bottom').classList.add('hidden');
  $('#visit-bar').classList.remove('hidden');
  const bv = $('#banner-visit');
  if (bv) {
    bv.className = 'top-banner info';
    bv.textContent = `${visitData.v.villageName} 방문 중 — 구경하고 거래하세요!`;
  }
  $('#banner-blizzard')?.classList.add('hidden');
  $('#banner-raid')?.classList.add('hidden');
  $('#banner-event')?.classList.add('hidden');
  $('#banner-star')?.classList.add('hidden');
  renderHUD();
}
function closeVisit() {
  visitData = null; closeSheet();
  $('#hud-bottom').classList.remove('hidden');
  $('#visit-bar').classList.add('hidden');
  $('#banner-visit')?.classList.add('hidden');
  renderHUD();
}

async function sendHeart() {
  if (!visitData) return;
  const id = visitData.id, day = todayKey();
  if ((S.heartLog[day] || []).includes(id)) return toast('오늘은 이미 이 마을에 온기를 보냈어요.');
  const finish = (rw) => {
    S.heartLog = { [day]: [...(S.heartLog[day] || []), id] };
    S.res.essence += rw; S.stats.heartsSent++; visitData.v.hearts++;
    sfx.heart(); toast(`온기를 보냈어요! 태양 정수 +${rw}`, 'good');
    checkAch(); saveState(); renderHUD();
  };
  try {
    if (!S.registered) await doSync(false);
    const d = await api.heart({ fromId: S.playerId, secret: S.secret, toId: id });
    finish(d.reward || 3);
  } catch (e) {
    if (e.offline && visitData.npc) return finish(3);
    toast(e.message, 'bad');
  }
}

async function postComment() {
  const inp = $('#gb-input');
  const text = (inp?.value || '').replace(/\s+/g, ' ').trim();
  if (!text) return toast('내용을 입력해 주세요.');
  if (hasBadWord(text)) { sfx.error(); return toast('비속어는 등록할 수 없어요.', 'bad'); }
  const day = todayKey();
  if (S.commentLog.day !== day) S.commentLog = { day, count: 0, lastAt: S.commentLog.lastAt };
  if (Date.now() - S.commentLog.lastAt < 15000) return toast('15초 뒤에 다시 남길 수 있어요.');
  if (S.commentLog.count >= 20) return toast('오늘은 20개까지 남길 수 있어요.');
  const finish = (c) => {
    S.commentLog.count++; S.commentLog.lastAt = Date.now(); S.stats.comments++;
    visitData.comments.unshift(c); inp.value = '';
    sfx.comment(); toast('방명록을 남겼어요!', 'good');
    checkAch(); saveState(); renderSheet();
  };
  try {
    if (!S.registered) await doSync(false);
    const d = await api.comment({ fromId: S.playerId, secret: S.secret, toId: visitData.id, text });
    finish(d.comment);
  } catch (e) {
    if (e.offline && visitData.npc) return finish({ authorName: S.nickname, text, createdAt: Date.now() });
    toast(e.message, 'bad');
  }
}

function checkAch() {
  const got = [];
  for (const a of ACHIEVEMENTS) {
    if (!S.achievements[a.id] && a.check(S)) {
      S.achievements[a.id] = Date.now();
      S.titlePoints += 10;
      if (!S.title) S.title = a.title;
      got.push(a);
      sfx.success(); toast(`업적 달성! 「${a.name}」 (+10P)`, 'good');
    }
  }
  if (got.length) { saveState(); markDirty(); renderHUD(); }
  return got;
}

// ---------- 메인 게임 루프 ----------
let lastT = performance.now(), saveAcc = 0, hudAcc = 0, autoAcc = 0, loopStarted = false;
function loop(now) {
  if (!loopStarted) return;
  if (document.hidden || !lastT || paused) {
    requestAnimationFrame(loop);
    return;
  }
  const dt = Math.min(0.05, Math.max(0, (now - lastT) / 1000));
  lastT = now;
  const tnow = Date.now();
  if (world && !S) {
    world.update(dt, tnow, rt);
    world.draw(now / 1000, dt, rt);
  }
  if (S && world) {
    if (typeof S.furnaceTemp !== 'number') S.furnaceTemp = 14;
    const minFurnace = 4 + (S.fac.furnace || 0) * 3;
    const hasSnowman = (S.style?.decor || []).includes('snowman');
    const coolRate = (rt.blizzard ? 0.28 : 0.12) * (hasSnowman ? 0.8 : 1.0);
    S.furnaceTemp = Math.max(minFurnace, S.furnaceTemp - coolRate * dt);

    const baseTemp = -18 + S.tree * 3 + Math.round((S.furnaceTemp - 10) * 0.5) - (rt.blizzard ? 18 : 0);
    S.temp += (baseTemp - S.temp) * Math.min(1, dt * 2);
    autoAcc += dt;
    if (autoAcc >= 1) {
      autoAcc = 0;
      if (S.fac.lumber > 0) S.res.wood += S.fac.lumber * 0.14;
      if (S.fac.kitchen > 0) S.res.meat += S.fac.kitchen * 0.12;
      if (S.fac.mine > 0) { S.res.ore += S.fac.mine * 0.14; S.res.essence += S.fac.mine * 0.02; }
      // 농사·낚시·해루질 자동 수급 (일꾼 고용 또는 세계수 Lv.2 이상 시 천천히 자동 축적)
      const wCnt = S.upg?.workers || 0;
      if (wCnt >= 1 || S.tree >= 2) {
        S.res.crop = (S.res.crop || 0) + 0.08 + wCnt * 0.03;
        S.res.fish = (S.res.fish || 0) + 0.06 + wCnt * 0.025;
        S.res.shell = (S.res.shell || 0) + 0.05 + wCnt * 0.02;
      }
      // 평상시에만 일꾼이 화로를 자동 유지 (눈보라 중에는 직접 장작 투입으로 위기감 유지!)
      const canAutoStoke = !rt.blizzard && (S.upg?.workers || 0) >= 1 && S.autoFurnace !== false;
      if (canAutoStoke && S.furnaceTemp < 16 && Math.floor(S.res.wood) >= 1) {
        S.res.wood -= 1;
        S.furnaceTemp = Math.min(45, S.furnaceTemp + 12);
        flashRes('wood', -1, '자동 화로 유지 (+12°C)');
        world.spawnParticles(0, 74, '#ff9c38', 8, 70, 'spark');
      }
    }
    // 튜토리얼 화로 체험 전에는 눈보라 대기
    if (!S.tutDone && S.tutStep <= 4 && S.nextBlizzardAt < tnow + 120000) {
      S.nextBlizzardAt = tnow + 180000;
    }
    if (!rt.blizzard && !visitData) {
      if (!rt.warned && tnow >= S.nextBlizzardAt - 25000) {
        rt.warned = true; sfx.warn();
        world?.dogBark?.('멍! 눈보라 와요!', 5);
        toast(`곧 눈보라가 몰려와요! 화로 ${Math.round(S.furnaceTemp)}°C — 장작을 투입하거나 보호할 자원을 고르세요.`, 'bad');
        modal('눈보라 경보!', `<p>25초 뒤 강한 눈보라가 몰려옵니다! 현재 화로 <b>${Math.round(S.furnaceTemp)}°C</b></p><p class="small muted">눈보라 중 화로가 18°C 아래로 떨어지면 손실이 발생합니다. 한파 대비로 우선 보호할 자원을 선택하세요!</p>`, [
          { label: '장작 보호', cls: 'primary' },
          { label: '고기 보호' },
        ]).then((idx) => {
          S.blizzardProtect = idx === 1 ? 'meat' : 'wood';
          toast(`${S.blizzardProtect === 'wood' ? '장작' : '고기'}을(를) 우선 보호하도록 설정했어요!`, 'good');
        });
      }
      if (tnow >= S.nextBlizzardAt) {
        rt.blizzard = true; rt.blizzardEnd = tnow + 45000; rt.safeSec = 0; rt.totalSec = 0; rt.coldPenalty = false;
        rt.maxFurnaceTemp = S.furnaceTemp;
        setBgmTension(true); startWind(); sfx.warn();
      }
    } else if (rt.blizzard) {
      rt.totalSec += dt;
      rt.maxFurnaceTemp = Math.max(rt.maxFurnaceTemp || 0, S.furnaceTemp);
      rt.coldPenalty = S.furnaceTemp < 18;
      if (!rt.coldPenalty) rt.safeSec += dt;
      if (!visitData) {
        const left = Math.max(0, Math.ceil((rt.blizzardEnd - tnow) / 1000));
        const bb = $('#banner-blizzard');
        if (bb) {
          bb.className = 'top-banner';
          bb.textContent = `❄️ 눈보라 ${left}초 · 기온 ${Math.round(S.temp)}°C · 화로 ${Math.round(S.furnaceTemp)}°C${rt.coldPenalty ? ' (위험! -50%)' : ' (안전)'}`;
        }
      }
      if (tnow >= rt.blizzardEnd) {
        rt.blizzard = false; rt.warned = false; rt.coldPenalty = false;
        setBgmTension(false); stopWind();
        $('#banner-blizzard')?.classList.add('hidden');
        S.nextBlizzardAt = tnow + 420000;
        const safeRatio = rt.safeSec / Math.max(1, rt.totalSec);
        const ok = safeRatio >= 0.45 || S.furnaceTemp >= 18;
        const safeS = Math.round(rt.safeSec), totS = Math.max(1, Math.round(rt.totalSec));
        const maxFT = Math.round(rt.maxFurnaceTemp || S.furnaceTemp), endFT = Math.round(S.furnaceTemp);
        if (ok) {
          const ess = 8 + S.tree * 4;
          const gold = 40 + S.tree * 25;
          S.res.essence += ess; S.res.gold += gold; S.titlePoints += 15; S.stats.blizzards++;
          const newly = checkAch();
          const bzAch = newly.some((a) => a.id === 'first_blizzard');
          sfx.blizzardSurvive();
          world?.startStarBonus?.();
          modal('눈보라 생존 성공!', `
            <p>장작으로 화로를 따뜻하게 유지해 눈보라를 버텨냈어요! (손실 0)</p>
            <p class="small muted">안전 유지: ${safeS}초 / ${totS}초 · 최고 화로 ${maxFT}°C · 종료 화로 ${endFT}°C</p>
            <p class="gold">획득 보상: 태양 정수 +${ess} · 골드 +${gold}G · 칭호 포인트 +15P</p>
            ${bzAch ? '<p class="ok"><b>업적 해금:</b> 「눈보라 생존자」 칭호를 얻었어요!</p>' : ''}
          `);
          markDirty();
        } else {
          const protect = S.blizzardProtect || 'wood';
          const rawW = protect === 'wood' ? 2 : 7;
          const rawM = protect === 'meat' ? 1 : 5;
          const lostWood = Math.min(Math.floor(S.res.wood), rawW);
          const lostMeat = Math.min(Math.floor(S.res.meat), rawM);
          S.res.wood -= lostWood;
          S.res.meat -= lostMeat;
          sfx.error();
          if (activeSheet) closeSheet();
          if (lostWood > 0) flashRes('wood', -lostWood, '눈보라 한파 손실');
          if (lostMeat > 0) flashRes('meat', -lostMeat, '눈보라 한파 손실');
          modal('눈보라에 마을이 얼어붙었어요', `
            <p>화로 안전 유지 시간이 부족했어요. (안전 ${safeS}초 / ${totS}초 · 최고 ${maxFT}°C · 종료 ${endFT}°C)</p>
            <p style="color:#ff9494">손실: 목재 -${lostWood} · 고기 -${lostMeat} (장작 투입으로 화로 18°C 이상 유지 시 손실 없음)</p>
          `);
        }
        saveState();
      }
    }

    world.update(dt, tnow, rt);
    world.draw(now / 1000, dt, rt);
    checkQuestProgress();
    checkLiveQuest();

    hudAcc += dt; saveAcc += dt;
    if (hudAcc >= 0.25) { hudAcc = 0; renderHUD(); }
    if (saveAcc >= 5) { saveAcc = 0; S.lastTick = tnow; saveState(); }
  }
  requestAnimationFrame(loop);
}

// ---------- 이벤트 바인딩 ----------
function bind() {
  $$('#hud-dock .si').forEach((el) => (el.innerHTML = icon(el.dataset.icon, 20)));
  $('#hud-dock').onclick = (e) => { const b = e.target.closest('[data-sheet]'); if (b) { sfx.click(); openSheet(b.dataset.sheet); } };
  $('#sheet-close').onclick = closeSheet;
  $('#sheet').onclick = (e) => { if (e.target.id === 'sheet') closeSheet(); };
  $('#btn-pause').onclick = openPause;
  $('#btn-help').onclick = openHelp;
  $('#btn-hud-fold').onclick = () => {
    sfx.click();
    S.hudFolded = !(S.hudFolded !== false);
    saveState();
    updateHudFoldUI();
  };
  $('#btn-mute').onclick = () => { S.muted = !S.muted; setMuted(S.muted); saveState(); renderHUD(); };
  $('#btn-save').onclick = () => doSync(true);
  $('#btn-boost').onclick = () => {
    const cost = boostWoodCost(S.tree);
    if (S.res.wood < cost) {
      sfx.error();
      world.highlightNearestPine(5);
      return toast(`목재가 부족해요! (필요: ${cost}개) 화살표가 가리키는 소나무를 채집해 보세요.`, 'bad');
    }
    S.res.wood -= cost;
    S.furnaceTemp = Math.min(45, (S.furnaceTemp ?? 14) + 12);
    S.stats.boosts = (S.stats.boosts || 0) + 1;
    rt.boostUntil = Math.max(rt.boostUntil, Date.now()) + 12000;
    rt.boostedOnce = true;
    sfx.fire();
    flashRes('wood', -cost, '장작 투입');
    toast(`화로에 장작 ${cost}개를 넣었어요! 화로 온도 +12°C → ${Math.round(S.furnaceTemp)}°C`, 'good');
    checkQuestProgress();
    checkLiveQuest();
    saveState(); renderHUD();
  };
  $('#quest-dialog').onclick = (e) => {
    const b = e.target.closest('[data-q]');
    if (!b) return;
    sfx.click();
    if (b.dataset.q === 'skip') {
      S.tutDone = true; questDoneFlag = false; saveState(); renderQuestUI();
      toast('안내는 우상단 ? 도움말에서 언제든 다시 볼 수 있어요.');
    } else if (b.dataset.q === 'next' && !b.disabled) {
      advanceQuest(false);
    }
  };
  $('#visit-back').onclick = closeVisit;
  $('#visit-heart').onclick = sendHeart;
  const vsw = $('#visit-share-wood');
  if (vsw) vsw.onclick = () => {
    if (!visitData?.v) return;
    const vid = visitData.v.id;
    const day = todayKey();
    if (!S.warmthGiven) S.warmthGiven = {};
    const givenList = S.warmthGiven[day] || [];
    if (givenList.includes(vid)) return toast('오늘은 이 마을에 이미 장작을 나눠 주었어요!', 'bad');
    if (Math.floor(S.res.wood || 0) < 5) return toast('나눠 줄 목재가 부족해요 (목재 5개 필요).', 'bad');
    S.res.wood -= 5;
    S.res.essence = (S.res.essence || 0) + 2;
    S.warmthGiven[day] = [...givenList, vid];
    visitData.v.hearts = (visitData.v.hearts || 0) + 1;
    S.stats.heartsSent = (S.stats.heartsSent || 0) + 1;
    sfx.coin();
    world?.spawnParticles(0, 0, '#ff9c38', 18, 120, 'spark');
    toast(`🔥 장작 5개를 나눠 주었어요! (상대 하트 +1 · 태양 정수 +2 획득)`, 'good');
    saveState(); renderHUD();
  };
  $('#visit-trade').onclick = () => { sfx.click(); openSheet('trade'); };
  $('#visit-gb').onclick = () => { sfx.click(); openSheet('visitgb'); };
  document.addEventListener('pointerdown', unlock, { passive: true });

  const resumeCanvas = () => {
    if (document.hidden) { lastT = 0; pauseBgm(); return; }
    lastT = performance.now();
    startBgm();
    if (world) { world.resize(); world.draw(lastT / 1000, 0.016, rt); }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { lastT = 0; pauseBgm(); if (S) saveState(); }
    else resumeCanvas();
  });
  window.addEventListener('pageshow', resumeCanvas);
  window.addEventListener('pagehide', () => { if (S) saveState(); });
  window.addEventListener('focus', resumeCanvas);
  document.addEventListener('resume', resumeCanvas);

  $('#sheet-body').onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.upg) {
      const id = b.dataset.upg, lv = S.upg[id] || 0, cost = upgCost(id, lv);
      if (S.res.gold < cost) return toast('골드가 부족해요!', 'bad');
      S.res.gold -= cost; S.upg[id] = lv + 1;
      if (id === 'workers') {
        if (!Array.isArray(S.workers)) S.workers = [];
        S.workers.push(makeWorker(S.workers.length));
      }
      sfx.upgrade(); toast('강화 완료!', 'good');
      checkQuestProgress(); saveState(); markDirty(); renderHUD(); renderSheet(); return;
    }
    if (b.dataset.feed !== undefined) {
      const idx = +b.dataset.feed;
      const wk = S.workers?.[idx];
      if (!wk) return;
      const foodOrder = [wk.favFood, ...WORKER_FOODS.filter((f) => f !== wk.favFood)];
      const chosen = foodOrder.find((f) => Math.floor(S.res[f] || 0) >= 1);
      if (!chosen) return toast('배식할 식량(고기·작물·생선·조개)이 부족해요!', 'bad');
      S.res[chosen] -= 1;
      const isFav = chosen === wk.favFood;
      wk.mealsToday = Math.min(3, (wk.mealsToday || 0) + 1);
      wk.fullness = Math.min(100, (wk.fullness || 50) + (isFav ? 45 : 30));
      if (wk.sick && wk.fullness >= 60) {
        wk.sick = false;
        wk.sickSec = 0;
        toast(`${wk.name}이(가) ${WORKER_FOOD_LABELS[chosen]}을(를) 먹고 건강을 회복했어요!`, 'good');
      } else {
        toast(`${wk.name} 배식 완료! (${WORKER_FOOD_LABELS[chosen]}${isFav ? ' · 선호 음식! 속도 +20%' : ''})`, 'good');
      }
      S.morale = Math.min(100, (S.morale ?? 80) + (isFav ? 4 : 2));
      sfx.coin(); saveState(); renderHUD(); renderSheet(); return;
    }
    if (b.dataset.arm !== undefined) {
      const idx = +b.dataset.arm;
      const wk = S.workers?.[idx];
      if (!wk || wk.sick) return toast('아픈 일꾼은 무장할 수 없어요!', 'bad');
      wk.armed = !wk.armed;
      sfx.click();
      toast(`${wk.name}: ${wk.armed ? '민병대 무장 완료! ⚔️' : '무장 해제'}`, 'good');
      saveState(); renderSheet(); return;
    }
    if (b.dataset.outer) {
      const oz = OUTER_ZONES.find((x) => x.id === b.dataset.outer);
      if (!oz) return;
      if (!S.outerFac) S.outerFac = { powerplant: 0, weapon_factory: 0, barracks: 0 };
      const lv = S.outerFac[oz.id] || 0;
      const cost = outerZoneCost(oz.id, lv);
      for (const [k, v] of Object.entries(cost)) {
        if (Math.floor(S.res[k] || 0) < v) return toast(`${RES[k]?.name || k}이(가) 부족해요!`, 'bad');
      }
      for (const [k, v] of Object.entries(cost)) S.res[k] -= v;
      S.outerFac[oz.id] = lv + 1;
      if (oz.id === 'powerplant') {
        const pMax = S.outerFac.powerplant * 35;
        S.power = { ...(S.power || {}), max: pMax, current: Math.min(pMax, (S.power?.current || 0) + 20) };
      }
      sfx.upgrade();
      toast(`${oz.name} Lv.${S.outerFac[oz.id]} ${lv > 0 ? '강화' : '건설'} 완료!`, 'good');
      saveState(); markDirty(); renderHUD(); renderSheet(); return;
    }
    if (b.dataset.craft) {
      const cw = CRAFT_WEAPONS.find((x) => x.id === b.dataset.craft);
      if (!cw) return;
      if (Math.floor(S.res.wood || 0) < cw.cost.wood || Math.floor(S.res.ore || 0) < cw.cost.ore || (S.power?.current || 0) < cw.cost.power) {
        return toast('재료 또는 전기가 부족해요!', 'bad');
      }
      S.res.wood -= cw.cost.wood;
      S.res.ore -= cw.cost.ore;
      S.power.current -= cw.cost.power;
      if (!S.craftedWeapons) S.craftedWeapons = {};
      const prev = S.craftedWeapons[cw.id] || { qty: 0, dur: cw.maxDur };
      S.craftedWeapons[cw.id] = { qty: prev.qty + 1, dur: cw.maxDur };
      sfx.upgrade();
      toast(`「${cw.name}」 제작 완료! (내구도 ${cw.maxDur})`, 'good');
      saveState(); renderHUD(); renderSheet(); return;
    }
    if (b.dataset.repair) {
      const cw = CRAFT_WEAPONS.find((x) => x.id === b.dataset.repair);
      if (!cw || !S.craftedWeapons?.[cw.id]) return;
      if (Math.floor(S.res.ore || 0) < 2) return toast('수리에 광석 2개가 필요해요!', 'bad');
      S.res.ore -= 2;
      S.craftedWeapons[cw.id].dur = cw.maxDur;
      sfx.coin();
      toast(`「${cw.name}」 수리 완료!`, 'good');
      saveState(); renderHUD(); renderSheet(); return;
    }
    if (b.dataset.cosCat) {
      const cat = b.dataset.cosCat, id = b.dataset.cosId;
      const item = COSMETICS[cat].find((x) => x.id === id);
      const list = S.unlockedCosmetics[cat] || [];
      if (!list.includes(id)) {
        if (S.titlePoints < item.cost) return toast('칭호 포인트가 부족해요!', 'bad');
        S.titlePoints -= item.cost; S.unlockedCosmetics[cat] = [...list, id];
      }
      if (cat === 'decor') {
        const cur = S.style.decor || [];
        S.style.decor = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      } else S.style[cat] = id;
      sfx.upgrade(); saveState(); markDirty(); renderSheet(); return;
    }
    if (b.dataset.sort) { rankSort = b.dataset.sort; renderSheet(); loadRankings(); return; }
    if (b.dataset.visit) { openVisit(b.dataset.visit); return; }
    if (b.dataset.wepUpg) {
      const curLv = Math.min(WEAPONS.length - 1, Math.max(0, S.weaponLv || 0));
      const nxt = WEAPONS[curLv + 1];
      if (!nxt || Math.floor(S.res.gold || 0) < nxt.cost) return toast('골드가 부족해요!', 'bad');
      S.res.gold -= nxt.cost;
      S.weaponLv = curLv + 1;
      sfx.upgrade();
      toast(`무기 진화 완료! 「${nxt.name}」 장착 (${nxt.desc})`, 'good');
      saveState(); renderHUD(); renderSheet(); return;
    }
    if (b.dataset.mkt !== undefined) {
      const tr = MARKET_EXCHANGES[+b.dataset.mkt];
      if (!tr || Math.floor(S.res[tr.give] || 0) < tr.giveAmt) return toast('교환할 자원이 부족해요.', 'bad');
      const rawGet = tr.cat === 'sell' ? tr.getAmt + (S.fac.market || 0) * 2 : tr.getAmt;
      const isSpec = tr.cat === 'sell' && getDailySpecials(todayKey()).includes(tr.give);
      const getAmt = isSpec ? Math.round(rawGet * 1.8) : rawGet;
      S.res[tr.give] -= tr.giveAmt;
      S.res[tr.get] = (S.res[tr.get] || 0) + getAmt;
      if (tr.get === 'gold') S.stats.goldEarned = (S.stats.goldEarned || 0) + getAmt;
      S.stats.trades = (S.stats.trades || 0) + 1;
      sfx.coin();
      toast(`교환 완료! ${isSpec ? '🔥 오늘 시세 ×1.8! ' : ''}${RES[tr.give].name} -${tr.giveAmt} → ${RES[tr.get].name} +${getAmt}`, 'good');
      checkAch(); saveState(); renderHUD(); renderSheet(); return;
    }
    if (b.dataset.trade !== undefined && visitData?.v) {
      const tr = villageTrades(visitData.v.id, visitData.v.tree)[+b.dataset.trade];
      if (!tr || (S.res[tr.give] || 0) < tr.giveAmt) return toast('교환할 자원이 부족해요.', 'bad');
      S.res[tr.give] -= tr.giveAmt; S.res[tr.get] = (S.res[tr.get] || 0) + tr.getAmt;
      if (tr.get === 'gold') S.stats.goldEarned = (S.stats.goldEarned || 0) + tr.getAmt;
      S.stats.trades = (S.stats.trades || 0) + 1;
      sfx.coin(); toast(`거래 성공! ${RES[tr.get].name} +${tr.getAmt}`, 'good');
      checkAch(); saveState(); renderHUD(); renderSheet(); return;
    }
    if (b.dataset.del) {
      try {
        await api.deleteComment({ ownerId: S.playerId, secret: S.secret, commentId: b.dataset.del });
        myGuestbook.list = myGuestbook.list.filter((c) => String(c.id) !== String(b.dataset.del));
        renderSheet(); toast('삭제했어요.');
      } catch (err) { toast(err.message, 'bad'); }
      return;
    }
    const act = b.dataset.act;
    if (act === 'toggle-lowfx') {
      S.lowFx = !S.lowFx;
      saveState();
      toast(`이펙트 모드: ${S.lowFx ? '줄이기 (저사양 최적화)' : '기본'}`, 'good');
      renderSheet(); return;
    }
    if (act === 'toggle-autofeed') {
      S.autoFeed = !S.autoFeed;
      saveState();
      toast(`자동 배식 ${S.autoFeed ? 'ON' : 'OFF'}`, 'good');
      renderSheet(); return;
    }
    if (act === 'charge-power') {
      const pMax = (S.outerFac?.powerplant || 0) * 35;
      if (pMax <= 0) return;
      if (!S.specialCrops) S.specialCrops = { canola: 0, potato: 0, strawberry: 0, sweetpotato: 0 };
      if ((S.specialCrops.canola || 0) >= 1) {
        S.specialCrops.canola -= 1;
        S.power.current = Math.min(pMax, (S.power.current || 0) + 18);
        toast('유채꽃 바이오 연료 투입! ⚡ +18', 'good');
      } else if ((S.specialCrops.potato || 0) >= 1) {
        S.specialCrops.potato -= 1;
        S.power.current = Math.min(pMax, (S.power.current || 0) + 10);
        toast('감자 비상 배터리 투입! ⚡ +10', 'good');
      } else if (Math.floor(S.res.wood || 0) >= 5) {
        S.res.wood -= 5;
        S.power.current = Math.min(pMax, (S.power.current || 0) + 12);
        toast('목재 비상 발전! ⚡ +12', 'good');
      } else {
        return toast('연료(유채꽃·감자·목재 5)가 부족해요!', 'bad');
      }
      sfx.fire(); saveState(); renderHUD(); renderSheet(); return;
    }
    if (act === 'save-pet-name') {
      const pn = ($('#pet-name-in')?.value || '').trim().slice(0, 8) || '리치';
      if (hasBadWord(pn)) return toast('사용할 수 없는 이름이에요.', 'bad');
      S.pet = { name: pn, enabled: true };
      world?.dogBark?.(`멍! 나는 ${pn}!`, 4);
      saveState(); toast(`펫 이름을 「${pn}」(으)로 바꿨어요!`, 'good'); renderSheet(); return;
    }
    if (act === 'rank-refresh') loadRankings(true);
    else if (act === 'gb-refresh') loadMyGuestbook();
    else if (act === 'post-comment') postComment();
    else if (act === 'manual-save') doSync(true);
    else if (act === 'toggle-code') { codeRevealed = !codeRevealed; renderSheet(); }
    else if (act === 'copy-code') {
      codeRevealed = true; renderSheet();
      try { await navigator.clipboard.writeText(syncCode()); toast('동기화 코드를 복사했어요!', 'good'); } catch { toast('코드를 직접 복사해 주세요.'); }
    } else if (act === 'save-settings') {
      const nick = $('#set-nick').value.trim(), vn = $('#set-vname').value.trim(), intro = $('#set-intro').value.trim().slice(0, 40), title = $('#set-title').value;
      if (nick.length < 2 || vn.length < 2 || hasBadWord(nick) || hasBadWord(vn) || hasBadWord(intro)) return toast('이름/소개글을 확인해 주세요.', 'bad');
      Object.assign(S, { nickname: nick, villageName: vn, intro, title });
      saveState(); markDirty(); renderHUD(); sfx.upgrade(); toast('설정을 저장했어요!', 'good');
    } else if (act === 'restore') {
      await restoreFromCode($('#restore-code').value);
    } else if (act === 'reset') {
      confirmReset();
    }
  };
  $('#sheet-body').oninput = (e) => { if (e.target.id === 'gb-input') $('#gb-count').textContent = `${e.target.value.length}/80`; };
}

async function restoreFromCode(code) {
  const m = String(code || '').trim().toUpperCase().match(/^STV-([0-9A-F]{32})-([A-Z0-9]{12})$/);
  if (!m) return toast('코드 형식이 올바르지 않아요.', 'bad');
  const h = m[1].toLowerCase();
  const pid = `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  try {
    const d = await api.restore(pid, m[2]);
    const snap = d.snapshot || {};
    S = newState(d.nickname, d.villageName);
    Object.assign(S, {
      playerId: pid, secret: m[2], intro: d.intro || S.intro, title: d.title || '',
      tree: snap.tree || 1, fac: { ...S.fac, ...(snap.fac || {}) }, upg: { ...S.upg, ...(snap.upg || {}) },
      res: { ...S.res, ...(snap.res || {}) }, bag: Array.isArray(snap.bag) ? snap.bag : [],
      stats: { ...S.stats, ...(snap.stats || {}), heartsReceived: d.hearts || 0 },
      titlePoints: snap.titlePoints || 15, achievements: snap.achievementsAt || {},
      style: snap.style || S.style, unlockedCosmetics: snap.unlockedCosmetics || S.unlockedCosmetics,
      tutDone: true, registered: true, lastSyncAt: Date.now(),
    });
    saveState(); toast('마을을 불러왔어요!', 'good'); location.reload();
  } catch (e) { toast(e.message, 'bad'); }
}

function showOnboard() {
  const o = $('#onboard');
  o.classList.remove('hidden');
  o.innerHTML = `<div class="onboard-card">
    <div style="text-align:center">${icon('tree', 58)}</div>
    <h1>설원의 세계수</h1>
    <p class="muted">직접 나무를 베고, 사냥·농사·낚시·해루질로 자원을 모아 돈을 벌고 거대한 세계수 마을을 키워 보세요!</p>
    <label>닉네임 (2~12자)<input id="ob-nick" maxlength="12" placeholder="예: 설원촌장" autocomplete="off" /></label>
    <label>마을 이름 (2~12자)<input id="ob-vname" maxlength="12" placeholder="예: 별빛 마을" autocomplete="off" /></label>
    <button class="btn primary wide" id="ob-start" style="padding:13px;font-size:15px">모험 시작하기</button>
    <details><summary>다른 기기 동기화 코드로 이어하기</summary>
      <input id="ob-code" placeholder="STV-..." autocomplete="off" />
      <button class="btn wide" id="ob-restore">불러오기</button>
    </details>
    <div class="credit">만든이 kimkirik</div>
  </div>`;
  $('#ob-start').onclick = () => {
    unlock();
    const nick = $('#ob-nick').value.trim(), vn = $('#ob-vname').value.trim();
    if (nick.length < 2 || vn.length < 2) {
      sfx.error(); return toast('닉네임과 마을 이름을 2~12자로 입력해 주세요.', 'bad');
    }
    if (hasBadWord(nick) || hasBadWord(vn)) {
      sfx.error(); return toast('고운 이름으로 지어 주세요.', 'bad');
    }
    S = newState(nick, vn); saveState(); o.classList.add('hidden'); sfx.levelUp(); start();
  };
  $('#ob-restore').onclick = () => restoreFromCode($('#ob-code').value);
}

function ensureWorld() {
  if (!world) {
    world = new SnowWorld($('#game'), {
      getState: () => S,
      getVisit: () => visitData,
      getGuideTarget: () => (!S || S.tutDone || questDoneFlag) ? null : (QUEST_STEPS[S.tutStep]?.target || null),
      onSyncDirty: markDirty,
      onAch: checkAch,
      onHUD: renderHUD,
      onToast: toast,
      onResChange: flashRes,
      onActionStatus: renderActionStatus,
      onZonePrompt: renderZonePrompt,
      onCampClick: openCampInfo,
      onTreeLevelUp: (lv, bonusGold, bonusEss) => {
        flashLevelUpScreen();
        if (activeSheet) closeSheet();
        const unlockText = TREE_UNLOCKS[lv] || '마을 전체 한파 방어력 강화 및 보상 증가';
        modal(`세계수 Lv.${lv} (${TREE_NAMES[lv]}) 성장!`, `
          <p class="ok"><b>새로 할 수 있게 된 것:</b> ${esc(unlockText)}</p>
          <p class="gold">레벨업 보상: 골드 +${bonusGold.toLocaleString('ko-KR')}G · 태양 정수 +${bonusEss} · 칭호 포인트 +10P</p>
          <p class="small muted">상단 세계수 트래커에서 다음 성장 목표를 확인해 보세요.</p>
        `);
      },
      onRaidState: (st) => {
        let alertEl = document.getElementById('raid-alert-vignette');
        if (st?.active && !visitData) {
          if (!alertEl) {
            alertEl = document.createElement('div');
            alertEl.id = 'raid-alert-vignette';
            alertEl.className = 'raid-alert-vignette';
            document.body.appendChild(alertEl);
          }
        } else if (alertEl) {
          alertEl.remove();
        }
        const b = $('#banner-raid');
        if (!b) return;
        if (!st || visitData) { b.classList.add('hidden'); b.onclick = null; return; }
        b.className = 'top-banner raid';
        const npcInfo = st.totalNpc > 0 ? ` · 주민 ${st.aliveNpc}/${st.totalNpc}` : ` · 보호 ${st.guard}%`;
        b.textContent = `🚨 침공! [페이즈 ${st.phase}] 적 ${st.left} (웨이브 ${st.wave}/${st.totalWaves})${npcInfo}`;
        b.onclick = () => {
          const en = world?.enemies?.[0];
          if (en && world) {
            world.fishingPier = null;
            world.player.actionTarget = null;
            world.selectedWorker = null;
            world.tapGoal = { type: 'enemy', obj: en, x: en.x, y: en.y, label: en.name };
            world.moveTarget = { x: en.x, y: en.y + 10 };
          }
        };
      },
      onStarBonus: (leftSec) => {
        const b = $('#banner-star');
        if (!b) return;
        if (!leftSec || visitData) { b.classList.add('hidden'); return; }
        b.className = 'top-banner info';
        b.textContent = `✨ 별똥별 보너스 ${leftSec}초 — 서리 보석을 주우세요!`;
      },
      onRareEvent: (ev) => {
        const b = $('#banner-event');
        if (!b) return;
        if (!ev || visitData) { b.classList.add('hidden'); b.onclick = null; return; }
        b.className = 'top-banner event';
        b.textContent = `★ ${ev.name} 출현! 눌러서 잡기`;
        b.onclick = () => {
          if (world?.rareEvent) {
            world.tapGoal = { type: 'event', obj: world.rareEvent, x: world.rareEvent.x, y: world.rareEvent.y, label: world.rareEvent.name };
            world.moveTarget = { x: world.rareEvent.x, y: world.rareEvent.y + 12 };
          }
        };
      },
      onCampMeet: handleCampMeet,
      onLoadingChange: (loading) => $('#loading-pill')?.classList.toggle('hidden', !loading),
    });
  }
  if (!loopStarted) { loopStarted = true; requestAnimationFrame(loop); }
}

function start() {
  setMuted(S.muted);
  const offSec = Math.min(OFFLINE_CAP_SEC, Math.max(0, (Date.now() - (S.lastTick || Date.now())) / 1000));
  if (offSec > 180) {
    const w = Math.round((S.fac.lumber || 0) * 0.25 * offSec);
    const g = Math.round((S.fac.market || 0) * 0.3 * offSec);
    if (w > 0 || g > 0) { S.res.wood += w; S.res.gold += g; toast(`오프라인 보상! 통나무 +${w}, 골드 +${g}G`, 'good'); }
  }
  S.lastTick = Date.now();
  ensureWorld();
  // 등짐 복원 (저장된 등짐이 있으면 그대로 유지, 용량 초과 방지)
  const cap = world.bagCap(S);
  world.player.bag = (S.bag || []).slice(0, cap);
  renderHUD();
  if (S.registered && Date.now() - S.lastSyncAt > 5 * 60000) doSync(false);
}

bind();
if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('.local')) navigator.serviceWorker.register('./sw.js').catch(() => {});
ensureWorld();
S = loadState();
if (S) start(); else showOnboard();
