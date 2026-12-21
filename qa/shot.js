'use strict';
/**
 * Screenshot pass: renders every storefront and admin page at 1440x900 and
 * writes PNGs to /workspace/shots. One browser, one page per session, so the
 * admin login happens once instead of once per page.
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:4173';
const OUT = process.env.OUT || '/workspace/shots';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';

const STORE = [
  ['home', '/'],
  ['shop', '/shop'],
  ['category-office', '/category/office-backpacks'],
  ['category-purses', '/category/ladies-purses'],
  ['category-tiffins', '/category/tiffins'],
  ['search', '/search?q=backpack'],
  ['product-backpack', '/product/bhandar-24l-office-backpack'],
  ['product-purse', '/product/anarkali-tote'],
  ['product-wallet', '/product/bifold-classic-wallet'],
  ['product-tiffin', '/product/dabba-3-tier-steel'],
  ['cart', '/cart'],
  ['checkout', '/checkout'],
  ['about', '/about'],
  ['faq', '/faq'],
  ['contact', '/contact'],
  ['shipping', '/shipping'],
  ['returns', '/returns'],
  ['privacy', '/privacy'],
  ['terms', '/terms'],
  ['track', '/track'],
  ['account', '/account'],
  ['account-orders', '/account/orders'],
  ['wishlist', '/wishlist'],
  ['404', '/this-page-does-not-exist'],
];

const ADMIN = [
  ['admin-dashboard', '/admin'],
  ['admin-orders', '/admin/orders'],
  ['admin-order-detail', '/admin/orders/2'],
  ['admin-products', '/admin/products'],
  ['admin-product-edit', '/admin/products/1'],
  ['admin-product-new', '/admin/products/new'],
  ['admin-customers', '/admin/customers'],
  ['admin-analytics', '/admin/analytics'],
  ['admin-coupons', '/admin/coupons'],
  ['admin-settings', '/admin/settings'],
  ['admin-qa', '/admin/qa'],
];

async function settle(page) {
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 50));
    }
    window.scrollTo(0, 0);
  });
  await new Promise((r) => setTimeout(r, 450));
}

async function capture(page, name, url) {
  await page.goto(BASE + url, { waitUntil: 'networkidle0' });
  await settle(page);
  const file = path.join(OUT, name + '.png');
  await page.screenshot({ path: file, fullPage: true });
  const height = await page.evaluate(() => document.body.scrollHeight);
  const title = await page.title();
  console.log(name.padEnd(22), String(height).padStart(5), title);
  return { name, url, file, height, title };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
  const results = [];
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none', '--force-color-profile=srgb', '--hide-scrollbars'],
  });

  // ---- storefront, as a signed-in customer with one item in the bag
  const storeCtx = await browser.createBrowserContext();
  const page = await storeCtx.newPage();
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  await page.goto(BASE + '/login', { waitUntil: 'networkidle0' });
  await page.type('[name=email]', 'demo@thaila.in');
  await page.type('[name=password]', 'Demo@12345');
  await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('form[action="/login"] button[type=submit]')]);

  await page.goto(BASE + '/product/bhandar-24l-office-backpack', { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.getElementById('add-form').submit());
  await page.waitForNavigation({ waitUntil: 'networkidle0' });
  await page.goto(BASE + '/product/anarkali-tote', { waitUntil: 'networkidle0' });
  await page.evaluate(() => document.getElementById('add-form').submit());
  await page.waitForNavigation({ waitUntil: 'networkidle0' });

  for (const id of [3, 20]) {
    await page.evaluate(async (pid) => {
      const el = document.querySelector('[name=_csrf]');
      await fetch('/wishlist/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: '_csrf=' + encodeURIComponent(el ? el.value : '') + '&productId=' + pid,
      });
    }, id);
  }

  for (const [name, url] of STORE) {
    if (only && !only.test(name)) continue;
    results.push(await capture(page, name, url));
  }

  if (!only || only.test('login') || only.test('register')) {
    const anonCtx = await browser.createBrowserContext();
    const anon = await anonCtx.newPage();
    await anon.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    for (const [name, url] of [['login', '/login'], ['register', '/register']]) {
      if (only && !only.test(name)) continue;
      results.push(await capture(anon, name, url));
    }
    await anonCtx.close();
  }

  // payment page (needs a fresh unpaid order)
  if (!only || only.test('payment')) {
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
    await page.screenshot({ path: path.join(OUT, 'payment.png'), fullPage: true });
    console.log('payment'.padEnd(22), String(await page.evaluate(() => document.body.scrollHeight)).padStart(5), await page.title());
    results.push({ name: 'payment', url: page.url().replace(BASE, ''), file: path.join(OUT, 'payment.png') });

    if (!only || only.test('order')) {
      await Promise.all([page.waitForNavigation({ waitUntil: 'networkidle0' }), page.click('#pay-now')]);
      await settle(page);
      await page.screenshot({ path: path.join(OUT, 'order-confirmation.png'), fullPage: true });
      console.log('order-confirmation'.padEnd(22), String(await page.evaluate(() => document.body.scrollHeight)).padStart(5), await page.title());
      results.push({ name: 'order-confirmation', url: page.url().replace(BASE, ''), file: path.join(OUT, 'order-confirmation.png') });
    }
  }

  // ---- admin, signed in once
  if (!only || /^admin/.test(process.argv[2] || 'admin')) {
    const adminCtx = await browser.createBrowserContext();
    const ap = await adminCtx.newPage();
    await ap.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
    await ap.goto(BASE + '/admin/login', { waitUntil: 'networkidle0' });
    await settle(ap);
    await ap.screenshot({ path: path.join(OUT, 'admin-login.png'), fullPage: true });
    results.push({ name: 'admin-login', url: '/admin/login', file: path.join(OUT, 'admin-login.png') });
    console.log('admin-login'.padEnd(22), '  900 Sign in — Thaila admin');

    await ap.type('[name=email]', 'admin@thaila.in');
    await ap.type('[name=password]', 'Admin@12345');
    await Promise.all([ap.waitForNavigation({ waitUntil: 'networkidle0' }), ap.click('form[action="/admin/login"] button[type=submit]')]);
    for (const [name, url] of ADMIN) {
      if (only && !only.test(name)) continue;
      results.push(await capture(ap, name, url));
    }
  }

  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(results, null, 2));
  await browser.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
