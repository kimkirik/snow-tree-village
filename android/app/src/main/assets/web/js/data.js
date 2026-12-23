// 설원의 세계수 — 게임 데이터 정의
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
];

// 서버가 비어 있거나 오프라인일 때도 보여 줄 NPC 샘플 마을
export const NPC_VILLAGES = [
  { id: 'npc-1', nickname: '설원지기', villageName: '오로라 언덕', intro: '오로라가 제일 잘 보이는 언덕 마을이에요.', title: '신목의 주인', tree: 9, fac: { lumber: 14, well: 13, greenhouse: 12, furnace: 15, housing: 12, mine: 11 }, blizzards: 24, hearts: 31, temp: 16, sat: 92, residents: 39 },
  { id: 'npc-2', nickname: '모닥불', villageName: '장작골', intro: '장작은 언제나 넉넉! 쉬었다 가세요.', title: '혹한의 지배자', tree: 7, fac: { lumber: 13, well: 9, greenhouse: 9, furnace: 12, housing: 9, mine: 7 }, blizzards: 15, hearts: 18, temp: 11, sat: 84, residents: 30 },
  { id: 'npc-3', nickname: '눈꽃요정', villageName: '은빛 호수', intro: '얼음 호수 옆 작은 마을. 방명록 환영해요!', title: '따뜻한 이웃', tree: 5, fac: { lumber: 8, well: 9, greenhouse: 7, furnace: 7, housing: 7, mine: 5 }, blizzards: 8, hearts: 22, temp: 6, sat: 77, residents: 24 },
  { id: 'npc-4', nickname: '곰돌촌장', villageName: '꿀곰 마을', intro: '겨울잠 대신 세계수를 키웁니다.', title: '숲의 수호자', tree: 4, fac: { lumber: 6, well: 5, greenhouse: 6, furnace: 5, housing: 5, mine: 3 }, blizzards: 5, hearts: 9, temp: 2, sat: 66, residents: 18 },
  { id: 'npc-5', nickname: '새벽별', villageName: '첫눈 쉼터', intro: '이제 막 시작한 작은 쉼터예요.', title: '새싹 지킴이', tree: 2, fac: { lumber: 3, well: 2, greenhouse: 2, furnace: 2, housing: 2, mine: 1 }, blizzards: 1, hearts: 4, temp: -4, sat: 58, residents: 9 },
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
