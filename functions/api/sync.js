import { json, optionsResponse, readBody, hashSecret, calcPower, hasBadWord, validPlayerId, validSecret, cleanText, clampInt } from './_util.js';

export const onRequestOptions = () => optionsResponse();

export async function onRequestPost({ request, env }) {
  if (!env.DB) return json({ error: '서버 DB(D1)가 아직 연결되지 않았어요.' }, 503);
  const b = await readBody(request);
  if (!b) return json({ error: '잘못된 요청 형식이에요.' }, 400);

  const playerId = b.playerId;
  const secret = b.secret;
  if (!validPlayerId(playerId) || !validSecret(secret)) {
    return json({ error: '유효하지 않은 플레이어 인증 정보예요.' }, 400);
  }

  const nickname = cleanText(b.nickname, 12);
  const villageName = cleanText(b.villageName, 12);
  const intro = cleanText(b.intro, 40);
  const title = cleanText(b.title, 20);
  if (nickname.length < 2 || villageName.length < 2) {
    return json({ error: '닉네임과 마을 이름은 2~12자여야 해요.' }, 400);
  }
  if (hasBadWord(nickname) || hasBadWord(villageName) || hasBadWord(intro)) {
    return json({ error: '닉네임이나 마을 소개에 사용할 수 없는 단어가 포함되어 있어요.' }, 400);
  }

  const tree = clampInt(b.tree, 1, 10, 1);
  const facTotal = clampInt(b.facTotal, 0, 120, 5);
  const blizzards = clampInt(b.blizzards, 0, 100000, 0);
  const lastSeenCommentAt = clampInt(b.lastSeenCommentAt, 0, Date.now() + 60000, 0);

  let snapJson = '{}';
  try {
    snapJson = JSON.stringify(b.snapshot || {});
    if (snapJson.length > 16000) return json({ error: '스냅샷 크기가 너무 커요.' }, 400);
  } catch {
    return json({ error: '스냅샷 직렬화에 실패했어요.' }, 400);
  }

  const rHash = await hashSecret(playerId, secret);
  const now = Date.now();

  const existing = await env.DB.prepare(
    'SELECT recovery_hash, hearts, pending_gift_wood FROM players WHERE id = ?'
  ).bind(playerId).first();

  let hearts = 0;
  let giftWood = 0;

  if (existing) {
    if (existing.recovery_hash !== rHash) {
      return json({ error: '동기화 인증 키가 일치하지 않아요.' }, 403);
    }
    hearts = existing.hearts || 0;
    giftWood = existing.pending_gift_wood || 0;
    const power = calcPower(tree, facTotal, blizzards, hearts);
    await env.DB.prepare(
      `UPDATE players
       SET nickname = ?, village_name = ?, intro = ?, title = ?,
           tree_level = ?, fac_total = ?, blizzards = ?, power = ?,
           pending_gift_wood = 0, snapshot_json = ?, updated_at = ?
       WHERE id = ?`
    ).bind(nickname, villageName, intro, title, tree, facTotal, blizzards, power, snapJson, now, playerId).run();
  } else {
    const power = calcPower(tree, facTotal, blizzards, 0);
    await env.DB.prepare(
      `INSERT INTO players (id, recovery_hash, nickname, village_name, intro, title, tree_level, fac_total, blizzards, hearts, power, pending_gift_wood, snapshot_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, ?, ?, ?)`
    ).bind(playerId, rHash, nickname, villageName, intro, title, tree, facTotal, blizzards, power, snapJson, now, now).run();
  }

  const unreadRow = await env.DB.prepare(
    'SELECT COUNT(*) AS cnt FROM guestbook WHERE target_id = ? AND created_at > ? AND author_id != ?'
  ).bind(playerId, lastSeenCommentAt, playerId).first();

  return json({
    ok: true,
    hearts,
    giftWood,
    newComments: unreadRow ? Number(unreadRow.cnt) : 0,
  });
}
