/* 指令卓のほかの画面: 運転整理・通告・設備状態・取扱、列車のメニュー */
(function (root) {
  'use strict';
  var RS = root.RS, D = RS.draw, H = D.html, DIR = { R: '下り', L: '上り' };
  var opt = function (sel, list, keep) { var key = list.map(function (q) { return q[0] + q[1]; }).join(); if (sel.__k === key) return; sel.__k = key; var v = sel.value; sel.textContent = ''; list.forEach(function (q) { var o = H(sel, 'option', '', q[1]); o.value = q[0]; }); if (list.some(function (q) { return String(q[0]) === v; })) sel.value = v; };
  var pickS = function (p, l) { var s = H(p, 'select'); s.setAttribute('aria-label', l); return s; };
  var btn = function (p, t, f, c) { var b = H(p, 'button', c || '', t); b.type = 'button'; b.onclick = f; return b; };
  var where = function (w, t) { var e = w.g.edges[t.head()], S = w.L.stations; if (e.gap !== undefined) return S[e.gap].name + '—' + S[e.gap + 1].name; if (e.bound) return w.g.bounds[e.bound].name; var i = +e.id.slice(0, 2) - 1; return S[i].name + (e.trk ? ' ' + (e.trk === '折返' ? '折返線' : w.tk(e.trk)) : ' 構内'); };
  RS.where = where;

  /* 列車のメニュー */
  RS.menu = function (w, act, p, s, x, y) {
    var S = w.L.stations, st = document.getElementById('stage'), nm = function (i) { return S[i].name; }; RS.closeMenu(); RS.sel = p.no;
    var m = H(st, 'div', 'menu'), hd = H(m, 'div', 'mh'), sub = null, msg = H(m, 'div', 'mm'); m.id = 'menu1'; H(hd, 'b', '', p.no); H(hd, 'span', '', p.type + ' ' + p.dest + '行'); var at = pickS(hd, '駅'), L = p.steps.filter(function (q) { return q.s !== undefined && !q.v && S[q.s].inter && !q.ad; }).map(function (q) { return [q.s, nm(q.s)]; }); if (!L.some(function (q) { return q[0] === s; })) L.unshift([s, nm(s)]); opt(at, L); at.value = s; at.onchange = function () { RS.menu(w, act, p, +at.value, m.offsetLeft, m.offsetTop); };
    var done = function (r) { if (r) { msg.textContent = r; act.deny(); } else { RS.closeMenu(); act.redraw(); } };
    var item = function (t, list, f) {
      var b = btn(m, t, function () { act.click(); if (typeof f === 'function') return done(f()); open(); }); b.disabled = Array.isArray(list) && !list.length; m.insertBefore(b, msg); if (Array.isArray(list)) b.classList.add('sub');
      function open() { if (sub) sub.remove(); m.querySelectorAll('.on').forEach(function (q) { q.classList.remove('on'); }); b.classList.add('on'); sub = H(m, 'div', 'menu smenu'); list.forEach(function (q) { btn(sub, q[0], function () { act.click(); done(q[1]()); }); }); var ph = st.clientHeight, top = m.offsetTop + b.offsetTop; sub.style.top = Math.min(0, ph - 10 - top - sub.offsetHeight) + b.offsetTop + 'px'; if (m.offsetLeft + m.offsetWidth + sub.offsetWidth > 1915) sub.style.left = -sub.offsetWidth - 1 + 'px'; }
      if (Array.isArray(list)) b.onpointerenter = function (e) { if (!b.disabled && e.pointerType === 'mouse') open(); };
    };
    if (p.type !== '入換') {
      var i = w.stepOf(p, s), q = p.steps[i], live = p.state === 'plan' || p.state === 'run', bar = q && !q.ad && live;
      item('番線変更', bar ? w.tracksFor(p, s).map(function (k) { return [w.tk(k), function () { return w.opTrack(p, s, k); }]; }) : []);
      item('順序変更', bar ? w.queueAt(s, p.dir).filter(function (z) { return z !== p; }).slice(0, 6).map(function (z) { return [z.no + ' より先発', function () { return w.opOrder(p, s, z); }]; }) : []);
      item(q && q.hold ? '抑止解除' : '抑止', null, function () { return w.opHold(p, s, !q.hold); });
      var sw = w.swapsFor(p); item('車両振替', sw.slice(0, 8).map(function (z) { var h = w.stepOf(z, p.steps[0].s); return [z.no + '  ' + D.hm(z.steps[h].dep) + (h > 0 ? '  途中から' : z.prev ? '' : '  充当なし'), function () { return w.opSwap(p, z); }]; }));
      item('折返し変更', live || (p.train && p.train.trip === p) ? w.nextFor(p).slice(0, 8).map(function (z) { var h = w.stepOf(z, p.steps[p.steps.length - 1].s); return [z.no + '  ' + D.hm(z.steps[Math.max(0, h)].dep) + (h > 0 ? '  途中から' : z.prev ? '' : '  充当なし'), function () { return w.opNext(p, z); }]; }) : []);
      item('途中打切り', live ? w.turnsFor(p).map(function (k) { return [nm(k) + ' 折返し', function () { return w.opTurn(p, k); }]; }) : []);
      item('運休', null, function () { return w.opCancel(p); });
    }
    m.style.left = Math.min(x, 1910 - m.offsetWidth) + 'px'; m.style.top = Math.min(y, st.clientHeight - 6 - m.offsetHeight) + 'px'; act.redraw();
  };
  RS.closeMenu = function () { var m = document.getElementById('menu1'); if (m) m.remove(); };

  /* 運転整理: 列車の一覧と、選んだ列車の時刻・番線 */
  RS.Ops = function (host, w, act) {
    var S = w.L.stations, self = this; H(host, 'div', 'tt', '運転整理'); var g = H(host, 'div', 'ops'), l = H(g, 'div', 'list'), r = H(g, 'div', 'side'), tb = H(l, 'table'), hd = H(tb, 'tr'), rows = []; ['列車', '種別', '行先', '現在位置', '遅れ', '折返し'].forEach(function (t) { H(hd, 'th', '', t); });
    var th = H(r, 'div', 'cap'), tl = H(r, 'div', 'steps'), lg = H(r, 'div', 'chg'), ex = H(r, 'div', 'form'); H(ex, 'b', '', '臨時列車'); var msg = H(ex, 'div', 'msg'), kd = pickS(ex, '種別'), a = pickS(ex, '始発'), b = pickS(ex, '終着'), tm = pickS(ex, '発車');
    opt(kd, w.L.rule.kinds.map(function (k) { return [k, k]; })); var inter = S.filter(function (s) { return s.inter; }).map(function (s) { return [s.i, s.name]; }); opt(a, inter); opt(b, inter); b.value = inter[inter.length - 1][0];
    btn(ex, '運転', function () { act.click(); var e = w.opExtra(kd.value, +a.value, +b.value, +tm.value); msg.textContent = e || ''; if (e) act.deny(); self.render(); });
    this.show = function () { this.render(); };
    this.render = function () {
      var now = w.il.now, list = w.trips.filter(function (p) { return p.type !== '入換' && (p.state === 'run' || (p.state === 'done' && !p.next && p.train && p.train.trip === p && !p.train.done) || (p.state === 'plan' && (p.from ? p.t : p.steps[0].dep) < now + 1500)); }).sort(function (p, q) { return p.dir === q.dir ? p.steps[0].dep - q.steps[0].dep : p.dir === 'R' ? -1 : 1; });
      list.forEach(function (p, i) {
        var o = rows[i]; if (!o) { o = rows[i] = { tr: H(tb, 'tr'), c: [] }; for (var k = 0; k < 6; k++) o.c.push(H(o.tr, 'td')); o.tr.onclick = function (e) { act.click(); var q = o.p, t = q.train && q.train.trip === q ? q.train : null; act.menu(q, act.near(q), e); }; }
        o.p = p; o.tr.hidden = false; var t = p.train && p.train.trip === p && p.state !== 'plan' ? p.train : null, n = p.next; while (n && n.type === '入換') n = n.next; var end = p.steps[p.steps.length - 1], late = t ? t.late : now - p.steps[0].dep; [p.no, p.type, p.dest, t ? where(w, t) : D.hm(p.steps[0].dep) + ' ' + S[p.steps[0].s].name + '発', late >= 60 ? Math.floor(late / 60) + '分' : '', n ? n.no : end.x ? '' : p.next ? '入庫' : 'なし'].forEach(function (v, k) { D.set(o.c[k], '#', String(v)); });
        D.set(o.tr, 'class', (p.no === RS.sel ? 'on ' : '') + p.dir + (D.fast(p) ? ' f' : '') + (late >= 180 ? ' l' : ''));
      }); for (var i = list.length; i < rows.length; i++) rows[i].tr.hidden = true;
      var p = w.trip(RS.sel) || list[0], sig = p ? p.no + p.state + p.steps.map(function (q) { return [q.k, q.aa | 0, q.ad | 0, q.hold, q.dep | 0, q.ord].join(); }).join('/') : ''; if (sig !== self.k) { self.k = sig; tl.textContent = ''; th.textContent = p ? p.no + ' ' + p.type + '  ' + (p.ori ? p.ori + '発 ' : '') + p.dest + '行' + (p.state === 'cancel' ? '  運休' : '') : ''; if (p) { var t2 = H(tl, 'table'), h2 = H(t2, 'tr'); ['駅', '番線', '着', '発', '実績'].forEach(function (q) { H(h2, 'th', '', q); }); p.steps.forEach(function (q) { if (q.s === undefined || q.v) return; var tr = H(t2, 'tr', q.ad ? 'p' : ''); H(tr, 'td', '', S[q.s].name); H(tr, 'td', '', q.k); H(tr, 'td', '', q.stop ? D.hms(q.arr) : '通過'); H(tr, 'td', '', q.hold ? '抑止' : D.hms(q.dep)); H(tr, 'td', '', q.ad ? D.hms(q.ad) : q.aa ? '着 ' + D.hms(q.aa) : ''); }); var pa = t2.querySelectorAll('tr.p'); if (pa.length > 2) tl.scrollTop = pa[pa.length - 2].offsetTop - 21; } }
      var m0 = Math.ceil((now + 300) / 300) * 300, T = []; for (i = 0; i < 24; i++) T.push([m0 + i * 300, D.hm(m0 + i * 300)]); opt(tm, T);
      if (self.n !== w.changes.length) { self.n = w.changes.length; lg.textContent = ''; w.changes.slice(-40).reverse().forEach(function (q) { var d = H(lg, 'div'); H(d, 'time', '', D.hm(q.t)); H(d, 'span', '', q.s); }); }
    };
  };

  /* 通告: 無線・電話の記録と、列車・区間への手配 */
  RS.Call = function (host, w, act) {
    var S = w.L.stations, self = this; H(host, 'div', 'tt', '通告'); var g = H(host, 'div', 'call'), lg = H(g, 'div', 'log'), f = H(g, 'div', 'side'), n = -1; var msgs = [], say = function (e, d) { msgs.forEach(function (m) { m.textContent = m === d.__m && e || ''; }); if (e) act.deny(); self.render(); }, box = function (t) { var d = H(f, 'div', 'form'); H(d, 'b', '', t); msgs.push(d.__m = H(d, 'div', 'msg')); return d; };   // 知らせは題の右。場所は最初から取っておき、出ても消えてもまわりを動かさない
    var a = box('列車'), tr = pickS(a, '列車'); (w.L.atc ? [['運転再開 30km/h', 'resume'], ['確認扱い 30km/h', 'pass'], ['直ちに停止', 'stop']] : [['運転再開 15km/h', 'resume'], ['停止信号越え', 'pass'], ['直ちに停止', 'stop']]).forEach(function (q) { btn(a, q[0], function () { act.click(); say(w.cmd(tr.value, q[1]), a); }); }); if (w.resumeAll) btn(a, '一斉 運転再開', function () { act.click(); say(w.resumeAll(), a); });
    var b = box('徐行'), gp = pickS(b, '区間'), d1 = pickS(b, '上下'), v = pickS(b, '速度'); btn(b, '手配', function () { act.click(); var r = d1.value.split('').map(function (d) { return w.setTsr(+gp.value, d, +v.value); }); say(r.every(Boolean) ? r[0] : null, b); });
    var c = box('抑止'), s1 = pickS(c, '駅'), d2 = pickS(c, '上下'); btn(c, '抑止', function () { act.click(); hold(true); }); btn(c, '解除', function () { act.click(); hold(false); }); function hold(on) { var n = 0; (d2.value === 'RL' ? ['R', 'L'] : [d2.value]).forEach(function (d) { (s1.value === 'all' ? S.map(function (s) { return s.i; }) : [+s1.value]).forEach(function (i) { if (!!w.holds[i + d] !== on) { w.setHold(i, d, on); n++; } }); }); say(n ? null : on ? '抑止中です' : '抑止していません', c); }
    var dirs = [['RL', '上下線'], ['R', '下り線'], ['L', '上り線']], big = !!w.L.lname; if (big) d1.setAttribute('aria-label', '線'); function lanes() { var G = +gp.value || 0; opt(d1, big ? [[w.lkAll(G), w.L.lanes[G].length > 2 ? '全線' : '上下線']].concat(w.L.lanes[G].map(function (q) { return [q[0], q[1]]; })) : dirs); } gp.onchange = lanes; opt(d2, dirs); opt(gp, S.slice(0, -1).map(function (s) { return [s.i, s.name + '—' + S[s.i + 1].name]; })); lanes(); opt(v, (w.L.rule.tsr || [45, 25, 70]).map(function (k) { return [k, k + 'km/h']; }).concat([[0, '解除']])); opt(s1, [['all', '全駅']].concat(S.map(function (s) { return [s.i, s.name]; })));
    var ph = box('電話'), es = pickS(ph, '電話の駅'), eq = pickS(ph, '設備'), PB = {}; opt(es, S.filter(function (s) { return s.inter; }).map(function (s) { return [s.i, s.name]; }).concat([[-1, '駅間']]));
    [['手回し 定位', 'N'], ['手回し 反位', 'R'], ['手回し 終了', 'off'], ['保守出動', 'go']].forEach(function (q) { PB[q[1]] = btn(ph, q[0], function () { act.click(); var z = eq.value.split('|'); say(q[1] === 'go' ? w.dispatch(z[0], z[1]) : w.crank(z[1], q[1]), ph); }); }); ph.classList.add('tel');
    function gear() { // その駅の設備。警報の出ている物を先に
      var i = +es.value, mine = function (k) { return i < 0 ? !/^\d\d\./.test(k) : k.slice(0, 3) === S[i].id; }, L = [], bad = function (k, id) { return w.alarms.some(function (a) { return a.key === k + id; }) ? 0 : 1; }, n = 0;
      Object.keys(w.il.pt).filter(mine).forEach(function (k) { L.push(['pt|' + k, k.slice(3) + '号転てつ器', bad('pt', k), n++]); }); Object.keys(w.il.sig).filter(function (k) { return i < 0 ? w.g.signals[k].kind === 'block' : mine(k); }).forEach(function (k) { var g = w.g.signals[k]; L.push(['lamp|' + k, i < 0 ? g.name : g.no + ' ' + g.name, bad('lamp', k), n++]); }); Object.keys(w.il.tc).filter(mine).forEach(function (k) { L.push(['tc|' + k, i < 0 ? w.tcName(k) : k.slice(3), bad('tc', k), n++]); });
      opt(eq, L.sort(function (a, b) { return a[2] - b[2] || a[3] - b[3]; })); ['N', 'R', 'off'].forEach(function (k) { PB[k].disabled = eq.value.slice(0, 2) !== 'pt'; });
    }
    es.onchange = eq.onchange = gear;
    var on = H(f, 'div', 'now'), st = btn(f, '全列車 停止手配', function () { act.click(); w.allStop(!w.stop); self.render(); }, 'red'); var o = box('次の指令員'); btn(o, '引継ぎ', function () { act.click(); act.leave(); }).id = 'quit' + host.parentNode.parentNode.id;
    this.show = function () { if (RS.eq) { es.value = RS.eq[0]; gear(); eq.value = RS.eq[1]; RS.eq = null; } this.render(); };
    this.render = function () {
      if (document.activeElement !== eq) gear(); var q = w.trains.filter(function (t) { return t.trip; }).sort(function (x, y) { return (y.eb || y.wait > 60 || y.fault ? 1 : 0) - (x.eb || x.wait > 60 || x.fault ? 1 : 0) || (x.trip.no < y.trip.no ? -1 : 1); }).map(function (t) { return [t.trip.no, t.trip.no + '  ' + where(w, t)]; }); if (document.activeElement !== tr) { opt(tr, q); }
      if (n !== w.calls.length) { n = w.calls.length; lg.textContent = ''; w.calls.slice(-60).reverse().forEach(function (k) { var d = H(lg, 'div'); H(d, 'time', '', D.hms(k.t)); H(d, 'b', '', /^\d|^入/.test(k.from) ? k.from + ' 運転士' : k.from); H(d, 'span', '', k.s); if (w.find(k.from)) d.onclick = function () { tr.value = k.from; }; }); }
      var L = []; for (var i = 0; i < S.length - 1; i++) { var z = S[i].name + '—' + S[i + 1].name, sp = {}; w.L.lanes[i].forEach(function (q) { var v = w.tsr[i + q[0]]; if (v) sp[v] = (sp[v] || '') + q[0]; }); for (var v0 in sp) L.push(z + ' ' + w.lkName(i, sp[v0], 3) + ' 徐行' + v0); } var hs = Object.keys(w.holds); if (hs.length > 5) L.push('抑止 ' + hs.length + 'か所'); else hs.forEach(function (k) { L.push(S[parseInt(k, 10)].name + ' ' + DIR[k.slice(-1)] + ' 抑止'); }); var s = L.join('\n'); D.set(on, '#', s); st.classList.toggle('on', w.stop); D.set(st, '#', w.stop ? '全列車 停止手配 解除' : '全列車 停止手配');
    };
  };

  /* 設備状態 */
  RS.Equip = function (host, w, act) {
    var S = w.L.stations, self = this, st = w.L.home === undefined ? 7 : w.L.home, sel = null, head = H(host, 'div', 'tt'), g = H(host, 'div', 'equip'), cols, foot = H(host, 'div', 'efoot'), msg; if (!w.L.css) H(head, 'span', '', '設備状態'); var tabs = H(head, 'span', 'st'); S.forEach(function (s) { if (s.inter) { var b = btn(tabs, s.name, function () { act.click(); self.show(s.i); }); b.dataset.i = s.i; } }); btn(tabs, '駅間', function () { act.click(); self.show(-1); }).dataset.i = -1; if (w.feed) btn(tabs, 'き電', function () { act.click(); self.show(-2); }).dataset.i = -2;
    var nm = H(foot, 'b'), F = {}; [['定位', 'N'], ['反位', 'R'], ['単独解除', 'C']].forEach(function (q) { F[q[1]] = btn(foot, q[0], function () { act.click(); if (!sel) return; var r = w.pointCmd(sel[1], q[1]); msg.textContent = r || ''; if (r) act.deny(); self.render(); }); }); var FE = {}; if (w.feed) [['点検手配', 'inspect'], ['送電', 'powerOn'], ['停電', 'powerOff']].forEach(function (q) { FE[q[1]] = btn(foot, q[0], function () { act.click(); var r = w[q[1]](sel[1]); msg.textContent = r || ''; if (r) act.deny(); self.render(); }); }); msg = H(foot, 'span', 'msg');
    var rows = [];
    this.show = function (i) {
      if (i !== undefined) st = i; sel = null; msg.textContent = ''; g.textContent = ''; rows = []; tabs.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', +b.dataset.i === st); });
      if (st === -2) { var fc = H(g, 'div', 'col'), ft = H(fc, 'table'), fh = H(ft, 'tr'); ['き電区分', '状態', '理由', '点検', '在線'].forEach(function (t) { H(fh, 'th', '', t); }); w.L.feed.forEach(function (f, i) { var r = H(ft, 'tr'), o = { r: r, k: 'feed', id: i, c: [H(r, 'td', '', f.name), H(r, 'td'), H(r, 'td'), H(r, 'td'), H(r, 'td')] }; r.onclick = function () { act.click(); sel = ['feed', i]; msg.textContent = ''; self.render(); }; rows.push(o); }); this.render(); return; }
      var mine = function (k) { return st < 0 ? !/^\d\d\./.test(k) : k.slice(0, 3) === S[st].id; }, col = function (t, kind, ids, name) { if (!ids.length) return; var c = H(g, 'div', 'col'), tb = H(c, 'table'), h = H(tb, 'tr'); H(h, 'th', '', t); H(h, 'th', '', '状態'); H(h, 'th', '', kind === 'pt' ? '鎖錠' : ''); ids.forEach(function (id) { var r = H(tb, 'tr'), o = { r: r, k: kind, id: id, c: [H(r, 'td', '', name(id)), H(r, 'td'), H(r, 'td')] }; r.onclick = function () { act.click(); sel = [kind, id]; RS.eq = [st, kind + '|' + id]; msg.textContent = ''; self.render(); }; rows.push(o); }); };
      col('転てつ器', 'pt', Object.keys(w.il.pt).filter(mine), function (k) { return k.slice(3) + '号'; }); col(w.L.atc ? '進路・閉塞' : '信号機', 'lamp', Object.keys(w.il.sig).filter(function (k) { return st < 0 ? w.g.signals[k].kind === 'block' : mine(k); }), function (k) { return st < 0 ? w.g.signals[k].name : w.g.signals[k].no + ' ' + w.g.signals[k].name; }); col('軌道回路', 'tc', Object.keys(w.il.tc).filter(mine).sort(function (a, b) { return st < 0 ? 0 : (parseFloat(a.slice(3)) || 99) - (parseFloat(b.slice(3)) || 99) || (a < b ? -1 : 1); }), function (k) { return st < 0 ? w.tcName(k) : k.slice(3); }); this.render();
    };
    var ASP = { G: '進行', YG: '減速', Y: '注意', YY: '警戒', R: '停止', S: '進行' };
    this.render = function () {
      rows.forEach(function (o) {
        if (o.k === 'feed') { var f = w.feed[o.id], n = w.trains.filter(function (t) { return w.L.feedOf(w.g.edges[t.head()]) === o.id; }).length; [f.on ? '送電' : '停電', f.why, f.on ? '' : f.job ? '点検中' : f.ok ? '終わり' : '未手配', n ? n + '本' : ''].forEach(function (v, k) { D.set(o.c[k + 1], '#', v); }); D.set(o.r, 'class', (sel && sel[0] === 'feed' && sel[1] === o.id ? 'on ' : '') + (f.on ? '' : 'bad')); return; }
        var a, b = '', bad = false, dead = st >= 0 && !w.ctc[st], q = o.k === 'pt' ? w.il.pt[o.id] : o.k === 'tc' ? w.il.tc[o.id] : w.il.sig[o.id];
        if (o.k === 'pt') { bad = q.burst || q.fail; a = q.burst ? '割出し' : q.fail ? '不転換' : q.t > 0 ? '転換中' : q.pos === 'N' ? '定位' : '反位'; b = q.hand ? '手回し' : q.lever !== 'C' ? '単独' : w.il.ptLocked(o.id) ? '鎖錠' : ''; }
        else if (o.k === 'tc') { a = q.down ? '在線' : ''; b = q.lock ? '進路' : ''; bad = w.alarms.some(function (z) { return z.key === 'tc' + o.id; }); if (bad) a = '落下'; } else { bad = q.lampOut; a = bad ? (w.L.atc ? '送信不良' : '断芯') : w.L.atc ? (q.aspect === 'R' ? '停止' : '開通') : ASP[q.aspect]; }
        D.set(o.c[1], '#', dead ? '—' : a); D.set(o.c[2], '#', dead ? '' : b); D.set(o.r, 'class', (sel && sel[1] === o.id && sel[0] === o.k ? 'on ' : '') + (bad && !dead ? 'bad' : ''));
      });
      for (var u in FE) FE[u].hidden = st !== -2, FE[u].disabled = !sel || sel[0] !== 'feed'; nm.textContent = sel ? (sel[0] === 'feed' ? w.L.feed[sel[1]].name : sel[0] === 'pt' ? w.ptName(sel[1]) : sel[0] === 'tc' ? w.tcName(sel[1]) : w.sigName(sel[1])) : ''; for (var k in F) F[k].hidden = st === -2, F[k].disabled = !sel || sel[0] !== 'pt';
    };
  };

  /* 取扱: 取扱書(docs/html/)の綴りを選んで読む。原稿は tools/manual/ */
  RS.Help = function (host, w) {
    var self = this, head = H(host, 'div', 'tt'), f = H(host, 'iframe', 'help'), book = null, go = null, B = {}; H(head, 'span', '', '取扱'); var st = H(head, 'span', 'st'); f.title = '取扱書';
    [['om', '運転取扱規程'], ['st', '駅構内図・進路表'], ['op', '運転取扱手順'], ['arp', '警報処置'], ['eop', '異常時取扱']].forEach(function (q) { B[q[0]] = btn(st, q[1], function () { RS.sound.click(); self.at(q[0]); }); });
    f.onload = function () { if (go) f.contentWindow.postMessage({ rsGo: go }, '*'); go = null; };
    this.at = function (b, id) { for (var k in B) B[k].classList.toggle('on', k === b); id = id || 'top'; if (book === b) { f.contentWindow.postMessage({ rsGo: id }, '*'); return; } book = b; go = id; f.src = RS.docs ? URL.createObjectURL(new Blob([RS.docs[(w.L.docs || 'docs/').slice(5) + b]], { type: 'text/html' })) : (w.L.docs || 'docs/') + 'html/' + b + '.html'; };
    window.addEventListener('message', function (e) { if (e.source === f.contentWindow && e.data && B[e.data.rsDoc]) self.at(e.data.rsDoc, e.data.id); });
    this.show = function () { if (!book) self.at('om'); }; this.render = function () {};
  };
  /* 警報に対応する処置の文書 */
  RS.arpOf = function (a, code) { var s = a.s, k = a.key, n = /^pt/.test(k) ? (/割出し$/.test(s) ? 2 : 1) : /^lamp/.test(k) ? 3 : /^tc/.test(k) ? 4 : /^ctc/.test(k) ? 5 : /^feed/.test(k) ? 16 : /^seis/.test(k) ? 17 : /^site/.test(k) ? (/人身|線路内支障/.test(s) ? 7 : 6) : k === 'wind' ? 8 : k === 'stop' || k === 'estop' ? 9 : /^veh/.test(k) ? 14 : /^idle/.test(k) ? 15 : /順序待ち/.test(s) ? 10 : /在線$/.test(s) ? 11 : /進路なし$/.test(s) ? 13 : 12; return 'ARP-' + (code || 'KB') + '-' + (n < 10 ? '0' : '') + n; };
})(window);
