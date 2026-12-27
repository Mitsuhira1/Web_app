/* 画面の組み立てと時計 */
(function () {
  'use strict';
  var RS = window.RS, D = RS.draw, H = D.html, $ = function (i) { return document.getElementById(i); }, w = null, menu, board, mons = [], acc = 0, last = 0, k = 1, seen = {}, calls = 0, mute = false, hold = false;
  var TABS = [['yard', '在線・進路', 'Yard'], ['dia', 'ダイヤ', 'Dia'], ['ops', '運転整理', 'Ops'], ['call', '通告', 'Call'], ['equip', '設備状態', 'Equip'], ['help', '取扱', 'Help']];
  var act = {
    click: function () { RS.sound.click(); }, deny: function () { RS.sound.deny(); }, scale: function () { return k; }, redraw: function () { mons.forEach(function (m) { m.v.render(); }); },
    leave: function () { end('運転指令 引継書  ' + D.hms(w.il.now)); },
    station: function (i) { act.click(); mons[0].open('yard'); mons[0].v.show(i); },
    near: function (p) { var S = w.L.stations, t = p.train && p.train.trip === p ? p.train : null, i = t ? t.i : 0; for (; i < p.steps.length; i++) if (p.steps[i].s !== undefined && !p.steps[i].v && S[p.steps[i].s].inter && !p.steps[i].ad) return p.steps[i].s; i = p.steps.length - 1; while (p.steps[i].s === undefined || !S[p.steps[i].s].inter) i--; return p.steps[i].s; },
    menu: function (p, s, e) { act.click(); var r = $('stage').getBoundingClientRect(); RS.menu(w, act, p, s, (e.clientX - r.left) / k + 6, (e.clientY - r.top) / k + 6); },
    train: function (no, e) { var p = w.trip(no); if (p) { if (p.type === '入換' && p.next) p = p.next; act.menu(p, act.near(p), e); } }
  };
  function Mon(host, tab) {
    var self = this, bar = H(host, 'div', 'bar'), body = H(host, 'div', 'body'), views = {}, btns = {}; host.textContent = ''; host.appendChild(bar); host.appendChild(body); var clk = H(host, 'div', 'clk');
    TABS.forEach(function (t) { btns[t[0]] = H(bar, 'button', '', t[1]); btns[t[0]].onclick = function () { act.click(); self.open(t[0]); }; }); H(bar, 'i'); H(bar, 'button', '', '警報確認').onclick = function () { act.click(); w.ack(); }; H(bar, 'button', '', '鳴動停止').onclick = function () { act.click(); mute = true; };
    if (host.id === 'm2') { var cb = H(bar, 'button', 'sys', '設定'), mb = H(bar, 'button', 'sys', 'メニュー'); cb.id = 'set'; mb.id = 'quit'; cb.onclick = function () { act.click(); confUp(); $('conf').hidden = false; }; mb.onclick = function () { act.click(); act.leave(); }; }
    this.open = function (t) { if (self.tab === t) return; RS.closeMenu(); self.tab = t; TABS.forEach(function (q) { btns[q[0]].classList.toggle('on', q[0] === t); if (views[q[0]]) views[q[0]].host.hidden = q[0] !== t; }); if (!views[t]) { var h = H(body, 'section', 'v-' + t), C = TABS.filter(function (q) { return q[0] === t; })[0][2]; views[t] = new RS[C === 'Yard' && w.L.yard || C](h, w, act); views[t].host = h; } self.v = views[t]; self.v.show(); };
    this.tick = function (un) { D.set(clk, '#', D.hms(w.il.now)); btns.call.classList.toggle('new', un && self.tab !== 'call'); self.v.render(); };
    this.size = function () { self.v.show(); }; this.open(tab);
  }
  function fit() { var W = window.innerWidth, h = window.innerHeight; k = Math.min(W / 1920, h / 1080); var sh = Math.min(1536, h / k); $('stage').style.cssText = 'height:' + sh + 'px;transform:translate(' + Math.max(0, (W - 1920 * k) / 2) + 'px,' + Math.max(0, (h - sh * k) / 2) + 'px) scale(' + k + ')'; RS.closeMenu(); if (w) mons.forEach(function (m) { m.size(); }); else menu.size(); }
  function start(h, e) {
    RS.sound.unlock(); RS.sound.click(); menu.busy(true); if (RS.conf.full && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
    setTimeout(function () {
      w = RS.w = new RS.World(menu.line().layout, { start: h * 3600, fault: e, off: RS.conf.off, seed: (Date.now() & 0xffffff) || 1 }); menu.busy(false); $('menu').hidden = true; $('room').className = w.L.css || ''; $('room').hidden = false; $('over').hidden = $('conf').hidden = true; if (!RS.conf.speed) RS.conf.speed = 1; seen = {}; calls = 0; mute = false; RS.sel = null;
      board = new RS[w.L.board || 'Board']($('board'), w, act); $('room').classList.toggle('long', !!board.at); mons = [new Mon($('m1'), RS.conf.m1), new Mon($('m2'), RS.conf.m2)]; last = performance.now(); acc = 0; draw();
    }, 30);
  }
  function end(t) { $('over').hidden = false; $('overt').textContent = t; var some = function (l) { return !l.length ? 'なし' : l.slice(0, 3).join('、') + (l.length > 3 ? ' 他' + (l.length - 3) : ''); }, S = w.L.stations, s = w.stats, tb = $('overs'), n = 0, sum = 0; w.trips.forEach(function (p) { var z = p.steps.filter(function (q) { return q.s !== undefined; }).pop(); if (p.state === 'done' && z && z.aa > w.t1 && p.type !== '入換') { n++; sum += Math.max(0, z.aa - z.arr); } }); tb.textContent = ''; [['到着した列車', n + '本'], ['平均の遅れ', (n ? Math.round(sum / n) : 0) + '秒'], ['最大の遅れ', Math.floor(s.max / 60) + '分'], ['駅間停車', s.mid + '件'], ['運休', s.cancel + '本'], ['警報', some(w.alarms.map(function (a) { return a.s; }))], ['徐行', some(Object.keys(w.tsr).map(function (k) { var i = parseInt(k, 10); return S[i].name + '—' + S[i + 1].name + ' ' + w.lkName(i, k.slice(-1), 3) + ' ' + w.tsr[k] + 'km/h'; }))], ['抑止', some(Object.keys(w.holds).map(function (k) { return S[parseInt(k, 10)].name + (k.slice(-1) === 'R' ? ' 下り' : ' 上り'); }))], ['PRC 以外の駅', some(S.filter(function (z) { return z.inter && w.mode[z.i] !== 'PRC'; }).map(function (z) { return z.name; }))]].forEach(function (q) { var r = H(tb, 'tr'); H(r, 'td', '', q[0]); H(r, 'td', '', q[1]); }); }
  // 押せない(薄い)ボタンは click が来ないので、押した時に鳴らす
  document.addEventListener('pointerdown', function (e) { var b = e.button === 0 && e.target.closest && e.target.closest('button'); if (b && b.disabled) RS.sound.deny(); }, true);
  $('back').onclick = function () { act.click(); $('room').hidden = true; $('menu').hidden = false; w = null; mons = []; RS.sel = null; menu.show(); };
  $('stay').onclick = function () { act.click(); $('over').hidden = true; };
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.menu')) RS.closeMenu(); }, true); window.addEventListener('blur', RS.closeMenu); document.addEventListener('keydown', function (e) { if (e.key === 'Escape') RS.closeMenu(); });
  var confUp = RS.confPanel($('confs'), act.click); $('confx').onclick = function () { act.click(); $('conf').hidden = true; };
  /* 時計は現実と同じ速さで進む。止める・速めるのは設定の中だけ(盤には置かない。ユーザーの指示 2026-12-26・27)。裏のタブで遅れた分は、戻った時に追いつく */
  function advance() {
    var n = performance.now(), d = (n - last) / 1000; last = n; if (!w || w.over) return; if (!hold) acc = Math.min(600, acc + d * RS.conf.speed); var c = 0, lim = performance.now() + 80; while (acc >= RS.World.DT && c++ < 400 && performance.now() < lim) { w.tick(); acc -= RS.World.DT; }
    w.alarms.forEach(function (a) { if (!seen[a.key] && !a.ack && a.lv > 1) mute = false; }); var now = {}; w.alarms.forEach(function (a) { now[a.key] = 1; }); seen = now;
    RS.sound.buzzer(!mute && w.alarms.some(function (a) { return a.lv > 1 && !a.ack; }));
    if (w.calls.length > calls) { var c1 = w.calls.slice(calls); calls = w.calls.length; if (c1.some(function (q) { return /^\d|^入/.test(q.from); })) RS.sound.radio(); else RS.sound.phone(); w.unread = true; } if (mons.some(function (m) { return m.tab === 'call'; })) w.unread = false;
    if (w.over && $('over').hidden) { $('stay').hidden = true; end(D.hms(w.over.t) + '  ' + w.over.s); } else if (!w.over) $('stay').hidden = false;
  }
  var ab = [];
  function draw() {
    if (!w) return; board.render(); mons.forEach(function (m) { m.tick(w.unread); });
    var l = w.alarms.slice().sort(function (a, b) { return b.lv - a.lv || (a.ack - b.ack) || b.t - a.t; }), n = l.length > 8 ? 7 : 8, box = $('alarms'); while (ab.length < 8) { ab.push(H(box, 'div')); ab[ab.length - 1].onclick = function () { if (!this.a) return; act.click(); if (board.at) { var S = w.L.stations, s = this.a.s, i = S.map(function (q) { return [s.indexOf(q.name), -q.name.length, q.i]; }).filter(function (q) { return q[0] >= 0; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; })[0]; if (i) board.at(i[2]); } var m = mons[0].tab === 'help' ? mons[0] : mons[1]; m.open('help'); m.v.at('arp', RS.arpOf(this.a, w.L.rule.code)); }; } ab.forEach(function (e, i) { var a = i < n ? l[i] : null, t = a && a.s.replace(/(下|上)り(外|内)側線|(下|上)り(列|電)車線/, '$1$2$3$4'); e.a = a; D.set(e, '#', a ? D.hm(a.t) + ' ' + t : l.length > n && i === n ? '他' + (l.length - n) : ''); D.set(e, 'class', a ? 'l' + a.lv + (a.ack ? '' : ' new') + (t.length > 18 ? ' lg' : '') : ''); });
  }
  menu = new RS.Start($('menu'), act.scale, start); fit(); menu.show(); RS.pick = menu.pick; setInterval(advance, 100); setInterval(draw, 250); window.addEventListener('resize', fit); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); RS.draw.now = draw; RS.hold = function (v) { hold = v; };   // 検査と撮影だけが使う
})();
