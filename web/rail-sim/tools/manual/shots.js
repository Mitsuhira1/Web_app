/* 取扱書に入れる画面の写真を撮る(docs/html/img/*.webp)。web/ を 8400 番で出しておく。画面を変えたら撮り直して build.js で組み直す。要る物: playwright、python3 の Pillow */
"use strict";
const { chromium } = require("playwright"), path = require("path"), cp = require("child_process"), fs = require("fs"), OUT = path.join(__dirname, "../../docs/html/img");
(async () => {
  const br = await chromium.launch(), p = await br.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.5 });
  await p.goto("http://localhost:8400/rail-sim/"); await p.waitForTimeout(300); await p.selectOption("[name=fault]", "0"); await p.click("#f button"); await p.waitForSelector("#m1 .bar", { timeout: 60000 }); await p.evaluate(() => RS.hold(true));
  await p.evaluate(() => { const w = RS.w; let s = 11; w.rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; w.run(540); [2, 3].forEach(g => ["R", "L"].forEach(d => w.setTsr(g, d, 45))); const t = w.trains.find(t => t.dir === "R" && t.i > 1 && t.i < 6 && t.trip.type === "普通"); RS.sel = t.trip.no; w.fail("tc", "下6-2T"); w.setHold(9, "R", true); w.opHold(t.trip, 12, true); w.dispatch("tc", "下6-2T"); w.run(400); RS.draw.now(); });
  const tab = async (m, n) => { await p.click(`${m} .bar button:text-is("${n}")`); await p.waitForTimeout(250); }, shot = async (sel, n) => { const f = path.join(OUT, n + ".png"); await p.locator(sel).screenshot({ path: f }); cp.execFileSync("python3", ["-c", "import sys;from PIL import Image;f=sys.argv[1];Image.open(f).convert('RGB').save(f[:-3]+'webp',quality=88,method=6)", f]); fs.unlinkSync(f); };
  const b = await p.locator("#board").boundingBox(); await p.screenshot({ path: path.join(OUT, "board.png"), clip: b }); cp.execFileSync("python3", ["-c", "import sys;from PIL import Image;f=sys.argv[1];Image.open(f).convert('RGB').save(f[:-3]+'webp',quality=88,method=6)", path.join(OUT, "board.png")]); fs.unlinkSync(path.join(OUT, "board.png"));
  await tab("#m1", "在線・進路"); await p.click('#m1 [data-i="7"]'); await shot("#m1", "yard"); await tab("#m1", "ダイヤ"); await shot("#m1", "dia"); await tab("#m1", "運転整理"); await shot("#m1", "ops"); await tab("#m1", "通告"); await shot("#m1", "call"); await tab("#m1", "設備状態"); await shot("#m1", "equip");
  // 列車のメニュー
  await tab("#m1", "運転整理"); await p.click("#m1 .list tr.on td:nth-child(3)"); await p.selectOption("#menu1 select", "7"); await p.click('#menu1 button:text-is("番線変更")'); await p.waitForTimeout(200);
  const m = await p.evaluate(() => { const a = [...document.querySelectorAll("#menu1,#menu1 .smenu")].map(e => e.getBoundingClientRect()); return { x: Math.min(...a.map(r => r.left)), y: Math.min(...a.map(r => r.top)), r: Math.max(...a.map(r => r.right)), b: Math.max(...a.map(r => r.bottom)) }; });
  await p.evaluate(() => document.querySelectorAll("#m1 .list").forEach(e => { e.style.visibility = "hidden"; })); // 後ろの表の行が端で切れて写らないように
  const f = path.join(OUT, "menu.png"); await p.screenshot({ path: f, clip: { x: m.x, y: m.y, width: m.r - m.x, height: m.b - m.y } }); cp.execFileSync("python3", ["-c", "import sys;from PIL import Image;f=sys.argv[1];Image.open(f).convert('RGB').save(f[:-3]+'webp',quality=88,method=6)", f]); fs.unlinkSync(f);
  await br.close(); console.log(fs.readdirSync(OUT).join(" "));
})();
