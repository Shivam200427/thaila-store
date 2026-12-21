(function () {
  'use strict';

  var sortSelect = document.querySelector('.sort-form select');
  if (sortSelect) sortSelect.addEventListener('change', function () { sortSelect.form.submit(); });

  var newsForm = document.querySelector('.newsletter-form');
  if (newsForm) newsForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var field = newsForm.querySelector('input[type=email]');
    if (!field || !field.value.trim()) { if (field) field.focus(); return; }
    newsForm.innerHTML = '<p class="newsletter-done">Thank you. One letter a month, nothing else.</p>';
  });

  // Footer link columns behave as columns on a desk and as closed rows on a phone.
  var desk = window.matchMedia('(min-width: 901px)');
  function applyFoot() {
    document.querySelectorAll('.foot-col').forEach(function (d) { d.open = desk.matches; });
  }
  applyFoot();
  if (desk.addEventListener) desk.addEventListener('change', applyFoot);

  var drawer = document.getElementById('drawer');
  var navToggle = document.getElementById('nav-toggle');
  var drawerClose = document.getElementById('drawer-close');
  function setDrawer(open) {
    if (!drawer) return;
    drawer.classList.toggle('open', open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (navToggle) navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.body.style.overflow = open ? 'hidden' : '';
  }
  if (navToggle) navToggle.addEventListener('click', function () { setDrawer(true); });
  if (drawerClose) drawerClose.addEventListener('click', function () { setDrawer(false); });
  if (drawer) {
    drawer.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { setDrawer(false); });
    });
  }

  var filters = document.getElementById('filters');
  var filtersOpen = document.getElementById('filters-open');
  var filtersClose = document.getElementById('filters-close');
  var filtersDone = document.getElementById('filters-done');
  function setFilters(open) {
    if (!filters) return;
    filters.classList.toggle('open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }
  if (filtersOpen) filtersOpen.addEventListener('click', function () { setFilters(true); });
  if (filtersClose) filtersClose.addEventListener('click', function () { setFilters(false); });
  if (filtersDone) filtersDone.addEventListener('click', function () { setFilters(false); });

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
