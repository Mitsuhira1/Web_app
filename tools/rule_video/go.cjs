// 碁(9路盤・3D)のルール動画(5 本)。局面 = go-plan.mjs → go-steps.json。
// 出力: go-v2-step1.mp4 〜 go-v2-step5.mp4
const fs = require('fs');
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./go-steps.json');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const G = (window.GOX = {});
  G.cell = (i) => document.querySelector(`#boardwrap [data-i="${i}"]`);
  G.passBtn = () => [...document.querySelectorAll('#acts button')].find((b) => /パス/.test(b.textContent));
  G.ring = (id, i, o) => {
    const r = G.cell(i).getBoundingClientRect();
    const rad = Math.max(r.width, r.height) * 0.54;
    T.ring(id, { page: { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: rad } }, o);
  };
  G.box = (ids, pad = 6) => {
    const rs = ids.map((i) => G.cell(i).getBoundingClientRect());
    const l = Math.min(...rs.map((r) => r.left)) - pad, t = Math.min(...rs.map((r) => r.top)) - pad;
    const r2 = Math.max(...rs.map((r) => r.right)) + pad, b = Math.max(...rs.map((r) => r.bottom)) + pad;
    return { page: { x: l, y: t, w: r2 - l, h: b - t, rr: 14 } };
  };
  G.setup = () => {
    const side = document.querySelector('.side').getBoundingClientRect();
    const note = document.querySelector('#sidenote');
    const nr = note.getBoundingClientRect();
    const last = [...note.children].reduce((b, e) => Math.max(b, e.getBoundingClientRect().bottom), nr.top);
    T.capBar = null;
    T.capBox = { left: side.left + 12, top: last + 18, width: side.width - 24, maxH: side.bottom - last - 28 };
    T.avoid(['#strip .pl', '#status', '.stagehead', '.side .ops button', '#acts button']);
  };
  G.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  G.tap = async (i, ms = 740) => {
    const el = G.cell(i);
    if (!el) throw new Error('交点なし ' + i);
    const r = el.getBoundingClientRect();
    T.cursorOn();
    await T.cursorTo({ page: [r.left + r.width / 2, r.top + r.height / 2] }, ms);
    await T.sleep(200);
    const n = view.moves;
    await T.press(() => G.cell(i));
    await T.until(() => view.moves > n);
    T.cursorHide();
    await G.calm();
    await T.sleep(320);
  };
  G.pass = async () => {
    const el = G.passBtn();
    if (!el) throw new Error('パスボタンなし');
    const r = el.getBoundingClientRect();
    T.cursorOn();
    await T.cursorTo({ page: [r.left + r.width / 2, r.top + r.height / 2] }, 740);
    await T.sleep(220);
    const n = view.moves;
    await T.press(G.passBtn);
    await T.until(() => view.moves > n);
    T.cursorHide();
    await G.calm();
    await T.sleep(350);
  };
  G.cpu = async () => {
    const n = view.moves;
    window.__one = true;
    window.__hold = false;
    await T.until(() => view.moves > n);
    await G.calm();
    await T.sleep(320);
  };
  G.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(450); };
};

// ---- 1. 何をするゲーム?
const step1 = async () => {
  GOX.setup();
  await T.sleep(500);
  T.ring('bd', GOX.box([0, 8, 72, 80], 4));
  await T.cap('黒と白が交互に、線の交わる所へ石を置いて<em>陣地（地）</em>を囲むゲームです');
  await T.sleep(4500);
  T.clear('bd');
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('石で囲んだ空き（地）と、<em>取った石</em>の合計が多い方が勝ちです');
  await T.sleep(4500);
  T.clear('st');
  await T.cap('黒が先手です。一度置いた石は、取られるまで動きません');
  await T.sleep(4000);
  await GOX.end();
};

// ---- 2. 石を置く
const step2 = async ({ note }) => {
  GOX.setup();
  await T.sleep(500);
  GOX.ring('b', note.bMove);
  await T.cap('置きたい線の交わる所を押すと、そこに石が置かれます');
  await T.sleep(3600);
  T.clear('b');
  await T.cap(null);
  await GOX.tap(note.bMove);
  GOX.ring('b', note.bMove);
  await T.cap('序盤は、盤の黒い点（<em>星</em>）の近くから打つと形がまとまります');
  await T.sleep(4000);
  T.clear('b');
  await T.cap('1手ずつ交互に打ちます。次は<em style="white-space:nowrap">白の番</em>です');
  await T.sleep(1500);
  await GOX.cpu();
  await T.sleep(2400);
  await GOX.end();
};

// ---- 3. 呼吸点と石を取る
const step3 = async ({ note }) => {
  GOX.setup();
  await T.sleep(500);
  GOX.ring('tg', note.target);
  await T.cap('石の上下左右の空きを<em>「呼吸点」</em>と言います');
  await T.sleep(4000);
  GOX.ring('lb', note.capMove);
  await T.cap('白の石は呼吸点があと1つ。ここをふさぐと<em style="white-space:nowrap">石を取れます</em>');
  await T.sleep(4200);
  T.clear('tg', 'lb');
  await T.cap(null);
  await GOX.tap(note.capMove);
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('取った石（<em>アゲハマ</em>）は自分の点になり、右上の数が増えます');
  await T.sleep(4400);
  await GOX.end();
};

// ---- 4. かたまりで取る・打てない所
const step4 = async ({ note }) => {
  GOX.setup();
  await T.sleep(500);
  T.ring('gp', GOX.box(note.group, 4));
  await T.cap('上下左右につながった石は<em>1つのかたまり</em>。全部ふさぐとまとめて取れます');
  await T.sleep(4400);
  T.clear('gp');
  GOX.ring('cp', note.capMove);
  await T.sleep(900);
  T.clear('cp');
  await T.cap(null);
  await GOX.tap(note.capMove);
  await T.sleep(300);
  GOX.ring('ng', note.forbidden, { ng: true });
  await T.cap('置いたとたん自分の呼吸点がなくなる所には<em>打てません</em>');
  await T.sleep(4400);
  await T.cap('ただし、そこに打って<em>相手の石を取れる時</em>だけは置けます');
  await T.sleep(4000);
  await GOX.end();
};

// ---- 5. パスと終局・数え方
const step5 = async () => {
  GOX.setup();
  window.__holdResult = true;
  await T.sleep(500);
  T.ring('ps', { el: GOX.passBtn(), pad: 5, rr: 12 });
  await T.cap('打つ所がなくなったら、下の<em>「パス」</em>を押します');
  await T.sleep(3800);
  T.clear('ps');
  await T.cap(null);
  await GOX.pass();
  await GOX.cpu();
  await T.sleep(500);
  await T.cap('2人続けてパスすると終わりです。黒と白の四角が、それぞれの<em>地</em>です');
  await T.sleep(4600);
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('地と取った石を足し、白は後手の分<em>6目半</em>を加えて勝敗が決まります');
  await T.sleep(4800);
  await GOX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3600);
};

const STEPS = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };

async function openGoAt(env, P) {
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
  }, { dry: DRY, q: P.show.filter(([s]) => s !== 0).map(([, m]) => m) });
  await page.evaluate((rec) => resume({ id: 'go', rec, cfg: cfg('go'), mode: 'cpu' }), P.rec);
  await page.waitForFunction(() => S.screen === 'play' && view && window.T3D && T3D.on('go') && document.querySelector('#boardwrap [data-i="0"]'), null, { timeout: 60000 });
  await page.evaluate(() => { window.__calm = 0; });
  await page.waitForFunction(() => {
    const t = performance.now();
    if (!view || busy || document.querySelector('#cutlayer .cutin') || t < turnPending || t < animUntil) window.__calm = t;
    else if (!window.__calm) window.__calm = t;
    return window.__calm && t - window.__calm > 1200;
  }, null, { timeout: 120000 });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const n of Object.keys(STEPS).map(Number)) {
    if (ONLY.length && !ONLY.includes(n)) continue;
    const P = PLAN[n], env = await launch();
    try {
      await openGoAt(env, P);
      await env.page.evaluate(`(${HELP})()`);
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(STEPS[n].toString())].join(''));
      await record(env, path.join(OUT, `go-v2-step${n}.mp4`), STEPS[n].toString(), { note: P.note }, K);
    } catch (e) {
      console.log(`step${n} 失敗:`, String(e.message).split('\n').slice(0, 3).join(' '));
      try { await env.page.screenshot({ path: path.join(OUT, `go-v2-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally {
      await env.browser.close();
    }
  }
})();
