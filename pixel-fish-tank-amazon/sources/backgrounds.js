'use strict';
/*!
 * pixel-fish-tank-amazon/sources/backgrounds.js
 * =============================================
 * 亚马逊洪泛林五层景深静态背景（192 × 108，满不透明度透明 PNG；场景运行时按 BG_ALPHAS 叠透）：
 *   - layer-0-125m : 125m 极远景水下枯林剪影与淡沙脊
 *   - layer-1-64m  : 64m 远中景水下斜枝与暗色河石
 *   - layer-2-27m  : 27m 主景河沙泥床、断裂浸水巨树、板根、倒木、鹅卵石与落叶层
 *   - layer-3-8m   : 8m 近中景探入画面的沉枝与河床卵石
 *   - layer-4-1m   : 1m 贴近前景左右底角亮色枯枝梢
 *
 * 改完运行：node tools/assets/build.js amazon/bg  （或 amazon/layer-2-27m 只重生成单层）
 */

const W = 192, H = 108, CX = 96;
const SILT = { light: '#be894e', mid: '#8f5f31', dark: '#5c3a1d', deep: '#361f0e' };
const WOOD = { hi: '#b57b45', mid: '#7d4d27', lo: '#472812' };
const PEBBLE = { hi: '#a39382', mid: '#6e6155', lo: '#3d342d' };
const LEAF_PAL = ['#d68b38', '#b85d24', '#8f3d17', '#e6b255', '#a6632b'];

function surf(x) { return 97 + 0.0014 * (x - CX) * (x - CX); }

function branch(g, x0, y0, x1, y1, r0, r1) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t;
    const r = r0 + (r1 - r0) * t, ir = Math.ceil(r);
    for (let dy = -ir; dy <= ir; dy++) {
      for (let dx = -ir; dx <= ir; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        g.fillStyle = dy <= -r * 0.42 ? WOOD.hi : (dy >= r * 0.45 ? WOOD.lo : WOOD.mid);
        g.fillRect(Math.round(cx + dx), Math.round(cy + dy), 1, 1);
      }
    }
  }
}

function brokenTop(g, rng, cx, topY, halfW) {
  for (let i = -halfW; i <= halfW; i++) {
    if (rng() < 0.28) continue;
    const h = rng.int(1, 5) + (Math.abs(i) < halfW - 1 ? 2 : 0);
    const x = cx + i;
    for (let j = 1; j <= h; j++) {
      g.fillStyle = j >= h - 1 ? '#d8a05d' : (j === 1 ? WOOD.lo : WOOD.hi);
      g.fillRect(x, topY - j, 1, 1);
    }
    if (rng() < 0.5 && i !== halfW) {
      g.fillStyle = WOOD.lo;
      g.fillRect(x + 1, topY - 1, 1, 1);
    }
  }
  g.fillStyle = '#e4b878';
  for (let x2 = cx - halfW + 1; x2 <= cx + halfW - 1; x2++) {
    if (rng() < 0.55) g.fillRect(x2, topY, 1, 1);
  }
}

function pebble(g, cx, h, w) {
  const base = Math.round(surf(cx)) + 1;
  for (let j = 0; j < h; j++) {
    const half = Math.round(w / 2 * (0.55 + 0.45 * Math.sqrt((j + 1) / h)));
    for (let i = -half; i < half; i++) {
      g.fillStyle = j === 0 ? PEBBLE.hi : (j >= h - 1 || i >= half - 1 ? PEBBLE.lo : PEBBLE.mid);
      g.fillRect(cx + i, base - h + j, 1, 1);
    }
  }
}

function drawLeafCluster(g, rng, cx, count) {
  for (let k = 0; k < count; k++) {
    const lx = Math.round(cx + rng.range(-10, 10));
    const ly = Math.round(surf(lx)) - rng.int(0, 2);
    const w = rng.int(3, 6);
    g.fillStyle = rng.pick(LEAF_PAL);
    g.fillRect(lx, ly, w, 1);
    if (w >= 4) {
      g.fillStyle = '#e8ba62';
      g.fillRect(lx + 1, ly - 1, w - 2, 1);
    }
  }
}

module.exports = {
  width: W,
  height: H,
  seed: 29,
  layers: {
    'layer-0-125m': function (g) {
      for (let x = 16; x < W - 16; x++) {
        const y0 = Math.round(88 + Math.sin(x * 0.045) * 1.6);
        g.fillStyle = '#4a3019';
        g.fillRect(x, y0, 1, 2);
        g.fillStyle = '#2d1a0b';
        g.fillRect(x, y0 + 2, 1, 3);
      }
      branch(g, 56, 90, 54, 24, 1.5, 0.8);
      branch(g, 55, 52, 66, 42, 0.9, 0.4);
      branch(g, 102, 89, 105, 32, 1.4, 0.7);
      branch(g, 103, 62, 92, 50, 0.8, 0.4);
      branch(g, 142, 90, 145, 22, 1.6, 0.8);
      branch(g, 144, 48, 134, 38, 0.9, 0.4);
    },

    'layer-1-64m': function (g) {
      branch(g, 22, 94, 48, 72, 2.2, 0.9);
      branch(g, 170, 93, 144, 68, 2.1, 0.9);
      branch(g, 82, 94, 86, 62, 1.6, 0.7);
      branch(g, 84, 76, 96, 67, 1.0, 0.4);
      const stones = [[64, 92, 4], [116, 92, 5], [134, 93, 3]];
      for (const st of stones) {
        g.fillStyle = '#5c4e43';
        g.fillRect(st[0] - st[2], st[1], st[2] * 2, 2);
        g.fillStyle = '#3d332b';
        g.fillRect(st[0] - st[2] + 1, st[1] + 2, st[2] * 2 - 2, 1);
      }
    },

    'layer-2-27m': function (g, rng) {
      for (let x = 0; x < W; x++) {
        const top = Math.round(surf(x));
        for (let y = top; y < H; y++) {
          const d = y - top, n = rng();
          let c;
          if (d === 0) c = n < 0.55 ? SILT.light : SILT.mid;
          else if (d < 3) c = n < 0.16 ? SILT.light : SILT.mid;
          else c = n < 0.09 ? SILT.mid : (n > 0.88 ? SILT.deep : SILT.dark);
          g.fillStyle = c;
          g.fillRect(x, y, 1, 1);
        }
      }

      // 左侧：断口向上的雨林巨树枯干 + 盘错板根
      branch(g, 8, 12, 20, 104, 4.7, 5.5);
      branch(g, 20, 62, 54, 102, 3.0, 1.4);
      branch(g, 22, 78, 76, 98, 2.4, 1.0);
      branch(g, 16, 40, 46, 56, 2.2, 0.9);
      branch(g, 34, 51, 56, 43, 1.5, 0.8);
      branch(g, 15, 74, 3, 100, 2.4, 1.2);
      brokenTop(g, rng, 8, 12, 4);

      g.fillStyle = WOOD.lo;
      for (let y = 14; y < 98; y += 3) {
        const bx = Math.round(8 + (20 - 8) * ((y - 12) / 92));
        g.fillRect(bx - 1, y, 1, 2);
        if (y % 6 === 0) g.fillRect(bx + 2, y + 1, 1, 2);
      }

      // 中部：第二根断裂枯木
      branch(g, 103, 44, 108, 99, 1.6, 2.6);
      branch(g, 105, 66, 113, 56, 0.9, 0.4);
      branch(g, 106, 84, 114, 92, 1.0, 0.6);
      brokenTop(g, rng, 103, 44, 2);
      g.fillStyle = WOOD.lo;
      for (let y = 48; y < 94; y += 4) {
        g.fillRect(105 + ((y * 7) % 2), y, 1, 2);
      }

      // 右侧：沉入河底的倒木与枯枝
      branch(g, 188, 76, 134, 99, 3.6, 1.4);
      branch(g, 162, 87, 142, 68, 2.1, 0.9);
      branch(g, 152, 78, 166, 66, 1.3, 0.7);
      branch(g, 174, 82, 186, 56, 2.2, 1.0);

      // 中部零星沉枝与鹅卵石
      branch(g, 92, 99, 118, 92, 1.8, 0.9);
      pebble(g, 56, 4, 9);
      pebble(g, 84, 3, 8);
      pebble(g, 134, 4, 10);
      pebble(g, 166, 4, 9);

      // 河床落叶层
      drawLeafCluster(g, rng, 38, 7);
      drawLeafCluster(g, rng, 72, 9);
      drawLeafCluster(g, rng, 120, 9);
      drawLeafCluster(g, rng, 148, 8);
      drawLeafCluster(g, rng, 172, 5);
    },

    'layer-3-8m': function (g, rng) {
      branch(g, 46, 103, 62, 95, 1.6, 0.7);
      branch(g, 146, 103, 132, 94, 1.6, 0.7);
      pebble(g, 74, 3, 7);
      pebble(g, 118, 3, 7);
      drawLeafCluster(g, rng, 58, 4);
      drawLeafCluster(g, rng, 136, 4);
    },

    'layer-4-1m': function (g) {
      branch(g, 4, 106, 22, 86, 2.6, 1.1);
      branch(g, 14, 95, 28, 92, 1.3, 0.6);
      branch(g, 188, 106, 170, 84, 2.5, 1.0);
      branch(g, 178, 94, 164, 90, 1.2, 0.6);
    }
  }
};
