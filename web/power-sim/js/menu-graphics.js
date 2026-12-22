/* メニュー画面の構造図(DCS グラフィック画面に載せる、設備の立体切断図)。
 * 2026-12-21 ユーザーの指示「誤り・つながっていない配管・浮いている物・立体のおかしさを直す。今のスタイルのまま作り直し」により全面描き直し。
 *
 * 描き方の決まり(守らないと立体がおかしくなる):
 *  - 座標は (x, y, z)。x = 右、y = 下、z = 奥。画面の位置は (x + z*OX, y + z*OY)。手前(z = 0)が切断面。
 *  - 建屋・容器・タービン・復水器は同じ切断面 z = 0 で切る。切り口はコンクリート = 斜線の模様、金属 = 赤茶。
 *  - 部屋の中の物は g.clip で部屋の開口の中だけに描く(壁や天井の切り口より手前に出さない)。
 *  - 配管は g.tube で、機器が返す接続口(g.port)から接続口へ引く。途中の枝はほかの配管の上から出す。
 *    端が接続口にも配管にも乗っていない時は、PPSMenuGraphic.check(id) が知らせる(tools/test_menu_graphics.js)。
 *  - 機器は床・架台・支持脚・吊り棒のどれかで支える(浮かせない)。
 *  - クレーンは craneX / craneZ / fuelBridge(走行レール・サドルと車輪・ガーダ・トロリ・ロープとフック・運転室)で描き、必ず名前の札を付ける
 *    (2026-12-21 ユーザーの指示「クレーンは説明がなく、見た目もリアルじゃない」)。桁だけの箱で描かない。復水器の描き方は今のまま変えない(同日の指示)。
 *  - 名前の札は g.call。札どうし・枠の外へのはみ出しも同じ試験で調べる。
 * 使い方: PPSMenuGraphic(id, lang) → <svg> の文字列 */
(function () {
  "use strict";
  var W = 1000, H = 330;
  var OX = 0.55, OY = -0.3;           // 奥行き 1 あたりの画面上のずれ(斜投影)
  var INK = "#000", LBL = "#0a1a5a", CUT = "#c03018";
  var STEAM = "#d81010", RHT = "#e0703a", XOV = "#d06a20", FEED = "#1050c0", COND = "#2a90c8", HOT = "#c03000", COLD = "#2060c0",
      AIR = "#2a90c8", FLUE = "#6a6660", OIL = "#a07000", NAH = "#d06000", NAC = "#b08040", CW = "#2a8a6a", IPB = "#aab4bc", YEL = "#e0b020", PC = "#6a5a3a";
  function f1(v) { return Math.round(v * 10) / 10; }
  function hx(c) { c = c.replace("#", ""); return [parseInt(c.substr(0, 2), 16), parseInt(c.substr(2, 2), 16), parseInt(c.substr(4, 2), 16)]; }
  function sh(c, k) { // k>0 明るく / k<0 暗く
    var a = hx(c).map(function (v) { v = k > 0 ? v + (255 - v) * k : v * (1 + k); return Math.max(0, Math.min(255, Math.round(v))); });
    return "#" + a.map(function (v) { return (v < 16 ? "0" : "") + v.toString(16); }).join("");
  }
  function tw(s, sz) { // 文字列の幅の見積もり(全角 1、大文字 0.7、小文字・数字 0.57)
    var n = 0; for (var i = 0; i < s.length; i++) { var c = s.charAt(i), k = s.charCodeAt(i); n += k > 255 ? 1 : c === " " || c === "." || c === "(" || c === ")" || c === "/" || c === "-" ? .36 : c === "M" || c === "W" ? .86 : c >= "A" && c <= "Z" ? .7 : .57; } return n * sz; }
  function range(n, f) { for (var i = 0; i < n; i++) f(i); }

  function G(pre, en) {
    var o = [], top = [], g = {}, P = pre, cz = 0, nclip = 0;
    g.en = en; g.pre = pre; g.ports = []; g.pipes = []; g.boxes = [];
    g.t = function (ja, e) { return en && e != null ? e : ja; };
    function lgH(id, st) { return '<linearGradient id="' + P + id + '" x1="0" y1="0" x2="1" y2="0">' + st + "</linearGradient>"; }
    function lgV(id, st) { return '<linearGradient id="' + P + id + '" x1="0" y1="0" x2="0" y2="1">' + st + "</linearGradient>"; }
    function stp(a) { return a.map(function (s) { return '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>'; }).join(""); }
    g.defs = "<defs>" +
      '<pattern id="' + P + 'c" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="#cbc5b4"/><path d="M0 7 L7 0" stroke="#8d8676" stroke-width=".7"/><circle cx="2" cy="2" r=".6" fill="#7a7464"/><circle cx="5" cy="5.5" r=".5" fill="#7a7464"/></pattern>' +
      '<pattern id="' + P + 'r" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#a99f88"/><path d="M0 12 L12 0 M-3 3 L3 -3 M9 15 L15 9" stroke="#857b66" stroke-width=".8"/><circle cx="3" cy="8" r="1" fill="#8e846e"/></pattern>' +
      '<pattern id="' + P + 'g" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#4e5257"/><path d="M0 0 H5 M0 0 V5" stroke="#383b3f" stroke-width=".6"/></pattern>' +
      '<pattern id="' + P + 'e" width="6" height="6" patternUnits="userSpaceOnUse"><rect width="6" height="6" fill="#d9cfa8"/><circle cx="1.5" cy="1.5" r=".7" fill="#a89c70"/><circle cx="4.5" cy="4" r=".6" fill="#a89c70"/></pattern>' +
      '<pattern id="' + P + 'tb" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#3c444c"/><circle cx="2" cy="2" r="1.15" fill="#c8a060"/></pattern>' +
      '<pattern id="' + P + 'lm" width="2.4" height="6" patternUnits="userSpaceOnUse"><rect width="2.4" height="6" fill="#8d969e"/><path d="M0 0 V6" stroke="#5a636b" stroke-width=".8"/></pattern>' +
      lgH("m", stp([[0, "#6a737c"], [.3, "#dfe4e8"], [.55, "#b9c1c8"], [1, "#5e676f"]])) +       // 金属(縦の円筒)
      lgV("mv", stp([[0, "#e6eaee"], [.35, "#c4cbd2"], [1, "#6c757e"]])) +                       // 金属(横の円筒)
      lgH("i", stp([[0, "#33393f"], [.35, "#6d767e"], [.65, "#7b858d"], [1, "#444b52"]])) +      // 縦の円筒の内面(奥半分)
      lgV("iv", stp([[0, "#33393f"], [.45, "#76808a"], [1, "#4a5158"]])) +                       // 横の円筒の内面
      lgH("cv", stp([[0, "#8f897b"], [.5, "#d9d4c7"], [1, "#8f897b"]])) +                       // コンクリートの円筒の内面
      lgV("w", stp([[0, "#9cc6ef"], [1, "#3f78b8"]])) +                                           // 水
      lgV("na", stp([[0, "#f0b850"], [1, "#c98a2a"]])) +                                         // ナトリウム
      lgH("cu", stp([[0, "#c87838"], [.4, "#f0b070"], [1, "#8a4a18"]])) +                       // 銅・巻線
      lgV("gr", stp([[0, "#d8dde2"], [1, "#a8b0b8"]])) +                                         // 壁の奥
      lgV("sky", stp([[0, "#c9d3dc"], [1, "#e6eaee"]])) +
      '<radialGradient id="' + P + 'f"><stop offset="0" stop-color="#fff6b0"/><stop offset=".45" stop-color="#ffb020"/><stop offset="1" stop-color="#d84000" stop-opacity="0"/></radialGradient>' +
      "</defs>";
    ["c:C", "r:R", "g:GR", "e:E", "m:M", "mv:MV", "i:I", "iv:IV", "w:WT", "na:NA", "cu:CU", "gr:WALL", "f:FL", "sky:SKY", "cv:CV", "tb:TB", "lm:LM"].forEach(function (s) { s = s.split(":"); g[s[1]] = "url(#" + P + s[0] + ")"; });
    // ---- 基本の図形 ----
    function at(f, s, w) { return ' fill="' + (f || "none") + '" stroke="' + (s === undefined ? "#000" : s || "none") + '" stroke-width="' + (w == null ? 1 : w) + '"'; }
    function pd(pts, open) { return "M" + pts.map(function (p) { return f1(p[0]) + " " + f1(p[1]); }).join(" L") + (open ? "" : " Z"); }
    g.raw = function (s) { o.push(s); };
    g.path = function (d, f, w, s) { o.push('<path d="' + d + '"' + at(f, s, w) + ' stroke-linejoin="round"/>'); };
    g.poly = function (pts, f, w, s) { o.push('<path d="' + pd(pts) + '"' + at(f, s, w) + ' stroke-linejoin="round"/>'); };
    g.rect = function (x, y, w, h, f, sw, rx, s) { o.push('<rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(w) + '" height="' + f1(h) + '"' + (rx ? ' rx="' + rx + '"' : "") + at(f, s, sw) + "/>"); };
    g.ell = function (cx, cy, rx, ry, f, w, s) { o.push('<ellipse cx="' + f1(cx) + '" cy="' + f1(cy) + '" rx="' + f1(rx) + '" ry="' + f1(ry) + '"' + at(f, s, w) + "/>"); };
    g.line = function (d, c, w, dash) { o.push('<path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' + (dash ? ' stroke-dasharray="' + dash + '"' : "") + "/>"); };
    // 切断した板(金属)の線: 黒い縁 + 赤茶
    g.cline = function (d, w) { o.push('<path d="' + d + '" fill="none" stroke="#000" stroke-width="' + f1(w + 1) + '" stroke-linejoin="round"/><path d="' + d + '" fill="none" stroke="' + CUT + '" stroke-width="' + w + '" stroke-linejoin="round"/>'); };
    // 奥行き z の面に描く
    g.at = function (z, fn) { o.push('<g transform="translate(' + f1(z * OX) + " " + f1(z * OY) + ')">'); cz += z; fn(); cz -= z; o.push("</g>"); };
    g.j = function (x, y, z) { g.ports.push(Object.assign([x, y, z || 0], { n: "joint" })); return [x, y, z || 0]; };   // 描く順番の都合で 2 本に分けた配管のつなぎ目(フランジなし)
    g.clip = function (x, y, w, h, fn) { g.clipd("M" + x + " " + y + " h" + w + " v" + h + " h" + (-w) + " Z", fn); };
    g.clipd = function (d, fn) { var id = P + "k" + (nclip++); o.push('<clipPath id="' + id + '"><path d="' + d + '"/></clipPath><g clip-path="url(#' + id + ')">'); fn(); o.push("</g>"); };
    g.port = function (n, x, y, dz) { var p = [x, y, cz + (dz || 0)]; p.n = n; g.ports.push(p); return p; };
    // ---- 立体の部品 ----
    // 直方体。x,yb = 手前左下、w,h、d = 奥行き
    g.box = function (x, yb, w, h, d, f, sw) {
      var dx = d * OX, dy = d * OY;
      g.poly([[x, yb - h], [x + dx, yb - h + dy], [x + w + dx, yb - h + dy], [x + w, yb - h]], sh(f, .35), sw);
      g.poly([[x + w, yb], [x + w, yb - h], [x + w + dx, yb - h + dy], [x + w + dx, yb + dy]], sh(f, -.22), sw);
      g.rect(x, yb - h, w, h, f, sw);
    };
    // 断面(凸の多角形、時計回り)を奥へ押し出した立体。向きに合わせて面の明るさを変える
    g.extr = function (pts, d, col, face, sw) {
      var dx = d * OX, dy = d * OY, n = pts.length, i;
      for (i = 0; i < n; i++) {
        var a = pts[i], b = pts[(i + 1) % n], nx = b[1] - a[1], ny = -(b[0] - a[0]), L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L;
        if (nx * dx + ny * dy <= 0.01) continue;                      // 見えない面(手前から見て裏)
        var k = -ny * .45 - nx * .25;
        g.poly([a, b, [b[0] + dx, b[1] + dy], [a[0] + dx, a[1] + dy]], sh(col, k), sw == null ? .4 : sw, "#333");
      }
      g.poly(pts, face || col, sw == null ? .9 : sw);
    };
    // 部屋(前の壁を取り払う): 奥の壁・床・左の壁
    g.room = function (x, yb, w, h, d, back, floor, side) {
      var dx = d * OX, dy = d * OY;
      g.poly([[x + dx, yb - h], [x + w, yb - h], [x + w, yb + dy], [x + dx, yb + dy]], back || g.WALL, .5);
      g.poly([[x, yb], [x + dx, yb + dy], [x + w, yb + dy], [x + w, yb]], floor || "#a9a597", .5);
      g.poly([[x, yb - h], [x + dx, yb - h], [x + dx, yb + dy], [x, yb]], side || "#bdb8aa", .5);
      g.rect(x, yb - h, w, h, "none", 1.2);
      return { x0: x, x1: x + w, y0: yb - h, y1: yb, d: d };
    };
    // 奥の壁の柱型(部屋の奥行きが分かるように)
    g.pilasters = function (r, step, col) {
      g.clip(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0, function () { g.at(r.d, function () {
        for (var x = r.x0 + step; x < r.x1; x += step) g.rect(x - 3, r.y0 - 30, 6, r.y1 - r.y0 + 30, col || "#c3cad0", .3, 0, "#8a929a");
      }); });
    };
    // 切断面(コンクリートの断面: 斜線の札)
    g.cut = function (x, y, w, h) { g.rect(x, y, w, h, g.C, .9); };
    g.cutp = function (pts) { g.poly(pts, g.C, .9); };
    // 床・壁の貫通部
    g.hole = function (x, y, w, h) { g.rect(x, y, w, h, "#5a5e62", .5); };
    // 縦の円筒(外から見た形)。y0 = 上端、y1 = 下端
    g.vcyl = function (cx, y0, y1, r, opt) {
      opt = opt || {}; var ry = r * (opt.k || .28), f = opt.f || g.M;
      g.path("M" + f1(cx - r) + " " + f1(y0) + " V" + f1(y1) + " A" + f1(r) + " " + f1(ry) + " 0 0 0 " + f1(cx + r) + " " + f1(y1) + " V" + f1(y0) + " Z", f, opt.w || .9);
      g.ell(cx, y0, r, ry, opt.top || "#d3d9de", opt.w || .9);
    };
    // 横の円筒(軸が左右)。右端に楕円のふた、左端は丸み
    g.hcyl = function (x0, x1, cy, r, opt) {
      opt = opt || {}; var rx = r * (opt.k || .32), hd = opt.head;
      if (hd) { // 両端が鏡板(タンク・熱交換器)
        g.path("M" + f1(x0) + " " + f1(cy - r) + " H" + f1(x1) + " A" + f1(hd) + " " + f1(r) + " 0 0 1 " + f1(x1) + " " + f1(cy + r) + " H" + f1(x0) + " A" + f1(hd) + " " + f1(r) + " 0 0 1 " + f1(x0) + " " + f1(cy - r) + " Z", opt.f || g.MV, opt.w || .9);
        g.line("M" + f1(x0) + " " + f1(cy - r) + " A" + f1(rx * .5) + " " + f1(r) + " 0 0 0 " + f1(x0) + " " + f1(cy + r) + " M" + f1(x1) + " " + f1(cy - r) + " A" + f1(rx * .5) + " " + f1(r) + " 0 0 0 " + f1(x1) + " " + f1(cy + r), "#5a636b", .5);
        return;
      }
      g.path("M" + f1(x0) + " " + f1(cy - r) + " H" + f1(x1) + " A" + f1(rx) + " " + f1(r) + " 0 0 1 " + f1(x1) + " " + f1(cy + r) + " H" + f1(x0) + " A" + f1(rx) + " " + f1(r) + " 0 0 1 " + f1(x0) + " " + f1(cy - r) + " Z", opt.f || g.MV, opt.w || .9);
      g.ell(x1, cy, rx, r, opt.endf || "#c7ced4", opt.w || .9);
    };
    // 奥行き方向の円筒(手前に円の端面、奥へ延びる)
    g.dcyl = function (cx, cy, r, d, opt) {
      opt = opt || {}; var dx = d * OX, dy = d * OY, L = Math.hypot(dx, dy), ux = -dy / L * r, uy = dx / L * r;
      var id = P + "d" + (nclip++);
      o.push('<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + f1(cx - ux) + '" y1="' + f1(cy - uy) + '" x2="' + f1(cx + ux) + '" y2="' + f1(cy + uy) + '">' + stp(opt.g || [[0, "#eef1f4"], [.35, "#c4cbd2"], [1, "#656e77"]]) + "</linearGradient>");
      g.path("M" + f1(cx - ux) + " " + f1(cy - uy) + " l" + f1(dx) + " " + f1(dy) + " A" + r + " " + r + " 0 0 1 " + f1(cx + ux + dx) + " " + f1(cy + uy + dy) + " l" + f1(-dx) + " " + f1(-dy) + " Z", "url(#" + id + ")", opt.w || .9);
      g.ell(cx, cy, r, r, opt.end || "#cdd4da", opt.w || .9);
    };
    // 回転体(縦軸)。prof = [[半径, y]…](上から下)。sec = 肉厚 → 中心の面で切った断面、なければ外観
    g.dome = function (r, y, h, up) { var a = [], n = 10; for (var i = 0; i <= n; i++) { var q = i / n * Math.PI / 2; a.push(up ? [r * Math.sin(q), y - h * Math.cos(q)] : [r * Math.cos(q), y + h * Math.sin(q)]); } return a; };
    g.revol = function (cx, prof, opt) {
      opt = opt || {};
      function mir(p) { return p.map(function (q) { return [cx - q[0], q[1]]; }).concat(p.slice().reverse().map(function (q) { return [cx + q[0], q[1]]; })); }
      if (!opt.sec) { g.poly(mir(prof), opt.f || g.M, opt.w || .9); return; }
      var t = opt.sec, n = prof.length, inn = prof.map(function (q, i) {
        var a = prof[Math.max(0, i - 1)], b = prof[Math.min(n - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], L = Math.hypot(tx, ty) || 1;
        // 進む向き(上 → 下、右半分)の左側 = 内側
        return [Math.max(0, q[0] - ty / L * t), q[1] + tx / L * t];
      });
      g.poly(mir(prof), CUT, opt.w || .8);
      g.poly(mir(inn), opt.f || g.I, .5);
      return inn;
    };
    // ---- 配管 ----
    // pts = [[x, y, z] または接続口…]。角は丸める。端が接続口ならフランジを描く
    g.tube = function (pts, c, w, opt) {
      opt = opt || {};
      var q = pts.map(function (p) { return [p[0] + ((p[2] || 0) - cz) * OX, p[1] + ((p[2] || 0) - cz) * OY]; }), R = opt.r == null ? w * 1.2 + 2 : opt.r, d = "M" + f1(q[0][0]) + " " + f1(q[0][1]), i, n = q.length;
      for (i = 1; i < n - 1; i++) {
        var a = q[i - 1], b = q[i], e = q[i + 1], l1 = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, l2 = Math.hypot(e[0] - b[0], e[1] - b[1]) || 1, r = Math.min(R, l1 / 2, l2 / 2);
        d += " L" + f1(b[0] + (a[0] - b[0]) / l1 * r) + " " + f1(b[1] + (a[1] - b[1]) / l1 * r) + " Q" + f1(b[0]) + " " + f1(b[1]) + " " + f1(b[0] + (e[0] - b[0]) / l2 * r) + " " + f1(b[1] + (e[1] - b[1]) / l2 * r);
      }
      d += " L" + f1(q[n - 1][0]) + " " + f1(q[n - 1][1]);
      o.push('<path d="' + d + '" fill="none" stroke="#1a1a1a" stroke-width="' + f1(w + 1.4) + '"/><path d="' + d + '" fill="none" stroke="' + c + '" stroke-width="' + w + '"/>' +
        (w >= 2.4 ? '<path d="' + d + '" fill="none" stroke="' + sh(c, .55) + '" stroke-width="' + f1(w * .28) + '" transform="translate(' + f1(-w * .16) + " " + f1(-w * .2) + ')"/>' : ""));
      function flange(k, m) {
        if (!pts[k].n || opt.nofl) return;
        var x = q[k][0], y = q[k][1], L = Math.hypot(q[m][0] - x, q[m][1] - y) || 1, ux = (q[m][0] - x) / L, uy = (q[m][1] - y) / L, h = w / 2 + 1.5, l = Math.min(2.2, w * .5 + .6);
        g.poly([[x - uy * h, y + ux * h], [x - uy * h + ux * l, y + ux * h + uy * l], [x + uy * h + ux * l, y - ux * h + uy * l], [x + uy * h, y - ux * h]], "#5c656d", .5);
      }
      flange(0, 1); flange(n - 1, n - 2);
      g.pipes.push({ p: pts.map(function (p) { return [p[0], p[1], p[2] || 0]; }), w: w, a: !!pts[0].n || opt.a, b: !!pts[n - 1].n || opt.b, n: opt.n || "" });
    };
    // 弁: 胴 + 駆動部(縦)。(x, y) = 管の中心
    g.valve = function (x, y, s, c, vert) {
      s = s || 1;
      if (vert) { g.poly([[x - 3 * s, y - 4 * s], [x + 3 * s, y - 4 * s], [x - 3 * s, y + 4 * s], [x + 3 * s, y + 4 * s]], "#b9c1c8", .7); g.line("M" + x + " " + y + " H" + (x + 6 * s), "#333", 1.2 * s); g.rect(x + 5 * s, y - 2.6 * s, 5 * s, 5.2 * s, c || "#e04020", .6, .8); return; }
      g.poly([[x - 4 * s, y - 3 * s], [x - 4 * s, y + 3 * s], [x + 4 * s, y - 3 * s], [x + 4 * s, y + 3 * s]], "#b9c1c8", .7);
      g.line("M" + x + " " + y + " V" + (y - 6 * s), "#333", 1.2 * s); g.rect(x - 2.6 * s, y - 10 * s, 5.2 * s, 5 * s, c || "#e04020", .6, .8);
    };
    // ---- 文字・札 ----
    g.txt = function (x, y, s, a, sz, wgt, col) {
      top.push('<text x="' + f1(x) + '" y="' + f1(y) + '" font-size="' + (sz || 9.5) + '"' + (a ? ' text-anchor="' + a + '"' : "") + (wgt ? ' font-weight="' + wgt + '"' : "") + ' fill="' + (col || INK) + '">' + s + "</text>");
    };
    g.itxt = function (x, y, s, a, sz, wgt, col) { // 図の中に描く文字(機器の銘板など)
      o.push('<text x="' + f1(x) + '" y="' + f1(y) + '" font-size="' + (sz || 8) + '"' + (a ? ' text-anchor="' + a + '"' : "") + (wgt ? ' font-weight="' + wgt + '"' : "") + ' fill="' + (col || INK) + '">' + s + "</text>");
    };
    // 管の名前(管の色の太字)
    g.pname = function (x, y, s, c, a) { var w = tw(s, 8.5); g.boxes.push([a === "end" ? x - w : a === "middle" ? x - w / 2 : x, y - 8, w, 10, s]); g.txt(x, y, s, a, 8.5, 700, c); };
    // 引き出し線と名前札(白地)。(x, y) = 指す所、(tx, ty) = 札の左端(a = "end" なら右端)と高さの中心。線は指す所に近い縁から出す
    g.call = function (x, y, tx, ty, s, a) {
      var w = tw(s, 9) + 7, bx = a === "end" ? tx - w : a === "middle" ? tx - w / 2 : tx, dx = x < bx ? bx - x : x > bx + w ? x - bx - w : 0, dy = Math.abs(y - ty), lx, ly;
      if (dx > 0 && dy < dx * 1.5 + 8) { lx = x < bx ? bx : bx + w; ly = ty; } else { lx = Math.max(bx + 5, Math.min(bx + w - 5, x)); ly = ty + (y > ty ? 6.5 : -6.5); }
      top.push('<path d="M' + f1(x) + " " + f1(y) + " L" + f1(lx) + " " + f1(ly) + '" fill="none" stroke="' + LBL + '" stroke-width=".9"/><circle cx="' + f1(x) + '" cy="' + f1(y) + '" r="1.8" fill="' + LBL + '" stroke="#fff" stroke-width=".6"/>' +
        '<rect x="' + f1(bx) + '" y="' + f1(ty - 6.5) + '" width="' + f1(w) + '" height="13" fill="#fff" fill-opacity=".92" stroke="' + LBL + '" stroke-width=".6"/>');
      g.boxes.push([bx, ty - 6.5, w, 13, s]);
      g.txt(bx + 3.5, ty + 3.4, s, null, 9, null, LBL);
    };
    // 札を横 1 列に並べる(指す所の真上・真下に近く、重ならないように詰める)。list = [[x, y, 文]…](左から)
    g.row = function (ty, x0, x1, list, gap) {
      gap = gap == null ? 5 : gap; var w = list.map(function (d) { return tw(d[2], 9) + 7; }), L = [], p = x0, i;
      list.forEach(function (d, k) { L[k] = Math.max(p, d[0] - w[k] / 2 + (d[3] || 0)); p = L[k] + w[k] + gap; });
      for (i = list.length - 1, p = x1; i >= 0; i--) { L[i] = Math.min(L[i], p - w[i]); p = L[i] - gap; }
      list.forEach(function (d, k) { g.call(d[0], d[1], L[k], ty, d[2]); });
    };
    // 札を縦 1 列に並べる
    g.col = function (tx, y0, step, list, a) { list.forEach(function (d, k) { g.call(d[0], d[1], tx, y0 + k * step, d[2], a); }); };
    g.dim = function (x, y1, y2, s, side) {
      top.push('<path d="M' + x + " " + y1 + " V" + y2 + " M" + (x - 4) + " " + y1 + " H" + (x + 4) + " M" + (x - 4) + " " + y2 + " H" + (x + 4) + '" stroke="#222" stroke-width=".8" fill="none"/>');
      var w = tw(s, 8.5) + 4, bx = side === "l" ? x - 5 - w : x + 5, y = (y1 + y2) / 2;
      top.push('<rect x="' + f1(bx) + '" y="' + f1(y - 6) + '" width="' + f1(w) + '" height="11" fill="#fff" fill-opacity=".85"/>'); g.boxes.push([bx, y - 6, w, 11, s]);
      g.txt(bx + 2, y + 3, s, null, 8.5, null, "#222");
    };
    g.dv = function (x, y, v, u, lbl, w) {
      w = w || 46;
      if (lbl) top.push('<rect x="' + (x - 1) + '" y="' + (y - 11) + '" width="' + f1(tw(lbl, 8.5) + 3) + '" height="10" fill="#b4bcc4"/><text x="' + x + '" y="' + (y - 2) + '" font-size="8.5" fill="#000">' + lbl + "</text>");
      top.push('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="13" fill="#000" stroke="#6a747e" stroke-width="1"/>' +
        '<text x="' + (x + w - 3) + '" y="' + (y + 10.5) + '" font-size="10.5" text-anchor="end" fill="#00ffff" font-family="MS Gothic,Osaka-Mono,Consolas,monospace">' + v + "</text>" +
        (u ? '<rect x="' + (x + w + 1) + '" y="' + (y + 2) + '" width="' + f1(tw(u, 8.5) + 3) + '" height="10" fill="#b4bcc4"/><text x="' + (x + w + 2) + '" y="' + (y + 10.5) + '" font-size="8.5" fill="#000">' + u + "</text>" : ""));
      g.boxes.push([x, y - 11, Math.max(w + (u ? tw(u, 8.5) + 4 : 0), lbl ? tw(lbl, 8.5) + 2 : 0), 24, lbl || v]);
    };
    // 右上に数値の窓を等間隔で並べる
    g.dvs = function (x, y, step, list) { list.forEach(function (d, i) { g.dv(x + i * step, y, d[1], d[2], d[0]); }); };
    g.title = function (s) { var w = tw(s, 10.5) + 12; top.push('<rect x="4" y="4" width="' + f1(w) + '" height="16" fill="#e8ecf0" stroke="#0a246a" stroke-width=".8"/>'); g.boxes.push([4, 4, w, 16, s]); g.txt(10, 16, s, null, 10.5, 700, "#0a246a"); };
    g.ground = function (y) { g.rect(0, y, W, H - y, g.R, 0, 0, "none"); g.line("M0 " + y + " H" + W, "#000", 1.2); };
    g.html = function () {
      return '<svg viewBox="0 0 ' + W + " " + H + '" class="sch-svg" aria-hidden="true" font-family="Meiryo UI,MS UI Gothic,Hiragino Kaku Gothic ProN,Noto Sans CJK JP,sans-serif">' + g.defs + o.join("") + top.join("") + "</svg>";
    };
    return g;
  }

  // ================================================================ 共通の機器
  // 床に立てる鞍形の支持脚(横置きの熱交換器・タンク)
  function saddles(g, xs, y0, y1, w) { xs.forEach(function (x) { g.poly([[x - (w || 5) / 2, y0], [x + (w || 5) / 2, y0], [x + (w || 5) / 2 + 1, y1], [x - (w || 5) / 2 - 1, y1]], "#7a848e", .6); }); }
  // 横置き熱交換器(給水加熱器)。胴の一部を開いて管を見せる。l/r = 左右の端、t/b = 上下
  function heater(g, name, x, y, w, r, floorY, col) {
    if (floorY) saddles(g, [x + w * .25, x + w * .78], y + r - 1, floorY, 4);
    g.hcyl(x, x + w, y, r, { head: r * .7 });
    g.rect(x + w * .2, y - r * .5, w * .62, r, "#3c444c", .5);
    range(3, function (i) { g.line("M" + f1(x + w * .22) + " " + f1(y - r * .28 + i * r * .28) + " H" + f1(x + w * .8), col || "#d8b060", .7); });
    g.line("M" + f1(x + w * .13) + " " + (y - r) + " V" + (y + r), "#333", 1);
    return { l: g.port(name + ".l", x - r * .7, y), r: g.port(name + ".r", x + w + r * .7, y), t: g.port(name + ".t", x + w * .5, y - r), b: g.port(name + ".b", x + w * .5, y + r),
      tl: g.port(name + ".tl", x + w * .06, y - r), bl: g.port(name + ".bl", x + w * .06, y + r), tr: g.port(name + ".tr", x + w * .9, y - r), br: g.port(name + ".br", x + w * .9, y + r) };
  }
  // 横形ポンプ + 電動機(共通の台板の上)。dir = 1: ポンプが左、-1: 右
  function hpump(g, name, x, yb, s, dir) {
    s = s || 1; dir = dir || 1; var w = 40 * s;
    g.rect(x, yb - 3 * s, w, 3 * s, "#6a737c", .6);
    var px = dir > 0 ? x + 9 * s : x + w - 9 * s, mx = dir > 0 ? x + 19 * s : x + 2 * s, cy = yb - 10 * s;
    g.rect(Math.min(px, mx + 8 * s), cy - 1 * s, Math.abs(mx + 8 * s - px), 2 * s, "#333", .4);
    g.hcyl(mx, mx + 18 * s, cy, 6 * s, { f: "url(#" + g.pre + "mv)" }); range(4, function (i) { g.line("M" + f1(mx + (3 + i * 4) * s) + " " + f1(cy - 5.4 * s) + " V" + f1(cy + 5.4 * s), "#59626a", .5); });
    g.rect(mx + 1 * s, cy + 5 * s, 15 * s, 3 * s, "#59626a", .4);
    g.ell(px, cy, 6.5 * s, 6.5 * s, g.M, .9); g.ell(px, cy, 2.4 * s, 2.4 * s, "#59626a", .5); g.rect(px - 4 * s, cy + 5 * s, 8 * s, 3 * s, "#59626a", .4);
    g.rect(px - 2 * s, cy - 9 * s, 4 * s, 3.4 * s, "#8d969e", .6);
    return { s: g.port(name + ".s", px - dir * 6.5 * s, cy), d: g.port(name + ".d", px, cy - 9 * s) };
  }
  // 縦形ポンプ + 電動機(復水ポンプ・主循環ポンプ・再循環ポンプ・一次冷却材ポンプ)。
  // 吸込 = 下(sb)または横(sl/sr)、吐出 = 横(l/r)
  function vpump(g, name, cx, yb, s, hm) {
    s = s || 1; hm = (hm || 20) * s;
    g.revol(cx, [[4 * s, yb - 15 * s], [9 * s, yb - 12 * s], [9 * s, yb - 5 * s], [4 * s, yb]], { w: .9 });
    g.rect(cx - 3.4 * s, yb - 22 * s, 6.8 * s, 7 * s, "#7a848e", .6);
    g.line("M" + f1(cx - 5.5 * s) + " " + f1(yb - 15 * s) + " V" + f1(yb - 22 * s) + " M" + f1(cx + 5.5 * s) + " " + f1(yb - 15 * s) + " V" + f1(yb - 22 * s), "#4a525a", 1);
    g.vcyl(cx, yb - 22 * s - hm, yb - 22 * s, 7 * s, { k: .26, top: "#9aa4ac" });
    range(5, function (i) { g.line("M" + f1(cx - 7 * s) + " " + f1(yb - 22 * s - hm * (.85 - i * .17)) + " q" + f1(7 * s) + " " + f1(3 * s) + " " + f1(14 * s) + " 0", "#4a525a", .5); });
    return { b: g.port(name + ".b", cx, yb), l: g.port(name + ".l", cx - 9 * s, yb - 8.5 * s), r: g.port(name + ".r", cx + 9 * s, yb - 8.5 * s), top: yb - 22 * s - hm };
  }
  // 脱気器: 貯水タンク(横置き)+ 上の加熱脱気部
  function deaerator(g, name, x, y, w, r, floorY) {
    saddles(g, [x + w * .2, x + w * .8], y + r - 1, floorY, 5);
    g.hcyl(x + w * .22, x + w * .72, y - r - 4, r * .55, { head: r * .4 });
    g.hcyl(x, x + w, y, r, { head: r * .7 });
    g.rect(x + w * .38, y - r - 1, w * .2, 2.4, "#7a848e", .5);
    return { t: g.port(name + ".t", x + w * .4, y - r - 4 - r * .55), l: g.port(name + ".l", x - r * .7, y), r: g.port(name + ".r", x + w + r * .7, y), b: g.port(name + ".b", x + w * .5, y + r), top: g.port(name + ".top", x + w * .72 + r * .4, y - r - 4) };
  }
  // 天井クレーン(桁が奥行き方向に渡る。走行レールは奥の壁)。r = 部屋
  // 変圧器(屋外)。lv = 発電機側、hv = 送電側のブッシング
  function trafo(g, name, x, yb, s, noline) {
    s = s || 1;
    g.box(x - 2 * s, yb, 38 * s, 3 * s, 18 * s, "#a9a597", .6);
    g.at(3 * s, function () {
      g.box(x + 2 * s, yb - 3 * s, 30 * s, 24 * s, 12 * s, "#9aa4ae", .8);
      range(6, function (i) { g.rect(x + (4 + i * 4.6) * s, yb - 24 * s, 3 * s, 18 * s, "#7e8890", .4); });
      g.at(4 * s, function () { g.hcyl(x + 6 * s, x + 24 * s, yb - 37 * s, 3.4 * s, { k: .4 }); g.line("M" + (x + 10 * s) + " " + (yb - 34 * s) + " V" + (yb - 28 * s) + " M" + (x + 21 * s) + " " + (yb - 34 * s) + " V" + (yb - 28 * s), "#59626a", 1); });
      g.poly([[x + 27 * s, yb - 28 * s], [x + 30 * s, yb - 28 * s], [x + 29.4 * s, yb - 48 * s], [x + 27.6 * s, yb - 48 * s]], "#a8603a", .6);
      range(5, function (i) { g.line("M" + f1(x + 26.6 * s) + " " + f1(yb - (31 + i * 3.6) * s) + " h" + f1(3.8 * s), "#5a2a14", .8); });
    });
    if (!noline) { var lx = x + 28.5 * s + 3 * s * OX, ly = yb - 48 * s + 3 * s * OY; g.line("M" + f1(lx) + " " + f1(ly) + " Q" + f1((lx + W) / 2) + " " + f1(ly + 3) + " " + W + " " + f1(ly - 7), "#222", 1); }
    return { lv: g.port(name + ".lv", x + 2 * s, yb - 21 * s, 3 * s), hv: g.port(name + ".hv", x + 28.5 * s, yb - 48 * s, 3 * s) };
  }

  // ---- 蒸気タービン・発電機(軸を含む面で切った縦断面) ----
  // 軸心 y、床 F。kind: HP / IP(高圧・中圧。下に排気)・LP(下は復水器へ開く)・GEN・EXC
  var RHP = 16, RLP = 26;
  function blades(g, x, y, w, h0, h1, n, hub) { // x から w の向きへ、翼の長さ h0 → h1
    range(n, function (i) {
      var u = n > 1 ? i / (n - 1) : 0, bx = x + w * (i + .5) / n, h = h0 + (h1 - h0) * u, bw = Math.min(2.2, Math.abs(w) / n * .38);
      g.rect(bx - bw - .2, y - hub - h - .4, bw, h, "#aeb7bf", .25); g.rect(bx - bw - .2, y + hub + .4, bw, h, "#aeb7bf", .25);   // 静翼
      g.rect(bx + .2, y - hub - h, bw, h, "#d8a84c", .25); g.rect(bx + .2, y + hub, bw, h, "#d8a84c", .25);                      // 動翼
    });
  }
  function cylHP(g, name, x, w, y, R, single) {
    var c = x + w / 2, s = 5;
    g.path("M" + x + " " + (y - R * .5) + " L" + (x + s) + " " + (y - R) + " H" + (x + w - s) + " L" + (x + w) + " " + (y - R * .5) + " V" + (y + R * .5) + " L" + (x + w - s) + " " + (y + R) + " H" + (x + s) + " L" + x + " " + (y + R * .5) + " Z", CUT, .9);
    var i = 2.6; g.path("M" + (x + i) + " " + (y - R * .45) + " L" + (x + s + 1) + " " + (y - R + i) + " H" + (x + w - s - 1) + " L" + (x + w - i) + " " + (y - R * .45) + " V" + (y + R * .45) + " L" + (x + w - s - 1) + " " + (y + R - i) + " H" + (x + s + 1) + " L" + (x + i) + " " + (y + R * .45) + " Z", g.IV, .5);
    if (single > 0) blades(g, x + 7, y, w - 12, R * .22, R * .5, 7, 4); else if (single < 0) blades(g, x + w - 7, y, -(w - 12), R * .22, R * .5, 7, 4);
    else { blades(g, c + 3, y, w / 2 - 7, R * .22, R * .5, 4, 4); blades(g, c - 3, y, -(w / 2 - 7), R * .22, R * .5, 4, 4); }
    g.rect(x + 3, y - 4, w - 6, 8, g.MV, .5);
    var ix = single > 0 ? x + 9 : single < 0 ? x + w - 9 : c;
    if (name !== "hpip") g.rect(ix - 2.4, y - R - 2, 4.8, 5, "#8d969e", .6);
    return { i: g.port(name + ".in", ix, y - R - 2), e1: g.port(name + ".ex1", x + s + 3, y + R), e2: g.port(name + ".ex2", x + w - s - 3, y + R), et: g.port(name + ".et", single > 0 ? x + w - s - 3 : x + s + 3, y - R) };
  }
  function cylLP(g, name, x, w, y, bot) { // bot = 復水器の首とつながる高さ
    var R = RLP, c = x + w / 2, t = 1.8;
    function hood(k) { return "M" + (x + k) + " " + bot + " V" + (y - 10) + " Q" + (x + k) + " " + (y - R + k) + " " + (x + 12) + " " + (y - R + k) + " H" + (x + w - 12) + " Q" + (x + w - k) + " " + (y - R + k) + " " + (x + w - k) + " " + (y - 10) + " V" + bot; }
    g.path(hood(0) + " Z", CUT, .9); g.path(hood(t) + " Z", g.IV, .4);
    // 内部車室(排気は両端から下へ)
    [-1, 1].forEach(function (d) {
      g.cline("M" + (c + d * 3.4) + " " + (y - R + 1) + " V" + (y - 14) + " L" + (c + d * (w / 2 - 12)) + " " + (y - 20) + " q" + (d * 4) + " -1 " + (d * 6) + " -3", 1.1);
      g.cline("M" + c + " " + (y + 13) + " L" + (c + d * (w / 2 - 12)) + " " + (y + 20) + " q" + (d * 4) + " 1 " + (d * 6) + " 4", 1.1);
      blades(g, c + d * 4, y, d * (w / 2 - 16), 6, 14, 5, 5);
    });
    g.rect(x + 2, y - 2.6, w - 4, 5.2, g.MV, .5); g.rect(c - w / 2 + 11, y - 5, w - 22, 10, g.MV, .5);
    g.rect(c - 3.4, y - R - 2.4, 6.8, 3.4, "#8d969e", .6);
    return { i: g.port(name + ".in", c, y - R - 2.4) };
  }
  function condenserSec(g, name, x, w, y0, y1, base) { // y0 = 首の上端(タービン側)、y1 = 胴の下端、base = 床
    var sx = x - 2, sw = w + 4, ys = y0 + 13, t = 1.8;
    [sx + 5, sx + sw - 11].forEach(function (fx) { g.rect(fx, y1 - 1, 6, base - y1 + 1, "#6a737c", .6); });
    function shp(k) { return "M" + (x + k) + " " + y0 + " L" + (sx + k) + " " + ys + " V" + (y1 - k) + " H" + (sx + sw - k) + " V" + ys + " L" + (x + w - k) + " " + y0; }
    g.path(shp(0) + " Z", CUT, .9); g.path(shp(t) + " Z", "#3c444c", .4);
    g.path("M" + (x + t) + " " + y0 + " L" + (sx + t) + " " + ys + " H" + (sx + sw - t) + " L" + (x + w - t) + " " + y0 + " Z", g.IV, 0, "none");
    g.ell(x + w * .5, y0 + 9, 4.6, 4.6, "#9aa4ae", .7); g.ell(x + w * .5, y0 + 9, 2.6, 2.6, g.TB, .3);      // 首に置いた低圧給水加熱器
    var bh = y1 - ys - 17;
    [0, 1].forEach(function (k) { g.rect(sx + 5 + k * (sw / 2 - 2), ys + 5, sw / 2 - 8, bh, g.TB, .6, 2); });                                        // 冷却管群(軸に直角 = 断面は丸)
    g.rect(sx + t, y1 - 8, sw - t * 2, 8 - t, g.WT, 0, 0, "none"); g.line("M" + (sx + t) + " " + (y1 - 8) + " H" + (sx + sw - t), "#e4f0fc", .7);
    return { b: g.port(name + ".hw", x + w / 2, y1) };
  }
  function genSec(g, name, x, w, y, F, r) {
    r = r || 19;
    g.rect(x + 4, y + r - 2, w - 8, F - y - r + 2, "#b8b2a2", .7);                                          // 台
    g.rect(x, y - r, w, r * 2, CUT, .9, 3); g.rect(x + 1.8, y - r + 1.8, w - 3.6, r * 2 - 3.6, g.IV, .4, 2);
    [[-1], [1]].forEach(function (s) { var yy = s[0] < 0 ? y - r + 3 : y + 8;
      g.rect(x + 11, yy, w - 22, r - 11, g.LM, .5);                                                          // 固定子鉄心
      g.path("M" + (x + 11) + " " + yy + " q-6 1 -6 " + (r - 11) / 2 + " q0 " + (r - 11) / 2 + " 6 " + (r - 12) + " Z", g.CU, .5);
      g.path("M" + (x + w - 11) + " " + yy + " q6 1 6 " + (r - 11) / 2 + " q0 " + (r - 11) / 2 + " -6 " + (r - 12) + " Z", g.CU, .5); });
    g.rect(x - 3, y - 2.6, w + 6, 5.2, g.MV, .5); g.rect(x + 9, y - 6.4, w - 18, 12.8, g.MV, .6);
    range(3, function (i) { g.line("M" + (x + 13) + " " + (y - 3.6 + i * 3.6) + " H" + (x + w - 13), "#c87838", .9); });
    return { o: g.port(name + ".out", x + w * .62, y + r) };
  }
  // 軸受台(車室の間)
  function bearing(g, x, w, y, F) { g.poly([[x, F], [x + .8, y + 4], [x + w - .8, y + 4], [x + w, F]], "#9aa4ae", .7); g.rect(x + .5, y - 5.5, w - 1, 11, g.M, .7, 1.5); }

  /* 蒸気タービン建屋(軸方向の縦断面)。原子力の号機で共通。
   * o: x0,x1(外壁)、roof、F(運転床)、base(地下の床)、parts:[["LP"|"HP"|"IP", 幅, 名前]…]、gen、left(タービンの左の空き)、msr、da、
   *    ms:[z=0 の入口 y]、fw:[z=0 の出口 y]、ax(軸心の高さ) */
  function turbineHall(g, o) {
    var t = g.t, x0 = o.x0, x1 = o.x1, F = o.F || 214, B = o.base || 302, wt = 8, D = o.D || 54, sl = 7, y = F - RLP - 1, i, R = {};
    var roof = o.roof || 96, IL = x0 + wt, IR = x1 - wt;
    g.path("M" + x0 + " 320 V" + (roof - 9) + " H" + x1 + " V320 Z", g.C, 1.3);
    var up = g.room(IL, F, IR - IL, F - roof, D), lo = g.room(IL, B, IR - IL, B - F - sl, D * .8);
    g.pilasters(up, 58); g.pilasters(lo, 58, "#b7bfc6");
    var cs = o.craneS || (o.roof ? 1 : .95), rx0 = o.da ? IL + (o.daW || 84) + 21 : 0, cxr = o.crane || (IR - 17 * cs - 27), cyr = roof + 33 * cs, cols = []; for (i = rx0 ? rx0 + 9 : IL + 58; i < IR - 20; i += 116) if (Math.abs(i - cxr) > 22) cols.push(i);
    craneZ(g, up, cxr, cyr, { s: cs, hook: cyr + 8 * cs, cols: cols, rx0: rx0 });
    // ---- 車室の並び ----
    var cx = IL + (o.left || 126), gap = 9, pos = [], sd = [];
    o.parts.forEach(function (p) { pos.push({ k: p[0], x: cx, w: p[1], n: p[2], single: p[3] }); cx += p[1] + gap; });
    var gx = cx, gw = o.gen || 62; cx += gw; var ex = cx + gap - 3;
    var lps = pos.filter(function (p) { return p.k === "LP"; }), hp = pos.filter(function (p) { return p.k === "HP"; })[0], ip = pos.filter(function (p) { return p.k === "IP"; })[0];
    var yx = o.xo || (y - RLP - 14), yms = o.msY || (y - RHP - 9);
    // ---- 運転床の上・奥側: 湿分分離加熱器と、低圧タービンへの渡り管 ----
    var mz = 20, msr = null, xL = lps[lps.length - 1].x + lps[lps.length - 1].w / 2;
    g.clip(up.x0, up.y0, up.x1 - up.x0, up.y1 - up.y0, function () {
      if (o.msrV) g.at(mz, function () { // 縦形(СПП-500)
        var vx = IL + (o.msrX || 52), vt = F - 66;
        [-7, 7].forEach(function (q) { g.rect(vx + q - 1.3, F - 14, 2.6, 14, "#7a848e", .5); });
        g.revol(vx, g.dome(10, vt + 6, 6, true).concat([[10, F - 14]], g.dome(10, F - 14, 5, false)), {});
        g.rect(vx - 6, vt + 14, 12, 34, "#3c444c", .5); range(6, function (k) { g.line("M" + (vx - 4.6) + " " + (vt + 18 + k * 5) + " l3 3 l3 -3 l3 3", "#d8dde2", .8); });
        msr = { t: g.port("msr.t", vx, vt), b: g.port("msr.b", vx, F - 9), y: F - 30, x: vx - 10, w: 20 };
      });
      else if (o.msr) g.at(mz, function () {
        var mx = IL + (o.msrX || 26), mw = o.msrW || 74, my = F - 19;
        saddles(g, [mx + 12, mx + mw - 12], my + 9, F, 6);
        g.hcyl(mx, mx + mw, my, 11, { head: 7 }); g.rect(mx + 12, my - 6, mw - 26, 12, "#3c444c", .5);
        range(Math.floor((mw - 28) / 5), function (k) { g.line("M" + (mx + 15 + k * 5) + " " + (my - 4.6) + " l3 3 l-3 3 l3 3", "#d8dde2", .8); });
        msr = { t: g.port("msr.t", mx + mw - 5, my - 11), b: g.port("msr.b", mx + 6, my + 11), y: my, x: mx, w: mw };
      });
      if (o.da) { // 脱気器は左の高い床(z = 0..30)に置く
        var dw = o.daW || 84;
        g.box(IL, roof + 42, dw, 5, 30, "#b8b2a2", .8); g.rect(IL + dw - 7, roof + 42, 5, F - roof - 42, "#8a929a", .7);
      }
    });
    if (o.da) g.at(8, function () { R.da = deaerator(g, "da", IL + 14, roof + 24, (o.daW || 84) - 30, 9, roof + 34.5); });
    // 渡り管(高圧の排気 → 湿分分離加熱器 → 低圧の入口)
    var src = msr ? msr.t : null, inl = [];
    lps.forEach(function (p) { inl.push(p.x + p.w / 2); });
    // ---- 地下の補機(手前寄り z = 6) ----
    var firstC = lps[0].x - 2, ax0 = IL + 8, z1 = 8, fy = B;
    var cp, lh, fp, hh, zn = Math.max(90, firstC - IL - 3);
    g.clip(lo.x0, lo.y0, lo.x1 - lo.x0, lo.y1 - lo.y0, function () {
      g.at(z1, function () {
        g.box(ax0 + 2, F + 51, zn - 34, 3, 16, "#a9a597", .6); saddles(g, [ax0 + 8, ax0 + zn - 40], F + 51, B, 3);                    // 加熱器の架台
        hh = heater(g, "hph", ax0 + 8, F + 39, zn * .3, 7, F + 48.5, "#e07040");
        lh = heater(g, "lph", ax0 + 8 + zn * .3 + 17, F + 39, zn * .3, 6.5, F + 48.5, "#d8b060");
        fp = hpump(g, "fwp", ax0 + 6, fy, .86, 1);
        cp = vpump(g, "cp", ax0 + zn - 20, fy, .72, 18);
      });
    });
    R.hh = hh; R.lh = lh; R.fp = fp; R.cp = cp;
    // ---- 運転床の切断面(低圧タービンの下は開口) ----
    var cur = IL; g.rect(IL, F, IR - IL, sl, g.C, 0, 0, "none");
    lps.forEach(function (p) { g.rect(cur, F, p.x - 1 - cur, sl, g.C, .8); cur = p.x + p.w + 1; }); g.rect(cur, F, IR - cur, sl, g.C, .8);
    var far = hp.x > lps[0].x;
    if (far) { g.hole(x0, o.ms - 4, wt, 8); // 高圧の排気は復水器の後ろ(奥)を通って湿分分離加熱器へ。主蒸気は低圧の上を通す
      yms = o.msY || (y - RLP - 11.6); yx = o.xo || (y - RLP - 21);
      g.tube([o.msFrom || [x0, o.ms, 0], [IL + 8, o.ms, 0]].concat(o.ms === yms ? [] : [[IL + 8, yms, 0]]).concat([[hp.x + hp.w / 2, yms, 0], [hp.x + hp.w / 2, y - RHP - 5, 0]]), STEAM, 4.4, { a: 1, b: 1, r: 6, n: "ms-far" });
      if (msr) { var fy1 = F + sl + 24, qx = hp.x + hp.w - 8;
        g.clip(lo.x0, F + sl, lo.x1 - lo.x0, B - F - sl, function () {
          g.tube([[msr.b[0], F, mz], [msr.b[0], fy1, mz], [qx, fy1 + mz * OY, 0], [qx, F, 0]], XOV, 4, { a: 1, b: 1, r: 4, n: "hpex-far" });
          g.tube([[hp.x + 8, fy1 + mz * OY, 0], [hp.x + 8, F, 0]], XOV, 4, { b: 1, r: 4, n: "hpex-far1" }); });
      }
    }
    // ---- 渡り管(奥を通す) ----
    if (src) {
      var zx = mz;
      g.tube([src, [src[0], yx, zx], [xL, yx, zx], [xL, yx, 0], [xL, y - RLP - 2.4, 0]], XOV, 4.4, { b: 1, n: "xover" });
      lps.slice(0, -1).forEach(function (p) { var c = p.x + p.w / 2; g.tube([[c, yx, zx], [c, yx, 0], [c, y - RLP - 2.4, 0]], XOV, 4, { b: 1, n: "xover-br" }); });
    }
    // ---- 車室 ----
    var hot = [];
    pos.forEach(function (p, k) {
      if (k > 0) sd.push([p.x - gap, gap]);
      if (p.k === "LP") {
        var c = condenserSec(g, "cond" + k, p.x, p.w, F + sl, B - 5, B); hot.push(c.b); p.c = c;
        p.p = cylLP(g, "lp" + k, p.x, p.w, y, F + sl);
      } else { p.p = cylHP(g, p.k.toLowerCase(), p.x, p.w, y, RHP, p.single || 0); }
    });
    sd.push([gx - gap, gap]); bearing(g, pos[0].x - gap, gap, y, F);
    sd.forEach(function (s) { bearing(g, s[0], s[1], y, F); });
    var gen = genSec(g, "gen", gx, gw, y, F, 19);
    bearing(g, gx + gw, 6, y, F); g.rect(gx + gw + 6, y - 9, 15, 18, g.MV, .8, 2); g.rect(gx + gw + 8, y + 9, 11, F - y - 9, "#b8b2a2", .6);
    pos.forEach(function (p) { g.itxt(p.x + p.w / 2, p.k === "LP" ? y + 2.8 : y + 2.8, p.n || p.k, "middle", 6.8, 700, "#10181f"); });
    g.itxt(gx + gw / 2, y + 2.8, "G", "middle", 7.5, 700, "#10181f");
    // ---- 高圧の排気 → 床の下 → 湿分分離加熱器 ----
    if (msr) {
      var ey = F + sl + 7, e = hp.p.e1;
      [e[0], hp.p.e2[0]].forEach(function (q) { g.hole(q - 3.4, F, 6.8, sl); }); g.hole(msr.b[0] + mz * OX - 3.6, F + .3, 7.2, sl);
      if (far) [hp.p.e1, hp.p.e2].forEach(function (q) { g.tube([q, g.j(q[0], F + 1, 0)], XOV, 4, { b: 1 }); });
      else g.tube([hp.p.e1, [e[0], ey, 0]], XOV, 4, { b: 1, n: "hpex1" }); if (!far) g.tube([hp.p.e2, [hp.p.e2[0], ey, 0], [msr.b[0] + mz * OX, ey, 0], g.j(msr.b[0] + mz * OX, F + .5, 0)], XOV, 4, { b: 1, n: "hpex" });
      g.at(mz, function () { g.tube([g.j(msr.b[0], F - mz * OY + .5, mz), msr.b], XOV, 4, { a: 1 }); });
    }
    // ---- 再熱(8号機): 高圧の排気 → ボイラ → 中圧の入口、中圧の排気 → 低圧 ----
    if (o.rh) {
      var cx1 = IL + 39, ce = hp.p.e1, cyy = F + sl + 16;
      g.hole(ce[0] - 3.4, F, 6.8, sl); g.hole(cx1 - 3.4, F, 6.8, sl); g.hole(x0, o.rh.cold - 3.6, wt, 7.2); g.hole(x0, o.rh.hot - 3.6, wt, 7.2);
      g.tube([ce, [ce[0], cyy, 0], [cx1, cyy, 0], [cx1, o.rh.cold, 0]].concat(o.rh.coldTo), RHT, 3.6, { n: "crh" });
      g.tube(o.rh.hotFrom.concat([[ip.p.i[0], o.rh.hot, 0], ip.p.i]), "#e04878", 4, { n: "hrh" });
      g.tube([ip.p.et, [ip.p.et[0], yx, 0], [xL, yx, 0], lps[lps.length - 1].p.i], XOV, 4.4, { n: "xover" });
      lps.slice(0, -1).forEach(function (p) { g.tube([[p.x + p.w / 2, yx, 0], p.p.i], XOV, 4, { a: 1, n: "xover-br" }); });
    }
    // ---- 主蒸気 ----
    if (o.ms != null) {
      if (!far) g.hole(x0, o.ms - 4, wt, 8);
      if (far) { g.tube([[hp.p.i[0], y - RHP - 7, 0], hp.p.i], STEAM, 4.4, { a: 1 }); g.valve(o.sv || IL + 30, yms, 1, "#e04020"); }
      else { g.tube([o.msFrom || [x0, o.ms, 0], [IL + 8, o.ms, 0]].concat(o.ms === yms ? [] : [[IL + 8, yms, 0]]).concat([[hp.p.i[0], yms, 0], hp.p.i]), STEAM, 4.4, { a: 1, n: "ms" });
      g.valve(o.sv || (hp.x - 22), yms, 1, "#e04020"); }
    }
    // ---- 復水・給水: 復水器 → 復水ポンプ → 低圧加熱器 → (脱気器) → 給水ポンプ → 高圧加熱器 → 出口 ----
    var hy = B - 2, last = hot[hot.length - 1], px = cp.r[0] + 6;
    g.tube([last, [last[0], hy, 0], [px + z1 * OX, hy, 0], [px + z1 * OX, cp.r[1] + z1 * OY, 0], [cp.r[0] + z1 * OX, cp.r[1] + z1 * OY, 0]], COND, 2.6, { b: 1, n: "cond-hdr" });
    hot.slice(0, -1).forEach(function (h) { g.tube([h, [h[0], hy, 0]], COND, 2.6, { b: 1 }); });
    g.tube([cp.l, [cp.l[0] - 5, cp.l[1], z1], [cp.l[0] - 5, lh.br[1] + 5, z1], [lh.br[0], lh.br[1] + 5, z1], lh.br], COND, 2.6, { n: "cond1" });
    if (o.daExt) { // 脱気器は左の別棟: o.daExt = { in: 復水の入口, out: 給水ポンプへの出口 }
      var ex1 = IL + 26, di = o.daExt.in, dq = o.daExt.out;
      [di, dq].forEach(function (q) { g.hole(x0, q[3] - 3.4, wt, 6.8); });
      g.hole(ex1 + z1 * OX - 2.6, F, 5.2, sl); g.hole(IL + 9 + z1 * OX - 2.6, F, 5.2, sl);
      g.tube([lh.tr, [lh.tr[0], F + 14, z1], [ex1, F + 14, z1], [ex1, di[3] - z1 * OY, z1], [IL - 2, di[3] - z1 * OY, z1], [x0 - 4, di[3], 0], di], COND, 2.6, { n: "to-da" });
      g.tube([dq, [dq[0], dq[3], 0], [x0 - 4, dq[3], 0], [IL + 4, dq[3], 0], [IL + 9, dq[3] - z1 * OY, z1], [IL + 9, F + 60, z1], [fp.s[0] - 4, F + 60, z1], [fp.s[0] - 4, fp.s[1], z1], fp.s], COND, 3, { n: "da-fp" });
    } else if (R.da) {
      var rx = o.daRx || (IL + (o.daW || 84) + 6);
      g.hole(rx + z1 * OX - 2.6, F, 5.2, sl); g.hole(IL + 9 + z1 * OX - 2.6, F, 5.2, sl);
      g.tube([lh.tr, [lh.tr[0], F + 14, z1], [rx, F + 14, z1], [rx, roof + 6, z1], [R.da.t[0], roof + 6, z1], R.da.t], COND, 2.6, { n: "to-da" });
      g.tube([R.da.l, [IL + 9, R.da.l[1], z1], [IL + 9, F + 60, z1], [fp.s[0] - 4, F + 60, z1], [fp.s[0] - 4, fp.s[1], z1], fp.s], COND, 3, { n: "da-fp" });
    } else g.tube([lh.tl, [lh.tl[0], F + 26, z1], [lh.tl[0] - 11, F + 26, z1], [lh.tl[0] - 11, F + 58, z1], [fp.s[0] - 4, F + 58, z1], [fp.s[0] - 4, fp.s[1], z1], fp.s], COND, 3, { n: "lh-fp" });
    g.tube([fp.d, [fp.d[0], F + 63, z1], [hh.br[0], F + 63, z1], hh.br], FEED, 3, { n: "fp-hh" });
    if (o.fw != null) { g.hole(x0, o.fw - 4, wt, 8); if (o.fw < F) g.hole(hh.tl[0] + z1 * OX - 3, F, 6, sl); g.tube([hh.tl, [hh.tl[0], o.fw - z1 * OY, z1], [IL - 6, o.fw - z1 * OY, z1], [x0, o.fw, 0]].concat(o.fwTo || []), FEED, 3.4, { b: 1, n: "fw" }); }
    R.crane = [cxr + 11 * cs, cyr - 9 * cs, cs]; R.y = y; R.F = F; R.B = B; R.hp = hp; R.ip = ip; R.lps = lps; R.gx = gx; R.gw = gw; R.gen = gen; R.ex = gx + gw + 21; R.msr = msr; R.IL = IL; R.IR = IR; R.up = up; R.lo = lo; R.x1 = x1; R.sl = sl; R.hot = hot; R.z1 = z1; R.yx = yx; R.yms = yms;
    return R;
  }
  // タービン建屋の札。上の列(高さ y1)= 運転床の機器、下の列 = 地下の機器。x0〜x1 の間に並べる
  function hallLabels(g, T, o) {
    var t = g.t, z = T.z1, zx = z * OX, zy = z * OY, q = T.lps[o.kLp == null ? 1 : o.kLp], up = [], dn = [];
    if (T.da) up.push([T.da.b[0] + 4, T.da.b[1] - 12, t("脱気器", "DEAERATOR")]);
    if (T.msr) up.push([T.msr.x + T.msr.w * .62 + 11, T.msr.y - 6 - (T.msr.w < 30 ? 24 : 0), o.msr || t("湿分分離加熱器 MSR", "MSR")]);
    if (T.ip) up.push([T.ip.x + T.ip.w * .72, T.y - 10, t("中圧タービン", "IP TURBINE")]);
    up.push([T.hp.x + T.hp.w * .72, T.y - 10, t("高圧タービン", "HP TURBINE")]);
    up.push([q.x + q.w * .74, T.y - 16, t("低圧タービン ×", "LP TURBINE ×") + T.lps.length]);
    up.sort(function (a, b) { return a[0] - b[0]; });
    up.push([T.gx + T.gw * (o.kGen == null ? .4 : o.kGen), T.y - 12, t("発電機", "GENERATOR")]);
    up.push([T.crane[0], T.crane[1], t("天井クレーン", "OVERHEAD CRANE")]);
    g.row(o.y1, o.x0, o.x1, up);
    dn.push([T.fp.d[0] + zx + 14, T.fp.d[1] + zy + 9, t("給水ポンプ", "FW PUMP")]);
    dn.push([T.hh.b[0] + zx + 6, T.hh.b[1] + zy - 7, t("給水加熱器", "FW HEATERS")]);
    dn.push([T.cp.b[0] + zx, T.cp.b[1] + zy - 8, t("復水ポンプ", "COND PUMP")]);
    q = T.lps[1]; dn.push([q.x + q.w * .3, T.B - 30, t("復水器", "CONDENSER")]);
    g.row(321.5, o.x0, o.x1, dn);
  }
  /* ---------- クレーン ----------
   * 天井クレーン = 走行レール(壁の受け金物の上)+ サドル(車輪)+ ガーダ 2 本 + 歩廊の手すり + トロリ(巻上ドラム・電動機)+ ワイヤロープ + フック + 運転室。
   * craneX = ガーダが左右に延びる向き、craneZ = ガーダが奥へ延びる向き(タービン建屋)。yr = レールの上面の高さ */
  var CY = "#e6b41e", CYd = "#a87e10", RAILC = "#7d868e";
  // フック(x = 中心、y = 滑車の上端)。ropes = 上端の y からロープを引く
  function hookBlock(g, x, y, s, ytop, n) {
    n = n || 4; range(n, function (k) { var u = (k - (n - 1) / 2) * 1.7 * s; g.line("M" + f1(x + u * .8) + " " + f1(ytop) + " L" + f1(x + u) + " " + f1(y + 1.5 * s), "#22262a", .45); });
    g.line("M" + f1(x) + " " + f1(y + 8 * s) + " v" + f1(1.6 * s) + " a" + f1(2.3 * s) + " " + f1(2.3 * s) + " 0 1 1 " + f1(-2.5 * s) + " " + f1(2.6 * s), "#000", 2.5 * s); g.line("M" + f1(x) + " " + f1(y + 8 * s) + " v" + f1(1.6 * s) + " a" + f1(2.3 * s) + " " + f1(2.3 * s) + " 0 1 1 " + f1(-2.5 * s) + " " + f1(2.6 * s), "#8a939b", 1.5 * s);
    g.ell(x, y + 2 * s, 3.2 * s, 2.4 * s, "#9aa4ac", .5);                                                      // 滑車
    g.path("M" + f1(x - 3.4 * s) + " " + f1(y + 1.6 * s) + " h" + f1(6.8 * s) + " v" + f1(4 * s) + " l" + f1(-2 * s) + " " + f1(2.6 * s) + " h" + f1(-2.8 * s) + " l" + f1(-2 * s) + " " + f1(-2.6 * s) + " Z", CY, .6);
    [-2.2, .4].forEach(function (u) { g.poly([[x + u * s, y + 1.9 * s], [x + (u + 1.2) * s, y + 1.9 * s], [x + (u + 2.2) * s, y + 5.2 * s], [x + (u + 1) * s, y + 5.2 * s]], "#1c1e20", 0, "none"); });
  }
  function handrail(g, x0, x1, y, s, st) { // 歩廊の手すり(左右の向き)
    var d = "M" + f1(x0) + " " + f1(y - 5 * s) + " H" + f1(x1) + " M" + f1(x0) + " " + f1(y - 2.6 * s) + " H" + f1(x1); for (var x = x0; x <= x1 + .1; x += (x1 - x0) / Math.max(1, Math.round((x1 - x0) / (st || 8)))) d += " M" + f1(x) + " " + f1(y) + " v" + f1(-5 * s); g.line(d, "#6e5208", .45);
  }
  // 走行レールの受け(壁から出た金物と、H 形鋼の断面 + レール)。d = 壁の向き(-1 = 左の壁)
  function runwayEnd(g, x, yr, d, wall, s) {
    g.poly([[wall, yr + 6 * s], [x - d * 3.6 * s, yr + 6 * s], [x - d * 3.6 * s, yr + 7.6 * s], [wall, yr + 14 * s]], "#6a737c", .5);
    g.rect(x - .9 * s, yr + 1.4 * s, 1.8 * s, 4.6 * s, RAILC, .4); g.rect(x - 3 * s, yr + 1 * s, 6 * s, 1.1 * s, RAILC, .4); g.rect(x - 3 * s, yr + 5 * s, 6 * s, 1.1 * s, RAILC, .4); g.rect(x - .8 * s, yr - .2 * s, 1.6 * s, 1.3 * s, "#33383d", .3);
  }
  // ガーダが左右に延びる天井クレーン。o: s, tx(トロリの中心), hook(フックの上端の y), wl/wr(壁の面), cab(運転室の x), gz(ガーダの間隔)
  function craneX(g, xa, xb, yr, o) {
    var s = o.s || 1, gz = o.gz || 13, yt = yr - 10.4 * s, tx = o.tx, L = 15 * s;
    function girder(c) { // 端は低く、中央は深い箱形
      g.poly([[xa - 1, yt], [xb + 1, yt], [xb + 1 + 4 * OX, yt + 4 * OY], [xa - 1 + 4 * OX, yt + 4 * OY]], sh(c, .45), .5);
      g.poly([[xb + 1, yt], [xb + 1 + 4 * OX, yt + 4 * OY], [xb + 1 + 4 * OX, yr - 4.6 * s + 4 * OY], [xb + 1, yr - 4.6 * s]], sh(c, -.3), .5);
      g.poly([[xa - 1, yt], [xb + 1, yt], [xb + 1, yr - 4.6 * s], [xb - 4 * s, yr - 4.6 * s], [xb - 4 * s - L, yr], [xa + 4 * s + L, yr], [xa + 4 * s, yr - 4.6 * s], [xa - 1, yr - 4.6 * s]], c, .8);
      g.line("M" + f1(xa) + " " + f1(yt + 1.3 * s) + " H" + f1(xb), sh(c, .6), .5); g.line("M" + f1(xa + 5 * s + L) + " " + f1(yr - 1.2 * s) + " H" + f1(xb - 5 * s - L), sh(c, -.4), .6);
      var d = ""; for (var x = xa + 12 * s; x < xb - 8 * s; x += 13 * s) d += "M" + f1(x) + " " + f1(yt + 1.4 * s) + " V" + f1(x > xa + 4 * s + L && x < xb - 4 * s - L ? yr - 1.2 * s : yr - 5.2 * s) + " "; g.line(d, sh(c, -.28), .4);
    }
    if (o.wl != null) runwayEnd(g, xa, yr, -1, o.wl, s); if (o.wr != null) runwayEnd(g, xb, yr, 1, o.wr, s);
    [xa, xb].forEach(function (x) { g.at(-2, function () { g.box(x - 2.4 * s, yr - 3 * s, 4.8 * s, 3.4 * s, gz + 9, CYd, .6); }); g.rect(x - 1.5 * s, yr - 3.4 * s, 3 * s, 3.4 * s, "#3c444c", .5, .5); });   // サドルと車輪
    g.at(gz, function () { girder(sh(CY, -.14)); });
    g.at(gz * .55, function () { hookBlock(g, tx, o.hook, s, yt - 1, 4); if (o.aux !== false) { var ax = tx + 13 * s, ay = Math.min(o.hook, yr + 1.6 * s); hookBlock(g, ax, ay, s * .55, yt - 1, 2); } });
    girder(CY);
    // トロリ: 枠・車輪・巻上ドラム(ガーダに直角 = 手前に丸い端)・減速機・電動機
    [-9, 9].forEach(function (u) { g.ell(tx + 3 + u * s, yt - 1.1 * s, 1.2 * s, 1.2 * s, "#3c444c", .5); });
    g.box(tx + 3 - 12.5 * s, yt - 1.7 * s, 25 * s, 2.3 * s, gz + 2, "#8d969e", .6);
    g.at(gz * .55, function () { g.rect(tx - 9.5 * s, yt - 8.6 * s, 4.6 * s, 5 * s, "#5d7a94", .5, 1); });
    g.at(2, function () { g.dcyl(tx + .2 * s, yt - 6.9 * s, 3 * s, gz - 4, { w: .6 }); g.ell(tx + .2 * s, yt - 6.9 * s, 1.1 * s, 1.1 * s, "#59626a", .4); g.dcyl(tx + 8.6 * s, yt - 5.9 * s, 2 * s, gz - 5, { w: .5 }); g.rect(tx - 7.6 * s, yt - 6.4 * s, 4.4 * s, 2.6 * s, "#4d7ea8", .5, .8); });
    g.at(-1.5, function () { handrail(g, xa + 5 * s, xb - 5 * s, yt + .6 * s, s, 9 * s); g.line("M" + f1(xa + 5 * s) + " " + f1(yt + .8 * s) + " H" + f1(xb - 5 * s), "#6e5208", .9); });
    if (o.cab != null) { var cx = o.cab, cy = yr + .2 * s; // 運転室
      g.box(cx, cy + 9.4 * s, 11 * s, 9.4 * s, 6, "#d8d2b8", .7); g.rect(cx + 1.1 * s, cy + 1.6 * s, 8.8 * s, 4.6 * s, "#7fb4d8", .5); g.line("M" + f1(cx + 5.5 * s) + " " + f1(cy + 1.6 * s) + " v" + f1(4.6 * s), "#000", .4); }
  }
  // ガーダが奥へ延びる天井クレーン。r = 部屋。手前の柱は、レールの下で切って見せる。o: s, hook, z(トロリの奥行き), cols(手前の柱の x), rx0(走行レールの左の端。無ければ部屋の端まで)
  function craneZ(g, r, cx, yr, o) {
    o = o || {}; var s = o.s || 1, D = r.d, zb = D - 5, zt = o.z || 7, W0 = 11 * s, w = 5 * s, h = 9.4 * s, yb = yr - 4.4 * s, step = o.step || 58, x;
    function rail(z, back) { // 走行レール: H 形鋼 + レール
      g.at(z, function () { var a = o.rx0 ? o.rx0 : back ? r.x0 - 60 : r.x0, b = r.x1; if (o.rx0) g.rect(a, yr - 4.4 * s, 2.2 * s, 5.4 * s, "#c0392b", .5);
        g.rect(a, yr + 1.2 * s, b - a, 4.6 * s, "#99a2aa", .5); g.rect(a, yr + .8 * s, b - a, 1.1 * s, "#c3cad0", .3); g.rect(a, yr + 5 * s, b - a, 1.1 * s, "#7d868e", .3); g.rect(a, yr - .3 * s, b - a, 1.2 * s, "#33383d", 0, 0, "none"); });
    }
    function saddle(z) { // サドル(走行の枠)・車輪・緩衝器
      g.at(z, function () { g.box(cx - 16.5 * s, yr - 2.2 * s, 33 * s, 5.4 * s, 4, CYd, .7);
        [-12, 12].forEach(function (u) { g.ell(cx + u * s, yr - 2.2 * s, 2.3 * s, 2.3 * s, "#4a5158", .6); g.ell(cx + u * s, yr - 2.2 * s, .8 * s, .8 * s, "#c3cad0", .3); });
        [-1, 1].forEach(function (d) { g.rect(cx + d * 16.5 * s - (d < 0 ? 2 * s : 0), yr - 6 * s, 2 * s, 2.6 * s, "#1c1e20", .3); }); });
    }
    g.clip(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0, function () {
      g.at(D, function () { for (x = r.x0 + step; x < r.x1; x += step) if (!o.rx0 || x > o.rx0) g.poly([[x - 3, yr + 6 * s], [x + 3, yr + 6 * s], [x + 3, yr + 9 * s], [x, yr + 14 * s], [x - 3, yr + 14 * s]], "#7d868e", .4); });
      rail(D - 3, true); saddle(zb);
      // ガーダ 2 本(箱形)。右の側面に補強の筋、右の外側に歩廊と手すり
      function girder(x0, c) { g.at(3, function () { var d = zb - 1; g.box(x0, yb, w, h, d, c, .7); var q = ""; for (var z = 5; z < d; z += 7) q += "M" + f1(x0 + w + z * OX) + " " + f1(yb - h + z * OY) + " v" + f1(h) + " "; g.line(q, sh(c, -.45), .4); }); }
      function lift() { g.at(zt + 6, function () { hookBlock(g, cx, o.hook || yr + 9 * s, s, yb - h - 1, 4); }); }
      girder(cx - W0, CY); lift(); girder(cx + W0 - w, CY);
      g.at(3, function () { var d = zb - 1, a = cx + W0 + .4, y0 = yb - h + 1.4 * s, q = "M" + f1(a) + " " + f1(y0 - 5 * s) + " l" + f1(d * OX) + " " + f1(d * OY) + " M" + f1(a) + " " + f1(y0 - 2.6 * s) + " l" + f1(d * OX) + " " + f1(d * OY); for (var z = 0; z <= d; z += 6) q += " M" + f1(a + z * OX) + " " + f1(y0 + z * OY) + " v" + f1(-5 * s); g.line(q, "#6e5208", .45); g.line("M" + f1(a) + " " + f1(y0) + " l" + f1(d * OX) + " " + f1(d * OY), "#6e5208", 1); });
      // トロリ(ガーダの上): 巻上ドラムはガーダに直角
      var yt = yb - h;
      g.at(zt, function () {
        g.box(cx - 12.5 * s, yt - 1.6 * s, 25 * s, 2.2 * s, 13, "#8d969e", .6); [-W0 + w / 2, W0 - w / 2].forEach(function (u) { g.rect(cx + u - 1 * s, yt - 1.8 * s, 2 * s, 1.8 * s, "#3c444c", .4); });
        g.at(8, function () { g.hcyl(cx - 8.5 * s, cx + 1 * s, yt - 5.6 * s, 1.7 * s, { w: .5, f: "#5d7a94", endf: "#7e9ab2" }); });
        g.at(3, function () { g.hcyl(cx - 7.6 * s, cx + 7 * s, yt - 6.6 * s, 2.8 * s, { w: .6 }); var q = ""; range(8, function (k) { q += "M" + f1(cx + (-6 + k * 1.6) * s) + " " + f1(yt - 9.3 * s) + " v" + f1(5.4 * s) + " "; }); g.line(q, "#59626a", .4); g.rect(cx - 10.6 * s, yt - 9 * s, 3 * s, 5.2 * s, "#4d7ea8", .5, .5); });
      });
      saddle(1);
      // 手前の走行レールと、それを受ける柱(下は切ってある)
      (o.cols || []).forEach(function (q) { g.rect(q - 2.6, r.y0, 5.2, yr + 7 * s - r.y0, "#aab2ba", .6); g.line("M" + (q - .9) + " " + r.y0 + " V" + f1(yr + 6 * s) + " M" + (q + .9) + " " + r.y0 + " V" + f1(yr + 6 * s), "#7d868e", .4); g.path("M" + (q - 3.4) + " " + f1(yr + 6 * s) + " h6.8 l-.9 3.4 l-1.5 -1 l-1.2 2 l-1.2 -1.6 l-1.1 .6 Z", "#8d969e", .5); });
      rail(0, false);
    });
  }
  // 燃料を扱う橋形クレーン: 床のレールの上の脚 2 組 + 橋げた + 手すり + 台車(操作盤)+ 伸縮マスト。x0,x1 = 脚の中心、yf = 床、tx = マストの x、yb = マストの下端
  function fuelBridge(g, x0, x1, yf, h, tx, yb, s) {
    s = s || 1; var yt = yf - h, dz = 10;
    function leg(x) { g.rect(x - 1.5 * s, yt, 3 * s, h - 2.4 * s, CY, .6); g.box(x - 3 * s, yf - 1.6 * s, 6 * s, 2 * s, 3, CYd, .5); [-1.7, 1.7].forEach(function (u) { g.ell(x + u * s, yf - 1.2 * s, 1.1 * s, 1.1 * s, "#3c444c", .4); }); }
    [x0, x1].forEach(function (x) { g.line("M" + f1(x - .2) + " " + yf + " l" + f1(dz * OX) + " " + f1(dz * OY), "#33383d", 1); });
    g.at(dz, function () { leg(x0); leg(x1); g.rect(x0 - 2 * s, yt, x1 - x0 + 4 * s, 3 * s, sh(CY, -.14), .5); });
    var m0 = yt - 9 * s, L = yb - m0;                                                                          // 伸縮マスト(3 段)
    [[2.6, .5], [2, .78], [1.3, 1]].reverse().forEach(function (q, k) { g.rect(tx - q[0] * s, m0, q[0] * 2 * s, L * q[1], ["#b9c1c8", "#9aa4ae", "#d3d9de"][k], .5); }); g.rect(tx - 2.2 * s, yb - 1, 4.4 * s, 2.4 * s, "#59626a", .5);
    leg(x0); leg(x1); g.box(x0 - 2 * s, yt + 3 * s, x1 - x0 + 4 * s, 3 * s, dz + 2, CY, .6);
    g.box(tx - 7 * s, yt - .4 * s, 14 * s, 2 * s, dz, "#8d969e", .5); g.box(tx + 3.2 * s, yt - 2.4 * s, 3.6 * s, 4.6 * s, 5, "#5d7a94", .5); g.rect(tx - 2.6 * s, m0, 5.2 * s, 9 * s, "#d3d9de", .5); g.line("M" + f1(tx - 2.6 * s) + " " + f1(m0 + 3 * s) + " h" + f1(5.2 * s) + " M" + f1(tx - 2.6 * s) + " " + f1(m0 + 6 * s) + " h" + f1(5.2 * s), "#59626a", .4);
    handrail(g, x0 - 1 * s, tx - 8 * s, yt + .4 * s, s * .8, 6); handrail(g, tx + 8 * s, x1 + 1 * s, yt + .4 * s, s * .8, 6);
  }
  // 床の口から見えるプールの水面と奥の壁(切断面の奥)。dl = 床から水面までの深さ
  function poolTop(g, x, w, yf, dl, d) {
    var dx = d * OX, dy = d * OY, top = [[x, yf], [x + dx, yf + dy], [x + w + dx, yf + dy], [x + w, yf]];
    g.clipd("M" + f1(x) + " " + f1(yf + dl) + " V" + f1(yf) + " L" + f1(x + dx) + " " + f1(yf + dy) + " H" + f1(x + w + dx) + " L" + f1(x + w) + " " + f1(yf) + " V" + f1(yf + dl) + " Z", function () {
      g.rect(x, yf + dy, w + dx, dl - dy, "#a8a698", 0, 0, "none"); g.poly([[x, yf], [x + dx, yf + dy], [x + dx, yf + dl + dy], [x, yf + dl]], "#8f8b7e", .4);
      g.poly([[x, yf + dl], [x + dx, yf + dl + dy], [x + w + dx, yf + dl + dy], [x + w, yf + dl]], "#8cbbe8", .4); });
    g.path("M" + f1(top[0][0]) + " " + yf + " L" + f1(top[1][0]) + " " + f1(top[1][1]) + " H" + f1(top[2][0]) + " L" + f1(top[3][0]) + " " + yf, "none", .6);
  }
  /* ---------- 1号機 RBMK-1000 ----------
   * 炉心の中心を通る横断面。左右の 2 ループが同じ形: 気水分離器 → 降水管 → 吸込集合管 → 主循環ポンプ 4 台(下から吸込み)→
   * 圧力集合管 → 分配群集合管 RGK → 下部給水管 NVK → チャネルの下端 → 炉心 → 汽水混合物管 PVK → 気水分離器。
   * タービン棟だけは、車室の並びが見えるように軸方向の断面にする(実機の軸は紙面に直角)。車室は 低圧2 + 高圧 + 低圧2。 */
  function rbmk(en) {
    var g = G("b1", en), t = g.t, X = 270, i;
    g.title(t("原子炉建屋 横断面・タービン棟 縦断面(RBMK-1000)", "REACTOR BLDG CROSS SECTION / TURBINE HALL (RBMK-1000)"));
    g.ground(300);
    g.path("M100 318 V76 H176 V26 H364 V76 H440 V318 Z", g.C, 1.4); g.path("M440 318 V56 H500 V318 Z", g.C, 1.2);
    // ---- 中央ホール ----
    var hall = g.room(184, 100, 172, 66, 44); g.pilasters(hall, 34);
    g.clip(184, 34, 172, 66, function () {
      range(7, function (k) { g.line("M" + (206 + k * 22) + " 100 l24.2 -13.2", "#7f7a6d", .5); }); g.line("M192 95.6 H356 M200 91.2 H356", "#7f7a6d", .5);
      // 上 = ホールの天井クレーン、下 = 燃料交換機 РЗМ(橋げた・台車・遮へい容器。床のチャネルの上につないでいる)
      g.at(14, function () { craneX(g, 184, 341, 57, { s: .74, tx: 208, hook: 61, wl: 184 - 14 * OX, wr: 356 - 14 * OX, cab: 236 }); });
      g.at(4, function () {
        [187, 349].forEach(function (x, k) { g.poly([[k ? 354 : 182, 81], [k ? x - 4 : x + 4, 81], [k ? x - 4 : x + 4, 82.6], [k ? 354 : 182, 90]], "#6a737c", .5); g.rect(x - 3, 77.6, 6, 3.4, "#99a2aa", .4); });
        g.box(183, 77.6, 172, 6.4, 12, CY, .7); g.line("M190 72.6 V76.4 M204 72.6 V76.4 M218 72.6 V76.4 M232 72.6 V76.4 M246 72.6 V76.4 M260 72.6 V76.4 M324 72.6 V76.4 M338 72.6 V76.4", sh(CY, -.28), .5);
        handrail(g, 186, X + 2, 71.4, .8, 8); handrail(g, X + 44, 352, 71.4, .8, 8);
        g.box(X + 5, 71.2, 36, 3, 11, "#8d969e", .6); [X + 9, X + 37].forEach(function (x) { g.ell(x, 71.4, 1.4, 1.4, "#3c444c", .5); }); g.rect(X + 6.6, 63.4, 6, 4.8, "#4d7ea8", .5, .8); g.rect(X + 32.4, 61.6, 6.6, 6.6, "#d8d2b8", .5); g.rect(X + 33.4, 62.8, 4.6, 2.8, "#7fb4d8", .3);
        g.vcyl(X + 22, 58, 86, 7.4, {}); g.line("M" + (X + 14.6) + " 65 q7.4 4 14.8 0 M" + (X + 14.6) + " 82 q7.4 4 14.8 0", "#59626a", .6); g.rect(X + 19, 87.6, 6, 11, "#8d969e", .6); g.rect(X + 17, 97.6, 10, 3.6, "#59626a", .4);
      });
    });
    // ---- 左右の気水分離器室・ポンプ室 ----
    var Z = 36, SPy = 108, side = [
      { d: -1, x0: 108, s: [124, 158], hd: 120, pc: 156, ph: 184, n: "L" },
      { d: 1, x0: 340, s: [372, 404], hd: 408, pc: 376, ph: 354, n: "R" }];
    side.forEach(function (q) {
      g.room(q.x0, 136, 92, 52, 40); g.room(q.x0, 262, 92, 118, 42, "#c2bcae", "#9d9888");
    });
    // 圧力抑制プール
    g.room(108, 296, 324, 26, 30, "#b8b2a2"); g.rect(108.6, 281, 322.8, 14.4, g.WT, 0, 0, "none"); g.line("M108.6 281 H431.4", "#e4f0fc", .8);
    // 原子炉の竪穴
    g.path("M" + (X - 62) + " 108 V262 H" + (X + 62) + " V108 Z", "#a39d8e", 1); g.poly([[X - 62, 262], [X - 48, 254], [X + 62, 254], [X + 62, 262]], "#8d8778", .4);
    // ---- 奥を通る主蒸気管(左 → 右)と給水管(右 → 左) ----
    g.tube([[190, 122.4, Z], [350, 122.4, Z]], FEED, 2.4, { a: 1, b: 1, n: "fwL-mid" });
    // ---- 燃料チャネル・制御棒チャネルの位置と、PVK・NVK ----
    var N = 14, cx = function (k) { return X - 39 + k * 6; }, isR = function (k) { return k % 5 === 2; };
    var P = {};
    side.forEach(function (q) {
      var d = q.d, c = q.s, A = P[q.n] = {}, near = d < 0 ? c[1] : c[0], far = d < 0 ? c[0] : c[1], j = 0;
      A.near = near; A.far = far;
      range(N / 2, function (m) { var k = d < 0 ? m : N - 1 - m; if (isR(k)) return; var yy = 123.4 + j * 2.3, e = j % 2 ? far : near; j++;
        var dd = "M" + cx(k) + " 137 V" + f1(yy + 2.4) + " q0 -2.4 " + (d * 2.4) + " -2.4 H" + f1(e - d * (4 - (j > 3 ? 2 : 0)) - d * 2.4) + " q" + (d * 2.4) + " 0 " + (d * 2.4) + " -2.4 V" + (SPy + 8);
        g.line(dd, "#222", 2.4); g.line(dd, "#e08020", 1.5); });
    });
    // 気水分離器(奥行き方向に横置き)
    side.forEach(function (q) {
      var A = P[q.n], d = q.d;
      g.clip(q.x0, 84, 92, 52, function () {
        q.s.forEach(function (x) {   // 右の物ほど手前に重なる
          [6, 32].forEach(function (z) { g.at(z, function () { g.poly([[x - 7, SPy + 8], [x + 7, SPy + 8], [x + 9, 136], [x + 5.5, 136], [x + 4, SPy + 14], [x - 4, SPy + 14], [x - 5.5, 136], [x - 9, 136]], "#6a737c", .5); }); });
          g.dcyl(x, SPy, 12, 38, { end: CUT }); g.ell(x, SPy, 10.2, 10.2, g.I, .4);
          g.path("M" + (x - 10.1) + " " + (SPy + 1) + " A10.2 10.2 0 0 0 " + (x + 10.1) + " " + (SPy + 1) + " Z", g.WT, 0, "none"); g.line("M" + (x - 10) + " " + (SPy + 1) + " h20", "#e4f0fc", .8);
          g.line("M" + (x - 7) + " " + (SPy - 4.4) + " h14", "#c8ced4", 1.2, "1.6 1.2");
        });
        g.tube([g.port("eq" + q.n + "a", q.s[0] + 12, SPy + 3), g.port("eq" + q.n + "b", q.s[1] - 12, SPy + 3)], "#3a78c8", 2.6, { n: "eq" + q.n });         // 水側の連絡管
      });
      A.st = q.s.map(function (x, m) { return g.port("bs" + q.n + m + ".st", x, SPy - 12); }); A.dn = q.s.map(function (x, m) { return g.port("bs" + q.n + m + ".dn", x - (d < 0 ? 4 : -4), SPy + 11.4); });
    });
    // ---- 降水管 → 吸込集合管 → 主循環ポンプ → 圧力集合管 ----
    side.forEach(function (q) {
      var A = P[q.n], d = q.d, HY = 172, n = q.n, W0 = d < 0 ? 0 : 1;
      g.hole(A.dn[0][0] - 3, 136, 6, 8); g.hole(A.dn[1][0] - 3, 136, 6, 8);
      g.clip(q.x0, 144, 92, 118, function () {
        [36, 25, 14, 3].forEach(function (z, m) { g.at(z, function () {
          [-5, 5].forEach(function (u) { g.rect(q.pc + u - 1, 232, 2, 30, "#59626a", .3); });
          var p = vpump(g, "gcn" + n + m, q.pc, 238, .84, 26);
          g.tube([[q.hd, HY + 6, z], [q.hd, 248, z], [q.pc, 248, z], p.b], "#3a78c8", 3, { a: 1, r: 4, n: "vk-gcn" + n + m }); g.ports.push(Object.assign([q.hd, HY + 6, z], { n: "vk" }));
          var o = d < 0 ? p.r : p.l; g.tube([o, [q.ph, o[1], z], [q.ph, 242, z]], COLD, 2.8, { b: 1, r: 3, n: "gcn-nk" + n + m }); g.ports.push(Object.assign([q.ph, 242, z], { n: "nk" }));
        }); });
        g.dcyl(q.hd, HY, 7, 40, { end: "#3a78c8" }); g.dcyl(q.ph, 247, 6, 40, { end: COLD });
        g.at(4, function () { g.line("M" + (q.hd + 5) + " " + (HY - 5.4) + " V144", "#6a737c", 1.6); }); [3, 34].forEach(function (z) { g.at(z, function () { g.rect(q.ph - 3, 252, 6, 10, "#59626a", .4); }); });
      });
      A.dn.forEach(function (b, m) { var x = b[0]; g.tube(Math.abs(x - q.hd) < 4 ? [b, [x, 150, 0], [q.hd, 156, 0], g.port("vk" + n + m, q.hd, HY - 7)] : [b, [x, 152, 0], [q.hd, 158, 0]], "#3a78c8", 3.4, { b: 1, r: 4, n: "dn" + n + m }); });
      // 分配群集合管 RGK と下部給水管 NVK
      g.hole(d < 0 ? 200 : 332, 243, 8, 8);
      g.tube([g.port("nk" + n + ".o", q.ph - d * 6, 247), [X + d * 6, 247, 0]], COLD, 3.6, { b: 1, n: "rgk" + n }); g.ports.push(Object.assign([X + d * 6, 247, 0], { n: "cap" })); g.rect(X + d * 6 - 1.2, 244, 2.4, 6, "#5c656d", .5);
    });
    // ---- 原子炉 ----
    // 下部の支持構造(схема С)
    [-46, 40].forEach(function (u) { g.rect(X + u, 226, 6, 36, "#7a848e", .6); });
    // 側面水タンク(環状、схема Л)
    [-1, 1].forEach(function (d) { var x = d < 0 ? X - 60 : X + 49; g.rect(x, 154, 11, 62, CUT, .8); g.rect(x + 1.5, 155.5, 8, 59, g.WT, .4); [d < 0 ? X - 56 : X + 53].forEach(function (z) { g.rect(z - 2, 216, 7, 46, "#8a8474", .6); }); g.ell(X + d * 54.5, 152.6, 2.2, 2.2, "#c8ced4", .5); });
    g.cline("M" + (X - 46) + " 153 V215 M" + (X + 46) + " 153 V215", 1);
    g.rect(X - 44, 156, 88, 57, g.GR, .8);                                                                                    // 黒鉛積層
    // 上部・下部生体遮へい(蛇紋岩を詰めた鋼の円筒)
    g.rect(X - 58, 137, 116, 13.6, CUT, .9); g.rect(X - 56.4, 138.6, 112.8, 10.4, g.E, .4); g.rect(X - 47, 214.4, 94, 11.6, CUT, .9); g.rect(X - 45.4, 216, 90.8, 8.4, g.E, .4);
    range(N, function (k) {
      var x = cx(k), r = isR(k);
      if (!r) { var d = k < N / 2 ? -1 : 1, bx = x; var nv = "M" + bx + " 230 V246"; g.line(nv, "#222", 2); g.line(nv, "#4a90e0", 1.2); }
      g.line("M" + x + " " + (r ? 131 : 134) + " V231", "#222", 2.8); g.line("M" + x + " " + (r ? 131 : 134) + " V231", "#c8ced4", 1.7);
      if (r) { g.line("M" + x + " 157 V186", "#e02020", 1.6); g.rect(x - 1.8, 122, 3.6, 10, "#59626a", .5); }
      else g.line("M" + x + " 161 V208", "#ffb040", 1.7);
    });
    // 竪穴の壁(切断面)と床板
    [-1, 1].forEach(function (d) { var x = d < 0 ? X - 70 : X + 62; g.cut(x, 136, 8, 126); g.cut(x, 100, 8, 8); });
    g.cut(X - 70, 100, 140, 8); range(12, function (k) { g.line("M" + (X - 55 + k * 10) + " 100 V108", "#59626a", .8); });
    // ---- 主蒸気・給水(分離器まわり) ----
    var L = P.L, R = P.R;
g.clip(108, 84, 324, 52, function () {
      g.tube([[200, 122.4, Z], [178, 122.4, Z], [178, SPy, 14], g.port("bsL.fw", 170, SPy, 14)], FEED, 2.4, { a: 1, r: 3, n: "fwL" });
      g.tube([[330, 122.4, Z], [398, 122.4, Z], [420, 122.4, 0]], FEED, 2.4, { a: 1, b: 1, r: 3, n: "fwL-r" });
      g.tube([L.st[0], [L.st[0][0], 89.5, 0], [188, 89.5, 0], [188, 117.6, 0], [350, 117.6, 0], [350, 89.5, 0], [R.st[0][0], 89.5, 0]], STEAM, 3.4, { b: 1, r: 4, n: "msL" }); g.tube([L.st[1], [L.st[1][0], 89.5, 0]], STEAM, 3, { b: 1 });
    });
    g.hole(432, 118.4, 16, 8); g.hole(432, 127.4, 16, 8);
    g.tube([R.st[0], [R.st[0][0], 89.5, 0], [427, 89.5, 0], [427, 131.4, 0], [448, 131.4, 0]], STEAM, 3.4, { r: 4, b: 1, n: "msR" }); g.tube([R.st[1], [R.st[1][0], 89.5, 0]], STEAM, 3, { b: 1 });
    // ---- 気密区画の蒸気をプールの水へ導くベント管 ----
    [116, 192, 348, 424].forEach(function (x) { g.hole(x - 3, 262, 6, 8); g.tube([g.port("vent" + x + "a", x, 260), g.port("vent" + x + "b", x, 290)], "#8d969e", 2.6, { nofl: 1, n: "vent" }); });
    // ---- 脱気器棟 ----
    var dr = g.room(448, 112, 44, 48, 30), sr = g.room(448, 146, 44, 28, 30), cr = g.room(448, 194, 44, 40, 26, "#e6e2d0", "#8a8f94"), e1 = g.room(448, 243, 44, 41, 26), e2 = g.room(448, 296, 44, 45, 26);
    g.clip(448, 64, 44, 48, function () { [4, 24].forEach(function (z) { g.at(z, function () { g.rect(460, 100, 3, 12, "#6a737c", .4); g.rect(469, 100, 3, 12, "#6a737c", .4); }); }); g.dcyl(466, 92, 11, 28, {}); g.at(14, function () { g.vcyl(466, 73, 83, 5, {}); }); });
    var DAi = g.port("da.in", 474.6, 84.6), DAo = g.port("da.out", 466, 103); DAi[3] = 84.6; DAo[3] = 107.6;
    g.clip(448, 118, 44, 28, function () { g.at(6, function () { g.line("M462 118 V126", "#6a737c", 1.4); }); g.dcyl(465, 131.4, 6.4, 28, { end: STEAM }); });
    var hdI = g.port("msh.i", 458.6, 131.4), hdO = g.port("msh.o", 471.4, 131.4);
    g.clip(448, 154, 44, 40, function () { // 中央制御室
      g.at(24, function () { g.rect(440, 166, 60, 20, "#c8ccc0", .5); range(5, function (k) { g.rect(446 + k * 9, 169, 6, 6, k % 2 ? "#e0e4d8" : "#f0ead0", .3); g.ell(449 + k * 9, 180, 1.4, 1.4, ["#e04020", "#30a040", "#e0b020"][k % 3], .3); }); });
      g.extr([[456, 194], [456, 188], [461, 184], [480, 184], [480, 194]], 8, "#d8d4bc", "#e6e2cc");
    });
    [[202, 243], [251, 296]].forEach(function (y, m) { g.clip(448, y[0], 44, y[1] - y[0], function () { g.at(8, function () { range(3, function (k) { g.box(450 + k * 11, y[1], 10, 27, 8, "#a8b0a4", .5); g.rect(452 + k * 11, y[1] - 24, 6, 5, "#33393f", .3); g.ell(455 + k * 11, y[1] - 15, 1.2, 1.2, "#30a040", .3); }); }); }); });
    // ---- タービン棟 ----
    var T = turbineHall(g, { t: t, x0: 500, x1: 930, parts: [["LP", 42, "LP"], ["LP", 42, "LP"], ["HP", 36, "HP"], ["LP", 42, "LP"], ["LP", 42, "LP"]], gen: 46, left: 96, msrV: true, msrX: 54, daExt: { in: DAi, out: DAo }, ms: 131.4, msFrom: hdO, fw: 122.4, roof: 80, msY: 131.4, xo: 127, sv: 562, fwTo: [[420, 122.4, 0], [420, SPy, 0], g.port("bsR.fw", 416, SPy)] });
    g.tube([[436, 131.4, 0], hdI], STEAM, 3.4, { a: 1, n: "ms-hdr" });
    var tr = trafo(g, "mt", 942, 300, .96);
    g.hole(922, 236, 8, 8); g.hole(T.gen.o[0] - 4, T.F, 8, T.sl);
    g.tube([T.gen.o, [T.gen.o[0], 240, 0], [936, 240, 0], [936, tr.lv[1], 3], tr.lv], IPB, 4.4, { n: "ipb" });
    // ---- 札 ----
    g.col(4, 62, 19, [[128, 96 + 6, t("気水分離器 ×4", "DRUM SEP ×4")], [178, 126, t("汽水混合物管 PVK", "RISERS PVK")], [X - 52, 144, t("上部遮へい Е", "UPPER SHIELD E")], [118, 172, t("吸込集合管", "SUCTION HDR")], [X - 54, 178, t("側面水タンク", "WATER TANK")], [158, 208, t("主循環ポンプ ×8", "MCP ×8")], [184, 247, t("圧力集合管", "PRESS. HDR")], [X - 40, 221, t("下部遮へい ОР", "LOWER SHIELD OR")]]);
    g.row(321.5, 60, 498, [[150, 288, t("圧力抑制プール", "SUPPRESSION POOL")], [226, 247, t("分配群集合管 RGK", "GROUP HDR RGK")], [X + 9, 200, t("燃料チャネル 1661", "1661 CHANNELS")], [cx(12), 178, t("制御棒 211", "211 RODS")], [X + 43, 206, t("黒鉛積層", "GRAPHITE")]]);
    g.call(330, 44.6, 372, 14, t("中央ホール クレーン", "HALL CRANE"), "start"); g.call(X + 27, 70, 372, 31, t("燃料交換機 РЗМ", "REFUELLING M/C"), "start");
    g.call(474, 176, 452, 306, t("中央制御室", "CONTROL ROOM"), "start");
    g.call(472, 90, 452, 48, t("脱気器", "DEAERATOR"), "start");
    hallLabels(g, T, { kGen: .06, y1: 62, x0: 506, x1: 932, kLp: 2, msr: t("湿分分離過熱器 СПП", "SEP. REHEATER") });
    g.call(958, 268, 994, 224, t("主変圧器", "TRANSFORMER"), "end");
    g.dvs(590, 32, 96, [[t("主蒸気圧力", "MS PRESS"), "7.0", "MPa"], [t("原子炉熱出力", "THERMAL"), "3200", "MWt"], [t("電気出力", "OUTPUT"), "500×2", "MWe"]]);
    return g;
  }
  /* ---------- 2号機 PWR 4 ループ(PCCV + タービン建屋) ----------
   * 中央に原子炉容器(上から CRDM・上ぶた・上部炉内構造物・炉心)、左右に蒸気発生器と一次冷却材ポンプ。
   * 高温側配管 → SG 下の水室 → 中間脚(U 字)→ ポンプの下から吸込み → 低温側配管 → 原子炉容器。加圧器は高温側配管とサージ管でつながる。 */
  function pwr(en) {
    var g = G("p2", en), t = g.t, X = 238, R = 128, SP = 132, i;
    g.title(t("原子炉格納容器・タービン建屋 断面(PWR 4ループ)", "CONTAINMENT / TURBINE BUILDING SECTION (4-LOOP PWR)"));
    g.ground(300);
    // ---- 燃料取扱建屋(使用済燃料ピット) ----
    g.path("M14 318 V126 H112 V318 Z", g.C, 1.3);
    var fr = g.room(22, 176, 82, 42, 30);
    g.rect(26, 176, 66, 56, "#4a78ac", .8); g.rect(26, 181, 66, 51, g.WT, 0, 0, "none"); poolTop(g, 26, 66, 176, 5, 20); g.line("M26 181 H92", "#e4f0fc", .8);
    range(8, function (k) { g.rect(29 + k * 7.6, 208, 6, 22, "#8e98a2", .4); g.rect(30.4 + k * 7.6, 210, 3.2, 18, "#e8b050", .2); });
    fuelBridge(g, 24.4, 95, 176, 15, 47, 205, .75);
    var ar = g.room(22, 296, 82, 50, 30);
    g.clip(22, 246, 82, 50, function () { g.at(10, function () { var p = vpump(g, "sfpp", 40, 296, .8), h = heater(g, "sfph", 56, 276, 26, 6, 296, "#2a90c8"); g.tube([p.r, [52, p.r[1], 10], [52, 288, 10], [h.bl[0], 288, 10], h.bl], CW, 2.4); }); });
    // ---- 格納容器 ----
    g.path("M" + (X - R - 9) + " 318 V" + SP + " A" + (R + 9) + " 111 0 0 1 " + (X + R + 9) + " " + SP + " V318 Z", g.C, 1.4);
    var cv = "M" + (X - R) + " 272 V" + SP + " A" + R + " 102 0 0 1 " + (X + R) + " " + SP + " V272 Z";
    g.path(cv, g.CV, 1);
    g.clipd(cv, function () {
      // 奥の壁(円筒とドームの継ぎ目・床)
      g.path("M" + (X - R) + " 272 A" + R + " 30 0 0 1 " + (X + R) + " 272 Z", "#a9a597", .5);
      g.line("M" + (X - R) + " " + SP + " A" + R + " 34 0 0 1 " + (X + R) + " " + SP, "#8f897b", .7);
      [-.72, -.38, 0, .38, .72].forEach(function (u) { g.line("M" + (X + R * u) + " " + (SP - 34 * Math.sqrt(1 - u * u)) + " Q" + (X + R * u * .92) + " 60 " + X + " 30", "#b3ad9f", .6); });
      // ポーラクレーンの走行レール(奥半分)
      g.line("M" + (X - R + 2) + " 121 A" + (R - 2) + " 32 0 0 1 " + (X + R - 2) + " 121", "#4a5158", 3.2); g.line("M" + (X - R + 2) + " 120 A" + (R - 2) + " 32 0 0 1 " + (X + R - 2) + " 120", "#9aa4ac", 1.2);
    });
    var FL = 174, LF = 272, N = 236;
    // ---- 奥を通る配管: 主給水管 ----
    var sgR = X + 92, sgL = X - 92, RZ = 30, rR = X + 45.5, rL = X - 78.5;
    var stR = g.port("sgR.st", sgR, 139), stL = g.port("sgL.st", sgL, 139), fwR = g.port("sgR.fw", sgR + 17, 172), fwL = g.port("sgL.fw", sgL + 11.5, 175, 10);
    // ---- 内部コンクリート(切断面)と区画の奥 ----
    [[X - 112, X - 52], [X + 52, X + 112]].forEach(function (c) { g.room(c[0], LF, c[1] - c[0], LF - FL + 6, 30, "#c2bcae", "#9d9888"); });
    g.clip(X - 112, FL - 14, 232, LF - FL + 14, function () { g.tube([[X + 118, 190, 0], [X + 104, 190, 26], [X + 104, 213, 26], [sgL + 14, 213, 26], [sgL + 14, 175, 26], fwL], FEED, 2.6, { a: 1, n: "fwL" }); });
    g.rect(X - R, LF, R * 2, 28, g.C, 0, 0, "none"); g.line("M" + (X - R) + " " + LF + " H" + (X - 38) + " M" + (X + 38) + " " + LF + " H" + (X + R), "#000", .9);
    g.path("M" + (X - 26) + " 212 V294 H" + (X + 26) + " V212 Z", "#8d8778", .8);                                       // 原子炉キャビティ
    g.path("M" + (X - 44) + " " + FL + " V206 H" + (X - 26) + " V212 H" + (X + 26) + " V206 H" + (X + 44) + " V" + FL + " Z", "#bdb7a8", .8);   // 燃料取替キャビティ
    g.poly([[X - 44, 206], [X - 44 + 14, 198], [X + 44, 198], [X + 44, 206]], "#a9a597", .4);
    [-1, 1].forEach(function (d) {
      function bx(a, b, y0, y1) { g.cut(d < 0 ? X - b : X + a, y0, b - a, y1 - y0); }
      bx(26, 38, 212, LF + 22); bx(26, 52, 206, 213); bx(44, 52, FL, 206); bx(38, 52, 213, 222);
      bx(112, 118, 186, LF);
    });
    // ---- 左右のループ ----
    function loop(d) {
      var s = d < 0 ? sgL : sgR, r = d < 0 ? rL : rR, nm = d < 0 ? "L" : "R";
      // 支持脚
      [-9, 9].forEach(function (q) { g.rect(s + q - 1.5, 236, 3, LF - 236, "#59626a", .5); });
      g.at(RZ, function () {
        [-6, 6].forEach(function (q) { g.rect(r + q - 1, 241, 2, LF - 241, "#59626a", .4); });
        loop[nm] = vpump(g, "rcp" + nm, r, 243.7, .9, 24);
      });
      var pp = loop[nm], cn = g.port("rv.cold" + nm, X + d * 19 - 12 * OX, N, 12), hn = g.port("rv.hot" + nm, X + d * 19, N, 0), sh1 = g.port("sg" + nm + ".hot", s - d * 11, N, 0), so = g.port("sg" + nm + ".out", s + d * 4, 245, 0);
      g.hole(d < 0 ? X - 38 : X + 26, 221, 12, 20);
      var q = d < 0 ? pp.r : pp.l;
      g.tube([q, [X + d * 30 - 24 * OX, N, 24], cn], COLD, 3.6, { n: "cold" + nm, r: 4 });
      g.tube([so, [s + d * 4, 262, 0], [r, 262, RZ], pp.b], "#3a78c8", 3.8, { n: "xleg" + nm });
      g.tube([hn, sh1], HOT, 4.6, { n: "hot" + nm });
      // 蒸気発生器(中心の面で切断)
      var pr = g.dome(17, 150, 11, true).concat([[17, 178], [12, 188], [12, 230]], g.dome(12, 230, 16, false));
      if (d > 0) {
        g.revol(s, pr, { sec: 1.8 });
        g.clip(s - 10, 184, 20, 42, function () { range(4, function (k) { var a = 2 + k * 2.1; g.line("M" + (s - a) + " 226 V" + (194 + (3 - k) * 0) + " A" + a + " " + a + " 0 0 1 " + (s + a) + " 194 V226", "#e0b060", .8); }); });
        g.rect(s - 10.6, 226, 21.2, 3, "#8d969e", .5); g.line("M" + s + " 229 V244.5", "#c03018", 1.2);
        g.rect(s - 15, 176, 30, 6, g.WT, 0, 0, "none"); g.rect(s - 10, 182, 20, 12, g.WT, 0, 0, "none"); range(4, function (k) { var a = 2 + k * 2.1; g.line("M" + (s - a) + " 196 A" + a + " " + a + " 0 0 1 " + (s + a) + " 196", "#e0b060", .8); });
        range(5, function (k) { g.rect(s - 12.4 + k * 5.4, 164, 3.2, 11, "#c8ced4", .4); }); g.rect(s - 14, 162, 28, 1.8, "#8d969e", .4);
        range(6, function (k) { g.line("M" + (s - 12 + k * 4.4) + " 159 l2 -6", "#d8dde2", 1); });
      } else {
        g.revol(s, pr, {}); g.line("M" + (s - 17) + " 178 q17 5 34 0 M" + (s - 12) + " 188 q12 4 24 0 M" + (s - 12) + " 228 q12 4 24 0 M" + (s - 17) + " 152 q17 5 34 0", "#4a525a", .6);
        g.ell(s - 7, 208, 2.4, 3, "#8d969e", .5);
      }
    }
    loop(-1); loop(1);
    // 左の SG の主蒸気管(奥の壁沿いに、クレーンの下を右へ)と、壁の受け金物
    g.clipd(cv, function () {
      [X - 38, X + 6, X + 50].forEach(function (x) { g.at(66, function () { g.rect(x - 4, 146, 8, 3, "#59626a", .5); g.poly([[x - 3, 149], [x + 3, 149], [x, 154]], "#59626a", .4); }); });
      g.tube([stL, [sgL, 131.5, 0], [sgL + 6, 131.5, 10], [sgL + 6, 142.5, 60], [X + 62, 142.5, 60], [X + 109, 130.5, 20], [X + 109, 150, 20]], STEAM, 3.6, { b: 1, n: "msL", r: 6 });
    });
    // 加圧器(左)とサージ管
    var pz = X - 119; [-5, 5].forEach(function (q) { g.rect(pz + q - 1, 232, 2, LF - 232, "#59626a", .4); });
    g.revol(pz, g.dome(7.5, 172, 6, true).concat([[7.5, 230]], g.dome(7.5, 230, 6, false)), { sec: 1.4 });
    g.rect(pz - 6, 196, 12, 34, g.WT, 0, 0, "none"); g.path("M" + (pz - 6) + " 230 A6 4.6 0 0 0 " + (pz + 6) + " 230 Z", "#3f78b8", 0, "none"); g.line("M" + (pz - 6) + " 196 h12", "#e4f0fc", .8); range(3, function (k) { g.line("M" + (pz - 3 + k * 3) + " 233 V214", "#d87030", .9); });
    var sp = g.port("pzr.b", pz, 236);
    g.hole(X - 118, 264, 6, 6);
    g.tube([sp, [pz, 267, 0], [X - 47, 267, 0], [X - 47, N + 2, 0]], HOT, 2.4, { b: 1, n: "surge" });
    // ---- 原子炉容器 ----
    range(7, function (k) { var a = Math.abs(k - 3); g.rect(X - 10.6 + k * 3.2, 176 + a * .4, 2, 26, "#6a737c", .4); }); g.rect(X - 13, 183, 26, 2.4, "#8d969e", .5);
    g.revol(X, g.dome(18, 213, 14, true).concat([[19, 217], [19, 268]], g.dome(19, 268, 14, false)), { sec: 2.6 });
    g.rect(X - 23, 212, 8, 6, "#6a737c", .6); g.rect(X + 15, 212, 8, 6, "#6a737c", .6);
    g.rect(X - 16.4, 218, 32.8, 50, "#5f94cc", 0, 0, "none"); g.path("M" + (X - 16.4) + " 268 A16.4 11.4 0 0 0 " + (X + 16.4) + " 268 Z", "#4a80ba", 0, "none");
    g.rect(X - 13, 216, 26, 52, "#7fb0de", .5); g.line("M" + (X - 13) + " 216 V269 M" + (X + 13) + " 216 V269", "#59626a", 1.4);              // 炉心槽
    range(6, function (k) { g.rect(X - 10.4 + k * 3.8, 217, 1.8, 24, "#c8ced4", .3); }); g.rect(X - 12, 241, 24, 2, "#8d969e", .4);
    g.rect(X - 11.4, 244, 22.8, 21, "#e8b050", .5); range(7, function (k) { g.line("M" + (X - 8.6 + k * 2.9) + " 244 V265", "#a87020", .5); }); g.rect(X - 12, 265, 24, 2.4, "#8d969e", .4);
    [-1, 1].forEach(function (d) { g.rect(X + (d < 0 ? -19.5 : 12.6), N - 2.4, 7, 4.8, HOT, .4); });                                        // 出口ノズル
    // ---- 運転床(切断面) ----
    [[X - R, X - 118 + 6], [X - 74, X - 44], [X + 44, X + 74], [X + 112, X + R]].forEach(function (c) { g.cut(c[0], FL, c[1] - c[0], 6); });
    // ---- ポーラクレーン ----
    g.clipd(cv, function () { craneX(g, X - R + 7, X + R - 7, 121, { tx: X + 36, hook: 126, wl: X - R, wr: X + R, cab: X - 34 }); });
    // ---- 主蒸気管室(格納容器とタービン建屋の間) ----
    g.path("M374 318 V126 H432 V318 Z", g.C, 1.2);
    g.room(378, 206, 46, 72, 26); g.room(378, 296, 46, 82, 26);
    var T = turbineHall(g, { t: t, x0: 430, x1: 926, parts: [["HP", 42, "HP"], ["LP", 56, "LP"], ["LP", 56, "LP"], ["LP", 56, "LP"]], gen: 62, left: 130, msr: true, msrW: 62, msrX: 22, da: true, ms: 162, msFrom: [384, 162, 0], fw: 233, fwTo: [[401, 233, 0], [401, 190, 0], [X + 118, 190, 0], [X + 118, 172, 0], fwR], sv: 552 });
    // 主蒸気管(右の SG)・貫通部・隔離弁
    g.hole(X + R, 157, 12, 10);
    g.tube([stR, [sgR, 131, 0], [X + 112, 131, 0], [X + 112, 162, 0], [388, 162, 0]], STEAM, 4.4, { b: 1, n: "msR", r: 6 });
    g.tube([g.j(X + 120, 144, 0), [X + 120, 157, 0], [398, 157, 0], [403, 162, 0]], STEAM, 3.6, { b: 1, r: 4 });
    g.valve(394, 162, .9);
    g.tube([[408, 162, 0], [408, 143, 0]], STEAM, 2, { a: 1, b: 1 }); g.rect(405.4, 136, 5.2, 8, "#b9c1c8", .6);
    g.ports.push(Object.assign([408, 143, 0], { n: "msv" }));
    // ---- 主変圧器 ----
    var tr = trafo(g, "mt", 940, 300, 1);
    g.hole(918, 236, 8, 8); g.hole(T.gen.o[0] - 4, T.F, 8, T.sl);
    g.tube([T.gen.o, [T.gen.o[0], 240, 0], [933, 240, 0], [933, tr.lv[1], 3], tr.lv], IPB, 4.4, { n: "ipb" });
    // ---- 札 ----
    g.call(X - 80, 116.5, 20, 34, t("ポーラクレーン", "POLAR CRANE"), "start");
    g.call(sgL, 160, 20, 52, t("蒸気発生器 ×4", "STEAM GEN ×4"), "start");
    g.call(93, 162, 4, 74, t("ピットクレーン", "PIT CRANE"), "start"); g.call(62, 192, 4, 100, t("使用済燃料ピット", "FUEL PIT"), "start");
    g.call(X + 92, 62, 372, 40, t("格納容器 PCCV", "CONTAINMENT (PCCV)"), "start");
    g.call(X + 8, 180, 372, 60, t("制御棒駆動装置 CRDM", "CRDM"), "start");
    g.call(394, 154, 372, 77, t("主蒸気隔離弁 MSIV", "MSIV"), "start");
    g.row(321.5, 60, 428, [[pz, 226, t("加圧器", "PRESSURIZER")], [rL + RZ * OX, 230, t("一次冷却材ポンプ ×4", "RCP ×4")], [X - 17, 262, t("原子炉容器", "REACTOR VESSEL")], [X + 6, 256, t("炉心 燃料集合体 193体", "CORE 193 FA")]]);
    hallLabels(g, T, { y1: 77, x0: 468, x1: 930 });
    g.call(958, 268, 994, 224, t("主変圧器", "TRANSFORMER"), "end");
    g.dvs(560, 44, 96, [[t("一次冷却材圧力", "RCS PRESS"), "15.5", "MPa"], [t("主蒸気圧力", "SG PRESS"), "6.9", "MPa"], [t("原子炉熱出力", "THERMAL"), "3411", "MWt"], [t("電気出力", "OUTPUT"), "1150", "MWe"]]);
    return g;
  }
  /* ---------- 3号機 BWR-5(Mark II 型格納容器) ----------
   * 円すい台形のドライウェルの下に円筒形のウェットウェル。間はダイヤフラムフロアで、ベント管がプールの水の中まで下りる。
   * 原子炉圧力容器は円筒形のペデスタルで支える。内部は上から 蒸気乾燥器・気水分離器・炉心(シュラウドの中)・ジェットポンプ(シュラウドの外)。
   * 主蒸気管は容器の上部から下りて、格納容器の内と外の隔離弁を通り、主蒸気管トンネルからタービン建屋へ。 */
  function bwr(en) {
    var g = G("b3", en), t = g.t, X = 252, i;
    g.title(t("原子炉建屋・タービン建屋 断面(BWR-5 Mark II)", "REACTOR / TURBINE BUILDING SECTION (BWR-5 MARK II)"));
    g.ground(300);
    g.path("M96 318 V41 H432 V318 Z", g.C, 1.4);
    // ---- 運転階(天井クレーン・燃料取替機) ----
    var up = g.room(104, 86, 320, 37, 34); g.pilasters(up, 60);
    g.clip(104, 49, 320, 37, function () {
      g.at(6, function () { craneX(g, 107, 416, 68, { s: .64, tx: 208, hook: 71, wl: 104 - 6 * OX, wr: 424 - 6 * OX, cab: 126 }); });
    });
    // ---- 使用済燃料プール(右)・機器仮置プール(左) ----
    [[308, 58, 144], [140, 50, 122]].forEach(function (q) { g.rect(q[0], 86, q[1], q[2] - 86, "#5f88b4", .9); g.rect(q[0], 91, q[1], q[2] - 91, g.WT, 0, 0, "none"); g.line("M" + q[0] + " 91 h" + q[1], "#e4f0fc", .9); });
    range(7, function (k) { g.rect(311 + k * 7.6, 122, 6, 20, "#8e98a2", .4); g.rect(312.4 + k * 7.6, 124, 3.2, 16, "#e8b050", .2); });
    poolTop(g, 308, 58, 86, 5, 20); poolTop(g, 140, 50, 86, 5, 20); g.line("M308 91 h58 M140 91 h50", "#e4f0fc", .9);
    fuelBridge(g, 304, 371, 86, 11, 338, 120, .66);
    // ---- 原子炉ウェル(遮へいプラグでふた) ----
    g.rect(X - 30, 86, 60, 22, "#8d8778", .8);
    g.box(X - 33, 86, 66, 4, 14, "#b8b2a2", .6); g.rect(X - 30, 86, 60, 5, "#c4beb0", .6); g.line("M" + X + " 82 V91 M" + (X - 16) + " 86 V91 M" + (X + 16) + " 86 V91", "#6b6557", .5);
    // ---- 格納容器の内側(ドライウェル + ウェットウェル) ----
    function half(y) { return 27 + (y - 104) * 36 / 122; }                      // ドライウェル内面の半径
    var DW = "M" + (X - half(104)) + " 104 L" + (X - half(226)) + " 226 H" + (X + half(226)) + " L" + (X + half(104)) + " 104 Z", WX = half(226);
    g.path(DW, g.CV, 1); g.path("M" + (X - WX) + " 233 V302 H" + (X + WX) + " V233 Z", g.CV, 1);
    g.clipd(DW, function () { [0.35, .7].forEach(function (u) { [-1, 1].forEach(function (d) { g.line("M" + (X + d * half(104) * u) + " 104 L" + (X + d * half(226) * u) + " 226", "#a9a395", .5); }); }); g.path("M" + (X - WX) + " 226 A" + WX + " 9 0 0 1 " + (X + WX) + " 226 Z", "#a9a597", .4); });
    // プールの水・ベント管
    g.rect(X - WX, 264, WX * 2, 38, g.WT, 0, 0, "none"); g.line("M" + (X - WX) + " 264 H" + (X + WX), "#e4f0fc", 1);
    // ドライウェルの上ぶた(鋼製)
    g.path("M" + (X - 27) + " 106 Q" + (X - 26) + " 93 " + X + " 92 Q" + (X + 26) + " 93 " + (X + 27) + " 106 L" + (X + 24.6) + " 106 Q" + (X + 23) + " 95.6 " + X + " 94.6 Q" + (X - 23) + " 95.6 " + (X - 24.6) + " 106 Z", CUT, .7);
    g.rect(X - 31, 104, 7, 4, "#6a737c", .5); g.rect(X + 24, 104, 7, 4, "#6a737c", .5);
    // ---- 周りの部屋 ----
    var A = g.room(104, 176, 66, 44, 24), Bq = g.room(104, 228, 56, 44, 24), Cq = g.room(104, 300, 66, 64, 24), TN = g.room(332, 202, 92, 44, 24), EQ = g.room(334, 300, 90, 88, 28), FP = g.room(376, 146, 48, 48, 22);
    // 水圧制御ユニット HCU(左)→ 制御棒駆動機構
    g.clip(104, 184, 56, 44, function () { [14, 2].forEach(function (z) { g.at(z, function () { range(5, function (k) { g.rect(108 + k * 8, 224, 6, 4, "#59626a", .4); g.vcyl(111 + k * 8, 200, 224, 2.4, { k: .3, w: .6, f: k % 2 ? g.M : "#c89038" }); }); }); }); });
    // 電気品室(左上): 金属閉鎖形の配電盤
    g.clip(104, 132, 66, 44, function () { g.at(4, function () { range(5, function (k) { g.box(110 + k * 11, 176, 11, 26, 12, "#aab4a8", .6); g.rect(112 + k * 11, 153, 7, 4, "#33393f", .3); g.rect(113 + k * 11, 160, 1.6, 1.6, k % 2 ? "#30a050" : "#d03020", .2); g.line("M" + (112 + k * 11) + " 168 h7 M" + (112 + k * 11) + " 171 h7", "#59626a", .5); }); }); });
    // 残留熱除去系: プール → ポンプ → 熱交換器 → プール
    var rp, st = g.port("rhr.st", X - WX + 8, 294);
    rp = vpump(g, "rhr", 126, 300, .92, 22);
    g.revol(154, g.dome(6.5, 252, 5, true).concat([[6.5, 284]], g.dome(6.5, 284, 5, false)), {}); [-4, 4].forEach(function (q) { g.rect(154 + q - 1, 286, 2, 14, "#59626a", .4); });
    var hx = { t: g.port("rhx.t", 154, 247), b: g.port("rhx.r", 160.5, 262) };
    // ---- コンクリートの格納容器壁(切断面) ----
    [-1, 1].forEach(function (d) {
      g.cutp([[X + d * half(104), 104], [X + d * WX, 226], [X + d * WX, 302], [X + d * (WX + 11), 302], [X + d * (WX + 11), 226], [X + d * (half(104) + 11), 108], [X + d * 38, 108], [X + d * 38, 104]]);
    });
    g.cut(X - WX, 226, WX * 2, 7);
    // ペデスタル(下は基礎まで)と CRD のハウジング
    g.rect(X - 14, 216, 28, 86, "#a39d8e", .6); g.rect(X - 14, 264, 28, 38, g.WT, 0, 0, "none"); g.line("M" + (X - 14) + " 264 h28", "#e4f0fc", .8); g.rect(X - 14, 226, 28, 7, g.C, .8);
    g.cut(X - 20, 214, 6, 88); g.cut(X + 14, 214, 6, 88);
    [-52, -42, -30, 30, 42, 52].forEach(function (q) { g.rect(X + q - 1.9, 224, 3.8, 62, g.M, .7); g.ell(X + q, 224.4, 3, 1, "#33393f", .5); });
    // 制御棒駆動水の配管(HCU → 容器の下)
    g.hole(X - WX - 11, 216, 12, 8);
    [0, 3].forEach(function (k) { g.tube([g.port("hcu" + k, 151, 217 + k), [X - 20, 217 + k, 0], g.port("crd" + k, X - 11, 217 + k)], "#9aa4ac", 1.4, { nofl: 1 }); });
    // ---- 再循環系(ポンプ 2 台) ----
    var M1 = {}; [-1, 1].forEach(function (d) {
      var n = d < 0 ? "A" : "B", px = X + d * 40, rs = g.port("rv.rs" + n, X + d * 17, 196), rd = g.port("rv.rd" + n, X + d * 17, 182);
      g.rect(px - 7, 222, 14, 4, "#59626a", .4);
      var p = M1[n] = vpump(g, "prcp" + n, px, 218, .56, 22);
      [-4, 4].forEach(function (q) { g.rect(px + q - .8, 216, 1.6, 7, "#59626a", .3); });
      g.tube([rs, [X + d * 25, 196, 0], [X + d * 25, 221.4, 0], [px, 221.4, 0], p.b], COLD, 2.6, { r: 3, n: "rs" + n });
      var q = d < 0 ? p.r : p.l;
      g.tube([q, [X + d * 31, q[1], 0], [X + d * 31, 182, 0], rd], "#3a78c8", 2.6, { r: 3, n: "rd" + n });
    });
    // ---- 主蒸気・給水(格納容器を貫通) ----
    var nz = g.port("rv.ms", X + 17, 128), fz = g.port("rv.fw", X + 17, 152);
    g.hole(X + 44, 167, 22, 9); g.hole(X + 50, 184, 22, 7); g.hole(424, 167, 8, 9); g.hole(424, 184, 8, 7);
    var T = turbineHall(g, { t: t, x0: 432, x1: 928, parts: [["HP", 42, "HP"], ["LP", 57, "LP"], ["LP", 57, "LP"], ["LP", 57, "LP"]], gen: 62, left: 124, msr: true, msrW: 68, msrX: 22, ms: 172, msFrom: [380, 172, 0], fw: 188, fwTo: [[X + 32, 188, 0], [X + 32, 152, 0], fz], sv: 546 });
    g.tube([nz, [X + 24, 128, 0], [X + 24, 172, 0], [382, 172, 0]], STEAM, 4.4, { b: 1, n: "ms", r: 5 });
    g.valve(X + 39, 172, .75); g.valve(346, 172, .95); g.valve(366, 188, .7, "#3070d0");
    // ---- 原子炉圧力容器(中心の面で切断) ----
    range(6, function (k) { g.rect(X - 11 + k * 4, 215, 2, 9 + (k % 2) * 2, "#59626a", .3); });
    g.revol(X, g.dome(17, 119, 14, true).concat([[17, 204]], g.dome(17, 204, 13, false)), { sec: 2 });
    g.rect(X - 19.5, 117, 5, 4.4, "#6a737c", .5); g.rect(X + 14.5, 117, 5, 4.4, "#6a737c", .5);
    g.rect(X - 15, 146, 30, 58, "#6fa3d8", 0, 0, "none"); g.path("M" + (X - 15) + " 204 A15 11 0 0 0 " + (X + 15) + " 204 Z", "#4a80ba", 0, "none"); g.line("M" + (X - 15) + " 146 h30", "#e4f0fc", .8);
    range(6, function (k) { g.poly([[X - 12 + k * 4.2, 123], [X - 9.6 + k * 4.2, 123], [X - 9.6 + k * 4.2, 135], [X - 12 + k * 4.2, 135]], "#c8ced4", .3); g.line("M" + (X - 11.4 + k * 4.2) + " 125 l1.2 2.4 l-1.2 2.4 l1.2 2.4", "#59626a", .4); }); g.rect(X - 13.5, 135, 27, 1.6, "#8d969e", .4);
    range(5, function (k) { g.rect(X - 10.2 + k * 4.4, 139, 2.8, 12, "#d3d9de", .35); g.line("M" + (X - 8.8 + k * 4.4) + " 151 V159", "#59626a", 1); });
    g.path("M" + (X - 12) + " 164 Q" + X + " 153 " + (X + 12) + " 164 Z", "#8d969e", .5);
    g.rect(X - 12, 163, 24, 38, "#5a8cc4", .3); g.line("M" + (X - 12) + " 163 V201 M" + (X + 12) + " 163 V201", "#4a5158", 1.3);
    range(5, function (k) { g.rect(X - 9 + k * 4, 191, 1.8, 13, "#8d969e", .3); });
    g.rect(X - 10.8, 167, 21.6, 23, "#e8b050", .5); range(6, function (k) { g.line("M" + (X - 7.7 + k * 3.1) + " 167 V190", "#a87020", .5); });
    [-1, 1].forEach(function (d) { g.rect(X + d * 13.6 - .9, 172, 1.8, 24, "#30a050", .3); g.line("M" + (X + d * 15) + " 182 H" + (X + d * 13.6) + " V172", "#30a050", .9); });
    // ---- 配管(手前): RHR・ECCS ----
    g.hole(X - WX - 11, 290, 11, 7);
    g.tube([st, [146, 294, 0], [146, rp.r[1], 0], rp.r], CW, 2.8, { n: "rhr-s", r: 3 }); g.rect(X - WX + 6, 291, 7, 6, g.GR, .6);
    g.tube([rp.l, [112, rp.l[1], 0], [112, 243, 0], [154, 243, 0], hx.t], CW, 2.6, { n: "rhr-d", r: 3 });
    g.hole(X - WX - 11, 249, 11, 6);
    g.tube([hx.b, [167, 262, 0], [167, 252, 0], [X - WX + 9, 252, 0], g.port("rhr.sp", X - WX + 9, 259)], CW, 2.4, { n: "rhr-r", r: 3 });
    // 右の ECCS ポンプ(炉心スプレイ): プール → ポンプ → 原子炉
    var hs = g.port("hpcs.st", X + WX - 8, 294), hp = vpump(g, "hpcs", 384, 300, 1.05, 28);
    g.hole(X + WX, 290, 11, 7); g.rect(X + WX - 13, 291, 7, 6, g.GR, .6);
    g.tube([hs, [356, 294, 0], [356, hp.l[1], 0], hp.l], CW, 2.8, { n: "cs-s", r: 3 });
    var sz = g.port("rv.cs", X + 17, 160);
    g.hole(X + 58, 213, 14, 6);
    g.tube([hp.r, [402, hp.r[1], 0], [402, 226, 0], [346, 226, 0], [346, 216, 0], [X + 29, 216, 0], [X + 29, 160, 0], sz], CW, 2.2, { n: "cs-d", r: 3 });
    // 燃料プール冷却(右上)
    g.clip(376, 98, 48, 48, function () { g.at(6, function () { var h = heater(g, "fpc", 384, 120, 26, 5.4, 146, "#2a90c8"), p = hpump(g, "fpcp", 384, 146, .55, 1); g.tube([p.d, [p.d[0], 130, 6], [h.bl[0], 130, 6], h.bl], CW, 2);
      g.tube([g.j(376 - 6 * OX, 128, 6), [380, 128, 6], [380, p.s[1], 6], p.s], CW, 2, { r: 2 }); g.tube([h.tl, [h.tl[0], 110, 6], g.j(376 - 6 * OX, 110, 6)], CW, 2, { r: 2 }); }); });
    [128, 110].forEach(function (y) { g.hole(366, y - 1.8 - 2.4, 10, 4.8); g.tube([g.port("sfp" + y, 366, y - 1.8), g.j(376, y - 1.8, 0)], CW, 2, { r: 2 }); });
    // ---- 主変圧器 ----
    var tr = trafo(g, "mt", 940, 300, 1);
    g.hole(920, 236, 8, 8); g.hole(T.gen.o[0] - 4, T.F, 8, T.sl);
    g.tube([T.gen.o, [T.gen.o[0], 240, 0], [934, 240, 0], [934, tr.lv[1], 3], tr.lv], IPB, 4.4, { n: "ipb" });
    // ---- 札 ----
    g.col(4, 56, 19, [[X - 16, 114, t("原子炉圧力容器", "RPV")], [X - 9, 129, t("蒸気乾燥器", "STEAM DRYER")], [X - 8, 144, t("気水分離器", "SEPARATORS")], [X - 6, 178, t("炉心 764体", "CORE 764 FA")], [X - 13.6, 190, t("ジェットポンプ ×20", "JET PUMP ×20")], [X - 40, 200, t("再循環ポンプ ×2", "RECIRC ×2")], [122, 210, t("水圧制御 HCU", "HCU")], [X - 9, 221, t("制御棒駆動 CRD", "CRD ×185")], [150, 266, t("RHR 熱交換器", "RHR HX")], [X - 52, 256, t("ベント管", "VENT PIPES")], [X - 40, 282, t("サプレッションプール", "SUPPR. POOL")]]);
    g.row(30, 150, 520, [[176, 63, t("天井クレーン", "CRANE")], [X + 8, 87, t("遮へいプラグ", "SHIELD PLUG")], [352, 74, t("燃料取替機", "REFUELING M/C")], [358, 104, t("使用済燃料プール", "SPENT FUEL POOL")]]);
    g.row(321.5, 200, 430, [[X + 40, 228, t("ダイヤフラムフロア", "DIAPHRAGM FL.")], [384, 270, t("ECCS ポンプ", "ECCS PUMPS")]]);
    g.call(346, 165, 440, 58, t("主蒸気隔離弁 MSIV", "MSIV"), "start");
    hallLabels(g, T, { y1: 77, x0: 436, x1: 930 });
    g.call(958, 268, 994, 224, t("主変圧器", "TRANSFORMER"), "end");
    g.dvs(620, 44, 104, [[t("原子炉圧力", "RPV PRESS"), "7.07", "MPa"], [t("原子炉熱出力", "THERMAL"), "3293", "MWt"], [t("電気出力", "OUTPUT"), "1098", "MWe"]]);
    return g;
  }
  /* ---------- 8号機 N600-16.7/538/538(微粉炭焚き ドラム型 再熱) ----------
   * 左から 煙突 ← 脱硫 ← 誘引通風機 ← 電気集じん ← 空気予熱器 ← 脱硝 ← ボイラ(π 形)・バンカ棟・タービン建屋。
   * 給水: 給水ポンプ → 高圧加熱器 → 節炭器 → ドラム → 降水管 → 火炉の水壁 → ドラム。
   * 蒸気: ドラム → 一次過熱器 → プラテン過熱器 → 最終過熱器 → 高圧タービン → 低温再熱 → 一次再熱器 → 最終再熱器 → 中圧 → 低圧。
   * 石炭: バンカ → 給炭機 → ミル → 微粉炭管 → バーナ 5 段。空気: 押込通風機 → 空気予熱器 → 風箱・ミル。 */
  function steam(en) {
    var g = G("b4", en), t = g.t, i;
    g.title(t("ボイラ・タービン建屋 断面(600MW 微粉炭焚き)", "BOILER / TURBINE SECTION (600MW COAL)"));
    g.ground(300);
    var SHC = "#d81010", RHC = "#e04878", HRH = 121, MS = 128, CRH = 135.5, FW = 142, FX = 418, FR = 488, RF = 84;
    function coil(x0, x1, y0, y1, n, c) { // 水平の管の束(下から入り、上へ)
      var d = "M" + x1 + " " + y1, k, dy = (y1 - y0) / n; for (k = 0; k < n; k++) d += " H" + (k % 2 ? x1 - 1.5 : x0 + 1.5) + " V" + f1(y1 - dy * (k + 1)); d += " H" + (n % 2 ? x1 : x0);
      g.line(d, "#222", 2.5); g.line(d, c, 1.5);
    }
    function pend(x0, x1, y0, y1, n, c) { var s = (x1 - x0) / (n - .5); range(n, function (k) { var a = x0 + k * s, d = "M" + f1(a) + " " + y0 + " V" + y1 + " H" + f1(a + s / 2) + " V" + y0; g.line(d, "#222", 2.6); g.line(d, c, 1.6); }); }
    function hdr(n, x, y, c) { g.ell(x, y, 3, 3, "#222", 0, "none"); g.ell(x, y, 2.3, 2.3, c, .4); return g.port(n, x, y - 2.6); }
    // ---- 煙突 ----
    g.path("M7 300 L11 27 A7 2 0 0 1 25 27 L29 300 A11 3 0 0 1 7 300 Z", g.CV, .9); g.ell(18, 27, 7, 2, "#4a4640", .8); [40, 58, 76].forEach(function (y) { var u = (y - 27) / 273 * 4; g.path("M" + f1(11 - u) + " " + y + " q7 2.4 " + f1(14 + 2 * u) + " 0 v7 q-7 2.4 " + f1(-14 - 2 * u) + " 0 Z", "#c84830", .4); });
    // ---- ボイラの鉄骨(後ろの列) ----
    g.at(34, function () { [306, 404, 500].forEach(function (x) { g.rect(x, 30, 4, 280, "#7f8a94", .4); }); [96, 158, 216, 268].forEach(function (y) { g.rect(306, y, 198, 2.4, "#8a949c", .3); }); g.line("M308 96 L404 158 M404 158 L500 216 M308 216 L404 268", "#9aa4ac", .8); });
    // ---- 炉の後ろを通る管: 低温再熱・給水・熱風ダクト ----
    var eI = g.port("eco.i", 376, 186), rI = g.port("ltrh.i", 376, 150), aT = g.port("gah.at", 290, 214), wb = g.port("wb.b", 492, 224);
    g.tube([aT, [290, 206, 0], [396, 206, 0], [396, 231, 0], [492, 231, 0], wb], AIR, 6.4, { r: 6, n: "hotair" });
    g.tube([[518, FW, 0], [398, FW, 0], [398, 186, 0], eI], FEED, 3.4, { a: 1, r: 4, n: "fw-eco" });
    g.tube([[518, CRH, 0], [385, CRH, 0], [385, 150, 0], rI], RHT, 3.6, { a: 1, r: 4, n: "crh-b" });
    // ---- 火炉・横置き煙道・後部煙道(手前の壁を取り払う) ----
    var FU = "M" + FX + " " + RF + " H" + FR + " V226 L" + (FR - 25) + " 262 H" + (FX + 25) + " L" + FX + " 226 V136 L" + (FX + 9) + " 128 L" + FX + " 122 Z";
    g.path("M" + (FX - 3) + " " + (RF - 3) + " H" + (FR + 3) + " V227 L" + (FR - 23) + " 265 H" + (FX + 23) + " L" + (FX - 3) + " 227 V136 L" + (FX + 5) + " 128 L" + (FX - 3) + " 123 Z", CUT, .9);
    g.path(FU, "#8a4a28", .5);
    g.clipd(FU, function () { range(24, function (k) { g.line("M" + (FX + k * 3) + " " + RF + " V264", k % 2 ? "#c07040" : "#5a2c14", 1.3); }); g.ell(453, 196, 36, 48, g.f || "url(#" + g.pre + "f)", 0, "none"); });
    // 横置き煙道と後部煙道
    g.path("M314 " + (RF - 3) + " H" + (FX + 1) + " V135 H379 V199 H314 Z", CUT, .9); g.path("M317 " + RF + " H" + (FX + 1) + " V132 H376 V196 H317 Z", "#a09484", .5);
    g.poly([[317, 196], [327, 190.5], [376, 190.5], [376, 196]], "#8a7e6c", .3); g.rect(317, RF, 9, 106, "#b8ac9a", .3);
    g.poly([[FX - 3, 123], [FX + 7, 128.5], [FX - 3, 136]], CUT, .6); g.rect(FX - 4, RF + .3, 5, 38, "#a09484", 0, 0, "none"); g.rect(313, 183.6, 4.6, 10.8, FLUE, 0, 0, "none");
    g.rect(346, RF, 2, 72, CUT, .5);                                                                                          // 並列煙道の仕切り(蒸気冷却壁)
    // 火炎
    [168, 180, 192, 204, 216].forEach(function (y) { g.path("M" + FR + " " + y + " Q" + (FR - 14) + " " + (y - 5) + " " + (FR - 30) + " " + (y - 1) + " Q" + (FR - 14) + " " + (y + 5) + " " + FR + " " + y + " Z", "#ffe070", 0, "none"); g.path("M" + FX + " " + y + " Q" + (FX + 14) + " " + (y - 5) + " " + (FX + 26) + " " + (y - 1) + " Q" + (FX + 14) + " " + (y + 5) + " " + FX + " " + y + " Z", "#ffd050", 0, "none"); });
    // ---- 伝熱面 ----
    range(5, function (k) { g.rect(444 + k * 8.6, RF, 4.4, 42, "#a01818", .6); g.line("M" + f1(446.2 + k * 8.6) + " " + RF + " v41", "#e06050", .6); });
    pend(424, 437, RF, 122, 2, SHC); pend(384, 412, RF, 124, 4, RHC);
    coil(319, 344.5, 94, 152, 9, SHC); coil(349.5, 376, 96, 150, 9, RHC); coil(319, 376, 162, 186, 5, "#3070d0");
    // ---- 天井の上: 管寄せとつなぎの管 ----
    [330, 366, 392, 408, 432, 452, 470].forEach(function (x) { g.line("M" + x + " 30 V" + (RF - 3), "#59626a", 1); });         // 吊り棒
    var H = { lso: hdr("lso", 322, 79, SHC), lro: hdr("lro", 374, 79, RHC), fri: hdr("fri", 386, 79, RHC), fro: hdr("fro", 411, 79, RHC), fso: hdr("fso", 424, 79, SHC), fsi: hdr("fsi", 433, 79, SHC), pso: hdr("pso", 443, 79, SHC), psi: hdr("psi", 453, 79, SHC), wwh: hdr("wwh", 487, 79, "#e08030") };
    g.line("M319 94 V84", "#222", 2.5); g.line("M319 94 V82", SHC, 1.5); g.line("M349.5 96 V88 H374 V84", "#222", 2.5); g.line("M349.5 96 V88 H374 V82", RHC, 1.5);
    var DR = [470, 60, 11];
    var dT = g.port("drum.t", 470, 49), dL = g.port("drum.l", 459.4, 63), dR = g.port("drum.r", 480.8, 62), dB = g.port("drum.b", 473, 70.6);
    g.tube([dT, [470, 45, 0], [347, 45, 0], g.port("ltsh.i", 347, 81)], SHC, 2.8, { r: 4, n: "drum-ltsh" });
    g.tube([g.port("eco.o", 340, 81), [340, 74, 0], [340, 62.6, 0], dL], "#3070d0", 2.8, { r: 4, n: "eco-drum" }); g.line("M340 84 V162", "#222", 2.4); g.line("M340 84 V162", "#3070d0", 1.4);
    g.tube([H.lso, [322, 69, 0], [453, 69, 0], H.psi], SHC, 2.8, { r: 3, n: "ltsh-psh" });
    g.tube([H.lro, [374, 73.4, 0], [386, 73.4, 0], H.fri], RHC, 2.6, { r: 2, n: "ltrh-frh" }); g.tube([H.pso, [443, 73.4, 0], [433, 73.4, 0], H.fsi], SHC, 2.6, { r: 2, n: "psh-fsh" });
    g.tube([H.wwh, [487, 62, 0], dR], "#e08030", 2.8, { r: 3, n: "ww-drum" });
    g.tube([dB, [473, 76, 0], [500, 76, 0], [500, 269, 0], [470, 269, 0], g.port("lh", 463, 265)], "#3070d0", 3.6, { r: 4, n: "downcomer" });
    [2, 24].forEach(function (z) { g.at(z, function () { g.line("M" + (DR[0] - 9) + " 30 V58 M" + (DR[0] + 9) + " 30 V58", "#59626a", 1); }); });
    g.dcyl(DR[0], DR[1], DR[2], 28, { end: CUT }); g.ell(DR[0], DR[1], 9.4, 9.4, g.I, .4); g.path("M460.7 61 A9.4 9.4 0 0 0 479.3 61 Z", g.WT, 0, "none"); g.line("M460.8 61 h18.4", "#e4f0fc", .8);
    // 主蒸気・高温再熱: ボイラの天井 → バンカ棟を通ってタービンへ
    g.tube([H.fro, [411, 36, 0], [513, 36, 0], [513, HRH, 0], [519, HRH, 0]], RHC, 3.8, { b: 1, r: 5, n: "hrh-b" }); g.tube([H.fso, [424, 41, 0], [507, 41, 0], [507, MS, 0], [519, MS, 0]], STEAM, 3.8, { b: 1, r: 5, n: "ms-b" });
    // 風箱・バーナ・灰の処理
    g.rect(FR + .5, 160, 8, 64, "#7fa8c0", .8); [168, 180, 192, 204, 216].forEach(function (y) { g.rect(FR - 1, y - 2.4, 10, 4.8, "#59626a", .5); }); g.rect(FX - 8.5, 160, 8, 64, "#7fa8c0", .8);
    [168, 180, 192, 204, 216].forEach(function (y) { g.rect(FX - 9, y - 2.4, 10, 4.8, "#59626a", .5); });
    g.box(434, 288, 38, 13, 10, "#7a848e", .7); g.rect(437, 278, 32, 5, "#3a6a98", .4); [438, 464].forEach(function (x) { g.rect(x, 288, 3, 12, "#59626a", .4); }); g.poly([[443, 265], [463, 265], [461, 276], [445, 276]], "#6a5f54", .6);
    // 手前の鉄骨と屋根
    [300, 512].forEach(function (x) { g.rect(x, 30, 3.4, 270, "#8a949c", .5); }); g.box(296, 30, 222, 6, 34, "#8a949c", .9);
    // ---- 後部煙道 → 脱硝 → 空気予熱器 ----
    var sT = g.port("scr.t", 271, 108), gT = g.port("gah.gt", 256, 214), gB = g.port("gah.gb", 256, 242), aB = g.port("gah.ab", 290, 242);
    g.tube([g.port("bp.o", 315, 189), [306, 189, 0], [306, 96, 0], [271, 96, 0], sT], FLUE, 10, { r: 8, nofl: 1, n: "gas-scr" });
    [250, 288].forEach(function (x) { g.rect(x, 176, 3, 124, "#8a949c", .4); });
    g.poly([[264, 108], [278, 108], [295, 120], [247, 120]], "#9aa4ae", .8); g.box(247, 180, 48, 60, 12, "#a8b2ba", .8); [128, 144, 160].forEach(function (y) { g.rect(251, y, 40, 11, "#5a4a30", .5); range(13, function (k) { g.line("M" + (253 + k * 3) + " " + (y + 1) + " v9", "#c8a868", 1); }); });
    g.poly([[247, 180], [295, 180], [266, 198], [247, 198]], "#9aa4ae", .8); g.rect(249, 198, 14, 16, FLUE, .8);
    g.vcyl(273, 216, 240, 27, { k: .16, top: "#8d969e" }); g.rect(271.5, 213, 3, 31, "#59626a", .5); range(8, function (k) { if (k !== 4 && k !== 3) g.rect(249 + k * 6.2, 223, 4, 16, "#c8a868", .3); }); g.rect(268, 246, 11, 5, "#59626a", .4); [252, 268, 290].forEach(function (x) { if (x !== 252 && x !== 290) g.rect(x + 3, 250, 5, 50, "#8a949c", .4); });
    g.rect(249, 212, 14, 4, "#59626a", .4); g.rect(283, 212, 14, 4, "#59626a", .4); g.rect(249, 242, 14, 3, "#59626a", .4); g.rect(283, 242, 14, 3, "#59626a", .4);
    // 押込通風機 FDF
    g.rect(318, 293, 46, 7, "#b8b2a2", .6); g.hcyl(322, 342, 282, 9, {}); g.path("M342 273 L352 268 V296 L342 291 Z", g.MV, .8); g.ell(352, 282, 4, 14, "#33393f", .8); g.ell(352, 282, 1.6, 5, "#c8ced4", .5); g.rect(327, 290, 10, 4, "#59626a", .4); g.rect(346, 292, 4, 3, "#59626a", .4);
    g.tube([g.port("fdf.o", 319.4, 282), [290, 282, 0], aB], AIR, 6.4, { r: 6, n: "fdf-gah" });
    // ---- 電気集じん装置 ESP ----
    var eIn = g.port("esp.i", 226, 206), eOut = g.port("esp.o", 111, 206);
    g.tube([gB, [256, 260, 0], [234, 260, 0], [234, 206, 0], eIn], FLUE, 9, { r: 7, nofl: 1, n: "gas-esp" });
    [128, 164, 204].forEach(function (x) { g.at(16, function () { g.rect(x, 230, 3.4, 70 + 4, "#7f8a94", .4); }); });
    g.poly([[212, 178], [226, 199], [226, 213], [212, 236]], "#8a949c", .8); g.box(124, 236, 88, 60, 22, "#a8b2ba", .9); g.rect(128, 182, 80, 50, "#4a525a", .6);
    range(13, function (k) { g.line("M" + (132 + k * 6) + " 185 V229", k % 2 ? "#e0d070" : "#c8ced4", k % 2 ? .8 : 1.8); }); [140, 168, 194].forEach(function (x) { g.at(10, function () { g.box(x, 176, 9, 7, 8, "#7e8890", .5); }); });
    g.poly([[124, 178], [111, 199], [111, 213], [124, 236]], "#8a949c", .8);
    range(4, function (k) { var x = 124 + k * 22; g.poly([[x, 236], [x + 22, 236], [x + 13, 254], [x + 9, 254]], "#8a949c", .7); }); g.rect(126, 254, 84, 4, "#59626a", .5);
    [126, 166, 206].forEach(function (x) { g.rect(x, 236, 3.4, 64, "#8a949c", .5); });
    // ---- 誘引通風機 IDF・排煙脱硫 FGD ----
    g.rect(80, 293, 26, 7, "#b8b2a2", .6);
    g.tube([eOut, [104, 206, 0], [104, 262, 0], g.port("idf.i", 99, 268)], FLUE, 9, { r: 7, nofl: 1, n: "gas-idf" });
    g.dcyl(92, 280, 11, 12, {}); g.ell(92, 280, 5, 5, "#59626a", .6); g.ell(92, 280, 1.8, 1.8, "#c8ced4", .4); g.rect(86, 289, 12, 5, "#59626a", .4);
    g.tube([g.port("idf.o", 85, 271), [81, 262, 0], [81, 240, 0], g.port("fgd.i", 74, 240)], FLUE, 9, { r: 7, nofl: 1, n: "gas-fgd" });
    var fo = g.port("fgd.o", 59, 116);
    g.revol(59, [[7, 116], [15, 126], [15, 299]], { sec: 1.4 }); g.rect(45.4, 256, 27.2, 41.6, g.WT, 0, 0, "none"); g.line("M45.4 256 h27.2", "#e4f0fc", .8);
    [168, 184, 200].forEach(function (y) { g.line("M46 " + y + " H72", "#222", 2.4); g.line("M46 " + y + " H72", "#2a90c8", 1.4); range(4, function (k) { g.line("M" + (49 + k * 6.6) + " " + (y + 2) + " l-2 6 M" + (49 + k * 6.6) + " " + (y + 2) + " l2 6", "#7fc0e8", .6); }); }); g.line("M46 146 l4 5 4 -5 4 5 4 -5 4 5 4 -5 2.4 3", "#c8ced4", 1.6);
    g.rect(71, 235, 4, 10, FLUE, .5);
    g.tube([fo, [59, 104, 0], g.port("stk.i", 26.4, 104)], "#9a958c", 8, { r: 7, nofl: 1, n: "gas-stack" });
    // ---- バンカ棟(脱気器・配管・石炭バンカ・ミル) ----
    g.path("M518 318 V44 H590 V318 Z", g.C, 1.3);
    g.room(526, 112, 56, 60, 30); g.room(526, 146, 56, 28, 30); g.room(526, 296, 56, 142, 34);
    g.clip(526, 52, 56, 60, function () { [4, 24].forEach(function (z) { g.at(z, function () { g.rect(546, 100, 3, 12, "#6a737c", .4); g.rect(555, 100, 3, 12, "#6a737c", .4); }); }); g.dcyl(552, 92, 11, 30, {}); g.at(14, function () { g.vcyl(552, 71, 83, 5, {}); }); });
    var DAi = g.port("da.in", 560.6, 84.6), DAo = g.port("da.out", 552, 103); DAi[3] = 84.6; DAo[3] = 107.6;
    // バンカ・給炭機・ミル 5 台(奥行き方向に並ぶ)
    var mx = 552, PCy = [216, 204, 192, 180, 168];
    g.clip(526, 154, 56, 142, function () {
      range(5, function (k) { var z = 32 - k * 7.4; g.at(z, function () { g.rect(mx - 9, 294, 18, 4, "#59626a", .4); g.vcyl(mx, 268, 294, 8.6, { k: .3 }); g.path("M" + (mx - 8.6) + " 268 L" + (mx - 4) + " 258 H" + (mx + 4) + " L" + (mx + 8.6) + " 268 Q" + mx + " 272.6 " + (mx - 8.6) + " 268 Z", g.M, .8); }); });
    });
    [522 - 4].forEach(function (x) { g.hole(x, 238, 8, 22); });
    range(5, function (k) { var z = 32 - k * 7.4, x = 516 - k * 3.2, y0 = 257 - k * 3.4;   // 微粉炭管: ミルの上 → バーナ(1 台で 1 段)
      g.tube([g.port("mill" + k, mx - 3 + z * OX, 260 + z * OY), [mx - 3 + z * OX, y0 - 4 + z * 0, 0], [x, y0 - 4, 0], [x, PCy[4 - k], 0], g.port("bn" + k, FR + 9, PCy[4 - k])], PC, 2, { r: 3, nofl: 1, n: "pc" + k }); });
    g.hole(518, 283, 8, 8); g.tube([[492, 231, 0], [508, 231, 0], [508, 287, 0], g.port("mill.a", mx - 8.6, 287)], AIR, 4, { a: 1, r: 5, n: "pa" });
    // 石炭バンカ(切断面)
    g.clip(526, 154, 56, 142, function () {
      g.path("M530 158 H578 V188 L557 216 H547 L530 188 Z", CUT, .8); g.path("M531.6 159 H576.4 V187.4 L556 214.6 H548 L531.6 187.4 Z", "#5c656d", .4); g.path("M531.6 168 Q554 160 576.4 168 V187.4 L556 214.6 H548 L531.6 187.4 Z", "#26262a", .4);
      range(16, function (k) { g.ell(535 + (k * 13) % 38, 170 + (k * 7) % 18, 1.2, 1, "#55555c", 0, "none"); });
      g.rect(532, 154, 44, 3, "#59626a", .4); g.box(543, 226, 18, 9, 8, "#9aa4ae", .7); g.rect(548, 214, 8, 4, "#59626a", .4);
    });
    [[526, 186], [574, 186]].forEach(function (q) { g.rect(q[0], q[1], 8, 4, "#59626a", .4); });
    g.tube([g.port("feeder", mx, 226), g.port("mill.in", mx, 257)], "#4a4a50", 4, { nofl: 1, n: "coal" });
    // 蒸気・給水の貫通
    [HRH, MS, CRH, FW].forEach(function (y) { g.hole(518, y - 3.4, 8, 6.8); g.hole(582, y - 3.4, 8, 6.8); });
    // ---- タービン建屋 ----
    var T = turbineHall(g, { t: t, x0: 590, x1: 930, roof: 80, parts: [["HP", 34, "HP", -1], ["IP", 36, "IP", 1], ["LP", 46, "LP"], ["LP", 46, "LP"]], gen: 46, left: 54, daExt: { in: DAi, out: DAo }, ms: MS, msY: MS, sv: 640, msFrom: [517, MS, 0], fw: FW, fwTo: [[517, FW, 0]], rh: { hot: HRH, cold: CRH, hotFrom: [[517, HRH, 0]], coldTo: [[517, CRH, 0]] } });
    var tr = trafo(g, "mt", 942, 300, .96);
    g.hole(922, 236, 8, 8); g.hole(T.gen.o[0] - 4, T.F, 8, T.sl);
    g.tube([T.gen.o, [T.gen.o[0], 240, 0], [936, 240, 0], [936, tr.lv[1], 3], tr.lv], IPB, 4.4, { n: "ipb" });
    // ---- 札 ----
    g.col(46, 34, 17, [[22, 36, t("煙突 200 m", "STACK 200 m")]]);
    g.call(286, 134, 238, 77, t("脱硝装置 SCR", "SCR"), "end"); g.call(322, 170, 238, 60, t("節炭器", "ECONOMIZER"), "end"); g.call(330, 122, 238, 43, t("一次過熱器", "PRIMARY SH"), "end");
    g.row(13, 318, 590, [[398, 104, t("最終再熱器", "FINAL RH")], [430, 104, t("最終過熱器", "FINAL SH")], [474, 58, t("蒸気ドラム", "DRUM")], [554, 90, t("脱気器", "DEAERATOR")]]);
    g.row(321.5, 6, 584, [[59, 270, t("脱硫装置 FGD", "FGD")], [92, 284, t("誘引通風機", "ID FAN")], [170, 210, t("電気集じん装置 ESP", "ESP")], [262, 232, t("空気予熱器", "AIR HEATER")], [332, 280, t("押込通風機", "FD FAN")], [442, 214, t("火炉・水壁", "FURNACE")], [492, 216, t("バーナ 5段", "BURNERS")], [554, 284, t("ミル ×5", "MILLS ×5")]]);
    hallLabels(g, T, { kGen: .06, y1: 62, x0: 598, x1: 932 });
    g.call(958, 268, 994, 224, t("主変圧器", "TRANSFORMER"), "end");
    g.dvs(606, 32, 96, [[t("主蒸気圧力", "MS PRESS"), "17.2", "MPa"], [t("主蒸気温度", "MS TEMP"), "538", "℃"], [t("再熱温度", "RH TEMP"), "538", "℃"], [t("発電機出力", "OUTPUT"), "600", "MW"]]);
    return g;
  }
  /* ---------- 9号機 GTCC M701JAC(一軸・三圧再熱) ----------
   * 1 本の軸に 左から 高中圧・低圧蒸気タービン ― SSS クラッチ ― 発電機 ― ガスタービン(圧縮機側から駆動)。排気は右の横形 HRSG へ。
   * 給水: 復水器 → 復水ポンプ → 予熱器 → 低圧ドラム → 給水ポンプ → 高圧節炭器 → 高圧ドラム(中圧ドラムへは途中から)。
   * 蒸気: 高圧ドラム → 過熱器 → 高圧タービン → 低温再熱(+ 中圧蒸気)→ 再熱器 → 中圧タービン → 低圧タービン(+ 低圧蒸気)→ 復水器。 */
  function gtcc(en) {
    var g = G("b5", en), t = g.t, F = 230, B = 302, y = 190, i;
    g.title(t("一軸コンバインドサイクル 断面(GTCC M701JAC)", "COMBINED CYCLE SECTION (M701JAC)"));
    g.ground(300);
    var LPS = 114, CRH = 121, HPS = 128, HRH = 135, RHC = "#e04878", LPC = "#d08020";
    // ---- 建屋 ----
    g.path("M58 320 V71 H508 V320 Z", g.C, 1.3);
    var up = g.room(66, F, 434, 150, 54), lo = g.room(66, B, 234, B - F - 7, 44); g.pilasters(up, 58); g.pilasters(lo, 58, "#b7bfc6");
    craneZ(g, up, 440, 106.4, { s: .8, hook: 141, cols: [124, 240, 372] });
    // ---- 発電機の出力(復水器の後ろを通って主変圧器へ) ----
    var tr = trafo(g, "mt", 6, 300, .88, true); g.line("M31.5 253.8 Q14 257 0 246", "#222", 1);
    var trR = g.port("mt.r", 38.6, 280); g.hole(58, 240, 8, 8);
    g.tube([g.j(270, F + 6, 0), [270, 244, 0], [52, 244, 0], [52, 280, 0], trR], IPB, 4.4, { n: "ipb" });
    // ---- 蒸気タービン ----
    var xH = 94, wH = 52, xL = 155, wL = 50, xG = 234, wG = 58, c = xH + wH / 2;
    g.rect(66, F, 434, 7, g.C, 0, 0, "none"); g.rect(66, F, xL - 67, 7, g.C, .8); g.rect(xL + wL + 1, F, 500 - xL - wL - 1, 7, g.C, .8);
    var cnd = condenserSec(g, "cond", xL, wL, F + 7, B - 5, B), lp = cylLP(g, "lp", xL, wL, y, F + 7), hp = cylHP(g, "hpip", xH, wH, y, RHP, 0);
    [-6, 6].forEach(function (d) { g.rect(c + d - 2.2, y - RHP - 2, 4.4, 5, "#8d969e", .6); });
    var hI = g.port("hp.in", c - 6, y - RHP - 2), iI = g.port("ip.in", c + 6, y - RHP - 2), iX = g.port("ip.ex", xH + wH - 8, y - RHP);
    [[xH - 9, 9], [xH + wH, 9], [xL + wL, 9]].forEach(function (b) { bearing(g, b[0], b[1], y, F); });
    g.itxt(c, y + 2.8, "HP-IP", "middle", 6.4, 700, "#10181f"); g.itxt(xL + wL / 2, y + 2.8, "LP", "middle", 6.8, 700, "#10181f");
    // SSS クラッチ
    g.rect(214, y + 8, 12, F - y - 8, "#b8b2a2", .6); g.rect(213, y - 10, 14, 20, CUT, .8, 2); g.rect(214.6, y - 8.4, 10.8, 16.8, "#4a5158", .4); g.rect(213, y - 2.6, 14, 5.2, g.MV, .4); [[215.6, 7], [220.6, 7]].forEach(function (q) { g.rect(q[0], y - 7, 3.4, 14, "#d8a84c", .5); });
    bearing(g, 227, 7, y, F); var gen = genSec(g, "gen", xG, wG, y, F, 21); bearing(g, xG + wG, 8, y, F); g.itxt(xG + wG / 2, y + 2.8, "G", "middle", 7.5, 700, "#10181f");
    g.hole(gen.o[0] - 4, F, 8, 7); g.tube([gen.o, [gen.o[0], F + 7, 0]], IPB, 4.4, { b: 1 });
    // ---- 吸気フィルタ室・吸気ダクト ----
    var X0 = 328, X1 = 386, X2 = 418, X3 = 454, X4 = 500;
    g.path("M304 71 V136 L300 150 V222 H" + X0 + " V" + (y + 13) + " H308 V" + (y - 13) + " H" + X0 + " V71 Z", "#c4dcea", .8); g.cline("M304 71 V136 L300 150 V223 H" + X0, 1.6); g.cline("M" + X0 + " 71 V160", 1.6);
    g.rect(301.4, y - 13, 26.6, 26, "#8d969e", .6);
    g.box(300, 71, 82, 5, 26, "#8a949c", .7); g.box(302, 66, 78, 42, 24, "#a8b2ba", .9); range(6, function (k) { g.rect(306 + k * 12.2, 29, 9, 32, "#6f7a84", .5); range(6, function (m) { g.line("M" + f1(306.6 + k * 12.2) + " " + (32 + m * 5) + " h7.8", "#c8d0d6", .8); }); });
    range(3, function (k) { g.line("M" + (309 + k * 7) + " " + (100 + k * 4) + " v16 m-2.4 -4 l2.4 4 l2.4 -4", "#2a7ab0", 1.1); });
    // ---- ガスタービン(軸を含む面で切断) ----
    g.rect(300, F, 200, 89, g.C, 0, 0, "none"); g.line("M300 " + F + " H500", "#000", 1); g.rect(300, F, .1, 72, "none", 1);
    var UP = [[X0, 32], [X1, 24], [X1 + 3, 37], [X2 - 3, 37], [X2, 26], [X3, 37], [X4 + 8, 39]], IN = [[X0, 29], [X1, 20.6], [X1 + 4.6, 34.4], [X2 - 4.6, 34.4], [X2, 23], [X3, 34], [X4 + 8, 36.4]];
    [[336, 9], [444, 9]].forEach(function (s) { g.poly([[s[0], F], [s[0] + 1, y + 20], [s[0] + s[1] - 1, y + 20], [s[0] + s[1], F]], "#7a848e", .7); });
    function sym(a) { return a.map(function (p) { return [p[0], y - p[1]]; }).concat(a.slice().reverse().map(function (p) { return [p[0], y + p[1]]; })); }
    g.poly(sym(UP), CUT, .9); g.poly(sym(IN), g.IV, .5);
    // 排気ディフューザの内側の円すいと支柱
    g.poly([[X3, y - 13], [X4 - 4, y - 5], [X4 - 4, y + 5], [X3, y + 13]], g.MV, .6); [-1, 1].forEach(function (d) { g.poly([[X3 + 14, y + d * 11], [X3 + 20, y + d * 10], [X3 + 23, y + d * 34.4], [X3 + 17, y + d * 34]], "#8d969e", .5); });
    // 圧縮機 15 段
    range(15, function (k) { var x = X0 + 4 + k * 3.7, r = 28.4 - 8 * (k / 14.6), h = 13 + k * .16; [-1, 1].forEach(function (d) { var a = d < 0 ? y - r : y + h; g.rect(x, a, 1.4, r - h, "#c8d0d6", .25); g.rect(x + 1.8, a, 1.4, r - h, "#7f9ab0", .25); }); });
    // 燃焼器(22 缶のうち上下の 2 缶が見える)
    [-1, 1].forEach(function (d) { g.poly([[X1 + 7, y + d * 31.6], [X1 + 11, y + d * 21.6], [X2 + 1, y + d * 15], [X2 + 1, y + d * 22.6]], "#d0a070", .6); g.poly([[X1 + 9.6, y + d * 28.6], [X1 + 12, y + d * 23.4], [X2 - 4, y + d * 17.6], [X2 - 4, y + d * 21.4]], "#ffb020", .2); g.ell(X1 + 15, y + d * 24.6, 4, 2.2, "#fff6b0", 0, "none"); g.rect(X1 + 5, y + d * 33 - 3.4, 4.4, 6.8, "#59626a", .5); });
    // タービン 4 段
    range(4, function (k) { var x = X2 + 3 + k * 8.4, r = 24 + k * 2.7; [-1, 1].forEach(function (d) { var a = d < 0 ? y - r : y + 14; g.rect(x, a, 2.8, r - 14, "#b0b8c0", .35); g.rect(x + 3.8, a, 2.8, r - 14, "#e08838", .35); }); });
    // ロータ
    g.path("M" + X0 + " " + (y - 12) + " L" + X1 + " " + (y - 15) + " V" + (y - 10) + " H" + X2 + " V" + (y - 14) + " H" + X3 + " V" + (y + 14) + " H" + X2 + " V" + (y + 10) + " H" + X1 + " V" + (y + 15) + " L" + X0 + " " + (y + 12) + " Z", g.MV, .7); g.rect(300, y - 3.4, 30, 6.8, g.MV, .6); g.line("M" + (X0 + 4) + " " + (y - 5) + " H" + (X3 - 3) + " M" + (X0 + 4) + " " + (y + 5) + " H" + (X3 - 3), "#6a737c", .7);
    // 燃料ガス
    g.box(420, 71, 34, 11, 12, "#a8b2ba", .7); g.hole(X1 + 4.6, 71, 4.8, 9);
    g.tube([g.port("fuel", X1 + 7, y - 36.4), [X1 + 7, 65, 0], g.port("fuel.src", 420, 65)], "#c0a020", 2.2, { r: 3, n: "fuel" }); g.valve(406, 65, .7, "#c0a020");
    // ---- 排熱回収ボイラ HRSG(横形) ----
    var HX = 556, HE = 852, HT = 110, HB = 268;
    g.path("M508 150 H530 L" + HX + " " + (HT - 2) + " H" + HE + " L874 168 V228 L" + HE + " " + (HB + 2) + " H" + HX + " L530 230 H508 Z", CUT, .9); g.path("M506 152.4 H531 L" + (HX + 1) + " " + HT + " H" + (HE - 1) + " L874 170.4 V225.6 L" + (HE - 1) + " " + HB + " H" + (HX + 1) + " L531 227.6 H506 Z", "#a09484", .5);
    g.poly([[HX, 256], [HE, 256], [HE - 1, HB], [HX + 1, HB]], "#8a7e6c", .3);
    [562, 616, 672, 742, 814, 846].forEach(function (x) { g.rect(x, HB + 2, 3.4, 30, "#8a949c", .5); });
    var HD = {};
    function bank(n, xs, col, name) {
      var a = xs[0], b = xs[xs.length - 1], m = (a + b) / 2;
      xs.forEach(function (x) { g.line("M" + x + " 103 V275", "#222", 3.6); g.line("M" + x + " 103 V275", col, 2.2); g.line("M" + (x - .6) + " 112 V266", sh(col, .5), .6); });
      range(9, function (k) { g.line("M" + (a - 3) + " " + (122 + k * 15) + " H" + (b + 3), "#3a3a3a", .5); });
      [100, 272].forEach(function (yy) { g.rect(a - 3, yy, b - a + 6, 5, col, .6, 2); });
      HD[n] = { t: g.port(n + ".t", m, 100), b: g.port(n + ".b", m, 277), m: m, ta: g.port(n + ".ta", a, 100), tb: g.port(n + ".tb", b, 100) };
    }
    bank("rh2", [564, 569], RHC); bank("sh2", [579, 584], STEAM); bank("rh1", [594, 599], RHC); bank("sh1", [609, 614], STEAM);
    bank("hev", [628, 634, 640, 646, 652, 658], "#e08030"); bank("ish", [680, 685], "#e06090"); bank("he2", [695, 701], "#3070d0"); bank("iev", [713, 719, 725, 731], "#e0a040");
    bank("lsh", [749, 759], LPC); bank("he1", [767, 773, 779], "#3070d0"); bank("lev", [790, 796, 802, 808], "#30a890"); bank("cph", [824, 830, 836, 842, 847], COND);
    // 途中のつなぎ(上の管寄せの間・下の管寄せの間)
    function lnk(a, b, yy, c2, w, n) { g.tube([a, [a[0], yy, 0], [b[0], yy, 0], b], c2, w || 2.4, { r: 3, n: n }); }
    lnk(HD.rh1.b, HD.rh2.b, 289, RHC, 2.6, "rh12"); lnk(HD.sh1.b, HD.sh2.b, 283, STEAM, 2.6, "sh12");
    g.tube([HD.ish.t, [HD.ish.m, 93, 0], [HD.rh1.m, 93, 0]], "#e06090", 2.4, { b: 1, r: 3, n: "ip-crh" });
    g.tube([HD.he1.t, [HD.he1.m, 91, 0], [HD.he2.tb[0], 91, 0], HD.he2.tb], "#3070d0", 2.4, { r: 3, n: "eco12" });
    // ドラム
    function drum(n, x, yy, r, hw) {
      [-1, 1].forEach(function (d) { g.rect(x + d * hw - 1.2, yy + r * .8, 2.4, 108 - yy - r * .8, "#59626a", .3); }); g.rect(x - hw - 2, yy + r * .7, hw * 2 + 4, 3, "#59626a", .3);
      g.dcyl(x, yy, r, 24, { end: CUT }); g.ell(x, yy, r - 1.5, r - 1.5, g.I, .4); var q = r - 1.6; g.path("M" + f1(x - q) + " " + (yy + 1) + " A" + q + " " + q + " 0 0 0 " + f1(x + q) + " " + (yy + 1) + " Z", g.WT, 0, "none");
      return { t: g.port(n + ".t", x, yy - r), b: g.port(n + ".b", x - r * .3, yy + r * .95), l: g.port(n + ".l", x - r, yy), r: g.port(n + ".r", x + r, yy), d: g.port(n + ".d", x + r * .6, yy + r * .8), x: x, y: yy };
    }
    var dh = drum("dh", 643, 64, 11, 20), di = drum("di", 722, 68, 8.4, 12), dl = drum("dl", 799, 66, 9.6, 12);
    // 上昇管・降水管
    [[dh, HD.hev, 667, "#e08030"], [di, HD.iev, 737, "#e0a040"], [dl, HD.lev, 815, "#30a890"]].forEach(function (q, k) {
      var d = q[0], e = q[1]; g.tube([[d.b[0], 100, 0], d.b], q[3], 3, { a: 1, n: "riser" + k }); g.ports.push(Object.assign([d.b[0], 100, 0], { n: "hdr" }));
      g.hole(q[2] - 2.4, HT - 2, 4.8, 3); g.hole(q[2] - 2.4, HB - 1, 4.8, 3);
      g.tube([d.d, [d.d[0], d.d[1] + 4, 0], [q[2], d.d[1] + 6, 0], [q[2], 282, 0], [e.b[0], 282, 0], e.b], "#3a78c8", 2.8, { r: 3, n: "dwn" + k });
    });
    g.tube([HD.he2.ta, [HD.he2.ta[0], 86, 0], [672, 86, 0], [672, 64, 0], dh.r], "#3070d0", 2.4, { r: 3, n: "eco-dh" }); g.tube([[743, 91, 0], [743, 68, 0], di.r], "#3070d0", 2, { a: 1, r: 3, n: "eco-di" });
    g.tube([dh.t, [643, 46, 0], [HD.sh1.m, 46, 0], HD.sh1.t], STEAM, 2.8, { r: 4, n: "dh-sh" }); g.tube([di.t, [722, 53, 0], [HD.ish.m, 53, 0], HD.ish.t], "#e06090", 2.4, { r: 3, n: "di-sh" }); g.tube([dl.t, [799, 50, 0], [HD.lsh.tb[0], 50, 0], HD.lsh.tb], LPC, 2.4, { r: 3, n: "dl-sh" });
    g.tube([HD.cph.t, [HD.cph.m, 66, 0], dl.r], COND, 2.6, { r: 4, n: "cph-dl" });
    // ---- 蒸気の管(HRSG → 蒸気タービン) ----
    [LPS, CRH, HPS, HRH].forEach(function (yy) { g.hole(500, yy - 3, 8, 6); });
    var DN = lp.i;
    g.tube([HD.rh2.t, [HD.rh2.m, 92, 0], [527, 92, 0], [527, HRH, 0], [iI[0], HRH, 0], iI], RHC, 3.4, { r: 5, n: "hrh" });
    g.tube([HD.sh2.t, [HD.sh2.m, 84, 0], [522, 84, 0], [522, HPS, 0], [hI[0], HPS, 0], hI], STEAM, 3.4, { r: 5, n: "hps" });
    g.tube([hp.e1, [hp.e1[0], 245, 0], [79, 245, 0], [79, CRH, 0], [517, CRH, 0], [517, 76, 0], [HD.rh1.m, 76, 0], HD.rh1.t], RHT, 3.2, { r: 5, n: "crh" });
    g.tube([HD.lsh.ta, [HD.lsh.ta[0], 38, 0], [512, 38, 0], [512, LPS, 0], [DN[0], LPS, 0], DN], LPC, 3, { r: 5, n: "lps" });
    g.tube([iX, [iX[0], 152, 0], [DN[0], 152, 0]], XOV, 4, { b: 1, r: 5, n: "xover" }); g.valve(140, HPS, .8); g.valve(154, HRH, .8);
    g.hole(hp.e1[0] - 3, F, 6, 7); g.hole(76, F, 6, 7); g.tube([hp.e1, [hp.e1[0], 245, 0], [79, 245, 0], [79, 205, 0]], RHT, 3.2, { b: 1, r: 5 });
    // 吸気ダクトは管の手前
    g.clip(300, 96, 30, 50, function () { g.path("M304 80 V136 L300 150 V170 H" + X0 + " V80 Z", "#c4dcea", .8); g.cline("M304 78 V136 L300 150 V170", 1.6); g.cline("M" + X0 + " 78 V170", 1.6); range(3, function (k) { g.line("M" + (309 + k * 7) + " " + (104 + k * 4) + " v16 m-2.4 -4 l2.4 4 l2.4 -4", "#2a7ab0", 1.1); }); });
    // ---- 復水: 復水器 → 復水ポンプ → ダクトの下の配管溝 → 予熱器 ----
    var cp; g.at(6, function () { cp = vpump(g, "cp", 230, B, .8, 20); });
    g.tube([cnd.b, [cnd.b[0], 299.6, 0], [216, 299.6, 0], [216, cp.l[1] - 1.8, 0], cp.l], COND, 2.6, { r: 3, n: "hw-cp" });
    g.rect(244, 302, 620, 13, g.C, .8); g.rect(246, 302, 616, 10.4, "#6d675a", .5); g.line("M300 302 V312 M500 302 V312 M508 302 V312", "#4a463c", .6);
    g.tube([cp.r, [250, cp.r[1] - 1.8, 0], [250, 307.4, 0], [857, 307.4, 0], [857, 283, 0], [HD.cph.m, 283, 0], HD.cph.b], COND, 2.6, { r: 4, n: "cond-cph" });
    // 給水ポンプ
    var fp = hpump(g, "bfp", 770, 300, .84, -1);
    g.tube([[815, 282, 0], [815, fp.s[1], 0], fp.s], "#3a78c8", 2.6, { a: 1, r: 3, n: "dl-bfp" }); g.tube([fp.d, [fp.d[0], 281, 0], [HD.he1.m, 281, 0], HD.he1.b], FEED, 2.4, { r: 2, n: "bfp-eco" });
    // ---- 煙突 ----
    g.vcyl(890, 28, 300, 17, { k: .22, top: "#4a4640" }); [60, 120, 180, 240].forEach(function (yy) { g.line("M873 " + yy + " q17 7 34 0", "#6a737c", .6); });
    // ---- 札 ----
    g.row(61, 58, 294, [[c + 14, y - 11, t("高中圧タービン", "HP-IP ST")], [xL + 38, y - 16, t("低圧タービン", "LP ST")], [220, y - 5, t("SSSクラッチ", "SSS CLUTCH")], [xG + 34, y - 13, t("発電機", "GENERATOR")]]);
    g.call(364, 46, 402, 46, t("吸気フィルタ室", "INLET FILTER"), "start"); g.call(465, 88.5, 475, 25, t("天井クレーン", "OVHD CRANE"), "start");
    g.row(321.5, 48, 996, [[178, 270, t("復水器", "CONDENSER")], [233, 292, t("復水ポンプ", "COND PUMP")], [350, y + 20, t("圧縮機 15段", "COMPRESSOR 15 STG")], [402, y + 25, t("燃焼器 22缶", "22 COMBUSTORS")], [436, y + 20, t("タービン 4段", "TURBINE 4 STG")], [484, y + 22, t("排気ディフューザ", "DIFFUSER")], [604, 240, t("排熱回収ボイラ HRSG", "HRSG")], [784, 292, t("給水ポンプ", "FEED PUMP")], [890, 262, t("煙突 80 m", "STACK 80 m")]]);
    g.row(18, 600, 870, [[643, 60, t("高圧ドラム", "HP DRUM")], [722, 65, t("中圧ドラム", "IP DRUM")], [799, 62, t("低圧ドラム", "LP DRUM")]]);
    g.call(24, 262, 6, 214, t("主変圧器", "XFMR"), "start");
    [["RH", 566], ["SH", 581], ["RH", 596], ["SH", 611], ["HP EVA", 643], ["SH", 682], ["ECO", 698], ["IP EVA", 722], ["SH", 754], ["ECO", 773], ["LP EVA", 799], ["CPH", 836]].forEach(function (q) { g.rect(q[1] - tw(q[0], 5.4) / 2 - 1, 256.6, tw(q[0], 5.4) + 2, 7, "#2c3034", 0, 0, "none"); g.itxt(q[1], 262.2, q[0], "middle", 5.4, 700, "#fff"); });
    [[8, t("合計出力", "OUTPUT"), "840", "MW"], [80, t("総合効率", "CC EFF"), "64.0", "%"], [152, t("高圧蒸気", "HP STEAM"), "16.1", "MPa"], [230, t("入口温度", "TIT"), "1650", "℃"]].forEach(function (d) { g.dv(d[0], 34, d[2], d[3], d[1], 42); });
    return g;
  }
  /* ---------- 10号機 奥多々良木型(純揚水) ----------
   * 上池(黒川ダム)→ 取水口 → 導水路 → サージタンク → 水圧鉄管 3 条(1 条で 2 台)→ 入口弁 → ポンプ水車 6 台 → 吸出し管 → 放水路 → 下池(多々良木ダム)。
   * 高さは総落差に合わせた割合、地下発電所だけ拡大して描く。サージタンクの上端は上池の水面より上、ポンプ水車は下池の水面より下。
   * 6 台は奥行き方向に並び、手前の 1 号機を軸の中心で切断して見せる。 */
  function hydro(en) {
    var g = G("b6", en), t = g.t, UL = 56, LL = 238, i;
    g.rect(0, 0, W, H, g.SKY, 0, 0, "none");
    g.title(t("揚水発電所 縦断面(奥多々良木型)", "PUMPED STORAGE PLANT SECTION (OKUTATARAGI TYPE)"));
    // 奥の山
    g.path("M0 96 Q90 60 190 74 T420 66 T640 96 T860 132 T1000 126 V330 H0 Z", "#b9c4bd", 0, "none");
    // ロックフィルの石(台形 a の中に散らす)
    function rocks(a, n, skip) { var s = 7, r = function () { s = (s * 1103 + 12345) % 65536; return s / 65536; }; range(n * 3, function () {
      var u = r(), y = a[1][1] + 6 + r() * (a[0][1] - a[1][1] - 11), f = (y - a[1][1]) / (a[0][1] - a[1][1]), xl = a[1][0] + (a[0][0] - a[1][0]) * f + 4, xr = a[2][0] + (a[3][0] - a[2][0]) * f - 4, x = xl + (xr - xl) * u;
      if (xr > xl && !(skip && skip(x, y))) g.ell(x, y, 1.1 + r() * 1.1, .8 + r() * .7, "#998f76", .3, "#6d6450"); }); }
    // ---- 地山(切断面) ----
    var GR = "M0 116 L34 112 L150 108 L206 92 L250 50 L300 40 L388 42 L446 66 L560 112 L686 146 L856 146 L902 230 L924 262 L1000 266";
    g.path(GR + " V331 H0 Z", g.R, 0, "none");
    // 上池・ダム
    g.path("M96 " + UL + " H244 L206 92 L150 108 L118 109 Z", g.WT, .6); g.line("M97 " + UL + " H244", "#e4f0fc", 1.4);
    g.path("M20 113 L82 50 H94 L160 107.6 Z", "#b3aa92", 1); g.path("M72 111.4 L85 52 H91 L108 110 Z", "#8a6848", .7); rocks([[20, 113], [82, 50], [94, 50], [160, 107.6]], 60, function (x, y) { return Math.abs(x - 89) < 4 + (y - 50) * .3; }); g.rect(80, 48.4, 16, 2.4, "#8d9499", .5);
    g.line(GR.replace("L34 112 L150 108 L206 92 L250 50", "L22 112.6 M244 56 L250 50").replace("L902 230 L924 262 L1000 266", "L902 230 L906 236"), "#5c7d3a", 3);
    // 下池・ダム
    g.path("M907 " + LL + " H968 L944 263 L908 262 Z", g.WT, .6); g.path("M930 263 L974 230 H984 L1001 246 V268 Z", "#b3aa92", 1); g.line("M930 263 L974 230", "#33363a", 2.4); g.line("M907 " + LL + " H964", "#e4f0fc", 1.4); rocks([[934, 262], [974, 230], [984, 230], [1003, 266]], 22); g.rect(972, 228.6, 14, 2.2, "#8d9499", .5);
    // ---- 水路 ----
    var WC = "#3f78b8", in1 = g.port("intake", 236, 90), st = g.port("surge.b", 362, 110), X = 640, RY = 276;
    g.tube([in1, [252, 90, 0], [362, 112, 0]], WC, 9, { nofl: 1, b: 1, r: 8, n: "headrace" });
    // 奥の 2 条(3-4 号機、5-6 号機へ)
    [80, 40].forEach(function (z) { g.tube([g.port("pb" + z, 374, 116), [392, 122, z * .5], [524, RY - 6, z], [544, RY, z], [580, RY, z]], "#35669e", 8, { nofl: 1, b: 1, a: 1, r: 14, n: "pen" + z }); g.ports.push(Object.assign([580, RY, z], { n: "in-cavern" })); });
    g.tube([[362, 112, 0], [382, 118, 0], [520, RY - 4, 0], [540, RY, 0], g.port("biv.i", 578, RY)], WC, 9, { a: 1, nofl: 1, r: 14, n: "pen0" });
    // サージタンク(上端は上池の水面より上)
    g.path("M350 34 H374 V106 H366 V112 H358 V106 H350 Z", g.C, .9); g.path("M353.4 34 H370.6 V103 H365 V114 H359 V103 H353.4 Z", g.I, .5); g.path("M353.4 " + (UL + 4) + " H370.6 V103 H365 V114 H359 V103 H353.4 Z", g.WT, .3); g.line("M353.4 " + (UL + 4) + " H370.6", "#e4f0fc", 1); g.ell(362, 34, 12, 2.6, "none", .9);
    // 取水口(上池の右岸)
    g.path("M226 98 L230 80 H238 V48 H246 V98 Z", g.C, .9); g.poly([[227.2, 94.5], [229.2, 85.5], [246, 85.5], [246, 94.5]], WC, .5); range(3, function (k) { g.line("M" + (229.6 + k * 2.4) + " 85.8 l-1.4 8.4", "#1c2a3a", .8); }); g.rect(239.6, 52, 2.2, 32, "#59626a", .4); g.box(236, 48, 12, 9, 8, "#c8ccc0", .7);
    // ---- 地下発電所(拡大) ----
    var x0 = 572, x1 = 760, F = 236, SPR = 200, CR = 174, cav = "M" + x0 + " 300 V" + SPR + " Q" + ((x0 + x1) / 2) + " " + (2 * CR - SPR) + " " + x1 + " " + SPR + " V300 Z";
    g.path("M" + (x0 - 6) + " 312 V" + (SPR - 2) + " Q" + ((x0 + x1) / 2) + " " + (2 * CR - SPR - 14) + " " + (x1 + 6) + " " + (SPR - 2) + " V312 Z", g.C, 1.3);
    g.path(cav, "#8d8778", 1);
    g.clipd(cav, function () {
      var D = 126, dx = D * OX, dy = D * OY;
      g.path("M" + (x0 + dx) + " " + (F + dy) + " V" + (SPR + dy) + " H" + (x1 + 4) + " V" + (F + dy) + " Z", "#bcb7aa", .5); g.poly([[x0, F], [x0 + dx, F + dy], [x1, F + dy], [x1, F]], "#a9a597", .5); g.poly([[x0, F], [x0 + dx, F + dy], [x0 + dx, 150], [x0, 150]], "#9d9888", .5);
      range(5, function (k) { var z = 18 + k * 24; g.line("M" + f1(x0 + z * OX) + " " + f1(F + z * OY) + " V" + f1(150), "#7f7a6d", .5); });
      // 天井クレーン(両側の壁の走行レールに載る)
      g.poly([[x0, 205], [x0 + 5, 205], [x0 + 5 + dx, 205 + dy], [x0 + dx, 205 + dy]], "#99a2aa", .5); g.rect(x0, 205, 5, 5, "#99a2aa", .6); g.poly([[x0, 210], [x0 + 5, 210], [x0, 216]], "#6a737c", .5);
      g.at(24, function () { craneX(g, x0 + 3, x1 - 3, 205, { s: .8, tx: 616, hook: 208, cab: 581 }); });
      // 奥の 5 台(発電機の上部)と奥の主変圧器
      range(5, function (k) { g.at((5 - k) * 21, function () { g.vcyl(X, F - 11, F, 21, { k: .3 }); g.vcyl(X, F - 16, F - 11.5, 10, { k: .3 }); }); });
      [84, 42].forEach(function (z) { g.at(z, function () { trafo(g, "mtr" + z, 704, F, .62, true); }); });
    });
    // 床・コンクリートの切断面
    g.path("M" + x0 + " " + F + " H" + (X - 31) + " V262 H" + (X + 31) + " V" + F + " H" + x1 + " V312 H" + x0 + " Z", g.C, 1);
    g.room(578, 292, 27, 40, 26, "#b8b2a2");
    g.rect(X - 31, F, 62, 25, "#6d675a", .7); g.rect(X - 14, 261, 28, 8, "#6d675a", .6);
    // 発電電動機(中心で切断)
    var gx = X;
    g.rect(gx - 28, 222, 56, 30, CUT, .9, 2); g.rect(gx - 26, 224, 52, 26, g.I, .4);
    [-1, 1].forEach(function (d) { var a = d < 0 ? gx - 25 : gx + 17; g.rect(a, 228, 8, 18, g.LM, .5); g.rect(a + 1, 225, 6, 3.4, g.CU, .5); g.rect(a + 1, 245.6, 6, 3.4, g.CU, .5); g.rect(d < 0 ? gx - 16 : gx + 8, 229, 8, 16, "#c87838", .5); range(3, function (k) { g.line("M" + (d < 0 ? gx - 16 : gx + 8) + " " + (232.6 + k * 4) + " h8", "#7a3a10", .6); }); });
    g.rect(gx - 8, 231, 16, 12, g.M, .6); g.rect(gx - 12, 217, 24, 5, "#9aa4ae", .7); g.rect(gx - 7, 212, 14, 5, "#8d969e", .6); [-31, 27].forEach(function (u) { g.rect(gx + u, 250, 4, 11, "#59626a", .4); }); g.rect(gx - 31, 249, 62, 3, "#6a737c", .5);
    g.rect(gx - 2.6, 212, 5.2, 57, g.M, .6); g.rect(gx - 5, 256, 10, 4, "#8d969e", .5);
    var go = g.port("gen.o", gx + 28, 230);
    // ポンプ水車(フランシス形): ケーシング・ガイドベーン・ランナ
    var dt = "M" + (X - 8.6) + " 287 L" + (X - 11) + " 295 Q" + (X - 10) + " 309 " + (X + 12) + " 309 H766 V299 H" + (X + 24) + " Q" + (X + 11) + " 299 " + (X + 10) + " 294 L" + (X + 8.6) + " 287 Z";
    g.path(dt, g.WT, 0, "none"); g.cline("M" + (X - 8.6) + " 285 V287 L" + (X - 11) + " 295 Q" + (X - 10) + " 309 " + (X + 12) + " 309 H766", 1.3); g.cline("M" + (X + 8.6) + " 285 V287 L" + (X + 10) + " 294 Q" + (X + 11) + " 299 " + (X + 24) + " 299 H766", 1.3);
    g.poly([[X - 22, 269], [X + 22, 269], [X + 19, 273], [X - 19, 273]], CUT, .7); g.poly([[X - 22, 283], [X - 9, 283], [X - 9, 286], [X - 19, 286]], CUT, .6); g.poly([[X + 22, 283], [X + 9, 283], [X + 9, 286], [X + 19, 286]], CUT, .6);
    g.rect(X - 22, 273, 44, 10, "#5f94cc", .4);
    [[-29, 8.6], [28, 7.2]].forEach(function (s) { g.ell(X + s[0], 278, s[1], s[1], CUT, .8); g.ell(X + s[0], 278, s[1] - 1.5, s[1] - 1.5, "#5f94cc", .4); g.rect(s[0] < 0 ? X - 24 : X + 20, 274, 4.6, 8, "#5f94cc", 0, 0, "none"); });
    [-20.6, -17.4, 16, 19.2].forEach(function (u) { g.rect(X + u, 273, 1.5, 10, "#c8d0d6", .4); });
    g.path("M" + (X - 14.4) + " 273 H" + (X + 14.4) + " V276 Q" + (X + 5) + " 277.6 " + X + " 285 Q" + (X - 5) + " 277.6 " + (X - 14.4) + " 276 Z", "#d8a84c", .6); [-1, 1].forEach(function (d) { g.path("M" + (X + d * 14.4) + " 276 V282.6 Q" + (X + d * 9) + " 283 " + (X + d * 8.2) + " 288 L" + (X + d * 1.6) + " 286 Q" + (X + d * 6) + " 278 " + (X + d * 14.4) + " 276 Z", "#e8c070", .5); g.line("M" + (X + d * 11.4) + " 277.6 Q" + (X + d * 6.4) + " 280.6 " + (X + d * 5) + " 286.6", "#8a6a20", .6); });
    // 入口弁(奥に並ぶ)
    g.clip(578, 252, 27, 40, function () { [80, 60, 40, 20].forEach(function (z) { g.at(z, function () { g.ell(591, RY, 8, 8, "#aeb7bf", .8); g.rect(589, RY - 12, 4, 5, "#59626a", .5); }); }); });
    g.rect(587, RY + 6, 8, 10, "#59626a", .5); g.tube([[578, RY, 0], g.port("biv.o", X - 37, RY + 1)], WC, 9, { a: 1, nofl: 1, n: "biv" }); g.ell(591, RY, 9.4, 9.4, g.M, .9); g.ell(591, RY, 5.4, 5.4, "#8d969e", .5); g.rect(588.6, RY - 16, 4.8, 7.4, "#e04020", .6, .8); [580.4, 599].forEach(function (x) { g.rect(x, RY - 7, 2.4, 14, "#6a737c", .5); });
    // 主変圧器(手前の 1 台)・ケーブル立坑
    g.path("M740 149 H750 V195 L740 189.6 Z", "#8d8778", 0, "none"); g.line("M740 149 V188.6 M750 149 V193.6", "#000", 1);
    var tr = trafo(g, "mt", 704, F, .72, true);
    g.tube([go, [686, 230, 0], [694, 222, 0], [700, 220.6, 0], tr.lv], IPB, 3.2, { n: "ipb", r: 3 });
    g.tube([tr.hv, [tr.hv[0], 196, 2], [745, 196, 0], [745, 140, 0], g.port("yard", 745, 137)], "#33363a", 1.6, { r: 4, nofl: 1, n: "cable" });
    // ---- 放水路 → 下池 ----
    g.tube([g.port("dt.o", 765, 304), [800, 304, 0], [886, 258, 0], g.port("outlet", 914, 253)], WC, 9.4, { nofl: 1, r: 18, n: "tailrace" });
    g.path("M900 226 H909 V246 L922 246 V249 H909 V258 L924 259 V263 L900 262 Z", g.C, .9); g.rect(903.4, 230, 2.2, 28, "#59626a", .4); g.box(898, 226, 13, 8, 8, "#c8ccc0", .7);
    // ---- 開閉所・鉄塔 ----
    g.box(728, 146, 84, 3, 16, "#a9a597", .7); g.box(734, 143, 22, 13, 9, "#c8ccc0", .7); g.at(6, function () { g.hcyl(764, 804, 138, 3.2, { k: .4 }); [770, 784, 798].forEach(function (x) { g.vcyl(x, 127, 135, 2.4, { k: .3 }); g.rect(x - 1, 140, 2, 4, "#59626a", .3); g.poly([[x - 1, 126], [x + 1, 126], [x + .6, 114], [x - .6, 114]], "#a8603a", .5); }); });
    g.tube([g.port("gis.a", 756, 136), g.port("gis.b", 767, 136)], "#aab4bc", 2.4, { nofl: 1 });
    g.line("M826 146 L835 72 L844 146 M828 130 H842 M830 113 H840 M832 98 H838 M828 130 L840 113 M842 130 L830 113 M830 113 L838 98 M840 113 L832 98 M820 84 H850 M823 96 H847", "#3c4248", 1.1);
    [[773.3, 820, 84], [787.3, 823, 96], [801.3, 847, 96]].forEach(function (q) { g.line("M" + q[0] + " 112 Q" + ((q[0] + q[1]) / 2) + " " + (q[2] + 18) + " " + q[1] + " " + (q[2] + 1.6), "#33363a", .7); }); g.line("M850 85.6 Q930 112 1000 92 M847 97.6 Q930 122 1000 104", "#33363a", .7);
    // ---- 寸法・札 ----
    top0();
    function top0() { g.line("M376 " + UL + " H990 M984 " + LL + " H994", "#444", .6, "3 2"); g.dim(988, UL, LL, t("総落差 387.5 m", "GROSS HEAD 387.5 m"), "l"); }
    g.row(29, 60, 470, [[89, 52, t("上池 黒川ダム(ロックフィル)", "UPPER: KUROKAWA DAM")], [242, 44, t("取水口", "INTAKE")], [362, 48, t("サージタンク", "SURGE TANK"), 52]]);
    g.call(306, 101, 262, 134, t("導水路", "HEADRACE"), "start"); g.call(452, 197, 336, 226, t("水圧鉄管 3条 650 m", "PENSTOCKS ×3 650 m"), "start");
    g.call(620, 181, 474, 158, t("地下発電所(拡大して表示)", "UNDERGROUND PH (ENLARGED)"), "start");
    g.call(x0 + 43, 194, 500, 186, t("天井クレーン", "OVHD CRANE"), "start"); g.call(591, RY - 4, 500, 301, t("入口弁", "INLET VALVE"), "start");
    g.row(321.5, 560, 990, [[X, 281, t("ポンプ水車 ×6", "PUMP-TURBINES ×6")], [X + 34, 304, t("吸出し管", "DRAFT TUBE")], [846, 280, t("放水路", "TAILRACE")]]);
    g.call(X + 22, 238, 800, 192, t("発電電動機 ×6", "GEN-MOTORS ×6"), "start"); g.call(718, 224, 800, 210, t("主変圧器", "TRANSFORMERS"), "start");
    g.call(790, 138, 862, 160, t("500 kV 開閉所", "500 kV YARD"), "start"); g.call(745, 168, 800, 174, t("ケーブル立坑", "CABLE SHAFT"), "start");
    g.call(956, 247, 994, 296, t("下池 多々良木ダム", "LOWER: TATARAGI DAM"), "end");
    [[t("合計出力", "TOTAL"), "1932", "MW"], [t("定格流量", "FLOW"), "594", "m³/s"], [t("回転数", "SPEED"), "360", "rpm"]].forEach(function (d, k) { g.dv(24 + k * 92, 174, d[1], d[2], d[0]); });
    return g;
  }
  /* ---------- 4号機 BN-800(タンク型ナトリウム冷却高速炉) ----------
   * 炉心・1 次ポンプ 3 台・中間熱交換器 IHX 6 基が、1 つの原子炉容器(+ ガードベッセル)の中のナトリウムに浸かる。
   * 炉心を出た高温のナトリウムが IHX の上の窓から入り、下から低温側のプールへ出て、1 次ポンプが炉心の下の圧力室へ送る。
   * 2 次ナトリウムは IHX → 蒸気発生器(過熱器 → 蒸発器)→ 2 次ポンプ → IHX。タービンは高圧 1 + 低圧 3 車室。 */
  function bn800(en) {
    var g = G("b7", en), t = g.t, X = 172, i;
    g.title(t("原子炉建屋・蒸気発生器建屋 断面(BN-800 タンク型)", "REACTOR / STEAM GENERATOR BUILDING SECTION (BN-800)"));
    g.ground(300);
    g.path("M54 318 V50 H300 V318 Z", g.C, 1.4); g.path("M300 318 V56 H450 V318 Z", g.C, 1.4);
    // ---- 中央ホール ----
    var hall = g.room(62, 152, 230, 94, 44); g.pilasters(hall, 50);
    craneZ(g, hall, 150, 85, { s: .82, hook: 92, cols: [206] });
    // ---- 蒸気発生器室 ----
    var sr = g.room(308, 296, 134, 232, 40); g.pilasters(sr, 44, "#b7bfc6");
    // ---- 原子炉ピット(コンクリートの円筒) ----
    g.path("M" + (X - 98) + " 152 V296 H" + (X + 98) + " V152 Z", "#8d8778", 1);
    // 容器を下から支える架台
    [-66, -34, 34, 66].forEach(function (u) { g.rect(X + u - 4, 270, 8, 26, "#7a848e", .6); g.rect(X + u - 6.5, 293, 13, 3, "#59626a", .4); });
    // ガードベッセル・主容器(中心の面で切断)
    var TOP = 160, BT = 268;
    g.revol(X, [[92, TOP + 6], [92, BT]].concat(g.dome(92, BT, 24, false)), { sec: 1.6, f: "#6d675a" });
    g.revol(X, [[40, 146], [87, TOP], [87, BT]].concat(g.dome(87, BT, 20, false)), { sec: 2.2, f: "#4a5158" });
    var inn = "M" + (X - 84.6) + " 176 H" + (X + 84.6) + " V" + BT + " A84.6 17.6 0 0 1 " + (X - 84.6) + " " + BT + " Z";
    g.path(inn, "#dcae58", 0, "none");                                                                                       // 低温側のナトリウム(354 ℃)
    // 高温側のプール(仕切りの内側・上側)
    g.path("M" + (X - 84.6) + " 176 H" + (X + 84.6) + " V204 L" + (X + 74) + " 212 H" + (X + 44) + " V238 H" + (X - 44) + " V212 H" + (X - 74) + " L" + (X - 84.6) + " 204 Z", "#ee9040", 0, "none");
    g.line("M" + (X - 84.6) + " 176 H" + (X + 84.6), "#fff0c8", 1);
    g.cline("M" + (X - 85) + " 204 L" + (X - 74) + " 212 H" + (X - 44) + " V240", 1.2); g.cline("M" + (X + 85) + " 204 L" + (X + 74) + " 212 H" + (X + 44) + " V240", 1.2);
    // 炉内の遮へい(鋼の円筒)
    [-1, 1].forEach(function (d) { range(3, function (k) { g.rect(X + d * (30 + k * 4.4) - 1.4, 206, 2.8, 32, "#7e8890", .4); }); });
    // 支持構造・圧力室(ダイアグリッド)
    g.path("M" + (X - 48) + " 250 H" + (X + 48) + " L" + (X + 60) + " " + (BT + 12.4) + " Q" + X + " " + (BT + 22.6) + " " + (X - 60) + " " + (BT + 12.4) + " Z", "#7a848e", .8); range(9, function (k) { g.line("M" + (X - 40 + k * 10) + " 251 V" + (BT + 13), "#59626a", .6); });
    g.rect(X - 46, 238, 92, 12, "#9aa4ae", .8); g.rect(X - 43, 240.4, 86, 7, "#dcae58", .4);
    // 炉心(低富化度・高富化度・ブランケット)
    g.rect(X - 27, 208, 54, 30, "#6a737c", .6); range(13, function (k) { var c = k < 2 || k > 10 ? "#8a7a60" : k < 4 || k > 8 ? "#e85a28" : "#d83a18"; g.rect(X - 26 + k * 4, 210, 3.4, 27, "#9aa4ae", .25); g.rect(X - 26 + k * 4, 218, 3.4, 12, c, .25); });
    // ---- 炉心上部機構(回転プラグ・中央回転カラム・制御棒) ----
    g.rect(X - 13, 146, 26, 56, "#8d969e", .8); range(6, function (k) { g.line("M" + (X - 10 + k * 4) + " 130 V209", "#33393f", 1.1); });
    g.rect(X - 40, 141, 80, 11, "#9aa4ae", .9); g.rect(X - 27, 136, 54, 8, "#aab4bc", .8); g.rect(X - 14, 126, 28, 10, "#b9c1c8", .8); range(6, function (k) { g.rect(X - 11.2 + k * 4, 114, 2.4, 13, "#6a737c", .3); });
    // 容器の上の遮へい床
    g.cutp([[X - 98, 152], [X - 98, 166], [X - 92, 166], [X - 92, 157], [X - 40, 143], [X - 40, 140], [X - 98, 140]]); g.cutp([[X + 98, 152], [X + 98, 166], [X + 92, 166], [X + 92, 157], [X + 40, 143], [X + 40, 140], [X + 98, 140]]);
    // ---- 1 次ナトリウムポンプ(左) ----
    var PX = X - 64, HXX = X + 64;
    g.rect(PX - 9, 136, 18, 108, "#aeb7bf", .8); g.rect(PX - 9, 136, 18, 108, g.M, .8); g.rect(PX - 5.4, 160, 10.8, 70, "#4a5158", .4); g.rect(PX - 1.3, 124, 2.6, 110, "#d3d9de", .4);
    g.poly([[PX - 7, 230], [PX + 7, 230], [PX + 5, 238], [PX - 5, 238]], "#d8a84c", .6); [-1, 0, 1].forEach(function (k) { g.line("M" + (PX + k * 4) + " 230.6 l" + (-k) + " 7", "#7a5a10", .7); });
    g.rect(PX - 11, 132, 22, 5, "#6a737c", .6); g.rect(PX - 6, 122, 12, 10, "#8d969e", .6); g.vcyl(PX, 98, 122, 9, { k: .26 }); range(4, function (k) { g.line("M" + (PX - 9) + " " + (102 + k * 5) + " q9 3 18 0", "#59626a", .5); });
    [-1, 1].forEach(function (d) { g.rect(PX + d * 7.4 - 1.4, 216, 2.8, 8, "#dcae58", .4); });                               // 吸込窓(低温側)
    var pd = g.port("pp.d", PX, 244), pin = g.port("core.in", X - 46, 244.4);
    g.tube([pd, [PX, 256, 0], [X - 54, 256, 0], [X - 54, 244.4, 0], pin], NAC, 4, { r: 4, n: "pri" });
    // ---- 中間熱交換器 IHX(右) ----
    g.rect(HXX - 11, 134, 22, 108, g.M, .9); g.rect(HXX - 8, 180, 16, 52, "#3c444c", .5); range(5, function (k) { g.line("M" + (HXX - 6 + k * 3) + " 182 V230", "#e0b060", .9); }); g.rect(HXX - 2.2, 134, 4.4, 98, "#c89040", .4);
    [-1, 1].forEach(function (d) { g.rect(HXX + d * 9.6 - 1.6, 186, 3.2, 14, "#ee9040", .4); g.rect(HXX + d * 9.6 - 1.6, 224, 3.2, 10, "#dcae58", .4); });   // 1 次側の入口窓(高温側)・出口窓(低温側)
    g.path("M" + (HXX - 11) + " 242 q11 6 22 0", "#8d969e", .6); g.rect(HXX - 14, 130, 28, 6, "#6a737c", .7); g.path("M" + (HXX - 8) + " 130 V122 Q" + HXX + " 116 " + (HXX + 8) + " 122 V130 Z", g.M, .8);
    var hO = g.port("ihx.o", HXX, 119), hI = g.port("ihx.i", HXX + 8, 126);
    // 自由液面の上はアルゴン
    g.itxt(X + 28, 171, "Ar", "middle", 7, 700, "#d8dde2");
    // ---- 蒸気発生器(10 基のうち 2 基): 過熱器 SH・蒸発器 EV ----
    var hdr = 92, cdr = 262, sts = [];
    g.hole(292, hdr - 4, 16, 8); g.hole(292, 104 - 4, 16, 8);
    g.box(344, 254, 88, 4, 18, "#a9a597", .6); [348, 386, 424].forEach(function (x) { g.rect(x, 254, 4, 42, "#8a929a", .5); });
    var md = [];
    [0, 1].forEach(function (k) {
      var ex = 356 + k * 40, sx = ex + 19, n = k + 1;
      // 水・蒸気(奥): 蒸発器の上 → 過熱器の下
      var ev = { t: g.port("ev" + n + ".t", ex, 120), b: g.port("ev" + n + ".b", ex, 247), i: g.port("ev" + n + ".ni", ex + 6, 134), o: g.port("ev" + n + ".no", ex - 6, 236) },
          su = { t: g.port("sh" + n + ".t", sx, 120), b: g.port("sh" + n + ".b", sx, 247), i: g.port("sh" + n + ".ni", sx - 6, 130), o: g.port("sh" + n + ".no", sx - 6, 238) };
      g.tube([ev.t, [ex, 114, 0], [ex, 114, 12], [sx + 9 - 6.6, 114 + 3.6, 12], [sx + 9 - 6.6, 252 + 3.6, 12], [sx, 252, 0], su.b], "#e88080", 1.8, { r: 3, n: "ev-sh" + n });
      [[ex, "EV"], [sx, "SH"]].forEach(function (m) {
        [-3.6, 3.6].forEach(function (q) { g.rect(m[0] + q - .9, 244, 1.8, 10, "#59626a", .3); });
        g.revol(m[0], g.dome(6, 125, 5, true).concat([[6, 242]], g.dome(6, 242, 5, false)), {});
        g.rect(m[0] - 3.4, 144, 6.8, 84, "#3c444c", .4); [-1.7, 0, 1.7].forEach(function (q) { g.line("M" + (m[0] + q) + " 145 V227", "#d8b060", .7); }); g.itxt(m[0], 139, m[1], "middle", 5.6, 700, "#10181f");
      });
      md.push([ev, su, ex, sx]);
    });
    // 2 次ナトリウム: 高温ヘッダ → 過熱器 → 蒸発器 → 低温ヘッダ → 2 次ポンプ → IHX
    var h2 = md[1][1].i[0] - 3.5, h1 = md[0][1].i[0] - 3.5;
    g.tube([hO, [HXX, hdr, 0], [h2, hdr, 0], [h2, 130, 0], md[1][1].i], NAH, 3.4, { r: 5, n: "hot2" }); g.tube([[h1, hdr, 0], [h1, 130, 0], md[0][1].i], NAH, 3, { a: 1, r: 3 });
    md.forEach(function (m) { var x = m[1].o[0] - 3.5; g.tube([m[1].o, [x, 238, 0], [x, 134, 0], m[0].i], "#cc8030", 2.4, { r: 2, n: "sh-ev" }); });
    var p2; g.rect(318, 292, 16, 4, "#59626a", .5); p2 = vpump(g, "sp", 326, 288, 1, 26); [-5, 5].forEach(function (q) { g.rect(326 + q - 1, 283, 2, 10, "#59626a", .3); });
    md.forEach(function (m, k) { g.tube([m[0].o, [m[2] - 10, 236, 0], [m[2] - 10, cdr, 0]].concat(k ? [[342, cdr, 0], [342, p2.r[1], 0], p2.r] : []), NAC, 3, { b: 1, r: 3, n: "ev-hdr" + k }); });
    g.tube([p2.l, [312, p2.l[1], 0], [312, 104, 0], [HXX + 20, 104, 0], [HXX + 20, 126, 0], hI], NAC, 3.4, { r: 5, n: "cold2" });
    // ---- 空気冷却器 AHX(崩壊熱除去): 2 次系から分かれる ----
    g.box(330, 56, 58, 24, 22, "#9aa4ae", .8); range(5, function (k) { g.rect(334 + k * 10.6, 37, 8, 14, "#59626a", .4); g.line("M" + (334 + k * 10.6) + " 41.6 h8 M" + (334 + k * 10.6) + " 46.2 h8", "#aab4bc", .7); });
    g.at(10, function () { g.vcyl(364, 8, 32, 8, {}); });
    g.hole(337, 56, 6, 8); g.hole(371, 56, 6, 8);
    g.tube([[340, hdr, 0], g.port("ahx.i", 340, 56)], NAH, 2.4, { a: 1, n: "ahx-i" }); g.tube([g.port("ahx.o", 374, 56), [374, 80, 0], [330, 80, 0], [330, 104, 0], [312, 104, 0]], NAC, 2.4, { b: 1, r: 4, n: "ahx-o" });
    // ---- タービン建屋 ----
    var T = turbineHall(g, { t: t, x0: 450, x1: 928, parts: [["HP", 40, "HP"], ["LP", 54, "LP"], ["LP", 54, "LP"], ["LP", 54, "LP"]], gen: 60, left: 122, msr: true, msrW: 62, msrX: 24, da: true, daW: 78, ms: 162, msFrom: [443, 162, 0], fw: 233 });
    // 主蒸気(過熱器の上 → ヘッダ → タービン)・給水(→ 蒸発器の下)
    g.tube([md[1][1].t, [md[1][3], 108, 0], [437, 108, 0], [437, 162, 0], [446, 162, 0]], STEAM, 4.4, { b: 1, r: 5, n: "ms" }); g.tube([md[0][1].t, [md[0][3], 108, 0], [md[1][3], 108, 0]], STEAM, 2.8, { b: 1, r: 4 });
    g.hole(442, 229, 8, 8);
    g.tube([[450, 233, 0], [437, 233, 0], [437, 271, 0], [md[0][2], 271, 0], md[0][0].b], FEED, 3, { b: 1, a: 1, r: 4, n: "fw" }); g.tube([[md[1][2], 271, 0], md[1][0].b], FEED, 2.8, { a: 1 });
    var tr = trafo(g, "mt", 940, 300, 1);
    g.hole(920, 236, 8, 8); g.hole(T.gen.o[0] - 4, T.F, 8, T.sl);
    g.tube([T.gen.o, [T.gen.o[0], 240, 0], [934, 240, 0], [934, tr.lv[1], 3], tr.lv], IPB, 4.4, { n: "ipb" });
    // ---- 札 ----
    g.row(34, 4, 326, [[PX, 104, t("1次ポンプ ×3", "PRIMARY PUMPS ×3")], [152, 76, t("天井クレーン", "CRANE")], [X - 20, 139, t("回転プラグ", "ROTATING PLUGS")], [HXX, 150, t("中間熱交換器 IHX ×6", "IHX ×6")]]);
    g.row(321.5, 20, 300, [[X - 88, 246, t("原子炉容器", "REACTOR VESSEL")], [X - 4, 226, t("炉心 565体", "CORE 565 FA")], [X + 92, 262, t("ガードベッセル", "GUARD VESSEL")]]);
    g.row(321.5, 304, 446, [[326, 262, t("2次ポンプ ×3", "SEC PUMPS ×3")], [md[0][2] + 10, 222, t("蒸気発生器", "STEAM GEN")]]);
    g.call(366, 30, 400, 30, t("空気冷却器 AHX(崩壊熱除去)", "AIR COOLER AHX (DECAY HEAT)"), "start");
    hallLabels(g, T, { y1: 77, x0: 456, x1: 930, msr: t("湿分分離加熱器", "SEP. REHEATER") });
    g.call(958, 268, 994, 224, t("主変圧器", "TRANSFORMER"), "end");
    g.dvs(590, 44, 96, [[t("1次Na出口", "PRI Na OUT"), "547", "℃"], [t("主蒸気圧力", "MS PRESS"), "13.7", "MPa"], [t("原子炉熱出力", "THERMAL"), "2100", "MWt"], [t("電気出力", "OUTPUT"), "880", "MWe"]]);
    return g;
  }
  /* ---------- 5号機 CANDU 6 ----------
   * 横置きのカランドリア(燃料チャネル 380 本)を軽水を張ったボールトに収め、両端の端部遮へいの外に燃料交換機。
   * 各端に 出口ヘッダ → 蒸気発生器 → ポンプ(下から吸込み)→ 入口ヘッダ があり、チャネルは 1 本おきに逆向きに流れる(8 の字)。
   * ドームの中に散水タンク。 */
  function candu6(en) {
    var g = G("b8", en), t = g.t, X = 262, R = 138, SP = 94, i;
    g.title(t("原子炉建屋・タービン建屋 断面(CANDU 6)", "REACTOR / TURBINE BUILDING SECTION (CANDU 6)"));
    g.ground(300);
    g.path("M" + (X - R - 9) + " 318 V" + SP + " A" + (R + 9) + " 70 0 0 1 " + (X + R + 9) + " " + SP + " V318 Z", g.C, 1.4);
    var CV = "M" + (X - R) + " 292 V" + SP + " A" + R + " 62 0 0 1 " + (X + R) + " " + SP + " V292 Z", FL = 168;
    g.path(CV, g.CV, 1);
    g.clipd(CV, function () { g.path("M" + (X - R) + " " + FL + " A" + R + " 26 0 0 1 " + (X + R) + " " + FL + " Z", "#a9a597", .5); });
    // ---- 散水タンク(上のドームと下の殻の間) ----
    g.clipd(CV, function () { [-1, 1].forEach(function (d) {
      function lo(x) { return 50 + (x - 34) * 22 / 104; }
      g.poly([[X + d * 34, 52], [X + d * R, 52], [X + d * R, lo(R)], [X + d * 34, lo(34)]], g.WT, 0, "none"); g.line("M" + (X + d * 34) + " 52 H" + (X + d * 118), "#e4f0fc", 1);
      g.cutp([[X + d * 30, 42], [X + d * 34, 42], [X + d * 34, lo(34) + 0], [X + d * (R + 2), lo(R)], [X + d * (R + 2), lo(R) + 6], [X + d * 30, 56]]);
    }); });
    g.path(CV, "none", 1);
    [-1, 1].forEach(function (d) { // 散水ヘッダ
      var x = X + d * 62; g.tube([g.port("dw" + d, x, 60), [x, 69, 0]], COND, 2.6, { b: 1 }); g.valve(x, 64.6, .55, "#3070d0", true); g.tube([g.port("sh" + d + "a", x - 20, 69), g.port("sh" + d + "b", x + 20, 69)], COND, 2.2, { nofl: 1 }); range(6, function (k) { g.line("M" + (x - 17 + k * 7) + " 70.4 l-1.6 2.6 M" + (x - 17 + k * 7) + " 70.4 l1.6 2.6", COND, .7); });
    });
    var SX = 98, PX = 56, ST = 90;
    var stR = g.port("sgR.st", X + SX, ST - 1), stL = g.port("sgL.st", X - SX, ST - 1), fwR = g.port("sgR.fw", X + SX + 13.6, 118), fwL = g.port("sgL.fw", X - SX + 13.6 - 6, 121.4, 10.9);
    g.clipd(CV, function () {
      g.tube([stL, [X - SX, 80, 0], [X + SX + 6, 80, 0]], STEAM, 3.6, { b: 1, r: 6, n: "msL" });
      g.tube([[X + 124, 156, 0], [X + 104, 160, 30], [X - 66, 160, 30], [X - 66, 128, 30], [X - SX + 18, 121.4, 10.9], fwL], FEED, 2.4, { a: 1, r: 4, n: "fwL" });
    });
    // ---- 燃料交換機室(両側)・カランドリアボールト ----
    [[X - R, X - 40], [X + 40, X + R]].forEach(function (c) { g.room(c[0], 292, c[1] - c[0], 118, 34, "#c2bcae", "#9d9888"); });
    g.rect(X - 40, 174, 80, 28, "#c2bcae", .6);
    g.rect(X - R, 292, R * 2, 10, g.C, 0, 0, "none"); g.line("M" + (X - R) + " 292 H" + (X + R), "#000", .9);
    var CY = 252, CRr = 29, CL = 27;
    g.rect(X - 32, 206, 64, 84, g.WT, .9);                                                                                    // ボールトの軽水
    g.rect(X - 41, 289, 82, 13, g.C, 0, 0, "none"); g.line("M" + (X - 42) + " 290 H" + (X + 42), "#000", .9);
    [-1, 1].forEach(function (d) { g.cut(d < 0 ? X - 42 : X + 32, 198, 10, CY - CRr - 2 - 198); g.cut(d < 0 ? X - 42 : X + 32, CY + CRr + 2, 10, 290 - CY - CRr - 2); });
    // カランドリア(軸を含む面で切断): 重水減速材・管板・端部遮へい
    g.rect(X - CL, CY - CRr, CL * 2, CRr * 2, CUT, .9); g.rect(X - CL + 1.6, CY - CRr + 1.6, CL * 2 - 3.2, CRr * 2 - 3.2, "#8cc8e4", .4);
    [-1, 1].forEach(function (d) { g.rect(d < 0 ? X - 42 : X + CL, CY - CRr - 2, 15, CRr * 2 + 4, "#8d969e", .9); g.rect(d < 0 ? X - 40 : X + CL + 2, CY - CRr, 11, CRr * 2, g.GR, .4); });
    // 反応度装置(停止棒・調整棒・液体ゾーン)とデッキ
    range(8, function (k) { var x = X - 21 + k * 6; g.line("M" + x + " 202 V" + (CY + (k % 2 ? 4 : 22)), "#33393f", 1.6); g.line("M" + x + " 202 V" + (CY + (k % 2 ? 4 : 22)), k % 2 ? "#c8ced4" : "#e0c060", .8); g.rect(x - 1.7, 184, 3.4, 15, k % 2 ? "#6a737c" : "#b08a18", .4); });
    g.cut(X - 42, 198, 84, 7);
    // 燃料チャネルと端部
    var rows = 11, ry = function (j) { return CY - 24 + j * 4.8; };
    range(rows, function (j) { g.rect(X - 55, ry(j) - 1.1, 110, 2.2, "#d8dde2", .4); g.rect(X - CL + 2, ry(j) - .8, CL * 2 - 4, 1.6, "#e8b050", .2); });
    [-1, 1].forEach(function (d) { range(rows, function (j) { g.rect(d < 0 ? X - 57 : X + 50, ry(j) - 1.7, 7, 3.4, "#aeb7bf", .4); }); });
    // ---- 1 次系: ヘッダ・フィーダ ----
    var M = {};
    [-1, 1].forEach(function (d) {
      var n = d < 0 ? "L" : "R", rih = [X + d * 60, 194], roh = [X + d * 104, 194], q;
      // 入口フィーダ(青)・出口フィーダ(橙)
      range(rows, function (j) {
        var out = (j + (d < 0 ? 1 : 0)) % 2 === 0, x = X + d * (50.6 + (rows - j) * .5), c = out ? "#d86a30" : "#3a78c8", yy = 206 + (out ? 6 + (j % 6) * 1.2 : 0);
        var dd = out ? "M" + f1(x) + " " + f1(ry(j)) + " V" + f1(yy + 3) + " q0 -3 " + (d * 3) + " -3 H" + f1(roh[0] - d * (4 + j * .3)) + " q" + (d * 3) + " 0 " + (d * 3) + " -4 V197" : "M" + f1(x) + " " + f1(ry(j)) + " V206 q0 -3 " + (d * 2) + " -4 L" + f1(rih[0] + (j - 5) * .5) + " 197";
        g.line(dd, "#222", 1.5); g.line(dd, c, .9);
      });
      g.dcyl(rih[0] - 4 , 196, 4.4, 14, { end: "#3a78c8" }); g.dcyl(roh[0] - 4, 196, 4.4, 14, { end: "#d86a30" });
      M[n] = { ri: g.port("rih" + n, rih[0], 189), ro: g.port("roh" + n, roh[0], 189) };
    });
    // ---- 蒸気発生器室の床(切断面) ----
    g.cut(X - R, FL, R * 2, 6);
    // ---- 蒸気発生器・ポンプ ----
    [-1, 1].forEach(function (d) {
      var n = d < 0 ? "L" : "R", s = X + d * SX, p, px = X + d * PX;
      [-9, 9].forEach(function (q) { g.rect(s + q - 1.2, 148, 2.4, FL - 148, "#59626a", .4); });
      [-6, 6].forEach(function (q) { g.rect(px + q - 1, 160, 2, FL - 160, "#59626a", .4); });
      p = M["p" + n] = vpump(g, "pht" + n, px, 163, .9, 26);
      g.hole(X + d * 104 - 3.4, FL, 6.8, 6); g.hole(X + d * 92 - 3.2, FL, 6.4, 6); g.hole(px - 3.2, FL, 6.4, 6); g.hole(X + d * 40 - 3.2, FL, 6.4, 6);
      g.tube([M[n].ro, [X + d * 104, 160, 0], g.port("sg" + n + ".h", X + d * 104, 158)], HOT, 4, { n: "roh-sg" + n });
      g.tube([g.port("sg" + n + ".c", X + d * 92, 158), [X + d * 92, 180, 0], [px, 180, 0], p.b], "#3a78c8", 3.8, { n: "sg-p" + n, r: 5 });
      var q = d < 0 ? p.r : p.l;
      g.tube([q, [X + d * 40, q[1], 0], [X + d * 40, 184, 0], [X + d * 60, 184.4, 0], M[n].ri], COLD, 3.4, { r: 4, n: "p-rih" + n });
      var pr = g.dome(13.6, 100, 10, true).concat([[13.6, 114], [9.6, 122], [9.6, 150]], g.dome(9.6, 150, 10, false));
      if (d > 0) {
        g.revol(s, pr, { sec: 1.6 }); g.rect(s - 11.8, 109, 23.6, 5, g.WT, 0, 0, "none"); g.poly([[s - 11.8, 114], [s + 11.8, 114], [s + 8, 122], [s - 8, 122]], "#7fa9d8", 0, "none"); g.rect(s - 8, 122, 16, 25, "#5f94cc", 0, 0, "none"); g.line("M" + (s - 11.8) + " 109 h23.6", "#e4f0fc", .8);
        range(3, function (k) { var a = 2 + k * 2; g.line("M" + (s - a) + " 147 V127 A" + a + " " + a + " 0 0 1 " + (s + a) + " 127 V147", "#e0b060", .8); }); g.rect(s - 8.4, 147, 16.8, 2.4, "#8d969e", .4); g.line("M" + s + " 149 V159", CUT, 1.1);
        range(4, function (k) { g.rect(s - 10 + k * 5.6, 99, 3, 8, "#c8ced4", .4); });
      } else { g.revol(s, pr, {}); g.line("M" + (s - 13.6) + " 101 q13.6 4 27.2 0 M" + (s - 13.6) + " 114 q13.6 4 27.2 0 M" + (s - 9.6) + " 122 q9.6 3.4 19.2 0 M" + (s - 9.6) + " 148 q9.6 3.4 19.2 0", "#4a525a", .6); }
    });
    // 加圧器(出口ヘッダの立ち上がりとつながる)
    var zx = X + 8; [-6, 6].forEach(function (q) { g.rect(zx + q - 1, 156, 2, FL - 156, "#59626a", .4); });
    g.revol(zx, g.dome(9, 100, 7, true).concat([[9, 154]], g.dome(9, 154, 7, false)), { sec: 1.5 }); g.rect(zx - 7.5, 122, 15, 32, g.WT, 0, 0, "none"); g.path("M" + (zx - 7.5) + " 154 A7.5 5.4 0 0 0 " + (zx + 7.5) + " 154 Z", "#3f78b8", 0, "none"); g.line("M" + (zx - 7.5) + " 122 h15", "#e4f0fc", .8); range(3, function (k) { g.line("M" + (zx - 4 + k * 4) + " 157 V140", "#d87030", .9); });
    g.hole(zx - 2.4, FL, 4.8, 6);
    g.tube([g.port("pzr.b", zx, 161), [zx, 177.4, 0], [X + 104, 177.4, 0]], HOT, 2.2, { b: 1, r: 4, n: "surge" });
    // ---- 燃料交換機(両端。右はチャネルにつながった状態) ----
    [-1, 1].forEach(function (d) {
      var a = d < 0 ? X - 124 : X + 72, cy = d < 0 ? 258 : ry(6), xs = d < 0 ? [X - 118, X - 82] : [X + 82, X + 118];
      xs.forEach(function (x) { g.rect(x - 2, 218, 4, 74, YEL, .6); });
      g.box(xs[0] - 5, 224, 46, 5, 10, "#c89818", .6);
      g.box(xs[0] - 6, cy + 14, 48, 6, 12, YEL, .7);
      g.hcyl(a + 10, a + 42, cy, 8.4, { head: 5 }); g.rect(a + 16, cy - 8.4, 3, 16.8, "#7a848e", .4); g.rect(a + 33, cy - 8.4, 3, 16.8, "#7a848e", .4);
      if (d > 0) { g.rect(X + 57, cy - 3.4, 21, 6.8, g.MV, .7); g.rect(X + 55, cy - 2.6, 4, 5.2, "#59626a", .4); } else { g.rect(X - 79, cy - 3.4, 12, 6.8, g.MV, .7); }
    });
    // ---- 主蒸気・給水の貫通部とタービン建屋 ----
    g.path("M408 318 V118 H428 V318 Z", g.C, 1.1); g.room(411, 180, 14, 56, 12); g.room(411, 296, 14, 108, 12);
    var T = turbineHall(g, { t: t, x0: 426, x1: 928, parts: [["HP", 42, "HP"], ["LP", 56, "LP"], ["LP", 56, "LP"], ["LP", 56, "LP"]], gen: 62, left: 132, msr: true, msrW: 64, msrX: 24, da: true, ms: 146, msFrom: [414, 146, 0], fw: 233, fwTo: [[418, 233, 0], [418, 156, 0], [X + SX + 20, 156, 0], [X + SX + 20, 118, 0], fwR], sv: 548 });
    [142, 152].forEach(function (y) { g.hole(X + R, y, 11, 8); });
    g.tube([[418, 170, 0], [418, 156, 0], [X + SX + 20, 156, 0], [X + SX + 20, 118, 0], fwR], FEED, 3.4, { a: 1, n: "fwR" });
    g.tube([stR, [X + SX, 80, 0], [X + 128, 80, 0], [X + 128, 146, 0], [418, 146, 0]], STEAM, 4.4, { b: 1, r: 6, n: "msR" });
    g.valve(418, 146, .7);
    var tr = trafo(g, "mt", 940, 300, 1);
    g.hole(920, 236, 8, 8); g.hole(T.gen.o[0] - 4, T.F, 8, T.sl);
    g.tube([T.gen.o, [T.gen.o[0], 240, 0], [934, 240, 0], [934, tr.lv[1], 3], tr.lv], IPB, 4.4, { n: "ipb" });
    // ---- 札 ----
    g.col(4, 42, 20, [[X - 90, 57, t("散水タンク", "DOUSING TANK")], [X - SX, 104, t("蒸気発生器 ×4", "STEAM GEN ×4")], [X - PX, 134, t("1次冷却材ポンプ ×4", "PHT PUMPS ×4")], [zx - 4, 130, t("加圧器", "PRESSURIZER")], [X - 104 - 3, 192, t("出口・入口ヘッダ", "HEADERS")], [X - 74, 212, t("フィーダ管", "FEEDERS")], [X - 16, 190, t("反応度装置", "REACTIVITY MECH.")], [X - 100, 258, t("燃料交換機 ×2", "FUELLING M/C ×2")]]);
    g.row(321.5, 120, 420, [[X - 12, CY + 14.4, t("燃料チャネル 380本", "380 FUEL CHANNELS")], [X + 18, CY + 26, t("カランドリア", "CALANDRIA")], [X + 30, 286, t("軽水ボールト", "VAULT")]]);
    hallLabels(g, T, { y1: 77, x0: 432, x1: 930 });
    g.call(958, 268, 994, 224, t("主変圧器", "TRANSFORMER"), "end");
    g.dvs(560, 44, 100, [[t("出口ヘッダ圧力", "ROH PRESS"), "9.9", "MPa"], [t("主蒸気圧力", "SG PRESS"), "4.7", "MPa"], [t("原子炉熱出力", "THERMAL"), "2064", "MWt"], [t("電気出力", "OUTPUT"), "728", "MWe"]]);
    return g;
  }
  /* ---------- 6号機 VVER-1200(AES-2006 V-392M) ----------
   * 内側 PC・外側 RC の二重格納容器。蒸気発生器は横置き 4 基。原子炉容器の出口ノズル(上の段)→ 高温側コレクタ → SG →
   * 低温側コレクタ → 主循環ポンプ ГЦН の下から吸込み → 入口ノズル(下の段)。
   * 受動的熱除去 СПОТ は V-392M 型では空気冷却(外側格納容器の外の熱交換器 → 風道 → 頂部の排気筒)。タービンは 低圧2 + 高圧 + 低圧2。 */
  function vver1200(en) {
    var g = G("b9", en), t = g.t, X = 285, SP = 130, i;
    g.title(t("原子炉建屋・タービン建屋 断面(VVER-1200)", "BUILDING SECTION (VVER-1200)"));
    g.ground(300);
    function shell(r, top, yb) { return "M" + (X - r) + " " + yb + " V" + SP + " A" + r + " " + (SP - top) + " 0 0 1 " + (X + r) + " " + SP + " V" + yb + " Z"; }
    // СПОТ の風道(外側ドームに沿う)と頂部の排気筒
    var AXW = 154;
    [-1, 1].forEach(function (d) {
      var a = [[X + d * 161, SP - 1 - (d < 0 ? 4 : 14), 0], [X + d * 158, SP - 14, 0]]; for (var k = 1; k <= 12; k++) { var q = (6 + k * 6.3) * Math.PI / 180; a.push([X + d * AXW * Math.cos(q), SP - 116 * Math.sin(q), 0]); }
      a[0].n = 1; g.ports.push(a[0]); a.push(Object.assign([X + d * 9, 17, 0], { n: 1 })); g.ports.push(a[a.length - 1]);
      g.tube(a, "#aab4bc", 6, { nofl: 1, n: "duct" });
    });
    g.path(shell(150, 21, 318), g.C, 1.4); g.path(shell(142, 28, 300), "#cfd5da", 1); g.path(shell(134, 34, 318), g.C, 1.2);
    g.vcyl(X, 9, 22, 11, { k: .28 }); g.vcyl(X, 5, 8, 14, { k: .28 });
    var CV = shell(128, 41, 272);
    g.path(CV, g.CV, 1);
    g.clipd(CV, function () {
      g.path("M" + (X - 128) + " 272 A128 28 0 0 1 " + (X + 128) + " 272 Z", "#a9a597", .5);
      g.line("M" + (X - 128) + " " + SP + " A128 34 0 0 1 " + (X + 128) + " " + SP, "#8f897b", .7);
      [-.72, -.38, 0, .38, .72].forEach(function (u) { g.line("M" + (X + 128 * u) + " " + (SP - 34 * Math.sqrt(1 - u * u)) + " Q" + (X + 118 * u) + " 66 " + X + " 41", "#b3ad9f", .6); });
      g.line("M" + (X - 126) + " 111 A126 32 0 0 1 " + (X + 126) + " 111", "#4a5158", 3.2); g.line("M" + (X - 126) + " 110 A126 32 0 0 1 " + (X + 126) + " 110", "#9aa4ac", 1.2);
    });
    var LF = 272, HN = 222, CN = 234, SY = 202, SR = 12, sR = X + 56, sL = X - 56 - 50, RZ = 26;
    var stR = g.port("sgR.st", sR + 16, SY - SR), stL = g.port("sgL.st", sL + 34, SY - SR), fwR = g.port("sgR.fw", sR + 42, SY - SR), fwL = g.port("sgL.fw", sL + 8, SY - SR);
    g.clipd(CV, function () { g.tube([stL, [sL + 34, 180, 0], [sL + 34, 156, 0], [sL + 34, 156, 60], [X + 60, 156, 60], [X + 104, 156, 22], g.j(X + 124, 149.4, 0)], STEAM, 3.4, { b: 1, r: 7, n: "msL" }); });
    // ---- 蒸気発生器室の奥 ----
    [[X - 122, X - 34], [X + 34, X + 122]].forEach(function (c) { g.room(c[0], LF, c[1] - c[0], LF - 170, 34, "#c2bcae", "#9d9888"); });
    // 左の SG への給水(奥を通る)・ハイドロアキュムレータからの注水管
    g.clip(X - 122, 166, 250, LF - 166, function () {
      g.tube([[X + 118, 182, 0], [X + 106, 188, 20], [X + 106, 217, 36], [sL - 8, 217, 36], [sL - 8, 186, 20], [sL + 8, 184, 0], fwL], FEED, 2.4, { a: 1, r: 4, n: "fwL" });
      g.tube([g.port("ge.b", X - 112, 172, 8), [X - 112, 216, 8], [X - 34, 216, 8], g.port("rv.ge", X - 17 - 4.4, 216, 8)], CW, 2.2, { n: "ge", r: 4 });
      g.tube([g.port("pz.b", X + 104, 174, 16), [X + 104, 226, 16], [X + 66, 226, 16], [X + 66, HN, 0]], HOT, 2.4, { b: 1, n: "surge", r: 4 });
    });
    g.rect(X - 134, LF, 268, 28, g.C, 0, 0, "none"); g.line("M" + (X - 128) + " " + LF + " H" + (X + 128), "#000", .9);
    // 原子炉キャビティ・燃料取替キャビティ・コアキャッチャ
    g.rect(X - 24, 206, 48, 96, "#8d8778", .8);
    g.path("M" + (X - 36) + " 170 V206 H" + (X + 36) + " V170 Z", "#bdb7a8", .8); g.poly([[X - 36, 206], [X - 25, 199], [X + 36, 199], [X + 36, 206]], "#a9a597", .4);
    [-1, 1].forEach(function (d) { function bx(a, b, y0, y1) { g.cut(d < 0 ? X - b : X + a, y0, b - a, y1 - y0); } bx(24, 34, 206, 302); bx(34, 42, 170, 212); });
    g.path("M" + (X - 21) + " 278 V292 Q" + (X - 21) + " 299 " + (X - 13) + " 299 H" + (X + 13) + " Q" + (X + 21) + " 299 " + (X + 21) + " 292 V278 L" + (X + 17.6) + " 278 V291 Q" + (X + 17) + " 295.6 " + (X + 12) + " 295.6 H" + (X - 12) + " Q" + (X - 17) + " 295.6 " + (X - 17.6) + " 291 V278 Z", CUT, .7);
    g.path("M" + (X - 17.6) + " 285 V291 Q" + (X - 17) + " 295.6 " + (X - 12) + " 295.6 H" + (X + 12) + " Q" + (X + 17) + " 295.6 " + (X + 17.6) + " 291 V285 Z", g.E, .5);
    g.poly([[X - 24, 272], [X - 9, 277], [X - 9, 279], [X - 24, 276]], "#7a848e", .5); g.poly([[X + 24, 272], [X + 9, 277], [X + 9, 279], [X + 24, 276]], "#7a848e", .5);
    // ---- ループ ----
    var RC = {};
    [-1, 1].forEach(function (d) {
      var n = d < 0 ? "L" : "R", s = d < 0 ? sL : sR, hx = d < 0 ? s + 38 : s + 12, cx = d < 0 ? s + 14 : s + 36, rx = X + d * 47 - RZ * OX;
      g.at(RZ, function () { [-6, 6].forEach(function (q) { g.rect(rx + q - 1, 240, 2, LF - 240, "#59626a", .4); }); RC[n] = vpump(g, "gcn" + n, rx, CN + 7.3, .86, 24); });
      var p = RC[n];
      g.hole(d < 0 ? X - 34 : X + 24, 217, 10, 21);
      g.tube([d < 0 ? p.r : p.l, [X + d * 28 - 20 * OX, CN, 20], g.port("rv.c" + n, X + d * 17 - 10 * OX, CN, 10)], COLD, 3.4, { r: 4, n: "cold" + n });
      g.tube([g.port("sg" + n + ".c", cx, SY + SR + 3), [cx, 256, 0], [rx, 256, RZ], p.b], "#3a78c8", 3.6, { n: "xleg" + n });
      g.tube([g.port("rv.h" + n, X + d * 17, HN), [hx, HN, 0], g.port("sg" + n + ".h", hx, SY + SR + 3)], HOT, 4.2, { r: 4, n: "hot" + n });
      // 横置き蒸気発生器(中心の面で切断)
      saddles(g, [s + 4, s + 46], SY + SR - 2, LF, 4);
      g.path("M" + s + " " + (SY - SR) + " H" + (s + 50) + " A8 12 0 0 1 " + (s + 50) + " " + (SY + SR) + " H" + s + " A8 12 0 0 1 " + s + " " + (SY - SR) + " Z", CUT, .9);
      var ip = "M" + s + " " + (SY - SR + 1.8) + " H" + (s + 50) + " A6.4 10.2 0 0 1 " + (s + 50) + " " + (SY + SR - 1.8) + " H" + s + " A6.4 10.2 0 0 1 " + s + " " + (SY - SR + 1.8) + " Z";
      g.path(ip, g.IV, .4); g.clipd(ip, function () { g.rect(s - 10, SY - 5, 72, 20, g.WT, 0, 0, "none"); g.line("M" + (s - 10) + " " + (SY - 5) + " h72", "#e4f0fc", .8); });
      range(4, function (k) { g.line("M" + (s - 3) + " " + (SY - 1.6 + k * 2.9) + " H" + (s + 53), "#e0b060", 1); });
      g.line("M" + (s + 4) + " " + (SY - 7.4) + " H" + (s + 46), "#c8ced4", 1.4, "2 1.4");
      [[hx, HOT], [cx, COLD]].forEach(function (q) { g.rect(q[0] - 2.6, SY - 7, 5.2, SR + 10, q[1], .7); g.rect(q[0] - 3.8, SY + SR - .6, 7.6, 3.6, "#6a737c", .5); });
    });
    // ---- 運転床(切断面)と、その上の加圧器・ハイドロアキュムレータ ----
    [[X - 128, X - 42], [X + 42, X + 128]].forEach(function (c) { g.cut(c[0], 166, c[1] - c[0], 6); });
    g.hole(sL + 31, 166, 6, 6); g.tube([stL, g.j(sL + 34, 163.5, 0)], STEAM, 3.4, { n: "msL0" });
    g.at(8, function () { g.revol(X - 112, g.dome(7.5, 134, 5, true).concat([[7.5, 160]], g.dome(7.5, 160, 5, false)), { sec: 1.3 }); g.rect(X - 118, 143, 12, 18, g.WT, 0, 0, "none"); g.path("M" + (X - 118) + " 160.6 A6 3.8 0 0 0 " + (X - 106) + " 160.6 Z", "#3f78b8", 0, "none"); g.line("M" + (X - 118) + " 143 h12", "#e4f0fc", .8); [-5, 5].forEach(function (q) { g.rect(X - 112 + q - .8, 162, 1.6, 6, "#59626a", .3); }); });
    g.at(16, function () { var x = X + 104; [-5, 5].forEach(function (q) { g.rect(x + q - .8, 166, 1.6, 5, "#59626a", .3); }); g.revol(x, g.dome(7.5, 131, 5, true).concat([[7.5, 164]], g.dome(7.5, 164, 5, false)), { sec: 1.3 }); g.rect(x - 6, 146, 12, 19, g.WT, 0, 0, "none"); g.path("M" + (x - 6) + " 164.6 A6 3.8 0 0 0 " + (x + 6) + " 164.6 Z", "#3f78b8", 0, "none"); g.line("M" + (x - 6) + " 146 h12", "#e4f0fc", .8); range(3, function (k) { g.line("M" + (x - 3 + k * 3) + " 166 V152", "#d87030", .8); }); });
    // ---- 原子炉容器 ----
    range(6, function (k) { g.rect(X - 10.6 + k * 4, 158, 2.2, 38, "#6a737c", .4); }); g.rect(X - 13, 170, 26, 2.4, "#8d969e", .4);
    g.revol(X, g.dome(16, 206, 13, true).concat([[17, 210], [17, 258]], g.dome(17, 258, 12, false)), { sec: 2.4 });
    g.rect(X - 20.5, 205, 7, 5, "#6a737c", .6); g.rect(X + 13.5, 205, 7, 5, "#6a737c", .6);
    g.rect(X - 14.6, 211, 29.2, 47, "#5f94cc", 0, 0, "none"); g.path("M" + (X - 14.6) + " 258 A14.6 9.6 0 0 0 " + (X + 14.6) + " 258 Z", "#4a80ba", 0, "none");
    g.rect(X - 11.6, 209, 23.2, 51, "#7fb0de", .4); g.line("M" + (X - 11.6) + " 209 V260 M" + (X + 11.6) + " 209 V260", "#59626a", 1.3);
    range(5, function (k) { g.rect(X - 9 + k * 4, 210, 1.8, 26, "#c8ced4", .3); }); g.rect(X - 10.8, 235.6, 21.6, 1.8, "#8d969e", .3);
    g.rect(X - 10.2, 238.6, 20.4, 18, "#e8b050", .5); range(6, function (k) { g.line("M" + (X - 7.4 + k * 3) + " 238.6 V256.6", "#a87020", .5); });
    [-1, 1].forEach(function (d) { g.rect(X + (d < 0 ? -17.6 : 11), HN - 2.2, 6.6, 4.4, HOT, .4); });
    // ---- ポーラクレーン ----
    g.clipd(CV, function () { craneX(g, X - 119, X + 119, 113, { s: .95, tx: X + 40, hook: 118, wl: X - 128, wr: X + 128, cab: X - 60 }); });
    // ---- 主蒸気隔離弁室・タービン建屋 ----
    g.path("M435 318 V136 H458 V318 Z", g.C, 1.1); g.room(438, 200, 18, 58, 14); g.room(438, 296, 18, 88, 14);
    [[X + 128, 145, 9], [X + 128, 171.4, 8], [X + 128, 178, 7]].forEach(function (h) { g.hole(h[0], h[1], 22, h[2]); });
    g.hole(434, 145, 5, 9); g.hole(434, 171.4, 5, 8); g.hole(434, 178, 5, 7);
    var T = turbineHall(g, { t: t, x0: 456, x1: 930, parts: [["LP", 48, "LP"], ["LP", 48, "LP"], ["HP", 38, "HP"], ["LP", 48, "LP"], ["LP", 48, "LP"]], gen: 54, left: 105, msr: true, msrW: 48, msrX: 20, da: true, daW: 68, daRx: 547 - 8 * OX, ms: 175.4, msFrom: [447, 175.4, 0], fw: 233, fwTo: [[449, 233, 0], [449, 182, 0], [sR + 42, 182, 0], fwR], roof: 92, craneS: .9 });
    g.tube([stR, [sR + 16, 175.4, 0], [449, 175.4, 0]], STEAM, 4.4, { b: 1, r: 4, n: "msR" });
    g.tube([g.j(X + 124, 149.4, 0), [443, 149.4, 0], [443, 175.4, 0]], STEAM, 3, { a: 1, b: 1, r: 4 }); g.valve(446.5, 175.4, .7);
    // ---- 受動的熱除去 СПОТ(空気冷却) ----
    [-1, 1].forEach(function (d) {
      var bx = d < 0 ? X - 172 : X + 151, cxx = d < 0 ? X - 161 : X + 160;
      if (d < 0) { g.poly([[X - 172, 146], [X - 150, 146], [X - 150, 160]], "#8a929a", .7); }
      g.box(bx, 146 - (d < 0 ? 0 : 10), 20, 24, 8, "#9aa4ae", .8); range(4, function (k) { g.line("M" + (bx + 3) + " " + (146 - (d < 0 ? 0 : 10) - 19 + k * 4.6) + " h14", "#33393f", 1.4); });
    });
    var iR = g.port("spR.i", 450, 136), oR = g.port("spR.o", 440, 136);
    g.tube([iR, [450, 157, 0], [443, 157, 0]], STEAM, 1.8, { b: 1, r: 3, n: "spotR-i" }); g.tube([oR, [440, 182, 0]], FEED, 1.8, { b: 1, n: "spotR-o" });
    var iL = g.port("spL.i", X - 158, 146), oL = g.port("spL.o", X - 167, 146);
    g.hole(X - 150, 177.4, 22, 5); g.hole(X - 150, 184, 22, 5);
    g.tube([[sL + 34, 180, 0], [X - 158, 180, 0], iL], STEAM, 2, { a: 1, r: 4, n: "spotL-i" }); g.tube([oL, [X - 167, 186.4, 0], [sL + 8, 186.4, 0]], FEED, 2, { b: 1, r: 4, n: "spotL-o" });
    // ---- 主変圧器 ----
    var tr = trafo(g, "mt", 942, 300, .96);
    g.hole(922, 236, 8, 8); g.hole(T.gen.o[0] - 4, T.F, 8, T.sl);
    g.tube([T.gen.o, [T.gen.o[0], 240, 0], [936, 240, 0], [936, tr.lv[1], 3], tr.lv], IPB, 4.4, { n: "ipb" });
    // ---- 札 ----
    g.col(4, 42, 19, [[X - 84, 44, t("二重格納容器", "DOUBLE CONTAINMENT")], [X - 60, 108.5, t("ポーラクレーン", "POLAR CRANE")], [X - 166, 134, t("СПОТ 空冷熱交換器", "SPOT AIR HX")], [X - 108, 150, t("ハイドロアキュムレータ ГЕ", "HYDROACCUMULATOR")], [sL + 20, 200, t("横置き蒸気発生器 ×4", "HORIZONTAL SG ×4")], [X - 47, 230, t("主循環ポンプ ГЦН ×4", "RCP ×4")]].map(function (d) { return d; }));
    g.row(321.5, 130, 452, [[X - 16, 250, t("原子炉容器", "REACTOR VESSEL")], [X + 2, 248, t("炉心 163体", "CORE 163 FA")], [X + 18, 291, t("コアキャッチャ", "CORE CATCHER")]]);
    g.row(30, 340, 540, [[X + 8, 13, t("СПОТ 排気筒", "SPOT DEFLECTOR")]]);
    g.call(X + 108 + 5, 142, 446, 60, t("加圧器", "PRESSURIZER"), "start");
    hallLabels(g, T, { kGen: .08, y1: 73, x0: 446, x1: 932, kLp: 2 });
    g.call(958, 268, 994, 224, t("主変圧器", "TRANSFORMER"), "end");
    g.dvs(590, 44, 96, [[t("1次冷却材圧力", "RCS PRESS"), "16.2", "MPa"], [t("主蒸気圧力", "SG PRESS"), "7.0", "MPa"], [t("原子炉熱出力", "THERMAL"), "3200", "MWt"], [t("電気出力", "OUTPUT"), "1200", "MWe"]]);
    return g;
  }
  /* ---------- 7号機 GTHTR300(高温ガス炉・ヘリウムガスタービン直接サイクル) ----------
   * 原子炉圧力容器・動力変換容器(横置き)・熱交換器容器(縦置き)の 3 つを、同軸の二重管でつなぐ。
   * ヘリウム: 炉心(上 → 下)→ 高温プレナム → 二重管の内側 → タービン → 再生熱交換器 → 前置冷却器 → 圧縮機 → 再生熱交換器(反対側)→
   * 二重管の外側 → 炉心の上へ。発電機は右端の別の容器の中(保守の時に右へ引き抜く)。 */
  function gthtr300(en) {
    var g = G("b10", en), t = g.t, GL = 146, B = 306, X = 184, AX = 250, i;
    g.title(t("原子炉建屋 断面(GTHTR300 ガスタービン直接サイクル)", "REACTOR BUILDING SECTION (GTHTR300 DIRECT GT CYCLE)"));
    g.ground(GL);
    g.path("M104 322 V72 H900 V322 Z", g.C, 1.4);
    var hall = g.room(114, 136, 776, 54, 54); g.pilasters(hall, 60);
    var c1 = g.room(114, B, 140, 162, 40, "#c2bcae", "#9d9888"), c2 = g.room(264, B, 626, 162, 90, "#c6c2b6", "#a39f90", "#b0aa9c"); g.pilasters(c2, 84, "#b8b3a6");
    var HOTc = "#d03010", MID = "#e0903a", CLD = "#2a90c8", CWM = "#2a9a7a";
    // ---- 上の階: 天井クレーン・燃料交換機 ----
    craneZ(g, hall, 616, 107.6, { s: .76, hook: 113, cols: [250, 366, 482, 714, 830] });
    // 床(切断面)の口: 原子炉の真上の遮へいふた
    function fhm() { g.at(6, function () { fuelBridge(g, X - 34, X + 28, 136, 14, X - 6, 128, .8); g.vcyl(X - 6, 111, 128, 5.6, {}); g.line("M" + (X - 11.6) + " 115 q5.6 3 11.2 0 M" + (X - 11.6) + " 125 q5.6 3 11.2 0", "#59626a", .5); g.rect(X - 9, 129, 6, 7, "#59626a", .5); }); }
    g.cut(114, 136, 776, 8); g.rect(X - 38, 135, 76, 9, "#8d969e", .8); g.line("M" + (X - 14) + " 135 V144 M" + (X + 14) + " 135 V144", "#59626a", .7); fhm();
    // ---- 炉容器冷却設備(自然循環の空気): 冷却パネル → 立ち上がり管 → 屋上の排気筒 ----
    g.vcyl(122, 46, 72, 5, {}); g.vcyl(122, 42, 45, 7, {});
    var pT = g.port("vcs.t", 122, 72);
    g.tube([g.port("panel2", 238, 163), [238, 154, 0], [122, 154, 0], [122, 80, 0], pT], AIR, 3, { r: 4, nofl: 1, n: "vcs-up" });
    [130, 238].forEach(function (x) { range(3, function (k) { var a = x - 3 + k * 3; g.line("M" + a + " 166 V288", "#222", 2.4); g.line("M" + a + " 166 V288", AIR, 1.4); }); g.rect(x - 5.4, 163, 10.8, 4, AIR, .5); g.rect(x - 5.4, 287, 10.8, 4, AIR, .5); g.ports.push(Object.assign([x, 163, 0], { n: "panel" })); });
    g.tube([[130, 163, 0], [130, 154, 0]], AIR, 2.6, { b: 1 });
    [130, 238].forEach(function (x) { g.rect(x - 1, 291, 2, 15, "#59626a", .4); });
    // ---- 原子炉圧力容器 ----
    g.poly([[X - 30, 282], [X + 30, 282], [X + 34, B], [X - 34, B]], "#7a848e", .7); range(5, function (k) { g.rect(X - 24 + k * 11, 288, 5, B - 288, "#4a525a", .3); });
    range(7, function (k) { g.rect(X - 19.4 + k * 6, 150, 2.6, 26, "#6a737c", .4); });
    g.revol(X, g.dome(38, 184, 20, true).concat([[38, 272]], g.dome(38, 272, 18, false)), { sec: 2.6 });
    g.rect(X - 42, 181, 84, 5, "#6a737c", .7); g.line("M" + (X - 42) + " 183.5 H" + (X + 42), "#33393f", .7);
    g.rect(X - 31, 190, 62, 48, g.GR, .7); g.rect(X - 31, 238, 62, 8, "#6a6e74", .6);                                          // 黒鉛反射体・下部の黒鉛
    [-1, 1].forEach(function (d) { range(6, function (k) { g.rect(d < 0 ? X - 23 : X + 9, 193 + k * 7.2, 14, 6.6, "#e07020", .5); range(3, function (m) { g.line("M" + (d < 0 ? X - 19.6 + m * 3.6 : X + 12.4 + m * 3.6) + " " + f1(194 + k * 7.2) + " v4.6", "#8a3a08", .7); }); }); });   // 環状の炉心(黒鉛ブロック 6 段)
    [-26.6, -4.6, 4.6, 26.6].forEach(function (u) { g.line("M" + (X + u) + " 172 V212", "#222", 2.4); g.line("M" + (X + u) + " 172 V212", "#c8ced4", 1.4); });   // 制御棒(反射体の中)
    g.rect(X - 31, 247, 62, 9, HOTc, .6); range(5, function (k) { g.rect(X - 25 + k * 12, 247, 2.4, 9, "#6a6e74", .3); }); g.rect(X - 31, 256, 62, 7, "#6a6e74", .6); [-22, 0, 22].forEach(function (u) { g.rect(X + u - 2, 263, 4, 22 - Math.abs(u) * .12, "#59626a", .4); });
    [-1, 1].forEach(function (d) { g.line("M" + (X + d * 33.2) + " 254 V184", MID, 1.8); g.line("M" + (X + d * 33.2) + " 190 l-2 4 m2 -4 l2 4", "#fff0d0", .8); });
    g.path("M" + (X - 31) + " 186 A33 14 0 0 1 " + (X + 31) + " 186 Z", MID, .4); g.line("M" + (X - 10) + " 178 v9 l-2 -3 m2 3 l2 -3 M" + (X + 10) + " 178 v9 l-2 -3 m2 3 l2 -3", "#7a2a08", .9);
    // ---- 二重管: 原子炉 ↔ 動力変換容器 ----
    g.hole(254, AX - 10, 10, 20);
    var PL = 300, PR = 570, PRr = 33, GRt = 690;
    g.tube([g.port("rv.c", X + 36, AX), g.port("pcv.c", PL - 7, AX)], MID, 14, { n: "coax-out" });
    // ---- 動力変換容器(軸を含む面で切断) ----
    saddles(g, [336, 446, 540], AX + PRr - 4, B, 12); saddles(g, [600, 668], AX + 22, B, 9); [336, 446, 540, 600, 668].forEach(function (x) { g.rect(x - 11, B - 3, 22, 3, "#59626a", .4); });
    g.path("M" + PL + " " + (AX - PRr) + " H" + PR + " V" + (AX - 25) + " H" + GRt + " A9 25 0 0 1 " + GRt + " " + (AX + 25) + " H" + PR + " V" + (AX + PRr) + " H" + PL + " A15 " + PRr + " 0 0 1 " + PL + " " + (AX - PRr) + " Z", CUT, 1);
    g.path("M" + PL + " " + (AX - PRr + 2.6) + " H" + (PR - 3) + " V" + (AX + PRr - 2.6) + " H" + PL + " A12.6 " + (PRr - 2.6) + " 0 0 1 " + PL + " " + (AX - PRr + 2.6) + " Z", g.IV, .5); g.path("M" + (PR + 2) + " " + (AX - 22.6) + " H" + GRt + " A7 22.6 0 0 1 " + GRt + " " + (AX + 22.6) + " H" + (PR + 2) + " Z", g.IV, .5);
    [-1, 1].forEach(function (d) { g.rect(PR - 4, d < 0 ? AX - PRr - 4 : AX + 23, 7, 14, "#6a737c", .7); });                    // 容器のフランジ(発電機側を切り離す)
    // 内側の車室: 高温ガスの入口・タービン 6 段・ディフューザ・排気室
    var ES = 398, CI = 540;
    function sy(a) { return a.map(function (p) { return [p[0], AX - p[1]]; }).concat(a.slice().reverse().map(function (p) { return [p[0], AX + p[1]]; })); }
    g.poly(sy([[286, 6.4], [306, 6.4], [316, 17], [364, 22], [386, 25], [412, 25], [412, 7]]), CUT, .8); g.poly(sy([[286, 4.8], [307, 4.8], [317, 15.2], [364, 20.2], [387, 23.2], [410.4, 23.2], [410.4, 7]]), "#a8705a", .4);
    range(6, function (k) { var x = 318 + k * 7.8, r = 14.8 + k * 1; [-1, 1].forEach(function (d) { var a = d < 0 ? AX - r : AX + 8; g.rect(x, a, 2.4, r - 8, "#c8d0d6", .3); g.rect(x + 3.4, a, 2.4, r - 8, "#e08838", .3); }); });
    // 圧縮機 20 段(右の吸込み室 → 左の吐出し)
    g.poly(sy([[424, 7], [424, 15], [440, 15], [528, 22], [530, 26], [554, 26], [554, 7]]), CUT, .8); g.poly(sy([[425.6, 7], [425.6, 13.2], [440, 13.2], [529.6, 20.4], [531.6, 24.2], [552.4, 24.2], [552.4, 7]]), "#54809a", .4);
    range(20, function (k) { var x = 440 + k * 4.4, r = 13 + k * .36; [-1, 1].forEach(function (d) { var a = d < 0 ? AX - r : AX + 8; g.rect(x, a, 1.5, r - 8, "#c8d0d6", .25); g.rect(x + 2, a, 1.5, r - 8, "#8ab0c8", .25); }); });
    // 軸・軸受
    g.path("M312 " + (AX - 3) + " L318 " + (AX - 8) + " H366 L372 " + (AX - 4) + " H434 L440 " + (AX - 8) + " H528 L534 " + (AX - 4) + " H" + (PR + 24) + " V" + (AX + 4) + " H534 L528 " + (AX + 8) + " H440 L434 " + (AX + 4) + " H372 L366 " + (AX + 8) + " H318 L312 " + (AX + 3) + " Z", g.MV, .7);
    [415, 558].forEach(function (x) { g.rect(x, AX - 9, 8, 18, "#8d969e", .7, 1); });
    // 発電機
    [-1, 1].forEach(function (d) { var a = d < 0 ? AX - 20 : AX + 9; g.rect(602, a, 68, 11, g.LM, .5); g.path("M602 " + a + " q-6 1 -6 5.5 q0 4.5 6 5.5 Z", g.CU, .5); g.path("M670 " + a + " q6 1 6 5.5 q0 4.5 -6 5.5 Z", g.CU, .5); });
    g.rect(588, AX - 3, 98, 6, g.MV, .5); g.rect(600, AX - 7.4, 72, 14.8, g.MV, .6); range(3, function (k) { g.line("M604 " + (AX - 4 + k * 4) + " H668", "#c87838", .9); }); [582, 682].forEach(function (x) { g.rect(x, AX - 8, 7, 16, "#8d969e", .7, 1); }); g.itxt(636, AX + 2.8, "G", "middle", 7.5, 700, "#10181f");
    // 内管(高温ヘリウム)を二重管の中へ
    g.tube([g.j(X + 31, 251.4, 0), g.j(288, 251.4, 0)], HOTc, 6.6, { nofl: 1, n: "coax-in" });
    // ---- 熱交換器容器(縦置き、奥 z = 50) ----
    var HX = 780, Z = 50, D1 = 181, D2 = 202;
    var h1 = g.port("hx.1", HX - 33, 196, Z), h2 = g.port("hx.2", HX - 33, 248, Z);
    g.at(Z, function () {
      g.poly([[HX - 26, 286], [HX + 26, 286], [HX + 29, B], [HX - 29, B]], "#7a848e", .7);
      g.revol(HX, g.dome(33, 176, 14, true).concat([[33, 280]], g.dome(33, 280, 14, false)), { sec: 2.4 });
      g.rect(HX - 24, 180, 48, 46, "#3c444c", .6); range(12, function (k) { g.line("M" + (HX - 22 + k * 4) + " 182 V224", k % 2 ? "#e0903a" : "#d8dde2", 1.6); });                                                                                    // 再生熱交換器(プレートフィン)
      g.rect(HX - 24, 236, 48, 42, "#3c444c", .6); range(6, function (k) { g.line("M" + (HX - 21) + " " + (241 + k * 6.4) + " H" + (HX + 21), "#7fc0e8", 1.8); });                                                                                     // 前置冷却器(冷却水の管)
      g.line("M" + (HX - 28) + " 231 H" + (HX + 28), "#59626a", 1.6);
    });
    // ---- 二重管: 動力変換容器 ↔ 熱交換器容器(2 本) ----
    var p1 = g.port("pcv.1", ES, AX - PRr), p2 = g.port("pcv.2", CI + 2, AX - PRr);
    [[p1, D1, h1, MID, HOTc, 700], [p2, D2, h2, "#6ab0d0", CLD, 716]].forEach(function (q, k) {
      var P = k ? [q[0], [q[0][0], q[1], 0], [q[5], q[1], 0], [q[5], 248 + Z * OY, 0], q[2]] : [q[0], [q[0][0], q[1], 0], q[2]];
      g.tube(P, q[3], 10, { r: 9, n: "duct" + k }); var a = P.slice(); a[0] = g.j(a[0][0], a[0][1] + 10, 0); a[a.length - 1] = g.j(HX - 25, a[a.length - 1][1], Z); g.tube(a, q[4], 4.4, { r: 9, nofl: 1, n: "duct-in" + k }); });
    // ---- 前置冷却器の冷却水 → 地上の冷却水設備 ----
    var w1 = g.port("pc.o", HX + 33, 243, Z), w2 = g.port("pc.i", HX + 33, 270, Z);
    g.hole(890, 224, 10, 8); g.hole(890, 251, 10, 8);
    g.tube([w1, [922, 228, 0], [922, 150, 0], g.port("cw.i", 922, 142)], "#c07040", 3.4, { r: 6, n: "cw-out" }); g.tube([g.port("cw.o", 938, 142), [938, 150, 0], [938, 255, 0], w2], CWM, 3.4, { r: 6, n: "cw-in" });
    g.box(908, GL, 40, 4, 18, "#a9a597", .6); g.box(911, 142, 34, 20, 13, "#a8b2ba", .8); range(3, function (k) { g.rect(914 + k * 10, 126, 8, 11, "#59626a", .4); g.line("M" + (914 + k * 10) + " 129.6 h8 M" + (914 + k * 10) + " 133.4 h8", "#aab4bc", .7); });
    // ---- 発電機の出力 → 主変圧器 ----
    var go = g.port("gen.o", 636, AX + 25); g.hole(890, 294, 10, 8);
    g.tube([go, [636, 298, 0], [956, 298, 0], [956, 122, 3], g.port("mt.b", 958.4, 122, 3)], IPB, 4, { r: 5, n: "ipb" });
    trafo(g, "mt", 956, GL, .8);
    // ---- 札 ----
    g.col(4, 166, 19, [[X - 6, 119, t("燃料交換機", "FUEL HANDLING")], [X - 26.6, 176, t("制御棒 (反射体内)", "CONTROL RODS")], [X - 16, 206, t("環状炉心 黒鉛ブロック", "ANNULAR CORE")], [130, 226, t("炉容器冷却パネル", "VESSEL COOLING")], [X - 37, 262, t("原子炉圧力容器", "REACTOR VESSEL")]]);
    g.row(321.5, 200, 890, [[278, AX + 5, t("同軸二重管", "COAXIAL DUCT")], [344, AX + 13, t("タービン 6段", "TURBINE 6 STG")], [480, AX + 13, t("圧縮機 20段", "COMPRESSOR 20 STG")], [560, AX + 31, t("動力変換容器 3600 rpm", "POWER CONV. VESSEL")], [650, AX + 14, t("発電機", "GENERATOR")]]);
    g.row(64.5, 560, 996, [[628, 98, t("天井クレーン", "OVERHEAD CRANE")], [HX + Z * OX + 6, 200 + Z * OY, t("再生熱交換器", "RECUPERATOR")], [HX + Z * OX + 18, 258 + Z * OY, t("前置冷却器", "PRECOOLER")], [932, 122, t("冷却水設備", "COOLING WATER")]]);
    g.call(968, 118, 996, 98, t("主変圧器", "TRANSFORMER"), "end");
    g.dvs(400, 36, 110, [[t("原子炉熱出力", "THERMAL"), "600", "MWt"], [t("炉出口ヘリウム", "OUTLET He"), "850", "℃"], [t("ヘリウム圧力", "He PRESS"), "7.0", "MPa"], [t("電気出力", "OUTPUT"), "275", "MWe"]]);
    return g;
  }
  var B = { rbmk: rbmk, pwr: pwr, bwr: bwr, steam: steam, gtcc: gtcc, hydro: hydro, bn800: bn800, candu6: candu6, vver1200: vver1200, gthtr300: gthtr300 };
  function make(id, lang) { return (B[id] || hydro)(lang === "en"); }
  window.PPSMenuGraphic = function (id, lang) { return make(id, lang).html(); };
  // 試験用: 配管の端が接続口(port)か、ほかの配管の上にあるか・札の重なりとはみ出しを調べる
  window.PPSMenuGraphic.check = function (id, lang) {
    var g = make(id, lang), bad = [];
    function near(p, q) { return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - (q[2] || 0)) < .7; }
    function onPipe(p, me) { return g.pipes.some(function (k) { if (k === me) return false; for (var i = 1; i < k.p.length; i++) { var a = k.p[i - 1], b = k.p[i], v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = v[0] * v[0] + v[1] * v[1] + v[2] * v[2] || 1, u = Math.max(0, Math.min(1, ((p[0] - a[0]) * v[0] + (p[1] - a[1]) * v[1] + (p[2] - a[2]) * v[2]) / L)); if (Math.hypot(a[0] + v[0] * u - p[0], a[1] + v[1] * u - p[1], a[2] + v[2] * u - p[2]) <= k.w / 2 + 1.6) return true; } return false; }); }
    // 画面の上で同じ所(奥行きを画面の座標に直して引いた端)
    function scr(p) { return [p[0] + (p[2] || 0) * OX, p[1] + (p[2] || 0) * OY]; }
    function nearS(p, q) { p = scr(p); q = scr(q); return Math.hypot(p[0] - q[0], p[1] - q[1]) < .9; }
    g.pipes.forEach(function (k) { [[0, k.p[0]], [1, k.p[k.p.length - 1]]].forEach(function (e) { if (!g.ports.some(function (q) { return near(e[1], q) || nearS(e[1], q); }) && !onPipe(e[1], k)) bad.push("配管の端が浮いている: " + (k.n || "?") + (e[0] ? " 終点 " : " 始点 ") + e[1].map(f1).join(",")); }); });
    g.boxes.forEach(function (a, i) {
      if (a[0] < 1 || a[1] < 1 || a[0] + a[2] > W - 1 || a[1] + a[3] > H - 1) bad.push("札が枠の外: " + a[4]);
      g.boxes.forEach(function (b, j) { if (j > i && a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]) bad.push("札が重なる: " + a[4] + " / " + b[4]); });
    });
    return bad;
  };
})();
