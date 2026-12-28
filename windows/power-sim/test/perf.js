/* 待ち時間と重さを、ブラウザ版とアプリで測り比べる: node test/perf.js [--packaged=実行ファイル]
 * ブラウザ版は、手元の http サーバーに回線の速さ(下り 50Mbps・往復 30ms)を付けて開く。公開ページそのものの速さではない。 */
'use strict';
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), zlib = require('zlib');
const { chromium, _electron } = require('playwright');
const { createHandler, ORIGIN } = require('../src/serve');
const APP = path.resolve(__dirname, '..');
const pk = (process.argv.find((a) => a.startsWith('--packaged=')) || '').slice(11);
const root = process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// 盤が見える(読み込み中の印が取れて、描き直しが 2 回済む)までの時間を、押した時から測る
const openUnit = (p, url) => p.evaluate(async (u) => {
  const t = performance.now(); PPSPlayHost.launch(u); const f = document.querySelector('#playHost iframe');
  for (;;) { const d = f.contentDocument; if (d && f.contentWindow.location.href !== 'about:blank' && d.readyState === 'complete' && d.querySelector('#menuBtn') && !d.documentElement.classList.contains('pps-loading')) break; await new Promise((r) => setTimeout(r, 5)); }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return Math.round(performance.now() - t);
}, url);
async function measure(page, cdp) {
  const m = {};
  m.menu = await page.evaluate(() => Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd));
  for (const [k, u] of [['pwr', 'pwr/?ic=rated'], ['steam', 'steam/?ic=rated']]) { m[k] = await openUnit(page, u); await page.evaluate(() => PPSPlayHost.back()); await wait(200); }
  await page.evaluate(() => PPSPlayHost.preload('bwr/?ic=rated')); await wait(6000);
  m.preloaded = await openUnit(page, 'bwr/?ic=rated');
  await wait(1000); await cdp.send('Performance.enable');
  const get = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  const a = await get(); const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t = performance.now(); (function f() { n++; const d = performance.now() - t; d < 5000 ? requestAnimationFrame(f) : r(Math.round(n / d * 1000)); })(); })); const b = await get();
  m.fps = fps; m.busy = Math.round((b.TaskDuration - a.TaskDuration) / (b.Timestamp - a.Timestamp) * 100); m.heapMB = Math.round(b.JSHeapUsedSize / 1e6);
  return m;
}
(async () => {
  const h = createHandler(path.resolve(APP, '../../web/power-sim'));
  const srv = http.createServer(async (q, s) => { const r = await h(new Request(ORIGIN + q.url)); let b = Buffer.from(await r.arrayBuffer()); const hd = { 'Content-Type': r.headers.get('content-type') || '', 'Cache-Control': 'max-age=600' }; if (r.headers.get('location')) hd.Location = r.headers.get('location').replace(ORIGIN, ''); if (/text|json|svg/.test(hd['Content-Type'])) { b = zlib.gzipSync(b); hd['Content-Encoding'] = 'gzip'; } s.writeHead(r.status, hd); s.end(b); }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.on('listening', r)); const url = 'http://127.0.0.1:' + srv.address().port + '/?noprofile=1';
  const br = await chromium.launch({ headless: false, args: root }); const ctx = await br.newContext({ viewport: { width: 1600, height: 900 } });
  for (const label of ['ブラウザ(初めて)', 'ブラウザ(2 回目)']) {
    const p = await ctx.newPage(), cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 30, downloadThroughput: 50e6 / 8, uploadThroughput: 10e6 / 8 });
    await p.goto(url); console.log(label, JSON.stringify(await measure(p, cdp))); await p.close();
  }
  await br.close();
  const ud = fs.mkdtempSync(path.join(os.tmpdir(), 'powersim-'));
  for (const label of ['アプリ(初めて)', 'アプリ(2 回目)']) {
    const t = Date.now(); const a = await _electron.launch({ executablePath: pk || require('electron'), args: [...root, ...(pk ? [] : [APP])], env: { ...process.env, POWERSIM_USER_DATA: ud } });
    const p = await a.firstWindow(); await p.waitForLoadState('load'); const start = Date.now() - t;
    await p.goto(ORIGIN + '/?noprofile=1'); await p.setViewportSize({ width: 1600, height: 900 });
    console.log(label, 'アプリの起動 ' + start, JSON.stringify(await measure(p, await p.context().newCDPSession(p)))); await a.close();
  }
  srv.close(); fs.rmSync(ud, { recursive: true, force: true }); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
