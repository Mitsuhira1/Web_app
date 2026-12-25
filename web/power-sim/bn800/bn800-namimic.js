/* 4号機 BN-800 の 1 次系・2 次系タブの模式板 (js/mimic.js PPMimic、2号機のタービン模式板と同じ描き方)。
 * 1 次系: プール型原子炉容器 (炉心・上部プレナム・中間熱交換器 IHX ×6・1 次主循環ポンプ ГЦН-1 ×3)。
 * 2 次系: 3 ループ (IHX → 2 次主循環ポンプ ГЦН-2 → 蒸気発生器 SG → IHX)、給水・主蒸気。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  var W = 480, H = 224, C = PPMimic.C, NA1 = "#b84b27", NA1C = "#c98a2b", NA2 = "#8a5a9e";
  var MP = null, MS = null;
  function buildPri() {
    var m = PPMimic(W, H), p = m.pipe, tag = function (t, x, y, c) { m.tag(t, x, y, c); };
    m.under('<rect x="8" y="14" width="464" height="204" fill="#c8c5b5" stroke="' + (window.PPMCR ? PPMCR.INK : "#141614") + '" stroke-width="2.5"/>'); /* 容器は配管より下に描く(上に描くと中の配管が隠れる) */ tag("原子炉容器 (プール型)", 14, 2);
    m.raw('<rect x="16" y="22" width="448" height="14" fill="#d9d6c6" stroke="#141614" stroke-width="1"/>'); tag("カバーガス Ar", 392, 24);
    m.box(40, 90, 80, 90, window.PPMCR ? "#7a4a1c" : "#e8d29a", 2); tag("炉心", 66, 130);
    p([[80, 90], [80, 52], [200, 52]], NA1, 7, false, [[1, 0.5]]); tag("上部プレナム (高温 Na)", 90, 62);
    for (var i = 0; i < 3; i++) {
      var y = 62 + i * 52;
      p([[200, 52], [200, y], [236, y]], NA1, 5);
      m.box(236, y - 10, 34, 24, "#d9d6c6", 2); m.box(276, y - 10, 34, 24, "#d9d6c6", 2); tag("IHX", 241, y - 4); tag("IHX", 281, y - 4);
      p([[310, y + 2], [360, y + 2]], NA1C, 5);
      m.pump(372, y + 2, 11, "r"); tag("ГЦН-1-" + (i + 1), 388, y - 16);
      p([[383, y + 2], [440, y + 2], [440, 196]], NA1C, 5);
      p([[293, y - 10], [293, y - 20], [478, y - 20]], NA2, 3);   // 2 次 Na: IHX から容器の外へ
    }
    p([[440, 196], [80, 196], [80, 180]], NA1C, 7, false, [[1, 0.5]]); tag("圧力プレナム (低温 Na)", 180, 200);
    tag("2 次 Na", 470, 6, "ra");
    return m;
  }
  function buildSec() {
    var m = PPMimic(W, H), p = m.pipe, tag = function (t, x, y, c) { m.tag(t, x, y, c); };
    for (var i = 0; i < 3; i++) {
      var y = 30 + i * 64;
      m.box(20, y, 36, 40, "#d9d6c6", 2); tag("IHX-" + (i + 1), 22, y + 14);
      p([[56, y + 8], [250, y + 8]], NA2, 5, false, [[0, 0.5]]);
      m.box(250, y - 2, 60, 46, "#d9d6c6", 2); tag("SG-" + (i + 1), 262, y + 14);
      p([[250, y + 34], [140, y + 34]], NA1C, 5);
      m.pump(126, y + 34, 10, "l"); tag("ГЦН-2-" + (i + 1), 104, y + 46);
      p([[116, y + 34], [56, y + 34]], NA1C, 5, false, [[0, 0.5]]);
      m.valve("iso" + i, 220, y + 8, "h", false, 6);
      p([[310, y + 6], [362, y + 6]], C.steam, 4); p([[378, y + 36], [310, y + 36]], C.feed, 4);
    }
    p([[362, 36], [362, 166]], C.steam, 4); p([[362, 166], [472, 166]], C.steam, 5, false, [[0, 0.6]]); tag("主蒸気 → タービン", 476, 146, "ra");
    p([[472, 200], [378, 200], [378, 66]], C.feed, 4, false, [[0, 0.5]]); tag("給水", 476, 206, "ra");
    return m;
  }
  function mount(sel, build) {
    var host = document.querySelector(sel); if (!host) return null;
    host.innerHTML = '<div class="mm"></div>'; var inner = host.firstChild, m = build(); inner.innerHTML = m.html(); m.bind(inner);
    var fit = function () { if (host.clientWidth) PPMimic.fit(host, inner, W, H); };
    fit(); if (window.ResizeObserver) new ResizeObserver(fit).observe(host);
    return m;
  }
  window.B7NaMimic = {
    mount: function () { MP = mount("#b7mp", buildPri); MS = mount("#b7ms", buildSec); },
    update: function (g) { if (MS) MS.set({ v: { iso0: !g.sgIsolated[0], iso1: !g.sgIsolated[1], iso2: !g.sgIsolated[2] } }); }
  };
})();
