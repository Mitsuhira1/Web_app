// ナインメンズモリス(3D 盤面)のルール動画(7 本)。局面 = morris-steps.json。出力: mr-v3-step1.mp4 〜 mr-v3-step7.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./morris-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.MRX = {});
  const T3 = window.T3D.core;
  const viewRect = () => document.querySelector('#boardwrap .t3view').getBoundingClientRect();
  S.pt3 = (x, y, z) => {
    const r = viewRect();
    const [u, v] = T3.toRegion(T3.V(x, y, z));
    return [r.left + u * r.width, r.top + v * r.height];
  };
  S.reserveBox = (mine = true) => {
    // t3-stones.mjs morris: MF=4.2, MT=-0.62, MH=0.25, x=±(MF+0.72), z=q*(MF-0.5-k*0.9) for k=0..8
    const q = mine ? 1 : -1, x = q * (4.2 + 0.72), y = -0.62 + 0.125;
    const pts = [S.pt3(x - 0.5, y, -3.9), S.pt3(x + 0.5, y, -3.9), S.pt3(x - 0.5, y, 4.1), S.pt3(x + 0.5, y, 4.1)];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const l = Math.min(...xs) - 4, t = Math.min(...ys) - 4;
    return { page: { x: l, y: t, w: Math.max(...xs) - l + 4, h: Math.max(...ys) - t + 4, rr: 14 } };
  };
  S.node = (i) => document.querySelector(`#boardwrap [data-i="${i}"]`);
  S.ringNode = (id, i, o) => {
    const r = S.node(i).getBoundingClientRect();
    const rad = Math.max(18, Math.min(r.width, r.height) * 0.48);
    T.ring(id, { page: { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: rad } }, o);
  };
  S.ringRow = (id, idxs, o) => T.ring(id, { els: idxs.map((i) => S.node(i)), pad: 4, rr: 14 }, o);
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 720) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(180); await T.press(el); };
  S.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.act = async (i) => { const n = view.moves; await S.tap(S.node(i), 760); await T.until(() => view.moves > n); T.cursorHide(); await S.calm(); };
  S.pick = async (i) => { await S.tap(S.node(i), 700); await T.sleep(360); };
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
  MRX.setup();
  await T.sleep(450);
  MRX.ringRow('m0', [0, 1, 2]);
  await T.cap('線の上に自分のコマを<em>3つ並べる</em>ゲームです');
  await T.sleep(3400);
  await T.cap('3つ並んだ形を<em>「ミル」</em>といい、作るたびに相手のコマを1つ取れます');
  await T.sleep(3900);
  T.clear('m0');
  T.ring('res', MRX.reserveBox(true));
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('白が<em>あなた</em>、黒が<em>相手</em>。9個ずつ持って始めます');
  await T.sleep(3600);
  await MRX.end();
};

// ---- 2. コマを置く (白 0 → 黒 3 → 白 1)
const step2 = async ({ live }) => {
  MRX.setup();
  await T.sleep(450);
  const [m0, , m2] = live;
  await T.cap('はじめは空いた点に、<em>1つずつ交互</em>に置いていきます');
  await T.sleep(1900);
  await T.cap(null);
  await MRX.act(m0.m);
  await T.sleep(350);
  await MRX.cpu();
  await T.sleep(350);
  await MRX.act(m2.m);
  await T.sleep(350);
  T.ring('res', MRX.reserveBox(true));
  await T.cap('手元の<em>9個ずつ</em>をすべて置き終わるまで続きます');
  await T.sleep(3400);
  await MRX.end();
};

// ---- 3. ミルで取る (白 2 で [0,1,2] ミル → 黒 3 を取る)
const step3 = async ({ live }) => {
  MRX.setup();
  await T.sleep(450);
  const [m0, m1] = live;
  MRX.ringNode('a', 0);
  MRX.ringNode('b', 1);
  MRX.ringNode('c', m0.m);
  await T.cap('あと1つで3つ並びます。ここへ置くと…');
  await T.sleep(2600);
  T.clear('a', 'b', 'c');
  await T.cap(null);
  await MRX.act(m0.m);
  await T.sleep(400);
  MRX.ringNode('rm', m1.m - 1000);
  await T.cap('<em>ミル</em>ができました！続けて相手のコマを<em>1つ選んで取れます</em>');
  await T.sleep(3300);
  T.clear('rm');
  await T.cap(null);
  await MRX.act(m1.m - 1000);
  await T.sleep(1600);
  await MRX.end();
};

// ---- 4. コマを動かす (9個ずつ置き終わり。白 14->2 でミル → 黒 13 を取る)
const step4 = async ({ live }) => {
  MRX.setup();
  await T.sleep(450);
  const [m0, m1] = live;
  const from = Math.floor((m0.m - 100) / 24), to = (m0.m - 100) % 24;
  await T.cap('置き終わったら、線に沿って<em>となりの空いた点</em>へ動かします');
  await T.sleep(3100);
  await T.cap(null);
  await MRX.pick(from);
  MRX.ringNode('to', to);
  await T.sleep(900);
  T.clear('to');
  await MRX.act(to);
  await T.sleep(400);
  MRX.ringNode('rm', m1.m - 1000);
  await T.cap('動かしてミルができても、相手のコマを<em>1つ取れます</em>');
  await T.sleep(2600);
  T.clear('rm');
  await T.cap(null);
  await MRX.act(m1.m - 1000);
  await T.sleep(1600);
  await MRX.end();
};

// ---- 5. ミルの中は取れない (黒 [3,4,5] は不可、外の 13 だけ取れる)
const step5 = async ({ live }) => {
  MRX.setup();
  await T.sleep(450);
  const [m0, m1] = live;
  MRX.ringRow('bm', [3, 4, 5], { ng: true, dash: true });
  await T.cap('相手の黒は、ここで<em>ミル</em>を作っています');
  await T.sleep(2800);
  T.clear('bm');
  await T.cap(null);
  await MRX.act(m0.m);
  await T.sleep(400);
  MRX.ringRow('bm', [3, 4, 5], { ng: true, dash: true });
  MRX.ringNode('ok', m1.m - 1000);
  await T.cap('ミルの中のコマは<em>取れません</em>。外にあるコマだけ選べます');
  await T.sleep(3800);
  T.clear('bm', 'ok');
  await T.cap(null);
  await MRX.act(m1.m - 1000);
  await T.sleep(400);
  await T.cap('（すべてミルの中にある時だけは取れます）');
  await T.sleep(2500);
  await MRX.end();
};

// ---- 6. 残り3つで飛べる (白 0,1,22 の3つ → 22 から 2 へ飛んでミル → 黒 20 を取る)
const step6 = async ({ live }) => {
  MRX.setup();
  await T.sleep(450);
  const [m0, m1] = live;
  const from = Math.floor((m0.m - 100) / 24), to = (m0.m - 100) % 24;
  [0, 1, 22].forEach((i, k) => MRX.ringNode('w' + k, i));
  await T.cap('自分のコマが<em>残り3つ</em>になると、特別な動きができます');
  await T.sleep(3100);
  T.clearPrefix('w');
  await MRX.pick(from);
  MRX.ringNode('to', to);
  await T.cap('線に関係なく、<em>どの空いた点へも</em>飛んで動けます');
  await T.sleep(3000);
  T.clear('to');
  await T.cap(null);
  await MRX.act(to);
  await T.sleep(400);
  await MRX.act(m1.m - 1000);
  await T.sleep(1600);
  await MRX.end();
};

// ---- 7. 勝ち方 (黒残り3つ → 白 14->2 ミル → 黒 11 を取り残り2つで勝利)
const step7 = async ({ live }) => {
  MRX.setup();
  window.__holdResult = true;
  await T.sleep(450);
  const [m0, m1] = live;
  const from = Math.floor((m0.m - 100) / 24), to = (m0.m - 100) % 24;
  [16, 7, 11].forEach((i, k) => MRX.ringNode('b' + k, i));
  await T.cap('相手のコマはあと<em>3つ</em>です');
  await T.sleep(2400);
  T.clearPrefix('b');
  await T.cap(null);
  await MRX.pick(from);
  await MRX.act(to);
  await T.sleep(400);
  MRX.ringNode('rm', m1.m - 1000);
  await T.cap('相手のコマを<em>2つ以下</em>にするか、動けなくしたら勝ちです');
  await T.sleep(3000);
  T.clear('rm');
  await T.cap(null);
  await MRX.act(m1.m - 1000);
  await T.sleep(500);
  await MRX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3400);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6, 7: step7 };

async function openMorrisAt(env, rec, cpuQ) {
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
  await page.evaluate((r) => resume({ id: 'morris', rec: r, cfg: cfg('morris'), mode: 'cpu' }), rec);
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
      await openMorrisAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `mr-v3-step${n}.mp4`), src, { live: P.live }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `mr-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
