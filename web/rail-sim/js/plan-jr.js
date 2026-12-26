/* JR神戸線の基本ダイヤ。本数・停車駅・走る線・待避の駅は資料(REFERENCES.md)のとおり。
 * 秒単位の時刻と列車番号は公開されていないので、速い列車から順に線を引き、遅い列車を待避駅で待たせて作った推測の値。
 * 駅の番号は net-jr.js(0 大阪 … 39 姫路。2 は塚本の先の、宮原からの線が合流する所) */
(function (root) {
  'use strict';
  var node = typeof module === 'object' && module.exports, track = node ? require('./track.js') : root.RS.buildTrack, LAST = 39;
  var rng = function (a, b) { var o = []; for (; a <= b; a++) o.push(a); return o; }, W = rng(27, 39), ALL = rng(0, 39).filter(function (i) { return i !== 2; }), KS = [0, 3, 6, 8, 11, 12, 15, 16, 17, 18, 22, 24, 25].concat(W);
  // 種別ごと: 表示の種別・停車駅・番号・両数の長さ・最高速度・加速度・線(外=外側/列車線、内=内側/電車線)
  var KIND = {
    '新快速': { ty: '新快速', stop: [0, 3, 8, 15, 17, 27, 28, 33, 39], no: 3400, sf: 'M', len: 240, v: 130, a: 0.7, out: 1, c: 0 },
    '特急': { ty: '特急', stop: [0, 15, 27, 39], no: 50, sf: 'D', len: 130, v: 130, a: 0.6, out: 1, c: 0 }, 'こうのとり': { ty: '特急', stop: [0], no: 5000, sf: 'M', len: 150, v: 120, a: 0.6, out: 1, c: 0 },
    '宝塚快速': { ty: '快速', stop: [0, 3], no: 2700, sf: 'M', len: 160, v: 120, a: 0.7, out: 1, c: 1 },
    '快速': { ty: '快速', stop: KS, no: 700, sf: 'T', len: 200, v: 120, a: 0.7, c: 2 }, '外側快速': { ty: '快速', stop: KS.filter(function (s) { return [22, 24, 25].indexOf(s) < 0; }), no: 800, sf: 'T', len: 240, v: 130, a: 0.7, out: 1, c: 2 },
    '普通': { ty: '普通', stop: ALL, no: 100, sf: 'C', len: 140, v: 120, a: 0.75, c: 3 }, '東西線普通': { ty: '普通', stop: ALL, no: 4600, sf: 'C', len: 140, v: 120, a: 0.75, c: 3 }, '宝塚線普通': { ty: '普通', stop: ALL, no: 1100, sf: 'C', len: 140, v: 120, a: 0.75, c: 3 },
    '貨物': { ty: '貨物', stop: [], no: 5050, sf: '', len: 300, v: 95, a: 0.25, out: 1, c: 5 }, '回送': { ty: '回送', stop: [], no: 9500, sf: 'M', len: 200, v: 110, a: 0.7, c: 4 }
  };
  /* 待避できる番線 {向き: {駅: {線: 番線}}} */
  var LOOP = { R: { 6: { A: '1' }, 8: { A: '5' }, 13: { A: '下待' }, 20: { C: '下待' }, 22: { A: '1' }, 29: { C: '3' }, 31: { C: '2' }, 32: { C: '2' }, 33: { C: '2' }, 34: { C: '2' }, 36: { C: '貨2' }, 37: { C: '2' } }, L: { 37: { D: '2' }, 36: { D: '貨2' }, 34: { D: '4' }, 33: { D: '4' }, 32: { D: '2' }, 31: { D: '2' }, 29: { D: '1' }, 22: { B: '4' }, 20: { D: '上待' }, 17: { D: '1' }, 13: { D: '上待' }, 6: { D: '6' }, 8: { D: '2' } } };
  /* 駅 s を出る線(次の駅へ) */
  function laneOf(K, s, dir) { var o = KIND[K].out; if (dir === 'R') return s < 18 ? (o ? 'A' : 'B') : s < 28 ? (o ? 'C' : 'A') : 'C'; return s > 28 ? 'D' : s > 18 ? (o ? 'D' : 'B') : o ? 'D' : 'C'; }
  /* 決まった番線。書いていない駅は、線がまっすぐ入る番線 */
  function trackOf(K, s, dir) {
    var o = KIND[K].out, R = dir === 'R';
    if (s === 0) return R ? { '新快速': '5', '快速': '5', '外側快速': '5', '特急': '4', 'こうのとり': '4', '宝塚快速': '3' }[K] || (o ? '4' : '6') : { '新快速': '10', '外側快速': '10', '快速': '8', '特急': '11', 'こうのとり': '11', '宝塚快速': '9' }[K] || (o ? '11' : '7');
    if (s === 2) return K === '貨物' && R ? '下貨' : R ? (o ? '下外' : '下内') : o ? '上外' : '上内';
    if (s === 3) return R ? { '宝塚快速': '2', 'こうのとり': '2', '宝塚線普通': '3' }[K] || (o ? '1' : '4') : { '宝塚快速': '7', 'こうのとり': '7', '宝塚線普通': '6' }[K] || (K === '貨物' ? '9' : o ? '8' : '5');
    if (s === 8) return /新快速|^快速|外側/.test(K) ? (R ? '5' : '2') : R ? (o ? '6' : '4') : o ? '1' : '3';
    var row = { 5: ['1', '2', '4', '5'], 6: ['2', '3', '4', '5'], 13: ['下本', '2', '1', '上本'], 14: ['4', '3', '2', '1'], 17: ['5', '4', '3', '2'], 18: ['4', '3', '2', '1'], 20: ['下本', '1', '2', '上本'], 22: ['下列', '2', '3', '上列'], 28: ['2', '6', '3', '1'], 29: ['4', '4', '2', '2'], 31: ['3', '3', '1', '1'], 32: ['1', '1', '3', '3'], 33: ['1', '1', '3', '3'], 34: ['1', '1', '3', '3'], 36: ['2', '2', '1', '1'], 37: ['3', '3', '1', '1'], 39: ['8', '8', '5', '5'] }[s];
    if (s === 39 && !KIND[K].stop.length && R) return '通過';
    if (row) return row[R ? (o ? 0 : 1) : o ? 3 : 2];
    return s < 18 ? (R ? (o ? '下外' : '下内') : o ? '上外' : '上内') : s < 28 ? (R ? (o ? '下列' : '下電') : o ? '上列' : '上電') : R ? '下り' : '上り';
  }
  function runner(L) {
    var g = L.g || (L.g = track(L)), memo = {}, home = {}, start = {}, x = Object.keys(g.routes), gaps = {};
    x.forEach(function (k) { var r = g.routes[k], sg = g.signals[r.sig], e = g.exits[r.exit]; if (r.kind === 'home' && e.edge) home[sg.node + '>' + e.id] = r.edges; if (r.kind === 'start') start[g.nodes[sg.node][r.dir === 'R' ? 'L' : 'R'][0] + '>' + e.id] = r.edges; });
    L.edges.forEach(function (e) { if (e[6].gap !== undefined) (gaps[e[6].gap + e[6].ln] = gaps[e[6].gap + e[6].ln] || []).push(e); });
    var id = function (s) { return L.stations[s].id; }, E = g.edges;
    /* 駅 s の番線 k から、線 ln を通って、次の駅の番線 k2 まで: 通る線の列 */
    function chain(s, k, ln, dir, k2) {
      var n = s + (dir === 'R' ? 1 : -1), a = L.stations[s].inter ? start[id(s) + k + '>' + id(s) + ln + dir] : [], G = gaps[(dir === 'R' ? s : n) + ln].map(function (e) { return e[0]; }), b = L.stations[n].inter ? home[id(n) + ln + (dir === 'R' ? 'l' : 'r') + '>' + id(n) + k2] : [id(n) + k2];
      if (!a) throw new Error('進路なし ' + L.stations[s].name + ' ' + k + '›' + ln + dir); if (!b) throw new Error('進路なし ' + L.stations[n].name + ' ' + ln + dir + '›' + k2); if (dir === 'L') G.reverse(); return a.concat(G, b);
    }
    var f = function (s, k, ln, dir, k2, s0, s1, K, sl) {
      var key = [s, k, ln, dir, k2, s0, s1, K, sl].join(); if (memo[key]) return memo[key];
      var P = KIND[K], c = chain(s, k, ln, dir, k2), lim = [], z = 1 / 3.6, st = 20, lead = 20, e0 = E[id(s) + k]; for (var q = 0; q < lead; q += st) lim.push(Math.min(e0.v, P.v) * z);
      c.forEach(function (e, i) { e = E[e]; var m = e.len - (i === c.length - 1 ? 20 : 0), v = Math.min(e.v, P.v) * z, t = Math.max(1, Math.round(m / st)); for (; t--;) lim.push(v); });
      // 列車の長さの分、低い速度が続く
      var n = Math.round(P.len / st), low = lim.map(function (v, i) { for (var j = Math.max(0, i - n); j < i; j++) v = Math.min(v, lim[j]); return v; }), v = [s0 ? 0 : low[0]], N = low.length, t = 0, i;
      for (i = 1; i <= N; i++) { var ac = P.a * Math.min(1, 12.5 / Math.max(v[i - 1], 1)) - 0.02 - 0.00003 * v[i - 1] * v[i - 1]; v[i] = Math.min(low[Math.min(i, N - 1)], Math.sqrt(v[i - 1] * v[i - 1] + 2 * st * Math.max(ac, 0.01))); }
      if (s1) v[N] = 0; for (i = N - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] * v[i + 1] + 2 * st * 0.62)); for (i = 1; i <= N; i++) t += 2 * st / Math.max(v[i] + v[i - 1], 1);
      return memo[key] = Math.round((t * (sl || 1.04) + (s0 ? 7 : 0) + (s1 ? 4 : 0)) / 5) * 5;
    };
    f.chain = chain; return f;
  }
  function dwell(K, s, rush) { return ({ 0: 50, 3: 40, 15: 45, 17: 30, 28: 35, 33: 40 }[s] || (KIND[K].c === 3 ? 20 : 25)) + (rush ? KIND[K].c === 3 ? 3 : 6 : 0); }
  function build(L, tweak) {
    build.fail = []; var run = L.runs || (L.runs = runner(L)), trips = [], seq = {}, seg = {}, use = {};
    /* 1 本を引く。o: from(入る境)・exit(出る境)・first/last(始め・終わりの番線)・dest・ori・slack */
    function place(K, dir, a, b, t0, o) {
      o = o || {}; var P = KIND[K], d = dir === 'R' ? 1 : -1, stn = [], i, t00 = t0, hr = Math.floor(t0 / 3600), rush = hr === 7 || hr === 8 || hr === 17 || hr === 18, hold = {}, HW = P.c === 3 ? 100 : 110, day = hr >= 9 && hr < 17; for (i = a; i !== b + d; i += d) stn.push(i);
      var loop = function (s) { var q = (LOOP[dir][s] || {})[laneIn(s)]; return q && P.stop.indexOf(s) >= 0 && L.stations[s].nopf[q] ? undefined : q; }, laneIn = function (s) { return s === a ? laneOf(K, s, dir) : laneOf(K, s - d, dir); };
      var normal = function (s) { return s === a && o.first ? o.first : s === b && o.last ? o.last : s === 22 && dir === 'R' && P.c === 3 ? '1' : trackOf(K, s, dir); };
      // その番線が [x, y] の間あいているか
      function clash(s, k, x, y) { return (use[s + '/' + k] || []).filter(function (q) { return x < q.out + 75 && q.inn < y + 75; })[0]; }
      function tryRun(t) {
        var st = [], j;
        for (j = 0; j < stn.length; j++) {
          var s = stn[j], ends = (j === 0 && !o.from) || (j === stn.length - 1 && !o.exit), stop = P.stop.indexOf(s) >= 0 || ends || !!hold[s], pv = st[j - 1], k = hold[s] && loop(s) || normal(s);
          if (j) t = pv.dep + run(pv.s, pv.k, pv.ln, dir, k, pv.stop, stop, K, P.c === 2 ? 1.13 : P.c < 2 ? 1.07 : 1.03);
          var arr = t, dep = stop ? t + (j || o.from ? dwell(K, s, rush) : 0) : t; if (hold[s]) dep = Math.max(dep, arr + 30, hold[s]);
          var inn = j === 0 && !o.from ? dep - (o.turn ? 5 : 200) : arr, out = j === stn.length - 1 && !o.exit ? arr + (o.stay || 120) : dep, ln = laneOf(K, s, dir);
          if (L.stations[s].inter) { var c = clash(s, k, inn, out); if (c) { if (j && !(s === b && !o.exit) && !hold[s] && loop(s) && loop(s) !== k && c.dir === dir && c.dep > arr + 200) { hold[s] = arr; return { again: 1 }; } return { at: j - 1, until: c.out + 80, s: s, q: c.trip }; } }
          if (j + 1 < stn.length) {
            var n = stn[j + 1], sg = seg[Math.min(s, n) + ln] || [], ps = P.stop.indexOf(n) >= 0 || (j + 1 === stn.length - 1 && !o.exit) || !!hold[n], bad = null, wait = 0, z = 0;
            for (; z < 12; z++) {
              var ar = dep + run(s, k, ln, dir, hold[n] && loop(n) || normal(n), stop, ps, K, P.c === 2 ? 1.13 : P.c < 2 ? 1.07 : 1.03), h = sg.filter(function (q) { return q.dir === dir && (Math.abs(q.dep - dep) < HW || Math.abs(q.arr - ar) < 85 || (q.dep - dep) * (q.arr - ar) < 0); })[0]; if (!h) break;
              // 止まっている列車は少し待つ。追い抜かれる時・長く待つ時は待避を考える
              var nd = Math.max(h.dep + HW, dep + 5); if (stop && !(h.dep > dep && h.dep - dep > 100) && nd - arr < 170 && !(L.stations[s].inter && clash(s, k, inn, nd))) { dep = nd; continue; } bad = h; break;
            }
            if (bad || z === 12) return { at: j, q: (bad || h).trip };
            if (j && L.stations[s].inter && dep !== out) { out = dep; }
          }
          st.push({ s: s, k: k, arr: arr, dep: dep, stop: stop, slow: !!hold[s], ln: ln, inn: inn, out: Math.max(out, dep) });
        }
        return { st: st };
      }
      /* 始発の時刻を少しずつずらして引き、待避の時間が一番短い物を選ぶ */
      function solve(t0) {
        var res, n, i, budget = P.stop.length ? 120 : 200; hold = {};
        for (n = 0; n < budget; n++) {
          res = tryRun(t0); if (res.st) return res.st; if (res.again) continue; var w = -1, h0 = 0;
          for (i = res.at; i >= 0; i--) { // 手前で一番近い待避駅
            var s = stn[i], z = res.q && res.q.steps.filter(function (q) { return q.s === s && q.dep; })[0]; if (i === 0 && !o.from) break; if (s === b && !o.exit) continue; if (!L.stations[s].inter) continue; var lp = loop(s), my = lp || normal(s); if (!lp && !(z && z.k !== my && s === 8)) continue;
            if (P.stop.length && !P.out && [6, 13, 36].indexOf(s) >= 0) continue; h0 = z && res.q.dir === dir ? z.dep + HW : res.until ? res.until - 60 : 0; if (!h0 || (z && z.k === my) || (hold[s] && hold[s] >= h0)) continue; w = i; break;
          }
          if (w < 0) return null; Object.keys(hold).forEach(function (q) { if (stn.indexOf(+q) > w) delete hold[q]; }); hold[stn[w]] = h0;
        }
        return null;
      }
      var res = { st: null }, best = 1e9, lim = o.slack === undefined ? 420 : o.slack, sh, m;
      for (m = 0; m <= lim; m += 30) for (sh = m ? -1 : 1; sh <= 1; sh += 2) { if (m * 0.35 > best || (sh < 0 && (m > 420 || o.turn))) continue; var c = solve(t00 + sh * m), cost = m * 0.35; if (!c) continue; c.forEach(function (q) { var w = q.dep - q.arr; if (q.slow) cost += w + (w > 540 && P.stop.length ? 5000 : 0); }); if (cost < best) { best = cost; res.st = c; t0 = t00 + sh * m; } }
      if (!res.st || best > 5000) { build.fail.push([K, dir, (t00 / 3600).toFixed(2)]); return null; }
      var y = K + dir; seq[y] = (seq[y] || 0) + 1; var S0 = L.stations[a], S1 = L.stations[b];
      var p = { no: P.no + seq[y] * 2 - (dir === 'R' ? 1 : 0) + P.sf, type: P.ty, svc: K, dir: dir, state: 'plan', len: P.len, v: P.v, a: P.a, steps: [], next: null, prev: null, ori: o.ori || (o.from ? '' : S0.name), dest: o.dest || S1.name };
      res.st.forEach(function (q) { var e = { s: q.s, k: q.k, ln: q.ln, slow: q.slow, ops: q.slow && P.stop.indexOf(q.s) < 0, arr: q.arr, dep: q.dep, stop: q.stop, ord: q.dep, dir2: dir }; p.steps.push(e); if (L.stations[q.s].inter) (use[q.s + '/' + q.k] = use[q.s + '/' + q.k] || []).push({ inn: q.inn, out: q.out, dep: q.dep, dir: dir, trip: p }); });
      for (i = 0; i + 1 < res.st.length; i++) { var u = res.st[i], u2 = res.st[i + 1], ky = Math.min(u.s, u2.s) + u.ln; (seg[ky] = seg[ky] || []).push({ dep: u.dep, arr: u2.arr, dir: dir, trip: p }); }
      if (o.from) { p.from = o.from; p.t = p.steps[0].arr - (P.c === 5 ? 160 : 115); } else p.t = p.steps[0].dep; if (o.exit && o.exit.slice(0, 3) === L.stations[b].id && !/X/.test(o.exit)) last(p).ln = o.exit; if (o.exit) p.steps.push({ x: o.exit, t: last(p).dep + 90 }); if (o.end) p.end = o.end; if (o.start) p.start = o.start;
      trips.push(p); return p;
    }
    var R = function (n) { return String(n + 1).padStart(2, '0') + '.'; }, OA = { from: '01.XA', ori: '京都方面' }, OB = { from: '01.XB', ori: '高槻' }, EC = { exit: '01.XC', dest: '高槻' }, ED = { exit: '01.XD' }, HX = { exit: '40.XC' }, HD = { from: '40.XD' }, M = function () { return Object.assign.apply(Object, [{}].concat([].slice.call(arguments))); };
    var F1 = '04.F1', F2 = '04.F2', T1 = '04.T1', T2 = '04.T2', dep28 = { start: '29.E2', first: '3' }, arr28 = { end: '29.E1', last: '6' };
    // 列車の型: [種別, 向き, 始めの駅, 終わりの駅, 付け足し]
    var C = {
      sR: ['新快速', 'R', 0, 39, M(OA, { last: '7', stay: 400 })], sL: ['新快速', 'L', 39, 0, M(ED, { first: '6', dest: '京都方面' })],
      hR: ['特急', 'R', 0, 39, M(OA, HX, { dest: '鳥取' })], hL: ['特急', 'L', 39, 0, M(HD, ED, { ori: '鳥取', dest: '京都' })], nR: ['こうのとり', 'R', 0, 3, M(OA, { exit: F1, dest: '城崎温泉' })], nL: ['こうのとり', 'L', 3, 0, M(ED, { from: F2, ori: '城崎温泉', dest: '新大阪' })],
      oL: ['外側快速', 'L', 39, 0, M(HD, ED, { ori: '網干', dest: '京都方面' })], kR: ['快速', 'R', 0, 39, M(OB, HX, { ori: '京都方面', dest: '網干' })], kL: ['快速', 'L', 39, 0, M(HD, EC, { ori: '網干', dest: '京都方面' })], gR: ['快速', 'R', 0, 33, M(OB, { ori: '京都方面', last: '2', stay: 500 })], gL: ['快速', 'L', 33, 0, M(EC, { first: '2', turn: 1, dest: '京都方面' })],
      fR: ['宝塚快速', 'R', 0, 3, M(OA, { exit: F1, dest: '篠山口', ori: '大阪' })], fL: ['宝塚快速', 'L', 3, 0, M(ED, { from: F2, ori: '篠山口', dest: '大阪' })], zR: ['宝塚線普通', 'R', 0, 3, M(OB, { exit: F1, dest: '宝塚' })], zL: ['宝塚線普通', 'L', 3, 0, M(EC, { from: F2, ori: '宝塚', dest: '高槻' })],
      tR: ['東西線普通', 'R', 3, 28, M(arr28, { from: T1, ori: '四条畷' })], tL: ['東西線普通', 'L', 28, 3, M(dep28, { exit: T2, dest: '四条畷' })], aR: ['普通', 'R', 0, 28, M(OB, arr28)], aL: ['普通', 'L', 28, 0, M(EC, dep28)], bR: ['普通', 'R', 0, 22, M(OB, { last: '2', stay: 230 })], bL: ['普通', 'L', 22, 0, M(EC, { first: '2', turn: 1 })],
      cR: ['貨物', 'R', 2, 39, M(HX, { from: '03.M', ori: '吹田タ', dest: '岡山タ', slack: 1500 })], cL: ['貨物', 'L', 39, 3, M(HD, { exit: '03.N', ori: '岡山タ', dest: '吹田タ', slack: 1500 })]
    };
    // 時間帯: [始め, 終わり, [型, 間隔分, 位相分(始めの駅の発車)]…]。上から順に引く
    var Q = build.BANDS; if (tweak) Q = tweak(Q) || Q;
    Q.forEach(function (q) { q[2].forEach(function (z) { var c = C[z[0]], iv = z[1]; if (!iv) return follow(c, c[2] === 22 ? 180 : 240); var t = Math.ceil((q[0] * 60 - z[2]) / iv - 1e-9) * iv + z[2]; for (; t < q[1] * 60 - 0.01; t += iv) place(c[0], c[1], c[2], c[3], t * 60, c[4]); }); });
    /* 折返しの列車が着いた後、同じ番線から出る列車を引く。引けない時は、折返さず先まで走らせる */
    function follow(c, mn) { trips.filter(function (p) { return p.dir === 'R' && !p.next && last(p).s === c[2] && !p.steps[p.steps.length - 1].x; }).forEach(function (p) { var t = last(p).arr, U = use[c[2] + '/2'], own = U.filter(function (u) { return u.trip === p; })[0], nx = U.reduce(function (m, u) { return u !== own && u.inn > t ? Math.min(m, u.inn) : m; }, 1e9), sl = Math.min(c[2] === 22 ? 300 : 900, nx - 80 - t - mn), q = sl < 0 ? null : place(c[0], c[1], c[2], c[3], t + mn, M(c[4], { slack: sl })); if (q) { p.next = q; q.prev = p; own.out = q.steps[0].dep; } else { if (sl >= 0) build.fail.pop(); drop(p); place(p.svc, 'R', 0, c[2] === 22 ? 28 : 39, p.steps[0].dep, c[2] === 22 ? M(OB, arr28) : M(OB, HX, { ori: '京都方面', dest: '網干' })); } }); }
    function drop(p) { var f = function (u) { return u.trip !== p; }, k; trips = trips.filter(function (q) { return q !== p; }); for (k in use) use[k] = use[k].filter(f); for (k in seg) seg[k] = seg[k].filter(f); }
    link(); trips.slice().forEach(shunt); trips.sort(function (a, b) { return a.t - b.t; }); return trips;

    function link() {
      pairAt(39, 'R', 'L', 240, 1500, '6', '7');
      trips.forEach(function (p) {
        var l = last(p), f = p.steps[0];
        if (p.dir === 'R' && l.s === 39 && !p.steps[p.steps.length - 1].x && !p.next) { l.k = '8'; l.dep = l.ord = l.arr + 60; p.steps.push({ x: '40.XC', t: l.arr + 150 }); p.dest = '網干'; }
        if (p.dir === 'L' && f.s === 39 && !p.from && !p.prev) { p.from = '40.XD'; f.k = '5'; f.arr = f.dep - 60; p.ori = '網干'; p.t = f.arr - 115; }
        if (!p.from && !p.prev && !p.start) p.pool = true;   // 前の列車の無い始発は、番線に置いてある車両を使う
      });
      // 姫路 5 番線の上り: 前の列車が出てから入れる
      var z = null; trips.filter(function (p) { return p.dir === 'L' && p.steps[0].s === 39 && p.steps[0].k === '5'; }).sort(function (a, b) { return a.steps[0].dep - b.steps[0].dep; }).forEach(function (p) { var f = p.steps[0]; if (z && p.from && f.arr < z + 60 && f.dep >= z + 85) { p.t += z + 60 - f.arr; f.arr = z + 60; } z = f.dep; });
    }
    /* 折返し。番線はつなぐ列車どうしで同じにする */
    function pairAt(s, d1, d2, mn, mx, k1, k2) {
      var A = trips.filter(function (p) { return p.dir === d1 && last(p).s === s && !p.steps[p.steps.length - 1].x; }).sort(function (a, b) { return last(a).arr - last(b).arr; }), B = trips.filter(function (p) { return p.dir === d2 && p.steps[0].s === s && !p.from && !p.start; }).sort(function (a, b) { return a.steps[0].dep - b.steps[0].dep; }), free = {}; free[k1] = free[k2] = 0;
      A.forEach(function (a) { var l = last(a), b = B.filter(function (q) { return !q.prev && q.steps[0].dep - l.arr >= mn; })[0], k = free[k1] <= free[k2] ? k1 : k2; if (!b || b.steps[0].dep - l.arr > mx || free[k] > l.arr - 90) return; free[k] = b.steps[0].dep; a.next = b; b.prev = a; l.k = b.steps[0].k = k; });
    }
    /* 明石支所の出入り */
    function shunt(p) {
      var f = p.steps[0], l = last(p), q, B = function (no, dir) { return { no: '入' + no, type: '入換', dir: dir, state: 'plan', len: p.len, v: 45, a: p.a }; };
      if (p.start) { q = Object.assign(B(p.no, 'R'), { from: p.start, t: f.dep - 330, ori: '明石支所', dest: '西明石', next: p, prev: null, steps: [{ s: 28, k: f.k, arr: f.dep - 220, dep: f.dep - 220, stop: true, ord: f.dep - 220 }] }); p.prev = q; trips.push(q); }
      if (p.end) { q = Object.assign(B(p.no, 'L'), { t: l.arr + 60, ori: '西明石', dest: '明石支所', next: null, prev: p, steps: [{ s: 28, k: l.k, arr: l.arr, dep: l.arr + 60, stop: true, ord: l.arr + 60 }, { x: p.end, t: l.arr + 180 }] }); p.next = q; trips.push(q); }
    }
  }
  function last(p) { var q = p.steps[p.steps.length - 1]; return q.x ? p.steps[p.steps.length - 2] : q; }
  /* 臨時列車に、種別どおりの長さ・性能と走る線を入れる */
  build.fit = function (p, K) { var P = KIND[K]; p.len = P.len; p.v = P.v; p.a = P.a; p.svc = K; };
  build.simple = function (L, K, dir, from, to, dep) {
    var run = runner(L), out = [], t = dep, d = dir === 'R' ? 1 : -1, P = KIND[K], pv = null;
    for (var s = from; ; s += d) { var stop = s === from || s === to || P.stop.indexOf(s) >= 0, k = trackOf(K, s, dir), ln = laneOf(K, s, dir); if (pv) t += run(pv.s, pv.k, pv.ln, dir, k, pv.stop, stop, K, 1.06); var a = t; if (stop && pv) t += dwell(K, s); pv = { s: s, k: k, ln: ln, arr: a, dep: t, stop: stop, ord: t }; out.push(pv); if (s === to) break; }
    return out;
  };
  build.BANDS = [
    [5, 6.5, [['sR', 15, 0], ['hR', 60, 1], ['kR', 15, 11], ['zR', 15, 0], ['tR', 15, 0], ['aR', 15, 4], ['cR', 60, 33],
      ['sL', 15, 1], ['hL', 60, 1], ['kL', 15, 13], ['zL', 15, 1], ['tL', 15, 0], ['aL', 15, 8], ['cL', 60, 17]]],
    [6.5, 9, [['sR', 15, 0], ['hR', 60, 41], ['nR', 60, 20.5], ['kR', 15, 9], ['zR', 15, 13], ['fR', 15, 14], ['bR', 15, 13.5], ['tR', 15, 1], ['cR', 60, 1.5],
      ['sL', 15, 0.5], ['oL', 15, 13.5], ['kL', 15, 2.5], ['zL', 15, 10.5], ['fL', 15, 10], ['bL', 0], ['tL', 15, 3], ['cL', 60, 11]]],
    [9, 16.5, [['sR', 15, 0], ['hR', 60, 30.5], ['nR', 60, 44.5], ['kR', 30, 9.5], ['gR', 30, 24.5], ['zR', 15, 14.5], ['fR', 15, 10], ['bR', 15, 13.5], ['tR', 15, 6.5], ['cR', 60, 44.5],
      ['sL', 15, 6], ['hL', 60, 44.5], ['nL', 60, 53.5], ['kL', 30, 17.5], ['gL', 0], ['zL', 15, 8.5], ['fL', 15, 7.5], ['bL', 0], ['tL', 15, 11.5], ['cL', 60, 2]]],
    [16.5, 20, [['sR', 15, 0], ['hR', 60, 44], ['nR', 60, 50], ['kR', 15, 12], ['zR', 15, 11], ['fR', 15, 0.5], ['bR', 15, 9], ['tR', 15, 13], ['cR', 60, 53.5],
      ['sL', 15, 14], ['hL', 60, 41.5], ['nL', 60, 55.5], ['kL', 15, 8], ['zL', 15, 8.5], ['fL', 15, 8], ['bL', 0], ['tL', 15, 4], ['cL', 60, 18.5]]],
    [20, 24.2, [['sR', 20, 0], ['kR', 20, 8.5], ['zR', 20, 0], ['fR', 20, 0], ['tR', 20, 5], ['aR', 20, 3], ['cR', 60, 53],
      ['sL', 20, 15.5], ['kL', 20, 5], ['zL', 20, 0], ['fL', 20, 0], ['tL', 20, 3], ['aL', 20, 9], ['cL', 60, 1]]]
  ];
  build.fail = []; build.KIND = KIND; build.runner = runner; build.trackOf = trackOf; build.laneOf = laneOf;
  if (node) module.exports = build; else root.RS.planJR = build;
})(typeof window !== 'undefined' ? window : globalThis);
