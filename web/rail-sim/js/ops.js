/* 運転整理。列車の予定(trip)を書き換える。結果は PRC と列車がそのまま使う。
 * どの関数も、できない時は理由の文を返し、できた時は null を返す。 */
(function (root) {
  'use strict';
  function ops(w, plan) {
    var L = w.L, S = L.stations, g = w.g, nm = function (i) { return S[i].name; }, opp = function (d) { return d === 'R' ? 'L' : 'R'; };
    var rule = w.L.rule; w.changes = [];
    function log(s) { w.changes.push({ t: w.il.now, s: s }); w.event('整理', s); return null; }
    var stepOf = function (p, s) { for (var i = 0; i < p.steps.length; i++) if (p.steps[i].s === s) return i; return -1; };
    w.stepOf = stepOf;
    /* その番線から dir へ、本線へ出られるか */
    w.canLeave = function (s, k, dir, ln) { return Object.keys(g.routes).some(function (r) { r = g.routes[r]; var x = g.exits[r.exit]; return r.kind === 'start' && r.st === s && r.dir === dir && (ln ? (x.ln || x.id) === ln : x.main) && g.edges[S[s].id + k] && g.nodes[g.signals[r.sig].node][dir === 'R' ? 'L' : 'R'].indexOf(S[s].id + k) >= 0; }); };
    /* 本線から dir 向きで、その番線へ入れるか */
    w.canEnter = function (s, k, dir, ln) { return Object.keys(g.routes).some(function (r) { r = g.routes[r]; return r.kind === 'home' && r.exit === S[s].id + k && r.dir === dir && (g.signals[r.sig].main || (ln && g.signals[r.sig].ln === ln)) && (!ln || g.signals[r.sig].ln === ln); }); };
    /* 折返し線・引上線 y へ、その番線から入れるか */
    w.canShunt = function (s, k, dir, y) { return Object.keys(g.routes).some(function (r) { r = g.routes[r]; return r.st === s && r.dir === dir && g.exits[r.exit].edge === y && g.nodes[g.signals[r.sig].node][dir === 'R' ? 'L' : 'R'].indexOf(S[s].id + k) >= 0; }); };
    var inLn = function (p, i) { return i ? p.steps[i - 1].ln : w.L.big && p.from ? p.from.slice(3).replace(/^X/, '') : undefined; };
    var gone = function (p, i) { var q = p.steps[i]; return p.state === 'done' || p.state === 'cancel' || !!q.ad || !!q.aa || (p.train && p.train.i > i); };
    w.tracksFor = function (p, s) { var i = stepOf(p, s); if (i < 0 || !S[s].inter || fixed(p, i)) return []; var q = p.steps[i], fin = i === p.steps.length - 1, up = fin && p.next && p.next.type === '入換' && p.next.state === 'plan' && p.next.steps[1] && p.next.steps[1].y; return S[s].tracks.filter(function (k) { return k !== q.k && !(q.stop && !q.ops && S[s].nopf[k]) && (i === 0 && !p.from ? false : w.canEnter(s, k, p.dir, inLn(p, i))) && (fin ? !up || w.canShunt(s, k, p.next.dir, up) : w.canLeave(s, k, p.dir, q.ln)); }); };
    w.opTrack = function (p, s, k) { var i = stepOf(p, s); if (i < 0 || gone(p, i)) return '変更できません'; if (w.tracksFor(p, s).indexOf(k) < 0) return '入れない番線です'; if (i === p.steps.length - 1 && p.next && p.next.dir !== p.dir && p.next.steps[1] && !p.next.steps[1].x && !p.next.steps[1].y && !w.canLeave(s, k, p.next.dir, p.next.steps[0].ln)) return p.next.no + ' が折返せない番線です'; p.steps[i].k = k; if (i === p.steps.length - 1 && p.next) p.next.steps[0].k = k; return log(p.no + ' ' + nm(s) + ' ' + w.tk(k) + 'へ変更'); };
    /* この駅を同じ向きに出る、まだ出ていない列車(順序の順) */
    w.queueAt = function (s, dir) { return w.trips.filter(function (p) { if (p.dir !== dir || p.state === 'done' || p.state === 'cancel' || p.type === '入換') return false; var i = stepOf(p, s); return i >= 0 && i < p.steps.length - 1 && !p.steps[i].ad && p.steps[i].dep < w.il.now + 5400; }).sort(function (a, b) { return a.steps[stepOf(a, s)].ord - b.steps[stepOf(b, s)].ord; }); };
    w.opOrder = function (p, s, q) { var i = stepOf(p, s), j = stepOf(q, s); if (i < 0 || j < 0 || p.steps[i].ad || q.steps[j].ad || p.dir !== q.dir) return '変更できません'; if (!S[s].inter) return '順序を変えられない駅です'; p.steps[i].ord = q.steps[j].ord - 0.5; return log(nm(s) + ' ' + p.no + ' を ' + q.no + ' より先発'); };
    w.opHold = function (p, s, on) { var i = stepOf(p, s); if (i < 0 || p.steps[i].ad || i === p.steps.length - 1) return '変更できません'; p.steps[i].hold = on; if (p.train) w.radio(p.train, nm(s) + ' ' + (on ? '抑止、了解' : '抑止解除、了解')); return log(p.no + ' ' + nm(s) + (on ? ' 抑止' : ' 抑止解除')); };
    function unlink(p) { if (p.next) { p.next.prev = null; p.next = null; } }
    function tie(a, b) { unlink(a); if (b.prev) b.prev.next = null; a.next = b; b.prev = a; b.from = null; b.pool = false; }
    var end = function (p) { var q = p.steps[p.steps.length - 1]; return q.x || q.y ? -1 : q.s; };
    var tail = function (p) { while (p.next && p.next.type === '入換' && end(p.next) >= 0 && p.next.state === 'plan') p = p.next; if (p.next && p.next.type === '入換' && p.next.next && p.next.next.type === '入換') p = p.next.next; return p; };   // 引込線・折返し線を通る時は、番線へ戻った後
    /* 折返し線へ引き上げる予定を、まだ使っていない時は、着いた番線からすぐ出る列車も選べる */
    var plain = function (p) { var a = p.next, b = a && a.next; return a && b && a.type === '入換' && b.type === '入換' && a.steps[1].y && a.state === 'plan' && !a.train ? [a, b] : null; };
    w.nextFor = function (p) {
      var pick = function (z) {
        var s = end(z), l = z.steps[z.steps.length - 1], k = l.k; if (s < 0 || !S[s].inter) return [];
        return w.trips.filter(function (q) { var i = stepOf(q, s); return q !== p && q !== z.next && q.state === 'plan' && !q.train && q.type !== '入換' && i >= 0 && i < q.steps.length - 1 && !(q.from && !i) && (i === 0 || q.dir !== p.dir) && q.steps[i].dep > Math.max(w.il.now, l.arr) - 3600 * (i ? 0 : 1) + (i ? 150 : 0) && q.steps[i].dep < Math.max(w.il.now, l.arr) + 3600 && w.canLeave(s, k, q.dir, q.steps[i].ln); });
      }, z = tail(p), out = pick(z), s = end(z); if (plain(p)) pick(p).forEach(function (q) { if (out.indexOf(q) < 0 && q !== z.next && q.steps[stepOf(q, s)].dep < Math.max(w.il.now, p.steps[p.steps.length - 1].arr) + 540) out.push(q); });
      return out.sort(function (a, b) { return a.steps[stepOf(a, s)].dep - b.steps[stepOf(b, s)].dep; });
    };
    w.opNext = function (p, q) {
      if (w.nextFor(p).indexOf(q) < 0) return '充当できません'; var sh = plain(p), e = p.steps[p.steps.length - 1];
      if (sh && w.canLeave(e.s, e.k, q.dir, q.steps[stepOf(q, e.s)].ln) && q.steps[stepOf(q, e.s)].dep < Math.max(w.il.now, e.arr) + 540) { unlink(sh[1]); unlink(sh[0]); unlink(p); w.trips = w.trips.filter(function (x) { return sh.indexOf(x) < 0; }); }   // 引き上げをやめる
      var inn = p.next; if (inn && inn.type === '入換' && inn.steps[1] && inn.steps[1].x && inn.state === 'plan') { unlink(p); w.trips = w.trips.filter(function (x) { return x !== inn; }); }   // 入庫をやめて使う
      var z = tail(p), l = z.steps[z.steps.length - 1], i = stepOf(q, l.s); if (i > 0) { q.steps = q.steps.slice(i); q.steps[0].stop = true; q.steps[0].v = false; q.ori = nm(l.s); q.from = null; q.t = q.steps[0].dep; }
      tie(z, q); q.steps[0].k = l.k; if (z !== p && z.steps[0].y && !z.train) { var o = Math.max(z.steps[0].arr, q.steps[0].dep - 330); z.t = z.steps[0].dep = o; l.arr = l.dep = l.ord = o + 90; } return log(p.no + ' の折返しを ' + q.no + (i > 0 ? '(' + nm(l.s) + 'から)' : '') + ' に変更');
    };
    /* 始発駅で発車を待つ車両を、同じ向きの別の列車として走らせる。もとの列車は車両なしに戻る */
    w.swapsFor = function (p) {
      var t = p.train, f = p.steps[0]; if (p.state !== 'run' || !t || t.trip !== p || t.i || t.state !== 'dwell' || f.ad || f.s === undefined || p.type === '入換' || t.fault > 0) return [];
      var n = t.nextSignal(); if (n && w.il.sig[n.s.id].route) return [];   // もう出発の進路がある
      return w.trips.filter(function (q) { var i = stepOf(q, f.s); return q !== p && q.state === 'plan' && !q.train && q.type !== '入換' && q.dir === p.dir && i >= 0 && i < q.steps.length - 1 && !(q.from && !i) && !q.pool && !(q.prev && q.prev.type === '入換') && q.steps[i].dep > w.il.now - 1800 && q.steps[i].dep < w.il.now + 3600; }).sort(function (a, b) { return a.steps[stepOf(a, f.s)].dep - b.steps[stepOf(b, f.s)].dep; });
    };
    w.opSwap = function (p, q) {
      if (w.swapsFor(p).indexOf(q) < 0) return '振替できません'; var t = p.train, s = p.steps[0].s, i = stepOf(q, s);
      if (i > 0) { q.steps = q.steps.slice(i); q.steps[0].stop = true; q.steps[0].v = false; q.ori = nm(s); q.t = q.steps[0].dep; }
      if (q.prev) { q.prev.next = null; q.prev = null; } if (p.prev) { q.prev = p.prev; p.prev.next = q; p.prev = null; } q.from = null;
      p.state = 'plan'; p.train = null; p.steps[0].aa = undefined; t.take(q); return log(nm(s) + ' ' + p.no + ' の車両を ' + q.no + (i > 0 ? '(' + nm(s) + 'から)' : '') + ' に振替');
    };
    /* 車庫のある駅に着いた後、車庫へ入れる */
    function depot(p, z) { var x = rule.depotIn(z.s, p, z, w), r = { no: '入' + p.no + 'B', type: '入換', dir: rule.depotDir || 'L', state: 'plan', t: z.arr + 60, ori: nm(z.s), dest: rule.depotName[z.s], len: p.len, v: p.v, a: p.a, prev: p, next: null, steps: [{ s: z.s, k: z.k, arr: z.arr, dep: z.arr + 60, ord: z.arr + 60, stop: true }, { x: x, t: z.arr + 150 }] }; p.next = r; w.trips.push(w.join(r)); return r; }
    /* 途中の駅で折返す。帰りは、もとの折返し列車をその駅から始める */
    var VIA = rule.via;   // 折返し線・引込線を通って折返す駅
    w.turnsFor = function (p) {
      if (p.state === 'done' || p.state === 'cancel' || p.type === '入換') return [];
      return p.steps.filter(function (q, i) { if (q.s === undefined || q.v || !S[q.s].inter || i === p.steps.length - 1 || (i === 0 && !p.from) || (gone(p, i) && !here(p, i))) return false; return !!turnTrack(p, q); }).map(function (q) { return q.s; });
    };
    /* もう進路が決まっていて番線を変えられない列車が、入る番線。決まっていなければ null */
    function fixed(p, i) {
      var t = p.train, q = p.steps[i]; if (!t || t.trip !== p || p.state !== 'run' || t.i !== i || t.state !== 'run') return null;
      for (var e = t.head(), n = 0; n < 30; n++) {
        if (g.edges[e].plat === q.s) return g.edges[e].trk; var nd = g.endNode(e, t.dir);
        if (Object.keys(g.signals).some(function (x) { var z = g.signals[x]; return z.node === nd && z.dir === t.dir && z.st === q.s && z.kind === 'home' && !w.il.sig[x].route; })) return null;
        e = g.next(nd, e, t.dir, w.il.ptPos).edge; if (!e) return null;
      }
      return null;
    }
    /* 今その駅に止まっている列車は、今の番線から反対の向きへ出られる時だけ、そこで打ち切れる */
    function here(p, i) { var t = p.train, q = p.steps[i]; if (!t || t.trip !== p || p.state !== 'run' || t.i !== i || t.state !== 'dwell' || q.ad || t.fault > 0 || !w.canLeave(q.s, q.k, opp(p.dir))) return false; var n = t.nextSignal(); return !(n && w.il.sig[n.s.id].route); }
    function turnTrack(p, q) { if (here(p, p.steps.indexOf(q))) return q.k; var fx = fixed(p, p.steps.indexOf(q)); if (fx) return (VIA[q.s + p.dir] ? VIA[q.s + p.dir][3] === fx : !S[q.s].nopf[fx] && w.canLeave(q.s, fx, opp(p.dir))) ? fx : null; if (VIA[q.s + p.dir]) return VIA[q.s + p.dir][3]; var ln = inLn(p, p.steps.indexOf(q)), c = S[q.s].tracks.filter(function (k) { return !S[q.s].nopf[k] && w.canEnter(q.s, k, p.dir, ln) && w.canLeave(q.s, k, opp(p.dir)); }); return c.filter(function (k) { return rule.turnOk(q.s, k); })[0] || c[0]; }
    w.opTurn = function (p, s) {
      if (w.turnsFor(p).indexOf(s) < 0) return 'その駅では折返せません'; var i = stepOf(p, s), q = p.steps[i], back = p.next, k = turnTrack(p, q), now = here(p, i), set = fixed(p, i), via = now ? null : VIA[s + p.dir];
      while (back && back.type === '入換') back = back.next;
      var old = { steps: p.steps, k: q.k, stop: q.stop, dest: p.dest, next: p.next };
      p.steps = p.steps.slice(0, i + 1); q.k = k; q.stop = true; p.dest = nm(s); unlink(p);
      var txt = p.no + ' ' + nm(s) + '打切り';
      var out = function (z) { var j = stepOf(z, s), l = j < 0 ? 0 : z.steps[j].ln; return j >= 0 && (!l || w.canLeave(s, via ? via[2] : k, opp(p.dir), l)); }; if (back && (stepOf(back, s) < 0 || back.state !== 'plan' || back.dir === p.dir || !out(back))) back = null;
      if (!back) back = w.trips.filter(function (z) { return z.dir !== p.dir && z.state === 'plan' && !z.train && z.type !== '入換' && (!rule.same || z.type === p.type) && (rule.open.indexOf(z.from) >= 0 || (!z.from && !z.prev && !z.pool)) && stepOf(z, s) >= 0 && out(z) && stepOf(z, s) < z.steps.length - 1 && z.steps[stepOf(z, s)].dep > Math.max(q.arr, w.il.now) + 200; }).sort(function (a, b) { return a.steps[stepOf(a, s)].dep - b.steps[stepOf(b, s)].dep; })[0];
      var t1 = Math.max(q.arr, w.il.now), t2 = back ? back.steps[stepOf(back, s)].dep : t1 + 600, used = function (y) { return w.trips.some(function (z) { return z !== p && z.type === '入換' && z.state !== 'cancel' && z.state !== 'done' && z.steps[0].y === y && z.steps[1].arr > t1 && z.steps[0].arr - 200 < t2; }); }, full = function (n) { return w.trips.some(function (z) { var j = z.steps.length - 1, l = z.steps[j]; return z !== p && z.state !== 'cancel' && z.type !== '入換' && l.s === s && l.k === n && z.next && z.next.type !== '入換' && z.next.state === 'plan' && z.next.steps[0].dep > t1 && l.arr < t2; }); };
      if (!via && !now && !set && full(k)) k = q.k = S[s].tracks.filter(function (n) { return !S[s].nopf[n] && w.canEnter(s, n, p.dir) && w.canLeave(s, n, opp(p.dir)) && !full(n); })[0] || k;
      var lv = rule.longVia[s]; if (back && !now && !set && lv && p.dir === lv[0] && !used(lv[1]) && back.steps[stepOf(back, s)].dep - t1 > 540) { k = q.k = lv[2]; via = [lv[1], lv[0], lv[2]]; }   // 長く待つ時は、待避線をふさがないよう折返し線へ引き上げる
      if (back) {
        back.steps = back.steps.slice(stepOf(back, s)); var f = back.steps[0]; f.v = false; f.stop = true; f.k = via ? via[2] : k; back.ori = nm(s); back.from = null; back.pool = false; back.t = f.dep;
        if (via) {
          var out = Math.max(q.arr + 200, f.dep - 330);   // 折返し線で待ち、発車の5分半前に番線へ出す
          var a = { no: '入' + p.no, type: '入換', len: p.len, v: p.v, a: p.a, dir: via[1], state: 'plan', ori: nm(s), dest: '折返し線', t: q.arr, steps: [{ s: s, k: k, arr: q.arr, dep: q.arr + 60, ord: q.arr, stop: true }, { y: via[0], arr: q.arr + 150, dep: q.arr + 150 }] };
          var b = { no: '入' + back.no, type: '入換', len: p.len, v: p.v, a: p.a, dir: opp(via[1]), state: 'plan', ori: '折返し線', dest: nm(s), t: out, steps: [{ y: via[0], arr: q.arr + 200, dep: out }, { s: s, k: via[2], arr: out + 90, dep: out + 90, ord: out + 90, stop: true }] };
          w.trips.push(w.join(a), w.join(b)); tie(p, a); tie(a, b); tie(b, back);
        } else tie(p, back);
        txt += ' › ' + back.no + ' ' + nm(s) + '始発';
      }
      else if (now && !rule.depotOk(s, k, w)) { p.steps = old.steps; q.stop = old.stop; p.dest = old.dest; if (old.next) { p.next = old.next; p.next.prev = p; } return '帰りの列車がありません'; }
      else if (rule.depotOk(s, L.lname ? k : 0)) { var r = depot(p, q); txt += ' › ' + r.no + ' 入庫'; }
      else if (via || L.lname) { p.steps = old.steps; q.k = old.k; q.stop = old.stop; p.dest = old.dest; if (old.next) { p.next = old.next; p.next.prev = p; } return '帰りの列車がありません'; }   // 引込線から出られなくなる
      return log(txt);
    };
    w.opCancel = function (p) { if (p.state !== 'plan' || p.train) return '走行中の列車は運休にできません'; p.state = 'cancel'; w.stats.cancel++; for (var z = p.next, n; z && z.type === '入換'; z = n) { n = z.next; unlink(z); unlink(p); w.trips.splice(w.trips.indexOf(z), 1); if (n) p.next = n, n.prev = p; }   // 運休にした列車の入換も無くす
      if (p.prev) { p.prev.next = null; p.prev = null; } unlink(p); return log(p.no + ' ' + p.type + ' ' + nm(p.steps[0].s) + ' 運休'); };
    w.opExtra = function (kind, s0, s1, dep) {
      if (s0 === s1) return '区間が正しくありません'; if (!S[s0].inter || !S[s1].inter) return '始発・終着にできない駅です'; var dir = s1 > s0 ? 'R' : 'L', n = 9000, no; do { n++; no = String(n * 1); } while (w.trip(no) || (dir === 'R') !== (n % 2 === 1));
      var p = { no: no, type: kind, dir: dir, state: 'plan', steps: plan.simple(w.L, kind, dir, s0, s1, dep), next: null, prev: null, ori: nm(s0), dest: nm(s1), t: dep, extra: true }; if (plan.fit) plan.fit(p, kind);
      var out = S[s0].tracks.filter(function (k) { return !S[s0].nopf[k] && w.canLeave(s0, k, dir, p.steps[0].ln); }); if (!out.length) return nm(s0) + 'からその向きへ出発できません'; if (out.indexOf(p.steps[0].k) < 0) p.steps[0].k = out[0];
      if (rule.endK[s1]) p.steps[p.steps.length - 1].k = rule.endK[s1]; w.trips.push(w.join(p));
      var e = rule.depotOut(s0, dir); if (e) { var q = { no: '入' + no, type: '入換', dir: rule.depotOutDir || 'R', state: 'plan', from: e[0], t: dep - 260, len: p.len, v: p.v, a: p.a, ori: rule.depotName[s0], dest: nm(s0), steps: [{ s: s0, k: p.steps[0].k = e[1], arr: dep - 180, dep: dep - 180, ord: dep - 180, stop: true }] }; w.trips.push(w.join(q)); q.next = p; p.prev = q; }
      if (rule.depotOk(s1) && dir === (L.lname ? 'R' : dir)) { depot(p, p.steps[p.steps.length - 1]); }
      return log('臨時 ' + no + ' ' + kind + ' ' + nm(s0) + '›' + nm(s1));
    };
  }
  if (typeof module === 'object' && module.exports) module.exports = ops; else (root.RS = root.RS || {}).ops = ops;
})(typeof window !== 'undefined' ? window : globalThis);
