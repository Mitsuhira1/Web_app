/* 盤の書き直しを減らす部品(軽量化。2026-12-24)。
 * 4〜7号機の画面は、値が変わらない窓・ランプも毎フレーム書き直していた。書くたびに 7 セグの絵の作り直し・画面の配置の計算・
 * 言葉の置き換えが動き、これだけで CPU をほぼ使い切っていた。ここでは、前に書いた物と同じなら何もしない。
 *   T(要素, 文字) … textContent   H(要素, HTML) … innerHTML   C(要素, class) … className   F(桁) … 桁区切りの数字の書式(使い回す)
 * T・H は「前に書いた元の文字」と比べる(窓の中身は js/seg.js が 7 セグの絵に、js/i18n-page.js が訳に置き換えるので、今の中身とは比べられない)。
 * 同じ要素を、この部品とほかの書き方の両方で書かない。
 *   same(canvas, 鍵の配列) … 記録計用。前に描いた時と鍵が全部同じなら true(描き直さなくてよい)。字の形が読み込まれた時は false に戻す */
(function () {
  'use strict';
  var nf = {}, epoch = 0, lang = 0;   // lang: 言葉を替えた回数。替えた後は、同じ字でも 1 回書き直す(値の変わらない窓が前の言葉のまま残らないように)
  new MutationObserver(function () { lang++; }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'data-plang'] });
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { epoch++; });
  /* 盤に部品が足された時の見回り(目盛りを描く・針を動かす・幅を測るなど)を間引く。
   * 前は、数字の窓の書き換えだけでも(毎秒何十回も)盤全体を探し直していた。見つけたい部品が足された時は今までどおり ms 後に、
   * それ以外の変化(文字・7 セグの絵)だけの時は 1 秒後にまとめて見回る。 */
  function watch(sel, ms, run) {
    var t = 0, due = 0;
    function plan(w) {
      var at = performance.now() + w; if (t && due <= at) return;
      clearTimeout(t); due = at; t = setTimeout(function () { t = 0; run(); }, w);
    }
    new MutationObserver(function (L) {
      for (var i = 0; i < L.length; i++) {
        var tc = L[i].target.classList; if (tc && tc.contains('bz')) continue;   // 数字の窓(js/bezel.js)の中身の書き換え
        for (var a = L[i].addedNodes, j = 0; j < a.length; j++) {
          var n = a[j], c = n.nodeType === 1 ? n.getAttribute('class') : '';
          if (n.nodeType !== 1 || c === 'seg7' || c === 'seg7sr' || c === 'seg7layer') continue;
          if (n.matches(sel) || (n.firstElementChild && n.querySelector(sel))) { plan(ms); return; }
        }
      }
      plan(1000);
    }).observe(document.body, { childList: true, subtree: true });
  }
  window.PPPut = {
    watch: watch,
    T: function (el, s) { s = String(s); if (el._ppT !== s || el._ppL !== lang) { el._ppT = s; el._ppL = lang; el.textContent = s; } },
    H: function (el, s) { if (el._ppH !== s || el._ppL !== lang) { el._ppH = s; el._ppL = lang; el.innerHTML = s; } },
    C: function (el, s) { if (el.className !== s) el.className = s; },
    F: function (d) { return nf[d] || (nf[d] = new Intl.NumberFormat('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d })); },
    same: function (cv, key) {
      key.push(cv.width, cv.height, epoch);
      var o = cv._ppK, i = 0;
      if (o && o.length === key.length) { while (i < key.length && o[i] === key[i]) i++; if (i === key.length) return true; }
      cv._ppK = key; return false;
    },
    // 記録計(drawTrend)用: 記録(hist)・ペン・言葉が前に描いた時と同じか。ペンは名前・色・範囲・単位と、最初と最後の値で見分ける
    sameTrend: function (cv, hist, series) {
      var h = document.documentElement, a = hist[0], z = hist[hist.length - 1], k = [hist.length, a, z, h.lang, h.getAttribute('data-plang')];
      series.forEach(function (s) { k.push(s.k, s.label, s.color, s.lo, s.hi, s.max, s.unit, s.dec, z ? '' + s.get(z) : '', a ? '' + s.get(a) : ''); });
      return this.same(cv, k);
    }
  };
})();
