// 2・3・8〜10号機のマルチプレイ: 補機のタブの中身がゲストに届く・送れないボタンが無い・補機のタブを操作員が押せる
// 使い方: python3 -m http.server -d web 8400 を動かしてから node tools/test_mp_bop_browser.js [号機…]
"use strict";
const { chromium } = require("playwright");
const URL = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const CHANGE = { pwr: ["dw-start"], bwr: ["mode-startup", "sjae-start-2", "dw-start"], steam: ["dw-start"], gtcc: ["dw-start"], hydro: [] };
(async () => {
  const br = await chromium.launch(); let ng = 0;
  const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; };
  await Promise.all((process.argv[2] ? process.argv.slice(2) : ["pwr", "bwr", "steam", "gtcc", "hydro"]).map(async p => {
    const open = async () => { const g = await br.newPage(); g.on("pageerror", e => ok(false, p + " 画面の誤り " + e.message)); await g.goto(URL + p + "/index.html?ic=rated"); await g.waitForTimeout(2500); return g; };
    const [host, guest] = await Promise.all([open(), open()]);
    await guest.evaluate(() => PPSHooks.setGuestMode(true));
    const g0 = await guest.evaluate(() => { window.__b = Object.keys(window).filter(k => /^__\w+Bop$/.test(k))[0]; return window[window.__b].serialize(); });
    await guest.waitForTimeout(1200);
    ok(g0 === await guest.evaluate(() => window[window.__b].serialize()), p + ": ゲストの補機の計算は自分では進まない");
    await host.evaluate(a => { window.__b = Object.keys(window).filter(k => /^__\w+Bop$/.test(k))[0]; a.forEach(n => window[window.__b].act(n)); }, CHANGE[p]);
    await host.waitForTimeout(1500);
    const [wire, want] = await host.evaluate(() => { const s = PPSHooks.getSnapshot(); return [JSON.stringify(PPSDelta.toWire(s)), JSON.parse(s.bop)]; });
    ok(wire.length < 60000, p + ": 送る量 " + wire.length + " 字");
    await guest.evaluate(w => PPSHooks.applySnapshot(PPSDelta.fromWire(JSON.parse(w))), wire);
    const got = await guest.evaluate(() => JSON.parse(PPSHooks.getSnapshot().bop));
    const near = (a, b) => typeof a === "number" && typeof b === "number" ? Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a)) : a && b && typeof a === "object" ? Object.keys(a).every(k => near(a[k], b[k])) : a === b || (a == null && b == null);
    const bad = Object.keys(want).filter(k => !near(want[k], got[k]));
    ok(!bad.length, p + ": ゲストの補機がホストと同じ" + (bad.length ? " 違い " + bad.join() : ""));
    // 悪い値: 型の違う物・使ってはいけない名前・タグは入らない
    const evil = await guest.evaluate(() => {
      const s = PPSHooks.getSnapshot(), b = JSON.parse(s.bop), k = Object.keys(b).find(x => b[x] && typeof b[x] === "object" && !Array.isArray(b[x]));
      const before = window[window.__b].serialize(); b[k] = "x"; b.zzz = 1; b.alarmHist = [{ t: 1, txt: "<img src=x>", text: "<b>" }];
      s.bop = JSON.stringify(b).replace(/}$/, ',"__proto__":{"polluted":1}}'); PPSHooks.applySnapshot(s);
      const a = JSON.parse(window[window.__b].serialize());
      return { type: typeof a.bop[k] === "object", extra: !("zzz" in a.bop), tag: !/[<>]/.test(JSON.stringify(a.bop.alarmHist)), proto: ({}).polluted === undefined, same: before.length > 0 };
    });
    ok(evil.type && evil.extra && evil.tag && evil.proto, p + ": 悪い値は入らない " + JSON.stringify(evil));
    const r = await host.evaluate(() => { const H = PPSHooks, o = { none: 0, tab: 0, tabC: 0 }; H.controls().forEach(el => { const c = H.cmdFor(el, "click", 1); if (!c || H.describe(c) === "" && !el.textContent.trim() && !document.contains(el)) { o.none++; return; }
      const v = el.closest("[id^=view-]"); if (v && v.id !== "view-aux") { o.tab++; if (H.rolesFor(c).length === 1 && !(/^byp-/.test(el.dataset.bact || el.dataset.act || "")) && !el.closest(".pps-sel")) o.tabC++; } }); return o; });
    ok(r.none === 0, p + ": 送れないボタン " + r.none); ok(r.tabC === 0, p + ": 当直長だけの補機のボタン(インターロック以外) " + r.tabC + " / " + r.tab);
    await host.close(); await guest.close();
  }));
  await br.close(); console.log(ng ? "NG " + ng : "all ok"); process.exit(ng ? 1 : 0);
})();
