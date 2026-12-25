import fs from 'node:fs';
import path from 'node:path';
import { envValue, parseJsonLoose } from './llm.mjs';

const VISION_MODEL = envValue('VW_VISION_MODEL') || 'qwen/qwen4-35b-a3b';

async function critiqueOneOpenRouter({ framePath, whatToSee, title, index }) {
  const base64 = fs.readFileSync(framePath).toString('base64');
  const prompt = `下面是一张 9:16 竖屏视频的画面。请先忽略字幕，只看 3D 视觉本身，做严厉的盲测。\n导演想让观众一眼看到：${whatToSee || '（未写）'}\n上屏标题（仅用于你知道上下文，不要照抄当作答案）：${title || ''}\n\n请回答严格 JSON：\n{"looksLike":"拿掉标题后，这张图一眼看起来像什么（不要复述标题）","recognizable":true/false,"matchScore":0-100,"qualityScore":0-100,"problems":["最多3个具体问题"],"verdict":"pass|revise|fallback2d"}\n同时检查文字排版：任何文字重叠、遮挡、被边缘裁切、贴底都必须在 problems 指出并给 revise。评分要严格：如果只是几何块和标签，不是能看明白的具体画面，recognizable=false；质量分低于50就 revise。不要输出思考过程，只返回 JSON。`;
  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${envValue('OPENROUTER_API_KEY')}`, 'Content-Type': 'application/json', 'X-Title': 'video-workbench-critic' },
        body: JSON.stringify({
          model: VISION_MODEL,
          messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:image/png;base64,${base64}` } }] }],
          temperature: 0.15, max_tokens: 1800, response_format: { type: 'json_object' },
        }),
      });
      if (!response.ok) throw new Error(`vision ${response.status}`);
      const data = await response.json();
      const content = data.choices?.[0]?.message?.content || '';
      let parsed;
      try { parsed = parseJsonLoose(content); } catch (error) {
        const a = content.indexOf('{'), b = content.lastIndexOf('}');
        if (a >= 0 && b > a) parsed = JSON.parse(content.slice(a, b + 1)); else throw error;
      }
      return {
        i: index, looksLike: String(parsed.looksLike || '').slice(0, 200), recognizable: Boolean(parsed.recognizable),
        matchScore: Math.max(0, Math.min(100, Number(parsed.matchScore) || 0)),
        qualityScore: Math.max(0, Math.min(100, Number(parsed.qualityScore) || 0)),
        problems: Array.isArray(parsed.problems) ? parsed.problems.slice(0, 3).map((x) => String(x).slice(0, 200)) : [],
        verdict: ['pass', 'revise', 'fallback2d'].includes(parsed.verdict) ? parsed.verdict : 'revise',
      };
    } catch (error) { lastError = error; await new Promise((r) => setTimeout(r, 800)); }
  }
  throw lastError || new Error('visual critic failed');
}

export async function critiqueOne(args) {
  try { return await critiqueOneDeepSeek(args); }
  catch (error) { console.warn('[visual-critic] DeepSeek vision failed, falling back to OpenRouter:', String(error?.message || error).slice(0, 180)); }
  return critiqueOneOpenRouter(args);
}

async function critiqueOneDeepSeek({ framePath, whatToSee, title, index }) {
  const b64 = fs.readFileSync(framePath).toString('base64');
  const prompt = `下面是一张 9:16 竖屏视频的画面。请做严厉的盲测，只评估视觉本身，不照抄标题。\n导演想让观众一眼看到：${whatToSee || '（未写）'}\n上屏标题（仅用于你知道上下文）：${title || ''}\n\n必须检查：是否只是几何块+标签、看不出可理解的具体画面；是否有任何文字重叠、遮挡、被边缘裁切、贴底；构图是否空、主体是否太小。score 严格：quality<50 或 recognizable=false 必须 revise。\n\n只返回严格 JSON：{"looksLike":"拿掉标题后一眼像什么","recognizable":true/false,"matchScore":0-100,"qualityScore":0-100,"problems":["最多3个具体问题"],"verdict":"pass|revise|fallback2d"}`;
  const res = await fetch('https://api.deepseek.com/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${envValue('DEEPSEEK_API_KEY')}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: envValue('VW_DEEPSEEK_VISION_MODEL') || 'deepseek-flash', messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: `data:image/png;base64,${b64}` } }] }], temperature: 0.15, max_tokens: 1200, response_format: { type: 'json_object' }, thinking: { type: 'disabled' }, stream: false }), signal: AbortSignal.timeout(180000) });
  if (!res.ok) throw new Error(`DeepSeek vision ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json(); const content = data.choices?.[0]?.message?.content || '';
  let parsed;
  try { parsed = parseJsonLoose(content); } catch (error) { const a = content.indexOf('{'), b = content.lastIndexOf('}'); if (a >= 0 && b > a) parsed = JSON.parse(content.slice(a, b + 1)); else throw error; }
  return {
    i: index, looksLike: String(parsed.looksLike || '').slice(0, 200), recognizable: Boolean(parsed.recognizable),
    matchScore: Math.max(0, Math.min(100, Number(parsed.matchScore) || 0)),
    qualityScore: Math.max(0, Math.min(100, Number(parsed.qualityScore) || 0)),
    problems: Array.isArray(parsed.problems) ? parsed.problems.slice(0, 3).map((x) => String(x).slice(0, 200)) : [],
    verdict: ['pass', 'revise', 'fallback2d'].includes(parsed.verdict) ? parsed.verdict : 'revise',
  };
}

export async function critiqueStage3d({ projectDir, slides, director }) {
  const framesDir = path.join(projectDir, 'frames3d', 'full');
  const all = fs.readdirSync(framesDir).filter((n) => /^f_\d{5}\.png$/.test(n)).length;
  const results = [];
  for (let i = 0; i < slides.length; i += 1) {
    const s = slides[i];
    const frameIndex = Math.min(Math.max(0, all - 1), Math.floor((Number(s.start) + Number(s.dur) * .45) * 30));
    const result = await critiqueOne({ framePath: path.join(framesDir, `f_${String(frameIndex).padStart(5, '0')}.png`), whatToSee: director?.shots?.[i]?.whatToSee || '', title: s.title || '', index: i + 1 });
    results.push(result);
  }
  const avg = (k) => results.length ? Math.round(results.reduce((a, b) => a + (Number(b[k]) || 0), 0) / results.length) : 0;
  return { model: VISION_MODEL, createdAt: new Date().toISOString(), averageMatch: avg('matchScore'), averageQuality: avg('qualityScore'), passed: results.filter((x) => x.verdict === 'pass').length, total: results.length, results };
}
