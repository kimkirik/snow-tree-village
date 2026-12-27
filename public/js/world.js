// 설원의 세계수 v2.2 — 반실사 3D 카툰 스프라이트 + 2.5D 물리 모션 + 라벨 충돌 회피 엔진
import { ZONES, OUTER_ZONES, outerZoneCost, TREE_NAMES, CAMP_INFO, TREE_BUILD_SEC, WEAPONS, RAID_INTERVAL_MS, RAID_PHASES, treeCost, zoneCost, bagCapForLevel } from './data.js';
import { sfx } from './audio.js';
import { bakeSnowTile, bakePineSprites, bakeOreSprite, bakeGlowSprite, defringeImage } from './sprites.js';

const MAP_W = 660;
const MAP_H = 540;
const SEA_Y = 390;

const SPRITE_NAMES = [
  'snow_tile', 'sea_tile',
  'hero_sheet', 'hero_combat_sheet', 'hero_idle', 'hero_walk', 'hero_attack',
  'pine', 'worldtree',
  'bld_furnace', 'bld_market', 'bld_lumber', 'bld_kitchen', 'bld_housing', 'bld_mine',
  'bld_powerplant', 'bld_weapon_factory', 'bld_barracks', 'bld_turret_sheet',
  'animal_deer_sheet', 'animal_boar_sheet', 'pet_fox_sheet', 'pet_bear_sheet', 'pet_poodle_sheet',
  'animal_deer', 'animal_boar', 'pet_fox', 'pet_bear',
  'item_wood', 'item_meat', 'item_crop', 'item_fish', 'item_shell', 'item_gold', 'item_ore', 'item_essence',
  'ore_node', 'rock_snow', 'stump', 'greenhouse',
  'crop_sprout', 'crop_mid', 'crop_ripe',
  'crop_canola', 'crop_potato', 'crop_strawberry', 'crop_sweetpotato',
  'wpn_wood_spear', 'wpn_steel_axe', 'wpn_fire_arrow', 'wpn_frost_spear',
  'ice_fishing', 'shell_clam_sheet', 'shell_crab_sheet', 'sea_fish_sheet', 'shell_clam', 'shell_crab',
  'worker_sheet', 'worker', 'guard_sheet', 'militia_sheet', 'icon_sick',
  'snowman', 'lantern', 'ice_statue',
];

const LIGHT_PAL = {
  gold: { glow: '255,190,85', glow2: '255,130,45', leaf1: '#ffbe4d', leaf2: '#e67e28', leaf3: '#fff1ad', flower: '#ffe4ef' },
  emerald: { glow: '90,240,175', glow2: '45,185,135', leaf1: '#68e8a8', leaf2: '#2eb079', leaf3: '#d4ffea', flower: '#fff4b8' },
  glacier: { glow: '110,210,255', glow2: '60,150,245', leaf1: '#7dd4ff', leaf2: '#3f93e6', leaf3: '#e4f8ff', flower: '#ffffff' },
  sakura: { glow: '255,150,200', glow2: '235,95,160', leaf1: '#ff9ec8', leaf2: '#e05b98', leaf3: '#ffe6f2', flower: '#fff9cc' },
};

const CORE_SPRITES = [
  'snow_tile', 'sea_tile',
  'hero_sheet', 'hero_combat_sheet', 'hero_idle', 'hero_walk', 'hero_attack',
  'pine', 'worldtree',
  'bld_furnace', 'bld_market',
  'animal_deer_sheet', 'animal_deer', 'pet_poodle_sheet',
  'item_wood', 'item_meat', 'item_crop', 'item_fish', 'item_shell', 'item_gold', 'item_ore', 'item_essence',
];

const TIME_STATES = [
  { top: [195, 224, 255, 0.03], bot: [255, 244, 225, 0.02], night: 0.12, sunDx: 10 },
  { top: [145, 76, 130, 0.08], bot: [255, 138, 86, 0.07], night: 0.45, sunDx: 18 },
  { top: [12, 24, 68, 0.22], bot: [28, 46, 108, 0.12], night: 0.78, sunDx: -8 },
  { top: [56, 72, 136, 0.10], bot: [245, 178, 152, 0.07], night: 0.35, sunDx: -14 },
];

function lerp(a, b, k) { return a + (b - a) * k; }
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export class SnowWorld {
  constructor(canvas, hooks) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.hooks = hooks;
    this.w = 0; this.h = 0; this.dpr = 1; this.zoom = 1;
    this.vigGrad = null;
    this.fogGradCache = {};

    this.sprites = {};
    this.spriteCache = {};
    this.preloadSprites();
    this.rebuildCaches();

    this.cam = { x: 0, y: 40, shake: 0 };
    this.hitstop = 0;

    this.player = {
      x: 0, y: 275, vx: 0, vy: 0, dir: 1, walk: 0, speedRatio: 0, tilt: 0,
      actionT: 0, actionKind: 'axe', actionHitDone: false, actionTarget: null, swingCd: 0,
      squash: 0, blinkT: 2.5, blinking: 0, breath: 0, breathPuff: 0, dustAcc: 0,
      scarf: [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }],
      bag: [], stepAcc: 0,
    };

    this.keys = {};
    this.joy = { active: false, id: null, ox: 0, oy: 0, cx: 0, cy: 0, dx: 0, dy: 0, moved: false };
    this.moveTarget = null;
    this.tapGoal = null;
    this.pineGuideUntil = 0;
    this.rareEvent = null;
    this.nextEventAt = performance.now() + 18000;
    this.enemies = [];
    this.projectiles = [];
    this.raidActive = false;
    this.raidPhase = 0;
    this.raidGuard = 100;
    this.raidHitCd = 0;
    this.nextRaidAt = 0;
    this.starBonusGems = [];
    this.starBonusUntil = 0;
    this.fullMoon = false;
    this.fireBuffUntil = 0;
    this.iceBuffUntil = 0;
    this.dog = { x: -26, y: 272, dir: 1, phase: 0, moving: false, bag: [], cap: 6, msg: '', msgUntil: 0 };
    this.dropoffGuideUntil = 0;
    this.fullBagToastAt = 0;
    this.lastActionStatus = '';
    this.activePadZoneId = null;
    this.treePulse = 0;

    this.trees = [];
    this.animals = [];
    this.ores = [];
    this.rocks = [];
    this.plots = [];
    this.shells = [];
    this.piers = [{ x: -115, y: SEA_Y + 12 }, { x: 115, y: SEA_Y + 12 }];
    this.fishTimer = 0;
    this.fishingPier = null;

    this.drops = [];
    this.flying = [];
    this.particles = [];
    this.smoke = [];
    this.floaters = [];
    this.footprints = [];
    this.workers = [];
    this.pets = [];
    this.labels = [];
    this.snowLayers = [[], [], []];
    this.zoneDepositAcc = 0;
    this.sellAcc = 0;
    this.blizzardAlpha = 0;
    this.timePhase = 0.45;
    this.isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);

    this.initField();
    this.bindInput();
  }

  preloadSprites() {
    let corePending = CORE_SPRITES.length;
    this.hooks.onLoadingChange?.(true);
    const loadOne = (name, isCore) => {
      const img = new Image();
      img.decoding = 'async';
      const done = () => {
        if (isCore) {
          corePending--;
          if (corePending <= 0) {
            this.hooks.onLoadingChange?.(false);
            const lazy = SPRITE_NAMES.filter((n) => !CORE_SPRITES.includes(n));
            const runLazy = () => lazy.forEach((n) => loadOne(n, false));
            if (window.requestIdleCallback) requestIdleCallback(runLazy, { timeout: 600 });
            else setTimeout(runLazy, 350);
          }
        }
      };
      img.onload = () => {
        const processed = defringeImage(img);
        this.sprites[name] = processed;
        delete this.spriteCache[name];
        done();
      };
      img.onerror = () => { this.sprites[name] = null; done(); };
      img.src = `./sprites/${name}.webp`;
    };
    CORE_SPRITES.forEach((n) => loadOne(n, true));
  }

  // 표시 크기의 2배 고정 오프스크린 캐시 반환 (선명 + 60fps!)
  getScaledSprite(name, drawW, drawH) {
    const img = this.getSprite(name);
    if (!img) return null;
    const mult = 2.0;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const tw = Math.min(iw, Math.max(16, Math.round(drawW * mult)));
    const th = Math.min(ih, Math.max(16, Math.round(drawH * mult)));
    const key = `${name}:${tw}x${th}`;
    if (this.spriteCache[key]) return this.spriteCache[key];
    const c = document.createElement('canvas');
    c.width = tw; c.height = th;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, tw, th);
    this.spriteCache[key] = c;
    return c;
  }

  rebuildCaches() {
    this.spriteCache = {};
    this.heroFrames = {};
    this.workerFrames = {};
    this.textWidthCache = {};
    this.snowPatterns = {};
    this.seaPattern = null;
    this.pineSprites = bakePineSprites();
    this.oreSprite = bakeOreSprite();
    this.glowSprites = {
      gold: bakeGlowSprite('255,185,80'),
      emerald: bakeGlowSprite('90,240,175'),
      glacier: bakeGlowSprite('110,210,255'),
      sakura: bakeGlowSprite('255,150,200'),
      fire: bakeGlowSprite('255,135,55'),
    };
  }

  getSprite(name) {
    const img = this.sprites[name];
    if (!img) return null;
    const w = img.naturalWidth || img.width || 0;
    return img.complete !== false && w > 0 ? img : null;
  }

  // 시트 프레임을 한 번만 오프스크린 캔버스로 미리 슬라이스·축소 캐시 (매 프레임 2688×512 리샘플링 제거!)
  getSheetFrame(cache, keyName, cellW, cellH, idx, drawW, drawH) {
    const mult = 2.0;
    const tw = Math.max(16, Math.round(drawW * mult));
    const th = Math.max(16, Math.round(drawH * mult));
    const k = `${keyName}:${idx}:${tw}x${th}`;
    if (cache[k]) return cache[k];
    const sheet = this.getSprite(keyName);
    if (!sheet) return null;
    const c = document.createElement('canvas');
    c.width = tw; c.height = th;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(sheet, idx * cellW, 0, cellW, cellH, 0, 0, tw, th);
    cache[k] = c;
    return c;
  }

  getSnowPattern(theme) {
    const img = this.getSprite('snow_tile');
    if (img && (!this.snowPatterns[theme] || !this.snowPatterns[theme]._fromTile)) {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, 256, 256);
      const pat = this.ctx.createPattern(c, 'repeat');
      if (pat) { pat._fromTile = true; this.snowPatterns[theme] = pat; }
    }
    if (!this.snowPatterns[theme]) {
      const tile = bakeSnowTile(theme);
      this.snowPatterns[theme] = this.ctx.createPattern(tile, 'repeat');
    }
    return this.snowPatterns[theme];
  }

  getSeaPattern() {
    const img = this.getSprite('sea_tile');
    if (img && !this.seaPattern) {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const g = c.getContext('2d');
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, 256, 256);
      this.seaPattern = this.ctx.createPattern(c, 'repeat');
    }
    return this.seaPattern;
  }

  initField() {
    const r = rng(20261224);
    this.trees = [];
    for (let i = 0; i < 62; i++) {
      let x = (r() * 2 - 1) * (MAP_W - 60);
      let y = (r() * 2 - 1) * (MAP_H - 60);
      if (Math.hypot(x, y) < 275) {
        const a = Math.atan2(y, x) || r() * 6.28;
        const d = 295 + r() * 250;
        x = Math.cos(a) * d; y = Math.sin(a) * d * 0.85;
      }
      x = Math.max(-MAP_W + 45, Math.min(MAP_W - 45, x));
      y = Math.max(-MAP_H + 45, Math.min(MAP_H - 45, y));
      if (y > SEA_Y - 65) y = -Math.abs(y);
      if (x < -190 && x > -410 && y > 160 && y < 330) continue;
      if (this.trees.some((t) => Math.hypot(t.x - x, t.y - y) < 48)) continue;
      this.trees.push({
        x, y, hp: 3, maxHp: 3, scale: 0.88 + r() * 0.27,
        flip: r() < 0.5 ? -1 : 1,
        wobble: 0, dead: false, respawn: 0,
        variant: Math.floor(r() * 3), windPh: r() * 6.28,
      });
    }

    this.rocks = [];
    for (let i = 0; i < 16; i++) {
      const a = r() * 6.28, d = 240 + r() * 320;
      const rx = Math.max(-MAP_W + 50, Math.min(MAP_W - 50, Math.cos(a) * d));
      const ry = Math.max(-MAP_H + 50, Math.min(SEA_Y - 45, Math.sin(a) * d * 0.8));
      this.rocks.push({ x: rx, y: ry, s: 0.7 + r() * 0.65, ice: r() < 0.4 });
    }

    this.animals = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.3;
      const d = 310 + (i % 3) * 75;
      const kind = i % 3 === 0 ? 'boar' : 'deer';
      this.animals.push({
        kind, x: Math.cos(a) * d, y: Math.sin(a) * d * 0.82,
        tx: Math.cos(a) * d, ty: Math.sin(a) * d * 0.82,
        dir: 1, wait: 1 + r() * 2, phase: r() * 6.28, stepAcc: 0,
        hp: kind === 'boar' ? 4 : 3, maxHp: kind === 'boar' ? 4 : 3,
        wobble: 0, dead: false, respawn: 0,
      });
    }

    const oreSpots = [[-470, -340], [-360, -390], [380, -380], [490, -310], [-510, 260], [500, 280], [0, -430]];
    this.ores = oreSpots.map(([x, y]) => ({ x, y, hp: 4, maxHp: 4, wobble: 0, dead: false, respawn: 0 }));

    this.plots = [];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        this.plots.push({ x: -365 + col * 62, y: 215 + row * 56, stage: 2, grow: 0 });
      }
    }

    this.shells = [];
    for (let i = 0; i < 10; i++) {
      const sx = -450 + i * 100 + (i % 2 ? 15 : -10);
      if (Math.abs(sx) < 140 && Math.abs(sx) > 65) continue;
      this.shells.push({ x: sx, y: SEA_Y - 10 + (i % 3) * 9, alive: true, respawn: 0, kind: i % 2 ? 'clam' : 'crab' });
    }
    this.seaFish = [];
    for (let i = 0; i < 5; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      this.seaFish.push({
        x: -380 + i * 190,
        y: SEA_Y + 34 + (i % 3) * 32,
        dir,
        speed: 18 + (i % 3) * 7,
        phase: i * 1.4,
        scale: 0.85 + (i % 3) * 0.16,
      });
    }
  }

  bindInput() {
    window.addEventListener('keydown', (e) => { this.keys[e.code] = true; });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    this.c.addEventListener('pointerdown', (e) => {
      if (this.joy.active) return;
      this.c.setPointerCapture(e.pointerId);
      this.joy = { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, cx: e.clientX, cy: e.clientY, dx: 0, dy: 0, moved: false };
    });
    this.c.addEventListener('pointermove', (e) => {
      if (!this.joy.active || e.pointerId !== this.joy.id) return;
      const dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy;
      const len = Math.hypot(dx, dy), maxR = 54, cl = Math.min(len, maxR);
      if (len > 10) { this.joy.moved = true; this.moveTarget = null; this.tapGoal = null; }
      const nx = len > 4 ? dx / len : 0, ny = len > 4 ? dy / len : 0;
      this.joy.cx = this.joy.ox + nx * cl; this.joy.cy = this.joy.oy + ny * cl;
      this.joy.dx = len > 8 ? nx * (cl / maxR) : 0; this.joy.dy = len > 8 ? ny * (cl / maxR) : 0;
    });
    const endJoy = (e) => {
      if (this.joy.active && e.pointerId === this.joy.id) {
        if (!this.joy.moved) {
          const rect = this.c.getBoundingClientRect();
          const z = this.zoom || 1;
          const wx = this.cam.x + (e.clientX - rect.left - rect.width / 2) / z;
          const wy = this.cam.y + (e.clientY - rect.top - rect.height / 2) / z;
          const S = this.hooks.getState();
          const prevGoal = this.tapGoal;
          let picked = null;
          let bestD = 56;
          for (const tr of this.trees) {
            if (tr.dead) continue;
            const d = Math.hypot(tr.x - wx, (tr.y - 36) - wy);
            const dBase = Math.hypot(tr.x - wx, tr.y - wy);
            const md = Math.min(d, dBase);
            if (md < bestD) { bestD = md; picked = { type: 'tree', obj: tr, x: tr.x, y: tr.y, label: '소나무' }; }
          }
          if (this.enemies.length > 0) {
            let bestE = null, ed = 68;
            for (const en of this.enemies) {
              const dm = Math.hypot(en.x - wx, (en.y - 22) - wy);
              if (dm < ed) { ed = dm; bestE = en; }
            }
            if (bestE) {
              this.fishingPier = null;
              this.player.actionTarget = null;
              this.selectedWorker = null;
              this.tapGoal = { type: 'enemy', obj: bestE, x: bestE.x, y: bestE.y, label: bestE.name };
              this.moveTarget = { x: bestE.x, y: bestE.y + 10 };
              this.joy.active = false; this.joy.dx = 0; this.joy.dy = 0;
              return;
            }
          }
          // 주민 클릭/터치 시 작업 말풍선 표시 (평소에는 숨김!)
          if (!picked && Array.isArray(this.workers) && this.workers.length > 0) {
            let hitW = null, wdMin = 36;
            for (const w of this.workers) {
              const dw = Math.hypot(w.x - wx, (w.y - 26) - wy);
              if (dw < wdMin) { wdMin = dw; hitW = w; }
            }
            if (hitW) {
              this.selectedWorker = hitW;
              this.selectedWorkerUntil = performance.now() + 4500;
              this.joy.active = false; this.joy.dx = 0; this.joy.dy = 0;
              return;
            }
          }
          this.selectedWorker = null;
          if (this.rareEvent && Math.hypot(wx - this.rareEvent.x, wy - (this.rareEvent.y - 26)) < 78) {
            this.tapGoal = { type: 'event', obj: this.rareEvent, x: this.rareEvent.x, y: this.rareEvent.y, label: this.rareEvent.name };
            this.moveTarget = { x: this.rareEvent.x, y: this.rareEvent.y + 12 };
            this.rareEvent.wobble = 0.8;
            this.spawnParticles(this.rareEvent.x, this.rareEvent.y - 22, '#ffe066', 5, 70, 'spark');
            this.joy.active = false; this.joy.dx = 0; this.joy.dy = 0;
            return;
          }
          if (!picked) {
            let od = 50;
            for (const o of this.ores) {
              if (o.dead) continue;
              const d = Math.hypot(o.x - wx, o.y - wy);
              if (d < od) { od = d; picked = { type: 'ore', obj: o, x: o.x, y: o.y, label: '수정 광맥' }; }
            }
          }
          if (!picked) {
            let ad = 48;
            for (const a of this.animals) {
              if (a.dead) continue;
              const d = Math.hypot(a.x - wx, a.y - wy);
              if (d < ad) { ad = d; picked = { type: 'animal', obj: a, x: a.x, y: a.y, label: a.kind === 'boar' ? '멧돼지' : '순록' }; }
            }
          }
          if (prevGoal && (!picked || prevGoal.obj !== picked.obj)) {
            this.addFloater(this.player.x, this.player.y - 52, picked ? '목표 변경' : '채집 취소', '#bfe4ff');
          }
          if (picked && picked.type === 'tree' && S && this.player.bag.length >= this.bagCap(S)) {
            this.dropoffGuideUntil = performance.now() + 6500;
            this.tapGoal = null;
            this.moveTarget = null;
            this.hooks.onToast('등짐이 가득 찼어요! 나무→목재소 · 식량→식량창고 · 광석/골드→폐광 · 물품 교환→교역소를 이용하세요.', 'bad');
          } else if (picked) {
            this.tapGoal = picked;
            this.moveTarget = { x: picked.x, y: picked.y + 18 };
          } else {
            let campHit = null;
            if (Math.hypot(wx - 0, wy + 55) < 72 || Math.hypot(wx - 0, wy - 10) < 48) campHit = 'worldtree';
            if (!campHit) {
              for (const z of ZONES) {
                if (Math.hypot(wx - z.x, wy - (z.y - 25)) < 60) { campHit = z.id; break; }
              }
            }
            if (!campHit && Math.hypot(wx + 430, wy - 145) < 62) campHit = 'greenhouse';
            if (!campHit && this.piers.some((pr) => Math.hypot(wx - pr.x, wy - (pr.y + 10)) < 46)) campHit = 'fishing';
            if (campHit) {
              this.tapGoal = null;
              this.moveTarget = null;
              this.hooks.onCampClick?.(campHit);
              this.hooks.onCampMeet?.(campHit);
            } else {
              this.tapGoal = null;
              const limW = (S?.territoryTier || 0) >= 1 ? 960 : MAP_W;
              const limH = (S?.territoryTier || 0) >= 1 ? 740 : MAP_H;
              this.moveTarget = {
                x: Math.max(-limW + 24, Math.min(limW - 24, wx)),
                y: Math.max(-limH + 24, Math.min(SEA_Y + 34, wy)),
              };
            }
          }
        }
        this.joy.active = false; this.joy.dx = 0; this.joy.dy = 0;
      }
    };
    this.c.addEventListener('pointerup', endJoy);
    this.c.addEventListener('pointercancel', endJoy);

    // 캔버스 컨텍스트 손실·복구 핸들러
    this.c.addEventListener('contextlost', (e) => { e.preventDefault(); });
    this.c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
    const onRestore = () => {
      this.rebuildCaches();
      this.resize();
      this.draw(performance.now() / 1000, 0.016, {});
    };
    this.c.addEventListener('contextrestored', onRestore);
    this.c.addEventListener('webglcontextrestored', onRestore);
  }

  resize() {
    const r = this.c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(10, Math.round(r.width)), h = Math.max(10, Math.round(r.height));
    if (w !== this.w || h !== this.h || dpr !== this.dpr) {
      if (dpr !== this.dpr) this.spriteCache = {};
      this.w = w; this.h = h; this.dpr = dpr;
      this.zoom = w < 600 ? 0.8 : 1.0;
      this.c.width = w * dpr; this.c.height = h * dpr;
      this.fogGradCache = {};
      const vg = this.ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
      vg.addColorStop(0, 'rgba(200,225,255,0)');
      vg.addColorStop(1, 'rgba(175,212,255,0.45)');
      this.vigGrad = vg;
      const areaScale = Math.min(1.4, Math.max(0.55, (w * h) / (390 * 844)));
      const cfg = [
        { count: Math.round(24 * areaScale), rMin: 0.9, rMax: 1.5, vy: 20, alpha: 0.40 },
        { count: Math.round(20 * areaScale), rMin: 1.6, rMax: 2.5, vy: 40, alpha: 0.66 },
        { count: Math.round(11 * areaScale), rMin: 2.6, rMax: 3.8, vy: 68, alpha: 0.80 },
      ];
      this.snowLayers = cfg.map((cf) => Array.from({ length: cf.count }, () => ({
        x: Math.random() * w, y: Math.random() * h,
        r: cf.rMin + Math.random() * (cf.rMax - cf.rMin),
        vy: cf.vy * (0.8 + Math.random() * 0.4),
        vx: (Math.random() - 0.5) * 18,
        alpha: cf.alpha, ph: Math.random() * 6.28,
      })));
    }
  }

  bagCap(S) { return bagCapForLevel(S?.upg?.bag || 0); }
  moveSpeed(S) { return 172 + (S?.upg?.speed || 0) * 14; }
  axePower(S) { return 1 + (S?.upg?.axe || 0) * 0.45; }

  spawnParticles(x, y, color, count = 8, up = 75, shape = 'dot') {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, sp = 35 + Math.random() * 88;
      this.particles.push({
        x, y, z: 6 + Math.random() * 14,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: up + Math.random() * 75,
        r: 2 + Math.random() * 3.2, color, shape,
        rot: Math.random() * 6.28, vrot: (Math.random() - 0.5) * 14,
        life: 0.42 + Math.random() * 0.36, maxLife: 0.78,
      });
    }
  }

  addFloater(x, y, text, color = '#ffe599') {
    this.floaters.push({ x, y, text, color, life: 1.15, maxLife: 1.15 });
  }

  spawnDrop(x, y, type, count = 1) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, d = 16 + Math.random() * 26;
      this.drops.push({ type, x, y, tx: x + Math.cos(a) * d, ty: y + Math.sin(a) * d, z: 10, vz: 115 + Math.random() * 55, age: 0, magnet: false });
    }
  }

  spawnFlying(x, y, tx, ty, type, onArrive) {
    this.flying.push({ sx: x, sy: y, tx, ty, t: 0, dur: 0.34, type, onArrive });
  }

  getTimeAtmosphere() {
    const f = (this.timePhase % 1) * TIME_STATES.length;
    const i0 = Math.floor(f) % TIME_STATES.length;
    const i1 = (i0 + 1) % TIME_STATES.length;
    const k = f - Math.floor(f);
    const a = TIME_STATES[i0], b = TIME_STATES[i1];
    return {
      top: a.top.map((v, i) => lerp(v, b.top[i], k)),
      bot: a.bot.map((v, i) => lerp(v, b.bot[i], k)),
      night: lerp(a.night, b.night, k),
      sunDx: lerp(a.sunDx, b.sunDx, k),
    };
  }

  // ---------- 업데이트 루프 ----------
  update(dt, now, rt) {
    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      if (this.cam.shake > 0) this.cam.shake = Math.max(0, this.cam.shake - dt * 16);
      return;
    }

    this.timePhase = (this.timePhase + dt / 180) % 1;
    const visit = this.hooks.getVisit();
    const S = this.hooks.getState();

    if (!S) {
      this.cam.x = Math.sin(now / 6500) * 65;
      this.cam.y = 20 + Math.cos(now / 5200) * 35;
      this.syncPets(5);
      this.updatePets(dt);
      this.updateSmoke(dt, { fac: { furnace: 2, housing: 2 } });
      return;
    }

    const view = visit ? visit.v : S;
    const isVisit = !!visit;
    const p = this.player;

    let ix = this.joy.dx, iy = this.joy.dy;
    if (this.keys.KeyW || this.keys.ArrowUp) iy -= 1;
    if (this.keys.KeyS || this.keys.ArrowDown) iy += 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) ix -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) ix += 1;
    if (Math.hypot(ix, iy) > 0.05) {
      this.moveTarget = null;
      this.tapGoal = null;
    } else if (this.moveTarget && !isVisit) {
      const tx = this.tapGoal?.obj ? this.tapGoal.obj.x : this.moveTarget.x;
      const ty = this.tapGoal?.obj ? this.tapGoal.obj.y + 18 : this.moveTarget.y;
      const dx = tx - p.x, dy = ty - p.y;
      const d = Math.hypot(dx, dy);
      const stopD = this.tapGoal ? 42 : 14;
      if (d < stopD) this.moveTarget = null;
      else { ix = dx / d; iy = dy / d; }
    }
    const ilen = Math.hypot(ix, iy);
    if (ilen > 1) { ix /= ilen; iy /= ilen; }

    const spd = this.moveSpeed(S);
    const tvx = ix * spd, tvy = iy * spd;
    const accel = ilen > 0.05 ? 14 : 11;
    p.vx += (tvx - p.vx) * Math.min(1, dt * accel);
    p.vy += (tvy - p.vy) * Math.min(1, dt * accel);

    const limW = (S?.territoryTier || 0) >= 1 ? 960 : MAP_W;
    const limH = (S?.territoryTier || 0) >= 1 ? 740 : MAP_H;
    p.x = Math.max(-limW + 24, Math.min(limW - 24, p.x + p.vx * dt));
    const onPier = this.piers.some((pr) => Math.abs(p.x - pr.x) < 28);
    const maxY = onPier ? SEA_Y + 34 : SEA_Y + 6;
    p.y = Math.max(-limH + 24, Math.min(maxY, p.y + p.vy * dt));

    const td = Math.hypot(p.x, p.y);
    if (td < 36 && td > 0.01) { p.x = (p.x / td) * 36; p.y = (p.y / td) * 36; }

    const curSpd = Math.hypot(p.vx, p.vy);
    p.speedRatio = Math.min(1, curSpd / spd);
    if (curSpd > 14) {
      if (Math.abs(p.vx) > 8) p.dir = p.vx > 0 ? 1 : -1;
      p.walk += dt * (9 + p.speedRatio * 5);
      const wantTilt = (p.vx / spd) * 0.14;
      p.tilt += (wantTilt - p.tilt) * Math.min(1, dt * 12);
      p.stepAcc += dt;
      if (p.stepAcc > 0.14) {
        p.stepAcc = 0;
        if (this.footprints.length < 40) this.footprints.push({ x: p.x + (Math.random() - 0.5) * 6, y: p.y + 2, life: 4.5, r: 4.2 });
      }
      p.dustAcc += dt;
      if (p.dustAcc > 0.11 && p.speedRatio > 0.45) {
        p.dustAcc = 0;
        this.particles.push({
          x: p.x - p.dir * 6, y: p.y + 2, z: 2,
          vx: -p.vx * 0.25 + (Math.random() - 0.5) * 20, vy: -p.vy * 0.2 + (Math.random() - 0.5) * 14, vz: 25 + Math.random() * 20,
          r: 3 + Math.random() * 2.5, color: 'rgba(240,248,255,0.85)', shape: 'puff', rot: 0, vrot: 0, life: 0.35, maxLife: 0.35,
        });
      }
    } else {
      p.walk = 0;
      p.tilt *= Math.max(0, 1 - dt * 10);
    }

    p.breath += dt * 2.6;
    p.blinkT -= dt;
    if (p.blinkT <= 0) { p.blinking = 0.14; p.blinkT = 2.8 + Math.random() * 3.2; }
    if (p.blinking > 0) p.blinking = Math.max(0, p.blinking - dt);
    if (p.squash > 0) p.squash = Math.max(0, p.squash - dt * 6);

    p.breathPuff -= dt;
    if (p.breathPuff <= 0) {
      p.breathPuff = p.speedRatio > 0.4 ? 0.55 : 1.7;
      this.particles.push({
        x: p.x + p.dir * 8, y: p.y - 24, z: 4,
        vx: p.dir * 16 + (Math.random() - 0.5) * 6, vy: -8, vz: 18,
        r: 2.5, color: 'rgba(255,255,255,0.6)', shape: 'puff', rot: 0, vrot: 0, life: 0.65, maxLife: 0.65,
      });
    }

    let anchorX = p.x - p.dir * 6, anchorY = p.y - 21;
    const windX = this.blizzardAlpha * 18 + Math.sin(now / 380) * 3;
    for (let i = 0; i < p.scarf.length; i++) {
      const nd = p.scarf[i];
      const tx = anchorX - p.dir * 5.5 - p.vx * 0.025 + windX * 0.18;
      const ty = anchorY + 2.5 - p.vy * 0.015 + Math.sin(now / 220 + i * 1.4) * 1.6;
      nd.x += (tx - nd.x) * Math.min(1, dt * 16);
      nd.y += (ty - nd.y) * Math.min(1, dt * 16);
      anchorX = nd.x; anchorY = nd.y;
    }

    this.cam.x += (p.x - this.cam.x) * Math.min(1, dt * 7);
    this.cam.y += (p.y - this.cam.y) * Math.min(1, dt * 7);
    if (this.cam.shake > 0) this.cam.shake = Math.max(0, this.cam.shake - dt * 24);

    if (p.swingCd > 0) p.swingCd = Math.max(0, p.swingCd - dt);
    if (p.actionT > 0) {
      p.actionT += dt * 3.1;
      if (!p.actionHitDone && p.actionT >= 0.52) {
        p.actionHitDone = true;
        this.applyHarvestImpact(S);
      }
      if (p.actionT >= 1) { p.actionT = 0; p.actionTarget = null; }
    }

    if (!isVisit) {
      this.startHarvestIfNear(S);
      this.handleFarmAndSea(S, dt);
      this.handleDrops(S, dt);
      this.handleZones(S, dt);
      this.updateWorkers(S, dt, rt);
      this.updateBuildingTasks(S, now, dt);
      this.updateRareEvent(S, dt, now);
      this.updateRaid(S, dt, now);
      this.updateTerrainBuffsAndDog(S, dt, now);
      this.updateStarBonus(S, dt, now);
      if (this.treePulse > 0) this.treePulse = Math.max(0, this.treePulse - dt * 2.0);
      if (this.hooks.onCampMeet) {
        for (const [cid, cinfo] of Object.entries(CAMP_INFO)) {
          if (Math.hypot(p.x - cinfo.x, p.y - cinfo.y) < 88) {
            this.hooks.onCampMeet(cid);
          }
        }
      }
      let status = '';
      if (this.tapGoal) {
        if (this.tapGoal.obj?.dead) {
          this.tapGoal = null;
        } else {
          const obj = this.tapGoal.obj;
          const dist = Math.hypot(obj.x - p.x, obj.y - p.y);
          if (dist > 68) status = `${this.tapGoal.label}로 이동 중...`;
          else {
            const doneHits = Math.max(0, Math.round(obj.maxHp - obj.hp));
            const verb = this.tapGoal.type === 'tree' ? '벌목' : this.tapGoal.type === 'ore' ? '채광' : '사냥';
            status = `${this.tapGoal.label} ${verb} 중 (${doneHits}/${obj.maxHp})`;
          }
        }
      } else if (p.actionT > 0 && p.actionTarget?.obj) {
        const obj = p.actionTarget.obj;
        const doneHits = Math.max(0, Math.round(obj.maxHp - obj.hp));
        const verb = p.actionTarget.kind === 'tree' ? '소나무 벌목' : p.actionTarget.kind === 'ore' ? '광맥 채광' : '사냥';
        status = `${verb} 중 (${doneHits}/${obj.maxHp})`;
      }
      if (status !== this.lastActionStatus) {
        this.lastActionStatus = status;
        this.hooks.onActionStatus?.(status);
      }
    }

    for (const tr of this.trees) {
      if (tr.wobble > 0) tr.wobble = Math.max(0, tr.wobble - dt * 3.6);
      if (tr.dead) {
        tr.respawn -= dt;
        if (tr.respawn <= 0) { tr.dead = false; tr.hp = tr.maxHp; this.spawnParticles(tr.x, tr.y, '#9ef0b8', 7, 50); }
      }
    }
    for (const an of this.animals) {
      if (an.wobble > 0) an.wobble = Math.max(0, an.wobble - dt * 3.8);
      if (an.dead) {
        an.respawn -= dt;
        if (an.respawn <= 0) { an.dead = false; an.hp = an.maxHp; }
        continue;
      }
      if (an.wait > 0) an.wait -= dt;
      else {
        const dx = an.tx - an.x, dy = an.ty - an.y, d = Math.hypot(dx, dy);
        if (d < 8) {
          an.wait = 1.5 + Math.random() * 2.5;
          const ang = Math.random() * 6.28, dist = 60 + Math.random() * 90;
          an.tx = Math.max(-MAP_W + 50, Math.min(MAP_W - 50, an.x + Math.cos(ang) * dist));
          an.ty = Math.max(-MAP_H + 50, Math.min(SEA_Y - 50, an.y + Math.sin(ang) * dist));
          if (Math.hypot(an.tx, an.ty) < 260) { an.tx *= 1.4; an.ty *= 1.4; }
        } else {
          const sp = an.kind === 'boar' ? 42 : 52;
          an.x += (dx / d) * sp * dt; an.y += (dy / d) * sp * dt;
          an.dir = dx >= 0 ? 1 : -1; an.phase += dt * 9;
          an.stepAcc += dt;
          if (an.stepAcc > 0.28) { an.stepAcc = 0; if (this.footprints.length < 40) this.footprints.push({ x: an.x, y: an.y + 2, life: 3.5, r: 3 }); }
        }
      }
    }
    for (const o of this.ores) {
      if (o.wobble > 0) o.wobble = Math.max(0, o.wobble - dt * 3.8);
      if (o.dead) { o.respawn -= dt; if (o.respawn <= 0) { o.dead = false; o.hp = o.maxHp; } }
    }

    this.syncPets(view.tree || 1);
    this.updatePets(dt);
    this.updateSmoke(dt, view);

    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.t += dt / f.dur;
      if (f.t >= 1) { if (f.onArrive) f.onArrive(); this.flying.splice(i, 1); }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.rot += pt.vrot * dt;
      if (pt.shape === 'puff') { pt.z += pt.vz * dt; pt.r += dt * 4.5; }
      else {
        pt.z += pt.vz * dt; pt.vz -= 330 * dt;
        if (pt.z < 0) { pt.z = 0; pt.vz *= -0.32; pt.vx *= 0.6; pt.vy *= 0.6; }
      }
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.footprints.length - 1; i >= 0; i--) {
      this.footprints[i].life -= dt;
      if (this.footprints[i].life <= 0) this.footprints.splice(i, 1);
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      this.floaters[i].life -= dt; this.floaters[i].y -= dt * 34;
      if (this.floaters[i].life <= 0) this.floaters.splice(i, 1);
    }

    const wantBz = (!isVisit && rt.blizzard) ? 1 : 0;
    this.blizzardAlpha += (wantBz - this.blizzardAlpha) * Math.min(1, dt * 2);
  }

  updatePets(dt) {
    for (const pt of this.pets) {
      if (pt.wait > 0) pt.wait -= dt;
      else {
        const dx = pt.tx - pt.x, dy = pt.ty - pt.y, d = Math.hypot(dx, dy);
        if (d < 8) {
          pt.wait = 1.4 + Math.random() * 2;
          const a = Math.random() * 6.28, rad = 60 + Math.random() * 125;
          pt.tx = Math.cos(a) * rad; pt.ty = Math.sin(a) * rad;
        } else {
          const sp = pt.kind === 'fox' ? 72 : 44;
          pt.x += (dx / d) * sp * dt; pt.y += (dy / d) * sp * dt;
          pt.dir = dx >= 0 ? 1 : -1; pt.phase += dt * 11;
        }
      }
    }
  }

  updateSmoke(dt, view) {
    if (Math.random() < dt * 4.5 && (view.fac?.furnace || 0) > 0) {
      const fz = ZONES[0];
      this.smoke.push({ x: fz.x + (Math.random() - 0.5) * 10, y: fz.y - 95, r: 5 + Math.random() * 3, life: 1.4 });
    }
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const s = this.smoke[i];
      s.life -= dt * 0.65; s.y -= dt * 20; s.x += dt * (8 + this.blizzardAlpha * 55); s.r += dt * 5;
      if (s.life <= 0) this.smoke.splice(i, 1);
    }
  }

  startHarvestIfNear(S) {
    const p = this.player;
    if (p.actionT > 0 || p.swingCd > 0) return;
    let best = null, bestD = 64, kind = '';
    if (this.tapGoal?.obj && !this.tapGoal.obj.dead) {
      const d = Math.hypot(this.tapGoal.obj.x - p.x, this.tapGoal.obj.y - p.y);
      if (d < 72) {
        best = this.tapGoal.obj;
        kind = this.tapGoal.type;
      }
    }
    if (!best) {
      for (const t of this.trees) { if (!t.dead) { const d = Math.hypot(t.x - p.x, t.y - p.y); if (d < bestD) { bestD = d; best = t; kind = 'tree'; } } }
      const meatCount = p.bag.filter((x) => x === 'meat').length;
      const allowAutoHunt = this.tapGoal?.type !== 'tree' && meatCount < Math.floor(this.bagCap(S) / 2);
      if (allowAutoHunt) {
        for (const a of this.animals) { if (!a.dead) { const d = Math.hypot(a.x - p.x, a.y - p.y); if (d < bestD + 8) { bestD = d; best = a; kind = 'animal'; } } }
      }
      for (const o of this.ores) { if (!o.dead) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < bestD) { bestD = d; best = o; kind = 'ore'; } } }
    }
    if (!best) return;
    p.dir = best.x >= p.x ? 1 : -1;
    p.actionT = 0.01;
    p.actionHitDone = false;
    p.actionKind = kind === 'ore' ? 'pick' : kind === 'animal' ? 'spear' : 'axe';
    p.actionTarget = { obj: best, kind };
    p.swingCd = 0.38;
    void S;
  }

  applyHarvestImpact(S) {
    const p = this.player, tgt = p.actionTarget;
    if (!tgt || !tgt.obj || tgt.obj.dead) return;
    const { obj: best, kind } = tgt;
    const dmg = this.axePower(S);
    const manualFocus = this.tapGoal?.obj === best ? 1.35 : 1.0;
    const critChance = Math.min(0.45, 0.14 + (S.upg?.axe || 0) * 0.015);
    const isCrit = Math.random() < critChance;
    const hitDmg = Math.round(dmg * manualFocus * (isCrit ? 1.8 : 1));
    const mult = isCrit ? 2 : 1;
    best.hp -= hitDmg; best.wobble = isCrit ? 1.45 : 1; p.squash = isCrit ? 1.3 : 1;
    this.hitstop = isCrit ? 0.068 : 0.048;
    this.cam.shake = Math.max(this.cam.shake, isCrit ? 5.8 : 3.2);
    if (isCrit) {
      this.spawnParticles(best.x, best.y - 30, '#ffe066', 14, 155, 'spark');
      this.addFloater(best.x, best.y - 68, '★ 크리티컬! ×2', '#ffd84d');
    }

    if (kind === 'tree') {
      sfx.chop();
      const prevHp = best.hp + hitDmg;
      this.spawnParticles(best.x, best.y - 24, '#d99a5b', 7, 92, 'chip');
      this.spawnParticles(best.x, best.y - 36, '#f4f9ff', 6, 75, 'dot');
      if (best.hp <= 0) {
        const dropAmt = Math.max(1, Math.round(prevHp)) * mult;
        best.dead = true; best.respawn = 12; sfx.timber(); this.cam.shake = 4.5;
        if (this.tapGoal?.obj === best) this.tapGoal = null;
        this.spawnParticles(best.x, best.y - 28, '#3d8267', 14, 115, 'chip');
        this.spawnDrop(best.x, best.y, 'wood', dropAmt);
        this.addFloater(best.x, best.y - 54, `+${dropAmt} 통나무${isCrit ? ' (크리!)' : ' (완료!)'}`, '#f2c480');
        S.stats.treesChopped = (S.stats.treesChopped || 0) + 1;
        this.hooks.onAch();
      } else {
        this.spawnDrop(best.x, best.y, 'wood', mult);
        this.addFloater(best.x, best.y - 46, `+${mult} 목재${isCrit ? ' ★' : ''}`, '#ffe599');
      }
    } else if (kind === 'animal') {
      sfx.hunt();
      this.spawnParticles(best.x, best.y - 16, '#ff8a7a', 8, 85, 'dot');
      this.spawnParticles(best.x, best.y - 16, '#ffe082', 5, 95, 'spark');
      if (best.hp <= 0) {
        best.dead = true; best.respawn = 16; this.cam.shake = 4.5;
        const cnt = (best.kind === 'boar' ? 4 : 3) * mult;
        this.spawnDrop(best.x, best.y, 'meat', cnt);
        this.addFloater(best.x, best.y - 42, `+${cnt} 고기${isCrit ? ' ★' : ''}`, '#ff9486');
        S.stats.hunted = (S.stats.hunted || 0) + 1;
        this.hooks.onAch();
      }
    } else if (kind === 'ore') {
      p.combatPoseIdx = 0; p.combatPoseT = 0.4;
      sfx.mine();
      this.spawnParticles(best.x, best.y - 14, '#a8ecff', 8, 95, 'spark');
      this.spawnParticles(best.x, best.y - 14, '#ffe478', 5, 105, 'spark');
      if (best.hp <= 0) {
        best.dead = true; best.respawn = 20; this.cam.shake = 4.5;
        this.spawnDrop(best.x, best.y, 'ore', 2 * mult);
        this.spawnDrop(best.x, best.y, 'essence', mult);
        this.addFloater(best.x, best.y - 42, `+${2 * mult} 광석 · +${mult} 정수${isCrit ? ' ★' : ''}`, '#b8ecff');
      }
    }
  }

  highlightNearestPine(sec = 5) {
    this.pineGuideUntil = performance.now() + sec * 1000;
  }

  nearestPine() {
    const p = this.player;
    let best = null, bd = 99999;
    for (const tr of this.trees) {
      if (tr.dead) continue;
      const d = Math.hypot(tr.x - p.x, tr.y - p.y);
      if (d < bd) { bd = d; best = tr; }
    }
    return best;
  }

  handleDrops(S, dt) {
    const p = this.player, cap = this.bagCap(S);
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      if (d.z > 0 || d.vz > 0) {
        d.x += (d.tx - d.x) * Math.min(1, dt * 8); d.y += (d.ty - d.y) * Math.min(1, dt * 8);
        d.z += d.vz * dt; d.vz -= 420 * dt;
        if (d.z <= 0) { d.z = 0; d.vz = 0; }
      }
      const dist = Math.hypot(p.x - d.x, p.y - d.y);
      const meatLimit = Math.max(2, Math.floor(cap / 2));
      const meatInBag = d.type === 'meat' ? p.bag.filter((x) => x === 'meat').length : 0;
      const meatOverflowToVillage = d.type === 'meat' && meatInBag >= meatLimit;
      const canDogCarry = this.dog && S.pet?.enabled !== false && (this.dog.bag?.length || 0) < (this.dog.cap || 6) && d.type !== 'essence';
      const canCarry = d.type === 'essence' || meatOverflowToVillage || p.bag.length < cap || canDogCarry;
      if (!canCarry && d.age > 0.25 && dist < 44 && performance.now() - this.fullBagToastAt > 3000) {
        this.fullBagToastAt = performance.now();
        this.dropoffGuideUntil = performance.now() + 6500;
        sfx.bagFull();
        this.hooks.onToast('등짐이 가득 찼어요! 나무→목재소 · 식량→식량창고 · 광석/골드→폐광 · 물품 교환→교역소를 이용하세요.', 'bad');
      }
      if (d.age > 0.16 && dist < 88 && canCarry) d.magnet = true;
      else if (!canCarry) d.magnet = false;
      if (d.magnet) {
        const dx = p.x - d.x, dy = p.y - d.y, len = Math.max(1, Math.hypot(dx, dy));
        d.x += (dx / len) * 400 * dt; d.y += (dy / len) * 400 * dt;
        if (len < 16) {
          if (d.type !== 'essence' && !meatOverflowToVillage && p.bag.length >= cap) {
            if (this.dog && S.pet?.enabled !== false && (this.dog.bag?.length || 0) < (this.dog.cap || 6)) {
              this.dog.bag.push(d.type);
              S.res[d.type] = (S.res[d.type] || 0) + 1;
              if (S.pet) S.pet.bag = [...this.dog.bag];
              sfx.pop();
              this.addFloater(this.dog.x, this.dog.y - 44, `+1 (리치 등짐!)`, '#ffe599');
              this.drops.splice(i, 1); this.hooks.onHUD();
              continue;
            }
            d.magnet = false; continue;
          }
          sfx.pop();
          if (d.type === 'essence') { S.res.essence += 1; this.addFloater(p.x, p.y - 54, '+1 태양 정수', '#ffe066'); }
          else if (meatOverflowToVillage) {
            S.res.meat = (S.res.meat || 0) + 1;
            this.addFloater(p.x, p.y - 54, '+1 고기 (마을 창고)', '#ff9486');
          } else {
            if (p.bag.length >= cap) { d.magnet = false; continue; }
            p.bag.push(d.type); S.res[d.type] = (S.res[d.type] || 0) + 1; S.bag = [...p.bag];
            if (d.type === 'wood') {
              sfx.woodGain();
              this.addFloater(p.x, p.y - 58, '+1 목재', '#ffe599');
              this.hooks.onResChange?.('wood', 1, '소나무 벌목');
            }
          }
          this.drops.splice(i, 1); this.hooks.onHUD();
        }
      }
    }
  }

  handleZones(S, dt) {
    const p = this.player;
    this.sellAcc = Math.max(0, this.sellAcc - dt);
    this.zoneDepositAcc = Math.max(0, this.zoneDepositAcc - dt);

    const mkt = ZONES.find((z) => z.id === 'market');
    const sellX = mkt.x, sellY = mkt.y + 44;
    if (Math.hypot(p.x - sellX, p.y - sellY) < 42 && p.bag.length > 0 && this.sellAcc <= 0) {
      const idx = p.bag.findIndex((t) => ['wood', 'meat', 'crop', 'fish', 'shell', 'ore'].includes(t));
      if (idx >= 0) {
        const item = p.bag.splice(idx, 1)[0];
        S.bag = [...p.bag];
        if (S.res[item] > 0) S.res[item]--;
        const lv = S.fac.market || 0;
        const baseP = { wood: 5, crop: 8, meat: 10, ore: 12, fish: 14, shell: 16 }[item] || 5;
        const price = baseP + lv * 2;
        this.sellAcc = 0.085; sfx.throwItem();
        this.spawnFlying(p.x, p.y - 36, mkt.x, mkt.y - 24, item, () => {
          S.res.gold += price; S.stats.goldEarned = (S.stats.goldEarned || 0) + price;
          sfx.coin(); this.spawnParticles(mkt.x, mkt.y - 24, '#ffd84d', 4, 60, 'spark');
          this.addFloater(mkt.x, mkt.y - 44, `+${price}G`, '#ffd84d');
          this.hooks.onHUD(); this.hooks.onAch();
        });
      }
    }

    // 자원별 전용 보관/납품: 나무 → 목재소, 식량(고기·작물·생선·조개) → 식량창고, 광석 → 폐광 (플레이어 + 리치 등짐 함께 납품!)
    const dropRoutes = [
      { id: 'lumber', types: ['wood'], label: '목재소 보관!' },
      { id: 'kitchen', types: ['meat', 'crop', 'fish', 'shell'], label: '식량창고 보관!' },
      { id: 'mine', types: ['ore'], label: '폐광 입고!' },
    ];
    if (this.zoneDepositAcc <= 0 && (p.bag.length > 0 || (this.dog?.bag?.length || 0) > 0)) {
      for (const route of dropRoutes) {
        const dz = ZONES.find((z) => z.id === route.id);
        if (!dz) continue;
        if (Math.hypot(p.x - dz.x, p.y - (dz.y + 22)) < 68) {
          const hasPItem = p.bag.some((t) => route.types.includes(t));
          const hasDItem = (this.dog?.bag || []).some((t) => route.types.includes(t));
          if (!hasPItem && !hasDItem) continue;
          if ((S.fac[route.id] || 0) <= 0) {
            const nowMs = performance.now();
            if (nowMs - (this._unbuiltDropToastAt || 0) > 4000) {
              this._unbuiltDropToastAt = nowMs;
              this.hooks.onToast?.(`먼저 ${dz.name}을(를) 건설해야 보관할 수 있어요!`, 'bad');
            }
            continue;
          }
          const idx = p.bag.findIndex((t) => route.types.includes(t));
          if (idx >= 0) {
            const item = p.bag.splice(idx, 1)[0];
            S.bag = [...p.bag];
            this.zoneDepositAcc = 0.1;
            sfx.throwItem();
            this.spawnFlying(p.x, p.y - 36, dz.x, dz.y - 20, item, () => {
              this.spawnParticles(dz.x, dz.y - 22, dz.color, 4, 52, 'spark');
              this.addFloater(dz.x, dz.y - 48, route.label, '#bfe8ff');
              this.hooks.onHUD();
            });
            break;
          }
          const dIdx = (this.dog?.bag || []).findIndex((t) => route.types.includes(t));
          if (dIdx >= 0) {
            const item = this.dog.bag.splice(dIdx, 1)[0];
            if (S.pet) S.pet.bag = [...this.dog.bag];
            this.zoneDepositAcc = 0.1;
            sfx.throwItem();
            this.spawnFlying(this.dog.x, this.dog.y - 24, dz.x, dz.y - 20, item, () => {
              this.spawnParticles(dz.x, dz.y - 22, dz.color, 4, 52, 'spark');
              this.addFloater(dz.x, dz.y - 48, `리치 ${route.label}`, '#ffd89c');
              this.hooks.onHUD();
            });
            break;
          }
        }
      }
    }

    let nearPadZone = null;
    let nearNextLv = 0;
    let nearCost = null;

    if (S.tree < 20 && Math.hypot(p.x - 0, p.y - 46) < 44) {
      const cost = treeCost(S.tree);
      const prog = S.treeProg || {};
      const rem = {};
      let totNeed = 0, curDone = 0, addNow = 0;
      for (const [k, v] of Object.entries(cost)) {
        if (v <= 0) continue;
        totNeed += v;
        const done = Math.min(v, prog[k] || 0);
        curDone += done;
        const left = Math.max(0, v - done);
        if (left > 0) {
          rem[k] = left;
          addNow += Math.min(left, Math.floor(S.res[k] || 0));
        }
      }
      const curPct = Math.round((curDone / Math.max(1, totNeed)) * 100);
      const nextPct = Math.round(((curDone + addNow) / Math.max(1, totNeed)) * 100);
      nearPadZone = {
        id: 'worldtree', name: '세계수', color: '#ffd84d',
        treePreview: { curPct, nextPct, deltaPct: nextPct - curPct, addNow },
      };
      nearNextLv = S.tree + 1;
      nearCost = rem;
    } else {
      const maxLv = Math.min(15, S.tree * 2 + 1);
      for (const z of ZONES) {
        const padX = z.x, padY = z.y + (z.id === 'market' ? -44 : 44);
        if (Math.hypot(p.x - padX, p.y - padY) < 40) {
          const lv = S.fac[z.id] || 0;
          if (lv < maxLv) {
            nearPadZone = z;
            nearNextLv = lv + 1;
            nearCost = zoneCost(z.id, lv);
            break;
          }
        }
      }
    }

    if (nearPadZone) {
      if (this.activePadZoneId !== nearPadZone.id) {
        this.activePadZoneId = nearPadZone.id;
        this.hooks.onZonePrompt?.(nearPadZone, nearNextLv, nearCost);
      }
    } else if (this.activePadZoneId) {
      this.activePadZoneId = null;
      this.hooks.onZonePrompt?.(null);
    }
  }

  updateBuildingTasks(S, now, dt) {
    if (!S || !S.buildingTasks) return;
    for (const [id, task] of Object.entries(S.buildingTasks)) {
      if (!task) { delete S.buildingTasks[id]; continue; }
      const elapsed = now - task.startedAt;
      if (Math.random() < dt * 6) {
        const isTree = id === 'worldtree';
        const z = isTree ? { x: 0, y: 0, color: '#ffe066' } : ZONES.find((item) => item.id === id);
        if (z) {
          this.spawnParticles(z.x + (Math.random() - 0.5) * 44, z.y - 26, isTree ? '#ffe066' : '#f2ede0', 1, 48, isTree ? 'spark' : 'puff');
        }
      }
      if (elapsed >= task.durationMs) {
        delete S.buildingTasks[id];
        if (id === 'worldtree') {
          S.tree = task.targetLv;
          S.treeProg = {};
          this.treePulse = 1.0;
          const bonusGold = 50 + S.tree * 30;
          const bonusEss = 6 + S.tree * 3;
          S.res.gold += bonusGold;
          S.res.essence += bonusEss;
          S.titlePoints = (S.titlePoints || 0) + 10;
          sfx.levelUp();
          this.cam.shake = 6.5;
          this.spawnFireworks(0, -80);
          setTimeout(() => this.spawnFireworks(-90, -110), 260);
          setTimeout(() => this.spawnFireworks(90, -110), 520);
          this.addFloater(0, -112, `세계수 Lv.${S.tree} ${TREE_NAMES[S.tree]}!`, '#ffd84d');
          this.hooks.onTreeLevelUp?.(S.tree, bonusGold, bonusEss);
          this.hooks.onToast(`세계수 Lv.${S.tree} (${TREE_NAMES[S.tree]}) 성장 완료! (+${bonusGold.toLocaleString('ko-KR')}G · 정수 +${bonusEss})`, 'good');
        } else {
          const z = ZONES.find((item) => item.id === id);
          S.fac[id] = task.targetLv;
          if (S.zoneProg) S.zoneProg[id] = {};
          sfx.upgrade();
          this.cam.shake = 4.5;
          if (z) {
            this.spawnParticles(z.x, z.y - 30, z.color, 24, 135, 'spark');
            this.addFloater(z.x, z.y - 68, `${z.name} Lv.${S.fac[id]} 완공!`, '#9ef5c0');
          }
          this.hooks.onToast(`${task.name} Lv.${task.targetLv} 완공되었어요!`, 'good');
        }
        this.hooks.onAch();
        this.hooks.onSyncDirty();
        this.hooks.onHUD();
      }
    }
  }

  confirmTreeUpgrade(S) {
    if (!S || S.tree >= 20) return false;
    if (!S.buildingTasks) S.buildingTasks = {};
    if (S.buildingTasks.worldtree) {
      this.hooks.onToast('세계수가 지금 성장 중이에요! 완료될 때까지 기다려 주세요.', 'bad');
      return false;
    }
    const cost = treeCost(S.tree);
    if (!S.treeProg) S.treeProg = {};
    const prog = S.treeProg;
    let totNeed = 0, curDone = 0;
    const toSpend = {};
    for (const [k, v] of Object.entries(cost)) {
      if (v <= 0) continue;
      totNeed += v;
      const done = Math.min(v, prog[k] || 0);
      curDone += done;
      const left = Math.max(0, v - done);
      const avail = Math.min(left, Math.floor(S.res[k] || 0));
      if (avail > 0) toSpend[k] = avail;
    }
    const alreadyDone = Object.entries(cost).every(([k, v]) => v <= 0 || (prog[k] || 0) >= v);
    if (!Object.keys(toSpend).length && !alreadyDone) return false;

    const p = this.player;
    const spentParts = [];
    let added = 0;
    for (const [k, v] of Object.entries(toSpend)) {
      S.res[k] -= v;
      prog[k] = (prog[k] || 0) + v;
      added += v;
      for (let c = 0; c < v; c++) { const bi = p.bag.indexOf(k); if (bi >= 0) p.bag.splice(bi, 1); }
      spentParts.push(`${k === 'wood' ? '목재' : k === 'meat' ? '고기' : k === 'gold' ? '골드' : '정수'} -${v}`);
      if (k === 'wood' && v > 0) this.hooks.onResChange?.('wood', -v, `세계수 Lv.${S.tree + 1} 성장`);
    }
    S.bag = [...p.bag];
    this.treePulse = 1.0;

    const curPct = Math.round((curDone / Math.max(1, totNeed)) * 100);
    const nextPct = Math.min(100, Math.round(((curDone + added) / Math.max(1, totNeed)) * 100));
    const allDone = Object.entries(cost).every(([k, v]) => v <= 0 || (prog[k] || 0) >= v);

    if (allDone) {
      const baseSec = TREE_BUILD_SEC[S.tree] || 15;
      const durSec = Math.max(4, Math.round(baseSec * Math.pow(0.9, S.upg?.workers || 0)));
      S.buildingTasks.worldtree = { id: 'worldtree', name: '세계수', targetLv: S.tree + 1, startedAt: Date.now(), durationMs: durSec * 1000 };
      sfx.upgrade();
      this.spawnParticles(0, -55, '#ffe066', 18, 120, 'spark');
      this.addFloater(0, -104, `세계수 Lv.${S.tree + 1} 성장 공사 중!`, '#ffd84d');
      const detail = spentParts.length ? ` · ${spentParts.join(' · ')}` : '';
      this.hooks.onToast(`세계수 Lv.${S.tree + 1} 성장을 시작했어요! (${durSec}초 후 완료${detail})`, 'good');
    } else {
      sfx.upgrade();
      this.spawnParticles(0, -55, '#ffe066', 14, 110, 'spark');
      this.addFloater(0, -96, `성장 ${curPct}% → ${nextPct}%`, '#ffe066');
      this.hooks.onToast(`세계수에 바쳤어요 (${spentParts.join(' · ')}) · 게이지 ${curPct}% → ${nextPct}%`, 'good');
    }
    this.hooks.onHUD();
    return true;
  }

  confirmZoneBuild(S, zoneId) {
    const z = ZONES.find((item) => item.id === zoneId);
    if (!z || !S) return false;
    if (!S.buildingTasks) S.buildingTasks = {};
    if (S.buildingTasks[zoneId]) {
      this.hooks.onToast(`${z.name}은(는) 지금 공사 중이에요! 완료 후 강화할 수 있어요.`, 'bad');
      return false;
    }
    const lv = S.fac[z.id] || 0;
    const maxLv = Math.min(15, S.tree * 2 + 1);
    if (lv >= maxLv) return false;
    const cost = zoneCost(z.id, lv);
    const lacking = Object.entries(cost).find(([k, v]) => Math.floor(S.res[k] || 0) < v);
    if (lacking) return false;

    const p = this.player;
    for (const [k, v] of Object.entries(cost)) {
      S.res[k] -= v;
      for (let c = 0; c < v; c++) { const bi = p.bag.indexOf(k); if (bi >= 0) p.bag.splice(bi, 1); }
      if (k === 'wood' && v > 0) this.hooks.onResChange?.('wood', -v, `${z.name} Lv.${lv + 1} 공사 시작`);
    }
    S.bag = [...p.bag];
    const durSec = Math.max(4, Math.round((5 + lv * 3) * Math.pow(0.9, S.upg?.workers || 0)));
    S.buildingTasks[zoneId] = { id: zoneId, name: z.name, targetLv: lv + 1, startedAt: Date.now(), durationMs: durSec * 1000 };
    sfx.chop();
    this.spawnParticles(z.x, z.y - 26, '#ffe599', 14, 95, 'spark');
    this.addFloater(z.x, z.y - 62, `${z.name} 공사 시작!`, '#ffe599');
    this.hooks.onToast(`${z.name} Lv.${lv + 1} 공사를 시작했어요! (${durSec}초 후 완공 · 완료 전 추가 바치기 불가)`, 'good');
    this.hooks.onHUD();
    return true;
  }

  handleFarmAndSea(S, dt) {
    const p = this.player, cap = this.bagCap(S);
    for (const pl of this.plots) {
      if (pl.stage === 1) {
        pl.grow += dt;
        if (pl.grow >= 7.5) { pl.stage = 2; pl.grow = 0; this.spawnParticles(pl.x, pl.y - 8, '#ffe066', 6, 55, 'spark'); }
      }
      if (Math.hypot(p.x - pl.x, p.y - pl.y) < 30) {
        if (pl.stage === 0) { pl.stage = 1; pl.grow = 0; sfx.pop(); this.addFloater(pl.x, pl.y - 18, '씨앗 심기!', '#9ef0a8'); }
        else if (pl.stage === 2) {
          pl.stage = 1; pl.grow = 0; p.squash = 0.8;
          sfx.chop(); this.spawnParticles(pl.x, pl.y - 10, '#ffd859', 10, 85, 'chip');
          this.spawnDrop(pl.x, pl.y, 'crop', 3);
          this.addFloater(pl.x, pl.y - 22, '+3 작물', '#a8f084');
          S.stats.harvested = (S.stats.harvested || 0) + 1; this.hooks.onAch();
        }
      }
    }

    for (const sh of this.shells) {
      if (!sh.alive) { sh.respawn -= dt; if (sh.respawn <= 0) sh.alive = true; continue; }
      if (Math.hypot(p.x - sh.x, p.y - sh.y) < 34 && p.bag.length < cap) {
        sh.alive = false; sh.respawn = 13; p.squash = 0.85;
        sfx.pop(); this.spawnParticles(sh.x, sh.y, '#9ce0ff', 10, 75, 'dot');
        this.spawnDrop(sh.x, sh.y, 'shell', 2);
        this.addFloater(sh.x, sh.y - 20, '+2 조개', '#ffc2e2');
        S.stats.seaCaught = (S.stats.seaCaught || 0) + 1; this.hooks.onAch();
      }
    }

    const nearPier = this.piers.find((pr) => Math.hypot(p.x - pr.x, p.y - (pr.y + 18)) < 36);
    if (nearPier && p.bag.length < cap) {
      this.fishingPier = nearPier; this.fishTimer += dt;
      if (this.fishTimer >= 2.2) {
        this.fishTimer = 0; p.squash = 0.9;
        sfx.pop(); this.spawnParticles(nearPier.x, nearPier.y + 52, '#a8e6ff', 14, 100, 'dot');
        if (this.fullMoon && Math.random() < 0.45) {
          const isPearl = Math.random() < 0.45;
          this.spawnDrop(nearPier.x, nearPier.y + 22, isPearl ? 'shell' : 'fish', 2);
          const bonusG = Math.round((isPearl ? 18 : 16) * 2.5);
          S.res.gold = (S.res.gold || 0) + bonusG;
          this.addFloater(nearPier.x, nearPier.y - 18, isPearl ? `🌕 진주 조개! +${bonusG}G` : `🌕 빙어 왕! +${bonusG}G`, '#ffe599');
          this.hooks.onToast?.(`🌕 보름달 대물 낚시! ${isPearl ? '진주 조개' : '빙어 왕'} 획득 (+${bonusG}G)`, 'good');
        } else {
          this.spawnDrop(nearPier.x, nearPier.y + 22, 'fish', 2);
          this.addFloater(nearPier.x, nearPier.y - 18, '월척! 생선 +2', '#7cd4ff');
        }
        S.stats.seaCaught = (S.stats.seaCaught || 0) + 1; this.hooks.onAch();
      }
    } else { this.fishingPier = null; this.fishTimer = 0; }
  }

  updateWorkers(S, dt, rt) {
    const hasLanterns = (S.style?.decor || []).includes('lanterns');
    const spdMul = rt?.coldPenalty ? (hasLanterns ? 0.6 : 0.5) : 1.0;
    const want = (S.upg?.workers || 0) + Math.floor((S.fac.lumber || 0) / 2) + Math.floor((S.fac.housing || 0) / 2);
    const capped = Math.min(8, want);
    while (this.workers.length < capped) {
      const a = Math.random() * 6.28;
      this.workers.push({
        x: Math.cos(a) * 90, y: Math.sin(a) * 90, dir: 1, walk: 0, stepAcc: 0,
        moving: false, frameIdx: 0,
        hp: 100, maxHp: 100, downTimer: 0, wobble: 0,
        state: 'seek', target: null, carry: null, timer: 0,
        coat: ['#e06353', '#528ad4', '#5db373', '#d9a03d', '#946fd4'][this.workers.length % 5],
      });
    }
    for (const w of this.workers) {
      if (typeof w.hp !== 'number') { w.hp = 100; w.maxHp = 100; w.downTimer = 0; w.wobble = 0; }
      if (w.wobble > 0) w.wobble = Math.max(0, w.wobble - dt * 4);
      if (w.downTimer > 0) {
        w.downTimer -= dt;
        w.moving = false;
        if (w.downTimer <= 0) {
          w.downTimer = 0;
          w.hp = w.maxHp;
          this.spawnParticles(w.x, w.y - 20, '#7de89c', 10, 75, 'spark');
          this.addFloater(w.x, w.y - 52, '주민 부활!', '#7de89c');
        }
        continue;
      }
      w.moving = false;
      if (w.state === 'seek') {
        const pool = [...this.trees.filter((t) => !t.dead), ...this.animals.filter((a) => !a.dead)];
        if (pool.length) { w.target = pool[Math.floor(Math.random() * pool.length)]; w.state = 'go'; }
      } else if (w.state === 'go') {
        if (!w.target || w.target.dead) { w.state = 'seek'; continue; }
        const dx = w.target.x - w.x, dy = w.target.y - w.y, d = Math.hypot(dx, dy);
        if (d < 34) { w.state = 'work'; w.timer = 1.2; }
        else {
          w.moving = true;
          w.x += (dx / d) * 92 * spdMul * dt; w.y += (dy / d) * 92 * spdMul * dt; w.dir = dx >= 0 ? 1 : -1; w.walk += dt * 8 * spdMul;
          w.stepAcc += dt * spdMul; if (w.stepAcc > 0.25) { w.stepAcc = 0; if (this.footprints.length < 40) this.footprints.push({ x: w.x, y: w.y + 2, life: 3.0, r: 3 }); }
        }
      } else if (w.state === 'work') {
        w.timer -= dt * spdMul;
        if (w.timer <= 0) { w.carry = w.target?.kind ? 'meat' : 'wood'; w.state = 'return'; }
      } else if (w.state === 'return') {
        const dx = 0 - w.x, dy = 80 - w.y, d = Math.hypot(dx, dy);
        if (d < 36) {
          S.res[w.carry] = (S.res[w.carry] || 0) + 1;
          this.addFloater(w.x, w.y - 26, `+1 (주민 채집)`, w.carry === 'meat' ? '#ff8a7a' : '#e5a35c');
          w.carry = null; w.state = 'seek'; this.hooks.onHUD();
        } else {
          w.moving = true;
          w.x += (dx / d) * 92 * spdMul * dt; w.y += (dy / d) * 92 * spdMul * dt; w.dir = dx >= 0 ? 1 : -1; w.walk += dt * 8 * spdMul;
        }
      }
      w.frameIdx = w.moving ? 1 + (Math.floor(w.walk * 0.72) % 4) : 0;
    }
  }

  syncPets(treeLv) {
    if (treeLv >= 2 && !this.pets.some((p) => p.kind === 'fox')) this.pets.push({ kind: 'fox', x: -70, y: 60, tx: 70, ty: 80, dir: 1, wait: 1, phase: 0 });
    if (treeLv >= 5 && !this.pets.some((p) => p.kind === 'bear')) this.pets.push({ kind: 'bear', x: 85, y: 50, tx: -80, ty: 90, dir: -1, wait: 1, phase: 0 });
  }

  // ---------- 2.5D 풀스크린 렌더링 ----------
  draw(t, dt, rt) {
    this.resize();
    const { ctx, w: W, h: H, dpr } = this;
    const visit = this.hooks.getVisit();
    const S = this.hooks.getState();
    const demo = !S;
    const view = visit ? visit.v : (S || { tree: 5, fac: { furnace: 2, market: 2, lumber: 2, kitchen: 2, housing: 2, mine: 1 }, style: { sky: 'aurora', light: 'gold', decor: ['snowman', 'lanterns'] } });
    const style = view.style || { sky: 'aurora', light: 'gold', decor: [] };
    const lp = LIGHT_PAL[style.light] || LIGHT_PAL.gold;
    const decor = style.decor || [];
    const atm = this.getTimeAtmosphere();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 선명도(medium) + 60fps 최적화 균형
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    this.labels = [];

    const z = this.zoom || 1;
    const sx = (Math.random() - 0.5) * this.cam.shake;
    const sy = (Math.random() - 0.5) * this.cam.shake;
    const ox = Math.round(W / 2 - this.cam.x * z + sx);
    const oy = Math.round(H / 2 - this.cam.y * z + sy);
    const halfVW = W / (2 * z) + 170;
    const halfVH = H / (2 * z) + 190;
    const inView = (wx, wy, pad = 0) => Math.abs(wx - this.cam.x) <= halfVW + pad && Math.abs(wy - this.cam.y) <= halfVH + pad;

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(z, z);
    const pat = this.getSnowPattern(style.sky || 'aurora');
    ctx.fillStyle = pat || '#dce8fa';
    ctx.fillRect(this.cam.x - halfVW, this.cam.y - halfVH, halfVW * 2, halfVH * 2);

    this.drawGround(ctx, view, lp, t);
    this.drawFarmAndSea(ctx, t);

    for (const fp of this.footprints) {
      if (!inView(fp.x, fp.y)) continue;
      ctx.fillStyle = `rgba(98, 128, 178, ${Math.min(0.36, fp.life * 0.1)})`;
      ctx.beginPath(); ctx.ellipse(fp.x, fp.y, fp.r, fp.r * 0.6, 0, 0, 6.29); ctx.fill();
    }

    if (!visit && !demo) this.drawPads(ctx, S, t);
    if (this.moveTarget && !visit && !demo) {
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 225, 255, 0.75)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(this.moveTarget.x, this.moveTarget.y, 16, 10, 0, 0, 6.29); ctx.stroke();
      ctx.restore();
    }
    if (!visit && !demo) this.drawGuideMarker(ctx, t);
    for (const d of this.drops) if (inView(d.x, d.y)) this.drawItemIcon(ctx, d.x, d.y - d.z, d.type, 1.0);

    const drawList = [];
    drawList.push({ y: 0, fn: () => this.drawWorldTree(ctx, view.tree || 1, lp, t, atm) });
    for (const zn of ZONES) {
      if (!inView(zn.x, zn.y, 80)) continue;
      const lv = (view.fac && view.fac[zn.id]) || 0;
      drawList.push({ y: zn.y, fn: () => this.drawZoneBuilding(ctx, zn, lv, t, atm) });
    }
    if ((view.territoryTier || 0) >= 1) {
      for (const oz of OUTER_ZONES) {
        if (!inView(oz.x, oz.y, 110)) continue;
        const lv = (view.outerFac && view.outerFac[oz.id]) || 0;
        drawList.push({ y: oz.y, fn: () => this.drawZoneBuilding(ctx, oz, lv, t, atm) });
      }
      if ((view.outerFac?.barracks || 0) > 0 && !visit && !demo) {
        const gAng = t * 0.55;
        const gx = 560 + Math.cos(gAng) * 78;
        const gy = 150 + Math.sin(gAng) * 44;
        const gDir = -Math.sin(gAng) >= 0 ? 1 : -1;
        drawList.push({ y: gy, fn: () => {
          const gsp = this.getSprite('guard_sheet');
          this.drawShadow(ctx, gx, gy + 2, 13, 5.5, atm);
          ctx.save(); ctx.translate(gx, gy - Math.abs(Math.sin(t * 7)) * 2.5); ctx.scale(gDir, 1);
          if (gsp) {
            const gh = 54, gw = gh * ((gsp.naturalWidth || gsp.width) / Math.max(1, (gsp.naturalHeight || gsp.height)));
            ctx.drawImage(gsp, -gw / 2, -gh + 4, gw, gh);
          } else {
            ctx.fillStyle = '#3b5998'; roundRect(ctx, -8, -22, 16, 20, 5); ctx.fill();
          }
          ctx.restore();
        }});
      }
    }
    for (const rk of this.rocks) if (inView(rk.x, rk.y)) drawList.push({ y: rk.y, fn: () => this.drawRock(ctx, rk, atm) });
    for (const tr of this.trees) {
      if (!inView(tr.x, tr.y, 40)) continue;
      if (!tr.dead) drawList.push({ y: tr.y, fn: () => this.drawPine(ctx, tr, t, atm) });
      else drawList.push({ y: tr.y, fn: () => this.drawStump(ctx, tr, atm) });
    }
    if (inView(-430, 185, 80)) drawList.push({ y: 185, fn: () => this.drawGreenhouse(ctx, -430, 185, atm) });
    for (const an of this.animals) if (!an.dead && inView(an.x, an.y)) drawList.push({ y: an.y, fn: () => this.drawAnimal(ctx, an, atm) });
    for (const o of this.ores) if (!o.dead && inView(o.x, o.y)) drawList.push({ y: o.y, fn: () => this.drawOre(ctx, o, t, atm) });
    if (decor.includes('snowman')) drawList.push({ y: 40, fn: () => this.drawSnowman(ctx, -95, 40, atm) });
    if (decor.includes('ice_statue')) drawList.push({ y: 40, fn: () => this.drawIceStatue(ctx, 95, 40, t, atm) });
    if (decor.includes('lanterns')) {
      for (const [lx, ly] of [[-120, -40], [120, -40], [-120, 140], [120, 140]]) {
        drawList.push({ y: ly, fn: () => this.drawLantern(ctx, lx, ly, t, atm) });
      }
    }
    if (!visit && !demo) for (const w of this.workers) drawList.push({ y: w.y, fn: () => this.drawWorker(ctx, w, atm) });
    for (const pt of this.pets) drawList.push({ y: pt.y, fn: () => this.drawPet(ctx, pt, atm) });
    if (this.rareEvent && !visit && !demo) drawList.push({ y: this.rareEvent.y, fn: () => this.drawRareEvent(ctx, this.rareEvent, t, atm) });
    if (!visit && !demo) for (const gm of this.starBonusGems) drawList.push({ y: gm.y, fn: () => this.drawStarGem(ctx, gm, t) });
    if (!visit && !demo && S?.pet?.enabled !== false) drawList.push({ y: this.dog.y, fn: () => this.drawDog(ctx, S, t, atm) });
    if (!visit && !demo) for (const en of this.enemies) drawList.push({ y: en.y, fn: () => this.drawEnemy(ctx, en, t, atm) });
    if (!demo) drawList.push({ y: this.player.y, fn: () => this.drawPlayer(ctx, S, visit, atm) });

    drawList.sort((a, b) => a.y - b.y);
    for (const it of drawList) it.fn();
    this.drawProjectiles(ctx);

    for (const sm of this.smoke) {
      ctx.fillStyle = `rgba(232, 238, 252, ${Math.max(0, sm.life * 0.25)})`;
      ctx.beginPath(); ctx.arc(sm.x, sm.y, sm.r, 0, 6.29); ctx.fill();
    }

    for (const f of this.flying) {
      const k = f.t;
      const x = f.sx + (f.tx - f.sx) * k;
      const y = f.sy + (f.ty - f.sy) * k - Math.sin(k * Math.PI) * 62;
      this.drawItemIcon(ctx, x, y, f.type, 0.96);
    }

    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.translate(pt.x, pt.y - pt.z); ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;
      if (pt.shape === 'chip') ctx.fillRect(-pt.r, -pt.r * 0.55, pt.r * 2, pt.r * 1.1);
      else if (pt.shape === 'spark') {
        ctx.beginPath(); ctx.moveTo(0, -pt.r * 1.5); ctx.lineTo(pt.r * 0.6, 0); ctx.lineTo(0, pt.r * 1.5); ctx.lineTo(-pt.r * 0.6, 0); ctx.closePath(); ctx.fill();
      } else { ctx.beginPath(); ctx.arc(0, 0, pt.r, 0, 6.29); ctx.fill(); }
      ctx.restore();
    }

    // 가산 합성 빛 번짐 (스프라이트가 뿌옇게 날아가지 않도록 은은하게 절제 · lowFx 시 생략)
    const lowFx = !!S?.lowFx;
    if (!lowFx) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glowBoost = 0.45 + atm.night * 0.45;
      const tGlow = this.glowSprites[style.light] || this.glowSprites.gold;
      const tR = (155 + (view.tree || 1) * 14) * (0.95 + 0.05 * Math.sin(t * 2.2));
      ctx.globalAlpha = 0.16 * glowBoost;
      ctx.drawImage(tGlow, -tR, -35 - tR, tR * 2, tR * 2);

      if ((view.fac?.furnace || 0) > 0) {
        const fz = ZONES[0];
        const fR = (80 + (view.fac.furnace || 1) * 5) * (0.92 + 0.08 * Math.sin(t * 7));
        ctx.globalAlpha = 0.22 * glowBoost;
        ctx.drawImage(this.glowSprites.fire, fz.x - fR, fz.y - 24 - fR, fR * 2, fR * 2);
      }
      if (decor.includes('lanterns')) {
        ctx.globalAlpha = 0.18 * glowBoost;
        for (const [lx, ly] of [[-120, -40], [120, -40], [-120, 140], [120, 140]]) {
          ctx.drawImage(this.glowSprites.gold, lx - 48, ly - 32 - 48, 96, 96);
        }
      }
      ctx.restore();
    }

    // 라벨 충돌 회피 및 렌더링 (세계수 > 화로 > 건물 > 패드)
    this.drawResolvedLabels(ctx, ox, oy, demo);

    // 떠오르는 숫자/텍스트 팝업
    ctx.textAlign = 'center'; ctx.font = '800 14px system-ui, sans-serif';
    for (const fl of this.floaters) {
      const k = fl.life / fl.maxLife;
      const sc = k > 0.8 ? 1 + (1 - k) * 1.4 : 1;
      ctx.save(); ctx.translate(fl.x, fl.y); ctx.scale(sc, sc);
      ctx.globalAlpha = Math.min(1, k * 1.5);
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(12,18,40,0.85)'; ctx.strokeText(fl.text, 0, 0);
      ctx.fillStyle = fl.color; ctx.fillText(fl.text, 0, 0);
      ctx.restore();
    }
    ctx.restore();

    // 맑은 날씨에는 뿌연 전체 화면 안개를 생략해 모든 이미지의 선명도·대비를 100% 유지!
    if (this.blizzardAlpha > 0.05) {
      ctx.fillStyle = `rgba(180, 210, 245, ${(0.12 * this.blizzardAlpha).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }

    // 3겹 원근 눈 내림 (객체 풀 재사용 + 알파 0.80 이하 · lowFx 시 1겹만 렌더)
    const bz = this.blizzardAlpha;
    const flakeCol = style.sky === 'blossom' && bz < 0.3 ? '#ffe0f0' : '#ffffff';
    const maxLayers = lowFx ? 1 : this.snowLayers.length;
    for (let li = 0; li < maxLayers; li++) {
      const layer = this.snowLayers[li], windMult = 0.7 + li * 0.45;
      ctx.fillStyle = flakeCol;
      for (const f of layer) {
        f.y += f.vy * (1 + bz * 2.4) * dt;
        f.x += (f.vx + bz * 300 * windMult + Math.sin(t * (1.2 + li * 0.4) + f.ph) * 14) * dt;
        if (f.y > H + 8) { f.y = -8; f.x = Math.random() * W; }
        if (f.x > W + 12) f.x = -12;
        if (f.x < -12) f.x = W + 12;
        ctx.globalAlpha = f.alpha;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.29); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    if (bz > 0.02) {
      ctx.strokeStyle = `rgba(240, 248, 255, ${0.28 * bz})`; ctx.lineWidth = 1.4;
      for (let i = 0; i < 20; i++) {
        const x = ((i * 97 + t * 920) % (W + 180)) - 90, y = (i * 53 + t * 240) % H;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 75, y + 14); ctx.stroke();
      }
      if (this.vigGrad) {
        ctx.globalAlpha = Math.min(1, bz);
        ctx.fillStyle = this.vigGrad;
        ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
    }

    // 가상 조이스틱 또는 하단 튜토리얼 알약 (measureText + 두 줄 줄바꿈 + 터치 구분)
    if (this.joy.active && !demo) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.48)'; ctx.lineWidth = 2.5;
      ctx.fillStyle = 'rgba(12,20,46,0.34)';
      ctx.beginPath(); ctx.arc(this.joy.ox, this.joy.oy, 52, 0, 6.29); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,222,135,0.88)';
      ctx.beginPath(); ctx.arc(this.joy.cx, this.joy.cy, 22, 0, 6.29); ctx.fill();
      ctx.restore();
    } else if (!visit && !demo && S.tutDone && (S.stats?.treesChopped || 0) < 3) {
      this.drawTutorialPill(ctx, W, H);
    }
    void rt;
  }

  drawGuideMarker(ctx, t) {
    let tgt = this.hooks.getGuideTarget ? this.hooks.getGuideTarget() : null;
    if (!tgt && this.tapGoal?.obj && !this.tapGoal.obj.dead) {
      tgt = { x: this.tapGoal.obj.x, y: this.tapGoal.obj.y, r: 34, color: '#6ee7ff' };
    }
    const S = this.hooks.getState();
    if (!tgt && ((S && this.player.bag.length >= this.bagCap(S)) || performance.now() < this.dropoffGuideUntil)) {
      const mkt = ZONES.find((z) => z.id === 'market');
      if (mkt) tgt = { x: mkt.x, y: mkt.y + 44, r: 38, color: '#63df98', label: '교역소 내려놓기!' };
    }
    if (!tgt && performance.now() < this.pineGuideUntil) {
      const np = this.nearestPine();
      if (np) tgt = { x: np.x, y: np.y, r: 34 };
    }
    if (!tgt) return;
    if (tgt.kind === 'pine') {
      const np = this.nearestPine();
      if (!np) return;
      tgt = { x: np.x, y: np.y, r: 34 };
    }
    const pulse = 1 + 0.14 * Math.sin(t * 6);
    const bob = Math.sin(t * 6) * 6;
    const col = tgt.color || '#ffd84d';
    ctx.save();
    ctx.strokeStyle = col; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.ellipse(tgt.x, tgt.y + 4, (tgt.r || 32) * pulse, (tgt.r || 32) * 0.65 * pulse, 0, 0, 6.29); ctx.stroke();
    const ay = tgt.y - 44 + bob;
    ctx.fillStyle = col; ctx.strokeStyle = '#281304'; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(tgt.x, ay + 16); ctx.lineTo(tgt.x - 11, ay); ctx.lineTo(tgt.x - 4, ay);
    ctx.lineTo(tgt.x - 4, ay - 14); ctx.lineTo(tgt.x + 4, ay - 14); ctx.lineTo(tgt.x + 4, ay); ctx.lineTo(tgt.x + 11, ay);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (tgt.label) {
      ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,16,38,0.9)'; ctx.strokeText(tgt.label, tgt.x, ay - 22);
      ctx.fillStyle = col; ctx.fillText(tgt.label, tgt.x, ay - 22);
    }
    ctx.restore();
  }

  drawTutorialPill(ctx, W, H) {
    const msg = this.isTouch
      ? '소나무를 눌러 이동·벌목하세요! (드래그 이동도 가능)'
      : '소나무를 눌러 이동·벌목하세요! (드래그·WASD 가능)';
    ctx.save();
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const maxW = W - 40;
    const tw = ctx.measureText(msg).width + 28;
    let lines = [msg];
    let boxW = tw;
    if (tw > maxW) {
      const mid = Math.floor(msg.length / 2);
      const sp = msg.indexOf(' ', mid - 3);
      const splitAt = sp > 0 ? sp : mid;
      lines = [msg.slice(0, splitAt).trim(), msg.slice(splitAt).trim()];
      boxW = Math.min(maxW, Math.max(ctx.measureText(lines[0]).width, ctx.measureText(lines[1]).width) + 28);
    }
    const lineH = 18;
    const boxH = lines.length * lineH + 14;
    const y0 = H - 134 - boxH;
    ctx.fillStyle = 'rgba(12, 20, 48, 0.82)';
    roundRect(ctx, W / 2 - boxW / 2, y0, boxW, boxH, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(185, 212, 255, 0.25)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#fff3cf';
    lines.forEach((ln, idx) => ctx.fillText(ln, W / 2, y0 + 19 + idx * lineH));
    ctx.restore();
  }

  // 라벨 등록 (우선순위: 4=세계수, 3=화로, 2=건물, 1=패드)
  queueLabel(x, y, title, sub, prio, color = '#ffe599') {
    this.labels.push({ x, y, title, sub, prio, color });
  }

  drawResolvedLabels(ctx, ox, oy, demo) {
    if (!this.labels.length) return;
    ctx.save();
    ctx.textAlign = 'center';
    // 우선순위 내림차순 정렬
    const sorted = [...this.labels].sort((a, b) => b.prio - a.prio);
    const placed = [];
    const p = this.player;

    for (const lb of sorted) {
      if (!this.textWidthCache) this.textWidthCache = {};
      const k1 = `t:${lb.title}`;
      let w1 = this.textWidthCache[k1];
      if (w1 === undefined) { ctx.font = '800 11px system-ui, sans-serif'; w1 = this.textWidthCache[k1] = ctx.measureText(lb.title).width; }
      let w2 = 0;
      if (lb.sub) {
        const k2 = `s:${lb.sub}`;
        w2 = this.textWidthCache[k2];
        if (w2 === undefined) { ctx.font = '700 10px system-ui, sans-serif'; w2 = this.textWidthCache[k2] = ctx.measureText(lb.sub).width; }
      }
      const bw = Math.max(w1, w2) + 16;
      const bh = lb.sub ? 34 : 20;
      let lx = lb.x, ly = lb.y;

      // 플레이어가 라벨 위에 서면 16px 위로 밀고 투명도 조절
      let alpha = 1;
      if (!demo && Math.abs(p.x - lx) < bw * 0.65 && Math.abs((p.y - 36) - ly) < 36) {
        ly -= 16;
        alpha = 0.55;
      }

      // 기존 배치된 라벨과 겹치면 14px씩 위로 밀어 충돌 회피 (최대 2회, 여전히 겹치면 숨김)
      const overlaps = (cy) => placed.some((r) => Math.abs(lx - r.x) < (bw + r.w) * 0.52 && Math.abs(cy - r.y) < (bh + r.h) * 0.52);
      if (overlaps(ly)) {
        if (!overlaps(ly - 15)) ly -= 15;
        else if (!overlaps(ly + 15)) ly += 15;
        else continue;
      }
      placed.push({ x: lx, y: ly, w: bw, h: bh });

      // 상단 HUD 영역(화면 위 140px)에 걸리면 알파 0.25
      const screenY = ly + oy;
      if (screenY < 140) alpha = Math.min(alpha, 0.25);

      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(12, 20, 46, 0.72)';
      roundRect(ctx, lx - bw / 2, ly - bh / 2, bw, bh, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(185, 212, 255, 0.2)'; ctx.lineWidth = 1; ctx.stroke();

      if (lb.sub) {
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(lb.title, lx, ly - 4);
        ctx.font = '700 10px system-ui, sans-serif';
        ctx.fillStyle = lb.color;
        ctx.fillText(lb.sub, lx, ly + 13);
      } else {
        ctx.font = '800 11px system-ui, sans-serif';
        ctx.fillStyle = lb.color;
        ctx.fillText(lb.title, lx, ly + 4);
      }
    }
    ctx.restore();
  }

  drawShadow(ctx, x, y, rx, ry, atm) {
    ctx.save();
    ctx.fillStyle = 'rgba(22, 36, 72, 0.3)';
    ctx.beginPath(); ctx.ellipse(x + atm.sunDx * 0.25, y + 3, rx, ry, 0, 0, 6.29); ctx.fill();
    ctx.restore();
  }

  drawGround(ctx, view, lp, t) {
    // 2-1. 세계수 레벨업 = 설원이 봄으로 녹는 연출 (Lv.1: 60px -> Lv.10: 350px 봄꽃 동산)
    const lv = Math.max(1, view?.tree || 1);
    const thawR = lv >= 10 ? 350 : 60 + (lv - 1) * 32;
    const g = ctx.createRadialGradient(0, 0, thawR * 0.15, 0, 0, thawR);
    if (lv >= 10) {
      g.addColorStop(0, 'rgba(148, 220, 128, 0.78)');
      g.addColorStop(0.62, 'rgba(118, 198, 114, 0.54)');
      g.addColorStop(1, 'rgba(160, 220, 145, 0)');
    } else {
      g.addColorStop(0, 'rgba(130, 206, 118, 0.52)');
      g.addColorStop(0.68, 'rgba(112, 184, 116, 0.28)');
      g.addColorStop(1, 'rgba(140, 208, 140, 0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(0, 10, thawR, thawR * 0.62, 0, 0, 6.29); ctx.fill();

    // 풀·야생화·꽃잎 포인트
    const flowerCount = lv >= 10 ? 28 : Math.min(22, 2 + lv * 2);
    const fCols = ['#ffe6a8', '#ffb8d2', '#d6ffcf', '#fff8d6', '#b8e8ff'];
    for (let i = 0; i < flowerCount; i++) {
      const a = i * 2.39996;
      const dist = (0.28 + ((i * 37) % 62) / 100) * thawR;
      const fx = Math.cos(a) * dist;
      const fy = 10 + Math.sin(a) * dist * 0.58;
      ctx.fillStyle = fCols[i % fCols.length];
      ctx.globalAlpha = 0.72 + 0.2 * Math.sin(t * 2 + i);
      ctx.beginPath(); ctx.arc(fx, fy, lv >= 10 ? 4.2 : 3.2, 0, 6.29); ctx.fill();
    }
    if (lv >= 10) {
      for (let i = 0; i < 12; i++) {
        const px = Math.sin(t * 0.6 + i * 1.4) * 260;
        const py = -110 + ((t * 24 + i * 38) % 280);
        ctx.fillStyle = i % 2 ? 'rgba(255,198,220,0.75)' : 'rgba(255,244,180,0.7)';
        ctx.beginPath(); ctx.ellipse(px, py, 4, 2.2, t + i, 0, 6.29); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.strokeStyle = 'rgba(176, 158, 138, 0.36)'; ctx.lineCap = 'round'; ctx.lineWidth = 28;
    const paths = [[0, 10, 0, 120], [0, 10, 200, 70], [0, 10, -210, 65], [0, 10, -160, -130], [0, 10, 170, -125], [0, 10, 0, -200], [-140, 90, -280, 220], [0, 120, -115, SEA_Y - 12], [0, 120, 115, SEA_Y - 12]];
    for (const [x1, y1, x2, y2] of paths) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(232, 220, 204, 0.45)'; ctx.lineWidth = 14;
    for (const [x1, y1, x2, y2] of paths) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
    ctx.restore();

    for (const [ix, iy, irx, iry] of [[310, 220, 62, 28], [-440, -110, 56, 26]]) {
      ctx.fillStyle = 'rgba(175, 228, 255, 0.56)';
      ctx.beginPath(); ctx.ellipse(ix, iy, irx, iry, -0.15, 0, 6.29); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(ix - irx * 0.4, iy - iry * 0.2); ctx.lineTo(ix + irx * 0.2, iy - iry * 0.45); ctx.stroke();
    }

    ctx.fillStyle = 'rgba(228, 214, 192, 0.62)';
    ctx.beginPath(); ctx.ellipse(0, 8, 96, 70, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = `rgba(${lp.glow}, 0.7)`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, 8, 96, 70, 0, 0, 6.29); ctx.stroke();
    if ((view.tree || 1) >= 4) {
      ctx.strokeStyle = `rgba(${lp.glow}, ${0.35 + 0.2 * Math.sin(t * 2)})`; ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.ellipse(0, 8, 114, 84, 0, 0, 6.29); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  drawPads(ctx, S, t) {
    const pulse = 0.75 + 0.25 * Math.sin(t * 4);
    if (S.tree < 20) {
      const cost = treeCost(S.tree), prog = S.treeProg || {};
      const tot = Object.values(cost).reduce((a, b) => a + b, 0);
      const cur = Object.entries(cost).reduce((a, [k, v]) => a + Math.min(v, prog[k] || 0), 0);
      this.drawSinglePad(ctx, 0, 46, 34, '#ffd84d', cur / Math.max(1, tot), `세계수 Lv.${S.tree + 1}`, this.needText(cost, prog), pulse);
    }
    const mkt = ZONES.find((z) => z.id === 'market');
    this.drawSinglePad(ctx, mkt.x, mkt.y + 44, 34, '#63df98', 0, '자원 판매', '팔면 골드 획득!', pulse);
    const maxLv = Math.min(15, S.tree * 2 + 1);
    for (const z of ZONES) {
      const lv = S.fac[z.id] || 0;
      if (lv >= maxLv) continue;
      const cost = zoneCost(z.id, lv), prog = (S.zoneProg && S.zoneProg[z.id]) || {};
      const tot = Object.values(cost).reduce((a, b) => a + b, 0);
      const cur = Object.entries(cost).reduce((a, [k, v]) => a + Math.min(v, prog[k] || 0), 0);
      this.drawSinglePad(ctx, z.x, z.y + (z.id === 'market' ? -44 : 44), 30, z.color, cur / Math.max(1, tot), lv ? `Lv.${lv + 1} 강화` : `${z.name} 건설`, this.needText(cost, prog), pulse);
    }
  }

  needText(cost, prog) {
    const map = { wood: '나무', meat: '고기', gold: 'G', ore: '광석', essence: '정수' };
    return Object.entries(cost).filter(([, v]) => v > 0).map(([k, v]) => { const rem = Math.max(0, v - (prog[k] || 0)); return rem > 0 ? `${map[k]} ${rem}` : ''; }).filter(Boolean).slice(0, 2).join(' · ') || '완성!';
  }

  drawSinglePad(ctx, x, y, r, color, ratio, title, sub, pulse) {
    ctx.save();
    ctx.fillStyle = 'rgba(14, 24, 56, 0.54)';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.72, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = color; ctx.globalAlpha = 0.55 + pulse * 0.35; ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.72, 0, 0, 6.29); ctx.stroke(); ctx.setLineDash([]);
    if (ratio > 0) {
      ctx.globalAlpha = 1; ctx.strokeStyle = '#fff4b8'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.72, 0, -Math.PI / 2, -Math.PI / 2 + ratio * Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
    // 라벨은 충돌 회피 시스템에 등록(제목 11px y-4, 보조 10px y+13, 반투명 둥근 배경)
    this.queueLabel(x, y, title, sub, 1, '#ffe599');
  }

  // ---------- 세계수 (스프라이트 + 레벨별 0.55~1.25배 스케일 + 뒤쪽 글로우/꽃가루) ----------
  drawWorldTree(ctx, lv, lp, t, atm) {
    const scale = 0.55 + ((lv - 1) / 9) * 0.7; // Lv1 0.55배 -> Lv10 1.25배
    const sway = Math.sin(t * 1.2) * (1.5 + this.blizzardAlpha * 3);
    this.drawShadow(ctx, 0, 10, 68 * scale, 28 * scale, atm);

    const sp = this.getSprite('worldtree');
    if (sp) {
      const h = 235 * scale;
      const w = h * (sp.naturalWidth / sp.naturalHeight);
      const cached = this.getScaledSprite('worldtree', w, h) || sp;
      const pulseScale = 1 + this.treePulse * 0.08;
      ctx.save();
      ctx.translate(sway * 0.4, 8);
      ctx.scale(pulseScale, pulseScale);
      ctx.drawImage(cached, -w / 2, -h + 14 * scale, w, h);
      // 신목 후광 & 꽃가루
      if (lv >= 9) {
        ctx.strokeStyle = `rgba(255, 240, 170, ${0.5 + 0.25 * Math.sin(t * 2.5)})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(0, -h + 8, 34 * scale, 8 * scale, 0, 0, 6.29); ctx.stroke();
      }
      for (let i = 0; i < 4 + lv * 2; i++) {
        const a = i * 1.9 + t * 0.7;
        const rx = Math.cos(a) * (45 + (i % 3) * 14) * scale;
        const ry = -h * 0.55 + Math.sin(a * 1.3) * 32 * scale - ((t * 14 + i * 9) % 24);
        ctx.fillStyle = `rgba(255,252,225,${0.45 + 0.5 * Math.sin(t * 3.5 + i)})`;
        ctx.beginPath(); ctx.arc(rx, ry, 2.8 * scale, 0, 6.29); ctx.fill();
      }
      const tTask = this.hooks.getState()?.buildingTasks?.worldtree;
      if (tTask) this.drawConstructionOverlay(ctx, 0, -h * 0.55, 110, h * 0.5, tTask, t);
      ctx.restore();
      if (tTask) {
        const pct = Math.min(100, Math.round(((Date.now() - tTask.startedAt) / tTask.durationMs) * 100));
        this.queueLabel(0, -h - 14, `세계수 성장 중 ${pct}%`, '', 4, '#ffd84d');
      } else {
        this.queueLabel(0, -h - 8, `세계수 Lv.${lv} ${TREE_NAMES[lv] || ''}`, '', 4, '#ffe07d');
      }
      return;
    }

    // 폴백 벡터 세계수
    const sc = 0.76 + lv * 0.115;
    ctx.save();
    ctx.fillStyle = '#5a3520';
    ctx.beginPath(); ctx.moveTo(-24 * sc, 10); ctx.quadraticCurveTo(-15 * sc, -18 * sc, -11 * sc, -64 * sc); ctx.lineTo(11 * sc, -64 * sc); ctx.quadraticCurveTo(15 * sc, -18 * sc, 24 * sc, 10); ctx.closePath(); ctx.fill();
    const puffs = [[0, -78, 45, lp.leaf2, lp.leaf1], [-34, -64, 30, lp.leaf2, lp.leaf1], [34, -64, 30, lp.leaf2, lp.leaf1], [0, -108, 32, lp.leaf1, lp.leaf3]];
    for (const [px, py, pr, cDark, cHi] of puffs) {
      const cx = px * sc + sway, cy = py * sc, rad = pr * sc;
      const g = ctx.createRadialGradient(cx - rad * 0.3, cy - rad * 0.3, rad * 0.1, cx, cy, rad);
      g.addColorStop(0, cHi); g.addColorStop(1, cDark);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 6.29); ctx.fill();
    }
    ctx.restore();
    this.queueLabel(0, -148 * sc, `세계수 Lv.${lv} ${TREE_NAMES[lv] || ''}`, '', 4, '#ffe07d');
  }

  // ---------- 건물 6종 (스프라이트 150px / 화로 175px, 미건설 표지판 유지) ----------
  drawZoneBuilding(ctx, z, lv, t, atm) {
    this.drawShadow(ctx, z.x, z.y + 4, z.id === 'furnace' ? 64 : 56, 22, atm);
    if (lv <= 0) {
      if (OUTER_ZONES.some((o) => o.id === z.id)) {
        ctx.save(); ctx.translate(z.x, z.y);
        ctx.strokeStyle = 'rgba(140,230,255,0.65)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.ellipse(0, 0, 42, 22, 0, 0, 6.29); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        this.queueLabel(z.x, z.y - 24, `${z.name} (미건설)`, '강화 창에서 건설', 2, '#9ce6ff');
      }
      // 미건설 상태에서는 중복 갈색 표지판을 숨기고 건설 패드 배지 하나만 깔끔하게 표시
      return;
    }

    const sp = this.getSprite(`bld_${z.id}`);
    const bTask = this.hooks.getState()?.buildingTasks?.[z.id];
    const bWob = (this.buildingWobble?.[z.id] || 0) * Math.sin(t * 32) * 3;
    if (sp) {
      const w = z.id === 'furnace' ? 175 : 150;
      const h = w * (sp.naturalHeight / sp.naturalWidth);
      const cached = this.getScaledSprite(`bld_${z.id}`, w, h) || sp;
      const wob = (bTask ? Math.sin(t * 22) * 1.6 : 0) + bWob;
      ctx.save();
      ctx.translate(Math.round(z.x + wob), Math.round(z.y + 12));
      ctx.drawImage(cached, Math.round(-w / 2), Math.round(-h), w, h);
      // 침공 시 모든 건설된 건물 지붕에서 방어 무기 포탑 등장!
      if (this.raidActive) {
        const bHp = this.buildingHp?.[z.id];
        if (!bHp || bHp.hp > 0) {
          const tSp = this.getSprite('bld_turret_sheet');
          const tIdx = (z.id === 'furnace' || z.id === 'powerplant') ? 1 : (z.id === 'mine' || z.id === 'barracks') ? 2 : 0;
          const tw = 56, th = 50;
          if (tSp) {
            const cellW = (tSp.naturalWidth || tSp.width) / 3;
            const cellH = tSp.naturalHeight || tSp.height;
            ctx.drawImage(tSp, tIdx * cellW, 0, cellW, cellH, -tw / 2, -h - th * 0.42, tw, th);
          } else {
            ctx.fillStyle = '#384666'; roundRect(ctx, -14, -h - 16, 28, 16, 5); ctx.fill();
            ctx.fillStyle = '#ff9c38'; ctx.fillRect(4, -h - 11, 16, 5);
          }
        }
        if (bHp && bHp.maxHp > 0) {
          const br = Math.max(0, bHp.hp / bHp.maxHp);
          ctx.fillStyle = 'rgba(10,16,38,0.88)'; roundRect(ctx, -32, -h - 32, 64, 7, 3.5); ctx.fill();
          ctx.fillStyle = br > 0.45 ? '#63df98' : '#ff6b6b';
          roundRect(ctx, -31, -h - 31, Math.max(0, 62 * br), 5, 2.5); ctx.fill();
        }
      }
      if (bTask) this.drawConstructionOverlay(ctx, 0, -h * 0.45, w * 0.6, h * 0.55, bTask, t);
      ctx.restore();
      if (bTask) {
        const pct = Math.min(100, Math.round(((Date.now() - bTask.startedAt) / bTask.durationMs) * 100));
        this.queueLabel(z.x, z.y - h - 10, `${z.name} 공사 중 ${pct}%`, '', 4, '#ffd84d');
      } else {
        this.queueLabel(z.x, z.y - h + 6, `${z.name} Lv.${lv}`, '', z.id === 'furnace' ? 3 : 2, '#fff2c2');
      }
      return;
    }

    // 폴백 벡터 건물
    ctx.save(); ctx.translate(z.x, z.y);
    ctx.fillStyle = '#7a4a2e'; roundRect(ctx, -27, -27, 54, 29, 5); ctx.fill();
    ctx.fillStyle = z.color; ctx.beginPath(); ctx.moveTo(-34, -25); ctx.lineTo(0, -52); ctx.lineTo(34, -25); ctx.closePath(); ctx.fill();
    ctx.restore();
    this.queueLabel(z.x, z.y - 60, `${z.name} Lv.${lv}`, '', z.id === 'furnace' ? 3 : 2, '#fff2c2');
    void t;
  }

  drawRock(ctx, rk, atm) {
    this.drawShadow(ctx, rk.x, rk.y + 2, 18 * rk.s, 8 * rk.s, atm);
    const sp = this.getSprite('rock_snow');
    if (sp) {
      const sz = 34 * rk.s;
      const w = sz * (sp.naturalWidth / sp.naturalHeight);
      const cached = this.getScaledSprite('rock_snow', w, sz) || sp;
      ctx.drawImage(cached, rk.x - w / 2, rk.y - sz + 6, w, sz);
      return;
    }
    ctx.save(); ctx.translate(rk.x, rk.y); ctx.scale(rk.s, rk.s);
    ctx.fillStyle = rk.ice ? '#8fc8ea' : '#657396';
    ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(-10, -14); ctx.lineTo(4, -17); ctx.lineTo(16, -6); ctx.lineTo(14, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = rk.ice ? '#d8f3ff' : '#9aa8c7';
    ctx.beginPath(); ctx.moveTo(-10, -14); ctx.lineTo(4, -17); ctx.lineTo(8, -8); ctx.lineTo(-4, -5); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawStump(ctx, tr, atm) {
    const sp = this.getSprite('stump');
    if (!sp) return;
    this.drawShadow(ctx, tr.x, tr.y + 2, 16, 7, atm);
    const sz = 34 * tr.scale;
    const w = sz * (sp.naturalWidth / sp.naturalHeight);
    const cached = this.getScaledSprite('stump', w, sz) || sp;
    ctx.drawImage(cached, tr.x - w / 2, tr.y - sz + 8, w, sz);
  }

  drawGreenhouse(ctx, x, y, atm) {
    const sp = this.getSprite('greenhouse');
    if (!sp) return;
    this.drawShadow(ctx, x, y + 4, 54, 20, atm);
    const w = 130;
    const h = w * (sp.naturalHeight / sp.naturalWidth);
    const cached = this.getScaledSprite('greenhouse', w, h) || sp;
    ctx.drawImage(cached, x - w / 2, y - h + 14, w, h);
    this.queueLabel(x, y - h + 6, '온실 농장', '밭 밟아 수확', 2, '#9ef5c0');
  }

  // ---------- 소나무 (높이 약 145px, 0.88~1.15 랜덤 스케일, 좌우 반전, wobble 유지) ----------
  drawPine(ctx, tr, t, atm) {
    const wind = Math.sin(t * 1.8 + tr.windPh) * (0.025 + this.blizzardAlpha * 0.07);
    const wob = Math.sin(tr.wobble * 24) * tr.wobble * 0.14;
    const sq = 1 + tr.wobble * 0.08;
    const spImg = this.getSprite('pine');

    this.drawShadow(ctx, tr.x, tr.y + 3, 28 * tr.scale, 12 * tr.scale, atm);
    ctx.save();
    ctx.translate(tr.x, tr.y);
    ctx.transform(1, 0, wind + wob, 1, 0, 0);
    ctx.scale(tr.flip * tr.scale * sq, tr.scale / sq);
    if (spImg) {
      const h = 145;
      const w = h * (spImg.naturalWidth / spImg.naturalHeight);
      const cached = this.getScaledSprite('pine', w, h) || spImg;
      ctx.drawImage(cached, -w / 2, -h + 8, w, h);
    } else {
      const sp = this.pineSprites[tr.variant];
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
    }
    ctx.restore();
    if (tr.hp < tr.maxHp || this.tapGoal?.obj === tr) {
      const ratio = Math.max(0, tr.hp / tr.maxHp);
      this.drawMiniHp(ctx, tr.x, tr.y - 135 * tr.scale, ratio, tr.hp < tr.maxHp ? `벌목 ${Math.round(tr.maxHp - tr.hp)}/${tr.maxHp}` : '목표');
    }
  }

  drawOre(ctx, o, t, atm) {
    const wob = Math.sin(o.wobble * 24) * o.wobble * 4;
    this.drawShadow(ctx, o.x, o.y + 3, 28, 12, atm);
    const spImg = this.getSprite('ore_node');
    ctx.save();
    ctx.translate(o.x + wob, o.y);
    if (spImg) {
      const h = 60, w = h * (spImg.naturalWidth / spImg.naturalHeight);
      const cached = this.getScaledSprite('ore_node', w, h) || spImg;
      ctx.drawImage(cached, -w / 2, -h + 10, w, h);
    } else {
      const sp = this.oreSprite;
      ctx.drawImage(sp.canvas, -sp.ax, -sp.ay);
    }
    const tw = 0.4 + 0.6 * Math.sin(t * 4.5 + o.x);
    ctx.fillStyle = `rgba(255,255,255,${tw})`;
    ctx.beginPath(); ctx.arc(6, -42, 3, 0, 6.29); ctx.fill();
    ctx.restore();
    if (o.hp < o.maxHp) this.drawMiniHp(ctx, o.x, o.y - 58, o.hp / o.maxHp);
  }

  // ---------- 플레이어 (hero_sheet 7프레임: 0=idle, 1..4=걷기, 5..6=도끼질, 발밑 중앙 앵커) ----------
  drawPlayer(ctx, S, visit, atm) {
    const p = this.player;
    const isAttack = p.actionT > 0 && p.actionT < 0.72;
    const isMoving = p.speedRatio > 0.12;
    const frameIdx = isAttack ? (p.actionT < 0.36 ? 5 : 6) : isMoving ? 1 + (Math.floor(p.walk * 0.72) % 4) : 0;
    p.frameIdx = frameIdx;

    const sheet = this.getSprite('hero_sheet');
    const spName = isAttack ? 'hero_attack' : isMoving ? 'hero_walk' : 'hero_idle';
    const sp = this.getSprite(spName) || this.getSprite('hero_idle');

    const hop = isMoving ? Math.abs(Math.sin(p.walk)) * 3.5 * p.speedRatio : 0;
    const breathS = !isMoving && !isAttack ? Math.sin(p.breath) * 0.015 : 0;
    const sqX = 1 + p.squash * 0.12;
    const sqY = 1 - p.squash * 0.1 + breathS;

    this.drawShadow(ctx, p.x, p.y + 4, 22, 9, atm);

    ctx.save();
    ctx.translate(p.x, p.y);

    // 등짐 스택 (캐릭터 등 뒤쪽)
    if (!visit && p.bag.length > 0) {
      const bx = -p.dir * 20;
      const show = Math.min(18, p.bag.length);
      for (let i = 0; i < show; i++) this.drawItemIcon(ctx, bx, -24 - i * 5.2 - hop, p.bag[i], 0.78);
      if (p.bag.length >= this.bagCap(S)) {
        ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ffdf7a'; ctx.fillText('가방 가득!', 0, -94 - show * 2);
      }
    }

    if (p.combatPoseT > 0) p.combatPoseT = Math.max(0, p.combatPoseT - 0.016);
    const combatSheet = this.getSprite('hero_combat_sheet');
    if (combatSheet && p.combatPoseT > 0) {
      const cIdx = Math.max(0, Math.min(3, p.combatPoseIdx || 0));
      const ch = 92, cw = Math.round(ch * (360 / 320));
      const cf = this.getSheetFrame(this.heroCombatFrames || (this.heroCombatFrames = {}), 'hero_combat_sheet', 360, 320, cIdx, cw, ch);
      ctx.translate(0, -hop);
      ctx.scale(p.dir * sqX, sqY);
      if (cf) ctx.drawImage(cf, -cw / 2, -ch + 8, cw, ch);
      else ctx.drawImage(combatSheet, cIdx * 360, 0, 360, 320, -cw / 2, -ch + 8, cw, ch);
      ctx.restore();
      return;
    }

    if (sheet) {
      const cellW = 384, cellH = 512;
      const h = 88, w = h * (cellW / cellH);
      const cachedFrame = this.getSheetFrame(this.heroFrames || (this.heroFrames = {}), 'hero_sheet', cellW, cellH, frameIdx, w, h);
      ctx.translate(0, -hop);
      ctx.rotate(p.tilt * 0.65);
      ctx.scale(p.dir * sqX, sqY);
      if (cachedFrame) ctx.drawImage(cachedFrame, -w / 2, -h + 4, w, h);
      else ctx.drawImage(sheet, frameIdx * cellW, 0, cellW, cellH, -w / 2, -h + 4, w, h);
      ctx.restore();
      return;
    }

    if (sp) {
      const h = 86;
      const w = h * (sp.naturalWidth / sp.naturalHeight);
      const cached = this.getScaledSprite(spName, w, h) || sp;
      ctx.translate(0, -hop);
      ctx.rotate(p.tilt * 0.65);
      ctx.scale(p.dir * sqX, sqY);
      ctx.drawImage(cached, -w / 2, -h + 4, w, h);
      ctx.restore();
      return;
    }

    // 폴백 벡터 캐릭터
    ctx.translate(0, -hop); ctx.rotate(p.tilt); ctx.scale(p.dir * sqX, sqY);
    ctx.fillStyle = '#f06356'; roundRect(ctx, -11, -24, 22, 20, 8); ctx.fill();
    ctx.fillStyle = '#ffe1be'; ctx.beginPath(); ctx.arc(1.5, -31, 9.2, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#253e7a'; ctx.beginPath(); ctx.arc(0, -34, 10.5, Math.PI, 0); ctx.fill();
    ctx.restore();
  }

  // ---------- 동물 (deer 76×84, boar 82×62) ----------
  drawAnimal(ctx, an, atm) {
    const sh = Math.sin(an.wobble * 25) * an.wobble * 4;
    const moving = !(an.wait > 0);
    const hop = moving ? Math.abs(Math.sin(an.phase)) * 2.5 : 0;
    const sheetName = `animal_${an.kind}_sheet`;
    const sheet = this.getSprite(sheetName);
    const [dw, dh] = an.kind === 'boar' ? [82, 62] : [76, 84];

    this.drawShadow(ctx, an.x, an.y + 3, dw * 0.34, 9, atm);
    ctx.save(); ctx.translate(an.x + sh, an.y - hop); ctx.scale(an.dir, 1);
    if (sheet) {
      const [cellW, cellH] = an.kind === 'boar' ? [212, 170] : [210, 220];
      const fIdx = moving ? Math.floor((an.phase * 1.6) % 6 + 6) % 6 : 0;
      const cache = this.animalFrames || (this.animalFrames = {});
      const cachedFrame = this.getSheetFrame(cache, sheetName, cellW, cellH, fIdx, dw, dh);
      if (cachedFrame) ctx.drawImage(cachedFrame, -dw / 2, -dh + 8, dw, dh);
      else ctx.drawImage(sheet, fIdx * cellW, 0, cellW, cellH, -dw / 2, -dh + 8, dw, dh);
    } else {
      const sp = this.getSprite(`animal_${an.kind}`);
      if (sp) {
        const cached = this.getScaledSprite(`animal_${an.kind}`, dw, dh) || sp;
        ctx.drawImage(cached, -dw / 2, -dh + 6, dw, dh);
      } else if (an.kind === 'boar') {
        ctx.fillStyle = '#6e4c3b'; ctx.beginPath(); ctx.ellipse(0, -10, 15, 10.5, 0, 0, 6.29); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(12, -8); ctx.lineTo(19, -13); ctx.lineTo(14, -4); ctx.fill();
      } else {
        ctx.fillStyle = '#a87c52'; ctx.beginPath(); ctx.ellipse(0, -12, 14, 8.5, 0, 0, 6.29); ctx.fill();
        ctx.beginPath(); ctx.arc(11, -21, 6.5, 0, 6.29); ctx.fill();
      }
    }
    ctx.restore();
    if (an.hp < an.maxHp) this.drawMiniHp(ctx, an.x, an.y - dh, an.hp / an.maxHp);
  }

  drawWorker(ctx, w, atm) {
    const isDown = (w.downTimer || 0) > 0;
    const sh = Math.sin((w.wobble || 0) * 24) * (w.wobble || 0) * 3.5;
    const hop = w.moving && !isDown ? Math.abs(Math.sin(w.walk)) * 3.0 : 0;
    this.drawShadow(ctx, w.x, w.y + 2, 13, 5.5, atm);
    ctx.save(); ctx.translate(w.x + sh, w.y);
    if (isDown) ctx.globalAlpha = 0.45;
    if (w.carry && !isDown) this.drawItemIcon(ctx, -w.dir * 12, -22 - hop, w.carry, 0.72);
    const sheet = this.getSprite('worker_sheet');
    if (sheet) {
      const cellW = 320, cellH = 384;
      const h = 64, wd = h * (cellW / cellH);
      const fIdx = isDown ? 0 : (w.frameIdx || 0);
      const cachedFrame = this.getSheetFrame(this.workerFrames || (this.workerFrames = {}), 'worker_sheet', cellW, cellH, fIdx, wd, h);
      ctx.save(); ctx.translate(0, -hop); ctx.scale(w.dir, 1);
      if (cachedFrame) ctx.drawImage(cachedFrame, -wd / 2, -h + 4, wd, h);
      else ctx.drawImage(sheet, fIdx * cellW, 0, cellW, cellH, -wd / 2, -h + 4, wd, h);
      ctx.restore();
    } else {
      const sp = this.getSprite('worker');
      if (sp) {
        const h = 62, wd = h * (sp.naturalWidth / sp.naturalHeight);
        const cached = this.getScaledSprite('worker', wd, h) || sp;
        ctx.save(); ctx.translate(0, -hop); ctx.scale(w.dir, 1);
        ctx.drawImage(cached, -wd / 2, -h + 4, wd, h);
        ctx.restore();
      } else {
        ctx.save(); ctx.translate(0, -hop); ctx.scale(w.dir, 1);
        ctx.fillStyle = w.coat; roundRect(ctx, -7.5, -18, 15, 16, 5); ctx.fill();
        ctx.fillStyle = '#f4f8ff'; ctx.fillRect(-7.5, -6, 15, 3);
        ctx.fillStyle = '#ffe0bd'; ctx.beginPath(); ctx.arc(0, -23, 7, 0, 6.29); ctx.fill();
        ctx.fillStyle = w.coat; ctx.beginPath(); ctx.arc(0, -25, 7.5, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -33, 2.5, 0, 6.29); ctx.fill();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    // 아픈 일꾼 머리 위 icon_sick 표시
    const wState = this.hooks.getState?.()?.workers?.[w.idx || 0];
    if (wState?.sick && !isDown) {
      const sicSp = this.getSprite('icon_sick');
      if (sicSp) {
        ctx.drawImage(sicSp, -11, -78, 22, 22);
      } else {
        ctx.font = '800 12px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ff6b6b'; ctx.fillText('🤒', 0, -64);
      }
    }
    // 침공 중이거나 체력이 줄어든 주민은 항상 체력 바 / 부활 시간 표시
    const hp = w.hp ?? 100, maxHp = w.maxHp ?? 100;
    if (isDown) {
      ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,16,38,0.92)';
      const txt = `부활 ${Math.ceil(w.downTimer)}s`;
      ctx.strokeText(txt, 0, -66); ctx.fillStyle = '#ffcb70'; ctx.fillText(txt, 0, -66);
    } else if (this.raidActive || hp < maxHp) {
      const r = Math.max(0, hp / Math.max(1, maxHp));
      ctx.fillStyle = 'rgba(10,16,38,0.86)'; roundRect(ctx, -20, -70, 40, 6, 3); ctx.fill();
      ctx.fillStyle = r > 0.45 ? '#7de89c' : '#ff6b6b';
      roundRect(ctx, -19, -69, Math.max(0, 38 * r), 4, 2); ctx.fill();
    }
    // 주민 클릭/터치 시에만 보이는 작업 말풍선
    if (this.selectedWorker === w && performance.now() < (this.selectedWorkerUntil || 0)) {
      let msg = '대기 중';
      if (isDown) msg = '휴식·부활 중';
      else if (w.state === 'return') msg = `${w.carry === 'meat' ? '고기' : '목재'} 1 나르는 중`;
      else if (w.state === 'work') msg = w.target?.kind ? '동물 사냥 중' : '소나무 벌목 중';
      else if (w.state === 'go') msg = w.target?.kind ? '사냥터 이동 중' : '소나무 이동 중';
      ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center';
      const mw = Math.max(76, ctx.measureText(msg).width + 14);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      roundRect(ctx, -mw / 2, -96, mw, 20, 10); ctx.fill();
      ctx.strokeStyle = 'rgba(24,42,88,0.45)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#142038'; ctx.fillText(msg, 0, -83);
    }
    ctx.restore();
  }

  // ---------- 펫 (fox 60×42, bear 68×56) ----------
  drawPet(ctx, pt, atm) {
    const moving = !(pt.wait > 0);
    const hop = moving ? Math.abs(Math.sin(pt.phase)) * 2.5 : 0;
    const sheetName = `pet_${pt.kind}_sheet`;
    const sheet = this.getSprite(sheetName);
    const [pw, ph] = pt.kind === 'bear' ? [68, 56] : [60, 42];
    this.drawShadow(ctx, pt.x, pt.y + 2, pw * 0.3, 7, atm);
    ctx.save(); ctx.translate(pt.x, pt.y - hop); ctx.scale(pt.dir, 1);
    if (sheet) {
      const [cellW, cellH] = pt.kind === 'bear' ? [218, 170] : [222, 150];
      const fIdx = moving ? Math.floor((pt.phase * 1.8) % 6 + 6) % 6 : 0;
      const cache = this.petFrames || (this.petFrames = {});
      const cachedFrame = this.getSheetFrame(cache, sheetName, cellW, cellH, fIdx, pw, ph);
      if (cachedFrame) ctx.drawImage(cachedFrame, -pw / 2, -ph + 7, pw, ph);
      else ctx.drawImage(sheet, fIdx * cellW, 0, cellW, cellH, -pw / 2, -ph + 7, pw, ph);
    } else {
      const sp = this.getSprite(`pet_${pt.kind}`);
      if (sp) {
        ctx.drawImage(sp, -pw / 2, -ph + 5, pw, ph);
      } else if (pt.kind === 'fox') {
        ctx.fillStyle = '#f8fbff';
        ctx.beginPath(); ctx.ellipse(-10, -7, 8.5, 4.2, -0.3, 0, 6.29); ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, -6, 9.5, 5.2, 0, 0, 6.29); ctx.fill();
        ctx.beginPath(); ctx.arc(8.5, -11, 5.2, 0, 6.29); ctx.fill();
      } else {
        ctx.fillStyle = '#8a5d3b';
        ctx.beginPath(); ctx.ellipse(0, -9, 13.5, 9.5, 0, 0, 6.29); ctx.fill();
        ctx.beginPath(); ctx.arc(10.5, -15, 7.2, 0, 6.29); ctx.fill();
        ctx.fillStyle = '#e85868'; ctx.fillRect(3, -12, 9.5, 3.2);
      }
    }
    ctx.restore();
  }

  drawSnowman(ctx, x, y, atm) {
    this.drawShadow(ctx, x, y + 2, 14, 6, atm);
    const sp = this.getSprite('snowman');
    if (sp) {
      const h = 38, w = h * (sp.naturalWidth / sp.naturalHeight);
      const cached = this.getScaledSprite('snowman', w, h) || sp;
      ctx.drawImage(cached, x - w / 2, y - h + 4, w, h); return;
    }
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#f6faff'; ctx.beginPath(); ctx.arc(0, -10, 12, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -25, 8, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#e04f5f'; ctx.fillRect(-8, -19, 16, 4);
    ctx.fillStyle = '#ff8a3a'; ctx.beginPath(); ctx.moveTo(0, -25); ctx.lineTo(8, -23); ctx.lineTo(0, -22); ctx.fill();
    ctx.restore();
  }
  drawLantern(ctx, x, y, t, atm) {
    this.drawShadow(ctx, x, y + 2, 9, 4, atm);
    const sp = this.getSprite('lantern');
    if (sp) {
      const cached = this.getScaledSprite('lantern', 30, 46) || sp;
      ctx.drawImage(cached, x - 15, y - 42, 30, 46); return;
    }
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#38405c'; ctx.fillRect(-2.5, -36, 5, 36);
    ctx.fillStyle = '#ffe599'; ctx.fillRect(-4, -36, 8, 9);
    ctx.restore();
    void t;
  }
  drawIceStatue(ctx, x, y, t, atm) {
    this.drawShadow(ctx, x, y + 2, 14, 6, atm);
    const sp = this.getSprite('ice_statue');
    if (sp) {
      const h = 40, w = h * (sp.naturalWidth / sp.naturalHeight);
      const cached = this.getScaledSprite('ice_statue', w, h) || sp;
      ctx.drawImage(cached, x - w / 2, y - h + 5, w, h); return;
    }
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(170,230,255,0.88)'; ctx.fillRect(-14, -7, 28, 7);
    ctx.beginPath(); ctx.moveTo(-8, -7); ctx.lineTo(-2, -34); ctx.lineTo(8, -38); ctx.lineTo(10, -7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(t * 4)})`;
    ctx.beginPath(); ctx.arc(4, -26, 3, 0, 6.29); ctx.fill();
    ctx.restore();
  }

  drawFarmAndSea(ctx, t) {
    const seaPat = this.getSeaPattern();
    if (seaPat) {
      ctx.fillStyle = seaPat;
      ctx.fillRect(-2000, SEA_Y, 4000, 460);
    } else {
      const seaGrad = ctx.createLinearGradient(0, SEA_Y, 0, MAP_H + 220);
      seaGrad.addColorStop(0, '#3b82b8'); seaGrad.addColorStop(0.45, '#1d5285'); seaGrad.addColorStop(1, '#0e2d52');
      ctx.fillStyle = seaGrad; ctx.fillRect(-2000, SEA_Y, 4000, 460);
    }

    ctx.fillStyle = 'rgba(210, 224, 240, 0.75)';
    ctx.beginPath(); ctx.moveTo(-2000, SEA_Y - 18);
    for (let x = -2000; x <= 2000; x += 60) ctx.lineTo(x, SEA_Y + Math.sin(x * 0.02 + t * 1.4) * 5);
    ctx.lineTo(2000, SEA_Y - 26); ctx.closePath(); ctx.fill();

    ctx.strokeStyle = 'rgba(220, 245, 255, 0.45)'; ctx.lineWidth = 2;
    for (let row = 0; row < 3; row++) {
      const wy = SEA_Y + 28 + row * 38;
      for (let i = -5; i <= 5; i++) {
        const wx = i * 110 + Math.sin(t * 1.5 + row + i) * 18;
        ctx.beginPath(); ctx.moveTo(wx - 22, wy); ctx.quadraticCurveTo(wx, wy - 4, wx + 22, wy); ctx.stroke();
      }
    }

    const fishSp = this.getSprite('ice_fishing');
    for (const pr of this.piers) {
      if (fishSp) {
        const w = 70, h = w * (fishSp.naturalHeight / fishSp.naturalWidth);
        const cached = this.getScaledSprite('ice_fishing', w, h) || fishSp;
        ctx.drawImage(cached, pr.x - w / 2, SEA_Y + 14 - h / 2, w, h);
      } else {
        ctx.fillStyle = '#6c4226'; ctx.fillRect(pr.x - 22, SEA_Y - 10, 44, 56);
        ctx.fillStyle = '#9e683e';
        for (let py = SEA_Y - 6; py < SEA_Y + 42; py += 9) ctx.fillRect(pr.x - 20, py, 40, 6);
      }
      this.queueLabel(pr.x, SEA_Y + 60, '얼음 낚시터', '', 1, '#9ce6ff');
    }

    if (this.fishingPier) {
      const pr = this.fishingPier, bobY = pr.y + 52 + Math.sin(t * 7) * 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(this.player.x + 8, this.player.y - 34); ctx.lineTo(pr.x, bobY); ctx.stroke();
      ctx.fillStyle = '#ff5c5c'; ctx.beginPath(); ctx.arc(pr.x, bobY, 4.5, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(pr.x, bobY + 2, 3, 0, Math.PI); ctx.fill();
      ctx.strokeStyle = 'rgba(200,240,255,0.65)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(pr.x, bobY + 3, 8 + (t * 14) % 12, 4 + ((t * 14) % 12) * 0.4, 0, 0, 6.29); ctx.stroke();
    }

    // 바다 속 헤엄치는 물고기 스트립 애니메이션
    const fSheet = this.getSprite('sea_fish_sheet');
    if (fSheet && this.seaFish) {
      const fCache = this.fishFrames || (this.fishFrames = {});
      for (const sf of this.seaFish) {
        const fx = ((sf.x + t * sf.speed * sf.dir + 540) % 1080 + 1080) % 1080 - 540;
        const fy = sf.y + Math.sin(t * 2.1 + sf.phase) * 5;
        const fIdx = Math.floor((t * 6.5 + sf.phase) % 6 + 6) % 6;
        const fw = Math.round(34 * sf.scale), fh = Math.round(23 * sf.scale);
        const cf = this.getSheetFrame(fCache, 'sea_fish_sheet', 129, 88, fIdx, fw, fh);
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.translate(fx, fy);
        ctx.scale(sf.dir, 1);
        if (cf) ctx.drawImage(cf, -fw / 2, -fh / 2, fw, fh);
        else ctx.drawImage(fSheet, fIdx * 129, 0, 129, 88, -fw / 2, -fh / 2, fw, fh);
        ctx.restore();
      }
    }

    for (const sh of this.shells) {
      if (!sh.alive) continue;
      const tw = 0.7 + 0.3 * Math.sin(t * 5 + sh.x);
      ctx.fillStyle = `rgba(255,255,255,${tw * 0.5})`;
      ctx.beginPath(); ctx.ellipse(sh.x, sh.y + 2, 11, 5, 0, 0, 6.29); ctx.fill();
      const isCrab = sh.kind === 'crab';
      const sSheetName = isCrab ? 'shell_crab_sheet' : 'shell_clam_sheet';
      const sSheet = this.getSprite(sSheetName);
      if (sSheet) {
        const sCache = this.shellFrames || (this.shellFrames = {});
        const [cw, ch, nF, dw, dh] = isCrab ? [160, 112, 4, 34, 24] : [108, 112, 6, 26, 27];
        const fps = isCrab ? 5.2 : 3.2;
        const fIdx = Math.floor((t * fps + Math.abs(sh.x) * 0.07) % nF + nF) % nF;
        const driftX = isCrab ? Math.sin(t * 1.4 + sh.x * 0.05) * 4.5 : 0;
        const cf = this.getSheetFrame(sCache, sSheetName, cw, ch, fIdx, dw, dh);
        if (cf) ctx.drawImage(cf, sh.x + driftX - dw / 2, sh.y - dh / 2 - 2, dw, dh);
        else ctx.drawImage(sSheet, fIdx * cw, 0, cw, ch, sh.x + driftX - dw / 2, sh.y - dh / 2 - 2, dw, dh);
      } else {
        const sName = isCrab ? 'shell_crab' : 'shell_clam';
        const sImg = this.getSprite(sName);
        if (sImg) {
          const sz = 24, w = sz * (sImg.naturalWidth / sImg.naturalHeight);
          const cached = this.getScaledSprite(sName, w, sz) || sImg;
          ctx.drawImage(cached, sh.x - w / 2, sh.y - sz / 2 - 2, w, sz);
        } else {
          this.drawItemIcon(ctx, sh.x, sh.y - 2, 'shell', 0.95);
        }
      }
    }

    ctx.save();
    ctx.fillStyle = 'rgba(92, 62, 42, 0.28)';
    roundRect(ctx, -405, 178, 205, 136, 16); ctx.fill();
    for (const pl of this.plots) {
      ctx.fillStyle = '#6e472d'; roundRect(ctx, pl.x - 24, pl.y - 18, 48, 36, 8); ctx.fill();
      ctx.strokeStyle = '#4f311d'; ctx.lineWidth = 1.5;
      for (let ry = -10; ry <= 10; ry += 10) { ctx.beginPath(); ctx.moveTo(pl.x - 18, pl.y + ry); ctx.lineTo(pl.x + 18, pl.y + ry); ctx.stroke(); }
      if (pl.stage === 1) {
        const k = Math.min(1, pl.grow / 7.5);
        const cname = k < 0.5 ? 'crop_sprout' : 'crop_mid';
        const cImg = this.getSprite(cname);
        if (cImg) {
          const sz = k < 0.5 ? 24 : 28, w = sz * (cImg.naturalWidth / cImg.naturalHeight);
          const cached = this.getScaledSprite(cname, w, sz) || cImg;
          ctx.drawImage(cached, pl.x - w / 2, pl.y - sz / 2 - 4, w, sz);
        } else {
          for (const ox of [-10, 0, 10]) { ctx.fillStyle = '#6fd16b'; ctx.beginPath(); ctx.ellipse(pl.x + ox, pl.y - 4 - k * 5, 3 + k * 2, 5 + k * 4, 0, 0, 6.29); ctx.fill(); }
        }
      } else if (pl.stage === 2) {
        const rImg = this.getSprite('crop_ripe') || this.getSprite('crop_sprout');
        if (rImg) {
          const nm = this.getSprite('crop_ripe') ? 'crop_ripe' : 'crop_sprout';
          const sz = 32, w = sz * (rImg.naturalWidth / rImg.naturalHeight);
          const cached = this.getScaledSprite(nm, w, sz) || rImg;
          ctx.drawImage(cached, pl.x - w / 2, pl.y - sz / 2 - 5, w, sz);
        } else {
          const sway = Math.sin(t * 3 + pl.x) * 2;
          for (const ox of [-12, 0, 12]) {
            ctx.fillStyle = '#7ad968'; ctx.fillRect(pl.x + ox - 1.5, pl.y - 14, 3, 14);
            ctx.fillStyle = '#ffd857'; ctx.beginPath(); ctx.arc(pl.x + ox + sway, pl.y - 16, 5.5, 0, 6.29); ctx.fill();
          }
        }
      }
    }
    ctx.restore();
    // 온실 농장 라벨 중복 제거 (drawGreenhouse에서 단일 표시)
  }

  drawItemIcon(ctx, x, y, type, sc = 1) {
    const spName = `item_${type}`;
    const sp = this.getSprite(spName);
    if (sp) {
      const sz = 25 * sc;
      const w = sz * (sp.naturalWidth / sp.naturalHeight);
      const cached = this.getScaledSprite(spName, w, sz) || sp;
      ctx.drawImage(cached, x - w / 2, y - sz / 2, w, sz);
      return;
    }
    ctx.save(); ctx.translate(x, y); ctx.scale(sc, sc);
    if (type === 'wood') {
      ctx.fillStyle = '#9c5d2e'; roundRect(ctx, -9, -4, 18, 8, 3); ctx.fill();
      ctx.fillStyle = '#f2c78e'; ctx.beginPath(); ctx.ellipse(8, 0, 3, 4, 0, 0, 6.29); ctx.fill();
    } else if (type === 'meat') {
      ctx.fillStyle = '#d94848'; ctx.beginPath(); ctx.ellipse(0, 0, 8, 6, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ff8e7a'; ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 3.8, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#fff6e6'; ctx.beginPath(); ctx.arc(2, 0, 2, 0, 6.29); ctx.fill();
    } else if (type === 'gold') {
      ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#b87600'; ctx.lineWidth = 1.4; ctx.stroke();
    } else if (type === 'ore') {
      ctx.fillStyle = '#9b96cc'; ctx.beginPath(); ctx.moveTo(-7, 4); ctx.lineTo(-3, -6); ctx.lineTo(5, -5); ctx.lineTo(7, 4); ctx.closePath(); ctx.fill();
    } else if (type === 'crop') {
      ctx.fillStyle = '#8ee072'; ctx.beginPath(); ctx.ellipse(0, 0, 7, 4.5, -0.3, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ffd859'; ctx.beginPath(); ctx.arc(3, -2, 3, 0, 6.29); ctx.fill();
    } else if (type === 'fish') {
      ctx.fillStyle = '#68c4ff'; ctx.beginPath(); ctx.ellipse(-1, 0, 7.5, 4.5, 0, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(10, -4); ctx.lineTo(10, 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#102040'; ctx.beginPath(); ctx.arc(-4, -1, 1.2, 0, 6.29); ctx.fill();
    } else if (type === 'shell') {
      ctx.fillStyle = '#f5b5d8'; ctx.beginPath(); ctx.arc(0, 2, 6.5, Math.PI, 0); ctx.lineTo(4, 5); ctx.lineTo(-4, 5); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, 6.29); ctx.fill();
    }
    ctx.restore();
  }

  drawConstructionOverlay(ctx, cx, cy, bw, bh, task, t) {
    const now = Date.now();
    const ratio = Math.max(0, Math.min(1, (now - task.startedAt) / task.durationMs));
    const leftSec = Math.max(0, (task.durationMs - (now - task.startedAt)) / 1000).toFixed(1);
    ctx.save();
    ctx.strokeStyle = '#d49a5a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx - bw / 2, cy + bh * 0.4); ctx.lineTo(cx - bw / 2, cy - bh * 0.4);
    ctx.moveTo(cx + bw / 2, cy + bh * 0.4); ctx.lineTo(cx + bw / 2, cy - bh * 0.4);
    ctx.moveTo(cx - bw / 2 - 4, cy); ctx.lineTo(cx + bw / 2 + 4, cy);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#9e6b3a';
    ctx.beginPath();
    ctx.moveTo(cx - bw / 2, cy + bh * 0.35); ctx.lineTo(cx + bw / 2, cy - bh * 0.25);
    ctx.moveTo(cx + bw / 2, cy + bh * 0.35); ctx.lineTo(cx - bw / 2, cy - bh * 0.25);
    ctx.stroke();
    const swing = Math.sin(t * 14) * 0.7;
    ctx.save();
    ctx.translate(cx + 16, cy - 8);
    ctx.rotate(swing);
    ctx.strokeStyle = '#7a4b25'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 12); ctx.lineTo(0, -14); ctx.stroke();
    ctx.fillStyle = '#dce6f5'; ctx.fillRect(-10, -20, 20, 9);
    ctx.restore();
    const barW = 76, barH = 9;
    ctx.fillStyle = 'rgba(10,16,38,0.88)';
    roundRect(ctx, cx - barW / 2, cy - bh * 0.65, barW, barH, 4.5); ctx.fill();
    ctx.fillStyle = '#ffd84d';
    roundRect(ctx, cx - barW / 2 + 1, cy - bh * 0.65 + 1, Math.max(0, (barW - 2) * ratio), barH - 2, 3.5); ctx.fill();
    ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,16,38,0.92)';
    ctx.strokeText(`공사 중 ${Math.round(ratio * 100)}% (${leftSec}s)`, cx, cy - bh * 0.65 - 4);
    ctx.fillStyle = '#ffe599';
    ctx.fillText(`공사 중 ${Math.round(ratio * 100)}% (${leftSec}s)`, cx, cy - bh * 0.65 - 4);
    ctx.restore();
  }

  spawnFireworks(x, y) {
    const colors = ['#ffe066', '#ff8c42', '#7de89c', '#9ce6ff', '#ff9ec8'];
    for (let i = 0; i < 42; i++) {
      this.spawnParticles(
        x + (Math.random() - 0.5) * 60,
        y + (Math.random() - 0.5) * 40,
        colors[i % colors.length],
        1,
        140 + Math.random() * 140,
        'spark',
      );
    }
  }

  updateRareEvent(S, dt, now) {
    if (!S) return;
    if (!this.rareEvent) {
      if (now >= (this.nextEventAt || 0)) {
        const pool = [
          { kind: 'golden_deer', name: '황금 사슴', speed: 46, maxHp: 400 },
          { kind: 'treasure_sled', name: '보물 썰매', speed: 34, maxHp: 600 },
          { kind: 'golden_boar', name: '황금 멧돼지', speed: 52, maxHp: 800 },
          { kind: 'meteor', name: '떨어지는 별똥별', speed: 0, maxHp: 800 },
        ];
        const pick = pool[Math.floor(Math.random() * pool.length)];
        const ang = Math.random() * Math.PI * 2;
        const r = pick.kind === 'meteor' ? 150 + Math.random() * 110 : 190 + Math.random() * 120;
        this.rareEvent = {
          ...pick,
          hp: pick.maxHp,
          wobble: 0,
          hitCd: 0,
          x: Math.max(-360, Math.min(360, Math.cos(ang) * r)),
          y: Math.max(-180, Math.min(280, Math.sin(ang) * r * 0.72)),
          tx: (Math.random() - 0.5) * 420,
          ty: -60 + Math.random() * 240,
          dir: 1,
          phase: 0,
        };
        sfx.warn();
        this.spawnFireworks(this.rareEvent.x, this.rareEvent.y - 18);
        this.hooks.onToast?.(`★ 희귀 이벤트! 「${pick.name}」 출현! 눌러서 잡아 보세요!`, 'good');
        this.hooks.onRareEvent?.(this.rareEvent);
      }
      return;
    }

    const ev = this.rareEvent;
    ev.phase += dt * 7;
    if (ev.wobble > 0) ev.wobble = Math.max(0, ev.wobble - dt * 4);
    if (ev.hitCd > 0) ev.hitCd = Math.max(0, ev.hitCd - dt);
    if (ev.speed > 0) {
      const dx = ev.tx - ev.x, dy = ev.ty - ev.y, d = Math.hypot(dx, dy);
      if (d < 18) {
        ev.tx = Math.max(-380, Math.min(380, (Math.random() - 0.5) * 620));
        ev.ty = Math.max(-210, Math.min(290, -100 + Math.random() * 320));
      } else {
        ev.x += (dx / d) * ev.speed * dt;
        ev.y += (dy / d) * ev.speed * dt;
        ev.dir = dx >= 0 ? 1 : -1;
      }
    }

    const pd = Math.hypot(this.player.x - ev.x, this.player.y - ev.y);
    if ((pd < 86 && ev.hitCd <= 0) || ev.hp <= 0) {
      if (ev.hp > 0) {
        const baseDmg = this.axePower(S);
        const wep = WEAPONS[Math.min(WEAPONS.length - 1, Math.max(0, S.weaponLv || 0))];
        const poseMap = { stone: 0, tool: 0, spear: 1, bow: 2, gun: 3 };
        this.player.combatPoseIdx = poseMap[wep.id] ?? 0;
        this.player.combatPoseT = 0.45;
        this.player.actionT = 0.34;
        this.player.actionKind = 'axe';
        const critChance = Math.min(0.45, 0.14 + (S.upg?.axe || 0) * 0.015);
        const isCrit = Math.random() < critChance;
        const dmg = Math.max(1, Math.round(baseDmg * (isCrit ? 2.2 : 1)));
        ev.hp = Math.max(0, ev.hp - dmg);
        ev.wobble = isCrit ? 1.5 : 1.05;
        ev.hitCd = 0.38;
        this.player.dir = ev.x >= this.player.x ? 1 : -1;
        this.player.squash = isCrit ? 1.25 : 0.95;
        this.cam.shake = Math.max(this.cam.shake, isCrit ? 5.0 : 2.8);
        sfx.hunt();
        this.spawnParticles(ev.x, ev.y - 24, isCrit ? '#ffd84d' : '#ffdf85', isCrit ? 12 : 7, 120, 'spark');
        this.addFloater(ev.x + (Math.random() - 0.5) * 20, ev.y - 68, isCrit ? `★ -${dmg}` : `-${dmg}`, isCrit ? '#ffd84d' : '#fff2b8');
        S.res.gold += isCrit ? 4 : 2;
        this.hooks.onHUD?.();
      }

      if (ev.hp <= 0 && !ev.rewarded) {
        ev.rewarded = true;
        const rewardGold = 50 + S.tree * 30;
        const rewardWood = 6 + S.tree * 2;
        const rewardMeat = 4 + S.tree;
        const rewardEss = 3 + Math.floor(S.tree * 0.8);
        S.res.gold += rewardGold;
        S.res.wood += rewardWood;
        S.res.meat += rewardMeat;
        S.res.essence += rewardEss;
        S.titlePoints = (S.titlePoints || 0) + 5;
        sfx.levelUp();
        this.cam.shake = 7;
        this.spawnFireworks(ev.x, ev.y - 24);
        this.addFloater(ev.x, ev.y - 78, `+${rewardGold.toLocaleString('ko-KR')}G · 정수 +${rewardEss}!`, '#ffd84d');
        this.hooks.onToast?.(`★ ${ev.name} 포획 대박! 골드 +${rewardGold.toLocaleString('ko-KR')}G · 목재 +${rewardWood} · 고기 +${rewardMeat} · 정수 +${rewardEss} · +5P`, 'good');
        this.rareEvent = null;
        this.tapGoal = null;
        const evMul = (S.style?.decor || []).includes('ice_statue') ? 0.75 : 1.0;
        this.nextEventAt = now + (48000 + Math.random() * 20000) * evMul;
        this.hooks.onRareEvent?.(null);
        this.hooks.onSyncDirty?.();
        this.hooks.onHUD?.();
        return;
      }
    }
    this.hooks.onRareEvent?.(ev);
  }

  drawRareEvent(ctx, ev, t, atm) {
    const pulse = 1 + Math.sin(t * 9) * 0.14;
    const sh = Math.sin((ev.wobble || 0) * 24) * (ev.wobble || 0) * 4;
    this.drawShadow(ctx, ev.x, ev.y + 4, 28, 9, atm);
    ctx.save();
    ctx.translate(ev.x + sh, ev.y);

    // 반짝이는 황금 후광 링
    ctx.strokeStyle = 'rgba(255,216,77,0.92)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, 2, 34 * pulse, 16 * pulse, 0, 0, 6.29); ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';
    const gr = this.glowSprites?.gold;
    if (gr) ctx.drawImage(gr, -58, -76, 116, 116);
    ctx.globalCompositeOperation = 'source-over';

    if (ev.kind === 'golden_deer' || ev.kind === 'golden_boar') {
      const isBoar = ev.kind === 'golden_boar';
      const sName = isBoar ? 'animal_boar_sheet' : 'animal_deer_sheet';
      const sheet = this.getSprite(sName);
      const [cellW, cellH, dw, dh] = isBoar ? [212, 170, 82, 62] : [210, 220, 76, 84];
      const fIdx = Math.floor(ev.phase % 6);
      ctx.save(); ctx.scale(ev.dir, 1); ctx.filter = 'sepia(0.85) saturate(2.8) brightness(1.22)';
      if (sheet) ctx.drawImage(sheet, fIdx * cellW, 0, cellW, cellH, -dw / 2, -dh + 8, dw, dh);
      ctx.restore();
    } else if (ev.kind === 'treasure_sled') {
      const gSp = this.getSprite('item_gold');
      const eSp = this.getSprite('item_essence');
      ctx.fillStyle = '#8b542f'; roundRect(ctx, -26, -18, 52, 14, 5); ctx.fill();
      ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-30, -2); ctx.quadraticCurveTo(0, 5, 32, -5); ctx.stroke();
      if (gSp) ctx.drawImage(gSp, -20, -40, 34, 34);
      if (eSp) ctx.drawImage(eSp, 2, -46, 28, 28);
    } else {
      const eSp = this.getSprite('item_essence');
      const bob = Math.sin(t * 6) * 5;
      if (eSp) ctx.drawImage(eSp, -26, -54 + bob, 52, 52);
    }

    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(12,20,46,0.92)';
    const lbl = `★ ${ev.name}`;
    ctx.strokeText(lbl, 0, -90);
    ctx.fillStyle = '#ffd84d';
    ctx.fillText(lbl, 0, -90);
    // 1000배 체력 바
    const hpRatio = Math.max(0, ev.hp / Math.max(1, ev.maxHp));
    ctx.fillStyle = 'rgba(10,16,38,0.88)';
    roundRect(ctx, -38, -82, 76, 8, 4); ctx.fill();
    ctx.fillStyle = '#ffcb47';
    roundRect(ctx, -37, -81, Math.max(0, 74 * hpRatio), 6, 3); ctx.fill();
    ctx.font = '700 9px system-ui, sans-serif';
    const hpTxt = `${Math.ceil(ev.hp).toLocaleString('ko-KR')} / ${ev.maxHp.toLocaleString('ko-KR')}`;
    ctx.strokeText(hpTxt, 0, -64);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(hpTxt, 0, -64);
    ctx.restore();
  }

  expandTerritory(S) {
    if (!S || S.tree < 20 || (S.territoryTier || 0) >= 1) return false;
    S.territoryTier = 1;
    // 새 외곽 영토 소나무·광맥·동물 추가 생성!
    for (let i = 0; i < 12; i++) {
      const a = (Math.PI * 2 * i) / 12 + 0.15;
      const x = Math.cos(a) * 760;
      const y = Math.max(-620, Math.min(340, Math.sin(a) * 560));
      this.trees.push({ x, y, hp: 4, maxHp: 4, scale: 1.0 + (i % 3) * 0.1, flip: i % 2 ? 1 : -1, windPh: i, wobble: 0, dead: false, respawn: 0 });
    }
    for (let i = 0; i < 4; i++) {
      const ox = (i % 2 ? 1 : -1) * (660 + i * 35);
      const oy = (i < 2 ? -280 : 120);
      this.ores.push({ x: ox, y: oy, hp: 5, maxHp: 5, wobble: 0, dead: false, respawn: 0 });
    }
    sfx.levelUp();
    this.cam.shake = 7;
    this.spawnFireworks(0, -100);
    setTimeout(() => this.spawnFireworks(-180, -120), 220);
    setTimeout(() => this.spawnFireworks(180, -120), 440);
    this.hooks.onToast?.('🗺️ 영토가 1.5배 넓어졌어요! 외곽의 새 소나무·수정 광맥이 열렸습니다!', 'good');
    this.hooks.onHUD?.();
    return true;
  }

  spawnRaidWave(spec, count, scale) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / Math.max(1, count) + (Math.random() - 0.5) * 0.45;
      const dist = 360 + Math.random() * 110;
      const maxHp = Math.round(spec.baseHp * scale);
      const atk = Math.round((spec.baseAtk || 12) * scale);
      this.enemies.push({
        kind: spec.kind,
        name: spec.name,
        x: Math.max(-540, Math.min(540, Math.cos(ang) * dist)),
        y: Math.max(-290, Math.min(340, Math.sin(ang) * dist * 0.65)),
        dir: 1,
        speed: spec.speed * (0.9 + Math.random() * 0.2),
        hp: maxHp,
        maxHp,
        atk,
        atkCd: 0.4 + Math.random() * 0.5,
        phase: Math.random() * 6,
        wobble: 0,
      });
    }
  }

  startRaid(S, now) {
    if (!S) return;
    this.raidPhase = (S.raidPhase || 0) + 1;
    S.raidPhase = this.raidPhase;
    const spec = RAID_PHASES[(this.raidPhase - 1) % RAID_PHASES.length];
    const scale = Math.min(2.1, 1 + Math.floor((this.raidPhase - 1) / 3) * 0.22);
    const extra = Math.min(2, Math.floor((this.raidPhase - 1) / 4));
    this.enemies = [];
    this.projectiles = [];
    this.raidActive = true;
    this.raidGuard = 100;
    this.raidNpcDown = 0;
    this.raidWaves = spec.waves.map((n) => n + extra);
    this.raidWaveIdx = 1;
    this.raidNextWaveAt = now + 8500;
    this.raidTotalWaves = this.raidWaves.length;
    this.spawnRaidWave(spec, this.raidWaves[0], scale);
    // 모든 살아 있는 주민 HP & 건설된 건물 HP 초기화
    for (const w of this.workers) { w.hp = w.maxHp || 100; w.downTimer = 0; }
    this.buildingHp = {};
    this.buildingWobble = {};
    this.turretCd = {};
    for (const zn of ZONES) {
      const lv = S.fac?.[zn.id] || 0;
      if (lv > 0) this.buildingHp[zn.id] = { hp: 120 + lv * 50, maxHp: 120 + lv * 50 };
    }
    if ((S.territoryTier || 0) >= 1) {
      for (const oz of OUTER_ZONES) {
        const lv = S.outerFac?.[oz.id] || 0;
        if (lv > 0) this.buildingHp[oz.id] = { hp: 150 + lv * 60, maxHp: 150 + lv * 60 };
      }
    }
    sfx.warn();
    this.dogBark?.('멍! 침공이다!', 4.5);
    const aliveNpc = this.workers.filter((w) => (w.downTimer || 0) <= 0).length;
    this.hooks.onToast?.(`⚔️ [페이즈 ${this.raidPhase}] ${spec.name} 침공! 주민과 건물을 함께 지켜 주세요!`, 'bad');
    this.hooks.onRaidState?.({
      active: true, phase: this.raidPhase, name: spec.name,
      left: this.enemies.length, wave: this.raidWaveIdx, totalWaves: this.raidTotalWaves,
      aliveNpc, totalNpc: this.workers.length, guard: Math.round(this.raidGuard),
    });
  }

  updateRaid(S, dt, now) {
    if (!S || S.tree < 10) return;
    if (!this.raidActive) {
      if (!this.nextRaidAt) this.nextRaidAt = now + 15000;
      if (now >= this.nextRaidAt) this.startRaid(S, now);
      return;
    }

    const spec = RAID_PHASES[(this.raidPhase - 1) % RAID_PHASES.length];
    const scale = Math.min(2.1, 1 + Math.floor((this.raidPhase - 1) / 3) * 0.22);

    // 건물 흔들림 감쇠 & 모든 건설된 건물 방어 포탑 자동 사격!
    if (!this.buildingWobble) this.buildingWobble = {};
    if (!this.turretCd) this.turretCd = {};
    for (const k of Object.keys(this.buildingWobble)) {
      this.buildingWobble[k] = Math.max(0, this.buildingWobble[k] - dt * 4);
    }
    const allBuilt = [...ZONES.filter((z) => (S.fac?.[z.id] || 0) > 0)];
    if ((S.territoryTier || 0) >= 1) allBuilt.push(...OUTER_ZONES.filter((z) => (S.outerFac?.[z.id] || 0) > 0));
    for (const zn of allBuilt) {
      const bHp = this.buildingHp?.[zn.id];
      if (bHp && bHp.hp <= 0) continue;
      this.turretCd[zn.id] = Math.max(0, (this.turretCd[zn.id] || 0) - dt);
      if (this.turretCd[zn.id] <= 0 && this.enemies.length > 0) {
        let bestE = null, bestEd = 310;
        for (const en of this.enemies) {
          const ed = Math.hypot(en.x - zn.x, en.y - zn.y);
          if (ed < bestEd) { bestEd = ed; bestE = en; }
        }
        if (bestE) {
          const lv = (S.fac?.[zn.id] || S.outerFac?.[zn.id] || 1);
          this.turretCd[zn.id] = 2.0;
          this.projectiles.push({
            x: zn.x, y: zn.y - 68,
            tx: bestE.x, ty: bestE.y - 22,
            target: bestE, dmg: 22 + lv * 10, speed: 580, isBullet: zn.id === 'furnace' || zn.id === 'powerplant',
          });
        }
      }
    }

    // 웨이브(물결) 분할 스폰
    if (this.raidWaveIdx < this.raidTotalWaves && (now >= this.raidNextWaveAt || this.enemies.length === 0)) {
      const nextCount = this.raidWaves[this.raidWaveIdx];
      this.raidWaveIdx += 1;
      this.raidNextWaveAt = now + 8500;
      this.spawnRaidWave(spec, nextCount, scale);
      sfx.warn();
      this.hooks.onToast?.(`⚔️ 웨이브 ${this.raidWaveIdx}/${this.raidTotalWaves}! ${spec.name} ${nextCount}마리 추가 진입!`, 'bad');
    }

    const wep = WEAPONS[Math.min(WEAPONS.length - 1, Math.max(0, S.weaponLv || 0))];
    this.raidHitCd = Math.max(0, this.raidHitCd - dt);
    const p = this.player;

    // 클릭/터치로 선택한 적을 실시간 자동 추적
    if (this.tapGoal?.type === 'enemy' && this.enemies.includes(this.tapGoal.obj)) {
      const tEn = this.tapGoal.obj;
      this.moveTarget = { x: tEn.x, y: tEn.y + 8 };
    } else if (this.tapGoal?.type === 'enemy') {
      this.tapGoal = null;
    }

    const livingWorkers = this.workers.filter((w) => (w.downTimer || 0) <= 0);

    // 적 이동 & 가장 가까운 NPC(주민) 직접 공격! (주민 전원 쓰러지면 세계수 공격)
    let nearest = null, bestD = 9999;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const en = this.enemies[i];
      en.phase += dt * 7;
      if (en.wobble > 0) en.wobble = Math.max(0, en.wobble - dt * 4);
      en.atkCd = Math.max(0, (en.atkCd || 0) - dt);

      let targetNpc = null, npcD = 9999;
      for (const w of livingWorkers) {
        const wd = Math.hypot(w.x - en.x, w.y - en.y);
        if (wd < npcD) { npcD = wd; targetNpc = w; }
      }
      let targetBld = null, bldD = 9999;
      for (const zn of allBuilt) {
        const bh = this.buildingHp?.[zn.id];
        if (bh && bh.hp <= 0) continue;
        const bd = Math.hypot(zn.x - en.x, zn.y - en.y);
        if (bd < bldD) { bldD = bd; targetBld = zn; }
      }

      if (targetNpc && npcD <= bldD * 1.15) {
        const dx = targetNpc.x - en.x, dy = targetNpc.y - en.y;
        const spdMul = (en.slowUntil && now < en.slowUntil) ? 0.65 : 1.0;
        if (npcD > 36) {
          en.x += (dx / npcD) * en.speed * spdMul * dt;
          en.y += (dy / npcD) * en.speed * spdMul * dt;
          en.dir = dx >= 0 ? 1 : -1;
        } else if (en.atkCd <= 0) {
          en.atkCd = 1.1;
          targetNpc.hp = Math.max(0, (targetNpc.hp ?? 100) - (en.atk || 12));
          targetNpc.wobble = 1.0;
          this.spawnParticles(targetNpc.x, targetNpc.y - 20, '#ff6b6b', 5, 70, 'dot');
          this.addFloater(targetNpc.x, targetNpc.y - 54, `-${en.atk || 12}`, '#ff6b6b');
          if (targetNpc.hp <= 0) {
            targetNpc.downTimer = 18;
            this.raidNpcDown = (this.raidNpcDown || 0) + 1;
            this.hooks.onToast?.('주민이 쓰러졌어요! (18초 후 부활)', 'bad');
          }
        }
      } else if (targetBld) {
        const dx = targetBld.x - en.x, dy = targetBld.y - en.y;
        const spdMul = (en.slowUntil && now < en.slowUntil) ? 0.65 : 1.0;
        if (bldD > 68) {
          en.x += (dx / bldD) * en.speed * spdMul * dt;
          en.y += (dy / bldD) * en.speed * spdMul * dt;
          en.dir = dx >= 0 ? 1 : -1;
        } else if (en.atkCd <= 0) {
          en.atkCd = 1.15;
          const bh = this.buildingHp?.[targetBld.id];
          if (bh) {
            bh.hp = Math.max(0, bh.hp - (en.atk || 12));
            this.buildingWobble[targetBld.id] = 1.0;
            this.spawnParticles(targetBld.x, targetBld.y - 26, '#ff6b6b', 6, 80, 'spark');
            this.addFloater(targetBld.x, targetBld.y - 64, `${targetBld.name} -${en.atk || 12}`, '#ff8c8c');
            if (bh.hp <= 0) {
              this.hooks.onToast?.(`${targetBld.name} 포탑 일시 정지! (침공 종료 후 자동 수리)`, 'bad');
            }
          }
        }
      } else {
        const dx = -en.x, dy = -en.y, d = Math.hypot(dx, dy);
        if (d > 54) {
          en.x += (dx / d) * en.speed * dt;
          en.y += (dy / d) * en.speed * dt;
          en.dir = dx >= 0 ? 1 : -1;
        } else {
          this.raidGuard = Math.max(0, this.raidGuard - dt * 6.5);
        }
      }

      const pd = Math.hypot(p.x - en.x, p.y - en.y);
      if (pd < bestD) { bestD = pd; nearest = en; }
    }

    // 장착 무기로 자동/연속 공격 (화살은 원거리 투사체!)
    const targetForAtk = (this.tapGoal?.type === 'enemy' && this.enemies.includes(this.tapGoal.obj) && Math.hypot(p.x - this.tapGoal.obj.x, p.y - this.tapGoal.obj.y) <= wep.range)
      ? this.tapGoal.obj
      : nearest;
    if (targetForAtk && Math.hypot(p.x - targetForAtk.x, p.y - targetForAtk.y) <= wep.range && this.raidHitCd <= 0) {
      this.raidHitCd = wep.cd;
      p.dir = targetForAtk.x >= p.x ? 1 : -1;
      p.squash = 0.92;
      // 무기별 액션 스프라이트 (0: 곡괭이/농기구, 1: 창, 2: 활, 3: 총)
      const poseMap = { stone: 0, tool: 0, spear: 1, bow: 2, gun: 3 };
      p.combatPoseIdx = poseMap[wep.id] ?? 0;
      p.combatPoseT = 0.42;
      const dmg = Math.max(16, Math.round(this.axePower(S) * 20 * wep.mult));
      if (wep.ranged) {
        sfx.throwItem();
        if (wep.bullet) {
          this.spawnParticles(p.x + p.dir * 32, p.y - 30, '#ffae42', 7, 130, 'spark');
          this.cam.shake = Math.max(this.cam.shake, 2.5);
        }
        this.projectiles.push({
          x: p.x + (wep.bullet ? p.dir * 26 : 0), y: p.y - 28,
          tx: targetForAtk.x, ty: targetForAtk.y - 22,
          target: targetForAtk, dmg, speed: wep.bullet ? 780 : 520, isBullet: !!wep.bullet,
        });
      } else {
        this.damageEnemy(S, targetForAtk, dmg, wep.id);
      }
    }

    // 화살 투사체 업데이트
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const tgt = pr.target;
      if (tgt && tgt.hp > 0) { pr.tx = tgt.x; pr.ty = tgt.y - 22; }
      const dx = pr.tx - pr.x, dy = pr.ty - pr.y, d = Math.hypot(dx, dy);
      if (d < 20) {
        if (tgt && tgt.hp > 0) this.damageEnemy(S, tgt, pr.dmg, 'bow');
        this.projectiles.splice(i, 1);
      } else {
        pr.x += (dx / d) * pr.speed * dt;
        pr.y += (dy / d) * pr.speed * dt;
      }
    }

    const aliveNpc = this.workers.filter((w) => (w.downTimer || 0) <= 0).length;

    // 침공 종료 판정 (모든 웨이브 완료 + 적 전멸)
    if (this.enemies.length === 0 && this.raidWaveIdx >= this.raidTotalWaves) {
      this.raidActive = false;
      this.nextRaidAt = now + RAID_INTERVAL_MS;
      const down = this.raidNpcDown || 0;
      const mult = down === 0 ? 1.35 : Math.max(0.5, 1 - down * 0.12);
      const rewardGold = Math.round((300 + this.raidPhase * 200) * mult);
      const rewardEss = Math.round((6 + this.raidPhase * 2) + (down === 0 ? 3 : 0));
      S.res.gold += rewardGold;
      S.res.essence += rewardEss;
      S.titlePoints = (S.titlePoints || 0) + 10;
      sfx.levelUp();
      this.spawnFireworks(0, -70);
      setTimeout(() => this.spawnFireworks(-90, -100), 260);
      const tag = down === 0 ? '완벽 방어(+35%)!' : `주민 쓰러짐 ${down}명`;
      this.hooks.onToast?.(`🛡️ [페이즈 ${this.raidPhase}] 격퇴! (${tag}) 골드 +${rewardGold.toLocaleString('ko-KR')}G · 정수 +${rewardEss} · +10P`, 'good');
      this.hooks.onRaidState?.(null);
      this.hooks.onSyncDirty?.();
      this.hooks.onHUD?.();
    } else if (this.raidGuard <= 0) {
      this.raidActive = false;
      this.enemies = [];
      this.projectiles = [];
      this.nextRaidAt = now + RAID_INTERVAL_MS;
      const lostW = Math.min(Math.floor(S.res.wood || 0), 10);
      const lostG = Math.min(Math.floor(S.res.gold || 0), 80);
      S.res.wood -= lostW;
      S.res.gold -= lostG;
      sfx.error();
      this.hooks.onToast?.(`방어 실패! 목재 -${lostW} · 골드 -${lostG}G 손실. 무기를 강화해 주민들을 지켜 주세요!`, 'bad');
      this.hooks.onRaidState?.(null);
      this.hooks.onHUD?.();
    } else {
      this.hooks.onRaidState?.({
        active: true, phase: this.raidPhase, name: spec.name,
        left: this.enemies.length, wave: this.raidWaveIdx, totalWaves: this.raidTotalWaves,
        aliveNpc, totalNpc: this.workers.length, guard: Math.round(this.raidGuard),
      });
    }
  }

  damageEnemy(S, en, dmg, wepId) {
    const idx = this.enemies.indexOf(en);
    if (idx < 0) return;
    en.hp -= dmg;
    en.wobble = 1.0;
    const now = performance.now();
    // 지형 연동 속성 버프 적용: 불화살(화상 DoT) / 빙결(35% 슬로우)
    if (now < (this.fireBuffUntil || 0)) {
      const burn = Math.max(8, Math.round(dmg * 0.25));
      en.hp -= burn;
      this.spawnParticles(en.x, en.y - 24, '#ff7a29', 7, 90, 'spark');
      this.addFloater(en.x + 10, en.y - 70, `🔥-${burn}`, '#ff9642');
    }
    if (now < (this.iceBuffUntil || 0)) {
      en.slowUntil = now + 3500;
      this.spawnParticles(en.x, en.y - 22, '#80e5ff', 6, 80, 'dot');
    }
    sfx.hunt();
    this.spawnParticles(en.x, en.y - 20, wepId === 'bow' ? '#ffe066' : '#ff8a7a', 6, 95, 'spark');
    this.addFloater(en.x, en.y - 54, `-${dmg}`, '#ffe082');
    if (en.hp <= 0) {
      this.enemies.splice(idx, 1);
      S.res.gold += 18;
      this.spawnParticles(en.x, en.y - 20, '#ffd84d', 12, 115, 'spark');
      this.addFloater(en.x, en.y - 64, '+18G', '#ffd84d');
      this.hooks.onHUD?.();
    }
  }

  drawEnemy(ctx, en, t, atm) {
    const sh = Math.sin((en.wobble || 0) * 24) * (en.wobble || 0) * 4;
    const pulse = 1 + 0.12 * Math.sin(t * 8);
    this.drawShadow(ctx, en.x, en.y + 3, 28, 10, atm);
    ctx.save();
    ctx.translate(en.x + sh, en.y);
    // 눈밭에서 침공 적이 확 보이도록 빨간 맥동 링 + 외곽 경고 마커
    ctx.fillStyle = 'rgba(255, 42, 42, 0.22)';
    ctx.beginPath(); ctx.ellipse(0, 2, 30 * pulse, 14 * pulse, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 62, 62, 0.96)';
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.ellipse(0, 2, 28 * pulse, 13 * pulse, 0, 0, 6.29); ctx.stroke();
    ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,8,8,0.9)';
    ctx.strokeText('⚔', 0, -68 + Math.sin(t * 10) * 3);
    ctx.fillStyle = '#ff6b6b';
    ctx.fillText('⚔', 0, -68 + Math.sin(t * 10) * 3);

    ctx.save();
    ctx.scale(en.dir, 1);
    const fIdx = Math.floor(en.phase % 6);
    if (en.kind === 'boar') {
      const s = this.getSprite('animal_boar_sheet');
      ctx.filter = 'hue-rotate(-18deg) saturate(1.8) brightness(0.95)';
      if (s) ctx.drawImage(s, fIdx * 212, 0, 212, 170, -36, -54, 72, 54);
    } else if (en.kind === 'wolf') {
      const s = this.getSprite('pet_fox_sheet');
      ctx.filter = 'grayscale(0.75) brightness(0.72) contrast(1.25)';
      if (s) ctx.drawImage(s, fIdx * 222, 0, 222, 150, -36, -48, 72, 48);
    } else {
      const s = this.getSprite('worker_sheet');
      ctx.filter = 'hue-rotate(155deg) saturate(1.9) brightness(0.9)';
      if (s) ctx.drawImage(s, (fIdx % 5) * 320, 0, 320, 384, -24, -56, 48, 56);
    }
    ctx.restore();
    void t;
    const hpR = Math.max(0, en.hp / Math.max(1, en.maxHp));
    ctx.fillStyle = 'rgba(10,16,38,0.86)'; roundRect(ctx, -22, -62, 44, 6, 3); ctx.fill();
    ctx.fillStyle = '#ff5c5c'; roundRect(ctx, -21, -61, Math.max(0, 42 * hpR), 4, 2); ctx.fill();
    ctx.restore();
  }

  drawProjectiles(ctx) {
    if (!this.projectiles.length) return;
    ctx.save();
    for (const pr of this.projectiles) {
      const ang = Math.atan2(pr.ty - pr.y, pr.tx - pr.x);
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.rotate(ang);
      if (pr.isBullet) {
        ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(10, 0); ctx.stroke();
        ctx.fillStyle = '#fff9d6'; ctx.beginPath(); ctx.arc(10, 0, 3.2, 0, 6.29); ctx.fill();
      } else {
        ctx.strokeStyle = '#ffe599'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(10, 0); ctx.stroke();
        ctx.fillStyle = '#ff9c38';
        ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(6, -4); ctx.lineTo(6, 4); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  dogBark(msg, sec = 4.5) {
    if (!this.dog) return;
    this.dog.msg = msg;
    this.dog.msgUntil = performance.now() + sec * 1000;
  }

  startStarBonus(now = performance.now()) {
    this.starBonusUntil = now + 30000;
    this.starBonusGems = [];
    for (let i = 0; i < 7; i++) {
      const ang = (Math.PI * 2 * i) / 7 + Math.random() * 0.5;
      const dist = 120 + Math.random() * 210;
      this.starBonusGems.push({
        x: Math.max(-380, Math.min(380, Math.cos(ang) * dist)),
        y: Math.max(-190, Math.min(270, Math.sin(ang) * dist * 0.72)),
        ph: Math.random() * 6.28,
        rare: i === 0 || Math.random() < 0.25,
      });
    }
    sfx.levelUp();
    this.dogBark('멍! 별똥별이다!', 4);
    this.hooks.onToast?.('✨ 별똥별 보너스 타임 30초! 빛나는 서리 보석을 밟아 주우세요!', 'good');
  }

  updateStarBonus(S, dt, now) {
    if (!S || !this.starBonusGems.length) return;
    const p = this.player;
    for (let i = this.starBonusGems.length - 1; i >= 0; i--) {
      const g = this.starBonusGems[i];
      g.ph += dt * 4;
      if (Math.hypot(p.x - g.x, p.y - g.y) < 42) {
        const gainG = g.rare ? 120 + S.tree * 30 : 45 + S.tree * 15;
        const gainE = g.rare ? 3 : 1;
        S.res.gold = (S.res.gold || 0) + gainG;
        S.res.essence = (S.res.essence || 0) + gainE;
        sfx.coin();
        this.spawnParticles(g.x, g.y - 10, g.rare ? '#ffd84d' : '#9ce6ff', 14, 110, 'spark');
        this.addFloater(g.x, g.y - 38, `+${gainG}G · 정수 +${gainE}`, g.rare ? '#ffd84d' : '#b8f0ff');
        this.starBonusGems.splice(i, 1);
        this.hooks.onHUD?.();
      }
    }
    if (now >= this.starBonusUntil) {
      this.starBonusGems = [];
    }
    this.hooks.onStarBonus?.(this.starBonusGems.length ? Math.max(0, Math.ceil((this.starBonusUntil - now) / 1000)) : 0);
  }

  drawStarGem(ctx, g, t) {
    const bob = Math.sin(t * 5 + g.ph) * 4;
    ctx.save();
    ctx.translate(g.x, g.y + bob);
    ctx.fillStyle = g.rare ? 'rgba(255,216,77,0.35)' : 'rgba(130,225,255,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 6 - bob, 16, 7, 0, 0, 6.29); ctx.fill();
    const sp = this.getSprite(g.rare ? 'item_essence' : 'item_ore');
    if (sp) ctx.drawImage(sp, -16, -24, 32, 32);
    else { ctx.fillStyle = g.rare ? '#ffd84d' : '#9ce6ff'; ctx.beginPath(); ctx.arc(0, -8, 9, 0, 6.29); ctx.fill(); }
    ctx.restore();
  }

  updateTerrainBuffsAndDog(S, dt, now) {
    if (!S) return;
    const p = this.player;
    // 2-5. 거대 화로(불화살 버프 12s) / 얼음 낚시터(빙결 버프 12s)
    if (Math.hypot(p.x - 0, p.y - 215) < 120) {
      if (now >= (this.fireBuffUntil || 0) - 500) {
        this.fireBuffUntil = now + 12000;
        this.addFloater(p.x, p.y - 68, '🔥 불화살 버프 12s!', '#ff9642');
      }
    }
    if (this.piers.some((pr) => Math.hypot(p.x - pr.x, p.y - pr.y) < 120)) {
      if (now >= (this.iceBuffUntil || 0) - 500) {
        this.iceBuffUntil = now + 12000;
        this.addFloater(p.x, p.y - 68, '❄️ 빙결 버프 12s!', '#8ce6ff');
      }
    }
    // 2-4. 설원 푸들 펫 '리치' — 침공 시 적에게 먼저 달려가 물기! 평상시 드롭 줍기(보조 등짐 6칸!)
    if (!this.dog || S.pet?.enabled === false) return;
    const d = this.dog;
    if (!Array.isArray(d.bag)) d.bag = Array.isArray(S.pet?.bag) ? [...S.pet.bag] : [];
    d.biteCd = Math.max(0, (d.biteCd || 0) - dt);
    if (this.raidActive && this.enemies.length > 0) {
      let targetEn = null, bestEd = 9999;
      for (const en of this.enemies) {
        const ed = Math.hypot(en.x - d.x, en.y - d.y);
        if (ed < bestEd) { bestEd = ed; targetEn = en; }
      }
      if (targetEn) {
        const dx = targetEn.x - d.x, dy = targetEn.y - d.y;
        if (bestEd > 32) {
          d.moving = true;
          d.x += (dx / bestEd) * Math.min(bestEd, 245 * dt);
          d.y += (dy / bestEd) * Math.min(bestEd, 245 * dt);
          d.dir = dx >= 0 ? 1 : -1;
          d.phase += dt * 14;
        } else {
          d.moving = false;
          d.dir = dx >= 0 ? 1 : -1;
          if (d.biteCd <= 0) {
            d.biteCd = 0.72;
            d.attackT = 0.34;
            const biteDmg = Math.max(20, Math.round(this.axePower(S) * 16 * (1 + (S.weaponLv || 0) * 0.35)));
            this.damageEnemy(S, targetEn, biteDmg, 'dog');
            this.addFloater(targetEn.x, targetEn.y - 68, `멍! -${biteDmg}`, '#ffd89c');
            if (Math.random() < 0.28) this.dogBark('멍! 저리 가!', 1.8);
          }
        }
        return;
      }
    }
    const cap = this.bagCap(S);
    const dogCap = d.cap || 6;
    let targetX = p.x - p.dir * 38, targetY = p.y + 8;
    if ((p.bag.length < cap || d.bag.length < dogCap) && this.drops.length > 0) {
      for (const dr of this.drops) {
        if (dr.age > 0.3 && Math.hypot(dr.x - p.x, dr.y - p.y) < 110) {
          targetX = dr.x; targetY = dr.y;
          if (Math.hypot(d.x - dr.x, d.y - dr.y) < 24) { dr.magnet = true; }
          break;
        }
      }
    }
    const dx = targetX - d.x, dy = targetY - d.y, dist = Math.hypot(dx, dy);
    if (dist > 8) {
      d.moving = true;
      d.x += (dx / dist) * Math.min(dist, 168 * dt);
      d.y += (dy / dist) * Math.min(dist, 168 * dt);
      d.dir = dx >= 0 ? 1 : -1;
      d.phase += dt * 10;
    } else {
      d.moving = false;
    }
  }

  drawDog(ctx, S, t, atm) {
    const d = this.dog;
    if (!d) return;
    if (d.attackT > 0) d.attackT = Math.max(0, d.attackT - 0.016);
    const hop = d.moving && !(d.attackT > 0) ? Math.abs(Math.sin(d.phase)) * 2.2 : 0;
    this.drawShadow(ctx, d.x, d.y + 2, 18, 6.5, atm);
    ctx.save();
    ctx.translate(d.x, d.y - hop);
    ctx.scale(d.dir, 1);
    const sp = this.getSprite('pet_poodle_sheet');
    if (sp) {
      // 프레임 0~3: 걷기 / 프레임 4: 웅크림 준비 / 프레임 5: 도약 물기 공격!
      const fIdx = d.attackT > 0 ? (d.attackT > 0.18 ? 4 : 5) : (d.moving ? Math.floor(d.phase % 4) : 0);
      const cache = this.dogFrames || (this.dogFrames = {});
      const dw = 58, dh = 46;
      const cf = this.getSheetFrame(cache, 'pet_poodle_sheet', 240, 190, fIdx, dw, dh);
      if (cf) ctx.drawImage(cf, -dw / 2, -dh + 6, dw, dh);
      else ctx.drawImage(sp, fIdx * 240, 0, 240, 190, -dw / 2, -dh + 6, dw, dh);
    } else {
      ctx.fillStyle = '#925832'; ctx.beginPath(); ctx.ellipse(0, -12, 12, 8, 0, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(9, -17, 6, 0, 6.29); ctx.fill();
    }
    ctx.restore();
    ctx.save();
    const nearPad = ZONES.some((z) => Math.hypot(d.x - z.x, d.y - (z.y + (z.id === 'market' ? -44 : 44))) < 56) || Math.hypot(d.x, d.y - 46) < 56;
    const labelY = nearPad ? d.y - 54 : d.y - 42;
    ctx.globalAlpha = nearPad ? 0.65 : 1;
    ctx.font = '700 9.5px system-ui, sans-serif'; ctx.textAlign = 'center';
    const petName = (S?.pet?.name || '리치').slice(0, 8);
    const bagLen = d.bag?.length || 0;
    const label = bagLen > 0 ? `${petName} (${bagLen}/${d.cap || 6})` : petName;
    ctx.lineWidth = 2.6; ctx.strokeStyle = 'rgba(10,16,38,0.88)';
    ctx.strokeText(label, d.x, labelY); ctx.fillStyle = bagLen > 0 ? '#ffe599' : '#f2d8bf'; ctx.fillText(label, d.x, labelY);
    ctx.globalAlpha = 1;
    if (d.msg && performance.now() < d.msgUntil) {
      const mw = Math.max(66, d.msg.length * 9.5);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      roundRect(ctx, d.x - mw / 2, labelY - 26, mw, 20, 10); ctx.fill();
      ctx.fillStyle = '#142038'; ctx.fillText(d.msg, d.x, labelY - 13);
    }
    ctx.restore();
    void t;
  }

  drawMiniHp(ctx, x, y, ratio, label = '') {
    ctx.save();
    ctx.fillStyle = 'rgba(10,16,38,0.82)'; roundRect(ctx, x - 24, y, 48, 7, 3.5); ctx.fill();
    ctx.fillStyle = '#7de89c'; roundRect(ctx, x - 23, y + 1, Math.max(0, 46 * ratio), 5, 2.5); ctx.fill();
    if (label) {
      ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,16,38,0.9)'; ctx.strokeText(label, x, y - 4);
      ctx.fillStyle = '#ffe599'; ctx.fillText(label, x, y - 4);
    }
    ctx.restore();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
