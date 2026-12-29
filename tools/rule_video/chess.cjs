// チェス(3D 盤面)のルール動画(7 本)。局面 = chess-steps.json。出力: ch-v4-step1.mp4 〜 ch-v4-step7.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./chess-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.CHX = {});
  S.cell = (i) => document.querySelector(`#boardwrap [data-i="${i}"]`);
  S.cellRing = (id, i, o) => T.ring(id, { el: S.cell(i), pad: 2, rr: 8 }, o);
  S.rows = (r0, r1) => ({ els: [S.cell(r0 * 8), S.cell(r0 * 8 + 7), S.cell(r1 * 8), S.cell(r1 * 8 + 7)], pad: 4, rr: 10 });
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 720) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(180); await T.press(el); };
  S.pick = async (i) => { await S.tap(S.cell(i), 700); await T.sleep(360); };
  S.to = async (i) => { const n = view.moves; await S.tap(S.cell(i), 760); await T.until(() => view.moves > n || document.querySelector('#sheet')); };
  S.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.cpu = async () => { const n = view.moves; window.__one = true; window.__hold = false; await T.until(() => view.moves > n); await S.calm(); };
  S.setup = () => {
    const side = document.querySelector('.side').getBoundingClientRect();
    const note = document.querySelector('#sidenote'), nr = note.getBoundingClientRect();
    const last = [...note.children].reduce((b, e) => Math.max(b, e.getBoundingClientRect().bottom), nr.top);
    T.capBar = null;
    T.capBox = { left: side.left + 12, top: last + 18, width: side.width - 24, maxH: side.bottom - last - 28 };
    T.avoid(['#strip .pl', '#status', '.stagehead', '.side .ops button', '#sheet']);
  };
  S.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(400); };
};

// ---- 1. 何をするゲーム？
const step1 = async () => {
  CHX.setup();
  await T.sleep(450);
  CHX.cellRing('bk', 4);
  await T.cap('相手の<em>「キング」</em>を逃げられなくしたら勝ちのゲームです');
  await T.sleep(3600);
  await T.cap('逃げ場をなくすことを<em>「チェックメイト」</em>と言います');
  await T.sleep(3300);
  T.clear('bk');
  T.ring('mine', CHX.rows(6, 7));
  T.ring('opp', CHX.rows(0, 1));
  await T.cap('手前の<em>白があなた</em>、奥の<em>黒が相手</em>の駒です');
  await T.sleep(3500);
  await CHX.end();
};

// ---- 2. 駒の動かし方 (ポーン 52->36 → CPU 12->28 → ナイト 62->45)
const step2 = async ({ live }) => {
  CHX.setup();
  await T.sleep(450);
  const [m0, , m2] = live;
  await CHX.pick(m0.from);
  CHX.cellRing('tg', m0.to);
  await T.cap('<em>ポーン</em>は前へ1マス進みます（最初だけ2マスも可）');
  await T.sleep(2800);
  T.clear('tg');
  await T.cap(null);
  await CHX.to(m0.to);
  T.cursorHide();
  await CHX.calm();
  await T.sleep(350);
  await CHX.cpu();
  await T.sleep(350);
  await CHX.pick(m2.from);
  CHX.cellRing('kn', m2.to);
  await T.cap('<em>ナイト</em>はL字に動き、間の駒を<em>跳び越せます</em>');
  await T.sleep(2800);
  T.clear('kn');
  await T.cap(null);
  await CHX.to(m2.to);
  T.cursorHide();
  await CHX.calm();
  await T.sleep(350);
  T.ring('lb', { el: '[data-list]', pad: 3, rr: 12 });
  await T.cap('ほかの駒の動きは、右の<em>「駒の一覧」</em>で見られます');
  await T.sleep(3000);
  await CHX.end();
};

// ---- 3. 相手の駒を取る (ポーン 36->27 で斜め前の黒ポーンを取る)
const step3 = async ({ live }) => {
  CHX.setup();
  await T.sleep(450);
  const m0 = live[0];
  CHX.cellRing('t', m0.to);
  await T.cap('相手の駒があるマスへ動くと、その駒を<em>取れます</em>');
  await T.sleep(2700);
  T.clear('t');
  await CHX.pick(m0.from);
  CHX.cellRing('t2', m0.to);
  await T.cap('ポーンは、取るときだけ<em>斜め前</em>に進みます');
  await T.sleep(2800);
  T.clear('t2');
  await T.cap(null);
  await CHX.to(m0.to);
  T.cursorHide();
  await CHX.calm();
  await T.sleep(1600);
  await CHX.end();
};

// ---- 4. キャスリング (キング 60->62 でルーク 63->61 が同時に移動)
const step4 = async ({ live }) => {
  CHX.setup();
  await T.sleep(450);
  const m0 = live[0];
  CHX.cellRing('k', 60);
  CHX.cellRing('r', 63);
  await T.cap('キングとルークを同時に動かす特別な手が<em>「キャスリング」</em>です');
  await T.sleep(3700);
  T.clear('k', 'r');
  await CHX.pick(m0.from);
  CHX.cellRing('to', m0.to);
  await T.cap('キングを<em>2マス</em>横へ動かすと、ルークが反対側へ飛び越えます');
  await T.sleep(3100);
  T.clear('to');
  await T.cap(null);
  await CHX.to(m0.to);
  T.cursorHide();
  await CHX.calm();
  await T.sleep(400);
  await T.cap('どちらも1度も動かしておらず、間が空いている時だけ使えます');
  await T.sleep(3600);
  await CHX.end();
};

// ---- 5. アンパッサン (黒ポーン 11->27 → 白ポーン 28->19 で取り切る)
const step5 = async ({ live }) => {
  CHX.setup();
  await T.sleep(450);
  const [m0, m1] = live;
  CHX.cellRing('wp', m1.from);
  CHX.cellRing('bp', m0.from);
  await T.cap('相手のポーンが最初に<em>2マス進んで</em>真横に来た時…');
  await T.sleep(2800);
  T.clear('wp', 'bp');
  await T.cap(null);
  await CHX.cpu();
  await T.sleep(400);
  await CHX.pick(m1.from);
  CHX.cellRing('ep', m1.to);
  await T.cap('<em>その直後の番だけ</em>、斜め後ろの空きマスへ進んで取れます');
  await T.sleep(3400);
  T.clear('ep');
  await T.cap(null);
  await CHX.to(m1.to);
  T.cursorHide();
  await CHX.calm();
  await T.sleep(400);
  await T.cap('この特別な取り方を<em>「アンパッサン」</em>と言います');
  await T.sleep(3100);
  await CHX.end();
};

// ---- 6. プロモーション (白ポーン 8->0 でクイーンに昇格)
const step6 = async ({ live }) => {
  CHX.setup();
  await T.sleep(450);
  const m0 = live[0];
  CHX.cellRing('p', m0.from);
  CHX.cellRing('top', m0.to);
  await T.cap('ポーンが一番奥に着くと別の駒に変われる<em>「プロモーション」</em>です');
  await T.sleep(3600);
  T.clear('p', 'top');
  await T.cap(null);
  await CHX.pick(m0.from);
  await CHX.to(m0.to);
  await T.until(() => document.querySelector('#sheet button[data-m]'));
  await T.sleep(400);
  await T.cap('好きな駒を選べます。最強の<em>「クイーン」</em>を選ぶのが基本です');
  await T.sleep(2800);
  await T.cap(null);
  const qBtn = [...document.querySelectorAll('#sheet button[data-m]')].find((b) => b.textContent.includes('クイーン')) || document.querySelector('#sheet button[data-m]');
  const n = view.moves;
  await CHX.tap(qBtn, 680);
  await T.until(() => view.moves > n);
  T.cursorHide();
  await CHX.calm();
  await T.sleep(400);
  CHX.cellRing('q', m0.to);
  await T.cap('ポーンが<em>クイーン</em>に変わりました');
  await T.sleep(2900);
  await CHX.end();
};

// ---- 7. チェックとチェックメイト (クイーン 45->31 チェック → 黒キング 4->12 → クイーン 31->13 チェックメイト)
const step7 = async ({ live }) => {
  CHX.setup();
  await T.sleep(450);
  const [m0, m1, m2] = live;
  await T.cap('クイーンで相手のキングをねらいます');
  await T.sleep(1600);
  await T.cap(null);
  await CHX.pick(m0.from);
  await T.sleep(350);
  await CHX.to(m0.to);
  T.cursorHide();
  await T.until(() => document.querySelector('#cutlayer .cutin'));
  await CHX.calm();
  await T.sleep(400);
  CHX.cellRing('bk', m1.from);
  await T.cap('次にキングを取れる状態が<em>「チェック」</em>。必ず防ぎます');
  await T.sleep(3600);
  T.clear('bk');
  await T.cap(null);
  await CHX.cpu();
  await T.sleep(450);
  window.__holdResult = true;
  await T.cap('クイーンでキングを追い詰めます');
  await T.sleep(1500);
  await T.cap(null);
  await CHX.pick(m2.from);
  await T.sleep(350);
  await CHX.to(m2.to);
  T.cursorHide();
  await CHX.calm();
  await T.sleep(400);
  CHX.cellRing('bk2', m1.to);
  await T.cap('どこへ逃げても取られる<em>「チェックメイト」</em>。勝負ありです');
  await T.sleep(3800);
  await CHX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3400);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6, 7: step7 };

async function openChessAt(env, rec, cpuQ) {
  const { page, wait } = env;
  if (await page.getByText('スキップ').count()) await page.getByText('スキップ').click();
  await wait(300);
  await page.evaluate(({ dry, q }) => {
    window.__t3fix = 1;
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
  await page.evaluate((r) => resume({ id: 'chess', rec: r, cfg: cfg('chess'), mode: 'cpu' }), rec);
  await page.waitForFunction(() => S.screen === 'play' && view && document.querySelector('#boardwrap .t3view') && document.querySelector('#boardwrap [data-i="0"]'), null, { timeout: 60000 });
  await page.evaluate(() => { window.__calm = 0; });
  await page.waitForFunction(() => {
    const t = performance.now();
    if (!view || document.querySelector('#cutlayer .cutin') || t < turnPending || t < animUntil) window.__calm = t;
    else if (!window.__calm) window.__calm = t;
    return window.__calm && t - window.__calm > 1200;
  }, null, { timeout: 60000 });
}

(async () => {
  for (const n of Object.keys(RUN).map(Number)) {
    if (ONLY.length && !ONLY.includes(n)) continue;
    const P = PLAN[n];
    const cpuQ = P.live.filter((x) => x.seat === 1).map((x) => x.m);
    const env = await launch();
    try {
      await openChessAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `ch-v4-step${n}.mp4`), src, { live: P.live }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `ch-v4-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
