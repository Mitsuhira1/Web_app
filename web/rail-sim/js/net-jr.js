/* JR神戸線の配線(layout-jrkobe.js の形)から、連動・列車の計算が使う配線データを作る。
 * 軌道回路・転てつ器と信号機の番号・閉塞の割り方・制限速度・長さは推測。
 * 本線は 4 本(A〜D)。向きと呼び名は区間で変わる: 大阪—兵庫=外側/内側、兵庫—西明石=電車線/列車線、西明石—姫路=複線 */
(function (root) {
  'use strict';
  var node = typeof module === 'object' && module.exports, SH = node ? require('./layout-jrkobe.js') : root.RS.layoutJR, N = SH.length;
  var CELL = 34, HALT = 270, TRK = function (i) { return [3, 6, 13, 20, 29, 31, 32, 33, 34, 36, 37, 39].indexOf(i) >= 0 ? 420 : 320; };   // 1 ます・番線・停留所の長さ(m)
  /* 番号の無い線の呼び名(図に番号が無いので、線の役目で呼ぶ) */
  var LAB = { 2: { 1: '下外', 2.5: '下貨', 4: '下内', 7: '上内', 10: '上外' }, 13: { 0: '下待', 1: '下本', 10: '上本', 11: '上待' }, 20: { 6: '下待', 7: '下本', 8: '中1', 9: '中2', 10: '上本', 11: '上待' }, 36: { 0: '貨1', 1: '貨2' }, 39: { 1: '通過' } };
  var YARD = { 0: { 's-s1': '東引上', 'q-qe': '西引上' }, 3: { 'zz-ze': '下引上' }, 17: { 'm2-me': '引上' }, 28: { 'f2-T1': '引上' } };
  // 駅の外との境 [側, 名前, 入る/出る, 車庫]
  var BOUND = { 2: { M: ['L', '宮原操', 'in'], N: ['L', '宮原操', 'out'] }, 3: { T1: ['L', 'JR東西線', 'in'], T2: ['L', 'JR東西線', 'out'], F1: ['R', 'JR宝塚線', 'out'], F2: ['R', 'JR宝塚線', 'in'] }, 28: { E1: ['L', '明石支所1', 'io', 1], E2: ['L', '明石支所2', 'io', 1] }, 33: { K: ['L', '加古川線', 'io'] }, 39: { E1: ['L', '留置線1', 'io', 1], E2: ['L', '留置線2', 'io', 1] } };
  // 駅間の最高速度 [外側・列車線, 内側・電車線]。最高 130/120(資料)。曲線と都心の所の低い値は推測
  var V = SH.map(function (s, i) { return i < 3 ? [110, 100] : i < 15 ? [130, 120] : i < 17 ? [100, 95] : i < 19 ? [100, 95] : i < 22 ? [120, 110] : i < 24 ? [110, 100] : i < 28 ? [130, 120] : [130, 120]; });
  var VS = { 0: 50, 3: 95, 15: 100, 16: 95, 17: 90, 18: 80, 23: 95, 39: 60 };
  var NAME = { 1: { A: '下外', B: '下内', C: '上内', D: '上外' }, 2: { A: '下電', B: '上電', C: '下列', D: '上列' }, 3: { C: '下り', D: '上り' } }, LONG = { '下外': '下り外側線', '下内': '下り内側線', '上内': '上り内側線', '上外': '上り外側線', '下電': '下り電車線', '上電': '上り電車線', '下列': '下り列車線', '上列': '上り列車線', '下り': '下り本線', '上り': '上り本線' };
  var part = function (i, side) { return i < 18 || (i === 18 && side === 'l') ? 1 : i < 28 || (i === 28 && side === 'l') ? 2 : 3; };
  var nameOf = function (i, side, ln) { return NAME[part(i, side)][ln]; }, dirOf = function (i, side, ln) { return nameOf(i, side, ln)[0] === '下' ? 'R' : 'L'; };
  var lanesAt = function (i, side) { return Object.keys(SH[i].lv).filter(function (l) { return !(side === 'r' && (SH[i].gone || '').indexOf(l) >= 0); }); };
  var pre = function (i) { return String(i + 1).padStart(2, '0') + '.'; };
  function trkName(i, row) { return (LAB[i] || {})[row] || SH[i].tr[row]; }
  /* 折れ線どうしが、端でない所で交わるか(渡り線の X) */
  function cross(p, q) { for (var i = 1; i < p.length; i++) for (var j = 1; j < q.length; j++) { var a = p[i - 1], b = p[i], c = q[j - 1], d = q[j], den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(den) < 1e-9) continue; var u = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, v = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den; if (u > 0.02 && u < 0.98 && v > 0.02 && v < 0.98) return true; } return false; }

  /* この路線の運用・放送の決まり(layout.js の RULE と同じ項目)。風の規制の基準は推測 */
  var PLAN = node ? require('./plan-jr.js') : root.RS.planJR, RULE = {
    tk: '番線', code: 'JK', first: 17, kinds: ['普通', '快速', '新快速', '回送'], endK: { 39: '7' }, col: { '特急': '#c0392b', 'こうのとり': '#c0392b', '新快速': '#1f5fc4', '快速': '#c96a00', '外側快速': '#c96a00', '宝塚快速': '#c96a00', '貨物': '#6a4b2a' }, dwell: function (s) { return { 0: 35, 3: 30, 15: 35 }[s] || 18; },
    wind: { name: '加古川橋りょう', short: '加古川', gaps: [33], text: '加古川—宝殿間 徐行 45キロ以下' },
    via: {}, longVia: {}, same: true, open: ['40.XD', '01.XA', '01.XB'], turnOk: function () { return true; },
    depotName: { 28: '明石支所' }, depotOk: function (s, k) { return s === 28 && (!k || k === '6'); }, depotIn: function () { return '29.E1'; }, depotOut: function (s, dir) { return s === 28 && dir === 'L' ? ['29.E2', '3'] : null; }
  };
  function make() {
    var L = { name: 'JR神戸線', stations: [], nodes: {}, edges: [], points: [], signals: [], exits: [], bounds: [], crossings: [], fk: [], yy: [], shape: SH, time: { start: 30, shunt: 30, turnout: 5, tcPick: 1.5 }, wall: {} };
    SH.forEach(function (s, i) {
      var P = pre(i), inter = !s.halt, lab = {}, S = { i: i, id: P, name: s.n || '塚本信', no: s.n ? 'JR-A' + (47 + i - (i > 2 ? 1 : 0)) : '', km: s.km, inter: inter, tracks: [], nopf: {}, yards: [], fake: !s.n }; L.stations.push(S);
      if (s.halt) { // 分岐の無い駅: 本線の数だけホームの線がある
        lanesAt(i, 'l').forEach(function (l) { var d = dirOf(i, 'l', l), t = nameOf(i, 'l', l), y = s.lv[l], a = P + l + 'l', b = P + l + 'r', v = V[i][/外|列|り/.test(t) ? 0 : 1]; if (VS[i]) v = Math.min(v, VS[i]); L.nodes[a] = [0, y, i]; L.nodes[b] = [1, y, i]; L.edges.push([P + t, a, b, HALT, P + t + 'T', v, { pts: [[0, y], [1, y]], cut: 0.5, plat: i, trk: t, nopf: false, ln: l, dr: d }]); S.tracks.push(t); L.wall[s.n + '=' + l] = [P + t];
          L.signals.push({ id: P + t, node: d === 'R' ? a : b, dir: d, kind: 'block', name: s.n + ' ' + LONG[t] + ' 閉塞', gap: i }); });
        return;
      }
      var yd = YARD[i] || {}, E = [], NX = Object.assign({}, s.nodes); s.edges.forEach(function (e) {
        var w = s.n + '/' + e.k, th = /^([ABCD])l-\1r$/.exec(e.k); L.wall[w] = [];
        // 番線の無い通り抜けの線は、ホームの所を番線として切る
        if (th) { var t = nameOf(i, 'l', th[1]), y = e.pts[0][1], a = t + 'l', b = t + 'r'; NX[a] = [s.pf[0], y]; NX[b] = [s.pf[1], y]; [[e.a, a], [a, b, t], [b, e.b]].forEach(function (z) { var q = { k: z[2] || z[0] + '-' + z[1], a: z[0], b: z[1], pts: [NX[z[0]], NX[z[1]]], main: true, trk: z[2] }; q.id = q.k; E.push(q); L.wall[w].push(P + q.id); }); return; }
        var q = { k: e.k, id: e.k, a: e.a, b: e.b, pts: e.pts, over: e.over, main: e.main }; if (e.trk !== undefined) q.trk = q.id = trkName(i, e.row); if (yd[e.k]) { q.trk = q.id = yd[e.k]; q.yard = true; } E.push(q); L.wall[w].push(P + q.id);
      }); s = Object.assign({}, s, { nodes: NX }); Object.keys(NX).forEach(function (k) { L.nodes[P + k] = [NX[k][0], NX[k][1], i]; });
      E.forEach(function (e) { if (e.trk && !e.yard) { S.tracks.push(e.trk); if (!/^\d+$/.test(e.trk) || (i === 3 && e.trk === '9') || (i === 8 && /[16]/.test(e.trk)) || (i === 11 && 0) || (i === 29 && e.trk === '5')) S.nopf[e.trk] = 1; } if (e.yard) S.yards.push(P + e.id); });
      if (i === 15) S.nopf = {};
      // 転てつ器: 片側に 2 本ある節点。まっすぐ続く方が定位
      var sl = function (p, q) { return Math.sign(Math.round((q[1] - p[1]) * 100)); }, pt = {};
      Object.keys(s.nodes).forEach(function (n) {
        var Le = E.filter(function (e) { return e.b === n; }), Re = E.filter(function (e) { return e.a === n; }); if (Le.length < 2 && Re.length < 2) return;
        var two = Le.length > 1 ? Le : Re, st = (Le.length > 1 ? Re : Le)[0], stem = Le.length > 1 ? 'R' : 'L', dr = function (e, atB) { var p = e.pts; return atB ? sl(p[p.length - 2], p[p.length - 1]) : sl(p[0], p[1]); }, sd = st ? dr(st, stem === 'L') : 0, q = two.map(function (e) { return dr(e, stem === 'R'); }), nI = q[0] === sd ? 0 : q[1] === sd ? 1 : 0;
        pt[n] = { stem: stem, N: two[nI].k, R: two[1 - nI].k, NI: two[nI].id, RI: two[1 - nI].id, x: s.nodes[n][0], y: s.nodes[n][1], grp: n };
      });
      var root1 = function (n) { while (pt[n].grp !== n) n = pt[n].grp; return n; }, tie = function (a, b) { if (pt[a] && pt[b] && root1(a) !== root1(b)) pt[root1(b)].grp = root1(a); };
      // 交わる渡り線は、同じ軌道回路にして両方を同時に使えなくする
      E.forEach(function (e, a) { E.forEach(function (f, b) { if (b <= a || e.over || f.over || !cross(e.pts, f.pts)) return; var y = function (n) { return s.nodes[n][1]; }, did = 0; [[e.a, f.b], [e.b, f.a], [e.a, f.a], [e.b, f.b]].forEach(function (q) { if (!did || q[0] === e.b && q[1] === f.a) if (pt[q[0]] && pt[q[1]] && (y(q[0]) === y(q[1]))) { tie(q[0], q[1]); did = 1; } }); if (!did) throw new Error('交差 ' + s.n + ' ' + e.k + ' ' + f.k); }); });
      var num = 11, done = {};
      Object.keys(pt).sort(function (a, b) { return pt[a].x - pt[b].x || pt[a].y - pt[b].y; }).forEach(function (n) {
        if (done[n]) return; var p = pt[n], mate = Object.keys(pt).filter(function (m) { return m !== n && !done[m] && pt[m].R === p.R; })[0], g = [n].concat(mate ? [mate] : []), id = P + num; num++;
        g.forEach(function (m, k) { done[m] = 1; pt[m].id = id; pt[m].sfx = g.length > 1 ? 'イロ'[k] : ''; });
        L.points.push({ id: id, st: i, no: String(num - 1), ends: g.map(function (m) { return { node: P + m, stem: pt[m].stem, N: P + pt[m].NI, R: P + pt[m].RI }; }) });
      });
      var tn = function (n) { var q = pt[root1(n)]; return P + q.id.slice(3) + q.sfx + 'T'; };
      E.forEach(function (e) {
        var A = pt[e.a] && pt[e.a].stem === 'L' ? tn(e.a) : null, B = pt[e.b] && pt[e.b].stem === 'R' ? tn(e.b) : null, tc, dx = e.pts[e.pts.length - 1][0] - e.pts[0][0], y0 = e.pts[0][1];
        if (A && B) tc = A === B ? A : A + '|' + B; else tc = A || B || (e.trk ? P + e.trk + 'T' : pt[e.a] ? tn(e.a) : pt[e.b] ? tn(e.b) : P + (nameOf(i, dx && e.pts[0][0] < s.pf[0] ? 'l' : 'r', e.a[0]) || nameOf(i, 'r', e.b[0]) || e.k) + (e.pts[0][0] < s.pf[0] ? '左' : '右') + 'T');
        var ln = Object.keys(s.lv).filter(function (l) { return s.lv[l] === y0; })[0], base = VS[i] || 130, fast = !ln || i > 27 || (part(i, 'l') === 1 ? /[AD]/ : /[CD]/).test(ln), v = e.yard ? 25 : e.main ? Math.min(base, V[i][fast ? 0 : 1]) : e.over ? 75 : e.trk ? (ln ? Math.min(base, V[i][fast ? 0 : 1]) : 60) : Math.min(base, 60), o = { pts: e.pts, cut: 0.5 };
        if (e.trk && !e.yard) { o.plat = i; o.trk = e.trk; o.nopf = !!S.nopf[e.trk]; } if (e.yard) { o.yard = i; o.trk = e.trk; }
        L.edges.push([P + e.id, P + e.a, P + e.b, e.yard ? 300 : e.trk ? TRK(i) : Math.max(24, Math.round(dx * CELL)), tc, v, o]);
      });
      // 着点・信号機
      var no = 1, nl = 11, sig = function (R, n, kind, name, main, ln) { L.signals.push({ ln: ln, id: P + (R ? no : nl) + (R ? 'R' : 'L'), st: i, node: P + n, dir: R ? 'R' : 'L', kind: kind, name: name, no: (R ? no++ : nl++) + (R ? 'R' : 'L'), main: main }); }, B = BOUND[i] || {};
      E.forEach(function (e) { if (e.trk) L.exits.push({ id: P + e.trk, st: i, edge: P + e.id, label: /^\d/.test(e.trk) ? e.trk + '番線' : e.trk }); });
      ['l', 'r'].forEach(function (sd) { lanesAt(i, sd).forEach(function (l) {
        var d = dirOf(i, sd, l), inn = (d === 'R') === (sd === 'l'), nm = nameOf(i, sd, l), n = l + sd;
        if (inn) sig(d === 'R', n, 'home', LONG[nm] + '場内', 1, l); else L.exits.push({ id: P + l + d, st: i, node: P + n, dir: d, label: nm, ln: l, main: 1 });
        if ((i === 0 && sd === 'l') || (i === N - 1 && sd === 'r')) L.bounds.push({ id: P + 'X' + l, node: P + n, side: sd === 'l' ? 'L' : 'R', name: i ? '網干方' : '新大阪方', ln: l, main: 1, io: inn ? 'in' : 'out' });
      }); });
      Object.keys(B).forEach(function (k) { var b = B[k]; L.bounds.push({ id: P + k, node: P + k, side: b[0], name: b[1], depot: !!b[3], io: b[2] }); if (b[2] !== 'out') sig(b[0] === 'L', k, 'home', b[1] + (b[3] ? '出庫' : '場内'), 0, k); if (b[2] !== 'in') L.exits.push({ id: P + k, st: i, node: P + k, dir: b[0], label: b[1] }); });
      E.forEach(function (e) { if (!e.trk || e.yard) return; var t = /^\d/.test(e.trk) ? e.trk + '番線' : e.trk; sig(true, e.b, 'start', '下り' + t + '出発'); sig(false, e.a, 'start', '上り' + t + '出発'); });
      if (S.yards.length) E.forEach(function (e) { if (!e.trk || e.yard) return; var t = /^\d/.test(e.trk) ? e.trk + '番線' : e.trk; sig(true, e.b, 'shunt', t + '入換'); sig(false, e.a, 'shunt', t + '入換'); });
      E.forEach(function (e) { if (!e.yard) return; var left = !E.some(function (z) { return z.b === e.a; }); sig(left, left ? e.b : e.a, 'shunt', e.trk + '線入換'); });
    });
    // 駅間。約 600m ごとに閉塞
    var half = function (i, sd) { var s = SH[i]; return s.halt ? HALT / 2 : TRK(i) / 2 + CELL * (sd === 'r' ? s.w - s.pf[1] : s.pf[0]); };
    L.lanes = [];
    for (var i = 0; i < N - 1; i++) {
      var d = Math.round((SH[i + 1].km - SH[i].km) * 1000 - half(i, 'r') - half(i + 1, 'l')), n = Math.max(1, Math.round(d / 600)), W = L.lanes[i] = []; if (d < 80) throw new Error('駅間が短い ' + SH[i].n + ' ' + d);
      lanesAt(i, 'r').forEach(function (l) {
        if (SH[i + 1].lv[l] === undefined) return; var R = dirOf(i, 'r', l), t = nameOf(i, 'r', l), a = pre(i) + l + 'r', z = pre(i + 1) + l + 'l', last = a, y = SH[i + 1].lv[l], who = L.stations[i].name + '—' + L.stations[i + 1].name, v = V[i][/外|列|り/.test(t) ? 0 : 1]; W.push([l, LONG[t], R]);
        for (var k = 1; k <= n; k++) {
          var nn = k === n ? z : 'g' + i + l + k, id = 'g' + i + l + '_' + k; if (k < n) L.nodes[nn] = [k / n, y, -1 - i];
          L.edges.push([id, last, nn, Math.round(d / n), t + (i + 1) + '-' + k + 'T', v, { gap: i, f: [(k - 1) / n, k / n], row: y, lk: l, ln: l, dr: R }]);
          if (R === 'R') { if (k > 1 || SH[i].halt) L.signals.push({ id: t + (i + 1) + '-' + k, node: last, dir: 'R', kind: 'block', name: LONG[t] + ' ' + who + ' 第' + (n - k + 1) + '閉塞', gap: i }); }
          else if (k < n || SH[i + 1].halt) L.signals.push({ id: t + (i + 1) + '-' + k, node: nn, dir: 'L', kind: 'block', name: LONG[t] + ' ' + who + ' 第' + k + '閉塞', gap: i });
          last = nn;
        }
      });
    }
    L.big = true; L.pre = 1800; L.rule = RULE; L.planner = PLAN; L.css = 'jr'; L.board = 'BoardJR'; L.yard = 'YardJR'; L.home = 3; L.dia = [['大阪—兵庫', 0, 18], ['兵庫—西明石', 18, 28], ['西明石—姫路', 28, 39]];
    L.lname = LONG; L.V = V; L.nameOf = nameOf; L.dirOf = dirOf;
    return L;
  }
  if (node) module.exports = make(); else root.RS.netJR = make();
})(typeof window !== 'undefined' ? window : globalThis);
