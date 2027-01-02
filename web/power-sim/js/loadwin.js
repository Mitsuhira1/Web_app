/* 読み込みの窓(2027-01-02 ユーザーの指示「真っ黒な画面で急に出てきたりはだめ」「背景はメニューとか、元の画面のままにして」)。
 * メニューを開いた時と、号機の画面を読み込む間に出す、小さな窓。後ろの画面(メニュー)は消さない。
 * 数は、そのページが読む js・css のうち、読み終わった数 / 全部の数(見かけだけの棒ではない)。
 * 各ページの <head> の最初に読む(body がまだ無い時も出せるよう、<html> の直下に置く)。
 * 使う所: js/menu.js(メニュー)、js/play-host.js(ひとりで起動)、js/multiplayer.js(ページごと移る時)、js/reveal.js(号機のページを直接開いた時)。 */
(function () {
  'use strict';
  var W = { ja: ['発電所運転シミュレータ', '起動しています', '読み込み中'],
    en: ['Power Plant Simulator', 'Starting', 'Loading'],
    ru: ['Симулятор управления электростанцией', 'Запуск', 'Загрузка'] };
  var el = null, run = 0, max = 0;
  var later = window.setTimeout.bind(window), root = document.documentElement;
  function lang() { var l = 'ja'; try { l = localStorage.getItem('pps-lang') || 'ja'; } catch (e) {} return W[l] ? l : 'ja'; }
  function q(s) { return el.querySelector(s); }
  function build() {
    var st = document.createElement('style');
    st.textContent = '#ppsLoad{position:fixed;inset:0;z-index:2147483100;cursor:progress;font-family:"Power Panel Maru","Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif;letter-spacing:0;user-select:none;opacity:1;transition:opacity .22s}' +
      '#ppsLoad.out{opacity:0}#ppsLoad *{box-sizing:border-box;margin:0;padding:0}' +
      '#ppsLoad .lw{position:absolute;left:50%;top:50%;width:560px;max-width:96vw;transform:translate(-50%,-50%);background:#d6dadb;border:1px solid #3c4247;box-shadow:inset 1px 1px 0 #f4f6f6,inset -1px -1px 0 #989fa3,2px 3px 8px rgba(0,0,0,.28);color:#14171a}' +
      '#ppsLoad .lt{height:30px;line-height:30px;margin:3px;padding:0 10px;background:linear-gradient(90deg,#0a2a78,#3a6ab8);color:#fff;font-size:13px;font-weight:700}' +
      '#ppsLoad .lm{padding:30px 32px 26px}#ppsLoad .ln{font-size:22px;font-weight:700;line-height:1.3;min-height:29px}#ppsLoad .ld{margin-top:6px;font-size:13px;line-height:20px;color:#3d444a;min-height:20px}' +
      '#ppsLoad .lb{margin-top:34px;height:18px;border:1px solid;border-color:#878e92 #f4f6f6 #f4f6f6 #878e92;background:#fff;padding:2px}' +
      '#ppsLoad .lb i{display:block;height:100%;width:0;background:repeating-linear-gradient(90deg,#0a2a78 0 9px,#fff 9px 11px)}' +
      '#ppsLoad .ls{margin-top:8px;display:flex;justify-content:space-between;font-size:12px;line-height:18px;color:#3d444a;font-variant-numeric:tabular-nums}';
    (document.head || root).appendChild(st);
    el = document.createElement('div'); el.id = 'ppsLoad'; el.setAttribute('role', 'status');
    el.innerHTML = '<div class="lw"><div class="lt"></div><div class="lm"><div class="ln"></div><div class="ld"></div><div class="lb"><i></i></div><div class="ls"><span></span><span></span></div></div></div>';
  }
  function put(n, all) {
    if (!el || !all) return;
    max = Math.max(max, Math.min(n, all));
    // 棒は 11px の区切りごとに伸ばす(区切りの途中で切れないように)
    var w = q('.lb').clientWidth - 4, k = Math.floor((w + 2) / 11);
    q('.lb i').style.width = (max >= all ? w : Math.floor(k * max / all) * 11) + 'px';
    q('.ls').lastChild.textContent = max + ' / ' + all;
  }
  // url のページが読む js・css を数え、w の中で読み終わった数を出す
  function track(w, url) {
    var id = run, list = null, base;
    try { base = new URL(url, location.href).href; } catch (e) { return; }
    fetch(base, { cache: 'force-cache' }).then(function (r) { return r.text(); }).then(function (t) {
      var d = new DOMParser().parseFromString(t, 'text/html'), m = {};
      d.querySelectorAll('script[src],link[rel="stylesheet"]').forEach(function (e) {
        try { m[new URL(e.getAttribute('src') || e.getAttribute('href'), base).href] = 1; } catch (x) {}
      });
      list = m;
    }).catch(function () {});
    (function tick() {
      if (id !== run || !el) return;
      if (list) {
        try {
          var f = typeof w === 'function' ? w() : w, n = {}, all = Object.keys(list).length;
          f.performance.getEntriesByType('resource').forEach(function (e) { if (list[e.name]) n[e.name] = 1; });
          api.n = Object.keys(n).length; api.all = all; put(api.n, all);
        } catch (e) {}
      }
      later(tick, 50);
    })();
  }
  var api = window.PPSLoad = {
    n: 0, all: 0,
    /* name = 大きい字(省けば「起動しています」)、sub = その下の字(初期条件)、w・url = 数えるページ */
    open: function (name, sub, w, url) {
      var t = W[lang()];
      if (!el) build();
      run++; max = 0; api.n = api.all = 0; api.on = true; api.t0 = performance.now();
      el.classList.remove('out');
      q('.lt').textContent = t[0]; q('.ln').textContent = name || t[1]; q('.ld').textContent = sub || '';
      q('.lb i').style.width = '0'; q('.ls').firstChild.textContent = t[2]; q('.ls').lastChild.textContent = '';
      if (!el.parentNode) root.appendChild(el);
      if (w) track(w, url);
    },
    /* 全部そろった形を見せてから、薄くして消す */
    close: function () {
      if (!api.on) return;
      api.on = false; if (api.all) put(api.all, api.all); run++;
      var id = run;
      el.classList.add('out');
      later(function () { if (id === run && el.parentNode) el.parentNode.removeChild(el); }, 240);
    }
  };
  // 出ている間は、後ろの画面をキーで押させない
  window.addEventListener('keydown', function (e) {
    if (!api.on || /^F\d+$/.test(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopImmediatePropagation(); e.preventDefault();
  }, true);
  // ページごと移った後に「戻る」で戻って来た時(ブラウザが覚えていたページ)は、出したままにしない
  window.addEventListener('pageshow', function (e) { if (e.persisted) api.close(); });
})();
