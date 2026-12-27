/* 在線・進路(JR 用)。盤の下が狭いので、詳細在線と手動進路制御を 1 枚の図にまとめた物。
 * 丸い札=信号機(灯つき、発点)、四角い札=線の行き先(着点)、番線の枠=着点と在線の列車 */
(function (root) {
  'use strict';
  var RS = root.RS, D = RS.draw, el = D.el, set = D.set;
  var LAMP = { G: '#1fbf4a', YG: '#ffa81f', Y: '#ff9a00', YY: '#ff9a00', R: '#e02020', S: '#ffffff' };
  var txt = function (p, x, y, s, c, z, a, o) { return el(p, 'text', Object.assign({ x: x, y: y, fill: c, 'font-size': z, 'text-anchor': a || 'middle' }, o || {}), s); };
  // 列車番号と遅延時分。右の端の位置が決まっていて、桁が変わっても動かない(盤と同じ)
  var num = function (p, x, y, c) { return txt(p, x, y, '', c, 14.5, 'end', { style: 'font-family:No', stroke: c, 'stroke-width': .25 }); };
  // 端が別の線の札に掛かる線は、この図では曲げずに終わりの高さでまっすぐ出す
  var FLAT = { '29.Bl-c': '29.Bl' };
  RS.YardJR = function (host, w, act) {
    var self = this, g = w.g, S = w.L.stations, ST = w.L.shape, cur = null, head = D.html(host, 'div', 'tt'), low = D.html(host, 'div', 'yj'), dia = D.html(low, 'div', 'ydia'), box = D.html(low, 'div', 'mbox'), up = null, pick = null, exit = null, mode = '設定';
    var tabs = D.html(head, 'span', 'st'); S.forEach(function (s) { if (s.inter) { var b = D.html(tabs, 'button', '', s.name); b.onclick = function () { act.click(); self.show(s.i); }; b.dataset.i = s.i; } });
    var md = {}, mr = D.html(box, 'div', 'keys m3'); [['PRC', 'PRC'], ['C', '中央'], ['駅', '駅']].forEach(function (q) { md[q[0]] = D.html(mr, 'button', '', q[1]); md[q[0]].onclick = function () { act.click(); act.run('setMode', [cur, q[0]], function (b) { msg.textContent = b || ''; if (b) act.deny(); self.render(); }); }; });
    var F = {}; ['発点', '着点', '信号機'].forEach(function (n) { D.html(box, 'label', '', n === '信号機' && w.L.atc ? '進路' : n); F[n] = D.html(box, 'output'); });
    var keys = D.html(box, 'div', 'keys'), K = {}; ['設定', '解除', 'クリア', '実行'].forEach(function (n) { K[n] = D.html(keys, 'button', '', n); K[n].onclick = function () { act.click(); if (n === '実行') run(); else if (n === 'クリア') { pick = exit = null; msg.textContent = ''; } else mode = n; mark(); }; }); var msg = D.html(box, 'div', 'msg');
    function sigFor(q, x) { return q.filter(function (s) { return g.routes[s.id + '-' + x]; })[0]; }
    function run() {
      if (!pick) { msg.textContent = '発点を選んでください'; act.deny(); return; } var p0 = pick;
      if (mode === '解除') { var on = pick.filter(function (s) { return w.il.sig[s.id].route; })[0]; if (on) act.run('clearRoute', [on.id], fin); else fin('進路がありません'); }
      else { if (!exit) { msg.textContent = '着点を選んでください'; act.deny(); return; } act.run('setRoute', [sigFor(pick, exit).id, exit], fin); }
      function fin(r) { msg.textContent = r || ''; if (r) act.deny(); else if (pick === p0) pick = exit = null; mark(); }
    }
    function mark() {
      ['設定', '解除'].forEach(function (n) { K[n].classList.toggle('on', mode === n); });
      F['発点'].textContent = pick ? pick[0].no : ''; F['着点'].textContent = exit ? g.exits[exit].label : ''; var s = pick && (exit ? sigFor(pick, exit) : pick.length === 1 ? pick[0] : null); F['信号機'].textContent = s ? s.name.replace(/ /g, '') : '';
      if (up) { up.sig.forEach(function (p) { p.m.classList.toggle('on', p.q === pick); }); up.outs.forEach(function (o) { o.m.classList.toggle('on', o.x === exit); o.m.classList.toggle('can', !!pick && mode === '設定' && !!sigFor(pick, o.x)); }); }
    }
    function goal(id) { // 着点を選ぶ。できた時 true
      if (pick && mode === '設定' && sigFor(pick, id)) { exit = id; msg.textContent = ''; mark(); return true; } msg.textContent = pick ? 'その着点への進路はありません' : '発点を選んでください'; act.deny(); return false;
    }
    function posts(i) { var m = {}; Object.keys(g.signals).forEach(function (k) { var s = g.signals[k]; if (s.kind !== 'block' && s.st === i) (m[s.node + s.dir] = m[s.node + s.dir] || []).push(s); }); return Object.keys(m).map(function (k) { return m[k]; }); }
    function draw(i) {
      dia.textContent = ''; var s = ST[i], P0 = S[i].id, W = dia.clientWidth, H = dia.clientHeight, svg = el(dia, 'svg', { width: W, height: H }), pp = posts(i), PS = 38, side = 78, nu = s.w - s.pf[1] + s.pf[0], pw = 186, ys = [], k; for (k in s.nodes) ys.push(s.nodes[k][1]);
      var y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys), r = Math.min(36, (H - 34) / Math.max(1, y1 - y0)), u = Math.min(r * 1.15, (W - 2 * side - pw) / nu); pw = Math.min(240, W - 2 * side - nu * u); side = (W - nu * u - pw) / 2;
      var fx = D.scale(s, side, u, pw), top = (H - r * (y1 - y0)) / 2, fy = function (y) { return top + (y - y0) * r; }, geo = D.station(w, i, fx, fy), lines = {}, PL = new D.Placer(), at = {}, gL = el(svg, 'g', {}), gC = el(svg, 'g', {}), gO = el(svg, 'g', {}), gM = el(svg, 'g', {}), gK = el(svg, 'g', {}), outs = [], sig = [], slot = {};
      for (k in FLAT) if (geo[k]) { var z0 = geo[k], y2 = z0[z0.length - 1][1]; at[FLAT[k]] = y2; geo[k] = [[z0[0][0], y2], z0[z0.length - 1]]; }
      var ny = function (n) { return at[n.id] === undefined ? fy(n.y) : at[n.id]; }, over = {}; s.edges.forEach(function (e) { if (e.over) over[P0 + e.k] = 1; });
      for (k in geo) { if (over[k]) el(gC, 'path', { d: D.path(geo[k]), fill: 'none', 'stroke-width': 11, stroke: '#4b4e53' }); lines[k] = el(over[k] ? gO : gL, 'path', { d: D.join(geo[k]), fill: 'none', 'stroke-width': 4, stroke: '#f2f3f4' }); PL.line(geo[k]); }
      D.cuts(g, geo, 4).forEach(function (d) { el(gM, 'path', { d: d, stroke: '#24262a', 'stroke-width': 1.6 }); });
      s.stub.forEach(function (n) { var v = s.nodes[n]; el(gM, 'path', { d: 'M' + fx(v[0]) + ' ' + (fy(v[1]) - 6) + 'v12', stroke: '#c9ccd2', 'stroke-width': 2.2 }); });
      var tag = function (x, y, t, n, round) { var m = el(gM, 'g', { class: 'mb' }); el(m, 'rect', { x: x - n / 2, y: y - 8.5, width: n, height: 17, rx: round ? 8.5 : 0 }); PL.add(x - n / 2, y - 9, n, 18); m.t = txt(m, round ? x - 5.5 : x, y + 4.2, t, '#111', 11.5); return m; };
      var ext = function (a, b, y, e) { var q = el(gL, 'path', { d: 'M' + a + ' ' + y + 'H' + b, fill: 'none', 'stroke-width': 4, stroke: '#f2f3f4' }); PL.line([[a, y], [b, y]]); return q; };
      // 番線の枠。中に列車番号と遅延時分
      Object.keys(geo).forEach(function (id) {
        var e = g.edges[id], q = geo[id]; if (!e.trk) return; var yd = e.yard !== undefined, a = q[0][0], b = q[q.length - 1][0], y = q[0][1], dig = /^\d+$/.test(e.trk), n0 = yd ? Math.min(b - a - PS - 8, 96) : pw - 2 * PS - 16, x = yd ? (pp.some(function (z) { return z[0].node === e.b; }) ? a + 3 : b - n0 - 3) : (a + b) / 2 - n0 / 2, m = el(gM, 'g', { class: 'mb trk' }), out = yd && !w.L.atc, tw = out ? 0 : dig ? 18 : e.trk.length * 11 + 6;
        el(m, 'rect', { x: x, y: y - 9, width: n0, height: 18 }); if (out) { var ty = y < 26 ? y + 10 : y - 23; txt(m, x, ty + 10.5, e.trk, '#fff', 11.5, 'start'); PL.add(x, ty, e.trk.length * 11.5, 13); } else { el(m, 'rect', { x: x + 1, y: y - 8, width: tw, height: 16, class: 'n' }); txt(m, x + 1 + tw / 2, y + 4.3, e.trk, '#fff', 11.5); } PL.add(x, y - 9, n0, 18);
        var z = slot[id] = { m: m, a: num(m, x + n0 - (n0 - tw) * .365, y + 5.3, '#35cdf6'), b: num(m, x + n0 - 4, y + 5.3, '#ffec3a'), no: null }; outs.push({ x: id, m: m });
        m.onclick = function (ev) { act.click(); if (z.no && !(pick && sigFor(pick, id))) return act.train(z.no, ev); goal(id); };
      });
      (s.pl || []).forEach(function (y) { var c = (fx(s.pf[0]) + fx(s.pf[1])) / 2, q = pw - 2 * PS - 30, h = Math.min(6, r * .5); el(gL, 'rect', { x: c - q / 2, y: fy(y) - h / 2, width: q, height: h, fill: '#c9ccd2' }); });
      // 線の端の札(着点)
      Object.keys(g.exits).forEach(function (id) {
        var x = g.exits[id]; if (x.st !== i || x.edge) return; var n = g.nodes[x.node], R = x.dir === 'R', t = x.label, wd = Math.max(38, t.length * 11.5 + 9), X = fx(n.x), Y = ny(n), two = pp.some(function (z) { return z[0].node === x.node; }), c = X + (R ? 1 : -1) * (wd / 2 + (two ? PS + 14 : 8));
        ext(Math.min(X, c), Math.max(X, c), Y); var m = tag(Math.max(wd / 2 + 1, Math.min(W - wd / 2 - 1, c)), Y, t, wd); outs.push({ x: id, m: m }); m.onclick = function () { act.click(); goal(id); };
      });
      pp.forEach(function (q) {
        var n = g.nodes[q[0].node], R = q[0].dir === 'R', X = fx(n.x), Y = ny(n), home = q[0].kind === 'home', x = X + (R ? -1 : 1) * (PS / 2 + (home ? 8 : 3));
        if (home) ext(Math.min(X, x), Math.max(X, x), Y); var m = tag(x, Y, q[0].no, PS, 1), c = el(m, 'circle', { cx: x + 11.5, cy: Y, r: 4.4, stroke: '#24262a', 'stroke-width': .8 }); sig.push({ q: q, m: m, c: c }); m.onclick = function () { act.click(); pick = pick === q ? null : q; exit = null; msg.textContent = ''; mark(); };
      });
      // 転てつ器の番号
      w.L.points.forEach(function (p) { if (p.st !== i) return; p.ends.forEach(function (e) { var n = g.nodes[e.node], x = fx(n.x), y = fy(n.y), c = []; [5, 9, 14].forEach(function (d) { [0, -9, 9, -16, 16].forEach(function (h) { c.push([x - 7 + h, y + d - 1], [x - 7 + h, y - d - 10]); }); }); var q = PL.put(c, 14, 11, 0); if (q) txt(gM, q[0] + 7, q[1] + 9.5, p.no, '#fff', 11); else (self.miss = self.miss || []).push(S[i].name + p.no); }); });
      (s.tag || []).forEach(function (t) { if (Object.keys(g.bounds).some(function (b) { return b.slice(0, 3) === P0 && g.bounds[b].name.indexOf(t[0]) === 0; })) return; var n = t[0].length * 11.5, x = fx(t[1]), y = fy(t[2]), q = PL.put([[x + 6, y - 7], [x - n - 4, y - 7], [x + 6, y - 20], [x + 6, y + 6]], n, 14); if (q) txt(gM, q[0], q[1] + 11, t[0], '#dfe2e6', 11.5, 'start'); });
      return { i: i, geo: geo, lines: lines, sig: sig, outs: outs, slot: slot, gK: gK, pool: [], W: W, H: H, wall: [].map.call(gM.querySelectorAll('g.mb > rect:first-child'), function (e) { var b = e.getBBox(); return [b.x + b.width / 2, b.y + b.height / 2, b.width]; }), lab: [].map.call(gM.querySelectorAll('g:not(.mb) > text'), function (e) { var b = e.getBBox(); return [e, b.x, b.y + 2, b.width, b.height - 4]; }) };
    }
    this.show = function (i) { if (i !== undefined && i !== cur) { cur = i; pick = exit = null; msg.textContent = ''; } if (cur === null) cur = 3; up = draw(cur); mark(); tabs.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', +b.dataset.i === cur); }); this.render(); };
    this.render = function () {
      if (!up) return; var i = up.i, st = D.states(w), k, dead = !w.ctc[i], put = {}; for (k in up.lines) { var c = st[k]; set(up.lines[k], 'stroke', { n: '#f2f3f4', x: '#7d8186', y: '#ffe23c', r: '#ff2a2a', g: '#62666d' }[c] || '#f2f3f4'); D.under(up.lines[k], c === 'x'); set(up.lines[k], 'stroke-width', c === 'r' ? 5.5 : 4); }
      for (k in md) md[k].classList.toggle('on', w.mode[i] === k);
      up.sig.forEach(function (s) { var a = s.q.map(function (q) { return w.il.sig[q.id]; }), o = a.filter(function (z) { return z.aspect !== 'R'; })[0] || a.filter(function (z) { return z.route; })[0] || a[0]; set(s.c, 'fill', dead ? '#8d9096' : o.lampOut ? '#1c1d20' : w.L.atc && o.aspect !== 'R' ? LAMP.G : LAMP[o.aspect]); set(s.m.t, '#', s.q[a.indexOf(o)].no); s.m.classList.toggle('set', !!o.route); });
      var n = 0, busy = []; w.trains.forEach(function (t) {
        var e = t.head(), p = up.geo[e]; if (!p || dead) return; var l = D.late(t), no = t.trip.no; if (up.slot[e] && !put[e]) { put[e] = [no, l, t.fault || t.eb]; return; }
        var c = D.mid(p), q = no.length * 6.1 + 28, x = Math.min(Math.max(c[0], q / 2 + 2), up.W - q / 2 - 2), y = c[1], at = null, x0 = x;
        // 信号機・番線・ほかの列車の札に掛からない、一番近い所
        var hit = function (X, Y) { return X < q / 2 + 2 || X > up.W - q / 2 - 2 || Y < 10 || Y > up.H - 10 || up.wall.concat(busy).some(function (b) { return Math.abs(b[0] - X) < (b[2] + q) / 2 + 1 && Math.abs(b[1] - Y) < 18; }); };
        [0, 19, -19, 38, -38].forEach(function (dy) { for (var h = 0; h < 40; h++) { var X = x0 + (h % 2 ? 1 : -1) * Math.ceil(h / 2) * 5, d = Math.abs(X - x0) + Math.abs(dy) * 2.5; if ((!at || d < at[2]) && !hit(X, y + dy)) at = [X, y + dy, d]; } });
        if (at) { x = at[0]; y = at[1]; } busy.push([x, y, q]);
        var L = up.pool[n]; if (!L) { var m = el(up.gK, 'g', { class: 'hit' }); L = up.pool[n] = { m: m, r: el(m, 'rect', { height: 17, fill: '#141518', 'stroke-width': .8 }), a: num(m, 0, 0, '#35cdf6'), b: num(m, 0, 0, '#ffec3a') }; m.onclick = function (ev) { act.train(L.no, ev); }; } n++; L.no = no;
        set(L.m, 'visibility', 'visible'); set(L.r, 'x', x - q / 2); set(L.r, 'y', y - 8.5); set(L.r, 'width', q); set(L.r, 'stroke', t.fault || t.eb ? '#ff4040' : '#fff'); set(L.a, 'x', x + q / 2 - 21); set(L.a, 'y', y + 5.3); set(L.a, '#', no); set(L.b, 'x', x + q / 2 - 5); set(L.b, 'y', y + 5.3); set(L.b, '#', l ? String(l) : '');
      }); for (; n < up.pool.length; n++) set(up.pool[n].m, 'visibility', 'hidden');
      for (k in up.slot) { var z = up.slot[k], v = put[k]; z.no = v ? v[0] : null; set(z.a, '#', v ? v[0] : ''); set(z.b, '#', v && v[1] ? String(v[1]) : ''); z.m.classList.toggle('bad', !!(v && v[2])); }
      up.lab.forEach(function (z) { set(z[0], 'visibility', busy.some(function (b) { return z[1] < b[0] + b[2] / 2 && z[1] + z[3] > b[0] - b[2] / 2 && z[2] < b[1] + 9 && z[2] + z[4] > b[1] - 9; }) ? 'hidden' : 'visible'); });
    };
  };
})(window);
