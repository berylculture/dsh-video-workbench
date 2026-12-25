import { deepseekJson } from './llm.mjs';

export const BRAND = '不上班的产品经理';

// A scene is a visual translation of the sentence, not a layout slot. The
// allowed scene types are broad semantic instruments; the model chooses one
// per slide and rewrites every label from the actual narration.
export const SCENE_TYPES = {
  orbit: { label: '核心轨道', min: 2, max: 4, hint: '一个核心与外围因素：emphasis 是核心词，labels 是 2–4 个卫星节点的短标签' },
  split: { label: '对立裂缝', min: 2, max: 2, hint: '两种立场 / 误区与真相 / 新旧对立：labels 依次是左、右两侧' },
  stack: { label: '层级堆叠', min: 3, max: 5, hint: '多层结构 / 基础 / 地基：labels 按从下到上排列' },
  flow: { label: '路径流程', min: 3, max: 4, hint: '步骤、路径、连续阶段：labels 按执行顺序排列' },
  filter: { label: '过滤提纯', min: 2, max: 3, hint: '大量信息被筛选成少量结论：labels 依次是输入 / 过滤动作 / 输出' },
  balance: { label: '权衡天平', min: 2, max: 2, hint: '两种力量、代价或取舍：labels 依次是左、右两侧' },
  wave: { label: '波动趋势', min: 1, max: 2, hint: '数据、概率、节奏或趋势：labels 是 1–2 个注释，emphasis 是关键数字或词' },
  network: { label: '关系网络', min: 3, max: 4, hint: '节点、生态、系统：labels 是节点短标签，emphasis 是中心词' },
  prism: { label: '汇聚分流', min: 2, max: 4, hint: '多路汇聚成一条，或一条分成多路；另给 direction=converge|split，labels 标注两侧' },
  threshold: { label: '门槛入口', min: 1, max: 2, hint: '门槛、选择、通向下一步：labels 是入口前后的注记，emphasis 是中心词' },
  shatter: { label: '破局冲击', min: 1, max: 2, hint: '误区被打破、认知反转、冲击：labels 是 1–2 个注记，emphasis 是中心词' },
  timeline: { label: '时间演进', min: 3, max: 4, hint: '过去—现在—未来或多阶段变化：labels 按时间顺序排列' },
  matrix: { label: '模式矩阵', min: 0, max: 2, hint: '系统、概率空间、多格结构：labels 可选 0–2 个注记，emphasis 是中心词' },
  pulse: { label: '强符号收束', min: 0, max: 2, hint: '单一关键词、数字或问题收束：labels 可选 0–2 个，emphasis 是核心词或数字' },
  archive: { label: '档案回看', min: 2, max: 4, hint: '把大量对话记录 / 文件 / 档案翻出来复盘：emphasis 是计数或归档关键词，labels 是 2–4 条索引或档案标签' },
  road: { label: '夜间赶路', min: 1, max: 2, hint: '开车 / 赶路 / 方向感：labels 是 1–2 个路边注记，emphasis 是中心词' },
  calendar: { label: '月份格子', min: 0, max: 4, hint: '一段时间被逐月、逐格盘点：labels 是 0–4 个随手写下的关键词，按从左到右、从上到下阅读' },
  gates: { label: '两扇关门', min: 2, max: 2, hint: '两重门槛 / 被挡住的筛选：labels 是两块门牌（如「学历」「年龄」）' },
};

export function normalizeNarration(text) {
  return String(text || '')
    .replace(/^\ufeff/, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function spokenChars(text) {
  return (String(text || '').match(/[\u4e00-\u9fffA-Za-z0-9]/g) || []).length;
}

function sentenceUnits(flat) {
  const units = flat.match(/[^。！？!?]+[。！？!?]+[”’」』）)]*|[^。！？!?]+$/g) || [flat];
  return units.map((item) => item.trim()).filter(Boolean);
}

function splitLongUnits(units) {
  const result = [];
  for (const unit of units) {
    if (spokenChars(unit) <= 46) {
      result.push(unit);
      continue;
    }
    const parts = unit.match(/[^，；：]+[，；：]?/g) || [unit];
    result.push(...parts.map((part) => part.trim()).filter(Boolean));
  }
  return result;
}

function partitionUnits(units, n) {
  if (n <= 1) return [units.join('')];
  const weights = units.map(spokenChars);
  const groups = [];
  let index = 0;
  for (let group = 0; group < n - 1; group += 1) {
    const left = n - group;
    const remaining = weights.slice(index).reduce((a, b) => a + b, 0);
    const target = remaining / left;
    let sum = 0;
    const part = [];
    while (index < units.length - (left - 1)) {
      sum += weights[index];
      part.push(units[index]);
      index += 1;
      if (sum >= target) break;
    }
    if (!part.length) break;
    groups.push(part.join(''));
  }
  if (index < units.length) groups.push(units.slice(index).join(''));
  return groups.filter(Boolean);
}

/**
 * Split narration into slides without changing its words. The caller writes
 * these groups back as paragraphs separated by blank lines, so every Chinese
 * character, Latin token and punctuation mark remains accounted for.
 */
export function groupNarration(text, theme = {}) {
  const normalized = normalizeNarration(text);
  const flat = normalized.replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
  const dense = theme.pace === 'dense';
  let units = sentenceUnits(flat);
  if (!units.length) units = [flat];
  let target = Math.max(1, Math.round(spokenChars(flat) / (dense ? 34 : 46)));
  target = Math.min(dense ? 28 : 8, target);
  let groups = partitionUnits(units, Math.min(target, units.length));
  if (!groups.length) groups = [flat];
  // If a single very long sentence became a lonely slide, subdivide at commas.
  if (groups.length === 1 && spokenChars(flat) > (dense ? 70 : 100)) {
    const parts = splitLongUnits(units);
    if (parts.length > units.length) {
      const n2 = Math.min(dense ? 24 : 7, Math.max(2, Math.round(spokenChars(flat) / (dense ? 34 : 46))));
      groups = partitionUnits(parts, Math.min(n2, parts.length));
    }
  }
  return groups;
}

function cleanText(value, max = 80) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function printableCharCount(text) {
  return spokenChars(text) + (String(text).match(/[，。！？：；,.!?:;、]/g) || []).length;
}

function chooseAccent(title, candidate) {
  const value = cleanText(candidate, 24);
  if (!value || !title.includes(value)) return '';
  if (printableCharCount(value) < 2) return '';
  return value;
}

const SCENE_RULES = [
  [/开车|油门|赶路|方向盘|驾驶|后座|这条路/, 'road'],
  [/九千|二十二万|消息|对话记录|厚厚的档案|打开那份记录|记录里|翻了一遍|翻了一遍/, 'archive'],
  [/学历|年龄|两道门|两扇门|两道门.*关|都关着/, 'gates'],
  [/[四五六七八九十]+月|月份|一格一格|逐月|这一年|年初|年底/, 'calendar'],
  [/不是.{0,18}而是|对立|相反|对比|误区|误解|以为/, 'split'],
  [/基础|层级|层次|地基|结构|堆叠|一层|底层|上层/, 'stack'],
  [/第一步|首先|然后|接着|最后|步骤|流程|路径|先.{0,12}再|从.{0,10}到/, 'flow'],
  [/筛选|过滤|只留|摘录|提取|证据|噪声|留下/, 'filter'],
  [/权衡|取舍|代价|一方面|另一方面|天平|得失/, 'balance'],
  [/数据|概率|趋势|增长|下降|比例|多少|百分/, 'wave'],
  [/网络|生态|连接|关联|关系|节点|系统|团队|知识库|父母|家人|女儿|妻子|家里/, 'network'],
  [/汇聚|融合|合成|拆分|分发|翻倍|一条.{0,5}多/, 'prism'],
  [/门槛|选择|决定|下一步|通向|入口|你来定|你来选|评论区|陌生人|掌声|被看见/, 'threshold'],
  [/打破|破碎|崩塌|爆炸|冲击|反转|误区|不是.{0,8}而是/, 'shatter'],
  [/过去|现在|未来|历史|演变|时间|当时|后来/, 'timeline'],
  [/矩阵|模式|规律|网格|重复|结构化/, 'matrix'],
  [/核心|本质|关键|为什么|关键在|围绕/, 'orbit'],
];

const SCENE_CYCLE = ['orbit', 'split', 'flow', 'network', 'prism', 'threshold', 'shatter', 'timeline', 'matrix', 'pulse', 'archive', 'calendar', 'road', 'gates'];

function sceneChunks(narration) {
  return String(narration || '')
    .replace(/\s+/g, ' ')
    .split(/[，。！？；：,.!?;:、\n]/)
    .map((part) => part.replace(/^[\s“”"'‘’（）()【】\[\]—\-]+|[\s“”"'‘’（）()【】\[\]—\-]+$/g, '').trim())
    .filter((part) => spokenChars(part) >= 2)
    .map((part) => part.length > 13 ? part.slice(0, 13) : part);
}

function fallbackSceneType(narration, index) {
  for (const [pattern, type] of SCENE_RULES) {
    if (pattern.test(narration)) return type;
  }
  return SCENE_CYCLE[index % SCENE_CYCLE.length];
}

function fallbackSceneLabels(type, narration, title, accent) {
  const chunks = sceneChunks(narration);
  const meta = SCENE_TYPES[type] || SCENE_TYPES.pulse;
  const count = Math.min(meta.max, Math.max(meta.min, type === 'flow' ? 3 : type === 'stack' ? 4 : type === 'timeline' ? 3 : type === 'network' ? 3 : 2));
  let labels = [...new Set(chunks)].slice(0, count);
  const defaults = [accent, title, '关键信息', '下一步', '结果'].map((x) => String(x || '').trim()).filter(Boolean);
  for (const fallback of defaults) {
    if (labels.length >= count) break;
    if (!labels.includes(fallback)) labels.push(fallback.length > 13 ? fallback.slice(0, 13) : fallback);
  }
  return labels.slice(0, count);
}

function fallbackScene(narration, index, title, theme = {}, accent = '') {
  const type = fallbackSceneType(narration, index);
  const meta = SCENE_TYPES[type] || SCENE_TYPES.pulse;
  const labels = fallbackSceneLabels(type, narration, title, accent);
  const emphasisSource = accent || title || narration;
  const emphasis = cleanText(emphasisSource, 14) || '关键';
  return {
    type,
    labels,
    emphasis,
    idea: `从本屏口播自动提取的${meta.label}画面`,
    ...(type === 'prism' ? { direction: /拆|分|多/.test(narration) ? 'split' : 'converge' } : {}),
  };
}

function normalizeScene(raw, narration, title, accent, theme = {}, fallback) {
  const fb = fallback && SCENE_TYPES[fallback.type] ? fallback : fallbackScene(narration, 0, title, theme, accent);
  const supplied = raw && typeof raw === 'object' && SCENE_TYPES[raw.type] ? raw : null;
  const type = supplied ? supplied.type : fb.type;
  const meta = SCENE_TYPES[type];
  const fallbackLabels = fallbackSceneLabels(type, narration, title, accent);
  let labels = Array.isArray(supplied && supplied.labels)
    ? supplied.labels.map((label) => cleanText(label, 16)).filter(Boolean).slice(0, meta.max)
    : [];
  for (const label of fallbackLabels) {
    if (labels.length >= meta.min) break;
    if (!labels.includes(label)) labels.push(label);
  }
  labels = labels.slice(0, meta.max);
  const emphasis = cleanText(supplied && supplied.emphasis, 16) || cleanText(accent || fb.emphasis || title, 16) || '关键';
  const direction = type === 'prism'
    ? ((supplied && supplied.direction === 'split') || fb.direction === 'split' ? 'split' : 'converge')
    : undefined;
  return {
    type,
    labels,
    emphasis,
    idea: cleanText(supplied && supplied.idea, 160) || fb.idea || '',
    ...(direction ? { direction } : {}),
  };
}

export function fallbackSlideMeta(groups, theme = {}) {
  return {
    videoTitle: '',
    cover: { lines: [], accent: '', sub: '', kicker: '', meta: '完整解析' },
    slides: groups.map((narration, index) => {
      const flat = narration.replace(/\s+/g, ' ').trim();
      const first = (flat.split(/[。！？!?]/)[0] || flat).trim();
      let title = first.slice(0, 18);
      if (title.length > 15) title = title.slice(0, 15);
      const scene = fallbackScene(flat, index, title, theme);
      return {
        title: title || `第 ${index + 1} 屏`,
        accent: '',
        sub: theme.tagline || '',
        kicker: `CHAPTER ${String(index + 1).padStart(2, '0')}`,
        scene,
      };
    }),
  };
}

export function normalizeSlideMeta(raw, groups, theme = {}) {
  const fallback = fallbackSlideMeta(groups, theme);
  const source = raw && typeof raw === 'object' ? raw : {};
  const rawSlides = Array.isArray(source.slides) ? source.slides : [];
  const slides = groups.map((narration, index) => {
    const item = (rawSlides[index] && typeof rawSlides[index] === 'object') ? rawSlides[index] : {};
    const fallbackItem = fallback.slides[index];
    let title = cleanText(item.title, 30) || fallbackItem.title;
    let accent = chooseAccent(title, item.accent);
    if (!accent && title.length >= 7) {
      const possible = title.match(/[，,：:][^，,：:]{2,8}[？?！!]?$/);
      if (possible) accent = chooseAccent(title, possible[0].replace(/^[，,：:]/, ''));
    }
    const scene = normalizeScene(item.scene, narration, title, accent, theme, fallbackItem.scene);
    const sceneTypes = Array.isArray(source.slides) ? source.slides.map((slide) => slide && slide.scene && slide.scene.type) : [];
    // If a model lazily returns the same type for every slide, replace the
    // repeated tail with content-derived fallbacks rather than identical beats.
    if (sceneTypes.length === groups.length && sceneTypes.every((type) => type === sceneTypes[0]) && groups.length > 1) {
      const guessed = fallbackScene(narration, index, title, theme);
      return {
        title, accent, sub: cleanText(item.sub, 44) || fallbackItem.sub,
        kicker: cleanText(item.kicker, 48) || `CHAPTER ${String(index + 1).padStart(2, '0')}`,
        scene: guessed,
      };
    }
    return {
      title,
      accent,
      sub: cleanText(item.sub, 44) || fallbackItem.sub,
      kicker: cleanText(item.kicker, 48) || `CHAPTER ${String(index + 1).padStart(2, '0')}`,
      scene,
    };
  });

  const rawCover = source.cover && typeof source.cover === 'object' ? source.cover : {};
  let coverLines = Array.isArray(rawCover.lines)
    ? rawCover.lines.map((line) => cleanText(line, 20)).filter(Boolean).slice(0, 3)
    : [];
  if (!coverLines.length) {
    const ct = cleanText(rawCover.title || source.videoTitle || source.title, 26);
    if (ct) {
      const cut = ct.length > 10 ? ct.lastIndexOf('，') : -1;
      coverLines = cut > 2 ? [ct.slice(0, cut).trim(), ct.slice(cut + 1).trim()] : [ct];
    }
  }
  if (!coverLines.length) coverLines = slides[0] ? [slides[0].title] : ['视频作品'];
  return {
    videoTitle: cleanText(source.videoTitle || source.title, 60),
    cover: {
      lines: coverLines,
      accent: chooseAccent(coverLines.join(''), rawCover.accent || ''),
      sub: cleanText(rawCover.sub || source.subtitle || '', 28),
      kicker: cleanText(rawCover.kicker || 'VIDEO WORKBENCH', 40),
      meta: (() => {
        const candidate = cleanText(rawCover.meta, 24);
        return candidate && candidate.length <= 10 && !/[?？!！。]/.test(candidate) ? candidate : '完整解析';
      })(),
    },
    slides,
  };
}

export async function generateScriptFromIdea({ idea, theme, durationSec = 60 }) {
  const duration = Math.max(20, Math.min(300, Number(durationSec) || 60));
  const targetChars = Math.round(duration * 4.1);
  const payload = await deepseekJson({
    system: '你是抖音账号“不上班的产品经理”的短视频主笔。只返回严格 JSON，不要 markdown。',
    user: `根据下面的创意，写一条 9:16 竖屏短视频的完整口播稿。

创意：
${idea}

视觉主题：${theme.name}。${theme.description || theme.tagline || ''}

目标时长：约 ${duration} 秒，口播稿约 ${targetChars} 个汉字。
要求：
1. 开头一两句直接给钩子，不要“大家好”“今天给大家分享”。
2. 口语、短句、观点鲜明，像真人在讲，不要书面论文腔。
3. 不要编造新闻、数据、案例或来源；需要数据时只作定性表达。
4. 只写口播正文，不要标题、不要镜头说明、不要 Markdown。
5. 结尾用一个问题或一句有余味的话收束，邀请评论。
6. 返回 {"script":"口播稿正文"}。`,
    temperature: 0.62,
    maxTokens: 2400,
  });
  let script = normalizeNarration(payload.script || payload.text || '');
  script = script.replace(/^口播稿[:：]\s*/,'').replace(/^#+\s*/gm, '').replace(/\*\*/g, '').trim();
  if (!script) throw new Error('AI 没有生成口播稿，请重试。');
  if (spokenChars(script) < 35) throw new Error('AI 生成的口播稿太短，请补充创意后重试。');
  return script;
}

export async function generateSlideMeta({ groups, theme, hintTitle = '' }) {
  const numbered = groups.map((text, index) => `【第 ${index + 1} 屏】\n${text}`).join('\n\n');
  const source = await deepseekJson({
    system: '你是中文短视频的视觉编辑和分镜导演。只返回严格 JSON，不要 markdown。',
    user: `为下面 ${groups.length} 屏口播设计短视频上屏信息。

风格：${theme.name}。${theme.description || theme.tagline || ''}
节奏：${theme.pace === 'dense' ? '快节奏、信息密度高，标题短而有力' : '讲解型，清楚、有证据感'}
${hintTitle ? `用户给的标题：${hintTitle}` : ''}

口播分屏：
${numbered}

请严格返回：
{"videoTitle":"发布用标题","cover":{"lines":["封面第一行","封面第二行"],"accent":"封面重点词","sub":"封面副标题","kicker":"顶部小字","meta":"完整解析"},"slides":[{"kicker":"第1屏小标签","title":"巨型标题","accent":"标题里原样出现的一个词","sub":"短副标题","scene":{"type":"场景类型","idea":"为什么这个画面能翻译这句内容","emphasis":"画面中心的大词或数字","labels":["短标签1","短标签2"],"direction":"converge|split（仅prism需要）"}}]}

场景类型（旧 2D 主题与灯光的 fallback 参考，只选一种最接近的；3D 模式会另按口播生成专属 scene.design，不会被这个 type 锁死）：
${Object.entries(SCENE_TYPES).map(([type, meta]) => `- ${type} ${meta.label}：${meta.hint}`).join('\n')}

规则：
- slides 数量必须正好等于 ${groups.length}，顺序一一对应。
- 每屏先理解这一句在讲什么，再选择一个真正匹配它的场景类型。相邻两屏尽量不要同类型；第一屏 / 最后一屏也不固定模板。
- title 最多 16 个汉字、最多两行；accent 必须是 title 中逐字出现的重点词（可为空）。
- sub 最多 26 个汉字，像是标题下面的一句解释。
- scene.emphasis 是画面中心的大词或数字，2–10 个汉字 / 字符，尽量短、有冲击力，可以与标题里的重点词相同，也可以从本屏口播里取。
- scene.labels 按该类型的说明填写，必须是 2–10 个汉字的短标签，来自本屏内容，不要重复整条标题，不要写完整口播句子。
- scene.idea 用一句话（最多 40 字）说明“这个画面为什么对应这句内容”。这一句仅用于确认匹配度，不会上屏。
- 不要每屏都写“对比/步骤”；如果口播是在讲风险、筛选、关系、转折、规模、资源、误区，就选能表达这件事的画面。
- cover.lines 为 1–2 行，每行不超过 10 个汉字；accent 必须出现在 cover.lines 某一行中；sub 不超过 14 个汉字；meta 是 2–8 个汉字的短标记，例如「完整解析」「3步拆解」，不要写标题或简介。
- kicker 用短英文或简短章节标记，例如 HOOK / 01、EVIDENCE / 02、THE ANSWER。
- 不要引用图片、不要 HTML、不要 markdown。`,
    temperature: 0.5,
    maxTokens: 4000,
  });
  return normalizeSlideMeta(source, groups, theme);
}

export async function generateReleaseExtras({ title, theme, script, slides }) {
  const chapters = slides.map((slide) => `${formatTimestamp(slide.start)} ${slide.title}`).join('\n');
  try {
    const source = await deepseekJson({
      system: '你是抖音账号“不上班的产品经理”的短视频运营编辑。只返回严格 JSON。',
      user: `为下面这条视频写发布文案素材。

当前标题：${title}
视觉主题：${theme.name}
口播稿：
${script}

章节：
${chapters}

返回 JSON：
{"titles":["5个不同角度、均不超过 30 个汉字的标题"],"intro":"150–260 字简介，分段清晰，不夸大、不编造事实","pinnedComment":"一句能引发讨论的置顶评论","tags":["#标签1","#标签2"]}
标签给 6–8 个，避免空格、表情和标点，最后一个包含“#不上班的产品经理”。`,
      temperature: 0.6,
      maxTokens: 2000,
    });
    return {
      titles: (Array.isArray(source.titles) ? source.titles : []).map((x) => cleanText(x, 80)).filter(Boolean).slice(0, 5),
      intro: String(source.intro || '').trim().slice(0, 1200),
      pinnedComment: String(source.pinnedComment || '').trim().slice(0, 300),
      tags: (Array.isArray(source.tags) ? source.tags : []).map((x) => cleanText(x, 30)).filter(Boolean).slice(0, 10),
    };
  } catch (error) {
    console.warn('release extras fallback:', error.message);
    return { titles: [], intro: '', pinnedComment: '', tags: [] };
  }
}

export function formatTimestamp(seconds) {
  const value = Math.max(0, Math.round(Number(seconds) || 0));
  const mm = String(Math.floor(value / 60)).padStart(2, '0');
  const ss = String(value % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export function buildReleaseCopy({ title, project, theme, voice, music, slides, extras }) {
  const titles = (extras.titles && extras.titles.length ? extras.titles : [title]).slice(0, 5);
  if (!titles.includes(title)) titles[0] = title;
  while (titles.length < 5) {
    titles.push([
      `${title}：一条视频讲透`,
      `关于「${title}」，先说结论`,
      `别急着划走：${title}`,
      `${title}｜干货拆解`,
    ][titles.length - 1] || title);
  }
  const intro = extras.intro || `${project.originalInput || project.inputPreview || ''}\n\n${project.script.slice(0, 380)}`;
  const tags = extras.tags && extras.tags.length
    ? extras.tags
    : ['#AI', '#短视频', '#效率工具', '#不上班的产品经理'];
  const lines = [
    `# ${title} · 发布文案`,
    '',
    '## 视频标题（5 选 1）',
    '',
    ...titles.slice(0, 5).map((item, index) => `${index + 1}. **${item}**`),
    '',
    '## 封面文案',
    '',
    `- 主标题：${(project.cover.lines || []).join(' / ')}`,
    `- 副标题：${project.cover.sub || '—'}`,
    '',
    '## 简介',
    '',
    intro,
    '',
    '## 章节',
    '',
    ...slides.map((slide) => `- ${formatTimestamp(slide.start)} ${slide.title}`),
    '',
    '## 置顶评论',
    '',
    extras.pinnedComment || '你怎么看？评论区聊聊。',
    '',
    '## 标签',
    '',
    tags.join(' '),
    '',
    '## 音乐署名（必须保留）',
    '',
    music.attribution_music,
    '',
    '## 制作信息',
    '',
    `- 视觉主题：${theme.name}`,
    `- 声音：${voice.name}`,
    `- 规格：1080×1920 / 30fps / H.264 + AAC / ${Math.round(project.total || 0)} 秒`,
    `- 账号：${BRAND}`,
    '',
  ];
  return lines.join('\n');
}

// A 3D design is a small scene description, not a scene-type id. The model
// proposes bespoke elements per slide; the workbench's stage3d composer builds
// them. This replaces the old "pick one of 13 preset motifs" approach.
export const DESIGN_SHAPES = ['core', 'orb', 'ring', 'slab', 'cube', 'pillar', 'prism', 'cone', 'disk', 'shard', 'burst', 'wave', 'label', 'stair', 'tower', 'arch', 'lattice', 'ribbon'];
export const DESIGN_MOTIONS = ['breathe', 'sway', 'orbit', 'flow', 'pulse', 'burst', 'drift'];
export const DESIGN_TONES = ['cinematic', 'abstract', 'quiet', 'realistic', 'techno'];
export const DESIGN_LIGHTS = ['threshold', 'gates', 'wave', 'shatter', 'filter', 'balance', 'stack', 'flow', 'split', 'network', 'prism', 'pulse', 'matrix'];
export const DESIGN_COLORS = ['cyan', 'amber', 'magenta', 'red', 'green', 'violet', 'white', 'blue'];

function designNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function sanitizeSceneDesign(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.elements)) return null;
  const elements = [];
  for (const item of raw.elements.slice(0, 8)) {
    if (!item || typeof item !== 'object') continue;
    const shape = String(item.shape || '').toLowerCase();
    if (!DESIGN_SHAPES.includes(shape)) continue;
    const el = { shape, size: Math.max(.25, Math.min(2.4, designNumber(item.size, 1))) };
    if (Array.isArray(item.position)) el.position = item.position.slice(0, 3).map((v) => Math.max(-8, Math.min(8, designNumber(v, 0))));
    if (Array.isArray(item.rotation)) el.rotation = item.rotation.slice(0, 3).map((v) => designNumber(v, 0));
    if (Array.isArray(item.dimensions)) el.dimensions = item.dimensions.slice(0, 3).map((v) => Math.max(.05, Math.min(20, designNumber(v, 1))));
    if (DESIGN_COLORS.includes(item.color)) el.color = item.color;
    if (['concrete', 'metal'].includes(item.material)) el.material = item.material;
    if (shape === 'label') el.text = String(item.text || item.label || '').slice(0, 18);
    else if (item.label) el.label = String(item.label).slice(0, 18);
    elements.push(el);
  }
  if (!elements.length) return null;
  const links = Array.isArray(raw.links)
    ? raw.links.filter((pair) => Array.isArray(pair) && pair.length === 2 && pair.every((n) => Number.isInteger(n) && n >= 0 && n < elements.length)).slice(0, 8)
    : [];
  let camera;
  if (raw.camera && typeof raw.camera === 'object') {
    const pos = Array.isArray(raw.camera.position) ? raw.camera.position.slice(0, 3).map((v) => Math.max(-120, Math.min(120, designNumber(v, 0)))) : null;
    const look = Array.isArray(raw.camera.look) ? raw.camera.look.slice(0, 3).map((v) => Math.max(-30, Math.min(60, designNumber(v, 0)))) : null;
    const fov = Math.max(24, Math.min(60, designNumber(raw.camera.fov, 0)));
    if (pos && look && fov) camera = { position: pos, look, fov };
  }
  const out = {
    tag: String(raw.tag || '').slice(0, 12),
    concept: String(raw.concept || '').slice(0, 140),
    tone: DESIGN_TONES.includes(raw.tone) ? raw.tone : 'cinematic',
    motion: DESIGN_MOTIONS.includes(raw.motion) ? raw.motion : 'breathe',
    light: DESIGN_LIGHTS.includes(raw.light) ? raw.light : undefined,
    elements,
    ...(links.length ? { links } : {}),
  };
  if (camera) out.camera = camera;
  if (Number.isFinite(Number(raw.exposure))) out.exposure = Math.max(.55, Math.min(1.35, Number(raw.exposure)));
  return out;
}

export async function generateSceneDesigns({ groups, slides, theme, director }) {
  const themeBrief = `视觉主题：${theme.name}\n主题描述：${String(theme.description || theme.tagline || '').slice(0,600)}\n明暗模式：${theme.mode || 'dark'}\n主题色板：${JSON.stringify(theme.palette || {})}\n主题风格规则：${(theme.styleNotes || []).join('；').slice(0,800)}`;
  const header = `你是中文短视频的 3D 视觉导演。你为每一批口播从零设计专属 3D 构图，不是从固定场景里挑。只返回严格 JSON。\n\n导演总纲：${director?.thesis || ''}\n视觉方向：${director?.visualThesis || ''}\n视觉手法：${(director?.visualLanguage || []).join('；')}\n禁止：${(director?.avoid || []).join('；')}\n\n${themeBrief}\n- 必须服从上方明暗模式与主题色板：light 主题用浅底、深色标题、低 bloom、纸/玻璃/丝线感，不要套深蓝黑底；dark 主题才用深色金属、发光边、体积光、薄雾。无论明暗都必须有电影感、空间体积和收敛的配色。\n可用形状（必须从这里选、可任意组合）：core 发光核心 / orb 金属球 / ring 光环 / slab 平板或门板 / cube 方块 / pillar 立柱 / prism 三棱柱 / cone 漏斗 / disk 圆盘 / shard 碎片 / burst 粒子爆散 / wave 波形线 / label 文字牌 / stair 台阶 / tower 塔楼 / arch 拱门 / lattice 晶格 / ribbon 环带。先想意象再选；不要因为简单就都用球和圆环。\n每屏用 1–6 个 elements，2–4 个物件为宜。要具体到位置、大小、颜色和运动；不要照抄这些例子，要按当前口播造新画面。\n每个 design 的字段：{"index":本批内从1开始的序号,"tag":"2–6字短标签","concept":"一句你在画什么","tone":"cinematic|abstract|quiet|realistic|techno","motion":"breathe|sway|orbit|flow|pulse|burst|drift","light":"threshold|gates|wave|shatter|filter|balance|stack|flow|split|network|prism|pulse|matrix","elements":[...],"links":[[0,1]],"camera":{"position":[x,y,z],"look":[x,y,z],"fov":35},"exposure":1.0}
- camera 必须是绝对舞台坐标：position 约 [x:-4..4,y:8..13,z:24..36]，look 以 [0,7.2,0] 为中心附近；fov 32–46。每屏按内容选机位，别每屏同一个正面平视；要能用低机位、斜侧、推近等手段制造纵深。camera 由你根据本屏构图决定。\n每个 element：{"shape":"core","position":[x,y,z],"size":1,"color":"cyan|amber|magenta|red|green|violet|white|blue","rotation":[x,y,z],"dimensions":[w,h,d],"material":"metal|concrete","text":"仅label用","label":"可选短词"}。\n- position: x -5..5，y -3.5..3.8，z -2..2；中心是 [0,0,0]，不要顶到标题区。\n- size 0.5–1.6；ring 默认竖环可旋转，slab/pillar 可给 dimensions。混凝土/大坝/建筑等实体可设 material="concrete"；其他默认金属。\n- tone 是影像气质：cinematic/abstract/quiet/realistic/techno；不同屏要有区别。\n- light 是灯光性格，不是场景类型。links 只能引用本批 elements 下标。\n- 必须服从每屏的导演要求（whatToSee、形式、镜头、光、运动、tone）；不要写 scene.type、代码或 Markdown。\n返回 {"designs":[{"index":1,"tag":"...","concept":"...","tone":"...","motion":"...","light":"...","elements":[...]}]}，数量必须正好等于本批屏数。`;
  const BATCH = 3;
  const out = new Array(slides.length).fill(null);
  for (let start = 0; start < slides.length; start += BATCH) {
    const end = Math.min(slides.length, start + BATCH);
    const lines = groups.slice(start, end).map((text, j) => {
      const index = start + j;
      const s = slides[index] || {};
      const shot = director && Array.isArray(director.shots) ? director.shots[index] : null;
      return `【本批第 ${j + 1} 屏 / 全片第 ${index + 1} 屏】\n上屏标题：${s.title || ''}\n副标题：${s.sub || ''}\n关键词：${Array.isArray(s.scene && s.scene.labels) ? s.scene.labels.join(' / ') : ''}\n口播：${text}${shot ? `\n导演要求：功能=${shot.function}；观众一眼要看到：${shot.whatToSee}；形式=${shot.form}；镜头=${shot.camera}；光=${shot.light}；运动=${shot.motion}；tone=${shot.tone}；强度=${shot.intensity}` : ''}`;
    }).join('\n\n');
    const user = `${header}\n\n本批共 ${end - start} 屏（全片第 ${start + 1}–${end} 屏）：\n${lines}`;
    let source = null, lastError = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        source = await deepseekJson({ system: '你是中文短视频的 3D 视觉导演。只返回严格 JSON。', user, temperature: 0.7, maxTokens: 3600 });
        break;
      } catch (error) { lastError = error; }
    }
    if (!source) throw lastError || new Error('场景设计生成失败');
    const raw = Array.isArray(source.designs) ? source.designs : [];
    for (let j = 0; j < end - start; j += 1) {
      const d = raw[j] || raw.find((x) => Number(x && x.index) === j + 1);
      out[start + j] = d ? sanitizeSceneDesign(d) : null;
    }
  }
  return out;
}

// ---------- Director layer ----------
// The reusable "template" is this methodology, not a scene library: read the
// whole script, set a thesis + visual direction, decide the function and
// intensity of every beat, and only then let scene design / rendering execute it.
export const DIRECTOR_TONES = ['cinematic', 'abstract', 'quiet', 'realistic', 'techno'];
export function sanitizeDirectorTreatment(raw, slideCount) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const shots = Array.isArray(src.shots) ? src.shots.slice(0, slideCount).map((s, i) => ({
    i: i + 1,
    function: String(s.function || s.beat || '').slice(0, 60),
    whatToSee: String(s.whatToSee || s.keyImage || '').slice(0, 160),
    medium: ['3d', '2d', 'type'].includes(s.medium) ? s.medium : '3d',
    form: String(s.form || '').slice(0, 30),
    camera: String(s.camera || '').slice(0, 80),
    light: String(s.light || '').slice(0, 80),
    motion: String(s.motion || '').slice(0, 80),
    tone: DIRECTOR_TONES.includes(s.tone) ? s.tone : 'cinematic',
    intensity: Math.max(0, Math.min(100, Number(s.intensity) || 50)),
  })) : [];
  while (shots.length < slideCount) shots.push({ i: shots.length + 1, function: '', whatToSee: '', medium: '3d', form: '', camera: '', light: '', motion: '', tone: 'cinematic', intensity: 50 });
  return {
    thesis: String(src.thesis || '').slice(0, 240),
    visualThesis: String(src.visualThesis || src.direction || '').slice(0, 400),
    visualLanguage: (Array.isArray(src.visualLanguage) ? src.visualLanguage : []).map((x) => String(x).slice(0, 120)).filter(Boolean).slice(0, 8),
    avoid: (Array.isArray(src.avoid) ? src.avoid : []).map((x) => String(x).slice(0, 120)).filter(Boolean).slice(0, 8),
    arc: (Array.isArray(src.arc) ? src.arc : []).map((a) => ({ label: String(a.label || '').slice(0, 30), intent: String(a.intent || '').slice(0, 120), intensity: Math.max(0, Math.min(100, Number(a.intensity) || 50)) })).slice(0, 8),
    shots,
  };
}

export async function generateDirectorTreatment({ title, groups, slides, theme }) {
  const lines = groups.map((text, i) => {
    const s = slides[i] || {};
    return `【${i + 1}】标题：${s.title || ''}\n副标题：${s.sub || ''}\n口播：${text}`;
  }).join('\n\n');
  const source = await deepseekJson({
    system: '你是这部中文短视频的导演，不是场景模板操作员。你要先想清楚整片的主张、视觉方向、每一拍的功能，再决定画面。只返回严格 JSON。',
    user: `片名：${title}\n主题：${theme.name} · mode=${theme.mode||'dark'} · font=${theme.displayFont||'sans'} · material=${theme.material||'neon'} · palette=${JSON.stringify(theme.palette||{})}\n\n整篇口播：\n${lines}\n\n请做一份简短但具体的导演阐述。原则：
- 不是每屏都要炫、也不是每屏都要 3D。要按内容取强度与形式：有的一声炸开，有的只有一句话和留白。
- 3D 不等于摆几何图形：可以是具体的物件/空间，也可以是抽象的光、裂缝、系统、体量；但必须能一眼表达这屏想说什么。
- 要有一个清楚的视觉中心概念贯穿全片，每屏服务同一个主张；同一个修辞不要重复用太多。
- 思考观众在每个瞬间应该“看到什么、感觉到什么”，再决定镜头和运动。

返回 JSON：
{"thesis":"整片一句话核心判断","visualThesis":"整片视觉方向：一个主导意象 + 它的空间/材质/光的性格","visualLanguage":["具体的视觉手法/材质/色彩/镜头语法，4-6条"],"avoid":["这部片不该做什么，3-5条"],"arc":[{"label":"开场钩子","intent":"...","intensity":80}],"shots":[{"i":1,"function":"钩子/转折/证据/风险/反问/收束","whatToSee":"观众一眼应该看到的具体画面；一句话，不要写‘几何图形’。可以是实物，也可以是明确的空间/抽象意象。","medium":"3d|2d|type","form":"具体物件|抽象空间|文字|光/裂纹|系统","camera":"机位/运动","light":"光","motion":"这一屏的运动","tone":"cinematic|abstract|quiet|realistic|techno","intensity":0-100}]}
shots 数量必须正好是 ${groups.length}，不增不减，i 从1开始。每屏的 whatToSee 必须和那句口播直接相关，不同屏不要同一种画面。`,
    temperature: 0.62,
    maxTokens: 5000,
  });
  return sanitizeDirectorTreatment(source, groups.length);
}

// Revise one structured 3D scene design after a visual review. This is the
// missing half of the first-video method: render → screenshot critique → redesign.
export async function reviseSceneDesign({ design, critique, slide, text, theme, directorShot }) {
  const shapes = DESIGN_SHAPES.join(' / ');
  const user = `这是同一屏 3D 场景的上一版设计，以及截图视觉评审。请**彻底重构构图**，不要只换标签文字或微调尺寸。
本屏标题：${slide?.title || ''}
口播：${text || ''}
导演要求：${directorShot?.whatToSee || ''}
主题：${theme?.name || ''}
上一版 design：
${JSON.stringify(design)}
评审发现：
${JSON.stringify({ looksLike: critique?.looksLike, matchScore: critique?.matchScore, qualityScore: critique?.qualityScore, problems: critique?.problems || [] })}

重做规则：
- 先用一句话决定“拿掉标题也能认出的 3D 主体”，再安排 geometry 组合。
- elements 用 4–8 个，主体要占画面中段宽度 50–75%；不要留大片空黑。
- 同一个概念用不同几何关系表达；不要只堆 slab / cube + 文字。需要锁就用 ring + core，需要管道就用 cone/pillar/ribbon，需要门就用 arch/slab，需要比较就用 balance 的结构。
- 只能有 **0–1 个 label 元素**（shape:"label", text:"..."）。其它元素不要再带 label 字段，避免标签压住几何和被裁切。
- 每个元素的位置必须在 x:-3.6..3.6, y:-2.6..3.2, z:-2..2；主体完整入画，不要顶到最上方标题区。
- links 只连接有物理关系的元素；不要多余连线。
- shapes 仅可用：${shapes}。light 是灯光性格（threshold/gates/wave/shatter/filter/balance/stack/flow/split/network/prism/pulse/matrix）。
返回的 design 也要包含 camera 和 exposure：camera.position 约 [x:-4..4,y:8..13,z:24..36]，look 以 [0,7.2,0] 为中心附近，fov 32–46；根据本屏选择低机位/斜侧/推近，别都用正面平视。
只返回严格 JSON：{"design":{"tag":"","concept":"","tone":"cinematic","motion":"breathe","light":"threshold","elements":[...],"links":[],"camera":{"position":[0,9,29],"look":[0,7.2,0],"fov":36},"exposure":1.0}}`;
  const raw = await deepseekJson({ system: '你是中文短视频的 3D 视觉导演，按视觉评审重新设计这一屏的场景构图。只返回严格 JSON。', user, temperature: .62, maxTokens: 4000 });
  const d = sanitizeSceneDesign(raw && raw.design ? raw.design : raw);
  return d && d.elements.length ? d : null;
}
