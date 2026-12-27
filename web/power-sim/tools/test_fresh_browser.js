// js/fresh.js: ブラウザに古い版の部品が残っている時、開いただけで新しい版に入れ替わり、読み直しは 1 回で終わるか
// 使い方: node tools/test_fresh_browser.js(公開ページと同じ max-age=600 のサーバーを自分で立てる)
"use strict";
const http = require("http"), fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const R = path.join(__dirname, "../.."), T = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json" };
let old = true, docs = 0, ng = 0; const ok = (c, m) => { console.log((c ? "ok   " : "NG   ") + m); if (!c) ng++; };
const srv = http.createServer((q, s) => {
  let f = path.join(R, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html";
  if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  let b = fs.readFileSync(f), tag = '"' + b.length + '"'; if (/\/pwr\/$/.test(q.url.split("?")[0]) && !/^\/$/.test(q.url)) docs++;
  if (old && /js\/multiplayer\.js/.test(q.url)) { b = Buffer.concat([b, Buffer.from("\nwindow.__OLD=1;")]); tag = '"old"'; }
  if (q.headers["if-none-match"] === tag) { s.writeHead(304, { etag: tag, "cache-control": "max-age=600" }); return s.end(); }
  s.writeHead(200, { "content-type": T[path.extname(f)] || "application/octet-stream", etag: tag, "cache-control": "max-age=600" }); s.end(b);
}).listen(0, async () => {
  const U = "http://127.0.0.1:" + srv.address().port + "/power-sim/pwr/?noprofile=1", br = await chromium.launch(), c = await br.newContext();
  let p = await c.newPage(); await p.goto(U); ok(await p.evaluate(() => window.__OLD === 1), "はじめは古い版"); await p.waitForTimeout(3000); ok(docs === 1, "公開元と同じ間は読み直さない " + docs); await p.close();
  old = false; docs = 0; p = await c.newPage(); await p.goto(U); await p.waitForTimeout(6000);
  ok(await p.evaluate(() => !window.__OLD && !!window.PPSMP), "開いただけで新しい版になる"); ok(docs === 1, "読み直しは 1 回だけ(初めの HTML はブラウザの写しから出る) " + docs);
  await br.close(); srv.close(); process.exit(ng ? 1 : 0);
});
