// 설원의 세계수 — Canvas 마을 렌더러 v1.1.0 (테마 · 장식 · 살아 움직이는 주민 & 겨울 동물 · 말풍선)

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

const treeCache = new Map();
function buildTree(lv) {
  if (treeCache.has(lv)) return treeCache.get(lv);
  const r = rng(7919 * lv + 13);
  const segs = [];
  const tips = [];
  const maxDepth = Math.min(2 + Math.ceil(lv * 0.55), 7);
  const spread = 0.42 + lv * 0.012;
  function branch(x, y, ang, len, w, d) {
    const x2 = x + Math.sin(ang) * len;
    const y2 = y - Math.cos(ang) * len;
    const bend = (r() - 0.5) * len * 0.35;
    const cx = (x + x2) / 2 + Math.cos(ang) * bend;
    const cy = (y + y2) / 2 + Math.sin(ang) * bend;
    segs.push({ x, y, cx, cy, x2, y2, w, d });
    if (d >= maxDepth) { tips.push({ x: x2, y: y2 }); return; }
    const n = d < 2 ? 2 + (r() < 0.5 ? 1 : 0) : 2 + (r() < 0.25 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      const a = ang + t * spread * 2 + (r() - 0.5) * 0.25;
      branch(x2, y2, a, len * (0.68 + r() * 0.1), w * 0.66, d + 1);
    }
    if (d >= 2 && r() < 0.5) tips.push({ x: x2, y: y2 });
  }
  const trunk = lv <= 1 ? 0.45 : 0.32;
  branch(0, 0, (r() - 0.5) * 0.05, trunk, 0.05 + lv * 0.006, 1);
  const leaves = [];
  const per = lv <= 1 ? 3 : 2 + Math.floor(lv / 2);
  for (const tp of tips) {
    for (let i = 0; i < per; i++) {
      const rad = 0.03 + r() * (0.05 + lv * 0.006);
      const a = r() * Math.PI * 2;
      leaves.push({ x: tp.x + Math.cos(a) * rad, y: tp.y + Math.sin(a) * rad * 0.8, s: 0.6 + r() * 0.8, ph: r() * 6.28, hue: r() });
    }
  }
  const flowers = [];
  if (lv >= 7) {
    const fc = (lv - 6) * 10;
    for (let i = 0; i < fc; i++) {
      const tp = tips[Math.floor(r() * tips.length)];
      flowers.push({ x: tp.x + (r() - 0.5) * 0.08, y: tp.y + (r() - 0.5) * 0.06, s: 0.7 + r() * 0.6, ph: r() * 6.28 });
    }
  }
  let minX = 0, maxX = 0, minY = 0;
  for (const s of segs) { minX = Math.min(minX, s.x2); maxX = Math.max(maxX, s.x2); minY = Math.min(minY, s.y2); }
  const t = { segs, tips, leaves, flowers, minX, maxX, minY };
  treeCache.set(lv, t);
  return t;
}

const STARS = (() => { const r = rng(42); return Array.from({ length: 90 }, () => ({ x: r(), y: r() * 0.55, s: r() * 1.4 + 0.3, ph: r() * 6.28 })); })();
const SKY_PAL = {
  aurora: ['#0a1030', '#1d2a5a', '#4b4f86', '80,240,180', '120,160,255'],
  dawn: ['#1b1238', '#5c2d5c', '#c96f62', '255,180,120', '255,120,160'],
  meteor: ['#05081a', '#0f183d', '#24346a', '110,190,255', '170,130,255'],
  blossom: ['#1a1336', '#462b63', '#8c5686', '255,155,210', '255,205,230'],
};
const LIGHT_PAL = {
  gold: { glow: '255,185,85', glow2: '255,140,60', c1: [255, 200, 85], c2: [255, 140, 60], c3: [255, 232, 165], mote: '255,220,140' },
  emerald: { glow: '95,240,180', glow2: '50,190,140', c1: [110, 245, 180], c2: [65, 205, 155], c3: [195, 255, 225], mote: '140,255,205' },
  glacier: { glow: '110,205,255', glow2: '70,150,245', c1: [120, 210, 255], c2: [80, 165, 250], c3: [215, 244, 255], mote: '170,230,255' },
  sakura: { glow: '255,155,200', glow2: '235,105,165', c1: [255, 165, 205], c2: [245, 120, 175], c3: [255, 224, 238], mote: '255,195,225' },
};

const COATS = ['#d95c4e', '#4d82c9', '#5aa66c', '#d49a3a', '#8c66c4', '#cc6b94'];
const WARM_LINES = ['따뜻해!', '세계수 예쁘다', '오늘도 화이팅!', '눈이 반짝여', '포근한 밤이야', '장작 냄새 좋아'];
const COLD_LINES = ['으으 추워!', '화로 켜자!', '장작이 필요해', '손이 시려워'];
const BZ_LINES = ['눈보라다!', '화로 옆으로!', '다 같이 버티자!'];

export class VillageRenderer {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.snow = [];
    this.smoke = [];
    this.floaters = [];
    this.hits = [];
    this.actors = [];
    this.meteors = [];
    this.bubbleTimer = 2.5;
    this.w = 0; this.h = 0; this.dpr = 1;
    this.blizzardLevel = 0;
  }
  resize() {
    const rect = this.c.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(10, Math.round(rect.width)), h = Math.max(10, Math.round(rect.height));
    if (w !== this.w || h !== this.h || dpr !== this.dpr) {
      this.w = w; this.h = h; this.dpr = dpr;
      this.c.width = w * dpr; this.c.height = h * dpr;
      this.snow = Array.from({ length: Math.round(w * h / 2600) }, () => this.newFlake(true));
    }
  }
  newFlake(any) {
    return { x: Math.random() * (this.w + 100) - 50, y: any ? Math.random() * this.h : -10, r: Math.random() * 1.8 + 0.6, vy: 18 + Math.random() * 28, vx: (Math.random() - 0.5) * 10, ph: Math.random() * 6.28 };
  }
  addFloater(text, x, y, color = '#ffe9a8') {
    this.floaters.push({ text, x, y, color, life: 1.2 });
  }
  sayRandom(text) {
    const ppl = this.actors.filter((a) => a.kind === 'villager');
    if (!ppl.length) return;
    const p = ppl[Math.floor(Math.random() * ppl.length)];
    p.bubble = text;
    p.bubbleLife = 3.2;
  }
  hitTest(x, y) {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
    }
    return null;
  }

  syncActors(view) {
    const wantV = Math.min(6, Math.max(2, Math.ceil((view.residents || 4) / 3)));
    const wantFox = (view.tree || 1) >= 2 ? 1 : 0;
    const wantBear = (view.tree || 1) >= 5 ? 1 : 0;
    const count = (k) => this.actors.filter((a) => a.kind === k).length;
    const spawn = (kind, i) => ({
      kind,
      fx: 0.22 + Math.random() * 0.56,
      fy: 0.72 + Math.random() * 0.2,
      tx: 0.25 + Math.random() * 0.5,
      ty: 0.74 + Math.random() * 0.18,
      wait: Math.random() * 2,
      dir: 1,
      coat: COATS[i % COATS.length],
      phase: Math.random() * 6.28,
      bubble: '',
      bubbleLife: 0,
    });
    while (count('villager') < wantV) this.actors.push(spawn('villager', this.actors.length));
    if (count('villager') > wantV) {
      const idx = this.actors.findIndex((a) => a.kind === 'villager');
      if (idx >= 0) this.actors.splice(idx, 1);
    }
    if (wantFox && !count('fox')) this.actors.push(spawn('fox', 0));
    if (wantBear && !count('bear')) this.actors.push(spawn('bear', 0));
  }

  updateActors(view, dt) {
    this.syncActors(view);
    const spots = [[0.5, 0.91], [0.43, 0.84], [0.57, 0.84], [0.33, 0.75], [0.67, 0.75], [0.22, 0.85], [0.78, 0.85]];
    for (const a of this.actors) {
      if (a.bubbleLife > 0) { a.bubbleLife -= dt; if (a.bubbleLife <= 0) a.bubble = ''; }
      if (a.wait > 0) { a.wait -= dt; continue; }
      const dx = a.tx - a.fx, dy = a.ty - a.fy;
      const dist = Math.hypot(dx, dy);
      const spd = a.kind === 'fox' ? 0.095 : a.kind === 'bear' ? 0.045 : 0.062;
      if (dist < 0.012) {
        a.wait = 1.6 + Math.random() * 3.5;
        // 눈보라 땐 화로 근처로 모임
        const sp = view.blizzard ? spots[Math.floor(Math.random() * 3)] : spots[Math.floor(Math.random() * spots.length)];
        a.tx = sp[0] + (Math.random() - 0.5) * 0.1;
        a.ty = sp[1] + (Math.random() - 0.5) * 0.06;
      } else {
        a.fx += (dx / dist) * spd * dt;
        a.fy += (dy / dist) * spd * dt;
        a.dir = dx >= 0 ? 1 : -1;
        a.phase += dt * (a.kind === 'fox' ? 12 : 9);
      }
    }
    this.bubbleTimer -= dt;
    if (this.bubbleTimer <= 0) {
      this.bubbleTimer = 5.5 + Math.random() * 4.5;
      const pool = view.blizzard ? BZ_LINES : view.temp < -12 ? COLD_LINES : WARM_LINES;
      this.sayRandom(pool[Math.floor(Math.random() * pool.length)]);
    }
  }

  draw(view, t, dt) {
    this.resize();
    this.updateActors(view, dt);
    const { ctx, w: W, h: H, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.blizzardLevel += ((view.blizzard ? 1 : 0) - this.blizzardLevel) * Math.min(1, dt * 1.5);
    const bz = this.blizzardLevel;
    const horizon = H * 0.6;
    const style = view.style || {};
    const skyP = SKY_PAL[style.sky] || SKY_PAL.aurora;
    const lightP = LIGHT_PAL[style.light] || LIGHT_PAL.gold;
    const decor = style.decor || [];

    // 하늘
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, mix(skyP[0], '#3a4560', bz));
    sky.addColorStop(0.55, mix(skyP[1], '#5a6680', bz));
    sky.addColorStop(1, mix(skyP[2], '#8b96aa', bz));
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, horizon + 2);

    // 별
    for (const s of STARS) {
      const a = (0.5 + 0.5 * Math.sin(t * 1.5 + s.ph)) * (1 - bz);
      ctx.fillStyle = `rgba(255,250,230,${a * 0.9})`;
      ctx.beginPath(); ctx.arc(s.x * W, s.y * horizon, s.s, 0, 6.29); ctx.fill();
    }

    // 별똥별 테마
    if (style.sky === 'meteor' && bz < 0.5) {
      if (Math.random() < dt * 0.7 && this.meteors.length < 3) {
        this.meteors.push({ x: Math.random() * W * 0.8 + W * 0.1, y: Math.random() * horizon * 0.4, vx: 170 + Math.random() * 80, vy: 65 + Math.random() * 35, life: 0.9 });
      }
      for (let i = this.meteors.length - 1; i >= 0; i--) {
        const m = this.meteors[i];
        m.x += m.vx * dt; m.y += m.vy * dt; m.life -= dt;
        if (m.life <= 0) { this.meteors.splice(i, 1); continue; }
        const g = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * 0.22, m.y - m.vy * 0.22);
        g.addColorStop(0, `rgba(255,252,235,${m.life})`);
        g.addColorStop(1, 'rgba(180,220,255,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(m.x - m.vx * 0.22, m.y - m.vy * 0.22); ctx.stroke();
      }
    }

    // 오로라
    if (bz < 0.9) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let b = 0; b < 2; b++) {
        const g = ctx.createLinearGradient(0, H * 0.05, 0, H * 0.32);
        g.addColorStop(0, 'rgba(80,255,190,0)');
        g.addColorStop(0.5, `rgba(${b ? skyP[4] : skyP[3]},${0.17 * (1 - bz)})`);
        g.addColorStop(1, 'rgba(80,255,190,0)');
        ctx.fillStyle = g; ctx.beginPath();
        ctx.moveTo(0, H * 0.3);
        for (let x = 0; x <= W; x += 12) ctx.lineTo(x, H * (0.14 + b * 0.05) + Math.sin(x / W * 5 + t * 0.4 + b * 2) * H * 0.04);
        for (let x = W; x >= 0; x -= 12) ctx.lineTo(x, H * (0.27 + b * 0.04) + Math.sin(x / W * 4 + t * 0.3 + b) * H * 0.03);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }

    // 달
    ctx.fillStyle = `rgba(255,246,220,${0.9 - bz * 0.7})`;
    ctx.beginPath(); ctx.arc(W * 0.82, H * 0.1, Math.min(W, H) * 0.04, 0, 6.29); ctx.fill();
    ctx.fillStyle = mix(skyP[1], '#4a5670', bz);
    ctx.beginPath(); ctx.arc(W * 0.835, H * 0.09, Math.min(W, H) * 0.036, 0, 6.29); ctx.fill();
    this.mountains(horizon, W, H, bz);

    // 땅
    const gnd = ctx.createLinearGradient(0, horizon, 0, H);
    gnd.addColorStop(0, mix(style.sky === 'blossom' ? '#dfd0ea' : '#c9d6ee', '#dfe6f0', bz));
    gnd.addColorStop(1, mix('#8ea3cc', '#c4cfdf', bz));
    ctx.fillStyle = gnd;
    ctx.beginPath(); ctx.moveTo(0, horizon + H * 0.03);
    ctx.quadraticCurveTo(W * 0.25, horizon - H * 0.02, W * 0.5, horizon + H * 0.01);
    ctx.quadraticCurveTo(W * 0.78, horizon + H * 0.04, W, horizon);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

    // 세계수 온기 빛(바닥)
    const tx = W / 2, ty = H * 0.8;
    const warm = Math.max(0, Math.min(1, (view.temp + 25) / 40));
    const pulse = 0.85 + 0.15 * Math.sin(t * 1.8);
    const glowR = Math.min(W, H) * (0.25 + view.tree * 0.035) * pulse;
    const gg = ctx.createRadialGradient(tx, ty - H * 0.12, 0, tx, ty - H * 0.12, glowR * 1.4);
    gg.addColorStop(0, `rgba(${lightP.glow},${0.35 + warm * 0.25})`);
    gg.addColorStop(0.5, `rgba(${lightP.glow2},${0.12 + warm * 0.1})`);
    gg.addColorStop(1, `rgba(${lightP.glow2},0)`);
    ctx.fillStyle = gg; ctx.fillRect(0, 0, W, H);

    this.hits = [];
    const S = Math.min(W, H * 0.75) / 9;
    const items = this.layout(view, W, H);
    items.push({ kind: 'tree', y: ty });
    // 장식 추가
    if (decor.includes('snowman')) items.push({ kind: 'snowman', x: W * 0.38, y: H * 0.84, s: S * 0.75 });
    if (decor.includes('ice_statue')) items.push({ kind: 'ice_statue', x: W * 0.62, y: H * 0.84, s: S * 0.82 });
    if (decor.includes('lanterns')) {
      items.push({ kind: 'lantern', x: W * 0.25, y: H * 0.74, s: S * 0.65 });
      items.push({ kind: 'lantern', x: W * 0.75, y: H * 0.74, s: S * 0.65 });
    }
    // 주민 & 동물 추가
    for (const a of this.actors) items.push({ kind: 'actor', actor: a, x: W * a.fx, y: H * a.fy, s: S * 0.5 });

    items.sort((a, b) => a.y - b.y);
    for (const it of items) {
      if (it.kind === 'tree') this.drawTree(view, tx, ty, H, t, lightP);
      else if (it.kind === 'snowman') drawSnowman(ctx, it.x, it.y, it.s);
      else if (it.kind === 'lantern') drawLantern(ctx, it.x, it.y, it.s, t);
      else if (it.kind === 'ice_statue') drawIceStatue(ctx, it.x, it.y, it.s, t);
      else if (it.kind === 'actor') drawActor(ctx, it.actor, it.x, it.y, it.s);
      else this.drawBuilding(it, view, t, dt);
    }

    // 말풍선(항상 건물 위로)
    for (const a of this.actors) {
      if (a.bubble && a.bubbleLife > 0) drawBubble(ctx, W * a.fx, H * a.fy - S * 0.78, a.bubble, Math.min(1, a.bubbleLife * 1.6));
    }

    // 연기
    ctx.save();
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const p = this.smoke[i];
      p.life -= dt * 0.5; p.y -= dt * 14; p.x += dt * (6 + bz * 60); p.r += dt * 3;
      if (p.life <= 0) { this.smoke.splice(i, 1); continue; }
      ctx.fillStyle = `rgba(220,225,240,${p.life * 0.35})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
    }
    ctx.restore();

    // 눈 / 벚꽃 눈송이
    const wind = bz * 220;
    const speed = 1 + bz * 3.5;
    ctx.fillStyle = style.sky === 'blossom' && bz < 0.3 ? 'rgba(255,220,238,0.9)' : 'rgba(255,255,255,0.9)';
    const target = Math.round(W * H / 2600 * (1 + bz * 2.5));
    while (this.snow.length < target) this.snow.push(this.newFlake(true));
    if (this.snow.length > target) this.snow.length = target;
    for (const f of this.snow) {
      f.y += f.vy * speed * dt; f.x += (f.vx + wind + Math.sin(t + f.ph) * 8) * dt;
      if (f.y > H + 5 || f.x > W + 60 || f.x < -60) Object.assign(f, this.newFlake(false), bz > 0.3 ? { x: Math.random() * W - W * 0.4 } : {});
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.29); ctx.fill();
    }
    if (bz > 0.02) {
      ctx.strokeStyle = `rgba(255,255,255,${0.25 * bz})`; ctx.lineWidth = 1;
      for (let i = 0; i < 30 * bz; i++) {
        const y = (i * 53 + t * 400) % H, x = (i * 97 + t * 900) % (W + 200) - 100;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 60, y + 12); ctx.stroke();
      }
      ctx.fillStyle = `rgba(225,235,250,${0.28 * bz})`; ctx.fillRect(0, 0, W, H);
    }
    if (view.temp < -15) {
      const a = Math.min(0.5, (-15 - view.temp) / 20);
      const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75);
      vg.addColorStop(0, 'rgba(120,170,255,0)'); vg.addColorStop(1, `rgba(150,200,255,${a})`);
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
    }
    ctx.textAlign = 'center'; ctx.font = '700 14px system-ui, sans-serif';
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt; f.y -= dt * 34;
      if (f.life <= 0) { this.floaters.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, f.life * 1.5);
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(20,20,40,0.7)'; ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  mountains(horizon, W, H, bz) {
    const { ctx } = this;
    const layers = [['#2a3a6e', '#6a7790', 0.16, 3], ['#3d4f86', '#7c88a0', 0.1, 5]];
    layers.forEach(([c1, c2, hh, n], li) => {
      ctx.fillStyle = mix(c1, c2, bz);
      ctx.beginPath(); ctx.moveTo(0, horizon + 4);
      for (let i = 0; i <= n * 2; i++) {
        const x = (i / (n * 2)) * W;
        const y = i % 2 ? horizon - H * hh * (0.7 + ((i * 37 + li * 11) % 10) / 30) : horizon - H * hh * 0.25;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W, horizon + 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = `rgba(235,242,255,${0.55 - li * 0.1})`;
      for (let i = 1; i <= n * 2; i += 2) {
        const x = (i / (n * 2)) * W, y = horizon - H * hh * (0.7 + ((i * 37 + li * 11) % 10) / 30);
        const dx = W / (n * 2) * 0.28;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + H * hh * 0.22); ctx.lineTo(x - dx, y + H * hh * 0.22); ctx.closePath(); ctx.fill();
      }
    });
  }

  layout(view, W, H) {
    const S = Math.min(W, H * 0.75) / 9;
    const items = [];
    const sc = (lv) => S * (0.85 + Math.min(lv, 20) * 0.015);
    const place = (id, fx, fy) => items.push({ kind: id, id, x: W * fx, y: H * fy, s: sc(view.fac[id] || 0), lv: view.fac[id] || 0 });
    const cabins = [[0.31, 0.7], [0.69, 0.7], [0.19, 0.79], [0.81, 0.79], [0.4, 0.665], [0.6, 0.665]];
    const hl = view.fac.housing || 0;
    const n = hl > 0 ? Math.min(6, 1 + Math.floor(hl / 2)) : 0;
    for (let i = 0; i < n; i++) items.push({ kind: 'housing', id: 'housing', x: W * cabins[i][0], y: H * cabins[i][1], s: sc(hl) * 0.85, lv: hl, label: i === 0 });
    place('lumber', 0.12, 0.885);
    place('mine', 0.88, 0.885);
    place('well', 0.3, 0.93);
    place('greenhouse', 0.7, 0.93);
    place('furnace', 0.5, 0.965);
    return items;
  }

  drawTree(view, tx, ty, H, t, lightP) {
    const { ctx } = this;
    const lv = Math.max(1, Math.min(10, view.tree || 1));
    const tr = buildTree(lv);
    const size = H * (0.16 + lv * 0.052);
    ctx.save();
    ctx.translate(tx, ty);
    const sway = Math.sin(t * 0.8) * 0.006 * (1 + this.blizzardLevel * 4);
    ctx.fillStyle = 'rgba(245,248,255,0.95)';
    ctx.beginPath(); ctx.ellipse(0, 2, size * 0.22, size * 0.04, 0, 0, 6.29); ctx.fill();
    ctx.lineCap = 'round';
    for (const sg of tr.segs) {
      const k = 1 - sg.d * 0.06;
      ctx.strokeStyle = `rgb(${Math.round(92 * k + 20)},${Math.round(58 * k + 10)},${Math.round(40 * k + 8)})`;
      ctx.lineWidth = Math.max(1, sg.w * size);
      const sw = sway * sg.d * size;
      ctx.beginPath();
      ctx.moveTo(sg.x * size + sway * (sg.d - 1) * size, sg.y * size);
      ctx.quadraticCurveTo(sg.cx * size + sw * 0.7, sg.cy * size, sg.x2 * size + sw, sg.y2 * size);
      ctx.stroke();
      if (sg.d <= 3 && sg.w * size > 3) {
        ctx.strokeStyle = 'rgba(240,246,255,0.55)'; ctx.lineWidth = Math.max(1, sg.w * size * 0.3);
        ctx.beginPath(); ctx.moveTo(sg.x * size - sg.w * size * 0.2, sg.y * size);
        ctx.quadraticCurveTo(sg.cx * size + sw * 0.7 - sg.w * size * 0.2, sg.cy * size, sg.x2 * size + sw - sg.w * size * 0.2, sg.y2 * size); ctx.stroke();
      }
    }
    const crownY = tr.minY * size * 0.75;
    const cg = ctx.createRadialGradient(0, crownY, 0, 0, crownY, size * (0.35 + lv * 0.02));
    cg.addColorStop(0, `rgba(${lightP.glow},${0.24 + lv * 0.02})`); cg.addColorStop(1, `rgba(${lightP.glow2},0)`);
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, crownY, size * 0.6, 0, 6.29); ctx.fill();

    ctx.globalCompositeOperation = 'lighter';
    for (const lf of tr.leaves) {
      const tw = 0.65 + 0.35 * Math.sin(t * 2 + lf.ph);
      const r = size * 0.012 * lf.s * (lv <= 2 ? 1.6 : 1) + 1.2;
      const sw = sway * 6 * size * Math.abs(lf.y);
      let col;
      if (lv <= 2 && view.style?.light === 'gold') col = [120 + lf.hue * 60, 220, 120];
      else col = lf.hue < 0.55 ? lightP.c1 : lf.hue < 0.85 ? lightP.c2 : lightP.c3;
      const g = ctx.createRadialGradient(lf.x * size + sw, lf.y * size, 0, lf.x * size + sw, lf.y * size, r * 3);
      g.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${0.95 * tw})`);
      g.addColorStop(0.35, `rgba(${col[0]},${col[1]},${col[2]},${0.35 * tw})`);
      g.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lf.x * size + sw, lf.y * size, r * 3, 0, 6.29); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const fl of tr.flowers) {
      const x = fl.x * size + sway * 6 * size * Math.abs(fl.y), y = fl.y * size;
      const r = size * 0.009 * fl.s + 1.5;
      ctx.fillStyle = 'rgba(255,214,232,0.95)';
      for (let p = 0; p < 5; p++) {
        const a = p * 1.2566 + t * 0.3 + fl.ph;
        ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.75, 0, 6.29); ctx.fill();
      }
      ctx.fillStyle = '#ffd35a'; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, 6.29); ctx.fill();
    }
    if (lv >= 10) {
      ctx.strokeStyle = `rgba(${lightP.mote},${0.38 + 0.2 * Math.sin(t * 2)})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, tr.minY * size - size * 0.04, size * 0.18, size * 0.04, 0, 0, 6.29); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    const motes = 4 + lv * 2;
    for (let i = 0; i < motes; i++) {
      const a = i * 2.39996 + t * 0.2;
      const rr = size * (0.15 + (i % 5) * 0.06);
      const x = Math.cos(a) * rr, y = crownY + Math.sin(a * 1.3) * rr * 0.6 - ((t * 10 + i * 13) % 30);
      ctx.fillStyle = `rgba(${lightP.mote},${0.4 + 0.3 * Math.sin(t * 3 + i)})`;
      ctx.beginPath(); ctx.arc(x, y, 1.6, 0, 6.29); ctx.fill();
    }
    ctx.restore();
    const halfW = Math.max(0.2, (tr.maxX - tr.minX) / 2) * size;
    this.hits.push({ id: 'tree', x: tx - halfW, y: ty + tr.minY * size, w: halfW * 2, h: -tr.minY * size + 8 });
  }

  drawBuilding(it, view, t, dt) {
    const { ctx } = this;
    const { x, y, s, lv } = it;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(60,80,130,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.62, s * 0.12, 0, 0, 6.29); ctx.fill();
    if (lv <= 0) {
      ctx.fillStyle = '#7a5236'; ctx.fillRect(-2, -s * 0.55, 4, s * 0.55);
      ctx.fillStyle = '#a7774f'; roundRect(ctx, -s * 0.32, -s * 0.62, s * 0.64, s * 0.24, 4); ctx.fill();
      ctx.fillStyle = '#fff3d6'; ctx.font = `700 ${Math.max(9, s * 0.13)}px system-ui,sans-serif`; ctx.textAlign = 'center';
      ctx.fillText('건설 예정', 0, -s * 0.46);
      ctx.restore();
      this.hits.push({ id: it.id, x: x - s * 0.4, y: y - s * 0.7, w: s * 0.8, h: s * 0.75 });
      return;
    }
    const fn = { housing: drawCabin, lumber: drawLumber, mine: drawMine, well: drawWell, greenhouse: drawGreenhouse, furnace: drawFurnace }[it.kind];
    const smokeAt = fn(ctx, s, t, view);
    ctx.restore();
    if (smokeAt && Math.random() < dt * (it.kind === 'furnace' ? 3 * Math.max(0.3, view.furnacePower || 0) : 1.2)) {
      this.smoke.push({ x: x + smokeAt[0], y: y + smokeAt[1], r: 2 + Math.random() * 2, life: 1 });
    }
    if (it.kind !== 'housing' || it.label) {
      const label = `Lv.${lv}`;
      ctx.font = '700 10px system-ui,sans-serif'; ctx.textAlign = 'center';
      const bw = ctx.measureText(label).width + 10;
      const by = y - s * 1.12;
      ctx.fillStyle = 'rgba(20,24,52,0.72)'; roundRect(ctx, x - bw / 2, by - 9, bw, 15, 7); ctx.fill();
      ctx.fillStyle = '#ffdf9a'; ctx.fillText(label, x, by + 2);
    }
    this.hits.push({ id: it.id, x: x - s * 0.62, y: y - s * 1.05, w: s * 1.24, h: s * 1.12 });
  }
}

// ---------- 살아 움직이는 주민 & 겨울 동물 ----------
function drawActor(ctx, a, x, y, s) {
  const hop = a.wait > 0 ? 0 : Math.abs(Math.sin(a.phase)) * s * 0.16;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(40,55,95,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 1, s * 0.34, s * 0.09, 0, 0, 6.29); ctx.fill();
  ctx.translate(0, -hop);
  ctx.scale(a.dir, 1);

  if (a.kind === 'villager') {
    // 외투 몸통
    ctx.fillStyle = a.coat;
    ctx.beginPath(); ctx.moveTo(-s * 0.24, 0); ctx.lineTo(-s * 0.16, -s * 0.45); ctx.lineTo(s * 0.16, -s * 0.45); ctx.lineTo(s * 0.24, 0); ctx.closePath(); ctx.fill();
    // 목도리
    ctx.fillStyle = '#fff3d4'; ctx.fillRect(-s * 0.17, -s * 0.47, s * 0.34, s * 0.08);
    // 머리
    ctx.fillStyle = '#ffe0be'; ctx.beginPath(); ctx.arc(0, -s * 0.58, s * 0.18, 0, 6.29); ctx.fill();
    // 겨울 모자
    ctx.fillStyle = a.coat; ctx.beginPath(); ctx.arc(0, -s * 0.63, s * 0.19, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -s * 0.84, s * 0.06, 0, 6.29); ctx.fill();
    // 눈
    ctx.fillStyle = '#241812'; ctx.beginPath(); ctx.arc(s * 0.06, -s * 0.58, s * 0.025, 0, 6.29); ctx.fill();
  } else if (a.kind === 'fox') {
    // 복슬복슬한 꼬리
    ctx.fillStyle = '#f8fbff';
    ctx.beginPath(); ctx.ellipse(-s * 0.32, -s * 0.18, s * 0.22, s * 0.11, -0.35, 0, 6.29); ctx.fill();
    // 몸통
    ctx.beginPath(); ctx.ellipse(0, -s * 0.16, s * 0.26, s * 0.14, 0, 0, 6.29); ctx.fill();
    // 머리 & 귀
    ctx.beginPath(); ctx.arc(s * 0.22, -s * 0.28, s * 0.14, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.moveTo(s * 0.15, -s * 0.38); ctx.lineTo(s * 0.18, -s * 0.54); ctx.lineTo(s * 0.26, -s * 0.4); ctx.fill();
    ctx.fillStyle = '#ffb5c5'; ctx.beginPath(); ctx.arc(s * 0.21, -s * 0.45, s * 0.03, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#1b1d28'; ctx.beginPath(); ctx.arc(s * 0.33, -s * 0.28, s * 0.028, 0, 6.29); ctx.fill();
  } else if (a.kind === 'bear') {
    // 통통한 아기 북극곰
    ctx.fillStyle = '#f4f8ff';
    ctx.beginPath(); ctx.ellipse(0, -s * 0.24, s * 0.34, s * 0.24, 0, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.26, -s * 0.38, s * 0.18, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.18, -s * 0.54, s * 0.06, 0, 6.29); ctx.arc(s * 0.32, -s * 0.54, s * 0.06, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#222634'; ctx.beginPath(); ctx.arc(s * 0.36, -s * 0.37, s * 0.03, 0, 6.29); ctx.fill();
    // 빨간 목도리
    ctx.fillStyle = '#e85b6a'; ctx.fillRect(s * 0.08, -s * 0.34, s * 0.24, s * 0.08);
  }
  ctx.restore();
}

function drawBubble(ctx, x, y, text, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '700 10px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 12;
  const h = 18;
  ctx.fillStyle = 'rgba(18, 25, 56, 0.88)';
  ctx.strokeStyle = 'rgba(255, 224, 150, 0.55)';
  ctx.lineWidth = 1;
  roundRect(ctx, x - w / 2, y - h, w, h, 8);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff5d9';
  ctx.textAlign = 'center';
  ctx.fillText(text, x, y - 5);
  ctx.restore();
}

// ---------- 마을 장식 ----------
function drawSnowman(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(50,70,115,0.24)'; ctx.beginPath(); ctx.ellipse(0, 1, s * 0.35, s * 0.09, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#f5f9ff';
  ctx.beginPath(); ctx.arc(0, -s * 0.2, s * 0.24, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(0, -s * 0.52, s * 0.16, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#e04f5f'; ctx.fillRect(-s * 0.16, -s * 0.4, s * 0.32, s * 0.07); ctx.fillRect(s * 0.06, -s * 0.36, s * 0.07, s * 0.18);
  ctx.fillStyle = '#2d3247'; ctx.fillRect(-s * 0.16, -s * 0.66, s * 0.32, s * 0.04); ctx.fillRect(-s * 0.11, -s * 0.84, s * 0.22, s * 0.18);
  ctx.fillStyle = '#ff8a3a'; ctx.beginPath(); ctx.moveTo(0, -s * 0.52); ctx.lineTo(s * 0.14, -s * 0.49); ctx.lineTo(0, -s * 0.47); ctx.fill();
  ctx.restore();
}
function drawLantern(ctx, x, y, s, t) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#3e4560'; ctx.fillRect(-s * 0.04, -s * 0.78, s * 0.08, s * 0.78);
  ctx.fillRect(-s * 0.12, -s * 0.82, s * 0.24, s * 0.06);
  const fl = 0.85 + 0.15 * Math.sin(t * 5 + x);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(0, -s * 0.68, 0, 0, -s * 0.68, s * 0.55);
  g.addColorStop(0, `rgba(255,215,110,${0.7 * fl})`); g.addColorStop(1, 'rgba(255,165,60,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -s * 0.68, s * 0.55, 0, 6.29); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffe39a'; ctx.fillRect(-s * 0.07, -s * 0.76, s * 0.14, s * 0.15);
  ctx.restore();
}
function drawIceStatue(ctx, x, y, s, t) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(130,210,255,0.28)'; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.36, s * 0.09, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(185,235,255,0.85)';
  ctx.fillRect(-s * 0.26, -s * 0.12, s * 0.52, s * 0.12);
  ctx.beginPath(); ctx.moveTo(-s * 0.16, -s * 0.12); ctx.lineTo(-s * 0.06, -s * 0.68); ctx.lineTo(s * 0.12, -s * 0.76); ctx.lineTo(s * 0.18, -s * 0.12); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(s * 0.02, -s * 0.68); ctx.lineTo(-s * 0.08, -s * 0.92); ctx.moveTo(s * 0.02, -s * 0.68); ctx.lineTo(s * 0.12, -s * 0.94); ctx.stroke();
  const tw = 0.5 + 0.5 * Math.sin(t * 4);
  ctx.fillStyle = `rgba(255,255,255,${tw})`; ctx.beginPath(); ctx.arc(s * 0.06, -s * 0.55, s * 0.05, 0, 6.29); ctx.fill();
  ctx.restore();
}

// ---------- 건물 일러스트 ----------
function drawCabin(ctx, s, t) {
  const w = s * 0.9, h = s * 0.5;
  ctx.fillStyle = '#7b4a2e'; ctx.fillRect(-w / 2, -h, w, h);
  ctx.strokeStyle = 'rgba(50,25,12,0.45)'; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-w / 2, -h + (h / 4) * i); ctx.lineTo(w / 2, -h + (h / 4) * i); ctx.stroke(); }
  ctx.fillStyle = '#5b5f73'; ctx.fillRect(w * 0.18, -h - s * 0.42, s * 0.12, s * 0.3);
  ctx.fillStyle = '#5a2f22';
  ctx.beginPath(); ctx.moveTo(-w * 0.62, -h + 2); ctx.lineTo(0, -h - s * 0.42); ctx.lineTo(w * 0.62, -h + 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f8ff';
  ctx.beginPath(); ctx.moveTo(-w * 0.66, -h + 1); ctx.lineTo(0, -h - s * 0.46); ctx.lineTo(w * 0.66, -h + 1);
  ctx.quadraticCurveTo(w * 0.4, -h - s * 0.06, w * 0.2, -h - s * 0.1); ctx.quadraticCurveTo(0, -h - s * 0.2, -w * 0.3, -h - s * 0.06);
  ctx.quadraticCurveTo(-w * 0.5, -h - s * 0.02, -w * 0.66, -h + 1); ctx.fill();
  const fl = 0.85 + 0.15 * Math.sin(t * 6 + s);
  ctx.fillStyle = `rgba(255,${Math.round(190 * fl)},90,1)`;
  ctx.fillRect(-w * 0.32, -h * 0.72, w * 0.22, h * 0.32);
  ctx.fillStyle = 'rgba(255,200,100,0.25)'; ctx.beginPath(); ctx.arc(-w * 0.21, -h * 0.56, s * 0.25, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#4a2a18'; ctx.fillRect(w * 0.08, -h * 0.62, w * 0.22, h * 0.62);
  ctx.fillStyle = '#ffd27a'; ctx.beginPath(); ctx.arc(w * 0.26, -h * 0.3, 1.4, 0, 6.29); ctx.fill();
  return [w * 0.24, -h - s * 0.45];
}
function drawLumber(ctx, s) {
  ctx.fillStyle = '#6b4128'; ctx.fillRect(-s * 0.5, -s * 0.45, s * 0.5, s * 0.45);
  ctx.fillStyle = '#4b2a1a'; ctx.beginPath(); ctx.moveTo(-s * 0.56, -s * 0.44); ctx.lineTo(-s * 0.25, -s * 0.7); ctx.lineTo(s * 0.06, -s * 0.44); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f8ff'; ctx.beginPath(); ctx.moveTo(-s * 0.58, -s * 0.44); ctx.lineTo(-s * 0.25, -s * 0.73); ctx.lineTo(s * 0.08, -s * 0.44); ctx.lineTo(-s * 0.25, -s * 0.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2e1a10'; ctx.fillRect(-s * 0.36, -s * 0.3, s * 0.2, s * 0.3);
  const logs = [[0.18, -0.09], [0.36, -0.09], [0.54, -0.09], [0.27, -0.25], [0.45, -0.25], [0.36, -0.41]];
  for (const [lx, ly] of logs) {
    ctx.fillStyle = '#8a5a35'; ctx.beginPath(); ctx.arc(s * lx, s * ly, s * 0.09, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#e2b47c'; ctx.beginPath(); ctx.arc(s * lx, s * ly, s * 0.065, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#a77445'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(s * lx, s * ly, s * 0.03, 0, 6.29); ctx.stroke();
  }
  ctx.fillStyle = '#f4f8ff'; ctx.beginPath(); ctx.ellipse(s * 0.36, -s * 0.49, s * 0.08, s * 0.025, 0, 0, 6.29); ctx.fill();
  return null;
}
function drawMine(ctx, s, t) {
  ctx.fillStyle = '#5e6585';
  ctx.beginPath(); ctx.moveTo(-s * 0.62, 0); ctx.quadraticCurveTo(-s * 0.5, -s * 0.8, 0, -s * 0.82); ctx.quadraticCurveTo(s * 0.55, -s * 0.78, s * 0.62, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f1f5ff'; ctx.beginPath(); ctx.moveTo(-s * 0.4, -s * 0.62); ctx.quadraticCurveTo(0, -s * 0.95, s * 0.4, -s * 0.62); ctx.quadraticCurveTo(0, -s * 0.72, -s * 0.4, -s * 0.62); ctx.fill();
  ctx.fillStyle = '#1c1a28'; ctx.beginPath(); ctx.moveTo(-s * 0.2, 0); ctx.lineTo(-s * 0.2, -s * 0.3); ctx.arc(0, -s * 0.3, s * 0.2, Math.PI, 0); ctx.lineTo(s * 0.2, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8b5e3a'; ctx.lineWidth = Math.max(2, s * 0.05);
  ctx.beginPath(); ctx.moveTo(-s * 0.22, 0); ctx.lineTo(-s * 0.22, -s * 0.36); ctx.lineTo(s * 0.22, -s * 0.36); ctx.lineTo(s * 0.22, 0); ctx.stroke();
  const cr = [[-0.42, -0.2, '#8fe8ff'], [0.4, -0.25, '#ffd45c'], [0.32, -0.5, '#b7a6ff']];
  for (const [cx, cy, c] of cr) {
    const tw = 0.7 + 0.3 * Math.sin(t * 3 + cx * 9);
    ctx.fillStyle = c; ctx.globalAlpha = tw;
    ctx.beginPath(); ctx.moveTo(s * cx, s * cy - s * 0.1); ctx.lineTo(s * cx + s * 0.045, s * cy); ctx.lineTo(s * cx, s * cy + s * 0.05); ctx.lineTo(s * cx - s * 0.045, s * cy); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }
  return null;
}
function drawWell(ctx, s) {
  ctx.fillStyle = '#8b93ad'; ctx.beginPath(); ctx.ellipse(0, -s * 0.12, s * 0.32, s * 0.1, 0, 0, 6.29); ctx.fill();
  ctx.fillRect(-s * 0.32, -s * 0.32, s * 0.64, s * 0.2);
  ctx.fillStyle = '#a7aec5'; ctx.beginPath(); ctx.ellipse(0, -s * 0.32, s * 0.32, s * 0.1, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#5fb7ef'; ctx.beginPath(); ctx.ellipse(0, -s * 0.32, s * 0.24, s * 0.065, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(-s * 0.05, -s * 0.33, s * 0.08, s * 0.02, 0, 0, 6.29); ctx.stroke();
  ctx.fillStyle = '#6b4128'; ctx.fillRect(-s * 0.3, -s * 0.78, s * 0.05, s * 0.46); ctx.fillRect(s * 0.25, -s * 0.78, s * 0.05, s * 0.46);
  ctx.fillStyle = '#4b2a1a'; ctx.beginPath(); ctx.moveTo(-s * 0.42, -s * 0.72); ctx.lineTo(0, -s * 0.95); ctx.lineTo(s * 0.42, -s * 0.72); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f8ff'; ctx.beginPath(); ctx.moveTo(-s * 0.45, -s * 0.72); ctx.lineTo(0, -s * 0.98); ctx.lineTo(s * 0.45, -s * 0.72); ctx.lineTo(0, -s * 0.86); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#3b2416'; ctx.beginPath(); ctx.moveTo(0, -s * 0.72); ctx.lineTo(0, -s * 0.5); ctx.stroke();
  ctx.fillStyle = '#8a5a35'; ctx.fillRect(-s * 0.05, -s * 0.52, s * 0.1, s * 0.08);
  return null;
}
function drawGreenhouse(ctx, s, t) {
  const w = s * 0.62, h = s * 0.62;
  ctx.fillStyle = '#5a4a3e'; ctx.fillRect(-w, -s * 0.1, w * 2, s * 0.1);
  const g = ctx.createLinearGradient(0, -h, 0, 0);
  g.addColorStop(0, 'rgba(200,240,255,0.55)'); g.addColorStop(1, 'rgba(150,220,200,0.45)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-w, -s * 0.1); ctx.quadraticCurveTo(-w, -h - s * 0.1, 0, -h - s * 0.12); ctx.quadraticCurveTo(w, -h - s * 0.1, w, -s * 0.1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,210,120,0.35)'; ctx.beginPath(); ctx.arc(0, -s * 0.3, s * 0.35, 0, 6.29); ctx.fill();
  for (let i = -2; i <= 2; i++) {
    ctx.fillStyle = i % 2 ? '#4fae5a' : '#69c46b';
    const sw = Math.sin(t * 1.5 + i) * 1.5;
    ctx.beginPath(); ctx.ellipse(i * w * 0.36 + sw, -s * 0.2, s * 0.07, s * 0.12, 0, 0, 6.29); ctx.fill();
    if (i % 2 === 0) { ctx.fillStyle = '#ff8a5c'; ctx.beginPath(); ctx.arc(i * w * 0.36 + sw, -s * 0.28, s * 0.03, 0, 6.29); ctx.fill(); }
  }
  ctx.strokeStyle = 'rgba(245,250,255,0.9)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-w, -s * 0.1); ctx.quadraticCurveTo(-w, -h - s * 0.1, 0, -h - s * 0.12); ctx.quadraticCurveTo(w, -h - s * 0.1, w, -s * 0.1); ctx.stroke();
  for (const fx of [-0.5, 0, 0.5]) { ctx.beginPath(); ctx.moveTo(fx * w, -s * 0.1); ctx.lineTo(fx * w * 0.8, -h + (fx ? s * 0.08 : -s * 0.1)); ctx.stroke(); }
  ctx.fillStyle = '#f4f8ff'; ctx.beginPath(); ctx.ellipse(0, -h - s * 0.1, w * 0.45, s * 0.05, 0, 0, 6.29); ctx.fill();
  return null;
}
function drawFurnace(ctx, s, t, view) {
  const p = view.furnacePower ?? 2;
  ctx.fillStyle = '#5f6278';
  ctx.beginPath(); ctx.moveTo(-s * 0.36, 0); ctx.lineTo(-s * 0.28, -s * 0.34); ctx.lineTo(s * 0.28, -s * 0.34); ctx.lineTo(s * 0.36, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7d8199'; ctx.fillRect(-s * 0.33, -s * 0.4, s * 0.66, s * 0.08);
  for (let i = -2; i <= 2; i++) { ctx.fillStyle = 'rgba(40,40,60,0.35)'; ctx.fillRect(i * s * 0.12 - 1, -s * 0.3, 2, s * 0.28); }
  if (p > 0) {
    const fs = 0.5 + p * 0.25;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, -s * 0.5, 0, 0, -s * 0.5, s * 0.9 * fs);
    glow.addColorStop(0, 'rgba(255,170,60,0.55)'); glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -s * 0.5, s * 0.9 * fs, 0, 6.29); ctx.fill();
    const cols = ['#ff6a2a', '#ffa23a', '#ffe08a'];
    cols.forEach((c, i) => {
      const k = 1 - i * 0.28;
      ctx.fillStyle = c; ctx.beginPath();
      ctx.moveTo(-s * 0.24 * k, -s * 0.4);
      for (let j = 0; j <= 6; j++) {
        const xx = -s * 0.24 * k + (j / 6) * s * 0.48 * k;
        const hh = s * (0.25 + 0.2 * Math.abs(Math.sin(t * 7 + j * 1.7 + i))) * fs * k * (j % 2 ? 1 : 0.55);
        ctx.lineTo(xx, -s * 0.4 - hh);
      }
      ctx.lineTo(s * 0.24 * k, -s * 0.4); ctx.closePath(); ctx.fill();
    });
    ctx.restore();
    return [0, -s * 0.9];
  }
  return null;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function mix(a, b, k) {
  if (k <= 0) return a; if (k >= 1) return b;
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - k) + ((pb >> 16) & 255) * k);
  const g = Math.round(((pa >> 8) & 255) * (1 - k) + ((pb >> 8) & 255) * k);
  const bl = Math.round((pa & 255) * (1 - k) + (pb & 255) * k);
  return `rgb(${r},${g},${bl})`;
}
