/* スマホのマニュアル(manual/)と、部屋のチェックの同期。本物の規則(database-rules.json)を Firebase の試験用サーバーに入れて、部屋・スマホ 2 台・PC の窓で確かめる。
 * 使い方: python3 -m http.server -d web 8400 を動かしてから
 *   FB_JAR=firebase-database-emulator-v4.11.2.jar FB_SDK=firebase@11.0.1 を展開した package/ node tools/test_manual_phone_browser.js [--shot 出力先]
 *   (jar は https://storage.googleapis.com/firebase-preview-drop/emulator/ 、SDK は npm pack firebase@11.0.1) 外の Firebase には触らない */
"use strict";
const { chromium, devices } = require("playwright"), cp = require("child_process"), fs = require("fs"), path = require("path"), R = path.resolve(__dirname, "..");
const BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/", PORT = +process.env.FB_PORT || 9017, DB = `http://127.0.0.1:${PORT}`, NS = "?ns=elecsim-test", SHOT = process.argv.includes("--shot") ? process.argv[process.argv.indexOf("--shot") + 1] : "";
if (!process.env.FB_JAR || !process.env.FB_SDK) { console.log("FB_JAR と FB_SDK が要る(初めの説明)"); process.exit(1); }
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; };
const sleep = (t) => new Promise(r => setTimeout(r, t));
const until = async (f, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await f()) return true; } catch (e) {} await sleep(100); } return false; };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"), jwt = (u) => { const t = Math.floor(Date.now() / 1000); return b64({ alg: "none", typ: "JWT" }) + "." + b64({ iss: "https://securetoken.google.com/elecsim-test", aud: "elecsim-test", sub: u, user_id: u, auth_time: t, iat: t, exp: t + 3600, provider_id: "anonymous", firebase: { identities: {}, sign_in_provider: "anonymous" } }) + "."; };
const adm = (p, o = {}) => fetch(`${DB}/${p}.json${NS}`, { ...o, headers: { Authorization: "Bearer owner" } }).then(r => r.json());
(async () => {
  const emu = cp.spawn("java", ["-jar", process.env.FB_JAR, "--host", "127.0.0.1", "--port", String(PORT)], { stdio: "ignore" });
  const br = await chromium.launch(); let users = 0;
  const ctx = async (o) => {
    const c = await br.newContext({ bypassCSP: true, serviceWorkers: "block", ...o }), uid = "test" + ++users;
    await c.route("https://www.gstatic.com/firebasejs/**", r => r.fulfill({ contentType: "text/javascript", headers: { "access-control-allow-origin": "*" }, body: fs.readFileSync(path.join(process.env.FB_SDK, path.basename(new URL(r.request().url()).pathname))) }));
    await c.route("https://*.googleapis.com/**", r => { const u = r.request().url(), h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }; r.fulfill({ headers: h, json: /lookup/.test(u) ? { users: [{ localId: uid, createdAt: "1", lastLoginAt: "1" }] } : { idToken: jwt(uid), refreshToken: "r", expiresIn: "3600", localId: uid } }); });
    await c.route("**/js/firebase-config.js", r => r.fulfill({ contentType: "text/javascript", body: `window.PPS_FIREBASE_CONFIG={apiKey:"x",projectId:"elecsim-test",appId:"x",databaseURL:"${DB}/${NS}"}` }));
    return c;
  };
  const phone = async (o = {}) => { const c = await ctx({ ...devices["iPhone 13"], defaultBrowserType: undefined, locale: "ja-JP", ...o }), p = await c.newPage(); p.on("pageerror", e => ok(false, "スマホの誤り " + e.message)); await p.goto(BASE + "manual/"); return p; };
  const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + ".png") }); };
  const enter = async (p, c) => { await p.click("label"); await p.keyboard.type(c, { delay: 30 }); };
  try {
    ok(await until(() => fetch(DB + "/.json" + NS).then(() => true), 20000), "試験用サーバーが動く");
    const rr = await adm(".settings/rules", { method: "PUT", body: fs.readFileSync(path.join(R, "database-rules.json")) }); ok(rr.status === "ok", "規則が読める " + JSON.stringify(rr));

    // PC: メニューから部屋を作り、2号機で始める
    const pcc = await ctx({ viewport: { width: 1600, height: 900 } }), pc = await pcc.newPage(); pc.on("pageerror", e => ok(false, "PC の誤り " + e.message));
    await pc.goto(BASE + "?noprofile=1"); await pc.evaluate(() => { document.getElementById("tabMp").click(); document.getElementById("mpNameIn").value = "A"; document.getElementById("mpTransSel").value = "firebase"; });
    await pc.click("#mpCreateGo"); ok(await until(() => pc.evaluate(() => PPSMP.info().active), 15000), "PC で部屋を作れる");
    const code = await pc.evaluate(() => PPSMP.info().code), room = "powersim/rooms/" + code;
    await pc.selectOption("#mpPlantSel", "pwr"); ok(await until(async () => (await adm(room + "/state/plant")) === "pwr"), "号機を 2号機にする");

    // スマホ
    const [a, b] = await Promise.all([phone(), phone({ ...devices["Pixel 7"], locale: "en-US" })]);
    await shot(a, "1-entry");
    const none = String((+code + 1) % 9000 + 1000); await enter(a, none);
    ok(await until(async () => /見つかりません/.test(await a.textContent(".ms"))), "無い部屋番号は断る"); await shot(a, "2-none");
    await Promise.all([enter(a, code), enter(b, code)]);
    ok(await until(async () => await a.locator(".li.bk a").count() === 6 && /2号機/.test(await a.textContent("#top"))), "番号を入れると、その部屋の号機の 6 冊が出る"); await shot(a, "3-shelf");
    ok(await until(async () => /Unit 2/.test(await b.textContent("#top"))), "英語の端末では英語で出る");
    ok(Object.keys(await adm(room + "/players")).length === 1, "スマホは部屋の人数に入らない");
    const toDoc = async (p) => { await p.click('a[href="#/quickstart"]'); await p.waitForSelector('a[href="#/quickstart/OP-PWR-01"]'); };
    await Promise.all([toDoc(a), toDoc(b)]); await shot(a, "4-list");
    await Promise.all([a, b].map(p => p.click('a[href="#/quickstart/OP-PWR-01"]'))); await Promise.all([a, b].map(p => p.waitForSelector(".ckb")));
    const K = "OP-PWR-01-1-2", is = (p) => p.getAttribute(`.ckb[data-k="${K}"]`, "aria-checked");
    await a.click(`.ckb[data-k="${K}"]`);
    ok(await until(async () => await is(a) === "true" && await is(b) === "true"), "1 台で付けたチェックが、もう 1 台にも出る");
    ok((await adm(room + "/checks/pwr"))[K] === true, "部屋に保存される");
    ok(/^1／/.test(await a.textContent("#top .ct")), "上の帯の数 " + await a.textContent("#top .ct"));

    // PC の盤のマニュアルの窓
    await pc.click("#mpStart"); ok(await until(() => pc.url().includes("/pwr"), 15000), "PC は盤へ移る");
    ok(await until(() => pc.evaluate(() => !!(window.PPSMP && PPSMP.checks() && PPSManWin)), 20000), "盤でも部屋につながる");
    await pc.evaluate(() => PPSManWin.openAt("quick", "OP-PWR-01"));
    let fr; ok(await until(async () => { fr = pc.frames().find(f => /quickstart-pwr/.test(f.url())); return fr && await fr.locator(`.ck.on[data-k="${K}"]`).count() === 1; }, 10000), "PC の窓にも同じチェックが出る");
    const K2 = "OP-PWR-01-1-3"; await fr.locator(`td:has(> .ck[data-k="${K2}"])`).click();
    ok(await until(async () => await a.getAttribute(`.ckb[data-k="${K2}"]`, "aria-checked") === "true" && await b.getAttribute(`.ckb[data-k="${K2}"]`, "aria-checked") === "true"), "PC の窓で付けると、スマホ 2 台に出る");
    await shot(a, "5-doc"); if (SHOT) await pc.screenshot({ path: path.join(SHOT, "6-pc.png") });
    await b.click(`.ckb[data-k="${K}"]`); ok(await until(async () => await is(a) === "false" && await fr.locator(".ck.on").count() === 1), "外すと、全部から消える");
    // 通信が切れた時
    await b.context().setOffline(true);
    // 戻る・つなぎ・全部消す
    await a.goBack(); await a.waitForSelector(".li .ct"); ok(/^1／/.test(await a.textContent('a[href="#/quickstart/OP-PWR-01"] .ct')), "一覧に、付けた数が出る");
    await a.goForward(); await a.waitForSelector(".cl button"); await a.click(".cl button"); await shot(a, "7-clear"); await a.click(".cl button");
    ok(await until(async () => !(await adm(room + "/checks")) && await a.locator(".cl").isHidden() && await fr.locator(".ck.on").count() === 0), "文書のチェックを全部消せる");
    await b.context().setOffline(false);
    const on = (p) => p.evaluate(() => document.querySelectorAll('.ckb[aria-checked=true]').length);
    await fr.locator(`td:has(> .ck[data-k="${K2}"])`).click(); await until(async () => await on(a) === 1);
    const x = fr.locator(".ckx:visible"); ok(await x.count() === 1, "PC の窓は、付いている文書だけに「チェックを消す」"); await x.click(); const w1 = await fr.locator(".ck.on").count(); await x.click();
    ok(w1 === 1 && await until(async () => await on(a) === 0 && await x.count() === 0), "2 回押すと消え、スマホからも消える");
    // 読み直しても同じ所
    await a.reload(); ok(await until(async () => await a.locator(".ckb").count() > 5 && /OP-PWR-01/.test(await a.textContent("#top"))), "読み直しても、同じ部屋の同じ文書");
    // 規則: 入っていない部屋・変な番号・値は書けない
    const deny = async (p, v) => { const r = await fetch(`${DB}/powersim/rooms/${p}.json${NS}&auth=${jwt("evil")}`, { method: "PUT", body: JSON.stringify(v) }); return r.status !== 200; };
    ok(await deny(none + "/checks/pwr/" + K, true) && await deny(code + "/checks/zzz/" + K, true) && await deny(code + "/checks/pwr/" + K, "x") && await deny(code + "/checks/pwr/x_y", true) && await deny(code + "/checks", { pwr: 1 }) && await deny(code + "/state/plant", "bwr"), "無い部屋・無い号機・変な値は書けない");
    ok(!(await deny(code + "/checks/pwr/" + K, true)), "正しいチェックは書ける");

    // 全号機・日英の全文書: 横にはみ出さない・番号が日英で同じ・つなぎの先がある・字が書体にある
    const chars = new Set(fs.readFileSync(path.join(R, "tools/manual/proc-chars.txt"), "utf8"));
    const units = ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"], keys = {};
    await pc.close(); const run = async (l, us) => { const p = await phone({ viewport: { width: 360, height: 700 }, locale: l }); await enter(p, code); await p.waitForSelector(".li.bk");
      for (const u of us) {
        await adm(room + "/state/plant", { method: "PUT", body: JSON.stringify(u) }); const no = units.indexOf(u) + 1;
        if (!await until(async () => (await p.textContent("#top")).includes(l === "ja-JP" ? no + "号機" : "Unit " + no + " "))) { ok(false, u + " 号機が変わらない"); continue; }
        const bad = [], ids = new Set(), to = []; keys[u + l] = []; let n = 0, noch = "";
        for (const bk of ["emergency", "alarm", "quickstart", "manual", "guide"]) {
          await p.evaluate(h => { location.hash = h; }, "#/" + bk); await p.waitForFunction(b => document.querySelector(`.li a[href^="#/${b}/"]`), bk);
          const look = () => p.evaluate(() => { const W = document.documentElement.clientWidth; const o = document.documentElement.scrollWidth > W ? ["頁"] : []; document.querySelectorAll("main *").forEach(e => { if (e.matches(".am a,.am th") && (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2)) o.push("警報の表 " + e.textContent); if (e.closest(".tw,svg")) return; const r = e.getBoundingClientRect(); if (r.width && (r.right > W + 1 || r.left < -1)) o.push(e.className + ":" + e.textContent.slice(0, 20)); });
            return { o, t: document.body.textContent, a: [...document.querySelectorAll("main a")].map(a => a.getAttribute("href")), k: [...document.querySelectorAll(".ckb")].map(e => e.dataset.k), img: [...document.images].filter(i => i.complete && !i.naturalWidth).length }; });
          const L = await p.evaluate(b => [...document.querySelectorAll(`.li a`)].map(a => a.getAttribute("href")), bk); let r = await look(); if (r.o.length) bad.push(bk + " " + r.o[0]);
          for (const h of L) {
            await p.evaluate(x => { location.hash = x; }, h); const id = h.split("/")[2]; await p.waitForFunction(i => document.querySelector(".dc") && document.querySelector("#top small") && document.querySelector("#top small").textContent === i, id);
            r = await look(); n++; ids.add(h); to.push(...r.a); keys[u + l].push(...r.k); if (r.o.length) bad.push(id + " " + r.o[0]); if (r.img) bad.push(id + " 図が無い"); for (const c of r.t) if (c.trim() && !chars.has(c)) noch += c;
          }
        }
        const lost = [...new Set(to)].filter(h => !ids.has(h) && !/\/top$/.test(h));
        ok(!bad.length && !lost.length && !noch, `${u} ${l} ${n} 文書・チェック ${keys[u + l].length}` + (bad.length ? " はみ出し " + bad.length + ": " + bad.slice(0, 4).join(" / ") : "") + (lost.length ? " つなぎの先が無い " + lost.slice(0, 5) : "") + (noch ? " 書体に無い字 " + [...new Set(noch)].join("") : ""));
        await p.evaluate(() => { location.hash = "#/"; });
      }
    };
    await run("ja-JP", units); await run("en-US", units);
    units.forEach(u => { const a1 = keys[u + "ja-JP"], b1 = keys[u + "en-US"], h = (fs.readFileSync(path.join(R, `docs/html/quickstart-${u}.html`), "utf8").match(/class="ck"/g) || []).length; if (a1.join() !== b1.join() || a1.length !== h || new Set(a1).size !== h) ok(false, u + " チェックの番号が日英・紙面で合わない " + a1.length + "/" + b1.length + "/" + h); });
    ok(true, "チェックの番号は日英・紙面で同じか見た");

    // Firebase の規則がまだ古い時: 印は付かず、保存できないと知らせる(マニュアルは読める)
    await adm(room + "/state/plant", { method: "PUT", body: '"pwr"' }); const old = JSON.parse(fs.readFileSync(path.join(R, "database-rules.json"))); delete old.rules.powersim.rooms.$roomId.checks;
    await adm(".settings/rules", { method: "PUT", body: JSON.stringify(old) }); const c = await phone(); await enter(c, code); await c.waitForSelector(".li.bk"); await c.evaluate(() => { location.hash = "#/quickstart/OP-PWR-02"; }); await c.waitForSelector(".ckb"); await c.click(".ckb");
    ok(await until(async () => /保存できません/.test(await c.textContent("#net")) && await c.locator(".ckb[aria-checked=true]").count() === 0), "規則が古い時は、保存できないと知らせる");

    // 部屋に入っていない PC(このタブの間だけ覚える)と、「ローカル」の部屋
    const lc = await ctx({ viewport: { width: 1600, height: 900 } }), solo = await lc.newPage(); await solo.goto(BASE + "pwr/?noprofile=1"); await solo.waitForFunction(() => window.PPSManWin && window.PPSChecks);
    const win = async (p) => { await p.evaluate(() => PPSManWin.openAt("quick", "OP-PWR-01")); let f; await until(async () => { f = p.frames().find(x => /quickstart-pwr/.test(x.url())); return f && await f.locator(".ckc").count() > 100; }); return f; }, cell = `td:has(> .ck[data-k="${K}"])`;
    let sf = await win(solo); await sf.locator(cell).click(); ok(await sf.locator(".ck.on").count() === 1, "部屋に入っていない PC でも付けられる");
    await solo.reload(); await solo.waitForFunction(() => window.PPSManWin && window.PPSChecks); sf = await win(solo); ok(await until(async () => await sf.locator(".ck.on").count() === 1), "読み直しても残る"); await solo.close();
    const L1 = await lc.newPage(), L2 = await lc.newPage(), st = (p) => p.evaluate(() => { document.getElementById("tabMp").click(); document.getElementById("mpNameIn").value = "L"; document.getElementById("mpTransSel").value = "local"; });
    await L1.goto(BASE + "?noprofile=1"); await st(L1); await L1.click("#mpCreateGo"); await until(() => L1.evaluate(() => PPSMP.info().active)); const lcode = await L1.evaluate(() => PPSMP.info().code);
    await L2.goto(BASE + "?noprofile=1"); await st(L2); await L2.fill("#mpCodeIn", lcode); await L2.click("#mpJoinGo"); await until(() => L2.evaluate(() => PPSMP.info().active));
    await L2.evaluate(k => PPSChecks.set("pwr", [k], true), K); ok(await until(() => L1.evaluate(k => PPSChecks.get("pwr")[k] === true, K)), "「ローカル」の部屋: 入った人のチェックがホストに出る");
    await L1.evaluate(k => PPSChecks.set("pwr", [k], false), K); ok(await until(() => L2.evaluate(k => !PPSChecks.get("pwr")[k], K)), "「ローカル」の部屋: ホストが外すと、入った人からも消える");

    // 部屋が無くなったら、入口へ戻る
    await adm(room, { method: "DELETE" }); ok(await until(async () => /閉じられました/.test(await a.textContent(".ms"))), "部屋が無くなると、知らせて入口へ戻る");
  } catch (e) { ok(false, "止まった " + e.stack); }
  await br.close(); emu.kill(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
