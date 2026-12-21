const puppeteer = require('puppeteer-core');
const fs = require('fs');
const BASE = process.env.BASE || 'https://thaila-store.onrender.com';
const OUT = '/workspace/shots/brand';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars', '--force-color-profile=srgb'] });
  for (const [tag, w, h, mobile] of [['desktop', 1440, 900, false], ['phone', 390, 844, true]]) {
    const ctx = await b.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport({ width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, isMobile: mobile, hasTouch: mobile });
    for (const [name, url] of [['home', '/'], ['about', '/about']]) {
      await p.goto(BASE + url, { waitUntil: 'networkidle0', timeout: 90000 });
      await p.evaluate(async () => {
        const step = window.innerHeight * 0.8;
        for (let y = 0; y < document.body.scrollHeight; y += step) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 45)); }
        window.scrollTo(0, 0);
      });
      await new Promise(r => setTimeout(r, 400));
      const file = OUT + '/' + tag + '-' + name + '.png';
      const H = await p.evaluate(() => document.body.scrollHeight);
      await p.screenshot({ path: file, captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: H } });
      console.log(tag, name, w + 'x' + H);
    }
    await ctx.close();
  }
  await b.close();
})();
