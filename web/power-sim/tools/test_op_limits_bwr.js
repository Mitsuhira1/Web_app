/* 3号機 BWR: 低圧の昇温 (炉心位置の水頭のサブクール) と 昇温率 55 ℃/h の監視 (js/op-limits.js)
 * 根拠: GE 運転手順書 LOP-2「昇温・昇圧」(NRC ML20066C809) */
var fs = require('fs'), path = require('path'), vm = require('vm');
var BASE = path.join(__dirname, '..');
var sb = { console: console, Math: Math, Number: Number, String: String, Array: Array, Object: Object, Boolean: Boolean, Date: Date, JSON: JSON,
  isFinite: isFinite, isNaN: isNaN, parseFloat: parseFloat, parseInt: parseInt, Intl: Intl, Set: Set, Map: Map };
sb.window = sb; sb.globalThis = sb;
['js/plants/faults.js', 'js/plants/pipe-valves.js', 'js/nuke-inst.js', 'js/bop-common.js', 'js/plants/engine-bwr.js', 'js/bwr-bop.js', 'js/op-limits.js']
  .forEach(function (f) { vm.runInNewContext(fs.readFileSync(path.join(BASE, f), 'utf8'), sb, { filename: f }); });
var ng = 0;
function check(name, ok, info) { console.log((ok ? 'ok ' : 'NG ') + name + (info ? ' (' + info + ')' : '')); if (!ok) ng++; }
function mk() {
  var sim = sb.PowerPlantSimBWR.createSimulator('cold_shutdown'), b = new sb.BwrBOP.BwrBOP(sim, 'cold_shutdown');
  b.act('rhr-stop-1'); b.act('rhr-mode-off');   // 冷態停止は RHR-A が停止時冷却で運転中。昇温の前に止める (2026-12-22 から SDC が炉水を冷やす)
  ['rcS1', 'rcD1', 'rcS2', 'rcD2', 'fwpS3', 'fwpD3', 'fwL1', 'fwL2', 'msivI1', 'msivO1', 'msivI2', 'msivO2', 'msivI3', 'msivO3', 'msivI4', 'msivO4']
    .forEach(function (v) { sim.valveCmd(v, true); });
  for (var w = 0; w < 65; w++) b.step(1, 1);
  sim.setRecircSpeed(0.45); sim.startRecircPump(0); sim.startRecircPump(1);
  for (var i = 0; i < 60; i++) b.step(1, 1);
  sim.startFeedPump(2);
  return { sim: sim, b: b };
}
function msgs(b) { return b._maint.state.msgs.map(function (m) { return m.msg || m.text || String(m); }).join(' / '); }
function heat(p, lo, hi, until, maxS) {
  var T = [], t = 0, max = 0, maxHot = 0;
  for (var k = 0; k < maxS; k++) {
    if (k % 30 === 0) { var g = p.sim.getState(); if (g.powerFrac < lo) p.sim.moveRods(-1 / 48); else if (g.powerFrac > hi) p.sim.moveRods(1 / 48); }
    p.b.step(1, 1);
    if (k % 60 === 0) { T.push(p.sim.getState().coolantTempC); var n = T.length; if (n > 60) { var r = T[n - 1] - T[n - 61]; max = Math.max(max, r); if (T[n - 61] > 120) maxHot = Math.max(maxHot, r); } }
    if (p.sim.getState().scramActive || until(p.sim.getState())) break;
  }
  return { t: k, max: max, maxHot: maxHot, s: p.sim.getState() };
}

var a = mk();
check('3号機の BOP に監視が入っている', !!sb.BwrBOP.BwrBOP.prototype.__olHooked);
// 加熱出力 約 0.2〜0.4% で 6.8 MPa まで
var r = heat(a, 0.002, 0.004, function (s) { return s.pressureMPa > 6.8; }, 8 * 3600);
check('加熱出力 0.2〜0.4% で 6.8 MPa まで昇圧 (スクラムなし)', r.s.pressureMPa > 6.8 && !r.s.scramActive, (r.t / 3600).toFixed(1) + ' h, ' + r.s.pressureMPa.toFixed(2) + ' MPa');
check('120 ℃ 以上の昇温率が 55 ℃/h 前後', r.maxHot < 65, r.maxHot.toFixed(1) + ' ℃/h');
check('炉心の平均ボイド率が小さいまま (< 0.06)', r.s.voidFrac < 0.06, r.s.voidFrac.toFixed(3));
// 速すぎる昇温 (出力 1.5〜3%) は逸脱
var b = mk();
heat(b, 0.015, 0.03, function (s) { return s.coolantTempC > 140; }, 3 * 3600);
check('出力 1.5〜3% の速い昇温は 55 ℃/h 逸脱', /昇温率 制限 \(55/.test(msgs(b.b)), (b.b._ol && b.b._ol.rateCount) + ' 回');
// 運転モードで再循環ポンプ 2 台停止 [NRC Bulletin 88-07 Supp.1]
var c = (function () {
  var sim = sb.PowerPlantSimBWR.createSimulator('rated'), b = new sb.BwrBOP.BwrBOP(sim, 'rated');
  for (var i = 0; i < 20; i++) b.step(1, 1);
  return { sim: sim, b: b };
})();
check('定格では 2 台停止の警告なし', !/2 台停止/.test(msgs(c.b)), c.b.nis.mode);
c.sim.stopRecircPump(0); c.sim.stopRecircPump(1);
for (var i = 0; i < 5; i++) c.b.step(1, 1);
check('運転モードで 2 台停止 → 手動スクラムの指示', /再循環ポンプ 2 台停止 \(運転モード\)/.test(msgs(c.b)), c.sim.getState().scramActive ? 'スクラム済み' : '運転中');
for (var i = 0; i < 70 && !c.sim.getState().scramActive; i++) c.b.step(1, 1);
check('スクラムせずに 1 分で未実施の記録', c.sim.getState().scramActive || /手動スクラムをしていない/.test(msgs(c.b)));
console.log(ng ? 'NG ' + ng : 'すべて ok'); process.exit(ng ? 1 : 0);
