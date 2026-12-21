'use strict';
/**
 * Mobile screenshot pass. Usage: node qa/shot-mobile.js 390
 * Captures the nine pages the review calls for at a phone width, plus two
 * interaction states (nav drawer open, shop filters open), into
 * /workspace/shots/m-<width>/.
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:4173';
const W = parseInt(process.argv[2] || '390', 10);
const H = parseInt(process.argv[3] || '844', 10);
const OUT = process.env.OUT || '/workspace/shots/m-' + W;
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';

const STORE = [
  ['home', '/'],
  ['shop', '/shop'],
  ['product', '/product/bhandar-24l-office-backpack'],
  ['cart', '/cart'],
  ['checkout', '/checkout'],
  ['account', '/account'],
];

async function settle(page) {
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 40));
    }
    window.scrollTo(0, 0);
  });
  await new Promise((r) => setTimeout(r, 400));
}

async function shot(page, name, fullPage = true) {
  const file = path.join(OUT, name + '.png');
  const h = await page.evaluate(() => document.body.scrollHeight);
  await page.screenshot({ path: file, captureBeyondViewport: true, clip: { x: 0, y: 0, width: W, height: fullPage ? h : H } });
  const overflow = await page.evaluate(() => {
    const docW = document.documentElement.clientWidth;
    const wide = [];
    document.querySelectorAll('body *').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && (r.right > docW + 2 || r.left < -2) && getComputedStyle(el).position !== 'fixed') {
        const tag = el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ').filter(Boolean).slice(0, 2).join('.') : '');
        if (wide.length < 6) wide.push(tag + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
      }
    });
    return { scrollW: document.documentElement.scrollWidth, docW, wide };
  });
  console.log(name.padEnd(20), String(h).padStart(5), 'scrollW', overflow.scrollW, 'docW', overflow.docW, overflow.wide.length ? 'OVERFLOW: ' + overflow.wide.join(' | ') : 'ok');
  return { name, file, height: h, overflow };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const results = [];
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb', '--hide-scrollbars'],
  });

  const CLIP = 'html{overflow-x:clip}';
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument((css) => {
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = css;
      document.head.appendChild(st);
    });
  }, CLIP);

  // sign in
  await page.goto(BASE + '/login', { waitUntil: 'networkidle0' });
  await page.type('[name=email]', 'demo@thaila.in');
  await page.type('[name=password]', 'Demo@12345');
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('form[action="/login"] button[type=submit]')]);

  // two items in the bag
  for (const slug of ['bhandar-24l-office-backpack', 'anarkali-tote']) {
    await page.goto(BASE + '/product/' + slug, { waitUntil: 'networkidle0' });
    await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.evaluate(() => document.getElementById('add-form').submit())]);
  }

  // home + drawer open
  await page.goto(BASE + '/', { waitUntil: 'networkidle0' });
  await settle(page);
  results.push(await shot(page, 'home'));
  await page.evaluate(() => document.getElementById('nav-toggle').click());
  await new Promise((r) => setTimeout(r, 450));
  results.push(await shot(page, 'home-menu-open', false));
  await page.evaluate(() => document.getElementById('drawer-close').click());
  await new Promise((r) => setTimeout(r, 350));

  // shop + filters open
  await page.goto(BASE + '/shop', { waitUntil: 'networkidle0' });
  await settle(page);
  results.push(await shot(page, 'shop'));
  await page.evaluate(() => document.getElementById('filters-open').click());
  await new Promise((r) => setTimeout(r, 450));
  results.push(await shot(page, 'shop-filters-open', false));
  await page.evaluate(() => document.getElementById('filters-done').click());
  await new Promise((r) => setTimeout(r, 350));

  for (const [name, url] of STORE.slice(2)) {
    await page.goto(BASE + url, { waitUntil: 'networkidle0' });
    await settle(page);
    results.push(await shot(page, name));
  }

  // checkout -> payment -> order confirmation
  await page.goto(BASE + '/checkout', { waitUntil: 'networkidle0' });
  await page.evaluate(() => {
    const set = (n, v) => { const el = document.querySelector('[name="' + n + '"]'); if (el) el.value = v; };
    set('name', 'Shivam Jain');
    set('phone', '82609 73845');
    set('email', 'demo@thaila.in');
    set('line1', 'B-42, Sector 62');
    set('line2', 'Near Metro Gate 2');
    set('city', 'Noida');
    set('state', 'Uttar Pradesh');
    set('pincode', '201309');
  });
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.evaluate(() => document.querySelector('form[action="/checkout"]').submit())]);
  await settle(page);
  results.push(await shot(page, 'payment'));
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('#pay-now')]);
  await settle(page);
  results.push(await shot(page, 'order-confirmation'));

  // admin
  const actx = await browser.createBrowserContext();
  const ap = await actx.newPage();
  await ap.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ap.evaluateOnNewDocument((css) => {
    document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      st.textContent = css;
      document.head.appendChild(st);
    });
  }, CLIP);
  await ap.goto(BASE + '/admin/login', { waitUntil: 'networkidle0' });
  await ap.type('[name=email]', 'admin@thaila.in');
  await ap.type('[name=password]', 'Admin@12345');
  await Promise.all([ap.waitForNavigation({ waitUntil: 'networkidle0' }), ap.click('form[action="/admin/login"] button[type=submit]')]);
  for (const [name, url] of [['admin-dashboard', '/admin'], ['admin-orders', '/admin/orders'], ['admin-products', '/admin/products']]) {
    await ap.goto(BASE + url, { waitUntil: 'networkidle0' });
    await settle(ap);
    results.push(await shot(ap, name));
  }
  await ap.evaluate(() => document.getElementById('side-toggle').click());
  await new Promise((r) => setTimeout(r, 400));
  results.push(await shot(ap, 'admin-menu-open', false));

  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(results, null, 2));
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
