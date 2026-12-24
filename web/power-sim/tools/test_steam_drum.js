// 8号機: ドラムの上と下の壁温。燃料 16 % のまま昇圧すると差が 50 ℃ を超えて警報、手順書(9 %・バイパス 20 %)なら超えない。node tools/test_steam_drum.js
"use strict";
globalThis.window = globalThis; globalThis.PPBopCommon = require("../js/bop-common.js"); globalThis.PPSFaults = require("../js/plants/faults.js"); globalThis.PPValves = require("../js/plants/pipe-valves.js");
const E = globalThis.PowerPlantSimSteam = require("../js/plants/engine-steam.js"), SB = globalThis.SteamBOP = require("../js/steam-bop.js"); const mb = require("../js/motor-bus.js"); if (mb.install) mb.install();
let ng = 0; const ok = (c, t) => { console.log((c ? "ok " : "NG ") + t); if (!c) ng++; };
const mk = ic => { const s = E.createSteamSimulator(ic); if (s.ic.started) s.step(1e-4, 1); const b = new SB.SteamBOP(s, ic), x = { s, b, mx: 0, al: false }; x.run = (t, f) => { for (let i = 0; i < t * 2; i++) { b.step(.5, 1); const g = s.getState(); x.mx = Math.max(x.mx, g.drumTopC - g.drumBotC); if (b.collectAlarms(g).some(a => a.id === "DRUM_DT" && a.lv)) x.al = true; if (f && f(g)) return i / 2; } return t; }; return x; };
const up = pct => { const { s, b, run } = globalThis.X = mk("cold"), a = (...n) => n.forEach(k => b.act(k));
  ["cwD1", "cwD2", "bfpS1", "bfpD1", "fwStop", "bsv1", "bsv2"].forEach(v => s.valveCmd(v, true));
  a("lube-start", "ehc-start", "tdrain-open", "auxst-open", "tgear-on"); run(65); a("gland-start", "cw-start-1"); run(20); a("cw-start-2"); run(20); a("cp-start-1"); run(15); a("vb-close", "vp-start"); run(300); "mft purge flame draft bfp".split(" ").forEach(k => a(`byp-${k}-off`));
  for (const f of ["idf-start-A", "idf-start-B", "fdf-start-A", "fdf-start-B"]) { a(f); run(30); } a("gah-start-1", "gah-start-2", "paf-start-1"); run(20); a("paf-start-2", "conv-on"); run(20); a("purge"); run(120, g => g.purgeDone); a("ignite"); run(30);
  if (pct) { s.setGovernorAuto(false); s.setFuelFlow(pct / 100 * 75); } let t = run(3600, g => g.drumPressureMPa >= 1.05); a("bfp-start-1"); t += run(7200, g => g.drumPressureMPa >= 8 && g.mainSteamTempC >= 420); return { t: t / 60, mx: globalThis.X.mx, al: globalThis.X.al, burn: s.burning }; };
const f = r => `${r.t.toFixed(0)} 分、差の最大 ${r.mx.toFixed(0)} ℃`;
let r = up(0); ok(r.burn && r.mx > 55 && r.al, "昇圧 16 %: " + f(r)); r = up(9); ok(r.burn && r.mx < 48 && !r.al && r.t > 43 && r.t < 53, "昇圧 9 %: " + f(r));
const dn = v => { const x = mk("rated"); x.run(30); x.s.mft(); x.run(60); x.s.setBpv(v); x.s.setLpb(v); const t = x.run(14400, g => g.drumPressureMPa <= .5); return { t: t / 60, mx: x.mx, al: x.al }; };
r = dn(1); ok(r.al, "減圧 100 %: " + f(r)); r = dn(.2); ok(!r.al && r.mx < 48 && r.t < 180, "減圧 20 %: " + f(r));
const q = mk("rated"); q.run(300); q.s.setLoadDemandMW(300); q.run(3600); ok(q.mx < 2, `負荷変化の間の差 ${q.mx.toFixed(1)} ℃`);
const z = mk("cold"); z.b.restore(q.b.serialize()); const g = z.s.getState(); ok(g.drumTopC > 350 && g.drumBotC > 350, "保存と読込");
console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
