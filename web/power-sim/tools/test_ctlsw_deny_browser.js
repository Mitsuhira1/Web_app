// 回す切替スイッチ: 注意音(ピピピ)が鳴った時は回らない・鳴らない時は回る。全号機の、見えている全部のつまみを押して確かめる
// 使い方: python3 -m http.server -d web 8400 を動かしてから node tools/test_ctlsw_deny_browser.js [号機…]
"use strict";
const { chromium } = require("playwright"), B = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const U = process.argv[2] ? process.argv.slice(2) : ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"];
(async () => { const br = await chromium.launch(); let ng = 0;
  const one = async u => { const p = await br.newPage({ viewport: { width: 1600, height: 900 } }); p.on("pageerror", e => { ng++; console.log("NG", u, e.message); });
    await p.goto(B + (u === "rbmk" ? "rbmk.html" : u + "/") + "?noprofile=1&ic=rated"); await p.waitForTimeout(2500);
    const r = await p.evaluate(async () => { const w = t => new Promise(r => setTimeout(r, t)), out = { n: 0, turn: 0, deny: 0, forced: 0, bad: [] }; let d = 0; addEventListener("pps-deny", () => d++);
      const A = h => +/rotate\(([-\d.]+)/.exec(h.querySelector(".sk-h").getAttribute("transform"))[1];
      const tabs = [...document.querySelectorAll(".dcs-tab")], done = new Set();
      for (const t of tabs.length ? tabs : [null]) { if (t) { t.click(); await w(250); }
        for (const h of document.querySelectorAll(".pps-sel")) { if (done.has(h) || !h.offsetWidth) continue; done.add(h); out.n++; const k = h.querySelector(".kr"), nm = h.__names.join("/");
          let a = A(h), d0 = d; k.click(); await w(620); let b = A(h); while (b !== A(h) || (await w(90), b !== A(h))) b = A(h); if (d > d0) { out.deny++; if (a !== b) out.bad.push(nm + " 断られたのに回った"); } else { out.turn++; if (a === b && !h.querySelector('.kr[aria-label$="右へ"]')) out.bad.push(nm + " 音も無く、回らない"); }
          // 必ず断られる形: 押した時に注意音だけを鳴らして、元のボタンには届かせない
          const stop = e => { if (e.target.hasAttribute && e.target.hasAttribute("data-ctl-hidden")) { e.stopImmediatePropagation(); PPSSound.caution(); } }; window.addEventListener("click", stop, true);
          a = A(h); d0 = d; k.click(); await w(400); b = A(h); window.removeEventListener("click", stop, true); if (d > d0) { out.forced++; if (Math.abs(a - b) > 0.1) out.bad.push(nm + " まねで断ったのに回った"); } } }
      return out; });
    ng += r.bad.length; console.log((r.bad.length ? "NG " : "ok ") + u, "つまみ " + r.n + "・回った " + r.turn + "・断られて回らない " + r.deny + "・まねで断って回らない " + r.forced, r.bad.join(" | ")); await p.close(); };
  const q = U.slice(); await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) await one(q.shift()); })); await br.close(); process.exit(ng ? 1 : 0); })();
