import { json, optionsResponse, readBody, hashSecret, kstDay, NPC_IDS, hasBadWord, validPlayerId, validSecret, cleanText } from './_util.js';

export const onRequestOptions = () => optionsResponse();

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: '서버 DB(D1)가 아직 연결되지 않았어요.' }, 503);
  const b = await readBody(request);
  if (!b) return json({ error: '잘못된 요청이에요.' }, 400);

  const { fromId, secret, toId } = b;
  if (!validPlayerId(fromId) || !validSecret(secret)) return json({ error: '인증 정보가 올바르지 않아요.' }, 400);
  const isNpc = NPC_IDS.has(toId);
  if (!isNpc && !validPlayerId(toId)) return json({ error: '대상 마을이 올바르지 않아요.' }, 400);

  const text = cleanText(b.text, 80);
  if (!text) return json({ error: '댓글 내용을 입력해 주세요.' }, 400);
  if (hasBadWord(text)) return json({ error: '고운 말을 써 주세요. 비속어는 등록할 수 없어요.' }, 400);

  const sender = await env.DB.prepare('SELECT recovery_hash, nickname FROM players WHERE id = ?').bind(fromId).first();
  if (!sender || sender.recovery_hash !== (await hashSecret(fromId, secret))) {
    return json({ error: '먼저 마을을 저장한 뒤 다시 시도해 주세요.' }, 403);
  }

  if (!isNpc) {
    const target = await env.DB.prepare('SELECT id FROM players WHERE id = ?').bind(toId).first();
    if (!target) return json({ error: '대상 마을을 찾을 수 없어요.' }, 404);
  }

  const now = Date.now();
  const day = kstDay(now);

  // 쿨타임 15초 & 하루 최대 20개 제한
  const recent = await env.DB.prepare(
    'SELECT created_at FROM guestbook WHERE author_id = ? ORDER BY created_at DESC LIMIT 1'
  ).bind(fromId).first();
  if (recent && now - recent.created_at < 15000) {
    const wait = Math.ceil((15000 - (now - recent.created_at)) / 1000);
    return json({ error: `${wait}초 뒤에 다시 남길 수 있어요.` }, 429);
  }

  const daily = await env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM guestbook WHERE author_id = ? AND day = ?'
  ).bind(fromId, day).first();
  if (daily && Number(daily.cnt) >= 20) {
    return json({ error: '오늘은 방명록을 20개까지 남길 수 있어요.' }, 429);
  }

  const res = await env.DB.prepare(
    'INSERT INTO guestbook (target_id, author_id, author_name, text, day, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).bind(toId, fromId, sender.nickname, text, day, now).run();

  return json({
    ok: true,
    comment: {
      id: res.meta?.last_row_id || now,
      authorName: sender.nickname,
      text,
      createdAt: now,
    },
  });
}
