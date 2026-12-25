# stage3d — 视频工作台共享 3D 舞台

`assets/stage3d` 是工作台和 cyber-narration-video skill 共用的唯一 3D 引擎（skill 侧用软链指向这里）。

## 文件

- `index.html` — 1080×1920 舞台壳（标题、标签 chips、字幕、HUD）
- `scene.js` — Three.js 场景、13 类内容语义 motif、cinematic lighting kit、Bloom、时间驱动 `window.setTime(t)`
- `render_frames.cjs` — Playwright 逐帧渲染（环境：`STAGE_DIR`、`OUTDIR`、`START`、`END`）
- `lib/` — three.min.js / EffectComposer / UnrealBloomPass 等

## 数据

`data.js` 写入 `window.SCREENS = [...]` 和 `window.TOTAL`。每屏字段：`idx kicker group motif motifLabel labels title accent sub dur start cues`。

- `motif` 必须按 `slide.scene.type` 逐屏匹配，禁止按序号分组或全片同一背景
- `group` 只用于 accent 配色索引（0–3）
- `cues` 的 `s/e` 是相对该屏的**秒**
- `labels` 是口播里的 2–3 个短词，渲染成标签 chip

13 个 motif：threshold 边界、gates 门口、wave 波动、shatter 扩散、filter 筛选、balance 天平、stack 层叠、flow 流转、split 分裂、network 网络、prism 折射、pulse 脉冲、matrix 矩阵。

## 光影标准

参考 `Inbox/2026-12-14/cyber-full` 的黑曜石巨碑：深色金属实体 + 边光/发光缝 + 反射地面/网格 + 薄雾/浮尘 + Bloom + 透视相机慢推。每个 motif 有不同主体但共享这套光影底座；不要退回纯细线框图。

## 渲染

```bash
NODE_PATH=<node_modules> STAGE_DIR=<project>/stage3d OUTDIR=<project>/frames3d/full \
  START=0 END=1270 node render_frames.cjs
ffmpeg -framerate 30 -start_number 0 -i frames3d/full/f_%05d.png -i audio/mix_full.wav -t <TOTAL> \
  -c:v libx264 -preset slow -crf 15 -pix_fmt yuv420p -profile:v high -level 4.2 -g 60 -bf 2 \
  -c:a aac -b:a 256k -ar 48000 -ac 2 -shortest out.mp4
```

## 内容驱动灯光（2026-12-21）

`scene.js` 的 `LIGHT_LOOKS` 为 13 个 motif 各定义一套光照配置：key / rim / core / top 方向光与点光配色、强度、背景、雾密度、曝光、bloom、floor/beam/ember 强度。运行时：

- `orbitRim` 点光绕主体运动，`underFill` 补底光，`scanLight` 做局部扫描聚光，`godRay` 是可见锥形体积光；
- `shatter` 有爆炸瞬间的暖色点光 burst + 红灯抖动；`balance` 左右冷暖光随天平摆动；`prism` hue 随时间流转；`pulse` 核心呼吸；`threshold/gates/wave/filter/stack/split/matrix` 都有各自的扫描光/扫光方向与节奏；
- 背景色、雾、曝光、Bloom 也随语义变化，不再是全片一套灯光。

新增/修改 motif 时，同步在 `LIGHT_LOOKS` 里给它一套有性格的灯光配置。

## 3D 封面

3D 模式下自动抓一帧干净 3D 英雄画面作封面底图：

```bash
node render_cover_background.cjs <stage3dDir> <stageDir>/cover-bg.jpg <timeSec>
```

把它写到 `window.VW_STAGE.cover.heroImage = 'cover-bg.jpg'`，`render_cover.cjs` 会叠加全新大字封面（9:16 标题 208px，3:4 176px，自动检测换行，不再误缩到 84px）。`cover.themeLabel=''` 可隐藏底部风格命名；`cover.kicker` 用内容语义（如 `AI 安全 / 竞争`）。

## 内容生成场景（2026-12-21，取代 13 类预设）

3D 模式不再用 `scene.type → motif` 选预设。每个 slide 可带 `scene.design`，由 `generateSceneDesigns()`（lib/story.mjs）读该屏口播文本后自己设计，再由 `scene.js` 的 `makeDesignShape` 组装：

```json
{"tag":"三线同周","concept":"三颗独立节点呈三角","motion":"breathe","light":"network",
 "elements":[{"shape":"core","position":[-4,1.5,0],"size":1.15,"color":"cyan","label":"OpenAI 安全线"},...],
 "links":[[0,1]]}
```

- shapes: `core orb ring slab cube pillar prism cone disk shard burst wave label`
- motion: `breathe sway orbit flow pulse burst drift`
- light: 仍可引用 `LIGHT_LOOKS` 的 13 种灯光性格
- `lightLook` 独立于场景构造；旧 `motif` 仅作为没有 `design` 时的兼容 fallback。
- `saveStage3dData()` 把 `design` / `lightLook` / `motifLabel`（优先 design.tag）写进 `window.SCREENS`。
- 每个 design 支持 `links`（elements 下标对）和元素的 `label` 文字牌（Canvas sprite），真正把口播内容放进 3D 空间。

## 主题接入与 tone（2026-12-21）

- `data.js` 现在带 `window.VW_THEME = {palette, mode, displayFont, texture, decor}`；`scene.js` 用主题 accent / accent2 / highlight / ink 重着色灯光、design 色板、背景和标题 CSS。
- 浅色主题（AI Lab、纸本）用单独的 light-mode：低 Bloom、低背景光、低曝光、浅色地面 + 深色字；暗色主题仍保持石碑式暗场。
- `design.tone` 可取 `cinematic / abstract / quiet / realistic / techno`，会改变灯光强度、雾、曝光、Bloom、体积光比例，让内容有“高能/安静/现实/抽象”的区别。
- shapes 已扩充到：core orb ring slab cube pillar prism cone disk shard burst wave label stair tower arch lattice ribbon。
- 设计先按语义画形，不再默认用球/圆环：能用门、台阶、塔、拱门、晶格、环带就用。
