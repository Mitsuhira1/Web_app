/* 原子炉水位(広帯域・燃料域)の指示計(3号機 主操作盤 64-01)。2026-12-26 ユーザーの指示:
 *   「単にメーターでなく、訓練映像の資料を見て」→「水位の所だけ張り付けた感がある・そこだけ配色が違うのはだめ」。
 * 並びは東京電力の動画に写っている柏崎刈羽の大型表示盤の原子炉の部分(出典は bwr/REFERENCES.md): 原子炉の輪郭の中に広帯域の棒 2 本と L8〜L1、外側の下に燃料域の棒 2 本。
 * 枠・窓の黒・棒・目盛の色は、ほかの指示計(js/dial.js・css/mcr.css)・7 セグの窓とまったく同じにする。ここだけの色・板を作らない。
 * 広帯域の 0 は通常水位(NWL)、燃料域の 0 は燃料上端(TAF、通常水位の 4.5 m 下)。L の位置は計算(engine-bwr.js)の設定値。
 * 棒は LED の素子 1 個ずつ点く(素子の数は推定)。L8 以上・L3 以下で広帯域の棒が赤になる(L8 は映像のとおり、L3 の側は推定)。 */
(function () {
  "use strict";
  var F = ' font-family="Power Panel Maru,Arial,sans-serif"', INK = "#e6e4d8", LED = "#86ffc8", OFF = "#1b2821", GAP = "#0b0e0b", W0 = [-3000, 1500], F0 = [-4000, 1000], TAF = -4500;
  var LV = [["L8", 850, 1], ["L3", -1000, -1], ["L2", -2000, -1], ["L1", -2200, -1]];
  var H = 162, YA = 33, YB = 126, ZA = 66.6, P = 2.90625, NW = 32, NF = 20, ZB = ZA + NF * P, host, svg, W = 0, key = "", lv = null;   // P = 素子 1 個の高さ
  function f(v) { return Math.round(v * 100) / 100; }
  function yw(v) { return YB - (YB - YA) * (v - W0[0]) / (W0[1] - W0[0]); }
  function yf(v) { return ZB - (ZB - ZA) * (v - F0[0]) / (F0[1] - F0[0]); }
  function txt(x, y, t, a, fs) { return '<text x="' + f(x) + '" y="' + f(y + fs * 0.36) + '" font-size="' + fs + '" text-anchor="' + a + '" fill="' + INK + '"' + F + ">" + t + "</text>"; }
  function bar(id, x, a, n) {
    var s = '<rect x="' + f(x - 4) + '" y="' + a + '" width="8" height="' + f(n * P) + '" fill="' + OFF + '"/><rect data-b="' + id + '" x="' + f(x - 4) + '" y="' + f(a + n * P) + '" width="8" height="0" fill="' + LED + '"/>', d = "";
    for (var i = 1; i < n; i++) d += "M" + f(x - 4) + " " + f(a + i * P) + "h8";
    return s + '<path d="' + d + '" stroke="' + GAP + '" stroke-width=".85"/>';
  }
  // 棒の外側の目盛。sd = 1 で棒の左、-1 で右
  function scale(x, sd, a, b, y, maj, step) {
    var x0 = x - sd * 6, s = '<path d="M' + f(x0) + " " + a + "V" + f(b), v, q = maj.slice().sort(function (m, n) { return m - n; });
    for (v = q[0]; v <= q[q.length - 1]; v += step) s += "M" + f(x0) + " " + f(y(v)) + "h" + (-sd * 2.6);
    s += '" fill="none" stroke="' + INK + '" stroke-width=".7"/><path d="';
    q.forEach(function (m) { s += "M" + f(x0) + " " + f(y(m)) + "h" + (-sd * 5); });
    s += '" stroke="' + INK + '" stroke-width="1.1"/>';
    q.forEach(function (m) { s += txt(x0 - sd * 7, y(m), (m > 0 ? "+" : "") + m, sd > 0 ? "end" : "start", 7.6); });
    return s;
  }
  function draw() {
    var w = host.clientWidth; if (w < 60 || w === W) return; W = w; key = "";
    var c = W / 2, k = Math.max(.8, Math.min(1.35, (W - 8) / 236)), wb = 26 * k, vw = wb + 40 * Math.min(k, 1.12), fb = vw + 11 * k, s = "", i, sd, x;
    // 原子炉の輪郭
    s += '<path d="M' + f(c - vw) + " 26A" + f(vw) + " 17 0 0 1 " + f(c + vw) + " 26V136A" + f(vw) + " 17 0 0 1 " + f(c - vw) + ' 136Z" fill="none" stroke="#8d8f8a" stroke-width="1.6"/>';
    s += txt(c, 19, "広帯域", "middle", 7.6) + txt(c, 141, "mm", "middle", 7.6);
    var ty = LV.map(function (l) { return yw(l[1]); }); ty[2] -= 3; ty[3] = ty[2] + 10;
    LV.forEach(function (l, n) {
      var y = f(yw(l[1])), t = f(ty[n]);
      s += '<path d="M' + f(c - wb + 5) + " " + y + "h3L" + f(c - 9) + " " + t + "M" + f(c + 9) + " " + t + "L" + f(c + wb - 8) + " " + y + 'h3" fill="none" stroke="' + INK + '" stroke-width=".8"/><rect data-l="' + n + '" x="' + f(c - 8.5) + '" y="' + f(ty[n] - 4.6) + '" width="17" height="9.2" fill="' + GAP + '" stroke="#8d8f8a" stroke-width=".7"/>' + txt(c, ty[n], l[0], "middle", 7.4).replace("<text", '<text data-t="' + n + '"');
    });
    s += '<path d="M' + f(c - wb + 5) + " " + f(yw(0)) + "H" + f(c - 10) + "M" + f(c + 10) + " " + f(yw(0)) + "H" + f(c + wb - 5) + '" stroke="' + INK + '" stroke-width=".8"/>' + txt(c, yw(0), "NWL", "middle", 7.4);
    for (i = 0; i < 2; i++) {
      sd = i ? -1 : 1; x = c - sd * wb;
      s += bar("w", x, YA, NW) + scale(x, sd, YA, YB, yw, [1500, 0, -1500, -3000], 500);
      x = c - sd * fb;
      s += bar("f", x, ZA, NF) + scale(x, sd, ZA, ZB, yf, [1000, 0, -2000, -4000], 1000) + txt(x - sd * 8, 140, "燃料域", "middle", 7.6);
    }
    svg.setAttribute("viewBox", "0 0 " + W + " " + H); svg.innerHTML = s; paint();
  }
  function hit(l) { return l[2] > 0 ? lv >= l[1] : lv <= l[1]; }
  function paint() {
    if (!W || lv == null) return;
    var nw = Math.round(NW * Math.max(0, Math.min(1, (lv - W0[0]) / (W0[1] - W0[0])))), nf = Math.round(NF * Math.max(0, Math.min(1, (lv - TAF - F0[0]) / (F0[1] - F0[0])))), on = LV.map(hit), q = [nw, nf, on].join();
    if (key === q) return; key = q;
    function set(id, base, n, col) { svg.querySelectorAll('[data-b="' + id + '"]').forEach(function (e) { e.setAttribute("y", f(base - n * P)); e.setAttribute("height", f(n * P)); e.setAttribute("fill", col); }); }
    set("w", YB, nw, on[0] || on[1] ? "#ff6a58" : LED); set("f", ZB, nf, LED);
    svg.querySelectorAll("[data-l]").forEach(function (e) { e.setAttribute("fill", on[+e.dataset.l] ? "#f2ae3e" : GAP); });
    svg.querySelectorAll("[data-t]").forEach(function (e) { e.setAttribute("fill", on[+e.dataset.t] ? "#111" : INK); });
  }
  window.PPRpv = {
    html: '<div class="rpvp" data-u="10"><span class="tag stag">72-15</span><span class="slab">原子炉水位</span><div class="rpvf"><svg class="rpvs" aria-hidden="true"></svg></div></div>',
    init: function () { host = document.querySelector(".rpvf"); svg = host.querySelector("svg"); draw(); if (window.ResizeObserver) new ResizeObserver(draw).observe(host); },
    set: function (mm) { lv = mm; paint(); }
  };
})();
