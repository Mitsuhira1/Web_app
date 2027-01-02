/* 画面の組み立てと時計 */
(function () {
  'use strict';
  var RS = window.RS, D = RS.draw, H = D.html, $ = function (i) { return document.getElementById(i); }, w = null, menu, board, mons = [], acc = 0, last = 0, none = function () {}, k = 1, seen = {}, calls = 0, page = 0, pageAt = 0, mute = false, hold = false, M = RS.mp, talk = false;
  var TABS = [['yard', '在線・進路', 'Yard'], ['dia', 'ダイヤ', 'Dia'], ['ops', '運転整理', 'Ops'], ['call', '通告', 'Call'], ['equip', '設備状態', 'Equip'], ['help', '取扱', 'Help']], CREW = ['crew', '連絡', 'Crew'];
  var act = {
    /* 操作は全部ここを通す(js/cmd.js の表)。結果(できない理由か null)は done に渡す */
    run: function (c, a, done) { if (RS.mp && RS.mp.live()) RS.mp.send(c, a, done || none); else (done || none)(RS.cmd.run(w, c, a)); },
    click: function () { RS.sound.click(); }, deny: function () { RS.sound.deny(); }, scale: function () { return k; }, redraw: function () { mons.forEach(function (m) { m.v.render(); }); },
    leave: function () { end('運転指令 引継書  ' + D.hms(w.il.now)); },
    station: function (i) { act.click(); mons[0].open('yard'); mons[0].v.show(i); },
    near: function (p) { var S = w.L.stations, t = p.train && p.train.trip === p ? p.train : null, i = t ? t.i : 0; for (; i < p.steps.length; i++) if (p.steps[i].s !== undefined && !p.steps[i].v && S[p.steps[i].s].inter && !p.steps[i].ad) return p.steps[i].s; i = p.steps.length - 1; while (p.steps[i].s === undefined || !S[p.steps[i].s].inter) i--; return p.steps[i].s; },
    menu: function (p, s, e) { act.click(); var r = $('stage').getBoundingClientRect(); RS.menu(w, act, p, s, (e.clientX - r.left) / k + 6, (e.clientY - r.top) / k + 6); },
    train: function (no, e) { var p = w.trip(no); if (p) { if (p.type === '入換' && p.next) p = p.next; act.menu(p, act.near(p), e); } }
  };
  function Mon(host, tab) {
    var self = this, tabs = M.live() ? TABS.concat([CREW]) : TABS, bar = H(host, 'div', 'bar'), body = H(host, 'div', 'body'), views = {}, btns = {}; host.textContent = ''; host.appendChild(bar); host.appendChild(body); var clk = H(host, 'div', 'clk');
    tabs.forEach(function (t) { btns[t[0]] = H(bar, 'button', '', t[1]); btns[t[0]].onclick = function () { act.click(); self.open(t[0]); }; }); H(bar, 'i'); H(bar, 'button', '', '警報確認').onclick = function () { act.click(); act.run('ack', [], function (r) { if (r) act.deny(); }); }; H(bar, 'button', '', '鳴動停止').onclick = function () { act.click(); mute = true; };
    if (host.id === 'm1' && board.zoom) (function (Z) { var b = H(null, 'div', 'bz'), q = function (s, t, n) { var e = H(b, 'button', '', s); e.setAttribute('aria-label', t); e.onclick = function () { act.click(); Z.to(n()); }; return e; }; bar.insertBefore(b, bar.querySelector('i').nextSibling); H(b, 'span', '', '表示盤'); var a = q('-', '表示盤を縮小', function () { return Z.z / 1.5; }), c = q('', '表示盤を等倍に戻す', function () { return 1; }), d = q('+', '表示盤を拡大', function () { return Z.z * 1.5; }); c.className = 'n'; (Z.on = function () { c.textContent = Z.z.toFixed(1) + '倍'; a.disabled = c.disabled = Z.z <= 1; d.disabled = Z.z >= Z.max; })(); })(board.zoom);
    if (host.id === 'm2') { var cb = H(bar, 'button', 'sys', '設定'), mb = H(bar, 'button', 'sys', 'メニュー'); cb.id = 'set'; mb.id = 'quit'; cb.onclick = function () { act.click(); confUp(); $('conf').hidden = false; }; mb.onclick = function () { act.click(); act.leave(); }; }
    this.open = function (t) { if (self.tab === t) return; RS.closeMenu(); self.tab = t; if (t === 'crew') talk = false; tabs.forEach(function (q) { btns[q[0]].classList.toggle('on', q[0] === t); if (views[q[0]]) views[q[0]].host.hidden = q[0] !== t; }); if (!views[t]) { var h = H(body, 'section', 'v-' + t), C = tabs.filter(function (q) { return q[0] === t; })[0][2]; views[t] = new RS[C === 'Yard' && w.L.yard || C](h, w, act); views[t].host = h; } self.v = views[t]; self.v.show(); };
    this.tick = function (un) { D.set(clk, '#', D.hms(w.il.now)); btns.call.classList.toggle('new', un && self.tab !== 'call'); if (btns.crew) btns.crew.classList.toggle('new', talk && self.tab !== 'crew'); self.v.render(); };
    /* 今見ている画面の印(参加者の表とカーソルで使う) */
    this.key = function () { var q = /^(yard|equip)$/.test(self.tab) && self.v.host.querySelector('.tt button.on'), i = q && q.dataset.i; return self.tab + (i ? (i < 0 ? 'x' + -i : i) : ''); };
    this.size = function () { self.v.show(); }; this.open(tab);
  }
  function fit() { var W = window.innerWidth, h = window.innerHeight; k = Math.min(W / 1920, h / 1080); var sh = Math.min(1536, h / k); $('stage').style.cssText = 'height:' + sh + 'px;transform:translate(' + Math.max(0, (W - 1920 * k) / 2) + 'px,' + Math.max(0, (h - sh * k) / 2) + 'px) scale(' + k + ')'; RS.closeMenu(); if (w) mons.forEach(function (m) { m.size(); }); else menu.size(); }
  function start(h, e) { begin(menu.line().layout, h, e, RS.conf.off, (Date.now() & 0xffffff) || 1); }
  /* ok: マルチプレイの時だけ。できた計算を渡し、いらなくなっていれば false が返る */
  function begin(L, h, e, off, seed, ok) {
    var keep = ok && mons.length ? mons.map(function (m) { return m.tab; }) : null; if (ok) { w = null; $('wait').hidden = false; $('waitt').textContent = ''; }
    RS.sound.unlock(); RS.sound.click(); RS.sound.room(true); menu.busy(true); if (RS.conf.full && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
    setTimeout(function () {
      var nw = new RS.World(L, { start: h * 3600, fault: e, off: off, seed: seed }); menu.busy(false); if (ok && !ok(nw)) { $('wait').hidden = true; return; } w = RS.w = nw; $('wait').hidden = !ok; $('over').hidden = true; $('menu').hidden = true; $('room').className = w.L.css || ''; $('room').hidden = false; $('over').hidden = $('conf').hidden = true; if (!RS.conf.speed) RS.conf.speed = 1; seen = {}; calls = 0; mute = false; RS.sel = null;
      board = new RS[w.L.board || 'Board']($('board'), w, act); $('room').classList.toggle('long', !!board.at); talk = false; mons = [new Mon($('m1'), keep ? keep[0] : RS.conf.m1), new Mon($('m2'), keep ? keep[1] : RS.conf.m2)]; last = performance.now(); acc = 0; draw();
    }, 30);
  }
  function end(t) { RS.sound.hush(); $('endall').hidden = !(M.live() && M.host()); $('over').hidden = false; $('overt').textContent = t; var some = function (l) { return !l.length ? 'なし' : l.slice(0, 3).join('、') + (l.length > 3 ? ' 他' + (l.length - 3) : ''); }, S = w.L.stations, s = w.stats, tb = $('overs'), n = 0, sum = 0; w.trips.forEach(function (p) { var z = p.steps.filter(function (q) { return q.s !== undefined; }).pop(); if (p.state === 'done' && z && z.aa > w.t1 && p.type !== '入換') { n++; sum += Math.max(0, z.aa - z.arr); } }); tb.textContent = ''; [['到着した列車', n + '本'], ['平均の遅れ', (n ? Math.round(sum / n) : 0) + '秒'], ['最大の遅れ', Math.floor(s.max / 60) + '分'], ['駅間停車', s.mid + '件'], ['運休', s.cancel + '本'], ['警報', some(w.alarms.map(function (a) { return a.s; }))], ['徐行', some(Object.keys(w.tsr).map(function (k) { var i = parseInt(k, 10); return S[i].name + '—' + S[i + 1].name + ' ' + w.lkName(i, k.slice(-1), 3) + ' ' + w.tsr[k] + 'km/h'; }))], ['抑止', some(Object.keys(w.holds).map(function (k) { return S[parseInt(k, 10)].name + (k.slice(-1) === 'R' ? ' 下り' : ' 上り'); }))], ['PRC 以外の駅', some(S.filter(function (z) { return z.inter && w.mode[z.i] !== 'PRC'; }).map(function (z) { return z.name; }))]].forEach(function (q) { var r = H(tb, 'tr'); H(r, 'td', '', q[0]); H(r, 'td', '', q[1]); }); }
  // 押せない(薄い)ボタンは click が来ないので、押した時に鳴らす
  document.addEventListener('pointerdown', function (e) { var b = e.button === 0 && e.target.closest && e.target.closest('button'); if (b && b.disabled) RS.sound.deny(); }, true);
  function quit(s) { var mp = s !== undefined || !!M.room(); $('wait').hidden = true; RS.closeMenu(); $('conf').hidden = true; RS.sound.hush(); RS.sound.room(false); $('room').hidden = true; $('menu').hidden = false; w = null; mons = []; RS.sel = null; M.view('menu'); menu.show(); if (mp) menu.multi(s); }
  $('back').onclick = function () { act.click(); if (M.live()) M.out().then(function () { quit(''); }); else quit(); };
  $('endall').onclick = function () { act.click(); M.endAll(); quit(''); };
  M.ui = { begin: function (id, h, e, off, seed, ok) { begin(RS.lines.filter(function (l) { return l.id === id; })[0].layout, h, e, off, seed, ok); }, quit: quit };
  M.on(function (k, c) { if (k === 'chat' && w && c.u !== M.uid() && c.at > Date.now() - 20000 && !mons.some(function (m) { return m.tab === 'crew'; })) { talk = true; RS.sound.note(); } if (k === 'room' && w && M.live()) confUp(); });
  $('stay').onclick = function () { act.click(); $('over').hidden = true; };
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.menu')) RS.closeMenu(); }, true); window.addEventListener('blur', RS.closeMenu); document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if ($('menu1')) RS.closeMenu(); else if (!$('conf').hidden) $('confx').onclick(); else if (!$('over').hidden && w && !w.over) $('stay').onclick(); });
  window.addEventListener('beforeunload', function (e) { if (w && !w.over && !M.live()) e.preventDefault(); });   // 1 人の運転は残らないので、閉じる・読み直す前にブラウザに確かめさせる(マルチは同じ部屋に戻れる)
  var confUp = RS.confPanel($('confs'), act.click); $('confx').onclick = function () { act.click(); $('conf').hidden = true; };
  /* 時計は現実と同じ速さで進む。止める・速めるのは設定の中だけ(盤には置かない。ユーザーの指示 2026-12-26・27)。裏のタブで遅れた分は、戻った時に追いつく */
  function advance() {
    var n = performance.now(), d = (n - last) / 1000; last = n; if (!w || w.over) return;
    if (M.live()) { var late = M.step(d, hold); if (!M.live() || !w) return; $('wait').hidden = !late; if (late) { var g = M.togo(); if (g) $('waitt').textContent = D.hms(g[0]) + ' / ' + D.hms(g[1]); calls = w.calls.length; seen = {}; w.alarms.forEach(function (a) { seen[a.key] = a.lv; }); return; } M.view(mons.map(function (m) { return m.key(); }).join('/')); }
    else if (!hold) acc = Math.min(600, acc + d * RS.conf.speed); var c = 0, lim = performance.now() + 80; while (!M.live() && acc >= RS.World.DT && c++ < 400 && performance.now() < lim) { w.tick(); acc -= RS.World.DT; }
    var fresh = false, now = {}; w.alarms.forEach(function (a) { if (!seen[a.key] && !a.ack) { if (a.lv > 1) mute = false; else fresh = true; } now[a.key] = a.lv; }); if (Object.keys(seen).some(function (q) { return seen[q] > 1 && !now[q]; })) RS.sound.clear(); else if (fresh) RS.sound.note(); seen = now;
    RS.sound.buzzer(mute ? 0 : w.alarms.reduce(function (m, a) { return a.lv < 2 || a.ack ? m : Math.max(m, /^site|^quake/.test(a.key) || /割出し|地震/.test(a.s) ? 2 : 1); }, 0));   // 支障・地震・割出しは重い警報
    if (w.calls.length > calls) { var c1 = w.calls.slice(calls); calls = w.calls.length; c1.forEach(RS.sound.call); w.unread = true; } if (mons.some(function (m) { return m.tab === 'call'; })) w.unread = false;
    if (w.over && $('over').hidden) { $('stay').hidden = true; end(D.hms(w.over.t) + '  ' + w.over.s); } else if (!w.over) $('stay').hidden = false;
  }
  var ab = [];
  function draw() {
    if (!w) return; board.render(); mons.forEach(function (m) { m.tick(w.unread); });
    var l = w.alarms.slice().sort(function (a, b) { return b.lv - a.lv || (a.ack - b.ack) || b.t - a.t; }), n = l.length > 8 ? 7 : 8, box = $('alarms'), top = l.reduce(function (m, a) { return Math.max(m, a.t); }, 0); if (n === 8 || top !== pageAt) { page = 0; pageAt = top; } if (page * n >= l.length) page = 0; var rest = l.length - n; l = l.slice(page * n, page * n + n);   // 「他」を押すと次の 7 件。新しい警報が出たら頭へ戻る
    while (ab.length < 8) { ab.push(H(box, 'div')); ab[ab.length - 1].onclick = function () { if (this.more) { act.click(); page++; draw(); return; } if (!this.a) return; act.click(); if (board.at) { var S = w.L.stations, s = this.a.s, i = S.map(function (q) { return [s.indexOf(q.name), -q.name.length, q.i]; }).filter(function (q) { return q[0] >= 0; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; })[0]; if (i) board.at(i[2]); } var m = mons[0].tab === 'help' ? mons[0] : mons[1]; m.open('help'); m.v.at('arp', RS.arpOf(this.a, w.L.rule.code)); }; } ab.forEach(function (e, i) { var a = i < n ? l[i] : null, t = a && a.s.replace(/(下|上)り(外|内)側線|(下|上)り(列|電)車線/, '$1$2$3$4').replace(/(下|上)り本線/, '$1り').replace('番線 ', '番 '); e.a = a; D.set(e, '#', a ? D.hm(a.t) + ' ' + t : i === n ? '他' + rest : ''); e.more = !a && i === n; D.set(e, 'class', a ? 'l' + a.lv + (a.ack ? '' : ' new') + (t.length > 18 ? ' lg' : '') : ''); });
  }
  RS.cursors.init($('stage'), function () { return mons; }, act.scale); menu = new RS.Start($('menu'), act.scale, start); fit(); menu.show(); RS.pick = menu.pick; setInterval(advance, 100); setInterval(draw, 250); window.addEventListener('resize', fit); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); RS.draw.now = draw; RS.hold = function (v) { hold = v; }; M.resume().then(function () { if (M.room() && !w) menu.multi(); });   // 検査と撮影だけが使う
})();
