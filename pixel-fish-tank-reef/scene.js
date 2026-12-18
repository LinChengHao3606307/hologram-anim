/*!
 * pixel-fish-tank-reef/scene.js —— 像素鱼缸 · 珊瑚礁（192 × 108，30 帧/秒）
 * ==========================================================================
 * 画幅 16:9，在 1920 × 1080 的屏上正好整数放大 10 倍，逐像素对齐。
 *
 * 全息约束：黑色即透明，不画海水和玻璃框，只画热带礁岩、活珊瑚、海葵、
 * 珊瑚礁鱼群、常驻观赏鱼 NPC、偶尔路过的稀客（绿海龟、蝠鲼）与气泡。
 *
 * 游速按真实体型与习性区分（通常体型越大或高身悬停者越慢，群游小鱼更灵动）：
 *   神仙鱼 (5.0 px/s) < 七彩神仙 (5.8) < 绿海龟 (6.6) < 小丑鱼 (6.8)
 *   < 蝠鲼 (7.6) < 鼠鱼贴沙游段 (8.0 + 停顿觅食) < 黄高鳍刺尾鱼 (9.8)
 *   < 蓝吊 (13.8) < 红绿灯鱼群 (13~22) < 青魔鱼群 (15~28)
 * ==========================================================================
 */
(function (Holo) {
  'use strict';

  var W = 192, H = 108, CX = 96;
  var X_MIN = 8, X_MAX = 184;
  var TAU = Math.PI * 2;
  var clamp = Holo.util.clamp;

  /* ================================ 独立 PNG 素材与五层景深背景 ================================ */

  var assets = Holo.createAssetLoader('pixel-fish-tank-reef');

  // 五个景深距离的独立透明 PNG 背景层（125m / 64m / 27m / 8m / 1m），PNG 本身保持全不透明便于查看编辑，
  // 渲染时按景深层透明度叠加呈现自然纵深。
  var BG_LAYERS = assets.layers([
    'backgrounds/layer-0-125m.png',
    'backgrounds/layer-1-64m.png',
    'backgrounds/layer-2-27m.png',
    'backgrounds/layer-3-8m.png',
    'backgrounds/layer-4-1m.png'
  ]);
  var BG_ALPHAS = [0.34, 0.52, 1.00, 0.90, 1.00];

  var HAMMER_LIVING = assets.livingSprite('sprites/hammerhead-shark.png', 54, 17, {
    tail: { cols: 16, amp: 2.3, waveLen: 2.5, power: 1.35, swayX: 0.85 },
    dorsal: { x0: 13, x1: 32, yMax: 5, amp: 1.0, freq: 1.3, step: 0.22, swayX: 1.1 },
    anal: { x0: 13, x1: 18, yMin: 11, amp: 0.8, freq: 1.3, step: 0.25 },
    pectoral: { x0: 27, x1: 36, y0: 12, y1: 16, dx: 2.4, dy: 1.3, freq: 1.25, phaseOff: 0.65 }
  });

  // 潜水员躯干 PNG（sprites/diver-body.png）+ 轻稳微调持灯前臂（双腿由 drawDiverLeg 分前后层独立绘制以实现真实交错遮挡）
  var DIVER_BODY_LIVING = assets.livingSprite('sprites/diver-body.png', 44, 14, {
    transform: function (x, y, phase, ampScale) {
      if (x >= 26 && y >= 10) {
        var af = (x - 25) / 16;
        return [0, Math.round(Math.sin(phase * 0.5 + 0.7) * 0.85 * ampScale * af)];
      }
      return null;
    }
  });

  /**
   * 绘制潜水员单侧腿与橡胶脚蹼（isNear=false 先画作远侧暗腿，isNear=true 后画作近侧亮腿）：
   * 两条腿均以髋关节 (hipX=17, hipY=7) 为中心沿同一水平轴反相大幅上下摆动并带脚蹼延迟甩尾，
   * 游动时前后两腿与双脚蹼真实上下交叉掠过，彻底告别呆板张开不交错的剪影。
   */
  function drawDiverLeg(g, ox, oy, flipX, phase, isNear, straight) {
    var W_SPR = 44;
    var hipX = 17, hipY = 6.8;
    var kp = straight
      ? (isNear ? -0.95 : 2.19)
      : (isNear ? phase : phase + Math.PI);
    var s0 = Math.sin(kp);
    var foreshort = 1 - 0.07 * s0 * s0;

    var suitHi  = isNear ? '#5c7da8' : '#354969';
    var suitMid = isNear ? '#3c5478' : '#263650';
    var suitLo  = isNear ? '#24344d' : '#182438';
    var stripeC = isNear ? '#38d9ff' : '#1a6e8c';
    var finHi   = isNear ? '#fff3a0' : '#d9a430';
    var finMid  = isNear ? '#ffd238' : '#b87d14';
    var finLo   = isNear ? '#c98212' : '#7d500a';

    function put(lx, ly, col) {
      var px = Math.round(ox + (flipX ? (W_SPR - 1 - lx) : lx));
      var py = Math.round(oy + ly);
      g.fillStyle = col;
      g.fillRect(px, py, 1, 1);
    }

    for (var s = 0; s <= 17; s++) {
      var f = s / 17;
      // 髋部摆角驱动大腿小腿上下扫过中线，脚蹼柔韧部分相位滞后 1.15 rad 呈现流畅流体拍水波
      var thighY = s0 * 4.2 * f;
      var whipF = Math.max(0, (f - 0.34) / 0.66);
      var finWhip = Math.sin(kp - 1.15) * 2.4 * whipF * whipF;
      var lx = hipX - s * foreshort;
      var ly = hipY + thighY + finWhip;

      if (s <= 5) {
        // 大腿（3px 厚，中线带与躯干呼应的青色潜水服侧纹，交错掠过时辨识极清晰）
        put(lx, ly - 1, suitHi);
        put(lx, ly,     s >= 2 ? stripeC : suitMid);
        put(lx, ly + 1, suitLo);
      } else if (s <= 9) {
        // 膝盖与小腿（2px 厚）
        put(lx, ly - 0.5, s <= 7 ? stripeC : suitHi);
        put(lx, ly + 0.5, suitMid);
        if (s === 6) put(lx, ly + 1.5, suitLo);
      } else if (s <= 11) {
        // 脚踝潜水靴套
        put(lx, ly - 0.5, suitMid);
        put(lx, ly + 0.5, suitLo);
      } else {
        // 亮黄橡胶脚蹼（向蹼尖略微展宽，外缘高光清晰）
        var bladeW = s >= 15 ? 3 : 2;
        if (bladeW === 3) {
          put(lx, ly - 1, finHi);
          put(lx, ly,     finMid);
          put(lx, ly + 1, finLo);
        } else {
          put(lx, ly - 0.5, finHi);
          put(lx, ly + 0.5, finMid);
        }
      }
    }
  }

  function drawDiverCore(g, ox, oy, flipX, phase, straight) {
    // 1. 远侧腿与脚蹼（被躯干和近侧腿自然遮挡）
    drawDiverLeg(g, ox, oy, flipX, phase, false, straight);
    // 2. 躯干、氧气瓶、头镜、持灯前臂
    DIVER_BODY_LIVING.draw(g, ox, oy, { flipX: flipX, phase: phase, straight: straight });
    // 3. 近侧腿与脚蹼（在交错瞬间清晰掠过远侧腿前方）
    drawDiverLeg(g, ox, oy, flipX, phase, true, straight);
  }

  var BUBBLE = [
    assets.sprite('sprites/bubble-s.png', 1, 1),
    assets.sprite('sprites/bubble-m.png', 2, 2),
    assets.sprite('sprites/bubble-l.png', 3, 3),
    assets.sprite('sprites/bubble-xl.png', 4, 4)
  ];
  var POP = assets.sprite('sprites/bubble-pop.png', 3, 3);

  var KINDS = {
    // 珊瑚礁原住民（均直载独立 PNG 精灵，逐列切片驱动尾鳍摆波、背/臀鳍起伏与胸鳍划水）
    tang: {
      sprite: assets.livingSprite('sprites/blue-tang.png', 24, 12, {
        tail: { cols: 7, amp: 1.85, waveLen: 2.2, power: 1.25, swayX: 0.7 },
        dorsal: { x0: 7, x1: 19, yMax: 1, amp: 0.95, freq: 1.6, step: 0.24, swayX: 0.8 },
        anal: { x0: 7, x1: 19, yMin: 10, amp: 0.95, freq: 1.6, step: 0.24, swayX: 0.8 },
        pecFin: { x: 15, y: 7, len: 3, color: '#5d91e1', shade: '#21406a', hi: '#fbd50b', freq: 2.0, baseAngle: 2.45, sweep: 0.78 }
      }),
      speed: 13.8, turn: 0.28, yMin: 10, yMax: 46, bob: 0.9, waveK: 0.62
    },
    ytang: {
      sprite: assets.livingSprite('sprites/yellow-tang.png', 22, 14, {
        tail: { cols: 6, amp: 1.7, waveLen: 2.1, power: 1.25, swayX: 0.65 },
        dorsal: { x0: 4, x1: 17, yMax: 2, amp: 1.05, freq: 1.55, step: 0.24, swayX: 1.0 },
        anal: { x0: 5, x1: 16, yMin: 11, amp: 1.05, freq: 1.55, step: 0.24, swayX: 1.0 },
        pecFin: { x: 14, y: 8, len: 3, color: '#fdd926', shade: '#eab90f', hi: '#fffef2', freq: 1.95, baseAngle: 2.45, sweep: 0.78 }
      }),
      speed: 9.8, turn: 0.30, yMin: 18, yMax: 54, bob: 0.9, waveK: 0.74
    },
    clown: {
      sprite: assets.livingSprite('sprites/clownfish.png', 20, 13, {
        tail: { cols: 5, amp: 1.7, waveLen: 2.1, power: 1.2, swayX: 0.65 },
        dorsal: { x0: 5, x1: 15, yMax: 2, amp: 1.0, freq: 1.7, step: 0.25, swayX: 0.9 },
        anal: { x0: 5, x1: 15, yMin: 10, amp: 1.0, freq: 1.7, step: 0.25, swayX: 0.9 },
        pecFin: { x: 13, y: 7, len: 3, color: '#ff7d14', shade: '#422a1c', hi: '#f7f3f5', freq: 2.0, baseAngle: 2.5, sweep: 0.82 }
      }),
      speed: 6.8, turn: 0.28, yMin: 60, yMax: 76, bob: 1.0, waveK: 1.15
    },
    chromis: {
      sprite: assets.livingSprite('sprites/chromis.png', 11, 6, {
        tail: { cols: 4, amp: 1.05, waveLen: 1.6, power: 1.15 },
        dorsal: { x0: 4, x1: 7, yMax: 0, amp: 0.75, freq: 1.75, step: 0.35 },
        anal: { x0: 4, x1: 6, yMin: 5, amp: 0.75, freq: 1.75, step: 0.35 },
        pecFin: { x: 7, y: 3, len: 2, color: '#9cf4ec', shade: '#35a8a0', hi: '#f0ffff', freq: 2.1, baseAngle: 2.4, sweep: 0.78 }
      })
    },
    // 迁移来的常驻 NPC
    angel: {
      sprite: assets.livingSprite('sprites/angelfish.png', 26, 22, {
        tail: { cols: 10, amp: 1.55, waveLen: 2.2, power: 1.3, swayX: 0.7 },
        dorsal: { x0: 4, x1: 18, yMax: 5, amp: 1.1, freq: 1.3, step: 0.2, swayX: 1.8 },
        anal: { x0: 3, x1: 20, yMin: 15, amp: 1.1, freq: 1.3, step: 0.2, swayX: 1.9 },
        pecFin: { x: 18, y: 12, len: 3, color: '#d1ccc9', shade: '#86817d', hi: '#f5f8fc', freq: 1.6, baseAngle: 2.5, sweep: 0.72 }
      }),
      speed: 5.0, turn: 0.42, yMin: 8, yMax: 40, bob: 0.7, waveK: 0.72
    },
    discus: {
      sprite: assets.livingSprite('sprites/discus.png', 21, 19, {
        tail: { cols: 5, amp: 1.6, waveLen: 2.1, power: 1.25, swayX: 0.6 },
        dorsal: { x0: 4, x1: 16, yMax: 3, amp: 1.0, freq: 1.4, step: 0.24, swayX: 1.0 },
        anal: { x0: 4, x1: 16, yMin: 15, amp: 1.0, freq: 1.4, step: 0.24, swayX: 1.0 },
        pecFin: { x: 13, y: 10, len: 3, color: '#28e4ff', shade: '#18b8d8', hi: '#f6e4cb', freq: 1.7, baseAngle: 2.5, sweep: 0.74 }
      }),
      speed: 5.8, turn: 0.38, yMin: 34, yMax: 58, bob: 0.75, waveK: 0.76
    },
    neon: {
      sprite: assets.livingSprite('sprites/neon-tetra.png', 12, 5, {
        tail: { cols: 4, amp: 1.0, waveLen: 1.5, power: 1.1 },
        dorsal: { x0: 4, x1: 8, yMax: 0, amp: 0.7, freq: 1.85, step: 0.35 },
        anal: { x0: 4, x1: 6, yMin: 4, amp: 0.7, freq: 1.85, step: 0.35 },
        pecFin: { x: 8, y: 2, len: 2, color: '#c0d4e0', shade: '#4b6862', hi: '#00e8ff', freq: 2.2, baseAngle: 2.45, sweep: 0.78 }
      })
    },
    cory: {
      sprite: assets.livingSprite('sprites/corydoras.png', 15, 7, {
        tail: { cols: 5, amp: 1.25, waveLen: 1.8, power: 1.2 },
        dorsal: { x0: 6, x1: 10, yMax: 1, amp: 0.9, freq: 1.75, step: 0.3, swayX: 0.9 },
        pecFin: { x: 9, y: 5, len: 3, color: '#bba995', shade: '#5e5242', hi: '#e4e5e0', freq: 2.1, baseAngle: 2.55, sweep: 0.75 },
        transform: function (x, y, phase, ampScale) {
          if (x >= 13 && y >= 5) {
            return [
              Math.round(Math.cos(phase * 2.4) * 0.85 * ampScale),
              Math.round(Math.sin(phase * 2.4) * 0.9 * ampScale)
            ];
          }
          return null;
        }
      })
    }
  };

  // 帧表精灵：n 帧竖向堆叠的 PNG，按 phase 在 [0,TAU) 内均匀取帧整帧绘制（flipX 整帧镜像）
  function makeFrameSheetSprite(img, fw, fh, n) {
    return {
      w: fw, h: fh,
      draw: function (g, x, y, o) {
        if (!img.complete || !img.naturalWidth) return;
        o = o || {};
        var f = Math.floor((((o.phase || 0) / TAU) % 1 + 1) % 1 * n) % n;
        x = Math.round(x); y = Math.round(y);
        g.imageSmoothingEnabled = false;
        if (o.flipX) {
          g.save();
          g.translate(x + fw, y);
          g.scale(-1, 1);
          g.drawImage(img, 0, f * fh, fw, fh, 0, 0, fw, fh);
          g.restore();
        } else {
          g.drawImage(img, 0, f * fh, fw, fh, x, y, fw, fh);
        }
      }
    };
  }

  // 稀客：绿海龟 8 字形前桨划水 + 后舵鳍配合；蝠鲼侧视扁平（3D 帧表），近侧翼沿翼展传波振翅（翼根先动、翼尖如鞭梢最滞后；上扬露白腹面 / 下压露深蓝背面）+ 鞭尾轻摇
  var VISITOR_KINDS = [
    {
      name: 'turtle',
      sprite: assets.livingSprite('sprites/sea-turtle.png', 36, 19, {
        transform: function (x, y, phase, ampScale) {
          if (x >= 19 && y >= 9) {
            var pf = (y - 9) / 9;
            return [
              Math.round(Math.sin(phase) * 4.2 * ampScale * pf),
              Math.round(-Math.cos(phase) * 2.2 * ampScale * pf)
            ];
          }
          if (x <= 9 && y >= 6) {
            var rf = (9 - x) / 9;
            return [
              Math.round(Math.cos(phase + 1.6) * 0.9 * ampScale * rf),
              Math.round(Math.sin(phase + 1.6) * 1.6 * ampScale * rf)
            ];
          }
          if (x >= 29 && y <= 6) {
            return [0, Math.round(Math.sin(phase - 0.8) * 0.8 * ampScale)];
          }
          return null;
        }
      }),
      speed: 7.2,
      waveK: 0.34,
      bobAmp: 2.0,
      yMin: 12,
      yMax: 40
    },
    {
      name: 'manta',
      // 侧视扁平蝠鲼：sprites/manta-ray-3d.png（44 × 57·30）是离线 3D 软渲染烘焙的扑动周期帧表
      // （sources/builders.js#manta-3d 生成）——躯干与双翼同属一张连续曲面，正交侧视下翼落在躯干
      // 轮廓内的部分被躯干挡住、只从背线/腹线自然伸出，消除逐行 rig 里翼根硬贴躯干的拼接感；
      // 展向传波扑动：翼根先动、翼尖如鞭梢滞后 ≈1/4 周期（过中线时根尖一上一下呈鞭形），
      // 上扬露白腹面 / 下压露深蓝背面，鞭尾随帧一致摆动。这里只按相位整帧取帧播放。
      sprite: makeFrameSheetSprite(assets.image('sprites/manta-ray-3d.png'), 44, 57, 30),
      speed: 8.4,
      waveK: 0.26,
      bobAmp: 0.8,
      heave: 1.5,
      yMin: 5,
      yMax: 24,
      yLim: [2, 27]
    }
  ];

  /** 沙面高度曲线：供海草、海葵、底栖鼠鱼对齐五层背景 PNG 的海床轮廓。 */
  function surf(x) { return 96 + 0.0016 * (x - CX) * (x - CX); }

  // 五层海草丛：在 125m~1m 每个图层都配有随水流摇曳的细草叶
  var KELP_CLUSTERS = [
    { z: 0, alpha: 0.34, yOff: -9, x: 94,  n: 3, h: 10, c: ['#194a44', '#2c786e'] },
    { z: 1, alpha: 0.50, yOff: -6, x: 60,  n: 4, h: 12, c: ['#1b5c4e', '#359c80'] },
    { z: 1, alpha: 0.50, yOff: -6, x: 138, n: 4, h: 11, c: ['#1b5c4e', '#359c80'] },
    { z: 3, alpha: 0.88, yOff: -1, x: 52,  n: 4, h: 14, c: ['#177858', '#42d49a'] },
    { z: 3, alpha: 0.88, yOff: -1, x: 148, n: 4, h: 13, c: ['#177858', '#42d49a'] },
    { z: 4, alpha: 1.00, yOff: 1,  x: 26,  n: 5, h: 16, c: ['#19875c', '#54f0ab'] },
    { z: 4, alpha: 1.00, yOff: 1,  x: 166, n: 5, h: 15, c: ['#19875c', '#54f0ab'] }
  ];

  function drawKelpAt(g, z, t) {
    for (var k = 0; k < KELP_CLUSTERS.length; k++) {
      var cl = KELP_CLUSTERS[k];
      if (cl.z !== z) continue;
      var base = Math.round(surf(cl.x)) + cl.yOff;
      g.globalAlpha = cl.alpha;
      for (var b = 0; b < cl.n; b++) {
        var ox = (b - (cl.n - 1) * 0.5) * 2.5;
        var h = cl.h - Math.abs(b - 1.5);
        for (var i = 0; i < h; i++) {
          var f = i / h;
          var sw = Math.sin(t * 1.8 + k * 1.3 + b * 0.9 - i * 0.25) * f * f * 2.6;
          g.fillStyle = f > 0.65 ? cl.c[1] : cl.c[0];
          g.fillRect(Math.round(cl.x + ox + sw), base - i, 1, 1);
        }
      }
      g.globalAlpha = 1;
    }
  }

  /* ================================ 海葵 ================================ */

  var ANEMONES = [
    { cx: 96,  r: 7, n: 13, h: 12, pal: ['#0f7a63', '#38e8b5', '#e4fff7'] },
    { cx: 170, r: 4, n: 7,  h: 8,  pal: ['#8a1f63', '#ff5cb8', '#ffe8f7'] },
    { cx: 63,  r: 4, n: 7,  h: 9,  pal: ['#a63a0e', '#ff7c38', '#ffe7bd'] }
  ];

  /** 海葵的触手分前后两层画，小丑鱼就能“钻”进触手之间。 */
  function drawAnemone(g, a, t, layer) {
    var base = Math.round(surf(a.cx)) - 1, k;
    if (layer === 'back') {
      g.fillStyle = a.pal[0];
      g.fillRect(a.cx - a.r, base - 2, a.r * 2 + 1, 3);
      g.fillStyle = a.pal[1];
      g.fillRect(a.cx - a.r + 1, base - 2, a.r * 2 - 1, 1);
    }
    for (k = 0; k < a.n; k++) {
      if ((k & 1) !== (layer === 'front' ? 1 : 0)) continue;
      var u = k / (a.n - 1) * 2 - 1;
      var sx = Math.round(a.cx + u * a.r);
      var len = Math.round(a.h * (1 - 0.3 * Math.abs(u)));
      for (var i = 0; i < len; i++) {
        var f = i / len;
        var sway = Math.sin(t * 2.2 + k * 1.9 + i * 0.22) * f * f * 2.6;
        var x = Math.round(sx + sway - 1);
        var y = base - 2 - i;
        g.fillStyle = i >= len - 2 ? a.pal[2] : (f > 0.45 ? a.pal[1] : a.pal[0]);
        g.fillRect(x, y, 2, 1);
      }
    }
  }

  /* ================================ 常驻鱼 ================================ */

  function makeFish(rng, kind, homeX, depth) {
    return {
      kind: kind,
      spr: kind.sprite,
      depth: depth || Holo.pickDepth(rng),
      homeX: homeX == null ? null : homeX,
      x: homeX == null ? rng.range(X_MIN + 14, X_MAX - 28) : homeX + rng.range(-10, 10),
      y: rng.range(kind.yMin + 2, kind.yMax - 2),
      dir: rng.sign(),
      speed: kind.speed * rng.range(0.88, 1.12),
      phase: rng() * TAU,
      bob: rng() * TAU,
      targetY: rng.range(kind.yMin, kind.yMax),
      targetT: rng.range(1.8, 4.8),
      turnT: rng.range(7, 16),
      passT: rng.range(14, 24),
      exiting: false,
      turn: 0,
      turned: false
    };
  }

  function updateFish(f, dt, rng) {
    var k = f.kind;
    var d = f.depth;
    var dur = k.turn || 0.30;
    var sw = f.spr.w * d.scale;

    f.targetT -= dt;
    if (f.targetT <= 0) {
      f.targetT = rng.range(2.2, 5.5);
      f.targetY = rng.range(k.yMin, k.yMax);
    }
    f.y += (f.targetY - f.y) * Math.min(1, dt * (k.speed < 7 ? 0.75 : 1.1) * d.speed);

    // 守海葵小丑鱼在中近层先绕海葵巡逻一段时间，然后同样可以游出边界换层经过
    if (f.homeX != null && !f.exiting) {
      f.passT -= dt;
      if (f.passT <= 0) f.exiting = true;
    }

    if (f.turn <= 0) {
      f.turnT -= dt;
      if (f.homeX != null && !f.exiting && d.z >= 2) {
        var minX = f.homeX - 20, maxX = f.homeX + 20 - sw;
        var atHomeEdge = (f.dir > 0 && f.x > maxX) || (f.dir < 0 && f.x < minX);
        if (atHomeEdge || f.turnT <= 0) {
          f.turn = dur;
          f.turnT = rng.range(5, 12);
        }
      } else if (f.turnT <= 0 && f.x > 30 && f.x + sw < W - 30) {
        // 仅在画面内部偶发转身，到边界后直接游出渐隐，不再撞墙折返
        f.turn = dur;
        f.turnT = rng.range(9, 20);
      }
    }

    var v = f.speed * d.speed;
    if (f.turn > 0) {
      f.turn -= dt;
      var p = 1 - Math.max(0, f.turn) / dur;
      if (p >= 0.5 && !f.turned) { f.turned = true; f.dir = -f.dir; }
      v *= 1 - 2 * p;
    } else {
      f.turned = false;
    }
    f.x += f.dir * v * dt;
    // 波动频率严格与瞬时游速成正比（无固定频率下限，各景深层与转身加减速完全线性同步）
    f.phase += dt * Math.abs(v) * (k.waveK || 0.95);

    // 游出画幅边缘（此时已平滑渐隐至 0）后重抽 1m~125m 任意固定景深层入场
    if ((f.dir > 0 && f.x > W + 6) || (f.dir < 0 && f.x + sw < -6)) {
      f.depth = Holo.pickDepth(rng);
      f.dir = rng.sign();
      var nsw = f.spr.w * f.depth.scale;
      f.x = f.dir > 0 ? -nsw - 4 : W + 4;
      f.y = rng.range(k.yMin, k.yMax);
      f.targetY = f.y;
      f.turn = 0;
      f.turned = false;
      f.turnT = rng.range(8, 18);
      f.exiting = false;
      f.passT = rng.range(14, 24);
    }
  }

  function drawFish(g, f, t) {
    var dur = f.kind.turn || 0.30;
    var sx = 1;
    if (f.turn > 0) {
      var p = 1 - Math.max(0, f.turn) / dur;
      sx = Math.max(0.14, Math.abs(Math.cos(p * Math.PI)));
    }
    var d = f.depth || Holo.DEPTH_LAYERS[4];
    var y = f.y + Math.sin(f.phase * 0.24 + f.bob) * f.kind.bob * d.scale;
    var fade = Holo.edgeFade(f.x, f.spr.w * d.scale, W, 24);
    Holo.drawScaledLayer(g, f.x, y, f.spr.w, f.spr.h, 5, d.scale, d.alpha * fade, function (ctx, ox, oy) {
      f.kind.sprite.draw(ctx, ox, oy, {
        flipX: f.dir < 0,
        scaleX: sx,
        phase: f.phase
      });
    });
  }

  /* ============================== 群游小鱼（青魔 / 红绿灯） ============================== */

  function makeSchool(rng, cfg, depth) {
    var d = depth || Holo.pickDepth(rng);
    var s = {
      cfg: cfg,
      depth: d,
      tx: cfg.cx, ty: cfg.cy, timer: 0,
      lx: cfg.cx, ly: cfg.cy, lvx: 0, lvy: 0,
      passT: rng.range(12, 22),
      exitDir: 0,
      fish: []
    };
    for (var i = 0; i < cfg.n; i++) {
      s.fish.push({
        x: cfg.cx + rng.range(-12, 12) * d.scale,
        y: cfg.cy + rng.range(-6, 6) * d.scale,
        vx: rng.range(-6, 6) * d.speed, vy: 0,
        ox: rng.range(-cfg.spreadX, cfg.spreadX),
        oy: rng.range(-cfg.spreadY, cfg.spreadY),
        phase: rng() * TAU
      });
    }
    return s;
  }

  function updateSchool(s, dt, rng) {
    var c = s.cfg;
    var d = s.depth;
    if (s.exitDir === 0) {
      s.passT -= dt;
      if (s.passT <= 0) {
        s.exitDir = rng.sign();
        s.tx = s.exitDir > 0 ? W + 34 : -34;
        s.ty = clamp(s.ly + rng.range(-10, 10), 16, 66);
      } else {
        s.timer -= dt;
        if (s.timer <= 0) {
          s.timer = rng.range(1.2, 2.8);
          var a = rng() * TAU, r = Math.sqrt(rng());
          s.tx = clamp(c.cx + Math.cos(a) * r * c.rx, 24, W - 24);
          s.ty = clamp(c.cy + Math.sin(a) * r * c.ry, 14, 68);
        }
      }
    }

    var leadMax = c.leadMax * d.speed;
    s.lvx += (s.tx - s.lx) * dt * 5.0 * d.speed - s.lvx * dt * 1.2;
    s.lvy += (s.ty - s.ly) * dt * 5.0 * d.speed - s.lvy * dt * 1.2;
    var lv = Math.hypot(s.lvx, s.lvy);
    if (lv > leadMax) { s.lvx *= leadMax / lv; s.lvy *= leadMax / lv; }
    s.lx += s.lvx * dt;
    s.ly += s.lvy * dt;

    var maxV = c.maxV * d.speed;
    var minV = c.minV * d.speed;
    var sep2 = c.sep2 * d.scale * d.scale;
    var fs = s.fish, allOut = true;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      var ax = (s.lx + f.ox * d.scale - f.x) * 6 * d.speed;
      var ay = (s.ly + f.oy * d.scale - f.y) * 6 * d.speed;
      for (var j = 0; j < fs.length; j++) {
        if (j === i) continue;
        var o = fs[j], dx = f.x - o.x, dy = f.y - o.y, d2 = dx * dx + dy * dy;
        if (d2 < sep2 && d2 > 0.01) {
          var push = (sep2 - d2) / sep2 * 120 * d.scale * d.speed / d2;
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
      // 群游鱼波动频率严格与限速后的实际游速 spv 成正比
      f.phase += dt * spv * (c.waveK || 0.82);
      if (s.exitDir > 0 ? f.x < W + 16 : f.x > -16) allOut = false;
    }

    // 整群游出边界渐隐后，重抽新的 1m~125m 固定景深层再从边缘平滑淡入
    if (s.exitDir !== 0 && allOut) {
      s.depth = Holo.pickDepth(rng);
      var nd = s.depth;
      var enterFrom = rng.sign();
      var sx0 = enterFrom > 0 ? -18 : W + 18;
      var sy0 = clamp(c.cy + rng.range(-10, 10), 16, 62);
      s.lx = sx0; s.ly = sy0;
      s.lvx = enterFrom * 12 * nd.speed; s.lvy = 0;
      s.tx = clamp(c.cx + rng.range(-30, 30), 30, W - 30);
      s.ty = sy0;
      s.exitDir = 0;
      s.passT = rng.range(12, 22);
      s.timer = rng.range(2.0, 3.6);
      for (i = 0; i < fs.length; i++) {
        fs[i].x = sx0 + fs[i].ox * nd.scale * 0.8;
        fs[i].y = sy0 + fs[i].oy * nd.scale * 0.8;
        fs[i].vx = enterFrom * 11 * nd.speed;
        fs[i].vy = 0;
      }
    }
  }

  /* ============================== 底栖鼠鱼 NPC ============================== */

  function makeCory(rng, x, depth) {
    return {
      x: x, dir: rng.sign(), rest: rng.range(0.4, 2.0),
      depth: depth || Holo.pickDepth(rng),
      speed: rng.range(7.0, 9.0), phase: rng() * TAU
    };
  }

  function updateCory(c, dt, rng) {
    var d = c.depth;
    var sw = 15 * d.scale;
    if (c.rest > 0) {
      c.rest -= dt;
      c.phase += dt * 3.0 * d.speed; // 停沙觅食时胡须与胸鳍保持轻慢探沙节奏（按景深缩放）
      return;
    }
    var cv = c.speed * d.speed;
    c.x += c.dir * cv * dt;
    c.phase += dt * cv * 1.25;
    if (c.x > 26 && c.x + sw < W - 26 && rng() < dt * 0.36) {
      c.rest = rng.range(0.7, 2.0);
      if (rng() < 0.35) c.dir = -c.dir;
    }
    // 游出画幅边缘渐隐后，重抽新的固定景深层再沿沙床平滑淡入
    if ((c.dir > 0 && c.x > W + 4) || (c.dir < 0 && c.x + sw < -4)) {
      c.depth = Holo.pickDepth(rng);
      c.dir = rng.sign();
      c.x = c.dir > 0 ? -15 * c.depth.scale - 2 : W + 2;
      c.rest = 0;
    }
  }

  /* ============================== 锤头鲨巡游（任意 1m~125m 图层） ============================== */

  function makeHammerhead(rng, depth, startX) {
    var d = depth || Holo.pickDepth(rng);
    var dir = startX != null ? 1 : rng.sign();
    var sw = 54 * d.scale;
    return {
      x: startX != null ? startX : (dir > 0 ? -sw - 10 : W + 10),
      y: rng.range(10, 28),
      dir: dir,
      depth: d,
      speed: 9.4 * rng.range(0.92, 1.08),
      phase: rng() * TAU,
      bob: rng() * TAU,
      wait: 0
    };
  }

  function updateHammerhead(h, dt, rng) {
    if (h.wait > 0) {
      h.wait -= dt;
      return;
    }
    var d = h.depth;
    var sw = 54 * d.scale;
    var hv = h.speed * d.speed;
    h.x += h.dir * hv * dt;
    // 锤头鲨：大洋掠食鲨初始准线低（waveK=0.34），高效甩尾几下即有极快航速
    h.phase += dt * hv * 0.34;
    if ((h.dir > 0 && h.x > W + 10) || (h.dir < 0 && h.x + sw < -10)) {
      h.depth = Holo.pickDepth(rng);
      h.dir = rng.sign();
      var nsw = 54 * h.depth.scale;
      h.x = h.dir > 0 ? -nsw - 8 : W + 8;
      h.y = rng.range(8, 30);
      h.wait = rng.range(7, 15);
    }
  }

  function drawHammerhead(g, h, t) {
    if (h.wait > 0 && !h.straight) return;
    var d = h.depth || Holo.DEPTH_LAYERS[2];
    var y = h.y + (h.straight ? 0 : Math.sin(h.phase * 0.36 + h.bob) * 1.5 * d.scale);
    if (h.straight) {
      HAMMER_LIVING.draw(g, h.x, y, { flipX: h.dir < 0, phase: h.phase, straight: true });
      return;
    }
    var fade = Holo.edgeFade(h.x, 54 * d.scale, W, 24);
    Holo.drawScaledLayer(g, h.x, y, 54, 17, 6, d.scale, d.alpha * fade, function (ctx, ox, oy) {
      HAMMER_LIVING.draw(ctx, ox, oy, {
        flipX: h.dir < 0,
        phase: h.phase
      });
    });
  }

  /* ============================== 浅海潜水员（五层任意景深巡游 + 呼吸气泡） ============================== */

  function makeDiver(rng, depth, startX) {
    var d = depth || Holo.pickDepth(rng);
    var dir = startX != null ? -1 : rng.sign();
    var sw = 44 * d.scale;
    return {
      x: startX != null ? startX : (dir > 0 ? -sw - 10 : W + 10),
      y: startX != null ? 19 : rng.range(18, 46),
      dir: dir,
      depth: d,
      speed: 5.8 * rng.range(0.92, 1.08),
      phase: rng() * TAU,
      bob: rng() * TAU,
      targetY: startX != null ? 24 : rng.range(18, 48),
      targetT: rng.range(4, 8),
      breathT: rng.range(1.0, 2.0),
      exhaleLeft: 0,
      exhaleGap: 0,
      wait: 0
    };
  }

  function updateDiver(dv, dt, rng, bubbles) {
    if (dv.wait > 0) {
      dv.wait -= dt;
      return;
    }
    var d = dv.depth;
    var sw = 44 * d.scale;
    dv.targetT -= dt;
    if (dv.targetT <= 0) {
      dv.targetT = rng.range(4, 8);
      dv.targetY = rng.range(16, 48);
    }
    dv.y += (dv.targetY - dv.y) * Math.min(1, dt * 0.45 * d.speed);

    var spd = dv.speed * d.speed;
    dv.x += dv.dir * spd * dt;
    // 潜水员脚蹼交替打水频率严格与瞬时游速成正比（悠闲踢水准线 waveK=0.40）
    dv.phase += dt * spd * 0.40;

    // 规律呼气：每隔 2.4~3.6 秒从呼吸调节器呼出一串 3~4 颗上升气泡
    var fade = Holo.edgeFade(dv.x, sw, W, 24);
    if (dv.exhaleLeft > 0) {
      dv.exhaleGap -= dt;
      if (dv.exhaleGap <= 0) {
        dv.exhaleLeft--;
        dv.exhaleGap = 0.11;
        if (fade > 0.25 && bubbles) {
          var drawY = dv.y + Math.sin(dv.phase * 0.45 + dv.bob) * 1.4 * d.scale;
          var mx = dv.dir > 0 ? dv.x + 39 * d.scale : dv.x + 4 * d.scale;
          var my = drawY + 7 * d.scale;
          bubbles.push({
            x: mx + rng.range(-0.8, 0.8),
            y: my,
            r: d.scale < 0.6 ? 1 : rng.int(1, 2),
            vy: rng.range(13, 19) * (0.55 + 0.45 * d.scale),
            ph: rng() * TAU,
            z: d.z,
            a: d.alpha * fade
          });
        }
      }
    } else {
      dv.breathT -= dt;
      if (dv.breathT <= 0) {
        dv.breathT = rng.range(2.4, 3.6);
        dv.exhaleLeft = rng.int(3, 4);
        dv.exhaleGap = 0;
      }
    }

    if ((dv.dir > 0 && dv.x > W + 10) || (dv.dir < 0 && dv.x + sw < -10)) {
      dv.depth = Holo.pickDepth(rng);
      dv.dir = rng.sign();
      var nsw = 44 * dv.depth.scale;
      dv.x = dv.dir > 0 ? -nsw - 8 : W + 8;
      dv.y = rng.range(16, 48);
      dv.targetY = dv.y;
      dv.exhaleLeft = 0;
      dv.wait = rng.range(8, 16);
    }
  }

  function drawDiver(g, dv) {
    if (dv.wait > 0 && !dv.straight) return;
    var d = dv.depth || Holo.DEPTH_LAYERS[3];
    var y = dv.y + (dv.straight ? 0 : Math.sin(dv.phase * 0.45 + dv.bob) * 1.4 * d.scale);
    if (dv.straight) {
      drawDiverCore(g, dv.x, y, dv.dir < 0, dv.phase, true);
      return;
    }
    var fade = Holo.edgeFade(dv.x, 44 * d.scale, W, 24);
    Holo.drawScaledLayer(g, dv.x, y, 44, 14, 7, d.scale, d.alpha * fade, function (ctx, ox, oy) {
      drawDiverCore(ctx, ox, oy, dv.dir < 0, dv.phase, false);
    });
  }

  /* ============================== 稀客系统 ============================== */

  function makeVisitorCtrl(rng) {
    return {
      active: null,
      wait: rng.range(6, 10),   // 首次稀客较快登场，之后每隔 18~30 秒随机造访
      lastIdx: -1
    };
  }

  function updateVisitor(vc, dt, rng) {
    var v = vc.active;
    if (!v) {
      vc.wait -= dt;
      if (vc.wait <= 0) {
        var idx = rng.int(0, VISITOR_KINDS.length - 1);
        if (VISITOR_KINDS.length > 1 && idx === vc.lastIdx) idx = (idx + 1) % VISITOR_KINDS.length;
        vc.lastIdx = idx;
        var k = VISITOR_KINDS[idx];
        var dir = rng.sign();
        var depth = Holo.pickDepth(rng);
        var sw = k.sprite.w * depth.scale;
        vc.active = {
          kind: k,
          depth: depth,
          dir: dir,
          x: dir > 0 ? -sw - 4 : W + 4,
          baseY: rng.range(k.yMin, k.yMax),
          slope: rng.range(-0.35, 0.35),
          speed: k.speed * rng.range(0.92, 1.08),
          age: 0,
          phase: rng() * TAU,
          ph: rng() * TAU
        };
      }
      return;
    }
    var d = v.depth;
    var vv = v.speed * d.speed;
    v.age += dt;
    v.x += v.dir * vv * dt;
    // 绿海龟划桨与蝠鲼振翅频率严格与实际游速 vv 成正比
    v.phase += dt * vv * (v.kind.waveK || 0.45);
    var sw2 = v.kind.sprite.w * d.scale;
    if ((v.dir > 0 && v.x > W + 8) || (v.dir < 0 && v.x + sw2 < -8)) {
      vc.active = null;
      vc.wait = rng.range(18, 30);
    }
  }

  // 稀客纵向位置的通用夹取范围（精灵盒左上角 y）；蝠鲼的盒子上下各多出一段翼面，用 VISITOR_KINDS 里各自的 yLim
  var VISITOR_Y_LIM = [4, 48];

  function drawVisitor(g, vc) {
    var v = vc.active;
    if (!v) return;
    var k = v.kind;
    var d = v.depth || Holo.DEPTH_LAYERS[2];
    // 慢起伏之上，蝠鲼叠加与振翅同相的升沉：翼上扬到顶时身体最低、下压到顶时身体最高
    var bob = Math.sin(v.phase * 0.48 + v.ph) * k.bobAmp * d.scale;
    if (k.heave) bob += Math.sin(v.phase) * k.heave * d.scale;
    var lim = k.yLim || VISITOR_Y_LIM;
    var y = clamp(v.baseY + bob + v.age * v.slope * d.speed, lim[0], lim[1]);
    var fade = Holo.edgeFade(v.x, k.sprite.w * d.scale, W, 24);
    Holo.drawScaledLayer(g, v.x, y, k.sprite.w, k.sprite.h, 7, d.scale, d.alpha * fade, function (ctx, ox, oy) {
      k.sprite.draw(ctx, ox, oy, {
        flipX: v.dir < 0,
        phase: v.phase
      });
    });
  }

  /* ================================ 登记 ================================ */

  Holo.defineScene({
    id: 'pixel-fish-tank-reef',
    name: 'Coral Reef Tank',
    nameZh: '像素鱼缸 · 珊瑚礁',
    description: '热带珊瑚礁生态：小丑鱼守着海葵，蓝吊、黄高鳍刺尾鱼与神仙鱼、七彩、红绿灯、鼠鱼各按习性游速共处，偶有绿海龟或蝠鲼巡游路过。',
    width: W,
    height: H,
    fps: 30,
    seed: 19,
    preload: function () { return assets.ready(); },

    create: function (env) {
      var rng = env.rng;
      var big = [
        makeFish(rng, KINDS.tang, null, Holo.DEPTH_LAYERS[4]),
        makeFish(rng, KINDS.tang, null, Holo.DEPTH_LAYERS[1]),
        makeFish(rng, KINDS.ytang, null, Holo.DEPTH_LAYERS[3]),
        makeFish(rng, KINDS.ytang, null, Holo.DEPTH_LAYERS[0]),
        makeFish(rng, KINDS.clown, 90, Holo.DEPTH_LAYERS[3]),
        makeFish(rng, KINDS.clown, 102, Holo.DEPTH_LAYERS[2]),
        // 迁移来的常驻观赏鱼 NPC
        makeFish(rng, KINDS.angel, null, Holo.DEPTH_LAYERS[2]),
        makeFish(rng, KINDS.angel, null, Holo.DEPTH_LAYERS[4]),
        makeFish(rng, KINDS.discus, null, Holo.DEPTH_LAYERS[3]),
        makeFish(rng, KINDS.discus, null, Holo.DEPTH_LAYERS[1])
      ];
      var chromisSchool = makeSchool(rng, {
        n: 9, cx: 74, cy: 24, rx: 58, ry: 11,
        spreadX: 11, spreadY: 5, sep2: 28, leadMax: 21, maxV: 28, minV: 8, waveK: 0.88
      }, Holo.DEPTH_LAYERS[1]);
      var neonSchool = makeSchool(rng, {
        n: 10, cx: 122, cy: 48, rx: 52, ry: 12,
        spreadX: 12, spreadY: 5, sep2: 24, leadMax: 17, maxV: 23, minV: 7, waveK: 0.98
      }, Holo.DEPTH_LAYERS[3]);
      var cories = [
        makeCory(rng, 76, Holo.DEPTH_LAYERS[2]),
        makeCory(rng, 98, Holo.DEPTH_LAYERS[3]),
        makeCory(rng, 118, Holo.DEPTH_LAYERS[4])
      ];
      var hammerhead = makeHammerhead(rng, Holo.DEPTH_LAYERS[2], 18);
      var diver = makeDiver(rng, Holo.DEPTH_LAYERS[4], 130);
      var visitor = makeVisitorCtrl(rng);
      var motes = [], bubbles = [], pops = [];
      var bubbleT = 0, i, m, b;

      // 悬浮的微粒：提示“这是水”而不画水
      for (i = 0; i < 44; i++) {
        motes.push({
          x: rng.range(6, W - 6), y: rng.range(6, H - 14),
          vx: rng.range(-1.4, 1.4), vy: rng.range(-2.0, -0.4), a: rng.range(0.3, 0.7)
        });
      }

      function update(dt) {
        for (i = 0; i < big.length; i++) updateFish(big[i], dt, rng);
        updateSchool(chromisSchool, dt, rng);
        updateSchool(neonSchool, dt, rng);
        for (i = 0; i < cories.length; i++) updateCory(cories[i], dt, rng);
        updateHammerhead(hammerhead, dt, rng);
        updateDiver(diver, dt, rng, bubbles);
        updateVisitor(visitor, dt, rng);

        for (i = 0; i < motes.length; i++) {
          m = motes[i];
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.y < 4) { m.y = H - 16; m.x = rng.range(6, W - 6); }
          if (m.x < 4) m.x = W - 5; else if (m.x > W - 4) m.x = 5;
        }

        bubbleT -= dt;
        if (bubbleT <= 0) {
          bubbleT = rng.range(0.2, 0.5);
          var srcX = rng() < 0.7 ? 139 : 29;
          bubbles.push({ x: srcX + rng.range(-2, 2), y: 85, r: rng.int(1, 3), vy: rng.range(16, 24), ph: rng() * TAU });
        }
        for (i = bubbles.length - 1; i >= 0; i--) {
          b = bubbles[i];
          b.y -= b.vy * dt;
          if (b.y <= 4) {
            pops.push({ x: Math.round(b.x), y: 4, life: 0.12 });
            bubbles.splice(i, 1);
          }
        }
        for (i = pops.length - 1; i >= 0; i--) {
          pops[i].life -= dt;
          if (pops[i].life <= 0) pops.splice(i, 1);
        }
      }

      function drawSchoolSprites(g, school, sprite, w, h) {
        var d = school.depth;
        var fs = school.fish;
        var minV = 6 * d.speed;
        for (var j = 0; j < fs.length; j++) {
          var f = fs[j];
          var fx = f.x - (w * d.scale) * 0.5;
          var fy = f.y - (h * d.scale) * 0.5;
          var fade = Holo.edgeFade(fx, w * d.scale, W, 24);
          var sx = clamp(Math.abs(f.vx) / Math.max(1, minV), 0.18, 1);
          Holo.drawScaledLayer(g, fx, fy, w, h, 3, d.scale, d.alpha * fade, function (ctx, ox, oy) {
            sprite.draw(ctx, ox, oy, {
              flipX: f.vx < 0,
              scaleX: sx,
              phase: f.phase
            });
          });
        }
      }

      function drawCoryAt(g, c, idx, t) {
        var d = c.depth;
        var cx = Math.round(c.x);
        var sy = surf(clamp(cx + 7.5 * d.scale, 10, W - 10));
        var cy = Math.round(sy - 6 * d.scale - (4 - d.z) * 2.2);
        var peck = c.rest > 0 ? Math.round(Math.max(0, Math.sin(c.phase * 2.2 + idx * 2.1))) : 0;
        var fade = Holo.edgeFade(cx, 15 * d.scale, W, 24);
        Holo.drawScaledLayer(g, cx, cy + peck, 15, 7, 4, d.scale, d.alpha * fade, function (ctx, ox, oy) {
          KINDS.cory.sprite.draw(ctx, ox, oy, {
            flipX: c.dir < 0,
            phase: c.phase,
            ampScale: c.rest > 0 ? 0.72 : 1.0
          });
          // 额外 1px 灵动口须尖（频率严格随 c.phase 同步）
          var bx = c.dir > 0 ? ox + 15 : ox - 1;
          var by = oy + 5 + Math.round(Math.sin(c.phase * 1.2 + idx * 1.7) * 0.9);
          ctx.fillStyle = '#d4c8b4';
          ctx.fillRect(bx, by, 1, 1);
          if (peck) {
            ctx.fillStyle = '#c9a86a';
            ctx.fillRect(bx + c.dir, oy + 6 - (Math.floor(c.phase * 2.5 + idx) & 1), 1, 1);
          }
        });
      }

      function drawDepthLayer(g, z, t) {
        if (hammerhead.depth.z === z) drawHammerhead(g, hammerhead, t);
        if (diver.depth.z === z) drawDiver(g, diver);
        if (visitor.active && visitor.active.depth.z === z) drawVisitor(g, visitor);
        if (chromisSchool.depth.z === z) drawSchoolSprites(g, chromisSchool, KINDS.chromis.sprite, 11, 6);
        if (neonSchool.depth.z === z) drawSchoolSprites(g, neonSchool, KINDS.neon.sprite, 12, 5);
        var layerBig = [];
        for (var j = 0; j < big.length; j++) if (big[j].depth.z === z) layerBig.push(big[j]);
        layerBig.sort(function (p, q) { return p.y - q.y; });
        for (j = 0; j < layerBig.length; j++) drawFish(g, layerBig[j], t);
        for (j = 0; j < cories.length; j++) if (cories[j].depth.z === z) drawCoryAt(g, cories[j], j, t);
        for (j = 0; j < bubbles.length; j++) {
          var bb = bubbles[j];
          if ((bb.z == null ? 4 : bb.z) !== z) continue;
          g.globalAlpha = bb.a == null ? 1 : bb.a;
          BUBBLE[bb.r - 1].draw(g, bb.x + Math.sin(t * 5.2 + bb.ph) * 1.4 - bb.r / 2, bb.y - bb.r / 2);
        }
        g.globalAlpha = 1;
      }

      function draw(g, t) {
        for (i = 0; i < motes.length; i++) {
          m = motes[i];
          g.globalAlpha = m.a;
          g.fillStyle = '#5ee8ff';
          g.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
        }
        g.globalAlpha = 1;

        // ---- 图层 0（125m 极远景）：独立背景 PNG + 远海草 + 125m 生物 ----
        Holo.drawImageLayer(g, BG_LAYERS[0], BG_ALPHAS[0]);
        drawKelpAt(g, 0, t);
        drawDepthLayer(g, 0, t);

        // ---- 图层 1（64m 远中景）：独立背景 PNG + 64m 海草 + 64m 生物 ----
        Holo.drawImageLayer(g, BG_LAYERS[1], BG_ALPHAS[1]);
        drawKelpAt(g, 1, t);
        drawDepthLayer(g, 1, t);

        // ---- 图层 2（27m 中景）：独立背景 PNG + 右侧粉海葵 + 27m 生物 ----
        Holo.drawImageLayer(g, BG_LAYERS[2], BG_ALPHAS[2]);
        drawAnemone(g, ANEMONES[1], t, 'back');
        drawAnemone(g, ANEMONES[1], t, 'front');
        drawDepthLayer(g, 2, t);

        // ---- 图层 3（8m 近中景）：独立背景 PNG + 橘色小海葵 + 中央大海葵 + 8m 海草 + 8m 生物 ----
        Holo.drawImageLayer(g, BG_LAYERS[3], BG_ALPHAS[3]);
        drawAnemone(g, ANEMONES[2], t, 'back');
        drawAnemone(g, ANEMONES[2], t, 'front');
        drawAnemone(g, ANEMONES[0], t, 'back');
        drawKelpAt(g, 3, t);
        drawDepthLayer(g, 3, t);
        drawAnemone(g, ANEMONES[0], t, 'front');

        // ---- 图层 4（1m 贴近前景）：1m 生物与近景气泡 + 独立前景 PNG + 前景海草 ----
        drawDepthLayer(g, 4, t);
        for (i = 0; i < pops.length; i++) POP.draw(g, pops[i].x - 1, pops[i].y - 1);
        Holo.drawImageLayer(g, BG_LAYERS[4], BG_ALPHAS[4]);
        drawKelpAt(g, 4, t);
      }

      // 盲测标本：把每个物种按场景里同样的画法单独画在透明画布上（头朝右），
      // 供 tools/verify/export.html 导出剪影 / 彩色图。shape:false 的小鱼不做剪影验收。
      var specimens = {
        clown:      { label: '小丑鱼', draw: function (g) { KINDS.clown.sprite.draw(g, 80, 40, { straight: true }); } },
        tang:       { label: '蓝吊', draw: function (g) { KINDS.tang.sprite.draw(g, 80, 40, { straight: true }); } },
        ytang:      { label: '黄高鳍刺尾鱼', draw: function (g) { KINDS.ytang.sprite.draw(g, 80, 40, { straight: true }); } },
        chromis:    { label: '青魔鱼', shape: false, draw: function (g) { KINDS.chromis.sprite.draw(g, 80, 40, { straight: true }); } },
        angel:      { label: '神仙鱼', draw: function (g) { KINDS.angel.sprite.draw(g, 80, 40, { straight: true }); } },
        discus:     { label: '七彩神仙鱼', draw: function (g) { KINDS.discus.sprite.draw(g, 80, 40, { straight: true }); } },
        neon:       { label: '红绿灯鱼', shape: false, draw: function (g) { KINDS.neon.sprite.draw(g, 80, 40, { straight: true }); } },
        cory:       { label: '鼠鱼', shape: false, draw: function (g) { KINDS.cory.sprite.draw(g, 80, 40, { straight: true }); } },
        hammerhead: { label: '锤头鲨', draw: function (g) { drawHammerhead(g, { x: 64, y: 40, dir: 1, phase: 0, bob: 0, wait: 0, straight: true }, 0); } },
        diver:      { label: '潜水员', draw: function (g) { drawDiver(g, { x: 74, y: 42, dir: 1, phase: 0, bob: 0, wait: 0, straight: true }); } },
        turtle:     { label: '绿海龟', draw: function (g) { VISITOR_KINDS[0].sprite.draw(g, 70, 40, { straight: true }); } },
        manta:      { label: '蝠鲼', draw: function (g) {
          // 侧视扁平蝠鲼单帧只看得到一侧翼；波动沿翼展传播，取「上扬到位 · 鞭形过渡 · 下压到位」三姿态并排（头朝右）
          VISITOR_KINDS[1].sprite.draw(g, 18, 36, { phase: Math.PI / 2 + 1.4 });
          VISITOR_KINDS[1].sprite.draw(g, 72, 36, { phase: 0.7 });
          VISITOR_KINDS[1].sprite.draw(g, 126, 36, { phase: Math.PI * 1.5 + 1.4 });
        } }
      };

      return { update: update, draw: draw, specimens: specimens };
    }
  });
})(window.Holo);
