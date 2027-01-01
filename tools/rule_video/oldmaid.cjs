// ババ抜き(新カード机)のルール動画(5 本)。局面 = oldmaid-steps.json。出力: om-v3-step1.mp4 〜 om-v3-step5.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./oldmaid-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.OMX = {});
  S.fan = (i) => document.querySelector(`#boardwrap [data-maid-index="${i}"] [data-m="${i}"]`) || document.querySelector(`#boardwrap [data-maid-index="${i}"]`);
  S.allFan = () => [...document.querySelectorAll('#boardwrap .maid-fan-card')];
  S.own = (i) => document.querySelector(`#boardwrap [data-maid-own="${i}"]`);
  S.allOwn = () => [...document.querySelectorAll('#boardwrap [data-maid-own]')];
  S.shuffleBtn = () => [...document.querySelectorAll('#acts button')].find((b) => b.textContent.includes('手札を混ぜる'));
  S.stripPl = (i) => document.querySelectorAll('#strip .pl')[i];
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 580) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(150); await T.press(el); };
  S.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.draw = async (idx) => {
    const n = view.moves;
    await S.tap(S.fan(idx), 600);
    await T.until(() => view.moves > n);
    T.cursorHide();
    await S.calm();
  };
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
const step1 = async ({ meta }) => {
  OMX.setup();
  await T.sleep(450);
  const fans = OMX.allFan();
  if (fans.length) T.ring('fn', { els: fans, pad: 6, rr: 14 });
  await T.cap('隣の人の裏向きの札を<em>1枚ずつ</em>引き合うゲームです');
  await T.sleep(3200);
  T.clear('fn');
  const jk = OMX.own(meta.jkIdx);
  if (jk) T.ring('jk', { el: jk, pad: 4, rr: 10 }, { color: '#c43e2c', dash: true });
  await T.cap('同じ数字のペアは捨て、最後に<em>ババ（ジョーカー）</em>が残った人の負けです');
  await T.sleep(3800);
  await OMX.end();
};

// ---- 2. 札を引いてペアを捨てる
const step2 = async ({ live }) => {
  OMX.setup();
  await T.sleep(450);
  const target = OMX.fan(live[0].m);
  if (target) T.ring('tg', { el: target, pad: 4, rr: 10 });
  await T.cap('相手の裏向きの札を押して、<em>1枚</em>引きます');
  await T.sleep(2400);
  T.clear('tg');
  await T.cap(null);
  await OMX.draw(live[0].m);
  await T.sleep(450);
  const pl0 = OMX.stripPl(0);
  if (pl0) T.ring('p0', { el: pl0, pad: 4, rr: 10 });
  await T.cap('手札と同じ数字がそろうと、<em>ペアの2枚</em>が自動で捨てられます');
  await T.sleep(3200);
  await OMX.end();
};

// ---- 3. ペアにならない時・手札を混ぜる
const step3 = async ({ live }) => {
  OMX.setup();
  await T.sleep(450);
  const sb = OMX.shuffleBtn();
  if (sb) {
    T.ring('sb', { el: sb, pad: 4, rr: 10 });
    await T.cap('自分の番では<em>「手札を混ぜる」</em>で並び順を変えられます');
    await T.sleep(2400);
    T.clear('sb');
    await T.cap(null);
    const n0 = view.moves;
    await OMX.tap(sb, 540);
    await T.until(() => view.moves > n0);
    T.cursorHide();
    await OMX.calm();
    await T.sleep(350);
  }
  await OMX.draw(live[1].m);
  await T.sleep(450);
  const pl0 = OMX.stripPl(0);
  if (pl0) T.ring('p0', { el: pl0, pad: 4, rr: 10 });
  await T.cap('同じ数字がなければペアにならず、<em>手札に残ります</em>');
  await T.sleep(3000);
  await OMX.end();
};

// ---- 4. 上がり (残り1枚の相手から引く → 1位で上がり!)
const step4 = async ({ live }) => {
  OMX.setup();
  await T.sleep(450);
  const f0 = OMX.fan(0);
  if (f0) T.ring('f0', { el: f0, pad: 5, rr: 10 });
  await T.cap('CPU 2の手札は<em>あと1枚</em>。これを引くと…');
  await T.sleep(2400);
  T.clear('f0');
  await T.cap(null);
  await OMX.draw(0);
  await T.sleep(450);
  const pl = OMX.stripPl(live[0].target);
  if (pl) T.ring('p1', { el: pl, pad: 4, rr: 10 });
  await T.cap('手札が0枚になり<em>1位で上がり</em>！上がった人は抜けます');
  await T.sleep(3200);
  await OMX.end();
};

// ---- 5. おしまいと勝ち負け (残り2人 → ペアで上がり → 相手にババが残って決着!)
const step5 = async ({ live }) => {
  OMX.setup();
  await T.sleep(450);
  const fans = OMX.allFan();
  if (fans.length) T.ring('fn', { els: fans, pad: 6, rr: 12 });
  await T.cap('残りは2人。<em>ババ以外</em>を引いてペアにできれば上がりです');
  await T.sleep(2800);
  T.clear('fn');
  await T.cap(null);
  window.__holdResult = true;
  await OMX.draw(live[0].m);
  await T.sleep(500);
  await T.cap('あなたが上がり！最後に<em>ババが残った相手</em>の負けです');
  await T.sleep(3000);
  await OMX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(2200);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };

async function openOldMaidAt(env, rec, cpuQ) {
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
  await page.evaluate((r) => resume({ id: 'oldmaid', rec: r, cfg: cfg('oldmaid'), mode: 'cpu' }), rec);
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
      await openOldMaidAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `om-v3-step${n}.mp4`), src, { live: P.live, meta: P.meta }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `om-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})();
