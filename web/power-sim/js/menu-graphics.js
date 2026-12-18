/* メニュー画面の構造図(DCS グラフィック画面に載せる、設備の立体切断図)。
 * 2026-12-12 ユーザーの指示「構造図はやり直し・描き込み・本物の構造図を参照」により全面描き直し。
 * 各号機とも、公開されている構造図(建屋断面・カットアウェイ図)の機器配置と寸法比に合わせ、
 * 前面の壁を取り払った斜投影の切断図として描く。主な機器に引き出し線で名称を付け、
 * 定格値を黒地に水色の数値で添える。
 * 使い方: PPSMenuGraphic(id, lang) → <svg> の文字列 */
(function () {
  "use strict";
  var W = 1000, H = 330;
  var OX = 0.55, OY = -0.3;           // 奥行き 1 あたりの画面上のずれ(斜投影)
  var INK = "#000", LBL = "#0a1a5a";
  var STEAM = "#d81010", FEED = "#1050c0", AIR = "#2a90c8", FLUE = "#5a5a5a", HOTG = "#d06000", OIL = "#a07000";
  function f1(v) { return Math.round(v * 10) / 10; }
  function hx(c) { c = c.replace("#", ""); return [parseInt(c.substr(0, 2), 16), parseInt(c.substr(2, 2), 16), parseInt(c.substr(4, 2), 16)]; }
  function sh(c, k) { // k>0 明るく / k<0 暗く
    var a = hx(c).map(function (v) { v = k > 0 ? v + (255 - v) * k : v * (1 + k); return Math.max(0, Math.min(255, Math.round(v))); });
    return "#" + a.map(function (v) { return (v < 16 ? "0" : "") + v.toString(16); }).join("");
  }
  function tw(s, sz) { var n = 0; for (var i = 0; i < s.length; i++) n += s.charCodeAt(i) > 255 ? sz : sz * 0.58; return n; }

  function G(pre, en) {
    var o = [], top = [], g = {}, P = pre;
    g.t = function (ja, e) { return en && e != null ? e : ja; };
    function lgH(id, st) { return '<linearGradient id="' + P + id + '" x1="0" y1="0" x2="1" y2="0">' + st + "</linearGradient>"; }
    function lgV(id, st) { return '<linearGradient id="' + P + id + '" x1="0" y1="0" x2="0" y2="1">' + st + "</linearGradient>"; }
    function stp(a) { return a.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>'; }).join(""); }
    g.defs = "<defs>" +
      '<pattern id="' + P + 'c" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#cbc5b4"/><path d="M0 7 L7 0" stroke="#8d8676" stroke-width=".7"/><circle cx="2" cy="2" r=".6" fill="#7a7464"/><circle cx="5" cy="5.5" r=".5" fill="#7a7464"/></pattern>' +
      '<pattern id="' + P + 'r" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#a99f88"/><path d="M0 12 L12 0 M-3 3 L3 -3 M9 15 L15 9" stroke="#857b66" stroke-width=".8"/><circle cx="3" cy="8" r="1" fill="#8e846e"/></pattern>' +
      '<pattern id="' + P + 'g" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#4e5257"/><path d="M0 0 H5 M0 0 V5" stroke="#383b3f" stroke-width=".6"/></pattern>' +
      '<pattern id="' + P + 'e" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#d9cfa8"/><circle cx="1.5" cy="1.5" r=".7" fill="#a89c70"/><circle cx="4.5" cy="4" r=".6" fill="#a89c70"/></pattern>' +
      lgH("m", stp([[0, "#6a737c"], [.3, "#dfe4e8"], [.55, "#b9c1c8"], [1, "#5e676f"]])) +       // 金属(縦の円筒)
      lgV("mv", stp([[0, "#e6eaee"], [.35, "#c4cbd2"], [1, "#6c757e"]])) +                       // 金属(横の円筒)
      lgH("i", stp([[0, "#30363c"], [.6, "#555d65"], [1, "#7a828a"]])) +                         // 円筒の内面
      lgH("wc", stp([[0, "#3f6a9c"], [.3, "#a8ccee"], [.6, "#7aa6d6"], [1, "#2f5a8c"]])) +
      lgH("cv", stp([[0, "#8a8578"], [.5, "#d6d1c4"], [1, "#8a8578"]])) +
      lgH("cc", stp([[0, "#8a8476"], [.35, "#e2ddd0"], [1, "#7a7466"]])) +
      lgV("w", stp([[0, "#9cc6ef"], [1, "#3f78b8"]])) +                                           // 水
      lgH("cu", stp([[0, "#c87838"], [.4, "#f0b070"], [1, "#8a4a18"]])) +                       // 銅・巻線
      lgV("gr", stp([[0, "#d8dde2"], [1, "#a8b0b8"]])) +                                         // 壁の奥
      lgV("sky", stp([[0, "#c9d3dc"], [1, "#e6eaee"]])) +
      '<radialGradient id="' + P + 'f"><stop offset="0" stop-color="#fff6b0"/><stop offset=".45" stop-color="#ffb020"/><stop offset="1" stop-color="#d84000" stop-opacity="0"/></radialGradient>' +
      lgV("hg", stp([[0, "#e88a40"], [1, "#a8a098"]])) +                                         // 排ガス(高温→低温)
      "</defs>";
    g.C = "url(#" + P + "c)"; g.R = "url(#" + P + "r)"; g.GR = "url(#" + P + "g)"; g.E = "url(#" + P + "e)";
    g.M = "url(#" + P + "m)"; g.MV = "url(#" + P + "mv)"; g.I = "url(#" + P + "i)"; g.WT = "url(#" + P + "w)";
    g.CU = "url(#" + P + "cu)"; g.WALL = "url(#" + P + "gr)"; g.FL = "url(#" + P + "f)"; g.HG = "url(#" + P + "hg)"; g.SKY = "url(#" + P + "sky)"; g.CV = "url(#" + P + "cv)";
    g.raw = function (s) { o.push(s); };
    function at(f, s, w) { return ' fill="' + (f || "none") + '" stroke="' + (s === undefined ? "#000" : s || "none") + '" stroke-width="' + (w == null ? 1 : w) + '"'; }
    g.path = function (d, f, w, s) { o.push('<path d="' + d + '"' + at(f, s, w) + "/>"); };
    g.poly = function (pts, f, w, s) { o.push('<path d="M' + pts.map(function (p) { return f1(p[0]) + " " + f1(p[1]); }).join(" L") + ' Z"' + at(f, s, w) + "/>"); };
    g.rect = function (x, y, w, h, f, sw, rx, s) { o.push('<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(w) + '" height="' + f1(h) + '"' + (rx ? ' rx="' + rx + '"' : "") + at(f, s, sw) + "/>"); };
    g.ell = function (cx, cy, rx, ry, f, w, s) { o.push('<ellipse cx="' + f1(cx) + '" cy="' + f1(cy) + '" rx="' + f1(rx) + '" ry="' + f1(ry) + '"' + at(f, s, w) + "/>"); };
    g.line = function (d, c, w) { o.push('<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"/>'); };
    // 管: 黒の縁取り + 色 + 上側の照り
    g.pipe = function (d, c, w) {
      o.push('<path d="' + d + '" fill="none" stroke="#1a1a1a" stroke-width="' + (w + 1.6) + '" stroke-linejoin="round"/>' +
        '<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linejoin="round"/>' +
        (w >= 3 ? '<path d="' + d + '" fill="none" stroke="' + sh(c, .55) + '" stroke-width="' + f1(w * .3) + '" stroke-linejoin="round" transform="translate(0 ' + f1(-w * .22) + ')"/>' : ""));
    };
    // 直方体(手前の面・上面・右側面)。x,yb = 手前左下、w,h、d = 奥行き
    g.box = function (x, yb, w, h, d, f, sw) {
      var dx = d * OX, dy = d * OY;
      g.poly([[x, yb - h], [x + dx, yb - h + dy], [x + w + dx, yb - h + dy], [x + w, yb - h]], sh(f, .35), sw);
      g.poly([[x + w, yb], [x + w, yb - h], [x + w + dx, yb - h + dy], [x + w + dx, yb + dy]], sh(f, -.22), sw);
      g.rect(x, yb - h, w, h, f, sw);
    };
    // 前の壁を取り払った部屋: 奥の壁・床・左右の壁を描く(切断面は cut で後から)
    g.room = function (x, yb, w, h, d, back, floor) {
      var dx = d * OX, dy = d * OY;
      g.rect(x, yb - h, w, h, "#8a8578", 0, 0, "none");
      g.poly([[x + dx, yb - h], [x + w, yb - h], [x + w, yb + dy], [x + dx, yb + dy]], back || g.WALL, .6);
      g.poly([[x, yb], [x + dx, yb + dy], [x + w, yb + dy], [x + w, yb]], floor || "#a9a597", .6);
      g.poly([[x, yb - h], [x + dx, yb - h], [x + dx, yb + dy], [x, yb]], "#bdb8aa", .6);
      g.rect(x, yb - h, w, h, "none", 1.2);
    };
    // 切断面(コンクリートの断面: 斜線の札)
    g.cut = function (x, y, w, h) { top.push('<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(w) + '" height="' + f1(h) + '" fill="' + g.C + '" stroke="#000" stroke-width=".9"/>'); };
    g.cutp = function (pts) { top.push('<path d="M' + pts.map(function (p) { return f1(p[0]) + " " + f1(p[1]); }).join(" L") + ' Z" fill="' + g.C + '" stroke="#000" stroke-width=".9"/>'); };
    // 縦の円筒。cut=true で右半分を切り開く(内面を描き、内部の機器を描ける領域 {x0,x1,y0,y1} を返す)
    g.vcyl = function (cx, y0, y1, r, opt) {
      opt = opt || {}; var ry = r * (opt.k || .28), f = opt.f || g.M, s = opt.s || "#000";
      g.path("M" + f1(cx - r) + " " + f1(y0) + " V" + f1(y1) + " A" + f1(r) + " " + f1(ry) + " 0 0 0 " + f1(cx + r) + " " + f1(y1) + " V" + f1(y0) + " Z", f, opt.w || 1, s);
      if (!opt.cut) {
        if (!opt.open) g.ell(cx, y0, r, ry, opt.top || sh("#c4cbd2", .3), opt.w || 1, s);
        return null;
      }
      var t = opt.t || 3;
      // 切り開いた部分の内面(奥半分)
      g.path("M" + f1(cx) + " " + f1(y0 - ry) + " A" + f1(r - t) + " " + f1(ry - t * .3) + " 0 0 1 " + f1(cx + r - t) + " " + f1(y0) + " V" + f1(y1) + " A" + f1(r - t) + " " + f1(ry - t * .3) + " 0 0 1 " + f1(cx) + " " + f1(y1 + ry - t * .3) + " Z", opt.inner || g.I, .6);
      if (!opt.open) g.path("M" + f1(cx) + " " + f1(y0 - ry) + " A" + f1(r) + " " + f1(ry) + " 0 0 0 " + f1(cx - r) + " " + f1(y0) + " A" + f1(r) + " " + f1(ry) + " 0 0 0 " + f1(cx) + " " + f1(y0 + ry) + " Z", sh("#c4cbd2", .3), opt.w || 1, s);
      return { x0: cx, x1: cx + r - t, y0: y0, y1: y1, cx: cx, r: r, ry: ry, t: t };
    };
    // 切断した殻の断面(赤い帯)。縦の円筒の切り口
    g.vcut = function (cx, y0, y1, r, ry, t) {
      top.push('<path d="M' + f1(cx - t / 2) + " " + f1(y0 - ry) + " H" + f1(cx + t / 2) + " V" + f1(y1 + ry) + " H" + f1(cx - t / 2) + ' Z" fill="#c03018" stroke="#000" stroke-width=".7"/>');
    };
    g.vcutl = function (cx, y0, y1, r, ry, t) { // 前に残した殻の左半分の切り口(手前側)
      o.push('<path d="M' + f1(cx - t / 2) + " " + f1(y0 + ry) + " H" + f1(cx + t / 2) + " V" + f1(y1 + ry) + " H" + f1(cx - t / 2) + ' Z" fill="#c03018" stroke="#000" stroke-width=".7"/>');
    };
    // 横の円筒(軸が左右)。端に楕円のふた
    g.hcyl = function (x0, x1, cy, r, opt) {
      opt = opt || {}; var rx = r * (opt.k || .32);
      g.path("M" + f1(x0) + " " + f1(cy - r) + " H" + f1(x1) + " A" + f1(rx) + " " + f1(r) + " 0 0 1 " + f1(x1) + " " + f1(cy + r) + " H" + f1(x0) + " A" + f1(rx) + " " + f1(r) + " 0 0 1 " + f1(x0) + " " + f1(cy - r) + " Z", opt.f || g.MV, opt.w || 1);
      if (opt.end !== false) g.ell(x1, cy, rx, r, opt.endf || sh("#b9c1c8", .2), opt.w || 1);
    };
    // 奥行き方向の円筒(手前に円の端面、奥へ延びる)
    g.dcyl = function (cx, cy, r, d, opt) {
      opt = opt || {}; var dx = d * OX, dy = d * OY, a = Math.atan2(dy, dx) + Math.PI / 2, ux = Math.cos(a) * r, uy = Math.sin(a) * r;
      g.poly([[cx + ux, cy + uy], [cx + ux + dx, cy + uy + dy], [cx - ux + dx, cy - uy + dy], [cx - ux, cy - uy]], opt.f || g.MV, opt.w || 1);
      g.ell(cx + dx, cy + dy, r, r, opt.f || g.MV, opt.w || 1);
      g.poly([[cx + ux, cy + uy], [cx + ux + dx, cy + uy + dy], [cx - ux + dx, cy - uy + dy], [cx - ux, cy - uy]], opt.f || g.MV, 0, "none");
      g.ell(cx, cy, r, r, opt.end || sh("#b9c1c8", .25), opt.w || 1);
      if (opt.ring !== false) g.ell(cx, cy, r * .72, r * .72, "none", .5);
    };
    g.txt = function (x, y, s, a, sz, wgt, col) {
      top.push('<text x="' + f1(x) + '" y="' + f1(y) + '" font-size="' + (sz || 9.5) + '"' + (a ? ' text-anchor="' + a + '"' : "") + (wgt ? ' font-weight="' + wgt + '"' : "") + ' fill="' + (col || INK) + '">' + s + "</text>");
    };
    g.itxt = function (x, y, s, a, sz, wgt, col) { // 図の中に描く文字(機器の銘板など)
      o.push('<text x="' + f1(x) + '" y="' + f1(y) + '" font-size="' + (sz || 8) + '"' + (a ? ' text-anchor="' + a + '"' : "") + (wgt ? ' font-weight="' + wgt + '"' : "") + ' fill="' + (col || INK) + '">' + s + "</text>");
    };
    // 引き出し線と名前札(白地)
    g.call = function (x, y, tx, ty, s, a) {
      a = a || (tx >= x ? "start" : "end");
      var w = tw(s, 9) + 6, lx = tx + (a === "start" ? 6 : -6), bx = a === "start" ? lx : lx - w;
      top.push('<path d="M' + f1(x) + " " + f1(y) + " L" + f1(tx) + " " + f1(ty) + " H" + f1(lx) + '" fill="none" stroke="' + LBL + '" stroke-width=".9"/><circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="1.8" fill="' + LBL + '" stroke="#fff" stroke-width=".6"/>' +
        '<rect x="' + f1(bx) + '" y="' + f1(ty - 6.5) + '" width="' + f1(w) + '" height="13" fill="#fff" fill-opacity=".9" stroke="' + LBL + '" stroke-width=".6"/>');
      g.txt(bx + 3, ty + 3.4, s, null, 9, null, LBL);
    };
    g.dim = function (x1, y1, x2, y2, s, side) {
      var v = x1 === x2;
      top.push('<path d="M' + x1 + " " + y1 + " L" + x2 + " " + y2 + '" stroke="#222" stroke-width=".8"/>' +
        (v ? '<path d="M' + (x1 - 4) + " " + y1 + " H" + (x1 + 4) + " M" + (x2 - 4) + " " + y2 + " H" + (x2 + 4) + '" stroke="#222" stroke-width=".8"/>'
           : '<path d="M' + x1 + " " + (y1 - 4) + " V" + (y1 + 4) + " M" + x2 + " " + (y2 - 4) + " V" + (y2 + 4) + '" stroke="#222" stroke-width=".8"/>'));
      if (v) { var l = side === "l"; top.push('<rect x="' + (l ? x1 - 5 - tw(s, 8.5) - 2 : x1 + 3) + '" y="' + ((y1 + y2) / 2 - 6) + '" width="' + (tw(s, 8.5) + 4) + '" height="11" fill="#fff" fill-opacity=".85"/><text x="' + (l ? x1 - 5 : x1 + 5) + '" y="' + ((y1 + y2) / 2 + 3) + '" font-size="8.5"' + (l ? ' text-anchor="end"' : "") + ' fill="#222">' + s + "</text>"); }
      else top.push('<rect x="' + ((x1 + x2) / 2 - tw(s, 8.5) / 2 - 2) + '" y="' + (y1 - 12) + '" width="' + (tw(s, 8.5) + 4) + '" height="11" fill="#fff" fill-opacity=".85"/><text x="' + ((x1 + x2) / 2) + '" y="' + (y1 - 3) + '" font-size="8.5" text-anchor="middle" fill="#222">' + s + "</text>");
    };
    g.dv = function (x, y, v, u, lbl, w) {
      w = w || 50;
      if (lbl) top.push('<rect x="' + (x - 1) + '" y="' + (y - 11) + '" width="' + (tw(lbl, 8.5) + 3) + '" height="10" fill="#b4bcc4"/><text x="' + x + '" y="' + (y - 2) + '" font-size="8.5" fill="#000">' + lbl + "</text>");
      top.push('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="13" fill="#000" stroke="#6a747e" stroke-width="1"/>' +
        '<text x="' + (x + w - 3) + '" y="' + (y + 10.5) + '" font-size="10.5" text-anchor="end" fill="#00ffff" font-family="MS Gothic,Osaka-Mono,Consolas,monospace">' + v + "</text>" +
        (u ? '<rect x="' + (x + w + 1) + '" y="' + (y + 2) + '" width="' + (tw(u, 8.5) + 3) + '" height="10" fill="#b4bcc4"/><text x="' + (x + w + 2) + '" y="' + (y + 10.5) + '" font-size="8.5" fill="#000">' + u + "</text>" : ""));
    };
    g.title = function (s) { top.push('<rect x="4" y="4" width="' + f1(tw(s, 10.5) + 12) + '" height="16" fill="#e8ecf0" stroke="#0a246a" stroke-width=".8"/>'); g.txt(10, 16, s, null, 10.5, 700, "#0a246a"); };
    g.ground = function (y, x1, x2) { o.push('<path d="M' + (x1 || 0) + " " + y + " H" + (x2 || W) + '" stroke="#000" stroke-width="1.4"/>'); };
    g.html = function () {
      return '<svg viewBox="0 0 ' + W + " " + H + '" class="sch-svg" aria-hidden="true" font-family="Meiryo UI,MS UI Gothic,Hiragino Kaku Gothic ProN,Noto Sans CJK JP,sans-serif">' + g.defs + o.join("") + top.join("") + "</svg>";
    };
    return g;
  }

  // ---- 共通の機器 ----
  // 蒸気タービン・発電機の列(車室の上半分を外して翼列を見せる)。x = 左端、y = 軸心、parts = [[幅, 半径, 名前, 段数]]
  function turbineRow(g, x, y, parts, gen, d) {
    d = d || 14; var cx = x;
    // 架台(タービン台)
    g.box(x - 8, y + 34, (function () { var s = 0; parts.forEach(function (p) { s += p[0] + 5; }); return s + gen + 16; })(), 18, d + 10, "#b8b2a2", .8);
    parts.forEach(function (p) {
      var w = p[0], r = p[1], n = p[3] || 6;
      // 下半車室
      g.path("M" + cx + " " + y + " V" + (y + r * .75) + " Q" + (cx + w / 2) + " " + (y + r * 1.15) + " " + (cx + w) + " " + (y + r * .75) + " V" + y + " Z", "#7e8890", .9);
      // 翼列(段ごとに長さが変わる)
      for (var i = 0; i < n; i++) {
        var u = n > 1 ? i / (n - 1) : .5, bx = cx + 3 + u * (w - 6), lr = r * (p[4] === "dbl" ? (.45 + .5 * Math.abs(u - .5) * 2) : (.45 + .5 * u));
        g.rect(bx - 1.3, y - lr, 2.6, lr * 2, "#d8b060", .4);
      }
      g.line("M" + (cx - 2) + " " + y + " H" + (cx + w + 2), "#333", 3);
      // 上半車室(奥側の半分だけ残す)
      g.path("M" + cx + " " + y + " V" + (y - r * .7) + " Q" + (cx + w / 2) + " " + (y - r * 1.2) + " " + (cx + w) + " " + (y - r * .7) + " V" + y, "none", 1.1);
      g.path("M" + cx + " " + (y - r * .7) + " L" + (cx + d * OX) + " " + (y - r * .7 + d * OY) + " Q" + (cx + w / 2 + d * OX) + " " + (y - r * 1.2 + d * OY) + " " + (cx + w + d * OX) + " " + (y - r * .7 + d * OY) + " L" + (cx + w) + " " + (y - r * .7) + " Q" + (cx + w / 2) + " " + (y - r * 1.2) + " " + cx + " " + (y - r * .7) + " Z", g.MV, .8);
      g.itxt(cx + w / 2, y + r * .75 + 1, p[2], "middle", 7.5, 700, "#fff");
      cx += w + 5;
    });
    if (!gen) return cx;
    // 発電機
    g.line("M" + (cx - 6) + " " + y + " H" + cx, "#333", 3);
    g.hcyl(cx, cx + gen, y, 17, { f: g.MV });
    g.rect(cx + 4, y - 17, gen - 8, 34, "none", .5);
    g.itxt(cx + gen / 2, y + 3, "G", "middle", 10, 700);
    return cx + gen;
  }
  // 復水器(胴の一部を切り開いて細管束を見せる)
  function condenser(g, x, yb, w, h, d) {
    g.box(x, yb, w, h, d, "#9aa4ae", .9);
    g.rect(x + 6, yb - h + 5, w - 12, h - 10, "#3c444c", .6);
    for (var i = 0; i < 5; i++) for (var j = 0; j < Math.floor((w - 16) / 5); j++) g.raw('<circle cx="' + f1(x + 10 + j * 5) + '" cy="' + f1(yb - h + 9 + i * 4) + '" r="1.3" fill="#c8a060"/>');
    g.rect(x + 6, yb - 10, w - 12, 5, g.WT, 0, 0, "none");
  }
  function mcpUnit(g, cx, yb, s) { // 縦形ポンプ + 電動機(主循環ポンプ・再循環ポンプ・一次冷却材ポンプ)
    s = s || 1;
    g.vcyl(cx, yb - 16 * s, yb - 4 * s, 9 * s, { k: .3 });                   // ポンプケーシング
    g.rect(cx - 3 * s, yb - 24 * s, 6 * s, 8 * s, "#7a848e", .6);             // 軸封部
    g.vcyl(cx, yb - 44 * s, yb - 24 * s, 7 * s, { k: .3, f: g.M, top: "#8e9aa4" });
    for (var i = 0; i < 4; i++) g.line("M" + f1(cx - 7 * s) + " " + f1(yb - (40 - i * 5) * s) + " H" + f1(cx + 7 * s), "#4a525a", .5);
  }
  /* ---------- 3号機 BWR-5(Mark II 型格納容器 原子炉建屋・タービン建屋の断面) ----------
   * 参照: BWR-5 Mark II の原子炉建屋断面(円すい台形のドライウェルの下に円筒形のウェットウェル、
   * 両者をダイヤフラムフロアで仕切りベント管でプールへ導く。RPV は円筒形のペデスタルで支持、
   * 運転階に原子炉ウェル・使用済燃料プール・機器仮置きプール、天井クレーンと燃料取替機)。
   * RPV 内部は上から 蒸気乾燥器・気水分離器・炉心(シュラウド内)・ジェットポンプ・CRD。縮尺 1 m ≒ 4.5 px */
  function bwr(en) {
    var g = G("b3", en), t = g.t, i, X = 240;
    g.title(t("原子炉建屋・タービン建屋 断面(BWR-5 Mark II)", "REACTOR / TURBINE BUILDING SECTION (BWR-5, MARK II)"));
    g.rect(0, 312, 1000, 18, g.R, 0, 0, "none");
    g.path("M28 326 V36 H522 V326 Z", g.C, 1.4);
    // ---- 運転階(原子炉建屋の最上階) ----
    g.room(36, 86, 478, 44, 40);
    g.line("M40 52 H508", "#555", 1.5); g.box(42, 58, 462, 6, 26, "#e0b020", .7); g.box(300, 64, 30, 8, 16, "#c89818", .6);
    g.call(330, 60, 360, 30 + 2, t("原子炉建屋 天井クレーン", "REACTOR BLDG CRANE"));
    // 燃料取替機(使用済燃料プールの上にいる状態)
    g.box(372, 86, 4, 26, 14, "#e0b020", .6); g.box(456, 86, 4, 26, 14, "#e0b020", .6); g.box(368, 64, 96, 5, 16, "#e0b020", .7);
    g.rect(404, 56, 14, 8, "#c89818", .5); g.line("M411 64 V98", "#555", 2.4);
    g.call(440, 66, 470, 44 - 2, t("燃料取替機", "REFUELING MACHINE"));
    // 床の切断面とプール
    g.cut(36, 86, 478, 8);
    g.room(366, 150, 100, 56, 24, "#5e8cc0", "#4a78ac");                                    // 使用済燃料プール
    g.rect(366, 98, 100, 52, g.WT, 0, 0, "none"); g.rect(366, 94, 100, 4, "#9cc6ef", 0, 0, "none");
    for (i = 0; i < 9; i++) g.rect(372 + i * 10, 126, 8, 22, "#8e98a2", .4);
    for (i = 0; i < 9; i++) g.rect(374 + i * 10, 128, 4, 18, "#e8b050", 0, 0, "none");
    g.call(440, 140, 506, 152, t("使用済燃料プール", "SPENT FUEL POOL"), "end");
    g.room(46, 138, 84, 44, 20, "#5e8cc0", "#4a78ac"); g.rect(46, 98, 84, 40, g.WT, 0, 0, "none");
    g.vcyl(70, 108, 132, 12, { k: .3, f: "#7e8890" }); g.vcyl(106, 112, 134, 10, { k: .3, f: "#7e8890" });
    
    // 原子炉ウェル(運転中は遮へいプラグでふたをする)
    g.rect(204, 86, 72, 7, "#9c978a", .7); g.rect(204, 79, 72, 7, "#a8a294", .7);
    g.call(216, 82, 160, 30 + 2, t("原子炉ウェル 遮へいプラグ", "REACTOR WELL SHIELD PLUG"), "end");
    g.cut(196, 94, 12, 14); g.cut(272, 94, 12, 14);
    // ---- 格納容器(中心を通る面で切断) ----
    g.path("M204 104 L170 206 V304 H310 V206 L276 104 Z", g.C, 1.4);                       // 鉄筋コンクリートの壁
    g.path("M214 114 L184 204 H296 L266 114 Z", g.CV, .8);                                  // ドライウェル(円すい台)
    g.path("M184 214 V296 H296 V214 Z", g.CV, .8);                                          // ウェットウェル(円筒)
    g.path("M184 296 A56 12 0 0 1 296 296 Z", "#a9a597", .5);
    g.rect(184, 258, 112, 38, g.WT, 0, 0, "none"); g.rect(184, 256, 112, 3, "#cfe4f8", 0, 0, "none");
    g.cut(184, 204, 112, 10);                                                                  // ダイヤフラムフロア
    // ドライウェル上ぶた(鋼製)
    g.path("M216 114 Q216 98 240 96 Q264 98 264 114 Z", "#8e98a2", 1); g.rect(212, 111, 56, 5, "#6a737c", .6);
    // ペデスタル(RPV の基礎)
    g.vcyl(X, 214, 296, 17, { k: .25, f: "#bdb7a6", top: "#cfcabb" });
    g.rect(X - 17, 204, 34, 10, "#bdb7a6", 0, 0, "none");
    // ベント管
    for (i = 0; i < 6; i++) { var vx = [190, 202, 214, 266, 278, 290][i]; g.pipe("M" + vx + " 208 V284", "#7e8890", 2.4); }
    g.call(296, 209, 330, 224 - 2, t("ダイヤフラムフロア", "DIAPHRAGM FLOOR"));
    g.call(290, 270, 330, 252, t("ベント管", "DOWNCOMER VENTS"));
    g.call(284, 286, 330, 282, t("サプレッションプール", "SUPPRESSION POOL"));
    g.call(276, 154, 330, 156, t("ドライウェル D/W", "DRYWELL"));
    // ---- 原子炉圧力容器(右半分を切り開く) ----
    var rv = g.vcyl(X, 124, 196, 15, { k: .3, cut: true, t: 2.2 });
    g.path("M" + (X - 15) + " 124 Q" + (X - 15) + " 112 " + X + " 110 Q" + (X + 15) + " 112 " + (X + 15) + " 124 Z", g.M, 1);
    g.path("M" + (X - 15) + " 196 Q" + (X - 15) + " 208 " + X + " 210 Q" + (X + 15) + " 208 " + (X + 15) + " 196 Z", g.M, 1);
    g.rect(X - 17, 122, 34, 4, "#6a737c", .6);
    // 内部
    g.path("M" + (X + 1) + " 126 L" + (X + 6) + " 130 L" + (X + 1) + " 134 L" + (X + 6) + " 138", "none", 1.1, "#d8dde2");
    g.path("M" + (X + 5) + " 126 L" + (X + 11) + " 130 L" + (X + 5) + " 134 L" + (X + 11) + " 138", "none", 1.1, "#d8dde2"); // 蒸気乾燥器
    g.rect(X + 1, 140, 11, 3, "#9aa4ae", .3);
    for (i = 0; i < 3; i++) g.rect(X + 2 + i * 3.6, 143, 2.2, 13, "#c8ced4", .3);          // 気水分離器
    g.rect(X + 1, 156, 11, 2, "#9aa4ae", .3);
    g.rect(X + 1, 160, 9, 30, "#e8b050", .5); for (i = 0; i < 4; i++) g.line("M" + (X + 2 + i * 2.2) + " 160 V190", "#a87020", .4);
    g.rect(X + 10, 156, 1.4, 38, "#6a737c", 0, 0, "none");                                   // シュラウド
    g.rect(X + 11.6, 162, 1.4, 28, "#20a040", 0, 0, "none");                                 // ジェットポンプ
    g.rect(X + 1, 160, 11, 30, g.WT, 0, 0, "none"); g.rect(X + 1, 160, 9, 30, "#e8b050", .5);
    for (i = 0; i < 4; i++) g.line("M" + (X + 2 + i * 2.2) + " 160 V190", "#a87020", .4);
    g.vcutl(X, 124, 196, 15, 4.5, 1.8);
    for (i = 0; i < 5; i++) g.line("M" + (X - 8 + i * 4) + " 210 V232", "#555", 1.4);          // 制御棒駆動機構ハウジング
    g.call(X + 4, 131, 176, 132, t("蒸気乾燥器", "STEAM DRYER"), "end");
    g.call(X + 6, 150, 176, 148, t("気水分離器", "STEAM SEPARATORS"), "end");
    g.call(X + 5, 176, 176, 166, t("炉心 燃料集合体 764体", "CORE 764 FA"), "end");
    g.call(X + 12, 184, 330, 186, t("ジェットポンプ 20台", "JET PUMPS ×20"), "start");
    g.call(X - 4, 226, 176, 238, t("制御棒駆動機構 CRD 185本", "CRD ×185"), "end");
    g.call(X - 10, 116, 176, 116, t("原子炉圧力容器 RPV", "REACTOR PRESSURE VESSEL"), "end");
    // 再循環系(ポンプ 2 台)
    [[204, -1], [276, 1]].forEach(function (p) {
      g.pipe("M" + (X + 15 * p[1]) + " 184 H" + (p[0]) + " V200", "#c03000", 2.4);
      mcpUnit(g, p[0], 204, .62);
      g.pipe("M" + (p[0] + 8 * p[1]) + " 200 H" + (X + 22 * p[1]) + " V172 H" + (X + 15 * p[1]), "#2060c0", 1.8);
    });
    g.call(200, 192, 176, 200, t("再循環ポンプ ×2", "RECIRC PUMPS ×2"), "end");
    // 主蒸気管 4本・MSIV(格納容器の内外)
    g.pipe("M" + (X + 15) + " 132 H530 V206 H556", STEAM, 3);
    g.rect(260, 126, 8, 12, "#e04020", .6); g.rect(290, 126, 8, 12, "#e04020", .6);
    g.call(294, 126, 330, 116, t("主蒸気隔離弁 MSIV", "MSIV"));
    // ---- 原子炉建屋の外周区画(非常用炉心冷却系ポンプ室など) ----
    g.room(36, 200, 80, 98, 30); g.room(364, 200, 150, 34, 30); g.room(364, 300, 150, 94, 30); g.room(36, 300, 80, 94, 30);
    mcpUnit(g, 60, 296, .7); mcpUnit(g, 92, 296, .7); g.hcyl(380, 440, 282, 10, {}); mcpUnit(g, 470, 296, .7); mcpUnit(g, 496, 296, .7);
    g.box(380, 196, 40, 18, 16, "#c8ced4", .6); g.box(430, 196, 30, 14, 12, "#c8ced4", .6);
    g.call(470, 262, 506, 216, t("ECCS ポンプ室", "ECCS PUMP ROOMS"), "end");
    g.call(410, 268, 452, 314, t("RHR 熱交換器", "RHR HX"), "end");
    // ---- タービン建屋 ----
    g.path("M530 326 V130 H996 V326 Z", g.C, 1.4);
    g.room(538, 238, 450, 100, 44);
    g.line("M542 144 H984", "#555", 1.5); g.box(544, 152, 436, 6, 26, "#e0b020", .7); g.box(760, 160, 30, 8, 16, "#c89818", .6);
    turbineRow(g, 600, 206, [[36, 15, "HP", 6, "dbl"], [44, 20, "LP", 5, "dbl"], [44, 20, "LP", 5, "dbl"], [44, 20, "LP", 5, "dbl"]], 54, 18);
    g.hcyl(556, 594, 186, 7, {});
    g.call(570, 184, 556, 172 - 2, t("湿分分離器", "MOISTURE SEPARATOR"), "start");
    g.room(538, 310, 450, 64, 44);
    condenser(g, 612, 304, 230, 42, 28);
    for (i = 0; i < 2; i++) g.hcyl(552 + i * 28, 574 + i * 28, 292, 5, {});
    g.call(760, 272, 800, 324 - 2, t("復水器", "CONDENSER"));
    g.call(830, 194, 860, 172 - 2, t("発電機", "GENERATOR"));
    g.dv(560, 88, "7.07", "MPa", t("原子炉圧力", "RPV PRESS"), 46);
    g.dv(700, 88, "3293", "MWt", t("熱出力", "THERMAL"), 46);
    g.dv(840, 88, "1100", "MWe", t("電気出力", "OUTPUT"), 46);
    return g.html();
  }
  /* ---------- 5号機 GTCC 一軸型(M701JAC 級ガスタービン + 三重圧再熱 HRSG の断面) ----------
   * 参照: 一軸型コンバインドサイクルの配置(蒸気タービン・発電機・ガスタービンを一本の軸に並べ、
   * ガスタービンの排気を横置きの排熱回収ボイラ(HRSG)へ導き煙突へ。圧縮機 15 段・燃焼器 16 缶(環状配置)・
   * タービン 4 段、HRSG は排ガスの流れ順に 高圧過熱器・再熱器・高圧蒸発器・高圧節炭器・中圧・低圧・復水予熱器、
   * 上部に高圧・中圧・低圧ドラム)。 */
  function gtcc(en) {
    var g = G("g5", en), t = g.t, i, Y = 222;
    g.title(t("一軸コンバインドサイクル 断面(M701JAC + 三重圧再熱 HRSG)", "SINGLE-SHAFT COMBINED CYCLE SECTION (M701JAC + 3P RH HRSG)"));
    g.rect(0, 312, 1000, 18, g.R, 0, 0, "none");
    // ---- タービン建屋 ----
    g.path("M10 322 V112 H476 V322 Z", g.C, 1.4);
    g.room(16, 266, 454, 148, 44);
    g.line("M20 126 H464", "#555", 1.4); g.box(22, 132, 440, 5, 24, "#e0b020", .7); g.box(240, 139, 26, 7, 12, "#c89818", .6);
    g.room(16, 312, 140, 40, 30); condenser(g, 30, 308, 110, 30, 20);
    g.call(110, 296, 130, 322 - 2, t("復水器", "CONDENSER"));
    // 蒸気タービン(高中圧一体 + 低圧複流)と発電機
    var gx = turbineRow(g, 28, Y, [[34, 14, "HP-IP", 8, "dbl"], [40, 22, "LP", 5, "dbl"]], 0, 16);
    g.line("M" + (gx - 2) + " " + Y + " H122", "#333", 3); g.rect(118, Y - 6, 6, 12, "#9a5a20", .5);      // SSS クラッチ
    g.hcyl(126, 182, Y, 19, {}); g.rect(130, Y - 19, 48, 38, "none", .5); g.itxt(154, Y + 3, "G", "middle", 10, 700);
    g.call(52, Y - 8, 36, 168 - 4, t("蒸気タービン(高中圧・低圧)", "STEAM TURBINE HP-IP / LP"), "start");
    g.call(121, Y + 2, 110, 268 - 2, t("SSSクラッチ", "SSS CLUTCH"), "start");
    g.call(160, Y + 12, 176, 296, t("発電機", "GENERATOR"), "start");
    // ---- ガスタービン(上半車室を切り取り) ----
    g.line("M182 " + Y + " H196", "#333", 4);
    // 吸気室・吸気ダクト
    g.box(176, 252, 30, 62, 20, "#9aa4ae", .8);
    // 外形(奥側の殻の内面)
    var top = "M200 " + (Y - 30) + " L292 " + (Y - 20) + " L300 " + (Y - 34) + " L332 " + (Y - 34) + " L340 " + (Y - 22) + " L392 " + (Y - 34) + " L436 " + (Y - 42),
        bot = " L436 " + (Y + 42) + " L392 " + (Y + 34) + " L340 " + (Y + 22) + " L332 " + (Y + 34) + " L300 " + (Y + 34) + " L292 " + (Y + 20) + " L200 " + (Y + 30) + " Z";
    g.path(top + bot, g.I, 1.2);
    // 圧縮機翼列 15 段
    for (i = 0; i < 15; i++) { var cxb = 204 + i * 6, h = 27 - i * .5, hh = 26 - i * 0.55; g.rect(cxb, Y - hh, 3, hh * 2, i % 2 ? "#c8ced4" : "#a8b0b8", .3); if (i < 14) g.rect(cxb + 3.4, Y - hh + 1, 1.6, hh * 2 - 2, "#7a848e", 0, 0, "none"); }
    // 燃焼器(缶形、上下 2 缶を見せる)
    [[-1], [1]].forEach(function (s) {
      var sy = Y + s[0] * 27;
      g.path("M298 " + (sy - 6) + " L330 " + (sy - 4 - s[0] * 4) + " L330 " + (sy + 4 - s[0] * 4) + " L298 " + (sy + 6) + " Z", "#c8a070", .8);
      g.ell(316, sy - s[0] * 2, 10, 3, g.FL, 0, "none");
    });
    // タービン翼列 4 段(静翼・動翼)
    for (i = 0; i < 4; i++) { var tx = 344 + i * 12, th = 18 + i * 5; g.rect(tx, Y - th, 3, th * 2, "#d07030", .3); g.rect(tx + 5, Y - th, 3.4, th * 2, "#e8a040", .3); }
    // 排気ディフューザ
    for (i = 0; i < 4; i++) g.line("M" + (396 + i * 10) + " " + (Y - 32 - i * 2) + " V" + (Y + 32 + i * 2), "#6a737c", .5);
    g.line("M196 " + Y + " H392", "#2a2a2a", 5); g.line("M196 " + Y + " H392", "#7a848e", 2);   // ロータ
    g.path("M200 " + (Y - 30) + " L292 " + (Y - 20) + " L300 " + (Y - 34) + " L332 " + (Y - 34) + " L340 " + (Y - 22) + " L392 " + (Y - 34) + " L436 " + (Y - 42), "none", 3, "#c03018");  // 切り口
    // 下半車室(手前に残す)
    g.path("M200 " + (Y + 30) + " L292 " + (Y + 20) + " L300 " + (Y + 34) + " L332 " + (Y + 34) + " L340 " + (Y + 22) + " L392 " + (Y + 34) + " L436 " + (Y + 42) + " L436 " + (Y + 48) + " L200 " + (Y + 36) + " Z", g.MV, 1);
    g.box(196, 278, 244, 14, 20, "#b8b2a2", .8);
    g.call(250, Y - 14, 230, 158 - 4, t("圧縮機 15段 圧力比 25", "COMPRESSOR 15 ST / PR 25"), "start");
    g.call(318, Y - 27, 340, 170 - 4, t("燃焼器 16缶", "COMBUSTORS ×16"), "start");
    g.call(358, Y + 10, 300, 302, t("タービン 4段 入口温度 1650 ℃", "TURBINE 4 ST / TIT 1650 ℃"), "start");
    g.call(420, Y - 24, 420, 186 - 4, t("排気ディフューザ", "EXHAUST DIFFUSER"), "start");
    // 吸気フィルタ室(屋上)
    g.box(176, 108, 92, 62, 30, "#b8c0c8", .9);
    for (i = 0; i < 6; i++) g.rect(182 + i * 14, 56, 10, 46, "#7e8890", .5);
    g.pipe("M222 108 V150 H200 V168", AIR, 10);
    g.call(250, 70, 300, 52, t("吸気フィルタ室", "AIR INTAKE FILTER HOUSE"));
    // ---- 排気ダクト → 横置き HRSG ----
    g.poly([[436, Y - 42], [496, 70], [496, 300], [436, Y + 42]], "#9a9086", 1);
    g.room(496, 302, 346, 234, 44, "#a89a8a", "#7a6a5a");
    var banks = [["HP SH", 2, "#d01818"], ["RH", 2, "#c02858"], ["HP EVA", 4, "#e07000"], ["HP ECO", 3, "#3070d0"], ["IP", 3, "#e09040"], ["LP", 3, "#20a0a0"], ["COND PH", 2, "#2a60b0"]];
    var bx = 540;
    banks.forEach(function (b) {
      for (var k = 0; k < b[1]; k++) {
        g.line("M" + (bx + k * 7) + " 82 V292", b[2], 4.2);
        g.line("M" + (bx + k * 7 - 1) + " 82 V292", sh(b[2], .45), 1);
        for (var j = 0; j < 14; j++) g.line("M" + (bx + k * 7 - 2.6) + " " + (90 + j * 14) + " h5.2", "#333", .5);
      }
      g.itxt(bx + (b[1] - 1) * 3.5, 300, b[0], "middle", 7, 700, "#fff");
      bx += b[1] * 7 + 22;
    });
    // 上部のドラム(奥行き方向に横置き)
    g.dcyl(614, 50, 9, 30, {}); g.dcyl(734, 54, 7, 26, {}); g.dcyl(794, 56, 7, 24, {});
    g.line("M614 59 V70 M734 61 V70 M794 63 V70", "#333", 2);
    g.itxt(614, 36, "HP", "middle", 8, 700); g.itxt(734, 42, "IP", "middle", 8, 700); g.itxt(794, 44, "LP", "middle", 8, 700);
    g.call(626, 50, 650, 26, t("高圧・中圧・低圧ドラム", "HP / IP / LP DRUMS"));
    g.call(520, 160, 500, 36, t("排熱回収ボイラ HRSG(横置き)", "HRSG (HORIZONTAL)"), "end");
    // 煙突
    g.pipe("M842 120 H864", FLUE, 0);
    g.poly([[842, 70], [868, 92], [868, 140], [842, 162]], "#9a9086", 1);
    g.vcyl(890, 22, 312, 20, { k: .3, f: "url(#g5m)" });
    g.call(886, 60, 866, 40, t("煙突 80 m", "STACK 80 m"), "end");
    // 主蒸気(HRSG → 蒸気タービン)
    g.pipe("M614 41 V30 H470 Q462 30 462 38 V100 H24 V196 H40", STEAM, 3);
    g.txt(40, 96, t("高圧主蒸気 16.1 MPa / 600 ℃", "HP STEAM 16.1 MPa / 600 ℃"), null, 8.5, 700, STEAM);
    g.dv(900, 160, "840", "MW", t("合計出力", "TOTAL"), 40); g.dv(900, 192, "64.0", "%", t("総合効率", "CC EFF"), 40);
    g.dv(900, 224, "16.1", "MPa", t("HP 蒸気", "HP STM"), 40); g.dv(900, 256, "640", "℃", t("GT 排気", "GT EXH"), 40);
    return g.html();
  }
  /* ---------- 6号機 揚水式(奥多々良木型 縦断面と地下発電所の切断図) ----------
   * 参照: 揚水発電所の縦断面(上池ロックフィルダム → 取水口 → 導水路 → サージタンク → 水圧鉄管(斜坑)
   * → 地下発電所(アーチ天井の空洞、天井クレーン、発電電動機・ポンプ水車・入口弁・吸出し管) → 放水路 → 下池)。
   * 地形は縦横比を変えた概略、地下発電所は拡大して描く。 */
  function hydro(en) {
    var g = G("h6", en), t = g.t, i;
    g.title(t("揚水発電所 縦断面(奥多々良木型)", "PUMPED STORAGE PROFILE (OKUTATARAGI TYPE)"));
    g.rect(0, 0, 1000, 330, g.SKY, 0, 0, "none");
    // 地山
    g.path("M0 330 V92 L18 70 L150 74 L206 98 L330 116 L500 128 L640 136 L760 146 L830 236 L860 250 L1000 254 V330 Z", g.R, 1.4);
    g.path("M0 92 L18 70 L150 74 L206 98 L330 116 L500 128 L640 136 L760 146 L830 236 L860 250 L1000 254", "none", 2.4, "#5e7a3a");
    // 上池(ロックフィルダム)
    g.path("M22 74 L148 74 L160 98 L36 98 Z", g.WT, .8); g.rect(22, 73, 126, 2, "#cfe4f8", 0, 0, "none");
    g.poly([[146, 62], [158, 62], [206, 100], [120, 100]], "#b4aa94", 1.2);
    g.poly([[149, 62], [155, 62], [166, 100], [140, 100]], "#8a6a4a", .6);                     // 遮水コア
    g.call(152, 66, 176, 32, t("上池 黒川ダム(ロックフィル)", "UPPER RES. (ROCKFILL DAM)"));
    g.txt(26, 68, "EL 487 m", null, 8.5, 700);
    // 取水口・導水路・サージタンク
    g.box(36, 104, 16, 14, 10, "#9aa4ae", .8);
    g.pipe("M50 100 L322 150", "#3a5a8a", 7);
    g.vcyl(330, 108, 156, 10, { k: .3, f: "url(#h6m)", cut: true, t: 2, inner: g.WT });
    g.call(338, 124, 380, 96, t("サージタンク", "SURGE TANK"));
    g.call(190, 124, 220, 154, t("導水路", "HEADRACE TUNNEL"));
    // 水圧鉄管(斜坑)
    g.pipe("M330 156 L552 262", "#2a4a8a", 9);
    g.call(440, 208, 420, 236, t("水圧鉄管 3条", "PENSTOCKS ×3"), "end");
    // ---- 地下発電所(アーチ天井の空洞) ----
    var C0 = 548, C1 = 752;
    g.path("M" + C0 + " 308 V200 Q" + ((C0 + C1) / 2) + " 104 " + C1 + " 200 V308 Z", "#6c675c", 2);
    g.room(C0, 308, C1 - C0, 108, 50, "#b4ae9f", "#8d897c");
    g.path("M" + (C0 + 6) + " 200 Q" + ((C0 + C1) / 2 + 14) + " 132 " + (C1) + " 196", "none", 1, "#3a3a3a");
    for (i = 0; i < 9; i++) { var u = (i + .5) / 9, ax = C0 + u * (C1 - C0), ay = 200 - 96 * u * (1 - u) * 1; g.line("M" + f1(ax) + " " + f1(ay) + " l" + f1((u - .5) * 6) + " -8", "#2e2e2e", .8); }
    // 天井クレーン
    g.box(C0 + 22, 190, C1 - C0 - 44, 5, 24, "#e0b020", .8); g.box(650, 184, 24, 6, 12, "#c89818", .6);
    // 発電電動機・ポンプ水車(3 台を奥へ並べて描く)
    [[2, .78], [1, .88], [0, 1]].forEach(function (u) {
      var dx = u[0] * 44, dy = u[0] * -9, cx = 610 + dx, s = u[1];
      // 吸出し管
      g.pipe("M" + f1(cx) + " " + f1(286 + dy) + " Q" + f1(cx) + " " + f1(298 + dy) + " " + f1(cx + 40) + " " + f1(298 + dy) + " H" + f1(C1 + dx * .2), "#3a5a8a", 10 * s);
      // ポンプ水車(うず巻ケーシング)
      g.vcyl(cx, 268 + dy, 280 + dy, 34 * s, { k: .3, f: g.M, top: "#9aa4ae" });
      g.vcyl(cx, 262 + dy, 270 + dy, 16 * s, { k: .3, f: "#7e8890" });
      // 主軸
      g.rect(cx - 3 * s, 238 + dy, 6 * s, 24, "#555", .5);
      // 発電電動機(固定子枠を切り開く)
      g.vcyl(cx, 220 + dy, 240 + dy, 28 * s, { k: .3, f: g.M, cut: u[0] === 0, t: 3, inner: g.CU });
      if (u[0] === 0) {
        for (i = 0; i < 6; i++) g.rect(cx + 3 + i * 4, 222 + dy, 2.4, 16, "#c87838", .3);
        g.rect(cx, 226, 14, 8, "#3a3f44", .4); g.vcutl(cx, 220, 240, 28, 8, 2);
      }
      g.vcyl(cx, 214 + dy, 220 + dy, 20 * s, { k: .3, f: "#8e98a2" });                     // 上部ブラケット・励磁装置
      // 入口弁(球形弁)
      g.ell(cx - 50 * s, 274 + dy, 9 * s, 9 * s, g.M, .8);
    });
    g.pipe("M552 262 V274 H556", "#2a4a8a", 9);
    g.call(624, 230, 780 - 4, 188, t("発電電動機 6台", "GENERATOR-MOTORS ×6"), "start");
    g.call(640, 276, 780 - 4, 210, t("ポンプ水車(フランシス形)", "FRANCIS PUMP-TURBINE"), "start");
    g.call(566, 274, 540, 290, t("入口弁", "INLET VALVE"), "end");
    g.call(700, 298, 780 - 4, 316, t("吸出し管", "DRAFT TUBE"), "start");
    g.call(600, 170, 600, 140, t("地下発電所(拡大して表示)", "UNDERGROUND POWERHOUSE (ENLARGED)"), "start");
    // 放水路 → 下池
    g.pipe("M" + (C1 + 4) + " 298 L866 268", "#3a5a8a", 8);
    g.path("M840 250 H1000 V268 H866 Z", g.WT, .8); g.rect(840, 249, 160, 2, "#cfe4f8", 0, 0, "none");
    g.poly([[966, 240], [976, 240], [998, 272], [946, 272]], "#a7a8a2", 1.1);
    g.call(900, 258, 880, 226, t("下池 多々良木ダム", "LOWER RES."), "end");
    g.call(800, 286, 820, 302, t("放水路", "TAILRACE"), "start");
    // 送電: ケーブル立坑と屋外開閉所
    g.line("M720 200 V140", "#333", 2);
    g.box(690, 140, 60, 10, 20, "#c8ced4", .7);
    for (i = 0; i < 4; i++) g.line("M" + (696 + i * 16) + " 130 V112", "#555", 1.4);
    g.line("M690 112 H750", "#555", 1.2);
    // 送電鉄塔
    g.path("M782 146 L792 80 L802 146 M786 120 H798 M788 104 H796 M778 90 H806 M774 98 H810", "none", 1.2, "#444");
    g.line("M750 112 Q766 96 778 90", "#333", .7);
    g.call(720, 128, 700, 98 - 4, t("500 kV 開閉所", "500 kV SWITCHYARD"), "end");
    g.dim(990, 74, 990, 250, t("有効落差 387.5 m", "HEAD 387.5 m"), "l");
    g.dv(24, 150, "1932", "MW", t("合計出力", "TOTAL"), 40); g.dv(24, 182, "594", "m³/s", t("定格流量", "FLOW"), 40);
    g.dv(24, 214, "360", "rpm", t("回転数", "SPEED"), 40);
    return g.html();
  }
  /* ---------- 2号機 PWR 4ループ(PCCV 格納容器・タービン建屋の断面) ----------
   * 参照: 国内 4 ループ PWR の格納容器断面(プレストレストコンクリート製 円筒 + 半球に近いドーム、内径約 43 m・高さ約 65 m、
   * 中央に原子炉容器と燃料取替キャビティ、周囲の二次遮へい壁の区画に蒸気発生器 4 基と一次冷却材ポンプ 4 台、
   * 加圧器は単独の区画、ドームの付け根にポーラクレーン)。縮尺 1 m ≒ 4.2 px */
  function pwr(en) {
    var g = G("p2", en), t = g.t, i;
    g.title(t("原子炉格納容器・タービン建屋 断面(PWR 4ループ)", "CONTAINMENT / TURBINE BUILDING SECTION (PWR 4-LOOP)"));
    g.rect(0, 304, 1000, 26, g.R, 0, 0, "none");
    // ---- 格納容器(中心を通る面で切断: 奥の半分の内面が見える) ----
    var X = 250;
    g.path("M58 316 V140 A192 116 0 0 1 442 140 V316 Z", g.C, 1.4);
    g.path("M72 300 V140 A178 102 0 0 1 428 140 V300 Z", g.CV, .8);
    g.path("M74 300 V140 A176 100 0 0 1 426 140 V300", "none", 1, "#5e676f");             // 鋼製ライナ
    g.path("M72 300 A178 34 0 0 1 428 300 Z", "#a9a597", .6);                              // 床(奥半分)
    for (i = 0; i < 9; i++) g.line("M" + f1(X - 178 * Math.cos(i / 8 * Math.PI)) + " " + f1(140 - 102 * Math.sin(i / 8 * Math.PI)) + " L" + X + " 30", "#b4af a2".replace(" ", ""), .3);
    g.call(420, 70, 450, 40, t("プレストレストコンクリート製格納容器 PCCV", "PRESTRESSED CONCRETE CV"));
    // ポーラクレーン(ドームの付け根の環状レール上を旋回)
    g.ell(X, 146, 172, 26, "none", 2.2, "#555");
    g.box(84, 148, 332, 8, 26, "#e0b020", .8); g.box(226, 140, 40, 10, 18, "#c89818", .7);
    g.line("M246 150 V176", "#333", 1); g.rect(241, 176, 10, 5, "#444", .4);
    g.call(150, 144, 120, 110, t("ポーラクレーン", "POLAR CRANE"), "end");
    // 運転床(切断面)
    g.cut(72, 210, 112, 7); g.cut(316, 210, 112, 7);
    // 燃料取替キャビティ(運転床から下へ。運転中は水を抜いている)
    g.cut(184, 210, 14, 44); g.cut(302, 210, 14, 44);
    g.rect(198, 210, 104, 44, "#9c978a", .6);
    g.call(206, 222, 124, 196, t("燃料取替キャビティ", "REFUELING CAVITY"), "end");
    g.box(190, 210, 4, 22, 14, "#e0b020", .6); g.box(306, 210, 4, 22, 14, "#e0b020", .6); g.box(186, 190, 128, 5, 16, "#e0b020", .7);
    g.rect(276, 182, 12, 8, "#c89818", .5); g.line("M282 190 V204", "#555", 2);
    g.call(300, 188, 330, 170, t("燃料取替クレーン", "MANIPULATOR CRANE"));
    // 二次遮へい壁(蒸気発生器の区画)
    g.cut(108, 217, 10, 83); g.cut(382, 217, 10, 83); g.cut(184, 254, 14, 46); g.cut(302, 254, 14, 46);
    // ---- 奥側の 2 ループ(小さく・暗く) ----
    [[160, 0], [340, 0]].forEach(function (p) {
      g.vcyl(p[0] + 16, 200, 270, 7, { k: .3, f: "#8a949e" }); g.path("M" + (p[0] + 9) + " 200 Q" + (p[0] + 16) + " 186 " + (p[0] + 23) + " 200", "#8a949e", .8);
    });
    // ---- 原子炉容器(右半分を切り開く) ----
    var rv = g.vcyl(X, 236, 292, 22, { k: .3, cut: true, t: 3 });
    g.path("M" + (X - 22) + " 236 Q" + (X - 22) + " 216 " + X + " 214 Q" + (X + 22) + " 216 " + (X + 22) + " 236 Z", g.M, 1);  // 上ぶた
    g.rect(X - 26, 232, 52, 7, "#7e8890", .8);                                               // フランジ
    for (i = 0; i < 7; i++) g.rect(X - 15 + i * 5 - .9, 196 - (i % 2) * 3, 1.8, 22, "#555", .3);  // 制御棒駆動装置 CRDM
    g.rect(X + 1, 252, 17, 30, "#e8b050", .6);
    for (i = 0; i < 6; i++) g.line("M" + (X + 2 + i * 3) + " 252 V282", "#a87020", .5);
    g.rect(X + 1, 244, 17, 6, "#8e98a2", .4); g.rect(X + 1, 284, 17, 3, "#8e98a2", .4);       // 上部・下部炉心板
    g.path("M" + (X + 19) + " 240 V288", "none", 1.4, "#6a737c");                           // 炉心そう
    g.vcutl(X, 236, 292, 22, 6, 2.2);
    g.call(X + 10, 266, 276, 322, t("炉心 燃料集合体 193体", "CORE 193 FA"));
    g.call(X - 14, 206, 196, 174, "CRDM", "end");
    g.call(X - 16, 274, 160, 316 - 6, t("原子炉容器", "REACTOR VESSEL"), "end");
    // ---- 手前の 2 ループ: 蒸気発生器・一次冷却材ポンプ ----
    [[150, -1], [350, 1]].forEach(function (L) {
      var sx = L[0], sg;
      // 一次冷却材管(高温側・低温側)
      g.pipe("M" + (X + 20 * L[1]) + " 262 H" + (sx - 6 * L[1]) + " V284", "#c03000", 4);
      g.pipe("M" + (sx + 6 * L[1]) + " 290 H" + (sx + 26 * L[1]) + " V282", "#2060c0", 4);
      g.pipe("M" + (sx + 26 * L[1]) + " 294 Q" + (sx + 26 * L[1]) + " 298 " + (X + 30 * L[1]) + " 296 L" + (X + 20 * L[1]) + " 278", "#2060c0", 4);
      // 蒸気発生器(上部を切り開いて汽水分離器・湿分分離器を見せる)
      g.vcyl(sx, 238, 292, 8, { k: .3 });
      g.path("M" + (sx - 8) + " 238 L" + (sx - 11) + " 226 V180 Q" + (sx - 11) + " 168 " + sx + " 166 Q" + (sx + 11) + " 168 " + (sx + 11) + " 180 V226 L" + (sx + 8) + " 238 Z", g.M, 1);
      g.path("M" + sx + " 168 Q" + (sx + 11) + " 168 " + (sx + 11) + " 180 V226 L" + (sx + 8) + " 238 H" + sx + " Z", g.I, .6);
      for (var k = 0; k < 3; k++) g.rect(sx + 1, 176 + k * 6, 8, 3, "#9aa4ae", .3);          // 湿分分離器
      for (k = 0; k < 3; k++) g.rect(sx + 2 + k * 2.6, 196, 1.6, 40, "#c8ced4", .2);          // 汽水分離器
      for (k = 0; k < 6; k++) g.line("M" + (sx + 1 + k * 1.2) + " 240 V288", "#d8b060", .5);  // 伝熱管 U 字管
      g.rect(sx, 236, 8, 52, "none", .3);
      g.vcutl(sx, 168, 288, 1, 0, 1.6);
      // 一次冷却材ポンプ(電動機付き)
      mcpUnit(g, sx + 26 * L[1], 290, .85);
    });
    g.call(361, 190, 450, 180, t("蒸気発生器 ×4", "STEAM GENERATOR ×4"));
    g.call(376, 262, 450, 226, t("一次冷却材ポンプ ×4", "REACTOR COOLANT PUMP ×4"));
    // 加圧器
    g.vcyl(406, 180, 236, 7, { k: .3 }); g.path("M399 180 Q406 168 413 180", g.M, 1);
    g.pipe("M406 242 V258 H372", "#c03000", 1.6);
    g.call(412, 200, 450, 204, t("加圧器", "PRESSURIZER"));
    // 主蒸気管・主給水管(格納容器を貫通してタービン建屋へ)
    g.pipe("M361 168 V158 H442", STEAM, 3.4); g.pipe("M442 158 H500 V218 H520", STEAM, 3.4);
    g.pipe("M361 230 H372 V246 H442", FEED, 2.4); g.pipe("M442 246 H500 V268 H520", FEED, 2.4);
    g.txt(452, 154, t("主蒸気", "MAIN STEAM"), null, 8.5, 700, STEAM); g.txt(452, 258, t("主給水", "FEEDWATER"), null, 8.5, 700, FEED);
    // ---- タービン建屋 ----
    g.path("M500 316 V120 H996 V316 Z", g.C, 1.4);
    g.room(508, 236, 480, 108, 44);
    g.line("M512 134 H984", "#555", 1.5); g.box(514, 142, 466, 6, 26, "#e0b020", .7); g.box(700, 150, 30, 8, 16, "#c89818", .6);
    g.hcyl(540, 610, 196, 8, {}); g.hcyl(546, 616, 178, 8, {});                       // 湿分分離加熱器(運転床の上)
    turbineRow(g, 632, 204, [[38, 15, "HP", 6, "dbl"], [46, 20, "LP", 5, "dbl"], [46, 20, "LP", 5, "dbl"], [46, 20, "LP", 5, "dbl"]], 54, 18);
    g.call(570, 178, 560, 160, t("湿分分離加熱器 MSR", "MOISTURE SEPARATOR REHEATER"), "start");
    g.room(508, 304, 480, 62, 44);
    condenser(g, 640, 300, 230, 42, 28);
    for (i = 0; i < 3; i++) g.hcyl(522 + i * 34, 548 + i * 34, 288 - i * 0, 5, {});              // 給水加熱器
    mcpUnit(g, 620, 302, .7);
    g.call(540, 288, 520 - 4, 318 - 4, t("給水加熱器", "FW HEATERS"), "start");
    g.call(760, 268, 800, 318 - 4, t("復水器(3胴)", "CONDENSER (3 SHELLS)"));
    g.call(872, 190, 900, 168, t("発電機", "GENERATOR"));
    g.dv(860, 82, "3411", "MWt", t("原子炉熱出力", "THERMAL"), 46);
    g.dv(860, 112 - 2, "1180", "MWe", t("電気出力", "OUTPUT"), 46);
    g.dv(520, 82, "15.4", "MPa", t("一次冷却材圧力", "RCS PRESS"), 46);
    g.dv(660, 82, "6.0", "MPa", t("主蒸気圧力", "MS PRESS"), 46);
    return g.html();
  }
  /* ---------- 1号機 RBMK-1000(チェルノブイリ型 主建屋の横断面) ----------
   * 参照: 原子炉建屋の断面構造(炉室の立坑 21.6×21.6×25.5 m、黒鉛積層 φ14×8 m、上部生体遮へい「E」φ17×3 m、
   * 下部生体遮へい「OR」φ14.5×2 m、側面水タンク φ16.6/19 m、炉心上部の両側区画に汽水分離器 φ2.8×31 m を 2 基ずつ、
   * 下側の区画に主循環ポンプ 4 台/ループ、炉の下に分配群集合管、最下部に圧力抑制プール 2 段)。縮尺 1 m ≒ 9.4 px */
  function rbmk(en) {
    var g = G("r1", en), t = g.t, i, D = 46;
    g.title(t("主建屋 横断面(RBMK-1000)", "MAIN BUILDING SECTION (RBMK-1000)"));
    // 外構(地盤)と建屋の断面(コンクリート)
    g.rect(0, 312, 1000, 18, g.R, 0, 0, "none");
    g.path("M24 312 V64 H188 V40 H512 V64 H676 V312 Z", g.C, 1.4);
    // ---- 中央ホール(炉上部・燃料交換室) ----
    g.room(196, 112, 308, 66, D);
    for (i = 0; i < 10; i++) g.line("M" + (206 + i * 30) + " 50 V" + (112 - 14), "#b9b4a6", .5); // 奥の壁の柱型
    // 炉上部の床(遮へいふた「五角形の床」: 鋼製の小ブロック)
    g.poly([[262, 112], [262 + D * OX * .7, 112 + D * OY * .7], [438 + D * OX * .7, 112 + D * OY * .7], [438, 112]], "#8c8a80", .6);
    for (i = 0; i < 17; i++) g.line("M" + (262 + i * 10.4) + " 112 L" + (262 + i * 10.4 + D * OX * .7) + " " + (112 + D * OY * .7), "#5c5a52", .5);
    for (i = 1; i < 5; i++) g.line("M" + (262 + D * OX * .7 * i / 5) + " " + (112 + D * OY * .7 * i / 5) + " H" + (438 + D * OX * .7 * i / 5), "#5c5a52", .5);
    // 天井クレーン(橋形)と走行レール
    g.line("M196 58 H504", "#555", 2); g.box(200, 64, 300, 6, 30, "#e0b020", .8);
    g.box(232, 72, 26, 8, 20, "#d0a018", .7);
    g.line("M245 72 V88", "#333", 1); g.rect(240, 88, 10, 5, "#555", .5);
    // 燃料交換機(門形の走行台車 + 遮へい容器)
    g.box(318, 112, 6, 46, 22, "#e0b020", .8); g.box(402, 112, 6, 46, 22, "#e0b020", .8);
    g.box(314, 66, 98, 8, 26, "#e0b020", .8);
    g.box(340, 60, 34, 8, 16, "#c89818", .7);
    g.vcyl(357, 68, 104, 9, {});
    g.rect(352, 104, 10, 6, "#555", .6);
    g.call(372, 84, 424, 96, t("燃料交換機", "REFUELING MACHINE"));
    g.call(234, 66, 214, 50, t("中央ホール 天井クレーン", "CENTRAL HALL CRANE"), "start");
    // ---- 汽水分離器室(左右) ----
    [[30, 1], [520, -1]].forEach(function (S) {
      var x0 = S[0];
      g.room(x0, 124, 150, 52, D);
      g.dcyl(x0 + 36, 104, 14, 40, {});  // 奥行き方向に 31 m 延びる横置きドラム
      g.dcyl(x0 + 96, 104, 14, 40, {});
      // ドラム下部の水位(端面の下半分)
      [x0 + 36, x0 + 96].forEach(function (cx) { g.path("M" + (cx - 10) + " 108 A10 10 0 0 0 " + (cx + 10) + " 108 Z", g.WT, .4); });
      // 降水管(ドラムから下へ)
      [x0 + 30, x0 + 42, x0 + 90, x0 + 102].forEach(function (px) { g.pipe("M" + px + " 116 V124", FEED, 2.2); });
    });
    g.call(56, 96, 40, 52, t("汽水分離器 φ2.8×31 m ×4", "DRUM SEPARATORS φ2.8×31 m ×4"), "start");
    // 汽水混合物管 PVK(各チャネルから分離器へ: 天井裏を通る管の束)
    for (i = 0; i < 7; i++) {
      g.line("M" + (270 + i * 6) + " 112 Q" + (250 - i * 4) + " " + (92 - i * 3) + " " + (180 + i * 1) + " " + (100 - i * 1.5), "#e07000", 1.3);
      g.line("M" + (430 - i * 6) + " 112 Q" + (450 + i * 4) + " " + (92 - i * 3) + " " + (520 - i * 1) + " " + (100 - i * 1.5), "#e07000", 1.3);
    }
    g.call(226, 96, 196, 140, t("汽水混合物管 PVK", "STEAM-WATER PIPES"), "end");
    // ---- 炉室(立坑) ----
    g.room(242, 256, 216, 138, D, "#b7b1a2", "#9d998c");
    // 炉の本体: 左半分は外観、右手前 1/4 を切り取って断面を見せる
    var cx = 350;
    g.vcyl(cx, 150, 236, 89, { k: .2, f: "url(#r1wc)", top: "#9cc6ef" });                 // 側面水タンク(環状)
    for (i = 1; i < 8; i++) g.line("M" + f1(cx - 89 * Math.cos(i * Math.PI / 8)) + " " + f1(150 + 17.8 * Math.sin(i * Math.PI / 8)) + " V" + f1(236 + 17.8 * Math.sin(i * Math.PI / 8)), "#3f6a9c", .5);
    g.vcyl(cx, 236, 250, 74, { k: .2, f: g.M, top: "#9aa4ae" });                           // 下部生体遮へい「OR」
    g.vcyl(cx, 120, 150, 84, { k: .2, f: g.M, top: "#a8b0b8" });                            // 上部生体遮へい「E」
    for (i = 0; i < 30; i++) { var a = i / 29 * Math.PI, sx = cx - 74 * Math.cos(a), sy = 120 - 13 * Math.sin(a); if (sx < cx) g.line("M" + f1(sx) + " " + f1(sy) + " V" + f1(sy - 8), "#d0d6dc", 1); } // 貫通管(奥半分)
    // 断面(手前右 1/4 を切り取った面)
    g.rect(cx, 120, 89, 130, "#7a756a", .6);
    g.rect(cx + 78, 150, 11, 86, g.WT, .6);                                                // タンクの水
    g.rect(cx + 76, 150, 2, 86, "#6c757e", 0, 0, "none"); g.rect(cx + 89, 150, 1.6, 86, "#6c757e", 0, 0, "none");
    g.rect(cx + 68, 150, 3, 86, "#8e98a2", .4);                                           // 原子炉の容器(環状鋼板)
    g.rect(cx, 152, 66, 74, g.GR, .7);                                                      // 黒鉛積層
    for (i = 0; i < 13; i++) { var px = cx + 2.5 + i * 5, ctl = i % 4 === 3; g.rect(px - .9, 122, 1.8, 128, ctl ? "#e02020" : "#e8b050", 0, 0, "none"); }
    g.rect(cx, 157, 55, 64, "none", .6, 0, "#ffd080");                                    // 炉心の範囲(φ11.8×7 m)
    g.rect(cx, 120, 84, 30, g.E, .7); g.rect(cx, 120, 84, 3, "#5e676f", 0, 0, "none"); g.rect(cx, 147, 84, 3, "#5e676f", 0, 0, "none");
    g.rect(cx, 236, 74, 14, g.E, .7); g.rect(cx, 236, 74, 2.5, "#5e676f", 0, 0, "none"); g.rect(cx, 247.5, 74, 2.5, "#5e676f", 0, 0, "none");
    for (i = 0; i < 13; i++) { var qx = cx + 2.5 + i * 5; g.line("M" + qx + " 112 V150", "#d0d6dc", 1); g.line("M" + qx + " 236 V256", "#d0d6dc", 1); }
    g.vcutl(cx, 120, 250, 1, 0, 2.4);
    g.call(cx + 40, 135, 476, 150, t("上部生体遮へい「E」 φ17×3 m", "UPPER SHIELD 'E' φ17×3 m"));
    g.call(cx + 22, 176, 476, 168, t("燃料チャネル 1661 / 制御棒 211", "FUEL CH. 1661 / CPS 211"), "start");
    g.call(cx + 44, 200, 476, 186, t("黒鉛積層 φ14×8 m", "GRAPHITE STACK φ14×8 m"));
    g.call(cx - 84, 196, 196, 160, t("側面水タンク(環状)", "ANNULAR WATER TANK"), "end");
    g.call(cx + 50, 243, 466, 280, t("下部生体遮へい「OR」", "LOWER SHIELD 'OR'"));
    // ---- 主循環ポンプ室(左右) ----
    [[30, 1], [520, -1]].forEach(function (S) {
      var x0 = S[0];
      g.room(x0, 262, 150, 92, D);
      // 吸込集合管(奥行き方向)・圧力集合管
      g.dcyl(x0 + 20, 250, 6, 44, { ring: false });
      for (var k = 0; k < 3; k++) mcpUnit(g, x0 + 54 + k * 30 - k * 0, 256 - k * 3, 1);
      g.dcyl(x0 + 130, 250, 6, 44, { ring: false });
      // 降水管(上の分離器室から)
      g.pipe("M" + (x0 + 36) + " 136 V170 L" + (x0 + 20) + " 182 V244", FEED, 3);
    });
    g.call(84, 222, 52, 184, t("主循環ポンプ 4台/ループ", "MCP 4 PER LOOP"), "start");
    g.call(50, 250, 30, 286 - 4, t("吸込集合管", "SUCTION HEADER"), "start");
    g.call(552, 200, 664, 184, t("降水管", "DOWNCOMERS"), "end");
    // 圧力集合管 → 分配群集合管(炉の下)
    g.room(242, 292, 216, 26, D * .6);
    for (i = 0; i < 9; i++) g.hcyl(258 + i * 22, 270 + i * 22, 284 - i * 0, 3.5, { k: .5 });
    g.pipe("M160 250 Q200 250 210 270 H250", FEED, 3); g.pipe("M650 250 Q600 250 560 270 H452", FEED, 3);
    g.call(300, 284, 214, 300, t("分配群集合管 RGK 22/ループ", "GROUP DIST. HEADERS"), "end");
    // 圧力抑制プール(最下部 2 段)
    g.room(30, 310, 630, 14, D * .5, "#b7b1a2", g.WT);
    g.rect(30, 302, 630, 8, g.WT, 0, 0, "none");
    g.call(600, 306, 664, 316, t("圧力抑制プール", "SUPPRESSION POOL"), "end");
    // 主蒸気(分離器 → 脱気器室の上を通ってタービン建屋へ)
    g.pipe("M566 94 V58 Q566 52 572 52 H692 Q700 52 700 60 V196 H736", STEAM, 3.4);
    g.txt(600, 48, t("主蒸気 7.0 MPa", "MAIN STEAM 7.0 MPa"), null, 8.5, 700, STEAM);
    // ---- 脱気器・制御室ベイ ----
    g.path("M676 312 V84 H740 V312 Z", g.C, 1.4);
    g.room(682, 150, 52, 56, 26); g.hcyl(686, 724, 130, 9, {}); g.vcyl(705, 112, 121, 6, {});
    g.room(682, 214, 52, 52, 26);
    for (i = 0; i < 3; i++) g.box(688 + i * 15, 212, 10, 12 - i, 8, "#e6e2c8", .5);
    g.call(705, 130, 700, 74, t("脱気器", "DEAERATOR"), "end");
    g.call(700, 200, 712, 160, t("中央制御室", "CONTROL ROOM"), "end");
    // ---- タービン建屋 ----
    g.path("M740 312 V118 H996 V312 Z", g.C, 1.4);
    g.room(746, 230, 244, 104, 40);
    g.line("M750 136 H986", "#555", 1.5); g.box(752, 142, 230, 5, 22, "#e0b020", .7);
    turbineRow(g, 764, 196, [[30, 14, "HP", 6, "dbl"], [30, 18, "LP", 5, "dbl"], [30, 18, "LP", 5, "dbl"], [30, 18, "LP", 5, "dbl"], [30, 18, "LP", 5, "dbl"]], 34, 18);
    g.room(746, 300, 244, 64, 40);
    condenser(g, 770, 296, 170, 42, 26);
    g.call(840, 280, 870, 322 - 6, t("復水器", "CONDENSER"));
    g.call(930, 196, 980, 246, t("K-500-65/3000 HP×1 LP×4", "K-500-65/3000 HP×1 LP×4"), "end");
    g.dv(760, 158 - 4, "3200", "MWt", t("熱出力", "THERMAL"), 44);
    g.dv(860, 158 - 4, "500×2", "MWe", t("発電機出力", "GEN"), 44);
    return g.html();
  }
  /* ---------- 4号機 汽力 600MW(微粉炭焚き ドラム型再熱ボイラ・タービン建屋の断面) ----------
   * 参照: 国内の微粉炭火力の断面(タービン建屋 → 給炭機・バンカベイ → 吊下げ式二胴型(Π形)ボイラ:
   * 火炉・水平煙道・後部伝熱部 → 脱硝装置 → 空気予熱器 → 電気集じん装置 → 誘引通風機 → 排煙脱硫装置 → 煙突)。 */
  function steam(en) {
    var g = G("s4", en), t = g.t, i, k;
    g.title(t("タービン建屋・ボイラ 断面(600MW 微粉炭焚き ドラム型再熱)", "TURBINE HALL / BOILER SECTION (600 MW COAL, DRUM REHEAT)"));
    g.rect(0, 312, 1000, 18, g.R, 0, 0, "none");
    // ---- タービン建屋 ----
    g.path("M14 322 V112 H252 V322 Z", g.C, 1.4);
    g.room(20, 226, 226, 106, 40);
    g.line("M24 126 H240", "#555", 1.4); g.box(26, 132, 210, 5, 22, "#e0b020", .7); g.box(120, 139, 24, 7, 12, "#c89818", .6);
    turbineRow(g, 34, 196, [[22, 11, "HP", 6], [24, 13, "IP", 6], [30, 17, "LP", 5, "dbl"], [30, 17, "LP", 5, "dbl"]], 34, 16);
    g.room(20, 304, 226, 70, 40); condenser(g, 52, 298, 140, 40, 24);
    g.call(150, 280, 150, 322 - 4, t("復水器", "CONDENSER"), "end");
    g.call(56, 188, 34, 156 - 4, t("高圧・中圧・低圧タービン", "HP / IP / LP TURBINES"), "start");
    // ---- バンカベイ(給炭) ----
    g.path("M252 322 V70 H320 V322 Z", g.C, 1.4);
    g.room(258, 200, 56, 124, 26);
    g.vcyl(286, 92, 160, 20, { k: .3, f: g.M });
    g.path("M266 160 L280 186 H292 L306 160 Z", g.M, 1); g.rect(281, 186, 10, 10, "#555", .5);
    g.rect(268, 112, 30, 40, "#2c2c2c", 0, 0, "none");
    g.room(258, 304, 56, 98, 26);
    g.vcyl(286, 262, 298, 16, { k: .3, f: g.M }); g.path("M272 262 Q286 246 300 262", g.M, 1);
    g.rect(282, 222, 8, 24, "#7e8890", .5);
    g.call(296, 116, 276, 84 - 2, t("石炭バンカ", "COAL BUNKER"), "end");
    g.call(300, 270, 246, 288, t("微粉炭機", "PULVERIZER"), "end");
    // 微粉炭管(微粉炭機 → バーナ)
    for (i = 0; i < 4; i++) g.pipe("M" + (292 + i * 2) + " " + (250 - i * 2) + " V" + (236 - i * 14) + " H360", "#6e5a40", 1.6);
    // 主蒸気・再熱蒸気(ボイラ → タービン)
    g.pipe("M520 64 V56 Q520 50 514 50 H256 Q240 50 240 58 V176 H44 V182", STEAM, 3);
    g.pipe("M548 82 V44 H262 Q248 44 248 52 V170 H96 V180", "#e07040", 2.2);
    g.txt(40, 104, t("主蒸気 16.6 MPa / 566 ℃", "MAIN STEAM 16.6 MPa / 566 ℃"), null, 8.5, 700, STEAM);
    // ---- ボイラ鉄骨(吊下げ構造) ----
    for (i = 0; i < 4; i++) g.line("M" + (332 + i * 100) + " 312 V30", "#6a737c", 2.2);
    for (i = 0; i < 9; i++) g.line("M332 " + (60 + i * 30) + " H632", "#8a939c", .7);
    for (i = 0; i < 3; i++) for (k = 0; k < 8; k++) g.line("M" + (332 + i * 100) + " " + (60 + k * 30) + " L" + (432 + i * 100) + " " + (90 + k * 30), "#9aa3ac", .4);
    g.box(326, 34, 312, 8, 30, "#7e8890", .8);
    // 汽水ドラム(奥行き方向に横置き)
    g.dcyl(404, 46, 10, 34, {});
    g.call(394, 44, 346, 20 + 2, t("蒸気ドラム", "STEAM DRUM"), "end");
    // 降水管(火炉の外側)
    g.pipe("M392 52 V58 H350 V300 H362", FEED, 3);
    // ---- 火炉(前の壁を切り取り) ----
    g.room(362, 282, 94, 222, 36, "#c46a30", "#5a4030");
    for (i = 0; i < 34; i++) g.line("M" + f1(382 + i * 2.2) + " 62 V" + (282 - 10.8 + i * 0), "#8a3010", .6);  // 奥の水壁管
    g.poly([[362, 282], [409, 302], [456, 282]], "#5a4a40", 1);                              // ホッパ
    g.ell(410, 218, 52, 74, g.FL, 0, "none");
    g.ell(408, 230, 30, 44, g.FL, 0, "none");
    // バーナ(前壁 5 段)
    for (i = 0; i < 5; i++) { var by = 194 + i * 16; g.rect(356, by - 3, 8, 6, "#555", .6); g.path("M364 " + by + " Q384 " + (by - 5) + " 400 " + by + " Q384 " + (by + 5) + " 364 " + by, "#ffd040", 0, "none"); }
    // 火炉上部のプラテン過熱器
    for (i = 0; i < 6; i++) g.rect(388 + i * 9, 66, 5, 54, "#a01818", .5);
    g.call(372, 236, 312 + 2, 214 - 6, t("バーナ 5段", "BURNERS ×5 ROWS"), "end");
    g.call(420, 92, 440, 18 + 4, t("プラテン過熱器", "PLATEN SH"), "start");
    g.call(380, 160, 312 + 2, 160, t("火炉 水壁管", "FURNACE WATERWALL"), "end");
    // ---- 水平煙道(二次過熱器・再熱器) ----
    g.room(456, 132, 74, 72, 36, "#9a8a7a", "#7a6a5a");
    for (i = 0; i < 6; i++) { var hx0 = 462 + i * 11; g.path("M" + hx0 + " 64 V118 H" + (hx0 + 6) + " V64", "none", 2, i < 3 ? "#d01818" : "#b02060"); }
    g.call(484, 96, 520, 46 + 4, t("二次過熱器・再熱器", "SH / RH PENDANTS"));
    // ---- 後部伝熱部(一次再熱器・節炭器) ----
    g.room(530, 254, 84, 194, 36, "#a89a8a", "#7a6a5a");
    for (k = 0; k < 6; k++) { var zy = 90 + k * 9; g.path("M536 " + zy + " H606 V" + (zy + 4) + " H536", "none", 1.6, "#c02858"); }
    for (k = 0; k < 7; k++) { var zz = 164 + k * 9; g.path("M536 " + zz + " H606 V" + (zz + 4) + " H536", "none", 1.6, FEED); }
    g.poly([[530, 254], [572, 282], [614, 254]], "#7a6a5a", 1);
    g.call(570, 112, 650, 92, t("一次再熱器", "PRIMARY RH"));
    g.call(570, 190, 650, 152, t("節炭器", "ECONOMIZER"));
    // ---- 脱硝装置・空気予熱器 ----
    g.pipe("M572 282 V292 H640 V246", FLUE, 9);
    g.box(624, 246, 44, 74, 24, "#b8c0c8", .8);
    for (i = 0; i < 3; i++) g.rect(630, 186 + i * 18, 32, 10, "#8a948e", .4);
    g.call(650, 200, 650 + 26, 132, t("脱硝装置 SCR", "SCR DeNOx"), "start");
    g.vcyl(646, 260, 300, 24, { k: .3, f: g.M }); for (i = 0; i < 8; i++) g.line("M" + (630 + i * 4.6) + " 262 V298", "#59636d", .5);
    g.call(660, 280, 690, 322 - 4, t("空気予熱器", "AIR HEATER"));
    g.vcyl(608, 296, 306, 8, { k: .3 }); g.call(604, 302, 560, 320 - 2, t("押込通風機", "FDF"), "end");
    // ---- 電気集じん装置 → 誘引通風機 → 排煙脱硫 → 煙突 ----
    g.pipe("M670 280 H700", FLUE, 9);
    g.box(700, 300, 100, 92, 40, "#aab3bb", .9);
    for (i = 0; i < 4; i++) { g.poly([[704 + i * 24, 300], [716 + i * 24, 312], [728 + i * 24, 300]], "#8a939c", .8); }
    g.rect(706, 214, 88, 80, "#4a5258", .6);
    for (i = 0; i < 9; i++) g.line("M" + (712 + i * 9.5) + " 218 V290", "#b9c1c8", 1.4);
    for (i = 0; i < 8; i++) g.line("M" + (716 + i * 9.5) + " 222 V286", "#e0d070", .6);
    g.call(760, 236, 760, 190, t("電気集じん装置 ESP", "ELECTROSTATIC PRECIPITATOR"), "start");
    g.pipe("M800 280 H822", FLUE, 9);
    g.vcyl(830, 268, 296, 13, { k: .35 }); g.call(830, 290, 840, 322 - 4, t("誘引通風機", "IDF"));
    g.pipe("M843 282 H858", FLUE, 9);
    g.vcyl(874, 120, 304, 18, { k: .3, f: g.M, cut: true, t: 2 });
    for (i = 0; i < 4; i++) g.line("M875 " + (140 + i * 12) + " H890", "#2a90c8", 1.2);
    g.rect(875, 250, 15, 50, g.WT, 0, 0, "none");
    g.call(882, 160, 860, 66 + 4, t("排煙脱硫装置 FGD", "FGD ABSORBER"), "end");
    g.pipe("M874 114 V100 H912", FLUE, 8);
    g.vcyl(934, 24, 312, 16, { k: .3, f: "url(#s4cc)", top: "#9a9484" });
    g.rect(926, 24, 16, 4, "#c03018", 0, 0, "none");
    g.call(944, 60, 986, 40, t("煙突 200 m", "STACK 200 m"), "end");
    g.dv(150, 56, "600", "MW", t("発電機出力", "OUTPUT"), 40);
    g.dv(660, 44, "16.6", "MPa", t("主蒸気圧", "MS PRESS"), 40); g.dv(760, 44, "566", "℃", t("主蒸気温", "MS TEMP"), 40);
    return g.html();
  }
  // ---- 共通: タービン建屋(右側)。x0 = 左端 ----
  function tbHall(g, t, x0, steamY, parts, gen, opts) {
    opts = opts || {}; var i;
    g.path("M" + x0 + " 316 V120 H996 V316 Z", g.C, 1.4);
    g.room(x0 + 8, 236, 988 - x0 - 8, 108, 44);
    g.line("M" + (x0 + 12) + " 134 H984", "#555", 1.5); g.box(x0 + 14, 142, 966 - x0 - 14, 6, 26, "#e0b020", .7);
    var ex = turbineRow(g, x0 + 40, 204, parts, gen, 18);
    g.room(x0 + 8, 304, 988 - x0 - 8, 62, 44);
    condenser(g, x0 + 60, 300, Math.min(230, ex - x0 - 120), 42, 28);
    for (i = 0; i < 2; i++) g.hcyl(x0 + 18 + i * 30, x0 + 40 + i * 30, 288, 5, {});
    g.call(ex - 20, 190, ex + 6, 168, t("発電機", "GENERATOR"));
    g.call(x0 + 160, 268, x0 + 200, 318 - 4, t("復水器", "CONDENSER"));
    return ex;
  }
  /* ---------- 7号機 BN-800(タンク型ナトリウム冷却高速炉 原子炉建屋・蒸気発生器建屋の断面) ----------
   * 参照: BN-800 の原子炉ブロック断面(主容器 φ12.9 m とガードベッセルの二重容器、炉容器内に 1 次ポンプ 3 台と
   * 中間熱交換器 6 基、炉心は容器底の支持構造の上、上部に大小の回転プラグと燃料交換機、カバーガスはアルゴン)。
   * 2 次系は 3 ループ、各ループに蒸気発生器モジュール 10 基と崩壊熱除去用の空気冷却器 */
  function bn800(en) {
    var g = G("b7", en), t = g.t, i;
    g.title(t("原子炉建屋・蒸気発生器建屋 断面(BN-800 タンク型)", "REACTOR / SG BUILDING SECTION (BN-800 POOL TYPE)"));
    g.rect(0, 304, 1000, 26, g.R, 0, 0, "none");
    // 原子炉建屋
    g.path("M30 316 V96 H330 V316 Z", g.C, 1.4);
    g.room(40, 300, 280, 194, 40);
    g.line("M44 112 H316", "#555", 1.5); g.box(46, 120, 266, 6, 24, "#e0b020", .7);
    // ガードベッセル・主容器(右半分を切り開く)
    var X = 170;
    g.vcyl(X, 186, 288, 96, { k: .16, f: g.M, open: true });
    var rv = g.vcyl(X, 186, 284, 90, { k: .16, cut: true, t: 4, open: true });
    g.path("M" + (X - 96) + " 288 Q" + X + " 312 " + (X + 96) + " 288", "none", 1.2);
    // ナトリウム液面(上部はカバーガス)
    g.rect(X + 2, 198, 84, 84, "#e8c060", 0, 0, "none"); g.raw('<rect x="' + (X + 2) + '" y="198" width="84" height="84" fill="#f0a020" fill-opacity=".25"/>');
    g.line("M" + (X + 2) + " 198 H" + (X + 86), "#b06000", 1);
    g.itxt(X + 60, 194, "Ar", "middle", 7.5, 700, "#333");
    // 上部構造: 大小の回転プラグ・炉心上部構造
    g.rect(X - 92, 176, 184, 10, "#7e8890", .9); g.rect(X - 50, 168, 100, 8, "#8e98a2", .8); g.rect(X - 20, 160, 40, 8, "#9aa4ae", .8);
    g.rect(X - 8, 186, 16, 70, "#6a737c", .6);
    for (i = 0; i < 5; i++) g.rect(X - 6 + i * 3, 146, 1.6, 40, "#555", .3);
    // 炉心(容器底の支持構造の上)
    g.rect(X - 40, 258, 80, 18, "#7e8890", .6);
    g.rect(X + 1, 238, 34, 20, "#d84020", .6);
    for (i = 0; i < 8; i++) g.line("M" + (X + 3 + i * 4) + " 238 V258", "#a02010", .5);
    g.rect(X + 1, 230, 34, 8, "#e8b050", .4);
    // 1 次ポンプ・中間熱交換器(容器内)
    g.vcyl(X + 70, 150, 262, 7, { k: .3, f: g.M }); g.vcyl(X + 70, 128, 150, 9, { k: .3, f: g.M, top: "#8e9aa4" });
    g.vcyl(X + 46, 160, 270, 8, { k: .3, f: g.MV });
    for (i = 0; i < 4; i++) g.line("M" + (X + 41 + i * 3) + " 205 V265", "#d8b060", .5);
    g.vcyl(X - 70, 150, 262, 7, { k: .3, f: "#8a949e" }); g.vcyl(X - 46, 160, 270, 8, { k: .3, f: "#8a949e" });
    g.vcutl(X, 186, 284, 90, 14, 2.4);
    g.call(X + 18, 248, 100, 322, t("炉心 燃料集合体 565体", "CORE 565 FA"), "end");
    g.call(X + 70, 136, 224, 104, t("1次ナトリウムポンプ ×3", "PRIMARY Na PUMP ×3"));
    g.call(X + 48, 222, 300, 186, t("中間熱交換器 ×6", "IHX ×6"));
    g.call(X - 30, 172, 54, 150, t("回転プラグ", "ROTATING PLUGS"), "start");
    g.call(X - 90, 260, 54, 300, t("主容器・ガードベッセル", "MAIN & GUARD VESSEL"), "start");
    // 2 次系配管 → 蒸気発生器建屋
    g.pipe("M" + (X + 46) + " 156 V140 H360", "#d06000", 3); g.pipe("M360 150 H" + (X + 60) + " V170", "#b08030", 3);
    // 蒸気発生器建屋
    g.path("M330 316 V120 H498 V316 Z", g.C, 1.4);
    g.room(338, 300, 152, 172, 30);
    for (i = 0; i < 5; i++) { g.vcyl(358 + i * 24, 160, 270, 6, { k: .3, f: g.M }); g.line("M" + (358 + i * 24) + " 166 V264", "#d8b060", .4); }
    g.pipe("M360 140 H478", "#d06000", 3); g.pipe("M478 150 H360", "#b08030", 3);
    g.call(406, 220, 420, 290, t("蒸気発生器 モジュール 10基×3", "SG MODULES 10×3"));
    // 2 次ナトリウムポンプ・空気冷却器(崩壊熱除去)
    mcpUnit(g, 468, 300, .8);
    g.call(468, 270, 480, 108, t("2次ナトリウムポンプ", "SECONDARY Na PUMP"), "end");
    g.box(352, 120, 40, 14, 18, "#9aa4ae", .8); g.vcyl(372, 60, 106, 6, { k: .3, f: g.M });
    g.call(372, 80, 300, 72, t("空気冷却器・煙突(崩壊熱除去)", "AIR HEAT EXCHANGER"), "end");
    g.pipe("M490 170 H508 V200 H520", STEAM, 3); g.pipe("M520 270 H508 V250 H490", FEED, 2.2);
    tbHall(g, t, 512, 200, [[40, 16, "HP", 6], [36, 16, "IP", 5], [46, 21, "LP", 5, "dbl"], [46, 21, "LP", 5, "dbl"]], 56);
    g.dv(860, 82, "2100", "MWt", t("原子炉熱出力", "THERMAL"), 46);
    g.dv(860, 110, "880", "MWe", t("電気出力", "OUTPUT"), 46);
    g.dv(540, 82, "547", "℃", t("1次Na出口", "PRI Na OUT"), 40);
    g.dv(680, 82, "13.7", "MPa", t("主蒸気圧力", "MS PRESS"), 46);
    return g.html();
  }
  /* ---------- 8号機 CANDU 6(加圧重水炉 原子炉建屋・タービン建屋の断面) ----------
   * 参照: CANDU 6 の原子炉建屋断面(鋼製ライナ付き PC 格納容器、横置きのカランドリア φ7.6 m に水平の燃料チャネル 380 本、
   * 両端に燃料交換機、上部に U 字管の蒸気発生器 4 基と 1 次ポンプ 4 台、加圧器、天井に散水タンク) */
  function candu6(en) {
    var g = G("c8", en), t = g.t, i, j;
    g.title(t("原子炉建屋・タービン建屋 断面(CANDU 6)", "REACTOR / TURBINE BUILDING SECTION (CANDU 6)"));
    g.rect(0, 304, 1000, 26, g.R, 0, 0, "none");
    var X = 240;
    g.path("M58 316 V130 A182 100 0 0 1 422 130 V316 Z", g.C, 1.4);
    g.path("M72 300 V130 A168 88 0 0 1 408 130 V300 Z", g.CV, .8);
    g.path("M72 300 A168 30 0 0 1 408 300 Z", "#a9a597", .6);
    // 散水タンク(ドーム内)
    g.path("M150 96 Q240 62 330 96 V108 H150 Z", g.WT, .8);
    g.call(300, 100, 440, 48, t("散水タンク(ドーム)", "DOUSING TANK"));
    // カランドリア室(遮へい水槽)
    g.cut(130, 222, 10, 78); g.cut(340, 222, 10, 78); g.cut(130, 216, 220, 6);
    g.rect(140, 222, 200, 78, g.WT, .6);
    // カランドリア(横置き円筒、手前の端板に燃料チャネルの格子)
    g.dcyl(X - 70, 260, 32, 140 / OX, { f: g.MV, end: "#c4cbd2", ring: false });
    for (i = -3; i <= 3; i++) for (j = -3; j <= 3; j++) if (i * i + j * j <= 10) g.raw('<circle cx="' + f1(X - 70 + i * 8) + '" cy="' + f1(260 + j * 8) + '" r="1.8" fill="#555"/>');
    g.call(X - 70, 236, 100, 196, t("カランドリア 燃料チャネル 380本", "CALANDRIA 380 CHANNELS"), "end");
    // 燃料交換機(両端)
    g.box(92, 286, 24, 30, 16, "#e0b020", .7); g.box(366, 286, 24, 30, 16, "#e0b020", .7);
    g.call(104, 270, 84, 322, t("燃料交換機 ×2", "FUELLING MACHINE ×2"), "start");
    // 蒸気発生器 ×4(上部に汽水分離器)・1次ポンプ
    [[178, 0], [302, 1]].forEach(function (p) {
      var sx = p[0];
      g.vcyl(sx, 150, 206, 8, { k: .3 });
      g.path("M" + (sx - 8) + " 150 L" + (sx - 12) + " 140 V118 Q" + sx + " 104 " + (sx + 12) + " 118 V140 L" + (sx + 8) + " 150 Z", g.M, 1);
      for (var k = 0; k < 6; k++) g.line("M" + (sx - 5 + k * 2) + " 152 V202", "#d8b060", .5);
      mcpUnit(g, sx + (p[1] ? 26 : -26), 214, .8);
      g.pipe("M" + sx + " 206 V216 H" + (X - 60), "#c03000", 2.6);
      g.pipe("M" + (sx + (p[1] ? 26 : -26)) + " 214 V226", "#2060c0", 2.4);
    });
    g.call(310, 130, 440, 120, t("蒸気発生器 ×4", "STEAM GENERATOR ×4"));
    g.call(326, 190, 440, 160, t("1次冷却材ポンプ ×4", "HEAT TRANSPORT PUMP ×4"));
    g.vcyl(380, 150, 200, 7, { k: .3 }); g.call(386, 176, 440, 200, t("加圧器", "PRESSURIZER"));
    g.pipe("M302 108 V100 H422", STEAM, 3.2); g.pipe("M422 100 H500 V200 H520", STEAM, 3.2);
    g.pipe("M330 140 H422", FEED, 2.2); g.pipe("M422 140 H490 V270 H520", FEED, 2.2);
    tbHall(g, t, 500, 200, [[44, 17, "HP", 6, "dbl"], [46, 21, "LP", 5, "dbl"], [46, 21, "LP", 5, "dbl"], [46, 21, "LP", 5, "dbl"]], 56);
    g.dv(860, 82, "2064", "MWt", t("原子炉熱出力", "THERMAL"), 46);
    g.dv(860, 110, "728", "MWe", t("電気出力", "OUTPUT"), 46);
    g.dv(530, 82, "9.9", "MPa", t("1次出口ヘッダ圧", "ROH PRESS"), 40);
    g.dv(680, 82, "4.7", "MPa", t("主蒸気圧力", "MS PRESS"), 46);
    return g.html();
  }
  /* ---------- 9号機 VVER-1200(AES-2006 二重格納容器・タービン建屋の断面) ----------
   * 参照: AES-2006 の原子炉建屋断面(内側 PC 格納容器と外側 RC 遮へい建屋の二重構造、頂部に受動的除熱系のタンク、
   * 横置きの蒸気発生器 4 基、1 次ポンプ 4 台、加圧器、炉心の下にコアキャッチャ) */
  function vver1200(en) {
    var g = G("v9", en), t = g.t, i;
    g.title(t("原子炉建屋・タービン建屋 断面(VVER-1200 / AES-2006)", "REACTOR / TURBINE BUILDING SECTION (VVER-1200)"));
    g.rect(0, 304, 1000, 26, g.R, 0, 0, "none");
    var X = 250;
    g.path("M40 316 V140 A210 116 0 0 1 460 140 V316 Z", g.C, 1.4);
    g.path("M54 302 V140 A196 104 0 0 1 446 140 V302 Z", "#cfd3d6", .6);
    g.path("M66 300 V146 A184 94 0 0 1 434 146 V300 Z", g.C, 1);
    g.path("M78 300 V146 A172 82 0 0 1 422 146 V300 Z", g.CV, .8);
    g.path("M78 300 A172 30 0 0 1 422 300 Z", "#a9a597", .6);
    g.call(70, 200, 30, 120, t("二重格納容器(内側PC・外側RC)", "DOUBLE CONTAINMENT"), "start");
    // 受動的除熱系タンク(頂部の環状部)
    g.rect(130, 40, 46, 22, g.WT, .8); g.rect(324, 40, 46, 22, g.WT, .8);
    g.call(370, 52, 470, 40, t("受動的除熱系 タンク", "PHRS TANKS"));
    g.ell(X, 152, 166, 24, "none", 2.2, "#555"); g.box(92, 154, 316, 8, 26, "#e0b020", .8);
    g.cut(78, 214, 112, 7); g.cut(310, 214, 112, 7);
    // 原子炉容器
    g.vcyl(X, 236, 290, 22, { k: .3, cut: true, t: 3 });
    g.path("M" + (X - 22) + " 236 Q" + (X - 22) + " 216 " + X + " 214 Q" + (X + 22) + " 216 " + (X + 22) + " 236 Z", g.M, 1);
    for (i = 0; i < 7; i++) g.rect(X - 15 + i * 5 - .9, 194 - (i % 2) * 3, 1.8, 22, "#555", .3);
    g.rect(X + 1, 250, 17, 30, "#e8b050", .6);
    for (i = 0; i < 6; i++) g.line("M" + (X + 2 + i * 3) + " 250 V280", "#a87020", .5);
    g.vcutl(X, 236, 290, 22, 6, 2.2);
    g.path("M" + (X - 26) + " 300 L" + (X - 16) + " 292 H" + (X + 16) + " L" + (X + 26) + " 300 Z", "#7e8890", .8);
    g.call(X + 10, 264, 276, 322, t("炉心 燃料集合体 163体", "CORE 163 FA"));
    g.call(X - 20, 298, 150, 322 - 4, t("コアキャッチャ", "CORE CATCHER"), "end");
    // 横置き蒸気発生器・1次ポンプ
    [[120, -1], [380, 1]].forEach(function (L) {
      var sx = L[0];
      g.hcyl(sx - 34, sx + 34, 246, 12, { f: g.MV });
      for (var k = 0; k < 4; k++) g.line("M" + (sx - 30) + " " + (240 + k * 4) + " H" + (sx + 30), "#d8b060", .5);
      g.pipe("M" + (X + 22 * L[1]) + " 260 H" + (sx - 20 * L[1]) + " V256", "#c03000", 4);
      g.pipe("M" + (sx + 20 * L[1]) + " 258 V284 H" + (X + 22 * L[1]), "#2060c0", 4);
      mcpUnit(g, sx + 30 * L[1], 298, .8);
    });
    g.call(140, 240, 96, 196, t("横置き蒸気発生器 ×4", "HORIZONTAL SG ×4"), "end");
    g.call(410, 280, 470, 250, t("1次冷却材ポンプ ×4", "MAIN COOLANT PUMP ×4"));
    g.vcyl(330, 176, 230, 8, { k: .3 }); g.path("M322 176 Q330 164 338 176", g.M, 1);
    g.call(336, 196, 470, 200, t("加圧器", "PRESSURIZER"));
    g.pipe("M380 234 V168 H460", STEAM, 3.4); g.pipe("M460 168 H500 V200 H520", STEAM, 3.4);
    g.pipe("M392 250 H460", FEED, 2.2); g.pipe("M460 250 H500 V270 H520", FEED, 2.2);
    tbHall(g, t, 500, 200, [[40, 16, "HP", 6, "dbl"], [44, 21, "LP", 5, "dbl"], [44, 21, "LP", 5, "dbl"], [44, 21, "LP", 5, "dbl"]], 56);
    g.dv(860, 82, "3200", "MWt", t("原子炉熱出力", "THERMAL"), 46);
    g.dv(860, 110, "1200", "MWe", t("電気出力", "OUTPUT"), 46);
    g.dv(560, 82, "16.2", "MPa", t("1次冷却材圧力", "RCS PRESS"), 40);
    g.dv(680, 82, "7.0", "MPa", t("主蒸気圧力", "MS PRESS"), 46);
    return g.html();
  }
  /* ---------- 10号機 GTHTR300(高温ガス炉 ガスタービン直接サイクル 原子炉建屋の断面) ----------
   * 参照: JAEA の GTHTR300 配置図(地下の原子炉建屋に原子炉圧力容器、横置きの連絡管で動力変換容器へつなぐ。
   * 動力変換容器の中に単軸の発電機・圧縮機・タービン、別の縦置き容器に再生熱交換器と前置冷却器) */
  function gthtr300(en) {
    var g = G("g10", en), t = g.t, i;
    g.title(t("原子炉建屋 断面(GTHTR300 ガスタービン直接サイクル)", "REACTOR BUILDING SECTION (GTHTR300 DIRECT CYCLE)"));
    g.rect(0, 150, 1000, 180, g.R, 0, 0, "none");
    g.ground(150);
    // 建屋(地上部と地下部)
    g.path("M40 316 V70 H960 V316 Z", g.C, 1.4);
    g.room(54, 300, 892, 224, 40);
    g.line("M58 86 H942", "#555", 1.5); g.box(60, 94, 876, 6, 26, "#e0b020", .7);
    // 原子炉圧力容器(右半分を切り開く)
    var X = 170;
    var rv = g.vcyl(X, 128, 290, 40, { k: .22, cut: true, t: 4 });
    g.path("M" + (X - 40) + " 128 Q" + (X - 40) + " 104 " + X + " 100 Q" + (X + 40) + " 104 " + (X + 40) + " 128 Z", g.M, 1);
    for (i = 0; i < 5; i++) g.rect(X - 12 + i * 6 - .9, 82, 1.8, 22, "#555", .3);
    // 黒鉛ブロックの環状炉心
    for (i = 0; i < 9; i++) { g.rect(X + 2, 160 + i * 12, 12, 11, "#3e4246", .3); g.rect(X + 14, 160 + i * 12, 14, 11, "#d06000", .3); g.rect(X + 28, 160 + i * 12, 6, 11, "#3e4246", .3); }
    g.vcutl(X, 128, 290, 40, 9, 2.6);
    g.call(X + 20, 200, 270, 112, t("環状炉心(黒鉛ブロック)", "ANNULAR CORE"));
    g.call(X + 6, 150, 270, 140, t("反射体制御棒", "REFLECTOR RODS"));
    g.call(X - 30, 260, 74, 322 - 4, t("原子炉圧力容器", "REACTOR PRESSURE VESSEL"), "start");
    // 連絡管
    g.hcyl(X + 40, 300, 250, 10, { f: g.MV, end: false });
    g.call(250, 244, 270, 322 - 4, t("連絡管(同軸)", "CROSS VESSEL"));
    // 動力変換容器(横置き): 発電機・圧縮機・タービン
    g.hcyl(300, 800, 250, 34, { f: g.M });
    g.path("M300 250 H800 V284 H300 Z", g.I, .6);
    g.line("M306 262 H794", "#333", 3);
    g.hcyl(320, 400, 262, 16, { f: g.MV }); g.itxt(360, 265, "G", "middle", 10, 700);
    for (i = 0; i < 20; i++) g.rect(430 + i * 9 - 1, 262 - (14 - i * .35), 2.4, (14 - i * .35) * 2, "#d8b060", .3);
    for (i = 0; i < 6; i++) g.rect(640 + i * 14 - 1.3, 262 - (12 + i * 1.4), 2.6, (12 + i * 1.4) * 2, "#c89040", .3);
    g.call(360, 248, 340, 180, t("発電機", "GENERATOR"), "end");
    g.call(520, 252, 520, 190, t("圧縮機 20段", "COMPRESSOR 20 STG"));
    g.call(680, 252, 690, 190, t("タービン 6段", "TURBINE 6 STG"));
    g.call(620, 284, 640, 322 - 4, t("動力変換容器 単軸 3600 rpm", "POWER CONVERSION VESSEL"));
    // 再生熱交換器・前置冷却器(縦置き)
    g.vcyl(860, 140, 290, 26, { k: .22, f: g.M });
    for (i = 0; i < 6; i++) g.line("M" + (848 + i * 5) + " 150 V200", "#d8b060", .5);
    for (i = 0; i < 6; i++) g.line("M" + (848 + i * 5) + " 220 V280", "#2a90c8", .6);
    g.pipe("M800 240 H834", "#d06000", 4); g.pipe("M834 270 H800", "#2060c0", 4);
    g.call(886, 176, 930, 40, t("再生熱交換器", "RECUPERATOR"), "end");
    g.call(886, 250, 930, 130, t("前置冷却器", "PRECOOLER"), "end");
    g.dv(420, 40, "600", "MWt", t("原子炉熱出力", "THERMAL"), 46);
    g.dv(540, 40, "275", "MWe", t("電気出力", "OUTPUT"), 46);
    g.dv(660, 40, "850", "℃", t("炉出口ヘリウム", "OUTLET He"), 40);
    g.dv(770, 40, "7.0", "MPa", t("ヘリウム圧力", "He PRESS"), 40);
    return g.html();
  }
  var B = { bn800: bn800, candu6: candu6, vver1200: vver1200, gthtr300: gthtr300, rbmk: typeof rbmk !== "undefined" ? rbmk : null, pwr: typeof pwr !== "undefined" ? pwr : null, bwr: typeof bwr !== "undefined" ? bwr : null, steam: typeof steam !== "undefined" ? steam : null, gtcc: typeof gtcc !== "undefined" ? gtcc : null, hydro: typeof hydro !== "undefined" ? hydro : null };
  window.PPSMenuGraphic = function (id, lang) { var f = B[id] || B.hydro || B.rbmk; return f(lang === "en"); };
})();
