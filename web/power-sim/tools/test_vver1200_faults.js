/* 6号機 VVER-1200: 不具合の一覧 88〜105 の直しが残っているか。node tools/test_vver1200_faults.js */
'use strict';
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(R, f), 'utf8');
globalThis.window = globalThis; globalThis.PPSFaults = require(R + '/js/plants/faults.js');
const E = globalThis.PowerPlantSimVVER1200 || require(R + '/js/plants/engine-vver1200.js');
let ng = 0; const ok = (c, m) => { console.log((c ? 'ok ' : 'NG ') + m); if (!c) ng++; };
const mk = (ic, n) => { const s = E.createSimulator(ic); run(s, n || 0); return s; }, run = (s, n, f) => { for (let i = 0; i < n; i++) { if (f) f(s, i); s.step(1, 1); } };
const aux = o => Object.assign({ cwN: 4, airKPa: 0, daLevel: 2, daP: 0.69, oilOk: true, ehcOk: true, avrOk: true }, o);
const last = s => s.events.map(e => e.msg).join('|');
let s, g;
// 90 第 10 群・順送りを途中で止める
s = mk('hotZero', 5); s.rodMove(9, 1); run(s, 60); s.rodMove(9, 0); const r9 = s.rod[9]; run(s, 60); ok(r9 > 0.2 && r9 < 0.5 && Math.abs(s.rod[9] - r9) < 0.01, `90 第 10 群を途中で止められる (${(r9 * 100).toFixed(0)} %)`);
s.rodSeq(1); run(s, 200); s.rodSeq(0); const sum = s.rod.reduce((a, b) => a + b, 0); run(s, 60); ok(Math.abs(s.rod.reduce((a, b) => a + b, 0) - sum) < 0.02, '90 順送りを途中で止められる');
// 91・102 ПЗ-1 は 0 % より下へ動かさない・УПЗ の間も働く
s = mk('rated', 30); s.pumpStop(0); let mn = 1, p1 = 0; run(s, 300, x => { mn = Math.min(mn, x.rod[9], x.rodTarget[9]); if (x.pz1) p1++; }); ok(mn >= 0 && p1 > 0 && !s.scram, `91・102 ПЗ-1 の間も第 10 群は 0 % 以上、УПЗ の間も働く (${p1} 秒)`);
// 92 5.0 MPa 未満でも、冷却中は АЗ を復帰できる
s = mk('rated', 30); s.tripAZ('手動'); run(s, 900); s.setBruK(0.3); let k = 0; while (s.steamP > 4.8 && k++ < 9000) s.step(1, 1); s.setBruK(0); run(s, 30); s.resetAZ(); run(s, 120); ok(s.tCool > 255 && !s.scram, `92 主蒸気圧 ${s.steamP.toFixed(2)} MPa・${s.tCool.toFixed(0)} ℃ で復帰し、再び АЗ にならない`);
// 93 余熱除去で冷態まで下がる・計画した減圧では高圧注入が始まらない
s = mk('rated', 30); s.tripAZ('手動'); run(s, 7200); s.boron = 16; /* 冷やす前にホウ酸を入れる (OP-VVER1200-05) */ s.tCool = s.tIn = 145; s.tOut = 147; s.p1 = 2.3; s.sgP = [0.42, 0.42, 0.42, 0.42]; s.steamP = 0.42; s.pzrLevel = 0.45; s.pzrAuto = false; s.pzrHeater = 0; s.geIso = true; for (let i = 0; i < 4; i++) s.pumpStop(i); run(s, 300, x => { x.pzrLevel = 0.45; x.p1 = 2.3; }); /* 冷えた状態を直接置いたので、管と水の温度がなじむまで 5 分は水位と圧力を止めておく */ let hpi = 0; s.valveCmd('rhrIn', true); s.valveCmd('rhrOut', true); s.setRhr(true); run(s, 4 * 3600, x => { if (x.hpi) hpi++; }); ok(s.rhrOn && s.tCool < 80 && !hpi, `93 余熱除去で 4 時間後 ${s.tCool.toFixed(0)} ℃、高圧注入なし`);
// 94 並列の後の負荷設定
s = mk('rated', 60); s.setArmMode('N'); s.setLoad(60); run(s, 60); ok(Math.abs(s.loadSet - s.elec) < 6, `94 N の間、負荷設定は出力に追従 (${s.loadSet.toFixed(0)} / ${s.elec.toFixed(0)} MW)`); const e0 = s.elec; s.setArmMode('T'); let lo = 9999; run(s, 120, x => lo = Math.min(lo, x.elec)); ok(lo > e0 - 25, `94 T へ替えても出力が落ち込まない (最低 ${lo.toFixed(0)} MW)`);
// 95 補機
s = mk('rated', 30); s.aux = aux({ airKPa: 30 }); run(s, 240); ok(s.vacuum < 70 && s.tgTripped, `95 空気が溜まると真空が下がりトリップ (${s.vacuum.toFixed(0)} kPa)`);
s = mk('rated', 30); s.aux = aux({ daLevel: 0.2 }); run(s, 10); ok(s.feedPumps === 0, '95 脱気器の水位 低で給水ポンプが止まる'); s.setFeedPumps(1); ok(s.feedPumps === 0, '95 脱気器の水位 低の間は起動できない');
s = mk('rated', 30); s.aux = aux({ oilOk: false }); run(s, 5); ok(s.tgTripped && /潤滑油/.test(last(s)), '95 潤滑油圧 低でトリップ'); s.aux = aux({ ehcOk: false }); s.tgReset(); ok(s.tgTripped, '95 制御油圧 低の間は復帰できない');
s = mk('hotZero', 30); s.aux = aux({ cwN: 2 }); run(s, 300); ok(s.vacuum > 90, '95 循環水 2 台・無負荷で真空を保つ');
// 96 起動領域の計数率
s = mk('cold', 60); const c0 = s.n * 1e11; s = mk('hotZero', 60); const c1 = s.n * 1e11; ok(c0 > 1 && c1 > 5 && c1 < 100, `96 計数率 冷態 ${c0.toFixed(1)}・高温零出力 ${c1.toFixed(1)} cps`);
s.boron = 7.3; s.rodSeq(1); run(s, 1100); s.rodMove(9, 1); run(s, 135); s.rodMove(9, 0); run(s, 300); ok(s.n * 1e11 > c1 * 5, `96 臨界に近づくと増える (${(s.n * 1e11).toFixed(0)} cps)`);
// 97 作動した信号だけ
s = mk('rated', 30); s.p1 = 13.5; s.step(1, 1); ok(s.scram && s.trips.includes(4) && !s.trips.includes(0) && !s.trips.includes(10), `97 作動した信号だけが残る (${s.trips})`);
s = mk('rated', 30); s.pumpStop(0); s.pumpStop(1); s.step(1, 1); ok(s.scram && s.trips.includes(7), '97 定格で ГЦН 2 台停止 → АЗ');
// 98 復水器真空 低の警報
s = mk('rated', 30); s.setCW(false); run(s, 20); ok(s.alarms.VAC_LO, '98 警報 復水器真空 低');
// 99 圧力計のずれ
s = mk('rated', 30); s.injectFault({ type: 'sensor', channel: 'pressure', mode: 'drift', value: 0.0005 }); run(s, 3000); g = s.getState(); ok(Math.abs(g.p1 - s.p1) > 1 && s.alarms.P1_HI === (g.p1 > 16.8) && !s.scram, `99 警報は指示 ${g.p1.toFixed(1)} MPa で出て、真の ${s.p1.toFixed(1)} MPa では АЗ にならない`);
// 100 真空が無い時の БРУ-К
s = mk('rated', 30); s.setCW(false); run(s, 400); ok(s.vacuum < 50 && s.bruK < 0.01, '100 真空が無い間 БРУ-К は閉');
// 101 番号の重なり
{ const src = ['index.html', 'vver1200-ui.js', 'vver1200-tabs.js'].map(f => rd('vver1200/' + f)).join('\n'), T = [...src.matchAll(/class="tagno">(\d\d-\d+)</g), ...src.matchAll(/(?:ttl\('[^']*', |ann\(|strip\(|tag: |\n    \[)'(\d\d-\d\w)'/g)].map(m => m[1]);
  for (let i = 0; i < 4; i++) T.push('36-1' + (i + 1), '37-1' + (i + 2), '42-3' + (i + 2), '42-3' + (i + 6), '63-3' + (i + 2), '13-4' + (i + 2));
  const d = T.filter((t, i) => T.indexOf(t) !== i); ok(T.length > 90 && !d.length, `101 盤の番号 ${T.length} 個に重なり無し ${d}`); ok(!/63-1</.test(src), '101 63-1 → 63-01'); }
// 102 SG ごとの圧力・水位 高トリップ
s = mk('rated', 30); s.tripAZ('手動'); run(s, 600); s.setMsiv(2, false); s.setBruK(0.3); run(s, 900); ok(s.sgP[2] - s.sgP[0] > 0.5, `102 隔離した SG の圧力は別に動く (${s.sgP.map(x => x.toFixed(2))})`);
s = mk('rated', 30); s.sgLevel[1] = 0.75; s.step(1, 1); ok(s.tgTripped, '102 SG 水位 高でタービントリップ');
// 103 希釈を盤から止める・小破断
s = mk('rated', 30); s.injectFault({ type: 'boron.dilution', value: 0.4 }); run(s, 600); const b1 = s.boron; s.setMakeup('off'); run(s, 600); ok(b1 < 3.96 && Math.abs(s.boron - b1) < 1e-6, '103 補給「停止」で希釈が止まる');
s = mk('rated', 30); s.injectFault({ type: 'loca', value: 60 }); run(s, 2400); ok(s.scram && s.hpi && s.sgtrKgS === 0, `103 小破断: АЗ と高圧注入 (1 次圧 ${s.p1.toFixed(1)} MPa)`); ok(/N6-L4/.test(rd('js/trouble.js')), '103 トラブル N6-L4');
// 104 定格で ПЗ-2 が点かない
s = mk('rated', 0); let z = 0, mx = 0; run(s, 3600, (x, i) => { if (i === 600) x.setLoad(1190); if (i === 900) x.setLoad(1200); if (x.pz2) z++; mx = Math.max(mx, x.n); }); ok(z === 0, `104 1,200 MWe で ПЗ-2 点灯 ${z} 秒 (最大 ${(mx * 100).toFixed(1)} %)`);
// 105 英語・ロシア語
if (fs.existsSync(R + '/vver1200/vver1200-i18n.js')) { const h = rd('vver1200/index.html'); ok(/vver1200-i18n\.js/.test(h) && /i18n-page\.js/.test(h) && (h.match(/langbtn/g) || []).length >= 3, '105 表示言語'); } else ok(false, '105 表示言語');
console.log(ng ? ng + ' 件 NG' : 'すべて ok'); process.exit(ng ? 1 : 0);
