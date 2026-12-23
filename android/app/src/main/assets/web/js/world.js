// 설원의 세계수 v2.0 — 100% 풀스크린 2.5D 아케이드 생존·채집·건설 월드 엔진
import { ZONES, TREE_NAMES, treeCost, zoneCost } from './data.js';
import { sfx } from './audio.js';

const MAP_W = 660;
const MAP_H = 540;
const SEA_Y = 390; // 남쪽 겨울 바다 경계

const SKY_GROUND = {
  aurora: { snow1: '#dce8fa', snow2: '#b7cbe8', snow3: '#95afd4', tint: 'rgba(60, 220, 175, 0.08)', flake: '#ffffff' },
  dawn: { snow1: '#f2dfd8', snow2: '#d9bac4', snow3: '#b995b0', tint: 'rgba(255, 140, 95, 0.1)', flake: '#fff2ec' },
  meteor: { snow1: '#c5d6f2', snow2: '#9ab2de', snow3: '#758fc4', tint: 'rgba(110, 150, 255, 0.1)', flake: '#e6f0ff' },
  blossom: { snow1: '#f2e0ee', snow2: '#d8bdd9', snow3: '#b997c2', tint: 'rgba(255, 145, 200, 0.1)', flake: '#ffd6eb' },
};
const LIGHT_PAL = {
  gold: { glow: '255,190,85', glow2: '255,130,45', leaf1: '#ffbe4d', leaf2: '#ff9036', leaf3: '#fff0a8' },
  emerald: { glow: '90,240,175', glow2: '45,185,135', leaf1: '#68e8a8', leaf2: '#3ec78d', leaf3: '#ccffe6' },
  glacier: { glow: '110,210,255', glow2: '60,150,245', leaf1: '#7dd4ff', leaf2: '#4ea8f5', leaf3: '#e0f7ff' },
  sakura: { glow: '255,150,200', glow2: '235,95,160', leaf1: '#ff9ec8', leaf2: '#f06ea8', leaf3: '#ffe3f0' },
};

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

export class SnowWorld {
  constructor(canvas, hooks) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.hooks = hooks; // { getState, getVisit, onSyncDirty, onAch, onHUD, onToast }
    this.w = 0; this.h = 0; this.dpr = 1;

    // 카메라 & 흔들림
    this.cam = { x: 0, y: 40, shake: 0 };

    // 플레이어
    this.player = {
      x: 0, y: 205, vx: 0, vy: 0, dir: 1, walk: 0,
      swing: 0, swingTool: 'axe', swingCd: 0,
      bag: [], // [{ type: 'wood'|'meat'|'ore'|'essence' }]
      stepAcc: 0,
    };

    // 입력 (조이스틱 + 키보드)
    this.keys = {};
    this.joy = { active: false, id: null, ox: 0, oy: 0, cx: 0, cy: 0, dx: 0, dy: 0 };

    // 월드 오브젝트
    this.trees = [];
    this.animals = [];
    this.ores = [];
    this.plots = [];      // 농사 밭 6칸
    this.shells = [];     // 갯벌 해루질 스팟
    this.piers = [{ x: -115, y: SEA_Y + 12 }, { x: 115, y: SEA_Y + 12 }];
    this.fishTimer = 0;
    this.fishingPier = null;
    this.drops = [];      // 바닥 드롭 아이템
    this.flying = [];     // 포물선 비행 아이템
    this.particles = [];
    this.floaters = [];
    this.footprints = [];
    this.workers = [];    // AI 일꾼
    this.pets = [];       // 눈여우, 북극곰
    this.snow = [];
    this.zoneDepositAcc = 0;
    this.sellAcc = 0;
    this.blizzardAlpha = 0;

    this.initField();
    this.bindInput();
  }

  initField() {
    const r = rng(20261224);
    this.trees = [];
    // 맵 외곽을 빙 둘러싼 풍성한 소나무 숲 (중앙 마을 구역 제외)
    for (let i = 0; i < 62; i++) {
      let x = (r() * 2 - 1) * (MAP_W - 60);
      let y = (r() * 2 - 1) * (MAP_H - 60);
      if (Math.hypot(x, y) < 275) {
        const a = Math.atan2(y, x) || r() * 6.28;
        const d = 295 + r() * 250;
        x = Math.cos(a) * d;
        y = Math.sin(a) * d * 0.85;
      }
      x = Math.max(-MAP_W + 45, Math.min(MAP_W - 45, x));
      y = Math.max(-MAP_H + 45, Math.min(MAP_H - 45, y));
      if (y > SEA_Y - 65) y = -Math.abs(y); // 바닷가 쪽은 나무 비움
      if (x < -190 && x > -410 && y > 160 && y < 330) continue; // 농사 밭 자리 비움
      // 겹침 방지
      if (this.trees.some((t) => Math.hypot(t.x - x, t.y - y) < 46)) continue;
      this.trees.push({
        x, y, hp: 3, maxHp: 3, scale: 0.85 + r() * 0.35,
        shake: 0, dead: false, respawn: 0, tint: r() < 0.5 ? '#265c4b' : '#1f4e45',
      });
    }

    // 야생 동물 (순록 + 설원 멧돼지)
    this.animals = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 0.3;
      const d = 310 + (i % 3) * 75;
      const kind = i % 3 === 0 ? 'boar' : 'deer';
      this.animals.push({
        kind,
        x: Math.cos(a) * d, y: Math.sin(a) * d * 0.82,
        tx: Math.cos(a) * d, ty: Math.sin(a) * d * 0.82,
        dir: 1, wait: 1 + r() * 2, phase: r() * 6.28,
        hp: kind === 'boar' ? 4 : 3, maxHp: kind === 'boar' ? 4 : 3,
        shake: 0, dead: false, respawn: 0,
      });
    }

    // 빙하 수정 광맥
    const oreSpots = [[-470, -340], [-360, -390], [380, -380], [490, -310], [-510, 260], [500, 280], [0, -430]];
    this.ores = oreSpots.map(([x, y]) => ({
      x, y, hp: 4, maxHp: 4, shake: 0, dead: false, respawn: 0,
    }));

    // 농사 밭 6칸 (서남쪽 따뜻한 온실 밭)
    this.plots = [];
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3; col++) {
        this.plots.push({
          x: -365 + col * 62,
          y: 215 + row * 56,
          stage: 2, // 처음부터 1번은 바로 수확 가능하게!
          grow: 0,
        });
      }
    }

    // 갯벌 해루질 조개/전복 스팟 (겨울 해변 물가)
    this.shells = [];
    for (let i = 0; i < 10; i++) {
      const sx = -480 + i * 105 + (i % 2 ? 18 : -12);
      if (Math.abs(sx) < 155) continue; // 부두 자리 비움
      this.shells.push({
        x: sx, y: SEA_Y - 12 + (i % 3) * 11,
        alive: true, respawn: 0, kind: i % 2 ? 'clam' : 'crab',
      });
    }
  }

  bindInput() {
    window.addEventListener('keydown', (e) => { this.keys[e.code] = true; });
    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    this.c.addEventListener('pointerdown', (e) => {
      if (this.joy.active) return;
      this.c.setPointerCapture(e.pointerId);
      this.joy = { active: true, id: e.pointerId, ox: e.clientX, oy: e.clientY, cx: e.clientX, cy: e.clientY, dx: 0, dy: 0 };
    });
    this.c.addEventListener('pointermove', (e) => {
      if (!this.joy.active || e.pointerId !== this.joy.id) return;
      const dx = e.clientX - this.joy.ox;
      const dy = e.clientY - this.joy.oy;
      const len = Math.hypot(dx, dy);
      const maxR = 54;
      const cl = Math.min(len, maxR);
      const nx = len > 4 ? dx / len : 0;
      const ny = len > 4 ? dy / len : 0;
      this.joy.cx = this.joy.ox + nx * cl;
      this.joy.cy = this.joy.oy + ny * cl;
      this.joy.dx = len > 8 ? nx * (cl / maxR) : 0;
      this.joy.dy = len > 8 ? ny * (cl / maxR) : 0;
    });
    const endJoy = (e) => {
      if (this.joy.active && e.pointerId === this.joy.id) {
        this.joy.active = false; this.joy.dx = 0; this.joy.dy = 0;
      }
    };
    this.c.addEventListener('pointerup', endJoy);
    this.c.addEventListener('pointercancel', endJoy);
  }

  resize() {
    const r = this.c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(10, Math.round(r.width)), h = Math.max(10, Math.round(r.height));
    if (w !== this.w || h !== this.h || dpr !== this.dpr) {
      this.w = w; this.h = h; this.dpr = dpr;
      this.c.width = w * dpr; this.c.height = h * dpr;
      this.snow = Array.from({ length: Math.min(110, Math.round((w * h) / 4800)) }, () => ({
        x: Math.random() * w, y: Math.random() * h, r: 1 + Math.random() * 2, vy: 28 + Math.random() * 34, vx: -10 + Math.random() * 20, ph: Math.random() * 6.28,
      }));
    }
  }

  bagCap(S) { return 12 + (S.upg?.bag || 0) * 5; }
  moveSpeed(S) { return 165 + (S.upg?.speed || 0) * 14; }
  axePower(S) { return 1 + (S.upg?.axe || 0) * 0.45; }

  spawnParticles(x, y, color, count = 8, up = 70) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 35 + Math.random() * 80;
      this.particles.push({
        x, y, z: 8 + Math.random() * 14,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.6, vz: up + Math.random() * 70,
        r: 2.2 + Math.random() * 3, color, life: 0.45 + Math.random() * 0.35, maxLife: 0.8,
      });
    }
  }

  addFloater(x, y, text, color = '#ffe599') {
    this.floaters.push({ x, y, text, color, life: 1.15 });
  }

  spawnDrop(x, y, type, count = 1) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 16 + Math.random() * 26;
      this.drops.push({
        type, x, y, tx: x + Math.cos(a) * d, ty: y + Math.sin(a) * d,
        z: 10, vz: 110 + Math.random() * 50, age: 0, magnet: false,
      });
    }
  }

  spawnFlying(x, y, tx, ty, type, onArrive) {
    this.flying.push({ sx: x, sy: y, tx, ty, t: 0, dur: 0.32, type, onArrive });
  }

  // ---------- 업데이트 루프 ----------
  update(dt, now, rt) {
    const visit = this.hooks.getVisit();
    const S = this.hooks.getState();
    if (!S) return;
    const view = visit ? visit.v : S;
    const isVisit = !!visit;

    // 1. 이동 벡터
    let ix = this.joy.dx, iy = this.joy.dy;
    if (this.keys.KeyW || this.keys.ArrowUp) iy -= 1;
    if (this.keys.KeyS || this.keys.ArrowDown) iy += 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) ix -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) ix += 1;
    const ilen = Math.hypot(ix, iy);
    if (ilen > 1) { ix /= ilen; iy /= ilen; }

    const p = this.player;
    const spd = this.moveSpeed(S);
    p.vx = ix * spd; p.vy = iy * spd;
    p.x = Math.max(-MAP_W + 24, Math.min(MAP_W - 24, p.x + p.vx * dt));
    // 부두 위에서는 바다 끝까지 갈 수 있고, 일반 해변은 물가까지만
    const onPier = this.piers.some((pr) => Math.abs(p.x - pr.x) < 28);
    const maxY = onPier ? SEA_Y + 34 : SEA_Y + 6;
    p.y = Math.max(-MAP_H + 24, Math.min(maxY, p.y + p.vy * dt));

    // 중앙 세계수 줄기 충돌 밀어내기
    const td = Math.hypot(p.x, p.y);
    if (td < 34 && td > 0.01) { p.x = (p.x / td) * 34; p.y = (p.y / td) * 34; }

    if (ilen > 0.08) {
      if (Math.abs(ix) > 0.08) p.dir = ix > 0 ? 1 : -1;
      p.walk += dt * 11;
      p.stepAcc += dt;
      if (p.stepAcc > 0.16) {
        p.stepAcc = 0;
        this.footprints.push({ x: p.x + (Math.random() - 0.5) * 6, y: p.y + 2, life: 4.0 });
      }
    } else {
      p.walk = 0;
    }

    // 카메라 부드럽게 추적
    this.cam.x += (p.x - this.cam.x) * Math.min(1, dt * 7);
    this.cam.y += (p.y - this.cam.y) * Math.min(1, dt * 7);
    if (this.cam.shake > 0) this.cam.shake = Math.max(0, this.cam.shake - dt * 28);

    // 2. 도끼/사냥/채광 자동 액션 (내 마을에서만)
    if (p.swing > 0) p.swing = Math.max(0, p.swing - dt * 4.2);
    if (p.swingCd > 0) p.swingCd = Math.max(0, p.swingCd - dt);

    if (!isVisit) {
      this.handleHarvest(S, dt);
      this.handleFarmAndSea(S, dt);
      this.handleDrops(S, dt);
      this.handleZones(S, dt);
      this.updateWorkers(S, dt);
    }

    // 3. 나무·동물·광맥 리스폰 & 동물 배회
    for (const tr of this.trees) {
      if (tr.shake > 0) tr.shake = Math.max(0, tr.shake - dt * 5);
      if (tr.dead) {
        tr.respawn -= dt;
        if (tr.respawn <= 0) { tr.dead = false; tr.hp = tr.maxHp; this.spawnParticles(tr.x, tr.y, '#9ef0b8', 6, 40); }
      }
    }
    for (const an of this.animals) {
      if (an.shake > 0) an.shake = Math.max(0, an.shake - dt * 5);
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
          const ang = Math.random() * 6.28;
          const dist = 60 + Math.random() * 90;
          an.tx = Math.max(-MAP_W + 50, Math.min(MAP_W - 50, an.x + Math.cos(ang) * dist));
          an.ty = Math.max(-MAP_H + 50, Math.min(MAP_H - 50, an.y + Math.sin(ang) * dist));
          if (Math.hypot(an.tx, an.ty) < 260) { an.tx *= 1.4; an.ty *= 1.4; }
        } else {
          const sp = an.kind === 'boar' ? 42 : 52;
          an.x += (dx / d) * sp * dt; an.y += (dy / d) * sp * dt;
          an.dir = dx >= 0 ? 1 : -1;
          an.phase += dt * 9;
        }
      }
    }
    for (const o of this.ores) {
      if (o.shake > 0) o.shake = Math.max(0, o.shake - dt * 5);
      if (o.dead) {
        o.respawn -= dt;
        if (o.respawn <= 0) { o.dead = false; o.hp = o.maxHp; }
      }
    }

    // 4. 겨울 펫 (눈여우 Lv.2+, 아기 북극곰 Lv.5+)
    this.syncPets(view.tree || 1);
    for (const pt of this.pets) {
      if (pt.wait > 0) pt.wait -= dt;
      else {
        const dx = pt.tx - pt.x, dy = pt.ty - pt.y, d = Math.hypot(dx, dy);
        if (d < 8) {
          pt.wait = 1.4 + Math.random() * 2;
          const a = Math.random() * 6.28, rad = 60 + Math.random() * 120;
          pt.tx = Math.cos(a) * rad; pt.ty = Math.sin(a) * rad;
        } else {
          const sp = pt.kind === 'fox' ? 70 : 44;
          pt.x += (dx / d) * sp * dt; pt.y += (dy / d) * sp * dt;
          pt.dir = dx >= 0 ? 1 : -1; pt.phase += dt * 11;
        }
      }
    }

    // 5. 비행 아이템 · 파티클 · 발자국 · 플로터
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.t += dt / f.dur;
      if (f.t >= 1) {
        if (f.onArrive) f.onArrive();
        this.flying.splice(i, 1);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.z += pt.vz * dt; pt.vz -= 320 * dt;
      if (pt.z < 0) { pt.z = 0; pt.vz *= -0.3; pt.vx *= 0.6; pt.vy *= 0.6; }
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.footprints.length - 1; i >= 0; i--) {
      this.footprints[i].life -= dt;
      if (this.footprints[i].life <= 0) this.footprints.splice(i, 1);
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      this.floaters[i].life -= dt; this.floaters[i].y -= dt * 32;
      if (this.floaters[i].life <= 0) this.floaters.splice(i, 1);
    }

    // 눈보라 알파
    const wantBz = (!isVisit && rt.blizzard) ? 1 : 0;
    this.blizzardAlpha += (wantBz - this.blizzardAlpha) * Math.min(1, dt * 2);
  }

  handleHarvest(S, dt) {
    const p = this.player;
    if (p.swingCd > 0) return;

    // 가장 가까운 채집 대상 찾기 (나무 / 동물 / 광맥)
    let best = null, bestD = 62, kind = '';
    for (const t of this.trees) {
      if (t.dead) continue;
      const d = Math.hypot(t.x - p.x, t.y - p.y);
      if (d < bestD) { bestD = d; best = t; kind = 'tree'; }
    }
    for (const a of this.animals) {
      if (a.dead) continue;
      const d = Math.hypot(a.x - p.x, a.y - p.y);
      if (d < bestD + 8) { bestD = d; best = a; kind = 'animal'; }
    }
    for (const o of this.ores) {
      if (o.dead) continue;
      const d = Math.hypot(o.x - p.x, o.y - p.y);
      if (d < bestD) { bestD = d; best = o; kind = 'ore'; }
    }

    if (!best) return;
    p.dir = best.x >= p.x ? 1 : -1;
    p.swing = 1;
    p.swingCd = 0.36;
    p.swingTool = kind === 'ore' ? 'pick' : kind === 'animal' ? 'spear' : 'axe';
    const dmg = this.axePower(S);
    best.hp -= dmg;
    best.shake = 1;
    this.cam.shake = Math.max(this.cam.shake, 3.5);

    if (kind === 'tree') {
      sfx.chop();
      this.spawnParticles(best.x, best.y - 16, '#d99a5b', 6, 85);
      this.spawnParticles(best.x, best.y - 24, '#ffffff', 4, 65);
      if (best.hp <= 0) {
        best.dead = true; best.respawn = 12;
        sfx.timber();
        this.cam.shake = 6;
        this.spawnParticles(best.x, best.y - 18, '#3d8267', 12, 110);
        this.spawnDrop(best.x, best.y, 'wood', 3);
        S.stats.treesChopped = (S.stats.treesChopped || 0) + 1;
        this.hooks.onAch();
      }
    } else if (kind === 'animal') {
      sfx.hunt();
      this.spawnParticles(best.x, best.y - 10, '#ff8a7a', 7, 80);
      if (best.hp <= 0) {
        best.dead = true; best.respawn = 16;
        this.cam.shake = 6;
        this.spawnDrop(best.x, best.y, 'meat', best.kind === 'boar' ? 4 : 3);
        S.stats.hunted = (S.stats.hunted || 0) + 1;
        this.hooks.onAch();
      }
    } else if (kind === 'ore') {
      sfx.mine();
      this.spawnParticles(best.x, best.y - 12, '#a8e6ff', 7, 90);
      if (best.hp <= 0) {
        best.dead = true; best.respawn = 20;
        this.cam.shake = 6;
        this.spawnDrop(best.x, best.y, 'ore', 2);
        this.spawnDrop(best.x, best.y, 'essence', 1);
      }
    }
    void dt;
  }

  handleDrops(S, dt) {
    const p = this.player;
    const cap = this.bagCap(S);
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.age += dt;
      if (d.z > 0 || d.vz > 0) {
        d.x += (d.tx - d.x) * Math.min(1, dt * 8);
        d.y += (d.ty - d.y) * Math.min(1, dt * 8);
        d.z += d.vz * dt; d.vz -= 420 * dt;
        if (d.z <= 0) { d.z = 0; d.vz = 0; }
      }
      const dist = Math.hypot(p.x - d.x, p.y - d.y);
      if (d.age > 0.18 && dist < 85 && (d.type === 'essence' || p.bag.length < cap)) {
        d.magnet = true;
      }
      if (d.magnet) {
        const dx = p.x - d.x, dy = p.y - d.y, len = Math.max(1, Math.hypot(dx, dy));
        d.x += (dx / len) * 380 * dt;
        d.y += (dy / len) * 380 * dt;
        if (len < 16) {
          sfx.pop();
          if (d.type === 'essence') {
            S.res.essence += 1;
            this.addFloater(p.x, p.y - 36, '+1 태양 정수', '#ffe066');
          } else {
            p.bag.push(d.type);
            S.res[d.type] = (S.res[d.type] || 0) + 1;
          }
          this.drops.splice(i, 1);
          this.hooks.onHUD();
        }
      }
    }
  }

  // 플레이어가 건설 존 / 교역소 / 세계수 제단 위에 서면 자동 투입!
  handleZones(S, dt) {
    const p = this.player;
    this.sellAcc = Math.max(0, this.sellAcc - dt);
    this.zoneDepositAcc = Math.max(0, this.zoneDepositAcc - dt);

    // 1. 교역소 판매 패드 (교역소 아래쪽 황금 패드)
    const mkt = ZONES.find((z) => z.id === 'market');
    const sellX = mkt.x, sellY = mkt.y + 44;
    if (Math.hypot(p.x - sellX, p.y - sellY) < 42 && p.bag.length > 0 && this.sellAcc <= 0) {
      const idx = p.bag.findIndex((t) => ['wood', 'meat', 'crop', 'fish', 'shell', 'ore'].includes(t));
      if (idx >= 0) {
        const item = p.bag.splice(idx, 1)[0];
        if (S.res[item] > 0) S.res[item]--;
        const lv = S.fac.market || 0;
        const baseP = { wood: 5, crop: 8, meat: 10, ore: 12, fish: 14, shell: 16 }[item] || 5;
        const price = baseP + lv * 2;
        this.sellAcc = 0.085;
        sfx.throwItem();
        this.spawnFlying(p.x, p.y - 24, mkt.x, mkt.y - 10, item, () => {
          S.res.gold += price;
          S.stats.goldEarned = (S.stats.goldEarned || 0) + price;
          sfx.coin();
          this.addFloater(mkt.x, mkt.y - 24, `+${price}G`, '#ffd84d');
          this.hooks.onHUD();
          this.hooks.onAch();
        });
      }
    }

    // 2. 중앙 세계수 제단 패드 (y = +58)
    if (S.tree < 10 && Math.hypot(p.x - 0, p.y - 58) < 44 && this.zoneDepositAcc <= 0) {
      const cost = treeCost(S.tree);
      if (!S.treeProg) S.treeProg = {};
      const needKey = Object.keys(cost).find((k) => cost[k] > 0 && (S.treeProg[k] || 0) < cost[k] && (S.res[k] || 0) >= 1);
      if (needKey) {
        const step = Math.min(Math.max(1, Math.ceil(cost[needKey] / 12)), cost[needKey] - (S.treeProg[needKey] || 0), Math.floor(S.res[needKey]));
        S.res[needKey] -= step;
        // 등짐에서도 제거
        for (let c = 0; c < step; c++) { const bi = p.bag.indexOf(needKey); if (bi >= 0) p.bag.splice(bi, 1); }
        S.treeProg[needKey] = (S.treeProg[needKey] || 0) + step;
        this.zoneDepositAcc = 0.09;
        sfx.throwItem();
        this.spawnFlying(p.x, p.y - 22, 0, -18, needKey, () => {
          // 완료 체크
          const done = Object.entries(cost).every(([k, v]) => (S.treeProg[k] || 0) >= v);
          if (done) {
            S.tree++;
            S.treeProg = {};
            sfx.levelUp();
            this.cam.shake = 10;
            this.spawnParticles(0, -40, '#ffe066', 28, 160);
            this.addFloater(0, -85, `세계수 Lv.${S.tree} ${TREE_NAMES[S.tree]}!`, '#ffd84d');
            this.hooks.onToast(`세계수가 Lv.${S.tree} (${TREE_NAMES[S.tree]})로 성장했어요!`, 'good');
            this.hooks.onAch();
            this.hooks.onSyncDirty();
          }
          this.hooks.onHUD();
        });
      }
    }

    // 3. 6개 시설 건설/업그레이드 존 패드
    for (const z of ZONES) {
      if (this.zoneDepositAcc > 0) break;
      const padX = z.x, padY = z.y + (z.id === 'market' ? -42 : 42);
      if (Math.hypot(p.x - padX, p.y - padY) < 40) {
        const lv = S.fac[z.id] || 0;
        const maxLv = Math.min(15, S.tree * 2 + 1);
        if (lv >= maxLv) continue;
        const cost = zoneCost(z.id, lv);
        if (!S.zoneProg) S.zoneProg = {};
        if (!S.zoneProg[z.id]) S.zoneProg[z.id] = {};
        const prog = S.zoneProg[z.id];
        const needKey = Object.keys(cost).find((k) => (prog[k] || 0) < cost[k] && (S.res[k] || 0) >= 1);
        if (needKey) {
          const step = Math.min(Math.max(1, Math.ceil(cost[needKey] / 10)), cost[needKey] - (prog[needKey] || 0), Math.floor(S.res[needKey]));
          S.res[needKey] -= step;
          for (let c = 0; c < step; c++) { const bi = p.bag.indexOf(needKey); if (bi >= 0) p.bag.splice(bi, 1); }
          prog[needKey] = (prog[needKey] || 0) + step;
          this.zoneDepositAcc = 0.09;
          sfx.throwItem();
          this.spawnFlying(p.x, p.y - 22, z.x, z.y - 12, needKey, () => {
            const done = Object.entries(cost).every(([k, v]) => (prog[k] || 0) >= v);
            if (done) {
              S.fac[z.id] = (S.fac[z.id] || 0) + 1;
              S.zoneProg[z.id] = {};
              sfx.upgrade();
              this.cam.shake = 7;
              this.spawnParticles(z.x, z.y - 18, z.color, 20, 120);
              this.addFloater(z.x, z.y - 42, `${z.name} Lv.${S.fac[z.id]}!`, '#9ef5c0');
              this.hooks.onToast(`${z.name} Lv.${S.fac[z.id]} 완성!`, 'good');
              this.hooks.onAch();
              this.hooks.onSyncDirty();
            }
            this.hooks.onHUD();
          });
        }
      }
    }
  }

  // ---------- AI 일꾼 (실제로 맵을 뛰어다니며 벌목·사냥·납품!) ----------
  updateWorkers(S, dt) {
    const want = (S.upg?.workers || 0) + Math.floor((S.fac.lumber || 0) / 2) + Math.floor((S.fac.housing || 0) / 2);
    const capped = Math.min(8, want);
    while (this.workers.length < capped) {
      const a = Math.random() * 6.28;
      this.workers.push({
        x: Math.cos(a) * 90, y: Math.sin(a) * 90, dir: 1, walk: 0,
        state: 'seek', target: null, carry: null, timer: 0,
        coat: ['#e06353', '#528ad4', '#5db373', '#d9a03d', '#946fd4'][this.workers.length % 5],
      });
    }
    for (const w of this.workers) {
      if (w.state === 'seek') {
        const pool = [...this.trees.filter((t) => !t.dead), ...this.animals.filter((a) => !a.dead)];
        if (pool.length) {
          w.target = pool[Math.floor(Math.random() * pool.length)];
          w.state = 'go';
        }
      } else if (w.state === 'go') {
        if (!w.target || w.target.dead) { w.state = 'seek'; continue; }
        const dx = w.target.x - w.x, dy = w.target.y - w.y, d = Math.hypot(dx, dy);
        if (d < 34) { w.state = 'work'; w.timer = 1.2; }
        else { w.x += (dx / d) * 115 * dt; w.y += (dy / d) * 115 * dt; w.dir = dx >= 0 ? 1 : -1; w.walk += dt * 10; }
      } else if (w.state === 'work') {
        w.timer -= dt;
        if (w.timer <= 0) {
          w.carry = w.target?.kind ? 'meat' : 'wood';
          w.state = 'return';
        }
      } else if (w.state === 'return') {
        const dx = 0 - w.x, dy = 80 - w.y, d = Math.hypot(dx, dy);
        if (d < 36) {
          const amt = 2;
          S.res[w.carry] = (S.res[w.carry] || 0) + amt;
          this.addFloater(w.x, w.y - 26, `+${amt}`, w.carry === 'meat' ? '#ff8a7a' : '#e5a35c');
          w.carry = null; w.state = 'seek';
          this.hooks.onHUD();
        } else {
          w.x += (dx / d) * 115 * dt; w.y += (dy / d) * 115 * dt; w.dir = dx >= 0 ? 1 : -1; w.walk += dt * 10;
        }
      }
    }
  }

  syncPets(treeLv) {
    if (treeLv >= 2 && !this.pets.some((p) => p.kind === 'fox')) {
      this.pets.push({ kind: 'fox', x: -70, y: 60, tx: 70, ty: 80, dir: 1, wait: 1, phase: 0 });
    }
    if (treeLv >= 5 && !this.pets.some((p) => p.kind === 'bear')) {
      this.pets.push({ kind: 'bear', x: 85, y: 50, tx: -80, ty: 90, dir: -1, wait: 1, phase: 0 });
    }
  }

  // ---------- 2.5D 풀스크린 렌더링 ----------
  draw(t, dt, rt) {
    this.resize();
    const { ctx, w: W, h: H, dpr } = this;
    const visit = this.hooks.getVisit();
    const S = this.hooks.getState();
    const view = visit ? visit.v : S;
    if (!view) return;
    const style = view.style || { sky: 'aurora', light: 'gold', decor: [] };
    const sg = SKY_GROUND[style.sky] || SKY_GROUND.aurora;
    const lp = LIGHT_PAL[style.light] || LIGHT_PAL.gold;
    const decor = style.decor || [];

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 배경 설원 그라데이션
    const bg = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, Math.max(W, H) * 0.85);
    bg.addColorStop(0, sg.snow1);
    bg.addColorStop(0.6, sg.snow2);
    bg.addColorStop(1, sg.snow3);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    const sx = (Math.random() - 0.5) * this.cam.shake;
    const sy = (Math.random() - 0.5) * this.cam.shake;
    ctx.translate(Math.round(W / 2 - this.cam.x + sx), Math.round(H / 2 - this.cam.y + sy));

    // 눈밭 언덕 곡선 & 경계선 + 겨울 바다/갯벌 + 농사 밭 + 부두
    this.drawGround(ctx, view, lp, sg, t);
    this.drawFarmAndSea(ctx, t);

    // 발자국
    for (const fp of this.footprints) {
      ctx.fillStyle = `rgba(110, 138, 185, ${Math.min(0.35, fp.life * 0.12)})`;
      ctx.beginPath(); ctx.ellipse(fp.x, fp.y, 4, 2.5, 0, 0, 6.29); ctx.fill();
    }

    // 바닥 상호작용 패드 (내 마을에서만 표시)
    if (!visit) {
      this.drawPads(ctx, S, t);
    }

    // 바닥 드롭 아이템
    for (const d of this.drops) {
      this.drawItemIcon(ctx, d.x, d.y - d.z, d.type, 1.0);
    }

    // Y축 깊이 정렬 (2.5D 입체감!)
    const drawList = [];
    drawList.push({ y: 0, fn: () => this.drawWorldTree(ctx, view.tree || 1, lp, t) });
    for (const z of ZONES) {
      const lv = (view.fac && view.fac[z.id]) || 0;
      drawList.push({ y: z.y, fn: () => this.drawZoneBuilding(ctx, z, lv, t) });
    }
    for (const tr of this.trees) {
      if (!tr.dead) drawList.push({ y: tr.y, fn: () => this.drawPine(ctx, tr) });
    }
    for (const an of this.animals) {
      if (!an.dead) drawList.push({ y: an.y, fn: () => this.drawAnimal(ctx, an) });
    }
    for (const o of this.ores) {
      if (!o.dead) drawList.push({ y: o.y, fn: () => this.drawOre(ctx, o, t) });
    }
    if (decor.includes('snowman')) drawList.push({ y: 40, fn: () => this.drawSnowman(ctx, -95, 40) });
    if (decor.includes('ice_statue')) drawList.push({ y: 40, fn: () => this.drawIceStatue(ctx, 95, 40, t) });
    if (decor.includes('lanterns')) {
      for (const [lx, ly] of [[-120, -40], [120, -40], [-120, 140], [120, 140]]) {
        drawList.push({ y: ly, fn: () => this.drawLantern(ctx, lx, ly, t) });
      }
    }
    if (!visit) {
      for (const w of this.workers) drawList.push({ y: w.y, fn: () => this.drawWorker(ctx, w) });
    }
    for (const pt of this.pets) drawList.push({ y: pt.y, fn: () => this.drawPet(ctx, pt) });
    drawList.push({ y: this.player.y, fn: () => this.drawPlayer(ctx, S, visit) });

    drawList.sort((a, b) => a.y - b.y);
    for (const it of drawList) it.fn();

    // 포물선 비행 아이템
    for (const f of this.flying) {
      const k = f.t;
      const x = f.sx + (f.tx - f.sx) * k;
      const y = f.sy + (f.ty - f.sy) * k - Math.sin(k * Math.PI) * 58;
      this.drawItemIcon(ctx, x, y, f.type, 0.95);
    }

    // 파티클
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y - pt.z, pt.r, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 떠오르는 텍스트
    ctx.textAlign = 'center'; ctx.font = '800 14px system-ui, sans-serif';
    for (const fl of this.floaters) {
      ctx.globalAlpha = Math.min(1, fl.life * 1.4);
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(15,22,45,0.8)'; ctx.strokeText(fl.text, fl.x, fl.y);
      ctx.fillStyle = fl.color; ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;

    ctx.restore();

    // 화면 전체 눈송이 + 오로라 틴트 + 눈보라 오버레이
    ctx.fillStyle = sg.tint;
    ctx.fillRect(0, 0, W, H);
    const bz = this.blizzardAlpha;
    ctx.fillStyle = sg.flake;
    for (const f of this.snow) {
      f.y += f.vy * (1 + bz * 3) * dt;
      f.x += (f.vx + bz * 260 + Math.sin(t + f.ph) * 12) * dt;
      if (f.y > H + 6) { f.y = -6; f.x = Math.random() * W; }
      if (f.x > W + 10) f.x = -10;
      if (f.x < -10) f.x = W + 10;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.29); ctx.fill();
    }
    if (bz > 0.02) {
      ctx.fillStyle = `rgba(210, 228, 255, ${0.26 * bz})`;
      ctx.fillRect(0, 0, W, H);
    }

    // 가상 조이스틱 렌더링
    if (this.joy.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2.5;
      ctx.fillStyle = 'rgba(12,20,46,0.32)';
      ctx.beginPath(); ctx.arc(this.joy.ox, this.joy.oy, 52, 0, 6.29); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,220,130,0.85)';
      ctx.beginPath(); ctx.arc(this.joy.cx, this.joy.cy, 22, 0, 6.29); ctx.fill();
      ctx.restore();
    } else if (!visit && (S.stats?.treesChopped || 0) < 2) {
      // 초반 1회만 조작 힌트
      ctx.save();
      ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(12, 20, 48, 0.78)';
      roundRect(ctx, W / 2 - 145, H - 96, 290, 32, 16); ctx.fill();
      ctx.fillStyle = '#fff3cf';
      ctx.fillText('화면을 드래그(또는 WASD)해 나무를 베고 사냥하세요!', W / 2, H - 75);
      ctx.restore();
    }
    void rt;
  }

  drawGround(ctx, view, lp, sg, t) {
    // 외곽 울타리 경계
    ctx.strokeStyle = 'rgba(110, 140, 190, 0.45)';
    ctx.lineWidth = 6;
    roundRect(ctx, -MAP_W, -MAP_H, MAP_W * 2, MAP_H * 2, 48);
    ctx.stroke();

    // 눈 언덕 장식
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (const [x, y, rx, ry] of [[-320, -180, 140, 65], [340, -140, 160, 70], [-280, 260, 150, 60], [310, 240, 130, 55]]) {
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.29); ctx.fill();
    }

    // 중앙 세계수 온기 안전지대 (따뜻한 오라로 눈이 녹아 포근한 광장!)
    const warmR = 175 + (view.tree || 1) * 14 + Math.sin(t * 2) * 4;
    const g = ctx.createRadialGradient(0, 0, 20, 0, 0, warmR);
    g.addColorStop(0, `rgba(${lp.glow}, 0.52)`);
    g.addColorStop(0.55, `rgba(${lp.glow2}, 0.22)`);
    g.addColorStop(1, `rgba(${lp.glow2}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, warmR, 0, 6.29); ctx.fill();

    // 중앙 돌 광장 링
    ctx.fillStyle = 'rgba(235, 224, 202, 0.55)';
    ctx.beginPath(); ctx.ellipse(0, 8, 92, 68, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = `rgba(${lp.glow}, 0.65)`;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, 8, 92, 68, 0, 0, 6.29); ctx.stroke();
    void sg;
  }

  drawPads(ctx, S, t) {
    const pulse = 0.75 + 0.25 * Math.sin(t * 4);
    // 1. 세계수 제단 패드
    if (S.tree < 10) {
      const cost = treeCost(S.tree);
      const prog = S.treeProg || {};
      const tot = Object.values(cost).reduce((a, b) => a + b, 0);
      const cur = Object.entries(cost).reduce((a, [k, v]) => a + Math.min(v, prog[k] || 0), 0);
      this.drawSinglePad(ctx, 0, 58, 34, '#ffd84d', cur / Math.max(1, tot), `세계수 Lv.${S.tree + 1}`, this.needText(cost, prog), pulse);
    }
    // 2. 교역소 판매 패드
    const mkt = ZONES.find((z) => z.id === 'market');
    this.drawSinglePad(ctx, mkt.x, mkt.y + 44, 34, '#63df98', 0, '자원 판매', '서면 골드 획득!', pulse);

    // 3. 6개 시설 업그레이드 패드
    const maxLv = Math.min(15, S.tree * 2 + 1);
    for (const z of ZONES) {
      const lv = S.fac[z.id] || 0;
      if (lv >= maxLv) continue;
      const cost = zoneCost(z.id, lv);
      const prog = (S.zoneProg && S.zoneProg[z.id]) || {};
      const tot = Object.values(cost).reduce((a, b) => a + b, 0);
      const cur = Object.entries(cost).reduce((a, [k, v]) => a + Math.min(v, prog[k] || 0), 0);
      const py = z.y + (z.id === 'market' ? -42 : 42);
      this.drawSinglePad(ctx, z.x, py, 30, z.color, cur / Math.max(1, tot), lv ? `Lv.${lv + 1} 강화` : `${z.name} 건설`, this.needText(cost, prog), pulse);
    }
  }

  needText(cost, prog) {
    const map = { wood: '나무', meat: '고기', gold: 'G', ore: '광석', essence: '정수' };
    return Object.entries(cost)
      .filter(([, v]) => v > 0)
      .map(([k, v]) => {
        const rem = Math.max(0, v - (prog[k] || 0));
        return rem > 0 ? `${map[k]} ${rem}` : '';
      })
      .filter(Boolean)
      .slice(0, 2)
      .join(' · ') || '완성!';
  }

  drawSinglePad(ctx, x, y, r, color, ratio, title, sub, pulse) {
    ctx.save();
    ctx.fillStyle = 'rgba(16, 26, 58, 0.52)';
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.72, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.55 + pulse * 0.35;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.72, 0, 0, 6.29); ctx.stroke();
    ctx.setLineDash([]);
    if (ratio > 0) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#fff4b8'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.72, 0, -Math.PI / 2, -Math.PI / 2 + ratio * Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,16,38,0.85)';
    ctx.strokeText(title, x, y - 2); ctx.fillStyle = '#ffffff'; ctx.fillText(title, x, y - 2);
    ctx.font = '700 9.5px system-ui, sans-serif';
    ctx.strokeText(sub, x, y + 11); ctx.fillStyle = '#ffe599'; ctx.fillText(sub, x, y + 11);
    ctx.restore();
  }

  // ---------- 2.5D 오브젝트 드로잉 ----------
  drawWorldTree(ctx, lv, lp, t) {
    const sc = 0.78 + lv * 0.12;
    const sway = Math.sin(t * 1.4) * 3;
    ctx.save();
    // 그림자
    ctx.fillStyle = 'rgba(28, 44, 82, 0.32)';
    ctx.beginPath(); ctx.ellipse(0, 8, 46 * sc, 22 * sc, 0, 0, 6.29); ctx.fill();
    // 줄기 & 뿌리
    ctx.fillStyle = '#6c4128';
    ctx.beginPath();
    ctx.moveTo(-18 * sc, 6); ctx.quadraticCurveTo(-12 * sc, -26 * sc, -10 * sc, -58 * sc);
    ctx.lineTo(10 * sc, -58 * sc); ctx.quadraticCurveTo(12 * sc, -26 * sc, 18 * sc, 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8b5737';
    ctx.fillRect(-5 * sc, -54 * sc, 7 * sc, 54 * sc);

    // 황금빛 수관 레이어
    const puffs = [
      [0, -76, 44, lp.leaf2],
      [-32, -62, 30, lp.leaf1],
      [32, -62, 30, lp.leaf1],
      [0, -102, 34, lp.leaf3],
    ];
    for (const [px, py, pr, col] of puffs) {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(px * sc + sway, py * sc, pr * sc, 0, 6.29); ctx.fill();
    }
    // 반짝이는 빛 방울
    for (let i = 0; i < 4 + lv; i++) {
      const a = i * 2.1 + t * 0.6;
      const rx = Math.cos(a) * 34 * sc + sway;
      const ry = -78 * sc + Math.sin(a * 1.4) * 26 * sc;
      const tw = 0.55 + 0.45 * Math.sin(t * 3 + i);
      ctx.fillStyle = `rgba(255,252,225,${tw})`;
      ctx.beginPath(); ctx.arc(rx, ry, 3.2 * sc, 0, 6.29); ctx.fill();
    }
    // 레벨 배지
    ctx.font = '800 11px system-ui, sans-serif'; ctx.textAlign = 'center';
    const txt = `세계수 Lv.${lv} ${TREE_NAMES[lv] || ''}`;
    const bw = ctx.measureText(txt).width + 14;
    ctx.fillStyle = 'rgba(14, 22, 52, 0.84)';
    roundRect(ctx, -bw / 2, -138 * sc - 10, bw, 20, 10); ctx.fill();
    ctx.fillStyle = '#ffe07d'; ctx.fillText(txt, 0, -138 * sc + 4);
    ctx.restore();
  }

  drawZoneBuilding(ctx, z, lv, t) {
    ctx.save(); ctx.translate(z.x, z.y);
    ctx.fillStyle = 'rgba(30, 46, 86, 0.28)';
    ctx.beginPath(); ctx.ellipse(0, 4, 34, 15, 0, 0, 6.29); ctx.fill();

    if (lv <= 0) {
      // 건설 부지 표지판
      ctx.fillStyle = '#7d5234'; ctx.fillRect(-3, -24, 6, 24);
      ctx.fillStyle = '#c48f5a'; roundRect(ctx, -22, -36, 44, 18, 5); ctx.fill();
      ctx.fillStyle = '#2d180a'; ctx.font = '800 9px system-ui,sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(z.name, 0, -24);
      ctx.restore(); return;
    }

    if (z.id === 'furnace') {
      // 타오르는 거대 화로
      ctx.fillStyle = '#555d78'; ctx.beginPath(); ctx.arc(0, -10, 24, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#383d52'; ctx.beginPath(); ctx.arc(0, -14, 18, 0, 6.29); ctx.fill();
      const fl = 1 + 0.16 * Math.sin(t * 10);
      ctx.fillStyle = '#ff6d2b'; ctx.beginPath(); ctx.arc(0, -18, 16 * fl, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ffd857'; ctx.beginPath(); ctx.arc(0, -20, 9 * fl, 0, 6.29); ctx.fill();
    } else if (z.id === 'market') {
      // 설원 교역소 (줄무늬 천막)
      ctx.fillStyle = '#7b4a2e'; ctx.fillRect(-26, -24, 52, 24);
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = i % 2 ? '#e65245' : '#fff5e0';
        ctx.fillRect(-30 + i * 12, -38, 12, 16);
      }
      ctx.fillStyle = '#ffd84d'; ctx.beginPath(); ctx.arc(0, -44, 9, 0, 6.29); ctx.fill();
    } else {
      // 입체 오두막 (눈 덮인 지붕 + 따뜻한 창문)
      ctx.fillStyle = '#7a4a2e'; roundRect(ctx, -26, -26, 52, 28, 4); ctx.fill();
      ctx.fillStyle = z.color;
      ctx.beginPath(); ctx.moveTo(-32, -24); ctx.lineTo(0, -48); ctx.lineTo(32, -24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4f8ff';
      ctx.beginPath(); ctx.moveTo(-33, -24); ctx.lineTo(0, -50); ctx.lineTo(33, -24); ctx.lineTo(0, -37); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd86b'; ctx.fillRect(-14, -18, 11, 10);
      ctx.fillStyle = '#4a2916'; ctx.fillRect(4, -18, 12, 18);
    }
    ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center';
    const label = `${z.name} Lv.${lv}`;
    const bw = ctx.measureText(label).width + 10;
    ctx.fillStyle = 'rgba(14,22,52,0.78)'; roundRect(ctx, -bw / 2, -62, bw, 16, 8); ctx.fill();
    ctx.fillStyle = '#fff2c2'; ctx.fillText(label, 0, -51);
    ctx.restore();
  }

  drawPine(ctx, tr) {
    const sh = Math.sin(tr.shake * 28) * tr.shake * 5;
    const s = tr.scale;
    ctx.save(); ctx.translate(tr.x + sh, tr.y);
    ctx.fillStyle = 'rgba(30, 48, 88, 0.25)';
    ctx.beginPath(); ctx.ellipse(0, 3, 18 * s, 8 * s, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#6b4228'; ctx.fillRect(-4 * s, -12 * s, 8 * s, 14 * s);
    // 3단 설원 소나무 + 눈 모자
    for (let i = 0; i < 3; i++) {
      const y0 = (-10 - i * 13) * s;
      const w = (22 - i * 5) * s;
      ctx.fillStyle = tr.tint;
      ctx.beginPath(); ctx.moveTo(-w, y0); ctx.lineTo(0, y0 - 20 * s); ctx.lineTo(w, y0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4f8ff';
      ctx.beginPath(); ctx.moveTo(-w * 0.65, y0 - 7 * s); ctx.lineTo(0, y0 - 20 * s); ctx.lineTo(w * 0.65, y0 - 7 * s); ctx.closePath(); ctx.fill();
    }
    if (tr.hp < tr.maxHp) this.drawMiniHp(ctx, 0, -56 * s, tr.hp / tr.maxHp);
    ctx.restore();
  }

  drawAnimal(ctx, an) {
    const sh = Math.sin(an.shake * 25) * an.shake * 4;
    const hop = an.wait > 0 ? 0 : Math.abs(Math.sin(an.phase)) * 4;
    ctx.save(); ctx.translate(an.x + sh, an.y);
    ctx.fillStyle = 'rgba(30, 48, 88, 0.25)'; ctx.beginPath(); ctx.ellipse(0, 2, 14, 6, 0, 0, 6.29); ctx.fill();
    ctx.translate(0, -hop); ctx.scale(an.dir, 1);
    if (an.kind === 'boar') {
      ctx.fillStyle = '#6e4c3b'; ctx.beginPath(); ctx.ellipse(0, -10, 14, 10, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(12, -8); ctx.lineTo(18, -13); ctx.lineTo(14, -5); ctx.fill();
      ctx.fillStyle = '#1b1614'; ctx.beginPath(); ctx.arc(9, -12, 1.8, 0, 6.29); ctx.fill();
    } else {
      // 설원 순록
      ctx.fillStyle = '#a87c52'; ctx.beginPath(); ctx.ellipse(0, -12, 13, 8, 0, 0, 6.29); ctx.fill();
      ctx.fillRect(-8, -6, 3, 7); ctx.fillRect(5, -6, 3, 7);
      ctx.beginPath(); ctx.arc(10, -20, 6, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#634329'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(9, -25); ctx.lineTo(5, -33); ctx.moveTo(11, -25); ctx.lineTo(15, -33); ctx.stroke();
      ctx.fillStyle = '#e04f4f'; ctx.beginPath(); ctx.arc(15, -20, 2, 0, 6.29); ctx.fill();
    }
    ctx.restore();
    if (an.hp < an.maxHp) this.drawMiniHp(ctx, an.x, an.y - 38, an.hp / an.maxHp);
  }

  drawOre(ctx, o, t) {
    const sh = Math.sin(o.shake * 25) * o.shake * 4;
    ctx.save(); ctx.translate(o.x + sh, o.y);
    ctx.fillStyle = 'rgba(30,48,88,0.28)'; ctx.beginPath(); ctx.ellipse(0, 3, 22, 9, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#5c6687';
    ctx.beginPath(); ctx.moveTo(-20, 0); ctx.lineTo(-14, -22); ctx.lineTo(4, -26); ctx.lineTo(20, -14); ctx.lineTo(18, 0); ctx.closePath(); ctx.fill();
    const tw = 0.75 + 0.25 * Math.sin(t * 4 + o.x);
    ctx.fillStyle = `rgba(130, 225, 255, ${tw})`;
    ctx.beginPath(); ctx.moveTo(-6, -12); ctx.lineTo(0, -34); ctx.lineTo(8, -12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(255, 220, 95, ${tw})`;
    ctx.beginPath(); ctx.moveTo(8, -8); ctx.lineTo(15, -24); ctx.lineTo(19, -8); ctx.closePath(); ctx.fill();
    if (o.hp < o.maxHp) this.drawMiniHp(ctx, 0, -40, o.hp / o.maxHp);
    ctx.restore();
  }

  drawPlayer(ctx, S, visit) {
    const p = this.player;
    const hop = Math.abs(Math.sin(p.walk)) * 4;
    ctx.save(); ctx.translate(p.x, p.y);
    ctx.fillStyle = 'rgba(20, 34, 70, 0.34)'; ctx.beginPath(); ctx.ellipse(0, 3, 14, 6.5, 0, 0, 6.29); ctx.fill();

    // 등에 쌓인 자원 스택 (통나무/고기/광석이 실제로 높이 쌓임!)
    if (!visit && p.bag.length > 0) {
      const bx = -p.dir * 12;
      const show = Math.min(18, p.bag.length);
      for (let i = 0; i < show; i++) {
        this.drawItemIcon(ctx, bx, -16 - i * 5.2 - hop, p.bag[i], 0.72);
      }
      if (p.bag.length >= this.bagCap(S)) {
        ctx.font = '800 9.5px system-ui, sans-serif'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ffdf7a'; ctx.fillText('가방 가득!', 0, -48 - show * 4);
      }
    }

    ctx.translate(0, -hop);
    ctx.scale(p.dir, 1);
    // 방한 코트
    ctx.fillStyle = '#d94d43';
    roundRect(ctx, -10, -22, 20, 20, 7); ctx.fill();
    // 하얀 털 테두리
    ctx.fillStyle = '#ffffff'; ctx.fillRect(-10, -6, 20, 4);
    // 머리
    ctx.fillStyle = '#ffe0bd'; ctx.beginPath(); ctx.arc(0, -28, 9.5, 0, 6.29); ctx.fill();
    // 방한 모자
    ctx.fillStyle = '#2c4a8a'; ctx.beginPath(); ctx.arc(0, -31, 10, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -42, 3.5, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#1f1814'; ctx.beginPath(); ctx.arc(4, -28, 1.5, 0, 6.29); ctx.fill();

    // 손에 든 도끼/창/곡괭이 스윙 애니메이션
    ctx.save();
    ctx.translate(8, -14);
    const ang = p.swing > 0 ? -1.4 + (1 - p.swing) * 2.5 : -0.35;
    ctx.rotate(ang);
    ctx.strokeStyle = '#7a4b2a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -18); ctx.stroke();
    ctx.fillStyle = p.swingTool === 'pick' ? '#8fd8ff' : '#dce6f5';
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(9, -14); ctx.lineTo(7, -8); ctx.lineTo(0, -11); ctx.closePath(); ctx.fill();
    ctx.restore();

    // 스윙 베기 호 이펙트
    if (p.swing > 0.35) {
      ctx.strokeStyle = 'rgba(255, 250, 220, 0.85)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(10, -16, 24, -1.1, 0.7); ctx.stroke();
    }
    ctx.restore();
  }

  drawWorker(ctx, w) {
    const hop = Math.abs(Math.sin(w.walk)) * 3;
    ctx.save(); ctx.translate(w.x, w.y);
    ctx.fillStyle = 'rgba(20,34,70,0.28)'; ctx.beginPath(); ctx.ellipse(0, 2, 10, 5, 0, 0, 6.29); ctx.fill();
    if (w.carry) this.drawItemIcon(ctx, -w.dir * 9, -18 - hop, w.carry, 0.72);
    ctx.translate(0, -hop); ctx.scale(w.dir, 1);
    ctx.fillStyle = w.coat; roundRect(ctx, -7, -18, 14, 16, 5); ctx.fill();
    ctx.fillStyle = '#ffe0bd'; ctx.beginPath(); ctx.arc(0, -22, 7, 0, 6.29); ctx.fill();
    ctx.fillStyle = w.coat; ctx.beginPath(); ctx.arc(0, -24, 7.5, Math.PI, 0); ctx.fill();
    ctx.restore();
  }

  drawPet(ctx, pt) {
    const hop = pt.wait > 0 ? 0 : Math.abs(Math.sin(pt.phase)) * 4;
    ctx.save(); ctx.translate(pt.x, pt.y);
    ctx.fillStyle = 'rgba(20,34,70,0.22)'; ctx.beginPath(); ctx.ellipse(0, 2, 10, 4.5, 0, 0, 6.29); ctx.fill();
    ctx.translate(0, -hop); ctx.scale(pt.dir, 1);
    ctx.fillStyle = '#ffffff';
    if (pt.kind === 'fox') {
      ctx.beginPath(); ctx.ellipse(-10, -7, 8, 4, -0.3, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, -6, 9, 5, 0, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(8, -11, 5, 0, 6.29); ctx.fill();
    } else {
      ctx.beginPath(); ctx.ellipse(0, -9, 13, 9, 0, 0, 6.29); ctx.fill();
      ctx.beginPath(); ctx.arc(10, -15, 7, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#e85868'; ctx.fillRect(3, -12, 9, 3);
    }
    ctx.restore();
  }

  drawSnowman(ctx, x, y) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(30,48,88,0.25)'; ctx.beginPath(); ctx.ellipse(0, 2, 14, 6, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -10, 12, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -25, 8, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#e04f5f'; ctx.fillRect(-8, -19, 16, 4);
    ctx.fillStyle = '#ff8a3a'; ctx.beginPath(); ctx.moveTo(0, -25); ctx.lineTo(8, -23); ctx.lineTo(0, -22); ctx.fill();
    ctx.restore();
  }
  drawLantern(ctx, x, y, t) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = '#38405c'; ctx.fillRect(-2.5, -36, 5, 36);
    const fl = 0.8 + 0.2 * Math.sin(t * 6 + x);
    const g = ctx.createRadialGradient(0, -32, 0, 0, -32, 28);
    g.addColorStop(0, `rgba(255,215,110,${0.7 * fl})`); g.addColorStop(1, 'rgba(255,165,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -32, 28, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffe599'; ctx.fillRect(-4, -36, 8, 9);
    ctx.restore();
  }
  drawIceStatue(ctx, x, y, t) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(170,230,255,0.88)';
    ctx.fillRect(-14, -7, 28, 7);
    ctx.beginPath(); ctx.moveTo(-8, -7); ctx.lineTo(-2, -34); ctx.lineTo(8, -38); ctx.lineTo(10, -7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(t * 4)})`;
    ctx.beginPath(); ctx.arc(4, -26, 3, 0, 6.29); ctx.fill();
    ctx.restore();
  }

  drawItemIcon(ctx, x, y, type, sc = 1) {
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

  // ---------- 농사(밭) + 바닷일(낚시 부두 + 갯벌 해루질) ----------
  handleFarmAndSea(S, dt) {
    const p = this.player;
    const cap = this.bagCap(S);

    // 1. 농사 밭 6칸: 밟으면 씨앗 심기 / 8초 성장 / 다 자라면 자동 수확!
    for (const pl of this.plots) {
      if (pl.stage === 1) {
        pl.grow += dt;
        if (pl.grow >= 7.5) {
          pl.stage = 2; pl.grow = 0;
          this.spawnParticles(pl.x, pl.y - 8, '#ffe066', 6, 55);
        }
      }
      if (Math.hypot(p.x - pl.x, p.y - pl.y) < 30) {
        if (pl.stage === 0) {
          pl.stage = 1; pl.grow = 0;
          sfx.pop();
          this.addFloater(pl.x, pl.y - 18, '씨앗 심기!', '#9ef0a8');
        } else if (pl.stage === 2) {
          pl.stage = 1; pl.grow = 0; // 수확 후 자동 재파종
          sfx.chop();
          this.spawnParticles(pl.x, pl.y - 10, '#ffd859', 10, 85);
          this.spawnDrop(pl.x, pl.y, 'crop', 3);
          S.stats.harvested = (S.stats.harvested || 0) + 1;
          this.hooks.onAch();
        }
      }
    }

    // 2. 갯벌 해루질 (조개·게 줍기)
    for (const sh of this.shells) {
      if (!sh.alive) {
        sh.respawn -= dt;
        if (sh.respawn <= 0) sh.alive = true;
        continue;
      }
      if (Math.hypot(p.x - sh.x, p.y - sh.y) < 34 && p.bag.length < cap) {
        sh.alive = false; sh.respawn = 13;
        p.swing = 1; p.swingTool = 'pick';
        sfx.pop();
        this.spawnParticles(sh.x, sh.y, '#9ce0ff', 8, 70);
        this.spawnDrop(sh.x, sh.y, 'shell', 2);
        S.stats.seaCaught = (S.stats.seaCaught || 0) + 1;
        this.hooks.onAch();
      }
    }

    // 3. 얼음 부두 낚시 (부두 끝에 서면 자동 낚시!)
    const nearPier = this.piers.find((pr) => Math.hypot(p.x - pr.x, p.y - (pr.y + 18)) < 36);
    if (nearPier && p.bag.length < cap) {
      this.fishingPier = nearPier;
      this.fishTimer += dt;
      if (this.fishTimer >= 2.2) {
        this.fishTimer = 0;
        sfx.pop();
        this.spawnParticles(nearPier.x, nearPier.y + 52, '#a8e6ff', 12, 95);
        this.spawnDrop(nearPier.x, nearPier.y + 22, 'fish', 2);
        this.addFloater(nearPier.x, nearPier.y - 16, '월척! 생선 +2', '#7cd4ff');
        S.stats.seaCaught = (S.stats.seaCaught || 0) + 1;
        this.hooks.onAch();
      }
    } else {
      this.fishingPier = null;
      this.fishTimer = 0;
    }
  }

  drawFarmAndSea(ctx, t) {
    // 1. 남쪽 겨울 바다 & 모래/갯벌 해변
    const seaGrad = ctx.createLinearGradient(0, SEA_Y, 0, MAP_H + 140);
    seaGrad.addColorStop(0, '#3b82b8');
    seaGrad.addColorStop(0.45, '#1d5285');
    seaGrad.addColorStop(1, '#0e2d52');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(-MAP_W - 120, SEA_Y, (MAP_W + 120) * 2, 260);

    // 갯벌/얼음 해변 경계
    ctx.fillStyle = 'rgba(210, 224, 240, 0.72)';
    ctx.beginPath();
    ctx.moveTo(-MAP_W - 120, SEA_Y - 18);
    for (let x = -MAP_W - 120; x <= MAP_W + 120; x += 60) {
      ctx.lineTo(x, SEA_Y + Math.sin(x * 0.02 + t * 1.4) * 5);
    }
    ctx.lineTo(MAP_W + 120, SEA_Y - 26);
    ctx.closePath();
    ctx.fill();

    // 파도 물결선
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.42)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 3; row++) {
      const wy = SEA_Y + 28 + row * 38;
      for (let i = -5; i <= 5; i++) {
        const wx = i * 110 + Math.sin(t * 1.5 + row + i) * 18;
        ctx.beginPath(); ctx.moveTo(wx - 22, wy); ctx.quadraticCurveTo(wx, wy - 4, wx + 22, wy); ctx.stroke();
      }
    }

    // 얼음 부두 2곳 (낚시터)
    for (const pr of this.piers) {
      ctx.fillStyle = '#6c4226';
      ctx.fillRect(pr.x - 22, SEA_Y - 10, 44, 56);
      ctx.fillStyle = '#9e683e';
      for (let py = SEA_Y - 6; py < SEA_Y + 42; py += 9) {
        ctx.fillRect(pr.x - 20, py, 40, 6);
      }
      // 낚시터 안내 라벨
      ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,16,38,0.85)';
      ctx.strokeText('얼음 낚시터', pr.x, SEA_Y + 60);
      ctx.fillStyle = '#9ce6ff'; ctx.fillText('얼음 낚시터', pr.x, SEA_Y + 60);
    }

    // 낚시 중이면 낚싯줄과 동동 뜨는 찌 그리기!
    if (this.fishingPier) {
      const pr = this.fishingPier;
      const bobY = pr.y + 52 + Math.sin(t * 7) * 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(this.player.x + 8, this.player.y - 20); ctx.lineTo(pr.x, bobY); ctx.stroke();
      ctx.fillStyle = '#ff5c5c'; ctx.beginPath(); ctx.arc(pr.x, bobY, 4.5, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(pr.x, bobY + 2, 3, 0, Math.PI); ctx.fill();
      ctx.strokeStyle = 'rgba(200,240,255,0.65)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(pr.x, bobY + 3, 8 + (t * 14) % 12, 4 + ((t * 14) % 12) * 0.4, 0, 0, 6.29); ctx.stroke();
    }

    // 갯벌 해루질 조개/게 스팟
    for (const sh of this.shells) {
      if (!sh.alive) continue;
      const tw = 0.7 + 0.3 * Math.sin(t * 5 + sh.x);
      ctx.fillStyle = `rgba(255,255,255,${tw * 0.5})`;
      ctx.beginPath(); ctx.ellipse(sh.x, sh.y + 2, 11, 5, 0, 0, 6.29); ctx.fill();
      this.drawItemIcon(ctx, sh.x, sh.y - 2, 'shell', 0.95);
    }

    // 2. 서남쪽 농사 밭 6칸
    ctx.save();
    ctx.fillStyle = 'rgba(92, 62, 42, 0.25)';
    roundRect(ctx, -405, 178, 205, 136, 16); ctx.fill();
    ctx.font = '800 10.5px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(10,16,38,0.85)';
    ctx.strokeText('설원 온실 농장 (밟아서 수확!)', -302, 172);
    ctx.fillStyle = '#b9f59d'; ctx.fillText('설원 온실 농장 (밟아서 수확!)', -302, 172);

    for (const pl of this.plots) {
      ctx.fillStyle = '#6e472d';
      roundRect(ctx, pl.x - 24, pl.y - 18, 48, 36, 8); ctx.fill();
      ctx.strokeStyle = '#4f311d'; ctx.lineWidth = 1.5;
      for (let ry = -10; ry <= 10; ry += 10) {
        ctx.beginPath(); ctx.moveTo(pl.x - 18, pl.y + ry); ctx.lineTo(pl.x + 18, pl.y + ry); ctx.stroke();
      }
      if (pl.stage === 1) {
        const k = Math.min(1, pl.grow / 7.5);
        for (const ox of [-10, 0, 10]) {
          ctx.fillStyle = '#6fd16b';
          ctx.beginPath(); ctx.ellipse(pl.x + ox, pl.y - 4 - k * 5, 3 + k * 2, 5 + k * 4, 0, 0, 6.29); ctx.fill();
        }
      } else if (pl.stage === 2) {
        const sway = Math.sin(t * 3 + pl.x) * 2;
        for (const ox of [-12, 0, 12]) {
          ctx.fillStyle = '#7ad968'; ctx.fillRect(pl.x + ox - 1.5, pl.y - 14, 3, 14);
          ctx.fillStyle = '#ffd857';
          ctx.beginPath(); ctx.arc(pl.x + ox + sway, pl.y - 16, 5.5, 0, 6.29); ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  drawMiniHp(ctx, x, y, ratio) {
    ctx.fillStyle = 'rgba(10,16,38,0.72)'; roundRect(ctx, x - 16, y, 32, 5, 2.5); ctx.fill();
    ctx.fillStyle = '#7de89c'; roundRect(ctx, x - 15, y + 1, Math.max(0, 30 * ratio), 3, 1.5); ctx.fill();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
