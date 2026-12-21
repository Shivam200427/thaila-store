const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage();
  p.on('response', r => { if (r.url().includes('/admin/login')) console.log('RESP', r.status(), r.url()); });
  await p.goto('http://localhost:4173/admin/login', { waitUntil: 'networkidle0' });
  console.log('cookies', (await p.cookies()).map(c => c.name + '=' + c.value.slice(0, 12)));
  console.log('csrf input', await p.$eval('[name=_csrf]', e => e.value));
  await p.type('[name=email]', 'admin@thaila.in');
  await p.type('[name=password]', 'Admin@12345');
  await Promise.all([p.waitForNavigation({ waitUntil: 'networkidle0' }).catch(e => console.log('nav err')), p.click('button[type=submit]')]);
  console.log('after', p.url(), await p.title());
  console.log('body', (await p.content()).slice(0, 300));
  await b.close();
})();
