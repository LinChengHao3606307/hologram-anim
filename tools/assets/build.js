#!/usr/bin/env node
/*!
 * tools/assets/build.js —— 像素精灵（纯文本源码）与五层景深背景（分层脚本）→ 独立 PNG 构建工具
 * =================================================================================================
 * 零外部依赖（仅用 Node 内置 fs / path / zlib），兼顾「AI 精准编辑纯文本」与「人类直接看/改 PNG」：
 *   - 精灵源码：<scene>/sources/sprites/<name>.txt  ──▶  <scene>/sprites/<name>.png
 *   - 背景脚本：<scene>/sources/backgrounds.js      ──▶  <scene>/backgrounds/layer-{0..4}-*m.png
 *   - 反向同步：外部（Aseprite / 豆包）手绘或替换的 PNG 也可反导回 .txt 源码
 *
 * 用法：
 *   node tools/assets/build.js                         # 构建三个水世界全部精灵与五层背景 PNG
 *   node tools/assets/build.js reef                    # 仅构建浅海珊瑚礁全部素材
 *   node tools/assets/build.js reef/clownfish          # 仅重新渲染小丑鱼 PNG（不碰其他文件）
 *   node tools/assets/build.js deep-sea/bg             # 仅重新渲染深海五层背景 PNG
 *   node tools/assets/build.js deep-sea/layer-2-27m    # 仅重新渲染深海 27m 这一层背景 PNG
 *   node tools/assets/build.js import <path/to/a.png>  # 把 PNG 精灵反向导出为对应 sources/sprites/*.txt
 */
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..', '..');

const SCENES = [
  { id: 'pixel-fish-tank-reef', aliases: ['reef', 'pixel-fish-tank-reef'] },
  { id: 'pixel-fish-tank-deep-sea', aliases: ['deep-sea', 'deepsea', 'pixel-fish-tank-deep-sea'] },
  { id: 'pixel-fish-tank-amazon', aliases: ['amazon', 'pixel-fish-tank-amazon'] }
];

/* ============================== 颜色 & 可复现随机数（与 holo.js 完全一致） ============================== */

function parseColor(c) {
  if (typeof c !== 'string') return null;
  const s = c.trim();
  if (s.startsWith('#')) {
    let h = s.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.length !== 6 && h.length !== 8) return null;
    const n = parseInt(h, 16);
    if (Number.isNaN(n)) return null;
    if (h.length === 6) return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
    return [(n >>> 24) & 255, (n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (m) {
    return [
      Math.round(Number(m[1])) & 255,
      Math.round(Number(m[2])) & 255,
      Math.round(Number(m[3])) & 255,
      m[4] == null ? 255 : Math.round(clamp(Number(m[4]), 0, 1) * 255)
    ];
  }
  return null;
}

function toHex(r, g, b, a) {
  const hex = '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  if (a != null && a < 255) return hex + ((1 << 8) | a).toString(16).slice(1);
  return hex;
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  const rnd = function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rnd.range = (lo, hi) => lo + (hi - lo) * rnd();
  rnd.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * rnd());
  rnd.pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  rnd.sign = () => (rnd() < 0.5 ? -1 : 1);
  return rnd;
}

/* ============================== 纯标准库 PNG 编解码（RGBA 8-bit） ============================== */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tb = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tb, data])), 0);
  return Buffer.concat([len, tb, data, crc]);
}

function encodePng(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) {
    const rowOff = y * (1 + w * 4);
    raw[rowOff] = 0; // filter None
    rgba.copy(raw, rowOff + 1, y * w * 4, (y + 1) * w * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
}

function decodePng(buf) {
  if (buf.length < 24 || buf[0] !== 137 || buf[1] !== 80 || buf[2] !== 78 || buf[3] !== 71) {
    throw new Error('Not a valid PNG file');
  }
  let pos = 8, w = 0, h = 0, bitDepth = 0, colorType = 0;
  let plte = null, trns = null;
  const idats = [];
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'PLTE') {
      plte = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2 && colorType !== 3)) {
    throw new Error(`Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType})`);
  }
  const bpp = colorType === 6 ? 4 : (colorType === 2 ? 3 : 1);
  const stride = w * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idats));
  const recon = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (1 + stride)];
    const srcOff = y * (1 + stride) + 1;
    const dstOff = y * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[srcOff + i];
      const a = i >= bpp ? recon[dstOff + i - bpp] : 0;
      const b = y > 0 ? recon[dstOff - stride + i] : 0;
      const c = (i >= bpp && y > 0) ? recon[dstOff - stride + i - bpp] : 0;
      let v = x;
      if (filter === 1) v = (x + a) & 255;
      else if (filter === 2) v = (x + b) & 255;
      else if (filter === 3) v = (x + ((a + b) >> 1)) & 255;
      else if (filter === 4) v = (x + paeth(a, b, c)) & 255;
      recon[dstOff + i] = v;
    }
  }
  const rgba = Buffer.alloc(w * h * 4);
  if (colorType === 6) {
    recon.copy(rgba);
  } else if (colorType === 2) {
    for (let i = 0, j = 0; i < recon.length; i += 3, j += 4) {
      rgba[j] = recon[i]; rgba[j + 1] = recon[i + 1]; rgba[j + 2] = recon[i + 2]; rgba[j + 3] = 255;
    }
  } else if (colorType === 3 && plte) {
    for (let i = 0, j = 0; i < recon.length; i++, j += 4) {
      const idx = recon[i];
      rgba[j] = plte[idx * 3] || 0;
      rgba[j + 1] = plte[idx * 3 + 1] || 0;
      rgba[j + 2] = plte[idx * 3 + 2] || 0;
      rgba[j + 3] = (trns && idx < trns.length) ? trns[idx] : 255;
    }
  }
  return { w, h, rgba };
}

/* ============================== 离线像素画布（供分层背景脚本绘图） ============================== */

class PixelSurface {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.rgba = Buffer.alloc(w * h * 4);
    this.fillStyle = '#ffffff';
    this.globalAlpha = 1;
  }

  clearRect(x, y, rw, rh) {
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.floor(x + rw));
    const y1 = Math.min(this.h, Math.floor(y + rh));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const idx = (py * this.w + px) * 4;
        this.rgba[idx] = this.rgba[idx + 1] = this.rgba[idx + 2] = this.rgba[idx + 3] = 0;
      }
    }
  }

  fillRect(x, y, rw, rh) {
    const col = parseColor(this.fillStyle);
    if (!col) return;
    const sa = (col[3] / 255) * clamp(this.globalAlpha, 0, 1);
    if (sa <= 0) return;
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(this.w, Math.floor(x + rw));
    const y1 = Math.min(this.h, Math.floor(y + rh));
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const idx = (py * this.w + px) * 4;
        if (sa >= 0.999) {
          this.rgba[idx] = col[0];
          this.rgba[idx + 1] = col[1];
          this.rgba[idx + 2] = col[2];
          this.rgba[idx + 3] = 255;
        } else {
          const da = this.rgba[idx + 3] / 255;
          const outA = sa + da * (1 - sa);
          if (outA > 0) {
            this.rgba[idx] = Math.round((col[0] * sa + this.rgba[idx] * da * (1 - sa)) / outA);
            this.rgba[idx + 1] = Math.round((col[1] * sa + this.rgba[idx + 1] * da * (1 - sa)) / outA);
            this.rgba[idx + 2] = Math.round((col[2] * sa + this.rgba[idx + 2] * da * (1 - sa)) / outA);
            this.rgba[idx + 3] = Math.round(outA * 255);
          }
        }
      }
    }
  }

  /** 把已解析的精灵贴到背景画布上（例如海星等静态景物）。 */
  stampSprite(sprite, ox, oy) {
    for (let y = 0; y < sprite.h; y++) {
      for (let x = 0; x < sprite.w; x++) {
        const si = (y * sprite.w + x) * 4;
        const a = sprite.rgba[si + 3];
        if (!a) continue;
        const dx = Math.round(ox + x), dy = Math.round(oy + y);
        if (dx < 0 || dx >= this.w || dy < 0 || dy >= this.h) continue;
        const di = (dy * this.w + dx) * 4;
        this.rgba[di] = sprite.rgba[si];
        this.rgba[di + 1] = sprite.rgba[si + 1];
        this.rgba[di + 2] = sprite.rgba[si + 2];
        this.rgba[di + 3] = a;
      }
    }
  }

  litCount() {
    let n = 0;
    for (let i = 3; i < this.rgba.length; i += 4) if (this.rgba[i] > 0) n++;
    return n;
  }

  toPngBuffer() {
    return encodePng(this.w, this.h, this.rgba);
  }
}

/* ============================== 纯文本精灵（.txt）读写 ============================== */

/**
 * 解析纯文本精灵文件：
 *   # 注释行
 *   o = #ff7726
 *   w = #fff3dc
 *   （空行后为等宽像素字符矩阵，'.' 或空格为透明）
 */
function parseSpriteText(text, fileLabel) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const palette = {};
  const rows = [];
  let inGrid = false;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (!inGrid) {
      if (!trimmed || trimmed.startsWith('#')) continue;
      const m = raw.match(/^\s*(\S)\s*=\s*(#[0-9a-fA-F]{3,8})\s*(?:#.*)?$/);
      if (m) {
        palette[m[1]] = m[2].toLowerCase();
        continue;
      }
      inGrid = true;
    }
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    rows.push(raw);
  }

  if (!rows.length) throw new Error(`Sprite source has no pixel rows: ${fileLabel}`);
  const h = rows.length;
  let w = 0;
  for (const r of rows) if (r.length > w) w = r.length;

  const rgba = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') continue;
      const hex = palette[ch];
      if (!hex) {
        throw new Error(`Undefined color key "${ch}" at (${x},${y}) in ${fileLabel}`);
      }
      const c = parseColor(hex);
      if (!c) throw new Error(`Invalid hex "${hex}" for key "${ch}" in ${fileLabel}`);
      // 全息约定：纯黑 #000000 视为透明（与 holo.js util.hex 一致）
      if (c[3] === 255 && c[0] === 0 && c[1] === 0 && c[2] === 0) continue;
      const idx = (y * w + x) * 4;
      rgba[idx] = c[0];
      rgba[idx + 1] = c[1];
      rgba[idx + 2] = c[2];
      rgba[idx + 3] = c[3];
    }
  }
  return { w, h, palette, rows, rgba };
}

function formatSpriteText(name, palette, rows) {
  const h = rows.length;
  const w = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const used = new Set();
  for (const r of rows) {
    for (let i = 0; i < r.length; i++) {
      const ch = r[i];
      if (ch !== '.' && ch !== ' ') used.add(ch);
    }
  }
  const out = [`# ${name} (${w}x${h}) — '.' 为透明像素，改完运行 node tools/assets/build.js 重新生成 PNG`];
  for (const k of Object.keys(palette)) {
    if (!used.has(k)) continue;
    out.push(`${k} = ${palette[k].toLowerCase()}`);
  }
  out.push('');
  for (const r of rows) {
    out.push(r.replace(/ /g, '.').padEnd(w, '.'));
  }
  return out.join('\n') + '\n';
}

const IMPORT_KEYS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%^&*-_+=:;?/~';

function pngToSpriteText(name, pngBuf) {
  const { w, h, rgba } = decodePng(pngBuf);
  const colorToKey = new Map();
  const palette = {};
  const rows = [];
  let keyIdx = 0;

  for (let y = 0; y < h; y++) {
    let line = '';
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const r = rgba[idx], g = rgba[idx + 1], b = rgba[idx + 2], a = rgba[idx + 3];
      if (a === 0 || (a === 255 && r === 0 && g === 0 && b === 0)) {
        line += '.';
        continue;
      }
      const hex = toHex(r, g, b, a);
      let k = colorToKey.get(hex);
      if (!k) {
        if (keyIdx >= IMPORT_KEYS.length) {
          throw new Error(`PNG "${name}" has more than ${IMPORT_KEYS.length} unique colors — keep as direct PNG or quantize first.`);
        }
        k = IMPORT_KEYS[keyIdx++];
        colorToKey.set(hex, k);
        palette[k] = hex;
      }
      line += k;
    }
    rows.push(line);
  }
  return formatSpriteText(name, palette, rows);
}

/* ============================== 构建逻辑 ============================== */

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function buildSprite(sceneId, txtPath, outPngPath) {
  const txt = fs.readFileSync(txtPath, 'utf8');
  const sp = parseSpriteText(txt, path.relative(ROOT, txtPath));
  ensureDir(path.dirname(outPngPath));
  fs.writeFileSync(outPngPath, encodePng(sp.w, sp.h, sp.rgba));
  return { w: sp.w, h: sp.h };
}

function buildScene(sceneId, subFilter) {
  const sceneDir = path.join(ROOT, sceneId);
  const srcSpritesDir = path.join(sceneDir, 'sources', 'sprites');
  const outSpritesDir = path.join(sceneDir, 'sprites');
  const bgModPath = path.join(sceneDir, 'sources', 'backgrounds.js');
  const outBgDir = path.join(sceneDir, 'backgrounds');
  let builtCount = 0;

  const wantAll = !subFilter;
  const wantBg = wantAll || subFilter === 'bg' || subFilter === 'backgrounds' || subFilter.startsWith('layer-');
  const wantSprites = wantAll || subFilter === 'sprites' || (!subFilter.startsWith('layer-') && subFilter !== 'bg' && subFilter !== 'backgrounds');

  if (wantSprites && fs.existsSync(srcSpritesDir)) {
    const files = fs.readdirSync(srcSpritesDir).filter((f) => f.endsWith('.txt')).sort();
    for (const file of files) {
      const name = file.slice(0, -4);
      if (!wantAll && subFilter !== 'sprites' && subFilter !== name) continue;
      const inPath = path.join(srcSpritesDir, file);
      const outPath = path.join(outSpritesDir, name + '.png');
      const info = buildSprite(sceneId, inPath, outPath);
      console.log(`  [sprite] ${sceneId}/sprites/${name}.png (${info.w}x${info.h})`);
      builtCount++;
    }
  }

  if (wantBg && fs.existsSync(bgModPath)) {
    delete require.cache[require.resolve(bgModPath)];
    const mod = require(bgModPath);
    const W = mod.width || 192;
    const H = mod.height || 108;
    const layers = mod.layers || {};
    const names = Object.keys(layers);
    // 保持与原场景一致的种子链：若脚本提供 createRng() 则统一沿顺序推进 RNG，保证局部构建也与全量像素一致
    const rng = makeRng(mod.seed || 1);
    const ctx = { W, H, PixelSurface, makeRng, parseColor, clamp };

    ensureDir(outBgDir);
    for (const layerName of names) {
      const surface = new PixelSurface(W, H);
      layers[layerName](surface, rng, ctx);
      const match = wantAll || subFilter === 'bg' || subFilter === 'backgrounds' || subFilter === layerName;
      if (!match) continue;
      const outPath = path.join(outBgDir, layerName + '.png');
      fs.writeFileSync(outPath, surface.toPngBuffer());
      console.log(`  [bg]     ${sceneId}/backgrounds/${layerName}.png (${W}x${H}, lit=${surface.litCount()})`);
      builtCount++;
    }
  }

  // 非文本源素材生成器：<scene>/sources/builders.js（键名即子目标名，node tools/assets/build.js reef/manta-3d）
  const buildersModPath = path.join(sceneDir, 'sources', 'builders.js');
  if (fs.existsSync(buildersModPath)) {
    delete require.cache[require.resolve(buildersModPath)];
    const builders = require(buildersModPath);
    for (const name of Object.keys(builders)) {
      const match = wantAll || subFilter === 'builders' || subFilter === name;
      if (!match) continue;
      const info = builders[name]({ ROOT, sceneDir, encodePng, parseSpriteText });
      const where = info && info.outPath ? path.relative(ROOT, info.outPath) : '';
      console.log(`  [builder] ${sceneId}/sources/builders.js#${name}${where ? ' → ' + where : ''}`);
      builtCount++;
    }
  }

  return builtCount;
}

function resolveTarget(arg) {
  if (!arg) return { scenes: SCENES.map((s) => s.id), sub: null };
  const parts = arg.replace(/\\/g, '/').split('/').filter(Boolean);
  const head = parts[0].toLowerCase();
  const matched = SCENES.find((s) => s.aliases.includes(head));
  if (matched) {
    return { scenes: [matched.id], sub: parts[1] ? parts[1].replace(/\.(txt|png)$/i, '') : null };
  }
  return { scenes: SCENES.map((s) => s.id), sub: arg.replace(/\.(txt|png)$/i, '') };
}

function cmdImport(pngRelPath) {
  if (!pngRelPath) {
    console.error('Usage: node tools/assets/build.js import <path/to/sprites/name.png>');
    process.exit(1);
  }
  const absPng = path.resolve(process.cwd(), pngRelPath);
  if (!fs.existsSync(absPng)) {
    console.error(`File not found: ${absPng}`);
    process.exit(1);
  }
  const base = path.basename(absPng, '.png');
  const dir = path.dirname(absPng);
  // 若位于 <scene>/sprites/<name>.png，自动写入 <scene>/sources/sprites/<name>.txt
  const outTxt = path.basename(dir) === 'sprites'
    ? path.join(path.dirname(dir), 'sources', 'sprites', base + '.txt')
    : path.join(dir, base + '.txt');
  const txt = pngToSpriteText(base, fs.readFileSync(absPng));
  ensureDir(path.dirname(outTxt));
  fs.writeFileSync(outTxt, txt, 'utf8');
  console.log(`Imported PNG -> ${path.relative(ROOT, outTxt)}`);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args[0] === 'import') {
    cmdImport(args[1]);
    process.exit(0);
  }
  const filters = args.length ? args : [null];
  let total = 0;
  for (const f of filters) {
    const target = resolveTarget(f);
    for (const sid of target.scenes) {
      total += buildScene(sid, target.sub);
    }
  }
  if (total === 0) {
    console.error('No matching assets found for:', args.join(' '));
    process.exit(1);
  }
  console.log(`Done: rendered ${total} PNG asset(s).`);
}

module.exports = {
  PixelSurface,
  parseColor,
  toHex,
  clamp,
  makeRng,
  encodePng,
  decodePng,
  parseSpriteText,
  formatSpriteText,
  pngToSpriteText
};
