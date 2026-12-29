/* 盤の書き直しを減らす部品(軽量化。2026-12-24)。
 * 4〜7号機の画面は、値が変わらない窓・ランプも毎フレーム書き直していた。書くたびに 7 セグの絵の作り直し・画面の配置の計算・
 * 言葉の置き換えが動き、これだけで CPU をほぼ使い切っていた。ここでは、前に書いた物と同じなら何もしない。
 *   T(要素, 文字) … textContent   H(要素, HTML) … innerHTML   C(要素, class) … className   F(桁) … 桁区切りの数字の書式(使い回す)
 * T・H は「前に書いた元の文字」と比べる(窓の中身は js/seg.js が 7 セグの絵に、js/i18n-page.js が訳に置き換えるので、今の中身とは比べられない)。
 * 同じ要素を、この部品とほかの書き方の両方で書かない。
 *   S(要素, 項目, 値) … style。針・棒の位置は 0.1% まで(P)にして、動いた時だけ書く
 *   due(時刻) … 盤への書き写しを 1 秒に約 30 回までにする(計算は毎フレーム進める。144Hz の画面でも同じ)
 *   seen(要素) … 画面に出ているか(幅があるか)。大きさが変わった時に知らせてもらい、毎フレーム測らない(測ると配置の計算が走る)
 *   rows(配列, 関数) … 記録を書き直した物を使い回す(毎回作ると、same が「変わった」と見て描き直してしまう)
 *   same(canvas, 鍵の配列) … 記録計用。前に描いた時と鍵が全部同じなら true(描き直さなくてよい)。字の形が読み込まれた時は false に戻す */
(function () {
  'use strict';
  var nf = {}, epoch = 0, lang = 0;   // lang: 言葉を替えた回数。替えた後は、同じ字でも 1 回書き直す(値の変わらない窓が前の言葉のまま残らないように)
  new MutationObserver(function () { lang++; }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang', 'data-plang'] });
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', function () { epoch++; });
  /* 盤に部品が足された時の見回り(目盛りを描く・針を動かす・幅を測るなど)を間引く。
   * 前は、数字の窓の書き換えだけでも(毎秒何十回も)盤全体を探し直していた。見つけたい部品が足された時は今までどおり ms 後に、
   * それ以外の変化(文字・7 セグの絵)だけの時は 1 秒後にまとめて見回る。 */
  function watch(sel, ms, run) {
    var t = 0, due = 0;
    function plan(w) {
      var at = performance.now() + w; if (t && due <= at) return;
      clearTimeout(t); due = at; t = setTimeout(function () { t = 0; run(); }, w);
    }
    new MutationObserver(function (L) {
      for (var i = 0; i < L.length; i++) {
        var tc = L[i].target.classList; if (tc && tc.contains('bz')) continue;   // 数字の窓(js/bezel.js)の中身の書き換え
        for (var a = L[i].addedNodes, j = 0; j < a.length; j++) {
          var n = a[j], c = n.nodeType === 1 ? n.getAttribute('class') : '';
          if (n.nodeType !== 1 || c === 'seg7' || c === 'seg7sr' || c === 'seg7layer') continue;
          if (n.matches(sel) || (n.firstElementChild && n.querySelector(sel))) { plan(ms); return; }
        }
      }
      plan(1000);
    }).observe(document.body, { childList: true, subtree: true });
  }
  var last = -1e9, memo = new WeakMap(), vis = new WeakMap();
  var ro = window.ResizeObserver ? new ResizeObserver(function (L) { L.forEach(function (e) { vis.set(e.target, e.target.getClientRects().length > 0); }); }) : null;
  /* 警報窓の確認(全号機。2026-12-28 ユーザーの指摘「警報音が不自然に消えることがある」「警報窓光ってても無音なことがある」)。
   * 新しく出た警報は、確認するまで点滅し続け、鳴り続ける。出た後すぐ元へ戻った警報も、確認するまで窓と音を残す(実物の警報盤と同じ。前は元へ戻ると音ごと消えた)。
   * 確認した後に別の警報が出た時は、新しい窓だけが点滅する。
   *   step(名, 段(0=無し・1・2…), 静か) … 毎コマ呼ぶ。静か=初めから出ている警報(点灯だけ)。返す値は窓に出す段   blink(名) … 点滅するか
   *   fresh() … 前に聞いてから新しい警報が出たか   ack() … 全部確認   pack / load … マルチの参加者へ配る */
  var latches = {}, remote = false;   // remote = マルチの参加者。未確認かどうかはホストから届いた物だけに従う(自分で数えると、ホストが確認済みの警報が、入った時に一瞬また点滅して鳴った)
  function latch(name) {
    var un = {}, prev = {}, nw = false;
    return latches[name] = {
      step: function (id, lv, quiet) {
        lv = +lv || 0; var p = prev[id] || 0; prev[id] = lv;
        if (lv > p) { if (remote) { } else if (quiet) delete un[id]; else { un[id] = lv; nw = true; } } else if (lv && un[id]) un[id] = lv;
        return lv || un[id] || 0;
      },
      blink: function (id) { return !!un[id]; }, list: function () { return un; }, any: function () { return Object.keys(un).length > 0; },
      fresh: function () { var f = nw; nw = false; return f; },
      ack: function (id) { if (id == null) un = {}; else delete un[id]; }, reset: function () { un = {}; prev = {}; nw = false; },
      pack: function () { return un; }, ids: function () { return Object.keys(prev); },
      load: function (o) { var was = un; un = {}; if (o && typeof o === 'object') Object.keys(o).slice(0, 80).forEach(function (k) { if (+o[k] > 0) { un[k] = +o[k]; if (!was[k]) nw = true; } }); },
      snap: function () { return { un: Object.assign({}, un), prev: Object.assign({}, prev) }; },
      restore: function (s) {
        un = {}; prev = {}; nw = false;
        if (s && typeof s === 'object') {
          var u = s.un || {}, p = s.prev || {};
          Object.keys(u).slice(0, 80).forEach(function (k) { if (+u[k] > 0) { un[k] = +u[k]; nw = true; } });
          Object.keys(p).slice(0, 80).forEach(function (k) { if (+p[k] > 0) prev[k] = +p[k]; });
        }
      }
    };
  }
  window.PPPut = {
    latch: latch,
    latches: latches,
    packUn: function () { var o = {}; Object.keys(latches).forEach(function (k) { o[k] = latches[k].pack(); }); return o; },
    remoteUn: function (on) { remote = !!on; },
    loadUn: function (o) { if (o && typeof o === 'object') Object.keys(latches).forEach(function (k) { if (o[k]) latches[k].load(o[k]); }); },
    packSnap: function () { var o = {}; Object.keys(latches).forEach(function (k) { o[k] = latches[k].snap(); }); return o; },
    loadSnap: function (o) { Object.keys(latches).forEach(function (k) { latches[k].restore(o && o[k]); }); },
    S: function (el, k, v) { var o = el._ppS || (el._ppS = {}); if (o[k] !== v) { o[k] = v; el.style[k] = v; } },
    P: function (v) { return Math.round(v * 10) / 10 + '%'; },
    due: function (now) { if (now >= last && now - last < 30) return false; last = now; return true; },
    seen: function (el) {
      var v = vis.get(el); if (v != null) return v;
      v = el.getClientRects().length > 0; if (ro) { vis.set(el, v); ro.observe(el); } return v;
    },
    rows: function (a, f) { return a.map(function (r) { var o = memo.get(r); if (!o) memo.set(r, o = f(r)); return o; }); },
    // 操作が効かなかった時: 盤に文は出さず、理由を運転の記録に残して注意音だけ鳴らす(実物の盤にない浮き出しの文は使わない。2026-12-24)
    blocked: function (bop, msg) {
      try {
        if (bop && typeof bop._msg === 'function') bop._msg(msg);
        else if (bop) { var m = bop.msgs || (bop.maint && bop.maint.msgs), t = bop.sim ? bop.sim.t : bop.t || 0; if (m) m.push({ t: t, text: msg, msg: msg }); }
      } catch (e) {}
      if (window.RbmkSound && RbmkSound.caution) RbmkSound.caution();
    },
    // 4〜7号機: 押した操作が計算の側で断られた時 (事象記録に理由 XX_BLOCK が付く時) に、1〜3・8〜10号機と同じ注意音を鳴らす (2026-12-25)
    blockSound: function (getSim) {
      var last = null, seen = function () { var s = getSim && getSim(), e = s && s.events; return e && e.length ? e[e.length - 1] : null; };
      var on = function () { last = seen(); }, chk = function () {
        setTimeout(function () {
          var s = getSim && getSim(), e = (s && s.events) || [], i = e.length - 1;
          for (; i >= 0 && e[i] !== last && i > e.length - 6; i--) if (/_BLOCK$/.test(e[i].code)) { last = seen(); if (window.RbmkSound && RbmkSound.caution) RbmkSound.caution(); return; }
        }, 0);
      };
      document.addEventListener('pointerdown', function () { on(); chk(); }, true);
      document.addEventListener('click', chk, true);
    },
    watch: watch,
    T: function (el, s) { s = String(s); if (el._ppT !== s || el._ppL !== lang) { el._ppT = s; el._ppL = lang; el.textContent = s; } },
    H: function (el, s) { if (el._ppH !== s || el._ppL !== lang) { el._ppH = s; el._ppL = lang; el.innerHTML = s; } },
    /* 表(4 ループ個別監視など): rows = [[欄, …], …]。欄は文字か [値, 小数の桁]。cls = 列ごとの class
     * 計算機の表示と同じで 1 秒ごとに書く。毎コマ書くと、値が丸めの境目にある時に下の桁が細かく往復する(2026-12-26 ユーザーの指摘「この計器が荒ぶる」)。
     * 数字は、出ている値から 0.8 目より離れた時だけ替える(境目で往復しない) */
    tbl: function (tb, cls, rows) {
      var now = performance.now(); if (tb._ppAt && now - tb._ppAt < 1000 && tb._ppL === lang) return;
      var L = tb._ppL !== lang; tb._ppAt = now; tb._ppL = lang;
      while (tb.rows.length < rows.length) { var tr = tb.insertRow(); cls.forEach(function (c) { var td = tr.insertCell(); if (c) td.className = c; }); }
      rows.forEach(function (r, i) {
        r.forEach(function (v, j) {
          var td = tb.rows[i].cells[j], t = v;
          if (typeof v === 'object') {
            if (td._ppV != null && Math.abs(v[0] - td._ppV) < 0.8 * Math.pow(10, -v[1])) t = td._ppT;
            else { var n = isFinite(v[0]) ? +(+v[0]).toFixed(v[1]) + 0 : null; t = n === null ? '---' : window.PPPut.F(v[1]).format(n); td._ppV = n; }
          } else td._ppV = null;
          if (td._ppT !== t || L) { td._ppT = t; td.textContent = t; }
        });
      });
    },
    C: function (el, s) { if (el.className !== s) el.className = s; },
    F: function (d) { return nf[d] || (nf[d] = new Intl.NumberFormat('ja-JP', { minimumFractionDigits: d, maximumFractionDigits: d })); },
    same: function (cv, key) {
      key.push(cv.width, cv.height, epoch);
      var o = cv._ppK, i = 0;
      if (o && o.length === key.length) { while (i < key.length && o[i] === key[i]) i++; if (i === key.length) return true; }
      cv._ppK = key; return false;
    },
    // 記録計(drawTrend)用: 記録(hist)・ペン・言葉が前に描いた時と同じか。ペンは名前・色・範囲・単位と、最初と最後の値で見分ける
    sameTrend: function (cv, hist, series) {
      var h = document.documentElement, a = hist[0], z = hist[hist.length - 1], k = [hist.length, a, z, h.lang, h.getAttribute('data-plang')];
      series.forEach(function (s) { k.push(s.k, s.label, s.color, s.lo, s.hi, s.max, s.unit, s.dec, z ? '' + s.get(z) : '', a ? '' + s.get(a) : ''); });
      return this.same(cv, k);
    }
  };
  // 自動記録の選択: 開く一覧は使わず、窓に出ている時点を「選択」を押すたびに次へ送る(スマホは今までの一覧のまま)
  function rew() {
    var s = document.getElementById('rewSel'); if (!s || document.body.classList.contains('sim-mobile')) return;
    var w = document.createElement('span'), b = document.createElement('button');
    w.className = 'rewwin'; b.type = 'button'; b.className = 'nosq'; b.id = 'rewNext'; b.textContent = '選択';
    s.classList.add('rewhid'); s.parentNode.insertBefore(w, s); s.parentNode.insertBefore(b, s);
    function show() { var o = s.options[s.selectedIndex]; w.textContent = o ? o.textContent : ''; }
    b.addEventListener('click', function () { var n = s.options.length; if (n) s.selectedIndex = (s.selectedIndex + 1) % n; show(); });
    new MutationObserver(show).observe(s, { childList: true, subtree: true, characterData: true }); show();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', rew); else rew();
})();
