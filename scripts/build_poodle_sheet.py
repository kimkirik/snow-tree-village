#!/usr/bin/env python3
"""
초귀여운 갈색 스탠다드 푸들 '리치' (치비 비율 + 왕방울 눈 + 빨간 반다나 + 가죽 등짐) 6프레임 걷기 시트
"""
import math
import os
from PIL import Image, ImageDraw

OUT = '/Volumes/lucahdd/Antigravity/snow-tree-village/public/sprites/pet_poodle_sheet.webp'
PREVIEW = '/tmp/poodle_sheet_preview.png'
FRAMES = 6
CW, CH = 220, 180


def draw_cloud(draw, cx, cy, r, base, dark, hi, n=9, seed=0.0):
    draw.ellipse([cx - r * 1.04, cy - r * 0.88 + r * 0.14, cx + r * 1.04, cy + r * 1.06], fill=dark)
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=base)
    for i in range(n):
        a = (2 * math.pi * i) / n + seed
        pr = r * 0.44
        px = cx + math.cos(a) * r * 0.62
        py = cy + math.sin(a) * r * 0.56
        col = hi if py < cy - r * 0.1 else (dark if py > cy + r * 0.25 else base)
        draw.ellipse([px - pr, py - pr, px + pr, py + pr], fill=col)
    draw.ellipse([cx - r * 0.5, cy - r * 0.72, cx + r * 0.34, cy - r * 0.12], fill=hi)


def draw_capsule(draw, x0, y0, x1, y1, r0, r1, col):
    steps = 16
    for i in range(steps + 1):
        t = i / steps
        x = x0 + (x1 - x0) * t
        y = y0 + (y1 - y0) * t
        r = r0 + (r1 - r0) * t
        draw.ellipse([x - r, y - r, x + r, y + r], fill=col)


def draw_cute_leg(draw, hx, hy, fx, fy, w, col_dark, col_main, col_hi, col_puff, S):
    kx = hx + (fx - hx) * 0.5 + 3 * S
    ky = hy + (fy - hy) * 0.52
    draw_capsule(draw, hx, hy, kx, ky, w * 0.72, w * 0.55, col_dark)
    draw_capsule(draw, kx, ky, fx, fy, w * 0.55, w * 0.44, col_dark)
    draw_capsule(draw, hx, hy, kx, ky, w * 0.56, w * 0.42, col_main)
    draw_capsule(draw, kx, ky, fx, fy, w * 0.42, w * 0.33, col_main)
    draw_capsule(draw, hx + 1.5 * S, hy, kx + 1.5 * S, ky, w * 0.24, w * 0.2, col_hi)
    # 몽실몽실 둥근 발목 폼폼
    draw_cloud(draw, kx + (fx - kx) * 0.65, fy - 11 * S, 11.5 * S, col_main, col_dark, col_puff, n=7, seed=0.3)
    # 통통한 강아지 앞발
    draw.ellipse([fx - 9 * S, fy - 6 * S, fx + 11 * S, fy + 6 * S], fill=col_dark)
    draw.ellipse([fx - 7.5 * S, fy - 5 * S, fx + 9.5 * S, fy + 3.5 * S], fill=col_puff)


def render_frame(theta):
    S = 2
    W, H = CW * S, CH * S
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # 따뜻하고 사랑스러운 카라멜-초코 브라운 푸들 팔레트
    DARK = (92, 49, 25, 255)
    DEEP = (68, 34, 17, 255)
    MID = (142, 82, 44, 255)
    MAIN = (168, 102, 56, 255)
    HI = (208, 142, 92, 255)
    CREAM = (232, 186, 142, 255)
    CHEEK = (242, 138, 128, 185)
    TONGUE = (244, 114, 132, 255)
    NOSE = (44, 26, 22, 255)
    RED = (218, 68, 68, 255)
    RED_HI = (246, 108, 102, 255)
    BELL = (255, 222, 98, 255)
    LEATHER_D = (96, 56, 30, 255)
    LEATHER = (162, 102, 52, 255)
    LEATHER_HI = (206, 144, 84, 255)
    BLANKET = (86, 178, 198, 255)
    BLANKET_HI = (146, 224, 238, 255)

    bob = -abs(math.sin(theta)) * 8.5

    def leg_xy(hx, ph):
        return hx + math.sin(theta + ph) * 18.0, 158 - max(0.0, math.cos(theta + ph)) * 12.0

    # 뒤쪽 다리 (어두운 톤으로 입체감)
    blx, bly = leg_xy(74, math.pi)
    flx, fly = leg_xy(126, 0.0)
    draw_cute_leg(d, 74 * S, (108 + bob) * S, blx * S, bly * S, 16 * S, DEEP, DARK, MID, MAIN, S)
    draw_cute_leg(d, 126 * S, (108 + bob) * S, flx * S, fly * S, 16 * S, DEEP, DARK, MID, MAIN, S)

    # 동글동글 폼폼 꼬리 (신나게 흔들흔들)
    tw = math.sin(theta * 2.0 + 0.5) * 8.0
    tx, ty = 44 + tw * 0.5, 78 + bob - abs(tw) * 0.25
    d.line([(62 * S, (94 + bob) * S), (tx * S, ty * S)], fill=DARK, width=10 * S)
    draw_cloud(d, tx * S, ty * S, 16 * S, MAIN, DARK, HI, n=8, seed=0.8)

    # 통통한 곰돌이 몸통
    draw_cloud(d, 80 * S, (100 + bob) * S, 24 * S, MAIN, DARK, HI, n=9, seed=0.2)
    draw_cloud(d, 102 * S, (98 + bob) * S, 25 * S, MAIN, DARK, HI, n=9, seed=0.6)
    draw_cloud(d, 122 * S, (96 + bob) * S, 27 * S, MAIN, DARK, HI, n=10, seed=1.1)

    # 아기자기한 가죽 배낭 + 말린 담요 롤
    by = 78 + bob
    d.line([(100 * S, (by + 8) * S), (100 * S, (by + 42) * S)], fill=LEATHER_D, width=7 * S)
    d.rounded_rectangle([78 * S, (by - 10) * S, 114 * S, (by + 6) * S], radius=8 * S, fill=BLANKET, outline=(46, 118, 138, 255), width=2 * S)
    d.rounded_rectangle([82 * S, (by - 8) * S, 110 * S, (by - 1) * S], radius=4 * S, fill=BLANKET_HI)
    d.rounded_rectangle([78 * S, (by + 2) * S, 114 * S, (by + 30) * S], radius=9 * S, fill=LEATHER_D)
    d.rounded_rectangle([80 * S, (by + 4) * S, 112 * S, (by + 28) * S], radius=8 * S, fill=LEATHER)
    d.rounded_rectangle([80 * S, (by + 4) * S, 112 * S, (by + 16) * S], radius=7 * S, fill=LEATHER_HI)
    d.ellipse([92 * S, (by + 12) * S, 100 * S, (by + 20) * S], fill=BELL)

    # 앞쪽 다리 (교차 스윙)
    brx, bry = leg_xy(78, 0.0)
    frx, fry = leg_xy(130, math.pi)
    draw_cute_leg(d, 78 * S, (112 + bob) * S, brx * S, bry * S, 17 * S, DARK, MAIN, HI, CREAM, S)
    draw_cute_leg(d, 130 * S, (112 + bob) * S, frx * S, fry * S, 17 * S, DARK, MAIN, HI, CREAM, S)

    # 빨간 반다나 스카프 + 금방울
    sy = 84 + bob
    d.polygon([(124 * S, sy * S), (156 * S, sy * S), (144 * S, (sy + 20) * S)], fill=RED)
    d.polygon([(128 * S, (sy + 2) * S), (152 * S, (sy + 2) * S), (143 * S, (sy + 12) * S)], fill=RED_HI)
    d.ellipse([142 * S, (sy + 10) * S, 152 * S, (sy + 20) * S], fill=BELL, outline=(180, 128, 32, 255), width=2 * S)

    # 치비 비율 큰 머리 (살짝 끄덕임)
    hb = math.sin(theta + 0.4) * 3.0
    hx, hy = 148, 56 + bob + hb
    # 뒷귀
    draw_cloud(d, (hx + 16) * S, (hy + 2) * S, 11 * S, DARK, DEEP, MID, n=6, seed=0.4)
    # 둥근 테디베어 머리 본체
    draw_cloud(d, hx * S, hy * S, 26 * S, MAIN, DARK, HI, n=10, seed=0.2)
    # 폭신한 정수리 탑노트(아프로 폼폼)
    draw_cloud(d, (hx + 1) * S, (hy - 20) * S, 19 * S, MAIN, DARK, CREAM, n=9, seed=0.9)
    # 둥글고 귀여운 곰돌이 주둥이
    d.ellipse([(hx + 6) * S, (hy - 2) * S, (hx + 34) * S, (hy + 20) * S], fill=CREAM)
    # 앙증맞은 분홍 혀(살짝 내민 미소!)
    d.ellipse([(hx + 22) * S, (hy + 12) * S, (hx + 30) * S, (hy + 21) * S], fill=TONGUE)
    d.arc([(hx + 15) * S, (hy + 7) * S, (hx + 30) * S, (hy + 16) * S], 15, 165, fill=NOSE, width=2 * S)
    # 하트 코
    d.ellipse([(hx + 26) * S, (hy - 1) * S, (hx + 38) * S, (hy + 9) * S], fill=NOSE)
    d.ellipse([(hx + 29) * S, (hy + 1) * S, (hx + 33) * S, (hy + 4) * S], fill=(135, 110, 105, 255))
    # 반짝반짝 왕방울 눈 (더블 캐치라이트!)
    ex, ey = hx + 12, hy - 5
    d.ellipse([(ex - 7) * S, (ey - 7.5) * S, (ex + 7) * S, (ey + 7.5) * S], fill=(32, 18, 12, 255))
    d.ellipse([(ex - 4) * S, (ey - 5) * S, (ex + 2) * S, (ey + 1) * S], fill=(255, 255, 255, 255))
    d.ellipse([(ex + 1) * S, (ey + 2) * S, (ex + 4) * S, (ey + 5) * S], fill=(255, 255, 255, 220))
    # 발그레한 볼터치
    d.ellipse([(hx + 2) * S, (hy + 3) * S, (hx + 13) * S, (hy + 11) * S], fill=CHEEK)
    # 복슬복슬 늘어진 앞귀 (바운스!)
    es = math.sin(theta + 0.8) * 3.2
    draw_cloud(d, (hx - 18 + es) * S, (hy + 2) * S, 13 * S, DARK, DEEP, MID, n=7, seed=0.5)
    draw_cloud(d, (hx - 21 + es * 1.2) * S, (hy + 15) * S, 12.5 * S, MAIN, DARK, HI, n=7, seed=1.1)

    return im.resize((CW, CH), Image.Resampling.LANCZOS)


def main():
    sheet = Image.new('RGBA', (CW * FRAMES, CH), (0, 0, 0, 0))
    for i in range(FRAMES):
        sheet.paste(render_frame((2 * math.pi * i) / FRAMES), (i * CW, 0))
    sheet.save(OUT, 'WEBP', quality=92, method=6)
    kb = os.path.getsize(OUT) / 1024.0
    print(f'SAVED {OUT}: {sheet.size}, {kb:.1f} KB')
    prev = Image.new('RGB', (CW * FRAMES, CH + 24), (28, 44, 72))
    d = ImageDraw.Draw(prev)
    d.text((10, 5), f'Cute Brown Poodle Richi ({CW}x{CH} x{FRAMES}, {kb:.1f} KB)', fill=(255, 228, 140))
    prev.paste(sheet, (0, 22), sheet)
    prev.save(PREVIEW)


if __name__ == '__main__':
    main()
