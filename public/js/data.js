// 설원의 세계수 v2.0 — 풀스크린 2.5D 액션 생존·경영 데이터
export const SAVE_KEY = 'stv_save_v2';
export const RANK_CACHE_KEY = 'stv_rank_cache_v1';
export const OFFLINE_CAP_SEC = 8 * 3600;

export const RES = {
  wood: { name: '통나무', color: '#e5a35c' },
  meat: { name: '고기', color: '#ff7a6b' },
  crop: { name: '작물', color: '#8ee072' },
  fish: { name: '생선', color: '#6cc8ff' },
  shell: { name: '조개', color: '#f5b5d8' },
  gold: { name: '골드', color: '#ffd84d' },
  ore: { name: '광석', color: '#b7b2e6' },
  essence: { name: '태양 정수', color: '#ffe066' },
};

export const TREE_NAMES = [
  '', '새싹', '어린 묘목', '작은 나무', '푸른 나무', '빛나는 나무',
  '든든한 고목', '꽃피는 나무', '황금 가지', '정령의 나무', '신목',
  '은빛 신목', '별빛 신목', '새벽 신목', '태양 신목', '오로라 신목',
  '빙하의 수호수', '대지의 심장', '천공의 나무', '영원의 신목', '설원의 지배자',
];

// 세계수 성장 비용 (세계수 제단 패드에서 직접 바치기 — 농사·낚시·해루질 단계별 포함)
export function treeCost(lv) {
  const k = lv - 1;
  return {
    wood: Math.round(12 * Math.pow(1.65, k)),
    meat: Math.round(6 * Math.pow(1.6, k)),
    crop: lv >= 2 ? Math.round(4 * Math.pow(1.45, k - 1)) : 0,
    fish: lv >= 3 ? Math.round(3 * Math.pow(1.4, k - 2)) : 0,
    shell: lv >= 4 ? Math.round(2 * Math.pow(1.38, k - 3)) : 0,
    gold: Math.round(30 * Math.pow(1.75, k)),
    essence: lv >= 2 ? Math.round(3 * Math.pow(1.7, k - 1)) : 0,
  };
}

// 맵 위 건설/업그레이드 존 (직접 걸어가서 밟으면 자원이 날아가며 지어짐!)
export const ZONES = [
  { id: 'furnace', name: '거대 화로', desc: '마을 온도를 높이고 눈보라를 막습니다.', x: 0, y: 215, color: '#ff823a', baseCost: { wood: 10, gold: 20 } },
  { id: 'market', name: '설원 교역소', desc: '물품을 골드와 사고팔거나 서로 다른 물품끼리 교환해요.', x: 200, y: 70, color: '#ffd447', baseCost: { wood: 12, meat: 5 } },
  { id: 'lumber', name: '목재소', desc: '나무(목재)를 갖다주고 자동 벌목하는 목재소입니다.', x: -210, y: 65, color: '#d99552', baseCost: { wood: 14, gold: 30 } },
  { id: 'kitchen', name: '식량창고', desc: '식량(고기·작물·생선·조개)을 갖다주는 식량창고입니다.', x: -160, y: -130, color: '#ff7a6b', baseCost: { wood: 14, meat: 8, gold: 35 } },
  { id: 'housing', name: '따뜻한 숙소', desc: '마을 주민과 AI 일꾼이 늘어납니다.', x: 170, y: -125, color: '#7cc8ff', baseCost: { wood: 16, meat: 6, gold: 40 } },
  { id: 'mine', name: '폐광', desc: '골드와 광석을 갖다주고 태양 정수로 정제하는 폐광입니다.', x: 0, y: -200, color: '#b4a5ff', baseCost: { wood: 20, gold: 60 } },
];

export const CAMP_INFO = {
  worldtree: {
    id: 'worldtree', name: '세계수', x: 0, y: 0,
    role: '마을 중심에서 추위를 막고 레벨을 올리는 신목',
    give: '목재·고기·골드·태양 정수 (목표치만큼)',
    get: '성장 게이지 상승 · Lv.UP 시 기온·최대 시설 레벨·보상 증가',
    intro: '촌장: 여기가 세계수예요. 목재·고기·골드를 바치면 세계수가 자라 마을이 따뜻해져요.',
  },
  furnace: {
    id: 'furnace', name: '거대 화로', x: 0, y: 215,
    role: '장작을 태워 화로 온도를 높이고 눈보라를 막는 곳',
    give: '건설/강화 자원 또는 하단 [장작 투입] 시 목재 1개',
    get: '건설 시 최저 온도 +3°C · 장작 투입 시 화로 +12°C & 눈보라 방어',
    intro: '촌장: 여기가 거대 화로예요. 눈보라가 오기 전에 장작을 넣어 화로 온도를 18°C 이상 유지하세요.',
  },
  market: {
    id: 'market', name: '설원 교역소', x: 200, y: 70,
    role: '모든 물품을 골드와 사고팔거나 서로 다른 물품끼리 교환하는 곳',
    give: '목재·고기·작물·생선·조개·광석·태양 정수 또는 골드',
    get: '교환한 물품/골드 즉시 획득 · 강화 시 판매 단가 +2G',
    intro: '촌장: 여기가 설원 교역소예요. [교환소 열기]로 물품과 골드를 자유롭게 교환하세요!',
  },
  lumber: {
    id: 'lumber', name: '목재소', x: -210, y: 65,
    role: '등짐의 나무(목재)를 내려놓고 자동 벌목하는 목재소',
    give: '등짐 목재 입고 / 건설·강화 자원 (목재·골드)',
    get: '나무 보관 완료 · 자동 생산(+0.14/s) · Lv.2마다 일꾼 +1',
    intro: '촌장: 나무(목재)는 서쪽 목재소에 갖다주면 깔끔하게 보관됩니다!',
  },
  kitchen: {
    id: 'kitchen', name: '식량창고', x: -160, y: -130,
    role: '등짐의 식량(고기·작물·생선·조개)을 보관하는 식량창고',
    give: '등짐 식량 입고 / 건설·강화 자원 (목재·고기·골드)',
    get: '식량 보관 완료 · 고기 자동 생산(+0.12/s)',
    intro: '촌장: 고기·작물·생선·조개 같은 식량은 북서쪽 식량창고에 갖다주세요!',
  },
  housing: {
    id: 'housing', name: '따뜻한 숙소', x: 170, y: -125,
    role: '마을 주민과 AI 일꾼 수를 늘려 주는 숙소',
    give: '건설/강화 자원 (목재·고기·골드)',
    get: 'Lv.2마다 자동 채집 AI 일꾼 +1',
    intro: '촌장: 여기가 따뜻한 숙소예요. 레벨을 올리면 마을을 돕는 AI 일꾼이 늘어나요.',
  },
  mine: {
    id: 'mine', name: '폐광', x: 0, y: -200,
    role: '골드와 광석을 갖다주고 태양 정수로 정제하는 폐광',
    give: '등짐 광석 입고 또는 [골드 납품] 시 100G',
    get: '광석 자동 채굴 · 골드 100G 납품 시 태양 정수 +2 & 칭호 +1P',
    intro: '촌장: 골드와 광석은 북쪽 폐광에 갖다주면 태양 정수로 정제할 수 있어요!',
  },
  greenhouse: {
    id: 'greenhouse', name: '온실 농장', x: -430, y: 185,
    role: '서남쪽 밭을 밟아 작물을 심고 수확하는 농장',
    give: '별도 소모 없음 (밭 위로 걸어가기)',
    get: '익은 밭 수확 시 작물 +3 (교역소 판매 시 8G+)',
    intro: '촌장: 여기가 온실 농장이에요. 익은 작물 위로 걸어가면 바로 수확할 수 있어요.',
  },
  fishing: {
    id: 'fishing', name: '얼음 낚시터', x: -115, y: 402,
    role: '남쪽 부두에 서서 생선을 낚는 겨울 낚시터',
    give: '별도 소모 없음 (부두 위 2.2초 대기)',
    get: '생선 +2 (교역소 판매 시 14G+)',
    intro: '촌장: 여기가 얼음 낚시터예요. 나무 부두 위에 잠시 서 있으면 생선을 낚을 수 있어요.',
  },
};

export function zoneCost(id, lv) {
  const z = ZONES.find((x) => x.id === id);
  const m = Math.pow(1.55, lv);
  const out = {};
  for (const [k, v] of Object.entries(z.baseCost)) out[k] = Math.round(v * m);
  return out;
}

export const BAG_BASE_CAP = 12;
export const BAG_STEP = 5;
export const BAG_MAX_LV = 15;
export const BAG_MAX_CAP = BAG_BASE_CAP + BAG_MAX_LV * BAG_STEP;
export function bagCapForLevel(lv = 0) {
  const clamped = Math.max(0, Math.min(BAG_MAX_LV, Math.floor(lv || 0)));
  return BAG_BASE_CAP + clamped * BAG_STEP;
}

// 세계수 단계별 성장 공사 시간(초) — 일꾼 1명당 10% 단축
export const TREE_BUILD_SEC = [0, 5, 12, 22, 35, 50, 70, 90, 120, 150, 180];
export const TREE_UNLOCKS = {
  2: '주민 최대 +3명 · 시설 최대 Lv.5 · 황금 이벤트 보상 증가',
  3: '주민 최대 +3명 · 시설 최대 Lv.7 · 희귀 별똥별 보상 상승',
  4: '주민 최대 +3명 · 시설 최대 Lv.9 · 거대 화로 보온 효율 강화',
  5: '주민 최대 +3명 · 시설 최대 Lv.11 · 눈보라 생존 칭호 해금',
  6: '주민 최대 +3명 · 시설 최대 Lv.13 · 교역소 판매 효율 상승',
  7: '주민 최대 +3명 · 시설 최대 Lv.15 · 신목 전단계 광휘 개방',
  8: '마을 최대 한파 방어력 강화 · 희귀 이벤트 대박 보상',
  9: '세계수 최상위 축복 · 대량 태양 정수 생산 보너스',
  10: '「만년 신목」 완성! 5분마다 침공 페이즈 시작 · Lv.20까지 성장 개방!',
  20: '「설원의 지배자」 완성! 🗺️ [영토 확장하기] 개방 (새 자원 지대 1.5배 확장!)',
};

export function formatDuration(sec) {
  const s = Math.max(0, Math.ceil(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

// 무기 5단계 진화 (돌 → 농기구 → 창 → 화살 → 총)
export const WEAPONS = [
  { id: 'stone', name: '돌', desc: '기본 타격 · 사거리 68 · 공격력 ×1.0', cost: 0, range: 68, mult: 1.0, cd: 0.42 },
  { id: 'tool', name: '농기구', desc: '곡괭이 휘두름 · 사거리 86 · 공격력 ×1.7', cost: 80, range: 86, mult: 1.7, cd: 0.38 },
  { id: 'spear', name: '창', desc: '빠른 찌르기 · 사거리 114 · 공격력 ×2.8', cost: 260, range: 114, mult: 2.8, cd: 0.33 },
  { id: 'bow', name: '화살', desc: '원거리 발사 · 사거리 230 · 공격력 ×4.2', cost: 750, range: 230, mult: 4.2, cd: 0.30, ranged: true },
  { id: 'gun', name: '총', desc: '초장거리 소총 사격 · 사거리 290 · 공격력 ×6.0', cost: 1600, range: 290, mult: 6.0, cd: 0.28, ranged: true, bullet: true },
];

// Lv.10 이상 5분마다 몰려오는 침공 페이즈 (무한 순환 · 웨이브 분할 스폰 · 체력 3배 상향)
export const RAID_INTERVAL_MS = 300000; // 5분
export const RAID_PHASES = [
  { kind: 'boar', name: '멧돼지 무리', waves: [4, 3], speed: 36, baseHp: 480, baseAtk: 12 },
  { kind: 'wolf', name: '늑대 무리', waves: [4, 3, 3], speed: 48, baseHp: 630, baseAtk: 16 },
  { kind: 'raider', name: '옆 마을 사람들', waves: [4, 4, 4], speed: 40, baseHp: 840, baseAtk: 22 },
];

// 플레이어 장비/능력 업그레이드 (골드로 구매)
export const UPGRADES = [
  { id: 'axe', name: '강철 도끼 & 창', desc: '벌목·사냥·채광 데미지 +10%/단계 · 크리티컬 +1.5%/단계', max: 15, baseGold: 35, mult: 1.65 },
  { id: 'bag', name: '등짐 가방', desc: '한 번에 들고 나를 수 있는 최대 수량 +5칸', max: BAG_MAX_LV, baseGold: 30, mult: 1.55 },
  { id: 'speed', name: '설원 설피(부츠)', desc: '캐릭터 이동 속도 +8%/단계', max: 10, baseGold: 40, mult: 1.65 },
  { id: 'workers', name: '일꾼 고용', desc: '자동 채집·납품 일꾼 +1명 · 공사 시간 -10%/명', max: 8, baseGold: 75, mult: 1.8 },
];
export function upgCost(id, lv) {
  const u = UPGRADES.find((x) => x.id === id);
  return Math.round(u.baseGold * Math.pow(u.mult, lv));
}

export const POWER_FORMULA = '세계수 Lv × 100 + 시설 총 레벨 × 20 + 눈보라 생존 × 50 + 받은 하트 × 10';
export function calcPower(treeLv, facTotal, blizzards, hearts) {
  return treeLv * 100 + facTotal * 20 + blizzards * 50 + hearts * 10;
}

// 마을 꾸미기
export const COSMETICS = {
  sky: [
    { id: 'aurora', name: '오로라 설원', cost: 0, desc: '신비로운 초록·푸른 밤 설원' },
    { id: 'dawn', name: '붉은 새벽 설원', cost: 15, desc: '노을빛이 비치는 포근한 새벽 눈밭' },
    { id: 'meteor', name: '은하수 밤설원', cost: 30, desc: '깊은 푸른 밤과 반짝이는 별빛' },
    { id: 'blossom', name: '벚꽃 눈설원', cost: 45, desc: '분홍빛이 감도는 환상적인 설원' },
  ],
  light: [
    { id: 'gold', name: '황금 온기', cost: 0, desc: '따뜻한 주황·황금빛 세계수' },
    { id: 'emerald', name: '에메랄드 숲빛', cost: 15, desc: '생명력 넘치는 비취빛 세계수' },
    { id: 'glacier', name: '빙하 푸른빛', cost: 25, desc: '맑고 청량한 얼음 결정 빛' },
    { id: 'sakura', name: '벚꽃 분홍빛', cost: 35, desc: '화사한 봄빛 분홍 세계수' },
  ],
  decor: [
    { id: 'snowman', name: '꼬마 눈사람', cost: 10, desc: '빨간 목도리 눈사람 · 화로 보온 효율 +20%' },
    { id: 'lanterns', name: '따뜻한 가로등', cost: 20, desc: '눈보라 작업속도 페널티 -10%p 완화 · 조명 강화' },
    { id: 'ice_statue', name: '얼음 사슴상', cost: 35, desc: '황금 사슴·희귀 이벤트 등장 확률 +25%' },
  ],
};

// 업적 & 칭호
export const ACHIEVEMENTS = [
  { id: 'chop20', name: '초보 나무꾼', title: '설원 나무꾼', desc: '소나무 20그루 벌목', check: (s) => (s.stats.treesChopped || 0) >= 20 },
  { id: 'hunt10', name: '설원 사냥꾼', title: '설원 사냥꾼', desc: '야생 동물 10마리 사냥', check: (s) => (s.stats.hunted || 0) >= 10 },
  { id: 'farm15', name: '설원 농부', title: '설원 농부', desc: '밭에서 작물 15회 수확', check: (s) => (s.stats.harvested || 0) >= 15 },
  { id: 'sea15', name: '겨울 바다의 달인', title: '바다의 달인', desc: '낚시·해루질 15회 성공', check: (s) => (s.stats.seaCaught || 0) >= 15 },
  { id: 'trade5', name: '설원 무역상', title: '설원 무역상', desc: '다른 마을과 거래 5회', check: (s) => (s.stats.trades || 0) >= 5 },
  { id: 'gold500', name: '설원 거상', title: '설원 거상', desc: '누적 골드 500 획득', check: (s) => (s.stats.goldEarned || 0) >= 500 },
  { id: 'first_blizzard', name: '첫 눈보라 생존', title: '눈보라 생존자', desc: '처음으로 눈보라 버티기', check: (s) => (s.stats.blizzards || 0) >= 1 },
  { id: 'tree3', name: '세계수 Lv.3 달성', title: '새싹 지킴이', desc: '세계수 Lv.3 도달', check: (s) => s.tree >= 3 },
  { id: 'tree5', name: '세계수 Lv.5 달성', title: '숲의 수호자', desc: '세계수 Lv.5 도달', check: (s) => s.tree >= 5 },
  { id: 'tree10', name: '신목의 주인', title: '신목의 주인', desc: '세계수 Lv.10 신목 완성', check: (s) => s.tree >= 10 },
  { id: 'neighbor5', name: '따뜻한 이웃', title: '따뜻한 이웃', desc: '방명록 5회 작성', check: (s) => (s.stats.comments || 0) >= 5 },
  { id: 'loved10', name: '사랑받는 마을', title: '사랑받는 마을', desc: '하트 10개 받기', check: (s) => (s.stats.heartsReceived || 0) >= 10 },
  { id: 'top10', name: '랭킹 TOP 10', title: '설원의 별', desc: '전투력 랭킹 10위 진입', check: (s) => s.stats.bestRank > 0 && s.stats.bestRank <= 10 },
];

// 마을 ID 기반으로 결정되는 특산품 거래 목록 (다른 마을과 거래!)
export const MARKET_EXCHANGES = [
  // 물품 → 골드 판매
  { cat: 'sell', give: 'wood', giveAmt: 1, get: 'gold', getAmt: 6 },
  { cat: 'sell', give: 'crop', giveAmt: 1, get: 'gold', getAmt: 10 },
  { cat: 'sell', give: 'meat', giveAmt: 1, get: 'gold', getAmt: 12 },
  { cat: 'sell', give: 'ore', giveAmt: 1, get: 'gold', getAmt: 14 },
  { cat: 'sell', give: 'fish', giveAmt: 1, get: 'gold', getAmt: 16 },
  { cat: 'sell', give: 'shell', giveAmt: 1, get: 'gold', getAmt: 18 },
  { cat: 'sell', give: 'essence', giveAmt: 1, get: 'gold', getAmt: 35 },
  // 골드 → 물품 구매
  { cat: 'buy', give: 'gold', giveAmt: 10, get: 'wood', getAmt: 1 },
  { cat: 'buy', give: 'gold', giveAmt: 16, get: 'crop', getAmt: 1 },
  { cat: 'buy', give: 'gold', giveAmt: 18, get: 'meat', getAmt: 1 },
  { cat: 'buy', give: 'gold', giveAmt: 22, get: 'ore', getAmt: 1 },
  { cat: 'buy', give: 'gold', giveAmt: 24, get: 'fish', getAmt: 1 },
  { cat: 'buy', give: 'gold', giveAmt: 26, get: 'shell', getAmt: 1 },
  { cat: 'buy', give: 'gold', giveAmt: 55, get: 'essence', getAmt: 1 },
  // 물품 ↔ 물품 직접 교환
  { cat: 'barter', give: 'wood', giveAmt: 4, get: 'crop', getAmt: 2 },
  { cat: 'barter', give: 'meat', giveAmt: 3, get: 'fish', getAmt: 2 },
  { cat: 'barter', give: 'crop', giveAmt: 3, get: 'shell', getAmt: 2 },
  { cat: 'barter', give: 'fish', giveAmt: 2, get: 'ore', getAmt: 2 },
  { cat: 'barter', give: 'ore', giveAmt: 2, get: 'essence', getAmt: 1 },
  { cat: 'barter', give: 'wood', giveAmt: 5, get: 'meat', getAmt: 3 },
];

// 매일 바뀌는 오늘의 특산품 시세 (×1.8 대박 품목)
export function getDailySpecials(dayKey) {
  const pool = ['wood', 'meat', 'crop', 'fish', 'shell', 'ore'];
  let h = 0;
  for (let i = 0; i < dayKey.length; i++) h = ((h * 31) + dayKey.charCodeAt(i)) >>> 0;
  const a = pool[h % pool.length];
  const b = pool[(h + 2 + (h % 3)) % pool.length];
  return a === b ? [a] : [a, b];
}

// 테스트 계정 필터 (랭킹 시드/표시 정리, 실제 유저 데이터 유지)
export function isTestVillage(p) {
  if (!p) return false;
  const pair = `${p.nickname || ''}/${p.villageName || ''}`;
  return ['점검자/점검마을', '루카/별빛 마을', '조사원/조사마을'].includes(pair);
}

export function villageTrades(villageId, treeLv = 3) {
  let h = 0;
  for (const ch of String(villageId || 'v')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pools = [
    { give: 'fish', giveAmt: 3, get: 'gold', getAmt: 65 + treeLv * 5, label: '신선한 생선 특가 매입' },
    { give: 'shell', giveAmt: 3, get: 'essence', getAmt: 4 + Math.floor(treeLv / 2), label: '겨울 조개 ↔ 태양 정수' },
    { give: 'crop', giveAmt: 4, get: 'gold', getAmt: 55 + treeLv * 4, label: '황금 작물 고가 매입' },
    { give: 'wood', giveAmt: 8, get: 'gold', getAmt: 60 + treeLv * 4, label: '건축용 통나무 대량 매입' },
    { give: 'meat', giveAmt: 4, get: 'essence', getAmt: 3 + Math.floor(treeLv / 2), label: '사냥 고기 ↔ 태양 정수' },
    { give: 'gold', giveAmt: 50, get: 'essence', getAmt: 4, label: '골드 ↔ 태양 정수 교환' },
  ];
  return [pools[h % pools.length], pools[(h + 2) % pools.length], pools[(h + 4) % pools.length]];
}

export const NPC_VILLAGES = [
  { id: 'npc-1', nickname: '설원지기', villageName: '오로라 언덕', intro: '직접 나무 베고 사냥해서 키운 신목 마을이에요!', title: '신목의 주인', tree: 9, fac: { furnace: 8, market: 7, lumber: 8, kitchen: 7, housing: 7, mine: 6 }, blizzards: 22, hearts: 31, temp: 16, sat: 94, residents: 24, style: { sky: 'meteor', light: 'gold', decor: ['snowman', 'lanterns', 'ice_statue'] } },
  { id: 'npc-2', nickname: '도끼왕', villageName: '장작골', intro: '도끼질 소리가 끊이지 않는 따뜻한 마을!', title: '설원 나무꾼', tree: 7, fac: { furnace: 6, market: 6, lumber: 7, kitchen: 5, housing: 5, mine: 4 }, blizzards: 14, hearts: 19, temp: 12, sat: 86, residents: 18, style: { sky: 'dawn', light: 'gold', decor: ['lanterns'] } },
  { id: 'npc-3', nickname: '눈꽃요정', villageName: '은빛 호수', intro: '분홍 세계수 보러 놀러 오세요~', title: '따뜻한 이웃', tree: 5, fac: { furnace: 4, market: 4, lumber: 4, kitchen: 4, housing: 4, mine: 3 }, blizzards: 8, hearts: 24, temp: 7, sat: 80, residents: 14, style: { sky: 'blossom', light: 'sakura', decor: ['snowman', 'ice_statue'] } },
  { id: 'npc-4', nickname: '곰돌촌장', villageName: '꿀곰 마을', intro: '고기 굽는 냄새가 솔솔 나는 마을입니다.', title: '설원 사냥꾼', tree: 4, fac: { furnace: 3, market: 3, lumber: 3, kitchen: 4, housing: 3, mine: 2 }, blizzards: 5, hearts: 10, temp: 3, sat: 72, residents: 10, style: { sky: 'aurora', light: 'emerald', decor: ['snowman'] } },
  { id: 'npc-5', nickname: '새벽별', villageName: '첫눈 쉼터', intro: '이제 막 도끼를 든 초보 촌장이에요!', title: '새싹 지킴이', tree: 2, fac: { furnace: 2, market: 1, lumber: 1, kitchen: 1, housing: 1, mine: 0 }, blizzards: 1, hearts: 4, temp: -2, sat: 64, residents: 6, style: { sky: 'aurora', light: 'glacier', decor: [] } },
].map((n) => {
  const facTotal = Object.values(n.fac).reduce((a, b) => a + b, 0);
  return { ...n, npc: true, facTotal, power: calcPower(n.tree, facTotal, n.blizzards, n.hearts) };
});

export const NPC_COMMENTS = {
  'npc-1': [{ name: '도끼왕', text: '신목이 진짜 웅장하네요! 멋져요!', ago: 3600 }, { name: '눈꽃요정', text: '가로등 불빛이 너무 예뻐요.', ago: 7200 }],
  'npc-2': [{ name: '설원지기', text: '장작이 산더미네요!', ago: 5400 }],
  'npc-3': [{ name: '곰돌촌장', text: '벚꽃 설원 구경 잘하고 갑니다~', ago: 1800 }],
  'npc-4': [{ name: '새벽별', text: '고기 냄새 최고!', ago: 9000 }],
  'npc-5': [],
};

const BAD_WORDS = ['시발', '씨발', '씨바', '씨빨', '시빨', 'ㅅㅂ', 'ㅆㅂ', '병신', '븅신', 'ㅂㅅ', '좆', '존나', '졸라', '개새끼', '개새', '개색', '새끼', '미친놈', '미친년', '지랄', 'ㅈㄹ', '닥쳐', '꺼져', '엠창', '느금', '니미', '니애미', '애미', '애비', '섹스', '보지', '자지', '창녀', '걸레년', 'fuck', 'shit', 'bitch', 'asshole', 'dick', 'pussy'];
export function hasBadWord(text) {
  const norm = String(text).toLowerCase().replace(/[\s.,!?~\-_*^'"`|/\\()\[\]{}<>@#$%&+=:;0-9]/g, '');
  return BAD_WORDS.some((w) => norm.includes(w));
}
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function fmt(n) {
  n = Math.floor(n || 0);
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e4) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
}
export function timeAgo(ms) {
  const s = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (s < 60) return '방금 전';
  if (s < 3600) return Math.floor(s / 60) + '분 전';
  if (s < 86400) return Math.floor(s / 3600) + '시간 전';
  return Math.floor(s / 86400) + '일 전';
}
export const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

// 장작 투입 비용 (Lv.1: 10개, Lv.10 이상: 30개, 선형 1→3배)
export function boostWoodCost(treeLv) {
  return Math.min(30, Math.round(10 * (1 + 2 * Math.max(0, (treeLv || 1) - 1) / 9)));
}

// 실시간 연속 퀘스트 (초반 8단계 고정 + 이후 세계수 레벨 비례 무한 생성)
export const EARLY_LIVE_QUESTS = [
  { id: 'lq_chop5', title: '소나무 5그루 베기', kind: 'stat', key: 'treesChopped', goal: 5, reward: 25, hint: 'pine' },
  { id: 'lq_hunt3', title: '고기 3개 사냥하기', kind: 'stat', key: 'hunted', goal: 3, reward: 30, hint: 'animal' },
  { id: 'lq_lumber1', title: '목재소 건설하기', kind: 'fac', key: 'lumber', goal: 1, reward: 60, hint: 'lumber' },
  { id: 'lq_boost1', title: '장작 1회 투입해 화로 데우기', kind: 'stat', key: 'boosts', goal: 1, reward: 35, hint: 'boost' },
  { id: 'lq_kitchen1', title: '식량창고 건설하기', kind: 'fac', key: 'kitchen', goal: 1, reward: 70, hint: 'kitchen' },
  { id: 'lq_crop4', title: '온실 농장 작물 4개 수확', kind: 'stat', key: 'harvested', goal: 4, reward: 45, hint: 'greenhouse' },
  { id: 'lq_sell5', title: '교역소에 자원 5개 판매', kind: 'stat', key: 'trades', goal: 5, reward: 50, hint: 'market' },
  { id: 'lq_furnace2', title: '거대 화로 Lv.2 강화', kind: 'fac', key: 'furnace', goal: 2, reward: 90, hint: 'furnace' },
];

export function generateLiveQuest(seq, treeLv = 1) {
  const lv = Math.max(1, treeLv || 1);
  if (seq < EARLY_LIVE_QUESTS.length) {
    const q = EARLY_LIVE_QUESTS[seq];
    return { ...q, seq, base: 0, done: false };
  }
  const reward = 25 + lv * 20;
  const pool = [
    { kind: 'stat_delta', key: 'treesChopped', goal: 4 + Math.min(12, lv), label: (g) => `소나무 ${g}그루 베기`, hint: 'pine' },
    { kind: 'stat_delta', key: 'hunted', goal: 2 + Math.min(8, Math.floor(lv / 2)), label: (g) => `동물 ${g}마리 사냥하기`, hint: 'animal' },
    { kind: 'stat_delta', key: 'seaCaught', goal: 2 + Math.min(6, Math.floor(lv / 2)), label: (g) => `낚시·해루질 ${g}회`, hint: 'fishing' },
    { kind: 'stat_delta', key: 'mined', goal: 2 + Math.min(8, Math.floor(lv / 2)), label: (g) => `광석 ${g}개 채광하기`, hint: 'mine' },
    { kind: 'stat_delta', key: 'trades', goal: 3 + Math.min(8, Math.floor(lv / 2)), label: (g) => `교역소 자원 ${g}회 거래`, hint: 'market' },
    { kind: 'stat_delta', key: 'harvested', goal: 3 + Math.min(8, Math.floor(lv / 2)), label: (g) => `작물 ${g}개 수확하기`, hint: 'greenhouse' },
    { kind: 'stat_delta', key: 'boosts', goal: 1, label: () => '장작 1회 투입해 화로 데우기', hint: 'boost' },
  ];
  const pick = pool[(seq - EARLY_LIVE_QUESTS.length) % pool.length];
  return {
    id: `lq_inf_${seq}`,
    seq,
    title: pick.label(pick.goal),
    kind: pick.kind,
    key: pick.key,
    goal: pick.goal,
    reward,
    hint: pick.hint,
    base: null,
    done: false,
  };
}

// 일꾼 하루 3끼 · 음식 선호 · 질병 시스템
export const WORKER_FOODS = ['meat', 'crop', 'fish', 'shell'];
export const WORKER_FOOD_LABELS = { meat: '고기', crop: '작물', fish: '생선', shell: '조개' };
export const WORKER_NAMES = ['민수', '지영', '도윤', '하은', '서준', '수아', '예준', '지우', '현우', '소율', '건우', '채원'];
export function makeWorker(idx) {
  return {
    id: `wk_${idx}`,
    name: WORKER_NAMES[idx % WORKER_NAMES.length],
    favFood: WORKER_FOODS[idx % WORKER_FOODS.length],
    mealsToday: 3,
    fullness: 85,
    sick: false,
    sickSec: 0,
    armed: false,
    lastMealDay: '',
  };
}

// 영토 확장(territoryTier >= 1) 외곽 특수 시설 3종
export const OUTER_ZONES = [
  { id: 'powerplant', name: '발전소', desc: '전기(⚡)를 생산해 화로·무기공장·전기 온실을 가동합니다.', x: -580, y: -230, color: '#ffe169', baseCost: { wood: 40, ore: 15, gold: 180 } },
  { id: 'weapon_factory', name: '무기공장', desc: '전기·광석·목재로 특수 무기를 제작·수리합니다.', x: 560, y: -210, color: '#ff9666', baseCost: { wood: 45, ore: 20, gold: 220 } },
  { id: 'barracks', name: '병영', desc: '평시 경비 순찰 & 침공 시 건강한 일꾼을 민병대로 무장합니다.', x: 560, y: 150, color: '#8ab8ff', baseCost: { wood: 50, ore: 18, gold: 240 } },
];

export const SPECIAL_CROPS = {
  canola: { name: '유채꽃', desc: '바이오 발전 연료 (+전기 출력)', sprite: 'crop_canola', growSec: 26, powerFuel: 18, sellGold: 16 },
  potato: { name: '감자', desc: '비상 배터리 대체 연료 (+전기 +10)', sprite: 'crop_potato', growSec: 22, powerFuel: 10, sellGold: 12 },
  strawberry: { name: '설원 딸기', desc: '전기 온실 고부가가치 작물 (전력 ON 시 ×2)', sprite: 'crop_strawberry', growSec: 34, powerFuel: 0, sellGold: 32 },
  sweetpotato: { name: '고구마', desc: '한파에 강한 안정적 식량 작물', sprite: 'crop_sweetpotato', growSec: 28, powerFuel: 6, sellGold: 18 },
};

export const CRAFT_WEAPONS = [
  { id: 'wpn_wood_spear', name: '나무 창', sprite: 'wpn_wood_spear', atk: 28, maxDur: 40, cost: { wood: 8, ore: 0, power: 5 }, desc: '민병대 기본 창' },
  { id: 'wpn_steel_axe', name: '강철 도끼', sprite: 'wpn_steel_axe', atk: 52, maxDur: 55, cost: { wood: 10, ore: 6, power: 10 }, desc: '근접 강타 무장' },
  { id: 'wpn_fire_arrow', name: '불화살', sprite: 'wpn_fire_arrow', atk: 78, maxDur: 50, cost: { wood: 12, ore: 8, power: 16 }, desc: '화염 원거리 공격' },
  { id: 'wpn_frost_spear', name: '빙결 창', sprite: 'wpn_frost_spear', atk: 105, maxDur: 65, cost: { wood: 14, ore: 14, power: 22 }, desc: '적 둔화+강력 빙결 공격' },
];

export function outerZoneCost(id, lv) {
  const z = OUTER_ZONES.find((x) => x.id === id);
  if (!z) return {};
  const m = Math.pow(1.55, lv);
  const out = {};
  for (const [k, v] of Object.entries(z.baseCost)) out[k] = Math.round(v * m);
  return out;
}
