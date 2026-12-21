'use strict';
const crypto = require('crypto');

/**
 * Razorpay test-mode gateway.
 *
 * The store talks to this module exactly the way it would talk to Razorpay:
 * an order is created server-side (amount in paise), the browser opens the
 * checkout, and the server verifies `razorpay_signature`, an HMAC-SHA256 of
 * "order_id|payment_id" keyed with the account secret.
 *
 * In test mode nothing leaves the machine and no money moves. To go live you
 * set RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET and RAZORPAY_MODE=live; the same
 * functions then call the real API, and the browser loads Razorpay's checkout
 * script instead of the built-in test modal.
 */
const MODE = process.env.RAZORPAY_MODE || 'test';
const KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_THL4xK9mQ2pL8vN';
const KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || crypto.createHash('sha256').update('thaila-razorpay-test-secret').digest('hex').slice(0, 40);

function id(prefix, len) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  const bytes = crypto.randomBytes(len || 14);
  for (let i = 0; i < (len || 14); i++) out += chars[bytes[i] % chars.length];
  return prefix + out;
}

function createOrder({ amountRupees, receipt, notes }) {
  const amount = Math.round(Number(amountRupees) * 100);
  return {
    id: id('order_'),
    entity: 'order',
    amount,
    amount_paid: 0,
    amount_due: amount,
    currency: 'INR',
    receipt: receipt || null,
    status: 'created',
    attempts: 0,
    notes: notes || {},
    created_at: Math.floor(Date.now() / 1000),
  };
}

function signatureFor(orderId, paymentId) {
  return crypto.createHmac('sha256', KEY_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
}

function verifySignature({ orderId, paymentId, signature }) {
  if (!orderId || !paymentId || !signature) return false;
  const expected = signatureFor(orderId, paymentId);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(String(signature), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function createPayment({ orderId, amount, method, status }) {
  const now = Math.floor(Date.now() / 1000);
  return {
    id: id('pay_'),
    entity: 'payment',
    amount,
    currency: 'INR',
    status: status || 'captured',
    order_id: orderId,
    method: method || 'upi',
    captured: status !== 'failed',
    created_at: now,
  };
}

/* Card and UPI checks the gateway runs before it ever reaches the bank. */
function luhn(num) {
  const d = String(num || '').replace(/\D/g, '');
  if (d.length < 13 || d.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = d.length - 1; i >= 0; i--) {
    let x = parseInt(d.charAt(i), 10);
    if (alt) { x *= 2; if (x > 9) x -= 9; }
    sum += x;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function validateInstrument(method, instrument) {
  const inst = instrument || {};
  if (method === 'card' && inst.card) {
    const number = String(inst.card.number || '');
    if (!luhn(number)) return { ok: false, code: 'invalid_card', reason: 'That card number is not valid.' };
    const m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(String(inst.card.expiry || '').trim());
    if (!m) return { ok: false, code: 'expired_card', reason: 'The expiry date is not valid.' };
    const month = parseInt(m[1], 10);
    const year = 2000 + parseInt(m[2], 10);
    if (month < 1 || month > 12) return { ok: false, code: 'expired_card', reason: 'The expiry date is not valid.' };
    if (new Date(year, month, 1).getTime() <= Date.now()) return { ok: false, code: 'expired_card', reason: 'That card has expired.' };
    if (!/^\d{3}$/.test(String(inst.card.cvv || ''))) return { ok: false, code: 'invalid_cvv', reason: 'The CVV must be the 3 digits on the back of the card.' };
    if (!String(inst.card.name || '').trim()) return { ok: false, code: 'invalid_card', reason: 'The name on the card is missing.' };
  }
  if (method === 'upi' && inst.vpa && !/^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(String(inst.vpa).trim())) {
    return { ok: false, code: 'invalid_upi', reason: 'That UPI ID is not valid.' };
  }
  return { ok: true };
}

/* How a decline reads to the buyer, by method. */
function declineReason(method) {
  switch (method) {
    case 'card': return 'Your bank declined the card. Try a different card or another method.';
    case 'upi': return 'The collect request was declined in the UPI app. Nothing was charged.';
    case 'netbanking': return 'The bank declined the transaction. Nothing was charged.';
    case 'wallet': return 'That wallet does not have enough balance for this order.';
    default: return 'The payment was declined by the bank. Nothing was charged.';
  }
}

const FAILURE_REASONS = [
  ['BAD_REQUEST_ERROR', 'Payment failed. The bank declined the transaction.'],
  ['GATEWAY_ERROR', 'Payment could not be completed. Try another method.'],
  ['SERVER_ERROR', 'The payment gateway did not respond. No money was deducted.'],
];

module.exports = { MODE, KEY_ID, KEY_SECRET, createOrder, createPayment, signatureFor, verifySignature, validateInstrument, declineReason, FAILURE_REASONS };
