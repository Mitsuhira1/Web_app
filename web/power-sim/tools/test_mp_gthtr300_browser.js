// 7号機のマルチプレイと英語・ロシア語。使い方: python3 -m http.server -d web 8400 を動かしてから node tools/test_mp_gthtr300_browser.js
"use strict";
const { chromium } = require("playwright");
const URL = (process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/");
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; };
(async () => {
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1600, height: 900 } });
  const open = async (u, l) => { const c = l ? await br.newContext({ viewport: { width: 1600, height: 900 } }) : ctx, p = await c.newPage(); p.on("pageerror", e => ok(false, "画面の誤り " + e.message)); if (l) await p.addInitScript(x => localStorage.setItem("pps-lang", x), l); await p.goto(URL + u); await p.waitForTimeout(2000); return p; };
  const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch (e) {} await new Promise(r => setTimeout(r, 200)); } return false; };
  const hooks = async () => {
    const [H, G] = await Promise.all([open("gthtr300/?ic=rated"), open("gthtr300/?ic=cold", "en")]);
    await G.evaluate(() => PPSHooks.setGuestMode(true));
    const t0 = await G.evaluate(() => gthtrSim().t); await G.waitForTimeout(800);
    ok(t0 === await G.evaluate(() => gthtrSim().t), "ゲストの計算は自分では進まない");
    await H.evaluate(() => { gthtrSim().setFan(0, false); gthtrSim().scramTrip("手動"); document.querySelector('.rateBtn[data-r="5"]').click(); }); await H.waitForTimeout(1200);
    await H.evaluate(() => { document.querySelector("#almAck").click(); document.querySelector("#azCover").click(); }); await H.waitForTimeout(300);
    const wire = await H.evaluate(() => JSON.stringify(PPSDelta.toWire(PPSHooks.getSnapshot())));
    ok(wire.length < 60000, "送る量 " + wire.length + " 字");
    await G.evaluate(w => PPSHooks.applySnapshot(PPSDelta.fromWire(JSON.parse(w))), wire);
    const want = JSON.parse(wire), st = p => p.evaluate(() => { const s = gthtrSim(), v = JSON.parse(PPSHooks.getSnapshot().vars); return JSON.stringify([s.scram, s.tgTripped, s.fanOn, s.ic && s.ic.id || gthtrMp.ic(), v.rate, v.azOpen, PPPut.packUn()]); });
    const a = await st(H), b = await st(G); ok(a === b, "ゲストの状態がホストと同じ " + b + (a === b ? "" : " ホスト " + a)); void want;
    const evil = await G.evaluate(() => { const s = PPSHooks.getSnapshot(); s.vars = '{"rate":"x","_un":{"main":{"__proto__":1,"<b>":"x"},"constructor":3},"azOpen":3}'; s.sim = '{"rodIn":"x","step":1,"__proto__":{"polluted":1}}'; PPSHooks.applySnapshot(s); return typeof gthtrSim().rodIn === "number" && typeof gthtrSim().step === "function" && ({}).polluted === undefined && gthtrMp.get("rate") === 5; });
    ok(evil, "悪い値は入らない");
    const roles = p => p.evaluate(() => { const o = {}; PPSHooks.controls().forEach(el => { const c = PPSHooks.cmdFor(el, "click", 1); const k = c && c.path; o[k || "none:" + el.outerHTML.slice(0, 60)] = PPSHooks.rolesFor(c).join(); }); return o; });
    const rh = await roles(H), rg = await roles(G), ks = Object.keys(rh);
    ok(!ks.some(k => /^none|^null/.test(k)), "送れないボタンは無い (" + ks.length + " 個)");
    ok(JSON.stringify(rh) === JSON.stringify(rg), "日本語のホストと英語のゲストで、押せる人が同じ" + (JSON.stringify(rh) === JSON.stringify(rg) ? "" : " " + ks.filter(k => rh[k] !== rg[k]).slice(0, 6)));
    const only = await H.evaluate(() => PPSHooks.controls().filter(el => PPSHooks.rolesFor(PPSHooks.cmdFor(el, "click", 1)).length === 1 && !el.closest("#simbar,#recTab,.ilk47,.ilkg") && !/^byp-/.test(el.dataset.bact || "") && !el.hasAttribute("data-ic")).map(e => e.outerHTML.slice(0, 80)));
    ok(!only.length, "当直長だけのボタンは模擬速度・初期条件・保存だけ " + only.join(" / "));
    const cmd = await G.evaluate(() => PPSHooks.cmdFor(document.querySelector('[data-bact="scs-on"]'), "click", 1));
    await H.evaluate(c => PPSHooks.execCommand(c, { name: "x" }), cmd); await H.waitForTimeout(200);
    ok(await H.evaluate(() => gthtrSim().scs), "ゲストの操作 (SCS 起動) がホストで働く");
  };
  const room = async () => {
    const start = async (p, name) => p.evaluate(n => { document.getElementById("tabMp").click(); document.getElementById("mpNameIn").value = n; document.getElementById("mpTransSel").value = "local"; }, name);
    const A = await open("?noprofile=1"); await start(A, "A"); await A.click("#mpCreateGo"); await until(async () => (await A.evaluate(() => PPSMP.info())).active, 4000);
    const code = await A.evaluate(() => PPSMP.info().code), B = await open("?noprofile=1"); await start(B, "B"); await B.fill("#mpCodeIn", code); await B.click("#mpJoinGo");
    await until(async () => Object.keys((await A.evaluate(() => PPSMP.info())).players).length === 2, 6000);
    await A.selectOption("#mpPlantSel", "gthtr300"); await until(async () => (await B.evaluate(() => PPSMP.info())).plant === "gthtr300", 4000); await A.click("#mpStart");
    ok(await until(() => /gthtr300/.test(A.url()) && /gthtr300/.test(B.url()), 10000), "ルームで 7号機を選んで開始すると、全員が 7号機の画面へ移る");
    ok(await until(async () => (await B.evaluate(() => PPSMPNet().lastSeq)) > 2, 25000), "ゲストに盤の値が届く");
    await A.evaluate(() => gthtrSim().setLoad(200));
    ok(await until(async () => (await B.evaluate(() => gthtrSim().loadSet)) === 200, 15000), "ホストの負荷設定がゲストに届く");
  };
  const lang = async l => {
    const p = await open("gthtr300/?ic=rated", l), left = [];
    for (const v of await p.evaluate(() => [...document.querySelectorAll("#tabs [data-view]")].map(e => e.dataset.view))) {
      if (v === "nis") await p.evaluate(() => { const s = gthtrSim(); s.scramTrip("手動"); s.rssTrip(); s.setScs(true); });
      await p.evaluate(v => document.querySelector(`#tabs [data-view="${v}"]`).click(), v); await p.waitForTimeout(350);
      left.push(...await p.evaluate(() => { const o = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode, e = n.parentElement; if (!/SCRIPT|STYLE/.test(e.tagName) && !e.closest("[data-nolang],.langbtn") && e.getClientRects().length && /[ぁ-んァ-ヶ一-龠]/.test(n.nodeValue)) o.push(n.nodeValue.trim()); } return o; }));
    }
    ok(!left.length, l + ": 盤に日本語が残っていない " + [...new Set(left)].slice(0, 8).join(" / "));
  };
  await Promise.all([hooks(), room(), lang("en"), lang("ru")]);
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
