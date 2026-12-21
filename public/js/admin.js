(function () {
  'use strict';
  // Off-canvas admin menu on phone and tablet.
  var side = document.getElementById('admin-side');
  var scrim = document.getElementById('scrim');
  var sideBtn = document.getElementById('side-toggle');
  function setSide(open) {
    if (!side || !scrim || !sideBtn) return;
    side.classList.toggle('open', open);
    scrim.classList.toggle('open', open);
    sideBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    document.body.style.overflow = open ? 'hidden' : '';
  }
  if (sideBtn) sideBtn.addEventListener('click', function () { setSide(!side.classList.contains('open')); });
  var sideClose = document.getElementById('side-close');
  if (sideClose) sideClose.addEventListener('click', function () { setSide(false); });
  if (scrim) scrim.addEventListener('click', function () { setSide(false); });
  if (side) side.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { setSide(false); }); });

  // Collapsible panels: closed on phone and tablet, open on a desk.
  var mq = window.matchMedia('(max-width: 1024px)');
  function applyFold() {
    document.querySelectorAll('.panel[data-fold]').forEach(function (p) {
      p.classList.toggle('folded', mq.matches);
    });
  }
  applyFold();
  if (mq.addEventListener) mq.addEventListener('change', applyFold);

  document.addEventListener('click', function (e) {
    var head = e.target.closest && e.target.closest('.panel[data-fold] > .panel-head');
    if (head) head.parentNode.classList.toggle('folded');
  });

  document.addEventListener('submit', function (e) {
    var f = e.target.closest('form[data-confirm]');
    if (f && !window.confirm(f.getAttribute('data-confirm'))) {
      e.preventDefault();
      return;
    }
    var btn = f && f.querySelector('button[type=submit]');
    if (btn) setTimeout(function () { btn.disabled = true; }, 0);
  });
})();
