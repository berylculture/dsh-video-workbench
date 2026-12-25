const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const dir = path.resolve(process.argv[2] || '.');
  const browser = await chromium.launch({ args: ['--force-device-scale-factor=1', '--enable-webgl', '--ignore-gpu-blocklist'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(String(error)));
    await page.goto('file://' + path.join(dir, 'index.html'), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => window.__ready === true, { timeout: 60000 });
    const report = await page.evaluate(() => window.getLayoutReport());
    console.log(JSON.stringify({ report, errors }, null, 2));
    if (errors.length) process.exitCode = 2;
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exit(1);
});
