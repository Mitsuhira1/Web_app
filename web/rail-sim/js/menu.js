/* 始めの画面。盤に選んだ路線の配線、左の画面に路線の一覧と計画ダイヤ、右の画面に着任の条件 */
(function (root) {
  'use strict';
  var RS = root.RS, D = RS.draw, H = D.html;
  RS.Start = function (host, scale, go) {
    var self = this, f = document.getElementById('f'), bd = H(null, 'div', 'mbd'), left = H(null, 'div', 'mon ml'), w, dia, line = RS.lines[0], rows = [], click = function () { RS.sound.unlock(); RS.sound.click(); };
    host.insertBefore(left, f); host.insertBefore(bd, left);
    function table(p, heads, cls) { var t = H(H(p, 'div', 'pick ' + (cls || '')), 'table'), r = H(t, 'tr'); heads.forEach(function (h) { H(r, 'th', '', h); }); return t; }
    function row(t, name, val, cells, on, fn) { // 行を押して選ぶ。中身はラジオボタン(キーボードでも選べる)
      var r = H(t, 'tr'), i = H(null, 'input'); i.type = 'radio'; i.name = name; i.value = val; i.checked = on; cells.forEach(function (c, k) { var d = H(r, 'td', '', c); if (!k) { i.setAttribute('aria-label', c); d.insertBefore(i, d.firstChild); } });
      r.onclick = function (e) { if (e.target !== i) i.click(); }; i.onchange = function () { click(); fn(); }; return r;
    }
    H(left, 'div', 'tt', '路線'); var lt = table(left, ['路線', '会社', '区間', 'キロ程', '駅', '連動駅', '転てつ器', '信号機', '1日の列車'], 'lines'), dh = H(left, 'section', 'mdia2');
    function count(l) { if (!l.trips) l.trips = (l.layout.planner || RS.plan)(l.layout); return l.trips.filter(function (p) { return p.type !== '入換'; }).length + '本'; }
    // 2 つ目からの路線のダイヤは、画面が出た後で作る(引くのに 1〜2 秒かかるため)
    setTimeout(function () { RS.lines.forEach(function (l, n) { if (n) rows[n].lastChild.textContent = count(l); }); }, 300);
    RS.lines.forEach(function (l, n) {
      var L = l.layout, S = L.stations, g = RS.buildTrack(L), z = S[S.length - 1];
      rows.push(row(lt, 'line', n, [L.name, l.co, S[0].name + '—' + z.name, z.km + ' km', S.filter(function (s) { return !s.fake; }).length + '', S.filter(function (s) { return s.inter; }).length + '', Object.keys(new RS.Interlock(g, L, function () {}).pt).length + '', Object.keys(g.signals).length + '', n ? '' : count(l)], !n, function () { line = l; fill(); self.show(); }));
    });
    H(f, 'div', 'tt', '着任'); var form = H(f, 'div', 'fbody'), hh = H(form, 'div'), ft = table(form, ['障害', '起きる間隔']);
    [[0, 'なし', '—'], [1, 'あり', '平均 50分に1件'], [2, '多い', '平均 22分に1件']].forEach(function (q) { row(ft, 'fault', q[0], q.slice(1), q[0] === 1, function () {}); });
    var bk = H(form, 'div', 'form books'), b = H(form, 'button', 'go', '着任'), note = H(form, 'small');
    function fill() {
      hh.textContent = ''; var t = table(hh, ['着任時刻', '時間帯', '速い列車 下り', '速い列車 上り', '普通']); line.hours.forEach(function (q) { row(t, 'start', q[0], [q[0] + '時'].concat(q.slice(1)), q[0] === 10, function () { self.show(); }); });
      bk.textContent = ''; H(bk, 'b', '', '取扱書'); [['om', '運転取扱規程'], ['st', '駅構内図・進路表'], ['op', '運転取扱手順'], ['arp', '警報処置'], ['eop', '異常時取扱']].forEach(function (q) { var a = H(bk, 'a', '', q[1]); a.href = line.docs + q[0] + '.pdf'; a.target = '_blank'; }); note.textContent = line.note;
    }
    this.line = function () { return line; };
    this.show = function () { // 列車を置かない世界で、盤と計画ダイヤを描く
      var no = function () {}, act = { click: no, deny: no, scale: scale, station: no, train: no, menu: no }; count(line); w = new RS.World(line.layout, { start: +f.elements.start.value * 3600, look: true, trips: line.trips }); host.className = line.layout.css || '';
      bd.textContent = ''; new RS[line.layout.board || 'Board'](bd, w, act).render(); dh.textContent = ''; dia = new RS.Dia(dh, w, act); dia.show();
    };
    this.size = function () { if (dia) dia.show(); };
    this.busy = function (v) { b.textContent = v ? '準備中' : '着任'; b.disabled = v; };
    this.pick = function (h, e) { [['start', h], ['fault', e]].forEach(function (q) { var i = f.elements[q[0]][0]; i.value = q[1]; i.checked = true; }); };   // 検査と撮影だけが使う
    f.onsubmit = function (e) { e.preventDefault(); go(+f.elements.start.value, +f.elements.fault.value); }; fill();
  };
})(window);
