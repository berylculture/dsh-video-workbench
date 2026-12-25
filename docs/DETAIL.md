# 视频工作台

把一条内容创意或完整口播，做成可直接发布的 9:16 竖屏视频，并同时交付分镜、字幕、封面和发布文案。

## 能做什么

- **两种输入**：输入内容创意，由 AI 扩写成口播稿；或粘贴完整口播稿，原文逐字保留。
- **内容驱动场景**：每屏按语义选择匹配的动态场景（对立、过滤、汇聚、网络、破局、堆叠、门槛、档案、夜路、月份格、两道门等 18 类），中心词与标签来自该屏口播；同一风格下，不同内容会有不同画面。
- **视觉主题库**：内置「AI Lab · 明亮科技」「赛博高能预告」和「简笔手记 · 文艺纸本」（暖米纸、铅笔线、手写字体、简笔纸本风）。也可以用自然语言描述，生成新的可复用视觉体系。生成时会给出 3 张主题预览。
- **声音库**：内置 5 个固定音色（男声 / 女声，覆盖口播、播客与播音）；也可上传授权录音，克隆为「我的声音」。上传时可附参考文本，不附会自动转写。
- **自动生产**：AI 分镜 → 配音 → 时间轴 → 选曲与混音 → 逐帧渲染 → 编码 → 封面 → 分镜图 → SRT → 发布文案。
- **全部可预览**：视频、MOV、封面、分镜图、SRT、发布文案、音频都在项目页可直接预览和下载。

## 交付物

1. 1080×1920 / 30fps H.264 + AAC MP4
2. 同内容 MOV
3. 分镜 contact sheet
4. 烧录字幕 + SRT
5. 发布文案（标题备选、简介、章节、置顶评论、标签、音乐署名）
6. 抖音封面 9:16 与 3:4，PNG + JPG
7. 混音音轨

## 注意

- 创意输入和画面文案由 AI 生成，发布前请核对事实、数字与措辞。
- 上传克隆声音前，请确认你拥有该声音用于账号口播的授权。
- 默认配乐来自 Scott Buckley 曲库（CC BY 4.0），每次自动按情绪选曲并避免短期重复；发布文案与视频元数据会带上对应署名，请勿删除。
- 生成项目保存在 DSH 工作区的 `video-workbench-data` 目录中。
- 场景引擎是 Canvas 2D 参数化场景库，不照搬参考片里的巨碑 / 光环 / 核心群；主题决定视觉语言，内容决定画面结构。描述生成主题目前只生成配色 / 字体 / 材质 / 纹理规则，不生成新的场景类型。


### 3D 模式

- 创作页有「3D 模式」勾选；默认关闭。
- 开启后逐屏按 `slide.scene.type` 匹配专门的 3D 场景（threshold / gates / wave / shatter / filter / balance / stack / flow / split / network / prism / pulse / matrix）。每一屏都走 `assets/stage3d/` 的 Three.js / WebGL 舞台，不再按序号共用同一背景。
- `layoutReport` 仍检查 2D 主题布局；3D 渲染按时间轴替换镜头帧。
- 3D 模式写入 `project.style3d`，项目记录 `used3dSlides` / `renderMode`；封面与发布物料仍由当前主题的 2D 模板产出。

## 3D 画面校准（2026-12-20）

- 3D 光影基准来自 `Inbox/2026-12-14/cyber-full` 的黑曜石巨碑：深色金属实体、轮廓光、发光缝、反射地面、网格、薄雾、浮尘、Bloom、透视相机。**不是每屏都复刻石碑造型**。旧版按 `scene.type` 匹配 13 类 motif；2026-12-21 起主路径改为每屏由 `scene.design` 从口播内容生成专属 3D 构图（见下）。
- `assets/stage3d/scene.js` 新增 shared cinematic kit：`stageFloor`、`stageGrid`、`stageFloorGlow`、`stageBacklight`、`stageHalo`、`stageEmbers`；各 motif 用 `MeshStandardMaterial` / emissive / `EdgesGeometry` 发光轮廓替代纯线框。
- `assets/stage3d` 是唯一来源；cyber-narration-video skill 的 `assets/stage3d` 是实时软链指向它。两边不要维护两份 3D 引擎。

### 内容驱动灯光（2026-12-21）

`assets/stage3d/scene.js` 现在包含 `LIGHT_LOOKS`：13 个 motif 各自有独立的主光/轮廓光/核心点光/顶光颜色与强度、背景、雾密度、曝光、Bloom 和体积光强度。另有 `orbitRim`、`underFill`、`scanLight`、`godRay` 四组共享动态灯。`shatter` burst、`balance` 左右冷暖 sway、`prism` 光谱 hue、`pulse` 呼吸等按 `motif` 变化；不是只换 accent 色。

### 3D 封面重制（2026-12-21）

- `cover.js` 的 fit() 之前用 `scrollHeight > clientHeight+2`，由于 line-box 高度差总是触发，导致标题从 156px 被缩到 84px。改成用 Range 高度判断真实换行。
- 字号：9:16 标题 208px（3:4 176px），副标题 62px；`cover.themeLabel=''` 隐藏底部风格名。
- 3D 模式自动由 `stage3d/render_cover_background.cjs` 抓取一个语义锚点（gates/threshold/stack/pulse 的第一个镜头中点）的干净 3D 英雄帧作背景，再走 `render_cover.cjs` 叠字。

### 内容生成 3D 场景（2026-12-21）

- 旧 13 类 motif 变成 fallback；3D 模式默认为每屏运行 `generateSceneDesigns`：读整屏口播和标签，输出 `scene.design`（1–6 个 elements，位置/大小/颜色/旋转/运动/灯光/links）。`scene.js` 的 `ensureDesignRoot` + `animateDesign` 负责组装和运动。
- shapes: core/orb/ring/slab/cube/pillar/prism/cone/disk/shard/burst/wave/label；motion: breathe/sway/orbit/flow/pulse/burst/drift；label 使用 CanvasTexture sprite，可把口播关键词钉在 3D 物体上。
- Anthropic 项目已有 21 个手定 design（如同周三件事=三颗有名字的节点+三角环，内部守同一规则=两排带标签的块），`project.sceneDesignMode='content-generated'`。

### 主题接入3D与tone（2026-12-21）

`saveStage3dData` 写 `window.VW_THEME`；`scene.js` 按主题 palette/mode 重新映射 LIGHT_LOOKS 与 DESIGN_COLORS，并在 `theme.mode==='light'` 时降 Bloom/灯光/曝光、使用浅背景与深色字。`design.tone` 支持 cinematic/abstract/quiet/realistic/techno。几何形状新增 stair/tower/arch/lattice/ribbon，design 里还删掉了多数圆环、改用 slab/cube/pillar/arch/lattice/stair。

### 视觉评审回路（2026-12-22）

`lib/visual-critic.mjs` 在 3D 渲染后读每屏 45% 处的一帧，发给 OpenRouter 视觉模型，要求回答：拿掉标题后画面像什么、是否匹配导演的 `whatToSee`、质量分、问题和 pass/revise/fallback2d 裁决。结果写入 `project.visualCritique`，项目页新增「视觉评审」折叠面板。实测《AI 安全的账单》5 屏为 0/5 通过：平均匹配 12/100、质量 28/100，确认“几何块+标签”可读性问题。

### 2026-12-22 hero-shot 迭代

- 新增 `envelope` 节点：CanvasTexture 账单文字 + 弯曲细分纸面 + Box 厚度 + 背面纸材质。
- 第 5 屏设为 clean（关扫描线/颗粒）、关闭标签/副标题/角标，camera + exposure 可逐镜头控制。
- 盲测投票不稳定：同一张图 3 次评审出现 1 pass / 2 revise（最高 80/72），因此不把单次 pass 当通过；hero gate 需要多次一致或更强视觉模型复核。

### 混合成片 v1（2026-12-22）
- 新验收由用户定义：每屏画面不一致，不重复矩形/圆形/长方形低级图形；允许部分 2D。
- `p-mxxcbe4x-10e2` 最终：第1–4屏 2D stage（拱门、曲线、分割、大字），第5屏 3D 信封；1331帧 / 44.33s。
- 旧 `frames/` 备份为 `frames_original_all3d/`；新 `frames/full` 是混合帧。out 的 MP4/MOV/contact-sheet 已重编码。

### 事实核查：DeepSeek 官方联网搜索（2026-12-23）
`generateFactCheck()` 主路径调用 `deepseek-flash` + `tools:[{type:'deepseek_web_search'}]`（Chat Completions），读取 citations/server_tool_calls sources；失败才回落 Google News/Bing/360 RSS。GPT-Ada 项目试跑：5 supported / 0 contradicted / 0 unclear，72 citations。

### 初始“联网验证 → 终稿”门（2026-12-23）
`STEPS` 顺序改为 factcheck → plan → voice …；`runGeneration` 在读稿后执行 DeepSeek 联网 fact-check + reviseScriptFromFactCheck，写 `finalScript` 后以 status=`needs_review`/progress=12 暂停返回。UI 显示终稿与改稿记录，点击确认调用 `POST /projects/:id/approve-script` 才继续。实测 GPT-Ada 片段：查出错 claim，终稿从“原子 2.1→5倍”改为“5倍；2.1倍是 Astra 对照”，随后停住等确认（未自动配音）。

### 项目删除与手工修改终稿（2026-12-24）
- 项目列表卡片和详情页有「删除」；`DELETE /projects/:id` 在任务运行中返回 409，完成后会删除 `projects/<id>/` 整个目录（二次 confirm）。
- `needs_review` 详情有「修改终稿」→ textarea →「保存终稿」，保存后清空旧 factCheck 并保持待确认；确认后才会继续。
- 已完成/失败项目也可改终稿：会作废旧分镜/Shot Program/成片，清空派生字段（含 slideGroups）并重新联网核查、重新制作。

### 第一次 GPT6.3 方法论：逐屏专属 Shot Program 3D（2026-12-25 定稿）
新建项目统一写 `visualEngine:'shot-program'`；`style3d` 为真时以 `forceMedium:'3d'` 为 15 屏写各自完整的 Three.js 场景代码（不是 `scene.design` 基础几何，也不用旧 `scene.type`）。每屏的构图、机位、灯光、材质、环境、粒子/后期都按这屏内容重新设计；**不复用**旧环境贴图、星野、固定 Bloom/glitch/scanline 资产；`env:false`；2D 大标题/HUD/字幕/数据与3D主视觉分层。验收跟第一次参考帧 72/58 对照，整组平均 match≥70、quality≥58；critic 的 `verdict=revise` 不等于不达标。

**实跑**：`p-my0w8l1h-20f2`（「AI产品三问，答不上就停」）15/15 屏专属 3D，129.088s，1080×1920/30fps，MP4/MOV 及封面/字幕/发布文案已生成。15 屏评审平均约 76.5/63.5。流程与三屏记录：`docs/PER-CONTENT-3D.md`；三屏样张：`projects/p-my0w8l1h-20f2/review/per-content-3d-v2/`。`p-stage3dcheck` 是已弃用的 scene.design 3D 对照，不再作为新项目默认。


### 主题层与手部修正（2026-12-25）
- `shotPrograms.timeline.json` 的每个 program 上挂 `theme` 快照；shotlab 用主题的 ink/accent/highlight/muted 与 displayFont 渲染 HUD，`api.theme` 和 `api.colors` 也来自主题。
- 项目详情新增「换主题并重做画面」(`POST /projects/:id/theme`)：保留 audio/timeline、shotPrograms、slideGroups；只作废旧封面/成片并走 Shotlab 主题调色重渲（theme retint）。不重新让模型写场景代码。
- 第1屏的穿西装手与第12屏的 PM 手模型已从代码中删除；保留木柄印章与悬停钢笔。重渲后两屏 critic 78/62。
