/*!
 * pixel-bonfire/scene.js —— 像素篝火（128 × 72，30 帧/秒）
 * ==========================================================================
 * 画幅 16:9，在 1920 × 1080 屏上正好整数放大 15 倍，在 384 × 216 画廊卡上
 * 正好整数放大 3 倍，呈现手绘感鲜明、温暖跳动的像素篝火。
 *
 * 全息约束：黑色就是透明，不画夜空也不画大块地面，只呈现发光火焰、火苗舔舐
 * 的自然劈柴堆、火炭余烬、形态各异的野生围石圈、贴地暖色余晖与漂浮火星。
 * ==========================================================================
 */
(function (Holo) {
  'use strict';

  var W = 128, H = 72, CX = 64;
  var TAU = Math.PI * 2;
  var clamp = Holo.util.clamp;
  var hex = Holo.util.hex;
  var mix = Holo.util.mix;
  var PixelBuffer = Holo.PixelBuffer;

  /* 清晰手绘感像素火色阶（纯黑透明，内核亮暖、中层金黄橘红饱满、焰尖朱红收边） */
  var FIRE_STEPS = [
    { th: 0.18, c: hex('#991608') }, // 细窄深红焰尖与消散尾迹
    { th: 0.27, c: hex('#e3360c') }, // 鲜明朱红外焰与脱离火簇外缘
    { th: 0.42, c: hex('#ff7f14') }, // 炽热亮橘红中层焰身
    { th: 0.58, c: hex('#ffcb36') }, // 明亮金黄主火浪与火簇内核
    { th: 0.74, c: hex('#fff2a6') }, // 暖乳白炙热核心
    { th: 0.87, c: hex('#ffffff') }  // 纯白最旺火心
  ];

  /* 贴地余晖（克制低平，仅照亮石圈周边地面，不在半空留脏污光斑） */
  var GLOW = ['#1e0700', '#381000', '#5c1c00'].map(hex);
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  /* 三种天然石材色板（暖砂岩 / 冷花岗 / 褐玄武），每块石头各具矿物色泽 */
  var STONE_PALS = [
    { hi: '#aca499', mid: '#787168', lo: '#44403b', crack: '#2c2926' },
    { hi: '#a3aeb8', mid: '#6b7580', lo: '#3c434c', crack: '#262b33' },
    { hi: '#b0967c', mid: '#7c6753', lo: '#473a2e', crack: '#2e251e' }
  ];

  /* 三种天然木材色板（深松树皮 / 暖橡木 / 浅劈开木芯），层次更自然 */
  var WOOD_PALS = [
    { hi: '#9c6738', mid: '#6b4220', lo: '#3c2310', groove: '#2b1709', split: '#cf9e63', splitLo: '#996a35', char: '#20140e' },
    { hi: '#8c5a34', mid: '#5c381d', lo: '#331d0e', groove: '#241308', split: '#c28d54', splitLo: '#8c5e2e', char: '#1c120d' },
    { hi: '#ad7a46', mid: '#78502a', lo: '#462c15', groove: '#301c0d', split: '#deb278', splitLo: '#a87a42', char: '#22150f' }
  ];

  var SPARK = ['#fff8c4', '#ffbe45', '#ff6e1a', '#b52808'].map(hex);

  /* ---------------------------- 不规则天然木柴 ---------------------------- */

  /**
   * 绘制一根自然弯曲、粗细微变、带树皮裂纹/劈面/结节/炭化端与定向火光的木柴。
   * litList 记录 { idx, base, w }，使木柴仅朝向火心的一侧随火势跳动泛起暖光。
   */
  function organicLog(buf, rng, opts, litList) {
    var x0 = opts.x0, y0 = opts.y0, x1 = opts.x1, y1 = opts.y1;
    var r0 = opts.r0, r1 = opts.r1;
    var curve = opts.curve || 0;
    var pal = WOOD_PALS[opts.pal || 0];
    var dx = x1 - x0, dy = y1 - y0;
    var len = Math.hypot(dx, dy);
    var nx = -dy / len, ny = dx / len; // 指向木柴上方/一侧的法线
    if (ny > 0) { nx = -nx; ny = -ny; }
    var steps = Math.ceil(len * 2.2);
    var ph = rng() * TAU;
    var knotU = opts.knot || -1;

    for (var s = 0; s <= steps; s++) {
      var u = s / steps;
      var bow = Math.sin(u * Math.PI) * curve + Math.sin(u * 9.5 + ph) * 0.35;
      var cx = x0 + dx * u + nx * bow;
      var cy = y0 + dy * u + ny * bow;
      var rad = r0 + (r1 - r0) * u;
      if (knotU > 0 && Math.abs(u - knotU) < 0.08) rad += 0.7;
      // 两端不规则劈断收口，不再像直尺截断
      var jag = (u < 0.06 || u > 0.94) ? (0.45 + 0.55 * Math.sin(u * 40 + ph)) : 1;
      var ir = Math.ceil(rad);

      for (var k = -ir; k <= ir; k++) {
        var frac = k / Math.max(0.8, rad);
        if (Math.abs(frac) > jag) continue;
        var px = Math.round(cx + nx * k);
        var py = Math.round(cy + ny * k);
        if (px < 0 || px >= W || py < 0 || py >= H) continue;

        // 靠近火心部位呈现炭化焦黑与灼热边缘
        var distFire = Math.hypot((px - CX) * 0.85, (py - 49) * 1.15);
        var charred = opts.charNear && distFire < (opts.charR || 12);
        var col;
        if (charred && frac < 0.35 && distFire < (opts.charR || 12) - 2) {
          col = pal.char;
        } else if (opts.splitFace && frac > -0.35 && frac < 0.45 && u > 0.14 && u < 0.84) {
          // 斧头劈开的浅色木芯切面
          col = (frac < 0.05) ? pal.split : pal.splitLo;
          if (((Math.round(u * 22) + k * 3) % 7) === 0) col = pal.mid;
        } else if (frac <= -0.6) {
          col = pal.hi;
        } else if (frac >= 0.55) {
          col = pal.lo;
        } else {
          // 沿木纹走向的随机树皮沟壑
          var grain = Math.sin(u * 14 + k * 2.1 + ph) + Math.cos(u * 27 - k * 1.3);
          col = grain < -1.05 ? pal.groove : (grain > 1.25 ? pal.hi : pal.mid);
        }
        buf.set(px, py, hex(col));

        // 定向火光：只照亮面向火心 (CX, 45) 的木柴边缘，强度随距离衰减
        if (litList && col !== pal.char) {
          var toFx = CX - px, toFy = 45 - py;
          var dF = Math.hypot(toFx, toFy) || 1;
          var facing = (nx * toFx + ny * toFy) / dF;
          var nearTop = frac <= -0.42;
          if (nearTop && facing > 0.12 && dF < 30) {
            var w = clamp(facing * (1 - dF / 32), 0.12, 0.85);
            litList.push({ idx: py * W + px, base: col, w: w });
          }
        }
      }
    }

    // 可选：木柴端面斜切年轮（非规整圆，随角度微椭圆）
    if (opts.endCut) {
      var ex = Math.round(opts.endCut === 'start' ? x0 : x1);
      var ey = Math.round(opts.endCut === 'start' ? y0 : y1);
      var er = Math.max(2, Math.round((opts.endCut === 'start' ? r0 : r1)));
      for (var ey2 = -er; ey2 <= er; ey2++) {
        for (var ex2 = -er + 1; ex2 <= er - 1; ex2++) {
          var d2 = (ex2 * ex2) / Math.max(1, (er - 0.3) * (er - 0.3)) + (ey2 * ey2) / (er * er);
          if (d2 > 1) continue;
          var ec = d2 > 0.62 ? pal.lo : (d2 < 0.22 ? pal.splitLo : pal.split);
          buf.set(ex + ex2, ey + ey2, hex(ec));
        }
      }
    }

    // 可选：外端保留一小截粗糙残枝丫
    if (opts.twig) {
      var tw = opts.twig;
      organicLog(buf, rng, {
        x0: tw.x0, y0: tw.y0, x1: tw.x1, y1: tw.y1,
        r0: 1.3, r1: 0.8, curve: tw.curve || 0.6, pal: opts.pal || 0
      }, null);
    }
  }

  /* ---------------------------- 形态各异的天然围石 ---------------------------- */

  /**
   * 绘制一块独一无二的自然野石：不对称多瓣轮廓 + 倾斜/扁平/棱角变化 + 石纹斑驳 +
   * 仅朝向火心一侧受火光照亮（绝不千篇一律盖顶白线）。
   */
  function organicStone(buf, rng, spec, litList) {
    var cx = spec.cx, by = spec.by;
    var rx = spec.rx, ry = spec.ry;
    var pal = STONE_PALS[spec.pal % STONE_PALS.length];
    var skew = spec.skew || rng.range(0.76, 1.28);
    var flatTop = spec.flat || 0;
    var tilt = spec.tilt || rng.range(-0.22, 0.22);
    var p1 = rng() * TAU, p2 = rng() * TAU;
    var cy = by - ry * 0.55;

    for (var dy = -Math.ceil(ry) - 2; dy <= Math.ceil(ry) + 1; dy++) {
      for (var dx = -Math.ceil(rx) - 2; dx <= Math.ceil(rx) + 2; dx++) {
        var rdx = dx * Math.cos(tilt) - dy * Math.sin(tilt);
        var rdy = dx * Math.sin(tilt) + dy * Math.cos(tilt);
        var nx = (rdx < 0 ? rdx * skew : rdx / skew) / rx;
        var ny = rdy / ry;
        if (flatTop && ny < -flatTop) ny = (ny + flatTop) * 1.9 - flatTop;
        var ang = Math.atan2(ny, nx);
        var edgeR = 1 + 0.14 * Math.sin(ang * 2 + p1) + 0.11 * Math.cos(ang * 3 + p2) + 0.06 * Math.sin(ang * 5 - p1);
        var d2 = (nx * nx + ny * ny) / (edgeR * edgeR);
        if (d2 > 1) continue;
        // 底部自然平贴泥地，不悬空尖底
        if (cy + dy > by + 0.6) continue;

        var px = Math.round(cx + dx);
        var py = Math.round(cy + dy);
        if (px < 0 || px >= W || py < 0 || py >= H) continue;

        // 计算朝向火心 (CX, 46) 的受光方向（增强相邻石头之间的明暗轮廓分离）
        var toFx = CX - px, toFy = 46 - py;
        var dF = Math.hypot(toFx, toFy) || 1;
        var sun = (nx * (toFx / dF) * 0.78 + ny * (toFy / dF) * 0.78);
        var col;
        if (d2 > 0.78 && sun < 0.08) col = pal.crack;
        else if (d2 > 0.68 && sun > 0.28) col = pal.hi;
        else if (ny > 0.36 || (d2 > 0.64 && sun < -0.10)) col = pal.lo;
        else {
          var speck = Math.sin(px * 1.7 + py * 2.3 + p1) * Math.cos(px * 0.9 - py * 1.4 + p2);
          col = speck < -0.55 ? pal.crack : (speck > 0.58 ? pal.hi : pal.mid);
        }
        buf.set(px, py, hex(col));

        if (litList && d2 > 0.54 && sun > 0.28) {
          var w = clamp((sun - 0.18) * (1 - dF / 42) * 1.05, 0.10, 0.76);
          litList.push({ idx: py * W + px, base: col, w: w });
        }
      }
    }
  }

  /* ---------------------------- 炭火灰堆（不规则余烬床） ---------------------------- */

  function buildEmberBed(buf, rng, emberList) {
    var ashDark = hex('#231815'), ashMid = hex('#382620'), coalLo = hex('#4d1c0c');
    for (var y = 50; y <= 58; y++) {
      var half = y <= 52 ? (y - 47) * 3.8 : (16.5 - (y - 54) * 1.4);
      if (half < 2) continue;
      for (var x = Math.round(CX - half); x <= Math.round(CX + half); x++) {
        var u = (x - CX) / half;
        var n = Math.sin(x * 0.8 + y * 1.5) * 0.35 + (rng() - 0.5) * 0.6;
        if (Math.abs(u) + n * 0.25 > 1.05) continue;
        var r = rng();
        buf.set(x, y, r < 0.45 ? ashDark : (r < 0.82 ? ashMid : coalLo));
        // 内部错落散布不规则炭块（中心更亮更密，边缘零星微红）
        if (y >= 51 && y <= 57 && Math.abs(u) < 0.86 && rng() < (0.28 * (1 - Math.abs(u) * 0.6))) {
          emberList.push({
            x: x, y: y,
            hot: clamp(1 - Math.abs(u) * 0.72 + rng.range(-0.15, 0.18), 0.25, 1),
            rate: rng.range(1.8, 5.2),
            ph: rng() * TAU,
            wide: rng() < 0.38
          });
        }
      }
    }
  }

  /* ================================ 登记 ================================ */

  Holo.defineScene({
    id: 'pixel-bonfire',
    name: 'Pixel Bonfire',
    nameZh: '像素篝火',
    description: '一堆自然燃着的营地篝火：多股灵动火舌从交错劈柴间舔舐卷曲升起，错落野石圈与炭火余烬随火势明暗呼吸，火星在黑空中缓缓飘散。',
    width: W,
    height: H,
    fps: 30,
    clear: false,
    seed: 11,

    create: function (env) {
      var rng = env.rng;
      var frame = new PixelBuffer(W, H);
      var back = new PixelBuffer(W, H);
      var front = new PixelBuffer(W, H);
      var glow = new Float32Array(W * H);
      var litWood = [], litStone = [];
      var embers = [];
      var parcels = [];       // 主火焰持续上浮、拉伸、冷却并消散的热流火团
      var clusters = [];      // 从主焰肩/顶颈缩拉断、凌空上扬后燃尽的独立脱离火簇
      var frontLicks = [];    // 从前排木柴缝隙冒出向上舔舐消散的小火苗
      var sparks = [];
      var heatBuf = new Float32Array(W * H);
      var parcelT = 0, clusterT = 0, frontT = 0, sparkT = 0, flick = 1;
      var i;

      // ---- 1. 后排天然围石（高低胖瘦不一，错落半掩于柴堆后方）----
      var backStones = [
        { cx: 40, by: 56, rx: 4.2, ry: 2.3, pal: 1, flat: 0.35, tilt: -0.18 },
        { cx: 49, by: 54, rx: 5.0, ry: 2.8, pal: 0, flat: 0.15, tilt: 0.10 },
        { cx: 61, by: 53, rx: 4.5, ry: 2.4, pal: 2, flat: 0.40, tilt: -0.06 },
        { cx: 74, by: 53, rx: 5.6, ry: 3.0, pal: 1, flat: 0.10, tilt: 0.14 },
        { cx: 86, by: 55, rx: 4.4, ry: 2.5, pal: 0, flat: 0.25, tilt: 0.20 }
      ];
      for (i = 0; i < backStones.length; i++) organicStone(back, rng, backStones[i], litStone);

      // ---- 2. 后排斜搭木柴（架起篝火三角锥，枝端炭化深入火心）----
      organicLog(back, rng, {
        x0: 36, y0: 57, x1: 68, y1: 43, r0: 2.7, r1: 1.9, curve: -1.1,
        pal: 0, charNear: true, charR: 13, endCut: 'start', knot: 0.36
      }, litWood);
      organicLog(back, rng, {
        x0: 57, y0: 42, x1: 91, y1: 56, r0: 1.8, r1: 2.5, curve: 1.2,
        pal: 1, charNear: true, charR: 13, knot: 0.65,
        twig: { x0: 82, y0: 51, x1: 89, y1: 46, curve: -0.5 }
      }, litWood);
      organicLog(back, rng, {
        x0: 45, y0: 54, x1: 81, y1: 51, r0: 2.4, r1: 2.2, curve: 0.5,
        pal: 2, charNear: true, charR: 14, splitFace: true
      }, litWood);

      // ---- 3. 炭火与灰烬堆（画在后排木柴之上、前排交错劈柴之后）----
      buildEmberBed(back, rng, embers);

      // ---- 4. 前排交错劈柴（不同倾角、劈开木芯、粗细有致、端面年轮）----
      organicLog(front, rng, {
        x0: 39, y0: 58.5, x1: 66, y1: 52.5, r0: 3.1, r1: 2.4, curve: 0.7,
        pal: 2, charNear: true, charR: 10, splitFace: true, endCut: 'start'
      }, litWood);
      organicLog(front, rng, {
        x0: 59, y0: 53.5, x1: 89, y1: 58.0, r0: 2.5, r1: 3.2, curve: -0.6,
        pal: 0, charNear: true, charR: 10, endCut: 'end', knot: 0.62
      }, litWood);
      // 一根顺手靠在前排的小引火枯枝
      organicLog(front, rng, {
        x0: 47, y0: 60.2, x1: 60, y1: 57.2, r0: 1.4, r1: 1.1, curve: 0.4,
        pal: 1
      }, litWood);

      // ---- 5. 前排与两侧天然围石（大石、扁石、小卵石交错排布，不均匀、不雷同）----
      var frontStones = [
        { cx: 35, by: 59, rx: 4.8, ry: 3.1, pal: 0, flat: 0.10, tilt: -0.22 },
        { cx: 43, by: 62, rx: 5.8, ry: 2.9, pal: 2, flat: 0.38, tilt: -0.08 },
        { cx: 52, by: 64, rx: 4.0, ry: 2.5, pal: 1, flat: 0.05, tilt: 0.16 },
        { cx: 59, by: 64, rx: 5.5, ry: 3.4, pal: 0, flat: 0.18, tilt: -0.05 },
        { cx: 69, by: 65, rx: 6.2, ry: 2.8, pal: 2, flat: 0.42, tilt: 0.08 },
        { cx: 79, by: 63, rx: 4.6, ry: 3.3, pal: 1, flat: 0.08, tilt: -0.14 },
        { cx: 87, by: 61, rx: 5.2, ry: 2.7, pal: 0, flat: 0.30, tilt: 0.18 },
        { cx: 93, by: 58, rx: 3.6, ry: 2.3, pal: 2, flat: 0.15, tilt: 0.25 },
        // 两颗散落石圈外侧的小碎石，增添真实野营感
        { cx: 30, by: 61, rx: 2.4, ry: 1.5, pal: 1, flat: 0.20, tilt: -0.10 },
        { cx: 75, by: 66, rx: 2.6, ry: 1.4, pal: 0, flat: 0.30, tilt: 0.12 }
      ];
      for (i = 0; i < frontStones.length; i++) organicStone(front, rng, frontStones[i], litStone);

      // ---- 6. 贴地暖光余晖（扁平聚拢在火堆与石圈周围，衬托纯黑全息底）----
      for (i = 0; i < glow.length; i++) {
        var gx = (i % W - CX) / 42;
        var gy = ((i / W | 0) - 56) / 17;
        var d = Math.sqrt(gx * gx + gy * gy);
        glow[i] = d < 1 ? Math.pow(1 - d, 2.1) * 0.36 : 0;
      }

      // ---- 7. 上升浮力热流火团 + 颈缩脱离火簇引擎 ----
      // 核心原则：火焰绝非“扎在原地左右扭动的静态舌形”，而是热气团不断在柴堆底诞生、
      // 沿上升热流持续爬升拉长、降温收缩并消散于纯黑夜空；其中浮力更强的火簇会在焰顶与
      // 焰肩处自动颈缩拉断，带着清晰纯黑间隙凌空上扬卷曲，最终由金黄→橘红→朱红→暗红燃尽消失。

      function spawnMainParcel(breeze) {
        var side = rng.range(-1, 1);
        // 偏向中心更密更高，两侧略矮，构成饱满持续向上攀升的火焰塔
        var spread = side * Math.abs(side) * 0.45 + side * 0.55;
        var central = 1 - Math.abs(spread) * 0.72;
        parcels.push({
          x: CX + spread * 11.2 + rng.range(-1.0, 1.0),
          y: rng.range(51.5, 55.2),
          vx: -spread * rng.range(2.8, 6.8) + breeze * 2.0 + rng.range(-2.0, 2.0),
          vy: -rng.range(15.5, 24.0) * (0.78 + 0.36 * central),
          accel: rng.range(14, 24) * (0.82 + 0.36 * central),
          rx0: rng.range(5.2, 7.8) * (0.78 + 0.32 * central),
          ry0: rng.range(6.2, 9.2) * (0.82 + 0.30 * central),
          heat0: rng.range(0.86, 1.20) * (0.82 + 0.26 * central),
          life: rng.range(0.76, 1.30) * (0.74 + 0.40 * central),
          age: 0,
          turb: rng.range(4.5, 9.2),
          freq: rng.range(4.0, 7.2),
          ph: rng() * TAU
        });
      }

      /** 颈缩脱离主体的独立火簇：诞生于主焰体内部，先向外鼓出、颈缩拉断，再凌空上扬燃尽（绝不凭空冒出）。 */
      function spawnDetachedCluster(breeze) {
        var side = rng.range(-1, 1);
        var fromCrest = Math.abs(side) < 0.45;
        // 初始位置稳稳藏在主火焰实体内部，随着更快上升浮力自然从主焰体拉丝剥离
        var startY = fromCrest ? rng.range(34.0, 40.0) : rng.range(40.0, 45.5);
        var startX = CX + side * (fromCrest ? 3.6 : 6.2) + breeze * (52 - startY) * 0.14;
        clusters.push({
          x: startX,
          y: startY,
          vx: side * rng.range(4.5, 9.5) + breeze * rng.range(4.2, 8.2),
          vy: -rng.range(28.0, 39.0),
          accel: rng.range(7, 15),
          rx0: rng.range(3.2, 4.7),
          ry0: rng.range(4.3, 6.4),
          heat0: rng.range(0.78, 1.08),
          life: rng.range(0.56, 0.88),
          age: 0,
          curl: rng.range(6.5, 13.0),
          freq: rng.range(6.2, 10.0),
          ph: rng() * TAU
        });
      }

      /** 前排劈柴缝隙间钻出、向上轻舔后迅速消失的局部小火苗。 */
      function spawnFrontLick(breeze) {
        var slot = rng() < 0.52 ? (CX - 5.2 + rng.range(-2.2, 2.2)) : (CX + 5.6 + rng.range(-2.2, 2.2));
        frontLicks.push({
          x: slot,
          y: rng.range(54.2, 56.4),
          vx: breeze * 2.5 + rng.range(-3.0, 3.0),
          vy: -rng.range(13.0, 19.5),
          accel: rng.range(8, 14),
          rx0: rng.range(2.6, 3.8),
          ry0: rng.range(3.2, 4.6),
          heat0: rng.range(0.68, 0.94),
          life: rng.range(0.36, 0.60),
          age: 0,
          turb: rng.range(5, 9),
          freq: rng.range(6, 9),
          ph: rng() * TAU
        });
      }

      /**
       * 将单个水滴形（底圆顶尖、随速度倾侧）火团叠加到热场缓冲区。
       * 元球平滑累加使相邻火团自然粘连、上升拉丝、在分离瞬间颈缩断裂成独立火簇！
       */
      function splatFlameBlob(cx, cy, rx, ry, heat, tilt, yMin, yMax) {
        if (heat < 0.06 || rx < 0.65 || ry < 0.85) return;
        var y0 = Math.max(yMin, Math.floor(cy - ry - 1));
        var y1 = Math.min(yMax, Math.ceil(cy + ry + 1));
        var padX = Math.ceil(rx + Math.abs(tilt) + 1);
        var x0 = Math.max(CX - 30, Math.floor(cx - padX));
        var x1 = Math.min(CX + 30, Math.ceil(cx + padX));
        var invRy = 1 / ry;
        for (var y = y0; y <= y1; y++) {
          var ny = (y - cy) * invRy;
          if (ny < -1.05 || ny > 1.05) continue;
          // 经典像素火滴轮廓：底部圆润饱满，上部顺滑收尖并朝气流方向微卷
          var taper = ny < 0 ? Math.max(0.18, 1 + ny * 0.78) : Math.max(0.50, 1 - ny * 0.36);
          var rowRx = rx * taper;
          if (rowRx < 0.32) continue;
          var invRx = 1 / rowRx;
          var shiftX = ny < 0 ? (-ny * tilt) : 0;
          var row = y * W;
          var ny2 = ny * ny;
          for (var x = x0; x <= x1; x++) {
            var nx = (x - (cx + shiftX)) * invRx;
            var d2 = nx * nx + ny2;
            if (d2 >= 1) continue;
            var k = 1 - d2;
            heatBuf[row + x] += k * k * heat;
          }
        }
      }

      /** 清空指定行段热场，绘入全部火团后按软饱和曲线量化为 6 档清晰像素火色。 */
      function renderHeatField(yMin, yMax, t, fillFn) {
        heatBuf.fill(0, yMin * W, (yMax + 1) * W);
        fillFn();
        for (var y = yMin; y <= yMax; y++) {
          var row = y * W;
          for (var x = CX - 30; x <= CX + 30; x++) {
            var h = heatBuf[row + x];
            if (h < 0.13) continue;
            // 软饱和映射：底心密集处自然点亮乳白/纯白，中段与脱离火簇绝不爆白
            var v = (1.10 * h) / (0.76 + h);
            // 极轻微向上移动的像素火舌抖动，让轮廓自带手绘像素呼吸感
            v += Math.sin(x * 1.7 + (y + t * 24) * 0.95) * 0.018;
            if (v < FIRE_STEPS[0].th) continue;
            var col = 0;
            for (var s = FIRE_STEPS.length - 1; s >= 0; s--) {
              if (v >= FIRE_STEPS[s].th) { col = FIRE_STEPS[s].c; break; }
            }
            if (col) frame.px[row + x] = col;
          }
        }
      }

      function update(dt, t) {
        var k, p, s;
        // 温暖自然的呼吸微风与火势起伏
        flick = 0.88
          + 0.08 * Math.sin(t * 2.9)
          + 0.05 * Math.sin(t * 6.3 + 1.4)
          + 0.03 * Math.sin(t * 10.7 + 0.5);
        var breeze = Math.sin(t * 0.85) * 0.65 + Math.sin(t * 2.05 + 1.2) * 0.35;

        // 1) 持续从木柴火床诞生主火焰上升火团（连绵饱满的上升火浪，下中段厚实无空洞）
        parcelT -= dt;
        while (parcelT <= 0) {
          parcelT += rng.range(0.022, 0.036);
          spawnMainParcel(breeze);
        }
        for (k = parcels.length - 1; k >= 0; k--) {
          p = parcels[k];
          p.age += dt;
          if (p.age >= p.life) { parcels.splice(k, 1); continue; }
          var u = p.age / p.life;
          // 越往高处越受中心热上升流向内聚拢，同时叠加自然左右涡流
          var axisX = CX + breeze * Math.max(0, 54 - p.y) * 0.16;
          var pull = (axisX - p.x) * (1.2 + u * 2.2);
          p.vx += (pull + Math.sin(t * p.freq + p.ph) * p.turb) * dt;
          p.vx *= (1 - dt * 2.6);
          p.vy -= p.accel * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y < 6) parcels.splice(k, 1);
        }

        // 2) 独立脱离火簇：在主焰内部诞生、颈缩拉断并凌空上扬消散
        clusterT -= dt;
        while (clusterT <= 0) {
          clusterT += rng.range(0.14, 0.25);
          spawnDetachedCluster(breeze);
        }
        for (k = clusters.length - 1; k >= 0; k--) {
          p = clusters[k];
          p.age += dt;
          if (p.age >= p.life) { clusters.splice(k, 1); continue; }
          var cu = p.age / p.life;
          // 脱离初期带一点向外卷甩，高空渐顺微风轻盈摇摆减速消散
          p.vx += (breeze * 5.0 + Math.sin(t * p.freq + p.ph) * p.curl) * dt;
          p.vx *= (1 - dt * 2.4);
          p.vy -= p.accel * (1 - cu * 0.7) * dt;
          p.vy *= (1 - dt * (0.45 + cu * 0.9));
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y < 4) clusters.splice(k, 1);
        }

        // 3) 前排木柴缝隙冒出向上舔舐并消散的小火苗
        frontT -= dt;
        while (frontT <= 0) {
          frontT += rng.range(0.08, 0.16);
          spawnFrontLick(breeze);
        }
        for (k = frontLicks.length - 1; k >= 0; k--) {
          p = frontLicks[k];
          p.age += dt;
          if (p.age >= p.life) { frontLicks.splice(k, 1); continue; }
          p.vx += (breeze * 3.0 + Math.sin(t * p.freq + p.ph) * p.turb) * dt;
          p.vx *= (1 - dt * 3.0);
          p.vy -= p.accel * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }

        // 4) 随热气流缓缓盘旋飘散的火星（比脱离火簇飞得更高更远）
        sparkT -= dt;
        if (sparkT <= 0) {
          sparkT = rng.range(0.12, 0.32);
          var fast = rng() < 0.22;
          sparks.push({
            x: CX + rng.range(-10, 10),
            y: rng.range(24, 42),
            vx: breeze * 3.0 + rng.range(-3.6, 3.6),
            vy: -rng.range(8.5, 14.5) * (fast ? 1.55 : 1),
            life: rng.range(1.6, 3.1) * (fast ? 0.6 : 1),
            age: 0,
            ph: rng() * TAU
          });
        }
        for (k = sparks.length - 1; k >= 0; k--) {
          s = sparks[k];
          s.age += dt;
          s.x += (s.vx + Math.sin(t * 2.8 + s.ph) * 4.6 + breeze * 2.4) * dt;
          s.y += s.vy * dt;
          if (s.age >= s.life || s.y < 2 || s.x < 4 || s.x > W - 5) sparks.splice(k, 1);
        }
      }

      // 预热 2.2 秒，保证第 0 帧即呈现饱满的上升火焰与空中脱离火簇
      for (i = 0; i < 66; i++) update(1 / 30, i / 30);

      function draw(g, t) {
        var px = frame.px, k, p, s, e;
        var breeze = Math.sin(t * 0.85) * 0.65 + Math.sin(t * 2.05 + 1.2) * 0.35;

        // 1. 贴地暖色像素抖动余晖
        var F = 0.72 + 0.36 * flick;
        px.fill(0);
        for (i = 0; i < px.length; i++) {
          var I = glow[i] * F;
          if (I < 0.03) continue;
          var lv = I - BAYER[(i & 3) + ((i / W | 0) & 3) * 4] * 0.006;
          if (lv > 0.21) px[i] = GLOW[2];
          else if (lv > 0.11) px[i] = GLOW[1];
          else if (lv > 0.032) px[i] = GLOW[0];
        }

        // 2. 后排石圈、后排斜柴与炭灰床
        frame.over(back);

        // 3. 炭灰床内不规则跳动炭火余烬
        for (k = 0; k < embers.length; k++) {
          e = embers[k];
          var pulse = 0.42 + 0.58 * Math.sin(t * e.rate + e.ph);
          var lv2 = clamp(e.hot * pulse * flick, 0, 1);
          var ec = hex(mix('#4a0d00', lv2 > 0.72 ? '#fff09c' : '#ff8c24', lv2));
          px[e.y * W + e.x] = ec;
          if (e.wide && e.x + 1 < W) {
            px[e.y * W + e.x + 1] = hex(mix('#380a00', '#ff6e14', lv2 * 0.75));
          }
        }

        // 4. 主火焰层：柴床底心热核 + 持续上升收缩消散的主火团 + 颈缩脱离后凌空燃尽的独立火簇
        renderHeatField(4, 56, t, function () {
          // 紧贴木柴交汇处的炽热引燃底核（仅低矮贴柴，绝不向上拉成死柱）
          splatFlameBlob(CX + breeze * 0.6, 52.2, 11.2, 5.2, 1.45 * flick, breeze * 0.8, 44, 56);
          splatFlameBlob(CX - 5.0, 53.0, 6.8, 4.0, 0.92 * flick, -0.5, 46, 56);
          splatFlameBlob(CX + 5.2, 52.8, 6.6, 3.9, 0.90 * flick, 0.5, 46, 56);

          // 持续向上攀升、拉伸变窄、降温并最终彻底消散的主体火团
          for (var j = 0; j < parcels.length; j++) {
            p = parcels[j];
            var u = p.age / p.life;
            // 出生略胀 → 上升过程水平持续收细、纵向微拉长、热量平滑归零消散
            var grow = u < 0.14 ? (0.72 + 0.28 * (u / 0.14)) : 1;
            var shrinkW = Math.pow(Math.max(0, 1 - u), 0.95);
            var shrinkH = Math.pow(Math.max(0, 1 - u), 0.68);
            var rx = p.rx0 * grow * shrinkW;
            var ry = p.ry0 * grow * (0.90 + 0.38 * Math.sin(u * Math.PI)) * shrinkH;
            var heat = p.heat0 * Math.pow(Math.max(0, 1 - u), 1.12) * flick;
            var tilt = clamp(p.vx * 0.18 + breeze * 1.4 * u, -3.2, 3.2);
            splatFlameBlob(p.x, p.y, rx, ry, heat, tilt, 6, 56);
          }

          // 脱离主体的独立多像素火簇：颈缩分离后带着明亮金黄/橘红内核继续上扬并收缩熄灭
          for (var c = 0; c < clusters.length; c++) {
            p = clusters[c];
            var cu = p.age / p.life;
            // 前 22% 在主焰体内顺滑隆起，之后颈缩拉断、缩小并由金黄→橘红→朱红→暗红消散
            var cGrow = cu < 0.22 ? (0.45 + 0.55 * (cu / 0.22)) : 1;
            var cFade = Math.pow(Math.max(0, 1 - cu), 0.85);
            var crx = p.rx0 * cGrow * Math.pow(Math.max(0, 1 - cu), 0.90);
            var cry = p.ry0 * cGrow * (0.85 + 0.36 * Math.sin(cu * Math.PI)) * Math.pow(Math.max(0, 1 - cu), 0.70);
            var cheat = p.heat0 * cGrow * cFade;
            var ctilt = clamp(p.vx * 0.22, -3.6, 3.6);
            splatFlameBlob(p.x, p.y, crx, cry, cheat, ctilt, 3, 49);
          }
        });

        // 5. 前排交错劈柴与前排天然野石圈
        frame.over(front);

        // 6. 仅照亮面向火心的柴边与石棱（随火势柔和明暗）
        for (k = 0; k < litWood.length; k++) {
          var lw = litWood[k];
          px[lw.idx] = hex(mix(lw.base, '#ffcf70', lw.w * flick * 0.78));
        }
        for (k = 0; k < litStone.length; k++) {
          var ls = litStone[k];
          px[ls.idx] = hex(mix(ls.base, '#ffb863', ls.w * flick * 0.68));
        }

        // 7. 从前排劈柴缝隙冒出向上舔舐消散的前景小火苗
        renderHeatField(38, 57, t + 1.7, function () {
          for (var j = 0; j < frontLicks.length; j++) {
            p = frontLicks[j];
            var u = p.age / p.life;
            var rx = p.rx0 * Math.pow(Math.max(0, 1 - u), 0.90);
            var ry = p.ry0 * Math.pow(Math.max(0, 1 - u), 0.65);
            var heat = p.heat0 * Math.pow(Math.max(0, 1 - u), 1.05) * flick;
            splatFlameBlob(p.x, p.y, rx, ry, heat, clamp(p.vx * 0.16, -2.2, 2.2), 38, 57);
          }
        });

        // 8. 随暖风缓缓旋舞的火星
        for (k = 0; k < sparks.length; k++) {
          s = sparks[k];
          var u = s.age / s.life;
          if (u > 0.62 && Math.sin(t * 24 + s.ph) < -0.3) continue;
          frame.set(Math.round(s.x), Math.round(s.y), SPARK[Math.min(3, u * 4 | 0)]);
        }

        frame.draw(g);
      }

      return { update: update, draw: draw };
    }
  });
})(window.Holo);
