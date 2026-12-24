/* 計装空気 (IA) の区画 (2026-12-24)。系統盤の配管操作に 1 つ足す共通の盤。1 号機 (js/rbmk-pipe.js) と 2〜9 号機 (js/plant-pipe.js) が読む。
 * 圧縮機 A(常用)・B(予備) → 除湿器 → 空気槽 → 母管 → 空気作動弁 (AOV)。計算は js/plants/pipe-valves.js の stepAir。
 * ここの弁は動きを見るだけ (操作は、その弁のある区画)。FC = 空気が切れると閉まる、FO = 開く。 */
(function () {
  "use strict";
  if (!window.PPMimic) return;
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
  function f0(v) { return String(Math.round(v)); }
  // aov() = [[弁の id, 短い名前, fail(0=閉 1=開)], ...]
  function page(aov, act) {
    return {
      name: "計装空気", short: "計装空気", plate: "47-21", grp: "T", ia: true, dialTitle: "計装空気 計器", rightTitle: "圧縮機・空気作動弁", rightPlate: "47-25",
      seams: [560], cv: [], valves: [], secValves: [], build: function (m) { build(m, aov()); }, right: function (dCls, unit) { return right(aov(), dCls, unit, act); },
      dials: [
        ["iaP", "空気槽 圧力", { max: 1, major: 0.2, minor: 4, div: 1, unit: "MPa", digits: 1 }, "MPa", 3, 2],
        ["iaH", "母管 圧力", { max: 1, major: 0.2, minor: 4, div: 1, unit: "MPa", digits: 1 }, "MPa", 3, 2],
        ["iaS", "圧縮機 送気", { max: 50, major: 10, minor: 5, div: 1, unit: "Nm³/min" }, "Nm³/m", 3, 1],
        ["iaU", "空気 使用量", { max: 50, major: 10, minor: 5, div: 1, unit: "Nm³/min" }, "Nm³/m", 3, 1]
      ],
      rec: { title: "計装空気 記録計", plate: "47-29", series: [
        ["iaP", "空気槽 圧力", 0, 1, "#b8321f"], ["iaS", "圧縮機 送気", 0, 50, "#27407e"], ["iaU", "空気 使用量", 0, 50, "#2f7a3e"]
      ] }
    };
  }
  function build(m, V) {
    var p = m.pipe, tag = m.tag, A = m.C.air, INK = m.INK;
    tag("計装空気 圧縮機・空気槽", 12, 6, "sec"); tag("空気作動弁 (AOV)", 572, 6, "sec");
    [120, 260].forEach(function (y, k) {
      p([[24, y], [206, y], [206, 190]], A, 5, false, [[0, 0.12], [0, 0.6]]);
      m.raw('<path d="M14 ' + (y - 11) + " H30 V" + (y + 11) + " H14 Z M14 " + (y - 5) + " H30 M14 " + (y + 1) + " H30 M14 " + (y + 7) + ' H30" fill="' + m.BG + '" stroke="' + INK + '" stroke-width="1.4"/>');   // 吸込フィルタ
      m.pump(92, y, 17, "r"); tag(k ? "圧縮機 B (予備)" : "圧縮機 A (常用)", 48, y - 40); m.lamp("iac" + k, 118, y + 14);
      m.dig("iaA" + k, "A", 30, y + 24, 66, 3);
      m.check(158, y, "r");
    });
    p([[206, 190], [396, 190]], A, 6, false, [[0, 0.12], [0, 0.92]]);
    m.box(246, 156, 34, 68, null, 2); m.box(296, 156, 34, 68, null, 2);
    m.raw('<path d="M250 172 H276 M250 184 H276 M250 196 H276 M250 208 H276 M300 172 H326 M300 184 H326 M300 196 H326 M300 208 H326" stroke="#858376" stroke-width="1.2" stroke-dasharray="3 2"/>');
    tag("除湿器", 288, 130, "ca");
    p([[440, 190], [560, 190], [600, 190], [600, V.length > 6 ? 60 : 100]], A, 6, false, [[0, 0.5]]); if (V.length > 6) p([[600, 190], [600, 220]], A, 6);
    m.raw('<rect x="396" y="104" width="56" height="172" rx="24" fill="' + m.BG + '" stroke="' + INK + '" stroke-width="2"/><path d="M406 276 V292 M442 276 V292 M398 292 H450" stroke="' + INK + '" stroke-width="2" fill="none"/>');
    tag("空気槽", 424, 78, "ca"); m.dig("iaP", "MPa", 382, 306, 84, 3, 2); m.strip("iaP", 390, 336, 70, "0", "1.0", "MPa", null, 0.4);
    m.note("母管", 500, 152, "ca"); m.dig("iaH", "MPa", 468, 206, 84, 3, 2);
    // 右: 母管から AOV への枝。6 個までは 1 段、それより多い時は 2 段
    var rows = V.length > 6 ? [V.slice(0, Math.ceil(V.length / 2)), V.slice(Math.ceil(V.length / 2))] : [V], HY = rows.length > 1 ? [60, 220] : [100], one = rows.length === 1;
    rows.forEach(function (R, r) {
      var y0 = HY[r], n = R.length, step = one ? Math.min(230, 640 / n) : Math.min(118, 640 / n), x0 = one ? 926 - step * (n - 1) / 2 : 600 + step * 0.62;
      p([[600, y0], [x0 + step * (n - 1), y0]], A, 5, false, [[0, 0.05]]);
      R.forEach(function (v, i) {
        var x = x0 + step * i, y = y0 + (one ? 100 : 62);
        p([[x, y0], [x, y - 21]], A, 3);
        p([[x - 34, y], [x + 34, y]], "#6f7369", 5);
        m.valve("ia_" + v[0], x, y, "h", true, 10);
        tag(v[1], x, y + 16, "ca"); m.note(v[2] ? "FO" : "FC", x, y + 34, "ca");
        if (one) m.dig("iaV" + v[0], "%", x - 33, y + 54, 66, 3);
      });
    });
  }
  // 右の欄: 圧縮機 2 台の押ボタン・空気作動弁の開度・表示灯
  function right(V, dCls, unit, act) {
    var dig = V.length <= 5;   // 弁が多い号機は、開度の数字を出さずに名前と灯だけ
    function comp(k) {
      var L = "AB"[k];
      return '<div><span class="mp">' + (k ? "圧縮機 B" : "圧縮機 A") + '</span><button type="button" class="grn" data-lens="gn" ' + (act ? 'data-act="iac-start-' + (k + 1) + '"' : 'data-vcmd="open" data-vid="iac' + L + '"') + ' data-iac="' + L + '" data-iaop="open">起動</button>'
        + '<button type="button" class="red" data-lens="rd" ' + (act ? 'data-act="iac-stop-' + (k + 1) + '"' : 'data-vcmd="close" data-vid="iac' + L + '"') + ' data-iac="' + L + '" data-iaop="close">停止</button></div>';
    }
    var lamps = [["iaLow", "計装空気 低", "am"], ["iaLost", "計装空気 喪失", "rd"], ["iaStby", "予備機 運転", "rd"]];
    return '<div class="pp-rbody pp-ia"><div class="pp-iac"><div class="pps-cells">' + comp(0) + comp(1) + '</div><div class="pp-indrow indp no-top">'
      + lamps.map(function (l) { return '<span class="ind sq' + (/[^ -~]{4}/.test(l[1]) ? " lw" : "") + '" data-lens="' + l[2] + '" data-ppi="' + l[0] + '">' + l[1] + "</span>"; }).join("") + '</div></div><div class="pp-vlist' + (dig ? " col1" : "") + '">'
      + V.map(function (v) {
        return '<div class="pp-vitem ro"><span class="vdot is-c" data-ppvd="ia_' + v[0] + '"></span><span class="vnm">' + esc(v[1]) + '</span>' + (dig ? '<span class="' + dCls + ' vdig" data-nolang data-cells="3"><span data-ppvp="ia_' + v[0] + '">0</span>' + unit("%") + "</span>" : "") + "</div>";
      }).join("") + "</div></div>";
  }
  // 値。a = 計装空気の状態、pos(id) = {pos, go}
  function fill(o, a, V, n, pos) {
    if (!a) return o;
    ["d", "m", "s", "v", "dial", "ind"].forEach(function (k) { if (!o[k]) o[k] = {}; });
    var IA = PPValves.IA, P = Math.max(0, a.p + n("iaP", 0.0015, 4)), use = a.use + a.leak, H = Math.max(0, a.p * (1 - 0.02 * Math.pow(use / IA.CAP, 2)) + n("iaH", 0.0015, 3)), S = a.p > 0 && a.sup > 0 ? Math.max(0, a.sup * (1 + n("iaS", 0.01, 2))) : 0, U = Math.max(0, use * (1 + n("iaU", 0.015, 3)));
    o.dial.iaP = P; o.dial.iaH = H; o.dial.iaS = S; o.dial.iaU = U;
    o.d.iaP = P.toFixed(2); o.d.iaH = H.toFixed(2); o.m.iaP = P;
    for (var k = 0; k < 2; k++) {
      o.s["iac" + k] = !!a.on[k];
      o.d["iaA" + k] = f0(a.on[k] ? Math.max(0, (a.ld ? 205 : 72) * (1 + n("iaA" + k, 0.008, 2))) : 0);   // 電動機の電流 (負荷・無負荷。推定)
    }
    o.ind.iaLow = { on: a.low, blink: a.low && !a.lost }; o.ind.iaLost = a.lost; o.ind.iaStby = !!a.on[1];
    V.forEach(function (v) { var q = pos(v[0]); o.v["ia_" + v[0]] = q; o.d["iaV" + v[0]] = f0(q.pos * 100); });
    return o;
  }
  function buttons(root, a) {
    if (!a) return;
    [].forEach.call(root.querySelectorAll("[data-iac]"), function (b) {
      var on = !!a.on[b.dataset.iac === "B" ? 1 : 0], lit = b.dataset.iaop === "open" ? on : !on;
      if (b.classList.contains("on") !== lit) b.classList.toggle("on", lit);
    });
  }
  window.PPIaPage = { page: page, fill: fill, buttons: buttons };
})();
