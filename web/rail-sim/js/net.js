/* マルチプレイの通信(Firebase Realtime Database)。部屋の読み書きだけをする。中身の意味は js/mp.js。
 * 置き場所: railsim/rooms/<4桁> と railsim/publicRooms/<4桁>(公開の部屋の一覧だけ)。規則は database-rules.json。やり方は発電所シミュレータの js/multiplayer.js と同じ */
(function (root) {
  'use strict';
  var RS = root.RS, CDN = 'https://www.gstatic.com/firebasejs/11.0.1/', ROOT = 'railsim/rooms/', PUB = 'railsim/publicRooms', TTL = 3 * 3600e3, IDLE = 600e3;
  var S = null, uid = null, code = null, offs = [], dcs = [], reqOff = null, pub = false, skew = 0, sig = '';
  var N = RS.net = { get uid() { return uid; }, get code() { return code; } };
  N.now = function () { return Date.now() + skew; };
  var R = function (p) { return S.m.ref(S.db, ROOT + code + (p ? '/' + p : '')); }, quiet = function (p) { return p.catch(function () {}); };
  var going = null; function load() { return going || (going = load1().catch(function (e) { going = null; throw e; })); }   // 同時に呼ばれても 1 回だけ読む
  async function load1() {
    var q = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-database.js'].map(function (f) { return import(CDN + f); })), app = q[0].initializeApp(RS.fb), auth;
    try { auth = q[1].initializeAuth(app, { persistence: [q[1].indexedDBLocalPersistence, q[1].browserLocalPersistence, q[1].inMemoryPersistence] }); } catch (e) { auth = q[1].getAuth(app); }
    S = { db: q[2].getDatabase(app), m: q[2], auth: auth, a: q[1] }; S.m.onValue(S.m.ref(S.db, '.info/serverTimeOffset'), function (s) { skew = +s.val() || 0; });
  }
  var sign = null; N.connect = async function () { await load(); if (S.auth.authStateReady) await S.auth.authStateReady(); if (S.auth.currentUser) uid = S.auth.currentUser.uid; if (!uid) { sign = sign || S.a.signInAnonymously(S.auth).finally(function () { sign = null; }); uid = (await sign).user.uid; } return uid; };
  /* エラーを、画面に出す短い文にする */
  N.why = function (e) { var c = String(e && (e.code || e.message) || e); return e && e.say ? e.message : /permission/i.test(c) ? '通信の規則で断られました' : /unauthorized-domain/.test(c) ? 'このページからはつなげません' : /network|fetch|import|disconnect/i.test(c) ? '通信できません' : '失敗しました（' + c.slice(0, 40) + '）'; };
  function err(s) { var e = new Error(s); e.say = 1; return e; }
  function roll() { var b = new Uint32Array(1), L = Math.floor(0x100000000 / 9000) * 9000; do crypto.getRandomValues(b); while (b[0] >= L); return String(1000 + b[0] % 9000); }
  function idle(r) { var t = N.now(); return !r || !r.players || (r.createdAt && t - r.createdAt >= TTL) || (typeof r.aliveAt === 'number' && t - r.aliveAt >= IDLE); }
  function wipe(c) { return quiet(S.m.remove(S.m.ref(S.db, PUB + '/' + c))).then(function () { return S.m.remove(S.m.ref(S.db, ROOT + c)); }); }
  N.create = async function (room, isPub) {
    code = null; for (var i = 0; i < 40 && !code; i++) { var c = roll(), s = await S.m.get(S.m.ref(S.db, ROOT + c)); if (!s.exists()) code = c; else if (idle(s.val())) { try { await wipe(c); code = c; } catch (e) {} } }
    if (!code) throw err('空いている番号がありません'); pub = !!isPub; sig = ''; room.roomId = code; room.hostUid = uid; room.createdAt = S.m.serverTimestamp(); room.isPublic = pub; await S.m.set(R(''), room); return code;
  };
  N.join = async function (c) { if (!/^\d{4}$/.test(c)) throw err('4桁の番号を入れてください'); var s = await S.m.get(S.m.ref(S.db, ROOT + c)); if (!s.exists() || (s.val().createdAt && N.now() - s.val().createdAt >= TTL)) throw err('部屋 ' + c + ' はありません'); code = c; pub = !!s.val().isPublic; sig = ''; return s.val(); };
  N.put = function (o) { return S.m.update(R(''), o); };          // 部屋の中の何か所かを 1 回で書く(全部通るか、全部通らないか)
  N.me = function (o) { var x = {}; Object.keys(o).forEach(function (k) { x['players/' + uid + '/' + k] = o[k]; }); return N.put(x); };
  N.push = function (p, o) { return S.m.set(S.m.push(R(p)), o); };
  N.cursor = function (o) { return quiet(o ? S.m.set(R('cursors/' + uid), o) : S.m.remove(R('cursors/' + uid))); };
  N.alive = function () { return quiet(S.m.set(R('aliveAt'), S.m.serverTimestamp())); };
  N.host = function (u) { return S.m.set(R('hostUid'), u); };
  N.kick = function (u) { return S.m.remove(R('players/' + u)).then(function () { return quiet(S.m.remove(R('cursors/' + u))); }); };
  /* 公開の部屋の一覧に出す中身(ホストだけ) */
  N.list1 = function (o) { if (!pub) return; var k = JSON.stringify(o); if (k === sig) return; sig = k; quiet(S.m.set(S.m.ref(S.db, PUB + '/' + code), Object.assign({ roomId: code, hostUid: uid, createdAt: S.m.serverTimestamp(), updatedAt: S.m.serverTimestamp() }, o)).catch(function (e) { sig = ''; throw e; })); };
  N.rooms = async function () {
    await N.connect(); var s = await S.m.get(S.m.ref(S.db, PUB)), o = s.val() || {}, t = N.now(); return Object.keys(o).filter(function (k) { return /^\d{4}$/.test(k) && o[k] && t - o[k].createdAt < TTL; }).map(function (k) { return { code: k, host: String(o[k].hostName), n: +o[k].count, on: o[k].phase === 'playing', line: o[k].line }; });
  };
  N.watch = function (f) {
    var m = S.m, v = function (p, cb) { offs.push(m.onValue(R(p), function (s) { cb(s.val()); }, function () {})); }, seen = false; v('players', function (x) { f.players(x || {}); }); v('set', function (x) { f.set(x || {}); }); v('run', function (x) { f.run(x); }); v('cursors', function (x) { f.cursors(x || {}); }); v('memo', function (x) { f.memo(x); });
    offs.push(m.onChildAdded(R('cmd'), function (s) { f.cmd(s.key, s.val()); }, function () {})); offs.push(m.onChildAdded(m.query(R('chat'), m.limitToLast(60)), function (s) { f.chat(s.val(), s.key); }, function () {}));
    v('hostUid', function (x) { if (x) { seen = true; f.host(x); } else if (seen) f.gone(); }); offs.push(m.onValue(m.ref(S.db, '.info/connected'), function (s) { f.link(s.val() === true); }));
  };
  /* ゲストからの操作の要求。ホストが受けて消す */
  N.serve = function (cb) { N.unserve(); reqOff = S.m.onChildAdded(R('req'), function (s) { quiet(S.m.remove(R('req/' + s.key))); cb(s.val()); }, function () {}); }; N.unserve = function () { if (reqOff) reqOff(); reqOff = null; };
  N.trim = function (p, keys) { var o = {}; keys.forEach(function (k) { o[p + '/' + k] = null; }); return quiet(S.m.update(R(''), o)); };
  N.unwatch = function () { offs.forEach(function (f) { f(); }); offs = []; N.unserve(); };
  /* 切れた時にサーバーがする後始末 */
  N.drop = function (host) { dcs.forEach(function (d) { quiet(d.cancel()); }); dcs = []; var m = S.m, a = m.onDisconnect(R('players/' + uid)), b = m.onDisconnect(R('cursors/' + uid)); quiet(a.update({ offline: true, offlineAt: m.serverTimestamp() })); quiet(b.remove()); dcs = [a, b]; if (host && pub) { var c = m.onDisconnect(m.ref(S.db, PUB + '/' + code)); quiet(c.remove()); dcs.push(c); sig = ''; } };
  function bye() { N.unwatch(); var d = dcs; dcs = []; return Promise.all(d.map(function (x) { return quiet(x.cancel()); })); }
  N.leave = async function () { if (!code) return; await bye(); await quiet(S.m.remove(R('players/' + uid))); await N.cursor(null); code = null; };
  N.dissolve = async function () { if (!code) return; var c = code; await bye(); code = null; await quiet(wipe(c)); };
  /* 入ったことのある部屋で、だれも使わなくなった物を消す(発電所と同じ。Cloud Functions は使わない) */
  N.sweep = async function (list) { await N.connect(); var out = []; for (var i = 0; i < list.length; i++) { try { var s = await S.m.get(S.m.ref(S.db, ROOT + list[i])); if (!s.exists()) out.push(list[i]); else if (idle(s.val())) { await wipe(list[i]); out.push(list[i]); } } catch (e) {} } return out; };
})(window);
