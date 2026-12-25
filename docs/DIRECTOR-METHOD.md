# 视频工作台 · 导演方法论（Director Method）

可复用的不是 3D 场景库，而是导演的思考、取舍和验收方式。

1. 读全文：这一条片的**核心判断**是什么，观众看完要记住哪一句话？
2. 定视觉命题（Visual Thesis）：一个统领全片的主导意象，以及它的空间、材质、光。
3. 分拍（arc）：每一段是钩子、证据、风险、转折还是反问；强度从 0–100，允许留白。
4. 逐镜指令：每屏的 `function / whatToSee / medium / form / camera / light / motion / tone / intensity`。
5. 取舍：不是每屏都 3D、都炫、都高能；需要时用 2D、排版、静帧或纯光。
6. 3D 执行：根据导演每屏的命题再设计对象/几何/材质/灯光/镜头；不以形状反推内容。
7. QA：去掉标题还能一眼看懂；质感达标；相邻屏不重复同一个修辞。
8. 复盘：记录哪些画面命题成立，哪些失败；沉淀的是规则，不是固定画面。

## 数据结构

`project.director`:

```json
{
  "thesis": "整片一句话判断",
  "visualThesis": "一个主导意象 + 空间/材质/光的性格",
  "visualLanguage": ["视觉手法 4–6 条"],
  "avoid": ["不要做什么 3–5 条"],
  "arc": [{"label":"钩子","intent":"...","intensity":85}],
  "shots": [{"i":1,"function":"钩子","whatToSee":"一眼看到什么","medium":"3d","form":"具体物件","camera":"...","light":"...","motion":"...","tone":"cinematic","intensity":85}]
}
```

`generateDirectorTreatment()` 在分镜（plan）之后、`generateSceneDesigns()` 之前运行。每屏的导演指令会进入场景设计 prompt；`scene.design` 是执行层，不是方法论本身。
