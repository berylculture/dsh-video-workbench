import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  ensureDir(path.dirname(file));
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(value, null, 2));
  fs.renameSync(temporary, file);
}

function copyMissing(source, destination) {
  if (!fs.existsSync(source)) return;
  ensureDir(path.dirname(destination));
  if (fs.existsSync(destination)) return;
  fs.cpSync(source, destination, { recursive: true, force: false, errorOnExist: false });
}

export function makeId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
}

export class WorkbenchStore {
  constructor({ pluginDir, dataRoot }) {
    this.pluginDir = pluginDir;
    this.dataRoot = dataRoot;
    this.projectsDir = path.join(dataRoot, 'projects');
    this.themesDir = path.join(dataRoot, 'themes');
    this.voicesDir = path.join(dataRoot, 'voices');
    this.musicHistoryPath = path.join(dataRoot, 'music_history.json');
    this.builtinThemes = readJson(path.join(pluginDir, 'assets', 'builtin-themes.json'), []);
    this.builtinVoices = readJson(path.join(pluginDir, 'assets', 'builtin-voices.json'), []);
  }

  init() {
    ensureDir(this.dataRoot);
    ensureDir(this.projectsDir);
    ensureDir(this.themesDir);
    ensureDir(this.voicesDir);
    ensureDir(path.join(this.dataRoot, 'previews'));
    const previewSource = path.join(this.pluginDir, 'assets', 'previews');
    if (fs.existsSync(previewSource)) {
      fs.cpSync(previewSource, path.join(this.dataRoot, 'previews'), { recursive: true, force: true });
    }
    if (!fs.existsSync(this.musicHistoryPath)) {
      const seed = path.join(this.pluginDir, 'vendor', 'music_history.seed.json');
      if (fs.existsSync(seed)) fs.copyFileSync(seed, this.musicHistoryPath);
      else writeJson(this.musicHistoryPath, { account: '不上班的产品经理', used: [] });
    }
  }

  projects() {
    ensureDir(this.projectsDir);
    return fs.readdirSync(this.projectsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => this.getProject(entry.name))
      .filter(Boolean)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  getProject(id) {
    if (!/^[a-z0-9-]+$/i.test(String(id || ''))) return null;
    return readJson(path.join(this.projectsDir, id, 'project.json'));
  }

  saveProject(project) {
    project.updatedAt = new Date().toISOString();
    writeJson(path.join(this.projectsDir, project.id, 'project.json'), project);
    return project;
  }

  createProject(seed) {
    const id = makeId('p');
    const dir = path.join(this.projectsDir, id);
    ensureDir(dir);
    ensureDir(path.join(dir, 'out'));
    ensureDir(path.join(dir, 'audio'));
    ensureDir(path.join(dir, 'frames', 'full'));
    const now = new Date().toISOString();
    const project = {
      id,
      createdAt: now,
      updatedAt: now,
      ...seed,
      status: 'queued',
      progress: 0,
      stage: 'queued',
      stageLabel: '排队中',
      message: '任务已创建',
      error: null,
      logs: [],
      outputs: [],
      steps: [],
      artifacts: {},
    };
    this.saveProject(project);
    return project;
  }

  themes() {
    const builtins = this.builtinThemes.map((theme) => ({
      ...theme,
      source: 'builtin',
      builtin: true,
    }));
    const generated = [];
    ensureDir(this.themesDir);
    for (const entry of fs.readdirSync(this.themesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const theme = readJson(path.join(this.themesDir, entry.name, 'theme.json'));
      if (theme && theme.id && theme.palette) {
        generated.push({ ...theme, source: 'generated', builtin: false });
      }
    }
    generated.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    return [...builtins, ...generated];
  }

  getTheme(id) {
    return this.themes().find((theme) => theme.id === id) || null;
  }

  saveTheme(theme) {
    ensureDir(path.join(this.themesDir, theme.id));
    writeJson(path.join(this.themesDir, theme.id, 'theme.json'), theme);
    return theme;
  }

  voices() {
    const presets = this.builtinVoices.map((voice) => ({
      ...voice,
      kind: 'preset',
      fixed: true,
    }));
    const clones = [];
    ensureDir(this.voicesDir);
    for (const entry of fs.readdirSync(this.voicesDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !entry.name.startsWith('clone-')) continue;
      const voice = readJson(path.join(this.voicesDir, entry.name, 'voice.json'));
      if (voice && voice.id) clones.push({ ...voice, kind: 'clone' });
    }
    clones.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return [...presets, ...clones];
  }

  getVoice(id) {
    return this.voices().find((voice) => voice.id === id) || null;
  }

  saveCloneVoice(voice) {
    ensureDir(path.join(this.voicesDir, voice.id));
    writeJson(path.join(this.voicesDir, voice.id, 'voice.json'), voice);
    return voice;
  }

  projectDir(id) {
    return path.join(this.projectsDir, id);
  }

  deleteProject(id) {
    if (!this.getProject(id)) return false;
    const root = path.resolve(this.projectsDir);
    const dir = path.resolve(root, String(id));
    if (path.dirname(dir) !== root) return false;
    fs.rmSync(dir, { recursive: true, force: true });
    return true;
  }

  relative(absolutePath) {
    return path.relative(this.dataRoot, absolutePath).split(path.sep).join('/');
  }

  absolute(relativePath) {
    return path.resolve(this.dataRoot, relativePath);
  }

  resolveMedia(relativePath) {
    if (!relativePath) return null;
    const target = path.resolve(this.dataRoot, String(relativePath));
    const prefix = this.dataRoot.endsWith(path.sep) ? this.dataRoot : this.dataRoot + path.sep;
    if (target !== this.dataRoot && !target.startsWith(prefix)) return null;
    return target;
  }

  readMusicHistory() {
    return readJson(this.musicHistoryPath, { account: '不上班的产品经理', used: [] });
  }

  markMusicUsed(track, projectTitle, projectId) {
    const history = this.readMusicHistory();
    history.used = Array.isArray(history.used) ? history.used : [];
    history.used.push({
      id: track.id,
      title: track.title,
      date: new Date().toISOString().slice(0, 10),
      project: projectTitle,
      projectId,
    });
    writeJson(this.musicHistoryPath, history);
  }
}

export { ensureDir, readJson, writeJson };
