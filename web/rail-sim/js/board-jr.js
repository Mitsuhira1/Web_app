/* JR西日本の指令所の運行表示盤の形(見本は ABCテレビニュースの公式の画像。REFERENCES.md)。
 * 黒地・白い線・灰色の枠を積んだ番線・水色の列車番号・出口の角の黄色い灯。長い路線は段に折り返す。まだゲームからは読んでいない */
(function (root) {
  'use strict';
  var RS = root.RS, NS = 'http://www.w3.org/2000/svg', C = { line: '#e4e8ec', bay: '#8d939b', red: '#ff3b30', green: '#2fd14a', no: '#4fe3df', lamp: '#ffe11f', late: '#ffb04a', bg: '#0f1113', dim: '#9aa0a8' };
  function el(p, n, a, t) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (t !== undefined) e.textContent = t; if (p) p.appendChild(e); return e; }
  /* st: { t: [{ s: 駅, k: 線, no, late }(番線) または { g: 駅間(大阪方の駅), r: 'A'〜'D', f: 0〜1, no }], route: ['駅/線'], clock, head } */
  RS.WallJR = function (host, L, st, o) {
    var W = 1920, H = 446, U = 6.6, PW = 60, P = 19, BH = 16, T0 = o.tiers, svg = el(host, 'svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H }), RW = { A: 1, B: 3, C: 5, D: 7 };
    el(svg, 'rect', { width: W, height: H, fill: C.bg }); [640, 1280].forEach(function (x) { el(svg, 'rect', { x: x - 1, width: 2, height: H, fill: '#000' }); });
    var gL = el(svg, 'g', {}), gR = el(svg, 'g', {}), gB = el(svg, 'g', {}), gT = el(svg, 'g', {}), rt = {}, tr = {}, geo = {}; (st.route || []).forEach(function (r) { rt[r] = 1; }); st.t.forEach(function (t) { if (t.k) tr[t.s + '/' + t.k] = t; });
    var txt = function (x, y, s, c, z, a, w) { return el(gT, 'text', { x: x, y: y, fill: c, 'font-size': z, 'text-anchor': a || 'middle', 'font-weight': w || 400 }, s); };
    var draw = function (pts, c, w) { return el(gL, 'path', { d: 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L'), fill: 'none', stroke: c, 'stroke-width': w || 3.4, 'stroke-linejoin': 'round' }); };
    T0.forEach(function (q, ti) {
      var A = L.slice(q[0], q[1] + 1), Y = q[2], fy = function (r) { return Y + r * P; }, wd = function (s) { return (s.w - s.pf[1] + s.pf[0]) * U + PW; }, x0 = q[3], x1 = W - q[4], sum = A.reduce(function (a, s) { return a + wd(s); }, 0), km = A[A.length - 1].km - A[0].km, n = A.length - 1, base = 16, per = (x1 - x0 - sum - base * n) / km, x = x0, X = [];
      if (per < 0) throw new Error('段 ' + ti + ' に入らない ' + per);
      A.forEach(function (s, j) { var b = x, a1 = b + s.pf[0] * U, f = function (v) { return v <= s.pf[0] ? b + v * U : v >= s.pf[1] ? a1 + PW + (v - s.pf[1]) * U : a1 + (v - s.pf[0]) / (s.pf[1] - s.pf[0]) * PW; }; f.l = b; f.r = b + wd(s); X.push(f); x = f.r; if (j < n) x += base + per * (A[j + 1].km - s.km); });
      // 段の端と駅間
      var lane = function (a, b, r, key) { var y = fy(RW[r]); draw([[a, y], [b, y]], rt[key] ? C.green : C.line); geo[key] = [a, b, y]; };
      // 閉塞の境(約 600 m ごと。位置は推測)
      var blk = function (a, b, d) { var m = Math.max(1, Math.round(d / .6)); for (var i = 1; i < m; i++) Object.keys(RW).forEach(function (r) { el(gR, 'path', { d: 'M' + (a + (b - a) * i / m).toFixed(1) + ' ' + (fy(RW[r]) - 3) + 'v6', stroke: C.bg, 'stroke-width': 1.6 }); }); };
      A.forEach(function (s, j) { if (j < n) blk(X[j].r, X[j + 1].l, A[j + 1].km - s.km); });
      A.forEach(function (s, j) { Object.keys(RW).forEach(function (r) { if (j < n) lane(X[j].r, X[j + 1].l, r, s.n + '>' + r); else if (x1 < W && !(s.n === '西明石' && RW[r] < 5)) lane(X[j].r, W, r, s.n + '>' + r); if (!j && x0 > 0) lane(0, X[0].l, r, '<' + s.n + r); }); });
      A.forEach(function (s, j) {
        var f = X[j], E = s.edges.map(function (e) { return { e: e, p: e.pts.map(function (v) { return [f(v[0]), fy(v[1])]; }) }; });
        E.filter(function (z) { return !z.e.trk && z.e.trk !== ''; }).sort(function (a, b) { return (b.e.under ? 1 : 0) - (a.e.under ? 1 : 0) || (rt[s.n + '/' + a.e.k] ? 1 : 0) - (rt[s.n + '/' + b.e.k] ? 1 : 0); }).forEach(function (z) {
          if (s.n === '新長田' && !z.e.under) draw(z.p, C.bg, 10); draw(z.p, rt[s.n + '/' + z.e.k] ? C.green : C.line); });
        // 立体の交差: 下を通る線だけを切る
        E.filter(function (z) { return z.e.under; }).forEach(function (u) { E.concat(Object.keys(RW).map(function (r) { return { p: [[f.l, fy(RW[r])], [f.r, fy(RW[r])]], lane: 1 }; })).forEach(function (z) {
          if (z.lane || z === u || z.e.under || [z.e.a, z.e.b].some(function (k) { return k === u.e.a || k === u.e.b; })) return;
          for (var i = 1; i < u.p.length; i++) for (var h = 1; h < z.p.length; h++) { var a = u.p[i - 1], b = u.p[i], c = z.p[h - 1], d = z.p[h]; if (c[1] !== d[1] || a[1] === b[1]) continue; var v = (c[1] - a[1]) / (b[1] - a[1]), x = a[0] + (b[0] - a[0]) * v; if (v <= 0 || v >= 1 || x < c[0] || x > d[0]) continue; draw([[Math.max(c[0], x - 6), c[1]], [Math.min(d[0], x + 6), c[1]]], C.bg, 10); draw([[Math.max(c[0], x - 6.5), c[1]], [Math.min(d[0], x + 6.5), c[1]]], rt[s.n + '/' + z.e.k] ? C.green : C.line); }
        }); });
        // 車止め
        s.stub.forEach(function (k) { var v = s.nodes[k]; el(gR, 'path', { d: 'M' + f(v[0]) + ' ' + (fy(v[1]) - 5) + 'v10', stroke: C.line, 'stroke-width': 3 }); });
        s.tag.forEach(function (t) { txt(f(t[1]), fy(t[2]) + 5, t[0], C.dim, 10.5, t[3]); });
        // 番線の枠
        E.filter(function (z) { return z.e.trk !== undefined; }).forEach(function (z) {
          var x = z.p[0][0], y = z.p[0][1], t = tr[s.n + '/' + z.e.k], on = !!t, num = z.e.trk;
          el(gB, 'rect', { x: x + .7, y: y - BH / 2, width: PW - 1.4, height: BH, fill: C.bg, stroke: on ? C.red : C.bay, 'stroke-width': on ? 2 : 1.5 });
          if (num) { el(gB, 'rect', { x: x + 1.6, y: y - BH / 2 + .9, width: 11.4, height: BH - 1.8, fill: z.e.nopf ? '#33373d' : '#575c64' }); txt(x + 7.3, y + 3.7, num, '#fff', num.length > 1 ? 8.4 : 10.5); }
          if (t) { txt(x + 36, y + 3.9, t.no, t.late ? C.late : C.no, 10.6); if (t.lamp) el(gT, 'circle', { cx: t.lamp > 0 ? x + PW - 1 : x + 1, cy: t.lamp > 0 ? y - 8 : y + 8, r: 3.8, fill: C.lamp }); }
        });
        var c = (f(s.pf[0]) + f(s.pf[1])) / 2; txt(Math.max(c, s.n.length * 7 + 3), Y - 14, s.n, '#fff', 13.5, 'middle', 700);
      });
      if (q[5]) txt(6, fy(4) + 4, q[5], C.dim, 11, 'start'); if (q[6]) txt(W - 6, fy(4) + 4, q[6], C.dim, 11, 'end');
    });
    // 駅間の列車
    st.t.forEach(function (t) { if (t.k) return; var g = geo[t.g + '>' + t.r]; if (!g) throw new Error(t.g + t.r); var c = g[0] + (g[1] - g[0]) * t.f, w = 11; el(gB, 'path', { d: 'M' + (c - w) + ' ' + g[2] + 'H' + (c + w), stroke: C.red, 'stroke-width': 5 }); txt(Math.min(Math.max(c, 24), W - 24), g[2] - 11, t.no, t.late ? C.late : C.no, 11.2); });
    txt(14, 434, o.name, '#fff', 17, 'start', 700); txt(1906, 435, st.clock, '#fff', 26, 'end', 700); return svg;
  };
})(window);
