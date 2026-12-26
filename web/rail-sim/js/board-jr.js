/* JR西日本の指令所の運行表示盤。写真(REFERENCES.md)のとおりに描く。線は始めに一度だけ描き、あとは色と列車だけを直す。
 * 本線=白い縁の管(中は紺)を区切りごとに塗る: 桃色=在線、緑=進路。ほかの線=白い線。番線=番号の付いた枠。分岐の無い駅=線の上の黄色い枠。
 * 列車=水色の枠(進む側が斜め)に列車番号と、黄色の遅延時分。白い小さな板=ホーム。立体の交差には両側に欄干の印 */
(function (root) {
  'use strict';
  var RS = root.RS, D = RS.draw, NS = 'http://www.w3.org/2000/svg', C = { bg: '#2f3635', line: '#f1f1fa', core: '#10125c', red: '#ff6d82', red2: '#f2494f', green: '#a4ee4e', green2: '#7fe01c', halt: '#d8c634', no: '#35cdf6', box: '#3bc4ea', late: '#ffec3a', txt: '#f4f5fa' };
  function el(p, n, a, t) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (t !== undefined) e.textContent = t; if (p) p.appendChild(e); return e; }
  var TIERS = [[0, 13, 28, 0, 20], [14, 28, 268, 20, 24], [29, 39, 508, 24, 0]], SEAM = ['M960 0V650', 'M0 243H1920', 'M0 482H1920'], HT = 650;
  /* 盤の線の印: '駅/線'・'駅=本線'(分岐の無い駅)・'大阪方の駅>本線:区切り'(端の駅の外は '<駅>本線:区切り')。配線のどの線にあたるかは net-jr.js の wall */
  RS.BoardJR = function (host, w, act) {
    var L = w.L.shape, g = w.g, S = w.L.stations, IX = {}, W = 1920, H = HT, U = 6, PW = 62, PB = 56, AW = 40, P = 18, BH = 11, HW = 54, svg = el(null, 'svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H }), look = w.opt.look; host.textContent = ''; host.appendChild(svg);
    L.forEach(function (s, i) { IX[s.n] = i; });
    el(svg, 'rect', { width: W, height: H, fill: C.bg }); SEAM.forEach(function (d) { el(svg, 'path', { d: d, stroke: '#14181a', 'stroke-width': 2.4 }); });
    var gL = el(svg, 'g', {}), gM = el(svg, 'g', {}), gO = el(svg, 'g', {}), gB = el(svg, 'g', {}), gT = el(svg, 'g', {}), gN = el(svg, 'g', {}), paint = [], slot = {}, cell = {};
    // 色の変わる物。key の線が在線なら赤、進路なら緑
    var ids = function (key) { var o = []; (w.L.wall[key] || []).forEach(function (e) { if (g.edges[e]) o.push(e); else { if (!g.edges[e + '<']) throw new Error('盤の線が無い ' + key + ' ' + e); o.push(e + '<', e + '>'); } }); return o; };
    var col = function (e, k, id, n, y, r) { paint.push([e, k, id, n, y, r]); return e; };
    var txt = function (x, y, s, c, z, a, w) { return el(gT, 'text', { x: x, y: y, fill: c, 'font-size': z, 'text-anchor': a || 'middle', 'font-weight': w || 400 }, s); };
    var num = function (x, y, s, c, a) { var e = txt(x, y, s, c, 10.2, a); e.setAttribute('font-family', 'No'); return e; };
    var path = function (g, p, c, w, x) { return el(g, 'path', Object.assign({ d: 'M' + p.map(function (v) { return v[0].toFixed(1) + ' ' + v[1].toFixed(1); }).join('L'), fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linejoin': 'miter' }, x)); };
    // 管: 白い縁、紺の中、区切り
    var tube = function (a, b, y, cells) { if (b - a < 1) return; el(gM, 'rect', { x: a, y: y - 3.1, width: b - a, height: 6.2, fill: C.line }); cells.forEach(function (q) { if (q[1] - q[0] > 1.4) col(el(gM, 'rect', { x: q[0] + .6, y: y - 1.7, width: q[1] - q[0] - 1.2, height: 3.4, fill: C.core }), 'fill', q[2], C.core, C.green, C.red); }); };
    /* 列車番号(水色)と遅延時分(黄色)の入る所。x=まん中、r=遅れの右の端 */
    var hold = function (key, x, y, r) { var q = slot[key] = { x: x, y: y, a: num(x, y + 4, '', C.no), b: num(r, y + 4, '', C.late, 'end'), r: r, l: 2 * x - r }; [q.a, q.b].forEach(function (e) { e.setAttribute('class', 'hit'); e.onclick = function (ev) { if (q.no) act.train(q.no, ev); }; }); return q; };
    TIERS.forEach(function (q) {
      var A = L.slice(q[0], q[1] + 1), Y = q[2], fy = function (r) { return Y + r * P; }, x0 = q[3], x1 = W - q[4], n = A.length - 1;
      var zone = function (s) { if (s.halt) return { l: 0, b: 0, r: 0, w: 0 }; var k = Object.keys(s.ap || {}), l = k.some(function (r) { return +r <= 5.5; }) ? AW + 9 : 0, r = k.some(function (z) { return +z > 5.5; }) ? AW + 9 : 0, b = s.win ? 44 : PW; return { l: l, b: b, r: r, w: l + b + r }; };
      var wd = function (s) { return s.halt ? HW : (s.w - s.pf[1] + s.pf[0]) * U + zone(s).w; }, sum = A.reduce(function (a, s) { return a + wd(s); }, 0), km = A[n].km - A[0].km, base = 13, per = (x1 - x0 - sum - base * n) / km, x = x0, X = [];
      if (per < 0) throw new Error('段に入らない ' + A[0].n + ' ' + Math.round(per * km));
      A.forEach(function (s, j) { var b = x, z = zone(s), a1 = b + s.pf[0] * U, f = function (v) { return s.halt ? b + HW / 2 : v <= s.pf[0] ? b + v * U : v >= s.pf[1] ? a1 + z.w + (v - s.pf[1]) * U : a1 + z.l; }; f.l = b; f.r = b + wd(s); f.z = z; f.bay = a1 + z.l; f.c = s.halt ? b + HW / 2 : a1 + z.l + z.b / 2; X.push(f); x = f.r; if (j < n) x += base + per * (A[j + 1].km - s.km); });
      // 駅間の管。分岐の無い駅は通り抜け。約 600 m ごとに区切る(区切りの位置は推測)。区切りごとに、そこにかかる配線の線を集める
      var run = function (a, b, r, d, y, E) {
        var m = Math.max(1, Math.min(Math.round(d / .6), Math.floor((b - a) / 13))), c = [], n = (b - a) / m; for (var i = 0; i < m; i++) c.push([a + n * i, a + n * (i + 1), []]);
        E.forEach(function (e) { var hit = 0, i = Math.max(0, Math.min(m - 1, Math.floor(((e[1] + e[2]) / 2 - a) / n))); c.forEach(function (q) { if (Math.min(q[1], e[2]) - Math.max(q[0], e[1]) > n * .5) { q[2].push(e[0]); hit = 1; } }); if (!hit) c[i][2].push(e[0]); cell[e[0]] = { x: (e[1] + e[2]) / 2, y: y, t: q[2] }; });
        c.forEach(function (q, i) { for (var k = 1; !q[2].length && k < m; k++) q[2] = (c[i - k] && c[i - k][2].length ? c[i - k][2] : c[i + k] && c[i + k][2].length ? c[i + k][2] : []).slice(); }); tube(a, b, y, c);
      };
      // 駅 i から次の駅までの線 r の区切り。x は a から b まで。part: 段の切れ目で前半(0)・後半(1)だけ
      var span = function (i, r, a, b, part) { var o = [], k = 1, id; while (g.edges[id = 'g' + i + r + '_' + k]) { var f = g.edges[id].f, m = (f[0] + f[1]) / 2; if (part === undefined) o.push([id, a + (b - a) * f[0], a + (b - a) * f[1]]); else if ((m >= .5) === !!part) o.push([id, a + (b - a) * (f[0] * 2 - part), a + (b - a) * (f[1] * 2 - part)]); k++; } return o; };
      var last = null; A.forEach(function (s, j) { if (s.halt) return; if (last !== null) { var p = A[last]; Object.keys(s.lv).forEach(function (r) { if (p.lv[r] !== undefined && (p.gone || '').indexOf(r) < 0) {
        var E = [], i = last; for (; i < j; i++) { var a = i === last ? X[i].r : X[i].c + HW / 2, b = i + 1 === j ? X[j].l : X[i + 1].c - HW / 2; E = E.concat(span(q[0] + i, r, a, b)); if (i + 1 < j) ids(A[i + 1].n + '=' + r).forEach(function (e) { E.push([e, b, b + HW]); }); }
        run(X[last].r, X[j].l, r, s.km - p.km, fy(s.lv[r]), E); } }); } last = j; });
      Object.keys(A[0].lv).forEach(function (r) { if (x0 > 0 && !(q[5] || '').includes(r)) run(0, X[0].l, r, x0 / 40 * .6, fy(A[0].lv[r]), q[0] ? span(q[0] - 1, r, 0, X[0].l, 1) : [['out_01.X' + r, 0, X[0].l]]); });
      Object.keys(A[n].lv).forEach(function (r) { if (q[4] > 0 && (A[n].gone || '').indexOf(r) < 0) run(X[n].r, W, r, q[4] / 40 * .6, fy(A[n].lv[r]), span(q[1], r, X[n].r, W, 0)); });
      A.forEach(function (s, j) {
        var f = X[j], z = f.z;
        // ホーム
        s.pl.forEach(function (r) { el(gB, 'rect', { x: f.c - 6.5 + (s.halt ? (HW / 2 + 9) : 0), y: fy(r) - 2.4, width: 13, height: 4.8, fill: C.line }); });
        if (s.halt) {
          s.lanes.split('').forEach(function (r) { var y = fy(s.lv[r]) - 25, x = f.c - HW / 2; el(gB, 'rect', { x: x, y: y, width: HW, height: BH, fill: 'none', stroke: C.halt, 'stroke-width': 1.3 }); hold(ids(s.n + '=' + r)[0], f.c, y + 5.5, x + HW - 3); txt(f.c, fy(s.lv[r]) - 5.6, s.n, C.txt, 8.4); }); return;
        }
        var E = s.edges.map(function (e) { return { e: e, key: s.n + '/' + e.k, p: e.pts.map(function (v) { return [f(v[0]), fy(v[1])]; }) }; });
        E.forEach(function (d) {
          var e = d.e, id = ids(d.key); if (e.trk !== undefined) return;
          if (e.main) { tube(d.p[0][0], d.p[1][0], d.p[0][1], [[d.p[0][0], d.p[1][0], id]]); id.forEach(function (z) { if (g.edges[z].trk) cell[z] = { x: f.c, y: d.p[0][1], t: id }; }); return; }
          if (e.over) return; col(path(gL, d.p, C.line, 3.2), 'stroke', id, C.line, C.green2, C.red2);
          if (e.box !== undefined) { var bx = d.p[0][0] + 6, y = d.p[0][1]; win(bx, y, d.p[1][0] - bx, '', id); if (e.box) txt(bx + 1, y - 9, e.box, C.txt, 9, 'start'); }
          else for (var i = 1; i < d.p.length; i++) { var a = d.p[i - 1], b = d.p[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len > 26) { var mx = a[0] + (b[0] - a[0]) * .4, my = a[1] + (b[1] - a[1]) * .4, dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len; path(gM, [[mx - dx * .8, my - dy * .8], [mx + dx * .8, my + dy * .8]], C.bg, 4); } }
        });
        // 立体の交差
        E.filter(function (d) { return d.e.over; }).forEach(function (d) {
          col(path(gO, d.p, C.line, 3.6), 'stroke', ids(d.key), C.line, C.green2, C.red2);
          for (var i = 1; i < d.p.length; i++) { var a = d.p[i - 1], b = d.p[i]; if (Math.abs(a[0] - b[0]) > .5) continue; var y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), hit = Object.keys(s.lv).map(function (r) { return fy(s.lv[r]); }).concat(E.filter(function (z) { return !z.e.over && z.p[0][1] === z.p[1][1] && z.p[0][0] < a[0] - 2 && z.p[1][0] > a[0] + 2; }).map(function (z) { return z.p[0][1]; })).filter(function (y) { return y > y0 + 6 && y < y1 - 3; }).sort(function (a, b) { return a - b; }); if (!hit.length) continue;
            var t = Math.max(hit[0] - 11, y0 + 3), u = Math.min(hit[hit.length - 1] + 11, y1 - 2), g = gO.lastChild; hit.forEach(function (y) { gO.insertBefore(el(null, 'rect', { x: a[0] - 5, y: y - 4, width: 10, height: 8, fill: C.bg }), g); });
            [-1, 1].forEach(function (m) { path(gO, [[a[0] + m * 8, t - 3.5], [a[0] + m * 4.8, t], [a[0] + m * 4.8, u], [a[0] + m * 8, u + 3.5]], C.line, 1.2); }); }
        });
        s.stub.forEach(function (k) { var v = s.nodes[k]; path(gB, [[f(v[0]), fy(v[1]) - 5], [f(v[0]), fy(v[1]) + 5]], C.line, 1.8); });
        s.tun.forEach(function (k) { var v = s.nodes[k], x = f(v[0]) - 1.5, y = fy(v[1]); path(gB, [[x + 4, y - 8], [x, y - 4], [x, y + 4], [x + 4, y + 8]], C.line, 1.4); });
        s.tag.forEach(function (t) { txt(f(t[1]) + (t[1] > s.pf[0] && t[1] < s.pf[1] ? z.b / 2 : 0), fy(t[2]) + 3.4, t[0], C.txt, 9.5, t[3]); });
        // 番線の枠と、手前の窓
        E.filter(function (d) { return d.e.trk !== undefined; }).forEach(function (d) {
          var e = d.e, y = fy(e.row), a = d.p[0][0], x = f.bay, main = Object.keys(s.lv).some(function (r) { return s.lv[r] === e.row; }), id = ids(d.key).filter(function (z) { return g.edges[z].trk; }), l0 = f.bay - z.l, r0 = f.bay + z.b + z.r, ap = (s.ap || {})[e.row], left = e.row <= 5.5;
          var link = function (p, q) { if (q - p < 1) return; if (main) tube(p, q, y, [[p, q, id]]); else col(path(gL, [[p, y], [q, y]], C.line, 3.2), 'stroke', id, C.line, C.green2, C.red2); };
          if (s.win) { win(x, y, 40, e.trk, id); link(x + 40, r0); return; }
          var L0 = l0, R0 = r0; if (ap !== undefined) { var wx = left ? l0 + 2 : r0 - AW - 2; win(wx, y, AW, ap); if (left) { link(l0, wx); L0 = wx + AW; } else { link(wx + AW, r0); R0 = wx; } }
          x += (PW - PB) / 2; link(L0, x); if (s.stub.indexOf(e.b) < 0) link(x + PB, R0);
          el(gB, 'rect', { x: x + .7, y: y - BH / 2, width: PB - 1.4, height: BH, fill: C.bg, stroke: C.line, 'stroke-width': 1.3 }); el(gB, 'rect', { x: x + 1.3, y: y - BH / 2 + .6, width: 11.2, height: BH - 1.2, fill: C.core }); path(gB, [[x + 12.8, y - BH / 2], [x + 12.8, y + BH / 2]], C.line, 1.1);
          if (e.trk) txt(x + 7, y + 3.8, e.trk, C.txt, e.trk.length > 1 ? 8.6 : 10.5); hold(id[0], x + 34.5, y, x + PB - 3);
        });
        if (s.n) { var h = txt(Math.max(f.c, s.n.length * 7 + 3), Y - 12, s.n, C.txt, 13.5, 'middle', 700); h.setAttribute('class', 'hit'); h.onclick = function () { act.station(q[0] + j); }; }
      });
      function win(x, y, w, l, id) { el(gB, 'rect', { x: x, y: y - BH / 2, width: w, height: BH, fill: C.bg, stroke: C.line, 'stroke-width': 1.2 }); el(gB, 'rect', { x: x + w - 18, y: y + BH / 2, width: 18, height: 5.6, fill: C.bg, stroke: C.line, 'stroke-width': 1.1 }); if (l) txt(x, y - BH / 2 - (/貨/.test(l) ? 2 : 1), l, C.txt, /貨/.test(l) ? 7 : 6.2, 'start').setAttribute('font-family', 'No'); if (id) { var z = hold(id[0], x + w / 2, y, x + w - 9); z.w = 1; z.b.setAttribute('y', y + BH / 2 + 5.3); z.b.setAttribute('font-size', 7); z.b.setAttribute('text-anchor', 'middle'); } }
    });
    txt(12, H - 6, w.L.name, C.txt, 16, 'start', 700); var clock = txt(W - 14, H - 9, '', C.txt, 24, 'end', 700), pool = [], fixed = null, soft = null;
    // 字の幅(10.2 の時)。1 字ずつ測って覚える
    var wide = {}, probe = num(-99, -99, '', C.no), long = function (s) { return s.split('').reduce(function (a, c) { if (wide[c] === undefined) { probe.textContent = c + c + c + c; wide[c] = probe.getComputedTextLength() / 4; probe.textContent = ''; if (!wide[c]) { delete wide[c]; return a + 7; } } return a + wide[c]; }, 0); };
    /* 番号と遅延時分。入りきらない時は、両方を同じ割合で縮める */
    function put(q, t) {
      var l = t ? D.late(t) : 0; q.no = t ? t.trip.no : null; D.set(q.a, '#', t ? t.trip.no.replace('入', '') : ''); D.set(q.b, '#', l ? String(l) : ''); if (q.w) { D.set(q.a, 'x', q.x); return; }
      var V = q.r - q.l, n = t ? long(q.a.textContent) : 1, m = l ? long(String(l)) : 0, z = Math.min(1, (V - (l ? 3.6 : 0)) / (n + m)); D.set(q.a, 'font-size', (10.2 * z).toFixed(1)); D.set(q.b, 'font-size', (10.2 * z).toFixed(1)); D.set(q.a, 'x', l ? (q.l + (V - m * z - 3.6) / 2).toFixed(1) : q.x);
    }
    /* 列車番号を出す所。駅の中の列車は、入る番線・出てきた番線の枠に出す(枠が塞がっている時は駅の外の線の上) */
    function place(t, used) {
      var e = t.head(), E = g.edges[e], P0; if (slot[e]) return e; if (cell[e]) return null; if (E.bound) return -1; var i = +e.slice(0, 2) - 1; P0 = S[i].id;
      var q = t.trip.steps.filter(function (z) { return z.s === i; })[0], k = q && P0 + q.k; if (k && slot[k] && !used[k]) return k;
      return t.path.filter(function (x) { return slot[x] && !used[x]; })[0];
    }
    /* 駅間の列車の枠を、線の上のあいた所へ */
    function float(t, n, busy) {
      var e = t.head(), c = cell[e], up = t.dir === 'L'; if (!c) { c = cell[t.path.filter(function (z) { return cell[z]; })[0]]; } if (!c) { var i = +e.slice(0, 2) - 1, q = g.edges[e].pts; c = near(i, q[0]); } if (!c) return n;
      if (!fixed) { fixed = [[0, 242, W, 2], [0, 481, W, 2]]; [].forEach.call(svg.querySelectorAll('rect[stroke]'), function (r) { fixed.push([+r.getAttribute('x'), +r.getAttribute('y'), +r.getAttribute('width'), +r.getAttribute('height')]); }); [].forEach.call(gT.querySelectorAll('text'), function (r) { if (r.textContent && !r.onclick || r.getAttribute('font-weight') === '700') { var b = r.getBBox(); fixed.push([b.x, b.y + 2, b.width, b.height - 4]); } }); }
      if (!soft) { soft = []; [gL, gO].forEach(function (q) { [].forEach.call(q.querySelectorAll('path'), function (e) { var p = e.getAttribute('d').slice(1).split('L').map(function (v) { return v.split(' ').map(Number); }); for (var i = 1; i < p.length; i++) { var a = p[i - 1], b = p[i]; if (Math.abs(a[1] - b[1]) < 1) continue; var m = Math.ceil(Math.abs(a[1] - b[1]) / 5); for (var k = 0; k <= m; k++) soft.push([a[0] + (b[0] - a[0]) * k / m - 2, a[1] + (b[1] - a[1]) * k / m - 2, 4, 4]); } }); }); }   // 渡り線・立体の交差は、できれば避ける
      var z = null, wall = fixed.concat(soft), ok = function (x, y) { return x >= 2 && x + HW <= W - 2 && y > 1 && !wall.concat(busy).some(function (r) { return x < r[0] + r[2] + 1 && r[0] < x + HW + 1 && y < r[1] + r[3] + .5 && r[1] < y + BH + .5; }); };
      var x, y, seek = function () { for (var h = 0; h < 26 && !z; h++) for (var v = 0; v < 4 && !z; v++) { x = Math.min(Math.max(c.x + (h % 2 ? 1 : -1) * Math.ceil(h / 2) * 7, HW / 2 + 2), W - HW / 2 - 2) - HW / 2; y = c.y - [17, -7, 36.8, -29][v]; if (ok(x, y)) z = [x, y]; } }; seek();
      if (!z && wall.length > fixed.length) { wall = fixed; seek(); }
      if (!z) z = [Math.min(Math.max(c.x, HW / 2 + 2), W - HW / 2 - 2) - HW / 2, c.y - 17]; busy.push([z[0], z[1], HW, BH]);
      var o = pool[n]; if (!o) { var m = el(gN, 'g', { class: 'hit' }); o = pool[n] = { m: m, f: el(m, 'rect', { width: HW, height: BH, fill: C.bg }), p: el(m, 'path', { fill: 'none', stroke: C.box, 'stroke-width': 1.4 }), a: num(0, 0, '', C.no), b: num(0, 0, '', C.late, 'end') }; m.appendChild(o.a); m.appendChild(o.b); m.onclick = function (ev) { act.train(o.no, ev); }; }
      x = z[0]; y = z[1]; o.no = t.trip.no; o.w = 0; D.set(o.m, 'visibility', 'visible'); D.set(o.f, 'x', x); D.set(o.f, 'y', y); D.set(o.p, 'd', 'M' + (up ? [[x + 4, y], [x + HW, y], [x + HW, y + BH], [x, y + BH]] : [[x, y], [x + HW - 4, y], [x + HW, y + BH], [x, y + BH]]).map(function (v) { return v[0].toFixed(1) + ' ' + v[1].toFixed(1); }).join('L') + 'Z'); o.x = x + HW / 2; o.l = x + 3.5; o.r = x + HW - 5; D.set(o.a, 'y', y + 9.5); D.set(o.b, 'y', y + 9.5); D.set(o.b, 'x', x + HW - 5); put(o, t); return n + 1;
    }
    function near(i, p) { var b = null, m = 1e9; Object.keys(slot).forEach(function (k) { if (k.slice(0, 3) !== S[i].id) return; var y = g.edges[k].pts[0][1], d = Math.abs(y - p[1]); if (d < m) { m = d; b = slot[k]; } }); return b; }
    this.render = function () {
      var st = D.states(w), used = {}, rest = [], n = 0, busy = [];
      paint.forEach(function (q) { var y = 0, r = 0; q[2].forEach(function (e) { var c = st[e]; if (e.slice(0, 4) === 'out_') { if (w.onEdge[e] && w.onEdge[e].length) r = 1; } else if (c === 'r') r = 1; else if (c === 'y') y = 1; }); D.set(q[0], q[1], r ? q[5] : y ? q[4] : q[3]); });
      if (!look) w.trains.map(function (t) { return [t, slot[t.head()] ? 0 : 1]; }).sort(function (a, b) { return a[1] - b[1]; }).forEach(function (z) { var t = z[0], e = t.head(), k; if (/^\d\d\./.test(e) && w.ctc[+e.slice(0, 2) - 1] === false) return; k = place(t, used); if (k === -1) return; if (k && !used[k]) used[k] = t; else rest.push(t); });
      for (var k in slot) put(slot[k], used[k]); rest.forEach(function (t) { n = float(t, n, busy); }); for (; n < pool.length; n++) D.set(pool[n].m, 'visibility', 'hidden');
      D.set(clock, '#', D.hms(w.il.now));
    };
  };
})(window);
