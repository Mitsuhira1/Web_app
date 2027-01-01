// 五目並べ(3D 盤面)のルール動画(5 本)。局面 = gomoku-steps.json。出力: gm-v3-step1.mp4 〜 gm-v3-step5.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./gomoku-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.GMX = {});
  S.cell = (i) => document.querySelector(`#boardwrap [data-i="${i}"]`);
  S.ringCell = (id, i, o) => {
    const r = S.cell(i).getBoundingClientRect();
    const rad = Math.max(14, Math.min(r.width, r.height) * 0.52);
    T.ring(id, { page: { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: rad } }, o);
  };
  S.ringLine = (id, idxs, o) => T.ring(id, { els: idxs.map((i) => S.cell(i)), pad: 4, rr: 12 }, o);
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 720) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(180); await T.press(el); };
  S.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.put = async (i) => { const n = view.moves; await S.tap(S.cell(i), 760); await T.until(() => view.moves > n); T.cursorHide(); await S.calm(); };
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
  GMX.setup();
  await T.sleep(450);
  await T.cap('黒と白の石を交互に置き、先に<em>5つ並べた方</em>の勝ちです');
  await T.sleep(3600);
  GMX.ringLine('ln', [110, 111, 112, 113, 114]);
  await T.cap('<em>縦・横・斜め</em>のどれでも5つ並べば勝ちになります');
  await T.sleep(3800);
  T.clear('ln');
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('黒が<em>あなた</em>、白が<em>相手</em>の石です');
  await T.sleep(3400);
  await GMX.end();
};

// ---- 2. 石を置く (黒 112 → 白 113 → 黒 97)
const step2 = async ({ live }) => {
  GMX.setup();
  await T.sleep(450);
  const [m0, , m2] = live;
  GMX.ringCell('c0', m0.m);
  await T.cap('線が交わる<em>「交点」</em>を押すと、石が置かれます');
  await T.sleep(2200);
  T.clear('c0');
  await T.cap(null);
  await GMX.put(m0.m);
  await T.sleep(350);
  await T.cap('置いた石は動かせません。<em>1手ずつ交互</em>に置きます');
  await T.sleep(1300);
  await GMX.cpu();
  await T.sleep(400);
  await T.cap(null);
  await GMX.put(m2.m);
  await T.sleep(1600);
  await GMX.end();
};

// ---- 3. 相手の四を止める (白 128 で4並び → 黒 129 で止める)
const step3 = async ({ live }) => {
  GMX.setup();
  await T.sleep(450);
  const [, m1] = live;
  GMX.ringLine('w3', [125, 126, 127]);
  await T.cap('相手の白が並んでいます。このままもう1つ置かれると…');
  await T.sleep(2600);
  T.clear('w3');
  await T.cap(null);
  await GMX.cpu();
  await T.sleep(400);
  GMX.ringLine('w4', [125, 126, 127, 128], { ng: true });
  GMX.ringCell('blk', m1.m);
  await T.cap('<em>4つ並んだら</em>、空いている端をふさいで5つ目を止めます');
  await T.sleep(3400);
  T.clear('w4', 'blk');
  await T.cap(null);
  await GMX.put(m1.m);
  await T.sleep(350);
  await T.cap('両端が空いた4つは止めきれないので、<em>3つのうち</em>に止めるのがコツです');
  await T.sleep(3900);
  await GMX.end();
};

// ---- 4. 5つ並べて勝ち (黒 144 で斜め5つ並び勝利)
const step4 = async ({ live }) => {
  GMX.setup();
  window.__holdResult = true;
  await T.sleep(450);
  const m0 = live[0];
  [80, 96, 112, 128].forEach((i, k) => GMX.ringCell('d' + k, i));
  GMX.ringCell('win', m0.m);
  await T.cap('斜めに黒が4つ並んでいます。ここに置くと…');
  await T.sleep(2900);
  T.clearPrefix('d');
  T.clear('win');
  await T.cap(null);
  await GMX.put(m0.m);
  await T.sleep(450);
  await T.cap('縦・横・斜めのどれかで<em>5つ並べば勝ち</em>です（斜めは見落としやすい並び）');
  await T.sleep(3900);
  await GMX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3400);
};

// ---- 5. 長連は勝ちにならない (黒 112 で6連 → 終わらず白 97 が続く)
const step5 = async ({ live }) => {
  GMX.setup();
  await T.sleep(450);
  const [m0] = live;
  GMX.ringLine('l1', [109, 110, 111]);
  GMX.ringLine('l2', [113, 114]);
  GMX.ringCell('mid', m0.m);
  await T.cap('真ん中に置くと、黒が<em>6つ</em>つながります');
  await T.sleep(2900);
  T.clear('l1', 'l2', 'mid');
  await T.cap(null);
  await GMX.put(m0.m);
  await T.sleep(400);
  GMX.ringLine('ng6', [109, 110, 111, 112, 113, 114], { ng: true, dash: true });
  await T.cap('6つ以上つながる<em>「長連」</em>は勝ちになりません。ちょうど<em>5つ</em>の時だけ勝ちです');
  await T.sleep(4300);
  T.clear('ng6');
  await T.cap('勝ちにならないので、そのまま対局が続きます');
  await T.sleep(1000);
  await GMX.cpu();
  await T.sleep(1800);
  await GMX.end();
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };

async function openGomokuAt(env, rec, cpuQ) {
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
  await page.evaluate((r) => resume({ id: 'gomoku', rec: r, cfg: cfg('gomoku'), mode: 'cpu' }), rec);
  await page.waitForFunction(() => S.screen === 'play' && view && document.querySelector('#boardwrap .t3view') && document.querySelector('#boardwrap [data-i="112"]'), null, { timeout: 60000 });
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
      await openGomokuAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `gm-v3-step${n}.mp4`), src, { live: P.live }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `gm-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
