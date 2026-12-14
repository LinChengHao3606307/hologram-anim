/*!
 * pixel-fish-tank-deep-sea/scene.js —— 像素鱼缸 · 深海（192 × 108，30 帧/秒）
 * ==========================================================================
 * 画幅 16:9，在 1920 × 1080 的屏上正好整数放大 10 倍，逐像素对齐。
 *
 * 全息约束：纯黑就是无边深渊，什么都不铺。只画自带生物荧光的生命：脉动的
 * 发光水母、举着灯笼的鮟鱇鱼、列队巡游的灯笼鱼群、缓缓下沉的海雪、
 * 底部玄武岩尖脊与热液微泡，以及偶有现身的稀客（皇带鱼、发光大王乌贼）。
 * 远处还有一条格陵兰鲨常年极慢地横穿深渊。
 *
 * 远近层次：近处的水母、鮟鱇鱼明亮清晰；远处的生物像素颗粒更小、颜色更暗、
 * 透明度更低（globalAlpha），像隔着层层黑水看过去。体型过大的大王乌贼因此
 * 被缩小并放到远景，格陵兰鲨也以低透明度缓慢巡游，画面因此多一层纵深。
 *
 * 游速按深海生态习性区分（伏击与大型生物极慢，群游小鱼更活跃）：
 *   格陵兰鲨远景 (2.6，极慢横穿) < 大水母 (漂移 ~1.8 px/s，慢脉动)
 *   < 小水母 (~2.6，快脉动) < 鮟鱇鱼 (3.6~4.4，极慢悬停伏击)
 *   < 皇带鱼稀客 (5.0，丝带波浪缓游) < 大王乌贼稀客 (均速 ~7.4，间歇喷水推进)
 *   < 灯笼鱼群 (12~23，中层灵动巡游)
 * ==========================================================================
 */
(function (Holo) {
  'use strict';

  var W = 192, H = 108, CX = 96;
  var X_MIN = 8, X_MAX = 184;
  var TAU = Math.PI * 2;
  var clamp = Holo.util.clamp;
  var mix = Holo.util.mix;
  var TURN = 0.48;

  /* ================================ 独立 PNG 素材与五层景深背景 ================================ */

  var assets = Holo.createAssetLoader('pixel-fish-tank-deep-sea');

  // 五个景深距离的独立透明 PNG 背景层（125m / 64m / 27m / 8m / 1m）
  var BG_LAYERS = assets.layers([
    'backgrounds/layer-0-125m.png',
    'backgrounds/layer-1-64m.png',
    'backgrounds/layer-2-27m.png',
    'backgrounds/layer-3-8m.png',
    'backgrounds/layer-4-1m.png'
  ]);
  var BG_ALPHAS = [0.34, 0.50, 1.00, 0.86, 1.00];

  // 活体动态精灵：均直载独立 PNG 精灵图并逐列切片驱动尾鳍摆波、背/臀鳍起伏与胸鳍划水
  var ANGLER_LIVING = assets.livingSprite('sprites/anglerfish.png', 19, 11, {
    tail: { cols: 7, amp: 1.5, waveLen: 2.1, power: 1.25, swayX: 0.6 },
    dorsal: { x0: 5, x1: 14, yMax: 2, amp: 0.85, freq: 1.55, step: 0.26, swayX: 0.7 },
    pecFin: { x: 10, y: 7, len: 3, color: '#3d5c94', shade: '#24365e', hi: '#7fc4ff', freq: 1.85, baseAngle: 2.55, sweep: 0.78 },
    // 伏击呼吸时下颌以口角(x=11)为轴前张微动，无缝隙不断裂
    transform: function (x, y, phase, ampScale) {
      if (x >= 12 && y >= 7) {
        var jf = (x - 11) / 7;
        return [0, Math.round(Math.max(0, Math.sin(phase * 0.5)) * 1.25 * ampScale * jf)];
      }
      return null;
    }
  });
  var LANTERN_LIVING = assets.livingSprite('sprites/lanternfish.png', 15, 5, {
    tail: { cols: 5, amp: 1.05, waveLen: 1.6, power: 1.15 },
    dorsal: { x0: 7, x1: 11, yMax: 0, amp: 0.7, freq: 1.8, step: 0.35 },
    anal: { x0: 7, x1: 8, yMin: 4, amp: 0.7, freq: 1.8, step: 0.4 },
    pecFin: { x: 10, y: 3, len: 2, color: '#7d92aa', shade: '#303846', hi: '#d8eeff', freq: 2.2, baseAngle: 2.45, sweep: 0.78 }
  });
  var GREENLAND_LIVING = assets.livingSprite('sprites/greenland-shark.png', 62, 17, {
    tail: { cols: 20, amp: 2.4, waveLen: 2.6, power: 1.35, swayX: 0.9 },
    dorsal: { x0: 15, x1: 36, yMax: 4, amp: 1.0, freq: 1.2, step: 0.2, swayX: 1.0 },
    anal: { x0: 21, x1: 29, yMin: 12, amp: 0.9, freq: 1.2, step: 0.25, swayX: 0.8 },
    pectoral: { x0: 39, x1: 48, y0: 13, y1: 16, dx: 2.3, dy: 1.3, freq: 1.15, phaseOff: 0.7 }
  });
  var WHALE_LIVING = assets.livingSprite('sprites/sperm-whale.png', 64, 20, {
    tail: { cols: 22, amp: 2.8, waveLen: 2.5, power: 1.35, swayX: 0.7 },
    dorsal: { x0: 21, x1: 28, yMax: 4, amp: 0.5, freq: 1.0, step: 0.25 },
    pectoral: { x0: 34, x1: 43, y0: 15, y1: 19, dx: 2.0, dy: 1.1, freq: 1.05, phaseOff: 0.6 }
  });
  var SUB_SPRITE = assets.sprite('sprites/submarine.png', 32, 14);
  var SQUID_IMG = assets.image('sprites/giant-squid.png');
  var SQUID_W = 48, SQUID_H = 15;

  /* ============================== 深渊海床基线、动态宝箱旗带、管虫与海鞭 ============================== */

  // 深渊玄武岩海床轮廓曲线：供宝箱、巨型管虫、发光海鞭与五层背景 PNG 精确贴合
  function surf(x) {
    return 98 + Math.sin(x * 0.045) * 1.4 + Math.cos(x * 0.11) * 0.9;
  }

  /** 沉船主桅残帆飘带与沉船旁敞开的发光宝箱（动态微光闪烁）。 */
  function drawWreckAndChestDynamic(g, t) {
    // 1. 沉船主桅挂着的破旧海苔旗带随水流轻拂
    var mx = 83, my = 72;
    for (var k = 0; k < 9; k++) {
      var sw = Math.round(Math.sin(t * 2.2 - k * 0.55) * (0.4 + k * 0.22));
      g.fillStyle = k > 6 ? '#3a666b' : (k % 2 === 0 ? '#4e8a8a' : '#2e595e');
      g.fillRect(mx - 1 - k, my + sw, 1, k < 5 ? 2 : 1);
    }

    // 2. 沉船船尾旁敞开的宝箱（稳坐海床 x=109..121, y=91..99）
    var cx = 109, cy = Math.round(surf(115)) - 6;
    // 敞开的拱形箱盖（向后微掀）
    g.fillStyle = '#5c361e';
    g.fillRect(cx + 1, cy - 3, 10, 3);
    g.fillStyle = '#8c542e';
    g.fillRect(cx + 2, cy - 3, 8, 1);
    g.fillStyle = '#c49234'; // 铜扣包边
    g.fillRect(cx + 1, cy - 3, 1, 3);
    g.fillRect(cx + 10, cy - 3, 1, 3);
    g.fillRect(cx + 5, cy - 3, 2, 1);

    // 满满溢出的金币堆与宝石
    g.fillStyle = '#d98f12';
    g.fillRect(cx + 2, cy, 8, 2);
    g.fillStyle = '#ffd638';
    g.fillRect(cx + 2, cy - 1, 8, 2);
    g.fillStyle = '#fff5b0';
    g.fillRect(cx + 4, cy - 1, 4, 1);
    // 红宝石与祖母绿点缀
    g.fillStyle = '#ff3868';
    g.fillRect(cx + 3, cy, 1, 1);
    g.fillStyle = '#36f59e';
    g.fillRect(cx + 8, cy, 1, 1);
    // 散落箱旁的几枚金币
    g.fillStyle = '#ffd238';
    g.fillRect(cx - 2, cy + 5, 1, 1);
    g.fillRect(cx + 13, cy + 5, 2, 1);

    // 宝箱下箱体（深红木 + 铜带锁扣）
    g.fillStyle = '#4a2a16';
    g.fillRect(cx, cy + 1, 12, 6);
    g.fillStyle = '#734424';
    g.fillRect(cx + 1, cy + 2, 10, 4);
    g.fillStyle = '#c49234';
    g.fillRect(cx, cy + 1, 1, 6);
    g.fillRect(cx + 11, cy + 1, 1, 6);
    g.fillRect(cx, cy + 1, 12, 1);
    g.fillStyle = '#ffe46b';
    g.fillRect(cx + 5, cy + 2, 2, 2); // 铜锁扣

    // 金币与宝石周期性星芒闪光
    var glintSlot = Math.floor(t * 2.6) % 5;
    if ((Math.floor(t * 5.2) & 1) === 0) {
      var glints = [[cx + 3, cy - 1], [cx + 6, cy - 1], [cx + 8, cy], [cx + 5, cy + 2], [cx + 13, cy + 5]];
      var gp = glints[glintSlot];
      g.fillStyle = '#ffffff';
      g.fillRect(gp[0], gp[1], 1, 1);
    }
  }

  // 巨型深海热液管虫群落（Riftia pachyptila）：
  // 疏密有致地分布在 64m / 27m / 8m / 1m 四层热液烟囱脚下、沉船旁与玄武岩裂隙间，
  // 既让黑烟囱、枕状岩、裂隙火山完整透气，又让象牙白节段管身与鲜红鳃羽随上升流呼吸摇曳。
  var TUBEWORM_COLONIES = [
    // 64m 远中景管虫簇（附着在远烟囱与右断崖脚）
    { z: 1, alpha: 0.48, yOff: -4, cx: 46, thick: 1, worms: [
      { ox: -2, h: 8,  lean: -0.22, ph: 0.3 }, { ox: 0, h: 11, lean: -0.04, ph: 1.5 },
      { ox: 2,  h: 9,  lean: 0.16,  ph: 2.8 }
    ]},
    { z: 1, alpha: 0.48, yOff: -4, cx: 158, thick: 1, worms: [
      { ox: -2, h: 9,  lean: -0.18, ph: 0.9 }, { ox: 0, h: 12, lean: 0.04,  ph: 2.2 },
      { ox: 2,  h: 8,  lean: 0.22,  ph: 3.7 }
    ]},
    // 27m 主景巨型管虫群（依偎左黑烟囱右侧裙边与右火山裂隙热液口）
    { z: 2, alpha: 0.92, yOff: -1, cx: 40, thick: 2, worms: [
      { ox: -4, h: 10, lean: -0.28, ph: 0.4 }, { ox: -2, h: 14, lean: -0.12, ph: 1.6 },
      { ox: 0,  h: 16, lean: 0.02,  ph: 2.9 }, { ox: 3,  h: 13, lean: 0.18,  ph: 4.1 },
      { ox: 5,  h: 9,  lean: 0.32,  ph: 5.3 }
    ]},
    { z: 2, alpha: 0.92, yOff: -1, cx: 135, thick: 2, worms: [
      { ox: -5, h: 10, lean: -0.30, ph: 0.7 }, { ox: -2, h: 14, lean: -0.14, ph: 1.9 },
      { ox: 0,  h: 17, lean: -0.02, ph: 3.2 }, { ox: 3,  h: 14, lean: 0.14,  ph: 4.5 },
      { ox: 5,  h: 10, lean: 0.28,  ph: 5.7 }
    ]},
    // 8m 近中景小丛管虫（点缀在沉船船首左前与宝箱右侧，不挡沉船与枕状岩）
    { z: 3, alpha: 0.94, yOff: 0, cx: 59, thick: 1, worms: [
      { ox: -2, h: 9,  lean: -0.22, ph: 1.2 }, { ox: 0, h: 12, lean: -0.04, ph: 2.5 },
      { ox: 2,  h: 10, lean: 0.16,  ph: 3.8 }
    ]},
    { z: 3, alpha: 0.94, yOff: 0, cx: 126, thick: 1, worms: [
      { ox: -2, h: 9,  lean: -0.20, ph: 1.1 }, { ox: 0, h: 13, lean: 0.02,  ph: 2.7 },
      { ox: 2,  h: 10, lean: 0.20,  ph: 4.3 }
    ]},
    // 1m 前景特写巨型管虫簇（贴近镜头的左右玄武岩崖脚）
    { z: 4, alpha: 1.00, yOff: 1, cx: 17, thick: 2, worms: [
      { ox: -4, h: 10, lean: -0.24, ph: 0.8 }, { ox: -1, h: 15, lean: -0.08, ph: 2.2 },
      { ox: 2,  h: 13, lean: 0.10,  ph: 3.6 }, { ox: 4,  h: 9,  lean: 0.26,  ph: 5.1 }
    ]},
    { z: 4, alpha: 1.00, yOff: 1, cx: 173, thick: 2, worms: [
      { ox: -4, h: 11, lean: -0.26, ph: 1.3 }, { ox: -1, h: 15, lean: -0.08, ph: 2.8 },
      { ox: 2,  h: 17, lean: 0.08,  ph: 4.2 }, { ox: 5,  h: 12, lean: 0.24,  ph: 5.5 }
    ]}
  ];

  // 深海发光海鞭（分布在 125m / 64m / 8m 层，保证五个景深层皆有景物）
  var SEAWHIPS = [
    { z: 0, alpha: 0.34, yOff: -8, x: 78,  h: 11, ph: 0.5, c: ['#203666', '#4576b8'] },
    { z: 0, alpha: 0.34, yOff: -8, x: 116, h: 10, ph: 2.1, c: ['#382466', '#724eb8'] },
    { z: 1, alpha: 0.50, yOff: -5, x: 66,  h: 13, ph: 1.2, c: ['#1f507a', '#48b8ff'] },
    { z: 1, alpha: 0.50, yOff: -5, x: 124, h: 12, ph: 2.9, c: ['#4c287a', '#b66eff'] },
    { z: 3, alpha: 0.88, yOff: -1, x: 86,  h: 14, ph: 0.8, c: ['#1e6f94', '#54f2ff'] },
    { z: 3, alpha: 0.88, yOff: -1, x: 106, h: 13, ph: 2.4, c: ['#6e288c', '#ff70e8'] }
  ];

  function drawTubewormsAt(g, z, t) {
    for (var ci = 0; ci < TUBEWORM_COLONIES.length; ci++) {
      var col = TUBEWORM_COLONIES[ci];
      if (col.z !== z) continue;
      var base = Math.round(surf(col.cx)) + col.yOff;
      g.globalAlpha = col.alpha;
      for (var wi = 0; wi < col.worms.length; wi++) {
        var w = col.worms[wi];
        var tubeH = w.h - 2;
        var tipX = col.cx + w.ox, tipY = base - tubeH;
        // 1. 略微弯曲扇散的象牙白节段管身（带深色几丁质环纹）
        for (var j = 0; j <= tubeH; j++) {
          var f = j / Math.max(1, tubeH);
          var bend = w.lean * j * (0.65 + 0.55 * f);
          var sway = Math.sin(t * 1.15 + w.ph + j * 0.16) * f * f * 0.9;
          var sx = Math.round(col.cx + w.ox + bend + sway);
          var sy = base - j;
          if (j === tubeH) { tipX = sx; tipY = sy; }
          var ring = (j > 0 && j % 3 === 0);
          if (col.thick >= 2 && f < 0.85) {
            g.fillStyle = ring ? '#7a8ca3' : '#cfdced';
            g.fillRect(sx, sy, 1, 1);
            g.fillStyle = ring ? '#415066' : '#7b8fa8';
            g.fillRect(sx + 1, sy, 1, 1);
          } else {
            g.fillStyle = ring ? '#6a7c94' : '#bccde0';
            g.fillRect(sx, sy, 1, 1);
          }
        }
        // 管口浅白翻领
        g.fillStyle = '#e8f2fc';
        g.fillRect(tipX, tipY, col.thick >= 2 ? 2 : 1, 1);

        // 2. 鲜红羽毛状鳃羽冠（缓慢呼吸舒展，偶尔短促缩回管内再绽放）
        var cycle = Math.sin(t * 0.42 + w.ph * 1.7);
        var bloom = cycle < -0.82 ? 0.35 : 1.0;
        var pSway = Math.round(Math.sin(t * 2.1 + w.ph) * 0.85);
        var px = tipX + pSway;
        var py = tipY - 1;
        g.fillStyle = '#d41538';
        g.fillRect(px, py, col.thick >= 2 ? 2 : 1, 1);
        if (bloom > 0.6) {
          g.fillStyle = '#ff385c';
          g.fillRect(px, py - 1, col.thick >= 2 ? 2 : 1, 1);
          if (col.thick >= 2) {
            g.fillRect(px - 1, py - 1, 1, 1);
            g.fillRect(px + 2, py - 1, 1, 1);
            g.fillStyle = '#ff9eb5';
            g.fillRect(px, py - 2, 2, 1);
          } else {
            g.fillStyle = '#ff9eb5';
            g.fillRect(px, py - 2, 1, 1);
          }
        }
      }
      g.globalAlpha = 1;
    }
  }

  function drawSeawhipsAt(g, z, t) {
    for (var i = 0; i < SEAWHIPS.length; i++) {
      var s = SEAWHIPS[i];
      if (s.z !== z) continue;
      var base = Math.round(surf(s.x)) + s.yOff;
      g.globalAlpha = s.alpha;
      for (var j = 0; j < s.h; j++) {
        var f = j / s.h;
        var sx = Math.round(s.x + Math.sin(t * 1.3 + s.ph - j * 0.28) * f * f * 3.0);
        var sy = base - j;
        var tipPulse = j >= s.h - 2 && Math.sin(t * 3.2 + s.ph) > 0.2;
        g.fillStyle = tipPulse ? '#e8ffff' : (f > 0.6 ? s.c[1] : s.c[0]);
        g.fillRect(sx, sy, 1, 1);
      }
      g.globalAlpha = 1;
    }
  }

  /* ============================== 发光水母 ============================== */

  function makeJelly(rng, x, y, r, pal, depth) {
    var rate = r >= 7 ? rng.range(1.25, 1.5) : rng.range(1.85, 2.25);
    var drift = r >= 7 ? 2.1 : 2.8;
    return {
      x: x, y: y, r: r, pal: pal,
      depth: depth || Holo.pickDepth(rng),
      vx: rng.sign() * rng.range(drift * 0.7, drift), vy: 0,
      drift: drift,
      phase: rng() * TAU,
      rate: rate,
      sway: rng() * TAU,
      alpha: 1
    };
  }

  function updateJelly(j, dt, t, rng) {
    var d = j.depth;
    // 水母伞盖收缩频率与触手波动严格按景深速度线性缩放（无固定下限）
    j.phase += dt * j.rate * d.speed;
    var beat = Math.sin(j.phase);
    var thrust = beat > 0.25 ? (beat - 0.25) * (j.r >= 7 ? 7.2 : 9.2) : -1.7;
    j.vy += (thrust - j.vy * 2.2) * dt;
    j.y -= j.vy * d.speed * dt;
    j.x += (j.vx + Math.sin(j.phase * 0.38 + j.sway) * 1.1) * d.speed * dt;

    if (j.y < 14) { j.y = 14; j.vy = -1.1; }
    if (j.y > 68) { j.y = 68; j.vy = 2.4; }

    var sw = (j.r * 2 + 4) * d.scale;
    if ((j.vx > 0 && j.x - sw * 0.5 > W + 6) || (j.vx < 0 && j.x + sw * 0.5 < -6)) {
      j.depth = Holo.pickDepth(rng);
      var nd = j.depth;
      var dir = rng.sign();
      var nsw = (j.r * 2 + 4) * nd.scale;
      j.vx = dir * rng.range(j.drift * 0.7, j.drift);
      j.x = dir > 0 ? -nsw * 0.5 - 4 : W + nsw * 0.5 + 4;
      j.y = rng.range(16, 56);
    }
  }

  function drawJellyCore(g, j, cx, cy, t) {
    var beat = Math.sin(j.phase);
    var rx = j.r * (1 - 0.21 * beat);
    var ry = j.r * (0.70 + 0.22 * beat);
    var pulse = (((j.phase * 0.42 + j.sway) % 1) + 1) % 1;

    var irx = Math.ceil(rx), iry = Math.ceil(ry);
    for (var dy = -iry; dy <= 1; dy++) {
      for (var dx = -irx; dx <= irx; dx++) {
        var nx = dx / rx, ny = dy / ry;
        var d2 = nx * nx + ny * ny;
        if (d2 > 1) continue;
        var v = (dy + ry) / (ry + 1);
        var wave = Math.max(0, 1 - Math.abs(v - pulse) * 4);
        if (d2 > 0.62 || dy >= 0) {
          g.fillStyle = wave > 0.45 ? j.pal[2] : (d2 > 0.8 ? j.pal[1] : j.pal[0]);
        } else if (((dx + dy) & 1) === 0 && (dy < -1 || wave > 0.5)) {
          g.fillStyle = wave > 0.5 ? j.pal[1] : j.pal[0];
        } else {
          continue;
        }
        g.fillRect(cx + dx, cy + dy, 1, 1);
      }
    }

    var tentacles = j.r >= 7 ? 5 : 4;
    var len = j.r * 2 + 5;
    for (var k = 0; k < tentacles; k++) {
      var u = (k / (tentacles - 1)) * 2 - 1;
      var ox = u * (rx - 1);
      var tlen = Math.round(len * (k % 2 === 0 ? 1 : 0.78));
      for (var i = 1; i <= tlen; i++) {
        var f = i / tlen;
        // 触手波纹相位改由 j.phase 驱动，确保与游速/景深严格线性同步
        var sw = Math.sin(j.phase * 1.65 + j.sway + k * 1.1 - i * 0.34) * (1.4 + f * 3.0);
        var tx = Math.round(cx + ox + sw);
        var ty = cy + 1 + i;
        var twave = Math.max(0, 1 - Math.abs(f - pulse) * 3.5);
        if (f > 0.72 && (i & 1)) continue;
        g.fillStyle = twave > 0.55 ? j.pal[2] : (f < 0.45 ? j.pal[1] : j.pal[0]);
        g.fillRect(tx, ty, 1, 1);
      }
    }
  }

  function drawJelly(g, j, t) {
    if (j.straight) {
      g.globalAlpha = j.alpha == null ? 1 : j.alpha;
      drawJellyCore(g, j, Math.round(j.x), Math.round(j.y), t);
      g.globalAlpha = 1;
      return;
    }
    var d = j.depth || Holo.DEPTH_LAYERS[4];
    var bw = j.r * 2 + 10, bh = j.r * 3 + 12;
    var left = j.x - (bw * 0.5) * d.scale;
    var top = j.y - (j.r + 3) * d.scale;
    var fade = Holo.edgeFade(left, bw * d.scale, W, 24);
    Holo.drawScaledLayer(g, left, top, bw, bh, 2, d.scale, d.alpha * fade, function (ctx, ox, oy) {
      drawJellyCore(ctx, j, Math.round(ox + bw * 0.5), Math.round(oy + j.r + 3), t);
    });
  }

  /* ================================ 鮟鱇鱼 ================================ */

  function makeAngler(rng, x, y, speed, yMin, yMax, depth) {
    return {
      x: x, y: y, dir: rng.sign(), speed: speed,
      depth: depth || Holo.pickDepth(rng),
      yMin: yMin, yMax: yMax,
      phase: rng() * TAU, bob: rng() * TAU,
      targetY: y, targetT: rng.range(3, 6),
      turnT: rng.range(12, 24), turn: 0, turned: false
    };
  }

  function updateAngler(a, dt, rng) {
    var d = a.depth;
    var sw = ANGLER_LIVING.w * d.scale;
    a.targetT -= dt;
    if (a.targetT <= 0) {
      a.targetT = rng.range(3.5, 7);
      a.targetY = rng.range(a.yMin, a.yMax);
    }
    a.y += (a.targetY - a.y) * Math.min(1, dt * 0.6 * d.speed);

    if (a.turn <= 0) {
      a.turnT -= dt;
      if (a.turnT <= 0 && a.x > 30 && a.x + sw < W - 30) {
        a.turn = TURN;
        a.turnT = rng.range(14, 26);
      }
    }

    var v = a.speed * d.speed;
    if (a.turn > 0) {
      a.turn -= dt;
      var p = 1 - Math.max(0, a.turn) / TURN;
      if (p >= 0.5 && !a.turned) { a.turned = true; a.dir = -a.dir; }
      v *= 1 - 2 * p;
    } else {
      a.turned = false;
    }
    a.x += a.dir * v * dt;
    // 深海鮟鱇鱼初始准线 waveK=0.95，波动频率严格与瞬时游速 |v| 成正比
    a.phase += dt * Math.abs(v) * 0.95;

    // 游出画幅渐隐消失后，重抽新的 1m~125m 固定景深层入场
    if ((a.dir > 0 && a.x > W + 6) || (a.dir < 0 && a.x + sw < -6)) {
      a.depth = Holo.pickDepth(rng);
      a.dir = rng.sign();
      var nsw = ANGLER_LIVING.w * a.depth.scale;
      a.x = a.dir > 0 ? -nsw - 4 : W + 4;
      a.y = rng.range(a.yMin, a.yMax);
      a.targetY = a.y;
      a.turn = 0;
      a.turned = false;
      a.turnT = rng.range(12, 24);
    }
  }

  function drawAnglerCore(g, a, ox, oy, sx, t) {
    ANGLER_LIVING.draw(g, ox, oy, {
      flipX: a.dir < 0,
      scaleX: sx,
      phase: a.phase,
      straight: !!a.straight
    });
    if (sx < 0.85) return;

    var w = ANGLER_LIVING.w;
    function at(xi, yi) {
      return [Math.round(ox + (a.dir > 0 ? xi : w - 1 - xi)), Math.round(oy + yi)];
    }
    var swayX = a.straight ? 0 : Math.sin(a.phase * 0.72 + a.bob) * 1.7;
    var swayY = a.straight ? 0 : Math.cos(a.phase * 0.55 + a.bob) * 0.9;
    g.fillStyle = '#7fc4ff';
    for (var seg = 1; seg <= 4; seg++) {
      var sf = seg / 4;
      var rp = at(10 + seg + swayX * sf * sf * 0.65, -seg + swayY * sf * sf * 0.5);
      g.fillRect(rp[0], rp[1], 1, 1);
    }

    var bulb = at(15 + swayX, -4 + swayY);
    var glow = 0.55 + 0.45 * Math.sin(t * 4.4 + a.bob);
    g.fillStyle = mix('#2a1800', '#ff9e24', glow * 0.65);
    g.fillRect(bulb[0] - 2, bulb[1], 1, 1);
    g.fillRect(bulb[0] + 2, bulb[1], 1, 1);
    g.fillRect(bulb[0], bulb[1] - 2, 1, 1);
    g.fillRect(bulb[0], bulb[1] + 2, 1, 1);
    g.fillStyle = mix('#ff9e24', '#fff5b8', glow);
    g.fillRect(bulb[0] - 1, bulb[1] - 1, 3, 3);
    g.fillStyle = '#ffffff';
    g.fillRect(bulb[0], bulb[1], 1, 1);
  }

  function drawAngler(g, a, t) {
    var d = a.depth || Holo.DEPTH_LAYERS[4];
    var sx = 1;
    if (a.turn > 0) {
      var p = 1 - Math.max(0, a.turn) / TURN;
      sx = Math.max(0.14, Math.abs(Math.cos(p * Math.PI)));
    }
    var y = a.y + (a.straight ? 0 : Math.sin(a.phase * 0.30 + a.bob) * 1.1 * d.scale);
    if (a.straight) {
      drawAnglerCore(g, a, a.x, y, sx, t);
      return;
    }
    var fade = Holo.edgeFade(a.x, ANGLER_LIVING.w * d.scale, W, 24);
    Holo.drawScaledLayer(g, a.x, y, ANGLER_LIVING.w, ANGLER_LIVING.h, 8, d.scale, d.alpha * fade, function (ctx, ox, oy) {
      drawAnglerCore(ctx, a, ox, oy, sx, t);
    });
  }

  /* ============================ 格陵兰鲨（五层任意景深巡游） ============================ */

  function makeGreenland(rng, depth) {
    var d = depth || Holo.pickDepth(rng);
    var dir = rng.sign();
    var sw = 62 * d.scale;
    return {
      x: dir > 0 ? rng.range(-sw - 12, -sw - 4) : rng.range(W + 4, W + 20),
      y: rng.range(16, 46),
      dir: dir,
      depth: d,
      speed: 4.2 * rng.range(0.9, 1.1),
      alpha: 1,
      phase: rng() * TAU,
      bob: rng() * TAU,
      targetY: rng.range(16, 46),
      targetT: rng.range(6, 12)
    };
  }

  function updateGreenland(s, dt, rng) {
    var d = s.depth;
    var sw = 62 * d.scale;
    s.y += (s.targetY - s.y) * Math.min(1, dt * 0.22 * d.speed);
    s.targetT -= dt;
    if (s.targetT <= 0) {
      s.targetT = rng.range(8, 16);
      s.targetY = rng.range(14, 46);
    }
    var sv = s.speed * d.speed;
    s.x += s.dir * sv * dt;
    // 格陵兰鲨：巨型古鲨初始准线极缓（waveK=0.32），缓慢大尾摆即稳步推进
    s.phase += dt * sv * 0.32;

    // 完全游出边界渐隐后，重抽新的 1m~125m 固定景深层再入场
    if ((s.dir > 0 && s.x > W + 8) || (s.dir < 0 && s.x + sw < -8)) {
      s.depth = Holo.pickDepth(rng);
      s.dir = rng.sign();
      var nsw = 62 * s.depth.scale;
      s.x = s.dir > 0 ? -nsw - 6 : W + 6;
      s.y = rng.range(14, 44);
      s.targetY = s.y;
    }
  }

  function drawGreenland(g, s, t) {
    var d = s.depth || Holo.DEPTH_LAYERS[1];
    var y = s.y + (s.straight ? 0 : Math.sin(s.phase * 0.42 + s.bob) * 1.4 * d.scale);
    if (s.straight) {
      g.globalAlpha = s.alpha == null ? 1 : s.alpha;
      GREENLAND_LIVING.draw(g, s.x, y, { flipX: s.dir < 0, phase: s.phase, straight: true });
      g.globalAlpha = 1;
      return;
    }
    var fade = Holo.edgeFade(s.x, 62 * d.scale, W, 26);
    Holo.drawScaledLayer(g, s.x, y, 62, 17, 5, d.scale, d.alpha * fade, function (ctx, ox, oy) {
      GREENLAND_LIVING.draw(ctx, ox, oy, {
        flipX: s.dir < 0,
        phase: s.phase
      });
    });
  }

  /* ============================== 灯笼鱼群 ============================== */

  function makeSchool(rng, n, depth) {
    var d = depth || Holo.pickDepth(rng);
    var s = {
      depth: d,
      tx: CX, ty: 44, timer: 0,
      lx: CX, ly: 44, lvx: 0, lvy: 0,
      passT: rng.range(12, 22),
      exitDir: 0,
      fish: []
    };
    for (var i = 0; i < n; i++) {
      s.fish.push({
        x: CX + rng.range(-16, 16) * d.scale, y: 44 + rng.range(-7, 7) * d.scale,
        vx: rng.range(-5, 5) * d.speed, vy: 0,
        ox: rng.range(-15, 15), oy: rng.range(-6, 6), phase: rng() * TAU
      });
    }
    return s;
  }

  function updateSchool(s, dt, rng) {
    var d = s.depth;
    if (s.exitDir === 0) {
      s.passT -= dt;
      if (s.passT <= 0) {
        s.exitDir = rng.sign();
        s.tx = s.exitDir > 0 ? W + 34 : -34;
        s.ty = clamp(s.ly + rng.range(-10, 10), 22, 66);
      } else {
        s.timer -= dt;
        if (s.timer <= 0) {
          s.timer = rng.range(1.8, 3.6);
          var a = rng() * TAU, r = Math.sqrt(rng());
          s.tx = clamp(CX + Math.cos(a) * r * 66, 26, W - 26);
          s.ty = clamp(44 + Math.sin(a) * r * 16, 22, 66);
        }
      }
    }

    var leadMax = 16 * d.speed;
    s.lvx += (s.tx - s.lx) * dt * 4.2 * d.speed - s.lvx * dt * 1.1;
    s.lvy += (s.ty - s.ly) * dt * 4.2 * d.speed - s.lvy * dt * 1.1;
    var lv = Math.hypot(s.lvx, s.lvy);
    if (lv > leadMax) { s.lvx *= leadMax / lv; s.lvy *= leadMax / lv; }
    s.lx += s.lvx * dt;
    s.ly += s.lvy * dt;

    var maxV = 23 * d.speed;
    var minV = 7 * d.speed;
    var sep2 = 32 * d.scale * d.scale;
    var fs = s.fish, allOut = true;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      var ax = (s.lx + f.ox * d.scale - f.x) * 5 * d.speed;
      var ay = (s.ly + f.oy * d.scale - f.y) * 5 * d.speed;
      for (var j = 0; j < fs.length; j++) {
        if (j === i) continue;
        var o = fs[j], dx = f.x - o.x, dy = f.y - o.y, d2 = dx * dx + dy * dy;
        if (d2 < sep2 && d2 > 0.01) {
          var push = (sep2 - d2) / sep2 * 115 * d.scale * d.speed / d2;
          ax += dx * push;
          ay += dy * push;
        }
      }
      f.vx += ax * dt;
      f.vy += ay * dt;
      var spv = Math.hypot(f.vx, f.vy);
      if (spv > maxV) { f.vx *= maxV / spv; f.vy *= maxV / spv; spv = maxV; }
      else if (spv < minV && spv > 0.01) { f.vx *= minV / spv; f.vy *= minV / spv; spv = minV; }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      // 小型群游灯笼鱼初始准线高（waveK=0.92），波动频率严格与限速后的实际游速 spv 成正比
      f.phase += dt * spv * 0.92;
      if (s.exitDir > 0 ? f.x < W + 16 : f.x > -16) allOut = false;
    }

    // 整群游出边界渐隐后，重抽新的 1m~125m 固定景深层再整群淡入
    if (s.exitDir !== 0 && allOut) {
      s.depth = Holo.pickDepth(rng);
      var nd = s.depth;
      var enterFrom = rng.sign();
      var sx0 = enterFrom > 0 ? -18 : W + 18;
      var sy0 = rng.range(24, 62);
      s.lx = sx0; s.ly = sy0;
      s.lvx = enterFrom * 11 * nd.speed; s.lvy = 0;
      s.tx = clamp(CX + rng.range(-40, 40), 34, W - 34);
      s.ty = sy0;
      s.exitDir = 0;
      s.passT = rng.range(12, 22);
      s.timer = rng.range(2.0, 3.6);
      for (i = 0; i < fs.length; i++) {
        fs[i].x = sx0 + fs[i].ox * nd.scale * 0.8;
        fs[i].y = sy0 + fs[i].oy * nd.scale * 0.8;
        fs[i].vx = enterFrom * 10 * nd.speed;
        fs[i].vy = 0;
      }
    }
  }

  /* ==================== 深海抹香鲸与深海科研潜水艇 ==================== */

  function makeSpermWhale(rng, depth, startX) {
    var d = depth || Holo.pickDepth(rng);
    var dir = startX != null ? 1 : rng.sign();
    var sw = 64 * d.scale;
    return {
      x: startX != null ? startX : (dir > 0 ? -sw - 10 : W + 10),
      y: rng.range(12, 34),
      dir: dir,
      depth: d,
      speed: 6.4 * rng.range(0.92, 1.08),
      phase: rng() * TAU,
      bob: rng() * TAU,
      wait: 0
    };
  }

  function updateSpermWhale(w, dt, rng) {
    if (w.wait > 0) {
      w.wait -= dt;
      return;
    }
    var d = w.depth;
    var sw = 64 * d.scale;
    var wv = w.speed * d.speed;
    w.x += w.dir * wv * dt;
    // 抹香鲸：巨鲸初始准线极慢（waveK=0.24，每摆一下大尾叶即可推进约 26px），随便慢摆几下就有稳健速度
    w.phase += dt * wv * 0.24;
    if ((w.dir > 0 && w.x > W + 10) || (w.dir < 0 && w.x + sw < -10)) {
      w.depth = Holo.pickDepth(rng);
      w.dir = rng.sign();
      var nsw = 64 * w.depth.scale;
      w.x = w.dir > 0 ? -nsw - 8 : W + 8;
      w.y = rng.range(10, 36);
      w.wait = rng.range(8, 16);
    }
  }

  function drawSpermWhale(g, w, t) {
    if (w.wait > 0 && !w.straight) return;
    var d = w.depth || Holo.DEPTH_LAYERS[2];
    var y = w.y + (w.straight ? 0 : Math.sin(w.phase * 0.48 + w.bob) * 1.6 * d.scale);
    if (w.straight) {
      WHALE_LIVING.draw(g, w.x, y, { flipX: w.dir < 0, phase: w.phase, straight: true });
      return;
    }
    var fade = Holo.edgeFade(w.x, 64 * d.scale, W, 26);
    Holo.drawScaledLayer(g, w.x, y, 64, 20, 7, d.scale, d.alpha * fade, function (ctx, ox, oy) {
      WHALE_LIVING.draw(ctx, ox, oy, {
        flipX: w.dir < 0,
        phase: w.phase
      });
    });
  }

  function makeSubmarine(rng, depth, startX) {
    var d = depth || Holo.pickDepth(rng);
    var dir = startX != null ? -1 : rng.sign();
    var sw = 32 * d.scale;
    return {
      x: startX != null ? startX : (dir > 0 ? -sw - 12 : W + 12),
      y: rng.range(36, 64),
      dir: dir,
      depth: d,
      speed: 5.4 * rng.range(0.92, 1.08),
      phase: rng() * TAU,
      bob: rng() * TAU,
      wait: 0
    };
  }

  function updateSubmarine(sub, dt, rng) {
    if (sub.wait > 0) {
      sub.wait -= dt;
      return;
    }
    var d = sub.depth;
    var sw = 32 * d.scale;
    var subv = sub.speed * d.speed;
    sub.x += sub.dir * subv * dt;
    // 螺旋桨转速与尾流气泡节奏严格与航速 subv 成正比
    sub.phase += dt * subv * 2.4;
    if ((sub.dir > 0 && sub.x > W + 16) || (sub.dir < 0 && sub.x + sw < -16)) {
      sub.depth = Holo.pickDepth(rng);
      sub.dir = rng.sign();
      var nsw = 32 * sub.depth.scale;
      sub.x = sub.dir > 0 ? -nsw - 12 : W + 12;
      sub.y = rng.range(32, 66);
      sub.wait = rng.range(7, 15);
    }
  }

  function drawSubmarineCore(g, sub, ox, oy, t) {
    // 1. 从青蓝玻璃舱鼻端直接向前方漆黑深海投射的柔和锥形探照灯光束
    var beamLen = 26;
    var lx = sub.dir > 0 ? ox + 25 : ox + 6;
    var ly = oy + 8;
    for (var bx = 0; bx <= beamLen; bx++) {
      var f = bx / beamLen;
      var halfH = Math.round(1.2 + f * 5.6);
      var a = (1 - f) * (1 - f) * 0.28;
      if (a < 0.015) continue;
      g.fillStyle = 'rgba(155, 242, 255, ' + a.toFixed(3) + ')';
      g.fillRect(Math.round(lx + sub.dir * bx), Math.round(ly - halfH), 1, halfH * 2 + 1);
    }
    // 2. 潜艇本体
    SUB_SPRITE.draw(g, ox, oy, { flipX: sub.dir < 0 });
    // 3. 指挥塔顶闪烁警示红灯
    if (Math.sin(t * 5.5 + sub.bob) > 0.1) {
      var rx = sub.dir > 0 ? ox + 15 : ox + 16;
      g.fillStyle = '#ff3858';
      g.fillRect(rx, oy - 1, 1, 1);
      g.fillStyle = '#ffd6dc';
      g.fillRect(rx, oy, 1, 1);
    }
    // 4. 尾部旋转黄铜螺旋桨 + 尾流微泡（频率由 sub.phase 驱动，严格随航速线性缩放）
    var sp = sub.phase || 0;
    var px = sub.dir > 0 ? ox - 1 : ox + 32;
    var spin = Math.floor(sp * 1.1) & 1;
    g.fillStyle = '#ffd64d';
    g.fillRect(px, oy + 7, 1, 1);
    g.fillStyle = '#c97b14';
    g.fillRect(px, oy + (spin ? 5 : 6), 1, 1);
    g.fillRect(px, oy + (spin ? 9 : 8), 1, 1);
    // 尾流 3 颗细小螺旋桨气泡
    for (var b = 1; b <= 3; b++) {
      var bx2 = px - sub.dir * (2 + b * 2 + (Math.floor(sp * 0.7 + b) & 1));
      var by2 = oy + 7 + Math.round(Math.sin(sp * 0.5 + b * 1.7) * 1.1) - (b === 3 ? 1 : 0);
      g.fillStyle = b === 1 ? '#d8faff' : '#64d8f5';
      g.fillRect(bx2, by2, 1, 1);
    }
  }

  function drawSubmarine(g, sub, t) {
    if (sub.wait > 0 && !sub.straight) return;
    var d = sub.depth || Holo.DEPTH_LAYERS[3];
    var y = sub.y + (sub.straight ? 0 : Math.sin((sub.phase || 0) * 0.085 + sub.bob) * 1.2 * d.scale);
    if (sub.straight) {
      drawSubmarineCore(g, sub, sub.x, y, t);
      return;
    }
    var fade = Holo.edgeFade(sub.x, 32 * d.scale, W, 24);
    Holo.drawScaledLayer(g, sub.x, y, 32, 14, 26, d.scale, d.alpha * fade, function (ctx, ox, oy) {
      drawSubmarineCore(ctx, sub, ox, oy, t);
    });
  }

  /* ==================== 深海稀客（皇带鱼 / 发光大王乌贼） ==================== */

  function makeVisitorCtrl(rng) {
    return {
      active: null,
      wait: rng.range(6, 10),
      lastIdx: -1
    };
  }

  function updateVisitor(vc, dt, rng) {
    var v = vc.active;
    if (!v) {
      vc.wait -= dt;
      if (vc.wait <= 0) {
        var idx = rng.int(0, 1);
        if (idx === vc.lastIdx) idx = 1 - idx;
        vc.lastIdx = idx;
        var dir = rng.sign();
        var depth = Holo.pickDepth(rng);
        if (idx === 0) {
          // 皇带鱼（Giant Oarfish）：54px 丝带 + 猩红背鳍冠，在任意 1m~125m 图层经过
          var ow = 54 * depth.scale;
          vc.active = {
            type: 'oarfish',
            depth: depth,
            dir: dir,
            x: dir > 0 ? -ow - 6 : W + 6,
            baseY: rng.range(18, 44),
            speed: 5.8 * rng.range(0.92, 1.08),
            age: 0,
            phase: rng() * TAU,
            ph: rng() * TAU
          };
        } else {
          // 发光大王乌贼（Giant Squid）：喷水推进，在任意 1m~125m 图层经过
          var sqw = 48 * depth.scale;
          vc.active = {
            type: 'squid',
            depth: depth,
            dir: dir,
            x: dir > 0 ? -sqw - 6 : W + 6,
            baseY: rng.range(22, 54),
            speed: 7.4 * rng.range(0.92, 1.08),
            age: 0,
            phase: rng() * TAU,
            jetPhase: rng() * TAU,
            ph: rng() * TAU
          };
        }
      }
      return;
    }

    var d = v.depth;
    v.age += dt;
    if (v.type === 'squid') {
      var baseV = v.speed * d.speed;
      // 喷水周期与景深基准速度成正比；触手/菱形尾鳍波频以大王乌贼准线 waveK=0.48 严格跟随瞬时喷射速度 sqv
      v.jetPhase += dt * baseV * 0.24;
      var jet = 0.55 + 0.9 * Math.pow(Math.max(0, Math.sin(v.jetPhase + v.ph)), 2);
      var sqv = baseV * jet;
      v.x += v.dir * sqv * dt;
      v.phase += dt * sqv * 0.48;
    } else {
      var ov = v.speed * d.speed;
      v.x += v.dir * ov * dt;
      // 皇带鱼：长丝带巨鱼初始准线较缓（waveK=0.38），悠长波浪即可稳步游动
      v.phase += dt * ov * 0.38;
    }

    var vw = (v.type === 'oarfish' ? 54 : 48) * d.scale;
    if ((v.dir > 0 && v.x > W + 10) || (v.dir < 0 && v.x + vw < -10)) {
      vc.active = null;
      vc.wait = rng.range(18, 30);
    }
  }

  /** 皇带鱼（Regalecus glesne）：世界最长硬骨鱼，银白丝带体 + 贯通全长的鲜红背鳍冠与红缨（波动频率与游速成正比）。 */
  function drawOarfish(g, v, t) {
    var len = 54;
    var op = v.straight ? 0 : (v.phase || 0);
    for (var i = 0; i < len; i++) {
      // i = 0 是头部，i = len-1 是尾尖
      var f = i / (len - 1);
      var sx = Math.round(v.x + (v.dir > 0 ? (len - 1 - i) : i));
      var wave = Math.sin(op - i * 0.22 + v.ph) * (1.2 + f * 3.0);
      var sy = Math.round(v.baseY + wave);

      // 贯通全身的鲜红背鳍（从头向尾传播行波，频率随游速相位 op 线性同步）
      var crestH = i < 3 ? 0 : (f < 0.7 ? 2 : 1);
      var ripple = Math.sin(op * 2.6 - i * 0.45) > 0.2 ? 1 : 0;
      if (crestH > 0) {
        g.fillStyle = '#ff364f';
        g.fillRect(sx, sy - 1, 1, 1);
        if (crestH + ripple >= 2) {
          g.fillStyle = '#ff8fa3';
          g.fillRect(sx, sy - 2, 1, 1);
        }
      }

      // 银白扁平丝带身躯（尾部渐细）
      var bodyH = i < 4 ? 3 : (f < 0.65 ? 3 : (f < 0.88 ? 2 : 1));
      g.fillStyle = (i % 7 === 0 && i > 5) ? '#5a7fa6' : '#e6f5ff';
      g.fillRect(sx, sy, 1, 1);
      if (bodyH >= 2) {
        g.fillStyle = (i % 7 === 1 && i > 5) ? '#4b6e94' : '#a8d4f0';
        g.fillRect(sx, sy + 1, 1, 1);
      }
      if (bodyH >= 3) {
        g.fillStyle = '#6da0c9';
        g.fillRect(sx, sy + 2, 1, 1);
      }

      // 头部大眼、招牌飘拂的猩红双缕冠缨与颔下飘逸红须（腹鳍长丝）
      if (i === 1) {
        g.fillStyle = '#ffd95e';
        g.fillRect(sx, sy + 1, 1, 1);
      }
      if (i === 2) {
        for (var p = 1; p <= 7; p++) {
          var px = sx - v.dir * p;
          var py = sy - 1 - Math.round(p * 0.72 + Math.sin(op * 1.35 - p * 0.62 + v.ph) * (0.6 + p * 0.22));
          g.fillStyle = p > 4 ? '#ff8fa3' : '#ff2e4c';
          g.fillRect(px, py, 1, 1);
        }
        // 颔下飘拂的鲜红桨状腹鳍长丝（随游速波浪摆动）
        if (!v.straight) {
          for (var q = 1; q <= 5; q++) {
            var qx = sx - v.dir * q;
            var qy = sy + 3 + Math.round(q * 0.65 + Math.sin(op * 1.45 - q * 0.7 + v.ph + 1.2) * (0.5 + q * 0.25));
            g.fillStyle = q >= 4 ? '#ff8fa3' : '#ff364f';
            g.fillRect(qx, qy, 1, 1);
          }
        }
      }
    }
  }

  /** 深海大王乌贼（48×15，直载 sprites/giant-squid.png）：喷水收缩推进 + 宽大菱形尾鳍波动 + 腕足大波浪飘曳。 */
  function drawGiantSquid(g, v, t) {
    if (!SQUID_IMG || !SQUID_IMG.complete || !SQUID_IMG.naturalWidth) return;
    var h = SQUID_H, w = SQUID_W;
    var sp = v.phase || 0;
    var jp = v.jetPhase || 0;
    var cy = v.straight ? v.baseY : (v.baseY + Math.sin(jp * 0.65 + v.ph) * 2.2);
    var jetSqueeze = v.straight ? 0 : Math.pow(Math.max(0, Math.sin(jp + v.ph)), 2);
    var pulse = (((sp * 0.35 + v.ph) % 1) + 1) % 1;
    g.imageSmoothingEnabled = false;
    if (v.straight) {
      if (v.dir > 0) {
        g.drawImage(SQUID_IMG, Math.round(v.x), Math.round(cy));
      } else {
        g.save();
        g.translate(Math.round(v.x) + w / 2, Math.round(cy) + h / 2);
        g.scale(-1, 1);
        g.drawImage(SQUID_IMG, -w / 2, -h / 2);
        g.restore();
      }
      return;
    }
    for (var col = 0; col < w; col++) {
      var tentFrac = col < 21 ? (1 - col / 21) : 0;
      var wave = !tentFrac ? 0 : Math.round(Math.sin(sp + v.ph - tentFrac * 3.8) * (0.6 + tentFrac * 2.2));
      var sx = Math.round(v.x + (v.dir > 0 ? col : (w - 1 - col)));
      var mantleGlow = (col >= 26 && col <= 41)
        ? Math.max(0, 1 - Math.abs((col - 26) / 15 - pulse) * 4.2) : 0;
      var runY = -1, runH = 0, runEy = 0;
      for (var row = 0; row < h; row++) {
        var extraY = 0;
        if (col >= 36 && (row <= 4 || row >= 10)) {
          var finEdge = Math.abs(row - 7) / 7;
          extraY = Math.round(Math.sin(sp * 1.1 + col * 0.45 + v.ph) * 1.5 * finEdge);
        } else if (col >= 26 && col <= 41 && jetSqueeze > 0.35) {
          extraY = row < 6 ? 1 : (row > 8 ? -1 : 0);
        } else if (tentFrac > 0.15) {
          var spread = (0.45 - jetSqueeze) * 1.35 * tentFrac;
          extraY = Math.round((row < 7 ? -spread : (row > 7 ? spread : 0)));
        }
        if (runH > 0 && extraY === runEy) {
          runH++;
        } else {
          if (runH > 0) g.drawImage(SQUID_IMG, col, runY, 1, runH, sx, Math.round(cy + runY + wave + runEy), 1, runH);
          runY = row; runH = 1; runEy = extraY;
        }
      }
      if (runH > 0) g.drawImage(SQUID_IMG, col, runY, 1, runH, sx, Math.round(cy + runY + wave + runEy), 1, runH);
      // 喷射或生物荧光脉冲掠过外套膜中脊时点亮粉白光斑
      if ((mantleGlow > 0.6 || jetSqueeze > 0.72) && col >= 27 && col <= 39) {
        g.fillStyle = '#ffdcf4';
        g.fillRect(sx, Math.round(cy + 7 + wave), 1, 1);
      }
    }
  }

  function drawVisitor(g, vc, t) {
    var v = vc.active;
    if (!v) return;
    var d = v.depth || Holo.DEPTH_LAYERS[2];
    if (v.type === 'oarfish') {
      var ofade = Holo.edgeFade(v.x, 54 * d.scale, W, 24);
      Holo.drawScaledLayer(g, v.x, v.baseY, 54, 10, 10, d.scale, d.alpha * ofade, function (ctx, ox, oy) {
        drawOarfish(ctx, { x: ox, baseY: oy, dir: v.dir, ph: v.ph, phase: v.phase, straight: false }, t);
      });
    } else {
      var sfade = Holo.edgeFade(v.x, 48 * d.scale, W, 24);
      Holo.drawScaledLayer(g, v.x, v.baseY, 48, 15, 7, d.scale, d.alpha * sfade, function (ctx, ox, oy) {
        drawGiantSquid(ctx, { x: ox, baseY: oy, dir: v.dir, age: v.age, ph: v.ph, phase: v.phase, jetPhase: v.jetPhase, straight: false }, t);
      });
    }
  }

  /* ================================ 登记 ================================ */

  Holo.defineScene({
    id: 'pixel-fish-tank-deep-sea',
    name: 'Deep Sea Tank',
    nameZh: '像素鱼缸 · 深海',
    description: '漆黑深渊里的生物荧光：近处脉动的发光水母与举着灯笼伏击的鮟鱇鱼，中景灯笼鱼群，远景一条低透明度的格陵兰鲨极慢横穿；热液烟囱与海雪之间，偶有皇带鱼或缩小远置的发光大王乌贼掠过。',
    width: W,
    height: H,
    fps: 30,
    seed: 37,
    preload: function () { return assets.ready(); },

    create: function (env) {
      var rng = env.rng;
      var jellies = [
        makeJelly(rng, 42, 30, 8, ['#1a659e', '#3ef0ff', '#e8ffff'], Holo.DEPTH_LAYERS[4]),
        makeJelly(rng, 108, 24, 6, ['#70248c', '#ff5ce0', '#ffe3fa'], Holo.DEPTH_LAYERS[2]),
        makeJelly(rng, 152, 42, 7, ['#1b4f9c', '#5ea8ff', '#e0f0ff'], Holo.DEPTH_LAYERS[3]),
        makeJelly(rng, 76, 50, 5, ['#482994', '#a875ff', '#f0e6ff'], Holo.DEPTH_LAYERS[0])
      ];
      var anglers = [
        makeAngler(rng, 48, 66, 3.6, 56, 76, Holo.DEPTH_LAYERS[4]),
        makeAngler(rng, 132, 54, 4.4, 44, 66, Holo.DEPTH_LAYERS[2])
      ];
      var school = makeSchool(rng, 12, Holo.DEPTH_LAYERS[3]);
      var shark = makeGreenland(rng, Holo.DEPTH_LAYERS[1]);
      var whale = makeSpermWhale(rng, Holo.DEPTH_LAYERS[2], 14);
      var sub = makeSubmarine(rng, Holo.DEPTH_LAYERS[3], 136);
      var visitor = makeVisitorCtrl(rng);
      var snow = [], plumes = [], smoke = [], embers = [];
      var plumeT = 0, i, p;

      // 火山与热液黑烟囱喷口清单（与 backgrounds/layer-1-64m.png 和 layer-2-27m.png 精确对齐）
      var VENTS = [
        { z: 1, x: 48,  y: 84, scale: 0.72, alpha: 0.46, rate: 0.24, warm: false, timer: 0.05 },
        { z: 2, x: 27,  y: 74, scale: 1.05, alpha: 0.88, rate: 0.12, warm: true,  timer: 0.02 },
        { z: 2, x: 35,  y: 82, scale: 0.78, alpha: 0.78, rate: 0.18, warm: true,  timer: 0.08 },
        { z: 2, x: 145, y: 75, scale: 1.15, alpha: 0.92, rate: 0.11, warm: true,  timer: 0.04 }
      ];

      function stepSmoke(dt) {
        var vi, si, ei, v, s, e;
        for (vi = 0; vi < VENTS.length; vi++) {
          v = VENTS[vi];
          v.timer -= dt;
          while (v.timer <= 0) {
            v.timer += v.rate * rng.range(0.72, 1.32);
            smoke.push({
              z: v.z,
              x: v.x + rng.range(-1.1, 1.1),
              y: v.y + rng.range(-0.6, 0.4),
              vx: rng.range(0.8, 2.5) * v.scale,
              vy: rng.range(7.8, 12.2) * v.scale,
              age: 0,
              life: rng.range(2.6, 4.4) * (0.85 + 0.25 * v.scale),
              r0: rng.range(1.1, 1.5) * v.scale,
              r1: rng.range(3.2, 4.7) * v.scale,
              ph: rng() * TAU,
              seed: rng.int(0, 31),
              alpha: v.alpha,
              warm: v.warm
            });
            if (v.warm && rng() < 0.34) {
              embers.push({
                z: v.z,
                x: v.x + rng.range(-1.2, 1.2),
                y: v.y,
                vx: rng.range(-1.8, 2.8),
                vy: rng.range(8.5, 14.5),
                age: 0,
                life: rng.range(0.55, 1.25),
                ph: rng() * TAU
              });
            }
          }
        }
        for (si = smoke.length - 1; si >= 0; si--) {
          s = smoke[si];
          s.age += dt;
          if (s.age >= s.life) { smoke.splice(si, 1); continue; }
          var u = s.age / s.life;
          s.x += (s.vx * (0.65 + 0.75 * u) + Math.sin(s.age * 1.9 + s.ph) * 1.45) * dt;
          s.y -= s.vy * (1 - 0.38 * u) * dt;
        }
        for (ei = embers.length - 1; ei >= 0; ei--) {
          e = embers[ei];
          e.age += dt;
          if (e.age >= e.life) { embers.splice(ei, 1); continue; }
          e.x += (e.vx + Math.sin(e.age * 6 + e.ph) * 2.2) * dt;
          e.y -= e.vy * (1 - 0.45 * (e.age / e.life)) * dt;
        }
      }

      // 预热 4.5 秒，使首帧起火山口与黑烟囱就已有自然飘散的连续烟柱
      for (var wi = 0; wi < 45; wi++) stepSmoke(0.1);

      function drawSmokeAt(g, z, t) {
        var vi, si, ei, v, s, e, u, fade, r, ir, dx, dy, d2, cx, cy, col;
        // 1. 火山/烟囱口的微弱熔岩脉动余晖
        for (vi = 0; vi < VENTS.length; vi++) {
          v = VENTS[vi];
          if (v.z !== z || !v.warm) continue;
          var glow = 0.55 + 0.45 * Math.sin(t * 4.2 + vi * 2.1);
          g.globalAlpha = 0.28 * glow;
          g.fillStyle = '#ff6a26';
          g.fillRect(v.x - 2, v.y - 1, 5, 2);
          g.globalAlpha = 0.55 * glow;
          g.fillStyle = '#ffb357';
          g.fillRect(v.x - 1, v.y, 3, 1);
        }
        // 2. 分层上升的像素化翻涌烟团（底缘受火口暖光映照，上升后转为深海冷灰蓝烟云并渐散）
        for (si = 0; si < smoke.length; si++) {
          s = smoke[si];
          if (s.z !== z) continue;
          u = s.age / s.life;
          var riseIn = Math.min(1, u * 5.5);
          fade = riseIn * Math.pow(1 - u, 1.28) * s.alpha;
          if (fade < 0.04) continue;
          r = s.r0 + (s.r1 - s.r0) * Math.pow(u, 0.72);
          ir = Math.ceil(r);
          cx = Math.round(s.x);
          cy = Math.round(s.y);
          var warmBand = s.warm && u < 0.20;
          g.globalAlpha = fade * 0.78;
          for (dy = -ir; dy <= ir; dy++) {
            for (dx = -ir; dx <= ir; dx++) {
              d2 = (dx * dx + dy * dy) / (r * r);
              if (d2 > 1) continue;
              // 边缘做细微像素缺刻，形成自然翻卷的像素烟团轮廓
              if (d2 > 0.62 && (((dx * 5 + dy * 7 + s.seed) & 3) === 0)) continue;
              if (warmBand && dy >= 0 && d2 < 0.65) {
                col = u < 0.09 ? '#e86e34' : '#9c4c34';
              } else if (dy < -r * 0.28 && dx <= 0) {
                col = u < 0.55 ? '#6e89ab' : '#536c8a';
              } else if (d2 < 0.36) {
                col = u < 0.50 ? '#32445c' : '#2a3a4f';
              } else {
                col = u < 0.55 ? '#485f7d' : '#3a4e69';
              }
              g.fillStyle = col;
              g.fillRect(cx + dx, cy + dy, 1, 1);
            }
          }
        }
        // 3. 火山口偶发升腾并迅速冷却的细小火星微粒
        for (ei = 0; ei < embers.length; ei++) {
          e = embers[ei];
          if (e.z !== z) continue;
          u = e.age / e.life;
          g.globalAlpha = (1 - u) * 0.92;
          g.fillStyle = u < 0.35 ? '#ffd46e' : (u < 0.70 ? '#ff7c32' : '#b84226');
          g.fillRect(Math.round(e.x), Math.round(e.y), 1, 1);
        }
        g.globalAlpha = 1;
      }

      // 海雪：缓缓下沉的微粒
      for (i = 0; i < 56; i++) {
        snow.push({
          x: rng.range(4, W - 4), y: rng.range(4, H - 10),
          vx: rng.range(-0.6, 0.6), vy: rng.range(0.8, 2.2),
          a: rng.range(0.24, 0.72), ph: rng() * TAU
        });
      }

      function update(dt, t) {
        for (i = 0; i < jellies.length; i++) updateJelly(jellies[i], dt, t, rng);
        for (i = 0; i < anglers.length; i++) updateAngler(anglers[i], dt, rng);
        updateSchool(school, dt, rng);
        updateGreenland(shark, dt, rng);
        updateSpermWhale(whale, dt, rng);
        updateSubmarine(sub, dt, rng);
        updateVisitor(visitor, dt, rng);

        for (i = 0; i < snow.length; i++) {
          p = snow[i];
          p.x += (p.vx + Math.sin(t * 0.9 + p.ph) * 0.6) * dt;
          p.y += p.vy * dt;
          if (p.y > H - 6) {
            p.y = 3;
            p.x = rng.range(4, W - 4);
          }
          if (p.x < 3) p.x = W - 4; else if (p.x > W - 3) p.x = 4;
        }

        // 热液黑烟囱口、火山口与宝箱零星浮起的微亮气泡
        plumeT -= dt;
        if (plumeT <= 0) {
          plumeT = rng.range(0.18, 0.45);
          var pick = rng();
          if (pick < 0.34) {
            plumes.push({ x: 27 + rng.range(-1, 1), y: 74, vy: rng.range(8, 14), life: rng.range(1.8, 3.2), age: 0, ph: rng() * TAU, c: '#4ad8ff' });
          } else if (pick < 0.56) {
            plumes.push({ x: 35 + rng.range(-1, 1), y: 82, vy: rng.range(7, 12), life: rng.range(1.5, 2.8), age: 0, ph: rng() * TAU, c: '#78e6ff' });
          } else if (pick < 0.88) {
            plumes.push({ x: 147 + rng.range(-1, 1), y: 76, vy: rng.range(8, 14), life: rng.range(1.8, 3.2), age: 0, ph: rng() * TAU, c: '#4ad8ff' });
          } else {
            // 宝箱偶尔冒出一颗金色微泡
            plumes.push({ x: 115 + rng.range(-2, 2), y: 90, vy: rng.range(7, 11), life: rng.range(1.6, 2.6), age: 0, ph: rng() * TAU, c: '#ffe070' });
          }
        }
        for (i = plumes.length - 1; i >= 0; i--) {
          p = plumes[i];
          p.age += dt;
          p.y -= p.vy * dt;
          if (p.age >= p.life) plumes.splice(i, 1);
        }
        stepSmoke(dt);
      }

      function drawLanternSchool(g, t) {
        var d = school.depth;
        var fs = school.fish;
        var minV = 5.5 * d.speed;
        for (var j = 0; j < fs.length; j++) {
          var f = fs[j];
          var lsx = clamp(Math.abs(f.vx) / Math.max(1, minV), 0.2, 1);
          var fx = f.x - (15 * d.scale) * 0.5;
          var fy = f.y - (5 * d.scale) * 0.5;
          var fade = Holo.edgeFade(fx, 15 * d.scale, W, 24);
          Holo.drawScaledLayer(g, fx, fy, 15, 5, 3, d.scale, d.alpha * fade, function (ctx, ox, oy) {
            LANTERN_LIVING.draw(ctx, ox, oy, {
              flipX: f.vx < 0,
              scaleX: lsx,
              phase: f.phase
            });
            if (lsx > 0.75) {
              var pi = Math.floor(t * 7 + j * 1.7) % 4;
              var pcol = 6 + pi * 2;
              var px = Math.round(ox + (f.vx < 0 ? (14 - pcol) : pcol));
              ctx.fillStyle = '#e8ffff';
              ctx.fillRect(px, Math.round(oy + 3), 1, 1);
            }
          });
        }
      }

      function drawDepthLayer(g, z, t) {
        if (shark.depth.z === z) drawGreenland(g, shark, t);
        if (whale.depth.z === z) drawSpermWhale(g, whale, t);
        if (sub.depth.z === z) drawSubmarine(g, sub, t);
        if (visitor.active && visitor.active.depth.z === z) drawVisitor(g, visitor, t);
        if (school.depth.z === z) drawLanternSchool(g, t);
        for (var j = 0; j < anglers.length; j++) if (anglers[j].depth.z === z) drawAngler(g, anglers[j], t);
        for (j = 0; j < jellies.length; j++) if (jellies[j].depth.z === z) drawJelly(g, jellies[j], t);
      }

      function draw(g, t) {
        // 海雪
        for (i = 0; i < snow.length; i++) {
          p = snow[i];
          g.globalAlpha = p.a * (0.7 + 0.3 * Math.sin(t * 2 + p.ph));
          g.fillStyle = '#8cecff';
          g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
        }
        g.globalAlpha = 1;

        // ---- 图层 0（125m 极远景）：独立背景 PNG + 远发光海鞭 + 125m 生物 ----
        Holo.drawImageLayer(g, BG_LAYERS[0], BG_ALPHAS[0]);
        drawSeawhipsAt(g, 0, t);
        drawDepthLayer(g, 0, t);

        // ---- 图层 1（64m 远中景）：独立背景 PNG + 远中黑烟囱烟羽 + 64m 管虫与海鞭 + 64m 生物 ----
        Holo.drawImageLayer(g, BG_LAYERS[1], BG_ALPHAS[1]);
        drawSmokeAt(g, 1, t);
        drawTubewormsAt(g, 1, t);
        drawSeawhipsAt(g, 1, t);
        drawDepthLayer(g, 1, t);

        // ---- 图层 2（27m 中景）：独立背景 PNG + 火山与黑烟囱翻涌烟柱 + 动态宝箱旗带 + 27m 巨型管虫 + 27m 生物 ----
        Holo.drawImageLayer(g, BG_LAYERS[2], BG_ALPHAS[2]);
        drawSmokeAt(g, 2, t);
        drawWreckAndChestDynamic(g, t);
        drawTubewormsAt(g, 2, t);
        drawDepthLayer(g, 2, t);

        // ---- 图层 3（8m 近中景）：独立背景 PNG + 热液口微泡 + 8m 亮管虫与海鞭 + 8m 生物 ----
        Holo.drawImageLayer(g, BG_LAYERS[3], BG_ALPHAS[3]);
        for (i = 0; i < plumes.length; i++) {
          p = plumes[i];
          g.globalAlpha = (1 - p.age / p.life) * 0.72;
          g.fillStyle = p.c || '#4ad8ff';
          g.fillRect(Math.round(p.x + Math.sin(t * 4 + p.ph)), Math.round(p.y), 1, 1);
        }
        g.globalAlpha = 1;
        drawTubewormsAt(g, 3, t);
        drawSeawhipsAt(g, 3, t);
        drawDepthLayer(g, 3, t);

        // ---- 图层 4（1m 贴近前景）：1m 生物 + 独立前景 PNG + 前景亮红管虫 ----
        drawDepthLayer(g, 4, t);
        Holo.drawImageLayer(g, BG_LAYERS[4], BG_ALPHAS[4]);
        drawTubewormsAt(g, 4, t);
      }

      // 盲测标本：按场景同一画法单独画在透明画布上（不加远景透明度衰减），
      // 供 tools/verify/export.html 导出剪影 / 彩色图。shape:false 的小鱼不做剪影验收。
      var specimens = {
        angler:    { label: '深海鮟鱇鱼', draw: function (g) { drawAngler(g, { x: 70, y: 44, dir: 1, phase: 0, turn: 0, bob: 0, straight: true }, 0); } },
        jelly:     { label: '发光水母', draw: function (g) { drawJelly(g, { x: 96, y: 38, r: 8, pal: ['#70248c', '#ff5ce0', '#ffe3fa'], phase: 0.4, sway: 0, alpha: 1, straight: true }, 0); } },
        lantern:   { label: '灯笼鱼', shape: false, draw: function (g) { LANTERN_LIVING.draw(g, 80, 40, { straight: true }); } },
        greenland: { label: '格陵兰鲨', draw: function (g) { drawGreenland(g, { x: 60, y: 44, dir: 1, alpha: 1, phase: 0, bob: 0, straight: true }, 0); } },
        whale:     { label: '抹香鲸', draw: function (g) { drawSpermWhale(g, { x: 60, y: 44, dir: 1, phase: 0, bob: 0, wait: 0, straight: true }, 0); } },
        oarfish:   { label: '皇带鱼', draw: function (g) { drawOarfish(g, { x: 64, baseY: 46, dir: 1, ph: 0, straight: true }, 0); } },
        squid:     { label: '大王乌贼', draw: function (g) { drawGiantSquid(g, { x: 70, baseY: 46, dir: 1, age: 0, ph: 0, straight: true }, 0); } }
      };

      return { update: update, draw: draw, specimens: specimens };
    }
  });
})(window.Holo);
