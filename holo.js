/*!
 * holo.js —— 全息动画引擎（零依赖）
 * ==========================================================================
 * 场景（每个动画一个目录）只依赖这一个文件。它提供：
 *   - 动画登记       Holo.defineScene() / Holo.getScene()
 *   - 播放循环       Holo.createPlayer()：场景画在低分辨率画布上，再整数倍放大
 *   - 舞台视图       Holo.createStage()：旋转、镜像、缩放、平移
 *   - 像素工具       Holo.makeSprite() / Holo.PixelBuffer() / Holo.makeRng()
 *
 * 全息显示的铁律：黑色就是透明。所以画布永远是纯黑底 (#000)，场景里用不到的地方
 * 就留黑，不要画深灰、深蓝之类的“背景色”——它们在全息上都是一块看得见的板子。
 *
 * 兼容性：只用经典脚本和广泛支持的 API，较旧的全息一体机浏览器也能跑。
 * ==========================================================================
 */
(function (global) {
  'use strict';

  var doc = document;
  var Holo = {};
  global.Holo = Holo;
  Holo.version = '0.1.0';

  /* ------------------------------------------------------------------ *
   * holo.js 所在目录：动画脚本、画廊首页都相对它定位，从子目录打开也能用
   * ------------------------------------------------------------------ */
  var ROOT = './';
  (function () {
    var s = doc.currentScript;
    var url = (s && s.src) || doc.baseURI || location.href;
    try { ROOT = new URL('.', url).href; } catch (e) { ROOT = url.replace(/[^/]*$/, ''); }
  })();
  Holo.root = ROOT;
  /** 返回某场景目录的根 URL（无论从首页画廊、子目录页还是 tools/verify 打开都能正确定位素材）。 */
  Holo.sceneBase = function (sceneId) {
    return ROOT + encodeURI(sceneId) + '/';
  };

  /* ================================================================== *
   * 通用工具
   * ================================================================== */

  var clamp = function (v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; };
  var util = Holo.util = {
    clamp: clamp,
    lerp: function (a, b, t) { return a + (b - a) * t; },
    /** 两个 '#rrggbb' 之间按 t (0~1) 混色，返回 '#rrggbb'。 */
    mix: function (a, b, t) {
      var p = parseColor(a), q = parseColor(b);
      var r = Math.round(p[0] + (q[0] - p[0]) * t);
      var g = Math.round(p[1] + (q[1] - p[1]) * t);
      var bl = Math.round(p[2] + (q[2] - p[2]) * t);
      return '#' + (0x1000000 + (r << 16) + (g << 8) + bl).toString(16).slice(1);
    }
  };

  /** 解析 '#rgb' '#rrggbb' '#rrggbbaa'，返回 [r, g, b, a]；解析不了返回 null。 */
  function parseColor(c) {
    if (typeof c !== 'string' || c.charAt(0) !== '#') return null;
    var h = c.slice(1);
    if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
    if (h.length !== 6 && h.length !== 8) return null;
    var n = parseInt(h, 16);
    if (isNaN(n)) return null;
    if (h.length === 6) return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
    return [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  Holo.parseColor = parseColor;

  /** 极简 DOM 构造：el('button', { class: 'x', text: 'hi', onClick: fn }, [children]) */
  function el(tag, attrs, children) {
    var node = doc.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        var v = attrs[k];
        if (v == null) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k === 'html') node.innerHTML = v;
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2).toLowerCase(), v);
        else node.setAttribute(k, v);
      }
    }
    if (children) {
      for (var i = 0; i < children.length; i++) if (children[i]) node.appendChild(children[i]);
    }
    return node;
  }
  Holo.el = el;

  /** 32 位颜色（小端序下就是 canvas 像素格式 0xAABBGGRR）。 */
  function rgba(r, g, b, a) {
    return (((a == null ? 255 : a) & 255) << 24 | (b & 255) << 16 | (g & 255) << 8 | (r & 255)) >>> 0;
  }
  util.rgba = rgba;
  /** '#rrggbb' → 32 位颜色；纯黑返回 0（在精灵里就是透明）。 */
  util.hex = function (c) {
    var p = parseColor(c);
    if (!p) return 0;
    if (p[3] === 255 && p[0] + p[1] + p[2] === 0) return 0;
    return rgba(p[0], p[1], p[2], p[3]);
  };

  /* ================================================================== *
   * 可复现的随机数（mulberry32）
   * ================================================================== */

  /** 返回一个函数 rnd()，附带 rnd.range(lo, hi)、rnd.int(lo, hi)、rnd.pick(array)。 */
  function makeRng(seed) {
    var a = (seed >>> 0) || 1;
    var rnd = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    rnd.range = function (lo, hi) { return lo + (hi - lo) * rnd(); };
    rnd.int = function (lo, hi) { return Math.floor(lo + (hi - lo + 1) * rnd()); };
    rnd.pick = function (arr) { return arr[Math.floor(rnd() * arr.length)]; };
    rnd.sign = function () { return rnd() < 0.5 ? -1 : 1; };
    return rnd;
  }
  Holo.makeRng = makeRng;

  /* ================================================================== *
   * 共享的动画时钟：所有播放器挂在同一个 requestAnimationFrame 上
   * ================================================================== */

  var ticker = {
    fns: [],
    raf: 0,
    last: 0,
    add: function (fn) { this.fns.push(fn); this.wake(); },
    remove: function (fn) {
      var i = this.fns.indexOf(fn);
      if (i >= 0) this.fns.splice(i, 1);
    },
    wake: function () {
      var self = this;
      if (this.raf || !this.fns.length) return;
      this.last = performance.now();
      this.raf = requestAnimationFrame(function (now) { self.tick(now); });
    },
    tick: function (now) {
      this.raf = 0;
      var dt = clamp((now - this.last) / 1000, 0, 0.1);  // 切走标签页回来不要补一大段
      this.last = now;
      var list = this.fns.slice();
      for (var i = 0; i < list.length; i++) list[i](dt, now);
      this.wake();
    }
  };
  Holo.ticker = ticker;

  /* ================================================================== *
   * 像素精灵：用字符画定义，预渲染成一张小画布
   * ================================================================== */

  var scratch = el('canvas');
  var scratchG = scratch.getContext('2d');

  /**
   * Holo.makeSprite(rows, palette) → sprite
   *   rows     字符画数组，每个字符查 palette；不在 palette 里的字符（如 '.'）是透明
   *   palette  { 'o': '#ff7a1a', ... }；'#000000' 也按透明处理（黑色在全息上看不见）
   * sprite：{ w, h, canvas, data, draw(g, x, y, opts) }
   *   draw 的 opts：{ flipX, flipY, scaleX, scaleY }，(x, y) 始终是精灵占位的左上角，
   *   翻转和缩放都围绕精灵中心进行。
   */
  Holo.makeSprite = function (rows, palette) {
    var h = rows.length, w = 0, x, y;
    for (y = 0; y < h; y++) if (rows[y].length > w) w = rows[y].length;

    var img = scratchG.createImageData(w, h);
    var px = new Uint32Array(img.data.buffer);
    for (y = 0; y < h; y++) {
      var row = rows[y];
      for (x = 0; x < row.length; x++) {
        var def = palette[row.charAt(x)];
        if (def == null) continue;
        var c = typeof def === 'string' ? util.hex(def) : (def >>> 0);
        if (c) px[y * w + x] = c;
      }
    }

    var cv = el('canvas');
    cv.width = w;
    cv.height = h;
    cv.getContext('2d').putImageData(img, 0, 0);

    var sprite = { w: w, h: h, canvas: cv, data: px };
    sprite.draw = function (g, x, y, o) {
      o = o || {};
      var fx = o.flipX ? -1 : 1, fy = o.flipY ? -1 : 1;
      var sx = o.scaleX == null ? 1 : o.scaleX, sy = o.scaleY == null ? 1 : o.scaleY;
      if (sx <= 0 || sy <= 0) return;
      x = Math.round(x);
      y = Math.round(y);
      if (fx === 1 && fy === 1 && sx === 1 && sy === 1) {
        g.drawImage(cv, x, y);
        return;
      }
      g.save();
      g.translate(x + w / 2, y + h / 2);
      g.scale(fx * sx, fy * sy);
      g.imageSmoothingEnabled = false;
      g.drawImage(cv, -w / 2, -h / 2);
      g.restore();
    };
    return sprite;
  };

  /**
   * Holo.makeLivingSprite(rows, palette, rig) → livingSprite
   *   在保持原精灵外形与色板的前提下，逐像素驱动尾鳍摆波、背鳍/臀鳍鳍条起伏、
   *   胸鳍划水（原生外露胸鳍摆动 + 体侧叠加划水胸鳍）及自定义肢体变形。
   *   opts.straight = true 时直接绘制静态原图（供盲测标本导出，零退化）。
   */
  Holo.makeLivingSprite = function (rows, palette, rig) {
    rig = rig || {};
    var base = Holo.makeSprite(rows, palette);
    var w = base.w, h = base.h;
    var bodyPx = [], pecPx = [];
    var pecBox = rig.pectoral || null;
    var x, y, ch, col;

    for (y = 0; y < h; y++) {
      var row = rows[y];
      for (x = 0; x < row.length; x++) {
        ch = row.charAt(x);
        col = palette[ch];
        if (!col || col === '#000000' || col === '#000') continue;
        var item = { x: x, y: y, c: col };
        if (pecBox && x >= pecBox.x0 && x <= pecBox.x1 && y >= pecBox.y0 && y <= pecBox.y1) {
          pecPx.push(item);
        } else {
          bodyPx.push(item);
        }
      }
    }

    function drawList(g, list, isPec, phase, ampScale, put) {
      var tail = rig.tail;
      var dorsal = rig.dorsal;
      var anal = rig.anal;
      var xform = rig.transform;
      var i, p, dx, dy, frac, df, af, pf, pAng;

      for (i = 0; i < list.length; i++) {
        p = list[i];
        dx = 0;
        dy = 0;

        if (isPec && pecBox) {
          pf = (p.y - pecBox.y0) / Math.max(1, pecBox.y1 - pecBox.y0);
          pAng = phase * (pecBox.freq || 1.25) + (pecBox.phaseOff || 0.7);
          dx += Math.round(Math.cos(pAng) * (pecBox.dx || 1.6) * ampScale * pf);
          dy += Math.round(Math.sin(pAng) * (pecBox.dy || 1.0) * ampScale * pf);
          // 胸鳍基部与躯干无缝衔接
          if (p.y === pecBox.y0 && (dx !== 0 || dy !== 0)) {
            put(p.x, p.y, p.c);
          }
        } else {
          if (tail && p.x < tail.cols) {
            frac = (tail.cols - p.x) / tail.cols;
            var tp = phase * (tail.freq || 1) - frac * (tail.waveLen || 2.2);
            dy += Math.round(Math.sin(tp) * (tail.amp || 1.5) * ampScale * Math.pow(frac, tail.power || 1.35));
            if (tail.swayX && frac > 0.4) {
              // 尾端随摆动轻微收放（沿同一相位整体收展，避免列间裂开）
              dx += Math.round(Math.abs(Math.sin(phase * (tail.freq || 1))) * tail.swayX * ampScale * ((frac - 0.4) / 0.6));
            }
          }
          if (dorsal && p.x >= dorsal.x0 && p.x <= dorsal.x1 && p.y <= dorsal.yMax) {
            df = (dorsal.yMax - p.y) / Math.max(1, dorsal.yMax);
            var dfreq = dorsal.freq || 1.45;
            // 波沿游动反方向从头端(x1)向尾端(x0)传播，符合水流方向
            var dp = phase * dfreq - (dorsal.x1 - p.x) * (dorsal.step || 0.24);
            var ddy = Math.round(Math.sin(dp) * (dorsal.amp || 1.0) * ampScale * (0.25 + 0.75 * df));
            dy += ddy;
            if (dorsal.swayX) {
              // 软鳍条顺水流略向后飘曳（<=0），绝不逆流前倾
              dx -= Math.round((0.5 + 0.5 * Math.sin(phase * dfreq * 0.85 - 0.6)) * dorsal.swayX * ampScale * df);
            }
            if (ddy < 0) {
              put(p.x + dx, p.y + dy + 1, p.c);
            }
          }
          if (anal && p.x >= anal.x0 && p.x <= anal.x1 && p.y >= anal.yMin) {
            af = (p.y - anal.yMin) / Math.max(1, h - 1 - anal.yMin);
            var afreq = anal.freq || 1.35;
            // 臀鳍行波同样从前缘(x1)向后缘(x0)顺流传播
            var ap = phase * afreq - (anal.x1 - p.x) * (anal.step || 0.24) + 1.1;
            var ady = Math.round(Math.sin(ap) * (anal.amp || 1.0) * ampScale * (0.25 + 0.75 * af));
            dy += ady;
            if (anal.swayX) {
              dx -= Math.round((0.5 + 0.5 * Math.sin(phase * afreq * 0.85 + 0.8)) * anal.swayX * ampScale * af);
            }
            if (ady > 0) {
              put(p.x + dx, p.y + dy - 1, p.c);
            }
          }
        }

        if (xform) {
          var off = xform(p.x, p.y, phase, ampScale);
          if (off) {
            dx += off[0];
            dy += off[1];
          }
        }

        put(p.x + dx, p.y + dy, p.c);
      }
    }

    function drawPecFinOverlay(phase, ampScale, put) {
      var pf = rig.pecFin;
      if (!pf) return;
      var len = pf.len || 3;
      var ang0 = pf.baseAngle == null ? 2.55 : pf.baseAngle; // 朝左下方自然向后展开（鱼朝右）
      var sweep = pf.sweep == null ? 0.65 : pf.sweep;
      var p = phase * (pf.freq || 1.65) + (pf.phaseOff || 0.9);
      var s = Math.sin(p) * ampScale;
      var ang = ang0 + s * sweep;
      var ca = Math.cos(ang), sa = Math.sin(ang);
      // 向后划水发力阶段（d(ang)/dt > 0 即 cos(p) > 0）鳍面张开推水；向前复位阶段收拢顺流减阻
      var wide = Math.cos(p) > -0.05;
      // 鳍根用暗色自然融入鱼身，不留孤立亮斑
      put(pf.x, pf.y, pf.shade || pf.color);
      var steps = Math.max(2, len * 2);
      for (var k = 1; k <= steps; k++) {
        var r = (k / steps) * len;
        var px = Math.round(pf.x + ca * r);
        var py = Math.round(pf.y + sa * r);
        var col = (k >= steps - 1 && pf.hi) ? pf.hi : pf.color;
        put(px, py, col);
        if (wide && r >= 1.1 && r <= len) {
          put(px, py + 1, pf.shade || pf.color);
        }
      }
    }

    return {
      w: w,
      h: h,
      base: base,
      draw: function (g, x0, y0, o) {
        o = o || {};
        if (o.straight) {
          base.draw(g, x0, y0, o);
          return;
        }
        var flipX = !!o.flipX;
        var sx = o.scaleX == null ? 1 : o.scaleX;
        var sy = o.scaleY == null ? 1 : o.scaleY;
        if (sx <= 0 || sy <= 0) return;

        var phase = o.phase || 0;
        var ampScale = o.ampScale == null ? 1 : o.ampScale;
        var bx = Math.round(x0), by = Math.round(y0);
        var lastColor = null;

        function setC(c) {
          if (c !== lastColor) { g.fillStyle = c; lastColor = c; }
        }

        if (sx >= 0.999 && sy >= 0.999) {
          var putFast = flipX
            ? function (lx, ly, c) { setC(c); g.fillRect(bx + (w - 1 - lx), by + ly, 1, 1); }
            : function (lx, ly, c) { setC(c); g.fillRect(bx + lx, by + ly, 1, 1); };
          drawList(g, bodyPx, false, phase, ampScale, putFast);
          if (pecPx.length) drawList(g, pecPx, true, phase, ampScale, putFast);
          drawPecFinOverlay(phase, ampScale, putFast);
          return;
        }

        // 转身压缩阶段沿中心缩放，保持原精灵流畅翻转体验
        g.save();
        g.translate(bx + w / 2, by + h / 2);
        g.scale((flipX ? -1 : 1) * sx, sy);
        var putScaled = function (lx, ly, c) { setC(c); g.fillRect(lx - w / 2, ly - h / 2, 1, 1); };
        drawList(g, bodyPx, false, phase, ampScale, putScaled);
        if (pecPx.length) drawList(g, pecPx, true, phase, ampScale, putScaled);
        drawPecFinOverlay(phase, ampScale, putScaled);
        g.restore();
      }
    };
  };

  /* ================================================================== *
   * 独立 PNG 素材直载：支持普通精灵、逐像素切片活体精灵与五层景深背景
   * 全程仅使用 drawImage（不调用 getImageData），file:// 与 http:// 均可直跑
   * ================================================================== */

  /** 加载一张 PNG 图片，返回 Image 并附带 _promise（加载成功或失败均安全 resolve，不阻塞启动）。 */
  Holo.loadImage = function (url) {
    var img = new global.Image();
    img._ready = false;
    img._failed = false;
    img._promise = new Promise(function (resolve) {
      img.onload = function () { img._ready = true; resolve(img); };
      img.onerror = function () { img._failed = true; resolve(img); };
    });
    img.src = url;
    if (img.complete && img.naturalWidth > 0) img._ready = true;
    return img;
  };

  /** 绘制单层 192×108 景深背景 PNG（支持按景深层透明度混合，未就绪时静默跳过）。 */
  Holo.drawImageLayer = function (g, img, alpha) {
    if (!img || !img.complete || !img.naturalWidth) return;
    g.imageSmoothingEnabled = false;
    if (alpha != null && alpha < 0.999) {
      var prev = g.globalAlpha;
      g.globalAlpha = prev * alpha;
      g.drawImage(img, 0, 0);
      g.globalAlpha = prev;
    } else {
      g.drawImage(img, 0, 0);
    }
  };

  /**
   * Holo.makeImageSprite(img, w, h) → sprite
   *   与 Holo.makeSprite 接口完全兼容，但像素直接来自独立 PNG 文件。
   */
  Holo.makeImageSprite = function (img, w, h) {
    var sprite = { w: w || 0, h: h || 0, img: img };
    if (img && img._promise) {
      img._promise.then(function () {
        if (img.naturalWidth > 0) {
          sprite.w = img.naturalWidth;
          sprite.h = img.naturalHeight;
        }
      });
    }
    sprite.draw = function (g, x, y, o) {
      if (!img || !img.complete || !img.naturalWidth) return;
      var cw = sprite.w || img.naturalWidth;
      var ch = sprite.h || img.naturalHeight;
      o = o || {};
      var fx = o.flipX ? -1 : 1, fy = o.flipY ? -1 : 1;
      var sx = o.scaleX == null ? 1 : o.scaleX, sy = o.scaleY == null ? 1 : o.scaleY;
      if (sx <= 0 || sy <= 0) return;
      x = Math.round(x);
      y = Math.round(y);
      g.imageSmoothingEnabled = false;
      if (fx === 1 && fy === 1 && sx === 1 && sy === 1) {
        g.drawImage(img, x, y);
        return;
      }
      g.save();
      g.translate(x + cw / 2, y + ch / 2);
      g.scale(fx * sx, fy * sy);
      g.drawImage(img, -cw / 2, -ch / 2);
      g.restore();
    };
    return sprite;
  };

  /**
   * Holo.makeLivingImageSprite(img, w, h, rig) → livingSprite
   *   从独立 PNG 精灵图直接驱动尾鳍摆波、背/臀鳍行波、胸鳍划水及自定义肢体变形。
   *   通过列向行程合并（vertical run-length）+ drawImage 切片绘制，
   *   像素结果与 Holo.makeLivingSprite 完全一致且 100% 兼容 file:// 协议。
   */
  Holo.makeLivingImageSprite = function (img, w, h, rig) {
    rig = rig || {};
    var base = Holo.makeImageSprite(img, w, h);
    var pecBox = rig.pectoral || null;

    var sprite = {
      w: w || 0,
      h: h || 0,
      img: img,
      base: base
    };
    if (img && img._promise) {
      img._promise.then(function () {
        if (img.naturalWidth > 0) {
          sprite.w = img.naturalWidth;
          sprite.h = img.naturalHeight;
        }
      });
    }

    function drawPecFinOverlay(phase, ampScale, put) {
      var pf = rig.pecFin;
      if (!pf) return;
      var len = pf.len || 3;
      var ang0 = pf.baseAngle == null ? 2.55 : pf.baseAngle;
      var sweep = pf.sweep == null ? 0.65 : pf.sweep;
      var p = phase * (pf.freq || 1.65) + (pf.phaseOff || 0.9);
      var s = Math.sin(p) * ampScale;
      var ang = ang0 + s * sweep;
      var ca = Math.cos(ang), sa = Math.sin(ang);
      var wide = Math.cos(p) > -0.05;
      put(pf.x, pf.y, pf.shade || pf.color);
      var steps = Math.max(2, len * 2);
      for (var k = 1; k <= steps; k++) {
        var r = (k / steps) * len;
        var px = Math.round(pf.x + ca * r);
        var py = Math.round(pf.y + sa * r);
        var col = (k >= steps - 1 && pf.hi) ? pf.hi : pf.color;
        put(px, py, col);
        if (wide && r >= 1.1 && r <= len) {
          put(px, py + 1, pf.shade || pf.color);
        }
      }
    }

    function drawBodyAndPec(cw, ch, phase, ampScale, blit) {
      var tail = rig.tail;
      var dorsal = rig.dorsal;
      var anal = rig.anal;
      var xform = rig.transform;
      var x, y, dx, dy, gapDy, frac, df, af, pf, pAng;

      // 1. 躯干 + 尾鳍 + 背/臀鳍（每列自动合并相同偏移的连续行，极少 drawImage 调用）
      for (x = 0; x < cw; x++) {
        var tailDx = 0, tailDy = 0;
        if (tail && x < tail.cols) {
          frac = (tail.cols - x) / tail.cols;
          var tp = phase * (tail.freq || 1) - frac * (tail.waveLen || 2.2);
          tailDy = Math.round(Math.sin(tp) * (tail.amp || 1.5) * ampScale * Math.pow(frac, tail.power || 1.35));
          if (tail.swayX && frac > 0.4) {
            tailDx = Math.round(Math.abs(Math.sin(phase * (tail.freq || 1))) * tail.swayX * ampScale * ((frac - 0.4) / 0.6));
          }
        }
        var inDorsalX = !!(dorsal && x >= dorsal.x0 && x <= dorsal.x1);
        var inAnalX = !!(anal && x >= anal.x0 && x <= anal.x1);
        var inPecX = !!(pecBox && x >= pecBox.x0 && x <= pecBox.x1);

        var runY = -1, runH = 0, runDx = 0, runDy = 0;
        for (y = 0; y < ch; y++) {
          if (inPecX && y >= pecBox.y0 && y <= pecBox.y1) {
            if (runH > 0) { blit(x, runY, runH, x + runDx, runY + runDy); runH = 0; }
            continue;
          }
          dx = tailDx;
          dy = tailDy;
          gapDy = 0;

          if (inDorsalX && y <= dorsal.yMax) {
            df = (dorsal.yMax - y) / Math.max(1, dorsal.yMax);
            var dfreq = dorsal.freq || 1.45;
            var dp = phase * dfreq - (dorsal.x1 - x) * (dorsal.step || 0.24);
            var ddy = Math.round(Math.sin(dp) * (dorsal.amp || 1.0) * ampScale * (0.25 + 0.75 * df));
            dy += ddy;
            if (dorsal.swayX) {
              dx -= Math.round((0.5 + 0.5 * Math.sin(phase * dfreq * 0.85 - 0.6)) * dorsal.swayX * ampScale * df);
            }
            if (ddy < 0) gapDy = 1;
          }
          if (inAnalX && y >= anal.yMin) {
            af = (y - anal.yMin) / Math.max(1, ch - 1 - anal.yMin);
            var afreq = anal.freq || 1.35;
            var ap = phase * afreq - (anal.x1 - x) * (anal.step || 0.24) + 1.1;
            var ady = Math.round(Math.sin(ap) * (anal.amp || 1.0) * ampScale * (0.25 + 0.75 * af));
            dy += ady;
            if (anal.swayX) {
              dx -= Math.round((0.5 + 0.5 * Math.sin(phase * afreq * 0.85 + 0.8)) * anal.swayX * ampScale * af);
            }
            if (ady > 0) gapDy = -1;
          }
          if (xform) {
            var off = xform(x, y, phase, ampScale);
            if (off) { dx += off[0]; dy += off[1]; }
          }

          if (gapDy !== 0) {
            if (runH > 0) { blit(x, runY, runH, x + runDx, runY + runDy); runH = 0; }
            blit(x, y, 1, x + dx, y + dy + gapDy);
            blit(x, y, 1, x + dx, y + dy);
          } else if (runH > 0 && dx === runDx && dy === runDy) {
            runH++;
          } else {
            if (runH > 0) blit(x, runY, runH, x + runDx, runY + runDy);
            runY = y; runH = 1; runDx = dx; runDy = dy;
          }
        }
        if (runH > 0) blit(x, runY, runH, x + runDx, runY + runDy);
      }

      // 2. 原生外露胸鳍区域后绘，自然压在躯干侧前方
      if (pecBox) {
        var px0 = Math.max(0, pecBox.x0), px1 = Math.min(cw - 1, pecBox.x1);
        var py0 = Math.max(0, pecBox.y0), py1 = Math.min(ch - 1, pecBox.y1);
        pAng = phase * (pecBox.freq || 1.25) + (pecBox.phaseOff || 0.7);
        var cosP = Math.cos(pAng) * (pecBox.dx || 1.6) * ampScale;
        var sinP = Math.sin(pAng) * (pecBox.dy || 1.0) * ampScale;
        var spanY = Math.max(1, pecBox.y1 - pecBox.y0);
        for (x = px0; x <= px1; x++) {
          for (y = py0; y <= py1; y++) {
            pf = (y - pecBox.y0) / spanY;
            dx = Math.round(cosP * pf);
            dy = Math.round(sinP * pf);
            if (y === pecBox.y0 && (dx !== 0 || dy !== 0)) {
              blit(x, y, 1, x, y);
            }
            if (xform) {
              var poff = xform(x, y, phase, ampScale);
              if (poff) { dx += poff[0]; dy += poff[1]; }
            }
            blit(x, y, 1, x + dx, y + dy);
          }
        }
      }
    }

    sprite.draw = function (g, x0, y0, o) {
      if (!img || !img.complete || !img.naturalWidth) return;
      o = o || {};
      if (o.straight) {
        base.draw(g, x0, y0, o);
        return;
      }
      var cw = sprite.w || img.naturalWidth;
      var ch = sprite.h || img.naturalHeight;
      var flipX = !!o.flipX;
      var sx = o.scaleX == null ? 1 : o.scaleX;
      var sy = o.scaleY == null ? 1 : o.scaleY;
      if (sx <= 0 || sy <= 0) return;

      var phase = o.phase || 0;
      var ampScale = o.ampScale == null ? 1 : o.ampScale;
      var bx = Math.round(x0), by = Math.round(y0);
      var lastColor = null;
      function setC(c) {
        if (c !== lastColor) { g.fillStyle = c; lastColor = c; }
      }
      g.imageSmoothingEnabled = false;

      if (sx >= 0.999 && sy >= 0.999) {
        var blitFast = flipX
          ? function (srcX, srcY, runH, dstX, dstY) {
              g.drawImage(img, srcX, srcY, 1, runH, bx + (cw - 1 - dstX), by + dstY, 1, runH);
            }
          : function (srcX, srcY, runH, dstX, dstY) {
              g.drawImage(img, srcX, srcY, 1, runH, bx + dstX, by + dstY, 1, runH);
            };
        var putFast = flipX
          ? function (lx, ly, c) { setC(c); g.fillRect(bx + (cw - 1 - lx), by + ly, 1, 1); }
          : function (lx, ly, c) { setC(c); g.fillRect(bx + lx, by + ly, 1, 1); };
        drawBodyAndPec(cw, ch, phase, ampScale, blitFast);
        drawPecFinOverlay(phase, ampScale, putFast);
        return;
      }

      g.save();
      g.translate(bx + cw / 2, by + ch / 2);
      g.scale((flipX ? -1 : 1) * sx, sy);
      g.imageSmoothingEnabled = false;
      var blitScaled = function (srcX, srcY, runH, dstX, dstY) {
        g.drawImage(img, srcX, srcY, 1, runH, dstX - cw / 2, dstY - ch / 2, 1, runH);
      };
      var putScaled = function (lx, ly, c) {
        setC(c);
        g.fillRect(lx - cw / 2, ly - ch / 2, 1, 1);
      };
      drawBodyAndPec(cw, ch, phase, ampScale, blitScaled);
      drawPecFinOverlay(phase, ampScale, putScaled);
      g.restore();
    };
    return sprite;
  };

  /**
   * Holo.createAssetLoader(sceneId) → loader
   *   统一管理一个场景下所有独立 PNG 精灵与五层景深背景的相对路径加载与预加载等待。
   */
  Holo.createAssetLoader = function (sceneId) {
    var base = Holo.sceneBase(sceneId);
    var imgs = [];
    function image(relPath) {
      var im = Holo.loadImage(base + relPath);
      imgs.push(im);
      return im;
    }
    return {
      base: base,
      images: imgs,
      image: image,
      sprite: function (relPath, w, h) {
        return Holo.makeImageSprite(image(relPath), w, h);
      },
      livingSprite: function (relPath, w, h, rig) {
        return Holo.makeLivingImageSprite(image(relPath), w, h, rig);
      },
      layers: function (relPaths) {
        return relPaths.map(image);
      },
      ready: function () {
        return Promise.all(imgs.map(function (im) { return im._promise; }));
      }
    };
  };

  /* ================================================================== *
   * 固定景深层 + 边界渐隐 + 无锯齿最近邻缩放绘制（供各鱼缸共用）
   * ================================================================== */

  /**
   * 5 个固定距离景深层：距离 125m / 64m / 27m / 8m / 1m（立方根等距 5..1）。
   * 越远尺寸越小、游速越慢、亮度越低；每层均有独立景物与生物交错遮挡。
   * 生物在单次出场中严格锁定在同一图层（不在层间穿梭），
   * 只有游出画幅边界渐隐消失后，下一次入场时才重新随机抽取图层。
   */
  Holo.DEPTH_LAYERS = [
    { id: 0, name: '125m', dist: 125, scale: 0.42, speed: 0.34, alpha: 0.34, z: 0 },
    { id: 1, name: '64m',  dist: 64,  scale: 0.54, speed: 0.46, alpha: 0.50, z: 1 },
    { id: 2, name: '27m',  dist: 27,  scale: 0.68, speed: 0.62, alpha: 0.68, z: 2 },
    { id: 3, name: '8m',   dist: 8,   scale: 0.84, speed: 0.80, alpha: 0.86, z: 3 },
    { id: 4, name: '1m',   dist: 1,   scale: 1.00, speed: 1.00, alpha: 1.00, z: 4 }
  ];

  /** 按均衡权重随机抽取一个固定景深层（每种鱼/鱼群都有几率在 1m~125m 任意图层经过）。 */
  Holo.pickDepth = function (rng, weights) {
    var layers = Holo.DEPTH_LAYERS;
    var w = weights || [0.16, 0.20, 0.22, 0.22, 0.20];
    var total = 0, i;
    for (i = 0; i < layers.length; i++) total += w[i];
    var r = rng() * total;
    for (i = 0; i < layers.length; i++) {
      r -= w[i];
      if (r <= 0) return layers[i];
    }
    return layers[layers.length - 1];
  };

  /**
   * 边界渐隐系数（0..1）：生物游向左右边界时平滑淡出到纯黑，入场时平滑显现，
   * 避免在全息黑底边缘生硬截断。
   */
  Holo.edgeFade = function (x, scaledW, canvasW, margin) {
    var m = Math.max(margin == null ? 24 : margin, scaledW * 0.56);
    var cx = x + scaledW * 0.5;
    var dist = Math.min(cx, canvasW - cx);
    var u = Holo.util.clamp((dist - 4) / Math.max(1, m - 4), 0, 1);
    return u * u * (3 - 2 * u);
  };

  // 共享离屏草稿画布：让景深缩小的动态生物始终保持锐利像素风（零模糊、零裂纹）
  var _depthCv = null, _depthCtx = null;

  /**
   * Holo.drawScaledLayer(g, x, y, w, h, pad, depthScale, alpha, drawFn)
   *   - depthScale >= 0.999：直接按 alpha 绘制到 g（近景零额外拷贝）
   *   - depthScale < 0.999：先按 1:1 像素画到离屏草稿画布，再关抗锯齿整数缩放贴回，
   *     同时兼容动态鱼鳍、胡须、电鳗/皇带鱼/乌贼/水母等所有程序化生物。
   */
  Holo.drawScaledLayer = function (g, x, y, w, h, pad, depthScale, alpha, drawFn) {
    if (alpha <= 0.015) return;
    var prevAlpha = g.globalAlpha;
    if (depthScale >= 0.999) {
      g.globalAlpha = prevAlpha * alpha;
      drawFn(g, x, y);
      g.globalAlpha = prevAlpha;
      return;
    }
    var sw = Math.ceil(w + pad * 2);
    var sh = Math.ceil(h + pad * 2);
    if (!_depthCv) {
      _depthCv = Holo.el('canvas');
      _depthCv.width = Math.max(128, sw);
      _depthCv.height = Math.max(64, sh);
      _depthCtx = _depthCv.getContext('2d');
    } else if (_depthCv.width < sw || _depthCv.height < sh) {
      _depthCv.width = Math.max(_depthCv.width, sw);
      _depthCv.height = Math.max(_depthCv.height, sh);
    }
    _depthCtx.clearRect(0, 0, sw, sh);
    _depthCtx.globalAlpha = 1;
    drawFn(_depthCtx, pad, pad);

    var dw = Math.max(2, Math.round(sw * depthScale));
    var dh = Math.max(2, Math.round(sh * depthScale));
    var prevSmooth = g.imageSmoothingEnabled;
    g.imageSmoothingEnabled = false;
    g.globalAlpha = prevAlpha * alpha;
    g.drawImage(
      _depthCv, 0, 0, sw, sh,
      Math.round(x - pad * depthScale),
      Math.round(y - pad * depthScale),
      dw, dh
    );
    g.imageSmoothingEnabled = prevSmooth;
    g.globalAlpha = prevAlpha;
  };

  /* ================================================================== *
   * PixelBuffer：纯软件的 32 位像素层，适合逐像素效果（火焰、雨雪等）
   * ================================================================== */

  /**
   * var buf = new Holo.PixelBuffer(64, 64);
   * buf.set(x, y, color32) / buf.fill(x, y, w, h, c) / buf.blit(sprite, x, y, { flipX })
   * buf.copyFrom(other)   整层覆盖
   * buf.over(other)       只把 other 的非零像素盖上来
   * buf.draw(g)           putImageData 到画布
   */
  function PixelBuffer(w, h) {
    this.w = w;
    this.h = h;
    this.img = scratchG.createImageData(w, h);
    this.px = new Uint32Array(this.img.data.buffer);
  }
  PixelBuffer.prototype.clear = function () { this.px.fill(0); return this; };
  PixelBuffer.prototype.set = function (x, y, c) {
    x |= 0;
    y |= 0;
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
  };
  PixelBuffer.prototype.get = function (x, y) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.px[y * this.w + x];
  };
  PixelBuffer.prototype.fill = function (x, y, w, h, c) {
    for (var j = Math.max(0, y); j < Math.min(this.h, y + h); j++) {
      for (var i = Math.max(0, x); i < Math.min(this.w, x + w); i++) this.px[j * this.w + i] = c;
    }
    return this;
  };
  PixelBuffer.prototype.blit = function (sprite, x, y, o) {
    o = o || {};
    var fx = o.flipX ? -1 : 1, fy = o.flipY ? -1 : 1;
    for (var j = 0; j < sprite.h; j++) {
      var ty = y + (fy < 0 ? sprite.h - 1 - j : j);
      if (ty < 0 || ty >= this.h) continue;
      for (var i = 0; i < sprite.w; i++) {
        var c = sprite.data[j * sprite.w + i];
        if (!c) continue;
        this.set(x + (fx < 0 ? sprite.w - 1 - i : i), ty, c);
      }
    }
    return this;
  };
  PixelBuffer.prototype.copyFrom = function (other) { this.px.set(other.px); return this; };
  PixelBuffer.prototype.over = function (other) {
    var dst = this.px, src = other.px;
    for (var i = 0; i < dst.length; i++) if (src[i]) dst[i] = src[i];
    return this;
  };
  PixelBuffer.prototype.draw = function (g) { g.putImageData(this.img, 0, 0); return this; };
  Holo.PixelBuffer = PixelBuffer;

  /* ================================================================== *
   * 2×2 视图矩阵（[a, b, c, d] 对应 CSS 的 matrix(a, b, c, d, 0, 0)）
   * ================================================================== */

  var M = Holo.Matrix = {
    ident: function () { return [1, 0, 0, 1]; },
    mul: function (p, q) {
      return [
        p[0] * q[0] + p[2] * q[1], p[1] * q[0] + p[3] * q[1],
        p[0] * q[2] + p[2] * q[3], p[1] * q[2] + p[3] * q[3]
      ];
    },
    /** 画面顺时针转 deg 度（屏幕坐标 y 向下）。 */
    rot: function (deg) {
      var r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
      return [c, s, -s, c];
    },
    FLIP_X: [-1, 0, 0, 1],
    FLIP_Y: [1, 0, 0, -1],
    snap: function (m) {
      for (var i = 0; i < 4; i++) {
        var r = Math.round(m[i]);
        if (Math.abs(m[i] - r) < 1e-9) m[i] = r;
      }
      return m;
    },
    css: function (m) { return 'matrix(' + m.join(',') + ',0,0)'; }
  };

  /* ================================================================== *
   * Player：把场景画进低分辨率画布，再整数倍放大到目标画布
   * ================================================================== */

  /**
   * new Holo.createPlayer({ canvas, onFrame })
   *   canvas   要显示到的画布；省略则自动创建一个
   *   onFrame  每帧画完后回调 onFrame(player)
   * 方法：load(id) / start() / stop() / render()
   */
  function Player(opts) {
    opts = opts || {};
    this.canvas = opts.canvas || el('canvas');
    this.buffer = el('canvas');
    this.bg = this.buffer.getContext('2d', { alpha: false });
    this.g = this.canvas.getContext('2d', { alpha: false });
    this.onFrame = opts.onFrame || null;
    this.def = null;
    this.scene = null;
    this.t = 0;          // 已播放的秒数（暂停时不走）
    this.playing = true;
    this.active = false;
    this._acc = 0;
    this._tick = this._tick.bind(this);
  }

  Player.prototype.load = function (id) {
    var def = Holo.getScene(id);
    if (!def) throw new Error('动画 «' + id + '» 还没有登记');
    this.buffer.width = def.width;
    this.buffer.height = def.height;
    this.bg.imageSmoothingEnabled = false;
    this.def = def;
    this.t = 0;
    this._acc = 0;
    this.playing = true;
    this.scene = def.create({
      width: def.width,
      height: def.height,
      g: this.bg,
      rng: makeRng(def.seed || 1),
      Holo: Holo
    }) || {};
    this.render();
  };

  Player.prototype.start = function () {
    if (this.active || !this.def) return;
    this.active = true;
    ticker.add(this._tick);
  };

  Player.prototype.stop = function () {
    if (!this.active) return;
    this.active = false;
    ticker.remove(this._tick);
  };

  /** 卸载当前场景并把目标画布清成纯黑。 */
  Player.prototype.unload = function () {
    this.stop();
    this.def = null;
    this.scene = null;
    this.g.fillStyle = '#000';
    this.g.fillRect(0, 0, this.canvas.width, this.canvas.height);
  };

  Player.prototype._tick = function (dt) {
    var def = this.def;
    if (!def || !this.playing) return;
    var step = def.fps ? 1 / def.fps : 0;
    this._acc += dt;
    if (step && this._acc < step - 1e-4) return;
    var used = this._acc;
    this._acc = step ? this._acc % step : 0;
    this.t += used;
    if (this.scene.update) this.scene.update(used, this.t);
    this.render();
  };

  /** 立刻重画一帧（不推进时间）。舞台尺寸变化后也会自动需要它。 */
  Player.prototype.render = function () {
    var def = this.def, bg = this.bg, cv = this.canvas;
    if (!def || !cv.width || !cv.height) return;
    if (def.clear !== false) {
      bg.fillStyle = '#000';
      bg.fillRect(0, 0, def.width, def.height);
    }
    if (this.scene.draw) this.scene.draw(bg, this.t);
    if (cv.width === def.width && cv.height === def.height) {
      this.g.drawImage(this.buffer, 0, 0);
    } else {
      this.g.imageSmoothingEnabled = def.pixel === false;
      this.g.imageSmoothingQuality = 'high';
      this.g.drawImage(this.buffer, 0, 0, cv.width, cv.height);
    }
    if (this.onFrame) this.onFrame(this);
  };

  Holo.createPlayer = function (opts) { return new Player(opts || {}); };
  Holo.Player = Player;

  /* ================================================================== *
   * Stage：舞台视图。所有操作都作用在“你现在看到的画面”上
   * ================================================================== */

  /**
   * new Holo.createStage({ el, canvas, vp, onChange })
   *   el       舞台元素（被旋转/镜像的那个盒子），里面放 canvas
   *   vp       视口元素（决定可用空间）
   *   onChange 视图变化并重新排版后回调
   *
   * 语义：按“左右镜像”就是把屏幕上的画面左右翻一下，再按“旋转”就把翻过的画面
   * 转一下。所以 90° 步进加两个翻转，正好覆盖正方形的全部 8 种朝向。
   */
  function Stage(opts) {
    this.el = opts.el;
    this.canvas = opts.canvas;
    this.vp = opts.vp;
    this.onChange = opts.onChange || null;
    this.base = { w: 1, h: 1 };
    this.pixel = true;
    this.scale = 1;       // 每个场景像素占多少设备像素
    this.fitScale = 1;    // zoom = 1 时的 scale
    this.setView(Stage.identityView());
  }

  Stage.identityView = function () {
    return { m: M.ident(), flipH: false, flipV: false, zoom: 1, panX: 0, panY: 0 };
  };

  Stage.prototype.setView = function (v) {
    var bad = !v || !v.m || v.m.length !== 4;
    var m = bad ? M.ident() : v.m.map(Number);
    for (var i = 0; i < 4; i++) if (!isFinite(m[i])) m = M.ident();
    this.m = m;
    this.flipH = !!(v && v.flipH);
    this.flipV = !!(v && v.flipV);
    this.zoom = clamp(Number(v && v.zoom) || 1, 0.12, 16);
    this.panX = Number(v && v.panX) || 0;
    this.panY = Number(v && v.panY) || 0;
  };

  Stage.prototype.getView = function () {
    return { m: this.m.slice(), flipH: this.flipH, flipV: this.flipV, zoom: this.zoom, panX: this.panX, panY: this.panY };
  };

  /** 换场景时调用：告诉舞台画布的尺寸和是否像素画。 */
  Stage.prototype.configure = function (def) {
    this.base = { w: def.width, h: def.height };
    this.pixel = def.pixel !== false;
  };

  Stage.prototype.changed = function () {
    this.apply();
    if (this.onChange) this.onChange();
  };

  /** 把当前视图排版到视口里。像素画会取整数倍放大，保证每个像素一样大。 */
  Stage.prototype.apply = function () {
    var dpr = global.devicePixelRatio || 1;
    var vw = this.vp.clientWidth, vh = this.vp.clientHeight;
    if (!vw || !vh) return;
    var w = this.base.w, h = this.base.h, m = this.m;
    var x1 = m[0] * w, y1 = m[1] * w, x2 = m[2] * h, y2 = m[3] * h;
    var minX = Math.min(0, x1, x2, x1 + x2), maxX = Math.max(0, x1, x2, x1 + x2);
    var minY = Math.min(0, y1, y2, y1 + y2), maxY = Math.max(0, y1, y2, y1 + y2);
    var bw = Math.max(maxX - minX, 1e-3), bh = Math.max(maxY - minY, 1e-3);

    var fit = Math.min(vw * dpr / bw, vh * dpr / bh);
    this.fitScale = this.pixel ? Math.max(1, Math.floor(fit + 1e-3)) : fit;
    var s = this.pixel ? Math.max(1, Math.floor(fit * this.zoom + 1e-3)) : fit * this.zoom;
    this.scale = s;

    var bwPx = Math.max(1, Math.round(w * s)), bhPx = Math.max(1, Math.round(h * s));
    if (this.canvas.width !== bwPx) this.canvas.width = bwPx;
    if (this.canvas.height !== bhPx) this.canvas.height = bhPx;
    this.el.style.width = (bwPx / dpr) + 'px';
    this.el.style.height = (bhPx / dpr) + 'px';

    // 先在设备像素里算位置再取整，避免半像素对齐把像素画面糊掉
    var tx = Math.round((vw * dpr - bw * s) / 2 - minX * s + this.panX * dpr) / dpr;
    var ty = Math.round((vh * dpr - bh * s) / 2 - minY * s + this.panY * dpr) / dpr;
    this.el.style.transform = 'translate(' + tx + 'px,' + ty + 'px) ' + M.css(m);
  };

  /** 缩放百分比：100% 表示刚好放进视口。 */
  Stage.prototype.zoomPercent = function () {
    return Math.round(this.scale / this.fitScale * 100);
  };

  /** 画面顺时针转 deg 度（负数即逆时针）。 */
  Stage.prototype.rotate = function (deg) {
    var m = M.mul(M.rot(deg), this.m);
    this.m = (deg % 90 === 0) ? M.snap(m) : m;
    // 转过奇数个 90° 后，“左右翻”和“上下翻”互换；1° 微调不互换
    if (Math.abs(deg) % 180 === 90) {
      var f = this.flipH;
      this.flipH = this.flipV;
      this.flipV = f;
    }
    this.changed();
  };
  Stage.prototype.mirrorH = function () {
    this.m = M.snap(M.mul(M.FLIP_X, this.m));
    this.flipH = !this.flipH;
    this.changed();
  };
  Stage.prototype.mirrorV = function () {
    this.m = M.snap(M.mul(M.FLIP_Y, this.m));
    this.flipV = !this.flipV;
    this.changed();
  };
  Stage.prototype.zoomBy = function (f) {
    this.zoom = clamp(this.zoom * f, 0.12, 16);
    this.changed();
  };
  Stage.prototype.panBy = function (dx, dy) {
    this.panX += dx;
    this.panY += dy;
    this.changed();
  };
  Stage.prototype.reset = function () {
    this.setView(Stage.identityView());
    this.changed();
  };

  Holo.createStage = function (opts) { return new Stage(opts); };
  Holo.Stage = Stage;

  /* ================================================================== *
   * 场景登记
   * ================================================================== */

  var scenes = {};

  /**
   * 登记一个动画，在动画目录的 scene.js 里调用一次。
   *
   * Holo.defineScene({
   *   id: 'my-scene',            必须和目录名一致
   *   name: 'My Scene',          英文名
   *   nameZh: '我的动画',         中文名（可选）
   *   description: '一句话介绍',   画廊里显示
   *   width: 96, height: 96,     虚拟画布的像素尺寸
   *   fps: 30,                   目标帧率，省略则跟随屏幕刷新
   *   pixel: true,               true（默认）= 最近邻放大；false = 平滑放大
   *   clear: true,               每帧前是否先用纯黑清屏（默认是）
   *   seed: 7,                   传给 create() 的随机数种子（可选）
   *   create(env) { ... }        env = { width, height, g, rng, Holo }
   * });
   *
   * create() 返回 { update(dt, t), draw(g) }：
   *   update(dt, t)  推进 dt 秒，t 是累计播放时间
   *   draw(g)        往虚拟画布上画这一帧（g 是 2D 上下文，原点左上，单位是像素）
   */
  Holo.defineScene = function (def) {
    if (!def || !def.id) throw new Error('Holo.defineScene：缺少 id');
    if (typeof def.create !== 'function') throw new Error('Holo.defineScene(' + def.id + ')：缺少 create()');
    scenes[def.id] = def;
    return def;
  };
  Holo.getScene = function (id) { return scenes[id] || null; };
  Holo.listScenes = function () {
    return Object.keys(scenes).map(function (k) { return scenes[k]; });
  };
})(window);
