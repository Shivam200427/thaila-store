const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto('http://localhost:4173/', { waitUntil: 'networkidle0' });
  const probe = async (label, fn) => {
    const out = await p.evaluate(fn);
    console.log(label, JSON.stringify(out));
  };
  await probe('base', () => {
    const d = document.getElementById('drawer');
    const kids = [...d.children].map(k => k.className + '=' + Math.round(k.getBoundingClientRect().width));
    return { w: d.getBoundingClientRect().width, htmlSW: document.documentElement.scrollWidth, kids, css: getComputedStyle(d).cssText ? undefined : undefined, left: getComputedStyle(d).left, right: getComputedStyle(d).right, disp: getComputedStyle(d).display, box: getComputedStyle(d).boxSizing };
  });
  await probe('removeChildren', () => {
    const d = document.getElementById('drawer');
    while (d.firstChild) d.removeChild(d.firstChild);
    return { w: d.getBoundingClientRect().width, htmlSW: document.documentElement.scrollWidth };
  });
  await b.close();
})();
