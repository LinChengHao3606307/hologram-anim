#!/usr/bin/env python3
"""
白底图抠图 + 无白边像素化工具（供全息像素鱼制作使用）

流程：
  1. 用 ffmpeg 解码任意输入图（PNG/JPG/WebP）为原始 RGBA；
  2. 从图像四边做洪泛填充抠除纯白/近白背景，并丢弃右下角水印（仅保留主体连通块及邻近鳍/须）；
  3. 按真实宽高比（或指定宽×高）做 alpha 加权区域平均降采样——边缘只混前景像素，零白边；
  4. 按全息规范抬升极暗底限（避开 #000000 透明黑）并适度提饱和/亮度；
  5. K-means 聚类成指定数量调色板（默认 12 色），输出：
       - JS 精灵代码（palette + rows，直接可用 Holo.makeSprite）
       - 黑底彩色 + 白底剪影预览 PNG，方便肉眼核对与手工微调。

用法：
  D:/PROJECTS/PCICW/.venv/Scripts/python.exe tools/verify/pixelize.py \
      .claude/verify/refs/amazon/arapaima.png --width 60 --colors 12 \
      --out-preview .claude/verify/refs/amazon/arapaima.px.png
"""

import argparse
import json
import os
import subprocess
import sys
from collections import deque
import numpy as np

FFMPEG = os.environ.get('FFMPEG', 'C:/ffmpeg-8.1.1-essentials_build/bin/ffmpeg.exe')
FFPROBE = os.environ.get('FFPROBE', 'C:/ffmpeg-8.1.1-essentials_build/bin/ffprobe.exe')
if not os.path.exists(FFMPEG):
    FFMPEG = 'ffmpeg'
    FFPROBE = 'ffprobe'

CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'


def load_rgba(path):
    probe = subprocess.check_output(
        [FFPROBE, '-v', 'error', '-select_streams', 'v:0',
         '-show_entries', 'stream=width,height', '-of', 'csv=p=0', path],
        text=True
    ).strip()
    w, h = map(int, probe.split(','))
    raw = subprocess.check_output(
        [FFMPEG, '-v', 'error', '-i', path, '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']
    )
    arr = np.frombuffer(raw, dtype=np.uint8).reshape((h, w, 4)).copy()
    return arr


def save_png(rgb, path):
    h, w, _ = rgb.shape
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    p = subprocess.Popen(
        [FFMPEG, '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
         '-s', f'{w}x{h}', '-i', 'pipe:0', path],
        stdin=subprocess.PIPE
    )
    p.communicate(rgb.astype(np.uint8).tobytes())
    if p.returncode != 0:
        raise RuntimeError(f'ffmpeg failed writing {path}')


def remove_white_bg(rgba, bg_luma=236, bg_chroma=26, watermark_crop=True):
    """四边洪泛抠除白底，并用最大连通域剥离右下角水印（豆包AI生成）。"""
    h, w, _ = rgba.shape
    rgb = rgba[:, :, :3].astype(np.int16)
    alpha_in = rgba[:, :, 3]

    # 先把右下角常见的豆包小水印区域若偏边缘则清白（仅限底边 5% × 右边 12%）
    if watermark_crop:
        wm_y = int(h * 0.945)
        wm_x = int(w * 0.88)
        rgb[wm_y:, wm_x:] = 255

    cmin = rgb.min(axis=2)
    cmax = rgb.max(axis=2)
    is_white = (alpha_in < 16) | ((cmin >= bg_luma) & ((cmax - cmin) <= bg_chroma))

    # 降采样 2x 做 BFS 洪泛加速，再映射回原图（同时保护鱼体内高光白点不被误抠）
    ds = 2 if max(h, w) > 900 else 1
    ws = is_white[::ds, ::ds]
    sh, sw = ws.shape
    bg = np.zeros((sh, sw), dtype=bool)
    q = deque()
    for x in range(sw):
        if ws[0, x] and not bg[0, x]:
            bg[0, x] = True; q.append((0, x))
        if ws[sh - 1, x] and not bg[sh - 1, x]:
            bg[sh - 1, x] = True; q.append((sh - 1, x))
    for y in range(sh):
        if ws[y, 0] and not bg[y, 0]:
            bg[y, 0] = True; q.append((y, 0))
        if ws[y, sw - 1] and not bg[y, sw - 1]:
            bg[y, sw - 1] = True; q.append((y, sw - 1))
    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < sh and 0 <= nx < sw and ws[ny, nx] and not bg[ny, nx]:
                bg[ny, nx] = True
                q.append((ny, nx))

    if ds > 1:
        bg_full = np.repeat(np.repeat(bg, ds, axis=0), ds, axis=1)[:h, :w]
    else:
        bg_full = bg

    fg = ~bg_full
    # 剥离极小的孤立噪点/水印残留：在粗网格找最大连通块，仅保留面积 >= 主体 0.5% 的块
    fgs = fg[::ds, ::ds]
    labels = np.zeros((sh, sw), dtype=np.int32)
    cur = 0
    sizes = []
    for y in range(sh):
        for x in range(sw):
            if fgs[y, x] and labels[y, x] == 0:
                cur += 1
                cnt = 0
                dq = deque([(y, x)])
                labels[y, x] = cur
                while dq:
                    cy, cx = dq.popleft()
                    cnt += 1
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < sh and 0 <= nx < sw and fgs[ny, nx] and labels[ny, nx] == 0:
                            labels[ny, nx] = cur
                            dq.append((ny, nx))
                sizes.append(cnt)
    if sizes:
        max_sz = max(sizes)
        keep_ids = {i + 1 for i, sz in enumerate(sizes) if sz >= max_sz * 0.004}
        keep_s = np.isin(labels, list(keep_ids))
        keep_full = np.repeat(np.repeat(keep_s, ds, axis=0), ds, axis=1)[:h, :w] if ds > 1 else keep_s
        fg = fg & keep_full

    # 额外去掉紧挨白底的 1px 半透明浅灰边（羽化残边）
    near_white = (cmin >= 218) & ((cmax - cmin) <= 22)
    fg = fg & ~(near_white & (
        np.roll(bg_full, 1, 0) | np.roll(bg_full, -1, 0) |
        np.roll(bg_full, 1, 1) | np.roll(bg_full, -1, 1)
    ))
    return fg


def downsample_fg(rgb, fg, target_w, target_h=None, alpha_thresh=0.35):
    """裁出前景最小外接框，做无白边 alpha 加权区域平均降采样。"""
    ys, xs = np.where(fg)
    if len(xs) == 0:
        raise RuntimeError('未检测到前景主体')
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    crop_rgb = rgb[y0:y1, x0:x1].astype(np.float32)
    crop_fg = fg[y0:y1, x0:x1]
    ch, cw = crop_fg.shape

    if target_h is None:
        target_h = max(3, int(round(target_w * ch / cw)))

    out_rgb = np.zeros((target_h, target_w, 3), dtype=np.float32)
    out_mask = np.zeros((target_h, target_w), dtype=bool)
    out_cov = np.zeros((target_h, target_w), dtype=np.float32)

    for py in range(target_h):
        sy0 = int(round(py * ch / target_h))
        sy1 = max(sy0 + 1, int(round((py + 1) * ch / target_h)))
        for px in range(target_w):
            sx0 = int(round(px * cw / target_w))
            sx1 = max(sx0 + 1, int(round((px + 1) * cw / target_w)))
            cell_fg = crop_fg[sy0:sy1, sx0:sx1]
            cov = float(cell_fg.mean())
            out_cov[py, px] = cov
            if cov >= alpha_thresh:
                out_mask[py, px] = True
                cell_rgb = crop_rgb[sy0:sy1, sx0:sx1][cell_fg]
                out_rgb[py, px] = cell_rgb.mean(axis=0)

    return out_rgb, out_mask, (cw, ch), (target_w, target_h)


def adjust_for_hologram(rgb, mask, sat_boost=1.22, bright_boost=1.08, min_luma=34.0):
    """全息黑底增强：避免近黑像素被黑底吞掉，并适度提亮提饱和。"""
    out = rgb.copy()
    pts = out[mask]
    if len(pts) == 0:
        return out
    luma = 0.299 * pts[:, 0] + 0.587 * pts[:, 1] + 0.114 * pts[:, 2]
    # 饱和度增强
    pts = luma[:, None] + (pts - luma[:, None]) * sat_boost
    # 亮度微调 + 暗部抬底（保留色相，避免黑背/黑鳍在全息上变透明）
    pts = pts * bright_boost
    luma2 = 0.299 * pts[:, 0] + 0.587 * pts[:, 1] + 0.114 * pts[:, 2]
    too_dark = luma2 < min_luma
    if np.any(too_dark):
        lift = (min_luma - luma2[too_dark])[:, None]
        pts[too_dark] = pts[too_dark] + lift * np.array([0.85, 0.90, 1.0])
    out[mask] = np.clip(pts, 0, 255)
    return out


def quantize_palette(rgb, mask, n_colors=12, seed=7):
    """对前景像素做 K-means 聚类（k-means++ 初始化），返回 palette dict 与字符画行。"""
    pts = rgb[mask].astype(np.float32)
    h, w = mask.shape
    k = min(n_colors, len(pts))
    rng = np.random.default_rng(seed)

    # k-means++ 初始化，确保少数亮斑（眼珠、红鳞缘、尾斑）也能分到独立颜色
    centers = [pts[rng.integers(len(pts))]]
    for _ in range(1, k):
        d2 = np.min([np.sum((pts - c) ** 2, axis=1) for c in centers], axis=0)
        total = float(d2.sum())
        if total <= 1e-6:
            centers.append(pts[rng.integers(len(pts))])
        else:
            probs = d2 / total
            centers.append(pts[rng.choice(len(pts), p=probs)])
    centers = np.array(centers, dtype=np.float32)

    for _ in range(30):
        dists = np.sum((pts[:, None, :] - centers[None, :, :]) ** 2, axis=2)
        assign = np.argmin(dists, axis=1)
        new_centers = centers.copy()
        for ci in range(k):
            sel = pts[assign == ci]
            if len(sel) > 0:
                new_centers[ci] = sel.mean(axis=0)
        if np.allclose(new_centers, centers, atol=0.5):
            break
        centers = new_centers

    # 按亮度排序调色板，方便人工阅读与微调
    lum = 0.299 * centers[:, 0] + 0.587 * centers[:, 1] + 0.114 * centers[:, 2]
    order = np.argsort(lum)
    centers = centers[order]
    dists = np.sum((pts[:, None, :] - centers[None, :, :]) ** 2, axis=2)
    assign = np.argmin(dists, axis=1)

    palette = {}
    used_idx = sorted(set(int(i) for i in assign))
    idx_to_char = {}
    for n, ci in enumerate(used_idx):
        ch = CHARS[n]
        r, g, b = [int(round(np.clip(v, 0, 255))) for v in centers[ci]]
        if r == 0 and g == 0 and b == 0:
            r, g, b = 20, 20, 24
        palette[ch] = f'#{r:02x}{g:02x}{b:02x}'
        idx_to_char[ci] = ch

    grid = np.full((h, w), '.', dtype='<U1')
    ys, xs = np.where(mask)
    q_rgb = np.zeros((h, w, 3), dtype=np.uint8)
    for idx_pt, (y, x) in enumerate(zip(ys, xs)):
        ci = int(assign[idx_pt])
        ch = idx_to_char[ci]
        grid[y, x] = ch
        hx = palette[ch]
        q_rgb[y, x] = [int(hx[1:3], 16), int(hx[3:5], 16), int(hx[5:7], 16)]

    rows = [''.join(grid[y]) for y in range(h)]
    return palette, rows, q_rgb


def build_preview(q_rgb, mask, scale=None):
    """拼一张左黑底彩色、右白底剪影的放大预览图。"""
    h, w = mask.shape
    if scale is None:
        scale = max(4, min(28, int(round(360 / max(w, h)))))
    pad = max(16, int(round(max(w, h) * scale * 0.12)))
    bw, bh = w * scale + pad * 2, h * scale + pad * 2
    out = np.zeros((bh, bw * 2 + 8, 3), dtype=np.uint8)
    out[:, bw:bw + 8] = 48  # 分隔线

    # 左：黑底彩色
    col_up = np.repeat(np.repeat(q_rgb, scale, axis=0), scale, axis=1)
    out[pad:pad + h * scale, pad:pad + w * scale] = col_up

    # 右：白底黑剪影
    out[:, bw + 8:] = 255
    sil = np.where(mask[:, :, None], np.array([17, 17, 17], dtype=np.uint8), np.array([255, 255, 255], dtype=np.uint8))
    sil_up = np.repeat(np.repeat(sil, scale, axis=0), scale, axis=1)
    out[pad:pad + h * scale, bw + 8 + pad:bw + 8 + pad + w * scale] = sil_up
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('input', help='白底图路径')
    ap.add_argument('--width', type=int, required=True, help='目标像素宽度')
    ap.add_argument('--height', type=int, default=None, help='目标像素高度（默认按原图真实宽高比自动计算）')
    ap.add_argument('--colors', type=int, default=12, help='量化色数')
    ap.add_argument('--flip', action='store_true', help='水平翻转（确保朝右）')
    ap.add_argument('--bg-luma', type=int, default=236)
    ap.add_argument('--bg-chroma', type=int, default=26)
    ap.add_argument('--alpha-thresh', type=float, default=0.35)
    ap.add_argument('--sat', type=float, default=1.22)
    ap.add_argument('--bright', type=float, default=1.08)
    ap.add_argument('--min-luma', type=float, default=34.0)
    ap.add_argument('--out-preview', default=None, help='输出预览 PNG 路径')
    ap.add_argument('--out-json', default=None, help='输出 palette+rows JSON 路径')
    args = ap.parse_args()

    rgba = load_rgba(args.input)
    if args.flip:
        rgba = rgba[:, ::-1, :]
    fg = remove_white_bg(rgba, bg_luma=args.bg_luma, bg_chroma=args.bg_chroma)
    ds_rgb, ds_mask, crop_sz, out_sz = downsample_fg(
        rgba[:, :, :3], fg, args.width, args.height, alpha_thresh=args.alpha_thresh
    )
    adj_rgb = adjust_for_hologram(ds_rgb, ds_mask, sat_boost=args.sat, bright_boost=args.bright, min_luma=args.min_luma)
    palette, rows, q_rgb = quantize_palette(adj_rgb, ds_mask, n_colors=args.colors)

    if args.out_preview:
        prev = build_preview(q_rgb, ds_mask)
        save_png(prev, args.out_preview)

    res = {
        'input': args.input,
        'crop_size': list(crop_sz),
        'pixel_size': list(out_sz),
        'colors': len(palette),
        'palette': palette,
        'rows': rows,
    }
    if args.out_json:
        os.makedirs(os.path.dirname(os.path.abspath(args.out_json)), exist_ok=True)
        with open(args.out_json, 'w', encoding='utf-8') as f:
            json.dump(res, f, indent=2)
    print(f'crop={crop_sz[0]}x{crop_sz[1]} -> pixel={out_sz[0]}x{out_sz[1]} ({len(palette)} colors)')
    for k, v in palette.items():
        print(f'  {k}: {v}')
    for r in rows:
        print('  ' + r)


if __name__ == '__main__':
    main()
