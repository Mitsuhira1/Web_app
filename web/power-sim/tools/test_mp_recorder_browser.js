// マルチで、記録計の選んだ項目と線を全員で同じにする(全 10 号機)。ホスト・操作員・見学・途中参加・ホストの交代
// 使い方: python3 -m http.server -d web 8400 を動かしてから node tools/test_mp_recorder_browser.js [号機…]
"use strict";
const { chromium } = require("playwright"), B = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/", w = ms => new Promise(r => setTimeout(r, ms));
const U = process.argv[2] ? process.argv.slice(2) : ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"];
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "ok   " : "NG   ") + m); };
const read = p => p.evaluate(() => { const o = {}; ["mtrend", "trend", "atrend", "pen"].forEach(g => { const b = [...document.querySelectorAll("input[data-" + g + "]")]; if (b.length) o[g] = b.filter(e => e.checked).map(e => e.dataset[g]).join(); }); if (window.RbmkUI) o.t9 = RbmkUI.t9().join(); return JSON.stringify(o); });
const hist = p => p.evaluate(() => { const o = {}; for (const k in PPRecs) { const a = PPRecs[k](); o[k] = Array.isArray(a) ? [a.length, a[0] && typeof a[0].t === "number" ? a[0].t : null, a.length ? JSON.stringify(a[a.length >> 1]).slice(0, 300) : ""] : [a.t.length, a.t[0], ""]; } return o; });
const until = async f => { for (let i = 0; i < 25; i++) { if (await f()) return true; await w(200); } return false; };
(async () => { const br = await chromium.launch();
  const one = async u => { const c = await br.newContext({ viewport: { width: 1600, height: 900 } }), url = B + (u === "rbmk" ? "rbmk.html" : u + "/index.html");
    const page = async (q, n) => { const p = await c.newPage(); p.on("pageerror", e => ok(0, u + " " + n + " " + e.message)); p.on("console", m => { if (m.type() === "error" && /\[MP\]/.test(m.text())) ok(0, u + " " + n + " " + m.text()); }); await p.goto(url + q + "&trans=local&auto=1&noprofile=1"); return p; };
    const H = await page("?mp=create&ic=rated", "ホスト"); await H.waitForFunction(() => Object.keys(JSON.parse(localStorage.getItem("pps-mp-dir-v1") || "{}"))[0], null, { timeout: 20000 });
    const code = await H.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("pps-mp-dir-v1")))[0]);
    const join = async (role, n) => { const p = await page("?mp=join&code=" + code, n); await w(2000); if (role) { await p.waitForSelector("[data-role-sel]", { state: "attached", timeout: 20000 }); await p.evaluate(r => { const s = document.querySelector("[data-role-sel]"); s.value = r; s.dispatchEvent(new Event("change", { bubbles: true })); }, role); await w(500); } return p; };
    const G = await join("turbine", "操作員"), O = await join("observer", "見学");
    await H.evaluate(() => document.querySelector("#mpStart").click()); await w(3000);
    const same = async m => { let a, l; const r = await until(async () => { a = await read(H); l = await Promise.all(P.map(read)); return l.every(x => x === a); }); ok(r, u + " " + m + (r ? "" : " " + a + " / " + l.join(" / "))); return a; };
    const tab = p => u !== "gtcc" ? null : p.evaluate(() => { document.querySelector("#tabAux").click(); }).then(() => w(600));   // 開くまで印を作らない号機
    let P = [G, O]; await Promise.all([H, G, O].map(tab)); const a0 = await same("始めた時");
    // 印を押す(タブの中で隠れていても、本物の click と同じ順で起きるように el.click())
    const pick = (p, i) => p.evaluate(i => { const b = [...document.querySelectorAll("input[data-atrend],input[data-pen],input[data-trend]")]; b[i].click(); }, i);
    await pick(H, 5); const a1 = await same("ホストが選ぶ"); ok(a1 !== a0, u + " ホストの選択が変わった");
    await pick(G, 6); await w(900); const a2 = await same("操作員が選ぶ"); ok(a2 !== a1, u + " 操作員の選択が変わった");
    await pick(H, 7); await pick(G, 4); await w(900); const a3 = await same("2 人が同時に選ぶ"); ok(a3 !== a2, u + " 同時の選択が両方入った");
    await O.evaluate(() => { const e = document.querySelector("input[data-atrend],input[data-pen],input[data-trend]"), l = e.closest("label"); l.scrollIntoView(); }); await pick(O, 3); await w(900); await same("見学が押した後");
    if (u === "rbmk") { const t = a => JSON.parse(a).t9, m = a => JSON.parse(a).mtrend;
      await G.evaluate(() => document.querySelector('[data-t9="3"]').click()); await w(700); const b = await same("9 点の記録計を操作員が選ぶ"); ok(t(b) !== t(a3), "rbmk 9 点の量が変わった");
      await G.evaluate(() => document.querySelector('[data-mtrend="logFlux"]').click()); await w(700); const d = await same("主操作盤の記録計"); ok(/logFlux/.test(m(d)), "rbmk LOG FLUX が全員に出た");
      await H.evaluate(() => { const b = document.querySelector('[data-ic="cold_shutdown"]'); b.click(); }); await w(1500); const e = await same("初期条件を替えた時"); ok(m(e) === "logFlux,period,rodPos", "rbmk 冷態の既定の印 " + m(e)); }
    const D = await join(null, "途中参加"); P = [G, O, D]; await w(4000); await tab(D); await same("途中参加");
    const h = await hist(H), gs = await Promise.all(P.map(hist)); let bad = [];
    for (const k in h) gs.forEach((g, i) => { if (!g[k] || Math.abs(g[k][0] - h[k][0]) > Math.max(8, h[k][0] * .1) && h[k][0] < 300 || h[k][1] != null && Math.abs(g[k][1] - h[k][1]) > 12) bad.push(k + i + JSON.stringify([h[k].slice(0, 2), g[k] && g[k].slice(0, 2)])); });
    ok(!bad.length, u + " 記録の線の長さと始まり(" + Object.keys(h).map(k => k.slice(0, 6) + ":" + h[k][0]).join(" ") + ")" + bad.join(" "));
    ok(Object.keys(h).every(k => k[0] !== "r" || h[k][0] >= 3), u + " 系統盤の記録計に点がたまる(1 点のままだと線が出ない)");
    const before = await read(G); await H.evaluate(() => { const s = [...document.querySelectorAll("#mpDrawer [data-mp-host], #mpMembers button, #mpDrawer button")].find(b => /ホストにする|渡す/.test(b.textContent)); s && s.click(); }); await w(2500);
    const st = await Promise.all([H, G, O, D].map(p => p.evaluate(() => PPSMPNet().isHost))), ni = st.indexOf(true); if (ni > 0) { const N = [H, G, O, D][ni]; P = [H, G, O, D].filter(p => p !== N); const H0 = N; ok(await read(H0) === before, u + " ホストが替わっても選択は同じ"); }
    await c.close(); };
  const q = U.slice(); await Promise.all([0, 1, 2].map(async () => { while (q.length) { const u = q.shift(); try { await one(u); } catch (e) { ok(0, u + " " + e.message.slice(0, 200)); } } }));
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0); })();
