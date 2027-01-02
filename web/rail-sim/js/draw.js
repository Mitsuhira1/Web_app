/* 画面の共通部品: SVG、駅のます目 › 画面の座標、軌道回路の色分け、字の置き場所 */
(function (root) {
  'use strict';
  var RS = root.RS, NS = 'http://www.w3.org/2000/svg', D = RS.draw = {};
  D.el = function (p, n, a, t) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (t !== undefined && t !== null) e.textContent = t; if (p) p.appendChild(e); return e; };
  D.set = function (e, k, v) { var c = e.__c || (e.__c = {}); if (c[k] === v) return; c[k] = v; if (k === '#') e.textContent = v; else e.setAttribute(k, v); };
  D.html = function (p, n, c, t) { var e = document.createElement(n); if (c) e.className = c; if (t !== undefined) e.textContent = t; if (p) p.appendChild(e); return e; };
  D.path = function (pts) { return 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L'); };
  /* 線のつなぎ目にすき間が出ないよう、両端を 0.5 だけ伸ばす */
  D.join = function (p) { var q = p.slice(), n = p.length - 1, f = function (a, b) { var L = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [a[0] + (a[0] - b[0]) / L * 0.5, a[1] + (a[1] - b[1]) / L * 0.5]; }; q[0] = f(p[0], p[1]); q[n] = f(p[n], p[n - 1]); return D.path(q); };
  /* 軌道回路の境の印。線に直角。両開きの渡りの交点で 2 つ重なる物は描かない */
  D.cuts = function (g, geo, h) {
    var o = []; Object.keys(g.nodes).forEach(function (n) { var q = g.nodes[n], a = g.edges[q.L[0]], b = g.edges[q.R[0]]; if (!a || !b || a.tc === b.tc || !geo[a.id] || !geo[b.id]) return; var p = geo[b.id][0], r = geo[b.id][1], z = geo[a.id], y = z[z.length - 2], s = y[1] !== p[1] && r[1] !== p[1], L = s ? Math.hypot(r[0] - p[0], r[1] - p[1]) : 1, dx = s ? -(r[1] - p[1]) / L * h : 0, dy = s ? (r[0] - p[0]) / L * h : h; o.push([p[0], p[1], 'M' + (p[0] - dx).toFixed(1) + ' ' + (p[1] - dy).toFixed(1) + 'L' + (p[0] + dx).toFixed(1) + ' ' + (p[1] + dy).toFixed(1)]); });
    return o.filter(function (a) { return !o.some(function (b) { return a !== b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 3; }); }).map(function (a) { return a[2]; });
  };
  /* 行き止まりの線の端(車止め) */
  D.ends = function (g, geo, deco) { var o = []; Object.keys(geo).forEach(function (k) { var e = g.edges[k]; if (!e || e.gap !== undefined || k.slice(0, 4) === 'out_') return; if (g.nodes[e.a] && !g.nodes[e.a].L.length) o.push(geo[k][0]); if (g.nodes[e.b] && !g.nodes[e.b].R.length) o.push(geo[k][geo[k].length - 1]); }); (deco || []).forEach(function (p) { if (p[0][1] === p[1][1]) o.push(p[0]); }); return o; };
  /* 開通していない側の線は、ほかの線の下に描く */
  D.under = function (e, x) { if (!!e.__u === x) return; e.__u = x; if (x) e.parentNode.insertBefore(e, e.parentNode.firstChild); else e.parentNode.appendChild(e); };
  D.mid = function (pts) { var s = 0, i, q = []; for (i = 1; i < pts.length; i++) { q.push(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); s += q[i - 1]; } s /= 2; for (i = 0; i < q.length; i++) { if (s <= q[i]) { var f = q[i] ? s / q[i] : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f]; } s -= q[i]; } return pts[0]; };
  /* 横は、ホームの所(pf)だけ別の幅。ほかは 1 ます = u。縦は 1 段 = r。斜めの線はどこも同じ傾きになる */
  D.scale = function (s, x0, u, pw) { var a = s.pf[0], b = s.pf[1], f = function (x) { return x0 + (x < a ? x * u : x <= b ? a * u + (x - a) / (b - a) * pw : a * u + pw + (x - b) * u); }; f.w = (s.w - b + a) * u + pw; f.u = u; f.pw = pw; return f; };
  D.hm = function (t) { t = Math.floor(t); return String(Math.floor(t / 3600) % 24).padStart(2, '0') + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0'); };
  D.hms = function (t) { return D.hm(t) + ':' + String(Math.floor(t) % 60).padStart(2, '0'); };
  D.fast = function (p) { return !/普通|こだま|回送|入換/.test(p.type); };
  /* ダイヤの線の色。路線の決まり(rule.col)に種別が無い時は、速い列車=赤、普通=紺 */
  D.col = function (w, p, dead) { var c = (w.L.rule.col || {})[p.type.replace(/^.*(特急|こうのとり)$/, '特急')]; return c || (p.type === '回送' ? dead : D.fast(p) ? '#c0392b' : '#33415f'); };
  D.late = function (t) { return t.late >= 60 ? Math.floor(t.late / 60) : 0; };
  /* 線ごとの状態: r 在線 / y 進路 / x 開通していない側 / g 伝送断 / n */
  D.states = function (w) {
    var g = w.g, il = w.il, o = {}, on = {}, k;
    for (k in il.act) il.act[k].r.edges.forEach(function (e) { if (il.tc[g.edges[e].tc].lock === k) on[e] = 1; });
    var leg = {}; for (k in g.ptAt) { var p = g.ptAt[k], pos = il.pt[p.p].pos; if (pos) leg[pos === 'N' ? p.R : p.N] = 1; }
    for (k in g.edges) { var e = g.edges[k]; if (!e.tc) continue; var c = il.tc[e.tc], st = e.gap === undefined ? +k.slice(0, 2) - 1 : -1; o[k] = st >= 0 && w.ctc[st] === false ? 'g' : c.lock ? (on[k] ? (c.down ? 'r' : 'y') : leg[k] ? 'x' : 'n') : leg[k] ? 'x' : c.down ? 'r' : 'n'; }
    return o;
  };
  /* 表示盤の拡大。view の中の svg(等倍で w × h)を max 倍まで広げ、引いて送る。wide: 等倍でも横に長い盤(ホイールは横送り、Ctrl とホイールで拡大)。moved: 送った・拡大した後に呼ぶ */
  D.zoom = function (view, svg, w, h, max, act, wide, moved) {
    var Z = { z: 1, max: max }, dg = null, far = false;
    /* (cx, cy): 動かさない点。view の左上から */
    Z.to = function (n, cx, cy) { n = Math.max(1, Math.min(max, n)); if (Math.abs(n - 1) < .02) n = 1; if (n === Z.z) return; if (cx === undefined) { cx = view.clientWidth / 2; cy = view.clientHeight / 2; } var x = (view.scrollLeft + cx) / Z.z, y = (view.scrollTop + cy) / Z.z; Z.z = n; svg.setAttribute('width', w * n); svg.setAttribute('height', h * n); view.scrollLeft = x * n - cx; view.scrollTop = y * n - cy; view.classList.toggle('pan', wide || n > 1); moved(); if (Z.on) Z.on(); };
    view.classList.toggle('pan', !!wide); view.onscroll = moved;
    view.addEventListener('wheel', function (e) {
      e.preventDefault(); var d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode ? 40 : 1), r = view.getBoundingClientRect(), k = act.scale();
      if (e.shiftKey || (wide && !e.ctrlKey)) view.scrollLeft += d / k; else Z.to(Z.z * Math.exp(-Math.max(-120, Math.min(120, d)) * (e.ctrlKey && Math.abs(d) < 50 ? .01 : .002)), (e.clientX - r.left) / k, (e.clientY - r.top) / k);
    }, { passive: false });
    // 引いて送る。引いた後は、離した所の列車を押したことにしない
    view.addEventListener('pointerdown', function (e) { far = false; if (e.button === 0 && (wide || Z.z > 1)) dg = [e.clientX, e.clientY, view.scrollLeft, view.scrollTop]; });
    view.addEventListener('pointermove', function (e) { if (!dg) return; if (!(e.buttons & 1)) { dg = null; return; } var x = e.clientX - dg[0], y = e.clientY - dg[1], k = act.scale(); if (!far && (Math.abs(x) > 5 || Z.z > 1 && Math.abs(y) > 5)) { far = true; view.setPointerCapture(e.pointerId); view.classList.add('drag'); } if (far) { view.scrollLeft = dg[2] - x / k; view.scrollTop = dg[3] - y / k; } });
    ['pointerup', 'pointercancel'].forEach(function (n) { view.addEventListener(n, function () { dg = null; view.classList.remove('drag'); }); }); view.addEventListener('click', function (e) { if (far) { e.stopPropagation(); far = false; } }, true);
    return Z;
  };
  /* 字の置き場所。ぶつからない所を選ぶ */
  D.Placer = function () {
    var R = []; this.add = function (x, y, w, h) { R.push([x, y, w, h]); };
    this.line = function (p) { for (var i = 1; i < p.length; i++) { var L = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), n = Math.max(1, Math.ceil(L / 5)); for (var k = 0; k <= n; k++) R.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / n - 3, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / n - 3, 6, 6]); } };
    this.free = function (x, y, w, h) { return !R.some(function (q) { return x < q[0] + q[2] && q[0] < x + w && y < q[1] + q[3] && q[1] < y + h; }); };
    this.put = function (c, w, h, m, must) { for (var i = 0; i < c.length; i++) if (this.free(c[i][0] - (m || 0), c[i][1], w + 2 * (m || 0), h)) { this.add(c[i][0], c[i][1], w, h); return c[i]; } return must ? this.put(c, w, h) : null; };
  };
  /* 1 駅の線を画面の座標に: {線の id: 点の列} */
  /* 阪急の盤のホーム [段の間の位置, 上の線の名前, 下の線の名前] */
  D.halls = function (i) { return { 0: [[-0.5, '9号線', '8号線'], [0.5, '8号線', '7号線']], 4: [[-0.5, '1号線', '2号線'], [1.5, '3号線', '4号線']], 7: [[-0.5, '1号線', '2号線'], [1.5, '3号線', '4号線']], 12: [[-0.5, '1号線', '2号線'], [1.5, '3号線', '4号線']], 15: [[0.5, '1号線', '2号線'], [1.5, '2号線', '3号線']] }[i] || [[0.5, '1号線', '2号線']]; };
  D.station = function (w, i, fx, fy) { var o = {}, g = w.g, pre = w.L.stations[i].id; for (var k in g.edges) if (k.slice(0, 3) === pre) o[k] = g.edges[k].pts.map(function (p) { return [fx(p[0]), fy(p[1])]; }); return o; };
})(window);
