import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BRAND,
  buildReleaseCopy,
  fallbackSlideMeta,
  generateReleaseExtras,
  generateSlideMeta,
  generateSceneDesigns,
  generateDirectorTreatment,
  generateScriptFromIdea,
  groupNarration,
  normalizeNarration,
  spokenChars,
} from './story.mjs';
import { envValue } from './llm.mjs';
import { critiqueStage3d, critiqueOne } from './visual-critic.mjs';
import { generateShotPrograms, reviseShotProgram, generateFallback2d } from './shot-program.mjs';
import { generateFactCheck, reviseScriptFromFactCheck } from './fact-check.mjs';
import { ensureDir, readJson, writeJson } from './store.mjs';

export const STEPS = [
  { key: 'factcheck', label: '联网验证 · 终稿' },
  { key: 'plan', label: '内容与分镜' },
  { key: 'voice', label: '生成配音' },
  { key: 'timeline', label: '对齐时间轴' },
  { key: 'audio', label: '选曲与混音' },
  { key: 'render', label: '渲染画面' },
  { key: 'encode', label: '编码成片' },
  { key: 'deliver', label: '生成封面与物料' },
  { key: 'qa', label: '终检交付' },
];

function envWith(extra = {}) {
  const inherited = { ...process.env };
  const nodePathParts = [
    process.env.NODE_PATH,
    path.join(os.homedir(), '.npm-global', 'lib', 'node_modules'),
    '/opt/homebrew/lib/node_modules',
    '/usr/local/lib/node_modules',
  ].filter(Boolean);
  return { ...inherited, ...extra, NODE_PATH: [...new Set(nodePathParts.join(':').split(':').filter(Boolean))].join(':') };
}

function runProcess(command, args, options = {}) {
  const {
    cwd,
    env,
    timeoutMs = 30 * 60 * 1000,
    onStdout,
  } = options;
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env: envWith(env), stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let killedByTimeout = false;
    const timer = setTimeout(() => {
      killedByTimeout = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    let stdoutLineBuffer = '';
    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      stdout += text;
      if (onStdout) {
        stdoutLineBuffer += text;
        const lines = stdoutLineBuffer.split(/\r?\n/);
        stdoutLineBuffer = lines.pop() || '';
        for (const line of lines) if (line.trim()) onStdout(line.trim());
      }
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(new Error(`${command} 启动失败：${error.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) {
        if (onStdout && stdoutLineBuffer.trim()) onStdout(stdoutLineBuffer.trim());
        resolve({ stdout, stderr });
        return;
      }
      const why = killedByTimeout ? '运行超时' : `退出码 ${code}`;
      const tail = (stderr || stdout || '').trim().slice(-2600);
      const error = new Error(`${path.basename(command)} ${why}${tail ? `\n${tail}` : ''}`);
      error.stdout = stdout;
      error.stderr = stderr;
      error.exitCode = code;
      reject(error);
    });
  });
}

function shortError(error) {
  return String(error && error.message ? error.message : error).replace(/\s+/g, ' ').trim().slice(0, 1800);
}

function slugForFile(title, fallback) {
  const cleaned = String(title || '')
    .replace(/[\\/:*?"<>|\n\r\t]/g, ' ')
    .replace(/\s+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, 36);
  return cleaned || fallback;
}

export function saveStageData(stageDir, data, assetsStage) {
  ensureDir(stageDir);
  for (const name of ['index.html', 'stage.css', 'stage.js', 'scene.js', 'cover.html', 'cover.css', 'cover.js']) {
    fs.copyFileSync(path.join(assetsStage, name), path.join(stageDir, name));
  }
  fs.writeFileSync(path.join(stageDir, 'data.js'), `window.VW_STAGE = ${JSON.stringify(data)};\n`);
}

function escapeStageHtml(value) {
  return String(value || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

// Every semantic scene type has a purpose-built 3D motif. The verbatim
// scene.type from the 2D storyboard is the source of truth — never the
// slide index or a theme/default group.
export const THREE_D_MOTIF_BY_TYPE = {
  threshold: { motif: 'threshold', accent: 0, label: '边界' },
  gates: { motif: 'gate', accent: 1, label: '门口' },
  wave: { motif: 'wave', accent: 3, label: '波动' },
  shatter: { motif: 'shatter', accent: 1, label: '扩散' },
  filter: { motif: 'filter', accent: 0, label: '筛选' },
  balance: { motif: 'balance', accent: 3, label: '天平' },
  stack: { motif: 'stack', accent: 0, label: '层叠' },
  flow: { motif: 'flow', accent: 2, label: '流转' },
  split: { motif: 'split', accent: 1, label: '分裂' },
  network: { motif: 'network', accent: 3, label: '网络' },
  prism: { motif: 'prism', accent: 2, label: '折射' },
  pulse: { motif: 'pulse', accent: 3, label: '脉冲' },
  matrix: { motif: 'matrix', accent: 2, label: '矩阵' },
};

export function threeDMotifForSlide(slide) {
  const type = slide && slide.scene && slide.scene.type;
  return THREE_D_MOTIF_BY_TYPE[type] || { motif: 'pulse', accent: 3, label: '脉冲' };
}

// The 3D mode reuses the same slides/timeline/audio as the 2D workbench stage.
// It only swaps the renderer for a Three.js/WebGL stage with bloom and camera motion.
export function saveStage3dData(stageDir, data, assetsStage3d) {
  ensureDir(stageDir);
  for (const name of ['index.html', 'scene.js']) {
    fs.copyFileSync(path.join(assetsStage3d, name), path.join(stageDir, name));
  }
  fs.cpSync(path.join(assetsStage3d, 'lib'), path.join(stageDir, 'lib'), { recursive: true, force: true });
  if (fs.existsSync(path.join(assetsStage3d, 'tex'))) fs.cpSync(path.join(assetsStage3d, 'tex'), path.join(stageDir, 'tex'), { recursive: true, force: true });
  if (fs.existsSync(path.join(assetsStage3d, 'models'))) fs.cpSync(path.join(assetsStage3d, 'models'), path.join(stageDir, 'models'), { recursive: true, force: true });
  const slides = data.slides || [];
  const screens = slides.map((slide, index) => {
    const title = escapeStageHtml(slide.title || '');
    const accent = escapeStageHtml(slide.accent || '');
    const highlightedTitle = accent && title.includes(accent)
      ? title.replace(accent, `<span class="hl">${accent}</span>`)
      : title;
    const motifInfo = threeDMotifForSlide(slide);
    return {
      idx: index,
      kicker: escapeStageHtml(slide.kicker || `SHOT ${String(index + 1).padStart(2, '0')}`),
      lv: 0,
      group: motifInfo.accent,
      motif: motifInfo.motif,
      motifLabel: (slide.scene && slide.scene.design && slide.scene.design.tag) || motifInfo.label,
      labels: Array.isArray(slide.scene && slide.scene.labels) ? slide.scene.labels : [],
      design: (slide.scene && slide.scene.design) || null,
      lightLook: (slide.scene && slide.scene.design && slide.scene.design.light) || motifInfo.motif,
      title: highlightedTitle,
      sub: String(slide.sub || ''),
      dur: Number(slide.dur) || 0,
      start: Number(slide.start) || 0,
      cues: (slide.cues || []).map((cue) => ({
        t: escapeStageHtml(cue.text || ''),
        s: (Number(cue.s) || 0) / 1000,
        e: (Number(cue.e) || 0) / 1000,
      })),
    };
  });
  fs.writeFileSync(path.join(stageDir, 'data.js'), [
    `window.SCREENS = ${JSON.stringify(screens)};`,
    `window.TOTAL = ${JSON.stringify(Number(data.total) || 0)};`,
    "window.GROUP_LABEL = ['3D · 01', '3D · 02', '3D · 03', '3D · 04'];",
    `window.VW_THEME = ${JSON.stringify({ palette: data.theme?.palette || null, mode: data.theme?.mode || 'dark', name: data.theme?.name || '', displayFont: data.theme?.displayFont || 'sans', texture: data.theme?.texture || '', decor: data.theme?.decor || '' })};`,
    '',
  ].join('\n'));
}

function imageSize(file) {
  try {
    const buffer = fs.readFileSync(file);
    // PNG
    if (buffer.length > 24 && buffer.toString('ascii', 1, 4) === 'PNG') {
      return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
    }
  } catch {}
  return null;
}

function statSize(file) {
  try { return fs.statSync(file).size; } catch { return 0; }
}

function outputRecord({ id, kind, label, path: relativePath, previewPath, mime, filename, note, posterPath }) {
  return {
    id,
    kind,
    label,
    path: relativePath,
    previewPath: previewPath || relativePath,
    mime,
    filename: filename || path.basename(relativePath),
    note: note || '',
    posterPath: posterPath || '',
  };
}

/**
 * Run the whole video pipeline. The function mutates the persisted project
 * document at every meaningful step and throws on hard failures.
 */
export async function runGeneration({ store, projectId, pluginDir, reuseAudio = false }) {
  let project = store.getProject(projectId);
  if (!project) throw new Error('项目不存在');
  const projectDir = store.projectDir(projectId);
  const vendor = path.join(pluginDir, 'vendor');
  const assetsStage = path.join(pluginDir, 'assets', 'stage');
  const assetsStage3d = path.join(pluginDir, 'assets', 'stage3d');
  const theme = store.getTheme(project.themeId);
  const voice = store.getVoice(project.voiceId);
  if (!theme) throw new Error('视觉主题不存在');
  if (!voice) throw new Error('声音不存在');
  if (!envValue('OPENROUTER_API_KEY')) throw new Error('未配置 OPENROUTER_API_KEY，无法合成配音。');

  const stepIndex = (key) => STEPS.findIndex((item) => item.key === key);
  const update = (patch = {}) => {
    project = Object.assign(store.getProject(projectId), patch);
    store.saveProject(project);
    return project;
  };
  const log = (line) => {
    project = store.getProject(projectId) || project;
    project.logs = Array.isArray(project.logs) ? project.logs : [];
    project.logs.push(`[${new Date().toLocaleTimeString('zh-CN', { hour12: false })}] ${String(line).slice(0, 400)}`);
    if (project.logs.length > 220) project.logs = project.logs.slice(-220);
    store.saveProject(project);
  };
  const enterStage = (key, progressValue, message) => {
    const index = stepIndex(key);
    project = store.getProject(projectId) || project;
    project.status = 'running';
    project.stage = key;
    project.stageLabel = STEPS[index] ? STEPS[index].label : key;
    project.progress = Math.max(Number(project.progress) || 0, progressValue);
    project.message = message || project.stageLabel;
    project.steps = STEPS.map((step, i) => ({
      key: step.key,
      label: step.label,
      state: i < index ? 'done' : i === index ? 'running' : 'pending',
    }));
    store.saveProject(project);
  };
  const finishSteps = () => {
    project = store.getProject(projectId) || project;
    project.status = 'done';
    project.progress = 100;
    project.stage = 'done';
    project.stageLabel = '已完成';
    project.message = '视频与全部交付物已生成';
    project.steps = STEPS.map((step) => ({ key: step.key, label: step.label, state: 'done' }));
    project.completedAt = new Date().toISOString();
    store.saveProject(project);
  };

  try {
    update({ status: 'running', error: null, progress: 2, message: '开始生成', outputs: [] });
    log(`开始生成：${project.mode === 'idea' ? '内容创意' : '完整口播'} · ${theme.name} · ${voice.name}`);

    // 1. Script → web-verify → final draft (pause for user approval before any TTS)
    enterStage('factcheck', 5, project.mode === 'idea' ? '正在根据创意写稿，并联网搜索核查事实…' : '正在联网搜索核查口播稿…');
    let script;
    if (project.mode === 'idea') {
      script = normalizeNarration(project.script || await generateScriptFromIdea({
        idea: project.input,
        theme,
        durationSec: project.durationSec || 60,
      }));
      log(`口播稿已生成，约 ${spokenChars(script)} 字`);
      update({ script });
    } else {
      script = normalizeNarration(project.script || project.input);
      update({ script });
      log(`已读取口播稿，约 ${spokenChars(script)} 字`);
    }
    if (spokenChars(script) < 20) throw new Error('口播稿太短，至少需要约 20 个有效字符。');
    if (!project.scriptApproved) {
      const draftTitle = project.userTitle || project.title || '';
      let factCheck = null, revision = { finalScript: script, changes: [], notes: [] };
      try {
        factCheck = await generateFactCheck({ title: draftTitle, script });
        revision = await reviseScriptFromFactCheck({ title: draftTitle, script, factCheck });
      } catch (error) { log(`联网核查失败：${shortError(error)}`); }
      const finalScript = revision.finalScript || script;
      let factCheckAfter = factCheck;
      if (factCheck && finalScript !== script) {
        try { factCheckAfter = await generateFactCheck({ title: draftTitle, script: finalScript }); } catch (error) { log(`改稿后复验失败：${shortError(error)}`); }
      }
      update({
        draftScript: script, script: finalScript, finalScript, factCheck, factCheckAfter,
        scriptRevision: revision, scriptApproved: false,
        status: 'needs_review', progress: 12, stage: 'needs_review', stageLabel: '待确认终稿',
        message: factCheck ? '终稿已生成，请确认后再继续配音与分镜' : '联网核查未完成，请查看终稿后确认',
        steps: STEPS.map((step, i) => ({ key: step.key, label: step.label, state: i === 0 ? 'done' : 'pending' })),
      });
      log(`终稿已生成，等待确认：${spokenChars(finalScript)} 字，${factCheck ? '已联网核查' : '未完成联网核查'}${revision.changes.length ? `，改动 ${revision.changes.length} 处` : ''}`);
      return;
    }
    enterStage('plan', 5, project.mode === 'idea' ? '正在根据终稿切分口播稿…' : '正在切分口播稿…');
    const groups = Array.isArray(project.slideGroups) && project.slideGroups.length ? project.slideGroups.map((x) => normalizeNarration(String(x || ''))).filter(Boolean) : groupNarration(script, theme);
    const groupedScript = groups.join('\n\n');
    if (spokenChars(groupedScript) !== spokenChars(script)) {
      throw new Error('口播稿分屏时丢失了文本，已停止生成，请重试。');
    }

    let meta = project.slideMeta;
    let cover = project.cover;
    if (!meta || !Array.isArray(meta) || meta.length !== groups.length) {
      enterStage('plan', 9, '正在设计标题、分镜与画面模块…');
      try {
        const plan = await generateSlideMeta({ groups, theme, hintTitle: project.userTitle || '' });
        meta = plan.slides;
        cover = plan.cover;
        log(`分镜已生成：${meta.length} 屏`);
      } catch (error) {
        log(`分镜 AI 生成失败，使用基础分镜：${shortError(error)}`);
        const fallback = fallbackSlideMeta(groups, theme);
        meta = fallback.slides;
        cover = fallback.cover;
      }
    }
    let title = project.userTitle || project.title || (project.slideMetaPlan && project.slideMetaPlan.videoTitle) || '';
    if (!title) title = cover.lines.join('，').slice(0, 50) || groups[0].slice(0, 28);
    if (!cover.lines || !cover.lines.length) cover = { ...cover, lines: [title.slice(0, 18)] };
    const slideMeta = meta.map((item) => ({
      title: item.title,
      accent: item.accent || '',
      sub: item.sub || '',
      kicker: item.kicker || '',
      scene: item.scene || null,
    }));

    if ((project.style3d || project.visualEngine === 'shot-program') && !project.director) {
      try {
        update({ message: '正在写导演阐述：先定视觉命题，再设计画面…' });
        const director = await generateDirectorTreatment({ title, groups, slides: slideMeta, theme });
        update({ director });
        log(`导演阐述完成：${director.thesis || director.visualThesis || '已建立视觉方向'}`);
      } catch (error) {
        log(`导演阐述失败，继续按分镜设计：${shortError(error)}`);
      }
    }
    const shotProgramSet = Array.isArray(project.shotPrograms) && project.shotPrograms.length === slideMeta.length && project.shotPrograms.every((q) => q && q.code && !q.syntaxError);
    const shotProgramNeeds3dRepair = Boolean(project.style3d) && Array.isArray(project.shotPrograms) && project.shotPrograms.some((q) => q && q.medium !== '3d');
    if (project.visualEngine === 'shot-program' && (!shotProgramSet || shotProgramNeeds3dRepair)) {
      try {
        update({ message: '正在按导演的逐镜 whatToSee 生成自由 Shot Program…' });
        const programs = await generateShotPrograms({ slides: slideMeta, groups, theme, director: project.director || null, forceMedium: project.style3d ? '3d' : undefined });
        const got = programs.filter(Boolean).length;
        update({ shotPrograms: programs, shotProgramCount: got });
        log(`Shot Program 生成：${got} / ${slideMeta.length} 屏（无固定 scene.type / shape 白名单）`);
        if (got < slideMeta.length) throw new Error(`Shot Program 生成不完整：${got}/${slideMeta.length} 屏。已停止，不会悄悄回退旧 2D。`);
      } catch (error) { update({ shotPrograms: null, shotProgramCount: 0 }); log(`Shot Program 生成失败：${shortError(error)}`); throw error; }
    }
    if (project.visualEngine !== 'shot-program' && project.style3d && slideMeta.some((item) => !(item.scene && item.scene.design))) {
      try {
        update({ message: '正在为每屏口播生成专属 3D 场景…' });
        const designs = await generateSceneDesigns({ groups, slides: slideMeta, theme, director: project.director || null });
        let got = 0;
        designs.forEach((design, index) => {
          if (!design) return;
          slideMeta[index].scene = { ...(slideMeta[index].scene || {}), design };
          got += 1;
        });
        log(`专属 3D 场景设计完成：${got} / ${slideMeta.length} 屏`);
      } catch (error) {
        log(`专属 3D 场景设计失败，回退旧场景：${shortError(error)}`);
      }
    }
    update({
      script: groupedScript,
      title,
      cover,
      slideMeta,
      slug: project.slug || slugForFile(title, projectId),
    });
    fs.writeFileSync(path.join(projectDir, '口播稿.txt'), groupedScript);
    fs.writeFileSync(path.join(projectDir, 'input.txt'), project.input || '');
    writeJson(path.join(projectDir, 'slides_groups.json'), { groups: groups.map((_, index) => [index + 1]) });
    await runProcess('python3', [
      path.join(vendor, 'scripts', 'make_slides.py'),
      '--base', projectDir, '--script', '口播稿.txt', '--groups', 'slides_groups.json', '--out', 'slides.json',
    ], { cwd: projectDir });
    const slideSpecs = readJson(path.join(projectDir, 'slides.json'), []);
    slideSpecs.forEach((spec, index) => {
      spec.title = slideMeta[index]?.title || spec.title || '';
    });
    writeJson(path.join(projectDir, 'slides.json'), slideSpecs);
    const totalCueCount = slideSpecs.reduce((sum, spec) => sum + (spec.cues?.length || 0), 0);
    log(`字幕与分屏已整理：${groups.length} 屏 / ${totalCueCount} 条`);

    // 2. Voice
    let timeline;
    const canReuseAudio = Boolean(reuseAudio) && fs.existsSync(path.join(projectDir, 'audio', 'timeline.json')) && fs.existsSync(path.join(projectDir, 'audio', 'mix_full.wav'));
    if (canReuseAudio) {
      enterStage('voice', 17, '复用已生成的配音与时间轴…');
      timeline = readJson(path.join(projectDir, 'audio', 'timeline.json'));
      if (!timeline || !Array.isArray(timeline.slides) || !timeline.total_ms) throw new Error('复用配音失败：timeline.json 无效');
      update({ total: timeline.total_ms / 1000, voiceEnd: timeline.voice_end_ms / 1000 });
      enterStage('timeline', 31, '复用现有时间轴…');
      enterStage('audio', 39, '复用现有配乐与混音…');
      log(`复用已生成配音、时间轴与混音（跳过 TTS） · ${(timeline.total_ms / 1000).toFixed(1)} 秒`);
    } else {
    enterStage('voice', 17, voice.kind === 'clone' ? '正在用你的克隆声线合成配音…' : `正在用「${voice.name}」合成配音…`);

    const scriptPath = path.join(projectDir, '口播稿.txt');
    fs.writeFileSync(scriptPath, groupedScript);
    const voiceArgs = [
      path.join(vendor, 'audio', 'gen_voice_chunks.py'),
      '--base', projectDir, '--script', '口播稿.txt', '--out', 'audio/chunks', '--force',
    ];
    fs.rmSync(path.join(projectDir, 'audio', 'chunks'), { recursive: true, force: true });
    ensureDir(path.join(projectDir, 'audio', 'chunks'));
    if (voice.kind === 'clone') {
      const voiceDir = path.join(projectDir, 'voice');
      ensureDir(voiceDir);
      const referenceFile = path.join(voiceDir, 'reference.wav');
      if (voice.referencePath) fs.copyFileSync(store.absolute(voice.referencePath), referenceFile);
      writeJson(path.join(voiceDir, 'voice.json'), {
        id: voice.id,
        name: voice.name,
        provider: 'OpenRouter / Fish Audio',
        model: voice.model || 'fish-audio/s3-pro:free',
        mode: 'stateless_voice_clone',
        speed: Number(voice.speed) || 0.94,
        max_chars: 55,
        reference: 'reference.wav',
        reference_full: 'reference.wav',
        reference_transcript: voice.transcript || '',
        consent: voice.consent || '',
        source: 'uploaded by the user in the workbench',
      });
      voiceArgs.push('--voice-config', 'voice/voice.json');
      log(`使用克隆声线「${voice.name}」`);
    } else {
      voiceArgs.push('--no-voice-clone', '--voice', voice.providerVoiceId, '--speed', String(voice.speed || 0.94), '--model', voice.model || 'fish-audio/s3-pro:free');
      log(`使用固定音色「${voice.name}」`);
    }
    await runProcess('python3', voiceArgs, { cwd: projectDir, timeoutMs: 45 * 60 * 1000 });
    const chunkFiles = fs.readdirSync(path.join(projectDir, 'audio', 'chunks')).filter((name) => /^chunk_\d+\.json$/.test(name) && !name.endsWith('.timestamps.json'));
    log(`配音合成完成：${chunkFiles.length} 个片段`);

    // 3. Timeline
    enterStage('timeline', 31, '正在逐字对齐时间轴…');
    await runProcess('python3', [
      path.join(vendor, 'scripts', 'build_timeline_and_voice.py'),
      '--base', projectDir,
    ], { cwd: projectDir, timeoutMs: 10 * 60 * 1000 });
    timeline = readJson(path.join(projectDir, 'audio', 'timeline.json'));
    if (!timeline || !Array.isArray(timeline.slides) || !timeline.total_ms) throw new Error('时间轴生成失败：timeline.json 无效');
    update({ total: timeline.total_ms / 1000, voiceEnd: timeline.voice_end_ms / 1000 });
    log(`时间轴对齐完成：${(timeline.total_ms / 1000).toFixed(1)} 秒 / ${timeline.slides.length} 屏`);

    // 4. Music + mix
    enterStage('audio', 39, '正在按口播情绪选曲并混音…');
    await runProcess('python3', [
      path.join(vendor, 'scripts', 'music_brief.py'),
      '--script', '口播稿.txt', '--timeline', 'audio/timeline.json', '--out', 'audio/music_brief.json',
    ], { cwd: projectDir, timeoutMs: 60 * 1000 });
    await runProcess('python3', [
      path.join(vendor, 'scripts', 'select_music.py'),
      '--brief', 'audio/music_brief.json', '--out', 'audio/music_selection.json',
      '--library', path.join(vendor, 'music_library.json'), '--history', store.musicHistoryPath,
    ], { cwd: projectDir, timeoutMs: 60 * 1000 });
    const selection = readJson(path.join(projectDir, 'audio', 'music_selection.json'));
    if (!selection || !selection.track || !selection.attribution_music) throw new Error('配乐选曲失败：没有可用曲目');
    const track = selection.track;
    log(`选中配乐：${track.title} — ${selection.attribution_music}`);
    await runProcess('python3', [
      path.join(vendor, 'scripts', 'fetch_music.py'),
      '--selection', 'audio/music_selection.json', '--out-dir', 'audio/music',
    ], { cwd: projectDir, timeoutMs: 5 * 60 * 1000 });
    const trackWav = path.join('audio', 'music', `${track.id}.wav`);
    await runProcess('python3', [
      path.join(vendor, 'audio', 'make_music_bed.py'),
      '--selection', 'audio/music_selection.json', '--timeline', 'audio/timeline.json',
      '--track', trackWav, '--brief', 'audio/music_brief.json', '--out', 'audio/music_full.wav',
    ], { cwd: projectDir, timeoutMs: 5 * 60 * 1000 });
    await runProcess('bash', [path.join(vendor, 'audio', 'voice_eq.sh')], { cwd: projectDir, timeoutMs: 5 * 60 * 1000 });
    await runProcess('python3', [path.join(vendor, 'audio', 'make_sfx.py')], { cwd: projectDir, timeoutMs: 5 * 60 * 1000 });
    await runProcess('python3', [path.join(vendor, 'audio', 'mix_audio.py')], { cwd: projectDir, timeoutMs: 5 * 60 * 1000 });
    await runProcess('ffmpeg', [
      '-hide_banner', '-v', 'error', '-y', '-i', 'audio/mix_premaster.wav',
      '-af', 'loudnorm=I=-14:TP=-1.5:LRA=7', '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', 'audio/mix_full.wav',
    ], { cwd: projectDir, timeoutMs: 10 * 60 * 1000 });
    update({
      music: {
        id: track.id, title: track.title, artist: track.artist,
        attribution: track.attribution, attribution_music: selection.attribution_music,
        reason: selection.reason || '',
      },
    });
    if (!project.musicRecorded) {
      store.markMusicUsed(track, title, projectId);
      update({ musicRecorded: true });
    }
    log('选曲、音效与响度处理完成');
    }

    // 5. Stage data
    enterStage('render', 54, '正在渲染 1080×1920 画面…');
    const timedSlides = timeline.slides.map((slide, index) => ({
      ...slide,
      ...slideMeta[index],
      cues: slide.cues || [],
    }));
    const stageData = {
      brand: BRAND,
      title,
      total: timeline.total_ms / 1000,
      voiceEnd: timeline.voice_end_ms / 1000,
      theme,
      slides: timedSlides,
      cover: { ...cover, number: 1 },
      tail: { title: '你怎么看？', sub: '评论区聊聊' },
    };
    const stageDir = path.join(projectDir, 'stage');
    saveStageData(stageDir, stageData, assetsStage);
    const use3d = Boolean(project.style3d) && project.visualEngine !== 'shot-program' && project.visualEngine !== 'program';
    let stage3dDir = null;
    let threeDIndexes = [];
    if (use3d) {
      threeDIndexes = stageData.slides.map((_, index) => index);
      stage3dDir = path.join(projectDir, 'stage3d');
      saveStage3dData(stage3dDir, stageData, assetsStage3d);
      log(`3D 模式：${threeDIndexes.length} 屏逐屏匹配 3D 场景，不使用重复背景`);
    }
    const layoutResult = await runProcess(process.execPath, [path.join(assetsStage, 'check_layout.cjs'), stageDir], {
      cwd: projectDir, timeoutMs: 120000,
    }).catch((error) => ({ stdout: error.stdout || '', stderr: error.stderr || error.message, failed: true }));
    let layoutReport = null;
    try { layoutReport = JSON.parse(layoutResult.stdout); } catch {}
    if (layoutResult.failed) log(`布局检查未通过（继续渲染，请复核）：${shortError(layoutResult.stderr || layoutResult.stdout)}`);
    else {
      const issues = (layoutReport?.report || []).flatMap((row) => row.issues.map((issue) => `${row.n}:${issue}`));
      if (issues.length) log(`布局检查提示：${issues.join('，')}`);
    }

    // 6. Render frames in parallel
    const totalFrames = Math.ceil((timeline.total_ms / 1000) * 30);
    const framesDir = path.join(projectDir, 'frames', 'full');
    fs.rmSync(framesDir, { recursive: true, force: true });
    ensureDir(framesDir);
    const workers = Math.min(4, Math.max(1, Math.ceil(totalFrames / 350)));
    const work = [];
    let renderedFrames = 0;
    let lastProgressWrite = 0;
    for (let w = 0; w < workers; w += 1) {
      const startFrame = Math.floor(totalFrames * w / workers);
      const endFrame = Math.floor(totalFrames * (w + 1) / workers);
      let workerDone = 0;
      work.push(runProcess(process.execPath, [path.join(assetsStage, 'render_frames.cjs')], {
        cwd: projectDir,
        timeoutMs: 60 * 60 * 1000,
        env: { STAGE_DIR: stageDir, OUTDIR: framesDir, START: String(startFrame), END: String(endFrame) },
        onStdout: (line) => {
          if (line.startsWith('PROGRESS ')) {
            const [, done, total] = line.split(' ');
            const nextDone = Number(done) || 0;
            renderedFrames += Math.max(0, nextDone - workerDone);
            workerDone = Math.max(workerDone, nextDone);
            void total;
            const now = Date.now();
            if (now - lastProgressWrite > 800) {
              lastProgressWrite = now;
              const percent = 54 + Math.min(24, Math.round((renderedFrames / totalFrames) * 28));
              update({ progress: percent, message: `正在渲染画面 · ${Math.min(totalFrames, renderedFrames)} / ${totalFrames} 帧` });
            }
          }
        },
      }));
    }
    await Promise.all(work);
    if (project.visualEngine === 'shot-program' && Array.isArray(project.shotPrograms) && project.shotPrograms.filter(Boolean).length === timeline.slides.length) {
      const shotTheme = theme ? { id: theme.id, name: theme.name, mode: theme.mode, texture: theme.texture, displayFont: theme.displayFont, material: theme.material, palette: theme.palette || {}, styleNotes: theme.styleNotes || [] } : null;
      const shotSlides = project.shotPrograms.map((q, i) => ({ ...q, ...(shotTheme ? { theme: shotTheme } : {}), start: timeline.slides[i].start, end: timeline.slides[i].end, dur: timeline.slides[i].dur }));
      const shotFile = path.join(projectDir, 'shotPrograms.timeline.json');
      writeJson(shotFile, shotSlides);
      fs.rmSync(framesDir, { recursive: true, force: true }); ensureDir(framesDir);
      const shotWork = [];
      for (let k = 0; k < workers; k += 1) {
        const a = Math.floor(totalFrames * k / workers), b = Math.ceil(totalFrames * (k + 1) / workers);
        shotWork.push(runProcess(process.execPath, [path.join(assetsStage3d, '..', 'shotlab', 'render_timeline.cjs'), shotFile, framesDir, String(a), String(b)], { cwd: projectDir, timeoutMs: 60 * 60 * 1000 }));
      }
      await Promise.all(shotWork);
      const d3 = shotSlides.map((q, i) => q.medium === '3d' ? i + 1 : null).filter(Boolean);
      const d2 = shotSlides.map((q, i) => q.medium !== '3d' ? i + 1 : null).filter(Boolean);
      update({ used3dSlides: d3, used2dSlides: d2, renderMode: 'shot-program-canvas-three' });
      log(`Shot Program 渲染完成：${shotSlides.length} 屏（2D ${d2.length} / 3D ${d3.length}），${totalFrames} 帧`);
      if (!project.skipShotProgramReview) try {
        const critiqueAt = async (ci) => {
          const q = shotSlides[ci];
          const fr = Math.min(totalFrames - 1, Math.floor((q.start + q.end) * 0.5 * 30));
          const cr = await critiqueOne({ framePath: path.join(framesDir, `f_${String(fr).padStart(5, '0')}.png`), whatToSee: q.whatToSee || q.sub || '', title: q.title || '', index: ci + 1 });
          return { ...cr, screen: ci + 1, programTitle: q.title || '' };
        };
        const summarize = (arr) => ({ averageMatch: Math.round(arr.reduce((a, b) => a + (Number(b.matchScore) || 0), 0) / arr.length), averageQuality: Math.round(arr.reduce((a, b) => a + (Number(b.qualityScore) || 0), 0) / arr.length), passed: arr.filter((x) => x.verdict === 'pass').length, total: arr.length, results: arr });
        // 2026-12-25 第一次 GPT6.3 基线：参考帧 72/58；交付按整组平均 >=70 且 >=58 验收。
        // The Vision critic remains strict and often says revise even at 72/58, so verdict alone is not the gate.
        const accepted = (sm) => sm.averageMatch >= 70 && sm.averageQuality >= 58;
        let crit = []; for (let ci = 0; ci < shotSlides.length; ci += 1) crit.push(await critiqueAt(ci));
        let sc = summarize(crit);
        update({ shotProgramCritique: sc, qa: { ...(project.qa || {}), shotProgramCritique: { averageMatch: sc.averageMatch, averageQuality: sc.averageQuality, passed: sc.passed, total: sc.total } } });
        log(`Shot Program 视觉评审：通过 ${sc.passed}/${sc.total}，匹配 ${sc.averageMatch}，质量 ${sc.averageQuality}`);
        const rerenderAt = async (ci) => {
          const q = shotSlides[ci]; const a = Math.floor(q.start * 30), b = Math.ceil(q.end * 30);
          await runProcess(process.execPath, [path.join(assetsStage3d, '..', 'shotlab', 'render_timeline.cjs'), shotFile, framesDir, String(a), String(b)], { cwd: projectDir, timeoutMs: 30 * 60 * 1000 });
        };
        const syncMedia = () => { const f3 = shotSlides.map((q, i) => q.medium === '3d' ? i + 1 : null).filter(Boolean); const f2 = shotSlides.map((q, i) => q.medium === '3d' ? null : i + 1).filter(Boolean); update({ shotPrograms: shotSlides, used3dSlides: f3, used2dSlides: f2 }); };
        // round 1: rewrite only the screens whose visual critique failed, then re-review them
        const fail = accepted(sc) ? [] : crit.map((c, i) => c.verdict === 'pass' ? -1 : i).filter((i) => i >= 0);
        if (fail.length) {
          log(`Shot Program 自动修改 ${fail.length} 屏：按评审意见改代码后重渲…`);
          for (const ci of fail) { try { const q = shotSlides[ci]; const rv = await reviseShotProgram({ program: q, critique: crit[ci], slide: slideMeta[ci], text: groups[ci], theme }); if (rv && rv.code && !rv.syntaxError) shotSlides[ci] = { ...rv, start: q.start, end: q.end, dur: q.dur }; } catch (e) { log(`Shot Program 修改失败 ${ci + 1}：${shortError(e)}`); } }
          writeJson(shotFile, shotSlides); syncMedia();
          for (const ci of fail) await rerenderAt(ci);
          for (const ci of fail) crit[ci] = await critiqueAt(ci);
          sc = summarize(crit); update({ shotProgramCritique: sc }); log(`Shot Program 修改后评审：通过 ${sc.passed}/${sc.total}`);
        }
        // round 2: still failed -> same free-form system, force 2D canvas fallback
        const fail2 = accepted(sc) ? [] : crit.map((c, i) => c.verdict === 'pass' ? -1 : i).filter((i) => i >= 0);
        if (fail2.length) {
          log(`Shot Program 2D 兜底 ${fail2.length} 屏…`);
          for (const ci of fail2) { try { const q = shotSlides[ci]; const fb = await generateFallback2d({ slide: slideMeta[ci], text: groups[ci], theme, directorShot: project.director?.shots?.[ci] || null, index: ci + 1 }); if (fb && fb.code && !fb.syntaxError) shotSlides[ci] = { ...fb, medium: '2d', build: 'canvas2d', start: q.start, end: q.end, dur: q.dur }; } catch (e) { log(`Shot Program 2D 兜底失败 ${ci + 1}：${shortError(e)}`); } }
          writeJson(shotFile, shotSlides); syncMedia();
          for (const ci of fail2) await rerenderAt(ci);
          for (const ci of fail2) crit[ci] = await critiqueAt(ci);
          sc = summarize(crit); update({ shotProgramCritique: sc }); log(`Shot Program 2D 兜底后评审：通过 ${sc.passed}/${sc.total}`);
        }
        update({ qa: { ...(project.qa || {}), shotProgramCritique: { averageMatch: sc.averageMatch, averageQuality: sc.averageQuality, passed: sc.passed, total: sc.total } } });
      } catch (error) { log(`Shot Program 视觉评审未完成：${shortError(error)}`); }

    }
    if (stage3dDir && threeDIndexes.length) {
      // The 2D pass above is the safe base. Now render matched slides in real
      // WebGL and replace only those frame ranges — no blanket 3D repetition.
      const frames3dDir = path.join(projectDir, 'frames3d', 'full');
      fs.rmSync(frames3dDir, { recursive: true, force: true });
      ensureDir(frames3dDir);
      const work3d = [];
      for (let w = 0; w < workers; w += 1) {
        const startFrame = Math.floor(totalFrames * w / workers);
        const endFrame = Math.floor(totalFrames * (w + 1) / workers);
        work3d.push(runProcess(process.execPath, [path.join(assetsStage3d, 'render_frames.cjs')], {
          cwd: projectDir,
          timeoutMs: 60 * 60 * 1000,
          env: { STAGE_DIR: stage3dDir, OUTDIR: frames3dDir, START: String(startFrame), END: String(endFrame) },
        }));
      }
      await Promise.all(work3d);
      for (const index of threeDIndexes) {
        const slide = timeline.slides[index];
        const from = Math.max(0, Math.floor(slide.start * 30));
        const to = Math.ceil(slide.end * 30);
        for (let frame = from; frame < to; frame += 1) {
          const name = `f_${String(frame).padStart(5, '0')}.png`;
          fs.copyFileSync(path.join(frames3dDir, name), path.join(framesDir, name));
        }
      }
      log(`3D 匹配镜头已替换：${threeDIndexes.map((i) => i + 1).join('、')} 屏`);
      if (stage3dDir) project = update({ used3dSlides: threeDIndexes.map((i) => i + 1), renderMode: '3d-generated-design-theme-tone' });
    } else if (use3d) {
      log('3D 优先：没有匹配到可用的 3D 场景，自动转用 2D 渲染');
      project = update({ used3dSlides: [], renderMode: '2d-fallback' });
    }
    if (stage3dDir && threeDIndexes.length) {
      try {
        update({ message: '正在用视觉模型盲测每一屏：像什么、是否表达导演要求…' });
        const critique = await critiqueStage3d({ projectDir, slides: stageData.slides, director: project.director || null });
        project = update({ visualCritique: critique, qa: { ...(project.qa || {}), visualCritique: { averageMatch: critique.averageMatch, averageQuality: critique.averageQuality, passed: critique.passed, total: critique.total } } });
        log(`视觉评审：匹配 ${critique.averageMatch}/100，质量 ${critique.averageQuality}/100，通过 ${critique.passed}/${critique.total}`);
      } catch (error) {
        log(`视觉评审未完成（继续交付）：${shortError(error)}`);
      }
    }
    if (stage3dDir && threeDIndexes.length) {
      // 3D-mode cover: use a clean hero still from a semantic anchor, not the 2D abstract poster.
      const coverStage = stageData.slides.find((slide) => ['gates', 'threshold', 'stack', 'pulse'].includes(slide.scene && slide.scene.type)) || stageData.slides[0];
      const coverTime = Number(cover.bgTime) || (coverStage.start + coverStage.dur / 2);
      await runProcess(process.execPath, [path.join(assetsStage3d, 'render_cover_background.cjs'), stage3dDir, path.join(stageDir, 'cover-bg.jpg'), String(coverTime)], { cwd: projectDir, timeoutMs: 120000 });
      stageData.cover.heroImage = 'cover-bg.jpg';
      saveStageData(stageDir, stageData, assetsStage);
      log(`3D 封面底图已生成：${coverStage.title || coverStage.scene.type} @ ${coverTime.toFixed(2)}s`);
    }
    const frameFiles = fs.readdirSync(framesDir).filter((name) => /^f_\d{5}\.png$/.test(name));
    if (frameFiles.length !== totalFrames) throw new Error(`逐帧渲染不完整：期望 ${totalFrames} 帧，实际 ${frameFiles.length} 帧`);
    log(`逐帧渲染完成：${frameFiles.length} 帧`);

    // 7. Encode
    enterStage('encode', 82, '正在编码 MP4 / MOV…');
    const baseSlug = project.slug || slugForFile(title, projectId);
    const mp4Name = `${baseSlug}-1080x1920.mp4`;
    const movName = `${baseSlug}-1080x1920.mov`;
    const mp4 = path.join('out', mp4Name);
    const mov = path.join('out', movName);
    const attribution = project.music.attribution_music;
    await runProcess('ffmpeg', [
      '-hide_banner', '-v', 'error', '-y',
      '-framerate', '30', '-start_number', '0', '-i', 'frames/full/f_%05d.png',
      '-i', 'audio/mix_full.wav', '-t', String((timeline.total_ms / 1000).toFixed(3)),
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-pix_fmt', 'yuv420p',
      '-profile:v', 'high', '-level', '4.2', '-g', '60', '-bf', '2',
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
      '-metadata', `title=${title}`, '-metadata', `artist=${BRAND}`,
      '-metadata', `comment=${attribution}`, '-metadata', `copyright=${attribution}`,
      '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2', '-shortest', mp4,
    ], { cwd: projectDir, timeoutMs: 45 * 60 * 1000 });
    await runProcess('ffmpeg', ['-hide_banner', '-v', 'error', '-y', '-i', mp4, '-c', 'copy', '-movflags', '+faststart', mov], { cwd: projectDir });
    let videoInfo = null;
    try {
      const probe = await runProcess('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_name,width,height,r_frame_rate,channels,sample_rate', '-of', 'json', mp4], { cwd: projectDir });
      videoInfo = JSON.parse(probe.stdout);
    } catch (error) { log(`ffprobe 读取失败：${shortError(error)}`); }
    update({ videoInfo });
    log('MP4 / MOV 编码完成');

    // 8. Covers + contact sheet + SRT + release copy
    enterStage('deliver', 91, '正在生成封面、分镜图与发布文案…');
    const cover9Png = path.join('out', 'cover-9x16.png');
    const cover9Jpg = path.join('out', 'cover-9x16.jpg');
    const cover34Png = path.join('out', 'cover-3x4.png');
    const cover34Jpg = path.join('out', 'cover-3x4.jpg');
    await runProcess(process.execPath, [path.join(assetsStage, 'render_cover.cjs'), stageDir, '9x16', path.join(projectDir, cover9Png), path.join(projectDir, cover9Jpg)], { cwd: projectDir, timeoutMs: 120000 });
    await runProcess(process.execPath, [path.join(assetsStage, 'render_cover.cjs'), stageDir, '3x4', path.join(projectDir, cover34Png), path.join(projectDir, cover34Jpg)], { cwd: projectDir, timeoutMs: 120000 });
    await runProcess('python3', [
      path.join(assetsStage, 'contact_sheet.py'), '--base', projectDir,
      '--frames', 'frames/full', '--timeline', 'audio/timeline.json', '--out', 'out/contact-sheet.jpg',
    ], { cwd: projectDir, timeoutMs: 120000 });
    await runProcess('python3', [
      path.join(vendor, 'scripts', 'make_srt.py'), '--timeline', 'audio/timeline.json', '--out', 'out/subtitles.srt',
    ], { cwd: projectDir, timeoutMs: 60000 });
    const releaseSlides = timeline.slides.map((slide, index) => ({
      start: slide.start,
      title: slideMeta[index]?.title || slide.title || '',
    }));
    const extras = await generateReleaseExtras({ title, theme, script: groupedScript, slides: releaseSlides });
    const copy = buildReleaseCopy({
      title,
      project: { ...project, script: groupedScript, cover },
      theme,
      voice,
      music: project.music,
      slides: releaseSlides,
      extras,
    });
    fs.writeFileSync(path.join(projectDir, 'out', 'release-copy.md'), copy);
    log(`封面、分镜图、SRT 与发布文案已生成`);

    // 9. Final QA + outputs
    enterStage('qa', 97, '正在核对全部交付物…');
    const rel = (file) => store.relative(path.join(projectDir, file));
    const outputs = [
      outputRecord({ id: 'mp4', kind: 'video', label: '成片 MP4', path: rel(mp4), previewPath: rel(mp4), mime: 'video/mp4', filename: mp4Name, posterPath: rel(cover9Png) }),
      outputRecord({ id: 'mov', kind: 'video', label: '成片 MOV', path: rel(mov), previewPath: rel(mp4), mime: 'video/quicktime', filename: movName, note: '浏览器不支持 MOV 时，使用同内容 MP4 预览；下载仍是 MOV。' }),
      outputRecord({ id: 'contact', kind: 'image', label: '分镜 contact sheet', path: rel(path.join('out', 'contact-sheet.jpg')), mime: 'image/jpeg' }),
      outputRecord({ id: 'srt', kind: 'text', label: '字幕 SRT', path: rel(path.join('out', 'subtitles.srt')), mime: 'text/plain' }),
      outputRecord({ id: 'copy', kind: 'text', label: '发布文案', path: rel(path.join('out', 'release-copy.md')), mime: 'text/markdown' }),
      outputRecord({ id: 'cover916png', kind: 'image', label: '封面 9:16 · PNG', path: rel(cover9Png), mime: 'image/png' }),
      outputRecord({ id: 'cover916jpg', kind: 'image', label: '封面 9:16 · JPG', path: rel(cover9Jpg), mime: 'image/jpeg' }),
      outputRecord({ id: 'cover34png', kind: 'image', label: '封面 3:4 · PNG', path: rel(cover34Png), mime: 'image/png' }),
      outputRecord({ id: 'cover34jpg', kind: 'image', label: '封面 3:4 · JPG', path: rel(cover34Jpg), mime: 'image/jpeg' }),
      outputRecord({ id: 'mix', kind: 'audio', label: '混音音轨', path: rel(path.join('audio', 'mix_full.wav')), mime: 'audio/wav' }),
    ];
    for (const output of outputs) {
      const absolute = store.resolveMedia(output.path);
      output.size = absolute ? statSize(absolute) : 0;
      if (!output.size) throw new Error(`交付物缺失：${output.label}`);
    }
    const coversOk = [
      imageSize(path.join(projectDir, cover9Png)), imageSize(path.join(projectDir, cover34Png)),
    ];
    if (coversOk.some((item) => !item || item.width !== 1080 || (item.height !== 1920 && item.height !== 1440))) {
      log(`封面尺寸检查提示：${JSON.stringify(coversOk)}`);
    }
    let qa = { layoutReport, covers: coversOk, frameCount: frameFiles.length };
    try {
      const loud = await runProcess('ffmpeg', ['-hide_banner', '-nostats', '-i', 'audio/mix_full.wav', '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-'], { cwd: projectDir, timeoutMs: 120000 });
      const tail = (loud.stderr || '').slice(-1600);
      const integrated = /I:\s+(-?[0-9.]+)\s+LUFS/.test(tail) ? Number(tail.match(/I:\s+(-?[0-9.]+)\s+LUFS/)[1]) : null;
      const peak = /Peak:\s+(-?[0-9.]+)\s+dBFS/.test(tail) ? Number(tail.match(/Peak:\s+(-?[0-9.]+)\s+dBFS/)[1]) : null;
      qa = { ...qa, loudness: { integrated, peak } };
    } catch (error) { log(`响度复核失败：${shortError(error)}`); }
    project = update({
      outputs,
      posterPath: outputs[0].posterPath,
      artifacts: {
        script: store.relative(path.join(projectDir, '口播稿.txt')),
        timeline: store.relative(path.join(projectDir, 'audio', 'timeline.json')),
        slides: store.relative(path.join(projectDir, 'slides.json')),
        stage: store.relative(stageDir),
        ...(stage3dDir ? { stage3d: store.relative(stage3dDir) } : {}),
      },
      timelineSummary: {
        total: timeline.total_ms / 1000,
        voiceEnd: timeline.voice_end_ms / 1000,
        slides: timeline.slides.map((slide, index) => ({
          n: slide.n, start: slide.start, end: slide.end,
          title: slideMeta[index]?.title || slide.title || '',
          sceneType: slideMeta[index]?.scene?.type || '',
          cues: slide.cues?.length || 0,
        })),
      },
      qa,
      error: null,
    });
    finishSteps();
    log('全部交付物完成。');
    // 逐帧截图只用于编码/QA/contact；成功后默认清理，之后再改再按需重渲即可。
    if (process.env.VW_KEEP_FRAMES === '1') {
      log('VW_KEEP_FRAMES=1，保留逐帧中间缓存。');
    } else {
      for (const relDir of ['frames', 'frames3d']) {
        const dir = path.join(projectDir, relDir);
        try {
          if (fs.existsSync(dir)) {
            fs.rmSync(dir, { recursive: true, force: true });
            log(`已自动清理逐帧中间缓存 ${relDir}/（需要时重新渲染即可）`);
          }
        } catch (error) {
          log(`自动清理逐帧缓存失败 ${relDir}/：${shortError(error)}`);
        }
      }
    }
    return store.getProject(projectId);
  } catch (error) {
    const message = shortError(error);
    project = store.getProject(projectId) || project;
    const active = project.steps.find((step) => step.state === 'running');
    project.status = 'error';
    project.error = message;
    project.message = '生成中断：' + message.slice(0, 220);
    project.steps = (project.steps || []).map((step) => step.state === 'running' ? { ...step, state: 'error' } : step);
    if (active) project.stageLabel = active.label;
    project.logs = Array.isArray(project.logs) ? project.logs : [];
    project.logs.push(`[ERROR] ${message}`);
    store.saveProject(project);
    throw error;
  }
}

export { runProcess, shortError, envWith };
