/* ひとりで運転している盤から部屋を作ると、運転の状態・手順書のチェックがそのまま続くか(全号機)。スマホのひとり用のマニュアルから部屋に移る時も見る。
 * 使い方は tools/test_manual_phone_browser.js と同じ(FB_JAR・FB_SDK。外の Firebase には触らない)。号機を絞る: node … pwr hydro。--shot 出力先 */
"use strict";
const { chromium, devices } = require("playwright"), cp = require("child_process"), fs = require("fs"), path = require("path"), R = path.resolve(__dirname, "..");
const BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/", PORT = +process.env.FB_PORT || 9027, DB = `http://127.0.0.1:${PORT}`, NS = "?ns=elecsim-test";
const AV = process.argv.slice(2), si = AV.indexOf("--shot"), SHOT = si >= 0 ? AV.splice(si, 2)[1] : "";
if (!process.env.FB_JAR || !process.env.FB_SDK) { console.log("FB_JAR と FB_SDK が要る(初めの説明)"); process.exit(1); }
const IC = { rbmk: "cold_shutdown", pwr: "cold_shutdown", bwr: "cold_shutdown", bn800: "cold", candu6: "cold", vver1200: "cold", gthtr300: "cold", steam: "cold", gtcc: "cold", hydro: "standby" }, U = AV.length ? AV : Object.keys(IC);
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; return c; };
const sleep = t => new Promise(r => setTimeout(r, t)), until = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch (e) {} await sleep(100); } return false; };
const adm = (p, o = {}) => fetch(`${DB}/${p}.json${NS}`, { ...o, headers: { Authorization: "Bearer owner" } }).then(r => r.json());
// 盤の状態を平らにする。時刻・記録は除く
const flat = p => p.evaluate(() => { const o = {}, w = (v, k) => { if (/hist|trend|log|event|epoch|\.at$|cursor|man\b|_drv|\.un\b/i.test(k)) return; if (typeof v === "string" && /^[{[]/.test(v)) try { v = JSON.parse(v); } catch (e) {} if (v && typeof v === "object") Object.keys(v).forEach(x => w(v[x], k + "." + x)); else o[k] = v; }; w(PPSHooks.getSnapshot(), ""); return o; });
const diff = (a, b) => Object.keys(a).filter(k => k in b && !/cps|rate$|phase$|\.mu$|periodS$/i.test(k) && (typeof a[k] === "boolean" ? a[k] !== b[k] : typeof a[k] === "number" && isFinite(a[k]) && isFinite(b[k]) && Math.abs(a[k]) > 1 && Math.abs(a[k] - b[k]) > Math.max(2, Math.abs(a[k]) * 0.1) && !/time|tm|\.t$|sec|Sum|rng|seed|noise/i.test(k)));
(async () => {
  const emu = cp.spawn("java", ["-jar", process.env.FB_JAR, "--host", "127.0.0.1", "--port", String(PORT)], { stdio: "ignore" }), br = await chromium.launch(); let users = 0;
  const ctx = async (o) => {
    const c = await br.newContext({ bypassCSP: true, serviceWorkers: "block", viewport: { width: 1600, height: 900 }, locale: "ja-JP", ...o }), uid = "test" + ++users;
    await c.route("https://www.gstatic.com/firebasejs/**", r => r.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(path.join(process.env.FB_SDK, path.basename(new URL(r.request().url()).pathname))) }));
    const jwt = () => { const b = x => Buffer.from(JSON.stringify(x)).toString("base64url"), t = Math.floor(Date.now() / 1000); return b({ alg: "none", typ: "JWT" }) + "." + b({ iss: "https://securetoken.google.com/elecsim-test", aud: "elecsim-test", sub: uid, user_id: uid, auth_time: t, iat: t, exp: t + 36000, firebase: { sign_in_provider: "anonymous", identities: {} } }) + "."; };
    await c.route("https://*.googleapis.com/**", r => { const u = r.request().url(), h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }; r.fulfill({ headers: h, json: /lookup/.test(u) ? { users: [{ localId: uid, createdAt: "1", lastLoginAt: "1" }] } : { idToken: jwt(), id_token: jwt(), refreshToken: "r", refresh_token: "r", expiresIn: "36000", expires_in: "36000", localId: uid, user_id: uid } }); });
    await c.route("**/js/firebase-config.js", r => r.fulfill({ contentType: "text/javascript", body: `window.PPS_FIREBASE_CONFIG={apiKey:"x",projectId:"elecsim-test",appId:"x",databaseURL:"${DB}/${NS}"}` }));
    const p = await c.newPage(); p.on("pageerror", e => ok(false, "画面の誤り " + e.message)); return p;
  };
  const shot = (p, n) => SHOT ? p.screenshot({ path: path.join(SHOT, n + ".png") }) : 0;
  try {
    ok(await until(() => fetch(DB + "/.json" + NS).then(() => true), 20000), "試験用サーバーが動く");
    ok((await adm(".settings/rules", { method: "PUT", body: fs.readFileSync(path.join(R, "database-rules.json")) })).status === "ok", "規則が読める");
    for (const u of U) {
      const url = u === "rbmk" ? "rbmk.html" : u + "/", H = await ctx();
      await H.goto(BASE + url + "?noprofile=1&ic=" + IC[u]); await H.waitForFunction(() => window.PPSHooks && window.PPSMP && window.PPSManChk && document.getElementById("mpBtn")); await sleep(1500);
      await H.evaluate(d => { PPSManChk.press(d, 1, true); PPSManChk.press(d, 3, true); }, "quickstart-" + u);
      // 盤のボタンをいくつか押して、始めの形から変える
      const cold = await flat(H); await H.evaluate(() => { const r = /起動|開|入|使用/, b = [...document.querySelectorAll("button")].filter(e => !e.disabled && e.offsetParent && r.test(e.textContent) && !e.closest("#mpRoot,header,dialog,.setwin") && !/開く|入力/.test(e.textContent)); b.slice(0, 12).forEach(e => { e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); e.dispatchEvent(new PointerEvent("pointerup", { bubbles: true })); e.click(); }); });
      await sleep(5000); await H.evaluate(() => { window.__sp = []; ["loadState", "execCommand"].forEach(k => { const f = PPSHooks[k]; if (f) PPSHooks[k] = function () { __sp.push(k); return f.apply(this, arguments); }; }); });
      const a = await flat(H), T = Object.keys(a).find(k => /^\.state\.(t|simTime|time)$/.test(k)) || Object.keys(a).find(k => /\.t$/.test(k)), moved = Object.keys(a).filter(k => typeof a[k] === "boolean" && a[k] !== cold[k]).length + diff(cold, a).length;
      ok(moved > 0, u + " ひとりで運転して状態が変わる " + moved);
      await H.click("#mpBtn"); if (u === "pwr") await shot(H, "1-entry"); await H.fill("#mpName", "A"); await H.selectOption("#mpTrans", "firebase"); await H.click("#mpCreate");
      if (!ok(await until(() => H.evaluate(() => PPSMP.info().active && PPSMP.info().phase === "playing")), u + " 部屋ができ、運転中になる")) { console.log(await H.textContent("#mpEntryErr")); continue; }
      const b1 = await flat(H), d1 = diff(a, b1), code = await H.evaluate(() => PPSMP.code()), room = "powersim/rooms/" + code;
      const sp = await H.evaluate(() => window.__sp);
      ok(!sp.length && b1[T] >= a[T] && b1[T] - a[T] < 60, u + " 計算に手を触れず、時刻もそのまま進む " + a[T] + "→" + b1[T] + " " + sp);
      if (d1.length) console.log("     その間に動いた値 " + d1.slice(0, 5).map(k => k + " " + a[k] + "→" + b1[k]).join(" / "));   // 起動の途中なので、部屋を作らなくても動く
      ok(H.url().includes(url) && !(await H.locator("#mpLobby.act").count()), u + " 盤のまま(ロビーを通らない)");
      ok(await until(async () => (await adm(room + "/state/man/c"))["quickstart-" + u] === "1.3"), u + " 付けたチェックが部屋に入る");
      await H.waitForTimeout(500); if (u === "pwr") await shot(H, "2-playing");
      const G = await ctx(); await G.goto(BASE + "?tab=mp&noprofile=1"); await G.waitForFunction(() => window.PPSMP); await G.evaluate(c => { PPSMP.join(c, { name: "B", trans: "firebase" }); }, code);
      ok(await until(() => G.url().includes(url) && G.evaluate(() => PPSMP.info().phase === "playing" && PPSMPNet().lastSeq > 2), 30000), u + " 後から来た人が盤に着く " + JSON.stringify(await G.evaluate(() => [location.pathname, PPSMP.info().phase, PPSMP.info().active, PPSMPNet()]))); await sleep(1500);
      const [h2, g2] = await Promise.all([flat(H), flat(G)]), d2 = diff(h2, g2); ok(d2.length <= 2, u + " 後から来た人にも同じ状態" + (d2.length ? " " + d2.slice(0, 6).map(k => k + " " + h2[k] + "/" + g2[k]).join(" / ") : "")); if (u === "pwr") await shot(G, "3-guest");
      if (u === U[0] || u === "pwr") {   // スマホ: ひとり用で読んでいる途中から部屋へ
        const P = await ctx({ ...devices["iPhone 13"], defaultBrowserType: undefined }); await P.goto(BASE + "manual/"); await P.waitForSelector(".un button"); await shot(P, "m1-entry");
        await P.click(`.un li:nth-child(${Object.keys(IC).indexOf(u) + 1}) button`); await P.click('a[href="#/quickstart"]'); await P.click('.li a[href^="#/quickstart/"] >> nth=1'); await P.waitForSelector(".ckb");
        const k = await P.locator(".ckb").nth(4).getAttribute("data-k"); await P.locator(".ckb").nth(4).click(); await P.evaluate(() => scrollTo(0, 700)); await sleep(1200); const h0 = await P.evaluate(() => location.hash), y0 = await P.evaluate(() => scrollY); await shot(P, "m2-solo");
        await P.click(".rn"); await P.waitForSelector("#code", { state: "attached" }); await shot(P, "m3-number"); await P.click(".rm"); ok(await until(() => P.evaluate(y => !!document.querySelector(".ckb") && Math.abs(scrollY - y) < 3, y0)), "やめると、読んでいた所へ戻る");
        await sleep(1100); await P.click(".rn"); await P.click("label"); await P.keyboard.type("12", { delay: 40 }); ok(await P.locator(".dl").isVisible(), "番号を消すボタンが出る"); await shot(P, "m4-clear"); await P.click(".dl"); ok(await P.inputValue("#code") === "" && !(await P.locator(".dl").isVisible()), "番号が消える");
        const none = String((+code + 1) % 9000 + 1000); await P.keyboard.type(none, { delay: 40 }); ok(await until(async () => /見つかりません/.test(await P.textContent(".ms"))), "無い部屋番号は断る"); await P.click(".rm"); await P.waitForSelector(".ckb"); ok(await P.locator(".ckb").nth(4).getAttribute("aria-checked") === "true", "断られた後も、ひとり用のチェックが残る");
        await P.click(".rn"); await P.click("label"); await P.keyboard.type(code, { delay: 40 }); ok(await until(async () => await P.evaluate(() => !!document.querySelector(".ckb") && !document.querySelector(".rn"))), "部屋に入る");
        ok(await until(async () => await P.evaluate(() => location.hash) === h0 && Math.abs(await P.evaluate(() => scrollY) - y0) < 3), "読んでいた文書・位置のまま");
        ok(await until(async () => { const s = (await adm(room + "/state/man/c"))["quickstart-" + u].split("."); return s.includes(k) && s.includes("1") && s.includes("3"); }), "ひとり用で付けたチェックが部屋に加わる"); await sleep(3500); ok(await P.locator(".ckb").nth(4).getAttribute("aria-checked") === "true", "スマホでも付いたまま"); await shot(P, "m5-room");
        await P.reload(); ok(await until(async () => await P.evaluate(() => !!document.querySelector(".ckb") && !document.querySelector(".rn"))), "読み込み直すと、同じ部屋の続き");
        const Q = await P.context().newPage(); await Q.goto(BASE + "manual/"); await Q.waitForSelector("#code", { state: "attached" }); await sleep(800); ok(await Q.inputValue("#code") === "" && await Q.evaluate(() => [...document.querySelectorAll(".ce i")].every(i => !i.textContent)), "リンクから開くと、番号は空");
        await P.goto(BASE + "manual/"); await sleep(800); ok(await P.inputValue("#code") === "", "同じタブでリンクから開いても空");
        await P.click("label"); await P.keyboard.type(code, { delay: 40 }); await P.waitForSelector(".li.bk"); await shot(P, "m6-shelf"); await P.click(".rm"); ok(await P.inputValue("#code") === "", "部屋に入った後も番号を消せる"); await P.reload(); await sleep(500); ok(await P.inputValue("#code") === "", "消した後は、読み込み直しても空"); await P.context().close();
      }
      // ホストが読み込み直しても続く。解散した後は、ひとりでそのまま続く
      await H.reload(); ok(await until(() => H.evaluate(() => PPSMP.info().phase === "playing" && PPSMP.info().isHost), 30000), u + " ホストが読み直しても部屋が続く"); await sleep(1500);
      const h3 = await flat(H); await H.evaluate(() => PPSMP.dissolve()); await sleep(800); const d4 = diff(h3, await flat(H)); ok(!d4.length, u + " 部屋を閉じても、ひとりの運転が続く " + d4.slice(0, 4));
      await H.context().close(); await G.context().close();
    }
  } catch (e) { ok(false, "止まった " + e.stack); }
  await br.close(); emu.kill(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
