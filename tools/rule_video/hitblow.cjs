// ヒット＆ブロー(3D 盤面)のルール動画(5 本)。局面 = hitblow-steps.json。出力: hb-v3-step1.mp4 〜 hb-v3-step5.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./hitblow-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.HBX = {});
  S.tile = (d) => document.querySelector(`#boardwrap [data-tl="${d}"]`);
  S.slot = (i) => document.querySelector(`#boardwrap [data-sl="${i}"]`);
  S.okBtn = () => [...document.querySelectorAll('#acts button')].find((b) => b.textContent.includes('決定'));
  S.ringEl = (id, el, o) => T.ring(id, { el, pad: 4, rr: 10 }, o);
  S.ringEls = (id, els, o) => T.ring(id, { els, pad: 5, rr: 12 }, o);
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 560) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(140); await T.press(el); };
  S.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.enter = async (digits, fast = false) => {
    for (const d of digits) {
      await S.tap(S.tile(d), fast ? 320 : 460);
      await T.sleep(fast ? 80 : 160);
    }
    await T.sleep(fast ? 160 : 240);
    const n = view.moves;
    await S.tap(S.okBtn(), fast ? 420 : 600);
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
  HBX.setup();
  await T.sleep(450);
  const labs = [...document.querySelectorAll('#boardwrap .hb3-lab')];
  if (labs[0]) HBX.ringEl('l0', labs[0]);
  await T.cap('お互いに<em>4桁の秘密の数</em>を決め、相手の数を先に当てるゲームです');
  await T.sleep(3800);
  T.clear('l0');
  const key = document.querySelector('#boardwrap .hb3-key');
  if (key) HBX.ringEl('ky', key);
  await T.cap('予想するたびに、赤と白の<em>ピン</em>でヒントがもらえます');
  await T.sleep(3600);
  T.clear('ky');
  HBX.ringEls('tr', [HBX.tile(1), HBX.tile(5), HBX.tile(6), HBX.tile(0)]);
  await T.cap('右の数字の札をわくに並べて<em>「決定」</em>で予想します');
  await T.sleep(3500);
  await HBX.end();
};

// ---- 2. 自分の秘密の数を決める (1,3,5,7 を入れて決定 → CPU も秘密の数を決定)
const step2 = async ({ live }) => {
  HBX.setup();
  await T.sleep(450);
  const [m0] = live;
  HBX.ringEls('in', [HBX.slot(0), HBX.slot(3)]);
  await T.cap('最初に、自分の<em>秘密の数</em>を4桁決めます（同じ数字は使えません）');
  await T.sleep(3200);
  T.clear('in');
  await T.cap(null);
  await HBX.enter(m0.digits);
  await T.sleep(350);
  await T.cap('決めた数は相手に見えません。相手も秘密の数を決めます');
  await T.sleep(1000);
  await HBX.cpu();
  await T.sleep(1800);
  await HBX.end();
};

// ---- 3. 予想とヒット／ブロー (2,4,8,0 を予想 → 2ヒット赤ピン2本・1ブロー白ピン1本)
const step3 = async ({ live }) => {
  HBX.setup();
  await T.sleep(450);
  const [m0] = live;
  await T.cap('相手の数を予想して、4枚の札を並べて<em>「決定」</em>を押します');
  await T.sleep(2000);
  await T.cap(null);
  await HBX.enter(m0.digits);
  await T.sleep(450);
  const key = document.querySelector('#boardwrap .hb3-key');
  if (key) HBX.ringEl('ky', key);
  await T.cap('赤ピンが<em>ヒット</em>（数字も場所も一致）、白ピンが<em>ブロー</em>（数字だけ一致）です');
  await T.sleep(4200);
  T.clear('ky');
  await T.cap('どの桁が合っているかは分からず、ピンの<em>本数だけ</em>がヒントです');
  await T.sleep(3600);
  await HBX.end();
};

// ---- 4. 相手の番と記録 (CPU 1390 → あなたが記録を見て 2460 を予想!)
const step4 = async ({ live }) => {
  HBX.setup();
  await T.sleep(450);
  const [, m1] = live;
  const labs = [...document.querySelectorAll('#boardwrap .hb3-lab')];
  if (labs[1]) HBX.ringEl('l1', labs[1]);
  await T.cap('相手もあなたの数を予想し、右の板に<em>記録</em>が残ります');
  await T.sleep(2400);
  T.clear('l1');
  await T.cap(null);
  await HBX.cpu();
  await T.sleep(450);
  await T.cap('前のピンのヒントから数字を絞り、次の予想を入れます');
  await T.sleep(2200);
  await T.cap(null);
  await HBX.enter(m1.digits);
  await T.sleep(1600);
  await HBX.end();
};

// ---- 5. 4ヒットで正解 (2468 で4ヒット → CPU 最後の1回 1359 外れ → 秘密の札が表になり勝利!)
const step5 = async ({ live }) => {
  HBX.setup();
  await T.sleep(350);
  const [m0] = live;
  await T.cap('記録から絞った4桁で、正解をねらいます');
  await T.sleep(1400);
  await T.cap(null);
  await HBX.enter(m0.digits, true);
  await T.sleep(300);
  await T.cap('赤ピン4本の<em>4ヒットで正解</em>！後手にも同じ回数になるよう最後の1回があります');
  await T.sleep(3000);
  await T.cap(null);
  window.__holdResult = true;
  await HBX.cpu();
  await T.sleep(300);
  await T.cap('相手が外れれば<em>あなたの勝ち</em>。伏せていた秘密の数が表になります');
  await T.sleep(2800);
  await HBX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(2200);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };

async function openHitblowAt(env, rec, cpuQ) {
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
  await page.evaluate((r) => resume({ id: 'hitblow', rec: r, cfg: cfg('hitblow'), mode: 'cpu' }), rec);
  await page.waitForFunction(() => S.screen === 'play' && view && document.querySelector('#boardwrap .t3view') && document.querySelector('#boardwrap [data-tl="1"]'), null, { timeout: 60000 });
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
      await openHitblowAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `hb-v3-step${n}.mp4`), src, { live: P.live }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `hb-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
