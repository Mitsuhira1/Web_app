// マルチの参加者が設定器(下げ・上げ)を押した時、ホスト自身が押した時と同じだけ動く。1号機は、押している間だけ動く弁・制御棒も
// 使い方: python3 -m http.server -d web 8400 を動かしてから node tools/test_mp_setter_browser.js [号機…]
"use strict";
const { chromium } = require("playwright"), B = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/", w = ms => new Promise(r => setTimeout(r, ms));
const U = process.argv[2] ? process.argv.slice(2) : ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"];
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "ok   " : "NG   ") + m); };
(async () => { const br = await chromium.launch();
  const one = async u => { const c = await br.newContext({ viewport: { width: 1600, height: 900 } }), url = B + (u === "rbmk" ? "rbmk.html" : u + "/index.html");
    const H = await c.newPage(); H.on("pageerror", e => ok(0, u + " ホスト " + e.message)); await H.goto(url + "?mp=create&trans=local&auto=1&noprofile=1&ic=rated");
    await H.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem("pps-mp-dir-v1") || "{}"))[0], null, { timeout: 20000 });
    const code = await H.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("pps-mp-dir-v1")))[0]);
    const G = await c.newPage(); G.on("pageerror", e => ok(0, u + " 参加者 " + e.message)); await G.goto(url + "?mp=join&trans=local&auto=1&noprofile=1&code=" + code); await H.waitForSelector("[data-role-of]", { state: "attached", timeout: 25000 });   // 盤から作った部屋はすぐ運転が始まるので、ホストが参加者を当直長にする
    await H.evaluate(() => { const s = document.querySelector("[data-role-of]"); s.value = "chief"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await w(2500);
    await H.evaluate(() => { const b = document.querySelector("#mpStart"); b && b.click(); }); await w(2000);
    for (const p of [G, H]) await p.evaluate(() => { const d = document.querySelector("#mpDrawer"); d && d.classList.remove("act"); });
    const val = (p, id) => p.evaluate(id => { const d = PPSMA.defs[id]; return d.kind === "sp" ? +d.sp(PPSMA.cur()) : +d.get(PPSMA.cur()); }, id);
    const at = (p, sel) => p.evaluate(sel => { const e = [...document.querySelectorAll(sel)].find(e => e.offsetWidth && !e.disabled); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
    const press = async (p, sel, ms) => { const q = await at(p, sel); if (!q) return false; await p.mouse.move(...q); await p.mouse.down(); await w(ms); await p.mouse.up(); await w(650); return true; };
    const ids = await G.evaluate(() => Object.values(PPSMA.defs).filter(d => d.kind === "sp" && d.inst && d.inst.some(q => q.el.offsetWidth)).map(d => d.id));
    // 計算が自分で動かす設定(追従など)は比べられないので、何もしない間に動かない物だけ
    const still = []; for (const id of ids) { const a = await val(H, id); await w(250); if (Math.abs(await val(H, id) - a) < 1e-9) still.push(id); }
    for (const id of still.slice(0, 3)) { const S = k => `.ma[data-ma="${id}"] [data-ma-k="${k}"]`;
      const v0 = await val(H, id); await press(H, S("dn"), 60); const h = await val(H, id) - v0; await press(H, S("up"), 60);   // 下限に当たらないように戻してから比べる
      const v1 = await val(H, id); await press(G, S("dn"), 60); const g = await val(H, id) - v1, seen = await val(G, id) - await val(H, id);
      if (!h && !g) { console.log("     " + u + " " + id + " 下げは効かない状態(比べない)"); continue; }
      ok(Math.abs(h - g) < 1e-6 && Math.abs(seen) < 1e-6, `${u} ${id} 1 回押し ホスト ${h.toFixed(3)} 参加者 ${g.toFixed(3)}`);
      await press(H, S("up"), 60); await press(H, S("up"), 60); const v2 = await val(H, id); await press(G, S("dn"), 1000); const n = Math.round((await val(H, id) - v2) / h); ok(n >= 4 && n <= 8 || Math.abs(await val(H, id) - v2) < 1e-9 + 8 * Math.abs(h) && n > 0, `${u} ${id} 長押し 1 秒で ${n} 目`); }
    if (u === "rbmk") { const f = async p => { await press(p, '.ma[data-ma="tv"] [data-ma-k="m"]', 60); const a = await val(H, "tv"); await press(p, '.ma[data-ma="tv"] [data-ma-k="c"]', 1500); const b = await val(H, "tv"); await w(500); return [a - b, Math.abs(await val(H, "tv") - b)]; };
      const x = await f(H), y = await f(G); ok(x[0] > .02 && Math.abs(x[0] - y[0]) < .03 && y[1] < 1e-6, `rbmk タービン弁を 1.5 秒「閉」 ホスト ${x[0].toFixed(3)} 参加者 ${y[0].toFixed(3)}(離した後 ${y[1].toFixed(4)})`);
    }
    if (await G.evaluate(() => !!document.querySelector(".pps-sel.spring"))) {   // 参加者が制御棒のスイッチをドラッグ: ホストの盤で、端に入れている間だけ動く(2026-12-31)
      for (const p of [H, G]) for (let t = 0; t < 9 && !await p.evaluate(() => { const e = document.querySelector(".pps-sel.spring"); return !!e.offsetWidth; }); t++) { await p.evaluate(t => { const b = document.querySelectorAll(".dcs-tab")[t]; b && b.click(); }, t); await w(500); }
      await H.evaluate(() => { const h = document.querySelector(".pps-sel.spring"); window.__r = []; h.parentNode.querySelectorAll(":scope>button[data-ctl-hidden]").forEach(b => ["pointerdown", "pointerup", "pointercancel", "click"].forEach(t => b.addEventListener(t, () => __r.push(t)))); });
      const q = await G.evaluate(() => { const h = document.querySelector(".pps-sel.spring"); h.scrollIntoView({ block: "center" }); const a = h.querySelector(".kl").getBoundingClientRect(); return [a.right + 1, a.top + a.height * .45]; }), rec = () => u === "rbmk" ? H.evaluate(() => PPSHooks.getSnapshot().state.rodInsertion) : H.evaluate(() => __r.join()), ga = () => G.evaluate(() => document.querySelector(".pps-sel.spring .sk-h").getAttribute("transform"));
      await G.mouse.move(...q); await G.mouse.down(); await w(400); const r0 = await rec(); await G.mouse.move(q[0] - 48, q[1], { steps: 6 }); await w(900); const r1 = await rec(), a1 = await ga(); await G.mouse.move(q[0], q[1], { steps: 6 }); await w(700); const r2 = await rec(), a2 = await ga(); await G.mouse.up(); await w(300);
      if (u === "rbmk") { const r3 = await rec(); ok(r1 - r0 > .001 && r2 >= r1 && Math.abs(r3 - r2) < .002, `rbmk 参加者が制御棒をドラッグ: ${[r0, r1, r2, r3].map(x => x.toFixed(4)).join("→")} ${a1} ${a2}`); }
      else { const clk = u === "bwr"; ok(r0 === "" && r1 === (clk ? "click" : "pointerdown") && r2 === (clk ? "click" : "pointerdown,pointerup") && /-55/.test(a1) && /\(0/.test(a2), `${u} 参加者が制御棒をドラッグ: つかむだけ[${r0}] 端[${r1}] 戻す[${r2}] ${a1} ${a2}`); } }
    await c.close(); };
  const q = U.slice(); await Promise.all([0, 1, 2].map(async () => { while (q.length) { const u = q.shift(); try { await one(u); } catch (e) { ok(0, u + " " + e.message.slice(0, 200)); } } }));
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0); })();
