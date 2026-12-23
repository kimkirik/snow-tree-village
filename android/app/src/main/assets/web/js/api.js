// 서버 API — 사용자 동작 시에만 호출(자동 폴링 없음)
import { RANK_CACHE_KEY } from './data.js';

const REMOTE = 'https://snow-tree-village.pages.dev';
const h = location.hostname;
export const API_BASE = (h.endsWith('.pages.dev') || h === 'localhost' || h === '127.0.0.1') && location.protocol.startsWith('http') ? '' : REMOTE;

async function call(path, opts = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 9000);
  try {
    const res = await fetch(API_BASE + path, {
      method: opts.body ? 'POST' : 'GET',
      headers: opts.body ? { 'Content-Type': 'application/json' } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      signal: ctl.signal,
      keepalive: !!opts.keepalive,
    });
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok) {
      const err = new Error((data && data.error) || `서버 오류(${res.status})`);
      err.status = res.status; err.server = true;
      throw err;
    }
    return data;
  } catch (e) {
    if (!e.server) { const err = new Error('서버에 연결할 수 없어요(오프라인).'); err.offline = true; throw err; }
    throw e;
  } finally { clearTimeout(timer); }
}

export const api = {
  sync: (body, keepalive) => call('/api/sync', { body, keepalive }),
  restore: (playerId, secret) => call('/api/restore', { body: { playerId, secret } }),
  village: (id) => call('/api/village?id=' + encodeURIComponent(id)),
  heart: (body) => call('/api/heart', { body }),
  comment: (body) => call('/api/comment', { body }),
  deleteComment: (body) => call('/api/comment-delete', { body }),
  async rankings(sort, force = false) {
    // 프론트 60초 localStorage 캐시
    try {
      const all = JSON.parse(localStorage.getItem(RANK_CACHE_KEY) || '{}');
      const c = all[sort];
      if (!force && c && Date.now() - c.at < 60000) return { ...c.data, cached: true };
    } catch {}
    const data = await call('/api/rankings?sort=' + encodeURIComponent(sort));
    try {
      const all = JSON.parse(localStorage.getItem(RANK_CACHE_KEY) || '{}');
      all[sort] = { at: Date.now(), data };
      localStorage.setItem(RANK_CACHE_KEY, JSON.stringify(all));
    } catch {}
    return data;
  },
  clearRankCache() { try { localStorage.removeItem(RANK_CACHE_KEY); } catch {} },
};
