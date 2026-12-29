/* 主操作盤の容器の水位計(加圧器・蒸気発生器・ドラム)。2・5・6・8・9号機。2026-12-26 ユーザーの指示「水位計は3号機に合わせて」と見本の採用。
 * 3号機の原子炉水位(js/rpvlevel.js)と同じ: 容器の輪郭の中の LED の棒(素子 1 個ずつ点く)と目盛。赤い線 = 警報の範囲(そこに入ると棒も赤)。
 * 容器でない水位(貯蔵タンク・脱気器・ホットウェル)は、3号機と同じくほかの指示計と同じ横の棒のまま。1号機は白い目盛板の盤なので使わない。
 * 使い方: 欄の先頭に PPLev.add(欄, 幅の升, [{ key, shape:"pzr"|"sg"|"drum", tag, name, w:幅の割合, lo, hi, maj:[数字を書く値], step, red:[この値以下, この値以上](無い側は null), win:数字の窓の HTML, dh:縦を伸ばす px(drum だけ) }])。
 *         毎コマ PPLev.set({ key: [値, …(sg は 4 基)] })。数字の窓は号機のページが書く。 */
(function () {
  "use strict";
  var INK = "#e6e4d8", LED = "#86ffc8", RED = "#ff6a58", P = 2.90625, H = 92, el = {}, DEF = {}, last = {};
  function f(v) { return Math.round(v * 100) / 100; }
  function txt(x, y, t, a, fs) { return '<text x="' + f(x) + '" y="' + f(y + (fs || 7.6) * .36) + '" font-size="' + (fs || 7.6) + '" text-anchor="' + a + '" fill="' + INK + '" font-family="Power Panel Maru,Arial,sans-serif">' + t + "</text>"; }
  function out(x, y, w, h, r) { return '<rect x="' + f(x) + '" y="' + y + '" width="' + f(w) + '" height="' + h + '" rx="' + r + '" fill="none" stroke="#8d8f8a" stroke-width="1.4"/>'; }
  function bar(id, x, y, n) {
    var d = "", i; for (i = 1; i < n; i++) d += "M" + f(x) + " " + f(y + i * P) + "h8";
    return '<rect x="' + f(x) + '" y="' + y + '" width="8" height="' + f(n * P) + '" fill="#1b2821"/><rect data-b="' + id + '" x="' + f(x) + '" y="' + y + '" width="8" height="0" fill="' + LED + '"/><path d="' + d + '" stroke="#0b0e0b" stroke-width=".85"/>';
  }
  // 棒の外側の目盛。sd = 1 で棒の左、-1 で右
  function scale(x, sd, y0, n, q) {
    var h = n * P, y = function (v) { return f(y0 + h - h * (v - q.lo) / (q.hi - q.lo)); }, d = "M" + x + " " + y0 + "V" + f(y0 + h), k = Math.round((q.hi - q.lo) / q.step), i, s, r = q.red || [], z = "";
    for (i = 0; i <= k; i++) d += "M" + x + " " + y(q.lo + i * q.step) + "h" + -sd * 2.6;
    if (r[0] != null) z += "M" + (x + sd * 1.6) + " " + y(r[0]) + "V" + y(q.lo);
    if (r[1] != null) z += "M" + (x + sd * 1.6) + " " + y(q.hi) + "V" + y(r[1]);
    s = '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width=".7"/><path d="' + q.maj.map(function (m) { return "M" + x + " " + y(m) + "h" + -sd * 5; }).join("") + '" stroke="' + INK + '" stroke-width="1.1"/><path d="' + z + '" stroke="#c23a2c" stroke-width="1.6"/>';
    q.maj.forEach(function (m) { s += txt(x - sd * 7, y(m), (q.lo < 0 && m > 0 ? "+" : "") + m, sd > 0 ? "end" : "start"); });
    return s;
  }
  function draw(q, w) {
    var i, c = w / 2, s, x;
    var d = q.vh - H;   // 92 より高くなった分だけ、棒と容器を縦に伸ばす
    if (q.shape === "pzr") { q.n = 22 + Math.floor(d / P); q.y = 14; q.x = [c + 4]; return out(c - 30, 5, 60, 82 + d, 20) + scale(c - 2, 1, q.y, q.n, q) + bar(q.key + 0, q.x[0], q.y, q.n); }
    if (q.shape === "drum") {   // 横に置いたドラム。目盛は棒の両側
      q.n = Math.floor((q.vh - 22) / P); q.y = 11; q.x = [c - 4];
      return out(c - 62, 4, 124, q.vh - 8, 30) + scale(c - 10, 1, q.y, q.n, q) + scale(c + 10, -1, q.y, q.n, q) + bar(q.key + 0, q.x[0], q.y, q.n);
    }
    q.n = 19 + Math.floor(d / P); q.y = 24; q.x = []; x = 4 + 7 + Math.max.apply(null, q.maj.map(function (m) { return ((q.lo < 0 && m > 0 ? "+" : "") + m).length; })) * 4.5;   // 蒸気発生器 4 基
    s = scale(f(x), 1, q.y, q.n, q); x += 4; var pw = (w - 4 - x) / 4;
    for (i = 0; i < 4; i++) { var a = x + pw * i; q.x.push(a + pw / 2 - 4); s += out(a + 1, 6, pw - 2, 80 + d, Math.min(7, pw / 2 - 2)) + txt(a + pw / 2, 15, i + 1, "middle") + bar(q.key + i, q.x[i], q.y, q.n); }
    return s;
  }
  window.PPLev = {
    add: function (host, u, L) {
      var b = document.createElement("div"), W = u * 24.5 - 7, gap = 4 * (L.length - 1); b.className = "lvw"; b.setAttribute("data-u", u);
      b.innerHTML = L.map(function (q) {
        var w = Math.round((W - gap) * (q.w || 1)); DEF[q.key] = q; q.vh = H + (q.dh || 0); if (q.dh) b.style.setProperty("--dh", q.dh + "px");
        return '<div class="rpvp lvi" style="flex:' + w + ' 1 0"><span class="tag stag tg">' + q.tag + '</span><span class="slab">' + q.name + '</span><div class="rpvf"><svg class="rpvs" viewBox="0 0 ' + w + " " + q.vh + '">' + draw(q, w) + "</svg></div>" + q.win + "</div>";
      }).join("");
      host.insertBefore(b, host.firstChild);
      // 欄の余った高さを盤(js/board4.js)が渡すと、その高さで描き直す
      if (window.ResizeObserver) new ResizeObserver(function () {
        L.forEach(function (q, i) {
          var r = b.children[i], g = r && r.querySelector(".rpvf"), s = g && g.querySelector("svg"), h = g ? g.clientHeight : 0; if (h < 60 || Math.abs(h - q.vh) < 1.5) return;
          q.vh = h; var w = +s.getAttribute("viewBox").split(" ")[2]; s.setAttribute("viewBox", "0 0 " + w + " " + h); s.innerHTML = draw(q, w);
          for (var k in el) if (k.indexOf(q.key) === 0) { delete el[k]; } if (last[q.key]) { var o = {}; o[q.key] = last[q.key]; PPLev.set(o); }
        });
      }).observe(b);
      return b;
    },
    set: function (o) {
      for (var k in o) for (var q = DEF[k], i = 0; q && i < o[k].length; i++) {
        last[k] = o[k]; var v = o[k][i], id = k + i, n = Math.round(q.n * Math.max(0, Math.min(1, (v - q.lo) / (q.hi - q.lo)))), r = q.red || [], bad = (r[0] != null && v <= r[0]) || (r[1] != null && v >= r[1]), e = el[id] || (el[id] = document.querySelector('.lvw [data-b="' + id + '"]'));
        if (!e || e._k === n + "" + bad) continue;
        e._k = n + "" + bad; e.setAttribute("y", f(q.y + (q.n - n) * P)); e.setAttribute("height", f(n * P)); e.setAttribute("fill", bad ? RED : LED);
      }
    }
  };
})();
