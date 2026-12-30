// Oh, No!(新カード机)のルール動画(7 本)。局面 = uno-steps.json。出力: oh-v3-step1.mp4 〜 oh-v3-step7.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./uno-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.UX = {});
  S.card = (k) => document.querySelector(`#boardwrap .hand2 [data-k="${k}"]`);
  S.btn = (txt) => [...document.querySelectorAll('#acts button')].find((b) => b.textContent.trim().includes(txt));
  S.stock = () => document.querySelector('#boardwrap .ustock[data-draw="1"]');
  S.upass = () => document.querySelector('#boardwrap .upass[data-pass="1"]') || S.btn('パス');
  S.seat = (s) => document.querySelector(`#boardwrap .tseat[data-seat="${s}"]`);
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 560) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(150); await T.press(el); };
  S.calm = async () => {
    let okAt = 0;
    await T.until(() => {
      const q = typeof cutQ !== 'undefined' && cutQ.length > 0;
      const busyNow = q || !!document.querySelector('#cutlayer .cutin') || performance.now() <= animUntil || performance.now() <= turnPending || !!document.querySelector('#sheet:not([hidden])');
      if (busyNow) { okAt = 0; return false; }
      if (!okAt) okAt = performance.now();
      return performance.now() - okAt >= 420;
    }, 30000);
  };
  S.playCard = async (k) => {
    const n = view.moves;
    await S.tap(S.card(k), 560);
    await T.sleep(240);
    const goBtn = S.btn('出す');
    if (goBtn && !goBtn.disabled) await S.tap(goBtn, 460);
    await T.until(() => view.moves > n);
    T.cursorHide();
    await S.calm();
  };
  S.openWildSheet = async (k) => {
    await S.tap(S.card(k), 560);
    await T.sleep(240);
    const goBtn = S.btn('出す');
    if (goBtn && !goBtn.disabled) await S.tap(goBtn, 460);
    await T.until(() => document.querySelector('#sheet .cpick button[data-m]'));
    T.cursorHide();
  };
  S.pickWildColor = async (m) => {
    const n = view.moves;
    const b = document.querySelector(`#sheet .cpick button[data-m="${m}"]`);
    await S.tap(b, 540);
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
  UX.setup();
  await T.sleep(450);
  T.ring('hd', { el: '#boardwrap .hand2', pad: 4, rr: 12 });
  await T.cap('4人で手札を出し合い、<em>いちばん早く0枚</em>にした人の勝ちです');
  await T.sleep(3600);
  T.clear('hd');
  T.ring('dc', { el: '#boardwrap .udisc', pad: 6, rr: 12 });
  await T.cap('場の札と<em>同じ色</em>か<em>同じ数字・記号</em>の札を順番に出します');
  await T.sleep(3600);
  await UX.end();
};

// ---- 2. 同じ色・同じ数字の札を出す (青9 → あなた青4[同色] → CPU2黄4[同数字で色変更!])
const step2 = async ({ live }) => {
  UX.setup();
  await T.sleep(450);
  const c0 = UX.card(live[0].k);
  if (c0) T.ring('c0', { el: c0, pad: 4, rr: 10 });
  T.ring('dc', { el: '#boardwrap .udisc', pad: 6, rr: 12 });
  await T.cap('場の札と<em>同じ色</em>の札を選んで「出す」を押します');
  await T.sleep(2800);
  T.clear('c0'); T.clear('dc');
  await T.cap(null);
  await UX.playCard(live[0].k);
  await T.sleep(400);
  await T.cap('<em>同じ数字</em>なら違う色でも出せて、場の色が変わります');
  await T.sleep(1000);
  await UX.cpu();
  await T.sleep(450);
  const tag = document.querySelector('#boardwrap .udisc small');
  if (tag) T.ring('cl', { el: tag, pad: 5, rr: 10 });
  await T.cap('4どうしで<em>黄</em>に色が変わりました！');
  await T.sleep(2600);
  await UX.end();
};

// ---- 3. 出せない時は引く・パス
const step3 = async () => {
  UX.setup();
  await T.sleep(450);
  const st = UX.stock();
  if (st) T.ring('st', { el: st, pad: 6, rr: 12 });
  await T.cap('出せる札がない時は、<em>山札</em>を押して1枚引きます');
  await T.sleep(2800);
  T.clear('st');
  await T.cap(null);
  const n1 = view.moves;
  await UX.tap(UX.stock(), 580);
  await T.until(() => view.moves > n1);
  T.cursorHide();
  await UX.calm();
  await T.sleep(450);
  const pb = UX.upass();
  if (pb) T.ring('pb', { el: pb, pad: 5, rr: 10 });
  await T.cap('引いた札も出せなければ、<em>「PASS」</em>で次へ回します');
  await T.sleep(2600);
  T.clear('pb');
  await T.cap(null);
  const n2 = view.moves;
  await UX.tap(UX.upass(), 540);
  await T.until(() => view.moves > n2);
  T.cursorHide();
  await UX.calm();
  await T.sleep(1000);
  await UX.end();
};

// ---- 4. スキップとリバース (あなた黄スキップ → CPU2飛び → CPU3黄リバース → 向き逆転!)
const step4 = async ({ live }) => {
  UX.setup();
  await T.sleep(450);
  const c0 = UX.card(live[0].k);
  if (c0) T.ring('c0', { el: c0, pad: 4, rr: 10 });
  await T.cap('<em>「スキップ」</em>は、次の人の番を1回飛ばします');
  await T.sleep(2600);
  T.clear('c0');
  await T.cap(null);
  await UX.playCard(live[0].k);
  await T.sleep(450);
  await T.cap('CPU 2が飛ばされました。次は<em>「リバース」</em>です');
  await T.sleep(1800);
  await T.cap(null);
  await UX.cpu();
  await T.sleep(450);
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('<em>「リバース」</em>で、番が回る向きが逆になりました');
  await T.sleep(2800);
  await UX.end();
};

// ---- 5. +2（ドロー2） (あなた赤+2 → CPU2が2枚引いて1回休み)
const step5 = async ({ live }) => {
  UX.setup();
  await T.sleep(450);
  const c0 = UX.card(live[0].k);
  if (c0) T.ring('c0', { el: c0, pad: 4, rr: 10 });
  await T.cap('<em>「+2」</em>は、次の人に2枚引かせて番も飛ばします');
  await T.sleep(2800);
  T.clear('c0');
  await T.cap(null);
  await UX.playCard(live[0].k);
  await T.sleep(450);
  const s1 = UX.seat(1);
  if (s1) T.ring('s1', { el: s1, pad: 5, rr: 12 });
  await T.cap('CPU 2が<em>2枚引き</em>、そのまま番も飛ばされました');
  await T.sleep(3000);
  await UX.end();
};

// ---- 6. ワイルドと+4 (あなたワイルドで青を選択 → CPU2が+4で赤に変更＆CPU3が4枚引く)
const step6 = async ({ live }) => {
  UX.setup();
  await T.sleep(400);
  const c0 = UX.card(live[0].k);
  if (c0) T.ring('c0', { el: c0, pad: 4, rr: 10 });
  await T.cap('<em>「ワイルド」</em>はいつでも出せて、好きな色に変えられます');
  await T.sleep(2300);
  T.clear('c0');
  await T.cap(null);
  await UX.openWildSheet(live[0].k);
  await T.sleep(300);
  T.ring('cp', { el: '#sheet .cpick', pad: 6, rr: 12 });
  await T.cap('変えたい色のボタンを押します');
  await T.sleep(1300);
  T.clear('cp');
  await T.cap(null);
  await UX.pickWildColor(live[0].m);
  await T.sleep(350);
  await T.cap('<em>「+4」</em>は色を変え、次の人に<em>4枚</em>引かせます');
  await T.sleep(1300);
  await T.cap(null);
  await UX.cpu();
  await T.sleep(400);
  const s2 = UX.seat(2);
  if (s2) T.ring('s2', { el: s2, pad: 5, rr: 12 });
  await T.cap('CPU 3が4枚引き！+4は<em>いまの色が無い時</em>だけ出せます');
  await T.sleep(2600);
  await UX.end();
};

// ---- 7. 「Oh, No!」宣言と上がり (残り2枚 → Oh, No! → 1枚 → 3CPU → 最後の1枚で勝ち!)
const step7 = async ({ live }) => {
  UX.setup();
  await T.sleep(400);
  const ob = UX.btn('Oh, No!');
  T.ring('hd', { el: '#boardwrap .hand2', pad: 4, rr: 12 });
  if (ob) T.ring('ob', { el: ob, pad: 4, rr: 10 }, { color: '#c43e2c' });
  await T.cap('残り2枚で札を出す前に、必ず<em>「Oh, No!」</em>を押します');
  await T.sleep(2400);
  T.clear('hd'); T.clear('ob');
  await T.cap(null);
  // Click Oh, No!
  const n0 = view.moves;
  await UX.tap(UX.btn('Oh, No!'), 500);
  await T.until(() => view.moves > n0);
  T.cursorHide();
  await UX.calm();
  // Play 1st of last 2 cards
  await UX.playCard(live[1].k);
  await T.sleep(300);
  await T.cap('残り<em>1枚</em>！次の番で出し切れば勝ちです');
  await T.sleep(1200);
  await T.cap(null);
  // CPUs play plain number cards briskly
  const prevCpuLen = S.set.cpuLen;
  S.set.cpuLen = '短い';
  const cpus = live.filter((x) => x.seat !== 0);
  for (let i = 0; i < cpus.length; i++) {
    await UX.cpu();
    await T.sleep(100);
  }
  S.set.cpuLen = prevCpuLen;
  const lastMv = live[live.length - 1];
  window.__holdResult = true;
  await UX.playCard(lastMv.k);
  await T.sleep(350);
  await T.cap('手札を<em>全部出し切って</em>上がりです！');
  await T.sleep(2300);
  await UX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(1800);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6, 7: step7 };

async function openUnoAt(env, rec, cpuQ) {
  const { page, wait } = env;
  if (await page.getByText('スキップ').count()) await page.getByText('スキップ').click();
  await wait(300);
  await page.evaluate(({ dry, q }) => {
    Object.assign(S.set, { speed: dry ? '速い' : 'ゆっくり', cutin: true, reduce: false, pre: true, cursor: '手番のみ', cpuLen: 'ふつう', sound: false, bgm: false });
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
  await page.evaluate((r) => resume({ id: 'uno', rec: r, cfg: cfg('uno'), mode: 'cpu' }), rec);
  await page.waitForFunction(() => S.screen === 'play' && view && document.querySelector('#boardwrap .udisc'), null, { timeout: 60000 });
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
      await openUnoAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `oh-v3-step${n}.mp4`), src, { live: P.live, meta: P.meta }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `oh-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})();
