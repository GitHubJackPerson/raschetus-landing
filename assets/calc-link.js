/* ============================================================
   Расчётус — calculator share link (/calculator/)
   «Поделиться ссылкой» puts the last request into the address; opening such a link fills the form
   and runs the calculation again. Works through window.rsCalc from calc.js.
   ============================================================ */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var calc = window.rsCalc;
  if (!calc) return;

  /* Request key → form field. target_margin_pct goes to fMargin in the margin mode, else to fTargetMargin */
  var NUMBERS = { price: 'fPrice', cost_price: 'fCost', length_cm: 'fLen', width_cm: 'fWid', height_cm: 'fHei', volume_l: 'fVol',
    buyout_pct: 'fBuyout', returns_pct: 'fReturns', drr_pct: 'fDrr', spp_pct: 'fSpp', turnover_days: 'fTurnover',
    weight_kg: 'fWeight', handover_hours: 'fHandover', tax_rate_pct: 'fTaxRate', vat_rate_pct: 'fVatRate', target_roi_annual_pct: 'fTargetRoi',
    batch_units: 'fBatch', target_turnover_days: 'fBatchDays', target_monthly_profit: 'fMonthly' };
  var SELECTS = { scheme: 'fScheme', payout_deferral_days: 'fDeferral', tax_regime: 'fTaxRegime' };
  var TEXTS = ['product_type', 'category', 'mode', 'new_fashion_seller', 'starter_tariff'];

  function shareUrl(p) {
    var q = new URLSearchParams();
    Object.keys(p).forEach(function (k) {
      if (p[k] == null || p[k] === '') return;
      if (NUMBERS[k] || SELECTS[k] || TEXTS.indexOf(k) >= 0 || k === 'target_margin_pct') {
        q.set(k, typeof p[k] === 'boolean' ? (p[k] ? '1' : '0') : String(p[k]));
      }
    });
    return location.origin + location.pathname + '?' + q.toString();
  }

  function setSelect(el, value) {
    if (!el || value == null) return;
    for (var i = 0; i < el.options.length; i++) {
      if (el.options[i].value === value) { el.value = value; return; }
    }
  }

  function restore() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    var type = (q.get('product_type') || '').slice(0, 200);
    if (!type) return;

    /* The tax regime first: its change event puts the default rate, the typed rate goes over it */
    setSelect($('fTaxRegime'), q.get('tax_regime'));
    $('fTaxRegime').dispatchEvent(new Event('change'));
    setSelect($('fScheme'), q.get('scheme'));
    $('fScheme').dispatchEvent(new Event('change'));
    setSelect($('fDeferral'), q.get('payout_deferral_days'));
    Object.keys(NUMBERS).forEach(function (k) {
      var v = q.get(k);
      if (v !== null && isFinite(parseFloat(v))) $(NUMBERS[k]).value = v;
    });
    var byMargin = q.get('mode') === 'price';
    var margin = q.get('target_margin_pct');
    if (margin !== null && isFinite(parseFloat(margin))) $(byMargin ? 'fMargin' : 'fTargetMargin').value = margin;
    if (byMargin) document.querySelector('input[name="calcMode"][value="price"]').checked = true;
    calc.syncMode();
    $('fStarter').checked = q.get('starter_tariff') === '1';
    if (q.get('new_fashion_seller') === '1') { $('fashionField').hidden = false; $('fNewSeller').checked = true; }

    calc.setType({ product_type: type, category: (q.get('category') || '').slice(0, 160) || undefined });
    calc.submit();
  }

  var btn = $('shareBtn');
  if (btn) {
    btn.addEventListener('click', function () {
      var p = calc.lastPayload();
      if (!p) return;
      var url = shareUrl(p);
      var label = btn.querySelector('span');
      var done = function () { label.textContent = 'Ссылка скопирована'; setTimeout(function () { label.textContent = 'Поделиться ссылкой'; }, 2500); };
      try { history.replaceState(null, '', url); } catch (e) {}
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () { window.prompt('Скопируйте ссылку на расчёт', url); });
      } else {
        window.prompt('Скопируйте ссылку на расчёт', url);
      }
      try { if (typeof ym === 'function') ym(112116470, 'reachGoal', 'calc_share', { marketplace: 'ozon' }); } catch (e) {}
    });
  }

  restore();
})();
