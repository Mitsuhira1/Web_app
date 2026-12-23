/* マルチプレイのルームの試験(ブラウザ・ローカルの通信)。2026-12-12〜 ルームはメニューに戻っても続く・号機を替えられる・ホストの引き継ぎ
 *   python3 -m http.server -d web 8400 を動かしてから: node tools/test_mp_room_browser.js
 * - メニューでルームを作成・参加すると、メニューのマルチプレイのタブにルームの中身が出る
 * - ホストが対象号機を替えて「運転開始」→ 全員がその号機の画面へ移り、ゲストに盤の値が届く
 * - ゲストがメニューへ戻ってもルームに残り、「盤へ」で戻れる
 * - ホストが運転中に「メニュー」→「ホストを渡してメニューへ」で、号機の画面にいる人がホストになり、運転が続く(模擬時刻が戻らない)
 * - 「全員でロビーに戻る」で全員がメニューのロビーへ。号機を替えて開始できる
 * - ホストの画面が閉じると、決まった時間の後で残っている人がホストになり、1号機は書いておいた状態から続く
 * - ホストは人を外せる。外された人はルームから出る */
"use strict";
const { chromium } = require("playwright");
const BASE = "http://localhost:8400/power-sim/";
let fails = 0;
function ok(c, m) { console.log((c ? "ok " : "NG ") + m); if (!c) fails++; }
const wait = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms, step) { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return true; } catch (e) {} await wait(step || 250); } return false; }

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  await ctx.addInitScript(() => { window.PPS_MP_TAKEOVER_MS = 4000; });
  const errs = [];
  const open = async (name, url) => { const p = await ctx.newPage(); p.on("pageerror", e => errs.push(name + ": " + e.message + " @ " + String(e.stack||"").split("\n").slice(1,3).join(" | "))); await p.goto(BASE + url); await wait(1500); return p; };
  const store = (p, c) => p.evaluate(c => { try { return JSON.parse(localStorage.getItem("pps-mp-store-" + c) || "null"); } catch (e) { return null; } }, c);
  const info = p => p.evaluate(() => window.PPSMP ? PPSMP.info() : null);
  const path = p => new URL(p.url()).pathname.replace("/power-sim/", "");

  /* 1. メニューでルームを作成(ローカル) */
  const A = await open("A", "?noprofile=1");
  await A.evaluate(() => { document.getElementById("tabMp").click(); document.getElementById("mpNameIn").value = "ホストA"; document.getElementById("mpTransSel").value = "local"; });
  await A.click("#mpCreateGo");
  ok(await until(async () => (await info(A)).active, 4000), "メニューでルームを作成できる");
  const code = (await info(A)).code;
  await wait(500);
  ok(await A.isVisible("#mpRoomBox #mpLobbyCode") && (await A.textContent("#mpLobbyCode")) === code && !(await A.isVisible("#mpCreateGo")), `メニューのタブにルームの中身が出て、作成・参加の欄は隠れる (コード ${code})`);
  ok((await A.textContent("#mpStart")).trim() === "運転開始", "ホストには「運転開始」");

  /* 2. 別のタブ(メニュー)から参加 */
  const B = await open("B", "?noprofile=1");
  await B.evaluate(() => { document.getElementById("tabMp").click(); document.getElementById("mpNameIn").value = "ゲストB"; document.getElementById("mpTransSel").value = "local"; });
  await B.fill("#mpCodeIn", code); await B.click("#mpJoinGo");
  ok(await until(async () => (await info(B)).active && Object.keys((await info(A)).players).length === 2, 6000), "メニューでルームに参加でき、ホストの一覧にも出る");
  ok(await B.isHidden("#mpPlantSel") && (await B.textContent("#mpPlantTxt")).includes("1号機"), "ゲストには対象号機が表示だけ(替えられない)");
  // ゲストの立場を運転員に
  await B.selectOption("#mpSlots [data-role-sel]", "reactor").catch(() => {});

  /* 3. ホストが対象号機を 2号機に替えて開始 → 全員が 2号機の画面へ */
  await A.selectOption("#mpPlantSel", "pwr");
  ok(await until(async () => (await info(B)).plant === "pwr", 4000), "ホストが替えた対象号機がゲストに届く (2号機)");
  // メニューが先読みしている号機の枠(js/play-host.js)が、同じ人としてルームに入り直さない(入ると、開始の時に古い「ロビー」で部屋を上書きした。2026-12-23)
  const held = () => A.evaluate(() => { const f = document.querySelector("#playHost iframe"), w = f && f.contentWindow; return w && /\/pwr\//.test(w.location.href) && w.PPSMP ? w.PPSMP.info().active : null; });
  await A.evaluate(() => PPSPlayHost.preload("pwr/?ic=rated"));   // 部屋を作る直前に始まった先読みと同じ形
  ok(await until(async () => (await held()) !== null, 10000), "部屋がある時に号機の画面を先読みする");
  await wait(1500);
  ok(await held() === false, "先読みの枠はルームに入らない");
  await A.click("#mpStart");
  ok(await until(() => path(A) === "pwr/" && path(B) === "pwr/", 10000), "「運転開始」で全員が対象号機の画面へ移る");
  await wait(3000);
  ok(await until(async () => (await info(A)).isHost && (await A.evaluate(() => PPSMPNet().seq)) > 5, 6000), "2号機の画面でもホストのまま、盤の値を送っている");
  ok(await until(async () => (await B.evaluate(() => PPSMPNet().lastSeq)) > 0, 6000), "ゲストに盤の値が届く");

  /* 4. ゲストがメニューへ → ルームに残る → 盤へ */
  await B.click("#menuBtn");
  ok(await until(() => path(B) === "" || path(B) === "index.html", 6000), "ゲストはメニューへ戻れる");
  ok(await until(async () => { const i = await info(B); return i && i.active && i.phase === "playing"; }, 8000), "メニューに戻ってもルームに残っている (運転中)");
  ok(await until(() => B.isVisible("#mpGoBoard"), 4000), "メニューに「盤へ」が出る");
  await B.click("#mpGoBoard");
  ok(await until(() => path(B) === "pwr/", 6000), "「盤へ」で号機の画面へ戻る");
  ok(await until(async () => (await B.evaluate(() => PPSMPNet().lastSeq)) > 0, 8000), "戻った後も盤の値が届く");

  /* 5. ホストが運転中にメニュー → ホストを渡してメニューへ */
  const t0 = await A.evaluate(() => PPSHooks.getSnapshot().state.t);
  await A.click("#menuBtn");
  ok(await A.isVisible("#mpAway"), "ホストが運転中に「メニュー」を押すと、離れ方を選ぶ窓が出る");
  ok(!(await A.isDisabled("#mpAwayPass")), "号機の画面にいる人がいるので、ホストを渡せる");
  await A.click("#mpAwayPass");
  ok(await until(async () => { const i = await info(B); return i && i.isHost; }, 8000), "号機の画面にいた人がホストになる");
  ok(await until(() => path(A) === "" || path(A) === "index.html", 6000), "前のホストはメニューへ");
  await wait(2500);
  const t1 = await B.evaluate(() => PPSHooks.getSnapshot().state.t);
  ok(t1 >= t0, `ホストが替わっても運転は続く (模擬時刻 ${t0.toFixed(1)} → ${t1.toFixed(1)})`);
  ok(await until(async () => { const i = await info(A); return i && i.active && !i.isHost; }, 6000), "前のホストはメニューでゲストとしてルームに残る");

  /* 6. 新しいホストが「全員でロビーに戻る」→ 全員メニュー。号機を 1号機に替えて開始 */
  await B.click("#menuBtn");
  await B.click("#mpAwayLobby");
  ok(await until(() => path(B) === "" || path(B) === "index.html", 8000), "「全員でロビーに戻る」でホストもメニューへ");
  ok(await until(async () => { const i = await info(B); return i && i.active && i.phase === "lobby"; }, 8000), "ロビーに戻っている");
  ok(await until(async () => { const s = await store(B, code); return s && s.state && s.state.phase === "lobby" && !("save" in s.state) && !("snap" in s.state); }, 6000), "ロビーに戻ると、運転の状態(save・snap)は部屋から消える");
  ok(await until(() => B.isVisible("#mpPlantSel"), 4000), "新しいホストは対象号機を替えられる");
  await B.selectOption("#mpPlantSel", "rbmk");
  await wait(500);
  await B.click("#mpStart");
  ok(await until(() => path(A) === "rbmk.html" && path(B) === "rbmk.html", 10000), "号機を替えて開始すると、全員が 1号機の画面へ");
  await wait(7000);   // ホストが状態を書く(5 秒ごと)
  const tb = await B.evaluate(() => PPSHooks.getSnapshot().state.t);

  /* 後片付け: 操作の記録は画面に出す 60 件 + 20 件を超えたら古い方を消す。運転の保存は小数を丸めて小さく */
  await B.evaluate(() => { for (let i = 0; i < 100; i++) window.PPSOpLog({ kind: "scale", value: i }); });
  ok(await until(async () => { const s = await store(B, code); return s && s.oplog && Object.keys(s.oplog).length <= 80; }, 6000), "操作の記録は古い方から消える (" + Object.keys(((await store(B, code)) || {}).oplog || {}).length + " 件)");
  const sv = ((await store(B, code)) || {}).state || {};
  const raw = await B.evaluate(() => JSON.stringify(PPSHooks.saveState()).length);
  ok(sv.save && sv.save.length < raw * 0.85, "1号機の運転の保存は小数を丸めて小さく (" + raw + " → " + (sv.save || "").length + " 字)");

  /* 7. ホストの画面を閉じる → 残った人がホストになり、書いておいた状態から続く */
  await B.close();
  ok(await until(async () => (await info(A)).isHost, 15000), "ホストの画面が閉じると、残った人がホストになる");
  await wait(1500);
  const ta = await A.evaluate(() => PPSHooks.getSnapshot().state.t);
  ok(ta >= tb - 6, `1号機は書いておいた状態から続く (閉じる前 ${tb.toFixed(1)} → 引き継いだ後 ${ta.toFixed(1)})`);
  ok(await A.evaluate(() => !PPSHooks.isGuest()), "新しいホストの盤は自分で計算している");

  /* 8. 人を外す */
  const C = await open("C", "?noprofile=1");
  await C.evaluate(() => { document.getElementById("tabMp").click(); document.getElementById("mpNameIn").value = "ゲストC"; document.getElementById("mpTransSel").value = "local"; });
  await C.fill("#mpCodeIn", code); await C.click("#mpJoinGo");
  ok(await until(async () => { const i = await info(C); return i && i.active; }, 8000), "運転中のルームにメニューから参加できる");
  ok(await until(() => path(C) === "rbmk.html", 8000), "運転中のルームに入ると、運転の号機の画面へ移る");
  const cuid = await until(async () => { const i = await info(C); return i && i.active; }, 8000) && (await info(C)).uid;
  await A.evaluate(u => document.getElementById("mpDrawer").classList.add("act"), null);
  await until(() => A.isVisible(`#mpMembers [data-kick="${cuid}"]`), 6000);
  await A.click(`#mpMembers [data-kick="${cuid}"]`);
  ok(await until(async () => { const i = await info(C); return i && !i.active; }, 8000), "ホストが外した人はルームから出る");
  ok(await C.isVisible("#mpEnded"), "外された人には知らせが出る");

  /* 9. ローカルの部屋: ホストがいなくなって 10 分たった部屋の中身は、メニューを開くと localStorage から消える */
  const D = await open("D", "?noprofile=1");
  await D.evaluate(() => { const d = JSON.parse(localStorage.getItem("pps-mp-dir-v1") || "{}"); d["0001"] = { hostUid: "x", updatedAt: Date.now() - 11 * 60000 }; localStorage.setItem("pps-mp-dir-v1", JSON.stringify(d)); localStorage.setItem("pps-mp-store-0001", "{}"); localStorage.setItem("pps-mp-store-0002", "{}"); });
  await D.reload(); await wait(1500);
  ok(await D.evaluate(() => localStorage.getItem("pps-mp-store-0001") === null && localStorage.getItem("pps-mp-store-0002") === null && !JSON.parse(localStorage.getItem("pps-mp-dir-v1") || "{}")["0001"]), "使われなくなったローカルの部屋の中身は消える");
  ok(await D.evaluate(c => localStorage.getItem("pps-mp-store-" + c) !== null, code), "使っている部屋の中身は残る");

  ok(errs.length === 0, "ページの例外なし " + errs.slice(0, 3).join(" / "));
  await browser.close();
  console.log(fails ? `${fails} 件 NG` : "すべて ok");
  process.exit(fails ? 1 : 0);
})();
