/* 灯・押ボタン・警報窓・銘板の字が、面の真ん中にあるか(2026-12-28 ユーザーの指摘「中心からずれてる」)。
 * 字のある絵と、字だけ消した絵の差で、実際に見える字の範囲(墨)を測る。文字の箱でなく墨で見る(書体の上下の余白・全角の余白のずれも分かる)。
 *   python3 -m http.server -d web 8400 を動かしてから: node tools/test_ink_center.js [号機…]   LANG_=en|ru  TOL=1.8(許す px。測りの刻みは 0.25)。「ト」で始まる行は、字そのものの左の空きの分だけ右に見えるので横は見ない */
"use strict";
const { chromium } = require("playwright"), cp = require("child_process"), fs = require("fs"), os = require("os"), path = require("path"), B = process.env.BASE_URL || "http://127.0.0.1:8400/power-sim/";
const U = process.argv.slice(2).length ? process.argv.slice(2) : ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"], TOL = +(process.env.TOL || 1.8), LG = process.env.LANG_ || "ja";
const T = "#tabs button,.tabs button,[data-view],[data-tab]", SEL = ".ind.sq,.pps-cells button,.atile,.annun>*,#alarms>*,#annunGrid>*,#almGrid>*,.ann>*,.aw";
const PY = `
import sys,json,numpy as np
from PIL import Image
for ln in sys.stdin:
    j=json.loads(ln);a=np.asarray(Image.open(j['a']).convert('RGB')).astype(int);b=np.asarray(Image.open(j['b']).convert('RGB')).astype(int);k=j['k'];o=[]
    d=np.abs(a-b).max(2)>40
    for r in j['r']:
        x,y,w,h=[int(round(v*k)) for v in r[:4]];s=d[max(0,y):y+h,max(0,x):x+w]
        if s.sum()<30: continue
        ys=np.where(s.any(1))[0];xs=np.where(s.any(0))[0];o.append([r[4],round((xs[0]+xs[-1]+1-w)/2/k,2),round((ys[0]+ys[-1]+1-h)/2/k,2),r[2],r[3]])
    print(json.dumps(o));sys.stdout.flush()
`;
let ng = 0;
(async () => {
  const br = await chromium.launch(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "ink-")), Q = U.slice();
  await Promise.all([0, 1, 2, 3].map(async () => { let u; while ((u = Q.shift())) {
    const p = await br.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2 }); await p.addInitScript(l => { try { localStorage.setItem("pps-lang", l); } catch (e) {} }, LG);
    await p.goto(B + (u === "rbmk" ? "rbmk.html" : u + "/") + "?noprofile=1&ic=rated", { timeout: 90000 }); await p.waitForTimeout(1800); const jobs = [], names = [];
    const n = await p.evaluate(T => [...document.querySelectorAll(T)].filter(x => x.getClientRects().length && x.tagName === "BUTTON").length, T);
    for (let i = 0; i < Math.max(1, n); i++) {
      const nm = await p.evaluate(([T, i]) => { const t = [...document.querySelectorAll(T)].filter(x => x.getClientRects().length && x.tagName === "BUTTON")[i]; if (t) t.click(); return t ? t.textContent.trim() : "主操作盤"; }, [T, i]); await p.waitForTimeout(500);
      const r = await p.evaluate(S => [...document.querySelectorAll(S)].filter(e => e.getClientRects().length && e.textContent.trim() && !e.querySelector("button,svg")).map(e => { const q = e.getBoundingClientRect(); return [q.x, q.y, q.width, q.height, e.textContent.replace(/\\s+/g, " ").trim().slice(0, 24)]; }).filter(q => q[0] >= 0 && q[1] >= 0 && q[1] + q[3] < 1000 && q[2] > 12 && q[3] > 12), SEL);
      const a = path.join(dir, u + i + "a.png"), b = path.join(dir, u + i + "b.png");
      const st = await p.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important}" }); await p.screenshot({ path: a });
      const st2 = await p.addStyleTag({ content: SEL.split(",").map(s => s + "," + s + " *").join(",") + "{color:transparent!important;-webkit-text-fill-color:transparent!important;text-shadow:none!important}" }); await p.screenshot({ path: b });
      await st2.evaluate(e => e.remove()); await st.evaluate(e => e.remove()); jobs.push(JSON.stringify({ a, b, k: 2 * 1, r })); names.push(nm);
    }
    await p.close(); const out = cp.execFileSync("python3", ["-c", PY], { input: jobs.join("\n") + "\n", maxBuffer: 1e8 }).toString().trim().split("\n").map(x => JSON.parse(x)), bad = new Map(); let c = 0;
    out.forEach((o, i) => o.forEach(q => { c++; if ((!/^ト|\sト/.test(q[0]) && Math.abs(q[1]) > TOL) || (!q[0].includes("/") && Math.abs(q[2]) > TOL)) { const k = q[0] + " 横" + q[1] + " 縦" + q[2]; bad.set(k, names[i] + ": 「" + q[0] + "」 横 " + q[1] + " 縦 " + q[2] + "(面 " + Math.round(q[3]) + "×" + Math.round(q[4]) + ")"); } }));
    console.log((bad.size ? "NG   " : "ok   ") + u + " 測った字 " + c + "、ずれ " + bad.size); [...bad.values()].slice(0, +(process.env.MAX || 12)).forEach(x => console.log("       " + x)); ng += bad.size;
  } })); await br.close(); fs.rmSync(dir, { recursive: true, force: true }); console.log(ng ? ng + " 件 NG" : "すべて ok"); process.exit(ng ? 1 : 0);
})();
