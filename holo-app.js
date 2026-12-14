/*!
 * holo-app.js —— 播放器页面外壳（依赖 holo.js）
 * ==========================================================================
 * 全屏、工具栏、快捷键、画廊、按动画记忆视图。两种页面共用这一份代码：
 *
 *   <body data-gallery>                      根目录 index.html：画廊 + 原地播放
 *   <body data-scene="pixel-bonfire">        某个动画目录下的 index.html：直接播放
 *
 * URL 参数（可选）：?scene=pixel-bonfire&rot=90&mirror=1&flip=1&zoom=1.2
 *   rot     画面顺时针转多少度，如 90、180、270
 *   mirror  1 = 左右镜像      flip 1 = 上下翻转      zoom 放大倍数
 * ==========================================================================
 */
(function (global) {
  'use strict';

  var Holo = global.Holo;
  if (!Holo) throw new Error('请先加载 holo.js');

  var doc = document;
  var el = Holo.el;
  var M = Holo.Matrix;
  var ROOT = Holo.root;
  var REDUCED_MOTION = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ------------------------------------------------------------------ *
   * 图标
   * ------------------------------------------------------------------ */

  var ICONS = {
    grid: '<rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1"/><rect x="14" y="14" width="6.5" height="6.5" rx="1"/>',
    left: '<path d="M14.5 5.5 8 12l6.5 6.5"/>',
    right: '<path d="M9.5 5.5 16 12l-6.5 6.5"/>',
    help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.7.3-1 .8-1 1.6"/><path d="M12 16.6h.01"/>',
    rotCCW: '<path d="M4 12a8 8 0 1 0 2.3-5.6"/><path d="M4 4.5V9h4.5"/>',
    rotCW: '<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4.5V9h-4.5"/>',
    mirrorH: '<path d="M12 3.5v17" stroke-dasharray="2 3"/><path d="M9 8.5 4 12l5 3.5v-7Z" fill="currentColor" stroke="none"/><path d="M15 8.5 20 12l-5 3.5v-7Z" fill="currentColor" stroke="none"/>',
    mirrorV: '<path d="M3.5 12h17" stroke-dasharray="2 3"/><path d="M8.5 9 12 4l3.5 5h-7Z" fill="currentColor" stroke="none"/><path d="M8.5 15 12 20l3.5-5h-7Z" fill="currentColor" stroke="none"/>',
    minus: '<path d="M5.5 12h13"/>',
    plus: '<path d="M12 5.5v13M5.5 12h13"/>',
    reset: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="2.5"/>',
    pause: '<path d="M9 5.5v13M15 5.5v13"/>',
    play: '<path d="M8 5.2v13.6L19 12 8 5.2Z" fill="currentColor" stroke="none"/>',
    expand: '<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
    shrink: '<path d="M9 4v3.5A1.5 1.5 0 0 1 7.5 9H4M20 9h-3.5A1.5 1.5 0 0 1 15 7.5V4M15 20v-3.5a1.5 1.5 0 0 1 1.5-1.5H20M4 15h3.5A1.5 1.5 0 0 1 9 16.5V20"/>'
  };

  function icon(name) {
    var svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', 'holo-icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = ICONS[name];
    return svg;
  }

  /** 鼠标点击按钮时不抢焦点，这样空格键始终是“暂停”而不是再点一次按钮。 */
  function noFocus(node) {
    node.addEventListener('mousedown', function (e) { e.preventDefault(); });
    return node;
  }

  function button(o) {
    var kids = [];
    if (o.icon) kids.push(icon(o.icon));
    if (o.label) kids.push(el('span', { class: 'holo-btn-label', text: o.label }));
    var name = o.title || o.label || '';
    return noFocus(el('button', {
      class: 'holo-btn', type: 'button', title: o.title || '', 'aria-label': name, onClick: o.onClick
    }, kids));
  }

  function link(o) {
    return noFocus(el('a', { class: 'holo-btn', href: o.href, title: o.title || '' }, [
      icon(o.icon),
      el('span', { class: 'holo-btn-label', text: o.label })
    ]));
  }

  function sep() { return el('span', { class: 'holo-sep' }); }

  /* ------------------------------------------------------------------ *
   * 全屏
   * ------------------------------------------------------------------ */

  function isFullscreen() {
    return !!(doc.fullscreenElement || doc.webkitFullscreenElement);
  }

  function toggleFullscreen(onError) {
    var root = doc.documentElement;
    try {
      if (doc.fullscreenElement) { doc.exitFullscreen(); return; }
      if (doc.webkitFullscreenElement) { doc.webkitExitFullscreen(); return; }
      if (root.requestFullscreen) {
        var p = root.requestFullscreen({ navigationUI: 'hide' });
        if (p && p.catch) p.catch(function () { if (onError) onError(); });
      } else if (root.webkitRequestFullscreen) {
        root.webkitRequestFullscreen();
      } else if (onError) {
        onError();
      }
    } catch (e) {
      if (onError) onError();
    }
  }

  /* ------------------------------------------------------------------ *
   * 本地存储、URL 参数、动画清单
   * ------------------------------------------------------------------ */

  function store(key, value) {
    try {
      if (value === undefined) {
        var raw = global.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
      }
      global.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      return null;   // 隐私模式等情况下存不了，不影响使用
    }
  }

  function readParams() {
    var q = {};
    try {
      new URLSearchParams(global.location.search).forEach(function (v, k) { q[k] = v; });
    } catch (e) { /* 没有 URLSearchParams 的老浏览器就当没有参数 */ }
    return q;
  }

  function viewFromParams(p) {
    var has = ['rot', 'mirror', 'flip', 'zoom'].some(function (k) { return k in p; });
    if (!has) return null;
    var rot = parseFloat(p.rot);
    var m = isNaN(rot) ? M.ident() : M.snap(M.mul(M.rot(rot), M.ident()));
    var mirror = p.mirror === '1' || p.mirror === 'true';
    var flip = p.flip === '1' || p.flip === 'true';
    if (mirror) m = M.snap(M.mul(M.FLIP_X, m));
    if (flip) m = M.snap(M.mul(M.FLIP_Y, m));
    var zoom = parseFloat(p.zoom);
    return {
      m: m, flipH: mirror, flipV: flip,
      zoom: isNaN(zoom) ? 1 : Holo.util.clamp(zoom, 0.12, 16),
      panX: 0, panY: 0
    };
  }

  function readManifest() {
    var raw = global.HOLO_SCENES || [];
    var list = [], dirs = {};
    for (var i = 0; i < raw.length; i++) {
      var item = raw[i];
      var id = typeof item === 'string' ? item : item && item.id;
      var dir = typeof item === 'string' ? item : item && item.dir;
      if (!id || !dir) continue;
      if (list.indexOf(id) < 0) { list.push(id); dirs[id] = dir; }
    }
    return { list: list, dirOf: function (id) { return dirs[id] || null; } };
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = doc.createElement('script');
      s.src = src;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('load failed')); };
      doc.head.appendChild(s);
    });
  }

  /* ------------------------------------------------------------------ *
   * 外壳
   * ------------------------------------------------------------------ */

  function App(opts) {
    this.opts = opts || {};
    this.manifest = readManifest();
    this.sceneId = null;
    this.def = null;
    this.helpOpen = false;
    this.previews = {};
    this._loading = {};
    this._openSeq = 0;
    this._hideTimer = 0;
    this._hover = false;
    this._lock = null;
    this._points = [];
    this._pinch = 0;

    this.baseTitle = doc.title || 'Hologram Anim';
    this._build();
    if (this.opts.gallery) this.root.appendChild(this._buildGallery());
    this._buildChrome();
    this._wire();
    this._syncUI();

    var params = readParams();
    var start = this.opts.scene || params.scene;
    if (start) this.open(start, { view: viewFromParams(params) });
  }

  App.prototype._build = function () {
    this.canvas = el('canvas', { class: 'holo-canvas' });
    this.stageEl = el('div', { class: 'holo-stage' }, [this.canvas]);
    this.vp = el('div', { class: 'holo-vp' }, [this.stageEl]);
    this.root = el('div', { class: 'holo ' + (this.opts.gallery ? 'is-gallery' : 'is-play') }, [this.vp]);
    doc.body.appendChild(this.root);

    var self = this;
    this.player = Holo.createPlayer({ canvas: this.canvas });
    this.stage = Holo.createStage({
      el: this.stageEl,
      canvas: this.canvas,
      vp: this.vp,
      onChange: function () { self._viewChanged(); }
    });
  };

  App.prototype._buildChrome = function () {
    var self = this;
    var stage = this.stage;

    this.btnGallery = this.opts.gallery
      ? button({ icon: 'grid', label: '动画列表', title: '回到动画列表', onClick: function () { self._showGallery(true); } })
      : link({ icon: 'grid', label: '动画列表', href: ROOT + 'index.html' });
    this.btnPrev = button({ icon: 'left', title: '上一个动画（←）', onClick: function () { self._stepScene(-1); } });
    this.btnNext = button({ icon: 'right', title: '下一个动画（→）', onClick: function () { self._stepScene(1); } });
    this.sceneLabel = el('span', { class: 'holo-scene-label' });

    this.orientGlyph = el('i', { text: 'F' });
    this.orient = el('span', { class: 'holo-orient', 'aria-hidden': 'true' }, [this.orientGlyph]);
    this.btnRotCCW = button({ icon: 'rotCCW', label: '左转', title: '逆时针转 90°（Shift+R）', onClick: function () { stage.rotate(-90); } });
    this.btnRotCW = button({ icon: 'rotCW', label: '右转', title: '顺时针转 90°（R）', onClick: function () { stage.rotate(90); } });
    this.btnMirrorH = button({ icon: 'mirrorH', label: '左右镜像', title: '左右镜像（M）', onClick: function () { stage.mirrorH(); } });
    this.btnMirrorV = button({ icon: 'mirrorV', label: '上下翻转', title: '上下翻转（V）', onClick: function () { stage.mirrorV(); } });
    this.btnZoomOut = button({ icon: 'minus', title: '缩小（-）', onClick: function () { stage.zoomBy(1 / 1.12); } });
    this.zoomLabel = el('span', { class: 'holo-zoom', text: '100%' });
    this.btnZoomIn = button({ icon: 'plus', title: '放大（=）', onClick: function () { stage.zoomBy(1.12); } });
    this.btnReset = button({ icon: 'reset', label: '重置', title: '重置视图（0）', onClick: function () { stage.reset(); } });
    this.btnPause = button({ icon: 'pause', label: '暂停', title: '暂停（空格）', onClick: function () { self._togglePause(); } });
    this.btnFull = button({ icon: 'expand', label: '全屏', title: '全屏（F）', onClick: function () { self._toggleFullscreen(); } });
    this.btnHelp = button({ icon: 'help', title: '快捷键（?）', onClick: function () { self._toggleHelp(); } });
    this.controls = [
      this.btnRotCCW, this.btnRotCW, this.btnMirrorH, this.btnMirrorV,
      this.btnZoomOut, this.btnZoomIn, this.btnReset, this.btnPause, this.btnFull
    ];

    var bar = el('div', { class: 'holo-bar holo-pill', role: 'toolbar', 'aria-label': '画面控制' }, [
      this.orient, sep(),
      this.btnRotCCW, this.btnRotCW, sep(),
      this.btnMirrorH, this.btnMirrorV, sep(),
      this.btnZoomOut, this.zoomLabel, this.btnZoomIn, sep(),
      this.btnReset, this.btnPause, sep(),
      this.btnFull
    ]);
    var bottom = el('div', { class: 'holo-bottom' }, [bar]);
    var top = el('div', { class: 'holo-top' }, [
      el('div', { class: 'holo-pill' }, [this.btnGallery, this.btnPrev, this.btnNext, this.sceneLabel]),
      el('div', { class: 'holo-pill' }, [this.btnHelp])
    ]);
    this.notice = el('div', { class: 'holo-notice', role: 'status', hidden: '' });

    var table = el('table', { class: 'holo-help-table' });
    [
      ['F', '全屏，再按一次退出'],
      ['空格', '暂停 / 继续'],
      ['R / Shift+R', '顺时针 / 逆时针转 90°'],
      ['[ / ]', '微调角度，每次 1°'],
      ['M', '左右镜像'],
      ['V', '上下翻转'],
      ['- / =', '缩小 / 放大，也可以用滚轮'],
      ['拖动画面', '移动画面'],
      ['0', '重置视图'],
      ['← / →', '上一个 / 下一个动画'],
      ['Esc', '关闭这个面板，或退出全屏']
    ].forEach(function (row) {
      table.appendChild(el('tr', null, [el('th', { scope: 'row', text: row[0] }), el('td', { text: row[1] })]));
    });
    this.help = el('div', { class: 'holo-help', role: 'dialog', 'aria-label': '快捷键', hidden: '' }, [
      el('h2', { text: '快捷键' }), table
    ]);

    this.chrome = el('div', { class: 'holo-chrome' }, [top, bottom, this.notice, this.help]);
    this.root.appendChild(this.chrome);
  };

  App.prototype._buildGallery = function () {
    var self = this;
    var section = el('section', { class: 'holo-gallery', 'aria-label': '动画列表' });
    this.btnGalleryFull = button({
      icon: 'expand', label: '全屏', title: '全屏显示（F）',
      onClick: function () { self._toggleFullscreen(); }
    });
    section.appendChild(el('div', { class: 'holo-gallery-head' }, [
      el('div', { class: 'holo-gallery-intro' }, [
        el('h1', { text: 'Hologram Anim' }),
        el('p', { text: '为全息显示做的像素动画。黑色就是透明，画面里只留下发光的部分，所以它们可以浮在空气里。' })
      ]),
      el('div', { class: 'holo-pill' }, [this.btnGalleryFull])
    ]));

    if (!this.manifest.list.length) {
      section.appendChild(el('p', { class: 'holo-empty', text: '还没有动画。新建一个子目录，放入 scene.js 和 index.html，再把目录名写进 manifest.js 的数组，它就会出现在这里。' }));
      return section;
    }

    var list = el('ul', { class: 'holo-items' });
    this.manifest.list.forEach(function (id) {
      var dir = self.manifest.dirOf(id);
      var cv = el('canvas', { class: 'holo-item-canvas', width: 192, height: 108, 'aria-hidden': 'true' });
      var frame = el('span', { class: 'holo-item-frame' }, [cv]);
      var name = el('span', { class: 'holo-item-name' });
      var zh = el('span', { class: 'holo-item-zh' });
      var desc = el('span', { class: 'holo-item-desc' });
      var meta = el('span', { class: 'holo-item-meta' });
      var item = noFocus(el('a', {
        class: 'holo-item',
        href: ROOT + encodeURI(dir) + '/index.html'
      }, [
        frame,
        name, zh, desc, meta
      ]));
      item.addEventListener('click', function (e) {
        // 只接管普通的左键点击；新标签页打开等浏览器行为照旧
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        self.open(id);
      });
      list.appendChild(el('li', null, [item]));

      self._ensureScene(id).then(function (def) {
        name.textContent = def.name;
        zh.textContent = def.nameZh || '';
        zh.hidden = !def.nameZh;
        desc.textContent = def.description || '';
        meta.textContent = def.width + ' × ' + def.height + ' 像素，' + (def.fps || 60) + ' 帧/秒';
        item.title = '播放 ' + def.name;
        cv.width = def.width;
        cv.height = def.height;
        frame.style.paddingBottom = (def.height / def.width * 100) + '%';
        cv.classList.add(def.pixel === false ? 'is-smooth' : 'is-pixel');
        var p = Holo.createPlayer({ canvas: cv });
        p.load(id);
        self.previews[id] = p;
        if (self.root.classList.contains('is-gallery') && !REDUCED_MOTION) p.start();
      }, function (err) {
        name.textContent = id;
        zh.hidden = true;
        desc.textContent = '打不开这个动画：' + err.message + '。';
        desc.classList.add('is-error');
        cv.classList.add('is-broken');
      });
    });
    section.appendChild(list);
    return section;
  };

  /* ---------------------------- 事件 ---------------------------- */

  App.prototype._wire = function () {
    var self = this;
    var vp = this.vp;

    doc.addEventListener('keydown', function (e) { self._onKey(e); });
    doc.addEventListener('mousemove', function () { self._showChrome(); });
    doc.addEventListener('touchstart', function () { self._showChrome(); }, { passive: true });

    var relayout = function () { self.stage.apply(); self.player.render(); };
    var onFs = function () { relayout(); self._syncFullscreen(); };
    global.addEventListener('resize', relayout);
    doc.addEventListener('fullscreenchange', onFs);
    doc.addEventListener('webkitfullscreenchange', onFs);
    doc.addEventListener('visibilitychange', function () { if (!doc.hidden) self._wakeLock(); });

    this.chrome.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') self._hover = true; });
    this.chrome.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') self._hover = false; });

    // 拖动平移、双指缩放
    var dist = function (a, b) { return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)); };
    var find = function (e) {
      for (var i = 0; i < self._points.length; i++) if (self._points[i].id === e.pointerId) return self._points[i];
      return null;
    };
    vp.addEventListener('pointerdown', function (e) {
      if (!self.sceneId) return;
      if (vp.setPointerCapture) { try { vp.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ } }
      self._points.push({ id: e.pointerId, x: e.clientX, y: e.clientY });
      if (self._points.length === 2) self._pinch = dist(self._points[0], self._points[1]);
    });
    vp.addEventListener('pointermove', function (e) {
      var p = find(e);
      if (!p) return;
      if (self._points.length === 1) self.stage.panBy(e.clientX - p.x, e.clientY - p.y);
      p.x = e.clientX;
      p.y = e.clientY;
      if (self._points.length === 2) {
        var d = dist(self._points[0], self._points[1]);
        if (self._pinch) self.stage.zoomBy(d / self._pinch);
        self._pinch = d;
      }
    });
    var drop = function (e) {
      var p = find(e);
      if (p) self._points.splice(self._points.indexOf(p), 1);
      self._pinch = self._points.length === 2 ? dist(self._points[0], self._points[1]) : 0;
    };
    vp.addEventListener('pointerup', drop);
    vp.addEventListener('pointercancel', drop);

    vp.addEventListener('wheel', function (e) {
      if (!self.sceneId) return;
      e.preventDefault();
      self.stage.zoomBy(e.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });
    vp.addEventListener('dblclick', function () { self._toggleFullscreen(); });
    vp.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  };

  App.prototype._onKey = function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;   // 不抢浏览器自己的快捷键
    var k = e.key;
    if (this.root.classList.contains('is-gallery')) {
      if (k === 'f' || k === 'F') { e.preventDefault(); this._toggleFullscreen(); }
      return;
    }

    var focus = doc.activeElement;
    var onControl = focus && focus !== doc.body && this.chrome.contains(focus);
    if ((k === ' ' || k === 'Enter') && onControl) return;   // 让焦点所在的按钮自己响应

    this._showChrome();
    var st = this.stage;
    switch (k) {
      case 'f': case 'F': e.preventDefault(); this._toggleFullscreen(); break;
      case 'r': case 'R': st.rotate(e.shiftKey ? -90 : 90); break;
      case '[': st.rotate(-1); break;
      case ']': st.rotate(1); break;
      case 'm': case 'M': st.mirrorH(); break;
      case 'v': case 'V': st.mirrorV(); break;
      case '-': case '_': st.zoomBy(1 / 1.12); break;
      case '=': case '+': st.zoomBy(1.12); break;
      case '0': st.reset(); break;
      case ' ': e.preventDefault(); this._togglePause(); break;
      case 'ArrowLeft': e.preventDefault(); this._stepScene(-1); break;
      case 'ArrowRight': e.preventDefault(); this._stepScene(1); break;
      case '?': case '？': this._toggleHelp(); break;
      case 'Escape': if (this.helpOpen) this._toggleHelp(false); break;
    }
  };

  /* ---------------------------- 播放 ---------------------------- */

  App.prototype.open = function (id, opts) {
    var self = this;
    var seq = ++this._openSeq;
    return this._ensureScene(id).then(function () {
      if (seq === self._openSeq) self._mount(id, opts);
    }, function (err) {
      if (seq === self._openSeq) self._fail(id, err);
    });
  };

  App.prototype._mount = function (id, opts) {
    var def = Holo.getScene(id);
    this.sceneId = id;
    this.def = def;
    this.notice.hidden = true;
    this.player.load(id);
    this.stage.configure(def);
    this.stage.setView((opts && opts.view) || store(this._viewKey(id)) || Holo.Stage.identityView());
    this._stopPreviews();
    this.root.classList.remove('is-gallery');
    this.root.classList.add('is-play');
    this.stage.apply();
    this.player.start();
    this._syncUI();
    this._showChrome();
    this._wakeLock();
  };

  App.prototype._fail = function (id, err) {
    this.sceneId = null;
    this.def = null;
    this.player.unload();
    this.root.classList.remove('is-gallery');
    this.root.classList.add('is-play');
    this.notice.textContent = '打不开动画「' + id + '」：' + err.message + '。';
    this.notice.hidden = false;
    this.stage.apply();
    this._syncUI();
    this._showChrome();
  };

  App.prototype._ensureScene = function (id) {
    if (this._loading[id]) return this._loading[id];
    var self = this;
    function finish(def) {
      if (typeof def.preload === 'function') {
        return Promise.resolve(def.preload()).then(function () { return def; });
      }
      return Promise.resolve(def);
    }
    var existing = Holo.getScene(id);
    if (existing) {
      var p0 = finish(existing);
      this._loading[id] = p0;
      return p0;
    }
    var dir = this.manifest.dirOf(id);
    if (!dir) return Promise.reject(new Error('manifest.js 里没有登记这个目录名'));
    var rel = dir + '/scene.js';
    var p = loadScript(ROOT + encodeURI(dir) + '/scene.js').then(function () {
      var def = Holo.getScene(id);
      if (!def) throw new Error(rel + ' 加载了，但没有登记 id 为「' + id + '」的动画');
      return finish(def);
    }, function () {
      throw new Error('找不到 ' + rel);
    });
    p.catch(function () { delete self._loading[id]; });   // 失败不缓存，修好文件后可以再试
    this._loading[id] = p;
    return p;
  };

  App.prototype._stepScene = function (dir) {
    var list = this.manifest.list;
    if (list.length < 2) return;
    var i = list.indexOf(this.sceneId);
    if (i < 0) i = 0;
    this.open(list[(i + dir + list.length) % list.length]);
  };

  App.prototype._showGallery = function (show) {
    if (show && !this.opts.gallery) return;
    clearTimeout(this._hideTimer);
    this.root.classList.remove('is-idle');
    this.root.classList.toggle('is-gallery', show);
    this.root.classList.toggle('is-play', !show);
    if (show) {
      this.sceneId = null;
      this.def = null;
      this.player.unload();
      doc.title = this.baseTitle;
      if (!REDUCED_MOTION) Object.keys(this.previews).forEach(function (id) { this.previews[id].start(); }, this);
    } else {
      this._stopPreviews();
      this.stage.apply();
      this.player.start();
      this._showChrome();
    }
    this._syncUI();
  };

  App.prototype._stopPreviews = function () {
    Object.keys(this.previews).forEach(function (id) { this.previews[id].stop(); }, this);
  };

  App.prototype._togglePause = function () {
    if (!this.sceneId) return;
    this.player.playing = !this.player.playing;
    this._syncUI();
  };

  App.prototype._toggleHelp = function (force) {
    var open = force === undefined ? !this.helpOpen : !!force;
    if (open === this.helpOpen) return;
    this.helpOpen = open;
    this.help.hidden = !open;
    this.btnHelp.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      clearTimeout(this._hideTimer);
      this.root.classList.remove('is-idle');
    } else {
      this._showChrome();
    }
  };

  /* ---------------------------- 界面同步 ---------------------------- */

  App.prototype._viewKey = function (id) { return 'holo.view.' + id; };

  App.prototype._viewChanged = function () {
    if (this.sceneId) store(this._viewKey(this.sceneId), this.stage.getView());
    this._syncUI();
    this.player.render();
  };

  App.prototype._syncUI = function () {
    var def = this.def, st = this.stage;
    this.orientGlyph.style.transform = M.css(st.m);
    this.zoomLabel.textContent = st.zoomPercent() + '%';
    this.btnMirrorH.setAttribute('aria-pressed', st.flipH ? 'true' : 'false');
    this.btnMirrorV.setAttribute('aria-pressed', st.flipV ? 'true' : 'false');
    this.controls.forEach(function (b) { b.disabled = !def; });
    var many = this.manifest.list.length > 1;
    this.btnPrev.disabled = this.btnNext.disabled = !many;

    if (def) {
      this.sceneLabel.textContent = def.name + (def.nameZh ? ' ' + def.nameZh : '');
      doc.title = def.name + ' - ' + this.baseTitle;
    } else {
      this.sceneLabel.textContent = '';
    }

    var paused = def && !this.player.playing;
    var old = this.btnPause.firstChild;
    this.btnPause.replaceChild(icon(paused ? 'play' : 'pause'), old);
    this.btnPause.lastChild.textContent = paused ? '继续' : '暂停';
    this.btnPause.setAttribute('aria-label', paused ? '继续（空格）' : '暂停（空格）');
  };

  App.prototype._toggleFullscreen = function () {
    var self = this;
    toggleFullscreen(function () {
      self._flashNotice('当前浏览器限制了网页全屏，请按 F11 切换全屏。');
    });
  };

  App.prototype._flashNotice = function (text) {
    var self = this;
    clearTimeout(this._noticeTimer);
    this.notice.textContent = text;
    this.notice.hidden = false;
    this._noticeTimer = setTimeout(function () {
      if (self.sceneId) self.notice.hidden = true;
    }, 3000);
  };

  App.prototype._syncFullscreen = function () {
    var on = isFullscreen();
    [this.btnFull, this.btnGalleryFull].forEach(function (btn) {
      if (!btn) return;
      btn.replaceChild(icon(on ? 'shrink' : 'expand'), btn.firstChild);
      btn.lastChild.textContent = on ? '退出全屏' : '全屏';
      btn.setAttribute('aria-label', on ? '退出全屏（F）' : '全屏（F）');
    });
  };

  /* ---------------------------- 工具栏自动隐藏 ---------------------------- */

  App.prototype._showChrome = function () {
    var root = this.root;
    clearTimeout(this._hideTimer);
    root.classList.remove('is-idle');
    if (!root.classList.contains('is-play') || this.helpOpen) return;
    this._hideTimer = setTimeout(this._hideChrome.bind(this), 2600);
  };

  App.prototype._hideChrome = function () {
    if (this._hover || this.helpOpen) return;
    this.root.classList.add('is-idle');
  };

  /* ---------------------------- 屏幕常亮 ---------------------------- */

  /** 全息展示时屏幕不能自己熄灭；浏览器不支持时静默跳过。 */
  App.prototype._wakeLock = function () {
    var self = this;
    if (!navigator.wakeLock || this._lock || doc.hidden || !this.sceneId) return;
    navigator.wakeLock.request('screen').then(function (lock) {
      self._lock = lock;
      lock.addEventListener('release', function () { self._lock = null; });
    }).catch(function () { /* 用户关掉了这个权限，忽略 */ });
  };

  /* ------------------------------------------------------------------ *
   * 启动
   * ------------------------------------------------------------------ */

  /**
   * Holo.boot({ gallery: true })            画廊页
   * Holo.boot({ scene: 'pixel-bonfire' })   直接播放某个动画
   * 页面上有 data-gallery / data-scene 属性时会自动调用，一般不用手写。
   */
  Holo.boot = function (opts) {
    if (Holo.app) return Holo.app;
    Holo.app = new App(opts || {});
    return Holo.app;
  };
  Holo.App = App;

  function autoBoot() {
    var b = doc.body;
    if (!b || !b.getAttribute) return;
    if (b.hasAttribute('data-gallery')) Holo.boot({ gallery: true });
    else if (b.getAttribute('data-scene')) Holo.boot({ gallery: false, scene: b.getAttribute('data-scene') });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', autoBoot);
  else autoBoot();
})(window);
