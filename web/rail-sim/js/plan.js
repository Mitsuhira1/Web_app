/* 基本ダイヤを作る。運転間隔・停車駅・待避のきまりは資料(REFERENCES.md)のとおり。
 * 秒単位の時刻は公開されていないので、速い列車から順に線を引き、遅い列車を待避駅で待たせて作った推測の値。 */
(function (root) {
  'use strict';
  var node = typeof module === 'object' && module.exports;
  var ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], E = [7, 8, 9, 10, 11, 12, 13, 14, 15];
  var KIND = {
    '特急': { no: 1, stop: [0, 2, 7, 8, 10, 15], c: 0 }, '準特急': { no: 2, stop: [0, 2, 5, 7, 8, 10, 12, 15], c: 1 }, '通勤特急': { no: 3, stop: [0, 2, 5, 7, 8, 10, 15], c: 0 },
    '急行': { no: 4, stop: [0, 2, 5].concat(E), c: 2 }, '快速': { no: 5, stop: [0, 2, 6].concat(E), c: 2 }, '準急': { no: 6, stop: [0, 2, 5], c: 3 }, '普通': { no: 7, stop: ALL, c: 4 }, '回送': { no: 9, stop: [], c: 5 }
  };
  var LOOP = { R: { 4: '1', 7: '1', 12: '1' }, L: { 4: '4', 7: '4', 12: '4' } }, MAIN = { R: '2', L: '3' };
  function trackOf(s, dir, slow, stop) { // 着発線
    if (s === 4) return slow ? LOOP[dir][4] : MAIN[dir]; if (s === 7) return slow ? LOOP[dir][7] : MAIN[dir];
    if (s === 12) return slow || stop ? LOOP[dir][12] : MAIN[dir];
    if (s === 15) return dir === 'R' ? '1' : '3'; if (s === 0) return '8'; return dir === 'R' ? '1' : '2';
  }
  /* 駅から次の駅までの時分(秒)。線路の速度・加速・減速から計算して余裕を足す */
  function runner(L) {
    var memo = {}, main = { R: [], L: [] }, by = {}; L.edges.forEach(function (e) { by[e[0]] = e; });
    return function (i, dir, s0, s1, slow0, slow1, sl) {
      var j = dir === 'R' ? i : i - 1, key = [i, dir, s0, s1, slow0, slow1, sl].join(); if (memo[key]) return memo[key];
      var a = L.stations[i], b = L.stations[dir === 'R' ? i + 1 : i - 1], d = Math.abs(b.km - a.km) * 1000, g = L.edges.filter(function (e) { return e[6] && e[6].gap === j; })[0][5];
      var vA = Math.min(g, slow0 ? 45 : a.i === 0 || a.i === 15 ? 45 : a.i === 1 || a.i === 2 ? 70 : a.i === 7 ? 70 : 115), vB = Math.min(g, slow1 ? 45 : b.i === 0 || b.i === 15 ? 45 : b.i === 2 ? 70 : b.i === 7 ? 70 : 115), K = 1 / 3.6;
      // 0.5 m きざみの代わりに、始め・終わりの低い所(各 350m)と中間に分ける
      var N = Math.round(d / 10), lim = [], k, v = [], t = 0; for (k = 0; k <= N; k++) { var x = k * 10; lim.push((x < 330 && vA < g ? vA : x > d - 330 && vB < g ? vB : g) * K); }
      v[0] = s0 ? 0 : lim[0]; for (k = 1; k <= N; k++) { var ac = 0.78 * Math.min(1, 11.5 / Math.max(v[k - 1], 1)) - 0.02 - 0.00003 * v[k - 1] * v[k - 1]; v[k] = Math.min(lim[k], Math.sqrt(v[k - 1] * v[k - 1] + 20 * Math.max(ac, 0))); }
      if (s1) v[N] = 0; for (k = N - 1; k >= 0; k--) v[k] = Math.min(v[k], Math.sqrt(v[k + 1] * v[k + 1] + 20 * 0.75)); for (k = 1; k <= N; k++) t += 20 / Math.max(v[k] + v[k - 1], 1);
      return memo[key] = Math.round((t * (sl || 1.03) + (s0 ? 6 : 0) + (s1 ? 3 : 0)) / 5) * 5;
    };
  }
  function build(L, tweak) {
    build.fail = []; var run = runner(L), trips = [], seq = {}, T = function (h, m) { return h * 3600 + m * 60; }, placed = { R: [], L: [] };
    var HW = 110;
    /* 六甲は通過線にホームが無いので、六甲に止まる列車はほかの列車を抜けない */
    function can(dir, s, q) { return !!LOOP[dir][s] && !(s === 12 && q && q.at[12] && q.at[12].stop); }
    function dwell(k, s, rush) { if (KIND[k].stop.indexOf(s) < 0) return 0; return (s === 7 || s === 2 ? 35 : 20) + (rush ? 10 : 0); }
    /* 1 本を引く。先に引いた列車(速い列車)に道をゆずる */
    function place(kind, dir, from, to, t0, o) {
      o = o || {}; var t00 = t0, stn = [], i, stepd = dir === 'R' ? 1 : -1; for (i = from; i !== to + stepd; i += stepd) stn.push(i);
      var others = placed[dir], h = Math.floor(t0 / 3600), rush = h === 7 || h === 8 || h === 17 || h === 18, hold = {}, res = null, sl = KIND[kind].c < 2 ? 1.1 : 1.03;
      // その駅を、この時刻に出てよい一番早い時刻(前の列車と間隔を取る)
      function after(s, t) { var ch = true; while (ch) { ch = false; others.forEach(function (q) { var a = q.at[s]; if (a && Math.abs(a.dep - t) < HW) { t = a.dep + HW; ch = true; } }); } return t; }
      function tryRun(start) {
        var t = start, st = [], k;
        for (k = 0; k < stn.length; k++) {
          var s = stn[k], stop = KIND[kind].stop.indexOf(s) >= 0 || (k === 0 && !o.virtual) || (k === stn.length - 1 && !o.exit) || !!hold[s], pv = st[k - 1], slow = !!hold[s] || !!(LOOP[dir][s] && s === 12 && stop);
          if (k) t = pv.dep + run(stn[k - 1], dir, pv.stop, stop || !!hold[s], pv.slow, slow, sl);
          var arr = t, dep = stop ? t + (k ? dwell(kind, s, rush) || 20 : 0) : t; if (hold[s]) dep = Math.max(dep, arr + 30, hold[s]);
          var d0 = dep; dep = after(s, dep); var ov = k && k < stn.length - 1 && others.filter(function (q) { var a = q.at[s]; return a && !can(dir, s, q) && a.dep > arr && a.dep < dep; })[0]; if (ov) return { at: k, q: ov }; if (k && LOOP[dir][s] && !hold[s] && k < stn.length - 1 && others.some(function (q) { var a = q.at[s]; return a && a.dep > arr - 60 && a.dep < dep; })) { hold[s] = dep; return { again: true }; } if (!stop && dep !== arr) { if (!LOOP[dir][s]) return { at: k, q: others.filter(function (q) { var a = q.at[s]; return a && Math.abs(a.dep - arr) < HW; })[0] }; hold[s] = dep; return { again: true }; }
          st.push({ s: s, arr: arr, dep: dep, stop: stop, slow: slow });
          // 追い抜かれる所を調べる: 次の駅へ先に着けるか
          if (k + 1 < stn.length) {
            var n = stn[k + 1], ar = dep + run(s, dir, stop, KIND[kind].stop.indexOf(n) >= 0, slow, false, sl), hit = null;
            others.forEach(function (q) { var a = q.at[s], b = q.at[n]; if (!a || !b) return; if ((a.dep - dep) * (b.arr - ar) < 0 || (a.dep > dep && b.arr - ar < 80 && !(can(dir, n, q) && b.arr - ar > 60)) ) if (!hit || a.dep < hit.at[s].dep) hit = q; });
            if (hit) return { at: k, q: hit };
          }
        }
        return { st: st };
      }
      // 西宮北口で始まる・終わる列車は、車庫との出入りの分も番線が空いていること
      function busy(st) {
        return st.some(function (q, k) {
          if (q.s === 4 || q.s === 12) { var tk = trackOf(q.s, dir, !!hold[q.s], q.stop); return others.some(function (z) { var y = z.at[q.s]; return y && y.k === tk && q.arr < y.dep + 50 && y.arr < q.dep + 50; }); }
          if (q.s !== 7 || o.virtual) return false; var a = q.arr, b = q.dep, me = !!hold[7] || st.length === 1; if (k === 0) a = q.dep - 200; if (k === st.length - 1) b = q.arr + 100; if (k === 0 || k === st.length - 1) me = true;
          return others.some(function (z) { var y = z.at[7]; if (!y) return false; var f = z.trip.steps[0], l = z.trip.steps[z.trip.steps.length - 1], A = y === f && !z.trip.from ? y.dep - 200 : y.arr, B = y === l ? y.arr + 100 : y.dep, s2 = y.slow || y === f || y === l; return s2 === me && !y.v && a < B + 50 && A < b + 50; });
        });
      }
      for (var n = 0; n < 4000 && t0 - t00 <= (o.slack || 480); n++) {
        res = tryRun(t0); if (res.st && busy(res.st)) { t0 += 20; hold = {}; res = {}; continue; } if (res.st) break; if (res.again) continue;
        // 手前で一番近い待避駅で、その列車が通ってから出る。待避駅が無ければ始発を遅らせる
        var w = -1; for (i = res.at; i > 0; i--) if (res.q && res.q.at[stn[i]] && can(dir, stn[i], res.q) && !(hold[stn[i]] >= res.q.at[stn[i]].dep)) { w = i; break; }
        if (w > 0) { var h0 = res.q.at[stn[w]].dep + HW - 25; for (i in hold) if (stn.indexOf(+i) > w) delete hold[i]; hold[stn[w]] = h0; continue; }
        t0 += 20; hold = {};
      }
      if (!res.st || t0 - t00 > (o.slack || 480)) { build.fail.push([kind, dir, Math.round(t00 / 60) / 60, n, t0 - t00]); return null; }
      var d2 = dir === 'R' ? 1 : 2, ty = kind + dir; seq[ty] = (seq[ty] || 0) + 1;
      var trip = { no: String(KIND[kind].no * 1000 + seq[ty] * 2 - (dir === 'R' ? 1 : 0)), type: kind, dir: dir, state: 'plan', steps: [], next: null, prev: null };
      res.st.forEach(function (q, k) { trip.steps.push({ s: q.s, k: trackOf(q.s, dir, !!hold[q.s], q.stop), slow: !!hold[q.s], arr: q.arr, dep: q.dep, stop: q.stop, ord: q.dep }); });
      if (o.virtual) { trip.from = o.virtual; var f0 = trip.steps[0]; if (from === 7) { f0.v = true; f0.stop = false; f0.k = '9'; trip.t = f0.dep - 90; } else { f0.arr = f0.dep - 40; f0.k = '3'; trip.t = f0.dep - 170; } } else trip.t = trip.steps[0].dep;
      if (o.exit) { var l = trip.steps[trip.steps.length - 1]; trip.steps.push({ x: o.exit, t: l.dep + 60 }); trip.dest = o.dest || '新開地'; }
      else trip.dest = o.dest || L.stations[to].name;
      trip.ori = o.ori || (o.virtual ? '' : L.stations[from].name);
      var at = {}; trip.steps.forEach(function (q) { if (q.s !== undefined) at[q.s] = q; }); others.push({ at: at, trip: trip }); trips.push(trip); return trip;
    }
    // [始め, 終わり, 間隔分, 種別, 向き, 位相分, 始発駅, 終着駅, 付け足し]。速い順に引く
    var X = { exit: '16.XD' }, V = { virtual: '16.XU', ori: '新開地' }, P = [
      [5.5, 7, 10, '特急', 'R', 0, 0, 15, X], [7, 9, 15, '特急', 'R', 0, 0, 15, X], [9, 17, 10, '特急', 'R', 0, 0, 15, X], [17, 21, 10, '準特急', 'R', 0, 0, 15, X], [21, 22, 10, '特急', 'R', 0, 0, 15, X], [22, 23.9, 15, '準特急', 'R', 0, 0, 15, X],
      [5.5, 7, 10, '特急', 'L', 5, 15, 0, V], [7, 9, 15, '通勤特急', 'L', 5, 15, 0, V], [9, 17, 10, '特急', 'L', 5, 15, 0, V], [17, 21, 10, '準特急', 'L', 5, 15, 0, V], [21, 22, 10, '特急', 'L', 5, 15, 0, V], [22, 23.5, 15, '準特急', 'L', 5, 15, 0, V],
      [7, 9, 15, '急行', 'R', 3, 0, 7], [17, 20.2, 10, '快速', 'R', 8, 0, 15], [7, 8.7, 15, '快速', 'L', 0, 15, 0], [7, 9, 15, '準急', 'L', 7.5, 7, 0, { virtual: '08.IM', ori: '宝塚' }],
      [5, 7, 10, '普通', 'R', 2, 0, 15], [7, 9, 15, '普通', 'R', 12, 0, 15], [7, 9, 15, '普通', 'R', 6, 0, 7], [9, 17, 10, '普通', 'R', 2, 0, 15], [17, 21, 10, '普通', 'R', 3, 0, 7], [21, 22, 10, '普通', 'R', 2, 0, 15], [22, 24.2, 15, '普通', 'R', 4, 0, 15],
      [5, 7, 10, '普通', 'L', 7, 15, 0], [7.25, 9, 15, '普通', 'L', 7.5, 15, 0], [9, 17, 10, '普通', 'L', 7, 15, 0], [17, 21, 10, '普通', 'L', 7, 15, 0], [17.2, 20.2, 10, '普通', 'L', 6, 7, 0], [21, 22, 10, '普通', 'L', 7, 15, 0], [22, 23.5, 15, '普通', 'L', 8, 15, 0]
    ];
    if (tweak) tweak(P); P.forEach(function (p) { for (var t = p[0] * 3600; t < p[1] * 3600 - 1; t += p[2] * 60) { var base = Math.floor(t / 60) * 60; place(p[3], p[4], p[6], p[7], base + p[5] * 60, p[8]); } });
    link(place); trips.slice().forEach(shunt);
    trips.sort(function (a, b) { return a.t - b.t; });
    return trips;

    /* 折返しをつなぐ。大阪梅田は 7〜9 号線、神戸三宮は 2 号線、西宮北口は車庫 */
    function link(place) {
      // 神戸三宮の折返し
      var arr = trips.filter(function (p) { return p.dir === 'R' && p.steps[p.steps.length - 1].s === 15; }).sort(byArr), dep = trips.filter(function (p) { return p.dir === 'L' && !p.from && p.steps[0].s === 15; }).sort(byDep);
      pair(arr, dep, 150, 560);
      arr.forEach(function (a) { var l = last(a); l.k = a.next || !arr.some(function (z) { return z !== a && z.next && last(z).arr < l.dep + 90 && z.next.steps[0].dep > l.arr - 60; }) ? '2' : '1'; if (a.next) a.next.steps[0].k = '2'; else { a.steps.push({ x: '16.XD', t: l.dep + 90 }); a.dest = '新開地'; } });
      dep.forEach(function (d) { if (!d.prev) { d.from = '16.XU'; d.ori = '新開地'; d.steps[0].k = '3'; d.steps[0].arr = d.steps[0].dep - 40; d.t = d.steps[0].dep - 170; } });
      // 西宮北口どまり・始発は車庫へ/から
      trips.forEach(function (p) {
        var l = last(p), f = p.steps[0];
        if (l.s === 7) { l.k = p.dir === 'R' ? '1' : '4'; p.end = { x: p.dir === 'R' ? '08.W1' : '08.W2', dir: p.dir === 'R' ? 'L' : 'L' }; }
        if (f.s === 7 && !p.from) { p.start = p.dir === 'R' ? '08.W1' : '08.W2'; f.k = p.dir === 'R' ? '1' : '4'; }
      });
      // 大阪梅田
      var uA = trips.filter(function (p) { return p.dir === 'L' && last(p).s === 0; }).sort(byArr), uD = trips.filter(function (p) { return p.dir === 'R' && p.steps[0].s === 0; }).sort(byDep);
      pair(uA, uD, 200, 780);
      uD.forEach(function (d) { if (d.prev) return; var a = place('回送', 'L', 7, 0, d.steps[0].dep - 24 * 60, { ori: '西宮車庫', slack: 600 }); if (!a) return; a.start = '08.W2'; a.steps[0].k = '4'; if (last(a).arr < d.steps[0].dep - 120) { a.next = d; d.prev = a; } });
      trips.filter(function (p) { return p.dir === 'L' && last(p).s === 0 && !p.next; }).forEach(function (a) { var d = place('回送', 'R', 0, 7, last(a).arr + 260, { dest: '西宮車庫', slack: 5400 }); if (d) { var l = last(d); l.k = '1'; d.end = { x: '08.W1' }; } else d = place('回送', 'R', 0, 15, last(a).arr + 260, { exit: '16.XD', slack: 1200 }); if (d) { a.next = d; d.prev = a; } });
      // 車両の来ない列車(始発時の留置車両)は、番線に置いてある車両を使う
      uD.forEach(function (d) { if (!d.prev) d.pool = true; });
      // 番線: 空いている線へ順に
      var use = { '7': -1, '8': -1, '9': -1 }, la = -999;
      trips.filter(function (p) { return p.dir === 'L' && last(p).s === 0; }).concat(trips.filter(function (p) { return p.dir === 'R' && p.steps[0].s === 0 && !p.prev; })).sort(function (a, b) { return (a.dir === 'L' ? last(a).arr : a.steps[0].dep - 300) - (b.dir === 'L' ? last(b).arr : b.steps[0].dep - 300); }).forEach(function (p) {
        var t = p.dir === 'L' ? last(p).arr : p.steps[0].dep - 300, out = p.dir === 'L' ? (p.next ? p.next.steps[0].dep : t + 300) : p.steps[0].dep, k = Object.keys(use).sort(function (a, b) { return use[a] - use[b]; })[0];
        var use0 = use[k]; use[k] = out; if (p.dir === 'L') { var mn = Math.max(use0 + 60, la + 100); if (last(p).arr < mn) { last(p).arr = mn; last(p).dep = last(p).ord = mn + 20; } la = last(p).arr; last(p).k = k; if (p.next) p.next.steps[0].k = k; } else p.steps[0].k = k;
      });
    }
    /* 西宮車庫の出入り。番線と車庫の間を入換で動く */
    function shunt(p) {
      var f = p.steps[0], l = last(p), q;
      if (p.start) { q = { no: '入' + p.no, type: '入換', dir: 'R', state: 'plan', from: p.start, t: f.dep - 260, ori: '西宮車庫', dest: '西宮北口', next: p, prev: null, steps: [{ s: 7, k: f.k, arr: f.dep - 180, dep: f.dep - 180, stop: true, ord: f.dep - 180 }] }; p.prev = q; trips.push(q); }
      if (p.end) { q = { no: '入' + p.no, type: '入換', dir: 'L', state: 'plan', t: l.arr + 60, ori: '西宮北口', dest: '西宮車庫', next: null, prev: p, steps: [{ s: 7, k: l.k, arr: l.arr, dep: l.arr + 60, stop: true, ord: l.arr + 60 }, { x: p.end.x, t: l.arr + 150 }] }; p.next = q; trips.push(q); }
    }
    function last(p) { var q = p.steps[p.steps.length - 1]; return q.x ? p.steps[p.steps.length - 2] : q; }
    function byArr(a, b) { return last(a).arr - last(b).arr; } function byDep(a, b) { return a.steps[0].dep - b.steps[0].dep; }
    function pair(arr, dep, min, max) { var i = 0; dep.forEach(function (d) { while (i < arr.length && d.steps[0].dep - last(arr[i]).arr > max) i++; if (i < arr.length && d.steps[0].dep - last(arr[i]).arr >= min) { arr[i].next = d; d.prev = arr[i]; i++; } }); }
  }
  /* 臨時列車・区間の時刻を、待避なしで作る */
  build.fail = [];
  build.simple = function (L, kind, dir, from, to, dep) {
    var run = runner(L), out = [], t = dep, d = dir === 'R' ? 1 : -1, pv = true;
    for (var s = from; ; s += d) { var stop = s === from || s === to || KIND[kind].stop.indexOf(s) >= 0; if (s !== from) t += run(s - d, dir, pv, stop, false, false, 1.05); var a = t; if (stop && s !== from) t += 25; out.push({ s: s, k: trackOf(s, dir, false, stop), arr: a, dep: t, stop: stop, ord: t }); pv = stop; if (s === to) break; }
    return out;
  };
  build.KIND = KIND; build.runner = runner; build.trackOf = trackOf;
  if (node) module.exports = build; else (root.RS = root.RS || {}).plan = build;
})(typeof window !== 'undefined' ? window : globalThis);
