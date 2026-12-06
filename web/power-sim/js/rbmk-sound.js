/* 1号機 RBMK の音。
 * 音の出どころは CREDITS.md とメニューの「ライセンス」(どれも切り出し・雑音除去・音量調整をした物)。
 * - ボタンを押した音、遮断器、ポンプの起動・停止、制御棒が動いている間、弁が開く、安全弁、警報、注意の音、背景の音。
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
      ctx = new AC(); master = ctx.createGain(); master.gain.value = LEVELS[level]; master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(function () {});
    return ctx;
  }
  // 音はブラウザの決まりで、最初に押すか鍵を打つまで出せない。その時に用意する
  ['pointerdown', 'keydown'].forEach(function (ev) { document.addEventListener(ev, audio, true); });
  document.addEventListener('visibilitychange', function () { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });

  function file(name, kind) { return BASE + name + (kind ? '.wav' : '.mp3'); }
  function buf(url) {
    if (!cache[url]) cache[url] = fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(function (a) { return new Promise(function (ok, ng) { ctx.decodeAudioData(a, ok, ng); }); });
    return cache[url];
  }
  var ready = function () { return ctx && ctx.state === 'running' && LEVELS[level] > 0; };
  var perfAt = function (tc) { return performance.now() + (tc - ctx.currentTime) * 1000; };

  // 一回だけ鳴らす
  function one(name, gain, wav) {
    if (!ready()) return;
    log({ ev: 'one', name: name, g: gain });
    buf(file(name, wav)).then(function (b) {
      var src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; g.gain.value = gain;
      src.connect(g); g.connect(master); src.start();
    }).catch(function () {});
  }
  var lastPick = {};
  function pick(key, list) { var i; do { i = Math.floor(Math.random() * list.length); } while (list.length > 1 && i === lastPick[key]); lastPick[key] = i; return list[i]; }
  var SW = ['switch_01', 'switch_02', 'switch_06', 'switch_07'];
  var BRK = ['breaker_01', 'breaker_02', 'breaker_03', 'breaker_04', 'breaker_13', 'breaker_14', 'breaker_15'];
  var FLOW = ['valve_flow_01', 'valve_flow_02'];
  var BEEP = ['warning_beep_01', 'warning_beep_02', 'warning_beep_03'];
  var FIRE = ['firealarm_01', 'firealarm_02', 'firealarm_03', 'firealarm_04', 'firealarm_05', 'firealarm_06', 'firealarm_07'];

  // 回し続ける音(背景・警報)。大きさは少しずつ変える
  var loops = {};
  function loop(name, gain) {
    var L = loops[name];
    if (!ctx || ctx.state !== 'running') return;
    gain = Math.round(gain * 100) / 100;
    if (!L) {
      if (gain <= 0) return;
      L = loops[name] = { g: ctx.createGain(), want: gain, src: null };
      L.g.gain.value = 0; L.g.connect(master);
      log({ ev: 'loop', name: name, g: gain });
      buf(file(name, 1)).then(function (b) {
        if (loops[name] !== L) return;
        L.src = ctx.createBufferSource(); L.src.buffer = b; L.src.loop = true; L.src.connect(L.g);
        L.src.start(); L.g.gain.setTargetAtTime(L.want, ctx.currentTime, 0.4);
        log({ ev: 'loopon', name: name, g: L.want });
      }).catch(function () {});
      return;
    }
    if (Math.abs(gain - L.want) < 0.015) return;
    L.want = gain; log({ ev: 'loop', name: name, g: gain });
    L.g.gain.cancelScheduledValues(ctx.currentTime); L.g.gain.setTargetAtTime(gain, ctx.currentTime, 0.4);
    if (gain <= 0) {
      delete loops[name];
      var s = L.src; setTimeout(function () { try { if (s) s.stop(); } catch (e) {} L.g.disconnect(); }, 2500);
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
  var prev = null, lastT = 0, rodStill = 0, bellNext = 0, quietUntil = 0;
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
      dump: bs ? bs.dumpFrac || 0 : 0, msiv: !!info.msiv, p: s.drumPressureMPa, sv: prev ? prev.sv : s.drumPressureMPa > 8.3 };
    if (!ctx || ctx.state !== 'running' || !prev || info.reset) { prev = cur; return; }   // 最初と、初期条件を読み直した時は鳴らさない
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
      one(pick('brk', BRK), 0.7);
      if (started) one('fan_start', 0.45); else one('fan_stop', 0.4);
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
    // 警報: AZ-5・炉心損傷は重い警報を回す。ほかは確認するまでベルを 6 秒ごとに。どれも「確認」「ブザー止」で止まる
    var heavy = info.buzzer && s.azActive, broken = info.buzzer && s.damaged;
    loop('npp_alarm_01', heavy && !broken ? 0.45 : 0);
    loop('pp_alarm_01', broken ? 0.4 : 0);
    if (info.buzzer && info.unack > 0 && !heavy && !broken) { if (bellNext && now >= bellNext) { one('bell_01', 0.45); bellNext = now + 6000; } } else bellNext = 0;
    // 警報窓が新しく点いた時(確認していない窓が増えた時)は、火災報知器のピピピを 1 回
    cur.unack = info.unack;
    if (info.unack > (prev.unack || 0) && !heavy && !broken) { one(pick('fire', FIRE), 0.45); bellNext = now + 3500; }
    // 背景の音: 主循環ポンプの数・タービンの回転数・発電の量・開いている画面で大きさを変える
    var nM = 0; for (var i = 0; i < 8; i++) if (cur.run['mcp' + i]) nM++;
    var rpm = bs && bs.tb ? bs.tb.rpm || 0 : 0, mw = s.electricMW || 0;
    loop('machine_room_loop', 0.1);
    loop('fan_high_loop', 0.22 * nM / 8);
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

  // ボタンを押した音(押せるボタンだけ。押せない時は鳴らない)
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button');
    if (b && !b.disabled) one(pick('sw', SW), 0.8, true);   // 押しボタンは押した瞬間に鳴るよう、頭を詰めた WAV
  }, true);

  window.RbmkSound = {
    update: update,
    caution: function () { one(pick('beep', BEEP), 0.5); },          // 押した操作ができない時
    test: function () { one('alarm_clock_loop', 0.4, true); },              // 警報の試験
    level: function () { return level; }, setLevel: setLevel
  };
})();
