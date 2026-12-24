// 설원의 세계수 v2.0 — 풀스크린 2.5D 액션 생존·농사·바닷일·무역·소셜 메인 컨트롤러
import { SAVE_KEY, OFFLINE_CAP_SEC, RES, TREE_NAMES, ZONES, UPGRADES, COSMETICS, ACHIEVEMENTS, NPC_VILLAGES, NPC_COMMENTS, POWER_FORMULA, upgCost, calcPower, villageTrades, hasBadWord, esc, fmt, timeAgo, todayKey } from './data.js';
import { SnowWorld } from './world.js';
import { sfx, setMuted, unlock, startWind, stopWind, startBgm, pauseBgm } from './audio.js';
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
const rt = { blizzard: false, blizzardEnd: 0, warned: false, safeSec: 0, totalSec: 0, boostUntil: 0 };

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
    v: 2,
    playerId: uuid(),
    secret: secretKey(),
    nickname, villageName,
    intro: '직접 나무 베고 낚시하며 키우는 설원 마을이에요!',
    title: '',
    res: { wood: 15, meat: 6, crop: 4, fish: 0, shell: 0, gold: 40, ore: 0, essence: 2 },
    tree: 1,
    treeProg: {},
    fac: { furnace: 1, market: 1, lumber: 0, kitchen: 0, housing: 1, mine: 0 },
    zoneProg: {},
    upg: { axe: 0, bag: 0, speed: 0, workers: 0 },
    temp: 4,
    sat: 75,
    titlePoints: 15,
    stats: { treesChopped: 0, hunted: 0, harvested: 0, seaCaught: 0, trades: 0, goldEarned: 0, blizzards: 0, heartsSent: 0, heartsReceived: 0, comments: 0, bestRank: 0 },
    achievements: {},
    style: { sky: 'aurora', light: 'gold', decor: [] },
    unlockedCosmetics: { sky: ['aurora'], light: ['gold'], decor: [] },
    nextBlizzardAt: now + 210 * 1000,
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
    s.style = { ...base.style, ...(old.style || {}), decor: Array.isArray(old.style?.decor) ? old.style.decor : [] };
    s.unlockedCosmetics = {
      sky: [...new Set(['aurora', ...(old.unlockedCosmetics?.sky || [])])],
      light: [...new Set(['gold', ...(old.unlockedCosmetics?.light || [])])],
      decor: [...new Set(old.unlockedCosmetics?.decor || [])],
    };
    return s;
  } catch { return null; }
}
function saveState() {
  if (!S) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch {}
}

const facTotal = (s) => ZONES.reduce((a, z) => a + (s.fac[z.id] || 0), 0);
const myPower = (s) => calcPower(s.tree, facTotal(s), s.stats.blizzards || 0, s.stats.heartsReceived || 0);

// ---------- 토스트 & 모달 ----------
let toastTimer = null;
function toast(msg, type = '') {
  const t = $('#toast');
  t.textContent = msg; t.className = 'show ' + type;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.className = ''), 2400);
}
function modal(title, html, buttons = [{ label: '확인' }]) {
  const m = $('#modal');
  m.innerHTML = `<div class="modal-card"><h3>${title}</h3><div class="modal-body">${html}</div><div class="modal-btns">${buttons.map((b, i) => `<button class="btn ${b.cls || (i === buttons.length - 1 ? 'primary' : '')}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
  m.classList.remove('hidden');
  return new Promise((resolve) => {
    m.onclick = (e) => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      sfx.click();
      const i = +b.dataset.i;
      m.classList.add('hidden'); m.onclick = null; resolve(i);
    };
  });
}

// ---------- HUD ----------
function titleBadge(t) { return t ? `<span class="title-badge">${icon('medal', 12)}${esc(t)}</span>` : ''; }
function renderHUD() {
  if (!S) return;
  const v = visitData?.v;
  $('#hud-vname').innerHTML = v
    ? `${icon('home', 14)} ${esc(v.villageName)} <span class="muted small">(${esc(v.nickname)})</span>`
    : `${icon('tree', 15)} ${esc(S.villageName)} · Lv.${S.tree} ${titleBadge(S.title)}`;

  const tCls = S.temp >= 0 ? 'warm' : S.temp >= -15 ? 'cold' : 'freeze';
  const chips = [
    ['wood', fmt(S.res.wood)],
    ['meat', fmt(S.res.meat)],
    ['crop', fmt(S.res.crop)],
    ['fish', fmt(S.res.fish)],
    ['shell', fmt(S.res.shell)],
    ['gold', fmt(S.res.gold)],
    ['essence', fmt(S.res.essence)],
  ];
  $('#hud-res').innerHTML = chips.map(([k, val]) => `<span class="rchip"><img class="hud-ic" src="./sprites/item_${k}.png" alt="${RES[k].name}" />${val}</span>`).join('')
    + `<span class="rchip ${tCls}">${icon('temp', 14)}${Math.round(S.temp)}°C</span>`;

  if (world) {
    $('#hud-bag').textContent = `등짐 ${world.player.bag.length}/${world.bagCap(S)}`;
  }
  $('#btn-mute').innerHTML = icon(S.muted ? 'mute' : 'sound', 18);
  $('#btn-save').innerHTML = icon('save', 18);
  const b = $('#guest-badge');
  b.classList.toggle('hidden', !S.unreadComments);
  b.textContent = S.unreadComments > 9 ? '9+' : S.unreadComments || '';
}

// ---------- 슬라이드 시트 ----------
function openSheet(name) {
  activeSheet = name;
  $('#sheet').classList.remove('hidden');
  renderSheet();
  if (name === 'rank') loadRankings();
  if (name === 'guest' && (myGuestbook === null || S.unreadComments > 0)) loadMyGuestbook();
}
function closeSheet() {
  activeSheet = '';
  $('#sheet').classList.add('hidden');
}

function renderSheet() {
  const titleMap = { upgrade: '장비 강화 · 업적', rank: '설원 랭킹 · 마을 방문', cosmetic: '마을 꾸미기', guest: '방명록 · 설정', trade: '이웃 마을 특산품 거래', visitgb: '마을 방명록' };
  $('#sheet-title').textContent = titleMap[activeSheet] || '메뉴';
  const body = $('#sheet-body');

  if (activeSheet === 'upgrade') {
    body.innerHTML = `
      <div class="row-sp"><span class="muted small">골드로 캐릭터 능력을 강화하세요</span><span class="pill warm">${icon('gold', 13)} ${fmt(S.res.gold)}G</span></div>
      ${UPGRADES.map((u) => {
        const lv = S.upg[u.id] || 0;
        const cost = upgCost(u.id, lv);
        const max = lv >= u.max;
        return `<div class="card"><div class="row-sp">
          <div class="grow"><b>${u.name}</b> <span class="pill">Lv.${lv}/${u.max}</span><div class="small muted">${u.desc}</div></div>
          <button class="btn primary sm" data-upg="${u.id}" ${max || S.res.gold < cost ? 'disabled' : ''}>${max ? 'MAX' : `${fmt(cost)}G`}</button>
        </div></div>`;
      }).join('')}
      <h3 style="margin:6px 0 0;font-size:14px;color:#ffe6a8">업적 & 칭호 (${Object.keys(S.achievements).length}/${ACHIEVEMENTS.length})</h3>
      ${ACHIEVEMENTS.map((a) => {
        const done = !!S.achievements[a.id];
        return `<div class="card" style="opacity:${done ? 1 : 0.6}"><div class="row-sp">
          <div><b>${a.name}</b><div class="small muted">${a.desc}</div></div>
          ${titleBadge(a.title)}
        </div></div>`;
      }).join('')}`;
  } else if (activeSheet === 'cosmetic') {
    const sec = (label, cat) => `
      <b style="color:#ffdf9a;font-size:13px">${label}</b>
      <div class="cos-grid">${COSMETICS[cat].map((it) => {
        const has = (S.unlockedCosmetics[cat] || []).includes(it.id);
        const on = cat === 'decor' ? (S.style.decor || []).includes(it.id) : S.style[cat] === it.id;
        return `<button class="cos-item ${on ? 'on' : ''}" data-cos-cat="${cat}" data-cos-id="${it.id}">
          <b>${esc(it.name)}</b><small class="muted">${esc(it.desc)}</small>
          <span class="pill ${on ? 'warm' : ''}">${on ? '적용 중' : has ? '적용' : `${it.cost}P 해금`}</span>
        </button>`;
      }).join('')}</div>`;
    body.innerHTML = `
      <div class="row-sp"><span class="muted small">방문객에게도 그대로 보여요!</span><span class="pill warm">${icon('medal', 12)} ${S.titlePoints}P</span></div>
      ${sec('설원 하늘 테마', 'sky')}${sec('세계수 불빛 색', 'light')}${sec('마을 장식', 'decor')}`;
  } else if (activeSheet === 'rank') {
    const server = (rankState.list || []).filter((p) => p.id !== S.playerId);
    const me = { id: S.playerId, nickname: S.nickname, villageName: S.villageName, title: S.title, tree: S.tree, facTotal: facTotal(S), blizzards: S.stats.blizzards || 0, hearts: S.stats.heartsReceived || 0, power: myPower(S), me: true };
    const all = [...server, ...NPC_VILLAGES, me];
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
      <div class="row-sp"><span class="small muted">줄을 누르면 그 마을에 직접 놀러 가 거래·방명록 가능!</span><button class="btn sm" data-act="rank-refresh">새로고침</button></div>
      <div class="rank-list">${all.slice(0, 50).map((p, i) => `<button class="rank-row ${p.me ? 'me' : ''}" data-visit="${esc(p.id)}">
        <span class="rk ${i < 3 ? 'top' + (i + 1) : ''}">${i + 1}</span>
        <span class="grow"><b>${esc(p.nickname)}</b> ${titleBadge(p.title)}${p.npc ? '<span class="npc">NPC</span>' : ''}<small>${esc(p.villageName)} · 세계수 Lv.${p.tree} · 시설 ${p.facTotal}</small></span>
        <span class="rv">${val(p)}</span>
      </button>`).join('')}</div>`;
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
    body.innerHTML = `
      <div class="row-sp"><b>내 마을 방명록</b><button class="btn sm" data-act="gb-refresh">새로고침</button></div>
      ${gbHtml}
      <b style="margin-top:6px">마을 설정</b>
      <div class="card form">
        <label>닉네임 (2~12자)<input id="set-nick" maxlength="12" value="${esc(S.nickname)}" /></label>
        <label>마을 이름 (2~12자)<input id="set-vname" maxlength="12" value="${esc(S.villageName)}" /></label>
        <label>마을 한줄 소개 (최대 40자)<input id="set-intro" maxlength="40" value="${esc(S.intro)}" /></label>
        <label>대표 칭호<select id="set-title"><option value="">칭호 없음</option>${unlockedTitles.map((a) => `<option value="${esc(a.title)}" ${S.title === a.title ? 'selected' : ''}>${esc(a.title)}</option>`).join('')}</select></label>
        <button class="btn primary wide" data-act="save-settings">설정 저장</button>
      </div>
      <b>동기화 코드 (다른 기기/APK 이어하기)</b>
      <div class="card form">
        <div class="code-box"><code id="sync-code">${esc(syncCode())}</code><button class="btn sm" data-act="copy-code">복사</button></div>
        <button class="btn wide" data-act="manual-save">지금 서버에 저장</button>
        <input id="restore-code" placeholder="STV-... 코드 입력" autocomplete="off" />
        <button class="btn wide" data-act="restore">동기화 코드로 불러오기</button>
        <button class="btn danger wide" data-act="reset">처음부터 다시 하기</button>
      </div>`;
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
        res: S.res, stats: S.stats, titlePoints: S.titlePoints, achievementsAt: S.achievements,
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
  $('#hud-side').classList.add('hidden');
  $('#hud-bottom').classList.add('hidden');
  $('#visit-bar').classList.remove('hidden');
  $('#top-banner').className = 'top-banner info';
  $('#top-banner').textContent = `${visitData.v.villageName} 방문 중 — 자유롭게 걸어 다니며 구경하고 거래하세요!`;
  renderHUD();
}
function closeVisit() {
  visitData = null; closeSheet();
  $('#hud-side').classList.remove('hidden');
  $('#hud-bottom').classList.remove('hidden');
  $('#visit-bar').classList.add('hidden');
  $('#top-banner').classList.add('hidden');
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
  let any = false;
  for (const a of ACHIEVEMENTS) {
    if (!S.achievements[a.id] && a.check(S)) {
      S.achievements[a.id] = Date.now();
      S.titlePoints += 10;
      if (!S.title) S.title = a.title;
      sfx.success(); toast(`업적 달성! 「${a.name}」 (+10P)`, 'good');
      any = true;
    }
  }
  if (any) { saveState(); markDirty(); renderHUD(); }
}

// ---------- 메인 게임 루프 ----------
let lastT = performance.now(), saveAcc = 0, hudAcc = 0, autoAcc = 0, loopStarted = false;
function loop(now) {
  if (!loopStarted) return;
  if (document.hidden || !lastT) {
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
    // 온도 & 자동 시설 생산
    const baseTemp = -18 + S.tree * 3 + (S.fac.furnace || 0) * 4 + (rt.boostUntil > tnow ? 8 : 0) - (rt.blizzard ? 18 : 0);
    S.temp += (baseTemp - S.temp) * Math.min(1, dt * 2);
    autoAcc += dt;
    if (autoAcc >= 1) {
      autoAcc = 0;
      if (S.fac.lumber > 0) S.res.wood += S.fac.lumber * 0.4;
      if (S.fac.kitchen > 0) S.res.meat += S.fac.kitchen * 0.25;
      if (S.fac.mine > 0) { S.res.ore += S.fac.mine * 0.25; S.res.essence += S.fac.mine * 0.04; }
    }
    // 눈보라 이벤트
    if (!rt.blizzard && !visitData) {
      if (!rt.warned && tnow >= S.nextBlizzardAt - 25000) { rt.warned = true; sfx.warn(); toast('곧 눈보라가 몰려와요! 화로에 장작을 넣으세요!', 'bad'); }
      if (tnow >= S.nextBlizzardAt) {
        rt.blizzard = true; rt.blizzardEnd = tnow + 50000; rt.safeSec = 0; rt.totalSec = 0;
        startWind(); sfx.warn();
      }
    } else if (rt.blizzard) {
      rt.totalSec += dt;
      if (S.temp >= -12) rt.safeSec += dt;
      if (!visitData) {
        const left = Math.max(0, Math.ceil((rt.blizzardEnd - tnow) / 1000));
        $('#top-banner').className = 'top-banner';
        $('#top-banner').textContent = `눈보라 진행 중! ${left}초 · 온도 ${Math.round(S.temp)}°C (장작 투입으로 버티세요!)`;
      }
      if (tnow >= rt.blizzardEnd) {
        rt.blizzard = false; rt.warned = false; stopWind();
        if (!visitData) $('#top-banner').classList.add('hidden');
        S.nextBlizzardAt = tnow + 360000;
        if (rt.safeSec / Math.max(1, rt.totalSec) >= 0.55) {
          const ess = 8 + S.tree * 3, gold = 50 * S.tree;
          S.res.essence += ess; S.res.gold += gold; S.titlePoints += 15; S.stats.blizzards++;
          sfx.success(); toast(`눈보라 생존 성공! 정수 +${ess}, 골드 +${gold}G, +15P`, 'good');
          checkAch(); markDirty();
        } else {
          sfx.error(); toast('눈보라가 매서웠어요! 화로를 강화해 보세요.', 'bad');
        }
      }
    }

    world.update(dt, tnow, rt);
    world.draw(now / 1000, dt, rt);

    hudAcc += dt; saveAcc += dt;
    if (hudAcc >= 0.25) { hudAcc = 0; renderHUD(); }
    if (saveAcc >= 5) { saveAcc = 0; S.lastTick = tnow; saveState(); }
  }
  requestAnimationFrame(loop);
}

// ---------- 이벤트 바인딩 ----------
function bind() {
  $$('#hud-side .si').forEach((el) => (el.innerHTML = icon(el.dataset.icon, 22)));
  $('#hud-side').onclick = (e) => { const b = e.target.closest('[data-sheet]'); if (b) { sfx.click(); openSheet(b.dataset.sheet); } };
  $('#sheet-close').onclick = closeSheet;
  $('#sheet').onclick = (e) => { if (e.target.id === 'sheet') closeSheet(); };
  $('#btn-mute').onclick = () => { S.muted = !S.muted; setMuted(S.muted); saveState(); renderHUD(); };
  $('#btn-save').onclick = () => doSync(true);
  $('#btn-boost').onclick = () => {
    if (S.res.wood < 8) { sfx.error(); return toast('통나무가 8개 필요해요!', 'bad'); }
    S.res.wood -= 8; rt.boostUntil = Math.max(rt.boostUntil, Date.now()) + 12000;
    sfx.fire(); toast('화로에 장작을 넣었어요! (+8°C · 12초)', 'good'); renderHUD();
  };
  $('#visit-back').onclick = closeVisit;
  $('#visit-heart').onclick = sendHeart;
  $('#visit-trade').onclick = () => { sfx.click(); openSheet('trade'); };
  $('#visit-gb').onclick = () => { sfx.click(); openSheet('visitgb'); };
  document.addEventListener('pointerdown', unlock, { passive: true });

  const resumeCanvas = () => {
    if (document.hidden) { lastT = 0; pauseBgm(); return; }
    lastT = performance.now();
    startBgm();
    if (world) {
      world.resize();
      world.draw(lastT / 1000, 0.016, rt);
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { lastT = 0; pauseBgm(); if (S) saveState(); }
    else resumeCanvas();
  });
  window.addEventListener('pageshow', resumeCanvas);
  window.addEventListener('focus', resumeCanvas);
  document.addEventListener('resume', resumeCanvas);

  $('#sheet-body').onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.upg) {
      const id = b.dataset.upg, lv = S.upg[id] || 0, cost = upgCost(id, lv);
      if (S.res.gold < cost) return toast('골드가 부족해요!', 'bad');
      S.res.gold -= cost; S.upg[id] = lv + 1;
      sfx.upgrade(); toast('강화 완료!', 'good'); saveState(); markDirty(); renderHUD(); renderSheet(); return;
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
    if (act === 'rank-refresh') loadRankings(true);
    else if (act === 'gb-refresh') loadMyGuestbook();
    else if (act === 'post-comment') postComment();
    else if (act === 'manual-save') doSync(true);
    else if (act === 'copy-code') {
      try { await navigator.clipboard.writeText(syncCode()); toast('동기화 코드를 복사했어요!', 'good'); } catch { toast('코드를 직접 복사해 주세요.'); }
    } else if (act === 'save-settings') {
      const nick = $('#set-nick').value.trim(), vn = $('#set-vname').value.trim(), intro = $('#set-intro').value.trim().slice(0, 40), title = $('#set-title').value;
      if (nick.length < 2 || vn.length < 2 || hasBadWord(nick) || hasBadWord(vn) || hasBadWord(intro)) return toast('이름/소개글을 확인해 주세요.', 'bad');
      Object.assign(S, { nickname: nick, villageName: vn, intro, title });
      saveState(); markDirty(); renderHUD(); sfx.upgrade(); toast('설정을 저장했어요!', 'good');
    } else if (act === 'restore') {
      await restoreFromCode($('#restore-code').value);
    } else if (act === 'reset') {
      const i = await modal('처음부터 다시 하기', '<p>현재 기기의 진행 상황을 초기화할까요?</p>', [{ label: '취소' }, { label: '초기화', cls: 'danger' }]);
      if (i === 1) { localStorage.removeItem(SAVE_KEY); localStorage.removeItem('stv_save_v1'); location.reload(); }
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
      res: { ...S.res, ...(snap.res || {}) }, stats: { ...S.stats, ...(snap.stats || {}), heartsReceived: d.hearts || 0 },
      titlePoints: snap.titlePoints || 15, achievements: snap.achievementsAt || {},
      style: snap.style || S.style, unlockedCosmetics: snap.unlockedCosmetics || S.unlockedCosmetics,
      registered: true, lastSyncAt: Date.now(),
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
  </div>`;
  $('#ob-start').onclick = () => {
    unlock();
    const nick = $('#ob-nick').value.trim(), vn = $('#ob-vname').value.trim();
    if (nick.length < 2 || vn.length < 2 || hasBadWord(nick) || hasBadWord(vn)) return toast('2~12자로 고운 이름을 지어 주세요.', 'bad');
    S = newState(nick, vn); saveState(); o.classList.add('hidden'); sfx.levelUp(); start();
  };
  $('#ob-restore').onclick = () => restoreFromCode($('#ob-code').value);
}

function ensureWorld() {
  if (!world) {
    world = new SnowWorld($('#game'), {
      getState: () => S,
      getVisit: () => visitData,
      onSyncDirty: markDirty,
      onAch: checkAch,
      onHUD: renderHUD,
      onToast: toast,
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
  renderHUD();
  if (S.registered && Date.now() - S.lastSyncAt > 5 * 60000) doSync(false);
}

bind();
if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('.local')) navigator.serviceWorker.register('./sw.js').catch(() => {});
ensureWorld();
S = loadState();
if (S) start(); else showOnboard();
