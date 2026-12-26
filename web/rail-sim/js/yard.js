/* 在線・進路の画面: 上=詳細在線、下=手動進路制御 */
(function (root) {
  'use strict';
  var RS = root.RS, D = RS.draw, el = D.el, set = D.set, SL = 0.42;
  var LAMP = { G: '#2fe05a', YG: '#ffc23a', Y: '#ffb020', YY: '#ffb020', R: '#ff3030', S: '#f4f6ff' };
  var txt = function (p, x, y, s, c, z, a, o) { return el(p, 'text', Object.assign({ x: x, y: y, fill: c, 'font-size': z, 'text-anchor': a || 'middle' }, o || {}), s); };
  /* 同じ所に建つ信号機(出発と入換)を 1 つにまとめる */
  function posts(g, i) { var m = {}; Object.keys(g.signals).forEach(function (k) { var s = g.signals[k]; if (s.kind === 'block' || s.st !== i) return; (m[s.node + s.dir] = m[s.node + s.dir] || []).push(s); }); return Object.keys(m).map(function (k) { return m[k]; }); }
  RS.Yard = function (host, w, act) {
    var self = this, g = w.g, S = w.L.stations, ST = w.L.shape, cur = null, head = D.html(host, 'div', 'tt'), sv = D.html(host, 'div', 'detail'), h2 = D.html(host, 'div', 'tt line', '手動進路制御'), low = D.html(host, 'div', 'manual'), dia = D.html(low, 'div', 'mdia'), box = D.html(low, 'div', 'mbox'), up, pick = null, exit = null, mode = '設定';
    D.html(head, 'span', '', '詳細在線'); var tabs = D.html(head, 'span', 'st'); S.forEach(function (s) { if (s.inter) { var b = D.html(tabs, 'button', '', s.name); b.onclick = function () { act.click(); self.show(s.i); }; b.dataset.i = s.i; } });
    var F = {}; ['発点', '着点', '信号機'].forEach(function (n) { D.html(box, 'label', '', n); F[n] = D.html(box, 'output'); });
    var keys = D.html(box, 'div', 'keys'), K = {}; ['設定', '解除', 'クリア', '実行'].forEach(function (n) { K[n] = D.html(keys, 'button', '', n); K[n].onclick = function () { act.click(); if (n === '実行') run(); else if (n === 'クリア') { pick = exit = null; msg.textContent = ''; } else mode = n; mark(); }; }); var msg = D.html(box, 'div', 'msg');
    function sigFor(q, x) { return q.filter(function (s) { return g.routes[s.id + '-' + x]; })[0]; }
    function run() {
      if (!pick) { msg.textContent = '発点を選んでください'; return; } var r;
      if (mode === '解除') { var on = pick.filter(function (s) { return w.il.sig[s.id].route; })[0]; r = on ? w.clearRoute(on.id) : '進路がありません'; }
      else { if (!exit) { msg.textContent = '着点を選んでください'; return; } r = w.setRoute(sigFor(pick, exit).id, exit); }
      msg.textContent = r || ''; if (r) act.deny(); else { pick = exit = null; }
    }
    var pills = [], outs = [];
    function mark() {
      ['設定', '解除'].forEach(function (n) { K[n].classList.toggle('on', mode === n); });
      F['発点'].textContent = pick ? pick[0].no : ''; F['着点'].textContent = exit ? g.exits[exit].label : ''; var s = pick && (exit ? sigFor(pick, exit) : pick.length === 1 ? pick[0] : null); F['信号機'].textContent = s ? s.name : '';
      pills.forEach(function (p) { p.r.classList.toggle('on', p.q === pick); }); outs.forEach(function (o) { o.r.classList.toggle('on', o.x === exit); o.r.classList.toggle('can', !!pick && mode === '設定' && !!sigFor(pick, o.x)); });
    }
    /* ---- 詳細在線 ---- */
    function detail(i) {
      sv.textContent = ''; var s = ST[i], W = 948, H = Math.max(250, sv.clientHeight), svg = el(sv, 'svg', { width: W, height: H }), side = 104, nu = s.w - s.pf[1] + s.pf[0], pw = 190, u = Math.min(30, (W - 2 * side - pw) / nu), ys = [], k, out = i === 2 || i === 5 || i === 8;
      for (k in s.nodes) ys.push(s.nodes[k][1]); (s.deco || []).forEach(function (d) { d.forEach(function (q) { ys.push(q[1]); }); }); var y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys), r = u / SL, room = H - 118; if (r * (y1 - y0) > room) r = room / (y1 - y0);
      pw = W - 2 * side - nu * u; if (pw > 420) { side += (pw - 420) / 2; pw = 420; } var fx = D.scale(s, side, u, pw), top = out ? Math.max(76, 66 + 0.42 * r) + Math.max(0, room - r * (y1 - y0) - 10) / 2 : 76 + (room - r * (y1 - y0)) / 2, fy = function (y) { return top + (y - y0) * r; }, dec = [], P = new D.Placer(), geo = D.station(w, i, fx, fy), lines = {};
      if (i > 0) { var n = 1; while (g.edges['g' + (i - 1) + 'D_' + (n + 1)]) n++; geo['g' + (i - 1) + 'D_' + n] = [[8, fy(0)], [fx(0), fy(0)]]; geo['g' + (i - 1) + 'U_' + n] = [[8, fy(1)], [fx(0), fy(1)]]; }
      if (i < 15) { geo['g' + i + 'D_1'] = [[fx(s.w), fy(0)], [W - 8, fy(0)]]; geo['g' + i + 'U_1'] = [[fx(s.w), fy(1)], [W - 8, fy(1)]]; } else { geo['out_16.XD'] = [[fx(s.w), fy(0)], [W - 8, fy(0)]]; geo['out_16.XU'] = [[fx(s.w), fy(1)], [W - 8, fy(1)]]; }
      (s.deco || []).forEach(function (p) { p = p.map(function (q) { return [fx(q[0]), fy(q[1])]; }); dec.push(p); el(svg, 'path', { d: D.path(p), fill: 'none', stroke: '#696d75', 'stroke-width': 3 }); P.line(p); });
      var gL = el(svg, 'g', {}), gM = el(svg, 'g', {}), gK = el(svg, 'g', {});
      for (k in geo) { lines[k] = el(gL, 'path', { d: D.join(geo[k]), fill: 'none', 'stroke-width': 5, stroke: '#f2f3f4' }); P.line(geo[k]); }
      D.cuts(g, geo, 5).forEach(function (d) { el(gM, 'path', { d: d, stroke: '#24262a', 'stroke-width': 2 }); }); D.ends(g, geo, dec).forEach(function (p) { el(gM, 'path', { d: 'M' + p[0].toFixed(1) + ' ' + (p[1] - 7) + 'v14', stroke: '#c9ccd2', 'stroke-width': 2.5 }); });
      // 駅名と扱い
      var nm = s.n.length * 17 + 20; el(svg, 'rect', { x: W / 2 - nm / 2, y: 5, width: nm, height: 23, rx: 3, fill: '#fff' }); txt(svg, W / 2, 22.5, s.n, '#101318', 16, 'middle', { 'font-weight': 700 });
      var md = {}; [['PRC', 'PRC'], ['C', '中央'], ['駅', '駅']].forEach(function (q, j) { var m = el(svg, 'g', { class: 'hit' }), x = W / 2 - 81 + j * 55; md[q[0]] = [el(m, 'rect', { x: x, y: 32, width: 52, height: 19, rx: 2 }), txt(m, x + 26, 46, q[1], '#fff', 12.5)]; m.onclick = function () { act.click(); var b = w.setMode(i, q[0]); if (b) { act.deny(); msg.textContent = b; } self.render(); }; }); P.add(W / 2 - 90, 0, 180, 54);
      // 信号機
      var sig = posts(g, i).map(function (q) { var n = g.nodes[q[0].node], x = fx(n.x), y = fy(n.y), R = q[0].dir === 'R', d = R && !/W[12]$/.test(n.id) ? -1 : 1, yy = y + d * 19, m = el(gM, 'g', {}); el(m, 'path', { d: 'M' + x + ' ' + (y + d * 3) + 'V' + yy + 'h' + (R ? 6 : -6), fill: 'none', stroke: '#f2f3f4', 'stroke-width': 1.5 }); P.add(x - (R ? 1 : 18), yy - 6, 19, 12); var c = el(m, 'circle', { cx: x + (R ? 11 : -11), cy: yy, r: 5 }), tw = q[0].no.length * 8.8, p = P.put(R ? [[x + 18, yy - 7], [x + 4, yy - 20], [x - tw - 3, yy - 9]] : [[x - 18 - tw, yy - 7], [x - tw - 2, yy + 6], [x + 3, yy - 4]], tw, 13, 4, 1) || [R ? x + 18 : x - 18 - tw, yy - 7]; return { q: q, c: c, t: txt(m, p[0], p[1] + 11, q[0].no, '#fff', 12, 'start') }; });
      // 転てつ器の番号、軌道回路の名前(入る所だけ)
      w.L.points.forEach(function (p) { if (p.st !== i) return; p.ends.forEach(function (e) { var n = g.nodes[e.node], x = fx(n.x), y = fy(n.y), q = P.put([[x - 7, y + 6], [x - 7, y - 18], [x + 5, y + 6], [x - 19, y + 6], [x + 5, y - 18], [x - 19, y - 18], [x - 7, y + 14], [x - 7, y - 26], [x + 12, y + 6], [x - 26, y + 6], [x + 12, y - 18], [x - 26, y - 18]], 16, 12, 3, 1); if (q) txt(gM, q[0] + 8, q[1] + 10.5, p.no, '#fff', 12); }); });
      var seen = {}; Object.keys(geo).sort(function (a, b) { return len(geo[b]) - len(geo[a]); }).forEach(function (k) { var e = g.edges[k]; if (!e.tc || seen[e.tc]) return; var t = e.tc.replace(/^\d\d\./, ''), c = D.mid(geo[k]), n = t.replace(/[ -~]/g, '').length * 11 + t.replace(/[^ -~]/g, '').length * 6.6, z = geo[k][geo[k].length - 1]; if (z[0] - geo[k][0][0] > 160) c = [c[0] + 62, c[1]]; var q = P.put([[c[0] - n / 2, c[1] + 6], [c[0] - n / 2, c[1] - 17], [c[0] + n, c[1] + 6], [c[0] - n / 2 - 24, c[1] + 6], [c[0] - n / 2 + 24, c[1] + 6], [c[0] - n / 2 - 24, c[1] - 17], [c[0] - n / 2 + 24, c[1] - 17]], n, 11, 4); if (q) { seen[e.tc] = 1; txt(gM, q[0], q[1] + 9.5, t, '#c9ccd2', 10.5, 'start'); } });
      (s.tag || []).forEach(function (t) { var n = t[0].length * 12, x = fx(t[1]), y = fy(t[2]), q = P.put([[x + 6, y - 7], [x - n - 4, y - 7], [x - n, y - 20], [x - n, y + 6]], n, 14); if (q) txt(gM, q[0], q[1] + 11.5, t[0], '#dfe2e6', 12, 'start'); });
      // ホーム
      var hall = function (y, t) { var c = (fx(s.pf[0]) + fx(s.pf[1])) / 2, q = Math.min(150, pw - 60); el(gL, 'rect', { x: c - q / 2, y: fy(y) - 7, width: q, height: 14, fill: '#dfe1e4' }); txt(gL, c, fy(y) + 4.5, t, '#22252b', 11.5); };
      if (i === 0) { hall(-0.5, '8・9号線'); hall(0.5, '7・8号線'); } else if (i === 4 || i === 12) { hall(-0.5, '1・2号線'); hall(1.5, '3・4号線'); } else if (i === 7) { hall(-0.5, '1・2号線'); hall(1.5, '3・4号線'); } else if (i === 15) { hall(0.5, '1・2号線'); hall(1.5, '2・3号線'); } else { hall(-0.42, '1号線'); hall(1.42, '2号線'); }
      return { i: i, svg: svg, geo: geo, lines: lines, sig: sig, md: md, gK: gK, pool: [], lab: [].map.call(gM.querySelectorAll('text'), function (e) { var b = e.getBBox(); return [e, b.x, b.y + 2, b.width, b.height - 4]; }) };
    }
    function len(p) { return Math.abs(p[p.length - 1][0] - p[0][0]); }
    /* ---- 手動進路制御 ---- */
    function manual(i) {
      dia.textContent = ''; pills = []; outs = []; var s = ST[i], W = 676, H = Math.max(180, dia.clientHeight), svg = el(dia, 'svg', { width: W, height: H }), side = 120, nu = s.w - s.pf[1] + s.pf[0], pw = 168, u = Math.min(26, (W - 2 * side - pw) / nu), ys = [], k; for (k in s.nodes) ys.push(s.nodes[k][1]);
      var y0 = Math.min.apply(0, ys), y1 = Math.max.apply(0, ys), extra = i === 7 ? 24 : 0, r = u / SL * 1.35, room = H - 40 - extra; if (r * (y1 - y0) > room) r = room / (y1 - y0); pw = Math.min(260, W - 2 * side - nu * u); side = (W - nu * u - pw) / 2;
      var fx = D.scale(s, side, u, pw), top = 18 + (room - r * (y1 - y0)) / 2, fy = function (y) { return top + (y - y0) * r; }, geo = D.station(w, i, fx, fy); for (k in geo) el(svg, 'path', { d: D.join(geo[k]), fill: 'none', stroke: '#23345f', 'stroke-width': 4.5 });
      var ext = function (x0, x1, y) { el(svg, 'path', { d: 'M' + x0 + ' ' + y + 'H' + x1, stroke: '#23345f', 'stroke-width': 4.5 }); };
      if (i) { ext(fx(0) - 74, fx(0), fy(0)); ext(fx(0) - 74, fx(0), fy(1)); } ext(fx(s.w), fx(s.w) + 74, fy(0)); ext(fx(s.w), fx(s.w) + 74, fy(1));
      var btn = function (x, y, t, n, round) { var m = el(svg, 'g', { class: 'mb' }); el(m, 'rect', { x: x - n / 2, y: y - 10, width: n, height: 20, rx: round ? 10 : 0 }); txt(m, x, y + 4.5, t, '#111', 12.5); return m; };
      var place = function (x, y, t, n) { return btn(x, y, t, n || Math.max(46, t.length * 12.5 + 10)); };
      Object.keys(g.exits).forEach(function (id) {
        var x = g.exits[id], m, e; if (x.st !== i) return;
        if (x.edge) { e = geo[x.edge]; m = place(Math.min((e[0][0] + e[e.length - 1][0]) / 2, i === 2 && g.edges[x.edge].yard !== undefined ? e[e.length - 1][0] - 66 : 1e9), e[0][1], g.edges[x.edge].yard !== undefined && x.label.length > 2 ? '9号' : x.label.replace('号線', '号'), x.label === '折返' ? 34 : 44); }
        else { var n = g.nodes[x.node], R = x.dir === 'R', wd = /W[12]$/.test(id); m = wd ? (/W1/.test(id) ? place(fx(n.x) - 72, fy(n.y), x.label) : place(fx(n.x), fy(n.y) + 23, x.label)) : place(R ? fx(s.w) + 80 : fx(0) - 80, fy(n.y), x.label, 74); if (/W1$/.test(id)) ext(fx(n.x) - 50, fx(n.x), fy(n.y)); }
        outs.push({ x: id, r: m }); m.onclick = function () { act.click(); if (pick && sigFor(pick, id)) exit = id; else if (mode === '設定') { act.deny(); msg.textContent = pick ? 'その着点への進路はありません' : '発点を選んでください'; return; } msg.textContent = ''; mark(); };
      });
      posts(g, i).forEach(function (q) { var n = g.nodes[q[0].node], R = q[0].dir === 'R', x = fx(n.x), y = fy(n.y), home = q[0].kind === 'home'; x += home ? (R ? -20 : 20) : R ? -22 : 22; if (/IM$/.test(n.id)) x += 2; if (/W2$/.test(n.id)) x += 42; if (/Tl$/.test(n.id)) { x = (fx(23.9) + fx(26)) / 2; y += 21; } var m = btn(x, y, q[0].no, 34, 1); m.onclick = function () { act.click(); pick = pick === q ? null : q; exit = null; msg.textContent = ''; mark(); }; pills.push({ q: q, r: m }); });
    }
    this.show = function (i) { if (i !== undefined && i !== cur) { cur = i; pick = exit = null; msg.textContent = ''; } if (cur === null) cur = 7; up = detail(cur); manual(cur); mark(); tabs.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', +b.dataset.i === cur); }); this.render(); };
    this.render = function () {
      if (!up) return; var i = up.i, st = D.states(w), k, dead = !w.ctc[i]; for (k in up.lines) { var c = st[k]; if (k.slice(0, 4) === 'out_') c = w.onEdge[k] && w.onEdge[k].length ? 'n' : 'n'; set(up.lines[k], 'stroke', { n: '#f2f3f4', x: '#7d8186', y: '#ffe23c', r: '#ff2a2a', g: '#62666d' }[c]); D.under(up.lines[k], c === 'x'); set(up.lines[k], 'stroke-width', c === 'r' ? 6.5 : 5); }
      for (k in up.md) { var on = w.mode[i] === k; set(up.md[k][0], 'fill', on ? (k === 'PRC' ? '#2f9a40' : k === 'C' ? '#2f62c9' : '#a97410') : '#e9ebee'); set(up.md[k][1], 'fill', on ? '#fff' : '#444'); }
      up.sig.forEach(function (s) { var a = s.q.map(function (q) { return w.il.sig[q.id]; }), o = a.filter(function (z) { return z.aspect !== 'R'; })[0] || a.filter(function (z) { return z.route; })[0] || a[0], q = s.q[a.indexOf(o)]; set(s.c, 'fill', dead ? '#777' : o.lampOut ? '#1c1d20' : LAMP[o.aspect]); set(s.c, 'stroke', o.lampOut ? '#ff5a5a' : 'none'); set(s.t, '#', q.no); set(s.t, 'fill', o.route ? '#6fe6f5' : '#e6e8eb'); });
      pills.forEach(function (p) { p.r.classList.toggle('set', p.q.some(function (s) { return w.il.sig[s.id].route; })); });
      var n = 0, box = []; w.trains.forEach(function (t) {
        var e = t.head(), p = up.geo[e]; if (!p || dead && e.slice(0, 3) === S[i].id) return; var c = D.mid(p), l = D.late(t), no = t.trip.no, q = Math.max(62, no.length * 9 + 38) + (l ? Math.max(0, String(l).length - 1) * 8 : 0), x = Math.min(Math.max(c[0], q / 2 + 3), 945 - q / 2), y = c[1]; while (box.some(function (b) { return Math.abs(b[0] - x) < (b[2] + q) / 2 && Math.abs(b[1] - y) < 19; })) y += 20; box.push([x, y, q]);
        var L = up.pool[n]; if (!L) { var m = el(up.gK, 'g', { class: 'hit' }); L = up.pool[n] = { m: m, r: el(m, 'rect', { height: 18, fill: '#141518', 'stroke-width': 0.8 }), a: txt(m, 0, 0, '', '#ffb340', 13.5, 'start'), b: txt(m, 0, 0, '', '#fff', 11.5, 'end') }; m.onclick = function (ev) { act.train(L.no, ev); }; } n++; L.no = no;
        set(L.m, 'visibility', 'visible'); set(L.r, 'x', x - q / 2); set(L.r, 'y', y - 9); set(L.r, 'width', q); set(L.r, 'stroke', t.fault || t.eb ? '#ff4040' : '#fff'); set(L.a, 'x', x - q / 2 + 6); set(L.a, 'y', y + 4.8); set(L.a, '#', no); set(L.b, 'x', x + q / 2 - 5); set(L.b, 'y', y + 4.5); set(L.b, '#', l ? '+' + l : '');
      }); for (; n < up.pool.length; n++) set(up.pool[n].m, 'visibility', 'hidden');
      up.lab.forEach(function (z) { set(z[0], 'visibility', box.some(function (b) { return z[1] < b[0] + b[2] / 2 && z[1] + z[3] > b[0] - b[2] / 2 && z[2] < b[1] + 9 && z[2] + z[4] > b[1] - 9; }) ? 'hidden' : 'visible'); });   // 札の下になる番号は消す
    };
  };
})(window);
