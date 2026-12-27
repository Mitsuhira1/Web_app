/* 山陽新幹線(新大阪—岡山)の配線。形・並びは配線略図.net(Kitamato、CC BY 4.0、2024-03 の図)、番線の番号は REFERENCES.md。
 * 地上の信号機は無い(車内信号 ATC)。ここの「信号機」は、進路の始まりと閉塞の境で、列車はその先が開いているかだけを受け取る。
 * 軌道回路・閉塞の割り方・転てつ器の番号・曲線の速度・長さは推測。保守基地の線は略した。
 * 段: 数の小さい方が下り。R=下り本線 L=上り本線。l=京都方の端、r=博多方の端 */
(function (root) {
  'use strict';
  var node = typeof module === 'object' && module.exports, CELL = 55, TRK = 430, BLK = 1200;   // 1 ます・番線・閉塞の長さ(m)
  function S(n, km, tr, o) { return Object.assign({ n: n, km: km, tr: tr, y: { Rl: 1, Rr: 1, Ll: 2.2, Lr: 2.2 }, w: 18, pf: [6, 12], nodes: {}, ed: [], pl: [], stub: [], tag: [] }, o); }
  // 本線の外側に待避線のある駅の、京都方の渡りと分かれ
  var IN = { a1: [1, 1], b1: [1.9, 2.2], b2: [2.8, 2.2], a2: [3.7, 1], a3: [4.6, 1], b3: [4.6, 2.2] }, IE = ['Rl-a1', 'a1-a2', 'a1-b1', 'Ll-b1', 'b1-b2', 'b2-a2', 'a2-a3', 'b2-b3'];
  var ST = [
    S('新大阪', 0, { 0: '20', 1: '21', 2: '22', 3: '23', 4: '24', 5: '25', 6: '26', 7: '27' }, { y: { Rl: 3, Ll: 4, Rr: 2, Lr: 6 }, w: 32, pf: [8, 13], pl: [-0.4, 1.5, 3.5, 5.5, 7.4], v: 70,
      nodes: { f1: [0.2, 3], g1: [0.2, 4], f2: [1.5, 3], g2: [1.5, 4], h: [2.4, 3], k: [2.4, 4], j1: [4.4, 3], o1: [4.4, 4], j2: [5.6, 3], o2: [5.6, 4], i2: [4, 2], i1: [5.4, 1], q5: [4, 5], q6: [5.4, 6],
        n1: [14.4, 1], n2: [15.6, 2], a1: [16.4, 2], a2: [17.6, 2], b1: [16.4, 3], b2: [17.6, 3], c1: [15, 4], c2: [16.2, 4], d1: [15, 5], d2: [16.2, 5], m0: [14.4, 6], m1: [17, 6], m2: [18.2, 6], k1: [17, 5], k2: [18.2, 5],
        t1: [18.6, 3], t2: [17.8, 3.8], t3: [19.6, 3.8], u3: [20.6, 3.8], v1: [21.6, 4.6], w1: [19.2, 5.4], w2: [20.4, 5.4], x1: [20.4, 4.6], t9: [21.4, 3], u9: [21.6, 3.8], v9: [22.6, 4.6], w9: [21.6, 5.4], T1: [31, 3], T2: [31, 3.8], T3: [31, 4.6], T4: [31, 5.4] },
      ed: ['Rl-f1', 'f1-f2', 'Ll-g1', 'g1-g2', 'f1-g2', 'g1-f2', 'f2-h', 'h-i2', 'h-j1', 'g2-k', 'k-o1', 'k-q5', 'j1-j2', 'o1-o2', 'j1-o2', 'o1-j2', 'j2-3l', 'o2-4l', 'i2-2l', 'i2-i1', 'i1-1l', ['i1-0l', [6.4, 0]], 'q5-5l', 'q5-q6', 'q6-6l', ['q6-7l', [6.4, 7]],
        ['0r-n1', [13.4, 0]], '1r-n1', 'n1-n2', '2r-n2', 'n2-a1', 'a1-a2', 'a1-b2', 'b1-a2', 'b1-b2', '3r-b1', 'a2-Rr', 'b2-t1', 't1-t9', 't9-T1', 't1-t3', '4r-c1', '5r-d1', 'c1-c2', 'd1-d2', 'c1-d2', 'd1-c2', 'c2-t2', 't2-t3', 't3-u3', 'u3-u9', 'u9-T2', 'u3-v1', 'd2-k1', 'k1-k2', 'k1-m2', 'm1-k2', '6r-m0', ['7r-m0', [13.4, 7]], 'm0-m1', 'm1-m2', 'm2-Lr', 'k2-w1', 'w1-w2', 'w1-x1', 'x1-v1', 'v1-v9', 'v9-T3', 'w2-w9', 'w9-T4'],
      yard: { 't9-T1': '引1', 'u9-T2': '引2', 'v9-T3': '引3', 'w9-T4': '引4' }, stub: ['T1', 'T2', 'T3', 'T4'] }),
    S('新神戸', 32.6, { 1: '1', 2.2: '2' }, { w: 8, pf: [1, 7], pl: [0.45, 2.75], v: 200 }),
    S('西明石', 54.8, { 0: '11', 1: '下本', 2.2: '上本', 3.2: '12' }, { nodes: Object.assign({ a4: [13.4, 1], b4: [13.4, 2.2] }, IN), pl: [-0.42, 3.62], ed: IE.concat(['a3-1l', 'a3-0l', 'b3-2.2l', 'b3-3.2l', '1r-a4', '0r-a4', 'a4-Rr', '2.2r-b4', '3.2r-b4', 'b4-Lr']) }),
    S('姫路', 85.9, { '-1': '13', 0: '12', 1: '下本', 2.2: '上本', 3.2: '11' }, { w: 20, pf: [7, 13], pl: [-0.5, 3.62], nodes: Object.assign({ e: [5.6, 0], e2: [14.4, 0], a4: [15.4, 1], b4: [14.4, 2.2], a5: [16.4, 1], b5: [17.4, 2.2] }, IN),
      ed: IE.concat(['a3-1l', 'a3-e', 'e-0l', 'e--1l', 'b3-2.2l', 'b3-3.2l', '1r-a4', '0r-e2', '-1r-e2', 'e2-a4', 'a4-a5', 'a5-Rr', 'a5-b5', '2.2r-b4', '3.2r-b4', 'b4-b5', 'b5-Lr']) }),
    S('相生', 105.9, { 0: '11', 1: '下本', 2.2: '上本', 3.2: '12' }, { nodes: { a3: [4.6, 1], b3: [4.6, 2.2], a4: [13.4, 1], b4: [13.4, 2.2], b5: [14.6, 2.2], a5: [15.6, 1] }, pl: [-0.42, 3.62], ed: ['Rl-a3', 'a3-1l', 'a3-0l', 'Ll-b3', 'b3-2.2l', 'b3-3.2l', '1r-a4', '0r-a4', 'a4-a5', 'a5-Rr', '2.2r-b4', '3.2r-b4', 'b4-b5', 'b5-Lr', 'b5-a5'] }),
    S('岡山', 160.9, { 0: '21', 1: '22', 2.2: '23', 3.2: '24' }, { w: 24, pl: [0.5, 2.7], v: 120, nodes: Object.assign({ a4: [13.4, 1], b4: [13.4, 2.2], b5: [14.6, 2.2], a5: [15.6, 1], a6: [16.4, 1], b6: [17.4, 2.2], a7: [18.6, 1], b7: [18.6, 2.2], E1: [23, 0], E2: [23, 3.2] }, IN),
      ed: IE.concat(['a3-1l', 'a3-0l', 'b3-2.2l', 'b3-3.2l', '1r-a4', '0r-a4', 'a4-a5', 'a5-a6', 'a6-a7', 'a7-Rr', ['a7-E1', [19.6, 0]], '2.2r-b4', '3.2r-b4', 'b4-b5', 'b5-b6', 'b5-a5', 'a6-b6', 'b6-b7', 'b7-Lr', ['b7-E2', [19.6, 3.2]]]), stub: ['E1', 'E2'] })
  ];
  var LONG = { '下り': '下り本線', '上り': '上り本線' }, NM = { R: '下り', L: '上り' };
  // 駅間の最高速度(区間の始めから。[km まで, 速度])。新大阪—新神戸の低い値は、実際の所要時分に合うように置いた推測
  var V = [[[4, 170], [27, 230], [99, 170]], [[2, 230], [99, 300]], [[99, 300]], [[99, 300]], [[50, 300], [99, 230]]];
  function shape() {
    return ST.map(function (s, i) {
      var N = {}, E = []; ['Rl', 'Ll', 'Rr', 'Lr'].forEach(function (k) { N[k] = [k[1] === 'l' ? 0 : s.w, s.y[k]]; }); Object.keys(s.tr).forEach(function (k) { N[k + 'l'] = [s.pf[0], +k]; N[k + 'r'] = [s.pf[1], +k]; }); Object.assign(N, s.nodes);
      var add = function (k, pts, o) { var q = /^(-?[\w.]+?)-(-?[\w.]+)$/.exec(k); if (!q || !N[q[1]] || !N[q[2]]) throw new Error(s.n + ' ' + k); E.push(Object.assign({ k: k, a: q[1], b: q[2], pts: [N[q[1]]].concat(pts, [N[q[2]]]) }, o)); };
      s.ed.forEach(function (e, j) { var a = [].concat(e); if (s.ed.some(function (z, m) { return m < j && [].concat(z)[0] === a[0]; })) return; add(a[0], a.slice(1)); });
      if (!s.ed.length) [['Rl', '1l'], ['1r', 'Rr'], ['Ll', '2.2l'], ['2.2r', 'Lr']].forEach(function (q) { add(q[0] + '-' + q[1], []); });
      Object.keys(s.tr).forEach(function (k) { add(k + 'l-' + k + 'r', [], { trk: s.tr[k], row: +k }); });
      return Object.assign({ i: i }, s, { nodes: N, edges: E, inter: true });
    });
  }
  function cross(p, q) { for (var i = 1; i < p.length; i++) for (var j = 1; j < q.length; j++) { var a = p[i - 1], b = p[i], c = q[j - 1], d = q[j], den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(den) < 1e-9) continue; var u = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, v = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den; if (u > 0.02 && u < 0.98 && v > 0.02 && v < 0.98) return true; } return false; }
  var PLAN = node ? require('./plan-sanyo.js') : root.RS.planSanyo, RULE = {
    tk: '番線', code: 'SN', first: 17, kinds: ['こだま', 'さくら', 'のぞみ', '回送'], endK: { 5: '21' }, tsr: [170, 110, 70, 30], limp: 120,
    col: { 'のぞみ': '#c9a400', 'みずほ': '#d2691e', 'さくら': '#d8578c', 'ひかり': '#c0392b', 'こだま': '#1f5fc4' }, dwell: function (s) { return { 0: 100, 5: 65 }[s] || 50; },
    wind: { name: '加古川橋りょう', short: '加古川', gaps: [2], text: '西明石—姫路間 徐行 170キロ以下', on: 25, off: 22, v: 170 },
    // 駅間の支障。立体交差だけの線路なので、踏切の無い線の物
    site: { intrude: ['架線の飛来物', '架線に飛来物が付着していると、通過した列車から申告がありました。確認に向かいます'], body: ['線路内支障', '異音を感知し停車しました。線路の点検が終わるまで、運転を見合わせてください'] },
    via: {}, longVia: {}, same: true, open: ['01.XR', '06.XL'], turnOk: function () { return true; },
    depotName: { 5: '岡山支所' }, depotDir: 'R', depotOk: function (s) { return s === 5; }, depotIn: function () { return '06.E1'; }, depotOut: function (s, dir) { return s === 5 && dir === 'L' ? ['06.E2', '24'] : null; }, depotOutDir: 'L'
  };
  function make() {
    var SH = shape(), N = SH.length, L = { name: '山陽新幹線', stations: [], nodes: {}, edges: [], points: [], signals: [], exits: [], bounds: [], crossings: [], fk: [], yy: [], shape: SH, time: { start: 60, shunt: 40, turnout: 7, tcPick: 1.5 }, lanes: [] }, pre = function (i) { return '0' + (i + 1) + '.'; };
    SH.forEach(function (s, i) {
      var P = pre(i), T = { i: i, id: P, name: s.n, no: '', km: s.km, inter: true, tracks: [], nopf: {}, yards: [] }, E = s.edges; L.stations.push(T);
      E.forEach(function (e) { e.id = e.k; if (e.trk !== undefined) e.id = e.trk; if (s.yard && s.yard[e.k]) { e.trk = e.id = s.yard[e.k]; e.yard = true; T.yards.push(P + e.id); } else if (e.trk !== undefined) { T.tracks.push(e.trk); if (!/^\d/.test(e.trk)) T.nopf[e.trk] = 1; } }); T.tracks.sort();
      Object.keys(s.nodes).forEach(function (k) { L.nodes[P + k] = [s.nodes[k][0], s.nodes[k][1], i]; });
      // 転てつ器: まっすぐ続く方が定位
      var sl = function (p, q) { return Math.sign(Math.round((q[1] - p[1]) * 100)); }, pt = {};
      Object.keys(s.nodes).forEach(function (n) {
        var Le = E.filter(function (e) { return e.b === n; }), Re = E.filter(function (e) { return e.a === n; }); if (!Le.length && !Re.length) throw new Error('使っていない ' + s.n + ' ' + n); if (Le.length > 2 || Re.length > 2 || (Le.length > 1 && Re.length > 1)) throw new Error('分岐 ' + s.n + ' ' + n); if (Le.length < 2 && Re.length < 2) return;
        var two = Le.length > 1 ? Le : Re, st = (Le.length > 1 ? Re : Le)[0], stem = Le.length > 1 ? 'R' : 'L', dr = function (e, atB) { var p = e.pts; return atB ? sl(p[p.length - 2], p[p.length - 1]) : sl(p[0], p[1]); }, sd = st ? dr(st, stem === 'L') : 0, q = two.map(function (e) { return dr(e, stem === 'R'); }), nI = q[0] === sd ? 0 : q[1] === sd ? 1 : 0;
        pt[n] = { stem: stem, N: two[nI].k, R: two[1 - nI].k, NI: two[nI].id, RI: two[1 - nI].id, x: s.nodes[n][0], y: s.nodes[n][1], grp: n };
      });
      var root1 = function (n) { while (pt[n].grp !== n) n = pt[n].grp; return n; }, tie = function (a, b) { if (pt[a] && pt[b] && root1(a) !== root1(b)) pt[root1(b)].grp = root1(a); };
      E.forEach(function (e, a) { E.forEach(function (f, b) { if (b <= a || !cross(e.pts, f.pts)) return; tie(e.a, f.a); tie(e.a, e.b); tie(e.a, f.b); }); });   // 両渡りは 1 つの軌道回路
      var num = 11, done = {};
      Object.keys(pt).sort(function (a, b) { return pt[a].x - pt[b].x || pt[a].y - pt[b].y; }).forEach(function (n) {
        if (done[n]) return; var p = pt[n], mate = Object.keys(pt).filter(function (m) { return m !== n && !done[m] && pt[m].R === p.R; })[0], g = [n].concat(mate ? [mate] : []), id = P + num; num++;
        g.forEach(function (m, k) { done[m] = 1; pt[m].id = id; pt[m].sfx = g.length > 1 ? 'イロ'[k] : ''; });
        L.points.push({ id: id, st: i, no: String(num - 1), ends: g.map(function (m) { return { node: P + m, stem: pt[m].stem, N: P + pt[m].NI, R: P + pt[m].RI }; }) });
      });
      var tn = function (n) { var q = pt[root1(n)]; return P + q.id.slice(3) + q.sfx + 'T'; }, mainY = function (y) { return y === s.y.Rl || y === s.y.Ll || y === s.y.Rr || y === s.y.Lr; };
      E.forEach(function (e) {
        var A = pt[e.a] && pt[e.a].stem === 'L' ? tn(e.a) : null, B = pt[e.b] && pt[e.b].stem === 'R' ? tn(e.b) : null, tc, dx = e.pts[e.pts.length - 1][0] - e.pts[0][0], flat = e.pts.every(function (p) { return p[1] === e.pts[0][1]; });
        if (e.trk) tc = P + e.trk + (/^\d/.test(e.trk) ? '番線' : e.yard ? '線' : '線路');   // 転てつ器の回路と番号が重ならない名前
        else if (A && B) tc = A === B ? A : A + '|' + B; else tc = A || B || (pt[e.a] ? tn(e.a) : pt[e.b] ? tn(e.b) : P + (/^[RL]l$/.test(e.a) ? NM[e.a[0]] + '左' : /^[RL]r$/.test(e.b) ? NM[e.b[0]] + '右' : '引' + (T.yards.length) + '左') + 'T');
        var v = e.yard ? 45 : flat && mainY(e.pts[0][1]) ? s.v || 300 : i === 0 ? 70 : 80, o = { pts: e.pts, cut: 0.5 };
        if (e.trk && !e.yard) { o.plat = i; o.trk = e.trk; o.nopf = !!T.nopf[e.trk]; } if (e.yard) { o.yard = i; o.trk = e.trk; }
        L.edges.push([P + e.id, P + e.a, P + e.b, e.trk ? TRK : Math.max(30, Math.round(dx * CELL)), tc, v, o]);
      });
      // 進路の始まりと行き先
      var no = 1, nl = 11, sig = function (R, n, kind, name, main, ln) { L.signals.push({ ln: ln, id: P + (R ? no : nl) + (R ? 'R' : 'L'), st: i, node: P + n, dir: R ? 'R' : 'L', kind: kind, name: name, no: (R ? no++ : nl++) + (R ? 'R' : 'L'), main: main }); };
      E.forEach(function (e) { if (e.trk) L.exits.push({ id: P + e.trk, st: i, edge: P + e.id, label: /^\d/.test(e.trk) ? e.trk + '番線' : LONG[e.trk[0] + 'り'] && !e.yard ? LONG[e.trk[0] + 'り'] : e.trk }); });
      ['l', 'r'].forEach(function (sd) { ['R', 'L'].forEach(function (l) {
        var inn = (l === 'R') === (sd === 'l'), n = l + sd; if (inn) sig(l === 'R', n, 'home', LONG[NM[l]] + '場内', 1, l); else L.exits.push({ id: P + l + sd, st: i, node: P + n, dir: l, label: NM[l], ln: l, main: 1 });
        if ((i === 0 && sd === 'l') || (i === N - 1 && sd === 'r')) L.bounds.push({ id: P + 'X' + l, node: P + n, side: sd === 'l' ? 'L' : 'R', name: i ? '博多方' : '京都方', ln: l, main: 1, io: inn ? 'in' : 'out' });
      }); });
      if (i === N - 1) [['E1', '岡山支所入'], ['E2', '岡山支所出']].forEach(function (q) { L.bounds.push({ id: P + q[0], node: P + q[0], side: 'R', name: q[1], depot: true, io: 'io' }); sig(false, q[0], 'home', '岡山支所 出庫', 0, q[0]); L.exits.push({ id: P + q[0], st: i, node: P + q[0], dir: 'R', label: q[1].slice(2) }); });
      E.forEach(function (e) { if (!e.trk || e.yard) return; var t = /^\d/.test(e.trk) ? e.trk + '番線' : LONG[e.trk[0] + 'り']; sig(true, e.b, 'start', '下り ' + t + ' 出発'); sig(false, e.a, 'start', '上り ' + t + ' 出発'); });
      if (T.yards.length) { E.forEach(function (e) { if (!e.trk || e.yard) return; sig(true, e.b, 'shunt', e.trk + '番線 入換'); }); E.forEach(function (e) { if (e.yard) sig(false, e.a, 'shunt', e.trk + '線 入換'); }); }
    });
    // 駅間
    var half = function (i, sd) { var s = SH[i]; return TRK / 2 + CELL * (sd === 'r' ? s.w - s.pf[1] : s.pf[0]); };
    for (var i = 0; i < N - 1; i++) {
      var d = Math.round((SH[i + 1].km - SH[i].km) * 1000 - half(i, 'r') - half(i + 1, 'l')), n = Math.round(d / BLK); L.lanes[i] = [['R', LONG['下り'], '下り'], ['L', LONG['上り'], '上り']];
      ['R', 'L'].forEach(function (l) {
        var a = pre(i) + l + 'r', z = pre(i + 1) + l + 'l', last = a, t = NM[l], who = SH[i].n + '—' + SH[i + 1].n;
        for (var k = 1; k <= n; k++) {
          var nn = k === n ? z : 'g' + i + l + k, km = d * (k - .5) / n / 1000, v = V[i].filter(function (q) { return km < q[0]; })[0][1]; if (k < n) L.nodes[nn] = [k / n, l === 'R' ? 1 : 2.2, -1 - i];
          L.edges.push(['g' + i + l + '_' + k, last, nn, Math.round(d / n), t + (i + 1) + '-' + k + 'T', v, { gap: i, f: [(k - 1) / n, k / n], lk: l, ln: l, dr: l }]);
          if (l === 'R') { if (k > 1) L.signals.push({ id: t + (i + 1) + '-' + k, node: last, dir: 'R', kind: 'block', name: LONG[t] + ' ' + who + ' ' + k + '閉塞', gap: i }); }
          else if (k < n) L.signals.push({ id: t + (i + 1) + '-' + k, node: nn, dir: 'L', kind: 'block', name: LONG[t] + ' ' + who + ' ' + k + '閉塞', gap: i });
          last = nn;
        }
      });
    }
    /* き電区分。変電所(SS)と き電区分所(SP)の間ごと。場所と数は推測 [名前, 始めの km, 終わりの km] */
    var fk = [-9, 21, 41, 62, 82, 102, 124, 146, 199], fn = ['新大阪SS', '六甲SP', '新神戸SS', '西明石SP', '加古川SS', '姫路SP', '相生SS', '三石SP', '岡山SS']; L.feed = []; for (i = 0; i < 8; i++) L.feed.push({ id: i, name: fn[i] + '—' + fn[i + 1], a: fk[i], b: fk[i + 1] });
    L.feedOf = function (e) { var km = e.gap !== undefined ? SH[e.gap].km + (SH[e.gap + 1].km - SH[e.gap].km) * (e.f[0] + e.f[1]) / 2 : e.bound ? (e.bound.slice(0, 2) === '01' ? -1 : 162) : SH[+e.id.slice(0, 2) - 1].km; for (var q = 0; q < 8; q++) if (km < fk[q + 1]) return q; return 7; };
    L.atc = true; L.vtop = 300; L.ctl = 11000; L.approach = 5; L.perf = { v: 300, a: 0.72, vb: 33, b: 0.72, eb: 0.9, r0: 0.012, r2: 0.0000155 };
    L.big = true; L.pre = 3600; L.rule = RULE; L.planner = PLAN; L.css = 'jr sn'; L.board = 'BoardSanyo'; L.yard = 'YardJR'; L.home = 0; L.dia = [['新大阪—岡山', 0, 5]]; L.lname = LONG;
    return L;
  }
  if (node) module.exports = make(); else root.RS.netSanyo = make();
})(typeof window !== 'undefined' ? window : globalThis);
