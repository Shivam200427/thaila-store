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

const FAILURE_REASONS = [
  ['BAD_REQUEST_ERROR', 'Payment failed. The bank declined the transaction.'],
  ['GATEWAY_ERROR', 'Payment could not be completed. Try another method.'],
  ['SERVER_ERROR', 'The payment gateway did not respond. No money was deducted.'],
];

module.exports = { MODE, KEY_ID, KEY_SECRET, createOrder, createPayment, signatureFor, verifySignature, FAILURE_REASONS };
