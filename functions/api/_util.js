// Cloudflare Pages Functions 공통 유틸리티
export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

export function optionsResponse() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function readBody(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function hashSecret(playerId, secret) {
  const bytes = new TextEncoder().encode(`stv-v1:${playerId}:${secret}`);
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function kstDay(ms = Date.now()) {
  const d = new Date(ms + 9 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

export function calcPower(treeLv, facTotal, blizzards, hearts) {
  return treeLv * 100 + facTotal * 20 + blizzards * 50 + hearts * 10;
}

export const NPC_IDS = new Set(['npc-1', 'npc-2', 'npc-3', 'npc-4', 'npc-5']);

const BAD_WORDS = [
  '시발', '씨발', '씨바', '씨빨', '시빨', 'ㅅㅂ', 'ㅆㅂ',
  '병신', '븅신', 'ㅂㅅ', '좆', '존나', '졸라',
  '개새끼', '개새', '개색', '새끼', '미친놈', '미친년',
  '지랄', 'ㅈㄹ', '닥쳐', '꺼져', '엠창', '느금', '니미', '니애미', '애미', '애비',
  '섹스', '보지', '자지', '창녀', '걸레년',
  'fuck', 'shit', 'bitch', 'asshole', 'dick', 'pussy',
];

export function hasBadWord(text) {
  const norm = String(text || '').toLowerCase().replace(/[\s.,!?~\-_*^'"`|/\\()\[\]{}<>@#$%&+=:;0-9]/g, '');
  return BAD_WORDS.some((w) => norm.includes(w));
}

export function validPlayerId(id) {
  return typeof id === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

export function validSecret(s) {
  return typeof s === 'string' && /^[A-Z0-9]{12}$/.test(s);
}

export function cleanText(s, maxLen) {
  return String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function clampInt(v, min, max, fallback = min) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
