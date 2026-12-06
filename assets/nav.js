/* Header "Калькуляторы" menu. A closed <details> hides its content from CSS, so desktop hover
   opens it here; tap still toggles it natively. Outside click and Escape close it. */
(function () {
  'use strict';
  var menus = document.querySelectorAll('.hnav');
  if (!menus.length) return;
  var hover = window.matchMedia && window.matchMedia('(hover: hover)').matches;
  Array.prototype.forEach.call(menus, function (d) {
    if (!hover) return;
    d.addEventListener('mouseenter', function () { d.open = true; });
    d.addEventListener('mouseleave', function () { d.open = false; });
    /* Hover already opened it: a mouse click on the label must not close it again.
       Keyboard activation (detail 0) keeps the native toggle. */
    d.querySelector('summary').addEventListener('click', function (ev) {
      if (ev.detail > 0) { ev.preventDefault(); d.open = true; }
    });
  });
  document.addEventListener('click', function (ev) {
    Array.prototype.forEach.call(menus, function (d) {
      if (d.open && !d.contains(ev.target)) d.open = false;
    });
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    Array.prototype.forEach.call(menus, function (d) { d.open = false; });
  });
})();
