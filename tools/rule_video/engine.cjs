// ルール動画を、実際のアプリ(web/pc-firebase)を動かして録る道具。
// - ページの時計(setTimeout・requestAnimationFrame・performance.now と CSS の動き)を R 倍の速さで流し、
//   重い描画でもコマ落ちしないようにしてから、動画では K 倍に直す(動画の時間 = ページの時間 ÷ K)。
// - CPU の手は台本どおりにする(worker に送る cpuChoose を横取りして返す)。規則・盤の描き方はアプリのまま。
// - 注釈は overlay.js(録画の時だけページに入れる)。
// 使い方の例: tools/rule_video/mancala.cjs
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');

const DRY = !!process.env.RV_DRY; // 台本の試し(録らずに速く流して、かぶり・文の入り・手順の誤りだけを見つける)
const R = DRY ? 1 : +process.env.RV_R || 0.25; // ページの時計の速さ(実時間に対して)。CPU が混んでいてコマが抜ける時は RV_R=0.13 などにする(時間は倍かかる)
const URL = process.env.RV_URL || 'http://localhost:8400/pc-firebase/';

const TIMEWARP = (R) => `(() => {
  const R = ${R};
  const rN = performance.now.bind(performance), rD = Date.now, b0 = rN(), d0 = rD();
  const now = () => (rN() - b0) * R + b0;
  performance.now = now;
  Date.now = () => d0 + (rD() - d0) * R;
  const sT = window.setTimeout, sI = window.setInterval, rAF = window.requestAnimationFrame;
  window.setTimeout = (f, ms, ...a) => sT(f, (+ms || 0) / R, ...a);
  window.setInterval = (f, ms, ...a) => sI(f, (+ms || 0) / R, ...a);
  window.requestAnimationFrame = (cb) => rAF(() => cb(now()));
})();`;

async function launch() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(TIMEWARP(R));
  const page = await ctx.newPage();
  await page.route(/gstatic/, (r) => r.abort()); // 通信の部品は使わない(手元で配る時)
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Animation.enable');
  await page.goto(URL);
  await cdp.send('Animation.setPlaybackRate', { playbackRate: R });
  const wait = (ms) => page.waitForTimeout(ms / R); // ページの時間で待つ
  await page.waitForFunction(() => typeof S !== 'undefined' && document.querySelector('#app').children.length > 0);
  return { browser, ctx, page, cdp, wait };
}

// メニュー → ゲームの設定 → スタート。録画用の設定(アニメーションはゆっくり・カットインあり)
async function openGame(env, id, setupFn, o = {}) {
  const { page, wait } = env;
  if (await page.getByText('スキップ').count()) await page.getByText('スキップ').click();
  await wait(400);
  await page.evaluate((o) => { window.__t3fix = 1; Object.assign(S.set, { speed: 'ゆっくり', cutin: true, reduce: false, cursor: '手番のみ', cpuLen: 'ふつう', sound: false, bgm: false }, o); }, { ...(o.set || {}), ...(DRY ? { speed: '速い' } : {}) });
  await page.click(`[data-tile="${id}"]`);
  await page.getByText('進む', { exact: true }).click();
  await wait(400);
  if (setupFn) await setupFn(page);
  // 録画用のつなぎ(スタートの前に入れる): 配り方(seed)を決める・CPU の手を台本から返す・CPU を止めておく・結果の画面を止めておく
  // CPU が考え始める前に、台本の CPU の手(o.cpuQ)を入れておく。o.hold なら最初から CPU を止めておく
  await page.evaluate(({ seed, q, hold }) => {
    window.__cpuQ = q.slice(); window.__hold = hold; window.__holdResult = false; window.__resultPending = null; window.__seed = seed;
    if (!worker) throw new Error('worker なし');
    const pm = worker.postMessage.bind(worker);
    worker.postMessage = (msg) => {
      if (msg && msg.fn === 'newMatchNamed' && window.__seed) msg = { ...msg, args: [msg.args[0], msg.args[1], window.__seed, ...msg.args.slice(3)] };
      // CPU の手: __hold の間は返事を待たせ、__cpuAllow に入れた数だけ返す(前は modalPause を使ったが、js/modal-pause.js が時計ごと止めるようになった)
      if (msg && msg.fn === 'cpuChoose') { const give = () => { if (window.__cpuAllow > 0) window.__cpuAllow--; else if (window.__hold) { setTimeout(give, 40); return; } else if (window.__one) { window.__one = false; window.__hold = true; } // __one: 1 手だけ進めて、また止める(nine.cjs の台本)
        if (window.__cpuQ.length) worker.onmessage({ data: { id: msg.id, r: window.__cpuQ.shift(), ms: 1 } }); else pm(msg); }; setTimeout(give, 0); return; }
      pm(msg);
    };
    const sr = showResult; window.showResult = function () { if (window.__holdResult) { window.__resultPending = () => sr(); return; } return sr(); };
  }, { seed: o.seed || null, q: o.cpuQ || [], hold: !!o.hold });
  await page.click('[data-start]');
  await wait(300);
}

// 見せない手(録画の前に進めておく局面)。アニメーションとカットインを止めて速く進める
// who[k] は k 手目が人の手か(CPU の手は、CPU が考え始める前に台本へまとめて入れておく)
async function replay(env, moves, who, o = {}) {
  const { page, wait } = env;
  await page.evaluate(({ q, queued }) => { if (!queued) window.__cpuQ.push(...q); window.__hold = true; window.__cpuAllow = q.length; S.set.reduce = true; render(); }, { q: moves.filter((_, k) => !who[k]), queued: !!o.queued });
  await page.waitForFunction(() => !document.querySelector('#cutlayer .cutin'));
  for (let k = 0; k < moves.length; k++) {
    if (!who[k]) continue;
    await page.waitForFunction((k) => view && view.moves === k && view.human && !busy, k, { timeout: 60000 });
    await page.evaluate((m) => humanMove(m), moves[k]);
  }
  await page.waitForFunction((n) => view && view.moves === n && (!busy || !view.human), moves.length, { timeout: 60000 }); // 次が CPU の番の時は、返事を待たせている間ずっと busy
  if (!o.queued && await page.evaluate(() => window.__cpuQ.length)) throw new Error('台本の CPU の手が残った');
  await page.evaluate(() => { window.__hold = true; S.set.reduce = false; render(); });
  await wait(600);
}

// 1 本録る。scenario はページの中で動く async 関数(overlay.js の T を使う)
async function record(env, out, scenario, args, K) {
  const { page, cdp } = env;
  if (DRY) { K *= 0.3; page.on('console', (m) => { if (process.env.RV_DRY > 1) console.log('  ', m.text().slice(0, 200)); }); }
  const overlay = fs.readFileSync(path.join(__dirname, 'overlay.js'), 'utf8');
  await page.evaluate(({ src, K }) => { window.__TUT_K = K; document.querySelector('#tut')?.remove(); (0, eval)(src); }, { src: overlay, K });
  await page.evaluate(() => document.fonts.ready);
  if (DRY && process.env.RV_SHOT) { let i = 0; const nm = path.join(process.env.RV_SHOT, path.basename(out, '.mp4')); await page.exposeFunction('__shot', () => page.screenshot({ path: `${nm}-${i++}.png` }).then(() => 0)); }
  if (DRY) { const t = Date.now(); await page.evaluate(`(${scenario})(${JSON.stringify(args || {})})`); console.log('試し ○', path.basename(out), ((Date.now() - t) / 1000).toFixed(1) + 's'); return 0; }
  // コマは jpeg で、届いたらすぐファイルに書く(png をためておくと 1 本で 1GB を超え、何本か同時に録るとブラウザが落ちる。2026-12-23 引き継ぎから)
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'rv-')), frames = [], writes = [];
  const onFrame = (f) => { const fn = path.join(dir, `${String(frames.length).padStart(6, '0')}.jpg`); frames.push({ t: f.metadata.timestamp, fn }); writes.push(fs.promises.writeFile(fn, Buffer.from(f.data, 'base64'))); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); };
  cdp.on('Page.screencastFrame', onFrame);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 96, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
  // 止まっている間も 0.5 秒に 1 コマは届くよう、角の 1 点を見えない濃さで変え続ける(届かなければ、コマが抜けたと分かる)
  await page.evaluate((K) => { const d = document.createElement('i'); d.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;z-index:2147483647;background:rgba(0,0,0,.004)'; document.body.appendChild(d); let k = 0; setInterval(() => { d.style.background = `rgba(0,0,0,${(k ^= 1) ? 0.008 : 0.004})`; }, 500 * K); }, K);
  await page.waitForTimeout(300);
  const t0 = Date.now() / 1000;
  await page.evaluate(`(${scenario})(${JSON.stringify(args || {})})`);
  const t1 = Date.now() / 1000;
  await cdp.send('Page.stopScreencast');
  cdp.off('Page.screencastFrame', onFrame);
  await Promise.all(writes);
  return encode(dir, frames, t0, t1, out, K);
}

function encode(dir, frames, t0, t1, out, K) {
  // 録画の始まり(t0)より前の最後のコマから使う
  let s = 0; for (let i = 0; i < frames.length; i++) if (frames[i].t <= t0) s = i;
  const use = frames.slice(s);
  const toV = (t) => Math.max(0, (t - t0) * R / K); // 動画の上の秒
  let list = '';
  use.forEach((f, i) => {
    const next = i + 1 < use.length ? toV(use[i + 1].t) : toV(t1);
    const dur = Math.max(0, next - toV(f.t));
    list += `file '${f.fn}'\nduration ${dur.toFixed(5)}\n`;
  });
  list += `file '${use[use.length - 1].fn}'\n`;
  const gap = Math.max(...use.map((f, i) => (i + 1 < use.length ? toV(use[i + 1].t) : toV(t1)) - toV(f.t)));
  fs.writeFileSync(path.join(dir, 'list.txt'), list);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '21', '-tune', 'animation', '-movflags', '+faststart', '-an', out]);
  fs.rmSync(dir, { recursive: true, force: true });
  const dur = toV(t1);
  console.log(path.basename(out), dur.toFixed(1) + 's', Math.round(fs.statSync(out).size / 1024) + 'KB', use.length + ' frames', '最長の間 ' + gap.toFixed(1) + 's');
  if (gap > 1.6) { console.log('コマが抜けた。録り直す'); process.exitCode = 2; }
  return dur;
}

module.exports = { launch, openGame, replay, record, R, DRY };
