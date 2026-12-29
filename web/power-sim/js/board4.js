/* 盤を実物の制御盤のように詰めて組む(全号機共通。2026-12-24)。
 * 部品(銘板+窓・指示計・押ボタンの組・灯の組・切替スイッチ…)を、決まった升目に乗るモジュールとして、欄の中にすき間なく詰める。
 * 部品は足さない・減らさない。元の画面(#view-xxx)の中に置いたまま、途中の箱を display:contents にして置き場所だけを決める
 *   (号機の CSS・担当の判定 js/mp-plant.js・押した時の処理はそのまま使える)。
 *
 * PPBoard4.init({ views:'#views', id:画面の名→要素の id, cells:[CSS,…], src:{ タブ:[元の画面] }, alias:{ 名:CSS },
 *   order:{ タブ:[欄, …] }(スマホで縦に積む順), forms:[{ n:横の升の数, h:要る高さ, タブ:[[升の数, 欄, …], …] }, …] })
 *   forms = 盤の形。画面の縦横比に一番大きく収まる形を使う。欄は番号の札で指す。後ろの + は余った高さを受け持つ欄(記録計・図)。
 *   1 升は約 24px。押ボタン・灯 1 個=2 升、窓・2 つ押しの組=4 升、指示計=8 升。HTML の data-u で決められる('*'=欄の幅いっぱい、-4=幅いっぱいより 4 少なく)。
 * top = { タブ:[警報窓の欄, …] } 警報窓は 1 つの画面に 1 か所、盤の一番上に横いっぱい(2026-12-28)。2 つ目からの欄の窓は 1 つ目へ移す。
 *   主操作盤の警報窓と同じ窓と、警報でない運転の状態(「運転」「手動」など)の窓は出さない。
 * cells: 「名前|窓」の並びを、起動の時に「銘板の下に窓」(.vc)に組み替える。
 * js/viewport.js が PPBoard4.size で盤の大きさを決め、PPBoard4.fit で並べる。スマホは縦に積む。 */
(function () {
  'use strict';
  var C = null, F0 = null, cur = '', PT = 24.5, set = [], els = {}, G = 5, RG = 5, PAD = 5;
  // [CSS, 升の数]。0 = 中身の幅から決める、'*' = 欄の幅いっぱい
  var PAN = '.panel,.sect,.azbox,#tripBox', BOX = '.azbox,#tripBox', HEAD = '.pttl,.phead,.secthead,.ptitle';
  var LEAF = [['[data-u]', 0], ['.pttl,.phead,.secthead,.ptitle,.almwrap,#alarms,.evlog,#rec,.rleg,.pensel,.lp3,.lp4,.azt,.zgrid,.anng,.tleg,.mtpick,.tbox,.tiles,.logstrip,.tsmimic,.wwmimic,.fcbox,.t9,.repbar,.logholder,.repgrid,.almhist-wrap,table,canvas,svg', '*'], ['.vc,.ma,.dialbox,.gdials>div,.ilkg>div,.pps-pistol', 4], ['.strip,.ngrp:not(.ppstd .ngrp),.vsg', 8], ['.prow,.eccrow,.tgb,.annb,.pps-cells>div,.gtops>.cl,.brow>*,.sy,.pps-guard,.pps-sel,.syncwrap,.cask,.perm,.ind,.stat,.bg,button', 0], ['.f4', 8]];
  function tagOf(p) { var t = p.querySelector('.secthead>.tag.y') || p.querySelector('.pttl>.tagplate,.tagno,.tag,.tagplate,.tno'); return t ? t.textContent.trim() : ''; }
  function put(e, k, v) { e.style.setProperty(k, v, 'important'); }
  function root(v) { return document.getElementById(C.id(v)); }
  function find(tab, key) {
    if (C.alias && C.alias[key]) return document.querySelector(C.alias[key]);
    var k = tab + '|' + key;
    if (!els[k]) C.src[tab].some(function (v) {
      var r = root(v);
      return r && [].some.call(r.querySelectorAll(PAN), function (p) { if (tagOf(p) !== key) return false; els[k] = p; return true; });
    });
    if (!els[k]) console.error('board4: 欄が無い ' + tab + ' ' + key);
    return els[k];
  }
  // 元の style を覚えてから書き換える。次に並べ直す時は覚えた物に戻す
  function own(e) { set.push([e, e.style.cssText]); return e; }
  function restore() {
    set.reverse().forEach(function (q) { q[0].style.cssText = q[1]; q[0].classList.toggle('b4p', false); q[0].classList.toggle('b4m', false); q[0].classList.toggle('b4top', false); });
    set = [];
    [].forEach.call(document.querySelectorAll('.b4on'), function (v) { v.classList.toggle('b4on', false); });
  }
  function breaks(V) {
    var b = V.querySelectorAll(':scope>.b4br');
    for (var i = b.length; i < 12; i++) { var x = document.createElement('i'); x.className = 'b4br'; V.appendChild(x); }
    return V.querySelectorAll(':scope>.b4br');
  }
  // 警報窓の帯(盤の一番上)
  function norm(t) { return t.replace(/\s+/g, '').replace(/中性子(出力|束)|АКНП/g, '出力').replace(/圧力/g, '圧').replace(/出力出力/, '出力').replace(/^一次|^1次/, '1次').replace(/Na温度/, '温度').replace(/^冷却材温度高$/, '炉出口温度高').replace(/^RSS作動$/, '後備停止作動').replace(/^He/, 'He'); }
  var STATE = /(運転|手動|中|切|スプレイ作動|全出力|隔離|待機)$|仕事|低速|外気|ΔT|除熱過大|送風機\d停止|弁全開|温度効率|遮断器開|停止あり|余裕低|偏差大/;
  // 訳す前の日本語(英語・ロシア語の画面でも、同じ名前かどうかは日本語で比べる)
  function ja(e, body) { var t = '', w = document.createTreeWalker(e, 4), n; while ((n = w.nextNode())) if (!body || !n.parentNode.closest('.tno,.tag,.stag,.tg')) t += (typeof _orig !== 'undefined' && _orig.get(n)) || n.nodeValue; return t; }
  // 主操作盤の警報窓の処理が付いていない窓(ほかの帯に入れた窓・タブの盤の帯の窓): 試験・未確認の点滅・音・確認を、主操作盤の窓と同じに動かす
  // (音は js/sound.js が点滅を見て鳴らす。前は点くだけで、点滅も音も無かった。2026-12-28 ユーザーの指摘「警報窓光ってても無音なことがある」)
  var MV = [], lat = null, mvT = -1;
  function mvTick() {
    if (!lat && window.PPPut) lat = PPPut.latch('mv'); if (!MV.length || !lat) return; var now = Date.now(), G = window.PPSSound && PPSSound.simState && PPSSound.simState(), t = G && G.t; if (!mvTick.t0) mvTick.t0 = now;
    if (t != null) { if (t < mvT - 1) { lat.reset(); mvTick.t0 = now; } mvT = t; }   // 初期条件を選び直した時: 初めから点いている窓は点灯だけ
    MV.forEach(function (e, i) {
      var id = e.dataset.bo || 'w' + i, test = now < (mvTick.test || 0), on = lat.step(id, e.classList.contains('on') ? 1 : 0, now - mvTick.t0 < 3000);
      e.classList.toggle('y', !!on || test); e.classList.toggle('blink', lat.blink(id) && !test);
    });
  }
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('#almAck,#almTest,#ackBtn,#bAck,#btnAlmAck,[data-act="ack"],.ackall'); if (!b || !lat) return;
    if (b.classList.contains('ackall')) { var a = document.getElementById('almAck'); if (a) a.click(); return; }   // タブの盤の「確認」
    if (b.id !== 'almTest') lat.ack(); else mvTick.test = Date.now() + 3000;
    mvTick();
  }, true);
  setInterval(mvTick, 200);
  function mergeTop() {
    var T = C.top; if (!T) return;
    var main = {}, m = T.main && find('main', T.main[0]);
    if (m) [].forEach.call(m.querySelectorAll('#alarms>*,#annunGrid>*,#almGrid>*,#tilesC>*'), function (e) { main[norm(ja(e))] = 1; });
    Object.keys(T).forEach(function (t) {
      if (t === 'main') return;
      var P = T[t].map(function (k) { return find(t, k); }).filter(Boolean), g = P[0] && P[0].querySelector('.anng'), seen = {};
      if (!g || g.__top) return; g.__top = 1; g.dataset.fill = '1';
      if (C.topIn && C.topIn[t]) g = (m && t && find(C.topIn[t], T[C.topIn[t]][0]) || g).querySelector('#alarms,#annunGrid,#almGrid,.anng') || g;   // 窓が数枚しかない帯は作らず、ほかの帯に入れる
      P.forEach(function (p) { [].slice.call(p.querySelectorAll('.anng>span')).forEach(function (s) {
        var n = norm(ja(s)); if (!n || (C.topSkip || []).indexOf(s.dataset.bo) >= 0 || main[n] || seen[n] || STATE.test(n)) { s.remove(); return; } seen[n] = 1; if (C.topIn && C.topIn[t]) { s.classList.add('atile'); } s.classList.add('mv'); MV.push(s); g.appendChild(s); }); });
      // タブの盤の帯にも「確認」を付ける(主操作盤の「確認」と同じ)
      if (!(C.topIn && C.topIn[t]) && document.getElementById('almAck') && !P[0].querySelector('.almkeys,.annb')) { var k = document.createElement('div'); k.className = 'almkeys'; k.innerHTML = '<button type="button" class="ackall">確認</button>'; g.parentNode.insertBefore(k, g.nextSibling); };
    });
  }
  // 窓の枚数から、段と列を決める。穴(窓の無い升)が一番少ない並べ方
  function bandGrid(n, W) {
    var best = null; for (var c = Math.min(n, Math.floor(W / 76)); c >= 1 && W / c <= 230 || c === Math.min(n, Math.floor(W / 76)); c--) { var r = Math.ceil(n / c), s = (r * c - n) * 3 + r * 4 + (W / c > 190 ? 2 : 0); if (!best || s < best.s) best = { s: s, c: c, r: r }; if (c <= 1) break; }
    return best;
  }
  function band(V) {
    var K = C.top && !(C.topIn && C.topIn[cur]) && C.top[cur], p = K && find(cur, K[0]); V.style.paddingTop = ''; if (!p) return 0;
    var g = p.querySelector('#alarms,#annunGrid,#almGrid,#tilesC,.anng'), N = [].filter.call(g.children, function (e) { return e.textContent.trim(); }), PD = 'b4pad', W = V.clientWidth - 12;
    [].forEach.call(g.children, function (e) { if (N.indexOf(e) < 0 && !e.classList.contains(PD)) { own(e); put(e, 'display', 'none'); } });
    if (!N.length) return 0;
    N.forEach(function (e) { if (e.textContent.trim().split(/\s+/).length > 2) e.dataset.w3 = '1'; else delete e.dataset.w3; });   // 語が 3 つ以上の窓は 3 段にしない
    own(p); p.classList.add('b4p', 'b4top'); var kw = p.querySelector('.almkeys,.annb') ? 178 : 0, q = bandGrid(N.length, W - 84 - kw);
    own(g); put(g, 'grid-template-columns', 'repeat(' + q.c + ',minmax(0,1fr))'); put(g, 'max-width', q.c * 168 + 'px');   // 窓は横に伸ばさない
    put(g, '--r', q.r);
    var fill = q.c * q.r - N.length; g.classList.add('b4ann');
    [].forEach.call(g.querySelectorAll(':scope>.b4pad'), function (x) { x.remove(); });
    for (var i = 0; i < fill; i++) { var x = document.createElement('span'); x.className = 'b4pad'; g.appendChild(x); }
    var h = Math.max(kw ? 62 : 0, q.r * 40 + 2) + 10; put(p, 'height', h + 'px'); put(p, 'width', W + 'px');
    V.style.paddingTop = (6 + h + 4) + 'px'; return h + 4;
  }
  // 欄の中のモジュールを集める。途中の箱は display:contents にする
  function collect(p) {
    var out = [], P = [];   // 途中の箱は、全部見終わってからまとめて外す(1 つ書くたびに見ると、そのたびに画面の計算がやり直しになる)
    (function walk(e) {
      [].forEach.call(e.children, function (c) {
        if (getComputedStyle(c).display === 'none') return;
        for (var i = 0; i < LEAF.length; i++) if (c.matches(LEAF[i][0])) { out.push({ e: c, u: c.dataset.u ? (c.dataset.u === '*' ? '*' : +c.dataset.u) : LEAF[i][1] }); return; }
        if (!c.children.length) { out.push({ e: c, u: 0, leaf: true }); return; }
        P.push(c); walk(c);
      });
    })(p);
    P.forEach(function (c) { put(own(c), 'display', 'contents'); });
    // 字も中身も無い物は隠す。幅の無い物は触らない(幅は、箱を外した後で見る)
    var w = out.map(function (m) { return m.leaf ? m.e.offsetWidth : 0; });
    return out.filter(function (m, i) {
      if (m.leaf && w[i] <= 1) return false;
      own(m.e); if (m.leaf && !m.e.textContent.trim()) { put(m.e, 'display', 'none'); return false; }
      return true;
    });
  }
  // 下の空きが一番小さくなる順に、低い所から詰める。{h, pos}
  function skyline(M, U, order) {
    if (!(U > 0)) return { h: 0, pos: order.map(function () { return [0, 0]; }) };
    var top = [], i, h = 0, pos = [], rest = order.slice(); for (i = 0; i < U; i++) top.push(0);
    while (rest.length) {
      var y = Math.min.apply(null, top), x = top.indexOf(y), w = 1; while (x + w < U && top[x + w] === y) w++;
      var k = -1; rest.some(function (m, j) { if (M[m].w <= w) { k = j; return true; } return false; });
      if (k < 0) { // 入る物が無い: 隣の低い方の高さまで埋める
        var l = x ? top[x - 1] : 1e9, r = x + w < U ? top[x + w] : 1e9, to = Math.min(l, r); for (i = x; i < x + w; i++) top[i] = to; continue;
      }
      var q = rest.splice(k, 1)[0]; pos[q] = [x, y]; for (i = x; i < x + M[q].w; i++) top[i] = y + M[q].h + RG; h = Math.max(h, y + M[q].h);
    }
    return { h: h, pos: pos };
  }
  // 段ごとに上の端をそろえて並べる
  function shelf(M, U, order) {
    var x = 0, y = 0, rh = 0, pos = [];
    order.forEach(function (i) { var m = M[i]; if (x && x + m.w > U) { y += rh + RG; x = rh = 0; } pos[i] = [x, y]; x += m.w; rh = Math.max(rh, m.h); });
    return { h: y + rh, pos: pos };
  }
  // 部品の高さ・幅(M)を U 升の欄に詰める。見出し(.pttl)ごとに分け、同じ大きさの部品の並び(組)の順を入れ替えて一番低くなる詰め方を選ぶ(同じなら元の順)
  // 部品の種類(同じ種類どうしを並べるため)
  function kindOf(e) { return e.matches('.strip') ? 's' : e.matches('.ma') ? 'm' : e.matches('.syncwrap') ? 'd' : e.matches('.vc') && !e.querySelector('button') ? 'v' : e.querySelector('.pps-sel') || e.matches('.pps-sel') ? 'k' : e.querySelector('.pps-pistol,.pps-guard') ? 'p' : e.querySelector('button,.ind.sq') ? 'b' : e.querySelector('svg,canvas') ? 'd' : 'o'; }
  var WT = 1;   // 段と列をそろえる重さ。列の高さに余りがある時は重くして並べ直す(layout)
  function arrange(M, U, tries, grow) {
    var y = 0, pos = [], sec = [], rnd = 7, tidy = 0;
    M.forEach(function (m, i) { if (!sec.length || m.e.matches(HEAD)) sec.push([]); sec[sec.length - 1].push(i); });
    sec.forEach(function (S, n) {
      var head = M[S[0]].e.matches(HEAD) ? [S[0]] : [], runs = [], best = null;
      S.slice(head.length).forEach(function (i) {
        var r = runs[runs.length - 1];   // 記録紙は、すぐ上のペンの札と一緒に動かす
        if (r && (M[r[r.length - 1]].e.matches('.tleg,.mtpick') || (M[r[0]].w === M[i].w && Math.abs(M[r[0]].h - M[i].h) < 3))) r.push(i); else runs.push([i]);
      });
      var kinds = [];
      S.slice(head.length).forEach(function (i) { var m = M[i], t = kindOf(m.e), g = kinds.filter(function (K) { var q = M[K[0]]; return kindOf(q.e) === t && q.w === m.w && Math.abs(q.h - m.h) < 4; })[0]; if (g) g.push(i); else kinds.push([i]); });
      kinds.forEach(function (K) { K.sort(function (a, b) { return a - b; }); });
      function tryIt(R) {
        var o = R.reduce(function (a, b) { return a.concat(b); }, head);
        [skyline, shelf].forEach(function (fn) {
          var r = fn(M, U, o), ys = {}; o.forEach(function (i) { ys[r.pos[i][1]] = 1; }); r.s = r.h + 16 * Object.keys(ys).length;   // 同じくらい低いなら、上の端がそろう並べ方
          // 余った高さを受け持つ欄では、伸ばす物の下に何も置かない詰め方を選ぶ
          if (grow && n === sec.length - 1 && !o.some(function (i) { return M[i].e.matches(GR) && !under(M, r.pos, i); })) r.s += 1000;
          // 縦に 1 列に並べる組(data-col)。3 つの切替スイッチを上下にそろえるなど(2026-12-29)
          var cx = {}; o.forEach(function (i) { var c = M[i].e.getAttribute('data-col'); if (!c) return; if (cx[c] === undefined) cx[c] = r.pos[i][0]; else if (cx[c] !== r.pos[i][0]) r.s += 500; });
          // 同じ種類・同じ大きさの部品は、横に並べられるだけ並べて、上の端をそろえる(段と列がそろう。2026-12-29 ユーザーの指示)
          var q = 0; kinds.forEach(function (K) { var y = {}, x = {}; K.forEach(function (i) { y[r.pos[i][1]] = 1; x[r.pos[i][0]] = 1; }); var cap = Math.max(1, Math.floor(U / M[K[0]].w)); q += 34 * (Object.keys(y).length - Math.ceil(K.length / cap)) + 14 * (Object.keys(x).length - Math.min(cap, K.length)); }); r.q = q; r.s += WT * q;
          // 調節計どうし・切替スイッチどうしは、上の端をそろえる(段違いに食い違わせない)
          ['.ma', '.pps-sel'].forEach(function (q, n) {
            var A = o.filter(function (i) { return M[i].e.matches(q) || (n && M[i].e.querySelector(q)); });
            A.forEach(function (i, j) { A.slice(j + 1).forEach(function (k) { var d = Math.abs(r.pos[i][1] - r.pos[k][1]); if (d && d < Math.min(M[i].h, M[k].h)) r.s += n ? 12 : 25; }); });
          });
          if (!best || r.s < best.s - 1) best = r;
        });
      }
      tryIt(runs);
      tryIt(runs.slice().sort(function (a, b) { return M[b[0]].h - M[a[0]].h; })); tryIt(runs.slice().sort(function (a, b) { return M[b[0]].w - M[a[0]].w; }));
      tryIt(kinds);
      if (kinds.length > 1) for (var v = 0; v < tries; v++) { var R2 = kinds.slice(); for (var j2 = R2.length - 1; j2 > 0; j2--) { rnd = (rnd * 16807) % 2147483647; var k2 = rnd % (j2 + 1), x2 = R2[j2]; R2[j2] = R2[k2]; R2[k2] = x2; } tryIt(R2); }
      if (runs.length > 1) for (var t = 0; t < tries; t++) {
        var R = runs.slice(); for (var j = R.length - 1; j > 0; j--) { rnd = (rnd * 16807) % 2147483647; var k = rnd % (j + 1), x = R[j]; R[j] = R[k]; R[k] = x; }
        tryIt(R);
      }
      S.forEach(function (i) { pos[i] = [best.pos[i][0], best.pos[i][1] + y]; });
      y += best.h + RG; tidy += best.q;
    });
    var Y = {}; pos.forEach(function (q) { Y[q[1]] = 1; });
    return { h: y - RG, pos: pos, rows: Object.keys(Y).length, q: tidy };
  }
  function under(M, pos, i) { return M.some(function (m, j) { return j !== i && pos[j] && pos[j][1] > pos[i][1] && pos[j][0] < pos[i][0] + M[i].w && pos[i][0] < pos[j][0] + m.w; }); }
  // 並べた後の横の位置(px)で見た「下に物があるか」。1 段に 1 つだけの部品は左端に寄るので、升目の位置とは違うことがある
  function below(b, i) { return b.x.some(function (x, j) { return j !== i && b.pos[j][1] > b.pos[i][1] && x < b.x[i] + b.w[i] && b.x[i] < x + b.w[j]; }); }
  var GR = '.lvw,.tbox,.fcbox,.tsmimic,.t9,.logholder,.almhist-wrap,.evlog,#rec', ST = GR + ',.azt,.ma,.tiles,.annb,.almwrap,.anng', ROUND = '.sy,.gdials>div,.syncwrap,.cmap,.fcbox,.dialbox';   // ROUND = 幅で高さが変わる物   // 高さを伸ばしてよい物(記録紙・図・調節計・警報窓)/余った高さを受け持つ物
  function at(m, y, h) { put(m.e, 'grid-area', (y + 1) + '/1/span ' + h + '/2'); }
  // 横の位置と幅(px)。行の右に空きが残る時は、欄の右端までそろうように広げる。
  // 数字の窓と指示計(窓つき)は、欄の中で全部同じ割合で広げる(同じ欄の窓は同じ幅)。残りはボタン・灯・切替スイッチの組を広げる(同じ大きさの組は同じ幅)
  function justify(M, b) {
    var pt = b.W / b.u, R = 0; b.x = []; b.w = [];
    // 指示計の欄で右に少しだけ空きが残る時は、部品を同じ割合で欄の右端まで伸ばす(指示計の目盛が長くなる)
    M.forEach(function (m, i) { if (m.u !== '*' && !m.e.matches(HEAD)) R = Math.max(R, b.pos[i][0] + m.w); });
    var z = R && R < b.u && b.u / R < 1.36 && M.some(function (m) { return m.e.matches('.strip') || m.e.querySelector('.strip'); }) && !document.body.classList.contains('sim-mobile') ? b.u / R : 1;
    M.forEach(function (m, i) { var q = m.u === '*' || m.e.matches(HEAD) ? pt : pt * z; b.x[i] = Math.round(b.pos[i][0] * q); b.w[i] = Math.round((b.pos[i][0] + m.w) * q) - b.x[i] - G; });
  }
  // 部品の幅は 2 升(押ボタン 1 個)の倍数。欄の中でも、上下の欄の間でも、縦の線がそろう(2026-12-28)
  function even(w) { return w + w % 2; }
  function pack(p, U, grow) {
    var PT0 = document.body.classList.contains('sim-mobile');   // スマホは記録紙を幅いっぱいに
    var M = collect(p), W = p.clientWidth - 2 * PAD + G, u, best = null;
    var Q = [].concat.apply([], M.map(function (m) { return m.e.matches('.pps-sel') ? [m.e] : [].slice.call(m.e.querySelectorAll('.pps-sel')); })), see = Q.map(function (q) { return q.offsetWidth > 0; });
    // 今の言葉の名前が 4 升に入る切替スイッチは 4 升にする(となりの切替スイッチと同じ大きさにそろう。2026-12-29 ユーザーの指示)
    function span(q) { return Math.max.apply(null, [].map.call(q.children, function (h) { var m = /50% ([+-]) (-?[\d.]+)px/.exec(h.style.left || ''); return m && h.offsetWidth ? 2 * Math.abs(m[2]) + h.offsetWidth : 0; })); }
    Q.forEach(function (q, i) { if (q.__fix && see[i]) q.__fix(true); put(own(q), 'min-width', (see[i] && q.__w > 94 && !q.classList.contains('grip') && span(q) <= 101 ? 94 : q.__w || 92) + 'px'); });
    M.forEach(function (m) { m.e.classList.toggle('b4m', true); });
    // 升の数 u の時の、部品ごとの升の数。部品の元の幅(1 升 24.5px)より狭くしない
    function widths(u) { var pt = W / u; M.forEach(function (m) { m.w = m.u === '*' || (m.u < -5 && PT0) ? u : m.u < 0 ? Math.max(1, u - Math.ceil((-m.u * 24.5 - 2) / pt)) : Math.min(u, even(Math.max(1, Math.ceil(((m.u ? m.u * 24.5 : m.nw + G) - 1.5) / pt)))); }); }
    function measure(u) {
      put(p, 'grid-template-columns', 'repeat(' + u + ',minmax(0,1fr))'); widths(u);
      M.forEach(function (m) { put(m.e, 'grid-area', '1/1/2/span ' + m.w); });
      M.forEach(function (m) { if (m.e.matches('.cmap,.fcbox')) put(m.e, 'height', Math.round(m.w * W / u * 24.5 / PT - G) + 'px'); });   // 図の高さは、盤が少し広くなっても変えない
      M.forEach(function (m) { if (!PT0 && m.e.matches('.tsmimic,.wwmimic')) { put(m.e, 'height', 'auto'); put(m.e, 'height', Math.round(m.e.offsetHeight * Math.min(1, 24.5 / PT)) + 'px'); } });
      M.forEach(function (m) { m.h = m.e.offsetHeight || Math.ceil(m.e.getBoundingClientRect().height / (p.getBoundingClientRect().height / p.offsetHeight || 1)) || 1; });
    }
    M.forEach(function (m) { put(m.e, 'grid-area', '1/1/2/2'); if (m.u === 0) put(m.e, 'width', 'max-content'); });
    M.forEach(function (m) { m.nw = m.u === 0 ? m.e.offsetWidth : m.e.matches('.ma') ? 74 : m.e.matches('.vc') ? 130 : m.e.matches('.strip') ? 260 : 0; });
    M.forEach(function (m) { if (m.u === 0) put(m.e, 'width', 'auto'); });
    measure(U);
    best = { u: U };   // 部品は広げない。欄の升の数のまま詰める(2026-12-28)
    measure(best.u);
    var b = arrange(M, best.u, 160, grow);
    // 大きさの違う切替スイッチが残る時は、欄が高くならなければ、大きい方にそろえる
    var K = M.filter(function (m) { return m.u === 0 && m.e.querySelector('.pps-sel'); }), kw = Math.max.apply(null, K.map(function (m) { return m.w; }));
    if (!PT0 && K.some(function (m) { return m.w < kw; })) {
      var w0 = M.map(function (m) { return m.w; }); K.forEach(function (m) { m.w = kw; });
      var b1 = arrange(M, best.u, 160, grow); if (b1.h <= b.h) b = b1; else M.forEach(function (m, i) { m.w = w0[i]; });
    }
    var tt = p.querySelector(HEAD), mp = tt && (tt.querySelector('.mp,.t,.nm') || tt.querySelector('.tag:first-child'));   // 題が銘板からはみ出す時は、字を入る大きさまで詰める
    if (mp && mp.clientWidth) { var rg = document.createRange(); rg.selectNodeContents(mp); var tw = rg.getBoundingClientRect().width * mp.offsetWidth / (mp.getBoundingClientRect().width || 1);   // 字の右端が銘板の縁に付かないようにする
      if (tw > mp.clientWidth - 14) { var fs = parseFloat(getComputedStyle(mp).fontSize); own(mp); put(mp, 'font-size', Math.max(9.5, Math.floor(fs * (mp.clientWidth - 16) / tw * 10) / 10) + 'px'); put(mp, 'letter-spacing', '0'); } }
    p.__m = M; b.u = best.u; b.W = W; place(p, M, b);
    return b.h + 2 * PAD;
  }
  // 押ボタン・灯の組: 1 個を 2 升ちょうどの幅にして左から置く。上下の組・窓・銘板と、左の端も右の端もそろう(前は 40px のまま左右いっぱいに散らしたので、段ごとに列がずれた。2026-12-29 ユーザーの指示)
  function squares(M, b) {
    if (document.body.classList.contains('sim-mobile')) return;
    var A = [];
    M.forEach(function (m, i) {
      if (m.e.matches(HEAD) || m.e.matches(NOSQ)) return;
      var pt = (b.w[i] + G) / m.w - .01, P = new Map();
      [].forEach.call(m.e.querySelectorAll('button,.ind.sq'), function (e) { if (!e.closest(NOSQ) && (e.__sq || e.offsetWidth >= 36 && e.offsetWidth <= 50) && e.offsetWidth && e.offsetHeight >= 36 && e.offsetHeight <= 44) { var q = e.parentNode; if (!P.has(q)) P.set(q, []); P.get(q).push(e); } });
      // ボタンの組の中に、もう 1 つ組が入っている時は、1 つの組として並べる
      P.forEach(function (L, q) { var o = q.parentNode; if (!P.has(o)) return; own(q); put(q, 'display', 'contents'); P.get(o).push.apply(P.get(o), L); P.get(o).sort(function (x, y) { return x.compareDocumentPosition(y) & 4 ? -1 : 1; }); (P.get(o).sub = P.get(o).sub || []).push(q); P.delete(q); });
      P.forEach(function (L, q) {
        var n = L.length, K = [].filter.call(q.children, function (c) { return c.offsetWidth && L.indexOf(c) < 0 && !(L.sub && L.sub.indexOf(c) >= 0) && getComputedStyle(c).position !== 'absolute'; });
        var one = !!L.sub || L[n - 1].offsetTop === L[0].offsetTop, c = one ? n : L.filter(function (e) { return e.offsetTop === L[0].offsetTop; }).length;
        if (c * 2 > m.w && (!one || (pt + .01) * m.w < c * 50)) return;   // 升に入らない組は触らない(幅に入るなら、真ん中に寄せる)
        if (!L.sub && !K.every(function (c) { return c.offsetTop + c.offsetHeight <= L[0].offsetTop + 2 || c.offsetTop >= L[n - 1].offsetTop + L[n - 1].offsetHeight - 2; })) return;   // ボタンの横に別の物がある組は触らない
        var wide = one && (2 * pt > 66 || c * 2 > m.w);   // 広い欄では、押ボタンを離さず、札の真ん中に 50 の間で寄せる(2026-12-29 ユーザーの指摘「ラベルの真ん中にボタン寄せたうえで」)
        A.push([q, L, K, wide ? 50 - G : 2 * pt - G, c, Math.max(c, Math.floor(m.w / 2)), m.w % 2, wide || one && n * 2 < m.w]);
      });
    });
    A.forEach(function (a) {
      own(a[0]); put(a[0], 'display', 'grid'); put(a[0], 'grid-template-columns', a[7] ? 'minmax(0,1fr) repeat(' + a[4] + ',' + a[3].toFixed(2) + 'px) minmax(0,1fr)' : 'repeat(' + a[5] + ',' + a[3].toFixed(2) + 'px)' + (a[6] ? ' minmax(0,1fr)' : '')); put(a[0], 'column-gap', G + 'px'); put(a[0], 'justify-content', 'start'); put(a[0], 'padding-left', '0'); put(a[0], 'padding-right', '0');
      a[1].forEach(function (e, i) { own(e); e.__sq = 1; ['width', 'min-width', 'max-width'].forEach(function (k) { put(e, k, '40px'); }); put(e, 'justify-self', 'center');   // 面はどの欄でも 40×40。升の真ん中に置く(2026-12-29 ユーザーの指摘「ボタンの寸法もおかしい」)
        if (a[1].sub) put(e, 'grid-row', 'var(--br,auto)'); put(e, 'margin-left', '0'); put(e, 'margin-right', '0'); put(e, 'grid-column', String(i % a[4] + (a[7] ? 2 : 1))); });
      a[2].forEach(function (e) { own(e); put(e, 'grid-column', '1/-1'); });
    });
  }
  var NOSQ = '#trend9,.ma,.pps-guard,.pps-pistol,.pps-sel,table,.anng,.almwrap,.repgrid,.reprow,.pttl,.azt,.tgb';
  function place(p, M, b) {
    p.__b = b; justify(M, b);
    put(p, 'grid-template-columns', 'minmax(0,1fr)'); put(p, '--pt', (b.W / b.u).toFixed(2) + 'px');
    M.forEach(function (m, i) { put(m.e, 'justify-self', 'start'); put(m.e, 'margin', '0 0 0 ' + b.x[i] + 'px'); put(m.e, 'width', b.w[i] + 'px'); at(m, b.pos[i][1], m.h); });
    squares(M, b);
    if (!document.body.classList.contains('sim-mobile')) [].forEach.call(p.querySelectorAll('.azt>.lab:not(.sv),.pps-npl,.b4m>.lab,.b4m .tn>.lab'), function (e) {   // 銘板の字が入り切らない時は、入る大きさまで詰める(1 行)
      if (!e.offsetWidth || e.children.length) return; if (e.closest('.azt')) put(e, 'white-space', 'nowrap');
      if (e.scrollWidth <= e.clientWidth + 1) return; var fs = parseFloat(getComputedStyle(e).fontSize); own(e); put(e, 'letter-spacing', '-.2px'); put(e, 'font-size', Math.max(8, Math.floor(fs * (e.clientWidth - 6) / (e.scrollWidth - 2) * 10) / 10) + 'px'); });
  }
  // 空いている所に、実機の盤にある計器を足す(js/fillinst.js)。room = 欄の高さを増やしてよい分。入った数だけ欄の高さが増える
  // 同じ画面に同じ名前の計器を 2 つ出さない
  function nm(t) { return norm(t.replace(/[（(].*?[)）]/g, '')).replace(/一次|1次系|1次/g, '1').replace(/%\/s$|計$|MW[te]?$|%|℃|MPa|kPa|pcm|rpm|ppm|step/g, '').replace(/冷却材流量/, '1流量').replace(/電力$/, '電気出力').replace(/TIT$/, ''); }
  function names(U) {
    var S = {}; U.forEach(function (q) { [].forEach.call(q.e.querySelectorAll('.lab,.lbl,.nm,.lb,.slab,.sv,.tn'), function (l) { if (!l.closest('.xi') && l.offsetWidth) S[nm(ja(l, 1))] = 1; }); }); return S;
  }
  function fill(q, room, S) {
    var p = q.e, M = p.__m, b = p.__b, h0, X = p.__xi, ok = 0; if (!X || !M || !M.length) return 0; h0 = b.h;
    X.forEach(function (o) {
      if (o.on || S[nm(o.d[0])]) return;
      [o.s, o.v].some(function (e) {
        if (!e) return false; var m = { e: e, u: e === o.s ? 8 : 4, h: 41 }; m.w = Math.min(b.u, even(Math.ceil((m.u * 24.5 - 1.5) / (b.W / b.u)))); if (e === o.s && m.w > b.u) return false;
        var M2 = M.concat([m]), b2 = arrange(M2, b.u, 60, q.g); if (b2.h > h0 + room) return false;
        b2.u = b.u; b2.W = b.W; M = M2; b = b2; o.on = e; ok++; S[nm(o.d[0])] = 1; own(e); e.style.removeProperty('display'); e.classList.add('b4m'); return true;
      });
    });
    if (!ok) return 0;
    p.__m = M; place(p, M, b); q.h = b.h + 2 * PAD; return b.h - h0;
  }
  function layout() {
    var V = document.querySelector(C.views), src = C.src[cur], mob = document.body.classList.contains('sim-mobile');
    restore(); V.classList.toggle('b4', !!src); V.__n = F0.n;
    if (!src) { V.style.paddingTop = ''; return; }
    var L = mob && C.order ? [{ u: 16, p: C.order[cur] }] : F0[cur].map(function (f, j) { return { u: f[0], p: f.slice(1), j: j }; }), o = 1, used = [], br = breaks(V), W = V.clientWidth - 12;
    // 右の端を使っていない列は、列ごと幅を詰める(前に並べた時の結果。2026-12-29 ユーザーの指示「背景の盤切り詰めて」「すかすか」)
    var SK = cur + '|' + F0.n + '|' + document.documentElement.lang, CUT = !mob && (SLIM[SK] || {}); if (!mob) L.forEach(function (c) { if (CUT[c.j]) c.u = CUT[c.j]; });
    var N = L.reduce(function (a, c) { return a + c.u; }, 0), pitch = PT = mob ? 24.5 : (W - L.length * (2 * PAD - G) - (L.length - 1) * 4) / N;
    [].forEach.call(br, function (b) { b.style.display = 'none'; });
    src.forEach(function (v) { root(v).classList.toggle('b4on', true); });
    var BH = mob ? 0 : band(V), TK = (C.top && C.top[cur]) || [];
    L.forEach(function (c, i) {
      if (i && !mob) { br[i - 1].style.display = ''; br[i - 1].style.order = o++; }
      c.p.forEach(function (key) { if (TK.indexOf(key.replace(/\+$/, '')) > (mob ? 0 : -1)) return; var g = /\+$/.test(key), e = find(cur, key.replace(/\+$/, '')); if (!e) return; g = g && !!e.querySelector(GR) || (!mob && !!e.querySelector('.lvw'));   // 水位計は、余った高さの分だけ縦に大きくする(2026-12-29 ユーザーの指示)
        used.push({ e: own(e), c: c, g: g, last: i === L.length - 1 }); e.classList.toggle('b4p', true); put(e, 'order', o++); if (window.PPFill) PPFill.mount(e, key.replace(/\+$/, '')); });
    });
    // このタブの表に無い欄は出さない(ほかのタブに置いた欄)
    var D = [], done = new Set();   // 先に全部見てから、まとめて書く
    src.forEach(function (v) {
      [].forEach.call(root(v).querySelectorAll(PAN), function (p) { if (!p.classList.contains('b4top') && !used.some(function (u) { return u.e === p; })) D.push([p, 'none']);
        for (var q = p.parentNode; q && q !== root(v); q = q.parentNode) if (!done.has(q)) { done.add(q); if (getComputedStyle(q).display !== 'contents') D.push([q, 'contents']); } });
    });
    D.forEach(function (d) { put(own(d[0]), 'display', d[1]); });
    used.forEach(function (q) {
      var U = mob ? 16 : q.c.u;
      put(q.e, 'width', mob ? '100%' : (U * pitch - G + 2 * PAD) + 'px'); put(q.e, 'margin', '0 ' + (mob || q.last ? 0 : 4) + 'px 0 0');
      if (q.e.matches(BOX)) { put(q.e, 'flex', '0 0 auto'); return; }
      var h = pack(q.e, U, q.g);
      put(q.e, 'height', h + 'px'); put(q.e, 'min-height', h + 'px'); put(q.e, 'flex', '0 0 ' + h + 'px'); q.h = h;
    });
    var NS = !mob && window.PPFill ? names(used) : null, need = 0, avail = V.clientHeight - 12 - BH;
    L.forEach(function (c) {
      var F = used.filter(function (q) { return q.c === c; }), S = F.reduce(function (a, q) { return a + (q.h || q.e.offsetHeight); }, 0) + (F.length - 1) * 4;
      need = Math.max(need, S);
      var d = mob ? 0 : Math.max(0, avail - S);
      if (!mob && window.PPFill) {
        F.forEach(function (q) { (q.e.__xi || []).forEach(function (o) { o.on = null; }); });
        F.forEach(function (q) { d -= fill(q, 0, NS); });
        if (!F.some(function (q) { return q.g; })) F.slice().sort(function (a, b) { return (b.e.__xi || []).length - (a.e.__xi || []).length; }).forEach(function (q) { if (d >= 40) d -= fill(q, d, NS); });
      }
      // 高さに余りのある列は、低く詰めるより、同じ種類の部品が段と列にそろう並べ方を選び直す
      if (!mob) F.forEach(function (q) {
        var M = q.e.__m, b = q.e.__b; if (!q.h || !M || M.length < 3 || !b.q || d < 6) return;
        WT = 6; var b2 = arrange(M, b.u, 160, q.g); WT = 1; if (b2.q >= b.q || b2.h - b.h > d) return;
        b2.u = b.u; b2.W = b.W; d -= b2.h - b.h; place(q.e, M, b2); q.h = b2.h + 2 * PAD;
      });
      // 余った高さは記録紙・図のある欄だけが受け持つ。ほかの欄は、中身の下で盤を切る(2026-12-29 ユーザーの指示「下余ってるなら背景の盤切り詰めて」)
      var g = F.filter(function (q) { return q.g; }), T1 = (g.length ? g : F.filter(function (q) { return q.h; }).slice(-1)), sum = T1.reduce(function (a, q) { return a + q.h; }, 0);
      F.forEach(function (q) { if (q.h) stretch(q, g.length && T1.indexOf(q) >= 0 ? Math.floor(d * q.h / sum) : 0); });
    });
    if (!mob && !SLIM[SK]) {
      var cut = {}, any = 0;
      L.forEach(function (c) {
        var F = used.filter(function (q) { return q.c === c; }), R = 0;
        if (!F.length || F.some(function (q) { return !q.h || !q.e.__m; })) return;
        F.forEach(function (q) { q.e.__m.forEach(function (m, i) { if ((m.u === '*' || m.u < 0) && !m.e.matches(HEAD)) R = !m.e.matches(GR) ? c.u : m.e.matches('.fixrep') || m.e.querySelector('.logrows') ? Math.max(R, Math.min(c.u, 16)) : R;   // 幅いっぱいの表は、幅を切ると右が欠ける。現場報告の用紙は 16 升まで
          if (m.u !== '*' && !(m.u < 0) && !m.e.matches(HEAD)) R = Math.max(R, q.e.__b.pos[i][0] + m.w); }); });
        R = Math.max(R, 8); if (R < c.u) { cut[c.j] = R; any = 1; }
      });
      SLIM[SK] = cut; if (any) { layout(); return; }
    }
    // 列が盤の高さに入りきらない時は、欄が次の列へこぼれて右の盤が画面の外へ出る。形の高さを足りない分だけ足して、盤ごと並べ直す(部品が増えた・言語で背が伸びた時)
    if (READY && !mob && avail > 0 && need > avail && (F0.__g = (F0.__g || 0) + 1) <= 4) { F0.h = Math.max(F0.h, F0.__h || 0) + Math.ceil(need - avail) + 1; setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 0); }
    if (window.PPFill) PPFill.tick(); V.__need = need; redraw(V); keep(V, br); watch();
  }
  function redraw(V) { [].forEach.call(V.querySelectorAll('canvas'), function (c) { if (c._re && c.offsetWidth) c._re(); }); }
  // 同じ大きさ・同じ言葉で前に並べたタブは、計算せずにその時の並びを戻す(部品の高さが違っていたら、watch が並べ直す)
  var KEEP = {}, READY = false, SLIM = {};
  function keyOf(V) { return [cur, F0.n, V.clientWidth, V.clientHeight, document.body.className.indexOf('sim-mobile'), document.documentElement.lang].join('|'); }
  function keep(V, br) {
    var seen = new Map(); set.forEach(function (q) { if (!seen.has(q[0])) seen.set(q[0], q[1]); });
    var A = []; seen.forEach(function (o, e) { A.push([e, o, e.style.cssText, e.classList.contains('b4p'), e.classList.contains('b4m'), e.classList.contains('b4top')]); });
    KEEP[keyOf(V)] = { a: A, on: [].slice.call(document.querySelectorAll('.b4on')), br: [].map.call(br, function (b) { return b.style.cssText; }), need: V.__need, pt: V.style.paddingTop };
  }
  function recall() {
    var V = document.querySelector(C.views), k = C.src[cur] && KEEP[keyOf(V)]; if (!k) return false;
    restore(); V.classList.toggle('b4', true); V.__n = F0.n; V.__need = k.need; V.style.paddingTop = k.pt;
    k.on.forEach(function (v) { v.classList.toggle('b4on', true); });
    k.a.forEach(function (q) { set.push([q[0], q[1]]); q[0].style.cssText = q[2]; if (q[3]) q[0].classList.toggle('b4p', true); if (q[4]) q[0].classList.toggle('b4m', true); if (q[5]) q[0].classList.toggle('b4top', true); });
    [].forEach.call(breaks(V), function (b, i) { b.style.cssText = k.br[i] || ''; });
    redraw(V); watch(); return true;
  }
  // 並べた後で部品の高さが変わったら(後から描かれる計器・言語の切り替え)、もう一度並べる
  var RO = null, again = 0, tm = 0;
  function watch() {
    if (!window.ResizeObserver) return;
    if (!RO) RO = new ResizeObserver(function (E) {
      if (tm || again > 6) return;
      var X = E.filter(function (e) { var t = e.target; return t.__h && t.getClientRects().length && Math.abs(t.offsetHeight - t.__h) > 1; }).map(function (e) { return e.target; });
      // 並べ直しても、前と同じ部品が同じだけ違う時は、何度並べても同じ(前は 6 回くり返して、タブを開いた時に重かった。2026-12-26)
      if (!X.some(function (t) { var k = cur + '|' + t.__h + '|' + t.offsetHeight + '|' + t.offsetWidth; if (t.__ro === k) return false; t.__ro = k; return true; })) return;
      tm = setTimeout(function () { tm = 0; again++; layout(); }, 60);
    });
    RO.disconnect(); [].forEach.call(document.querySelectorAll('.b4m'), function (e) { RO.observe(e); });
  }
  // 面の余った高さ d を配る。+ の欄は記録紙・図に(その下の物は一緒に下げる)、ほかは部品の行の間に薄く
  function stretch(q, d) {
    var M = q.e.__m, b = q.e.__b, H = b.h, k = 1, bot = H + d, g = -1;   // 部品の行の間は広げない
    if (!M || !M.length) return;
    if (q.g) M.forEach(function (m, i) { if (g < 0 && m.e.matches(GR) && m.u === '*' && below(b, i)) g = i; });   // 下に物がある全幅の記録紙・表
    if (g >= 0 && M.some(function (m, i) { return m.e.matches(GR) && !below(b, i); })) g = -1;
    var y = M.map(function (m, i) { return !i ? 0 : g >= 0 ? b.pos[i][1] + (b.pos[i][1] > b.pos[g][1] ? d : 0) : Math.round(b.pos[i][1] * k); });
    M.forEach(function (m, i) {
      var h = m.h; if (i === g) { h += d; put(m.e, 'height', h + 'px'); } else if (g < 0 && m.e.matches(q.g ? ST : GR) && !below(b, i) && !(m.e.matches('.ma') && document.body.classList.contains('sim-mobile'))) {   // スマホの調節計は伸ばさない(欄の中で高さが違ってしまう)
        h = bot - y[i]; put(m.e, 'height', h + 'px'); }
      at(m, y[i], h); m.e.__h = h;
    });
    var t = (bot + 2 * PAD) + 'px'; put(q.e, 'height', t); put(q.e, 'min-height', t); put(q.e, 'flex', '0 0 ' + t);
  }
  // 「名前|窓」の並びを「銘板の下に窓」にする
  function cells(box) {
    var kids = [].slice.call(box.children), grid = null, lab = null;
    function add(l, d, src) {
      if (!grid) { grid = document.createElement('div'); grid.className = 'vg'; box.insertBefore(grid, src || l); }
      var c = src || document.createElement('div');
      c.className = 'vc'; l.classList.add('pps-npl');
      if (!src) { c.appendChild(l); c.appendChild(d); }
      grid.appendChild(c);
    }
    kids.forEach(function (e) {
      if (e.matches('.kv,.eccsr,.cw') || (e.tagName === 'DIV' && !e.className)) {
        var l = e.querySelector(':scope>:is(.lab,.lbl,.tag)'), d = e.querySelector(':scope>:is(.dig,.dwin,.win)');
        if (l && d && e.children.length === 2) { add(l, d, e); return; }
      }
      if (e.matches('.lab,.lbl')) { lab = e; return; }
      if (e.matches('.dig,.dwin') && lab) { add(lab, e); lab = null; return; }
      grid = lab = null;
    });
    box.classList.add('vbox');
  }
  // 題の横に置いてある窓(運転台数・回転数・流量…)は、ほかの窓と同じ「銘板の下に窓」にして欄の中へ置く。題の銘板が切れないように
  function heads() {
    [].forEach.call(document.querySelectorAll('.pttl,.phead,.secthead,.ptitle'), function (h) {
      var t = h.querySelector(':scope>.nrun,:scope>.dig,:scope>.dwin,:scope>.win'); if (!t || h.closest('.almwrap,.modal,.w7,[role="dialog"]')) return;
      var d = t.matches('.nrun') ? t.querySelector('.dig,.dwin,.win') : t, l = t.matches('.nrun') ? t.querySelector('.lab') : t.previousElementSibling, c = document.createElement('div');
      if (!d) return;
      if (!l || !l.matches('.lab,.tag:not(.y)') || l === h.firstElementChild) l = null;
      var u = d.textContent.replace(/[\d.,\s:-]/g, '');
      if (!l || l.textContent.trim() === '運転') { l = document.createElement('span'); l.className = 'lab'; l.textContent = /台/.test(u) ? '運転台数' : /rpm/.test(u) ? '回転数' : /t\/h/.test(u) ? '流量' : ''; }
      l.className = 'lab pps-npl'; l.removeAttribute('style'); d.classList.remove('hwin2', 'unum'); d.removeAttribute('data-cells');
      c.className = 'vc'; c.appendChild(l); c.appendChild(d); if (t !== d) t.remove(); h.parentNode.insertBefore(c, h.nextSibling);
    });
  }
  window.PPBoard4 = {
    ja: ja,
    init: function (c) {
      if (window.PPGen) PPGen.mount();   // 発電機の計器(js/genpanel.js)
      heads(); C = c; F0 = c.forms[0]; document.documentElement.classList.add('b4page');
      if (c.wrap) {   // 1号機のほか: タブごとの画面(兄弟の箱)を 1 つの #views に入れる
        var a = c.wrap.map(function (i) { return document.getElementById(i); }).filter(Boolean), V = document.createElement('div'); V.id = 'views'; a[0].parentNode.insertBefore(V, a[0]); a.forEach(function (e) { V.appendChild(e); });
      }
      // 記録計のペンの名は画面の中に出る(js/mimic.js)。凡例は、描き始めてから隠れて並びが変わらないように、始めから隠す
      [].forEach.call(document.querySelectorAll('#views .recleg,#views .pp-rleg,#views .tleg'), function (e) { var p = e.closest('.panel,.sect'); if (!e.matches('.tleg') || (p && p.querySelector('.mrec,.tbox') && !p.querySelector('.fcbox,#afdChart,#pfMapChart,#hillChart'))) e.classList.add('lcdleg'); });
      // ボタンの組の中に混じっている「名前+窓」だけの組も、銘板+窓にする
      [].forEach.call(document.querySelectorAll('#views .pps-cells>div:not([class])'), function (e) { var k = e.children; if (k.length === 2 && k[0].matches('.lab,.lbl') && k[1].matches('.dig,.dwin,.win')) { e.className = 'vc'; k[0].classList.add('pps-npl'); } });
      (c.cells || []).forEach(function (q) { [].forEach.call(document.querySelectorAll(q), cells); });
      window.addEventListener('load', mergeTop);
      // 盤の高さを足すのは、字と画面がそろってから(途中の寸法で足すと、盤の下が空く。2026-12-28)
      function ready() { READY = true; KEEP = {}; if (cur) { layout(); window.dispatchEvent(new Event('resize')); } }
      function wait() { if (document.fonts && document.fonts.ready) document.fonts.ready.then(ready); else ready(); }
      if (document.readyState === 'complete') wait(); else window.addEventListener('load', function () { setTimeout(wait, 0); });
    },
    on: function () { return !!C; },
    // 元の画面 v(要素の id)の欄が、今の盤に出ているか(各号機の描く処理が使う)
    seen: function (id) { var e = document.getElementById(id); return !!e && (e.classList.contains('b4on') || (!document.querySelector('#views.b4') && e.style.display !== 'none')); },
    has: function (tab, v) { return !!(C && C.src[tab] && C.src[tab].indexOf(v) >= 0); },
    // 元の画面の名(手順・リンクの ?view=turb など)から、今のタブの名へ
    tabFor: function (v) {
      if (!C || C.src[v]) return v;
      if (C.moved && C.moved[v]) return C.moved[v];
      for (var t in C.src) if (t !== 'main' && C.src[t].indexOf(v) >= 0) return t;
      return C.src.main && C.src.main.indexOf(v) >= 0 ? 'main' : v;
    },
    show: function (tab) { cur = tab = C.moved && C.moved[tab] || tab; again = 0; if (!recall()) layout(); },
    // 画面の縦横比に一番大きく収まる盤の形を選び、盤の大きさを返す。top = 盤の上の帯の高さ
    size: function (ratio, top) {
      var best = null;
      C.forms.forEach(function (f, i) {
        if (window.PPBoard4.form && f.n !== window.PPBoard4.form && 'i' + i !== window.PPBoard4.form) return;   // 調べる道具用: 形を決めて見る
        var col = Object.keys(f).reduce(function (m, t) { return Math.max(m, f[t].length || 0); }, 0);   // 列の一番多いタブに合わせる(主操作盤だけで決めると、列の多いタブで部品が入りきらない)
        var w = Math.max(f.n * 24.5 + 9 * col + 8, (f.h + 16 + top) * ratio);
        if (!best || w < best.w) best = { w: w, f: f };
      });
      F0 = best.f; F0.__h = best.w / ratio - 16 - top;   // 幅で盤の大きさが決まった時の、実際の高さ(足す時はここから足す)
      return { w: Math.round(best.w), h: Math.round(best.w / ratio) };
    },
    cur: function () { return cur; },
    fit: function () { again = 0; if (cur) layout(); },
    // 調べる道具: 欄ごとに、升の数を変えた時の高さを出す(割り付けを決める時に使う)
    probe: function (tab, us) {
      restore(); PT = 24.5; var R = {}; C.src[tab].forEach(function (v) { root(v).classList.toggle('b4on', true); }); C.src[tab].forEach(function (v) { [].forEach.call(root(v).querySelectorAll(PAN), function (p) {
        if (p.matches(BOX)) { var kb = tagOf(p) || 'AZ', w0 = p.style.cssText; put(p, 'width', 'max-content'); var bw = Math.ceil((p.offsetWidth + G - 2 * PAD) / 24.5), bh = p.offsetHeight; p.style.cssText = w0; R[kb] = {}; us.forEach(function (U) { R[kb][U] = [U < bw ? 9999 : bh, 100, U, 0]; }); return; }
        if (p.querySelector('.almwrap,.anng,#tilesC')) return; var k = tagOf(p); if (!k || R[k]) return; own(p); p.classList.toggle('b4p', true); put(p, 'display', 'grid'); R[k] = {};
        us.forEach(function (U) { var s0 = set.length; put(p, 'width', (U * 24.5 - G + 2 * PAD) + 'px'); put(p, 'flex', 'none'); var h = pack(p, U, !!p.querySelector(GR)), b = p.__b, a = p.__m.reduce(function (s, m, i) { return s + Math.min(m.nw * 1.35 || 1e9, b.w[i] + G) * m.h; }, 0); var ov = [].filter.call(p.querySelectorAll('.mp,.t,.nm,.lb,.pps-npl,.tagplate~.lab,.lh,.anng>span,.atile,.tile,.tleg .lab,.rleg'), function (e) { if (!e.offsetWidth || !e.textContent.trim()) return false; var g = document.createRange(); g.selectNodeContents(e); var t = g.getBoundingClientRect(), r = e.getBoundingClientRect(), z = r.width / e.offsetWidth; return t.width > r.width + 1.5 * z || t.height > r.height + 3 * z; }).length; var pb = p.getBoundingClientRect(); [].forEach.call(p.querySelectorAll('button,td,th,.dig,.dwin,.strip,.vc,.lab,.pttl *'), function (e) { if (!e.offsetWidth || !e.checkVisibility() || e.closest('svg')) return; var r = e.getBoundingClientRect(); if (r.right > pb.right + 3 || (e.children.length === 0 && e.closest('.pttl') && e.scrollWidth > e.clientWidth + 3 && e.clientWidth)) ov += 50; });
          R[k][U] = [h, Math.round(100 * a / (b.W * b.h)), U, ov]; for (var i = set.length; i > s0; i--) { var q = set.pop(); q[0].style.cssText = q[1]; } });
      }); }); return R;
    }
  };
  // 開いた時の最初の画面。号機の側がまだタブを選んでいなければ、主操作盤を並べる(これが無いと、タブを押すまで元の並びのまま)
  window.addEventListener('load', function () {
    if (!C || cur) return;
    window.PPBoard4.show('main');
    var v = document.querySelector(C.views);
    if (window.PPEdgeMeter) PPEdgeMeter.scan(v);
    if (window.PPDial && PPDial.snap) PPDial.snap(v);
    if (window.PPBezel) PPBezel.run();
  });
})();
