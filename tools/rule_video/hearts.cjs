// ハーツ(新カード机)のルール動画(6 本)。局面 = hearts-steps.json。出力: ht-v3-step1.mp4 〜 ht-v3-step6.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./hearts-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.HTX = {});
  S.card = (id) => document.querySelector(`#boardwrap [data-m="${id}"]`) || document.querySelector(`#boardwrap [data-piece="hearts-hand-${id}"]`);
  S.piece = (id) => document.querySelector(`#boardwrap [data-piece="hearts-hand-${id}"]`);
  S.passBtn = () => [...document.querySelectorAll('#acts button')].find((b) => b.textContent.includes('3枚を渡す'));
  S.stripPl = (i) => document.querySelectorAll('#strip .pl')[i];
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 580) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(150); await T.press(el); };
  S.calm = async () => {
    let okAt = 0;
    await T.until(() => {
      const q = typeof cutQ !== 'undefined' && cutQ.length > 0;
      const busyNow = q || !!document.querySelector('#cutlayer .cutin') || performance.now() <= animUntil || performance.now() <= turnPending;
      if (busyNow) { okAt = 0; return false; }
      if (!okAt) okAt = performance.now();
      return performance.now() - okAt >= 320;
    }, 25000);
  };
  S.playCard = async (id) => {
    const n = view.moves;
    await S.tap(S.card(id), 580);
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
const step1 = async ({ meta }) => {
  HTX.setup();
  await T.sleep(450);
  const hEls = meta.hearts.map((id) => HTX.piece(id)).filter(Boolean);
  if (hEls.length) T.ring('hr', { els: hEls, pad: 4, rr: 10 });
  await T.cap('ハートの札を取らないようにする、4人のゲームです');
  await T.sleep(3200);
  T.clear('hr');
  const sqEl = HTX.piece(meta.sq);
  if (sqEl) T.ring('sq', { el: sqEl, pad: 4, rr: 10 }, { color: '#c43e2c', dash: true });
  await T.cap('ハートは<em>1枚1点</em>、<em>♠のQは13点</em>の失点になります');
  await T.sleep(3400);
  T.clear('sq');
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('<em>点数が少ない人</em>が勝ち。だれかが100点以上で終了です');
  await T.sleep(3200);
  await HTX.end();
};

// ---- 2. 最初に3枚渡す
const step2 = async ({ meta }) => {
  HTX.setup();
  await T.sleep(450);
  meta.passCards.forEach((id, i) => {
    const el = HTX.piece(id);
    if (el) T.ring('p' + i, { el, pad: 3, rr: 8 });
  });
  await T.cap('はじめに手札から<em>3枚</em>選び、左の人に渡します');
  await T.sleep(2800);
  meta.passCards.forEach((_, i) => T.clear('p' + i));
  await T.cap('危ない<em>♠のQ</em>や大きいハートを渡すのが基本です');
  await T.sleep(1600);
  await T.cap(null);
  for (const id of meta.passCards) {
    const n = view.moves;
    await HTX.tap(HTX.card(id), 480);
    await T.until(() => view.moves > n);
    await T.sleep(180);
  }
  const pb = HTX.passBtn();
  T.ring('pb', { el: pb, pad: 4, rr: 10 });
  await T.sleep(450);
  T.clear('pb');
  const n0 = view.moves;
  await HTX.tap(pb, 560);
  await T.until(() => view.moves > n0);
  T.cursorHide();
  // CPU 1..3 pass moves execute briskly until play phase starts
  const oldLen = S.set.cpuLen;
  S.set.cpuLen = '短い';
  window.__hold = false;
  await T.until(() => view.board && view.board.phase === 'play', 20000);
  window.__hold = true;
  S.set.cpuLen = oldLen;
  await HTX.calm();
  await T.sleep(400);
  await T.cap('交換完了！右の人から新しい3枚が届いて対局開始です');
  await T.sleep(2800);
  await HTX.end();
};

// ---- 3. 最初のマークをそろえて出す (1トリック目: ♣2 から全員♣を出して0点)
const step3 = async ({ live }) => {
  HTX.setup();
  await T.sleep(450);
  const c2 = HTX.card(live[0].m);
  if (c2) T.ring('c2', { el: c2, pad: 4, rr: 10 });
  await T.cap('1回目は<em>♣の2</em>を持つ人から始めます');
  await T.sleep(2400);
  T.clear('c2');
  await T.cap(null);
  await HTX.playCard(live[0].m);
  await T.sleep(300);
  await T.cap('同じマークがあれば必ず出し、<em>いちばん大きい札</em>が4枚を取ります');
  for (let i = 1; i < live.length; i++) {
    await T.sleep(350);
    await HTX.cpu();
  }
  await T.sleep(600);
  await T.cap('取った札にハートも♠のQもないので、<em>0点</em>です');
  await T.sleep(2600);
  await HTX.end();
};

// ---- 4. ♠のQは13点 (あなたが♠Qを押し付けてCPUに13点入る)
const step4 = async ({ live, meta }) => {
  HTX.setup();
  await T.sleep(450);
  await T.cap('出たマークが手札に無い時は、<em>好きな札</em>を捨てられます');
  await T.sleep(2000);
  await T.cap(null);
  for (const mv of live) {
    if (mv.seat === 0) {
      await T.sleep(250);
      const sq = HTX.piece(mv.m);
      if (sq) T.ring('sq', { el: sq, pad: 4, rr: 10 }, { color: '#c43e2c', dash: true });
      await T.cap('ここで<em>♠のQ</em>を押し付けます！');
      await T.sleep(1600);
      T.clear('sq');
      await T.cap(null);
      await HTX.playCard(mv.m);
    } else {
      await T.sleep(300);
      await HTX.cpu();
    }
  }
  await T.sleep(500);
  const pl = HTX.stripPl(meta.taker);
  if (pl) T.ring('tk', { el: pl, pad: 4, rr: 10 }, { color: '#c43e2c' });
  await T.cap('♠のQを取った人に、一気に<em>13点</em>が入りました！');
  await T.sleep(3200);
  await HTX.end();
};

// ---- 5. ハートは1枚1点・ハート解禁 (ハートブレイク → 次の先頭がハート出し)
const step5 = async ({ live, meta }) => {
  HTX.setup();
  await T.sleep(450);
  await T.cap('ハートが出るまでは、ハートから先に出せません');
  await T.sleep(1600);
  for (let i = 0; i < 4; i++) {
    const mv = live[i];
    if (mv.seat === 0) {
      await T.cap(null);
      await HTX.playCard(mv.m);
    } else {
      await T.sleep(300);
      await HTX.cpu();
    }
  }
  await T.sleep(450);
  const pl = HTX.stripPl(meta.taker);
  if (pl) T.ring('tk', { el: pl, pad: 4, rr: 10 });
  await T.cap('ハートが捨てられて<em>1点</em>！これで<em>ハート解禁</em>です');
  await T.sleep(2400);
  T.clear('tk');
  const nextMv = live[4];
  if (nextMv) {
    if (nextMv.seat === 0) {
      await T.cap(null);
      await HTX.playCard(nextMv.m);
    } else {
      await HTX.cpu();
    }
    await T.sleep(400);
    await T.cap('次からは<em>ハートから先に出せる</em>ようになります');
    await T.sleep(2600);
  }
  await HTX.end();
};

// ---- 6. ラウンド終了と勝ち負け (13トリック目 → 合計点更新 → 2ラウンド目へ)
const step6 = async ({ live }) => {
  HTX.setup();
  await T.sleep(450);
  await T.cap('13回目の最後のトリックで、<em>1ラウンド終了</em>です');
  await T.sleep(1400);
  for (const mv of live) {
    if (mv.seat === 0) {
      await T.cap(null);
      await HTX.playCard(mv.m);
    } else {
      await T.sleep(300);
      await HTX.cpu();
    }
  }
  await T.until(() => view.board && view.board.roundNo >= 2, 15000);
  await HTX.calm();
  await T.sleep(500);
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('合計点が入りました。<em>いちばん点数が少ない人</em>が勝ちです');
  await T.sleep(3400);
  await HTX.end();
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6 };

async function openHeartsAt(env, rec, cpuQ) {
  const { page, wait } = env;
  if (await page.getByText('スキップ').count()) await page.getByText('スキップ').click();
  await wait(300);
  await page.evaluate(({ dry, q }) => {
    Object.assign(S.set, { speed: dry ? '速い' : 'ゆっくり', cutin: true, reduce: false, cursor: '手番のみ', cpuLen: 'ふつう', sound: false, bgm: false });
    window.__cpuQ = q.slice(); window.__hold = true; window.__one = false;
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
  }, { dry: DRY, q: cpuQ });
  await page.evaluate((r) => resume({ id: 'hearts', rec: r, cfg: cfg('hearts'), mode: 'cpu' }), rec);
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
      await openHeartsAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `ht-v3-step${n}.mp4`), src, { live: P.live, meta: P.meta }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `ht-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})();
