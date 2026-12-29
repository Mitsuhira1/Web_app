/* 7号機 GTHTR300: 2026-12-23 に直した不具合 (106〜123) の試験。node tools/test_gthtr300_faults.js [a|b|c](分けて並べて動かせる)。画面は test_layout47_browser.js */
const path = require('path'), R = path.join(__dirname, '..');
globalThis.window = globalThis; globalThis.PPSFaults = require(R + '/js/plants/faults.js');
const E = require(R + '/js/plants/engine-gthtr300.js');
let ng = 0; const ok = (c, m, v) => { if (!c) ng++; console.log((c ? 'ok ' : 'NG ') + m + (v !== undefined ? ' … ' + v : '')); };
const mk = ic => E.createSimulator(ic || 'rated'), run = (s, n, f) => { for (let i = 0; i < n; i++) { if (f) f(s, i); s.step(1, 1); } return s.getState(); };
const f0 = x => x.toFixed(0), part = process.argv[2] || 'abc'; let s, g, a, b;
if (part.includes('a')) {
  s = mk(); g = run(s, 600); ok(Math.abs(g.elecMW - 275) < 2 && Math.abs(g.tCoreOut - 850) < 2, '定格 275 MW・850 ℃', g.elecMW.toFixed(1));
  // 崩壊熱
  s.scramTrip('手動'); g = run(s, 3600); ok(g.decayFrac > 0.010 && g.decayFrac < 0.016, '崩壊熱 停止 1 時間後 1.0〜1.6 %', (g.decayFrac * 100).toFixed(2));
  // 106・110 停止時冷却系
  s = mk(); s.scramTrip('手動'); run(s, 120); s.valveCmd('scsIn', true); s.valveCmd('scsOut', true); s.setScs(true); a = run(s, 3480); b = run(s, 5 * 3600); ok(b.tGraph < a.tGraph - 150 && b.qScs > b.decayFrac * 600, '106 SCS だけで崩壊熱を取り、炉心が冷え続ける', f0(a.tGraph) + ' → ' + f0(b.tGraph) + ' ℃、除熱 ' + b.qScs.toFixed(1) + ' MW');
  ok(b.scsFlow < 9 && b.scsFlow > 7, '110 SCS の流量は圧力に比例', b.scsFlow.toFixed(1) + ' kg/s (' + b.p.toFixed(2) + ' MPa)');
  s = mk(); s.injectFault({ type: 'he.leak', value: 6 }); run(s, 60); s.setScs(true); g = run(s, 7200, x => { if (x.tgTripped && x.pvPos && x.pvPos('scsIn') < 0.5 && x.pvGo('scsIn') == null) { x.valveCmd('scsIn', true); x.valveCmd('scsOut', true); } }); ok(g.scsFlow < 0.3, '110 減圧した後は SCS がほとんど流れない', g.scsFlow.toFixed(2) + ' kg/s');
  // 111 減圧後のガスタービン
  s.tgReset(); s.setSfc(true); g = run(s, 600); ok(g.tgTripped && !g.sfc && g.rpm < 100, '111 減圧した後はガスタービンが止まり、復帰も SFC も入らない', f0(g.rpm) + ' rpm');
}
if (part.includes('b')) {
  // 107 過速度
  s = mk(); s.scramTrip('手動'); run(s, 240); s.setBypass(0); let hi = 0; g = run(s, 1800, x => { hi = Math.max(hi, x.rpm); }); ok(g.bypass === 1 && hi < 3600, '107 GT トリップ中はバイパス弁が全開のままで、再び加速しない', f0(hi) + ' rpm');
  s = mk(); s.scramTrip('手動'); run(s, 1500); s.tgReset(); s.setSfc(true); s.setBypassAuto(false); s.setBypass(0); hi = 0; run(s, 1200, x => { hi = Math.max(hi, x.rpm); }); ok(hi < 4100, '107 復帰の後に手動で閉じても、過速度トリップで抑える', f0(hi) + ' rpm');
  // 108 冷えすぎ
  s = mk(); s.scramTrip('手動'); run(s, 240); s.tgReset(); s.setBypassAuto(true); s.setSfc(true); s.setInv(0.4); g = run(s, 20 * 3600); ok(g.tGraph > 5 && g.tGraph < 40 && g.tTurbOut > 3, '108 SFC を 20 時間回し続けても 0 ℃ より下がらない', '黒鉛 ' + f0(g.tGraph) + ' ℃・タービン出口 ' + f0(g.tTurbOut) + ' ℃');
  // 112 中性子源
  s = mk(); s.scramTrip('手動'); g = run(s, 4 * 3600); ok(g.powerFrac > 1e-9 && g.powerFrac < 1e-7, '112 停止中の中性子束は中性子源で下げ止まる', g.powerFrac.toExponential(1));
}
if (part.includes('c')) {
  // 109 遅い漏えい
  [0.5, 2].forEach(v => { s = mk(); s.injectFault({ type: 'he.leak', value: v }); let k = 0; while (!s.scram && k++ < 14400) s.step(1, 1); g = s.getState(); ok(g.scram && /圧力 低/.test(g.scramReason) && g.inv > 0.6, '109 漏えい ' + v + ' /h でも圧力 低でスクラム', f0(s.t / 60) + ' 分・在庫量 ' + f0(g.inv * 100) + ' %'); });
  s = mk(); s.setLoad(100); g = run(s, 5400); ok(!g.scram && !g.alarms.P_LO, '109 負荷を下げただけでは圧力 低にならない', g.p.toFixed(2) + ' MPa');
  // 113
  s = mk(); s.injectFault({ type: 'sensor', channel: 'tout', mode: 'bias', value: 60 }); g = run(s, 60); ok(g.alarms.T_OUT_HI && !g.scram, '113 炉出口温度計のずれで警報だけが出る', f0(g.tCoreOut));
  // 114
  s = mk(); s.injectFault({ type: 'fan.loss', value: 2 }); g = run(s, 5); ok(g.precoolFans === 2 && !g.fanOn[3] && !g.fanOn[2], '114 故障した送風機が台数に出る', g.precoolFans + ' 台'); s.setFan(3, true); ok(!s.fanOn[3], '114 故障中は起動できない');
  s = mk(); s.setFan(0, false); g = run(s, 1); ok(g.precoolFans === 3 && g.fanOn[1], '114 送風機 1 だけを止められる');
  // 117
  s = mk(); s.scramTrip('手動'); ok(!run(s, 60).trips.some(Boolean), '117 手動スクラムでは信号の灯が点かない'); s = mk(); s.setFans(0); g = run(s, 60); ok(g.scram && g.trips.filter(Boolean).length === 1 && g.trips[7], '117 働いた信号だけが残る', g.scramReason);
  // 120
  s = mk(); s.injectFault({ type: 'amb.hot', value: 14 }); g = run(s, 600); ok(g.alarms.AMB_HI && g.tCompIn > 40, '120 外気温度 高', g.tCompIn.toFixed(1) + ' ℃');
  s = mk(); s.injectFault({ type: 'grid.sag', value: 0.55 }); g = run(s, 1200); ok(g.alarms.STEP_OUT && !g.brk && !g.scram && !g.tgTripped, '120 系統電圧の低下で同期外れ。原子炉・ガスタービンは止まらない', f0(g.tCoreOut) + ' ℃'); s.breaker(true); ok(!s.brk, '120 電圧が低い間は並列できない');
  // 122
  s.clearAllFaults(); s.syncOn = true; s.breaker(true); g = run(s, 60); ok(g.brk && g.loadSet === 275 && !g.alarms.STEP_OUT, '122 並列しても負荷設定が残る', g.loadSet);
  s = mk(); s.rssTrip(); run(s, 120); s.resetScram(); ok(s.scram, '122 RSS が落ちている間はスクラム復帰できない'); s.rssReset(); run(s, 7300); s.resetScram(); ok(!s.scram && !s.rssTripped && s.rss === 0, '122 RSS を復旧できる');
  // 121
  s = mk('cold'); run(s, 10); ok(s.getState().rhoPcm.total < -7000, '121 冷態の停止余裕', f0(s.getState().rhoPcm.total) + ' pcm'); s.resetScram(); s.rodMove(1, -1); g = run(s, 700); ok(g.rodOut < 0.01 && g.rhoPcm.total < -500, '121 反射体側を抜き切っても未臨界', f0(g.rhoPcm.total) + ' pcm');
}
console.log(ng ? 'NG ' + ng + ' 件' : 'すべて ok'); process.exit(ng ? 1 : 0);
