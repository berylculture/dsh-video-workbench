// Clean 3D hero still for the 3D-mode cover: hide copy/HUD, render at the
// chosen time, keep scanline/vignette and the lit 3D scene.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const { serveStatic } = require('./lib/static_server.cjs');

(async () => {
  const [stageDirArg, outFileArg, timeArg = '0'] = process.argv.slice(2);
  if (!stageDirArg || !outFileArg) throw new Error('usage: node render_cover_background.cjs <stage3dDir> <out.jpg> [timeSec]');
  const stageDir = path.resolve(stageDirArg);
  const outFile = path.resolve(outFileArg);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const time = Number(timeArg) || 0;
  const server = await serveStatic(stageDir);
  const browser = await chromium.launch({ args: ['--enable-webgl', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(server.url, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => window.__ready === true, { timeout: 60000 });
    await page.addStyleTag({ content: '#hud,#title,#sub,#subrule,#labels{display:none!important}' });
    await page.evaluate((t) => window.setTime(t), time);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.screenshot({ path: outFile, type: 'jpeg', quality: 95 });
    if (errors.length) throw new Error(errors.join('\n'));
    console.log('COVER_BG', time, outFile);
  } finally { await browser.close(); await server.close(); }
})().catch((e) => { console.error(e && e.stack ? e.stack : String(e)); process.exit(1); });
