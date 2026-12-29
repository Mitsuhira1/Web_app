/* 今の盤の「タブ › 欄」を全部読み、places.json の候補に、今のタブの名前と欄の名前を付ける([6] = 今のタブ、[7] = 英、[8] = 今の欄、[9] = 英)。
 * 盤のタブをまとめ直した時に回す: python3 -m http.server -d web 8400 を動かしてから node tools/manual/places-now.js [--scan 書き出し先]。合わない候補は画面に出す */
"use strict";
const { chromium } = require("playwright"), fs = require("fs"), path = require("path"), F = path.join(__dirname, "places.json"), B = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const U = ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"], sq = s => String(s || "").replace(/<[^>]*>/g, "").replace(/[\s　・()（）]/g, "");
(async () => {
  const b = await chromium.launch(), S = {}, Q = U.flatMap(u => ["ja", "en"].map(l => [u, l]));
  await Promise.all([0, 1, 2].map(async () => { let q; while ((q = Q.shift())) {
    const [u, l] = q, c = await b.newContext({ viewport: { width: 1600, height: 1000 } }), p = await c.newPage(); await p.addInitScript(l => { localStorage.setItem("pps-lang", l); localStorage.setItem("pps_lang", l); }, l);
    await p.goto(B + (u === "rbmk" ? "rbmk.html" : u + "/") + "?noprofile=1&ic=rated&lang=" + l, { timeout: 60000 }); await p.waitForTimeout(2500);
    (S[u] = S[u] || {})[l] = await p.evaluate(async () => { const out = [], w = t => new Promise(r => setTimeout(r, t)), T = [...document.querySelectorAll(".dcs-tab,#tabs button")].filter((e, i, a) => a.indexOf(e) === i && e.offsetWidth);
      for (const t of T) { t.click(); await w(600); if (document.querySelector("#sysBar") && document.querySelector("#sysBar").offsetWidth) { out.push({ tab: t.textContent.trim(), sys: 1, P: [] }); continue; }
        const P = [...document.querySelectorAll(".b4p,.b4top,.panel,#tripBox,.azp")].filter(e => e.offsetWidth && !e.parentElement.closest(".b4p"));
        out.push({ tab: t.textContent.trim(), P: P.map(e => { const G = [...e.querySelectorAll("*")].filter(x => !x.children.length && x.offsetWidth && /^(\d\d|A3|AЗ)-\d\w?$/.test(x.textContent.trim())).map(x => x.textContent.trim()); const h = e.querySelector(".pttl .mp,.phead .mp,.pttl,.phead,.mp"); return { t: h ? h.textContent.trim().replace(/\s*(\d\d|A3)-\d\w?$/, "") : "", g: [...new Set(G)] }; }) }); }
      return out; }); await c.close(); } })); await b.close();
  const i = process.argv.indexOf("--scan"); if (i > 0) fs.writeFileSync(process.argv[i + 1], JSON.stringify(S, null, 1));
  const D = JSON.parse(fs.readFileSync(F, "utf8")); let bad = 0, n = 0;
  for (const u of U) { const J = S[u].ja, E = S[u].en, main = J[0].tab;
    for (const [t, l] of Object.entries(D[u])) for (const q of l) { n++; q.length = 6; if (q[0] === "系統盤") continue; const C = [];
      J.forEach((x, a) => x.P.forEach((p, k) => { const nm = sq(p.t), hit = nm && (nm === sq(q[1]) || nm === sq(q[4])) ? 4 : nm && sq(q[1]) && (nm.includes(sq(q[1])) || sq(q[1]).includes(nm)) ? 3 : 0, tg = p.g.includes(t) ? 2 : 0; if (hit || tg) C.push([hit + tg * 2 + ((x.tab === main) === (q[0] === main) ? 3 : 0) + (sq(x.tab).includes(sq(q[0]).slice(0, 3)) ? 1 : 0), a, k]); }));
      C.sort((a, b) => b[0] - a[0]); if (!C.length) { bad++; console.log("今の盤に無い", u, t, q[0] + "›" + q[1], q[4]); continue; }
      const [, a, k] = C[0], e = E[a] && E[a].P[k]; q[6] = J[a].tab; q[7] = E[a] ? E[a].tab : q[2]; const cl = x => String(x || "").split(/\n|■|\s*\d\d-\d\d/)[0].trim(), nj = cl(J[a].P[k].t), ne = cl(e && e.t);
      const keep = !nj || sq(nj).includes(sq(q[1])) && q[1] || q[1] === "修理・交換"; q[8] = keep ? q[1] : nj; q[9] = keep ? q[3] : ne || q[3]; } }
  // 表に無い番号は、今の盤の欄をそのまま足す
  for (const u of U) S[u].ja.forEach((x, a) => x.P.forEach((p, k) => p.g.forEach(t => { if (D[u][t]) return; const e = S[u].en[a], ep = e.P[k].t; D[u][t] = [[x.tab, p.t, e.tab, ep, p.t, ep, x.tab, e.tab, p.t, ep]]; n++; })));
  fs.writeFileSync(F, "{\n" + U.map(u => ` "${u}": {\n` + Object.entries(D[u]).map(([t, l]) => `  "${t}": ` + JSON.stringify(l)).join(",\n") + "\n }").join(",\n") + "\n}\n"); console.log(n + " 件、無い " + bad);
})();
