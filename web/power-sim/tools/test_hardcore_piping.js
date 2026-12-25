#!/usr/bin/env node
'use strict';
/* 全 10 号機 硬派配管操作 (案 1〜4 + 全難易度冷態初期閉止) 統合自動検証テスト
 * 使い方: node web/power-sim/tools/test_hardcore_piping.js
 * 検証項目:
 *   1) 全 10 号機の冷態初期条件で主要系統弁が初期閉止されていること (全難易度共通)
 *   2) 3 指令操作 (開 / 閉 / 停止) による途中停止・中間開度保持 (30〜70%)
 *   3) 駆動電源・計装空気連動 (AC 喪失→AC MOV 位置固定 / DC MOV は操作可 / DC 喪失→DC 固定 / IA 喪失→AOV fail:0 閉・fail:1 開)
 *   4) 主蒸気管 ΔP>0.5 MPa 開阻止・暖管バイパス均圧後の開許可・暖管/ドレン不足でのウォーターハンマー検出
 *   5) ポンプ保護 (吸込弁閉キャビテーション破損・吐出弁閉締切過熱破損・ミニマムフロー弁開での回避)
 *   6) 弁固着故障 (pvStick / valve.stuck) が全号機で動作・操作阻止されること
 *   7) 号機固有インターロック (RBMK / PWR RWST-Sump & P-14 / BWR / BN-800 Na凍結 / CANDU6 SDC過圧 & SDS2 & modPur /
 *      VVER-1200 RHR過圧 / GTHTR300 SCS逆流 & VCS & He在庫 / 汽力 BSV・BFP・CW / GTCC DBB fgVent / 揚水 吸出し管ゲート・均圧 ΔP [m])
 *   8) PPValves.tr の EN / RU 翻訳で全号機の弁ラベル・主要インターロック文に日本語漏れが 0 件であること */

var fs = require('fs');
var path = require('path');
var vm = require('vm');
var BASE = path.resolve(__dirname, '..');

var pass = 0, fail = 0;
function ok(cond, msg, detail) {
  if (cond) { pass++; console.log('ok  ' + msg + (detail ? ' (' + detail + ')' : '')); }
  else { fail++; console.log('NG  ' + msg + (detail ? ' (' + detail + ')' : '')); }
}
function loadCtx(files) {
  var sb = {
    console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object,
    Boolean: Boolean, Date: Date, JSON: JSON, isFinite: isFinite, isNaN: isNaN,
    parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map
  };
  sb.window = sb; sb.globalThis = sb;
  files.forEach(function (rel) {
    vm.runInNewContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), sb, { filename: rel });
  });
  return sb;
}
function stepSim(sim, sec, dt) {
  var h = dt || 1;
  for (var t = 0; t < sec; t += h) sim.step(h, 1);
  return sim.getState();
}

// ============================================================================
// 1. 1号機 RBMK-1000
// ============================================================================
console.log('=== 1号機 RBMK-1000 ===');
(function () {
  var E = require(path.join(BASE, 'js/engine.js'));
  var B = require(path.join(BASE, 'js/rbmk-bop.js'));
  var sim = E.createSimulator('rbmk1000', 'cold_shutdown');
  var bop = B.create(sim, 'cold_shutdown', { role: 'op', malfunctions: false });
  ok(bop.mcp.every(function (m) { return !m.inl && !m.out && m.inP === 0 && m.outP === 0; }), 'RBMK 冷態: MCP 入口・出口弁 全閉');
  ok(bop.fw.every(function (f) { return !f.inl && !f.out && f.inP === 0 && f.outP === 0; }), 'RBMK 冷態: 給水ポンプ 入口・出口弁 全閉');
  ok(!bop.fwiso.open && bop.fwiso.p === 0 && !bop.msivOpen && bop.msByp.p === 0 && bop.msDrn.p === 0, 'RBMK 冷態: 給水隔離弁・MSIV・暖管バイパス・ドレン 全閉');
  ok(bop.sdc[0].run && bop.sdc[0].inl && bop.sdc[0].out, 'RBMK 冷態: 停止時冷却 1 系統は運転中');

  // 途中停止 (fwiso 30s)
  bop.act('fwiso-open');
  for (var i = 0; i < 15; i++) bop.step(1, [0, 0, 0, 0, 0, 0, 0, 0]);
  bop.act('fwiso-stop');
  var mid = bop.fwiso.p;
  for (i = 0; i < 10; i++) bop.step(1, [0, 0, 0, 0, 0, 0, 0, 0]);
  ok(mid > 0.3 && mid < 0.7 && Math.abs(bop.fwiso.p - mid) < 0.01 && bop.fwiso.t === null, 'RBMK 途中停止: fwiso 中間開度保持', (mid * 100).toFixed(0) + '%');

  // AC 喪失で電動弁操作阻止
  bop.acOff = true;
  var acBlk = bop.act('fwiso-open');
  ok(typeof acBlk === 'string', 'RBMK AC 喪失: 電動弁操作阻止', String(acBlk));
  bop.acOff = false;

  // MSIV ΔP > 0.5 MPa 阻止 → 暖管バイパス均圧で許可 → 暖管不足ウォーターハンマー
  var simR = E.createSimulator('rbmk1000', 'rated');
  var bopR = B.create(simR, 'rated', { role: 'op', malfunctions: false });
  bopR.msivOpen = false; bopR.msWarm.warm = 0; bopR.msWarm.tempC = 35; bopR.msWarm.pDn = 0; bopR.msWarm.dp = simR.drumPressureMPa;
  var lockMsg = bopR.msivLock(true);
  ok(!!lockMsg && /差圧/.test(lockMsg), 'RBMK MSIV: ΔP>0.5 MPa で開阻止', lockMsg);
  bopR.act('msbyp-open');
  for (i = 0; i < 240; i++) { bopR.step(1, [1, 1, 1, 0, 1, 1, 1, 0]); if (bopR.msWarm.dp < 0.4) break; }
  ok(bopR.msWarm.dp <= 0.5 && !bopR.msivLock(true), 'RBMK MSIV: 暖管バイパス均圧後に開許可', 'ΔP=' + bopR.msWarm.dp.toFixed(2));
  // ウォーターハンマー: 冷管 (warm=0)・ドレン閉で MSIV 開
  bopR.msWarm.warm = 0; bopR.msWarm.tempC = 35; bopR.msDrn.p = 0; bopR.msivOpen = true;
  for (i = 0; i < 5; i++) bopR.step(1, [1, 1, 1, 0, 1, 1, 1, 0]);
  ok(bopR.msWarm.hammer > 0.2, 'RBMK 主蒸気管: 暖管・ドレン不足でウォーターハンマー発生', bopR.msWarm.hammer.toFixed(2));

  // 弁の固着: 注入 (valve.stuck) と直の固着 (valveStick)。操作は理由を返して効かず、開度は動かない。直すと動く
  var on6 = function () { return [1, 1, 1, 0, 1, 1, 1, 0]; }, k;
  var mkR = function () { var s0 = E.createSimulator('rbmk1000', 'rated'); return B.create(s0, 'rated', { role: 'op', malfunctions: false }); };
  var ALLV = ['msbyp', 'msdrn', 'fwmfv', 'fwiso', 'vb', 'pol0', 'pol1'];
  [['sv', 8], ['dv', 8], ['fi', 5], ['fo', 5], ['si', 2], ['so', 2], ['ei', 2], ['eo', 2]].forEach(function (g) { for (k = 0; k < g[1]; k++) ALLV.push(g[0] + k); });
  var actOf = function (id, op) {
    var m = /^(sv|dv|fi|fo|si|so|ei|eo)(\d)$/.exec(id), G = { s: 'mcp', d: 'mcp', f: 'fw', e: 'eccs' };
    if (m) return ((m[1] === 'si' || m[1] === 'so') ? 'sdc' : G[m[1][0]]) + '-' + (/^(sv|fi|si|ei)$/.test(m[1]) ? 'in' : 'out') + '-' + op + '-' + (+m[2] + 1);
    return /^pol/.test(id) ? 'pol-' + op + '-' + (id === 'pol0' ? 'A' : 'B') : id + '-' + op;
  };
  var bad = [];
  ALLV.forEach(function (id) {
    var b = mkR(), p0 = b.valvePos(id), op = p0 > 0.5 ? 'close' : 'open';
    b.valveStick(id);
    if (typeof b.act(actOf(id, op)) !== 'string') bad.push(id + ':操作が通る');
    for (var j = 0; j < 45; j++) b.step(1, on6());
    if (Math.abs(b.valvePos(id) - p0) > 1e-6) bad.push(id + ':動いた');
    b.valveUnstick(id); b.act('tqrst-' + id);   // 電動弁は過トルクの復帰が要る
    if (typeof b.act(actOf(id, op)) === 'string') bad.push(id + ':直しても効かない');
    for (j = 0; j < 45; j++) b.step(1, on6());
    if (Math.abs(b.valvePos(id) - (op === 'open' ? 1 : 0)) > 0.01) bad.push(id + ':直しても動かない ' + b.valvePos(id));
  });
  ok(bad.length === 0, 'RBMK 弁固着: 全 ' + ALLV.length + ' 弁で固着・操作阻止・修理後の復帰', bad.slice(0, 5).join(' / '));
  var bF = mkR(); bF.sim.injectFault({ type: 'valve.stuck', value: 'fwiso', id: 'T1' });
  bF.step(1, on6()); var blk = bF.act('fwiso-close');
  ok(typeof blk === 'string' && /固着/.test(blk) && B.alarmsOf(bF.getState()).some(function (a) { return a.id === 'VSTK_fwiso'; }), 'RBMK valve.stuck 注入で固着・警報', String(blk));
  bF.sim.clearFault('T1'); bF.step(1, on6());
  ok(bF.act('fwiso-close') === true, 'RBMK valve.stuck 解除で操作できる');
  var bM = mkR(); bM.valveStick('msiv');
  ok(/固着/.test(bM.msivLock(false)) && /固着/.test(bM.msivLock(true)), 'RBMK MSIV 固着: 開・閉とも阻止');
  var bV = B.restore(bF.sim, JSON.parse(JSON.stringify((bF.valveStick('dv0', 0.4), bF.serialize()))));
  bV.step(1, on6()); ok(Math.abs(bV.valvePos('dv0') - 0.4) < 1e-9, 'RBMK 弁固着: 保存・読込の後も残る');

  // 吸込弁閉のキャビテーション: 5 秒で警報、18 秒で破損。途中で開ければ壊れない
  var hist = function (b, eq, setup, sec) { setup(b); var w = null, br = null; for (var q = 1; q <= sec; q++) { b.step(1, on6()); if (w == null && b.getState().pumpWarn.some(function (x) { return x[0] === eq; })) w = q; if (br == null && b.broken[eq]) br = q; } return [w, br]; };
  var c1 = hist(mkR(), 'mcp1', function (b) { b.mcp[0].inP = 0; b.mcp[0].inT = null; }, 40);
  ok(c1[0] >= 4 && c1[0] <= 7 && c1[1] >= 17 && c1[1] <= 20, 'RBMK MCP-1: 入口弁閉 → 約 5 秒で警報・約 18 秒で破損', c1.join('/'));
  var c2 = hist(mkR(), 'fw1', function (b) { b.fw[0].inP = 0; }, 40);
  ok(c2[0] >= 4 && c2[0] <= 7 && c2[1] >= 17 && c2[1] <= 20, 'RBMK ПЭН-1: 入口弁閉 → 約 5 秒で警報・約 18 秒で破損', c2.join('/'));
  var bO = mkR(); bO.fw[0].inP = 0; for (k = 0; k < 8; k++) bO.step(1, on6()); bO.act('fw-in-open-1'); for (k = 0; k < 40; k++) bO.step(1, on6());
  ok(!bO.broken.fw1 && bO.fw[0].run, 'RBMK ПЭН-1: 警報の後すぐ入口弁を開ければ壊れない');
  var c3 = hist(mkR(), 'fw1', function (b) { b.fw[0].outP = 0; }, 110);
  ok(c3[0] > 25 && c3[0] < 40 && c3[1] > 85 && c3[1] < 96, 'RBMK ПЭН-1: 出口弁閉 → 警報 → 約 90 秒で過熱破損', c3.join('/'));
  var c4 = hist(mkR(), 'fw1', function (b) { b.fw[0].outP = 0; b.fwMfv.p = 1; }, 110);
  ok(c4[0] == null && c4[1] == null, 'RBMK ПЭН-1: ミニマムフロー弁 開なら締切でも壊れない');
})();

// ============================================================================
// 2. 2号機 PWR 412型
// ============================================================================
console.log('=== 2号機 PWR ===');
(function () {
  var sb = loadCtx(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/plants/engine-pwr.js', 'js/pwr-bop.js']);
  var simC = sb.PowerPlantSimPWR.createSimulator('cold_shutdown');
  var bopC = new sb.PwrBOP.PwrBOP(simC, 'cold_shutdown');
  ok(['msiv1', 'msiv2', 'msiv3', 'msiv4', 'fiv1', 'fwpS1', 'fwpD1', 'chg', 'ltd', 'porvB1'].every(function (v) { return simC.pvPos(v) === 0; }), 'PWR 冷態: コア主要弁 全閉');
  ok(bopC.xv.cp1 === 0 && bopC.xv.cw1 === 0 && bopC.xv.msrV === 0 && bopC.xv.sgbdV === 0, 'PWR 冷態: 拡張配管弁(CP/CW/MSR/SGBD) 閉');

  // 途中停止 (msiv1 40s, 冷態は ΔP=0 で開ける)
  simC.valveCmd('msiv1', true);
  stepSim(simC, 20);
  simC.valveStop('msiv1');
  var mid = simC.pvPos('msiv1');
  stepSim(simC, 15);
  ok(mid > 0.35 && mid < 0.65 && Math.abs(simC.pvPos('msiv1') - mid) < 0.01 && simC.pvGo('msiv1') === null, 'PWR 途中停止: msiv1 中間保持', (mid * 100).toFixed(0) + '%');

  // 電源・計装空気喪失
  simC.acLost = true;
  ok(typeof simC.valveCmd('fwpS1', true) === 'string', 'PWR AC 喪失: AC MOV(fwpS1) 操作不能');
  ok(simC.valveCmd('afwD1', true) === null, 'PWR AC 喪失中も DC MOV(afwD1) は操作可');
  simC.dcLost = true;
  ok(typeof simC.valveCmd('afwD2', true) === 'string', 'PWR DC 喪失: DC MOV(afwD2) 操作不能');
  simC.acLost = false; simC.dcLost = false;
  simC.pv.msiv1.p = 1; simC.pv.msiv1.t = null;
  simC.iaLost = true;
  stepSim(simC, 10);
  ok(simC.pvPos('msiv1') === 0, 'PWR IA 喪失: AOV(msiv1 fail:0) フェイルセーフ全閉');
  simC.iaLost = false;

  // ΔP > 0.5 MPa 阻止・バイパス均圧・ウォーターハンマー
  var simR = sb.PowerPlantSimPWR.createSimulator('rated');
  simR.pv.msiv1.p = 0; simR.pv.msiv2.p = 0; simR.pv.msiv3.p = 0; simR.pv.msiv4.p = 0;
  simR._pw = { ms: { warm: 0, pDn: 0, dp: simR.sgPressureMPa, hammer: 0, tempC: 35, _hEvt: false } };
  ok(typeof simR.valveCmd('msiv1', true) === 'string', 'PWR MSIV: ΔP>0.5 MPa で開阻止');
  simR.valveCmd('msByp', true);
  for (var k = 0; k < 240; k++) { simR.step(1, 1); if (simR._pw.ms.dp < 0.4) break; }
  ok(simR._pw.ms.dp <= 0.5 && simR.valveCmd('msiv1', true) === null, 'PWR MSIV: 暖管バイパス均圧後に開許可', 'ΔP=' + simR._pw.ms.dp.toFixed(2));
  // ウォーターハンマー
  simR._pw.ms.warm = 0; simR._pw.ms.tempC = 35; simR.pv.msDrn.p = 0; simR.pv.msiv1.p = 0.5;
  stepSim(simR, 5);
  ok(simR._pw.ms.hammer > 0.2, 'PWR 主蒸気管: 暖管・ドレン不足でウォーターハンマー発生');

  // ポンプ保護 (締切過熱 vs mfv 回避 / 吸込閉キャビ)
  var simP1 = sb.PowerPlantSimPWR.createSimulator('rated');
  simP1.pv.fwpD1.p = 0; simP1.pv.mfv1.p = 1;
  stepSim(simP1, 110);
  ok(!simP1.mfwBroken[0], 'PWR MFP-1: 吐出閉でもミニマムフロー弁開なら締切破損回避');
  simP1.pv.mfv1.p = 0;
  stepSim(simP1, 100);
  ok(simP1.mfwBroken[0], 'PWR MFP-1: 吐出閉＋ミニマムフロー閉で締切破損');
  var simP2 = sb.PowerPlantSimPWR.createSimulator('rated');
  simP2.pv.fwpS2.p = 0;
  stepSim(simP2, 25);
  ok(simP2.mfwBroken[1], 'PWR MFP-2: 吸込弁閉でキャビテーション破損');

  // 弁固着 (valve.stuck)
  var simS = sb.PowerPlantSimPWR.createSimulator('rated');
  ok(simS.faultTypes().indexOf('valve.stuck') >= 0, 'PWR faultTypes に valve.stuck あり');
  simS.injectFault({ type: 'valve.stuck', value: 'chg' });
  stepSim(simS, 2);
  ok(typeof simS.valveCmd('chg', false) === 'string', 'PWR valve.stuck 注入で chg 操作阻止');

  // PWR BOP RWST / CV サンプ相互排他・低水位阻止・timed xv
  var simB = sb.PowerPlantSimPWR.createSimulator('rated');
  var bopB = new sb.PwrBOP.PwrBOP(simB, 'rated');
  bopB.safe.sumpPct = 5;
  var rSumpLow = bopB.act('xv-sumpV-open');
  ok(typeof rSumpLow === 'string', 'PWR BOP: サンプ水位低でサンプ再循環弁 開阻止', String(rSumpLow));
  bopB.safe.sumpPct = 50;
  var rMut = bopB.act('xv-sumpV-open');
  ok(typeof rMut === 'string', 'PWR BOP: RWST 開中はサンプ再循環弁 開阻止 (相互排他)', String(rMut));
  bopB.act('xv-rwstV-close');
  for (var w = 0; w < 30; w++) bopB.step(1, 1);
  ok(bopB.xv.rwstV === 0 && bopB.act('xv-sumpV-open') === true, 'PWR BOP: RWST 全閉後にサンプ再循環弁 開許可');
  bopB.step(5, 1); bopB.act('xv-sumpV-stop');
  var svMid = bopB.xv.sumpV;
  bopB.step(5, 1);
  ok(svMid > 0.1 && svMid < 0.9 && Math.abs(bopB.xv.sumpV - svMid) < 0.01, 'PWR BOP: xv 弁途中停止・中間保持', (svMid * 100).toFixed(0) + '%');
})();

// ============================================================================
// 3. 3号機 BWR-5
// ============================================================================
console.log('=== 3号機 BWR-5 ===');
(function () {
  var sb = loadCtx(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/plants/engine-bwr.js']);
  var simC = sb.PowerPlantSimBWR.createSimulator('cold_shutdown');
  ok(['msivI1', 'msivO1', 'fwpS1', 'fwpD1', 'fwL1', 'rcS1', 'rcD1', 'rcicSt'].every(function (v) { return simC.pvPos(v) === 0; }), 'BWR 冷態: 主要弁 全閉');
  simC.valveCmd('rcS1', true); stepSim(simC, 30); simC.valveStop('rcS1');
  var mid = simC.pvPos('rcS1'); stepSim(simC, 15);
  ok(mid > 0.35 && mid < 0.65 && Math.abs(simC.pvPos('rcS1') - mid) < 0.01, 'BWR 途中停止: rcS1 中間保持', (mid * 100).toFixed(0) + '%');

  var simR = sb.PowerPlantSimBWR.createSimulator('rated');
  ok(simR.faultTypes().indexOf('valve.stuck') >= 0, 'BWR faultTypes に valve.stuck あり');
  simR.pv.rcS1.p = 0; stepSim(simR, 25);
  ok(simR.loopTrip && simR.loopTrip[0] && simR._pg.rrp1.broken, 'BWR RRP-A: 吸込弁閉でキャビテーション破損');
  simR.pv.fwpD1.p = 0; simR.pv.mfv.p = 1; stepSim(simR, 105);
  ok(!simR.fwpBroken[0], 'BWR FWP-A: mfv 開なら締切破損回避');
  simR.pv.mfv.p = 0; stepSim(simR, 100);
  ok(simR.fwpBroken[0], 'BWR FWP-A: 吐出閉＋mfv 閉で締切破損');

  // MSIV ΔP 阻止 & IA 喪失フェイルクローズ
  var simM = sb.PowerPlantSimBWR.createSimulator('rated');
  simM.iaLost = true; stepSim(simM, 10);
  ok(simM.pvPos('msivI1') === 0 && simM.pvPos('msivO1') === 0, 'BWR IA 喪失: MSIV フェイルセーフ全閉');
  simM.iaLost = false; simM._pw = { ms: { warm: 0, pDn: 0, dp: simM.pressureMPa, hammer: 0, tempC: 35, _hEvt: false } };
  ok(typeof simM.valveCmd('msivI1', true) === 'string', 'BWR MSIV: ΔP>0.5 MPa で開阻止');
})();

// ============================================================================
// 4. 4号機 BN-800
// ============================================================================
console.log('=== 4号機 BN-800 ===');
(function () {
  var sb = loadCtx(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/plants/holdpoint.js', 'js/plants/engine-bn800.js']);
  var simC = sb.PowerPlantSimBN800.createSimulator('cold');
  ok(['na2Iso1', 'na2Iso2', 'na2Iso3', 'sgFw1', 'sgSt1', 'msv', 'fwpS1', 'fwpD1', 'cwD1', 'cpD1'].every(function (v) { return simC.pvPos(v) === 0; }), 'BN-800 冷態: 主要弁 全閉');
  ok(simC.pvPos('vb') === 1 && simC.pvPos('ahxV1') === 1, 'BN-800 冷態: 真空破壊弁・AHX 弁 開');
  ok(simC.faultTypes().indexOf('valve.stuck') >= 0, 'BN-800 faultTypes に valve.stuck あり');

  // Na 凍結インターロック (<150℃)
  simC.secCold[0] = 135; stepSim(simC, 2);
  ok(typeof simC.valveCmd('na2Iso1', true) === 'string' && simC.alarms.NA_FREEZE, 'BN-800 Na 凍結域 (<150℃): 2次 Na 隔離弁 開阻止 & NA_FREEZE 警報');
  simC.secCold[0] = 220; simC.secHot[0] = 230;
  ok(simC.valveCmd('na2Iso1', true) === null, 'BN-800 Na 温度回復 (>150℃): 2次 Na 隔離弁 開許可');

  // 途中停止 + 主蒸気 ΔP 阻止
  var simR = sb.PowerPlantSimBN800.createSimulator('rated');
  simR.pv.msv.p = 0; simR._pw = { ms: { warm: 0, pDn: 0, dp: simR.steamP, hammer: 0, tempC: 35, _hEvt: false } };
  ok(typeof simR.valveCmd('msv', true) === 'string', 'BN-800 主蒸気元弁: ΔP>0.5 MPa で開阻止');
  simR.valveCmd('msByp', true);
  for (var i = 0; i < 240; i++) { simR.step(1, 1); if (simR._pw.ms.dp < 0.4) break; }
  ok(simR._pw.ms.dp <= 0.5 && simR.valveCmd('msv', true) === null, 'BN-800 主蒸気元弁: バイパス均圧後に開許可');
  simR.pvStick('sgFw1');
  ok(typeof simR.valveCmd('sgFw1', false) === 'string', 'BN-800 pvStick で操作阻止');
})();

// ============================================================================
// 5. 5号機 CANDU 6
// ============================================================================
console.log('=== 5号機 CANDU 6 ===');
(function () {
  var sb = loadCtx(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/plants/holdpoint.js', 'js/plants/engine-candu6.js']);
  var simC = sb.PowerPlantSimCANDU6.createSimulator('cold');
  ok(['htpS1', 'htpD1', 'msiv1', 'fiv1', 'fwpS1', 'fwpD1', 'cwD1', 'cpD1', 'pzIso', 'bldIso', 'modPur'].every(function (v) { return simC.pvPos(v) === 0; }), 'CANDU 6 冷態: 主要弁 全閉');
  ok(simC.pvPos('sdcIn') === 1 && simC.pvPos('sdcOut') === 1 && simC.pvPos('sds2Iso') === 1 && simC.pvPos('vb') === 1, 'CANDU 6 冷態: SDC・SDS2・VB 開');
  ok(simC.faultTypes().indexOf('valve.stuck') >= 0, 'CANDU 6 faultTypes に valve.stuck あり');

  // SDC 過圧阻止 (>2.5 MPa / >177℃) + 2.8 MPa 自動閉鎖 + SDS2 閉阻止
  var simR = sb.PowerPlantSimCANDU6.createSimulator('rated');
  ok(typeof simR.valveCmd('sdcIn', true) === 'string', 'CANDU 6 SDC 隔離弁: 高圧 (>2.5MPa/177℃) で開阻止');
  ok(typeof simR.valveCmd('sds2Iso', false) === 'string', 'CANDU 6 SDS2 隔離弁: 運転中 (n>1%) 閉阻止');
  simR.pv.sdcIn.p = 1; simR.pv.sdcOut.p = 1; simR.htP = 3.2;
  stepSim(simR, 25);
  ok(simR.pvPos('sdcIn') < 0.05 && simR.pvPos('sdcOut') < 0.05, 'CANDU 6 SDC 隔離弁: 1次圧 >2.8 MPa で自動閉鎖');

  // HTP キャビテーション
  var simP = sb.PowerPlantSimCANDU6.createSimulator('rated');
  simP.pv.htpS1.p = 0; stepSim(simP, 25);
  ok(simP.htpBroken && simP.htpBroken[0], 'CANDU 6 HTP-1: 吸込弁閉でキャビテーション破損');
})();

// ============================================================================
// 6. 6号機 VVER-1200
// ============================================================================
console.log('=== 6号機 VVER-1200 ===');
(function () {
  var sb = loadCtx(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/plants/holdpoint.js', 'js/plants/engine-vver1200.js']);
  var simC = sb.PowerPlantSimVVER1200.createSimulator('cold');
  ok(['gzz1', 'bzok1', 'fiv1', 'fwpS1', 'fwpD1', 'cwD1', 'cpD1', 'pzrSpB', 'borV', 'dilV', 'ge1'].every(function (v) { return simC.pvPos(v) === 0; }), 'VVER-1200 冷態: 主要弁 全閉');
  ok(simC.pvPos('rhrIn') === 1 && simC.pvPos('rhrOut') === 1 && simC.pvPos('hpiV') === 1 && simC.pvPos('spotV') === 1 && simC.pvPos('vb') === 1, 'VVER-1200 冷態: RHR・HPI・СПОТ・VB 開');
  ok(simC.faultTypes().indexOf('valve.stuck') >= 0, 'VVER-1200 faultTypes に valve.stuck あり');

  // RHR 過圧阻止 (>3.0 MPa / >180℃) + 3.2 MPa 自動閉鎖 + БЗОК ΔP 阻止
  var simR = sb.PowerPlantSimVVER1200.createSimulator('rated');
  ok(typeof simR.valveCmd('rhrIn', true) === 'string', 'VVER-1200 RHR 隔離弁: 高圧 (>3.0MPa/180℃) で開阻止');
  simR.pv.rhrIn.p = 1; simR.pv.rhrOut.p = 1; simR.p1 = 3.6;
  stepSim(simR, 25);
  ok(simR.pvPos('rhrIn') < 0.05 && simR.pvPos('rhrOut') < 0.05, 'VVER-1200 RHR 隔離弁: 1次圧 >3.2 MPa で自動閉鎖');
  simR.pv.bzok1.p = 0; simR.pv.bzok2.p = 0; simR.pv.bzok3.p = 0; simR.pv.bzok4.p = 0;
  simR._pw = { ms: { warm: 0, pDn: 0, dp: simR.steamP, hammer: 0, tempC: 35, _hEvt: false } };
  ok(typeof simR.valveCmd('bzok1', true) === 'string', 'VVER-1200 БЗОК: ΔP>0.5 MPa で開阻止');
})();

// ============================================================================
// 7. 7号機 GTHTR300
// ============================================================================
console.log('=== 7号機 GTHTR300 ===');
(function () {
  var sb = loadCtx(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/plants/holdpoint.js', 'js/plants/engine-gthtr300.js']);
  var simC = sb.PowerPlantSimGTHTR.createSimulator('cold');
  ok(['heIso', 'bypIso', 'heChg', 'heDis', 'tkHi', 'tkLo', 'purIn', 'purOut', 'fanD1', 'pcByp'].every(function (v) { return simC.pvPos(v) === 0; }), 'GTHTR300 冷態: 主要弁・空冷ダンパ 全閉');
  ok(simC.pvPos('scsIn') === 1 && simC.pvPos('scsOut') === 1 && simC.pvPos('vcsD1') === 1 && simC.pvPos('vcsD2') === 1, 'GTHTR300 冷態: SCS・受動 VCS ダンパ 開');
  ok(simC.faultTypes().indexOf('valve.stuck') >= 0, 'GTHTR300 faultTypes に valve.stuck あり');

  // SCS 逆流阻止 & 自動閉鎖 + VCS_CLOSED 警報
  var simR = sb.PowerPlantSimGTHTR.createSimulator('rated');
  ok(typeof simR.valveCmd('scsIn', true) === 'string', 'GTHTR300 SCS 隔離弁: 主 GT 運転中 開阻止');
  simR.pv.scsIn.p = 1; simR.pv.scsOut.p = 1;
  stepSim(simR, 15);
  ok(simR.pvPos('scsIn') < 0.05 && simR.pvPos('scsOut') < 0.05 && simR.events.some(function (e) { return e.code === 'SCS_REVFLOW'; }), 'GTHTR300 SCS 隔離弁: 主 GT 運転中に自動閉鎖 (SCS_REVFLOW)');
  simR.valveCmd('vcsD1', false); stepSim(simR, 20);
  ok(simR.alarms.VCS_CLOSED, 'GTHTR300 VCS ダンパ閉で VCS_CLOSED 警報');

  // He 在庫弁 (heChg/tkHi 閉だと充填が進まない)
  var inv0 = simC.inv;
  simC.setInv(0.8); stepSim(simC, 120);
  ok(Math.abs(simC.inv - inv0) < 0.001, 'GTHTR300 He 充填弁・高圧タンク隔離弁 閉の間は充填不可');
  simC.valveCmd('heChg', true); simC.valveCmd('tkHi', true); stepSim(simC, 180);
  ok(simC.inv > inv0 + 0.01, 'GTHTR300 He 充填弁＋高圧タンク隔離弁 開で充填進行', inv0.toFixed(3) + '→' + simC.inv.toFixed(3));
})();

// ============================================================================
// 8. 8号機 汽力火力 600MW
// ============================================================================
console.log('=== 8号機 汽力火力 ===');
(function () {
  var sb = loadCtx(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/plants/engine-steam.js']);
  var simC = sb.PowerPlantSimSteam.createSteamSimulator('cold');
  ok(['bsv1', 'bsv2', 'bfpS1', 'bfpD1', 'fwStop', 'cwD1', 'cwD2', 'bsvByp', 'bsvDrn', 'mfv'].every(function (v) { return simC.pvPos(v) === 0; }), '汽力 冷態: 主要弁 全閉');
  ok(simC.faultTypes().indexOf('valve.stuck') >= 0, '汽力 faultTypes に valve.stuck あり');

  var simR = sb.PowerPlantSimSteam.createSteamSimulator('rated');
  simR.pv.bsv1.p = 0; simR.pv.bsv2.p = 0;
  simR._pw = { ms: { warm: 0, pDn: 0, dp: simR.drumPressureMPa - 1.4, hammer: 0, tempC: 35, _hEvt: false } };
  ok(typeof simR.valveCmd('bsv1', true) === 'string', '汽力 主蒸気元弁: ΔP>0.5 MPa で開阻止');
  simR.pv.bfpD1.p = 0; simR.pv.mfv.p = 1; stepSim(simR, 105);
  ok(!simR.bfpBroken[0], '汽力 BFP-A: ミニマムフロー弁開で締切破損回避');
  simR.pv.mfv.p = 0; stepSim(simR, 100);
  ok(simR.bfpBroken[0], '汽力 BFP-A: 吐出閉＋mfv 閉で締切破損');
})();

// ============================================================================
// 9. 9号機 GTCC 840MW
// ============================================================================
console.log('=== 9号機 GTCC ===');
(function () {
  var sb = loadCtx(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/plants/engine-gtcc.js']);
  var simC = sb.PowerPlantSimGTCC.createSimulator('cold');
  ok(['fgIso', 'fgVent', 'hpSV', 'ipSV', 'lpSV', 'cwD1', 'cwD2', 'hpBypW', 'stDrn'].every(function (v) { return simC.pvPos(v) === 0; }), 'GTCC 冷態: 主要弁 全閉');
  ok(simC.faultTypes().indexOf('valve.stuck') >= 0, 'GTCC faultTypes に valve.stuck あり');

  // DBB ベント弁保護・IA 喪失時フェイルセーフ (fgIso→0, fgVent→1)
  var simR = sb.PowerPlantSimGTCC.createSimulator('rated');
  ok(typeof simR.valveCmd('fgVent', true) === 'string', 'GTCC DBB: 燃焼中＋燃料元弁開でベント弁 開阻止');
  simR.iaLost = true; stepSim(simR, 10);
  ok(simR.pvPos('fgIso') === 0 && simR.pvPos('fgVent') === 1, 'GTCC IA 喪失: fgIso フェイルクローズ(0) & fgVent フェイルオープン(1)');
  simR.iaLost = false;

  // 燃料元弁閉・ベント弁開では点火阻止
  simC.startFan(); simC.commandPurge(); stepSim(simC, 150);
  ok(simC.commandIgnite() === false, 'GTCC 点火: fgIso 閉では点火阻止');
  simC.valveCmd('fgIso', true); simC.valveCmd('fgVent', true); stepSim(simC, 25);
  ok(simC.commandIgnite() === false, 'GTCC 点火: DBB fgVent 開では点火阻止');
  simC.valveCmd('fgVent', false); stepSim(simC, 10);
  ok(simC.commandIgnite() === true, 'GTCC 点火: fgIso 開・fgVent 閉で点火許可');
})();

// ============================================================================
// 10. 10号機 揚水式水力
// ============================================================================
console.log('=== 10号機 揚水式水力 ===');
(function () {
  var sb = loadCtx(['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/plants/engine-hydro.js']);
  var simS = sb.PowerPlantSimHydro.createHydroSimulator('standby');
  ok(['dg1', 'byp1', 'iv1', 'dg6', 'byp6', 'iv6'].every(function (v) { return simS.pvPos(v) === 0; }), '揚水 待機: 吸出し管ゲート・バイパス弁・入口弁 全閉');
  ok(simS.faultTypes().indexOf('valve.stuck') >= 0, '揚水 faultTypes に valve.stuck あり');
  var info0 = simS.pvInfo('iv1');
  ok(info0 && info0.dpUnit === 'm' && info0.dp > 350, '揚水 iv1 差圧: 静水頭 ΔP [m] を報告', info0.dp.toFixed(0) + ' ' + info0.dpUnit);
  ok(typeof simS.valveCmd('iv1', true) === 'string', '揚水 iv1: 吸出し管ゲート・バイパス閉で開阻止');
  simS.valveCmd('dg1', true); stepSim(simS, 125);
  ok(typeof simS.valveCmd('iv1', true) === 'string', '揚水 iv1: 吸出し管ゲート開でもバイパス未均圧なら開阻止');
  simS.valveCmd('byp1', true); stepSim(simS, 22);
  ok(simS.pvInfo('iv1').dp === 0 && simS.valveCmd('iv1', true) === null, '揚水 iv1: バイパス均圧後に ΔP=0 m で開許可');
  stepSim(simS, 65);
  ok(typeof simS.valveCmd('dg1', false) === 'string', '揚水 dg1: 入口弁開中は閉阻止');
})();

// ============================================================================
// 11. 多言語 PPValves.tr (EN / RU 日本語漏れ 0 件)
// ============================================================================
console.log('=== 多言語 PPValves.tr 検証 ===');
(function () {
  var PPV = require(path.join(BASE, 'js/plants/pipe-valves.js'));
  var jaRe = /[\u3040-\u30ff\u4e00-\u9fff]/;
  var engines = [
    ['pwr', 'js/plants/engine-pwr.js', 'PowerPlantSimPWR', 'createSimulator'],
    ['bwr', 'js/plants/engine-bwr.js', 'PowerPlantSimBWR', 'createSimulator'],
    ['bn800', 'js/plants/engine-bn800.js', 'PowerPlantSimBN800', 'createSimulator'],
    ['candu6', 'js/plants/engine-candu6.js', 'PowerPlantSimCANDU6', 'createSimulator'],
    ['vver1200', 'js/plants/engine-vver1200.js', 'PowerPlantSimVVER1200', 'createSimulator'],
    ['gthtr300', 'js/plants/engine-gthtr300.js', 'PowerPlantSimGTHTR', 'createSimulator'],
    ['steam', 'js/plants/engine-steam.js', 'PowerPlantSimSteam', 'createSteamSimulator'],
    ['gtcc', 'js/plants/engine-gtcc.js', 'PowerPlantSimGTCC', 'createSimulator'],
    ['hydro', 'js/plants/engine-hydro.js', 'PowerPlantSimHydro', 'createHydroSimulator']
  ];
  var leaks = [];
  engines.forEach(function (e) {
    var files = ['js/plants/faults.js', 'js/plants/pipe-valves.js'];
    if (e[0] === 'bn800' || e[0] === 'candu6' || e[0] === 'vver1200' || e[0] === 'gthtr300') files.push('js/plants/holdpoint.js');
    if (e[0] === 'pwr' || e[0] === 'bwr') files.push('js/nuke-inst.js');
    files.push(e[1]);
    var sb = loadCtx(files);
    var sim = sb[e[2]][e[3]]('rated');
    Object.keys(sim.PV_SPEC || {}).forEach(function (k) {
      var lbl = sim.PV_SPEC[k].label || k;
      ['en', 'ru'].forEach(function (lang) {
        var tr = PPV.tr(lbl, lang);
        if (jaRe.test(tr)) leaks.push(e[0] + '.' + k + '(' + lang + '): ' + lbl + ' => ' + tr);
      });
    });
  });
  var lockSamples = [
    '操作許可', '故障: 弁固着', 'AC 電源喪失 (操作不能)', 'DC 電源喪失 (操作不能)', '計装空気 喪失 (フェイルセーフ動作)',
    '開動作中 (42%)', '閉動作中 (58%)', '中間保持 (50%)',
    '開阻止: 前後差圧 高 (ΔP 6.50 MPa — 暖管バイパスで均圧)',
    '主蒸気元弁: 前後差圧過大 (12.00 MPa > 0.50 MPa) — 暖管バイパス弁で均圧要',
    '2次 Na ループ1 隔離弁: Na 凍結域 (135℃ < 150℃) のため操作阻止',
    '2次 Na ドレン弁: Na 凍結域 (135℃ < 150℃) のため操作阻止',
    '2次 Na ドレン弁: ГЦН-2-1 運転中のため開阻止',
    'SDC 隔離弁: 過圧保護阻止 (1次圧 9.90 MPa / 285℃ > 2.50 MPa・177℃)',
    'RHR 隔離弁: 過圧保護阻止 (1次圧 15.70 MPa / 320℃ > 3.00 MPa・180℃)',
    'SCS 隔離弁: 逆流・過圧阻止 (主GT運転中 3600 rpm > 600 rpm)',
    '1号 入口弁: バイパス弁が全開でない (前後水圧差 387 m)',
    '1号 入口弁: 吸出し管ゲートが全開でない',
    '1号 吸出し管ゲート: 入口弁が全閉でない',
    '燃料ベント弁: 燃焼中かつ元弁開のため開阻止 (DBB 保護)',
    'SDS2 隔離弁: 運転中の閉止阻止 (安全停止系保護)',
    'RWST 吸込弁と格納容器サンプ再循環弁は同時開不可',
    'サンプ水位不足 (格納容器サンプ再循環不可)',
    'P-14 SG 水位異常高 隔離信号中',
    'MSIV 隔離信号 継続中',
    '2次 Na ポンプ ГЦН-2-1 締切運転 温度上昇 (吐出弁/ミニマムフロー閉)', '主蒸気母管 ウォーターハンマー発生 (暖管・ドレン抜き不足)', 'HRSG 高圧主蒸気管 ウォーターハンマー発生 (暖管・ドレン抜き不足)',
    '計装空気圧縮機 A 自動起動 (空気槽 圧力 低)', '計装空気圧縮機 B 停止 (交流電源 喪失)', '計装空気圧縮機 A 故障停止', '計装空気圧縮機 A: AC 電源喪失 (操作不能)', '計装空気圧縮機 B: 故障中 (修理要)',
    '計装空気圧 低', '計装空気 喪失', '計装空気 喪失: 空気作動弁 フェイルセーフ動作', '計装空気 復旧',
    '弁 固着', '締切運転', 'キャビテーション', '主循環ポンプ P-3 入口弁: 弁 固着故障 (動作不能)',
    'ПЭН-1 キャビテーション (入口弁 閉)', 'P-1 締切運転 温度上昇 (出口弁 閉)', 'BFP-A キャビテーション警報 (吸込弁閉/吸込水頭低)', 'BFP-A 締切運転過熱により破損・トリップ', '主蒸気管 ウォーターハンマー発生 (暖管・ドレン抜き不足)'
  ];
  lockSamples.forEach(function (s) {
    ['en', 'ru'].forEach(function (lang) {
      var tr = PPV.tr(s, lang);
      if (jaRe.test(tr)) leaks.push('lock(' + lang + '): ' + s + ' => ' + tr);
    });
  });
  ok(leaks.length === 0, 'PPValves.tr EN/RU 全号機弁名・インターロック文に日本語漏れ 0 件', leaks.length ? leaks.slice(0, 5).join(' | ') : '0 leaks');
})();

// ============================================================================
// 計装空気 (圧縮機 2 台・空気槽・空気作動弁のフェイルセーフ)。1〜9 号機
// ============================================================================
console.log('=== 計装空気 ===');
(function () {
  var N = 'js/plants/faults.js js/plants/pipe-valves.js js/nuke-inst.js js/plants/holdpoint.js'.split(' ');
  // [名前, エンジン, 空気が切れると閉まる弁, 開く弁]
  [['pwr', 'PWR', 'msiv1', null], ['bwr', 'BWR', 'msivI1', null], ['bn800', 'BN800', 'arSupV', 'vb'], ['candu6', 'CANDU6', 'msiv1', 'vb'], ['vver1200', 'VVER1200', 'bzok1', 'vb'],
   ['gthtr300', 'GTHTR300', 'heChg', null], ['steam', 'Steam', null, 'mfv'], ['gtcc', 'GTCC', 'fgIso', 'fgVent']].forEach(function (c) {
    var sb = loadCtx(N.concat(['js/plants/engine-' + c[0] + '.js'])), P = sb.PPValves, f0 = P.IA;
    var key = Object.keys(sb).filter(function (k) { return /^PowerPlantSim/.test(k); })[0], sim = (sb[key].createSimulator || sb[key].createSteamSimulator)('rated');
    if (!sim) { ok(false, c[1] + ' 計装空気: 計算を作れない', key); return; }
    // 計算の中の弁・空気だけを進める (炉の動きは関係ない)
    function run(sec) { for (var t = 0; t < sec; t++) sim._pvStep(1); }
    run(3600);
    ok(sim._ia.p > 0.64 && sim._ia.p < 0.73 && !sim._ia.on[1], c[1] + ' 計装空気: 常用 1 台で 0.66〜0.72 MPa', sim._ia.p.toFixed(3));
    sim.iaCmd(0, false); var t = 0;
    while (t < 3600 && !sim._ia.on[1] && !sim._ia.on[0]) { run(1); t++; }
    ok(sim._ia.on[1] || sim._ia.on[0], c[1] + ' 計装空気: 圧力 低で予備機が自動起動', t + ' s / ' + sim._ia.p.toFixed(3) + ' MPa');
    run(900); ok(!sim._ia.low && sim._ia.p > 0.6, c[1] + ' 計装空気: 予備機で圧力が戻る', sim._ia.p.toFixed(3));
    // 停電: 圧縮機が止まり、空気槽の残りだけになる
    sim.acLost = true; t = 0; while (t < 7200 && !sim._ia.lost) { run(1); t++; }
    ok(t > 500 && t < 1800, c[1] + ' 計装空気: 停電で空気槽の残りが切れるまで', (t / 60).toFixed(1) + ' 分');
    run(60);
    if (c[2]) ok(sim.pvPos(c[2]) < 0.01, c[1] + ' 計装空気 喪失: ' + c[2] + ' 閉 (FC)', String(sim.pvPos(c[2])));
    if (c[3]) ok(sim.pvPos(c[3]) > 0.99, c[1] + ' 計装空気 喪失: ' + c[3] + ' 開 (FO)', String(sim.pvPos(c[3])));
    var why = sim.valveCmd(c[2] || c[3], !!c[2]);
    ok(typeof why === 'string' && /計装空気/.test(why), c[1] + ' 計装空気 喪失: 操作できない', String(why));
    ok(typeof sim.iaCmd(0, true) === 'string', c[1] + ' 停電中は圧縮機を起動できない');
    var js = JSON.parse(JSON.stringify(sim._ia)); ok(js.lost === true && isFinite(js.p), c[1] + ' 計装空気: 状態が保存できる');
    sim.acLost = false; run(1200);
    ok(!sim._ia.lost && !sim._ia.low, c[1] + ' 計装空気: 受電で復旧', sim._ia.p.toFixed(3));
    // 漏れと圧縮機の故障の注入
    var id = sim.injectFault && sim.injectFault({ type: 'ia.leak', value: 100, dur: null });
    run(2400); ok(sim._ia.lost, c[1] + ' 計装空気: 大漏れ (100 Nm3/min) は 2 台でも支えられない', sim._ia.p.toFixed(3));
    if (id != null) sim.clearFault(typeof id === 'object' ? id.id : id); run(1800); ok(!sim._ia.lost, c[1] + ' 計装空気: 漏れを止めると戻る', sim._ia.p.toFixed(3));
  });
  // 1 号機
  var E = require(path.join(BASE, 'js/engine.js')), B = require(path.join(BASE, 'js/rbmk-bop.js')), z = [0, 0, 0, 0, 0, 0, 0, 0];
  var sim = E.createSimulator('rbmk1000', 'cold_shutdown'), bop = B.create(sim, 'cold_shutdown', { role: 'op', malfunctions: false }), i;
  bop.step(5, z); ok(bop.air && bop.air.p > 0.6, 'RBMK 計装空気: 冷態でも圧縮機は運転中', bop.air.p.toFixed(3));
  ok(bop.act('iac-stop-1') === true && !bop.air.on[0] && bop.act('iac-start-1') === true && bop.air.on[0] === 1, 'RBMK 計装空気: 圧縮機の起動・停止');
  bop.msivOpen = true; bop.air.p = 0.41; bop.air.auto = false; bop.air.on = [0, 0];
  for (i = 0; i < 90; i++) bop.step(1, z);
  ok(bop.air.lost && !bop.msivOpen && bop.msDrn.p > 0.99 && bop.fwMfv.p > 0.99, 'RBMK 計装空気 喪失: 主蒸気隔離弁 閉・ドレン弁とミニマムフロー弁 開');
  ok(/計装空気/.test(String(bop.act('msdrn-close'))) && /計装空気/.test(bop.msivLock(true)), 'RBMK 計装空気 喪失: 操作できない');
  ok(B.alarmsOf(bop.getState()).some(function (a) { return a.id === 'IA_LOST'; }), 'RBMK 計装空気 喪失: 警報');
  bop.air.auto = true; for (i = 0; i < 1200; i++) bop.step(1, z);
  ok(!bop.air.lost && bop.act('msdrn-close') === true, 'RBMK 計装空気: 復旧すると操作できる', bop.air.p.toFixed(3));
})();

// ============================================================================
// 弁の故障の起票・修理と、現場員の手動ハンドル (1-2)。1〜10 号機
// ============================================================================
console.log('=== 弁の修理・現場操作 ===');
(function () {
  var N = 'js/plants/faults.js js/plants/pipe-valves.js js/nuke-inst.js js/plants/holdpoint.js js/bop-common.js'.split(' ');
  // [ファイル, 名前, 電動の弁, 補機の計算 (無ければ自分で持つ)]
  [['pwr', 'PWR', 'PwrBOP'], ['bwr', 'BWR', 'BwrBOP'], ['bn800', 'BN800'], ['candu6', 'CANDU6'], ['vver1200', 'VVER1200'], ['gthtr300', 'GTHTR300'], ['steam', 'Steam', 'SteamBOP'], ['gtcc', 'GTCC', 'GtccBOP'], ['hydro', 'Hydro', 'HydroBOP']].forEach(function (c) {
    var sb = loadCtx(N.concat(['js/plants/engine-' + c[0] + '.js'])), P = sb.PPValves;
    var key = Object.keys(sb).filter(function (k) { return /^PowerPlantSim/.test(k); })[0], K = sb[key], sim = (K.createSimulator || K.createSteamSimulator || K.createHydroSimulator)('rated');
    var spec = sim.PV_SPEC, id = Object.keys(spec).filter(function (k) { return (spec[k].pwr || 'AC') === 'AC' && !spec[k].lock && !/^(msiv|fiv|porv|bzok|erv)/i.test(k) && sim.pvPos(k) > 0.99; })[0];
    if (!id) id = Object.keys(spec).filter(function (k) { return (spec[k].pwr || 'AC') === 'AC' && sim.pvPos(k) > 0.99; })[0];
    if (c[0] === 'hydro') { id = 'byp1'; sim.pv.byp1.p = 1; }   // 10 号機の弁は全部直流
    var m = sim._mt || { broken: {}, reports: [] }, n = 0;
    function run(sec) { for (var t = 0; t < sec; t++) { sim._pvStep(1); if (!sim._mt) P.linkMaint(sim, { broken: m.broken, reports: m.reports, report: function (eq, nm, msg, dur) { m.broken[eq] = true; m.reports.unshift({ id: ++n, eq: eq, name: nm, msg: msg, st: 'new', dur: dur }); } }); } }
    function live(eq) { return m.reports.filter(function (r) { return r.eq === eq && r.st !== 'done'; }); }
    function repair(eq) { var r = live(eq)[0]; if (sim._mt) { sim.workReq(r.id); run(r.dur + 2); } else { r.st = 'done'; delete m.broken[eq]; run(1); } }
    // 固着: 1 件だけ起票され、手動でも動かず、修理で直る
    sim.pvStick(id, 0.5); run(5);
    ok(live('v-' + id).length === 1 && m.reports[0].msg === '弁 固着', c[1] + ' 固着 → 現場報告に 1 件', id);
    sim.crewCmd(id); run(P.HAND.GO + 2);
    ok(typeof sim.valveCmd(id, false) === 'string', c[1] + ' 固着した弁は手動ハンドルでも動かない');
    sim.crewCmd(id); repair('v-' + id);
    ok(sim.valveCmd(id, false) === null && !live('v-' + id).length, c[1] + ' 修理が終わると固着が直る'); run(900); ok(sim.pvPos(id) === 0, c[1] + ' 修理の後、電動で全閉');
    // 駆動部の故障 + 停電: 遠隔では動かず、現場員の手動ハンドルで動く
    var f = sim.injectFault({ type: 'valve.actuator', value: id, dur: null }); run(2); sim.acLost = true; sim.dcLost = true; if (sim.loopLost != null) sim.loopLost = true;
    ok(live('v-' + id).length === 1 && typeof sim.valveCmd(id, true) === 'string', c[1] + ' 駆動部 故障 → 起票・遠隔操作不可');
    ok(sim.crewCmd(id) === null, c[1] + ' 現場員を派遣'); run(P.HAND.GO - 5); ok(typeof sim.valveCmd(id, true) === 'string', c[1] + ' 着くまでは動かせない');
    run(10); ok(sim.valveCmd(id, true) === null && sim.pvInfo(id).crew === 'at', c[1] + ' 着いたら手動ハンドルで操作できる');
    var ht = P.handTime(spec[id].open), t = 0; while (sim.pvPos(id) < 1 && t < 9000) { run(1); t++; }
    ok(Math.abs(t - ht) < 3 && ht > (spec[id].open || 20) * 3, c[1] + ' 手動の行程は電動より長い', t + ' s (電動 ' + (spec[id].open || 20) + ' s)');
    sim.acLost = false; sim.dcLost = false; if (sim.loopLost != null) sim.loopLost = false; sim.crewCmd(id); repair('v-' + id);
    ok(sim.valveCmd(id, false) === null && !(sim.faultList || sim._fl || []).some(function (e) { return e.type === 'valve.actuator'; }), c[1] + ' 修理で駆動部が直り、注入も消える');
    // 偶発故障: 切 では起きない・入 では起きる
    run(1); sim.pvMalf = false; for (t = 0; t < 40; t++) sim._pvRandom(3600); ok(!sim.pvFaults().length, c[1] + ' 偶発故障 切 では起きない');
    sim.pvMalf = true; for (t = 0; t < 40; t++) sim._pvRandom(3600); ok(sim.pvFaults().length >= 1 && sim.pvFaults().length <= 6, c[1] + ' 偶発故障 入: 40 時間で', sim.pvFaults().length + ' 件');
    // 補機の計算の側: 起票 → 作業依頼 → 修理
    if (c[2]) {
      var B = require(path.join(BASE, 'js/' + c[0] + '-bop.js')), E2 = require(path.join(BASE, 'js/plants/engine-' + c[0] + '.js')), s2 = (E2.createSimulator || E2.createSteamSimulator || E2.createHydroSimulator)('rated');
      var b2 = B.create ? B.create(s2, 'rated', { malfunctions: false }) : new B[c[2]](s2, 'rated', { malfunctions: false }), reps = function () { return (b2.reports || b2._maint.state.reports).filter(function (r) { return r.eq === 'v-' + id; }); };
      var st2 = function (sec) { for (var i = 0; i < sec * 2; i++) b2.step(0.5); };
      st2(2); s2.pvStick(id, 0.7); st2(2);
      ok(reps().length === 1 && reps()[0].name === spec[id].label, c[1] + ' 補機: 固着が現場報告に載る', reps().length && reps()[0].name);
      ok(b2.act('work-req-' + reps()[0].id) === true && reps()[0].st === 'fixing' && reps()[0].left > 5000, c[1] + ' 補機: 作業依頼で修理が始まる');
      reps()[0].left = 1; st2(3); ok(reps()[0].st === 'done' && s2.pv[id].stk == null, c[1] + ' 補機: 修理完了で固着が解ける');
    }
  });
  // ポンプの損傷も起票され、修理で直る
  var sb = loadCtx(N.concat(['js/plants/engine-candu6.js'])), sm = sb[Object.keys(sb).filter(function (k) { return /^PowerPlantSim/.test(k); })[0]].createSimulator('rated');
  sm.pv.htpS1 && (sm.pv.htpS1.p = 0); sm.pv.hS1 && (sm.pv.hS1.p = 0); sm._pg = { htp1: { broken: true, nm: 'HTP-1', cavT: 0, deadT: 0 } }; sm.htpBroken[0] = true; sm._pvStep(1);
  ok(sm._mt.reports[0].eq === 'p-htp1', 'CANDU6 ポンプ 損傷 → 起票'); sm.workReq(sm._mt.reports[0].id); for (var i = 0; i < 10802; i++) sm._pvStep(1);
  ok(!sm.htpBroken[0], 'CANDU6 修理でポンプが使えるようになる');
  // 1 号機
  var E = require(path.join(BASE, 'js/engine.js')), B1 = require(path.join(BASE, 'js/rbmk-bop.js')), z = [0, 0, 0, 0, 0, 0, 0, 0];
  var bop = B1.create(E.createSimulator('rbmk1000', 'cold_shutdown'), 'cold_shutdown', { role: 'op', malfunctions: false });
  function r1(sec) { for (var i = 0; i < sec; i++) bop.step(1, z); }
  r1(2); bop.valveStick('fwiso', 0.4); r1(2);
  var rp = bop.reports.filter(function (r) { return r.eq === 'v-fwiso'; }); ok(rp.length === 1 && bop.act('work-req-' + rp[0].id) === true, 'RBMK 固着 → 起票・作業依頼'); rp[0].left = 1; r1(3); ok(bop.vstk.fwiso == null && rp[0].st === 'done', 'RBMK 修理完了で固着が解ける');
  var up = bop.valvePos('fi0') < 0.5, cmd = 'fw-in-' + (up ? 'open' : 'close') + '-1'; bop.vact.fi0 = 1; r1(2);
  ok(/駆動部 故障/.test(String(bop.act(cmd))), 'RBMK 駆動部 故障: 遠隔操作不可');
  ok(bop.act('crew-fi0') === true, 'RBMK 現場員を派遣'); r1(302); ok(bop.crew.at && bop.act(cmd) === true, 'RBMK 現場員 到着 → 手動ハンドルで操作できる');
  r1(60); var mid = bop.valvePos('fi0'); ok(mid > 0.02 && mid < 0.98, 'RBMK 手動ハンドルはゆっくり動く', mid.toFixed(2));
  r1(1200); ok(Math.abs(bop.valvePos('fi0') - (up ? 1 : 0)) < 1e-6, 'RBMK 手動ハンドルで全行程'); ok(bop.act('crew-msiv') !== true || !bop.crew || bop.crew.v !== 'msiv', 'RBMK 主蒸気隔離弁に手動ハンドルは無い');
})();

console.log('\n========================================');
console.log('HARDCORE PIPING TOTAL: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
