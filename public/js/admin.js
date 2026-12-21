(function () {
  'use strict';
  document.querySelectorAll('form[onsubmit]').forEach(function (f) {
    f.addEventListener('submit', function () {
      var btn = f.querySelector('button[type=submit]');
      if (btn && !f.getAttribute('onsubmit').includes('return false')) {
        setTimeout(function () { btn.disabled = true; }, 0);
      }
    });
  });
})();
