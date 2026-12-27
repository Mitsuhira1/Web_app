/* 全体(時計・列車・自動進路制御 PRC・故障・保守・通告)。画面には触らない。画面の無い所(試験・Windows 版の裏側)でも動く。 */
(function (root) {
  'use strict';
  var node = typeof module === 'object' && module.exports, RS = node ? {} : root.RS;
  var build = node ? require('./track.js') : RS.buildTrack, Interlock = node ? require('./interlock.js') : RS.Interlock, Train = node ? require('./train.js') : RS.Train, plan = node ? require('./plan.js') : RS.plan, ops = node ? require('./ops.js') : RS.ops, plan0 = plan;
  var DT = 0.25;
  function World(L, o) {
    var w = this; o = o || {}; var plan = L.planner || plan0, rule = L.rule; w.L = L; w.opt = o; w.g = build(L); w.trains = []; w.logs = []; w.calls = []; w.jobs = []; w.over = null; w.stop = false; w.stats = { mid: 0, cancel: 0, max: 0 };
    w.holds = {}; w.tsr = {}; w.obst = {}; w.sites = []; w.onEdge = {}; w.waits = []; w.alarms = []; w.wind = 4; w.rain = 0; w.windGoal = 4; w.rainGoal = 0;
    var seed = (o.seed || 1) >>> 0; w.rnd = function () { seed = (seed + 0x6D2B79F5) >>> 0; var t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; w.seed = function () { return seed; };
    var quiet = true, S = L.stations;
    w.event = function (kind, text) { if (o.trace) o.trace(w, kind, text); if (quiet) return; w.logs.push({ t: w.il.now, k: kind, s: text }); if (w.logs.length > 2000) w.logs.shift(); };
    w.radio = function (t, s) { if (quiet) return; w.calls.push({ t: w.il.now, from: typeof t === 'string' ? t : t.trip.no, s: s, n: w.calls.length }); };
    w.sigName = function (id) { var s = w.g.signals[id]; return s.st === undefined ? s.name : S[s.st].name + ' ' + s.name + ' ' + s.no; };
    w.ptName = function (id) { return S[+id.slice(0, 2) - 1].name + ' ' + id.slice(3) + '号転てつ器'; };
    w.tcName = function (id) { return /^\d\d\./.test(id) ? S[+id.slice(0, 2) - 1].name + ' ' + id.slice(3) : id.replace(/^(\D+)(\d+)-(\d+)T$/, function (m, a, b, c) { return S[b - 1].name + '—' + S[b].name + ' ' + (L.lname ? L.lname[a] : a === '下' ? '下り' : '上り') + ' ' + c + 'T'; }); };
    w.tk = function (k) { return L.lname && !/^\d/.test(k) ? k : k + rule.tk; };
    /* 駅間の線の名前。k は線の印(全部なら上下線) */
    w.lkName = function (gap, ks, n) { var a = L.lanes[gap]; return a.length === ks.length ? (a.length > 2 ? '全線' : '上下線') : a.filter(function (q) { return ks.indexOf(q[0]) >= 0; }).map(function (q) { return q[n || 1] || q[1]; }).join('・'); };
    w.lkAll = function (gap) { return L.lanes[gap].map(function (q) { return q[0]; }).join(''); };
    w.record = function (t, s) { if (t.late > w.stats.max && !quiet) w.stats.max = t.late; };
    w.il = new Interlock(w.g, L, function (k, s) { if (k !== '扱い' || !w.auto) w.event(k, s); });
    w.mode = {}; w.ctc = {}; S.forEach(function (s) { if (s.inter) { w.mode[s.i] = 'PRC'; w.ctc[s.i] = true; } });
    w.trips = o.trips || plan(L); w.nu = 0; w.join = function (p) { p.u = w.nu++; return p; }; w.trips.forEach(w.join); w.trip = function (no) { return w.trips.filter(function (p) { return p.no === no; })[0]; };
    var edgeOf = function (s, k) { return S[s].id + k; };
    ops(w, plan);

    /* 始めの時刻に走っている列車を、一番近い駅に置く。置いた時の遅れが消えるまで、1 時間走らせてから着任にする */
    var T1 = w.t1 = o.start || 25200, PRE = L.pre || 3600, T0 = T1 - PRE;
    // 列車を後ろの駅へ下げて置くほど遅れが残る。始める時刻を 10 分の中で選び、遅れの一番少ない所から走らせる
    if (L.pre && !o.look) (function () {
      var best = 1e9, m, b = T0; for (m = 0; m <= 600; m += 60) {
        var T = T0 - m, used = {}, c = 0; w.trips.forEach(function (p) { var f = p.steps[0], z = p.steps[p.steps.length - 1]; if ((z.x ? z.t : z.arr) < T || (p.from ? p.t : f.dep) > T) return; var i = 0, k; while (i + 1 < p.steps.length && !p.steps[i + 1].x && p.steps[i + 1].arr <= T) i++; for (k = i; k >= 0; k--) { var s = p.steps[k], e = s.x || s.v ? '' : edgeOf(s.s, s.k); if (!e || used[e]) continue; used[e] = 1; break; } var d = k < 0 ? 900 : Math.max(0, T - p.steps[k].dep); c += d * d; });
        if (c < best) { best = c; b = T; }
      } T0 = b; })();
    w.il.now = T0;
    // 始めの画面の盤とダイヤ: 列車を置かず、この時刻までの分を済んだことにする
    if (o.look) { w.il.now = T1; w.trips.forEach(function (p) { p.steps.forEach(function (q) { if (q.s !== undefined) q.ad = q.dep <= T1 ? q.dep : undefined; }); }); }
    else (function () {
      var used = {}, put = function (p, i) { var s = p.steps[i]; if (s.x || s.v) return false; var e = s.y || edgeOf(s.s, s.k); if (used[e]) return false; used[e] = 1; for (var k = 0; k < i; k++) { p.steps[k].aa = p.steps[k].arr; p.steps[k].ad = p.steps[k].dep; } s.aa = s.arr; var t = new Train(w, p, { edge: e, i: i }); t.dwellT = 30; w.trains.push(t); return true; };
      // 駅の間が長い路線は、走っている所に置く
      var mid = function (p, i) {
        var s = p.steps[i], n = p.steps[i + 1]; if (!n || n.s === undefined || s.s === undefined || s.dep > T0) return false; var G = Math.min(s.s, n.s), m = 0, x = (T0 - s.dep) / (n.arr - s.dep), k; while (w.g.edges['g' + G + p.dir + '_' + (m + 1)]) m++;
        x = p.dir === 'R' ? x * m : (1 - x) * m; k = Math.min(m, Math.floor(x) + 1); if (p.dir === 'R' ? k > m - 6 : k < 7) { k = p.dir === 'R' ? Math.max(1, m - 6) : Math.min(m, 7); x = k - 0.5; } x -= k - 1; if (p.dir === 'L') x = 1 - x;   // 次の駅の手前で止まれる所まで下げる
        var e = 'g' + G + p.dir + '_' + k; if (used[e]) return false; used[e] = 1;
        for (k = 0; k <= i; k++) { p.steps[k].aa = p.steps[k].arr; p.steps[k].ad = p.steps[k].dep; } w.trains.push(new Train(w, p, { edge: e, i: i + 1, run: true, f: Math.min(0.95, x) })); return true;
      };
      w.trips.forEach(function (p) {
        var f = p.steps[0], z = p.steps[p.steps.length - 1], end = z.x ? z.t : z.arr; if (end < T0) { p.state = 'done'; return; }
        if ((p.from ? p.t : f.dep) > T0 && !(p.prev && p.prev.state === 'done' && (z = p.prev.steps[p.prev.steps.length - 1]).arr <= T0 && !z.x)) return;
        var i = 0; while (i + 1 < p.steps.length && !p.steps[i + 1].x && p.steps[i + 1].arr <= T0) i++;
        if (L.atc && mid(p, i)) return; for (var k = i; k >= 0; k--) if (put(p, k)) return;
        if (i === 0) { p.prev = null; p.pool = true; } else p.state = 'cancel';
      });
      // 前の列車が無くなった列車は、番線の車両で始める
      w.trips.forEach(function (p) { if (p.state === 'plan' && p.prev && p.prev.state === 'cancel') { p.prev = null; p.pool = true; } });
    })();

    function sync() { // 列車のいる軌道回路を短絡する
      var on = {}, k; for (k in w.il.tc) w.il.tc[k].train = false;
      w.trains.forEach(function (t) { t.spans().forEach(function (s) { (on[s[0]] = on[s[0]] || []).push({ t: t, s: s }); var c = w.g.edges[s[0]].tc; if (c) w.il.tc[c].train = true; }); }); w.onEdge = on;
    }
    w.crash = function (a, b, s) { if (w.over) return; a.dead = true; a.v = 0; if (b) { b.dead = true; b.v = 0; } s = a.trip.no + (b ? '・' + b.trip.no : '') + ' ' + s; w.event('重大', s); w.over = { t: w.il.now, s: s }; w.stop = true; w.il.estop = true; };
    function collide() {
      var on = w.onEdge, id, a;
      for (id in on) if (on[id].length > 1 && w.g.edges[id].tc) { a = on[id]; for (var i = 0; i < a.length; i++) for (var j = 0; j < i; j++) if (a[i].s[1] < a[j].s[2] && a[j].s[1] < a[i].s[2]) w.crash(a[i].t, a[j].t, '衝突'); }
      for (id in w.g.ptAt) { var e = w.g.ptAt[id], A = on[e.N], B = on[e.R]; if (!A || !B) continue; [A, B].forEach(function (q, k) { q.near = q.filter(function (z) { var x = w.g.edges[k ? e.R : e.N]; return x.a === e.node ? z.s[1] < 20 : z.s[2] > x.len - 20; })[0]; }); if (A.near && B.near && A.near.t !== B.near.t) w.crash(A.near.t, B.near.t, w.ptName(e.p) + ' 側面衝突'); }
    }
    var sec = 0;
    w.tick = function () {
      if (w.over) return;
      if ((sec += DT) >= 1) { sec = 0; if (o.hook) o.hook(w); spawn(); prc(); sites(); if (L.feed) feeds(); if (!quiet && o.fault) { weather(); faults(); } alarms(); }
      w.trains.forEach(function (t) { t.step(DT); }); w.trains = w.trains.filter(function (t) { return !t.done; });
      if (!quiet) w.trains.forEach(function (t) { if (t.trip.type !== '入換' && t.late > w.stats.max) w.stats.max = t.late; }); sync(); collide(); w.il.step(DT);
      if (w.jobs.length) { var due = w.jobs.filter(function (j) { return w.il.now >= j.t; }); if (due.length) { w.jobs = w.jobs.filter(function (j) { return w.il.now < j.t; }); due.forEach(function (j) { j.fn(); }); } }
    };
    w.run = function (s) { for (var i = 0; i < s / DT && !w.over; i++) w.tick(); };
    function spawn() {
      var came = {};
      w.trips.forEach(function (p) {
        if (p.state !== 'plan' || p.train || p.t > w.il.now + 300 || p.prev) return;
        if (p.from) {
          if (w.il.now < p.t + (p.lag || 0)) return; var b = w.g.bounds[p.from], sg = w.g.sigAt[b.node + (b.side === 'L' ? 'R' : 'L')][0]; if (!sg || w.onEdge['out_' + b.id] || came[b.id]) return; came[b.id] = 1;
          w.trains.push(new Train(w, p));
        } else if (p.pool) { var e = edgeOf(p.steps[0].s, p.steps[0].k), c = w.g.edges[e].tc; if (w.il.tc[c].down || w.il.tc[c].lock) return; w.trains.push(new Train(w, p, { edge: e, i: 0 })); p.pool = false; w.il.tc[c].train = w.il.tc[c].down = true; }
      });
    }

    /* ---- 自動進路制御(PRC)。ダイヤの番線と順序のとおりに進路をかける。順序の前の列車が遅れると、後の列車は待つ */
    function first(p, j) { // その方面へ、この列車より先に出る予定の列車(無ければ null)。この駅始発で車両がまだ来ない列車は、2 分まで待つ
      var s = p.steps[j], best = null; if (!p.steps[j + 1] || p.type === '入換') return null; var nx = p.steps[j + 1]; if (nx.y || (nx.x && w.g.bounds[nx.x].depot)) return null;
      w.live.forEach(function (q) { if (q === p || q.dir !== p.dir || q.type === '入換') return; for (var k = 0; k < q.steps.length - 1; k++) { var z = q.steps[k]; if (z.s !== s.s) continue; if (z.ln !== s.ln || z.ad || z.k === s.k || z.ord >= s.ord || q.steps[k + 1].y) return; if (!k && !q.train && q.state === 'plan' && w.il.now > s.dep + 120) return; var a = p.steps[j - 1], b = q.steps[k - 1]; if (a && b && a.s === b.s && a.ad && !b.ad && b.ord < a.ord) return;   // 手前の駅で順序が変わった列車
        if (!best || z.ord < best.o) best = { q: q, o: z.ord }; } });
      return best && best.q;
    }
    w.first = first;
    var last = {};
    function prc() {
      var il = w.il, g = w.g, now = il.now, id, req = []; w.auto = true;
      for (id in il.sig) { var s = il.sig[id]; if (s.lever && (!s.route || (il.act[s.route] && il.act[s.route].used))) il.signalLever(id, false); }
      w.live = w.trips.filter(function (p) { return p.state === 'plan' || p.state === 'run'; }); w.waits = []; var ctl = w.trains.map(function (t) { return t.ctl(L.ctl || 2600); }), head = {};   // 信号機ごとに、一番近い列車だけが進路を取る
      ctl.forEach(function (c) { if (c) { var k = c.sigs[0].id; if (head[k] === undefined || c.d < head[k]) head[k] = c.d; } });
      w.trains.forEach(function (t, ti) {
        if (t.eb || t.fault > 60) return; if (t.state === 'dwell' && t.noExit(t.head())) { var z = t.trip.steps[t.i]; if (now >= z.dep && t.dwellT >= t.need) w.waits.push({ at: '発', t: t, s: z.s, why: '進路なし' }); return; }
        var c = ctl[ti]; if (!c || !c.target || c.d > head[c.sigs[0].id]) return; var st = c.sigs[0].st, tg = c.target, cur = t.trip.steps[c.j - 1], start = c.sigs[0].kind !== 'home';
        if (start && cur) { if (cur.hold || w.holds[st + t.trip.dir]) return; if (t.state === 'dwell' && (now < cur.dep - 25 || t.dwellT < t.need - 20)) return; }
        var r = null; c.sigs.forEach(function (sg) { g.routesOf[sg.id].forEach(function (x) { x = g.routes[x]; var e = g.exits[x.exit]; if (r) return; if (e.edge ? (tg.s === st ? g.edges[e.edge].trk === tg.k && g.edges[e.edge].plat === st : tg.y === e.edge) : !(tg.s === st) && !tg.y && (!start || t.lane(cur, e)) && Object.keys(g.reach(x.edges[x.edges.length - 1], x.dir)).some(function (q) { return t.match(q, tg); })) r = x; }); });
        if (!r) { if (t.state === 'dwell' || t.v < 0.1) w.waits.push({ at: start ? '発' : '着', t: t, s: st, why: '進路なし' }); return; }
        if (start && cur && cur.s === st) { var f = first(t.trip, c.j - 1); if (f) { if (now > cur.dep + 15) w.waits.push({ at: start ? '発' : '着', t: t, s: st, first: f, why: '順序待ち' }); return; } }
        req.push({ at: start ? '発' : '着', t: t, r: r, st: st, o: start ? cur ? cur.ord || cur.dep || now : now : tg.s !== undefined ? tg.arr - 60 : now });
      });
      req.sort(function (a, b) { return a.o - b.o; }); var claim = {};
      req.forEach(function (q) {
        var r = q.r, end = r.tcs[r.tcs.length - 1], x = g.exits[r.exit], full = x.edge && (il.tc[end].down || il.tc[end].lock); if (il.sig[r.sig].route) return;
        if (full) { if (now > q.o + 60) w.waits.push({ at: q.at, t: q.t, s: q.st, why: x.label + ' 在線' }); return; }
        var hit = r.tcs.some(function (c) { return claim[c]; }); r.tcs.forEach(function (c) { claim[c] = 1; });
        if (hit || r.tcs.some(function (c) { return il.tc[c].down; }) || il.why(r)) { if (now > q.o + 120 && (q.t.v < 0.1 || held['wait' + q.t.trip.no + '.' + q.st + q.at])) w.waits.push({ at: q.at, t: q.t, s: q.st, why: il.why(r) || '支障' }); return; }
        var m = w.mode[q.st]; if (m === 'C' || (m === 'PRC' && !w.ctc[q.st])) return;
        if (m === '駅') { last[r.id] = last[r.id] || now; if (now - last[r.id] < 15) return; } last[r.id] = 0;   // 駅扱いは、電話で打ち合わせてから扱う
        il.signalLever(r.sig, true); if (il.setRoute(r.id)) il.act[r.id].owner = q.t.trip.no;
      });
      w.auto = false;
    }
    /* 手動進路制御(中央扱い) */
    w.setRoute = function (sig, exit) {
      var sg = w.g.signals[sig], st = sg.st, r = w.g.routes[sig + '-' + exit]; if (w.mode[st] !== 'C') return w.mode[st] + '扱い中'; if (!w.ctc[st]) return '中央から制御できません'; if (!r) return '進路がありません';
      if (w.il.sig[sig].route) return sg.no + ' は ' + w.g.exits[w.g.routes[w.il.sig[sig].route].exit].label + ' へ設定済み'; var bad = w.il.why(r); if (bad) return bad; w.il.signalLever(sig, true); w.il.setRoute(r.id); w.event('扱い', S[st].name + ' ' + sg.no + '›' + w.g.exits[exit].label + ' 設定'); return null;
    };
    w.clearRoute = function (sig) { var st = w.g.signals[sig].st; if (w.mode[st] !== 'C') return w.mode[st] + '扱い中'; if (!w.il.sig[sig].route) return '進路がありません'; w.il.signalLever(sig, false); w.event('扱い', S[st].name + ' ' + w.g.signals[sig].no + ' 解除'); return null; };
    w.setMode = function (st, m) { if (m !== '駅' && !w.ctc[st]) return '中央から制御できません'; if (m === 'PRC') { var hd = Object.keys(w.il.pt).filter(function (k) { return w.il.pt[k].hand && +k.slice(0, 2) - 1 === st; })[0]; if (hd) return hd.slice(3) + '号 手回し中です'; } w.mode[st] = m; w.event('扱い', S[st].name + ' ' + { PRC: 'PRC', C: '中央', '駅': '駅' }[m] + '扱い'); return null; };
    w.pointCmd = function (id, v) { var st = +id.slice(0, 2) - 1; if (w.mode[st] !== 'C') return w.mode[st] + '扱い中'; if (!w.ctc[st]) return '中央から制御できません'; w.il.pointLever(id, v); w.event('扱い', w.ptName(id) + ' ' + { N: '単独 定位', R: '単独 反位', C: '単独 解除' }[v]); return null; };

    /* ---- 線路の支障(人身事故・線路内立入り・倒木)。物があるかぎり列車は手前で止まる */
    w.block = function (gap, dirs, name, min, more) {
      var site = { gap: gap, dirs: dirs, name: name, t: w.il.now, until: w.il.now + min * 60, est: Math.round(min * (0.8 + 0.5 * w.rnd()) / 5) * 5 }; Object.assign(site, more || {});
      site.edges = Object.keys(w.g.edges).filter(function (k) { var e = w.g.edges[k]; if (e.gap !== gap || dirs.indexOf(e.lk) < 0) return false; return e.f[0] < site.pos + 0.01 && e.f[1] >= site.pos - 0.01; });
      if (!site.edges.length) site.edges = Object.keys(w.g.edges).filter(function (k) { var e = w.g.edges[k]; return e.gap === gap && dirs.indexOf(e.lk) >= 0 && !e.f[0]; });
      w.sites.push(site); return site;
    };
    function sites() {
      var o2 = {}; w.sites = w.sites.filter(function (s) { if (w.il.now >= s.until) { w.radio('現地', S[s.gap].name + '—' + S[s.gap + 1].name + '間 ' + s.name + ' 支障なくなりました。線路に異常ありません'); w.event('支障', S[s.gap].name + '—' + S[s.gap + 1].name + ' ' + s.name + ' 復旧'); return false; } s.edges.forEach(function (e) { o2[e] = s; }); return true; }); w.obst = o2;
    }
    function weather() {
      var k = 1 / 600; if (w.rnd() < k) { var h = o.fault >= 2 ? 1 : 0; w.windGoal = w.rnd() < 0.12 + 0.2 * h ? 17 + w.rnd() * 10 : 2 + w.rnd() * 9; if (o.off && o.off.wind) w.windGoal = Math.min(w.windGoal, 11); w.rainGoal = w.rnd() < 0.2 + 0.2 * h ? 5 + w.rnd() * 40 : 0; }
      w.wind = Math.max(0, w.wind + (w.windGoal - w.wind) / 300 + (w.rnd() - 0.5) * 1.1); w.rain = Math.max(0, w.rain + (w.rainGoal - w.rain) / 400);
      // 橋りょうの風の規制: 基準は推測の値
      var W1 = rule.wind.on || 20; if (W1 > 20 && w.windGoal > 17) w.windGoal = Math.max(w.windGoal, W1 + 1);
      if (w.wind >= (rule.wind.off || 17)) w.gust = w.il.now; var lim = w.wind >= W1 ? 1 : w.windOn && w.il.now - w.gust < CALM ? 1 : 0; if (lim && !w.windOn) { w.radio('防災情報', rule.wind.name + ' 風速 ' + W1 + 'メートル。' + rule.wind.text + 'の規制値です'); w.windT = w.il.now; } if (!lim && w.windOn) w.radio('防災情報', rule.wind.name + ' 風速 規制値を下回り、10分続きました'); w.windOn = lim;
      if (lim && w.il.now - w.windT > 300 && !w.windBad && rule.wind.gaps.some(function (i) { return w.lkAll(i).split('').some(function (d) { return !(w.tsr[i + d] && w.tsr[i + d] <= (rule.wind.v || 45)); }); })) { w.windBad = 1; w.event('重大', '強風の徐行規制が手配されていません'); } if (!lim) w.windBad = 0;
    }

    /* ---- 故障・できごと */
    var next = null;   // 間隔は秒に丸める(Math.log の最後の桁はブラウザで違ってよい決まりなので、マルチプレイで計算がずれないように)
    function faults() {
      if (!o.fault) return; var mean = o.fault === 1 ? 2700 : 1100; if (next === null) next = w.il.now + 200 - Math.round(Math.log(1 - w.rnd()) * mean * 0.5);
      if (w.il.now < next) return; next = w.il.now + 240 - Math.round(Math.log(1 - w.rnd()) * mean);
      var pick = function (a) { return a[Math.floor(w.rnd() * a.length)]; }, r = w.rnd(), run = w.trains.filter(function (t) { return t.state === 'run' && t.v > 5 && w.g.edges[t.head()].gap !== undefined && !t.fault; });
      var off = o.off || {}, no = function () { return off[r < 0.38 || (r >= 0.9 && r < 0.95) || (L.feed && r >= 0.965 && r < 0.98) ? 'equip' : L.feed && r >= 0.98 ? 'quake' : r < 0.6 ? 'sick' : r < 0.75 ? 'intrude' : r < 0.9 ? 'train' : 'body']; }; for (var n = 0; no() && n < 200; n++) r = w.rnd(); if (no()) return;   // 設定で切った障害は起こさない
      if (r < 0.12) w.fail('tc', pick(Object.keys(w.il.tc))); else if (r < 0.32) w.fail('pt', pick(Object.keys(w.il.pt)), pick(['N', 'R', 'both'])); else if (r < 0.38) w.fail('lamp', pick(Object.keys(w.il.sig)));
      else if (r < 0.6) { var a = pick(w.trains.filter(function (t) { return t.trip.type !== '回送' && t.trip.type !== '入換'; })); if (a) w.fail('sick', a); }
      else if (r < 0.75) w.fail('intrude', Math.floor(w.rnd() * (S.length - 1))); else if (r < 0.9) { if (run.length) w.fail('train', pick(run)); } else if (r < 0.95) w.fail('ctc', pick(Object.keys(w.mode))); else if (L.feed && r >= 0.965) w.fail(r < 0.98 ? 'feed' : 'quake', Math.floor(w.rnd() * (r < 0.98 ? L.feed.length : S.length - 1))); else if (run.length) w.fail('body', pick(run));
    }
    w.fail = function (kind, id, v) {
      if (kind === 'tc') w.il.tc[id].fault = true;
      if (kind === 'pt') w.il.pt[id].jam = v || 'both';
      if (kind === 'lamp') w.il.sig[id].lampOut = true;
      if (kind === 'sick') { id.sick = 150 + w.rnd() * 300; w.radio(id, '車内で急病のお客さまです。次の停車駅で救護を願います'); }
      if (kind === 'train') { id.fault = 180 + w.rnd() * 600; if (w.rnd() < 0.4) id.limp = rule.limp || 45; w.radio(id, '車両故障の表示が出ました。停車して点検します'); }
      if (kind === 'ctc') { w.ctc[id] = false; w.radio('システム', S[id].name + ' 中央との伝送が切れました。駅扱いに切り替えてください'); w.jobs.push({ t: w.il.now + 900 + w.rnd() * 1800, fn: function () { w.ctc[id] = true; w.radio('システム', S[id].name + ' 伝送が復旧しました'); } }); }
      if (kind === 'intrude') { var si = rule.site && rule.site.intrude, ak = w.lkAll(id), s = w.block(id, w.rnd() < 0.5 ? ak : ak.length > 2 ? ak[Math.floor(w.rnd() * ak.length)] : w.rnd() < 0.5 ? 'R' : 'L', si ? si[0] : '線路内立入り', 6 + w.rnd() * 9, { pos: w.rnd() }); w.radio('駅', S[id].name + '—' + S[id + 1].name + '間 ' + w.lkName(id, s.dirs) + ' ' + (si ? si[1] : '線路内に人が立ち入りました。確認に向かいます')); w.event('支障', S[id].name + '—' + S[id + 1].name + ' ' + s.name); }
      if (kind === 'quake') w.quake(id); if (kind === 'feed') w.trip1(id);
      if (kind === 'body') { var sb = rule.site && rule.site.body, e = w.g.edges[id.head()], m = 45 + w.rnd() * 35; id.fault = m * 60; id.v = Math.min(id.v, 5); var q = w.block(e.gap, w.lkAll(e.gap), sb ? sb[0] : '人身事故', m, { pos: (e.f[0] + e.f[1]) / 2 }); id.told.mid = 1; w.radio(id, S[e.gap].name + '—' + S[e.gap + 1].name + '間 ' + (sb ? sb[1] : '人と接触し停車しました。' + w.lkName(e.gap, w.lkAll(e.gap)) + 'の運転を見合わせてください')); w.radio('現地', (sb ? sb[0] : '人身事故') + ' 運転再開見込み 約' + q.est + '分'); w.event('支障', S[e.gap].name + '—' + S[e.gap + 1].name + ' ' + (sb ? sb[0] : '人身事故') + ' ' + w.lkName(e.gap, w.lkAll(e.gap))); }
    };
    /* 警報を短い間に付けたり消したりしない(ユーザーの指示 2026-12-27)。待ちは HOLD 秒、風は CALM 秒続いてから変える。長さは推測の値 */
    var held = {}, HOLD = 60, CALM = 600;
    function alarms() { // 警報の一覧。key ごとに 1 つ
      var il = w.il, k, on = {}, was = {}, add = function (key, s, lv) { on[key] = [s, lv || 1]; }; w.alarms.forEach(function (a) { was[a.key] = a; });   // was: 今出ている警報。転換のやり直し中・列車が通る間に消さない
      for (k in il.pt) if (il.pt[k].fail || il.pt[k].burst || (il.pt[k].t > 0 && was['pt' + k])) add('pt' + k, w.ptName(k) + (il.pt[k].burst ? ' 割出し' : ' 不転換'), 2);
      for (k in il.sig) if (il.sig[k].lampOut) add('lamp' + k, w.sigName(k) + (L.atc ? ' ATC送信不良' : ' 断芯'), 2);
      for (k in il.tc) { var c = il.tc[k]; if (c.fault && (!c.train || was['tc' + k])) { c.odd = c.odd || il.now; if (il.now - c.odd > 60) add('tc' + k, w.tcName(k) + ' 不正落下', 2); } else c.odd = 0; }
      for (k in w.ctc) if (!w.ctc[k]) add('ctc' + k, S[k].name + ' 伝送断', 2);
      w.sites.forEach(function (s) { add('site' + s.t, S[s.gap].name + '—' + S[s.gap + 1].name + ' ' + s.name, 2); });
      if (L.feed) w.feed.forEach(function (f, i) { if (!f.on) add('feed' + i, L.feed[i].name + ' 停電' + (f.why ? '(' + f.why + ')' : ''), 2); });
      for (k in w.slow1) if (!(w.tsr[k] && w.tsr[k] <= 70)) add('seis' + k, S[parseInt(k, 10)].name + '—' + S[parseInt(k, 10) + 1].name + ' ' + (k.slice(-1) === 'R' ? '下り' : '上り') + ' 初列車の徐行 未手配');
      if (w.windOn) add('wind', rule.wind.name + ' 風速規制', 2); if (il.estop) add('estop', '全信号 停止現示', 2); if (w.stop) add('stop', '全列車 停止手配中', 2);
      w.waits.forEach(function (q) { k = 'wait' + q.t.trip.no + '.' + q.s + q.at; var z = held[k] || (held[k] = { a: il.now }); z.z = il.now; z.s = S[q.s].name + ' ' + q.t.trip.no + ' ' + q.why + (q.first ? '(' + q.first.no + ')' : ''); });
      for (k in held) if (il.now - held[k].z >= HOLD) delete held[k]; else if (held[k].z - held[k].a >= HOLD) add(k, held[k].s);   // 待ちは、続いてから出し、なくなって続いてから消す
      w.trips.forEach(function (p) { if (p.state === 'plan' && !p.prev && !p.from && !p.pool && !p.extraWait && p.steps[0].dep < il.now + 600) add('veh' + p.no, S[p.steps[0].s].name + ' ' + p.no + ' 充当車両なし'); });
      w.trains.forEach(function (t) { if (t.trip.state === 'done' && !t.trip.next && t.dwellT > 120) add('idle' + t.trip.no, t.trip.no + ' 折返し運用なし'); });
      
      w.alarms = Object.keys(on).map(function (key) { var a = was[key] || { key: key, t: il.now, ack: quiet }; a.s = on[key][0]; a.lv = on[key][1]; return a; });
    }
    w.ack = function () { w.alarms.forEach(function (a) { a.ack = true; }); };

    /* ---- き電(新幹線)。停電した区間の列車は非常ブレーキで止まる。点検の後に送電する */
    w.slow1 = {}; if (L.feed) {
      w.feed = L.feed.map(function () { return { on: true, why: '', ok: 0, job: false }; }); w.seis = {}; w.dark = function (e) { return !w.feed[L.feedOf(e)].on; };
      w.feedOff = function (i, why, min) { var f = w.feed[i]; f.on = false; f.why = why; f.need = min; f.ok = min ? 0 : 1; f.job = false; f.t = w.il.now; };
      w.quake = function (gap) {
        var a = S[gap].km, b = S[gap + 1].km, gal = 45 + Math.round(w.rnd() * 95), hit = []; L.feed.forEach(function (f, i) { if (f.b > a && f.a < b) { hit.push(f.name); w.feedOff(i, '地震', 12 + w.rnd() * 10); } });
        w.seis[gap] = { t: w.il.now, gal: gal }; w.slow1[gap + 'R'] = w.slow1[gap + 'L'] = 1; w.radio('防災情報', S[gap].name + '—' + S[gap + 1].name + '間 地震計 ' + gal + 'ガル。き電を自動で停止しました。線路と電気設備を点検してください'); w.event('支障', S[gap].name + '—' + S[gap + 1].name + ' 地震 ' + gal + 'ガル き電停止 ' + hit.length + '区間');
      };
      w.trip1 = function (i) { if (!w.feed[i].on) return; w.feedOff(i, '遮断', 6 + w.rnd() * 6); w.radio('電力', L.feed[i].name + ' き電が遮断しました。原因を調べます'); w.event('支障', L.feed[i].name + ' き電遮断'); };
      w.inspect = function (i) { var f = w.feed[i]; if (f.on) return '送電中です'; if (f.job) return '点検中です'; if (f.ok) return '点検は終わっています'; f.job = true; w.event('手配', L.feed[i].name + ' 点検'); w.radio('施設・電力', L.feed[i].name + ' 点検に出ます'); w.jobs.push({ key: 'feed' + i, t: w.il.now + f.need * 60, fn: function () { f.job = false; f.ok = 1; w.radio('施設・電力', L.feed[i].name + ' 点検終わり。異常ありません。送電できます' + (f.why === '地震' ? '。初列車は 70キロ以下で願います' : '')); } }); return null; };
      w.powerOn = function (i) { var f = w.feed[i]; if (f.on) return '送電中です'; if (!f.ok) return '点検が終わっていません'; f.on = true; f.why = ''; w.event('手配', L.feed[i].name + ' 送電'); w.radio('電力', L.feed[i].name + ' 送電しました'); return null; };
      w.powerOff = function (i) { var f = w.feed[i]; if (!f.on) return '停電しています'; w.feedOff(i, '指令', 0); w.event('手配', L.feed[i].name + ' 停電'); w.radio('電力', L.feed[i].name + ' 停電しました'); return null; };
      w.resumeAll = function () { var n = 0; w.trains.forEach(function (t) { if (t.eb && t.v === 0 && !w.dark(w.g.edges[t.head()])) { w.cmd(t.trip.no, 'resume'); n++; } }); return n ? null : '運転再開を待つ列車はありません'; };
    }
    function feeds() { // 地震の後の初列車が通り終わったか
      w.trains.forEach(function (t) { var e = w.g.edges[t.head()], k = e.gap === undefined ? null : e.gap + t.dir; if (t.gk && t.gk !== k && w.slow1[t.gk]) { delete w.slow1[t.gk]; w.radio(t, S[parseInt(t.gk, 10)].name + '—' + S[parseInt(t.gk, 10) + 1].name + '間 線路に異常ありません'); } t.gk = k && (w.slow1[k] ? (t.gk === k || e.f[t.dir === 'R' ? 0 : 1] === (t.dir === 'R' ? 0 : 1)) : false) ? k : null; });
    }

    /* ---- 通告と手配 */
    w.find = function (no) { return w.trains.filter(function (t) { return t.trip.no === no; })[0]; };
    w.cmd = function (no, c) {
      var t = w.find(no); if (!t) return '在線していません';
      if (c === 'pass') { var n = t.nextSignal(); if (!n || t.v > 0.1 || n.d > (t.state === 'dwell' ? (L.atc ? 320 : 60) : 80) || w.il.sig[n.s.id].aspect !== 'R') return L.atc ? '停止限界の手前に停車していません' : '停止現示の信号機の手前に停車していません'; if (n.s.kind === 'block' && t.wait < 60) return '停車後1分を経過していません'; t.permit = n.s.id; w.radio(t, w.sigName(n.s.id) + (n.s.kind === 'block' ? (L.atc ? ' 30キロ以下で次の閉塞まで' : ' 15キロ以下で次の信号機まで') : L.atc ? ' 確認扱いにより進行、30キロ以下' : ' 代用手信号により進行、45キロ以下') + '、了解'); }
      if (c === 'resume') { if (t.v > 0) return '走行中です'; if (!t.eb) return '運転再開の指示は要りません'; if (w.dark && w.dark(w.g.edges[t.head()])) return '停電中です'; t.eb = false; t.restrict = L.atc ? 30 : 15; w.radio(t, t.restrict + 'キロ以下で運転再開、了解'); }
      if (c === 'stop') { t.eb = true; t.permit = null; w.radio(t, '直ちに停止、了解'); }
      w.event('通告', no + ' ' + { pass: '停止信号越え', resume: '運転再開', stop: '停止' }[c]); return null;
    };
    w.allStop = function (on) { w.stop = on; w.event('通告', on ? '全列車 停止手配' : '全列車 停止手配 解除'); };
    w.setTsr = function (gap, dir, v) { if ((w.tsr[gap + dir] || 0) === v) return v ? '手配済みです' : '徐行は手配されていません'; if (v) w.tsr[gap + dir] = v; else delete w.tsr[gap + dir]; w.event('通告', S[gap].name + '—' + S[gap + 1].name + ' ' + w.lkName(gap, dir, 3) + (v ? ' 徐行 ' + v + 'キロ' : ' 徐行解除')); return null; };
    w.setHold = function (st, dir, on) { if (on) w.holds[st + dir] = true; else delete w.holds[st + dir]; w.event('通告', S[st].name + ' ' + (dir === 'R' ? '下り' : '上り') + (on ? ' 出発抑止' : ' 抑止解除')); };
    /* 保守の出動。着いて調べ、直すまで時間がかかる。故障が無ければ「異常なし」 */
    w.dispatch = function (kind, id) {
      var key = kind + id; if (w.jobs.some(function (j) { return j.key === key; })) return '出動中です';
      var name = kind === 'pt' ? w.ptName(id) : kind === 'tc' ? w.tcName(id) : w.sigName(id); w.event('手配', name + ' 保守出動'); w.radio('信号保守', name + ' 出動します');
      w.jobs.push({ key: key, t: w.il.now + 420 + w.rnd() * 600, fn: function () {
        var q = kind === 'pt' ? w.il.pt[id] : kind === 'tc' ? w.il.tc[id] : w.il.sig[id], bad = kind === 'pt' ? q.jam || q.burst : kind === 'tc' ? q.fault : q.lampOut; if (!bad) { w.radio('信号保守', name + ' 点検、異常ありません'); return; }
        w.radio('信号保守', name + ' 到着。' + (kind === 'pt' ? (q.burst ? '割出し' : '不転換') : kind === 'tc' ? '列車なしで落下' : L.atc ? 'ATC送信不良' : '主灯断芯') + ' を確認、復旧にかかります');
        w.jobs.push({ key: key, t: w.il.now + 240 + w.rnd() * 600, fn: function () { if (kind === 'pt') { q.jam = null; if (q.burst) { q.burst = false; q.t = L.time.turnout; } } else if (kind === 'tc') q.fault = false; else q.lampOut = false; w.radio('信号保守', name + ' 復旧、試験良好'); w.event('手配', name + ' 復旧'); } });
      } }); return null;
    };
    /* 手回し: 駅係員が現地で転換して鎖錠する。回路に列車がいる間はしない */
    w.crank = function (id, to) {
      var p = w.il.pt[id], key = 'crank' + id, nm = w.ptName(id); if (w.jobs.some(function (j) { return j.key === key; })) return '手配中です';
      if (to === 'off') { if (!p.hand) return '手回し中ではありません'; w.jobs.push({ key: key, t: w.il.now + 60, fn: function () { p.hand = false; w.radio('駅', nm + ' 手回しハンドル収納'); } }); return null; }
      if (p.burst) return '損傷のため手回しできません'; w.event('手配', nm + ' 手回し ' + (to === 'N' ? '定位' : '反位')); w.radio('駅', nm + ' ' + (to === 'N' ? '定位' : '反位') + ' へ手回し、向かいます');
      w.jobs.push({ key: key, t: w.il.now + 200 + w.rnd() * 100, fn: function () { if (w.il.ptLocked(id) && p.pos !== to) { w.radio('駅', nm + ' 鎖錠中のため転換できません'); return; } p.hand = true; p.fail = false; p.t = 0; p.cmd = p.pos = p.from = to; w.radio('駅', nm + ' ' + (to === 'N' ? '定位' : '反位') + ' 転換、鎖錠よし'); } }); return null;
    };
    sync(); if (o.look) return; w.il.step(0); w.run(T1 - T0); quiet = false; w.il.now = T1; w.logs = []; w.calls = []; w.stats.mid = 0; w.stats.max = 0;
  }
  World.DT = DT;
  if (node) module.exports = World; else RS.World = World;
})(typeof window !== 'undefined' ? window : globalThis);
