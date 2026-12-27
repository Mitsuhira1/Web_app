/* マルチプレイの画面: 始めの画面の「マルチ」(部屋を作る・入る・参加者)、盤の「連絡」(参加者・伝言・引継ぎメモ・取扱いの記録)、ほかの人のカーソル */
(function (root) {
  'use strict';
  var RS = root.RS, D = RS.draw, H = D.html, M = RS.mp, N = RS.net, NAMES = { yard: '在線・進路', dia: 'ダイヤ', ops: '運転整理', call: '通告', equip: '設備状態', help: '取扱', crew: '連絡' };
  var free = function (e) { e.classList.add('free'); return e; };   // 人が打つ字は、同梱の書体に無い字もあるので、機械に入っている書体で出す
  function lineOf(id) { return RS.lines.filter(function (l) { return l.id === id; })[0] || RS.lines[0]; }
  function lname(l) { return (l.co === '阪急電鉄' ? '阪急' : '') + l.layout.name; }
  function btn(p, t, f, c) { var b = H(p, 'button', c || '', t); b.type = 'button'; b.onclick = f; return b; }
  function seen(p) { if (p.offline) return '切断'; if (p.v === 'menu') return 'メニュー'; var w = RS.w, q = String(p.v).split('/').map(function (v) { var m = /^([a-z]+)(\d*)$/.exec(v) || [], s = m[2] && w ? w.L.stations[+m[2]] : null; return s && m[1] === 'yard' ? s.name : NAMES[m[1]] || ''; }); return q.filter(function (x, i) { return x && q.indexOf(x) === i; }).join('、'); }

  /* 参加者の表。6 人分の行を最初から取っておく(人が増えても、下の物が動かない) */
  function Crew(host, click) {
    var t = H(host, 'table', 'crew'), h = H(t, 'tr'), rows = []; ['名前', '担当', '見ている画面', ''].forEach(function (x) { H(h, 'th', '', x); });
    for (var i = 0; i < 6; i++) (function () {
      var r = H(t, 'tr'), a = H(r, 'td'), b = H(r, 'td'), o = { r: r, k: H(a, 'i'), n: free(H(a, 'span')), t: H(b, 'span'), s: H(b, 'select'), v: H(r, 'td') }, d = H(r, 'td', 'do'); o.h = H(d, 'span', '', 'ホスト'); o.s.setAttribute('aria-label', '担当'); Object.keys(RS.cmd.ROLES).forEach(function (q) { var e = H(o.s, 'option', '', RS.cmd.ROLES[q]); e.value = q; });
      o.s.onchange = function () { click(); M.role(o.s.value); }; o.g = btn(d, 'ホストを渡す', function () { click(); M.give(o.u); }); o.x = btn(d, '外す', function () { click(); M.kick(o.u); }); rows.push(o);
    })();
    this.render = function () {
      var l = M.people(), R = M.room(); rows.forEach(function (o, i) {
        var p = l[i], me = p && p.uid === M.uid(), boss = p && R.host === p.uid; o.u = p && p.uid; o.k.style.background = p ? p.color : 'transparent'; D.set(o.n, '#', p ? p.name : ''); o.t.hidden = !p || me; o.s.hidden = !me; D.set(o.t, '#', p ? RS.cmd.ROLES[p.role] || '' : ''); if (me && document.activeElement !== o.s) o.s.value = p.role;
        D.set(o.v, '#', p ? seen(p) : ''); D.set(o.r, 'class', p && p.offline ? 'off' : ''); o.h.hidden = !boss; o.g.hidden = o.x.hidden = !p || me || !M.host(); o.g.disabled = !!p && !!p.offline;
      });
    };
  }

  /* 始めの画面の「マルチ」 */
  RS.Lobby = function (P, menu, click) {
    var self = this, out = H(P, 'div', 'lob'), inn = H(P, 'div', 'lob'), msg = H(P, 'div', 'msg'), busy = false, list = [], isPub = 1;
    var go = async function (f) { if (busy) return; click(); busy = true; msg.textContent = 'つないでいます'; msg.classList.add('ok'); var e = ''; try { await f(); } catch (x) { e = N.why(x); RS.sound.deny(); } busy = false; msg.classList.remove('ok'); msg.textContent = e; self.render(); };
    var name = function (p) { var r = H(p, 'div', 'cf'); H(r, 'span', '', '名前'); var i = free(H(r, 'input')); i.maxLength = 16; i.value = M.name(); i.placeholder = '指令員'; i.setAttribute('aria-label', '名前'); i.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); i.blur(); } }; i.onchange = function () { M.name(i.value); if (M.room()) N.me({ name: M.name() || '指令員' }).catch(function () {}); }; return i; };
    /* 部屋に入る前 */
    name(out); H(out, 'h2', '', '部屋を作る'); var r1 = H(out, 'div', 'cf'); H(r1, 'span', '', '部屋の一覧に出す'); var sg = H(r1, 'div', 'seg'), sb = [[1, '出す'], [0, '出さない']].map(function (q) { return btn(sg, q[1], function () { click(); isPub = q[0]; mark(); }); }); function mark() { sb.forEach(function (b, i) { b.classList.toggle('on', isPub === 1 - i); }); } mark();
    btn(H(out, 'div', 'lb'), '部屋を作る', function () { go(function () { return M.create(menu.get(), isPub); }); }, 'big');
    H(out, 'h2', '', '番号で入る'); var r2 = H(out, 'div', 'cf'); H(r2, 'span', '', '部屋の番号'); var num = H(r2, 'input', 'num'), into = function () { go(function () { return M.join(num.value); }); }; num.maxLength = 4; num.inputMode = 'numeric'; num.setAttribute('aria-label', '部屋の番号'); num.oninput = function () { num.value = num.value.replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); }).replace(/\D/g, ''); }; num.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); into(); } }; btn(r2, '入る', into);
    var h3 = H(out, 'h2', 'rl', '部屋の一覧'); btn(h3, '更新', function () { click(); look(); }); var tb = H(H(out, 'div', 'pick rooms'), 'table');
    function look() { N.rooms().then(function (l) { list = l; if (!M.room()) rooms(); }, function (e) { if (!M.room() && !busy) msg.textContent = N.why(e); }); }   // 読んでいる間も、ほかのボタンは使える
    function rooms() { tb.textContent = ''; var h = H(tb, 'tr'); ['番号', 'ホスト', '路線', '人数', '状態'].forEach(function (x) { H(h, 'th', '', x); }); for (var i = 0; i < Math.max(5, list.length); i++) (function (q) { var r = H(tb, 'tr'); [q ? q.code : '', q ? q.host : '', q ? lname(lineOf(q.line)) : '', q ? q.n + '/6' : '', q ? (q.on ? '運転中' : '待機') : ''].forEach(function (x, k) { var d = H(r, 'td', '', x); if (k === 1) free(d); }); if (q) r.onclick = function () { go(function () { return M.join(q.code); }); }; else r.className = 'no'; })(list[i]); }
    /* 部屋に入った後 */
    var top = H(inn, 'div', 'code'), cd = H(top, 'b'), st = H(top, 'span'); var nm = name(inn), cw = new Crew(H(inn, 'div', 'pick'), click), dl = H(inn, 'dl'), F = {}; ['路線', '着任時刻', '障害'].forEach(function (x) { H(dl, 'dt', '', x); F[x] = H(dl, 'dd'); });
    var bs = H(inn, 'div', 'lb two2'), bye = btn(bs, '部屋を出る', function () { go(M.leave); }), end = btn(bs, '部屋を閉じる', function () { go(M.dissolve); });
    this.open = function () { if (!M.room()) look(); this.render(); };
    this.render = function () {
      var R = M.room(); out.hidden = !!R; inn.hidden = !R; if (!R) return rooms(); D.set(cd, '#', R.code); D.set(st, '#', !R.link ? '通信が切れています' : M.playing() ? '運転中' : '待機'); cw.render(); var s = R.set; if (s.line) { F['路線'].textContent = lname(lineOf(s.line)); F['着任時刻'].textContent = s.hour + '時'; F['障害'].textContent = ['なし', 'あり', '多い'][s.fault]; } end.hidden = !M.host(); if (document.activeElement !== nm && M.me()) nm.value = M.me().name; void bye;
    };
    this.say = function (s) { msg.textContent = s; };
    M.on(function (k, x) { if (k === 'msg') self.say(x); if (k === 'room') self.render(); }); rooms();
  };

  /* 盤の「連絡」 */
  RS.Crew = function (host, w, act) {
    var self = this, tt = H(host, 'div', 'tt'), g = H(host, 'div', 'crewv'), l = H(g, 'div', 'side'), r = H(g, 'div', 'side'), n = -1, ln = -1, edit = false, tm = 0; H(tt, 'span', '', '連絡'); var cd = H(tt, 'span', 'now');
    var lg = H(l, 'div', 'log'), f = H(l, 'div', 'form talk'), i = free(H(f, 'input')), send = function () { if (!i.value.trim()) return; act.click(); M.say(i.value); i.value = ''; }; i.maxLength = 100; i.setAttribute('aria-label', '伝言'); i.onkeydown = function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } }; btn(f, '送る', send);
    ['了解', '確認願います', '待機', '交代', '異常あり', '完了'].forEach(function (s) { btn(f, s, function () { act.click(); M.say(s); }, 'q'); }); var cw = new Crew(H(r, 'div', 'form'), act.click);
    var a = H(r, 'div', 'form'); H(a, 'b', '', '引継ぎメモ'); var by = free(H(a, 'span', 'by')), ta = free(H(a, 'textarea')); ta.maxLength = 1000; ta.setAttribute('aria-label', '引継ぎメモ'); ta.oninput = function () { edit = true; clearTimeout(tm); tm = setTimeout(save, 800); }; ta.onblur = function () { if (edit) save(); }; function save() { clearTimeout(tm); edit = false; if (M.room()) M.memo(ta.value); }
    H(r, 'div', 'cap', '取扱いの記録'); var ol = H(r, 'div', 'log rec');
    var time = function (t) { var d = new Date(t), p = function (x) { return String(x).padStart(2, '0'); }; return p(d.getHours()) + ':' + p(d.getMinutes()); };
    this.show = function () { this.render(); };
    this.render = function () {
      var R = M.room(); if (!R) return; D.set(cd, '#', '部屋 ' + R.code + (R.link ? '' : '　通信が切れています')); cw.render(); ta.readOnly = !M.me() || M.me().role === 'watch';
      if (n !== R.keys.length + (R.chat[0] ? R.chat[0].at : 0)) { n = R.keys.length + (R.chat[0] ? R.chat[0].at : 0); lg.textContent = ''; R.chat.forEach(function (c) { var d = H(lg, 'div'), p = R.players[c.u]; H(d, 'time', '', time(c.at)); var b = free(H(d, 'b', '', c.n)); b.style.borderColor = p ? p.color : '#9da3ad'; free(H(d, 'span', '', c.s)); }); lg.scrollTop = 1e6; }
      var z = R.log.length ? R.log[R.log.length - 1].t + R.log.length : 0; if (z !== ln) { ln = z; ol.textContent = ''; R.log.slice(-60).reverse().forEach(function (c) { var d = H(ol, 'div'); H(d, 'time', '', D.hms(c.t)); var b = free(H(d, 'b', '', c.n)); b.style.borderColor = c.c; H(d, 'span', '', c.s); }); }
      if (!edit && document.activeElement !== ta) { var m = R.memo; if (ta.value !== (m ? m.s : '')) ta.value = m ? m.s : ''; D.set(by, '#', m ? time(m.at) + ' ' + m.n : ''); }
    };
  };

  /* ほかの人のカーソル。画面の大きさや巻き取りが違っても同じ物を指すよう、「どの画面の、どこ」で送る */
  var layer = null, pool = {}, my = null, sent = '', last = 0, spot = function () { return []; };
  function places() { // [印, 囲む要素, 中の幅のある要素(巻き取る盤)]
    var o = [], b = document.getElementById('board'), v = b && (b.querySelector('.wall') || b); if (v) o.push(['board', v]); spot().forEach(function (m) { var k = m.key(), h = m.v && m.v.host; if (k && h && !/^(help|crew|call|ops)/.test(k)) o.push([k, h]); }); return o;
  }
  RS.cursors = {
    init: function (stage, mons, scale) {
      spot = mons; layer = H(stage, 'div'); layer.id = 'cursors'; layer.hidden = true;
      stage.addEventListener('pointermove', function (e) { if (!M.live()) return; my = null; places().some(function (p) { var r = p[1].getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return false; var k = r.width / p[1].offsetWidth; my = { v: p[0], x: (p[1].scrollLeft * k + e.clientX - r.left) / (p[1].scrollWidth * k), y: (e.clientY - r.top) / r.height }; return true; }); });
      setInterval(function () { if (!M.live() || !M.room() || !M.room().link) return; var s = my ? my.v + my.x.toFixed(4) + my.y.toFixed(4) : ''; if (s === sent) return; sent = s; N.cursor(my && { v: my.v, x: Math.min(1, Math.max(0, +my.x.toFixed(4))), y: Math.min(1, Math.max(0, +my.y.toFixed(4))) }); }, 120);
      setInterval(function () {
        var R = M.room(), on = !!R && M.live(); layer.hidden = !on; if (!on) { sent = ''; return; } var P = {}, sr = stage.getBoundingClientRect(), z = scale(); places().forEach(function (p) { if (!P[p[0]]) P[p[0]] = p[1]; });
        Object.keys(pool).forEach(function (u) { if (!R.cursors[u] || !R.players[u]) { pool[u].remove(); delete pool[u]; } });
        Object.keys(R.cursors).forEach(function (u) { var c = R.cursors[u], p = R.players[u]; if (u === M.uid() || !c || !p) return; var e = pool[u]; if (!e) { e = pool[u] = H(layer, 'div', 'cur'); D.el(D.el(e, 'svg', { width: 14, height: 18, viewBox: '0 0 14 18' }), 'path', { d: 'M1 1V15L5 11.5L7.5 17L10 16L7.5 10.5H12.5Z', stroke: '#fff', 'stroke-width': 1.2 }); free(H(e, 'span')); }
          var t = P[c.v], r = t && t.getBoundingClientRect(), k = r && r.width / t.offsetWidth, x = r && r.left + (c.x * t.scrollWidth - t.scrollLeft) * k; e.hidden = !r || !r.width || p.offline || x < r.left || x > r.right; if (e.hidden) return; e.style.transform = 'translate(' + ((x - sr.left) / z).toFixed(1) + 'px,' + ((r.top + c.y * r.height - sr.top) / z).toFixed(1) + 'px)'; e.firstChild.firstChild.setAttribute('fill', p.color); e.lastChild.style.background = p.color; D.set(e.lastChild, '#', p.name); });
      }, 60);
    }
  }; void last;
})(window);
