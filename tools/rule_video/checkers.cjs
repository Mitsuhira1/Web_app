// チェッカー(3D 盤面)のルール動画(6 本)。局面 = checkers-steps.json。出力: ck-v3-step1.mp4 〜 ck-v3-step6.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./checkers-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.CKX = {});
  S.cell = (i) => document.querySelector(`#boardwrap [data-i="${i}"]`);
  S.cellRing = (id, i, o) => T.ring(id, { el: S.cell(i), pad: 2, rr: 8 }, o);
  S.rows = (r0, r1) => ({ els: [S.cell(r0 * 8), S.cell(r0 * 8 + 7), S.cell(r1 * 8), S.cell(r1 * 8 + 7)], pad: 4, rr: 10 });
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 720) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(180); await T.press(el); };
  S.pick = async (i) => { await S.tap(S.cell(i), 700); await T.sleep(380); };
  S.hop = async (i) => { await S.tap(S.cell(i), 700); await T.sleep(420); };
  S.finish = async (i) => { const n = view.moves; await S.tap(S.cell(i), 740); await T.until(() => view.moves > n); T.cursorHide(); await S.calm(); };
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
  CKX.setup();
  await T.sleep(450);
  T.ring('mine', CKX.rows(5, 7));
  T.ring('opp', CKX.rows(0, 2));
  await T.cap('手前の<em>黒があなた</em>、奥の<em>白が相手</em>のコマです');
  await T.sleep(3500);
  T.clear('mine', 'opp');
  await T.cap('相手のコマを<em>すべて取る</em>か、動けなくしたら勝ちです');
  await T.sleep(3700);
  await T.cap('コマは、<em>濃い色のマス</em>だけを使って進みます');
  await T.sleep(3200);
  await CKX.end();
};

// ---- 2. 斜めに進む (黒 42->35 → 白 21->28)
const step2 = async ({ live }) => {
  CKX.setup();
  await T.sleep(450);
  const [m0] = live;
  await T.cap('動かしたいコマを押すと、行けるマスが<em>光ります</em>');
  await T.sleep(1500);
  await CKX.pick(m0.path[0]);
  CKX.cellRing('to', m0.path[1]);
  await T.cap('ふつうのコマは<em>斜め前に1マス</em>進みます（後ろへは下がれません）');
  await T.sleep(3400);
  T.clear('to');
  await T.cap(null);
  await CKX.finish(m0.path[1]);
  await T.sleep(350);
  await T.cap('こうして<em>1手ずつ交互</em>に動かします');
  await T.sleep(1000);
  await CKX.cpu();
  await T.sleep(1700);
  await CKX.end();
};

// ---- 3. ジャンプで取る (黒 35->21 で白 28 をジャンプ取り)
const step3 = async ({ live }) => {
  CKX.setup();
  await T.sleep(450);
  const m0 = live[0];
  CKX.cellRing('w', 28);
  CKX.cellRing('to', m0.path[1]);
  await T.cap('斜め前に相手のコマがあり、その奥が空いていれば<em>飛び越えて取れます</em>');
  await T.sleep(3800);
  T.clear('w', 'to');
  await CKX.pick(m0.path[0]);
  CKX.cellRing('to2', m0.path[1]);
  await T.cap('取れる時は<em>必ず取る</em>決まりです');
  await T.sleep(2400);
  T.clear('to2');
  await T.cap(null);
  await CKX.finish(m0.path[1]);
  await T.sleep(1600);
  await CKX.end();
};

// ---- 4. 連続ジャンプ (黒 44->26->12 で白 35, 19 を連続取り)
const step4 = async ({ live }) => {
  CKX.setup();
  await T.sleep(450);
  const m0 = live[0];
  CKX.cellRing('s', m0.path[0]);
  CKX.cellRing('w1', 35);
  CKX.cellRing('w2', 19);
  await T.cap('飛んだ先からさらに相手のコマを飛べる時は、<em>続けて</em>取ります');
  await T.sleep(3600);
  T.clear('s', 'w1', 'w2');
  await T.cap(null);
  await CKX.pick(m0.path[0]);
  await CKX.hop(m0.path[1]);
  CKX.cellRing('to', m0.path[2]);
  await T.cap('途中で止めずに、続けて飛びます');
  await T.sleep(1600);
  T.clear('to');
  await T.cap(null);
  await CKX.finish(m0.path[2]);
  await T.sleep(400);
  await T.cap('1手で<em>2つ続けて</em>取りました');
  await T.sleep(2800);
  await CKX.end();
};

// ---- 5. キングになる・キングの動き (12->5 でキング成 → CPU 3->12 → キング 5->19->37 で後ろ向きジャンプ)
const step5 = async ({ live }) => {
  CKX.setup();
  await T.sleep(450);
  const [m0, , m2] = live;
  T.ring('top', CKX.rows(0, 0));
  CKX.cellRing('b', m0.path[0]);
  await T.cap('一番奥の段まで進むと、コマが2枚重なって<em>「キング」</em>になります');
  await T.sleep(3700);
  T.clear('top', 'b');
  await T.cap(null);
  await CKX.pick(m0.path[0]);
  await CKX.finish(m0.path[1]);
  await T.sleep(350);
  CKX.cellRing('k', m0.path[1]);
  await T.cap('<em>キング</em>になりました');
  await T.sleep(1600);
  T.clear('k');
  await T.cap(null);
  await CKX.cpu();
  await T.sleep(400);
  await CKX.pick(m2.path[0]);
  await T.cap('キングは<em>後ろの斜め</em>にも動いたり、飛び越えて取ったりできます');
  await T.sleep(2900);
  await T.cap(null);
  for (let k = 1; k < m2.path.length - 1; k++) await CKX.hop(m2.path[k]);
  await CKX.finish(m2.path[m2.path.length - 1]);
  await T.sleep(400);
  await T.cap('後ろ向きに続けて取りました');
  await T.sleep(2600);
  await CKX.end();
};

// ---- 6. おしまいと勝ち負け (黒 46->28 で最後の白 37 を取り勝利)
const step6 = async ({ live }) => {
  CKX.setup();
  window.__holdResult = true;
  await T.sleep(450);
  const m0 = live[0];
  const midSq = (m0.path[0] + m0.path[1]) / 2;
  CKX.cellRing('b', m0.path[0]);
  CKX.cellRing('w', midSq);
  await T.cap('相手のコマは残り<em>1つ</em>です');
  await T.sleep(2400);
  T.clear('b', 'w');
  await T.cap(null);
  await CKX.pick(m0.path[0]);
  await CKX.finish(m0.path[1]);
  await T.sleep(400);
  await T.cap('相手のコマを<em>すべて取る</em>か、動けなくしたら勝ちです');
  await T.sleep(3600);
  await CKX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3400);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6 };

async function openCheckersAt(env, rec, cpuQ) {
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
  await page.evaluate((r) => resume({ id: 'checkers', rec: r, cfg: cfg('checkers'), mode: 'cpu' }), rec);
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
      await openCheckersAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `ck-v3-step${n}.mp4`), src, { live: P.live }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `ck-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
