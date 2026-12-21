'use strict';
/** Builds the test report as a print-ready HTML page from qa/results.json. */
const fs = require('fs');
const path = require('path');

const results = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'qa', 'results.json'), 'utf8'));

const DEFECTS = [
  ['D-01', 'Session state was only written on an explicit save, so a visitor’s first POST carried a CSRF token from a session that no longer existed. Every add-to-bag and checkout attempt returned 403 until a second request happened.', 'High', 'Persist a new session immediately on creation.', 'SP-10, RT-01'],
  ['D-02', 'The storefront CSRF guard ran before the admin router, so the admin sign-in form could never submit — the portal was unreachable.', 'High', 'Exempt /admin from the storefront guard; the admin area validates its own token.', 'SA-07, RT-02'],
  ['D-03', 'Admin sign-in redirected to /admin/undefined: the redirect tested the fallback string but returned the raw field, which was absent.', 'Medium', 'Resolve the target once, then validate and redirect to it.', 'RT-02'],
  ['D-04', 'The admin login page rendered inside the signed-in shell, exposing the “Sign out” control and the sidebar before authentication.', 'Medium', 'Render the login view without the admin layout.', 'SA-07'],
  ['D-05', 'Search matched product fields only, so “tiffin” and “bottle” returned nothing even though those are category names.', 'Low', 'Include the category name in the search predicate.', 'RG-05, RT-04'],
  ['D-06', 'Login throttling was keyed on IP alone, so one noisy client could lock every visitor out of the store.', 'Medium', 'Per-identity bucket plus a wider per-IP ceiling, on both storefront and admin.', 'SP-15, RT-03'],
  ['D-07', '“New this week” pulled four products from one category because recency clustered in the catalogue import.', 'Low', 'Take the newest product per category for the home row.', 'SA-01'],
];

const ROWS = results.suites.map((s) => `
  <tr><td>${s.name}</td><td class="n">${s.cases.length}</td><td class="n ok">${s.passed}</td><td class="n ${s.failed ? 'bad' : ''}">${s.failed}</td></tr>`).join('');

const CASES = results.suites.map((s) => `
  <section class="suite">
    <h3>${s.name} <span class="count">${s.passed}/${s.cases.length}</span></h3>
    <table class="cases">
      <thead><tr><th style="width:64px">ID</th><th>Case</th><th style="width:64px">Result</th></tr></thead>
      <tbody>
      ${s.cases.map((c) => `<tr><td class="id">${c.id}</td><td>${c.title}${c.status === 'fail' && c.note ? `<div class="note">${c.note}</div>` : ''}</td><td class="${c.status === 'pass' ? 'ok' : 'bad'}">${c.status}</td></tr>`).join('')}
      </tbody>
    </table>
  </section>`).join('');

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>Thaila — test report</title>
<style>
  @page { size: A4; margin: 16mm 15mm; }
  * { box-sizing: border-box; }
  body { font-family: "Karla", "Helvetica Neue", Arial, sans-serif; color: #1a1815; font-size: 10.5pt; line-height: 1.5; margin: 0; }
  h1, h2, h3 { font-family: Georgia, "Times New Roman", serif; font-weight: 500; letter-spacing: -0.01em; margin: 0; }
  h1 { font-size: 30pt; line-height: 1.02; }
  h2 { font-size: 15pt; margin: 26px 0 8px; padding-top: 10px; border-top: 1px solid #d8d1c2; }
  h3 { font-size: 12pt; margin: 18px 0 6px; }
  .eyebrow { font-family: "IBM Plex Mono", monospace; font-size: 8pt; letter-spacing: .18em; text-transform: uppercase; color: #6d675c; }
  .head { border-bottom: 2px solid #1a1815; padding-bottom: 14px; margin-bottom: 18px; }
  .head p { color: #4a453d; margin: 8px 0 0; }
  .meta { display: flex; gap: 28px; margin-top: 14px; font-family: "IBM Plex Mono", monospace; font-size: 8.5pt; color: #6d675c; }
  .meta b { display: block; font-family: "Karla", sans-serif; font-size: 14pt; color: #1a1815; font-weight: 600; }
  table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
  th { text-align: left; font-family: "IBM Plex Mono", monospace; font-size: 7.5pt; letter-spacing: .12em; text-transform: uppercase; color: #6d675c; font-weight: 400; border-bottom: 1px solid #d8d1c2; padding: 6px 6px; }
  td { padding: 6px 6px; border-bottom: 1px solid #ece7dc; vertical-align: top; }
  td.n, th.n { text-align: right; font-family: "IBM Plex Mono", monospace; }
  .ok { color: #2f6b46; } .bad { color: #8b1d13; }
  .id { font-family: "IBM Plex Mono", monospace; font-size: 8pt; color: #6d675c; }
  .note { color: #6d675c; font-size: 8.5pt; margin-top: 2px; }
  .suite { page-break-inside: avoid; }
  .count { font-family: "IBM Plex Mono", monospace; font-size: 8pt; color: #6d675c; font-weight: 400; }
  .lede { color: #3f3a32; }
  ul { padding-left: 16px; margin: 6px 0; }
  li { margin-bottom: 4px; }
  .callout { border-left: 3px solid #a23b1f; padding: 8px 12px; background: #f7f2e8; margin: 12px 0; font-size: 9.5pt; }
  .small { font-size: 8.5pt; color: #6d675c; }
  .two { display: flex; gap: 24px; }
  .two > div { flex: 1; }
  code { font-family: "IBM Plex Mono", monospace; font-size: 8.5pt; background: #f2ece0; padding: 1px 4px; }
</style></head>
<body>

<div class="head">
  <span class="eyebrow">Thaila Supply Co. — quality report</span>
  <h1>Test pass: storefront and admin portal</h1>
  <p class="lede">Sanity, spoof, regression, retesting and integration runs against the Thaila store build, including the Razorpay test-mode checkout.</p>
  <div class="meta">
    <div><b>${results.total}</b> cases</div>
    <div><b>${results.passed}</b> passed</div>
    <div><b>${results.failed}</b> failed</div>
    <div><b>${(results.durationMs / 1000).toFixed(1)}s</b> total run</div>
    <div><b>${results.finishedAt}</b> last run</div>
  </div>
</div>

<h2>1. What was tested</h2>
<p>The build is a Node/Express store with a SQLite database, 48 products across eight categories, a Razorpay test-mode checkout, and a separate super-admin portal. The test suite drives the running application over HTTP exactly as a browser would, with its own cookie jar per simulated visitor, so session handling, CSRF and redirects are exercised rather than bypassed. Every run starts from a throwaway database, so results are repeatable.</p>
<table>
  <thead><tr><th>Test type</th><th class="n">Cases</th><th class="n">Pass</th><th class="n">Fail</th></tr></thead>
  <tbody>${ROWS}</tbody>
</table>

<div class="two">
  <div>
    <h3>Sanity</h3>
    <p class="small">Does the thing work at all: pages render, all 48 products open, all eight categories resolve, cart and checkout complete, a test payment settles, the admin portal loads.</p>
    <h3>Spoof</h3>
    <p class="small">Can a hostile client get the system to act against the shop: price tampering, forged and crossed payment signatures, replay, IDOR on other people’s orders, missing CSRF tokens, forged session cookies, SQL injection, script injection, mass assignment, coupon abuse, open redirect, path traversal, header forgery, rate-limit evasion.</p>
  </div>
  <div>
    <h3>Regression</h3>
    <p class="small">Does fixed behaviour stay fixed: cart arithmetic, the free-shipping threshold, the GST line, coupon maths, search, sorting, pagination, stock decrement, review posting, analytics totals, admin status changes, 404 handling.</p>
    <h3>Retesting</h3>
    <p class="small">Re-runs the cases that failed during the first pass of this cycle, on fresh sessions, to confirm each fix actually holds rather than appearing to.</p>
    <h3>Integration</h3>
    <p class="small">One order, end to end: browse, cart, coupon, checkout, payment capture, order page, ops queue, status change, customer-visible tracking, analytics and stock.</p>
  </div>
</div>

<h2>2. Defects found and fixed during the cycle</h2>
<p>These were real faults in the build, found by the suite and fixed before the final run. The first pass of the suite failed 27 of 52 cases; most of those were harness bugs, but the seven below were in the application.</p>
<table>
  <thead><tr><th style="width:48px">ID</th><th>Defect</th><th style="width:52px">Severity</th><th style="width:30%">Fix</th><th style="width:70px">Covered by</th></tr></thead>
  <tbody>
  ${DEFECTS.map((d) => `<tr><td class="id">${d[0]}</td><td>${d[1]}</td><td>${d[2]}</td><td>${d[3]}</td><td class="id">${d[4]}</td></tr>`).join('')}
  </tbody>
</table>

<div class="callout">
  <strong>Security posture after the pass.</strong> Prices and totals are always read from the database; the client cannot influence them. Payment verification uses HMAC-SHA256 over <code>order_id|payment_id</code> with a constant-time compare, and a captured payment cannot be replayed against another order or the same one twice. Order pages are scoped to the session that created them. Every state-changing request needs a per-session CSRF token. Cookies are HttpOnly and SameSite. Responses carry CSP, nosniff, frame and referrer policies, and the framework banner is suppressed.
</div>

<h2>3. What is not covered</h2>
<ul>
  <li><strong>Live Razorpay.</strong> Everything runs against the test-mode gateway. The live path is the same code with real keys from the environment, but it has not been exercised with a real payment, and no live keys exist in this build.</li>
  <li><strong>Load and concurrency.</strong> No sustained load or race testing beyond sequential requests; stock is decremented inside a transaction, but two simultaneous payments for the last unit are not tested.</li>
  <li><strong>Email and SMS.</strong> Order confirmations are rendered in-app only; no transactional email provider is connected.</li>
  <li><strong>Browser matrix.</strong> Screenshots and interaction checks were run in one Chromium build at 1440×900. Layout below 900px was reviewed in CSS but not screenshot-tested.</li>
  <li><strong>Accessibility audit.</strong> Labels, focus styles and landmarks are in place, but no screen-reader or automated a11y audit was run.</li>
</ul>

<h2>4. How to re-run</h2>
<p>The suite boots its own server on a scratch database, so it does not touch demo data:</p>
<p><code>npm test</code> — full run, writes <code>qa/results.json</code>, which the admin “Test runs” page renders.<br>
<code>npm test -- --suite=spoof</code> — one suite only.<br>
<code>npm start</code> — the store on <code>http://localhost:4173</code>.</p>

<h2>5. Case-level results</h2>
${CASES}

</body></html>`;

fs.writeFileSync(path.join(__dirname, '..', '..', 'thaila-test-report.html'), html);
console.log('written /workspace/thaila-test-report.html');
