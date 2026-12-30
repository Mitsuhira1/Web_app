// 戦争(新カード机)のルール動画(5 本)。局面 = war-steps.json。出力: war-v4-step1.mp4 〜 war-v4-step5.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./war-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.WRX = {});
  S.deckBtn = () => document.querySelector('#boardwrap [data-m="0"]') || [...document.querySelectorAll('#acts button')].find((b) => b.textContent.includes('札を出す'));
  S.deck = (i) => document.querySelector(`#boardwrap [data-piece="war-deck-${i}"]`);
  S.face = (i) => document.querySelector(`#boardwrap [data-piece="war-face-${i}"]`);
  S.won = (i) => document.querySelector(`#boardwrap [data-warwon="${i}"]`);
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 560) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(140); await T.press(el); };
  S.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.playMe = async () => {
    const n = view.moves;
    await S.tap(S.deckBtn(), 540);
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
  WRX.setup();
  await T.sleep(450);
  const d0 = WRX.deck(0), d1 = WRX.deck(1);
  if (d0 && d1) T.ring('dk', { els: [d0, d1], pad: 6, rr: 12 });
  await T.cap('2人で札を1枚ずつ出し合い、<em>大きい数字</em>が取るゲームです');
  await T.sleep(3600);
  T.clear('dk');
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('26枚ずつ持ち、相手の札を<em>全部取った方</em>の勝ちです');
  await T.sleep(3400);
  await WRX.end();
};

// ---- 2. 札を出して比べる (♥K vs ♠3 → あなたの勝ち → 次の出しで獲得札へ回収)
const step2 = async () => {
  WRX.setup();
  await T.sleep(450);
  const d0 = WRX.deck(0);
  if (d0) T.ring('d0', { el: d0, pad: 6, rr: 10 });
  await T.cap('自分の山札を押して、<em>1枚</em>表に出します');
  await T.sleep(2400);
  T.clear('d0');
  await T.cap(null);
  await WRX.playMe();
  await T.sleep(350);
  await WRX.cpu();
  await T.sleep(350);
  const f0 = WRX.face(0), f1 = WRX.face(1);
  if (f0 && f1) T.ring('fc', { els: [f0, f1], pad: 6, rr: 12 });
  await T.cap('<em>Aが最強・2が最弱</em>。K対3であなたの勝ちです');
  await T.sleep(3000);
  T.clear('fc');
  await T.cap(null);
  await WRX.playMe();
  await T.sleep(350);
  const w0 = WRX.won(0);
  if (w0) T.ring('w0', { el: w0, pad: 5, rr: 10 });
  await T.cap('取った札は<em>獲得札</em>にたまります');
  await T.sleep(2600);
  await WRX.end();
};

// ---- 3. 同じ数字で「戦争」 (あいこ → 伏せ札1枚ずつ → 表で勝負 → 6枚総取り!)
const step3 = async ({ live }) => {
  WRX.setup();
  await T.sleep(450);
  await T.cap('同じ数字が出ると<em>「戦争」</em>になります');
  await T.sleep(1600);
  await T.cap(null);
  // First pair -> tie!
  await WRX.playMe();
  await T.sleep(250);
  await WRX.cpu();
  await T.sleep(450);
  await T.cap('あいこ！まず1枚ずつ<em>伏せ札</em>を出します');
  await T.sleep(1800);
  await T.cap(null);
  // Blind cards
  await WRX.playMe();
  await T.sleep(250);
  await WRX.cpu();
  await T.sleep(400);
  await T.cap('次の表の札で勝負！勝った方が<em>場の札を全部</em>取ります');
  await T.sleep(1800);
  await T.cap(null);
  // Deciding cards
  await WRX.playMe();
  await T.sleep(250);
  await WRX.cpu();
  await T.sleep(500);
  const w0 = WRX.won(0);
  if (w0) T.ring('w0', { el: w0, pad: 5, rr: 10 });
  await T.cap('あなたの勝ち！場の<em>6枚</em>をまとめて獲得です');
  if (live.length > 6) {
    await T.sleep(1400);
    await T.cap(null);
    await WRX.playMe();
  }
  await T.sleep(2200);
  await WRX.end();
};

// ---- 4. 山札が尽きたら (山札0枚・獲得26枚 → 自動で混ざって山札復活!)
const step4 = async () => {
  WRX.setup();
  await T.sleep(450);
  const w0 = WRX.won(0);
  if (w0) T.ring('w0', { el: w0, pad: 5, rr: 10 });
  await T.cap('山札が0枚になっても、<em>獲得札</em>があれば続けられます');
  await T.sleep(2800);
  T.clear('w0');
  await T.cap(null);
  await WRX.playMe();
  await T.sleep(300);
  await WRX.cpu();
  await T.sleep(450);
  const d0 = WRX.deck(0);
  if (d0) T.ring('d0', { el: d0, pad: 6, rr: 10 });
  await T.cap('獲得札が混ざり、新しい<em>山札</em>になって続きます');
  await T.sleep(3000);
  await WRX.end();
};

// ---- 5. おしまいと勝ち負け (相手の札をすべて取り切って決着!)
const step5 = async ({ live }) => {
  WRX.setup();
  await T.sleep(450);
  const st1 = document.querySelectorAll('#strip .pl')[1];
  if (st1) T.ring('s1', { el: st1, pad: 4, rr: 10 });
  await T.cap('相手の札はあとわずか。全部取れば<em>勝ち</em>です');
  await T.sleep(2400);
  T.clear('s1');
  await T.cap(null);
  window.__holdResult = true;
  for (const mv of live) {
    if (mv.seat === 0) await WRX.playMe();
    else { await T.sleep(250); await WRX.cpu(); }
  }
  await T.sleep(450);
  await T.cap('相手の札を<em>すべて取り切り</em>、対局終了です！');
  await T.sleep(2800);
  await WRX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(2400);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };

async function openWarAt(env, rec, cpuQ) {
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
  await page.evaluate((r) => resume({ id: 'war', rec: r, cfg: cfg('war'), mode: 'cpu' }), rec);
  await page.waitForFunction(() => S.screen === 'play' && view && document.querySelector('#boardwrap .twelve-scene'), null, { timeout: 60000 });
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
      await openWarAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `war-v4-step${n}.mp4`), src, { live: P.live, meta: P.meta }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `war-v4-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})();
