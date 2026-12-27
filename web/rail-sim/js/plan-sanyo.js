/* 山陽新幹線(新大阪—岡山)の基本ダイヤ。種別と停車駅は実際の決まり、1 時間の本数は実際と近い数に合わせた。
 * 時刻・列車番号・番線の使い方は、速い列車から順に線を引き、遅い列車を待避させて作った推測の値(実際の時刻表は写していない)。
 * 駅の番号: 0 新大阪 1 新神戸 2 西明石 3 姫路 4 相生 5 岡山 */
(function (root) {
  'use strict';
  var node = typeof module === 'object' && module.exports, track = node ? require('./track.js') : root.RS.buildTrack, Z = 1 / 3.6, ALL = [0, 1, 2, 3, 4, 5];
  // c: 線を引く順。len: 16 両=404m、8 両=204m。v: 最高速度
  var KIND = {
    'のぞみ': { ty: 'のぞみ', stop: [0, 1, 5], no: 0, c: 0, len: 404, v: 300 }, 'のぞみ姫路': { ty: 'のぞみ', stop: [0, 1, 3, 5], no: 100, c: 0, len: 404, v: 300 },
    'みずほ': { ty: 'みずほ', stop: [0, 1, 5], no: 600, c: 0, len: 204, v: 300 }, 'さくら': { ty: 'さくら', stop: [0, 1, 3, 5], no: 540, c: 1, len: 204, v: 300 },
    'ひかり': { ty: 'ひかり', stop: [0, 1, 2, 3, 4, 5], no: 500, c: 2, len: 404, v: 300 }, 'こだま': { ty: 'こだま', stop: ALL, no: 830, c: 3, len: 204, v: 285 }, '回送': { ty: '回送', stop: [0, 5], no: 9800, c: 4, len: 404, v: 270 }
  };
  Object.keys(KIND).forEach(function (k) { KIND[k].a = 0.72; });
  /* 番線の候補(先のものから使う) */
  function tracks(K, s, dir, role) {
    var R = dir === 'R', st = KIND[K].stop.indexOf(s) >= 0 || role === 'stop';
    if (s === 0) return R ? (role === 'org' ? ['20', '21', '23'] : ['22', '21', '23']) : role === 'end' ? ['25', '24', '27', '26'] : ['26', '27', '25', '24'];
    if (s === 1) return [R ? '1' : '2']; if (s === 5) return R ? (role === 'end' ? ['21', '22'] : ['22', '21']) : role === 'org' ? ['24', '23'] : ['23', '24'];
    if (!st) return [R ? '下本' : '上本']; return s === 3 ? (R ? ['12', '13'] : ['11']) : [R ? '11' : '12'];
  }
  function trackOf(K, s, dir) { return tracks(K, s, dir)[0]; }
  function runner(L) {
    var g = L.g || (L.g = track(L)), memo = {}, home = {}, start = {}, gaps = {}, E = g.edges, F = L.perf;
    Object.keys(g.routes).forEach(function (k) { var r = g.routes[k], sg = g.signals[r.sig], e = g.exits[r.exit]; if (r.kind === 'home' && e.edge) home[sg.node + '>' + e.id] = r.edges; if (r.kind === 'start') start[g.nodes[sg.node][r.dir === 'R' ? 'L' : 'R'][0] + '>' + e.id] = r.edges; });
    L.edges.forEach(function (e) { if (e[6].gap !== undefined) (gaps[e[6].gap + e[6].ln] = gaps[e[6].gap + e[6].ln] || []).push(e[0]); });
    /* 駅 s の番線 k から、次の駅の番線 k2 まで。s0・s1: 発車・停車か */
    return function (s, k, dir, k2, s0, s1, K, sl) {
      var key = [s, k, dir, k2, s0, s1, K, sl].join(); if (memo[key]) return memo[key]; var P = KIND[K], R = dir === 'R', n = s + (R ? 1 : -1), id = function (i) { return L.stations[i].id; };
      var a = start[id(s) + k + '>' + id(s) + dir + (R ? 'r' : 'l')], b = home[id(n) + dir + (R ? 'l' : 'r') + '>' + id(n) + k2], G = gaps[(R ? s : n) + dir].slice(); if (!a || !b) throw new Error('進路なし ' + key); if (!R) G.reverse();
      var c = a.concat(G, b), st = 25, lim = [Math.min(E[id(s) + k].v, P.v) * Z]; c.forEach(function (e, i) { e = E[e]; var v = Math.min(e.v, P.v) * Z, t = Math.max(1, Math.round((e.len - (i === c.length - 1 ? 20 : 0)) / st)); for (; t--;) lim.push(v); });
      var m = Math.round(P.len / st), low = lim.map(function (v, i) { for (var j = Math.max(0, i - m); j < i; j++) v = Math.min(v, lim[j]); return v; }), v = [s0 ? 0 : low[0]], N = low.length, t = 0, i;
      for (i = 1; i <= N; i++) v[i] = Math.min(low[Math.min(i, N - 1)], Math.sqrt(v[i - 1] * v[i - 1] + 2 * st * Math.max(0.01, P.a * Math.min(1, F.vb / Math.max(v[i - 1], 1)) - F.r0 - F.r2 * v[i - 1] * v[i - 1])));
      if (s1) v[N] = 0; for (i = N - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * st * F.b * 0.86)); for (i = 1; i <= N; i++) t += 2 * st / Math.max(v[i] + v[i - 1], 1);
      return memo[key] = Math.round((t * (sl || 1.04) + (s0 ? 8 : 0) + (s1 ? 6 : 0)) / 5) * 5;
    };
  }
  var HW = 170, SL = 1.05, dwell = function (s) { return { 0: 150, 5: 80 }[s] || 60; };
  function build(L, tweak) {
    build.fail = []; var run = L.runs || (L.runs = runner(L)), trips = [], use = {}, seg = {}, seq = {};
    function free(s, k, x, y, gap) { return !(use[s + '/' + k] || []).some(function (q) { return x < q[1] + gap && q[0] < y + gap; }); }
    function hold(s, k, x, y) { var q = [x, y]; (use[s + '/' + k] = use[s + '/' + k] || []).push(q); return q; }
    /* 1 本を引く。o: from(入る境)・exit(出る境)・end(着いた後)・ori・dest */
    function place(K, dir, a, b, t00, o) {
      var P = KIND[K], d = dir === 'R' ? 1 : -1, stn = [], i; o = o || {}; for (i = a; i !== b + d; i += d) stn.push(i);
      function attempt(t0) {
        var held = {}, n, cost = 0; for (n = 0; n < 40; n++) {
          var st = [], bad = null, j, t = t0;
          for (j = 0; j < stn.length && !bad; j++) {
            var s = stn[j], first = !j, lastS = j === stn.length - 1, stop = P.stop.indexOf(s) >= 0 || first || lastS, pv = st[j - 1], role = first && !o.from ? 'org' : lastS && !o.exit ? 'end' : '', c = tracks(K, s, dir, role), q = null;
            for (i = 0; i < c.length && !q; i++) {
              var k = c[i], arr = first ? t - (o.from ? dwell(s) : 480) : pv.dep + run(pv.s, pv.k, dir, k, pv.stop, stop, K, SL), dep = first ? t : lastS && !o.exit ? arr + 260 : stop ? arr + dwell(s) : arr; if (held[s]) dep = Math.max(dep, held[s]);
              if (!stop || free(s, k, arr, dep, 100)) q = { s: s, k: k, arr: arr, dep: dep, stop: stop };
            }
            if (!q) { bad = { at: j - 1, until: 0 }; break; } st.push(q);
            if (j + 1 < stn.length) {
              var nx = stn[j + 1], ps = P.stop.indexOf(nx) >= 0 || j + 1 === stn.length - 1, ar = q.dep + run(s, q.k, dir, tracks(K, nx, dir, j + 1 === stn.length - 1 && !o.exit ? 'end' : '')[0], stop, ps, K, SL);
              var h = (seg[Math.min(s, nx) + dir] || []).filter(function (z) { return Math.abs(z.dep - q.dep) < HW || Math.abs(z.arr - ar) < HW || (z.dep - q.dep) * (z.arr - ar) < 0; }).sort(function (x, y) { return x.dep - y.dep; })[0];
              if (h) bad = { at: j, h: h };
            }
          }
          if (!bad) { st.forEach(function (q) { if (held[q.s]) cost += (q.dep - q.arr - 60) * 0.6; }); return { st: st, cost: cost }; }
          // 手前で一番近い、待避できる停車駅で、その列車が通ってから出る
          var w = -1, until = 0; for (i = bad.at; i > 0; i--) { s = stn[i]; if (P.stop.indexOf(s) < 0) continue; var z = bad.h && bad.h.trip.steps.filter(function (x) { return x.s === s; })[0]; until = z ? z.dep + HW : (st[i] ? st[i].dep : 0) + 30; if (s === 1 && st[i] && until - st[i].arr > 170) continue; if (held[s] && until <= held[s]) until = held[s] + 20; if (st[i] && until - st[i].arr > 900) continue; w = i; break; }
          if (w < 0) return null; for (i in held) if (stn.indexOf(+i) > w) delete held[i]; held[stn[w]] = until;
        }
        return null;
      }
      var best = null, m, sh; for (m = 0; m <= (o.slack || (P.c > 1 ? 1080 : 600)); m += 30) for (sh = m ? -1 : 1; sh <= 1; sh += 2) { if (best && m * 0.35 >= best.cost) continue; var c = attempt(t00 + sh * m); if (c) { c.cost += m * 0.35; if (!best || c.cost < best.cost) best = c; } }
      if (!best) { build.fail.push([K, dir, (t00 / 3600).toFixed(2)]); return null; }
      var y = P.ty + dir, n0; seq[y] = (seq[y] || 0) + 1; n0 = KIND[P.ty].no + seq[y] * 2 - (dir === 'R' ? 1 : 0); var S = L.stations, p = { no: n0 + 'A', type: P.ty, svc: K, dir: dir, state: 'plan', len: P.len, v: P.v, a: P.a, steps: [], next: null, prev: null, ori: o.ori || S[a].name, dest: o.dest || S[b].name };
      best.st.forEach(function (q) { p.steps.push({ s: q.s, k: q.k, ln: dir, arr: q.arr, dep: q.dep, ord: q.dep, stop: q.stop, slow: q.stop && q.dep - q.arr > 150 && q.s > 0 }); }); p.steps.forEach(function (q) { q.occ = hold(q.s, q.k, q.arr, q.dep); });
      for (i = 0; i + 1 < p.steps.length; i++) { var u = p.steps[i], v = p.steps[i + 1], ky = Math.min(u.s, v.s) + dir; (seg[ky] = seg[ky] || []).push({ dep: u.dep, arr: v.arr, trip: p }); }
      p.t = o.from ? p.steps[0].arr - (a ? 105 : 120) : p.steps[0].dep; if (o.from) p.from = o.from; else p.steps[0].arr = p.steps[0].dep; if (o.exit) p.steps.push({ x: o.exit, t: last(p).dep + 100 }); trips.push(p); return p;
    }
    // 向きと種別ごとの、始めの駅・終わりの駅と行き先
    var C = {
      nR: ['のぞみ', 'R', 0, 5, { from: '01.XR', exit: '06.XR', ori: '東京', dest: '博多' }], nL: ['のぞみ', 'L', 5, 0, { from: '06.XL', exit: '01.XL', ori: '博多', dest: '東京' }], hR: ['のぞみ姫路', 'R', 0, 5, { from: '01.XR', exit: '06.XR', ori: '東京', dest: '広島' }], hL: ['のぞみ姫路', 'L', 5, 0, { from: '06.XL', exit: '01.XL', ori: '広島', dest: '東京' }],
      mR: ['みずほ', 'R', 0, 5, { exit: '06.XR', dest: '鹿児島中央' }], mL: ['みずほ', 'L', 5, 0, { from: '06.XL', ori: '鹿児島中央' }], sR: ['さくら', 'R', 0, 5, { exit: '06.XR', dest: '鹿児島中央' }], sL: ['さくら', 'L', 5, 0, { from: '06.XL', ori: '鹿児島中央' }],
      iR: ['ひかり', 'R', 0, 5, { from: '01.XR', ori: '東京' }], iL: ['ひかり', 'L', 5, 0, { exit: '01.XL', dest: '東京' }], kR: ['こだま', 'R', 0, 5, { exit: '06.XR', dest: '博多' }], kL: ['こだま', 'L', 5, 0, { from: '06.XL', ori: '博多' }]
    };
    var Q = build.BANDS; if (tweak) Q = tweak(Q) || Q; var jobs = [];
    Q.forEach(function (q) { for (var h = q[0]; h < q[1]; h++) q[2].forEach(function (z) { if (z[2] && h % z[2] !== (z[3] || 0)) return; jobs.push([z[0], h * 3600 + z[1] * 60]); }); });
    [0, 1, 2, 3].forEach(function (c) { jobs.forEach(function (j) { var q = C[j[0]]; if (KIND[q[0]].c === c) place(q[0], q[1], q[2], q[3], j[1], q[4]); }); });
    osaka(); trips.slice().forEach(okayama); trips.sort(function (a, b) { return a.t - b.t; }); return trips;

    /* 新大阪の折返し: 着いた番線 › 引上線 › 出る番線。相手の無い列車は京都方の車両基地へ/から */
    function osaka() {
      var A = trips.filter(function (p) { return p.dir === 'L' && last(p).s === 0 && !p.steps[p.steps.length - 1].x; }).sort(function (a, b) { return last(a).arr - last(b).arr; }), D = trips.filter(function (p) { return p.dir === 'R' && !p.from && p.steps[0].s === 0; }).sort(function (a, b) { return a.steps[0].dep - b.steps[0].dep; });
      A.forEach(function (a) {
        var l = last(a), t = l.arr + 200, ok = { '20': 1, '21': 1, '22': 1, '23': 1, '24': 2, '25': 2, '26': 3, '27': 3 };
        var d = D.filter(function (q) { return !q.prev && q.len === a.len && q.steps[0].dep - l.arr > 1080 && q.steps[0].dep - l.arr < 7200; })[0], y = null; if (d) y = ['1', '2', '3', '4'].filter(function (n) { return (l.k === '24' ? /[23]/ : l.k === '25' ? /[234]/ : /[34]/).test(n) && n !== '4' && free('引', n, t, d.steps[0].dep - 360, 120); })[0];
        if (!d || !y || !ok[l.k]) { a.steps.push({ x: '01.XL', t: l.dep + 60 }); return; }
        var f = d.steps[0], out = f.dep - 470; hold('引', y, t, f.dep - 360); l.dep = l.ord = l.arr + 60; var Y = '01.引' + y, B = function (no, dir) { return { no: '入' + no, type: '入換', dir: dir, state: 'plan', len: a.len, v: 45, a: a.a, next: null, prev: null }; };
        var p1 = Object.assign(B(a.no, 'R'), { ori: '新大阪', dest: '引上線', t: t, steps: [{ s: 0, k: l.k, arr: l.arr, dep: t, ord: t, stop: true }, { y: Y, arr: t + 90, dep: t + 90 }] }), p2 = Object.assign(B(d.no, 'L'), { ori: '引上線', dest: '新大阪', t: out, steps: [{ y: Y, arr: t + 90, dep: out }, { s: 0, k: f.k, arr: out + 95, dep: out + 95, ord: out + 95, stop: true }] });
        a.next = p1; p1.prev = a; p1.next = p2; p2.prev = p1; p2.next = d; d.prev = p2; trips.push(p1, p2);
      });
      D.forEach(function (d) { if (d.prev) return; var f = d.steps[0]; d.from = '01.XR'; f.arr = f.dep - 300; d.t = f.arr - 120; });
    }
    /* 岡山どまり・始発は岡山支所へ/から */
    function okayama(p) {
      var f = p.steps[0], l = last(p), q, B = function (no, dir) { return { no: '入' + no, type: '入換', dir: dir, state: 'plan', len: p.len, v: 45, a: p.a, next: null, prev: null }; };
      if (p.dir === 'L' && f.s === 5 && !p.from) { q = Object.assign(B(p.no, 'L'), { from: '06.E2', t: f.dep - 560, ori: '岡山支所', dest: '岡山', next: p, steps: [{ s: 5, k: f.k, arr: f.dep - 400, dep: f.dep - 400, ord: f.dep - 400, stop: true }] }); p.prev = q; trips.push(q); }
      if (p.dir === 'R' && l.s === 5 && !p.steps[p.steps.length - 1].x) { q = Object.assign(B(p.no, 'R'), { ori: '岡山', dest: '岡山支所', t: l.arr + 180, prev: p, steps: [{ s: 5, k: l.k, arr: l.arr, dep: l.arr + 180, ord: l.arr + 180, stop: true }, { x: '06.E1', t: l.arr + 300 }] }); p.next = q; trips.push(q); }
    }
  }
  function last(p) { var q = p.steps[p.steps.length - 1]; return q.x ? p.steps[p.steps.length - 2] : q; }
  build.fit = function (p, K) { var P = KIND[K]; p.len = P.len; p.v = P.v; p.a = P.a; p.svc = K; };
  build.simple = function (L, K, dir, from, to, dep) {
    var run = L.runs || (L.runs = runner(L)), out = [], t = dep, d = dir === 'R' ? 1 : -1, pv = null;
    for (var s = from; ; s += d) { var stop = s === from || s === to || KIND[K].stop.indexOf(s) >= 0, k = tracks(K, s, dir, stop ? 'stop' : '')[0]; if (pv) t += run(pv.s, pv.k, dir, k, pv.stop, stop, K, SL); var a = t; if (stop && pv) t += dwell(s); pv = { s: s, k: k, ln: dir, arr: a, dep: t, stop: stop, ord: t }; out.push(pv); if (s === to) break; }
    return out;
  };
  // [始め, 終わり, [型, 分(始めの駅の発車), 何時間おき, 余り]…]
  build.BANDS = [
    [6, 9, [['nR', 0], ['hR', 13], ['nR', 25], ['nR', 38], ['mR', 5, 2], ['sR', 19], ['iR', 46], ['kR', 30], ['nL', 2], ['nL', 14], ['hL', 27], ['nL', 40], ['mL', 8, 2, 1], ['sL', 33], ['iL', 20], ['kL', 48]]],
    [9, 17, [['nR', 4], ['hR', 20], ['nR', 34], ['nR', 50, 2], ['sR', 12], ['mR', 41, 3], ['iR', 26], ['kR', 45], ['nL', 6], ['hL', 22], ['nL', 38], ['nL', 52, 2], ['sL', 14], ['mL', 45, 3, 1], ['iL', 30], ['kL', 58]]],
    [17, 21, [['nR', 3], ['nR', 15], ['hR', 28], ['nR', 41], ['mR', 9, 2, 1], ['sR', 22], ['iR', 52], ['kR', 35], ['nL', 4], ['nL', 17], ['hL', 31], ['nL', 45], ['mL', 11, 2], ['sL', 24], ['iL', 38], ['kL', 56]]],
    [21, 22, [['nR', 5], ['nR', 25], ['sR', 14], ['kR', 40], ['nL', 6], ['nL', 24], ['sL', 14], ['kL', 36]]],
    [22, 23, [['nR', 8], ['kR', 24], ['mL', 5], ['kL', 14]]]
  ];
  build.fail = []; build.KIND = KIND; build.runner = runner; build.trackOf = trackOf;
  if (node) module.exports = build; else root.RS.planSanyo = build;
})(typeof window !== 'undefined' ? window : globalThis);
