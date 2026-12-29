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
  var MCR = window.PPMCR;   // 2〜10号機: 濃い灰の盤(js/mcr.js)
  if (MCR) { C = MCR.C; BG = MCR.BG; INK = MCR.INK; SEAM = MCR.SEAM; TURB = MCR.TURB; }
  function P(pts) { return "M" + pts.map(function (p) { return p[0] + " " + p[1]; }).join(" L"); }
  function esc(t) { return String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }

  function Mimic(W, H, opt) {
    opt = opt || {};
    var L = { base: "", overPipe: "", gaps: "", over: "", arrows: "", tiles: "", top: "" }, ov = [], seams = opt.seams || [];
    var VAL = {}, ends = [], OBS = [];   // OBS = ポンプ・逆止弁(弁をそろえる時に、重ねない)
    var m = { W: W, H: H, C: C, BG: BG, INK: INK, TURB: TURB, seg: [], pipes: [], arw: [], valves: VAL };
    // 配管。arr = [[区間の番号, 位置 0〜1], ...] に流れの向きの三角
    // 太さは 6 でそろえる(太い排気管 10 以上は別)。4〜9 をまぜると、合流・曲がりの角がはみ出したり欠けたりする(2026-12-29 ユーザーの指摘)
    m.pipe = function (pts, c, w, top, arr) {
      w = w && w >= 9 && (c === C.flue || c === C.air) ? 10 : 6;   // 配管は全部同じ太さ。煙道と風道だけ、どの画面でも 10
      for (var q = 1; q < pts.length; q++) m.seg.push([pts[q - 1][0], pts[q - 1][1], pts[q][0], pts[q][1], w]);
      var s = "@pipe" + m.pipes.length + "@"; m.pipes.push({ pts: pts, c: c, w: w });   // 端の長さは全部の管がそろってから決める(m.html)
      (arr || []).forEach(function (a) {
        var p0 = pts[a[0]], p1 = pts[a[0] + 1], Ln = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ux = (p1[0] - p0[0]) / Ln, uy = (p1[1] - p0[1]) / Ln;
        var mx = p0[0] + (p1[0] - p0[0]) * a[1], my = p0[1] + (p1[1] - p0[1]) * a[1], hw = w / 2 + 3;
        var pt = function (f, g) { return (mx + ux * f - uy * g).toFixed(1) + " " + (my + uy * f + ux * g).toFixed(1); };
        m.arw.push({ x: mx, y: my, r: Math.max(hw, 5), s: '<path d="M' + pt(5, 0) + " L" + pt(-4, hw) + " L" + pt(-4, -hw) + ' Z" fill="' + INK + '"/>' });
      });
      if (top) L.overPipe += s; else L.base += s;
    };
    // 管の端: 同じ色の管と直角に合う所では、相手の管の外側の面までにそろえる。太さの違う管の角がはみ出したり欠けたりしない
    // (2026-12-23 ユーザーの指摘「角がずれてるように見える」)。相手がいない端は、太さの半分だけ伸ばす
    var RND = null;
    function rounds() {
      if (RND) return RND; RND = [];
      L.over.replace(/<rect ([^>]*)>/g, function (_, t) { var g = function (n) { var q = new RegExp('(?:^|\\s)' + n + '="(-?[\\d.]+)"').exec(t); return q ? +q[1] : 0; }, r = g("rx"); if (r > 2 && !/fill="none"/.test(t)) RND.push({ x: g("x"), y: g("y"), w: g("width"), h: g("height"), r: r }); return ""; });
      L.over.replace(/<(?:circle|ellipse) ([^>]*)>/g, function (_, t) { var g = function (n) { var q = new RegExp('(?:^|\\s)' + n + '="(-?[\\d.]+)"').exec(t); return q ? +q[1] : 0; }, rx = g("r") || g("rx"), ry = g("r") || g("ry"); if (g("cx") && !/fill="none"/.test(t)) RND.push({ x: g("cx") - rx, y: g("cy") - ry, w: 2 * rx, h: 2 * ry, r: Math.min(rx, ry) }); return ""; });
      return RND;
    }
    function endPt(k, a, b) {   // b = 端、a = その手前の点
      var me = m.pipes[k], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / n, uy = (b[1] - a[1]) / n, w2 = 0, cut = 0;
      m.pipes.forEach(function (o, j) {
        if (j === k) return;
        for (var q = 1; q < o.pts.length; q++) {
          var s = o.pts[q - 1], e = o.pts[q], len = Math.hypot(e[0] - s[0], e[1] - s[1]) || 1, vx = (e[0] - s[0]) / len, vy = (e[1] - s[1]) / len;
          if (Math.abs(vx * ux + vy * uy) > 0.01) continue;
          var dx = b[0] - s[0], dy = b[1] - s[1], t = dx * vx + dy * vy;
          if (Math.abs(dx * vy - dy * vx) < 0.6 && t > -0.6 && t < len + 0.6) {
            // 相手の途中に合流する時は、外側の面より 1px 手前で止める(縁を二重に塗ると薄い筋が見える)
            var mid = (t > 1 || q > 1) && (t < len - 1 || q < o.pts.length - 1);
            if (o.c !== me.c) { if (mid) cut = Math.max(cut, o.w); return; }   // 違う色の管へ合流する所: 相手の手前の面で止める(上に塗り重ねない。2026-12-29 ユーザーの指摘)
            w2 = Math.max(w2, mid ? Math.max(o.w - 2, 1) : o.w);
          }
        }
      });
      // 角の丸い容器の丸みの所に当たる端は、容器の下まで伸ばす(丸みの分だけ途切れて見えた。2026-12-29 ユーザーの指摘)
      if (!w2 && !cut) rounds().forEach(function (r) {
        var x = b[0] + ux * (r.r + 1), y = b[1] + uy * (r.r + 1);
        if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h && b[0] > r.x - 4 && b[0] < r.x + r.w + 4 && b[1] > r.y - 4 && b[1] < r.y + r.h + 4) w2 = Math.max(w2, me.w + 2 * r.r);
      });
      var ext = w2 ? (w2 - me.w) / 2 : cut ? -(cut + me.w) / 2 : 0;
      return [b[0] + ux * ext, b[1] + uy * ext];
    }
    function pipeSvg(k) {
      var o = m.pipes[k], pts = o.pts.slice(), N = pts.length;
      if (N > 1) { var a = endPt(k, o.pts[1], o.pts[0]), b = endPt(k, o.pts[N - 2], o.pts[N - 1]); pts[0] = a; pts[N - 1] = b; }
      return '<path d="' + P(pts) + '" stroke="' + o.c + '" stroke-width="' + o.w + '" fill="none" stroke-linejoin="miter" stroke-linecap="square"/>';
    }
    // 配管が交わる所(つながっていない)。dir = 上を通る配管の向き
    m.hop = function (x, y, dir, w) {
      w = w && w >= 10 ? w : 6; var h = w / 2 + 0.5, l = w / 2 + 2.5;
      L.gaps += dir === "h" ? '<path d="M' + (x - l) + " " + (y - h) + " H" + (x + l) + " M" + (x - l) + " " + (y + h) + " H" + (x + l) + '" stroke="' + INK + '" stroke-width="1"/>'
        : '<path d="M' + (x - h) + " " + (y - l) + " V" + (y + l) + " M" + (x + h) + " " + (y - l) + " V" + (y + l) + '" stroke="' + INK + '" stroke-width="1"/>';
    };
    // 弁の四角。dir = 配管の向き h/v。ctl = 調節弁(駆動部の傘)。r = 大きさの半分
    m.valve = function (id, x, y, dir, ctl, r) {
      r = r || 9; var i = r * 0.78;
      VAL[id] = { id: id, x: x, y: y, ctl: !!ctl, dir: dir };
      var T = [[-i, -i], [i, -i]], R = [[i, -i], [i, i]], B = [[i, i], [-i, i]], Lf = [[-i, i], [-i, -i]];
      var tri = function (a, cls) { return '<path class="' + cls + '" d="M' + a[0][0].toFixed(1) + " " + a[0][1].toFixed(1) + " L" + a[1][0].toFixed(1) + " " + a[1][1].toFixed(1) + ' L0 0 Z"/>'; };
      var along = dir === "h" ? [Lf, R] : [T, B], across = dir === "h" ? [T, B] : [Lf, R];
      var act = "";
      if (ctl) act = dir === "h" ? '<path d="M0 -' + (r + 1) + " V-" + (r + 7) + '" stroke="' + INK + '" stroke-width="1.4"/><path d="M-7 -' + (r + 7) + " A7 5 0 0 1 7 -" + (r + 7) + ' Z" fill="none" stroke="' + INK + '" stroke-width="1.3"/>'
        : '<path d="M-' + (r + 1) + " 0 H-" + (r + 7) + '" stroke="' + INK + '" stroke-width="1.4"/><path d="M-' + (r + 7) + " -7 A5 7 0 0 0 -" + (r + 7) + ' 7 Z" fill="none" stroke="' + INK + '" stroke-width="1.3"/>';
      // 調節弁は図の上では押せない(調節計で動かす)ので、押ボタンの四角にせず、盤に描いた弁の記号(蝶形)で灯を示す(2026-12-26 ユーザーの指示「クリックで操作できない弁は見た目を変えて」)
      if (ctl) {
        var bw = r + 1, bh = r * 0.72, bt = dir === "h" ? ["M-" + bw + " -" + bh + "V" + bh + "L0 0Z", "M" + bw + " -" + bh + "V" + bh + "L0 0Z"] : ["M-" + bh + " -" + bw + "H" + bh + "L0 0Z", "M-" + bh + " " + bw + "H" + bh + "L0 0Z"];
        L.tiles += '<g class="vt is-c" data-vt="' + id + '" data-ctl="1" transform="translate(' + x + " " + y + ')">'
          + '<rect x="-' + (dir === "h" ? bw : r) + '" y="-' + (dir === "h" ? r : bw) + '" width="' + 2 * (dir === "h" ? bw : r) + '" height="' + 2 * (dir === "h" ? r : bw) + '" fill="' + BG + '"/>'
          + act.replace("M0 -" + (r + 1), "M0 0").replace("M-" + (r + 1) + " 0", "M0 0") + '<g class="vt-cap">' + bt.map(function (t) { return '<path class="lo" d="' + t + '" stroke="' + INK + '" stroke-width="1.2" stroke-linejoin="round"/>'; }).join("") + '</g></g>';
        return;
      }
      L.tiles += '<g class="vt is-c" data-vt="' + id + '" transform="translate(' + x + " " + y + ')">' + act
        + '<rect x="-' + (r + 1.5) + '" y="-' + (r + 1.5) + '" width="' + (2 * r + 3) + '" height="' + (2 * r + 3) + '" fill="#4a4e49"/><rect x="-' + r + '" y="-' + r + '" width="' + (2 * r) + '" height="' + (2 * r) + '" fill="#151715"/>'
        + '<g class="vt-cap">' + along.map(function (a) { return tri(a, "lo"); }).join("") + across.map(function (a) { return tri(a, "lc"); }).join("")
        + '<path d="M-' + i.toFixed(1) + " -" + i.toFixed(1) + " L" + i.toFixed(1) + " " + i.toFixed(1) + " M" + i.toFixed(1) + " -" + i.toFixed(1) + " L-" + i.toFixed(1) + " " + i.toFixed(1) + '" stroke="#151715" stroke-width="1.4"/></g></g>';
    };
    // 逆止弁(記号だけ)
    m.check = function (x, y, dir) {
      OBS.push([x, y, 9]);
      var t = dir === "v" ? '<path d="M-5 -4 L5 -4 L0 4 Z M-5 5 H5" fill="' + INK + '" stroke="' + INK + '" stroke-width="1.3"/>'
        : dir === "l" ? '<path d="M4 -5 L4 5 L-4 0 Z M-5 -5 V5" fill="' + INK + '" stroke="' + INK + '" stroke-width="1.3"/>'
        : dir === "u" ? '<path d="M-5 4 L5 4 L0 -4 Z M-5 -5 H5" fill="' + INK + '" stroke="' + INK + '" stroke-width="1.3"/>'
        : '<path d="M-4 -5 L-4 5 L4 0 Z M5 -5 V5" fill="' + INK + '" stroke="' + INK + '" stroke-width="1.3"/>';
      L.over += '<g transform="translate(' + x + " " + y + ')"><rect x="-8" y="-8" width="16" height="16" fill="#e9e8e0" stroke="' + INK + '" stroke-width="1.5"/>' + t + "</g>";
    };
    // ポンプ(丸と三角。dir = 吐出しの向き d/u/l/r)
    m.pump = function (x, y, r, dir) {
      r = r || 12; OBS.push([x, y, r + 1]); var a = r * 0.55, b = r * 0.6;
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
    m.drum = function (x, y, w, h) { L.over += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + Math.min(w, h) / 2 + '" fill="' + BG + '" stroke="' + INK + '" stroke-width="2"/>'; };
    // 屋外の貯蔵タンク(円すい屋根の立形タンクの図面記号)
    m.tank = function (x, y, w, h) { L.over += '<path d="M' + x + " " + (y + 12) + " L" + (x + w / 2) + " " + y + " L" + (x + w) + " " + (y + 12) + " V" + (y + h) + " H" + x + " Z M" + x + " " + (y + 12) + " H" + (x + w) + '" fill="' + BG + '" stroke="' + INK + '" stroke-width="2" stroke-linejoin="round"/>'; };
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
    // 三角と配管の端の間にすき間を残さない: 同じ色の配管の端が近くにあれば、出る矢印は三角の底まで、入る矢印は三角の先まで配管を伸ばす
    m.arrow = function (x, y, dir, c) {
      ends.push({ x: x, y: y, dir: dir, c: c });
      var no = ends.length - 1, p = { l: "M" + x + " " + y + " l8 -6 v12 Z", r: "M" + x + " " + y + " l-8 -6 v12 Z", u: "M" + x + " " + y + " l-6 8 h12 Z", d: "M" + x + " " + y + " l-6 -8 h12 Z" }[dir];
      L.over += '<path data-ar="' + no + '" d="' + p + '" fill="' + c + '"/>';
    };
    // 名札・7 セグの窓・横長の指示計・運転のランプ(盤の上に置く HTML)
    // cls に "ra" で右揃え、"ca" で中央揃え
    m.tag = function (t, x, y, cls) {
      if (/\bsec\b/.test(cls || "")) y = Math.max(y, 7);   // 区画の題が図の枠に触れない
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
    // 水位の棒(3号機の原子炉水位 js/rpvlevel.js と同じ LED の素子・目盛)。x = 棒の左、y0 = 上の端、n = 素子の数、maj = 数字を書く値、red = [低い側, 高い側](この外で棒が赤)
    m.level = function (key, x, y0, n, lo, hi, maj, red, step) {
      var Pn = 2.90625, h = n * Pn, y = function (v) { return +(y0 + h - h * (v - lo) / (hi - lo)).toFixed(2); }, t = "", d = "", v;
      t += '<g data-mml="' + key + '" data-n="' + n + '" data-lo="' + lo + '" data-hi="' + hi + '" data-red="' + (red || []).join() + '"><rect x="' + x + '" y="' + y0 + '" width="8" height="' + h + '" fill="#1b2821"/><rect class="lv" x="' + x + '" y="' + (y0 + h) + '" width="8" height="0" fill="#86ffc8"/>';
      for (v = 1; v < n; v++) d += "M" + x + " " + (y0 + v * Pn).toFixed(2) + "h8";
      t += '<path d="' + d + '" stroke="#0b0e0b" stroke-width=".85"/></g>'; d = "M" + (x - 2) + " " + y0 + "V" + (y0 + h);
      for (v = lo; v <= hi + 1e-9; v += step) d += "M" + (x - 2) + " " + y(v) + "h-2.6";
      t += '<path d="' + d + '" fill="none" stroke="#e6e4d8" stroke-width=".7"/><path d="' + maj.map(function (q) { return "M" + (x - 2) + " " + y(q) + "h-5"; }).join("") + '" stroke="#e6e4d8" stroke-width="1.1"/>';
      maj.forEach(function (q) { t += '<text x="' + (x - 9) + '" y="' + (y(q) + 2.8) + '" font-size="7.6" text-anchor="end" fill="#e6e4d8" font-family="Power Panel Maru,Arial,sans-serif">' + q + "</text>"; });
      L.top += t;
    };
    // 横長の指示計: lo〜hi の目盛り。red = 赤い帯の始まり(0〜1)。redLo = 左端の赤い帯の終わり(0〜1)
    m.strip = function (key, x, y, w, lo, hi, unit, red, redLo) {
      w = w || 62;
      // 盤のほかの帯指示計と同じ計器(目盛・数字・枠は js/edgemeter.js と css/edgemeter.css)。単位は近くの 7 セグの窓にあるので、倍率(×10³)だけ下に書く
      ov.push('<span class="strip mm-em' + (w < 100 ? " nr" : "") + '" data-nolang style="left:' + x + "px;top:" + y + "px;width:" + w + 'px"><span class="bar" data-range="' + parseFloat(lo) + "," + parseFloat(hi) + '">'
        + (redLo != null ? '<span class="rz" style="left:0;width:' + (redLo * 100) + '%"></span>' : "")
        + (red != null ? '<span class="rz" style="left:' + (red * 100) + '%;right:0"></span>' : "") + '<span class="mk" data-mmm="' + key + '" style="left:0%"></span></span>'
        + (/^×/.test(unit || "") ? "<small>" + esc(unit) + "</small>" : "") + "</span>");
    };
    m.lamp = function (key, x, y) { ov.push('<span class="mm-lp" data-mms="' + key + '" style="left:' + x + "px;top:" + y + 'px"><i class="r"></i><i class="g"></i></span>'); };
    // 単色パイロットランプ(火炎・着火・ヒータ・クラッチなど。色は変えず点灯/消灯のみ)
    m.pilot = function (key, x, y, col) { ov.push('<span class="mm-pt pt-' + (col || "a") + '" data-mmp="' + key + '" style="left:' + x + "px;top:" + y + 'px"><i></i></span>'); };
    function joinArrows() {
      ends.forEach(function (A, ix) {
        var hz = A.dir === "l" || A.dir === "r", sg = (A.dir === "r" || A.dir === "d") ? 1 : -1, best = null, bd = 24;
        m.pipes.forEach(function (o) {
          if (o.c !== A.c) return;
          [0, o.pts.length - 1].forEach(function (k) {
            var e = o.pts[k], off = hz ? Math.abs(e[1] - A.y) : Math.abs(e[0] - A.x), d = hz ? e[0] - A.x : e[1] - A.y;
            var n = o.pts[k === 0 ? 1 : k - 1], along = hz ? Math.abs(n[1] - e[1]) < 0.6 : Math.abs(n[0] - e[0]) < 0.6;
            if (off < 0.6 && along && Math.abs(d) < bd) { bd = Math.abs(d); best = { o: o, k: k, inn: (hz ? n[0] - e[0] : n[1] - e[1]) * sg > 0 }; }
          });
        });
        if (!best) return;
        // 出る矢印: 三角の底まで配管を伸ばす。入る所(三角の向く先へ配管が続く)は、色の三角を描かず、配管を端から始めて中に黒い三角で向きを示す
        // (色の三角と配管のつなぎ目が首のように細く見えた。2026-12-29 ユーザーの指摘)
        var h = best.o.w / 2, p = best.o.pts[best.k] = best.o.pts[best.k].slice(), n = best.o.pts[best.k === 0 ? 1 : best.k - 1];
        var t = best.inn ? -8 + h : -7 - h; if (hz) p[0] = A.x + sg * t; else p[1] = A.y + sg * t;
        if (!best.inn) return;
        L.over = L.over.replace(new RegExp('<path data-ar="' + ix + '"[^>]*>'), "");
        var ax = hz ? p[0] + sg * 9 : A.x, ay = hz ? A.y : p[1] + sg * 9;
        if (m.arw.some(function (q) { return Math.abs(q.x - ax) < 60 && Math.abs(q.y - ay) < 60 && (hz ? Math.abs(q.y - ay) < 1 : Math.abs(q.x - ax) < 1); })) return;
        if (Math.abs(hz ? n[0] - p[0] : n[1] - p[1]) < 22) return;
        var hw = h + 3, F = function (f, g) { return (ax + (hz ? sg * f : g)).toFixed(1) + " " + (ay + (hz ? g : sg * f)).toFixed(1); };
        m.arw.push({ x: ax, y: ay, r: Math.max(hw, 5), s: '<path d="M' + F(5, 0) + " L" + F(-4, hw) + " L" + F(-4, -hw) + ' Z" fill="' + INK + '"/>' });
      });
      ends.length = 0;
    }
    // 弁の位置をそろえる: 横の管の弁は x を、縦の管の弁は y を、近い物どうし(84px 以内)で同じにする。名札も一緒に動かす
    // (2026-12-29 ユーザーの指示「弁の位置も、微妙にずれてるの嫌やん。縦位置揃えてよ」)。管の上を動ける物だけ
    // 図に載せた字・窓・灯の、おおよその四角 [左, 上, 右, 下]
    function rect(h) {
      var q = /left:(-?[\d.]+)px;top:(-?[\d.]+)px/.exec(h), k = (/class="([^"]*)"/.exec(h) || [])[1] || ""; if (!q) return null;
      var x = +q[1], y = +q[2], tx = /mm-(tag|note)/.test(k), w = 0, e = 14, r;
      if (tx) { h.replace(/<[^>]*>/g, "").replace(/&[a-z]+;/g, "&").split("").forEach(function (c) { w += c.charCodeAt(0) > 0x2e80 ? 11 : 6; }); w += 8; }
      else if (/mm-lp/.test(k)) { w = 36; e = 15; } else if (/mm-pt/.test(k)) { w = 15; e = 15; }
      else { r = /width:([\d.]+)px/.exec(h); w = r ? +r[1] : 20; e = 22; }
      if (/\bra\b/.test(k)) x -= w; else if (/\bca\b/.test(k)) x -= w / 2;
      return [x, y, x + w, y + e];
    }
    function shift(r, dx, dy) { return [r[0] + dx, r[1] + dy, r[2] + dx, r[3] + dy]; }
    // 弁の札: 一番近い字 1 つと、すぐ横の灯
    function mine(v) {
      var b = -1, d = 30, o = [];
      ov.forEach(function (h, k) {
        var r = rect(h); if (!r) return;
        var dx = Math.max(r[0] - v.x, 0, v.x - r[2]), dy = Math.max(r[1] - v.y, 0, v.y - r[3]), z = Math.hypot(dx, dy);
        if (/class="mm-(tag|note)/.test(h) && !/\b(sec|eq)\b/.test(h)) { if (z < d) { d = z; b = k; } } else if (/class="mm-(lp|pt)/.test(h) && z < 14) o.push(k);
      });
      if (b >= 0) o.push(b); return o;
    }
    function clash(A, own, v, nx, ny) {
      var n = 0, hit = function (p, q, m) { return p[0] < q[2] - m && p[2] > q[0] + m && p[1] < q[3] - m && p[3] > q[1] + m; };
      A.forEach(function (p, i) {
        ov.forEach(function (h, k) { var r; if (own.indexOf(k) < 0 && (r = rect(h)) && hit(p, r, 1)) n++; });
        if (i < A.length - 1) m.seg.forEach(function (g) { var w = g[4] / 2; if (hit(p, [Math.min(g[0], g[2]) - w, Math.min(g[1], g[3]) - w, Math.max(g[0], g[2]) + w, Math.max(g[1], g[3]) + w], 1)) n++; });
        Object.keys(VAL).forEach(function (k) { var u = VAL[k]; if (u !== v && hit(p, [u.x - 11, u.y - 11, u.x + 11, u.y + 11], 1)) n++; });
      });
      return n;
    }
    function alignValves() {
      ["h", "v"].forEach(function (dir) {
        var a = dir === "h" ? "x" : "y", o = dir === "h" ? "y" : "x", ia = dir === "h" ? 0 : 1, V = Object.keys(VAL).map(function (k) { return VAL[k]; }).filter(function (v) { return v.dir === dir; }).sort(function (p, q) { return p[a] - q[a]; });
        function room(v, t) {   // v を t へ動かせるか
          var on = m.seg.some(function (g) { var lo = Math.min(g[ia], g[ia + 2]), hi = Math.max(g[ia], g[ia + 2]); return Math.abs(g[1 - ia] - v[o]) < 0.6 && Math.abs(g[3 - ia] - v[o]) < 0.6 && lo <= Math.min(v[a], t) - 13 && hi >= Math.max(v[a], t) + 13; });
          if (!on) return false;
          // 動いた先で、弁やその札が、ほかの字・窓・管に重なるなら動かさない
          var nx = dir === "h" ? t : v.x, ny = dir === "h" ? v.y : t, own = mine(v);
          if (t !== v[a] && clash(own.map(function (k) { return shift(rect(ov[k]), nx - v.x, ny - v.y); }).concat([[nx - 12, ny - 12, nx + 12, ny + 12]]), own, v, nx, ny) > clash(own.map(function (k) { return rect(ov[k]); }).concat([[v.x - 12, v.y - 12, v.x + 12, v.y + 12]]), own, v, v.x, v.y)) return false;
          var lo = Math.min(v[a], t) - 22, hi = Math.max(v[a], t) + 22;
          if (Object.keys(VAL).some(function (k) { var w = VAL[k]; return w !== v && Math.abs(w[o] - v[o]) < 22 && w[a] > lo && w[a] < hi; })) return false;
          if (OBS.some(function (q) { return Math.abs(q[1 - ia] - v[o]) < q[2] + 8 && q[ia] > Math.min(v[a], t) - q[2] - 11 && q[ia] < Math.max(v[a], t) + q[2] + 11; })) return false;
          return !m.seg.some(function (g) { return Math.abs(g[ia] - g[ia + 2]) < 0.6 && g[ia] > lo + 8 && g[ia] < hi - 8 && Math.min(g[1 - ia], g[3 - ia]) < v[o] + 4 && Math.max(g[1 - ia], g[3 - ia]) > v[o] - 4; });
        }
        for (var i = 0; i < V.length;) {
          var G = [V[i]], j = i + 1; while (j < V.length && V[j][a] - V[i][a] <= 84) G.push(V[j++]);
          i = j; if (G.length < 2) continue;
          var n = {}, best = null; G.forEach(function (v) { n[v[a]] = (n[v[a]] || 0) + 1; });
          Object.keys(n).forEach(function (t) { t = +t; var c = G.filter(function (v) { return v[a] === t || room(v, t); }).length + n[t] / 100; if (!best || c > best.c) best = { t: t, c: c }; });
          G.forEach(function (v) {
            var d = best.t - v[a]; if (!d || !room(v, best.t)) return;
            var x = v.x, y = v.y, own = mine(v); v[a] = best.t;
            L.tiles = L.tiles.replace('data-vt="' + v.id + '"', "data-vt=@"); L.tiles = L.tiles.replace(new RegExp('(data-vt=@[^>]*transform="translate\\()[^)]*'), "$1" + v.x + " " + v.y).replace("data-vt=@", 'data-vt="' + v.id + '"');
            own.forEach(function (k) { ov[k] = ov[k].replace(/left:(-?[\d.]+)px;top:(-?[\d.]+)px/, function (m0, l, tp) { return "left:" + (+l + v.x - x) + "px;top:" + (+tp + v.y - y) + "px"; }); });
          });
        }
      });
    }
    m.html = function () {
      joinArrows(); alignValves();
      // 弁・ポンプ・逆止弁に触れる向きの三角は描かない
      var near = Object.keys(VAL).map(function (k) { return [VAL[k].x, VAL[k].y, 10]; }).concat(OBS);
      m.arw = m.arw.filter(function (a) { return !near.some(function (q) { return Math.abs(a.x - q[0]) < q[2] + 9 && Math.abs(a.y - q[1]) < q[2] + 9; }); });
      L.arrows = m.arw.map(function (a) { return a.s; }).join("");
      var sv = seams.map(function (x) { return '<path d="M' + x + " 0 V" + H + '" stroke="' + SEAM + '" stroke-width="1"/>'; }).join("");
      var screws = [0].concat(seams, [W]).map(function (x) {
        return [x - 7, x + 7].filter(function (q) { return q > 0 && q < W; }).map(function (q) {
          return [7, H - 7].map(function (y) { return '<g transform="translate(' + q + " " + y + ')"><circle r="2.4" fill="' + SEAM + '"/><path d="M-1.7 0 H1.7" stroke="#5d625a" stroke-width=".8" transform="rotate(' + ((q * 7 + y) % 180) + ')"/></g>'; }).join("");
        }).join("");
      }).join("");
      var out = '<svg class="mm-svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + " " + H + '"><rect width="' + W + '" height="' + H + '" fill="' + BG + '"/>' + sv + screws
        + (L.under || "") + (L.base + L.overPipe).replace(/@pipe(\d+)@/g, function (_, k) { return pipeSvg(+k); }) + L.gaps + L.over + L.arrows + L.tiles + L.top + "</svg>";
      return (MCR ? MCR.svg(out) : out) + ov.join("");
    };
    // 動く物をつかむ
    var E = null;
    m.bind = function (root) {
      E = { d: {}, m: {}, s: {}, v: {}, p: {}, l: {} };
      [].forEach.call(root.querySelectorAll("[data-mml]"), function (e) { (E.l[e.dataset.mml] = E.l[e.dataset.mml] || []).push(e); });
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
      Object.keys(o.l || {}).forEach(function (k) {
        (E.l[k] || []).forEach(function (e) {
          var n = +e.dataset.n, lo = +e.dataset.lo, hi = +e.dataset.hi, r = e.dataset.red.split(","), v = o.l[k], on = Math.round(n * Math.max(0, Math.min(1, (v - lo) / (hi - lo)))), b = e.querySelector(".lv"), f = e.firstChild, H1 = n * 2.90625;
          var c = r.length > 1 && (v <= +r[0] || v >= +r[1]) ? "#ff6a58" : "#86ffc8"; if (e._q === on + c) return; e._q = on + c;
          b.setAttribute("y", +f.getAttribute("y") + H1 - on * 2.90625); b.setAttribute("height", on * 2.90625); b.setAttribute("fill", c);
        });
      });
      Object.keys(o.s || {}).forEach(function (k) {
        (E.s[k] || []).forEach(function (e) { var v = o.s[k], on = v && typeof v === "object" ? !!v.on : !!v, bl = !!(v && typeof v === "object" && v.blink); if (e.classList.contains("on") !== on) e.classList.toggle("on", on); if (e.classList.contains("blink") !== bl) e.classList.toggle("blink", bl); });
      });
      Object.keys(o.p || {}).forEach(function (k) {
        (E.p[k] || []).forEach(function (e) { var on = !!o.p[k]; if (e.classList.contains("on") !== on) e.classList.toggle("on", on); });
      });
      Object.keys(o.v || {}).forEach(function (k) {
        var v = o.v[k]; if (typeof v !== "object") v = { pos: v ? 1 : 0 };
        var cls = v.go != null ? (v.go ? "go-o" : "go-c") : (v.pos > 0.98 ? "is-o" : (v.pos < 0.02 ? "is-c" : "is-m"));
        // 調節弁(ctl)は点滅させない。運転中はずっと自動で少しずつ動くので、点滅は「開け閉めの途中」の仕切弁だけに使う(2026-12-28 ユーザーの指摘)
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
  /* 系統盤の記録計(模擬時間で最大 20 分)。series = [[キー, 名前, 下限, 上限, 色, 単位], ...]。span = 画面に出る長さ(秒) */
  var REC_N = 0;
  function Recorder(series, opt) {
    opt = opt || {};
    var SPAN = opt.span || 1200, buf = [], lastT = null;
    function reset() { buf = []; lastT = null; }
    function push(t, vals) {
      if (t == null || isNaN(t)) return;
      if (lastT != null && (t < lastT - 0.01 || t - lastT > 3600)) reset();
      var v = series.map(function (s) { var x = vals && vals[s[0]]; return typeof x === "number" && isFinite(x) ? x : s[2]; });
      // 一番後ろの点は「今」の点で、2 秒たつまで書き替える。間隔は 1 つ前の点から測る(後ろの点から測ると、いつまでも 1 点のままで線が出ない)
      if (buf.length < 2 || t - buf[buf.length - 2].t >= 2) {
        buf.push({ t: t, v: v });
        while (buf.length > 2 && t - buf[0].t > SPAN + 30) buf.shift();
      } else buf[buf.length - 1] = { t: t, v: v };
      lastT = t;
    }
    (window.PPRecs = window.PPRecs || {})["r" + REC_N++ + series.map(function (s) { return s[0]; }).join(".")] = function () { return buf; };   // マルチで記録を全員でそろえる(js/multiplayer.js の recTick)
    return { push: push, draw: function (cv) { paper(cv, series, buf, SPAN, opt); }, reset: reset };
  }
  function two(n) { return (n < 10 ? "0" : "") + n; }
  function lab(x) { var a = Math.abs(x); return String(+x.toFixed(a >= 100 ? 0 : a >= 10 ? 1 : 2)); }
  /* 記録計の画面 = 中央制御盤のトレンド表示(女川2号機の中央制御盤のディスプレイ、図12「トレンド表示(例)」と同じ作り)。
   * 段の付いた黒い枠、黒い画面。上(横長の画面では右)に点の一覧(色の四角・名前・今の値・単位)、枡目は白い実線、
   * 上の縁に点ごとの目盛の上限、下の縁に下限(点の色)、下に時刻(緑)、今の所に橙の縦線。
   * buf = [{t, v:[点ごとの値]}, ...](値が無い時は NaN で線を切る)。名前は盤の凡例から取る(言葉の切替に付いていく) */
  var F = '"PP Screen","MS Gothic",Consolas,monospace', FN = F;   // 画面(トレンド)の字。css/screen.css
  var PEN = ["#f6ee3a", "#38dcf2", "#ea52d8", "#46e25a", "#ff9c38", "#f2f2f2", "#8f9bff", "#ff5a50", "#a8b0b8"], GRN = "#46e25a", HUE = {};
  function rgb(h) { var m = /^#(\w)(\w)(\w)$/.exec(h); if (m) h = "#" + m[1] + m[1] + m[2] + m[2] + m[3] + m[3]; m = /^#(\w\w)(\w\w)(\w\w)$/.exec(h); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : null; }
  // 測定点を選べる記録計は、選択の札と同じ色相で光る色にする
  function glow(h) {
    if (HUE[h]) return HUE[h];
    var q = rgb(h); if (!q) return HUE[h] = h;
    var r = q[0] / 255, g = q[1] / 255, b = q[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, u;
    if (d < 0.09) return HUE[h] = "#f2f2f2";
    u = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return HUE[h] = "hsl(" + Math.round(u * 60) + ",90%," + (u > 3.4 && u < 5 ? 70 : 60) + "%)";
  }
  // 名前は画面の中に出るので、盤の凡例(選べない物)と、紙の記録計の時の枠は出さない
  function setup(cv) {
    if (cv._lcd) return; cv._lcd = 1; cv.classList.add("lcdcv");
    var pa = cv.closest(".panel,.sect") || cv.parentElement, b = cv.closest(".tbox,.pp-rbox,#recCase,#recWrap"), m = cv.closest(".mrec");
    if (b) b.classList.add("lcdbox"); if (m) { m.classList.add("lcdrec"); if (m.clientHeight > 150) m.classList.add("lcdtall"); }
    if (pa) [].forEach.call(pa.querySelectorAll(".tleg,.recleg,.pp-rleg"), function (e) { e.classList.add("lcdleg"); });
    if (MCR && pa) [].forEach.call(pa.querySelectorAll("label.lab>i"), function (e) { var c = /#\w{6}/.exec(e.getAttribute("style") || ""); if (c) { e.dataset.c0 = "rgb(" + rgb(c[0]).join(", ") + ")"; e.style.background = glow(c[0]); } });   // 選択の札も画面の線と同じ色
  }
  function names(cv, series) {
    var pa = cv.closest(".panel,.sect") || cv.parentElement, by = {};
    if (cv.closest(".t9one")) return [].map.call(cv.closest("#trend9").querySelectorAll(".t9l"), function (e) { return e.textContent.trim(); });
    [].forEach.call(pa.querySelectorAll(".tleg i,.pp-rleg i,.mtpick i,.pensel i,.recleg i,.recleg span,span.recleg"), function (e) {
      var isI = e.tagName === "I", col = isI ? e.dataset.c0 || e.style.backgroundColor : e.style.color; if (!col || by[col]) return;
      var t = (isI ? e.parentElement.textContent.slice(e.textContent.length) : e.textContent).replace(/[■―]/g, "").trim(); if (t) by[col] = t;
    });
    return series.map(function (s) {
      var q = rgb(s[4]), t = (q && by["rgb(" + q.join(", ") + ")"]) || s[1] || "", un = s[5] || "";
      t = t.replace(/\s*\((lgA|lg cps|lg|%|ppm|kPa|℃)\)\s*$/, "").trim();
      if (un && t.length > un.length + 1 && t.slice(-un.length - 1) === " " + un) t = t.slice(0, -un.length - 1);
      return t;
    });
  }
  var UNIT = { "IRM%": "%", "APRM%": "%", "SP%": "%", "H2%": "%", "O2%": "%", "NOx": "ppm", "SOx": "ppm" };
  function num(v, s) { var w = Math.abs(s[3] - s[2]), d = w >= 1000 ? 0 : w >= 50 ? 1 : w >= 3 ? 2 : 3, t = v.toFixed(d); return /^-0(\.0*)?$/.test(t) ? t.slice(1) : t; }
  function fit(c, t, w) { if (c.measureText(t).width <= w) return t; while (t.length > 1 && c.measureText(t + "…").width > w) t = t.slice(0, -1); return t + "…"; }
  function paper(cv, series, buf, SPAN) {
    if (!cv || !cv.clientWidth) return;
    setup(cv);
    if (!cv.clientHeight) return;
    var k = 2, W = cv.clientWidth, H = cv.clientHeight, n = series.length, i, j;
    if (cv.width !== W * k || cv.height !== H * k) { cv.width = W * k; cv.height = H * k; }
    var c = cv.getContext("2d"); c.setTransform(k, 0, 0, k, 0, 0);
    // 枠(外の縁・段・画面)
    var B = H < 130 || W < 240 ? 6 : H < 260 ? 9 : 13, e = Math.round(B * .5), x = B, y = B, w = W - 2 * B, h = H - 2 * B; if (w < 60 || h < 40 || !n) return;
    c.fillStyle = "#1d1d1f"; c.fillRect(0, 0, W, H);
    c.fillStyle = "#3b3b3e"; c.fillRect(0, 0, W, 1); c.fillRect(0, 0, 1, H); c.fillStyle = "#0c0c0d"; c.fillRect(0, H - 1, W, 1); c.fillRect(W - 1, 0, 1, H);
    c.fillStyle = "#101011"; c.fillRect(e, e, W - 2 * e, H - 2 * e); c.fillStyle = "#353538"; c.fillRect(e, H - e - 1, W - 2 * e, 1); c.fillRect(W - e - 1, e, 1, H - 2 * e);
    c.fillStyle = "#050506"; c.fillRect(x, y, w, h);
    var sel = !!(cv.closest(".panel,.sect") || cv).querySelector(".pensel,.mtpick"), col = series.map(function (s, si) { return sel ? glow(s[4]) : PEN[si % PEN.length]; });
    var nm = names(cv, series), last = buf.length ? buf[buf.length - 1] : null, tEnd = last ? last.t : 0;
    var ss = Math.floor(tEnd), clk = two(Math.floor(ss / 3600) % 24) + ":" + two(Math.floor(ss / 60) % 60) + ":" + two(ss % 60);
    c.textBaseline = "middle";
    x += 4; y += 3; w -= 8; h -= 5;
    // 点の一覧(単位・値の幅は、目盛の両端の桁から決める。名前は切らない)
    var uW = function (fs) { c.font = fs + "px " + FN; return Math.max.apply(0, series.map(function (s) { return c.measureText(UNIT[s[5]] || s[5] || "").width; })) + Math.round(fs * .7); };   // 単位の列(左端をそろえる)と、値との間
    var need = function (fs) { var u = uW(fs), a = 0; series.forEach(function (s, si) { c.font = fs + "px " + FN; var v = Math.max(c.measureText(num(s[3], s)).width, c.measureText(num(s[2], s)).width, fs * 3); c.font = fs + "px " + F; a = Math.max(a, v + c.measureText(nm[si]).width); }); return Math.ceil(a + u + fs * 1.1 + 12); };
    var row = function (si, cx, cy, cw, rh, fs) {
      var s = series[si], v = last ? last.v[si] : NaN, un = UNIT[s[5]] || s[5] || "", uw = uW(fs), t = isFinite(v) ? (s[6] && Math.abs(v) >= 1000 ? "∞" : num(v, s)) : s[6] && last ? "∞" : "-----";
      c.fillStyle = col[si]; c.fillRect(cx, cy + rh / 2 - fs * .55, fs * 1.1, fs * 1.1);
      c.font = fs + "px " + FN; c.fillStyle = GRN; c.textAlign = "left"; c.fillText(un, cx + cw - uw + Math.round(fs * .7), cy + rh / 2 + .5);
      c.textAlign = "right"; c.fillText(t, cx + cw - uw, cy + rh / 2 + .5); var vw = Math.max(c.measureText(t).width, fs * 3);
      c.fillStyle = col[si]; c.textAlign = "left"; c.font = fs + "px " + F; c.fillText(fit(c, nm[si], cw - uw - vw - fs * 1.1 - 9), cx + fs * 1.1 + 4, cy + rh / 2 + .5);
    };
    var side = w > h * 1.9, px = x, py = y, pw = w, ph = h, rh, fs;
    if (side) {
      rh = Math.min(24, (h - 13) / n); fs = Math.min(12.5, Math.max(8, rh * .74));
      while (fs > 8.5 && need(fs) > w * .5) fs -= .5;
      var lw = Math.round(Math.max(118, Math.min(w * .56, Math.max(need(fs), Math.min(190, w * .27)))));
      c.fillStyle = GRN; c.font = "10px " + FN; c.textAlign = "right"; c.fillText(clk, x + w, y + 5.5);
      for (i = 0; i < n; i++) row(i, x + w - lw, y + 13 + i * rh, lw, rh, fs);
      pw = w - lw - 10;
    } else {
      var two2 = n > 6, nr = two2 ? Math.ceil(n / 2) : n; rh = Math.min(h >= 300 ? 19 : 15, h * .36 / nr); fs = Math.min(13, Math.max(8, rh * .78));
      c.fillStyle = GRN; c.font = "10px " + FN; c.textAlign = "right"; c.fillText(clk, x + w, y + 5.5);
      for (i = 0; i < n; i++) row(i, x + (two2 && i >= nr ? w / 2 + 6 : 0), y + 13 + (i % nr) * rh, two2 ? w / 2 - 6 : w, rh, fs);
      py = y + 13 + nr * rh + 4; ph = h - (py - y);
    }
    // 枡目
    var y0 = py + 11, y1 = py + ph - 21, x0 = px + 1, x1 = px + pw - (pw > 200 ? 16 : 5), gw = x1 - x0, gh = y1 - y0; if (gw < 30 || gh < 14) return;
    var pps = gw / SPAN, DV = [10, 30, 60, 120, 300, 600, 1200, 3600], div = DV[DV.length - 1];
    for (i = 0; i < DV.length; i++) if (DV[i] * pps >= 30) { div = DV[i]; break; }
    var xT = function (t) { return x1 - (tEnd - t) * pps; }, yOf = function (s, v) { var u = s[6] ? .5 + .5 * s[3] / v : (v - s[2]) / ((s[3] - s[2]) || 1);   // s[6]: 周期計の目盛(1/T)。まん中が ∞、上の縁 +20 s、下の縁 −20 s
      return y1 - gh * (u < 0 ? 0 : u > 1 ? 1 : u); };
    c.strokeStyle = "#8b9096"; c.lineWidth = .6; c.beginPath();
    var hd = gh >= 60 ? 5 : gh >= 32 ? 4 : 2; for (j = 0; j <= hd; j++) { var yy = y1 - gh * j / hd; c.moveTo(x0, yy); c.lineTo(px + pw, yy); }
    for (i = 0; x1 - i * div * pps >= x0 - .5; i++) { c.moveTo(x1 - i * div * pps, y0); c.lineTo(x1 - i * div * pps, y1); }
    c.moveTo(x0, y0); c.lineTo(x0, y1); c.stroke();
    // 時刻(今 = 0、左へ さかのぼる 分・秒)
    var lb = 1, big = gh > 180 ? 10 : 8; while (lb * div * pps < (big > 8 ? 42 : 34) || SPAN >= 300 && lb * div % 60) lb++;
    c.fillStyle = GRN; c.font = big + "px " + FN;
    var sec = div * lb < 60; for (i = 0; i * lb * div <= SPAN; i++) { var a = i * lb * div, xl = x1 - a * pps; if (xl < x0 + (a ? (sec ? 14 : 30) : 0)) break; c.textAlign = "center"; c.fillText(a ? "-" + lab(sec ? a : a / 60) : "0", xl, y1 + 6.5); }
    c.textAlign = "left"; c.fillText(sec ? "s" : "min", x0, y1 + 6.5);
    // 点ごとの上限(上の縁)と下限(下の縁)
    var cwid = Math.min(46, gw / n), cell = div * pps, off = (gw % cell) > 1 && cell - gw % cell > 1; if (!off && Math.ceil(32 / cell) * cell * n <= gw + 1) cwid = Math.ceil(32 / cell) * cell;   // 縦の枡目にそろえる
    c.textAlign = "left"; c.font = big + "px " + FN;
    series.forEach(function (s, si) { c.fillStyle = col[si]; var xx = x0 + si * cwid; c.fillText(fit(c, lab(s[3]), cwid - 2), xx, y0 - 5); c.fillText(fit(c, lab(s[2]), cwid - 2), xx, y1 + 16); });
    // 線
    c.save(); c.beginPath(); c.rect(x0, y0 - 1, gw + 1, gh + 2); c.clip(); c.lineJoin = "round"; c.lineWidth = 1.2;
    if (last) for (var si = n - 1; si >= 0; si--) {
      var s = series[si], on = false; c.strokeStyle = col[si]; c.beginPath();
      for (var q = buf.length - 1; q >= 0; q--) { var vq = buf[q].v[si]; if (!isFinite(vq) && !s[6]) { on = false; continue; } var X = xT(buf[q].t), Y = yOf(s, vq); if (on) c.lineTo(X, Y); else c.moveTo(X, Y); on = true; if (tEnd - buf[q].t > SPAN) break; }
      c.stroke();
    }
    c.restore();
    c.strokeStyle = "#ff9c38"; c.lineWidth = 1; c.beginPath(); c.moveTo(x1, y0 - 3); c.lineTo(x1, y1 + 2); c.stroke();
  }
  /* 各盤の記録計(hist = 記録の配列、series = [{label,lo,hi,unit,color,get}])を、同じトレンド表示で描く */
  function trend(cv, hist, series, span, tk) {
    if (!cv) return;
    cv._re = function () { trend(cv, hist, series, span, tk); };   // 盤を並べ直した時に、新しい大きさで描き直す(js/board4.js)
    if (!cv.clientWidth) return;
    setup(cv);
    if (!cv.clientHeight) return;
    var W = cv.clientWidth * 2, H = cv.clientHeight * 2;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    if (window.PPPut && PPPut.same(cv, ["trd", W, H, document.documentElement.getAttribute("data-plang"), hist.length, hist[0], hist[hist.length - 1], series.map(function (q) { return [q.label, q.color, q.lo, q.hi, q.max, q.unit].join(); }).join(";")])) return;
    var rows = series.map(function (q, i) { return [i, q.label || "", q.lo != null ? q.lo : 0, q.hi != null ? q.hi : q.max != null ? q.max : 100, q.color, q.unit || "", !!q.inv]; });
    paper(cv, rows, hist.map(function (p) { return { t: p[tk || "t"], v: series.map(function (q) { var v = q.get(p); return typeof v === "number" ? v : q.inv ? Infinity : NaN; }) }; }), span || 900);
  }
  /* 弁の駆動部の盤 (配管操作の右の盤。全号機): 過トルクで止まった電動弁の復帰と、現場員の手動ハンドル。
   * 現場員のボタンは実際の盤に無い物なので出さず、設定の窓から押す(js/train-ctl.js。2026-12-26 ユーザーの指示)。
   * 出動を押して点いている間に図の弁を押すと、その弁へ現場員が向かう(点滅 = 移動中、点灯 = 着いて手動ハンドルで操作中)。もう一度押すと引き揚げる */
  Mimic.vsv = {
    html: function () {
      return '<div class="pps-cells pp-vsv"><div><span class="lab">過トルク</span><button type="button" data-lens="am" data-vsv="reset" data-vcmd="reset" data-vid="ALL">復帰</button></div>'
        + '<div style="display:none !important"><span class="lab">現場員</span><button type="button" class="pp-arm" data-lens="am" data-vsv="crew">出動</button></div></div>';
    },
    lit: function (root, ot, crew, armed) {
      var r = root.querySelector('[data-vsv="reset"]'), c = root.querySelector('[data-vsv="crew"]'); if (!r) return;
      r.classList.toggle("on", !!ot);
      var on = !!(armed || crew), go = !!(crew && !crew.at);
      c.classList.toggle("on", on); c.classList.toggle("blink", go);
      if (crew) { c.setAttribute("data-vcmd", "crew"); c.setAttribute("data-vid", crew.v); } else { c.removeAttribute("data-vcmd"); c.removeAttribute("data-vid"); }
    }
  };
  window.PPMimic = Mimic; window.PPMimic.C = C;
  // 図の倍率。スマホの縦積みでは、幅に合わせると字が読めないので高さに合わせ、横は指で送る(css/mimic.css の終わり)
  window.PPMimic.fitK = function (cw, ch, W, H) { return document.body.classList.contains("sim-mobile") ? ch / H : Math.min(cw / W, ch / H); };
  // 模式板を箱に収まる大きさにして、真ん中に置く(箱の高さが決まっている盤でも、図が切れない)
  window.PPMimic.fit = function (host, inner, W, H) {
    var w = host.clientWidth, h = host.clientHeight, k = w / W; if (h && h / H < k * .99) k = h / H;
    inner.style.transform = "scale(" + k.toFixed(4) + ")"; inner.style.left = Math.max(0, (w - W * k) / 2).toFixed(1) + "px"; inner.style.top = Math.max(0, (h - H * k) / 2).toFixed(1) + "px";
    if (host.style.backgroundColor === "") host.style.backgroundColor = BG;
  }; window.PPMimic.Noise = Noise; window.PPMimic.Recorder = Recorder; window.PPMimic.trend = trend;
})();
