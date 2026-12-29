/* 読込の後に、前の運転の途中の物(保護で下げている途中の印など)が残らないかの試験(実際の画面で、全号機)。
 *   python3 -m http.server -d web 8400 を動かしてから: node tools/test_load_clean.js [号機…]
 * 定格で保存 → ポンプ・弁・トリップなどを次々に押して 60 秒 → 読み込んで 120 秒進める。同じ保存を開きたてのページで読んで 120 秒進めた時と、出力が同じになること。
 * OLD_SAVE=フォルダ を付けると、前の版で書き出した保存(号機.json)も読んで、数が壊れないかを見る。SAVE_OUT=フォルダ で書き出す。 */
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const ALL = ["pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"], U = process.argv.slice(2).length ? process.argv.slice(2) : ALL, B = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const fake = () => { let now = 1000, id = 1; const raf = new Map(), T = new Map(), e0 = Date.now(); performance.now = () => now; Date.now = () => e0 + now;
  window.requestAnimationFrame = f => { raf.set(++id, f); return id; }; window.cancelAnimationFrame = i => raf.delete(i);
  window.setTimeout = (f, ms, ...a) => { T.set(++id, { f, at: now + (+ms || 0), a }); return id; }; window.setInterval = (f, ms, ...a) => { T.set(++id, { f, at: now + (+ms || 0), a, ev: Math.max(10, +ms || 0) }); return id; }; window.clearTimeout = window.clearInterval = i => T.delete(i);
  window.__tick = ms => { now += ms; for (const [i, t] of [...T]) { if (t.at > now || !T.has(i)) continue; if (t.ev) t.at = now + t.ev; else T.delete(i); if (typeof t.f === "function") t.f(...t.a); } const L = [...raf.values()]; raf.clear(); L.forEach(f => f(now)); };
  const ch = new MessageChannel(); window.__auto = true; ch.port1.onmessage = () => { if (window.__auto) { window.__tick(20); ch.port2.postMessage(0); } }; ch.port2.postMessage(0); };
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; };
(async () => {
  const br = await chromium.launch(), one = async u => {
    const open = async () => { const p = await br.newPage({ viewport: { width: 1600, height: 900 } }); p.on("pageerror", e => ok(false, u + " 画面の誤り " + e.message)); await p.addInitScript(fake); await p.goto(B + u + "/?noprofile=1&ic=rated", { timeout: 90000 }); await p.waitForFunction(() => window.PPSHooks && PPSHooks.saveState, null, { timeout: 60000, polling: 200 }); await p.waitForTimeout(800); await p.evaluate(() => { window.__auto = false; }); return p; };
    const run = (p, save, sec) => p.evaluate(([s, n]) => { if (s) PPSHooks.loadState(JSON.parse(s)); const o = []; for (let i = 0; i < n * 10; i++) { __tick(100); if (i % 100 === 99) { const x = JSON.parse(PPSHooks.saveState().sim); o.push([x.n ?? x.powerFrac ?? null, x.elec ?? x.electricMW ?? x.gen ?? null, x.t]); } } return o; }, [save, sec]);
    const p = await open(), q = await open(), save = await p.evaluate(() => { for (let i = 0; i < 50; i++) __tick(100); return JSON.stringify(PPSHooks.saveState()); });
    const slot = await p.evaluate(() => { const b = document.querySelector('#saveOpenBtn'); if (!b) return null; b.click(); document.querySelector('#saveModal [data-sw="save"][data-i="0"]').click(); document.querySelector('#saveCloseBtn').click(); const k = Object.keys(localStorage).find(k => /slot_?1$/.test(k)); return k && [k, localStorage.getItem(k)]; });   // 保存・読込の窓
    if (process.env.SAVE_OUT) fs.writeFileSync(path.join(process.env.SAVE_OUT, u + ".json"), save);
    const late = await p.evaluate(() => { const a = Object.keys(JSON.parse(PPSHooks.saveState().sim)), L = [...document.querySelectorAll("button[data-bact],button[data-act],button[id]")].filter(b => !b.closest("#simbar,.w7,#mpRoot,#tabs,#settings,.modal,.dcs-top,#sysBar") && !/slot|save|load|lang|theme|menu|ic-|manual|almTest|lamp/i.test((b.dataset.bact || b.dataset.act || "") + b.id));
      const hit = b => ["pointerdown", "mousedown", "pointerup", "mouseup", "click"].forEach(t => b.dispatchEvent(new (/pointer/.test(t) ? PointerEvent : MouseEvent)(t, { bubbles: true, cancelable: true, button: 0, pointerId: 1, detail: 1 })));
      for (const b of L) { hit(b); __tick(100); __tick(100); } for (let i = 0; i < 300; i++) __tick(100);
      return Object.keys(JSON.parse(PPSHooks.saveState().sim)).filter(k => !a.includes(k)); });
    const [x, y] = [await run(p, save, 120), await run(q, save, 120)], num = v => v.flat().every(z => z === null || Number.isFinite(z));
    const d = Math.max(...x.map((r, i) => Math.max(Math.abs(r[0] - y[i][0]), Math.abs((r[1] || 0) - (y[i][1] || 0)) / 1000)));
    ok(num(x) && num(y) && d < .01, `${u} 押しまくった後に読み込んでも、開きたてと同じ(差 ${d.toExponential(1)}、途中でできた項目 ${late.length})` + (d < .01 ? "" : " " + JSON.stringify([x[11], y[11]]) + " " + late.join(",")));
    if (slot) {   // 保存の窓の「読込」も同じ(4〜7号機ほか)
      const sl = (pg, n) => pg.evaluate(([k, v, n]) => { localStorage.setItem(k, v); document.querySelector('#saveOpenBtn').click(); document.querySelector('#saveModal [data-sw="load"][data-i="0"]').click(); const o = []; for (let i = 0; i < n * 10; i++) { __tick(100); if (i % 100 === 99) { const x = JSON.parse(PPSHooks.saveState().sim); o.push([x.n ?? x.powerFrac ?? null, x.elec ?? x.electricMW ?? x.gen ?? null]); } } return o; }, [...slot, n]);
      await p.evaluate(() => { document.querySelectorAll("button[data-bact]").forEach(b => { if (!/slot|save|load/.test(b.dataset.bact)) b.click(); __tick(100); }); for (let i = 0; i < 100; i++) __tick(100); });
      const w = await open(), [x, y] = [await sl(p, 90), await sl(w, 90)], d = Math.max(...x.map((r, i) => Math.max(Math.abs(r[0] - y[i][0]), Math.abs((r[1] || 0) - (y[i][1] || 0)) / 1000)));
      ok(num(x) && num(y) && d < .01, `${u} 保存の窓の「読込」でも同じ(差 ${d.toExponential(1)})` + (d < .01 ? "" : " " + JSON.stringify([x[8], y[8]]))); await w.close();
    }
    const f = process.env.OLD_SAVE && path.join(process.env.OLD_SAVE, u + ".json");
    if (f && fs.existsSync(f)) { const z = await run(p, fs.readFileSync(f, "utf8"), 120); ok(num(z) && z[11][0] > .9 || u === "hydro" || u === "steam" || u === "gtcc" ? num(z) : false, `${u} 前の版の保存を読める ${JSON.stringify(z[11])}`); }
    await p.close(); await q.close();
  };
  const Q = U.slice(); await Promise.all([0, 1, 2].map(async () => { let u; while ((u = Q.shift())) { try { await one(u); } catch (e) { ok(false, u + " " + e.message.split("\n")[0]); } } }));
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
