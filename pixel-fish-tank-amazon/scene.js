/*!
 * pixel-fish-tank-amazon/scene.js —— 像素鱼缸 · 亚马逊（192 × 108，30 帧/秒）
 * ==========================================================================
 * 画幅 16:9，在 1920 × 1080 的屏上正好整数放大 10 倍，逐像素对齐。
 *
 * 全息约束：黑色即透明，不画茶色黑水背景与玻璃缸壁，只画亚马逊洪泛林（Igapó /
 * Várzea）真实河床地貌与原生生物：水下板根与枯木、厚实落叶层、皇冠草、顶部垂落的
 * 浮萍水葫芦根须、巨骨舌鱼、红腹食人鱼群、红尾猫鱼、淡水珍珠魟，以及偶有造访的稀客
 * （亚马逊粉红河豚、电鳗）。
 *
 * 游速按真实体型与生态习性校准（大型底栖/巨型鱼缓慢沉稳，食人鱼群紧凑敏捷）：
 *   巨骨舌鱼 (4.2 px/s，定时浮头呼吸吐泡) < 淡水珍珠魟 (4.6，贴底起伏滑行+歇息)
 *   < 红尾猫鱼 (5.2，慢速贴底巡航) < 电鳗稀客 (5.8，臀鳍波浪推进+偶发微弱电弧)
 *   < 亚马逊粉红河豚稀客 (7.6，灵活绕木巡游) < 红腹食人鱼群 (10~19，集群巡游+短促冲刺)
 * ==========================================================================
 */
(function (Holo) {
  'use strict';

  var W = 192, H = 108, CX = 96;
  var X_MIN = 8, X_MAX = 184;
  var TAU = Math.PI * 2;
  var clamp = Holo.util.clamp;

  /* ================================ 精灵 ================================ */

  var P = {
    k: '#140c06',   // 眼珠
    w: '#fff9ed',   // 亮白（牙齿、腹面、侧线）
    y: '#ffd95e',   // 金黄眼环
    // 巨骨舌鱼：深青灰装甲鳞 + 后半身鲜红鳞缘
    a: '#24362d',   // 深暗青绿
    g: '#436954',   // 橄榄青鳞
    G: '#72a384',   // 亮青绿鳞光
    r: '#c9242b',   // 暗猩红
    R: '#ff3b38',   // 亮红尾鳞 / 鱼腹红
    // 红腹食人鱼：金属银灰背 + 猩红橙腹
    s: '#92acc2',   // 银灰
    S: '#d8ebf7',   // 银白背光
    o: '#ff7b24',   // 亮橙（红尾猫鱼尾、食人鱼喉）
    // 红尾猫鱼：深褐背 + 乳白侧带 + 橙红尾
    d: '#4f3b2e',   // 深褐背
    b: '#7a5f4c',   // 暖褐高光
    c: '#dfd3be',   // 乳白阴影
    // 淡水珍珠魟：暖褐圆盘 + 橙黄黑圈珍珠斑
    O: '#ffae2b',   // 珍珠斑亮橙黄
    t: '#786240',   // 魟鱼细尾
    // 亚马逊粉红河豚：标志性暖粉红
    p: '#e87aa6',   // 柔粉红
    P: '#ffb3d1',   // 亮粉高光
    // 气泡
    B: '#c8f5ff'
  };

  function sp(rows) { return Holo.makeSprite(rows, P); }

  // 巨骨舌鱼（朝右，34×9）：修长鱼雷体型，背鳍与臀鳍靠后，后半身缀满鲜红鳞纹
  var ARAPAIMA_A = [
    '......rrgG........................',
    '...rrRrggGGGGGGGGGGggggaa.........',
    '.rrRRrgggGGgGGgGGgGGGGGGgggaaa....',
    'rRRRrrgRgGRgGGgGGgGGGGGGGGGGgyka..',
    'rRRrrggRgGRgGgGgGgGGGGGGGGGGgggGga',
    '.rrRrrgRgGRgGGGGGGGGGGGGGGggggga..',
    '...rrRrrgRggGgggggggwwwwwgg.......',
    '......rrrgg.......ww..............',
    '..................................'
  ];
  var ARAPAIMA_B = [
    '..................................',
    '......rrgG........................',
    '...rrRrggGGGGGGGGGGggggaa.........',
    '.rrRRrgggGGgGGgGGgGGGGGGgggaaa....',
    'rRRRrrgRgGRgGGgGGgGGGGGGGGGGgyka..',
    'rRRrrggRgGRgGgGgGgGGGGGGGGGGgggGga',
    '.rrRrrgRgGRgGGGGGGGGGGGGGGggggga..',
    '...rrRrrgRggGgggggggwwwwwgg.......',
    '......rrrgg.......ww..............'
  ];

  // 红腹食人鱼（朝右，12×7）：短粗高身、突出的斗牛犬下颌与白齿、金属银背、鲜红橙腹
  var PIRANHA_A = [
    '....sss.....',
    '.s.sSSSs....',
    'ssgSSsSsyg..',
    'gggsSRRRRkw.',
    '.s.rrRRRRRw.',
    '...oRRRRRo..',
    '.....rr.....'
  ];
  var PIRANHA_B = [
    '....sss.....',
    '..ssSSSs....',
    '.sgSSsSsyg..',
    '.ggsSRRRRkw.',
    '..srrRRRRRw.',
    '...oRRRRRo..',
    '.....rr.....'
  ];

  // 红尾猫鱼 / 招财猫（朝右，24×8）：深褐背、醒目乳白侧带与白腹、火红尾鳍；长胡须动态绘制
  var REDTAIL_A = [
    '..........oo............',
    'oo.......bbbbbb.........',
    'oRRb..bbddddddddbb......',
    'oRRRbdddddddddddddbbkd..',
    'oRRbwwwwwwwwwwwwwwwwddb.',
    '.oo..ccwwwwwwwwwwwwcc...',
    '.........cc.....cc......',
    '........................'
  ];
  var REDTAIL_B = [
    '..........oo............',
    '.oo......bbbbbb.........',
    '.oRRb.bbddddddddbb......',
    '.oRRRdddddddddddddbbkd..',
    '.oRRbwwwwwwwwwwwwwwwddb.',
    '..oo.ccwwwwwwwwwwwwcc...',
    '.........cc.....cc......',
    '........................'
  ];

  // 淡水珍珠魟（朝右，18×6）：低伏圆盘，背上镶嵌橙黄黑圈“珍珠眼斑”，盘缘波浪起伏
  var RAY_A = [
    '.........yk.......',
    '.......ddbbdd.....',
    '....bdOyObOyObd...',
    'tttbbbdddddbbbbbb.',
    '.....wwwwwwwwwww..',
    '........wwwww.....'
  ];
  var RAY_B = [
    '.........yk.......',
    '.......ddbbdd.....',
    '....bdOyObOyObd...',
    'tttbbbbbbbbbbbbbb.',
    '....wwbddbbddbbw..',
    '.......wwwwwww....'
  ];

  // 稀客：亚马逊粉红河豚 Boto（朝右，36×11）：细长吻部、圆额隆、低矮长背脊、3 帧尾鳍摆动
  var BOTO_A = [
    'pp..................................',
    '.ppp................................',
    '..ppp..........ppppppp..............',
    '...pppp....ppppPPPPPPPppp...........',
    '....pppppppPPPPPPPPPPPPPPpp.........',
    '......ppppPPPPPPPPPPPPPppkpp........',
    '.........ppwwwwwwwwwwwwwwppppppppp..',
    '............wwwwwPPwwwww...pppppp...',
    '.................PPp................',
    '..................pp................',
    '....................................'
  ];
  var BOTO_B = [
    '....................................',
    '....................................',
    '...............ppppppp..............',
    '...........ppppPPPPPPPppp...........',
    'pppp..pppppPPPPPPPPPPPPPPpp.........',
    '.pppppppppPPPPPPPPPPPPPppkpp........',
    '.........ppwwwwwwwwwwwwwwppppppppp..',
    '............wwwwwPPwwwww...pppppp...',
    '.................PPp................',
    '..................pp................',
    '....................................'
  ];
  var BOTO_C = [
    '....................................',
    '....................................',
    '...............ppppppp..............',
    '...........ppppPPPPPPPppp...........',
    '......pppppPPPPPPPPPPPPPPpp.........',
    '....ppppppPPPPPPPPPPPPPppkpp........',
    '...pppp..ppwwwwwwwwwwwwwwppppppppp..',
    '..ppp.......wwwwwPPwwwww...pppppp...',
    '.ppp.............PPp................',
    'pp................pp................',
    '....................................'
  ];

  var BUBBLE = [['w'], ['wB', 'BB'], ['.w.', 'B.B', '.B.']].map(sp);

  var ARAPAIMA_FRAMES = [sp(ARAPAIMA_A), sp(ARAPAIMA_B)];
  var PIRANHA_FRAMES = [sp(PIRANHA_A), sp(PIRANHA_B)];
  var REDTAIL_FRAMES = [sp(REDTAIL_A), sp(REDTAIL_B)];
  var RAY_FRAMES = [sp(RAY_A), sp(RAY_B)];
  var BOTO_FRAMES = [sp(BOTO_A), sp(BOTO_B), sp(BOTO_C)];

  /* ======================== 亚马逊洪泛林河床地貌 ======================== */

  var SILT = { light: '#be894e', mid: '#8f5f31', dark: '#5c3a1d', deep: '#361f0e' };
  var WOOD = { hi: '#b57b45', mid: '#7d4d27', lo: '#472812' };
  var PEBBLE = { hi: '#a39382', mid: '#6e6155', lo: '#3d342d' };
  var LEAF_PAL = ['#d68b38', '#b85d24', '#8f3d17', '#e6b255', '#a6632b'];

  /** 河床沙面高度：中部略平缓、两端自然沉入黑水。 */
  function surf(x) { return 97 + 0.0014 * (x - CX) * (x - CX); }

  function branch(g, x0, y0, x1, y1, r0, r1) {
    var steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
    for (var s = 0; s <= steps; s++) {
      var t = s / steps;
      var cx = x0 + (x1 - x0) * t, cy = y0 + (y1 - y0) * t;
      var r = r0 + (r1 - r0) * t, ir = Math.ceil(r);
      for (var dy = -ir; dy <= ir; dy++) {
        for (var dx = -ir; dx <= ir; dx++) {
          if (dx * dx + dy * dy > r * r) continue;
          g.fillStyle = dy <= -r * 0.42 ? WOOD.hi : (dy >= r * 0.45 ? WOOD.lo : WOOD.mid);
          g.fillRect(Math.round(cx + dx), Math.round(cy + dy), 1, 1);
        }
      }
    }
  }

  function pebble(g, cx, h, w) {
    var base = Math.round(surf(cx)) + 1;
    for (var j = 0; j < h; j++) {
      var half = Math.round(w / 2 * (0.55 + 0.45 * Math.sqrt((j + 1) / h)));
      for (var i = -half; i < half; i++) {
        g.fillStyle = j === 0 ? PEBBLE.hi : (j >= h - 1 || i >= half - 1 ? PEBBLE.lo : PEBBLE.mid);
        g.fillRect(cx + i, base - h + j, 1, 1);
      }
    }
  }

  /** 河底落叶（洪泛林 Igapó 最典型的河床铺垫）。 */
  function drawLeafCluster(g, rng, cx, count) {
    for (var k = 0; k < count; k++) {
      var lx = Math.round(cx + rng.range(-10, 10));
      var ly = Math.round(surf(lx)) - rng.int(0, 2);
      var w = rng.int(3, 6);
      var c1 = rng.pick(LEAF_PAL);
      g.fillStyle = c1;
      g.fillRect(lx, ly, w, 1);
      if (w >= 4) {
        g.fillStyle = '#e8ba62';
        g.fillRect(lx + 1, ly - 1, w - 2, 1);
      }
    }
  }

  /** 静态地形：洪泛林浸水树干、交错板根、枯枝、河沙、鹅卵石与厚落叶层。 */
  function buildGround(rng) {
    var cv = Holo.el('canvas');
    cv.width = W;
    cv.height = H;
    var g = cv.getContext('2d');
    var x, y;

    // 河沙与河泥
    for (x = 0; x < W; x++) {
      var top = Math.round(surf(x));
      for (y = top; y < H; y++) {
        var d = y - top, n = rng(), c;
        if (d === 0) c = n < 0.55 ? SILT.light : SILT.mid;
        else if (d < 3) c = n < 0.16 ? SILT.light : SILT.mid;
        else c = n < 0.09 ? SILT.mid : (n > 0.88 ? SILT.deep : SILT.dark);
        g.fillStyle = c;
        g.fillRect(x, y, 1, 1);
      }
    }

    // 左侧：浸在水里的雨林巨树树干与盘错板根（从水面之上一直扎入河床）
    branch(g, 6, -4, 18, 104, 5.2, 6.2);      // 贯通水面而下的主干
    branch(g, 16, 60, 50, 102, 3.0, 1.4);     // 向右伸展的大板根
    branch(g, 18, 76, 74, 98, 2.4, 1.0);      // 贴地长根
    branch(g, 13, 38, 44, 56, 2.3, 0.9);      // 中层横枝
    branch(g, 32, 49, 54, 41, 1.5, 0.8);      // 细枝杈
    branch(g, 12, 70, 2, 100, 2.4, 1.2);      // 向左扎入沙里的侧根
    // 主干竖向树皮纹理，避免大片单色显得生硬
    g.fillStyle = WOOD.lo;
    for (y = 0; y < 98; y += 3) {
      var bx = Math.round(6 + (18 - 6) * (y / 104));
      g.fillRect(bx - 1, y, 1, 2);
      if (y % 6 === 0) g.fillRect(bx + 2, y + 1, 1, 2);
    }

    // 右侧：沉入河底的倒木与枯枝
    branch(g, 188, 76, 134, 99, 3.6, 1.4);    // 斜卧倒木主干
    branch(g, 162, 87, 142, 68, 2.1, 0.9);    // 向上斜指的枯枝
    branch(g, 152, 78, 166, 66, 1.3, 0.7);    // 小分叉
    branch(g, 174, 82, 186, 56, 2.2, 1.0);    // 右边缘入水根须

    // 中部零星沉枝与鹅卵石
    branch(g, 92, 99, 118, 92, 1.8, 0.9);
    pebble(g, 56, 4, 9);
    pebble(g, 88, 3, 8);
    pebble(g, 134, 4, 10);
    pebble(g, 166, 4, 9);

    // 河床上丰富的落叶层（热带榄仁叶等枯叶）
    drawLeafCluster(g, rng, 38, 7);
    drawLeafCluster(g, rng, 72, 9);
    drawLeafCluster(g, rng, 108, 10);
    drawLeafCluster(g, rng, 146, 8);
    drawLeafCluster(g, rng, 172, 5);
    return cv;
  }

  /* ==================== 皇冠草（Echinodorus）与垂落浮根 ==================== */

  // 亚马逊原生皇冠草莲座
  var SWORDS = [
    { x: 46, leaves: [[-60, 14], [-34, 21], [-8, 26], [18, 22], [44, 16], [64, 11]], c: ['#166134', '#33ba64', '#b4f5a4'] },
    { x: 162, leaves: [[-62, 13], [-32, 19], [-4, 24], [24, 18], [52, 13]], c: ['#166134', '#33ba64', '#b4f5a4'], front: true },
    { x: 122, leaves: [[-54, 11], [-22, 16], [8, 18], [38, 13]], c: ['#1b6e3a', '#44cc72', '#c8fab8'] }
  ];

  function drawSword(g, r, t) {
    var base = Math.round(surf(r.x));
    for (var k = 0; k < r.leaves.length; k++) {
      var ang = r.leaves[k][0] * Math.PI / 180, len = r.leaves[k][1];
      for (var i = 0; i <= len; i++) {
        var f = i / len;
        var sway = Math.sin(t * 1.05 + k * 1.2 + r.x * 0.1) * f * f * 2.8 * Math.abs(Math.sin(ang));
        var x = Math.round(r.x + Math.sin(ang) * i + sway);
        var y = base - Math.round(Math.cos(ang) * i);
        var w = (f > 0.82 || f < 0.12) ? 1 : 3;
        g.fillStyle = r.c[f < 0.35 ? 0 : (f > 0.84 ? 2 : 1)];
        g.fillRect(x - (w >> 1), y, w, 1);
      }
    }
  }

  // 水面浮生植物（水葫芦 / 大薸）垂入水中的细密根帘（顶部边缘，留黑透明）
  var HANG_ROOTS = [
    { x: 18, len: 16, ph: 0.4 }, { x: 22, len: 12, ph: 1.5 }, { x: 27, len: 18, ph: 2.3 },
    { x: 31, len: 10, ph: 3.1 }, { x: 36, len: 14, ph: 0.9 }, { x: 42, len: 9, ph: 4.0 },
    { x: 146, len: 11, ph: 1.8 }, { x: 151, len: 17, ph: 2.9 }, { x: 156, len: 13, ph: 0.5 },
    { x: 162, len: 19, ph: 3.7 }, { x: 168, len: 14, ph: 1.2 }, { x: 174, len: 11, ph: 4.6 },
    { x: 179, len: 15, ph: 2.1 }
  ];

  function drawHangingRoots(g, t) {
    // 顶部隐约可见的浮叶托底（1~2 像素细边）
    g.fillStyle = '#389e4c';
    g.fillRect(15, 0, 29, 2);
    g.fillRect(144, 0, 38, 2);
    g.fillStyle = '#8be87e';
    g.fillRect(17, 0, 12, 1);
    g.fillRect(32, 0, 10, 1);
    g.fillRect(148, 0, 14, 1);
    g.fillRect(166, 0, 13, 1);

    for (var i = 0; i < HANG_ROOTS.length; i++) {
      var hr = HANG_ROOTS[i];
      for (var j = 2; j < hr.len; j++) {
        var f = j / hr.len;
        var sw = Math.sin(t * 1.15 + hr.ph + j * 0.2) * f * 2.2 + f * 1.4; // 略向右顺流飘摆
        var rx = Math.round(hr.x + sw);
        g.fillStyle = f < 0.35 ? '#8f7245' : (f < 0.75 ? '#6e5633' : '#4a3820');
        g.fillRect(rx, j, 1, 1);
      }
    }
  }

  /* ============================== 巨骨舌鱼（含浮头换气） ============================== */

  function makeArapaima(rng) {
    return {
      x: 42, y: 26, dir: 1,
      speed: 4.2,             // 2~3 米巨型鱼，庄重慢游
      phase: 0, bob: rng() * TAU,
      targetY: 26, targetT: 4,
      turnT: 14, turn: 0, turned: false,
      breathTimer: rng.range(11, 17),
      breathing: 0            // 0=巡航，1=上浮吸气，2=吐泡下潜
    };
  }

  function updateArapaima(a, dt, rng, bubbles) {
    var dur = 0.56;
    if (a.breathing === 0) {
      a.breathTimer -= dt;
      if (a.breathTimer <= 0 && a.turn <= 0 && a.x > 30 && a.x < W - 64) {
        a.breathing = 1;
        a.targetY = 6;        // 巨骨舌鱼是专性呼吸空气鱼类，定期上浮换气
      } else {
        a.targetT -= dt;
        if (a.targetT <= 0) {
          a.targetT = rng.range(4, 7.5);
          a.targetY = rng.range(18, 44);
        }
      }
    } else if (a.breathing === 1) {
      a.targetY = 6;
      if (a.y <= 8.5) {
        a.breathing = 2;
        a.breathTimer = rng.range(16, 25);
        a.targetY = rng.range(24, 42);
        // 换气时在嘴部冒出一串气泡
        var mx = a.dir > 0 ? a.x + 32 : a.x + 2;
        for (var k = 0; k < 5; k++) {
          bubbles.push({
            x: mx + rng.range(-3, 3), y: a.y + rng.range(1, 5),
            r: rng.int(1, 3), vy: rng.range(10, 16), ph: rng() * TAU
          });
        }
      }
    } else if (a.breathing === 2) {
      if (a.y >= 18) a.breathing = 0;
    }

    var yRate = a.breathing === 1 ? 1.15 : 0.55;
    a.y += (a.targetY - a.y) * Math.min(1, dt * yRate);

    if (a.turn <= 0) {
      a.turnT -= dt;
      var atEdge = (a.dir > 0 && a.x + 34 > X_MAX - 2) || (a.dir < 0 && a.x < X_MIN + 2);
      if (atEdge || (a.turnT <= 0 && a.breathing === 0)) {
        a.turn = dur;
        a.turnT = rng.range(14, 24);
      }
    }

    var v = a.speed;
    if (a.turn > 0) {
      a.turn -= dt;
      var p = 1 - Math.max(0, a.turn) / dur;
      if (p >= 0.5 && !a.turned) { a.turned = true; a.dir = -a.dir; }
      v *= 1 - 2 * p;
    } else {
      a.turned = false;
    }
    a.x += a.dir * v * dt;
    a.phase += dt * (3.2 + Math.abs(v) * 0.35);
  }

  function drawArapaima(g, a, t) {
    var frame = Math.floor(a.phase / Math.PI) % 2;
    var sx = 1;
    if (a.turn > 0) {
      var p = 1 - Math.max(0, a.turn) / 0.56;
      sx = Math.max(0.14, Math.abs(Math.cos(p * Math.PI)));
    }
    ARAPAIMA_FRAMES[frame].draw(g, a.x, a.y + Math.sin(t * 1.15 + a.bob) * 0.7, {
      flipX: a.dir < 0,
      scaleX: sx
    });
  }

  /* ============================== 红尾猫鱼（底栖慢巡航） ============================== */

  function makeRedtail(rng) {
    return {
      x: 108, y: 78, dir: -1,
      speed: 5.2,             // 大型底栖鲶鱼，沉稳缓慢贴底巡航
      phase: rng() * TAU, bob: rng() * TAU,
      targetY: 78, targetT: 3,
      turnT: 12, turn: 0, turned: false
    };
  }

  function updateRedtail(c, dt, rng) {
    var dur = 0.46;
    c.targetT -= dt;
    if (c.targetT <= 0) {
      c.targetT = rng.range(3.5, 6.5);
      c.targetY = rng.range(72, 85);
    }
    c.y += (c.targetY - c.y) * Math.min(1, dt * 0.65);

    if (c.turn <= 0) {
      c.turnT -= dt;
      var atEdge = (c.dir > 0 && c.x + 24 > X_MAX - 10) || (c.dir < 0 && c.x < X_MIN + 18);
      if (atEdge || c.turnT <= 0) {
        c.turn = dur;
        c.turnT = rng.range(10, 18);
      }
    }

    var v = c.speed;
    if (c.turn > 0) {
      c.turn -= dt;
      var p = 1 - Math.max(0, c.turn) / dur;
      if (p >= 0.5 && !c.turned) { c.turned = true; c.dir = -c.dir; }
      v *= 1 - 2 * p;
    } else {
      c.turned = false;
    }
    c.x += c.dir * v * dt;
    c.phase += dt * (4.0 + Math.abs(v) * 0.42);
  }

  function drawRedtail(g, c, t) {
    var frame = Math.floor(c.phase / Math.PI) % 2;
    var sx = 1;
    if (c.turn > 0) {
      var p = 1 - Math.max(0, c.turn) / 0.46;
      sx = Math.max(0.14, Math.abs(Math.cos(p * Math.PI)));
    }
    var y = c.y + Math.sin(t * 1.4 + c.bob) * 0.6;
    REDTAIL_FRAMES[frame].draw(g, c.x, y, { flipX: c.dir < 0, scaleX: sx });
    // 长长的招牌鲶鱼须（平滑向前垂展并随水轻摆）
    if (sx > 0.85) {
      var mx = Math.round(c.dir > 0 ? c.x + 23 : c.x);
      var my = Math.round(y + 4);
      var sway = Math.sin(t * 2.4 + c.bob) * 0.6;
      g.fillStyle = '#e8dcc8';
      g.fillRect(mx + c.dir, my, 1, 1);
      g.fillRect(mx + c.dir * 2, my, 1, 1);
      g.fillRect(mx + c.dir * 3, Math.round(my + 1 + sway * 0.5), 1, 1);
      g.fillRect(mx + c.dir * 4, Math.round(my + 2 + sway), 1, 1);
      g.fillStyle = '#a8967c';
      g.fillRect(mx + c.dir, my + 2, 1, 1);
      g.fillRect(mx + c.dir * 2, my + 2, 1, 1);
    }
  }

  /* ============================== 淡水珍珠魟（贴底波浪滑行） ============================== */

  function makeRay(rng) {
    return {
      x: 68, dir: 1,
      speed: 4.6,             // 贴着沙床与落叶起伏慢游，偶尔停下伏底
      rest: 0, lift: 0,
      phase: rng() * TAU,
      lo: 36, hi: 138
    };
  }

  function updateRay(r, dt, rng) {
    if (r.rest > 0) {
      r.rest -= dt;
      r.lift = Math.max(0, r.lift - dt * 3.5);
      return;
    }
    r.lift = Math.min(3.5, r.lift + dt * 3.0);
    r.x += r.dir * r.speed * dt;
    r.phase += dt * 5.2;
    if (r.x < r.lo) { r.dir = 1; r.rest = rng.range(1.2, 3.0); }
    else if (r.x > r.hi) { r.dir = -1; r.rest = rng.range(1.2, 3.0); }
    else if (rng() < dt * 0.22) {
      r.rest = rng.range(1.4, 3.2);
      if (rng() < 0.45) r.dir = -r.dir;
    }
  }

  function drawRay(g, r, t) {
    var frame = r.rest > 0 ? 0 : (Math.floor(r.phase / Math.PI) % 2);
    var groundY = surf(r.x + 9);
    var hover = r.lift + (r.rest > 0 ? 0 : Math.sin(t * 2.4) * 0.8);
    RAY_FRAMES[frame].draw(g, r.x, groundY - 5 - hover, { flipX: r.dir < 0 });
  }

  /* ============================== 红腹食人鱼群 ============================== */

  function makePiranhaShoal(rng, n) {
    var s = { tx: CX + 14, ty: 54, timer: 0, lx: CX + 14, ly: 54, lvx: 0, lvy: 0, burst: 0, fish: [] };
    for (var i = 0; i < n; i++) {
      s.fish.push({
        x: CX + 14 + rng.range(-16, 16), y: 54 + rng.range(-8, 8),
        vx: rng.range(-6, 6), vy: 0,
        ox: rng.range(-16, 16), oy: rng.range(-8, 8),
        phase: rng() * TAU
      });
    }
    return s;
  }

  /** 红腹食人鱼集群行动：中速紧凑巡航，偶尔短促加速转向（伏击/追逐习性）。 */
  function updatePiranhaShoal(s, dt, rng) {
    s.timer -= dt;
    if (s.burst > 0) s.burst -= dt;
    if (s.timer <= 0) {
      s.timer = rng.range(1.6, 3.6);
      var a = rng() * TAU, r = Math.sqrt(rng());
      s.tx = clamp(CX + Math.cos(a) * r * 62, 34, W - 36);
      s.ty = clamp(54 + Math.sin(a) * r * 16, 32, 70);
      if (rng() < 0.28) s.burst = rng.range(0.6, 1.1);
    }
    var leadMax = s.burst > 0 ? 19 : 13.5;
    s.lvx += (s.tx - s.lx) * dt * 4.4 - s.lvx * dt * 1.15;
    s.lvy += (s.ty - s.ly) * dt * 4.4 - s.lvy * dt * 1.15;
    var lv = Math.hypot(s.lvx, s.lvy);
    if (lv > leadMax) { s.lvx *= leadMax / lv; s.lvy *= leadMax / lv; }
    s.lx += s.lvx * dt;
    s.ly += s.lvy * dt;

    var maxV = s.burst > 0 ? 22 : 16;
    var fs = s.fish;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      var ax = (s.lx + f.ox - f.x) * 5.2, ay = (s.ly + f.oy - f.y) * 5.2;
      for (var j = 0; j < fs.length; j++) {
        if (j === i) continue;
        var o = fs[j], dx = f.x - o.x, dy = f.y - o.y, d2 = dx * dx + dy * dy;
        if (d2 < 90 && d2 > 0.01) {           // 体型比灯鱼大，保持更宽间距
          var push = (90 - d2) / 90 * 140 / d2;
          ax += dx * push;
          ay += dy * push;
        }
      }
      f.vx += ax * dt;
      f.vy += ay * dt;
      var spv = Math.hypot(f.vx, f.vy);
      if (spv > maxV) { f.vx *= maxV / spv; f.vy *= maxV / spv; }
      else if (spv < 5.5 && spv > 0.01) { f.vx *= 5.5 / spv; f.vy *= 5.5 / spv; }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.phase += dt * (6.5 + spv * 0.55);
    }
  }

  /* ======================== 稀客（粉红河豚 / 电鳗） ======================== */

  function makeVisitorCtrl(rng) {
    return {
      active: null,
      wait: rng.range(7, 11),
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
        if (idx === 0) {
          // 亚马逊粉红河豚（Boto）：上中层优雅绕游
          vc.active = {
            type: 'boto',
            dir: dir,
            x: dir > 0 ? -40 : W + 4,
            baseY: rng.range(16, 36),
            speed: 7.6 * rng.range(0.92, 1.08),
            age: 0,
            ph: rng() * TAU
          };
        } else {
          // 电鳗（Electrophorus）：中下层波浪滑行，途中偶发短暂青白生物电闪光
          vc.active = {
            type: 'eel',
            dir: dir,
            x: dir > 0 ? -38 : W + 6,
            baseY: rng.range(54, 72),
            speed: 5.8 * rng.range(0.92, 1.08),
            age: 0,
            ph: rng() * TAU,
            zapT: rng.range(5, 11),
            zapLife: 0
          };
        }
      }
      return;
    }

    v.age += dt;
    v.x += v.dir * v.speed * dt;
    if (v.type === 'eel') {
      if (v.zapLife > 0) {
        v.zapLife -= dt;
      } else {
        v.zapT -= dt;
        if (v.zapT <= 0 && v.x > 16 && v.x < W - 44) {
          v.zapLife = 0.42;
          v.zapT = rng.range(9, 15);
        }
      }
    }

    if ((v.dir > 0 && v.x > W + 14) || (v.dir < 0 && v.x < -46)) {
      vc.active = null;
      vc.wait = rng.range(18, 30);
    }
  }

  var BOTO_SEQ = [0, 1, 2, 1];

  /** 动态绘制电鳗：修长波浪身躯 + 标志性橙黄喉部 + 连续波动的长臀鳍 + 偶发生物电闪光。 */
  function drawElectricEel(g, v, t) {
    var len = 34;
    var zapping = v.zapLife > 0;
    for (var i = 0; i < len; i++) {
      // i = 0 是头部，i = len-1 是尾尖
      var f = i / (len - 1);
      var sx = Math.round(v.x + (v.dir > 0 ? (len - 1 - i) : i));
      var wave = Math.sin(t * 4.2 - i * 0.28 + v.ph) * (0.6 + f * 2.1);
      var sy = Math.round(v.baseY + wave);
      var thick = i < 3 ? 3 : (f < 0.72 ? 3 : (f < 0.9 ? 2 : 1));

      // 轮廓亮边（全息防暗糊）+ 深橄榄灰脊背
      g.fillStyle = zapping && ((i + Math.floor(t * 30)) & 3) === 0 ? '#a8f8ff' : '#638c72';
      g.fillRect(sx, sy, 1, 1);
      if (thick >= 2) {
        g.fillStyle = '#334d3e';
        g.fillRect(sx, sy + 1, 1, 1);
      }
      if (thick >= 3) {
        // 头部下方是标志性的橙色喉部；后方是波浪推进的长臀鳍
        if (i >= 1 && i <= 7) {
          g.fillStyle = i <= 4 ? '#ff912b' : '#d46218';
          g.fillRect(sx, sy + 2, 1, 1);
        } else {
          g.fillStyle = '#486b56';
          g.fillRect(sx, sy + 2, 1, 1);
          // 波动臀鳍裙边
          var finOff = Math.sin(t * 11 - i * 0.65) > 0 ? 1 : 0;
          g.fillStyle = '#79a88b';
          g.fillRect(sx, sy + 3 + finOff, 1, 1);
        }
      }
      // 头部小眼
      if (i === 2) {
        g.fillStyle = '#ffd95e';
        g.fillRect(sx, sy + 1, 1, 1);
      }
      // 偶发生物电脉冲：体侧闪过零星青白电弧像素
      if (zapping && ((i * 7 + Math.floor(t * 28)) % 11) === 0) {
        g.fillStyle = '#e8ffff';
        g.fillRect(sx, sy - 1 - (i & 1), 1, 1);
        g.fillStyle = '#5ee8ff';
        g.fillRect(sx + v.dir, sy + 3 + (i & 1), 1, 1);
      }
    }
  }

  function drawVisitor(g, vc, t) {
    var v = vc.active;
    if (!v) return;
    if (v.type === 'boto') {
      var step = Math.floor(v.age * 1.15 * BOTO_SEQ.length) % BOTO_SEQ.length;
      var spr = BOTO_FRAMES[BOTO_SEQ[step]];
      var y = v.baseY + Math.sin(v.age * 0.9 + v.ph) * 2.8;
      spr.draw(g, v.x, clamp(y, 8, 52), { flipX: v.dir < 0 });
    } else {
      drawElectricEel(g, v, t);
    }
  }

  /* ================================ 登记 ================================ */

  Holo.defineScene({
    id: 'pixel-fish-tank-amazon',
    name: 'Amazon River Tank',
    nameZh: '像素鱼缸 · 亚马逊',
    description: '亚马逊洪泛林生态：盘错树根、厚落叶层与垂落浮根间，巨骨舌鱼慢游换气，红腹食人鱼成群巡弋，红尾猫鱼与淡水珍珠魟贴底巡航，偶有粉红河豚或电鳗路过。',
    width: W,
    height: H,
    fps: 30,
    seed: 29,

    create: function (env) {
      var rng = env.rng;
      var ground = buildGround(rng);
      var arapaima = makeArapaima(rng);
      var redtail = makeRedtail(rng);
      var ray = makeRay(rng);
      var piranhas = makePiranhaShoal(rng, 6);
      var visitor = makeVisitorCtrl(rng);
      var motes = [], bubbles = [];
      var bubbleT = 0, i, m, b;

      // 顺流轻飘的琥珀色微小碎屑：暗示缓慢河水流动而不画背景
      for (i = 0; i < 42; i++) {
        motes.push({
          x: rng.range(4, W - 4), y: rng.range(6, H - 14),
          vx: rng.range(0.6, 2.0), vy: rng.range(-0.6, 0.5),
          a: rng.range(0.28, 0.65)
        });
      }

      function update(dt) {
        updateArapaima(arapaima, dt, rng, bubbles);
        updateRedtail(redtail, dt, rng);
        updateRay(ray, dt, rng);
        updatePiranhaShoal(piranhas, dt, rng);
        updateVisitor(visitor, dt, rng);

        for (i = 0; i < motes.length; i++) {
          m = motes[i];
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.x > W - 3) { m.x = 3; m.y = rng.range(6, H - 14); }
          if (m.y < 5) m.y = H - 16; else if (m.y > H - 14) m.y = 6;
        }

        // 落叶层与水草间零星浮起的细泡
        bubbleT -= dt;
        if (bubbleT <= 0) {
          bubbleT = rng.range(0.45, 1.1);
          var src = rng.pick([46, 74, 112, 148, 162]);
          bubbles.push({ x: src + rng.range(-4, 4), y: Math.round(surf(src)) - 3, r: rng.int(1, 2), vy: rng.range(11, 17), ph: rng() * TAU });
        }
        for (i = bubbles.length - 1; i >= 0; i--) {
          b = bubbles[i];
          b.y -= b.vy * dt;
          if (b.y <= 3) bubbles.splice(i, 1);
        }
      }

      function draw(g, t) {
        // 河水悬浮碎屑
        for (i = 0; i < motes.length; i++) {
          m = motes[i];
          g.globalAlpha = m.a;
          g.fillStyle = '#cf9e55';
          g.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
        }
        g.globalAlpha = 1;

        // 后景皇冠草 & 河床板根落叶
        for (i = 0; i < SWORDS.length; i++) if (!SWORDS[i].front) drawSword(g, SWORDS[i], t);
        g.drawImage(ground, 0, 0);

        // 稀客（粉红河豚或电鳗）
        drawVisitor(g, visitor, t);

        // 红腹食人鱼群
        var fs = piranhas.fish;
        for (i = 0; i < fs.length; i++) {
          var f = fs[i];
          var frame = Math.floor(f.phase / Math.PI) % 2;
          PIRANHA_FRAMES[frame].draw(g, f.x - 6, f.y - 3.5, {
            flipX: f.vx < 0,
            scaleX: clamp(Math.abs(f.vx) / 5.5, 0.2, 1)
          });
        }

        // 巨骨舌鱼、红尾猫鱼、淡水珍珠魟
        drawArapaima(g, arapaima, t);
        drawRedtail(g, redtail, t);
        drawRay(g, ray, t);

        // 气泡
        for (i = 0; i < bubbles.length; i++) {
          b = bubbles[i];
          BUBBLE[b.r - 1].draw(g, b.x + Math.sin(t * 4.5 + b.ph) * 1.1, b.y);
        }

        // 前景皇冠草 & 顶部垂落的浮生植物根帘
        for (i = 0; i < SWORDS.length; i++) if (SWORDS[i].front) drawSword(g, SWORDS[i], t);
        drawHangingRoots(g, t);
      }

      return { update: update, draw: draw };
    }
  });
})(window.Holo);
