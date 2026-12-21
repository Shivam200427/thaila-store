(function () {
  'use strict';
  var root = document.getElementById('rzp');
  if (!root) return;
  var orderNumber = root.getAttribute('data-order');
  var csrf = root.getAttribute('data-csrf');
  var method = 'upi';
  var busy = false;
  var errorBox = document.getElementById('rzp-error');
  var payBtn = document.getElementById('pay-now');

  function showError(msg) {
    errorBox.textContent = msg;
    errorBox.style.display = 'block';
  }
  function clearError() { errorBox.style.display = 'none'; }

  document.querySelectorAll('.rzp-methods button').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('.rzp-methods button').forEach(function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      method = b.getAttribute('data-method');
      ['upi', 'card', 'netbanking', 'wallet'].forEach(function (m) {
        var pane = document.getElementById('pane-' + m);
        if (pane) pane.style.display = m === method ? 'block' : 'none';
      });
    });
  });

  function post(url, body) {
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json', 'x-csrf-token': csrf },
      body: JSON.stringify(body),
      credentials: 'same-origin'
    }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, status: r.status, body: j }; }); });
  }

  function pay(outcome) {
    if (busy) return;
    busy = true;
    clearError();
    var label = payBtn.textContent;
    payBtn.innerHTML = '<span class="rzp-spinner"></span>Contacting bank…';
    payBtn.disabled = true;

    post('/api/payment/order', { orderNumber: orderNumber })
      .then(function (r) {
        if (!r.ok) throw new Error(r.body && r.body.error === 'already_paid' ? 'This order is already paid.' : 'Could not open a payment session.');
        return post('/api/payment/attempt', { orderNumber: orderNumber, method: method, outcome: outcome });
      })
      .then(function (r) {
        if (!r.body || r.body.ok !== true) {
          throw new Error('Payment failed at the bank. No money was deducted.');
        }
        return post('/api/payment/verify', {
          razorpay_order_id: r.body.razorpay_order_id,
          razorpay_payment_id: r.body.razorpay_payment_id,
          razorpay_signature: r.body.razorpay_signature,
          method: method
        });
      })
      .then(function (r) {
        if (r.body && r.body.ok) {
          window.location.href = r.body.redirect + '?paid=1';
          return;
        }
        throw new Error('Payment could not be verified. Nothing was charged.');
      })
      .catch(function (err) {
        busy = false;
        payBtn.textContent = label;
        payBtn.disabled = false;
        showError(err.message || 'Something went wrong.');
      });
  }

  payBtn.addEventListener('click', function () { pay('success'); });
  document.getElementById('pay-fail').addEventListener('click', function () { pay('fail'); });
})();
