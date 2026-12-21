const puppeteer = require('puppeteer-core');
const BASE = process.env.BASE || 'https://thaila-store.onrender.com';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(BASE + '/product/bhandar-24l-office-backpack', { waitUntil: 'networkidle0', timeout: 90000 });
  const read = () => p.evaluate(() => {
    const bar = document.querySelector('.buy-row');
    const btns = [...bar.querySelectorAll('button')];
    const info = btns.map(bt => {
      const cs = getComputedStyle(bt);
      const r = bt.getBoundingClientRect();
      return { text: bt.textContent.trim(), bg: cs.backgroundColor, color: cs.color, opacity: cs.opacity, display: cs.display, disabled: bt.disabled, w: Math.round(r.width), h: Math.round(r.height) };
    });
    const cs2 = getComputedStyle(bar);
    return { barBg: cs2.backgroundColor, barPos: cs2.position, btns: info, colorInput: document.getElementById('color-input').value };
  });
  console.log('default', JSON.stringify(await read()));
  await p.screenshot({ path: '/workspace/inspect/live-pdp-bottom-default.png', clip: { x: 0, y: 844 - 120, width: 390, height: 120 } });
  // pick second swatch
  await p.evaluate(() => { const sw = document.querySelectorAll('.swatch'); if (sw[1]) sw[1].click(); });
  await new Promise(r => setTimeout(r, 200));
  console.log('after swatch', JSON.stringify(await read()));
  // clear the colour entirely
  await p.evaluate(() => { const el = document.getElementById('color-input'); el.value = ''; document.querySelectorAll('.swatch').forEach(s => s.classList.remove('on')); });
  console.log('no colour', JSON.stringify(await read()));
  await p.screenshot({ path: '/workspace/inspect/live-pdp-bottom-nocolor.png', clip: { x: 0, y: 844 - 120, width: 390, height: 120 } });
  await b.close();
})();
