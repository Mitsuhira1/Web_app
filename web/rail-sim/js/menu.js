/* 始めの画面。左上=関西の地図(見るだけ)、左下=選んだ路線・時刻の系統、右=路線の表・説明・遊び方・設定と着任 */
(function (root) {
  'use strict';
  var RS = root.RS, D = RS.draw, H = D.html, el = D.el, ORDER = ['特急', 'こうのとり', 'のぞみ', 'みずほ', 'さくら', 'ひかり', 'こだま', '通勤特急', '準特急', '急行', '新快速', '快速', '準急', '普通'];
  RS.Start = function (host, scale, go) {
    var self = this, f = document.getElementById('f'), line = RS.lines[0], M = RS.map, sel = [], hour = 10, fault = 1, step = 0, click = function () { RS.sound.unlock(); RS.sound.click(); };
    var mapBox = H(null, 'div', 'map'), net = H(null, 'div', 'net'), play = H(null, 'div', 'howto'); host.insertBefore(mapBox, f); host.insertBefore(net, f); host.insertBefore(play, f);
    function trips(l) { if (!l.trips) l.trips = (l.layout.planner || RS.plan)(l.layout); return l.trips; }

    /* 地図。長い路線を選ぶと、広い範囲までなめらかに引く */
    var VB = M.w * 1.02 + ' ' + M.h * 1.2 + ' ' + M.w * 7.95 + ' ' + M.h * 6.9;
    var num = function (s) { return s.split(' ').map(Number); }, at = num(VB), run = 0, svg = el(mapBox, 'svg', { viewBox: VB, preserveAspectRatio: 'xMidYMid meet' }), gr = el(svg, 'g', { class: 'land' });
    for (var k in M.land) el(gr, 'path', { d: M.land[k] });
    el(svg, 'path', { d: M.rail, class: 'rail' }); var names = (RS.mapNames || []).map(function (q) { return el(svg, 'text', { x: q[1], y: q[2], class: q[3] || 'pref' }, q[0]); });
    var gl = el(svg, 'g'), gs = el(svg, 'g', { class: 'sts' }), gt = el(svg, 'g');
    RS.lines.forEach(function (l) {
      var o = M.own[l.layout.name], g = el(gl, 'g', { class: 'ln' }), t = el(gt, 'g', { class: 'tag' });
      el(g, 'path', { d: o.d, class: 'case' }); el(g, 'path', { d: o.d, stroke: l.color, class: 'core' });
      el(t, 'rect', { x: l.tag[0], y: l.tag[1], width: l.tag[2], height: 330 }); el(t, 'path', { d: 'M' + l.tag[0] + ' ' + l.tag[1] + 'h90v330h-90z', fill: l.color }); el(t, 'text', { x: l.tag[0] + 90 + (l.tag[2] - 90) / 2, y: l.tag[1] + 232, 'text-anchor': 'middle' }, (l.co === '阪急電鉄' ? '阪急' : '') + l.layout.name);
      sel.push([g, t]);
    });
    el(H(mapBox, 'small', 'src'), 'title'); mapBox.lastChild.textContent = '地図: 国土数値情報（国土交通省）、station_database（Seo-4d696b75、CC BY 4.0）を加工';
    /* 今の範囲 → 次の範囲。大きさは比で、中心は大きさに合わせて動かす(端がずれて見えないように) */
    function move(to, jump) {
      cancelAnimationFrame(run); var a = at, t0 = 0, T = 1100, put = function (v) { at = v; svg.setAttribute('viewBox', v.join(' ')); };
      if (jump || to.join() === a.join() || (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches)) return put(to);
      run = requestAnimationFrame(function f(t) {
        t0 = t0 || t; var x = Math.min(1, (t - t0) / T), e = x * x * x * (x * (x * 6 - 15) + 10), w = a[2] * Math.pow(to[2] / a[2], e), h = a[3] * Math.pow(to[3] / a[3], e), m = (w - a[2]) / (to[2] - a[2]); if (!isFinite(m)) m = e;
        if (x >= 1) return put(to); put([a[0] + (to[0] - a[0]) * m, a[1] + (to[1] - a[1]) * m, w, h]); run = requestAnimationFrame(f);
      });
    }
    function drawMap(jump) {
      var v = num(line.view || VB), vr = svg.getBoundingClientRect(), z = Math.max(v[2] / vr.width, v[3] / vr.height), hw = vr.width * z / 2, hh = vr.height * z / 2, cx = v[0] + v[2] / 2, cy = v[1] + v[3] / 2; if (vr.width) names.forEach(function (e) { var r = e.getBBox(); e.classList.toggle('off', r.x < cx - hw || r.x + r.width > cx + hw || r.y < cy - hh || r.y + r.height > cy + hh); });   // 端で切れる地名は消す
      move(v, jump);
      gs.textContent = ''; var o = M.own[line.layout.name], n = RS.lines.indexOf(line); sel.forEach(function (q, i) { q[0].classList.toggle('on', i === n); q[1].classList.toggle('on', i === n); }); gl.appendChild(sel[n][0]);
      var big = {}, s; for (s in line.names) big[line.names[s][3] || s] = 1; for (s in o.st) el(gs, 'circle', { cx: o.st[s][0] * 10, cy: o.st[s][1] * 10, r: big[s] ? 40 : 18, 'stroke-width': big[s] ? 12 : 9 });
      for (s in line.names) { var q = line.names[s], p = o.st[q[3] || s]; el(gs, 'text', { x: p[0] * 10 + q[0], y: p[1] * 10 + q[1], 'text-anchor': q[2] || 'middle' }, s); }
    }

    /* 系統: 選んだ時刻から 1 時間のダイヤを、種別と区間でまとめる */
    function drawNet() {
      net.textContent = ''; var L = line.layout, S = L.stations.filter(function (s) { return !s.fake; }), m = {}, tt = H(net, 'div', 'tt'); H(tt, 'span', '', (line.co === '阪急電鉄' ? '阪急' : '') + L.name + '　系統'); H(tt, 'span', 'st now', hour + '時台');
      trips(line).forEach(function (p) {
        if (/入換|回送|貨物/.test(p.type)) return; var q = p.steps.filter(function (x) { return x.s !== undefined; }); if (q[0].dep < hour * 3600 || q[0].dep >= hour * 3600 + 3600) return;
        var a = q[0].s, b = q[q.length - 1].s, R = p.dir === 'R', x = p.type + '|' + Math.min(a, b) + '|' + Math.max(a, b), z = m[x] || (m[x] = { ty: p.type, a: Math.min(a, b), b: Math.max(a, b), R: 0, L: 0, to: [], st: {}, pa: 0, pb: 0 }), thru = function (y) { return y && y.x && !(L.bounds.filter(function (k) { return k.id === y.x; })[0] || {}).depot; };
        if (R ? thru(p.steps[p.steps.length - 1]) : p.from) z.pb = 1; if (R ? p.from : thru(p.steps[p.steps.length - 1])) z.pa = 1;   // この区間の外から来る・外へ出る
        z[p.dir]++; var to = R ? p.dest : p.ori; if (z.to.indexOf(to) < 0) z.to.push(to); q.forEach(function (y) { if (y.stop && !y.ops) z.st[y.s] = 1; });
      });
      var rows = Object.keys(m).map(function (x) { return m[x]; }).sort(function (a, b) { return ORDER.indexOf(a.ty) - ORDER.indexOf(b.ty) || b.b - b.a - (a.b - a.a) || a.a - b.a; });
      var W = 1256, y0 = 112, r = Math.min(56, 250 / rows.length), x0 = 236, x1 = W - 124, step = (x1 - x0) / (S.length - 1), X = {}, v = el(net, 'svg', { width: W, height: y0 + 256, viewBox: '0 0 ' + W + ' ' + (y0 + 256) }); S.forEach(function (s, i) { X[s.i] = x0 + i * step; });
      S.forEach(function (s) { el(v, 'path', { d: 'M' + X[s.i] + ' ' + (y0 - 4) + 'V' + (y0 + rows.length * r), class: 'tick' }); var c = s.name.split(''), p = Math.min(13, 88 / c.length), t = el(v, 'text', { class: 'vt' }); c.forEach(function (z, k) { el(t, 'tspan', { x: X[s.i], y: y0 - 10 - (c.length - 1 - k) * p }, z); }); });
      el(v, 'text', { x: W - 74, y: y0 - 9, class: 'hd' }, '下り'); el(v, 'text', { x: W - 28, y: y0 - 9, class: 'hd' }, '上り');
      rows.forEach(function (z, i) {
        var y = y0 + r * i + r / 2, c = D.col({ L: L }, { type: z.ty }, '#8a909c'); el(v, 'rect', { x: 8, y: y - 9, width: 66, height: 18, fill: c }); el(v, 'text', { x: 41, y: y + 4.5, class: 'ty' }, z.ty); el(v, 'text', { x: 82, y: y + 4.5, class: 'to' }, z.to.slice(0, 2).join('・'));
        var a = X[z.a] - (z.pa ? 14 : 0), b = X[z.b] + (z.pb ? 14 : 0); el(v, 'path', { d: 'M' + a + ' ' + y + 'H' + b, stroke: c, 'stroke-width': 7 }); if (z.pa) el(v, 'path', { d: 'M' + a + ' ' + (y - 7) + 'v14l-9 -7z', fill: c, class: 'go' }); if (z.pb) el(v, 'path', { d: 'M' + b + ' ' + (y - 7) + 'v14l9 -7z', fill: c, class: 'go' }); for (var s in z.st) el(v, 'circle', { cx: X[s], cy: y, r: 5.6, stroke: c });
        el(v, 'text', { x: W - 74, y: y + 4.5, class: 'ct' }, z.R ? z.R + '本' : '—'); el(v, 'text', { x: W - 28, y: y + 4.5, class: 'ct' }, z.L ? z.L + '本' : '—');
      });
    }

    /* 右 */
    var bar = H(f, 'div', 'bar'), pages = {}, tabs = {}; [['info', '説明'], ['multi', 'マルチ'], ['play', '遊び方'], ['conf', '設定']].forEach(function (q) { var b = tabs[q[0]] = H(bar, 'button', '', q[1]); b.type = 'button'; b.onclick = function () { click(); open(q[0]); }; pages[q[0]] = H(null, 'div', 'fbody ' + q[0]); });
    ['info', 'multi', 'play', 'conf'].forEach(function (p) { f.appendChild(pages[p]); }); var foot = H(f, 'div', 'foot'), b = H(foot, 'button', 'go', '着任'), tab = 'info';
    function open(t) { for (var p in pages) { pages[p].hidden = p !== t; tabs[p].classList.toggle('on', p === t); } play.hidden = t !== 'play'; mapBox.hidden = net.hidden = t === 'play'; if (t === 'play') showStep(); tab = t; if (lob) { lob.open(t === 'multi'); foot1(); } }
    function row(t, name, val, cells, on, fn) { // 行を押して選ぶ。中身はラジオボタン(キーボードでも選べる)
      var r = H(t, 'tr'), i = H(null, 'input'); i.type = 'radio'; i.name = name; i.value = val; i.checked = on; cells.forEach(function (c, k) { var d = H(r, 'td', '', c); if (!k) { i.setAttribute('aria-label', c); d.insertBefore(i, d.firstChild); } });
      r.onclick = function (e) { if (e.target !== i) i.click(); }; i.onchange = function () { click(); fn(val); }; return r;
    }
    function table(p, heads) { var t = H(H(p, 'div', 'pick'), 'table'), r = H(t, 'tr'); heads.forEach(function (h) { H(r, 'th', '', h); }); return t; }
    var lines = H(pages.info, 'div', 'lines'), info = H(pages.info, 'div', 'about'), lt = table(lines, ['路線', '会社', '区間', '距離']);
    RS.lines.forEach(function (l, n) { var S = l.layout.stations, z = S[S.length - 1], r = row(lt, 'line', n, [(l.co === '阪急電鉄' ? '阪急' : '') + l.layout.name, l.co, S[0].name + '—' + z.name, z.km + ' km'], l === line, function () { line = l; fill(); self.show(); tell(); }); r.setAttribute('data-line', n); var i = H(null, 'i'); i.style.background = l.color; r.firstChild.insertBefore(i, r.firstChild.firstChild); });
    function fill() {
      var P = info, L = line.layout, S = L.stations, g = RS.buildTrack(L), dl, two, t; P.textContent = ''; H(P, 'h1', '', (line.co === '阪急電鉄' ? '阪急' : '') + L.name); H(P, 'p', '', line.text); dl = H(P, 'dl');
      [['1日の列車', trips(line).filter(function (p) { return p.type !== '入換'; }).length + '本'], ['駅', S.filter(function (s) { return !s.fake; }).length + '（進路を扱う駅 ' + S.filter(function (s) { return s.inter; }).length + '）'], L.atc ? ['信号', '車内信号(ATC)'] : ['信号機', Object.keys(g.signals).length + ''], ['転てつ器', Object.keys(new RS.Interlock(g, L, function () {}).pt).length + '']].forEach(function (q) { H(dl, 'dt', '', q[0]); H(dl, 'dd', '', q[1]); });
      two = H(P, 'div', 'two'); t = table(two, ['着任時刻', '時間帯']); line.hours.forEach(function (q) { row(t, 'start', q[0], [q[0] + '時', q[1]], q[0] === hour, function (v) { hour = v; drawNet(); tell(); }); });
      t = table(two, ['障害', '起きる間隔']); [[0, 'なし', '—'], [1, 'あり', '平均 50分に1件'], [2, '多い', '平均 22分に1件']].forEach(function (q) { row(t, 'fault', q[0], q.slice(1), q[0] === fault, function (v) { fault = v; tell(); }); });
      var bk = H(P, 'div', 'form books'); H(bk, 'b', '', '取扱書'); [['om', '運転取扱規程'], ['st', '駅構内図・進路表'], ['op', '運転取扱手順'], ['arp', '警報処置'], ['eop', '異常時取扱']].forEach(function (q) { var a = H(bk, 'a', '', q[1]); a.href = line.docs + q[0] + '.pdf'; a.target = '_blank'; }); H(P, 'small', '', line.note);
      steps();
    }
    /* 遊び方: 右で順を選び、左に絵 */
    var im = H(play, 'img'); im.alt = '';
    function steps() { var P = pages.play; P.textContent = ''; RS.playSteps.forEach(function (q, i) { q = (line.steps && line.steps[i]) || q; var b = H(P, 'button', 'stp'); b.type = 'button'; H(b, 'b', '', i + 1 + ''); var d = H(b, 'span'); H(d, 'strong', '', q[0]); H(d, 'span', '', q[1]); b.onclick = function () { click(); step = i; showStep(); }; }); }
    function showStep() { var s = line.docs + 'play/' + (step + 1) + '.webp'; im.src = RS.playImg ? RS.playImg[s] : s; [].forEach.call(pages.play.children, function (e, i) { e.classList.toggle('on', i === step); }); }
    /* 設定 */
    var confUp = RS.confPanel(pages.conf, click);
    this.line = function () { return line; };
    var shown = false;
    this.show = function () { confUp(); host.className = line.layout.css || ''; drawMap(!shown); shown = true; drawNet(); };
    this.size = function () { drawMap(true); };
    this.busy = function (v) { busy = v; foot1(); };
    /* マルチプレイ: 部屋の路線・時刻・障害はホストが選ぶ。ほかの人の画面は、それに合わせる */
    var MP = RS.mp, busy = false, lob = new RS.Lobby(pages.multi, { foot: function () { foot1(); }, get: function () { return { line: line.id, hour: hour, fault: fault }; }, opts: [
      { t: '路線', items: RS.lines.map(function (l) { return [l.id, (l.co === '阪急電鉄' ? '阪急' : '') + l.layout.name, l.color]; }), get: function () { return line.id; }, set: function (v) { line = RS.lines.filter(function (l) { return l.id === v; })[0]; mark(); fill(); self.show(); tell(); } },
      { t: '着任時刻', items: line.hours.map(function (q) { return [q[0], q[0] + '時']; }), get: function () { return hour; }, set: function (v) { hour = v; fill(); drawNet(); tell(); } },
      { t: '障害', items: [[0, 'なし'], [1, 'あり'], [2, '多い']], get: function () { return fault; }, set: function (v) { fault = v; fill(); tell(); } }] }, click);
    function mark() { f.querySelector('[data-line="' + RS.lines.indexOf(line) + '"] input').checked = true; }
    function tell() { lob.render(); if (MP.host() && !MP.playing()) MP.set(lob.pick = { line: line.id, hour: hour, fault: fault }); }
    function foot1() { var R = MP.room(); if (!R && tab === 'multi' && !busy) { var q = lob.foot(); b.textContent = q[0]; b.disabled = !q[1]; f.classList.remove('lock'); f.querySelectorAll('.lines input, .two input').forEach(function (i) { i.disabled = false; }); return; } var w = R && !MP.host() && !MP.playing(), d = R && (!R.link || w); b.textContent = busy ? '準備中' : w ? 'ホストの着任待ち' : '着任'; b.disabled = busy || !!d; f.querySelectorAll('.lines input, .two input').forEach(function (i) { i.disabled = !!R && (!MP.host() || MP.playing()); }); f.classList.toggle('lock', !!R && (!MP.host() || MP.playing())); }
    MP.on(function (k) { if (k !== 'room') return; var R = MP.room(), s = R && R.set, l = s && RS.lines.filter(function (q) { return q.id === s.line; })[0]; if (l && !host.hidden && !(MP.host() && !MP.playing()) && (l !== line || s.hour !== hour || s.fault !== fault)) { line = l; hour = s.hour; fault = s.fault; fill(); self.show(); mark(); lob.render(); } foot1(); });
    this.multi = function (s) { open('multi'); lob.say(s || ''); };
    this.pick = function (h, e) { hour = h; fault = e; fill(); drawNet(); };   // 検査と撮影だけが使う
    f.onsubmit = function (e) { e.preventDefault(); if (!MP.room()) { if (tab === 'multi') lob.submit(); else go(hour, fault); } else { click(); if (MP.host() && !MP.playing()) MP.start(); else MP.play(); } }; fill(); open('info'); foot1();
  };
})(window);
