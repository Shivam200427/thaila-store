(function () {
  'use strict';

  var root = document.getElementById('pay');
  if (!root) return;

  var orderNumber = root.getAttribute('data-order');
  var csrf = root.getAttribute('data-csrf');
  var total = Number(root.getAttribute('data-total') || 0);
  var forcedFail = root.getAttribute('data-fail') === '1';

  var state = { method: 'upi', bank: 'HDFC Bank', wallet: 'PhonePe', busy: false };

  var steps = {
    methods: document.getElementById('step-methods'),
    processing: document.getElementById('step-processing'),
    success: document.getElementById('step-success'),
    failed: document.getElementById('step-failed')
  };
  var payBtn = document.getElementById('pay-go');
  var errorBox = document.getElementById('pay-err');
  var procSub = document.getElementById('proc-sub');

  var METHOD_LABEL = { upi: 'UPI', card: 'Card', netbanking: 'Netbanking', wallet: 'Wallet' };

  /* ------------------------------- helpers -------------------------------- */
  function show(step) {
    Object.keys(steps).forEach(function (k) { if (steps[k]) steps[k].hidden = k !== step; });
    window.scrollTo(0, 0);
  }

  function showError(msg) {
    if (!errorBox) return;
    errorBox.textContent = msg;
    errorBox.hidden = false;
  }
  function clearError() { if (errorBox) { errorBox.hidden = true; errorBox.textContent = ''; } }

  function field(id, bad, msg) {
    var box = document.getElementById('f-' + id);
    var text = document.getElementById(id + '-msg');
    if (box) box.classList.toggle('bad', !!bad);
    if (bad && msg && text) text.textContent = msg;
    return !bad;
  }
  function clearFields() {
    ['vpa', 'cardnum', 'expiry', 'cvv', 'cardname'].forEach(function (id) { field(id, false); });
  }

  function digits(s) { return String(s || '').replace(/\D/g, ''); }

  function luhn(num) {
    if (num.length < 13 || num.length > 19) return false;
    var sum = 0;
    var alt = false;
    for (var i = num.length - 1; i >= 0; i--) {
      var d = parseInt(num.charAt(i), 10);
      if (alt) { d *= 2; if (d > 9) d -= 9; }
      sum += d;
      alt = !alt;
    }
    return sum % 10 === 0;
  }

  function expiryInFuture(value) {
    var m = /^(\d{2})\s*\/\s*(\d{2})$/.exec(String(value || '').trim());
    if (!m) return false;
    var month = parseInt(m[1], 10);
    var year = 2000 + parseInt(m[2], 10);
    if (month < 1 || month > 12) return false;
    var endOfMonth = new Date(year, month, 1); // first day of the month after
    return endOfMonth.getTime() > Date.now();
  }

  function cardBrand(num) {
    if (/^4/.test(num)) return 'Visa';
    if (/^5[1-5]/.test(num) || /^2[2-7]/.test(num)) return 'Mastercard';
    if (/^(60|65|81|82)/.test(num)) return 'RuPay';
    return '';
  }

  function vpaOk(v) { return /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/.test(String(v || '').trim()); }

  /* ------------------------------- method ui ------------------------------ */
  var methodButtons = Array.prototype.slice.call(document.querySelectorAll('.pm'));
  var panes = {
    upi: document.getElementById('pane-upi'),
    card: document.getElementById('pane-card'),
    netbanking: document.getElementById('pane-netbanking'),
    wallet: document.getElementById('pane-wallet')
  };

  function selectMethod(method) {
    state.method = method;
    methodButtons.forEach(function (b) {
      var on = b.getAttribute('data-method') === method;
      b.classList.toggle('on', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    Object.keys(panes).forEach(function (k) { if (panes[k]) panes[k].hidden = k !== method; });
    clearError();
  }

  methodButtons.forEach(function (b) {
    b.addEventListener('click', function () { selectMethod(b.getAttribute('data-method')); });
  });

  Array.prototype.slice.call(document.querySelectorAll('#bank-tiles .tile')).forEach(function (t) {
    t.addEventListener('click', function () {
      state.bank = t.getAttribute('data-bank');
      Array.prototype.slice.call(document.querySelectorAll('#bank-tiles .tile')).forEach(function (x) {
        var on = x === t;
        x.classList.toggle('on', on);
        x.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    });
  });

  Array.prototype.slice.call(document.querySelectorAll('#wallet-tiles .tile')).forEach(function (t) {
    t.addEventListener('click', function () {
      state.wallet = t.getAttribute('data-wallet');
      Array.prototype.slice.call(document.querySelectorAll('#wallet-tiles .tile')).forEach(function (x) {
        var on = x === t;
        x.classList.toggle('on', on);
        x.setAttribute('aria-checked', on ? 'true' : 'false');
      });
    });
  });

  /* ------------------------------ field input ----------------------------- */
  var cardNumber = document.getElementById('card-number');
  var cardExpiry = document.getElementById('card-expiry');
  var cardCvv = document.getElementById('card-cvv');
  var cardName = document.getElementById('card-name');
  var cardBrandEl = document.getElementById('card-brand');
  var vpa = document.getElementById('vpa');

  if (cardNumber) {
    cardNumber.addEventListener('input', function () {
      var d = digits(cardNumber.value).slice(0, 19);
      cardNumber.value = d.replace(/(.{4})/g, '$1 ').trim();
      if (cardBrandEl) cardBrandEl.textContent = cardBrand(d);
      field('cardnum', false);
    });
  }
  if (cardExpiry) {
    cardExpiry.addEventListener('input', function () {
      var d = digits(cardExpiry.value).slice(0, 4);
      cardExpiry.value = d.length > 2 ? d.slice(0, 2) + '/' + d.slice(2) : d;
      field('expiry', false);
    });
  }
  if (cardCvv) cardCvv.addEventListener('input', function () { cardCvv.value = digits(cardCvv.value).slice(0, 3); field('cvv', false); });
  if (vpa) vpa.addEventListener('input', function () { field('vpa', false); });
  if (cardName) cardName.addEventListener('input', function () { field('cardname', false); });

  /* ------------------------------- validation ----------------------------- */
  function validate() {
    clearFields();
    if (state.method === 'upi') {
      if (!vpaOk(vpa && vpa.value)) {
        field('vpa', true, 'Enter a UPI ID like name@okhdfcbank.');
        if (vpa) vpa.focus();
        return false;
      }
      return true;
    }
    if (state.method === 'card') {
      var num = digits(cardNumber.value);
      var ok = true;
      if (!luhn(num)) { field('cardnum', true, num.length < 13 ? 'Enter the full 16-digit card number.' : 'That card number is not valid.'); ok = false; }
      if (!expiryInFuture(cardExpiry.value)) { field('expiry', true, 'Use MM/YY, and a date in the future.'); ok = false; }
      if (!/^\d{3}$/.test(cardCvv.value)) { field('cvv', true, 'The CVV is the 3 digits on the back.'); ok = false; }
      if (!String(cardName.value || '').trim()) { field('cardname', true, 'Add the name printed on the card.'); ok = false; }
      if (!ok) {
        var firstBad = document.querySelector('.f.bad input');
        if (firstBad) firstBad.focus();
      }
      return ok;
    }
    return true; // bank and wallet tiles always carry a selection
  }

  // The card is checked in this browser and never leaves it. The server is
  // given a token plus the brand and the last four, nothing it could store.
  function cardToken() {
    var bytes = new Uint8Array(12);
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    var out = '';
    for (var i = 0; i < bytes.length; i++) out += ('0' + bytes[i].toString(16)).slice(-2);
    return 'tok_' + out;
  }

  function instrument() {
    if (state.method === 'upi') return { vpa: String(vpa.value || '').trim() };
    if (state.method === 'card') {
      var num = digits(cardNumber.value);
      return { card: { brand: cardBrand(num) || 'Card', last4: num.slice(-4), token: cardToken() } };
    }
    if (state.method === 'netbanking') return { bank: state.bank };
    return { wallet: state.wallet };
  }

  /* --------------------------------- api ---------------------------------- */
  function post(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'x-csrf-token': csrf },
      body: JSON.stringify(body),
      credentials: 'same-origin'
    }).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j }; });
    });
  }

  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  var PROC_TEXT = {
    upi: 'Collect request sent. Approve it in your UPI app.',
    card: 'Talking to the card network. Keep this page open.',
    netbanking: 'Waiting for your bank to approve the payment.',
    wallet: 'Charging your wallet and confirming the payment.'
  };

  var DEFAULT_REASON = {
    invalid_card: 'That card number is not valid.',
    expired_card: 'That card has expired. Try another card.',
    invalid_cvv: 'The CVV was rejected by the bank.',
    invalid_upi: 'That UPI ID was rejected by the bank.',
    payment_failed: 'The payment was declined. No money has left your account.',
    no_open_order: 'This payment session has expired. Reload the page to start again.'
  };

  function pay() {
    if (state.busy) return;
    clearError();
    if (!validate()) return;

    state.busy = true;
    payBtn.disabled = true;
    if (procSub) procSub.textContent = PROC_TEXT[state.method];
    show('processing');

    // take what the attempt needs, then clear the card from the page
    var payload = instrument();
    var last4 = state.method === 'card' ? digits(cardNumber.value).slice(-4) : '';
    if (state.method === 'card') {
      cardNumber.value = '';
      cardCvv.value = '';
      field('cardnum', false);
      field('cvv', false);
    }

    var started = Date.now();
    var minDelay = state.method === 'upi' ? 2600 : 1600;
    var session = null;

    post('/api/payment/order', { orderNumber: orderNumber })
      .then(function (r) {
        if (r.status === 409) { window.location.href = '/order/' + orderNumber; throw new Error('redirecting'); }
        if (!r.ok || !r.body || !r.body.razorpay_order_id) throw new Error(DEFAULT_REASON.no_open_order);
        session = r.body;
        return post('/api/payment/attempt', {
          orderNumber: orderNumber,
          method: state.method,
          outcome: forcedFail ? 'fail' : 'success',
          instrument: payload
        });
      })
      .then(function (r) {
        if (!r.body || r.body.ok !== true) {
          var err = new Error((r.body && (r.body.reason || DEFAULT_REASON[r.body.error])) || DEFAULT_REASON.payment_failed);
          err.reference = r.body && r.body.razorpay_payment_id;
          throw err;
        }
        return post('/api/payment/verify', {
          razorpay_order_id: r.body.razorpay_order_id,
          razorpay_payment_id: r.body.razorpay_payment_id,
          razorpay_signature: r.body.razorpay_signature,
          method: state.method
        }).then(function (v) {
          if (!v.body || !v.body.ok) {
            var e = new Error('The payment could not be verified. Nothing has been charged.');
            e.reference = r.body.razorpay_payment_id;
            throw e;
          }
          return { paymentId: r.body.razorpay_payment_id, redirect: v.body.redirect || '/order/' + orderNumber };
        });
      })
      .then(function (done) {
        return wait(Math.max(0, minDelay - (Date.now() - started))).then(function () {
          state.busy = false;
          payBtn.disabled = false;
          var pid = document.getElementById('ok-pid');
          var pm = document.getElementById('ok-method');
          var go = document.getElementById('ok-go');
          if (pid) pid.textContent = done.paymentId;
          if (pm) pm.textContent = METHOD_LABEL[state.method] + (state.method === 'card' ? ' •••• ' + last4 : '');
          if (go) {
            var sep = done.redirect.indexOf('?') >= 0 ? '&' : '?';
            go.setAttribute('href', done.redirect + sep + 'paid=1');
          }
          show('success');
        });
      })
      .catch(function (err) {
        if (err && err.message === 'redirecting') return;
        return wait(Math.max(0, minDelay - (Date.now() - started))).then(function () {
          state.busy = false;
          payBtn.disabled = false;
          var reason = document.getElementById('fail-reason');
          var ref = document.getElementById('fail-ref');
          if (reason) reason.textContent = err.message || DEFAULT_REASON.payment_failed;
          if (ref) ref.textContent = err.reference || '—';
          show('failed');
        });
      });
  }

  payBtn.addEventListener('click', pay);

  var retry = document.getElementById('retry');
  if (retry) retry.addEventListener('click', function () {
    clearError();
    show('methods');
    var btn = payBtn;
    if (btn) btn.disabled = false;
  });

  var other = document.getElementById('other-method');
  if (other) other.addEventListener('click', function () {
    clearError();
    selectMethod(state.method === 'upi' ? 'card' : 'upi');
    show('methods');
    var first = document.querySelector('.pm');
    if (first) first.focus();
  });
})();
