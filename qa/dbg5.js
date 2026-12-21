const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await p.goto('http://localhost:4173/admin/login', { waitUntil: 'networkidle0' });
  await p.type('[name=email]', 'admin@thaila.in');
  await p.type('[name=password]', 'Admin@12345');
  await Promise.all([p.waitForNavigation({ waitUntil: 'networkidle0' }), p.click('form[action="/admin/login"] button[type=submit]')]);
  await p.goto('http://localhost:4173/admin', { waitUntil: 'networkidle0' });
  const out = await p.evaluate(() => {
    const res = [];
    document.querySelectorAll('body *').forEach(el => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > 392 && getComputedStyle(el).position !== 'fixed') {
        res.push(el.tagName + '.' + (typeof el.className === 'string' ? el.className : '') + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
      }
    });
    return { sw: document.documentElement.scrollWidth, list: res.slice(0, 12) };
  });
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
