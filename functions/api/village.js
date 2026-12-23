import { json, optionsResponse, NPC_IDS, validPlayerId } from './_util.js';

export const onRequestOptions = () => optionsResponse();

export async function onRequestGet({ request, env }) {
  if (!env.DB) return json({ error: '서버 DB(D1)가 아직 연결되지 않았어요.' }, 503);
  const url = new URL(request.url);
  const id = url.searchParams.get('id') || '';

  const isNpc = NPC_IDS.has(id);
  if (!isNpc && !validPlayerId(id)) {
    return json({ error: '유효하지 않은 마을 ID예요.' }, 400);
  }

  let village = null;
  if (!isNpc) {
    const row = await env.DB.prepare(
      'SELECT id, nickname, village_name, intro, title, tree_level, fac_total, blizzards, hearts, power, snapshot_json FROM players WHERE id = ?'
    ).bind(id).first();
    if (!row) return json({ error: '마을을 찾을 수 없어요.' }, 404);
    let snap = {};
    try { snap = JSON.parse(row.snapshot_json || '{}'); } catch {}
    village = {
      id: row.id,
      nickname: row.nickname,
      villageName: row.village_name,
      intro: row.intro || '',
      title: row.title || '',
      tree: row.tree_level,
      fac: snap.fac || { lumber: 1, well: 1, greenhouse: 1, furnace: 1, housing: 1, mine: 0 },
      facTotal: row.fac_total,
      blizzards: row.blizzards,
      hearts: row.hearts,
      power: row.power,
      temp: typeof snap.temp === 'number' ? snap.temp : 0,
      sat: typeof snap.sat === 'number' ? snap.sat : 60,
      residents: typeof snap.residents === 'number' ? snap.residents : 4,
      furnacePower: typeof snap.furnacePower === 'number' ? snap.furnacePower : 2,
      style: snap.style && typeof snap.style === 'object' ? snap.style : { sky: 'aurora', light: 'gold', decor: [] },
      relics: Array.isArray(snap.relics) ? snap.relics : [],
    };
  }

  const { results } = await env.DB.prepare(
    'SELECT id, author_name, text, created_at FROM guestbook WHERE target_id = ? ORDER BY created_at DESC LIMIT 30'
  ).bind(id).all();

  const comments = (results || []).map((c) => ({
    id: c.id,
    authorName: c.author_name,
    text: c.text,
    createdAt: c.created_at,
  }));

  return json({ village, comments });
}
