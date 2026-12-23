import { json, optionsResponse, readBody, hashSecret, kstDay, NPC_IDS, validPlayerId, validSecret } from './_util.js';

export const onRequestOptions = () => optionsResponse();

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: '서버 DB(D1)가 아직 연결되지 않았어요.' }, 503);
  const b = await readBody(request);
  if (!b) return json({ error: '잘못된 요청이에요.' }, 400);

  const { fromId, secret, toId } = b;
  if (!validPlayerId(fromId) || !validSecret(secret)) return json({ error: '인증 정보가 올바르지 않아요.' }, 400);
  const isNpc = NPC_IDS.has(toId);
  if (!isNpc && !validPlayerId(toId)) return json({ error: '대상 마을이 올바르지 않아요.' }, 400);
  if (fromId === toId) return json({ error: '내 마을에는 온기를 보낼 수 없어요.' }, 400);

  const sender = await env.DB.prepare('SELECT recovery_hash FROM players WHERE id = ?').bind(fromId).first();
  if (!sender || sender.recovery_hash !== (await hashSecret(fromId, secret))) {
    return json({ error: '먼저 마을을 저장한 뒤 다시 시도해 주세요.' }, 403);
  }

  if (!isNpc) {
    const target = await env.DB.prepare('SELECT id FROM players WHERE id = ?').bind(toId).first();
    if (!target) return json({ error: '대상 마을을 찾을 수 없어요.' }, 404);
  }

  const day = kstDay();
  const now = Date.now();
  try {
    await env.DB.prepare(
      'INSERT INTO hearts (from_id, to_id, day, created_at) VALUES (?, ?, ?, ?)'
    ).bind(fromId, toId, day, now).run();
  } catch {
    return json({ error: '오늘은 이미 이 마을에 온기를 보냈어요.' }, 409);
  }

  if (!isNpc) {
    await env.DB.prepare(
      'UPDATE players SET hearts = hearts + 1, power = power + 10, pending_gift_wood = pending_gift_wood + 25 WHERE id = ?'
    ).bind(toId).run();
  }

  return json({ ok: true, reward: 3, giftWood: 25 });
}
