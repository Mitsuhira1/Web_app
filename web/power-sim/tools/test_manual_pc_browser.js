/* 手順書のチェックの共有(PC どうし)。ホスト・操作する人・見学・途中参加の PC 4 台で、だれが付けても全員に出るかを見る。本物の規則を Firebase の試験用サーバーに入れる。
 * 使い方: test_manual_phone_browser.js と同じ用意をして、PL=号機 FB_PORT=番号 FB_JAR=… FB_SDK=… node tools/test_manual_pc_browser.js */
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
  const phone = async (o = {}) => { const c = await ctx({ ...devices["iPhone 13"], defaultBrowserType: undefined, locale: "ja-JP", ...o }), p = await c.newPage(); p.on("pageerror", e => ok(false, "スマホの誤り " + e.message)); await p.goto(BASE + "manual/"); return p; };
  const shot = async (p, n) => { if (SHOT) await p.screenshot({ path: path.join(SHOT, n + ".png") }); };
  const enter = async (p, c) => { await p.click("label"); await p.keyboard.type(c, { delay: 30 }); };
  try {
    ok(await until(() => fetch(DB + "/.json" + NS).then(() => true), 20000), "試験用サーバーが動く");
    const rr = await adm(".settings/rules", { method: "PUT", body: fs.readFileSync(process.env.RULES || path.join(R, "database-rules.json")) }); ok(rr.status === "ok", "規則が読める " + JSON.stringify(rr));


    const U=process.env.PL||"pwr";
    const pcOpen=async(n)=>{const c=await ctx({viewport:{width:1600,height:900}}),p=await c.newPage();p.on("pageerror",e=>ok(false,n+" の誤り "+e.message));p.on("console",m=>{if(/warning|error/.test(m.type())&&!/Failed to load/.test(m.text()))console.log("  ["+n+"]",m.text().slice(0,200))});await p.goto(BASE+"?noprofile=1");await p.evaluate(n=>{document.getElementById("tabMp").click();document.getElementById("mpNameIn").value=n;document.getElementById("mpTransSel").value="firebase"},n);return p};
    const H=await pcOpen("H");await H.click("#mpCreateGo");await until(()=>H.evaluate(()=>PPSMP.info().active),15000);const code=await H.evaluate(()=>PPSMP.info().code);
    await H.selectOption("#mpPlantSel",U);await sleep(500);
    const join=async n=>{const p=await pcOpen(n);await p.fill("#mpCodeIn",code);await p.click("#mpJoinGo");ok(await until(()=>p.evaluate(()=>PPSMP.info().active),15000),n+" が参加");return p};
    const G=await join("G"),O=await join("O");await sleep(500);
    console.log("初めの役:",JSON.stringify(await H.evaluate(()=>Object.values(PPSMP.info().players).map(x=>x.name+":"+x.role))));
    const r=await G.selectOption("#mpSlots [data-role-sel]","reactor").then(()=>"選べた",e=>e.message.split("\n")[0]);console.log("G の役を選ぶ:",r);await sleep(800);
    console.log("役:",JSON.stringify(await H.evaluate(()=>Object.values(PPSMP.info().players).map(x=>x.name+":"+x.role))));
    if(SCN==="lobby"){   // 運転を始める前: メニューの「マニュアル」で、3 人とスマホ 2 台
      const P={H,G,O},F={},ph=[await phone(),await phone()];for(const p of ph)await enter(p,code);
      for(const n in P){await P[n].evaluate(()=>document.getElementById("tabManual").click());await P[n].evaluate(()=>{const b=document.querySelector('[data-man-doc="quickstart"],[data-man-doc="quick"]');b&&b.click()});await until(async()=>{F[n]=P[n].frames().find(x=>/quickstart-/.test(x.url()));return F[n]&&await F[n].locator(".ckc").count()>50},10000)}
      for(const p of ph){await p.waitForSelector('a[href="#/quickstart"]');await p.click('a[href="#/quickstart"]');await p.waitForSelector(".li .no");await p.click(".li a:has(.ct) >> nth=0");await p.waitForSelector(".ckb")}
      const st=async n=>F[n].evaluate(()=>[...document.querySelectorAll("i.ck")].map((e,i)=>e.classList.contains("on")?i:-1).filter(i=>i>=0).join(".")),sp=p=>p.evaluate(()=>[...document.querySelectorAll('.ckb[aria-checked=true]')].map(e=>e.dataset.k).join("."));
      const all=()=>Promise.all([...Object.keys(P).map(st),...ph.map(sp)]),chk=async(w,x)=>{let v;ok(await until(async()=>{v=await all();return v.every(y=>y===x)},8000),w+" → "+v.join(" / "))};
      let k=0,x=[];for(const n in P){await F[n].locator(".ckc").nth(k).click();x.push(k++);await chk("運転前 "+n+" が付ける",x.join("."))}
      for(const p of ph){await p.click('.ckb[data-k="'+k+'"]');x.push(k++);await chk("運転前 スマホが付ける",x.join("."))}
      await H.click("#tabMp");await H.click("#mpStart");for(const n in P)await until(()=>P[n].evaluate(()=>!!(window.PPSManWin&&window.PPSMP&&PPSMP.active()&&window.PPSHooks)),25000);await sleep(3000);
      for(const n in P){await P[n].evaluate(()=>PPSManWin.open("quick"));await until(async()=>{F[n]=P[n].frames().find(y=>/quickstart-/.test(y.url()));return F[n]&&await F[n].locator(".ckc").count()>50},10000)}
      await chk("運転を始めても残る",x.join("."));await F.O.locator(".ckc").nth(k).click();x.push(k++);await chk("始めた後に見学が付ける",x.join("."));await ph[1].click('.ckb[data-k="0"]');x.shift();await chk("スマホが外す",x.join("."));
      await br.close();emu.kill();console.log(ng?ng+" 件 NG":"すべて ok");process.exit(ng?1:0)}
    await H.click("#mpStart");for(const p of[H,G,O])ok(await until(()=>p.evaluate(()=>!!(window.PPSMP&&PPSMP.active()&&window.PPSManWin&&PPSHooks)),20000),"盤へ移る "+p.url());
    await until(async()=>!!(await adm("powersim/rooms/"+code+"/state/snap/seq")),20000);await sleep(2500);
    const id={rbmk:"OP-RBMK-01",pwr:"OP-PWR-01"}[U]||"OP-"+U.toUpperCase()+"-01";
    const win=async p=>{await p.evaluate(id=>PPSManWin.openAt("quick",id),id);let f;await until(async()=>{f=p.frames().find(x=>/quickstart-/.test(x.url()));return f&&await f.locator(".ckc").count()>50},10000);return f};
    const F={H:await win(H),G:await win(G),O:await win(O)};
    const st=async n=>F[n].evaluate(()=>[...document.querySelectorAll("i.ck")].map((e,i)=>e.classList.contains("on")?i:-1).filter(i=>i>=0).join("."));
    const all=async()=>(await st("H"))+" / "+(await st("G"))+" / "+(await st("O"));
    let k=1;for(const w of["H","G","O"]){await F[w].locator(".ckc").nth(k).click();const good=await until(async()=>(await Promise.all(["H","G","O"].map(async n=>(await st(n)).split(".").includes(String(k))))).every(Boolean),5000);ok(good,w+" が "+k+" 番を付ける → H/G/O = "+await all());k++}
    const same=async(w,ks,ms=8000)=>{let v=[];const g=await until(async()=>{v=await Promise.all(["H","G","O"].map(n=>st(n).catch(()=>"?")));return v.every(x=>x===ks)},ms);ok(g,w+" → "+v.join(" / "));};
    const press=(n,k)=>F[n].locator(".ckc").nth(k).click();
    const ready=async(p,n)=>{ok(await until(()=>p.evaluate(()=>!!(window.PPSMP&&PPSMP.active()&&window.PPSManWin&&PPSHooks&&PPSMP.info().phase!=="lobby")),25000),n+" が盤に戻る");F[n]=await win(p)};
    if(SCN==="reload"){await H.reload();await ready(H,"H");await same("ホストが読み直した","1.2.3");await press("H",4);await same("読み直したホストが付ける","1.2.3.4");await press("O",5);await same("見学が付ける","1.2.3.4.5");
      await G.reload();await ready(G,"G");await O.reload();await ready(O,"O");await same("参加者が読み直した","1.2.3.4.5");await press("G",6);await press("O",7);await same("読み直した 2 人が付ける","1.2.3.4.5.6.7");}
    if(SCN==="reopen"){   // ホストがタブを閉じて、同じブラウザで開き直して入り直す
      const c=H.context();await H.close();const p=await c.newPage();await p.goto(BASE+"?noprofile=1");await p.evaluate(()=>{document.getElementById("tabMp").click();document.getElementById("mpTransSel").value="firebase"});await p.fill("#mpCodeIn",code);await p.click("#mpJoinGo");await sleep(6000);console.log("  開き直したホスト",p.url(),JSON.stringify(await p.evaluate(()=>PPSMP.info&&{h:PPSMP.info().isHost,ph:PPSMP.info().phase})));
      await sleep(3000);ok(/pwr/.test(p.url()),"盤へ戻る "+p.url());F.H=await win(p).catch(()=>null);await same("ホストがタブを開き直した","1.2.3",12000);await press("G",5);await press("O",6);await same("その後に 2 人が付ける","1.2.3.5.6",12000);}
    if(SCN==="takeover"){await H.close();await sleep(47000);const T=async(w,ks)=>{let v=[];ok(await until(async()=>{v=await Promise.all(["G","O"].map(st));return v.every(x=>x===ks)},8000),w+" → "+v.join(" / "))};console.log("  新しいホスト",await G.evaluate(()=>PPSMP.info().isHost),await O.evaluate(()=>PPSMP.info().isHost));
      await press("G",4);await T("ホストが抜けた後 G が付ける","1.2.3.4");await press("O",5);await T("O が付ける","1.2.3.4.5");}
    if(SCN==="english"){await G.evaluate(()=>{localStorage.setItem("pps-lang","en")});await G.reload();await ready(G,"G");console.log("  ",F.G.url());await press("G",4);await same("英語の人が付ける","1.2.3.4");await press("H",5);await same("日本語の人が付ける","1.2.3.4.5");}
    if(SCN==="late"){await H.evaluate(()=>0);await O.reload();await ready(O,"O");for(const n of["H","G","O"]){for(let i=0;i<6;i++)await press(n,10+i+"HGO".indexOf(n)*6)}await same("遅い通信で 3 人が続けて付ける","1.2.3."+[...Array(18).keys()].map(i=>i+10).join("."),15000);}
    if(SCN){await br.close();emu.kill();console.log(ng?ng+" 件 NG":"すべて ok");process.exit(ng?1:0)}
    const L=await join("L");ok(await until(()=>L.url().includes(U==="rbmk"?"rbmk":U),15000),"途中で参加 "+L.url());await until(()=>L.evaluate(()=>{const b=document.querySelector("#manualBtn");return b&&b.getAttribute("aria-haspopup")==="menu"&&!!window.PPSMP}),15000);console.log("  押す時につながっているか:",await L.evaluate(()=>PPSMP.active()));F.L=await win(L);
    await F.L.locator(".ckc").nth(9).click();ok(await until(async()=>(await st("H")).split(".").includes("9"),5000),"途中で参加した L が付ける → "+await all());
    ok(await until(async()=>(await st("L"))==="1.2.3.9",6000),"途中で参加した人に、前のチェックも見える: "+await st("L"));
    for(let q=0;q<7;q++)await F.O.locator(".ckc").nth(5).click();ok(await until(async()=>(await Promise.all(["H","G","O","L"].map(st))).every(x=>x==="1.2.3.5.9"),6000),"見学の人が 7 回続けて押しても、4 人とも同じ → "+await all()+" / "+await st("L"));await sleep(3500);ok((await Promise.all(["H","G","O","L"].map(st))).every(x=>x==="1.2.3.5.9"),"3.5 秒後も同じ");
    ok(await until(async()=>!Object.values(await adm("powersim/rooms/"+code+"/cursors")||{}).some(c=>/^man/.test(c.a||"")),5000),"届いた後は頼みを消す");
    let mv=true;(async()=>{let x=0;while(mv){await O.mouse.move(700+(x++%50)*4,450).catch(()=>{});await sleep(30)}})();
    await F.O.evaluate(()=>document.querySelectorAll("i.ck")[7].parentNode.click());ok(await until(async()=>(await Promise.all(["H","G","O","L"].map(st))).every(x=>x==="1.2.3.5.7.9"),5000),"マウスを動かしながら付ける → "+await all());mv=false;
    await F.G.evaluate(()=>{const c=[...document.querySelectorAll("i.ck")];for(let i=0;i<40;i++)if(!c[i].classList.contains("on"))c[i].parentNode.click()});const full=[...Array(40).keys()].join(".");ok(await until(async()=>(await Promise.all(["H","G","O","L"].map(st))).every(x=>x===full),8000),"操作する人が 40 個まとめて付ける");
    for(let q=0;q<9;q++){const cx=F.O.locator(".ckx:visible");if(!await cx.count())break;await cx.first().click();await cx.first().click();await sleep(200)}ok(await until(async()=>(await Promise.all(["H","G","O","L"].map(st))).every(x=>x===""),15000),"見学の人が「チェックを消す」→ 4 人とも空 "+await all());
    if(SHOT)await O.screenshot({path:path.join(SHOT,"obs.png")});
  } catch (e) { ok(false, "止まった " + e.stack); }
  await br.close(); emu.kill(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
