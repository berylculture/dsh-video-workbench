const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const [stageDirArg, ratio = '9x16', pngOut, jpgOut] = process.argv.slice(2);
  if (!stageDirArg || !pngOut || !jpgOut) throw new Error('usage: node render_cover.cjs <stageDir> <9x16|3x4> <pngOut> <jpgOut>');
  const stageDir = path.resolve(stageDirArg);
  fs.mkdirSync(path.dirname(path.resolve(pngOut)), { recursive: true });
  const height = ratio === '3x4' ? 1440 : 1920;
  const browser = await chromium.launch({ args: ['--force-device-scale-factor=1', '--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.goto('file://' + path.join(stageDir, 'cover.html') + `?ratio=${encodeURIComponent(ratio)}`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => window.__ready === true, { timeout: 60000 });
    await page.screenshot({ path: path.resolve(pngOut), type: 'png' });
    await page.screenshot({ path: path.resolve(jpgOut), type: 'jpeg', quality: 95 });
    if (errors.length) throw new Error(errors.join('\n'));
    console.log('COVER', ratio, pngOut, jpgOut);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exit(1);
});
