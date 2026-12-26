/* 阪急神戸本線(大阪梅田—神戸三宮)の配線。形は配線略図.net の図、駅の説明とキロ程は Wikipedia(REFERENCES.md)。
 * 駅ごとに [横, 段] のます目で書く。段 0=下り本線、1=上り本線。右=神戸方。斜めの線は必ず横 1・段 1 の傾き。
 * 軌道回路・転てつ器の番号・信号機は、この形から作る(番号と閉塞の割り方・長さは推測)。 */
(function (root) {
  'use strict';
  // 停留所(分岐器なし)
  function halt() { return { w: 10, pf: [1, 9], nodes: { Dl: [0, 0], Dr: [10, 0], Ul: [0, 1], Ur: [10, 1] }, tracks: { '1': ['Dl', 'Dr'], '2': ['Ul', 'Ur'] }, edges: [] }; }
  // 園田・六甲(両側に待避線、大阪方に渡り線)
  function pass() {
    return { w: 18, pf: [6, 14],
      nodes: { Dl: [0, 0], x1: [2.5, 0], p1: [4, 0], '2l': [6, 0], '2r': [14, 0], p2: [16, 0], Dr: [18, 0], '1l': [6, -1], '1r': [14, -1],
        Ul: [0, 1], y1: [1.5, 1], q1: [4, 1], '3l': [6, 1], '3r': [14, 1], q2: [16, 1], Ur: [18, 1], '4l': [6, 2], '4r': [14, 2] },
      tracks: { '1': ['1l', '1r'], '2': ['2l', '2r'], '3': ['3l', '3r'], '4': ['4l', '4r'] },
      edges: ['Dl-x1', 'x1-p1', 'p1-2l', '2r-p2', 'p2-Dr', ['p1-1l', [5, -1]], ['1r-p2', [15, -1]], 'Ul-y1', 'y1-q1', 'q1-3l', '3r-q2', 'q2-Ur', ['q1-4l', [5, 2]], ['4r-q2', [15, 2]], 'y1-x1'] };
  }
  var ST = [
    { n: '大阪梅田', km: 0, end: 'L', w: 17, pf: [0, 8], // 7〜9 号線。1〜6 号線は宝塚・京都線
      nodes: { '9l': [0, -1], '9r': [8, -1], '8l': [0, 0], '8r': [8, 0], '7l': [0, 1], '7r': [8, 1], a: [9, -1], c: [9, 0], d: [10, -1], b: [10, 0], e: [10.5, 1], g: [12.5, -1], r: [13, 1], Dr: [17, 0], Ur: [17, 1] },
      tracks: { '9': ['9l', '9r'], '8': ['8l', '8r'], '7': ['7l', '7r'] },
      edges: ['9r-a', 'a-d', 'a-b', '8r-c', 'c-b', 'c-d', ['b-r', [12, 0]], '7r-e', 'e-r', 'e-g', 'd-g', ['g-Dr', [13.5, -1], [14.5, 0]], 'r-Ur'],
      same: [['a', 'd'], ['b', 'c'], ['e', 'r']], cut: { 'e-g': 0.65 }, vD: 60, vU: 60 },
    Object.assign(halt(), { n: '中津', km: 0.9, isl: 1 }),
    { n: '十三', km: 2.4, w: 17, pf: [7, 15], // 9 号線=引込線。京都線・宝塚線の線路は略
      nodes: { Dl: [0, 0], j: [5.5, 0], '1l': [7, 0], '1r': [15, 0], Dr: [17, 0], Ul: [0, 1], u: [5.5, 1], '2l': [7, 1], '2r': [15, 1], Ur: [17, 1], '9l': [0, 1.5], '9r': [3.6, 1.5], m: [4, 1.5] },
      tracks: { '1': ['1l', '1r'], '2': ['2l', '2r'] }, yard: { '9': ['9l', '9r', 200] },
      edges: ['Dl-j', 'j-1l', '1r-Dr', 'Ul-u', 'u-2l', '2r-Ur', '9r-m', 'm-j', ['m-u', [5, 1.5]]], same: [['m', 'u']], vD: 70, vU: 70 },
    Object.assign(halt(), { n: '神崎川', km: 4.1 }),
    Object.assign(pass(), { n: '園田', km: 7.2, deco: [[[1, -0.5], [4.5, -0.5]]] }),
    { n: '塚口', km: 10.2, w: 15, pf: [5.5, 13.5],
      nodes: { Dl: [0, 0], x: [2.5, 0], '1l': [5.5, 0], '1r': [13.5, 0], Dr: [15, 0], Ul: [0, 1], y: [1.5, 1], '2l': [5.5, 1], '2r': [13.5, 1], Ur: [15, 1] },
      tracks: { '1': ['1l', '1r'], '2': ['2l', '2r'] }, edges: ['Dl-x', 'x-1l', '1r-Dr', 'Ul-y', 'y-2l', '2r-Ur', 'y-x'],
      deco: [[[2.5, 1], [3.5, 2], [13.5, 2]]], tag: [['伊丹線', 13.5, 2]] },
    Object.assign(halt(), { n: '武庫之荘', km: 12.3 }),
    { n: '西宮北口', km: 15.6, w: 29, pf: [12.5, 20.5],
      nodes: { Dl: [0, 0], a1: [1, 0], a2: [2, 1], b1: [5.5, 0], r1: [10, 0], w2: [12, 0], '2l': [12.5, 0], '2r': [20.5, 0], f1: [21.5, 0], f3: [22.5, 0], f2: [23.5, 0], Tl: [23.9, 0], Tr: [26, 0],
        '1l': [12.5, -1], '1r': [20.5, -1], e1: [22.5, -1], Dr: [29, 0],
        Ul: [0, 1], s1: [7, 1], s2: [7.5, 1], r4: [10, 1], v1: [11, 1], '3l': [12.5, 1], '3r': [20.5, 1], k1: [21.5, 1], l1: [23.5, 1], Ur: [29, 1],
        '4l': [12.5, 2], '4r': [20.5, 2], h1: [21.5, 2], W1: [3, 2.5], W2: [5, 2.5], t1: [7, 1.5], t2: [7.5, 1.5], i: [8.5, 1.5], z: [10.5, 1.5], IM: [9.5, 2.5] },
      tracks: { '1': ['1l', '1r'], '2': ['2l', '2r'], '3': ['3l', '3r'], '4': ['4l', '4r'] }, yard: { '折返': ['Tl', 'Tr', 220] },
      edges: ['Dl-a1', 'a1-b1', 'a1-a2', 'b1-r1', 'r1-w2', 'w2-2l', ['r1-1l', [11, -1]], '2r-f1', 'f1-f3', 'f3-f2', 'f2-Tl', '1r-e1', 'f1-e1', ['e1-Dr', [27, -1], [28, 0]],
        'Ul-a2', 'a2-s1', 's1-s2', 's2-r4', 'r4-v1', 'v1-3l', 'v1-w2', '3r-k1', 'k1-l1', 'k1-f3', 'l1-Ur', ['z-4l', [11, 2]], 'r4-z', '4r-h1', ['h1-l1', [22.5, 2]], 'h1-f2',
        'W1-b1', ['W2-t1', [6, 1.5]], 't1-t2', 't1-s2', 's1-t2', 't2-i', 'i-z', 'i-IM'],
      same: [['h1', 'k1', 'l1'], ['s1', 's2'], ['t1', 't2']], cut: { 'h1-f2': 0.6, 'W1-b1': 0.75 }, tc: { 'a2-s1': 'U入', 'W1-b1': 'U入|b1' }, len: { 'W1-b1': 160, 'W2-t1': 160, 'i-IM': 160 },
      bounds: { W1: ['L', '西宮車庫', 'R'], W2: ['L', '西宮車庫', 'L'], IM: ['R', '今津北線', 'L'] }, deco: [[[2, -0.5], [10.5, -0.5]]], tag: [['西宮車庫', 0.4, 2.5], ['今津線', 10.4, 2.5]], vD: 100, vU: 100 },
    { n: '夙川', km: 18.3, w: 14, pf: [1.5, 9.5],
      nodes: { Dl: [0, 0], '1l': [1.5, 0], '1r': [9.5, 0], x: [12, 0], Dr: [14, 0], Ul: [0, 1], '2l': [1.5, 1], '2r': [9.5, 1], y: [11, 1], Ur: [14, 1] },
      tracks: { '1': ['1l', '1r'], '2': ['2l', '2r'] }, edges: ['Dl-1l', '1r-x', 'x-Dr', 'Ul-2l', '2r-y', 'y-Ur', 'y-x'],
      deco: [[[10, 1], [11, 2], [14, 2]]], tag: [['甲陽線', 14, 2]] },
    Object.assign(halt(), { n: '芦屋川', km: 21 }), Object.assign(halt(), { n: '岡本', km: 23.4 }), Object.assign(halt(), { n: '御影', km: 25.6, vD: 90, vU: 90 }),
    Object.assign(pass(), { n: '六甲', km: 27.4, nopf: { '2': 1, '3': 1 }, vD: 105, vU: 105 }),
    Object.assign(halt(), { n: '王子公園', km: 29.2 }), Object.assign(halt(), { n: '春日野道', km: 30.7, isl: 1, vD: 95, vU: 95 }),
    { n: '神戸三宮', km: 32.3, w: 20, pf: [6, 14],
      nodes: { Dl: [0, 0], d1: [1.5, 0], d2: [2.5, 0], '1l': [6, 0], '1r': [14, 0], d3: [17, 0], d4: [18, 0], Dr: [20, 0], Ul: [0, 1], u1: [1.5, 1], u2: [2.5, 1], v: [3.5, 1], '2l': [6, 1], '2r': [14, 1], w: [16, 1], u3: [17, 1], u4: [18, 1], Ur: [20, 1], '3l': [6, 2], '3r': [14, 2] },
      tracks: { '1': ['1l', '1r'], '2': ['2l', '2r'], '3': ['3l', '3r'] },
      edges: ['Dl-d1', 'd1-d2', 'd2-1l', 'd1-u2', 'u1-d2', 'Ul-u1', 'u1-u2', 'u2-v', 'v-2l', ['v-3l', [4.5, 2]], '1r-d3', 'd3-d4', 'd4-Dr', '2r-w', ['3r-w', [15, 2]], 'w-u3', 'u3-u4', 'u4-Ur', 'd3-u4', 'u3-d4'],
      same: [['d1', 'd2'], ['u1', 'u2'], ['d3', 'd4'], ['u3', 'u4']], vD: 60, vU: 60, out: '新開地' }
  ];
  // 駅間の最高速度(十三—西宮北口 115、ほか 110。梅田—十三・御影の手前・三宮の手前は曲線)
  var LV = [70, 75, 100, 115, 115, 115, 115, 110, 110, 110, 90, 105, 105, 100, 85];

  /* この路線だけの決まり(運用・放送・盤の区切り)。計算と画面の部品は、ここを見て動く */
  var RULE = {
    tk: '号線', code: 'KB', first: 7, kinds: ['普通', '特急', '回送'], endK: { 15: '2' }, dwell: function (s) { return s === 2 || s === 7 ? 27 : 17; },
    wind: { name: '神崎川橋りょう', short: '神崎川', gaps: [2, 3], text: '十三—園田間 徐行 45キロ以下' },
    via: { '7L': ['08.折返', 'R', '2', '3'], '2L': ['03.9', 'L', '1', '2'] }, longVia: { 7: ['R', '08.折返', '4'] }, open: ['16.XU'],
    turnOk: function (s, k) { return !/[23]/.test(k) || s === 15; },
    depotName: { 7: '西宮車庫' }, depotOk: function (s, k) { return s === 7 && (!k || /[34]/.test(k)); },
    depotIn: function (s, p, z) { var in4 = z.aa && /[34]/.test(z.k); if (!z.aa) z.k = p.dir === 'R' ? '1' : '4'; return p.dir === 'R' && !in4 ? '08.W1' : '08.W2'; },
    depotOut: function (s, dir) { return s !== 7 ? null : dir === 'R' ? ['08.W1', '1'] : ['08.W2', '4']; },
    refit: function (s, k, o) { if (s === 7 && o.x === '08.W1' && /[34]/.test(k)) o.x = '08.W2'; }   // 3・4号線からの入庫は車庫2へ
  };
  function make() {
    var L = { name: '神戸線', stations: [], nodes: {}, edges: [], points: [], signals: [], exits: [], bounds: [], crossings: [], fk: [], yy: [], shape: ST, time: { start: 30, shunt: 30, turnout: 5, tcPick: 1.5 } };
    var pre = function (i) { return String(i + 1).padStart(2, '0') + '.'; };
    ST.forEach(function (s, i) {
      var P = pre(i), N = function (k) { return P + k; }, inter = !!(s.edges.length);
      var S = { i: i, id: P, name: s.n, no: 'HK-' + String(i + 1).padStart(2, '0'), km: s.km, inter: inter, tracks: Object.keys(s.tracks), nopf: s.nopf || {}, yards: Object.keys(s.yard || {}).map(N) }; L.stations.push(S);
      Object.keys(s.nodes).forEach(function (k) { L.nodes[N(k)] = [s.nodes[k][0], s.nodes[k][1], i]; });
      var v = { 0: s.vD || LV[Math.min(i, 14)], 1: s.vU || LV[Math.min(i, 14)] };
      // 線を集める
      var E = s.edges.map(function (e) { var a = Array.isArray(e) ? e : [e], q = a[0].split('-'), pts = [s.nodes[q[0]]].concat(a.slice(1), [s.nodes[q[1]]]); return { k: a[0], a: q[0], b: q[1], pts: pts }; });
      Object.keys(s.tracks).concat(Object.keys(s.yard || {})).forEach(function (t) { var q = s.tracks[t] || s.yard[t]; E.push({ k: t, a: q[0], b: q[1], pts: [s.nodes[q[0]], s.nodes[q[1]]], trk: t, yard: !s.tracks[t], len: q[2] }); });
      // 転てつ器: 片側に 2 本ある節点。まっすぐ続く方が定位
      var sl = function (p, q) { return Math.sign(Math.round((q[1] - p[1]) * 100)); }, pt = {};
      Object.keys(s.nodes).forEach(function (n) {
        var Le = E.filter(function (e) { return e.b === n; }), Re = E.filter(function (e) { return e.a === n; });
        if (Le.length < 2 && Re.length < 2) return; if (Le.length > 1 && Re.length > 1) throw new Error('両側分岐 ' + N(n));
        var stem = Le.length > 1 ? 'R' : 'L', two = Le.length > 1 ? Le : Re, st = (Le.length > 1 ? Re : Le)[0], dirOf = function (e, atB) { var p = e.pts; return atB ? sl(p[p.length - 2], p[p.length - 1]) : sl(p[0], p[1]); };
        var sd = dirOf(st, stem === 'L'), q = two.map(function (e) { return dirOf(e, stem === 'R'); }), nI = q[0] === sd ? 0 : q[1] === sd ? 1 : 0;
        pt[n] = { n: n, stem: stem, N: two[nI].k, R: two[1 - nI].k, x: s.nodes[n][0], grp: n };
      });
      (s.same || []).forEach(function (g) { g.forEach(function (n) { pt[n].grp = g[0]; }); });
      // 渡り線の両端は同じ番号(同時に転換)
      var num = 11, done = {};
      Object.keys(pt).sort(function (a, b) { return pt[a].x - pt[b].x || s.nodes[a][1] - s.nodes[b][1]; }).forEach(function (n) {
        if (done[n]) return; var p = pt[n], mate = Object.keys(pt).filter(function (m) { return m !== n && !done[m] && pt[m].R === p.R; })[0], id = P + num; num++;
        var g = [n].concat(mate ? [mate] : []); g.forEach(function (m, k) { done[m] = 1; pt[m].id = id; pt[m].sfx = g.length > 1 ? 'イロ'[k] : ''; });
        L.points.push({ id: id, st: i, no: String(num - 1), ends: g.map(function (m) { return { node: N(m), stem: pt[m].stem, N: P + pt[m].N, R: P + pt[m].R }; }) });
      });
      // 軌道回路
      var tn = function (n) { var q = pt[pt[n].grp]; return P + q.id.slice(3) + q.sfx + 'T'; }, fixT = function (x) { return s.nodes[x] ? tn(x) : P + x + 'T'; };
      E.forEach(function (e) {
        var A = pt[e.a] && pt[e.a].stem === 'L' ? tn(e.a) : null, B = pt[e.b] && pt[e.b].stem === 'R' ? tn(e.b) : null, tc, dx = e.pts[e.pts.length - 1][0] - e.pts[0][0], row = e.pts[0][1] === e.pts[e.pts.length - 1][1] ? e.pts[0][1] : null;
        if (s.tc && s.tc[e.k]) tc = s.tc[e.k].split('|').map(fixT).join('|');
        else if (A && B) tc = A === B ? A : A + '|' + B; else tc = A || B || (e.trk ? P + e.trk + 'T' : pt[e.a] ? tn(e.a) : pt[e.b] ? tn(e.b) : P + (e.pts[0][1] < 0.6 ? '下' : '上') + (e.pts[0][0] < s.pf[0] ? '左' : '右') + 'T');
        var main = row === 0 || row === 1, sp = main ? v[row] : 45, o = { pts: e.pts, cut: (s.cut || {})[e.k] || 0.5 };
        if (row === null && Math.min(e.pts[0][1], e.pts[e.pts.length - 1][1]) === -1 && e.b === 'Dr') sp = i ? 90 : 45;   // 西宮北口 1 号線の先・梅田の出口
        if (e.trk && !e.yard) { o.plat = i; o.trk = e.trk; o.nopf = !!(s.nopf || {})[e.trk]; if (i === 7 && e.trk !== '4') sp = 70; } if (e.yard) { o.yard = i; o.trk = e.trk; }
        L.edges.push([P + e.k, N(e.a), N(e.b), e.len || (s.len || {})[e.k] || (e.trk ? 200 : Math.max(20, Math.round(dx * 45))), tc, e.yard ? 25 : sp, o]);
      });
      // 駅の外との境
      Object.keys(s.bounds || {}).forEach(function (k) { var b = s.bounds[k]; L.bounds.push({ id: P + k, node: N(k), side: b[0], name: b[1], run: b[2], depot: b[1] === '西宮車庫' }); });
      if (i === 15) { L.bounds.push({ id: P + 'XD', node: N('Dr'), side: 'R', name: s.out }, { id: P + 'XU', node: N('Ur'), side: 'R', name: s.out }); }
      if (!inter) return;
      // 着点
      E.forEach(function (e) { if (e.trk) L.exits.push({ id: P + e.trk, st: i, edge: P + e.k, label: e.yard ? e.trk + (e.trk === '9' ? '号線' : '') : e.trk + '号線' }); });
      if (i < 15) L.exits.push({ id: P + 'DR', st: i, node: N('Dr'), dir: 'R', main: 1, label: ST[i + 1].n + '方' }); else L.exits.push({ id: P + 'DR', st: i, node: N('Dr'), dir: 'R', main: 1, label: s.out + '方' });
      if (i > 0) L.exits.push({ id: P + 'UL', st: i, node: N('Ul'), dir: 'L', main: 1, label: ST[i - 1].n + '方' });
      Object.keys(s.bounds || {}).forEach(function (k) { var b = s.bounds[k]; if (b[0] === 'L') L.exits.push({ id: P + k, st: i, node: N(k), dir: 'L', label: k === 'W1' ? '車庫1' : '車庫2' }); });
      // 信号機。右向き(下り)=R、左向き=L
      var no = 1, nl = 11, sig = function (k, n, d, kind, name) { L.signals.push({ id: P + k, st: i, node: N(n), dir: d, kind: kind, name: name, no: k, main: kind === 'home' && /^[DU]/.test(n) ? 1 : 0 }); };
      if (i > 0) sig(no++ + 'R', 'Dl', 'R', 'home', '下り場内');
      Object.keys(s.bounds || {}).forEach(function (k) { if (s.bounds[k][0] === 'L') sig(no++ + 'R', k, 'R', 'home', '車庫' + (k === 'W1' ? 1 : 2) + '出庫'); });
      sig(nl++ + 'L', 'Ur', 'L', 'home', '上り場内');
      Object.keys(s.bounds || {}).forEach(function (k) { if (s.bounds[k][0] === 'R') sig(nl++ + 'L', k, 'L', 'home', '今津連絡線場内'); });
      Object.keys(s.tracks).forEach(function (t) { sig(no++ + 'R', s.tracks[t][1], 'R', 'start', '下り' + t + '号線出発'); if (i) sig(nl++ + 'L', s.tracks[t][0], 'L', 'start', '上り' + t + '号線出発'); });
      Object.keys(s.tracks).forEach(function (t) { sig(no++ + 'R', s.tracks[t][1], 'R', 'shunt', t + '号線入換'); if (i) sig(nl++ + 'L', s.tracks[t][0], 'L', 'shunt', t + '号線入換'); });
      Object.keys(s.yard || {}).forEach(function (t) { if (t === '9') sig(no++ + 'R', s.yard[t][1], 'R', 'shunt', '9号線入換'); else sig(nl++ + 'L', s.yard[t][0], 'L', 'shunt', '折返し線入換'); });
    });
    // 駅間。約 600m ごとに閉塞信号機
    var hw = function (i, side) { var s = ST[i], c = (s.pf[0] + s.pf[1]) / 2, x = side === 'R' ? s.w - s.pf[1] : s.pf[0]; return 100 + x * 45 * (s.edges.length ? 1 : 0) + (s.edges.length ? 0 : 0); };
    for (var i = 0; i < 15; i++) {
      var d = Math.round((ST[i + 1].km - ST[i].km) * 1000 - hw(i, 'R') - hw(i + 1, 'L')), n = Math.max(1, Math.round(d / 600));
      [['D', 'Dr', 'Dl', 0, '下'], ['U', 'Ur', 'Ul', 1, '上']].forEach(function (q) {
        var a = pre(i) + q[1], z = pre(i + 1) + q[2], last = a;
        for (var k = 1; k <= n; k++) {
          var nn = k === n ? z : 'g' + i + q[0] + k; if (k < n) L.nodes[nn] = [k / n, q[3], -1 - i];
          var id = 'g' + i + q[0] + '_' + k; L.edges.push([id, last, nn, Math.round(d / n), q[4] + (i + 1) + '-' + k + 'T', LV[i], { gap: i, f: [(k - 1) / n, k / n], row: q[3], lk: q[3] ? 'L' : 'R' }]);
          if (q[0] === 'D') { if (k > 1 || !ST[i].edges.length) L.signals.push({ id: 'D' + i + '_' + k, node: last, dir: 'R', kind: 'block', name: '下り' + ST[i].n + '—' + ST[i + 1].n + ' 第' + (n - k + 1) + '閉塞', gap: i }); }
          else if (k < n || !ST[i + 1].edges.length) L.signals.push({ id: 'U' + i + '_' + k, node: nn, dir: 'L', kind: 'block', name: '上り' + ST[i].n + '—' + ST[i + 1].n + ' 第' + k + '閉塞', gap: i });
          last = nn;
        }
      });
      if (!ST[i].edges.length) { L.signals.push({ id: 'D' + i + '_s', node: pre(i) + 'Dl', dir: 'R', kind: 'block', name: ST[i].n + ' 下り閉塞', gap: i }, { id: 'U' + i + '_s', node: pre(i) + 'Ur', dir: 'L', kind: 'block', name: ST[i].n + ' 上り閉塞', gap: i }); }
    }
    L.lanes = ST.slice(1).map(function () { return [['R', '下り線', 'R', '下り'], ['L', '上り線', 'L', '上り']]; });
    L.rule = RULE;
    ['7', '8', '9'].forEach(function (t) { L.yy.push('01.' + t); });
    return L;
  }
  if (typeof module === 'object' && module.exports) module.exports = make(); else (root.RS = root.RS || {}).layout = make();
})(typeof window !== 'undefined' ? window : globalThis);
