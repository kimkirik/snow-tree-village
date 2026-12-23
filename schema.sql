-- 설원의 세계수 (Snow Tree Village) Cloudflare D1 초기 테이블 스키마
-- 바인딩 이름: DB

CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  recovery_hash TEXT NOT NULL,
  nickname TEXT NOT NULL,
  village_name TEXT NOT NULL,
  intro TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  tree_level INTEGER NOT NULL DEFAULT 1,
  fac_total INTEGER NOT NULL DEFAULT 5,
  blizzards INTEGER NOT NULL DEFAULT 0,
  hearts INTEGER NOT NULL DEFAULT 0,
  power INTEGER NOT NULL DEFAULT 200,
  pending_gift_wood INTEGER NOT NULL DEFAULT 0,
  snapshot_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_players_power ON players(power DESC, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_players_tree ON players(tree_level DESC, power DESC);
CREATE INDEX IF NOT EXISTS idx_players_hearts ON players(hearts DESC, power DESC);

CREATE TABLE IF NOT EXISTS guestbook (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_id TEXT NOT NULL,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  text TEXT NOT NULL,
  day TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_guestbook_target ON guestbook(target_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_guestbook_author_day ON guestbook(author_id, day, created_at DESC);

CREATE TABLE IF NOT EXISTS hearts (
  from_id TEXT NOT NULL,
  to_id TEXT NOT NULL,
  day TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (from_id, to_id, day)
);
