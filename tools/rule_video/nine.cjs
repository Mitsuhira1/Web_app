// 新しい盤面(js/boards/nine.js の場面 900×560)のルール動画の共通部分。使う側: incangold.cjs・skull.cjs・coyote.cjs・battleship.cjs・memory.cjs(o.setup = 設定の画面で選ぶ物)
// run(id, 略号, 局面の表, ステップの表, ゲームごとの小道具)。局面 = { seed, prefix: [[席, 手]…見せない手], show: [[席, 手]…見せる手] }。席 0 があなた
const path = require('path');
const { launch, openGame, replay, record } = require('./engine.cjs');
const K = 0.8;
const HELP = () => {
  const D = (window.D = {});
  const scene = () => document.querySelector('#boardwrap .nine-scene').getBoundingClientRect();
  D.k = () => scene().width / 900;
  D.pt = (x, y) => { const r = scene(), k = D.k(); return [r.left + x * k, r.top + y * k]; }; // 場面の座標 → 画面の座標
  D.box = (x, y, w, h, rr = 14) => { const [l, t] = D.pt(x, y), k = D.k(); return { page: { x: l, y: t, w: w * k, h: h * k, rr } }; };
  D.capAt = (x, y, w, h) => { const [l, t] = D.pt(x, y), k = D.k(); T.capBox = { left: l, top: t, width: w * k, maxH: h * k }; }; // 説明の文を出す、テーブルの空いた所
  D.q = (s) => document.querySelector('#boardwrap ' + s);
  D.piece = (k) => D.q(`[data-piece="${k}"]`);
  D.btn = (label) => [...document.querySelectorAll('#acts button')].find((b) => b.textContent.trim().startsWith(label));
  D.point = async (el, ms = 1000) => { const r = el.getBoundingClientRect(); T.cursorOn(); await T.cursorTo({ page: [r.left + r.width / 2, r.top + r.height / 2] }, ms); await T.sleep(300); };
  // 手が進む物を押す / 手が進まない物(＋ など)を押す
  D.tap = async (get) => { await D.point(get()); const n = view.moves; await T.press(get()); await T.until(() => view.moves > n); await T.sleep(300); T.cursorHide(); };
  D.press = (label) => { if (!D.btn(label)) throw new Error('ボタンなし ' + label); return D.tap(() => D.btn(label)); };
  D.nudge = async (get, n) => { await D.point(get()); for (let i = 0; i < n; i++) { await T.press(get()); await T.sleep(260); } };
  // CPU を k 手進める(手は台本どおり)
  D.cpu = async (k = 1, gap = 500) => { for (let i = 0; i < k; i++) { const n = view.moves; window.__one = true; window.__hold = false; await T.until(() => view.moves > n); await T.until(() => performance.now() > animUntil); await T.sleep(gap); } };
  // 結果の札は、消えた後も見えないまま盤に残る事がある(次の手で描き直されるまで)。見えている間だけ待つ
  D.reveal = () => { const e = document.querySelector('#boardwrap .cy-reveal'); return e && +getComputedStyle(e).opacity > .02; };
  D.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && !D.reveal() && performance.now() > animUntil);
  D.myTurn = () => T.until(() => view && view.human && !busy && !document.querySelector('#cutlayer .cutin') && performance.now() > turnPending && performance.now() > animUntil);
  D.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(500); };
  // 結果の画面を、最後の説明の後に出す
  D.result = async () => { window.__holdResult = false; if (window.__resultPending) window.__resultPending(); await T.sleep(4200); };
};
exports.run = async (id, short, PLAN, RUN, extra = () => {}, o = {}) => {
  const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps')), ONLY = process.argv.slice(3).map(Number);
  for (const n of Object.keys(RUN).map(Number)) {
    if (ONLY.length && !ONLY.includes(n)) continue;
    const P = PLAN[n], env = await launch();
    try {
      // CPU の手は、始める前に全部入れておく(後から入れると、CPU が自分で考えた手を打つ)
      await openGame(env, id, o.setup || null, { seed: P.seed, cpuQ: [...P.prefix, ...P.show].filter(([s]) => s).map(([, m]) => m), hold: true });
      await env.page.waitForFunction(() => view && !document.querySelector('#cutlayer .cutin'), null, { timeout: 300000 });
      // P.rec = 途中の対局の記録。「続きから」と同じやり方で開く(ludo-plan.mjs)
      if (P.rec) { await env.page.evaluate((s) => resume(s), { id, rec: P.rec, mode: 'cpu', cfg: {} }); await env.page.waitForFunction((n) => view && view.moves === n, P.moves, { timeout: 30000 }); }
      if (P.prefix.length) await replay(env, P.prefix.map(([, m]) => m), P.prefix.map(([s]) => s === 0), { queued: true });
      const got = await env.page.evaluate(() => ({ moves: view.moves, q: window.__cpuQ.length }));
      if (got.moves !== (P.rec ? P.moves : P.prefix.length) || (got.q !== P.show.filter(([s]) => s).length && !o.looseQ)) throw new Error(`局面が台本と違う ${JSON.stringify(got)}`);
      // 始まりの「あなたの番です」が消えて、動く物が何も無いまま 2 秒たってから録り始める(手番の知らせは、盤が出てから 1.5 秒ほど後に出る)
      await env.page.evaluate(() => { window.__calm = 0; });
      await env.page.waitForFunction(() => { const t = performance.now(); if (!view || busy || document.querySelector('#cutlayer .cutin') || t < turnPending || t < animUntil) window.__calm = t; else if (!window.__calm) window.__calm = t; return window.__calm && t - window.__calm > 2000; }, null, { timeout: 300000 });
      await env.page.evaluate(`(${HELP})();(${extra})();`);
      // 説明の文の字を、先に読み込んでおく(足りない字は別ファイルなので、出た瞬間だけ別の書体になる)
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(RUN[n].toString())].join(''));
      await record(env, path.join(OUT, `${short}-step${n}.mp4`), RUN[n].toString(), {}, K);
    } catch (e) { console.log(`step${n} 失敗: ${String(e.message).split('\n').slice(0, 2).join(' ')}`);
      // どこで止まったか: 画面の写しと、待ちの元になる値
      try { console.log(await env.page.evaluate(() => JSON.stringify({ now: performance.now(), animUntil, turnPending, cutBusy, busy, human: view.human, moves: view.moves, toMove: view.toMove, cut: document.querySelector('#cutlayer')?.innerHTML.slice(0, 300), hold: window.__hold, q: window.__cpuQ }))); await env.page.screenshot({ path: path.join(OUT, `${short}-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1; } finally { await env.browser.close(); }
  }
};
