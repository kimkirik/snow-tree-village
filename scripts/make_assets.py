from PIL import Image, ImageDraw, ImageFilter, ImageFont
import math, os

ROOT = "/Volumes/lucahdd/Antigravity/snow-tree-village"

def draw_scene(w, h, rounded=False):
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    # 밤하늘 그라데이션
    for y in range(h):
        r_ratio = y / h
        r = int(11 + r_ratio * 38)
        g = int(18 + r_ratio * 42)
        b = int(52 + r_ratio * 66)
        d.line([(0, y), (w, y)], fill=(r, g, b, 255))

    # 별
    stars = [(0.12, 0.14, 3), (0.24, 0.09, 2), (0.37, 0.17, 2.5), (0.64, 0.11, 2), (0.86, 0.22, 3), (0.72, 0.27, 2), (0.18, 0.30, 2), (0.48, 0.08, 2.5)]
    for sx, sy, sr in stars:
        cx, cy = int(w * sx), int(h * sy)
        rr = max(1, int(sr * min(w, h) / 512))
        d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=(255, 248, 220, 220))

    # 초승달
    mx, my, mr = int(w * 0.80), int(h * 0.18), int(min(w, h) * 0.065)
    d.ellipse([mx - mr, my - mr, mx + mr, my + mr], fill=(255, 244, 206, 245))
    d.ellipse([mx - mr + int(mr * 0.35), my - mr - int(mr * 0.15), mx + mr + int(mr * 0.35), my + mr - int(mr * 0.15)], fill=(22, 34, 78, 255))

    # 먼 산
    hy = int(h * 0.68)
    d.polygon([(0, hy), (int(w * 0.18), int(h * 0.52)), (int(w * 0.36), hy)], fill=(42, 58, 110, 255))
    d.polygon([(int(w * 0.62), hy), (int(w * 0.82), int(h * 0.50)), (w, hy)], fill=(42, 58, 110, 255))

    # 눈 덮인 땅
    d.ellipse([-int(w * 0.1), hy - int(h * 0.06), int(w * 1.1), int(h * 1.25)], fill=(202, 218, 242, 255))
    d.ellipse([-int(w * 0.1), hy + int(h * 0.05), int(w * 1.1), int(h * 1.3)], fill=(176, 198, 230, 255))

    # 세계수 따뜻한 빛 글로우
    glow = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    tx, ty = int(w * 0.5), int(h * 0.78)
    gr = int(min(w, h) * 0.36)
    gd.ellipse([tx - gr, int(h * 0.45) - gr, tx + gr, int(h * 0.45) + gr], fill=(255, 185, 80, 145))
    gd.ellipse([tx - int(gr * 0.6), int(h * 0.45) - int(gr * 0.6), tx + int(gr * 0.6), int(h * 0.45) + int(gr * 0.6)], fill=(255, 224, 130, 185))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=max(12, min(w, h) // 16)))
    img = Image.alpha_composite(img, glow)
    d = ImageDraw.Draw(img)

    # 세계수 줄기 & 가지
    s = min(w, h) / 512.0
    d.line([(tx, ty), (tx, int(ty - 165 * s))], fill=(124, 74, 44, 255), width=max(4, int(34 * s)))
    branches = [
        ((tx, int(ty - 90 * s)), (int(tx - 78 * s), int(ty - 162 * s)), 18),
        ((tx, int(ty - 98 * s)), (int(tx + 82 * s), int(ty - 168 * s)), 18),
        ((tx, int(ty - 135 * s)), (int(tx - 50 * s), int(ty - 215 * s)), 14),
        ((tx, int(ty - 135 * s)), (int(tx + 54 * s), int(ty - 210 * s)), 14),
    ]
    for p1, p2, bw in branches:
        d.line([p1, p2], fill=(108, 64, 38, 255), width=max(3, int(bw * s)))

    # 세계수 황금 수관
    crowns = [
        (tx, int(ty - 200 * s), 86, (255, 182, 72, 240)),
        (int(tx - 68 * s), int(ty - 170 * s), 60, (255, 152, 58, 235)),
        (int(tx + 70 * s), int(ty - 172 * s), 62, (255, 162, 62, 235)),
        (tx, int(ty - 252 * s), 58, (255, 214, 108, 245)),
    ]
    for cx, cy, cr, col in crowns:
        r = int(cr * s)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)

    # 반짝이 빛방울
    lights = [(-44, -210, 8), (38, -200, 9), (0, -258, 7), (-74, -162, 6), (76, -168, 7), (16, -160, 6)]
    for lx, ly, lr in lights:
        r = max(2, int(lr * s))
        d.ellipse([int(tx + lx * s) - r, int(ty + ly * s) - r, int(tx + lx * s) + r, int(ty + ly * s) + r], fill=(255, 250, 218, 245))

    # 좌우 오두막
    for hx_off in (-145, 145):
        hx = int(tx + hx_off * s)
        hy2 = int(ty + 18 * s)
        bw, bh = int(52 * s), int(32 * s)
        d.rectangle([hx - bw // 2, hy2 - bh, hx + bw // 2, hy2], fill=(122, 72, 44, 255))
        d.polygon([(hx - int(bw * 0.68), hy2 - bh + 2), (hx, hy2 - bh - int(28 * s)), (hx + int(bw * 0.68), hy2 - bh + 2)], fill=(244, 248, 255, 255))
        wx = hx - int(12 * s) if hx_off < 0 else hx + int(2 * s)
        d.rectangle([wx, hy2 - int(22 * s), wx + int(12 * s), hy2 - int(10 * s)], fill=(255, 208, 102, 255))

    # 눈송이
    flakes = [(0.08, 0.40), (0.22, 0.56), (0.35, 0.34), (0.66, 0.42), (0.88, 0.50), (0.76, 0.64), (0.14, 0.72), (0.91, 0.74)]
    for fx, fy in flakes:
        r = max(2, int(3.2 * s))
        d.ellipse([int(w * fx) - r, int(h * fy) - r, int(w * fx) + r, int(h * fy) + r], fill=(255, 255, 255, 215))

    if rounded:
        mask = Image.new("L", (w, h), 0)
        md = ImageDraw.Draw(mask)
        md.rounded_rectangle([0, 0, w, h], radius=int(w * 0.22), fill=255)
        out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
        out.paste(img, (0, 0), mask)
        return out
    return img

os.makedirs(f"{ROOT}/public/icons", exist_ok=True)
icon512 = draw_scene(512, 512, rounded=True)
icon512.save(f"{ROOT}/public/icons/icon-512.png")
icon512.resize((192, 192), Image.LANCZOS).save(f"{ROOT}/public/icons/icon-192.png")

og = draw_scene(1200, 630, rounded=False).convert("RGB")
og.save(f"{ROOT}/public/icons/og.png")

thumb = draw_scene(1200, 800, rounded=False).convert("RGB")
td = ImageDraw.Draw(thumb)
# 하단 타이틀 배너
banner = Image.new("RGBA", (1200, 150), (10, 16, 40, 190))
thumb_rgba = thumb.convert("RGBA")
thumb_rgba.alpha_composite(banner, (0, 650))
td = ImageDraw.Draw(thumb_rgba)
font_path = "/System/Library/Fonts/AppleSDGothicNeo.ttc"
if os.path.exists(font_path):
    f1 = ImageFont.truetype(font_path, 56, index=8)
    f2 = ImageFont.truetype(font_path, 28, index=4)
else:
    f1 = ImageFont.load_default()
    f2 = ImageFont.load_default()
td.text((60, 672), "설원의 세계수", font=f1, fill=(255, 236, 176, 255))
td.text((60, 742), "Snow Tree Village · 세계수 성장 · 눈보라 생존 · 마을 방문 & 랭킹", font=f2, fill=(210, 224, 250, 240))
thumb_rgba.convert("RGB").save(f"{ROOT}/public/thumb.jpg", quality=92)
print("Assets generated successfully.")
