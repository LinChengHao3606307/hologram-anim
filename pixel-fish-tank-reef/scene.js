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

  /* ================================ 精灵 ================================ */

  var P = {
    k: '#1a0c04',   // 眼珠
    w: '#fffaf0',   // 亮白
    d: '#d9530c',   // 深橙（鱼鳍、鱼尾）
    o: '#ff6f1a',   // 亮橙（小丑鱼）
    n: '#143375',   // 深蓝
    b: '#2678e8',   // 钴蓝（蓝吊）
    c: '#74d0ff',   // 浅青蓝
    y: '#ffe03b',   // 柠檬黄
    Y: '#e0a800',   // 暗黄
    e: '#2ef2d6',   // 电光青（青魔鱼）
    E: '#159c9c',   // 暗青
    C: '#bdf3ff',   // 气泡
    r: '#ff3b3b',   // 海星红
    m: '#ff8a8a'    // 海星斑点
  };

  // 迁移来的 4 种常驻观赏鱼 NPC 保持原有专属色板，不改变任何像素观感
  var P_NPC = {
    k: '#1c1108',   // 眼珠
    w: '#fff9eb',   // 亮白
    s: '#dfe9ee',   // 银白（神仙鱼）
    S: '#ffffff',   // 高光
    g: '#9fb3c2',   // 银灰
    h: '#1f2836',   // 神仙鱼竖纹
    d: '#c94c1a',   // 七彩深橙红
    o: '#ff7b33',   // 七彩暖橙
    t: '#24d9cf',   // 七彩松石蓝纹
    T: '#7ffff7',   // 松石高光
    e: '#1cf0ff',   // 红绿灯霓虹青
    r: '#ff2e3b',   // 红绿灯鲜红尾
    c: '#d9b589',   // 鼠鱼浅褐
    C: '#7a5533'    // 鼠鱼深斑
  };

  // 稀客专用色板（绿海龟、蝠鲼/斑点鹰鳐）
  var P_VIS = {
    k: '#101810',   // 眼珠
    w: '#f2fbff',   // 亮白腹面 / 高光
    a: '#2a5e39',   // 龟壳深绿缝
    g: '#4d944e',   // 龟壳与头部橄榄绿
    G: '#7fd166',   // 龟壳亮绿
    y: '#cca84b',   // 龟甲金褐
    Y: '#f2d67a',   // 龟甲亮边
    s: '#92cc87',   // 海龟鳍足浅绿
    d: '#1d3254',   // 蝠鲼深蓝阴影
    n: '#2b4d7e',   // 蝠鲼背脊蓝
    b: '#4c7fb8',   // 蝠鲼翼面蓝
    c: '#99e0ff'    // 蝠鲼青白边与斑点
  };

  function sp(rows, pal) { return Holo.makeSprite(rows, pal || P); }

  // 小丑鱼（朝右）：橙底、三道白带，尾鳍深橙
  var CLOWN_A = [
    '......ddddd...',
    '..d..wowwoowo.',
    '.dd.owowwoowod',
    'ddddowowwoowko',
    'ddddowowwoowod',
    '.dd.owowwoowo.',
    '..d..wowwoowo.',
    '.......dd.....'
  ];
  var CLOWN_B = [
    '......ddddd...',
    '...d.wowwoowo.',
    '..ddowowwoowod',
    '.dddowowwoowko',
    '.dddowowwoowod',
    '..ddowowwoowo.',
    '...d.wowwoowo.',
    '.......dd.....'
  ];

  // 蓝吊（朝右）：亮蓝身 + 鲜黄尾 + 黑色花纹
  var TANG_A = [
    '.......nn.....',
    '.yy..bbbbbb...',
    'yyyyybbbbbcbw.',
    '.yyynnnnnnnbkn',
    '..yybbbnnbbbb.',
    '....yybbbbbcc.',
    '......nbbbc...',
    '.........nn...'
  ];
  var TANG_B = [
    '.......nn.....',
    '.....bbbbbb...',
    '...yybbbbbbcw.',
    '..yyyynnnnnbkn',
    '.yyybbbbnnbbb.',
    'yy...bbbbbbcc.',
    '......nbbbc...',
    '.........nn...'
  ];

  // 黄高鳍刺尾鱼（朝右）：近圆的高身，吻部尖出，下半身颜色更深
  var YTANG_A = [
    '......yyy....',
    '....yyyyyy...',
    '..Y.yyyyyyk..',
    '.YYyyyyyyyyyy',
    'YYyyyyyyyyyyy',
    '.YYyyyyyyyyyy',
    '..Y.yYYYYYYY.',
    '....yYYYYY...',
    '......YYY....'
  ];
  var YTANG_B = [
    '......yyy....',
    '....yyyyyy...',
    '.Y..yyyyyyk..',
    'Y.Yyyyyyyyyyy',
    '.Yyyyyyyyyyyy',
    'Y.Yyyyyyyyyyy',
    '.Y..yYYYYYYY.',
    '....yYYYYY...',
    '......YYY....'
  ];

  // 青魔鱼（群游小鱼）
  var CHROMIS_A = [
    '...eew',
    '.Eeeen',
    '...EE.'
  ];
  var CHROMIS_B = [
    '..eew.',
    'EEeeen',
    '..EE..'
  ];

  // ---- 迁移保留的 4 种常驻 NPC ----

  // 神仙鱼（朝右）：高挑菱形身形 + 贯通竖纹
  var ANGEL_A = [
    '.s..........',
    '.ss.........',
    'sssh........',
    'ssshh.......',
    'ssshh.......',
    'ssshhss.....',
    'ssshhsshh...',
    'ssshhsshhs..',
    'ssshhsshhSk.',
    'ssshhsshhkSg',
    'ssshhShhsss.',
    'ssshhsshhss.',
    'ssshhsshh...',
    'ssshhssh....',
    'ssshh.......',
    'ssshh.......',
    'sssh........',
    '.ss.........',
    '.s..........'
  ];
  var ANGEL_B = [
    '..s.........',
    '..ss........',
    '.sssh.......',
    '.ssshh......',
    '.ssshh......',
    'ssshhss.....',
    'ssshhsshh...',
    'ssshhsshhs..',
    'ssshhsshhSk.',
    'ssshhsshhkSg',
    'ssshhShhsss.',
    'ssshhsshhss.',
    'ssshhsshh...',
    'ssshhssh....',
    '.ssshh......',
    '.ssshh......',
    '.sssh.......',
    '..ss........',
    '..s.........'
  ];

  // 七彩神仙（朝右）：圆盘身形，橙红底 + 松石蓝波纹
  var DISCUS_A = [
    '.....dd.....',
    '...oodto....',
    '..otootoot..',
    '.oTootootoo.',
    '.otooToootkd',
    'dotootootood',
    '.ootootootdd',
    '.odtddtddtd.',
    '..tddtddtd..',
    '...dtddtd...',
    '.....dd.....'
  ];
  var DISCUS_B = [
    '.....dd.....',
    '...oodto....',
    '..tootooto..',
    '.ooTootooto.',
    '.ootooTootkd',
    'dotootootood',
    '.otootootodd',
    '.dtddtddtdd.',
    '..dtddtddt..',
    '...dtddtd...',
    '.....dd.....'
  ];

  // 红绿灯鱼（群游 NPC）：霓虹青背线 + 鲜红后半段
  var NEON_A = [
    '.eeeeee.',
    'rreeeeks',
    '.rrr....'
  ];
  var NEON_B = [
    '.eeeeee.',
    '.reeeeks',
    'rrr.....'
  ];

  // 鼠鱼（底栖 NPC）：贴着珊瑚沙面翻找食物
  var CORY_A = [
    '..cCCc..',
    '.cCcCcck',
    'cCcccCcc',
    '.cccccc.'
  ];
  var CORY_B = [
    '...cCc..',
    '..cCcCck',
    '.cCcccCc',
    '..ccccc.'
  ];

  // ---- 稀客精灵 ----

  // 绿海龟（朝右，26×11）：3 帧划水（上抬 → 平滑 → 下划），真实巡航约 2.5~3 km/h
  var TURTLE_A = [
    '............ssG...........',
    '.......aGGGGaGss..........',
    '.....aGyGGyGGaGss.........',
    '....aGyGyYGGyGaGss..ggs...',
    '...aGyYGGaGyYGGaGssggkGw..',
    '.ssaGGGGGGGGGGGGaGggggs...',
    'ssaaYYYYYYYYYYYYaGsgg.....',
    '..ss..wwwwwwwwwwwss.......',
    '..........................',
    '..........................',
    '..........................'
  ];
  var TURTLE_B = [
    '..........................',
    '.......aGGGGGGGaa.........',
    '.....aGyGGyGGyGGGa........',
    '....aGyGyYGGyYGGyGa.ggs...',
    '...aGyYGGaGyYGGaGyGggkGw..',
    '.ssaGGGGGGGGGGGGGGggggs...',
    'ssaaYYYYYYYYYYYYGGsgg.....',
    '..ss..wwwwwwssGGGGs.......',
    '..........ssssGGG.........',
    '............sss...........',
    '..........................'
  ];
  var TURTLE_C = [
    '..........................',
    '.......aGGGGGGGaa.........',
    '.....aGyGGyGGyGGGa........',
    '....aGyGyYGGyYGGyGa.ggs...',
    '...aGyYGGaGyYGGaGyGggkGw..',
    '.ssaGGGGGGGGGGGGGGggggs...',
    'ssaaYYYYYYYYYYYYGGsgg.....',
    '..ss..wwwwwwwsGGGg........',
    '...........ssGGg..........',
    '..........ssGg............',
    '.........ssg..............'
  ];

  // 蝠鲼 / 斑点鹰鳐（朝右，30×11）：3 帧波浪式滑翔振翅
  var MANTA_A = [
    '............cc................',
    '...........cbbc...............',
    '..........cbwbbc..............',
    '.........cbbnnbbc.............',
    '........cbbnnbnbbbc.....cc....',
    'ccccccnnbbbnnnnbbbbbbccnncw...',
    '.........ddddwwwwwwwwwwwwwc...',
    '............wwwwwwwwww........',
    '..............................',
    '..............................',
    '..............................'
  ];
  var MANTA_B = [
    '..............................',
    '..............................',
    '..............ccc.............',
    '...........ccbbwbc............',
    '........ccbbbnnbbbbc....cc....',
    'ccccccnnbbbnnnnbbbbbbccnncw...',
    '.........ddddwwwwwwwwwwwwwc...',
    '..........ccwwwwwwwww.........',
    '.............cccccc...........',
    '..............................',
    '..............................'
  ];
  var MANTA_C = [
    '..............................',
    '..............................',
    '..............................',
    '.............cccc.............',
    '.........ccbbnnnnbbc....cc....',
    'ccccccnnbbbnnnnbbbbbbccnncw...',
    '.........ddddwwwwwwwwwwwwwc...',
    '.........cbbwwwwwwww..........',
    '..........cbbwwwwwc...........',
    '...........cbbwwc.............',
    '............ccc...............'
  ];

  var STARFISH = sp([
    '..r..',
    'rrmrr',
    '.rrr.',
    'r...r'
  ]);

  var BUBBLE = [
    ['w'],
    ['wC', 'CC'],
    ['.w.', 'C.C', '.C.'],
    ['.ww.', 'C..C', 'C..C', '.CC.']
  ].map(function (r) { return sp(r); });
  var POP = sp(['.C.', 'C.C', '.C.']);

  var KINDS = {
    // 珊瑚礁原住民（按习性差异化速度、转身时长与摆尾频率）
    tang:    { frames: [sp(TANG_A), sp(TANG_B)], speed: 13.8, turn: 0.26, yMin: 10, yMax: 48, bob: 0.9, beat: 0.60 },
    ytang:   { frames: [sp(YTANG_A), sp(YTANG_B)], speed: 9.8, turn: 0.30, yMin: 18, yMax: 58, bob: 0.9, beat: 0.52 },
    clown:   { frames: [sp(CLOWN_A), sp(CLOWN_B)], speed: 6.8, turn: 0.28, yMin: 64, yMax: 82, bob: 1.0, beat: 0.65 },
    chromis: { frames: [sp(CHROMIS_A), sp(CHROMIS_B)] },
    // 迁移来的常驻 NPC
    angel:   { frames: [sp(ANGEL_A, P_NPC), sp(ANGEL_B, P_NPC)], speed: 5.0, turn: 0.42, yMin: 10, yMax: 44, bob: 0.7, beat: 0.38 },
    discus:  { frames: [sp(DISCUS_A, P_NPC), sp(DISCUS_B, P_NPC)], speed: 5.8, turn: 0.38, yMin: 36, yMax: 66, bob: 0.75, beat: 0.42 },
    neon:    { frames: [sp(NEON_A, P_NPC), sp(NEON_B, P_NPC)] },
    cory:    { frames: [sp(CORY_A, P_NPC), sp(CORY_B, P_NPC)] }
  };

  // 稀客：用 4 拍往返帧 [0, 1, 2, 1] 实现舒缓的划水与振翅循环
  var VISITOR_KINDS = [
    {
      name: 'turtle',
      frames: [sp(TURTLE_A, P_VIS), sp(TURTLE_B, P_VIS), sp(TURTLE_C, P_VIS)],
      seq: [0, 1, 2, 1],
      speed: 6.6,
      flapHz: 1.05,
      bobAmp: 2.2,
      bobFreq: 0.85,
      yMin: 14,
      yMax: 44
    },
    {
      name: 'manta',
      frames: [sp(MANTA_A, P_VIS), sp(MANTA_B, P_VIS), sp(MANTA_C, P_VIS)],
      seq: [0, 1, 2, 1],
      speed: 7.6,
      flapHz: 0.95,
      bobAmp: 2.8,
      bobFreq: 0.75,
      yMin: 10,
      yMax: 38
    }
  ];

  /* ============================== 礁岩与珊瑚 ============================== */

  var SAND = { light: '#c9a86a', mid: '#9c7d48', dark: '#6f5731', deep: '#4a3a20' };
  var REEF = { hi: '#b8a9b8', mid: '#786c7d', lo: '#423a48' };

  /** 沙面高度：中间高、两端渐低，像一片没入黑水的沙洲。 */
  function surf(x) { return 96 + 0.0016 * (x - CX) * (x - CX); }

  function rock(g, rng, cx, h, w) {
    var base = Math.round(surf(cx)) + 1;
    for (var j = 0; j < h; j++) {
      var half = Math.round(w / 2 * (0.5 + 0.5 * Math.sqrt((j + 1) / h)));
      for (var i = -half; i < half; i++) {
        var x = cx + i, y = base - h + j, c;
        if (j === 0 || (i <= -half + 1 && j < 3)) c = REEF.hi;
        else if (j >= h - 2 || i >= half - 1) c = REEF.lo;
        else c = rng() < 0.14 ? REEF.hi : REEF.mid;
        g.fillStyle = c;
        g.fillRect(x, y, 1, 1);
      }
    }
  }

  /** 鹿角珊瑚：一丛分叉的短枝，越到末端越亮。 */
  function staghorn(g, cx, by, pal) {
    var branches = [
      [0, 0, 0, -16], [0, -5, -8, -15], [-6, -11, -12, -19],
      [0, -7, 8, -17], [5, -12, 11, -21], [0, -12, -3, -22], [0, -13, 4, -23]
    ];
    for (var b = 0; b < branches.length; b++) {
      var br = branches[b];
      for (var s = 0; s <= 18; s++) {
        var t = s / 18;
        var x = Math.round(cx + br[0] + (br[2] - br[0]) * t);
        var y = Math.round(by + br[1] + (br[3] - br[1]) * t);
        g.fillStyle = t > 0.8 ? pal[2] : (t > 0.35 ? pal[1] : pal[0]);
        g.fillRect(x, y, 2, 2);
      }
    }
  }

  /** 脑珊瑚：半圆隆起 + 亮色的脑纹。 */
  function brainCoral(g, cx, by, r, pal) {
    for (var dy = -r; dy <= 0; dy++) {
      for (var dx = -r * 1.4; dx <= r * 1.4; dx++) {
        if ((dx * dx) / 2 + dy * dy > r * r) continue;
        var ridge = ((dx + dy * 2) & 3) === 0 || ((dx - dy) & 3) === 0;
        g.fillStyle = dy < -r + 2 ? pal[2] : (ridge ? pal[1] : pal[0]);
        g.fillRect(cx + dx, by + dy, 1, 1);
      }
    }
  }

  /** 管状海绵：几根竖直的空管，管口是暗的。 */
  function tubeSponge(g, x, by, h, w, pal) {
    for (var j = 0; j < h; j++) {
      var y = by - j;
      for (var i = 0; i < w; i++) {
        var c = j === h - 1 ? pal[2] : (i === w - 1 ? pal[0] : pal[1]);
        if (j === h - 1 && i > 0 && i < w - 1) c = '#2b0d38';
        g.fillStyle = c;
        g.fillRect(x + i, y, 1, 1);
      }
    }
  }

  /** 柳珊瑚（海扇）：一面网状的紫色小扇子。 */
  function fanCoral(g, cx, by) {
    for (var j = 0; j < 14; j++) {
      var half = Math.round(j * 0.7);
      for (var i = -half; i <= half; i++) {
        if ((i + j) % 2 !== 0 && Math.abs(i) !== half && i !== 0) continue;
        g.fillStyle = j > 11 ? '#e3b8ff' : ((i + j) % 4 === 0 ? '#a855f7' : '#7c3aed');
        g.fillRect(cx + i, by - j, 1, 1);
      }
    }
  }

  /** 礁岩、沙地、珊瑚都是静止的，只画一次。 */
  function buildGround(rng) {
    var cv = Holo.el('canvas');
    cv.width = W;
    cv.height = H;
    var g = cv.getContext('2d');
    var x, y;

    for (x = 0; x < W; x++) {
      var top = Math.round(surf(x));
      for (y = top; y < H; y++) {
        var d = y - top, n = rng(), c;
        if (d === 0) c = n < 0.6 ? SAND.light : SAND.mid;
        else if (d < 3) c = n < 0.16 ? SAND.light : SAND.mid;
        else c = n < 0.08 ? SAND.mid : (n > 0.9 ? SAND.deep : SAND.dark);
        g.fillStyle = c;
        g.fillRect(x, y, 1, 1);
      }
    }

    rock(g, rng, 36, 11, 28);
    rock(g, rng, 54, 6, 14);
    rock(g, rng, 106, 4, 14);
    rock(g, rng, 148, 10, 26);
    rock(g, rng, 132, 5, 12);

    fanCoral(g, 46, Math.round(surf(46)) - 7);
    staghorn(g, 28, Math.round(surf(28)) - 10, ['#b51b5a', '#ff4f94', '#ffc7df']);
    staghorn(g, 156, Math.round(surf(156)) - 9, ['#c44d0e', '#ff8c2e', '#ffe0a3']);
    brainCoral(g, 62, Math.round(surf(62)) - 1, 5, ['#9e5b08', '#f5b82e', '#fff0a6']);
    tubeSponge(g, 136, Math.round(surf(136)) - 3, 13, 4, ['#5b2185', '#b15cf0', '#ead0ff']);
    tubeSponge(g, 143, Math.round(surf(143)) - 4, 9, 3, ['#5b2185', '#b15cf0', '#ead0ff']);
    STARFISH.draw(g, 126, Math.round(surf(126)) - 2);
    STARFISH.draw(g, 78, Math.round(surf(78)) - 1);
    return cv;
  }

  /* ================================ 海葵 ================================ */

  var ANEMONES = [
    { cx: 96, r: 7, n: 13, h: 12, pal: ['#0f7a63', '#38e8b5', '#e4fff7'] },
    { cx: 170, r: 4, n: 7, h: 8, pal: ['#8a1f63', '#ff5cb8', '#ffe8f7'] }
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

  function makeFish(rng, kind, homeX) {
    return {
      kind: kind,
      spr: kind.frames[0],
      homeX: homeX == null ? null : homeX,
      x: homeX == null ? rng.range(X_MIN + 10, X_MAX - 24) : homeX + rng.range(-10, 10),
      y: rng.range(kind.yMin + 2, kind.yMax - 2),
      dir: rng.sign(),
      speed: kind.speed * rng.range(0.88, 1.12),
      phase: rng() * TAU,
      bob: rng() * TAU,
      targetY: rng.range(kind.yMin, kind.yMax),
      targetT: rng.range(1.8, 4.8),
      turnT: rng.range(5, 13),
      turn: 0,
      turned: false
    };
  }

  function updateFish(f, dt, rng) {
    var k = f.kind;
    var dur = k.turn || 0.30;
    f.targetT -= dt;
    if (f.targetT <= 0) {
      f.targetT = rng.range(2.2, 5.5);
      f.targetY = rng.range(k.yMin, k.yMax);
    }
    f.y += (f.targetY - f.y) * Math.min(1, dt * (k.speed < 7 ? 0.75 : 1.1));

    if (f.turn <= 0) {
      f.turnT -= dt;
      var minX = X_MIN + 2, maxX = X_MAX - f.spr.w - 2;
      if (f.homeX != null) {               // 小丑鱼只在海葵附近转悠
        minX = Math.max(minX, f.homeX - 18);
        maxX = Math.min(maxX, f.homeX + 18 - f.spr.w);
      }
      var atEdge = (f.dir > 0 && f.x > maxX) || (f.dir < 0 && f.x < minX);
      if (atEdge || f.turnT <= 0) {
        f.turn = dur;
        f.turnT = rng.range(5, 14);
      }
    }

    var v = f.speed;
    if (f.turn > 0) {
      f.turn -= dt;
      var p = 1 - Math.max(0, f.turn) / dur;
      if (p >= 0.5 && !f.turned) { f.turned = true; f.dir = -f.dir; }
      v *= 1 - 2 * p;
    } else {
      f.turned = false;
    }
    f.x += f.dir * v * dt;
    f.phase += dt * (4.5 + Math.abs(v) * k.beat);
  }

  function drawFish(g, f, t) {
    var frame = Math.floor(f.phase / Math.PI) % 2;
    var dur = f.kind.turn || 0.30;
    var sx = 1;
    if (f.turn > 0) {
      var p = 1 - Math.max(0, f.turn) / dur;
      sx = Math.max(0.14, Math.abs(Math.cos(p * Math.PI)));
    }
    var bobRate = f.kind.speed < 7 ? 1.5 : 2.2;
    f.kind.frames[frame].draw(g, f.x, f.y + Math.sin(t * bobRate + f.bob) * f.kind.bob, {
      flipX: f.dir < 0,
      scaleX: sx
    });
  }

  /* ============================== 群游小鱼（青魔 / 红绿灯） ============================== */

  function makeSchool(rng, cfg) {
    var s = {
      cfg: cfg,
      tx: cfg.cx, ty: cfg.cy, timer: 0,
      lx: cfg.cx, ly: cfg.cy, lvx: 0, lvy: 0,
      fish: []
    };
    for (var i = 0; i < cfg.n; i++) {
      s.fish.push({
        x: cfg.cx + rng.range(-12, 12),
        y: cfg.cy + rng.range(-6, 6),
        vx: rng.range(-6, 6), vy: 0,
        ox: rng.range(-cfg.spreadX, cfg.spreadX),
        oy: rng.range(-cfg.spreadY, cfg.spreadY),
        phase: rng() * TAU
      });
    }
    return s;
  }

  function updateSchool(s, dt, rng) {
    var c = s.cfg;
    s.timer -= dt;
    if (s.timer <= 0) {
      s.timer = rng.range(1.2, 2.8);
      var a = rng() * TAU, r = Math.sqrt(rng());
      s.tx = c.cx + Math.cos(a) * r * c.rx;
      s.ty = c.cy + Math.sin(a) * r * c.ry;
    }
    s.lvx += (s.tx - s.lx) * dt * 5.0 - s.lvx * dt * 1.2;
    s.lvy += (s.ty - s.ly) * dt * 5.0 - s.lvy * dt * 1.2;
    var lv = Math.hypot(s.lvx, s.lvy);
    if (lv > c.leadMax) { s.lvx *= c.leadMax / lv; s.lvy *= c.leadMax / lv; }
    s.lx += s.lvx * dt;
    s.ly += s.lvy * dt;

    var fs = s.fish;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      var ax = (s.lx + f.ox - f.x) * 6, ay = (s.ly + f.oy - f.y) * 6;
      for (var j = 0; j < fs.length; j++) {
        if (j === i) continue;
        var o = fs[j], dx = f.x - o.x, dy = f.y - o.y, d2 = dx * dx + dy * dy;
        if (d2 < c.sep2 && d2 > 0.01) {
          var push = (c.sep2 - d2) / c.sep2 * 120 / d2;
          ax += dx * push;
          ay += dy * push;
        }
      }
      f.vx += ax * dt;
      f.vy += ay * dt;
      var spv = Math.hypot(f.vx, f.vy);
      if (spv > c.maxV) { f.vx *= c.maxV / spv; f.vy *= c.maxV / spv; }
      else if (spv < c.minV && spv > 0.01) { f.vx *= c.minV / spv; f.vy *= c.minV / spv; }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.phase += dt * (8.5 + spv * 0.58);
    }
  }

  /* ============================== 底栖鼠鱼 NPC ============================== */

  function makeCory(rng, x) {
    return {
      x: x, dir: rng.sign(), rest: rng.range(0.4, 2.0),
      speed: rng.range(7.0, 9.0), phase: rng() * TAU,
      lo: 68, hi: 124
    };
  }

  function updateCory(c, dt, rng) {
    if (c.rest > 0) {
      c.rest -= dt;
      return;
    }
    c.x += c.dir * c.speed * dt;
    c.phase += dt * 12;
    if (c.x < c.lo) { c.dir = 1; c.rest = rng.range(0.8, 2.2); }
    else if (c.x > c.hi) { c.dir = -1; c.rest = rng.range(0.8, 2.2); }
    else if (rng() < dt * 0.5) {
      c.rest = rng.range(0.7, 2.0);
      if (rng() < 0.42) c.dir = -c.dir;
    }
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
        var w = k.frames[0].w;
        vc.active = {
          kind: k,
          dir: dir,
          x: dir > 0 ? -w - 4 : W + 4,
          baseY: rng.range(k.yMin, k.yMax),
          slope: rng.range(-0.4, 0.4),
          speed: k.speed * rng.range(0.92, 1.08),
          age: 0,
          ph: rng() * TAU
        };
      }
      return;
    }
    v.age += dt;
    v.x += v.dir * v.speed * dt;
    var w2 = v.kind.frames[0].w;
    if ((v.dir > 0 && v.x > W + 8) || (v.dir < 0 && v.x < -w2 - 8)) {
      vc.active = null;
      vc.wait = rng.range(18, 30);
    }
  }

  function drawVisitor(g, vc) {
    var v = vc.active;
    if (!v) return;
    var k = v.kind;
    var step = Math.floor(v.age * k.flapHz * k.seq.length) % k.seq.length;
    var spr = k.frames[k.seq[step]];
    var y = v.baseY + Math.sin(v.age * k.bobFreq + v.ph) * k.bobAmp + v.age * v.slope;
    spr.draw(g, v.x, clamp(y, 6, 62), { flipX: v.dir < 0 });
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

    create: function (env) {
      var rng = env.rng;
      var ground = buildGround(rng);
      var big = [
        makeFish(rng, KINDS.tang),
        makeFish(rng, KINDS.tang),
        makeFish(rng, KINDS.ytang),
        makeFish(rng, KINDS.ytang),
        makeFish(rng, KINDS.clown, 90),
        makeFish(rng, KINDS.clown, 102),
        // 迁移来的常驻观赏鱼 NPC
        makeFish(rng, KINDS.angel),
        makeFish(rng, KINDS.angel),
        makeFish(rng, KINDS.discus),
        makeFish(rng, KINDS.discus)
      ];
      var chromisSchool = makeSchool(rng, {
        n: 9, cx: 74, cy: 24, rx: 58, ry: 11,
        spreadX: 11, spreadY: 5, sep2: 28, leadMax: 21, maxV: 28, minV: 8
      });
      var neonSchool = makeSchool(rng, {
        n: 10, cx: 122, cy: 48, rx: 52, ry: 12,
        spreadX: 12, spreadY: 5, sep2: 24, leadMax: 17, maxV: 23, minV: 7
      });
      var cories = [makeCory(rng, 76), makeCory(rng, 98), makeCory(rng, 118)];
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

      function drawSchoolSprites(g, school, frames, hw, hh) {
        var fs = school.fish;
        for (var j = 0; j < fs.length; j++) {
          var f = fs[j];
          var frame = Math.floor(f.phase / Math.PI) % 2;
          frames[frame].draw(g, f.x - hw, f.y - hh, {
            flipX: f.vx < 0,
            scaleX: clamp(Math.abs(f.vx) / 6, 0.18, 1)
          });
        }
      }

      function draw(g, t) {
        for (i = 0; i < motes.length; i++) {
          m = motes[i];
          g.globalAlpha = m.a;
          g.fillStyle = '#5ee8ff';
          g.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
        }
        g.globalAlpha = 1;

        // 稀客在中后景悠然巡游，显得大气辽阔
        drawVisitor(g, visitor);

        g.drawImage(ground, 0, 0);
        drawAnemone(g, ANEMONES[1], t, 'back');
        drawAnemone(g, ANEMONES[1], t, 'front');
        drawAnemone(g, ANEMONES[0], t, 'back');

        // 群游小鱼：青魔鱼群 + 迁移来的红绿灯鱼群
        drawSchoolSprites(g, chromisSchool, KINDS.chromis.frames, 3, 1.5);
        drawSchoolSprites(g, neonSchool, KINDS.neon.frames, 4, 1.5);

        // 大中体型常驻鱼：靠下的后画，显得离观众更近
        var order = big.slice().sort(function (p, q) { return p.y - q.y; });
        for (i = 0; i < order.length; i++) drawFish(g, order[i], t);

        // 迁移来的底栖鼠鱼：贴着珊瑚沙面，触须点着地
        for (i = 0; i < cories.length; i++) {
          var c = cories[i];
          var cx = Math.round(c.x), cy = Math.round(surf(cx)) - 3;
          var cf = (c.rest > 0 && Math.floor(t * 2 + i) % 2) ? 0 : Math.floor(c.phase / Math.PI) % 2;
          g.fillStyle = '#8c6642';
          g.fillRect(cx + (c.dir > 0 ? 7 : 0), cy + 4, 1, 1);
          KINDS.cory.frames[cf].draw(g, cx, cy, { flipX: c.dir < 0 });
        }

        // 海葵前排的触手盖在小丑鱼身上，更有层次
        drawAnemone(g, ANEMONES[0], t, 'front');

        for (i = 0; i < bubbles.length; i++) {
          b = bubbles[i];
          BUBBLE[b.r - 1].draw(g, b.x + Math.sin(t * 5.2 + b.ph) * 1.4 - b.r / 2, b.y - b.r / 2);
        }
        for (i = 0; i < pops.length; i++) POP.draw(g, pops[i].x - 1, pops[i].y - 1);
      }

      return { update: update, draw: draw };
    }
  });
})(window.Holo);
