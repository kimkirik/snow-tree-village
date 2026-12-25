#!/usr/bin/env python3
"""
기존 고해상도 투명 스프라이트에서 자연스러운 6프레임 움직임 스프라이트 스트립(*_sheet.webp) 생성
- 순수 numpy + Pillow 기반 쌍선형(bilinear) 역매핑 워핑 (구멍/찢김/흰 테두리 없음)
- 각 프레임은 동일한 셀 크기, 발바닥/바닥선 기준 정렬
"""
import os
import math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

BASE = '/Volumes/lucahdd/Antigravity/snow-tree-village/public/sprites'
FRAMES = 6


def sample_bilinear(img_arr, sx, sy):
    """RGBA float32 배열(H, W, 4)에서 좌표 (sx, sy)를 쌍선형 보간 샘플링."""
    H, W, _ = img_arr.shape
    x0 = np.floor(sx).astype(np.int32)
    y0 = np.floor(sy).astype(np.int32)
    dx = (sx - x0)[..., None]
    dy = (sy - y0)[..., None]

    x1 = x0 + 1
    y1 = y0 + 1

    valid00 = (x0 >= 0) & (x0 < W) & (y0 >= 0) & (y0 < H)
    valid10 = (x1 >= 0) & (x1 < W) & (y0 >= 0) & (y0 < H)
    valid01 = (x0 >= 0) & (x0 < W) & (y1 >= 0) & (y1 < H)
    valid11 = (x1 >= 0) & (x1 < W) & (y1 >= 0) & (y1 < H)

    x0c = np.clip(x0, 0, W - 1)
    x1c = np.clip(x1, 0, W - 1)
    y0c = np.clip(y0, 0, H - 1)
    y1c = np.clip(y1, 0, H - 1)

    c00 = img_arr[y0c, x0c] * valid00[..., None]
    c10 = img_arr[y0c, x1c] * valid10[..., None]
    c01 = img_arr[y1c, x0c] * valid01[..., None]
    c11 = img_arr[y1c, x1c] * valid11[..., None]

    # 프리멀티플라이드 알파로 보간하면 테두리 색 번짐(흰 매트) 방지
    out = (
        c00 * (1 - dx) * (1 - dy)
        + c10 * dx * (1 - dy)
        + c01 * (1 - dx) * dy
        + c11 * dx * dy
    )
    a = out[..., 3:4]
    rgb = np.where(a > 1e-3, out[..., :3] / np.maximum(a, 1e-3), 0.0)
    res = np.concatenate([np.clip(rgb, 0, 255), np.clip(a * 255.0, 0, 255)], axis=-1)
    return res.astype(np.uint8)


def to_premul(im):
    arr = np.array(im.convert('RGBA'), dtype=np.float32)
    a = arr[..., 3:4] / 255.0
    return np.concatenate([arr[..., :3] * a, a], axis=-1)


def pad_canvas(im, pad_x, pad_top, pad_bot):
    w, h = im.size
    nw, nh = w + pad_x * 2, h + pad_top + pad_bot
    out = Image.new('RGBA', (nw, nh), (0, 0, 0, 0))
    out.paste(im, (pad_x, pad_top))
    return out


def smoothstep(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def make_grid(H, W):
    ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
    return xs, ys


def build_quadruped_sheet(name, cell_h, leg_start_y, leg_zones, tail_zone=None, head_zone=None,
                          stride_amp=22.0, lift_amp=9.0, bob_amp=6.0, tilt_deg=2.2, pad_x_frac=0.14):
    """
    leg_zones: list of (x_min_f, x_max_f, phase_offset_rad)
    """
    im = Image.open(f'{BASE}/{name}.webp').convert('RGBA')
    w0, h0 = im.size
    pad_x = int(w0 * pad_x_frac)
    pad_top = int(h0 * 0.06)
    pad_bot = int(h0 * 0.03)
    pim = pad_canvas(im, pad_x, pad_top, pad_bot)
    arr = to_premul(pim)
    H, W, _ = arr.shape
    xs, ys = make_grid(H, W)

    # 패딩 적용된 좌표계 비율
    ox, oy = pad_x, pad_top
    u = (xs - ox) / float(w0)
    v = (ys - oy) / float(h0)

    # 다리 영역 부드러운 가중치 (y가 leg_start_y 아래로 내려갈수록 0 -> 1)
    v_leg = smoothstep((v - leg_start_y) / max(0.06, 1.0 - leg_start_y))

    frames = []
    for f in range(FRAMES):
        theta = (2.0 * math.pi * f) / FRAMES
        # 역매핑: 목적지 (xs, ys) -> 원본 (sx, sy)
        sx = xs.copy()
        sy = ys.copy()

        # 1. 몸통 전체 상하 바운스 (두 발짝 주기 -> 2*theta)
        bob = -abs(math.sin(theta)) * bob_amp * (h0 / 480.0)
        sy -= bob

        # 2. 미세한 몸통 앞뒤 기울기 (피벗: 몸통 중심)
        cx, cy = ox + w0 * 0.5, oy + h0 * 0.5
        ang = math.radians(math.sin(theta) * tilt_deg)
        ca, sa = math.cos(-ang), math.sin(-ang)
        rx = (sx - cx) * ca - (sy - cy) * sa + cx
        ry = (sx - cx) * sa + (sy - cy) * ca + cy
        # 상체에만 약간 강하게 적용
        body_tilt_w = 1.0 - v_leg * 0.7
        sx = sx + (rx - sx) * body_tilt_w
        sy = sy + (ry - sy) * body_tilt_w

        # 3. 각 다리 교차 스윙 + 들림(step lift)
        for (x0f, x1f, ph) in leg_zones:
            # 좌우 가우시안/사다리꼴 마스크로 다리 경계 부드럽게
            xc = (x0f + x1f) * 0.5
            hw = max(0.04, (x1f - x0f) * 0.65)
            wx = smoothstep(1.0 - np.abs(u - xc) / hw)
            w_mask = wx * v_leg

            swing = math.sin(theta + ph)
            lift = max(0.0, math.cos(theta + ph))  # 앞으로 나아갈 때 발이 들림
            dx = swing * stride_amp * (w0 / 480.0)
            dy = -lift * lift_amp * (h0 / 480.0)
            sx -= w_mask * dx
            sy -= w_mask * dy

        # 4. 꼬리 살랑임 (있을 경우)
        if tail_zone is not None:
            tx_end, ty_max, tail_amp = tail_zone
            wt = smoothstep((tx_end - u) / max(0.08, tx_end)) * (1.0 - smoothstep((v - ty_max) / 0.14))
            dy_t = math.sin(theta * 2.0 + 0.6) * tail_amp * (h0 / 400.0)
            sy -= wt * dy_t

        # 5. 머리/목 끄덕임 (있을 경우)
        if head_zone is not None:
            hx_start, hy_max, head_amp = head_zone
            wh = smoothstep((u - hx_start) / max(0.08, 1.0 - hx_start)) * (1.0 - smoothstep((v - hy_max) / 0.16))
            dy_h = math.sin(theta + 0.4) * head_amp * (h0 / 480.0)
            sy -= wh * dy_h

        frame_arr = sample_bilinear(arr, sx, sy)
        fim = Image.fromarray(frame_arr, 'RGBA')
        # 목표 셀 높이로 깔끔하게 리사이즈 (비율 유지)
        cell_w = int(round(W * (cell_h / float(H))))
        fim = fim.resize((cell_w, cell_h), Image.Resampling.LANCZOS)
        frames.append(fim)

    cw, ch = frames[0].size
    sheet = Image.new('RGBA', (cw * FRAMES, ch), (0, 0, 0, 0))
    for i, fim in enumerate(frames):
        sheet.paste(fim, (i * cw, 0))
    out_path = f'{BASE}/{name}_sheet.webp'
    sheet.save(out_path, 'WEBP', quality=86, method=6)
    kb = os.path.getsize(out_path) / 1024.0
    print(f'OK {name}_sheet.webp: {sheet.size} (cell {cw}x{ch} x{FRAMES}), {kb:.1f} KB')
    return (cw, ch)


def build_crab_sheet(cell_h=128):
    im = Image.open(f'{BASE}/shell_crab.webp').convert('RGBA')
    w0, h0 = im.size
    pad_x, pad_top, pad_bot = int(w0 * 0.12), int(h0 * 0.14), int(h0 * 0.08)
    pim = pad_canvas(im, pad_x, pad_top, pad_bot)
    arr = to_premul(pim)
    H, W, _ = arr.shape
    xs, ys = make_grid(H, W)
    u = (xs - pad_x) / float(w0)
    v = (ys - pad_top) / float(h0)

    left_w = smoothstep((0.36 - u) / 0.18)
    right_w = smoothstep((u - 0.64) / 0.18)
    lower_w = smoothstep((v - 0.50) / 0.25)

    frames = []
    for f in range(FRAMES):
        theta = (2.0 * math.pi * f) / FRAMES
        sx, sy = xs.copy(), ys.copy()

        # 게 몸통 통통 튀는 옆걸음 바운스
        bob = -abs(math.sin(theta)) * 4.5
        sy -= bob

        # 왼다리/오른다리 번갈아 들썩 & 벌림 (옆걸음 스커틀)
        sy -= left_w * math.sin(theta) * 9.0
        sy -= right_w * math.sin(theta + math.pi) * 9.0
        sx -= left_w * lower_w * math.cos(theta) * 6.0
        sx += right_w * lower_w * math.cos(theta + math.pi) * 6.0

        # 미세 좌우 까딱임
        cx, cy = pad_x + w0 * 0.5, pad_top + h0 * 0.5
        ang = math.radians(math.sin(theta) * 4.0)
        ca, sa = math.cos(-ang), math.sin(-ang)
        rx = (sx - cx) * ca - (sy - cy) * sa + cx
        ry = (sx - cx) * sa + (sy - cy) * ca + cy

        frame_arr = sample_bilinear(arr, rx, ry)
        fim = Image.fromarray(frame_arr, 'RGBA')
        cw = int(round(W * (cell_h / float(H))))
        fim = fim.resize((cw, cell_h), Image.Resampling.LANCZOS)
        frames.append(fim)

    cw, ch = frames[0].size
    sheet = Image.new('RGBA', (cw * FRAMES, ch), (0, 0, 0, 0))
    for i, fim in enumerate(frames):
        sheet.paste(fim, (i * cw, 0))
    out_path = f'{BASE}/shell_crab_sheet.webp'
    sheet.save(out_path, 'WEBP', quality=88, method=6)
    kb = os.path.getsize(out_path) / 1024.0
    print(f'OK shell_crab_sheet.webp: {sheet.size} (cell {cw}x{ch} x{FRAMES}), {kb:.1f} KB')
    return (cw, ch)


def build_clam_sheet(cell_h=128):
    im = Image.open(f'{BASE}/shell_clam.webp').convert('RGBA')
    w0, h0 = im.size
    pad_x, pad_top, pad_bot = int(w0 * 0.10), int(h0 * 0.12), int(h0 * 0.08)
    pim = pad_canvas(im, pad_x, pad_top, pad_bot)
    arr = to_premul(pim)
    H, W, _ = arr.shape
    xs, ys = make_grid(H, W)
    v = (ys - pad_top) / float(h0)
    upper_w = smoothstep((0.68 - v) / 0.35)

    frames = []
    for f in range(FRAMES):
        theta = (2.0 * math.pi * f) / FRAMES
        open_p = (math.sin(theta - math.pi / 2) + 1.0) * 0.5  # 0 -> 1 -> 0
        sx, sy = xs.copy(), ys.copy()

        # 조개 윗껍질 살짝 열리고 닫히는 호흡 모션 + 좌우 미세 확장
        cx = pad_x + w0 * 0.5
        sy += upper_w * (open_p * 11.0 - 2.0) * (-1.0)
        sx = cx + (sx - cx) / (1.0 + open_p * 0.05)

        frame_arr = sample_bilinear(arr, sx, sy)
        fim = Image.fromarray(frame_arr, 'RGBA')

        # 활짝 열릴 때 진주 반짝임(은은한 빛 글로우) 합성
        if open_p > 0.35:
            glow_a = int((open_p - 0.35) / 0.65 * 145)
            glow = Image.new('RGBA', (W, H), (0, 0, 0, 0))
            gd = ImageDraw.Draw(glow)
            px, py = int(pad_x + w0 * 0.5), int(pad_top + h0 * 0.56)
            r = int(26 + open_p * 24)
            gd.ellipse([px - r, py - r, px + r, py + r], fill=(255, 248, 220, glow_a))
            glow = glow.filter(ImageFilter.GaussianBlur(radius=14))
            fim = Image.alpha_composite(fim, glow)

        cw = int(round(W * (cell_h / float(H))))
        fim = fim.resize((cw, cell_h), Image.Resampling.LANCZOS)
        frames.append(fim)

    cw, ch = frames[0].size
    sheet = Image.new('RGBA', (cw * FRAMES, ch), (0, 0, 0, 0))
    for i, fim in enumerate(frames):
        sheet.paste(fim, (i * cw, 0))
    out_path = f'{BASE}/shell_clam_sheet.webp'
    sheet.save(out_path, 'WEBP', quality=88, method=6)
    kb = os.path.getsize(out_path) / 1024.0
    print(f'OK shell_clam_sheet.webp: {sheet.size} (cell {cw}x{ch} x{FRAMES}), {kb:.1f} KB')
    return (cw, ch)


def build_fish_sheet(cell_h=96):
    im = Image.open(f'{BASE}/item_fish.webp').convert('RGBA')
    w0, h0 = im.size
    pad_x, pad_top, pad_bot = int(w0 * 0.12), int(h0 * 0.18), int(h0 * 0.18)
    pim = pad_canvas(im, pad_x, pad_top, pad_bot)
    arr = to_premul(pim)
    H, W, _ = arr.shape
    xs, ys = make_grid(H, W)
    u = (xs - pad_x) / float(w0)

    # 유영 S자 파동 (머리 쪽은 안정적, 꼬리로 갈수록 진폭 증가)
    tail_flex = smoothstep((1.0 - u) / 0.85) ** 1.35

    frames = []
    for f in range(FRAMES):
        theta = (2.0 * math.pi * f) / FRAMES
        sx, sy = xs.copy(), ys.copy()
        wave = np.sin(theta - u * 3.8) * 18.0 * tail_flex
        sy -= wave
        # 추진력에 따른 살짝 앞뒤 리듬
        sx -= math.sin(theta) * 4.0

        frame_arr = sample_bilinear(arr, sx, sy)
        fim = Image.fromarray(frame_arr, 'RGBA')
        cw = int(round(W * (cell_h / float(H))))
        fim = fim.resize((cw, cell_h), Image.Resampling.LANCZOS)
        frames.append(fim)

    cw, ch = frames[0].size
    sheet = Image.new('RGBA', (cw * FRAMES, ch), (0, 0, 0, 0))
    for i, fim in enumerate(frames):
        sheet.paste(fim, (i * cw, 0))
    out_path = f'{BASE}/sea_fish_sheet.webp'
    sheet.save(out_path, 'WEBP', quality=86, method=6)
    kb = os.path.getsize(out_path) / 1024.0
    print(f'OK sea_fish_sheet.webp: {sheet.size} (cell {cw}x{ch} x{FRAMES}), {kb:.1f} KB')
    return (cw, ch)


if __name__ == '__main__':
    sizes = {}
    # 순록 (deer): 뒷다리 2, 앞다리 2 교차 스윙 + 머리 끄덕임
    sizes['animal_deer_sheet'] = build_quadruped_sheet(
        'animal_deer', cell_h=220, leg_start_y=0.60,
        leg_zones=[
            (0.00, 0.12, math.pi),        # 뒷다리 A
            (0.14, 0.28, 0.0),            # 뒷다리 B
            (0.38, 0.53, 0.0),            # 앞다리 A
            (0.54, 0.69, math.pi),        # 앞다리 B
        ],
        head_zone=(0.64, 0.42, 7.0),
        stride_amp=28.0, lift_amp=13.0, bob_amp=8.0, tilt_deg=2.6,
    )
    # 멧돼지 (boar): 짧고 힘찬 4다리 트롯
    sizes['animal_boar_sheet'] = build_quadruped_sheet(
        'animal_boar', cell_h=170, leg_start_y=0.62,
        leg_zones=[
            (0.05, 0.20, math.pi),
            (0.22, 0.36, 0.0),
            (0.37, 0.52, 0.0),
            (0.56, 0.74, math.pi),
        ],
        head_zone=(0.68, 0.65, 5.0),
        stride_amp=24.0, lift_amp=11.0, bob_amp=9.0, tilt_deg=3.0,
    )
    # 북극여우 (fox): 경쾌한 4다리 트롯 + 복슬복슬 꼬리 살랑임
    sizes['pet_fox_sheet'] = build_quadruped_sheet(
        'pet_fox', cell_h=150, leg_start_y=0.63,
        leg_zones=[
            (0.26, 0.40, math.pi),
            (0.41, 0.55, 0.0),
            (0.57, 0.71, 0.0),
            (0.71, 0.87, math.pi),
        ],
        tail_zone=(0.30, 0.68, 16.0),
        head_zone=(0.68, 0.46, 5.5),
        stride_amp=26.0, lift_amp=12.0, bob_amp=9.0, tilt_deg=2.8,
    )
    # 곰 (bear): 묵직하고 귀여운 뒤뚱걸음
    sizes['pet_bear_sheet'] = build_quadruped_sheet(
        'pet_bear', cell_h=170, leg_start_y=0.62,
        leg_zones=[
            (0.03, 0.25, math.pi),
            (0.27, 0.60, 0.0),
            (0.62, 0.86, math.pi),
        ],
        head_zone=(0.55, 0.45, 6.0),
        stride_amp=22.0, lift_amp=10.0, bob_amp=10.0, tilt_deg=3.8,
    )
    # 해산물 3종
    sizes['shell_crab_sheet'] = build_crab_sheet(cell_h=112)
    sizes['shell_clam_sheet'] = build_clam_sheet(cell_h=112)
    sizes['sea_fish_sheet'] = build_fish_sheet(cell_h=88)

    print('\n=== SHEET CELL SIZES ===')
    for k, (cw, ch) in sizes.items():
        print(f"  {k}: cellW={cw}, cellH={ch}, frames={FRAMES}")
