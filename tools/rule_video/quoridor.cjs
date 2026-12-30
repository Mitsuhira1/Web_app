// コリドール(3D 盤面)のルール動画(6 本)。局面 = quoridor-steps.json。出力: qd-v3-step1.mp4 〜 qd-v3-step6.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./quoridor-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.QDX = {});
  const T3 = window.T3D.core;
  const viewRect = () => document.querySelector('#boardwrap .t3view').getBoundingClientRect();
  S.pt3 = (x, y, z) => {
    const r = viewRect();
    const [u, v] = T3.toRegion(T3.V(x, y, z));
    return [r.left + u * r.width, r.top + v * r.height];
  };
  S.goalBox = (top = true) => {
    const z = top ? -4.53 : 4.53;
    const pts = [S.pt3(-4.6, 0.04, z - 0.35), S.pt3(4.6, 0.04, z - 0.35), S.pt3(-4.6, 0.04, z + 0.35), S.pt3(4.6, 0.04, z + 0.35)];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const l = Math.min(...xs) - 3, t = Math.min(...ys) - 3;
    return { page: { x: l, y: t, w: Math.max(...xs) - l + 3, h: Math.max(...ys) - t + 3, rr: 10 } };
  };
  S.pawn = (s) => document.querySelector(`#boardwrap [data-qpawn="${s}"]`);
  S.mvEl = (m) => document.querySelector(`#boardwrap [data-m="${m}"]`);
  S.hit = (x, y) => document.querySelector(`#boardwrap [data-qdhit="${x},${y}"]`);
  S.stock = () => document.querySelector('#boardwrap [data-qdstock="1"]');
  S.actBtn = (txt) => [...document.querySelectorAll('#acts button')].find((b) => b.textContent.includes(txt));
  S.ringEl = (id, el, o) => T.ring(id, { el, pad: 4, rr: 10 }, o);
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 720) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(180); await T.press(el); };
  S.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.movePawn = async (m) => {
    await S.tap(S.pawn(0), 700);
    await T.until(() => S.mvEl(m));
    await T.sleep(360);
    const n = view.moves;
    await S.tap(S.mvEl(m), 700);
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
  QDX.setup();
  await T.sleep(450);
  QDX.ringEl('p0', QDX.pawn(0));
  T.ring('gl', QDX.goalBox(true));
  await T.cap('自分の<em>赤いコマ</em>を、奥の赤い辺まで先に進めたら勝ちです');
  await T.sleep(3900);
  T.clear('p0', 'gl');
  QDX.ringEl('st', QDX.stock());
  await T.cap('番ごとに<em>「コマを進める」</em>か、横の<em>「壁を置く」</em>かを選びます');
  await T.sleep(3900);
  await QDX.end();
};

// ---- 2. コマを進める (赤 (4,7) → CPU 青 (4,1))
const step2 = async ({ live }) => {
  QDX.setup();
  await T.sleep(450);
  const [m0] = live;
  await T.cap('自分のコマを押すと、進めるマスに<em>点</em>が出ます');
  await T.sleep(1600);
  await QDX.tap(QDX.pawn(0), 700);
  await T.until(() => QDX.mvEl(m0.m));
  await T.sleep(350);
  QDX.ringEl('to', QDX.mvEl(m0.m));
  await T.cap('上下左右に<em>1マスずつ</em>進めます');
  await T.sleep(2200);
  T.clear('to');
  await T.cap(null);
  const n = view.moves;
  await QDX.tap(QDX.mvEl(m0.m), 700);
  await T.until(() => view.moves > n);
  T.cursorHide();
  await QDX.calm();
  await T.sleep(350);
  await T.cap('こうして<em>1手ずつ交互</em>に進めます');
  await T.sleep(1000);
  await QDX.cpu();
  await T.sleep(1600);
  await QDX.end();
};

// ---- 3. 壁を置いて回り道させる (溝 (3,1) を押す → 向きを変える → 戻す → 壁を置く → CPU 青が (3,1) へ回り道!)
const step3 = async () => {
  QDX.setup();
  await T.sleep(450);
  QDX.ringEl('gh', QDX.hit(3, 1));
  await T.cap('コマを進める代わりに、マスの間に<em>壁を1枚</em>置けます');
  await T.sleep(2700);
  T.clear('gh');
  await T.cap(null);
  await QDX.tap(QDX.hit(3, 1), 720);
  await T.sleep(450);
  QDX.ringEl('rot', QDX.actBtn('向きを変える'));
  await T.cap('仮の壁が出ます。<em>「向きを変える」</em>で縦と横を切り替えられます');
  await T.sleep(2500);
  T.clear('rot');
  await QDX.tap(QDX.actBtn('向きを変える'), 650);
  await T.sleep(700);
  await QDX.tap(QDX.actBtn('向きを変える'), 520);
  await T.sleep(450);
  QDX.ringEl('put', QDX.actBtn('壁を置く'));
  await T.cap('<em>「壁を置く」</em>で確定すると、相手の道をふさげます');
  await T.sleep(2400);
  T.clear('put');
  await T.cap(null);
  const n = view.moves;
  await QDX.tap(QDX.actBtn('壁を置く'), 650);
  await T.until(() => view.moves > n);
  T.cursorHide();
  await QDX.calm();
  await T.sleep(350);
  await T.cap('壁は通れないので、相手は<em>回り道</em>をするしかありません');
  await T.sleep(1200);
  await QDX.cpu();
  await T.sleep(1800);
  await QDX.end();
};

// ---- 4. 壁の置けない置き方 (交差(3,3)で赤 + 道の完全封鎖(1,0)縦で赤)
const step4 = async () => {
  QDX.setup();
  await T.sleep(450);
  await QDX.tap(QDX.hit(3, 3), 720);
  await T.sleep(450);
  await QDX.tap(QDX.actBtn('向きを変える'), 620);
  T.cursorHide();
  await T.sleep(450);
  await T.cap('壁同士を<em>重ねたり交差させたり</em>はできません（赤く表示）');
  await T.sleep(3800);
  await T.cap(null);
  await QDX.tap(QDX.hit(1, 0), 720);
  await T.sleep(400);
  await QDX.tap(QDX.actBtn('向きを変える'), 620);
  T.cursorHide();
  await T.sleep(450);
  QDX.ringEl('bp', QDX.pawn(1), { ng: true, dash: true });
  await T.cap('だれかのゴールへの道を<em>完全にふさぐ</em>置き方もできません');
  await T.sleep(4000);
  await QDX.end();
};

// ---- 5. 飛び越える (赤 (4,5) と青 (4,4) が正面 → 赤 (4,3) へ飛び越える!)
const step5 = async ({ live }) => {
  QDX.setup();
  await T.sleep(450);
  const m0 = live[0];
  QDX.ringEl('p0', QDX.pawn(0));
  QDX.ringEl('p1', QDX.pawn(1));
  await T.cap('相手のコマと隣り合った時は、その先へ<em>飛び越えられます</em>');
  await T.sleep(3300);
  T.clear('p0', 'p1');
  await QDX.tap(QDX.pawn(0), 700);
  await T.until(() => QDX.mvEl(m0.m));
  await T.sleep(350);
  QDX.ringEl('jp', QDX.mvEl(m0.m));
  await T.cap('1手で<em>2マス分</em>進めます');
  await T.sleep(2100);
  T.clear('jp');
  await T.cap(null);
  const n = view.moves;
  await QDX.tap(QDX.mvEl(m0.m), 700);
  await T.until(() => view.moves > n);
  T.cursorHide();
  await QDX.calm();
  await T.sleep(1600);
  await QDX.end();
};

// ---- 6. 勝ち方 (赤 (4,1)->(4,0) で赤い辺に到達して勝利!)
const step6 = async ({ live }) => {
  QDX.setup();
  window.__holdResult = true;
  await T.sleep(450);
  const m0 = live[0];
  T.ring('gl', QDX.goalBox(true));
  QDX.ringEl('p0', QDX.pawn(0));
  await T.cap('自分の色の<em>赤い辺</em>まで、あと1マスです');
  await T.sleep(2800);
  T.clear('gl', 'p0');
  await T.cap(null);
  await QDX.movePawn(m0.m);
  await T.sleep(400);
  await T.cap('反対側の端へ<em>先に着いた人</em>の勝ちです');
  await T.sleep(3400);
  await QDX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3400);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6 };

async function openQuoridorAt(env, rec, cpuQ) {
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
  await page.evaluate((r) => resume({ id: 'quoridor', rec: r, cfg: cfg('quoridor'), mode: 'cpu' }), rec);
  await page.waitForFunction(() => S.screen === 'play' && view && document.querySelector('#boardwrap .t3view') && document.querySelector('#boardwrap [data-qpawn="0"]'), null, { timeout: 60000 });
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
      await openQuoridorAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `qd-v3-step${n}.mp4`), src, { live: P.live }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `qd-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
