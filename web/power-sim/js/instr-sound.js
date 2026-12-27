/* 中性子の計数音(原子力 7 基。2026-12-23)。警報とは別に、制御室の計器が出す音。計算で作った音で、ほかの音(押ボタン・警報・注意ビープ・弁の「ピッ」)とも音色を変える。
 * 起動用の中性子検出器のパルスを数え、決めた数(分周 1〜10⁴)ごとに短い「ピッ」を 1 回。澄んだ電子音。
 *    パルスはばらばらに来るので、間隔は「分周の数だけパルスがたまるまでの時間」(ガンマ分布)。計数率が上がると速くなる。
 *    根拠: NRC 教材 ML11223A263 の 9.1.3.4 Audio Count Rate(PWR)。検出器の高圧を切る・検出器を引き抜くと鳴らない。
 *    範囲の上限を超えても、検出器が生きている間は鳴り続ける(上限の速さで頭打ち。2026-12-27 ユーザーの指摘「けたたましくなっていたのに、ピって音がやんだ」)。止めるのは運転員(「検出器」を切)。
 *    範囲を超えた出力から始めた時は、はじめから切。
 *    核計装のタブの「計数音」の枠の「検出器」で聞くチャンネル(切もある)、「分周」で間引きを選ぶ。
 * 模擬の時刻が進んでいない間(一時停止)は、鳴らさない。継電器の「カチッ」は押ボタンの音と聞き分けられないので入れない。記録計の打点と記録プリンタの音は廃止(2026-12-23 ユーザーの指示)。
 * 読む順: 号機の画面と js/sound.js の後、js/ctl-plants.js の前(切替スイッチにするボタンを先に作る)。 */
(function () {
  'use strict';
  var S = window.PPSSound; if (!S || !S.bus) return;
  var m = /\/(pwr|bwr|steam|gtcc|hydro|bn800|candu6|vver1200|gthtr300)\//.exec(location.pathname), PLANT = m ? m[1] : 'rbmk';

  /* ---------- 計数率(チャンネルごと。鳴らない時は 0) ---------- */
  function byPower(scale, max, g2) {   // 4〜7号機: 盤の「計数」の窓と同じ式。窓が ------ になる所からは、上限の計数率のまま
    return function (st) { var n = Math.min(st.powerFrac, max); return n > 0 ? [n * scale, n * scale * g2, st.powerFrac >= max] : [0, 0]; };
  }
  var CNT = {
    rbmk: { tag: '11-24', ch: ['A', 'B'], cps: function (st) {
      var c = st.nuclear && st.nuclear.nis && st.nuclear.nis.channels || [];
      var s = c.filter(function (x) { return x.range === 'SR'; }), r = s.map(function (x) { return x.fail ? 0 : x.n * 1e8; }); r.push(s.some(function (x) { return x.ovr; })); return r;
    } },
    pwr: { tag: '11-24', ch: ['N-31', 'N-32'], cps: function () { var b = window.__pwrBop; return b ? b.nis.sr.map(function (c) { return c.hv ? c.sig * 1e8 : 0; }) : []; } },
    bwr: { tag: '11-26', ch: ['A', 'B', 'C', 'D'], cps: function () { var b = window.__bwrBop; return b ? b.nis.srm.map(function (c) { return b.nis.srmInserted ? c.cps : 0; }) : []; } },
    bn800: { ch: ['1', '2'], cps: byPower(1e9, 1e-4, 0.912), tag: '13-04' },
    candu6: { ch: ['1', '2'], cps: byPower(1e6, 1e-3, 0.933), tag: '12-14' },
    vver1200: { ch: ['1', '2'], cps: byPower(1e11, 1e-5, 0.933), tag: '13-38' },
    gthtr300: { ch: ['1', '2'], cps: byPower(1e9, 1e-3, 0.933), tag: '13-38' }
  }[PLANT];
  var DIV = [1, 10, 100, 1000, 10000], DIVT = ['1', '10', '10²', '10³', '10⁴'];
  var ch = 0, div = 1;   // ch: -1 = 切
  // 次の 1 回までにたまるパルスの数の揺らぎ(平均 k のガンマ分布)
  function gamma(k) {
    var i, x = 0;
    if (k <= 10) { for (i = 0; i < k; i++) x -= Math.log(1 - Math.random()); return x; }
    return Math.max(k * 0.05, k + Math.sqrt(k) * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()));
  }
  var need = gamma(DIV[div]), MIN = 0.06;   // MIN: これより詰まると音が重なるので、間引かれる

  /* ---------- 盤の切替スイッチ ---------- */
  var mark = function () {};
  function build() {
    if (!CNT) return;
    var cells = '<div><span class="lab">検出器</span><span class="brow">' + ['切'].concat(CNT.ch).map(function (t, i) { return '<button type="button" data-cntch="' + (i - 1) + '">' + t + '</button>'; }).join('') + '</span></div>' +
      '<div><span class="lab">分周</span><span class="brow">' + DIVT.map(function (t, i) { return '<button type="button" data-cntdiv="' + i + '">' + t + '</button>'; }).join('') + '</span></div>';
    var html = '<div class="panel fix cntpan"><div class="pttl"><span class="mp">計数音</span> <span class="tagplate">' + CNT.tag + '</span></div><div class="pps-cells">' + cells + '</div></div>';
    if (PLANT === 'rbmk' || PLANT === 'pwr' || PLANT === 'bwr') {   // 1〜3号機: 左下。2・3号機は全幅の記録計の左の 1 列を空けて置く
      var pk = document.querySelector('#view-nis .pkc'), g = pk || document.querySelector('#view-nis .g3n'); if (!g) return;
      var br = PLANT === 'bwr' && pk && [].filter.call(document.querySelectorAll('#view-nis .tagplate'), function (e) { return e.textContent.trim() === '11-51'; })[0], at = br && br.closest('.panel');   // 3号機: モードスイッチの右(切替スイッチを縦に並べる)
      if (at) at.insertAdjacentHTML('afterend', html); else g.insertAdjacentHTML('beforeend', html);
      var me = at ? at.nextElementSibling : g.lastElementChild;
      if (pk) me.classList.add('v-nis');   // 欄を積む画面(css/pack.css)は、左の列の一番下に足すだけ
      else if (PLANT === 'rbmk') me.querySelector('.pps-cells').appendChild(document.querySelector('[data-act="ctime-1"]').closest('.brow').parentNode);   // 計数時間の切替も同じ欄に
      else { var rc = me.previousElementSibling; rc.style.gridColumn = '2/-1'; rc.style.gridRow = '3'; me.style.cssText = 'grid-area:3/1'; }
    } else {   // 4〜7号機: この枠の下(4号機は左の列に空きが無いので、まん中の列)
      var after = { bn800: '13-48', candu6: '13-71', vver1200: '13-82', gthtr300: '13-82' }[PLANT];
      var el = [].filter.call(document.querySelectorAll('.tagplate'), function (e) { return e.textContent.trim() === after; })[0], p = el && el.closest('.panel');
      var row = p && PLANT === 'bn800' && p.parentNode.querySelector('.cntrow');   // 4号機は「起動 保持点」の左に並べる
      if (row) { row.insertAdjacentHTML('afterbegin', html); row.firstChild.style.flex = 'none'; } else if (p) p.insertAdjacentHTML('afterend', html);
    }
    mark = function () {
      [].forEach.call(document.querySelectorAll('[data-cntch]'), function (e) { e.classList.toggle('on', +e.dataset.cntch === ch); });
      [].forEach.call(document.querySelectorAll('[data-cntdiv]'), function (e) { e.classList.toggle('on', +e.dataset.cntdiv === div); });
    };
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-cntch],[data-cntdiv]'); if (!t) return;
      if (t.dataset.cntch != null) ch = +t.dataset.cntch; else div = +t.dataset.cntdiv;
      need = gamma(DIV[div]); mark();
    });
    mark();
  }

  /* ---------- 音(計算で作る) ---------- */
  function env(c, g, at, a, hold, rel) { g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(a, at + 0.004); g.gain.setValueAtTime(a, at + hold); g.gain.linearRampToValueAtTime(0, at + hold + rel); }
  function beep(c, out, at) {
    var o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = 1720;   // 警報・注意ビープ(500〜1400 Hz)と弁の「ピッ」(2350 Hz)の間の、空いている高さ
   
    env(c, g, at, 0.075, 0.035, 0.012); o.connect(g); g.connect(out); o.start(at); o.stop(at + 0.06);
  }

  /* ---------- 進める ---------- */
  var lastSim = null, moved = 0, upTo = 0, nextBeep = 0;
  function tick() {
    var a = S.bus(), st = null, now = performance.now();
    try { st = S.simState(); } catch (e) {}
    if (st && st.t !== lastSim) {
      if (CNT && ch >= 0 && (lastSim === null || st.t < lastSim) && CNT.cps(st)[CNT.ch.length] === true) { ch = -1; mark(); }   // 範囲を超えた出力から始めた
      lastSim = st.t; moved = now;
    }
    if (!a || !st || now - moved > 700) { upTo = 0; return; }
    var c = a.ctx, t0 = c.currentTime, end = t0 + (document.hidden ? 1.4 : 0.4);   // ほかのタブを見ている間は、ブラウザが 1 秒ごとにしか動かさない
    if (upTo < t0 + 0.03) { upTo = t0 + 0.03; }   // 画面が重くて遅れた時も、必ず少し先から鳴らす(もう過ぎた時刻で始めるとプツッと鳴る)
    if (CNT && ch >= 0) {
      var r = CNT.cps(st)[ch] || 0, at = upTo;
      while (r > 0) {
        var w = need / r; if (at + w > end) { need -= (end - at) * r; break; }
        at += w; need = gamma(DIV[div]);
        if (at >= nextBeep) { beep(c, a.out, at); S.log({ ev: 'count', at: at }); nextBeep = at + MIN; }
        if (r / DIV[div] > 400) { need = gamma(DIV[div]); at += MIN; }   // 分周が小さすぎて続けて鳴る時に、計算だけが増えないように
      }
    }
    upTo = end;
  }
  build();
  setInterval(tick, 100);
})();
