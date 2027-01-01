/* マルチプレイで選んだ初期条件で始まるかの試験(2026-12-28 ユーザーの指摘「マルチで始めると初期状態が定格になる欠陥」)。通信はローカル。
 *   python3 -m http.server -d web 8400 を動かしてから: node tools/test_mp_ic_browser.js [号機…]
 * ①メニューのマルチのタブで部屋を作り、初期条件を選んで開始 ②メニューの一覧で選んだ行が、部屋の始めの値になる ③号機の画面(?ic=…)で部屋を作る(ロビーを通らず、そのまま運転中になる。2026-12-31)。どれもホスト・参加者の両方で見る */
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), B = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const src = f => fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ICS = (0, eval)("(" + /var ICS = (\{[\s\S]*?\n\});/.exec(src("multiplayer.js"))[1] + ")");
const U = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ICS), wait = ms => new Promise(r => setTimeout(r, ms));
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; };
const until = async (f, ms) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch (e) {} await wait(200); } return false; };
const ic = p => p.evaluate(() => { const s = PPSHooks.getSnapshot(); return (s.state && s.state.icId) || (s.ui && s.ui.currentIc); });
const power = p => p.evaluate(() => { const s = PPSHooks.getSnapshot().state || {}; return s.powerFrac != null ? s.powerFrac : s.speedRpm != null ? s.speedRpm / 3000 : null; });
(async () => {
  const br = await chromium.launch();
  for (const [k, v] of Object.entries(ICS)) for (const [id, tag, ja, en] of v) if (!src("menu.js").includes(`{ id: '${id}', tag: '${tag}', ja: '${ja}', en: '${en}'`)) ok(false, `${k} ${id} がメニューの一覧とずれている`);
  const run = async (u, how) => {
    const ctx = await br.newContext({ viewport: { width: 1600, height: 900 } }), errs = [], want = ICS[u][ICS[u].length - 1][0], page = u === "rbmk" ? "rbmk.html" : u + "/";
    const open = async url => { const p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message)); await p.goto(B + url, { timeout: 90000 }); await wait(1800); return p; };
    const info = p => p.evaluate(() => PPSMP.info()), form = p => p.evaluate(() => { const t = document.getElementById("tabMp"), q = (a, b) => document.getElementById(a) || document.getElementById(b); if (t) t.click(); q("mpNameIn", "mpName").value = "試験"; q("mpTransSel", "mpTrans").value = "local"; });
    try {
      const A = await open(how === "page" ? page + "?noprofile=1&ic=" + want : "?noprofile=1");
      if (how === "row") await A.evaluate(([u, i]) => { document.querySelector(`[data-plant="${u}"],[data-id="${u}"]`).click(); document.querySelector(`tr[data-ic="${i}"]`).click(); }, [u, ICS[u].length - 1]);
      if (how === "page") await A.click("#mpBtn"); await form(A); await A.evaluate(() => (document.getElementById("mpCreateGo") || document.getElementById("mpCreate")).click());
      await until(async () => (await info(A)).active, 6000); const code = (await info(A)).code;
      if (how !== "page") { await A.selectOption("#mpPlantSel", u); await wait(400); }
      if (how === "menu") await A.selectOption("#mpIc", want);
      if (how === "page") await until(async () => (await info(A)).phase === "playing", 6000);
      await wait(300); const shown = await A.evaluate(() => { const e = document.getElementById("mpIc"); return [e.value, e.getClientRects().length > 0, e.options.length]; });
      const G = await open("?noprofile=1"); await form(G); await G.fill("#mpCodeIn", code); await G.click("#mpJoinGo"); await until(async () => (await info(G)).active, 6000); await wait(400);
      const gs = how === "page" ? [] : await G.evaluate(() => [document.getElementById("mpIc").value, document.getElementById("mpIc").disabled]);
      if (how !== "page") await A.click("#mpStart"); await until(async () => [A, G].every(p => p.url().includes(page)) && (await G.evaluate(() => PPSMPNet().lastSeq)) > 3, 30000); await wait(1200);
      const r = [await ic(A), await ic(G)], w = [await power(A), await power(G)];
      ok((how === "page" || shown[0] === want && shown[1] && gs[0] === want && gs[1]) && r[0] === want && r[1] === want && w.every(x => x === null || x < .5 || u === "hydro"), `${u} ${{ menu: "メニューで選ぶ", row: "メニューの一覧の行", page: "号機の画面から" }[how]} → ${want}: 部屋の欄 ${shown} 参加者の欄 ${gs} 始まった後 ${r} 出力 ${w.map(x => x == null ? "-" : x.toFixed(3))}`);
      if (errs.length) ok(false, u + " 画面の誤り " + errs[0]);
    } catch (e) { ok(false, `${u} ${how} ${e.message.split("\n")[0]}`); } await ctx.close();
  };
  const Q = U.flatMap(u => ["menu", "row", "page"].map(h => [u, h])); await Promise.all([0, 1, 2].map(async () => { let q; while ((q = Q.shift())) await run(...q); }));
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
