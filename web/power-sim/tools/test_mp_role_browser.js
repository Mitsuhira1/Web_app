/* ホストがほかの人のロールを替える(ロビー・運転中)。本物の規則を Firebase の試験用サーバーに入れて見る(2026-12-28)
 * 使い方: test_manual_phone_browser.js と同じ用意をして、PL=号機 FB_PORT=番号 FB_JAR=… FB_SDK=… node tools/test_mp_role_browser.js [--shot フォルダ] */
"use strict";
const { chromium, devices } = require("playwright"), cp = require("child_process"), fs = require("fs"), path = require("path"), R = path.resolve(__dirname, "..");
const BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/", PORT = +process.env.FB_PORT || 9017, DB = `http://127.0.0.1:${PORT}`, NS = "?ns=elecsim-test", SHOT = process.argv.includes("--shot") ? process.argv[process.argv.indexOf("--shot") + 1] : "";
if (!process.env.FB_JAR || !process.env.FB_SDK) { console.log("FB_JAR と FB_SDK が要る(初めの説明)"); process.exit(1); }
const SCN = process.env.SCN || "", LAG = +process.env.LAG || 0;   // SCN: lobby・reload・reopen・takeover・english・late、LAG: 片道の遅れ [ms]
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; };
const sleep = (t) => new Promise(r => setTimeout(r, t));
const until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch (e) {} await sleep(100); } return false; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"), jwt = (u) => { const t = Math.floor(Date.now() / 1000); return b64({ alg: "none", typ: "JWT" }) + "." + b64({ iss: "https://securetoken.google.com/elecsim-test", aud: "elecsim-test", sub: u, user_id: u, auth_time: t, iat: t, exp: t + 3600, provider_id: "anonymous", firebase: { identities: {}, sign_in_provider: "anonymous" } }) + "."; };
const adm = (p, o = {}) => fetch(`${DB}/${p}.json${NS}`, { ...o, headers: { Authorization: "Bearer owner" } }).then(r => r.json());
(async () => {
  const emu = cp.spawn("java", ["-jar", process.env.FB_JAR, "--host", "127.0.0.1", "--port", String(PORT)], { stdio: "ignore" });
  const NP = PORT + 500; if (LAG) require("net").createServer(a => { const b = require("net").connect(PORT, "127.0.0.1"); const pipe = (x, y) => { x.on("data", d => setTimeout(() => y.writable && y.write(d), LAG)); x.on("close", () => setTimeout(() => y.destroy(), LAG)); x.on("error", () => {}); }; pipe(a, b); pipe(b, a); }).listen(NP);   // 遅い通信のまね
  const br = await chromium.launch(); let users = 0;
  const ctx = async (o) => {
    const c = await br.newContext({ bypassCSP: true, serviceWorkers: "block", ...o }), uid = "test" + ++users;
    await c.route("https://www.gstatic.com/firebasejs/**", r => r.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(path.join(process.env.FB_SDK, path.basename(new URL(r.request().url()).pathname))) }));
    await c.route("https://*.googleapis.com/**", r => { const u = r.request().url(), h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }; r.fulfill({ headers: h, json: /lookup/.test(u) ? { users: [{ localId: uid, createdAt: "1", lastLoginAt: "1" }] } : { idToken: jwt(uid), refreshToken: "r", expiresIn: "3600", localId: uid } }); });
    await c.route("**/js/firebase-config.js", r => r.fulfill({ contentType: "text/javascript", body: `window.PPS_FIREBASE_CONFIG={apiKey:"x",projectId:"elecsim-test",appId:"x",databaseURL:"http://127.0.0.1:${LAG ? NP : PORT}/${NS}"}` }));
    return c;
  };
  try {
    ok(await until(() => fetch(DB + "/.json" + NS).then(() => true), 20000), "試験用サーバーが動く");
    const rr = await adm(".settings/rules", { method: "PUT", body: fs.readFileSync(process.env.RULES || path.join(R, "database-rules.json")) }); ok(rr.status === "ok", "規則が読める " + JSON.stringify(rr));
    const U = process.env.PL || "pwr"; const loads = {};
    const pcOpen=async(n)=>{const c=await ctx({viewport:{width:1600,height:900}}),p=await c.newPage();p.on("pageerror",e=>ok(false,n+" の誤り "+e.message));p.on("console",m=>{if(/warning|error/.test(m.type())&&!/Failed to load/.test(m.text()))console.log("  ["+n+"]",m.text().slice(0,200))});await p.goto(BASE+"?noprofile=1");await p.evaluate(n=>{document.getElementById("tabMp").click();document.getElementById("mpNameIn").value=n;document.getElementById("mpTransSel").value="firebase"},n);return p};
    const cnt = (p, n) => { loads[n] = 0; p.on("framenavigated", f => { if (f === p.mainFrame()) loads[n]++; }); };
    const room = (x) => adm("powersim/rooms/" + code + "/" + x), role = async (n) => { const o = await room("players") || {}; return (Object.values(o).find(p => p.name === n) || {}).role; };
    const H = await pcOpen("H"); await H.click("#mpCreateGo"); await until(() => H.evaluate(() => PPSMP.info().active), 15000); const code = await H.evaluate(() => PPSMP.info().code);
    await H.selectOption("#mpPlantSel", U); await sleep(400);
    const join = async n => { const p = await pcOpen(n); await p.fill("#mpCodeIn", code); await p.click("#mpJoinGo"); ok(await until(() => p.evaluate(() => PPSMP.info().active), 15000), n + " が参加"); return p; };
    const uid = p => p.evaluate(() => PPSMP.info().uid), G = await join("G"), O = await join("O"), ug = await uid(G), uo = await uid(O);
    const pick = (p, box, u, r) => p.selectOption(`${box} [data-role-of="${u}"]`, r);
    /* ロビー */
    await H.waitForSelector(`#mpSlots [data-role-of="${uo}"]`);
    ok(await G.locator("[data-role-of]").count() === 0, "参加者には、ほかの人のロールの選びが出ない");
    if (SHOT) await H.screenshot({ path: path.join(SHOT, U + "_lobby.png") });
    await pick(H, "#mpSlots", ug, "turbine"); await pick(H, "#mpSlots", uo, "instructor");
    ok(await until(async () => await role("G") === "turbine" && await role("O") === "instructor"), "ロビー: 続けて 2 人のロールを替えられる");
    ok(await until(async () => !(await room("state/roleSet"))), "済むと頼みが消える"); await sleep(300);
    ok(await G.locator("#mpSlots [data-role-sel]").inputValue() === "turbine" && await H.locator(`#mpSlots [data-role-of="${ug}"]`).inputValue() === "turbine", "両方の画面に替わったロールが出る");
    await G.selectOption("#mpSlots [data-role-sel]", "reactor"); ok(await until(async () => await role("G") === "reactor"), "その後、本人がロビーで選び直せる"); await sleep(1500); ok(await role("G") === "reactor", "選び直したロールが戻されない");
    await pick(H, "#mpSlots", uo, "observer"); await H.click("#mpStart");   // 替えてすぐ始める
    for (const [n, p] of [["H", H], ["G", G], ["O", O]]) ok(await until(() => p.evaluate(() => !!(window.PPSMP && window.PPSHooks && PPSMPNet().role)), 25000), "盤へ移る " + n);
    ok(await role("O") === "observer", "替えてすぐ始めても、替わってから始まる"); await until(async () => !!(await room("state/snap/seq")), 20000); await sleep(2500);
    /* 運転中 */
    const L = await join("L"), ul = await uid(L); ok(await until(() => L.evaluate(() => !!(window.PPSHooks && window.PPSMPNet && PPSMPNet().lastSeq > 0)), 25000), "途中で参加(見学)");
    ok(await role("L") === "observer", "途中で参加した人は見学から");
    const all = { H, G, O, L }; for (const n in all) cnt(all[n], n);
    const op = async (p) => { const b = await H.evaluate(() => PPSMPNet().seq); return b; }, act = async (p) => { const n = Object.keys(await room("oplog") || {}).length; await p.evaluate(o => { const h = PPSHooks, el = h.control ? h.controls().find(e => { const c = h.cmdFor(e, "click", 1); return c && e.offsetParent && !e.disabled && h.rolesFor(c).includes(o) && !/確認|試験/.test(e.textContent); }) : [...document.querySelectorAll("[data-act]")].find(e => e.offsetParent && e.dataset.act === "rod-auto"); el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, pointerId: 1 })); el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, cancelable: true, pointerId: 1 })); el.click(); }, "reactor"); return until(async () => Object.keys(await room("oplog") || {}).length > n, 2500); };
    ok(!(await act(L)), "見学のままでは操作が通らない");
    ok(await H.locator(`#mpMembers [data-role-of="${ul}"]`).count() === 1, "盤の上の一覧に、ロールの選びが出る");
    if (SHOT) await H.screenshot({ path: path.join(SHOT, U + "_drawer.png") });
    const s0 = await op(); await pick(H, "#mpMembers", ul, "reactor");
    ok(await until(async () => await role("L") === "reactor"), "運転中: 途中で参加した見学の人を原子炉操作員に"); ok(await until(() => L.evaluate(() => PPSMPNet().role === "reactor" && document.getElementById("mpBanner").classList.contains("act"))), "本人に知らせが出る: " + await L.evaluate(() => document.getElementById("mpBanner").textContent));
    if (SHOT) await L.screenshot({ path: path.join(SHOT, U + "_note.png") });
    ok(await until(async () => await room("state/phase") === "playing" && !(await room("state/roleSet"))), "段階が運転中に戻る"); ok(await act(L), "替わった後は操作が通る"); ok(await H.isVisible("#mpDrawer"), "参加者が操作しても、ホストの引き出しは閉じない");
    await pick(H, "#mpMembers", ug, "observer"); await pick(H, "#mpMembers", uo, "chief"); await pick(H, "#mpMembers", ul, "turbine");
    ok(await until(async () => await role("G") === "observer" && await role("O") === "chief" && await role("L") === "turbine", 10000), "続けて 3 人を替えられる"); await until(async () => !(await room("state/roleSet")));
    await sleep(500); ok(!(await act(G)), "見学にした人の操作は通らない"); ok(await act(O), "当直長にした人の操作は通る");
    /* 返事の無い人: 段階が開いたままにならない */
    await adm("powersim/rooms/" + code + "/players/ghost", { method: "PUT", body: JSON.stringify({ uid: "ghost", name: "ghost", slot: 5, role: "observer", color: "#d96bb0", joinedAt: Date.now(), pg: U }) }); await H.waitForSelector('#mpMembers [data-role-of="ghost"]', { state: "attached" });
    await pick(H, "#mpMembers", "ghost", "chief"); await sleep(400); ok(await room("state/phase") === "lobby", "頼んでいる間だけ段階が開く"); ok(await until(async () => await room("state/phase") === "playing", 9000), "返事が無ければ 6 秒で運転中に戻る"); await sleep(300); ok(/ghost/.test(await H.textContent("#mpBanner")), "ホストに知らせ: " + await H.textContent("#mpBanner"));
    ok(await H.locator('#mpMembers [data-role-of="ghost"]').inputValue() === "observer", "選びは元のロールに戻る"); await adm("powersim/rooms/" + code + "/players/ghost", { method: "DELETE" });
    /* 前のホストが途中でいなくなった形 */
    await adm("powersim/rooms/" + code + "/state", { method: "PATCH", body: JSON.stringify({ phase: "lobby", roleSet: { u: "gone", r: "chief", n: 1, p: true } }) }); ok(await until(async () => await room("state/phase") === "playing" && !(await room("state/roleSet"))), "途中で残った頼みは、ホストが元に戻す");
    ok(Object.values(loads).every(x => x === 0), "だれの画面も読み直されない " + JSON.stringify(loads)); ok(await H.evaluate(() => PPSMPNet().seq) > s0 + 10 && await L.evaluate(() => PPSMPNet().lastSeq) > s0 + 10, "盤の値は届き続ける");
    /* ホストを渡す */
    await H.click(`#mpMembers [data-pass="${uo}"]`); ok(await until(() => O.evaluate(() => PPSMPNet().isHost)), "ホストを渡す"); await O.waitForSelector(`#mpMembers [data-role-of="${ug}"]`, { state: "attached" }); ok(await until(async () => await H.locator("#mpMembers [data-role-of]").count() === 0), "渡した人の画面からは選びが消える");
    await pick(O, "#mpMembers", ug, "reactor"); ok(await until(async () => await role("G") === "reactor"), "新しいホストも替えられる");
  } catch (e) { ok(false, "止まった " + e.stack); }
  await br.close(); emu.kill(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
