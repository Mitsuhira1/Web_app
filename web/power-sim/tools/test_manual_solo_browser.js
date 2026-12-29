#!/usr/bin/env node
/* マニュアルサイト(manual/)のひとり用と「次のページ」。外へつながずに確かめる(部屋の方は test_manual_phone_browser.js)。
 *   python3 -m http.server -d web 8400 を動かしてから node tools/test_manual_solo_browser.js [--shot 出力先] */
"use strict";
const { chromium, devices } = require("playwright"), path = require("path");
const BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/", SHOT = process.argv.includes("--shot") ? process.argv[process.argv.indexOf("--shot") + 1] : null;
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; };
(async () => {
  const br = await chromium.launch();
  await Promise.all([["ja", { ...devices["iPhone 13"], defaultBrowserType: undefined, locale: "ja-JP" }], ["en", { ...devices["iPhone SE"], defaultBrowserType: undefined, locale: "en-US" }], ["pc", { viewport: { width: 1280, height: 900 }, locale: "ja-JP" }]].map(async ([n, o]) => {
    const c = await br.newContext({ serviceWorkers: "block", ...o }), out = []; await c.route(u => !/127\.0\.0\.1|localhost/.test(u.host), r => { out.push(r.request().url()); r.abort(); });
    const p = await c.newPage(); p.on("pageerror", e => ok(false, n + " 誤り " + e.message)); const shot = x => SHOT && p.screenshot({ path: path.join(SHOT, "solo-" + n + "-" + x + ".png") });
    const wide = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await p.goto(BASE + "manual/"); await p.waitForSelector(".un button"); ok(await p.locator(".un button").count() === 10, n + " 部屋番号なしで 10 基から選べる"); ok(await wide() <= 0, n + " 初めの画面が横にはみ出さない"); await shot("1");
    await p.locator(".un button").nth(1).click(); await p.waitForSelector(".li.bk a"); ok(/2号機|Unit 2/.test(await p.textContent("#top")) && !/null/.test(await p.textContent("#top")), n + " 2号機の表紙"); ok(await p.locator(".li.bk a").count() === 6, n + " 6 冊"); await shot("2");
    await p.click('a[href="#/quickstart"]'); await p.waitForSelector('.li a[href^="#/quickstart/"]');
    const ids = await p.evaluate(() => [...document.querySelectorAll('.li a[href^="#/quickstart/"]')].map(a => a.getAttribute("href")));
    await p.click(`a[href="${ids[0]}"]`); await p.waitForSelector(".pg .nx"); ok(await p.locator(".pg .pv").count() === 0, n + " 初めの文書に「前」は無い");
    const seen = [ids[0]];
    for (let i = 1; i < ids.length; i++) { await p.evaluate(() => scrollTo(0, 1e6)); if (i === 1) await shot("3"); await p.click(".pg .nx"); await p.waitForFunction(h => location.hash === h && document.querySelector("#top small") && document.querySelector("#top").textContent.includes(h.split("/")[2]), ids[i]); await p.waitForTimeout(150); seen.push(await p.evaluate(() => location.hash)); if (await p.evaluate(() => scrollY) > 5) ok(false, n + " 次のページは上から始まる " + ids[i]); if (await wide() > 0) ok(false, n + " はみ出し " + ids[i]); }
    ok(seen.join() === ids.join(), n + " 「次のページ」で " + ids.length + " 文書を順に開ける"); ok(await p.locator(".pg .nx").count() === 0, n + " 終わりの文書に「次」は無い");
    await p.click(".pg .pv"); await p.waitForFunction(h => location.hash === h, ids[ids.length - 2]); ok(true, n + " 「前のページ」で戻る");
    await p.goto(BASE + "manual/" + ids[0]); await p.reload(); await p.waitForSelector(".ckb"); await p.locator(".ckb").first().click(); ok(await p.locator(".ckb").first().getAttribute("aria-checked") === "true", n + " チェックを付けられる");
    await p.reload(); await p.waitForSelector(".ckb"); ok(await p.locator(".ckb").first().getAttribute("aria-checked") === "true" && await p.evaluate(() => location.hash) === ids[0], n + " 読み込み直しても、同じ文書・チェックのまま");
    await p.locator(".bk").first().click(); await p.waitForSelector('.li a[href^="#/quickstart/"]'); ok(true, n + " 「戻る」で目次へ");
    await p.locator(".bk").first().click(); await p.waitForSelector(".rm"); await p.click(".rm"); await p.waitForSelector(".un button"); await p.locator(".un button").nth(0).click(); await p.waitForSelector(".li.bk a"); ok(/1号機|Unit 1/.test(await p.textContent("#top")), n + " 号機を選び直せる");
    ok(!out.filter(u => /firebase|googleapis/.test(u)).length, n + " 通信をしない"); await c.close();
  }));
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})().catch(e => { console.log(e.message); process.exit(1); });
