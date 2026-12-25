> 2026-12-25：**Shot Program 3D 已重新成为新项目的 3D 默认**。第一次 GPT6.3 的已验证方法是逐屏写专属 Three.js 场景代码（不是 `assets/stage3d` 的 `scene.design`），2D 标题/HUD/字幕/数据叠层。`visualEngine:'shot-program'`、`style3d:true` 时 pipeline 会以 `forceMedium:'3d'` 生成 15 屏 3D。逐屏构图/机位/灯光/材质/环境/粒子/后期都按该屏内容决定；不复用旧 envMap、星野和固定 Bloom/glitch/scanline 资产；`env:false`，需要发光才开该屏自己的 Bloom。验收：与第一次参考帧（match 72 / quality 58）对照，整组 avg match≥70 & avg quality≥58。证据和完整流程见 `docs/PER-CONTENT-3D.md`。

# Shot Program v1 — 2D/3D 都不再从固定元素里选

## 原则
- 旧 2D 的 `scene.type`（threshold/gates/pulse…）和旧 3D 的 `shape` 白名单（core/slab/orb…）不再是主路径。
- 导演层先给每屏 `whatToSee`，再生成这一屏独有的 Shot Program（绘制/搭建代码 + 参数）。
- 可复用的不是某一个形状，而是导演方法、渲染 API、CC0 素材和视觉评审。
- 免费、无需 Blender：Chromium + Canvas2D/SVG + Three.js（WebGL）+ Poly Haven CC0 素材。

## 数据
```json
{
  "version": 1, "screen": 2, "whatToSee": "...",
  "medium": "2d", "build": "canvas2d",
  "code": "ctx/three 绘制或搭建代码，只属于这一屏"
}
```
- 2D：`canvas2d` 的 code 接收 `api={ctx,W,H,colors}`，可自由画 path、文字、数据、gradient、pattern。
- 3D：`three` 的 code 在 Three.js 场景里创建任意 BufferGeometry / ExtrudeGeometry / LatheGeometry / TubeGeometry / ShaderMaterial；已接入 Shotlab 渲染、语法门与 `deepseek_web_search` 之后的视觉评审→修改→2D 兜底。
- 旧 `scene.design` 可保留为 legacy，但新管线不再把它的 shape 作为设计答案。

## 闭环
1) `generateDirectorTreatment` → 2) `generateShotPrograms`（每屏一份代码）→ 3) 程序在本地 HTML 渲染（先 1080×1920 单帧）→ 4) `visual-critic` 看“拿掉标题像什么”并给修改意见 → 5) 改代码重跑（最多2轮）→ 6) 仍不过时的同套自由 2D 程序兜底 → 7) 好镜头扩到整片。

## 首个验证
`Inbox/2026-12-22/GPT-Ada-video/shotproof/shot_02.json`：GPT-Ada 第2屏「这次发的不是模型，是分发方式」。
Canvas2D 自由程序画出一扇带审批名单和“申请/审核/通过”的闸门 —— 没有调用 `scene.type`，也没有调用旧 shape 列表。

## 自动入口（round 5；2026-12-24 已验证）
`lib/shot-program.mjs` exports `generateShotProgram()` and `generateShotPrograms({slides,groups,theme,director})`.
新建项目现在一律 `visualEngine='shot-program'`；`pipeline.mjs` 在导演之后逐屏生成、在 Shotlab 渲染、用 DeepSeek Vision 视觉评审→修改→（必要时）逐屏 2D Shot Program 兜底。旧 `scene.type` 3D 轮廓只保留给旧项目。
验证：GPT-Ada 15 屏成片（14×2D + 1×3D Shot Program，145.4s）与「AI产品算错账，面试必凉」19 屏（强制 3D 评审失败 → 19×2D 兜底，160.7s，已 done）。

## 文字版式红线（强制）
画面内所有文字不能重叠、互相遮挡、被线条穿过、被画框边缘裁切；同一句话不要重复两次；不要页脚小字；主内容至少距底边120px；宁可删除标签。自动化生成 prompt、修改 prompt、工作台 UI 与 skill 都写了这一条。

### measureText 陷阱（2026-12-23）
`measureText()` 必须和最终绘制使用同一个 `ctx.font`。先在 96px 画 1.89×，再把 font 改成 24px 去测宽度并摆「倍级提升」，会让小字压进大数字。生成后逐帧看；发现叠字就删标签/重测/重排，再重渲。
