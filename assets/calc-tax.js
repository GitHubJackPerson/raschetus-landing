/* ============================================================
   Расчётус — калькулятор налоговых режимов 2027 (/calculator/nalogi/)
   Rates, limits and formulas live on the server (POST /api/v1/public/tax-calc);
   this file only collects the form and draws the answer.
   ============================================================ */
(function () {
  'use strict';

  /* Production API; ?api=… only on localhost: on raschetus.ru a crafted link could point the page at a foreign server. */
  var API = 'https://mp.raschetus.ru/api/v1';
  try {
    var qApi = new URLSearchParams(location.search).get('api');
    if (qApi && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) API = qApi.replace(/\/+$/, '');
  } catch (e) {}

  var $ = function (id) { return document.getElementById(id); };
  function goal(name) { try { if (typeof ym === 'function') ym(112116470, 'reachGoal', name); } catch (e) {} }

  var themeBtn = $('themeToggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var light = document.documentElement.classList.toggle('light');
      try { localStorage.setItem('rsh-theme', light ? 'light' : 'dark'); } catch (e) {}
    });
  }

  /* ---------- Numbers ---------- */
  var NB = ' ';
  var SPACES = /[\s  ]/g;
  var fmtInt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
  var fmtDec = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  var fmtOne = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
  /* «20 млн ₽» and «УСН 15%» stay on one line */
  function nb(text) { return String(text == null ? '' : text).replace(/ (?=млн|₽|\d+%)/g, NB); }
  function esc(v) {
    return nb(v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function minus(text) { return text.replace(/^-/, '−'); }
  function rub(v) { return minus(fmtInt.format(v)) + NB + '₽'; }
  function short(v) { return Math.abs(v) >= 1e6 ? minus(fmtDec.format(v / 1e6)) + NB + 'млн' + NB + '₽' : rub(v); }
  function pct(v) { return minus(fmtOne.format(v)) + '%'; }
  function num(el) {
    var v = parseFloat(el.value.replace(SPACES, '').replace(',', '.'));
    return isFinite(v) ? v : null;
  }
  function setMoney(el, v) { el.value = fmtInt.format(Math.round(v)).replace(SPACES, ' '); }

  /* Spaces between thousands while typing; the caret keeps its place among the digits. */
  function group(el) {
    var digitsBefore = el.value.slice(0, el.selectionStart).replace(/\D/g, '').length;
    var digits = el.value.replace(/\D/g, '').slice(0, 12);
    if (digits === '') { el.value = ''; return; }
    setMoney(el, Number(digits));
    if (document.activeElement !== el) return;
    var pos = 0;
    for (var seen = 0; pos < el.value.length && seen < digitsBefore; pos++) if (/\d/.test(el.value[pos])) seen++;
    el.setSelectionRange(pos, pos);
  }

  var form = $('taxForm');
  var EXP = { goods: $('fGoods'), marketplace: $('fMarket'), ads: $('fAds'), other: $('fOther') };
  function radio(name) { return form.querySelector('input[name="' + name + '"]:checked').value; }
  function eachExp(fn) { Object.keys(EXP).forEach(function (k) { fn(EXP[k], k); }); }

  form.querySelectorAll('[data-money]').forEach(function (el) { el.addEventListener('input', function () { group(el); }); });
  eachExp(function (el) { el.addEventListener('input', function () { if (radio('unit') === 'rub') group(el); }); });

  /* ---------- Switches recount what is already typed ---------- */
  form.querySelectorAll('input[name="unit"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var t = num($('fTurnover'));
      var toRub = radio('unit') === 'rub';
      eachExp(function (el) {
        var v = num(el);
        if (v === null || !t) { el.value = ''; return; }
        if (toRub) setMoney(el, v * t / 100); else el.value = fmtDec.format(v / t * 100).replace(SPACES, '');
      });
    });
  });
  function showPeriod() { $('turnoverPeriod').textContent = radio('period') === 'month' ? 'за месяц' : 'за год'; }
  form.querySelectorAll('input[name="period"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var k = radio('period') === 'month' ? 1 / 12 : 12;
      var fields = [$('fTurnover')];
      if (radio('unit') === 'rub') eachExp(function (el) { fields.push(el); });
      fields.forEach(function (el) { var v = num(el); if (v !== null) setMoney(el, v * k); });
      showPeriod();
    });
  });
  $('fRegime').addEventListener('change', function () {
    var v = $('fRegime').value;
    $('fRate').value = v === 'usn_income' ? '6' : (v === 'usn_income_expense' ? '15' : '');
  });

  function syncFields() {
    var staff = num($('fStaff')) || 0;
    $('fPayroll').disabled = staff < 1;
    var regime = $('fRegime').value;
    $('fRate').disabled = regime !== 'usn_income' && regime !== 'usn_income_expense';

    /* Subtotal of the typed numbers, so a slip in one field is seen before the calculation. */
    var months = radio('period') === 'month' ? 12 : 1;
    var year = (num($('fTurnover')) || 0) * months;
    var sum = 0;
    eachExp(function (el) { sum += num(el) || 0; });
    var expenses = (radio('unit') === 'pct' ? year * sum / 100 : sum * months) + (staff > 0 ? num($('fPayroll')) || 0 : 0);
    var left = year - expenses;
    $('expSum').innerHTML = year > 0
      ? 'Расходы за год' + (staff > 0 ? ' с зарплатой' : '') + ' — <b>' + esc(short(expenses)) + '</b> (' + esc(pct(expenses / year * 100)) +
        '). До налогов остаётся <b class="' + (left < 0 ? 'neg' : '') + '">' + esc(short(left)) + '</b>.'
      : '';
  }

  /* ---------- Request ---------- */
  function payload() {
    var staff = num($('fStaff')) || 0;
    var p = {
      entity: radio('entity'), period: radio('period'), expense_unit: radio('unit'),
      turnover: num($('fTurnover')), income_2026: num($('fPrev')),
      employees: staff, payroll: staff > 0 ? num($('fPayroll')) || 0 : 0,
      vat_share_pct: num($('fVatShare')) || 0,
      regime_2026: $('fRegime').value || null,
      usn_2026_rate: $('fRate').disabled ? null : num($('fRate')),
      paid_stock: num($('fStock')) || 0,
      reduced_vat_since: $('fVatSince').value || null
    };
    eachExp(function (el, k) { p[k] = num(el) || 0; });
    Object.keys(p).forEach(function (k) { if (p[k] === null) delete p[k]; });
    return p;
  }

  var errBox = $('taxError');
  var btn = $('taxBtn');
  var result = $('taxResult');
  function showError(msg) { errBox.textContent = msg; errBox.hidden = false; }
  function setNotice(text, dim) {
    $('taxStale').textContent = nb(text);
    $('taxStale').hidden = !text;
    result.classList.toggle('is-stale', !!dim);
  }

  var edits = 0;
  function submit(byVisitor) {
    errBox.hidden = true;
    var p = payload();
    if (!p.turnover) { if (byVisitor) showError('Укажите, сколько заплатят покупатели.'); return; }
    var sentAt = edits;
    btn.disabled = true;
    btn.textContent = 'Считаем…';
    fetch(API + '/public/tax-calc', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(p) })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        var b = res.body || {};
        if (res.status === 200 && b.data) {
          render(b.data);
          if (edits !== sentAt) changed();
          else setNotice(byVisitor ? '' : 'Это пример: ИП без сотрудников, оборот 30 млн ₽. Подставьте свои цифры.', false);
          if (byVisitor) {
            goal('calc_tax_done');
            result.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          return;
        }
        if (!byVisitor) return;
        if (b.errors) showError(b.errors[Object.keys(b.errors)[0]][0]);
        else if (res.status === 429) showError('Слишком много расчётов подряд — подождите минуту и попробуйте снова.');
        else showError(b.error || 'Не удалось выполнить расчёт. Попробуйте ещё раз чуть позже.');
      })
      .catch(function () { if (byVisitor) showError('Нет связи с сервером расчёта. Проверьте интернет и попробуйте снова.'); })
      .finally(function () { btn.disabled = false; btn.textContent = 'Сравнить режимы'; });
  }
  function changed() {
    syncFields();
    if (!result.hidden) setNotice('Цифры изменились. Нажмите «Сравнить режимы», чтобы обновить расчёт.', true);
  }
  function onEdit() { edits++; changed(); }
  form.addEventListener('submit', function (e) { e.preventDefault(); submit(true); });
  form.addEventListener('input', onEdit);
  form.addEventListener('change', onEdit);

  /* ---------- Render ---------- */
  function fact(cap, value, cls) { return '<div><dt>' + esc(cap) + '</dt><dd class="' + (cls || '') + '">' + esc(value) + '</dd></div>'; }
  function tag(text, cls) { return '<span class="tax-tag ' + (cls || '') + '">' + esc(text) + '</span>'; }

  function renderBest(d, open) {
    var best = open[0], worst = open[open.length - 1];
    var warn = d.inputs.profit <= 0
      ? 'Расходы не меньше оборота: прибыли нет, а платить всё равно придётся.'
      : (best.more_than_profit ? 'Даже на самом дешёвом режиме платёж больше прибыли: магазин уйдёт в минус.' : '');
    $('taxBest').innerHTML =
      '<p class="tax-best__cap">Дешевле всего в ' + esc(d.year) + ' году</p>' +
      '<p class="tax-best__title">' + esc(best.title) + '</p>' +
      '<p class="tax-best__sum">' + esc(rub(best.total)) + '</p>' +
      '<p class="tax-best__why">' + esc(d.best_why + (best.minimum_tax ? ' Сработал минимальный налог: его платят с оборота, даже если прибыль маленькая.' : '')) + '</p>' +
      (warn ? '<p class="tax-best__why neg">' + esc(warn) + '</p>' : '') +
      '<dl class="tax-best__facts">' +
      fact('От оборота', pct(best.pct_of_turnover)) +
      fact('Прибыль до налогов', short(d.inputs.profit), d.inputs.profit < 0 ? 'neg' : '') +
      fact('Останется после налогов', short(best.left), best.left < 0 ? 'neg' : '') +
      (best.total_without_stock != null ? fact('В следующие годы, без остатка', short(best.total_without_stock)) : '') +
      (worst !== best ? fact('Дороже всего: ' + worst.title, short(worst.total)) : '') + '</dl>';
  }

  function renderRow(r, i, max, isIp) {
    if (!r.available) {
      return '<div class="tax-row tax-row--off"><span class="tax-row__name">' + esc(r.title) + '</span><span class="tax-row__why">' + esc(r.reason) + '</span></div>';
    }
    var p = r.parts;
    var tags = (i === 0 ? tag('дешевле всего', 'tax-tag--best') : '') + (r.minimum_tax ? tag('минимальный налог') : '') +
      (r.more_than_profit ? tag('больше прибыли', 'tax-tag--bad') : '');
    var taxName = r.id === 'osno' ? (isIp ? 'НДФЛ' : 'Налог на прибыль') : (r.id.indexOf('ausn') === 0 ? 'Налог АУСН' : 'Налог УСН');
    var parts = (p.vat || /НДС|ОСНО/.test(r.title) ? fact('НДС', rub(p.vat)) : '') + fact(taxName, rub(p.tax)) +
      (p.own_contributions ? fact('Взносы ИП за себя', rub(p.own_contributions)) : '') +
      (p.staff_contributions ? fact('Взносы за сотрудников', rub(p.staff_contributions)) : '') +
      fact('Останется после налогов', rub(r.left), r.left < 0 ? 'neg' : '');
    return '<details class="tax-row' + (i === 0 ? ' tax-row--best' : '') + '"><summary>' +
      '<span><span class="tax-row__name">' + esc(r.title) + '</span><span class="tax-row__tags">' + tags + '</span></span>' +
      '<span class="tax-row__track"><span class="tax-row__bar" style="width:' + Math.max(1, r.total / max * 100).toFixed(1) + '%"></span></span>' +
      '<span class="tax-row__sum">' + esc(rub(r.total)) + '</span><span class="tax-row__pct">' + esc(pct(r.pct_of_turnover)) + '</span>' +
      '<span class="tax-row__arrow" aria-hidden="true"></span></summary>' +
      '<div class="tax-row__body"><dl class="tax-parts">' + parts + '</dl>' +
      r.notes.map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('') + '</div></details>';
  }

  function renderWas(d) {
    var w = d.was_2026;
    $('taxWasBlock').hidden = !w;
    if (!w) return;
    function card(cap, value, diff) {
      var status = diff == null ? 'те же продажи и расходы' : (diff === 0 ? 'столько же' : short(Math.abs(diff)) + (diff > 0 ? ' сверху' : ' экономии'));
      return '<div class="calc-target"><span class="calc-target__cap">' + esc(cap) + '</span><span class="calc-target__value">' + esc(short(value)) + '</span>' +
        '<span class="calc-target__status ' + (diff > 0 ? 'bad' : (diff < 0 ? 'ok' : '')) + '">' + esc(status) + '</span></div>';
    }
    var html = card('2026: ставка ' + fmtDec.format(w.rate_pct) + '%', w.total, null) + card('2027: ' + w.same_object.title, w.same_object.total, w.same_object.diff);
    if (w.best.title !== w.same_object.title) html += card('2027: ' + w.best.title, w.best.total, w.best.diff);
    $('taxWas').innerHTML = html;
  }

  function renderDocs(d, best) {
    var docs = d.sensitivity.documents;
    $('taxDocsBlock').hidden = !docs;
    if (!docs) return;
    var sw = docs.switches[0];
    var border = d.sensitivity.vat_share_border_pct;
    $('taxDocsLead').textContent = nb((sw
      ? 'Сейчас дешевле ' + best.title + '. Если документы есть меньше чем на ' + sw.below_pct + '% ваших расходов, дешевле станет ' + sw.title + '.'
      : best.title + ': дешевле всего даже тогда, когда документов вдвое меньше.') +
      (border ? ' НДС 22% на УСН выгоднее пониженной ставки, если с НДС куплено не меньше ' + border + '% расходов.' : ''));
    $('taxDocs').innerHTML = '<div class="calc-models__wrap"><table><thead><tr><th>Расходов с документами</th><th>Дешевле всего</th><th>Платёж</th><th class="tax-cur">На ' + esc(best.title) + '</th></tr></thead><tbody>' +
      docs.rows.map(function (r) {
        return '<tr class="' + (r.documented_pct === 100 ? 'cur' : '') + '"><td>' + (r.documented_pct === 100 ? 'Все' : r.documented_pct + '%') + '</td><td>' + esc(r.best.title) +
          '</td><td>' + esc(short(r.best.total)) + '</td><td class="tax-cur">' + (r.current_total == null ? '—' : esc(short(r.current_total))) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  function renderLimits(rows, stock) {
    $('taxLimitsLead').textContent = 'Самый дешёвый режим до предела и сразу после него: за полный год, при вашей доле расходов' + (stock > 0 ? ' и без остатка 2026 года.' : '.');
    $('taxLimits').innerHTML = rows.map(function (r) {
      var mln = fmtInt.format(r.limit / 1e6) + NB + 'млн' + NB + '₽';
      return '<div class="tax-limit"><h3>' + esc(mln + '. ' + r.title) + '</h3><p>' + esc(r.text) + '</p>' +
        '<dl><div><dt>До ' + esc(mln) + '</dt><dd>' + esc(r.below.title + ', ' + short(r.below.total)) + '</dd></div>' +
        '<div><dt>Чуть больше</dt><dd>' + esc(r.above.title + ', ' + short(r.above.total)) + '</dd></div></dl></div>';
    }).join('');
  }

  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  function renderSteps(steps) {
    $('taxSteps').innerHTML = steps.map(function (s) {
      var m = s.date && s.date.split('-');
      var when = m ? 'До ' + Number(m[2]) + ' ' + MONTHS[Number(m[1]) - 1] + ' ' + m[0] : s.when;
      return '<li><span class="tax-steps__when">' + esc(when) + '</span><div><b>' + esc(s.title) + '</b>' + (s.for_best ? tag('ваш случай', 'tax-tag--best') : '') +
        '<p>' + esc(s.text) + '</p></div></li>';
    }).join('');
  }

  function render(d) {
    var open = d.regimes.filter(function (r) { return r.available; });
    var max = open[open.length - 1].total || 1;
    renderBest(d, open);
    $('taxVatNote').textContent = nb(d.vat_note);
    $('taxList').innerHTML = d.regimes.map(function (r, i) { return renderRow(r, i, max, d.inputs.entity === 'ip'); }).join('');
    $('taxResale').innerHTML = d.not_for_resale.map(function (r) { return '<b>' + esc(r.title) + '.</b> ' + esc(r.reason); }).join(' ');
    renderWas(d);
    renderDocs(d, open[0]);
    renderLimits(d.sensitivity.turnover, d.inputs.paid_stock);
    renderSteps(d.steps);
    $('taxAssume').innerHTML = d.assumptions.map(function (a) { return '<li>' + esc(a) + '</li>'; }).join('');
    result.hidden = false;
  }

  /* A reload may keep typed values: without this the labels and the example note would lie. */
  form.reset();
  showPeriod();
  syncFields();
  submit(false);
})();
