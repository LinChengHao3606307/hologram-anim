'use strict';
/*!
 * pixel-fish-tank-deep-sea/sources/backgrounds.js
 * ===============================================
 * 深海幽蓝五层景深静态背景（192 × 108，满不透明度透明 PNG；场景运行时按 BG_ALPHAS 叠透）：
 *   - layer-0-125m : 125m 极远景深渊玄武岩山脊、阶梯柱断崖与斜火山
 *   - layer-1-64m  : 64m 远中景黑烟囱塔、枕状熔岩丘与柱状断崖
 *   - layer-2-27m  : 27m 主景落地海床、多塔黑烟囱、枕状岩、裂隙大火山、古老沉船与荧光菌斑
 *   - layer-3-8m   : 8m 近中景沉船与宝箱两侧落地玄武岩礁与冷光矿物点
 *   - layer-4-1m   : 1m 贴近前景左侧阶梯玄武岩柱崖角 + 右侧裂隙岩礁与荧光晶簇
 *
 * 改完运行：node tools/assets/build.js deep-sea/bg  （或 deep-sea/layer-2-27m 只重生成单层）
 */

const W = 192, H = 108;
const TAU = Math.PI * 2;
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function surf(x) {
  return 98 + Math.sin(x * 0.045) * 1.4 + Math.cos(x * 0.11) * 0.9;
}

function fillBed(g, rng, yOffset, pal) {
  for (let x = 0; x < W; x++) {
    const top = Math.round(surf(x)) + yOffset;
    for (let y = top; y < H; y++) {
      const d = y - top, n = rng();
      let c;
      if (d === 0) c = n < 0.55 ? pal[0] : pal[1];
      else if (d < 3) c = n < 0.16 ? pal[0] : pal[1];
      else c = n < 0.08 ? pal[1] : (n > 0.85 ? pal[3] : pal[2]);
      g.fillStyle = c;
      g.fillRect(x, y, 1, 1);
    }
  }
}

function jaggedSeamount(g, rng, cx, h, w, opts) {
  opts = opts || {};
  const topY = Math.round(surf(cx)) - h;
  const bottomY = H;
  const span = Math.max(1, bottomY - topY);
  const skewL = opts.skewL || rng.range(0.65, 1.35);
  const skewR = opts.skewR || rng.range(0.65, 1.35);
  const lean = opts.lean || rng.range(-0.22, 0.22);
  const ph1 = rng() * TAU, ph2 = rng() * TAU;
  const crackOff = rng.range(-0.25, 0.25);

  for (let y = topY; y < bottomY; y++) {
    const f = (y - topY) / span;
    const shift = lean * (bottomY - y);
    const terraceL = Math.sin(y * 0.42 + ph1) * 1.4 + Math.cos(y * 0.95 + ph2) * 0.7;
    const terraceR = Math.cos(y * 0.38 + ph2) * 1.5 + Math.sin(y * 0.88 + ph1) * 0.8;
    const halfL = Math.max(1, Math.round(w * 0.5 * skewL * (0.14 + 0.92 * Math.pow(f, 0.84)) + terraceL * f));
    const halfR = Math.max(1, Math.round(w * 0.5 * skewR * (0.14 + 0.92 * Math.pow(f, 0.84)) + terraceR * f));
    const xStart = Math.round(cx + shift - halfL);
    const xEnd = Math.round(cx + shift + halfR);
    const crackX = Math.round(cx + shift + crackOff * halfR + Math.sin(y * 0.45 + ph1) * 1.6);

    for (let x = xStart; x <= xEnd; x++) {
      if (x < 0 || x >= W) continue;
      if (opts.caldera && y === topY && Math.abs(x - (cx + shift)) <= 1) continue;
      let c;
      if (opts.vent && y === topY + 1 && Math.abs(x - (cx + shift)) <= 1) {
        c = Math.abs(x - (cx + shift)) < 0.6 ? '#ff963c' : '#c94322';
      } else if (opts.vent && y === topY + 2 && Math.abs(x - (cx + shift)) <= 1) {
        c = '#7a2518';
      } else if (opts.fissure && y > topY + 3 && y < bottomY - 4 && x === crackX) {
        c = (y % 3 === 0) ? '#ff7c34' : '#9c2d1c';
      } else if (x === xStart || (y === topY && x <= cx + shift)) {
        c = '#546e8c';
      } else if (x === xStart + 1 && rng() < 0.55) {
        c = '#384c66';
      } else if (x >= xEnd - 1) {
        c = '#101824';
      } else {
        const stria = ((x * 5 + y * 3) & 15) === 0;
        c = stria ? '#2e4057' : (f > 0.72 ? '#131d2b' : (rng() < 0.08 ? '#2a3b52' : '#1b2638'));
      }
      g.fillStyle = c;
      g.fillRect(x, y, 1, 1);
    }
  }
}

function blackSmokerChimney(g, rng, cx, h, w, subTowers) {
  const baseY = Math.round(surf(cx)) + 2;
  jaggedSeamount(g, rng, cx, Math.round(h * 0.48), w, { skewL: 1.1, skewR: 0.95, lean: rng.range(-0.1, 0.1) });

  const towers = [{ dx: 0, th: h, tw: 5, vent: true }].concat(subTowers || []);
  for (const tw of towers) {
    const tx = cx + tw.dx;
    const topY = baseY - tw.th;
    const ph = rng() * TAU;
    for (let y = topY; y < H; y++) {
      const f = clamp((y - topY) / Math.max(1, baseY - topY), 0, 1);
      const flange = ((y - topY) % 4 === 2 && f > 0.12 && f < 0.85) ? 1 : 0;
      const half = Math.max(1, Math.round(tw.tw * 0.5 * (0.65 + 0.75 * f) + flange));
      const wobble = Math.round(Math.sin(y * 0.35 + ph) * 0.7);
      for (let dx = -half; dx <= half; dx++) {
        const x = tx + dx + wobble;
        if (x < 0 || x >= W) continue;
        let c;
        if (tw.vent && y === topY && Math.abs(dx) <= 1) c = dx === 0 ? '#ffa44a' : '#d14c26';
        else if (tw.vent && y === topY + 1 && dx === 0) c = '#822818';
        else if (dx === -half) c = flange ? '#637e9e' : '#4a627d';
        else if (dx === half) c = '#0f1621';
        else if (flange && y % 2 === 0) c = '#384c66';
        else c = rng() < 0.12 ? '#2e4159' : '#1b2638';
        g.fillStyle = c;
        g.fillRect(x, y, 1, 1);
      }
    }
  }
}

function basaltColumns(g, rng, cx, maxH, count, colW) {
  const baseY = Math.round(surf(cx)) + 2;
  const cw = colW || 4;
  const startX = cx - Math.round((count * cw) * 0.5);
  for (let i = 0; i < count; i++) {
    const u = (i / Math.max(1, count - 1)) * 2 - 1;
    const ch = Math.round(maxH * (1 - 0.42 * u * u) * rng.range(0.76, 1.12));
    const topY = baseY - ch;
    const x0 = startX + i * cw;
    const slant = rng.int(-1, 1);
    for (let dx = 0; dx < cw; dx++) {
      const x = x0 + dx;
      if (x < 0 || x >= W) continue;
      const yTop = topY + (dx > cw * 0.5 ? slant : 0);
      for (let y = yTop; y < H; y++) {
        let c;
        if (y === yTop) c = '#5c7899';
        else if (dx === 0) c = '#425975';
        else if (dx === cw - 1) c = '#101724';
        else if (y === yTop + 1) c = '#30435c';
        else c = ((y + i * 3) % 7 === 0) ? '#293a50' : '#1a2536';
        g.fillStyle = c;
        g.fillRect(x, y, 1, 1);
      }
    }
  }
}

function pillowLavaMound(g, rng, cx, rx, ry, hotSeams) {
  const by = Math.round(surf(cx)) + 2;
  const lobes = [
    { ox: -rx * 0.45, oy: 1, lr: rx * 0.52, lh: ry * 0.72 },
    { ox: rx * 0.42,  oy: 1, lr: rx * 0.50, lh: ry * 0.68 },
    { ox: 0,          oy: -1, lr: rx * 0.58, lh: ry * 0.96 }
  ];
  for (const lb of lobes) {
    for (let dy = -Math.ceil(lb.lh); dy <= H - by; dy++) {
      for (let dx = -Math.ceil(lb.lr); dx <= Math.ceil(lb.lr); dx++) {
        const y = Math.round(by + lb.oy + dy);
        if (y >= H) continue;
        if (dy < 0) {
          const d2 = (dx * dx) / (lb.lr * lb.lr) + (dy * dy) / (lb.lh * lb.lh);
          if (d2 > 1) continue;
          let c;
          if (d2 > 0.78 && dy < -lb.lh * 0.45 && dx < lb.lr * 0.3) c = '#516a87';
          else if (hotSeams && d2 > 0.82 && dy > -lb.lh * 0.28) c = '#8c2a1a';
          else if (dx > lb.lr * 0.45) c = '#121a26';
          else c = rng() < 0.10 ? '#2e4057' : '#1c283b';
          g.fillStyle = c;
          g.fillRect(Math.round(cx + lb.ox + dx), y, 1, 1);
        } else {
          g.fillStyle = dx > lb.lr * 0.4 ? '#101824' : '#172233';
          g.fillRect(Math.round(cx + lb.ox + dx), y, 1, 1);
        }
      }
    }
  }
}

function drawStaticShipwreck(g, bx, by) {
  const W1 = '#38251a', W2 = '#543927', W3 = '#785438', W4 = '#9c7350';
  const M1 = '#1f4f4a', M2 = '#39a690';
  for (let dx = 0; dx < 40; dx++) {
    const tilt = Math.round((dx - 16) * 0.08);
    const hullTop = by - 9 + tilt + (dx < 6 ? -(6 - dx) * 0.45 : (dx > 31 ? -3 : 0));
    const hullBot = by + 2 + tilt;
    const y0 = Math.round(hullTop), y1 = Math.round(hullBot);
    for (let y = y0; y <= y1; y++) {
      if (dx >= 15 && dx <= 24 && y < y0 + 4 && (dx % 3 !== 0)) continue;
      if (dx < 4 && y > y1 - (4 - dx)) continue;
      let col = (y === y0) ? W4 : ((y - y0) % 3 === 0 ? W1 : (y < y0 + 5 ? W3 : W2));
      if ((dx === 8 || dx === 29 || dx === 34) && y === y0 + 1) col = M2;
      else if ((dx === 7 || dx === 28) && y === y0 + 2) col = M1;
      g.fillStyle = col;
      g.fillRect(bx + dx, y, 1, 1);
    }
  }
  for (let s = 0; s < 7; s++) {
    g.fillStyle = s > 4 ? W4 : W3;
    g.fillRect(bx - s, by - 10 - Math.round(s * 0.55), 1, 1);
  }
  g.fillStyle = '#38c8d8'; g.fillRect(bx + 33, by - 7, 2, 2);
  g.fillStyle = '#a8f8ff'; g.fillRect(bx + 33, by - 7, 1, 1);
  g.fillStyle = '#d99a38'; g.fillRect(bx + 37, by - 7, 1, 2);
  for (let m = 0; m < 19; m++) {
    g.fillStyle = m % 4 === 0 ? W1 : (m > 14 ? W4 : W3);
    g.fillRect(bx + 19, by - 9 - m, 2, 1);
  }
  for (let yx = -8; yx <= 8; yx++) {
    g.fillStyle = yx % 3 === 0 ? W2 : W3;
    g.fillRect(bx + 19 + yx, by - 22 + Math.round(yx * 0.2), 1, 1);
  }
}

module.exports = {
  width: W,
  height: H,
  seed: 37,
  layers: {
    'layer-0-125m': function (g, rng) {
      fillBed(g, rng, -5, ['#394e69', '#253447', '#182332', '#111824']);
      jaggedSeamount(g, rng, 54, 24, 38, { skewL: 1.3, skewR: 0.75, lean: -0.15, caldera: true });
      basaltColumns(g, rng, 102, 19, 6, 4);
      jaggedSeamount(g, rng, 144, 27, 40, { skewL: 0.8, skewR: 1.25, lean: 0.14 });
      const farDots = [[51, 82], [58, 88], [99, 86], [142, 80], [149, 87]];
      for (let i = 0; i < farDots.length; i++) {
        g.fillStyle = i % 2 === 0 ? '#4e78c8' : '#7a52b8';
        g.fillRect(farDots[i][0], farDots[i][1], 1, 1);
      }
    },

    'layer-1-64m': function (g, rng) {
      fillBed(g, rng, -2, ['#3d526e', '#26354a', '#192434', '#121a26']);
      blackSmokerChimney(g, rng, 48, 17, 22, [{ dx: 6, th: 11, tw: 3, vent: false }]);
      pillowLavaMound(g, rng, 96, 13, 9, false);
      basaltColumns(g, rng, 162, 16, 5, 4);
      const midDots = [[47, 89], [52, 94], [95, 92], [160, 88], [165, 93]];
      for (let i = 0; i < midDots.length; i++) {
        g.fillStyle = i % 2 === 0 ? '#38c8ff' : '#a864ff';
        g.fillRect(midDots[i][0], midDots[i][1], 1, 1);
      }
    },

    'layer-2-27m': function (g, rng) {
      fillBed(g, rng, 0, ['#435875', '#27364c', '#182332', '#101824']);
      blackSmokerChimney(g, rng, 27, 25, 28, [
        { dx: -7, th: 15, tw: 3, vent: false },
        { dx: 8,  th: 17, tw: 4, vent: true }
      ]);
      pillowLavaMound(g, rng, 50, 10, 8, true);
      jaggedSeamount(g, rng, 148, 22, 30, { skewL: 1.2, skewR: 0.85, lean: -0.10, vent: true, fissure: true, caldera: true });
      basaltColumns(g, rng, 169, 13, 4, 3);
      drawStaticShipwreck(g, 64, Math.round(surf(84)) - 1);
      const spots = [
        [25, 86], [31, 91], [22, 94], [48, 94], [55, 96],
        [60, 98], [130, 97], [146, 86], [151, 90], [142, 93],
        [166, 91], [171, 95], [36, 98], [155, 96]
      ];
      for (let i = 0; i < spots.length; i++) {
        g.fillStyle = i % 3 === 0 ? '#2ef0ff' : (i % 3 === 1 ? '#7892ff' : '#d866ff');
        g.fillRect(spots[i][0], spots[i][1], 1, 1);
      }
    },

    'layer-3-8m': function (g, rng) {
      pillowLavaMound(g, rng, 38, 7, 5, false);
      basaltColumns(g, rng, 128, 8, 3, 3);
      const dots = [[36, 96], [41, 98], [127, 94], [131, 97]];
      for (let i = 0; i < dots.length; i++) {
        g.fillStyle = i % 2 === 0 ? '#36e8ff' : '#b275ff';
        g.fillRect(dots[i][0], dots[i][1], 1, 1);
      }
    },

    'layer-4-1m': function (g, rng) {
      basaltColumns(g, rng, 9, 18, 5, 4);
      jaggedSeamount(g, rng, 184, 20, 28, { skewL: 1.25, skewR: 0.7, lean: 0.18, fissure: true });
      const nearDots = [[7, 88], [11, 93], [14, 97], [179, 89], [184, 93], [176, 97]];
      for (let i = 0; i < nearDots.length; i++) {
        g.fillStyle = i % 2 === 0 ? '#3ef2ff' : '#ff6ee8';
        g.fillRect(nearDots[i][0], nearDots[i][1], 1, 1);
      }
    }
  }
};
