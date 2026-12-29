// チャイニーズチェッカー(3D 盤面)のルール動画(5 本)。局面 = chinese-plan.mjs → chinese-steps.json。
// 出力: chx-v2-step1.mp4 〜 chx-v2-step5.mp4
const fs = require('fs');
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./chinese-steps.json');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const C = (window.CX = {});
  C.cell = (i) => document.querySelector(`#boardwrap [data-i="${i}"]`);
  C.ring = (id, i, o) => {
    const r = C.cell(i).getBoundingClientRect();
    const rad = Math.max(r.width, r.height) * 0.56;
    T.ring(id, { page: { cx: r.left + r.width / 2, cy: r.top + r.height / 2, r: rad } }, o);
  };
  C.campBox = (ids, pad = 6) => {
    const rs = ids.map((i) => C.cell(i).getBoundingClientRect());
    const l = Math.min(...rs.map((r) => r.left)) - pad, t = Math.min(...rs.map((r) => r.top)) - pad;
    const r2 = Math.max(...rs.map((r) => r.right)) + pad, b = Math.max(...rs.map((r) => r.bottom)) + pad;
    return { page: { x: l, y: t, w: r2 - l, h: b - t, rr: 16 } };
  };
  C.campIds = (campIdx) => {
    const pts = view.board.pts;
    return pts.map((pt, i) => {
      const [q, r] = pt, s = -q - r;
      const k = [r > 4, q < -4, s > 4, r < -4, q > 4, s < -4].indexOf(true);
      return k === campIdx ? i : -1;
    }).filter((i) => i >= 0);
  };
  C.setup = () => {
    const side = document.querySelector('.side').getBoundingClientRect();
    const note = document.querySelector('#sidenote');
    const nr = note.getBoundingClientRect();
    const last = [...note.children].reduce((b, e) => Math.max(b, e.getBoundingClientRect().bottom), nr.top);
    T.capBar = null;
    T.capBox = { left: side.left + 12, top: last + 18, width: side.width - 24, maxH: side.bottom - last - 28 };
    T.avoid(['#strip .pl', '#status', '.stagehead', '.side .ops button']);
  };
  C.tap = async (i, ms = 750) => {
    const el = C.cell(i);
    if (!el) throw new Error('穴なし ' + i);
    const r = el.getBoundingClientRect();
    T.cursorOn();
    await T.cursorTo({ page: [r.left + r.width / 2, r.top + r.height / 2] }, ms);
    await T.sleep(220);
    await T.press(() => C.cell(i));
  };
  C.move = async (from, to) => {
    await C.tap(from, 750);
    await T.sleep(450);
    const n = view.moves;
    await C.tap(to, 800);
    await T.until(() => view.moves > n);
    await T.sleep(200);
    T.cursorHide();
  };
  C.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  C.cpu = async () => {
    const n = view.moves;
    window.__one = true;
    window.__hold = false;
    await T.until(() => view.moves > n);
    await C.calm();
  };
  C.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(450); };
};

// ---- 1. 何をするゲーム?
const step1 = async () => {
  CX.setup();
  await T.sleep(500);
  const mine = CX.campBox(CX.campIds(0)), opp = CX.campBox(CX.campIds(3));
  T.ring('m', mine);
  await T.cap('自分の<em>10個の玉</em>を、向かいの陣地へ運ぶゲームです');
  await T.sleep(4200);
  T.ring('o', opp);
  const mc = [mine.page.x + mine.page.w / 2, mine.page.y - 6], oc = [opp.page.x + opp.page.w / 2, opp.page.y + opp.page.h + 10];
  T.arrow('dir', `M ${mc[0]} ${mc[1]} L ${oc[0]} ${oc[1]}`, { page: true, w: 8 });
  await T.cap('先に<em>全部</em>を向かいの陣地へ入れた人が勝ちです');
  await T.sleep(4500);
  T.clear('m', 'o', 'dir');
  await T.sleep(260);
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('2人で<em>1手ずつ交互</em>に、玉を1個動かします');
  await T.sleep(4100);
  await CX.end();
};

// ---- 2. となりへ1つ進む
const step2 = async ({ note }) => {
  CX.setup();
  await T.sleep(500);
  CX.ring('f', note.from);
  await T.cap('動かしたい玉を押すと、行ける穴に<em>点</em>が出ます');
  await T.sleep(1400);
  T.clear('f');
  await CX.tap(note.from);
  await T.sleep(1600);
  CX.ring('t', note.to);
  await T.cap('となりの空いた穴へ、<em>1つだけ</em>進めます');
  await T.sleep(3600);
  T.clear('t');
  await T.cap(null);
  const n = view.moves;
  await CX.tap(note.to, 750);
  await T.until(() => view.moves > n);
  T.cursorHide();
  await CX.calm();
  await T.sleep(400);
  await T.cap('後ろや横にも動けます。動かしたら<em>相手の番</em>です');
  await T.sleep(1600);
  await CX.cpu();
  await T.sleep(2600);
  await CX.end();
};

// ---- 3. 跳び越えて進む
const step3 = async ({ note }) => {
  CX.setup();
  await T.sleep(500);
  CX.ring('f', note.from);
  await T.cap('となりの玉を<em>跳び越えて</em>、向こうの空いた穴へ移れます');
  await T.sleep(3800);
  T.clear('f');
  await T.cap(null);
  await CX.move(note.from, note.to);
  await CX.calm();
  await T.sleep(400);
  CX.ring('t', note.to);
  await T.cap('跳び越えた玉は取られず、そのまま残ります');
  await T.sleep(4200);
  await CX.end();
};

// ---- 4. 続けて何段も跳ぶ
const step4 = async ({ note }) => {
  CX.setup();
  await T.sleep(500);
  CX.ring('f', note.from);
  await T.cap('跳んだ先からさらに跳べれば、<em>続けて何回でも</em>跳べます');
  await T.sleep(2200);
  T.clear('f');
  await CX.tap(note.from);
  await T.sleep(1400);
  CX.ring('t', note.to);
  await T.cap('<em>相手の玉</em>も跳び台に使えます。一気に遠くまで進みます');
  await T.sleep(3200);
  T.clear('t');
  await T.cap(null);
  const n = view.moves;
  await CX.tap(note.to, 850);
  await T.until(() => view.moves > n);
  T.cursorHide();
  await CX.calm();
  await T.sleep(500);
  CX.ring('t', note.to);
  await T.cap('ただし、1つ進む動きと跳ぶ動きは<em>混ぜられません</em>');
  await T.sleep(4300);
  await CX.end();
};

// ---- 5. 向かいの陣地へ入れて勝ち
const step5 = async ({ note }) => {
  CX.setup();
  window.__holdResult = true;
  await T.sleep(500);
  const opp = CX.campBox(CX.campIds(3));
  T.ring('o', opp);
  await T.cap('向かいの陣地まで、あと<em>1個</em>です');
  await T.sleep(3800);
  T.clear('o');
  await T.cap(null);
  await CX.move(note.from, note.to);
  await CX.calm();
  await T.sleep(400);
  T.ring('o', opp);
  await T.cap('10個すべて向かいの陣地に入り、<em>あなたの勝ち</em>です');
  await T.sleep(4300);
  await CX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3600);
};

const STEPS = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };

async function openChineseAt(env, P) {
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
  await page.evaluate((rec) => resume({ id: 'chinese', rec, cfg: cfg('chinese'), mode: 'cpu' }), P.rec);
  await page.waitForFunction(() => S.screen === 'play' && view && window.T3D && T3D.on('chinese') && document.querySelector('#boardwrap [data-i="0"]'), null, { timeout: 60000 });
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
      await openChineseAt(env, P);
      await env.page.evaluate(`(${HELP})()`);
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(STEPS[n].toString())].join(''));
      await record(env, path.join(OUT, `chx-v2-step${n}.mp4`), STEPS[n].toString(), { note: P.note }, K);
    } catch (e) {
      console.log(`step${n} 失敗:`, String(e.message).split('\n').slice(0, 3).join(' '));
      try { await env.page.screenshot({ path: path.join(OUT, `chx-v2-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally {
      await env.browser.close();
    }
  }
})();
