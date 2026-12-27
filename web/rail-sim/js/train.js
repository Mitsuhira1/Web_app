/* 列車。位置・速度・運転士の判断だけを計算する(絵は無い)。
 * 運転士は、通過した信号の現示と、見通し距離に入った次の信号の現示、それと指令の通告だけで運転する。 */
(function (root) {
  'use strict';
  var K = 1 / 3.6, CAP = { R: 0, YY: 25, Y: 45, YG: 75, G: 999, S: 25 }, SIGHT = 600;   // 8 両(19m×8)
  var P0 = { v: 115, a: 0.78, vb: 11.5, b: 0.78, eb: 1.15, r0: 0.02, r2: 0.00003 };
  function Train(w, trip, spot) {
    var g = w.g, t = this, E = g.edges;
    var LEN = t.len = trip.len || 152, P = Object.assign({}, P0, w.L.perf || 0, trip.len ? { v: trip.v, a: trip.a } : 0), rule = w.L.rule, ATC = !!w.L.atc, SLOW = ATC ? 30 : 15; t.v = 0; t.last = 'G'; t.state = 'run'; t.dwellT = 0; t.wait = 0; t.need = 20; t.permit = null; t.restrict = 0; t.limp = 0; t.eb = false; t.fault = 0; t.late = 0; t.told = {}; t.done = false; t.dead = false;
    function take(q, i) { t.trip = q; t.i = i || 0; q.state = 'run'; q.train = t; }
    t.setP = function (q) { if (q.len && q.type !== '入換') { P.v = Math.min(q.v, P.a < 0.4 ? 95 : w.L.vtop || 130); } }; t.take = function (q) { take(q); t.told = {}; t.wait = t.ready = 0; var f = q.steps[0]; f.aa = w.il.now; f.k = E[t.head()].trk; t.late = w.il.now - f.arr; };   // 発車前に、別の列車として走らせる
    take(trip, spot ? spot.i : 0);
    if (spot) { t.dir = trip.dir; t.path = [spot.edge]; t.pos = E[spot.edge].len - 20; t.state = 'dwell'; }
    if (spot && spot.run) { t.path = [spot.edge]; t.pos = Math.max(LEN + 1, E[spot.edge].len * spot.f); t.state = 'run'; t.v = Math.min(E[spot.edge].v, trip.v) * K * 0.8; }   // 始めの時刻に駅間を走っている列車
    if (!spot) { var b = g.bounds[trip.from]; t.dir = b.side === 'L' ? 'R' : 'L'; t.path = ['out_' + b.id]; t.pos = E[t.path[0]].len - (b.depot ? 1 : 1100); t.v = b.depot ? 0 : 15; if (trip.steps[0].v) { trip.steps[0].aa = trip.steps[0].ad = w.il.now; t.i = 1; } }

    t.head = function () { return t.path[t.path.length - 1]; };
    t.step1 = function () { return t.trip.steps[t.i]; };
    function trim() { var s = LEN - t.pos, k = t.path.length - 1; while (s > 0 && k > 0) { k--; s -= E[t.path[k]].len; } t.path.splice(0, k); }
    t.tcs = function () { return t.path.map(function (e) { return E[e].tc; }).filter(Boolean); };
    /* 線路の上の範囲 [線, 左端からの始め, 終わり] */
    t.spans = function () {
      var out = [], rest = LEN, k = t.path.length - 1, h = t.pos;
      while (rest > 0 && k >= 0) { var e = E[t.path[k]], a = Math.max(0, h - rest); out.push([e.id, t.dir === 'R' ? a : e.len - h, t.dir === 'R' ? h : e.len - a]); rest -= h - a; k--; if (k >= 0) h = E[t.path[k]].len; }
      return out;
    };
    function flip() { var tail = t.spans().pop(), e = E[tail[0]]; t.path.reverse(); t.dir = t.dir === 'R' ? 'L' : 'R'; t.pos = t.dir === 'R' ? tail[2] : e.len - tail[1]; t.last = 'R'; trim(); }
    function match(e, s) { e = E[e]; return s.x ? e.bound === s.x : s.y ? e.id === s.y : e.plat === s.s; }
    t.match = match; t.lane = lane;
    /* 複々線: 予定の線(外側・内側など)へ出る進路か */
    function lane(q, x) { return !q || !q.ln || q.s !== x.st || q.ln === (x.ln || x.id); }
    /* 今いる所から見た次の目標。番線に止まっている・通り抜ける時は次の予定 */
    t.targetAt = function (r) { var s = t.step1(); if (!s) return null; if (t.state === 'dwell') return t.trip.steps[t.i + 1]; if (r && r.kind === 'home' && s.s !== r.st) for (var i = t.i + 1; i < t.trip.steps.length; i++) if (t.trip.steps[i].s === r.st) return t.trip.steps[i];
      return r && r.kind !== 'home' && s.s === r.st && !(g.exits[r.exit].edge && E[g.exits[r.exit].edge].plat === s.s) ? t.trip.steps[t.i + 1] : s; };
    t.accepts = function (r) {
      var s = t.targetAt(r), x = g.exits[r.exit]; if (!s) return false;
      if (x.edge) return match(x.edge, s) && !(s.stop && !s.ops && E[x.edge].nopf); if (!lane(t.trip.steps[t.trip.steps.indexOf(s) - 1], x)) return false;
      return Object.keys(g.reach(r.edges[r.edges.length - 1], r.dir)).some(function (e) { return match(e, s); });
    };
    t.canGo = function (sg) {
      var q = w.il.sig[sg.id]; if (q.aspect === 'R') return t.permit === sg.id;
      if (sg.kind === 'block') return true;
      var r = g.routes[q.route]; if (!r) return false; if (t.accepts(r)) return true;
      if (t.told.wrong !== r.id) { t.told.wrong = r.id; w.radio(t, w.sigName(sg.id) + ' 進路が違います。開通方向 ' + g.exits[r.exit].label + '。停車します'); }
      return false;
    };
    function inRoute(s) { return s.kind === 'shunt' && (g.sigIn[s.id] || []).some(function (k) { return w.il.act[k] && w.il.act[k].state === 'locked'; }); }
    function sigsAt(node) {
      var l = g.sigAt[node + t.dir]; if (l) l = l.filter(function (s) { return !inRoute(s); }); if (!l || !l.length) return null; if (l.length < 2) return l[0];
      return l.filter(function (s) { return w.il.sig[s.id].aspect !== 'R'; })[0] || l.filter(function (s) { return t.permit === s.id; })[0] || l[0];
    }
    t.nextSignal = function () {
      var n = g.endNode(t.head(), t.dir), from = t.head(), d = E[from].len - t.pos;
      for (var i = 0; i < 30; i++) { var s = sigsAt(n); if (s) return { s: s, d: d }; var q = g.next(n, from, t.dir, w.il.ptPos); if (!q.edge) return null; from = q.edge; d += E[from].len; n = g.endNode(from, t.dir); }
      return null;
    };
    /* 線 e が、折返し専用の番線(その向きの出発信号機が無い)か。手動の進路でだけ入る */
    t.noExit = function (e) { var q = E[e]; return !!q && q.plat !== undefined && w.L.stations[q.plat].inter && t.trip.steps[t.i + 1] !== undefined && !sigsAt(g.endNode(e, t.dir)); };
    t.willStop = function (s, e) { return s.stop || t.noExit(e) || s.hold || t.trip.steps[t.i + 1] === undefined || t.fault || (s.s !== undefined && w.holds[s.s + t.trip.dir]); };
    t.stopHere = function (e) { // この線で止まる位置(線の始めから m)。止まらないなら null
      var s = t.step1(), id = e; if (!s) return null; e = E[e];
      if (s.y) return s.y === e.id ? e.len - 15 : null;
      return e.plat !== undefined && s.s === e.plat && t.willStop(s, id) ? e.len - 20 : null;
    };
    /* 進路制御が見る、次の「まだ進路の無い」信号機。止まる駅より先は見ない */
    t.ctl = function (max) {
      var from = t.head(), n = g.endNode(from, t.dir), d = E[from].len - t.pos, j = t.state === 'dwell' ? t.i + 1 : t.i, S = t.trip.steps, first = true;
      if (t.state !== 'dwell' && E[from].plat !== undefined && S[j] && S[j].s === E[from].plat) { if (t.willStop(S[j], from)) return null; j++; }
      function ahead(e) { var on = w.onEdge[e]; return on && on.some(function (o) { return o.t !== t && (e !== t.head() || (t.dir === 'R' ? o.s[1] : E[e].len - o.s[2]) >= t.pos); }); }   // 信号機までの間に別の列車がいる時は、その列車が先
      if (ahead(from)) return null;
      for (var i = 0; i < 60 && d < max; i++) {
        var l = g.sigAt[n + t.dir], es = null; if (l) { l = l.filter(function (s) { return !inRoute(s); }); if (!l.length) l = null; }
        if (l && l[0].kind !== 'block') {
          var r = null; l.forEach(function (s) { if (w.il.sig[s.id].route) r = g.routes[w.il.sig[s.id].route]; });
          if (!r) return { sigs: l, d: d, j: j, target: S[j] };
          var ac = w.il.act[r.id]; if (ac.used || (ac.owner && ac.owner !== t.trip.no)) return null;   // 前の列車の進路
          es = r.edges;
        } else { var q = g.next(n, from, t.dir, w.il.ptPos); if (!q.edge) return null; es = [q.edge]; }
        for (var k = 0; k < es.length; k++) { from = es[k]; if (ahead(from)) return null; d += E[from].len; if (E[from].plat !== undefined && S[j] && S[j].s === E[from].plat) { if (j === t.i ? t.willStop(S[j], from) : S[j].stop || S[j].hold || !S[j + 1]) return null; j++; } if (E[from].yard !== undefined || E[from].bound) return null; }
        n = g.endNode(from, t.dir);
      }
      return null;
    };

    t.look = function (near) {
      // 前方の条件 [距離, 速度] を集める
      var c = [], n = g.endNode(t.head(), t.dir), from = t.head(), d = E[from].len - t.pos, assume = t.last, cap = t.restrict || (ATC ? 999 : CAP[t.last]), need = Math.max(250, t.v * t.v / 1.2 + 200), seen = 0, on;
      function others(eid, base) { on = w.onEdge[eid]; if (on) on.forEach(function (o) { if (o.t === t) return; var y = t.dir === 'R' ? o.s[1] : E[eid].len - o.s[2]; if (eid === t.head() ? y >= t.pos : base + y < 260) c.push([base + y - (eid === t.head() ? t.pos : 0) - 30, 0, 'train']); }); }
      var sp = t.state === 'run' ? t.stopHere(from) : null; if (sp !== null && sp >= t.pos - 5) c.push([sp - t.pos, 0, 'st']);
      if (E[from].tc) others(from, 0);
      for (var i = 0; i < 30 && d < need; i++) {
        var s = sigsAt(n);
        if (s && ATC) {   // 車内信号: 進める所の終わり(停止限界)までの照査。見通しによらない
          if (!t.canGo(s)) { c.push([Math.max(0, d - 15), 0, 'sig']); t.stopSig = s; break; } if (w.il.sig[s.id].aspect === 'R') { c.push([d, 30]); break; }
        } else if (s) {
          var vis = d <= SIGHT || t.v < 1, a = w.il.sig[s.id].aspect;
          if (vis) {
            if (!t.canGo(s)) { c.push([Math.max(0, d - 15), 0, 'sig']); t.stopSig = s; break; }
            if (a !== 'R') { c.push([d, CAP[a]]); if (!seen && !t.restrict) cap = Math.max(cap, CAP[a]); assume = a; } else { c.push([d, 15]); assume = 'R'; break; }
          } else { var v = assume === 'G' ? 75 : assume === 'YG' ? 45 : 0; c.push([v ? d : d - 15, v]); break; }
          seen = 1;
        }
        var q = g.next(n, from, t.dir, w.il.ptPos);
        if (q.end) { c.push([Math.max(0, d - 10), 0, 'end']); break; }
        if (!q.edge) break;
        from = q.edge; var e = E[from]; c.push([d, vmaxOf(e)]);
        if (w.obst[from]) { c.push([Math.max(0, d - 60), 0, 'obst']); break; }
        var sp2 = t.state === 'run' ? t.stopHere(from) : null; if (sp2 !== null) c.push([d + sp2, 0, 'st']);
        if (e.tc) others(from, d);
        d += e.len; n = g.endNode(from, t.dir); if (sp2 !== null) break;
      }
      t.cap = cap; return c;
    };
    function vmaxOf(e) { var z = e.gap !== undefined ? w.tsr[e.gap + e.lk] : 0; return z ? Math.min(z, e.v) : e.v; }

    t.step = function (dt) {
      var s1 = t.step1(); if (s1 && s1.s !== undefined && !s1.v && t.trip.type !== '入換' && t.trip.state !== 'done') t.late = Math.max(t.late, w.il.now - (t.state === 'run' ? s1.arr : s1.dep));   // 止まっている間も遅れは増える
      if (t.dead) return; var now = w.il.now; t.stopSig = null;
      if (t.fault > 0) { t.fault -= dt; if (t.fault <= 0) { t.fault = 0; w.radio(t, t.limp ? '応急処置を終わりました。' + t.limp + 'キロ以下で運転できます。営業運転は次の折返せる駅までに願います' : '点検を終わりました。運転を再開します'); } }
      if (w.dark && t.state === 'run' && !t.eb && w.dark(E[t.head()])) { t.eb = true; w.radio(t, '架線停電。非常ブレーキで停車します'); }   // 停電を検知すると、ATC が非常ブレーキをかける
      if (t.state === 'dwell') { dwell(dt, now); return; }
      var c = t.look(), lim = Math.min(P.v, t.cap, t.limp || 999); t.path.forEach(function (e) { lim = Math.min(lim, vmaxOf(E[e])); });
      if (t.trip.type === '入換') lim = Math.min(lim, 45);
      var vmax = lim * K, near = null, b = P.b, hard = 0;
      c.forEach(function (q) { var dd = Math.max(0, q[0]), v = Math.sqrt(q[1] * K * q[1] * K + 2 * b * 0.9 * dd); if (v < vmax) { vmax = v; near = q; } if (t.v > q[1] * K) hard = Math.max(hard, (t.v * t.v - q[1] * K * q[1] * K) / (2 * Math.max(dd, 0.5))); });
      if (t.eb || w.stop || t.fault) t.v = Math.max(0, t.v - (t.fault ? b : P.eb) * dt);
      else if (t.v > vmax + 0.05) t.v = Math.max(vmax, t.v - (hard > b * 1.25 ? P.eb : b * 1.15) * dt);
      else if (t.v < vmax) t.v = Math.min(vmax, t.v + (P.a * Math.min(1, P.vb / Math.max(t.v, 0.1)) - P.r0 - P.r2 * t.v * t.v) * dt);
      if (near && near[1] === 0 && near[0] < 1.5 && t.v < 1.6) t.v = 0;
      else if (near && near[1] === 0 && near[0] >= 1.5 && t.v < 0.8 && !t.eb && !w.stop && !t.fault) t.v = Math.min(0.8, t.v + 0.3 * dt);
      move(t.v * dt); if (t.dead || t.done) return;
      var sp = t.stopHere(t.head());
      if (t.v === 0 && !w.stop && sp !== null && Math.abs(sp - t.pos) < 6) { arrive(now); return; }
      if (t.v < 0.05) {
        t.wait += dt; if (t.wait > 300 && !t.told.mid && E[t.head()].gap !== undefined) { t.told.mid = 1; w.stats.mid++; w.event('運転', t.trip.no + ' 駅間停車 5分'); w.radio(t, '駅間で停車中です。車内のお客さまへの案内のため、見込みを願います'); }
        if (t.stopSig && t.wait > 60 && t.told.sig !== t.stopSig.id && !t.told.wrong) { t.told.sig = t.stopSig.id; w.radio(t, w.sigName(t.stopSig.id) + (ATC ? ' 手前で停車中です。ATC 停止信号です' : ' 停止現示で停車中です')); }
      } else t.wait = 0;
    };
    function move(d) {
      t.pos += d;
      while (t.pos >= E[t.head()].len) {
        var e = t.head(), n = g.endNode(e, t.dir), s = sigsAt(n), now = w.il.now;
        if (s) {
          var a = w.il.sig[s.id].aspect;
          if (a === 'R') {
            if (t.permit === s.id) { t.permit = null; t.restrict = ATC ? 30 : s.kind === 'block' ? 15 : 45; t.last = 'R'; w.il.passedAtStop(s.id); }
            else { t.eb = true; t.last = 'R'; w.il.passedAtStop(s.id); w.event('重大', t.trip.no + ' ' + w.sigName(s.id) + (ATC ? ' 停止限界を越えて停車' : ' 停止信号冒進')); w.radio(t, w.sigName(s.id) + ' を越えて停車します。指示を願います'); }
          } else { t.last = a; t.restrict = 0; }
          t.told.sig = null; t.told.wrong = null;
        }
        var q = g.next(n, e, t.dir, w.il.ptPos);
        if (q.end) { if (E[e].bound) { t.pos = Math.min(t.pos, E[e].len); break; } t.pos = E[e].len; t.v = 0; break; }
        if (q.open) { w.crash(t, null, w.ptName(q.pt) + ' 途中位置で脱線'); t.pos = E[e].len; return; }
        if (q.trail) { w.il.pt[q.pt].burst = true; w.il.pt[q.pt].pos = null; w.event('重大', t.trip.no + ' ' + w.ptName(q.pt) + ' 割出し'); t.eb = true; w.radio(t, w.ptName(q.pt) + 'を割り出しました。停車します'); }
        t.pos -= E[e].len; t.path.push(q.edge);
        var ne = E[q.edge], st = t.step1();
        if (E[e].plat !== undefined && st && st.s === E[e].plat && t.state === 'run') { st.aa = st.aa || now - 6; st.ad = now; t.late = now - st.dep; w.record(t, st); t.i++; st = t.step1(); }
        if (ne.bound) { w.il.bound[ne.bound].last = now; if (st && st.x === ne.bound) st.aa = now; }
      }
      trim();
      if (E[t.path[0]].bound && t.path.length === 1 && t.step1() && t.step1().x && t.pos > LEN) { t.trip.state = 'done'; t.done = true; }
    }
    function arrive(now) {
      var s = t.step1(), e = E[t.head()]; t.state = 'dwell'; t.dwellT = 0; t.wait = 0; t.restrict = 0; t.told = {}; t.ready = 0; s.aa = now;
      if (s.s !== undefined) { t.late = now - s.arr; if (s.k !== e.trk) { w.event('運転', t.trip.no + ' ' + w.L.stations[s.s].name + ' ' + s.k + '›' + w.tk(e.trk)); s.k = e.trk; var o = t.trip.next && t.trip.next.type === '入換' && t.trip.next.steps[1]; if (o && rule.refit) rule.refit(s.s, e.trk, o); } }
      // 乗り降りの時間。遅れている列車ほど混んで長くなる
      t.need = s.y ? 40 : rule.dwell(s.s) * (0.9 + 0.35 * w.rnd()) + Math.min(25, Math.max(0, t.late - 60) * 0.05) * (/回送|入換|貨物/.test(t.trip.type) ? 0 : 1);
      if (t.sick) { t.need += t.sick; t.sick = 0; w.radio(t, '急病のお客さまの救護を行います。発車を見合わせます'); }
    }
    function dwell(dt, now) {
      var s = t.step1(), S = t.trip.steps; t.dwellT += dt; t.v = 0;
      if (t.i >= S.length - 1) { // 終着。次の運用へ
        if (t.trip.state !== 'done') { t.trip.state = 'done'; s.ad = now; if (s.s !== undefined) w.record(t, s, true); w.event('運転', t.trip.no + ' ' + (s.y ? '入換' : w.L.stations[s.s].name) + ' 到着'); }
        var nx = t.trip.next; if (!nx || nx.state !== 'plan' || t.dwellT < (nx.dir === t.dir ? 45 : 100) || t.fault > 0) return;
        if (nx.dir !== t.dir) { if (s.s !== undefined && w.L.stations[s.s].inter && nx.type !== '入換' && nx.steps[1] && !w.canLeave(s.s, E[t.head()].trk, nx.dir) && !w.canLeave(s.s, E[t.head()].trk, nx.dir, nx.steps[0].ln)) return; flip(); } take(nx); t.setP(nx); t.late = Math.max(0, now - nx.steps[0].dep); t.dwellT = 0; t.need = 15; t.told = {}; var f = nx.steps[0]; f.aa = f.aa || now; if (f.s !== undefined) f.k = E[t.head()].trk; return;
      }
      if (now < s.dep - 1 || t.dwellT < t.need || s.hold || t.fault > 0 || w.stop || (w.dark && w.dark(E[t.head()])) || (s.s !== undefined && w.holds[s.s + t.trip.dir])) { t.wait = 0; t.ready = 0; return; }
      var ns = t.nextSignal(); t.wait += dt;
      if (ns && ns.d <= E[t.head()].len - t.pos + 0.01 && !t.canGo(ns.s)) { t.stopSig = ns.s; t.ready = 0; if (t.wait > (ATC && t.trip.type === '入換' ? 240 : 90) && !t.told.dep) { t.told.dep = 1; w.radio(t, (s.s !== undefined ? w.L.stations[s.s].name + ' ' + w.tk(s.k) : '引上線') + ' 発車時刻です。' + (ATC ? '出発の進路が開いていません' : '出発信号機 停止現示です')); } return; }
      // 折返し専用の番線に、手動の進路で入れられた時: その向きの出発信号機が無いので出ない(途中打切りで折返させる)
      if (t.noExit(t.head())) { t.ready = 0; if (!t.told.dep) { t.told.dep = 1; w.radio(t, w.L.stations[s.s].name + ' ' + w.tk(s.k) + ' この番線からは先へ出られません。折返しの指示を願います'); } return; }
      t.ready = (t.ready || 0) + dt; if (t.ready < 5) return;   // 出発合図から起動まで
      t.ready = 0; t.wait = 0; t.told = {}; s.ad = now; if (s.s !== undefined) { t.late = now - s.dep; w.record(t, s); }
      t.i++; t.state = 'run'; t.last = ns && ns.d < 40 ? 'Y' : 'G';
    }
  }
  if (typeof module === 'object' && module.exports) module.exports = Train; else (root.RS = root.RS || {}).Train = Train;
})(typeof window !== 'undefined' ? window : globalThis);
