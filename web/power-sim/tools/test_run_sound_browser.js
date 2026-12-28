#!/usr/bin/env node
/* 電動機の運転音(全 10 号機): 「起動」を押すと、始動音の後ろに運転音が立ち上がって鳴り続け、「停止」で消える。2026-12-28 ユーザーの指摘「起動音のみで、その後の音が再生されない」
 *   python3 -m http.server -d web 8400 を動かしてから node tools/test_run_sound_browser.js [号機…] */
"use strict";
const { chromium } = require("playwright"), BASE = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/", U = ["rbmk", "pwr", "bwr", "steam", "gtcc", "hydro", "bn800", "candu6", "vver1200", "gthtr300"], only = process.argv.slice(2);
let ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; };
(async () => {
  const br = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
  await Promise.all(U.filter(u => !only.length || only.includes(u)).map(async u => {
    const p = await br.newPage({ viewport: { width: 1600, height: 1000 } }); p.on("pageerror", e => ok(false, u + " 誤り " + e.message));
    await p.goto(BASE + (u === "rbmk" ? "rbmk.html" : u + "/") + "?noprofile=1&sndlog=1&ic=cold"); await p.waitForTimeout(2600); await p.mouse.click(3, 3); await p.waitForTimeout(900);
    const r = await p.evaluate(async u => {
      const w = t => new Promise(r => setTimeout(r, t)), D = [...(PPDrive.DEV[u] || []), ...(document.querySelector("[data-bact]") && /bn800|candu6|vver1200|gthtr300/.test(u) ? PPDrive.DEV.m710 : [])], at = u === "rbmk" ? "data-act" : "data-bact";
      const runs = () => Object.keys(PPSSound.__loops()).filter(k => k.startsWith("run:")), lit = b => /(^| )(on|sel|mv|blink)( |$)/.test(b.className);
      const valve = new Set(D.filter(d => d.kind === "v" || (d.kind === "r" && !d.rot)).flatMap(d => d.act ? [d.act[0]] : [])), mot = new Set(D.filter(d => d.kind === "m" || d.kind === "s" || d.rot).flatMap(d => [d.act && d.act[0], d.ids && d.ids[0]]).filter(Boolean));
      const key = b => b.getAttribute(at) || b.id, one = k => { const d = D.find(d => (d.act && d.act[0] === k) || (d.ids && d.ids[0] === k)); return d ? d.k : k; }, B = [...document.querySelectorAll("button")].filter(b => key(b) && !valve.has(key(b)) && !/^(edg|dsl|dg|eccs-start-d$|btnStart$|rcic-start$|mode-startup$)/.test(key(b)) && (mot.has(key(b)) || mot.has(b.id) || /^起動$/.test(b.textContent.trim())));
      const out = { init: runs().length, ok: [], ng: [], no: [], stop: [], seen: {} };
      const start0 = __sndLog.filter(e => e.name === "fan_start").length; out.start0 = start0;
      for (const b of B) {
        const k = key(b), id = one(k); if (id === 'pcfs' || /^pcf[2-4]/.test(id)) continue;   // 7号機の送風機は順番待ち(test_fan_seq_browser.js)
        if (out.seen[id] || lit(b)) continue; out.seen[id] = 1; await w(350);
        const was = runs(), n0 = __sndLog.filter(e => e.ev === "one" && /fan_start|machine_start|fan_to_high/.test(e.name) && e.t < performance.now() - 400).length; z0 = __sndLog.filter(e => e.ev === 'one' && e.name === 'fan_stop').length; b.click(); let nw = [];
        for (let i = 0; i < 40 && !nw.length; i++) { await w(100); nw = runs().filter(x => !was.includes(x) || (x.endsWith(id) && lit(b))); if (i === 9 && !lit(b)) break; }
        if (nw.length) { const st = __sndLog.filter(e => e.ev === "one" && /fan_start|machine_start|fan_to_high/.test(e.name)).length > n0; { const s1 = st || __sndLog.filter(e => e.ev === 'one' && e.name === 'fan_stop').length > z0 || (await w(150), __sndLog.filter(e => e.ev === 'one' && /fan_start|machine_start|fan_to_high/.test(e.name)).length > n0); out.ok.push([k, nw.join(), s1, b]); } } else (lit(b) ? out.ng : out.no).push(k);
      }
      await w(4500); const L = runs(); out.gone = out.ok.filter(x => !L.includes(x[1].split(",")[0]) && lit(x[3])).map(x => x[0]); out.ok = out.ok.map(x => x.slice(0, 3)); out.left = L.length;
      return out;
    }, u);
    console.log(u, "冷態で鳴っている", r.init, "起動できた", r.ok.length, "断られた", r.no.length, r.no.join(" "));
    ok(!r.start0, u + " 始めた時に始動音は鳴らない"); ok(r.ok.length >= (u === "gthtr300" ? 1 : 3) && !r.ng.length, u + " 起動した機器の運転音が鳴る " + r.ng.join(" ")); ok(!r.gone.length, u + " 鳴り続ける " + r.gone.join(" "));
    ok(!r.ok.filter(x => !x[2]).length, u + " 始動音も鳴る " + r.ok.filter(x => !x[2]).map(x => x[0]).join(" "));
    await p.close();
  }));
  await br.close(); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
