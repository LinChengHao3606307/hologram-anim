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

  /* ================================ 精灵 ================================ */

  var P = {
    a: '#24365e',   // 鮟鱇鱼暗面
    b: '#3d5c94',   // 鮟鱇鱼受光面
    c: '#7fc4ff',   // 鮟鱇鱼荧光轮廓
    t: '#fffbe0',   // 牙齿
    y: '#ffd45e',   // 发光的眼睛
    l: '#2f6fb5',   // 灯笼鱼背部
    s: '#cfe9ff',   // 灯笼鱼银色腹部
    f: '#3cf2ff',   // 发光器
    k: '#ffe066',   // 灯笼鱼亮眼
    // 格陵兰鲨：远景暗板岩灰蓝，越低透明度越像隔着黑水
    h: '#39485a',   // 暗背
    H: '#4b5e72',   // 灰蓝体侧
    u: '#7b90a2',   // 苍灰腹部
    e: '#bcd4e4'    // 微亮小眼
  };

  function sp(rows, pal) { return Holo.makeSprite(rows, pal || P); }

  function wagTail(rows, tailCols, dy) {
    var h = rows.length, w = rows[0].length, out = [], y, x;
    for (y = 0; y < h; y++) {
      var line = '';
      for (x = 0; x < w; x++) {
        if (x < tailCols) {
          var sy = y - dy;
          line += (sy >= 0 && sy < h) ? rows[sy].charAt(x) : '.';
        } else {
          line += rows[y].charAt(x);
        }
      }
      out.push(line);
    }
    return out;
  }

  // 鮟鱇鱼（朝右）：大嘴利齿，身体靠一圈冷蓝轮廓光勾出来；钓竿和灯笼动态画
  var ANGLER_A = [
    '..........ccccc....',
    '.........cbbbbbbc..',
    '.....caccbbbbbbbbb.',
    '..ccaaacbbbbybbbbb.',
    'caaaaaacbbbbbbbbbb.',
    '.caaaaacbbbbbtbbbbt',
    'caaaaaaaaaaa.t.t...',
    '...caaacaaaaaaaaaa.',
    '......caaaaaaaac...',
    '..........caaaac...',
    '............ccc....'
  ];
  var ANGLER_B = [
    '..........ccccc....',
    '.........cbbbbbbc..',
    '......caccbbbbbbbb.',
    '...ccaaacbbbbybbbb.',
    '..caaaaacbbbbbbbbb.',
    '...caaaaacbbbbtbbbt',
    '....caaaaaaaa.t.t..',
    '.....caaacaaaaaaaa.',
    '........caaaaaaaac.',
    '..........caaaac...',
    '............ccc....'
  ];

  // 灯笼鱼（Myctophum punctatum，15×5）：细长暗金属银灰梭形体 + 招牌超大亮眼 + 细尾柄叉尾 + 腹侧一排电光青发光器
  var LANTERN_PAL = { d: '#303846', b: '#4a576b', s: '#7d92aa', w: '#d8eeff', f: '#54ffff', k: '#10141c' };
  var LANTERN_A = [
    '.......ddddd...',
    's....ddbbbbwbd.',
    '.sbbbssssswkwsd',
    's...bdfdfdfdfbd',
    '.......bb......'
  ];
  var LANTERN_B = [
    '.......ddddd...',
    '.s...ddbbbbwbd.',
    's.bbbssssswkwsd',
    '.s..bdfdfdfdfbd',
    '.......bb......'
  ];

  /* ================== 格陵兰鲨（Somniosus microcephalus，62 × 17，远景低透明度） ================== */

  var GREENLAND_PAL = { a: '#4b5563', b: '#576272', c: '#647080', d: '#727f90', e: '#808e9e', f: '#909eae', g: '#a0aebc', h: '#b2bfc9', i: '#c3cfd8', j: '#d4dee6', E: '#e4f4ff' };
  var GREENLAND_ROWS = [
    '..............................fef.............................',
    '..............................ffffc...........................',
    'c............................feeefdc..........................',
    'eccb.........................fdeddedaaaaaaaaaab...............',
    '.ddecb..........fdcb........dbaabbaaaaabbbbbaaabbaab..........',
    '..eefeca........dcccdbaaaaabaaabbbbccccccccccccbbabbbbbbb.....',
    '...eegfdcb.....ecdbbaaabbbbcccddccdddddcccccccaaaabcccccbbbbb.',
    '....feggeedb..baababbbccccddedeeeeeeddddcccbabcbbccccccEdbddee',
    '.....eehgfdcccccdddeddeeeeeeffeffeeeddcbbbaacccdcdecdddddeghhf',
    '.....ecdhhhhgggfgggfggggggggffffffedddcbbbbbbefeeefdfffggiihg.',
    '......dbfhihghgghhhhhhhhgffffffffeeedeeeeeecaacdeefggiiiihf...',
    '......dddfg..........ggffgffhhhhhhhihhhhhgdaaaabfhiihijihg....',
    '.....fddec............fefgfhiiiijjjjjjjjifcaaaadghhgggf.......',
    '......e................fddff.ggghhiiijjiigcaaacdf.............',
    '........................ee...............gdbab................',
    '..........................................eccc................',
    '..........................................ge..................'
  ];

  // 大王乌贼（Architeuthis dux，48 × 15，外套膜与宽大菱形箭头尾鳍朝右，展开腕足与两条带棒端长触腕朝左拖曳）
  var SQUID_PAL = { d: '#7a222c', r: '#b83842', m: '#d9585e', p: '#eb8a88', s: '#f5bdb8', w: '#fce4df', K: '#14121c', W: '#f0f8ff' };
  var SQUID_ROWS = [
    '..rrr....mmmmm..................................................'.slice(0, 48),
    '.rppppmmm.....mr................................................'.slice(0, 48),
    'pp..............rr......................rr......................'.slice(0, 48),
    '......d...drrrrr..r....................rmmr.....................'.slice(0, 48),
    '.......ddd......rrrr.......rrrrrrrrr..rmppmr....................'.slice(0, 48),
    '............rrrm...rrrrrr.rppppppppprrrrpppmrr..................'.slice(0, 48),
    '.......ddddr....mmmmmmpWmrmssssssssspppprrrpmmr.................'.slice(0, 48),
    '.....................mmKmrmwwwwwwwwwwwwwppppppmr................'.slice(0, 48),
    '.......ddddr....mmmmmmmmmdmpppppppppppppdddpmmr.................'.slice(0, 48),
    '............rrrm...rrdddd.rpppppppppddddpppmrr..................'.slice(0, 48),
    '.......ddd......rrrd.......ddddddddd..rmppmr....................'.slice(0, 48),
    '......d...drrrrr..d....................rmmr.....................'.slice(0, 48),
    'mm..............dd......................rr......................'.slice(0, 48),
    '.dmmmmrrr.....rd................................................'.slice(0, 48),
    '..ddd....rrrrr..................................................'.slice(0, 48)
  ];

  // 抹香鲸（Physeter macrocephalus，64 × 16，朝右）：
  // 标志性占体长约 1/3 的硕大方正平额头 + 额头淡色乌贼伤疤 + 窄小下挂齿颌 + 低背驼峰 + 宽阔水平尾叶
  var WHALE_PAL = {
    a: '#222d3e', b: '#2f3f56', c: '#3f5370', d: '#52698a',
    e: '#6982a3', f: '#829bb8', g: '#9fb5cf', s: '#c2d4e6',
    E: '#e2f2ff', t: '#f0f6fc', K: '#0e1520'
  };
  var WHALE_ROWS = [
    '................................................................',
    '......................ccdd......................................',
    'ee.................bbccddeeeeffffeeeedddddcccccbbbb.............',
    'eeed.............bbccddeeffffggggfffffeeeedddddcccccbb..........',
    '.eeedd........abbccddeeffggggggffssgfffffeeeeeddddscccbb........',
    '..ddddc.....abbccddeeffgggggfffffgggfffssfeeeeeddddsccccb.......',
    '...cddcc..aabccddeeefffffgggggffffffffffffeeeeeeddddcccccb......',
    '....ccccaaabccdddeeeefffffffffffffeeeeeddddeeeeeddddcccccc......',
    '....bbcccaabccdddeeeeeeeffeeeeedddddddccccccddddddddcccccc......',
    '...bbbccc.aabccddddeeeeeeeeeeddddcccccbbbbbbKEcdddddbbbbcb......',
    '..bbbbcc...aabcccddddddddddccccbbbbbaaaaaaaaabbbccccbbbb........',
    '.bbbcc.......aabbcccccbbbbbbbbbbaaaaa.......abbbbtbtbtb.........',
    '.bbbc...........aaabbbbbbbbbccccbb...........aaabbbbb...........',
    '.........................bbcccccc...............................',
    '..........................bbcccc................................',
    '...........................abbb.................................'
  ];

  // 深海科研潜水艇（32 × 14，朝右）：圆润明黄耐压壳 + 指挥塔闪烁红灯 + 青蓝球形玻璃舱 + 底部钢橇 + 探照灯与尾桨
  var SUB_PAL = {
    a: '#94530a', b: '#c97b14', c: '#f2ac24', d: '#ffd64d', e: '#fff4b8',
    s: '#3a4c63', m: '#637a94', h: '#9cb2c9',
    g: '#22b8e6', G: '#7ef0ff', W: '#f2ffff', r: '#ff3650'
  };
  var SUB_ROWS = [
    '...............h................',
    '...............h................',
    '.............ssmss..............',
    '............scddcs..............',
    '..........bbccccccbb............',
    '.ss.....bbccdddddcccbgg.........',
    'ssmb..bbccddeeeeeeddcgGG........',
    'smmbbbccccdcGGccGGccdgGWG.......',
    'ssmb..bbcccGWWccWWccdgGGW.......',
    '.ss.....bbcccccccccccggGG.......',
    '..........abbbbbbbbbaagg........',
    '..........s.s.....s.s...........',
    '........sssssssssssssss.........',
    '.........mmmmmmmmmmmmm..........'
  ];

  // 活体动态精灵：逐像素驱动尾鳍摆波、背鳍/臀鳍起伏与胸鳍划水，
  // 盲测标本导出时传 { straight: true } 即绘制静态原图，零退化。
  var ANGLER_LIVING = Holo.makeLivingSprite(ANGLER_A, P, {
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
  var LANTERN_LIVING = Holo.makeLivingSprite(LANTERN_A, LANTERN_PAL, {
    tail: { cols: 5, amp: 1.05, waveLen: 1.6, power: 1.15 },
    dorsal: { x0: 7, x1: 11, yMax: 0, amp: 0.7, freq: 1.8, step: 0.35 },
    anal: { x0: 7, x1: 8, yMin: 4, amp: 0.7, freq: 1.8, step: 0.4 },
    pecFin: { x: 10, y: 3, len: 2, color: '#7d92aa', shade: '#303846', hi: '#d8eeff', freq: 2.2, baseAngle: 2.45, sweep: 0.78 }
  });
  var GREENLAND_LIVING = Holo.makeLivingSprite(GREENLAND_ROWS, GREENLAND_PAL, {
    tail: { cols: 20, amp: 2.4, waveLen: 2.6, power: 1.35, swayX: 0.9 },
    dorsal: { x0: 15, x1: 36, yMax: 4, amp: 1.0, freq: 1.2, step: 0.2, swayX: 1.0 },
    anal: { x0: 21, x1: 29, yMin: 12, amp: 0.9, freq: 1.2, step: 0.25, swayX: 0.8 },
    pectoral: { x0: 39, x1: 48, y0: 13, y1: 16, dx: 2.3, dy: 1.3, freq: 1.15, phaseOff: 0.7 }
  });
  var WHALE_LIVING = Holo.makeLivingSprite(WHALE_ROWS, WHALE_PAL, {
    tail: { cols: 22, amp: 2.7, waveLen: 2.5, power: 1.35, swayX: 0.9 },
    dorsal: { x0: 19, x1: 28, yMax: 3, amp: 0.7, freq: 1.1, step: 0.22 },
    pectoral: { x0: 24, x1: 34, y0: 12, y1: 15, dx: 2.2, dy: 1.2, freq: 1.1, phaseOff: 0.6 }
  });
  var SUB_SPRITE = sp(SUB_ROWS, SUB_PAL);

  /* ============================== 多样玄武岩火山、热液烟囱、沉船、宝箱与巨型管虫 ============================== */

  // 连续落地的深渊玄武岩海床线：所有火山、烟囱、沉船、宝箱、管虫均稳稳扎根于此，彻底消除悬空感
  function surf(x) {
    return 98 + Math.sin(x * 0.045) * 1.4 + Math.cos(x * 0.11) * 0.9;
  }

  /** 连续暗玄武岩海床地基：填满 surf(x) 到画幅底边 H，让整片深渊地形牢牢落地。 */
  function fillBed(g, rng, yOffset, pal) {
    for (var x = 0; x < W; x++) {
      var top = Math.round(surf(x)) + yOffset;
      for (var y = top; y < H; y++) {
        var d = y - top, n = rng(), c;
        if (d === 0) c = n < 0.55 ? pal[0] : pal[1];
        else if (d < 3) c = n < 0.16 ? pal[0] : pal[1];
        else c = n < 0.08 ? pal[1] : (n > 0.85 ? pal[3] : pal[2]);
        g.fillStyle = c;
        g.fillRect(x, y, 1, 1);
      }
    }
  }

  /**
   * 1. 不对称锯齿火山 / 裂隙海山（jaggedSeamount）：
   *    左右坡度各异、带台阶状玄武岩陡崖与不规则缺口峰顶，可选蜿蜒炽热岩浆裂纹，绝非雷同三角锥。
   */
  function jaggedSeamount(g, rng, cx, h, w, opts) {
    opts = opts || {};
    var topY = Math.round(surf(cx)) - h;
    var bottomY = H;
    var span = Math.max(1, bottomY - topY);
    var skewL = opts.skewL || rng.range(0.65, 1.35);
    var skewR = opts.skewR || rng.range(0.65, 1.35);
    var lean = opts.lean || rng.range(-0.22, 0.22);
    var ph1 = rng() * TAU, ph2 = rng() * TAU;
    var crackOff = rng.range(-0.25, 0.25);

    for (var y = topY; y < bottomY; y++) {
      var f = (y - topY) / span;
      var shift = lean * (bottomY - y);
      var terraceL = Math.sin(y * 0.42 + ph1) * 1.4 + Math.cos(y * 0.95 + ph2) * 0.7;
      var terraceR = Math.cos(y * 0.38 + ph2) * 1.5 + Math.sin(y * 0.88 + ph1) * 0.8;
      var halfL = Math.max(1, Math.round(w * 0.5 * skewL * (0.14 + 0.92 * Math.pow(f, 0.84)) + terraceL * f));
      var halfR = Math.max(1, Math.round(w * 0.5 * skewR * (0.14 + 0.92 * Math.pow(f, 0.84)) + terraceR * f));
      var xStart = Math.round(cx + shift - halfL);
      var xEnd = Math.round(cx + shift + halfR);
      var crackX = Math.round(cx + shift + crackOff * halfR + Math.sin(y * 0.45 + ph1) * 1.6);

      for (var x = xStart; x <= xEnd; x++) {
        if (x < 0 || x >= W) continue;
        // 顶部不对称火山口缺口
        if (opts.caldera && y === topY && Math.abs(x - (cx + shift)) <= 1) continue;
        var c;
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
          var stria = ((x * 5 + y * 3) & 15) === 0;
          c = stria ? '#2e4057' : (f > 0.72 ? '#131d2b' : (rng() < 0.08 ? '#2a3b52' : '#1b2638'));
        }
        g.fillStyle = c;
        g.fillRect(x, y, 1, 1);
      }
    }
  }

  /**
   * 2. 多塔热液黑烟囱（blackSmokerChimney）：
   *    深海标志性的层叠硫化物烟囱群——高低错落的主副烟囱塔 + 外突矿物帽檐 + 炽热裂口喉管。
   */
  function blackSmokerChimney(g, rng, cx, h, w, subTowers) {
    var baseY = Math.round(surf(cx)) + 2;
    // 先铺宽厚不规则矿堆底座（稳稳扎根到画幅底部 H）
    jaggedSeamount(g, rng, cx, Math.round(h * 0.48), w, { skewL: 1.1, skewR: 0.95, lean: rng.range(-0.1, 0.1) });

    var towers = [{ dx: 0, th: h, tw: 5, vent: true }];
    if (subTowers) {
      for (var s = 0; s < subTowers.length; s++) towers.push(subTowers[s]);
    }
    for (var ti = 0; ti < towers.length; ti++) {
      var tw = towers[ti];
      var tx = cx + tw.dx;
      var topY = baseY - tw.th;
      var ph = rng() * TAU;
      for (var y = topY; y < H; y++) {
        var f = clamp((y - topY) / Math.max(1, baseY - topY), 0, 1);
        // 烟囱特征：每隔 3~5 像素向外鼓出一圈粗糙矿石帽檐（法兰结构）
        var flange = ((y - topY) % 4 === 2 && f > 0.12 && f < 0.85) ? 1 : 0;
        var half = Math.max(1, Math.round(tw.tw * 0.5 * (0.65 + 0.75 * f) + flange));
        var wobble = Math.round(Math.sin(y * 0.35 + ph) * 0.7);
        for (var dx = -half; dx <= half; dx++) {
          var x = tx + dx + wobble;
          if (x < 0 || x >= W) continue;
          var c;
          if (tw.vent && y === topY && Math.abs(dx) <= 1) {
            c = dx === 0 ? '#ffa44a' : '#d14c26';
          } else if (tw.vent && y === topY + 1 && dx === 0) {
            c = '#822818';
          } else if (dx === -half) {
            c = flange ? '#637e9e' : '#4a627d';
          } else if (dx === half) {
            c = '#0f1621';
          } else if (flange && y % 2 === 0) {
            c = '#384c66';
          } else {
            c = rng() < 0.12 ? '#2e4159' : '#1b2638';
          }
          g.fillStyle = c;
          g.fillRect(x, y, 1, 1);
        }
      }
    }
  }

  /**
   * 3. 阶梯玄武岩柱断崖（basaltColumns）：
   *    数根高低错落的六棱柱状玄武岩断块，顶面平削微斜，带竖直节理暗纹，构筑深海海沟地质层次。
   */
  function basaltColumns(g, rng, cx, maxH, count, colW) {
    var baseY = Math.round(surf(cx)) + 2;
    var cw = colW || 4;
    var startX = cx - Math.round((count * cw) * 0.5);
    for (var i = 0; i < count; i++) {
      var u = (i / Math.max(1, count - 1)) * 2 - 1;
      var ch = Math.round(maxH * (1 - 0.42 * u * u) * rng.range(0.76, 1.12));
      var topY = baseY - ch;
      var x0 = startX + i * cw;
      var slant = rng.int(-1, 1);
      for (var dx = 0; dx < cw; dx++) {
        var x = x0 + dx;
        if (x < 0 || x >= W) continue;
        var yTop = topY + (dx > cw * 0.5 ? slant : 0);
        for (var y = yTop; y < H; y++) {
          var c;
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

  /**
   * 4. 枕状熔岩丘（pillowLavaMound）：
   *    洋中脊特有的圆润叠堆枕状玄武岩丘，石缝深处透出微弱暗红冷却余热。
   */
  function pillowLavaMound(g, rng, cx, rx, ry, hotSeams) {
    var by = Math.round(surf(cx)) + 2;
    var lobes = [
      { ox: -rx * 0.45, oy: 1, lr: rx * 0.52, lh: ry * 0.72 },
      { ox: rx * 0.42,  oy: 1, lr: rx * 0.50, lh: ry * 0.68 },
      { ox: 0,          oy: -1, lr: rx * 0.58, lh: ry * 0.96 }
    ];
    for (var l = 0; l < lobes.length; l++) {
      var lb = lobes[l];
      for (var dy = -Math.ceil(lb.lh); dy <= H - by; dy++) {
        for (var dx = -Math.ceil(lb.lr); dx <= Math.ceil(lb.lr); dx++) {
          var y = Math.round(by + lb.oy + dy);
          if (y >= H) continue;
          if (dy < 0) {
            var d2 = (dx * dx) / (lb.lr * lb.lr) + (dy * dy) / (lb.lh * lb.lh);
            if (d2 > 1) continue;
            var c;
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

  /** 125m 极远景（z=0）：落地的深渊远山——阶梯柱断崖、宽斜火山脊与远处烟囱剪影，各不相同。 */
  function buildFarAbyss(rng) {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.globalAlpha = 0.34;
    fillBed(g, rng, -5, ['#394e69', '#253447', '#182332', '#111824']);
    jaggedSeamount(g, rng, 54, 24, 38, { skewL: 1.3, skewR: 0.75, lean: -0.15, caldera: true });
    basaltColumns(g, rng, 102, 19, 6, 4);
    jaggedSeamount(g, rng, 144, 27, 40, { skewL: 0.8, skewR: 1.25, lean: 0.14 });
    var farDots = [[51, 82], [58, 88], [99, 86], [142, 80], [149, 87]];
    for (var i = 0; i < farDots.length; i++) {
      g.fillStyle = i % 2 === 0 ? '#4e78c8' : '#7a52b8';
      g.fillRect(farDots[i][0], farDots[i][1], 1, 1);
    }
    g.globalAlpha = 1;
    return cv;
  }

  /** 64m 远中景（z=1）：远中景黑烟囱塔、枕状熔岩丘与不对称断崖，彻底告别千篇一律。 */
  function buildMidFarAbyss(rng) {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.globalAlpha = 0.50;
    fillBed(g, rng, -2, ['#3d526e', '#26354a', '#192434', '#121a26']);
    blackSmokerChimney(g, rng, 48, 17, 22, [{ dx: 6, th: 11, tw: 3, vent: false }]);
    pillowLavaMound(g, rng, 96, 13, 9, false);
    basaltColumns(g, rng, 162, 16, 5, 4);
    var midDots = [[47, 89], [52, 94], [95, 92], [160, 88], [165, 93]];
    for (var i = 0; i < midDots.length; i++) {
      g.fillStyle = i % 2 === 0 ? '#38c8ff' : '#a864ff';
      g.fillRect(midDots[i][0], midDots[i][1], 1, 1);
    }
    g.globalAlpha = 1;
    return cv;
  }

  /** 1m 近景（z=4）：左侧阶梯玄武岩柱崖角 + 右侧裂隙枕状岩礁与荧光晶簇。 */
  function buildNearAbyss(rng) {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    basaltColumns(g, rng, 9, 18, 5, 4);
    jaggedSeamount(g, rng, 184, 20, 28, { skewL: 1.25, skewR: 0.7, lean: 0.18, fissure: true });
    var nearDots = [[7, 88], [11, 93], [14, 97], [179, 89], [184, 93], [176, 97]];
    for (var i = 0; i < nearDots.length; i++) {
      g.fillStyle = i % 2 === 0 ? '#3ef2ff' : '#ff6ee8';
      g.fillRect(nearDots[i][0], nearDots[i][1], 1, 1);
    }
    return cv;
  }

  /** 绘制坐落在 27m 海床上的古老木质沉船（斜陷沙床、断桅、船骨与幽光舷窗）。 */
  function drawStaticShipwreck(g, bx, by) {
    var W1 = '#38251a', W2 = '#543927', W3 = '#785438', W4 = '#9c7350';
    var M1 = '#1f4f4a', M2 = '#39a690'; // 船体附着的荧光海苔
    // 船体下半嵌入海床，整体微倾（船首朝左微翘，船尾朝右略沉）
    for (var dx = 0; dx < 40; dx++) {
      var tilt = Math.round((dx - 16) * 0.08);
      var hullTop = by - 9 + tilt + (dx < 6 ? -(6 - dx) * 0.45 : (dx > 31 ? -3 : 0));
      var hullBot = by + 2 + tilt;
      var y0 = Math.round(hullTop), y1 = Math.round(hullBot);
      for (var y = y0; y <= y1; y++) {
        // 船身中段裂开一道破口，露出弯曲船肋骨
        if (dx >= 15 && dx <= 24 && y < y0 + 4 && (dx % 3 !== 0)) continue;
        // 左船头尖削收尾
        if (dx < 4 && y > y1 - (4 - dx)) continue;
        var col = (y === y0) ? W4 : ((y - y0) % 3 === 0 ? W1 : (y < y0 + 5 ? W3 : W2));
        if ((dx === 8 || dx === 29 || dx === 34) && y === y0 + 1) col = M2;
        else if ((dx === 7 || dx === 28) && y === y0 + 2) col = M1;
        g.fillStyle = col;
        g.fillRect(bx + dx, y, 1, 1);
      }
    }
    // 船首折断的斜桅杆
    for (var s = 0; s < 7; s++) {
      g.fillStyle = s > 4 ? W4 : W3;
      g.fillRect(bx - s, by - 10 - Math.round(s * 0.55), 1, 1);
    }
    // 船尾残破舵楼与两扇隐约幽光舷窗
    g.fillStyle = '#38c8d8';
    g.fillRect(bx + 33, by - 7, 2, 2);
    g.fillStyle = '#a8f8ff';
    g.fillRect(bx + 33, by - 7, 1, 1);
    g.fillStyle = '#d99a38';
    g.fillRect(bx + 37, by - 7, 1, 2);
    // 船身中央折断的主桅与歪斜横桁
    for (var m = 0; m < 19; m++) {
      g.fillStyle = m % 4 === 0 ? W1 : (m > 14 ? W4 : W3);
      g.fillRect(bx + 19, by - 9 - m, 2, 1);
    }
    for (var yx = -8; yx <= 8; yx++) {
      g.fillStyle = yx % 3 === 0 ? W2 : W3;
      g.fillRect(bx + 19 + yx, by - 22 + Math.round(yx * 0.2), 1, 1);
    }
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

  // 27m 主景（z=2）：稳稳落地的玄武岩海床、双塔黑烟囱、枕状熔岩丘、裂隙火山、古老沉船与荧光菌斑。
  function buildFloor(rng) {
    var cv = Holo.el('canvas');
    cv.width = W;
    cv.height = H;
    var g = cv.getContext('2d');

    // 先铺连续玄武岩海床地基，再把各异热液地貌牢牢扎根于海床
    fillBed(g, rng, 0, ['#435875', '#27364c', '#182332', '#101824']);

    // 左侧：多塔热液黑烟囱（主烟囱 x=27 高耸突出 + 左右两座错落副烟囱，告别统一三角锥）
    blackSmokerChimney(g, rng, 27, 25, 28, [
      { dx: -7, th: 15, tw: 3, vent: false },
      { dx: 8,  th: 17, tw: 4, vent: true }
    ]);
    // 左中：低矮枕状熔岩丘（带炽热石缝）
    pillowLavaMound(g, rng, 50, 10, 8, true);
    // 右侧：不对称裂隙大火山（带歪斜陡壁、火山口缺口与坡面熔岩裂纹）+ 旁侧柱状玄武岩断块
    jaggedSeamount(g, rng, 148, 22, 30, { skewL: 1.2, skewR: 0.85, lean: -0.10, vent: true, fissure: true, caldera: true });
    basaltColumns(g, rng, 169, 13, 4, 3);

    // 坐落在中央海床上的古老沉船（x=64..104）
    drawStaticShipwreck(g, 64, Math.round(surf(84)) - 1);

    // 岩脊与海床上的荧光菌斑与热液矿物冷光
    var spots = [
      [25, 86], [31, 91], [22, 94], [48, 94], [55, 96],
      [60, 98], [130, 97], [146, 86], [151, 90], [142, 93],
      [166, 91], [171, 95], [36, 98], [155, 96]
    ];
    for (var i = 0; i < spots.length; i++) {
      g.fillStyle = i % 3 === 0 ? '#2ef0ff' : (i % 3 === 1 ? '#7892ff' : '#d866ff');
      g.fillRect(spots[i][0], spots[i][1], 1, 1);
    }
    return cv;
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
    Holo.drawScaledLayer(g, w.x, y, 64, 16, 6, d.scale, d.alpha * fade, function (ctx, ox, oy) {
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

  /** 深海大王乌贼（48×15）：喷水收缩推进 + 宽大菱形箭头尾鳍波动 + 8 条腕足与 2 条长触腕大波浪飘曳（频率与瞬时喷射游速成正比）。 */
  function drawGiantSquid(g, v, t) {
    var h = SQUID_ROWS.length, w = SQUID_ROWS[0].length;
    var sp = v.phase || 0;
    var jp = v.jetPhase || 0;
    var cy = v.straight ? v.baseY : (v.baseY + Math.sin(jp * 0.65 + v.ph) * 2.2);
    var jetSqueeze = v.straight ? 0 : Math.pow(Math.max(0, Math.sin(jp + v.ph)), 2);
    var pulse = (((sp * 0.35 + v.ph) % 1) + 1) % 1;
    for (var col = 0; col < w; col++) {
      var tentFrac = col < 21 ? (1 - col / 21) : 0;
      var wave = (v.straight || !tentFrac) ? 0
        : Math.round(Math.sin(sp + v.ph - tentFrac * 3.8) * (0.6 + tentFrac * 2.2));
      var sx = Math.round(v.x + (v.dir > 0 ? col : (w - 1 - col)));
      var mantleGlow = (!v.straight && col >= 26 && col <= 41)
        ? Math.max(0, 1 - Math.abs((col - 26) / 15 - pulse) * 4.2) : 0;
      for (var row = 0; row < h; row++) {
        var ch = SQUID_ROWS[row].charAt(col);
        if (ch === '.') continue;
        var extraY = 0;
        if (!v.straight) {
          if (col >= 36 && (row <= 4 || row >= 10)) {
            // 菱形尾鳍外缘像翼片一样轻柔波动（顺流向后传播，频率随瞬时喷射游速相位 sp 同步）
            var finEdge = Math.abs(row - 7) / 7;
            extraY = Math.round(Math.sin(sp * 1.1 + col * 0.45 + v.ph) * 1.5 * finEdge);
          } else if (col >= 26 && col <= 41 && jetSqueeze > 0.35) {
            // 喷水时外套膜向中轴轻微收缩
            extraY = row < 6 ? 1 : (row > 8 ? -1 : 0);
          } else if (tentFrac > 0.15) {
            // 喷水时腕足略收束，滑行时舒展张开
            var spread = (0.45 - jetSqueeze) * 1.35 * tentFrac;
            extraY = Math.round((row < 7 ? -spread : (row > 7 ? spread : 0)));
          }
        }
        var sy = Math.round(cy + row + wave + extraY);
        g.fillStyle = ((mantleGlow > 0.6 || jetSqueeze > 0.72) && (ch === 's' || ch === 'w')) ? '#ffdcf4' : SQUID_PAL[ch];
        g.fillRect(sx, sy, 1, 1);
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

    create: function (env) {
      var rng = env.rng;
      var farAbyss = buildFarAbyss(rng);
      var midFarAbyss = buildMidFarAbyss(rng);
      var floor = buildFloor(rng);
      var nearAbyss = buildNearAbyss(rng);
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
      var snow = [], plumes = [];
      var plumeT = 0, i, p;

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

        // ---- 图层 0（125m 极远景）：深渊远山海床剪影 + 远发光海鞭 + 125m 生物 ----
        g.drawImage(farAbyss, 0, 0);
        drawSeawhipsAt(g, 0, t);
        drawDepthLayer(g, 0, t);

        // ---- 图层 1（64m 远中景）：远中黑烟囱、枕状岩、断崖 + 64m 管虫与海鞭 + 64m 生物 ----
        g.drawImage(midFarAbyss, 0, 0);
        drawTubewormsAt(g, 1, t);
        drawSeawhipsAt(g, 1, t);
        drawDepthLayer(g, 1, t);

        // ---- 图层 2（27m 中景）：落地玄武岩海床、多塔黑烟囱、裂隙火山、古老沉船与发光宝箱 + 27m 巨型管虫 + 27m 生物 ----
        g.drawImage(floor, 0, 0);
        drawWreckAndChestDynamic(g, t);
        drawTubewormsAt(g, 2, t);
        drawDepthLayer(g, 2, t);

        // ---- 图层 3（8m 近中景）：热液口微泡 + 8m 亮管虫与海鞭 + 8m 生物 ----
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

        // ---- 图层 4（1m 贴近前景）：1m 生物 + 落地近景玄武岩崖角与亮红管虫 ----
        drawDepthLayer(g, 4, t);
        g.drawImage(nearAbyss, 0, 0);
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
