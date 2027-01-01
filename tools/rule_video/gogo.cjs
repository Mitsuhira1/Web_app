// 5五将棋(3D 盤面)のルール動画(6 本)。局面 = gogo-steps.json。出力: gg-v3-step1.mp4 〜 gg-v3-step6.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./gogo-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.GGX = {});
  const T3 = window.T3D.core;
  const viewRect = () => document.querySelector('#boardwrap .t3view').getBoundingClientRect();
  S.pt3 = (x, y, z) => {
    const r = viewRect();
    const [u, v] = T3.toRegion(T3.V(x, y, z));
    return [r.left + u * r.width, r.top + v * r.height];
  };
  S.komadaiBox = (mine = true) => {
    // t3-shogi.mjs STAND[5]: DW=2.06, DD=3.3, CH=1.09
    const sg = mine ? 1 : -1;
    const sx = (5 / 2 + 0.5 + 0.26 + 2.06 / 2) * sg;
    const sz = (2.5 * 1.09 + 0.5 - 3.3 / 2 - 0.1) * sg;
    const hw = 2.06 / 2, hd = 3.3 / 2;
    const pts = [S.pt3(sx - hw, 0, sz - hd), S.pt3(sx + hw, 0, sz - hd), S.pt3(sx - hw, 0, sz + hd), S.pt3(sx + hw, 0, sz + hd)];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const l = Math.min(...xs) - 5, t = Math.min(...ys) - 5;
    return { page: { x: l, y: t, w: Math.max(...xs) - l + 5, h: Math.max(...ys) - t + 5, rr: 14 } };
  };
  S.cell = (i) => document.querySelector(`#boardwrap [data-i="${i}"]`);
  S.hand = (k) => [...document.querySelectorAll(`#boardwrap [data-hand="${k}"]`)].find((e) => !e.closest('.komadai.top'));
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 720) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(180); await T.press(el); };
  S.pick = async (mv) => { await S.tap(mv.from >= 25 ? S.hand(mv.from - 25) : S.cell(mv.from)); await T.sleep(340); };
  S.to = async (mv) => { const n = view.moves; await S.tap(S.cell(mv.to), 760); await T.until(() => view.moves > n || document.querySelector('#sheet')); };
  S.press = async (sel) => { const n = view.moves; await S.tap(document.querySelector(sel), 680); await T.until(() => view.moves > n); };
  S.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.cpu = async () => { const n = view.moves; window.__one = true; window.__hold = false; await T.until(() => view.moves > n); await S.calm(); };
  S.cellRing = (id, i, o) => T.ring(id, { el: S.cell(i), pad: 2, rr: 8 }, o);
  S.rows = (r0, r1) => ({ els: [S.cell(r0 * 5), S.cell(r0 * 5 + 4), S.cell(r1 * 5), S.cell(r1 * 5 + 4)], pad: 4, rr: 10 });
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
  GGX.setup();
  await T.sleep(450);
  GGX.cellRing('ok', 0);
  await T.cap('たてよこ5マスの小さな将棋です。相手の<em>「玉」</em>を逃げられなくしたら勝ちです');
  await T.sleep(3900);
  T.clear('ok');
  T.ring('mine', GGX.rows(3, 4));
  T.ring('opp', GGX.rows(0, 1));
  await T.cap('上向きの駒が<em>あなた</em>、逆さまが<em>相手</em>の駒です');
  await T.sleep(3500);
  T.clear('mine', 'opp');
  await T.sleep(200);
  T.ring('dai', GGX.komadaiBox(true));
  await T.cap('取った駒は右の<em>駒台</em>に置かれ、自分の駒として使えます');
  await T.sleep(3800);
  await GGX.end();
};

// ---- 2. 駒の動かし方 (歩 19->14 → CPU 5->10 → 角 21->13)
const step2 = async ({ live }) => {
  GGX.setup();
  await T.sleep(450);
  const [m0, , m2] = live;
  await T.cap('動かしたい駒を押すと、行けるマスが<em>光ります</em>');
  await T.sleep(1500);
  await GGX.pick(m0);
  GGX.cellRing('tg', m0.to);
  await T.cap('<em>歩</em>は前へ1マス進みます');
  await T.sleep(1900);
  T.clear('tg');
  await T.cap(null);
  await GGX.to(m0);
  T.cursorHide();
  await GGX.calm();
  await T.sleep(350);
  await T.cap('こうして<em>1手ずつ交互</em>に指します');
  await T.sleep(1000);
  await GGX.cpu();
  await T.sleep(400);
  await GGX.pick(m2);
  GGX.cellRing('tg2', m2.to);
  await T.cap('<em>角</em>は斜めにどこまでも進めます');
  await T.sleep(2000);
  T.clear('tg2');
  await T.cap(null);
  await GGX.to(m2);
  T.cursorHide();
  await GGX.calm();
  await T.sleep(350);
  T.ring('lb', { el: '[data-list]', pad: 3, rr: 12 });
  await T.cap('ほかの駒の動きは<em>「駒の一覧」</em>で見られます');
  await T.sleep(3000);
  await GGX.end();
};

// ---- 3. 駒を取る (角 21->9 で相手角を取る)
const step3 = async ({ live }) => {
  GGX.setup();
  await T.sleep(450);
  const m0 = live[0];
  GGX.cellRing('t', m0.to);
  await T.cap('相手の駒があるマスへ動くと、その駒を<em>取れます</em>');
  await T.sleep(3000);
  T.clear('t');
  await T.cap(null);
  await GGX.pick(m0);
  await T.sleep(450);
  await GGX.to(m0);
  T.cursorHide();
  await GGX.calm();
  await T.sleep(400);
  T.ring('dai', GGX.komadaiBox(true));
  await T.cap('取った駒は駒台に移り、自分の<em>「持ち駒」</em>になります');
  await T.sleep(3600);
  await GGX.end();
};

// ---- 4. 持ち駒を打つ (歩 26->12 → CPU 2->7)
const step4 = async ({ live }) => {
  GGX.setup();
  await T.sleep(450);
  const m0 = live[0];
  T.ring('hk', { el: GGX.hand(m0.from - 25), pad: 4, rr: 10 });
  await T.cap('持ち駒は、自分の番に空いたマスへ<em>「打つ」</em>ことができます');
  await T.sleep(3300);
  T.clear('hk');
  await GGX.pick(m0);
  await T.sleep(400);
  await T.cap('歩は自分の歩がない縦の列にだけ打てます（同じ列の<em>「二歩」</em>は反則）');
  await T.sleep(4100);
  await T.cap(null);
  await GGX.to(m0);
  T.cursorHide();
  await GGX.calm();
  await T.sleep(350);
  await T.cap('打つと1手を使い、次は<em>相手の番</em>になります');
  await T.sleep(1000);
  await GGX.cpu();
  await T.sleep(1600);
  await GGX.end();
};

// ---- 5. 成る (敵陣は奥の1段だけ。角 9->3+)
const step5 = async ({ live }) => {
  GGX.setup();
  await T.sleep(450);
  const m0 = live[0];
  T.ring('camp', GGX.rows(0, 0));
  await T.cap('5五将棋では、相手の一番奥の<em>1段だけ</em>が「敵陣」です');
  await T.sleep(3600);
  T.clear('camp');
  await T.cap(null);
  await GGX.pick(m0);
  await T.sleep(450);
  await GGX.to(m0);
  await T.until(() => document.querySelector('#sheet [data-y]'));
  await T.sleep(400);
  await T.cap('敵陣に入ると<em>「成る」</em>を選べます');
  await T.sleep(1800);
  await T.cap(null);
  await GGX.press('#sheet [data-y]');
  T.cursorHide();
  await GGX.calm();
  await T.sleep(400);
  GGX.cellRing('um', m0.to);
  await T.cap('裏返って強くなります。角は<em>「馬」</em>になり縦横1マスも動けます');
  await T.sleep(3900);
  await GGX.end();
};

// ---- 6. 王手と詰み (馬 4->12 王手 → CPU 玉 0->1 → 飛打 32->0 詰み)
const step6 = async ({ live }) => {
  GGX.setup();
  await T.sleep(450);
  const [m0, m1, m2] = live;
  await T.cap('馬を動かして、相手の玉をねらいます');
  await T.sleep(1500);
  await T.cap(null);
  await GGX.pick(m0);
  await T.sleep(400);
  await GGX.to(m0);
  T.cursorHide();
  await T.until(() => document.querySelector('#cutlayer .cutin'));
  await GGX.calm();
  await T.sleep(400);
  await T.cap('次に玉を取れる状態が<em>「王手」</em>。必ず防がなければいけません');
  await T.sleep(3600);
  await T.cap(null);
  await GGX.cpu();
  await T.sleep(500);
  window.__holdResult = true;
  await T.cap('持ち駒の飛車を、玉のとなりに打ちます');
  await T.sleep(1600);
  await T.cap(null);
  await GGX.pick(m2);
  await T.sleep(400);
  await GGX.to(m2);
  T.cursorHide();
  await GGX.calm();
  await T.sleep(400);
  GGX.cellRing('ok', m1.to);
  await T.cap('どこへ逃げても取られる<em>「詰み」</em>。詰ませた方の勝ちです');
  await T.sleep(3900);
  await GGX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3400);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6 };

async function openGogoAt(env, rec, cpuQ) {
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
  await page.evaluate((r) => resume({ id: 'gogo', rec: r, cfg: cfg('gogo'), mode: 'cpu' }), rec);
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
      await openGogoAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `gg-v3-step${n}.mp4`), src, { live: P.live }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `gg-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
