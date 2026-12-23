import { json, optionsResponse, readBody, hashSecret, validPlayerId, validSecret } from './_util.js';

export const onRequestOptions = () => optionsResponse();

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: '서버 DB(D1)가 아직 연결되지 않았어요.' }, 503);
  const b = await readBody(request);
  if (!b) return json({ error: '잘못된 요청이에요.' }, 400);

  const { ownerId, secret, commentId } = b;
  if (!validPlayerId(ownerId) || !validSecret(secret)) return json({ error: '인증 정보가 올바르지 않아요.' }, 400);
  const cid = Number(commentId);
  if (!Number.isInteger(cid) || cid <= 0) return json({ error: '잘못된 댓글 번호예요.' }, 400);

  const owner = await env.DB.prepare('SELECT recovery_hash FROM players WHERE id = ?').bind(ownerId).first();
  if (!owner || owner.recovery_hash !== (await hashSecret(ownerId, secret))) {
    return json({ error: '권한이 없어요.' }, 403);
  }

  await env.DB.prepare('DELETE FROM guestbook WHERE id = ? AND target_id = ?').bind(cid, ownerId).run();
  return json({ ok: true });
}
