/* Wildberries offer bar above the header on every landing page; hides itself after the offer ends. */
(function () {
  'use strict';
  // Free WB period for every cabinet ends 31.12.2026 MSK (WB_OPEN_TO_ALL).
  var END = new Date('2026-12-31T23:59:59+03:00').getTime();
  var KEY = 'wbfree2026_bar_closed';
  if (Date.now() > END) return;
  try { if (window.sessionStorage.getItem(KEY) === '1') return; } catch (e) { /* storage may be blocked */ }

  var HREF = 'https://mp.raschetus.ru/register?utm_source=site&utm_medium=banner&utm_campaign=wb_free';

  var css = ''
    + '.bf-bar{position:relative;z-index:41;background:#a20d91;color:#fff;font-size:14px;line-height:1.35}'
    + '.bf-bar__in{max-width:var(--maxw);margin:0 auto;padding:9px 48px 9px 20px;display:flex;align-items:center;justify-content:center;gap:6px 14px;flex-wrap:wrap;text-align:center}'
    + '.bf-bar b{font-weight:700}'
    + '.bf-bar__cta{display:inline-flex;align-items:center;padding:4px 12px;border-radius:999px;background:#fff;color:#a20d91;font-weight:600;white-space:nowrap}'
    + '.bf-bar__cta:hover{color:#6e0862}'
    + '.bf-bar__x{position:absolute;right:8px;top:50%;transform:translateY(-50%);width:32px;height:32px;border:0;border-radius:6px;background:transparent;color:inherit;font-size:20px;line-height:1;cursor:pointer;opacity:.8}'
    + '.bf-bar__x:hover{opacity:1;background:rgba(255,255,255,.15)}'
    + '.bf-bar__long{display:inline}.bf-bar__short{display:none}'
    + '@media (max-width:640px){.bf-bar{font-size:13px}.bf-bar__in{padding:7px 40px 7px 12px;gap:4px 10px}.bf-bar__cta{padding:3px 10px}.bf-bar__long{display:none}.bf-bar__short{display:inline}}';

  function mount() {
    var style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    var bar = document.createElement('div');
    bar.className = 'bf-bar';
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Wildberries бесплатно до 31 декабря');
    bar.innerHTML = '<div class="bf-bar__in">'
      + '<span class="bf-bar__long"><b>Wildberries бесплатно до 31 декабря:</b> подключите магазин WB, даже если у вас нет Ozon.</span>'
      + '<span class="bf-bar__short"><b>WB бесплатно до 31.12</b> — даже без Ozon</span>'
      + '<a class="bf-bar__cta" data-cta="wb_bar" href="' + HREF + '">Подключить WB →</a>'
      + '</div>'
      + '<button class="bf-bar__x" type="button" aria-label="Закрыть">×</button>';
    bar.querySelector('.bf-bar__x').addEventListener('click', function () {
      bar.remove();
      try { window.sessionStorage.setItem(KEY, '1'); } catch (e) { /* closing still works without storage */ }
    });
    document.body.insertBefore(bar, document.body.firstChild);
  }

  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
