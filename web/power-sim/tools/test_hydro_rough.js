/* 10号機 揚水: 推奨外の運転帯 (ラフ領域) の積み重ねで上蓋ボルトが疲労破断 → 浸水、入口弁を手動で閉めるまで止まらない
 * (サヤノ・シュシェンスカヤ 2009 型)。根拠: Wikipedia「Sayano-Shushenskaya power station accident」(公式報告の要約)。
 * 疲労の進み方 (ラフ指標 1.0 で約 1 時間) は実機の数年分を縮めた推定。 */
var path = require('path');
var H = require(path.join(__dirname, '../js/plants/engine-hydro.js'));
var ng = 0;
function check(name, ok, info) { console.log((ok ? 'ok ' : 'NG ') + name + (info ? ' (' + info + ')' : '')); if (!ok) ng++; }
function evs(s) { return (s.events || []).map(function (e) { return e.msg; }).join(' / '); }
var t, st;
// 定格付近ではほとんど疲労しない
var a = H.createHydroSimulator('rated');
for (t = 0; t < 3600; t++) a.step(1, 1);
st = a.getState();
check('定格付近の 1 時間では疲労がほぼ進まない', st.coverFatigue < 0.05, 'rough ' + st.roughZoneIndex.toFixed(2) + ' fat ' + st.coverFatigue.toFixed(3));
// ラフ領域の出力に下げて運転を続ける
var b = H.createHydroSimulator('rated'), best = null;
for (var f = 0.2; f <= 0.8; f += 0.02) {
  var c = H.createHydroSimulator('rated'); c.setPowerDemandMW(H.PLANT.ratedGrossMW * f);
  for (t = 0; t < 300; t++) c.step(1, 1);
  var r = c.getState().roughZoneIndex; if (!best || r > best.r) best = { f: f, r: r };
}
b.setPowerDemandMW(H.PLANT.ratedGrossMW * best.f);
var tVib = null, tFail = null;
for (t = 0; t < 4 * 3600; t++) { b.step(1, 1); if (tVib == null && /振動 規定値超過/.test(evs(b))) tVib = t; if (b.coverFail) { tFail = t; break; } }
check('ラフ領域 (' + (best.f * 100).toFixed(0) + '% 出力, 指標 ' + best.r.toFixed(2) + ') で振動の警告が先に出る', tVib != null && tVib < tFail, tVib + ' s');
check('運転を続けると上蓋が破損', tFail != null, tFail + ' s');
st = b.getState();
check('破損で解列・振動高の警報', b.isolated || st.mode !== 'generate' || st.grossMW < 1, 'gross ' + st.grossMW.toFixed(0));
var up0 = b.upperVolumeM3;
for (t = 0; t < 60; t++) b.step(1, 1);
check('入口弁を閉めるまで浸水が続く', b.upperVolumeM3 < up0 - 5000 && b.floodM3 > 5000, Math.round(b.floodM3) + ' m3');
for (var i = 0; i < 3; i++) if (b.valveOpenAt(i)) b.toggleValve(i);
for (t = 0; t < 60; t++) b.step(1, 1);   // 全閉まで 45 秒
var fl = b.floodM3; for (t = 0; t < 60; t++) b.step(1, 1);
check('入口弁を全部閉めると浸水が止まる', b.floodM3 === fl);
check('破損後は再起動できない', b.setMode('generate') === false || b.mode !== 'generate');
console.log(ng ? 'NG ' + ng : 'すべて ok'); process.exit(ng ? 1 : 0);
