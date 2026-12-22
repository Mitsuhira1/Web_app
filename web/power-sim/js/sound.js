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

  var ctx = null, master = null, cache = {}, decoded = {};
  function audio() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
      ctx = new AC(); master = ctx.createGain(); master.gain.value = LEVELS[level];
      // 警報がいくつも重なった時に音が割れないよう、全体の大きさを抑える物を通す
      var comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.knee.value = 6; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.25;
      master.connect(comp); comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(function () {});
    return ctx;
  }
  var SWB = ['switch_01', 'switch_02', 'switch_06', 'switch_07'];
  var SWR = ['switch_01', 'switch_06'];   // 切替スイッチ・ピストル形の開閉器の音(2026-12-12 ユーザーの指示: switch_02・07 は軽く聞こえるので除く。押ボタンは SWB の 4 つのまま)
  // 音はブラウザの決まりで、最初に押すか鍵を打つまで出せない。その時に用意する(押した時に読みに行くと最初の 1 回が遅れるので先に読む)
  // 最初に鳴る音(押ボタン・注意ビープ・遮断器)を先に読んでおく(初回に鳴るのが遅れないように)
  function unlock() { if (audio()) { SWB.forEach(function (n) { buf(file(n, 1)); }); BEEP.concat(BRK).forEach(function (n) { buf(file(n)); }); if (PLANT === 'steam') { buf(file('boiler_ignite')); buf(file('boiler_burn', 1)); } } }
  ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, unlock, true); });
  // ほかのタブを見ている間も鳴らし続ける。止められていたら戻った時に鳴らし直す
  document.addEventListener('visibilitychange', function () { if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {}); });

  function file(name, kind) { return BASE + name + (kind ? '.wav' : '.mp3'); }
  var failInfo = {};   // url -> { count, until }
  var MAX_RETRIES = 6;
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
      L.g.gain.value = 0; L.g.connect(master);
      log({ ev: 'loop', name: name, file: snd, r: L.rate, tau: tau, g: gain });
      buf(file(snd, 1)).then(function (b) {
        if (loops[name] !== L || L.stopped) return;
        L.src = ctx.createBufferSource(); L.src.buffer = b; L.src.loop = true;
        if (L.rate) L.src.playbackRate.value = L.rate;
        L.src.connect(L.g);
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
  var UI_IN = '#simbar,.w7,#w7host,#w7Tasks,#tabs,.tabs,.tabbar,#settings,#setPop,#mpPanel,[data-ui],.modal,[role="dialog"],.dcs-top,.dcs-tab';   // 保存・読込の窓(.modal)も盤の外(2026-12-12 ユーザー「上の UI でボタン音が鳴る」)
  var UI_BTN = '[data-ic],.icbtn,.tabbtn,.tab,.rec-data-btn,.langbtn,.setbtn,.setopt,#menuBtn,[role="tab"],[id^="tab"]';
  function physical(b) {
    if (!b || b.disabled || b.tagName !== 'BUTTON') return false;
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
    if (b && b.id === 'menuBtn') return;
    // 切替スイッチ・ピストル形は、押した時でなく、つまみが止まる所へ入った時に js/ctlsw.js が鳴らす(PPSSound.sw。2026-12-12 ユーザーの指示)
    if (e.target.closest && e.target.closest('.pps-sel,.pps-pistol')) return;
    // 系統盤の弁・ポンプの四角(.vt)は js/rbmk-pipe.js の tap() が「ピッ」を鳴らすので、ここでは鳴らさない(二重に鳴らないように)
    if (e.target.closest && e.target.closest('.vt')) return;
    // その時押せないボタン(nogo)は、クリック音ではなく、ボタンの音+注意ビープ(ピピピ)を押した瞬間に出す(2026-12-09 ユーザーの仕様指示)
    if (b && !b.disabled && b.classList.contains('nogo')) { if (physical(b)) swPlay(pick('sw', SWB)); if (ready()) one(pick('beep', BEEP), 0.5); return; }
    if (physical(b)) {
      swPlay(pick('sw', SWB));
      return;
    }
    // 盤のボタンでない所: 押せる物(ボタン・リンク・入力・スイッチ類)を押した時だけクリック音。
    // 表示灯・盤の地・無効(disabled)のボタンなど、押せない所は無音(2026-12-09 ユーザーの指摘「表示灯なら押せるのが問題」)
    var ui = e.target.closest && e.target.closest('button,a,select,input,label,summary,[role="button"],[role="tab"],[role="option"],.w7-tb,.pps-sel,.pps-pistol,.pps-guard,.azcover');
    if (ui && !(ui.tagName === 'BUTTON' && ui.disabled)) mclick(false);
  }
  // 音は押した時だけ(2026-12-09 ユーザーの指示「クリック音は押したときのみ。離したときは不要」)。離した時の音は一切出さない
  document.addEventListener('pointerdown', press, true);
  document.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) press(e); }, true);

  /* ---------- 警報の音 ---------- */
  var ALM = {
    AZ5: { s: 'npp_alarm_01', loop: 1, g: 0.3 }, CORE_DAMAGE: { s: 'npp_alarm_02', loop: 1, g: 0.3 },
    PRESS_HIGH: { s: 'npp_alarm_03', loop: 1, g: 0.28 }, ORM_LOW: { s: 'npp_alarm_04', loop: 1, g: 0.28 },
    POWER_HIGH: { s: 'pp_alarm_01', loop: 1, g: 0.2 }, FUEL_TEMP_HIGH: { s: 'pp_alarm_02', loop: 1, g: 0.2 }, RAD_HI: { s: 'pp_alarm_03', loop: 1, g: 0.2 },
    LEVEL_LOW: { s: 'firealarm_01', every: 3.12, g: 0.3 }, FLOW_LOW: { s: 'firealarm_02', every: 3.12, g: 0.3 }, VOID_HIGH: { s: 'firealarm_03', every: 3.12, g: 0.3 },
    TG_TRIP: { s: 'firealarm_04', every: 3.12, g: 0.3 }, PUMP_LOW: { s: 'firealarm_05', every: 3.12, g: 0.3 }, ECCS_INJ: { s: 'firealarm_06', every: 3.12, g: 0.3 },
    VAC_LO: { s: 'firealarm_07', every: 3.12, g: 0.3 },
    // 段階警報(2026-12-15 原作の段階警報): 同じ系統の段は同じ音の高さ違い
    LVL_HI1: { s: 'firealarm_01', every: 3.12, g: 0.3, r: 1.12 }, LVL_HI2: { s: 'firealarm_01', every: 2.6, g: 0.3, r: 1.26 }, LVL_HI3: { s: 'firealarm_01', every: 2.2, g: 0.3, r: 1.41 },
    LVL_LO1: { s: 'firealarm_01', every: 3.12, g: 0.3, r: 0.89 }, LVL_LO3: { s: 'firealarm_01', every: 2.2, g: 0.3, r: 0.79 },
    DA_HI1: { s: 'warning_beep_03', every: 4, g: 0.3, r: 1.12 }, DA_HI2: { s: 'warning_beep_03', every: 3.2, g: 0.3, r: 1.26 }, DA_HI3: { s: 'warning_beep_03', every: 2.6, g: 0.3, r: 1.41 },
    RAD_HH: { s: 'pp_alarm_03', loop: 1, g: 0.22, r: 1.12 }, RAD_HHH: { s: 'pp_alarm_03', loop: 1, g: 0.24, r: 1.26 },
    ECCS_MAN: { s: 'firealarm_06', every: 4, g: 0.3, r: 0.84 },
    XE_HIGH: { s: 'warning_beep_01', every: 4, g: 0.3 }, HW_LO: { s: 'warning_beep_02', every: 4, g: 0.3 }, HW_HI: { s: 'warning_beep_02', every: 4, g: 0.3, r: 1.19 },
    DA_LO: { s: 'warning_beep_03', every: 4, g: 0.3 }, CST_LO: { s: 'warning_beep_03', every: 4, g: 0.3, r: 1.19 },
    COND_HI: { s: 'warning_beep_01', every: 5, g: 0.3, r: 0.84 }, HEPA_DP: { s: 'warning_beep_01', every: 5, g: 0.3, r: 1.19 },
    FUEL_PEAK: { s: 'warning_beep_02', every: 6, g: 0.3, r: 0.84 }, BURN_LIM: { s: 'warning_beep_03', every: 6, g: 0.3, r: 0.84 },
    TB_VIB: { s: 'bell_01', every: 6, g: 0.3 }, TB_DEXP: { s: 'bell_01', every: 6, g: 0.3, r: 0.89 }, TB_BRG: { s: 'bell_01', every: 6, g: 0.3, r: 1.12 },
    // 核計装の軽い警報(前は ALM_OTHER で同じ音だった。2026-12-13 ユーザーが選んだ freesound の 2 つを切り分けた音)
    FLUX_HIGH: { s: 'beep_alarm_01', every: 4, g: 0.3 }, SUR_HIGH: { s: 'pc_beep_01', every: 5, g: 0.3 }, LOCAL_HIGH: { s: 'pc_beep_02', every: 4, g: 0.3 },
    DET_FAIL: { s: 'pc_beep_03', every: 4, g: 0.3 }, ROD_BLOCK: { s: 'pc_beep_04', every: 4, g: 0.3 }, PERIOD_SHORT: { s: 'pc_beep_05', every: 5, g: 0.3 },
    // 2026-12-22: ALM_OTHER で全部同じ音だった警報に、計算で作った警報音(tone_1〜9。番号は sound/更新予定警報音/ と同じ。tools/gen_alarm.py)を当てた。
    // 似た音(4 と 5、1 と 2)は同じ設備の警報どうしに。録音(電子レンジなど)は使わない(ユーザーの指示)
    CG_MOIST: { s: 'tone_1', every: 4, g: 0.3 }, GR_TEMP: { s: 'tone_2', every: 4, g: 0.3 }, DET_DEV: { s: 'tone_3', every: 4, g: 0.3 },
    DW_LO: { s: 'tone_4', every: 5, g: 0.3 }, DW_COND: { s: 'tone_5', every: 5, g: 0.3 }, ECP_DEV: { s: 'tone_6', every: 4, g: 0.3 },
    DG_OVSP: { s: 'tone_7', every: 4, g: 0.3 }, MU_FAIL: { s: 'tone_8', every: 5, g: 0.3 },
    GEN_EXC_HI: { s: 'tone_9', every: 4, g: 0.3 }, GEN_EXC_LO: { s: 'tone_9', every: 4, g: 0.3, r: 0.79 },
    // 同じ系統・同じ設備の警報の高さ違い(pH は導電率、バイパスは HEPA 差圧の音)
    PH_LO: { s: 'warning_beep_01', every: 5, g: 0.3, r: 0.71 }, HEPA_BYP: { s: 'warning_beep_01', every: 5, g: 0.3, r: 1.33 }
  };
  var ALM_EQ = { s: 'bell_01', every: 8, g: 0.28, r: 0.79 }, ALM_OTHER = { s: 'warning_beep_03', every: 6, g: 0.28, r: 0.71 };
  // 2・3・8〜10号機の警報窓: 赤(トリップ・スクラムなど)は重い警報、黄は火災報知の音を窓ごとに変えて鳴らす
  // 2・3・8〜10号機の警報窓の音。窓ごとに決まった音を割り当て、同じ号機の違う警報が同じ音にならないようにする(2026-12-13 ユーザーの指示
  // 「まったく違う警報に同じ音が使われてるのは問題」)。[赤(トリップ等)の時の音, 黄の時の音]。その色にならない窓は null。
  // リングハルス原発の録音(npp_alarm_*)は原子力の号機(1〜3号機)だけ。汽力・GTCC・揚水は使わない(2026-12-13 ユーザーの指示)。
  // キーは盤の窓の id
  var FA = function (n) { return 'firealarm_0' + n; }, WB = function (n) { return 'warning_beep_0' + n; };
  var WIN_SND = {
    // 2号機は窓が 12 → 16 → 20 枚に変わったので、並び順でなく窓の id で決める (2026-12-22。並び順のままで、トリップの音が真空低などに付き、トリップの窓は無音だった)
    pwr: {
      'pa-PRESS_HI': ['npp_alarm_03', FA(1)], 'pa-PRESS_LO': [null, FA(2)], 'pa-PZR_HI': [null, FA(3)], 'pa-PZR_LO': [null, FA(4)], 'pa-SG_LVL_LO': ['pp_alarm_01', FA(5)],
      'pa-SG_P_HI': ['pp_alarm_02', FA(6)], 'pa-RCS_FLOW_LO': [null, FA(7)], 'pa-PWR_HI': ['pp_alarm_03', WB(1)], 'pa-SG_LVL_HI': ['tone_3_loop', WB(2)], 'pa-VAC_LO': [null, WB(3)],
      'pa-TG_TRIP': ['npp_alarm_04', null], 'pa-RX_TRIP': ['npp_alarm_01', null], 'pa-SI_ACT': ['npp_alarm_02', null], 'pa-MSR_MOIST': [null, 'bell_01'], 'pa-AFD_DEV': [null, 'beep_alarm_01'],
      'pa-BUS_LO': [null, 'pc_beep_01'], 'pa-CST_LO': [null, 'pc_beep_02'], 'pa-RWST_CCW': [null, 'pc_beep_03'], 'pa-NIS_BLK': [null, 'pc_beep_04'], 'pa-SEAL_HI': [null, 'pc_beep_05']
    },
    bwr: {
      ann_pressHi: [null, FA(1)], ann_pressHiHi: ['npp_alarm_03', null], ann_lvlLo: [null, FA(2)], ann_lvlLoLo: ['npp_alarm_04', null],
      ann_lvlHi: [null, FA(3)], ann_flowLo: [null, FA(4)], ann_aprmHi: [null, FA(5)], ann_perShort: [null, FA(6)],
      ann_dwHi: ['npp_alarm_02', null], ann_spHi: [null, FA(7)], ann_crdLo: [null, WB(1)], ann_scramA: ['npp_alarm_01', null]
    },
    steam: {
      'al-lvlHH': ['pp_alarm_01', FA(1)], 'al-lvlLL': ['pp_alarm_02', FA(2)], 'al-dpH': ['pp_alarm_03', FA(3)], 'al-mtH': [null, FA(4)],
      'al-rtH': [null, FA(5)], 'al-furnH': [null, FA(6)], 'al-flame': ['tone_3_loop', null], 'al-fwL': [null, FA(7)],
      'al-shmH': [null, WB(1)], 'al-vibH': [null, WB(2)], 'al-vacL': [null, WB(3)], 'al-o2H': [null, 'bell_01']
    },
    gtcc: {
      alEgtHi: [null, FA(1)], alEgtHihi: ['pp_alarm_01', null], alGtTrip: ['pp_alarm_02', null], alTitHi: [null, FA(2)],
      alLvlLo: [null, FA(3)], alLvlHi: [null, FA(4)], alPrsHi: [null, FA(5)], alStmLo: [null, FA(6)],
      alVacLo: [null, FA(7)], alOilLo: [null, WB(1)], alFuelLo: [null, WB(2)], alStTrip: ['pp_alarm_03', null]
    },
    hydro: {
      'alm-pressH': [null, FA(1)], 'alm-pressHH': ['pp_alarm_01', null], 'alm-vibH': ['pp_alarm_02', null], 'alm-rough': [null, FA(2)],
      'alm-cav': [null, FA(3)], 'alm-upLow': [null, FA(4)], 'alm-upHigh': [null, FA(5)], 'alm-lowHigh': [null, FA(6)],
      'alm-over': ['pp_alarm_03', null], 'alm-tmpH': [null, FA(7)], 'alm-upEmpty': [null, WB(1)], 'alm-pumpNG': [null, WB(2)]
    }
  }[PLANT] || {};
  // 4〜7号機: 警報窓は計算の alarms から作る(盤の窓は点滅をクラスでなく消灯で表すため)。窓ごとに違う音を割り当てる。
  // 重い警報(盤で赤)は原子力の録音 npp_alarm → pp_alarm、軽い警報は火災報知・警告音・ベル・ビープの順。足りない分は同じ音の高さ違い。
  var ALM710 = {
    bn800: { list: 'N_HI N_HIHI PERIOD PERIOD_HIHI T_OUT_HI T_OUT_HIHI T_IN_HI FLOW_LO PUMP_TRIP NA_LVL_LO NA_LVL_HI COVER_HI SG_H2 SG_H2_HIHI STEAM_P_HI STEAM_P_LO SV TG_TRIP VAC_LO FEED_LO NA_FREEZE PAZ AZ AP NA_FIRE NA_LEAK2',
      heavy: 'AZ PAZ N_HIHI PERIOD_HIHI T_OUT_HIHI SG_H2_HIHI NA_LVL_LO NA_FIRE NA_LEAK2' },
    candu6: { list: 'N_HI ROP LOGRATE HT_P_HI HT_P_LO PZR_LVL_LO PZR_LVL_HI HT_FLOW_LO SG_LVL_LO SG_LVL_HI STEAM_P_HI STEAM_P_LO MOD_T_HI LRV SV VOID LZC_HI LZC_LO XE_OVR SETBACK STEPBACK TG_TRIP SDS1 SDS2',
      heavy: 'SDS1 SDS2 ROP LOGRATE HT_P_LO STEPBACK LRV' },
    vver1200: { list: 'N_HI PERIOD P1_HI P1_LO PZR_LVL_HI PZR_LVL_LO SUBCOOL_LO FLOW_LO SG_LVL_LO SG_LVL_HI STEAM_P_HI STEAM_P_LO PRV SV BRU_A BRU_K GR10_LO BORON_LO PZ2 PZ1 UPZ TG_TRIP HPI AZ',
      heavy: 'AZ PZ1 UPZ PERIOD P1_LO PRV HPI SUBCOOL_LO' },
    gthtr300: { list: 'N_HI PERIOD T_OUT_HI T_OUT_LO FUEL_HI GRAPH_HI P_HI P_LO FLOW_LO COMP_IN_HI REC_HI OVSP BYPASS INV_MOVE TANK_LO ROD_BLOCK SCS RSS TG_TRIP SCRAM',
      heavy: 'SCRAM RSS N_HI PERIOD FUEL_HI T_OUT_HI P_LO OVSP' }
  }[PLANT];
  var SIM710 = { bn800: 'bn800Sim', candu6: 'candu6Sim', vver1200: 'vverSim', gthtr300: 'gthtrSim' }[PLANT];
  var HEAVY710 = {}, SND710 = {};
  if (ALM710) (function () {
    var HS = ['npp_alarm_01', 'npp_alarm_02', 'npp_alarm_03', 'npp_alarm_04', 'pp_alarm_01', 'pp_alarm_02', 'pp_alarm_03', 'tone_3_loop', 'tone_6_loop'];
    var LS = ['firealarm_01', 'firealarm_02', 'firealarm_03', 'firealarm_04', 'firealarm_05', 'firealarm_06', 'firealarm_07',
      'warning_beep_01', 'warning_beep_02', 'warning_beep_03', 'bell_01', 'beep_alarm_01', 'pc_beep_01', 'pc_beep_02', 'pc_beep_03', 'pc_beep_04', 'pc_beep_05'];
    var hv = ALM710.heavy.split(' '), hi = 0, li = 0;
    hv.forEach(function (k) { HEAVY710[k] = 1; });
    hv.concat(ALM710.list.split(' ').filter(function (k) { return !HEAVY710[k]; })).forEach(function (k) {
      if (HEAVY710[k]) { var n = hi++; SND710[k] = { s: HS[n % HS.length], loop: 1, g: /^pp_alarm/.test(HS[n % HS.length]) ? 0.2 : 0.26, r: n < HS.length ? 1 : 1.19 }; }
      else { var m = li++; SND710[k] = { s: LS[m % LS.length], every: /^pc_beep|^beep/.test(LS[m % LS.length]) ? 4 : 3.12, g: 0.28, r: m < LS.length ? 1 : 1.19 }; }
    });
  })();
  function winSound(id, red) {
    if (SND710[id]) return SND710[id];
    var e = WIN_SND[id], f = e && (red ? (e[0] || e[1]) : (e[1] || e[0]));
    if (!f) return null;
    return /_loop$|^npp_alarm|^pp_alarm/.test(f) ? { s: f, loop: 1, g: /^pp_alarm/.test(f) ? 0.2 : 0.26 } : { s: f, every: 3.12, g: 0.28 };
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
  // 重い警報(npp_alarm_*。リングハルス原発の録音を切った物)は、同時に 1 つだけ鳴らす。
  // メルトダウンでは AZ-5・炉心損傷・圧力高などが一度に出て、同じサイレンがずれて重なり二重に聞こえた(2026-12-07 ユーザーの指摘)
  var SIREN = /^npp_alarm/, SIREN_PRI = ['CORE_DAMAGE', 'AZ5', 'PRESS_HIGH', 'ORM_LOW'];
  function oneSiren(want) {
    var ids = Object.keys(want).filter(function (id) { return SIREN.test(want[id].s); });
    if (ids.length >= 2) {
      // 今鳴っている物を続ける(鳴り直さない)。無ければ重い順、同じなら名前順
      var keep = ids.filter(function (id) { return loops['alm:' + id]; })[0] ||
        SIREN_PRI.filter(function (id) { return ids.indexOf(id) >= 0; })[0] || ids.sort()[0];
      ids.forEach(function (id) { if (id !== keep) delete want[id]; });
    }
    // R1-16: 同一音源ファイルへの同時重複予約を優先順で抑止する
    var bySound = {};
    Object.keys(want).sort().forEach(function (id) {
      var a = want[id], key = a.s + '|' + (a.r || 1);
      if (!bySound[key]) bySound[key] = [id];
      else bySound[key].push(id);
    });
    Object.keys(bySound).forEach(function (key) {
      var list = bySound[key];
      if (list.length < 2) return;
      var keep = list.filter(function (id) { return loops['alm:' + id] || almActive[id]; })[0] ||
        list.slice().sort(function (a, b) { return (want[b].g || 0) - (want[a].g || 0) || (a < b ? -1 : 1); })[0];
      list.forEach(function (id) { if (id !== keep) delete want[id]; });
    });
  }
  function alarms(want) {
    var w = Object.assign({}, want || {});
    oneSiren(w);
    lastWant = w;
    var now = performance.now();
    // 消音・解除された警報は連続・断続ともに即停止し、取得待ちもキャンセル(R1-12/A-01)
    Object.keys(loops).forEach(function (k) { if (k.indexOf('alm:') === 0 && !w[k.slice(4)]) loop(k, 0, { tau: 0.03 }); });
    Object.keys(almActive).forEach(function (id) { if (!w[id]) stopIntermittent(id); });
    Object.keys(almGen).forEach(function (id) { if (!w[id]) { almGen[id]++; delete almGen[id]; } });
    Object.keys(almNext).forEach(function (id) { if (!w[id]) delete almNext[id]; });
    if (!ready()) return;   // A-02: 音量切の間は almNext を進めない
    Object.keys(w).forEach(function (id) {
      var a = w[id];
      if (a.loop) {
        loop('alm:' + id, a.g, { file: a.s, rate: a.r, tau: 0.03 });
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
  function pumpSounds(started, stopped) {
    var now = performance.now();
    if (now < quietUntil || !(started || stopped)) return;
    one(pick('brk', BRK), 0.6);
    if (started) one('fan_start', 0.2); else one('fan_stop', 0.16);
    quietUntil = now + 300;
  }
  function rods(ins, dt, wasIns) {
    var rate = dt > 0 ? Math.abs(ins - wasIns) / dt : 0;
    if (rate > 0.0004) { rodStill = 0; driveStart(); } else if (drv && (rodStill += dt) >= 0.12) driveStop();
  }
  function update(s, bs, info) {
    var now = performance.now(), dt = lastT ? Math.min(0.5, (now - lastT) / 1000) : 0; lastT = now;
    var cur = { brk: !!(bs && bs.tb && bs.tb.brk), run: runList(bs), ins: s.rodInsertion, eccsV: bs && bs.eccs ? bs.eccs.vPos || 0 : 0,
      dump: bs ? bs.dumpFrac || 0 : 0, msiv: !!info.msiv, p: s.drumPressureMPa, sv: prev ? prev.sv : s.drumPressureMPa > 8.3, simT: s.t };
    // 最初と、初期条件を読み直した・保存から読んだ時(模擬の時刻が戻った時)は、変わった物の音を鳴らさない
    // DG は回っている間ずっと鳴らす(2026-12-07 ユーザーの指示)。変わり目を聞き逃しても、ここで状態に合わせる
    if (!ctx || ctx.state !== 'running' || !prev || info.reset || s.t < prev.simT - 1e-6) { prev = cur; if (dg && !cur.run.dsl) dgSet(false); else if (!dg && cur.run.dsl) dgSet(true, 0, true); return; }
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
    if (info.buzzer) (info.unackIds || []).forEach(function (id) { want[id] = ALM[id] || (id.indexOf('EQ_') === 0 ? ALM_EQ : ALM_OTHER); });
    alarms(want);
    var nM = 0; for (var i = 0; i < 8; i++) if (cur.run['mcp' + i]) nM++;
    var rpm = bs && bs.tb ? bs.tb.rpm || 0 : 0, mw = s.electricMW || 0;
    loop('machine_room_loop', 0.1);
    var nO = 0; Object.keys(cur.run).forEach(function (k) { if (k !== 'dsl' && k !== 'dslBrk' && !/^mcp/.test(k) && cur.run[k]) nO++; });
    loop('fan_high_loop', 0.12 * Math.sqrt(nM), { tau: 1.5 });
    loop('fan_low_loop', Math.min(0.3, 0.08 * Math.sqrt(nO)), { tau: 1.5 });
    loop('generator_loop', 0.2 * Math.min(1, rpm / 3000));
    loop('transformer_loop', cur.brk ? 0.08 + 0.1 * Math.min(1, mw / 1000) : 0);
    loop('water_room_loop', info.view === 'feed' ? 0.16 : 0);
    loop('machine_cycle_loop', info.view === 'turb' ? 0.12 : 0);
    prev = cur;
  }

  /* ---------- 2・3・8〜10号機: 計算の状態と盤を見て鳴らす ---------- */
  var gsim = null, gprev = null, gT = 0, silenced = false, blinkSeen = {};
  var ack710 = {};   // 4〜7号機: 確認した警報(盤の「確認」と同じ扱い。消えたら戻す)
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
    var o = { t: num(s.t), rod: typeof s.rodInsertion === 'number' ? s.rodInsertion : null,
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
    if (ALM710) {
      // 4〜7号機: ポンプ類の運転(配列)と台数、制御棒、警報は計算の値から
      ['pumpOn', 'pump2On', 'cwOn', 'ahx', 'sdcOn', 'rhrOn'].forEach(function (k) {
        if (Array.isArray(s[k])) s[k].forEach(function (v, i) { o.run[k + i] = !!v; if (v) o.nRun++; });
        else if (typeof s[k] === 'boolean') { o.run[k] = s[k]; if (s[k]) o.nRun++; }
      });
      ['feedPumps', 'feedOn'].forEach(function (k) { if (typeof s[k] === 'number') { o.run[k] = s[k]; o.nRun += s[k]; } });
      var rv = PLANT === 'bn800' ? s.ks : (PLANT === 'gthtr300' ? s.rodIn : (Array.isArray(s.rod) ? s.rod.reduce(function (a, b) { return a + b; }, 0) / s.rod.length : s.rod));
      o.rod = typeof rv === 'number' && isFinite(rv) ? rv : null;
      var al = s.alarms || {};
      Object.keys(al).forEach(function (k) {
        if (!al[k] || !SND710[k]) { delete ack710[k]; return; }
        if (!ack710[k]) o.alm[k] = !!HEAVY710[k];
      });
    }
    // 警報窓: 点滅している(確認していない)窓
    if (bd && !ALM710) [].forEach.call(bd.querySelectorAll('#alarms > *, #annunGrid > *, #almGrid > *'), function (e, i) {
      if (!e.classList.contains('blink')) return;
      var red = /(^|\s)(r|trip|on-red)(\s|$)/.test(e.className);
      o.alm[e.id || ('a' + i)] = red;
    });
    o.flow = num(s.totalFlowM3s != null ? s.totalFlowM3s : 0);
    o.burning = !!s.burning;
    return o;
  }
  function genericTick() {
    if (!gsim || !ctx || ctx.state !== 'running') return;
    var now = performance.now(), dt = gT ? Math.min(0.5, (now - gT) / 1000) : 0; gT = now;
    var cur;
    try { cur = genericState(); } catch (e) { return; }
    if (!gprev || cur.t < gprev.t - 1e-6 || gprev.sim !== gsim) { cur.sim = gsim; gprev = cur; blinkSeen = {}; gPendStart = gPendStop = null; return; }   // 初期条件を読み直した時は鳴らさない
    cur.sim = gsim;
    if (cur.brk !== gprev.brk) one(pick('brk', BRK), 0.9);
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
    if (cur.rod != null && gprev.rod != null) rods(cur.rod, dt, gprev.rod);
    // 新しく点滅した窓があれば、ブザーを止めていても鳴らし直す
    Object.keys(cur.alm).forEach(function (id) { if (!blinkSeen[id]) { blinkSeen[id] = 1; silenced = false; } });
    Object.keys(blinkSeen).forEach(function (id) { if (!(id in cur.alm)) delete blinkSeen[id]; });
    var want = {};
    if (!silenced) Object.keys(cur.alm).forEach(function (id, i) {
      var a = winSound(id, cur.alm[id]); if (a) want[id] = a;
    });
    alarms(want);
    // 背景の音
    var rpmN = { steam: 3000, gtcc: 3000, pwr: 1800, hydro: 360, bn800: 3000, candu6: 1800, vver1200: 3000, gthtr300: 3600 }[PLANT] || 1500;
    // PWR・BWR の計算は回転数を持たないので、タービンが止まっていなければ定格で回っているとする(音は 0.4 秒かけて変わる)
    var rf = cur.hasRpm ? Math.min(1, cur.rpm / rpmN) : (cur.tripped ? 0 : 1), mwN = { pwr: 1150, bwr: 1100, steam: 600, gtcc: 840, hydro: 1950, bn800: 880, candu6: 728, vver1200: 1200, gthtr300: 275 }[PLANT] || 1000;
    loop('machine_room_loop', 0.1);
    loop('fan_high_loop', Math.min(0.3, 0.06 * Math.sqrt(cur.nRun)), { tau: 1.5 });
    loop('generator_loop', 0.2 * rf);
    loop('transformer_loop', cur.brk ? 0.08 + 0.1 * Math.min(1, cur.mw / mwN) : 0);
    if (PLANT === 'gtcc' || PLANT === 'gthtr300') loop('fan_low_loop', 0.22 * rf, { rate: 0.6 + 0.8 * rf, tau: 1.0 });            // ガスタービンの吸気・圧縮機
    if (PLANT === 'steam') loop('boiler_burn', cur.burning ? 0.13 : 0, { tau: 1.5 });              // ボイラの燃焼音
    if (PLANT === 'hydro') loop('water_room_loop', 0.08 + 0.16 * Math.min(1, cur.mw / mwN));             // 水車・水路の水
    gprev = cur;
  }
  if (PLANT !== 'rbmk') {
    wrapStep(); setTimeout(wrapStep, 0);
    if (SIM710) {
      setInterval(function () { if (!gsim) wrapStep(); }, 500);
      document.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('#almAck'); if (!b || !gsim) return;
        try { var al = gsim.getState().alarms || {}; Object.keys(al).forEach(function (k) { if (al[k]) ack710[k] = 1; }); } catch (er) {}
      }, true);
    }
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
    if (master) master.gain.setTargetAtTime(LEVELS[n], ctx.currentTime, 0.05);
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
  var api = {
    update: update,
    caution: function () { one(pick('beep', BEEP), 0.5); },          // 押した操作ができない時
    test: function () { one('alarm_clock_loop', 0.4, true); },        // 警報の試験
    beep: function () {                                                // 配管操作の盤の弁の四角を押した時の「ピッ」
      var c = audio(); if (!c || !ready()) return;
      var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = 'square'; o.frequency.value = 2350;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.004); g.gain.setValueAtTime(0.07, t + 0.07); g.gain.linearRampToValueAtTime(0, t + 0.08);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.09);
    },
    click: function () { unlock(); mclick(false); },
    sw: function (g) { unlock(); if (ready()) swPlay(pick('swr', SWR), g); },   // 切替スイッチ・ピストル形のつまみが止まる所へ入った時の「ガチャッ」(js/ctlsw.js)
    unlock: unlock,   // メニューの「起動」を押した時に、メニューから呼ぶ(js/play-host.js。盤の中をクリックしなくても音が出るように)
    cover: cover, dg: dgSet,
    level: function () { return level; }, setLevel: setLevel, physical: physical
  };
  window.PPSSound = api;
  window.RbmkSound = api;   // 1号機の今のコード(app.js・azcover.js・rbmk-pipe.js)はこの名前で呼ぶ
})();
