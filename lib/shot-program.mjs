import { deepseekJson } from './llm.mjs';

export function sanitizeShotProgram(raw, slide, index) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const medium = src.medium === '3d' ? '3d' : '2d';
  const out = {
    version: 1, screen: index,
    whatToSee: String(src.whatToSee || slide.whatToSee || '').slice(0, 260),
    medium,
    build: medium === '3d' ? 'three' : 'canvas2d',
    title: String(src.title || slide.title || '').slice(0, 80),
    eyebrow: String(src.eyebrow || slide.kicker || '').slice(0, 60),
    kicker: String(src.kicker || slide.kicker || '').slice(0, 40),
    sub: String(src.sub || slide.sub || '').slice(0, 120),
    footnote: String(src.footnote || '不上班的产品经理 · AI 行业观察').slice(0, 100),
    code: String(src.code || '').slice(0, 30000),
  };
  // Optional per-screen art direction chosen by the author. These are what make
  // each screen's title/subtitle and light finish specific to its content.
  const ranges = { titleSize: [88, 178], titleTop: [220, 360], subTop: [520, 640], subSize: [24, 38], bloomStrength: [0, 1.2], bloomRadius: [0, 1.2], bloomThreshold: [0, 1], glitch: [0, .12], grain: [0, .06], scan: [0, .06] };
  for (const [key, [lo, hi]] of Object.entries(ranges)) {
    if (src[key] !== undefined && Number.isFinite(Number(src[key]))) out[key] = Math.max(lo, Math.min(hi, Number(src[key])));
  }
  if (typeof src.subColor === 'string' && /^#[0-9a-f]{6}$/i.test(src.subColor)) out.subColor = src.subColor;
  if (src.env === false) out.env = false;
  if (src.bloom === false) out.bloom = false;
  return out;
}

export async function generateShotProgram({ slide, text, theme, directorShot, index, forceMedium }) {
  const forced = forceMedium || (directorShot && ['2d','3d'].includes(directorShot.medium) ? directorShot.medium : '');
  const forceRule = forced === '2d' ? '这一屏只能用 2D：medium 必须为 "2d"，只写 Canvas2D 代码。' : forced === '3d' ? '这一屏必须用 3D：medium 必须为 "3d"，只写 Three.js 代码（不能用 Canvas2D）。' : '';
  const themeBrief = `${theme.name || '赛博高能预告'} · mode=${theme.mode || 'dark'} · font=${theme.displayFont || 'sans'} · material=${theme.material || 'neon'} · texture=${theme.texture || 'grid'} · palette=${JSON.stringify(theme.palette || {})}`;
  const prompt = `你在为一条 9:16 中文短视频（1080×1920）写一屏专属的 Shot Program。\n主题视觉/明暗/色板：${themeBrief}\n本屏口播：${text}\n导演要求 whatToSee：${directorShot?.whatToSee || ''}\n导演给出的 tone：${directorShot?.tone || ''}，motion：${directorShot?.motion || ''}\n上屏标题（不用在代码里画，渲染器会叠加）：${slide.title || ''}\n\n规则：\n- 2026-12-25 已验证的第一次 GPT6.3 方法论：每一屏都从这一屏的具体内容，写一段完整、专属的 3D 场景代码，不是从固定场景或基础几何清单里拼。每屏自己决定物象/空间、构图、机位、灯光、材质、环境、粒子与后期；不要写死一种赛博黑蓝模板。这屏若需要 2D 信息层，渲染器已经负责大标题/HUD/字幕，3D 代码只画主视觉。\n- 不要使用任何固定场景类型（threshold/flow/pulse...），不要提 shape 清单。画面完全由这屏的语义决定。\n- 3D 美术红线：不要复用第一次/其它屏的环境贴图、灯光、星野或固定 Bloom/glitch/scanline 资产。用 env:false 关闭共享环境；如要反射，在代码内自建这屏自己的局部环境。Bloom 只有这屏的发光需要才用。不要只摆一个基础几何体；要有体积、材质、遮挡、主辅光、纵深和主体层次。\n- 主题必须真的进入画面：代码里通过 api.theme.palette（bg/bg2/ink/muted/accent/accent2/highlight/panel/border）、api.theme.mode、api.theme.displayFont、api.theme.material 取色和取气质；不要硬编码第一版深蓝/青/琥珀。在 light 主题下不要造黑蓝底；在 paper/metal/ink 等主题按材质重画，不自作主张复用旧色板。\n- 每屏可以单独设定本节 titleSize/titleTop/subTop/subSize/subColor/bloomStrength/bloomRadius/bloomThreshold/glitch/grain/scan（数字），用它们服务这屏的构图；不要乱套默认值。\n- 返回时请包含这些可选字段；env 固定为 false。\n- 写一段可执行 JavaScript。2D 用 Canvas2D：\n  const c=api.ctx,W=api.W,H=api.H,C=api.colors; // colors: bg cyan amber magenta ink muted\n  可用 ctx.fillRect/arc/beginPath/lineTo/bezierCurveTo/createLinearGradient/createRadialGradient/fillText/roundRect 等。\n  标题区 y=0..560 由渲染器叠加，请只在 y=590..1850 的主要视觉区构图（背景可铺满）。\n  字体用 -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif。\n  不要使用外部图片、网络请求、await。不要用 Math.random（用确定性伪随机）。\n- 或者，如果这一屏必须 3D：medium 写 "3d"；代码里可用 api.THREE、api.scene、api.camera、api.renderer、api.add(object)、api.text(text,{position,width,color,font})。\n  任何 BufferGeometry / ExtrudeGeometry / LatheGeometry / TubeGeometry / Shape / ShaderMaterial 都可以。不要只摆一个基础几何体。\n- 代码必须自包含，只接收一个 api 参数；不能 import。\n- measureText 的防叠字规则：任何 measureText 必须用最终绘制的同一 ctx.font 测量；设置字体测完宽度后才能给别的文字换字号。禁止“大字号已画完→改小字号→拿 measureText 的宽度继续排版”。版式红线：画面内所有文字不能重叠、互相遮挡、被线条穿过、被边缘裁切；同一句话不要重复出现两次；不要画页脚小字；主内容至少距底边 120px 安全区；宁可删掉多余标签，也要保证清晰。\n${forceRule}\n只返回严格 JSON：{"i":${index},"medium":"2d|3d","whatToSee":"...","title":"${String(slide.title || '').replace(/"/g, '\\"')}","eyebrow":"...","sub":"...","footnote":"...","titleSize":132,"titleTop":285,"subTop":596,"subSize":30,"subColor":"#ffb45e","bloomStrength":.42,"bloomRadius":.46,"bloomThreshold":.45,"glitch":0,"grain":.016,"scan":0,"env":false,"code":"..."}。code 不能带 Markdown 围栏。`;
  const raw = await deepseekJson({ system: '你是短篇动画的视觉导演，写专属 Shot Program，只返回严格 JSON。', user: prompt, temperature: .72, maxTokens: 6000 });
  let out = sanitizeShotProgram({ ...raw, i: index, medium: raw.medium || '2d' }, slide, index);
  // Copy text fields are contract fields: never let the model pull a subtitle
  // or section label from a different screen.
  if (slide) {
    out.title = String(slide.title || out.title || '').slice(0, 80);
    out.sub = String(slide.sub ?? out.sub ?? '').slice(0, 120);
    const kind = String(slide.kicker || '').trim();
    if (kind) {
      out.eyebrow = kind.slice(0, 60);
      out.kicker = 'LIVE ANALYSIS';
      const m = kind.match(/^(.+?)\s*\/\s*(\d+)$/);
      out.footnote = (m ? `${m[2]} / ${m[1]}` : kind).slice(0, 100);
    }
  }
  if (forced && out.medium !== forced) throw new Error(`Shot Program 要求 ${forced}，模型返回 ${out.medium}`);
  return validateShotProgramSyntax(out, { slide, text, theme });
}

export async function validateShotProgramSyntax(program, { slide, text, theme } = {}) {
  let out = program; let err = shotSyntaxError(out.code);
  for (let attempt = 0; attempt < 2 && err; attempt += 1) {
    try {
      const raw = await deepseekJson({ system: '你是 JavaScript 编译器兼动画代码修复器。只修语法，不换构图，只返回严格 JSON。', user: `这个 Shot Program 的 JS 代码有语法错误，运行不了。修好它，保持原画面、API、medium 不变。
错误：${err}
代码：
${out.code}

返回原字段（i/medium/whatToSee/title/eyebrow/sub/footnote/code），code 必须是完整可执行 JS，不能有 Markdown 围栏。`, temperature: .2, maxTokens: 6000 });
      const fixed = sanitizeShotProgram({ ...out, ...raw, i: out.screen, medium: out.medium }, slide || {}, out.screen);
      if (fixed.code) out = fixed;
      err = shotSyntaxError(out.code);
    } catch (e) { err = shotSyntaxError(out.code); }
  }
  if (err) out.syntaxError = err; else delete out.syntaxError;
  return out;
}

export function shotSyntaxError(code) {
  try { new Function('api', String(code || '')); return ''; } catch (error) { return String(error && error.message || error); }
}

export async function generateShotPrograms({ slides, groups, theme, director, concurrency = 3, forceMedium }) {
  const out = new Array(slides.length).fill(null);
  let cursor = 0;
  async function worker() {
    while (cursor < slides.length) {
      const i = cursor++;
      const s = slides[i];
      for (let attempt = 0; attempt < 3 && !out[i]; attempt += 1) {
        try {
          const one = await generateShotProgram({ slide: s, text: groups[i] || '', theme, directorShot: director?.shots?.[i] || { whatToSee: s.sub || '', tone: 'cinematic' }, index: i + 1, forceMedium });
          if (one && one.code && !one.syntaxError && (!forceMedium || one.medium === forceMedium)) out[i] = one; else console.log(`[shot-program] retry ${i + 1} attempt ${attempt + 1}: invalid result`);
        } catch (error) { console.log(`[shot-program] retry ${i + 1} attempt ${attempt + 1}: ${error.message}`); }
      }
      if (!out[i]) out[i] = null;
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, slides.length) }, () => worker()));
  return out;
}


export async function reviseShotProgram({ program, critique, slide, text, theme }) {
  if (!program || !critique || critique.verdict === 'pass') return program;
  const prompt = `这是同一屏 Shot Program 的上一版和视觉评审意见。请改代码，不要换题，不要用固定 scene.type 或 shape 列表。\n本屏标题：${slide?.title || ''}\n本屏口播：${text || ''}\n要求观众看到：${program.whatToSee || ''}\n评审结果：${JSON.stringify({ matchScore: critique.matchScore, qualityScore: critique.qualityScore, looksLike: critique.looksLike, problems: critique.problems })}\n上一版代码（${program.medium}）：\n${program.code}\n\n只针对评审的具体问题改（包括任何文字重叠、遮挡、裁切、重复、贴底，一律修掉或删掉；measureText 必须用最终绘制字号测量）。保持原有 API 和 medium；返回 JSON：{"i":${program.screen},"medium":"${program.medium}","whatToSee":"...","title":"${String(slide?.title || '').replace(/"/g, '\\"')}","eyebrow":"...","sub":"...","footnote":"...","code":"..."}。code 不能带 Markdown 围栏。`;
  const raw = await deepseekJson({ system: '你是视觉导演兼代码美术，根据评审改 Shot Program，只返回严格 JSON。', user: prompt, temperature: .55, maxTokens: 6000 });
  const out = sanitizeShotProgram({ ...program, ...raw, i: program.screen, medium: program.medium }, slide || {}, program.screen);
  return validateShotProgramSyntax(out, { slide: slide || {}, text: text || '', theme });
}

export async function generateFallback2d({ slide, text, theme, directorShot, index }) {
  return generateShotProgram({ slide, text, theme, directorShot, index, forceMedium: '2d' });
}
