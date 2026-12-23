import { json, optionsResponse, readBody, hashSecret, validPlayerId, validSecret } from './_util.js';

export const onRequestOptions = () => optionsResponse();

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: '서버 DB(D1)가 아직 연결되지 않았어요.' }, 503);
  const b = await readBody(request);
  if (!b) return json({ error: '잘못된 요청이에요.' }, 400);

  const { playerId, secret } = b;
  if (!validPlayerId(playerId) || !validSecret(secret)) {
    return json({ error: '동기화 코드 형식이 올바르지 않아요.' }, 400);
  }

  const row = await env.DB.prepare(
    'SELECT recovery_hash, nickname, village_name, intro, title, hearts, snapshot_json FROM players WHERE id = ?'
  ).bind(playerId).first();

  if (!row) return json({ error: '해당 동기화 코드로 저장된 마을이 없어요.' }, 404);
  const rHash = await hashSecret(playerId, secret);
  if (row.recovery_hash !== rHash) return json({ error: '동기화 코드가 일치하지 않아요.' }, 403);

  let snapshot = {};
  try { snapshot = JSON.parse(row.snapshot_json || '{}'); } catch {}

  return json({
    ok: true,
    nickname: row.nickname,
    villageName: row.village_name,
    intro: row.intro,
    title: row.title,
    hearts: row.hearts || 0,
    snapshot,
  });
}
