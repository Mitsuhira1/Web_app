/* 配管の盤(ミミック)を描く部品(案C。2026-12-07 ユーザーが採用)。1号機の系統図・配管操作のタブで使う。
 * 見本(tools/power_sim_sample/smp.js)の描き方を本番用にまとめた物:
 * - アイボリーの盤に、媒体ごとの色の配管(蒸気=赤・気水混合=橙・冷却材=緑・給水=黄緑・復水=青・冷却水=青緑・ECCS=水色)。
 * - 配管の端は square(L 字の角・T 字の継ぎ目に段や欠けを出さない)。交わる所は下の配管を切らず、上を通る配管の両側に細い縁。
 * - 流れの向きは盤に印刷した黒い三角。弁は盤に埋め込んだ四角いランプ(配管に沿った 2 つの三角が開=赤、横切る 2 つが閉=緑。
 *   動いている間は行き先の色が点滅、途中で止まっていると赤が点滅(css/mimic.css))。ポンプは丸い記号と赤(運転)・緑(停止)の 2 つの丸いランプ。
 * - 値は 7 セグの窓(.dig。bezel.js の枠)と横長の指示計(.strip .mk。needle.js の慣性)。
 * 使い方: var m = PPMimic(W, H); m.pipe(...); ...; el.innerHTML = m.html(); m.bind(el); m.set({d:{}, m:{}, s:{}, v:{}}) */
(function () {
  "use strict";
  var C = {
    steam: "#c0392b", mix: "#d6801f", cool: "#2c7a45", feed: "#7f9f1f",
    cond: "#2f5f9e", cw: "#2a8a86", eccs: "#2672a0", oil: "#7a5a2a",
    hot: "#b84b27", boron: "#6c4f8a", reheat: "#c95826",
    fuel: "#b8861e", air: "#5b8fa8", flue: "#7c6955", water: "#26689e"
  };
  var BG = "#d3d0c1", INK = "#1b1e1b", SEAM = "#a9a698";
  var TURB = "#9fb3bd";   // タービンの車室の色(盤の地と同じ色だと見分けにくいと言われた。2026-12-12。全号機の系統図・配管操作)
  function P(pts) { return "M" + pts.map(function (p) { return p[0] + " " + p[1]; }).join(" L"); }
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }

  function Mimic(W, H, opt) {
    opt = opt || {};
    var L = { base: "", overPipe: "", gaps: "", over: "", arrows: "", tiles: "", top: "" }, ov = [], seams = opt.seams || [];
    var VAL = {};
    var m = { W: W, H: H, C: C, BG: BG, INK: INK, TURB: TURB, seg: [], pipes: [], arw: [], valves: VAL };
    // 配管。arr = [[区間の番号, 位置 0〜1], ...] に流れの向きの三角
    m.pipe = function (pts, c, w, top, arr) {
      w = w || 6;
      for (var q = 1; q < pts.length; q++) m.seg.push([pts[q - 1][0], pts[q - 1][1], pts[q][0], pts[q][1], w]);
      var s = "@pipe" + m.pipes.length + "@"; m.pipes.push({ pts: pts, c: c, w: w });   // 端の長さは全部の管がそろってから決める(m.html)
      (arr || []).forEach(function (a) {
        var p0 = pts[a[0]], p1 = pts[a[0] + 1], Ln = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ux = (p1[0] - p0[0]) / Ln, uy = (p1[1] - p0[1]) / Ln;
        var mx = p0[0] + (p1[0] - p0[0]) * a[1], my = p0[1] + (p1[1] - p0[1]) * a[1], hw = w / 2 + 3;
        var pt = function (f, g) { return (mx + ux * f - uy * g).toFixed(1) + " " + (my + uy * f + ux * g).toFixed(1); };
        L.arrows += '<path d="M' + pt(5, 0) + " L" + pt(-4, hw) + " L" + pt(-4, -hw) + ' Z" fill="' + INK + '"/>';
        m.arw.push({ x: mx, y: my, r: Math.max(hw, 5) });
      });
      if (top) L.overPipe += s; else L.base += s;
    };
    // 管の端: 同じ色の管と直角に合う所では、相手の管の外側の面までにそろえる。太さの違う管の角がはみ出したり欠けたりしない
    // (2026-12-23 ユーザーの指摘「角がずれてるように見える」)。相手がいない端は、太さの半分だけ伸ばす
    function endPt(k, a, b) {   // b = 端、a = その手前の点
      var me = m.pipes[k], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / n, uy = (b[1] - a[1]) / n, w2 = 0;
      m.pipes.forEach(function (o, j) {
        if (j === k || o.c !== me.c) return;
        for (var q = 1; q < o.pts.length; q++) {
          var s = o.pts[q - 1], e = o.pts[q], len = Math.hypot(e[0] - s[0], e[1] - s[1]) || 1, vx = (e[0] - s[0]) / len, vy = (e[1] - s[1]) / len;
          if (Math.abs(vx * ux + vy * uy) > 0.01) continue;
          var dx = b[0] - s[0], dy = b[1] - s[1], t = dx * vx + dy * vy;
          if (Math.abs(dx * vy - dy * vx) < 0.6 && t > -0.6 && t < len + 0.6) {
            // 相手の途中に合流する時は、外側の面より 1px 手前で止める(縁を二重に塗ると薄い筋が見える)
            var mid = (t > 1 || q > 1) && (t < len - 1 || q < o.pts.length - 1);
            w2 = Math.max(w2, mid ? Math.max(o.w - 2, 1) : o.w);
          }
        }
      });
      var ext = w2 ? (w2 - me.w) / 2 : 0;
      return [b[0] + ux * ext, b[1] + uy * ext];
    }
    function pipeSvg(k) {
      var o = m.pipes[k], pts = o.pts.slice(), N = pts.length;
      if (N > 1) { var a = endPt(k, o.pts[1], o.pts[0]), b = endPt(k, o.pts[N - 2], o.pts[N - 1]); pts[0] = a; pts[N - 1] = b; }
      return '<path d="' + P(pts) + '" stroke="' + o.c + '" stroke-width="' + o.w + '" fill="none" stroke-linejoin="miter" stroke-linecap="square"/>';
    }
    // 配管が交わる所(つながっていない)。dir = 上を通る配管の向き
    m.hop = function (x, y, dir, w) {
      w = w || 6; var h = w / 2 + 0.5, l = w / 2 + 2.5;
      L.gaps += dir === "h" ? '<path d="M' + (x - l) + " " + (y - h) + " H" + (x + l) + " M" + (x - l) + " " + (y + h) + " H" + (x + l) + '" stroke="' + INK + '" stroke-width="1"/>'
        : '<path d="M' + (x - h) + " " + (y - l) + " V" + (y + l) + " M" + (x + h) + " " + (y - l) + " V" + (y + l) + '" stroke="' + INK + '" stroke-width="1"/>';
    };
    // 弁の四角。dir = 配管の向き h/v。ctl = 調節弁(駆動部の傘)。r = 大きさの半分
    m.valve = function (id, x, y, dir, ctl, r) {
      r = r || 9; var i = r * 0.78;
      VAL[id] = { id: id, x: x, y: y, ctl: !!ctl };
      var T = [[-i, -i], [i, -i]], R = [[i, -i], [i, i]], B = [[i, i], [-i, i]], Lf = [[-i, i], [-i, -i]];
      var tri = function (a, cls) { return '<path class="' + cls + '" d="M' + a[0][0].toFixed(1) + " " + a[0][1].toFixed(1) + " L" + a[1][0].toFixed(1) + " " + a[1][1].toFixed(1) + ' L0 0 Z"/>'; };
      var along = dir === "h" ? [Lf, R] : [T, B], across = dir === "h" ? [T, B] : [Lf, R];
      var act = "";
      if (ctl) act = dir === "h" ? '<path d="M0 -' + (r + 1) + " V-" + (r + 7) + '" stroke="' + INK + '" stroke-width="1.4"/><path d="M-7 -' + (r + 7) + " A7 5 0 0 1 7 -" + (r + 7) + ' Z" fill="none" stroke="' + INK + '" stroke-width="1.3"/>'
        : '<path d="M-' + (r + 1) + " 0 H-" + (r + 7) + '" stroke="' + INK + '" stroke-width="1.4"/><path d="M-' + (r + 7) + " -7 A5 7 0 0 0 -" + (r + 7) + ' 7 Z" fill="none" stroke="' + INK + '" stroke-width="1.3"/>';
      L.tiles += '<g class="vt is-c" data-vt="' + id + '"' + (ctl ? ' data-ctl="1"' : '') + ' transform="translate(' + x + " " + y + ')">' + act
        + '<rect class="vt-sel" x="-' + (r + 4.5) + '" y="-' + (r + 4.5) + '" width="' + (2 * r + 9) + '" height="' + (2 * r + 9) + '" fill="none" stroke="#ffd23a" stroke-width="2" stroke-dasharray="4 2" opacity="0"/>'
        + '<rect x="-' + (r + 1.5) + '" y="-' + (r + 1.5) + '" width="' + (2 * r + 3) + '" height="' + (2 * r + 3) + '" fill="#4a4e49"/><rect x="-' + r + '" y="-' + r + '" width="' + (2 * r) + '" height="' + (2 * r) + '" fill="#151715"/>'
        + '<g class="vt-cap">' + along.map(function (a) { return tri(a, "lo"); }).join("") + across.map(function (a) { return tri(a, "lc"); }).join("")
        + '<path d="M-' + i.toFixed(1) + " -" + i.toFixed(1) + " L" + i.toFixed(1) + " " + i.toFixed(1) + " M" + i.toFixed(1) + " -" + i.toFixed(1) + " L-" + i.toFixed(1) + " " + i.toFixed(1) + '" stroke="#151715" stroke-width="1.4"/></g></g>';
    };
    // 逆止弁(記号だけ)
    m.check = function (x, y, dir) {
      var t = dir === "v" ? '<path d="M-5 -4 L5 -4 L0 4 Z M-5 5 H5" fill="' + INK + '" stroke="' + INK + '" stroke-width="1.3"/>'
        : dir === "l" ? '<path d="M4 -5 L4 5 L-4 0 Z M-5 -5 V5" fill="' + INK + '" stroke="' + INK + '" stroke-width="1.3"/>'
        : dir === "u" ? '<path d="M-5 4 L5 4 L0 -4 Z M-5 -5 H5" fill="' + INK + '" stroke="' + INK + '" stroke-width="1.3"/>'
        : '<path d="M-4 -5 L-4 5 L4 0 Z M5 -5 V5" fill="' + INK + '" stroke="' + INK + '" stroke-width="1.3"/>';
      L.over += '<g transform="translate(' + x + " " + y + ')"><rect x="-7" y="-7" width="14" height="14" fill="' + BG + '"/>' + t + "</g>";
    };
    // ポンプ(丸と三角。dir = 吐出しの向き d/u/l/r)
    m.pump = function (x, y, r, dir) {
      r = r || 12; var a = r * 0.55, b = r * 0.6;
      var tri = { d: [[-a, -b * 0.6], [a, -b * 0.6], [0, b]], u: [[-a, b * 0.6], [a, b * 0.6], [0, -b]], r: [[-b * 0.6, -a], [-b * 0.6, a], [b, 0]], l: [[b * 0.6, -a], [b * 0.6, a], [-b, 0]] }[dir || "d"];
      L.over += '<g transform="translate(' + x + " " + y + ')"><circle r="' + r + '" fill="' + BG + '" stroke="' + INK + '" stroke-width="2"/><path d="M' + tri.map(function (p) { return p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(" L") + ' Z" fill="' + INK + '"/></g>';
    };
    // 変圧器(2 重丸の標準単線結線図記号)
    m.xfmr = function (x, y, r, dir) {
      r = r || 9; var d = r * 0.6;
      var c1 = dir === "v" ? [0, -d] : [-d, 0], c2 = dir === "v" ? [0, d] : [d, 0];
      L.over += '<g transform="translate(' + x + " " + y + ')"><circle cx="' + c1[0] + '" cy="' + c1[1] + '" r="' + r + '" fill="' + BG + '" stroke="' + INK + '" stroke-width="1.8"/><circle cx="' + c2[0] + '" cy="' + c2[1] + '" r="' + r + '" fill="none" stroke="' + INK + '" stroke-width="1.8"/></g>';
    };
    // 流れ方向表示灯(揚水などの可逆流路用: 決まった向きの矢印タイルが点灯/消灯)
    m.dirLamp = function (id, x, y, dir, col) {
      var pts = { r: "-5,-5 6,0 -5,5", l: "5,-5 -6,0 5,5", d: "-5,-5 5,-5 0,6", u: "-5,5 5,5 0,-6" }[dir || "r"];
      L.tiles += '<g class="dl dl-' + (col || "a") + '" data-mmp="' + id + '" transform="translate(' + x + " " + y + ')">'
        + '<rect x="-10" y="-10" width="20" height="20" fill="#4a4e49"/><rect x="-8.5" y="-8.5" width="17" height="17" fill="#151715"/>'
        + '<polygon class="dl-ar" points="' + pts + '"/></g>';
    };
    m.drum = function (x, y, w, h) { L.over += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + h / 2 + '" fill="' + BG + '" stroke="' + INK + '" stroke-width="2"/>'; };
    m.box = function (x, y, w, h, fill, sw) { L.over += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + (fill || BG) + '" stroke="' + INK + '" stroke-width="' + (sw || 2) + '"/>'; };
    // 煙突(制御盤ミミック盤の単色図記号: 外筒・開放頂部フランジ・破線内筒・基準底線・煙道フランジ記号・大気放出矢印)
    m.stack = function (cx, yTop, yBot, wTop, wBot, opt) {
      opt = opt || {};
      var h = yBot - yTop, fill = opt.fill || BG;
      var hw = function (y) { return (wTop + (wBot - wTop) * (y - yTop) / h) / 2; };
      var xtL = (cx - wTop / 2).toFixed(1), xtR = (cx + wTop / 2).toFixed(1);
      var xbL = (cx - wBot / 2).toFixed(1), xbR = (cx + wBot / 2).toFixed(1);
      var inT = Math.max(3, wTop / 2 - 4), inB = Math.max(4, wBot / 2 - 4);
      var outW = opt.outW || opt.inletH || 6, outH = opt.outH || 18;
      // 開放頂部から大気へ抜ける排ガス放出ライン＋矢印
      var dis = '<path d="M' + cx + " " + (yTop + 2) + " V" + (yTop - outH + 6) + '" stroke="' + C.flue + '" stroke-width="' + outW + '"/>'
        + '<path d="M' + cx + " " + (yTop - outH) + ' l-6 8 h12 Z" fill="' + C.flue + '"/>';
      var s = dis
        // 単色盤面の本体塗り(下層配管の端をきれいに隠す)
        + '<polygon points="' + xtL + "," + yTop + " " + xtR + "," + yTop + " " + xbR + "," + yBot + " " + xbL + "," + yBot + '" fill="' + fill + '"/>'
        // 破線の内筒煙道ガイド(図面記号・絵にしない)
        + '<path d="M' + (cx - inT).toFixed(1) + " " + (yTop + 4) + " L" + (cx - inB).toFixed(1) + " " + (yBot - 4)
        + " M" + (cx + inT).toFixed(1) + " " + (yTop + 4) + " L" + (cx + inB).toFixed(1) + " " + (yBot - 4)
        + '" stroke="#858376" stroke-width="1" stroke-dasharray="4 3"/>'
        // 外筒輪郭(上端は開放口＋外向きリム、下端は単線の基準線)
        + '<path d="M' + (cx - wTop / 2 - 3.5).toFixed(1) + " " + yTop + " H" + xtL + " L" + xbL + " " + yBot
        + " M" + (cx + wTop / 2 + 3.5).toFixed(1) + " " + yTop + " H" + xtR + " L" + xbR + " " + yBot
        + " M" + (cx - wBot / 2 - 5).toFixed(1) + " " + yBot + " H" + (cx + wBot / 2 + 5).toFixed(1)
        + '" fill="none" stroke="' + INK + '" stroke-width="2" stroke-linejoin="miter"/>';
      // 煙道入口のフランジ記号(P&ID の平行短線)
      if (opt.inletY != null) {
        var side = opt.side === "r" ? 1 : -1, ih = (opt.inletH || 6) / 2 + 3, iy = opt.inletY, ix = cx + side * hw(iy);
        var x1 = ix + side * 2.5, x2 = ix + side * 5.5;
        s += '<path d="M' + x1.toFixed(1) + " " + (iy - ih).toFixed(1) + " V" + (iy + ih).toFixed(1)
          + " M" + x2.toFixed(1) + " " + (iy - ih).toFixed(1) + " V" + (iy + ih).toFixed(1)
          + '" stroke="' + INK + '" stroke-width="1.4"/>';
      }
      L.over += s;
    };
    m.under = function (s) { L.under = (L.under || "") + s; };   // 配管より下に描く物 (中を配管が通る容器など)
    m.raw = function (s, top) { if (top) L.top += s; else L.over += s; };
    // 他の系統へ(配管の端の三角)
    m.arrow = function (x, y, dir, c) {
      var p = { l: "M" + x + " " + y + " l8 -6 v12 Z", r: "M" + x + " " + y + " l-8 -6 v12 Z", u: "M" + x + " " + y + " l-6 8 h12 Z", d: "M" + x + " " + y + " l-6 -8 h12 Z" }[dir];
      L.over += '<path d="' + p + '" fill="' + c + '"/>';
    };
    // 名札・7 セグの窓・横長の指示計・運転のランプ(盤の上に置く HTML)
    // cls に "ra" で右揃え、"ca" で中央揃え
    m.tag = function (t, x, y, cls) {
      var tf = /\bra\b/.test(cls || "") ? ";transform:translateX(-100%)" : (/\bca\b/.test(cls || "") ? ";transform:translateX(-50%)" : "");
      ov.push('<span class="mm-tag ' + (cls || "") + '" style="left:' + x + "px;top:" + y + "px" + tf + '">' + esc(t) + "</span>");
    };
    m.note = function (t, x, y, cls) {
      var tf = /\bra\b/.test(cls || "") ? ";transform:translateX(-100%)" : (/\bca\b/.test(cls || "") ? ";transform:translateX(-50%)" : "");
      ov.push('<span class="mm-note' + (cls ? " " + cls : "") + '" style="left:' + x + "px;top:" + y + "px" + tf + '">' + esc(t) + "</span>");
    };
    // 7 セグの窓。cells = 数字の桁の数(窓の幅を変えない)、dec = 小数の桁。値に「,」は使わない(桁の数が変わらないように)
    m.dig = function (key, unit, x, y, w, cells, dec) {
      ov.push('<span class="dig mm-d" data-nolang data-cells="' + (cells || 4) + '" style="left:' + x + "px;top:" + y + "px;width:" + w + 'px"><span data-mm="' + key + '">' + (0).toFixed(dec || 0) + "</span>" + (unit ? ' <span class="unit">' + esc(unit) + "</span>" : "") + "</span>");
    };
    // 横長の指示計: lo〜hi の目盛り。red = 赤い帯の始まり(0〜1)。redLo = 左端の赤い帯の終わり(0〜1)
    m.strip = function (key, x, y, w, lo, hi, unit, red, redLo) {
      w = w || 62;
      ov.push('<span class="strip mm-sm" style="left:' + x + "px;top:" + y + "px;width:" + w + 'px"><span class="bar"><i style="left:25%"></i><i style="left:50%"></i><i style="left:75%"></i>'
        + (redLo != null ? '<span class="rz" style="left:0;width:' + (redLo * 100) + '%"></span>' : "")
        + (red != null ? '<span class="rz" style="left:' + (red * 100) + '%;right:0"></span>' : "") + '<span class="mk" data-mmm="' + key + '" style="left:0%"></span></span>'
        + '<span class="sc"><b>' + esc(lo) + "</b><b>" + esc(hi) + "</b><small>" + esc(unit || "") + "</small></span></span>");
    };
    m.lamp = function (key, x, y) { ov.push('<span class="mm-lp" data-mms="' + key + '" style="left:' + x + "px;top:" + y + 'px"><i class="r"></i><i class="g"></i></span>'); };
    // 単色パイロットランプ(火炎・着火・ヒータ・クラッチなど。色は変えず点灯/消灯のみ)
    m.pilot = function (key, x, y, col) { ov.push('<span class="mm-pt pt-' + (col || "a") + '" data-mmp="' + key + '" style="left:' + x + "px;top:" + y + 'px"><i></i></span>'); };
    m.html = function () {
      var sv = seams.map(function (x) { return '<path d="M' + x + " 0 V" + H + '" stroke="' + SEAM + '" stroke-width="1"/>'; }).join("");
      var screws = [0].concat(seams, [W]).map(function (x) {
        return [x - 7, x + 7].filter(function (q) { return q > 0 && q < W; }).map(function (q) {
          return [7, H - 7].map(function (y) { return '<g transform="translate(' + q + " " + y + ')"><circle r="2.4" fill="' + SEAM + '"/><path d="M-1.7 0 H1.7" stroke="#5d625a" stroke-width=".8" transform="rotate(' + ((q * 7 + y) % 180) + ')"/></g>'; }).join("");
        }).join("");
      }).join("");
      return '<svg class="mm-svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '"><rect width="' + W + '" height="' + H + '" fill="' + BG + '"/>' + sv + screws
        + (L.under || "") + (L.base + L.overPipe).replace(/@pipe(\d+)@/g, function (_, k) { return pipeSvg(+k); }) + L.gaps + L.over + L.arrows + L.tiles + L.top + "</svg>" + ov.join("");
    };
    // 動く物をつかむ
    var E = null;
    m.bind = function (root) {
      E = { d: {}, m: {}, s: {}, v: {}, p: {} };
      [].forEach.call(root.querySelectorAll("[data-mm]"), function (e) { (E.d[e.dataset.mm] = E.d[e.dataset.mm] || []).push(e); });
      [].forEach.call(root.querySelectorAll("[data-mmm]"), function (e) { (E.m[e.dataset.mmm] = E.m[e.dataset.mmm] || []).push(e); });
      [].forEach.call(root.querySelectorAll("[data-mms]"), function (e) { (E.s[e.dataset.mms] = E.s[e.dataset.mms] || []).push(e); });
      [].forEach.call(root.querySelectorAll("[data-vt]"), function (e) { (E.v[e.dataset.vt] = E.v[e.dataset.vt] || []).push(e); });
      [].forEach.call(root.querySelectorAll("[data-mmp]"), function (e) { (E.p[e.dataset.mmp] = E.p[e.dataset.mmp] || []).push(e); });
    };
    // 値を入れる: d = 7 セグの文字、m = 指示計(0〜1)、s = 運転(true/false か {on, blink})、v = 弁({pos:0〜1, go:null/0/1} か true/false)、p = 単色表示灯(true/false)
    m.set = function (o) {
      if (!E) return;
      Object.keys(o.d || {}).forEach(function (k) { (E.d[k] || []).forEach(function (e) { var t = String(o.d[k]); if (e.textContent !== t) e.textContent = t; }); });
      Object.keys(o.m || {}).forEach(function (k) { (E.m[k] || []).forEach(function (e) { var l = (Math.max(0, Math.min(1, o.m[k])) * 100).toFixed(1) + "%"; if (e.style.left !== l) e.style.left = l; }); });
      Object.keys(o.s || {}).forEach(function (k) {
        (E.s[k] || []).forEach(function (e) { var v = o.s[k], on = v && typeof v === "object" ? !!v.on : !!v, bl = !!(v && typeof v === "object" && v.blink); if (e.classList.contains("on") !== on) e.classList.toggle("on", on); if (e.classList.contains("blink") !== bl) e.classList.toggle("blink", bl); });
      });
      Object.keys(o.p || {}).forEach(function (k) {
        (E.p[k] || []).forEach(function (e) { var on = !!o.p[k]; if (e.classList.contains("on") !== on) e.classList.toggle("on", on); });
      });
      Object.keys(o.v || {}).forEach(function (k) {
        var v = o.v[k]; if (typeof v !== "object") v = { pos: v ? 1 : 0 };
        var cls = v.go != null ? (v.go ? "go-o" : "go-c") : (v.pos > 0.98 ? "is-o" : (v.pos < 0.02 ? "is-c" : "is-m"));
        var selOn = o.sel === k;
        (E.v[k] || []).forEach(function (e) {
          var keepSel = o.sel !== undefined ? selOn : (e.getAttribute("class") || "").indexOf(" sel") >= 0;
          var c = "vt " + cls + (keepSel ? " sel" : "");
          if (e.getAttribute("class") !== c) e.setAttribute("class", c);
        });
      });
    };
    return m;
  }
  // 計器ごとの揺らぎ(同じ量を測る別々の計器は、少しずつ違う値を出す。js/fluct.js と同じ考え。模擬時間で進む)
  function Noise() {
    var X = {}, t0 = null, dt = 0;
    function gauss() { var u = 1 - Math.random(), v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
    return {
      step: function (t) { dt = t0 == null || t < t0 || t - t0 > 600 ? 0 : t - t0; t0 = t; },
      n: function (k, sd, tau) { var x = X[k] || 0; if (dt > 0) { var a = Math.exp(-dt / tau); x = x * a + Math.sqrt(1 - a * a) * gauss(); } X[k] = x; return x * sd; }
    };
  }
  // 帯記録紙トレンド記録計(配管操作タブの下段コンソール用。模擬時間で最大 20 分間を保持し、クリーム紙に 4 色ペンで描く)
  function Recorder(series) {
    var SPAN = 1200, buf = [], lastT = null;
    function reset() { buf = []; lastT = null; }
    function push(t, vals) {
      if (t == null || isNaN(t)) return;
      if (lastT != null && (t < lastT - 0.01 || t - lastT > 3600)) reset();
      var v = series.map(function (s) {
        var x = vals && vals[s[0]];
        return typeof x === "number" && isFinite(x) ? x : s[2];
      });
      if (!buf.length || t - buf[buf.length - 1].t >= 2) {
        buf.push({ t: t, v: v });
        while (buf.length > 2 && t - buf[0].t > SPAN + 30) buf.shift();
      } else {
        buf[buf.length - 1] = { t: t, v: v };
      }
      lastT = t;
    }
    function draw(cv) {
      if (!cv || !cv.clientWidth || !cv.clientHeight) return;
      var dpr = 2, W = cv.clientWidth * dpr, H = cv.clientHeight * dpr;
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      var ctx = cv.getContext("2d");
      ctx.fillStyle = "#f3eedc";
      ctx.fillRect(0, 0, W, H);
      var padL = 7 * dpr, padR = 7 * dpr, padT = 6 * dpr, padB = 15 * dpr;
      var gw = W - padL - padR, gh = H - padT - padB;
      if (gw <= 8 || gh <= 8) return;
      var i, j, x, y;
      ctx.strokeStyle = "rgba(130,120,95,.24)"; ctx.lineWidth = 1;
      for (i = 0; i <= 10; i++) { x = padL + gw * i / 10; ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + gh); ctx.stroke(); }
      for (j = 0; j <= 8; j++) { y = padT + gh * j / 8; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + gw, y); ctx.stroke(); }
      ctx.strokeStyle = "rgba(110,95,70,.42)"; ctx.lineWidth = 1.2;
      for (i = 0; i <= 5; i++) { x = padL + gw * i / 5; ctx.beginPath(); ctx.moveTo(x, padT); ctx.lineTo(x, padT + gh); ctx.stroke(); }
      for (j = 0; j <= 4; j++) { y = padT + gh * j / 4; ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + gw, y); ctx.stroke(); }
      ctx.strokeStyle = "#3b3a33"; ctx.lineWidth = 1.5; ctx.strokeRect(padL, padT, gw, gh);
      ctx.fillStyle = "#2d2d28"; ctx.font = (8.5 * dpr) + 'px "Power Panel Maru",sans-serif';
      var tl = ["-20m", "-15m", "-10m", "-5m", "0"];
      for (i = 0; i < tl.length; i++) {
        ctx.textAlign = i === 0 ? "left" : (i === tl.length - 1 ? "right" : "center");
        ctx.fillText(tl[i], padL + gw * i / (tl.length - 1), padT + gh + 11 * dpr);
      }
      if (!buf.length) return;
      var tEnd = buf[buf.length - 1].t, tStart = tEnd - SPAN;
      var clamp01 = function (u) { return u < 0.02 ? 0.02 : (u > 0.98 ? 0.98 : u); };
      series.forEach(function (s, si) {
        var lo = s[2], hi = s[3], span = hi - lo || 1;
        var yOf = function (val) { return padT + gh * (1 - clamp01((val - lo) / span)); };
        ctx.strokeStyle = s[4]; ctx.lineWidth = 1.8 * dpr; ctx.lineJoin = "round";
        ctx.beginPath();
        // 記録開始前の左端は最初の値で水平に伸ばす(開いた直後も記録紙の線が自然に見える)
        var y0 = yOf(buf[0].v[si]);
        ctx.moveTo(padL, y0);
        for (var k = 0; k < buf.length; k++) {
          var u = (buf[k].t - tStart) / SPAN;
          if (u < 0) continue;
          ctx.lineTo(padL + gw * Math.min(1, u), yOf(buf[k].v[si]));
        }
        var yEnd = yOf(buf[buf.length - 1].v[si]);
        ctx.lineTo(padL + gw, yEnd);
        ctx.stroke();
        ctx.fillStyle = s[4]; ctx.beginPath(); ctx.arc(padL + gw, yEnd, 2.6 * dpr, 0, Math.PI * 2); ctx.fill();
      });
    }
    return { push: push, draw: draw, reset: reset };
  }
  window.PPMimic = Mimic; window.PPMimic.C = C; window.PPMimic.Noise = Noise; window.PPMimic.Recorder = Recorder;
})();
