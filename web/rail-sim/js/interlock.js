/* 連動装置と閉塞。画面には触らない。
 * 入力 = 軌道回路の上に列車がいるか、てこ・着点ボタン。出力 = 転てつ器の位置、信号の現示、鎖錠。
 * 列車の位置そのものは見ない(実物と同じく、軌道回路の落下・扛上だけで動く)。 */
(function (root) {
  'use strict';
  var ASPECT_ORDER = { R: 0, YY: 1, Y: 2, YG: 3, G: 4 };
  function Interlock(g, L, log) {
    var T = L.time, S = this;
    S.now = 0; S.tc = {}; S.pt = {}; S.sig = {}; S.fk = {}; S.act = {}; S.bound = {}; S.estop = false;
    Object.keys(g.tcs).forEach(function (k) { S.tc[k] = { id: k, train: false, fault: false, down: false, pick: 0, lock: null }; });
    Object.keys(g.points).forEach(function (k) { S.pt[k] = { id: k, pos: 'N', cmd: 'N', from: 'N', t: 0, lever: 'C', jam: null, hand: false, burst: false, fail: false }; });
    Object.keys(g.signals).forEach(function (k) { S.sig[k] = { id: k, lever: 0, route: null, aspect: 'R', lampOut: false, timer: 0, cleared: false, used: false }; });
    L.fk.forEach(function (f) { S.fk[f.id] = { id: f.id, dir: 'R', lever: 'R', t: 0 }; });
    L.bounds.forEach(function (b) { S.bound[b.id] = { last: -1e9 }; });
    var occ = function (t) { return S.tc[t].down; }, bAt = {}; L.bounds.forEach(function (q) { bAt[q.node + (q.side === 'R' ? 'R' : 'L')] = q; });

    function ptFree(id) { return g.points[id].tcs.every(function (t) { return !occ(t) && !S.tc[t].lock; }); }
    S.ptLocked = function (id) { return !ptFree(id); };
    S.ptPos = function (id) { return S.pt[id].pos; };
    function drive(p, to) { if (p.cmd === to && (p.pos === to || p.t > 0)) return; p.from = p.pos || p.from; p.cmd = to; p.pos = null; p.t = T.turnout; p.fail = false; }

    /* 転てつてこ: N=定位 C=中央(進路による) R=反位 */
    S.pointLever = function (id, v) { S.pt[id].lever = v; };
    /* 信号てこ */
    S.signalLever = function (id, on) {
      var s = S.sig[id]; if (s.lever === (on ? 1 : 0)) return; s.lever = on ? 1 : 0;
      if (on) return;
      var a = s.route && S.act[s.route]; if (!a) { s.route = null; return; }
      s.aspect = 'R';
      var d = g.signals[id];
      if (a.used) { a.cancel = { t: d.lockT, kind: 'time' }; return; } // 列車が入った後: 列車で順に解錠。列車がいなければ時素
      // 場内=接近鎖錠(接近した列車がいる時だけ)、出発・入換=保留鎖錠(列車の有無によらない)
      // 通過する線の出発は、場内から続けて進路がかかっていて列車が近ければ、場内と同じ時素にする
      var stick = d.kind !== 'home' || (L.atc && !d.approach.length), t = d.lockT, h = d.pass && S.sig[d.pass], hr = h && h.route && S.act[h.route];
      if (hr && g.exits[hr.r.exit].edge === g.nodes[d.node][d.dir === 'R' ? 'L' : 'R'][0] && g.signals[d.pass].approach.concat(hr.r.tcs).some(occ)) t = g.signals[d.pass].lockT;
      if (s.cleared && (stick || d.approach.some(occ))) { a.cancel = { t: t, kind: 'approach' }; log('連動', id + (stick ? ' 保留鎖錠 ' : ' 接近鎖錠 ') + t + '秒'); }
      else release(a, true);
    };
    function release(a, all) {
      a.secs.forEach(function (c) { if (all) c.st = 2; if (S.tc[c.tc].lock === a.id) S.tc[c.tc].lock = null; });
      delete S.act[a.id]; if (S.sig[a.r.sig].route === a.id) S.sig[a.r.sig].route = null;
    }
    /* 着点ボタン。始点てこが倒れている信号機のうち、その着点への進路があるものを構成する */
    S.exitButton = function (x) {
      var done = [];
      Object.keys(S.sig).forEach(function (sid) { var s = S.sig[sid]; if (s.lever && !s.route && g.routes[sid + '-' + x]) done.push([sid + '-' + x, S.setRoute(sid + '-' + x)]); });
      return done;
    };
    S.why = function (r) {
      var bad = null;
      r.tcs.some(function (t) { if (S.tc[t].lock) { bad = t.slice(3) + ' 鎖錠中'; return true; } });
      if (!bad) Object.keys(r.pts).some(function (p) {
        var q = S.pt[p], want = r.pts[p];
        if (q.hand) { bad = p.slice(3) + '号 手回し中'; return true; }
        if (q.lever !== 'C' && q.lever !== want) { bad = p.slice(3) + '号 単独てこ'; return true; }
        if (q.burst) { bad = p.slice(3) + '号 割出し'; return true; }
        if (q.pos !== want && !ptFree(p)) { bad = p.slice(3) + '号 鎖錠中'; return true; }
      });
      var x = g.exits[r.exit];
      if (!bad && x.fk && S.fk[x.fk].dir !== x.fkdir) bad = '方向てこ不一致';
      return bad;
    };
    S.setRoute = function (id) {
      var r = g.routes[id], s = S.sig[r.sig], bad = S.why(r);
      if (bad) { log('連動', r.sig + '›' + g.exits[r.exit].label + ' 構成せず(' + bad + ')'); return false; }
      var a = S.act[id] = { id: id, r: r, state: 'moving', used: false, cancel: null, secs: r.tcs.map(function (t) { return { tc: t, st: 0 }; }) };
      r.tcs.forEach(function (t) { S.tc[t].lock = id; });
      Object.keys(r.pts).forEach(function (p) { if (S.pt[p].pos !== r.pts[p] || S.pt[p].cmd !== r.pts[p]) drive(S.pt[p], r.pts[p]); });
      s.route = id; s.cleared = false; s.used = false;
      log('扱い', r.sig + '›' + g.exits[r.exit].label);
      return true;
    };
    /* 方向てこ。区間に列車が無く、両端の出発がかかっていない時だけ回線が切り替わる */
    S.fkLever = function (id, v) { S.fk[id].lever = v; S.fk[id].t = 0; };
    function fkFree(f) {
      return f.tcs.every(function (t) { return !occ(t); }) && !Object.keys(S.act).some(function (k) { return g.exits[S.act[k].r.exit].fk === f.id; });
    }

    /* 現示。次の信号機までの軌道回路が空いていて、その先の現示で決まる */
    function ahead(sig, memo, depth) {
      // 戻り値: {clear, next}
      var node = sig.node, from = null, dir = sig.dir, clear = true, first = true;
      for (var i = 0; i < 40; i++) {
        if (!first) {
          var b = bAt[node + dir];
          if (b) { var dt = S.now - S.bound[b.id].last; if (L.atc) return { clear: clear && dt > 110, next: 'G' }; return { clear: clear, next: dt < 70 ? 'R' : dt < 130 ? 'Y' : dt < 190 ? 'YG' : 'G' }; }
          var q = (g.sigAt[node + dir] || []).filter(function (z) { return z.kind !== 'shunt'; })[0];
          if (q) return { clear: clear, next: L.atc ? 'G' : aspect(q.id, memo, depth + 1) };
          if (g.sigAt[node + dir] || (from && (g.edges[from].plat !== undefined || g.edges[from].yard !== undefined))) return { clear: clear, next: 'R' };   // 入換信号機だけの番線の終わり
        }
        first = false;
        var n = g.next(node, from, dir, S.ptPos);
        if (n.end || n.open || n.trail) return { clear: clear && !n.open && !n.trail, next: 'R' };
        from = n.edge; var t = g.edges[from].tc; if (t && occ(t)) clear = false;
        node = g.endNode(from, dir);
      }
      return { clear: false, next: 'R' };
    }
    function aspect(id, memo, depth) {
      if (memo[id]) return memo[id]; if (depth > 12) return 'R'; memo[id] = 'R';
      var d = g.signals[id], s = S.sig[id], r = null;
      if (S.estop || s.lampOut) return 'R';                        // 断芯: 消灯は停止とみなす
      if (d.kind === 'block') { if (d.fk && S.fk[d.fk].dir !== d.dir) return 'R'; }
      else {
        var a = s.route && S.act[s.route]; if (!a || a.state !== 'locked' || a.used || !s.lever) return 'R';
        r = a.r;
        if (!r.tcs.every(function (t) { return !occ(t); })) return 'R';
        if (!Object.keys(r.pts).every(function (p) { return S.pt[p].pos === r.pts[p]; })) return 'R';
        if (d.kind === 'shunt') return memo[id] = 'S';
      }
      var h = ahead(d, memo, depth); if (!h.clear) return 'R'; if (L.atc) return memo[id] = 'G';   // 車内信号: 先が開いているかだけ
      var v = h.next === 'R' ? (r && r.yy ? 'YY' : 'Y') : (h.next === 'YY' || h.next === 'Y') ? 'YG' : 'G';
      return memo[id] = v;
    }

    var TCS = Object.keys(S.tc).map(function (k) { return S.tc[k]; }), PTS = Object.keys(S.pt), SIGS = Object.keys(S.sig), skip = 9;
    S.step = function (dt) {
      S.now += dt;
      var ch = false; TCS.forEach(function (c) { if (c.train || c.fault) { if (!c.down) ch = true; c.down = true; c.pick = T.tcPick; } else if (c.down && (c.pick -= dt) <= 0) { c.down = false; ch = true; } });
      PTS.forEach(function (k) {
        var p = S.pt[k]; if (!p.t && !p.fail && p.lever === 'C') return;
        if (p.t > 0) { p.t -= dt; if (p.t <= 0) { p.t = 0; if (p.jam && (p.jam === 'both' || p.jam === p.cmd)) { if (!p.fail) log('障害', k + '号転てつ器 不転換'); p.fail = true; } else p.pos = p.cmd; } }
        if (p.hand || p.burst) return;
        if (p.lever !== 'C' && p.cmd !== p.lever && ptFree(k)) drive(p, p.lever);
        else if (p.fail && !p.jam && ptFreeOr(k)) { p.fail = false; p.t = T.turnout; }
      });
      L.fk.forEach(function (f) {
        var q = S.fk[f.id]; if (q.lever === q.dir) { q.t = 0; return; }
        if (!fkFree(f)) { q.t = 0; return; }
        q.t += dt; if (q.t >= (f.consent || 1)) { q.dir = q.lever; q.t = 0; log('扱い', f.name + ' 方向 ' + (q.dir === 'R' ? '下り' : '上り')); }
      });
      Object.keys(S.act).forEach(function (k) {
        var a = S.act[k], r = a.r, s = S.sig[r.sig];
        if (a.state === 'moving' && Object.keys(r.pts).every(function (p) { return S.pt[p].pos === r.pts[p]; })) a.state = 'locked';
        // 進路鎖錠: 列車が通り抜けた回路から順に解く
        if (a.state === 'locked') a.secs.forEach(function (c, i) {
          var o = occ(c.tc), prev = i ? a.secs[i - 1] : null, nx = a.secs[i + 1];
          if (c.st === 0 && o && (!prev ? s.cleared || a.passed : prev.st >= 1)) { c.st = 1; if (!i) { a.used = true; s.used = true; } }
          else if (c.st === 1 && (!prev || prev.st === 2) && ((nx && !o && nx.st >= 1) || (!nx && (g.exits[r.exit].edge || !o)))) { c.st = 2; if (S.tc[c.tc].lock === k) S.tc[c.tc].lock = null; }
        });
        if (a.secs.every(function (c) { return c.st === 2; })) { release(a); return; }
        if (a.cancel) {
          var live = a.secs.some(function (c) { return c.st < 2 && occ(c.tc); });
          if (a.cancel.kind === 'approach' && a.secs[0].st === 1) { a.used = true; a.cancel.kind = 'time'; }
          if (a.cancel.kind === 'time' && live) a.cancel.t = g.signals[r.sig].lockT; else if ((a.cancel.t -= dt) <= 0) { log('連動', r.sig + ' 時素解錠'); release(a, true); }
        }
      });
      // 信号の多い路線は、軌道回路が変わった時と 1 秒ごとにだけ現示を計算し直す(ほかの変化は 1 秒以内に出る)
      if (L.big && !ch && ++skip < 4) return; skip = 0; var memo = {};
      SIGS.forEach(function (k) { S.sig[k].aspect = aspect(k, memo, 0); if (S.sig[k].aspect !== 'R') S.sig[k].cleared = true; });
    };
    function ptFreeOr(k) { return g.points[k].tcs.every(function (t) { return !occ(t); }); }
    /* 停止現示のまま、通告で列車が進路へ入った時も、進路鎖錠を列車で解けるようにする */
    S.passedAtStop = function (sid) { var s = S.sig[sid], a = s.route && S.act[s.route]; if (a) a.passed = true; };
    S.order = ASPECT_ORDER;
  }
  if (typeof module === 'object' && module.exports) module.exports = Interlock; else (root.RS = root.RS || {}).Interlock = Interlock;
})(typeof window !== 'undefined' ? window : globalThis);
