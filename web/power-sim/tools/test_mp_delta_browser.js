/* マルチプレイの差分配信とカーソルの試験(ブラウザ 2 枚・ローカルの通信)
 *   python3 -m http.server -d web 8400 を動かしてから: node tools/test_mp_delta_browser.js [rbmk pwr …]
 * - ホストは差分だけを送り、ゲストの正誤チェックが合う
 * - サーバーの状態がホストの覚えと食い違うと、ゲストが気づき、全量の送り直しで直る
 * - 画面の大きさが違っても、ゲストのカーソルはホストが指した部品の同じ所に出る */
"use strict";
const { chromium } = require("playwright");
const BASE = "http://localhost:8400/power-sim/";
const PAGES = { rbmk: "rbmk.html", pwr: "pwr/index.html", bwr: "bwr/index.html", steam: "steam/index.html", gtcc: "gtcc/index.html", hydro: "hydro/index.html" };
const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PAGES);
let fails = 0;
function ok(c, m) { console.log((c ? "ok " : "NG ") + m); if (!c) fails++; }
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  for (const plant of want) {
    const ctx = await browser.newContext();
    const host = await ctx.newPage(); await host.setViewportSize({ width: 1920, height: 1080 });
    const errs = []; host.on("pageerror", e => errs.push("host: " + e.message));
    await host.goto(BASE + PAGES[plant] + "?mp=create&trans=local&auto=1&noprofile=1");
    await wait(2500);
    const code = await host.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("pps-mp-dir-v1") || "{}"))[0]);
    const guest = await ctx.newPage(); await guest.setViewportSize({ width: 1280, height: 1024 });
    guest.on("pageerror", e => errs.push("guest: " + e.message));
    await guest.goto(BASE + PAGES[plant] + "?mp=join&trans=local&auto=1&noprofile=1&code=" + code);
    await wait(2500);
    /* ゲストを操作できる立場に(観戦者は送り直しを頼めない) */
    await guest.evaluate(() => { const s = document.querySelector("[data-role-sel]"); if (s) { const vs = [...s.options].map(x => x.value); const o = vs.find(v => v !== "observer" && v !== "instructor" && v !== "chief") || s.value; s.value = o; s.dispatchEvent(new Event("change", { bubbles: true })); } });
    await wait(600);
    await host.click("#mpStart");
    await wait(7000);
    const h0 = await host.evaluate(() => JSON.parse(JSON.stringify(PPSMPNet().stat)));
    await wait(3000);   // 落ち着いた後の 3 秒の 1 回あたり
    const hs = await host.evaluate(() => PPSMPNet());
    const gs = await guest.evaluate(() => PPSMPNet());
    const avgSteady = (hs.stat.bytes - h0.bytes) / Math.max(1, hs.stat.sent - h0.sent);
    const full = await host.evaluate(() => JSON.stringify(PPSDelta.toWire(PPSHooks.getSnapshot())).length);
    const avg = hs.stat.bytes / Math.max(1, hs.stat.sent);
    console.log(`  [${plant}] 送った回数 ${hs.stat.sent}(全量 ${hs.stat.full})・1 回の平均 ${avg.toFixed(0)} 字・全量は ${full} 字・落ち着いた後 ${avgSteady.toFixed(0)} 字・ゲストの立場 ${gs.role}・チェック ${gs.stat.checks}`);
    ok(gs.stat.checks >= 1 && gs.stat.mismatch === 0, `[${plant}] ゲストの正誤チェックが合う (${gs.stat.checks} 回・違い ${gs.stat.mismatch})`);
    ok(avgSteady < full * 0.5,   /* 1号機は運転中、核計装の雑音などで物理の値の多くが毎回変わるので 4 割ほど。2・3・8〜10号機は 1〜2 割 */
       `[${plant}] 差分は全量より小さい (落ち着いた後の平均 ${avgSteady.toFixed(0)} / 全量 ${full} 字)`);
    ok(gs.lastSeq >= hs.seq - 3, `[${plant}] ゲストが最新を受け取っている (ゲスト ${gs.lastSeq} / ホスト ${hs.seq})`);
    /* 書き込みが失われた時 */
    await host.evaluate(() => PPSMPNet.corrupt());
    await wait(7000);
    const hs2 = await host.evaluate(() => PPSMPNet());
    const gs2 = await guest.evaluate(() => PPSMPNet());
    ok(gs2.stat.mismatch >= 1 && hs2.stat.resync >= 1, `[${plant}] サーバーの状態がホストの覚えと食い違うと、ゲストが気づいて送り直しを頼む (違い ${gs2.stat.mismatch}・送り直し ${hs2.stat.resync})`);
    await wait(5500);
    const gs3 = await guest.evaluate(() => PPSMPNet());
    ok(gs3.stat.checks > gs2.stat.checks && gs3.stat.mismatch === gs2.stat.mismatch, `[${plant}] 送り直しの後は合う (チェック ${gs2.stat.checks}→${gs3.stat.checks}・違い ${gs3.stat.mismatch})`);
    /* カーソル: ホストが盤の部品を指す → ゲストの画面で同じ部品の同じ所 */
    const pick = await host.evaluate(() => {
      const app = document.querySelector("#simStage > #app, #simStage > #panel, #simStage > #board") || document.querySelector("#app");
      const cands = [...app.querySelectorAll(".dig, button, .dial, canvas, .bar")].filter(e => { const r = e.getBoundingClientRect(); if (!(r.width > 20 && r.height > 12 && r.top > 120 && r.bottom < innerHeight - 20)) return false; const t = document.elementFromPoint(r.left + r.width * 0.3, r.top + r.height * 0.6); return t && e.contains(t); });
      const e = cands[Math.floor(cands.length / 2)]; const r = e.getBoundingClientRect();
      e.setAttribute("data-t-pick", "1");
      return { x: r.left + r.width * 0.3, y: r.top + r.height * 0.6 };
    });
    await host.mouse.move(pick.x - 5, pick.y - 5); await host.mouse.move(pick.x, pick.y, { steps: 3 });
    await wait(900);
    const cur = await guest.evaluate(() => {
      const c = document.querySelector("#mpCursors .mp-cur"); if (!c) return null;
      const layer = document.querySelector("#mpCursors"), lr = layer.getBoundingClientRect(), sc = lr.width / layer.offsetWidth;
      const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(c.style.transform); if (!m) return null;
      return { x: lr.left + (+m[1]) * sc, y: lr.top + (+m[2]) * sc, vw: c.querySelector(".vw").textContent };
    });
    const target = await host.evaluate(() => { const e = document.querySelector("[data-t-pick]"); const segs = []; let x = e; while (x && !x.id) { segs.unshift([...x.parentElement.children].indexOf(x) + "." + x.tagName.toLowerCase()); x = x.parentElement; } return x.id + (segs.length ? "|" + segs.join("|") : ""); });
    const where = cur && await guest.evaluate(([a, p]) => {
      const parts = a.split("|"); let e = document.getElementById(parts[0]);
      for (const s of parts.slice(1)) { const [i] = s.split("."); e = e && e.children[+i]; }
      if (!e) return null; const r = e.getBoundingClientRect();
      return { fx: (p.x - r.left) / r.width, fy: (p.y - r.top) / r.height };
    }, [target, cur]);
    ok(!!where && Math.abs(where.fx - 0.3) < 0.08 && Math.abs(where.fy - 0.6) < 0.15, `[${plant}] 画面の大きさが違っても、ゲストのカーソルは同じ部品の同じ所 (${where ? where.fx.toFixed(2) + "," + where.fy.toFixed(2) : "なし"} / 0.30,0.60)`);
    /* ゲストが盤を拡大・移動しても、カーソルは同じ部品の同じ所(2026-12-12 盤の拡大・縮小を足した) */
    if (where) {
      await guest.evaluate(([a]) => {
        const parts = a.split("|"); let e = document.getElementById(parts[0]);
        for (const s of parts.slice(1)) { const [i] = s.split("."); e = e && e.children[+i]; }
        const r = e.getBoundingClientRect(); PPSViewport.zoomAt(r.left + r.width / 2, r.top + r.height / 2, 2.5); PPSViewport.panBy(-40, 25);
      }, [target]);
      await host.mouse.move(pick.x + 1, pick.y); await host.mouse.move(pick.x, pick.y);
      await wait(900);
      const cur2 = await guest.evaluate(() => {
        const c = document.querySelector("#mpCursors .mp-cur"); if (!c) return null;
        const layer = document.querySelector("#mpCursors"), lr = layer.getBoundingClientRect(), sc = lr.width / layer.offsetWidth;
        const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(c.style.transform); if (!m) return null;
        return { x: lr.left + (+m[1]) * sc, y: lr.top + (+m[2]) * sc, w: c.getBoundingClientRect().width };
      });
      const where2 = cur2 && await guest.evaluate(([a, p]) => {
        const parts = a.split("|"); let e = document.getElementById(parts[0]);
        for (const s of parts.slice(1)) { const [i] = s.split("."); e = e && e.children[+i]; }
        const r = e.getBoundingClientRect(); return { fx: (p.x - r.left) / r.width, fy: (p.y - r.top) / r.height };
      }, [target, cur2]);
      ok(!!where2 && Math.abs(where2.fx - 0.3) < 0.08 && Math.abs(where2.fy - 0.6) < 0.15, `[${plant}] ゲストが盤を 2.5 倍に拡大・移動しても、カーソルは同じ部品の同じ所 (${where2 ? where2.fx.toFixed(2) + "," + where2.fy.toFixed(2) : "なし"})`);
      await guest.evaluate(() => PPSViewport.resetZoom());
    }
    ok(errs.length === 0, `[${plant}] ページの例外なし ${errs.slice(0, 2).join(" / ")}`);
    await ctx.close();
  }
  await browser.close();
  console.log(fails ? `${fails} 件 NG` : "すべて ok");
  process.exit(fails ? 1 : 0);
})();
