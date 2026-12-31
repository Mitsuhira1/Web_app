/* 回すスイッチを、つかんだまま(離さずに)左右へ動かした時の手ごたえと音。制御棒・切替スイッチ・遮断器のピストル形。
 * 止まる所へ入るたびに 1 回鳴る/制御棒は端に入れている間だけ動く/真ん中へ戻すと止まる/灯が付いていない。
 * 使い方: python3 -m http.server -d web 8400 を動かしてから node tools/test_drag_sound_browser.js [号機…] */
"use strict";
const { chromium } = require(process.env.PW || "playwright"), BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const ALL = ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"], ROD = { rbmk: 1, pwr: 2, bwr: 1, bn800: 2, candu6: 3, vver1200: 3, gthtr300: 2 };
let ng = 0; const ok = (c, m) => { if (!c) ng++; console.log((c ? "ok   " : "NG   ") + m); }, sleep = t => new Promise(r => setTimeout(r, t));
(async () => {
  const br = process.env.BOOT ? await require(process.env.BOOT).launch() : await chromium.launch(), only = process.argv.slice(2);
  for (const u of ALL.filter(u => !only.length || only.includes(u))) {
    const p = await br.newPage({ viewport: { width: 1600, height: 1000 } }); p.on("pageerror", e => ok(false, u + " 誤り " + e.message));
    await p.goto(BASE + (u === "rbmk" ? "rbmk.html" : u + "/") + "?noprofile=1&ic=rated"); await sleep(3000);
    await p.evaluate(() => { window.__s = 0; window.__no = 0; addEventListener("pps-deny", () => __no++); const f = PPSSound.sw; PPSSound.sw = function () { window.__s++; return f.apply(this, arguments); };
      window.__c = []; document.querySelectorAll("button[data-ctl-hidden]").forEach(b => ["pointerdown", "pointerup", "pointercancel", "click"].forEach(t => b.addEventListener(t, () => __c.push(t[7] || "k")))); });
    ok(await p.evaluate(() => document.querySelectorAll(".pps-sel .lp").length) === 0, u + ": 制御棒のスイッチに灯が無い");
    const done = { rod: 0, sel: 0, pistol: 0 }, seen = new Set(), tabs = await p.evaluate(() => document.querySelectorAll(".dcs-tab").length);
    for (const pass of ["rod", "sel"]) for (let t = 0; t < Math.max(1, tabs); t++) {   // 群の選びなどを動かす前に、制御棒を先に
      if (tabs) { await p.evaluate(t => document.querySelectorAll(".dcs-tab")[t].click(), t); await sleep(700); }
      for (const o of await p.evaluate(() => [...document.querySelectorAll(".pps-sel,.pps-pistol")].map((h, i) => ({ i, k: h.matches(".spring") ? "rod" : h.matches(".pps-pistol") ? "pistol" : "sel", v: !!h.offsetWidth })).filter(o => o.v))) {
        if ((o.k === "rod") !== (pass === "rod") || seen.has(o.i) || (o.k !== "rod" && done[o.k] >= 1)) continue; seen.add(o.i);
        const q = f => p.evaluate(([i, f]) => { const h = document.querySelectorAll(".pps-sel,.pps-pistol")[i], g = h.querySelector(".sk-h,.pk-h"); if (f) { h.scrollIntoView({ block: "center" }); const r = (h.querySelector(".kr").getBoundingClientRect()), l = h.querySelector(".kl").getBoundingClientRect(); return { x: (l.right + r.left) / 2, y: r.top + r.height * .45, hit: h.contains(document.elementFromPoint((l.right + r.left) / 2, r.top + r.height * .45)) }; } return { a: +((g.getAttribute("transform") || "0").match(/-?[\d.]+/) || [0])[0], s: __s, c: __c.join("") }; }, [o.i, f]);
        const c = await q(true); if (!c.hit) continue; done[o.k]++; await p.evaluate(() => { __s = 0; __no = 0; __c.length = 0; });
        const log = []; await p.mouse.move(c.x + 1, c.y); await p.mouse.down(); await sleep(150); const g0 = await q();
        const go = async (d, w) => { await p.mouse.move(c.x + 1 + d, c.y, { steps: 6 }); let a = await q(); for (let k = 0; k < 12; k++) { await sleep(120); const b = await q(); if (b.a === a.a && k > 2) break; a = b; } a = await q(); log.push(a); };
        const name = `${u} ${o.k}[${o.i}]`;
        if (o.k === "sel") { await go(-260); await go(260); await go(-260); const a = log.map(x => x.a), s = log.map(x => x.s); await p.mouse.up(); ok(a[1] > a[0] && a[2] < a[1] && s[1] > s[0] && s[2] > s[1] || a[0] === a[1], `${name}: つかんだまま往復して毎回鳴る 角度 ${a} 音 ${s}`); await sleep(300); continue; }
        await go(o.k === "rod" ? 48 : 30); await go(0); await go(o.k === "rod" ? -48 : -30); await go(0); await go(o.k === "rod" ? 48 : 30); await p.mouse.up(); await sleep(700); const e = await q(), a = log.map(x => x.a), s = log.map(x => x.s);
        ok(g0.a === 0 && g0.c === "", `${name}: つかんだだけでは回らない`);
        if (o.k === "rod" && await p.evaluate(() => __no) > 0) { ok(a[0] === 0 && a[1] === 0 && a[2] < -40 && a[3] === 0 && e.a === 0, `${name}: 引抜が断られる状態。回らず注意音、挿入は回る ${a},${e.a}`); continue; }
        ok(a[0] > 40 && a[1] === 0 && a[2] < -40 && a[3] === 0 && a[4] > 40 && e.a === 0, `${name}: 右 中 左 中 右 放す = ${a},${e.a}`);
        ok([1, 2, 3, 4, 5].every((v, k) => s[k] === v) && e.s === 6, `${name}: 止まる所ごとに 1 回鳴る ${s},${e.s}  接点 ${e.c}`);
        if (o.k === "rod") {   // 少し引いて戻す(端までは入れない)
          await p.evaluate(() => { __s = 0; __c.length = 0; }); await p.mouse.move(c.x + 1, c.y); await p.mouse.down(); log.length = 0; await go(28); await go(0); await p.mouse.up(); await sleep(250); const z = await q(); ok(log[0].a > 5 && log[0].a < 20 && z.a === 0 && z.s === 1 && z.c === "", `${name}: 少し引くと ${log[0].a}°、戻すと 1 回鳴る(${z.s})、接点は入らない`);
        }
      }
    }
    if (ROD[u]) ok(done.rod === ROD[u], `${u}: 制御棒のスイッチ ${done.rod} 個(${ROD[u]} 個のはず)`);
    await p.close();
  }
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
