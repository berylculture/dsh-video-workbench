const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const [stageDirArg, outDirArg, prefix = 'shot', timesArg = '1,4,7'] = process.argv.slice(2);
  if (!stageDirArg || !outDirArg) throw new Error('usage: node render_shots.cjs <stageDir> <outDir> [prefix] [timesCsv]');
  const stageDir = path.resolve(stageDirArg);
  const outDir = path.resolve(outDirArg);
  fs.mkdirSync(outDir, { recursive: true });
  const times = timesArg.split(',').map((x) => Number(x)).filter((x) => Number.isFinite(x));
  const browser = await chromium.launch({ args: ['--force-device-scale-factor=1', '--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.goto('file://' + path.join(stageDir, 'index.html'), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => window.__ready === true, { timeout: 60000 });
    for (let i = 0; i < times.length; i += 1) {
      await page.evaluate((t) => window.setTime(t), times[i]);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const out = path.join(outDir, `${prefix}-${i + 1}.jpg`);
      await page.screenshot({ path: out, type: 'jpeg', quality: 90 });
      console.log('SHOT', out);
    }
    if (errors.length) throw new Error(errors.join('\n'));
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exit(1);
});
