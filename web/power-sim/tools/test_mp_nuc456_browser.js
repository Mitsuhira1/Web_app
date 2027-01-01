// 4〜6号機のマルチプレイ(7号機は test_mp_gthtr300_browser.js)。使い方: python3 -m http.server -d web 8400 を動かしてから node tools/test_mp_nuc456_browser.js [bn800|candu6|vver1200]
"use strict";
if (!process.argv[2]) { const bad = ["bn800", "candu6", "vver1200"].filter(u => require("child_process").spawnSync(process.execPath, [__filename, u], { stdio: "inherit" }).status); process.exit(bad.length ? 1 : 0); }   // 号機を書かなければ 3 基を順に
const U = process.argv[2], X = {   // sim: 計算の名前 / act: ホストで変える物 / st: 比べる物 / g: ゲストの操作と、その結果
  bn800: { n: 4, sim: "bn800Sim", act: 's.scram("手動"); s.pump2Stop(0); __bn800Bop.getState().lube.run=false', st: '[s.az,s.tgTripped,s.pump2On,s.cwOn]', b: "sg-iso-1", r: "s.sgIsolated[1]" },
  candu6: { n: 5, sim: "candu6Sim", act: 's.tripSDS1("手動"); s.pumpStop(1); __candu6Bop.getState().lube.run=false', st: '[s.sds1Tripped,s.tgTripped,s.pumpOn,s.cwOn]', b: "cp-stop-1", r: "!JSON.parse(__candu6Bop.serialize()).bop.fc.cp[0].run" },
  vver1200: { n: 6, sim: "vverSim", act: 's.tripAZ("手動"); s.pumpStop(1); __vver1200Bop.getState().lube.run=false', st: '[s.scram,s.tgTripped,s.pumpOn,s.cwOn]', b: "cp-stop-1", r: "!JSON.parse(__vver1200Bop.serialize()).bop.fc.cp[0].run" }
}[U];
const { chromium } = require("playwright");
const URL = (process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; };
(async () => {
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1600, height: 900 } });
  const glob = c => c.addInitScript(([a, b]) => { window.SIM = a; window.MP = b; }, [X.sim, U + "Mp"]); await glob(ctx);
  const open = async (u, l) => { const c = l ? await br.newContext({ viewport: { width: 1600, height: 900 } }) : ctx; if (l) await glob(c); const p = await c.newPage(); p.on("pageerror", e => ok(false, "画面の誤り " + e.message)); if (l) await p.addInitScript(x => localStorage.setItem("pps-lang", x), l); await p.goto(URL + u); await p.waitForTimeout(2000); return p; };
  const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch (e) {} await new Promise(r => setTimeout(r, 200)); } return false; };
  const hooks = async () => {
    const [H, G] = await Promise.all([open(`${U}/?ic=rated`), open(`${U}/?ic=cold`, "en")]);
    await G.evaluate(() => PPSHooks.setGuestMode(true));
    const t0 = await G.evaluate(() => window[SIM]().t); await G.waitForTimeout(800);
    ok(t0 === await G.evaluate(() => window[SIM]().t), "ゲストの計算は自分では進まない");
    await H.evaluate(a => { new Function("s", a)(window[SIM]()); document.querySelector('.rateBtn[data-r="5"]').click(); }, X.act); await H.waitForTimeout(1200);
    await H.evaluate(() => { document.querySelector("#almAck").click(); document.querySelector("#azCover").click(); }); await H.waitForTimeout(300);
    const wire = await H.evaluate(() => JSON.stringify(PPSDelta.toWire(PPSHooks.getSnapshot())));
    ok(wire.length < 60000, "送る量 " + wire.length + " 字");
    await G.evaluate(w => PPSHooks.applySnapshot(PPSDelta.fromWire(JSON.parse(w))), wire);
    const want = JSON.parse(wire), st = p => p.evaluate(e => { const s = window[SIM](), v = JSON.parse(PPSHooks.getSnapshot().vars); return JSON.stringify([new Function("s", "return " + e)(s), window["__" + MP.slice(0, -2) + "Bop"].getState().lube.run, s.ic.id, v.rate, v.azOpen, PPPut.packUn()]); }, X.st);
    const a = await st(H), b = await st(G); ok(a === b, "ゲストの状態がホストと同じ " + b + (a === b ? "" : " ホスト " + a)); void want;
    const evil = await G.evaluate(() => { const s = PPSHooks.getSnapshot(); s.vars = '{"rate":"x","_un":{"main":{"__proto__":1,"<b>":"x"},"constructor":3},"azOpen":3}'; s.sim = '{"steamP":"x","step":1,"__proto__":{"polluted":1}}'; s.bop = '{"M":{"brgT":"x","lube":5,"__proto__":{"polluted":1}},"fc":{"cp":[1]}}'; PPSHooks.applySnapshot(s); const m = window["__" + MP.slice(0, -2) + "Bop"].getState(); return typeof m.brgT === "number" && typeof m.lube === "object" && typeof window[SIM]().steamP === "number" && typeof window[SIM]().step === "function" && ({}).polluted === undefined && window[MP].get("rate") === 5; });
    ok(evil, "悪い値は入らない");
    const roles = p => p.evaluate(() => { const o = {}; PPSHooks.controls().forEach(el => { const c = PPSHooks.cmdFor(el, "click", 1); const k = c && c.path; o[k || "none:" + el.outerHTML.slice(0, 60)] = PPSHooks.rolesFor(c).join(); }); return o; });
    const rh = await roles(H), rg = await roles(G), ks = Object.keys(rh);
    ok(!ks.some(k => /^none|^null/.test(k)), "送れないボタンは無い (" + ks.length + " 個)");
    ok(JSON.stringify(rh) === JSON.stringify(rg), "日本語のホストと英語のゲストで、押せる人が同じ" + (JSON.stringify(rh) === JSON.stringify(rg) ? "" : " " + ks.filter(k => rh[k] !== rg[k]).slice(0, 6)));
    ok(await G.evaluate(() => { document.querySelector("#manualBtn").click(); const b = [...document.querySelectorAll("[data-mw-open]")]; const r = b.length === 6 && b.every(x => !PPSHooks.control(x)); document.querySelector("#manualBtn").click(); return r; }), "マニュアルのメニューは役割で止めない(誰でも開ける)");
    const only = await H.evaluate(() => PPSHooks.controls().filter(el => PPSHooks.rolesFor(PPSHooks.cmdFor(el, "click", 1)).length === 1 && !el.closest("#simbar,#recTab,.ilk47,.ilkg") && !/^byp-/.test(el.dataset.bact || "") && !el.hasAttribute("data-ic")).map(e => e.outerHTML.slice(0, 80)));
    ok(!only.length, "当直長だけのボタンは模擬速度・初期条件・保存だけ " + only.join(" / "));
    const cmd = await G.evaluate(b => PPSHooks.cmdFor(document.querySelector(`[data-bact="${b}"]`), "click", 1), X.b);
    await H.evaluate(c => PPSHooks.execCommand(c, { name: "x" }), cmd); await H.waitForTimeout(200);
    ok(await H.evaluate(r => new Function("s", "return " + r)(window[SIM]()), X.r), "ゲストの操作 (" + X.b + ") がホストで働く");
  };
  const room = async () => {
    const start = async (p, name) => p.evaluate(n => { document.getElementById("tabMp").click(); document.getElementById("mpNameIn").value = n; document.getElementById("mpTransSel").value = "local"; }, name);
    const A = await open("?noprofile=1"); await start(A, "A"); await A.click("#mpCreateGo"); await until(async () => (await A.evaluate(() => PPSMP.info())).active, 4000);
    const code = await A.evaluate(() => PPSMP.info().code), B = await open("?noprofile=1"); await start(B, "B"); await B.fill("#mpCodeIn", code); await B.click("#mpJoinGo");
    await until(async () => Object.keys((await A.evaluate(() => PPSMP.info())).players).length === 2, 6000);
    await B.selectOption("[data-role-sel]", "chief");
    ok(await until(async () => Object.values((await A.evaluate(() => PPSMP.info())).players).filter(p => p.role === "chief").length === 2, 5000), "当直長を 2 人にできる");
    await A.selectOption("#mpPlantSel", U); await until(async () => (await B.evaluate(() => PPSMP.info())).plant === U, 4000); await A.click("#mpStart");
    ok(await until(() => A.url().includes("/" + U) && B.url().includes("/" + U), 10000), "ルームで " + X.n + "号機を選んで開始すると、全員がその画面へ移る");
    ok(await until(async () => (await B.evaluate(() => PPSMPNet().lastSeq)) > 2, 25000), "ゲストに盤の値が届く");
    await B.evaluate(b => document.querySelector(`[data-bact="${b}"]`).click(), X.b);
    ok(await until(() => A.evaluate(r => new Function("s", "return " + r)(window[SIM]()), X.r), 8000), "2 人目の当直長の操作 (" + X.b + ") が働く");
    await A.evaluate(() => window[SIM]().setLoad(200));
    ok(await until(async () => (await B.evaluate(() => window[SIM]().loadSet)) === 200, 15000), "ホストの負荷設定がゲストに届く");
  };
  await Promise.all([hooks(), room()]);
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
