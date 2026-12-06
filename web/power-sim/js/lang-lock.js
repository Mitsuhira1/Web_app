/* 日本語と英語でボタンの大きさを変えない(ユーザーの指示 2026-12-06)。
 * ボタンが初めて見えた時に、日本語の文字と英語の文字の両方で幅を測り、広い方を最小の幅にする。
 * 言葉の置き換え(各ページの _render / _orig / LANG。js/i18n.js と各発電所のページの中の同じ仕組み)を使って、
 * 同じ所に見えない写しを置いて測る(本物の文字は触らない)。メニュー(menu.js)は別の作りなので対象外。
 */
(function () {
  'use strict';
  if (typeof _render !== 'function' || typeof _orig === 'undefined') return;
  var SEL = 'button,[role="tab"]';
  var done = new WeakSet();
  function renderAs(t, l) { var k = LANG; LANG = l; try { return _render(t); } finally { LANG = k; } }
  function texts(el) { var a = [], w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); while (w.nextNode()) a.push(w.currentNode); return a; }
  function widthIn(el, src, lang) {
    var c = el.cloneNode(true);
    c.setAttribute('data-nolang', ''); c.setAttribute('aria-hidden', 'true'); c.setAttribute('tabindex', '-1');
    texts(c).forEach(function (n, i) { n.nodeValue = renderAs(src[i], lang); });
    c.style.position = 'absolute'; c.style.visibility = 'hidden'; c.style.pointerEvents = 'none';
    c.style.width = 'max-content'; c.style.minWidth = '0'; c.style.maxWidth = 'none'; c.style.flex = 'none'; c.style.left = '0'; c.style.top = '0';
    el.parentNode.insertBefore(c, el.nextSibling);
    var w = c.offsetWidth; c.remove(); return w;
  }
  function srcOf(n) {
    if (_orig.has(n)) return _orig.get(n);
    var v = n.nodeValue, core = v.trim();
    if (LANG === 'en' && core && typeof I18N_REV !== 'undefined' && I18N_REV[core]) return v.replace(core, I18N_REV[core]);
    return v;
  }
  function lock(el) {
    done.add(el);
    if (!el.parentNode || (el.closest && el.closest('[data-nolang]'))) return;
    var src = texts(el).map(srcOf);
    if (!src.some(function (t) { return /\S/.test(t); })) return;
    var cs = getComputedStyle(el), w = Math.max(widthIn(el, src, 'ja'), widthIn(el, src, 'en'));
    // 測った幅は枠・余白込み。content-box の時は、最小の幅から枠・余白を引く
    if (cs.boxSizing !== 'border-box') w -= (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
    w = Math.max(w, parseFloat(cs.minWidth) || 0);
    if (w > 0) el.style.minWidth = Math.ceil(w) + 'px';
  }
  function scan() {
    document.querySelectorAll(SEL).forEach(function (el) { if (!done.has(el) && el.getClientRects().length) lock(el); });
  }
  var t = 0;
  function soon(ms) { if (!t) t = setTimeout(function () { t = 0; scan(); }, ms); }   // 盤は毎回書き換わるので、待ち続けにならないよう間引くだけにする
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { scan(); });
  setTimeout(scan, 300); setTimeout(scan, 1500);
  document.addEventListener('click', function () { soon(60); }, true);   // 画面・窓を開いた時に、出てきたボタンを測る
  new MutationObserver(function (ms) {
    for (var i = 0; i < ms.length; i++) if (ms[i].addedNodes.length) { soon(200); return; }
  }).observe(document.body, { childList: true, subtree: true });
  window.PPSLangLock = { scan: scan };
})();
