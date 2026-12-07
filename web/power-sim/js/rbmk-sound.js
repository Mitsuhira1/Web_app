/* 1号機 RBMK の音。
 * 音の出どころは CREDITS.md とメニューの「ライセンス」(どれも切り出し・雑音除去・音量調整をした物)。
 * - ボタンを押した音、遮断器、ポンプの起動・停止、制御棒が動いている間、弁が開く、安全弁、注意の音、背景の音。
 * - 警報は項目ごとに決まった音(ALM)。確認していない警報の数だけ重なって鳴る。
 * - 状態は app.js の render() から毎回 update() に渡す。押した時ではなく、状態が変わった時に鳴らす(起動を押しても、回り出すまでは鳴らない)。
 * - ?sndlog=1 の時は、鳴らした物を window.__sndLog に残す(音付きの動画を作る時に、同じ時刻に音を重ねるため)。
 */
(function () {
  'use strict';
  var BASE = 'sound/';
  var LEVELS = [0, 0.35, 0.6, 1];   // 切・小・中・大
  var level = 2;
  try { var lv = localStorage.getItem('pps-rbmk-snd'); if (lv !== null && LEVELS[+lv] !== undefined) level = +lv; } catch (e) {}
  var LOG = /[?&]sndlog=1/.test(location.search) ? (window.__sndLog = []) : null;
  function log(o) { if (LOG) { if (o.t == null) o.t = performance.now(); LOG.push(o); } }

  var ctx = null, master = null, cache = {};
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
  // 音はブラウザの決まりで、最初に押すか鍵を打つまで出せない。その時に用意する
  // 押しボタンの音は最初に読んでおく(押した時に読みに行くと、最初の 1 回が遅れるため)
  function unlock() { if (audio()) SWB.forEach(function (n) { buf(file(n, 1)); buf(file(n + '_up', 1)); }); }
  ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, unlock, true); });
  // ほかのタブ・ほかのアプリを見ている間も鳴らし続ける(止めない)。止められていたら戻った時に鳴らし直す
  document.addEventListener('visibilitychange', function () { if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {}); });

  var SWB = ['switch_01', 'switch_02', 'switch_06', 'switch_07'];
  function file(name, kind) { return BASE + name + (kind ? '.wav' : '.mp3'); }
  function buf(url) {
    if (!cache[url]) cache[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(function (a) { return new Promise(function (ok, ng) { ctx.decodeAudioData(a, ok, ng); }); })
      .then(function (b) { decoded[url] = b; return b; });
    return cache[url];
  }
  var ready = function () { return ctx && ctx.state === 'running' && LEVELS[level] > 0; };
  var decoded = {};   // 読み終えた音(すぐ鳴らせる)
  function now0(name, gain, wav, rate) {   // 読み終えていれば、待たずにその場で鳴らす
    var b = decoded[file(name, wav)]; if (!b || !ready()) return false;
    log({ ev: 'one', name: name, g: gain, r: rate || 1 });
    var src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; g.gain.value = gain; if (rate) src.playbackRate.value = rate;
    src.connect(g); g.connect(master); src.start(0); return true;
  }
  var perfAt = function (tc) { return performance.now() + (tc - ctx.currentTime) * 1000; };

  // 一回だけ鳴らす
  function one(name, gain, wav, rate) {
    if (!ready()) return;
    log({ ev: 'one', name: name, g: gain, r: rate || 1 });
    buf(file(name, wav)).then(function (b) {
      var src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; g.gain.value = gain; if (rate) src.playbackRate.value = rate;
      src.connect(g); g.connect(master); src.start();
    }).catch(function () {});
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
      L = loops[name] = { g: ctx.createGain(), want: gain, src: null };
      L.g.gain.value = 0; L.g.connect(master);
      log({ ev: 'loop', name: name, file: snd, r: o.rate || 1, tau: tau, g: gain });
      buf(file(snd, 1)).then(function (b) {
        if (loops[name] !== L) return;
        L.src = ctx.createBufferSource(); L.src.buffer = b; L.src.loop = true; if (o.rate) L.src.playbackRate.value = o.rate; L.src.connect(L.g);
        L.src.start(); L.g.gain.setTargetAtTime(L.want, ctx.currentTime, tau);
        log({ ev: 'loopon', name: name, g: L.want });
      }).catch(function () {});
      return;
    }
    if (Math.abs(gain - L.want) < 0.015) return;
    L.want = gain; log({ ev: 'loop', name: name, g: gain, tau: tau });
    L.g.gain.cancelScheduledValues(ctx.currentTime); L.g.gain.setTargetAtTime(gain, ctx.currentTime, tau);
    if (gain <= 0) {
      delete loops[name];
      var s = L.src; setTimeout(function () { try { if (s) s.stop(); } catch (e) {} L.g.disconnect(); }, Math.max(2500, tau * 6000));
    }
  }

  // 制御棒の駆動: 動いている間だけ。始め →(動いている間 伸ばす分を繰り返す)→ 終わり(元の真ん中 + 止まる所)
  var drv = null, drvNo = 0;
  function driveStart() {
    if (drv || !ready()) return;
    var name = ['drive_01', 'drive_02'][drvNo++ % 2], tk = drv = { name: name, moving: true };
    Promise.all(['start', 'loop', 'end'].map(function (p) { return buf(file(name + '_' + p, 1)); })).then(function (b) {
      if (drv !== tk) return;
      var t0 = ctx.currentTime + 0.02, g = ctx.createGain(); g.gain.value = 0.32; g.connect(master);
      var s1 = ctx.createBufferSource(); s1.buffer = b[0]; s1.connect(g); s1.start(t0);
      var s2 = ctx.createBufferSource(); s2.buffer = b[1]; s2.loop = true; s2.connect(g); s2.start(t0 + b[0].duration);
      Object.assign(tk, { g: g, s2: s2, t0: t0, b: b });
      log({ ev: 'drv', name: name, at: perfAt(t0), g: 0.32 });
      if (!tk.moving) driveEnd(tk);
    }).catch(function () { if (drv === tk) drv = null; });
  }
  function driveStop() { if (!drv) return; drv.moving = false; if (drv.g) driveEnd(drv); }
  function driveEnd(tk) {
    if (tk.ended) return; tk.ended = true;
    var l0 = tk.t0 + tk.b[0].duration, ld = tk.b[1].duration, soon = ctx.currentTime + 0.03;
    var t = soon <= l0 ? l0 : l0 + Math.ceil((soon - l0) / ld) * ld;   // 伸ばす分の切れ目で終わりへ(つなぎ目は元の音と同じ)
    try { tk.s2.stop(t); } catch (e) {}
    var s3 = ctx.createBufferSource(); s3.buffer = tk.b[2]; s3.connect(tk.g); s3.start(t);
    log({ ev: 'drvend', name: tk.name, at: perfAt(t) });
    s3.onended = function () { tk.g.disconnect(); if (drv === tk) drv = null; };
  }

  // ---- 状態から鳴らす ----
  var prev = null, lastT = 0, rodStill = 0, quietUntil = 0, almNext = {};
  // 警報の項目ごとの音。loop: 鳴り続ける音 / every: その秒ごとに鳴らす。r: 高さ(同じ音を使う項目は高さを変えて聞き分けられるように)
  var ALM = {
    AZ5: { s: 'npp_alarm_01', loop: 1, g: 0.3 },          // 緊急停止
    CORE_DAMAGE: { s: 'npp_alarm_02', loop: 1, g: 0.3 },  // 炉心損傷
    PRESS_HIGH: { s: 'npp_alarm_03', loop: 1, g: 0.28 },  // 気水分離器 圧力高
    ORM_LOW: { s: 'npp_alarm_04', loop: 1, g: 0.28 },     // 運転反応度余裕 低
    POWER_HIGH: { s: 'pp_alarm_01', loop: 1, g: 0.2 },    // 出力高
    FUEL_TEMP_HIGH: { s: 'pp_alarm_02', loop: 1, g: 0.2 },// 燃料温度高
    RAD_HI: { s: 'pp_alarm_03', loop: 1, g: 0.2 },        // 放射線高
    LEVEL_LOW: { s: 'firealarm_01', every: 3.12, g: 0.3 },
    FLOW_LOW: { s: 'firealarm_02', every: 3.12, g: 0.3 },
    VOID_HIGH: { s: 'firealarm_03', every: 3.12, g: 0.3 },
    TG_TRIP: { s: 'firealarm_04', every: 3.12, g: 0.3 },
    PUMP_LOW: { s: 'firealarm_05', every: 3.12, g: 0.3 },
    ECCS_INJ: { s: 'firealarm_06', every: 3.12, g: 0.3 },
    VAC_LO: { s: 'firealarm_07', every: 3.12, g: 0.3 },
    XE_HIGH: { s: 'warning_beep_01', every: 4, g: 0.3 },
    HW_LO: { s: 'warning_beep_02', every: 4, g: 0.3 }, HW_HI: { s: 'warning_beep_02', every: 4, g: 0.3, r: 1.19 },
    DA_LO: { s: 'warning_beep_03', every: 4, g: 0.3 }, CST_LO: { s: 'warning_beep_03', every: 4, g: 0.3, r: 1.19 },
    COND_HI: { s: 'warning_beep_01', every: 5, g: 0.3, r: 0.84 }, HEPA_DP: { s: 'warning_beep_01', every: 5, g: 0.3, r: 1.19 },
    FUEL_PEAK: { s: 'warning_beep_02', every: 6, g: 0.3, r: 0.84 }, BURN_LIM: { s: 'warning_beep_03', every: 6, g: 0.3, r: 0.84 },
    TB_VIB: { s: 'bell_01', every: 6, g: 0.3 }, TB_DEXP: { s: 'bell_01', every: 6, g: 0.3, r: 0.89 }, TB_BRG: { s: 'bell_01', every: 6, g: 0.3, r: 1.12 }
  };
  var ALM_EQ = { s: 'bell_01', every: 8, g: 0.28, r: 0.79 };      // 設備の故障
  var ALM_OTHER = { s: 'warning_beep_03', every: 6, g: 0.28, r: 0.71 };
  function runList(bs) {
    var o = {};
    if (!bs) return o;
    (bs.mcp || []).forEach(function (m, i) { o['mcp' + i] = !!(m && m.run); });
    (bs.fw || []).forEach(function (m, i) { o['fw' + i] = !!(m && m.run); });
    (bs.cp || []).forEach(function (r, i) { o['cp' + i] = !!r; });
    (bs.cw || []).forEach(function (r, i) { o['cw' + i] = !!r; });
    if (bs.eccs) { bs.eccs.p.forEach(function (r, i) { o['eccs' + i] = !!r; }); o.dsl = !!(bs.eccs.d && bs.eccs.d.run); }
    return o;
  }
  function update(s, bs, info) {
    var now = performance.now(), dt = lastT ? Math.min(0.5, (now - lastT) / 1000) : 0; lastT = now;
    var cur = { brk: !!(bs && bs.tb && bs.tb.brk), run: runList(bs), ins: s.rodInsertion, eccsV: bs && bs.eccs ? bs.eccs.vPos || 0 : 0,
      dump: bs ? bs.dumpFrac || 0 : 0, msiv: !!info.msiv, p: s.drumPressureMPa, sv: prev ? prev.sv : s.drumPressureMPa > 8.3, simT: s.t };
    // 最初と、初期条件を読み直した・保存から読んだ時(模擬の時刻が戻った時)は、変わった物の音を鳴らさない
    if (!ctx || ctx.state !== 'running' || !prev || info.reset || s.t < prev.simT - 1e-6) { prev = cur; return; }   // 最初と、初期条件を読み直した時は鳴らさない
    var quiet = now < quietUntil;
    // 遮断器(発電機)
    if (cur.brk !== prev.brk) one(pick('brk', BRK), 0.9);
    // ポンプ・ファン: 遮断器の音 + 回り始め・止まる音。同時にたくさん変わった時は 1 回だけ
    var started = 0, stopped = 0, dsl = false;
    Object.keys(cur.run).forEach(function (k) {
      if (k === 'dsl') { if (cur.run.dsl && !prev.run.dsl) dsl = true; return; }
      if (prev.run[k] === undefined || cur.run[k] === prev.run[k]) return;
      if (cur.run[k]) started++; else stopped++;
    });
    if (!quiet && (started || stopped)) {
      one(pick('brk', BRK), 0.6);
      // 回り始め・止まる音は、回っている間の音(下の背景のポンプの音)と同じくらいの大きさに。
      // 回っている間の音は、この音が消えていくのに合わせてゆっくり上がる・下がる(間が急に小さくならないように)
      if (started) one('fan_start', 0.2); else one('fan_stop', 0.16);
      quietUntil = now + 300;
    }
    if (dsl) one('machine_start', 0.45);
    // 弁が開いて流れる(ECCS の注入弁・主蒸気ダンプ・主蒸気弁)
    if ((cur.eccsV > 0.02 && prev.eccsV <= 0.02) || (cur.dump > 0.05 && prev.dump <= 0.05) || (cur.msiv && !prev.msiv)) one(pick('flow', FLOW), 0.5);
    // 安全弁: 圧力が高すぎる時(8.3 MPa を超えたら。8.0 MPa まで下がったら次に備える)
    if (!cur.sv && cur.p > 8.3) { cur.sv = true; one('safety_valve_01', 0.7); } else if (cur.sv && cur.p < 8.0) cur.sv = false;
    // 制御棒: 動いている間(1 秒に 0.1% より速く動いている時)
    var rate = dt > 0 ? Math.abs(cur.ins - prev.ins) / dt : 0;
    if (rate > 0.001) { rodStill = 0; driveStart(); } else if (drv && (rodStill += dt) > 0.3) driveStop();
    // 警報: 出ている警報の項目ごとに、決まった音を鳴らし続ける(確認するか「ブザー止」まで)。
    // 項目ごとに音が違うので、たくさん出ればその数だけ重なってうるさくなる。出ていない警報の音は鳴らさない
    var want = {};
    if (info.buzzer) (info.unackIds || []).forEach(function (id) { want[id] = ALM[id] || (id.indexOf('EQ_') === 0 ? ALM_EQ : ALM_OTHER); });
    Object.keys(want).forEach(function (id) {
      var a = want[id];
      if (a.loop) loop('alm:' + id, a.g, { file: a.s, rate: a.r, tau: 0.03 });
      else if (!almNext[id] || now >= almNext[id]) { one(a.s, a.g, false, a.r); almNext[id] = now + a.every * 1000 / (a.r || 1); }
    });
    Object.keys(loops).forEach(function (k) { if (k.indexOf('alm:') === 0 && !want[k.slice(4)]) loop(k, 0, { tau: 0.03 }); });
    Object.keys(almNext).forEach(function (id) { if (!want[id]) delete almNext[id]; });
    // 背景の音: 主循環ポンプの数・タービンの回転数・発電の量・開いている画面で大きさを変える
    var nM = 0; for (var i = 0; i < 8; i++) if (cur.run['mcp' + i]) nM++;
    var rpm = bs && bs.tb ? bs.tb.rpm || 0 : 0, mw = s.electricMW || 0;
    loop('machine_room_loop', 0.1);
    // ポンプの回っている音: 台数が増えると大きくなる(別々の音を重ねた時と同じく、台数の平方根で)。起動・停止に合わせ 1.5 秒かけて変わる
    var nO = 0; Object.keys(cur.run).forEach(function (k) { if (k !== 'dsl' && !/^mcp/.test(k) && cur.run[k]) nO++; });
    loop('fan_high_loop', 0.12 * Math.sqrt(nM), { tau: 1.5 });
    loop('fan_low_loop', Math.min(0.3, 0.08 * Math.sqrt(nO)), { tau: 1.5 });
    loop('generator_loop', 0.2 * Math.min(1, rpm / 3000));
    loop('transformer_loop', cur.brk ? 0.08 + 0.1 * Math.min(1, mw / 1000) : 0);
    loop('water_room_loop', info.view === 'feed' ? 0.16 : 0);
    loop('machine_cycle_loop', info.view === 'turb' ? 0.12 : 0);
    prev = cur;
  }

  function setLevel(n) {
    level = n; try { localStorage.setItem('pps-rbmk-snd', String(n)); } catch (e) {}
    if (master) master.gain.setTargetAtTime(LEVELS[n], ctx.currentTime, 0.05);
    log({ ev: 'vol', g: LEVELS[n] });
  }
  log({ ev: 'vol', g: LEVELS[level] });

  // ボタンの音: 押した瞬間(指・マウスが下りた時)にカチッ、離した時に軽いカチッ(押した音より小さく・少し高く。
  // 二度押したように聞こえないよう、離す音は押す音の 0.07 秒より後にする)。押せないボタンと、メニューに戻るボタンは鳴らさない
  var held = null;
  function press(e) {
    if (e.type === 'pointerdown' && e.button !== 0) return;
    var b = e.target.closest && e.target.closest('button');
    if (!b || b.disabled || b.id === 'menuBtn') return;
    unlock();
    var n = pick('sw', SWB);
    if (!now0(n, 0.8, true)) one(n, 0.8, true);   // 頭を詰めた WAV。読み終えていればその場で鳴る
    held = { n: n, at: ctx ? ctx.currentTime : 0, key: e.type === 'keydown' ? e.key : null };
  }
  function release(e) {
    if (!held) return;
    if (e.type === 'keyup' && e.key !== held.key) return;
    var h = held; held = null;
    var url = file(h.n + '_up', 1), b = decoded[url];
    if (!b || !ready()) return;
    var t = Math.max(ctx.currentTime, h.at + 0.07);
    log({ ev: 'one', name: h.n + '_up', g: 0.3, r: 1.1, at: perfAt(t) });
    var src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.playbackRate.value = 1.1; g.gain.value = 0.3;
    src.connect(g); g.connect(master); src.start(t);
  }
  document.addEventListener('pointerdown', press, true);
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);
  document.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) press(e); }, true);
  document.addEventListener('keyup', release, true);

  // AZ-5 のカバーの音: 開く=持ち上げてヒンジが止まる「カタッ」、閉じる=倒れて当たる「パタン」(プラスチックの板)
  function cover(open) {
    unlock(); if (!ready()) return;
    var t = ctx.currentTime + (open ? 0.48 : 0.36), len = 0.06, n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 6);
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = open ? 2400 : 1300; f.Q.value = 1.4; g.gain.value = open ? 0.35 : 0.55;
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }
  window.RbmkSound = {
    update: update,
    caution: function () { one(pick('beep', BEEP), 0.5); },          // 押した操作ができない時
    test: function () { one('alarm_clock_loop', 0.4, true); },              // 警報の試験
    // 配管操作の盤の弁の四角を押した時の「ピッ」(盤の電子音。音の大きさの設定に従う)
    beep: function () {
      var c = audio(); if (!c) return;
      var o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = 'square'; o.frequency.value = 2350;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.004); g.gain.setValueAtTime(0.07, t + 0.07); g.gain.linearRampToValueAtTime(0, t + 0.08);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.09);
    },
    cover: cover,
    level: function () { return level; }, setLevel: setLevel
  };
})();
