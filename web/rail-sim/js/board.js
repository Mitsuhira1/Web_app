/* 運行表示盤(正面の大きな画面)。全線の在線・進路・列車番号・先発/次発/次々発・警報 */
(function (root) {
  'use strict';
  var RS = root.RS, D = RS.draw, el = D.el, set = D.set, LINE = '#cfcbea', COL = { n: LINE, x: '#6f6d83', y: '#ffe23c', r: '#ff2d2d', g: '#3c4047' }, ROW = 48, Y0 = 200, TAB = [0, 2, 4, 7, 12, 15], TW = 160;
  RS.Board = function (host, w, act) {
    var g = w.g, S = w.L.stations, ST = w.L.shape, svg = el(null, 'svg', { width: 1920, height: 446 }), U = 9.6, fy = function (y) { return Y0 + y * ROW; }, X = [], x = 34; host.textContent = ''; host.appendChild(svg);
    var sum = 0; ST.forEach(function (s) { sum += (s.w - s.pf[1] + s.pf[0]) * U + (s.edges.length ? 34 : 30); }); var rest = 1920 - 34 - 44 - sum, km = 32.3, base = 19, per = (rest - base * 15) / km;
    ST.forEach(function (s, i) { X.push(D.scale(s, x, U, s.edges.length ? 34 : 30)); x += X[i].w; if (i < 15) x += base + per * (ST[i + 1].km - s.km); });
    el(svg, 'rect', { width: 1920, height: 446, fill: '#121314' }); [640, 1280].forEach(function (q) { el(svg, 'rect', { x: q - 1, width: 2, height: 446, fill: '#000' }); });
    var gT = el(svg, 'g', {}), gS = el(svg, 'g', {}), gL = el(svg, 'g', {}), gR = el(svg, 'g', {}), gN = el(svg, 'g', {}), gK = el(svg, 'g', {});
    var P = new D.Placer(), lines = {}, tsr = {}, cen = ST.map(function (s, i) { return X[i]((s.pf[0] + s.pf[1]) / 2); });
    var txt = function (p, x, y, s, c, z, a, o) { return el(p, 'text', Object.assign({ x: x, y: y, fill: c || '#fff', 'font-size': z || 12, 'text-anchor': a || 'middle' }, o || {}), s); };
    cen.forEach(function (c) { el(gS, 'path', { d: 'M' + c + ' 50V392', stroke: '#33363b' }); });
    [16, 32].forEach(function (d) { el(gS, 'path', { d: 'M' + X[0](13.6) + ' ' + (Y0 + d) + 'H' + X[15](20), stroke: '#d9702a', 'stroke-width': 1.6 }); });
    // 線
    var geo = {}; S.forEach(function (s, i) { Object.assign(geo, D.station(w, i, X[i], fy)); (ST[i].deco || []).forEach(function (p) { el(gL, 'path', { d: D.path(p.map(function (q) { return [X[i](q[0]), fy(q[1])]; })), fill: 'none', stroke: '#565a63', 'stroke-width': 3 }); }); });
    Object.keys(g.edges).forEach(function (k) { var e = g.edges[k]; if (e.gap === undefined || !e.tc) return; var a = X[e.gap](ST[e.gap].w), b = X[e.gap + 1](0), y = fy(e.row); geo[k] = [[a + (b - a) * e.f[0], y], [a + (b - a) * e.f[1], y]]; });
    Object.keys(geo).forEach(function (k) { lines[k] = el(gL, 'path', { d: D.path(geo[k]), fill: 'none', stroke: LINE, 'stroke-width': 4, 'stroke-linejoin': 'miter' }); P.line(geo[k]); });
    // 軌道回路の境
    Object.keys(g.nodes).forEach(function (n) { var q = g.nodes[n], a = g.edges[q.L[0]], b = g.edges[q.R[0]]; if (!a || !b || a.tc === b.tc || !geo[a.id] || !geo[b.id]) return; var p = geo[b.id][0]; el(gR, 'path', { d: 'M' + p[0].toFixed(1) + ' ' + (p[1] - 3) + 'v6', stroke: '#121314', 'stroke-width': 1.6 }); });
    // 徐行
    for (var i = 0; i < 15; i++) ['R', 'L'].forEach(function (d) { var a = cen[i], b = cen[i + 1], y = d === 'R' ? Y0 + 4 : Y0 + 25; tsr[i + d] = [el(gT, 'rect', { x: a, y: y, width: b - a, height: 19, fill: '#454954', visibility: 'hidden' }), txt(gK, (a + b) / 2, y + 14, '', '#ffd9a8', 11.5)]; });
    // ホーム
    var hall = function (i, y) { var a = ST[i].pf; P.add(X[i](a[0]), y - 4, X[i](a[1]) - X[i](a[0]), 8); el(gR, 'rect', { x: X[i](a[0]) + 3, y: y - 2.5, width: X[i](a[1]) - X[i](a[0]) - 6, height: 5, fill: '#35c04a' }); };
    ST.forEach(function (s, i) { if (i === 0) [-1.5, -0.5, 0.25, 1.25].forEach(function (y) { hall(i, fy(y === -1.5 ? -1.22 : y === -0.5 ? -0.2 : y === 0.25 ? 0.2 : 1.22)); }); else if (s.isl) hall(i, fy(0.5)); else if (i === 4 || i === 7 || i === 12) { hall(i, fy(-0.8)); hall(i, fy(1.8)); } else if (i === 15) { hall(i, fy(0.5)); hall(i, fy(1.8)); } else { hall(i, fy(-0.22)); hall(i, fy(1.22)); } });
    // 駅名
    var plate = {}; S.forEach(function (s, i) {
      var c = cen[i] = Math.max(cen[i], 42), q = s.name.length * 14.5 + 10, m = el(gN, 'g', { class: 'hit' }); txt(m, c, 11.5, s.no, '#b9bdc6', 10); el(m, 'rect', { x: c - q / 2, y: 15, width: q, height: 20, fill: '#fff' }); txt(m, c, 30, s.name, '#101318', 14, 'middle', { 'font-weight': 700 });
      if (s.inter) { plate[i] = [el(m, 'rect', { x: c - q / 2, y: 35, width: q, height: 14 }), txt(m, c, 46, '', '#fff', 11)]; m.onclick = function () { act.station(i); }; }
    });
    // 先発・次発・次々発
    var tabs = []; TAB.forEach(function (i) { [['R', 56], ['L', 346]].forEach(function (d) {
      if ((i === 0 && d[0] === 'L') || (i === 15 && d[0] === 'R')) return; var x = Math.min(Math.max(4, cen[i] - TW / 2), 1916 - TW), rows = [];
      el(gN, 'rect', { x: x, y: d[1], width: TW, height: 45, fill: '#2d3340' }); ['先発', '次発', '次々発'].forEach(function (n, k) { var y = d[1] + k * 15; el(gN, 'rect', { x: x, y: y, width: 38, height: 14, fill: '#5b6478' }); txt(gN, x + 19, y + 11, n, '#fff', 10.5); rows.push([txt(gN, x + 42, y + 11.2, '', '#fff', 11, 'start'), txt(gN, x + 76, y + 11.2, '', '#fff', 11, 'start'), txt(gN, x + TW - 3, y + 11.2, '', '#fff', 11, 'end')]); }); tabs.push([i, d[0], rows]);
    }); });
    ST.forEach(function (s, i) { (s.tag || []).forEach(function (t) { var im = t[0] === '今津線', mid = im || t[0] === '西宮車庫', x = X[i](t[1]) + (im ? -14 : mid ? 0 : 4), y = fy(t[2]) + (im ? 16 : 4); P.add(x - (mid ? 24 : 0), y - 11, 48, 14); txt(gN, x, y, t[0], '#c9ccd4', 11, mid ? 'middle' : 'start'); }); });
    // 信号機の番号
    var sigs = []; Object.keys(g.signals).forEach(function (k) { var s = g.signals[k]; if (s.kind === 'block' || s.kind === 'shunt') return; var q = g.nodes[s.node], x = X[s.st](q.x), y = fy(q.y), n = s.no.length * 7, up = s.dir === 'R', c = up ? [[x - n - 1, y - 14], [x + 1, y - 14], [x - n / 2, y - 14]] : [[x + 1, y + 4], [x - n - 1, y + 4], [x - n / 2, y + 4]], p = P.put(c, n, 10); if (p) sigs.push([k, txt(gR, p[0], p[1] + 9, s.no, '#8f949e', 10.5, 'start')]); });
    // 下の帯
    txt(gN, 14, 432, '神戸線', '#fff', 17, 'start', { 'font-weight': 700 });
    var gauge = function (x, n, u) { txt(gN, x, 431, n, '#dfe2ea', 12, 'end'); el(gN, 'rect', { x: x + 6, y: 417, width: 44, height: 19, fill: 'none', stroke: '#fff' }); txt(gN, x + 55, 431, u, '#dfe2ea', 12, 'start'); return txt(gN, x + 45, 431.5, '', '#fff', 14, 'end'); };
    var wind = gauge(166, '神崎川 風速', 'm/s'), rain = gauge(302, '雨量', 'mm/h'), late = gauge(462, '最大遅れ', '分');
    var clock = txt(gN, 1906, 434, '', '#fff', 26, 'end', { 'font-weight': 700 }), pool = [];
    this.render = function () {
      var st = D.states(w), k, il = w.il; for (k in lines) set(lines[k], 'stroke', COL[st[k]] || LINE); for (k in lines) set(lines[k], 'stroke-width', st[k] === 'r' ? 6 : 4);
      for (k in tsr) { var v = w.tsr[k]; set(tsr[k][0], 'visibility', v ? 'visible' : 'hidden'); set(tsr[k][1], '#', v ? '徐行' + v : ''); }
      for (k in plate) { var m = w.ctc[k] ? w.mode[k] : '断'; set(plate[k][0], 'fill', { PRC: '#35a946', C: '#2f62c9', '駅': '#b07a12', '断': '#c62828' }[m]); set(plate[k][1], '#', { PRC: 'PRC', C: '中央', '駅': '駅扱い', '断': '伝送断' }[m]); }
      sigs.forEach(function (s) { var q = il.sig[s[0]], a = q.route; set(s[1], 'fill', q.lampOut ? '#ff5a5a' : a ? '#41d3e6' : '#8f949e'); });
      tabs.forEach(function (t) { var q = w.queueAt(t[0], t[1]); t[2].forEach(function (r, i) { var p = q[i], z = p && p.steps[w.stepOf(p, t[0])]; set(r[0], '#', p ? p.no : ''); set(r[0], 'fill', p && D.fast(p) ? '#ff8a8a' : '#fff'); set(r[1], '#', p ? p.dest.replace('神戸三宮', '三宮').replace('大阪梅田', '梅田') : ''); set(r[2], '#', p ? D.hm(z.dep) : ''); }); });
      set(wind, '#', String(Math.round(w.wind))); set(wind, 'fill', w.windOn ? '#ff5a5a' : '#fff'); set(rain, '#', String(Math.round(w.rain))); set(clock, '#', D.hms(il.now)); set(late, '#', String(Math.max(0, w.trains.reduce(function (a, t) { return Math.max(a, D.late(t)); }, 0))));
      // 列車番号
      var n = 0, box = []; w.trains.forEach(function (t) {
        var e = t.head(), p = geo[e]; if (!p || st[e] === 'g') return; var c = D.mid(p), up = c[1] < Y0 + 24, s = t.trip.no.replace('入', '') + (D.late(t) ? ' +' + D.late(t) : ''), q = s.length * 7 + 11, x = Math.min(Math.max(c[0], q / 2 + 2), 1918 - q / 2), y = c[1] + (up ? -26 : 26), hit = function () { return box.some(function (b) { return Math.abs(b[0] - x) < (b[2] + q) / 2 + 2 && Math.abs(b[1] - y) < 17; }); };
        for (var a = 0; a < 3 && hit(); a++) y += up ? -17 : 17; box.push([x, y, q]);
        var L = pool[n]; if (!L) { var m = el(gK, 'g', { class: 'hit' }); L = pool[n] = { m: m, r: el(m, 'rect', { height: 16, fill: '#111' }), t: txt(m, 0, 0, '', '#fff', 12) }; m.onclick = function (ev) { act.train(L.no, ev); }; } n++; L.no = t.trip.no;
        set(L.m, 'visibility', 'visible'); set(L.r, 'x', x - q / 2); set(L.r, 'y', y - 8); set(L.r, 'width', q); set(L.r, 'stroke', t.fault || t.eb ? '#ff4040' : t.trip.type === '入換' ? '#7f8694' : '#e8dc5a'); set(L.t, 'x', x); set(L.t, 'y', y + 4.4); set(L.t, '#', s); set(L.t, 'fill', D.fast(t.trip) ? '#ff9a9a' : '#fff');
      }); for (; n < pool.length; n++) set(pool[n].m, 'visibility', 'hidden');
    };
  };
})(window);
