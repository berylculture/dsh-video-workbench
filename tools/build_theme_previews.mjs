import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { previewThemeData } from '../index.js';
import { saveStageData } from '../lib/pipeline.mjs';

const pluginDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const stageAssets = path.join(pluginDir, 'assets', 'stage');
const previewDir = path.join(pluginDir, 'assets', 'previews');
const themes = JSON.parse(fs.readFileSync(path.join(pluginDir, 'assets', 'builtin-themes.json'), 'utf8'));
const nodePath = [
  process.env.NODE_PATH,
  path.join(os.homedir(), '.npm-global', 'lib', 'node_modules'),
  '/opt/homebrew/lib/node_modules',
].filter(Boolean).join(':');

for (const theme of themes) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), `vw-theme-${theme.id}-`));
  try {
    saveStageData(temp, previewThemeData(theme), stageAssets);
    execFileSync(process.execPath, [
      path.join(stageAssets, 'render_shots.cjs'),
      temp,
      previewDir,
      `theme-${theme.id}`,
      '1.8,6.9,11.1',
    ], { cwd: pluginDir, env: { ...process.env, NODE_PATH: nodePath }, stdio: 'inherit' });
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}
console.log('Theme previews written to', previewDir);
