/*!
 * pixel-fish-tank-deep-sea/scene.js —— 像素鱼缸 · 深海（192 × 108，30 帧/秒）
 * ==========================================================================
 * 画幅 16:9，在 1920 × 1080 的屏上正好整数放大 10 倍，逐像素对齐。
 *
 * 全息约束：纯黑就是无边深渊，什么都不铺。只画自带生物荧光的生命：脉动的
 * 发光水母、举着灯笼的鮟鱇鱼、列队巡游的灯笼鱼群、缓缓下沉的海雪、
 * 底部玄武岩尖脊与热液微泡，以及偶有现身的稀客（皇带鱼、发光大王乌贼）。
 *
 * 游速按深海生态习性区分（伏击与大型生物极慢，群游小鱼更活跃）：
 *   大水母 (漂移 ~1.8 px/s，慢脉动) < 小水母 (~2.6，快脉动)
 *   < 鮟鱇鱼 (3.6~4.4，极慢悬停伏击) < 皇带鱼稀客 (5.0，丝带波浪缓游)
 *   < 大王乌贼稀客 (均速 ~7.4，间歇喷水推进) < 灯笼鱼群 (12~23，中层灵动巡游)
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
    k: '#ffe066'    // 灯笼鱼亮眼
  };

  function sp(rows) { return Holo.makeSprite(rows, P); }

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

  // 灯笼鱼：腹部一排发光器
  var LANTERN_A = [
    '..llllk',
    'llllsss',
    '.f.f.f.'
  ];
  var LANTERN_B = [
    '..llllk',
    '.lllsss',
    '..f.f.f'
  ];

  var ANGLER_FRAMES = [sp(ANGLER_A), sp(ANGLER_B)];
  var LANTERN_FRAMES = [sp(LANTERN_A), sp(LANTERN_B)];

  /* ============================== 玄武岩海床与热液口 ============================== */

  function surf(x) { return 100 + 0.0011 * (x - CX) * (x - CX); }

  function ridge(g, rng, cx, h, w) {
    var base = Math.round(surf(cx)) + 2;
    for (var j = 0; j < h; j++) {
      var half = Math.round(w / 2 * (0.24 + 0.76 * (j / h)));
      for (var i = -half; i <= half; i++) {
        var x = cx + i, y = base - h + j, c;
        if (j === 0 || i === -half) c = '#516a87';
        else if (j < 2) c = '#304159';
        else if (i >= half - 1 || j >= h - 2) c = '#101824';
        else c = rng() < 0.09 ? '#304159' : '#192434';
        g.fillStyle = c;
        g.fillRect(x, y, 1, 1);
      }
    }
  }

  /** 宽屏深海玄武岩尖脊、热液烟囱与荧光菌斑，只画一次。 */
  function buildFloor(rng) {
    var cv = Holo.el('canvas');
    cv.width = W;
    cv.height = H;
    var g = cv.getContext('2d');

    ridge(g, rng, 28, 16, 22);
    ridge(g, rng, 46, 9, 14);
    ridge(g, rng, 76, 7, 13);
    ridge(g, rng, 118, 8, 15);
    ridge(g, rng, 148, 18, 24);
    ridge(g, rng, 168, 10, 14);

    // 岩脊上的荧光菌斑与热液矿物冷光
    var spots = [
      [27, 90], [31, 93], [24, 95], [45, 95], [48, 97],
      [75, 96], [118, 95], [147, 87], [151, 91], [144, 94],
      [167, 94], [170, 97], [34, 98], [154, 96]
    ];
    for (var i = 0; i < spots.length; i++) {
      g.fillStyle = i % 3 === 0 ? '#2ef0ff' : (i % 3 === 1 ? '#7892ff' : '#d866ff');
      g.fillRect(spots[i][0], spots[i][1], 1, 1);
    }
    return cv;
  }

  // 热液口旁微发光的深海管虫丛（轻微摇曳）
  var TUBEWORMS = [
    { x: 37, h: 7, ph: 0.4 }, { x: 40, h: 9, ph: 1.8 }, { x: 42, h: 6, ph: 3.1 },
    { x: 138, h: 8, ph: 1.1 }, { x: 141, h: 10, ph: 2.5 }, { x: 144, h: 6, ph: 4.0 }
  ];

  function drawTubeworms(g, t) {
    for (var i = 0; i < TUBEWORMS.length; i++) {
      var w = TUBEWORMS[i];
      var base = Math.round(surf(w.x)) - 2;
      for (var j = 0; j < w.h; j++) {
        var f = j / w.h;
        var sx = Math.round(w.x + Math.sin(t * 1.4 + w.ph + j * 0.25) * f * 1.2);
        var sy = base - j;
        g.fillStyle = j >= w.h - 2 ? '#ff4a6e' : (j === w.h - 3 ? '#c8e4ff' : '#4a627d');
        g.fillRect(sx, sy, 1, 1);
      }
    }
  }

  /* ============================== 发光水母 ============================== */

  function makeJelly(rng, x, y, r, pal) {
    // 越大的水母脉动越缓慢沉稳，小水母更轻盈活跃
    var rate = r >= 7 ? rng.range(1.25, 1.5) : rng.range(1.85, 2.25);
    var drift = r >= 7 ? 1.8 : 2.6;
    return {
      x: x, y: y, r: r, pal: pal,
      vx: rng.range(-drift, drift), vy: 0,
      drift: drift,
      phase: rng() * TAU,
      rate: rate,
      sway: rng() * TAU
    };
  }

  function updateJelly(j, dt, t) {
    j.phase += dt * j.rate;
    var beat = Math.sin(j.phase);
    var thrust = beat > 0.25 ? (beat - 0.25) * (j.r >= 7 ? 7.2 : 9.2) : -1.7;
    j.vy += (thrust - j.vy * 2.2) * dt;
    j.y -= j.vy * dt;
    j.x += (j.vx + Math.sin(t * 0.65 + j.sway) * 1.3) * dt;

    if (j.x < X_MIN + j.r + 4) { j.x = X_MIN + j.r + 4; j.vx = Math.abs(j.vx) || j.drift * 0.7; }
    if (j.x > X_MAX - j.r - 4) { j.x = X_MAX - j.r - 4; j.vx = -(Math.abs(j.vx) || j.drift * 0.7); }
    if (j.y < 14) { j.y = 14; j.vy = -1.1; }
    if (j.y > 68) { j.y = 68; j.vy = 2.4; }
  }

  function drawJelly(g, j, t) {
    var beat = Math.sin(j.phase);
    var rx = j.r * (1 - 0.16 * beat);
    var ry = j.r * (0.72 + 0.18 * beat);
    var cx = Math.round(j.x), cy = Math.round(j.y);
    var pulse = (t * 1.5 + j.sway) % 1;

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
        var sw = Math.sin(t * 2.6 + j.sway + k * 1.1 - i * 0.32) * (1.2 + f * 2.5);
        var tx = Math.round(cx + ox + sw);
        var ty = cy + 1 + i;
        var twave = Math.max(0, 1 - Math.abs(f - pulse) * 3.5);
        if (f > 0.72 && (i & 1)) continue;
        g.fillStyle = twave > 0.55 ? j.pal[2] : (f < 0.45 ? j.pal[1] : j.pal[0]);
        g.fillRect(tx, ty, 1, 1);
      }
    }
  }

  /* ================================ 鮟鱇鱼 ================================ */

  function makeAngler(rng, x, y, speed, yMin, yMax) {
    return {
      x: x, y: y, dir: rng.sign(), speed: speed,
      yMin: yMin, yMax: yMax,
      phase: rng() * TAU, bob: rng() * TAU,
      targetY: y, targetT: rng.range(3, 6),
      turnT: rng.range(10, 18), turn: 0, turned: false
    };
  }

  function updateAngler(a, dt, rng) {
    a.targetT -= dt;
    if (a.targetT <= 0) {
      a.targetT = rng.range(3.5, 7);
      a.targetY = rng.range(a.yMin, a.yMax);
    }
    a.y += (a.targetY - a.y) * Math.min(1, dt * 0.6);

    if (a.turn <= 0) {
      a.turnT -= dt;
      var atEdge = (a.dir > 0 && a.x + 20 > X_MAX - 6) || (a.dir < 0 && a.x < X_MIN + 6);
      if (atEdge || a.turnT <= 0) {
        a.turn = TURN;
        a.turnT = rng.range(10, 19);
      }
    }

    var v = a.speed;
    if (a.turn > 0) {
      a.turn -= dt;
      var p = 1 - Math.max(0, a.turn) / TURN;
      if (p >= 0.5 && !a.turned) { a.turned = true; a.dir = -a.dir; }
      v *= 1 - 2 * p;
    } else {
      a.turned = false;
    }
    a.x += a.dir * v * dt;
    a.phase += dt * (3.6 + Math.abs(v) * 0.35);
  }

  function drawAngler(g, a, t) {
    var frame = Math.floor(a.phase / Math.PI) % 2;
    var spr = ANGLER_FRAMES[frame];
    var sx = 1;
    if (a.turn > 0) {
      var p = 1 - Math.max(0, a.turn) / TURN;
      sx = Math.max(0.14, Math.abs(Math.cos(p * Math.PI)));
    }
    var y = a.y + Math.sin(t * 1.3 + a.bob) * 1.1;
    spr.draw(g, a.x, y, { flipX: a.dir < 0, scaleX: sx });
    if (sx < 0.85) return;

    var w = spr.w;
    function at(xi, yi) {
      return [Math.round(a.x + (a.dir > 0 ? xi : w - 1 - xi)), Math.round(y + yi)];
    }
    g.fillStyle = '#7fc4ff';
    [at(10, -1), at(11, -2), at(12, -3), at(13, -4)].forEach(function (q) { g.fillRect(q[0], q[1], 1, 1); });

    var bulb = at(15 + Math.round(Math.sin(t * 2.6 + a.bob)), -4);
    var glow = 0.6 + 0.4 * Math.sin(t * 4.2 + a.bob);
    g.fillStyle = mix('#2a1800', '#ff9e24', glow * 0.6);
    g.fillRect(bulb[0] - 2, bulb[1], 1, 1);
    g.fillRect(bulb[0] + 2, bulb[1], 1, 1);
    g.fillRect(bulb[0], bulb[1] - 2, 1, 1);
    g.fillRect(bulb[0], bulb[1] + 2, 1, 1);
    g.fillStyle = mix('#ff9e24', '#fff5b8', glow);
    g.fillRect(bulb[0] - 1, bulb[1] - 1, 3, 3);
    g.fillStyle = '#ffffff';
    g.fillRect(bulb[0], bulb[1], 1, 1);
  }

  /* ============================== 灯笼鱼群 ============================== */

  function makeSchool(rng, n) {
    var s = { tx: CX, ty: 44, timer: 0, lx: CX, ly: 44, lvx: 0, lvy: 0, fish: [] };
    for (var i = 0; i < n; i++) {
      s.fish.push({
        x: CX + rng.range(-16, 16), y: 44 + rng.range(-7, 7), vx: rng.range(-5, 5), vy: 0,
        ox: rng.range(-15, 15), oy: rng.range(-6, 6), phase: rng() * TAU
      });
    }
    return s;
  }

  function updateSchool(s, dt, rng) {
    s.timer -= dt;
    if (s.timer <= 0) {
      s.timer = rng.range(1.8, 3.6);
      var a = rng() * TAU, r = Math.sqrt(rng());
      s.tx = CX + Math.cos(a) * r * 66;
      s.ty = 44 + Math.sin(a) * r * 16;
    }
    s.lvx += (s.tx - s.lx) * dt * 4.2 - s.lvx * dt * 1.1;
    s.lvy += (s.ty - s.ly) * dt * 4.2 - s.lvy * dt * 1.1;
    var lv = Math.hypot(s.lvx, s.lvy);
    if (lv > 16) { s.lvx *= 16 / lv; s.lvy *= 16 / lv; }
    s.lx += s.lvx * dt;
    s.ly += s.lvy * dt;

    var fs = s.fish;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      var ax = (s.lx + f.ox - f.x) * 5, ay = (s.ly + f.oy - f.y) * 5;
      for (var j = 0; j < fs.length; j++) {
        if (j === i) continue;
        var o = fs[j], dx = f.x - o.x, dy = f.y - o.y, d2 = dx * dx + dy * dy;
        if (d2 < 32 && d2 > 0.01) {
          var push = (32 - d2) / 32 * 115 / d2;
          ax += dx * push;
          ay += dy * push;
        }
      }
      f.vx += ax * dt;
      f.vy += ay * dt;
      var spv = Math.hypot(f.vx, f.vy);
      if (spv > 23) { f.vx *= 23 / spv; f.vy *= 23 / spv; }
      else if (spv < 7 && spv > 0.01) { f.vx *= 7 / spv; f.vy *= 7 / spv; }
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.phase += dt * (7.5 + spv * 0.52);
    }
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
        if (idx === 0) {
          // 皇带鱼（Giant Oarfish）：54 像素长银色丝带 + 猩红背鳍冠，缓慢波浪游动
          vc.active = {
            type: 'oarfish',
            dir: dir,
            x: dir > 0 ? -58 : W + 4,
            baseY: rng.range(18, 44),
            speed: 5.0 * rng.range(0.92, 1.08),
            age: 0,
            ph: rng() * TAU
          };
        } else {
          // 发光大王乌贼（Giant Squid）：间歇喷水推进 + 躯干荧光脉动
          vc.active = {
            type: 'squid',
            dir: dir,
            x: dir > 0 ? -42 : W + 4,
            baseY: rng.range(24, 58),
            speed: 7.4 * rng.range(0.92, 1.08),
            age: 0,
            ph: rng() * TAU
          };
        }
      }
      return;
    }

    v.age += dt;
    if (v.type === 'squid') {
      // 乌贼喷水推进节奏：收缩时加速前冲，回弹时缓慢滑行
      var jet = 0.55 + 0.9 * Math.pow(Math.max(0, Math.sin(v.age * 2.1 + v.ph)), 2);
      v.x += v.dir * v.speed * jet * dt;
    } else {
      v.x += v.dir * v.speed * dt;
    }

    if ((v.dir > 0 && v.x > W + 16) || (v.dir < 0 && v.x < -64)) {
      vc.active = null;
      vc.wait = rng.range(18, 30);
    }
  }

  /** 皇带鱼（Regalecus glesne）：世界最长硬骨鱼，银白丝带体 + 贯通全长的鲜红背鳍冠与红缨。 */
  function drawOarfish(g, v, t) {
    var len = 54;
    for (var i = 0; i < len; i++) {
      // i = 0 是头部，i = len-1 是尾尖
      var f = i / (len - 1);
      var sx = Math.round(v.x + (v.dir > 0 ? (len - 1 - i) : i));
      var wave = Math.sin(t * 2.8 - i * 0.22 + v.ph) * (1.2 + f * 3.0);
      var sy = Math.round(v.baseY + wave);

      // 贯通全身的鲜红背鳍（随水波高低起伏）
      var crestH = i < 3 ? 0 : (f < 0.7 ? 2 : 1);
      var ripple = Math.sin(t * 8.5 - i * 0.45) > 0.2 ? 1 : 0;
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

      // 头部大眼与招牌向后飘拂的鲜红冠缨
      if (i === 1) {
        g.fillStyle = '#ffd95e';
        g.fillRect(sx, sy + 1, 1, 1);
      }
      if (i === 2) {
        for (var p = 1; p <= 6; p++) {
          var px = sx - v.dir * p;
          var py = sy - 1 - Math.round(p * 0.75 + Math.sin(t * 3.4 - p * 0.5) * 0.8);
          g.fillStyle = p > 4 ? '#ff8fa3' : '#ff2e4c';
          g.fillRect(px, py, 1, 1);
        }
      }
    }
  }

  /** 深海发光大王乌贼：菱形尾鳍 + 纺锤外套膜（带生物荧光脉冲）+ 大眼 + 拖曳腕足与两条长触腕。 */
  function drawGiantSquid(g, v, t) {
    // 乌贼喷水前进时尖端（外套膜尾部）朝前，触腕在后拖曳
    var dir = v.dir;
    var baseX = Math.round(v.x + (dir > 0 ? 34 : 0)); // 外套膜尖端位置
    var cy = Math.round(v.baseY + Math.sin(v.age * 1.4 + v.ph) * 2.0);
    var pulse = (t * 1.8 + v.ph) % 1;

    // 1) 外套膜 + 菱形尾鳍（沿 -dir 方向延展 16 像素）
    for (var i = 0; i < 16; i++) {
      var x = baseX - dir * i;
      var halfH;
      if (i < 5) halfH = Math.min(3, i);          // 菱形尾鳍展开
      else if (i < 7) halfH = 1;                  // 鳍后收腰
      else if (i < 14) halfH = 2;                 // 纺锤躯干
      else halfH = 1;                             // 颈部收窄

      var f = i / 15;
      var wave = Math.max(0, 1 - Math.abs(f - pulse) * 3.8);
      for (var dy = -halfH; dy <= halfH; dy++) {
        var edge = Math.abs(dy) === halfH;
        var col;
        if (wave > 0.52 && !edge) col = '#a8f8ff';
        else if (wave > 0.35 && edge) col = '#ff7ae6';
        else if (edge) col = '#c24a8f';
        else col = '#7a2564';
        g.fillStyle = col;
        g.fillRect(x, cy + dy, 1, 1);
      }
    }

    // 2) 头部与发光大眼（i = 16..18）
    for (var hi = 16; hi <= 18; hi++) {
      var hx = baseX - dir * hi;
      g.fillStyle = '#99347a';
      g.fillRect(hx, cy - 1, 1, 3);
    }
    g.fillStyle = '#ffe566';
    g.fillRect(baseX - dir * 17, cy - 1, 1, 1);
    g.fillStyle = '#ffffff';
    g.fillRect(baseX - dir * 17, cy, 1, 1);

    // 3) 4 条起伏腕足 + 2 条更长的细触腕（向 -dir 后方拖曳）
    var arms = [
      { oy: -2, len: 13, amp: 1.5, ph: 0.2, club: false },
      { oy: -1, len: 19, amp: 2.2, ph: 1.3, club: true },
      { oy: 0,  len: 14, amp: 1.3, ph: 2.4, club: false },
      { oy: 1,  len: 19, amp: 2.2, ph: 3.5, club: true },
      { oy: 2,  len: 12, amp: 1.5, ph: 4.6, club: false }
    ];
    for (var k = 0; k < arms.length; k++) {
      var ar = arms[k];
      for (var j = 1; j <= ar.len; j++) {
        var af = j / ar.len;
        var ax = baseX - dir * (18 + j);
        var ay = Math.round(cy + ar.oy + Math.sin(t * 3.6 + ar.ph - j * 0.32) * af * ar.amp);
        if (af > 0.78 && !ar.club && (j & 1)) continue;
        g.fillStyle = (ar.club && j >= ar.len - 2) ? '#ff9ee8' : (af < 0.5 ? '#c24a8f' : '#63c8ff');
        g.fillRect(ax, ay, 1, 1);
      }
    }
  }

  function drawVisitor(g, vc, t) {
    var v = vc.active;
    if (!v) return;
    if (v.type === 'oarfish') drawOarfish(g, v, t);
    else drawGiantSquid(g, v, t);
  }

  /* ================================ 登记 ================================ */

  Holo.defineScene({
    id: 'pixel-fish-tank-deep-sea',
    name: 'Deep Sea Tank',
    nameZh: '像素鱼缸 · 深海',
    description: '漆黑深渊里的生物荧光：脉动的发光水母、举着灯笼慢游伏击的鮟鱇鱼、灯笼鱼群、热液烟囱与海雪，偶有皇带鱼或发光大王乌贼掠过深渊。',
    width: W,
    height: H,
    fps: 30,
    seed: 37,

    create: function (env) {
      var rng = env.rng;
      var floor = buildFloor(rng);
      var jellies = [
        makeJelly(rng, 42, 30, 8, ['#1a659e', '#3ef0ff', '#e8ffff']),
        makeJelly(rng, 108, 24, 6, ['#70248c', '#ff5ce0', '#ffe3fa']),
        makeJelly(rng, 152, 42, 7, ['#1b4f9c', '#5ea8ff', '#e0f0ff']),
        makeJelly(rng, 76, 50, 5, ['#482994', '#a875ff', '#f0e6ff'])
      ];
      var anglers = [
        makeAngler(rng, 48, 66, 3.6, 56, 76),
        makeAngler(rng, 132, 54, 4.4, 44, 66)
      ];
      var school = makeSchool(rng, 12);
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
        for (i = 0; i < jellies.length; i++) updateJelly(jellies[i], dt, t);
        for (i = 0; i < anglers.length; i++) updateAngler(anglers[i], dt, rng);
        updateSchool(school, dt, rng);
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

        // 热液口零星浮起的微亮气泡
        plumeT -= dt;
        if (plumeT <= 0) {
          plumeT = rng.range(0.25, 0.65);
          var vx = rng() < 0.5 ? 28 : 148;
          var vy0 = vx === 28 ? 86 : 84;
          plumes.push({ x: vx + rng.range(-1, 1), y: vy0, vy: rng.range(8, 14), life: rng.range(1.8, 3.2), age: 0, ph: rng() * TAU });
        }
        for (i = plumes.length - 1; i >= 0; i--) {
          p = plumes[i];
          p.age += dt;
          p.y -= p.vy * dt;
          if (p.age >= p.life) plumes.splice(i, 1);
        }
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

        g.drawImage(floor, 0, 0);
        drawTubeworms(g, t);

        // 热液微泡
        for (i = 0; i < plumes.length; i++) {
          p = plumes[i];
          g.globalAlpha = (1 - p.age / p.life) * 0.72;
          g.fillStyle = '#4ad8ff';
          g.fillRect(Math.round(p.x + Math.sin(t * 4 + p.ph)), Math.round(p.y), 1, 1);
        }
        g.globalAlpha = 1;

        // 深海稀客（中后景掠过）
        drawVisitor(g, visitor, t);

        // 灯笼鱼群
        var fs = school.fish;
        for (i = 0; i < fs.length; i++) {
          var f = fs[i];
          var frame = Math.floor(f.phase / Math.PI) % 2;
          LANTERN_FRAMES[frame].draw(g, f.x - 3.5, f.y - 1.5, {
            flipX: f.vx < 0,
            scaleX: clamp(Math.abs(f.vx) / 5.5, 0.2, 1)
          });
        }

        // 鮟鱇鱼
        for (i = 0; i < anglers.length; i++) drawAngler(g, anglers[i], t);

        // 水母：小的在后，大的在前
        var order = jellies.slice().sort(function (p2, q) { return p2.r - q.r; });
        for (i = 0; i < order.length; i++) drawJelly(g, order[i], t);
      }

      return { update: update, draw: draw };
    }
  });
})(window.Holo);
