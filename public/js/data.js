// 설원의 세계수 — 게임 데이터 정의 (v1.1.0)
export const SAVE_KEY = 'stv_save_v1';
export const RANK_CACHE_KEY = 'stv_rank_cache_v1';
export const OFFLINE_CAP_SEC = 8 * 3600;

export const RES = {
  wood: { name: '장작', color: '#e0a060' },
  water: { name: '물', color: '#7cc8ff' },
  food: { name: '식량', color: '#9ad07a' },
  ore: { name: '광석', color: '#b9b4d6' },
  essence: { name: '태양 정수', color: '#ffd45c' },
};

// 시설 정의 — prod: 초당 기본 생산량(레벨·인원 배율 적용 전)
export const FACILITIES = {
  lumber: { name: '벌목장', desc: '숲에서 장작을 베어 옵니다.', prod: { wood: 0.35 }, cost: { wood: 25, ore: 4 }, worker: true, tap: { wood: 2 } },
  well: { name: '빙수 우물', desc: '얼음을 녹여 맑은 물을 길어 올립니다.', prod: { water: 0.3 }, cost: { wood: 30, ore: 4 }, worker: true, tap: { water: 2 } },
  greenhouse: { name: '온실', desc: '세계수의 온기로 채소를 기릅니다.', prod: { food: 0.3 }, cost: { wood: 35, water: 15, ore: 4 }, worker: true, tap: { food: 2 } },
  furnace: { name: '화로', desc: '장작을 태워 마을 온도를 올립니다.', prod: {}, cost: { wood: 40, ore: 8 }, worker: false, tap: {} },
  housing: { name: '숙소', desc: '주민이 머무는 오두막. 레벨당 정원 +3.', prod: {}, cost: { wood: 45, food: 10, ore: 6 }, worker: false, tap: {} },
  mine: { name: '채광터', desc: '얼음 바위에서 광석과 태양 정수를 캡니다.', prod: { ore: 0.2, essence: 0.02 }, cost: { wood: 60, water: 20, ore: 6 }, worker: true, tap: { ore: 1 } },
};
export const FAC_ORDER = ['lumber', 'well', 'greenhouse', 'furnace', 'housing', 'mine'];
export const WORKER_FACS = ['lumber', 'well', 'greenhouse', 'mine'];

export const TREE_NAMES = ['', '새싹', '어린 묘목', '작은 나무', '푸른 나무', '빛나는 나무', '든든한 고목', '꽃피는 나무', '황금 가지', '정령의 나무', '신목'];

export function treeCost(lv) {
  const k = lv - 1;
  return {
    wood: Math.round(60 * Math.pow(1.75, k)),
    water: Math.round(40 * Math.pow(1.75, k)),
    essence: Math.round(5 * Math.pow(1.9, k)),
  };
}
export function facCost(id, lv) {
  const base = FACILITIES[id].cost;
  const m = Math.pow(1.55, lv);
  const out = {};
  for (const k in base) out[k] = Math.round(base[k] * m);
  return out;
}
export const facMaxLevel = (treeLv) => Math.min(20, treeLv * 2 + 1);
export const workerCap = (lv) => (lv > 0 ? lv + 1 : 0);
export const housingCap = (lv) => 3 + lv * 3;

export const POWER_FORMULA = '세계수 Lv × 100 + 시설 총 레벨 × 20 + 눈보라 생존 × 50 + 받은 하트 × 10';
export function calcPower(treeLv, facTotal, blizzards, hearts) {
  return treeLv * 100 + facTotal * 20 + blizzards * 50 + hearts * 10;
}

// ---------- 설원 탐험대 & 고대 유물 ----------
export const EXPEDITIONS = [
  { id: 'pine_ridge', name: '소나무 능선', desc: '가까운 설원 숲에서 장작과 열매를 주워 옵니다.', sec: 120, reqTree: 1, cost: { food: 12 }, reward: { wood: 55, food: 35, essence: 3 }, relicChance: 0.3, relics: ['ember_stone', 'snow_compass'] },
  { id: 'ice_cave', name: '수정 얼음동굴', desc: '반짝이는 빙하 동굴에서 광석과 정수를 채굴합니다.', sec: 300, reqTree: 2, cost: { food: 25, wood: 20 }, reward: { ore: 45, water: 60, essence: 8 }, relicChance: 0.45, relics: ['frost_lantern', 'snow_compass'] },
  { id: 'ancient_ruin', name: '고대 설원 유적', desc: '눈 속에 묻힌 옛 마을의 유물과 지혜를 찾습니다.', sec: 600, reqTree: 4, cost: { food: 45, wood: 40 }, reward: { wood: 140, ore: 85, essence: 18 }, relicChance: 0.6, relics: ['sun_chalice', 'aurora_prism'] },
  { id: 'aurora_peak', name: '오로라 정상', desc: '별빛과 오로라가 닿는 봉우리로 대원정을 떠납니다.', sec: 1200, reqTree: 6, cost: { food: 80, wood: 70 }, reward: { wood: 260, water: 200, ore: 140, essence: 38 }, relicChance: 0.8, relics: ['world_seed', 'aurora_prism'] },
];

export const RELICS = {
  ember_stone: { name: '영원의 불씨', desc: '마을 기본 온도 +2.5°C', effect: { temp: 2.5 } },
  snow_compass: { name: '빙하의 나침반', desc: '탐험 시간 20% 단축', effect: { expSpeed: 0.2 } },
  frost_lantern: { name: '서리 등불', desc: '모든 자원 자동 생산 +15%', effect: { prod: 0.15 } },
  sun_chalice: { name: '태양의 성배', desc: '직접 채집 효율 +50% · 정수 드롭 2배', effect: { tap: 0.5 } },
  aurora_prism: { name: '오로라 수정', desc: '화로 장작 소모 25% 절감', effect: { burnSave: 0.25 } },
  world_seed: { name: '태초의 씨앗', desc: '모든 자원 생산 +25% · 마을 온도 +3°C', effect: { prod: 0.25, temp: 3 } },
};

// ---------- 마을 꾸미기 (하늘 테마 · 세계수 불빛 · 장식) ----------
export const COSMETICS = {
  sky: [
    { id: 'aurora', name: '오로라 밤하늘', cost: 0, desc: '기본 겨울 밤하늘과 초록빛 오로라' },
    { id: 'dawn', name: '붉은 새벽녘', cost: 15, desc: '따뜻한 주황·보라빛이 감도는 겨울 새벽' },
    { id: 'meteor', name: '별똥별 밤', cost: 30, desc: '유성이 흘러내리는 깊은 은하수 하늘' },
    { id: 'blossom', name: '설원 벚꽃빛', cost: 45, desc: '분홍빛 오로라와 몽환적인 새벽 안개' },
  ],
  light: [
    { id: 'gold', name: '황금 온기', cost: 0, desc: '기본 주황·황금빛 세계수' },
    { id: 'emerald', name: '에메랄드 숲빛', cost: 15, desc: '신비로운 비취빛 생명력' },
    { id: 'glacier', name: '빙하 푸른빛', cost: 25, desc: '청량하고 맑은 얼음 결정 빛' },
    { id: 'sakura', name: '벚꽃 분홍빛', cost: 35, desc: '화사한 봄빛이 감도는 분홍 불빛' },
  ],
  decor: [
    { id: 'snowman', name: '꼬마 눈사람', cost: 10, desc: '빨간 목도리를 두른 귀여운 눈사람' },
    { id: 'lanterns', name: '마을 랜턴', cost: 20, desc: '마을 길을 밝혀 주는 따뜻한 가로등' },
    { id: 'ice_statue', name: '얼음 사슴상', cost: 35, desc: '빛을 반사하는 투명한 얼음 조각상' },
  ],
};

// ---------- 일일 퀘스트 & 7일 출석 ----------
export const DAILY_QUESTS = [
  { id: 'tap30', name: '부지런한 손길', desc: '직접 채집 30회', goal: 30, key: 'taps', reward: { wood: 80, essence: 6 } },
  { id: 'up1', name: '마을 발전', desc: '시설 업그레이드 또는 세계수 성장 1회', goal: 1, key: 'upgrades', reward: { ore: 30, essence: 8 } },
  { id: 'social1', name: '따뜻한 교류', desc: '온기 보내기 또는 방명록 남기기 1회', goal: 1, key: 'social', reward: { wood: 60, essence: 10 } },
];

export const CHECKIN_REWARDS = [
  { day: 1, label: '장작 80 · 정수 5', reward: { wood: 80, essence: 5 } },
  { day: 2, label: '물 80 · 식량 80', reward: { water: 80, food: 80 } },
  { day: 3, label: '광석 40 · 정수 10', reward: { ore: 40, essence: 10 } },
  { day: 4, label: '장작 150 · 정수 12', reward: { wood: 150, essence: 12 } },
  { day: 5, label: '칭호 포인트 +20 · 정수 15', reward: { essence: 15, titlePoints: 20 } },
  { day: 6, label: '전 자원 +100 · 정수 18', reward: { wood: 100, water: 100, food: 100, ore: 50, essence: 18 } },
  { day: 7, label: '대보상! 정수 35 · 칭호 포인트 +30', reward: { essence: 35, titlePoints: 30, wood: 200 } },
];

// ---------- 돌발 방문객 랜덤 이벤트 ----------
export const VISITOR_EVENTS = [
  {
    id: 'merchant_wood',
    who: '썰매 상인',
    title: '설원 상인의 거래 제안',
    text: '“장작이 남으신다면 귀한 태양 정수와 바꿔 드릴게요!”',
    choices: [
      { label: '장작 60 주고 정수 8 받기', cost: { wood: 60 }, gain: { essence: 8 }, msg: '상인과 기분 좋게 거래했어요! 태양 정수 +8' },
      { label: '따뜻한 차만 대접하기', cost: { water: 15 }, gain: { titlePoints: 5, essence: 2 }, msg: '상인이 고마워하며 작은 선물을 남겼어요! 정수 +2, 칭호 포인트 +5' },
    ],
  },
  {
    id: 'lost_traveler',
    who: '길 잃은 여행자',
    title: '눈길에서 찾아온 여행자',
    text: '“추워서 더는 못 걷겠어요… 따뜻한 수프 한 그릇만 나눠 주실 수 있나요?”',
    choices: [
      { label: '식량 30 나눠 주기', cost: { food: 30 }, gain: { essence: 7, sat: 12, titlePoints: 8 }, msg: '여행자가 감동해 보답했어요! 만족도 +12, 정수 +7, 칭호 포인트 +8' },
      { label: '화로 옆에서 쉬게 해 주기', cost: {}, gain: { wood: 35, sat: 5 }, msg: '여행자가 떠나며 장작을 패 주고 갔어요! 장작 +35, 만족도 +5' },
    ],
  },
  {
    id: 'snow_fox_gift',
    who: '하얀 눈여우',
    title: '세계수 아래 찾아온 눈여우',
    text: '하얀 눈여우가 입에 반짝이는 무언가를 물고 꼬리를 흔들고 있어요.',
    choices: [
      { label: '식량 20을 간식으로 주기', cost: { food: 20 }, gain: { essence: 9, ore: 25 }, msg: '눈여우가 보물을 떨어뜨리고 갔어요! 태양 정수 +9, 광석 +25' },
      { label: '머리를 쓰다듬어 주기', cost: {}, gain: { sat: 10, essence: 3 }, msg: '마을 주민들이 미소 지어요! 만족도 +10, 태양 정수 +3' },
    ],
  },
  {
    id: 'ore_peddler',
    who: '광산 탐험가',
    title: '빙하 광맥 소식',
    text: '“근처 빙벽에서 좋은 광석을 캐 왔어요. 물과 장작 좀 보태 주시겠어요?”',
    choices: [
      { label: '물 40 주고 광석 35 받기', cost: { water: 40 }, gain: { ore: 35, essence: 4 }, msg: '단단한 광석을 잔뜩 얻었어요! 광석 +35, 정수 +4' },
      { label: '응원하며 배웅하기', cost: {}, gain: { wood: 45, water: 30 }, msg: '탐험가가 여분의 보급품을 나눠 줬어요! 장작 +45, 물 +30' },
    ],
  },
];

// 업적 & 칭호
export const ACHIEVEMENTS = [
  { id: 'first_blizzard', name: '첫 눈보라 생존', title: '눈보라 생존자', desc: '처음으로 눈보라를 버텨냈어요.', check: (s) => s.stats.blizzards >= 1 },
  { id: 'blizzard10', name: '혹한의 지배자', title: '혹한의 지배자', desc: '눈보라 10회 생존', check: (s) => s.stats.blizzards >= 10 },
  { id: 'tree3', name: '세계수 Lv.3 달성', title: '새싹 지킴이', desc: '세계수를 Lv.3까지 키우기', check: (s) => s.tree >= 3 },
  { id: 'tree5', name: '세계수 Lv.5 달성', title: '숲의 수호자', desc: '세계수를 Lv.5까지 키우기', check: (s) => s.tree >= 5 },
  { id: 'tree10', name: '신목의 주인', title: '신목의 주인', desc: '세계수를 Lv.10 신목으로 키우기', check: (s) => s.tree >= 10 },
  { id: 'neighbor5', name: '따뜻한 이웃', title: '따뜻한 이웃', desc: '다른 마을 방명록에 5회 글 남기기', check: (s) => s.stats.comments >= 5 },
  { id: 'heart10', name: '온기 배달부', title: '온기 배달부', desc: '온기 보내기 10회', check: (s) => s.stats.heartsSent >= 10 },
  { id: 'loved10', name: '사랑받는 마을', title: '사랑받는 마을', desc: '하트 10개 받기', check: (s) => s.stats.heartsReceived >= 10 },
  { id: 'top10', name: '랭킹 TOP 10', title: '설원의 별', desc: '전투력 랭킹 10위 안에 들기', check: (s) => s.stats.bestRank > 0 && s.stats.bestRank <= 10 },
  { id: 'residents20', name: '북적이는 마을', title: '마을 촌장', desc: '주민 20명 달성', check: (s) => s.residents >= 20 },
  { id: 'builder30', name: '설원의 건축가', title: '설원의 건축가', desc: '시설 총 레벨 30 달성', check: (s) => Object.values(s.fac).reduce((a, b) => a + b, 0) >= 30 },
  { id: 'warm15', name: '한겨울의 봄', title: '봄을 부르는 자', desc: '마을 온도 15°C 이상 달성', check: (s) => s.stats.maxTemp >= 15 },
  { id: 'tap500', name: '부지런한 손', title: '부지런한 손', desc: '직접 채집 500회', check: (s) => s.stats.taps >= 500 },
  { id: 'points200', name: '설원의 영웅', title: '설원의 영웅', desc: '칭호 포인트 200 모으기', check: (s) => s.titlePoints >= 200 },
  { id: 'relic3', name: '유물 수집가', title: '유물 수집가', desc: '설원 탐험으로 고대 유물 3개 수집', check: (s) => Object.keys(s.relics || {}).length >= 3 },
  { id: 'exp5', name: '설원 개척자', title: '설원 개척자', desc: '설원 탐험 5회 완료', check: (s) => (s.stats.expeditions || 0) >= 5 },
];

// 서버가 비어 있거나 오프라인일 때도 보여 줄 NPC 샘플 마을 (각자 개성 있는 테마·장식!)
export const NPC_VILLAGES = [
  { id: 'npc-1', nickname: '설원지기', villageName: '오로라 언덕', intro: '오로라가 제일 잘 보이는 언덕 마을이에요.', title: '신목의 주인', tree: 9, fac: { lumber: 14, well: 13, greenhouse: 12, furnace: 15, housing: 12, mine: 11 }, blizzards: 24, hearts: 31, temp: 16, sat: 92, residents: 39, style: { sky: 'meteor', light: 'gold', decor: ['snowman', 'lanterns', 'ice_statue'] } },
  { id: 'npc-2', nickname: '모닥불', villageName: '장작골', intro: '장작은 언제나 넉넉! 쉬었다 가세요.', title: '혹한의 지배자', tree: 7, fac: { lumber: 13, well: 9, greenhouse: 9, furnace: 12, housing: 9, mine: 7 }, blizzards: 15, hearts: 18, temp: 11, sat: 84, residents: 30, style: { sky: 'dawn', light: 'gold', decor: ['lanterns'] } },
  { id: 'npc-3', nickname: '눈꽃요정', villageName: '은빛 호수', intro: '얼음 호수 옆 작은 마을. 방명록 환영해요!', title: '따뜻한 이웃', tree: 5, fac: { lumber: 8, well: 9, greenhouse: 7, furnace: 7, housing: 7, mine: 5 }, blizzards: 8, hearts: 22, temp: 6, sat: 77, residents: 24, style: { sky: 'blossom', light: 'sakura', decor: ['snowman', 'ice_statue'] } },
  { id: 'npc-4', nickname: '곰돌촌장', villageName: '꿀곰 마을', intro: '겨울잠 대신 세계수를 키웁니다.', title: '숲의 수호자', tree: 4, fac: { lumber: 6, well: 5, greenhouse: 6, furnace: 5, housing: 5, mine: 3 }, blizzards: 5, hearts: 9, temp: 2, sat: 66, residents: 18, style: { sky: 'aurora', light: 'emerald', decor: ['snowman'] } },
  { id: 'npc-5', nickname: '새벽별', villageName: '첫눈 쉼터', intro: '이제 막 시작한 작은 쉼터예요.', title: '새싹 지킴이', tree: 2, fac: { lumber: 3, well: 2, greenhouse: 2, furnace: 2, housing: 2, mine: 1 }, blizzards: 1, hearts: 4, temp: -4, sat: 58, residents: 9, style: { sky: 'aurora', light: 'glacier', decor: [] } },
].map((n) => {
  const facTotal = Object.values(n.fac).reduce((a, b) => a + b, 0);
  return { ...n, npc: true, facTotal, power: calcPower(n.tree, facTotal, n.blizzards, n.hearts) };
});

export const NPC_COMMENTS = {
  'npc-1': [{ name: '모닥불', text: '오로라 언덕은 언제 와도 따뜻하네요!', ago: 3600 }, { name: '눈꽃요정', text: '세계수 빛이 정말 예뻐요.', ago: 7200 }],
  'npc-2': [{ name: '설원지기', text: '장작 나눠 주셔서 고마워요.', ago: 5400 }],
  'npc-3': [{ name: '곰돌촌장', text: '호수 구경 잘하고 갑니다~', ago: 1800 }],
  'npc-4': [{ name: '새벽별', text: '꿀곰 마을 화이팅!', ago: 9000 }],
  'npc-5': [],
};

// 기본 비속어 필터(클라이언트·서버 공통 목록)
const BAD_WORDS = ['시발', '씨발', '씨바', '씨빨', '시빨', 'ㅅㅂ', 'ㅆㅂ', '병신', '븅신', 'ㅂㅅ', '좆', '존나', '졸라', '개새끼', '개새', '개색', '새끼', '미친놈', '미친년', '지랄', 'ㅈㄹ', '닥쳐', '꺼져', '엠창', '느금', '니미', '니애미', '애미', '애비', '섹스', '보지', '자지', '창녀', '걸레년', 'fuck', 'shit', 'bitch', 'asshole', 'dick', 'pussy'];
export function hasBadWord(text) {
  const norm = String(text).toLowerCase().replace(/[\s.,!?~\-_*^'"`|/\\()\[\]{}<>@#$%&+=:;0-9]/g, '');
  return BAD_WORDS.some((w) => norm.includes(w));
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function fmt(n) {
  n = Math.floor(n);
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
