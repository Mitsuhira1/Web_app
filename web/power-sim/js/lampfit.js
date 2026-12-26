/* 角形の灯・押ボタンの字を、面の内側に収める(全号機。2026-12-26 ユーザーの指示「ボタンの見切れかけがある」)。
 * 40×40 の面に 4〜5 字の語(全開・中性子束・ダウンスケールなど)が入ると、字が面の縁に触れていた。大きさは変えられないので、
 * 縁から PAD px 空くまで、字の間 → 字の大きさ の順に少しずつ詰める。言葉を替えた時・字が変わった時は測り直す。 */
(function () {
  "use strict";
  var PAD = 2.2, SEL = ".ind,.stile,.stw,.pps-scope button,#simStage button,.sq";
  var STEP = [[-0.2, 0], [-0.4, 0], [-0.4, 0.5], [-0.5, 1], [-0.6, 1.5], [-0.8, 1.5], [-0.8, 2], [-1, 3]];   // [字の間, 小さくする量]
  var seen = new WeakMap();
  function gap(e, ins) {
    var R = e.getBoundingClientRect(), z = R.width / e.offsetWidth || 1, l = 1e9, r = -1e9, w = document.createTreeWalker(e, 4), n;
    while ((n = w.nextNode())) {
      if (!/\S/.test(n.data)) continue;
      var g = document.createRange(); g.selectNodeContents(n);
      [].forEach.call(g.getClientRects(), function (q) { if (q.width > 1) { l = Math.min(l, q.left); r = Math.max(r, q.right); } });
    }
    return r < l ? 99 : Math.min(l - R.left, R.right - r) / z - ins;
  }
  function inset(e) { return e.tagName === "BUTTON" ? 4 : e.offsetHeight > 34 ? 3 : 2; }
  function fit(e) {
    var key = e.textContent + "|" + document.documentElement.lang + "|" + e.offsetWidth;
    if (seen.get(e) === key || !e.offsetWidth) return;
    seen.set(e, key);
    var t = e.querySelector(":scope>span") || e;
    [e, t].forEach(function (x) { x.style.removeProperty("letter-spacing"); x.style.removeProperty("font-size"); });
    var ins = inset(e); if (gap(e, ins) >= PAD) return;
    var cs = getComputedStyle(t), f = parseFloat(cs.fontSize), ls = parseFloat(cs.letterSpacing) || 0;
    for (var i = 0; i < STEP.length; i++) {
      t.style.setProperty("letter-spacing", Math.min(ls, STEP[i][0]) + "px", "important");
      if (STEP[i][1]) t.style.setProperty("font-size", Math.max(i > 6 ? 7 : 7.5, f - STEP[i][1]) + "px", "important");
      if (gap(e, ins) >= PAD) return;
    }
  }
  function scan() {
    [].forEach.call(document.querySelectorAll(SEL), function (e) {
      if (e.offsetWidth > 72 || e.closest(".pps-sel,.pps-pistol,.w7,#sysBar") || e.matches(".pps-hit:not(.gb):not(.gb2)")) return;
      fit(e);
    });
  }
  var t = 0;
  function soon(ms) { if (!t) t = setTimeout(function () { t = 0; scan(); }, ms || 60); }
  document.addEventListener("click", function () { soon(60); }, true);
  if (window.PPPut && PPPut.watch) PPPut.watch(".ind,button,.stile,.stw", 400, scan);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { scan(); setTimeout(scan, 1500); });
})();
