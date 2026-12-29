// リバーシ(3D 盤面)のルール動画(6 本)。出力: rv-v5-step1.mp4 〜 rv-v5-step6.mp4
// 局面は reversi-game.json(seed 1 の一局。黒=あなた、白=CPU)。resume() で指定手数から即座に再開する。
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const GAME = require('./reversi-game.json');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;
const E = GAME.moves; // { m, seat, pass }
const PLAN = {
  1: { upto: 0, live: [] },
  2: { upto: 0, live: [0, 1] },
  3: { upto: 26, live: [26, 27] },
  4: { upto: 2, live: [2], illegal: 20 },
  5: { upto: 45, live: [45, 46, 47] }, // CPU 63 → 黒自動パス(64) → CPU 1
  6: { upto: 59, live: [59, 60] },     // CPU 62 → 黒 9 → 終局
};

const HELP = () => {
  const S = (window.RVX = {});
  S.cell = (i) => document.querySelector(`#boardwrap [data-i="${i}"]`);
  S.stoneIdx = (v) => view.board.cells.map((c, i) => (c === v ? i : -1)).filter((i) => i >= 0);
  S.ringCell = (id, i, o) => {
    const r = S.cell(i).getBoundingClientRect();
    const rad = Math.min(r.width, r.height) * 0.48;
    T.ring(id, { page: { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: rad } }, o);
  };
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 780) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(200); await T.press(el); };
  S.myTurn = () => T.until(() => view && view.human && !busy && !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.move = async (m) => { await S.myTurn(); const n = view.moves; await S.tap(S.cell(m), 820); await T.until(() => view.moves > n); T.cursorHide(); await S.calm(); };
  S.cpu = async () => { const n = view.moves; window.__one = true; window.__hold = false; await T.until(() => view.moves > n); await S.calm(); };
  S.setup = () => {
    const note = document.querySelector('#sidenote'), side = note.closest('.side').getBoundingClientRect(), nr = note.getBoundingClientRect();
    const last = [...note.children].reduce((b, e) => Math.max(b, e.getBoundingClientRect().bottom), nr.top);
    T.capBar = null;
    T.capBox = { left: side.left + 12, top: last + 18, width: side.width - 24, maxH: side.bottom - last - 28 };
    T.avoid(['#strip .pl', '#status', '.side .ops button', '#sheet', '.stagehead']);
  };
  S.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(450); };
};

// ---- 1. 何をするゲーム?
const step1 = async () => {
  RVX.setup();
  await T.sleep(500);
  RVX.stoneIdx(1).forEach((i, k) => RVX.ringCell('b' + k, i));
  await T.cap('黒と白の石を交互に置き、相手の石をはさんで<em>裏返す</em>ゲームです');
  await T.sleep(4400);
  T.clearPrefix('b');
  RVX.stoneIdx(2).forEach((i, k) => RVX.ringCell('w' + k, i));
  await T.cap('黒があなた、白が相手の石です');
  await T.sleep(3800);
  T.clearPrefix('w');
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('最後に、盤の上で石が<em>多い方</em>の勝ちです');
  await T.sleep(4200);
  await RVX.end();
};

// ---- 2. 置き方。黒 19 を置き、白 18 が返す
const step2 = async () => {
  RVX.setup();
  await T.sleep(500);
  await T.cap('置けるマスには、うすい<em>点</em>が出ています');
  await T.sleep(3600);
  RVX.ringCell('tg', 19);
  await T.cap('相手の石をはさめるマスを押すと、石が置かれます');
  await T.sleep(2400);
  T.clear('tg');
  await T.cap(null);
  await RVX.move(19);
  await T.sleep(400);
  await T.cap('はさんだ相手の石が裏返り、次は<em style="white-space:nowrap">相手の番</em>です');
  await T.sleep(1500);
  await RVX.cpu();
  await T.sleep(2000);
  await RVX.end();
};

// ---- 3. まとめて裏返る。黒 13 は 3 方向の白を一度に裏返す
const step3 = async () => {
  RVX.setup();
  await T.sleep(500);
  RVX.ringCell('tg', 13);
  await T.cap('青い輪のマスに置くと、<em>はさめる全ての方向</em>の白が一度に裏返ります');
  await T.sleep(4300);
  T.clear('tg');
  await T.cap(null);
  await RVX.move(13);
  await T.sleep(350);
  await T.cap('縦・横・斜めの白が、<em>すべて</em>黒に裏返りました');
  await T.sleep(4200);
  await RVX.end();
};

// ---- 4. はさめないマスには置けない。20 ははさめる白が無いので置けない
const step4 = async () => {
  RVX.setup();
  await T.sleep(500);
  RVX.ringCell('ng', 20, { ng: true, dash: true });
  await T.cap('ここは<em>はさめる白が無い</em>ので置けません');
  await T.sleep(4000);
  T.clear('ng');
  RVX.ringCell('ok', 26);
  await T.cap('置ける所は、<em>点</em>で教えてくれます');
  await T.sleep(2600);
  T.clear('ok');
  await T.cap(null);
  await RVX.move(26);
  await T.sleep(800);
  await RVX.end();
};

// ---- 5. パス。CPU 63 のあと、黒は置ける所が無いので自動でパスになり CPU が続けて 1 を置く
const step5 = async () => {
  RVX.setup();
  await T.sleep(500);
  await T.cap('置ける所が無い時は<em>自動でパス</em>になり、相手がもう一度置きます');
  await T.sleep(4200);
  await T.cap(null);
  // CPU 63 → 黒自動パス(64) → CPU 1 まで通す
  window.__hold = false;
  await T.until(() => view.moves >= 48);
  window.__hold = true;
  await RVX.calm();
  await T.sleep(900);
  await T.cap('相手が2回続けて置いたあと、また<em>あなたの番</em>になります');
  await T.sleep(4000);
  await RVX.end();
};

// ---- 6. 終わりと勝敗。CPU 62 → 黒 9 で終局
const step6 = async () => {
  RVX.setup();
  window.__holdResult = true;
  await T.sleep(500);
  await T.cap('どちらも置ける所が無くなったら、<em>終わり</em>です');
  await T.sleep(3600);
  await T.cap(null);
  await RVX.cpu();
  await T.sleep(500);
  await RVX.move(9);
  await T.sleep(400);
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('石の数を比べて、<em>多い方</em>の勝ちです');
  await T.sleep(4000);
  await RVX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3600);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6 };

async function buildRec(C, upto) {
  const h = C.newMatchNamed('reversi', '', String(GAME.seed), '0', 1, 'あなた');
  for (let k = 0; k < upto; k++) C.playMove(h, E[k].m);
  const rec = C.matchRecord(h);
  C.dropMatch(h);
  return rec;
}

async function openReversiAt(env, rec, cpuQ) {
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
  await page.evaluate((r) => resume({ id: 'reversi', rec: r, cfg: cfg('reversi'), mode: 'cpu' }), rec);
  await page.waitForFunction(() => S.screen === 'play' && view && window.T3D && T3D.on('reversi') && document.querySelector('#boardwrap [data-i="0"]'), null, { timeout: 60000 });
  await page.evaluate(() => { window.__calm = 0; });
  await page.waitForFunction(() => {
    const t = performance.now();
    if (!view || document.querySelector('#cutlayer .cutin') || t < turnPending || t < animUntil) window.__calm = t;
    else if (!window.__calm) window.__calm = t;
    return window.__calm && t - window.__calm > 1200;
  }, null, { timeout: 60000 });
}

(async () => {
  const C = await import(path.join(__dirname, '../../web/pc-firebase/core/asobi-pc-core.mjs'));
  for (const n of Object.keys(RUN).map(Number)) {
    if (ONLY.length && !ONLY.includes(n)) continue;
    const P = PLAN[n];
    const rec = await buildRec(C, P.upto);
    const cpuQ = P.live.map((i) => E[i]).filter((x) => x.seat === 1 && !x.pass).map((x) => x.m);
    const env = await launch();
    try {
      await openReversiAt(env, rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(RUN[n].toString())].join(''));
      await record(env, path.join(OUT, `rv-v5-step${n}.mp4`), RUN[n].toString(), {}, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `rv-v5-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
