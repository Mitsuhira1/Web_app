// クアルト(3D 盤面)のルール動画(5 本)。局面 = quarto-steps.json。出力: qt-v3-step1.mp4 〜 qt-v3-step5.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./quarto-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.QTX = {});
  S.cell = (i) => document.querySelector(`#boardwrap [data-quarto-cell="${i}"]`);
  S.rack = (i) => document.querySelector(`#boardwrap [data-quarto-rack="${i}"]`);
  S.chosen = () => document.querySelector('#boardwrap [data-quarto-chosen="1"]');
  S.ringEl = (id, el, o) => T.ring(id, { el, pad: 4, rr: 10 }, o);
  S.ringEls = (id, els, o) => T.ring(id, { els, pad: 4, rr: 12 }, o);
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 720) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(180); await T.press(el); };
  S.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.act = async (el) => { const n = view.moves; await S.tap(el, 760); await T.until(() => view.moves > n); T.cursorHide(); await S.calm(); };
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
  QTX.setup();
  await T.sleep(450);
  QTX.ringEls('bd', [QTX.cell(0), QTX.cell(3), QTX.cell(12), QTX.cell(15)]);
  await T.cap('16個の駒を盤に置き、<em>4つ1列</em>に並べるゲームです');
  await T.sleep(3600);
  T.clear('bd');
  QTX.ringEls('l', [0, 2, 12, 14].map((i) => QTX.rack(i)));
  QTX.ringEls('r', [1, 3, 13, 15].map((i) => QTX.rack(i)));
  await T.cap('駒には<em>色・高さ・形・穴</em>の4つの特徴があります');
  await T.sleep(3600);
  T.clear('l', 'r');
  await T.cap('並んだ4つに<em>同じ特徴が1つでも</em>あれば勝ち。ただし置く駒は<em>相手</em>が選びます');
  await T.sleep(4200);
  await QTX.end();
};

// ---- 2. 駒を渡す (最初の番: 駒 2 を渡す → CPU がマス 5 に置く)
const step2 = async ({ live }) => {
  QTX.setup();
  await T.sleep(450);
  const [m0] = live;
  QTX.ringEl('rk', QTX.rack(m0.m));
  await T.cap('最初の番は、相手に渡す駒を<em>1つ選ぶ</em>だけです');
  await T.sleep(2800);
  T.clear('rk');
  await T.cap(null);
  await QTX.act(QTX.rack(m0.m));
  await T.sleep(350);
  await T.cap('選んだ駒は相手のまるい台へ移り、<em>相手が盤に置きます</em>');
  await T.sleep(1500);
  await QTX.cpu();
  await T.sleep(1800);
  await QTX.end();
};

// ---- 3. 駒を置く (渡された駒 9 をマス 6 に置き、次に駒 4 を相手へ渡す)
const step3 = async ({ live }) => {
  QTX.setup();
  await T.sleep(450);
  const [m0, m1] = live;
  QTX.ringEl('ch', QTX.chosen());
  await T.cap('相手から渡された駒は、手前の<em>まるい台</em>に立ちます');
  await T.sleep(2900);
  T.clear('ch');
  QTX.ringEl('tg', QTX.cell(m0.m));
  await T.cap('盤の好きな穴を押して、その駒を置きます');
  await T.sleep(2200);
  T.clear('tg');
  await T.cap(null);
  await QTX.act(QTX.cell(m0.m));
  await T.sleep(350);
  QTX.ringEl('nx', QTX.rack(m1.m));
  await T.cap('置いたら、今度は自分が<em>相手に渡す駒</em>を選びます');
  await T.sleep(2400);
  T.clear('nx');
  await T.cap(null);
  await QTX.act(QTX.rack(m1.m));
  await T.sleep(1500);
  await QTX.end();
};

// ---- 4. 危ない駒は渡さない (上段に「高い」駒が3つ! 高い駒 15 はNG、低い駒 1 を渡して防ぐ)
const step4 = async ({ live }) => {
  QTX.setup();
  await T.sleep(450);
  const [m0] = live;
  QTX.ringEls('row', [QTX.cell(0), QTX.cell(1), QTX.cell(2)]);
  await T.cap('上の段に<em>「高い」</em>駒が3つ並んでいます');
  await T.sleep(2900);
  QTX.ringEl('ng', QTX.rack(15), { ng: true, dash: true });
  await T.cap('ここで高い駒を渡すと、相手が置いて<em>勝ってしまいます</em>');
  await T.sleep(3500);
  T.clear('row', 'ng');
  QTX.ringEl('ok', QTX.rack(m0.m));
  await T.cap('特徴が合わない<em>「低い」</em>駒を選んで渡します');
  await T.sleep(2600);
  T.clear('ok');
  await T.cap(null);
  await QTX.act(QTX.rack(m0.m));
  await T.sleep(300);
  await QTX.cpu();
  await T.sleep(1800);
  await QTX.end();
};

// ---- 5. そろえて勝ち (斜めに濃い木が3つ＋渡された濃い木 15 をマス 15 へ置いて勝利!)
const step5 = async ({ live }) => {
  QTX.setup();
  window.__holdResult = true;
  await T.sleep(450);
  const m0 = live[0];
  [0, 5, 10].forEach((i, k) => QTX.ringEl('d' + k, QTX.cell(i)));
  QTX.ringEl('ch', QTX.chosen());
  await T.cap('斜めに<em>濃い木</em>が3つ並び、渡された駒も濃い木です');
  await T.sleep(3400);
  T.clearPrefix('d');
  T.clear('ch');
  QTX.ringEl('win', QTX.cell(m0.m));
  await T.cap('ここに置くと、<em>同じ特徴が4つ</em>そろいます！');
  await T.sleep(2400);
  T.clear('win');
  await T.cap(null);
  await QTX.act(QTX.cell(m0.m));
  await T.sleep(500);
  await T.cap('縦・横・斜めの1列で特徴が1つでもそろえば、<em>置いた人</em>の勝ちです');
  await T.sleep(3900);
  await QTX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3400);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };

async function openQuartoAt(env, rec, cpuQ) {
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
  await page.evaluate((r) => resume({ id: 'quarto', rec: r, cfg: cfg('quarto'), mode: 'cpu' }), rec);
  await page.waitForFunction(() => S.screen === 'play' && view && document.querySelector('#boardwrap .t3view') && document.querySelector('#boardwrap [data-quarto-cell="0"]'), null, { timeout: 60000 });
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
      await openQuartoAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `qt-v3-step${n}.mp4`), src, { live: P.live }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `qt-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
