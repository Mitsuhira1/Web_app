/* 制御棒の「挿入」「引抜」は押している間だけ動き、離すと止まる。短く押しても 1 段は動く。動いている間だけ動作音が鳴る(全号機・全部の群)。
 * 使い方: python3 -m http.server -d web 8400 を動かしてから node tools/test_rodhold_browser.js [号機…] */
"use strict";
const { chromium } = require("playwright"), BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const RODS = "(s)=>{const g=s.getState();return [].concat(g.rodInsertion??[],Object.values(g.rodGroups||{}),Object.values(g.rodBanks||{}).map(x=>x/228),g.shutdownBankInsertion??[],g.rodGroupA??[],g.rodGroupB??[],g.ks??[],g.rs??[],g.adjBank||[],g.mca||[],Array.isArray(g.rod)?g.rod:[],g.rodIn??[],g.rodOut??[])}";
// [号機, 初期条件, 前の用意, [[名前, ボタン]…]]
const T = {
  rbmk: ["rbmk.html", "rated", "", [["挿入", '[data-act="rod-in"]'], ["引抜", '[data-act="rod-out"]']]],
  pwr: ["pwr/", "rated", "", [["D群 挿入", "#rodIn"], ["D群 引抜", "#rodOut"], ["S群 挿入", "#rodIn", "#rodGrpS"]]],
  bwr: ["bwr/", "rated", "", [["全棒 挿入", "#rodInBtn"], ["A群 挿入", "#rodInBtn", '[data-grp="1"]'], ["B群 挿入", "#rodInBtn", '[data-grp="2"]']]],
  bn800: ["bn800/", "rated", "", [["КС 挿入", "#ksIn"], ["КС 引抜", "#ksOut"], ["РС 挿入", "#rsIn"]]],
  candu6: ["candu6/", "rated", "candu6Sim().setRrsAuto(false)", [["MCA 挿入", '[data-a="mcaIn"]'], ["MCA 引抜", '[data-a="mcaOut"]'], ["調整棒 引抜", '[data-bact="adj-out"]'], ["調整棒 挿入", '[data-bact="adj-in"]']]],
  vver1200: ["vver1200/", "rated", "vverSim().setArm(false)", [["第10群 挿入", '[data-a="g10In"]'], ["第10群 引抜", '[data-a="g10Out"]'], ["順送り 挿入", '[data-bact="seq-in"]'], ["順送り 引抜", '[data-bact="seq-out"]']]],
  gthtr300: ["gthtr300/", "rated", "", [["炉心側 挿入", '[data-a="riIn"]'], ["炉心側 引抜", '[data-a="riOut"]'], ["反射体側 挿入", '[data-a="roIn"]'], ["反射体側 引抜", '[data-a="roOut"]'], ["炉心側 挿入(タブ)", '[data-bact="ri-in"]']]]
};
const SIM = { rbmk: "({getState:()=>PPSHooks.getSnapshot().state})", pwr: "sim", bwr: "sim", bn800: "bn800Sim()", candu6: "candu6Sim()", vver1200: "vverSim()", gthtr300: "gthtrSim()" };
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; }, sleep = t => new Promise(r => setTimeout(r, t));
(async () => {
  const br = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
  const only = process.argv.slice(2);
  await Promise.all(Object.keys(T).filter(u => !only.length || only.includes(u)).map(async u => {
    const [url, ic, pre, L] = T[u], p = await (await br.newContext({ viewport: { width: 1600, height: 1000 } })).newPage(); p.on("pageerror", e => ok(false, u + " 誤り " + e.message));
    await p.goto(BASE + url + "?noprofile=1&sndlog=1&ic=" + ic); await sleep(2500); await p.mouse.click(5, 5);
    const pos = () => p.evaluate(`(${RODS})(${SIM[u]})`), log = () => p.evaluate(() => (window.__sndLog || []).filter(o => o.ev === "drv").map(o => ({ t: o.t, s: JSON.stringify(o) })));
    if (pre) await p.evaluate(pre);
    await sleep(1500); const quiet = await log(); if (u !== "gthtr300" && u !== "vver1200" && u !== "bn800") ok(!quiet.length, u + " 定格のまま待っている間は、棒の音が鳴らない " + quiet.slice(0, 2).map(x => x.s));
    const ev = (sel, type) => p.evaluate(([q, t]) => { const e = document.querySelector(q); if (!e) return false; e.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, composed: true, pointerId: 7, isPrimary: true, button: 0, buttons: t === "pointerdown" ? 1 : 0 })); if (t === "pointerup") e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, composed: true, view: window })); return true; }, [sel, type]);
    const d = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));
    for (const [name, sel, sub] of L) {
      if (sub) await p.evaluate(q => document.querySelector(q).click(), sub);
      await sleep(400); const n0 = (await log()).length, a = await pos(); if (!await ev(sel, "pointerdown")) { ok(false, u + " " + name + ": ボタンが無い"); continue; }
      await sleep(2200); const b = await pos(); await ev(sel, "pointerup"); await sleep(u === "bn800" || u === "rbmk" ? 6500 : 1800); const c = await pos(); await sleep(1500); const e = await pos(), n1 = (await log()).slice(n0);
      const one = u === "bwr" && b.length;   // 3号機は 1 回で 1 ノッチ
      ok(d(a, one ? c : b) > 0.0003, `${u} ${name}: 押している間 動く(${d(a, b).toFixed(4)})`); ok(one ? d(a, e) <= 1 / 48 + 0.002 : d(c, e) < 0.0012, `${u} ${name}: 離すと止まる(離した後 ${d(c, e).toFixed(4)})`);
      ok(n1.length >= 1, `${u} ${name}: 動作音 ${n1.length} 件`);
    }
    await p.close();
  }));
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
