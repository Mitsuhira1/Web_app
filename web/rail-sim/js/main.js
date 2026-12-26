/* 画面の組み立てと時計 */
(function () {
  'use strict';
  var RS = window.RS, D = RS.draw, H = D.html, $ = function (i) { return document.getElementById(i); }, w = null, board, mons = [], speed = 1, acc = 0, last = 0, k = 1, seen = {}, calls = 0, mute = false;
  var TABS = [['yard', '在線・進路', 'Yard'], ['dia', 'ダイヤ', 'Dia'], ['ops', '運転整理', 'Ops'], ['call', '通告', 'Call'], ['equip', '設備状態', 'Equip'], ['help', '取扱', 'Help']];
  var act = {
    click: function () { RS.sound.click(); }, deny: function () { RS.sound.deny(); }, scale: function () { return k; }, redraw: function () { mons.forEach(function (m) { m.v.render(); }); },
    station: function (i) { act.click(); mons[0].open('yard'); mons[0].v.show(i); },
    near: function (p) { var S = w.L.stations, t = p.train && p.train.trip === p ? p.train : null, i = t ? t.i : 0; for (; i < p.steps.length; i++) if (p.steps[i].s !== undefined && !p.steps[i].v && S[p.steps[i].s].inter && !p.steps[i].ad) return p.steps[i].s; i = p.steps.length - 1; while (p.steps[i].s === undefined || !S[p.steps[i].s].inter) i--; return p.steps[i].s; },
    menu: function (p, s, e) { act.click(); var r = $('stage').getBoundingClientRect(); RS.menu(w, act, p, s, (e.clientX - r.left) / k + 6, (e.clientY - r.top) / k + 6); },
    train: function (no, e) { var p = w.trip(no); if (p) { if (p.type === '入換' && p.next) p = p.next; act.menu(p, act.near(p), e); } }
  };
  function Mon(host, tab) {
    var self = this, bar = H(host, 'div', 'bar'), body = H(host, 'div', 'body'), views = {}, btns = {}; host.textContent = ''; host.appendChild(bar); host.appendChild(body); var clk = H(host, 'div', 'clk');
    TABS.forEach(function (t) { btns[t[0]] = H(bar, 'button', '', t[1]); btns[t[0]].onclick = function () { act.click(); self.open(t[0]); }; }); H(bar, 'i'); H(bar, 'button', '', '警報確認').onclick = function () { act.click(); w.ack(); }; H(bar, 'button', '', '鳴動停止').onclick = function () { act.click(); mute = true; };
    this.open = function (t) { if (self.tab === t) return; RS.closeMenu(); self.tab = t; TABS.forEach(function (q) { btns[q[0]].classList.toggle('on', q[0] === t); if (views[q[0]]) views[q[0]].host.hidden = q[0] !== t; }); if (!views[t]) { var h = H(body, 'section', 'v-' + t), C = TABS.filter(function (q) { return q[0] === t; })[0][2]; views[t] = new RS[C](h, w, act); views[t].host = h; } self.v = views[t]; self.v.show(); };
    this.tick = function (un) { D.set(clk, '#', D.hms(w.il.now)); btns.call.classList.toggle('new', un && self.tab !== 'call'); self.v.render(); };
    this.size = function () { self.v.show(); }; this.open(tab);
  }
  function fit() { var W = window.innerWidth, h = window.innerHeight; k = Math.min(W / 1920, h / 1080); var sh = Math.min(1536, h / k); $('stage').style.cssText = 'height:' + sh + 'px;transform:translate(' + Math.max(0, (W - 1920 * k) / 2) + 'px,' + Math.max(0, (h - sh * k) / 2) + 'px) scale(' + k + ')'; RS.closeMenu(); if (w) mons.forEach(function (m) { m.size(); }); }
  function setSpeed(v) { speed = v; document.querySelectorAll('[data-s]').forEach(function (b) { b.classList.toggle('on', +b.dataset.s === v); }); }
  function start() {
    RS.sound.unlock(); RS.sound.click(); var f = $('f'), b = f.querySelector('button'); b.textContent = '準備中'; b.disabled = true;
    setTimeout(function () {
      w = RS.w = new RS.World(RS.layout, { start: +f.start.value * 3600, fault: +f.fault.value, seed: (Date.now() & 0xffffff) || 1 }); b.textContent = '着任'; b.disabled = false; $('menu').hidden = true; $('room').hidden = false; $('over').hidden = true; seen = {}; calls = 0; mute = false; RS.sel = null;
      board = new RS.Board($('board'), w, act); mons = [new Mon($('m1'), 'yard'), new Mon($('m2'), 'dia')]; setSpeed(1); last = performance.now(); acc = 0; draw();
    }, 30);
  }
  function end(t) { $('over').hidden = false; $('overt').textContent = t; var s = w.stats, tb = $('overs'), n = 0, sum = 0; w.trips.forEach(function (p) { var z = p.steps.filter(function (q) { return q.s !== undefined; }).pop(); if (p.state === 'done' && z && z.aa > w.t1 && p.type !== '入換') { n++; sum += Math.max(0, z.aa - z.arr); } }); tb.textContent = ''; [['到着した列車', n + '本'], ['平均の遅れ', (n ? Math.round(sum / n) : 0) + '秒'], ['最大の遅れ', Math.floor(s.max / 60) + '分'], ['駅間停車', s.mid + '件'], ['運休', s.cancel + '本']].forEach(function (q) { var r = H(tb, 'tr'); H(r, 'td', '', q[0]); H(r, 'td', '', q[1]); }); setSpeed(0); }
  document.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { act.click(); if (!w.over) setSpeed(+b.dataset.s); }; });
  // 押せない(薄い)ボタンは click が来ないので、押した時に鳴らす
  document.addEventListener('pointerdown', function (e) { var b = e.button === 0 && e.target.closest && e.target.closest('button'); if (b && b.disabled) RS.sound.deny(); }, true);
  $('snd').onclick = function () { RS.sound.set(!RS.sound.get()); this.textContent = RS.sound.get() ? '音 入' : '音 切'; act.click(); };
  $('quit').onclick = function () { act.click(); end(D.hms(w.il.now) + ' 退任'); }; $('back').onclick = function () { act.click(); $('room').hidden = true; $('menu').hidden = false; w = null; mons = []; };
  $('stay').onclick = function () { act.click(); $('over').hidden = true; setSpeed(1); };
  $('f').onsubmit = function (e) { e.preventDefault(); start(); };
  document.addEventListener('pointerdown', function (e) { if (!e.target.closest('.menu') && !e.target.closest('canvas,.hit,tr')) RS.closeMenu(); }); document.addEventListener('keydown', function (e) { if (e.key === 'Escape') RS.closeMenu(); });
  function advance() {
    var n = performance.now(), d = Math.min(3, (n - last) / 1000); last = n; if (!w) return; acc += d * speed; var c = 0, lim = performance.now() + 80; while (acc >= RS.World.DT && c++ < 400 && performance.now() < lim) { w.tick(); acc -= RS.World.DT; } if (acc > 4) acc = 4;
    w.alarms.forEach(function (a) { if (!seen[a.key] && !a.ack && a.lv > 1) mute = false; }); var now = {}; w.alarms.forEach(function (a) { now[a.key] = 1; }); seen = now;
    RS.sound.buzzer(!mute && w.alarms.some(function (a) { return a.lv > 1 && !a.ack; }));
    if (w.calls.length > calls) { calls = w.calls.length; RS.sound.phone(); w.unread = true; } if (mons.some(function (m) { return m.tab === 'call'; })) w.unread = false;
    if (w.over && $('over').hidden) { $('stay').hidden = true; end(D.hms(w.over.t) + '  ' + w.over.s); } else if (!w.over) $('stay').hidden = false;
  }
  var ab = [];
  function draw() {
    if (!w) return; board.render(); mons.forEach(function (m) { m.tick(w.unread); });
    var l = w.alarms.slice().sort(function (a, b) { return b.lv - a.lv || (a.ack - b.ack) || b.t - a.t; }), n = 5, box = $('alarms'); while (ab.length < n) { ab.push(H(box, 'div')); ab[ab.length - 1].onclick = function () { if (!this.a) return; act.click(); var m = mons[0].tab === 'help' ? mons[0] : mons[1]; m.open('help'); m.v.at('arp', RS.arpOf(this.a)); }; } ab.forEach(function (e, i) { var a = l[i]; e.a = a; D.set(e, '#', a ? D.hm(a.t) + ' ' + a.s : ''); D.set(e, 'class', a ? 'l' + a.lv + (a.ack ? '' : ' new') : ''); });
    $('more').textContent = l.length > n ? '他' + (l.length - n) : '';
  }
  setInterval(advance, 100); setInterval(draw, 250); window.addEventListener('resize', fit); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); fit(); RS.draw.now = draw;
})();
