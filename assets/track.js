/* Shared on every landing page: ad tags for signup attribution and Metrika goals on CTA clicks. */
(function () {
  'use strict';
  var COUNTER = 112116470;

  /* utm_* of the visit go into the st_utm cookie on .raschetus.ru, where the cabinet
     (mp.raschetus.ru) reads them at registration. Same JSON format as Nuxt useCookie. */
  try {
    var params = new URLSearchParams(window.location.search);
    var tags = {};
    ['source', 'medium', 'campaign', 'content', 'term'].forEach(function (f) {
      var v = (params.get('utm_' + f) || '').trim();
      if (v) tags[f] = v.slice(0, 100);
    });
    if (!tags.source && !tags.campaign) {
      /* No tags: keep the site the visit came from (search, an AI assistant), but never over
         tags an outside link left. Copy of stpulse-frontend utils/referrerSource.ts — change both. */
      var fromRef = referrerTags(document.referrer);
      var current = readCookie('st_utm');
      tags = fromRef && (!current || !current.source || current.source === 'site') ? fromRef : null;
    }
    if (tags) {
      var host = window.location.hostname;
      var domain = /(^|\.)raschetus\.ru$/.test(host) ? '; domain=.raschetus.ru' : '';
      document.cookie = 'st_utm=' + encodeURIComponent(JSON.stringify(tags))
        + '; max-age=' + (60 * 24 * 60 * 60) + '; path=/; samesite=lax' + domain
        + (window.location.protocol === 'https:' ? '; secure' : '');
    }
  } catch (e) { /* tags are optional: never break the page */ }

  function readCookie(name) {
    var m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
    if (!m) return null;
    try { return JSON.parse(decodeURIComponent(m[1])); } catch (e) { return null; }
  }

  function referrerTags(referrer) {
    if (!referrer) return null;
    var host;
    try {
      var url = new URL(referrer);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
      host = url.hostname.toLowerCase().replace(/^www\./, '');
    } catch (e) { return null; }
    if (!host || /(^|\.)(raschetus\.ru|raschyetus\.ru|xn--80a5aeaeg0a4f\.xn--p1ai|localhost)$/.test(host)) return null;
    /* AI hosts first: some sit on search domains (gemini.google.com, alice.yandex.ru). */
    var rules = [
      [/(^|\.)(chatgpt\.com|chat\.openai\.com)$/, 'chatgpt.com', 'ai'],
      [/(^|\.)perplexity\.ai$/, 'perplexity.ai', 'ai'],
      [/(^|\.)claude\.ai$/, 'claude.ai', 'ai'],
      [/^gemini\.google\.com$/, 'gemini', 'ai'],
      [/^copilot\.microsoft\.com$/, 'copilot', 'ai'],
      [/^alice\.yandex\.ru$/, 'alice', 'ai'],
      [/(^|\.)giga\.chat$/, 'gigachat', 'ai'],
      [/(^|\.)deepseek\.com$/, 'deepseek', 'ai'],
      [/(^|\.)(yandex\.[a-z.]+|ya\.ru)$/, 'yandex', 'organic'],
      [/(^|\.)google\.[a-z.]+$/, 'google', 'organic'],
      [/(^|\.)bing\.com$/, 'bing', 'organic'],
      [/(^|\.)duckduckgo\.com$/, 'duckduckgo', 'organic'],
      [/(^|\.)baidu\.com$/, 'baidu', 'organic'],
      [/^go\.mail\.ru$/, 'mail.ru', 'organic']
    ];
    for (var i = 0; i < rules.length; i++) {
      if (rules[i][0].test(host)) return { source: rules[i][1], medium: rules[i][2] };
    }
    return { source: host.slice(0, 100), medium: 'referral' };
  }

  /* The cabinet has no Metrika counter, so the signup intent is counted here, at the click. */
  document.addEventListener('click', function (ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-cta]') : null;
    if (!el || typeof window.ym !== 'function') return;
    var cta = el.getAttribute('data-cta');
    var page = window.location.pathname;
    try {
      window.ym(COUNTER, 'reachGoal', 'cta_click', { cta: cta, page: page });
      if (cta === 'connect' || cta === 'calc_offer') window.ym(COUNTER, 'reachGoal', 'signup_click', { page: page });
    } catch (e) { /* analytics must not block navigation */ }
  }, true);
})();
