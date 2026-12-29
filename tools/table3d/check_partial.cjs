/* 変わった所だけ描いた絵(js/boards/t3-draw.mjs)が、全部描いた絵と同じかを 1 コマずつ比べる。
 * 使い方: python3 -m http.server -d web 8400 を動かしてから、 node tools/table3d/check_partial.cjs ゲームのid [手数] [秒] [幅x高さ]
 * 画面の拡大率を変えて見る時は、頭に DPR=1.25 などを付ける。
 * 時計を止めて、同じ時刻の「変わった所だけ」と「全部」を続けて描かせ、画素を比べる。違いがあれば、そのコマの絵を out/ に残す。 */
const { chromium } = require('playwright'), fs = require('fs');
const [,, id, N = 6, sec = 40, wh = '1000x700'] = process.argv, [w, h] = wh.split('x').map(Number), URL0 = process.env.URL0 || 'http://localhost:8400/pc-firebase/', OUT = process.env.OUT || '';
(async () => {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: +process.env.DPR || 1, serviceWorkers: 'block' })).newPage(); const er = []; p.on('pageerror', (e) => er.push(e.message)); p.on('console', (m) => { if (/t3|table3d|WebGL|仕上げ/.test(m.text()) && !/ReadPixels|GPU stall/.test(m.text())) er.push(m.text().slice(0, 160)); });
  await p.route(/gstatic|firebaseio|googleapis/, (r) => r.abort()); await p.addInitScript(() => { try { localStorage.setItem('asobi30pc', JSON.stringify({ firstDone: true })); } catch (e) {} window.__t3fix = 1; });
  await p.goto(URL0); await p.waitForFunction(() => typeof S !== 'undefined' && typeof CAT !== 'undefined' && CAT.length > 0 && document.querySelector('#app').children.length > 0);
  await p.evaluate((id) => { Object.assign(S.set, { sound: false, bgm: false, cursor: '表示しない', reduce: false, cutin: false, speed: 'ふつう' }); try { THINK.fill(30); } catch (e) {} const c = cfg(id); c.limit = 0; saveCfg(id, c); S.setup = { id, online: false }; return startMatch(null); }, id);
  await p.waitForFunction(() => S.screen === 'play' && view && window.T3D && T3D.core && T3D.core.current(), null, { timeout: 30000 }); await p.waitForTimeout(1200);
  const r = await p.evaluate(async ({ N, sec }) => {
    const T = T3D.core, cv = document.querySelector('canvas.t3bg'), real = performance.now.bind(performance), t0 = real(), raf = window.requestAnimationFrame.bind(window), g = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); g.canvas.width = cv.width; g.canvas.height = cv.height; let clk = real(), seed = 11, bad = 0, n = 0, worst = 0, shot = null, px = 0, tot = 0, idle = 0; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    performance.now = () => clk; const wait = () => new Promise((r) => raf(r)), grab = () => { g.drawImage(cv, 0, 0); return g.getImageData(0, 0, cv.width, cv.height).data; };
    while (real() - t0 < sec * 1000 && (view.moves < N || performance.now() < animUntil || idle < 6)) {
      if (view.moves >= N && performance.now() >= animUntil) idle++; const q = document.querySelector('.lf-card,.lf-play,.lf-final'); if (q && window.performance.now() < animUntil) q.click(); if (view.human && !busy && view.legal && view.legal.length && !view.outcome && view.moves < N && performance.now() >= animUntil) humanMove(view.legal[Math.floor(rnd() * view.legal.length)]);
      const f0 = T.stat.frames, x0 = T.stat.px, u0 = T.stat.full; clk += 33; T.dirty(); await wait(); await wait(); if (T.stat.frames === f0 || T.stat.full !== u0) continue; const area = T.stat.px - x0, A = grab(); px += area; tot += cv.width * cv.height * (T.stat.frames - f0);
      T.redraw(); await wait(); if (T.stat.moved) { await wait(); continue; } const B = grab(); n++; let c = 0, m = 0, bx = [9e9, 9e9, -1, -1]; for (let i = 0; i < A.length; i += 4) { const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2])); if (d > 3) { c++; if (d > m) m = d; const x = (i >> 2) % cv.width, y = (i >> 2) / cv.width | 0; bx = [Math.min(bx[0], x), Math.min(bx[1], y), Math.max(bx[2], x), Math.max(bx[3], y)]; } }
      if (c > 12) { bad++; if (c > worst) { worst = c; shot = { c, m, bx, at: n, moves: view.moves }; const o = document.createElement('canvas'), x = Math.max(0, bx[0] - 40), y = Math.max(0, bx[1] - 40), W = Math.min(cv.width - x, bx[2] - x + 40), H = Math.min(cv.height - y, bx[3] - y + 40); o.width = W * 2 + 10; o.height = H; const k = o.getContext('2d'); k.putImageData(new ImageData(new Uint8ClampedArray(A), cv.width, cv.height), -x, -y, x, y, W, H); k.putImageData(new ImageData(new Uint8ClampedArray(B), cv.width, cv.height), W + 10 - x, -y, x, y, W, H); window.__bad = o.toDataURL(); } }
    }
    performance.now = real; return { frames: n, bad, shot, area: +(px / Math.max(1, tot)).toFixed(3), moves: view.moves };
  }, { N: +N, sec: +sec });
  console.log(id, JSON.stringify(r), er.length ? er.slice(0, 3) : ''); if (OUT) { await p.screenshot({ path: `${OUT}/${id}.png` }); const u = await p.evaluate(() => window.__bad || ''); if (u) fs.writeFileSync(`${OUT}/${id}-bad.png`, Buffer.from(u.split(',')[1], 'base64')); } await b.close(); process.exit(0);
})().catch((e) => { console.log(id, 'NG', e.message.slice(0, 300)); process.exit(1); });
