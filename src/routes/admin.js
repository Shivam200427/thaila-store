'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const charts = require('../charts');

module.exports = function mount(app, ctx) {
  const { db, q, page, rateLimit, nowIso, verifyPassword, hashPassword } = ctx;

  const ADMIN_TTL_MS = 8 * 60 * 60 * 1000;

  function loadAdmin(req) {
    const m = (req.headers.cookie || '').match(/(?:^|;\s*)thl_admin=([^;]+)/);
    if (!m) return null;
    const raw = decodeURIComponent(m[1]);
    const row = db.prepare('SELECT * FROM sessions WHERE sid=? AND kind=?').get(raw, 'admin');
    if (!row) return null;
    if (new Date(row.expires_at).getTime() < Date.now()) return null;
    return JSON.parse(row.data);
  }

  app.use('/admin', (req, res, next) => {
    const admin = loadAdmin(req);
    req.admin = admin;
    res.locals.admin = admin;
    res.locals.adminPath = req.path;
    res.locals.barChart = charts.barChart;
    res.locals.lineChart = charts.lineChart;
    res.locals.donut = charts.donut;
    const open = ['/login', '/logout'];
    if (!admin && !open.includes(req.path)) {
      if (req.path.startsWith('/api')) return res.status(401).json({ error: 'auth_required' });
      return res.redirect('/admin/login?next=' + encodeURIComponent(req.originalUrl));
    }
    if (admin && req.path !== '/login') {
      const data = admin;
      if (!data.csrf) data.csrf = crypto.randomBytes(16).toString('hex');
      res.locals.csrf = data.csrf;
      // refresh sliding expiry
      db.prepare('UPDATE sessions SET expires_at=? WHERE sid=? AND kind=?')
        .run(new Date(Date.now() + ADMIN_TTL_MS).toISOString(), data.sid, 'admin');
    }
    next();
  });

  // CSRF for the admin area. Before sign-in the token lives in a signed cookie;
  // after sign-in it lives in the admin session.
  function cookieValue(req, name) {
    const m = (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
    return m ? decodeURIComponent(m[1]) : null;
  }
  function signToken(t) {
    return t + '.' + crypto.createHmac('sha256', ctx.SECRET).update(t).digest('base64url');
  }
  function readSigned(t) {
    if (!t) return null;
    const parts = String(t).split('.');
    const val = parts[0];
    const sig = parts[1];
    if (!val || !sig) return null;
    const expect = crypto.createHmac('sha256', ctx.SECRET).update(val).digest('base64url');
    if (expect.length !== sig.length) return null;
    return crypto.timingSafeEqual(Buffer.from(expect), Buffer.from(sig)) ? val : null;
  }

  app.use('/admin', (req, res, next) => {
    if (req.path === '/login' && req.method === 'GET') {
      const existing = readSigned(cookieValue(req, 'thl_admin_csrf'));
      const token = existing || crypto.randomBytes(16).toString('hex');
      if (!existing) res.cookie('thl_admin_csrf', signToken(token), { maxAge: 30 * 60 * 1000, sameSite: 'strict' });
      res.locals.csrf = token;
      return next();
    }
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    const token = String((req.body && req.body._csrf) || req.get('x-csrf-token') || '');
    const expect = req.path === '/login'
      ? (readSigned(cookieValue(req, 'thl_admin_csrf')) || '')
      : ((req.admin && req.admin.csrf) || '');
    const ok = expect && token.length === expect.length && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expect));
    if (!ok) {
      res.status(403);
      return page(res, 'admin/error', { title: 'Blocked', message: 'Missing or wrong CSRF token on an admin action.' });
    }
    next();
  });

  function renderAdmin(res, view, data) {
    const d = data || {};
    const locals = Object.assign({}, res.locals, d, {
      adminLayout: true,
      admin: res.locals.admin || null,
      csrf: res.locals.csrf || '',
      active: d.active || '',
      saved: d.saved || false,
    });
    res.render(view, locals, (err, html) => {
      if (err) { console.error(view, err); return res.status(500).send('Template error'); }
      if (d.bare) return res.send(html);
      res.render('admin/layout', Object.assign({}, locals, { body: html }), (e2, out) => {
        if (e2) { console.error(e2); return res.status(500).send('Template error'); }
        res.send(out);
      });
    });
  }

  /* -------------------------------- login -------------------------------- */
  app.get('/admin/login', (req, res) => {
    if (req.admin) return res.redirect('/admin');
    renderAdmin(res, 'admin/login', { title: 'Sign in — Thaila admin', error: null, next: req.query.next || '/admin', bare: true });
  });

  app.post('/admin/login', rateLimit([
    { key: (r) => 'admin-login:' + r.ip + ':' + String(r.body.email || '').toLowerCase(), limit: 12, windowMs: 10 * 60 * 1000 },
    { key: (r) => 'admin-login-ip:' + r.ip, limit: 40, windowMs: 10 * 60 * 1000 },
  ]), (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const row = db.prepare('SELECT * FROM admin_users WHERE email=?').get(email);
    if (!row || !verifyPassword(req.body.password, row.password_hash)) {
      res.status(401);
      return renderAdmin(res, 'admin/login', { title: 'Sign in — Thaila admin', error: 'Email or password is incorrect.', next: req.body.next || '/admin', bare: true });
    }
    const sid = crypto.randomBytes(24).toString('base64url');
    const data = { sid, id: row.id, email: row.email, name: row.name, role: row.role, csrf: crypto.randomBytes(16).toString('hex') };
    db.prepare('INSERT INTO sessions (sid,kind,data,expires_at) VALUES (?,?,?,?) ON CONFLICT(sid) DO UPDATE SET data=excluded.data, expires_at=excluded.expires_at')
      .run(sid, 'admin', JSON.stringify(data), new Date(Date.now() + ADMIN_TTL_MS).toISOString());
    res.cookie('thl_admin', sid, { maxAge: ADMIN_TTL_MS, sameSite: 'strict' });
    db.prepare('INSERT INTO audit_log (actor,action,entity,detail,ip,at) VALUES (?,?,?,?,?,?)')
      .run(row.email, 'admin_login', 'admin_user:' + row.id, null, req.ip, nowIso());
    const target = String(req.body.next || '/admin');
    res.redirect(target.startsWith('/admin') ? target : '/admin');
  });

  app.post('/admin/logout', (req, res) => {
    if (req.admin) db.prepare('DELETE FROM sessions WHERE sid=? AND kind=?').run(req.admin.sid, 'admin');
    res.setHeader('Set-Cookie', 'thl_admin=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict');
    res.redirect('/admin/login');
  });

  /* ------------------------------- metrics ------------------------------- */
  function metrics() {
    const paidOrders = db.prepare("SELECT * FROM orders WHERE payment_status='paid' AND status NOT IN ('cancelled','returned')").all();
    const revenue = paidOrders.reduce((s, o) => s + o.total, 0);
    const orders = db.prepare('SELECT COUNT(*) AS c FROM orders').get().c;
    const aov = paidOrders.length ? Math.round(revenue / paidOrders.length) : 0;
    const customers = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
    const lowStock = db.prepare('SELECT COUNT(*) AS c FROM products WHERE stock < 15 AND active=1').get().c;
    const pending = db.prepare("SELECT COUNT(*) AS c FROM orders WHERE status IN ('pending','processing')").get().c;
    const byStatus = db.prepare('SELECT status, COUNT(*) AS c FROM orders GROUP BY status').all();
    const last14 = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i); d.setHours(0, 0, 0, 0);
      const next = new Date(d); next.setDate(next.getDate() + 1);
      const row = db.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(total),0) AS s FROM orders WHERE payment_status='paid' AND created_at>=? AND created_at<?").get(d.toISOString(), next.toISOString());
      last14.push({ day: d.toISOString().slice(0, 10), label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), orders: row.c, revenue: row.s });
    }
    const topProducts = db.prepare(`SELECT p.name, p.slug, SUM(oi.qty) AS units, SUM(oi.line_total) AS revenue
      FROM order_items oi JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=oi.product_id
      WHERE o.payment_status='paid' GROUP BY oi.product_id ORDER BY revenue DESC LIMIT 6`).all();
    const byCategory = db.prepare(`SELECT c.name, SUM(oi.line_total) AS revenue, SUM(oi.qty) AS units
      FROM order_items oi JOIN orders o ON o.id=oi.order_id JOIN products p ON p.id=oi.product_id JOIN categories c ON c.id=p.category_id
      WHERE o.payment_status='paid' GROUP BY c.id ORDER BY revenue DESC`).all();
    const byMethod = db.prepare("SELECT payment_method AS method, COUNT(*) AS c FROM orders WHERE payment_status='paid' GROUP BY payment_method").all();
    const recent = db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 8').all();
    const refunds = db.prepare("SELECT COUNT(*) AS c FROM orders WHERE payment_status='refunded'").get().c;
    return { revenue, orders, aov, customers, lowStock, pending, byStatus, last14, topProducts, byCategory, byMethod, recent, refunds, paidCount: paidOrders.length };
  }

  app.get('/admin', (req, res) => {
    const m = metrics();
    const lowStockList = db.prepare('SELECT * FROM products WHERE stock < 15 AND active=1 ORDER BY stock ASC LIMIT 6').all();
    renderAdmin(res, 'admin/dashboard', { title: 'Dashboard — Thaila admin', m, lowStockList, active: 'dashboard' });
  });

  app.get('/admin/analytics', (req, res) => {
    const m = metrics();
    const daily30 = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i); d.setHours(0, 0, 0, 0);
      const next = new Date(d); next.setDate(next.getDate() + 1);
      const row = db.prepare("SELECT COUNT(*) AS c, COALESCE(SUM(total),0) AS s FROM orders WHERE payment_status='paid' AND created_at>=? AND created_at<?").get(d.toISOString(), next.toISOString());
      daily30.push({ label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), orders: row.c, revenue: row.s });
    }
    const cityRows = db.prepare("SELECT city, COUNT(*) AS c, SUM(total) AS s FROM orders WHERE payment_status='paid' GROUP BY city ORDER BY s DESC LIMIT 8").all();
    const couponRows = db.prepare("SELECT coupon_code, COUNT(*) AS c, SUM(discount) AS d FROM orders WHERE coupon_code IS NOT NULL GROUP BY coupon_code ORDER BY c DESC").all();
    const returning = db.prepare(`SELECT COUNT(*) AS c FROM (SELECT email FROM orders GROUP BY email HAVING COUNT(*)>1)`).get().c;
    const totalCustomers = db.prepare('SELECT COUNT(DISTINCT email) AS c FROM orders').get().c;
    renderAdmin(res, 'admin/analytics', { title: 'Analytics — Thaila admin', m, daily30, cityRows, couponRows, returning, totalCustomers, active: 'analytics' });
  });

  /* -------------------------------- orders ------------------------------- */
  app.get('/admin/orders', (req, res) => {
    const status = String(req.query.status || 'all');
    const search = String(req.query.q || '').trim();
    const where = [];
    const params = [];
    if (status !== 'all') { where.push('status=?'); params.push(status); }
    if (search) { where.push('(number LIKE ? OR email LIKE ? OR name LIKE ?)'); params.push(`%${search}%`, `%${search}%`, `%${search}%`); }
    const sql = `SELECT * FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY created_at DESC LIMIT 100`;
    const orders = db.prepare(sql).all(...params);
    const counts = db.prepare('SELECT status, COUNT(*) AS c FROM orders GROUP BY status').all();
    const countMap = { all: db.prepare('SELECT COUNT(*) AS c FROM orders').get().c };
    counts.forEach((c) => { countMap[c.status] = c.c; });
    renderAdmin(res, 'admin/orders', { title: 'Orders — Thaila admin', orders, status, search, countMap, active: 'orders' });
  });

  app.get('/admin/orders/:id', (req, res) => {
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(parseInt(req.params.id, 10));
    if (!order) { res.status(404); return renderAdmin(res, 'admin/error', { title: 'Not found', message: 'No such order.' }); }
    const items = db.prepare('SELECT * FROM order_items WHERE order_id=?').all(order.id);
    const events = db.prepare('SELECT * FROM order_events WHERE order_id=? ORDER BY id').all(order.id);
    const payments = db.prepare('SELECT * FROM payments WHERE order_id=? ORDER BY id DESC').all(order.id);
    const customer = order.user_id ? db.prepare('SELECT * FROM users WHERE id=?').get(order.user_id) : null;
    renderAdmin(res, 'admin/order', { title: `Order ${order.number} — Thaila admin`, order, items, events, payments, customer, active: 'orders', saved: req.query.saved === '1' });
  });

  const ALLOWED_STATUS = ['pending', 'processing', 'packed', 'shipped', 'delivered', 'cancelled', 'returned', 'on_hold'];

  app.post('/admin/orders/:id/status', (req, res) => {
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(parseInt(req.params.id, 10));
    if (!order) return res.status(404).send('No such order');
    const next = String(req.body.status || '');
    if (!ALLOWED_STATUS.includes(next)) return res.status(400).send('Bad status');
    const note = String(req.body.note || '').slice(0, 240);
    const now = nowIso();
    db.prepare('UPDATE orders SET status=?, updated_at=? WHERE id=?').run(next, now, order.id);
    db.prepare('INSERT INTO order_events (order_id,status,note,actor,at) VALUES (?,?,?,?,?)')
      .run(order.id, next, note || `Status set to ${next}`, req.admin.email, now);
    db.prepare('INSERT INTO audit_log (actor,action,entity,detail,ip,at) VALUES (?,?,?,?,?,?)')
      .run(req.admin.email, 'order_status', 'order:' + order.number, JSON.stringify({ from: order.status, to: next }), req.ip, now);
    res.redirect(`/admin/orders/${order.id}?saved=1`);
  });

  app.post('/admin/orders/:id/refund', (req, res) => {
    const order = db.prepare('SELECT * FROM orders WHERE id=?').get(parseInt(req.params.id, 10));
    if (!order) return res.status(404).send('No such order');
    if (order.payment_status !== 'paid') return res.status(400).send('Nothing to refund');
    const now = nowIso();
    db.prepare("UPDATE orders SET payment_status='refunded', status='cancelled', updated_at=? WHERE id=?").run(now, order.id);
    db.prepare('INSERT INTO order_events (order_id,status,note,actor,at) VALUES (?,?,?,?,?)')
      .run(order.id, 'refunded', 'Refunded in full to the original method', req.admin.email, now);
    db.prepare('INSERT INTO audit_log (actor,action,entity,detail,ip,at) VALUES (?,?,?,?,?,?)')
      .run(req.admin.email, 'refund', 'order:' + order.number, JSON.stringify({ amount: order.total }), req.ip, now);
    res.redirect(`/admin/orders/${order.id}?saved=1`);
  });

  /* ------------------------------- products ------------------------------ */
  app.get('/admin/products', (req, res) => {
    const search = String(req.query.q || '').trim();
    const rows = search
      ? db.prepare(`SELECT p.*, c.name AS cat_name, (SELECT path FROM product_images WHERE product_id=p.id ORDER BY position LIMIT 1) AS image
          FROM products p JOIN categories c ON c.id=p.category_id WHERE p.name LIKE ? OR p.slug LIKE ? ORDER BY p.id`).all(`%${search}%`, `%${search}%`)
      : db.prepare(`SELECT p.*, c.name AS cat_name, (SELECT path FROM product_images WHERE product_id=p.id ORDER BY position LIMIT 1) AS image
          FROM products p JOIN categories c ON c.id=p.category_id ORDER BY p.id`).all();
    renderAdmin(res, 'admin/products', { title: 'Products — Thaila admin', rows, search, active: 'products' });
  });

  app.get('/admin/products/new', (req, res) => {
    renderAdmin(res, 'admin/product-form', { title: 'New product — Thaila admin', product: null, cats: q.categories(), images: [], active: 'products', error: null });
  });

  app.get('/admin/products/:id', (req, res) => {
    const product = db.prepare('SELECT * FROM products WHERE id=?').get(parseInt(req.params.id, 10));
    if (!product) { res.status(404); return renderAdmin(res, 'admin/error', { title: 'Not found', message: 'No such product.' }); }
    const images = q.images(product.id);
    renderAdmin(res, 'admin/product-form', { title: `${product.name} — Thaila admin`, product, cats: q.categories(), images, active: 'products', error: null, saved: req.query.saved === '1' });
  });

  app.post('/admin/products/save', (req, res) => {
    const b = req.body;
    const id = parseInt(b.id, 10) || null;
    const price = Math.max(0, parseInt(b.price, 10) || 0);
    const mrp = Math.max(price, parseInt(b.mrp, 10) || price);
    const stock = Math.max(0, parseInt(b.stock, 10) || 0);
    const name = String(b.name || '').trim().slice(0, 90);
    const slug = (String(b.slug || '').trim() || name.toLowerCase().replace(/[^a-z0-9]+/g, '-')).slice(0, 90);
    const catId = parseInt(b.category_id, 10);
    if (!name || !catId || !price) {
      return renderAdmin(res, 'admin/product-form', {
        title: 'Product', product: Object.assign({ id, slug, name, price, mrp, stock }, b), cats: q.categories(),
        images: id ? q.images(id) : [], active: 'products', error: 'Name, category and a price above zero are required.',
      });
    }
    const now = nowIso();
    if (id) {
      db.prepare(`UPDATE products SET name=?, slug=?, category_id=?, subtitle=?, description=?, price=?, mrp=?, stock=?, badge=?, active=?, featured=? WHERE id=?`)
        .run(name, slug, catId, String(b.subtitle || '').slice(0, 160), String(b.description || '').slice(0, 2000), price, mrp, stock,
          String(b.badge || '') || null, b.active ? 1 : 0, b.featured ? 1 : 0, id);
      db.prepare('INSERT INTO audit_log (actor,action,entity,detail,ip,at) VALUES (?,?,?,?,?,?)')
        .run(req.admin.email, 'product_update', 'product:' + id, JSON.stringify({ name, price, stock }), req.ip, now);
      return res.redirect(`/admin/products/${id}?saved=1`);
    }
    const r = db.prepare(`INSERT INTO products (slug,name,category_id,subtitle,description,price,mrp,stock,badge,rating,review_count,colors,sizes,specs,featured,active,created_at)
      VALUES (?,?,?,?,?,?,?,?,?,0,0,'[]','[]','[]',?,?,?)`)
      .run(slug, name, catId, String(b.subtitle || '').slice(0, 160), String(b.description || '').slice(0, 2000), price, mrp, stock,
        String(b.badge || '') || null, b.featured ? 1 : 0, b.active ? 1 : 0, now);
    const pid = Number(r.lastInsertRowid);
    db.prepare('INSERT INTO product_images (product_id,path,alt,position) VALUES (?,?,?,0)').run(pid, '/img/p/photo-1553062407-98eeb64c6a62.jpg', name);
    db.prepare('INSERT INTO audit_log (actor,action,entity,detail,ip,at) VALUES (?,?,?,?,?,?)')
      .run(req.admin.email, 'product_create', 'product:' + pid, JSON.stringify({ name, price }), req.ip, now);
    res.redirect(`/admin/products/${pid}?saved=1`);
  });

  app.post('/admin/products/:id/stock', (req, res) => {
    const id = parseInt(req.params.id, 10);
    const delta = parseInt(req.body.delta, 10);
    if (!Number.isFinite(delta)) return res.status(400).send('Bad delta');
    db.prepare('UPDATE products SET stock=MAX(0, stock + ?) WHERE id=?').run(delta, id);
    db.prepare('INSERT INTO audit_log (actor,action,entity,detail,ip,at) VALUES (?,?,?,?,?,?)')
      .run(req.admin.email, 'stock_adjust', 'product:' + id, JSON.stringify({ delta }), req.ip, nowIso());
    res.redirect('/admin/products/' + id + '?saved=1');
  });

  app.post('/admin/products/:id/delete', (req, res) => {
    const id = parseInt(req.params.id, 10);
    db.prepare('UPDATE products SET active=0 WHERE id=?').run(id);
    db.prepare('INSERT INTO audit_log (actor,action,entity,detail,ip,at) VALUES (?,?,?,?,?,?)')
      .run(req.admin.email, 'product_archive', 'product:' + id, null, req.ip, nowIso());
    res.redirect('/admin/products');
  });

  /* ------------------------------- customers ----------------------------- */
  app.get('/admin/customers', (req, res) => {
    const rows = db.prepare(`SELECT u.id, u.name, u.email, u.created_at,
        (SELECT COUNT(*) FROM orders o WHERE o.user_id=u.id OR o.email=u.email) AS order_count,
        (SELECT COALESCE(SUM(total),0) FROM orders o WHERE (o.user_id=u.id OR o.email=u.email) AND o.payment_status='paid') AS spend
      FROM users u ORDER BY spend DESC`).all();
    const guests = db.prepare(`SELECT email, name, COUNT(*) AS order_count, SUM(total) AS spend FROM orders WHERE user_id IS NULL GROUP BY email ORDER BY spend DESC LIMIT 20`).all();
    renderAdmin(res, 'admin/customers', { title: 'Customers — Thaila admin', rows, guests, active: 'customers' });
  });

  /* -------------------------------- coupons ------------------------------ */
  app.get('/admin/coupons', (req, res) => {
    const rows = db.prepare('SELECT * FROM coupons ORDER BY active DESC, code').all();
    renderAdmin(res, 'admin/coupons', { title: 'Coupons — Thaila admin', rows, active: 'coupons', saved: req.query.saved === '1' });
  });

  app.post('/admin/coupons/save', (req, res) => {
    const code = String(req.body.code || '').trim().toUpperCase().slice(0, 24);
    const type = req.body.type === 'flat' ? 'flat' : 'percent';
    const value = Math.max(1, parseInt(req.body.value, 10) || 1);
    const min = Math.max(0, parseInt(req.body.min_cart, 10) || 0);
    const limit = Math.max(1, parseInt(req.body.usage_limit, 10) || 100);
    const expires = req.body.expires_at ? new Date(req.body.expires_at).toISOString() : null;
    if (!code) return res.redirect('/admin/coupons');
    db.prepare('INSERT INTO coupons (code,type,value,min_cart,expires_at,usage_limit,used_count,active,note) VALUES (?,?,?,?,?,?,0,1,?) ON CONFLICT(code) DO UPDATE SET type=excluded.type, value=excluded.value, min_cart=excluded.min_cart, expires_at=excluded.expires_at, usage_limit=excluded.usage_limit')
      .run(code, type, value, min, expires, limit, String(req.body.note || '').slice(0, 120));
    res.redirect('/admin/coupons?saved=1');
  });

  app.post('/admin/coupons/:code/toggle', (req, res) => {
    const c = db.prepare('SELECT * FROM coupons WHERE code=?').get(String(req.params.code));
    if (c) db.prepare('UPDATE coupons SET active=? WHERE code=?').run(c.active ? 0 : 1, c.code);
    res.redirect('/admin/coupons');
  });

  /* ------------------------------- settings ------------------------------ */
  app.get('/admin/settings', (req, res) => {
    const rows = db.prepare('SELECT * FROM settings').all();
    const settings = {};
    rows.forEach((r) => { settings[r.key] = r.value; });
    renderAdmin(res, 'admin/settings', { title: 'Settings — Thaila admin', settings, active: 'settings', saved: req.query.saved === '1', keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_THL4xK9mQ2pL8vN' });
  });

  app.post('/admin/settings', (req, res) => {
    const allowed = ['store_name', 'support_email', 'support_phone', 'free_shipping_threshold', 'shipping_fee', 'razorpay_mode'];
    const stmt = db.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
    for (const k of allowed) if (req.body[k] != null) stmt.run(k, String(req.body[k]).slice(0, 200));
    res.redirect('/admin/settings?saved=1');
  });

  /* ---------------------------------- QA --------------------------------- */
  app.get('/admin/qa', (req, res) => {
    const file = path.join(__dirname, '..', '..', 'qa', 'results.json');
    let results = null;
    try { results = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { results = null; }
    renderAdmin(res, 'admin/qa', { title: 'Test runs — Thaila admin', results, active: 'qa' });
  });
};
