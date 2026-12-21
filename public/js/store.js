(function () {
  'use strict';

  var toggle = document.getElementById('menu-toggle');
  var nav = document.getElementById('mobile-nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  var main = document.getElementById('gallery-main');
  var thumbs = document.querySelectorAll('.thumbs button');
  thumbs.forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!main) return;
      main.src = btn.getAttribute('data-src');
      thumbs.forEach(function (b) { b.classList.remove('on'); });
      btn.classList.add('on');
    });
  });

  var colorInput = document.getElementById('color-input');
  var colorLabel = document.getElementById('color-label');
  document.querySelectorAll('.swatch').forEach(function (sw) {
    sw.addEventListener('click', function () {
      document.querySelectorAll('.swatch').forEach(function (s) { s.classList.remove('on'); });
      sw.classList.add('on');
      if (colorInput) colorInput.value = sw.getAttribute('data-color');
      if (colorLabel) colorLabel.textContent = sw.getAttribute('data-color');
    });
  });

  var qty = document.getElementById('qty');
  document.querySelectorAll('.qty button[data-step]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (!qty) return;
      var v = parseInt(qty.value, 10) || 1;
      v += parseInt(b.getAttribute('data-step'), 10);
      qty.value = Math.max(1, Math.min(10, v));
    });
  });

  // client-side form guard: the server still validates everything
  var form = document.getElementById('add-form');
  if (form) {
    form.addEventListener('submit', function () {
      var btn = form.querySelector('button[type=submit]');
      if (btn) { btn.textContent = 'Adding…'; btn.disabled = true; }
      setTimeout(function () { if (btn) { btn.textContent = 'Add to bag'; btn.disabled = false; } }, 2500);
    });
  }
})();
