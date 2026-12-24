/* 画面の共通部品: SVG、駅のます目 › 画面の座標、軌道回路の色分け、字の置き場所 */
(function (root) {
  'use strict';
  var RS = root.RS, NS = 'http://www.w3.org/2000/svg', D = RS.draw = {};
  D.el = function (p, n, a, t) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (t !== undefined && t !== null) e.textContent = t; if (p) p.appendChild(e); return e; };
  D.set = function (e, k, v) { var c = e.__c || (e.__c = {}); if (c[k] === v) return; c[k] = v; if (k === '#') e.textContent = v; else e.setAttribute(k, v); };
  D.html = function (p, n, c, t) { var e = document.createElement(n); if (c) e.className = c; if (t !== undefined) e.textContent = t; if (p) p.appendChild(e); return e; };
  D.path = function (pts) { return 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L'); };
  D.mid = function (pts) { var s = 0, i, q = []; for (i = 1; i < pts.length; i++) { q.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); s += q[i - 1]; } s /= 2; for (i = 0; i < q.length; i++) { if (s <= q[i]) { var f = q[i] ? s / q[i] : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]; } s -= q[i]; } return pts[0]; };
  /* 横は、ホームの所(pf)だけ別の幅。ほかは 1 ます = u。縦は 1 段 = r。斜めの線はどこも同じ傾きになる */
  D.scale = function (s, x0, u, pw) { var a = s.pf[0], b = s.pf[1], f = function (x) { return x0 + (x < a ? x * u : x <= b ? a * u + (x - a) / (b - a) * pw : a * u + pw + (x - b) * u); }; f.w = (s.w - b + a) * u + pw; f.u = u; f.pw = pw; return f; };
  D.hm = function (t) { t = Math.floor(t); return String(Math.floor(t / 3600) % 24).padStart(2, '0') + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0'); };
  D.hms = function (t) { return D.hm(t) + ':' + String(Math.floor(t) % 60).padStart(2, '0'); };
  D.fast = function (p) { return !/普通|回送|入換/.test(p.type); };
  D.late = function (t) { return t.late >= 60 ? Math.floor(t.late / 60) : 0; };
  /* 線ごとの状態: r 在線 / y 進路 / x 開通していない側 / g 伝送断 / n */
  D.states = function (w) {
    var g = w.g, il = w.il, o = {}, on = {}, k;
    for (k in il.act) il.act[k].r.edges.forEach(function (e) { if (il.tc[g.edges[e].tc].lock === k) on[e] = 1; });
    var leg = {}; for (k in g.ptAt) { var p = g.ptAt[k], pos = il.pt[p.p].pos; if (pos) leg[pos === 'N' ? p.R : p.N] = 1; }
    for (k in g.edges) { var e = g.edges[k]; if (!e.tc) continue; var c = il.tc[e.tc], st = e.gap === undefined ? +k.slice(0, 2) - 1 : -1; o[k] = st >= 0 && w.ctc[st] === false ? 'g' : c.lock ? (on[k] ? (c.down ? 'r' : 'y') : leg[k] ? 'x' : 'n') : leg[k] ? 'x' : c.down ? 'r' : 'n'; }
    return o;
  };
  /* 字の置き場所。ぶつからない所を選ぶ */
  D.Placer = function () {
    var R = []; this.add = function (x, y, w, h) { R.push([x, y, w, h]); };
    this.line = function (p) { for (var i = 1; i < p.length; i++) { var L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), n = Math.max(1, Math.ceil(L / 5)); for (var k = 0; k <= n; k++) R.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / n - 3, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / n - 3, 6, 6]); } };
    this.free = function (x, y, w, h) { return !R.some(function (q) { return x < q[0] + q[2] && q[0] < x + w && y < q[1] + q[3] && q[1] < y + h; }); };
    this.put = function (c, w, h) { for (var i = 0; i < c.length; i++) if (this.free(c[i][0], c[i][1], w, h)) { this.add(c[i][0], c[i][1], w, h); return c[i]; } return null; };
  };
  /* 1 駅の線を画面の座標に: {線の id: 点の列} */
  D.station = function (w, i, fx, fy) { var o = {}, g = w.g, pre = w.L.stations[i].id; for (var k in g.edges) if (k.slice(0, 3) === pre) o[k] = g.edges[k].pts.map(function (p) { return [fx(p[0]), fy(p[1])]; }); return o; };
})(window);
