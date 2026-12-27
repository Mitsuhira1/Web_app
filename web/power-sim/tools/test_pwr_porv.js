// 2号機 加圧器逃がし弁の開固着 (TMI 型): 灯は「閉」のまま、一次系が沸騰すると水が減っているのに加圧器の水位が上がる。元弁を閉じて安全注入を続ければ戻る
const P = require('../js/plants/engine-pwr.js');
let ng = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'NG   ') + m); if (!c) ng++; };
function run(sec, op) { const s = P.createSimulator('rated'); s.injectFault({ type: 'valve.porvStuck', value: 1 }); for (let i = 0; i < sec * 2; i++) { op && op(i / 2, s); s.step(0.5); } return s; }
{ // 食い違い: 指令と開度は「閉」、流れは続く
  const g = run(5).getState();
  ok(g.pv.porv1.p === 0 && !g.porvAutoOpen, '盤の灯と開度は「閉」'); ok(g.porvKgS > 20 && g.porvKgS < 28, '蒸気は流れ続ける ' + g.porvKgS.toFixed(1) + ' kg/s (定格圧で 26.5)');
}
{ // 自動の安全注入に任せて何もしない: 沸騰しない
  const g = run(3600).getState(); ok(g.scramActive && g.siCmd && g.subcoolK > 10 && g.rcsVoidM3 === 0, '安全注入を続ければ沸騰しない (余裕 ' + g.subcoolK.toFixed(0) + ' K)');
}
let bad;
{ // 水位の上昇にだまされて安全注入を止める
  let l0; bad = run(3600, (t, s) => { if (s.siCmd && t > 300) s.stopSafety('si'); if (t === 600) l0 = s.pressurizerLevelFrac; });
  const g = bad.getState(); ok(g.rcsVoidM3 > 40 && Math.abs(g.subcoolK) < 1, '安全注入を止めると一次系が沸騰する (蒸気 ' + g.rcsVoidM3.toFixed(0) + ' m3)');
  ok(g.pressurizerLevelFrac > l0 + 0.18 && g.rvLevelPct < 97, '水が減っているのに加圧器の水位は上がる ' + (l0 * 100).toFixed(0) + ' → ' + (g.pressurizerLevelFrac * 100).toFixed(0) + ' %、容器 ' + g.rvLevelPct.toFixed(0) + ' %');
}
{ // そこから元弁を閉じて安全注入を入れ直す
  bad.valveCmd('porvB1', false); bad.startSafety('si'); let t = 0; while (t < 5400 && !(bad.rcsVoidM3 === 0 && bad.subcoolK > 20)) { bad.step(0.5); t += 0.5; }
  ok(t < 5400 && t > 300, '元弁を閉じて安全注入を入れ直すと蒸気がつぶれて戻る (' + Math.round(t / 60) + ' 分)'); ok(bad.getState().porvKgS === 0, '元弁で流れが止まる');
}
{ // 炉心の露出: 冷却材ポンプが止まり、水が半分を切ると燃料の温度が上がる
  const s = run(1200); s.stopSafety('si'); s.pumpsCommanded = 0; s.siBlock = true; s.rcsVoidM3 = 230; const f0 = s.fuelTempC; for (let i = 0; i < 1800; i++) s.step(0.5); const f1 = s.getState().fuelTempC;
  ok(s.coreCover < 1 && f1 > f0 + 200, '炉心が露出すると燃料の温度が上がる ' + f0.toFixed(0) + ' → ' + f1.toFixed(0) + ' ℃ (15 分)');
  s.siBlock = false; s.startSafety('si'); s.valveCmd('porvB1', false); for (let i = 0; i < 7200; i++) s.step(0.5); ok(s.getState().fuelTempC < 350, '水に浸かれば冷える ' + s.getState().fuelTempC.toFixed(0) + ' ℃');
}
{ const s = P.createSimulator('rated'); for (let i = 0; i < 3600; i++) s.step(1); const g = s.getState(); ok(g.rcsVoidM3 === 0 && g.rvLevelPct === 100 && g.subcoolK > 15, '定格運転では何も起きない (余裕 ' + g.subcoolK.toFixed(1) + ' K)'); }
console.log(ng ? ng + ' 件 NG' : '全部 ok'); process.exit(ng ? 1 : 0);
