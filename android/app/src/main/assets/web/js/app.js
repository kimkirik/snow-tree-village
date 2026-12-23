// 설원의 세계수 — 메인 UI 컨트롤러 (v1.1.0)
import { RES, FACILITIES, FAC_ORDER, WORKER_FACS, TREE_NAMES, ACHIEVEMENTS, NPC_VILLAGES, NPC_COMMENTS, POWER_FORMULA, EXPEDITIONS, RELICS, COSMETICS, DAILY_QUESTS, CHECKIN_REWARDS, VISITOR_EVENTS, treeCost, facCost, facMaxLevel, workerCap, housingCap, hasBadWord, esc, fmt, timeAgo, todayKey, SAVE_KEY } from './data.js';
import * as G from './game.js';
import { VillageRenderer } from './render.js';
import { sfx, setMuted, unlock, startWind, stopWind } from './audio.js';
import { icon } from './icons.js';
import { api } from './api.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

let S = null;
const rt = { blizzard: false, blizzardEnd: 0, blizzardTree: 1, safeSec: 0, totalSec: 0, boostUntil: 0, warned: false, events: [], woodOk: true, visitor: null };
let tab = 'village';
let renderer, visitRenderer;
let visitData = null;
let dirty = false, syncTimer = null, syncing = false;
let rankSort = 'power';
let myGuestbook = null;

// ---------- 라이브 바인딩 ----------
const live = {}, dis = {};
function L(key, fn, tag = 'span', cls = '') { live[key] = fn; return `<${tag} class="${cls}" data-live="${key}">${fn()}</${tag}>`; }
function D(key, fn) { dis[key] = fn; return `data-dis="${key}" ${fn() ? 'disabled' : ''}`; }
function updateLive() {
  for (const el of $$('[data-live]')) {
    const f = live[el.dataset.live]; if (!f) continue;
    const v = f(); if (el._v !== v) { el.innerHTML = v; el._v = v; }
  }
  for (const el of $$('[data-dis]')) { const f = dis[el.dataset.dis]; if (f) el.disabled = !!f(); }
}
const costHtml = (cost) => Object.entries(cost || {}).map(([k, v]) => `<span class="cost ${(S.res[k] || 0) >= v ? '' : 'lack'}">${icon(k, 14)}${fmt(v)}</span>`).join('');
const gainHtml = (gain) => Object.entries(gain || {}).map(([k, v]) => k === 'titlePoints' ? `<span class="cost">${icon('medal', 14)}+${v}</span>` : k === 'sat' ? `<span class="cost">${icon('smile', 14)}+${v}</span>` : `<span class="cost">${icon(k, 14)}+${fmt(v)}</span>`).join('');
const rate = (v) => (v >= 0 ? '+' : '') + (Math.abs(v) < 10 ? v.toFixed(1) : Math.round(v));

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
      const keep = buttons[i].onClick && buttons[i].onClick(m) === false;
      if (keep) return;
      m.classList.add('hidden'); m.onclick = null; resolve(i);
    };
  });
}

// ---------- 상단 & 자원 바 ----------
function titleBadge(t) { return t ? `<span class="title-badge">${icon('medal', 12)}${esc(t)}</span>` : ''; }
function renderTop() {
  $('#vname').textContent = S.villageName;
  $('#nick').innerHTML = `${esc(S.nickname)} ${titleBadge(S.title)}`;
  $('#btn-mute').innerHTML = icon(S.muted ? 'mute' : 'sound', 20);
  $('#btn-save').innerHTML = icon('save', 20);
}
function renderResbar() {
  const items = Object.keys(RES).map((k) => `<div class="res" title="${RES[k].name}">${icon(k, 16)}${L('r-' + k, () => fmt(S.res[k]), 'b')}${L('rr-' + k, () => { const v = G.netRates(S)[k] * 60; return `<i class="${v < 0 ? 'neg' : ''}">${rate(v)}/분</i>`; }, 'span', 'rr')}</div>`).join('');
  $('#resbar').innerHTML = items + `<div class="res temp">${icon('temp', 16)}${L('r-temp', () => `<b class="${tempCls(S.temp)}">${S.temp.toFixed(1)}°C</b>`)}</div>`;
}
const tempCls = (t) => (t >= 5 ? 'warm' : t >= -10 ? 'mild' : t >= -18 ? 'cold' : 'freeze');
const tempLabel = (t) => (t >= 5 ? '따뜻함' : t >= -10 ? '견딜 만함' : t >= -18 ? '추움' : '혹한');

// ---------- 탭 ----------
function switchTab(name) {
  tab = name;
  $$('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  $$('.tab').forEach((s) => s.classList.toggle('active', s.id === 'tab-' + name));
  renderTab();
  if (name === 'rank') loadRankings();
  if (name === 'guest' && (myGuestbook === null || S.unreadComments > 0)) loadMyGuestbook();
}
function renderTab() {
  if (tab === 'village') renderVillagePanel();
  else if (tab === 'build') renderBuild();
  else if (tab === 'people') renderPeople();
  else if (tab === 'rank') renderRank();
  else if (tab === 'guest') renderGuest();
}

// ----- 내 마을 -----
function meter(val, max, cls) { return `<div class="meter ${cls}"><i style="width:${Math.max(0, Math.min(100, (val / max) * 100))}%"></i></div>`; }
function blizzardCard() {
  return `<div class="card bz-card">
    ${L('bz-state', () => {
      const now = Date.now();
      if (rt.blizzard) {
        const left = Math.max(0, Math.ceil((rt.blizzardEnd - now) / 1000));
        const ratio = rt.totalSec ? rt.safeSec / rt.totalSec : 1;
        return `<div class="card-h">${icon('snow', 18)}<b>눈보라 진행 중!</b><span class="pill danger">${left}초</span></div>
          <p class="muted">마을 온도를 <b>${G.BLIZZARD_SAFE_TEMP}°C 이상</b>으로 60% 이상 유지하면 생존 보너스!</p>
          <div class="row-sp"><span>안전 유지율</span><b class="${ratio >= 0.6 ? 'ok' : 'bad'}">${Math.round(ratio * 100)}%</b></div>${meter(ratio * 100, 100, ratio >= 0.6 ? 'good' : 'bad')}`;
      }
      const sec = Math.max(0, Math.ceil((S.nextBlizzardAt - now) / 1000));
      return `<div class="card-h">${icon('snow', 18)}<b>다음 눈보라</b><span class="pill ${sec <= 30 ? 'danger' : ''}">${Math.floor(sec / 60)}분 ${String(sec % 60).padStart(2, '0')}초</span></div>
        <p class="muted">눈보라 땐 기온이 ${Math.round(12 + S.tree * 1.5)}°C 급강하해요. 장작을 넉넉히 모아 두세요.</p>`;
    }, 'div')}
    <div class="furnace-ctl">
      <span>${icon('fire', 16)} 화로 출력</span>
      <div class="seg" id="fpower">${[0, 1, 2, 3].map((p) => `<button data-fp="${p}" class="${S.furnacePower === p ? 'on' : ''}">${['끔', '약', '중', '강'][p]}</button>`).join('')}</div>
    </div>
    <button class="btn fire wide" data-act="boost" ${D('boost', () => S.res.wood < G.BOOST_COST)}>${icon('fire', 18)} 장작 투입 (+${G.BOOST_HEAT}°C · ${G.BOOST_SEC}초) — 장작 ${G.BOOST_COST}${L('boost-left', () => rt.boostUntil > Date.now() ? ` · <b>${Math.ceil((rt.boostUntil - Date.now()) / 1000)}초 남음</b>` : '')}</button>
  </div>`;
}
function renderVillagePanel() {
  const el = $('#village-panel');
  const canCk = G.canCheckin(S);
  const ckIdx = (S.checkin?.streak || 0) % CHECKIN_REWARDS.length;
  const expDone = S.expedition && Date.now() >= S.expedition.endsAt;
  el.innerHTML = `
  ${rt.visitor ? `<div class="card visitor-card">
    <div class="card-h">${icon('sparkle', 18)}<b>${esc(rt.visitor.who)}이(가) 마을에 찾아왔어요!</b><span class="pill warm">특별 이벤트</span></div>
    <p class="muted">${esc(rt.visitor.title)}</p>
    <button class="btn primary wide" data-act="open-visitor">만나러 가기</button>
  </div>` : ''}
  ${canCk ? `<div class="card checkin-card">
    <div class="row-sp"><div><b>${icon('gift', 16)} ${ckIdx + 1}일차 출석 선물 도착!</b><div class="small muted">${CHECKIN_REWARDS[ckIdx].label}</div></div><button class="btn primary sm" data-act="checkin">받기</button></div>
  </div>` : ''}
  ${expDone ? `<div class="card checkin-card">
    <div class="row-sp"><div><b>${icon('compass', 16)} 설원 탐험대가 돌아왔어요!</b><div class="small muted">보상과 고대 유물을 확인하세요.</div></div><button class="btn primary sm" data-act="exp-claim">수령</button></div>
  </div>` : ''}
  <div class="stats-grid">
    <div class="stat">${icon('temp', 20)}<div><small>마을 온도</small>${L('v-temp', () => `<b class="${tempCls(S.temp)}">${S.temp.toFixed(1)}°C · ${tempLabel(S.temp)}</b>`)}</div></div>
    <div class="stat">${icon('smile', 20)}<div><small>만족도</small>${L('v-sat', () => `<b>${Math.round(S.sat)} <i class="muted">(생산 ×${G.satMult(S).toFixed(2)})</i></b>`)}</div></div>
    <div class="stat">${icon('people', 20)}<div><small>주민</small>${L('v-res', () => `<b>${S.residents} / ${housingCap(S.fac.housing)}명</b>`)}</div></div>
    <div class="stat">${icon('power', 20)}<div><small>전투력</small>${L('v-pow', () => `<b>${fmt(G.myPower(S))}</b>`)}</div></div>
  </div>
  <div class="card tree-card">
    ${L('tree-info', () => `<div class="card-h">${icon('tree', 20)}<b>세계수 Lv.${S.tree} · ${TREE_NAMES[S.tree]}</b><span class="pill warm">온기 +${G.treeWarmth(S).toFixed(1).replace('.0', '')}°C</span></div>
      ${S.tree < 10 ? `<p class="muted">장작·물·태양 정수를 바치면 세계수가 자라 마을이 따뜻해지고, 겨울 동물 친구들이 찾아와요.</p>
      <div class="cost-row">${costHtml(treeCost(S.tree))}</div>` : '<p class="gold">세계수가 신목이 되었습니다! 설원 전체가 당신의 온기를 느낍니다.</p>'}`, 'div')}
    <button class="btn primary wide" data-act="feed" ${D('feed', () => S.tree >= 10 || !G.canAfford(S, treeCost(S.tree)))}>${icon('essence', 18)} 세계수에 바치기</button>
  </div>
  <div class="quick-row">
    <button class="btn" data-act="open-cosmetics">${icon('sparkle', 16)} 마을 꾸미기 (${S.titlePoints}P)</button>
    <button class="btn" data-act="go-exp">${icon('compass', 16)} 설원 탐험대</button>
  </div>
  ${blizzardCard()}`;
}

// ----- 마을 꾸미기 모달 -----
function openCosmetics() {
  const renderSection = (title, cat) => {
    const items = COSMETICS[cat];
    const unlocked = S.unlockedCosmetics[cat] || [];
    return `<div class="cos-sec"><h4>${title}</h4><div class="cos-grid">${items.map((it) => {
      const has = unlocked.includes(it.id);
      const on = cat === 'decor' ? (S.style.decor || []).includes(it.id) : S.style[cat] === it.id;
      return `<button class="cos-item ${on ? 'on' : ''}" data-cos-cat="${cat}" data-cos-id="${it.id}">
        <b>${esc(it.name)}</b>
        <small>${esc(it.desc)}</small>
        <span class="pill ${on ? 'warm' : ''}">${on ? '장착 중' : has ? '장착' : `${it.cost}P 해금`}</span>
      </button>`;
    }).join('')}</div></div>`;
  };
  const m = $('#modal');
  const paint = () => {
    m.innerHTML = `<div class="modal-card modal-tall">
      <div class="row-sp"><h3>${icon('sparkle', 18)} 마을 꾸미기</h3><span class="pill warm">${icon('medal', 12)} ${S.titlePoints}P</span></div>
      <p class="muted small">꾸민 하늘·불빛·장식은 다른 유저가 내 마을을 방문할 때도 그대로 보여요!</p>
      <div class="cos-scroll">${renderSection('하늘 테마', 'sky')}${renderSection('세계수 불빛 색', 'light')}${renderSection('마을 장식 (복수 장착 가능)', 'decor')}</div>
      <div class="modal-btns"><button class="btn primary" data-close="1">닫기</button></div>
    </div>`;
  };
  paint();
  m.classList.remove('hidden');
  m.onclick = (e) => {
    if (e.target.closest('[data-close]')) { m.classList.add('hidden'); m.onclick = null; renderVillagePanel(); return; }
    const b = e.target.closest('[data-cos-id]');
    if (!b) return;
    const res = G.buyOrEquipCosmetic(S, b.dataset.cosCat, b.dataset.cosId);
    if (res === 'points') { sfx.error(); return toast('칭호 포인트가 부족해요. 업적·눈보라·탐험으로 모아 보세요!', 'bad'); }
    sfx.upgrade(); G.save(S); markDirty();
    if (renderer) renderer.sayRandom('마을이 더 예뻐졌어!');
    paint();
  };
}

// ----- 방문객 랜덤 이벤트 모달 -----
function openVisitorModal() {
  const ev = rt.visitor;
  if (!ev) return;
  const m = $('#modal');
  m.innerHTML = `<div class="modal-card">
    <h3>${icon('sparkle', 18)} ${esc(ev.title)}</h3>
    <p class="intro">${esc(ev.text)}</p>
    <div class="visitor-choices">${ev.choices.map((c, i) => {
      const ok = G.canAfford(S, c.cost);
      return `<button class="btn ${i === 0 ? 'primary' : ''} wide" data-vc="${i}" ${ok ? '' : 'disabled'}>${esc(c.label)}</button>`;
    }).join('')}</div>
    <div class="modal-btns"><button class="btn" data-vc="-1">나중에</button></div>
  </div>`;
  m.classList.remove('hidden');
  m.onclick = (e) => {
    const b = e.target.closest('[data-vc]');
    if (!b) return;
    const idx = +b.dataset.vc;
    m.classList.add('hidden'); m.onclick = null;
    if (idx < 0) return;
    const ch = ev.choices[idx];
    if (!G.canAfford(S, ch.cost)) return toast('자원이 부족해요.', 'bad');
    G.pay(S, ch.cost);
    for (const [k, v] of Object.entries(ch.gain || {})) {
      if (k === 'titlePoints') S.titlePoints += v;
      else if (k === 'sat') S.sat = Math.min(100, S.sat + v);
      else S.res[k] += v;
    }
    rt.visitor = null;
    S.nextVisitorAt = Date.now() + (150 + Math.random() * 90) * 1000;
    sfx.success(); toast(ch.msg, 'good');
    if (renderer) renderer.sayRandom('반가운 손님이었어!');
    checkAch(); G.save(S); renderVillagePanel();
  };
}

// ----- 건설/시설 -----
function renderBuild() {
  const el = $('#tab-build');
  const max = facMaxLevel(S.tree);
  el.innerHTML = `<div class="page">
    <div class="page-h"><h2>건설 · 시설</h2><span class="pill">최대 Lv.${max} (세계수 Lv.${S.tree})</span></div>
    ${FAC_ORDER.map((id) => {
      const f = FACILITIES[id];
      return `<div class="card fac">
        <div class="fac-ic">${facIcon(id)}</div>
        <div class="fac-main">
          ${L('fac-h-' + id, () => `<div class="card-h"><b>${f.name}</b><span class="pill">${S.fac[id] ? 'Lv.' + S.fac[id] : '미건설'}</span></div>`, 'div')}
          <p class="muted">${f.desc}</p>
          ${L('fac-p-' + id, () => facProdText(id), 'div', 'fac-prod')}
          ${L('fac-c-' + id, () => S.fac[id] >= max ? `<div class="muted small">세계수를 키우면 더 올릴 수 있어요.</div>` : `<div class="cost-row">${costHtml(facCost(id, S.fac[id]))}</div>`, 'div')}
        </div>
        <button class="btn primary up" data-up="${id}" ${D('up-' + id, () => S.fac[id] >= max || !G.canAfford(S, facCost(id, S.fac[id])))}>${S.fac[id] ? '업그레이드' : '건설'}</button>
      </div>`;
    }).join('')}
  </div>`;
}
function facIcon(id) {
  const m = { lumber: 'wood', well: 'water', greenhouse: 'food', furnace: 'fire', housing: 'home', mine: 'ore' };
  return icon(m[id], 28, id === 'housing' ? 'warm-ic' : '');
}
function facProdText(id) {
  const lv = S.fac[id];
  if (id === 'furnace') return `열기 <b>+${G.furnaceHeat(S)}°C</b> · 장작 소모 <b>${(G.furnaceBurn(S) * 60).toFixed(1)}/분</b> (출력 ${['끔', '약', '중', '강'][S.furnacePower]})`;
  if (id === 'housing') return `주민 정원 <b>${housingCap(lv)}명</b>`;
  if (!lv) return '<span class="muted">건설하면 자동 생산이 시작돼요.</span>';
  const w = Math.min(S.workers[id], workerCap(lv));
  const rm = 1 + G.relicBonus(S).prod;
  return Object.entries(FACILITIES[id].prod).map(([k, v]) => `${icon(k, 14)} <b>${rate(v * lv * (0.4 + 0.3 * w) * G.satMult(S) * rm * 60)}/분</b>`).join(' ') + ` · 일꾼 ${w}/${workerCap(lv)}`;
}

// ----- 주민/이벤트 (탐험대 · 고대 유물 · 일일 퀘스트 포함) -----
function renderPeople() {
  G.ensureDaily(S);
  const el = $('#tab-people');
  const relicCount = Object.keys(S.relics || {}).length;
  const totalRelics = Object.keys(RELICS).length;
  el.innerHTML = `<div class="page">
    <div class="page-h"><h2>일일 퀘스트 & 출석</h2><span class="pill warm">연속 ${S.checkin?.streak || 0}일</span></div>
    <div class="card">
      ${G.canCheckin(S)
        ? `<div class="row-sp"><span>${icon('gift', 16)} 오늘 출석 선물이 기다려요!</span><button class="btn primary sm" data-act="checkin">출석 보상 받기</button></div>`
        : `<div class="row-sp small muted"><span>${icon('check', 14)} 오늘 출석 완료! 내일 또 선물을 받으세요.</span><b>${S.checkin.streak}일차</b></div>`}
      <div class="dq-list">${DAILY_QUESTS.map((q) => {
        const cur = Math.min(q.goal, S.daily[q.key] || 0);
        const claimed = !!S.daily.claimed[q.id];
        const ready = cur >= q.goal && !claimed;
        return `<div class="dq-item ${claimed ? 'done' : ''}">
          <div class="grow"><b>${q.name}</b><small class="muted"> (${cur}/${q.goal}) · ${q.desc}</small><div class="cost-row">${gainHtml(q.reward)}</div></div>
          <button class="btn ${ready ? 'primary' : ''} sm" data-dq="${q.id}" ${ready ? '' : 'disabled'}>${claimed ? '완료' : '수령'}</button>
        </div>`;
      }).join('')}</div>
    </div>

    <div class="page-h" id="sec-exp"><h2>설원 탐험대</h2><span class="pill">유물 ${relicCount}/${totalRelics}</span></div>
    <div class="card">
      ${L('exp-status', () => {
        if (!S.expedition) return '<p class="muted small">탐험대를 보내면 대량의 자원과 영구 버프 고대 유물을 발견할 수 있어요.</p>';
        const ex = EXPEDITIONS.find((e) => e.id === S.expedition.id);
        const left = Math.max(0, Math.ceil((S.expedition.endsAt - Date.now()) / 1000));
        if (left <= 0) return `<div class="row-sp"><b>${icon('compass', 16)} ${ex.name} 탐험 완료!</b><button class="btn primary sm" data-act="exp-claim">보상 수령</button></div>`;
        const total = Math.max(1, (S.expedition.endsAt - S.expedition.startedAt) / 1000);
        const pct = Math.min(100, Math.round(((total - left) / total) * 100));
        return `<div class="row-sp"><b>${icon('compass', 16)} ${ex.name} 탐험 중…</b><span class="pill warm">${Math.floor(left / 60)}분 ${String(left % 60).padStart(2, '0')}초</span></div>${meter(pct, 100, 'good')}`;
      }, 'div')}
      <div class="exp-list">${EXPEDITIONS.map((ex) => {
        const lock = S.tree < ex.reqTree;
        const dur = Math.round(ex.sec * (1 - G.relicBonus(S).expSpeed));
        return `<div class="exp-item">
          <div class="grow">
            <b>${ex.name}</b> <span class="muted small">${Math.round(dur / 60)}분 · 유물 확률 ${Math.round(ex.relicChance * 100)}%</span>
            <div class="small muted">${ex.desc}</div>
            <div class="cost-row small">비용: ${costHtml(ex.cost)}</div>
          </div>
          <button class="btn primary sm" data-exp="${ex.id}" ${D('exp-' + ex.id, () => !!S.expedition || lock || !G.canAfford(S, ex.cost))}>${lock ? `Lv.${ex.reqTree}` : '파견'}</button>
        </div>`;
      }).join('')}</div>
    </div>

    <div class="page-h"><h2>고대 유물 도감</h2><span class="pill">${relicCount}/${totalRelics}</span></div>
    <div class="relic-grid">${Object.entries(RELICS).map(([id, r]) => {
      const has = !!S.relics[id];
      return `<div class="relic ${has ? 'done' : ''}">${icon(has ? 'sparkle' : 'lock', 18)}<div><b>${r.name}</b><small>${r.desc}</small></div></div>`;
    }).join('')}</div>

    <div class="page-h"><h2>주민 배치</h2>${L('p-idle', () => `<span class="pill">대기 주민 ${G.idle(S)}명 / 전체 ${S.residents}명</span>`)}</div>
    <div class="card">
      ${L('p-sat', () => {
        const fed = S.res.food > 0;
        return `<div class="row-sp"><span>${icon('smile', 16)} 만족도</span><b>${Math.round(S.sat)}</b></div>${meter(S.sat, 100, S.sat >= 50 ? 'good' : 'bad')}
        <ul class="factors">
          <li class="${S.temp >= -10 ? 'ok' : 'bad'}">온도: ${S.temp.toFixed(1)}°C (${tempLabel(S.temp)})</li>
          <li class="${fed ? 'ok' : 'bad'}">식량: ${fed ? '충분' : '부족!'} (소모 ${(G.foodUse(S) * 60).toFixed(1)}/분)</li>
          <li>만족도 50 이상 + 식량 10 이상이면 20초마다 주민이 늘어요 (정원 ${housingCap(S.fac.housing)}명)</li>
          <li>생산 보너스: ×${(G.satMult(S) * (1 + G.relicBonus(S).prod)).toFixed(2)}</li>
        </ul>`;
      }, 'div')}
    </div>
    ${WORKER_FACS.map((id) => `<div class="card worker-row">
      <div class="fac-ic sm">${facIcon(id)}</div>
      <div class="grow">${L('w-h-' + id, () => `<b>${FACILITIES[id].name}</b> <span class="muted">${S.fac[id] ? 'Lv.' + S.fac[id] : '미건설'}</span><div class="small muted">${S.fac[id] ? facProdText(id) : '건설 후 배치 가능'}</div>`, 'div')}</div>
      <div class="stepper">
        <button data-w="${id}" data-d="-1" ${D('wm-' + id, () => !S.workers[id])}>${icon('minus', 16)}</button>
        ${L('w-n-' + id, () => `${S.workers[id]}/${workerCap(S.fac[id])}`, 'b')}
        <button data-w="${id}" data-d="1" ${D('wp-' + id, () => G.idle(S) <= 0 || S.workers[id] >= workerCap(S.fac[id]))}>${icon('plus', 16)}</button>
      </div>
    </div>`).join('')}

    <div class="page-h"><h2>눈보라 이벤트</h2></div>
    ${blizzardCard()}
    <div class="card">
      <div class="row-sp"><span>${icon('snow', 16)} 눈보라 생존</span><b>${S.stats.blizzards}회</b></div>
      <div class="row-sp"><span>${icon('medal', 16)} 칭호 포인트</span><b>${S.titlePoints}P</b></div>
    </div>

    <div class="page-h"><h2>업적 & 칭호</h2><span class="pill">${Object.keys(S.achievements).length}/${ACHIEVEMENTS.length}</span></div>
    <div class="ach-list">${ACHIEVEMENTS.map((a) => {
      const done = !!S.achievements[a.id];
      return `<div class="ach ${done ? 'done' : ''}">${icon(done ? 'check' : 'lock', 22)}<div><b>${a.name}</b><small>${a.desc}</small><span class="title-badge ${done ? '' : 'off'}">${icon('medal', 11)}${a.title}</span></div></div>`;
    }).join('')}</div>
  </div>`;
}

// ----- 랭킹 -----
let rankState = { loading: false, list: null, offline: false, at: 0, cached: false };
function myEntry() {
  return { id: S.playerId, nickname: S.nickname, villageName: S.villageName, title: S.title, tree: S.tree, facTotal: G.facTotal(S), blizzards: S.stats.blizzards, hearts: S.stats.heartsReceived, power: G.myPower(S), me: true };
}
const sortKey = { power: 'power', tree: 'tree', hearts: 'hearts' };
function mergedRanking() {
  const server = (rankState.list || []).filter((p) => p.id !== S.playerId);
  const all = [...server, ...NPC_VILLAGES, myEntry()];
  const k = sortKey[rankSort];
  all.sort((a, b) => b[k] - a[k] || b.power - a.power);
  return all;
}
function renderRank() {
  const el = $('#tab-rank');
  const all = mergedRanking();
  const myIdx = all.findIndex((p) => p.me);
  const me = all[myIdx];
  const top = all.slice(0, 50);
  const val = (p) => rankSort === 'power' ? `${fmt(p.power)}` : rankSort === 'tree' ? `Lv.${p.tree}` : `${p.hearts}`;
  const valIc = rankSort === 'power' ? 'power' : rankSort === 'tree' ? 'tree' : 'heart';
  el.innerHTML = `<div class="page">
    <div class="page-h"><h2>설원 랭킹</h2><button class="btn sm" data-act="rank-refresh">새로고침</button></div>
    <div class="seg wide" id="rank-sort">
      ${[['power', '전투력'], ['tree', '세계수 레벨'], ['hearts', '받은 하트']].map(([s, n]) => `<button data-sort="${s}" class="${rankSort === s ? 'on' : ''}">${n}</button>`).join('')}
    </div>
    <div class="formula">${icon('power', 14)} 전투력 = ${POWER_FORMULA}</div>
    <div class="my-rank card">
      <div class="rk">${myIdx < 50 ? myIdx + 1 : '50+'}</div>
      <div class="grow"><b>${esc(me.nickname)}</b> ${titleBadge(me.title)}<div class="small muted">${esc(me.villageName)} · 내 순위</div>
      <div class="small muted">Lv.${me.tree}×100 + 시설 ${me.facTotal}×20 + 눈보라 ${me.blizzards}×50 + 하트 ${me.hearts}×10 = <b class="gold">${me.power}</b></div></div>
      <div class="rv">${icon(valIc, 16)}${val(me)}</div>
    </div>
    ${rankState.loading ? '<div class="muted center pad">랭킹을 불러오는 중…</div>' : ''}
    ${rankState.offline ? '<div class="note">서버에 연결할 수 없어 NPC 샘플 마을과 내 기록만 보여 드려요.</div>' : ''}
    <div class="rank-list">${top.map((p, i) => `<button class="rank-row ${p.me ? 'me' : ''}" data-visit="${esc(p.id)}">
      <span class="rk ${i < 3 ? 'top' + (i + 1) : ''}">${i + 1}</span>
      <span class="grow"><b>${esc(p.nickname)}</b> ${titleBadge(p.title)}${p.npc ? '<span class="npc">NPC</span>' : ''}<small>${esc(p.villageName)} · 세계수 Lv.${p.tree} · 시설 ${p.facTotal}</small></span>
      <span class="rv">${icon(valIc, 14)}${val(p)}</span>
    </button>`).join('')}</div>
    <p class="muted small center pad">랭킹은 60초마다 갱신돼요 · 줄을 누르면 그 마을을 방문합니다</p>
  </div>`;
}
async function loadRankings(force = false) {
  if (rankState.loading) return;
  rankState.loading = true; renderRank();
  try {
    const d = await api.rankings(rankSort, force);
    rankState = { loading: false, list: d.players || [], offline: false, at: Date.now(), cached: !!d.cached };
  } catch (e) {
    rankState = { loading: false, list: rankState.list || [], offline: true, at: Date.now() };
  }
  const byPow = [...(rankState.list || []).filter((p) => p.id !== S.playerId), ...NPC_VILLAGES, myEntry()].sort((a, b) => b.power - a.power);
  const r = byPow.findIndex((p) => p.me) + 1;
  if (r > 0 && (!S.stats.bestRank || r < S.stats.bestRank)) { S.stats.bestRank = r; checkAch(); }
  if (tab === 'rank') renderRank();
}

// ----- 방명록/설정 -----
const syncCode = () => `STV-${S.playerId.replace(/-/g, '')}-${S.secret}`;
function renderGuest() {
  const el = $('#tab-guest');
  const unlockedTitles = ACHIEVEMENTS.filter((a) => S.achievements[a.id]);
  el.innerHTML = `<div class="page">
    <div class="page-h"><h2>내 마을 방명록</h2><button class="btn sm" data-act="gb-refresh">불러오기</button></div>
    <div id="my-gb">${myGuestbookHtml()}</div>

    <div class="page-h"><h2>마을 설정</h2></div>
    <div class="card form">
      <label>닉네임 (2~12자)<input id="set-nick" maxlength="12" value="${esc(S.nickname)}" /></label>
      <label>마을 이름 (2~12자)<input id="set-vname" maxlength="12" value="${esc(S.villageName)}" /></label>
      <label>마을 한줄 소개 (최대 40자)<input id="set-intro" maxlength="40" value="${esc(S.intro)}" /></label>
      <label>대표 칭호
        <select id="set-title"><option value="">칭호 없음</option>${unlockedTitles.map((a) => `<option value="${esc(a.title)}" ${S.title === a.title ? 'selected' : ''}>${esc(a.title)}</option>`).join('')}</select>
      </label>
      <button class="btn primary wide" data-act="save-settings">설정 저장</button>
    </div>

    <div class="page-h"><h2>동기화 코드 (복구 키)</h2></div>
    <div class="card form">
      <p class="muted small">이 코드를 다른 기기나 Android 앱에 입력하면 마을을 그대로 이어서 할 수 있어요. 비밀번호처럼 남에게 보여 주지 마세요.</p>
      <div class="code-box"><code id="sync-code">${esc(syncCode())}</code><button class="btn sm" data-act="copy-code">${icon('copy', 14)} 복사</button></div>
      <div class="row-sp small"><span class="muted">마지막 서버 저장</span>${L('last-sync', () => `<b>${S.lastSyncAt ? timeAgo(S.lastSyncAt) : '아직 없음'}</b>`)}</div>
      <button class="btn wide" data-act="manual-save">${icon('save', 16)} 지금 서버에 저장</button>
      <label>다른 기기의 코드로 불러오기<input id="restore-code" placeholder="STV-..." autocomplete="off" /></label>
      <button class="btn wide" data-act="restore">불러오기 (현재 기기 진행 덮어쓰기)</button>
    </div>

    <div class="page-h"><h2>기타</h2></div>
    <div class="card form">
      <button class="btn wide" data-act="toggle-mute">${S.muted ? '소리 켜기' : '소리 끄기'}</button>
      <button class="btn danger wide" data-act="reset">처음부터 다시 하기</button>
      <p class="muted small center">설원의 세계수 v1.1.0 · 진행 상황은 이 기기에 자동 저장돼요</p>
    </div>
  </div>`;
}
function myGuestbookHtml() {
  if (myGuestbook === null) return '<div class="muted center pad">방명록을 불러오는 중이거나 아직 불러오지 않았어요.</div>';
  if (myGuestbook.error) return `<div class="note">${esc(myGuestbook.error)}</div>`;
  if (!myGuestbook.list.length) return '<div class="muted center pad">아직 방명록이 비어 있어요. 이웃 마을을 방문해 먼저 인사해 보세요!</div>';
  return `<div class="gb-list">${myGuestbook.list.map((c) => commentHtml(c, true)).join('')}</div>`;
}
function commentHtml(c, canDelete) {
  return `<div class="gb-item"><div class="gb-meta"><b>${esc(c.authorName)}</b><span>${timeAgo(c.createdAt)}</span>${canDelete && c.id ? `<button class="gb-del" data-del="${esc(c.id)}" aria-label="삭제">${icon('trash', 14)}</button>` : ''}</div><p>${esc(c.text)}</p></div>`;
}
async function loadMyGuestbook() {
  if (!S.registered) { myGuestbook = { list: [] }; if (tab === 'guest') $('#my-gb').innerHTML = myGuestbookHtml(); return; }
  try {
    const d = await api.village(S.playerId);
    myGuestbook = { list: d.comments || [] };
    S.unreadComments = 0; S.lastSeenCommentAt = Date.now(); G.save(S); updateBadge();
  } catch (e) {
    myGuestbook = { list: myGuestbook?.list || [], error: e.message };
  }
  if (tab === 'guest' && $('#my-gb')) $('#my-gb').innerHTML = myGuestbookHtml();
}
function updateBadge() {
  const b = $('#guest-badge');
  b.classList.toggle('hidden', !S.unreadComments);
  b.textContent = S.unreadComments > 9 ? '9+' : S.unreadComments || '';
}

// ---------- 서버 동기화 ----------
function markDirty() { dirty = true; scheduleSync(); }
function scheduleSync() {
  if (syncTimer) return;
  const wait = Math.max(3000, 30000 - (Date.now() - S.lastSyncAt));
  syncTimer = setTimeout(() => { syncTimer = null; doSync(); }, wait);
}
function syncBody() {
  return {
    playerId: S.playerId, secret: S.secret,
    nickname: S.nickname, villageName: S.villageName, intro: S.intro, title: S.title,
    tree: S.tree, facTotal: G.facTotal(S), blizzards: S.stats.blizzards,
    lastSeenCommentAt: S.lastSeenCommentAt,
    snapshot: {
      ...G.snapshot(S),
      res: Object.fromEntries(Object.entries(S.res).map(([k, v]) => [k, Math.floor(v)])),
      workers: S.workers, stats: S.stats, titlePoints: S.titlePoints,
      achievementsAt: S.achievements, relicsAt: S.relics,
      unlockedCosmetics: S.unlockedCosmetics, checkin: S.checkin,
      nextBlizzardIn: Math.max(0, S.nextBlizzardAt - Date.now()),
    },
  };
}
async function doSync(manual = false, keepalive = false) {
  if (syncing) return false;
  if (manual && Date.now() - S.lastSyncAt < 10000) { toast('방금 저장했어요. 잠시 후 다시 시도해 주세요.'); return false; }
  syncing = true;
  try {
    const d = await api.sync(syncBody(), keepalive);
    dirty = false;
    S.registered = true;
    S.lastSyncAt = Date.now();
    if (typeof d.hearts === 'number') S.stats.heartsReceived = d.hearts;
    if (d.giftWood > 0) { S.res.wood += d.giftWood; toast(`이웃들이 보낸 온기로 장작 +${d.giftWood}!`, 'good'); }
    if (d.newComments > 0) { S.unreadComments = d.newComments; updateBadge(); }
    checkAch(); G.save(S);
    if (manual) toast('서버에 저장했어요.', 'good');
    return true;
  } catch (e) {
    if (manual) toast(e.message, 'bad');
    return false;
  } finally { syncing = false; }
}
async function ensureRegistered() {
  if (S.registered) return true;
  return doSync(false);
}

// ---------- 마을 방문 ----------
function npcById(id) { return NPC_VILLAGES.find((n) => n.id === id); }
function npcLocalComments(id) {
  const base = (NPC_COMMENTS[id] || []).map((c, i) => ({ id: '', authorName: c.name, text: c.text, createdAt: Date.now() - c.ago * 1000 - i }));
  return [...(S.localGuestbook[id] || []), ...base];
}
async function openVisit(id) {
  if (id === S.playerId) { switchTab('village'); toast('내 마을이에요!'); return; }
  sfx.click();
  visitData = { id, loading: true };
  $('#visit').classList.remove('hidden');
  renderVisit();
  const npc = npcById(id);
  try {
    const d = await api.village(id);
    if (npc) visitData = { id, npc: true, v: npc, comments: [...(d.comments || []), ...npcLocalComments(id).filter((c) => !c.id && !c.local)], online: true };
    else visitData = { id, v: d.village, comments: d.comments || [], online: true };
  } catch (e) {
    if (npc) visitData = { id, npc: true, v: npc, comments: npcLocalComments(id), online: false };
    else visitData = { id, error: e.status === 404 ? '마을을 찾을 수 없어요.' : e.message };
  }
  if (visitData.v) visitRenderer = new VillageRenderer($('#visit-canvas'));
  renderVisit();
}
function closeVisit() { $('#visit').classList.add('hidden'); visitData = null; sfx.click(); }
function renderVisit() {
  const p = $('#visit-panel');
  if (!visitData || visitData.loading) { $('#visit-title').textContent = '마을로 가는 중…'; p.innerHTML = '<div class="muted center pad">눈길을 따라 이동하는 중…</div>'; return; }
  if (visitData.error) { $('#visit-title').textContent = '방문 실패'; p.innerHTML = `<div class="note">${esc(visitData.error)}</div><button class="btn wide" data-act="visit-close">내 마을로 돌아가기</button>`; return; }
  const v = visitData.v;
  const hearted = (S.heartLog[todayKey()] || []).includes(visitData.id);
  $('#visit-title').textContent = v.villageName;
  p.innerHTML = `
    <div class="card visit-info">
      <div class="card-h"><b>${esc(v.nickname)}</b> ${titleBadge(v.title)} ${visitData.npc ? '<span class="npc">NPC</span>' : ''}</div>
      <p class="intro">“${esc(v.intro || '')}”</p>
      <div class="stats-grid">
        <div class="stat">${icon('tree', 18)}<div><small>세계수</small><b>Lv.${v.tree} ${TREE_NAMES[v.tree] || ''}</b></div></div>
        <div class="stat">${icon('temp', 18)}<div><small>온도</small><b class="${tempCls(v.temp)}">${v.temp}°C</b></div></div>
        <div class="stat">${icon('smile', 18)}<div><small>만족도</small><b>${v.sat}</b></div></div>
        <div class="stat">${icon('people', 18)}<div><small>주민</small><b>${v.residents}명</b></div></div>
        <div class="stat">${icon('power', 18)}<div><small>전투력</small><b>${fmt(v.power)}</b></div></div>
        <div class="stat">${icon('heart', 18)}<div><small>받은 하트</small><b id="v-hearts">${v.hearts}</b></div></div>
      </div>
      <button class="btn heart wide" data-act="send-heart" ${hearted ? 'disabled' : ''}>${icon('heart', 18)} ${hearted ? '오늘은 이미 온기를 보냈어요' : '온기 보내기 (하트 + 장작 선물)'}</button>
      ${!visitData.online ? '<p class="note small">오프라인 모드: NPC 마을 기록은 이 기기에만 저장돼요.</p>' : ''}
    </div>
    <div class="page-h"><h2>방명록</h2><span class="pill">최신 ${Math.min(30, visitData.comments.length)}개</span></div>
    <div class="card form">
      <textarea id="gb-input" maxlength="80" rows="2" placeholder="따뜻한 한마디를 남겨 주세요 (최대 80자)"></textarea>
      <div class="row-sp"><span class="small muted" id="gb-count">0/80</span><button class="btn primary sm" data-act="post-comment">${icon('book', 14)} 남기기</button></div>
    </div>
    <div class="gb-list">${visitData.comments.slice(0, 30).map((c) => commentHtml(c, false)).join('') || '<div class="muted center pad">첫 방명록을 남겨 보세요!</div>'}</div>
    <button class="btn wide" data-act="visit-close">${icon('home', 16)} 내 마을로 돌아가기</button>`;
}
async function sendHeart() {
  const id = visitData.id, day = todayKey();
  if ((S.heartLog[day] || []).includes(id)) return;
  const done = (reward) => {
    S.heartLog = { [day]: [...(S.heartLog[day] || []), id] };
    S.res.essence += reward; S.stats.heartsSent++;
    G.ensureDaily(S); S.daily.social++;
    visitData.v.hearts++;
    sfx.heart(); toast(`온기를 보냈어요! 태양 정수 +${reward}`, 'good');
    checkAch(); G.save(S); renderVisit();
  };
  try {
    if (!(await ensureRegistered())) throw Object.assign(new Error('서버에 연결할 수 없어요(오프라인).'), { offline: true });
    const d = await api.heart({ fromId: S.playerId, secret: S.secret, toId: id });
    done(d.reward || 3);
  } catch (e) {
    if (e.status === 409) { S.heartLog = { [day]: [...(S.heartLog[day] || []), id] }; G.save(S); renderVisit(); toast(e.message); return; }
    if (e.offline && visitData.npc) { done(3); return; }
    sfx.error(); toast(e.message, 'bad');
  }
}
async function postComment() {
  const input = $('#gb-input');
  const text = input.value.replace(/\s+/g, ' ').trim();
  if (!text) return toast('내용을 입력해 주세요.');
  if (text.length > 80) return toast('80자까지 쓸 수 있어요.');
  if (hasBadWord(text)) { sfx.error(); return toast('고운 말을 써 주세요. 비속어는 등록할 수 없어요.', 'bad'); }
  const day = todayKey();
  if (S.commentLog.day !== day) S.commentLog = { day, count: 0, lastAt: S.commentLog.lastAt };
  const wait = 15000 - (Date.now() - S.commentLog.lastAt);
  if (wait > 0) return toast(`${Math.ceil(wait / 1000)}초 뒤에 다시 남길 수 있어요.`);
  if (S.commentLog.count >= 20) return toast('오늘은 방명록을 20개까지 남길 수 있어요.');
  const done = (c) => {
    S.commentLog.count++; S.commentLog.lastAt = Date.now(); S.stats.comments++;
    G.ensureDaily(S); S.daily.social++;
    visitData.comments.unshift(c); input.value = '';
    sfx.comment(); toast('방명록을 남겼어요!', 'good');
    checkAch(); G.save(S); renderVisit();
  };
  try {
    if (!(await ensureRegistered())) throw Object.assign(new Error('서버에 연결할 수 없어요(오프라인).'), { offline: true });
    const d = await api.comment({ fromId: S.playerId, secret: S.secret, toId: visitData.id, text });
    done(d.comment);
  } catch (e) {
    if (e.offline && visitData.npc) {
      const c = { id: '', local: true, authorName: S.nickname, text, createdAt: Date.now() };
      S.localGuestbook[visitData.id] = [c, ...(S.localGuestbook[visitData.id] || [])].slice(0, 30);
      done(c); return;
    }
    sfx.error(); toast(e.message, 'bad');
  }
}

// ---------- 게임 액션 ----------
function checkAch() {
  const got = G.checkAchievements(S);
  for (const a of got) {
    sfx.success();
    toast(`업적 달성! 「${a.name}」 — 칭호 「${a.title}」 획득`, 'good');
    if (!S.title) { S.title = a.title; renderTop(); }
    markDirty();
  }
  if (got.length && tab === 'people') renderPeople();
}
function feed() {
  if (!G.feedTree(S)) { sfx.error(); return toast('재료가 부족해요.'); }
  sfx.levelUp();
  const r = renderer;
  r.addFloater(`세계수 Lv.${S.tree}!`, r.w / 2, r.h * 0.4, '#ffd45c');
  r.sayRandom('세계수가 커졌어!');
  modal(`세계수 Lv.${S.tree} · ${TREE_NAMES[S.tree]}`, `<p>세계수가 한층 더 자랐어요! 가지가 뻗고 빛이 더 밝아졌습니다.</p><ul class="factors"><li class="ok">마을 온기 +3°C</li><li class="ok">시설 최대 레벨 Lv.${facMaxLevel(S.tree)}</li>${S.tree === 2 ? '<li class="ok">귀여운 눈여우가 마을에 찾아왔어요!</li>' : ''}${S.tree === 5 ? '<li class="ok">아기 북극곰이 마을에 놀러 왔어요!</li>' : ''}${S.tree === 7 ? '<li class="ok">세계수에 꽃이 피기 시작했어요</li>' : ''}</ul>`);
  checkAch(); G.save(S); markDirty(); renderVillagePanel();
}
function upgrade(id) {
  const r = G.upgradeFac(S, id);
  if (r === 'max') return toast('세계수 레벨을 올리면 더 업그레이드할 수 있어요.');
  if (r === 'cost') { sfx.error(); return toast('재료가 부족해요.'); }
  sfx.upgrade();
  toast(`${FACILITIES[id].name} Lv.${S.fac[id]}${S.fac[id] === 1 ? ' 건설 완료!' : '로 업그레이드!'}`, 'good');
  if (WORKER_FACS.includes(id) && G.idle(S) > 0 && S.workers[id] < workerCap(S.fac[id])) S.workers[id]++;
  checkAch(); G.save(S); markDirty();
  if (tab === 'build') renderBuild();
}
function setWorker(id, d) {
  const n = S.workers[id] + d;
  if (n < 0 || n > workerCap(S.fac[id])) return;
  if (d > 0 && G.idle(S) <= 0) return toast('대기 중인 주민이 없어요. 숙소를 늘려 주세요.');
  S.workers[id] = n; sfx.click(); G.save(S); updateLive();
  dirty = true;
}
function setFurnace(p) {
  S.furnacePower = p; sfx.fire(); G.save(S);
  $$('[data-fp]').forEach((b) => b.classList.toggle('on', +b.dataset.fp === p));
  dirty = true;
}
function boost() {
  if (S.res.wood < G.BOOST_COST) return toast('장작이 부족해요.');
  S.res.wood -= G.BOOST_COST;
  rt.boostUntil = Math.max(rt.boostUntil, Date.now()) + G.BOOST_SEC * 1000;
  if (rt.boostUntil - Date.now() > 30000) rt.boostUntil = Date.now() + 30000;
  sfx.fire();
  if (renderer) { renderer.addFloater(`+${G.BOOST_HEAT}°C`, renderer.w * 0.5, renderer.h * 0.85, '#ffb07a'); renderer.sayRandom('아~ 따뜻하다!'); }
  updateLive();
}
function doCheckinAction() {
  const item = G.doCheckin(S);
  if (!item) return toast('오늘은 이미 출석 보상을 받았어요.');
  sfx.success();
  toast(`${item.day}일차 출석 선물 수령! (${item.label})`, 'good');
  checkAch(); G.save(S); renderTab();
}
function startExpAction(id) {
  const r = G.startExpedition(S, id);
  if (r === 'busy') return toast('이미 탐험대가 출발해 있어요.');
  if (r === 'tree') return toast('세계수 레벨이 더 필요해요.');
  if (r === 'cost') { sfx.error(); return toast('탐험 보급품이 부족해요.', 'bad'); }
  sfx.upgrade();
  toast('설원 탐험대가 출발했어요!', 'good');
  if (renderer) renderer.sayRandom('잘 다녀와!');
  G.save(S); renderTab();
}
function claimExpAction() {
  const res = G.claimExpedition(S);
  if (!res) return;
  sfx.levelUp();
  const relicHtml = res.newRelic ? `<div class="note"><b>새 고대 유물 발견!</b> ${RELICS[res.newRelic].name} — ${RELICS[res.newRelic].desc}</div>` : '';
  modal(`${res.ex.name} 탐험 귀환!`, `<p>탐험대가 무사히 보물을 들고 돌아왔어요.</p><div class="cost-row">${gainHtml(res.gained)} ${icon('medal', 14)}+5P</div>${relicHtml}`);
  checkAch(); G.save(S); markDirty(); renderTab();
}
function claimDailyAction(qid) {
  const q = G.claimDailyQuest(S, qid);
  if (!q) return;
  sfx.success();
  toast(`일일 퀘스트 「${q.name}」 보상 수령!`, 'good');
  checkAch(); G.save(S); renderTab();
}

// ---------- 눈보라 ----------
function startBlizzard() {
  rt.blizzard = true; rt.blizzardEnd = Date.now() + G.BLIZZARD_DURATION * 1000; rt.blizzardTree = S.tree; rt.safeSec = 0; rt.totalSec = 0;
  startWind(); sfx.warn();
  toast('눈보라가 몰아칩니다! 화로 출력을 올리고 장작을 투입하세요!', 'bad');
  $('#bz-banner').classList.remove('hidden');
  if (tab === 'village' || tab === 'people') renderTab();
}
function endBlizzard() {
  rt.blizzard = false; rt.warned = false; stopWind();
  $('#bz-banner').classList.add('hidden');
  const ratio = rt.totalSec ? rt.safeSec / rt.totalSec : 0;
  S.nextBlizzardAt = Date.now() + (9 + Math.random() * 4) * 60000;
  if (ratio >= 0.6) {
    const ess = 10 + S.tree * 5, wood = 20 * S.tree, pts = 10;
    S.res.essence += ess; S.res.wood += wood; S.titlePoints += pts; S.stats.blizzards++;
    sfx.success();
    modal('눈보라 생존 성공!', `<p>세계수와 화로 덕분에 마을이 무사히 눈보라를 버텼어요.</p><div class="cost-row">${icon('essence', 16)} 태양 정수 +${ess} &nbsp; ${icon('wood', 16)} 장작 +${wood} &nbsp; ${icon('medal', 16)} 칭호 포인트 +${pts}</div><p class="muted small">안전 유지율 ${Math.round(ratio * 100)}%</p>`);
  } else {
    S.sat = Math.max(0, S.sat - 20); S.res.food *= 0.8; S.stats.blizzardFails++;
    sfx.error();
    modal('눈보라에 마을이 얼어붙었어요', `<p>안전 유지율 ${Math.round(ratio * 100)}% — 만족도 -20, 식량 20% 손실.</p><p class="muted">다음엔 장작을 넉넉히 모아 두고, 눈보라가 오면 화로를 「강」으로 올린 뒤 장작을 투입해 보세요. 세계수를 키우면 기본 온기도 올라가요.</p>`);
  }
  dirty = true;
  checkAch(); G.save(S); renderTab();
}

// ---------- 메인 루프 ----------
let lastFrame = performance.now(), saveAcc = 0, liveAcc = 0;
function loop(now) {
  const dt = Math.min(0.25, (now - lastFrame) / 1000);
  lastFrame = now;
  const tnow = Date.now();
  if (S) {
    G.tick(S, dt, rt, tnow);
    S.lastTick = tnow;
    if (!rt.blizzard) {
      if (!rt.warned && tnow >= S.nextBlizzardAt - G.BLIZZARD_WARN * 1000) { rt.warned = true; sfx.warn(); toast('곧 눈보라가 몰려와요! 장작을 준비하세요.', 'bad'); }
      if (tnow >= S.nextBlizzardAt) startBlizzard();
      // 방문객 랜덤 이벤트 등장
      if (!rt.visitor && tnow >= (S.nextVisitorAt || 0)) {
        rt.visitor = VISITOR_EVENTS[Math.floor(Math.random() * VISITOR_EVENTS.length)];
        sfx.comment();
        toast(`${rt.visitor.who}이(가) 마을에 찾아왔어요!`, 'good');
        if (tab === 'village') renderVillagePanel();
      }
    } else {
      rt.totalSec += dt;
      if (S.temp >= G.BLIZZARD_SAFE_TEMP) rt.safeSec += dt;
      $('#bz-banner').innerHTML = `${icon('snow', 16)} 눈보라! ${Math.max(0, Math.ceil((rt.blizzardEnd - tnow) / 1000))}초 · 온도 ${S.temp.toFixed(1)}°C ${S.temp >= G.BLIZZARD_SAFE_TEMP ? '(안전)' : '(위험!)'}`;
      if (tnow >= rt.blizzardEnd) endBlizzard();
    }
    while (rt.events.length) {
      const e = rt.events.shift();
      if (e.type === 'resident') { toast('새 주민이 마을에 찾아왔어요!', 'good'); if (renderer) renderer.sayRandom('새 이웃이다!'); }
      if (e.type === 'leave') toast('추위와 배고픔에 주민 한 명이 떠났어요…', 'bad');
      checkAch();
    }
    const vis = { tree: S.tree, fac: S.fac, temp: S.temp, residents: S.residents, style: S.style, furnacePower: rt.woodOk ? S.furnacePower : 0, blizzard: rt.blizzard };
    if (tab === 'village' && !visitData) renderer.draw(vis, now / 1000, dt);
    if (visitData && visitData.v && visitRenderer) {
      const v = visitData.v;
      visitRenderer.draw({ tree: v.tree, fac: v.fac, temp: v.temp, residents: v.residents || 6, style: v.style || { sky: 'aurora', light: 'gold', decor: [] }, furnacePower: v.furnacePower ?? 2, blizzard: false }, now / 1000, dt);
    }
    liveAcc += dt; saveAcc += dt;
    if (liveAcc > 0.33) { liveAcc = 0; updateLive(); }
    if (saveAcc > 5) { saveAcc = 0; G.save(S); }
  }
  requestAnimationFrame(loop);
}

// ---------- 이벤트 바인딩 ----------
function bind() {
  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button[data-tab]'); if (b) { sfx.click(); switchTab(b.dataset.tab); } });
  $$('#tabs .ti').forEach((s) => (s.innerHTML = icon(s.dataset.icon, 22)));
  $('#visit-back').innerHTML = icon('back', 22);
  $('#visit-back').onclick = closeVisit;
  $('#btn-mute').onclick = () => { S.muted = !S.muted; setMuted(S.muted); renderTop(); G.save(S); if (!S.muted) sfx.click(); if (tab === 'guest') renderGuest(); };
  $('#btn-save').onclick = () => doSync(true);
  document.addEventListener('pointerdown', unlock, { once: false, passive: true });

  const cv = $('#scene');
  cv.addEventListener('pointerdown', (e) => {
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const hit = renderer.hitTest(x, y);
    if (!hit) return;
    let gain = null;
    if (hit.id === 'tree') gain = G.tapTree(S);
    else if (FACILITIES[hit.id] && Object.keys(FACILITIES[hit.id].tap).length && S.fac[hit.id] > 0) gain = G.tapFacility(S, hit.id);
    else if (hit.id === 'furnace') { setFurnace((S.furnacePower + 1) % 4); toast(`화로 출력: ${['끔', '약', '중', '강'][S.furnacePower]}`); return; }
    else if (hit.id === 'housing') { toast(`숙소 Lv.${S.fac.housing} · 주민 ${S.residents}/${housingCap(S.fac.housing)}명`); return; }
    else { toast(`${FACILITIES[hit.id].name}은(는) 건설/시설 탭에서 지을 수 있어요.`); return; }
    sfx.tap();
    let oy = 0;
    for (const [k, v] of Object.entries(gain)) { renderer.addFloater(`+${v < 10 ? v.toFixed(1).replace('.0', '') : Math.round(v)} ${RES[k].name}`, x, y - oy, RES[k].color); oy += 16; }
    if (S.stats.taps % 50 === 0) checkAch();
  });

  document.body.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t || t.disabled) return;
    if (t.dataset.up) return upgrade(t.dataset.up);
    if (t.dataset.w) return setWorker(t.dataset.w, +t.dataset.d);
    if (t.dataset.fp !== undefined) return setFurnace(+t.dataset.fp);
    if (t.dataset.sort) { sfx.click(); rankSort = t.dataset.sort; renderRank(); return loadRankings(); }
    if (t.dataset.visit) return openVisit(t.dataset.visit);
    if (t.dataset.del) return deleteComment(t.dataset.del);
    if (t.dataset.exp) return startExpAction(t.dataset.exp);
    if (t.dataset.dq) return claimDailyAction(t.dataset.dq);
    const act = t.dataset.act;
    if (!act) return;
    ({
      feed, boost,
      checkin: doCheckinAction,
      'exp-claim': claimExpAction,
      'open-cosmetics': () => { sfx.click(); openCosmetics(); },
      'open-visitor': () => { sfx.click(); openVisitorModal(); },
      'go-exp': () => { sfx.click(); switchTab('people'); setTimeout(() => $('#sec-exp')?.scrollIntoView({ behavior: 'smooth' }), 60); },
      'rank-refresh': () => { sfx.click(); loadRankings(true); },
      'gb-refresh': () => { sfx.click(); loadMyGuestbook(); },
      'save-settings': saveSettings,
      'copy-code': copyCode,
      'manual-save': () => doSync(true),
      restore: restoreFromCode,
      'toggle-mute': () => $('#btn-mute').click(),
      reset: resetGame,
      'send-heart': sendHeart,
      'post-comment': postComment,
      'visit-close': closeVisit,
    }[act] || (() => {}))();
  });
  document.body.addEventListener('input', (e) => { if (e.target.id === 'gb-input') $('#gb-count').textContent = `${e.target.value.length}/80`; });

  document.addEventListener('visibilitychange', () => {
    if (!S) return;
    if (document.visibilityState === 'hidden') {
      G.save(S);
      if (dirty && Date.now() - S.lastSyncAt > 30000) doSync(false, true);
    } else {
      const { sec, gained } = G.applyOffline(S, rt);
      if (sec > 120) offlineModal(sec, gained);
    }
  });
  window.addEventListener('pagehide', () => S && G.save(S));
}

async function deleteComment(id) {
  const i = await modal('방명록 삭제', '<p>이 방명록을 삭제할까요?</p>', [{ label: '취소' }, { label: '삭제', cls: 'danger' }]);
  if (i !== 1) return;
  try {
    await api.deleteComment({ ownerId: S.playerId, secret: S.secret, commentId: id });
    myGuestbook.list = myGuestbook.list.filter((c) => String(c.id) !== String(id));
    $('#my-gb').innerHTML = myGuestbookHtml(); toast('삭제했어요.');
  } catch (e) { toast(e.message, 'bad'); }
}
function validName(v, label) {
  if (v.length < 2 || v.length > 12) return `${label}은(는) 2~12자로 정해 주세요.`;
  if (hasBadWord(v)) return `${label}에 쓸 수 없는 단어가 있어요.`;
  return '';
}
function saveSettings() {
  const nick = $('#set-nick').value.trim(), vn = $('#set-vname').value.trim(), intro = $('#set-intro').value.replace(/\s+/g, ' ').trim().slice(0, 40), title = $('#set-title').value;
  const err = validName(nick, '닉네임') || validName(vn, '마을 이름') || (hasBadWord(intro) ? '소개글에 쓸 수 없는 단어가 있어요.' : '');
  if (err) { sfx.error(); return toast(err, 'bad'); }
  if (title && !ACHIEVEMENTS.some((a) => S.achievements[a.id] && a.title === title)) return;
  Object.assign(S, { nickname: nick, villageName: vn, intro, title });
  G.save(S); renderTop(); markDirty(); sfx.upgrade(); toast('설정을 저장했어요. 30초 안에 서버에도 반영돼요.', 'good');
}
async function copyCode() {
  try { await navigator.clipboard.writeText(syncCode()); toast('동기화 코드를 복사했어요.', 'good'); }
  catch {
    const r = document.createRange(); r.selectNodeContents($('#sync-code'));
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    toast('코드를 길게 눌러 복사해 주세요.');
  }
}
function parseCode(code) {
  const m = String(code).trim().toUpperCase().match(/^STV-([0-9A-F]{32})-([A-Z0-9]{12})$/);
  if (!m) return null;
  const h = m[1].toLowerCase();
  return { playerId: `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`, secret: m[2] };
}
async function restoreState(code) {
  const p = parseCode(code);
  if (!p) throw new Error('코드 형식이 올바르지 않아요. (STV-로 시작)');
  const d = await api.restore(p.playerId, p.secret);
  const snap = d.snapshot || {};
  const ns = G.newState(d.nickname, d.villageName);
  Object.assign(ns, {
    playerId: p.playerId, secret: p.secret, intro: d.intro || ns.intro, title: d.title || '',
    tree: snap.tree || 1, fac: { ...ns.fac, ...(snap.fac || {}) }, workers: { ...ns.workers, ...(snap.workers || {}) },
    res: { ...ns.res, ...(snap.res || {}) }, residents: snap.residents || ns.residents, furnacePower: snap.furnacePower ?? 2,
    sat: snap.sat ?? 60, stats: { ...ns.stats, ...(snap.stats || {}), heartsReceived: d.hearts || 0 }, titlePoints: snap.titlePoints || 0,
    achievements: snap.achievementsAt || {}, relics: snap.relicsAt || {},
    style: snap.style || ns.style, unlockedCosmetics: snap.unlockedCosmetics || ns.unlockedCosmetics,
    checkin: snap.checkin || ns.checkin,
    registered: true, lastSyncAt: Date.now(),
  });
  G.fixWorkers(ns);
  return G.migrate(ns);
}
async function restoreFromCode() {
  const code = $('#restore-code').value;
  const i = await modal('마을 불러오기', '<p>현재 기기의 진행 상황을 코드의 마을로 <b>덮어씁니다</b>. 계속할까요?</p><p class="muted small">지금 마을을 보존하려면 먼저 내 동기화 코드를 복사해 두세요.</p>', [{ label: '취소' }, { label: '불러오기', cls: 'danger' }]);
  if (i !== 1) return;
  try {
    S = await restoreState(code);
    G.save(S); toast('마을을 불러왔어요!', 'good'); location.reload();
  } catch (e) { sfx.error(); toast(e.message, 'bad'); }
}
async function resetGame() {
  const i = await modal('처음부터 다시 하기', '<p>이 기기의 모든 진행 상황이 삭제돼요. 동기화 코드를 저장해 두지 않았다면 복구할 수 없어요.</p>', [{ label: '취소' }, { label: '삭제하고 새로 시작', cls: 'danger' }]);
  if (i !== 1) return;
  localStorage.removeItem(SAVE_KEY); api.clearRankCache(); location.reload();
}
function offlineModal(sec, gained) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  const list = Object.entries(gained).filter(([, v]) => v >= 1).map(([k, v]) => `<span class="cost">${icon(k, 16)}+${fmt(v)}</span>`).join('');
  modal('다녀오셨어요!', `<p>자리를 비운 ${h ? h + '시간 ' : ''}${m}분 동안 주민들이 열심히 일했어요.${sec >= 8 * 3600 ? ' (최대 8시간)' : ''}</p><div class="cost-row">${list || '<span class="muted">모인 자원이 없어요</span>'}</div>`);
}

// ---------- 첫 진입 ----------
function showOnboard() {
  const o = $('#onboard');
  o.classList.remove('hidden');
  o.innerHTML = `<div class="onboard-card">
    <div class="logo">${icon('tree', 64)}</div>
    <h1>설원의 세계수</h1>
    <p class="muted">혹한의 설원, 마을을 데워 주는 단 하나의 세계수.<br/>나무를 키우고 눈보라를 이겨 내며 이웃에게 온기를 나눠 주세요.</p>
    <label>닉네임 (2~12자)<input id="ob-nick" maxlength="12" placeholder="예: 눈송이" autocomplete="off" /></label>
    <label>마을 이름 (2~12자)<input id="ob-vname" maxlength="12" placeholder="예: 별빛 마을" autocomplete="off" /></label>
    <button class="btn primary wide big" id="ob-start">마을 세우기</button>
    <details><summary>다른 기기에서 하던 마을 이어하기</summary>
      <input id="ob-code" placeholder="STV-..." autocomplete="off" />
      <button class="btn wide" id="ob-restore">동기화 코드로 불러오기</button>
    </details>
    <p class="muted small">회원가입 없이 바로 시작! 진행 상황은 이 기기에 자동 저장돼요.</p>
  </div>`;
  $('#ob-start').onclick = () => {
    unlock();
    const nick = $('#ob-nick').value.trim(), vn = $('#ob-vname').value.trim();
    const err = validName(nick, '닉네임') || validName(vn, '마을 이름');
    if (err) { sfx.error(); return toast(err, 'bad'); }
    S = G.newState(nick, vn);
    G.save(S); o.classList.add('hidden'); sfx.levelUp();
    start(false);
    modal('마을에 오신 것을 환영해요!', `<ul class="factors"><li>세계수와 건물을 <b>톡</b> 누르면 자원을 직접 채집해요.</li><li>시설은 자동으로 생산해요. 자리를 비워도 최대 8시간치가 쌓여요.</li><li><b>설원 탐험대</b>로 고대 유물을 찾고, <b>마을 꾸미기</b>로 나만의 설원을 만들어 보세요.</li><li>약 3분 뒤 첫 <b>눈보라</b>가 와요. 장작을 모아 두세요!</li></ul>`, [{ label: '시작하기' }]);
  };
  $('#ob-restore').onclick = async () => {
    try { S = await restoreState($('#ob-code').value); G.save(S); o.classList.add('hidden'); start(false); toast('마을을 불러왔어요!', 'good'); }
    catch (e) { sfx.error(); toast(e.message, 'bad'); }
  };
}

let started = false;
function start(showOffline = true) {
  setMuted(S.muted);
  renderer = renderer || new VillageRenderer($('#scene'));
  const { sec, gained } = G.applyOffline(S, rt);
  renderTop(); renderResbar(); renderTab(); updateBadge();
  if (showOffline && sec > 120) offlineModal(sec, gained);
  checkAch();
  if (!started) { started = true; requestAnimationFrame(loop); }
  if (S.registered && Date.now() - S.lastSyncAt > 5 * 60000) doSync(false);
}

function init() {
  bind();
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !location.hostname.endsWith('.local')) navigator.serviceWorker.register('./sw.js').catch(() => {});
  const s = G.load();
  if (s) { S = s; start(true); } else showOnboard();
}
init();
