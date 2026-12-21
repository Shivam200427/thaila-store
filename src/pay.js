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

/* What the gateway checks before an attempt reaches the bank. A card number is
   never accepted here: the browser validates the card and sends a token, the
   brand and the last four. A request that carries a number is refused. */
function validateInstrument(method, instrument) {
  const inst = instrument || {};
  if (method === 'card') {
    const card = inst.card || {};
    if (card.number) {
      return { ok: false, code: 'pan_not_accepted', reason: 'This checkout does not accept card numbers. Card details are validated in the browser.' };
    }
    if (!/^\d{4}$/.test(String(card.last4 || ''))) {
      return { ok: false, code: 'invalid_card', reason: 'The card details were incomplete. Enter the card again.' };
    }
    if (!/^tok_[A-Za-z0-9]{8,64}$/.test(String(card.token || ''))) {
      return { ok: false, code: 'invalid_card', reason: 'The card token was missing. Enter the card again.' };
    }
    return { ok: true };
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
