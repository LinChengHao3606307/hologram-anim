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
    w: '#fffaf0',   // 亮白
    C: '#bdf3ff',   // 气泡
    r: '#ff3b3b',   // 海星红
    m: '#ff8a8a'    // 海星斑点
  };

  function sp(rows, pal) { return Holo.makeSprite(rows, pal || P); }

  // 通用尾鳍轻摆帧生成：把最左侧 tailCols 列上下错开 1 像素，省去手写多份字符画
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

  // 绿海龟前鳍划水帧：把下方前鳍行（y >= 11）左右轻摆 1px
  function strokeTurtle(rows, dx) {
    var h = rows.length, w = rows[0].length, out = [], y, x;
    for (y = 0; y < h; y++) {
      if (y < 11) { out.push(rows[y]); continue; }
      var line = '';
      for (x = 0; x < w; x++) {
        var sx = x - dx;
        line += (sx >= 0 && sx < w) ? rows[y].charAt(sx) : '.';
      }
      out.push(line);
    }
    return out;
  }

  // 蝠鲼双翼波动帧：左右翼尖行上下微动 1px
  function flapManta(rows, dy) {
    var h = rows.length, w = rows[0].length, out = [], y, x;
    for (y = 0; y < h; y++) {
      var line = '';
      for (x = 0; x < w; x++) {
        if (y < 9 && (x < 12 || x > 32)) {
          var sy = y - dy;
          line += (sy >= 0 && sy < 10) ? rows[sy].charAt(x) : '.';
        } else {
          line += rows[y].charAt(x);
        }
      }
      out.push(line);
    }
    return out;
  }

  // 小丑鱼（Amphiprion ocellaris，20×13，朝右）：亮橙底 + 三条黑边纯白竖带 + 圆润扇尾 + 1px 眼珠
  var CLOWN_PAL = { a: '#422a1c', b: '#bb6321', c: '#f8640c', d: '#52443c', e: '#e17237', f: '#ff7d14', g: '#f69d5a', h: '#eebca0', i: '#e3d0c9', j: '#f7f3f5', K: '#120e0c' };
  var CLOWN_ROWS = [
    '...........bb.......',
    '......da..bffc......',
    '.....dccejeccccc....',
    '.....bcccjicccceje..',
    '.afc.ecccijjhfciiKc.',
    'dfccjecccijjjhejgbff',
    'dfccjgfccijafeejgffg',
    'dfccjgfffijbfcchgfgg',
    '.afc.efffjjbcccfhh..',
    '.....bfffiiffcfff...',
    '.....dbcf..bfc......',
    '...........bff......',
    '...........da.......'
  ];

  // 蓝吊（Paracanthurus hepatus，24×12，朝右）：较修长椭圆钴蓝身 + 黑色调色板斑 + 鲜黄楔形尾
  var TANG_PAL = { a: '#1e3046', b: '#21406a', c: '#285293', d: '#2762c0', e: '#407dde', f: '#9b8419', g: '#5d91e1', h: '#81a7dd', i: '#9fbce3', j: '#fbd50b', K: '#0d121a' };
  var TANG_ROWS = [
    '........bcccbbbccdc.....',
    '.......bcbaabbbccdddb...',
    'j.....ccaaaabbcddddddc..',
    'jjj..bcaaaaddacdddddKcd.',
    'jjjj.baaaabdcabddddecee.',
    '.jjjjfaaaaaaaabbcdceeeee',
    '.jjjjjbaabbcdddbbbbdeegg',
    '.jjjjhgedddeeeedbbddegh.',
    'jjj..cegeeeeeeegeeeegh..',
    'jj....ceegggggggggghi...',
    '.......cdeggghhhhhii....',
    '........bcddehiccg......'
  ];

  // 黄高鳍刺尾鱼（Zebrasoma flavescens，22×14，朝右）：高帆背臀鳍 + 尖突吻部 + 尾柄白刺
  var YTANG_PAL = { a: '#eab90f', b: '#f7cc19', c: '#f9ce0b', d: '#fdd926', e: '#fcdf3e', f: '#fee65c', g: '#f7e492', h: '#feef7a', K: '#1a1608', W: '#fffef2' };
  var YTANG_ROWS = [
    '.......dccccccc.......',
    '......eddbbcccccc.....',
    '.....fedbccbdddbcc....',
    '....hfebabbbbdddedc...',
    'he..hfbaaaacbdddbdKc..',
    'hedb.daaaaacbbdddccdd.',
    'fecbWbbbaaaabdeedbddc.',
    'febdeddddbbdeddbdbdddd',
    'febb.ffededeeedbabedef',
    'he..hfdeeeeeefedeeefg.',
    '.....fedeefffffeeddf..',
    '......edbeffhghfddd...',
    '.......dccdeffecb.....',
    '.......dccb..fd.......'
  ];

  // 青魔鱼（Chromis viridis，11×6 群游小鱼）：清透淡薄荷青体侧 + 珠白银腹 + 尖背鳍 + 深叉燕尾
  var CHROMIS_PAL = { d: '#35a8a0', c: '#66dfd4', m: '#9cf4ec', s: '#d8f8f6', w: '#f0ffff', k: '#16242a' };
  var CHROMIS_A = [
    '....ddd....',
    'm..dmmmd...',
    '.cmMMMMmkm.',
    '.cmmssssmwm',
    'm..cssss...',
    '....cc.....'
  ].map(function (r) { return r.replace(/M/g, 'm'); });
  var CHROMIS_B = [
    '....ddd....',
    '.m.dmmmd...',
    'c.mMMMMmkm.',
    '.cmmssssmwm',
    '.m.cssss...',
    '....cc.....'
  ].map(function (r) { return r.replace(/M/g, 'm'); });

  // ---- 迁移保留的 4 种常驻 NPC ----

  // 神仙鱼（Pterophyllum scalare，26×22，朝右）：高挑菱形 + 极长背臀鳍丝 + 黑色竖纹
  var ANGEL_PAL = { a: '#20242c', b: '#363b44', c: '#6f6d6a', d: '#86817d', e: '#9d9794', f: '#b5afac', g: '#c7c0bb', h: '#d1ccc9', i: '#e0e6ee', j: '#f5f8fc', K: '#101216' };
  var ANGEL_ROWS = [
    '....hhggfg................',
    '.......hhfefg.............',
    '..........eccfgh..........',
    '...........hebdhii........',
    '...........jjfachhgh......',
    '...........jjhaciicde.....',
    '..........jjjebeiiceffc...',
    '...iiig...jjjccgiiceghdd..',
    '.....jifd..jgdbgiidfhgeKe.',
    '.....jjieeghedbfggcfffecfe',
    '.....jjihgeiedaffgcffhfggg',
    '.....jjihggheebgggceffggg.',
    '.....jjiff.jffbgggcfggfg..',
    '.....jiff..jihbhhhcggih...',
    '....iih....jjhbhhhchhh....',
    '...hh......jjfbhhh.ji.....',
    '...........jgcdh..jii.....',
    '...........idcd...jj......',
    '..........feee...j.j......',
    '.........eef..............',
    '.......eee................',
    '.....g....................'
  ];

  // 七彩神仙（Symphysodon，21×19，朝右）：圆盘高体 + 亮橙红体底 + 电光松石蓝横纹 + 红眼
  var DISCUS_PAL = { a: '#a3472d', b: '#d34b14', c: '#ad6652', d: '#db6021', e: '#c8663d', f: '#28e4ff', g: '#bf8167', h: '#e07e32', i: '#df8748', j: '#e7a960', k: '#f4d1a2', l: '#f6e4cb', T: '#18b8d8', K: '#1e0808', R: '#ff2418' };
  var DISCUS_ROWS = [
    '........bbeeb........',
    '......bbaTTTffe......',
    '.....dbaaTfTTgTT.....',
    '....hdbfTfefgfgTT....',
    '...kjdfefefefeffTa...',
    '...ljdeeeeddeegffTa..',
    'lk..khbebbbbbdefffT..',
    'lkjhkhebbbbdddddgfRa.',
    'lkjhhddddeddhhhhgaKR.',
    'ljjjiiheeeehhhhieTahb',
    'lkjiihhiihihihiigggij',
    'lkihjhhhiiiiiieigggj.',
    'lkjkjdiihiiiiihhhjj..',
    '...kideiiiiiihdhhjh..',
    '...jiecfgfgfifdiji...',
    '....iTTTfgfgfgig.....',
    '.....eTTfffff.ee.....',
    '.....eTTfffTe.d......',
    '.......eTTe..........'
  ];

  // 红绿灯鱼（Paracheirodon innesi，12×5 群游 NPC）：暗橄榄背 + 鲜亮电光青上带 + 大片鲜红后半腹 + 银灰前胸
  var NEON_PAL = { g: '#4b6862', C: '#00e8ff', r: '#ff2034', R: '#ff1426', s: '#c0d4e0', t: '#8aa4b0', k: '#12161e' };
  var NEON_A = [
    '....ggggg...',
    't..CCCCCCkC.',
    '.tRRRRRRssC.',
    't..rrrrrr...',
    '....rrr.....'
  ];
  var NEON_B = [
    '....ggggg...',
    '.t.CCCCCCkC.',
    't.RRRRRRssC.',
    '.t.rrrrrr...',
    '....rrr.....'
  ];

  // 花椒鼠鱼（Corydoras paleatus，15×7 底栖 NPC）：高拱背 + 挺立三角背鳍 + 1px 下垂口须
  var CORY_PAL = { a: '#3b3328', b: '#5e5242', c: '#8d8073', d: '#9f8f7f', e: '#aa9f8e', f: '#bba995', g: '#b6afa3', h: '#c9c0ac', i: '#cec9bd', j: '#e4e5e0', K: '#141210' };
  var CORY_ROWS = [
    '.......ig......',
    '.......igb.....',
    'ebb.hbabaaaaa..',
    '.geccccbbabbKa.',
    '.dedgfeeedddcdb',
    'eb..jifihfdg..d',
    '.......ji......'
  ];

  // ---- 稀客精灵 ----

  // 绿海龟（Chelonia mydas，36×19，朝右）：圆拱翡翠橄榄龟甲 + 长桨状前鳍 3 帧划水
  var TURTLE_PAL = { a: '#36522e', b: '#456639', c: '#567a44', d: '#6f8748', e: '#658052', f: '#869e5c', g: '#a0b26a', h: '#bcc482', i: '#d4d6a4', j: '#e8e6c2', K: '#121810' };
  var TURTLE_ROWS = [
    '..............abcbaaccaba...........',
    '..........abbbbbabbaaabaaaa.........',
    '........abbbaccbabccaacbbaaa...cbb..',
    '.....abcbbcaacbbabcbbcccbbcaceccfKgf',
    '...cbabcbccbcecccedcccbbadfdfggffeeh',
    '...febbabccececeeddcccbdgffgghihhhhi',
    '...bceebbbbccdccebccccfgfddgijjjjii.',
    '.ceeeghgfebbbbcbcbccdghhgediiihi....',
    'ebcefhhgfffdffffffgghhiiffee........',
    'eeefgg....ddddfffggghiigeeec........',
    'gegg...........dddddff.eeeed........',
    '.......................eeefd........',
    '.......................eeeff........',
    '......................feeff.........',
    '......................eeeff.........',
    '.....................feeff..........',
    '.....................eeff...........',
    '....................fefg............',
    '....................fg..............'
  ];

  // 双吻前口蝠鲼（Mobula birostris，44×27，朝右）：舒展大三角翼 + 前伸头鳍 + 洁白腹面 + 细长鞭尾
  var MANTA_PAL = { a: '#254366', b: '#355a82', c: '#487099', d: '#5e86ad', e: '#778ba4', f: '#b0bbcb', g: '#d2d8e1', h: '#e3e8f0', i: '#eff2f8', j: '#fdfdff', K: '#122030' };
  var MANTA_ROWS = [
    'bab.........................................',
    'bbaa........................................',
    '.cbaaa.....................................a',
    '..cbbaa...................................aa',
    '...cbbaab................................baa',
    '....cbbaab..............................baaa',
    '....ccbbaaab...................eb......bbaa.',
    '.....ccbbaaabc................fe......bdaaa.',
    '......ccbbbaabc............adfg.....bbbdaa..',
    '......ccccbbbbbddb......baafhhcbabKbbeedac..',
    '.......dcddcccccefecaaaaaaagiihgffefifcac...',
    '........dddeeeeefhjjfeedacejjjjjjjjgcabc....',
    '.........deffghijjjjjjjhegjjghjjjjjdcdd.....',
    '.........efghjjjjjjjjihigijghjjihggfg.......',
    '..........fhijjjjjjjihhhjhiijjjjigfg........',
    '...........hijjjjjjjihijijjjjjjiggg.........',
    '...........giiijjjjiiijijjjjjihgg...........',
    '............hihhijjijjiijjjiihgg............',
    '.............hhghijjjjjjiihhgg..............',
    '..............eedgijjiiihhhg................',
    '..............badfhgefhh....................',
    '..............bbcbcbcb......................',
    '.............cb...c.b.......................',
    '............bc..............................',
    '..........cb................................',
    '........cc..................................',
    '.dcccccc....................................'
  ];

  // 锤头鲨（Sphyrna mokarran，54 × 17，朝右）：
  // 标志性斜侧视 T 形双翼锤头（上下两端眼柄与黑眼清晰可见）+ 高耸镰刀状第一背鳍 + 修长歪尾与长胸鳍
  var HAMMER_PAL = {
    a: '#38495c', b: '#4c6278', c: '#637c96', d: '#7d98b3',
    e: '#9eb6cc', f: '#c4d6e6', g: '#263442', w: '#e8f2fa',
    K: '#101620', W: '#ffffff'
  };
  var HAMMER_ROWS = [
    '...........................bb.........................',
    'bb........................bcbc........................',
    '.bbc.....................bbccd........................',
    '..bbcd..................bbbccd.................bbWK...',
    '...bbcd................bbbccdd................bccdeW..',
    '....bbcd.....bc.......bbbbccdd...............bbccdeef.',
    '.....bbcd...bbcd....aabbbbcccddaaa..........abccdddeef',
    '......bbcd..bbccdaaabbbbbccccdddddddbaaaaaabbcccdddeef',
    '.......bbcdbbcccddbbbbcccccdddddeeeeeeeeeedddddeeeefff',
    '.......bcccdccccdddccccdddeeeeeeffffffffffffeefffffww.',
    '......bccc...bccdddddeeeffffffwwwwwwwwwwfffffggggcd...',
    '.....bccc.....bbcd..effffffffwwwwwwffeedddccbb.bccdd..',
    '....bccc......bb.....bccc..ddeeeeef..ddccbb.....ccdWK.',
    '...bcc.....................bbccdd....ccbb........ccde.',
    '..bb........................bbccdd....................',
    '.............................bbccd....................',
    '..............................bb......................'
  ];

  var HAMMER_LIVING = Holo.makeLivingSprite(HAMMER_ROWS, HAMMER_PAL, {
    tail: { cols: 16, amp: 2.3, waveLen: 2.5, power: 1.35, swayX: 0.85 },
    dorsal: { x0: 13, x1: 32, yMax: 5, amp: 1.0, freq: 1.3, step: 0.22, swayX: 1.1 },
    anal: { x0: 13, x1: 18, yMin: 11, amp: 0.8, freq: 1.3, step: 0.25 },
    pectoral: { x0: 27, x1: 36, y0: 12, y1: 16, dx: 2.4, dy: 1.3, freq: 1.25, phaseOff: 0.65 }
  });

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
    // 珊瑚礁原住民（尾鳍摆波 + 背鳍/臀鳍起伏 + 胸鳍划水；盲测传 straight:true 零退化）
    tang: {
      sprite: Holo.makeLivingSprite(TANG_ROWS, TANG_PAL, {
        tail: { cols: 7, amp: 1.85, waveLen: 2.2, power: 1.25, swayX: 0.7 },
        dorsal: { x0: 7, x1: 19, yMax: 1, amp: 0.95, freq: 1.6, step: 0.24, swayX: 0.8 },
        anal: { x0: 7, x1: 19, yMin: 10, amp: 0.95, freq: 1.6, step: 0.24, swayX: 0.8 },
        pecFin: { x: 15, y: 7, len: 3, color: '#5d91e1', shade: '#21406a', hi: '#fbd50b', freq: 2.0, baseAngle: 2.45, sweep: 0.78 }
      }),
      speed: 13.8, turn: 0.28, yMin: 10, yMax: 46, bob: 0.9, waveK: 0.62
    },
    ytang: {
      sprite: Holo.makeLivingSprite(YTANG_ROWS, YTANG_PAL, {
        tail: { cols: 6, amp: 1.7, waveLen: 2.1, power: 1.25, swayX: 0.65 },
        dorsal: { x0: 4, x1: 17, yMax: 2, amp: 1.05, freq: 1.55, step: 0.24, swayX: 1.0 },
        anal: { x0: 5, x1: 16, yMin: 11, amp: 1.05, freq: 1.55, step: 0.24, swayX: 1.0 },
        pecFin: { x: 14, y: 8, len: 3, color: '#fdd926', shade: '#eab90f', hi: '#fffef2', freq: 1.95, baseAngle: 2.45, sweep: 0.78 }
      }),
      speed: 9.8, turn: 0.30, yMin: 18, yMax: 54, bob: 0.9, waveK: 0.74
    },
    clown: {
      sprite: Holo.makeLivingSprite(CLOWN_ROWS, CLOWN_PAL, {
        tail: { cols: 5, amp: 1.7, waveLen: 2.1, power: 1.2, swayX: 0.65 },
        dorsal: { x0: 5, x1: 15, yMax: 2, amp: 1.0, freq: 1.7, step: 0.25, swayX: 0.9 },
        anal: { x0: 5, x1: 15, yMin: 10, amp: 1.0, freq: 1.7, step: 0.25, swayX: 0.9 },
        pecFin: { x: 13, y: 7, len: 3, color: '#ff7d14', shade: '#422a1c', hi: '#f7f3f5', freq: 2.0, baseAngle: 2.5, sweep: 0.82 }
      }),
      speed: 6.8, turn: 0.28, yMin: 60, yMax: 76, bob: 1.0, waveK: 1.15
    },
    chromis: {
      sprite: Holo.makeLivingSprite(CHROMIS_A, CHROMIS_PAL, {
        tail: { cols: 4, amp: 1.05, waveLen: 1.6, power: 1.15 },
        dorsal: { x0: 4, x1: 7, yMax: 0, amp: 0.75, freq: 1.75, step: 0.35 },
        anal: { x0: 4, x1: 6, yMin: 5, amp: 0.75, freq: 1.75, step: 0.35 },
        pecFin: { x: 7, y: 3, len: 2, color: '#9cf4ec', shade: '#35a8a0', hi: '#f0ffff', freq: 2.1, baseAngle: 2.4, sweep: 0.78 }
      })
    },
    // 迁移来的常驻 NPC
    angel: {
      sprite: Holo.makeLivingSprite(ANGEL_ROWS, ANGEL_PAL, {
        tail: { cols: 10, amp: 1.55, waveLen: 2.2, power: 1.3, swayX: 0.7 },
        dorsal: { x0: 4, x1: 18, yMax: 5, amp: 1.1, freq: 1.3, step: 0.2, swayX: 1.8 },
        anal: { x0: 3, x1: 20, yMin: 15, amp: 1.1, freq: 1.3, step: 0.2, swayX: 1.9 },
        pecFin: { x: 18, y: 12, len: 3, color: '#d1ccc9', shade: '#86817d', hi: '#f5f8fc', freq: 1.6, baseAngle: 2.5, sweep: 0.72 }
      }),
      speed: 5.0, turn: 0.42, yMin: 8, yMax: 40, bob: 0.7, waveK: 0.72
    },
    discus: {
      sprite: Holo.makeLivingSprite(DISCUS_ROWS, DISCUS_PAL, {
        tail: { cols: 5, amp: 1.6, waveLen: 2.1, power: 1.25, swayX: 0.6 },
        dorsal: { x0: 4, x1: 16, yMax: 3, amp: 1.0, freq: 1.4, step: 0.24, swayX: 1.0 },
        anal: { x0: 4, x1: 16, yMin: 15, amp: 1.0, freq: 1.4, step: 0.24, swayX: 1.0 },
        pecFin: { x: 13, y: 10, len: 3, color: '#28e4ff', shade: '#18b8d8', hi: '#f6e4cb', freq: 1.7, baseAngle: 2.5, sweep: 0.74 }
      }),
      speed: 5.8, turn: 0.38, yMin: 34, yMax: 58, bob: 0.75, waveK: 0.76
    },
    neon: {
      sprite: Holo.makeLivingSprite(NEON_A, NEON_PAL, {
        tail: { cols: 4, amp: 1.0, waveLen: 1.5, power: 1.1 },
        dorsal: { x0: 4, x1: 8, yMax: 0, amp: 0.7, freq: 1.85, step: 0.35 },
        anal: { x0: 4, x1: 6, yMin: 4, amp: 0.7, freq: 1.85, step: 0.35 },
        pecFin: { x: 8, y: 2, len: 2, color: '#c0d4e0', shade: '#4b6862', hi: '#00e8ff', freq: 2.2, baseAngle: 2.45, sweep: 0.78 }
      })
    },
    cory: {
      sprite: Holo.makeLivingSprite(CORY_ROWS, CORY_PAL, {
        tail: { cols: 5, amp: 1.25, waveLen: 1.8, power: 1.2 },
        dorsal: { x0: 6, x1: 10, yMax: 1, amp: 0.9, freq: 1.75, step: 0.3, swayX: 0.9 },
        pecFin: { x: 9, y: 5, len: 3, color: '#bba995', shade: '#5e5242', hi: '#e4e5e0', freq: 2.1, baseAngle: 2.55, sweep: 0.75 },
        // 吻端口须抖动探沙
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

  // 稀客：绿海龟 8 字形前桨划水 + 后舵鳍配合；蝠鲼大翼从翼根到翼尖行波振翅 + 鞭尾轻摇
  var VISITOR_KINDS = [
    {
      name: 'turtle',
      sprite: Holo.makeLivingSprite(TURTLE_ROWS, TURTLE_PAL, {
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
      sprite: Holo.makeLivingSprite(MANTA_ROWS, MANTA_PAL, {
        transform: function (x, y, phase, ampScale) {
          if (x < 16 && y < 14) {
            var lwf = (16 - x) / 16;
            var lp = phase - lwf * 1.45;
            return [
              Math.round(Math.cos(lp) * 1.2 * ampScale * lwf),
              Math.round(Math.sin(lp) * 4.6 * ampScale * Math.pow(lwf, 1.15))
            ];
          }
          if (x > 28 && y < 13) {
            var rwf = (x - 28) / 15;
            var rp = phase - rwf * 1.45;
            return [
              Math.round(-Math.cos(rp) * 1.2 * ampScale * rwf),
              Math.round(Math.sin(rp) * 4.6 * ampScale * Math.pow(rwf, 1.15))
            ];
          }
          if (y >= 21) {
            var tf = (y - 20) / 6;
            var tp = phase * 1.25 - tf * 2.8;
            return [
              Math.round(Math.sin(tp) * 2.2 * ampScale * tf),
              Math.round(Math.cos(tp) * 1.2 * ampScale * tf)
            ];
          }
          return null;
        }
      }),
      speed: 8.4,
      waveK: 0.22,
      bobAmp: 2.6,
      yMin: 6,
      yMax: 30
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

  /** 柳珊瑚（海扇）：一面网状小扇子，支持紫/玫红/金橙多种配色。 */
  function fanCoral(g, cx, by, pal) {
    pal = pal || ['#7c3aed', '#a855f7', '#e3b8ff'];
    for (var j = 0; j < 14; j++) {
      var half = Math.round(j * 0.7);
      for (var i = -half; i <= half; i++) {
        if ((i + j) % 2 !== 0 && Math.abs(i) !== half && i !== 0) continue;
        g.fillStyle = j > 11 ? pal[2] : ((i + j) % 4 === 0 ? pal[1] : pal[0]);
        g.fillRect(cx + i, by - j, 1, 1);
      }
    }
  }

  /** 桌形珊瑚（Acropora）：粗短基柱托起宽阔层叠珊瑚盘，顶缘水螅体明亮。 */
  function tableCoral(g, cx, by, halfW, stemH, pal) {
    // 珊瑚茎柱
    for (var j = 0; j < stemH; j++) {
      var sw = j < 2 ? 3 : 2;
      g.fillStyle = j < 2 ? pal[0] : pal[1];
      g.fillRect(cx - (sw >> 1), by - j, sw, 1);
    }
    // 顶部平展盘面（带微小锯齿边缘）
    var topY = by - stemH;
    for (var dx = -halfW; dx <= halfW; dx++) {
      var edge = Math.abs(dx) / halfW;
      var thick = edge > 0.82 ? 1 : (edge > 0.45 ? 2 : 3);
      for (var dy = 0; dy < thick; dy++) {
        g.fillStyle = dy === 0 ? pal[2] : (dy === 1 ? pal[1] : pal[0]);
        g.fillRect(cx + dx, topY + dy, 1, 1);
      }
    }
  }

  /** 砗磲贝（Tridacna）：浅海沙床上的小贝壳与电光蓝外套膜唇缘。 */
  function giantClam(g, cx, by) {
    g.fillStyle = '#5c4e66';
    g.fillRect(cx - 3, by - 1, 7, 2);
    g.fillStyle = '#8f7d9c';
    g.fillRect(cx - 2, by - 2, 5, 1);
    g.fillStyle = '#18d4ff';
    g.fillRect(cx - 2, by - 3, 5, 1);
    g.fillStyle = '#a8f8ff';
    g.fillRect(cx - 1, by - 3, 1, 1);
    g.fillRect(cx + 1, by - 3, 1, 1);
  }

  /** 125m 极远景（z=0）：远处珊瑚礁群山脊与多簇朦胧珊瑚剪影。 */
  function buildFarReef() {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.globalAlpha = 0.34;
    // 远景淡青紫礁脊
    for (var x = 8; x < W - 8; x++) {
      var ridgeY = Math.round(85 - Math.sin(x * 0.055) * 4 - Math.cos(x * 0.13) * 2.5);
      g.fillStyle = '#3b4a66';
      g.fillRect(x, ridgeY, 1, 2);
      g.fillStyle = '#232d42';
      g.fillRect(x, ridgeY + 2, 1, Math.max(1, 98 - ridgeY));
    }
    staghorn(g, 38, 86, ['#2b465c', '#456b87', '#719ab8']);
    staghorn(g, 68, 85, ['#3a2d54', '#58447a', '#8570ad']);
    tableCoral(g, 96, 86, 11, 5, ['#263e52', '#3d617d', '#6893b3']);
    staghorn(g, 126, 84, ['#2b465c', '#456b87', '#719ab8']);
    staghorn(g, 160, 86, ['#472d4d', '#6d4475', '#9e70a8']);
    g.globalAlpha = 1;
    return cv;
  }

  /** 64m 远中景（z=1）：远中景礁石、双色海扇、桌形珊瑚、脑珊瑚与管海绵。 */
  function buildMidFarReef(rng) {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.globalAlpha = 0.52;
    rock(g, rng, 54, 7, 16);
    rock(g, rng, 82, 8, 18);
    rock(g, rng, 114, 7, 16);
    rock(g, rng, 142, 8, 18);
    fanCoral(g, 52, Math.round(surf(52)) - 7, ['#9c2254', '#d9487f', '#ff9ec2']);
    tubeSponge(g, 67, Math.round(surf(67)) - 4, 10, 3, ['#4d2075', '#8c4cd4', '#cfa8ff']);
    fanCoral(g, 82, Math.round(surf(82)) - 8);
    brainCoral(g, 96, Math.round(surf(96)) - 4, 4, ['#8c5b14', '#d49a2a', '#ffe08a']);
    staghorn(g, 114, Math.round(surf(114)) - 6, ['#8c3718', '#c75a26', '#eba065']);
    tableCoral(g, 142, Math.round(surf(142)) - 7, 10, 5, ['#18686e', '#2ca8ad', '#7ff0eb']);
    g.globalAlpha = 1;
    return cv;
  }

  /** 8m 近中景（z=3）：中前层丰茂的桌形珊瑚、青绿鹿角珊瑚与红海扇。 */
  function buildMidNearReef(rng) {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.globalAlpha = 0.90;
    tableCoral(g, 36, Math.round(surf(36)) - 6, 9, 4, ['#a8265c', '#eb5790', '#ffc4db']);
    brainCoral(g, 76, Math.round(surf(76)) - 1, 4, ['#1c7848', '#42c97a', '#b8ffd2']);
    fanCoral(g, 130, Math.round(surf(130)) - 5, ['#a81d48', '#f24b78', '#ffb8cb']);
    staghorn(g, 164, Math.round(surf(164)) - 6, ['#127a78', '#2fd4c6', '#b8fff5']);
    g.globalAlpha = 1;
    return cv;
  }

  /** 1m 近景（z=4）：左右底角贴近镜头的鲜明前景珊瑚丛、脑珊瑚与金管海绵。 */
  function buildNearReef(rng) {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    rock(g, rng, 10, 9, 22);
    rock(g, rng, 182, 9, 22);
    staghorn(g, 11, Math.round(surf(11)) - 7, ['#b81d62', '#ff599e', '#ffd4e7']);
    brainCoral(g, 22, Math.round(surf(22)) - 2, 4, ['#9e1c6b', '#eb52a8', '#ffc2e6']);
    tubeSponge(g, 170, Math.round(surf(170)) - 3, 11, 3, ['#9e630c', '#f0aa24', '#fff0a6']);
    tubeSponge(g, 174, Math.round(surf(174)) - 3, 8, 3, ['#9e630c', '#f0aa24', '#fff0a6']);
    staghorn(g, 181, Math.round(surf(181)) - 7, ['#c94f0c', '#ff9633', '#ffe6ad']);
    return cv;
  }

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

  /** 27m 主景（z=2）：沙洲、主礁岩与繁茂多元珊瑚群只画一次。 */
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
    tubeSponge(g, 40, Math.round(surf(40)) - 9, 9, 3, ['#995e0a', '#eba624', '#fff0a6']);
    staghorn(g, 28, Math.round(surf(28)) - 10, ['#b51b5a', '#ff4f94', '#ffc7df']);
    staghorn(g, 71, Math.round(surf(71)) - 4, ['#117373', '#2cc4ba', '#a8fff2']);
    brainCoral(g, 62, Math.round(surf(62)) - 1, 5, ['#9e5b08', '#f5b82e', '#fff0a6']);
    giantClam(g, 85, Math.round(surf(85)));
    tableCoral(g, 117, Math.round(surf(117)) - 3, 10, 5, ['#ba4e12', '#ff8c38', '#ffe3a8']);
    fanCoral(g, 124, Math.round(surf(124)) - 5, ['#9e1c4a', '#e8487c', '#ffb5ce']);
    tubeSponge(g, 136, Math.round(surf(136)) - 3, 13, 4, ['#5b2185', '#b15cf0', '#ead0ff']);
    tubeSponge(g, 143, Math.round(surf(143)) - 4, 9, 3, ['#5b2185', '#b15cf0', '#ead0ff']);
    staghorn(g, 156, Math.round(surf(156)) - 9, ['#c44d0e', '#ff8c2e', '#ffe0a3']);
    brainCoral(g, 162, Math.round(surf(162)) - 1, 4, ['#1d7845', '#42cf7a', '#baffd4']);
    STARFISH.draw(g, 126, Math.round(surf(126)) - 2);
    STARFISH.draw(g, 78, Math.round(surf(78)) - 1);
    return cv;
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

  function drawVisitor(g, vc) {
    var v = vc.active;
    if (!v) return;
    var k = v.kind;
    var d = v.depth || Holo.DEPTH_LAYERS[2];
    var y = clamp(v.baseY + Math.sin(v.phase * 0.48 + v.ph) * k.bobAmp * d.scale + v.age * v.slope * d.speed, 4, 48);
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

    create: function (env) {
      var rng = env.rng;
      var farReef = buildFarReef();
      var midFarReef = buildMidFarReef(rng);
      var ground = buildGround(rng);
      var midNearReef = buildMidNearReef(rng);
      var nearReef = buildNearReef(rng);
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
        if (visitor.active && visitor.active.depth.z === z) drawVisitor(g, visitor);
        if (chromisSchool.depth.z === z) drawSchoolSprites(g, chromisSchool, KINDS.chromis.sprite, 11, 6);
        if (neonSchool.depth.z === z) drawSchoolSprites(g, neonSchool, KINDS.neon.sprite, 12, 5);
        var layerBig = [];
        for (var j = 0; j < big.length; j++) if (big[j].depth.z === z) layerBig.push(big[j]);
        layerBig.sort(function (p, q) { return p.y - q.y; });
        for (j = 0; j < layerBig.length; j++) drawFish(g, layerBig[j], t);
        for (j = 0; j < cories.length; j++) if (cories[j].depth.z === z) drawCoryAt(g, cories[j], j, t);
      }

      function draw(g, t) {
        for (i = 0; i < motes.length; i++) {
          m = motes[i];
          g.globalAlpha = m.a;
          g.fillStyle = '#5ee8ff';
          g.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
        }
        g.globalAlpha = 1;

        // ---- 图层 0（125m 极远景）：远方珊瑚礁剪影 + 远海草 + 125m 生物 ----
        g.drawImage(farReef, 0, 0);
        drawKelpAt(g, 0, t);
        drawDepthLayer(g, 0, t);

        // ---- 图层 1（64m 远中景）：远中礁石、海扇、桌形珊瑚 + 64m 海草 + 64m 生物 ----
        g.drawImage(midFarReef, 0, 0);
        drawKelpAt(g, 1, t);
        drawDepthLayer(g, 1, t);

        // ---- 图层 2（27m 中景）：主沙洲礁岩与繁茂珊瑚群 + 右侧粉海葵 + 27m 生物 ----
        g.drawImage(ground, 0, 0);
        drawAnemone(g, ANEMONES[1], t, 'back');
        drawAnemone(g, ANEMONES[1], t, 'front');
        drawDepthLayer(g, 2, t);

        // ---- 图层 3（8m 近中景）：8m 珊瑚群 + 橘色小海葵 + 中央大海葵后排触手 + 8m 海草 + 8m 生物 + 海葵前排触手 ----
        g.drawImage(midNearReef, 0, 0);
        drawAnemone(g, ANEMONES[2], t, 'back');
        drawAnemone(g, ANEMONES[2], t, 'front');
        drawAnemone(g, ANEMONES[0], t, 'back');
        drawKelpAt(g, 3, t);
        drawDepthLayer(g, 3, t);
        drawAnemone(g, ANEMONES[0], t, 'front');

        // ---- 图层 4（1m 贴近前景）：1m 生物 + 近景气泡 + 贴屏珊瑚枝与前景海草 ----
        drawDepthLayer(g, 4, t);
        for (i = 0; i < bubbles.length; i++) {
          b = bubbles[i];
          BUBBLE[b.r - 1].draw(g, b.x + Math.sin(t * 5.2 + b.ph) * 1.4 - b.r / 2, b.y - b.r / 2);
        }
        for (i = 0; i < pops.length; i++) POP.draw(g, pops[i].x - 1, pops[i].y - 1);
        g.drawImage(nearReef, 0, 0);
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
        turtle:     { label: '绿海龟', draw: function (g) { VISITOR_KINDS[0].sprite.draw(g, 70, 40, { straight: true }); } },
        manta:      { label: '蝠鲼', draw: function (g) { VISITOR_KINDS[1].sprite.draw(g, 70, 40, { straight: true }); } }
      };

      return { update: update, draw: draw, specimens: specimens };
    }
  });
})(window.Holo);
