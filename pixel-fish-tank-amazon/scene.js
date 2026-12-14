/*!
 * pixel-fish-tank-amazon/scene.js —— 像素鱼缸 · 亚马逊（192 × 108，30 帧/秒）
 * ==========================================================================
 * 画幅 16:9，在 1920 × 1080 的屏上正好整数放大 10 倍，逐像素对齐。
 *
 * 全息约束：黑色即透明，不画茶色黑水背景与玻璃缸壁，只画亚马逊洪泛林（Igapó /
 * Várzea）真实河床地貌与原生生物：断裂的浸水枯木与板根、厚实落叶层、皇冠草、
 * 顶部缓慢漂移的浮萍水葫芦与垂落根须、巨骨舌鱼、红腹食人鱼群、红尾猫鱼、
 * 淡水珍珠魟、孔雀鲈、巨脂鲤、宝莲灯鱼群，以及偶有造访的稀客（粉红河豚、电鳗）。
 *
 * 体型按真实成体长度拉开差距（画面内像素长度）：
 *   巨骨舌鱼 2~3 m → 60 px；粉红河豚 2.3 m → 36 px；电鳗 2 m → 40 px
 *   > 红尾猫鱼 1.2 m → 34 px > 巨脂鲤 60~90 cm → 30 px > 孔雀鲈 50 cm → 28 px
 *   > 淡水珍珠魟 50 cm 盘径 → 22 px > 红腹食人鱼 25~30 cm → 12 px > 宝莲灯鱼 5 cm → 7 px
 *
 * 游速与生态习性（大而沉者慢，捕食者与群游小鱼更敏捷）：
 *   巨骨舌鱼 4.2 px/s（定时浮头换气）< 淡水珍珠魟 4.6（贴底起落、间歇伏底）
 *   < 红尾猫鱼 5.0（贴底慢巡）< 巨脂鲤 5.2（厚重缓游）< 电鳗稀客 5.8
 *   < 孔雀鲈 8.2（偶发短促冲刺）< 粉红河豚稀客 7.6（灵活绕木）< 红腹食人鱼群 10~19
 *   < 宝莲灯鱼群 8~20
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
    y: '#ffd55e',   // 金黄眼环
    // 巨骨舌鱼：深青灰装甲鳞 + 后半身鲜红鳞缘
    a: '#24362d',   // 深暗青绿
    g: '#436954',   // 橄榄青鳞
    G: '#72a384',   // 亮青绿鳞光
    r: '#c9242b',   // 暗猩红
    R: '#ff3b38',   // 亮红尾鳞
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
    // 孔雀鲈（Tucunaré）：金黄底 + 深色竖带 + 尾柄黑缘金眼斑
    j: '#c9962e',   // 金黄底
    J: '#f0cf66',   // 亮金高光
    K: '#241a10',   // 深色竖带 / 黑鳍 / 巨脂鲤黑鳍
    y2: '#ffd55e',
    // 巨脂鲤（Tambaqui）：暗橄榄圆身
    M: '#405844',   // 橄榄深
    m: '#5e7a5e',   // 橄榄中
    // 宝莲灯鱼：青蓝背线 + 通体鲜红
    C: '#5ce6ff',   // 宝莲灯蓝线
    Q: '#ff2136',   // 宝莲灯鲜红
    // 气泡
    B: '#c8f5ff'
  };

  function sp(rows) { return Holo.makeSprite(rows, P); }

  /* ---------------------- 行拼装工具（保证每行等宽、头尾对齐） ---------------------- */

  function rep(n, s) {
    s = s || ' ';
    var out = '';
    for (var i = 0; i < n; i++) out += s;
    return out;
  }

  /** left + 填充到 w - right.length + right，宽度恒为 w。 */
  function rowOf(w, left, fill, right) {
    var n = w - left.length - right.length;
    if (n < 0) n = 0;
    var mid = '';
    while (mid.length < n) mid += fill;
    mid = mid.slice(0, n);
    return left + mid + right;
  }

  /* ---------------- 尾部微摆帧生成（保持主体轮廓与真实比例不变） ---------------- */

  function wagTail(rows, tailCols, dy) {
    var h = rows.length, w = rows[0].length, grid = [], x, y;
    for (y = 0; y < h; y++) {
      var arr = [];
      for (x = 0; x < w; x++) arr.push('.');
      grid.push(arr);
    }
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        var ch = rows[y].charAt(x);
        if (ch === '.' || ch === ' ') continue;
        var off = x < tailCols ? Math.round(dy * (1 - x / tailCols)) : 0;
        var ny = y + off;
        if (ny >= 0 && ny < h) grid[ny][x] = ch;
      }
    }
    return grid.map(function (r) { return r.join(''); });
  }

  function spOf(rows, pal) { return Holo.makeSprite(rows, pal); }

  /* ============================ 巨骨舌鱼（60 × 13） ============================ */

  var ARAPAIMA_PAL = { a: '#262e33', b: '#4a2326', c: '#32443e', d: '#4c6358', e: '#9e3529', f: '#687f70', g: '#7a9087', h: '#8c9c88', i: '#adc0b6', j: '#a8b49f', k: '#c0cab4', l: '#d4dcc8', K: '#100c08', Y: '#ffe066', W: '#fff9e6' };
  var ARAPAIMA_ROWS = [
    '.......baaaad.......jkkkkkklllkkjkkklllllll.................',
    '.....eeaaaaaadfhjjjjjjjjhhhklljjjjhjlllkllllklkl............',
    '....eebaaaaabdhhjjhhfhhfdfffffffhfffhkjhhjjjhjllkkkk........',
    '....ebaaabaehhhhhhffdddaccccccdffffffhhffffffjllkjkjkkk.....',
    '.bbbeaaabbbbbcddbbcacbaacccccccddddddfddaaaddhjjljkjKjjhfkk.',
    'ebaaaabaaaaabbaaabacacccaaadacaccaaacaaaaaaabfhhjhkjllkkkjjj',
    'eeababbaaaaaaaaaaaacaaaababaacccccadcddaaadfhhfggggiiiiiiiii',
    'eeaaaaaebbaaabbbbbabaaaaacbaccccddddfgfcccdggiiiiiiiiiiiii..',
    'bbeaaabbbebebebbbbbbabbaacccddddgggggiiggggiiiiiiiiii.......',
    'eebaaaabbbbbbbbbbaaaaaccccadggiiiiiiiiiiidddgii.............',
    '.bbaaaaaaaaaabbbbaacccdaaacgii..........cccccdf.............',
    '......aaaaaaaaaaaaaac..accc.............cccccc..............',
    '............aaaaaaa....aa.................dc................'
  ];

  /* ============================ 红腹食人鱼（12 × 7） ============================ */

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

  /* ========================= 红尾猫鱼（40 × 15，配动态长须） ========================= */

  var REDTAIL_PAL = { a: '#3c3228', b: '#544638', c: '#a83c18', d: '#7a6450', e: '#ff480c', f: '#9d8a78', g: '#bfa996', h: '#d6cbc0', i: '#ece6dc', j: '#fbf8f2', K: '#120e0a', Y: '#f5d472' };
  var REDTAIL_ROWS = [
    '....................jih.................',
    '....................hbbg................',
    '....................faabf...............',
    '...................haaabdabb............',
    '..........fc....bbbbaaaabbaaaaa.........',
    'eeeee.....baaaaaaaabbbbbbaaaaaaabb......',
    '.eeeeecc.daaaaaabbbbbdfgfdbbaaaaaaabbb..',
    '..eeecgdaaabbbdfghijjjjjhdbbddbbbaKbbbbb',
    '...eecjjiijjjjjjjjjjhfdbaaabbhbbbbbddfgf',
    '...eecijjihhijjihfdbabbbaaaabgigiiijiih.',
    '..eeecdgggbdhiibabffffjjhgddhijijiiiiih.',
    '..eeeee...fadhhbfiiiidijhdbfijiiii......',
    '.eeee.....hbabgdgigbbgiiiiiiii..........',
    '..........ifdg....faf...................',
    '..................ig....................'
  ];

  /* ============================ 孔雀鲈 Tucunaré（30 × 14） ============================ */

  var TUCUNARE_PAL = { a: '#1b180e', b: '#6d5b14', c: '#f04a12', d: '#a87c10', e: '#c2961e', f: '#e2b218', g: '#dcc47c', h: '#f2c836', i: '#f9da62', j: '#f6e49e', W: '#fffbe0' };
  var TUCUNARE_ROWS = [
    '..................eeeee...........',
    '.........jihfeeddddddddbbb........',
    '........iheadddabddabdddbbbb......',
    '.jfdd...hedabbbadffabhhfeeddbb....',
    'jheddjb.edaadebaehhaahffddedaabb..',
    'gfddjajeedbaefbadffabhffdfeeedddb.',
    'gedddjfffffaffdaffhadfddffffffefeb',
    'geddddfhihhihhfahhieffcdffffhhigg.',
    'jeccc...hccfhiiiiiiiiihffhiijjj...',
    '........eccccfh.jjjjifcfiii.......',
    '........gecc........ccc...........',
    '...................jcc............'
  ];

  /* ========================= 巨脂鲤 Tambaqui（30 × 15） ========================= */

  var TAMBAQUI_PAL = { a: '#383e38', b: '#4b5349', c: '#5f6755', d: '#747047', e: '#8c8656', f: '#a49c69', g: '#bbb27e', h: '#cdc69a', i: '#dfd9b8', j: '#f0ead0', K: '#101210' };
  var TAMBAQUI_ROWS = [
    '.............aaa..............',
    '.............bbbbb............',
    'aa..........bbbbbbeeedd.......',
    '.aaa........dbdeffggggfeb.....',
    '.abaa..dbdddeeeefffggggfeb....',
    '.abaaabdddeeeeeeeefffffeddba..',
    '..aaaefffffgffgggggggfeddKebb.',
    '..aaaehiiiiihhhhhgghgfdeeffdfh',
    '..aaabbbbbbbbbbbhhhhiihiiiiiii',
    '.aaaab.bbbbbbbbbbbbhiihiiiiii.',
    '.aaaa...aaaaaaaabbbiabhjjjjj..',
    'aaaa....aaaaaaaaaaaaajjjjh....',
    'aa.......aaaaaaaaaaajjjjh.....',
    '.........aaa....aaaaf.........',
    '.........aa.....a.............'
  ];

  /* ========================= 淡水珍珠魟（30 × 12） ========================= */

  var RAY_PAL = { a: '#6e4522', b: '#82552d', c: '#946438', d: '#a37146', e: '#b07b52', f: '#b58362', g: '#bf8a62', h: '#c99772', i: '#d8b090', j: '#f0decb', K: '#261408', O: '#ffb020', W: '#fff6e0' };
  var RAY_ROWS = [
    '................ggggggghh.....',
    '.............eeKddcdKccddeg...',
    'ihhgedd....ecbKOKddKOKcdccdg..',
    '.....igdccccbcbKbbbbKccKdbddg.',
    '.......jihdaKbbaKbbbKbcdbKddeh',
    '.........idKOKcKOKaKOKcaKOKdei',
    '.........hcbKbbcKbccKbbccKKcei',
    '.........idcacKcabKccbKabKOKhj',
    '.........jfdcKOKdKOKaKOKccKhj.',
    '..........iffdKddcKKccKcehij..',
    '...........ihfffeeKOKhggii....',
    '..............hhhhgKhhij......'
  ];

  /* ========================= 宝莲灯鱼（8 × 4） ========================= */

  var CARDINAL_PAL = { s: '#88a8b8', C: '#28ecff', B: '#00b8ff', Q: '#ff2036', q: '#c81628', k: '#140c06', W: '#e8ffff' };
  var CARDINAL_A = [
    '..CCCC..',
    'sCBBBWkC',
    'sQQQQQQ.',
    '..qQQq..'
  ];
  var CARDINAL_B = [
    '..CCCC..',
    '.sCBBWkC',
    '.sQQQQQ.',
    '..qQQq..'
  ];

  /* ========================= 稀客：粉红河豚 Boto（40 × 10） ========================= */

  var BOTO_PAL = { a: '#cf6882', b: '#c27187', c: '#e67892', d: '#f28ca4', e: '#da92a4', f: '#fa9eb4', g: '#ffb6c6', h: '#ffd6e0', K: '#1e0b12', W: '#fff0f4' };
  var BOTO_ROWS = [
    '................cdffccccdddd..............',
    '.............acccddddfgghhhggfc..cddc.....',
    '..........aaccdddfffgghhhhhhhggfdffggf....',
    '........ccddddfffgggghhhhhhhhhggffgghgd...',
    '.....ccdddddfffgggggghhhhhhgggffdfggKWd...',
    '..ccddddffffggggggggghhhhhgggffddfddffgggf',
    'ccddaa..aaabbbbbdfffffffggggfffddbaaaaaaad',
    '.caa.........bbeeeeeeeeeffffggfb..........',
    '.......................bffffggf...........',
    '........................cfffgg............',
    '.........................dffg.............'
  ];

  /* ========================= 稀客：电鳗（48 × 6） ========================= */

  var EEL_PAL = { a: '#26231c', b: '#3b352a', c: '#52493a', d: '#6c614c', e: '#867960', o: '#d9541e', O: '#ff7e2e', K: '#0e0c0a' };
  var EEL_ROWS = [
    '..............deeeeeeeddddddcccccccbbbbbb...........',
    '....bbbbcccccccddddddddddcccccccbbbbbbccbbbbb.......',
    '.bbbbccccccccccccccccccccccccccccccccccccccbbKcb....',
    '..aabbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbooooOOOc...',
    '.....aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaoooOO.....'
  ];

  var BUBBLE = [['w'], ['wB', 'BB'], ['.w.', 'B.B', '.B.']].map(sp);

  // 活体动态精灵：逐像素驱动尾鳍摆波、背鳍/臀鳍起伏与胸鳍划水，
  // 盲测导出时传 { straight: true } 即退回静态原图，保持 100% 辨识度。
  var ARAPAIMA_LIVING = Holo.makeLivingSprite(ARAPAIMA_ROWS, ARAPAIMA_PAL, {
    tail: { cols: 26, amp: 1.9, waveLen: 2.6, power: 1.35, swayX: 0.7 },
    dorsal: { x0: 5, x1: 23, yMax: 2, amp: 1.0, freq: 1.7, step: 0.24, swayX: 0.9 },
    anal: { x0: 6, x1: 24, yMin: 10, amp: 1.0, freq: 1.7, step: 0.24, swayX: 0.9 },
    pectoral: { x0: 38, x1: 48, y0: 10, y1: 12, dx: 2.2, dy: 1.2, freq: 1.45, phaseOff: 0.6 }
  });
  var PIRANHA_LIVING = Holo.makeLivingSprite(PIRANHA_A, P, {
    tail: { cols: 4, amp: 1.05, waveLen: 1.5, power: 1.15 },
    dorsal: { x0: 4, x1: 7, yMax: 1, amp: 0.85, freq: 1.65, step: 0.35, swayX: 0.7 },
    anal: { x0: 4, x1: 7, yMin: 6, amp: 0.85, freq: 1.65, step: 0.35, swayX: 0.7 },
    pecFin: { x: 8, y: 4, len: 2, color: '#ff8e52', shade: '#b33818', hi: '#ffe4c4', freq: 2.1, baseAngle: 2.45, sweep: 0.75 }
  });
  var REDTAIL_LIVING = Holo.makeLivingSprite(REDTAIL_ROWS, REDTAIL_PAL, {
    tail: { cols: 13, amp: 2.0, waveLen: 2.5, power: 1.3, swayX: 0.8 },
    dorsal: { x0: 17, x1: 27, yMax: 3, amp: 1.1, freq: 1.45, step: 0.22, swayX: 1.3 },
    anal: { x0: 9, x1: 15, yMin: 12, amp: 1.0, freq: 1.55, step: 0.25, swayX: 0.9 },
    pectoral: { x0: 17, x1: 23, y0: 12, y1: 14, dx: 2.2, dy: 1.2, freq: 1.5, phaseOff: 0.8 },
    pecFin: { x: 27, y: 10, len: 4, color: '#bfa996', shade: '#7a6450', hi: '#fbf8f2', freq: 1.5, phaseOff: 0.8, baseAngle: 2.5, sweep: 0.7 }
  });
  var TUCUNARE_LIVING = Holo.makeLivingSprite(TUCUNARE_ROWS, TUCUNARE_PAL, {
    tail: { cols: 10, amp: 1.9, waveLen: 2.4, power: 1.3, swayX: 0.8 },
    dorsal: { x0: 8, x1: 26, yMax: 2, amp: 1.05, freq: 1.6, step: 0.22, swayX: 1.0 },
    anal: { x0: 8, x1: 23, yMin: 9, amp: 1.0, freq: 1.55, step: 0.24, swayX: 0.9 },
    pecFin: { x: 23, y: 7, len: 4, color: '#e2b218', shade: '#a87c10', hi: '#fffbe0', freq: 1.75, baseAngle: 2.45, sweep: 0.72 }
  });
  var TAMBAQUI_LIVING = Holo.makeLivingSprite(TAMBAQUI_ROWS, TAMBAQUI_PAL, {
    tail: { cols: 8, amp: 1.85, waveLen: 2.3, power: 1.25, swayX: 0.75 },
    dorsal: { x0: 12, x1: 22, yMax: 2, amp: 1.05, freq: 1.5, step: 0.24, swayX: 1.1 },
    anal: { x0: 8, x1: 22, yMin: 11, amp: 1.0, freq: 1.5, step: 0.24, swayX: 1.0 },
    pecFin: { x: 20, y: 9, len: 4, color: '#8c8656', shade: '#4b5349', hi: '#dfd9b8', freq: 1.6, baseAngle: 2.5, sweep: 0.7 }
  });
  var RAY_LIVING = Holo.makeLivingSprite(RAY_ROWS, RAY_PAL, {
    transform: function (x, y, phase, ampScale) {
      if (x <= 10) {
        var tf = (10 - x) / 10;
        return [0, Math.round(Math.sin(phase * 1.2 - tf * 2.8) * 1.9 * ampScale * Math.pow(tf, 1.15))];
      }
      var edge = Math.abs(y - 5.5) / 5.5;
      if (edge > 0.5) {
        var wf = (edge - 0.5) / 0.5;
        return [0, Math.round(Math.sin(phase * 1.9 + x * 0.32) * 1.25 * ampScale * wf)];
      }
      return null;
    }
  });
  var CARDINAL_LIVING = Holo.makeLivingSprite(CARDINAL_A, CARDINAL_PAL, {
    tail: { cols: 3, amp: 0.95, waveLen: 1.4, power: 1.1 },
    dorsal: { x0: 2, x1: 5, yMax: 0, amp: 0.65, freq: 1.8, step: 0.4 },
    pecFin: { x: 5, y: 2, len: 1, color: '#e8ffff', shade: '#28ecff', freq: 2.2, baseAngle: 2.4, sweep: 0.8 }
  });
  // 粉红河豚：原图静态轮廓的整个下半身与尾柄呈下弯姿态（尾叶比躯干中线低约 2.6px）。
  // 动态游泳时先沿整个后半身（x < 25，约占体长 60%）施加拉直中位偏置 unbend，
  // 再绕水平体轴做对称的上下海豚式波浪推进（上扬与下压幅值均衡），同时前躯配轻微反向点头。
  var BOTO_LIVING = Holo.makeLivingSprite(BOTO_ROWS, BOTO_PAL, {
    pectoral: { x0: 21, x1: 32, y0: 7, y1: 10, dx: 2.4, dy: 1.4, freq: 1.25, phaseOff: 0.5 },
    transform: function (x, y, phase, ampScale) {
      var pivot = 25;
      if (x < pivot) {
        var f = (pivot - x) / pivot;
        // 抵消原图后半身与尾叶的静态下垂，使中位姿态拉平至水平体轴
        var unbend = -2.65 * Math.pow(f, 1.55);
        // 全下半身行波式上下拍水：中段到尾叶整体顺滑上拱与下压
        var wave = Math.sin(phase - f * 2.15) * 3.6 * ampScale * Math.pow(f, 1.25);
        var dy = unbend + wave;
        // 弯曲极大值时沿体轴轻微前收，避免像素拉长
        var dx = Math.round(Math.min(1, Math.abs(wave) / 3.6) * 1.1 * f);
        return [dx, Math.round(dy)];
      }
      // 前躯与长吻配合下半身推进做极轻微反向俯仰，泳姿更自然
      if (y <= 7) {
        var ff = (x - pivot) / 16;
        return [0, Math.round(-Math.sin(phase) * 0.75 * ampScale * ff)];
      }
      return null;
    }
  });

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

  /**
   * 断裂的枯干顶端：在树干末端画出高低错落的劈裂木刺，
   * 让人一眼看出它是被折断的，而不是被画框硬生生切掉。
   */
  function brokenTop(g, rng, cx, topY, halfW) {
    for (var i = -halfW; i <= halfW; i++) {
      if (rng() < 0.28) continue;
      var h = rng.int(1, 5) + (Math.abs(i) < halfW - 1 ? 2 : 0);
      var x = cx + i;
      for (var j = 1; j <= h; j++) {
        g.fillStyle = j >= h - 1 ? '#d8a05d' : (j === 1 ? WOOD.lo : WOOD.hi);
        g.fillRect(x, topY - j, 1, 1);
      }
      if (rng() < 0.5 && i !== halfW) {
        g.fillStyle = WOOD.lo;
        g.fillRect(x + 1, topY - 1, 1, 1);
      }
    }
    // 断口内侧一圈新鲜的浅色木质
    g.fillStyle = '#e4b878';
    for (var x2 = cx - halfW + 1; x2 <= cx + halfW - 1; x2++) {
      if (rng() < 0.55) g.fillRect(x2, topY, 1, 1);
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

  /** 静态地形：断裂的浸水巨树、交错的板根、倒木、河沙、鹅卵石与厚落叶层。 */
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

    // ---- 左侧：断口向上的雨林巨树枯干 + 盘错板根 ----
    branch(g, 8, 12, 20, 104, 4.7, 5.5);      // 主干（顶端在画面内被折断）
    branch(g, 20, 62, 54, 102, 3.0, 1.4);     // 向右伸展的大板根
    branch(g, 22, 78, 76, 98, 2.4, 1.0);      // 贴地长根
    branch(g, 16, 40, 46, 56, 2.2, 0.9);      // 中层横枝
    branch(g, 34, 51, 56, 43, 1.5, 0.8);      // 细枝杈
    branch(g, 15, 74, 3, 100, 2.4, 1.2);      // 向左扎入沙里的侧根
    brokenTop(g, rng, 8, 12, 4);

    // 主干竖向树皮纹理
    g.fillStyle = WOOD.lo;
    for (y = 14; y < 98; y += 3) {
      var bx = Math.round(8 + (20 - 8) * ((y - 12) / 92));
      g.fillRect(bx - 1, y, 1, 2);
      if (y % 6 === 0) g.fillRect(bx + 2, y + 1, 1, 2);
    }

    // ---- 中部：第二根断裂枯木（近中间，稍细，断口在画面内） ----
    branch(g, 103, 44, 108, 99, 1.6, 2.6);
    branch(g, 105, 66, 113, 56, 0.9, 0.4);    // 一根短短的残枝
    branch(g, 106, 84, 114, 92, 1.0, 0.6);    // 基部侧根
    brokenTop(g, rng, 103, 44, 2);
    g.fillStyle = WOOD.lo;
    for (y = 48; y < 94; y += 4) {
      g.fillRect(105 + ((y * 7) % 2), y, 1, 2);
    }

    // ---- 右侧：沉入河底的倒木与枯枝 ----
    branch(g, 188, 76, 134, 99, 3.6, 1.4);
    branch(g, 162, 87, 142, 68, 2.1, 0.9);
    branch(g, 152, 78, 166, 66, 1.3, 0.7);
    branch(g, 174, 82, 186, 56, 2.2, 1.0);

    // 中部零星沉枝与鹅卵石
    branch(g, 92, 99, 118, 92, 1.8, 0.9);
    pebble(g, 56, 4, 9);
    pebble(g, 84, 3, 8);
    pebble(g, 134, 4, 10);
    pebble(g, 166, 4, 9);

    // 河床上丰富的落叶层
    drawLeafCluster(g, rng, 38, 7);
    drawLeafCluster(g, rng, 72, 9);
    drawLeafCluster(g, rng, 120, 9);
    drawLeafCluster(g, rng, 148, 8);
    drawLeafCluster(g, rng, 172, 5);
    return cv;
  }

  /* ======================== 五层远近景物（125m / 64m / 27m / 8m / 1m） ======================== */

  /** 125m 极远景（z=0）：远处朦胧水下枯林剪影与淡沙脊。 */
  function buildFarScenery() {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.globalAlpha = 0.34;
    // 远方淡河床地平线
    for (var x = 16; x < W - 16; x++) {
      var y0 = Math.round(88 + Math.sin(x * 0.045) * 1.6);
      g.fillStyle = '#4a3019';
      g.fillRect(x, y0, 1, 2);
      g.fillStyle = '#2d1a0b';
      g.fillRect(x, y0 + 2, 1, 3);
    }
    // 125m 远处细瘦枯木剪影
    branch(g, 56, 90, 54, 24, 1.5, 0.8);
    branch(g, 55, 52, 66, 42, 0.9, 0.4);
    branch(g, 102, 89, 105, 32, 1.4, 0.7);
    branch(g, 103, 62, 92, 50, 0.8, 0.4);
    branch(g, 142, 90, 145, 22, 1.6, 0.8);
    branch(g, 144, 48, 134, 38, 0.9, 0.4);
    g.globalAlpha = 1;
    return cv;
  }

  /** 64m 远中景（z=1）：中远景水下斜枝与暗色卵石。 */
  function buildMidFarScenery() {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.globalAlpha = 0.52;
    branch(g, 22, 94, 48, 72, 2.2, 0.9);
    branch(g, 170, 93, 144, 68, 2.1, 0.9);
    branch(g, 82, 94, 86, 62, 1.6, 0.7);
    branch(g, 84, 76, 96, 67, 1.0, 0.4);
    // 中远景河石
    var stones = [[64, 92, 4], [116, 92, 5], [134, 93, 3]];
    for (var i = 0; i < stones.length; i++) {
      var st = stones[i];
      g.fillStyle = '#5c4e43';
      g.fillRect(st[0] - st[2], st[1], st[2] * 2, 2);
      g.fillStyle = '#3d332b';
      g.fillRect(st[0] - st[2] + 1, st[1] + 2, st[2] * 2 - 2, 1);
    }
    g.globalAlpha = 1;
    return cv;
  }

  /** 1m 近景（z=4）：左右底角贴近镜头的亮色枯枝梢，框出全息近景纵深。 */
  function buildNearScenery() {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    branch(g, 4, 106, 22, 86, 2.6, 1.1);
    branch(g, 14, 95, 28, 92, 1.3, 0.6);
    branch(g, 188, 106, 170, 84, 2.5, 1.0);
    branch(g, 178, 94, 164, 90, 1.2, 0.6);
    return cv;
  }

  /* ============================== 水下皇冠草（分布于 125m~1m 五个图层） ============================== */

  var SWORDS = [
    // z=0 (125m 极远景水草)
    { z: 0, alpha: 0.34, yOff: -9, x: 74,  leaves: [[-36, 7], [-6, 10], [24, 8]], c: ['#144729', '#257042', '#529c68'] },
    { z: 0, alpha: 0.34, yOff: -9, x: 122, leaves: [[-30, 8], [4, 11], [32, 7]],  c: ['#144729', '#257042', '#529c68'] },
    // z=1 (64m 远中景水草)
    { z: 1, alpha: 0.52, yOff: -6, x: 42,  leaves: [[-44, 9], [-12, 13], [18, 12], [44, 9]], c: ['#175430', '#2d8c52', '#70bf80'] },
    { z: 1, alpha: 0.52, yOff: -6, x: 146, leaves: [[-42, 10], [-10, 14], [22, 11], [46, 8]], c: ['#175430', '#2d8c52', '#70bf80'] },
    // z=2 (27m 中景水草)
    { z: 2, alpha: 0.78, yOff: -2, x: 64,  leaves: [[-58, 12], [-26, 17], [4, 20], [34, 15]], c: ['#186838', '#3ac26a', '#a8f29c'] },
    { z: 2, alpha: 0.78, yOff: -2, x: 124, leaves: [[-54, 11], [-22, 16], [8, 18], [38, 13]], c: ['#1b6e3a', '#44cc72', '#c8fab8'] },
    // z=3 (8m 近中景水草)
    { z: 3, alpha: 0.92, yOff: 0,  x: 108, leaves: [[-50, 12], [-18, 17], [14, 19], [44, 14]], c: ['#186b38', '#3cc46c', '#b4f6a4'] },
    // z=4 (1m 近景大叶皇冠草)
    { z: 4, alpha: 1.00, yOff: 1,  x: 34,  leaves: [[-56, 14], [-24, 20], [6, 24], [36, 18], [58, 12]], c: ['#166134', '#33ba64', '#b4f5a4'] },
    { z: 4, alpha: 1.00, yOff: 1,  x: 162, leaves: [[-62, 13], [-32, 19], [-4, 24], [24, 18], [52, 13]], c: ['#166134', '#33ba64', '#b4f5a4'] }
  ];

  function drawSword(g, r, t) {
    var base = Math.round(surf(r.x)) + (r.yOff || 0);
    g.globalAlpha = r.alpha == null ? 1 : r.alpha;
    for (var k = 0; k < r.leaves.length; k++) {
      var ang = r.leaves[k][0] * Math.PI / 180, len = r.leaves[k][1];
      for (var i = 0; i <= len; i++) {
        var f = i / len;
        var sway = Math.sin(t * 1.05 + k * 1.2 + r.x * 0.1) * f * f * 2.8 * Math.abs(Math.sin(ang));
        var x = Math.round(r.x + Math.sin(ang) * i + sway);
        var y = base - Math.round(Math.cos(ang) * i);
        var w = (f > 0.82 || f < 0.12) ? 1 : (r.z <= 1 ? 2 : 3);
        g.fillStyle = r.c[f < 0.35 ? 0 : (f > 0.84 ? 2 : 1)];
        g.fillRect(x - (w >> 1), y, w, 1);
      }
    }
    g.globalAlpha = 1;
  }

  /* ==================== 浮萍 / 水葫芦藤垫（随水流漂移） ==================== */

  // 两个漂浮植物群，轻微顺流漂移、随波起伏；每片叶垫都垂下细根。
  var FLOTSAM = [
    {
      cx: 27, ph: 0.4, drift: 5,
      pads: [
        { dx: -10, dy: 1, n: 2, ph: 0.2 },
        { dx: -2, dy: 0, n: 3, ph: 1.3 },
        { dx: 7, dy: 1, n: 2, ph: 2.1 },
        { dx: 14, dy: 0, n: 2, ph: 3.5 }
      ],
      roots: [
        { dx: -9, len: 15, ph: 0.3 }, { dx: -5, len: 9, ph: 1.1 },
        { dx: 0, len: 17, ph: 2.0 }, { dx: 3, len: 12, ph: 2.8 },
        { dx: 8, len: 14, ph: 3.4 }, { dx: 12, len: 8, ph: 4.2 }
      ]
    },
    {
      cx: 165, ph: 1.7, drift: 7,
      pads: [
        { dx: -12, dy: 0, n: 2, ph: 0.6 },
        { dx: -4, dy: 1, n: 3, ph: 1.5 },
        { dx: 5, dy: 0, n: 2, ph: 2.6 },
        { dx: 12, dy: 1, n: 3, ph: 3.8 }
      ],
      roots: [
        { dx: -10, len: 11, ph: 0.9 }, { dx: -6, len: 18, ph: 1.6 },
        { dx: 0, len: 13, ph: 2.3 }, { dx: 4, len: 16, ph: 3.1 },
        { dx: 9, len: 9, ph: 3.9 }, { dx: 13, len: 12, ph: 4.6 }
      ]
    }
  ];

  /** 缓慢漂移的浮萍叶垫：叶面的波浪高光 + 边缘缺刻。 */
  function drawPad(g, x, y, n) {
    x = Math.round(x);
    y = Math.round(y);
    g.fillStyle = '#2e8b46';
    g.fillRect(x, y, n, 1);
    g.fillStyle = '#8be87e';
    g.fillRect(x + (n > 2 ? 1 : 0), y, n > 2 ? n - 1 : 1, 1);
    if (n > 2) {
      g.fillStyle = '#1d5c30';
      g.fillRect(x + n - 1, y + 1, 1, 1);
      g.fillStyle = '#5cc064';
      g.fillRect(x + (n >> 1), y + 1, 1, 1);
    } else {
      g.fillStyle = '#1d5c30';
      g.fillRect(x, y + 1, 1, 1);
    }
  }

  function flotsamDrift(f, t) {
    return {
      dx: Math.sin(t * 0.16 + f.ph) * f.drift,              // 整簇顺流缓漂
      dy: Math.sin(t * 0.5 + f.ph * 2) * 0.7                // 随波起伏
    };
  }

  function drawFlotsam(g, t) {
    for (var c = 0; c < FLOTSAM.length; c++) {
      var f = FLOTSAM[c];
      var o = flotsamDrift(f, t);
      var dx = o.dx, dy = o.dy;
      var p, k;

      // 根须先画（在叶垫下面）
      for (k = 0; k < f.roots.length; k++) {
        var rt = f.roots[k];
        var rx = f.cx + rt.dx + dx;
        for (var j = 2; j < rt.len; j++) {
          var q = j / rt.len;
          var sw = Math.sin(t * 1.25 + rt.ph + j * 0.18) * q * 2.6 + q * 1.2;
          g.fillStyle = q < 0.35 ? '#8f7245' : (q < 0.75 ? '#6e5633' : '#4a3820');
          g.fillRect(Math.round(rx + sw), Math.round(j + dy), 1, 1);
        }
      }
      // 叶垫
      for (k = 0; k < f.pads.length; k++) {
        p = f.pads[k];
        drawPad(g, f.cx + p.dx + dx, p.dy + dy, p.n);
      }
    }
  }

  // 水面散落的零星浮叶，也在缓缓漂移
  var DUCKWEED = [
    { x: 60, y: 3, v: 1.4 }, { x: 120, y: 2, v: 0.9 }, { x: 82, y: 5, v: 1.1 }
  ];

  function updateDuckweed(d, dt) {
    d.x += d.v * dt;
    if (d.x > W + 2) d.x = -2;
  }

  function drawDuckweed(g, d) {
    var x = Math.round(d.x), y = Math.round(d.y);
    g.fillStyle = '#3f9e4e';
    g.fillRect(x, y, 2, 1);
    g.fillStyle = '#9af08a';
    g.fillRect(x, y, 1, 1);
  }

  /* ==================== 河床光照阴影（浮萍与鱼挡光） ==================== */

  /**
   * 在河床上铺一段柔和的暗影：中央最深、向两侧渐隐，向下的两三个像素再衰减。
   * 用半透明黑而不是纯黑，暗影在全息屏上表现为“变暗”而不是一块透明洞。
   */
  function bedShadow(g, cx, halfW, peak, tall) {
    var x0 = Math.max(1, Math.round(cx - halfW));
    var x1 = Math.min(W - 1, Math.round(cx + halfW));
    for (var x = x0; x <= x1; x++) {
      var u = (x - cx) / halfW;
      var t = 1 - u * u;
      if (t <= 0) continue;
      var a = peak * Math.pow(t, 1.35);
      if (a < 0.015) continue;
      var top = Math.round(surf(x));
      g.fillStyle = 'rgba(0,0,0,' + a.toFixed(3) + ')';
      g.fillRect(x, top, 1, tall);
      g.fillStyle = 'rgba(0,0,0,' + (a * 0.55).toFixed(3) + ')';
      g.fillRect(x, top + tall, 1, 1);
    }
  }

  /** 浮萍群投在河底的暗影，跟叶垫共用漂移相位，影子会随水流一起移动。 */
  function drawFlotsamShadow(g, t) {
    for (var c = 0; c < FLOTSAM.length; c++) {
      var f = FLOTSAM[c];
      var o = flotsamDrift(f, t);
      bedShadow(g, f.cx + o.dx, 16 + f.drift * 0.6, 0.30, 2);
    }
  }

  /* ============================== 巨骨舌鱼（含浮头换气） ============================== */

  function makeArapaima(rng, depth) {
    return {
      x: 44, y: 26, dir: 1,
      speed: 5.8,
      depth: depth || Holo.pickDepth(rng),
      phase: 0, bob: rng() * TAU,
      targetY: 26, targetT: 4,
      turnT: rng.range(16, 28), turn: 0, turned: false,
      breathTimer: rng.range(11, 17),
      breathing: 0
    };
  }

  function updateArapaima(a, dt, rng, bubbles) {
    var dur = 0.58;
    var d = a.depth;
    var sw = 60 * d.scale;
    if (a.breathing === 0) {
      a.breathTimer -= dt;
      if (a.breathTimer <= 0 && a.turn <= 0 && a.x > 26 && a.x + sw < W - 26) {
        a.breathing = 1;
        a.targetY = 6;
      } else {
        a.targetT -= dt;
        if (a.targetT <= 0) {
          a.targetT = rng.range(4, 7.5);
          a.targetY = rng.range(16, 44);
        }
      }
    } else if (a.breathing === 1) {
      a.targetY = 6;
      if (a.y <= 7.5) {
        a.breathing = 2;
        a.breathTimer = rng.range(16, 25);
        a.targetY = rng.range(24, 42);
        var mx = a.dir > 0 ? a.x + sw - 2 : a.x + 2;
        for (var k = 0; k < 5; k++) {
          bubbles.push({
            x: Math.max(2, Math.min(W - 2, mx + rng.range(-3, 3))),
            y: a.y + rng.range(1, 5),
            r: rng.int(1, 3), vy: rng.range(10, 16), ph: rng() * TAU
          });
        }
      }
    } else if (a.breathing === 2) {
      if (a.y >= 18) a.breathing = 0;
    }

    var yRate = (a.breathing === 1 ? 1.15 : 0.55) * d.speed;
    a.y += (a.targetY - a.y) * Math.min(1, dt * yRate);

    // 偶尔在画幅中部转身，但不再撞墙折返：游向边界后自然渐隐离场，再换景深层入场
    if (a.turn <= 0 && a.breathing === 0) {
      a.turnT -= dt;
      if (a.turnT <= 0 && a.x > 30 && a.x + sw < W - 30) {
        a.turn = dur;
        a.turnT = rng.range(16, 28);
      }
    }

    var v = a.speed * d.speed;
    if (a.turn > 0) {
      a.turn -= dt;
      var p = 1 - Math.max(0, a.turn) / dur;
      if (p >= 0.5 && !a.turned) { a.turned = true; a.dir = -a.dir; }
      v *= 1 - 2 * p;
    } else {
      a.turned = false;
    }
    a.x += a.dir * v * dt;
    // 巨骨舌鱼初始准线慢（大鱼每摆一次推进远）：waveK=0.36，且严格与瞬时游速 |v| 成正比
    a.phase += dt * Math.abs(v) * 0.36;

    // 完全游出画幅（此时已渐隐至 0）后重抽固定景深层并从边沿平滑入场
    if ((a.dir > 0 && a.x > W + 4) || (a.dir < 0 && a.x + sw < -4)) {
      a.depth = Holo.pickDepth(rng);
      a.dir = rng.sign();
      var nsw = 60 * a.depth.scale;
      a.x = a.dir > 0 ? -nsw - 2 : W + 2;
      a.y = rng.range(16, 44);
      a.targetY = a.y;
      a.breathing = 0;
      a.turn = 0;
      a.turned = false;
      a.turnT = rng.range(16, 30);
    }
  }

  function drawArapaima(g, a, t) {
    var d = a.depth || Holo.DEPTH_LAYERS[4];
    var sx = 1;
    if (a.turn > 0) {
      var p = 1 - Math.max(0, a.turn) / 0.58;
      sx = Math.max(0.14, Math.abs(Math.cos(p * Math.PI)));
    }
    var y = a.y + (a.straight ? 0 : Math.sin(a.phase * 0.45 + a.bob) * 0.7 * d.scale);
    if (a.straight) {
      ARAPAIMA_LIVING.draw(g, a.x, y, { flipX: a.dir < 0, scaleX: sx, phase: a.phase, straight: true });
      return;
    }
    var fade = Holo.edgeFade(a.x, 60 * d.scale, W, 24);
    Holo.drawScaledLayer(g, a.x, y, 60, 13, 5, d.scale, d.alpha * fade, function (ctx, ox, oy) {
      ARAPAIMA_LIVING.draw(ctx, ox, oy, {
        flipX: a.dir < 0,
        scaleX: sx,
        phase: a.phase,
        ampScale: a.breathing ? 1.25 : 1
      });
    });
  }

  /* ======================== 常规巡航鱼（红尾猫鱼 / 孔雀鲈 / 巨脂鲤） ======================== */

  function makeCruiser(rng, kind, x, y, depth) {
    return {
      kind: kind,
      depth: depth || Holo.pickDepth(rng),
      x: x, y: y, dir: rng.sign(),
      speed: kind.speed * rng.range(0.92, 1.08),
      phase: rng() * TAU, bob: rng() * TAU,
      targetY: y, targetT: rng.range(2.5, 5),
      turnT: rng.range(12, 24), turn: 0, turned: false,
      burstT: 0, burstWait: rng.range(5, 10)
    };
  }

  function updateCruiser(c, dt, rng) {
    var k = c.kind;
    var d = c.depth;
    var dur = k.turn;
    var sw = k.w * d.scale;

    if (k.burst) {                       // 捕食者偶尔的短促冲刺
      if (c.burstT > 0) {
        c.burstT -= dt;
      } else {
        c.burstWait -= dt;
        if (c.burstWait <= 0 && c.turn <= 0) {
          c.burstT = k.burst.hold;
          c.burstWait = rng.range(6, 13);
        }
      }
    }

    c.targetT -= dt;
    if (c.targetT <= 0) {
      c.targetT = rng.range(3.5, 7);
      c.targetY = rng.range(k.yMin, k.yMax);
    }
    c.y += (c.targetY - c.y) * Math.min(1, dt * (k.speed < 6 ? 0.65 : 0.95) * d.speed);

    // 仅在画幅内部偶发转身，到边界后直接游出并渐隐离场
    if (c.turn <= 0) {
      c.turnT -= dt;
      if (c.turnT <= 0 && c.x > 30 && c.x + sw < W - 30) {
        c.turn = dur;
        c.turnT = rng.range(14, 26);
      }
    }

    var v = c.speed * d.speed * (c.burstT > 0 ? k.burst.mul : 1);
    if (c.turn > 0) {
      c.turn -= dt;
      var p = 1 - Math.max(0, c.turn) / dur;
      if (p >= 0.5 && !c.turned) { c.turned = true; c.dir = -c.dir; }
      v *= 1 - 2 * p;
    } else {
      c.turned = false;
    }
    c.x += c.dir * v * dt;
    // 波动频率严格与瞬时游速成正比（冲刺加速、转身减速及 1m~125m 景深均线性同步）
    c.phase += dt * Math.abs(v) * (k.waveK || 1.1);

    // 完全游出画幅后重新抽取景深层并从边缘平滑淡入
    if ((c.dir > 0 && c.x > W + 6) || (c.dir < 0 && c.x + sw < -6)) {
      c.depth = Holo.pickDepth(rng);
      c.dir = rng.sign();
      var nsw = k.w * c.depth.scale;
      c.x = c.dir > 0 ? -nsw - 4 : W + 4;
      c.y = rng.range(k.yMin, k.yMax);
      c.targetY = c.y;
      c.turn = 0;
      c.turned = false;
      c.turnT = rng.range(12, 24);
    }
  }

  function drawCruiserCore(g, c, ox, oy, sx, t) {
    c.kind.sprite.draw(g, ox, oy, {
      flipX: c.dir < 0,
      scaleX: sx,
      phase: c.phase,
      ampScale: c.burstT > 0 ? 1.5 : 1,
      straight: !!c.straight
    });

    // 红尾猫鱼长长的招牌鲶鱼须（逐段行波摆动，频率随游速相位 c.phase 线性同步）
    if (c.kind.barbels && sx > 0.85) {
      var mx = Math.round(c.dir > 0 ? ox + c.kind.w - 2 : ox + 1);
      var my = Math.round(oy + 9);
      var wAmp = c.straight ? 0 : 1;
      var wp = c.phase * 1.15 + c.bob;
      function wy(seg) { return wAmp ? Math.sin(wp - seg * 0.72) * (0.45 + seg * 0.42) : 0; }
      function wx(seg) { return wAmp ? Math.cos(wp - seg * 0.72) * (seg * 0.22) * c.dir : 0; }
      g.fillStyle = '#f2eadc';
      g.fillRect(mx + c.dir, my, 1, 1);
      g.fillRect(mx + c.dir * 2, Math.round(my + wy(0.6)), 1, 1);
      g.fillRect(Math.round(mx + c.dir * 3 + wx(1)), Math.round(my + 1 + wy(1.3)), 1, 1);
      g.fillRect(Math.round(mx + c.dir * 4 + wx(2)), Math.round(my + 2 + wy(2.1)), 1, 1);
      g.fillRect(Math.round(mx + c.dir * 5 + wx(3)), Math.round(my + 3 + wy(3.0)), 1, 1);
      g.fillRect(Math.round(mx + c.dir * 6 + wx(4)), Math.round(my + 4 + wy(3.8)), 1, 1);
      g.fillStyle = '#d4c5b0';
      g.fillRect(mx - c.dir, my + 2, 1, 1);
      g.fillRect(mx - c.dir * 2, Math.round(my + 3 + wy(1.2) * 0.8), 1, 1);
      g.fillRect(mx - c.dir * 3, Math.round(my + 4 + wy(2.2) * 0.9), 1, 1);
      g.fillRect(mx - c.dir * 4, Math.round(my + 5 + wy(3.1)), 1, 1);
      g.fillStyle = '#cbbca6';
      g.fillRect(mx + c.dir, my + 2, 1, 1);
      g.fillRect(mx + c.dir * 2, Math.round(my + 3 + wy(1.1) * 0.8), 1, 1);
      g.fillRect(Math.round(mx + c.dir * 3 + wx(1.5)), Math.round(my + 4 + wy(2.0)), 1, 1);
    }
  }

  function drawCruiser(g, c, t) {
    var d = c.depth || Holo.DEPTH_LAYERS[4];
    var sx = 1;
    if (c.turn > 0) {
      var p = 1 - Math.max(0, c.turn) / c.kind.turn;
      sx = Math.max(0.14, Math.abs(Math.cos(p * Math.PI)));
    }
    var y = c.y + (c.straight ? 0 : Math.sin(c.phase * 0.38 + c.bob) * 0.7 * d.scale);
    if (c.straight) {
      drawCruiserCore(g, c, c.x, y, sx, t);
      return;
    }
    var fade = Holo.edgeFade(c.x, c.kind.w * d.scale, W, 24);
    var pad = c.kind.barbels ? 9 : 5;
    Holo.drawScaledLayer(g, c.x, y, c.kind.w, c.kind.sprite.h, pad, d.scale, d.alpha * fade, function (ctx, ox, oy) {
      drawCruiserCore(ctx, c, ox, oy, sx, t);
    });
  }

  /* ============================== 淡水珍珠魟（贴底波浪滑行） ============================== */

  function makeRay(rng, depth) {
    return {
      x: 70, dir: 1,
      speed: 5.2,
      depth: depth || Holo.pickDepth(rng),
      rest: 0, lift: 0,
      phase: rng() * TAU
    };
  }

  function updateRay(r, dt, rng) {
    var d = r.depth;
    var sw = 30 * d.scale;
    if (r.rest > 0) {
      r.rest -= dt;
      r.lift = Math.max(0, r.lift - dt * 3.5);
      r.phase += dt * 1.1 * d.speed; // 贴底栖息时盘缘保持轻微慢呼吸，亦按景深缩放
      return;
    }
    var rv = r.speed * d.speed;
    r.lift = Math.min(3.5, r.lift + dt * 3.0);
    r.x += r.dir * rv * dt;
    // 淡水珍珠魟：中型底栖滑行鱼初始准线 waveK=0.76，与游速严格成正比
    r.phase += dt * rv * 0.76;
    if (r.x > 26 && r.x + sw < W - 26 && rng() < dt * 0.16) {
      r.rest = rng.range(1.4, 3.0);
      if (rng() < 0.35) r.dir = -r.dir;
    }
    // 游出画幅边缘渐隐消失后，重新抽取固定景深层再入场
    if ((r.dir > 0 && r.x > W + 4) || (r.dir < 0 && r.x + sw < -4)) {
      r.depth = Holo.pickDepth(rng);
      r.dir = rng.sign();
      r.x = r.dir > 0 ? -30 * r.depth.scale - 2 : W + 2;
      r.rest = 0;
      r.lift = 2.0;
    }
  }

  function drawRay(g, r, t) {
    var d = r.straight ? Holo.DEPTH_LAYERS[4] : (r.depth || Holo.DEPTH_LAYERS[4]);
    var cx = r.x + 15 * d.scale;
    var groundY = surf(clamp(cx, 10, W - 10));
    var hover = r.lift + (r.rest > 0 ? 0 : Math.sin(r.phase * 0.42) * 0.8);
    var y = groundY - 10 * d.scale - hover * d.scale - (4 - d.z) * 2.2;
    if (r.straight) {
      RAY_LIVING.draw(g, r.x, groundY - 10 - hover, { flipX: r.dir < 0, phase: r.phase, straight: true });
      return;
    }
    var fade = Holo.edgeFade(r.x, 30 * d.scale, W, 24);
    Holo.drawScaledLayer(g, r.x, y, 30, 12, 4, d.scale, d.alpha * fade, function (ctx, ox, oy) {
      RAY_LIVING.draw(ctx, ox, oy, {
        flipX: r.dir < 0,
        phase: r.phase,
        ampScale: r.rest > 0 ? 0.42 : 1.0
      });
    });
  }

  /* ============================== 红腹食人鱼群 ============================== */

  function makePiranhaShoal(rng, n, depth) {
    var d = depth || Holo.pickDepth(rng);
    var s = {
      depth: d,
      tx: CX + 14, ty: 54, timer: 0,
      lx: CX + 14, ly: 54, lvx: 0, lvy: 0,
      burst: 0,
      passT: rng.range(13, 22),
      exitDir: 0,
      fish: []
    };
    for (var i = 0; i < n; i++) {
      s.fish.push({
        x: CX + 14 + rng.range(-16, 16) * d.scale, y: 54 + rng.range(-8, 8) * d.scale,
        vx: rng.range(-6, 6) * d.speed, vy: 0,
        ox: rng.range(-16, 16), oy: rng.range(-8, 8),
        phase: rng() * TAU
      });
    }
    return s;
  }

  function updatePiranhaShoal(s, dt, rng) {
    var d = s.depth;
    if (s.burst > 0) s.burst -= dt;

    if (s.exitDir === 0) {
      s.passT -= dt;
      if (s.passT <= 0) {
        s.exitDir = rng.sign();
        s.tx = s.exitDir > 0 ? W + 36 : -36;
        s.ty = clamp(s.ly + rng.range(-10, 10), 26, 70);
      } else {
        s.timer -= dt;
        if (s.timer <= 0) {
          s.timer = rng.range(1.6, 3.6);
          var a = rng() * TAU, r = Math.sqrt(rng());
          s.tx = clamp(CX + Math.cos(a) * r * 62, 34, W - 36);
          s.ty = clamp(54 + Math.sin(a) * r * 16, 30, 70);
          if (rng() < 0.28) s.burst = rng.range(0.6, 1.1);
        }
      }
    }

    var leadMax = (s.burst > 0 ? 19 : 13.5) * d.speed;
    s.lvx += (s.tx - s.lx) * dt * 4.4 * d.speed - s.lvx * dt * 1.15;
    s.lvy += (s.ty - s.ly) * dt * 4.4 * d.speed - s.lvy * dt * 1.15;
    var lv = Math.hypot(s.lvx, s.lvy);
    if (lv > leadMax) { s.lvx *= leadMax / lv; s.lvy *= leadMax / lv; }
    s.lx += s.lvx * dt;
    s.ly += s.lvy * dt;

    var maxV = (s.burst > 0 ? 22 : 16) * d.speed;
    var minV = 5.5 * d.speed;
    var sep2 = 90 * d.scale * d.scale;
    var fs = s.fish, allOut = true;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      var ax = (s.lx + f.ox * d.scale - f.x) * 5.2 * d.speed;
      var ay = (s.ly + f.oy * d.scale - f.y) * 5.2 * d.speed;
      for (var j = 0; j < fs.length; j++) {
        if (j === i) continue;
        var o = fs[j], dx = f.x - o.x, dy = f.y - o.y, d2 = dx * dx + dy * dy;
        if (d2 < sep2 && d2 > 0.01) {
          var push = (sep2 - d2) / sep2 * 140 * d.scale * d.speed / d2;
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
      f.phase += dt * spv * 0.92;
      if (s.exitDir > 0 ? f.x < W + 16 : f.x > -16) allOut = false;
    }

    // 整群游出边界渐隐后，重抽新的固定景深层并整群淡入
    if (s.exitDir !== 0 && allOut) {
      s.depth = Holo.pickDepth(rng);
      var nd = s.depth;
      var enterFrom = rng.sign();
      var sx0 = enterFrom > 0 ? -18 : W + 18;
      var sy0 = rng.range(30, 66);
      s.lx = sx0; s.ly = sy0;
      s.lvx = enterFrom * 10 * nd.speed; s.lvy = 0;
      s.tx = clamp(CX + rng.range(-36, 36), 40, W - 40);
      s.ty = sy0;
      s.exitDir = 0;
      s.passT = rng.range(13, 24);
      s.timer = rng.range(2.2, 4.0);
      for (i = 0; i < fs.length; i++) {
        fs[i].x = sx0 + fs[i].ox * nd.scale * 0.8;
        fs[i].y = sy0 + fs[i].oy * nd.scale * 0.8;
        fs[i].vx = enterFrom * 9 * nd.speed;
        fs[i].vy = 0;
      }
    }
  }

  /* ============================== 宝莲灯鱼群 ============================== */

  function makeTetraSchool(rng, n, depth) {
    var d = depth || Holo.pickDepth(rng);
    var s = {
      depth: d,
      tx: 66, ty: 46, timer: 0,
      lx: 66, ly: 46, lvx: 0, lvy: 0,
      passT: rng.range(12, 22),
      exitDir: 0,
      fish: []
    };
    for (var i = 0; i < n; i++) {
      s.fish.push({
        x: 66 + rng.range(-14, 14) * d.scale, y: 46 + rng.range(-7, 7) * d.scale,
        vx: rng.range(-5, 5) * d.speed, vy: 0,
        ox: rng.range(-13, 13), oy: rng.range(-6, 6),
        phase: rng() * TAU
      });
    }
    return s;
  }

  function updateTetraSchool(s, dt, rng) {
    var d = s.depth;
    if (s.exitDir === 0) {
      s.passT -= dt;
      if (s.passT <= 0) {
        s.exitDir = rng.sign();
        s.tx = s.exitDir > 0 ? W + 32 : -32;
        s.ty = clamp(s.ly + rng.range(-10, 10), 22, 68);
      } else {
        s.timer -= dt;
        if (s.timer <= 0) {
          s.timer = rng.range(1.4, 3.2);
          var a = rng() * TAU, r = Math.sqrt(rng());
          s.tx = clamp(78 + Math.cos(a) * r * 56, 26, W - 26);
          s.ty = clamp(44 + Math.sin(a) * r * 16, 24, 72);
        }
      }
    }

    var leadMax = 17 * d.speed;
    s.lvx += (s.tx - s.lx) * dt * 5.0 * d.speed - s.lvx * dt * 1.15;
    s.lvy += (s.ty - s.ly) * dt * 5.0 * d.speed - s.lvy * dt * 1.15;
    var lv = Math.hypot(s.lvx, s.lvy);
    if (lv > leadMax) { s.lvx *= leadMax / lv; s.lvy *= leadMax / lv; }
    s.lx += s.lvx * dt;
    s.ly += s.lvy * dt;

    var maxV = 20 * d.speed;
    var minV = 7 * d.speed;
    var sep2 = 22 * d.scale * d.scale;
    var fs = s.fish, allOut = true;
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      var ax = (s.lx + f.ox * d.scale - f.x) * 5.6 * d.speed;
      var ay = (s.ly + f.oy * d.scale - f.y) * 5.6 * d.speed;
      for (var j = 0; j < fs.length; j++) {
        if (j === i) continue;
        var o = fs[j], dx = f.x - o.x, dy = f.y - o.y, d2 = dx * dx + dy * dy;
        if (d2 < sep2 && d2 > 0.01) {
          var push = (sep2 - d2) / sep2 * 110 * d.scale * d.speed / d2;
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
      f.phase += dt * spv * 1.15;
      if (s.exitDir > 0 ? f.x < W + 14 : f.x > -14) allOut = false;
    }

    // 整群游出边界渐隐后，重抽新的固定景深层再从边缘平滑淡入
    if (s.exitDir !== 0 && allOut) {
      s.depth = Holo.pickDepth(rng);
      var nd = s.depth;
      var enterFrom = rng.sign();
      var sx0 = enterFrom > 0 ? -16 : W + 16;
      var sy0 = rng.range(24, 68);
      s.lx = sx0; s.ly = sy0;
      s.lvx = enterFrom * 11 * nd.speed; s.lvy = 0;
      s.tx = clamp(CX + rng.range(-44, 44), 34, W - 34);
      s.ty = sy0;
      s.exitDir = 0;
      s.passT = rng.range(12, 22);
      s.timer = rng.range(2.0, 3.8);
      for (i = 0; i < fs.length; i++) {
        fs[i].x = sx0 + fs[i].ox * nd.scale * 0.8;
        fs[i].y = sy0 + fs[i].oy * nd.scale * 0.8;
        fs[i].vx = enterFrom * 10 * nd.speed;
        fs[i].vy = 0;
      }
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
        var depth = Holo.pickDepth(rng);
        if (idx === 0) {
          // 亚马逊粉红河豚（Boto）：任意固定景深层优雅巡游
          var bw = 42 * depth.scale;
          vc.active = {
            type: 'boto',
            depth: depth,
            dir: dir,
            x: dir > 0 ? -bw - 4 : W + 4,
            baseY: rng.range(16, 36),
            speed: 8.2 * rng.range(0.92, 1.08),
            age: 0,
            phase: rng() * TAU,
            ph: rng() * TAU
          };
        } else {
          // 电鳗（Electrophorus）：任意固定景深层波浪滑行，偶发短暂青白生物电闪光
          var ew = 52 * depth.scale;
          vc.active = {
            type: 'eel',
            depth: depth,
            dir: dir,
            x: dir > 0 ? -ew - 4 : W + 4,
            baseY: rng.range(54, 72),
            speed: 5.8 * rng.range(0.92, 1.08),
            age: 0,
            phase: rng() * TAU,
            ph: rng() * TAU,
            zapT: rng.range(5, 11),
            zapLife: 0
          };
        }
      }
      return;
    }

    var d = v.depth;
    var vv = v.speed * d.speed;
    v.age += dt;
    v.x += v.dir * vv * dt;
    // 河豚（大尾叶慢摆推进 waveK=0.38）与电鳗（长身慢蛇行 waveK=0.58）各自有独立初始准线，并严格与游速成正比
    v.phase += dt * vv * (v.type === 'boto' ? 0.38 : 0.58);
    if (v.type === 'eel') {
      if (v.zapLife > 0) {
        v.zapLife -= dt;
      } else {
        v.zapT -= dt;
        if (v.zapT <= 0 && v.x > 16 && v.x < W - 46 * d.scale) {
          v.zapLife = 0.42;
          v.zapT = rng.range(9, 15);
        }
      }
    }

    var vw = (v.type === 'boto' ? 42 : 52) * d.scale;
    if ((v.dir > 0 && v.x > W + 8) || (v.dir < 0 && v.x + vw < -8)) {
      vc.active = null;
      vc.wait = rng.range(18, 30);
    }
  }

  /** 绘制电鳗：52×5 无背鳍平滑长身 + 橙红喉部 + 连续长臀鳍推进波纹 + 腮后小胸鳍轻摇，波动频率与游速成正比。 */
  function drawElectricEel(g, v, t) {
    var h = EEL_ROWS.length, w = EEL_ROWS[0].length;
    var zapping = v.zapLife > 0;
    var amp = v.straight ? 0 : 1.75;
    var ep = v.phase || 0;
    for (var col = 0; col < w; col++) {
      var tailFrac = 1 - col / (w - 1);          // 尾端=1，头端=0
      var wave = amp ? Math.round(Math.sin(ep - tailFrac * 5.6 + v.ph) * amp * Math.pow(tailFrac, 0.9)) : 0;
      var sx = Math.round(v.x + (v.dir > 0 ? col : (w - 1 - col)));
      for (var row = 0; row < h; row++) {
        var ch = EEL_ROWS[row].charAt(col);
        if (ch === '.') continue;
        // 招牌连续腹臀鳍（row 4）沿游动反方向从头端向尾端传播推进波纹，频率与游速同步
        var finWave = (amp && row === 4) ? Math.round(Math.sin(ep * 2.1 + col * 0.65 + v.ph) * 0.85) : 0;
        var sy = Math.round(v.baseY + row + wave + finWave);
        g.fillStyle = (zapping && row <= 1 && ((col + Math.floor(t * 30)) & 3) === 0) ? '#a8f8ff' : EEL_PAL[ch];
        g.fillRect(sx, sy, 1, 1);
      }
      if (zapping && ((col * 7 + Math.floor(t * 28)) % 11) === 0) {
        var sy0 = Math.round(v.baseY + wave);
        g.fillStyle = '#e8ffff';
        g.fillRect(sx, sy0 - 1 - (col & 1), 1, 1);
        g.fillStyle = '#5ee8ff';
        g.fillRect(sx + v.dir, sy0 + h + (col & 1), 1, 1);
      }
    }
    // 腮后小圆胸鳍轻摇
    if (!v.straight) {
      var pc = w - 11;
      var pTailFrac = 1 - pc / (w - 1);
      var pWave = Math.round(Math.sin(ep - pTailFrac * 5.6 + v.ph) * amp * Math.pow(pTailFrac, 0.9));
      var px = Math.round(v.x + (v.dir > 0 ? pc : (w - 1 - pc)));
      var py = Math.round(v.baseY + 3 + pWave);
      var fDy = Math.round(Math.sin(ep * 1.7 + v.ph) * 0.9);
      g.fillStyle = '#867960';
      g.fillRect(px - v.dir, py + fDy, 1, 1);
      g.fillRect(px - v.dir * 2, py + fDy, 1, 1);
    }
  }

  function drawVisitor(g, vc, t) {
    var v = vc.active;
    if (!v) return;
    var d = v.depth || Holo.DEPTH_LAYERS[2];
    if (v.type === 'boto') {
      var y = clamp(v.baseY + Math.sin(v.phase * 0.42 + v.ph) * 3.0 * d.scale, 10, 52);
      var fade = Holo.edgeFade(v.x, 42 * d.scale, W, 24);
      Holo.drawScaledLayer(g, v.x, y, 42, 11, 8, d.scale, d.alpha * fade, function (ctx, ox, oy) {
        BOTO_LIVING.draw(ctx, ox, oy, {
          flipX: v.dir < 0,
          phase: v.phase
        });
      });
    } else {
      var efade = Holo.edgeFade(v.x, 52 * d.scale, W, 24);
      Holo.drawScaledLayer(g, v.x, v.baseY, 52, 5, 6, d.scale, d.alpha * efade, function (ctx, ox, oy) {
        drawElectricEel(ctx, {
          x: ox, baseY: oy, dir: v.dir, ph: v.ph, phase: v.phase,
          zapLife: v.zapLife, straight: false
        }, t);
      });
    }
  }

  /* ================================ 登记 ================================ */

  Holo.defineScene({
    id: 'pixel-fish-tank-amazon',
    name: 'Amazon River Tank',
    nameZh: '像素鱼缸 · 亚马逊',
    description: '亚马逊洪泛林生态：断裂枯木与板根、厚落叶层和漂动的浮萍根帘间，巨骨舌鱼慢游换气，红腹食人鱼群巡弋，红尾猫鱼、淡水珍珠魟、孔雀鲈与巨脂鲤按真实体型游弋，宝莲灯鱼群闪烁；浮萍与鱼影投在河床上，偶有粉红河豚或电鳗路过。',
    width: W,
    height: H,
    fps: 30,
    seed: 29,

    create: function (env) {
      var rng = env.rng;
      var farScenery = buildFarScenery();
      var midFarScenery = buildMidFarScenery();
      var ground = buildGround(rng);
      var nearScenery = buildNearScenery();
      var arapaima = makeArapaima(rng, Holo.DEPTH_LAYERS[2]);
      // 各物种独立初始推进准线 waveK（rad/px）：大鱼摆频/游速比更低，小鱼更高
      var KIND_REDTAIL = { sprite: REDTAIL_LIVING, speed: 5.4, w: 40, yMin: 70, yMax: 86, turn: 0.5, waveK: 0.54, barbels: true };
      var KIND_TUCUNARE = {
        sprite: TUCUNARE_LIVING, speed: 8.2, w: 34, yMin: 34, yMax: 58, turn: 0.32, waveK: 0.64,
        burst: { mul: 1.55, hold: 0.55 }
      };
      var KIND_TAMBAQUI = { sprite: TAMBAQUI_LIVING, speed: 5.4, w: 30, yMin: 42, yMax: 66, turn: 0.44, waveK: 0.70 };
      var cruisers = [
        makeCruiser(rng, KIND_REDTAIL, 112, 78, Holo.DEPTH_LAYERS[4]),
        makeCruiser(rng, KIND_TUCUNARE, 84, 46, Holo.DEPTH_LAYERS[3]),
        makeCruiser(rng, KIND_TAMBAQUI, 130, 54, Holo.DEPTH_LAYERS[0])
      ];
      var redtail = cruisers[0], tucunare = cruisers[1], tambaqui = cruisers[2];
      var ray = makeRay(rng, Holo.DEPTH_LAYERS[2]);
      var piranhas = makePiranhaShoal(rng, 6, Holo.DEPTH_LAYERS[3]);
      var tetras = makeTetraSchool(rng, 10, Holo.DEPTH_LAYERS[1]);
      var visitor = makeVisitorCtrl(rng);
      var motes = [], bubbles = [];
      var bubbleT = 0, i, m, b;

      // 顺流轻飘的琥珀色微小碎屑
      for (i = 0; i < 42; i++) {
        motes.push({
          x: rng.range(4, W - 4), y: rng.range(6, H - 14),
          vx: rng.range(0.6, 2.0), vy: rng.range(-0.6, 0.5),
          a: rng.range(0.28, 0.65)
        });
      }

      function update(dt) {
        updateArapaima(arapaima, dt, rng, bubbles);
        updateCruiser(redtail, dt, rng);
        updateCruiser(tucunare, dt, rng);
        updateCruiser(tambaqui, dt, rng);
        updateRay(ray, dt, rng);
        updatePiranhaShoal(piranhas, dt, rng);
        updateTetraSchool(tetras, dt, rng);
        updateVisitor(visitor, dt, rng);
        for (i = 0; i < DUCKWEED.length; i++) updateDuckweed(DUCKWEED[i], dt);

        for (i = 0; i < motes.length; i++) {
          m = motes[i];
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.x > W - 3) { m.x = 3; m.y = rng.range(6, H - 14); }
          if (m.y < 5) m.y = H - 16; else if (m.y > H - 14) m.y = 6;
        }

        bubbleT -= dt;
        if (bubbleT <= 0) {
          bubbleT = rng.range(0.45, 1.1);
          var src = rng.pick([46, 74, 122, 148, 162]);
          bubbles.push({ x: src + rng.range(-4, 4), y: Math.round(surf(src)) - 3, r: rng.int(1, 2), vy: rng.range(11, 17), ph: rng() * TAU });
        }
        for (i = bubbles.length - 1; i >= 0; i--) {
          b = bubbles[i];
          b.y -= b.vy * dt;
          if (b.y <= 3) bubbles.splice(i, 1);
        }
      }

      function drawSchoolAt(g, school, sprite, w, h, ampScale) {
        var d = school.depth;
        var fs = school.fish;
        var minV = 5.5 * d.speed;
        for (var j = 0; j < fs.length; j++) {
          var f = fs[j];
          var fx = f.x - (w * d.scale) * 0.5;
          var fy = f.y - (h * d.scale) * 0.5;
          var fade = Holo.edgeFade(fx, w * d.scale, W, 24);
          var sx = clamp(Math.abs(f.vx) / Math.max(1, minV), 0.2, 1);
          Holo.drawScaledLayer(g, fx, fy, w, h, 3, d.scale, d.alpha * fade, function (ctx, ox, oy) {
            sprite.draw(ctx, ox, oy, {
              flipX: f.vx < 0,
              scaleX: sx,
              phase: f.phase,
              ampScale: ampScale || 1
            });
          });
        }
      }

      function drawDepthLayer(g, z, t) {
        if (visitor.active && visitor.active.depth.z === z) drawVisitor(g, visitor, t);
        if (tetras.depth.z === z) drawSchoolAt(g, tetras, CARDINAL_LIVING, 8, 4, 1);
        if (piranhas.depth.z === z) drawSchoolAt(g, piranhas, PIRANHA_LIVING, 12, 7, piranhas.burst > 0 ? 1.3 : 1);
        if (arapaima.depth.z === z) drawArapaima(g, arapaima, t);
        if (tambaqui.depth.z === z) drawCruiser(g, tambaqui, t);
        if (tucunare.depth.z === z) drawCruiser(g, tucunare, t);
        if (redtail.depth.z === z) drawCruiser(g, redtail, t);
        if (ray.depth.z === z) drawRay(g, ray, t);
      }

      function drawSwordsAt(g, z, t) {
        for (var s = 0; s < SWORDS.length; s++) {
          if (SWORDS[s].z === z) drawSword(g, SWORDS[s], t);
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

        // ---- 图层 0（125m 极远景）：远方枯林剪影 + 远水草 + 125m 生物 ----
        g.drawImage(farScenery, 0, 0);
        drawSwordsAt(g, 0, t);
        drawDepthLayer(g, 0, t);

        // ---- 图层 1（64m 远中景）：远中斜枝卵石 + 64m 水草 + 64m 生物 ----
        g.drawImage(midFarScenery, 0, 0);
        drawSwordsAt(g, 1, t);
        drawDepthLayer(g, 1, t);

        // ---- 图层 2（27m 中景）：主河床沉木板根 + 阴影 + 27m 水草 + 27m 生物 ----
        g.drawImage(ground, 0, 0);
        drawFlotsamShadow(g, t);
        if (arapaima.depth.z >= 2) {
          var af = Holo.edgeFade(arapaima.x, 60 * arapaima.depth.scale, W, 24);
          bedShadow(g, arapaima.x + 30 * arapaima.depth.scale, 16 * arapaima.depth.scale, 0.10 * arapaima.depth.alpha * af, 2);
        }
        if (redtail.depth.z >= 2) {
          var rf = Holo.edgeFade(redtail.x, 40 * redtail.depth.scale, W, 24);
          bedShadow(g, redtail.x + 20 * redtail.depth.scale, 12 * redtail.depth.scale, 0.08 * redtail.depth.alpha * rf, 2);
        }
        if (tucunare.depth.z >= 2) {
          var tf2 = Holo.edgeFade(tucunare.x, 34 * tucunare.depth.scale, W, 24);
          bedShadow(g, tucunare.x + 17 * tucunare.depth.scale, 10 * tucunare.depth.scale, 0.08 * tucunare.depth.alpha * tf2, 2);
        }
        if (tambaqui.depth.z >= 2) {
          var bf2 = Holo.edgeFade(tambaqui.x, 30 * tambaqui.depth.scale, W, 24);
          bedShadow(g, tambaqui.x + 15 * tambaqui.depth.scale, 9 * tambaqui.depth.scale, 0.08 * tambaqui.depth.alpha * bf2, 2);
        }
        if (ray.depth.z >= 2) {
          var ryf = Holo.edgeFade(ray.x, 30 * ray.depth.scale, W, 24);
          bedShadow(g, ray.x + 15 * ray.depth.scale, 10 * ray.depth.scale, 0.15 * ray.depth.alpha * ryf, 1);
        }
        if (piranhas.depth.z >= 2) {
          for (i = 0; i < piranhas.fish.length; i++) {
            var pf2 = Holo.edgeFade(piranhas.fish[i].x - 6 * piranhas.depth.scale, 12 * piranhas.depth.scale, W, 24);
            bedShadow(g, piranhas.fish[i].x, 4 * piranhas.depth.scale, 0.05 * piranhas.depth.alpha * pf2, 1);
          }
        }
        if (visitor.active && visitor.active.depth.z >= 2) {
          var vis = visitor.active;
          var vw2 = (vis.type === 'boto' ? 42 : 52) * vis.depth.scale;
          var vf2 = Holo.edgeFade(vis.x, vw2, W, 24);
          bedShadow(g, vis.x + vw2 * 0.5, 12 * vis.depth.scale, 0.06 * vis.depth.alpha * vf2, 1);
        }
        drawSwordsAt(g, 2, t);
        drawDepthLayer(g, 2, t);

        // ---- 图层 3（8m 近中景）：漂动浮萍叶垫与垂根帘 + 8m 水草 + 8m 生物 ----
        drawFlotsam(g, t);
        for (i = 0; i < DUCKWEED.length; i++) drawDuckweed(g, DUCKWEED[i]);
        drawSwordsAt(g, 3, t);
        drawDepthLayer(g, 3, t);

        // ---- 图层 4（1m 贴近前景）：1m 生物 + 近景气泡 + 近景枯枝梢与大叶皇冠草 ----
        drawDepthLayer(g, 4, t);
        for (i = 0; i < bubbles.length; i++) {
          b = bubbles[i];
          BUBBLE[b.r - 1].draw(g, b.x + Math.sin(t * 4.5 + b.ph) * 1.1, b.y);
        }
        g.drawImage(nearScenery, 0, 0);
        drawSwordsAt(g, 4, t);
      }

      // 盲测标本：把每个物种按场景里同样的画法单独画在透明画布上（头朝右），
      // 供 tools/verify/export.html 导出剪影 / 彩色图。shape:false 的小鱼不做剪影验收。
      var specimens = {
        arapaima: { label: '巨骨舌鱼', draw: function (g) { drawArapaima(g, { x: 60, y: 40, dir: 1, phase: 0, turn: 0, bob: 0, straight: true }, 0); } },
        piranha: { label: '红腹食人鱼', shape: false, draw: function (g) { PIRANHA_LIVING.draw(g, 80, 40, { straight: true }); } },
        redtail: { label: '红尾猫鱼', draw: function (g) { drawCruiser(g, { kind: KIND_REDTAIL, x: 60, y: 40, dir: 1, phase: 0, turn: 0, bob: 0, straight: true }, 0); } },
        ray: { label: '淡水珍珠魟', draw: function (g) { drawRay(g, { x: 70, dir: 1, rest: 0, lift: 1.5, phase: 0, straight: true }, 0); } },
        tucunare: { label: '孔雀鲈', draw: function (g) { drawCruiser(g, { kind: KIND_TUCUNARE, x: 60, y: 40, dir: 1, phase: 0, turn: 0, bob: 0, straight: true }, 0); } },
        tambaqui: { label: '巨脂鲤', draw: function (g) { drawCruiser(g, { kind: KIND_TAMBAQUI, x: 60, y: 40, dir: 1, phase: 0, turn: 0, bob: 0, straight: true }, 0); } },
        tetra: { label: '宝莲灯鱼', shape: false, draw: function (g) { CARDINAL_LIVING.draw(g, 80, 40, { straight: true }); } },
        boto: { label: '粉红河豚', draw: function (g) { BOTO_LIVING.draw(g, 60, 40, { straight: true }); } },
        eel: { label: '电鳗', draw: function (g, t) { drawElectricEel(g, { x: 60, dir: 1, baseY: 40, ph: 0, zapLife: 0, straight: true }, t); } }
      };

      return { update: update, draw: draw, specimens: specimens };
    }
  });
})(window.Holo);
