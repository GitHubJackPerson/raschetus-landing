/* ============================================================
   Расчётус — chart of the tax regime calculator (/calculator/nalogi/)
   Draws the series the server sent: payment of every regime along the yearly turnover.
   No tax math here. Used by calc-tax.js through window.TaxChart.
   ============================================================ */
(function () {
  'use strict';

  /* Each regime keeps its colour and short name whatever its rank is. */
  var SHORT = { usn6: 'УСН 6%', usn15: 'УСН 15%', ausn8: 'АУСН 8%', ausn20: 'АУСН 20%', usn6_vat22: '6%, НДС 22%', usn15_vat22: '15%, НДС 22%', osno: 'ОСНО' };
  var NB = ' ';
  var NS = 'http://www.w3.org/2000/svg';
  var fmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  var fmtInt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });

  function nb(text) { return String(text).replace(/ (?=млн|₽|\d+%)/g, NB); }
  function mln(v) { return fmt.format(v / 1e6) + NB + 'млн' + NB + '₽'; }
  function money(v) { return v >= 1e6 ? mln(v) : fmtInt.format(v) + NB + '₽'; }
  function color(id) { return 'var(--tx-' + id.replace('_', '-') + ')'; }

  function el(name, attrs, parent) {
    var node = document.createElementNS(NS, name);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(node);
    return node;
  }
  function html(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function niceStep(max, count) {
    var raw = max / count, pow = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / pow;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
  }

  /* Title and closing reason of a regime at a point: the server sends only their changes. */
  function stateAt(regime, i) {
    var found = null;
    regime.states.forEach(function (s) { if (s.from <= i) found = s; });
    return found;
  }
  function nearest(xs, v) {
    var lo = 0, hi = xs.length - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (xs[mid] <= v) lo = mid; else hi = mid; }
    return v - xs[lo] <= xs[hi] - v ? lo : hi;
  }
  /* Regimes at a point, cheapest first; the closed ones go last. */
  function rowsAt(data, i) {
    var open = [], closed = [];
    data.regimes.forEach(function (r) {
      var s = stateAt(r, i);
      if (!s) return;
      if (r.totals[i] == null) closed.push({ id: r.id, title: s.title, available: false, reason: s.reason });
      else open.push({ id: r.id, title: s.title, available: true, total: r.totals[i], minimum_tax: r.minimum.indexOf(i) >= 0 });
    });
    open.sort(function (a, b) { return a.total - b.total; });
    return open.concat(closed);
  }

  function create(nodes) {
    var plot = nodes.plot, band = nodes.band, axis = nodes.axis;
    var data = null, here = 0, unit = 'rub';
    var geo = null, marker = null, cross = null;
    var tip = html('div', 'tax-tip');
    tip.hidden = true;

    function value(r, i) { return unit === 'rub' ? r.totals[i] : r.totals[i] / data.x[i] * 100; }
    function yText(v) { return unit === 'rub' ? fmt.format(v / 1e6) + (v === 0 || geo.phone ? '' : NB + 'млн') : fmt.format(v) + '%'; }

    function path(r, from, to) {
      var d = '', pen = false;
      for (var i = from; i <= to; i++) {
        if (r.totals[i] == null) { pen = false; continue; }
        d += (pen ? 'L' : 'M') + geo.x(data.x[i]).toFixed(1) + ' ' + geo.y(value(r, i)).toFixed(1);
        pen = true;
      }
      return d;
    }

    function measure() {
      var w = Math.max(280, plot.clientWidth), phone = w < 560;
      var m = { l: phone ? 32 : 54, r: phone ? 88 : 132, t: 40, b: 24 };
      var h = phone ? 310 : 400;
      var top = 0;
      data.regimes.forEach(function (r) {
        r.totals.forEach(function (t, i) {
          /* Below 5% of the axis fixed contributions blow the percent up and would flatten everything else. */
          if (t != null && (unit === 'rub' || data.x[i] >= data.max * 0.05)) top = Math.max(top, value(r, i));
        });
      });
      var step = niceStep(top, 5), max = Math.ceil(top / step - 1e-9) * step;
      geo = { w: w, h: h, m: m, phone: phone, step: step, max: max,
        x: function (v) { return m.l + v / data.max * (w - m.l - m.r); },
        y: function (v) { return h - m.b - v / max * (h - m.t - m.b); } };
    }

    function text(parent, x, y, cls, content, anchor) {
      var t = el('text', { x: x, y: y, class: cls, 'text-anchor': anchor || 'start' }, parent);
      t.textContent = content;
      return t;
    }

    function drawFrame(svg) {
      var m = geo.m, right = geo.w - m.r;
      for (var v = 0; v <= geo.max + 1e-9; v += geo.step) {
        el('line', { x1: m.l, x2: right, y1: geo.y(v), y2: geo.y(v), class: v === 0 ? 'tc-base' : 'tc-grid' }, svg);
        text(svg, m.l - 8, geo.y(v) + 4, 'tc-tick', yText(v), 'end');
      }
      if (geo.phone && unit === 'rub') text(svg, 0, m.t - 16, 'tc-tick', 'млн' + NB + '₽');
      for (var k = 0; k <= 5; k++) {
        var x = data.max / 5 * k;
        text(svg, geo.x(x), geo.h - 6, 'tc-tick', k === 5 ? fmt.format(x / 1e6) + NB + 'млн' : fmt.format(x / 1e6), 'middle');
      }
      var taken = 0;
      data.limits.forEach(function (l) {
        /* On a long axis the two limits stand close: the next name goes a row up. */
        var lx = geo.x(l.value), up = lx < taken ? 14 : 0;
        el('line', { x1: lx, x2: lx, y1: m.t - 24 - up, y2: geo.h - m.b, class: 'tc-limit' }, svg);
        var name = text(svg, lx + 5, m.t - 16 - up, 'tc-limit-name', fmt.format(l.value / 1e6) + NB + 'млн: ' + (geo.phone ? l.title.split(' на ')[0] : l.title));
        taken = lx + 10 + name.getComputedTextLength();
      });
    }

    function drawLines(svg) {
      var clip = 'tc-clip';
      var defs = el('defs', {}, svg), cp = el('clipPath', { id: clip }, defs);
      el('rect', { x: geo.m.l, y: geo.m.t - 2, width: geo.w - geo.m.l - geo.m.r + 2, height: geo.h - geo.m.t - geo.m.b + 4 }, cp);
      var g = el('g', { 'clip-path': 'url(#' + clip + ')' }, svg);
      var last = data.x.length - 1;
      data.regimes.forEach(function (r) { el('path', { d: path(r, 0, last), class: 'tc-line' }, g).style.stroke = color(r.id); });
      data.best.forEach(function (b) {
        var r = data.regimes.filter(function (q) { return q.id === b.id; })[0];
        var p = el('path', { d: path(r, data.x.indexOf(b.from), data.x.indexOf(b.to)), class: 'tc-best' }, g);
        p.style.stroke = color(b.id);
      });
    }

    function drawNames(svg) {
      var right = geo.w - geo.m.r, gap = 15, cut = [], atEnd = [], last = data.x.length - 1;
      data.regimes.forEach(function (r) {
        var i = last;
        while (i >= 0 && r.totals[i] == null) i--;
        if (i < 0) return;
        var p = { r: r, x: geo.x(data.x[i]), y: Math.max(geo.m.t, geo.y(value(r, i))) };
        if (i === last) { atEnd.push(p); return; }
        /* A line the law cuts short is named where it stops. */
        cut.push(p);
        el('circle', { cx: p.x, cy: p.y, r: 4, class: 'tc-end' }, svg).style.fill = color(r.id);
      });
      cut.sort(function (a, b) { return a.y - b.y; });
      cut.forEach(function (p, i) {
        p.ly = i ? Math.max(p.y, cut[i - 1].ly + gap) : p.y;
        text(svg, p.x + 9, p.ly + 4, 'tc-name', SHORT[p.r.id]);
      });
      atEnd.sort(function (a, b) { return a.y - b.y; });
      atEnd.forEach(function (p, i) { p.ly = i ? Math.max(p.y, atEnd[i - 1].ly + gap) : p.y; });
      var over = atEnd.length ? atEnd[atEnd.length - 1].ly - (geo.h - geo.m.b - 4) : 0;
      for (var j = atEnd.length - 1; j >= 0 && over > 0; j--) {
        atEnd[j].ly = Math.min(atEnd[j].ly, j === atEnd.length - 1 ? geo.h - geo.m.b - 4 : atEnd[j + 1].ly - gap);
      }
      atEnd.forEach(function (p) {
        el('path', { d: 'M' + (right + 1) + ' ' + p.y + 'L' + (right + 7) + ' ' + p.ly, class: 'tc-lead' }, svg);
        var dot = el('circle', { cx: right + 10, cy: p.ly, r: 3, class: 'tc-key' }, svg);
        dot.style.fill = color(p.r.id);
        var title = stateAt(p.r, last).title.replace(' и НДС ', ', НДС ');
        text(svg, right + 16, p.ly + 4, 'tc-name', nb(geo.phone ? SHORT[p.r.id] : title));
      });
    }

    function drawMarker(svg) {
      marker = el('g', { class: 'tc-here' }, svg);
      el('line', { y1: geo.m.t - 6, y2: geo.h - geo.m.b, x1: 0, x2: 0 }, marker);
      marker.dot = el('circle', { r: 5.5, cx: 0 }, marker);
      marker.label = text(marker, 0, geo.m.t + 8, 'tc-here-name', 'вы здесь');
      cross = el('line', { y1: geo.m.t, y2: geo.h - geo.m.b, class: 'tc-cross', visibility: 'hidden' }, svg);
    }

    function drawBand() {
      band.textContent = '';
      band.style.marginLeft = geo.m.l + 'px';
      band.style.marginRight = geo.m.r + 'px';
      var legend = nodes.legend;
      legend.textContent = '';
      data.best.forEach(function (b, i) {
        var from = i ? geo.x(b.from) : geo.x(0), next = data.best[i + 1];
        var to = next ? geo.x(next.from) : geo.x(data.max);
        var seg = html('span', 'tax-band__seg');
        seg.style.left = (from - geo.m.l) + 'px';
        seg.style.width = Math.max(2, to - from - (next ? 2 : 0)) + 'px';
        seg.style.background = color(b.id);
        seg.style.color = 'var(--tx-ink-' + b.id.replace('_', '-') + ')';
        var name = html('span', null, SHORT[b.id]);
        seg.appendChild(name);
        band.appendChild(seg);
        if (name.offsetWidth + 12 > seg.offsetWidth) name.remove();

        var r = data.regimes.filter(function (q) { return q.id === b.id; })[0];
        var item = html('span', 'tax-band__item');
        var key = html('i');
        key.style.background = color(b.id);
        item.appendChild(key);
        var till = fmt.format(Math.round(b.to / 1e5) / 10), since = fmt.format(Math.round(b.from / 1e5) / 10);
        var range = data.best.length === 1 ? 'при любом обороте' : !i ? 'до ' + till + ' млн ₽' : !next ? 'от ' + since + ' млн ₽' : since + '–' + till + ' млн ₽';
        item.appendChild(document.createTextNode(nb(range + ' — ' + stateAt(r, data.x.indexOf(b.to)).title)));
        legend.appendChild(item);
      });
      if (legend.firstChild) legend.insertBefore(html('span', 'tax-band__cap', 'Выгоднее всего:'), legend.firstChild);
      /* The thumb's centre runs over the axis: its travel is shorter than the input by one thumb. */
      var thumb = 24;
      axis.style.marginLeft = (geo.x(data.step) - thumb / 2) + 'px';
      axis.style.width = (geo.x(data.max) - geo.x(data.step) + thumb) + 'px';
    }

    function drawTable() {
      var table = html('table'), head = html('tr'), body = html('tbody'), thead = html('thead');
      head.appendChild(html('th', null, 'Оборот'));
      data.regimes.forEach(function (r) { head.appendChild(html('th', null, nb(SHORT[r.id]))); });
      thead.appendChild(head);
      [0.05, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1].forEach(function (share) {
        var i = nearest(data.x, data.max * share), tr = html('tr');
        tr.appendChild(html('td', null, mln(data.x[i])));
        data.regimes.forEach(function (r) { tr.appendChild(html('td', null, r.totals[i] == null ? '—' : money(r.totals[i]))); });
        body.appendChild(tr);
      });
      table.appendChild(thead);
      table.appendChild(body);
      var wrap = html('div', 'calc-models__wrap');
      wrap.appendChild(table);
      nodes.table.textContent = '';
      nodes.table.appendChild(wrap);
    }

    function draw() {
      if (!data || !plot.clientWidth) return;
      measure();
      plot.textContent = '';
      var svg = el('svg', { width: geo.w, height: geo.h, viewBox: '0 0 ' + geo.w + ' ' + geo.h, role: 'img' }, plot);
      svg.setAttribute('aria-label', 'Сколько платить на каждом налоговом режиме при обороте до ' + mln(data.max) + '. Отрезки с самым выгодным режимом перечислены под графиком, суммы — в таблице ниже.');
      drawFrame(svg);
      drawLines(svg);
      drawNames(svg);
      drawMarker(svg);
      plot.appendChild(tip);
      drawBand();
      drawTable();
      move(here);
    }

    /* The marker: exact turnover, height of the cheapest line at the nearest point. */
    function move(turnover, bestTotal) {
      here = turnover;
      if (!geo || !marker) return;
      var i = nearest(data.x, turnover), rows = rowsAt(data, i);
      var total = bestTotal != null ? bestTotal : rows[0].total;
      var x = geo.x(Math.min(turnover, data.max));
      var y = Math.max(geo.m.t, geo.y(unit === 'rub' ? total : total / Math.max(1, turnover) * 100));
      marker.setAttribute('transform', 'translate(' + x.toFixed(1) + ' 0)');
      marker.dot.setAttribute('cy', y.toFixed(1));
      marker.dot.style.fill = color(rows[0].id);
      var flip = x > geo.w - geo.m.r - 60;
      marker.label.setAttribute('x', flip ? -7 : 7);
      marker.label.setAttribute('text-anchor', flip ? 'end' : 'start');
    }

    function showTip(ev) {
      if (!data || !geo) return;
      var box = plot.getBoundingClientRect(), px = ev.clientX - box.left;
      var v = (px - geo.m.l) / (geo.w - geo.m.l - geo.m.r) * data.max;
      if (v < -data.max * 0.02 || v > data.max * 1.02) { hideTip(); return; }
      var i = nearest(data.x, v), x = geo.x(data.x[i]);
      cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible');
      tip.textContent = '';
      tip.appendChild(html('p', 'tax-tip__head', 'Оборот ' + mln(data.x[i])));
      rowsAt(data, i).filter(function (r) { return r.available; }).forEach(function (r) {
        var row = html('p', 'tax-tip__row'), key = html('i');
        key.style.background = color(r.id);
        row.appendChild(key);
        row.appendChild(html('b', null, unit === 'rub' ? money(r.total) : fmt.format(r.total / data.x[i] * 100) + '%'));
        row.appendChild(html('span', null, nb(geo.phone ? SHORT[r.id] : r.title)));
        tip.appendChild(row);
      });
      tip.hidden = false;
      var tw = tip.offsetWidth, left = x + 14;
      if (left + tw > geo.w) left = x - tw - 14;
      tip.style.left = Math.max(0, Math.min(left, geo.w - tw)) + 'px';
      tip.style.top = geo.m.t + 'px';
    }
    function hideTip() { tip.hidden = true; if (cross) cross.setAttribute('visibility', 'hidden'); }

    plot.addEventListener('pointermove', showTip);
    plot.addEventListener('pointerdown', showTip);
    plot.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') hideTip(); });
    document.addEventListener('pointerdown', function (ev) { if (!plot.contains(ev.target)) hideTip(); });
    var width = 0;
    if (window.ResizeObserver) {
      new ResizeObserver(function () { if (plot.clientWidth !== width) { width = plot.clientWidth; draw(); } }).observe(plot);
    } else {
      window.addEventListener('resize', draw);
    }

    return {
      set: function (next, turnover) { data = next; here = turnover; hideTip(); draw(); },
      move: move,
      unit: function (next) { unit = next; hideTip(); draw(); },
      indexOf: function (turnover) { return nearest(data.x, turnover); }
    };
  }

  window.TaxChart = { create: create, rowsAt: rowsAt };
})();
