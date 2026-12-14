# 物种盲测验收与像素化工具链（`tools/verify/`）

用「防偷看盲测」客观检验每个像素物种是否一眼可辨，并提供「白底科学标本图 → 无白边像素精灵」辅助管线，保证全息纯黑底下的轮廓辨识度与真实配色。

## 目录结构

```text
pixel-fish-tank-amazon/gallery/     # 亚马逊参考图库（42 种，Wikimedia Commons 自由许可）
pixel-fish-tank-reef/gallery/       # 珊瑚礁参考图库（28 种，含 4 种常驻观赏鱼 NPC）
pixel-fish-tank-deep-sea/gallery/   # 深海参考图库（26 种）

tools/verify/
├── export.html                     # 从场景 specimens 导出黑底彩色图、白底剪影图与联系表 ZIP
├── judge.mjs                       # 18 选 1 无工具单轮盲测裁判 CLI（ffmpeg 3×2 编号拼板）
├── pixelize.py                     # 白底图洪泛抠图 + 零白边区域平均像素化 + 调色板量化
├── zip.js                          # 浏览器端零依赖 ZIP 打包器（export.html / sheet.html 共用）
└── gallery/
    ├── sheet.html                  # Wikimedia Commons 参考图库采集、预览与打包页
    ├── amazon.species.js           # 亚马逊物种清单与选图锁定
    ├── reef.species.js             # 珊瑚礁物种清单与选图锁定
    └── deep-sea.species.js         # 深海物种清单与选图锁定
```

生成物 `tools/verify/out/`（导出的精灵 PNG）与 `tools/verify/reports/`（盲测 JSON 报告）已加入 `.gitignore`，不随仓库提交。

## 盲测规则与防偷看设计

1. **无工具单轮 API 调用**：`judge.mjs` 通过本机 PCICW 网关（动态从 `:8877/config/real_models` 解析模型别名，不硬编码）发起无历史、无工具的单轮 `/v1/messages` 请求，裁判接触不到本地文件系统、文件名或任何物种列表。
2. **3×2 黄色编号拼板（默认 `K = 18`）**：每次抽题将目标物种与随机干扰项打乱为 18 选 1，由 `ffmpeg` 拼成 3 张 3×2 网格图并把 `#1..#18` 直接烧录在每格顶部黑条，杜绝多图序号错位，同时大幅压缩视觉 token。
3. **发送前泄漏自检**：`assertNoLeak()` 扫描请求体所有文本块，若命中图库中任一拉丁学名、英文俗名、中文名、文件名或 `specimen` 键则直接中止。
4. **双裁判分工**：
   - **剪影（`shape`）**：纯黑剪影铺在纯白底上（彻底抹掉花纹与配色），交由 **智谱GLM Coding Plan 5.3f** 判定；同属/同科轮廓不可分的近缘种在图库清单中标注 `shape` 同形组。体积极小的群游/底栖小鱼（如宝莲灯、食人鱼、青魔、红绿灯、鼠鱼、灯笼鱼）标记 `shape: false`，跳过剪影验收。
   - **彩色（`color`）**：全息黑底彩色像素图，交由 **火山方舟 Img Min Agent** 判定，必须精确命中目标物种（Top-1）。

## 常用命令

```powershell
# 1. 导出某个场景的标本图：在浏览器打开 export.html?scene=<场景目录>，下载 ZIP 解压到 tools/verify/out/<场景目录>/

# 2. 运行盲测（默认 18 选 1，剪影 + 彩色）
node tools/verify/judge.mjs --scene pixel-fish-tank-amazon --k 18 --trials 1 --concurrency 2
node tools/verify/judge.mjs --scene pixel-fish-tank-reef --k 18 --trials 1 --concurrency 1
node tools/verify/judge.mjs --scene pixel-fish-tank-deep-sea --k 18 --trials 1 --concurrency 1

# 3. 仅重测指定物种或单一模式
node tools/verify/judge.mjs --scene pixel-fish-tank-reef --only clown,tang --mode shape --k 18 --concurrency 1

# 4. 白底科学标本图转无白边像素精灵（预览 PNG + palette/rows JSON）
D:/PROJECTS/PCICW/.venv/Scripts/python.exe tools/verify/pixelize.py input.png --width 36 --colors 10 --out-preview out.px.png --out-json out.px.json
```

## 白底文生图 → 像素精灵工作流（最佳实践）

实测对比「普通正侧面图 / 科学图鉴形态标本图 / 自然史摄影照」三类提示词后，**科学图鉴标准正侧面形态标本图**效果最稳定（零透视畸变、各鳍完全舒展、白腹自带细轮廓线不易被抠穿）：

- **常规侧视物种**（鱼、海龟、鲨鱼）：
  `请直接生成图片：<中文名>（<拉丁学名>）的科学图鉴标准正侧面形态标本图，纯白背景，严格0度水平正侧视，鱼头朝右，<1句关键解剖与配色特征>，各鳍完整舒展无透视畸变，轮廓清晰，无标尺无文字`
- **宽翼扁平物种**（珍珠魟、蝠鲼）：将角度改为 `微微斜侧视（约20度角）`，同时展现翼展/盘面斑纹与尾鞭。
- **像素化后必做手工微调**：
  1. **画龙点睛**：区域平均降采样会冲淡眼珠，大中型生物手工补点 **1 像素** 清晰眼珠即可，无需臃肿多像素眼眶。
  2. **还原细线特征**：猫鱼长须、蝠鲼鞭尾、乌贼长触腕、七彩蓝纹等在降采样中易断裂或变灰，需按 1px 单独补回或由代码动态绘制。
  3. **全息黑底保护**：任何深暗部位须抬升至 `#000000` 以上（如巨脂鲤深色腹鳍、蓝吊黑色调色板斑、蝠鲼深蓝翼面），避免在全息黑底上“隐身”。

## 当前验收结果（K = 18，Top-1 严格通过）

| 场景 | 物种数 | 剪影（GLM 5.3f） | 彩色（Img Min Agent） | 说明 |
| :--- | :---: | :---: | :---: | :--- |
| `pixel-fish-tank-amazon` | 9 | **7 / 7** | **9 / 9** | `piranha`、`tetra` 小鱼仅测彩色 |
| `pixel-fish-tank-reef` | 10 | **7 / 7** | **10 / 10** | `chromis`、`neon`、`cory` 小鱼仅测彩色 |
| `pixel-fish-tank-deep-sea` | 6 | **5 / 5** | **6 / 6** | `lantern` 小鱼仅测彩色 |
| **合计** | **25** | **19 / 19 (100%)** | **25 / 25 (100%)** | 全部通过 |
