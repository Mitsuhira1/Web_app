/* 配線データから、線路のつながり(グラフ)を作る。画面には触らない。 */
(function (root) {
  'use strict';
  function build(L) {
    var g = { nodes: {}, edges: {}, points: {}, signals: {}, exits: {}, tcs: {}, sigAt: {}, ptAt: {}, xAt: {}, bounds: {} };
    Object.keys(L.nodes).forEach(function (k) { g.nodes[k] = { id: k, x: L.nodes[k][0], y: L.nodes[k][1], L: [], R: [] }; });
    function add(id, a, b, len, tc, v, o) {
      var e = Object.assign({}, o || {}, { id: id, a: a, b: b, len: len, tc: tc, v: v });
      g.edges[id] = e; g.nodes[a].R.push(id); g.nodes[b].L.push(id);
      if (tc) (g.tcs[tc] = g.tcs[tc] || { id: tc, edges: [] }).edges.push(id);
    }
    /* 折れ線を横の割合 f で 2 つに切る(線の形は駅のます目。横は必ず増える) */
    function cutPts(p, f) {
      var X = p[0][0] + (p[p.length - 1][0] - p[0][0]) * f, i = 1; while (p[i][0] < X) i++;
      var q = [X, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * (X - p[i - 1][0]) / (p[i][0] - p[i - 1][0])];
      return [p.slice(0, i).concat([q]), [q].concat(p[i][0] === X ? p.slice(i + 1) : p.slice(i))];
    }
    var split = {};
    L.edges.forEach(function (d) {
      var t = d[4].split('|'), o = d[6] || {};
      if (t.length === 1) { add(d[0], d[1], d[2], d[3], t[0], d[5], o); return; }
      var m = 'm_' + d[0], c = cutPts(o.pts, o.cut), q = c[1][0];
      g.nodes[m] = { id: m, x: q[0], y: q[1], L: [], R: [] };
      add(d[0] + '<', d[1], m, d[3] * o.cut, t[0], d[5], Object.assign({}, o, { pts: c[0] })); add(d[0] + '>', m, d[2], d[3] * (1 - o.cut), t[1], d[5], Object.assign({}, o, { pts: c[1] })); split[d[0]] = 1;
    });
    L.points.forEach(function (p) {
      var q = g.points[p.id] = { id: p.id, st: p.st, ends: [], tcs: [] };
      p.ends.forEach(function (n, i) {
        // 根元の反対側の線。分けた線は、この分岐器に近い方の半分を使う
        var side = n.stem === 'L' ? '<' : '>', fix = function (e) { return split[e] ? e + side : e; };
        var end = { p: p.id, i: i, node: n.node, stem: n.stem, N: fix(n.N), R: fix(n.R) }; q.ends.push(end); g.ptAt[n.node] = end;
        var tc = g.edges[end.N].tc; if (g.edges[end.R].tc !== tc) throw new Error('転てつ器 ' + p.id + ' の軌道回路が違う');
        if (q.tcs.indexOf(tc) < 0) q.tcs.push(tc);
      });
    });
    L.signals.forEach(function (s) { g.signals[s.id] = s; (g.sigAt[s.node + s.dir] = g.sigAt[s.node + s.dir] || []).push(s); });
    L.exits.forEach(function (x) { g.exits[x.id] = x; });
    L.bounds.forEach(function (b) {
      g.bounds[b.id] = b; var id = 'out_' + b.id, m = 'N_' + b.id, n = g.nodes[b.node];
      g.nodes[m] = { id: m, x: n.x, y: n.y, L: [], R: [], virtual: true };
      if (b.side === 'L') add(id, m, b.node, 3000, null, 110, { bound: b.id }); else add(id, b.node, m, 3000, null, 110, { bound: b.id });
    });
    L.crossings.forEach(function (x) { x.nodes.forEach(function (n) { g.xAt[n] = x.id; }); });
    Object.keys(g.nodes).forEach(function (k) { var n = g.nodes[k]; if ((n.L.length > 1 || n.R.length > 1) && !g.ptAt[k]) throw new Error('分岐器の無い合流 ' + k); });

    g.endNode = function (e, dir) { return dir === 'R' ? g.edges[e].b : g.edges[e].a; };
    g.startNode = function (e, dir) { return dir === 'R' ? g.edges[e].a : g.edges[e].b; };
    /* 節点を dir へ抜けた先。choose(転てつ器の番号, 端) › 'N'|'R'|null。背向で合わない時は trail に入る */
    g.next = function (node, from, dir, posOf) {
      var n = g.nodes[node], out = n[dir], p = g.ptAt[node];
      if (!out.length) return { end: true };
      if (!p) return { edge: out[0] };
      var pos = posOf(p.p);
      if (p.stem === dir) { // 背向: 2 本の側から根元へ
        var need = from === p.N ? 'N' : 'R';
        return { edge: out[0], pt: p.p, need: need, trail: pos !== need };
      }
      if (!pos) return { pt: p.p, open: true };
      return { edge: p[pos], pt: p.p };
    };
    /* 向きを変えずに行ける線(転てつ器はどちらへも行けるとして) */
    g.reach = function (edge, dir) {
      var key = edge + dir; if (rc[key]) return rc[key];
      var seen = {}, st = [edge];
      while (st.length) { var e = st.pop(); if (seen[e]) continue; seen[e] = 1; g.nodes[g.endNode(e, dir)][dir].forEach(function (x) { st.push(x); }); }
      return rc[key] = seen;
    };
    var rc = {};

    // 進路を配線から求める(連動表のもと)
    g.sigYard = {}; L.signals.forEach(function (s) { if (s.kind === 'shunt' && g.nodes[s.node][s.dir === 'R' ? 'L' : 'R'].some(function (e) { return g.edges[e].yard !== undefined; })) g.sigYard[s.id] = 1; });
    g.routes = {}; g.routesOf = {};
    Object.keys(g.signals).forEach(function (sid) {
      var s = g.signals[sid]; if (s.kind === 'block') return; g.routesOf[sid] = [];
      (function go(node, from, path, pts) {
        L.exits.forEach(function (x) {
          if (!path.length || x.st !== s.st) return;
          if (s.kind === 'shunt' && !x.edge) return;
          var hit = x.edge ? path[path.length - 1] === x.edge : (x.dir === s.dir && x.node === node);
          if (!hit) return;
          var yard = x.edge && g.edges[x.edge].yard !== undefined;
          if (s.kind !== 'shunt' && yard) return;                 // 本線の信号機で引込線・折返し線へは行かない
          if (s.kind === 'shunt' && !yard && !g.sigYard[s.id]) return; // 入換信号機は、番線と引込線・折返し線の間だけ
          var tcs = []; path.forEach(function (e) { var t = g.edges[e].tc; if (tcs.indexOf(t) < 0) tcs.push(t); });
          var r = { id: sid + '-' + x.id, sig: sid, exit: x.id, st: s.st, dir: s.dir, kind: s.kind, edges: path.slice(), pts: Object.assign({}, pts), tcs: tcs, yy: L.yy.indexOf(x.id) >= 0 };
          // 同じ着点へ 2 通りある時は、反位の少ない方(ほかの線を支障しない方)
          var nR = function (q) { return Object.keys(q.pts).filter(function (k) { return q.pts[k] === 'R'; }).length; };
          if (g.routes[r.id]) { if (nR(g.routes[r.id]) > nR(r)) g.routes[r.id] = r; return; }
          g.routes[r.id] = r; g.routesOf[sid].push(r.id);
        });
        var last = path[path.length - 1];
        if (last && (g.edges[last].plat !== undefined || g.edges[last].yard !== undefined)) return;
        if (path.length && L.exits.some(function (x) { return x.node === node && x.dir === s.dir; })) return;
        var p = g.ptAt[node];
        g.nodes[node][s.dir].forEach(function (e) {
          var q = Object.assign({}, pts);
          if (p) { var need = p.stem === s.dir ? (from === p.N ? 'N' : 'R') : (e === p.N ? 'N' : 'R'); if (q[p.p] && q[p.p] !== need) return; q[p.p] = need; }
          go(g.endNode(e, s.dir), e, path.concat(e), q);
        });
      })(s.node, null, [], {});
    });
    // 本線の進路の途中にある入換信号機。その進路で走る列車には関係しない
    g.sigIn = {}; Object.keys(g.routes).forEach(function (k) { var r = g.routes[k]; if (r.kind === 'shunt') return; r.edges.slice(0, -1).forEach(function (e) { L.signals.forEach(function (z) { if (z.kind === 'shunt' && z.dir === r.dir && z.node === g.endNode(e, r.dir)) (g.sigIn[z.id] = g.sigIn[z.id] || []).push(k); }); }); });
    // 行き先の無い信号機は置かない
    Object.keys(g.signals).forEach(function (k) { var s = g.signals[k]; if (s.kind === 'block' || g.routesOf[k].length) return; delete g.signals[k]; delete g.routesOf[k]; var q = g.sigAt[s.node + s.dir]; q.splice(q.indexOf(s), 1); if (!q.length) delete g.sigAt[s.node + s.dir]; });
    /* 接近鎖錠の範囲と解錠時素。場内は外方 3 閉塞(進行・減速・注意・停止の線区)まで、時素はその区間を最高速度で走る時分以上(10 秒きざみで切り上げ)。
     * 出発・入換は保留鎖錠(時素は layout の time)。根拠は REFERENCES.md */
    Object.keys(g.signals).forEach(function (sid) {
      var s = g.signals[sid], back = s.dir === 'R' ? 'L' : 'R', n = s.node, a = [], sec = 0, want = s.kind === 'home' ? L.approach || 3 : 1;
      for (;;) {
        var e = g.nodes[n][back]; if (e.length !== 1) break; e = g.edges[e[0]]; if (!e.tc) break;
        if (a.indexOf(e.tc) < 0) { if (a.length >= want) break; a.push(e.tc); }
        sec += e.len / (e.v / 3.6); n = g.endNode(e.id, back);
        if (L.exits.some(function (x) { return x.node === n; })) break;   // 隣の停車場の構内には入れない
      }
      s.approach = a; s.lockT = s.kind === 'home' ? Math.max(60, Math.ceil(sec / 10) * 10) : L.time[s.kind];
    });
    return g;
  }
  if (typeof module === 'object' && module.exports) module.exports = build; else (root.RS = root.RS || {}).buildTrack = build;
})(typeof window !== 'undefined' ? window : globalThis);
