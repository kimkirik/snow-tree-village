import { json, optionsResponse } from './_util.js';

export const onRequestOptions = () => optionsResponse();

const ORDER_SQL = {
  power: 'power DESC, tree_level DESC, updated_at DESC',
  tree: 'tree_level DESC, power DESC, updated_at DESC',
  hearts: 'hearts DESC, power DESC, updated_at DESC',
};

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const sort = ORDER_SQL[url.searchParams.get('sort')] ? url.searchParams.get('sort') : 'power';

  if (!env.DB) {
    return json({ players: [], sort }, 200, { 'Cache-Control': 'public, s-maxage=60' });
  }

  const { results } = await env.DB.prepare(
    `SELECT id, nickname, village_name, title, tree_level, fac_total, blizzards, hearts, power
     FROM players
     ORDER BY ${ORDER_SQL[sort]}
     LIMIT 50`
  ).all();

  const players = (results || []).map((r) => ({
    id: r.id,
    nickname: r.nickname,
    villageName: r.village_name,
    title: r.title || '',
    tree: r.tree_level,
    facTotal: r.fac_total,
    blizzards: r.blizzards,
    hearts: r.hearts,
    power: r.power,
  }));

  return json(
    { players, sort, updatedAt: Date.now() },
    200,
    { 'Cache-Control': 'public, s-maxage=60' }
  );
}
