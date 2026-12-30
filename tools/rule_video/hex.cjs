// ヘックス(3D 9×9盤面)のルール動画(5 本)。局面 = hex-steps.json。出力: hx-v3-step1.mp4 〜 hx-v3-step5.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./hex-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.HXX = {});
  S.cell = (i) => document.querySelector(`#boardwrap [data-i="${i}"]`);
  S.ringCell = (id, i, o) => {
    const r = S.cell(i).getBoundingClientRect();
    const rad = Math.max(16, Math.min(r.width, r.height) * 0.54);
    T.ring(id, { page: { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: rad } }, o);
  };
  S.ringCells = (id, idxs, o) => T.ring(id, { els: idxs.map((i) => S.cell(i)), pad: 4, rr: 12 }, o);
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
  HXX.setup();
  await T.sleep(450);
  HXX.ringCells('top', [0, 8]);
  HXX.ringCells('bot', [72, 80]);
  await T.cap('石を置いて、自分の色の<em>向かい合う2つの辺</em>をつなぐゲームです');
  await T.sleep(3800);
  await T.cap('あなたは<em>赤</em>で、上の辺と下の辺をつなぎます');
  await T.sleep(3400);
  T.clear('top', 'bot');
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('相手の<em>青</em>は左と右の辺をつなぎます。先につないだ方の勝ちです');
  await T.sleep(3800);
  await HXX.end();
};

// ---- 2. 石を置く (40 → CPU 31 → 49)
const step2 = async ({ live }) => {
  HXX.setup();
  await T.sleep(450);
  const [m0, , m2] = live;
  HXX.ringCell('c0', m0.m);
  await T.cap('空いたマスを押すと、自分の色の石が置かれます');
  await T.sleep(2400);
  T.clear('c0');
  await T.cap(null);
  await HXX.put(m0.m);
  await T.sleep(350);
  await T.cap('置いた石は動かず、取られません。<em>1手ずつ交互</em>に置きます');
  await T.sleep(1500);
  await HXX.cpu();
  await T.sleep(400);
  await T.cap(null);
  await HXX.put(m2.m);
  await T.sleep(1500);
  await HXX.end();
};

// ---- 3. つながり方 (40 のとなり6マスを紹介し、49 と 32 へ伸ばす)
const step3 = async ({ live }) => {
  HXX.setup();
  await T.sleep(450);
  const [m0, , m2] = live;
  [31, 32, 39, 41, 48, 49].forEach((i, k) => HXX.ringCell('n' + k, i));
  await T.cap('1つのマスのとなりは<em>6つ</em>。となり合った自分の石がつながります');
  await T.sleep(3800);
  T.clearPrefix('n');
  HXX.ringCell('tg', m0.m);
  await T.cap('上の辺から下の辺へ、つながりを伸ばしていきます');
  await T.sleep(2200);
  T.clear('tg');
  await T.cap(null);
  await HXX.put(m0.m);
  await T.sleep(300);
  await HXX.cpu();
  await T.sleep(350);
  await HXX.put(m2.m);
  await T.sleep(1500);
  await HXX.end();
};

// ---- 4. 相手の道をふさぐ (CPU が 39 に伸ばす → 40 を先に取って止める)
const step4 = async ({ live }) => {
  HXX.setup();
  await T.sleep(450);
  const [, m1] = live;
  HXX.ringCells('bl', [36, 37, 38], { ng: true });
  await T.cap('相手の青が、左から右へ道をつなごうとしています');
  await T.sleep(2700);
  T.clear('bl');
  await T.cap(null);
  await HXX.cpu();
  await T.sleep(400);
  HXX.ringCell('blk', m1.m);
  await T.cap('相手が通りそうなマスを<em>先に取る</em>と、道をふさげます');
  await T.sleep(3000);
  T.clear('blk');
  await T.cap(null);
  await HXX.put(m1.m);
  await T.sleep(350);
  await T.cap('自分の道を伸ばしながら、相手の道も止めていきます');
  await T.sleep(3200);
  await HXX.end();
};

// ---- 5. つなぎ切ると勝ち (赤が 49 に置いて上↔下をつなぎ切る!)
const step5 = async ({ live }) => {
  HXX.setup();
  window.__holdResult = true;
  await T.sleep(450);
  const m0 = live[0];
  HXX.ringCell('win', m0.m);
  await T.cap('あと1マスで、上の辺から下の辺までつながります');
  await T.sleep(2800);
  T.clear('win');
  await T.cap(null);
  await HXX.put(m0.m);
  await T.sleep(450);
  await T.cap('まっすぐでなくてもOK。切れ目なく<em>先につないだ方</em>の勝ちです');
  await T.sleep(3800);
  await HXX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3400);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };

async function openHexAt(env, rec, cpuQ) {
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
  await page.evaluate((r) => resume({ id: 'hex', rec: r, cfg: cfg('hex'), mode: 'cpu' }), rec);
  await page.waitForFunction(() => S.screen === 'play' && view && document.querySelector('#boardwrap .t3view') && document.querySelector('#boardwrap [data-i="40"]'), null, { timeout: 60000 });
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
      await openHexAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `hx-v3-step${n}.mp4`), src, { live: P.live }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `hx-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
