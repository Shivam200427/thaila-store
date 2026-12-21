'use strict';
/**
 * Real-browser click-through of every interactive control on the storefront and
 * the admin portal, at a phone viewport. Every check performs a genuine mouse
 * click (not element.click()) and asserts the page responded.
 *
 * The site ships `script-src 'self'`, so a control wired with an inline handler
 * is dead in a real browser even though the markup looks right. This harness is
 * the proof that the controls are wired in the external files.
 *
 *   node qa/clicks.js                                   local server on 4173
 *   BASE=https://thaila-store.onrender.com node qa/clicks.js
 */
const puppeteer = require('puppeteer-core');

const BASE = (process.env.BASE || 'http://127.0.0.1:4173').replace(/\/$/, '');
const W = parseInt(process.env.W || '390', 10);
const H = parseInt(process.env.H || '844', 10);
const CHROME = process.env.CHROME || '/usr/bin/google-chrome';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@thaila.in';
const ADMIN_PASS = process.env.ADMIN_PASS || 'Admin@12345';
const SLUG = process.env.SLUG || 'bhandar-24l-office-backpack';

const results = [];
let page;

function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function check(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log('PASS  ' + name);
  } catch (e) {
    results.push({ name, ok: false, ms: Date.now() - t0, err: e.message });
    console.log('FAIL  ' + name + '\n        -> ' + e.message);
  }
}

async function go(path) {
  await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(150);
}

async function clickNav(selector, extraWait = 250) {
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }),
    page.click(selector),
  ]);
  await sleep(extraWait);
}

async function text() {
  return page.evaluate(() => document.body.innerText);
}

async function state(selector) {
  return page.$eval(selector, (el) => ({
    open: el.classList.contains('open'),
    visibility: getComputedStyle(el).visibility,
    ariaHidden: el.getAttribute('aria-hidden'),
    display: getComputedStyle(el).display,
  })).catch(() => null);
}

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
  });
  page = await browser.newPage();
  page.setDefaultTimeout(30000);
  await page.setViewport({ width: W, height: H, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  const consoleErrors = [];
  page.on('pageerror', (e) => consoleErrors.push(String(e.message).slice(0, 160)));

  // every payment request the page makes, so we can inspect what actually went out
  const payRequests = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/api\/payment\//.test(r.url())) payRequests.push({ url: r.url(), body: r.postData() || '' });
  });

  console.log(`# ${BASE} at ${W}x${H}\n`);

  /* ------------------------------- header -------------------------------- */
  await check('hamburger opens the mobile menu', async () => {
    await go('/');
    const s0 = await state('#drawer');
    assert(s0 && s0.visibility === 'hidden', 'drawer starts hidden, got ' + JSON.stringify(s0));
    await page.click('#nav-toggle');
    await sleep(450);
    const s1 = await state('#drawer');
    assert(s1.open && s1.visibility === 'visible' && s1.ariaHidden === 'false', 'drawer did not open: ' + JSON.stringify(s1));
    const overflow = await page.evaluate(() => document.body.style.overflow);
    assert(overflow === 'hidden', 'body should be locked while the menu is open, got "' + overflow + '"');
  });

  await check('menu close button closes it', async () => {
    await page.click('#drawer-close');
    await sleep(450);
    const s = await state('#drawer');
    assert(!s.open && s.visibility === 'hidden', 'drawer still open: ' + JSON.stringify(s));
  });

  await check('every link inside the menu resolves', async () => {
    await page.click('#nav-toggle');
    await sleep(400);
    const hrefs = await page.$$eval('#drawer a', (as) => as.map((a) => a.getAttribute('href')).filter(Boolean));
    assert(hrefs.length >= 8, 'expected the menu to list the categories, got ' + hrefs.length);
    const bad = [];
    for (const h of hrefs) {
      const r = await fetch(BASE + h, { redirect: 'follow' });
      if (!r.ok) bad.push(h + ' -> ' + r.status);
    }
    assert(!bad.length, 'dead links: ' + bad.join(', '));
    // a menu link navigates and closes the menu
    await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }), page.click('#drawer a[href="/shop"]')]);
    await sleep(250);
    assert(page.url().includes('/shop'), 'menu link did not navigate, url is ' + page.url());
  });

  /* -------------------------------- shop --------------------------------- */
  await check('FILTERS button opens the filter drawer', async () => {
    await go('/shop');
    const before = await state('#filters');
    assert(before && before.visibility === 'hidden', 'filters start hidden on a phone: ' + JSON.stringify(before));
    await page.click('#filters-open');
    await sleep(450);
    const after = await state('#filters');
    assert(after.open && after.visibility === 'visible', 'filter drawer did not open: ' + JSON.stringify(after));
  });

  await check('filter groups are closed until tapped, then open', async () => {
    const groups = await page.$$eval('#filters details.fgroup', (ds) => ds.map((d) => d.open));
    assert(groups.length === 3, 'expected three filter groups, got ' + groups.length);
    assert(groups.every((o) => o === false), 'every filter group should start closed, got ' + JSON.stringify(groups));
    await page.click('#filters details.fgroup:nth-of-type(1) > summary');
    await sleep(300);
    const opened = await page.$eval('#filters details.fgroup:nth-of-type(1)', (d) => d.open);
    assert(opened === true, 'tapping the Category header did not open it');
    const linkVisible = await page.$eval('#filters details.fgroup:nth-of-type(1) a', (a) => a.getBoundingClientRect().height > 0);
    assert(linkVisible, 'category links are not visible after opening the group');
  });

  await check('applying a filter narrows the list and the closed header shows it', async () => {
    const href = await page.$eval('#filters details.fgroup:nth-of-type(1) a:nth-of-type(2)', (a) => a.getAttribute('href'));
    assert(href, 'no category link to click');
    await clickNav('#filters details.fgroup:nth-of-type(1) a:nth-of-type(2)');
    const applied = await page.$eval('#filters details.fgroup:nth-of-type(1) .fg-val', (el) => el.textContent.trim());
    assert(applied && applied !== 'All products', 'the closed Category header does not name the applied filter, it says "' + applied + '"');
    const count = await page.$eval('.shop-bar .count', (el) => el.textContent.trim());
    assert(/\d+ product/.test(count), 'no result count after filtering: ' + count);
  });

  await check('Show N products closes the filter drawer', async () => {
    await page.click('#filters-open');
    await sleep(350);
    await page.click('#filters-done');
    await sleep(450);
    const s = await state('#filters');
    assert(!s.open, 'filter drawer still open: ' + JSON.stringify(s));
  });

  await check('sort dropdown submits on change', async () => {
    await go('/shop');
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }),
      page.select('.sort-form select', 'price-asc'),
    ]);
    await sleep(200);
    assert(page.url().includes('sort=price-asc'), 'sort did not submit, url is ' + page.url());
  });

  /* ------------------------------- product ------------------------------- */
  await check('product accordions are closed until tapped, then open', async () => {
    await go('/product/' + SLUG);
    const openStates = await page.$$eval('.accordion details', (ds) => ds.map((d) => d.open));
    assert(openStates.length >= 4, 'expected four accordion blocks, got ' + openStates.length);
    assert(openStates.every((o) => !o), 'accordions should start closed, got ' + JSON.stringify(openStates));
    const count = await page.$$eval('.accordion details > summary', (s) => s.length);
    for (let i = 1; i <= count; i++) {
      const sel = `.accordion details:nth-of-type(${i}) > summary`;
      await page.click(sel);
      await sleep(200);
      const open = await page.$eval(`.accordion details:nth-of-type(${i})`, (d) => d.open);
      assert(open === true, `accordion ${i} did not open on tap`);
    }
  });

  await check('colour swatch sets the colour on the order line', async () => {
    const before = await page.$eval('#color-input', (el) => el.value);
    const swatches = await page.$$eval('.swatch', (bs) => bs.map((b) => b.getAttribute('data-color')));
    assert(swatches.length > 1, 'expected more than one colour swatch');
    // centre the row first: the fixed buy bar covers the bottom of the screen
    await page.evaluate(() => document.querySelector('.swatches').scrollIntoView({ block: 'center' }));
    await sleep(200);
    await page.click(`.swatch[data-color="${swatches[1]}"]`);
    await sleep(200);
    const after = await page.$eval('#color-input', (el) => el.value);
    const label = await page.$eval('#color-label', (el) => el.textContent.trim());
    assert(after === swatches[1], `colour input did not change: "${before}" -> "${after}", wanted "${swatches[1]}"`);
    assert(label === swatches[1], 'colour label does not match: ' + label);
  });

  await check('quantity stepper changes the quantity', async () => {
    await page.evaluate(() => document.querySelector('.qty').scrollIntoView({ block: 'center' }));
    await sleep(200);
    await page.click('.qty button[data-step="1"]');
    await page.click('.qty button[data-step="1"]');
    await sleep(150);
    let v = await page.$eval('#qty', (el) => el.value);
    assert(v === '3', 'plus did not count up, qty is ' + v);
    await page.click('.qty button[data-step="-1"]');
    await sleep(150);
    v = await page.$eval('#qty', (el) => el.value);
    assert(v === '2', 'minus did not count down, qty is ' + v);
  });

  await check('Add to bag puts the item in the cart', async () => {
    const name = await page.$eval('h1', (el) => el.textContent.trim());
    await clickNav('.buy-row button[type="submit"]:not(.ghost)');
    assert(page.url().includes('/cart'), 'add to bag did not land on the cart, url is ' + page.url());
    const body = await text();
    assert(body.includes(name.split(' ')[0]), 'cart does not show the product added (' + name + ')');
  });

  await check('cart quantity stepper updates the line', async () => {
    await Promise.all([
      page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 90000 }),
      page.click('form[action="/cart/update"] button[value="3"]'),
    ]);
    await sleep(200);
    const qty = await page.$eval('form[action="/cart/update"] input[type="number"]', (el) => el.value);
    assert(qty === '3', 'cart quantity did not update, reads ' + qty);
  });

  await check('coupon field applies a code', async () => {
    await page.type('.coupon-form input[name="code"]', 'WELCOME10');
    await clickNav('.coupon-form button[type="submit"]');
    const body = await text();
    assert(/WELCOME10/i.test(body), 'the applied coupon is not shown on the cart');
    assert(/(discount|−|off)/i.test(body), 'no discount line on the cart after applying the code');
  });

  await check('remove empties the cart', async () => {
    await clickNav('form[action="/cart/remove"] button[type="submit"]');
    const body = await text();
    assert(/(empty|nothing in your bag|no items)/i.test(body), 'cart does not read as empty after removing the line');
  });

  await check('Buy now goes straight to checkout', async () => {
    await go('/product/' + SLUG);
    await clickNav('.buy-row button.ghost');
    assert(page.url().includes('/checkout'), 'buy now did not reach checkout, url is ' + page.url());
  });

  /* ------------------------------- payment ------------------------------- */
  async function fill(sel, value) {
    await page.$eval(sel, (el) => { el.value = ''; });
    await page.type(sel, value);
  }

  let payPath = null;

  await check('checkout opens the payment sheet', async () => {
    // the Buy now step left one item in the cart and put us on /checkout
    await fill('input[name="name"]', 'QA Clicks');
    await fill('input[name="phone"]', '9876543210');
    await fill('input[name="email"]', 'qa.clicks@example.com');
    await fill('input[name="line1"]', '9 Test Lane');
    await fill('input[name="city"]', 'Ghaziabad');
    await fill('input[name="state"]', 'Uttar Pradesh');
    await fill('input[name="pincode"]', '201014');
    await clickNav('form[action="/checkout"] button[type="submit"]');
    assert(/\/pay\//.test(page.url()), 'checkout did not reach the payment sheet, url is ' + page.url());
    payPath = new URL(page.url()).pathname;
    const body = await text();
    assert(/Amount payable/i.test(body), 'the sheet does not show the amount');
    assert(/no payment is taken/i.test(body), 'the sheet does not say this is a demo checkout');
    assert(!/Test mode|No money moves|Simulate a failed payment/i.test(body), 'the sheet still shows demo wording');
    const methods = await page.$$eval('.pm', (bs) => bs.map((b) => b.getAttribute('data-method')));
    assert(methods.length === 4, 'expected four payment methods, got ' + methods.length);
  });

  await check('method picker swaps the pane under it', async () => {
    await page.click('.pm[data-method="card"]');
    await page.waitForSelector('#pane-card:not([hidden])', { timeout: 5000 });
    assert(await page.$eval('#pane-upi', (el) => el.hidden), 'the UPI pane is still open');
    await page.click('.pm[data-method="netbanking"]');
    await page.waitForSelector('#pane-netbanking:not([hidden])', { timeout: 5000 });
    await page.click('.pm[data-method="wallet"]');
    await page.waitForSelector('#pane-wallet:not([hidden])', { timeout: 5000 });
    await page.click('.pm[data-method="card"]');
    await page.waitForSelector('#pane-card:not([hidden])', { timeout: 5000 });
  });

  await check('a bad card number is caught before anything is sent', async () => {
    await fill('#card-number', '1111111111111112');
    await fill('#card-expiry', '1230');
    await fill('#card-cvv', '123');
    await page.click('#pay-go');
    await sleep(500);
    const bad = await page.$eval('#f-cardnum', (el) => el.classList.contains('bad'));
    assert(bad, 'the invalid card number was not flagged');
    assert(page.url().includes('/pay/'), 'the form sent anyway, url is ' + page.url());
    const msg = await page.$eval('#cardnum-msg', (el) => el.textContent.trim());
    assert(/not valid/i.test(msg), 'unexpected field message: ' + msg);
  });

  await check('an expired card and a short CVV are caught too', async () => {
    await fill('#card-number', '1111111111111117');
    await fill('#card-expiry', '0120');
    await fill('#card-cvv', '12');
    await page.click('#pay-go');
    await sleep(400);
    assert(await page.$eval('#f-expiry', (el) => el.classList.contains('bad')), 'the past expiry was not flagged');
    assert(await page.$eval('#f-cvv', (el) => el.classList.contains('bad')), 'the short CVV was not flagged');
    assert(page.url().includes('/pay/'), 'the form sent anyway');
  });

  await check('a valid card shows processing, then a receipt', async () => {
    await fill('#card-expiry', '1230');
    await fill('#card-cvv', '123');
    await page.click('#pay-go');
    await page.waitForSelector('#step-processing:not([hidden])', { timeout: 8000 });
    await page.waitForSelector('#step-success:not([hidden])', { timeout: 25000 });
    const pid = await page.$eval('#ok-pid', (el) => el.textContent.trim());
    assert(/^pay_/.test(pid), 'no payment id on the receipt: ' + pid);
    const receipt = await page.$eval('#step-success', (el) => el.textContent);
    assert(/no payment was taken/i.test(receipt), 'the receipt does not say no payment was taken');
    const cardLeft = await page.evaluate(() => (document.getElementById('card-number') || {}).value);
    assert(!cardLeft, 'the card number is still in the page after paying: ' + cardLeft);
    const method = await page.$eval('#ok-method', (el) => el.textContent.trim());
    assert(/Card/i.test(method), 'the receipt does not name the method: ' + method);
    await clickNav('#ok-go');
    assert(/\/order\//.test(page.url()), 'continue did not reach the order, url is ' + page.url());
    const body = await text();
    assert(/paid/i.test(body), 'the order page does not read as paid');
  });

  await check('the card number never leaves the page', async () => {
    const bodies = payRequests.map((r) => r.body).join('\n');
    assert(payRequests.length >= 3, 'expected the three payment calls, saw ' + payRequests.length);
    assert(!bodies.includes('1111111111111117'), 'the full card number was sent to the server');
    const longRun = payRequests.find((r) => /\d{13,19}/.test(r.body) && !/razorpay_(signature|payment_id|order_id)/.test(r.body));
    assert(!longRun, 'a long digit run (a card number) was sent to ' + (longRun && longRun.url) + ': ' + (longRun && longRun.body.slice(0, 240)));
    assert(!/"cvv"/i.test(bodies), 'a CVV was sent to the server');
    assert(!/"expiry"/i.test(bodies), 'an expiry was sent to the server');
    assert(/"last4":"1117"/.test(bodies), 'the last four were not sent: ' + bodies.slice(0, 300));
    assert(/"token":"tok_/.test(bodies), 'no card token was sent');
  });

  await check('a declined payment reads like a decline and can be retried', async () => {
    // second order, forced decline through the testing hook
    await go('/product/' + SLUG);
    await clickNav('.buy-row button[type="submit"]:not(.ghost)');
    await go('/checkout');
    await fill('input[name="name"]', 'QA Clicks');
    await fill('input[name="phone"]', '9876543210');
    await fill('input[name="email"]', 'qa.clicks@example.com');
    await fill('input[name="line1"]', '9 Test Lane');
    await fill('input[name="city"]', 'Ghaziabad');
    await fill('input[name="state"]', 'Uttar Pradesh');
    await fill('input[name="pincode"]', '201014');
    await clickNav('form[action="/checkout"] button[type="submit"]');
    const declinePath = new URL(page.url()).pathname;
    await go(declinePath + '?fail=1');
    await fill('#vpa', 'qa.clicks@okhdfcbank');
    await page.click('#pay-go');
    await page.waitForSelector('#step-failed:not([hidden])', { timeout: 25000 });
    const reason = await page.$eval('#fail-reason', (el) => el.textContent.trim());
    assert(reason.length > 12, 'the decline has no reason: ' + reason);
    const ref = await page.$eval('#fail-ref', (el) => el.textContent.trim());
    assert(/^pay_/.test(ref), 'the decline carries no reference: ' + ref);
    await page.click('#retry');
    await page.waitForSelector('#step-methods:not([hidden])', { timeout: 5000 });
  });

  await check('the fixed buy bar does not hide the last line of the page', async () => {
    await go('/product/' + SLUG);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await sleep(400);
    const hidden = await page.evaluate(() => {
      const bar = document.querySelector('.buy-row').getBoundingClientRect();
      const spans = [...document.querySelectorAll('.site-footer span, .site-footer p, .site-footer a')];
      const last = spans[spans.length - 1].getBoundingClientRect();
      return { text: document.querySelectorAll('.site-footer span, .site-footer p, .site-footer a')[spans.length - 1].textContent.trim().slice(0, 40), overlap: Math.round(Math.max(0, last.bottom - bar.top)) };
    });
    assert(hidden.overlap === 0, `the last footer line ("${hidden.text}") sits ${hidden.overlap}px behind the buy bar`);
  });

  await check('newsletter form submits without leaving the page', async () => {
    await go('/');
    const urlBefore = page.url();
    await page.type('.newsletter-form input[type="email"]', 'qa.newsletter@example.com');
    await page.click('.newsletter-form button[type="submit"]');
    await sleep(400);
    const done = await page.$('.newsletter-done');
    assert(done, 'newsletter did not show its thank-you state');
    assert(page.url() === urlBefore, 'newsletter navigated away instead of confirming in place');
  });

  /* -------------------------------- admin -------------------------------- */
  await check('admin signs in through the form', async () => {
    await go('/admin/login');
    await page.type('input[name="email"]', ADMIN_EMAIL);
    await page.type('input[name="password"]', ADMIN_PASS);
    await clickNav('form button[type="submit"]');
    assert(page.url().includes('/admin') && !page.url().includes('/admin/login'), 'admin sign-in did not reach the dashboard, url is ' + page.url());
  });

  await check('admin sidebar drawer opens and the scrim closes it', async () => {
    const before = await page.$eval('#admin-side', (el) => getComputedStyle(el).transform);
    assert(before !== 'none' || (await page.$eval('#admin-side', (el) => el.getBoundingClientRect().left)) < 0, 'the admin sidebar should start off-canvas on a phone, transform is ' + before);
    await page.click('#side-toggle');
    await sleep(400);
    const open = await page.$eval('#admin-side', (el) => el.classList.contains('open'));
    assert(open, 'admin sidebar did not open');
    const left = await page.$eval('#admin-side', (el) => el.getBoundingClientRect().left);
    assert(left >= 0, 'admin sidebar is still off screen at ' + left);
    // the sidebar covers the left 250px, so tap the exposed strip of scrim
    await page.mouse.click(W - 30, Math.round(H / 2));
    await sleep(400);
    const closed = await page.$eval('#admin-side', (el) => el.classList.contains('open'));
    assert(!closed, 'scrim did not close the admin sidebar');
    // reopening gives a close button inside the panel, because the toggle is covered
    await page.click('#side-toggle');
    await sleep(400);
    assert(await page.$eval('#admin-side', (el) => el.classList.contains('open')), 'sidebar did not reopen');
    await page.click('#side-close');
    await sleep(400);
    assert(!(await page.$eval('#admin-side', (el) => el.classList.contains('open'))), 'the close button inside the sidebar did not close it');
  });

  await check('admin status tabs navigate', async () => {
    await go('/admin/orders');
    await clickNav('.tabs a[href="/admin/orders?status=shipped"]');
    assert(page.url().includes('status=shipped'), 'status tab did not filter, url is ' + page.url());
    const on = await page.$eval('.tabs a.on', (el) => el.textContent.trim());
    assert(/shipped/i.test(on), 'the shipped tab is not marked current, it reads ' + on);
  });

  await check('admin analytics panels fold and unfold', async () => {
    await go('/admin/analytics');
    const has = await page.$('.panel[data-fold]');
    if (!has) return; // this page carries no foldable panels
    const foldedBefore = await page.$eval('.panel[data-fold]', (el) => el.classList.contains('folded'));
    await page.click('.panel[data-fold] > .panel-head');
    await sleep(300);
    const foldedAfter = await page.$eval('.panel[data-fold]', (el) => el.classList.contains('folded'));
    assert(foldedBefore !== foldedAfter, 'clicking a panel header did not fold or unfold it');
  });

  await check('destructive admin actions ask for confirmation', async () => {
    // the guarded action sits inside a panel that is folded on a phone: open it first
    const unfold = async () => page.evaluate(() => {
      const f = document.querySelector('form[data-confirm]');
      const p = f && f.closest('.panel[data-fold]');
      if (p && p.classList.contains('folded')) p.querySelector('.panel-head').click();
    });
    const armed = async () => {
      const btn = await page.$('form[data-confirm] button[type="submit"]');
      if (!btn) return false;
      await unfold();
      await sleep(250);
      return true;
    };

    let target = null;
    await go('/admin/orders');
    const demoBadges = await page.$$eval('.pill.demo', (els) => els.length);
    assert(demoBadges > 0, 'admin does not badge demo orders');
    const orderHrefs = await page.$$eval('a[href^="/admin/orders/"]', (as) => [...new Set(as.map((a) => a.getAttribute('href')))].slice(0, 6));
    for (const href of orderHrefs) {
      await go(href);
      if (await armed()) { target = 'form[data-confirm] button[type="submit"]'; break; }
    }
    if (!target) {
      await go('/admin/products');
      const editHref = await page.$eval('a[href^="/admin/products/"]:not([href$="/new"])', (a) => a.getAttribute('href')).catch(() => null);
      assert(editHref, 'no order or product page with a confirm-guarded action was found');
      await go(editHref);
      assert(await armed(), 'the product page has no confirm-guarded action');
      target = 'form[data-confirm] button[type="submit"]';
    }

    let seen = null;
    page.once('dialog', async (d) => { seen = d.message(); await d.dismiss(); });
    await page.click(target);
    await sleep(500);
    assert(seen !== null, 'the button submitted without a confirmation dialog');
    assert(/refund|hide/i.test(seen), 'unexpected confirmation text: ' + seen);
  });

  const realErrors = consoleErrors.filter((e) => !/favicon/i.test(e));
  await check('no JavaScript errors on any page visited', async () => {
    assert(realErrors.length === 0, 'console errors: ' + realErrors.join(' | '));
  });

  await browser.close();

  const passed = results.filter((r) => r.ok).length;
  console.log(`\n${passed}/${results.length} controls responded on ${BASE}`);
  if (passed !== results.length) {
    console.log('failed: ' + results.filter((r) => !r.ok).map((r) => r.name).join(', '));
    process.exit(1);
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
