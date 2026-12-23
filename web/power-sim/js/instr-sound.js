/* 計器の音(全10基。2026-12-23)。警報とは別に、制御室の計器が出す音。どれも計算で作った音で、互いにも、ほかの音(押ボタン・警報・注意ビープ・弁の「ピッ」)とも音色を変える。
 * 1) 計数音(原子力 7 基): 起動用の中性子検出器のパルスを数え、決めた数(分周 1〜10⁴)ごとに短い「ピッ」を 1 回。澄んだ電子音。
 *    パルスはばらばらに来るので、間隔は「分周の数だけパルスがたまるまでの時間」(ガンマ分布)。計数率が上がると速くなる。
 *    根拠: NRC 教材 ML11223A263 の 9.1.3.4 Audio Count Rate(PWR)。検出器の高圧を切る・検出器を引き抜く・範囲を超えると鳴らない。
 *    核計装のタブの「計数音」の枠の「検出器」で聞くチャンネル(切もある)、「分周」で間引きを選ぶ。
 * 2) 記録計の打点(全基): 多点の記録計が紙に点を打つ、低く鈍い「コト」。5 秒ごと(6 点で 30 秒)の一定の間隔。
 * 3) 記録プリンタ(全基): 警報・遮断器・機器の起動停止を 1 行ずつ印字する、ざらついた「ジジジッ」。出来事があった時だけ(js/sound.js の event)。
 * 模擬の時刻が進んでいない間(一時停止)は、どれも鳴らさない。継電器の「カチッ」は押ボタンの音と聞き分けられないので入れない。
 * 読む順: 号機の画面と js/sound.js の後、js/ctl-plants.js の前(切替スイッチにするボタンを先に作る)。 */
(function () {
  'use strict';
  var S = window.PPSSound; if (!S || !S.bus) return;
  var m = /\/(pwr|bwr|steam|gtcc|hydro|bn800|candu6|vver1200|gthtr300)\//.exec(location.pathname), PLANT = m ? m[1] : 'rbmk';

  /* ---------- 計数率(チャンネルごと。鳴らない時は 0) ---------- */
  function byPower(scale, max, g2) {   // 4〜7号機: 盤の「計数」の窓と同じ式。窓が ------ になる所からは鳴らない
    return function (st) { var n = st.powerFrac; return n > 0 && n < max ? [n * scale, n * scale * g2] : [0, 0]; };
  }
  var CNT = {
    rbmk: { tag: '11-24', ch: ['A', 'B'], cps: function (st) {
      var c = st.nuclear && st.nuclear.nis && st.nuclear.nis.channels || [];
      return c.filter(function (x) { return x.range === 'SR'; }).map(function (x) { return x.fail || x.ovr ? 0 : x.n * 1e8; });
    } },
    pwr: { tag: '11-24', ch: ['N-31', 'N-32'], cps: function () { var b = window.__pwrBop; return b ? b.nis.sr.map(function (c) { return c.hv ? c.sig * 1e8 : 0; }) : []; } },
    bwr: { tag: '11-26', ch: ['A', 'B', 'C', 'D'], cps: function () { var b = window.__bwrBop; return b ? b.nis.srm.map(function (c) { return b.nis.srmInserted && c.cps < 1e6 ? c.cps : 0; }) : []; } },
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
  function build() {
    if (!CNT) return;
    var cells = '<div><span class="lab">検出器</span><span class="brow">' + ['切'].concat(CNT.ch).map(function (t, i) { return '<button type="button" data-cntch="' + (i - 1) + '">' + t + '</button>'; }).join('') + '</span></div>' +
      '<div><span class="lab">分周</span><span class="brow">' + DIVT.map(function (t, i) { return '<button type="button" data-cntdiv="' + i + '">' + t + '</button>'; }).join('') + '</span></div>';
    var html = '<div class="panel fix cntpan"><div class="pttl"><span class="mp">計数音</span> <span class="tagplate">' + CNT.tag + '</span></div><div class="pps-cells">' + cells + '</div></div>';
    if (PLANT === 'rbmk' || PLANT === 'pwr' || PLANT === 'bwr') {   // 1〜3号機: 左下。2・3号機は全幅の記録計の左の 1 列を空けて置く
      var g = document.querySelector('#view-nis .g3n'); if (!g) return;
      g.insertAdjacentHTML('beforeend', html);
      var me = g.lastElementChild;
      if (PLANT === 'rbmk') me.style.cssText = 'grid-area:4/1;align-self:start';
      else { var rc = me.previousElementSibling; rc.style.gridColumn = '2/-1'; rc.style.gridRow = '3'; me.style.cssText = 'grid-area:3/1'; }
    } else {   // 4〜7号機: この枠の下(4号機は左の列に空きが無いので、まん中の列)
      var after = { bn800: '13-48', candu6: '12-31', vver1200: '13-82', gthtr300: '13-82' }[PLANT];
      var el = [].filter.call(document.querySelectorAll('.tagplate'), function (e) { return e.textContent.trim() === after; })[0], p = el && el.closest('.panel');
      if (p) p.insertAdjacentHTML('afterend', html);
    }
    function mark() {
      [].forEach.call(document.querySelectorAll('[data-cntch]'), function (e) { e.classList.toggle('on', +e.dataset.cntch === ch); });
      [].forEach.call(document.querySelectorAll('[data-cntdiv]'), function (e) { e.classList.toggle('on', +e.dataset.cntdiv === div); });
    }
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
  var bufs = {};
  function wave(c, key, sec, f) { if (!bufs[key]) { var n = Math.floor(c.sampleRate * sec), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0); f(d, n, c.sampleRate); bufs[key] = b; } return bufs[key]; }
  function put(c, out, b, gain, at) { var s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = gain; s.connect(g); g.connect(out); s.start(at); }
  function dot(c, out, at) {   // 打点: 印字の頭が紙と受けの板に当たる低い音
    put(c, out, wave(c, 'dot', 0.12, function (d, n, r) {
      for (var i = 0, lp = 0; i < n; i++) { var t = i / r; lp += ((Math.random() * 2 - 1) - lp) * 0.09; d[i] = Math.sin(2 * Math.PI * 210 * t) * Math.exp(-t * 60) * 0.7 + Math.sin(2 * Math.PI * 340 * t) * Math.exp(-t * 85) * 0.35 + lp * Math.exp(-t * 110) * 1.2; }
    }), 0.13, at);
  }
  var LINES = [0.42, 0.62, 0.5];
  function line(c, out, at, k) {   // 印字 1 行: 針の打撃の連なり(文字ごとに強さが変わる)→ 紙送り
    var len = LINES[k];
    put(c, out, wave(c, 'ln' + k, len + 0.2, function (d, n, r) {
      var t = 0, i, j, f1 = 0, f2 = 0;
      while (t < len) {
        var chn = Math.floor(t / 0.0125), amp = ((chn * 7 + k * 3) % 6 === 0) ? 0.08 : 0.55 + 0.45 * ((chn * 13 + k) % 5) / 4, a = Math.floor(t * r);
        for (j = 0; j < 0.0022 * r && a + j < n; j++) d[a + j] += (Math.random() * 2 - 1) * amp * Math.exp(-j / (0.0006 * r));
        t += 0.00165;
      }
      for (i = 0; i < 0.09 * r; i++) { var q = Math.floor((len + 0.05) * r) + i; if (q < n) d[q] += (Math.random() * 2 - 1) * 0.35 * Math.exp(-i / (0.02 * r)) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 90 * i / r)); }
      for (i = 0; i < n; i++) { f1 += (d[i] - f1) * 0.42; f2 += (f1 - f2) * 0.09; d[i] = f1 - f2; }   // こもった低音と、耳に痛い高音を落とす
    }), 0.16, at);
    return len + 0.22;
  }

  /* ---------- 進める ---------- */
  var lastSim = null, moved = 0, upTo = 0, nextBeep = 0, nextDot = 0, prnFree = 0, queue = 0;
  S.event = function (n) { queue = Math.min(8, queue + n); };
  function tick() {
    var a = S.bus(), st = null, now = performance.now();
    try { st = S.simState(); } catch (e) {}
    if (st && st.t !== lastSim) { lastSim = st.t; moved = now; }
    if (!a || !st || now - moved > 700) { upTo = 0; if (!a) queue = 0; return; }
    var c = a.ctx, t0 = c.currentTime, end = t0 + (document.hidden ? 1.4 : 0.25);   // ほかのタブを見ている間は、ブラウザが 1 秒ごとにしか動かさない
    if (upTo < t0) { upTo = t0 + 0.02; nextBeep = 0; if (nextDot < t0) nextDot = t0 + 2; }
    if (CNT && ch >= 0) {
      var r = CNT.cps(st)[ch] || 0, at = upTo;
      while (r > 0) {
        var w = need / r; if (at + w > end) { need -= (end - at) * r; break; }
        at += w; need = gamma(DIV[div]);
        if (at >= nextBeep) { beep(c, a.out, at); S.log({ ev: 'count', at: at }); nextBeep = at + MIN; }
        if (r / DIV[div] > 400) { need = gamma(DIV[div]); at += MIN; }   // 分周が小さすぎて続けて鳴る時に、計算だけが増えないように
      }
    }
    while (nextDot < end) { dot(c, a.out, Math.max(nextDot, t0)); S.log({ ev: 'dot', at: nextDot }); nextDot += 5; }
    while (queue > 0 && prnFree < end) { var p = Math.max(prnFree, t0 + 0.12); prnFree = p + line(c, a.out, p, queue % 3); queue--; S.log({ ev: 'print', at: p }); }
    upTo = end;
  }
  build();
  setInterval(tick, 100);
})();
