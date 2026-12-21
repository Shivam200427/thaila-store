'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const { connect, nowIso, hashPassword, verifyPassword } = require('./db');
const { seed } = require('./seed');
const IMG_INDEX = require('./image-index.json');
const pay = require('./pay');

const SECRET = process.env.APP_SECRET || crypto.createHash('sha256').update('thaila-dev-secret').digest('hex');
const PORT = process.env.PORT || 4173;
const VIEWS = path.join(__dirname, '..', 'views');
const PUBLIC = path.join(__dirname, '..', 'public');

const db = connect(process.env.DB_FILE);
seed(db);

const app = express();
app.set('view engine', 'ejs');
app.set('views', VIEWS);
app.set('trust proxy', 1); // Render terminates TLS in front of the app
app.disable('x-powered-by');

/* ---------------------------- asset versioning --------------------------- */
/* Stylesheets and scripts are linked with a content hash in the query string.
   Without it a browser that cached the previous bundle keeps running old JS for
   up to an hour after a deploy, which is how the mobile menu once went dead on
   a phone that had the pre-responsive store.js. The hash changes only when one
   of these files changes, so a deploy always reaches the browser. */
const ASSET_FILES = [
  'css/store.css', 'css/responsive.css', 'css/pay.css', 'css/admin.css', 'css/admin-responsive.css',
  'js/store.js', 'js/admin.js', 'js/pay.js',
];
function assetVersion() {
  const h = crypto.createHash('sha1');
  for (const f of ASSET_FILES) {
    try { h.update(fs.readFileSync(path.join(PUBLIC, f))); } catch { /* not there yet */ }
  }
  return h.digest('hex').slice(0, 10);
}
app.locals.assetV = assetVersion();

/* ------------------------------- helpers ------------------------------- */
const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = (n) => Number(n || 0);

function fmtDate(iso, opts) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-IN', opts || { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtDateTime(iso) {
  const d = new Date(iso);
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}
function deliveryWindow() {
  const a = new Date(Date.now() + 3 * 864e5);
  const b = new Date(Date.now() + 5 * 864e5);
  return `${a.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${b.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
}

app.locals.money = money;
app.locals.esc = esc;
app.locals.fmtDate = fmtDate;
app.locals.fmtDateTime = fmtDateTime;
app.locals.deliveryWindow = deliveryWindow;
app.locals.imgAt = (i) => '/img/p/' + IMG_INDEX[i];

/* ------------------------------ middleware ----------------------------- */
const buckets = new Map();
function bump(k, limit, windowMs) {
  const now = Date.now();
  const b = buckets.get(k) || { count: 0, reset: now + windowMs };
  if (now > b.reset) { b.count = 0; b.reset = now + windowMs; }
  b.count++;
  buckets.set(k, b);
  return b.count > limit;
}
function rateLimit(opts) {
  // accepts a single bucket, or a list of buckets that must all pass
  const list = Array.isArray(opts) ? opts : [opts];
  return (req, res, next) => {
    let blocked = false;
    for (const o of list) {
      if (bump(o.key(req), o.limit, o.windowMs)) blocked = true;
    }
    if (blocked) {
      res.status(429);
      return res.render('pages/error', { title: 'Too many attempts', code: '429', message: 'Too many attempts from this connection. Try again in a few minutes.' });
    }
    next();
  };
}

app.use(express.urlencoded({ extended: false, limit: '64kb' }));
app.use(express.json({ limit: '64kb' }));
app.use(express.static(PUBLIC, { maxAge: '1h', etag: true }));

app.get('/healthz', (req, res) => res.json({ ok: true, uptime: process.uptime() }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
  // Pages revalidate every time; the hashed asset URLs above are what gets cached.
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'",
    "img-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "font-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "base-uri 'self'",
  ].join('; '));
  next();
});

/* ------------------------------- sessions ------------------------------ */
function sign(sid) {
  return crypto.createHmac('sha256', SECRET).update(sid).digest('base64url');
}
function parseSid(cookieHeader) {
  if (!cookieHeader) return null;
  const m = cookieHeader.match(/(?:^|;\s*)thl_sid=([^;]+)/);
  if (!m) return null;
  const [sid, sig] = decodeURIComponent(m[1]).split('.');
  if (!sid || !sig) return null;
  const expect = sign(sid);
  if (expect.length !== sig.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(expect), Buffer.from(sig))) return null;
  return sid;
}
function loadSession(sid, kind) {
  const row = db.prepare('SELECT * FROM sessions WHERE sid=? AND kind=?').get(sid, kind);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE sid=? AND kind=?').run(sid, kind);
    return null;
  }
  try { return JSON.parse(row.data); } catch { return null; }
}
function saveSession(sid, kind, data, days) {
  const exp = new Date(Date.now() + (days || 30) * 864e5).toISOString();
  db.prepare('INSERT INTO sessions (sid,kind,data,expires_at) VALUES (?,?,?,?) ON CONFLICT(sid) DO UPDATE SET data=excluded.data, expires_at=excluded.expires_at')
    .run(sid, kind, JSON.stringify(data), exp);
}

app.use((req, res, next) => {
  req.sid = parseSid(req.headers.cookie) || crypto.randomBytes(18).toString('base64url');
  const loaded = loadSession(req.sid, 'store');
  const data = loaded || { cart: { items: [] }, csrf: crypto.randomBytes(16).toString('hex') };
  if (!data.cart) data.cart = { items: [] };
  if (!data.csrf) data.csrf = crypto.randomBytes(16).toString('hex');
  req.session = data;
  req.sessionDirty = false;
  if (!loaded) saveSession(req.sid, 'store', data, 30);
  res.cookie = (name, val, opts) => {
    const o = Object.assign({ httpOnly: true, sameSite: 'lax', path: '/', maxAge: 30 * 864e5 }, opts || {});
    let c = `${name}=${encodeURIComponent(val)}; Path=${o.path}; Max-Age=${Math.floor(o.maxAge / 1000)}; SameSite=${o.sameSite}`;
    if (o.httpOnly) c += '; HttpOnly';
    if (o.secure) c += '; Secure';
    const prev = res.getHeader('Set-Cookie') || [];
    res.setHeader('Set-Cookie', [].concat(prev, c));
  };
  res.locals.csrf = data.csrf;
  res.locals.cartCount = (data.cart.items || []).reduce((n, i) => n + i.qty, 0);
  res.locals.user = data.userId ? db.prepare('SELECT id,email,name,phone FROM users WHERE id=?').get(data.userId) : null;
  res.locals.path = req.path;
  res.locals.query = req.query;
  res.locals.store = { name: 'Thaila', phone: '+91 120 400 1188', email: 'help@thaila.in' };
  res.cookie('thl_sid', `${req.sid}.${sign(req.sid)}`);
  next();
});

function commitSession(req) {
  saveSession(req.sid, 'store', req.session, 30);
}

// CSRF: every state-changing request must carry the session token
app.use((req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
  if (req.path.startsWith('/admin')) return next(); // admin has its own token
  const token = req.body && req.body._csrf ? String(req.body._csrf) : (req.get('x-csrf-token') || '');
  const expect = req.session.csrf || '';
  const ok = token.length === expect.length && token.length > 0 && crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expect));
  if (!ok) {
    res.status(403);
    return res.render('pages/error', { title: 'Request blocked', code: '403', message: 'This form expired or came from another site. Go back, reload the page and try again.' });
  }
  next();
});

/* --------------------------------- cart -------------------------------- */
function getCart(req) {
  const items = (req.session.cart.items || []).map((it) => {
    const p = db.prepare('SELECT * FROM products WHERE id=? AND active=1').get(it.productId);
    if (!p) return null;
    const img = db.prepare('SELECT path FROM product_images WHERE product_id=? ORDER BY position LIMIT 1').get(p.id);
    const qty = Math.max(1, Math.min(10, Number(it.qty) || 1));
    return {
      productId: p.id, slug: p.slug, name: p.name, price: p.price, mrp: p.mrp, stock: p.stock,
      qty, color: it.color || null, image: img ? img.path : '/img/p/placeholder.jpg',
      lineTotal: p.price * qty,
    };
  }).filter(Boolean);
  const subtotal = items.reduce((s, i) => s + i.lineTotal, 0);
  let discount = 0;
  let coupon = null;
  if (req.session.cart.coupon) {
    const c = db.prepare('SELECT * FROM coupons WHERE code=? AND active=1').get(req.session.cart.coupon);
    if (c && (!c.expires_at || new Date(c.expires_at) > new Date()) && subtotal >= (c.min_cart || 0)) {
      coupon = c;
      discount = c.type === 'percent' ? Math.round(subtotal * c.value / 100) : c.value;
      discount = Math.min(discount, subtotal);
    } else {
      req.session.cart.coupon = null;
    }
  }
  const threshold = 1499;
  const shipping = items.length === 0 ? 0 : (subtotal - discount >= threshold ? 0 : 79);
  const total = Math.max(0, subtotal - discount + shipping);
  return { items, subtotal, discount, shipping, total, coupon };
}

/* --------------------------------- views ------------------------------- */
function page(res, view, data) {
  const locals = Object.assign({}, res.locals, data || {});
  res.render(view, locals, (err, html) => {
    if (err) {
      console.error('view error', view, err);
      return res.status(500).send('Template error');
    }
    res.render('layout', Object.assign({}, locals, { body: html }), (e2, out) => {
      if (e2) { console.error('layout error', e2); return res.status(500).send('Template error'); }
      res.send(out);
    });
  });
}
app.locals.page = page;

/* ------------------------------ data access ---------------------------- */
const q = {
  categories: () => db.prepare('SELECT * FROM categories ORDER BY position').all(),
  category: (slug) => db.prepare('SELECT * FROM categories WHERE slug=?').get(slug),
  products: (where, params) => db.prepare(`SELECT p.*, c.slug AS cat_slug, c.name AS cat_name,
      (SELECT path FROM product_images WHERE product_id=p.id ORDER BY position LIMIT 1) AS image
      FROM products p JOIN categories c ON c.id=p.category_id
      WHERE p.active=1 ${where || ''} ORDER BY p.featured DESC, p.id ASC`).all(...(params || [])),
  product: (slug) => db.prepare('SELECT p.*, c.slug AS cat_slug, c.name AS cat_name FROM products p JOIN categories c ON c.id=p.category_id WHERE p.slug=? AND p.active=1').get(slug),
  images: (pid) => db.prepare('SELECT * FROM product_images WHERE product_id=? ORDER BY position').all(pid),
};

app.locals.q = q;
app.locals.db = db;

/* -------------------------------- routes ------------------------------- */
require('./routes/store')(app, { db, q, page, getCart, commitSession, money, rateLimit, pay, nowIso });
require('./routes/admin')(app, { db, q, page, money, rateLimit, nowIso, verifyPassword, hashPassword, SECRET });

app.use((req, res) => {
  res.status(404);
  page(res, 'pages/404', { title: 'Page not found' });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500);
  page(res, 'pages/error', { title: 'Something broke', code: '500', message: 'Something went wrong on our side. Try again, or write to help@thaila.in.' });
});

if (require.main === module) {
  app.listen(PORT, () => console.log(`Thaila running on http://localhost:${PORT}`));
}

module.exports = { app, db, money };
