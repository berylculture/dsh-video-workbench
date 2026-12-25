import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WorkbenchStore, ensureDir, makeId, writeJson } from './lib/store.mjs';
import { envValue, providerStatus, deepseekJson } from './lib/llm.mjs';
import { runGeneration, runProcess, shortError, saveStageData } from './lib/pipeline.mjs';
import { BRAND, normalizeNarration, spokenChars } from './lib/story.mjs';

const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url));
const API_PREFIX = '/api/video-workbench';
const ASSETS_STAGE = path.join(PLUGIN_DIR, 'assets', 'stage');
const VOICE_PREVIEW_TEXT = '这是你的声音预览。把复杂的事情讲清楚，也把话说得自然。';

export const inject = ['webServer'];

const MIME = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.md': 'text/markdown; charset=utf-8',
  '.srt': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

function readBody(req, limit = 3 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > limit) {
        reject(Object.assign(new Error('请求内容过大'), { status: 413 }));
        req.removeAllListeners('data');
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJson(req, limit) {
  const raw = await readBody(req, limit);
  try {
    return JSON.parse(raw || '{}');
  } catch {
    throw Object.assign(new Error('请求格式不是 JSON'), { status: 400 });
  }
}

function cleanText(value, max = 100) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function readStageData(stageDir) {
  const raw = fs.readFileSync(path.join(stageDir, 'data.js'), 'utf8');
  const eq = raw.indexOf('=');
  return JSON.parse(raw.slice(eq + 1).trim().replace(/;\s*$/, ''));
}

function hexColor(value, fallback) {
  const text = String(value || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(text) ? text : fallback;
}

function luminance(hex) {
  const raw = hex.replace('#', '');
  const parts = [0, 2, 4].map((offset) => Number.parseInt(raw.slice(offset, offset + 2), 16) / 255);
  const linear = parts.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function normalizeGeneratedTheme(raw, description, preferredName) {
  const isDark = String(raw.mode || '').toLowerCase() === 'dark';
  const fallback = isDark
    ? { bg: '#060b19', bg2: '#0d1c3a', ink: '#f2f8ff', muted: '#9badd2', accent: '#5feaff', accent2: '#ff2fa0', highlight: '#ffb45e', panel: '#0c1730', border: '#29426b' }
    : { bg: '#f4f7fc', bg2: '#dceaff', ink: '#0a1b2e', muted: '#516784', accent: '#1f6fff', accent2: '#18b7ea', highlight: '#ff8a4c', panel: '#ffffff', border: '#bfd8ff' };
  const incoming = raw.palette && typeof raw.palette === 'object' ? raw.palette : {};
  const palette = {};
  for (const key of Object.keys(fallback)) palette[key] = hexColor(incoming[key], fallback[key]);
  // A generated theme must stay usable even if the model chose low-contrast text.
  if (contrast(palette.ink, palette.bg) < 4.5) palette.ink = isDark ? '#f5f8ff' : '#071623';
  if (contrast(palette.muted, palette.bg) < 2.8) palette.muted = isDark ? '#a8b9da' : '#4d6380';
  if (contrast(palette.accent, palette.bg) < 2.1) palette.accent = isDark ? '#6bebff' : '#155fd8';
  const texture = ['grid', 'dots', 'rings', 'scanlines', 'aurora'].includes(raw.texture) ? raw.texture : 'grid';
  const displayFont = ['sans', 'serif', 'mono'].includes(raw.displayFont) ? raw.displayFont : 'sans';
  const material = ['neon', 'glass', 'paper', 'metal', 'ink'].includes(raw.material) ? raw.material : (isDark ? 'neon' : 'glass');
  const look = raw.look === 'sketch' ? 'sketch' : '';
  const pace = raw.pace === 'dense' ? 'dense' : 'wide';
  const name = cleanText(preferredName || raw.name || '我的视觉主题', 24);
  return {
    id: makeId('theme'),
    name,
    tagline: cleanText(raw.tagline || description, 72),
    description: cleanText(raw.description || description, 460),
    builtin: false,
    source: 'generated',
    mode: isDark ? 'dark' : 'light',
    texture,
    displayFont,
    material,
    look,
    pace,
    decor: 'custom',
    palette,
    styleNotes: Array.isArray(raw.styleNotes) ? raw.styleNotes.map((x) => cleanText(x, 70)).filter(Boolean).slice(0, 6) : [],
    createdAt: new Date().toISOString(),
    previewPaths: [],
  };
}

export function previewThemeData(theme) {
  const isSketch = theme.look === 'sketch';
  const sketchSlides = [
    {
      n: 1, start: 0, end: 4.7, kicker: '手记 / 01',
      title: '九千次对话', accent: '九千次', sub: '我的 AI 替我记了一整年。',
      scene: { type: 'archive', labels: ['四月到十二月', '被裁', '四十九次', '五个月'], emphasis: '九千次对话', idea: '把一整年的记录翻出来。' },
      cues: [{ text: '这一年，我的 AI 替我记了九千多次对话。', s: 300, e: 4550 }],
    },
    {
      n: 2, start: 4.7, end: 9.2, kicker: '手记 / 02',
      title: '一格一格，过去', accent: '一格一格', sub: '上学、看病、感冒、再接再厉',
      scene: { type: 'calendar', labels: ['鼻炎', '全家感冒', '接送', '做自己的东西'], emphasis: '四十九次', idea: '月份和日子，一格一格过去。' },
      cues: [{ text: '这一年的月份，就是这么一格一格过去的。', s: 300, e: 8900 }],
    },
    {
      n: 3, start: 9.2, end: 13.5, kicker: '手记 / 03',
      title: '一直在开车赶路', accent: '赶路', sub: '可我很少抬头看路',
      scene: { type: 'road', labels: ['脚没离开油门', '这条路通到哪'], emphasis: '抬头看路', idea: '在夜里一直开车，却很少抬头看路。' },
      cues: [{ text: '一直在开车，一直在赶路；可我很少抬头看路。', s: 300, e: 13100 }],
    },
  ];
  const slides = isSketch ? sketchSlides : [
    {
      n: 1, start: 0, end: 4.7, kicker: 'VIDEO LAB / 01',
      title: '把想法，做成视频', accent: '视频', sub: '从一个念头，到一条完整成片。',
      scene: { type: 'split', labels: ['一个念头', '完整成片'], emphasis: '成片', idea: '从念头到成片是一道要跨过的裂缝。' },
      cues: [{ text: '把想法，做成一条真正的视频。', s: 360, e: 4550 }],
    },
    {
      n: 2, start: 4.7, end: 9.2, kicker: 'ONE WORKBENCH / 02',
      title: '一套工作台，交付整套物料', accent: '整套物料', sub: '口播、画面、声音和发布物料，一次做完。',
      scene: { type: 'stack', labels: ['口播与分镜', '配音与时间轴', '选曲与混音', '封面与文案'], emphasis: '整套物料', idea: '四件交付物叠成一层工作台。' },
      cues: [{ text: '一套工作台，把整套发布物料都做完。', s: 360, e: 8900 }],
    },
    {
      n: 3, start: 9.2, end: 13.5, kicker: 'YOUR TURN / 03',
      title: '选一个主题，马上开始', accent: '马上开始', sub: '三套内置视觉，也能用一句描述生成新的。',
      scene: { type: 'threshold', labels: ['三套内置视觉', '一句话生成主题'], emphasis: '马上开始', idea: '选择一个入口，立刻开始创作。' },
      cues: [{ text: '选一个视觉主题，马上开始。', s: 360, e: 13100 }],
    },
  ];
  return {
    brand: BRAND,
    title: '视频工作台 · 主题预览',
    total: 13.8,
    voiceEnd: 13.1,
    theme,
    slides,
    cover: isSketch ? {
      lines: ['把故事', '画成手记'], accent: '手记', sub: '暖纸、铅笔线、简笔与留白',
      kicker: 'SKETCHBOOK / THEME', meta: '主题预览', number: 1,
    } : {
      lines: ['把想法', '做成视频'], accent: '视频', sub: '从一个念头到全套成片',
      kicker: 'VIDEO WORKBENCH / THEME', meta: '主题预览', number: 1,
    },
    tail: isSketch ? { title: '把故事，画成手记', sub: '简笔手记 · 文艺纸本' } : { title: '选一个主题，马上开始', sub: '视频工作台' },
  };
}

function publicVoice(voice) {
  return {
    id: voice.id,
    name: voice.name,
    gender: voice.gender,
    usage: voice.usage,
    accent: voice.accent,
    description: voice.description,
    previewPath: voice.previewPath || '',
    previewIsReference: Boolean(voice.previewIsReference),
    previewError: voice.previewError || '',
    kind: voice.kind || 'preset',
    fixed: voice.kind !== 'clone',
    createdAt: voice.createdAt || null,
  };
}

function projectSummary(project) {
  return {
    id: project.id,
    title: project.title || project.userTitle || '未命名项目',
    status: project.status,
    progress: project.progress || 0,
    stage: project.stage || '',
    stageLabel: project.stageLabel || '',
    message: project.message || '',
    error: project.error || null,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    mode: project.mode,
    themeId: project.themeId,
    themeName: project.themeName,
    voiceId: project.voiceId,
    voiceName: project.voiceName,
    style3d: Boolean(project.style3d),
    durationSec: project.durationSec || null,
    total: project.total || null,
    outputCount: Array.isArray(project.outputs) ? project.outputs.length : 0,
    cover: project.cover || null,
    music: project.music ? { title: project.music.title, artist: project.music.artist } : null,
  };
}

function sendFile(req, res, absolutePath, download) {
  let stat;
  try {
    stat = fs.statSync(absolutePath);
  } catch {
    sendError(res, 404, '文件不存在');
    return;
  }
  if (!stat.isFile()) {
    sendError(res, 404, '文件不存在');
    return;
  }
  const ext = path.extname(absolutePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  let start = 0;
  let end = stat.size - 1;
  let status = 200;
  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(String(range));
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    if (match[1] === '' && match[2] !== '') {
      start = Math.max(0, stat.size - Number(match[2]));
    } else {
      start = Number(match[1] || 0);
      end = match[2] === '' ? stat.size - 1 : Math.min(stat.size - 1, Number(match[2]));
    }
    if (start > end || start >= stat.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    status = 206;
  }
  const headers = {
    'Content-Type': type,
    'Content-Length': end - start + 1,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-cache',
  };
  if (status === 206) headers['Content-Range'] = `bytes ${start}-${end}/${stat.size}`;
  if (download) {
    const name = path.basename(absolutePath);
    headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;
  }
  res.writeHead(status, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const stream = fs.createReadStream(absolutePath, { start, end });
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

export async function createThemeFromDescription(store, { description, name }) {
  const plan = await deepseekJson({
    system: '你是短视频视觉设计总监。只返回严格 JSON，不要 markdown。',
    user: `根据用户的描述，设计一套可复用的 1080×1920 中文竖屏短视频视觉体系。

用户描述：
${description}

只返回 JSON：
{"name":"主题短名","tagline":"一句话气质说明","description":"50–100字视觉说明","mode":"light|dark","texture":"grid|dots|rings|scanlines|aurora","displayFont":"sans|serif|mono","material":"neon|glass|paper|metal|ink","look":"normal|sketch","pace":"wide|dense","palette":{"bg":"#RRGGBB","bg2":"#RRGGBB","ink":"#RRGGBB","muted":"#RRGGBB","accent":"#RRGGBB","accent2":"#RRGGBB","highlight":"#RRGGBB","panel":"#RRGGBB","border":"#RRGGBB"},"styleNotes":["可执行的视觉规则","不要只写形容词"]}

硬性要求：
- 9 个颜色全部为 6 位十六进制。
- light 模式保证 ink 对 bg 高对比、整体不发灰；dark 模式保证文字清楚、暗部有层次。
- accent 是主重点色，highlight 是第二强调色。
- texture 只能从 grid、dots、rings、scanlines、aurora 里选。
- displayFont 只能从 sans、serif、mono 里选。material 只能从 neon、glass、paper、metal、ink 里选。pace 只能从 wide、dense 里选。
- 当描述明确强调简笔、手绘、钢笔画、手账、纸本插画时，look 选 "sketch"（浅色纸底、paper、serif 更合适）；其他情况 look 固定为 "normal"。
- 不要引用真实品牌、IP、艺人、图片或外部资源。
- 视觉规则要可以转成标题、动态场景、标注与底部字幕的样式。`,
    temperature: 0.78,
    maxTokens: 1800,
  });
  const theme = normalizeGeneratedTheme(plan, description, name);
  const themeDir = path.join(store.themesDir, theme.id);
  const stageDir = path.join(themeDir, 'preview-stage');
  const outDir = path.join(themeDir, 'preview');
  saveStageData(stageDir, previewThemeData(theme), ASSETS_STAGE);
  await runProcess(process.execPath, [path.join(ASSETS_STAGE, 'render_shots.cjs'), stageDir, outDir, 'preview', '1.8,6.9,11.1'], {
    cwd: PLUGIN_DIR,
    timeoutMs: 180000,
  });
  theme.previewPaths = [1, 2, 3].map((n) => store.relative(path.join(outDir, `preview-${n}.jpg`)));
  for (const preview of theme.previewPaths) {
    if (!fs.existsSync(store.absolute(preview))) throw new Error('视觉主题预览生成失败');
  }
  store.saveTheme(theme);
  return theme;
}

function parseAudioDataUrl(value) {
  const text = String(value || '');
  const match = /^data:(audio\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(text);
  if (!match) throw Object.assign(new Error('请上传有效的音频文件'), { status: 400 });
  const mime = match[1].toLowerCase();
  const extensionMap = { 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a', 'audio/webm': '.webm', 'audio/ogg': '.ogg' };
  const extension = extensionMap[mime] || '.audio';
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length) throw Object.assign(new Error('音频文件为空'), { status: 400 });
  if (buffer.length > 30 * 1024 * 1024) throw Object.assign(new Error('音频文件不能超过 30 MB'), { status: 413 });
  return { buffer, extension };
}

async function createCloneVoice(store, body) {
  const name = cleanText(body.name, 30) || '我的声音';
  if (body.consent !== true) throw Object.assign(new Error('请先确认你拥有上传声音的授权'), { status: 400 });
  const { buffer, extension } = parseAudioDataUrl(body.audioDataUrl);
  const id = makeId('clone');
  const dir = path.join(store.voicesDir, id);
  ensureDir(dir);
  const rawPath = path.join(dir, `upload${extension}`);
  fs.writeFileSync(rawPath, buffer);
  let duration = 0;
  try {
    const probe = await runProcess('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', rawPath], { cwd: dir, timeoutMs: 60000 });
    duration = Number.parseFloat(probe.stdout.trim()) || 0;
  } catch {
    duration = 0;
  }
  if (duration < 2.5) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw Object.assign(new Error('音频太短或无法读取，请上传至少 3 秒的清晰人声'), { status: 400 });
  }
  const wavPath = path.join(dir, 'reference.wav');
  await runProcess('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-i', rawPath, '-t', '60', '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', wavPath], { cwd: dir, timeoutMs: 120000 });
  let transcript = cleanText(body.transcript, 3000);
  let transcriptSource = 'user';
  if (!transcript) {
    const result = await runProcess('python3', [path.join(PLUGIN_DIR, 'lib', 'transcribe.py'), wavPath], { cwd: dir, timeoutMs: 20 * 60 * 1000 });
    const parsed = JSON.parse(result.stdout.trim().split(/\r?\n/).filter(Boolean).pop());
    transcript = cleanText(parsed.text, 3000);
    transcriptSource = 'whisper';
  }
  if (!transcript) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw new Error('没有识别出参考文本，请填写参考文本后再试。');
  }
  const voice = {
    id,
    name,
    gender: '自定义',
    usage: '我的声音',
    accent: '上传录音克隆',
    description: '使用你上传并确认授权的录音进行的即时声音克隆。',
    kind: 'clone',
    fixed: false,
    createdAt: new Date().toISOString(),
    model: 'fish-audio/s3-pro:free',
    speed: 0.94,
    referencePath: store.relative(wavPath),
    previewPath: '',
    transcript,
    transcriptSource,
    originalDurationSec: Math.round(duration * 10) / 10,
    consent: '用户在工作台确认：拥有该声音用于账号口播的授权。',
  };
  store.saveCloneVoice(voice);
  let previewWarning = '';
  try {
    const previewPath = path.join(dir, 'preview.mp3');
    await runProcess('python3', [path.join(PLUGIN_DIR, 'lib', 'voice_preview.py'), dir, VOICE_PREVIEW_TEXT, previewPath], {
      cwd: dir, timeoutMs: 240000,
      env: { OPENROUTER_API_KEY: envValue('OPENROUTER_API_KEY') },
    });
    voice.previewPath = store.relative(previewPath);
    store.saveCloneVoice(voice);
  } catch (error) {
    previewWarning = `声音已保存，但试听生成失败：${shortError(error)}`;
    voice.previewError = previewWarning;
    voice.previewIsReference = true;
    voice.previewPath = store.relative(wavPath);
    store.saveCloneVoice(voice);
  }
  try { fs.rmSync(rawPath, { force: true }); } catch {}
  return { voice: publicVoice(voice), transcript, previewWarning };
}

export function apply(ctx, config = {}) {
  const dataRoot = path.resolve(config.workspaceRoot || path.join(PLUGIN_DIR, '..', '..', 'video-workbench-data'));
  const store = new WorkbenchStore({ pluginDir: PLUGIN_DIR, dataRoot });
  store.init();
  const activeJobs = new Map();

  const startJob = (projectId, options = {}) => {
    if (activeJobs.has(projectId)) return activeJobs.get(projectId);
    const job = runGeneration({ store, projectId, pluginDir: PLUGIN_DIR, ...options })
      .catch((error) => {
        const detail = String(error?.message || error || '未知错误').replace(/\s+/g, ' ').slice(0, 1800);
        console.warn(`[video-workbench] job ${projectId} failed:`, detail);
        const current = store.getProject(projectId);
        if (current && (current.status === 'queued' || current.status === 'running')) {
          current.status = 'error';
          current.error = detail;
          current.message = `生成中断：${detail.slice(0, 220)}`;
          current.steps = (current.steps || []).map((step) => step.state === 'running' ? { ...step, state: 'error' } : step);
          current.logs = Array.isArray(current.logs) ? current.logs : [];
          current.logs.push(`[ERROR] ${detail}`);
          store.saveProject(current);
        }
        return null;
      })
      .finally(() => activeJobs.delete(projectId));
    activeJobs.set(projectId, job);
    return job;
  };

  const bootstrap = () => {
    const themes = store.themes();
    const voices = store.voices();
    const projects = store.projects();
    return {
      app: { name: '视频工作台', brand: BRAND, version: '1.0.0' },
      providers: providerStatus(),
      themes,
      voices: voices.map(publicVoice),
      projects: projects.map(projectSummary),
      stats: {
        themes: themes.length,
        voices: voices.length,
        projects: projects.length,
        completed: projects.filter((p) => p.status === 'done').length,
      },
    };
  };

  const handler = async (req, res, peer) => {
    try {
      if (peer?.principal?.kind !== 'owner') {
        sendError(res, 403, '仅限本机所有者访问视频工作台。');
        return;
      }
      const url = new URL(req.url || '/', 'http://localhost');
      if (!url.pathname.startsWith(API_PREFIX)) {
        sendError(res, 404, '接口不存在');
        return;
      }
      const rest = url.pathname.slice(API_PREFIX.length);
      const parts = rest.split('/').filter(Boolean).map((part) => decodeURIComponent(part));
      const method = String(req.method || 'GET').toUpperCase();

      if (method === 'GET' && parts.length === 0 || method === 'GET' && parts.length === 1 && parts[0] === 'bootstrap') {
        sendJson(res, 200, bootstrap());
        return;
      }

      if (method === 'GET' && parts.length === 1 && parts[0] === 'projects') {
        sendJson(res, 200, { projects: store.projects().map(projectSummary) });
        return;
      }

      if (method === 'POST' && parts.length === 1 && parts[0] === 'projects') {
        const body = await readJson(req);
        const mode = body.mode === 'script' ? 'script' : 'idea';
        const input = normalizeNarration(body.input);
        if (!input) {
          sendError(res, 400, '请输入内容创意或完整口播稿。');
          return;
        }
        if (input.length > 12000) {
          sendError(res, 400, '内容太长了，请控制在 12000 字以内。');
          return;
        }
        if (mode === 'idea' && input.length < 6) {
          sendError(res, 400, '创意至少写 6 个字，最好写清楚观点、例子或想回答的问题。');
          return;
        }
        if (mode === 'script' && spokenChars(input) < 20) {
          sendError(res, 400, '口播稿太短了，至少需要约 20 个有效字符。');
          return;
        }
        const theme = store.getTheme(body.themeId);
        const voice = store.getVoice(body.voiceId);
        if (!theme) { sendError(res, 400, '请选择一个有效的视觉主题。'); return; }
        if (!voice) { sendError(res, 400, '请选择一个有效的声音。'); return; }
        const title = cleanText(body.title, 70);
        const durationSec = Math.max(20, Math.min(300, Math.round(Number(body.durationSec) || 60)));
        const project = store.createProject({
          mode,
          input,
          userTitle: title,
          title: title || '',
          script: mode === 'script' ? input : '',
      themeId: theme.id,
      themeName: theme.name,
      voiceId: voice.id,
      voiceName: voice.name,
      style3d: Boolean(body.style3d),
      visualEngine: 'shot-program',
      durationSec: mode === 'idea' ? durationSec : null,
        });
        startJob(project.id);
        sendJson(res, 201, { project: projectSummary(store.getProject(project.id) || project) });
        return;
      }

      if (parts.length === 2 && parts[0] === 'projects') {
        const project = store.getProject(parts[1]);
        if (!project) { sendError(res, 404, '项目不存在'); return; }
        if (method === 'GET') {
          sendJson(res, 200, { project });
          return;
        }
        if (method === 'POST' && parts[1] === '') {
          // unreachable, kept for structure clarity
        }
      }

      if (method === 'DELETE' && parts.length === 2 && parts[0] === 'projects') {
        const project = store.getProject(parts[1]);
        if (!project) { sendError(res, 404, '项目不存在'); return; }
        if (activeJobs.has(project.id)) { sendError(res, 409, '项目还在生成中，暂时不能删除；请等待完成或中断后再试。'); return; }
        if (!store.deleteProject(project.id)) { sendError(res, 404, '项目不存在'); return; }
        sendJson(res, 200, { ok: true, id: project.id });
        return;
      }

      if (method === 'POST' && parts.length === 3 && parts[0] === 'projects' && parts[2] === 'script') {
        const project = store.getProject(parts[1]);
        if (!project) { sendError(res, 404, '项目不存在'); return; }
        if (activeJobs.has(project.id)) { sendError(res, 409, '这个项目还在运行，暂时不能改终稿。'); return; }
        if (!['needs_review', 'done', 'error'].includes(project.status)) { sendError(res, 409, '当前状态不能修改终稿。'); return; }
        const body = await readJson(req);
        const script = normalizeNarration(body.script);
        if (spokenChars(script) < 20) { sendError(res, 400, '终稿太短，至少需要约 20 个有效字符。'); return; }
        if (script.length > 12000) { sendError(res, 400, '终稿太长，请控制在 12000 字以内。'); return; }
        const wasNeedsReview = project.status === 'needs_review';
        project.logs = Array.isArray(project.logs) ? project.logs : [];
        project.script = script; project.finalScript = script; project.draftScript = script;
        project.scriptApproved = false; project.manuallyEditedScript = true;
        project.scriptApprovedAt = null; project.error = null;
        if (wasNeedsReview) {
          delete project.factCheck; delete project.factCheckAfter; delete project.scriptRevision;
          project.status = 'needs_review'; project.progress = Math.max(project.progress || 0, 12);
          project.stage = 'needs_review'; project.stageLabel = '待确认终稿';
          project.message = '终稿已手动修改；确认后继续生成';
          project.logs.push(`[手工改稿] 终稿已手动修改（未重新联网核查）`);
          store.saveProject(project);
          sendJson(res, 200, { project });
          return;
        }
        // Editing a completed/error project invalidates the storyboard, shot programs and outputs.
        for (const key of ['factCheck','factCheckAfter','scriptRevision','director','shotPrograms','shotProgramCount','cover','slideMeta','slideGroups','slideMetaPlan','total','voiceEnd','music','musicRecorded','videoInfo','posterPath','timelineSummary','qa','completedAt','deliveryNote','used3dSlides','used2dSlides','renderMode','shotProgramCritique','shotProgramReview','skipShotProgramReview']) delete project[key];
        project.outputs = []; project.steps = []; project.artifacts = {}; project.progress = 0;
        project.stage = 'queued'; project.stageLabel = '排队中'; project.message = '终稿已手动修改，重新进行联网核查';
        project.logs.push('[手工改稿] 终稿已手动修改，旧分镜与成片作废，重新联网核查与制作');
        store.saveProject(project);
        startJob(project.id);
        sendJson(res, 202, { project: projectSummary(store.getProject(project.id)) });
        return;
      }

      if (method === 'POST' && parts.length === 3 && parts[0] === 'projects' && parts[2] === 'approve-script') {
        const project = store.getProject(parts[1]);
        if (!project) { sendError(res, 404, '项目不存在'); return; }
        if (activeJobs.has(project.id)) { sendError(res, 409, '这个项目还在运行。'); return; }
        if (project.status !== 'needs_review') { sendError(res, 409, '这个项目当前没有待确认的终稿。'); return; }
        project.scriptApproved = true;
        project.scriptApprovedAt = new Date().toISOString();
        project.status = 'queued'; project.progress = 0; project.error = null; project.message = '终稿已确认，继续生成配音与分镜'; project.steps = [];
        store.saveProject(project);
        startJob(project.id);
        sendJson(res, 202, { project: projectSummary(store.getProject(project.id)) });
        return;
      }

      if (method === 'POST' && parts.length === 3 && parts[0] === 'projects' && parts[2] === 'theme') {
        const project = store.getProject(parts[1]);
        if (!project) { sendError(res, 404, '项目不存在'); return; }
        if (activeJobs.has(project.id)) { sendError(res, 409, '这个项目还在运行，等完成后再换主题。'); return; }
        const body = await readJson(req);
        const theme = store.getTheme(body.themeId);
        if (!theme) { sendError(res, 400, '请选择一个有效的视觉主题。'); return; }
        project.logs = Array.isArray(project.logs) ? project.logs : [];
        project.themeId = theme.id;
        project.themeName = theme.name;
        project.error = null;
        if (project.status === 'needs_review') {
          project.logs.push(`[换主题] 视觉主题改为「${theme.name}」；终稿确认后按新主题生成`);
          project.message = `视觉主题已改为「${theme.name}」，确认终稿后按新主题生成`;
          store.saveProject(project);
          sendJson(res, 200, { project: projectSummary(store.getProject(project.id)) });
          return;
        }
        if (!['done', 'error'].includes(project.status)) { sendError(res, 409, '当前状态不能换主题。'); return; }
        // 主题切换不改写已验证的分镜/构图：保留 shotPrograms，用渲染器的
        // theme retint 对新主题做调色重渲。只作废与旧主题绑定的输出物料。
        for (const key of ['posterPath','videoInfo','qa','completedAt','deliveryNote','used3dSlides','used2dSlides','renderMode','shotProgramCritique','shotProgramReview','visualCritique','timelineSummary','outputs','steps','artifacts']) delete project[key];
        project.outputs = []; project.steps = []; project.artifacts = {}; project.progress = 0;
        project.skipShotProgramReview = true;
        project.themeRetint = true;
        project.status = 'queued'; project.stage = 'queued'; project.stageLabel = '换主题重做';
        project.message = `已换主题「${theme.name}」，按新主题调色重渲（保留逐屏构图与配音）`;
        project.logs.push(`[换主题] 视觉主题 →「${theme.name}」；保留 15 屏 shotPrograms，用主题调色重渲，旧封面/成片作废；配音与时间轴沿用`);
        store.saveProject(project);
        const audioTimeline = path.join(store.projectDir(project.id), 'audio', 'timeline.json');
        startJob(project.id, { reuseAudio: fs.existsSync(audioTimeline) });
        sendJson(res, 202, { project: projectSummary(store.getProject(project.id)) });
        return;
      }

      if (method === 'POST' && parts.length === 3 && parts[0] === 'projects' && parts[2] === 'retry') {
        const project = store.getProject(parts[1]);
        if (!project) { sendError(res, 404, '项目不存在'); return; }
        if (activeJobs.has(project.id)) { sendError(res, 409, '这个项目还在生成中。'); return; }
        if (project.status === 'done') { sendError(res, 409, '项目已完成，无需重试。'); return; }
        project.status = 'queued';
        project.error = null;
        project.progress = 0;
        project.message = '重新开始生成';
        project.steps = [];
        project.outputs = [];
        store.saveProject(project);
        startJob(project.id);
        sendJson(res, 202, { project: projectSummary(store.getProject(project.id)) });
        return;
      }

      if (method === 'POST' && parts.length === 3 && parts[0] === 'projects' && parts[2] === 'regenerate-cover') {
        const project = store.getProject(parts[1]);
        if (!project) { sendError(res, 404, '项目不存在'); return; }
        if (activeJobs.has(project.id)) { sendError(res, 409, '这个项目还在生成中。'); return; }
        if (project.status !== 'done') { sendError(res, 409, '只有已完成的项目可以重做封面。'); return; }
        const projectDir = store.projectDir(project.id);
        const stageDir = path.join(projectDir, 'stage');
        try {
          const stageData = readStageData(stageDir);
          const cover = stageData.cover || {};
          if (cover.themeLabel === undefined) cover.themeLabel = '';
          if (project.style3d && Array.isArray(stageData.slides) && stageData.slides.length) {
            const anchor = stageData.slides.find((slide) => ['gates', 'threshold', 'stack', 'pulse'].includes(slide.scene && slide.scene.type)) || stageData.slides[0];
            const coverTime = Number(cover.bgTime) || (anchor.start + anchor.dur / 2);
            await runProcess(process.execPath, [path.join(PLUGIN_DIR, 'assets', 'stage3d', 'render_cover_background.cjs'), path.join(projectDir, 'stage3d'), path.join(stageDir, 'cover-bg.jpg'), String(coverTime)], { cwd: projectDir, timeoutMs: 120000 });
            cover.heroImage = 'cover-bg.jpg';
            cover.bgTime = coverTime;
            stageData.cover = cover;
            project.logs = [...(project.logs || []), `[封面重做] 重新抓取 3D 英雄帧 @ ${coverTime.toFixed(2)}s，重渲染 9:16 / 3:4 封面`];
          }
          // sync the newest cover.html/css/js and changed cover data into stage/
          saveStageData(stageDir, stageData, ASSETS_STAGE);
          const coverFiles = ['cover-9x16.png', 'cover-9x16.jpg', 'cover-3x4.png', 'cover-3x4.jpg'];
          await runProcess(process.execPath, [path.join(ASSETS_STAGE, 'render_cover.cjs'), stageDir, '9x16', path.join(projectDir, 'out', coverFiles[0]), path.join(projectDir, 'out', coverFiles[1])], { cwd: projectDir, timeoutMs: 120000 });
          await runProcess(process.execPath, [path.join(ASSETS_STAGE, 'render_cover.cjs'), stageDir, '3x4', path.join(projectDir, 'out', coverFiles[2]), path.join(projectDir, 'out', coverFiles[3])], { cwd: projectDir, timeoutMs: 120000 });
          for (const out of project.outputs || []) {
            if (out.id && out.id.startsWith('cover')) {
              try { out.size = fs.statSync(store.resolveMedia(out.path)).size; } catch {}
            }
          }
          project.updatedAt = new Date().toISOString();
          store.saveProject(project);
          sendJson(res, 200, { ok: true, project: projectSummary(store.getProject(project.id)) });
        } catch (error) {
          sendError(res, 500, `封面重做失败：${shortError(error)}`);
        }
        return;
      }

      if (method === 'POST' && parts.length === 1 && parts[0] === 'themes') {
        const body = await readJson(req);
        const description = cleanText(body.description, 1500);
        if (description.length < 6) { sendError(res, 400, '请用一句话描述你想要的视觉风格。'); return; }
        const theme = await createThemeFromDescription(store, { description, name: body.name });
        sendJson(res, 201, { theme });
        return;
      }

      if (method === 'POST' && parts.length === 1 && parts[0] === 'voices') {
        const body = await readJson(req, 48 * 1024 * 1024);
        const created = await createCloneVoice(store, body);
        sendJson(res, 201, created);
        return;
      }

      if (method === 'GET' && parts.length === 1 && parts[0] === 'media') {
        const target = store.resolveMedia(url.searchParams.get('path'));
        if (!target) { sendError(res, 400, '文件路径无效'); return; }
        sendFile(req, res, target, url.searchParams.get('download') === '1');
        return;
      }

      sendError(res, 404, '接口不存在');
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      if (error && (error.name === 'AbortError' || error.code === 'ETIMEDOUT')) {
        sendError(res, 504, '操作超时，请稍后重试。');
        return;
      }
      const status = Number(error?.status) || 500;
      console.warn('[video-workbench] request failed:', error?.message || error);
      sendError(res, status, error?.message || '视频工作台发生错误');
    }
  };

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: API_PREFIX,
    auth: 'required',
    handler,
  }), 'video-workbench: workbench API');
}
