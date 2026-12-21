const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const r = await p.goto('http://localhost:4173/', { waitUntil: 'networkidle0' });
  const out = await p.evaluate(() => {
    const d = document.getElementById('drawer');
    const cs = getComputedStyle(d);
    const rect = d.getBoundingClientRect();
    const sheets = [...document.styleSheets].map(s => ({ href: s.href, n: (() => { try { return s.cssRules.length; } catch (e) { return 'x'; } })() }));
    const wide = [];
    document.querySelectorAll('body > *').forEach(el => { const rr = el.getBoundingClientRect(); if (rr.width > 0) wide.push(el.tagName + '.' + el.className + ' ' + Math.round(rr.left) + '..' + Math.round(rr.right)); });
    return { pos: cs.position, width: cs.width, transform: cs.transform, rect: [rect.left, rect.right, rect.width], sheets, wide, htmlSW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth, bodyW: document.body.getBoundingClientRect().width };
  });
  console.log('status', r.status());
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
