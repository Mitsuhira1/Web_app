/* 運行表示盤(正面の大きな画面)。全線の在線・進路・列車番号・先発/次発/次々発・警報 */
(function (root) {
  'use strict';
  var RS = root.RS, D = RS.draw, el = D.el, set = D.set, BG = '#1a3c36', LINE = '#d3e6e6', COL = { n: LINE, x: '#6f908b', y: '#d8ee4a', r: '#ff2d2d', g: '#3d5b55' }, ROW = 48, Y0 = 200, TAB = [0, 2, 4, 7, 12, 15], TW = 168;
  RS.Board = function (host, w, act) {
    var g = w.g, S = w.L.stations, ST = w.L.shape, svg = el(null, 'svg', { width: 1920, height: 394, viewBox: '0 0 1920 394' }), foot = el(null, 'svg', { width: 1920, height: 52, viewBox: '0 394 1920 52' }), U = 7.4, PW = 52, fy = function (y) { return Y0 + y * ROW; }, X = [], x = 34; host.textContent = ''; var view = D.html(host, 'div', 'wall'); view.style.height = '394px'; view.appendChild(svg); host.appendChild(foot);
    var sum = 0; ST.forEach(function (s) { sum += (s.w - s.pf[1] + s.pf[0]) * U + (PW); }); var rest = 1920 - 34 - 44 - sum, km = 32.3, base = 13, per = (rest - base * 15) / km;
    ST.forEach(function (s, i) { X.push(D.scale(s, x, U, PW)); x += X[i].w; if (i < 15) x += base + per * (ST[i + 1].km - s.km); });
    [svg, foot].forEach(function (v) { el(v, 'rect', { width: 1920, height: 446, fill: BG }); [640, 1280].forEach(function (q) { el(v, 'rect', { x: q - 1, width: 2, height: 446, fill: '#122a26' }); }); });
    var gT = el(svg, 'g', {}), gS = el(svg, 'g', {}), gL = el(svg, 'g', {}), gR = el(svg, 'g', {}), gB = el(svg, 'g', {}), gN = el(svg, 'g', {}), gK = el(svg, 'g', {}), gF = el(foot, 'g', {});
    var P = new D.Placer(), lines = {}, tsr = {}, cen = ST.map(function (s, i) { return X[i]((s.pf[0] + s.pf[1]) / 2); });
    var txt = function (p, x, y, s, c, z, a, o) { return el(p, 'text', Object.assign({ x: x, y: y, fill: c || '#fff', 'font-size': z || 12, 'text-anchor': a || 'middle' }, o || {}), s); };
    cen.forEach(function (c) { el(gS, 'path', { d: 'M' + c + ' 50V392', stroke: '#2a4f48' }); });
    // ホーム。阪急の指令所の写真と同じ、線の間の青紫の板
    ST.forEach(function (s, i) { D.halls(i).forEach(function (h) { el(gS, 'rect', { x: X[i](s.pf[0]) + 1, y: fy(h[0]) - 13, width: PW - 2, height: 26, fill: '#4b47d6' }); }); });
    // 線
    var geo = {}, decos = []; S.forEach(function (s, i) { Object.assign(geo, D.station(w, i, X[i], fy)); (ST[i].deco || []).forEach(function (p) { p = p.map(function (q) { return [X[i](q[0]), fy(q[1])]; }); decos.push(p); el(gT, 'path', { d: D.path(p), fill: 'none', stroke: '#6f908b', 'stroke-width': 3 }); }); });
    Object.keys(g.edges).forEach(function (k) { var e = g.edges[k]; if (e.gap === undefined || !e.tc) return; var a = X[e.gap](ST[e.gap].w), b = X[e.gap + 1](0), y = fy(e.row); geo[k] = [[a + (b - a) * e.f[0], y], [a + (b - a) * e.f[1], y]]; });
    Object.keys(geo).forEach(function (k) { lines[k] = el(gL, 'path', { d: g.edges[k].plat !== undefined && g.edges[k].trk ? D.path([[geo[k][0][0] + 2, geo[k][0][1]], [geo[k][geo[k].length - 1][0] - 2, geo[k][0][1]]]) : D.join(geo[k]), fill: 'none', stroke: LINE, 'stroke-width': 4, 'stroke-linejoin': 'miter' }); P.line(geo[k]); });
    // 軌道回路の境
    D.cuts(g, geo, 3.2).forEach(function (d) { el(gR, 'path', { d: d, stroke: BG, 'stroke-width': 1.6 }); }); D.ends(g, geo, decos).forEach(function (p) { if (p[0] > 60) el(gR, 'path', { d: 'M' + p[0].toFixed(1) + ' ' + (p[1] - 5) + 'v10', stroke: '#c3d3d0', 'stroke-width': 2 }); });
    // 本線のほかの線(渡り線・支線)の通る所。札と字をここに置かない
    var wires = []; Object.keys(geo).map(function (k) { return geo[k]; }).concat(decos).forEach(function (p) { for (var i = 1; i < p.length; i++) { var a = p[i - 1], b = p[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5); for (var j = 0; j <= n; j++) { var y = a[1] + (b[1] - a[1]) * j / n; if (Math.abs(y - fy(0)) > 5 && Math.abs(y - fy(1)) > 5) wires.push([a[0] + (b[0] - a[0]) * j / n, y, 4, 4]); } } });
    // 徐行。帯は番線の枠から枠まで、数字は渡り線をよける
    for (var i = 0; i < 15; i++) ['R', 'L'].forEach(function (d) { var a = cen[i] + PW / 2, b = cen[i + 1] - PW / 2, y = d === 'R' ? Y0 + 4 : Y0 + 25, c = (a + b) / 2, x = c; for (var h = 0; h < 60; h++) { var z = c + (h % 2 ? 1 : -1) * Math.ceil(h / 2); if (z - 9 > a && z + 9 < b && !wires.some(function (q) { return q[1] > y - 2 && q[1] < y + 21 && Math.abs(q[0] - z) < 13; })) { x = z; break; } } tsr[i + d] = [el(gT, 'rect', { x: a, y: y, width: b - a, height: 19, fill: '#7a5a1e', visibility: 'hidden' }), txt(gK, x, y + 13.6, '', '#ffd9a8', 11.5, 'middle')]; });
    // 番線の枠(左に番線、中に列車番号、出口の角に出発信号機の灯)
    var LAMP = { G: '#35d05a', YG: '#35d05a', Y: '#ffd22e', YY: '#ffd22e', S: '#fff' }, bays = {}; Object.keys(g.edges).forEach(function (k) {
      var e = g.edges[k]; if (e.plat === undefined || !geo[k]) return; var s = X[e.plat], q = ST[e.plat].pf, x = s(q[0]) + 1, y = fy(e.pts[0][1]), m = el(gB, 'g', { class: 'hit' }), b = bays[k] = { m: m, sg: [], x: x, y: y }; P.add(x, y - 10, PW - 2, 20);
      b.r = el(m, 'rect', { x: x, y: y - 9, width: PW - 2, height: 18, fill: '#121314', 'stroke-width': 1.4 }); b.n = el(m, 'rect', { x: x + 1.5, y: y - 7.5, width: 10, height: 15, fill: e.nopf ? '#555964' : '#c3c7d0' }); txt(m, x + 6.5, y + 4, e.trk, e.nopf ? '#e6e8ee' : '#101318', 10.5); b.t = txt(m, x + 30.6, y + 4.2, '', '#fff', 11.5); b.l = txt(m, x + PW + 3, y + 20, '', '#ffe27a', 11, 'end');
      m.onclick = function (ev) { if (b.no) act.train(b.no, ev); else if (S[e.plat].inter) act.station(e.plat); };
      Object.keys(g.signals).forEach(function (z) { var c = g.signals[z]; if (c.kind !== 'start' || (c.node !== e.a && c.node !== e.b)) return; var right = c.dir === 'R'; b.sg.push([z, el(gK, 'circle', { cx: right ? x + PW + 1 : x - 3, cy: right ? y - 11 : y + 11, r: 3.6, visibility: 'hidden' })]); });
    });
    // 駅名
    var plate = {}; S.forEach(function (s, i) {
      var c = cen[i] = Math.max(cen[i], 42), q = s.name.length * 14.5 + 10, m = el(gN, 'g', { class: 'hit' }); txt(m, c, 11.5, s.no, '#b9bdc6', 10); el(m, 'rect', { x: c - q / 2, y: 15, width: q, height: 20, fill: '#fff' }); txt(m, c, 30, s.name, '#101318', 14, 'middle', { 'font-weight': 700 });
      if (s.inter) { plate[i] = [el(m, 'rect', { x: c - q / 2, y: 35, width: q, height: 14 }), txt(m, c, 46, '', '#fff', 11)]; m.onclick = function () { act.station(i); }; }
    });
    // 先発・次発・次々発
    var tagBox = [], tabs = []; TAB.forEach(function (i) { [['R', 56], ['L', 346]].forEach(function (d) {
      if ((i === 0 && d[0] === 'L') || (i === 15 && d[0] === 'R')) return; var x = Math.min(Math.max(4, cen[i] - TW / 2), 1916 - TW), rows = [];
      el(gN, 'rect', { x: x, y: d[1], width: TW, height: 44, fill: '#10171a' }); ['先発', '次発', '次々発'].forEach(function (n, k) { var y = d[1] + k * 15; el(gN, 'rect', { x: x, y: y, width: 38, height: 14, fill: '#3a4a4d' }); txt(gN, x + 19, y + 11, n, '#fff', 10.5); rows.push([txt(gN, x + 42, y + 11.2, '', '#fff', 11, 'start'), txt(gN, x + 79, y + 11.2, '', '#fff', 11, 'start'), txt(gN, x + TW - 3, y + 11.2, '', '#fff', 11, 'end')]); }); tabs.push([i, d[0], rows]);
    }); });
    ST.forEach(function (s, i) { (s.tag || []).forEach(function (t) { var im = t[0] === '今津線', mid = im || t[0] === '西宮車庫', x = X[i](t[1]) + (im ? -14 : mid ? -10 : 4), y = fy(t[2]) + (im ? 16 : 4); P.add(x - (mid ? 24 : 0), y - 11, 48, 14); tagBox.push([mid ? x : x + 20, y - 4, 46, 14]); txt(gN, x, y, t[0], '#c9ccd4', 11, mid ? 'middle' : 'start'); }); });
    // 信号機の番号
    var sigs = []; Object.keys(g.signals).forEach(function (k) { var s = g.signals[k]; if (s.kind === 'block' || s.kind === 'shunt') return; var q = g.nodes[s.node], x = X[s.st](q.x), y = fy(q.y), n = s.no.length * 7, bay = s.kind === 'start' ? 11 : 0, up = s.dir === 'R', c = up ? bay ? [[x - n - 6, y - 21]] : [[x - n - 1, y - 14], [x + 1, y - 14], [x - n / 2, y - 14]] : bay ? [[x + 2, y + 11]] : [[x + 1, y + 4], [x - n - 1, y + 4], [x - n / 2, y + 4]], p = P.put(c, n, 10); if (p) sigs.push([k, txt(gR, p[0], p[1] + 9, s.no, '#c3d3d0', 10.5, 'start'), p[0], p[1], n]); });
    // 下の帯。拡大しても動かない
    txt(gF, 14, 432, w.L.name, '#fff', 17, 'start', { 'font-weight': 700 });
    var gauge = function (x, n, u) { txt(gF, x, 431, n, '#dfe2ea', 12, 'end'); el(gF, 'rect', { x: x + 6, y: 417, width: 44, height: 19, fill: 'none', stroke: '#fff' }); txt(gF, x + 55, 431, u, '#dfe2ea', 12, 'start'); return txt(gF, x + 45, 431.5, '', '#fff', 14, 'end'); };
    var wind = gauge(166, '神崎川 風速', 'm/s'), rain = gauge(302, '雨量', 'mm/h'), late = gauge(462, '最大遅れ', '分');
    el(gF, 'rect', { x: 1770, y: 408, width: 144, height: 34, fill: '#0b0c0d' }); var clock = txt(gF, 1906, 434, '', '#ffb02a', 26, 'end', { 'font-weight': 700 }), pool = [];
    var pen = document.createElement('canvas').getContext('2d'), wm = {}, width = function (s) { var n = s.replace(/\d/g, '0'); if (!wm[n]) { pen.font = '24px ' + getComputedStyle(svg).fontFamily; wm[n] = pen.measureText(n).width / 2; } return wm[n]; };
    this.zoom = D.zoom(view, svg, 1920, 394, 4, act, false, function () {});
    this.render = function () {
      var st = D.states(w), k, il = w.il; for (k in lines) { set(lines[k], 'stroke', COL[st[k]] || LINE); D.under(lines[k], st[k] === 'x'); } for (k in lines) set(lines[k], 'stroke-width', st[k] === 'r' ? 6 : 4);
      for (k in tsr) { var v = w.tsr[k]; set(tsr[k][0], 'visibility', v ? 'visible' : 'hidden'); set(tsr[k][1], '#', v ? String(v) : ''); }
      for (k in plate) { var m = w.ctc[k] ? w.mode[k] : '断'; set(plate[k][0], 'fill', { PRC: '#12a467', C: '#2f62c9', '駅': '#b07a12', '断': '#c62828' }[m]); set(plate[k][1], '#', { PRC: 'PRC', C: '中央', '駅': '駅扱い', '断': '伝送断' }[m]); }
      sigs.forEach(function (s) { var q = il.sig[s[0]], a = q.route; set(s[1], 'fill', q.lampOut ? '#ff5a5a' : a ? '#41d3e6' : '#c3d3d0'); });
      tabs.forEach(function (t) { var q = w.queueAt(t[0], t[1]); t[2].forEach(function (r, i) { var p = q[i], z = p && p.steps[w.stepOf(p, t[0])]; set(r[0], '#', p ? p.no : ''); set(r[0], 'fill', p && D.fast(p) ? '#ff8a8a' : '#fff'); set(r[1], '#', p ? p.dest.replace('神戸三宮', '三宮').replace('大阪梅田', '梅田') : ''); set(r[2], '#', p ? D.hm(z.dep) : ''); }); });
      if (w.opt.look) set(clock, '#', D.hms(il.now)); else {   // 始めの画面では計器を出さない(まだ何も測っていない)
      set(wind, '#', String(Math.round(w.wind))); set(wind, 'fill', w.windOn ? '#ff5a5a' : '#fff'); set(rain, '#', String(Math.round(w.rain))); set(clock, '#', D.hms(il.now)); set(late, '#', String(Math.max(0, w.trains.reduce(function (a, t) { return Math.max(a, D.late(t)); }, 0)))); }
      // 列車番号
      var bayT = {}; w.trains.forEach(function (t) { var e = t.head(); if (bays[e]) bayT[e] = t; });
      for (k in bays) { var b = bays[k], t0 = st[k] === 'g' ? null : bayT[k], c0 = t0 && t0.fault ? '#ff4040' : COL[st[k]] || LINE; b.no = t0 && t0.trip.no; set(b.r, 'stroke', st[k] === 'n' ? '#a9bab8' : c0); set(b.r, 'fill', st[k] === 'r' ? '#5a1414' : '#121314'); set(b.t, '#', t0 ? t0.trip.no.replace('入', '') : ''); set(b.t, 'fill', t0 && D.fast(t0.trip) ? '#ffb0b0' : '#fff'); set(b.l, '#', t0 && D.late(t0) ? '+' + D.late(t0) : ''); b.sg.forEach(function (z) { var q = il.sig[z[0]], on = !q.lampOut && LAMP[q.aspect] && st[k] !== 'g'; set(z[1], 'visibility', on ? 'visible' : 'hidden'); if (on) set(z[1], 'fill', LAMP[q.aspect]); }); }
      var n = 0, box = [], stat = tagBox.slice(), free = function (x, y, q, l) { return !l.some(function (b) { return Math.abs(b[0] - x) < (b[2] + q) / 2 + 2 && Math.abs(b[1] - y) < ((b[3] || 16) + 16) / 2 + 3; }); }; for (k in bays) { stat.push([bays[k].x + PW / 2 - 1, bays[k].y, PW + 2, 20]); if (bayT[k] && D.late(bayT[k])) stat.push([bays[k].x + PW + 3 - D.late(bayT[k]).toString().length * 3.6 - 3.6, bays[k].y + 16, D.late(bayT[k]).toString().length * 7.2 + 7, 11]); } w.trains.forEach(function (t) {
        var e = t.head(), p = geo[e]; if (!p || bays[e] || st[e] === 'g') return; var c = D.mid(p), up = c[1] < Y0 + 24, s = t.trip.no.replace('入', '') + (D.late(t) ? ' +' + D.late(t) : ''), q = width(s) + 8, x, y, z = null;
        // 札は、番線の枠・ほかの札・表・路線名にかからない、一番近い所へ
        for (var u = 0; u < 2 && !z; u++) for (var a = 0; a < 2 && !z; a++) for (var v = 0; v < 4 && !z; v++) for (var h = 0; h < 14 && !z; h++) { y = c[1] + (a ? -1 : 1) * (up ? -1 : 1) * (26 + v * 20); x = Math.min(Math.max(c[0] + (h % 2 ? 1 : -1) * Math.ceil(h / 2) * 11, q / 2 + 3), 1917 - q / 2); if (y > 112 && y < 336 && free(x, y, q, stat) && free(x, y, q, box) && (u || free(x, y, q, wires))) z = [x, y]; }
        box.push([x, y, q]);
        var L = pool[n]; if (!L) { var m = el(gK, 'g', { class: 'hit' }); L = pool[n] = { m: m, r: el(m, 'rect', { height: 16, fill: '#111' }), t: txt(m, 0, 0, '', '#fff', 12) }; m.onclick = function (ev) { act.train(L.no, ev); }; } n++; L.no = t.trip.no;
        set(L.m, 'visibility', 'visible'); set(L.r, 'x', x - q / 2); set(L.r, 'y', y - 8); set(L.r, 'width', q); set(L.r, 'stroke', t.fault || t.eb ? '#ff4040' : t.trip.type === '入換' ? '#7f8694' : '#dfe9e8'); set(L.t, 'x', x); set(L.t, 'y', y + 4.4); set(L.t, '#', s); set(L.t, 'fill', D.fast(t.trip) ? '#ff9a9a' : '#fff');
      }); for (; n < pool.length; n++) set(pool[n].m, 'visibility', 'hidden');
      sigs.forEach(function (s) { set(s[1], 'visibility', stat.concat(box).some(function (b) { return Math.abs(b[0] - s[2] - s[4] / 2) < (b[2] + s[4]) / 2 - 1 && Math.abs(b[1] - s[3] - 5) < ((b[3] || 16) + 6) / 2; }) ? 'hidden' : 'visible'); });   // 列車番号の札の下になる番号は消す
    };
  };
})(window);
