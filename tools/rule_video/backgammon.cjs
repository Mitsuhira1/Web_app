// バックギャモン(3D 盤面)のルール動画(5 本)。局面 = backgammon-plan.mjs → backgammon-steps.json。
// 出力: bg-v2-step1.mp4 〜 bg-v2-step5.mp4
const fs = require('fs');
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./backgammon-steps.json');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const B = (window.BGX = {});
  B.pt = (i) => document.querySelector(`#boardwrap [data-p="${i}"]`);
  B.off = () => document.querySelector('#boardwrap [data-off="1"]');
  B.rollBtn = () => [...document.querySelectorAll('#acts button')].find((b) => /サイコロ|振る/.test(b.textContent));
  B.boxOf = (els, pad = 6) => {
    const rs = els.map((e) => e.getBoundingClientRect());
    const l = Math.min(...rs.map((r) => r.left)) - pad, t = Math.min(...rs.map((r) => r.top)) - pad;
    const r2 = Math.max(...rs.map((r) => r.right)) + pad, b = Math.max(...rs.map((r) => r.bottom)) + pad;
    return { page: { x: l, y: t, w: r2 - l, h: b - t, rr: 14 } };
  };
  B.homeBox = () => B.boxOf([0, 1, 2, 3, 4, 5].map((i) => B.pt(i)), 6);
  B.ringPt = (id, i, o) => T.ring(id, B.boxOf([B.pt(i)], 4), o);
  B.setup = () => {
    const side = document.querySelector('.side').getBoundingClientRect();
    const note = document.querySelector('#sidenote');
    const nr = note.getBoundingClientRect();
    const last = [...note.children].reduce((b, e) => Math.max(b, e.getBoundingClientRect().bottom), nr.top);
    T.capBar = null;
    T.capBox = { left: side.left + 12, top: last + 18, width: side.width - 24, maxH: side.bottom - last - 28 };
    T.avoid(['#strip .pl', '#status', '.stagehead', '.side .ops button', '#acts button']);
  };
  B.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  B.tapEl = async (fn, ms = 720) => {
    const el = fn();
    if (!el) throw new Error('押す部品なし');
    const r = el.getBoundingClientRect();
    T.cursorOn();
    await T.cursorTo({ page: [r.left + r.width / 2, r.top + r.height / 2] }, ms);
    await T.sleep(200);
    await T.press(fn);
  };
  B.roll = async () => {
    const n = view.moves;
    await B.tapEl(B.rollBtn, 700);
    await T.until(() => view.moves > n);
    T.cursorHide();
    await B.calm();
    await T.sleep(350);
  };
  B.select = async (from) => {
    await B.tapEl(() => B.pt(from), 720);
    await T.sleep(450);
  };
  B.finishMove = async (to) => {
    const n = view.moves;
    const fn = to < 0 ? B.off : () => B.pt(to);
    await B.tapEl(fn, 760);
    await T.until(() => view.moves > n);
    T.cursorHide();
    await B.calm();
    await T.sleep(320);
  };
  B.move = async (from, to) => {
    await B.select(from);
    await B.finishMove(to);
  };
  B.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(450); };
};

// ---- 1. 何をするゲーム?
const step1 = async () => {
  BGX.setup();
  await T.sleep(500);
  const r23 = BGX.pt(23).getBoundingClientRect();
  const r12 = BGX.pt(12).getBoundingClientRect();
  const r11 = BGX.pt(11).getBoundingClientRect();
  const r0 = BGX.pt(0).getBoundingClientRect();
  const xR = r23.left + r23.width / 2;
  const xL = r12.left + r12.width / 2;
  const yT = r23.top + r23.height * 0.45;
  const yB = r0.top + r0.height * 0.55;
  const yM = (yT + yB) / 2;
  T.ring('hm', BGX.homeBox());
  T.arrow('dir', `M ${xR} ${yT} L ${xL + 26} ${yT} Q ${xL - 36} ${yT} ${xL - 36} ${yM} Q ${xL - 36} ${yB} ${xL + 26} ${yB} L ${r0.left + r0.width * 0.5} ${yB}`, { page: true, w: 8 });
  await T.cap('15個の駒をサイコロの目で進め、自分の<em>陣地</em>へ集めるゲームです');
  await T.sleep(4400);
  T.clear('dir');
  T.ring('of', BGX.boxOf([BGX.off()], 5));
  await T.cap('全部集めたら、右の箱へ上げます。先に<em>15個すべて</em>上げた人の勝ちです');
  await T.sleep(4600);
  T.clear('hm', 'of');
  await T.sleep(240);
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('白（あなた）は右上から右下へ、黒は反対向きに1周して進みます');
  await T.sleep(4300);
  await BGX.end();
};

// ---- 2. サイコロを振って進める
const step2 = async ({ note }) => {
  BGX.setup();
  await T.sleep(500);
  T.ring('rb', { el: BGX.rollBtn(), pad: 5, rr: 12 });
  await T.cap('自分の番は、まず<em>「サイコロを振る」</em>を押して2個振ります');
  await T.sleep(3600);
  T.clear('rb');
  await T.cap(null);
  await BGX.roll();
  await T.cap(`出た<em>${note.dice[0]}と${note.dice[1]}</em>の目を、1つずつ使って駒を進めます`);
  await T.sleep(3200);
  await BGX.select(note.m1.from);
  await T.cap('動かす駒を押すと、行ける三角が<em>青く光ります</em>');
  await T.sleep(3000);
  await T.cap(null);
  await BGX.finishMove(note.m1.to);
  await BGX.move(note.m2.from, note.m2.to);
  await T.cap('同じ目が2つ（ゾロ目）の時は、その目を<em>4回</em>使えます');
  await T.sleep(4200);
  await BGX.end();
};

// ---- 3. 相手の駒を打つ・ブロック
const step3 = async ({ note }) => {
  BGX.setup();
  await T.sleep(500);
  BGX.ringPt('bk', note.blockPt, { ng: true });
  await T.cap('相手の駒が<em>2個以上</em>ある三角は壁になり、止まれません');
  await T.sleep(4200);
  T.clear('bk');
  BGX.ringPt('ht', note.hit.to);
  await T.cap('相手の駒が<em>1個だけ</em>の所に止まると、打って真ん中の<em>「バー」</em>へ送れます');
  await T.sleep(4400);
  T.clear('ht');
  await T.cap(null);
  await BGX.roll();
  await BGX.move(note.hit.from, note.hit.to);
  BGX.ringPt('bar', 24);
  await T.cap('打たれた駒はバーに移り、<em>最初からやり直し</em>になります');
  await T.sleep(4200);
  await BGX.end();
};

// ---- 4. バーから盤へ戻す
const step4 = async ({ note }) => {
  BGX.setup();
  await T.sleep(500);
  BGX.ringPt('bar', 24);
  await T.cap('バーに自分の駒がある間は、<em>ほかの駒を動かせません</em>');
  await T.sleep(4000);
  T.clear('bar');
  await T.cap(null);
  await BGX.roll();
  BGX.ringPt('bar', 24);
  await T.cap(`出た目の数だけ、相手の陣地のはしから数えた場所へ<em>戻します</em>`);
  await T.sleep(3600);
  T.clear('bar');
  await T.cap(null);
  await BGX.move(24, note.enter.to);
  await T.cap('バーが空になると、残りの目でふつうに駒を動かせます');
  await T.sleep(2400);
  await T.cap(null);
  await BGX.move(note.m2.from, note.m2.to);
  await T.sleep(700);
  await BGX.end();
};

// ---- 5. 盤の外へ上げて勝ち
const step5 = async ({ note }) => {
  BGX.setup();
  window.__holdResult = true;
  await T.sleep(500);
  T.ring('hm', BGX.homeBox());
  await T.cap('15個すべて自分の陣地に入ると、<em>右の箱へ上げられます</em>');
  await T.sleep(4000);
  T.clear('hm');
  await T.cap(null);
  await BGX.roll();
  await BGX.select(note.bear1.from);
  T.ring('of', BGX.boxOf([BGX.off()], 5));
  await T.cap('目の数と同じ場所の駒か、奥に駒がなければ<em>大きい目</em>でも上げられます');
  await T.sleep(4400);
  T.clear('of');
  await T.cap(null);
  await BGX.finishMove(-1);
  await BGX.move(note.bear2.from, -1);
  T.ring('of', BGX.boxOf([BGX.off()], 5));
  await T.cap('15個すべて上げて、<em>あなたの勝ち</em>です');
  await T.sleep(4000);
  await BGX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3600);
};

const STEPS = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };

async function openBgAt(env, P) {
  const { page, wait } = env;
  if (await page.getByText('スキップ').count()) await page.getByText('スキップ').click();
  await wait(300);
  await page.evaluate(({ dry }) => {
    window.__t3fix = 1;
    Object.assign(S.set, { speed: dry ? '速い' : 'ゆっくり', cutin: true, reduce: false, cursor: '手番のみ', cpuLen: 'ふつう', sound: false, bgm: false });
    window.__hold = true; window.__one = false; window.__holdResult = false; window.__resultPending = null;
    if (!worker) throw new Error('worker なし');
    const pm = worker.postMessage.bind(worker);
    worker.postMessage = (msg) => {
      if (msg && msg.fn === 'cpuChoose') {
        const give = () => {
          if (window.__hold) { setTimeout(give, 40); return; }
          if (window.__one) { window.__one = false; window.__hold = true; }
          pm(msg);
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
  }, { dry: DRY });
  await page.evaluate((rec) => resume({ id: 'backgammon', rec, cfg: cfg('backgammon'), mode: 'cpu' }), P.rec);
  await page.waitForFunction(() => S.screen === 'play' && view && window.T3D && T3D.on('backgammon') && document.querySelector('#boardwrap [data-p="0"]'), null, { timeout: 60000 });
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
      await openBgAt(env, P);
      await env.page.evaluate(`(${HELP})()`);
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(STEPS[n].toString())].join(''));
      await record(env, path.join(OUT, `bg-v2-step${n}.mp4`), STEPS[n].toString(), { note: P.note }, K);
    } catch (e) {
      console.log(`step${n} 失敗:`, String(e.message).split('\n').slice(0, 3).join(' '));
      try { await env.page.screenshot({ path: path.join(OUT, `bg-v2-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally {
      await env.browser.close();
    }
  }
})();
