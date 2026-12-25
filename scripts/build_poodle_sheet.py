#!/usr/bin/env python3
"""
갈색 스탠다드 푸들 '리치'(가죽 등짐 착용) 6프레임 걷기 스프라이트 시트 생성기
- 곱슬 갈색 털, 푸들 특유의 정수리 폼폼, 늘어진 곱슬 귀, 꼬리 폼폼, 발목 커프, 가죽 배낭/담요 롤
- 6프레임 교차 보행(앞·뒷다리 스윙 + 발 들림 + 귀/꼬리 바운스)
"""
import math
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = '/Volumes/lucahdd/Antigravity/snow-tree-village/public/sprites/pet_poodle_sheet.webp'
PREVIEW = '/tmp/poodle_sheet_preview.png'
FRAMES = 6
CW, CH = 220, 180


def draw_curly_puff(draw, cx, cy, r, base, dark, hi, n=9, seed=0):
    # 그림자층
    draw.ellipse([cx - r * 1.05, cy - r * 0.92 + r * 0.14, cx + r * 1.05, cy + r * 1.05], fill=dark)
    # 메인 볼
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=base)
    # 곱슬 버블 텍스처
    for i in range(n):
        a = (2 * math.pi * i) / n + seed
        pr = r * 0.42
        px = cx + math.cos(a) * r * 0.62
        py = cy + math.sin(a) * r * 0.58
        col = hi if py < cy - r * 0.08 else (dark if py > cy + r * 0.25 else base)
        draw.ellipse([px - pr, py - pr, px + pr, py + pr], fill=col)
    # 상단 하이라이트
    draw.ellipse([cx - r * 0.48, cy - r * 0.72, cx + r * 0.36, cy - r * 0.14], fill=hi)


def draw_capsule(draw, x0, y0, x1, y1, r0, r1, col):
    """부드러운 둥근 캡슐(테이퍼드 관절)."""
    steps = 18
    for i in range(steps + 1):
        t = i / steps
        x = x0 + (x1 - x0) * t
        y = y0 + (y1 - y0) * t
        r = r0 + (r1 - r0) * t
        draw.ellipse([x - r, y - r, x + r, y + r], fill=col)


def draw_leg(draw, hip_x, hip_y, foot_x, foot_y, w, col_dark, col_main, col_hi, col_cuff, S):
    # 무릎/발목 자연스럽게 꺾인 2분절 다리
    knee_x = hip_x + (foot_x - hip_x) * 0.48 + 4 * S
    knee_y = hip_y + (foot_y - hip_y) * 0.52
    r_hip = (w * 0.68)
    r_knee = (w * 0.46)
    r_ankle = (w * 0.36)
    # 외곽 어두운 섀도 레이어
    draw_capsule(draw, hip_x, hip_y, knee_x, knee_y, r_hip + 2 * S, r_knee + 2 * S, col_dark)
    draw_capsule(draw, knee_x, knee_y, foot_x, foot_y, r_knee + 2 * S, r_ankle + 2 * S, col_dark)
    # 메인 둥근 털 레이어
    draw_capsule(draw, hip_x, hip_y, knee_x, knee_y, r_hip, r_knee, col_main)
    draw_capsule(draw, knee_x, knee_y, foot_x, foot_y, r_knee, r_ankle, col_main)
    # 앞쪽 하이라이트(볼륨감)
    draw_capsule(draw, hip_x + 2 * S, hip_y, knee_x + 1.5 * S, knee_y, r_hip * 0.42, r_knee * 0.4, col_hi)
    # 푸들 발목 폼폼 커프 (둥글고 복슬복슬)
    cy = foot_y - 12 * S
    cx = knee_x + (foot_x - knee_x) * 0.65
    draw_curly_puff(draw, cx, cy, 10.5 * S, col_main, col_dark, col_cuff, n=8, seed=0.4)
    # 둥근 앞발
    draw.ellipse([foot_x - 8 * S, foot_y - 6 * S, foot_x + 10 * S, foot_y + 5 * S], fill=col_dark)
    draw.ellipse([foot_x - 7 * S, foot_y - 5 * S, foot_x + 9 * S, foot_y + 3 * S], fill=col_hi)


def render_poodle_frame(theta):
    # 2배 슈퍼샘플링 후 축소해 계단현상 없이 매끈하게
    S = 2
    W, H = CW * S, CH * S
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # 색상 팔레트 (차가운 설광 림라이트 + 따뜻한 밤갈색 푸들 털)
    FUR_DARK = (74, 41, 22, 255)
    FUR_MID = (118, 68, 38, 255)
    FUR_MAIN = (146, 88, 50, 255)
    FUR_HI = (186, 122, 76, 255)
    FUR_RIM = (212, 168, 128, 255)
    EAR_DARK = (62, 33, 18, 255)
    NOSE = (36, 24, 20, 255)
    LEATHER_DARK = (84, 48, 26, 255)
    LEATHER = (148, 88, 44, 255)
    LEATHER_HI = (188, 124, 68, 255)
    BRASS = (242, 204, 102, 255)
    BLANKET = (64, 146, 168, 255)
    BLANKET_HI = (112, 198, 218, 255)

    bob = -abs(math.sin(theta)) * 8.0
    base_y = 152 + bob
    cx = 108

    # 좌표 헬퍼 (스케일 S 적용)
    def sc(x, y): return (x * S, y * S)

    def leg_xy(hx, hy, ph):
        sw = math.sin(theta + ph) * 20.0
        lift = max(0.0, math.cos(theta + ph)) * 12.0
        return hx + sw, 158 - lift

    # 뒤쪽 레이어 다리 (어두운 톤으로 깊이감)
    bl_fx, bl_fy = leg_xy(74, 106, math.pi)
    fl_fx, fl_fy = leg_xy(132, 106, 0.0)
    draw_leg(d, 74 * S, (104 + bob) * S, bl_fx * S, bl_fy * S, 13 * S, (54, 29, 15, 255), FUR_DARK, FUR_MID, FUR_MAIN, S)
    draw_leg(d, 132 * S, (104 + bob) * S, fl_fx * S, fl_fy * S, 13 * S, (54, 29, 15, 255), FUR_DARK, FUR_MID, FUR_MAIN, S)

    # 꼬리 + 푸들 폼폼 (살랑살랑)
    tail_ang = math.sin(theta * 2.0 + 0.5) * 0.25
    tx0, ty0 = 58 * S, (86 + bob) * S
    tx1 = (38 + math.sin(tail_ang) * 14) * S
    ty1 = (60 + bob + math.cos(tail_ang) * 4) * S
    d.line([(tx0, ty0), (tx1, ty1)], fill=FUR_DARK, width=10 * S)
    d.line([(tx0, ty0), (tx1, ty1)], fill=FUR_MID, width=7 * S)
    draw_curly_puff(d, tx1, ty1, 14 * S, FUR_MAIN, FUR_DARK, FUR_HI, n=8, seed=1.0)

    # 몸통 (허리 잘록 + 가슴 풍성)
    d.ellipse([60 * S, (76 + bob) * S, 146 * S, (120 + bob) * S], fill=FUR_DARK)
    d.ellipse([62 * S, (78 + bob) * S, 144 * S, (116 + bob) * S], fill=FUR_MAIN)
    # 엉덩이 곱슬 볼
    draw_curly_puff(d, 78 * S, (94 + bob) * S, 22 * S, FUR_MAIN, FUR_DARK, FUR_HI, n=8, seed=0.2)
    # 가슴 풍성한 털(푸들 자켓)
    draw_curly_puff(d, 130 * S, (90 + bob) * S, 26 * S, FUR_MAIN, FUR_DARK, FUR_HI, n=10, seed=0.7)

    # 가죽 등짐/새들백 (몸통 위 & 옆면에 딱 붙은 아기자기한 배낭!)
    by = 76 + bob
    # 가죽 끈(가슴-배 고정)
    d.line([(106 * S, (by + 4) * S), (106 * S, (by + 40) * S)], fill=LEATHER_DARK, width=7 * S)
    d.line([(106 * S, (by + 4) * S), (106 * S, (by + 40) * S)], fill=LEATHER, width=4 * S)
    # 말린 하늘색 담요 롤
    d.rounded_rectangle([82 * S, (by - 14) * S, 118 * S, (by + 2) * S], radius=7 * S, fill=BLANKET, outline=(40, 100, 120, 255), width=2 * S)
    d.rounded_rectangle([86 * S, (by - 12) * S, 114 * S, (by - 6) * S], radius=4 * S, fill=BLANKET_HI)
    # 옆면 가죽 주머니(새들백)
    d.rounded_rectangle([80 * S, (by - 2) * S, 120 * S, (by + 30) * S], radius=8 * S, fill=LEATHER_DARK)
    d.rounded_rectangle([82 * S, (by) * S, 118 * S, (by + 28) * S], radius=7 * S, fill=LEATHER)
    d.rounded_rectangle([82 * S, (by) * S, 118 * S, (by + 13) * S], radius=6 * S, fill=LEATHER_HI)
    # 황동 버클
    d.rounded_rectangle([96 * S, (by + 10) * S, 104 * S, (by + 18) * S], radius=2 * S, fill=BRASS)

    # 앞쪽 레이어 다리 (밝은 톤, 뒤쪽 다리와 완전 교차 스윙!)
    br_fx, br_fy = leg_xy(78, 110, 0.0)
    fr_fx, fr_fy = leg_xy(136, 110, math.pi)
    draw_leg(d, 78 * S, (108 + bob) * S, br_fx * S, br_fy * S, 14 * S, FUR_DARK, FUR_MAIN, FUR_HI, FUR_RIM, S)
    draw_leg(d, 136 * S, (108 + bob) * S, fr_fx * S, fr_fy * S, 14 * S, FUR_DARK, FUR_MAIN, FUR_HI, FUR_RIM, S)

    # 목 & 머리 (살짝 끄덕임)
    head_bob = math.sin(theta + 0.4) * 3.0
    hx, hy = 152, 60 + bob + head_bob
    # 목
    d.rounded_rectangle([130 * S, (58 + bob) * S, 156 * S, (94 + bob) * S], radius=12 * S, fill=FUR_MAIN)
    # 머리 본체
    d.ellipse([(hx - 20) * S, (hy - 18) * S, (hx + 22) * S, (hy + 22) * S], fill=FUR_MAIN)
    # 푸들 주둥이(길쭉하고 귀엽게)
    d.rounded_rectangle([(hx + 10) * S, (hy - 4) * S, (hx + 39) * S, (hy + 14) * S], radius=8 * S, fill=FUR_HI)
    d.ellipse([(hx + 31) * S, (hy - 4) * S, (hx + 42) * S, (hy + 6) * S], fill=NOSE)
    # 하이라이트 코
    d.ellipse([(hx + 33) * S, (hy - 3) * S, (hx + 37) * S, (hy) * S], fill=(120, 100, 95, 255))
    # 반짝이는 까만 눈
    d.ellipse([(hx + 10) * S, (hy - 8) * S, (hx + 19) * S, (hy + 1) * S], fill=(26, 18, 14, 255))
    d.ellipse([(hx + 12) * S, (hy - 7) * S, (hx + 15) * S, (hy - 4) * S], fill=(255, 255, 255, 255))
    # 정수리 곱슬 폼폼 (스탠다드 푸들 시그니처!)
    draw_curly_puff(d, (hx + 2) * S, (hy - 17) * S, 15 * S, FUR_MAIN, FUR_DARK, FUR_HI, n=8, seed=0.3)
    # 길게 늘어진 곱슬 귀 (살랑 바운스)
    ear_sw = math.sin(theta + 0.8) * 3.0
    draw_curly_puff(d, (hx - 12 + ear_sw) * S, (hy + 4) * S, 12 * S, EAR_DARK, (48, 25, 13, 255), FUR_MID, n=7, seed=0.5)
    draw_curly_puff(d, (hx - 15 + ear_sw * 1.2) * S, (hy + 16) * S, 11 * S, FUR_DARK, (48, 25, 13, 255), FUR_MAIN, n=7, seed=1.1)

    return im.resize((CW, CH), Image.Resampling.LANCZOS)


def main():
    sheet = Image.new('RGBA', (CW * FRAMES, CH), (0, 0, 0, 0))
    for i in range(FRAMES):
        theta = (2.0 * math.pi * i) / FRAMES
        fim = render_poodle_frame(theta)
        sheet.paste(fim, (i * CW, 0))
    sheet.save(OUT, 'WEBP', quality=90, method=6)
    kb = os.path.getsize(OUT) / 1024.0
    print(f'SAVED {OUT}: {sheet.size} (cell {CW}x{CH} x{FRAMES}), {kb:.1f} KB')

    prev = Image.new('RGB', (CW * FRAMES, CH + 24), (28, 44, 72))
    pd = ImageDraw.Draw(prev)
    pd.text((10, 5), f'pet_poodle_sheet.webp — Brown Standard Poodle "리치" ({CW}x{CH} x{FRAMES}, {kb:.1f} KB)', fill=(255, 228, 140))
    prev.paste(sheet, (0, 22), sheet)
    prev.save(PREVIEW)
    print(f'SAVED {PREVIEW}')


if __name__ == '__main__':
    main()
