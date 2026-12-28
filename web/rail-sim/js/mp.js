/* マルチプレイの中身。通信は js/net.js、画面は js/mp-ui.js。
 * 計算は種(seed)と操作だけで決まり、どのブラウザでも同じになる(tools/test_mp_same.js)。そこで、状態その物は配らない。
 *   ホスト: 時計を進め、「何刻みまで進んでよいか(run.t)」と「何番目の操作を、何刻み目に入れるか(cmd)」を配る。操作の順番はホストだけが決める
 *   ゲスト: 同じ計算を run.t まで進め、cmd を同じ刻みに入れる。操作は要求(req)としてホストへ送り、ホストが担当を確かめて cmd にする
 * 途中から入った人・ホストを引き継いだ人・開き直した人は、始めの種と cmd から計算し直して追いつく。1 分(模擬)ごとに計算の要約を比べ、違えば計算し直す */
(function (root) {
  'use strict';
  var RS = root.RS, N = RS.net, DT = RS.World.DT, C = RS.cmd, CHK = 240, TAKE = root.RS_TAKEOVER || 40000, SESS = 'rail-mp', MINE = 'rail-mp-mine', COLORS = ['#d94f3d', '#2f6fd0', '#2f9e4f', '#d08a00', '#7d52c9', '#c84f9c'];
  var R = null, W = null, uid = null, subs = [], giving = false, timers = [], M = RS.mp = { TAKE: TAKE };
  M.ui = null;   // main.js が入れる: begin(路線, 時, 障害, 切った障害, 種, 済んだら), quit(文)
  M.on = function (f) { subs.push(f); }; function emit(k, x) { subs.forEach(function (f) { f(k, x); }); }
  function store(b, k, v) { try { if (v === null) b.removeItem(k); else if (v === undefined) return b.getItem(k); else b.setItem(k, v); } catch (e) {} return null; }
  function mine(c, add) { var l = (store(localStorage, MINE) || '').split(',').filter(function (x) { return /^\d{4}$/.test(x) && x !== c; }); if (add) l.push(c); store(localStorage, MINE, l.length ? l.slice(-20).join() : null); return l; }
  M.room = function () { return R; }; M.world = function () { return W; }; M.uid = function () { return uid; };
  M.host = function () { return !!R && R.host === uid; }; M.live = function () { return !!W; }; M.playing = function () { return !!R && R.set.phase === 'playing'; };
  M.me = function () { return R && R.players[uid]; };
  M.people = function () { return R ? Object.keys(R.players).map(function (u) { return R.players[u]; }).filter(function (p) { return p && p.uid; }).sort(function (a, b) { return a.joinedAt - b.joinedAt || (a.uid < b.uid ? -1 : 1); }) : []; };
  M.name = function (v) { if (v !== undefined) { v = clean(v); store(localStorage, 'rail-mp-name', v || null); } return store(localStorage, 'rail-mp-name') || ''; };
  /* 名前を付けていない人は「指令員」「指令員2」… */
  function plain(ps, me) { var h = ps.filter(function (p) { return p && p.uid !== me; }).map(function (p) { return p.name; }), n = 1; while (h.indexOf('指令員' + (n > 1 ? n : '')) >= 0) n++; return '指令員' + (n > 1 ? n : ''); }
  M.rename = function (v) { M.name(v); if (R) N.me({ name: M.name() || plain(M.people(), uid) }).catch(function (e) { emit('msg', N.why(e)); }); };
  function clean(s) { return String(s).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 16); }
  function put(o) { return N.put(o).catch(function (e) { emit('msg', N.why(e)); }); }

  /* ---- 部屋 */
  function person(room) {
    var ps = Object.keys(room && room.players || {}).map(function (u) { return room.players[u]; }), has = function (k, v) { return ps.some(function (p) { return p[k] === v; }); };
    return { uid: uid, name: M.name() || plain(ps, uid), role: room ? ['train', 'route', 'gear'].filter(function (r) { return !has('role', r); })[0] || 'train' : 'lead', color: COLORS.filter(function (c) { return !has('color', c); })[0] || COLORS[ps.length % 6], joinedAt: Date.now(), v: 'menu' };
  }
  M.create = async function (set, pub) {
    uid = await N.connect(); var p = {}; p[uid] = person(null); var c = await N.create({ set: Object.assign({ phase: 'lobby', no: 0 }, set), run: { t: 0, c: 0 }, players: p }, pub); enter(c); return c;
  };
  M.join = async function (c, back) {
    uid = await N.connect(); var room = await N.join(c), me = room.players && room.players[uid], n = Object.keys(room.players || {}).length;
    if (me && !me.offline && !back) throw Object.assign(new Error('同じブラウザの別の画面で入っています'), { say: 1 }); if (!me && back) throw Object.assign(new Error('部屋から外れています'), { say: 1 }); if (!me && n >= 6) throw Object.assign(new Error('満員です'), { say: 1 });
    if (me) await N.me({ offline: null, offlineAt: null, v: 'menu', name: M.name() || me.name }); else { var o = {}; o['players/' + uid] = person(room); await N.put(o); } enter(c); return c;
  };
  function enter(c) {
    vw = 'menu'; R = { code: c, set: {}, players: {}, run: null, cmds: [], cursors: {}, chat: [], keys: [], memo: null, host: null, link: true, no: null, seen: false, log: [] }; store(sessionStorage, SESS, c); mine(c, true);
    N.watch({
      players: function (v) { if (!R) return; if (v[uid]) R.seen = true; else if (R.seen) return drop('ホストが部屋から外しました'); R.players = v; if (v[uid] && v[uid].offline && R.link) { N.me({ offline: null, offlineAt: null }).catch(function () {}); N.drop(M.host()); } pub(); emit('room'); },
      set: function (v) {
        if (!R) return; var was = R.set.phase; R.set = v; if (R.no !== null && v.no !== R.no) { R.cmds = []; R.log = []; R.bad = 0; } R.no = v.no; pub(); emit('room');
        if (v.phase === 'lobby' && W) { W = null; M.ui.quit(M.host() ? '' : 'ホストが運転を終えました'); } else if (v.phase === 'playing' && (W ? W.no !== v.no : was === 'lobby' || R.back)) M.play(); R.back = false;
      },
      run: function (v) { if (R && v) R.run = v; }, cmd: function (k, v) { if (R) R.cmds[+k.slice(1)] = v; }, cursors: function (v) { if (R) { R.cursors = v; emit('cur'); } }, memo: function (v) { if (R) { R.memo = v; emit('memo'); } },
      chat: function (v, k) { if (!R) return; R.chat.push(v); R.keys.push(k); if (R.chat.length > 60) R.chat.shift(); if (M.host() && R.keys.length > 80) N.trim('chat', R.keys.splice(0, 20)); emit('chat', v); },
      host: function (u) {
        if (!R) return; var was = R.host; R.host = u; if (u === uid && was !== uid) { N.drop(true); pub(); } if (was === uid && u !== uid) { N.unserve(); N.drop(false); var led = W && W.drive; if (W) W.drive = false; if (led && !giving) M.play(); giving = false; } emit('room');   // 切れている間にホストが替わった時は、自分だけ進んだ分を捨てて計算し直す
      },
      gone: function () { drop('部屋がなくなりました'); },
      link: function (v) { if (!R) return; var back = v && !R.link; R.link = v; if (back) { N.me({ offline: null, offlineAt: null }).catch(function () {}); N.drop(M.host()); } emit('room'); }
    });
    N.drop(false); timers = [setInterval(function () { N.alive(); }, 60000), setInterval(watch, 2000)]; N.alive(); setTimeout(sweep, 5000);
  }
  function close() { timers.forEach(clearInterval); timers = []; store(sessionStorage, SESS, null); R = null; var had = !!W; W = null; return had; }
  function drop(s) { var c = N.code; N.leave(); if (c) mine(c); var had = close(); if (had) M.ui.quit(s); emit('room'); emit('msg', s); }
  M.leave = async function () {   // ホストは、ほかの人に渡してから出る。だれもいなければ部屋を閉じる
    if (!R) return; var c = R.code, o = others(); if (M.host()) { if (o.length) await M.give(o[0].uid); else { close(); mine(c); await N.dissolve(); emit('room'); return; } } close(); mine(c); await N.leave(); emit('room');
  };
  M.dissolve = async function () { if (!M.host()) return; var c = R.code; close(); mine(c); await N.dissolve(); emit('room'); };
  function sweep() { var l = mine(R && R.code, !!R).filter(function (c) { return !R || c !== R.code; }); if (l.length) N.sweep(l).then(function (d) { d.forEach(function (c) { mine(c); }); }).catch(function () {}); }
  function others() { return M.people().filter(function (p) { return p.uid !== uid && !p.offline; }).sort(function (a, b) { return (a.v === 'menu') - (b.v === 'menu'); }); }
  function pub() { if (M.host() && R.set.line) { var me = M.me(); if (me) N.list1({ hostName: me.name, count: Math.min(6, M.people().length), phase: R.set.phase, line: R.set.line }); } }
  M.give = async function (u) { if (!M.host() || !R.players[u] || R.players[u].offline) return; giving = true; if (W && W.drive) { W.drive = false; await flush(); } N.unserve(); await N.host(u); };
  M.kick = function (u) { if (M.host() && u !== uid) return N.kick(u).catch(function (e) { emit('msg', N.why(e)); }); };
  M.role = function (r) { return N.me({ role: r }).catch(function (e) { emit('msg', N.why(e)); }); };
  M.set = function (o) { if (!M.host()) return; var x = {}; Object.keys(o).forEach(function (k) { x['set/' + k] = o[k]; }); return put(x); };
  M.say = function (s) { s = String(s).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 100); if (!s || !R) return; return N.push('chat', { u: uid, n: M.me().name, s: s, at: Date.now() + (N.now() - Date.now()) }).catch(function (e) { emit('msg', N.why(e)); }); };
  M.memo = function (s) { return put({ memo: { s: String(s).slice(0, 1000), n: M.me().name, at: Math.round(N.now()) } }); };
  /* ホストが切れて 40 秒たったら、残った人のうち(運転中の人を先に)一番早く入った人が引き継ぐ */
  function watch() {
    if (!R || !R.link || M.host() || !R.host || !M.me()) return; var h = R.players[R.host]; if (h && !(h.offline && N.now() - h.offlineAt > TAKE + 1000)) return;
    var l = M.people().filter(function (p) { return !p.offline; }), q = l.filter(function (p) { return p.v !== 'menu'; }), f = (M.playing() && q.length ? q : l)[0]; if (f && f.uid === uid) N.host(uid).then(function () { if (M.playing() && !W) M.set({ phase: 'lobby' }); }).catch(function () {});
  }
  M.resume = async function () { var c = store(sessionStorage, SESS); if (!c) { if (mine().length) setTimeout(sweep, 3000); return; } try { await M.join(c, true); if (R) R.back = true; } catch (e) { store(sessionStorage, SESS, null); emit('room'); emit('msg', N.why(e)); } };

  /* ---- 運転 */
  M.start = async function () {
    if (!M.host()) return; var b = new Uint32Array(1); crypto.getRandomValues(b); await put({ cmd: null, req: null, run: { t: 0, c: 0 }, 'set/phase': 'playing', 'set/seed': b[0] % 16777214 + 1, 'set/no': (R.set.no | 0) + 1, 'set/speed': RS.conf.speed || 1, 'set/off': Object.keys(RS.conf.off).join() });
  };
  M.play = function () {   // 始めの状態を作る。後は step() が追いつかせる
    var s = R.set, off = {}; (s.off || '').split(',').forEach(function (k) { if (k) off[k] = 1; }); W = null;
    M.ui.begin(s.line, s.hour, s.fault, off, s.seed, function (w) { if (!R || R.set.no !== s.no || R.set.phase !== 'playing') return false; W = { w: w, no: s.no, n: 0, ap: 0, drive: false, acc: 0, hist: { 0: C.hash(w) }, wait: {}, pub: 0, pt: -1, late: true }; R.log = []; return true; });
  };
  var vw = 'menu', vt = 0; M.view = function (v) { if (!R || v === vw) return; vw = v; clearTimeout(vt); vt = setTimeout(function () { if (R) N.me({ v: vw }).catch(function () {}); }, 300); };
  /* 盤からメニューへ戻る。ホストは運転中の人に渡し、だれもいなければ運転を終える */
  M.out = async function () { if (!W) return; if (M.host()) { var o = others().filter(function (p) { return p.v !== 'menu'; })[0]; if (o) await M.give(o.uid); else { W = null; await M.set({ phase: 'lobby' }); return; } } W = null; };
  M.endAll = function () { W = null; return M.set({ phase: 'lobby' }); };
  function apply(c) {
    var r = null, a, s = ''; try { a = JSON.parse(c.a); s = C.text(W.w, c.c, a); r = C.run(W.w, c.c, a); } catch (e) { r = '失敗しました'; }
    if (!r && s) { var p = R.players[c.u]; R.log.push({ t: W.w.il.now, n: p ? p.name : '', c: p ? p.color : '#888888', s: s }); if (R.log.length > 200) R.log.shift(); } var f = c.u === uid && c.i && W.wait[c.i]; if (f) { delete W.wait[c.i]; f(r); } return r;
  }
  function tick() { W.w.tick(); W.n++; if (W.n % CHK === 0) { W.hist[W.n] = C.hash(W.w); delete W.hist[W.n - CHK * 30]; } }
  function flush() { var m = Math.floor(W.n / CHK) * CHK, h = m + ':' + W.hist[m]; W.pub = performance.now(); W.pt = W.n; return put({ 'run/t': W.n, 'run/c': W.ap, 'run/h': h }); }
  function lead(c) { var o = {}; o['cmd/c' + String(W.ap).padStart(6, '0')] = c; W.ap++; o['run/t'] = W.n; o['run/c'] = W.ap; W.pub = performance.now(); W.pt = W.n; put(o); return apply(c); }
  function asked(q) { var p = q && R && R.players[q.u]; if (!p || !W || !W.drive || !C.can(p.role, q.c) || q.c === 'off' || typeof q.a !== 'string') return; lead({ n: W.n, u: q.u, c: q.c, a: q.a, i: String(q.i) }); }
  /* 操作。結果(できない理由か null)は、計算に入った時に done へ返る */
  M.send = function (c, a, done) {
    var p = M.me(), s = JSON.stringify(a); if (!p || W.late) return done('追いつくまでお待ちください'); if (!C.can(p.role, c) && !(c === 'off' && M.host())) return done('担当外です（' + C.ROLES[p.role] + '）'); if (!C.ok(W.w, c, a) || s.length > 200) return done('その操作は今はできません');
    if (M.host() && W.drive) return done(lead({ n: W.n, u: uid, c: c, a: s })); if (!R.link) return done('通信が切れています');
    var i = Math.random().toString(36).slice(2, 10), w = W, fail = function (t) { if (w.wait[i]) { delete w.wait[i]; done(t); } }; W.wait[i] = done; setTimeout(function () { fail('ホストから返事がありません'); }, 8000); N.push('req', { u: uid, c: c, a: s, i: i }).catch(function (e) { fail(N.why(e)); });
  };
  /* 100 ms ごとに main.js が呼ぶ。d = 前からの秒。戻り値は、追いついている途中か */
  M.step = function (d, hold) {
    var t0 = performance.now(), run = R.run; if (!run) return true;
    if (W.drive) {
      if (!hold) W.acc = Math.min(600, W.acc + d * (R.set.speed === undefined ? 1 : R.set.speed)); for (var k = 0; W.acc >= DT && !W.w.over && k++ < 400 && performance.now() < t0 + 80;) { tick(); W.acc -= DT; } if (W.n !== W.pt && performance.now() - W.pub > 240) flush(); return false;
    }
    var far = run.t - W.n > CHK, lim = t0 + (far ? 170 : 80);
    for (;;) { var c = R.cmds[W.ap]; if (W.ap < run.c) { if (!c) break; if (c.n < W.n) { redo(); return true; } if (c.n === W.n) { apply(c); W.ap++; continue; } } if (W.n >= run.t || performance.now() > lim) break; tick(); }
    var h = String(run.h || '').split(':'); if (W.hist[h[0]] !== undefined && W.hist[h[0]] !== h[1] && W.n >= +h[0]) { redo(); return true; }
    if (W.n >= run.t && W.ap >= run.c) { W.late = false; if (M.host()) { W.drive = true; W.acc = 0; W.pt = W.n; N.serve(asked); } } else if (run.t - W.n > CHK) W.late = true;
    return W.late;
  };
  M.togo = function () { return W && R.run ? [W.w.il.now, W.w.il.now + (R.run.t - W.n) * DT] : null; };
  function redo() { R.bad = (R.bad | 0) + 1; if (R.bad > 2) { var h = W.w; drop('計算がホストと合いません。ページを開き直してください'); return h; } M.play(); }
})(window);
