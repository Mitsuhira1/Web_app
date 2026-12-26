/* JR西日本の指令所の運行表示盤。写真(REFERENCES.md)のとおりに描く。まだゲームからは読んでいない。
 * 本線=白い縁の管(中は紺)を区切りごとに塗る: 桃色=在線、緑=進路。ほかの線=白い線。番線=番号の付いた枠。分岐の無い駅=線の上の黄色い枠。
 * 列車=水色の枠(進む側が斜め)に列車番号と、黄色の遅延時分。白い小さな板=ホーム。立体の交差には両側に欄干の印 */
(function (root) {
  'use strict';
  var RS = root.RS, NS = 'http://www.w3.org/2000/svg', C = { bg: '#2f3635', line: '#f1f1fa', core: '#10125c', red: '#ff6d82', red2: '#f2494f', green: '#a4ee4e', green2: '#7fe01c', halt: '#d8c634', no: '#35cdf6', box: '#3bc4ea', late: '#ffec3a', txt: '#f4f5fa' };
  function el(p, n, a, t) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); if (t !== undefined) e.textContent = t; if (p) p.appendChild(e); return e; }
  /* st.t: 列車 { no, late, up(上り), s:駅, k:線(番線・窓) | halt:駅, r:本線 | g:大阪方の駅, r, c:区切りの番号 }。st.route: ['駅/線' または '駅>本線:区切り'] */
  RS.WallJR = function (host, L, st, o) {
    var W = 1920, H = o.h, U = 6, PW = 62, PB = 56, AW = 40, P = 18, BH = 11, HW = 54, svg = el(host, 'svg', { viewBox: '0 0 ' + W + ' ' + H, width: W, height: H });
    el(svg, 'rect', { width: W, height: H, fill: C.bg }); (o.seam || []).forEach(function (d) { el(svg, 'path', { d: d, stroke: '#14181a', 'stroke-width': 2.4 }); });
    var gL = el(svg, 'g', {}), gM = el(svg, 'g', {}), gO = el(svg, 'g', {}), gB = el(svg, 'g', {}), gT = el(svg, 'g', {}), rt = {}, at = {}, geo = {}, hz = {}; st.route.forEach(function (r) { rt[r] = 1; });
    st.t.forEach(function (t) { at[t.k ? t.s + '/' + t.k : t.halt ? t.halt + '=' + t.r : t.g + '>' + t.r + ':' + t.c] = t; });
    var txt = function (x, y, s, c, z, a, w) { return el(gT, 'text', { x: x, y: y, fill: c, 'font-size': z, 'text-anchor': a || 'middle', 'font-weight': w || 400 }, s); };
    var num = function (x, y, s, c, a) { var e = txt(x, y, s, c, 10.2, a); e.setAttribute('font-family', 'No'); return e; };
    var path = function (g, p, c, w, x) { return el(g, 'path', Object.assign({ d: 'M' + p.map(function (v) { return v[0].toFixed(1) + ' ' + v[1].toFixed(1); }).join('L'), fill: 'none', stroke: c, 'stroke-width': w, 'stroke-linejoin': 'miter' }, x)); };
    // 管: 白い縁、紺の中、区切り
    var tube = function (a, b, y, cells) { if (b - a < 1) return; el(gM, 'rect', { x: a, y: y - 3.1, width: b - a, height: 6.2, fill: C.line }); cells.forEach(function (q) { if (q[1] - q[0] > 1.4) el(gM, 'rect', { x: q[0] + .6, y: y - 1.7, width: q[1] - q[0] - 1.2, height: 3.4, fill: q[2] || C.core }); }); };
    var no = function (x, y, t) { var w = String(t.late || '').length * 6.4; num(x - (w ? w / 2 + 1 : 0), y + 4, t.no, C.no); };
    var late = function (x, y, t) { if (t.late) num(x, y + 4, String(t.late), C.late, 'end'); };
    o.tiers.forEach(function (q) {
      var A = L.slice(q[0], q[1] + 1), Y = q[2], fy = function (r) { return Y + r * P; }, x0 = q[3], x1 = W - q[4], n = A.length - 1;
      var zone = function (s) { if (s.halt) return { l: 0, b: 0, r: 0, w: 0 }; var k = Object.keys(s.ap || {}), l = k.some(function (r) { return +r <= 5.5; }) ? AW + 9 : 0, r = k.some(function (z) { return +z > 5.5; }) ? AW + 9 : 0, b = s.win ? 44 : PW; return { l: l, b: b, r: r, w: l + b + r }; };
      var wd = function (s) { return s.halt ? HW : (s.w - s.pf[1] + s.pf[0]) * U + zone(s).w; }, sum = A.reduce(function (a, s) { return a + wd(s); }, 0), km = A[n].km - A[0].km, base = 13, per = (x1 - x0 - sum - base * n) / km, x = x0, X = [];
      if (per < 0) throw new Error('段に入らない ' + A[0].n + ' ' + Math.round(per * km));
      A.forEach(function (s, j) { var b = x, z = zone(s), a1 = b + s.pf[0] * U, f = function (v) { return s.halt ? b + HW / 2 : v <= s.pf[0] ? b + v * U : v >= s.pf[1] ? a1 + z.w + (v - s.pf[1]) * U : a1 + z.l; }; f.l = b; f.r = b + wd(s); f.z = z; f.bay = a1 + z.l; f.c = s.halt ? b + HW / 2 : a1 + z.l + z.b / 2; X.push(f); x = f.r; if (j < n) x += base + per * (A[j + 1].km - s.km); });
      // 駅間の管。分岐の無い駅は通り抜け。約 600 m ごとに区切る(区切りの位置は推測)
      var run = function (a, b, r, key, d, y) { var m = Math.max(1, Math.min(Math.round(d / .6), Math.floor((b - a) / 13))), c = []; for (var i = 0; i < m; i++) { var k = key + ':' + i, z = [a + (b - a) * i / m, a + (b - a) * (i + 1) / m]; c.push(z.concat(at[k] ? C.red : rt[k] ? C.green : 0)); geo[k] = [z[0], z[1], y, q[2] + r]; } tube(a, b, y, c); };
      var last = null; A.forEach(function (s, j) { if (s.halt) return; if (last !== null) { var p = A[last]; Object.keys(s.lv).forEach(function (r) { if (p.lv[r] !== undefined && (p.gone || '').indexOf(r) < 0) run(X[last].r, X[j].l, r, p.n + '>' + r, s.km - p.km, fy(s.lv[r])); }); } last = j; });
      Object.keys(A[0].lv).forEach(function (r) { if (x0 > 0 && !(q[5] || '').includes(r)) run(0, X[0].l, r, '<' + A[0].n + '>' + r, x0 / 40 * .6, fy(A[0].lv[r])); });
      Object.keys(A[n].lv).forEach(function (r) { if (q[4] > 0 && (A[n].gone || '').indexOf(r) < 0) run(X[n].r, W, r, A[n].n + '>' + r, q[4] / 40 * .6, fy(A[n].lv[r])); });
      A.forEach(function (s, j) {
        var f = X[j], z = f.z;
        // ホーム
        s.pl.forEach(function (r) { el(gB, 'rect', { x: f.c - 6.5 + (s.halt ? (HW / 2 + 9) : 0), y: fy(r) - 2.4, width: 13, height: 4.8, fill: C.line }); });
        if (s.halt) {
          s.lanes.split('').forEach(function (r) { var y = fy(s.lv[r]) - 25, t = at[s.n + '=' + r], x = f.c - HW / 2; el(gB, 'rect', { x: x, y: y, width: HW, height: BH, fill: 'none', stroke: C.halt, 'stroke-width': 1.3 }); (hz[q[2] + r] = hz[q[2] + r] || []).push([x, y]); if (t) { no(f.c, y + 5.5, t); late(x + HW - 3, y + 5.5, t); } txt(f.c, fy(s.lv[r]) - 5.6, s.n, C.txt, 8.4); }); return;
        }
        var E = s.edges.map(function (e) { return { e: e, key: s.n + '/' + e.k, p: e.pts.map(function (v) { return [f(v[0]), fy(v[1])]; }) }; });
        E.forEach(function (d) {
          var e = d.e, on = rt[d.key], oc = at[d.key]; if (e.trk !== undefined) return;
          if (e.main) { tube(d.p[0][0], d.p[1][0], d.p[0][1], [[d.p[0][0], d.p[1][0], oc ? C.red : on ? C.green : 0]]); return; }
          if (e.over) return; path(on ? gM : gL, d.p, oc ? C.red2 : on ? C.green2 : C.line, 3.2);
          if (e.box !== undefined) { var bx = d.p[0][0] + 6, y = d.p[0][1]; win(bx, y, d.p[1][0] - bx, ''); if (e.box) txt(bx + 1, y - 9, e.box, C.txt, 9, 'start'); }
          else for (var i = 1; i < d.p.length; i++) { var a = d.p[i - 1], b = d.p[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len > 26) { var mx = a[0] + (b[0] - a[0]) * .4, my = a[1] + (b[1] - a[1]) * .4, dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len; path(gM, [[mx - dx * .8, my - dy * .8], [mx + dx * .8, my + dy * .8]], C.bg, 4); } }
        });
        // 立体の交差
        E.filter(function (d) { return d.e.over; }).forEach(function (d) {
          var on = rt[d.key]; path(gO, d.p, on ? C.green2 : C.line, 3.6);
          for (var i = 1; i < d.p.length; i++) { var a = d.p[i - 1], b = d.p[i]; if (Math.abs(a[0] - b[0]) > .5) continue; var y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), hit = Object.keys(s.lv).map(function (r) { return fy(s.lv[r]); }).concat(E.filter(function (z) { return !z.e.over && z.p[0][1] === z.p[1][1] && z.p[0][0] < a[0] - 2 && z.p[1][0] > a[0] + 2; }).map(function (z) { return z.p[0][1]; })).filter(function (y) { return y > y0 + 6 && y < y1 - 3; }).sort(function (a, b) { return a - b; }); if (!hit.length) continue;
            var t = Math.max(hit[0] - 11, y0 + 3), u = Math.min(hit[hit.length - 1] + 11, y1 - 2), g = gO.lastChild; hit.forEach(function (y) { gO.insertBefore(el(null, 'rect', { x: a[0] - 5, y: y - 4, width: 10, height: 8, fill: C.bg }), g); });
            [-1, 1].forEach(function (m) { path(gO, [[a[0] + m * 8, t - 3.5], [a[0] + m * 4.8, t], [a[0] + m * 4.8, u], [a[0] + m * 8, u + 3.5]], C.line, 1.2); }); }
        });
        s.stub.forEach(function (k) { var v = s.nodes[k]; path(gB, [[f(v[0]), fy(v[1]) - 5], [f(v[0]), fy(v[1]) + 5]], C.line, 1.8); });
        s.tun.forEach(function (k) { var v = s.nodes[k], x = f(v[0]) - 1.5, y = fy(v[1]); path(gB, [[x + 4, y - 8], [x, y - 4], [x, y + 4], [x + 4, y + 8]], C.line, 1.4); });
        s.tag.forEach(function (t) { txt(f(t[1]) + (t[1] > s.pf[0] && t[1] < s.pf[1] ? z.b / 2 : 0), fy(t[2]) + 3.4, t[0], C.txt, 9.5, t[3]); });
        // 番線の枠と、手前の窓
        E.filter(function (d) { return d.e.trk !== undefined; }).forEach(function (d) {
          var e = d.e, y = fy(e.row), a = d.p[0][0], x = f.bay, main = Object.keys(s.lv).some(function (r) { return s.lv[r] === e.row; }), t = at[d.key], on = rt[d.key], col = t ? C.red : on ? C.green : 0, l0 = f.bay - z.l, r0 = f.bay + z.b + z.r, ap = (s.ap || {})[e.row], left = e.row <= 5.5;
          var link = function (p, q) { if (q - p < 1) return; if (main) tube(p, q, y, [[p, q, col]]); else path(gL, [[p, y], [q, y]], t ? C.red2 : col ? C.green2 : C.line, 3.2); };
          if (s.win) { win(x, y, 40, e.trk); link(x + 40, r0); return; }
          var L0 = l0, R0 = r0; if (ap !== undefined) { var wx = left ? l0 + 2 : r0 - AW - 2, wt = at[s.n + '/窓' + e.row]; win(wx, y, AW, ap, wt); if (left) { link(l0, wx); L0 = wx + AW; } else { link(wx + AW, r0); R0 = wx; } }
          x += (PW - PB) / 2; link(L0, x); if (s.stub.indexOf(e.b) < 0) link(x + PB, R0);
          el(gB, 'rect', { x: x + .7, y: y - BH / 2, width: PB - 1.4, height: BH, fill: C.bg, stroke: C.line, 'stroke-width': 1.3 }); el(gB, 'rect', { x: x + 1.3, y: y - BH / 2 + .6, width: 11.2, height: BH - 1.2, fill: C.core }); path(gB, [[x + 12.8, y - BH / 2], [x + 12.8, y + BH / 2]], C.line, 1.1);
          if (e.trk) txt(x + 7, y + 3.8, e.trk, C.txt, e.trk.length > 1 ? 8.6 : 10.5); if (t) { no(x + 34.5, y, t); late(x + PB - 3, y, t); }
        });
        if (s.n) txt(Math.max(f.c, s.n.length * 7 + 3), Y - 12, s.n, C.txt, 13.5, 'middle', 700);
      });
      function win(x, y, w, l, t) { el(gB, 'rect', { x: x, y: y - BH / 2, width: w, height: BH, fill: C.bg, stroke: C.line, 'stroke-width': 1.2 }); el(gB, 'rect', { x: x + w - 18, y: y + BH / 2, width: 18, height: 5.6, fill: C.bg, stroke: C.line, 'stroke-width': 1.1 }); if (l) txt(x, y - BH / 2 - (/貨/.test(l) ? 2 : 1.2), l, C.txt, /貨/.test(l) ? 7 : 7.4, 'start').setAttribute('font-family', 'No'); if (t) { num(x + w / 2, y + 4, t.no, C.no); if (t.late) txt(x + w - 9, y + BH / 2 + 5.3, String(t.late), C.late, 7); } }
    });
    // 駅間の列車。線の上。黄色い枠にかかる時は、その枠の上に積む
    st.t.forEach(function (t) {
      if (t.k || t.halt) return; var g = geo[t.g + '>' + t.r + ':' + t.c]; if (!g) throw new Error('無い区切り ' + t.g + t.r + t.c);
      var w = HW, x = Math.min(Math.max((g[0] + g[1]) / 2 - w / 2, 2), W - w - 2), y = g[2] - 17, near = (hz[g[3]] || []).filter(function (h) { return Math.abs(h[0] - x) < w + 4; }).sort(function (a, b) { return Math.abs(a[0] - x) - Math.abs(b[0] - x); })[0]; if (near) { x = near[0] + (t.up ? 2 : -2); y = near[1] - BH - .8; }
      path(gB, t.up ? [[x + 4, y], [x + w, y], [x + w, y + BH], [x, y + BH], [x + 4, y]] : [[x, y], [x + w - 4, y], [x + w, y + BH], [x, y + BH], [x, y]], C.box, 1.4); no(x + w / 2, y + 5.5, t); late(x + w - 5, y + 5.5, t);
    });
    txt(12, H - 6, o.name, C.txt, 16, 'start', 700); txt(W - 14, H - 9, st.clock, C.txt, 24, 'end', 700); return svg;
  };
})(window);
