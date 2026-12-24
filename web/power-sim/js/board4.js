/* 盤を「幅の狭い面を 4 面並べる」形に組む(全号機共通。2026-12-24)。
 * 実物の制御盤(チェルノブイリ 1・3号機、バラコボ、ツヴェンテンドルフの写真)は、幅のそろった狭い面が何面も並び、1 視野に載る計器が多い。
 * 前の盤は 3 列を画面の幅いっぱいに引き伸ばしていたので、横長の画面で欄の中が空いていた。
 *
 * 欄(.panel)は動かさない: 元の画面(#view-xxx)の中に置いたまま、画面と列の箱を display:contents にして、
 * #views を縦に流して折り返す箱にし、order で面と順を決める。だから号機の CSS・担当の判定(js/mp-plant.js)・押した時の処理はそのまま使える。
 *
 * PPBoard4.init({ views:'#views', id:画面の名→要素の id, tabs:{ タブ:{ src:[元の画面], w4:[面,面,面,面], w3:[面,面,面] } } })
 *   面 = [欄の番号, …](上から順)。番号の後ろに + を付けた欄が余った高さを受け持つ(記録計・図)。{w:2,p:[…]} は 2 面ぶんの幅。
 *   {f:1.2,p:[…]} は幅の割合(中の部品の幅が決まっている面)。'@css' は番号でなく CSS で選ぶ物(主操作盤の列など)。
 * cells:[CSS,…] に書いた「名前|窓」の並びは、起動の時に「銘板の下に窓」のます(.vc)の格子(.vg)に組み替える
 *   (実物の計器の束と同じ、縦横にそろった格子。名前と窓が離れない・横に 3 つ並ぶので欄の右が空かない)。
 * w4=横長の画面、w3=縦横比が 1.5 より小さい画面。js/viewport.js が盤の大きさを決めて PPBoard4.fit(面の数) を呼ぶ。スマホは縦に積む。 */
(function () {
  'use strict';
  var C = null, cur = '', n = 4, set = [], els = {};
  function tagOf(p) { var t = p.querySelector('.tagplate'); return t ? t.textContent.trim() : ''; }
  function put(e, k, v) { e.style.setProperty(k, v, 'important'); }
  function root(v) { return document.getElementById(C.id(v)); }
  function find(tab, key) {
    if (key.charAt(0) === '@') return document.querySelector(key.slice(1));
    var k = tab + '|' + key;
    if (!els[k]) C.tabs[tab].src.some(function (v) {
      var r = root(v);
      return r && [].some.call(r.querySelectorAll('.panel'), function (p) { if (tagOf(p) !== key) return false; els[k] = p; return true; });
    });
    if (!els[k]) console.error('board4: 欄が無い ' + tab + ' ' + key);
    return els[k];
  }
  // 元の style を覚えてから書き換える。次に並べ直す時は覚えた物に戻す
  function own(e) { set.push([e, e.style.cssText]); return e; }
  function restore() {
    set.forEach(function (q) { q[0].style.cssText = q[1]; q[0].classList.toggle('b4p', false); q[0].classList.toggle('b4w', false); q[0].classList.toggle('b4n', false); });
    set = [];
    [].forEach.call(document.querySelectorAll('.b4on'), function (v) { v.classList.toggle('b4on', false); });
  }
  // 面の境目(幅 0・高さいっぱいの箱)。4 面なら 3 本を使い回す
  function breaks(V) {
    var b = V.querySelectorAll(':scope>.b4br');
    for (var i = b.length; i < 3; i++) { var x = document.createElement('i'); x.className = 'b4br'; V.appendChild(x); }
    return V.querySelectorAll(':scope>.b4br');
  }
  function trend(key) { return key.charAt(0) === '@' && !!document.querySelector(key.slice(1) + ' .trend'); }   // 記録計のある列は、余った高さを記録計が受け持つ
  function layout() {
    var V = document.querySelector(C.views), T = C.tabs[cur], mob = document.body.classList.contains('sim-mobile');
    restore(); V.classList.toggle('b4', !!T);
    if (!T) return;
    var L = n === 3 && T.w3 ? T.w3 : T.w4, o = 1, used = [], br = breaks(V);
    var N = L.reduce(function (a, c) { return a + (c.w || c.f || 1); }, 0);
    [].forEach.call(br, function (b) { b.style.display = 'none'; });
    T.src.forEach(function (v) { var r = root(v); if (r) r.classList.toggle('b4on', true); });
    L.forEach(function (c, i) {
      var ps = c.p || c, w = c.w || c.f || 1, grow = ps.some(function (q) { return /\+$/.test(q) || q.charAt(0) === '@'; });
      if (i && !mob) { br[i - 1].style.display = ''; br[i - 1].style.order = o++; }
      ps.forEach(function (key) {
        var g = /\+$/.test(key), e = find(cur, key.replace(/\+$/, ''));
        if (!e) return;
        used.push(own(e)); e.classList.toggle('b4p', true); e.classList.toggle('b4w', w / N * n > 1.4); e.classList.toggle('b4n', w / N * n < 1);
        put(e, 'order', o++);
        if (mob) return;
        e.style.setProperty('--vn', Math.max(2, Math.floor(((V.clientWidth - 16 - (L.length - 1) * 6) * w / N - 16) / 92)));   // 1 ます 92px 以上
        put(e, 'width', 'calc((100% - ' + (L.length - 1) * 6 + 'px)*' + w / N + ')');
        put(e, 'height', 'auto');
        put(e, 'margin', '0 ' + (i < L.length - 1 ? 6 : 0) + 'px 0 0');
        put(e, 'flex', key.charAt(0) === '@' ? (ps.length > 1 && !trend(key) ? '1 0 auto' : '1 1 0') : g ? '1 1 0' : grow ? '0 0 auto' : '1 0 auto');
      });
    });
    // このタブの表に無い欄は出さない(ほかのタブに置いた欄)
    T.src.forEach(function (v) {
      var r = root(v);
      if (r) [].forEach.call(r.querySelectorAll('.panel'), function (p) {
        if (!used.some(function (u) { return u === p || u.contains(p); })) put(own(p), 'display', 'none');
      });
    });
  }
  // 「名前|窓」の並びを「銘板の下に窓」のますの格子にする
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
      if (e.matches('.kv,.eccsr')) {
        var l = e.querySelector(':scope>.lab'), d = e.querySelector(':scope>.dig');
        if (l && d && e.children.length === 2) { add(l, d, e); return; }
      }
      if (e.classList.contains('lab')) { lab = e; return; }
      if (e.classList.contains('dig') && lab) { add(lab, e); lab = null; return; }
      grid = lab = null;
    });
    box.classList.add('vbox');
  }
  window.PPBoard4 = {
    init: function (c) {
      C = c; document.documentElement.classList.add('b4page');
      (c.cells || []).forEach(function (q) { [].forEach.call(document.querySelectorAll(q), cells); });
    },
    on: function () { return !!C; },
    has: function (tab, v) { return !!(C && C.tabs[tab] && C.tabs[tab].src.indexOf(v) >= 0); },
    // 元の画面の名(手順・リンクの ?view=turb など)から、今のタブの名へ
    tabFor: function (v) {
      if (!C || C.tabs[v]) return v;
      for (var t in C.tabs) if (t !== 'main' && C.tabs[t].src.indexOf(v) >= 0) return t;
      return v;
    },
    show: function (tab) { cur = tab; layout(); },
    // 面の数と、盤が基準(800)より高い分。高い分は、まず行の間(6〜14px)に少しずつ配る
    fit: function (k, more) {
      n = k; document.querySelector(C.views).style.setProperty('--g', Math.min(14, 6 + (more || 0) / 20) + 'px');
      if (cur) layout();
    }
  };
})();
