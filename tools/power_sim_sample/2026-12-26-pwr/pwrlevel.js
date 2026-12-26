/* 見本: 2号機 主操作盤の加圧器水位・SG 水位。3号機の原子炉水位(js/rpvlevel.js)と同じ、容器の輪郭の中の LED の棒と目盛 */
(function () {
  "use strict";
  var INK = "#e6e4d8", LED = "#86ffc8", RED = "#ff6a58", P = 2.90625, H = 92, el = {};
  function txt(x, y, t, a) { return '<text x="' + x + '" y="' + (y + 2.7) + '" font-size="7.6" text-anchor="' + a + '" fill="' + INK + '" font-family="Power Panel Maru,Arial,sans-serif">' + t + "</text>"; }
  function bar(id, x, y, n) {
    var d = "", i; for (i = 1; i < n; i++) d += "M" + x + " " + (y + i * P).toFixed(2) + "h8";
    return '<rect x="' + x + '" y="' + y + '" width="8" height="' + n * P + '" fill="#1b2821"/><rect data-b="' + id + '" x="' + x + '" y="' + y + '" width="8" height="0" fill="' + LED + '"/><path d="' + d + '" stroke="#0b0e0b" stroke-width=".85"/>';
  }
  function scale(x, y0, n, lo, hi, maj, step, red) {
    var h = n * P, y = function (v) { return +(y0 + h - h * (v - lo) / (hi - lo)).toFixed(2); }, d = "M" + x + " " + y0 + "v" + h, v, s;
    for (v = lo; v <= hi; v += step) d += "M" + x + " " + y(v) + "h-2.6";
    s = '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-width=".7"/><path d="' + maj.map(function (m) { return "M" + x + " " + y(m) + "h-5"; }).join("") + '" stroke="' + INK + '" stroke-width="1.1"/>';
    s += '<path d="M' + (x + 1.6) + " " + y(red[0]) + "V" + y(lo) + "M" + (x + 1.6) + " " + y(hi) + "V" + y(red[1]) + '" stroke="#c23a2c" stroke-width="1.6"/>';
    maj.forEach(function (m) { s += txt(x - 7, y(m), m, "end"); }); return s;
  }
  function out(x, y, w, h, r) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + r + '" fill="none" stroke="#8d8f8a" stroke-width="1.4"/>'; }
  function box(tag, nm, key, u, w, svg) {
    return '<div class="rpvp lvi" style="width:' + w + 'px"><span class="tag stag tg">' + tag + '</span><span class="slab">' + nm + '</span><div class="rpvf"><svg class="rpvs" viewBox="0 0 ' + w + " " + H + '">' + svg + '</svg></div><div class="dwin num" data-lv="' + key + '"></div></div>';
  }
  var NP = 22, NS = 19, YP = 14, YS = 24, i, sg = scale(25, YS, NS, 0, 150, [0, 50, 100, 150], 25, [75, 135]);
  for (i = 0; i < 4; i++) sg += out(30 + i * 24.5, 6, 21, 80, 7) + txt(40.5 + i * 24.5, 15, i + 1, "middle") + bar("s" + i, 36.5 + i * 24.5, YS, NS);
  window.PPLev = {
    html: '<style>#views.b4 .b4p .lvw:is(#_,*):is(#_,*){display:flex;gap:4px;height:135px}#views.b4 .b4p .lvw>.lvi:is(#_,*):is(#_,*):is(#_,*){grid-template-rows:15px 92px 24px;row-gap:2px;column-gap:5px;margin:0}.lvw .rpvf.rpvf{height:92px}.lvw>.lvi>.dwin:is(#_#_#_#_#_,*){grid-area:3/1/4/3!important;width:auto!important;min-width:0!important;padding:0 4px 0 2px!important;margin:0!important;display:flex!important;justify-content:flex-end;align-items:center}</style>'
      + '<div class="lvw" data-u="10">' + box("23-14", "加圧器水位", "p", "%", 100, scale(52, YP, NP, 0, 100, [0, 50, 100], 10, [15, 85]) + out(20, 5, 60, 82, 20) + bar("p", 58, YP, NP)) + box("28-03", "SG水位", "s", "%", 134, sg) + "</div>",
    set: function (p, s, loops, F) {
      function b(id, y, n, f, bad) { var k = Math.round(n * Math.max(0, Math.min(1, f))), e = el[id] || (el[id] = document.querySelector('.lvw [data-b="' + id + '"]')); if (!e || e._k === k + "" + bad) return; e._k = k + "" + bad; e.setAttribute("y", y + (n - k) * P); e.setAttribute("height", k * P); e.setAttribute("fill", bad ? RED : LED); }
      b("p", YP, NP, p / 100, p <= 15 || p >= 85);
      loops.forEach(function (l, i) { b("s" + i, YS, NS, l.sgLevelPct / 150, l.sgLevelPct <= 75 || l.sgLevelPct >= 135); });
      [["p", p], ["s", s]].forEach(function (q) { var e = el["w" + q[0]] || (el["w" + q[0]] = document.querySelector('.lvw [data-lv="' + q[0] + '"]')), t = String(Math.round(q[1])); if (e && e._t !== t) { e._t = t; e.innerHTML = t + "<small>%</small>"; } });
    }
  };
})();
