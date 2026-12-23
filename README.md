# 설원의 세계수 (Snow Tree Village)

혹한의 설원 한가운데, 마을을 데워 주는 거대한 **세계수(생명의 나무)**를 키우고 생존 마을을 발전시키는 2D 방치형·경영·소셜 웹 게임 및 Android 앱입니다.

## 주요 기능
- **세계수 성장 (Lv.1 새싹 → Lv.10 신목)**: 장작·물·태양 정수를 모아 바치면 나무의 크기·가지·잎·빛·꽃이 늘어나며 마을 온도가 올라갑니다.
- **자원 채집 & 시설 6종**: 벌목장(장작), 빙수 우물(물), 온실(식량), 화로(온도), 숙소(주민 정원), 채광터(광석/정수). 자동 생산(오프라인 보상 최대 8시간) + 직접 탭 채집을 지원합니다.
- **주민 배치 & 만족도**: 주민을 각 시설에 배치해 생산량을 조절하고, 온도와 식량을 유지해 만족도와 생산 보너스를 높입니다.
- **돌발 눈보라(블리자드)**: 일정 주기마다 기온이 급강하하며, 화로 출력 조절과 장작 투입으로 버텨 내면 태양 정수·장작·칭호 포인트를 획득합니다.
- **업적 & 칭호**: 업적 달성 시 닉네임 옆에 표시되는 칭호 배지를 얻습니다.
- **랭킹 & 마을 방문 & 방명록**: 전투력/세계수 레벨/받은 하트 기준 TOP 50 랭킹, 다른 유저(및 NPC 샘플 5개) 마을 방문, 하루 1회 온기 보내기(하트+장작 선물), 방명록(최대 80자, 비속어 필터, 15초 쿨타임, 하루 20개 제한, 주인 삭제, XSS escape)을 지원합니다.
- **무마찰 시작 & 동기화 코드**: 회원가입 없이 닉네임과 마을 이름만으로 즉시 시작하며, `STV-...` 동기화 코드로 다른 기기나 Android APK에서 이어할 수 있습니다.

## Cloudflare 무료 한도 보호 설계
- 자동 폴링(`setInterval` 기반 API 호출)을 일절 사용하지 않습니다.
- API는 사용자 동작 시에만 호출합니다(마을 동기화 30초 디바운스/수동 저장, 랭킹 탭 진입 1회, 마을 방문 1회, 하트·댓글 작성 1회).
- `GET /api/rankings` 응답에 `Cache-Control: public, s-maxage=60` 헤더를 적용하고, 프론트엔드에도 60초 `localStorage` 캐시를 적용했습니다.

## Cloudflare Pages + D1 설정 방법

### 1) D1 데이터베이스 생성
```bash
npx wrangler d1 create snow-tree-village-db
```
출력된 `database_id`를 `wrangler.toml`의 `database_id`에 입력합니다.

### 2) D1 바인딩 이름
- **Binding name**: `DB`
- **Database name**: `snow-tree-village-db`

Cloudflare Pages 대시보드(`Settings → Functions → D1 database bindings`) 또는 `wrangler.toml`에서 바인딩 이름을 반드시 **`DB`**로 연결하세요.

### 3) 초기 테이블 SQL (`schema.sql`)
```sql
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
```

적용 명령:
```bash
npx wrangler d1 execute snow-tree-village-db --remote --file=./schema.sql
```

### 4) 로컬 실행 및 배포
```bash
# 로컬 테스트 (D1 로컬 에뮬레이션)
npx wrangler d1 execute snow-tree-village-db --local --file=./schema.sql
npx wrangler pages dev public --d1 DB=snow-tree-village-db

# Cloudflare Pages 배포
npx wrangler pages deploy public --project-name snow-tree-village
```
