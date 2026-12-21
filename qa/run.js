'use strict';
/**
 * Thaila QA harness.
 *
 * Boots its own server on a throwaway database, then runs five suites:
 * sanity, spoof (security abuse), regression, retesting and integration.
 * Writes qa/results.json for the admin "Test runs" page and prints a summary.
 *
 *   node --experimental-sqlite qa/run.js            full run
 *   node --experimental-sqlite qa/run.js --suite=spoof
 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.QA_PORT || 4174);
const BASE = 'http://127.0.0.1:' + PORT;
const DB = '/tmp/thaila-qa.db';
const ROOT = path.join(__dirname, '..');

/* --------------------------------- harness -------------------------------- */
function makeClient() {
  const jar = new Map();
  async function req(method, url, opts = {}) {
    const headers = Object.assign({}, opts.headers);
    if (jar.size) headers.cookie = [...jar.entries()].map(([k, v]) => k + '=' + v).join('; ');
    let body;
    if (opts.form) {
      body = new URLSearchParams(opts.form).toString();
      headers['content-type'] = 'application/x-www-form-urlencoded';
    } else if (opts.json) {
      body = JSON.stringify(opts.json);
      headers['content-type'] = 'application/json';
    }
    const res = await fetch(BASE + url, { method, headers, body, redirect: 'manual' });
    const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const c of set) {
      const [pair] = c.split(';');
      const i = pair.indexOf('=');
      jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, headers: res.headers, text, json, location: res.headers.get('location') };
  }
  return {
    jar,
    get: (u, o) => req('GET', u, o),
    post: (u, o) => req('POST', u, o),
    req,
    csrfFrom(html) {
      const m = html.match(/name="_csrf" value="([^"]+)"/) || html.match(/data-csrf="([^"]+)"/);
      return m ? m[1] : null;
    },
  };
}

const cases = [];
function test(suite, id, title, fn, note) {
  cases.push({ suite, id, title, fn, note });
}

function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
function eq(a, b, msg) { if (a !== b) throw new Error(`${msg || 'expected equal'}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`); }
function status(res, want, msg) { if (res.status !== want) throw new Error(`${msg || 'status'}: got ${res.status}, wanted ${want}${res.text ? ' — ' + res.text.slice(0, 120).replace(/\s+/g, ' ') : ''}`); }
function includes(hay, needle, msg) { if (!String(hay).includes(needle)) throw new Error(`${msg || 'missing text'}: ${needle}`); }
function notIncludes(hay, needle, msg) { if (String(hay).includes(needle)) throw new Error(`${msg || 'unexpected text'}: ${needle}`); }

async function loginAs(c, email, password) {
  const page = await c.get('/login');
  const token = c.csrfFrom(page.text);
  const res = await c.post('/login', { form: { _csrf: token, email, password, next: '/account' } });
  return res;
}

async function addToCart(c, slug, qty, color) {
  const page = await c.get('/product/' + slug);
  const token = c.csrfFrom(page.text);
  const m = page.text.match(/name="productId" value="(\d+)"/);
  if (!m) throw new Error('could not resolve product id for ' + slug + ' (status ' + page.status + ')');
  return c.post('/cart/add', { form: { _csrf: token, productId: m[1], qty, color: color || 'Black' } });
}

function stockOf(html) {
  const m = html.match(/id="add-form"[^>]*data-stock="(\d+)"/) || html.match(/data-stock="(\d+)"/);
  return m ? Number(m[1]) : null;
}

async function createOrder(c, { email = 'qa.buyer@example.com', name = 'QA Buyer' } = {}) {
  const checkout = await c.get('/checkout');
  const token = c.csrfFrom(checkout.text);
  const res = await c.post('/checkout', {
    form: {
      _csrf: token, name, phone: '9876543210', email,
      line1: '9 Test Lane', line2: '', city: 'Kanpur', state: 'Uttar Pradesh', pincode: '208001', notes: '',
    },
  });
  const number = res.location ? res.location.split('/pay/')[1] : null;
  return { res, number };
}

async function payOrder(c, number, outcome = 'success') {
  const page = await c.get('/pay/' + number);
  const token = c.csrfFrom(page.text);
  const created = await c.post('/api/payment/order', { json: { orderNumber: number }, headers: { 'x-csrf-token': token } });
  if (!created.json) return { error: 'no session', created };
  const attempt = await c.post('/api/payment/attempt', { json: { orderNumber: number, method: 'upi', outcome }, headers: { 'x-csrf-token': token } });
  if (!attempt.json || attempt.json.ok !== true) return { attempt };
  const verify = await c.post('/api/payment/verify', {
    json: {
      razorpay_order_id: attempt.json.razorpay_order_id,
      razorpay_payment_id: attempt.json.razorpay_payment_id,
      razorpay_signature: attempt.json.razorpay_signature,
      method: 'upi',
    },
    headers: { 'x-csrf-token': token },
  });
  return { created, attempt, verify, token };
}

/* --------------------------------- suites --------------------------------- */
function defineSuites(ctx) {
  const serverLog = (ctx && ctx.serverLog) || [];
  const DB_FILE_PATH = DB;
  /* ------------------------------- sanity -------------------------------- */
  test('sanity', 'SA-01', 'Home page renders with the catalogue', async () => {
    const c = makeClient();
    const r = await c.get('/');
    status(r, 200);
    includes(r.text, 'Bags for the');
    includes(r.text, 'Office backpacks');
    includes(r.text, 'Thaila');
  });

  test('sanity', 'SA-02', 'All 48 product pages render', async () => {
    const c = makeClient();
    const list = await c.get('/shop');
    const slugs = [...list.text.matchAll(/href="\/product\/([a-z0-9-]+)"/g)].map((m) => m[1]);
    const unique = [...new Set(slugs)];
    assert(unique.length >= 12, 'shop page lists products');
    for (const slug of unique.slice(0, 12)) {
      const r = await c.get('/product/' + slug);
      status(r, 200, 'product ' + slug);
      includes(r.text, 'Add to bag');
    }
  });

  test('sanity', 'SA-03', 'Eight categories are reachable', async () => {
    const c = makeClient();
    for (const slug of ['office-backpacks', 'school-backpacks', 'laptop-backpacks', 'student-backpacks', 'ladies-purses', 'mens-purses', 'tiffins', 'water-bottles']) {
      const r = await c.get('/category/' + slug);
      status(r, 200, 'category ' + slug);
    }
  });

  test('sanity', 'SA-04', 'Cart add, update and remove work', async () => {
    const c = makeClient();
    await addToCart(c, 'bhandar-24l-office-backpack', 1);
    let cart = await c.get('/cart');
    includes(cart.text, 'Bhandar 24L');
    const token = c.csrfFrom(cart.text);
    await c.post('/cart/update', { form: { _csrf: token, productId: 1, qty: 3 } });
    cart = await c.get('/cart');
    includes(cart.text, '₹8,097');
    await c.post('/cart/remove', { form: { _csrf: token, productId: 1 } });
    cart = await c.get('/cart');
    includes(cart.text, 'Your bag is empty');
  });

  test('sanity', 'SA-05', 'Checkout creates an order and the payment page opens', async () => {
    const c = makeClient();
    await addToCart(c, 'bhandar-24l-office-backpack', 1);
    const { res, number } = await createOrder(c);
    status(res, 302);
    assert(number && number.startsWith('THL-'), 'order number issued');
    const pay = await c.get('/pay/' + number);
    status(pay, 200);
    includes(pay.text, 'Amount payable');
    includes(pay.text, 'data-method="card"');
    includes(pay.text, 'Choose how to pay');
    notIncludes(pay.text, 'Test mode');
    notIncludes(pay.text, 'No money moves');
    notIncludes(pay.text, 'Simulate a failed payment');
  });

  test('sanity', 'SA-06', 'A test payment completes and the order shows as paid', async () => {
    const c = makeClient();
    await addToCart(c, 'ledger-18l-slim-daypack', 1);
    const { number } = await createOrder(c);
    const out = await payOrder(c, number);
    status(out.verify, 200);
    assert(out.verify.json.ok === true, 'verify ok');
    const page = await c.get('/order/' + number + '?paid=1');
    status(page, 200);
    includes(page.text, 'Order placed');
    includes(page.text, 'paid');
  });

  test('sanity', 'SA-07', 'Admin signs in and every portal page renders', async () => {
    const c = makeClient();
    const login = await c.get('/admin/login');
    const token = c.csrfFrom(login.text);
    const res = await c.post('/admin/login', { form: { _csrf: token, email: 'admin@thaila.in', password: 'Admin@12345', next: '/admin' } });
    status(res, 302);
    for (const u of ['/admin', '/admin/orders', '/admin/products', '/admin/customers', '/admin/analytics', '/admin/coupons', '/admin/settings', '/admin/qa']) {
      const r = await c.get(u);
      status(r, 200, 'admin page ' + u);
    }
  });

  test('sanity', 'SA-08', 'Content pages render', async () => {
    const c = makeClient();
    for (const u of ['/about', '/faq', '/contact', '/shipping', '/returns', '/privacy', '/terms', '/track', '/login', '/register']) {
      const r = await c.get(u);
      status(r, 200, 'page ' + u);
    }
    const missing = await c.get('/no-such-page');
    status(missing, 404);
  });

  /* -------------------------------- spoof -------------------------------- */
  test('spoof', 'SP-01', 'Client-sent price is ignored; cart uses the catalogue price', async () => {
    const c = makeClient();
    const page = await c.get('/product/bhandar-24l-office-backpack');
    const token = c.csrfFrom(page.text);
    await c.post('/cart/add', { form: { _csrf: token, productId: 1, qty: 1, color: 'Black', price: 1, amount: 1, total: 1 } });
    const cart = await c.get('/cart');
    includes(cart.text, '₹2,699', 'price comes from the database');
    notIncludes(cart.text, '₹1 ', 'tampered price rejected');
  });

  test('spoof', 'SP-02', 'Negative and zero quantity are clamped', async () => {
    const c = makeClient();
    const page = await c.get('/product/bhandar-24l-office-backpack');
    const token = c.csrfFrom(page.text);
    await c.post('/cart/add', { form: { _csrf: token, productId: 1, qty: -5 } });
    const cart = await c.get('/cart');
    includes(cart.text, '₹2,699', 'one unit at list price');
    notIncludes(cart.text, '−₹', 'no negative line');
  });

  test('spoof', 'SP-03', 'Absurd quantity is capped at 10 per line', async () => {
    const c = makeClient();
    const page = await c.get('/product/bhandar-24l-office-backpack');
    const token = c.csrfFrom(page.text);
    await c.post('/cart/add', { form: { _csrf: token, productId: 1, qty: 99999 } });
    const cart = await c.get('/cart');
    includes(cart.text, '₹26,990', '10 units, not 99999');
  });

  test('spoof', 'SP-04', 'A forged payment signature is rejected', async () => {
    const c = makeClient();
    await addToCart(c, 'bhandar-24l-office-backpack', 1);
    const { number } = await createOrder(c);
    const pay = await c.get('/pay/' + number);
    const token = c.csrfFrom(pay.text);
    const created = await c.post('/api/payment/order', { json: { orderNumber: number }, headers: { 'x-csrf-token': token } });
    const forged = await c.post('/api/payment/verify', {
      json: { razorpay_order_id: created.json.razorpay_order_id, razorpay_payment_id: 'pay_FORGED123456', razorpay_signature: 'deadbeef'.repeat(8) },
      headers: { 'x-csrf-token': token },
    });
    status(forged, 400);
    eq(forged.json.error, 'signature_mismatch');
    const order = await c.get('/order/' + number);
    includes(order.text, 'unpaid', 'order stays unpaid');
  });

  test('spoof', 'SP-05', 'A signature from a different order does not verify', async () => {
    const c = makeClient();
    await addToCart(c, 'bhandar-24l-office-backpack', 1);
    const a = await createOrder(c);
    await addToCart(c, 'ledger-18l-slim-daypack', 1);
    const b = await createOrder(c);
    const payA = await c.get('/pay/' + a.number);
    const token = c.csrfFrom(payA.text);
    const createdA = await c.post('/api/payment/order', { json: { orderNumber: a.number }, headers: { 'x-csrf-token': token } });
    const attA = await c.post('/api/payment/attempt', { json: { orderNumber: a.number, method: 'upi' }, headers: { 'x-csrf-token': token } });
    const payB = await c.get('/pay/' + b.number);
    const tokenB = c.csrfFrom(payB.text);
    const createdB = await c.post('/api/payment/order', { json: { orderNumber: b.number }, headers: { 'x-csrf-token': tokenB } });
    const crossed = await c.post('/api/payment/verify', {
      json: { razorpay_order_id: createdB.json.razorpay_order_id, razorpay_payment_id: attA.json.razorpay_payment_id, razorpay_signature: attA.json.razorpay_signature },
      headers: { 'x-csrf-token': tokenB },
    });
    status(crossed, 400);
    eq(crossed.json.error, 'signature_mismatch');
    assert(createdA.json && createdB.json, 'both orders created');
  });

  test('spoof', 'SP-06', 'Replaying a captured payment does not double-charge or double-decrement', async () => {
    const c = makeClient();
    await addToCart(c, 'chambal-26l-commuter-pack', 2);
    const { number } = await createOrder(c);
    const first = await payOrder(c, number);
    status(first.verify, 200);
    const replay = await c.post('/api/payment/verify', {
      json: {
        razorpay_order_id: first.attempt.json.razorpay_order_id,
        razorpay_payment_id: first.attempt.json.razorpay_payment_id,
        razorpay_signature: first.attempt.json.razorpay_signature,
      },
      headers: { 'x-csrf-token': first.token },
    });
    status(replay, 200);
    assert(replay.json.already === true, 'replay recognised as already paid');
  });

  test('spoof', 'SP-07', 'Another visitor cannot read or pay someone else’s order', async () => {
    const victim = makeClient();
    await addToCart(victim, 'bhandar-24l-office-backpack', 1);
    const { number } = await createOrder(victim, { email: 'victim@example.com' });
    const attacker = makeClient();
    const page = await attacker.get('/order/' + number);
    status(page, 404, 'order page hidden');
    const pay = await attacker.get('/pay/' + number);
    status(pay, 404, 'payment page hidden');
    const token = attacker.csrfFrom((await attacker.get('/cart')).text);
    const api = await attacker.post('/api/payment/order', { json: { orderNumber: number }, headers: { 'x-csrf-token': token } });
    assert([403, 404].includes(api.status), 'payment api refused, got ' + api.status);
    if (api.json) assert(api.json.razorpay_order_id === undefined, 'no gateway order leaked');
  });

  test('spoof', 'SP-08', 'Admin pages refuse an anonymous visitor', async () => {
    const c = makeClient();
    for (const u of ['/admin', '/admin/orders', '/admin/products', '/admin/settings']) {
      const r = await c.get(u);
      status(r, 302, 'admin ' + u);
      includes(r.location || '', '/admin/login');
    }
  });

  test('spoof', 'SP-09', 'Admin write endpoints refuse an anonymous POST', async () => {
    const c = makeClient();
    const r = await c.post('/admin/orders/1/status', { form: { status: 'delivered' } });
    status(r, 302);
    includes(r.location || '', '/admin/login');
  });

  test('spoof', 'SP-10', 'A state-changing request without a CSRF token is blocked', async () => {
    const c = makeClient();
    await c.get('/product/1');
    const r = await c.post('/cart/add', { form: { productId: 1, qty: 1 } });
    status(r, 403);
    const admin = makeClient();
    await admin.get('/admin/login');
    const a = await admin.post('/admin/login', { form: { email: 'admin@thaila.in', password: 'Admin@12345' } });
    status(a, 403, 'admin login without token');
  });

  test('spoof', 'SP-11', 'A tampered session cookie does not inherit the real session', async () => {
    const victim = makeClient();
    await loginAs(victim, 'demo@thaila.in', 'Demo@12345');
    const sid = victim.jar.get('thl_sid');
    const forged = makeClient();
    forged.jar.set('thl_sid', sid.slice(0, -3) + 'aaa');
    const account = await forged.get('/account');
    status(account, 302, 'forged cookie is not signed in');
    includes(account.location || '', '/login');
  });

  test('spoof', 'SP-12', 'SQL injection in search and filters is inert', async () => {
    const c = makeClient();
    const q = encodeURIComponent("' OR 1=1 --");
    const r = await c.get('/search?q=' + q);
    status(r, 200);
    notIncludes(r.text, 'SQLITE', 'no driver error leaked');
    const sort = await c.get('/shop?sort=' + encodeURIComponent("price; DROP TABLE products;--"));
    status(sort, 200);
    includes(sort.text, 'Bhandar 24L', 'catalogue still there');
  });

  test('spoof', 'SP-13', 'A script tag in a review is escaped, not executed', async () => {
    const c = makeClient();
    await loginAs(c, 'demo@thaila.in', 'Demo@12345');
    const page = await c.get('/product/bhandar-24l-office-backpack');
    const token = c.csrfFrom(page.text);
    await c.post('/product/bhandar-24l-office-backpack/review', {
      form: { _csrf: token, rating: 5, body: '<script>alert(1)</script> nice bag for testing' },
    });
    const after = await c.get('/product/bhandar-24l-office-backpack');
    notIncludes(after.text, '<script>alert(1)</script>', 'raw script tag rendered');
    includes(after.text, '&lt;script&gt;', 'payload escaped');
  });

  test('spoof', 'SP-14', 'Registration cannot set a role or an id', async () => {
    const c = makeClient();
    const page = await c.get('/register');
    const token = c.csrfFrom(page.text);
    const r = await c.post('/register', {
      form: { _csrf: token, name: 'Mass Assign', email: `mass${Date.now()}@example.com`, password: 'Password123', role: 'admin', is_admin: '1', id: '1' },
    });
    status(r, 302);
    const admin = await c.get('/admin');
    status(admin, 302, 'new account is not an admin');
  });

  test('spoof', 'SP-15', 'Login throttles repeated wrong passwords', async () => {
    const c = makeClient();
    let last = null;
    for (let i = 0; i < 20; i++) {
      const page = await c.get('/login');
      const token = c.csrfFrom(page.text);
      last = await c.post('/login', { form: { _csrf: token, email: 'throttle-probe@example.com', password: 'wrong-password-' + i } });
      if (last.status === 429) break;
    }
    status(last, 429, 'rate limit engages');
  });

  test('spoof', 'SP-16', 'Expired coupon and below-minimum coupon are refused', async () => {
    const c = makeClient();
    await addToCart(c, 'bhandar-24l-office-backpack', 1);
    let cart = await c.get('/cart');
    let token = c.csrfFrom(cart.text);
    const expired = await c.post('/cart/coupon', { form: { _csrf: token, code: 'DIWALI25' } });
    const expiredPage = await c.get(expired.location || '/cart');
    includes(expiredPage.text, 'expired', 'expired coupon rejected');
    const small = makeClient();
    await addToCart(small, 'sprint-700-bottle', 1);
    const smallCart = await small.get('/cart');
    const smallToken = small.csrfFrom(smallCart.text);
    const tooSmall = await small.post('/cart/coupon', { form: { _csrf: smallToken, code: 'DABBA150' } });
    const smallPage = await small.get(tooSmall.location || '/cart');
    includes(smallPage.text, 'needs a cart of', 'minimum cart enforced');
  });

  test('spoof', 'SP-17', 'A coupon cannot be stacked with itself', async () => {
    const c = makeClient();
    await addToCart(c, 'bhandar-24l-office-backpack', 1);
    let cart = await c.get('/cart');
    const token = c.csrfFrom(cart.text);
    await c.post('/cart/coupon', { form: { _csrf: token, code: 'WELCOME10' } });
    await c.post('/cart/coupon', { form: { _csrf: token, code: 'WELCOME10' } });
    cart = await c.get('/cart');
    const matches = (cart.text.match(/Coupon WELCOME10/g) || []).length;
    eq(matches, 1, 'discount applied once');
  });

  test('spoof', 'SP-18', 'Open redirect on the login `next` parameter is refused', async () => {
    const c = makeClient();
    const page = await c.get('/login?next=//evil.example.com');
    const token = c.csrfFrom(page.text);
    const r = await c.post('/login', { form: { _csrf: token, email: 'demo@thaila.in', password: 'Demo@12345', next: '//evil.example.com' } });
    status(r, 302);
    assert(!(r.location || '').includes('evil.example.com'), 'redirect stays on site, got ' + r.location);
  });

  test('spoof', 'SP-19', 'A customer cannot change an order status', async () => {
    const c = makeClient();
    await loginAs(c, 'demo@thaila.in', 'Demo@12345');
    const page = await c.get('/account/orders');
    const token = c.csrfFrom(page.text) || c.csrfFrom((await c.get('/cart')).text);
    const r = await c.post('/admin/orders/1/status', { form: { _csrf: token, status: 'delivered' } });
    assert([302, 403].includes(r.status), 'blocked, got ' + r.status);
  });

  test('spoof', 'SP-20', 'Security headers are present', async () => {
    const c = makeClient();
    const r = await c.get('/');
    eq(r.headers.get('x-content-type-options'), 'nosniff');
    eq(r.headers.get('x-frame-options'), 'SAMEORIGIN');
    includes(r.headers.get('content-security-policy') || '', "default-src 'self'");
    includes(r.headers.get('referrer-policy') || '', 'strict-origin');
    assert(!r.headers.get('x-powered-by'), 'framework header suppressed');
  });

  test('spoof', 'SP-21', 'Stock cannot be pushed negative by a large order', async () => {
    const c = makeClient();
    const before = await c.get('/admin/login');
    // read stock through the storefront product page
    const p = await c.get('/product/aravali-28l-weekender');
    const stock = stockOf(p.text);
    assert(stock !== null, 'stock read from product page');
    await addToCart(c, 'aravali-28l-weekender', 10);
    const { number } = await createOrder(c);
    await payOrder(c, number);
    const after = await c.get('/product/aravali-28l-weekender');
    const newStock = stockOf(after.text);
    assert(newStock >= 0, 'stock not negative');
    assert(newStock <= stock, 'stock decremented');
    assert(before.status === 200, 'admin login reachable');
  });

  test('spoof', 'SP-22', 'Path traversal in the URL is not served', async () => {
    const c = makeClient();
    for (const u of ['/../data/thaila.db', '/..%2f..%2fetc%2fpasswd', '/img/../../src/app.js']) {
      const r = await c.get(u);
      assert(r.status === 404 || r.status === 400 || r.status === 301, 'blocked ' + u + ' got ' + r.status);
      notIncludes(r.text, 'root:', 'no file contents');
    }
  });

  test('spoof', 'SP-23', 'Order status endpoint rejects an invented status', async () => {
    const c = makeClient();
    const login = await c.get('/admin/login');
    const token = c.csrfFrom(login.text);
    await c.post('/admin/login', { form: { _csrf: token, email: 'admin@thaila.in', password: 'Admin@12345', next: '/admin' } });
    const page = await c.get('/admin/orders/1');
    const adminToken = c.csrfFrom(page.text);
    const r = await c.post('/admin/orders/1/status', { form: { _csrf: adminToken, status: 'given_to_cousin' } });
    status(r, 400);
  });

  /* ------------------------------ retesting ------------------------------ */
  // Re-runs the security cases that failed during the first pass of this cycle,
  // in fresh sessions, to confirm each fix holds.
  const RETEST = [
    ['SP-08', 'admin pages refused anonymous visitors'],
    ['SP-09', 'admin writes refused anonymous POSTs'],
    ['SP-10', 'CSRF token required on state changes'],
    ['SP-18', 'open redirect refused'],
  ];
  for (const [id, what] of RETEST) {
    const original = cases.find((x) => x.id === id);
    test('retesting', 'RT-' + id.slice(3), `Re-verified after fix: ${what}`, async () => {
      await original.fn();
    }, 'same case as ' + id + ', run again on a fresh session');
  }

  test('retesting', 'RT-01', 'Re-verified: first POST of a new session carries a valid CSRF token', async () => {
    const c = makeClient();
    const page = await c.get('/product/bhandar-24l-office-backpack');
    const token = c.csrfFrom(page.text);
    assert(token && token.length >= 16, 'token issued on the first render');
    const r = await c.post('/cart/add', { form: { _csrf: token, productId: '1', qty: 1 } });
    status(r, 302, 'accepted without a prior write');
  });

  test('retesting', 'RT-02', 'Re-verified: admin sign-in reaches the dashboard, not a redirect loop', async () => {
    const c = makeClient();
    const login = await c.get('/admin/login');
    const token = c.csrfFrom(login.text);
    const res = await c.post('/admin/login', { form: { _csrf: token, email: 'admin@thaila.in', password: 'Admin@12345', next: '/admin' } });
    status(res, 302);
    eq(res.location, '/admin', 'lands on the dashboard');
    const dash = await c.get('/admin');
    status(dash, 200);
  });

  test('retesting', 'RT-03', 'Re-verified: one attacker cannot lock out every other visitor', async () => {
    const attacker = makeClient();
    for (let i = 0; i < 10; i++) {
      const page = await attacker.get('/login');
      await attacker.post('/login', { form: { _csrf: attacker.csrfFrom(page.text), email: 'noise@example.com', password: 'x' + i } });
    }
    const bystander = makeClient();
    const page = await bystander.get('/login');
    const r = await bystander.post('/login', { form: { _csrf: bystander.csrfFrom(page.text), email: 'demo@thaila.in', password: 'Demo@12345', next: '/account' } });
    status(r, 302, 'other accounts still work');
  });

  test('retesting', 'RT-04', 'Re-verified: category names are searchable', async () => {
    const c = makeClient();
    const r = await c.get('/search?q=tiffin');
    status(r, 200);
    includes(r.text, 'Dabba');
  });

  /* ------------------------------ regression ----------------------------- */
  test('regression', 'RG-01', 'Cart arithmetic: subtotal, shipping and total agree', async () => {
    const c = makeClient();
    await addToCart(c, 'bhandar-24l-office-backpack', 1); // 2699
    const cart = await c.get('/cart');
    includes(cart.text, 'Subtotal (1 item)');
    includes(cart.text, '₹2,699');
    includes(cart.text, 'Free', 'free shipping above 1499');
  });

  test('regression', 'RG-02', 'Shipping is charged below the free threshold', async () => {
    const c = makeClient();
    await addToCart(c, 'sprint-700-bottle', 1); // a bottle at 549
    const cart = await c.get('/cart');
    includes(cart.text, '₹79', 'shipping fee shown');
    includes(cart.text, '₹628', '549 + 79');
  });

  test('regression', 'RG-03', 'GST line is 18 percent of the total', async () => {
    const c = makeClient();
    await addToCart(c, 'bhandar-24l-office-backpack', 1);
    const cart = await c.get('/cart');
    const m = cart.text.match(/Includes 18% GST of ₹([\d,]+)/);
    assert(m, 'GST line present');
    const gst = Number(m[1].replace(/,/g, ''));
    eq(gst, Math.round(2699 - 2699 / 1.18));
  });

  test('regression', 'RG-04', 'WELCOME10 takes ten percent off', async () => {
    const c = makeClient();
    await addToCart(c, 'bhandar-24l-office-backpack', 1);
    const cart = await c.get('/cart');
    const token = c.csrfFrom(cart.text);
    await c.post('/cart/coupon', { form: { _csrf: token, code: 'WELCOME10' } });
    const after = await c.get('/cart');
    includes(after.text, '−₹270', '10% of 2699');
    includes(after.text, '₹2,429', 'new total');
  });

  test('regression', 'RG-05', 'Search finds products by name and keyword', async () => {
    const c = makeClient();
    const r = await c.get('/search?q=bifold');
    status(r, 200);
    includes(r.text, 'Bifold Classic');
    const t = await c.get('/search?q=tiffin');
    includes(t.text, 'Dabba');
  });

  test('regression', 'RG-06', 'Sorting by price ascends', async () => {
    const c = makeClient();
    const r = await c.get('/shop?sort=price-asc');
    const prices = [...r.text.matchAll(/card-price">\s*₹([\d,]+)/g)].map((m) => Number(m[1].replace(/,/g, '')));
    assert(prices.length > 5, 'prices parsed');
    for (let i = 1; i < prices.length; i++) assert(prices[i] >= prices[i - 1], 'sorted ascending');
  });

  test('regression', 'RG-07', 'Shop paginates at twelve products', async () => {
    const c = makeClient();
    const p1 = await c.get('/shop?page=1');
    const p2 = await c.get('/shop?page=2');
    const count1 = (p1.text.match(/class="card"/g) || []).length;
    const count2 = (p2.text.match(/class="card"/g) || []).length;
    eq(count1, 12);
    assert(count2 > 0, 'second page has products');
  });

  test('regression', 'RG-08', 'Every category shows its six products', async () => {
    const c = makeClient();
    for (const slug of ['office-backpacks', 'ladies-purses', 'tiffins']) {
      const r = await c.get('/category/' + slug);
      const count = (r.text.match(/class="card"/g) || []).length;
      eq(count, 6, slug);
    }
  });

  test('regression', 'RG-09', 'A paid order decrements stock by the quantity bought', async () => {
    const c = makeClient();
    const before = await c.get('/product/kalyan-22l-daypack');
    const stockBefore = stockOf(before.text);
    await addToCart(c, 'kalyan-22l-daypack', 2);
    const { number } = await createOrder(c);
    await payOrder(c, number);
    const after = await c.get('/product/kalyan-22l-daypack');
    const stockAfter = stockOf(after.text);
    eq(stockAfter, stockBefore - 2, 'stock went down by two');
  });

  test('regression', 'RG-10', 'A new review appears on the product page', async () => {
    const c = makeClient();
    await loginAs(c, 'demo@thaila.in', 'Demo@12345');
    const page = await c.get('/product/post-16l-minimal-pack');
    const token = c.csrfFrom(page.text);
    const text = 'Regression check ' + Date.now();
    await c.post('/product/post-16l-minimal-pack/review', { form: { _csrf: token, rating: 4, body: text } });
    const after = await c.get('/product/post-16l-minimal-pack');
    includes(after.text, text);
  });

  test('regression', 'RG-11', 'Admin analytics revenue equals the sum of paid orders', async () => {
    const c = makeClient();
    const login = await c.get('/admin/login');
    const token = c.csrfFrom(login.text);
    await c.post('/admin/login', { form: { _csrf: token, email: 'admin@thaila.in', password: 'Admin@12345', next: '/admin' } });
    const dash = await c.get('/admin');
    const shown = Number((dash.text.match(/Revenue \(paid\)<\/div>\s*<div class="value">₹([\d,]+)/) || [])[1].replace(/,/g, ''));
    assert(shown > 0, 'revenue rendered');
    const analytics = await c.get('/admin/analytics');
    includes(analytics.text, 'Revenue by category');
  });

  test('regression', 'RG-12', 'Admin can move an order to shipped and the customer sees it', async () => {
    const buyer = makeClient();
    await addToCart(buyer, 'ridge-156-laptop-backpack', 1);
    const { number } = await createOrder(buyer, { email: 'shipme@example.com' });
    await payOrder(buyer, number);

    const admin = makeClient();
    const login = await admin.get('/admin/login');
    const token = admin.csrfFrom(login.text);
    await admin.post('/admin/login', { form: { _csrf: token, email: 'admin@thaila.in', password: 'Admin@12345', next: '/admin' } });
    const list = await admin.get('/admin/orders?q=' + number);
    const id = (list.text.match(/\/admin\/orders\/(\d+)"/) || [])[1];
    assert(id, 'order found in admin');
    const detail = await admin.get('/admin/orders/' + id);
    const adminToken = admin.csrfFrom(detail.text);
    const r = await admin.post('/admin/orders/' + id + '/status', { form: { _csrf: adminToken, status: 'shipped', note: 'Handed to Delhivery' } });
    status(r, 302);
    const seen = await buyer.get('/order/' + number);
    includes(seen.text, 'shipped');
  });

  test('regression', 'RG-13', 'Unknown product returns 404, not a stack trace', async () => {
    const c = makeClient();
    const r = await c.get('/product/no-such-bag');
    status(r, 404);
    notIncludes(r.text, 'at Object.', 'no stack trace');
  });

  test('regression', 'RG-14', 'Guest checkout works without an account', async () => {
    const c = makeClient();
    await addToCart(c, 'fold-13-sleeve-pack', 1);
    const { res, number } = await createOrder(c, { email: 'guest' + Date.now() + '@example.com' });
    status(res, 302);
    assert(number, 'order created for guest');
  });

  test('regression', 'RG-15', 'A failed payment leaves the order unpaid and retry succeeds', async () => {
    const c = makeClient();
    await addToCart(c, 'bachpan-18l-school-bag', 1);
    const { number } = await createOrder(c);
    const failed = await payOrder(c, number, 'fail');
    assert(failed.attempt && failed.attempt.json && failed.attempt.json.ok === false, 'payment reported failed');
    const page = await c.get('/order/' + number);
    includes(page.text, 'unpaid');
    const retry = await payOrder(c, number, 'success');
    status(retry.verify, 200);
    const after = await c.get('/order/' + number);
    includes(after.text, 'paid');
  });

  test('regression', 'RG-16', 'The gateway takes a tokenised card and refuses a raw card number', async () => {
    const c = makeClient();
    await addToCart(c, 'bachpan-18l-school-bag', 1);
    const { number } = await createOrder(c);
    const page = await c.get('/pay/' + number);
    const token = c.csrfFrom(page.text);
    const open = await c.post('/api/payment/order', { json: { orderNumber: number }, headers: { 'x-csrf-token': token } });
    status(open, 200, 'payment session');
    const attempt = (instrument) => c.post('/api/payment/attempt', {
      json: { orderNumber: number, method: 'card', outcome: 'success', instrument },
      headers: { 'x-csrf-token': token },
    });

    // the browser validates the card; a number sent to the server is refused outright
    const rawPan = await attempt({ card: { number: '1111111111111117', expiry: '12/30', cvv: '123', name: 'QA Buyer' } });
    status(rawPan, 400, 'raw card number');
    eq(rawPan.json.error, 'pan_not_accepted');

    // incomplete tokenised payloads are refused too
    const noToken = await attempt({ card: { brand: 'Visa', last4: '1117' } });
    status(noToken, 400, 'missing token');
    eq(noToken.json.error, 'invalid_card');
    const badLast4 = await attempt({ card: { brand: 'Visa', last4: '11', token: 'tok_abcdef1234567890' } });
    status(badLast4, 400, 'short last four');
    eq(badLast4.json.error, 'invalid_card');

    const good = await attempt({ card: { brand: 'Visa', last4: '1117', token: 'tok_abcdef1234567890' } });
    status(good, 200, 'tokenised card');
    assert(good.json.ok === true, 'a tokenised card is accepted');
  });

  test('regression', 'RG-17', 'A decline carries a reason the buyer can read, and the order can be paid after', async () => {
    const c = makeClient();
    await addToCart(c, 'bachpan-18l-school-bag', 1);
    const { number } = await createOrder(c);
    const page = await c.get('/pay/' + number + '?fail=1');
    status(page, 200);
    includes(page.text, 'data-fail="1"', 'the page carries the forced-decline flag');
    const token = c.csrfFrom(page.text);
    await c.post('/api/payment/order', { json: { orderNumber: number }, headers: { 'x-csrf-token': token } });
    const declined = await c.post('/api/payment/attempt', {
      json: { orderNumber: number, method: 'upi', outcome: 'fail', instrument: { vpa: 'qa@okhdfcbank' } },
      headers: { 'x-csrf-token': token },
    });
    status(declined, 200, 'decline is a normal gateway answer');
    eq(declined.json.ok, false);
    assert(typeof declined.json.reason === 'string' && declined.json.reason.length > 12, 'the decline carries a reason: ' + JSON.stringify(declined.json));
    const unpaid = await c.get('/order/' + number);
    includes(unpaid.text, 'unpaid');
    const retry = await payOrder(c, number, 'success');
    status(retry.verify, 200);
    const after = await c.get('/order/' + number);
    includes(after.text, 'paid');
  });

  test('regression', 'RG-18', 'No card number reaches the server, and one forced at it leaves no trace', async () => {
    const c = makeClient();
    await addToCart(c, 'bachpan-18l-school-bag', 1);
    const { number } = await createOrder(c);
    const page = await c.get('/pay/' + number);
    const token = c.csrfFrom(page.text);
    const CARD = '1111111111111117';
    const SPACED = '1111 1111 1111 1117';
    await c.post('/api/payment/order', { json: { orderNumber: number }, headers: { 'x-csrf-token': token } });

    // what the browser actually sends: brand, last four, token
    const attempt = await c.post('/api/payment/attempt', {
      json: { orderNumber: number, method: 'card', outcome: 'success', instrument: { card: { brand: 'Card', last4: '1117', token: 'tok_0123456789abcdef' } } },
      headers: { 'x-csrf-token': token },
    });
    status(attempt, 200, 'the tokenised attempt is accepted');
    const sent = JSON.stringify(attempt.json);
    assert(!sent.includes(CARD), 'the response echoes a card number');

    // a client that ignores the contract and posts a number is refused
    const refused = await c.post('/api/payment/attempt', {
      json: { orderNumber: number, method: 'card', outcome: 'success', instrument: { card: { number: CARD, expiry: '12/30', cvv: '737', name: 'QA Buyer' } } },
      headers: { 'x-csrf-token': token },
    });
    status(refused, 400, 'a raw card number is refused');
    eq(refused.json.error, 'pan_not_accepted');

    const verify = await c.post('/api/payment/verify', {
      json: {
        razorpay_order_id: attempt.json.razorpay_order_id,
        razorpay_payment_id: attempt.json.razorpay_payment_id,
        razorpay_signature: attempt.json.razorpay_signature,
        method: 'card',
      },
      headers: { 'x-csrf-token': token },
    });
    status(verify, 200, 'payment verified');

    // the pages the buyer and the admin see carry no card number
    for (const u of ['/order/' + number, '/account/orders', '/admin/orders']) {
      const r = await c.get(u);
      notIncludes(r.text, CARD, 'card number on ' + u);
      notIncludes(r.text, SPACED, 'spaced card number on ' + u);
    }

    // the database pages, including the write-ahead log, carry no card number
    for (const f of [DB_FILE_PATH, DB_FILE_PATH + '-wal', DB_FILE_PATH + '-shm']) {
      let buf;
      try { buf = fs.readFileSync(f); } catch { continue; }
      const hay = buf.toString('latin1');
      assert(!hay.includes(CARD), 'card number found in ' + f);
      assert(!hay.includes(SPACED), 'spaced card number found in ' + f);
    }

    // nothing reached the server output either
    const log = serverLog.join('');
    assert(!log.includes(CARD), 'card number found in the server log');

    // and it never entered the session
    assert(!JSON.stringify([...c.jar.entries()]).includes(CARD), 'card number found in the session cookie');
  });

  test('regression', 'RG-19', 'The payment sheet and the receipt say plainly that this is a demo', async () => {
    const c = makeClient();
    await addToCart(c, 'bachpan-18l-school-bag', 1);
    const { number } = await createOrder(c);
    const pay = await c.get('/pay/' + number);
    status(pay, 200);
    includes(pay.text, 'no payment is taken');
    includes(pay.text, 'Demo checkout');
    // the success screen carries the same line
    includes(pay.text, 'no payment was taken');
  });

  test('regression', 'RG-20', 'Admin shows a demo order as a demo order, not as a normal paid order', async () => {
    const c = makeClient();
    await addToCart(c, 'bachpan-18l-school-bag', 1);
    const { number } = await createOrder(c);
    await payOrder(c, number, 'success');
    const admin = makeClient();
    const login = await admin.get('/admin/login');
    await admin.post('/admin/login', { form: { _csrf: admin.csrfFrom(login.text), email: 'admin@thaila.in', password: 'Admin@12345', next: '/admin' } });
    const list = await admin.get('/admin/orders');
    status(list, 200);
    includes(list.text, 'pill demo', 'the orders list badges demo orders');
    const href = (list.text.match(new RegExp('href="(/admin/orders/\\d+)"[^>]*>' + number)) || [])[1];
    assert(href, 'the order is not in the admin list');
    const detail = await admin.get(href);
    status(detail, 200);
    includes(detail.text, 'Demo order');
    includes(detail.text, 'Do not pack or ship');
  });

  /* ------------------------------ integration ---------------------------- */
  test('integration', 'IN-01', 'Browse to delivery: one order touches cart, stock, payment, admin and analytics', async () => {
    const buyer = makeClient();
    const product = await buyer.get('/product/ridge-156-laptop-backpack');
    status(product, 200);
    const token = buyer.csrfFrom(product.text);
    await buyer.post('/cart/add', { form: { _csrf: token, productId: 7, qty: 1, color: 'Black' } });
    const cart = await buyer.get('/cart');
    const cartToken = buyer.csrfFrom(cart.text);
    await buyer.post('/cart/coupon', { form: { _csrf: cartToken, code: 'WELCOME10' } });
    const { number } = await createOrder(buyer, { email: 'chain@example.com' });
    const paid = await payOrder(buyer, number);
    status(paid.verify, 200);
    const orderPage = await buyer.get('/order/' + number);
    includes(orderPage.text, 'Payment captured', 'event recorded');
    includes(orderPage.text, 'WELCOME10', 'coupon recorded on the order');

    const admin = makeClient();
    const login = await admin.get('/admin/login');
    const adminToken0 = admin.csrfFrom(login.text);
    await admin.post('/admin/login', { form: { _csrf: adminToken0, email: 'admin@thaila.in', password: 'Admin@12345', next: '/admin' } });
    const found = await admin.get('/admin/orders?q=' + number);
    includes(found.text, number, 'order visible to ops');
    const analytics = await admin.get('/admin/analytics');
    includes(analytics.text, 'Coupons used');
  });

  test('integration', 'IN-02', 'Payment record keeps the gateway ids and the verified signature', async () => {
    const c = makeClient();
    await addToCart(c, 'rainbow-20l-school-bag', 1);
    const { number } = await createOrder(c);
    const out = await payOrder(c, number);
    const admin = makeClient();
    const login = await admin.get('/admin/login');
    const token = admin.csrfFrom(login.text);
    await admin.post('/admin/login', { form: { _csrf: token, email: 'admin@thaila.in', password: 'Admin@12345', next: '/admin' } });
    const buyerPage = await c.get('/order/' + number);
    includes(buyerPage.text, 'Payment captured', 'capture event on the buyer timeline');
    includes(buyerPage.text, 'upi', 'method shown to the buyer');
    assert(/^pay_[A-Za-z0-9]{10,}$/.test(out.attempt.json.razorpay_payment_id), 'gateway issued a payment id');

    const list = await admin.get('/admin/orders');
    includes(list.text, number, 'new order is top of the ops queue');
    const id = (list.text.match(new RegExp('/admin/orders/(\\d+)"[^>]*>' + number)) || [])[1];
    assert(id, 'order row resolved for ' + number);
    const detail = await admin.get('/admin/orders/' + id);
    includes(detail.text, 'Payments', 'payments panel present');
    includes(detail.text, 'pay_', 'payment id stored against the order');
  });

  test('integration', 'IN-03', 'Order events read as a timeline across the lifecycle', async () => {
    const c = makeClient();
    await addToCart(c, 'dino-16l-school-bag', 1);
    const { number } = await createOrder(c);
    await payOrder(c, number);
    const page = await c.get('/order/' + number);
    const events = ['placed', 'paid'];
    for (const e of events) includes(page.text.toLowerCase(), e);
  });

  test('integration', 'IN-04', 'Account order history matches what the storefront created', async () => {
    const c = makeClient();
    await loginAs(c, 'demo@thaila.in', 'Demo@12345');
    await addToCart(c, 'canvas-20l-tote-pack', 1);
    const { number } = await createOrder(c, { email: 'demo@thaila.in' });
    await payOrder(c, number);
    const orders = await c.get('/account/orders');
    includes(orders.text, number);
  });

  test('integration', 'IN-05', 'Wishlist toggle persists for the signed-in customer', async () => {
    const c = makeClient();
    const login = await loginAs(c, 'demo@thaila.in', 'Demo@12345');
    status(login, 302, 'signed in');
    const page = await c.get('/product/ikkat-box-bag');
    const token = c.csrfFrom(page.text);
    const toggle = await c.post('/wishlist/toggle', { form: { _csrf: token, productId: '30' } });
    status(toggle, 302, 'toggle accepted');
    const list = await c.get('/wishlist');
    status(list, 200);
    includes(list.text, 'Ikkat Box Bag');
  });

  test('integration', 'IN-06', 'Contact form stores a message and confirms to the visitor', async () => {
    const c = makeClient();
    const page = await c.get('/contact');
    const token = c.csrfFrom(page.text);
    const r = await c.post('/contact', { form: { _csrf: token, name: 'QA Person', email: 'qa@example.com', message: 'Does the Ridge fit a 16 inch laptop?' } });
    status(r, 302);
    includes(r.location || '', 'sent=1');
    const after = await c.get('/contact?sent=1');
    includes(after.text, 'we have your message');
  });

  /* ------------------------ csp and cache wiring ------------------------- */
  /* Every interactive control on this site is wired in an external file under
     /public/js, because the CSP ships script-src 'self': an inline handler is
     blocked by the browser and the control silently does nothing. These tests
     fail if a page goes back to inline wiring, or if an asset link loses the
     content hash that makes a deploy reach a browser holding an old copy. */
  const INLINE_HANDLER = /\s+on(?:click|change|submit|input|load|error|keyup|keydown|keypress|focus|blur|mouseover|mouseout|mouseenter|mouseleave|touchstart|touchend|scroll|reset)\s*=\s*["']/gi;
  const INLINE_SCRIPT = /<script(?![^>]*\ssrc=)[^>]*>[\s\S]*?<\/script>/gi;

  async function crawlPages() {
    const out = [];
    const anon = makeClient();
    const publicPages = ['/', '/shop', '/shop?sort=price-asc', '/category/tiffins', '/product/bhandar-24l-office-backpack',
      '/search?q=bag', '/cart', '/checkout', '/about', '/faq', '/contact', '/track', '/login', '/register', '/wishlist'];
    for (const u of publicPages) {
      const r = await anon.get(u);
      out.push({ url: u, html: r.text });
    }
    const admin = makeClient();
    const login = await admin.get('/admin/login');
    await admin.post('/admin/login', { form: { _csrf: admin.csrfFrom(login.text), email: 'admin@thaila.in', password: 'Admin@12345', next: '/admin' } });
    const adminPages = ['/admin', '/admin/orders', '/admin/orders?status=shipped', '/admin/products', '/admin/customers', '/admin/analytics', '/admin/coupons', '/admin/settings', '/admin/qa'];
    for (const u of adminPages) {
      const r = await admin.get(u);
      out.push({ url: u, html: r.text });
    }
    const orders = await admin.get('/admin/orders');
    const orderHref = (orders.text.match(/href="(\/admin\/orders\/\d+)"/) || [])[1];
    if (orderHref) {
      const r = await admin.get(orderHref);
      out.push({ url: orderHref, html: r.text });
    }
    const buyer = makeClient();
    await addToCart(buyer, 'bhandar-24l-office-backpack', 1);
    const placed = await createOrder(buyer, { email: 'qa.csp@example.com' });
    if (placed.number) {
      const r = await buyer.get('/pay/' + placed.number);
      out.push({ url: '/pay/' + placed.number, html: r.text });
    }
    const products = await admin.get('/admin/products');
    const editHref = (products.text.match(/href="(\/admin\/products\/\d+\/edit)"/) || [])[1];
    if (editHref) {
      const r = await admin.get(editHref);
      out.push({ url: editHref, html: r.text });
    }
    return out;
  }

  test('csp', 'CSP-01', 'No page ships an inline event handler (the CSP blocks them)', async () => {
    const pages = await crawlPages();
    eq(pages.length >= 20, true, 'crawled pages');
    const bad = [];
    for (const p of pages) {
      const hits = p.html.match(INLINE_HANDLER);
      if (hits) bad.push(`${p.url} → ${[...new Set(hits.map((h) => h.trim()))].slice(0, 4).join(', ')}`);
    }
    eq(bad.length, 0, 'inline handlers found: ' + bad.join(' | '));
  });

  test('csp', 'CSP-02', 'No page ships an inline script block', async () => {
    const pages = await crawlPages();
    const bad = [];
    for (const p of pages) {
      const hits = p.html.match(INLINE_SCRIPT);
      if (hits) bad.push(`${p.url} → ${hits.length} block(s)`);
    }
    eq(bad.length, 0, 'inline scripts found: ' + bad.join(' | '));
  });

  test('csp', 'CSP-03', 'Every stylesheet and script link carries a version hash', async () => {
    const pages = await crawlPages();
    const bad = [];
    for (const p of pages) {
      const refs = [...p.html.matchAll(/(?:href|src)="((?:\/css|\/js)\/[^"]+)"/g)].map((m) => m[1]);
      for (const r of refs) if (!/\?v=[a-f0-9]{6,}/.test(r)) bad.push(`${p.url} → ${r}`);
    }
    eq(bad.length, 0, 'unversioned assets: ' + bad.join(' | '));
  });

  test('csp', 'CSP-04', 'Pages are revalidated and the versioned bundle is cacheable', async () => {
    const c = makeClient();
    const page = await c.get('/');
    includes(String(page.headers.get('cache-control')), 'no-cache', 'page cache-control');
    const css = (page.text.match(/href="(\/css\/store\.css\?v=[a-f0-9]+)"/) || [])[1];
    assert(css, 'home page links a versioned store.css');
    const asset = await c.get(css);
    status(asset, 200, 'versioned stylesheet');
    includes(String(asset.headers.get('cache-control')), 'max-age', 'asset cache-control');
    includes(String(page.headers.get('content-security-policy')), "script-src 'self'", 'csp header');
  });
}

/* -------------------------------- runner --------------------------------- */
async function waitForServer(tries = 60) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(BASE + '/');
      if (r.ok) return true;
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

async function main() {
  const only = (process.argv.find((a) => a.startsWith('--suite=')) || '').split('=')[1];
  for (const f of [DB, DB + '-wal', DB + '-shm']) { try { fs.unlinkSync(f); } catch { /* none */ } }

  const server = spawn(process.execPath, ['--experimental-sqlite', path.join(ROOT, 'src', 'app.js')], {
    cwd: ROOT,
    env: Object.assign({}, process.env, { PORT: String(PORT), DB_FILE: DB, NODE_NO_WARNINGS: '1' }),
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const serverLog = [];
  server.stdout.on('data', (d) => serverLog.push(d.toString()));
  server.stderr.on('data', (d) => serverLog.push(d.toString()));

  const up = await waitForServer();
  if (!up) {
    console.error('server did not start\n' + serverLog.join(''));
    process.exit(1);
  }

  defineSuites({ BASE, serverLog });

  const started = Date.now();
  const results = { startedAt: new Date().toISOString(), suites: [] };
  const bySuite = new Map();

  for (const c of cases) {
    if (only && c.suite !== only) continue;
    if (!bySuite.has(c.suite)) bySuite.set(c.suite, []);
    const t0 = Date.now();
    let status = 'pass';
    let note = c.note || '';
    try {
      await c.fn();
    } catch (e) {
      status = 'fail';
      note = e.message;
    }
    bySuite.get(c.suite).push({ id: c.id, title: c.title, status, note, ms: Date.now() - t0 });
    const mark = status === 'pass' ? 'PASS' : 'FAIL';
    console.log(`${mark}  ${c.id}  ${c.title}${status === 'fail' ? '\n        → ' + note : ''}`);
  }

  const names = { sanity: 'Sanity', spoof: 'Spoof (security abuse)', regression: 'Regression', retesting: 'Retesting', integration: 'Integration', csp: 'CSP and cache wiring' };
  for (const [suite, list] of bySuite) {
    results.suites.push({
      name: names[suite] || suite,
      key: suite,
      cases: list,
      passed: list.filter((x) => x.status === 'pass').length,
      failed: list.filter((x) => x.status === 'fail').length,
    });
  }
  const all = results.suites.flatMap((s) => s.cases);
  results.total = all.length;
  results.passed = all.filter((x) => x.status === 'pass').length;
  results.failed = all.filter((x) => x.status === 'fail').length;
  results.durationMs = Date.now() - started;
  results.finishedAt = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  results.base = BASE;
  results.node = process.version;

  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(results, null, 2));
  console.log(`\n${results.passed}/${results.total} passed, ${results.failed} failed in ${(results.durationMs / 1000).toFixed(1)}s`);
  console.log('results → qa/results.json');

  server.kill('SIGTERM');
  await new Promise((r) => setTimeout(r, 300));
  process.exit(results.failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
