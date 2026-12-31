/* 操作 1 つで出力が急に落ちないかの試験(計算だけ。2026-12-28 出力急変のレポートから)。 node tools/test_power_step.js
 * 定格で 60 秒動かしてから操作し、2 秒後・10 秒後の電気出力と熱出力の落ち方(定格に対する %)を見る。
 * トリップ・遮断器の開放・緊急停止と、それを起こす操作(5 秒で閉まる主蒸気隔離弁など)は、急なのが正しいので入れない。
 * 5〜7号機のポンプ停止の保護(棒を落とす)は、熱の落ち方が燃料の熱容量の分だけ遅れることだけを見る。 */
"use strict";
const path = require("path"), fs = require("fs"), vm = require("vm"), BASE = path.resolve(__dirname, "..");
const sb = { console, Math, Number, String, Array, Object, Boolean, Date, JSON, isFinite, isNaN, parseFloat, parseInt, Intl, Set, Map, WeakMap }; sb.window = sb; sb.globalThis = sb;
["plants/faults", "plants/pipe-valves", "plants/holdpoint", "nuke-inst", "bop-common", "engine", "rbmk-bop", "plants/engine-pwr", "plants/engine-bwr", "plants/engine-steam", "plants/engine-bn800", "plants/engine-candu6", "plants/engine-vver1200", "plants/engine-gthtr300", "pwr-bop", "bwr-bop", "steam-bop"]
  .forEach(f => vm.runInNewContext(fs.readFileSync(path.join(BASE, "js", f + ".js"), "utf8"), sb, { filename: f }));
let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const bop = (E, B) => () => { const s = (sb[E].createSimulator || sb[E].createSteamSimulator)("rated"), b = new sb[B][B](s, "rated"); return { s, b, step: h => b.step(h, 1), mw: () => { const x = s.getState(); return [x.electricMW || x.grossMW || 0, x.thermalMW || 0]; } }; };
const one = E => () => { const s = sb[E].createSimulator("rated"); return { s, step: h => s.step(h, 1), mw: () => [s.elec, s.getState().thermalMW] }; };
const press = (x, n, f) => { if (x.t < n) f(); };
/* [号機, 操作, する事, 押し続ける事, 電気の限度 [2 秒, 10 秒], 熱の限度 [2 秒, 10 秒], ゆっくりになる理由] */
const P = {
  rbmk: [() => { const s = sb.PowerPlantSim.createSimulator("rbmk1000", "rated"), b = sb.RbmkBOP.create(s, "rated", { malfunctions: false }), p = [1, 1, 1, 0, 1, 1, 1, 0]; b.act("sc-auto"); return { s, b, p, step(h) { b.step(h, p); b.rodAuto(h); s.step(h, 1); }, mw: () => [s.electricMW, s.thermalFrac * 3200] }; }, 1000, 3200,
    [["主循環ポンプ P-1 停止", x => { x.p[0] = 0; }, null, [2, 8], [2, 13]], ["真空破壊弁 開", x => x.b.act("vb-open"), null, [2, 8], [2, 5]]]],
  pwr: [bop("PowerPlantSimPWR", "PwrBOP"), 1160, 3411, [["真空破壊弁 開", x => x.b.act("vb-open"), null, [2, 5], [2, 5]]]],
  bwr: [bop("PowerPlantSimBWR", "BwrBOP"), 1100, 3293, [["制御棒 全棒 1 ノッチ 挿入", x => x.s.moveRods(1 / 48), null, [4, 12], [4, 12]], ["再循環 速度 下げの長押し", x => x.s.setRecircSpeed(.4), null, [2, 5], [2, 5]], ["真空破壊弁 開", x => x.b.act("vb-open"), null, [2, 5], [2, 5]]]],
  steam: [bop("PowerPlantSimSteam", "SteamBOP"), 600, 0, [["LP バイパス 開の長押し", x => x.b.act("byp-man"), x => press(x, 2, () => x.b.act("lpb-up")), [3, 8]], ["HP バイパス 開の長押し", x => x.b.act("byp-man"), x => press(x, 2, () => x.b.act("hpb-up")), [3, 8]]]],
  bn800: [one("PowerPlantSimBN800"), 880, 2100, [["給水ポンプ 1 台 停止", x => x.s.feedPumps(1), null, [2, 13], [2, 12]], ["MCP-1 1 台 停止", x => x.s.pumpStop(0), null, [2, 5], [2, 8]], ["MCP-2 1 台 停止", x => x.s.pump2Stop(0), null, [2, 5], [2, 8]], ["SG-1 隔離", x => x.s.sgIsolate(0), null, [2, 12], [2, 8]], ["主蒸気元弁 閉", x => x.s.valveCmd("msv", false), null, [2, 5], [2, 5]], ["真空破壊弁 開", x => x.s.valveCmd("vb", true), null, [2, 8], [2, 5]]]],
  candu6: [one("PowerPlantSimCANDU6"), 728, 2064, [["HTP-1 停止", x => x.s.pumpStop(0), null, [2, 12]], ["真空破壊弁 開", x => x.s.valveCmd("vb", true), null, [2, 8], [2, 5]]]],
  vver1200: [one("PowerPlantSimVVER1200"), 1200, 3200, [["MCP-1 停止", x => x.s.pumpStop(0), null, [3, 20], [12, 32]], ["真空破壊弁 開", x => x.s.valveCmd("vb", true), null, [2, 8], [2, 5]]]],
  gthtr300: [one("PowerPlantSimGTHTR"), 275, 600, [["主 He 隔離弁 閉", x => x.s.valveCmd(Object.keys(x.s.pv)[0], false), null, [2, 6], [2, 6]]]],
};
for (const [u, [mk, E, T, L]] of Object.entries(P)) for (const [name, act, hold, le, lt] of L) {
  const x = mk(); x.t = 0; for (let i = 0; i < 600; i++) x.step(.1);
  const a = x.mw(), r = {}; if (act) act(x);
  for (let i = 1; i <= 100; i++) { if (hold) hold(x); x.step(.1); x.t = i / 10; if (i === 20 || i === 100) r[i] = x.mw(); }
  const de = [20, 100].map(k => (r[k][0] - a[0]) / E * 100), dt = lt && T ? [20, 100].map(k => (r[k][1] - a[1]) / T * 100) : null, f = v => v.map(y => y.toFixed(1)).join("・");
  ok(a[0] > E * .9 && de.every((v, i) => Math.abs(v) <= le[i]) && (!dt || dt.every((v, i) => Math.abs(v) <= lt[i])), `${u} ${name}: 2 秒・10 秒で 電気 ${f(de)} %` + (dt ? `、熱 ${f(dt)} %` : ""));
}
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
