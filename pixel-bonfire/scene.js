/*!
 * pixel-bonfire/scene.js —— 像素篝火（128 × 72，30 帧/秒）
 * ==========================================================================
 * 画幅 16:9，在 1920 × 1080 的屏上正好整数放大 15 倍，在 384 × 216 画廊卡上
 * 正好整数放大 3 倍，保留颗粒感饱满的像素火焰。
 *
 * 全息约束：黑色就是透明，所以不画地面也不画夜空，只画会发光和被照亮的东西：
 * 火焰、木柴上的炭火、随热流飘散的火星、石圈，以及一小圈被火光点亮的抖动余晖。
 * ==========================================================================
 */
(function (Holo) {
  'use strict';

  var W = 128, H = 72, CX = 64;
  var TAU = Math.PI * 2;
  var hex = Holo.util.hex;
  var mix = Holo.util.mix;
  var PixelBuffer = Holo.PixelBuffer;

  /* 火焰调色板：从暗红到白。索引 0 是“没有火”，也就是透明。 */
  var FIRE = [
    '#000000',
    '#1b0400', '#2c0700', '#3f0a00', '#540e00', '#6a1200', '#821700', '#9b1c00',
    '#b42200', '#cd2a00', '#e43300', '#f63f00', '#ff4e08', '#ff5f12', '#ff701d',
    '#ff8129', '#ff9336', '#ffa645', '#ffb856', '#ffc968', '#ffd97c', '#ffe592',
    '#ffefa9', '#fff6c0', '#fffbd6', '#fffde9', '#ffffff'
  ];
  var firePal = new Uint32Array(FIRE.length);
  for (var pi = 1; pi < FIRE.length; pi++) firePal[pi] = hex(FIRE[pi]);

  var GLOW = ['#220800', '#3f1300', '#692000'].map(hex);
  var BARK = { hi: '#a36d3b', mid: '#6e4622', lo: '#3f2711', groove: '#4a2d14', char: '#1c0f07' };
  var STONE = { hi: '#b5bfc9', mid: '#727e8a', lo: '#3b434d' };
  var SPARK = ['#fff6bd', '#ffba47', '#ff6e1c', '#b82c08'].map(hex);

  // 有序抖动矩阵：让余晖呈像素画颗粒感而非模糊渐变
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  var SRC = 53;          // 热源所在行，正好在前排木柴上方
  var HALF = 17;         // 火堆半宽（像素）
  var profile = new Float32Array(W);
  for (pi = 0; pi < W; pi++) {
    var pd = (pi - CX) / HALF;
    profile[pi] = Math.abs(pd) < 1 ? Math.cos(pd * Math.PI / 2) : 0;
  }

  /* 热量 → 调色板索引。0.74 次方把暖色往上提，火苗显得更饱满。 */
  function fireIndex(v) {
    var idx = Math.pow(v / 255, 0.74) * firePal.length;
    return idx >= firePal.length ? firePal.length - 1 : idx | 0;
  }

  /* ---------------------------- 木柴和石头 ---------------------------- */

  /** 从 (x0, y0) 伸展到 (x1, y1) 的一根木柴，粗 t 像素；y 是木柴上沿的高度。 */
  function log(buf, x0, x1, y0, y1, t, lit) {
    for (var x = x0; x <= x1; x++) {
      var top = Math.round(y0 + (y1 - y0) * (x - x0) / (x1 - x0));
      var cap = (x === x0 || x === x1) ? 1 : 0;
      for (var k = cap; k < t - cap; k++) {
        var y = top + k, c;
        if (Math.abs(x - CX) < 15 && k <= 1) c = BARK.char;
        else if (k === 0) c = BARK.hi;
        else if (k === t - 1) c = BARK.lo;
        else c = (x * 31 + k * 17 + x0 * 7) % 7 === 0 ? BARK.groove : BARK.mid;
        buf.set(x, y, hex(c));
        if (lit && k === 0 && c !== BARK.char) lit.push(y * W + x);
      }
    }
  }

  /** 前面那根木柴朝向观众的年轮截面。 */
  function endGrain(buf, x1, top) {
    var r = hex('#ebc080'), d = hex('#ab6e36');
    buf.fill(x1 - 2, top + 1, 2, 1, d);
    buf.set(x1 - 3, top + 2, d);
    buf.fill(x1 - 2, top + 2, 2, 1, r);
    buf.set(x1, top + 2, d);
    buf.set(x1 - 3, top + 3, d);
    buf.set(x1 - 2, top + 3, r);
    buf.set(x1 - 1, top + 3, d);
    buf.set(x1, top + 3, d);
    buf.fill(x1 - 2, top + 4, 2, 1, d);
  }

  function stone(buf, cx, by, w, h, lit) {
    for (var j = 0; j < h; j++) {
      var inset = (j === 0 || j === h - 1) ? 1 : 0;
      for (var i = inset; i < w - inset; i++) {
        var x = cx - (w >> 1) + i, y = by - h + 1 + j, c;
        if (j === 0) c = STONE.hi;
        else if (j === h - 1 || i >= w - 2) c = STONE.lo;
        else c = STONE.mid;
        buf.set(x, y, hex(c));
        if (lit && j === 0) lit.push(y * W + x);
      }
    }
  }

  /* ================================ 登记 ================================ */

  Holo.defineScene({
    id: 'pixel-bonfire',
    name: 'Pixel Bonfire',
    nameZh: '像素篝火',
    description: '一堆燃着的篝火：火苗舔着木柴，火星随热流飘散又熄灭，石圈与炭火被火光照得一明一暗。',
    width: W,
    height: H,
    fps: 30,
    clear: false,
    seed: 5,

    create: function (env) {
      var rng = env.rng;
      var heat = new Uint8Array(W * H);
      var frame = new PixelBuffer(W, H);
      var back = new PixelBuffer(W, H);
      var front = new PixelBuffer(W, H);
      var glow = new Float32Array(W * H);
      var litBark = [], litStone = [];
      var sparks = [];
      var embers = [];
      var sparkT = 0, flick = 1;
      var i, x, y;

      // ---- 静态部分：后排交错木柴 → 前排粗柴与年轮 → 围石圈 ----
      log(back, 36, 72, 54.5, 49.5, 5);
      log(back, 56, 92, 49.5, 54.5, 5);
      log(front, 42, 86, 54, 54, 6, litBark);
      endGrain(front, 86, 54);

      [200, 235, 270, 305, 340].forEach(function (deg) {       // 火堆后面的石头
        var a = deg * Math.PI / 180;
        stone(back, Math.round(CX + Math.cos(a) * 26), Math.round(58.5 + Math.sin(a) * 4.5), 6, 3);
      });
      [180, 0, 155, 25, 130, 50, 108, 72, 90].forEach(function (deg) { // 前面和两侧的石头
        var a = deg * Math.PI / 180;
        var wide = Math.abs(Math.cos(a)) > 0.55 ? 6 : 7;
        stone(front, Math.round(CX + Math.cos(a) * 26), Math.round(57 + Math.sin(a) * 5.2), wide, 4, litStone);
      });

      // 木柴上烧红的炭火颗粒（两层错落，呼吸感更强）
      for (x = 46; x <= 82; x += 2) {
        embers.push({ x: x, y: 54, rate: rng.range(4, 9), ph: rng() * TAU });
        if ((x & 2) === 0 && Math.abs(x - CX) < 14) {
          embers.push({ x: x + 1, y: 55, rate: rng.range(3, 7), ph: rng() * TAU });
        }
      }

      // 椭圆形余晖的基准强度：在 16:9 画面里自然向四周淡入纯黑
      for (i = 0; i < glow.length; i++) {
        var gx = (i % W - CX) / 40;
        var gy = ((i / W | 0) - 42) / 30;
        var d = Math.sqrt(gx * gx + gy * gy);
        glow[i] = d < 1 ? (1 - d) * (1 - d) * 0.46 : 0;
      }

      function update(dt, t) {
        var k, s;

        // 整堆火的呼吸
        flick = 0.74
          + 0.15 * Math.sin(t * 7.3)
          + 0.07 * Math.sin(t * 13.1 + 1.3)
          + 0.04 * Math.sin(t * 23.7 + 0.4);

        // 1) 热源：木柴上方一条中间最旺的火带（连铺两行，底座更稳）
        for (x = 0; x < W; x++) {
          var lump = 0.82 + 0.18 * Math.sin(t * 7.1 + x * 0.65) * Math.sin(t * 3.3 + x * 0.31);
          var v0 = profile[x] * 255 * flick * lump;
          var iv = v0 > 255 ? 255 : v0 | 0;
          heat[SRC * W + x] = iv;
          heat[(SRC + 1) * W + x] = iv;
        }
        // 2) 往上传播：与下方三格及再下一格混合、随机冷却，越往上越收束成火舌
        for (y = SRC - 1; y >= 0; y--) {
          var lim = HALF - 0.5 + (SRC - y) * 0.16;
          var row = y * W, below = row + W;
          for (x = 1; x < W - 1; x++) {
            var j = below + x + ((rng() * 3) | 0) - 1;
            var v = (heat[j - 1] + heat[j] + heat[j + 1] + heat[j + W]) >>> 2;
            v = (v * 248 >> 8) - ((rng() * 3) | 0);
            var ex = Math.abs(x - CX) - lim;
            if (ex > 0) v = 0;
            else if (ex > -4) v = (v * (4 + ex) / 4) | 0;
            heat[row + x] = v > 0 ? v : 0;
          }
        }

        // 3) 火星：从火苗上半段飘起来，在 16:9 宽屏空间里轻轻旋舞熄灭
        sparkT -= dt;
        if (sparkT <= 0) {
          sparkT = rng.range(0.08, 0.28);
          var fast = rng() < 0.18;
          sparks.push({
            x: CX + rng.range(-12, 12), y: SRC - rng.range(12, 26),
            vx: rng.range(-5, 5), vy: -rng.range(9, 16) * (fast ? 1.8 : 1),
            life: rng.range(1.4, 2.8) * (fast ? 0.55 : 1), age: 0,
            ph: rng() * TAU
          });
        }
        for (k = sparks.length - 1; k >= 0; k--) {
          s = sparks[k];
          s.age += dt;
          s.x += (s.vx + Math.sin(t * 3.6 + s.ph) * 4.2) * dt;
          s.y += s.vy * dt;
          if (s.age >= s.life || s.y < 2 || s.x < 2 || s.x > W - 3) sparks.splice(k, 1);
        }
      }

      function draw(g, t) {
        var px = frame.px, k, s, e;

        // 余晖：抖动出来的暖色光晕，跟着火一起呼吸
        var F = 0.62 + 0.55 * flick;
        px.fill(0);
        for (i = 0; i < px.length; i++) {
          var I = glow[i] * F;
          if (I < 0.03) continue;
          var lv = I - BAYER[(i & 3) + ((i / W | 0) & 3) * 4] * 0.0065;
          if (lv > 0.2) px[i] = GLOW[2];
          else if (lv > 0.1) px[i] = GLOW[1];
          else if (lv > 0.028) px[i] = GLOW[0];
        }

        frame.over(back);

        // 火焰：只写有热量的格子
        for (i = 0; i < heat.length; i++) {
          var v = heat[i];
          if (v) px[i] = firePal[fireIndex(v)];
        }

        frame.over(front);

        // 被火光照亮的木柴上沿和石头顶
        var barkC = hex(mix('#6e4622', '#ffc773', 0.6 * flick));
        var stoneC = hex(mix('#727e8a', '#ffc773', 0.55 * flick));
        for (k = 0; k < litBark.length; k++) px[litBark[k]] = barkC;
        for (k = 0; k < litStone.length; k++) px[litStone[k]] = stoneC;

        // 木柴上烧红的炭
        for (k = 0; k < embers.length; k++) {
          e = embers[k];
          var b = 0.5 + 0.5 * Math.sin(t * e.rate + e.ph);
          px[e.y * W + e.x] = hex(mix('#520d00', '#ffe073', b * flick));
        }

        // 火星
        for (k = 0; k < sparks.length; k++) {
          s = sparks[k];
          var u = s.age / s.life;
          if (u > 0.6 && Math.sin(t * 30 + s.ph) < -0.35) continue;
          frame.set(Math.round(s.x), Math.round(s.y), SPARK[Math.min(3, u * 4 | 0)]);
        }

        frame.draw(g);
      }

      return { update: update, draw: draw };
    }
  });
})(window.Holo);
