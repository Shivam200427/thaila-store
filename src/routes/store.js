'use strict';
const crypto = require('crypto');
const { hashPassword, verifyPassword } = require('../db');

module.exports = function mount(app, ctx) {
  const { db, q, page, getCart, commitSession, rateLimit, pay, nowIso } = ctx;

  const PRICE_BANDS = {
    'under-1000': [0, 999],
    '1000-1999': [1000, 1999],
    '2000-2999': [2000, 2999],
    '3000-plus': [3000, 999999],
  };
  const SORTS = {
    featured: 'p.featured DESC, p.id ASC',
    'price-asc': 'p.price ASC',
    'price-desc': 'p.price DESC',
    rating: 'p.rating DESC',
    newest: 'p.created_at DESC',
  };

  function currentUser(req) {
    return req.session.userId ? db.prepare('SELECT * FROM users WHERE id=?').get(req.session.userId) : null;
  }
  function requireUser(req, res) {
    if (!currentUser(req)) {
      res.redirect('/login?next=' + encodeURIComponent(req.originalUrl));
      return null;
    }
    return currentUser(req);
  }

  /* --------------------------------- home -------------------------------- */
  app.get('/', (req, res) => {
    const cats = q.categories();
    const featured = q.products('AND p.featured=1').slice(0, 8);
    const newest = db.prepare(`SELECT p.*, (SELECT path FROM product_images WHERE product_id=p.id ORDER BY position LIMIT 1) AS image
      FROM products p JOIN (SELECT category_id, MAX(created_at) AS m FROM products WHERE active=1 GROUP BY category_id) t
        ON t.category_id = p.category_id AND t.m = p.created_at
      WHERE p.active=1 ORDER BY p.created_at DESC LIMIT 4`).all();
    const bestsellers = db.prepare(`SELECT p.*, (SELECT path FROM product_images WHERE product_id=p.id ORDER BY position LIMIT 1) AS image
      FROM products p JOIN (SELECT category_id, MAX(review_count) AS m FROM products WHERE active=1 GROUP BY category_id) t
        ON t.category_id = p.category_id AND t.m = p.review_count
      WHERE p.active=1 ORDER BY p.review_count DESC LIMIT 8`).all();
    const desk = q.products("AND c.slug IN ('tiffins','water-bottles')").slice(0, 4);
    const reviews = db.prepare(`SELECT r.*, p.name AS product_name, p.slug AS product_slug FROM reviews r
      JOIN products p ON p.id=r.product_id WHERE r.rating>=4 ORDER BY r.id DESC LIMIT 3`).all();
    page(res, 'pages/home', { title: 'Thaila — bags, purses and dabbas made in Indirapuram', cats, featured, newest, bestsellers, desk, reviews });
  });

  /* --------------------------------- shop -------------------------------- */
  function listProducts(req) {
    const { cat, band, color, sort, q: term, page: pg, group } = req.query;
    const where = [];
    const params = [];
    let category = null;
    const GROUPS = {
      backpacks: ['office-backpacks', 'school-backpacks', 'laptop-backpacks', 'student-backpacks'],
      purses: ['ladies-purses', 'mens-purses'],
      kitchen: ['tiffins', 'water-bottles'],
    };
    if (group && GROUPS[group]) {
      where.push(`AND c.slug IN (${GROUPS[group].map(() => '?').join(',')})`);
      GROUPS[group].forEach((s) => params.push(s));
    }
    if (cat && cat !== 'all') {
      category = q.category(String(cat));
      if (category) { where.push('AND p.category_id=?'); params.push(category.id); }
    }
    if (band && PRICE_BANDS[band]) {
      where.push('AND p.price BETWEEN ? AND ?');
      params.push(PRICE_BANDS[band][0], PRICE_BANDS[band][1]);
    }
    if (color) { where.push('AND p.colors LIKE ?'); params.push(`%${String(color).slice(0, 20)}%`); }
    if (term) {
      where.push('AND (p.name LIKE ? OR p.subtitle LIKE ? OR p.description LIKE ? OR c.name LIKE ?)');
      const t = `%${String(term).slice(0, 60)}%`;
      params.push(t, t, t, t);
    }
    const orderBy = SORTS[sort] || SORTS.featured;
    const rows = db.prepare(`SELECT p.*, c.slug AS cat_slug, c.name AS cat_name,
        (SELECT path FROM product_images WHERE product_id=p.id ORDER BY position LIMIT 1) AS image
        FROM products p JOIN categories c ON c.id=p.category_id
        WHERE p.active=1 ${where.join(' ')} ORDER BY ${orderBy}`).all(...params);
    const perPage = 12;
    const pageNo = Math.max(1, parseInt(pg, 10) || 1);
    const total = rows.length;
    const items = rows.slice((pageNo - 1) * perPage, pageNo * perPage);
    return { items, total, pageNo, pages: Math.max(1, Math.ceil(total / perPage)), category, where, params };
  }

  app.get('/shop', (req, res) => {
    const data = listProducts(req);
    page(res, 'pages/shop', {
      title: 'Shop all — Thaila',
      cats: q.categories(),
      ...data,
      heading: data.category ? data.category.name : 'Everything we make',
      blurb: data.category ? data.category.blurb : 'Eight categories, forty-eight products, all made in our Indirapuram workshop or by the two units we work with.',
    });
  });

  app.get('/category/:slug', (req, res) => {
    const c = q.category(req.params.slug);
    if (!c) return res.status(404).render('pages/404', Object.assign({}, res.locals, { title: 'Not found' }));
    req.query.cat = c.slug;
    const data = listProducts(req);
    page(res, 'pages/shop', {
      title: `${c.name} — Thaila`,
      cats: q.categories(),
      ...data,
      heading: c.name,
      blurb: c.blurb,
    });
  });

  app.get('/search', (req, res) => {
    const term = String(req.query.q || '').trim();
    if (!term) return res.redirect('/shop');
    req.query.cat = 'all';
    const data = listProducts(req);
    page(res, 'pages/shop', {
      title: `Search: ${term} — Thaila`,
      cats: q.categories(),
      ...data,
      heading: `Results for “${term}”`,
      blurb: data.total === 0 ? 'Nothing matched that. Try “backpack”, “wallet”, “tiffin” or “bottle”.' : `${data.total} product${data.total === 1 ? '' : 's'} found.`,
    });
  });

  /* ------------------------------- product ------------------------------- */
  app.get('/product/:slug', (req, res) => {
    const p = q.product(req.params.slug);
    if (!p) {
      res.status(404);
      return page(res, 'pages/404', { title: 'Product not found' });
    }
    const images = q.images(p.id);
    const reviews = db.prepare('SELECT * FROM reviews WHERE product_id=? AND status=? ORDER BY id DESC').all(p.id, 'published');
    const breakdown = [5, 4, 3, 2, 1].map((star) => ({
      star,
      count: reviews.filter((r) => r.rating === star).length,
    }));
    const related = db.prepare(`SELECT p.*, (SELECT path FROM product_images WHERE product_id=p.id ORDER BY position LIMIT 1) AS image
      FROM products p WHERE p.category_id=? AND p.id<>? AND p.active=1 LIMIT 4`).all(p.category_id, p.id);
    page(res, 'pages/product', {
      bodyClass: 'has-buy-bar',
      title: `${p.name} — ${p.subtitle} | Thaila`,
      p,
      images,
      reviews,
      breakdown,
      related,
      colors: JSON.parse(p.colors || '[]'),
      specs: JSON.parse(p.specs || '[]'),
    });
  });

  app.post('/product/:slug/review', (req, res) => {
    const p = q.product(req.params.slug);
    if (!p) return res.status(404).send('No such product');
    const user = currentUser(req);
    const rating = Math.max(1, Math.min(5, parseInt(req.body.rating, 10) || 5));
    const body = String(req.body.body || '').trim().slice(0, 600);
    const name = user ? user.name : String(req.body.name || 'Customer').trim().slice(0, 60);
    if (body.length < 8) return res.redirect(`/product/${p.slug}#reviews`);
    db.prepare('INSERT INTO reviews (product_id,user_id,name,rating,body,status,created_at) VALUES (?,?,?,?,?,?,?)')
      .run(p.id, user ? user.id : null, name, rating, body, 'published', nowIso());
    db.prepare('UPDATE products SET review_count=review_count+1 WHERE id=?').run(p.id);
    res.redirect(`/product/${p.slug}#reviews`);
  });

  /* --------------------------------- cart -------------------------------- */
  app.get('/cart', (req, res) => {
    const cart = getCart(req);
    commitSession(req);
    page(res, 'pages/cart', { title: 'Your bag — Thaila', cart, recommended: q.products('AND p.featured=1').slice(0, 4) });
  });

  app.post('/cart/add', (req, res) => {
    const productId = parseInt(req.body.productId, 10);
    const p = db.prepare('SELECT * FROM products WHERE id=? AND active=1').get(productId);
    if (!p) return res.redirect('/cart');
    const qty = Math.max(1, Math.min(10, parseInt(req.body.qty, 10) || 1));
    const color = req.body.color ? String(req.body.color).slice(0, 30) : null;
    const items = req.session.cart.items;
    const existing = items.find((i) => i.productId === p.id && i.color === color);
    if (existing) existing.qty = Math.min(10, existing.qty + qty);
    else items.push({ productId: p.id, qty, color });
    // price is never taken from the request: it is read back from the product row
    commitSession(req);
    if (req.body.ajax) return res.json({ ok: true, cartCount: items.reduce((n, i) => n + i.qty, 0) });
    if (req.body.next === 'checkout') return res.redirect('/checkout');
    res.redirect(req.body.next === 'cart' ? '/cart' : `/cart?added=${p.id}`);
  });

  app.post('/cart/update', (req, res) => {
    const productId = parseInt(req.body.productId, 10);
    const qty = parseInt(req.body.qty, 10);
    const items = req.session.cart.items;
    const it = items.find((i) => i.productId === productId);
    if (it) {
      if (!Number.isFinite(qty) || qty <= 0) {
        req.session.cart.items = items.filter((i) => i !== it);
      } else {
        it.qty = Math.min(10, qty);
      }
    }
    commitSession(req);
    res.redirect('/cart');
  });

  app.post('/cart/remove', (req, res) => {
    const productId = parseInt(req.body.productId, 10);
    req.session.cart.items = req.session.cart.items.filter((i) => i.productId !== productId);
    commitSession(req);
    res.redirect('/cart');
  });

  app.post('/cart/coupon', (req, res) => {
    const code = String(req.body.code || '').trim().toUpperCase().slice(0, 24);
    const cart = getCart(req);
    const c = db.prepare('SELECT * FROM coupons WHERE code=? AND active=1').get(code);
    let error = null;
    if (!c) error = 'That code is not valid.';
    else if (c.expires_at && new Date(c.expires_at) < new Date()) error = 'That code has expired.';
    else if (cart.subtotal < (c.min_cart || 0)) error = `That code needs a cart of ${'₹'}${c.min_cart} or more.`;
    else if (c.used_count >= c.usage_limit) error = 'That code has been used up.';
    if (!error) {
      req.session.cart.coupon = code;
      db.prepare('UPDATE coupons SET used_count=used_count+1 WHERE code=?').run(code);
    }
    commitSession(req);
    res.redirect('/cart' + (error ? `?coupon_error=${encodeURIComponent(error)}` : '?coupon=1'));
  });

  app.post('/cart/coupon/remove', (req, res) => {
    req.session.cart.coupon = null;
    commitSession(req);
    res.redirect('/cart');
  });

  /* ------------------------------- checkout ------------------------------ */
  function validateAddress(b) {
    const errors = [];
    const v = {
      name: String(b.name || '').trim(),
      email: String(b.email || '').trim().toLowerCase(),
      phone: String(b.phone || '').replace(/[^\d+ ]/g, '').trim(),
      line1: String(b.line1 || '').trim(),
      line2: String(b.line2 || '').trim(),
      city: String(b.city || '').trim(),
      state: String(b.state || '').trim(),
      pincode: String(b.pincode || '').replace(/\D/g, ''),
      notes: String(b.notes || '').trim().slice(0, 300),
    };
    if (v.name.length < 2 || v.name.length > 70) errors.push('Enter the name the courier should look for.');
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v.email)) errors.push('Enter a valid email address.');
    if (v.phone.replace(/\D/g, '').length < 10) errors.push('Enter a 10-digit mobile number.');
    if (v.line1.length < 5) errors.push('Enter the street address.');
    if (v.city.length < 2) errors.push('Enter the city.');
    if (v.state.length < 2) errors.push('Enter the state.');
    if (!/^\d{6}$/.test(v.pincode)) errors.push('Enter a 6-digit PIN code.');
    return { v, errors };
  }

  app.get('/checkout', (req, res) => {
    const cart = getCart(req);
    commitSession(req);
    if (!cart.items.length) return res.redirect('/cart');
    const user = currentUser(req);
    const addr = user ? db.prepare('SELECT * FROM addresses WHERE user_id=? ORDER BY is_default DESC LIMIT 1').get(user.id) : null;
    page(res, 'pages/checkout', { title: 'Checkout — Thaila', cart, user, addr });
  });

  app.post('/checkout', (req, res) => {
    const cart = getCart(req);
    if (!cart.items.length) return res.redirect('/cart');
    const { v, errors } = validateAddress(req.body);
    if (errors.length) {
      commitSession(req);
      return page(res, 'pages/checkout', { title: 'Checkout — Thaila', cart, user: currentUser(req), addr: v, errors });
    }
    const user = currentUser(req);
    const number = 'THL-' + String(24100 + Math.floor(Math.random() * 80000)).padStart(5, '0') + '-' + crypto.randomBytes(2).toString('hex').toUpperCase();
    const now = nowIso();
    const res1 = db.prepare(`INSERT INTO orders (number,user_id,email,name,phone,line1,line2,city,state,pincode,subtotal,discount,shipping,total,status,payment_status,coupon_code,notes,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      number, user ? user.id : null, v.email, v.name, v.phone, v.line1, v.line2, v.city, v.state, v.pincode,
      cart.subtotal, cart.discount, cart.shipping, cart.total, 'pending', 'unpaid',
      cart.coupon ? cart.coupon.code : null, v.notes || null, now, now
    );
    const orderId = Number(res1.lastInsertRowid);
    const insItem = db.prepare('INSERT INTO order_items (order_id,product_id,name,variant,unit_price,qty,line_total,image) VALUES (?,?,?,?,?,?,?,?)');
    for (const it of cart.items) insItem.run(orderId, it.productId, it.name, it.color, it.price, it.qty, it.lineTotal, it.image);
    db.prepare('INSERT INTO order_events (order_id,status,note,actor,at) VALUES (?,?,?,?,?)').run(orderId, 'placed', 'Order created, awaiting payment', 'storefront', now);
    if (!req.session.orders) req.session.orders = [];
    req.session.orders.push(number);
    commitSession(req);
    res.redirect('/pay/' + number);
  });

  function findOrder(number) {
    return db.prepare('SELECT * FROM orders WHERE number=?').get(number);
  }
  function canView(req, order) {
    if (!order) return false;
    if ((req.session.orders || []).includes(order.number)) return true;
    const u = currentUser(req);
    return !!(u && order.user_id === u.id);
  }

  /* -------------------------------- payment ------------------------------ */
  app.get('/pay/:number', (req, res) => {
    const order = findOrder(req.params.number);
    if (!canView(req, order)) { res.status(404); return page(res, 'pages/404', { title: 'Order not found' }); }
    if (order.payment_status === 'paid') return res.redirect('/order/' + order.number);
    const items = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id);
    page(res, 'pages/pay', {
      title: 'Payment — Thaila',
      order, items, keyId: pay.KEY_ID, mode: pay.MODE,
      bodyCls: 'is-pay', pageCss: '/css/pay.css', pageJs: '/js/pay.js',
      // testing hook: /pay/<number>?fail=1 declines the next attempt
      simulateFailure: String(req.query.fail || '') === '1',
    });
  });

  // Step 1: create the Razorpay order server-side, with the amount read from the DB.
  app.post('/api/payment/order', (req, res) => {
    const order = findOrder(String(req.body.orderNumber || ''));
    if (!canView(req, order)) return res.status(404).json({ error: 'order_not_found' });
    if (order.payment_status === 'paid') return res.status(409).json({ error: 'already_paid' });
    const rzp = pay.createOrder({ amountRupees: order.total, receipt: order.number, notes: { order: order.number } });
    db.prepare('INSERT INTO payments (order_id,provider,provider_order_id,amount,status,created_at) VALUES (?,?,?,?,?,?)')
      .run(order.id, 'razorpay', rzp.id, order.total, 'created', nowIso());
    res.json({ key_id: pay.KEY_ID, razorpay_order_id: rzp.id, amount: rzp.amount, currency: 'INR', order_number: order.number, name: 'Thaila', email: order.email, contact: order.phone });
  });

  // Step 2: the checkout hands back a payment id and signature; the server verifies it.
  app.post('/api/payment/verify', (req, res) => {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    const payment = db.prepare('SELECT * FROM payments WHERE provider_order_id=?').get(String(razorpay_order_id || ''));
    if (!payment) return res.status(400).json({ ok: false, error: 'unknown_order' });
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(payment.order_id);
    if (!canView(req, order)) return res.status(403).json({ ok: false, error: 'forbidden' });
    if (order.payment_status === 'paid') {
      return res.json({ ok: true, already: true, redirect: '/order/' + order.number });
    }
    const valid = pay.verifySignature({ orderId: payment.provider_order_id, paymentId: razorpay_payment_id, signature: razorpay_signature });
    if (!valid) {
      db.prepare('UPDATE payments SET status=?, raw=? WHERE id=?').run('signature_mismatch', JSON.stringify({ razorpay_payment_id }), payment.id);
      return res.status(400).json({ ok: false, error: 'signature_mismatch' });
    }
    // amount check: the payment must match the order total recorded at checkout
    const paidAmount = db.prepare('SELECT amount FROM payments WHERE id=?').get(payment.id).amount;
    if (Number(paidAmount) !== Number(order.total)) return res.status(400).json({ ok: false, error: 'amount_mismatch' });

    const now = nowIso();
    db.exec('BEGIN');
    try {
      for (const it of db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id)) {
        const p = db.prepare('SELECT stock FROM products WHERE id=?').get(it.product_id);
        if (!p || p.stock < it.qty) {
          db.exec('ROLLBACK');
          db.prepare('UPDATE orders SET status=?, updated_at=? WHERE id=?').run('on_hold', now, order.id);
          db.prepare('INSERT INTO order_events (order_id,status,note,actor,at) VALUES (?,?,?,?,?)')
            .run(order.id, 'on_hold', 'Paid, but stock ran out. Ops to call the customer.', 'system', now);
          db.prepare('UPDATE payments SET status=?, provider_payment_id=?, signature=?, method=? WHERE id=?')
            .run('captured', razorpay_payment_id, razorpay_signature, String(req.body.method || 'upi'), payment.id);
          db.prepare('UPDATE orders SET payment_status=?, payment_method=?, updated_at=? WHERE id=?')
            .run('paid', String(req.body.method || 'upi'), now, order.id);
          return res.json({ ok: true, redirect: '/order/' + order.number, warning: 'stock' });
        }
        db.prepare('UPDATE products SET stock=stock-? WHERE id=?').run(it.qty, it.product_id);
      }
      db.prepare('UPDATE payments SET status=?, provider_payment_id=?, signature=?, method=?, raw=? WHERE id=?')
        .run('captured', razorpay_payment_id, razorpay_signature, String(req.body.method || 'upi'), JSON.stringify({ verified: true }), payment.id);
      db.prepare('UPDATE orders SET payment_status=?, payment_method=?, status=?, updated_at=? WHERE id=?')
        .run('paid', String(req.body.method || 'upi'), 'processing', now, order.id);
      db.prepare('INSERT INTO order_events (order_id,status,note,actor,at) VALUES (?,?,?,?,?)')
        .run(order.id, 'paid', `Payment captured (${String(req.body.method || 'upi')})`, 'razorpay', now);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    req.session.cart = { items: [], coupon: null };
    commitSession(req);
    res.json({ ok: true, redirect: '/order/' + order.number });
  });

  // Test-mode helper: creates a payment attempt the way the gateway would.
  app.post('/api/payment/attempt', (req, res) => {
    const order = findOrder(String(req.body.orderNumber || ''));
    if (!canView(req, order)) return res.status(404).json({ error: 'order_not_found' });
    const method = ['upi', 'card', 'netbanking', 'wallet'].indexOf(String(req.body.method)) >= 0 ? String(req.body.method) : 'upi';
    // the gateway checks the instrument before it reaches the bank
    const check = pay.validateInstrument(method, req.body.instrument);
    if (!check.ok) return res.status(400).json({ ok: false, error: check.code, reason: check.reason });
    const payment = db.prepare('SELECT * FROM payments WHERE order_id=? AND status=? ORDER BY id DESC LIMIT 1').get(order.id, 'created');
    if (!payment) return res.status(400).json({ error: 'no_open_order' });
    const outcome = req.body.outcome === 'fail' ? 'failed' : 'captured';
    const rzpPayment = pay.createPayment({ orderId: payment.provider_order_id, amount: payment.amount * 100, method, status: outcome });
    if (outcome === 'failed') {
      db.prepare('INSERT INTO payments (order_id,provider,provider_order_id,provider_payment_id,amount,status,method,created_at) VALUES (?,?,?,?,?,?,?,?)')
        .run(order.id, 'razorpay', payment.provider_order_id, rzpPayment.id, order.total, 'failed', method, nowIso());
      return res.json({ ok: false, error: 'payment_failed', reason: pay.declineReason(method), razorpay_payment_id: rzpPayment.id });
    }
    const signature = pay.signatureFor(payment.provider_order_id, rzpPayment.id);
    res.json({
      ok: true,
      razorpay_order_id: payment.provider_order_id,
      razorpay_payment_id: rzpPayment.id,
      razorpay_signature: signature,
      method: method,
    });
  });

  /* --------------------------------- order ------------------------------- */
  app.get('/order/:number', (req, res) => {
    const order = findOrder(req.params.number);
    if (!canView(req, order)) { res.status(404); return page(res, 'pages/404', { title: 'Order not found' }); }
    const items = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id);
    const events = db.prepare('SELECT * FROM order_events WHERE order_id=? ORDER BY id').all(order.id);
    const justPaid = req.query.paid === '1';
    page(res, 'pages/order', { title: `Order ${order.number} — Thaila`, order, items, events, justPaid });
  });

  app.get('/track', (req, res) => {
    let result = null;
    let error = null;
    if (req.query.number || req.query.email) {
      const order = findOrder(String(req.query.number || '').trim());
      const email = String(req.query.email || '').trim().toLowerCase();
      if (order && order.email.toLowerCase() === email) {
        result = { order, items: db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id), events: db.prepare('SELECT * FROM order_events WHERE order_id=? ORDER BY id').all(order.id) };
      } else {
        error = 'No order matches that number and email.';
      }
    }
    page(res, 'pages/track', { title: 'Track an order — Thaila', result, error });
  });

  /* -------------------------------- account ------------------------------ */
  app.get('/login', (req, res) => {
    if (currentUser(req)) return res.redirect('/account');
    page(res, 'pages/login', { title: 'Sign in — Thaila', error: null, next: req.query.next || '/account' });
  });

  app.post('/login', rateLimit([
    { key: (r) => 'login:' + r.ip + ':' + String(r.body.email || '').toLowerCase(), limit: 12, windowMs: 10 * 60 * 1000 },
    { key: (r) => 'login-ip:' + r.ip, limit: 60, windowMs: 10 * 60 * 1000 },
  ]), (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    if (!user || !verifyPassword(req.body.password, user.password_hash)) {
      res.status(401);
      return page(res, 'pages/login', { title: 'Sign in — Thaila', error: 'Email or password is incorrect.', next: req.body.next || '/account' });
    }
    req.session.userId = user.id;
    commitSession(req);
    const target = String(req.body.next || '/account');
    res.redirect(target.startsWith('/') && !target.startsWith('//') ? target : '/account');
  });

  app.get('/register', (req, res) => {
    if (currentUser(req)) return res.redirect('/account');
    page(res, 'pages/register', { title: 'Create an account — Thaila', error: null });
  });

  app.post('/register', rateLimit({ key: (r) => 'reg:' + (r.headers['x-forwarded-for'] || r.ip), limit: 6, windowMs: 10 * 60 * 1000 }), (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const name = String(req.body.name || '').trim();
    const password = String(req.body.password || '');
    const errors = [];
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email)) errors.push('Enter a valid email address.');
    if (name.length < 2) errors.push('Enter your name.');
    if (password.length < 8) errors.push('Use at least 8 characters for the password.');
    if (errors.length) { res.status(400); return page(res, 'pages/register', { title: 'Create an account — Thaila', error: errors.join(' ') }); }
    const exists = db.prepare('SELECT id FROM users WHERE email=?').get(email);
    if (exists) { res.status(409); return page(res, 'pages/register', { title: 'Create an account — Thaila', error: 'That email already has an account. Sign in instead.' }); }
    // role and id are never taken from the request body
    const r = db.prepare('INSERT INTO users (email,name,phone,password_hash,created_at) VALUES (?,?,?,?,?)')
      .run(email, name.slice(0, 70), String(req.body.phone || '').slice(0, 20) || null, hashPassword(password), nowIso());
    req.session.userId = Number(r.lastInsertRowid);
    commitSession(req);
    res.redirect('/account');
  });

  app.post('/logout', (req, res) => {
    req.session.userId = null;
    commitSession(req);
    res.redirect('/');
  });

  app.get('/account', (req, res) => {
    const user = requireUser(req, res);
    if (!user) return;
    const orders = db.prepare('SELECT * FROM orders WHERE user_id=? OR email=? ORDER BY created_at DESC').all(user.id, user.email);
    const addresses = db.prepare('SELECT * FROM addresses WHERE user_id=?').all(user.id);
    const wishlist = db.prepare(`SELECT p.*, (SELECT path FROM product_images WHERE product_id=p.id ORDER BY position LIMIT 1) AS image
      FROM wishlist w JOIN products p ON p.id=w.product_id WHERE w.user_id=?`).all(user.id);
    page(res, 'pages/account', { title: 'Your account — Thaila', user, orders, addresses, wishlist });
  });

  app.post('/account/profile', (req, res) => {
    const user = requireUser(req, res);
    if (!user) return;
    const name = String(req.body.name || '').trim().slice(0, 70);
    const phone = String(req.body.phone || '').trim().slice(0, 20);
    if (name.length >= 2) db.prepare('UPDATE users SET name=?, phone=? WHERE id=?').run(name, phone, user.id);
    res.redirect('/account?saved=1');
  });

  app.post('/account/address', (req, res) => {
    const user = requireUser(req, res);
    if (!user) return;
    const b = req.body;
    db.prepare('INSERT INTO addresses (user_id,label,name,phone,line1,line2,city,state,pincode,is_default) VALUES (?,?,?,?,?,?,?,?,?,0)')
      .run(user.id, String(b.label || 'Home').slice(0, 20), String(b.name || '').slice(0, 70), String(b.phone || '').slice(0, 20),
        String(b.line1 || '').slice(0, 120), String(b.line2 || '').slice(0, 120), String(b.city || '').slice(0, 60),
        String(b.state || '').slice(0, 60), String(b.pincode || '').slice(0, 10));
    res.redirect('/account#addresses');
  });

  app.get('/account/orders', (req, res) => {
    const user = requireUser(req, res);
    if (!user) return;
    const orders = db.prepare('SELECT * FROM orders WHERE user_id=? OR email=? ORDER BY created_at DESC').all(user.id, user.email);
    page(res, 'pages/account-orders', { title: 'Your orders — Thaila', user, orders });
  });

  app.get('/wishlist', (req, res) => {
    const user = currentUser(req);
    if (!user) return res.redirect('/login?next=/wishlist');
    const items = db.prepare(`SELECT p.*, (SELECT path FROM product_images WHERE product_id=p.id ORDER BY position LIMIT 1) AS image
      FROM wishlist w JOIN products p ON p.id=w.product_id WHERE w.user_id=?`).all(user.id);
    page(res, 'pages/wishlist', { title: 'Saved items — Thaila', items });
  });

  app.post('/wishlist/toggle', (req, res) => {
    const user = currentUser(req);
    if (!user) return res.redirect('/login?next=/wishlist');
    const pid = parseInt(req.body.productId, 10);
    const has = db.prepare('SELECT 1 FROM wishlist WHERE user_id=? AND product_id=?').get(user.id, pid);
    if (has) db.prepare('DELETE FROM wishlist WHERE user_id=? AND product_id=?').run(user.id, pid);
    else db.prepare('INSERT INTO wishlist (user_id,product_id,created_at) VALUES (?,?,?)').run(user.id, pid, nowIso());
    res.redirect(req.body.next || '/wishlist');
  });

  /* ------------------------------ static pages --------------------------- */
  app.get('/about', (req, res) => page(res, 'pages/about', { title: 'About Thaila' }));
  app.get('/faq', (req, res) => page(res, 'pages/faq', { title: 'Questions — Thaila' }));
  app.get('/shipping', (req, res) => page(res, 'pages/page', { title: 'Shipping — Thaila', heading: 'Shipping', slug: 'shipping' }));
  app.get('/returns', (req, res) => page(res, 'pages/page', { title: 'Returns and exchanges — Thaila', heading: 'Returns and exchanges', slug: 'returns' }));
  app.get('/privacy', (req, res) => page(res, 'pages/page', { title: 'Privacy — Thaila', heading: 'Privacy policy', slug: 'privacy' }));
  app.get('/terms', (req, res) => page(res, 'pages/page', { title: 'Terms — Thaila', heading: 'Terms of sale', slug: 'terms' }));

  app.get('/contact', (req, res) => page(res, 'pages/contact', { title: 'Contact — Thaila', sent: req.query.sent === '1', error: null }));
  app.post('/contact', rateLimit({ key: (r) => 'contact:' + (r.headers['x-forwarded-for'] || r.ip), limit: 5, windowMs: 60 * 60 * 1000 }), (req, res) => {
    const name = String(req.body.name || '').trim().slice(0, 70);
    const email = String(req.body.email || '').trim().slice(0, 120);
    const message = String(req.body.message || '').trim().slice(0, 1200);
    if (name.length < 2 || !email.includes('@') || message.length < 10) {
      res.status(400);
      return page(res, 'pages/contact', { title: 'Contact — Thaila', sent: false, error: 'Add your name, a valid email and a message of at least ten characters.' });
    }
    db.prepare('INSERT INTO audit_log (actor,action,entity,detail,ip,at) VALUES (?,?,?,?,?,?)')
      .run(email, 'contact_message', name, JSON.stringify({ message }), req.ip, nowIso());
    res.redirect('/contact?sent=1');
  });
};
