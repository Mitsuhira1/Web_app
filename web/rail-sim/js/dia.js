/* 実績ダイヤ。計画線と実績線、列車を選んで運転整理のメニューを出す */
(function (root) {
  'use strict';
  var RS = root.RS, D = RS.draw, PX = 11.4, TOP = 24, LEFT = 74;
  RS.Dia = function (host, w, act) {
    var self = this, S = w.L.stations, head = D.html(host, 'div', 'tt'), wrap = D.html(host, 'div', 'dia'), cv = D.html(wrap, 'canvas'), c = cv.getContext('2d'), W = 0, H = 0, off = null, ys = [], lines = [], hot = null, drag = null;
    D.html(head, 'span', '', w.opt.look ? '計画ダイヤ' : '実績ダイヤ'); var back = D.html(head, 'button', 'now', '現在時刻へ'); back.onclick = function () { act.click(); off = null; self.render(); };
    function t0() { return off === null ? w.il.now - 25 * 60 : off; }
    var gx = function (t) { return LEFT + (t - t0()) / 60 * PX; };
    this.show = function () {
      var r = wrap, k = (window.devicePixelRatio || 1) * act.scale(); W = r.clientWidth; H = r.clientHeight; cv.width = Math.round(W * k); cv.height = Math.round(H * k); cv.style.width = W + 'px'; cv.style.height = H + 'px'; c.setTransform(k, 0, 0, k, 0, 0);
      var a = TOP + 12, b = H - 14, mn = 20, d = [], free, tot = 32.3, i; for (i = 0; i < 15; i++) d.push(S[i + 1].km - S[i].km); free = b - a; var fix = {}; for (;;) { var used = 0, km = 0, ch = false; d.forEach(function (q, j) { if (fix[j]) used += mn; else km += q; }); var per = (free - used) / km; d.forEach(function (q, j) { if (!fix[j] && q * per < mn) { fix[j] = 1; ch = true; } }); if (!ch) { ys = [a]; d.forEach(function (q, j) { ys.push(ys[j] + (fix[j] ? mn : q * per)); }); break; } }
      this.render();
    };
    function pts(p, act2) { // 計画 or 実績の折れ線 [t, 駅]
      var o = []; p.steps.forEach(function (q) { if (q.s === undefined) return; if (!act2) { o.push([q.arr, q.s], [q.dep, q.s]); return; } if (q.aa) o.push([q.aa, q.s]); if (q.ad) o.push([q.ad, q.s]); }); return o;
    }
    function line(o, col, wd, dash) { c.beginPath(); o.forEach(function (q, i) { c[i ? 'lineTo' : 'moveTo'](gx(q[0]), q[2] === undefined ? ys[q[1]] : q[2]); }); c.strokeStyle = col; c.lineWidth = wd; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]); }
    this.render = function () {
      if (!W) return; var now = w.il.now, a = t0(), b = a + (W - LEFT) / PX * 60, m, sel = RS.sel; back.hidden = off === null; lines = [];
      c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.save(); c.beginPath(); c.rect(LEFT, 0, W - LEFT, H); c.clip(); c.textAlign = 'center';
      for (m = Math.ceil(a / 120) * 120; m <= b; m += 120) { var big = m % 600 === 0; c.fillStyle = big ? '#a9afbb' : '#e3e5ea'; c.fillRect(gx(m) - 0.5, TOP, 1, H - TOP); if (big && gx(m) > LEFT + 18 && gx(m) < W - 24) { c.fillStyle = '#1d2430'; c.font = '12px U'; c.fillText(D.hm(m), gx(m), 16); } }
      S.forEach(function (s, i) { c.fillStyle = s.inter ? '#5d6678' : '#c3c8d1'; c.fillRect(LEFT, ys[i] - 0.5, W, 1); });
      w.trips.forEach(function (p) {
        if (p.type === '入換') return; var z = pts(p); if (!z.length || z[z.length - 1][0] < a - 3600 || z[0][0] > b) return; var on = p.no === sel, f = D.fast(p), col = f ? '#c0392b' : p.type === '回送' ? '#8b8f99' : '#33415f';
        if (p.state === 'cancel') { line(z, '#b5bac4', 1, [3, 4]); return; }
        line(z, col, on ? 3 : f ? 1.4 : 1); lines.push({ p: p, z: z });
        var y = pts(p, true); if (y.length && !w.opt.look) { var t = p.train; if (t && t.trip === p && p.state === 'run') { var pos = where(t, p); if (pos !== null) y.push([now, 0, pos]); } if (y.length > 1) line(y, '#f01818', on ? 3.4 : 1.7); lines.push({ p: p, z: y }); }
      });
      // 列車番号
      var box = [], sz = []; lines.forEach(function (l) { if (l.p.no === sel) sz.push(l.z); }); c.font = '11.5px U'; w.trips.forEach(function (p) {
        if (p.type === '入換' || p.state === 'cancel') return; var z = pts(p), done = 0; if (!z.length || z[z.length - 1][0] < a || z[0][0] > b) return;
        for (var mg = 38; mg >= 26 && !done; mg -= 12) for (var i = 1; i < z.length - 1; i += 2) { var q = z[i], r = z[i + 1], x = (gx(q[0]) + gx(r[0])) / 2, y = (ys[q[1]] + ys[r[1]]) / 2; if (x < LEFT + 18 || x > W - 18 || Math.abs(x - gx(now)) < 17 || Math.abs(ys[q[1]] - ys[r[1]]) < mg || (done && x - done < 330)) continue; // 番号の置き場所。走った下り列車は、遅れた実績線が上側に来るので計画線の下側へ
          var an = Math.atan2(ys[r[1]] - ys[q[1]], gx(r[0]) - gx(q[0])), dn = p.dir === 'R' && q[0] < now && p.train, up = dn ? 9 : p.no === sel ? -9 : -8, cx = x - Math.sin(an) * up, cy = y + Math.cos(an) * up;
          if (box.some(function (k) { return hit(k, [cx, cy, an]); }) || (p.no !== sel && sz.some(function (l) { return cross(l, cx, cy, an); }))) continue; box.push([cx, cy, an]); done = x;
          c.save(); c.translate(cx, cy); c.rotate(an); c.lineWidth = 3; c.strokeStyle = '#fff'; c.strokeText(p.no, 0, 4); c.fillStyle = D.fast(p) ? '#c0392b' : p.type === '回送' ? '#6b6f79' : '#33415f'; c.fillText(p.no, 0, 4); c.restore(); }
      });
      c.fillStyle = '#1565d8'; c.fillRect(gx(now) - 0.8, TOP, 1.6, H - TOP); c.restore();
      c.fillStyle = '#e9ebf0'; c.fillRect(0, 0, LEFT, H); c.fillStyle = '#1d2430'; c.textAlign = 'right'; S.forEach(function (s, i) { c.font = (s.inter ? '700 ' : '') + '12px U'; c.fillText(s.name, LEFT - 6, ys[i] + 4); });
    };
    // 傾いた番号(幅 32・高さ 13)どうしの重なり
    function hit(a, b) { var dx = b[0] - a[0], dy = b[1] - a[1], d = b[2] - a[2], e = Math.abs(Math.cos(d)), s = Math.abs(Math.sin(d)); return [a, b].every(function (k) { var u = Math.cos(k[2]), v = Math.sin(k[2]); return Math.abs(dx * u + dy * v) < 16 + 16 * e + 6.5 * s && Math.abs(dy * u - dx * v) < 6.5 + 16 * s + 6.5 * e; }); }
    // 選んだ列車の太い線に、ほかの列車の番号が掛かるか
    function cross(l, x, y, an) { return l.some(function (b, i) { if (!i) return false; var a = l[i - 1], x1 = gx(a[0]), y1 = a[2] || ys[a[1]], x2 = gx(b[0]), y2 = b[2] || ys[b[1]], L = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1); return [-14, 0, 14].some(function (m) { var u = x + Math.cos(an) * m, v = y + Math.sin(an) * m, f = L ? Math.max(0, Math.min(1, ((u - x1) * (x2 - x1) + (v - y1) * (y2 - y1)) / L)) : 0; return Math.hypot(u - x1 - f * (x2 - x1), v - y1 - f * (y2 - y1)) < 9; }); }); }
    function where(t, p) { var e = w.g.edges[t.head()], f = t.pos / e.len; if (t.dir === 'L') f = 1 - f; if (e.gap !== undefined) { f = e.f[0] + (e.f[1] - e.f[0]) * f; return ys[e.gap] + (ys[e.gap + 1] - ys[e.gap]) * f; } if (e.bound) return null; return ys[+e.id.slice(0, 2) - 1]; }
    function near(x, y) { var best = null, bd = 9; lines.forEach(function (l) { for (var i = 1; i < l.z.length; i++) { var a = l.z[i - 1], b = l.z[i], x1 = gx(a[0]), y1 = a[2] || ys[a[1]], x2 = gx(b[0]), y2 = b[2] || ys[b[1]], L = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1), u = L ? Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / L)) : 0, d = Math.hypot(x - x1 - u * (x2 - x1), y - y1 - u * (y2 - y1)); if (d < bd) { bd = d; best = l.p; } } }); return best; }
    function at(e) { var r = cv.getBoundingClientRect(), k = W / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; }
    function open(e) { var q = at(e), p = near(q[0], q[1]); if (!p) return; var i = 0, best = 0, bd = 1e9; for (; i < 16; i++) if (S[i].inter && w.stepOf(p, i) >= 0 && Math.abs(ys[i] - q[1]) < bd) { bd = Math.abs(ys[i] - q[1]); best = i; } act.menu(p, best, e); }
    cv.oncontextmenu = function (e) { e.preventDefault(); open(e); };
    cv.onpointerdown = function (e) { if (e.button) return; drag = { x: at(e)[0], t: t0(), m: false }; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = function (e) { var q = at(e); if (drag) { if (Math.abs(q[0] - drag.x) > 5) drag.m = true; if (drag.m) { off = Math.max(17000, Math.min(88000, drag.t - (q[0] - drag.x) / PX * 60)); self.render(); } return; } cv.style.cursor = near(q[0], q[1]) ? 'pointer' : 'default'; };
    cv.onpointerup = function (e) { var d = drag; drag = null; if (d && !d.m) open(e); };
    cv.onwheel = function (e) { e.preventDefault(); off = Math.max(17000, Math.min(88000, t0() + (e.deltaY || e.deltaX) * 2)); self.render(); };
  };
})(window);
