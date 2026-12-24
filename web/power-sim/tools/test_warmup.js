'use strict';
// 主蒸気管の暖管 (2-1): メタル温度・昇温率・ドレン温度・熱応力の警報。node tools/test_warmup.js
var path = require('path'), P = require(path.join(__dirname, '../js/plants/pipe-valves.js')), pass = 0, fail = 0;
function ok(c, n, v) { if (c) pass++; else fail++; console.log((c ? 'ok  ' : 'NG  ') + n + (v != null ? ' (' + v + ')' : '')); }
function pipe(T) { return { tempC: T, warm: 0, pDn: 0 }; }
function run(w, sec, o) { var mx = 0, al = 0; for (var i = 0; i < sec; i++) { o.pDn = o.pUp; P.heatPipe(w, 1, o, function () { al++; }); mx = Math.max(mx, w.rate); } return { mx: mx, al: al }; }
var hot = { pUp: 7, tStm: 286, byp: 1, drn: 1, main: 0 }, w, r;
w = pipe(35); r = run(w, 600, hot); ok(r.mx > 5 && r.al === 1, '冷えた管へバイパス全開: 昇温率 高', r.mx.toFixed(1) + ' ℃/min');
w = pipe(35); r = run(w, 600, Object.assign({}, hot, { byp: 0.1 })); ok(r.mx < 5 && !r.al && w.tempC > 50, 'バイパス 10 %: 制限の内で暖まる', r.mx.toFixed(1) + ' ℃/min');
w = pipe(35); r = run(w, 600, { pUp: 1.2, tStm: 188, byp: 0.3, drn: 1, main: 0 }); ok(r.mx < 5 && !r.al, '1.2 MPa でバイパス 30 %: 制限の内', r.mx.toFixed(1));
// 昇温率を見ながら少しずつ開ける
w = pipe(35); var b = 0.1, mx = 0, t = 0; while (w.warm < 0.9 && t < 36000) { r = run(w, 60, Object.assign({}, hot, { byp: b })); mx = Math.max(mx, r.mx); if (w.rate < 3.5) b = Math.min(1, b + 0.02); t += 60; }
ok(w.warm >= 0.9 && mx < 5, '段階的に開けると、警報なしで暖管が終わる', Math.round(t / 60) + ' 分, 最大 ' + mx.toFixed(1) + ' ℃/min');
w = pipe(35); run(w, 1800, Object.assign({}, hot, { byp: 0.2 })); var d1 = w.tDrn, m1 = w.tempC, w2 = pipe(35); run(w2, 1800, Object.assign({}, hot, { byp: 0.2, drn: 0 }));
ok(d1 > 80 && Math.abs(w2.tDrn - 35) < 1, 'ドレン温度は、ドレン弁を開けると上がる', d1.toFixed(0) + ' / ' + w2.tDrn.toFixed(0)); ok(w2.tempC < m1 - 15, 'ドレンを開けないと暖まりが遅い', w2.tempC.toFixed(0) + ' < ' + m1.toFixed(0));
w = pipe(286); run(w, 1800, { pUp: 7, tStm: 286, byp: 0, drn: 0, main: 0 }); ok(w.tempC > 250, '止めても、保温された管はゆっくり冷める', w.tempC.toFixed(0)); 
['pwr', 'bwr', 'steam', 'gtcc', 'bn800'].forEach(function (u) {
  var E = require(path.join(__dirname, '../js/plants/engine-' + u + '.js')), s = (E.createSimulator || E.createSteamSimulator)('rated'), al = 0; for (var i = 0; i < 1200; i++) { s.step(1, 1); if (s._pw.ms.therm) al++; }
  ok(!al && s._pw.ms.warm > 0.95, u + ' 定格では警報が出ない', s._pw.ms.tempC.toFixed(0) + ' ℃'); });
console.log('WARMUP TOTAL: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
