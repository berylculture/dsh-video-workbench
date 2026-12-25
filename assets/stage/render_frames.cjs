const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const dir = path.resolve(process.env.STAGE_DIR || '.');
  const outDir = path.resolve(process.env.OUTDIR || path.join(dir, 'frames/full'));
  fs.mkdirSync(outDir, { recursive: true });
  const start = process.env.START ? Number(process.env.START) : 0;
  const end = process.env.END ? Number(process.env.END) : null;
  const browser = await chromium.launch({
    args: ['--force-device-scale-factor=1', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto('file://' + path.join(dir, 'index.html'), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => window.__ready === true, { timeout: 60000 });
    const total = await page.evaluate(() => Math.ceil(window.VW_STAGE.total * 30));
    const limit = end === null ? total : Math.min(end, total);
    const begin = Math.max(0, Math.min(start, limit));
    const t0 = Date.now();
    for (let i = begin; i < limit; i += 1) {
      await page.evaluate((t) => window.setTime(t), i / 30);
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await page.screenshot({ path: path.join(outDir, `f_${String(i).padStart(5, '0')}.png`), type: 'png' });
      if ((i - begin) % 25 === 0) console.log(`PROGRESS ${i - begin} ${limit - begin}`);
    }
    console.log('DONE', begin, limit, 'errors', JSON.stringify(errors), 'elapsed', ((Date.now() - t0) / 1000).toFixed(1));
    if (errors.length) process.exitCode = 2;
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exit(1);
});
