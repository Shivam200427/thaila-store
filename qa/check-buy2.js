const puppeteer = require('puppeteer-core');
const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = process.env.OUT || '/workspace/inspect';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(BASE + '/product/bhandar-24l-office-backpack', { waitUntil: 'networkidle0', timeout: 90000 });
  await p.evaluate(() => window.scrollTo(0, 380));
  await new Promise(r => setTimeout(r, 400));
  const m = await p.evaluate(() => {
    const bar = document.querySelector('.buy-row');
    const r = bar.getBoundingClientRect();
    return [...bar.querySelectorAll('button')].map(bt => {
      const cs = getComputedStyle(bt); const rr = bt.getBoundingClientRect();
      return { text: bt.textContent.trim(), bg: cs.backgroundColor, fg: cs.color, border: cs.borderTopColor, w: Math.round(rr.width), h: Math.round(rr.height), disabled: bt.disabled };
    }).concat([{ barTop: Math.round(r.top), barBottom: Math.round(r.bottom), vh: window.innerHeight }]);
  });
  console.log(JSON.stringify(m, null, 1));
  await p.screenshot({ path: OUT + '/pdp-bar-check.png' });
  await b.close();
})();
