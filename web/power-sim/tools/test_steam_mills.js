// 8号機: ミルの切り替え (起動 → 暖機約 3 分 → 給炭、停止 → 約 2 分の払い出し)
globalThis.window = globalThis; globalThis.PPBopCommon = require('../js/bop-common.js'); globalThis.PPSFaults = require('../js/plants/faults.js'); globalThis.PPValves = require('../js/plants/pipe-valves.js');
const E = globalThis.PowerPlantSimSteam = require('../js/plants/engine-steam.js'), SB = require('../js/steam-bop.js');
let ng = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'NG   ') + m); if (!c) ng++; };
const mk = ic => { const s = E.createSteamSimulator(ic); s.step(1e-4, 1); const b = new SB.SteamBOP(s, ic); return { s, b, M: b.coal.mills, run: (n, f) => { let i = 0; for (; i < n && !(f && f()); i++) b.step(1, 1); return i; } }; };
const ics = Object.keys(E.INITIAL_CONDITIONS || E.PowerPlantSimSteam.INITIAL_CONDITIONS), ic80 = ics.find(k => /80/.test(k));
{ const o = mk(ic80), n = () => o.M.filter(m => m.run).length; o.run(120); const g0 = o.b.getState().core.grossMW, id = o.M.findIndex(m => !m.run);
  ok(n() === 4 && id === 4, '80 % 負荷ではミル 4 台、E が待機'); o.b.act('mill-start-5'); o.run(30); ok(o.M[4].warm && !o.M[4].run && o.M[4].feederPct === 0, '起動の直後は暖機。給炭はまだ');
  const t = o.run(600, () => o.M[4].run) + 30; ok(t > 150 && t < 240, '暖機 ' + t + ' 秒で給炭を始める'); o.run(60); o.b.act('mill-stop-1'); o.run(5); ok(!o.M[0].run && o.M[0].sweepT > 100 && o.M[0].outTempC > 60, '止めたミルは払い出し中'); 
  o.run(600); ok(n() === 4 && !o.M[0].run && o.M[4].run && o.M[0].sweepT === 0, 'A から E へ切り替わり、A は自動で戻らない'); const g = o.b.getState().core; ok(Math.abs(g.grossMW - g0) < 12 && g.burning, '切り替えても出力が変わらない (' + g0.toFixed(0) + ' → ' + g.grossMW.toFixed(0) + ' MW)');
  o.b.act('mill-start-1'); ok(o.run(400, () => o.M[0].run) < 200, '止めて間もないミルは、まだ温かいので早い'); }
{ // 先に止めると、残りのミルで足りなくなる
  const o = mk('rated'); o.run(60); o.b.act('mill-stop-5'); o.run(600); ok(o.b.getState().core.grossMW > 540, '定格で 1 台止めても火は消えない (' + o.b.getState().core.grossMW.toFixed(0) + ' MW)');
  const p = mk('rated'); p.run(30); p.b.act('mill-stop-5'); p.b.act('mill-start-5'); ok(p.M[4].warm, '止めた直後の起動も暖機から'); }
{ const o = mk(ic80); o.run(30); o.s.setRampRate(10); o.s.setLoadDemand ? o.s.setLoadDemand(600) : o.s.loadDemandMW = 600; let rb = false; o.run(2400, () => { rb = rb || o.s.runbackActive; return false; }); ok(!rb && o.b.getState().core.grossMW > 585 && o.M.every(m => m.run), '1 分に 10 MW で上げても、暖機が間に合う (' + o.b.getState().core.grossMW.toFixed(0) + ' MW)'); }
console.log(ng ? ng + ' 件 NG' : '全部 ok'); process.exit(ng ? 1 : 0);
