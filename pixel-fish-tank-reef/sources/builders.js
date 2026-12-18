'use strict';
/*!
 * pixel-fish-tank-reef/sources/builders.js
 * =========================================
 * 非文本源素材的生成器（node tools/assets/build.js reef/manta-3d 单独重建）：
 *   - manta-3d : 稀客蝠鲼的离线 3D 软渲染帧表。参数化网格把躯干与双翼建成一张连续曲面，
 *     正交侧视投影逐帧烘焙一个扑动周期（30 帧 → sprites/manta-ray-3d.png，44 × 57·30）：
 *       · 展向传波扑动：翼面绕体轴扭转，相位沿翼展逐渐落后（翼根先动、翼尖如鞭梢滞后
 *         ≈1/4 周期），过中线时根尖一上一下呈鞭形；
 *       · 躯干遮挡：翼在躯干轮廓内且近贴边（近 Edge-on）的段被躯干挡住不画，翼只从
 *         背线/腹线自然“长出来”，消除逐行 rig 里翼根硬贴躯干的拼接感；
 *       · 着色沿用旧贴图的弦向规律（腹面白 j / 背面蓝 c，尾侧缘灰 d·e，背面前缘高光 e·g），
 *         近 Edge-on 时整段退成灰蓝色厚棱 e；
 *       · 鞭尾与旧 rig 同参数（dy = sin(phase·0.9 − frac·2.6)·1.8·frac），随帧一致摆动。
 *   运行时 scene.js 按相位在帧表中取帧整帧绘制（可整帧镜像），不再逐行变形。
 */

const path = require('path');
const fs = require('fs');

// ---------- 调色板（与 sources/sprites 同一套） ----------
const PAL = {
  a: [0x25, 0x43, 0x66], b: [0x35, 0x5a, 0x82], c: [0x48, 0x70, 0x99], d: [0x5e, 0x86, 0xad],
  e: [0x77, 0x8b, 0xa4], f: [0xb0, 0xbb, 0xcb], g: [0xd2, 0xd8, 0xe1], h: [0xe3, 0xe8, 0xf0],
  i: [0xef, 0xf2, 0xf8], j: [0xfd, 0xfd, 0xff], K: [0x12, 0x20, 0x30]
};

// ---------- 帧几何 ----------
const FW = 44, FH = 57, CY = 28;        // 帧尺寸与身体中线行（与旧贴图同占位）
const N = 30;                            // 一个扑动周期的帧数
const TAU = Math.PI * 2;
const S = 26, Z_ROOT = 3, LAG = 1.4, AMP = 0.6;   // 展向参数：翼尖展位、翼根展位、鞭式滞后、振幅

// 翼平面弦线（模型 x 即旧贴图 x，头朝右）：翼根弦 x20..36，向翼尖快速收成 1~2px 尖
function chordLE(z) {
  const f = (z - Z_ROOT) / (S - Z_ROOT);
  return 36 - 7 * Math.pow(f, 1.35);             // 前缘（头侧）
}
function chordTE(z) {
  const f = (z - Z_ROOT) / (S - Z_ROOT);
  return 20 + 8 * Math.pow(f, 0.72);             // 后缘（尾侧），收得更快成尖
}
// 展向厚度（屏面垂直投影基数）
function thick(z) {
  const f = (z - Z_ROOT) / (S - Z_ROOT);
  return 1.9 - 1.3 * f;
}

// 静态躯干印章（取自旧侧视贴图 25..30 行：背线/体侧/腹线/眼 K/头鳍/尾基小背鳍）
const TORSO_ROWS = [
  { y: 25, x0: 18, s: 'cb' },
  { y: 26, x0: 19, s: 'aaaaaaaaaaaaaaaaaaaaaab' },
  { y: 27, x0: 19, s: 'abbbbbccccccccccddcccdcb' },
  { y: 28, x0: 20, s: 'ijjjjjjjjjjjjjjjjjjKjcd' },
  { y: 29, x0: 20, s: 'jjjjjjjjjjjjjjjjjjjjjc' },
  { y: 30, x0: 20, s: 'iijjjjjjjjjjjjjjjjjjh' }
];

// 一段弦线的调色板键（索引 0 = 尾侧端）；soft = 面向过渡档
function runColors(face, n, soft) {
  if (face === 'edge') return new Array(n).fill('e');
  if (face === 'ventral') {
    if (n <= 1) return ['i'];
    if (n === 2) return ['d', 'i'];
    if (n === 3) return ['d', 'i', soft ? 'g' : 'i'];
    const c = ['d', 'e'];
    const fill = soft ? 'i' : 'j';
    while (c.length < n) c.push(fill);
    return c;
  }
  if (n <= 1) return ['d'];
  if (n === 2) return ['b', 'd'];
  if (n === 3) return ['b', 'd', 'e'];
  const c = ['b'];
  const fill = soft ? 'd' : 'c';
  while (c.length < n - 2) c.push(fill);
  c.push('e', 'g');
  return c;
}

// 渲染一帧（相位 phase ∈ [0, TAU)）
function renderFrame(phase) {
  const px = new Uint8ClampedArray(FW * FH * 4);
  function put(x, y, key) {
    if (x < 0 || x >= FW || y < 0 || y >= FH) return;
    const o = (y * FW + x) * 4, c = PAL[key];
    px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
  }

  // 1) 躯干印章
  for (const r of TORSO_ROWS) {
    for (let i = 0; i < r.s.length; i++) put(r.x0 + i, r.y, r.s[i]);
  }

  // 2) 鞭尾（与旧 rig 同参数：x=0..19，frac=(20-x)/20，仅上下摆动）
  const tailDy = [];
  for (let x = 0; x < 20; x++) {
    const frac = (20 - x) / 20;
    tailDy[x] = Math.round(Math.sin(phase * 0.9 - frac * 2.6) * 1.8 * frac);
  }
  for (let x = 0; x < 20; x++) put(x, 28 + tailDy[x], 'c');
  for (let x = 5; x <= 18; x++) put(x, 29 + tailDy[x], 'c');

  // 3) 近侧翼：展向 z 递增绘制（翼尖最靠近视点、最后画）；远侧翼在正交侧视与近侧翼
  //    完全重叠（对称扑动）而被挡住，不画。
  for (let zi = Z_ROOT; zi <= S + 1e-6; zi += 0.25) {
    const arg = phase - LAG * zi / S;
    const s = AMP * Math.sin(arg);               // 有符号面向量：>0 上扬露白腹 / <0 下压露蓝背
    const h = zi * s;                            // 相对中线高度（+ 上）
    const f = (zi - Z_ROOT) / (S - Z_ROOT);
    const x0 = Math.round(chordTE(zi)), x1 = Math.round(chordLE(zi));
    if (x1 < x0) continue;
    const th = Math.max(0.55, thick(zi) * Math.sqrt(Math.max(0.05, 1 - s * s)));
    const yC = CY - h;
    const y0 = Math.round(yC - th / 2), y1 = Math.round(yC + th / 2);
    const a = Math.abs(s);
    const face = a < 0.16 ? 'edge' : (s > 0 ? 'ventral' : 'dorsal');
    const soft = a >= 0.16 && a < 0.34;
    const insideTorso = y0 >= 26 && y1 <= 30 && x0 >= 19 && x1 <= 43;
    // 躯干遮挡：仅完全 Edge-on（|s| < 0.16，翼放平）的段在躯干轮廓内被挡住 —— 此时翼与躯干融为一体，
    // 画出来反而成一道横缝；有面向的段始终盖在躯干侧前面（翼面比躯干侧面更靠近视点），且用全强度
    // 面色 —— 垂下/上扬时翼根盖住体侧白带，与背线连成一体，不留白色隔断。
    if (face === 'edge' && insideTorso) continue;
    const cols = runColors(face, x1 - x0 + 1, soft && !insideTorso);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) put(x, y, cols[x - x0]);
    }
  }
  return px;
}

// 烘焙整张帧表并写出 sprites/manta-ray-3d.png
function buildManta3d(ctx) {
  const sheet = new Uint8ClampedArray(FW * FH * N * 4);
  for (let f = 0; f < N; f++) {
    sheet.set(renderFrame((f / N) * TAU), f * FW * FH * 4);
  }
  const outPath = path.join(ctx.sceneDir, 'sprites', 'manta-ray-3d.png');
  fs.writeFileSync(outPath, ctx.encodePng(FW, FH * N, Buffer.from(sheet)));
  return { outPath: path.relative(ctx.ROOT, outPath), w: FW, h: FH * N };
}

module.exports = {
  'manta-3d': buildManta3d
};
