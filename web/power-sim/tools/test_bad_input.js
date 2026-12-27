/* 数でない設定値 (NaN) と壊れた保存を受け付けないか。node tools/test_bad_input.js */
"use strict";
const B = "../js/"; let ng = 0; const ok = (c, m) => { console.log((c ? "ok " : "NG ") + m); if (!c) ng++; };
const fin = g => Object.keys(g).filter(k => typeof g[k] === "number" && g[k] !== g[k]);
for (const u of ["bn800", "bwr", "candu6", "gtcc", "gthtr300", "hydro", "pwr", "steam", "vver1200", "rbmk"]) {
  const E = require(B + (u === "rbmk" ? "engine.js" : `plants/engine-${u}.js`)), mk = E.createHydroSimulator || E.createSteamSimulator || (u === "rbmk" ? ic => E.createSimulator("rbmk1000", ic) : E.createSimulator);
  const P = (E.Simulator || E.HydroSim || E.SteamSim).prototype, bad = [];
  for (const k of Object.keys(P).filter(k => /^set|Speed$|^feedPumps$/.test(k) && !/^setTest|^setFault/.test(k))) { const s = mk("rated"); s.step(1, 1); try { s[k](NaN); s[k](0, NaN); s[k](Infinity); } catch (e) { } for (let i = 0; i < 5; i++) s.step(1, 1); if (fin(s.getState()).length) bad.push(k); }
  ok(!bad.length, `${u}: NaN を設定しても計算が壊れない ${bad.join(" ")}`);
}
const C = require(B + "bop-common.js"), chk = (C.PPBopCommon || C).checkSave || globalThis.PPBopCommon.checkSave;
for (const u of ["bn800", "candu6", "vver1200", "gthtr300"]) {
  const s = require(B + `plants/engine-${u}.js`).createSimulator("rated"); s.step(5, 1); const r = JSON.stringify(s), o = () => JSON.parse(r);
  const c = require(B + `plants/engine-${u}.js`).createSimulator("cold"); c.step(5, 1);
  ok(chk(o(), r) && chk(JSON.stringify(c), r) && chk(r, JSON.stringify(c)), u + ": 正しい保存は読める (定格・冷態の間でも)");
  let x = o(); x.n = null; ok(!chk(x, r), u + ": 出力が空の保存は読まない"); x = o(); x.rpm = null; ok(!chk(x, r), u + ": 回転数が空の保存は読まない");
  x = o(); const a = Object.keys(x).find(k => Array.isArray(x[k]) && typeof x[k][0] === "number"); x[a][0] = null; ok(!chk(x, r), u + `: 数の並び ${a} に空がある保存は読まない`);
}
process.exit(ng ? 1 : 0);
