'use strict';
/**
 * Screenshots of the payment sheet states.
 *   BASE=http://127.0.0.1:4173 OUT=/workspace/shots/pay node qa/shot-pay.js
 */
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');

const BASE = (process.env.BASE || 'http://127.0.0.1:4173').replace(/\/$/, '');
const OUT = process.env.OUT || '/workspace/shots/pay';
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const SLUG = process.env.SLUG || 'bhandar-24l-office-backpack';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fill(page, sel, value) {
  await page.$eval(sel, (el) => { el.value = ''; });
  await page.type(sel, value);
}

async function newOrder(page) {
  await page.goto(BASE + '/product/' + SLUG, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }), page.click('.buy-row button[type="submit"]:not(.ghost)')]);
  await page.goto(BASE + '/checkout', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await fill(page, 'input[name="name"]', 'Shivam Jain');
  await fill(page, 'input[name="phone"]', '8260973845');
  await fill(page, 'input[name="email"]', 'shivam@example.com');
  await fill(page, 'input[name="line1"]', 'Shop 12, Niti Khand 1');
  await fill(page, 'input[name="city"]', 'Ghaziabad');
  await fill(page, 'input[name="state"]', 'Uttar Pradesh');
  await fill(page, 'input[name="pincode"]', '201014');
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }), page.click('form[action="/checkout"] button[type="submit"]')]);
  return new URL(page.url()).pathname;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  const payPath = await newOrder(page);
  await sleep(400);
  await page.screenshot({ path: path.join(OUT, 'pay-1-methods.png') });

  await page.click('.pm[data-method="card"]');
  await sleep(300);
  await fill(page, '#card-number', '1111111111111117');
  await fill(page, '#card-expiry', '1230');
  await fill(page, '#card-cvv', '123');
  await fill(page, '#card-name', 'Shivam Jain');
  await sleep(300);
  await page.screenshot({ path: path.join(OUT, 'pay-2-card.png') });

  await page.click('#pay-go');
  await page.waitForSelector('#step-processing:not([hidden])', { timeout: 8000 });
  await sleep(150);
  await page.screenshot({ path: path.join(OUT, 'pay-3-processing.png') });

  await page.waitForSelector('#step-success:not([hidden])', { timeout: 25000 });
  await sleep(300);
  await page.screenshot({ path: path.join(OUT, 'pay-4-success.png') });

  // a decline, on a fresh order, through the testing hook
  const declinePath = await newOrder(page);
  await page.goto(BASE + declinePath + '?fail=1', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await fill(page, '#vpa', 'shivam@okhdfcbank');
  await page.click('#pay-go');
  await page.waitForSelector('#step-failed:not([hidden])', { timeout: 25000 });
  await sleep(300);
  await page.screenshot({ path: path.join(OUT, 'pay-5-declined.png') });

  // the admin side of a demo order
  await page.goto(BASE + '/admin/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.type('input[name="email"]', 'admin@thaila.in');
  await page.type('input[name="password"]', 'Admin@12345');
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }), page.click('form button[type="submit"]')]);
  await page.goto(BASE + '/admin/orders', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(300);
  await page.screenshot({ path: path.join(OUT, 'pay-6-admin-orders.png') });
  const href = await page.$eval('a[href^="/admin/orders/"]', (a) => a.getAttribute('href')).catch(() => null);
  if (href) {
    await page.goto(BASE + href, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(300);
    await page.screenshot({ path: path.join(OUT, 'pay-7-admin-order.png') });
  }

  await browser.close();
  console.log('wrote screenshots to ' + OUT);
})().catch((e) => { console.error(e); process.exit(1); });
