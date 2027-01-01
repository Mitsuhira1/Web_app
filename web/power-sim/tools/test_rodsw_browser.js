/* 制御棒の切替スイッチ(挿入・保持・引抜。手を離すとばねで保持へ戻る。js/ctlsw.js の spring)。全号機・全部の場所で、押している間 回って棒が動く/離すと戻って止まる/押せない時も回り、入ってから注意音(棒は動かない)。
 * 使い方: python3 -m http.server -d web 8400 を動かしてから node tools/test_rodsw_browser.js [号機…] */
"use strict";
const { chromium } = require(process.env.PW || "playwright"), BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const G = { rbmk: "PPSHooks.getSnapshot().state", pwr: "sim.getState()", bwr: "sim.getState()", bn800: "bn800Sim().getState()", candu6: "candu6Sim().getState()", vver1200: "vverSim().getState()", gthtr300: "gthtrSim().getState()" };
const PRE = { bn800: "bn800Sim().setRsAuto(false)", candu6: "candu6Sim().setRrsAuto(false)", vver1200: "vverSim().setArm(false)" }, NEED = { rbmk: 1, pwr: 2, bwr: 1, bn800: 2, candu6: 3, vver1200: 3, gthtr300: 2 };
const RODS = "(g=>[].concat(g.rodInsertion??[],Object.values(g.rodGroups||{}),Object.values(g.rodBanks||{}).map(x=>x/228),g.shutdownBankInsertion??[],g.rodGroupA??[],g.rodGroupB??[],g.ks??[],g.rs??[],g.adjBank||[],g.mca||[],Array.isArray(g.rod)?g.rod:[],g.rodIn??[],g.rodOut??[]))";
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; }, sleep = t => new Promise(r => setTimeout(r, t));
(async () => {
  const br = process.env.BOOT ? await require(process.env.BOOT).launch() : await chromium.launch(), only = process.argv.slice(2);
  for (const u of Object.keys(G).filter(u => !only.length || only.includes(u))) {
    const p = await br.newPage({ viewport: { width: 1600, height: 1000 } }); p.on("pageerror", e => ok(false, u + " 誤り " + e.message));
    await p.goto(BASE + (u === "rbmk" ? "rbmk.html" : u + "/") + "?noprofile=1&ic=rated"); await sleep(2500); if (PRE[u]) await p.evaluate(PRE[u]);
    await p.evaluate(() => { window.__cau = 0; const S = window.PPSSound || window.RbmkSound; if (S) { const f = S.caution; S.caution = function () { window.__cau++; return f && f.apply(this, arguments); }; } });
    const n = await p.evaluate(() => document.querySelectorAll(".pps-sel.spring").length); ok(n === NEED[u], `${u}: 制御棒のスイッチ ${n} 個(${NEED[u]} 個のはず)`);
    const pos = () => p.evaluate(`${RODS}(${G[u]})`), d = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])));
    const ang = i => p.evaluate(i => +((document.querySelectorAll(".pps-sel.spring")[i].querySelector(".sk-h").getAttribute("transform") || "rotate(0)").match(/-?[\d.]+/) || [0])[0], i);
    const ev = (i, s, t) => p.evaluate(([i, s, t]) => document.querySelectorAll(".pps-sel.spring")[i].querySelector(s > 0 ? ".kr" : ".kl").dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 7, button: 0 })), [i, s, t]);
    const until = async (i, f) => { let a = await ang(i); for (let t = 0; t < 40 && !f(a); t++) { await sleep(150); a = await ang(i); } return a; }, stepU = /bn800|candu6|vver1200|gthtr300/.test(u);
    for (let i = 0; i < n; i++) {
      for (const k of await p.evaluate(() => [...document.querySelectorAll(".dcs-tab")].map((t, j) => j))) { if (await p.evaluate(i => !!document.querySelectorAll(".pps-sel.spring")[i].offsetWidth, i)) break; await p.evaluate(k => document.querySelectorAll(".dcs-tab")[k].click(), k); await sleep(700); }
      for (const s of [-1, 1]) {
        const w = `${u} ${i + 1} 個目 ${s > 0 ? "引抜" : "挿入"}`, a = await pos(); await ev(i, s, "pointerdown"); const m = await until(i, x => s > 0 ? x > 30 : x < -30); await sleep(1800); const b = await pos();
        await ev(i, s, "pointerup"); const e = await until(i, x => Math.abs(x) < .5); await sleep(u === "bwr" ? 3500 : stepU ? 1500 : 500); const c = await pos(); await sleep(1200); const f = await pos(), mv = d(a, u === "bwr" ? c : b);
        ok((s > 0 ? m > 30 : m < -30) && Math.abs(e) < .5, `${w}: 回って(${m.toFixed(0)}°)、離すと保持へ戻る`); ok(mv > 1e-4 || a.some(x => x > .999 || x < .001), `${w}: 棒が動く(${mv.toFixed(4)})`); ok(d(c, f) < (stepU ? .0105 : .0012), `${w}: 戻ると止まる(${d(c, f).toFixed(4)})`);
      }
      // 押せない時(2027-01-01): 同じように回って鳴り、入ったあとに注意音。元のボタンへは何も伝わらず、離すと保持へ戻る
      await p.evaluate(i => { const h = document.querySelectorAll(".pps-sel.spring")[i]; window.__ng = [...h.parentNode.querySelectorAll(":scope>button[data-ctl-hidden]")]; __ng.forEach(b => b.classList.add("nogo")); window.__q = []; ["pointerdown", "click"].forEach(t => __ng.forEach(b => b.addEventListener(t, () => __q.push("接点"))));
        if (!PPSSound.__t) { PPSSound.__t = 1; const f = PPSSound.sw; PPSSound.sw = function () { __q.push("ガチッ"); return f.apply(this, arguments); }; const g = PPSSound.holdCaution; PPSSound.holdCaution = function (on) { if (!on) __q.push("注意音"); return g.apply(this, arguments); }; } }, i);
      const c0 = await p.evaluate(() => window.__cau); await ev(i, 1, "pointerdown"); const z = await until(i, x => x > 30); await sleep(500); const z2 = await ang(i), q = (await p.evaluate(() => __q)).join(); await ev(i, 1, "pointerup"); const z3 = await until(i, x => Math.abs(x) < .5); await p.evaluate(() => __ng.forEach(b => b.classList.remove("nogo")));
      ok(z > 30 && z2 > 30 && q === "ガチッ,注意音" && Math.abs(z3) < .5 && await p.evaluate(() => window.__cau) === c0 + 1, `${u} ${i + 1} 個目: 押せない時も回って(${z2}°) ${q}、離すと保持へ戻る(${z3}°)`);
    }
    await p.close();
  }
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
