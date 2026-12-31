/* 全号機の音(2026-12-07 に 1号機の rbmk-sound.js から全号機用に広げた)。
 * 音の出どころは CREDITS.md とメニューの「ライセンス」(どれも切り出し・雑音除去・音量調整をした物)。
 * - 盤の押ボタン(盤の中の、本物の盤にあるボタン)を押した音: 押した瞬間にカチッ(離した時は鳴らさない)。
 *   続けて押した時は前の音を短く消してから鳴らす(重なって大きくなり、割れないように)。
 * - 盤の外(上の帯・設定などのウィンドウ・画面の切り替え・初期条件・記録計のデータなど)と、盤の何も無い所: マウスのクリック音だけ。
 * - 制御棒が動いている間の音。止まったらすぐ止まる音にする(止まった後に動く音を残さない)。
 * - ポンプ・ファンの起動・停止(遮断器の音 + 回り始め・止まる音)、発電機の遮断器、ディーゼル発電機(起動・運転・停止)。
 * - 警報: 確認していない警報があり、ブザーを止めていない間。背景: 機械室・ポンプ・発電機・変圧器。
 * - 1号機は app.js の render() から update() に状態を渡す。2・3・8〜10号機は計算の step を包んで、今の計算の状態と盤(警報窓・運転の窓)を見る。
 * - ?sndlog=1 の時は、鳴らした物を window.__sndLog に残す(音付きの動画を作る時に、同じ時刻に音を重ねるため)。
 */
(function () {
  'use strict';
  var BASE = (function () {
    var s = document.currentScript && document.currentScript.src;
    return s ? s.replace(/js\/sound\.js(\?.*)?$/, 'sound/') : 'sound/';
  })();
  var PLANT = (function () { var m = /\/(pwr|bwr|steam|gtcc|hydro|bn800|candu6|vver1200|gthtr300)\//.exec(location.pathname); return m ? m[1] : 'rbmk'; })();
  var LEVELS = [0, 0.35, 0.6, 1];   // 切・小・中・大
  var level = 2;
  try { var lv = localStorage.getItem('pps-snd'); if (lv === null) lv = localStorage.getItem('pps-rbmk-snd'); if (lv !== null && LEVELS[+lv] !== undefined) level = +lv; } catch (e) {}
  var LOG = /[?&]sndlog=1/.test(location.search) ? (window.__sndLog = []) : null;
  function log(o) { if (LOG) { if (o.t == null) o.t = performance.now(); LOG.push(o); } }

  var ctx = null, master = null, almBus = null, almCurve = null, cache = {}, decoded = {};
  function audio() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
      ctx = new AC(); master = ctx.createGain(); master.gain.value = LEVELS[level];
      // 警報がいくつも重なった時に音が割れないよう、全体の大きさを抑える物を通す
      var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 6; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
      master.connect(comp); comp.connect(ctx.destination);
      // 警報は背景の音をまとめる comp を通さず、別の道で直接出す(2026-12-24 ユーザーの指示「警報はもっとはっきり聞こえるように。曇ったような音は不要」)。
      // 最後の limit は、重なって 0 dB を超える時だけ働く割れ止め
      almBus = ctx.createGain(); almBus.gain.value = LEVELS[level];
      var limit = ctx.createDynamicsCompressor(); limit.threshold.value = -2; limit.knee.value = 0; limit.ratio.value = 20; limit.attack.value = 0.001; limit.release.value = 0.1;
      almBus.connect(limit); limit.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    return ctx;
  }
  // 警報の素材はほとんど 1 つの高さだけの音で、小さくすると曇って聞こえる。電子ブザーと同じように倍音(3 倍・5 倍の高さ)を出して、はっきりさせる。高さと打つ間隔は変えない
  function almShape() {
    if (!almCurve) { almCurve = new Float32Array(2049); for (var i = 0; i < 2049; i++) almCurve[i] = Math.tanh(5 * (i / 1024 - 1)) / Math.tanh(2.5); }
    var w = ctx.createWaveShaper(); w.curve = almCurve; w.oversample = '4x'; return w;
  }
  var SWB = ['switch_01', 'switch_02', 'switch_06', 'switch_07'];
  var SWR = ['switch_01', 'switch_06'];   // 切替スイッチ・ピストル形の開閉器の音(2026-12-12 ユーザーの指示: switch_02・07 は軽く聞こえるので除く。押ボタンは SWB の 4 つのまま)
  // 音はブラウザの決まりで、最初に押すか鍵を打つまで出せない。その時に用意する(押した時に読みに行くと最初の 1 回が遅れるので先に読む)
  // 最初に鳴る音(押ボタン・注意ビープ・遮断器)を先に読んでおく(初回に鳴るのが遅れないように)
  function unlock() { if (audio()) { SWB.forEach(function (n) { pre(n, 1); }); BEEP.concat(BRK).forEach(function (n) { pre(n); }); if (PLANT === 'steam') { pre('boiler_ignite'); pre('boiler_burn', 1); } } }
  ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, unlock, true); });
  // ほかのタブを見ている間も鳴らし続ける。止められていたら戻った時に鳴らし直す
  document.addEventListener('visibilitychange', function () { if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {}); });

  function file(name, kind) { return BASE + name + (kind ? '.flac' : '.mp3'); }   // 繰り返す音・押した音・警報は FLAC(WAV と中身がまったく同じで、大きさが約 1/3。2026-12-24)
  var failInfo = {};   // url -> { count, until }
  var MAX_RETRIES = 6;
  function pre(name, kind) { buf(file(name, kind)).catch(function () {}); }   // 先に読んでおくだけ。読めなければ鳴らす時にまた読む
  function buf(url) {
    if (decoded[url]) return Promise.resolve(decoded[url]);
    if (cache[url]) return cache[url];
    var fi = failInfo[url];
    var now = performance.now();
    if (fi && (fi.count >= MAX_RETRIES || now < fi.until)) {
      return Promise.reject(new Error('backoff'));
    }
    var p = fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(function (a) { return new Promise(function (ok, ng) { ctx.decodeAudioData(a, ok, ng); }); })
      .then(function (b) {
        decoded[url] = b;
        delete failInfo[url];
        return b;
      }, function (err) {
        if (cache[url] === p) delete cache[url];
        var prevF = failInfo[url] || { count: 0, until: 0 };
        var cnt = prevF.count + 1;
        failInfo[url] = { count: cnt, until: performance.now() + Math.min(8000, 500 * Math.pow(2, cnt - 1)) };
        throw err;
      });
    cache[url] = p;
    return p;
  }
  var ready = function () { return ctx && ctx.state === 'running' && LEVELS[level] > 0; };
  var perfAt = function (tc) { return performance.now() + (tc - ctx.currentTime) * 1000; };
  function play(b, gain, rate, at) {
    var src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; g.gain.value = gain; if (rate) src.playbackRate.value = rate;
    src.connect(g); g.connect(master); src.start(at || 0); return { src: src, g: g };
  }
  // 一回だけ鳴らす(読み終えていればその場で、まだなら読み終えてから)。guard() が false を返したら遅延再生しない
  function one(name, gain, wav, rate, guard, onPlay) {
    if (!ready()) return null;
    var url = file(name, wav);
    var b = decoded[url];
    if (b) {
      log({ ev: 'one', name: name, g: gain, r: rate || 1 });
      var h = play(b, gain, rate);
      if (onPlay) onPlay(h);
      return h;
    }
    buf(url).then(function (b2) {
      if (!ready()) return;
      if (guard && !guard()) return;
      log({ ev: 'one', name: name, g: gain, r: rate || 1 });
      var h2 = play(b2, gain, rate);
      if (onPlay) onPlay(h2);
    }).catch(function () {});
    return null;
  }
  var lastPick = {};
  function pick(key, list) { var i; do { i = Math.floor(Math.random() * list.length); } while (list.length > 1 && i === lastPick[key]); lastPick[key] = i; return list[i]; }
  var BRK = ['breaker_01', 'breaker_02', 'breaker_03', 'breaker_04', 'breaker_13', 'breaker_14', 'breaker_15'];
  var FLOW = ['valve_flow_01', 'valve_flow_02'];
  var BEEP = ['warning_beep_01', 'warning_beep_02', 'warning_beep_03'];

  // 回し続ける音(背景・警報)。大きさは少しずつ変える
  var loops = {};
  function loop(name, gain, o) {
    o = o || {}; var snd = o.file || name, tau = o.tau || 0.4;
    var L = loops[name];
    if (!ctx || ctx.state !== 'running') return;
    gain = Math.round(gain * 100) / 100;
    if (!L) {
      if (gain <= 0) return;
      L = loops[name] = { g: ctx.createGain(), want: gain, rate: o.rate || 1, src: null, stopped: false };
      L.g.gain.value = 0; L.g.connect(o.alarm ? almBus : master);
      log({ ev: 'loop', name: name, file: snd, r: L.rate, tau: tau, g: gain });
      buf(file(snd, 1)).then(function (b) {
        if (loops[name] !== L || L.stopped) return;
        L.src = ctx.createBufferSource(); L.src.buffer = b; L.src.loop = true;
        if (L.rate) L.src.playbackRate.value = L.rate;
        if (o.alarm) { var w = almShape(); L.src.connect(w); w.connect(L.g); } else L.src.connect(L.g);
        L.src.start(); L.g.gain.setTargetAtTime(L.want, ctx.currentTime, tau);
      }).catch(function () { if (loops[name] === L) { delete loops[name]; try { L.g.disconnect(); } catch (e) {} } });
      return;
    }
    if (o.rate) {
      L.rate = o.rate;
      if (L.src) L.src.playbackRate.setTargetAtTime(o.rate, ctx.currentTime, 0.5);
    }
    // A-05: ゼロ要求は差分しきい値より先に処理し、読込待ちも確実に止める
    if (gain <= 0) {
      L.stopped = true;
      L.want = 0;
      delete loops[name];
      log({ ev: 'loop', name: name, g: 0, tau: tau });
      L.g.gain.cancelScheduledValues(ctx.currentTime);
      L.g.gain.setTargetAtTime(0, ctx.currentTime, tau);
      var s = L.src;
      setTimeout(function () { try { if (s) s.stop(); } catch (e) {} try { L.g.disconnect(); } catch (e) {} }, Math.max(2500, tau * 6000));
      return;
    }
    if (Math.abs(gain - L.want) < 0.015) return;
    L.want = gain; log({ ev: 'loop', name: name, g: gain, tau: tau });
    L.g.gain.cancelScheduledValues(ctx.currentTime); L.g.gain.setTargetAtTime(gain, ctx.currentTime, tau);
  }

  /* ---------- 制御棒の駆動: 始め →(動いている間、伸ばす分を繰り返す)→ 止まる音。止まったらすぐ止まる音にする ---------- */
  var drv = null, drvNo = 0, drvGen = 0;
  function driveStart() {
    if ((drv && drv.moving) || !ready()) return;
    // 前の駆動が読込待ちのまま止まっていた場合は破棄し、新しいイベントIDで開始する(A-06)
    if (drv && !drv.moving) drv = null;
    var gen = ++drvGen;
    var name = ['drive_01', 'drive_02'][drvNo++ % 2], tk = drv = { gen: gen, name: name, moving: true, startedAt: performance.now(), stoppedAt: 0 };
    Promise.all(['start', 'loop', 'stop'].map(function (p) { return buf(file(name + '_' + p, 1)); })).then(function (b) {
      if (tk.gen !== drvGen || !ready()) return;
      if (!tk.moving) {
        // 読込完了前に短押しが終了した場合: 始動音→短い停止音の順で鳴らし、停止が始動より先にならないようにする
        var tShort = ctx.currentTime + 0.02;
        var heldSec = Math.max(0.05, Math.min(b[0].duration, (tk.stoppedAt - tk.startedAt) / 1000));
        var gS = ctx.createGain(); gS.gain.value = 0.32; gS.connect(master);
        var sStart = ctx.createBufferSource(); sStart.buffer = b[0]; sStart.connect(gS); sStart.start(tShort);
        var fade = 0.16;
        gS.gain.setValueAtTime(0.32, tShort + heldSec);
        gS.gain.linearRampToValueAtTime(0, tShort + heldSec + fade);
        try { sStart.stop(tShort + heldSec + fade + 0.01); } catch (e) {}
        var p = Math.max(0, Math.min(1, heldSec / Math.max(0.05, b[0].duration)));
        var gStop = ctx.createGain(), gv = 0.32 * (0.3 + 0.7 * p); gStop.gain.value = gv; gStop.connect(master);
        var sStop = ctx.createBufferSource(); sStop.buffer = b[2]; sStop.playbackRate.value = 0.82 + 0.18 * p; sStop.connect(gStop); sStop.start(tShort + heldSec);
        log({ ev: 'drv', name: name, at: perfAt(tShort), g: 0.32 });
        log({ ev: 'drvend', name: name, at: perfAt(tShort + heldSec), p: Math.round(p * 100) / 100, g: Math.round(gv * 100) / 100 });
        sStop.onended = function () { try { gStop.disconnect(); gS.disconnect(); } catch (e) {} };
        if (drv === tk) drv = null;
        return;
      }
      var t0 = ctx.currentTime + 0.02, g = ctx.createGain(); g.gain.value = 0.32; g.connect(master);
      var s1 = ctx.createBufferSource(); s1.buffer = b[0]; s1.connect(g); s1.start(t0);
      var s2 = ctx.createBufferSource(); s2.buffer = b[1]; s2.loop = true; s2.connect(g); s2.start(t0 + b[0].duration);
      Object.assign(tk, { g: g, s1: s1, s2: s2, t0: t0, b: b });
      log({ ev: 'drv', name: name, at: perfAt(t0), g: 0.32 });
    }).catch(function () { if (drv === tk) drv = null; });
  }
  function driveStop() {
    if (!drv || !drv.moving) return;
    drv.moving = false;
    drv.stoppedAt = performance.now();
    if (drv.g) driveEnd(drv);
  }
  function driveEnd(tk) {
    if (tk.ended) return; tk.ended = true;
    var t = Math.max(ctx.currentTime + 0.01, tk.t0 + 0.02);
    // 回り始めの途中で止まった時(1 回押し・1 ステップ): まだ速く回っていないので、止まる音は小さく・低く・短く。動いている音もすぐ切らずに少し残す(2026-12-08 ユーザー「単押しの音が不自然」)
    var p = Math.max(0, Math.min(1, (t - tk.t0) / tk.b[0].duration)), fade = 0.06 + 0.22 * (1 - p);
    tk.g.gain.setValueAtTime(tk.g.gain.value, t); tk.g.gain.linearRampToValueAtTime(0, t + fade);
    try { tk.s1.stop(t + fade + 0.01); } catch (e) {}
    try { tk.s2.stop(t + fade + 0.01); } catch (e) {}
    var g2 = ctx.createGain(), gv = 0.32 * (0.3 + 0.7 * p); g2.gain.value = gv; g2.connect(master);
    var s3 = ctx.createBufferSource(); s3.buffer = tk.b[2]; s3.playbackRate.value = 0.82 + 0.18 * p; s3.connect(g2); s3.start(t);
    log({ ev: 'drvend', name: tk.name, at: perfAt(t), p: Math.round(p * 100) / 100, g: Math.round(gv * 100) / 100 });
    s3.onended = function () { g2.disconnect(); tk.g.disconnect(); };
    if (drv === tk) drv = null;
  }

  /* ---------- ディーゼル発電機: 起動(回り上がり)→ 運転(繰り返し)→ 停止(回り下がり)。JeffWojo の録音から切り出した ---------- */
  var dg = null, dgGen = 0;
  // running=true: もう回っている(読み込み・初期条件・音が後から使えるようになった時)。起動の音を飛ばし、運転の音を 0.5 秒で出す
  function dgSet(on, gain, running) {
    gain = gain || 0.42;
    if (!ready()) { if (!on) { dgGen++; dg = null; } return; }
    if (on && !dg) {
      var gen = ++dgGen;
      var tk = dg = { gen: gen, on: true };
      Promise.all([buf(file('dg_start')), buf(file('dg_loop', 1))]).then(function (b) {
        if (dg !== tk || tk.gen !== dgGen || !tk.on || !ready()) return;
        var t0 = ctx.currentTime + 0.02, g = ctx.createGain(); g.gain.value = gain; g.connect(master);
        var s1 = ctx.createBufferSource(); s1.buffer = b[0]; s1.connect(g);
        if (!running) s1.start(t0);
        // 起動の終わり 0.6 秒は薄くしてあるので、運転の音をそこから重ねる
        var lg = ctx.createGain(), tl = running ? t0 : t0 + b[0].duration - 0.6, tf = running ? 0.5 : 0.6;
        lg.gain.setValueAtTime(0, tl); lg.gain.linearRampToValueAtTime(1, tl + tf); lg.connect(g);
        var s2 = ctx.createBufferSource(); s2.buffer = b[1]; s2.loop = true; s2.connect(lg); s2.start(tl);
        Object.assign(tk, { g: g, s1: s1, s2: s2 });
        log({ ev: 'dg', on: true });
      }).catch(function () { if (dg === tk) dg = null; });
    } else if (!on && dg) {
      var curDg = dg;
      curDg.on = false;
      dg = null;
      var stopGen = ++dgGen;
      if (curDg.g) dgOff(curDg, stopGen);
    }
  }
  function dgOff(tk, stopGen) {
    var t = ctx.currentTime + 0.02;
    tk.g.gain.setValueAtTime(tk.g.gain.value, t); tk.g.gain.linearRampToValueAtTime(0, t + 0.5);
    try { tk.s1.stop(t + 0.55); } catch (e) {}
    try { tk.s2.stop(t + 0.55); } catch (e) {}
    buf(file('dg_stop')).then(function (b) {
      // A-06: 読込遅延中に再起動された場合、古い停止音を予約しない
      if (stopGen !== dgGen || !ready()) return;
      play(b, 0.42, 1, Math.max(t, ctx.currentTime));
    }).catch(function () {});
    log({ ev: 'dg', on: false });
  }

  /* ---------- 押した音 ---------- */
  function boardEl() { return document.querySelector('#simStage > #app, #simStage > #panel, #simStage > #board') || document.querySelector('#app,#panel,#board'); }
  // 盤の押ボタンか(本物の盤にある物)。盤の外・ウィンドウ・画面の切り替え・初期条件・記録計のデータの表は、盤のボタンではない
  var UI_IN = '#simbar,.w7,.w7menu,.w7-task,#mpRoot,#w7host,#w7Tasks,#tabs,.tabs,.tabbar,#settings,#setPop,#mpPanel,[data-ui],.modal,.w7m,[role="dialog"],.dcs-top,.dcs-tab';   // 保存・読込の窓(.modal)も盤の外(2026-12-12 ユーザー「上の UI でボタン音が鳴る」)
  var UI_BTN = '[data-ic],.icbtn,.tabbtn,.tab,.rec-data-btn,.langbtn,.setbtn,.setopt,#menuBtn,[role="tab"],[id^="tab"]';
  function physical(b) {
    if (!b || b.tagName !== 'BUTTON') return false;
    if (b.closest(UI_IN) || b.matches(UI_BTN)) return false;
    var bd = boardEl(); return !!(bd && bd.contains(b));
  }
  // 続けて押した時は、前の押した音を 0.015 秒で消してから鳴らす(重ねない)
  var swLast = null;
  function swPlay(n, gain) {
    if (gain == null) gain = 0.8;
    var b = decoded[file(n, 1)]; if (!b || !ready()) { one(n, gain, true); return; }
    var t = ctx.currentTime;
    if (swLast) { try { swLast.g.gain.setValueAtTime(swLast.g.gain.value, t); swLast.g.gain.linearRampToValueAtTime(0, t + 0.015); swLast.src.stop(t + 0.02); } catch (e) {} }
    log({ ev: 'one', name: n, g: gain });
    swLast = play(b, gain, 1, t);
  }
  // マウスのクリック音(合成。押した時のカチッだけ)
  function mclick(up) {
    if (!ready()) return;
    var c = ctx, n = Math.floor(c.sampleRate * 0.012), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (var k = 0; k < n; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / n, 6);
    var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = up ? 3200 : 4200; f.Q.value = 0.9; g.gain.value = up ? 0.16 : 0.26;
    s.connect(f); f.connect(g); g.connect(master); s.start();
  }
  function press(e) {
    if (e.type === 'pointerdown' && e.button !== 0) return;
    unlock();
    var b = e.target.closest && e.target.closest('button');
    if (b && (b.id === 'menuBtn' || b.closest('#sysBar'))) return;   // 系統盤の画面の切り替え(全体監視・配管操作・区画)は盤の部品ではないので鳴らさない
    if (b && b.hasAttribute('data-ctl-hidden') && !e.isTrusted) return;   // 部品(js/ctlsw.js)が隠した元のボタンへ伝えた押す操作。音は部品が鳴らす
    // 切替スイッチ・ピストル形は、押した時でなく、つまみが止まる所へ入った時に js/ctlsw.js が鳴らす(PPSSound.sw。2026-12-12 ユーザーの指示)
    if (e.target.closest && e.target.closest('.pps-sel,.pps-pistol')) return;
    // 系統盤の弁・ポンプの四角(.vt)は js/rbmk-pipe.js の tap() が「ピッ」を鳴らすので、ここでは鳴らさない(二重に鳴らないように)
    if (e.target.closest && e.target.closest('.vt:not([data-ctl])')) return;
    // その時押せないボタン(nogo)は、クリック音ではなく、ボタンの音+注意ビープ(ピピピ)を押した瞬間に出す(2026-12-09 ユーザーの仕様指示)
    if (b && (b.disabled || b.classList.contains('nogo') || b.getAttribute('aria-disabled') === 'true')) { if (b.closest(UI_IN) || b.matches(UI_BTN)) return; if (physical(b)) swPlay(pick('sw', SWB)); if (ready()) one(pick('beep', BEEP), 0.5); return; }
    if (physical(b)) {
      swPlay(pick('sw', SWB));
      return;
    }
    // 盤のボタンでない所: 押せる物(ボタン・リンク・入力・スイッチ類)を押した時だけクリック音。
    // 表示灯・盤の地など、ボタンでない所は無音(2026-12-09 ユーザーの指摘「表示灯なら押せるのが問題」)
    // 盤の外(上の帯・画面切替・マニュアルなどのウィンドウ・設定)は、クリック音も出さない。盤のボタンのように聞こえるため
    // (2026-12-26 ユーザーの指示「マニュアルとか上部のUIボタン押してボタン音なるのおかしい」)。盤の部品の覆い(カバー)だけは音を出す
    var ui = e.target.closest && e.target.closest('.pps-guard,.azcover');
    if (ui && !e.target.closest(UI_IN)) mclick(false);
  }
  // 音は押した時だけ(2026-12-09 ユーザーの指示「クリック音は押したときのみ。離したときは不要」)。離した時の音は一切出さない
  document.addEventListener('pointerdown', press, true);
  document.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) press(e); }, true);

  /* ---------- 警報の音 ----------
     音は sound/alarm/ の 20 個(2026-12-22。参考の録音から高さ・間隔・減衰を測り、計算だけで生成した物)。前の警報音は sound/旧警報音/ に残してある。
     割り振りの考え方(全号機で共通):
     - 重い警報(赤。トリップ・スクラム・安全系の作動)は、高く速い音 01・02・06・07・08・16・19・29。08 が緊急停止、07 が安全系の作動・事故、19 がタービントリップ。
     - 軽い警報(黄)は、低く遅い音。系統ごとに決める: 10 蒸気・主蒸気圧力、11・28 核計装・制御棒、12 タンク・ピット、13 原子炉(一次系)の圧力、14 原子炉(一次系)の水位・温度、
       15 ゆっくり進む注意、17 電気・運転の移行、22 真空・復水器、23 タービンの機械・振動、25 流量・ポンプ、26 給水・蒸気発生器の水位。
     - 同じ号機の違う警報は、同じ音にしない(2026-12-13 ユーザーの指示)。音が足りない所と段階警報は、同じ系統の音の速さ違い(@ の後の数)にする。
     書き方: 警報の id:音の番号[@速さ]。先頭が * の物は重い警報で、並び順が重い順。 */
  var ALM_TABLE = {
    rbmk: '*CORE_DAMAGE:08@0.84 *AZ5:08 *PRESS_HIGH:16 *ORM_LOW:02 *POWER_HIGH:29 *FUEL_TEMP_HIGH:01 *RAD_HHH:07@1.12 *RAD_HH:07 *RAD_HI:07@0.89 *ECCS_INJ:06 *TG_TRIP:19 ' +
      'ECCS_MAN:06@0.84 DG_OVSP:17@1.19 LEVEL_LOW:14 LVL_HI1:14@1.12 LVL_HI2:14@1.26 LVL_HI3:14@1.41 LVL_LO1:14@0.89 LVL_LO3:14@0.79 FLOW_LOW:25 PUMP_LOW:25@0.84 VOID_HIGH:13 PRESS_LOW:13@0.84 ' +
      'VAC_LO:22 DA_LO:26 DA_HI1:26@1.12 DA_HI2:26@1.26 DA_HI3:26@1.41 MU_FAIL:26@0.84 CST_LO:12 DW_LO:12@1.12 HW_LO:12@0.84 HW_HI:12@1.26 ' +
      'XE_HIGH:15 COND_HI:15@0.84 PH_LO:15@0.71 DW_COND:15@1.12 HEPA_DP:15@1.26 HEPA_BYP:15@1.41 CG_MOIST:15@1.58 FUEL_PEAK:10 BURN_LIM:10@0.84 GR_TEMP:10@1.19 ' +
      'TB_VIB:23 TB_DEXP:23@0.89 TB_BRG:23@1.12 GEN_EXC_HI:17@1.41 GEN_EXC_LO:17@0.84 FLUX_HIGH:28 SUR_HIGH:28@0.84 LOCAL_HIGH:28@1.19 ROD_BLOCK:11 PERIOD_SHORT:11@1.19 DET_FAIL:11@0.84 ' +
      'MCP_VIB:25@1.19 AC_LOSS:17@1.58 DET_DEV:28@1.41 EQ:17 OTHER:17@0.71',
    pwr: 'pa-RX_TRIP:08 pa-SI_ACT:07 pa-PRESS_HI:16 pa-PWR_HI:29 pa-SG_LVL_LO:06 pa-TG_TRIP:19 pa-PRESS_LO:01 pa-RCS_FLOW_LO:02 pa-PZR_HI:13 pa-PZR_LO:14 pa-SG_P_HI:10 pa-SG_LVL_HI:26 ' +
      'pa-VAC_LO:22 pa-MSR_MOIST:23 pa-AFD_DEV:28 pa-NIS_BLK:11 pa-SEAL_HI:25 pa-BUS_LO:17 pa-CST_LO:12 pa-RWST_CCW:15 *pa-FUEL_TEMP_HIGH:01@1.19 *pa-MFP_DAMAGE:06@1.19 *pa-WATER_HAMMER:07@1.19 pa-XE_HIGH:15@1.19',
    bwr: 'ann_scramA:08 ann_dwHi:07 ann_pressHiHi:16 ann_lvlLoLo:06 ann_aprmHi:29 ann_pressHi:13 ann_lvlLo:14 ann_lvlHi:26 ann_flowLo:25 ann_perShort:28 ann_spHi:12 ann_crdLo:11 *ann_vacLo:22 *ann_tgTrip:19 *ann_msivCl:10 *ann_fwpDmg:02',
    steam: 'al-flame:08 al-furnH:07 al-lvlLL:06 al-dpH:16 al-lvlHH:01 al-mtH:02 al-rtH:10 al-shmH:14 al-fwL:26 al-vibH:23 al-vacL:22 al-o2H:15 *al-tgTrip:19 *al-mftTrip:08@0.84 *al-pmpDmg:06@1.19 *al-wHam:07@1.19',
    gtcc: 'alGtTrip:08 alStTrip:19 alEgtHihi:01 alTitHi:29 alPrsHi:16 alLvlLo:06 alEgtHi:14 alLvlHi:26 alStmLo:10 alVacLo:22 alOilLo:23 alFuelLo:25 *alOvsp:02 alSurge:11 *alCwpDmg:06@1.19 *alWHam:07@1.19',
    hydro: 'alm-over:08 alm-pressHH:16 alm-vibH:01 alm-upEmpty:06 alm-pressH:13 alm-rough:23 alm-cav:10 alm-upLow:14 alm-upHigh:26 alm-lowHigh:12 alm-tmpH:22 alm-pumpNG:25 *alm-overtop:02 *alm-unitTrip:19 *alm-emerStop:07 alm-opuLo:15',
    bn800: '*AZ:08 *PAZ:07 *NA_FIRE:07@1.19 *N_HIHI:29 *PERIOD_HIHI:16 *T_OUT_HIHI:01 *SG_H2_HIHI:02 *NA_LEAK2:06@0.84 *NA_LVL_LO:06 *FWP_DAMAGE:06@1.19 TG_TRIP:19 N_HI:28 PERIOD:11 AP:28@0.84 T_OUT_HI:14 T_IN_HI:14@0.84 ' +
      'FLOW_LO:25 PUMP_TRIP:25@0.84 NA_LVL_HI:12 COVER_HI:13 SG_H2:23 STEAM_P_HI:10 STEAM_P_LO:10@0.84 SV:10@1.19 VAC_LO:22 FEED_LO:26 NA_FREEZE:15',
    candu6: '*SDS1:08 *SDS2:08@0.84 *STEPBACK:07 *ROP:29 *LOGRATE:16 *HT_P_LO:01 *LRV:02 *HTP_DAMAGE:06 *FWP_DAMAGE:06@1.19 TG_TRIP:19 SETBACK:17 N_HI:28 HT_P_HI:13 PZR_LVL_LO:14 PZR_LVL_HI:14@1.19 HT_FLOW_LO:25 SG_LVL_LO:26@0.84 SG_LVL_HI:26 ' +
      'STEAM_P_HI:10 STEAM_P_LO:10@0.84 SV:10@1.19 MOD_T_HI:12 VOID:23 LZC_HI:11@1.19 LZC_LO:11 XE_OVR:15',
    vver1200: '*AZ:08 *HPI:07 *UPZ:07@0.84 *PZ1:29 *PERIOD:16 *P1_LO:01 *PRV:02 *SUBCOOL_LO:06 *GCN_DAMAGE:02@1.19 *FWP_DAMAGE:06@1.19 TG_TRIP:19 PZ2:17 N_HI:28 P1_HI:13 PZR_LVL_LO:14 PZR_LVL_HI:14@1.19 FLOW_LO:25 SG_LVL_LO:26@0.84 SG_LVL_HI:26 ' +
      'STEAM_P_HI:10 STEAM_P_LO:10@0.84 SV:10@1.19 BRU_A:23 BRU_K:22 GR10_LO:11 BORON_LO:12 VAC_LO:22@0.84',
    gthtr300: '*SCRAM:08 *RSS:07 *N_HI:29 *PERIOD:16 *FUEL_HI:01 *T_OUT_HI:02 *P_LO:06 *OVSP:19@1.19 TG_TRIP:19 T_OUT_LO:14 GRAPH_HI:10 P_HI:13 FLOW_LO:25 COMP_IN_HI:26 REC_HI:22 BYPASS:17 INV_MOVE:12 TANK_LO:15 ROD_BLOCK:11 SCS:23 AMB_HI:14@1.19'
  };
  // 音ごとの大きさ(どの音も同じくらいの大きさに聞こえるようにそろえる)
  var ALM_RMS = { '01': 0.742, '02': 0.698, '06': 0.472, '07': 0.739, '08': 0.707, '10': 0.614, '11': 0.427, '12': 0.689, '13': 0.66, '14': 0.685, '15': 0.537, '16': 0.691, '17': 0.522, '19': 0.605, '22': 0.763, '23': 0.729, '25': 0.606, '26': 0.797, '28': 0.577, '29': 0.557 };
  var ALM_TEST_G = Math.round(0.2 / ALM_RMS['01'] * 100) / 100;
  var ALM = {};
  ALM_TABLE[PLANT].split(' ').forEach(function (w, i) {
    var m = /^(\*?)([^:]+):(\d\d)(?:@([\d.]+))?$/.exec(w); if (!m) return;
    ALM[m[2]] = { s: 'alarm/alarm_' + m[3], loop: 1, heavy: !!m[1], pri: i, g: Math.round((m[1] ? 0.2 : 0.15) / ALM_RMS[m[3]] * 100) / 100, r: +(m[4] || 1) };
  });
  var SIM710 = { bn800: 'bn800Sim', candu6: 'candu6Sim', vver1200: 'vverSim', gthtr300: 'gthtrSim' }[PLANT];
  /* 表に無い窓(タブの盤の帯にある窓など)の音: 名前から系統を見て、その系統の低く遅い音にする。同じ号機の中では速さを変えて、違う窓と同じ音にしない */
  var OTH = {}, othN = {}, KIND = [[/振動|軸受|危険速度/, '23'], [/水位|貯蔵|タンク/, '26'], [/圧力|過圧/, '13'], [/温度|除熱/, '14'], [/ポンプ|ファン|MCP|停止|流量/, '25'], [/中性子|出力|対数率|計数率|引抜|周期/, '11'], [/電力|電圧|周波|過速度/, '17']];
  function otherSound(id) {
    if (OTH[id]) return OTH[id];
    var n = '15'; KIND.some(function (k) { if (k[0].test(id)) { n = k[1]; return true; } });
    var used = {}, R = [1, 0.92, 1.08, 0.79, 1.3, 0.75, 1.48, 0.87, 1.23]; Object.keys(ALM).concat(Object.keys(OTH)).forEach(function (k) { var a = ALM[k] || OTH[k]; if (a.s === 'alarm/alarm_' + n) used[a.r] = 1; });
    var r = R.filter(function (x) { return !used[x]; })[0] || 1;
    return OTH[id] = { s: 'alarm/alarm_' + n, loop: 1, heavy: false, pri: 99, g: Math.round(0.15 / ALM_RMS[n] * 100) / 100, r: r };
  }
  // 点滅している(確認していない)警報窓を全部見る。どの号機・どのタブの窓でも、点滅していれば鳴らす
  function blinking(sel) {
    var o = {}; [].forEach.call(document.querySelectorAll(sel), function (e) {
      if (e.tagName === 'BUTTON' || !e.classList.contains('blink')) return;
      var bo = e.dataset.bo, t = e.id || (e.dataset.jaName || (e.dataset.jaName = src(e))); o[e.id || (bo ? bo + ' ' + t : t)] = /(^|\s)(r|trip|on-red|rd)(\s|$)/.test(e.className);
    });
    return o;
  }
  function src(e) { return window.PPCtl && PPCtl.src ? PPCtl.src(e) : e.textContent.trim(); }
  // 警報窓の音。盤で赤く光っている間は重い警報として扱う
  function winSound(id, red) {
    var a = ALM[id] || otherSound(id);
    return red && !a.heavy ? { s: a.s, loop: 1, heavy: true, pri: a.pri, g: Math.round(a.g * 1.33 * 100) / 100, r: a.r } : a;
  }
  var almNext = {};
  var almActive = {};   // id -> [{ src, g }] 再生中の断続警報
  var almGen = {};      // id -> 世代番号 (消音・解除で進め、読込待ちの遅延再生を阻止)
  var lastWant = {};    // 直近の有効・未確認・未消音警報 (音量復帰時の再評価用 A-02)
  function stopIntermittent(id) {
    almGen[id] = (almGen[id] || 0) + 1;
    var list = almActive[id];
    if (list && list.length) {
      var t = ctx ? ctx.currentTime : 0;
      list.forEach(function (h) {
        try {
          if (h.g && h.g.gain && ctx) {
            h.g.gain.cancelScheduledValues(t);
            h.g.gain.setTargetAtTime(0, t, 0.015);
          }
          if (h.src) h.src.stop(t + 0.05);
        } catch (e) {}
      });
    }
    delete almActive[id];
  }
  /* 同時鳴動の上限(最大 2 音)と高さ比の制限は撤廃(2026-12-29 ユーザーの指示)。
     未確認で点滅している警報はすべて同時に鳴らす(重なった時の割れ止めは almBus の limit が受け持つ)。 */
  function limitAlarms(want) {
    return want || {};
  }
  /* 警報試験: 盤の「試験」を押すと、窓が点いている間、本番と同じ大きさで鳴らす(2026-12-27 ユーザーの指示。前は 1号機は鳴ってすぐ切れ、2〜10号機は窓だけだった)。
     読み終わってから鳴らし始めるので、最初の 1 回も同じ長さで鳴る。「ブザー止」「確認」で止まる */
  var testNo = 0;
  function almTest(ms) {
    if (!audio()) return;
    var no = ++testNo;
    Promise.all([buf(file('alarm/alarm_01', 1)), ctx.state === 'running' ? 0 : ctx.resume()]).then(function () {
      if (no !== testNo) return;
      loop('alm:test', ALM_TEST_G, { file: 'alarm/alarm_01', tau: 0.01, alarm: true });
      setTimeout(function () { if (no === testNo) almTestStop(); }, ms || 3000);
    }).catch(function () {});
  }
  function almTestStop() { testNo++; loop('alm:test', 0, { tau: 0.03 }); }
  // 履歴のみ(タイル無し)の警報が入った時の単発通知音(⑤ DCS端末通知「ピポッ」: 2026-12-29 ユーザー採用)
  var lastNotice = 0, histSeen = '', extraSeen = {};
  function notice() {
    if (!ready()) return;
    var now = performance.now();
    if (now - lastNotice < 350) return;
    lastNotice = now;
    log({ ev: 'notice', name: 'dcs_pipo', g: 0.26 });
    var t0 = ctx.currentTime + 0.005;
    [[1046.5, 0, 0.065], [1567.98, 0.072, 0.095]].forEach(function (p) {
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(p[0], t0 + p[1]);
      g.gain.setValueAtTime(0.0001, t0 + p[1]);
      g.gain.linearRampToValueAtTime(0.26, t0 + p[1] + 0.004);
      g.gain.setValueAtTime(0.24, t0 + p[1] + p[2] - 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + p[1] + p[2]);
      o.connect(g); g.connect(almBus);
      o.start(t0 + p[1]); o.stop(t0 + p[1] + p[2] + 0.02);
    });
  }
  function histSig() {
    var tb = document.getElementById('almHistBody') || document.querySelector('.almBody');
    var tr = tb && tb.firstElementChild;
    var s = tr ? (tr.textContent || '').trim() : '';
    return s && s !== '―' && s !== '-' ? s : '';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button'); if (!b) return;
    if (/^(almTest|lampTestBtn|bLamp|btnAlmTest)$/.test(b.id)) almTest();
    else if (/^(buzOff|buzzerBtn|bBuzz|btnBuzzer|buzBtn|almAck|ackBtn|bAck|btnAlmAck)$/.test(b.id) || /^(ack|buzzer)$/.test(b.getAttribute('data-act') || '')) almTestStop();
  }, true);
  function alarms(want) {
    var w = limitAlarms(want || {});
    lastWant = w;
    var now = performance.now();
    // 消音・解除された警報は連続・断続ともに即停止し、取得待ちもキャンセル(R1-12/A-01)
    Object.keys(loops).forEach(function (k) { if (k.indexOf('alm:') === 0 && k !== 'alm:test' && !w[k.slice(4)]) loop(k, 0, { tau: 0.03 }); });
    Object.keys(almActive).forEach(function (id) { if (!w[id]) stopIntermittent(id); });
    Object.keys(almGen).forEach(function (id) { if (!w[id]) { almGen[id]++; delete almGen[id]; } });
    Object.keys(almNext).forEach(function (id) { if (!w[id]) delete almNext[id]; });
    if (!ready()) return;   // A-02: 音量切の間は almNext を進めない
    Object.keys(w).forEach(function (id) {
      var a = w[id];
      if (a.loop) {
        loop('alm:' + id, a.g, { file: a.s, rate: a.r, tau: 0.01, alarm: true });
      } else if (!almNext[id] || now >= almNext[id]) {
        var gen = (almGen[id] = (almGen[id] || 0) + 1);
        almNext[id] = now + a.every * 1000 / (a.r || 1);
        one(a.s, a.g, false, a.r,
          function () { return almGen[id] === gen && !!lastWant[id]; },
          function (h) {
            if (!h) return;
            if (!almActive[id]) almActive[id] = [];
            almActive[id].push(h);
            h.src.onended = function () {
              if (!almActive[id]) return;
              almActive[id] = almActive[id].filter(function (x) { return x !== h; });
              if (!almActive[id].length) delete almActive[id];
            };
          }
        );
      }
    });
  }

  /* ---------- 1号機: 状態から鳴らす(app.js の render() から) ---------- */
  var prev = null, lastT = 0, rodStill = 0, quietUntil = 0;
  function runList(bs) {
    var o = {};
    if (!bs) return o;
    (bs.mcp || []).forEach(function (m, i) { o['mcp' + i] = !!(m && m.run); });
    (bs.fw || []).forEach(function (m, i) { o['fw' + i] = !!(m && m.run); });
    (bs.cp || []).forEach(function (r, i) { o['cp' + i] = !!r; });
    (bs.cw || []).forEach(function (r, i) { o['cw' + i] = !!r; });
    if (bs.eccs) { bs.eccs.p.forEach(function (r, i) { o['eccs' + i] = !!r; }); var dd = bs.eccs.d || {}; o.dsl = !!(dd.run && (dd.ts == null || dd.ts >= 0.5)); o.dslBrk = !!(dd.run && (dd.brk || dd.brk === undefined)); }
    return o;
  }
  // 押ボタンで動かした機器の始動・停止(続けて押しても、押した数だけ遮断器が鳴る。起動・停止の長い音は 0.3 秒に 1 つ)
  var devT = 0, startT = -1e9;
  function devSound(on) {
    var now = performance.now(); if (now - devT < 90) return; devT = now;
    if (now < quietUntil) { one(pick('brk', BRK), 0.6); if (on && now - startT > 300) { startT = now; one('fan_start', 0.2); } } else pumpSounds(on ? 1 : 0, on ? 0 : 1);
  }
  function pumpSounds(started, stopped) {
    var now = performance.now();
    if (now < quietUntil || !(started || stopped)) return;
    one(pick('brk', BRK), 0.6);
    if (started) { startT = now; one('fan_start', 0.2); } else one('fan_stop', 0.16);
    quietUntil = now + 300;
  }
  /* 電動機の運転音: 1 台ずつ、回っている間ずっと鳴らす(2026-12-28 ユーザーの指摘「ポンプが起動音のみで、その後の音が再生されない」)。
   * 大きさと高さは回転に合わせる(始動音の後ろに重なって立ち上がり、止めると惰性で下がって消える)。高さは台ごとに少し違える。
   * 起動した台は 20 秒はっきり聞かせ、その後 30 秒でほかの台と同じ大きさに落ち着く。台数が増えても全体が大きくなりすぎないよう、1 台の分を減らす */
  var RUN = {}, RUN_G = 0.17;
  function motors(list, dt, fresh) {
    var now = performance.now(), n = 0, id; for (id in list) if (list[id] > 0.05) n++;
    var share = RUN_G / Math.max(1, Math.sqrt(n / 3));
    for (id in list) if (!RUN[id]) RUN[id] = { a: fresh ? list[id] : 0, up: fresh ? -1e9 : now, r: 0 };
    for (id in RUN) {
      var m = RUN[id], s = list[id] || 0; if (fresh) { m.a = s; m.up = -1e9; } else if (s > 0.05 && m.a <= 0.02) m.up = now;
      m.a += Math.max(-dt / 2.5, Math.min(dt / 3.5, s - m.a));
      var age = (now - m.up) / 1000, k = age < 20 ? 1 : age < 50 ? (50 - age) / 30 : 0, g = (share + (RUN_G - share) * k) * Math.pow(Math.max(0, m.a), 1.5);
      if (!m.tone) { var h = 0; for (var i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 997; m.tone = 0.86 + 0.3 * h / 997; }
      var r = m.tone * (0.6 + 0.4 * m.a), o = { file: 'fan_low_loop', tau: 0.6 }; if (Math.abs(r - m.r) > 0.01 || !loops['run:' + id]) o.rate = m.r = r;
      loop('run:' + id, g, o);
      if (!s && m.a <= 0.01) { loop('run:' + id, 0, o); delete RUN[id]; }
    }
  }
  function running() {
    var o = window.PPDrive && PPDrive.runs ? PPDrive.runs() : {};
    if (PLANT === 'pwr' && window.PPSpin && PPSpin.now) for (var i = 0; i < 4; i++) { var v = PPSpin.now('rcp' + i); if (v > 0.01) o['rcp' + i] = v; }   // RCP の回転は js/spin.js が持っている
    if (PLANT === 'bwr' && gsim && gsim.rcicRun) o.rcic = 1;   // RCIC はタービン動
    return o;
  }
  function mpGuest() { return !!(window.PPSHooks && PPSHooks.isGuest && PPSHooks.isGuest()); }
  function rods(ins, dt, wasIns) {
    // 群ごとの位置の並びで受ける。平均で見ると、1 つの群だけ動いた時に気づかない(2026-12-28 ユーザーの指摘「制御棒の動作音がない号機がある」)
    var rate = 0; if (dt > 0) ins.forEach(function (x, i) { if (typeof x === 'number' && typeof wasIns[i] === 'number') rate = Math.max(rate, Math.abs(x - wasIns[i]) / dt); });
    if (rate > 0.0004) { rodStill = 0; driveStart(); } else if (drv && (rodStill += dt) >= (mpGuest() ? 0.6 : 0.4)) driveStop();   // 遅い動きで、鳴る・止まるを繰り返さない(2026-12-31)。マルチプレイの参加者には値が 0.2 秒ごとに届くので、次の値を待ってから止める
  }
  // 盤から動かす棒の、群ごとの位置
  function rodList(s) {
    var g = s.rodGroups;
    switch (PLANT) {
      case 'rbmk': return [s.rodInsertion].concat(g ? Object.keys(g).map(function (k) { return g[k]; }) : []);
      case 'pwr': return [s.shutdownBankInsertion].concat(s.rodBanks ? ['A', 'B', 'C', 'D'].map(function (k) { return s.rodBanks[k] / 228; }) : [s.rodInsertion]);
      case 'bwr': return [s.rodGroupA, s.rodGroupB];
      case 'bn800': return [s.ks * 4, s.rs];   // SHR の「低」は 0.0002/秒。自動で少しずつ動く RR では鳴らさない
      case 'candu6': return (s.adjBank || []).concat(s.mca || [], s.sds1);
      case 'vver1200': return s.rod || [];
      case 'gthtr300': return [s.rodIn, s.rodOut];
    }
    return [];
  }
  var rbState = null;   // 計器の音(js/instr-sound.js)に渡す 1号機の状態
  function rbRuns(bs) { var o = running(), sp = bs && bs.spd || {}; Object.keys(sp).forEach(function (k) { if (!/^(dsl|dg|diesel|gland)/.test(k) && sp[k] > 0.01) o['rb' + k] = sp[k]; }); return o; }
  function update(s, bs, info) {
    rbState = s;
    var now = performance.now(), dt = lastT ? Math.min(0.5, (now - lastT) / 1000) : 0; lastT = now;
    var cur = { brk: !!(bs && bs.tb && bs.tb.brk), run: runList(bs), ins: rodList(s), eccsV: bs && bs.eccs ? bs.eccs.vPos || 0 : 0,
      dump: bs ? bs.dumpFrac || 0 : 0, msiv: !!info.msiv, p: s.drumPressureMPa, sv: prev ? prev.sv : s.drumPressureMPa > 8.3, simT: s.t };
    // 最初と、初期条件を読み直した・保存から読んだ時(模擬の時刻が戻った時)は、変わった物の音を鳴らさない
    // DG は回っている間ずっと鳴らす(2026-12-07 ユーザーの指示)。変わり目を聞き逃しても、ここで状態に合わせる
    if (!ctx || ctx.state !== 'running' || !prev || info.reset || s.t < prev.simT - 1e-6) { prev = cur; if (dg && !cur.run.dsl) dgSet(false); else if (!dg && cur.run.dsl) dgSet(true, 0, true); motors(rbRuns(bs), 0, true); return; }
    if (cur.brk !== prev.brk) one(pick('brk', BRK), 0.9);
    var started = 0, stopped = 0;
    Object.keys(cur.run).forEach(function (k) {
      if (k === 'dsl' || k === 'dslBrk' || prev.run[k] === undefined || cur.run[k] === prev.run[k]) return;
      if (cur.run[k]) started++; else stopped++;
    });
    pumpSounds(started, stopped);
    // DG: 起動指令から 0.5 秒(始動空気弁が開いて回り始める時)に起動の音、約 10 秒で発電機の遮断器が入る音。止める時は遮断器が切れる音
    if (cur.run.dslBrk !== prev.run.dslBrk && prev.run.dslBrk !== undefined) one(pick('brk', BRK), 0.6);
    if (cur.run.dsl !== prev.run.dsl) dgSet(cur.run.dsl);
    else if (cur.run.dsl && !dg) dgSet(true, 0, true);
    else if (!cur.run.dsl && dg) dgSet(false);
    if ((cur.eccsV > 0.02 && prev.eccsV <= 0.02) || (cur.dump > 0.05 && prev.dump <= 0.05) || (cur.msiv && !prev.msiv)) one(pick('flow', FLOW), 0.5);
    if (!cur.sv && cur.p > 8.3) { cur.sv = true; one('safety_valve_01', 0.7); } else if (cur.sv && cur.p < 8.0) cur.sv = false;
    rods(cur.ins, dt, prev.ins);
    var want = {};
    if (info.buzzer) (info.unackIds || []).forEach(function (id) { want[id] = ALM[id] || (id.indexOf('EQ_') === 0 ? ALM.EQ : ALM.OTHER); });
    var mvb = blinking('.mv'); if (info.buzzer) Object.keys(mvb).forEach(function (id) { want[id] = winSound(id, mvb[id]); });
    alarms(want);
    var nM = 0; for (var i = 0; i < 8; i++) if (cur.run['mcp' + i]) nM++;
    var rpm = bs && bs.tb ? bs.tb.rpm || 0 : 0, mw = s.electricMW || 0;
    var nO = 0; Object.keys(cur.run).forEach(function (k) { if (k !== 'dsl' && k !== 'dslBrk' && !/^mcp/.test(k) && cur.run[k]) nO++; });
    loop('fan_high_loop', 0.12 * Math.sqrt(nM), { tau: 1.5 });
    motors(rbRuns(bs), dt);
    // 場内の音は、回っている機器がある分だけ(2026-12-27 ユーザーの指摘「冷態でタービンの環境音が鳴るのはおかしい」。前は止まっていても鳴っていた)
    var rf1 = Math.min(1, rpm / 3000);
    loop('machine_room_loop', 0.1 * Math.min(1, Math.max(rf1, (nM + nO) / 6)), { tau: 1.5 });
    loop('generator_loop', 0.2 * rf1);
    loop('transformer_loop', cur.brk ? 0.08 + 0.1 * Math.min(1, mw / 1000) : 0);
    loop('water_room_loop', info.view === 'feed' ? 0.16 * Math.min(1, nO / 3) : 0);
    loop('machine_cycle_loop', info.turb ? 0.12 * rf1 : 0);
    prev = cur;
  }

  /* ---------- 2・3・8〜10号機: 計算の状態と盤を見て鳴らす ---------- */
  var gsim = null, gprev = null, gT = 0, silenced = false, blinkSeen = {}, bzWas = null;
  var gPendStart = null, gPendStop = null;   // 数値キー(台数)で数えた最後の始動・停止の模擬時刻。.stat(運転の窓)の遅れた変化を同じ機器の二重数えにしないため
  function wrapStep() {
    if (SIM710) { try { if (typeof window[SIM710] === 'function') gsim = window[SIM710](); } catch (e) {} return; }
    var A = [window.PowerPlantSimPWR, window.PowerPlantSimBWR, window.PowerPlantSimSteam, window.PowerPlantSimGTCC, window.PowerPlantSimHydro];
    A.forEach(function (a) {
      var C = a && (a.Simulator || a.SteamSim || a.HydroSim), P = C && C.prototype;
      if (!P || P.__ppsSnd) return;
      P.__ppsSnd = true; var st = P.step;
      P.step = function () { gsim = this; return st.apply(this, arguments); };
    });
  }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
  function genericState() {
    var s = gsim.getState(), bd = boardEl();
    var o = { t: num(s.t), rod: rodList(s),
      rpm: num(s.speedRpm != null ? s.speedRpm : (s.turbineRpm != null ? s.turbineRpm : s.rpm)),
      mw: num(s.electricMW != null ? s.electricMW : (s.grossMW != null ? s.grossMW : (s.netMW != null ? s.netMW : s.elecMW))),
      brk: !!(s.brk || s.synchronized || s.breakerClosed || s.gridConnected || s.genBreakerClosed || (s.electricMW > 1 && !s.turbineTripped)),
      run: {}, nRun: 0, alm: {} };
    // 回っている機器: 盤の「運転」の窓(点灯)と、台数の値
    if (bd) [].forEach.call(bd.querySelectorAll('.stat'), function (e, i) { var on = e.classList.contains('on') && !e.classList.contains('blink'); o.run['st' + i] = on; if (on) o.nRun++; });
    ['pumpsRunning', 'recircLoopsRunning', 'feedPumpsRunning', 'fansRunning', 'millsRunning', 'unitsOnline'].forEach(function (k) {
      if (typeof s[k] === 'number') { o.run[k] = s[k]; o.nRun += s[k]; }
    });
    o.rcFast = s.recircPumpFast && s.recircPumpOn ? [0, 1].map(function (i) { return !!(s.recircPumpFast[i] && s.recircPumpOn[i]); }) : null;   // 3号機 再循環ポンプの高速
    o.mdbfp = !!s.mdbfpRunning; o.hasRpm = s.speedRpm != null || s.turbineRpm != null || s.rpm != null; o.tripped = !!(s.turbineTripped || s.tgTripped);
    if (SIM710) {
      // 4〜7号機: ポンプ類の運転(配列)と台数、制御棒、警報は計算の値から
      ['pumpOn', 'pump2On', 'cwOn', 'ahx', 'sdcOn', 'rhrOn'].forEach(function (k) {
        if (Array.isArray(s[k])) s[k].forEach(function (v, i) { o.run[k + i] = !!v; if (v) o.nRun++; });
        else if (typeof s[k] === 'boolean') { o.run[k] = s[k]; if (s[k]) o.nRun++; }
      });
      ['feedPumps', 'feedOn'].forEach(function (k) { if (typeof s[k] === 'number') { o.run[k] = s[k]; o.nRun += s[k]; } });
      var ls = window.PPPut && PPPut.packUn ? PPPut.packUn().main : null;   // 盤と同じ、確認していない警報(js/put.js)
      Object.keys(ls || {}).forEach(function (k) { o.alm[k] = !!(ALM[k] && ALM[k].heavy); });
      var known = window.PPPut && PPPut.latches && PPPut.latches.main ? PPPut.latches.main.ids() : [];
      var ex = {};
      if (s.alarms && typeof s.alarms === 'object') Object.keys(s.alarms).forEach(function (k) { if (s.alarms[k] && known.indexOf(k) < 0) ex[k] = 1; });
      o.extraAlm = ex;
    }
    // 警報窓: 点滅している(確認していない)窓
    var bl = blinking(SIM710 ? '.mv' : '#alarms > *, #annunGrid > *, #almGrid > *, .mv'); Object.keys(bl).forEach(function (k) { o.alm[k] = bl[k]; });
    var ns = window.PPDrive ? window.PPDrive.noise() : null; o.dg = !!(ns && ns.dg); if (ns) o.nRun += 0.25 * ns.n;   // 補機盤の電動機・非常用ディーゼル(js/drive.js)
    o.flow = num(s.totalFlowM3s != null ? s.totalFlowM3s : 0);
    o.burning = !!s.burning;
    return o;
  }
  function genericTick() {
    if (SIM710) wrapStep();   // 初期条件を選び直すと計算が作り直されるので、毎回今の物を見る
    if (!gsim || !ctx || ctx.state !== 'running') return;
    var now = performance.now(), dt = gT ? Math.min(0.5, (now - gT) / 1000) : 0; gT = now;
    var cur;
    try { cur = genericState(); } catch (e) { return; }
    var hs = histSig();
    if (!gprev || cur.t < gprev.t - 1e-6 || gprev.sim !== gsim) { cur.sim = gsim; gprev = cur; blinkSeen = {}; histSeen = hs; extraSeen = cur.extraAlm || {}; gPendStart = gPendStop = null; if (cur.dg !== !!dg) dgSet(cur.dg, 0, true); motors(running(), 0, true); return; }   // 初期条件を読み直した時は鳴らさない
    cur.sim = gsim;
    if (cur.brk !== gprev.brk) one(pick('brk', BRK), 0.9);
    if (cur.dg !== !!dg) dgSet(cur.dg);
    // 始動・停止は 2 つの見方で入る: 計算の台数(指令と同時に変わる)と、盤の運転の窓 .stat(回り上がり・回り下がりが済んでから変わる)。
    // 同じ機器の始動が両方から来ると pumpSounds が 2 回鳴る(押した時と、実際に回り始めた時)ので、数えるのは台数の方を主とし、
    // .stat の変化は「直近の台数の変化の知らせ(確認)」なら数えない。窓は回り上がりの時定数(最大 8 秒、95% まで約 24 秒)より長く取る。
    // 停止側の窓は、ランプが指令と同時に点滅へ変わるので、順番のずれを吸う短さでよい。
    var numStarted = 0, numStopped = 0, statStarted = 0, statStopped = 0;
    Object.keys(cur.run).forEach(function (k) {
      var a = gprev.run[k], b = cur.run[k]; if (a === undefined || a === b) return;
      if (typeof b === 'number') { if (b > a) numStarted++; else numStopped++; }
      else if (b) statStarted++; else statStopped++;
    });
    if (numStarted) gPendStart = cur.t;
    if (numStopped) gPendStop = cur.t;
    var started = numStarted + ((statStarted && (gPendStart === null || cur.t - gPendStart > 45)) ? statStarted : 0);
    var stopped = numStopped + ((statStopped && (gPendStop === null || cur.t - gPendStop > 5)) ? statStopped : 0);
    // 汽力のボイラ点火は専用の点火音を鳴らし、その tick で増えた started(ミル・バーナ)はポンプ始動音にしない
    var ignited = PLANT === 'steam' && cur.burning && !gprev.burning;
    if (ignited) one('boiler_ignite', 0.5);
    if (!ignited) pumpSounds(started, stopped);
    if (cur.mdbfp && !gprev.mdbfp) one('machine_start', 0.4);
    // 3号機 再循環ポンプの低速 → 高速: 低周波 MG の遮断器が開き、主の遮断器が入って回り上がる音。高速 → 低速は遮断器の音だけ(2026-12-12)
    if (cur.rcFast && gprev.rcFast) for (var ri = 0; ri < 2; ri++) {
      if (cur.rcFast[ri] && !gprev.rcFast[ri]) { one(pick('brk', BRK), 0.6); one('fan_to_high', 0.2); }
      else if (!cur.rcFast[ri] && gprev.rcFast[ri] && cur.run.recircLoopsRunning === gprev.run.recircLoopsRunning) one(pick('brk', BRK), 0.6);
    }
    rods(cur.rod, dt, gprev.rod);
    // 新しく点滅した窓があれば、ブザーを止めていても鳴らし直す
    // 盤の「ブザー止」の状態に合わせる(マルチのほかの人が止めた時も)。段が上がった時(黄 → 赤)も鳴らし直す
    var bz = null; try { bz = typeof buzzerSilenced !== 'undefined' ? buzzerSilenced : typeof ui !== 'undefined' && ui && typeof ui.buzzerSilenced === 'boolean' ? ui.buzzerSilenced : null; } catch (e) {}
    if (bz === true && bzWas === false) silenced = true; else if (bz === false && bzWas === true) silenced = false; bzWas = bz;
    var hasNewTile = false;
    Object.keys(cur.alm).forEach(function (id) { var k = cur.alm[id] ? 2 : 1; if (!(blinkSeen[id] >= k)) { silenced = false; hasNewTile = true; } blinkSeen[id] = k; });
    Object.keys(blinkSeen).forEach(function (id) { if (!(id in cur.alm)) delete blinkSeen[id]; });
    // タイルを持たない履歴のみ警報・エンジン警報が新しく入った時は単発通知音(ピポッ)を鳴らす
    var newHist = cur.t >= 2 && hs && hs !== histSeen;
    var newExtra = cur.t >= 2 && cur.extraAlm && Object.keys(cur.extraAlm).some(function (k) { return !extraSeen[k]; });
    if ((newHist || newExtra) && !hasNewTile) notice();
    histSeen = hs; extraSeen = cur.extraAlm || {};
    var want = {};
    if (!silenced) Object.keys(cur.alm).forEach(function (id, i) {
      var a = winSound(id, cur.alm[id]); if (a) want[id] = a;
    });
    alarms(want);
    // 背景の音
    var rpmN = { steam: 3000, gtcc: 3000, pwr: 1800, hydro: 360, bn800: 3000, candu6: 1800, vver1200: 3000, gthtr300: 3600 }[PLANT] || 1500;
    // PWR・BWR の計算は回転数を持たないので、補機の計算(bop.tb.rpm、盤の回転数の窓と同じ値)を見る
    var tbr = null; try { tbr = typeof bop !== 'undefined' && bop && bop.tb && typeof bop.tb.rpm === 'number' ? bop.tb.rpm : null; } catch (e) {}
    if (PLANT === 'bwr') rpmN = 1800;
    var rf = cur.hasRpm ? Math.min(1, cur.rpm / rpmN) : tbr !== null ? Math.min(1, tbr / rpmN) : (cur.tripped ? 0 : 1), mwN = { pwr: 1150, bwr: 1100, steam: 600, gtcc: 840, hydro: 1950, bn800: 880, candu6: 728, vver1200: 1200, gthtr300: 275 }[PLANT] || 1000;
    loop('machine_room_loop', 0.1 * Math.min(1, Math.max(rf, cur.nRun / 6)), { tau: 1.5 });
    loop('fan_high_loop', Math.min(0.2, 0.04 * Math.sqrt(Math.max(2, cur.nRun))), { tau: 1.5 });   // 建屋の換気は、機器が全部止まっている冷態でも回っている(8号機の冷態だけ無音だった。2026-12-29 ユーザーの指摘)
    motors(running(), dt);
    loop('generator_loop', 0.2 * rf);
    loop('transformer_loop', cur.brk ? 0.08 + 0.1 * Math.min(1, cur.mw / mwN) : 0.04);   // 並列前も、所内へ受電している起動変圧器のうなり
    if (PLANT === 'gtcc' || PLANT === 'gthtr300') loop('fan_low_loop', 0.22 * rf, { rate: 0.6 + 0.8 * rf, tau: 1.0 });            // ガスタービンの吸気・圧縮機
    if (PLANT === 'steam') loop('boiler_burn', cur.burning ? 0.13 : 0, { tau: 1.5 });              // ボイラの燃焼音
    if (PLANT === 'hydro') loop('water_room_loop', 0.24 * Math.min(1, Math.sqrt(Math.abs(cur.mw) / mwN)));             // 水車・水路の水
    gprev = cur;
  }
  if (PLANT !== 'rbmk') {
    wrapStep(); setTimeout(wrapStep, 0);
    setInterval(genericTick, 100);
    // A-04: ブザー止は画面文言に依存せず固定ID(全号機共通)で判定し、押下直後に消音する
    var BUZZER_IDS = { buzOff: 1, buzzerBtn: 1, bBuzz: 1, btnBuzzer: 1, buzBtn: 1 };
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button'); if (!b) return;
      var t = (b.textContent || '').replace(/\s+/g, '');
      if (BUZZER_IDS[b.id] || b.getAttribute('data-action') === 'buzzer' ||
          /ブザー止|BUZZER|MUTE|ЗВОНОК|СИРЕН|ЗУММЕР|БЕЗЗВУКА|ТИХО/i.test(t)) {
        silenced = true;
        alarms({});
      }
    }, true);
  }

  /* ---------- 音量 ---------- */
  function setLevel(n) {
    var prevLevel = level;
    level = n; try { localStorage.setItem('pps-snd', String(n)); localStorage.setItem('pps-rbmk-snd', String(n)); } catch (e) {}
    if (master) { master.gain.setTargetAtTime(LEVELS[n], ctx.currentTime, 0.05); almBus.gain.setTargetAtTime(LEVELS[n], ctx.currentTime, 0.05); }
    log({ ev: 'vol', g: LEVELS[n] });
    // A-02: 音量「切」から復帰した時、未確認・未消音の有効な断続警報を即座に再評価する
    if (LEVELS[prevLevel] === 0 && LEVELS[n] > 0) {
      Object.keys(lastWant).forEach(function (id) { delete almNext[id]; });
      if (Object.keys(lastWant).length) alarms(lastWant);
    }
  }
  log({ ev: 'vol', g: LEVELS[level] });
  // 2・3・8〜10号機の設定のウィンドウに音量の行を足す(1号機は #settings の行がそのまま出る)
  function addVolumeRow() {
    if (!window.PPSWin || !PPSWin.addSettingsRow || document.querySelector('[data-snd]')) return;
    PPSWin.addSettingsRow(function (T) {
      var row = document.createElement('div'); row.className = 'w7row';
      var lab = document.createElement('span'); lab.className = 'w7l'; lab.textContent = T('音量', 'Volume', 'Громкость'); row.appendChild(lab);
      var names = [['切', 'Off', 'Выкл'], ['小', 'Low', 'Тихо'], ['中', 'Mid', 'Средн.'], ['大', 'High', 'Громко']], rs = [];
      var grp = document.createElement('span'); grp.className = 'w7grp'; grp.setAttribute('role', 'radiogroup'); grp.setAttribute('aria-label', T('音量', 'Volume', 'Громкость'));
      names.forEach(function (nm, i) {
        var l = document.createElement('label'); l.className = 'w7r';
        var r = document.createElement('input'); r.type = 'radio'; r.name = 'ppsVol'; r.checked = i === level; r.setAttribute('data-w7key', 'vol:' + i);
        var ic = document.createElement('i'), t = document.createElement('span'); t.textContent = T(nm[0], nm[1], nm[2]);
        r.addEventListener('change', function () { if (r.checked) setLevel(i); });
        l.appendChild(r); l.appendChild(ic); l.appendChild(t); grp.appendChild(l); rs.push(r);
      });
      row.appendChild(grp);
      return { g: 'snd', el: row, sync: function () { rs.forEach(function (r, i) { r.checked = i === level; }); } };
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addVolumeRow); else setTimeout(addVolumeRow, 0);

  // AZ-5・スクラムのカバーの音: 開く=持ち上げてヒンジが止まる「カタッ」、閉じる=倒れて当たる「パタン」
  function cover(open) {
    unlock(); if (!ready()) return;
    var t = ctx.currentTime + (open ? 0.48 : 0.36), len = 0.06, n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = open ? 2400 : 1300; f.Q.value = 1.4; g.gain.value = open ? 0.35 : 0.55;
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  var cauHold = false, cauWait = false;
  var api = {
    // js/instr-sound.js(計数音・記録計)が使う: 音を出せる時だけ返す。simState は今の計算の状態
    bus: function () { return ready() ? { ctx: ctx, out: master } : null; }, simState: function () { return PLANT === 'rbmk' ? rbState : gsim && gsim.getState(); }, log: log,
    update: update,
    caution: function () { if (cauHold) cauWait = true; else one(pick('beep', BEEP), 0.5); window.dispatchEvent(new Event('pps-deny')); },   // 押した操作ができない時。pps-deny は切替スイッチを回さないため(js/ctlsw.js)
    // 回している途中の注意音は、つまみが止まる所へ入って「ガチッ」と鳴ったあとに鳴らす(制御棒のスイッチ。js/ctlsw.js)
    holdCaution: function (on) {
      if (on) { cauHold = true; return; }
      cauHold = false; if (!cauWait) return; cauWait = false; setTimeout(function () { one(pick('beep', BEEP), 0.5); }, 120);
    },
    notice: notice,       // 履歴のみ警報の単発通知音(⑤ ピポッ)
    test: almTest,        // 警報の試験(本番と同じ道・同じ大きさ)
    beep: function () {                                                // 配管操作の盤の弁の四角を押した時の「ピッ」
      var c = audio(); if (!c || !ready()) return;
      var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = 'square'; o.frequency.value = 2350;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.004); g.gain.setValueAtTime(0.07, t + 0.07); g.gain.linearRampToValueAtTime(0, t + 0.08);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.09);
    },
    // 動き始めの音(js/drive.js から): 電動機は遮断器が入る音+回り始める音、止めた時は遮断器が切れる音+回り下がる音。弁は盤では聞こえないので鳴らさない
    dev: function (kind, on) { if (kind !== 'motor' || !ready()) return; if (on) gPendStart = gprev ? gprev.t : 0; else gPendStop = gprev ? gprev.t : 0; devSound(on); },
    click: function () { unlock(); mclick(false); },
    sw: function (g) { unlock(); if (ready()) swPlay(pick('swr', SWR), g); },   // 切替スイッチ・ピストル形のつまみが止まる所へ入った時の「ガチャッ」(js/ctlsw.js)
    push: function () { if (ready()) swPlay(pick('sw', SWB)); },   // ほかの人が押ボタンを押した時(js/multiplayer.js)
    unlock: unlock,   // メニューの「起動」を押した時に、メニューから呼ぶ(js/play-host.js。盤の中をクリックしなくても音が出るように)
    cover: cover, dg: dgSet,
    __loops: function () { var o = {}; Object.keys(loops).forEach(function (k) { if (loops[k].want > 0) o[k] = loops[k].want; }); return o; },   // 点検用: いま鳴っている続きの音と大きさ
    level: function () { return level; }, setLevel: setLevel, physical: physical
  };
  window.PPSSound = api;
  window.RbmkSound = api;   // 1号機の今のコード(app.js・azcover.js・rbmk-pipe.js)はこの名前で呼ぶ
})();
