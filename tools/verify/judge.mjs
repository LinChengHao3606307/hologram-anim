#!/usr/bin/env node
/**
 * 像素鱼盲测裁判脚本
 *
 * 防偷看机制：
 *   - 裁判模型通过 PCICW 网关单轮无工具 API 调用，看不到文件系统、文件名或物种名。
 *   - 候选图随机打乱后拼成带黄色编号条（#1..#K）的 3×2 网格图（每张 6 个物种，K=18 即 3 张网格图），
 *     编号直接印在图上，杜绝多图错位；原图与待测图以 base64 内联传入。
 *   - 发送前执行泄漏自检：任何文本块命中清单里的学名/俗名/中文名/文件名/specimen 键直接报错中止。
 *
 * 默认评审分工：
 *   - shape（剪影）：智谱GLM Coding Plan 5.3f（同 shape_group 即算通过；tiny 物种标记 shape:false 跳过）
 *   - color（彩色）：火山方舟 Img Min Agent（必须命中精确物种）
 *
 * 用法：
 *   node tools/verify/judge.mjs --scene pixel-fish-tank-amazon
 *   node tools/verify/judge.mjs --scene pixel-fish-tank-amazon --only arapaima,boto --k 18 --trials 1
 *   node tools/verify/judge.mjs --scene pixel-fish-tank-amazon --mode color --k 18 --trials 3
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const PCICW_CFG = 'http://127.0.0.1:8877';
const PCICW_API = 'http://127.0.0.1:6688/v1/messages';

const DEFAULT_SHAPE_MODEL = '智谱GLM Coding Plan 5.3f';
const DEFAULT_COLOR_MODEL = '火山方舟 Img Min Agent';

function findFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  const win = 'C:/ffmpeg-8.1.1-essentials_build/bin/ffmpeg.exe';
  if (fs.existsSync(win)) return win;
  return 'ffmpeg';
}

function findFont() {
  for (const p of ['C:/Windows/Fonts/arialbd.ttf', 'C:/Windows/Fonts/consolab.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf']) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

const FFMPEG = findFfmpeg();
const FONT_PATH = findFont();

function parseArgs(argv) {
  const args = {
    scene: null,
    only: null,
    mode: 'both',      // both | shape | color
    k: 18,             // 每道题候选物种数
    trials: 1,
    seed: 42,
    concurrency: 3,
    shapeModel: DEFAULT_SHAPE_MODEL,
    colorModel: DEFAULT_COLOR_MODEL,
    maxTokens: 16384,
    effort: null,
    temperature: 0.1,
    timeoutMs: 240000,
    perSheet: 6,       // 每张网格图放几个候选（3×2）
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i], v = argv[i + 1];
    if (a === '--scene') { args.scene = v; i++; }
    else if (a === '--only') { args.only = v.split(',').map(s => s.trim()).filter(Boolean); i++; }
    else if (a === '--mode') { args.mode = v; i++; }
    else if (a === '--k') { args.k = Number(v); i++; }
    else if (a === '--trials') { args.trials = Number(v); i++; }
    else if (a === '--seed') { args.seed = Number(v); i++; }
    else if (a === '--concurrency') { args.concurrency = Number(v); i++; }
    else if (a === '--shape-model') { args.shapeModel = v; i++; }
    else if (a === '--color-model') { args.colorModel = v; i++; }
    else if (a === '--max-tokens') { args.maxTokens = Number(v); i++; }
    else if (a === '--effort') { args.effort = v; i++; }
    else if (a === '--help' || a === '-h') {
      console.log('Usage: node tools/verify/judge.mjs --scene <dir> [--only k1,k2] [--mode both|shape|color] [--k 18] [--trials 1] [--seed 42] [--concurrency 3]');
      process.exit(0);
    } else {
      throw new Error('Unknown argument: ' + a);
    }
  }
  if (!args.scene) throw new Error('Missing --scene <scene-dir>');
  return args;
}

function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 1;
}

function makeRng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 从 PCICW 8877 动态解析 shown_name → 网关 model 别名，绝不写死编号或前缀 */
async function resolveModels(names) {
  const [rModels, rPrefix] = await Promise.all([
    fetch(PCICW_CFG + '/config/real_models').then(r => { if (!r.ok) throw new Error('PCICW config real_models HTTP ' + r.status); return r.json(); }),
    fetch(PCICW_CFG + '/config/real_model_prefix').then(r => r.ok ? r.json() : { value: 'claude-opus-' }).catch(() => ({ value: 'claude-opus-' })),
  ]);
  const list = rModels.value || [];
  let prefix = rPrefix.value || 'claude-opus-';
  if (!prefix.endsWith('-')) prefix += '-';
  const out = {};
  for (const name of names) {
    const idx = list.findIndex(m => m.shown_name === name);
    if (idx < 0) {
      throw new Error(`PCICW real_models 中找不到 "${name}"。可用：${list.map(m => m.shown_name).join(', ')}`);
    }
    out[name] = { alias: prefix + (idx + 1), index: idx + 1, shown_name: name };
  }
  return out;
}

/** 从图库里为当前物种抽取 K 个候选（含真值、同场景其它已画物种 + 随机干扰项），再随机打乱 */
function pickCandidates(speciesList, target, k, rng) {
  if (speciesList.length <= k) return shuffle(speciesList, rng);
  const chosen = new Map();
  chosen.set(target.id, target);
  for (const s of speciesList) {
    if (chosen.size >= k) break;
    if (s.specimen && !chosen.has(s.id)) chosen.set(s.id, s);
  }
  const rest = shuffle(speciesList.filter(s => !chosen.has(s.id)), rng);
  for (const s of rest) {
    if (chosen.size >= k) break;
    chosen.set(s.id, s);
  }
  return shuffle(Array.from(chosen.values()), rng);
}

/** 用 ffmpeg 把一批候选图拼成 3 列网格 JPEG（顶部黑条印黄色 #N 编号），直接返回 Buffer */
function renderCandidateSheet(items, startNum, galleryDir) {
  const cols = Math.min(3, items.length);
  const rows = Math.ceil(items.length / cols);
  const TW = 420, TH = 280, BH = 34, GAP = 4;
  const CH = TH + BH;
  const fontOpt = FONT_PATH ? `fontfile='${FONT_PATH.replace(/:/g, '\\:')}':` : '';

  const ffArgs = ['-loglevel', 'error'];
  for (const it of items) {
    ffArgs.push('-i', path.join(galleryDir, it.file));
  }
  const filters = [];
  const pads = [];
  const layouts = [];
  items.forEach((_, idx) => {
    const num = startNum + idx;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    filters.push(
      `[${idx}:v]scale=${TW}:${TH}:force_original_aspect_ratio=decrease,` +
      `pad=${TW}:${CH}:(ow-iw)/2:${BH}+(${TH}-ih)/2:color=#181818,` +
      `drawbox=x=0:y=0:w=${TW}:h=${BH}:color=#111111:t=fill,` +
      `drawtext=${fontOpt}text='#${num}':fontcolor=#ffd54a:fontsize=26:x=10:y=4[v${idx}]`
    );
    pads.push(`[v${idx}]`);
    layouts.push(`${col * (TW + GAP)}_${row * (CH + GAP)}`);
  });
  let outPad = '[v0]';
  if (items.length > 1) {
    filters.push(`${pads.join('')}xstack=inputs=${items.length}:layout=${layouts.join('|')}:fill=#444444[out]`);
    outPad = '[out]';
  }
  ffArgs.push('-filter_complex', filters.join(';'), '-map', outPad, '-frames:v', '1', '-f', 'mjpeg', '-q:v', '4', 'pipe:1');
  return execFileSync(FFMPEG, ffArgs, { maxBuffer: 20 * 1024 * 1024 });
}

/** 防泄漏自检：确保所有发给裁判的文本块不含任何物种名/学名/文件名/key */
function assertNoLeak(contentBlocks, speciesList) {
  const text = contentBlocks
    .filter(b => b.type === 'text')
    .map(b => b.text)
    .join('\n')
    .toLowerCase();
  const banned = new Set();
  for (const s of speciesList) {
    if (s.id) banned.add(s.id.toLowerCase());
    if (s.file) banned.add(s.file.toLowerCase());
    if (s.sci) banned.add(s.sci.toLowerCase());
    if (s.zh && s.zh.length >= 2) banned.add(s.zh.toLowerCase());
    if (s.common && s.common.length >= 4) banned.add(s.common.toLowerCase());
    if (s.specimen && s.specimen.length >= 4) banned.add(s.specimen.toLowerCase());
  }
  for (const token of banned) {
    if (text.includes(token)) {
      throw new Error(`LEAK GUARD TRIGGERED: prompt text contains "${token}"`);
    }
  }
}

function buildContent(mode, queryPath, candidates, galleryDir, perSheet) {
  const k = candidates.length;
  const intro = mode === 'shape'
    ? `这是一次盲测：先给出【待识别剪影 Q】，这是一条水生动物像素画的纯黑剪影（去掉了所有颜色和花纹，仅保留外形轮廓；动物可能朝左或朝右）。随后给出若干张候选图板，每个格子里有一张真实物种照片，格子左上角黑条里印有黄色编号 #1 到 #${k}。请只根据轮廓、体长高比、头吻形状、鳍位与尾形，选出剪影 Q 最可能对应的原型编号（直接读取格子上的黄色数字，1 到 ${k} 的整数）。只输出一行合法 JSON，不要其它文字：{"choice": <1..${k}整数>, "top3": [<最像的3个编号，首位即choice>], "reason": "<不超过40字的轮廓依据>"}`
    : `这是一次盲测：先给出【待识别像素画 Q】，这是一条黑底水生动物像素画（保留了颜色、斑纹与体型；动物可能朝左或朝右）。随后给出若干张候选图板，每个格子里有一张真实物种照片，格子左上角黑条里印有黄色编号 #1 到 #${k}。请综合体型轮廓、配色与斑纹，选出像素画 Q 最可能对应的原型编号（直接读取格子上的黄色数字，1 到 ${k} 的整数）。只输出一行合法 JSON，不要其它文字：{"choice": <1..${k}整数>, "top3": [<最像的3个编号，首位即choice>], "reason": "<不超过40字的综合依据>"}`;

  const blocks = [
    { type: 'text', text: intro },
    { type: 'text', text: '【待识别图 Q】：' },
    {
      type: 'image',
      source: {
        type: 'base64',
        media_type: queryPath.endsWith('.png') ? 'image/png' : 'image/jpeg',
        data: fs.readFileSync(queryPath).toString('base64'),
      },
    },
  ];
  for (let i = 0; i < candidates.length; i += perSheet) {
    const chunk = candidates.slice(i, i + perSheet);
    const from = i + 1, to = i + chunk.length;
    const buf = renderCandidateSheet(chunk, from, galleryDir);
    blocks.push({ type: 'text', text: `【候选图板 #${from}–#${to}】：` });
    blocks.push({
      type: 'image',
      source: {
        type: 'base64',
        media_type: 'image/jpeg',
        data: buf.toString('base64'),
      },
    });
  }
  blocks.push({ type: 'text', text: `请回答（只输出一行 JSON，choice 必须是照片格子上印着的 1 到 ${k} 整数）：` });
  return blocks;
}

function parseJudgeJson(rawText, k) {
  const cleaned = String(rawText || '').trim();
  const candidates = [];
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) candidates.push(fence[1].trim());
  const brace = cleaned.match(/\{[\s\S]*\}/);
  if (brace) candidates.push(brace[0]);
  candidates.push(cleaned);

  for (const s of candidates) {
    try {
      const obj = JSON.parse(s);
      const choice = Number(obj.choice);
      if (Number.isInteger(choice) && choice >= 1 && choice <= k) {
        const top3 = Array.isArray(obj.top3) ? obj.top3.map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= k) : [choice];
        return { ok: true, choice, top3, reason: String(obj.reason || ''), raw: cleaned };
      }
    } catch { /* try next */ }
  }
  const m = cleaned.match(/"choice"\s*:\s*(\d+)/);
  if (m) {
    const choice = Number(m[1]);
    if (choice >= 1 && choice <= k) return { ok: true, choice, top3: [choice], reason: '', raw: cleaned };
  }
  return { ok: false, choice: null, top3: [], reason: '', raw: cleaned };
}

async function callJudge({ modelAlias, blocks, maxTokens, effort, temperature, timeoutMs }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = Date.now();
  try {
    const payload = {
      model: modelAlias,
      max_tokens: maxTokens,
      temperature,
      messages: [{ role: 'user', content: blocks }],
    };
    if (effort) payload.output_config = { effort };
    const res = await fetch(PCICW_API, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const text = await res.text();
    const ms = Date.now() - t0;
    if (!res.ok) {
      return { ok: false, status: res.status, ms, error: text.slice(0, 600) };
    }
    const json = JSON.parse(text);
    const textBlocks = (json.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
    const thinkingBlocks = (json.content || []).filter(b => b.type === 'thinking').map(b => b.thinking || b.text || '').join('\n');
    return {
      ok: true,
      status: res.status,
      ms,
      text: textBlocks,
      thinkingLen: thinkingBlocks.length,
      usage: json.usage || null,
      stop_reason: json.stop_reason || null,
    };
  } catch (e) {
    return { ok: false, status: 0, ms: Date.now() - t0, error: String(e) };
  } finally {
    clearTimeout(timer);
  }
}

function evaluatePick(mode, truth, picked) {
  if (!picked) return { pass: false, match: 'invalid' };
  if (picked.id === truth.id) return { pass: true, match: 'exact' };
  if (mode === 'shape' && truth.shape_group && picked.shape_group === truth.shape_group) {
    return { pass: true, match: 'shape_group' };
  }
  return { pass: false, match: 'wrong' };
}

async function runPool(tasks, concurrency, fn) {
  const results = new Array(tasks.length);
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const i = next++;
      results[i] = await fn(tasks[i], i);
    }
  }
  const pool = [];
  for (let w = 0; w < Math.min(concurrency, tasks.length); w++) pool.push(worker());
  await Promise.all(pool);
  return results;
}

async function main() {
  const args = parseArgs(process.argv);
  const galleryDir = path.join(ROOT, args.scene, 'gallery');
  const outDir = path.join(ROOT, 'tools', 'verify', 'out', args.scene);
  const reportDir = path.join(ROOT, 'tools', 'verify', 'reports');
  fs.mkdirSync(reportDir, { recursive: true });

  const manifest = JSON.parse(fs.readFileSync(path.join(galleryDir, 'manifest.json'), 'utf8'));
  const specData = JSON.parse(fs.readFileSync(path.join(outDir, 'specimens.json'), 'utf8'));

  const bySpecimen = new Map();
  for (const s of manifest.species) {
    if (s.specimen) bySpecimen.set(s.specimen, s);
  }

  const neededModels = [];
  if (args.mode === 'both' || args.mode === 'shape') neededModels.push(args.shapeModel);
  if (args.mode === 'both' || args.mode === 'color') neededModels.push(args.colorModel);
  const models = await resolveModels([...new Set(neededModels)]);

  let specimens = specData.specimens;
  if (args.only) {
    specimens = specimens.filter(s => args.only.includes(s.key));
  }
  if (!specimens.length) throw new Error('没有匹配到任何待测物种');

  const tasks = [];
  for (const sp of specimens) {
    const truth = bySpecimen.get(sp.key);
    if (!truth) throw new Error(`图库 manifest.json 中找不到 specimen="${sp.key}"`);
    const modes = [];
    if (args.mode === 'both' || args.mode === 'shape') {
      if (sp.shape && sp.shape_file) modes.push('shape');
    }
    if (args.mode === 'both' || args.mode === 'color') {
      modes.push('color');
    }
    for (const mode of modes) {
      for (let t = 1; t <= args.trials; t++) {
        tasks.push({ sp, truth, mode, trial: t });
      }
    }
  }

  console.log(`=== 盲测开始：${args.scene} · ${specimens.length} 物种 · ${tasks.length} 题 · K=${Math.min(args.k, manifest.species.length)}（${args.perSheet}/板） ===`);
  for (const m of Object.values(models)) {
    console.log(`  裁判：${m.shown_name} → ${m.alias}`);
  }

  const results = await runPool(tasks, args.concurrency, async (task) => {
    const { sp, truth, mode, trial } = task;
    const rng = makeRng(hashStr(`${args.seed}:${args.scene}:${sp.key}:${mode}:${trial}`));
    const cands = pickCandidates(manifest.species, truth, args.k, rng);
    const truthPos = cands.findIndex(c => c.id === truth.id) + 1;
    const queryFile = mode === 'shape' ? sp.shape_file : sp.color_file;
    const queryPath = path.join(outDir, queryFile);
    const blocks = buildContent(mode, queryPath, cands, galleryDir, args.perSheet);
    assertNoLeak(blocks, manifest.species);

    const modelInfo = models[mode === 'shape' ? args.shapeModel : args.colorModel];
    const resp = await callJudge({
      modelAlias: modelInfo.alias,
      blocks,
      maxTokens: args.maxTokens,
      effort: mode === 'shape' ? args.effort : null,
      temperature: args.temperature,
      timeoutMs: args.timeoutMs,
    });

    if (!resp.ok) {
      console.log(`  [ERR]  ${sp.key.padEnd(10)} ${mode.padEnd(5)} #${trial}  HTTP ${resp.status} (${resp.ms}ms) ${resp.error}`);
      return {
        specimen: sp.key, label: sp.label, px: sp.px, mode, trial,
        model: modelInfo.shown_name, k: cands.length, truth_id: truth.id, truth_pos: truthPos,
        pass: false, match: 'api_error', error: resp.error, status: resp.status, ms: resp.ms,
      };
    }

    const parsed = parseJudgeJson(resp.text, cands.length);
    const picked = parsed.ok ? cands[parsed.choice - 1] : null;
    const ev = evaluatePick(mode, truth, picked);
    const top3Ids = parsed.top3.map(n => cands[n - 1]?.id || '?');
    const inTop3 = parsed.top3.includes(truthPos);

    const tag = ev.pass ? 'PASS' : (inTop3 ? 'TOP3' : 'FAIL');
    const pickedLabel = picked ? `${picked.zh}(${picked.sci})` : 'PARSE_ERR';
    console.log(
      `  [${tag.padEnd(4)}] ${sp.key.padEnd(10)} ${mode.padEnd(5)} #${trial}  ` +
      `truth=#${String(truthPos).padStart(2)} pick=#${String(parsed.choice ?? '-').padStart(2)} ` +
      `(${pickedLabel}) ${(resp.ms / 1000).toFixed(1)}s` +
      (parsed.reason ? ` | ${parsed.reason}` : (parsed.ok ? '' : ` | RAW: ${parsed.raw.slice(0, 120)}`))
    );

    return {
      specimen: sp.key, label: sp.label, px: sp.px, mode, trial,
      model: modelInfo.shown_name, k: cands.length,
      truth_id: truth.id, truth_zh: truth.zh, truth_sci: truth.sci, truth_pos: truthPos,
      picked_pos: parsed.choice, picked_id: picked?.id || null, picked_zh: picked?.zh || null, picked_sci: picked?.sci || null,
      top3_ids: top3Ids, in_top3: inTop3,
      pass: ev.pass, match: ev.match, reason: parsed.reason,
      raw: parsed.ok ? undefined : parsed.raw,
      ms: resp.ms, usage: resp.usage, stop_reason: resp.stop_reason,
      order: cands.map(c => c.id),
    };
  });

  console.log('\n=== 汇总 ===');
  const byKey = new Map();
  for (const sp of specimens) byKey.set(sp.key, { sp, shape: [], color: [] });
  for (const r of results) byKey.get(r.specimen)[r.mode].push(r);

  let shapePass = 0, shapeTotal = 0, colorPass = 0, colorTotal = 0;
  for (const { sp, shape, color } of byKey.values()) {
    const sStr = !sp.shape
      ? 'skip(tiny)'
      : shape.length ? `${shape.filter(x => x.pass).length}/${shape.length}` : '-';
    const cStr = color.length ? `${color.filter(x => x.pass).length}/${color.length}` : '-';
    if (shape.length) { shapeTotal++; if (shape.every(x => x.pass)) shapePass++; }
    if (color.length) { colorTotal++; if (color.every(x => x.pass)) colorPass++; }
    const sPick = shape[0] ? (shape[0].pass ? 'OK' : `→${shape[0].picked_zh || shape[0].match}`) : '';
    const cPick = color[0] ? (color[0].pass ? 'OK' : `→${color[0].picked_zh || color[0].match}`) : '';
    console.log(`  ${sp.key.padEnd(10)} ${sp.label.padEnd(6)} ${String(sp.px[0] + 'x' + sp.px[1]).padEnd(6)}  shape=${sStr.padEnd(10)} ${sPick.padEnd(14)}  color=${cStr.padEnd(5)} ${cPick}`);
  }
  console.log(`\n总计：剪影 ${shapePass}/${shapeTotal} · 彩色 ${colorPass}/${colorTotal}`);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const report = {
    scene: args.scene,
    timestamp: new Date().toISOString(),
    k: Math.min(args.k, manifest.species.length),
    trials: args.trials,
    seed: args.seed,
    models,
    summary: { shapePass, shapeTotal, colorPass, colorTotal },
    results,
  };
  const outPath = path.join(reportDir, `${args.scene}-${stamp}.json`);
  const latestPath = path.join(reportDir, `${args.scene}-latest.json`);
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(latestPath, JSON.stringify(report, null, 2) + '\n');
  console.log('报告已保存：' + path.relative(ROOT, outPath));
}

main().catch(e => { console.error(e); process.exit(1); });
