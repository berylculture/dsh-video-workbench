import { deepseekJson, envValue, parseJsonLoose } from './llm.mjs';

function decode(s = '') {
  return String(s).replace(/<!\[CDATA\[(.*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}
function parseRss(xml, limit = 5) {
  const out = [];
  for (const m of String(xml).matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const it = m[1];
    const t = it.match(/<title>([\s\S]*?)<\/title>/i), l = it.match(/<link>([\s\S]*?)<\/link>/i);
    if (!t || !l) continue;
    out.push({ title: decode(t[1]).slice(0, 260), link: decode(l[1]).slice(0, 600), source: decode((it.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || ''), date: decode((it.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || '') });
    if (out.length >= limit) break;
  }
  return out;
}

export async function webSearch(query, limit = 5) {
  const q = encodeURIComponent(String(query || '').trim());
  const urls = [
    { url: `https://news.google.com/rss/search?q=${q}&hl=zh-CN&gl=CN&ceid=CN:zh-Hans`, source: 'Google News RSS' },
    { url: `https://cn.bing.com/search?format=rss&q=${q}&count=${limit}`, source: 'Bing 中国 RSS' },
    { url: `https://www.bing.com/search?format=rss&q=${q}&count=${limit}`, source: 'Bing RSS' },
  ];
  for (const item of urls) {
    try {
      const r = await fetch(item.url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; video-workbench/1.0)' }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) continue;
      const hits = parseRss(await r.text(), limit);
      if (hits.length) return { query, source: item.source, hits };
    } catch (e) {}
  }
  // 国内可达备用：360 搜索 HTML（无 key；结果标题/链接来自搜索页）
  try {
    const r = await fetch(`https://www.so.com/s?q=${q}`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(15000) });
    if (r.ok) {
      const html = await r.text(); const hits = [];
      for (const m of html.matchAll(/<h3[^>]*>([\s\S]*?)<\/h3>/g)) {
        const block = m[1]; const link = (block.match(/href="([^"]+)"/) || [])[1]; const title = decode(block.replace(/<a[^>]*>/g, '').replace(/<\/a>/g, ''));
        if (title && link && title.length > 6) hits.push({ title: title.slice(0, 260), link: decode(link).slice(0, 600), source: '360 搜索', date: '' });
        if (hits.length >= limit) break;
      }
      if (hits.length) return { query, source: '360 搜索', hits };
    }
  } catch (e) {}
  return { query, source: 'none', hits: [] };
}

export async function generateFactCheckRss({ title, script }) {
  const source = await deepseekJson({
    system: '你是中文短视频的事实核查编辑。只返回严格 JSON。',
    user: `视频标题：${title}\n\n口播稿（原文）：\n${script}\n\n挑出 3–5 条最值得外部核验的可证伪事实/数字（不要挑纯观点）。每条给一句 claim（<=45字）和一条适合 Google 新闻搜索的 query（包含实体、年份/日期、数字）。返回 {"claims":[{"claim":"...","query":"..."}]}`,
    temperature: .2, maxTokens: 2200,
  });
  const claims = (Array.isArray(source.claims) ? source.claims : []).slice(0, 5).map((c, i) => ({ id: i + 1, claim: String(c.claim || '').slice(0, 220), query: String(c.query || c.claim || '').slice(0, 180) })).filter((c) => c.claim && c.query);
  const searches = [];
  for (const c of claims) searches.push({ ...c, ...(await webSearch(c.query, 5)) });
  const verdict = await deepseekJson({
    system: '你是严谨的中文事实核查编辑。只根据给出的检索结果判断，不要凭记忆补来源。只返回严格 JSON。',
    user: `视频标题：${title}\n\n对下面每条 claim 逐条判断。检索结果只包含标题/来源/日期/链接，可能不完整。verdict 只能是 supported（检索结果能支持核心事实）/ contradicted（检索结果明确矛盾）/ unclear（来源不足或无关）。不得虚构来源。\n\n${JSON.stringify(searches.map((s) => ({ id: s.id, claim: s.claim, hits: s.hits.slice(0, 4) })))}\n\n返回 {"results":[{"id":1,"verdict":"supported|contradicted|unclear","confidence":"high|medium|low","evidence":"<=80字，引用检索结果中的媒体/标题","useSources":[1,2]}],"summary":"<=120字","flags":["需要人看的地方"]}`,
    temperature: .15, maxTokens: 3500,
  });
  const rById = new Map((verdict.results || []).map((r) => [Number(r.id), r]));
  const results = searches.map((s) => {
    const r = rById.get(s.id) || {};
    return { id: s.id, claim: s.claim, query: s.query, verdict: ['supported','contradicted','unclear'].includes(r.verdict) ? r.verdict : 'unclear', confidence: ['high','medium','low'].includes(r.confidence) ? r.confidence : 'low', evidence: String(r.evidence || '').slice(0, 260), hits: s.hits, source: s.source };
  });
  const counts = { supported: 0, contradicted: 0, unclear: 0 }; for (const r of results) counts[r.verdict] += 1;
  return { checkedAt: new Date().toISOString(), counts, summary: String(verdict.summary || '').slice(0, 260), flags: (Array.isArray(verdict.flags) ? verdict.flags : []).map(String).slice(0, 6), results };
}


// DeepSeek official server-side search: Chat Completions + deepseek_web_search.
async function deepseekWebFactCheck({ title, script }) {
  const key = envValue('DEEPSEEK_API_KEY');
  if (!key) throw new Error('missing DEEPSEEK_API_KEY');
  const base = (envValue('DEEPSEEK_BASE_URL') || 'https://api.deepseek.com').replace(/\/+$/, '');
  const model = envValue('DEEPSEEK_SEARCH_MODEL') || 'deepseek-flash';
  const prompt = `你是中文短视频的事实核查编辑。请使用 deepseek_web_search 联网核查这条口播里的关键事实。\n视频标题：${title}\n\n口播稿：\n${script}\n\n请挑 3–5 条最值得外部核验、可证伪的事实/数字，每条都检索并判断：supported / contradicted / unclear。只根据搜索工具返回的来源判断，不得凭空引用；来源不足就写 unclear。\n\n最终只返回严格 JSON（不要 Markdown、不要代码围栏）：\n{"summary":"<=120字","flags":["需要人看的地方"],"results":[{"claim":"<=45字","verdict":"supported|contradicted|unclear","confidence":"high|medium|low","evidence":"<=80字","source_urls":["工具结果里的URL"]}]}`;
  const response = await fetch(`${base}/chat/completions`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, messages: [{ role: 'user', content: prompt }], tools: [{ type: 'deepseek_web_search' }], max_tokens: 5000, temperature: .1, stream: false }), signal: AbortSignal.timeout(300000) });
  const txt = await response.text();
  if (!response.ok) throw new Error(`DeepSeek 联网核查 ${response.status}: ${txt.slice(0, 200)}`);
  const data = JSON.parse(txt); const msg = data.choices?.[0]?.message || {}; const text = String(msg.content || '');
  let parsed; try { parsed = parseJsonLoose(text); } catch { const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a < 0 || b <= a) throw new Error('DeepSeek 联网核查没有返回 JSON'); parsed = JSON.parse(text.slice(a, b + 1)); }
  const anns = Array.isArray(msg.annotations) ? msg.annotations.map((a) => a.url_citation).filter((a) => a && a.url) : [];
  const toolSources = [];
  for (const step of msg.server_tool_calls || []) for (const c of step.calls || []) for (const s of c.sources || []) if (s && s.url) toolSources.push({ title: s.title || s.url, link: s.url, source: s.site_name || '', date: s.published_at || '' });
  const allHits = new Map(); for (const h of [...toolSources, ...anns.map((a) => ({ title: a.title || a.url, link: a.url, source: '', date: '' }))]) if (h.link) allHits.set(h.link, h);
  const allHitsArr = [...allHits.values()];
  const results = (Array.isArray(parsed.results) ? parsed.results : []).slice(0, 6).map((r, i) => {
    const urls = Array.isArray(r.source_urls) ? r.source_urls : [];
    const hits = urls.map((u) => allHits.get(u)).filter(Boolean).slice(0, 4);
    return { id: i + 1, claim: String(r.claim || '').slice(0, 220), query: '', verdict: ['supported','contradicted','unclear'].includes(r.verdict) ? r.verdict : 'unclear', confidence: ['high','medium','low'].includes(r.confidence) ? r.confidence : 'low', evidence: String(r.evidence || '').slice(0, 260), hits: hits.length ? hits : allHitsArr.slice(0, 3), source: 'DeepSeek deepseek_web_search' };
  });
  const counts = { supported: 0, contradicted: 0, unclear: 0 }; for (const r of results) counts[r.verdict] += 1;
  return { checkedAt: new Date().toISOString(), engine: 'DeepSeek deepseek_web_search', model, counts, summary: String(parsed.summary || '').slice(0, 260), flags: (Array.isArray(parsed.flags) ? parsed.flags : []).map(String).slice(0, 6), results, citations: allHitsArr.length };
}

export async function generateFactCheck({ title, script }) {
  try { return await deepseekWebFactCheck({ title, script }); }
  catch (error) {
    const fallback = await generateFactCheckRss({ title, script });
    return { ...fallback, engine: 'RSS fallback', fallbackReason: String(error?.message || error).slice(0, 180) };
  }
}

// Use the verified/unclear verdicts to produce a conservative final script.
// If everything is supported, the script is left untouched.
export async function reviseScriptFromFactCheck({ title, script, factCheck }) {
  const c = factCheck?.counts || { supported: 0, contradicted: 0, unclear: 0 };
  if (!factCheck || (c.contradicted === 0 && c.unclear === 0)) return { finalScript: script, changes: [], notes: [] };
  const source = await deepseekJson({
    system: '你是中文短视频的严谨口播稿编辑。只改已被证据推翻或无法核实的事实句，不改变作者观点，不编造来源和数字。只返回严格 JSON。',
    user: `标题：${title}\n\n口播原稿：\n${script}\n\n事实核查结果：\n${JSON.stringify({ summary: factCheck.summary, results: (factCheck.results || []).map((r) => ({ claim: r.claim, verdict: r.verdict, confidence: r.confidence, evidence: r.evidence })) })}\n\n规则：\n- supported 的句子不要动。\n- contradicted 的必须纠正；unclear / 证据不足的，不要写死，改成“目前未能独立核实”或删掉不必要的数字。\n- 不新增来源和数字；保持原稿口吻、结构、长度尽量不变。\n- 没有需要改的就原样返回。\n\n返回 JSON：{"finalScript":"...","changes":[{"before":"原句","after":"新句","reason":"因为..."}],"notes":["还需注意"]}。`,
    temperature: .2, maxTokens: 4000,
  });
  const finalScript = normalizeText(source.finalScript);
  if (!finalScript || spokenText(finalScript) < 20) return { finalScript: script, changes: [], notes: ['改稿结果为空，保留原稿'] };
  return { finalScript, changes: Array.isArray(source.changes) ? source.changes.slice(0, 8).map((x) => ({ before: String(x.before || '').slice(0, 300), after: String(x.after || '').slice(0, 300), reason: String(x.reason || '').slice(0, 300) })) : [], notes: Array.isArray(source.notes) ? source.notes.map(String).slice(0, 5) : [] };
}
function normalizeText(s) { return String(s || '').replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ').trim(); }
function spokenText(s) { return normalizeText(s).replace(/\s/g, '').length; }
