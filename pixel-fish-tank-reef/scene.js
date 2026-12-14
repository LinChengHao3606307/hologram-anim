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

  // 浅海潜水员（Scuba Diver，44 × 14，朝右水平潜泳）：
  // 躯干/氧气瓶/头镜/持灯前臂与前后两条腿分层绘制，使双腿与亮黄脚蹼能够真正沿中线上下交错剪刀打水！
  var DIVER_PAL = {
    d: '#283952', s: '#3c5478', l: '#6788b5', b: '#2488db', c: '#48ecff',
    y: '#ffd238', Y: '#fff3a0', o: '#c98212',
    m: '#d8e8f5', g: '#48e8ff', G: '#f0ffff',
    k: '#f4be96', h: '#c98b66', r: '#ff6a2b'
  };
  var DIVER_BODY_ROWS = [
    '..............................dd............',
    '...................oYYYYYYYYYmm.d...........',
    '..................yyydyyyydyyym..d.ssss.....',
    '..................yyydyyyydyyym...ssllls....',
    '..................ooodyyyyroood..ddssGGGg...',
    '.................sllllbbbbbbllssssskkgggG...',
    '................ssllbbccccccccbbbsskkgggd...',
    '................sssmmsssssssssssssskkhrmm...',
    '.................ssmmddssssssssssdd.kkhrm...',
    '......................dddssssssllss.........',
    '.........................ddssllss...........',
    '............................ddssllkk.mmG....',
    '...............................ddskkmmGG....',
    '..................................dhh.......'
  ];

  // 潜水员躯干与轻稳微调的持灯前臂（双腿由 drawDiverLeg 分前后层独立绘制以实现真实交错遮挡）
  var DIVER_BODY_LIVING = Holo.makeLivingSprite(DIVER_BODY_ROWS, DIVER_PAL, {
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

  /* ============================== 礁岩与多样有机珊瑚 ============================== */

  var SAND = { light: '#c9a86a', mid: '#9c7d48', dark: '#6f5731', deep: '#4a3a20' };
  var REEF = { hi: '#b8a9b8', mid: '#786c7d', lo: '#423a48', moss: '#4d665e' };

  /** 沙面高度：中间高、两端渐低，像一片没入黑水的沙洲。 */
  function surf(x) { return 96 + 0.0016 * (x - CX) * (x - CX); }

  /** 不规则层叠礁岩：每块礁石拥有独特的双峰/台阶轮廓、暗缝与珊瑚藻斑块，绝不重复。 */
  function rock(g, rng, cx, h, w) {
    var base = Math.round(surf(cx)) + 2;
    var lean = rng.range(-0.22, 0.22);
    var skew = rng.range(0.75, 1.3);
    var bumpPos = rng.range(-0.45, 0.45);
    var bumpH = rng.range(0.12, 0.32);
    var ph1 = rng() * TAU, ph2 = rng() * TAU;
    var halfW = Math.max(4, Math.round(w * 0.5));
    for (var dx = -halfW - 2; dx <= halfW + 2; dx++) {
      var u = dx / halfW;
      var us = u < 0 ? u * skew : u / skew;
      if (Math.abs(us) > 1.05) continue;
      var arch = Math.sqrt(Math.max(0, 1 - us * us));
      var lobe = Math.exp(-Math.pow((u - bumpPos) * 2.6, 2)) * bumpH;
      var crag = Math.sin(dx * 0.65 + ph1) * 0.09 + Math.cos(dx * 1.15 + ph2) * 0.05;
      var colH = Math.round(h * Math.max(0, arch * (0.85 + crag) + lobe));
      if (colH <= 0) continue;
      var x = Math.round(cx + dx + lean * (h - colH));
      for (var j = 0; j < colH; j++) {
        var y = base - colH + j;
        var c;
        if (j === 0 || (j === 1 && dx < 0 && rng() < 0.6)) c = REEF.hi;
        else if (j >= colH - 2 || dx > halfW * 0.55) c = REEF.lo;
        else if (((dx * 7 + y * 13) & 15) === 0) c = REEF.lo;
        else if (j < 3 && rng() < 0.14) c = REEF.moss;
        else c = rng() < 0.15 ? REEF.hi : REEF.mid;
        g.fillStyle = c;
        g.fillRect(x, y, 1, 1);
      }
    }
  }

  /** 绘制一段带自然弯曲、由粗到细渐变的珊瑚枝条（避免僵硬直线与统一粗细）。 */
  function drawOrganicLimb(g, x0, y0, x1, y1, bend, r0, r1, pal) {
    var dist = Math.hypot(x1 - x0, y1 - y0);
    var steps = Math.max(6, Math.ceil(dist * 1.6));
    var mx = (x0 + x1) * 0.5 + bend;
    var my = (y0 + y1) * 0.5 - Math.abs(bend) * 0.28;
    for (var s = 0; s <= steps; s++) {
      var t = s / steps, it = 1 - t;
      var x = it * it * x0 + 2 * it * t * mx + t * t * x1;
      var y = it * it * y0 + 2 * it * t * my + t * t * y1;
      var r = Math.max(1, Math.round(r0 + (r1 - r0) * t));
      var ix = Math.round(x - (r - 1) * 0.5);
      var iy = Math.round(y - (r - 1) * 0.5);
      g.fillStyle = t > 0.80 ? pal[2] : (t > 0.34 ? pal[1] : pal[0]);
      g.fillRect(ix, iy, r, r);
      if (r >= 2 && t <= 0.80) {
        g.fillStyle = pal[0];
        g.fillRect(ix + r - 1, iy + r - 1, 1, 1);
      }
    }
  }

  /** 有机随机鹿角珊瑚（Acropora）：每株独立生长出弯曲主干与错落二级分叉，绝无雷同换色。 */
  function branchCoral(g, rng, cx, by, pal, opts) {
    opts = opts || {};
    var h = opts.h || rng.range(14, 22);
    var spread = opts.spread || rng.range(8, 13);
    var nMain = opts.arms || rng.int(3, 5);
    var lean = opts.lean != null ? opts.lean : rng.range(-3.5, 3.5);
    // 粗短基部贴礁附着
    g.fillStyle = pal[0];
    g.fillRect(cx - 2, by - 1, 5, 2);
    for (var a = 0; a < nMain; a++) {
      var frac = nMain === 1 ? 0 : (a / (nMain - 1) * 2 - 1);
      var tx = cx + frac * spread * rng.range(0.75, 1.15) + lean;
      var ty = by - h * (1 - 0.24 * Math.abs(frac)) * rng.range(0.78, 1.08);
      var bend = frac * rng.range(1.2, 3.8) + rng.range(-1.5, 1.5);
      drawOrganicLimb(g, cx + Math.round(frac * 1.5), by, tx, ty, bend, 2, 1, pal);
      // 错落二级小叉（左右不对称）
      var subCount = rng.int(1, 2);
      for (var s = 0; s < subCount; s++) {
        var st = rng.range(0.36, 0.72);
        var sx = cx + (tx - cx) * st + bend * 2 * st * (1 - st);
        var sy = by + (ty - by) * st;
        var side = (s === 0 ? (frac >= 0 ? 1 : -1) : -1) * (rng() < 0.7 ? 1 : -1);
        var ex = sx + side * rng.range(2.5, 6.0);
        var ey = sy - rng.range(3.5, 7.5);
        drawOrganicLimb(g, sx, sy, ex, ey, side * rng.range(0.5, 1.8), 1, 1, pal);
      }
    }
  }

  /** 麋角珊瑚（Elkhorn）：宽扁掌状舒展大叶枝，与细枝鹿角形成强烈剪影对比。 */
  function elkhornCoral(g, rng, cx, by, pal, scale) {
    var sc = scale || 1;
    var lean = rng.range(-3, 3) * sc;
    // 粗壮底座
    drawOrganicLimb(g, cx, by, cx + lean * 0.4, by - 7 * sc, lean * 0.3, 3, 2, pal);
    var paddles = [
      { dx: -11 * sc, dy: -13 * sc, b: -3 * sc },
      { dx: -4 * sc,  dy: -17 * sc, b: -1.5 * sc },
      { dx: 5 * sc,   dy: -16 * sc, b: 2 * sc },
      { dx: 12 * sc,  dy: -11 * sc, b: 3 * sc }
    ];
    for (var i = 0; i < paddles.length; i++) {
      var p = paddles[i];
      var tx = cx + p.dx * rng.range(0.82, 1.16) + lean;
      var ty = by + p.dy * rng.range(0.84, 1.12);
      drawOrganicLimb(g, cx + lean * 0.35, by - 5 * sc, tx, ty, p.b, 2, 2, pal);
      // 宽扁掌缘末端：1~2 个小指尖突起 + 亮边
      g.fillStyle = pal[2];
      g.fillRect(Math.round(tx) - 1, Math.round(ty) - 1, 3, 1);
      g.fillRect(Math.round(tx + (p.dx < 0 ? -2 : 2)), Math.round(ty), 1, 1);
    }
  }

  /** 柱状指形珊瑚（Pillar Coral）：高低错落、略带倾角的圆顶立柱簇，顶缘毛茸亮色。 */
  function pillarCoral(g, rng, cx, by, pal, count) {
    var n = count || rng.int(4, 6);
    for (var i = 0; i < n; i++) {
      var u = (i - (n - 1) * 0.5);
      var px = Math.round(cx + u * rng.range(2.6, 3.4));
      var ph = Math.round((13 - Math.abs(u) * 2.1) * rng.range(0.75, 1.18));
      var pw = rng() < 0.45 ? 3 : 2;
      var tilt = u * rng.range(0.06, 0.16);
      for (var j = 0; j < ph; j++) {
        var x = Math.round(px + tilt * j);
        var y = by - j;
        var w = (j === ph - 1 && pw === 3) ? 2 : pw;
        var ox = (j === ph - 1 && pw === 3) ? 0 : 0;
        for (var k = 0; k < w; k++) {
          var c = j >= ph - 2 ? pal[2] : (k === w - 1 ? pal[0] : pal[1]);
          if (j < ph - 2 && k === 0 && (j & 2)) c = pal[2];
          g.fillStyle = c;
          g.fillRect(x + ox + k, y, 1, 1);
        }
      }
    }
  }

  /** 层叠盘状珊瑚（Foliose / Plate Coral）：2~3 层错位起伏的波浪珊瑚盘，拒绝僵硬 T 字形。 */
  function plateCoral(g, rng, cx, by, halfW, stemH, pal, tiers) {
    var nTiers = tiers || rng.int(2, 3);
    var lean = rng.range(-2.2, 2.2);
    drawOrganicLimb(g, cx, by, cx + lean, by - stemH, lean * 0.5, 3, 2, pal);
    for (var tr = 0; tr < nTiers; tr++) {
      var f = tr / Math.max(1, nTiers - 1);
      var ox = Math.round(cx + lean * (0.4 + 0.6 * f) + (tr % 2 === 0 ? -1 : 1) * rng.range(1, 3.5));
      var oy = Math.round(by - stemH * (0.52 + 0.55 * f) - tr * 2);
      var lw = Math.max(4, Math.round(halfW * (1.05 - tr * 0.22) * rng.range(0.85, 1.12)));
      var rw = Math.max(4, Math.round(halfW * (1.05 - tr * 0.22) * rng.range(0.85, 1.12)));
      var ph = rng() * TAU;
      for (var dx = -lw; dx <= rw; dx++) {
        var edge = dx < 0 ? Math.abs(dx) / lw : dx / rw;
        var waveY = Math.round(Math.sin(dx * 0.48 + ph) * 0.75 + edge * edge * 1.4);
        var thick = edge > 0.78 ? 1 : (edge > 0.42 ? 2 : 3);
        for (var dy = 0; dy < thick; dy++) {
          g.fillStyle = dy === 0 ? pal[2] : (dy === 1 ? pal[1] : pal[0]);
          g.fillRect(ox + dx, oy + waveY + dy, 1, 1);
        }
      }
    }
  }

  /** 扭曲迷宫纹脑珊瑚：不对称椭圆隆起 + 蜿蜒曲折的亮色脑回纹。 */
  function brainCoral(g, rng, cx, by, rx, ry, pal) {
    var ph = rng() * TAU;
    var freqX = rng.range(0.55, 0.85);
    var freqY = rng.range(0.65, 1.05);
    var skew = rng.range(0.82, 1.2);
    for (var dy = -ry; dy <= 0; dy++) {
      for (var dx = -rx - 1; dx <= rx + 1; dx++) {
        var nx = (dx < 0 ? dx * skew : dx / skew) / rx;
        var ny = dy / ry;
        var d2 = nx * nx + ny * ny;
        if (d2 > 1) continue;
        var warp = Math.sin(dx * freqX + Math.cos(dy * freqY + ph) * 2.1 + ph) + Math.cos(dy * 0.9 - dx * 0.35 + ph);
        var groove = Math.abs(warp) < 0.42;
        var lit = ny < -0.58 && nx < 0.45;
        g.fillStyle = groove ? pal[0] : (lit ? pal[2] : pal[1]);
        g.fillRect(Math.round(cx + dx), Math.round(by + dy), 1, 1);
      }
    }
  }

  /** 有机簇生管状海绵：略微弯曲外撇的 2~4 根高低错落空心管，管壁带横肋与暗口。 */
  function tubeSponge(g, rng, cx, by, pal, cluster) {
    var n = cluster || rng.int(2, 4);
    for (var t = 0; t < n; t++) {
      var u = t - (n - 1) * 0.5;
      var ox = cx + Math.round(u * rng.range(2.8, 3.8));
      var h = Math.round(rng.range(7, 14) - Math.abs(u) * 1.4);
      var w = h > 10 ? 4 : 3;
      var lean = u * rng.range(0.14, 0.30);
      for (var j = 0; j < h; j++) {
        var x0 = Math.round(ox + lean * j);
        var y = by - j;
        for (var i = 0; i < w; i++) {
          var c;
          if (j === h - 1) {
            c = (i > 0 && i < w - 1) ? '#261233' : pal[2];
          } else if (i === w - 1) {
            c = pal[0];
          } else if (i === 0 && (j % 3 !== 2)) {
            c = pal[2];
          } else {
            c = (j % 3 === 0) ? pal[0] : pal[1];
          }
          g.fillStyle = c;
          g.fillRect(x0 + i, y, 1, 1);
        }
      }
    }
  }

  /** 有机柳珊瑚（海扇）：偏斜弯曲主脉 + 错落分叉扇骨 + 不规则蕾丝网眼，绝非呆板对称三角形。 */
  function fanCoral(g, rng, cx, by, pal, opts) {
    opts = opts || {};
    pal = pal || ['#7c3aed', '#a855f7', '#e3b8ff'];
    var h = opts.h || rng.range(13, 18);
    var spread = opts.spread || rng.range(8, 12);
    var lean = opts.lean != null ? opts.lean : rng.range(-4, 4);
    var ph = rng() * TAU;
    // 主干与 5~7 根放射弯脉
    var ribs = rng.int(5, 7);
    for (var r = 0; r < ribs; r++) {
      var frac = (r / (ribs - 1)) * 2 - 1;
      var rx = cx + frac * spread * rng.range(0.78, 1.15) + lean;
      var ry = by - h * (1 - 0.32 * frac * frac) * rng.range(0.82, 1.08);
      var bend = frac * rng.range(1.5, 3.5) + lean * 0.35;
      drawOrganicLimb(g, cx, by, rx, ry, bend, 1, 1, pal);
    }
    // 脉间不规则蕾丝网孔（沿弯曲外轮廓填充）
    for (var j = 3; j < h; j++) {
      var f = j / h;
      var centerX = cx + lean * f * f;
      var envW = Math.sin(f * Math.PI * 0.85) * spread * (0.9 + 0.16 * Math.sin(j * 0.8 + ph));
      var lEdge = Math.round(-envW * rng.range(0.85, 1.08));
      var rEdge = Math.round(envW * rng.range(0.85, 1.08));
      for (var dx = lEdge; dx <= rEdge; dx++) {
        var hole = ((dx * 5 + j * 7 + Math.round(ph * 10)) & 3) === 0;
        if (hole && Math.abs(dx) < envW - 1.5) continue;
        if (((dx + j) & 1) === 0 || Math.abs(dx) >= envW - 1) {
          g.fillStyle = f > 0.78 ? pal[2] : (((dx * 3 + j) & 3) === 0 ? pal[1] : pal[0]);
          g.fillRect(Math.round(centerX + dx), Math.round(by - j), 1, 1);
        }
      }
    }
  }

  /** 皮革菇珊瑚（Mushroom / Cup Coral）：礁石上波浪褶皱的低矮杯状软珊瑚。 */
  function mushroomCoral(g, rng, cx, by, pal) {
    var w = rng.int(5, 8);
    var stem = rng.int(2, 4);
    g.fillStyle = pal[0];
    g.fillRect(cx - 1, by - stem, 3, stem + 1);
    var ph = rng() * TAU;
    for (var dx = -w; dx <= w; dx++) {
      var e = Math.abs(dx) / w;
      var wy = Math.round(Math.sin(dx * 0.9 + ph) * 0.85 - (1 - e * e) * 1.6);
      g.fillStyle = pal[2];
      g.fillRect(cx + dx, by - stem + wy, 1, 1);
      g.fillStyle = pal[1];
      g.fillRect(cx + dx, by - stem + wy + 1, 1, 1);
      if (e < 0.65) {
        g.fillStyle = pal[0];
        g.fillRect(cx + dx, by - stem + wy + 2, 1, 1);
      }
    }
  }

  /** 砗磲贝（Tridacna）：浅海沙床上的波纹贝壳与电光蓝/紫外套膜唇缘。 */
  function giantClam(g, cx, by, mantleA, mantleB) {
    mantleA = mantleA || '#18d4ff';
    mantleB = mantleB || '#a8f8ff';
    g.fillStyle = '#5c4e66';
    g.fillRect(cx - 4, by - 1, 9, 2);
    g.fillStyle = '#8f7d9c';
    g.fillRect(cx - 3, by - 2, 7, 1);
    g.fillStyle = mantleA;
    g.fillRect(cx - 3, by - 3, 7, 1);
    g.fillStyle = mantleB;
    g.fillRect(cx - 2, by - 3, 1, 1);
    g.fillRect(cx, by - 3, 1, 1);
    g.fillRect(cx + 2, by - 3, 1, 1);
  }

  /** 125m 极远景（z=0）：远处珊瑚礁群山脊与多元朦胧珊瑚剪影（各株造型互异）。 */
  function buildFarReef(rng) {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.globalAlpha = 0.34;
    // 远景不规则淡青紫礁脊
    for (var x = 6; x < W - 6; x++) {
      var ridgeY = Math.round(85 - Math.sin(x * 0.048 + 0.4) * 4.2 - Math.cos(x * 0.115) * 2.8 - Math.sin(x * 0.23) * 1.1);
      g.fillStyle = '#3b4a66';
      g.fillRect(x, ridgeY, 1, 2);
      g.fillStyle = '#232d42';
      g.fillRect(x, ridgeY + 2, 1, Math.max(1, 98 - ridgeY));
    }
    elkhornCoral(g, rng, 34, 86, ['#2b465c', '#456b87', '#719ab8'], 0.9);
    pillarCoral(g, rng, 66, 85, ['#3a2d54', '#58447a', '#8570ad'], 5);
    plateCoral(g, rng, 98, 86, 12, 6, ['#263e52', '#3d617d', '#6893b3'], 3);
    branchCoral(g, rng, 130, 84, ['#2b465c', '#456b87', '#719ab8'], { h: 17, spread: 10, arms: 4, lean: 2 });
    fanCoral(g, rng, 162, 86, ['#472d4d', '#6d4475', '#9e70a8'], { h: 15, spread: 10, lean: -2.5 });
    g.globalAlpha = 1;
    return cv;
  }

  /** 64m 远中景（z=1）：远中景错落礁石、偏斜海扇、柱状珊瑚、层叠盘珊瑚与鹿角珊瑚。 */
  function buildMidFarReef(rng) {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.globalAlpha = 0.52;
    rock(g, rng, 50, 7, 17);
    rock(g, rng, 82, 8, 20);
    rock(g, rng, 114, 7, 15);
    rock(g, rng, 144, 9, 21);
    fanCoral(g, rng, 50, Math.round(surf(50)) - 6, ['#9c2254', '#d9487f', '#ff9ec2'], { h: 15, spread: 10, lean: -3 });
    tubeSponge(g, rng, 67, Math.round(surf(67)) - 4, ['#4d2075', '#8c4cd4', '#cfa8ff'], 3);
    pillarCoral(g, rng, 82, Math.round(surf(82)) - 7, ['#5b2e8a', '#965ce0', '#dbbfff'], 5);
    brainCoral(g, rng, 97, Math.round(surf(97)) - 4, 6, 4, ['#8c5b14', '#d49a2a', '#ffe08a']);
    elkhornCoral(g, rng, 114, Math.round(surf(114)) - 6, ['#8c3718', '#c75a26', '#eba065'], 0.85);
    plateCoral(g, rng, 144, Math.round(surf(144)) - 7, 11, 5, ['#18686e', '#2ca8ad', '#7ff0eb'], 3);
    g.globalAlpha = 1;
    return cv;
  }

  /** 8m 近中景（z=3）：中前层丰茂的层叠珊瑚盘、脑珊瑚、蕾丝海扇与不规则麋角珊瑚。 */
  function buildMidNearReef(rng) {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.globalAlpha = 0.90;
    plateCoral(g, rng, 34, Math.round(surf(34)) - 6, 10, 5, ['#a8265c', '#eb5790', '#ffc4db'], 2);
    mushroomCoral(g, rng, 51, Math.round(surf(51)) - 2, ['#a84f0e', '#f29838', '#ffe6a3']);
    brainCoral(g, rng, 76, Math.round(surf(76)) - 1, 6, 4, ['#1c7848', '#42c97a', '#b8ffd2']);
    fanCoral(g, rng, 130, Math.round(surf(130)) - 5, ['#a81d48', '#f24b78', '#ffb8cb'], { h: 16, spread: 11, lean: 2.5 });
    elkhornCoral(g, rng, 163, Math.round(surf(163)) - 6, ['#127a78', '#2fd4c6', '#b8fff5'], 0.95);
    g.globalAlpha = 1;
    return cv;
  }

  /** 1m 近景（z=4）：左右底角贴近镜头的鲜明前景珊瑚丛（左侧宽枝鹿角+脑珊瑚，右侧指柱+金管海绵+斜枝）。 */
  function buildNearReef(rng) {
    var cv = Holo.el('canvas');
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    rock(g, rng, 11, 10, 24);
    rock(g, rng, 181, 9, 23);
    branchCoral(g, rng, 11, Math.round(surf(11)) - 7, ['#b81d62', '#ff599e', '#ffd4e7'], { h: 21, spread: 11, arms: 4, lean: 2.5 });
    brainCoral(g, rng, 23, Math.round(surf(23)) - 2, 6, 4, ['#9e1c6b', '#eb52a8', '#ffc2e6']);
    tubeSponge(g, rng, 171, Math.round(surf(171)) - 3, ['#9e630c', '#f0aa24', '#fff0a6'], 3);
    branchCoral(g, rng, 182, Math.round(surf(182)) - 7, ['#c94f0c', '#ff9633', '#ffe6ad'], { h: 19, spread: 10, arms: 4, lean: -3 });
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

    rock(g, rng, 36, 11, 29);
    rock(g, rng, 55, 6, 15);
    rock(g, rng, 107, 5, 16);
    rock(g, rng, 148, 10, 27);
    rock(g, rng, 132, 5, 13);

    fanCoral(g, rng, 46, Math.round(surf(46)) - 7, ['#7c3aed', '#a855f7', '#e3b8ff'], { h: 15, spread: 9, lean: -2 });
    tubeSponge(g, rng, 40, Math.round(surf(40)) - 9, ['#995e0a', '#eba624', '#fff0a6'], 2);
    branchCoral(g, rng, 28, Math.round(surf(28)) - 9, ['#b51b5a', '#ff4f94', '#ffc7df'], { h: 20, spread: 11, arms: 4, lean: -1.5 });
    pillarCoral(g, rng, 71, Math.round(surf(71)) - 4, ['#117373', '#2cc4ba', '#a8fff2'], 5);
    brainCoral(g, rng, 61, Math.round(surf(61)) - 1, 7, 5, ['#9e5b08', '#f5b82e', '#fff0a6']);
    giantClam(g, 85, Math.round(surf(85)), '#18d4ff', '#a8f8ff');
    plateCoral(g, rng, 116, Math.round(surf(116)) - 3, 11, 5, ['#ba4e12', '#ff8c38', '#ffe3a8'], 2);
    mushroomCoral(g, rng, 126, Math.round(surf(126)) - 4, ['#9e1c4a', '#e8487c', '#ffb5ce']);
    tubeSponge(g, rng, 140, Math.round(surf(140)) - 3, ['#5b2185', '#b15cf0', '#ead0ff'], 4);
    elkhornCoral(g, rng, 156, Math.round(surf(156)) - 8, ['#c44d0e', '#ff8c2e', '#ffe0a3'], 0.95);
    brainCoral(g, rng, 162, Math.round(surf(162)) - 1, 5, 4, ['#1d7845', '#42cf7a', '#baffd4']);
    giantClam(g, 108, Math.round(surf(108)) - 4, '#a64dff', '#f0d6ff');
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
      var farReef = buildFarReef(rng);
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

        // ---- 图层 4（1m 贴近前景）：1m 生物与近景气泡 + 贴屏珊瑚枝与前景海草 ----
        drawDepthLayer(g, 4, t);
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
        diver:      { label: '潜水员', draw: function (g) { drawDiver(g, { x: 74, y: 42, dir: 1, phase: 0, bob: 0, wait: 0, straight: true }); } },
        turtle:     { label: '绿海龟', draw: function (g) { VISITOR_KINDS[0].sprite.draw(g, 70, 40, { straight: true }); } },
        manta:      { label: '蝠鲼', draw: function (g) { VISITOR_KINDS[1].sprite.draw(g, 70, 40, { straight: true }); } }
      };

      return { update: update, draw: draw, specimens: specimens };
    }
  });
})(window.Holo);
