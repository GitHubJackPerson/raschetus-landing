/* Dated texts on landing pages: [data-wb-free] shows while WB is free, [data-wb-paid] from 01.01.2027;
   [data-until-2027] (the New Year offer) goes at the same moment.
   Runs in <head> before paint, so the page never flashes the wrong text. */
(function () {
  'use strict';
  // WB becomes a tariff shop at 00:00 MSK on 1 January 2027 (WB_SLOTS_FROM in the cabinet).
  var SWITCH = Date.parse('2027-01-01T00:00:00+03:00');
  var hide = Date.now() >= SWITCH ? '[data-wb-free],[data-until-2027]' : '[data-wb-paid]';
  var style = document.createElement('style');
  style.textContent = hide + '{display:none!important}';
  document.head.appendChild(style);
})();
