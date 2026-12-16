/* ============================================================
   Расчётус — калькулятор прибыли Wildberries (/calculator/wb/)
   All formulas live on the server (POST /api/v1/public/unit-calc/wb);
   this file only collects the form, looks up subjects and cards, renders the answer.
   ============================================================ */
(function () {
  'use strict';

  /* Production API; ?api=… only on localhost: on raschetus.ru a crafted link could point the page at a foreign server. */
  var API = 'https://mp.raschetus.ru/api/v1';
  try {
    var qApi = new URLSearchParams(location.search).get('api');
    if (qApi && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) API = qApi.replace(/\/+$/, '');
  } catch (e) {}
  var BASE = API + '/public/unit-calc/wb';

  var $ = function (id) { return document.getElementById(id); };
  function goal(name) { try { if (typeof ym === 'function') ym(112116470, 'reachGoal', name, { marketplace: 'wb' }); } catch (e) {} }

  /* ---------- Theme and the help popup (as on the Ozon page) ---------- */
  var themeBtn = $('themeToggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var light = document.documentElement.classList.toggle('light');
      try { localStorage.setItem('rsh-theme', light ? 'light' : 'dark'); } catch (e) {}
    });
  }
  var helpEl = $('calcHelp');
  if (helpEl && $('calcHelpBtn')) {
    $('calcHelpBtn').addEventListener('click', function () { helpEl.hidden = false; });
    helpEl.addEventListener('click', function (e) { if (e.target.hasAttribute('data-close')) helpEl.hidden = true; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !helpEl.hidden) helpEl.hidden = true; });
  }

  /* ---------- Formatting ---------- */
  var fmtRub = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2, minimumFractionDigits: 0 });
  var fmtInt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
  /* Server text goes into innerHTML only escaped */
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function rub(v) { return fmtRub.format(Math.abs(v) < 0.005 ? 0 : v) + ' ₽'; }
  function pct(v) { return fmtRub.format(v) + '%'; }
  function num(el) {
    var v = parseFloat(String(el.value).replace(',', '.'));
    return isFinite(v) ? v : null;
  }
  var MODEL_NAMES = { fbw: 'Склад WB (FBW)', fbs: 'Маркетплейс (FBS)', dbs: 'Витрина (DBS)' };

  /* ---------- Subject autocomplete ---------- */
  var typeInput = $('fType');
  var typeDrop = $('typeDrop');
  var typeField = typeInput.closest('.calc-field--type');
  var chosen = null; /* {id, name, parent, commission_pct, default_buyout_pct} */
  var acTimer = null;
  var acAbort = null;

  function closeDrop() { typeDrop.hidden = true; typeDrop.textContent = ''; }

  function subjectHint(s) {
    var parts = [s.parent ? s.parent + ' › ' + s.name : s.name];
    var c = s.commission_pct || {};
    if (c.fbw != null) parts.push('комиссия Склад WB ' + pct(c.fbw));
    if (c.fbs != null) parts.push('Маркетплейс ' + pct(c.fbs));
    return parts.join(' · ');
  }

  /* The subject's fact buyout (server: subject → category → all WB shops) fills the field until the visitor edits it */
  var buyoutTouched = false;
  $('fBuyout').addEventListener('input', function () { buyoutTouched = true; });
  function fillBuyout() {
    var b = chosen && chosen.default_buyout_pct;
    var v = b && b[$('fModel').value === 'fbs' ? 'fbs' : 'fbw'];
    if (v == null || buyoutTouched) return;
    $('fBuyout').value = v;
    var label = document.querySelector('label[for="fBuyout"]');
    if (label) label.setAttribute('data-tip', 'Доля заказов, которые покупатели выкупают. Подставлен фактический выкуп по предмету «' + chosen.name + '» у продавцов WB — ' + v + '%');
  }

  function choose(s) {
    chosen = s;
    typeInput.value = s.name;
    typeField.classList.add('ok');
    $('typeHint').textContent = subjectHint(s);
    fillBuyout();
    closeDrop();
  }

  function renderDrop(items) {
    typeDrop.textContent = '';
    if (!items.length) {
      var d = document.createElement('div');
      d.className = 'calc-type-empty';
      d.textContent = 'Ничего не нашлось — попробуйте другое слово';
      typeDrop.appendChild(d);
    }
    items.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'calc-type-opt';
      var name = document.createElement('span');
      var sub = document.createElement('small');
      name.textContent = it.name;
      sub.textContent = it.parent || '';
      b.appendChild(name);
      b.appendChild(sub);
      b.addEventListener('click', function () { choose(it); });
      typeDrop.appendChild(b);
    });
    typeDrop.hidden = false;
  }

  function searchSubjects(q, done) {
    if (acAbort) acAbort.abort();
    acAbort = new AbortController();
    fetch(BASE + '/subjects?q=' + encodeURIComponent(q), { signal: acAbort.signal, headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : { data: [] }; })
      .then(function (j) { done(j.data || []); })
      .catch(function () { /* aborted or offline: nothing to show */ });
  }

  typeInput.addEventListener('input', function () {
    chosen = null;
    typeField.classList.remove('ok');
    $('typeHint').textContent = '';
    var q = typeInput.value.trim();
    clearTimeout(acTimer);
    if (q.length < 2) { closeDrop(); return; }
    acTimer = setTimeout(function () { searchSubjects(q, renderDrop); }, 250);
  });
  document.addEventListener('click', function (e) {
    if (!typeDrop.hidden && !typeDrop.contains(e.target) && e.target !== typeInput) closeDrop();
  });
  typeInput.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrop(); });

  /* ---------- «Рассчитать по артикулу» ---------- */
  var articleBtn = $('articleBtn');
  var articleHint = $('articleHint');
  function lookupArticle() {
    var q = $('fArticle').value.trim();
    if (!q) { articleHint.textContent = 'Вставьте артикул WB или ссылку на товар'; return; }
    articleBtn.disabled = true;
    articleBtn.textContent = 'Ищем…';
    fetch(BASE + '/card?q=' + encodeURIComponent(q), { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        var c = res.body && res.body.data;
        if (res.status !== 200 || !c) {
          articleHint.textContent = (res.body && res.body.error) || 'Не удалось открыть карточку — заполните поля вручную';
          return;
        }
        if (c.length_cm && c.width_cm && c.height_cm) {
          $('fLen').value = c.length_cm; $('fWid').value = c.width_cm; $('fHei').value = c.height_cm; $('fVol').value = '';
        }
        var filled = c.length_cm ? 'предмет и габариты' : 'предмет';
        if (c.subject) {
          searchSubjects(c.subject.name, function (items) {
            var hit = items.filter(function (it) { return it.id === c.subject.id; })[0];
            choose(hit || { id: c.subject.id, name: c.subject.name, parent: c.subject.parent, commission_pct: {} });
          });
        } else {
          filled = c.length_cm ? 'габариты' : '';
          typeInput.value = c.subject_name || '';
        }
        articleHint.textContent = filled
          ? 'Подставили ' + filled + ' из карточки «' + (c.name || c.nm) + '»'
          : 'В карточке нет предмета и габаритов — заполните поля вручную';
        goal('calc_article');
      })
      .catch(function () { articleHint.textContent = 'Нет связи с сервером — заполните поля вручную'; })
      .finally(function () { articleBtn.disabled = false; articleBtn.textContent = 'Подставить'; });
  }
  articleBtn.addEventListener('click', lookupArticle);
  $('fArticle').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); lookupArticle(); } });

  /* ---------- Mode, model and tax fields ---------- */
  function mode() { return document.querySelector('input[name="calcMode"]:checked').value; }
  function syncMode() {
    var byMargin = mode() === 'price';
    $('priceField').hidden = byMargin;
    $('marginField').hidden = !byMargin;
  }
  document.querySelectorAll('input[name="calcMode"]').forEach(function (r) { r.addEventListener('change', syncMode); });

  $('fModel').addEventListener('change', function () {
    var v = $('fModel').value;
    $('ownDeliveryField').hidden = v !== 'dbs';
    fillBuyout();
  });

  var taxRegime = $('fTaxRegime');
  var TAX_DEFAULTS = { usn_income: 6, usn_income_expense: 15, ausn_income: 8, ausn_income_expense: 20, osno: 25 };
  function syncTax() {
    var r = taxRegime.value;
    $('fTaxRate').disabled = r === 'none';
    $('fVatRate').disabled = !(r === 'usn_income' || r === 'usn_income_expense' || r === 'osno');
  }
  taxRegime.addEventListener('change', function () {
    if (TAX_DEFAULTS[taxRegime.value] != null) $('fTaxRate').value = TAX_DEFAULTS[taxRegime.value];
    syncTax();
  });
  syncTax();

  /* ---------- Payload, share link ---------- */
  var FIELDS = { price: 'fPrice', target_margin_pct: 'fMargin', cost_price: 'fCost', length_cm: 'fLen', width_cm: 'fWid', height_cm: 'fHei',
    volume_l: 'fVol', own_delivery: 'fOwnDelivery', buyout_pct: 'fBuyout', returns_pct: 'fReturns', drr_pct: 'fDrr',
    turnover_days: 'fTurnover', tax_rate_pct: 'fTaxRate', vat_rate_pct: 'fVatRate', batch_units: 'fBatch', batch_days: 'fBatchDays',
    target_monthly_profit: 'fMonthly' };

  function buildPayload() {
    var p = { subject_id: chosen ? chosen.id : null, mode: mode(), model: $('fModel').value, tax_regime: taxRegime.value, oversize: $('fOversize').checked };
    /* An untouched buyout field is left to the server: it picks the fact buyout of the subject for each model it compares */
    Object.keys(FIELDS).forEach(function (k) { p[k] = num($(FIELDS[k])); });
    if (!buyoutTouched) delete p.buyout_pct;
    if (p.mode === 'profit') { delete p.target_margin_pct; } else { delete p.price; }
    if (p.mode === 'profit') p.target_margin_pct = num($('fTargetMargin'));
    if (p.volume_l && p.volume_l > 0) { delete p.length_cm; delete p.width_cm; delete p.height_cm; } else { delete p.volume_l; }
    if (p.model !== 'dbs') delete p.own_delivery;
    if (p.tax_regime === 'none') { delete p.tax_rate_pct; delete p.vat_rate_pct; }
    Object.keys(p).forEach(function (k) { if (p[k] === null || p[k] === '') delete p[k]; });
    return p;
  }

  function validate(p) {
    if (!p.subject_id) return 'Выберите предмет из подсказки — от него зависит комиссия WB.';
    if (p.mode === 'profit' && (!p.price || p.price < 1)) return 'Укажите цену с вашей скидкой.';
    if (p.mode === 'price' && p.target_margin_pct == null) return 'Укажите целевую маржу.';
    if (p.cost_price == null) return 'Укажите себестоимость.';
    if (!p.volume_l && !(p.length_cm && p.width_cm && p.height_cm)) return 'Укажите габариты упаковки (Д × Ш × В) или объём в литрах — от них зависят доставка и хранение.';
    return null;
  }

  /* The share link keeps the form in the address: subject id and name plus the typed numbers. */
  function shareUrl(p) {
    var q = new URLSearchParams();
    Object.keys(p).forEach(function (k) { q.set(k, typeof p[k] === 'boolean' ? (p[k] ? '1' : '0') : String(p[k])); });
    if (chosen) q.set('subject', chosen.name);
    return location.origin + location.pathname + '?' + q.toString();
  }

  function restoreFromUrl() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return false; }
    var id = parseInt(q.get('subject_id') || '', 10);
    if (!id) return false;
    Object.keys(FIELDS).forEach(function (k) {
      var v = q.get(k);
      if (v !== null && isFinite(parseFloat(v))) $(FIELDS[k]).value = v;
    });
    if (q.get('buyout_pct') !== null) buyoutTouched = true;
    if (q.get('mode') === 'price') document.querySelector('input[name="calcMode"][value="price"]').checked = true;
    if (MODEL_NAMES[q.get('model')]) $('fModel').value = q.get('model');
    if (TAX_DEFAULTS[q.get('tax_regime')] != null || q.get('tax_regime') === 'none') taxRegime.value = q.get('tax_regime');
    $('fOversize').checked = q.get('oversize') === '1';
    syncMode(); syncTax();
    $('ownDeliveryField').hidden = $('fModel').value !== 'dbs';
    var name = (q.get('subject') || '').slice(0, 120);
    chosen = { id: id, name: name, parent: null, commission_pct: {} };
    typeInput.value = name;
    typeField.classList.add('ok');
    return true;
  }

  /* ---------- Submit ---------- */
  var form = $('calcForm');
  var errBox = $('calcError');
  var btn = $('calcBtn');
  var lastPayload = null;

  function showError(msg) { errBox.textContent = msg; errBox.hidden = false; }

  function submit() {
    errBox.hidden = true;
    var payload = buildPayload();
    var v = validate(payload);
    if (v) { showError(v); return; }
    btn.disabled = true;
    btn.textContent = 'Считаем…';
    fetch(BASE, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().then(function (j) { return { status: r.status, body: j }; }); })
      .then(function (res) {
        if (res.status === 200 && res.body && res.body.data) {
          lastPayload = payload;
          render(res.body.data, payload);
          goal('calc_done');
          return;
        }
        var b = res.body || {};
        if (b.errors) {
          showError(b.errors[Object.keys(b.errors)[0]][0]);
        } else if (res.status === 429) {
          showError('Слишком много расчётов подряд — подождите минуту и попробуйте снова.');
        } else {
          showError(b.error || 'Не удалось выполнить расчёт. Попробуйте ещё раз чуть позже.');
        }
      })
      .catch(function () { showError('Нет связи с сервером расчёта. Проверьте интернет и попробуйте снова.'); })
      .finally(function () { btn.disabled = false; btn.textContent = 'Рассчитать прибыль'; });
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });

  /* ---------- Export and share ---------- */
  $('exportBtn').addEventListener('click', function () {
    if (!lastPayload) return;
    var b = $('exportBtn');
    b.disabled = true;
    fetch(BASE + '/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
      body: JSON.stringify(lastPayload)
    })
      .then(function (r) { if (!r.ok) throw new Error('export'); return r.blob(); })
      .then(function (blob) {
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = 'raschet-pribyli-wb.xlsx';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
        goal('calc_export');
      })
      .catch(function () { showError('Не удалось скачать файл. Попробуйте ещё раз чуть позже.'); })
      .finally(function () { b.disabled = false; });
  });

  $('shareBtn').addEventListener('click', function () {
    if (!lastPayload) return;
    var url = shareUrl(lastPayload);
    var label = $('shareBtn').querySelector('span');
    var done = function () { label.textContent = 'Ссылка скопирована'; setTimeout(function () { label.textContent = 'Поделиться ссылкой'; }, 2500); };
    try { history.replaceState(null, '', url); } catch (e) {}
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(done, function () { window.prompt('Скопируйте ссылку на расчёт', url); });
    } else {
      window.prompt('Скопируйте ссылку на расчёт', url);
    }
    goal('calc_share');
  });

  /* ---------- Render ---------- */
  function posNeg(v) { return v >= 0 ? 'pos' : 'neg'; }
  function kpiCard(label, value, cls, note, tip) {
    return '<div class="calc-kpi" data-tip="' + esc(tip) + '"><div class="calc-kpi__label">' + esc(label) + '</div>' +
      '<div class="calc-kpi__value ' + (cls || '') + '">' + esc(value) + '</div>' +
      (note ? '<div class="calc-kpi__note">' + esc(note) + '</div>' : '') + '</div>';
  }
  function targetCard(cap, value, isNa, status, statusCls, tip) {
    return '<div class="calc-target" data-tip="' + esc(tip) + '">' +
      '<span class="calc-target__cap">' + esc(cap) + '</span>' +
      '<span class="calc-target__value' + (isNa ? ' na' : '') + '">' + esc(value) + '</span>' +
      (status ? '<span class="calc-target__status ' + (statusCls || '') + '">' + esc(status) + '</span>' : '') + '</div>';
  }

  function render(d, payload) {
    var pu = d.per_unit;
    var inp = d.inputs || {};
    var price = inp.price;
    var turnover = payload.turnover_days || 30;

    $('kpiGrid').innerHTML =
      kpiCard('Прибыль с единицы', rub(pu.profit), posNeg(pu.profit), 'после всех расходов' + (payload.tax_regime !== 'none' ? ' и налога' : ''),
        'Цена минус себестоимость, комиссия WB, эквайринг, доставка, невыкупы и возвраты, хранение, реклама и налог') +
      kpiCard('Маржинальность', pct(pu.margin_pct), posNeg(pu.margin_pct), 'от цены продажи', 'Прибыль ÷ цена × 100%') +
      kpiCard('ROI годовых', pct(pu.roi_annual_pct), posNeg(pu.roi_annual_pct), 'при обороте ' + turnover + ' дн',
        'Прибыль ÷ себестоимость × (365 ÷ оборот в днях)') +
      kpiCard(inp.solved_price != null ? 'Цена под маржу' : 'Цена безубыточности',
        inp.solved_price != null ? rub(inp.solved_price) : (d.targets.breakeven_price != null ? rub(d.targets.breakeven_price) : '—'), '',
        inp.solved_price != null ? 'маржа ' + pct(payload.target_margin_pct) : 'прибыль = 0',
        inp.solved_price != null ? 'Цена с вашей скидкой, при которой маржа равна цели' : 'Цена, ниже которой товар в убытке');

    if (!buyoutTouched) $('fBuyout').value = inp.buyout_pct; /* show the buyout the server used */
    var meta = [esc(MODEL_NAMES[inp.model] || ''), 'объём ' + esc(fmtRub.format(inp.volume_l)) + ' л'];
    if (inp.model === 'fbw' || inp.model === 'fbs') {
      meta.push('доставка до покупателя ' + esc(rub(inp.delivery)) + ' за отправку (коэффициент склада ' + esc(fmtRub.format(inp.delivery_coef_pct)) + '%)');
    }
    var BUYOUT_SRC = { subject: 'выкуп предмета у продавцов WB', parent: 'выкуп категории у продавцов WB', all: 'средний выкуп продавцов WB' };
    meta.push('на 100 заказов ' + esc(fmtRub.format(inp.buyout_pct)) + ' выкупов' + (BUYOUT_SRC[inp.buyout_source] ? ' (' + BUYOUT_SRC[inp.buyout_source] + ')' : ''));
    $('calcMeta').innerHTML = meta.join(' · ');
    $('calcMeta').hidden = false;

    var priceRow = null, profitRow = null, expenses = [];
    d.waterfall.forEach(function (row) {
      if (row.key === 'price') priceRow = row; else if (row.key === 'profit') profitRow = row; else expenses.push(row);
    });
    expenses.sort(function (a, b) { return Math.abs(b.value) - Math.abs(a.value); });
    var wf = '<div class="calc-wf__row head"><span></span><span></span><span>на штуку</span><span class="calc-wf__pct">%</span></div>';
    wf += [priceRow].concat(expenses, [profitRow]).filter(Boolean).map(function (row) {
      var isPrice = row.key === 'price', isProfit = row.key === 'profit';
      var w = Math.max(1.5, Math.min(100, row.pct || 0));
      var barCls = isPrice ? 'price' : (isProfit ? (row.value >= 0 ? 'profit-pos' : 'profit-neg') : 'exp');
      return '<div class="calc-wf__row' + (isProfit ? ' total' : '') + '">' +
        '<span class="calc-wf__label">' + esc(row.label) + '</span>' +
        '<span class="calc-wf__track"><span class="calc-wf__bar ' + barCls + '" style="width:' + w.toFixed(1) + '%"></span></span>' +
        '<span class="calc-wf__val ' + (isPrice ? '' : posNeg(row.value)) + '">' + esc((row.value > 0 && !isPrice ? '+' : '') + rub(row.value)) + '</span>' +
        '<span class="calc-wf__pct">' + esc(fmtRub.format(row.pct || 0)) + '%</span></div>';
    }).join('');
    $('waterfall').innerHTML = wf;

    var models = d.models || [];
    $('modelsTable').innerHTML = '<div class="calc-models__wrap"><table><thead><tr><th>Модель</th><th>Комиссия</th>' +
      '<th>Доставка и возвраты</th><th>Хранение</th><th>Прибыль с ед.</th></tr></thead><tbody>' +
      models.map(function (m, i) {
        var own = m.own_delivery_missing ? ' <small>+ ваша доставка</small>' : '';
        return '<tr class="' + (m.model === inp.model ? 'cur' : '') + '"><td>' + esc(MODEL_NAMES[m.model] || m.model) +
          (i === 0 && models.length > 1 && !m.own_delivery_missing ? ' <span class="calc-models__best">выгоднее</span>' : '') + '</td>' +
          '<td>' + esc(pct(m.commission_pct)) + '</td><td>' + esc(rub(m.delivery_and_returns)) + own + '</td>' +
          '<td>' + esc(rub(m.storage)) + '</td><td class="' + (m.own_delivery_missing ? '' : posNeg(m.profit)) + '">' + esc(m.own_delivery_missing ? 'до доставки ' + rub(m.profit) : rub(m.profit)) + '</td></tr>';
      }).join('') + '</tbody></table></div>';

    var t = d.targets || {};
    var NA = 'недостижимо';
    var cards = [];
    cards.push(t.breakeven_price != null
      ? targetCard('Цена безубыточности', rub(t.breakeven_price), false, price >= t.breakeven_price ? 'ваша цена ' + rub(price) + ' — выше ✓' : 'ваша цена ' + rub(price) + ' — ниже, вы в минусе', price >= t.breakeven_price ? 'ok' : 'bad', 'Цена, при которой прибыль на единицу равна нулю')
      : targetCard('Цена безубыточности', '—', true, NA, 'bad', 'Цена, при которой прибыль на единицу равна нулю'));
    if (t.price_for_margin) {
      var pm = t.price_for_margin;
      cards.push(targetCard('Цена для маржи ' + pct(pm.target_margin_pct), pm.price != null ? rub(pm.price) : '—', pm.price == null,
        pm.price == null ? NA : (price >= pm.price ? 'уже достигнуто ✓' : 'сейчас ' + rub(price)), pm.price == null ? 'bad' : (price >= pm.price ? 'ok' : ''),
        'Цена с вашей скидкой, при которой маржинальность достигнет цели'));
    }
    if (t.max_drr_pct != null) {
      var drr = payload.drr_pct || 0;
      cards.push(targetCard('Предел рекламы без убытка', pct(t.max_drr_pct) + ' ДРР', false, drr <= t.max_drr_pct ? 'у вас ' + pct(drr) + ' ✓' : 'у вас ' + pct(drr) + ' — реклама съедает прибыль', drr <= t.max_drr_pct ? 'ok' : 'bad', 'Доля рекламы от заказов, при которой прибыль ещё не уходит в минус'));
    }
    if (t.breakeven_buyout_pct != null) {
      cards.push(targetCard('Выкуп, ниже которого убыток', pct(t.breakeven_buyout_pct), false, 'у вас ' + pct(inp.buyout_pct), inp.buyout_pct >= t.breakeven_buyout_pct ? 'ok' : 'bad', 'Каждый невыкуп стоит доставки в обе стороны'));
    }
    if (t.max_cost_price != null) {
      var cost = payload.cost_price;
      cards.push(targetCard('Предел себестоимости', rub(t.max_cost_price), false, cost <= t.max_cost_price ? 'запас ' + rub(t.max_cost_price - cost) + ' ✓' : 'у вас ' + rub(cost) + ' — дороже', cost <= t.max_cost_price ? 'ok' : 'bad', 'Самая дорогая закупка, при которой вы не уходите в минус'));
    }
    $('targetsGrid').innerHTML = cards.join('');

    var b = d.batch;
    $('batchBlock').hidden = !b;
    if (b) {
      var bc = [];
      if (b.units) {
        $('batchTitle').textContent = 'Партия ' + fmtInt.format(b.units) + ' шт' + (b.days ? ' за ' + b.days + ' дн' : '');
        bc.push(targetCard('Вложения в товар', rub(b.investment), false, '', '', 'Себестоимость × штук в партии'));
        bc.push(targetCard('Выручка', rub(b.revenue), false, '', '', 'Цена × штук в партии'));
        bc.push(targetCard('Прибыль с партии', rub(b.profit), false, '', b.profit >= 0 ? 'ok' : 'bad', 'Прибыль с единицы × штук в партии'));
        if (b.roi_pct != null) bc.push(targetCard('ROI партии', pct(b.roi_pct), false, '', '', 'Прибыль партии ÷ вложения'));
      } else {
        $('batchTitle').textContent = 'Цель в месяц';
      }
      if (b.target_monthly_profit) {
        bc.push(targetCard('Продавать в месяц', b.units_per_month != null ? fmtInt.format(b.units_per_month) + ' шт' : '—', b.units_per_month == null,
          'чтобы зарабатывать ' + rub(b.target_monthly_profit), '', 'Целевая прибыль ÷ прибыль с единицы'));
      }
      $('batchGrid').innerHTML = bc.join('');
    }

    window.renderCalcOffer($('calcOffer'), pu.profit, 'wb');

    var res = $('calcResult');
    res.hidden = false;
    res.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  if (restoreFromUrl()) submit();
})();
