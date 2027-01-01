// 7ならべ(新カード机)のルール動画(5 本)。局面 = sevens-steps.json。出力: sv-v4-step1.mp4 〜 sv-v4-step5.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./sevens-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.SVX = {});
  S.card = (id) => document.querySelector(`#boardwrap .hand2 [data-card="${id}"]`);
  S.slot = (id) => document.querySelector(`#boardwrap .sgrid7 [data-card="${id}"]`);
  S.passBtn = () => [...document.querySelectorAll('#acts button')].find((b) => b.textContent.includes('パス'));
  S.seat = (s) => document.querySelector(`#boardwrap .tseat[data-seat="${s}"]`);
  S.stripPl = (i) => document.querySelectorAll('#strip .pl')[i];
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 560) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(150); await T.press(el); };
  S.calm = async () => {
    let okAt = 0;
    await T.until(() => {
      const q = typeof cutQ !== 'undefined' && cutQ.length > 0;
      const busyNow = q || !!document.querySelector('#cutlayer .cutin') || performance.now() <= animUntil || performance.now() <= turnPending;
      if (busyNow) { okAt = 0; return false; }
      if (!okAt) okAt = performance.now();
      return performance.now() - okAt >= 320;
    }, 25000);
  };
  S.playCard = async (id) => {
    const n = view.moves;
    await S.tap(S.card(id), 580);
    await T.until(() => view.moves > n);
    T.cursorHide();
    await S.calm();
  };
  S.cpu = async () => { const n = view.moves; window.__one = true; window.__hold = false; await T.until(() => view.moves > n); await S.calm(); };
  S.setup = () => {
    const side = document.querySelector('.side').getBoundingClientRect();
    const note = document.querySelector('#sidenote'), nr = note.getBoundingClientRect();
    const last = [...note.children].reduce((b, e) => Math.max(b, e.getBoundingClientRect().bottom), nr.top);
    T.capBar = null;
    T.capBox = { left: side.left + 12, top: last + 18, width: side.width - 24, maxH: side.bottom - last - 28 };
    T.avoid(['#strip .pl', '#status', '.stagehead', '.side .ops button', '#acts button', '#sheet']);
  };
  S.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(400); };
};

// ---- 1. 何をするゲーム？
const step1 = async () => {
  SVX.setup();
  await T.sleep(450);
  const sevens = [...document.querySelectorAll('#boardwrap .sgrid7 .pc:not(.slot)')];
  if (sevens.length) T.ring('s7', { els: sevens, pad: 6, rr: 12 });
  await T.cap('はじめに<em>4枚の7</em>が場に並びます');
  await T.sleep(3000);
  T.clear('s7');
  T.ring('hd', { el: '#boardwrap .hand2', pad: 4, rr: 12 });
  await T.cap('同じマークの数字をつなげて、<em>早く手札を出し切った人</em>の勝ちです');
  await T.sleep(3800);
  await SVX.end();
};

// ---- 2. 7のとなりから列を伸ばす (6/8出し → 1周 → 外側の5/9出し)
const step2 = async ({ live }) => {
  SVX.setup();
  await T.sleep(450);
  const c0 = SVX.card(live[0].m);
  if (c0) T.ring('c0', { el: c0, pad: 4, rr: 10 });
  await T.cap('♦7を持っていた人から開始。<em>7のとなり</em>の札を出します');
  await T.sleep(2800);
  T.clear('c0');
  await T.cap(null);
  await SVX.playCard(live[0].m);
  await T.sleep(250);
  for (let i = 1; i <= 3; i++) {
    await SVX.cpu();
    await T.sleep(200);
  }
  const c4 = SVX.card(live[4].m);
  const s4 = SVX.slot(live[4].m);
  if (c4) T.ring('c4', { el: c4, pad: 4, rr: 10 });
  if (s4) T.ring('s4', { el: s4, pad: 4, rr: 10 });
  await T.cap('各マークの<em>両はしのとなり</em>だけ出せます（間の札は出せません）');
  await T.sleep(3200);
  T.clear('c4'); T.clear('s4');
  await T.cap(null);
  await SVX.playCard(live[4].m);
  await T.sleep(1600);
  await SVX.end();
};

// ---- 3. パスは3回まで
const step3 = async () => {
  SVX.setup();
  await T.sleep(450);
  const pb = SVX.passBtn();
  T.ring('pb', { el: pb, pad: 4, rr: 10 });
  await T.cap('出せない時や温存したい時は<em>「パス」</em>を選べます');
  await T.sleep(2600);
  T.clear('pb');
  await T.cap(null);
  const n = view.moves;
  await SVX.tap(pb, 580);
  await T.until(() => view.moves > n);
  T.cursorHide();
  await SVX.calm();
  await T.sleep(350);
  const pbAfter = SVX.passBtn();
  if (pbAfter) T.ring('p0', { el: pbAfter, pad: 4, rr: 10 });
  await T.cap('パスは<em>3回まで</em>使えます（回数はボタンに表示）');
  await T.sleep(2200);
  await SVX.cpu();
  await T.sleep(1800);
  await SVX.end();
};

// ---- 4. 4回目のパスで失格 (パス3/3のCPUが4回目パス → 失格＆手札が全部場へ!)
const step4 = async ({ live }) => {
  SVX.setup();
  await T.sleep(450);
  const target = live[0].seat;
  const stEl = SVX.seat(target) || SVX.stripPl(target);
  if (stEl) T.ring('st', { el: stEl, pad: 4, rr: 10 }, { color: '#c43e2c' });
  await T.cap('パス3回の人が、<em>4回目のパス</em>をすると…');
  await T.sleep(2600);
  T.clear('st');
  await T.cap(null);
  await SVX.cpu();
  await T.sleep(500);
  const stAfter = SVX.seat(target) || SVX.stripPl(target);
  if (stAfter) T.ring('st2', { el: stAfter, pad: 4, rr: 10 }, { color: '#c43e2c' });
  await T.cap('<em>失格</em>になり、残っていた手札は全部場に置かれます');
  await T.sleep(3400);
  await SVX.end();
};

// ---- 5. 手札を出し切って上がり
const step5 = async ({ live }) => {
  SVX.setup();
  await T.sleep(450);
  const c0 = SVX.card(live[0].m);
  if (c0) T.ring('c0', { el: c0, pad: 4, rr: 10 });
  await T.cap('手札はあと<em>1枚</em>。これを出し切れば上がりです');
  await T.sleep(2400);
  T.clear('c0');
  await T.cap(null);
  window.__holdResult = true;
  await SVX.playCard(live[0].m);
  await T.sleep(350);
  const pl0 = SVX.stripPl(0);
  if (pl0) T.ring('p0', { el: pl0, pad: 4, rr: 10 });
  await T.cap('手札を最初に全部出し切った人が<em>1位</em>になります');
  await T.sleep(2800);
  await SVX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(2200);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };

async function openSevensAt(env, rec, cpuQ) {
  const { page, wait } = env;
  if (await page.getByText('スキップ').count()) await page.getByText('スキップ').click();
  await wait(300);
  await page.evaluate(({ dry, q }) => {
    Object.assign(S.set, { speed: dry ? '速い' : 'ゆっくり', cutin: true, reduce: false, cursor: '手番のみ', cpuLen: 'ふつう', sound: false, bgm: false });
    window.__cpuQ = q.slice(); window.__hold = true; window.__one = false; window.__holdResult = false; window.__resultPending = null;
    if (!worker) throw new Error('worker なし');
    const pm = worker.postMessage.bind(worker);
    worker.postMessage = (msg) => {
      if (msg && msg.fn === 'cpuChoose') {
        const give = () => {
          if (window.__hold) { setTimeout(give, 40); return; }
          if (window.__one) { window.__one = false; window.__hold = true; }
          if (window.__cpuQ.length) worker.onmessage({ data: { id: msg.id, r: window.__cpuQ.shift(), ms: 1 } });
          else pm(msg);
        };
        setTimeout(give, 0);
        return;
      }
      pm(msg);
    };
    const sr = showResult;
    window.showResult = function () {
      if (window.__holdResult) { window.__resultPending = () => sr(); return; }
      return sr();
    };
  }, { dry: DRY, q: cpuQ });
  await page.evaluate((r) => resume({ id: 'sevens', rec: r, cfg: cfg('sevens'), mode: 'cpu' }), rec);
  await page.waitForFunction(() => S.screen === 'play' && view && document.querySelector('#boardwrap .sgrid7'), null, { timeout: 60000 });
  await page.evaluate(() => { window.__calm = 0; });
  await page.waitForFunction(() => {
    const t = performance.now();
    if (!view || document.querySelector('#cutlayer .cutin') || t < turnPending || t < animUntil) window.__calm = t;
    else if (!window.__calm) window.__calm = t;
    return window.__calm && t - window.__calm > 900;
  }, null, { timeout: 60000 });
}

(async () => {
  for (const n of Object.keys(RUN).map(Number)) {
    if (ONLY.length && !ONLY.includes(n)) continue;
    const P = PLAN[n];
    const cpuQ = P.live.filter((x) => x.seat !== 0).map((x) => x.m);
    const env = await launch();
    try {
      await openSevensAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `sv-v4-step${n}.mp4`), src, { live: P.live, meta: P.meta }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `sv-v4-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})();
