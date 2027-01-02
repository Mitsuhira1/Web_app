/* 新幹線総合指令所の総合表示盤。形・色・部品の並びは、ユーザーの写真 3 枚(REFERENCES.md)に合わせた。写真で読めない札の名前と場所は推測。
 * 本線=クリーム色の 2 本(上が下り)。駅の線路=灰白色。進路=緑、在線=赤。黒い窓=列車番号(赤い 7 セグ)。上の細い 2 本=き電の区分 */
(function (root) {
  'use strict';
  var RS = root.RS, D = RS.draw, el = D.el, set = D.set, C = { bg: '#36423e', tube: '#8f9a97', on: '#d9cf96', y: '#7fc4a0', r: '#d8584c', edge: '#232d2a', ink: '#f4f6f4', dim: '#a9b5b1', off: '#5c6d66', lit: '#e8f0e4', bad: '#ff5a45' };
  var SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', A: 'abcefg' };
  /* 7 セグの字を 1 本の線の形にする */
  function seg(s, x, y, w, h) {
    var t = h * .13, m = h / 2, o = '', P = { a: [t, 0, w - 2 * t, t], g: [t, m - t / 2, w - 2 * t, t], d: [t, h - t, w - 2 * t, t], f: [0, t * .6, t, m - t], b: [w - t, t * .6, t, m - t], e: [0, m + t * .4, t, m - t], c: [w - t, m + t * .4, t, m - t] };
    s.split('').forEach(function (c) { (SEG[c] || '').split('').forEach(function (k) { var q = P[k]; o += 'M' + (x + q[0]).toFixed(1) + ' ' + (y + q[1]).toFixed(1) + 'h' + q[2].toFixed(1) + 'v' + q[3].toFixed(1) + 'h' + (-q[2]).toFixed(1) + 'z'; }); x += w * 1.42; }); return o || 'M0 0';
  }
  var DY = 366, UY = 412, X = [219, 745, 985, 1235, 1485, 1735];
  // 駅の中の節点の横の位置(駅の中心から)。新大阪は別
  var NX = { Rl: -114, Ll: -114, a1: -108, b1: -90, b2: -84, a2: -66, a3: -62, b3: -62, a4: 62, b4: 62, a5: 90, b5: 72, a6: 96, b6: 114, a7: 126, b7: 126 }, N3 = { a5: 72, b5: 90, e: -58, e2: 58 };
  RS.BoardSanyo = function (host, w, act) {
    var L = w.L, SH = L.shape, S = L.stations, g = w.g, W = 1920, H = 650; host.textContent = ''; var HD = 44, head = el(host, 'svg', { viewBox: '0 0 ' + W + ' ' + HD, width: W, height: HD }), view = D.html(host, 'div', 'wall'), svg = el(view, 'svg', { viewBox: '0 ' + HD + ' ' + W + ' ' + (H - HD), width: W, height: H - HD }), paint = [], slot = {}, stacks = {}, lamps = [], clk = [];
    view.style.height = H - HD + 'px'; el(head, 'rect', { width: W, height: 44, fill: '#b9bcb8' }); el(head, 'rect', { width: W, height: 7, fill: '#eef1ee' }); el(head, 'rect', { y: 38, width: W, height: 6, fill: '#c9cdca' }); el(svg, 'rect', { y: 38, width: W, height: 612, fill: '#c9cdca' }); el(svg, 'rect', { x: 6, y: 44, width: 1908, height: 600, fill: C.bg });
    var gE = el(svg, 'g', {}), gL = el(svg, 'g', {}), gT = el(svg, 'g', {}), txt = function (x, y, s, z, a, c) { return el(gT, 'text', { x: x, y: y, fill: c || C.dim, 'font-size': z || 11, 'text-anchor': a || 'middle' }, s); };
    [330, 960, 1590].forEach(function (cx) { var gT = el(head, 'g', {}); el(gT, 'rect', { x: cx - 72, y: 3, width: 144, height: 38, fill: '#e4e5e1', stroke: '#8d908c' }); el(gT, 'rect', { x: cx - 64, y: 6, width: 128, height: 31, fill: '#0b0d18' }); clk.push([el(gT, 'path', { fill: '#8fa6ff' }), cx]); '時分秒'.split('').forEach(function (c, i) { el(gT, 'text', { x: cx - 26 + i * 41, y: 32, fill: '#8fa6ff', 'font-size': 8, 'text-anchor': 'middle' }, c); }); });
    /* 1 本の線。ids のどれかが在線なら赤、進路なら緑 */
    function line(pts, ids, main) {
      var d = 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L'), flat = pts.length === 2 && pts[0][1] === pts[1][1]; el(gE, 'path', { d: d, fill: 'none', stroke: C.edge, 'stroke-width': main ? 8 : 9 });
      paint.push([el(gL, 'path', { d: main && flat ? 'M' + (pts[0][0] + .6) + ' ' + pts[0][1] + 'H' + (pts[1][0] - .6) : d, fill: 'none', stroke: main ? C.on : C.tube, 'stroke-width': main ? 5 : 6, 'stroke-linejoin': 'miter' }), ids, main ? C.on : C.tube]);
    }
    /* 列車番号の窓 */
    function win(x, y, key) { var m = el(gT, 'g', { class: 'hit' }), q = { no: null }; el(m, 'rect', { x: x - 25.5, y: y - 11, width: 51, height: 22, fill: '#5d6b67' }); q.f = el(m, 'rect', { x: x - 24, y: y - 9.5, width: 48, height: 19, fill: '#141213' }); q.p = el(m, 'path', { fill: '#ff4a35', d: 'M0 0' }); q.x = x; q.y = y; q.m = m; m.onclick = function (e) { if (q.no) act.train(q.no, e); }; if (key) slot[key] = q; return q; }
    function put(q, t) { var n = t ? t.trip.no.replace('入', '').replace(/B$/, '') : ''; if (q.no !== (t ? t.trip.no : null)) { q.no = t ? t.trip.no : null; set(q.m, 'data-no', q.no || ''); var c = Math.min(7.4, 41 / (n.length * 1.42 - .42 || 1)); set(q.p, 'd', n ? seg(n, q.x + 20.5 - (n.length * 1.42 - .42) * c, q.y - 6.5, c, 13) : 'M0 0'); set(q.f, 'fill', n ? '#2b0605' : '#141213'); } }
    function tag(x, y, s) { el(gT, 'rect', { x: x - 10.5, y: y - 8, width: 21, height: 16, fill: C.bg }); txt(x, y + 5, s, 13, 'middle', C.ink); }
    var zone = [];
    SH.forEach(function (s, i) {
      var P = S[i].id, xc = X[i], fx, fy, OS = i === 0;
      if (OS) { fx = function (n) { var x = s.nodes[n][0]; return /^T\d/.test(n) ? 484 : /^[RL]r$/.test(n) ? 489.6 : x <= 8 ? 12 + x * 17.25 : x >= 13 ? 288 + (x - 13) * 14.4 : 0; }; fy = function (r) { return 262 + r * 36; }; zone[0] = [0, 520]; }
      else { fx = function (n) { var o = (i === 3 && N3[n]) || NX[n], end = /^(-?[\d.]+)([lr])$/.exec(n); if (end) return xc + (end[2] === 'l' ? -1 : 1) * (+end[1] === 1 || +end[1] === 2.2 ? 62 : 53); if (/^[RL]r$/.test(n)) return zone[i][1]; if (/^[RL]l$/.test(n)) return zone[i][0]; if (/^E/.test(n)) return 1908; if (o === undefined) throw new Error('盤の節点 ' + n); return xc + o; }; fy = function (r) { return r === 1 ? DY : r === 2.2 ? UY : i === 5 ? (r < 1 ? DY - 56 : UY + 56) : r < 1 ? DY - 34 * (1 - r) : UY + 34; }; zone[i] = i === 1 ? [xc - 62, xc + 62] : i === 5 ? [xc - 112, 1908] : [xc - (i === 4 ? 66 : 112), xc + (i === 2 ? 66 : i === 3 ? 94 : 94)]; }
      var E = s.edges.slice().sort(function (a, b) { return (a.pts[0][1] === a.pts[a.pts.length - 1][1]) - (b.pts[0][1] === b.pts[b.pts.length - 1][1]); });
      E.forEach(function (e) {
        var ids = g.edges[P + e.id] ? [P + e.id] : [P + e.id + '<', P + e.id + '>'], n = e.pts.length, a = [fx(e.a), fy(e.pts[0][1])], b = [fx(e.b), fy(e.pts[n - 1][1])], p = [a, b], y0 = e.pts[0][1], y1 = e.pts[n - 1][1], main = y0 === y1 && [s.y.Rl, s.y.Ll, s.y.Rr, s.y.Lr].indexOf(y0) >= 0 && !(OS && (y0 === 3 ? e.pts[n - 1][0] > 2.4 : y0 === 4 && e.pts[n - 1][0] > 2.4));
        if (n > 2) { if (/E[12]$/.test(e.b)) p = [a, [a[0] + 14, y1 < 1 ? DY - 32 : UY + 32], [b[0], y1 < 1 ? DY - 32 : UY + 32]]; else if (OS) p = [a].concat(e.pts.slice(1, -1).map(function (q) { return [q[0] <= 8 ? 12 + q[0] * 17.25 : 288 + (q[0] - 13) * 14.4, fy(q[1])]; }), [b]); }
        if (b[0] - a[0] < .5 && a[1] === b[1]) return; if (e.trk && !e.yard && OS) main = false; line(p, ids, main);
        if (e.yard) { win(452, a[1], P + e.id); tag(416, a[1], e.trk.slice(1)); return; }
        if (e.trk && /^\d/.test(e.trk)) { var onMain = !OS && (y0 === 1 || y0 === 2.2), y = onMain ? (y0 === 1 ? DY - 27 : UY + 27) : a[1], x = OS ? 228 : xc; win(x, y, P + e.id); if (onMain) txt(xc - 38, y + 5, e.trk, 13, 'middle', C.ink); else tag(OS ? 171 : xc - 38, y, e.trk); }
      });
      if (OS) { line([[489.6, fy(2)], [520, DY]], [P + 'a2-Rr'], true); line([[489.6, fy(6)], [520, UY]], [P + 'm2-Lr'], true); txt(452, fy(3) - 16, '引上線'); txt(16, fy(3) - 12, '京都方', 11, 'start'); }
      if (i === 5) { txt(1906, DY - 42, '岡山支所', 11, 'end'); txt(1908, (DY + UY) / 2 + 4, '博多方', 11, 'end'); }
      var h = el(gT, 'text', { x: xc, y: 214, fill: C.ink, 'font-size': 21, 'text-anchor': 'middle', class: 'hit' }, s.n), n = s.n.length * 21 + 10; h.onclick = function () { act.station(i); }; el(gT, 'path', { d: 'M' + (xc - n / 2) + ' 220h' + n, stroke: C.ink, 'stroke-width': 1.6 });
      // 駅の下の灯
      [['CTC', function () { return w.ctc[i] ? w.mode[i] !== '駅' : 0; }], ['駅扱', function () { return w.mode[i] === '駅'; }], ['ATC', function () { return !Object.keys(w.il.sig).some(function (k) { return k.slice(0, 3) === P && w.il.sig[k].lampOut; }); }], ['転換', function () { return Object.keys(w.il.pt).some(function (k) { return k.slice(0, 3) === P && (w.il.pt[k].fail || w.il.pt[k].burst); }) ? 2 : 0; }], ['保守', function () { return w.jobs.some(function (j) { return j.key && j.key.replace(/^(pt|tc|lamp|crank)/, '').slice(0, 3) === P; }); }], ['停電', function () { return w.feed[L.feedOf({ id: P + 'x', gap: undefined })].on ? 0 : 2; }]].forEach(function (q, j) {
        var x = xc - 62 + j * 25; lamps.push([el(gT, 'rect', { x: x - 6, y: 574, width: 12, height: 12, stroke: C.edge }), q[1]]); q[0].split('').forEach(function (c, k) { txt(x, 600 + k * 11, c, 10); });
      });
    });
    /* 駅間の本線と、列車番号の窓 */
    for (var i = 0; i < 5; i++) ['R', 'L'].forEach(function (d) {
      var a = zone[i][1], b = zone[i + 1][0], ids = [], k = 1, y = d === 'R' ? DY : UY, m, c, j; while (g.edges['g' + i + d + '_' + k]) ids.push('g' + i + d + '_' + k++); m = Math.max(2, Math.round((b - a) / 15)); for (j = 0; j < m; j++) line([[a + (b - a) * j / m, y], [a + (b - a) * (j + 1) / m, y]], ids.slice(Math.floor(ids.length * j / m), Math.floor(ids.length * (j + 1) / m)), true);
      c = [616, 865, 1110, 1360, 1610][i]; var st = stacks[i + d] = [[], []]; [[-28, 3], [28, 5]].forEach(function (q, n) { for (var r = 0; r < q[1]; r++) st[n].push(win(c + q[0], d === 'R' ? DY - 28 - r * 24 : UY + 28 + r * 24)); });
    });
    /* き電の区分 */
    var F = L.feed, n = F.length, fxs = function (i) { return 60 + (1860 - 60) * i / n; }; txt(14, 88, '下り', 11, 'start'); txt(14, 108, '上り', 11, 'start');
    F.forEach(function (f, i) { [84, 104].forEach(function (y) { el(gE, 'path', { d: 'M' + fxs(i) + ' ' + y + 'H' + fxs(i + 1), stroke: C.edge, 'stroke-width': 8 }); lamps.push([el(gL, 'path', { d: 'M' + (fxs(i) + 9) + ' ' + y + 'H' + (fxs(i + 1) - 9), 'stroke-width': 5, fill: 'none' }), function () { return w.feed[i].on ? 1 : 0; }, 'stroke', C.on, '#55605c']); }); });
    for (i = 0; i <= n; i++) (function (i) { var x = fxs(i), nm = i < n ? F[i].name.split('—')[0] : F[n - 1].name.split('—')[1]; el(gT, 'path', { d: 'M' + x + ' 66V122', stroke: C.tube, 'stroke-width': 2 }); [84, 104].forEach(function (y) { el(gT, 'rect', { x: x - 7, y: y - 7, width: 14, height: 14, fill: '#d8dfdb', stroke: C.edge }); }); [-1, 1].forEach(function (d) { var k = d < 0 ? i - 1 : i; if (k < 0 || k >= n) return; lamps.push([el(gT, 'circle', { cx: x + d * 8, cy: 58, r: 4, stroke: C.edge }), function () { return w.feed[k].on ? 1 : 0; }]); }); txt(x, 136, nm); })(i);
    /* 沿線の観測 */
    [616, 865, 1110, 1360, 1610].forEach(function (x, i) { [['風', function () { return w.windOn && L.rule.wind.gaps.indexOf(i) >= 0 ? 2 : 0; }], ['雨', function () { return w.rain >= 30; }], ['震', function () { return w.slow1[i + 'R'] || w.slow1[i + 'L'] ? 2 : 0; }]].forEach(function (q, j) { txt(x - 36 + j * 36, 172, q[0], 12, 'middle', C.ink); lamps.push([el(gT, 'rect', { x: x - 41 + j * 36, y: 178, width: 10, height: 10, stroke: C.edge }), q[1]]); }); });

    function place(t, used) { // 駅の中の列車は、いる番線か、入る番線・出てきた番線の窓に出す
      var e = t.head(); if (slot[e]) return e; var i = +e.slice(0, 2) - 1, q = t.trip.steps.filter(function (z) { return z.s === i && !z.ad; })[0], k = q && S[i].id + q.k; if (k && slot[k] && !used[k]) return k; return t.path.filter(function (x) { return slot[x] && !used[x]; })[0];
    }
    this.zoom = D.zoom(view, svg, W, H - HD, 4, act, false, function () {});
    this.render = function () {
      var st = D.states(w), used = {}, col = {}, k; clk.forEach(function (q) { var s = D.hms(w.il.now).replace(/:/g, ''); set(q[0], 'd', [0, 1, 2].map(function (j) { return seg(s.slice(j * 2, j * 2 + 2), q[1] - 56 + j * 41, 10, 10, 21); }).join('')); });
      paint.forEach(function (q) { var r = 0, y = 0; q[1].forEach(function (e) { var c = st[e]; if (c === 'r') r = 1; else if (c === 'y') y = 1; }); set(q[0], 'stroke', r ? C.r : y ? C.y : q[2]); });
      lamps.forEach(function (q) { var v = q[1](); if (q[2]) set(q[0], q[2], v ? q[3] : q[4]); else set(q[0], 'fill', v === 2 ? C.bad : v ? C.lit : C.off); });
      w.trains.slice().sort(function (a, b) { return (slot[a.head()] ? 0 : 1) - (slot[b.head()] ? 0 : 1); }).forEach(function (t) {
        var e = g.edges[t.head()], i, f; if (e.bound) return; if (e.gap === undefined) { i = +e.id.slice(0, 2) - 1; if (w.ctc[i] === false) return; k = place(t, used); if (k) { used[k] = t; return; } var R = t.dir === 'R', out = t.trip.steps.some(function (z) { return z.s === i && z.ad; }); i = R ? (out ? i : i - 1) : out ? i - 1 : i; f = out === R ? 0 : 1; if (i < 0 || i > 4) return; }
        else { i = e.gap; f = t.pos / e.len; if (t.dir === 'L') f = 1 - f; f = e.f[0] + (e.f[1] - e.f[0]) * f; } (col[i + t.dir] = col[i + t.dir] || []).push([f, t]);
      });
      for (k in slot) put(slot[k], used[k]);
      for (k in stacks) { var dn = k[1] === 'R', l = (col[k] || []).sort(function (a, b) { return dn ? b[0] - a[0] : a[0] - b[0]; }), A = [[], []]; l.forEach(function (q) { var c = q[0] < .4 ? 0 : 1; if (A[c].length >= stacks[k][c].length) c = 1 - c; A[c].push(q[1]); }); stacks[k].forEach(function (c, n) { c.forEach(function (q, r) { put(q, A[n][r]); }); }); }
    };
  };
})(window);
