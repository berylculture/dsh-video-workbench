# 第一次 GPT6.3 方法论 · 逐屏专属 3D Shot Program（2026-12-25）

## 结论
第一次 GPT6.3 好看，不是因为它有一个更好的“固定 3D 模板”，而是因为它是 **2D 标题/HUD/字幕/数据 + 逐屏专属 3D 场景代码 + 逐屏决定的光/材质/环境/后期** 的分层合成。后来把 3D 简化成 `assets/stage3d` 的 `scene.design` 基础几何拼装，达不到第一次的画质。2026-12-25 起，新项目 3D 回到逐屏专属 Shot Program。

## 工作台路径
- `visualEngine: 'shot-program'`（新项目统一）
- `style3d=true` → `generateShotPrograms(..., forceMedium:'3d')`，每屏完整 Three.js 代码
- 2D 标题/HUD/字幕由 shotlab 叠加
- `env:false` 关闭共享环境贴图；不预置星野；Bloom/glitch/scanline 只在内容需要时按屏设置
- 每屏可单独设置 `titleSize/titleTop/subTop/subSize/subColor/bloomStrength/bloomRadius/bloomThreshold/glitch/grain/scan`
- `sanitizeShotProgram` 保留这些逐屏视觉字段

## 验收规则
- 第一次 GPT6.3 参考帧：match 72 / quality 58
- 整组 **avg match ≥70 且 avg quality ≥58**；critic `verdict=revise` 不作为唯一门槛
- 先三屏对照，后全片

## 本次结果
- 项目：`p-my0w8l1h-20f2` 「AI产品三问，答不上就停」
- 15/15 屏专属 3D，129.088s，1080×1920 / 30fps
- 15 屏评审平均约 **76.5 / 63.5**
- 15 段 `shotPrograms` 已存进 `project.json`，可复用/可重渲
- 三屏样张：`review/per-content-3d-v2/`（08=78/62、04=72/58、09=62/58，平均70.7/59.3）

## 怎么再写一屏
1. 读这一屏的口播 + 标题 + whatToSee，先定一个只属于这一屏的物象/空间（不是通用 ring/cube 摆放）。
2. 写完整 Three.js 代码（`api.THREE/scene/camera/renderer/W/H/t/colors/text`）：机位、灯光、材质、环境、粒子、运动都从这屏出。
3. 用 shotlab 渲染 + critique；跟第一次参考帧/上一版比；不合格就改构图重渲。
4. 如果该屏需要 2D 信息层，交给 shotlab 的标题/HUD/字幕层，3D 代码不再重复画标题。
5. 三屏过线后再铺整片。不要把 `scene.design` 基础几何拼装或旧 `scene.type` 拿回来。


## 主题层（2026-12-25 补）
- 每个 shot render 都带 `program.theme`：`palette`（bg/bg2/ink/muted/accent/accent2/highlight/panel/border）、`mode`、`displayFont`、`material`、`texture`、`styleNotes`。
- Shotlab HUD 的颜色与标题字体来自主题；`api.theme` 暴露给 2D/3D 代码，`api.colors` 也映射到主题。
- 代码生成 prompt 明确要求通过 `api.theme.palette` 取色，不硬编码第一版青/琥珀/深蓝。
- 项目详情新增「换主题并重做画面」调用 `POST /projects/:id/theme`：保留已验证的 shotPrograms 与 slideGroups，只作废旧封面/成片字段，配音和时间轴沿用；Shotlab 的 theme retint 对场景背景/材质/灯光/HUD 做主题 palette 重映射后全片重渲。不重新让模型写场景代码。
- 验证：原 15 屏代码在「深绿实验室」下第4屏重染后仍保留阀门构图与元素；light 主题改用 canvas `invert+hue-rotate` + 主题 HUD 色，04/08/14 三屏试渲成立。
