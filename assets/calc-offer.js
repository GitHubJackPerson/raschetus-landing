/* Signup offer right under the calculated profit, shared by the Ozon and WB calculators.
   The text follows the result: a loss and a profit call for different next steps. */
(function () {
  'use strict';
  var fmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });

  function texts(profit, isWb) {
    var source = isWb ? 'из ваших отчётов WB' : 'из ваших начислений Ozon';
    var amount = fmt.format(Math.abs(profit)) + '\u00a0₽';
    if (profit <= -0.5) {
      return {
        kind: 'loss',
        title: 'Товар уходит в минус: ' + amount + ' с каждой продажи',
        sub: 'Проверьте остальные. Подключите магазин — Расчётус посчитает прибыль каждого товара по вашим продажам на ' + (isWb ? 'WB' : 'Ozon') + '.',
        button: 'Найти убыточные товары'
      };
    }
    return {
      kind: 'profit',
      title: profit < 0.5 ? 'По расчёту товар выходит в ноль. А по факту?' : 'По расчёту — плюс ' + amount + ' с продажи. А по факту?',
      sub: 'Подключите магазин и сверьте: комиссия, доставка, возвраты и реклама по этому товару ' + source + '.',
      button: 'Сверить с фактом'
    };
  }

  window.renderCalcOffer = function (box, profit, marketplace) {
    if (!box) return;
    if (typeof profit !== 'number' || !isFinite(profit)) { box.hidden = true; return; }
    var isWb = marketplace === 'wb';
    var t = texts(profit, isWb);
    box.querySelector('.calc-offer__title').textContent = t.title;
    box.querySelector('.calc-offer__sub').textContent = t.sub;
    box.querySelector('.calc-offer__note').textContent = '5 дней бесплатно';
    var link = box.querySelector('.calc-offer__btn');
    link.textContent = t.button;
    link.href = 'https://mp.raschetus.ru/register?utm_source=site&utm_medium=calculator&utm_campaign=calculator_' +
      (isWb ? 'wb' : 'ozon') + '&utm_content=offer_' + t.kind;
    box.hidden = false;
  };
})();
