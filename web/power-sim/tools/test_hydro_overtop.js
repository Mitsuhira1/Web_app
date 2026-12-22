/* 10号機 揚水: 上池水位 高高で揚水の自動停止、水位計の指示が低いと止まらず越流→約 6 分で決壊 (タウムソーク 2005 型)
 * 根拠: Taum Sauk 上池の決壊 (FERC 独立委員会報告の要約 damfailures.org、Missouri PSC 報告) */
var path = require('path');
var H = require(path.join(__dirname, '../js/plants/engine-hydro.js'));
var ng = 0;
function check(name, ok, info) { console.log((ok ? 'ok ' : 'NG ') + name + (info ? ' (' + info + ')' : '')); if (!ok) ng++; }
function mk() { var s = H.createHydroSimulator('pumping'); s.upperVolumeM3 = H.PLANT.usableVolumeM3 * 0.985; s.lowerVolumeM3 = H.PLANT.usableVolumeM3 - s.upperVolumeM3; return s; }
function ev(s, id) { return (s.events || []).some(function (e) { return e.id === id || e.code === id || e.type === id; }); }
function evs(s) { return (s.events || []).map(function (e) { return e.msg; }).join(' / '); }

var a = mk(), t;
for (t = 0; t < 3600 && a.getState().mode === 'pump'; t++) a.step(1, 1);
var g = a.getState();
check('水位計が正しければ 高高で揚水が自動停止', /高高: 揚水 自動停止/.test(evs(a)) && !a.damBreach, t + ' s, 上池 ' + (g.upperLevelFrac * 100).toFixed(1) + '%');
check('越流しない', !/上池 越流 \(/.test(evs(a)));

var b = mk();
b.injectFault({ type: 'sensor', channel: 'upperLevel', mode: 'bias', value: -0.15 });
var tOver = null, tBreach = null;
for (t = 0; t < 7200; t++) {
  b.step(1, 1);
  if (tOver == null && /上池 越流 \(/.test(evs(b))) tOver = t;
  if (tBreach == null && b.damBreach) tBreach = t;
  if (tBreach != null && b.upperVolumeM3 <= 0) break;
}
check('水位計が 15% 低く出ると揚水が止まらず越流', tOver != null, tOver + ' s');
check('越流が続いて約 6 分で決壊', tBreach != null && tBreach - tOver >= 355 && tBreach - tOver <= 370, (tBreach - tOver) + ' s');
check('決壊で揚水は止まる', b.getState().mode !== 'pump' || b.isolated);
check('上池の水は約 25 分で流れ出る', b.upperVolumeM3 <= 0 && t - tBreach < 1600, (t - tBreach) + ' s');
check('決壊の警報', !!(b.getState().alarms && (b.getState().alarms.OVERTOP || (b.getState().alarms.filter && b.getState().alarms.some(function (x) { return x.id === 'OVERTOP' || x === 'OVERTOP'; })))), JSON.stringify(b.getState().alarms).slice(0, 120));
console.log(ng ? 'NG ' + ng : 'すべて ok'); process.exit(ng ? 1 : 0);
