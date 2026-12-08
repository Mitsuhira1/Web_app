/* 号機ごとの、案B の操作部品の置き場所(js/ctlsw.js)。2026-12-08 ユーザーが採用。
 * sel = 回す切替スイッチ(位置の順に、隠す元のボタン)、mush = キノコ形の非常停止、pistol = 遮断器の開閉器 [開放, 投入]。
 * ここに書かないボタンは正方形の押ボタンのまま(css/ctlsw.css)。 */
(function () {
  "use strict";
  if (!window.PPCtl) return;
  var m = /\/(pwr|bwr|steam|gtcc|hydro)\//.exec(location.pathname), PLANT = m ? m[1] : "rbmk";
  var A = function (a) { return '[data-act="' + a + '"]'; };
  var CFG = {
    rbmk: {
      sel: [[A("rod-grp-all"), A("rod-grp-a"), A("rod-grp-b")],
        [A("demand-500"), A("demand-750"), A("demand-1000")],
        [A("hold-750"), A("hold-1500"), A("hold-2250"), A("hold-3000")],
        [A("rate-1"), A("rate-2"), A("rate-3")],
        [A("tvsel-startup"), A("tvsel-main")],
        [A("lvl-1e"), A("lvl-3e")],
        [A("fv-startup"), A("fv-main")],
        [A("drain-close"), A("drain-auto"), A("drain-open")]],
      mush: [A("tg-trip")],
      pistol: [[A("brk-open"), A("brk-close")]]
    }
  };
  var C = CFG[PLANT]; if (!C) return;
  function q(s) { return [].slice.call(document.querySelectorAll(s)); }
  (C.sel || []).forEach(function (g) {
    // 同じ組が盤に何か所かある時は、それぞれに
    var lists = g.map(q), k = Math.min.apply(null, lists.map(function (l) { return l.length; }));
    for (var i = 0; i < k; i++) PPCtl.sel(lists.map(function (l) { return l[i]; }));
  });
  (C.mush || []).forEach(function (s) { q(s).forEach(function (b) { PPCtl.mush(b); }); });
  (C.pistol || []).forEach(function (g) { var a = q(g[0]), b = q(g[1]); for (var i = 0; i < Math.min(a.length, b.length); i++) PPCtl.pistol(a[i], b[i]); });
})();
