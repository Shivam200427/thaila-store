const puppeteer = require('puppeteer-core');
const fs = require('fs');
const BASE = 'https://thaila-store.onrender.com';
const OUT = '/workspace/shots/live-390';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'] });
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const pages = [['home', '/'], ['shop', '/shop'], ['product', '/product/bhandar-24l-office-backpack'], ['cart', '/cart'], ['account', '/account'], ['admin-login', '/admin/login']];
  for (const [name, url] of pages) {
    const r = await p.goto(BASE + url, { waitUntil: 'networkidle0', timeout: 90000 });
    const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, nav: getComputedStyle(document.querySelector('.nav') || document.body).display, drawer: !!document.getElementById('drawer') }));
    await p.screenshot({ path: OUT + '/' + name + '.png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 390, height: 844 } });
    console.log(name.padEnd(12), r.status(), 'scrollW', m.sw, 'clientW', m.cw, 'nav', m.nav, 'drawer', m.drawer);
  }
  // admin, signed in
  const ap = await ctx.newPage();
  await ap.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ap.goto(BASE + '/admin/login', { waitUntil: 'networkidle0', timeout: 90000 });
  await ap.type('[name=email]', 'admin@thaila.in');
  await ap.type('[name=password]', 'Admin@12345');
  await Promise.all([ap.waitForNavigation({ waitUntil: 'networkidle0' }), ap.click('form[action="/admin/login"] button[type=submit]')]);
  for (const [name, url] of [['admin-dashboard', '/admin'], ['admin-orders', '/admin/orders']]) {
    const r = await ap.goto(BASE + url, { waitUntil: 'networkidle0', timeout: 90000 });
    const m = await ap.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, cards: document.querySelectorAll('.m-card').length }));
    await ap.screenshot({ path: OUT + '/' + name + '.png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: 390, height: 844 } });
    console.log(name.padEnd(12), r.status(), 'scrollW', m.sw, 'clientW', m.cw, 'cards', m.cards);
  }
  await b.close();
})();
