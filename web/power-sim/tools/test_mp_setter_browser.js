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
    const G = await c.newPage(); G.on("pageerror", e => ok(0, u + " 参加者 " + e.message)); await G.goto(url + "?mp=join&trans=local&auto=1&noprofile=1&code=" + code); await w(2500);
    await G.evaluate(() => { const s = document.querySelector("[data-role-sel]"); s.value = "chief"; s.dispatchEvent(new Event("change", { bubbles: true })); }); await w(700);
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
      const rod = () => H.evaluate(() => PPSHooks.getSnapshot().state.rodInsertion), r0 = await rod(); await press(G, '.pps-sel.spring .kl', 1500); const r1 = await rod(); await w(500); const r2 = await rod(); ok(r1 - r0 > .002 && Math.abs(r2 - r1) < .004, `rbmk 参加者が「挿入」を 1.5 秒 ${r0.toFixed(4)}→${r1.toFixed(4)}→${r2.toFixed(4)}`); }
    await c.close(); };
  const q = U.slice(); await Promise.all([0, 1, 2].map(async () => { while (q.length) { const u = q.shift(); try { await one(u); } catch (e) { ok(0, u + " " + e.message.slice(0, 200)); } } }));
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0); })();
