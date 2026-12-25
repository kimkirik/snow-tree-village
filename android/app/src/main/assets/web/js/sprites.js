// 설원의 세계수 v2.1 — 오프스크린 캔버스 텍스처 & 입체 스프라이트 베이커 (60fps 최적화)

function off(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

// 0) 스프라이트 흰 테두리(halo) 제거 — 로딩 시 1회만 오프스크린 캔버스에서 컬러 블리드 + 소프트 1px 침식
export function defringeImage(img) {
  try {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h || w * h > 1600000) return img; // 대형 시트(2688×512 등)는 이미 전처리됨 -> 메모리 보호
    const c = off(w, h);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const id = ctx.getImageData(0, 0, w, h);
    const d = id.data;
    const out = new Uint8ClampedArray(d);
    const idx = (x, y) => (y * w + x) * 4;
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = idx(x, y);
        const a = d[i + 3];
        if (a <= 16 || a >= 238) continue;
        // 주변 불투명 픽셀 RGB 평균으로 컬러 블리드
        let sr = 0, sg = 0, sb = 0, cnt = 0;
        let hasTrans = false;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            if (!ox && !oy) continue;
            const ni = idx(x + ox, y + oy);
            const na = d[ni + 3];
            if (na < 24) hasTrans = true;
            if (na > 228) { sr += d[ni]; sg += d[ni + 1]; sb += d[ni + 2]; cnt++; }
          }
        }
        if (cnt > 0) {
          const avgLum = (d[i] + d[i + 1] + d[i + 2]) / 3;
          const nLum = (sr + sg + sb) / (cnt * 3);
          if (avgLum > nLum + 26) {
            out[i] = Math.round(sr / cnt);
            out[i + 1] = Math.round(sg / cnt);
            out[i + 2] = Math.round(sb / cnt);
          }
        }
        // 흰 매트 1px 소프트 침식
        if (hasTrans && a < 185) out[i + 3] = Math.round(a * 0.62);
      }
    }
    id.data.set(out);
    ctx.putImageData(id, 0, 0);
    c.complete = true;
    c.naturalWidth = w;
    c.naturalHeight = h;
    return c;
  } catch {
    return img;
  }
}

// 1) 눈결 & 미세 노이즈가 베이크된 타일 (반복 패턴용)
export function bakeSnowTile(theme = 'aurora') {
  const S = 256;
  const c = off(S, S);
  const ctx = c.getContext('2d');
  const r = rng(1001 + theme.charCodeAt(0));
  const pal = {
    aurora: ['#dce8fa', '#c8daf3', '#eef5ff', '#b9cbe8'],
    dawn: ['#f3e2dc', '#e2c5ce', '#fff3ee', '#c5a1b4'],
    meteor: ['#cad9f4', '#b1c5e8', '#e6f0ff', '#8ea8d6'],
    blossom: ['#f3e3f0', '#e0c6df', '#fff2fa', '#c19fc6'],
  }[theme] || ['#dce8fa', '#c8daf3', '#eef5ff', '#b9cbe8'];

  ctx.fillStyle = pal[0];
  ctx.fillRect(0, 0, S, S);

  // 부드러운 눈 언덕 음영 (타일 경계 자연스럽게 랩핑)
  for (let i = 0; i < 18; i++) {
    const x = r() * S, y = r() * S;
    const rx = 28 + r() * 48, ry = 12 + r() * 22;
    const col = r() < 0.5 ? pal[1] : pal[2];
    for (const ox of [-S, 0, S]) {
      for (const oy of [-S, 0, S]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 2, x + ox, y + oy, rx);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.ellipse(x + ox, y + oy, rx, ry, 0, 0, 6.29); ctx.fill();
      }
    }
  }
  // 미세 눈 결정 반짝임 + 그림자 알갱이
  for (let i = 0; i < 240; i++) {
    const x = r() * S, y = r() * S;
    ctx.fillStyle = r() < 0.65 ? 'rgba(255,255,255,0.55)' : pal[3];
    ctx.globalAlpha = 0.25 + r() * 0.35;
    ctx.fillRect(x, y, r() < 0.2 ? 2 : 1.3, r() < 0.2 ? 2 : 1.3);
  }
  ctx.globalAlpha = 1;
  return c;
}

// 2) 다층 잎 + 눈 덩어리 + 하이라이트·림라이트가 베이크된 소나무 스프라이트 3종
export function bakePineSprites() {
  const palettes = [
    { dark: '#173b36', mid: '#255c4e', hi: '#3c856f', snow: '#f4f9ff', snowSh: '#c6d8f0' },
    { dark: '#1b3e47', mid: '#296066', hi: '#418c8d', snow: '#f6faff', snowSh: '#c2d6ee' },
    { dark: '#1d4034', mid: '#2f6950', hi: '#4b946e', snow: '#f4f9ff', snowSh: '#cbdcf2' },
  ];
  return palettes.map((p, idx) => {
    const W = 96, H = 124;
    const c = off(W, H);
    const ctx = c.getContext('2d');
    const cx = W / 2, by = H - 14;
    const r = rng(440 + idx * 71);

    // 줄기 (그라데이션 + 껍질 음영)
    const tg = ctx.createLinearGradient(cx - 8, 0, cx + 8, 0);
    tg.addColorStop(0, '#4a2b19'); tg.addColorStop(0.55, '#7a4b2c'); tg.addColorStop(1, '#3b2012');
    ctx.fillStyle = tg;
    ctx.beginPath(); ctx.moveTo(cx - 7, by + 2); ctx.lineTo(cx - 4, by - 26); ctx.lineTo(cx + 4, by - 26); ctx.lineTo(cx + 7, by + 2); ctx.closePath(); ctx.fill();

    // 4단 풍성한 나뭇잎 층 + 눈 덩어리 + 림라이트
    const tiers = [
      { y: by - 16, w: 36, h: 32 },
      { y: by - 36, w: 30, h: 30 },
      { y: by - 55, w: 23, h: 27 },
      { y: by - 73, w: 15, h: 24 },
    ];
    for (const t of tiers) {
      // 어두운 아랫면(입체 그림자)
      ctx.fillStyle = p.dark;
      ctx.beginPath();
      ctx.moveTo(cx - t.w, t.y + 3);
      ctx.quadraticCurveTo(cx - t.w * 0.45, t.y - t.h * 0.4, cx, t.y - t.h);
      ctx.quadraticCurveTo(cx + t.w * 0.45, t.y - t.h * 0.4, cx + t.w, t.y + 3);
      ctx.quadraticCurveTo(cx, t.y + 9, cx - t.w, t.y + 3);
      ctx.closePath(); ctx.fill();

      // 중간 잎 덩어리 (그라데이션)
      const lg = ctx.createLinearGradient(cx - t.w, t.y - t.h, cx + t.w, t.y);
      lg.addColorStop(0, p.hi); lg.addColorStop(0.55, p.mid); lg.addColorStop(1, p.dark);
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(cx - t.w * 0.94, t.y);
      ctx.quadraticCurveTo(cx - t.w * 0.4, t.y - t.h * 0.48, cx, t.y - t.h);
      ctx.quadraticCurveTo(cx + t.w * 0.4, t.y - t.h * 0.48, cx + t.w * 0.94, t.y);
      ctx.quadraticCurveTo(cx, t.y + 5, cx - t.w * 0.94, t.y);
      ctx.closePath(); ctx.fill();

      // 눈 덩어리 (위쪽 하이라이트 + 아래쪽 푸른 그림자)
      ctx.fillStyle = p.snowSh;
      ctx.beginPath();
      ctx.moveTo(cx - t.w * 0.72, t.y - t.h * 0.32);
      ctx.quadraticCurveTo(cx - t.w * 0.3, t.y - t.h * 0.65, cx, t.y - t.h - 1);
      ctx.quadraticCurveTo(cx + t.w * 0.3, t.y - t.h * 0.65, cx + t.w * 0.72, t.y - t.h * 0.32);
      ctx.quadraticCurveTo(cx + t.w * 0.35, t.y - t.h * 0.12, cx, t.y - t.h * 0.28);
      ctx.quadraticCurveTo(cx - t.w * 0.35, t.y - t.h * 0.12, cx - t.w * 0.72, t.y - t.h * 0.32);
      ctx.closePath(); ctx.fill();

      ctx.fillStyle = p.snow;
      ctx.beginPath();
      ctx.moveTo(cx - t.w * 0.64, t.y - t.h * 0.38);
      ctx.quadraticCurveTo(cx - t.w * 0.25, t.y - t.h * 0.7, cx, t.y - t.h - 1);
      ctx.quadraticCurveTo(cx + t.w * 0.25, t.y - t.h * 0.7, cx + t.w * 0.6, t.y - t.h * 0.38);
      ctx.quadraticCurveTo(cx, t.y - t.h * 0.28, cx - t.w * 0.64, t.y - t.h * 0.38);
      ctx.closePath(); ctx.fill();
    }
    // 미세 하이라이트 점
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.arc(cx + (r() - 0.5) * 26, by - 30 - r() * 55, 1.4, 0, 6.29); ctx.fill();
    }
    return { canvas: c, ax: cx, ay: by };
  });
}

// 3) 입체 수정 광맥 스프라이트 베이크 (빙하 얼음 반사광)
export function bakeOreSprite() {
  const W = 84, H = 76;
  const c = off(W, H);
  const ctx = c.getContext('2d');
  const cx = W / 2, by = H - 14;

  // 바위 본체 (다각형 면 분할 로우폴리 감성)
  ctx.fillStyle = '#3f4969';
  ctx.beginPath(); ctx.moveTo(cx - 28, by); ctx.lineTo(cx - 22, by - 22); ctx.lineTo(cx - 2, by - 32); ctx.lineTo(cx + 24, by - 20); ctx.lineTo(cx + 28, by); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5c698f';
  ctx.beginPath(); ctx.moveTo(cx - 26, by); ctx.lineTo(cx - 20, by - 20); ctx.lineTo(cx - 2, by - 32); ctx.lineTo(cx + 4, by - 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7b8ab3';
  ctx.beginPath(); ctx.moveTo(cx - 20, by - 20); ctx.lineTo(cx - 2, by - 32); ctx.lineTo(cx + 12, by - 24); ctx.lineTo(cx - 4, by - 14); ctx.closePath(); ctx.fill();

  // 바위 위 눈
  ctx.fillStyle = '#eef5ff';
  ctx.beginPath(); ctx.moveTo(cx - 18, by - 20); ctx.quadraticCurveTo(cx - 2, by - 36, cx + 14, by - 22); ctx.quadraticCurveTo(cx, by - 24, cx - 18, by - 20); ctx.fill();

  // 수정 크리스탈 3개 (그라데이션 + 림라이트)
  const crystals = [
    [cx - 8, by - 16, -0.22, 10, 26, '#7be0ff', '#d6f7ff'],
    [cx + 6, by - 18, 0.14, 12, 32, '#ffd45c', '#fff6c2'],
    [cx + 17, by - 12, 0.42, 8, 20, '#9fc4ff', '#e8f2ff'],
  ];
  for (const [x, y, rot, w, h, c1, c2] of crystals) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    const cg = ctx.createLinearGradient(0, -h, 0, 0);
    cg.addColorStop(0, c2); cg.addColorStop(1, c1);
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(-w * 0.32, -h * 0.72); ctx.lineTo(0, -h); ctx.lineTo(w * 0.32, -h * 0.72); ctx.lineTo(w / 2, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.moveTo(0, -h); ctx.lineTo(-w * 0.32, -h * 0.72); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  return { canvas: c, ax: cx, ay: by };
}

// 4) 부드러운 가산 합성(Glow) 텍스처 베이크 (매 프레임 RadialGradient 생성 제거 → 초고속!)
export function bakeGlowSprite(rgb) {
  const S = 192;
  const c = off(S, S);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, S / 2);
  g.addColorStop(0, `rgba(${rgb}, 0.62)`);
  g.addColorStop(0.35, `rgba(${rgb}, 0.28)`);
  g.addColorStop(0.7, `rgba(${rgb}, 0.08)`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return c;
}
