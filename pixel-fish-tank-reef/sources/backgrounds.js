'use strict';
/*!
 * pixel-fish-tank-reef/sources/backgrounds.js
 * ===========================================
 * 浅海珊瑚礁五层景深静态背景（192 × 108，满不透明度透明 PNG；场景运行时按 BG_ALPHAS 叠透）：
 *   - layer-0-125m : 125m 极远景珊瑚礁群山脊与朦胧多元珊瑚剪影
 *   - layer-1-64m  : 64m 远中景礁石、海扇、管海绵、柱状珊瑚、脑珊瑚、麋角与盘珊瑚
 *   - layer-2-27m  : 27m 主景沙洲、主礁岩、8 种有机珊瑚群、砗磲贝与海星
 *   - layer-3-8m   : 8m 近中景丰茂层叠珊瑚盘、皮革菇珊瑚、脑珊瑚、蕾丝海扇与麋角珊瑚
 *   - layer-4-1m   : 1m 贴近前景左右底角鲜明礁岩、鹿角珊瑚、脑珊瑚与金管海绵
 *
 * 改完运行：node tools/assets/build.js reef/bg  （或 reef/layer-2-27m 只重生成单层）
 */

const W = 192, H = 108, CX = 96;
const TAU = Math.PI * 2;
const SAND = { light: '#c9a86a', mid: '#9c7d48', dark: '#6f5731', deep: '#4a3a20' };
const REEF = { hi: '#b8a9b8', mid: '#786c7d', lo: '#423a48', moss: '#4d665e' };

function surf(x) { return 96 + 0.0016 * (x - CX) * (x - CX); }

function drawStarfish(g, ox, oy) {
  const rows = ['..r..', 'rrmrr', '.rrr.', 'r...r'];
  const pal = { r: '#ff5268', m: '#ff9eb2' };
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[y].length; x++) {
      const c = pal[rows[y][x]];
      if (!c) continue;
      g.fillStyle = c;
      g.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

function rock(g, rng, cx, h, w) {
  const base = Math.round(surf(cx)) + 2;
  const lean = rng.range(-0.22, 0.22);
  const skew = rng.range(0.75, 1.3);
  const bumpPos = rng.range(-0.45, 0.45);
  const bumpH = rng.range(0.12, 0.32);
  const ph1 = rng() * TAU, ph2 = rng() * TAU;
  const halfW = Math.max(4, Math.round(w * 0.5));
  for (let dx = -halfW - 2; dx <= halfW + 2; dx++) {
    const u = dx / halfW;
    const us = u < 0 ? u * skew : u / skew;
    if (Math.abs(us) > 1.05) continue;
    const arch = Math.sqrt(Math.max(0, 1 - us * us));
    const lobe = Math.exp(-Math.pow((u - bumpPos) * 2.6, 2)) * bumpH;
    const crag = Math.sin(dx * 0.65 + ph1) * 0.09 + Math.cos(dx * 1.15 + ph2) * 0.05;
    const colH = Math.round(h * Math.max(0, arch * (0.85 + crag) + lobe));
    if (colH <= 0) continue;
    const x = Math.round(cx + dx + lean * (h - colH));
    for (let j = 0; j < colH; j++) {
      const y = base - colH + j;
      let c;
      if (j === 0 || (j === 1 && dx < 0 && rng() < 0.6)) c = REEF.hi;
      else if (j >= colH - 2 || dx > halfW * 0.55) c = REEF.lo;
      else if (((dx * 7 + y * 13) & 15) === 0) c = REEF.lo;
      else if (j < 3 && rng() < 0.14) c = REEF.moss;
      else c = rng() < 0.15 ? REEF.hi : REEF.mid;
      g.fillStyle = c;
      g.fillRect(x, y, 1, 1);
    }
  }
}

function drawOrganicLimb(g, x0, y0, x1, y1, bend, r0, r1, pal) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(6, Math.ceil(dist * 1.6));
  const mx = (x0 + x1) * 0.5 + bend;
  const my = (y0 + y1) * 0.5 - Math.abs(bend) * 0.28;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps, it = 1 - t;
    const x = it * it * x0 + 2 * it * t * mx + t * t * x1;
    const y = it * it * y0 + 2 * it * t * my + t * t * y1;
    const r = Math.max(1, Math.round(r0 + (r1 - r0) * t));
    const ix = Math.round(x - (r - 1) * 0.5);
    const iy = Math.round(y - (r - 1) * 0.5);
    g.fillStyle = t > 0.80 ? pal[2] : (t > 0.34 ? pal[1] : pal[0]);
    g.fillRect(ix, iy, r, r);
    if (r >= 2 && t <= 0.80) {
      g.fillStyle = pal[0];
      g.fillRect(ix + r - 1, iy + r - 1, 1, 1);
    }
  }
}

function branchCoral(g, rng, cx, by, pal, opts) {
  opts = opts || {};
  const h = opts.h || rng.range(14, 22);
  const spread = opts.spread || rng.range(8, 13);
  const nMain = opts.arms || rng.int(3, 5);
  const lean = opts.lean != null ? opts.lean : rng.range(-3.5, 3.5);
  g.fillStyle = pal[0];
  g.fillRect(cx - 2, by - 1, 5, 2);
  for (let a = 0; a < nMain; a++) {
    const frac = nMain === 1 ? 0 : (a / (nMain - 1) * 2 - 1);
    const tx = cx + frac * spread * rng.range(0.75, 1.15) + lean;
    const ty = by - h * (1 - 0.24 * Math.abs(frac)) * rng.range(0.78, 1.08);
    const bend = frac * rng.range(1.2, 3.8) + rng.range(-1.5, 1.5);
    drawOrganicLimb(g, cx + Math.round(frac * 1.5), by, tx, ty, bend, 2, 1, pal);
    const subCount = rng.int(1, 2);
    for (let s = 0; s < subCount; s++) {
      const st = rng.range(0.36, 0.72);
      const sx = cx + (tx - cx) * st + bend * 2 * st * (1 - st);
      const sy = by + (ty - by) * st;
      const side = (s === 0 ? (frac >= 0 ? 1 : -1) : -1) * (rng() < 0.7 ? 1 : -1);
      const ex = sx + side * rng.range(2.5, 6.0);
      const ey = sy - rng.range(3.5, 7.5);
      drawOrganicLimb(g, sx, sy, ex, ey, side * rng.range(0.5, 1.8), 1, 1, pal);
    }
  }
}

function elkhornCoral(g, rng, cx, by, pal, scale) {
  const sc = scale || 1;
  const lean = rng.range(-3, 3) * sc;
  drawOrganicLimb(g, cx, by, cx + lean * 0.4, by - 7 * sc, lean * 0.3, 3, 2, pal);
  const paddles = [
    { dx: -11 * sc, dy: -13 * sc, b: -3 * sc },
    { dx: -4 * sc,  dy: -17 * sc, b: -1.5 * sc },
    { dx: 5 * sc,   dy: -16 * sc, b: 2 * sc },
    { dx: 12 * sc,  dy: -11 * sc, b: 3 * sc }
  ];
  for (const p of paddles) {
    const tx = cx + p.dx * rng.range(0.82, 1.16) + lean;
    const ty = by + p.dy * rng.range(0.84, 1.12);
    drawOrganicLimb(g, cx + lean * 0.35, by - 5 * sc, tx, ty, p.b, 2, 2, pal);
    g.fillStyle = pal[2];
    g.fillRect(Math.round(tx) - 1, Math.round(ty) - 1, 3, 1);
    g.fillRect(Math.round(tx + (p.dx < 0 ? -2 : 2)), Math.round(ty), 1, 1);
  }
}

function pillarCoral(g, rng, cx, by, pal, count) {
  const n = count || rng.int(4, 6);
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) * 0.5);
    const px = Math.round(cx + u * rng.range(2.6, 3.4));
    const ph = Math.round((13 - Math.abs(u) * 2.1) * rng.range(0.75, 1.18));
    const pw = rng() < 0.45 ? 3 : 2;
    const tilt = u * rng.range(0.06, 0.16);
    for (let j = 0; j < ph; j++) {
      const x = Math.round(px + tilt * j);
      const y = by - j;
      const w = (j === ph - 1 && pw === 3) ? 2 : pw;
      for (let k = 0; k < w; k++) {
        let c = j >= ph - 2 ? pal[2] : (k === w - 1 ? pal[0] : pal[1]);
        if (j < ph - 2 && k === 0 && (j & 2)) c = pal[2];
        g.fillStyle = c;
        g.fillRect(x + k, y, 1, 1);
      }
    }
  }
}

function plateCoral(g, rng, cx, by, halfW, stemH, pal, tiers) {
  const nTiers = tiers || rng.int(2, 3);
  const lean = rng.range(-2.2, 2.2);
  drawOrganicLimb(g, cx, by, cx + lean, by - stemH, lean * 0.5, 3, 2, pal);
  for (let tr = 0; tr < nTiers; tr++) {
    const f = tr / Math.max(1, nTiers - 1);
    const ox = Math.round(cx + lean * (0.4 + 0.6 * f) + (tr % 2 === 0 ? -1 : 1) * rng.range(1, 3.5));
    const oy = Math.round(by - stemH * (0.52 + 0.55 * f) - tr * 2);
    const lw = Math.max(4, Math.round(halfW * (1.05 - tr * 0.22) * rng.range(0.85, 1.12)));
    const rw = Math.max(4, Math.round(halfW * (1.05 - tr * 0.22) * rng.range(0.85, 1.12)));
    const ph = rng() * TAU;
    for (let dx = -lw; dx <= rw; dx++) {
      const edge = dx < 0 ? Math.abs(dx) / lw : dx / rw;
      const waveY = Math.round(Math.sin(dx * 0.48 + ph) * 0.75 + edge * edge * 1.4);
      const thick = edge > 0.78 ? 1 : (edge > 0.42 ? 2 : 3);
      for (let dy = 0; dy < thick; dy++) {
        g.fillStyle = dy === 0 ? pal[2] : (dy === 1 ? pal[1] : pal[0]);
        g.fillRect(ox + dx, oy + waveY + dy, 1, 1);
      }
    }
  }
}

function brainCoral(g, rng, cx, by, rx, ry, pal) {
  const ph = rng() * TAU;
  const freqX = rng.range(0.55, 0.85);
  const freqY = rng.range(0.65, 1.05);
  const skew = rng.range(0.82, 1.2);
  for (let dy = -ry; dy <= 0; dy++) {
    for (let dx = -rx - 1; dx <= rx + 1; dx++) {
      const nx = (dx < 0 ? dx * skew : dx / skew) / rx;
      const ny = dy / ry;
      const d2 = nx * nx + ny * ny;
      if (d2 > 1) continue;
      const warp = Math.sin(dx * freqX + Math.cos(dy * freqY + ph) * 2.1 + ph) + Math.cos(dy * 0.9 - dx * 0.35 + ph);
      const groove = Math.abs(warp) < 0.42;
      const lit = ny < -0.58 && nx < 0.45;
      g.fillStyle = groove ? pal[0] : (lit ? pal[2] : pal[1]);
      g.fillRect(Math.round(cx + dx), Math.round(by + dy), 1, 1);
    }
  }
}

function tubeSponge(g, rng, cx, by, pal, cluster) {
  const n = cluster || rng.int(2, 4);
  for (let t = 0; t < n; t++) {
    const u = t - (n - 1) * 0.5;
    const ox = cx + Math.round(u * rng.range(2.8, 3.8));
    const h = Math.round(rng.range(7, 14) - Math.abs(u) * 1.4);
    const w = h > 10 ? 4 : 3;
    const lean = u * rng.range(0.14, 0.30);
    for (let j = 0; j < h; j++) {
      const x0 = Math.round(ox + lean * j);
      const y = by - j;
      for (let i = 0; i < w; i++) {
        let c;
        if (j === h - 1) c = (i > 0 && i < w - 1) ? '#261233' : pal[2];
        else if (i === w - 1) c = pal[0];
        else if (i === 0 && (j % 3 !== 2)) c = pal[2];
        else c = (j % 3 === 0) ? pal[0] : pal[1];
        g.fillStyle = c;
        g.fillRect(x0 + i, y, 1, 1);
      }
    }
  }
}

function fanCoral(g, rng, cx, by, pal, opts) {
  opts = opts || {};
  pal = pal || ['#7c3aed', '#a855f7', '#e3b8ff'];
  const h = opts.h || rng.range(13, 18);
  const spread = opts.spread || rng.range(8, 12);
  const lean = opts.lean != null ? opts.lean : rng.range(-4, 4);
  const ph = rng() * TAU;
  const ribs = rng.int(5, 7);
  for (let r = 0; r < ribs; r++) {
    const frac = (r / (ribs - 1)) * 2 - 1;
    const rx = cx + frac * spread * rng.range(0.78, 1.15) + lean;
    const ry = by - h * (1 - 0.32 * frac * frac) * rng.range(0.82, 1.08);
    const bend = frac * rng.range(1.5, 3.5) + lean * 0.35;
    drawOrganicLimb(g, cx, by, rx, ry, bend, 1, 1, pal);
  }
  for (let j = 3; j < h; j++) {
    const f = j / h;
    const centerX = cx + lean * f * f;
    const envW = Math.sin(f * Math.PI * 0.85) * spread * (0.9 + 0.16 * Math.sin(j * 0.8 + ph));
    const lEdge = Math.round(-envW * rng.range(0.85, 1.08));
    const rEdge = Math.round(envW * rng.range(0.85, 1.08));
    for (let dx = lEdge; dx <= rEdge; dx++) {
      const hole = ((dx * 5 + j * 7 + Math.round(ph * 10)) & 3) === 0;
      if (hole && Math.abs(dx) < envW - 1.5) continue;
      if (((dx + j) & 1) === 0 || Math.abs(dx) >= envW - 1) {
        g.fillStyle = f > 0.78 ? pal[2] : (((dx * 3 + j) & 3) === 0 ? pal[1] : pal[0]);
        g.fillRect(Math.round(centerX + dx), Math.round(by - j), 1, 1);
      }
    }
  }
}

function mushroomCoral(g, rng, cx, by, pal) {
  const w = rng.int(5, 8);
  const stem = rng.int(2, 4);
  g.fillStyle = pal[0];
  g.fillRect(cx - 1, by - stem, 3, stem + 1);
  const ph = rng() * TAU;
  for (let dx = -w; dx <= w; dx++) {
    const e = Math.abs(dx) / w;
    const wy = Math.round(Math.sin(dx * 0.9 + ph) * 0.85 - (1 - e * e) * 1.6);
    g.fillStyle = pal[2];
    g.fillRect(cx + dx, by - stem + wy, 1, 1);
    g.fillStyle = pal[1];
    g.fillRect(cx + dx, by - stem + wy + 1, 1, 1);
    if (e < 0.65) {
      g.fillStyle = pal[0];
      g.fillRect(cx + dx, by - stem + wy + 2, 1, 1);
    }
  }
}

function giantClam(g, cx, by, mantleA, mantleB) {
  mantleA = mantleA || '#18d4ff';
  mantleB = mantleB || '#a8f8ff';
  g.fillStyle = '#5c4e66';
  g.fillRect(cx - 4, by - 1, 9, 2);
  g.fillStyle = '#8f7d9c';
  g.fillRect(cx - 3, by - 2, 7, 1);
  g.fillStyle = mantleA;
  g.fillRect(cx - 3, by - 3, 7, 1);
  g.fillStyle = mantleB;
  g.fillRect(cx - 2, by - 3, 1, 1);
  g.fillRect(cx, by - 3, 1, 1);
  g.fillRect(cx + 2, by - 3, 1, 1);
}

module.exports = {
  width: W,
  height: H,
  seed: 13,
  layers: {
    'layer-0-125m': function (g, rng) {
      for (let x = 6; x < W - 6; x++) {
        const ridgeY = Math.round(85 - Math.sin(x * 0.048 + 0.4) * 4.2 - Math.cos(x * 0.115) * 2.8 - Math.sin(x * 0.23) * 1.1);
        g.fillStyle = '#3b4a66';
        g.fillRect(x, ridgeY, 1, 2);
        g.fillStyle = '#232d42';
        g.fillRect(x, ridgeY + 2, 1, Math.max(1, 98 - ridgeY));
      }
      elkhornCoral(g, rng, 34, 86, ['#2b465c', '#456b87', '#719ab8'], 0.9);
      pillarCoral(g, rng, 66, 85, ['#3a2d54', '#58447a', '#8570ad'], 5);
      plateCoral(g, rng, 98, 86, 12, 6, ['#263e52', '#3d617d', '#6893b3'], 3);
      branchCoral(g, rng, 130, 84, ['#2b465c', '#456b87', '#719ab8'], { h: 17, spread: 10, arms: 4, lean: 2 });
      fanCoral(g, rng, 162, 86, ['#472d4d', '#6d4475', '#9e70a8'], { h: 15, spread: 10, lean: -2.5 });
    },

    'layer-1-64m': function (g, rng) {
      rock(g, rng, 50, 7, 17);
      rock(g, rng, 82, 8, 20);
      rock(g, rng, 114, 7, 15);
      rock(g, rng, 144, 9, 21);
      fanCoral(g, rng, 50, Math.round(surf(50)) - 6, ['#9c2254', '#d9487f', '#ff9ec2'], { h: 15, spread: 10, lean: -3 });
      tubeSponge(g, rng, 67, Math.round(surf(67)) - 4, ['#4d2075', '#8c4cd4', '#cfa8ff'], 3);
      pillarCoral(g, rng, 82, Math.round(surf(82)) - 7, ['#5b2e8a', '#965ce0', '#dbbfff'], 5);
      brainCoral(g, rng, 97, Math.round(surf(97)) - 4, 6, 4, ['#8c5b14', '#d49a2a', '#ffe08a']);
      elkhornCoral(g, rng, 114, Math.round(surf(114)) - 6, ['#8c3718', '#c75a26', '#eba065'], 0.85);
      plateCoral(g, rng, 144, Math.round(surf(144)) - 7, 11, 5, ['#18686e', '#2ca8ad', '#7ff0eb'], 3);
    },

    'layer-2-27m': function (g, rng) {
      for (let x = 0; x < W; x++) {
        const top = Math.round(surf(x));
        for (let y = top; y < H; y++) {
          const d = y - top, n = rng();
          let c;
          if (d === 0) c = n < 0.6 ? SAND.light : SAND.mid;
          else if (d < 3) c = n < 0.16 ? SAND.light : SAND.mid;
          else c = n < 0.08 ? SAND.mid : (n > 0.9 ? SAND.deep : SAND.dark);
          g.fillStyle = c;
          g.fillRect(x, y, 1, 1);
        }
      }
      rock(g, rng, 36, 11, 29);
      rock(g, rng, 55, 6, 15);
      rock(g, rng, 107, 5, 16);
      rock(g, rng, 148, 10, 27);
      rock(g, rng, 132, 5, 13);

      fanCoral(g, rng, 46, Math.round(surf(46)) - 7, ['#7c3aed', '#a855f7', '#e3b8ff'], { h: 15, spread: 9, lean: -2 });
      tubeSponge(g, rng, 40, Math.round(surf(40)) - 9, ['#995e0a', '#eba624', '#fff0a6'], 2);
      branchCoral(g, rng, 28, Math.round(surf(28)) - 9, ['#b51b5a', '#ff4f94', '#ffc7df'], { h: 20, spread: 11, arms: 4, lean: -1.5 });
      pillarCoral(g, rng, 71, Math.round(surf(71)) - 4, ['#117373', '#2cc4ba', '#a8fff2'], 5);
      brainCoral(g, rng, 61, Math.round(surf(61)) - 1, 7, 5, ['#9e5b08', '#f5b82e', '#fff0a6']);
      giantClam(g, 85, Math.round(surf(85)), '#18d4ff', '#a8f8ff');
      plateCoral(g, rng, 116, Math.round(surf(116)) - 3, 11, 5, ['#ba4e12', '#ff8c38', '#ffe3a8'], 2);
      mushroomCoral(g, rng, 126, Math.round(surf(126)) - 4, ['#9e1c4a', '#e8487c', '#ffb5ce']);
      tubeSponge(g, rng, 140, Math.round(surf(140)) - 3, ['#5b2185', '#b15cf0', '#ead0ff'], 4);
      elkhornCoral(g, rng, 156, Math.round(surf(156)) - 8, ['#c44d0e', '#ff8c2e', '#ffe0a3'], 0.95);
      brainCoral(g, rng, 162, Math.round(surf(162)) - 1, 5, 4, ['#1d7845', '#42cf7a', '#baffd4']);
      giantClam(g, 108, Math.round(surf(108)) - 4, '#a64dff', '#f0d6ff');
      drawStarfish(g, 126, Math.round(surf(126)) - 2);
      drawStarfish(g, 78, Math.round(surf(78)) - 1);
    },

    'layer-3-8m': function (g, rng) {
      plateCoral(g, rng, 34, Math.round(surf(34)) - 6, 10, 5, ['#a8265c', '#eb5790', '#ffc4db'], 2);
      mushroomCoral(g, rng, 51, Math.round(surf(51)) - 2, ['#a84f0e', '#f29838', '#ffe6a3']);
      brainCoral(g, rng, 76, Math.round(surf(76)) - 1, 6, 4, ['#1c7848', '#42c97a', '#b8ffd2']);
      fanCoral(g, rng, 130, Math.round(surf(130)) - 5, ['#a81d48', '#f24b78', '#ffb8cb'], { h: 16, spread: 11, lean: 2.5 });
      elkhornCoral(g, rng, 163, Math.round(surf(163)) - 6, ['#127a78', '#2fd4c6', '#b8fff5'], 0.95);
    },

    'layer-4-1m': function (g, rng) {
      rock(g, rng, 11, 10, 24);
      rock(g, rng, 181, 9, 23);
      branchCoral(g, rng, 11, Math.round(surf(11)) - 7, ['#b81d62', '#ff599e', '#ffd4e7'], { h: 21, spread: 11, arms: 4, lean: 2.5 });
      brainCoral(g, rng, 23, Math.round(surf(23)) - 2, 6, 4, ['#9e1c6b', '#eb52a8', '#ffc2e6']);
      tubeSponge(g, rng, 171, Math.round(surf(171)) - 3, ['#9e630c', '#f0aa24', '#fff0a6'], 3);
      branchCoral(g, rng, 182, Math.round(surf(182)) - 7, ['#c94f0c', '#ff9633', '#ffe6ad'], { h: 19, spread: 10, arms: 4, lean: -3 });
    }
  }
};
