/* 英語の画面に日本語が残っていないか(ブラウザ)。全タブのボタンを順に押し、画面に出た字(断る文・お知らせ・記録も)を集める
 *   python3 -m http.server -d web 8400 を動かしてから: node tools/test_english_browser.js [rbmk pwr bwr steam gtcc hydro]
 * 残っていたら、その語を js/i18n-en-tabs.js(マルチプレイの窓は i18n-en-mp.js、1号機は i18n.js)に足す。4〜7号機は英語の表示が無いので対象外 */
"use strict";
const { chromium } = require("playwright");
const BASE = "http://localhost:8400/power-sim/";
const IC = { rbmk: [""], pwr: ["rated", "cold_shutdown"], bwr: ["rated", "cold_shutdown"], steam: ["rated", "cold_shutdown"], gtcc: ["rated", "cold_shutdown"], hydro: ["rated", "standby"] };
const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(IC);
let fails = 0;

(async () => {
  const b = await chromium.launch();
  for (const pl of want) await Promise.all(IC[pl].map(async ic => {
    const c = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await c.addInitScript(() => { try { localStorage.setItem("pps-lang", "en"); } catch (e) {} });
    const p = await c.newPage(), err = []; p.on("pageerror", e => err.push(e.message));
    await p.goto(BASE + (pl === "rbmk" ? "rbmk.html" : pl + "/index.html?ic=" + ic)); await p.waitForTimeout(1200);
    const r = await p.evaluate(async rbmk => {
      const J = /[ぁ-んァ-ヶ一-龠]/, left = {}, wait = ms => new Promise(f => setTimeout(f, ms));
      document.querySelectorAll(".ppf-ov").forEach(o => o.remove());
      const scan = () => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const e = w.currentNode.parentElement, t = w.currentNode.nodeValue.trim().replace(/\s+/g, " ");
        if (e && J.test(t) && t !== "日本語" && !e.closest("script,style,[data-nolang],.ppf-ov")) left[t] = 1; } };
      scan(); let n = 0;
      // 1号機は押すと画面が変わるボタンがあるので、開いた時の字だけを見る
      const B = rbmk ? [] : [...document.querySelectorAll("#simStage button")].filter(e => !e.closest("#simbar,.ppf-ov,.langbtn") && !/MENU|MANUAL|MULTI|SETTINGS/.test(e.textContent));
      for (const e of B) { e.click(); if (++n % 8 === 0) { await wait(40); scan(); } }
      await wait(1500); scan(); return { left: Object.keys(left), n };
    }, pl === "rbmk");
    const good = !r.left.length && !err.length; if (!good) fails++;
    console.log((good ? "ok " : "NG ") + pl + " " + ic + " 押したボタン " + r.n + "・残った日本語 " + r.left.length + (r.left.length ? ": " + r.left.slice(0, 20).join(" | ") : "") + (err.length ? "・エラー " + err[0] : ""));
    await c.close();
  }));
  await b.close(); console.log(fails ? "NG " + fails + " 件" : "すべて ok"); process.exit(fails ? 1 : 0);
})();
