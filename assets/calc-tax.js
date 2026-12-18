/* ============================================================
   Расчётус — калькулятор налоговых режимов 2027 (/calculator/nalogi/)
   Rates, limits and formulas live on the server (POST /api/v1/public/tax-calc);
   this file collects the form and the sliders and draws the answer, the chart is in calc-tax-chart.js.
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
  /* One filled article is enough: the total is then their sum and is not typed by hand. */
  function byArticles() { return Object.keys(EXP).some(function (k) { return EXP[k].value.trim() !== ''; }); }
  /* The sum typed in one field outlives the articles: they only cover it. */
  var oneSum = num($('fExp'));
  $('fExp').addEventListener('input', function () { oneSum = num($('fExp')); });
  /* The discount lowers only the platform's deductions, so one sum for all expenses gives a wrong tax. */
  function needArticles() {
    return radio('basis') === 'seller' && Object.keys(EXP).some(function (k) { return num(EXP[k]) === null; });
  }
  var NEED_ARTICLES = 'Для расчёта по вашей цене до скидки заполните все четыре статьи расходов. Если какой-то нет, поставьте 0.';
  /* Documented expenses in rubles of the typed period, salaries aside. */
  function typedExpenses() {
    if (!byArticles()) return num($('fExp')) || 0;
    var sum = 0;
    eachExp(function (el) { sum += num(el) || 0; });
    return radio('unit') === 'pct' ? (num($('fTurnover')) || 0) * sum / 100 : sum;
  }

  form.querySelectorAll('[data-money]').forEach(function (el) { el.addEventListener('input', function () { group(el); }); });
  eachExp(function (el) { el.addEventListener('input', function () { if (radio('unit') === 'rub') group(el); }); });

  /* ---------- Switches recount what is already typed ---------- */
  form.querySelectorAll('input[name="unit"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var t = num($('fTurnover'));
      var toRub = radio('unit') === 'rub';
      eachExp(function (el) {
        var v = num(el);
        if (v === null || !t) { if (!t) el.value = ''; return; }
        if (toRub) setMoney(el, v * t / 100); else el.value = fmtDec.format(v / t * 100).replace(SPACES, '');
      });
    });
  });
  var TIPS = {
    buyer: 'Ваша цена 1 000 ₽, скидка площадки 200 ₽, покупатель заплатил 800 ₽ — вводите 800. На УСН 6% налог будет 48 ₽, а не 60. Ozon: «Реализовано на сумму» минус возвраты, плюс выплаты партнёров и компенсации. WB: строка «Продажа». «К перечислению» не подходит: это деньги уже после удержаний',
    seller: 'Продажи по вашей цене до СПП и скидки Ozon, за вычетом возвратов. Скидку укажите рядом: калькулятор сам посчитает, сколько заплатили покупатели',
    expenses: 'Всё, на что есть документы: закупка с доставкой до склада, удержания площадок (комиссия, логистика, хранение, эквайринг), реклама, упаковка, аренда, сервисы. Зарплату сюда не включайте, она указывается отдельно в «Уточнить»',
    expensesSeller: ' Удержания берите от вашей цены, до скидки: её калькулятор вычтет сам',
    marketBuyer: 'Сколько площадка удержала на деле: комиссия уже за вычетом скидки, логистика, хранение, эквайринг. Без рекламы',
    marketSeller: 'Комиссия от вашей цены, до скидки, плюс логистика, хранение, эквайринг. Скидку калькулятор вычтет сам. Без рекламы'
  };
  function showLabels() {
    var seller = radio('basis') === 'seller';
    var period = radio('period') === 'month' ? ' за месяц, ₽' : ' за год, ₽';
    $('turnoverLabel').textContent = (seller ? 'Продажи по вашей цене' : 'Оборот') + period;
    $('turnoverLabel').setAttribute('data-tip', TIPS[seller ? 'seller' : 'buyer']);
    $('turnoverHint').textContent = seller ? 'До СПП и скидки Ozon, без возвратов' : 'Деньги покупателей после скидки площадки';
    $('expLabel').textContent = 'Расходы по документам' + period;
    $('expLabel').setAttribute('data-tip', TIPS.expenses + (seller ? '.' + TIPS.expensesSeller : ''));
    $('marketLabel').setAttribute('data-tip', TIPS[seller ? 'marketSeller' : 'marketBuyer']);
    $('discountField').hidden = !seller;
  }
  form.querySelectorAll('input[name="basis"]').forEach(function (r) { r.addEventListener('change', showLabels); });
  form.querySelectorAll('input[name="period"]').forEach(function (r) {
    r.addEventListener('change', function () {
      var k = radio('period') === 'month' ? 1 / 12 : 12;
      var fields = [$('fTurnover'), $('fExp')];
      if (radio('unit') === 'rub') eachExp(function (el) { fields.push(el); });
      fields.forEach(function (el) { var v = num(el); if (v !== null) setMoney(el, v * k); });
      if (oneSum !== null) oneSum *= k;
      showLabels();
    });
  });
  $('fRegime').addEventListener('change', function () {
    var v = $('fRegime').value;
    $('fRate').value = v === 'usn_income' ? '6' : (v === 'usn_income_expense' ? '15' : '');
  });

  $('expOne').addEventListener('click', function () {
    if (oneSum === null) oneSum = typedExpenses();
    eachExp(function (el) { el.value = ''; });
    onEdit();
    $('fExp').focus();
  });

  function syncFields() {
    var articles = byArticles();
    if (!articles && $('fExp').readOnly) { if (oneSum === null) $('fExp').value = ''; else setMoney($('fExp'), oneSum); }
    $('fExp').readOnly = articles;
    $('expOne').textContent = 'Сложено из статей. Ввести одной суммой' + (oneSum === null ? '' : ': ' + rub(oneSum));
    $('expOne').hidden = !articles;
    $('expHint').hidden = articles;
    if (articles) setMoney($('fExp'), typedExpenses());
    var staff = num($('fStaff')) || 0;
    $('fPayroll').disabled = staff < 1;
    var regime = $('fRegime').value;
    $('fRate').disabled = regime !== 'usn_income' && regime !== 'usn_income_expense';

    /* What is left before taxes, so a slip in a field is seen before the calculation. */
    var months = radio('period') === 'month' ? 12 : 1;
    var year = (num($('fTurnover')) || 0) * months;
    var expenses = typedExpenses() * months + (staff > 0 ? num($('fPayroll')) || 0 : 0);
    var left = year - expenses;
    var cut = radio('basis') === 'seller' ? year * (num($('fDiscount')) || 0) / 100 : 0;
    $('expSum').innerHTML = year > 0
      ? (cut ? 'Покупатели заплатят <b>' + esc(short(year - cut)) + '</b>. ' : 'Расходы' + (staff > 0 ? ' с зарплатой' : '') + ' — <b>' + esc(pct(expenses / year * 100)) + '</b> оборота. ') +
        (needArticles() ? '' : 'До налогов остаётся <b class="' + (left < 0 ? 'neg' : '') + '">' + esc(short(left)) + '</b>' + (months > 1 ? ' за год' : '') + '.')
      : '';
  }

  /* ---------- Request ---------- */
  function payload() {
    var staff = num($('fStaff')) || 0;
    var p = {
      entity: radio('entity'), period: radio('period'), expense_unit: byArticles() ? radio('unit') : 'rub',
      turnover: num($('fTurnover')), turnover_basis: radio('basis'), platform_discount_pct: radio('basis') === 'seller' ? num($('fDiscount')) : null,
      income_2026: num($('fPrev')),
      employees: staff, payroll: staff > 0 ? num($('fPayroll')) || 0 : 0,
      vat_share_pct: num($('fVatShare')) || 0,
      regime_2026: $('fRegime').value || null,
      usn_2026_rate: $('fRate').disabled ? null : num($('fRate')),
      paid_stock: num($('fStock')) || 0,
      reduced_vat_since: $('fVatSince').value || null
    };
    /* One sum goes as the platform's deductions: only they shrink by the platform discount, the rest of the law sees the total. */
    if (byArticles()) eachExp(function (el, k) { p[k] = num(el) || 0; });
    else p.marketplace = num($('fExp')) || 0;
    Object.keys(p).forEach(function (k) { if (p[k] === null) delete p[k]; });
    return p;
  }

  var errBox = $('taxError');
  var btn = $('taxBtn');
  var result = $('taxResult');
  var CALM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* Fields in sight; an error in any other opens «Уточнить». */
  var IN_SIGHT = ['entity', 'turnover'];
  function serverError(errors) {
    var key = Object.keys(errors)[0];
    if (key === 'marketplace' && !byArticles()) return 'Проверьте расходы: число от 0 до 2 млрд ₽.';
    if (IN_SIGHT.indexOf(key) < 0) $('taxMore').open = true;
    return errors[key][0];
  }
  function showError(msg) { errBox.textContent = msg; errBox.hidden = false; }
  function setNotice(text, dim) {
    $('taxStale').textContent = nb(text);
    $('taxStale').hidden = !text;
    result.classList.toggle('is-stale', !!dim);
  }

  var EXAMPLE = 'Это пример: ИП без сотрудников, оборот 30 млн ₽, расходы 27,3 млн ₽. Подставьте свои цифры или подвигайте ползунки.';
  var state = { data: null, turnoverRate: 1, request: null, edits: 0 };

  /* who: 'page' — the example on load, 'button' — the form, 'slider' — keeps the axis and stays in place */
  function submit(who) {
    errBox.hidden = true;
    var p = payload();
    if (!p.turnover) { if (who === 'button') showError('Укажите оборот: сколько заплатили покупатели.'); return; }
    if (needArticles()) {
      if (who === 'button') { $('taxMore').open = true; showError(NEED_ARTICLES); }
      return;
    }
    if (who === 'button' && num($('fExp')) === null) { showError('Укажите расходы по документам. Если документов нет, поставьте 0.'); return; }
    if (who === 'slider' && state.data) p.chart_max = state.data.chart.max;
    if (state.request) state.request.abort();
    var request = state.request = new AbortController();
    var sentAt = state.edits;
    if (who !== 'slider') { btn.disabled = true; btn.textContent = 'Считаем…'; }
    var slow = setTimeout(function () { result.classList.add('is-waiting'); }, 350);
    fetch(API + '/public/tax-calc', { method: 'POST', signal: request.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(p) })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        var b = res.body || {};
        if (res.status === 200 && b.data) {
          state.turnoverRate = b.data.inputs.turnover / (p.turnover * (p.period === 'month' ? 12 : 1));
          render(b.data);
          if (state.edits !== sentAt) changed();
          else setNotice(who === 'page' ? EXAMPLE : '', false);
          if (who === 'button') {
            goal('calc_tax_done');
            result.scrollIntoView({ behavior: CALM ? 'auto' : 'smooth', block: 'start' });
          }
          if (who !== 'page') {
            var best = b.data.regimes[0];
            $('taxSay').textContent = nb('Оборот ' + short(b.data.inputs.turnover) + ': выгоднее всего ' + best.title + ', ' + rub(best.total) + '.');
          }
          return;
        }
        if (who === 'page') return;
        var text = b.errors ? serverError(b.errors)
          : res.status === 429 ? 'Слишком много расчётов подряд — подождите минуту и попробуйте снова.'
            : b.error || 'Не удалось выполнить расчёт. Попробуйте ещё раз чуть позже.';
        if (who === 'button') showError(text); else setNotice(text, true);
      })
      .catch(function (e) {
        if (e && e.name === 'AbortError') return;
        var text = 'Нет связи с сервером расчёта. Проверьте интернет и попробуйте снова.';
        if (who === 'button') showError(text); else if (who === 'slider') setNotice(text, true);
      })
      .finally(function () {
        clearTimeout(slow);
        if (state.request !== request) return;
        result.classList.remove('is-waiting');
        btn.disabled = false;
        btn.textContent = 'Сравнить режимы';
      });
  }
  function changed() {
    syncFields();
    showSliders();
    var stop = needArticles();
    if (stop && state.request) state.request.abort();
    if (!result.hidden) setNotice(stop ? NEED_ARTICLES : 'Цифры изменились. Нажмите «Сравнить режимы», чтобы обновить расчёт.', true);
  }
  function onEdit() { state.edits++; mix = null; errBox.hidden = true; changed(); }
  form.addEventListener('submit', function (e) { e.preventDefault(); submit('button'); });
  form.addEventListener('input', onEdit);
  form.addEventListener('change', onEdit);

  /* ---------- Sliders ---------- */
  var chart = window.TaxChart.create({ plot: $('chartPlot'), band: $('chartBand'), legend: $('chartLegend'), axis: $('axisSlider'), table: $('chartTable') });
  form.ownerDocument.querySelectorAll('input[name="chartUnit"]').forEach(function (r) {
    r.addEventListener('change', function () { chart.unit(document.querySelector('input[name="chartUnit"]:checked').value); });
  });

  function setSlider(id, v, out, text) {
    var el = $(id);
    el.value = v;
    el.style.setProperty('--fill', (el.value - el.min) / (el.max - el.min) * 100 + '%');
    $(out).textContent = text;
    el.setAttribute('aria-valuetext', text);
  }
  function yearly() { return (num($('fTurnover')) || 0) * (radio('period') === 'month' ? 12 : 1); }
  function expensePct() { var t = num($('fTurnover')); return t ? typedExpenses() / t * 100 : 0; }
  /* The form is the source of truth: sliders only show it. A value above the slider's end stays in the form. */
  function showSliders() {
    $('sTurnover').disabled = $('sExp').disabled = needArticles();
    var buyers = yearly() * state.turnoverRate;
    setSlider('sTurnover', buyers, 'oTurnover', short(buyers));
    setSlider('sExp', expensePct(), 'oExp', short(expensePct() / 100 * yearly()) + ', ' + pct(expensePct()) + ' оборота');
  }

  /* Expenses at the start of a drag: their share of the turnover and the split between articles, or zero would erase both. */
  var mix = null;
  function keepMix() {
    var total = typedExpenses(), t = num($('fTurnover')) || 0, toRub = radio('unit') === 'pct' ? t / 100 : 1;
    mix = { level: t ? total / t : 0, split: {} };
    eachExp(function (el, k) { mix.split[k] = total ? (num(el) || 0) * toRub / total : 0.25; });
  }
  function writeExpenses() {
    var t = num($('fTurnover')) || 0;
    if (!byArticles()) { oneSum = mix.level * t; setMoney($('fExp'), oneSum); return; }
    eachExp(function (el, k) {
      var part = mix.level * mix.split[k];
      if (radio('unit') === 'pct') el.value = fmtDec.format(part * 100).replace(SPACES, ''); else setMoney(el, part * t);
    });
  }

  var MOVES = {
    /* Expenses keep their share of the turnover, as on the chart. */
    sTurnover: function (v) {
      /* Rounded down: one ruble over a limit would already be the other side of it. */
      setMoney($('fTurnover'), Math.floor(v / state.turnoverRate / (radio('period') === 'month' ? 12 : 1) + 1e-6));
      writeExpenses();
    },
    sExp: function (v) { mix.level = v / 100; writeExpenses(); }
  };

  var waiting = null, waitsSince = 0, moved = false;
  function ask(soon) {
    clearTimeout(waiting);
    var now = Date.now();
    if (!waitsSince) waitsSince = now;
    /* A long drag still refreshes the picture now and then; the turnover needs no server until it stops. */
    var delay = soon && now - waitsSince > 600 ? 0 : 250;
    waiting = setTimeout(function () { waitsSince = 0; submit('slider'); }, delay);
  }
  Object.keys(MOVES).forEach(function (id) {
    var el = $(id);
    el.addEventListener('input', function () {
      if (needArticles()) return;
      if (!moved) { moved = true; goal('calc_tax_slider'); }
      if (!mix) keepMix();
      MOVES[id](Number(el.value));
      state.edits++;
      syncFields();
      showSliders();
      setNotice('', false);
      errBox.hidden = true;
      if (id === 'sTurnover') renderPoint(Number(el.value));
      ask(id !== 'sTurnover');
    });
  });

  /* While the turnover slider moves, the answer and the list come from the points already received. */
  function renderPoint(turnover) {
    var c = state.data && state.data.chart;
    if (!c) return;
    var i = chart.indexOf(turnover), profit = c.profit[i];
    var rows = window.TaxChart.rowsAt(c, i).map(function (r) {
      if (!r.available) return r;
      r.pct_of_turnover = r.total / c.x[i] * 100;
      r.left = profit - r.total;
      r.more_than_profit = r.total > profit;
      return r;
    });
    renderAnswer({ year: state.data.year, best_why: c.why[rows[0].id], regimes: rows, inputs: { entity: state.data.inputs.entity, profit: profit, turnover: turnover } });
    chart.move(turnover, rows[0].total);
  }

  /* ---------- Render ---------- */
  function fact(cap, value, cls) { return '<div><dt>' + esc(cap) + '</dt><dd class="' + (cls || '') + '">' + esc(value) + '</dd></div>'; }
  function tag(text, cls) { return '<span class="tax-tag ' + (cls || '') + '">' + esc(text) + '</span>'; }

  var cardHeight = 0;
  window.addEventListener('resize', function () { cardHeight = 0; $('taxBest').style.minHeight = ''; });

  /* From which documented expenses the winner changes: the server sends the share, here it turns into rubles. */
  function borderText(d, best) {
    var docs = d.sensitivity && d.sensitivity.documents;
    if (!docs) return '';
    var sw = docs.switches[0];
    if (!sw) return 'Останется самым выгодным, даже если расходов по документам будет вдвое меньше.';
    var limit = (d.inputs.expenses - d.inputs.payroll) * sw.below_pct / 100;
    return best.title + ' выгоднее, чем ' + sw.title + ', пока расходы по документам больше примерно ' +
      (limit >= 1e6 ? fmtOne.format(limit / 1e6) + ' млн ₽' : rub(Math.round(limit / 1e4) * 1e4)) + (radio('period') === 'month' ? ' в год' : '') +
      (d.inputs.payroll > 0 ? ', без зарплаты' : '') + (state.turnoverRate < 1 ? ', уже без скидки площадки' : '') + '.';
  }
  /* The share of purchases with VAT is out of sight in the form, but it decides these regimes. */
  function vatText(d, best) {
    return /vat22|osno/.test(best.id) && d.inputs.turnover > d.inputs.profit
      ? 'Считаем, что ' + pct(num($('fVatShare')) || 0) + ' расходов — с НДС 22% и счётом-фактурой. Если у вас иначе, поправьте долю в «Уточнить».' : '';
  }

  function renderBest(d, open) {
    var best = open[0], worst = open[open.length - 1];
    var warn = d.inputs.profit <= 0
      ? 'Расходы не меньше оборота: прибыли нет, а платить всё равно придётся.'
      : (best.more_than_profit ? 'Даже на самом выгодном режиме платёж больше прибыли: магазин уйдёт в минус.' : '');
    $('taxBest').innerHTML =
      '<p class="tax-best__cap">Выгоднее всего в ' + esc(d.year) + ' году при обороте ' + esc(short(d.inputs.turnover)) + '</p>' +
      '<p class="tax-best__title">' + esc(best.title) + '</p>' +
      '<p class="tax-best__sum">' + esc(rub(best.total)) + '</p>' +
      '<p class="tax-best__why">' + esc(d.best_why) + '</p>' +
      [borderText(d, best), vatText(d, best)].map(function (t) { return t && '<p class="tax-best__why">' + esc(t) + '</p>'; }).join('') +
      (warn ? '<p class="tax-best__why neg">' + esc(warn) + '</p>' : '') +
      '<dl class="tax-best__facts">' +
      fact('От оборота', pct(best.pct_of_turnover)) +
      fact('Оборот минус расходы', short(d.inputs.profit), d.inputs.profit < 0 ? 'neg' : '') +
      fact('Останется после налогов', short(best.left), best.left < 0 ? 'neg' : '') +
      (best.total_without_stock != null ? fact('В следующие годы, без остатка', short(best.total_without_stock)) : '') +
      (worst !== best ? fact('Дороже всего: ' + worst.title, short(worst.total)) : '') + '</dl>';
    /* The card never shrinks, or the chart below would jump under the finger. */
    var card = $('taxBest');
    cardHeight = Math.max(cardHeight, card.offsetHeight);
    card.style.minHeight = cardHeight + 'px';
  }

  /* Rows are rebuilt on every step of a slider: the ones the visitor opened stay open. */
  var opened = {};
  $('taxList').addEventListener('toggle', function (e) { if (e.target.dataset && e.target.dataset.id) opened[e.target.dataset.id] = e.target.open; }, true);

  function renderRow(r, i, max, isIp) {
    if (!r.available) {
      return '<div class="tax-row tax-row--off"><span class="tax-row__name">' + esc(r.title) + '</span><span class="tax-row__why">' + esc(r.reason) + '</span></div>';
    }
    var p = r.parts;
    var tags = (i === 0 ? tag('выгоднее всего', 'tax-tag--best') : '') + (r.minimum_tax ? tag('минимальный налог') : '') +
      (r.more_than_profit ? tag('больше прибыли', 'tax-tag--bad') : '');
    var taxName = r.id === 'osno' ? (isIp ? 'НДФЛ' : 'Налог на прибыль') : (r.id.indexOf('ausn') === 0 ? 'Налог АУСН' : 'Налог УСН');
    var parts = !p ? '' : (p.vat || /НДС|ОСНО/.test(r.title) ? fact('НДС', rub(p.vat)) : '') + fact(taxName, rub(p.tax)) +
      (p.own_contributions ? fact('Взносы ИП за себя', rub(p.own_contributions)) : '') +
      (p.staff_contributions ? fact('Взносы за сотрудников', rub(p.staff_contributions)) : '') +
      fact('Останется после налогов', rub(r.left), r.left < 0 ? 'neg' : '');
    return '<details class="tax-row' + (i === 0 ? ' tax-row--best' : '') + '" data-id="' + esc(r.id) + '"' + (opened[r.id] ? ' open' : '') + '><summary>' +
      '<span><span class="tax-row__name">' + esc(r.title) + '</span><span class="tax-row__tags">' + tags + '</span></span>' +
      '<span class="tax-row__track"><span class="tax-row__bar" style="width:' + Math.max(1, r.total / max * 100).toFixed(1) + '%"></span></span>' +
      '<span class="tax-row__sum">' + esc(rub(r.total)) + '</span><span class="tax-row__pct">' + esc(pct(r.pct_of_turnover)) + '</span>' +
      '<span class="tax-row__arrow" aria-hidden="true"></span></summary>' +
      '<div class="tax-row__body"><dl class="tax-parts">' + (parts || fact('Останется после налогов', rub(r.left), r.left < 0 ? 'neg' : '')) + '</dl>' +
      (r.notes || []).map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('') + '</div></details>';
  }

  function renderWas(d) {
    var w = d.was_2026;
    $('taxWasBlock').hidden = !w;
    if (!w) return;
    function card(cap, value, diff) {
      var status = diff == null ? '' : (diff === 0 ? 'столько же' : (diff > 0 ? 'больше на ' : 'меньше на ') + short(Math.abs(diff)));
      return '<div class="calc-target"><span class="calc-target__cap">' + esc(cap) + '</span><span class="calc-target__value">' + esc(short(value)) + '</span>' +
        '<span class="calc-target__status ' + (diff > 0 ? 'bad' : (diff < 0 ? 'ok' : '')) + '">' + esc(status) + '</span></div>';
    }
    var html = card('2026, УСН ' + fmtDec.format(w.rate_pct) + '%', w.total, null) +
      card('2027, если ничего не менять', w.same_object.total, w.same_object.diff);
    if (w.best.title !== w.same_object.title) html += card('2027, ' + w.best.title, w.best.total, w.best.diff);
    $('taxWas').innerHTML = html;
  }

  function renderDocs(d, best) {
    var docs = d.sensitivity.documents;
    $('taxDocsBlock').hidden = !docs;
    if (!docs) return;
    var border = d.sensitivity.vat_share_border_pct;
    $('taxDocsLead').hidden = !border;
    $('taxDocsLead').textContent = border ? nb('НДС 22% на УСН выгоднее пониженной ставки, если с НДС куплено не меньше ' + border + '% расходов.') : '';
    $('taxDocs').innerHTML = '<div class="calc-models__wrap"><table><thead><tr><th>Расходов с документами</th><th>Выгоднее всего</th><th>Платёж</th><th class="tax-cur">На ' + esc(best.title) + '</th></tr></thead><tbody>' +
      docs.rows.map(function (r) {
        return '<tr class="' + (r.documented_pct === 100 ? 'cur' : '') + '"><td>' + (r.documented_pct === 100 ? 'Все' : r.documented_pct + '%') + '</td><td>' + esc(r.best.title) +
          '</td><td>' + esc(short(r.best.total)) + '</td><td class="tax-cur">' + (r.current_total == null ? '—' : esc(short(r.current_total))) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }

  var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  function renderSteps(steps) {
    var mine = steps.filter(function (s) { return s.for_best; });
    $('taxStepsBlock').hidden = !mine.length;
    $('taxSteps').innerHTML = mine.map(function (s) {
      var m = s.date && s.date.split('-');
      var when = m ? 'До ' + Number(m[2]) + ' ' + MONTHS[Number(m[1]) - 1] + ' ' + m[0] : s.when;
      return '<li><span class="tax-steps__when">' + esc(when) + '</span><div><b>' + esc(s.title) + '</b>' +
        '<p>' + esc(s.text) + '</p></div></li>';
    }).join('');
  }

  function renderAnswer(d) {
    var open = d.regimes.filter(function (r) { return r.available; });
    var max = open[open.length - 1].total || 1;
    renderBest(d, open);
    $('taxNow').innerHTML = esc(short(d.inputs.turnover)) + ' → <b>' + esc(open[0].title) + '</b>, <b>' + esc(rub(open[0].total)) + '</b>';
    $('taxList').innerHTML = d.regimes.map(function (r, i) { return renderRow(r, i, max, d.inputs.entity === 'ip'); }).join('');
    return open[0];
  }

  function render(d) {
    var axis = $('sTurnover');
    result.hidden = false;
    state.data = d;
    axis.min = axis.step = d.chart.step;
    axis.max = d.chart.max;
    var best = renderAnswer(d);
    chart.set(d.chart, d.inputs.turnover);
    chart.move(d.inputs.turnover, best.total);
    showSliders();
    renderWas(d);
    renderDocs(d, best);
    renderSteps(d.steps);
  }

  /* A reload may keep typed values: without this the labels and the example note would lie. */
  form.reset();
  document.querySelector('input[name="chartUnit"][value="rub"]').checked = true;
  showLabels();
  syncFields();
  submit('page');
})();
