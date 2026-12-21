# Thaila — bags, purses and dabbas

A storefront and super-admin portal for a small Indirapuram (Ghaziabad) bag brand: 48 products across
eight categories, a Razorpay test-mode checkout, and an operations portal with order
management and analytics.

## Run it

    npm install
    npm start          # http://localhost:4173

`npm start` runs `node --experimental-sqlite src/app.js`. The SQLite database is created
and seeded on first boot at `data/thaila.db` (override with `DB_FILE`).

## Accounts

- Shop:  demo@thaila.in / Demo@12345
- Admin: admin@thaila.in / Admin@12345  →  /admin

## Payments

Razorpay in test mode. The flow is the real one — a server-created order in paise, an
HMAC-SHA256 signature over `order_id|payment_id`, and server-side verification with
replay protection — but no money moves. To go live set `RAZORPAY_MODE=live`,
`RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`; the secret is only ever read server-side.

## Tests

    npm test

Sixty cases across sanity, spoof, regression, retesting and integration. The suite boots
its own server on a throwaway database. Results land in `qa/results.json` and render at
`/admin/qa`.

## Layout

    src/app.js          express setup, sessions, CSRF, security headers
    src/routes/         storefront and admin routes
    src/seed.js         catalogue and demo data
    src/pay.js          Razorpay test-mode gateway
    src/charts.js       server-rendered SVG charts
    views/              EJS templates (storefront and admin)
    public/             css, js, fonts, product photography
    qa/                 test harness, screenshot pass, report builder

## Deploying

`render.yaml` describes the free Render web service. Note that the free plan has an
ephemeral filesystem: the database is seeded on boot and survives while the instance
lives, but a redeploy or restart resets it. Attach a Render disk (paid) or move to
Postgres for durable orders.
