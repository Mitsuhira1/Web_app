// 将棋(3D 盤面)のルール動画(7 本)。局面 = shogi-steps.json。出力: sh-v3-step1.mp4 〜 sh-v3-step7.mp4
const path = require('path');
const { launch, openGame, replay, record } = require('./engine.cjs');
const PLAN = require('./shogi-steps.json');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

// ページの中で使う、将棋(3D)用の小道具(T は overlay.js)
const HELP = () => {
  const S = (window.SGX = {});
  const T3 = window.T3D.core;
  const viewRect = () => document.querySelector('#boardwrap .t3view').getBoundingClientRect();
  S.pt3 = (x, y, z) => {
    const r = viewRect();
    const [u, v] = T3.toRegion(T3.V(x, y, z));
    return [r.left + u * r.width, r.top + v * r.height];
  };
  S.komadaiBox = (mine = true) => {
    const sg = mine ? 1 : -1, sx = (9 / 2 + 0.5 + 0.26 + 2.3 / 2) * sg, sz = (4.5 * 1.09 + 0.5 - 4.7 / 2 - 0.1) * sg;
    const hw = 2.3 / 2, hd = 4.7 / 2;
    const pts = [S.pt3(sx - hw, 0, sz - hd), S.pt3(sx + hw, 0, sz - hd), S.pt3(sx - hw, 0, sz + hd), S.pt3(sx + hw, 0, sz + hd)];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const l = Math.min(...xs) - 5, t = Math.min(...ys) - 5;
    return { page: { x: l, y: t, w: Math.max(...xs) - l + 5, h: Math.max(...ys) - t + 5, rr: 14 } };
  };
  S.cell = (i) => document.querySelector(`#boardwrap [data-i="${i}"]`);
  S.hand = (k) => [...document.querySelectorAll(`#boardwrap [data-hand="${k}"]`)].find((e) => !e.closest('.komadai.top'));
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 760) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(200); await T.press(el); };
  S.pick = async (h) => { await S.tap(h.from >= 81 ? S.hand(h.from - 81) : S.cell(h.from)); await T.sleep(360); };
  S.to = async (h) => { const n = view.moves; await S.tap(S.cell(h.to), 820); await T.until(() => view.moves > n || document.querySelector('#sheet')); };
  S.press = async (sel) => { const n = view.moves; await S.tap(document.querySelector(sel), 740); await T.until(() => view.moves > n); };
  S.cpu = async () => { const n = view.moves; window.__hold = false; await T.until(() => view.moves > n); window.__hold = true; await S.calm(); };
  S.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.cellRing = (id, i, o) => T.ring(id, { el: S.cell(i), pad: 1, rr: 6 }, o);
  S.rows = (r0, r1) => ({ els: [S.cell(r0 * 9), S.cell(r0 * 9 + 8), S.cell(r1 * 9), S.cell(r1 * 9 + 8)], pad: 3, rr: 10 });
  S.setup = () => {
    const side = document.querySelector('.side').getBoundingClientRect();
    const note = document.querySelector('#sidenote'), nr = note.getBoundingClientRect();
    const last = [...note.children].reduce((b, e) => Math.max(b, e.getBoundingClientRect().bottom), nr.top);
    T.capBar = null;
    T.capBox = { left: side.left + 12, top: last + 18, width: side.width - 24, maxH: side.bottom - last - 28 };
    T.avoid(['#strip .pl', '#status', '.stagehead', '.side .ops button', '#sheet', '#listbody .ptabs button', '#listbody .pgrid', '#listbody .pguide p', '.mhd']);
  };
  S.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(450); };
};

// ---- 1. 何をするゲーム?
const step1 = async () => {
  SGX.setup();
  await T.sleep(500);
  SGX.cellRing('ok', 4);
  await T.cap('相手の<em>「玉」</em>を逃げられなくした方が勝ちのゲームです');
  await T.sleep(4400);
  T.clear('ok');
  T.ring('mine', SGX.rows(6, 8));
  T.ring('opp', SGX.rows(0, 2));
  await T.cap('上向きの駒が<em>あなたの駒</em>、逆さまの駒が<em>相手の駒</em>です');
  await T.sleep(4400);
  T.clear('mine', 'opp');
  await T.sleep(220);
  T.ring('dai', SGX.komadaiBox(true));
  await T.cap('取った相手の駒は右の<em>駒台</em>に置かれ、自分の駒として使えます');
  await T.sleep(4600);
  await SGX.end();
};

// ---- 2. 駒の動かし方。▲7六歩 → △3四歩
const step2 = async ({ human }) => {
  SGX.setup();
  await T.sleep(500);
  const h = human[0];
  await T.cap('動かしたい駒を押すと、行けるマスが<em>光ります</em>');
  await T.sleep(1600);
  await SGX.pick(h);
  await T.sleep(450);
  SGX.cellRing('dot', h.to);
  await T.cap('光ったマスを押すと、駒が動きます');
  await T.sleep(2400);
  T.clear('dot');
  await T.cap(null);
  await SGX.to(h);
  T.cursorHide();
  await SGX.calm();
  await T.sleep(500);
  await T.cap('こうして<em>1手ずつ交互</em>に指していきます');
  await T.sleep(1400);
  await SGX.cpu();
  await T.sleep(2200);
  await SGX.end();
};

// ---- 3. 駒の動き(「駒の一覧」の図で見せる)
const step3 = async () => {
  SGX.setup();
  await T.sleep(500);
  const lb = document.querySelector('[data-list]');
  T.ring('lb', { el: lb, pad: 3, rr: 12 });
  await T.cap('駒の動きは、右の<em>「駒の一覧」</em>でいつでも見られます');
  await T.sleep(2600);
  T.clear('lb');
  await T.cap(null);
  await SGX.tap(lb, 780);
  await T.until(() => document.querySelector('#listbody .pgrid'));
  await T.sleep(500);
  { const g = document.querySelector('#listbody .pgrid').getBoundingClientRect(), p = document.querySelector('#listbody .pguide p').getBoundingClientRect(), mb = document.querySelector('#listbody').closest('.mbox').getBoundingClientRect();
    T.capBox = { left: p.left, top: p.bottom + 16, width: mb.right - p.left - 22, maxH: g.bottom - p.bottom - 20 }; }
  const tab = (t) => [...document.querySelectorAll('#listbody .ptabs button')].find((b) => b.textContent.trim() === t);
  const show = async (t, ms) => { await SGX.tap(tab(t), 450); await T.sleep(ms); };
  await T.cap('赤い点が、行けるマスです');
  await T.sleep(2200);
  await show('玉', 1200);
  await show('金', 1200);
  await show('銀', 1200);
  await show('桂', 450);
  await T.cap('桂は、間の駒を<em>跳び越せます</em>');
  await T.sleep(2800);
  await T.cap(null);
  await show('香', 1200);
  await show('角', 1300);
  await show('飛', 1400);
  T.cursorHide();
  await SGX.end();
};

// ---- 4. 駒を取る。▲2四飛(2八)が △2四の歩を取る
const step4 = async ({ human }) => {
  SGX.setup();
  await T.sleep(500);
  const h = human[0];
  SGX.cellRing('t', h.to);
  await T.cap('相手の駒がいるマスに動くと、その駒を<em>取れます</em>');
  await T.sleep(3600);
  T.clear('t');
  await T.cap(null);
  await SGX.pick(h);
  await T.sleep(600);
  await SGX.to(h);
  T.cursorHide();
  await SGX.calm();
  await T.sleep(500);
  T.ring('dai', SGX.komadaiBox(true));
  await T.cap('取った駒は駒台に移り、自分の<em>「持ち駒」</em>になります');
  await T.sleep(4200);
  await SGX.end();
};

// ---- 5. 持ち駒を打つ。▲2二歩打 → △2八歩打
const step5 = async ({ human }) => {
  SGX.setup();
  await T.sleep(500);
  const h = human[0];
  T.ring('hk', { el: SGX.hand(h.from - 81), pad: 4, rr: 10 });
  await T.cap('持ち駒は、自分の番に空いているマスへ<em>「打つ」</em>ことができます');
  await T.sleep(4000);
  T.clear('hk');
  await SGX.pick(h);
  await T.sleep(500);
  await T.cap('歩は自分の歩がない縦の列にだけ打てます（同じ列に2枚の<em>「二歩」</em>は反則）');
  await T.sleep(4800);
  await T.cap(null);
  await SGX.to(h);
  T.cursorHide();
  await SGX.calm();
  await T.sleep(450);
  await T.cap('相手も、取った持ち駒を打ってきます');
  await T.sleep(1400);
  await SGX.cpu();
  await T.sleep(450);
  SGX.cellRing('op', PLAN_OPDROP);
  await T.sleep(2400);
  await SGX.end();
};

// ---- 6. 成る。▲2二飛成(2八)
const step6 = async ({ human }) => {
  SGX.setup();
  await T.sleep(500);
  const h = human[0];
  T.ring('camp', SGX.rows(0, 2));
  await T.cap('相手の側の3段を<em>「敵陣」</em>と言い、入った駒は<em>「成る」</em>ことができます');
  await T.sleep(4400);
  T.clear('camp');
  await T.cap(null);
  await SGX.pick(h);
  await T.sleep(600);
  await SGX.to(h);
  await T.until(() => document.querySelector('#sheet [data-y]'));
  await T.sleep(450);
  await T.cap('<em>「成る」</em>を選びます');
  await T.sleep(1800);
  await T.cap(null);
  await SGX.press('#sheet [data-y]');
  T.cursorHide();
  await SGX.calm();
  await T.sleep(500);
  SGX.cellRing('ry', h.to);
  await T.cap('成ると駒が裏返って強くなります。飛車は<em>「龍」</em>になり斜めにも動けます');
  await T.sleep(4800);
  await SGX.end();
};

// ---- 7. 王手と詰み。▲6一角打(王手)→ △7四玉 → ▲7五金打(詰み)
const step7 = async ({ human }) => {
  SGX.setup();
  await T.sleep(500);
  const [h1, h2] = human;
  await T.cap('角を打って、相手の玉をねらいます');
  await T.sleep(2000);
  await T.cap(null);
  await SGX.pick(h1);
  await T.sleep(500);
  await SGX.to(h1);
  T.cursorHide();
  await T.until(() => document.querySelector('#cutlayer .cutin'));
  await SGX.calm();
  await T.sleep(500);
  await T.cap('次に玉を取れる状態が<em>「王手」</em>。王手をされたら必ず防ぎます');
  await T.sleep(4400);
  await T.cap(null);
  await SGX.cpu();
  await T.sleep(600);
  window.__holdResult = true;
  await T.cap('玉の頭に、金を打ちます');
  await T.sleep(1800);
  await T.cap(null);
  await SGX.pick(h2);
  await T.sleep(500);
  await SGX.to(h2);
  T.cursorHide();
  await SGX.calm();
  await T.sleep(500);
  SGX.cellRing('ok', PLAN_KING);
  await T.cap('玉がどこへ逃げても取られる<em>「詰み」</em>。詰ませた方の勝ちです');
  await T.sleep(4600);
  await SGX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3600);
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6, 7: step7 };
const CONST = { 5: { PLAN_OPDROP: ((PLAN[5].cpu[0] >> 1) & 127) }, 7: { PLAN_KING: ((PLAN[7].cpu[0] >> 1) & 127) } };

(async () => {
  for (const n of Object.keys(RUN).map(Number)) {
    if (ONLY.length && !ONLY.includes(n)) continue;
    const P = PLAN[n];
    const env = await launch();
    try {
      const cpuQ = [...P.prefix.filter((_, k) => !P.who[k]), ...P.cpu];
      await openGame(env, 'shogi', null, { cpuQ, hold: true });
      await env.page.waitForFunction(() => view && window.T3D && T3D.on('shogi') && document.querySelector('#boardwrap [data-i="0"]') && !document.querySelector('#cutlayer .cutin'), null, { timeout: 60000 });
      if (P.prefix.length) await replay(env, P.prefix, P.who, { queued: true });
      const got = await env.page.evaluate(() => ({ moves: view.moves, q: window.__cpuQ.length }));
      if (got.moves !== P.prefix.length || got.q !== P.cpu.length) throw new Error(`step${n}: 局面が台本と違う ${JSON.stringify(got)}`);
      await env.page.evaluate(() => { window.__calm = 0; });
      await env.page.waitForFunction(() => { const t = performance.now(); if (!view || busy || document.querySelector('#cutlayer .cutin') || t < turnPending || t < animUntil) window.__calm = t; else if (!window.__calm) window.__calm = t; return window.__calm && t - window.__calm > 1200; }, null, { timeout: 60000 });
      await env.page.evaluate(`(${HELP})()`);
      const consts = Object.entries(CONST[n] || {}).map(([k, v]) => `const ${k} = ${v};`).join('');
      const src = RUN[n].toString().replace(/^async \(([^)]*)\) => \{/, (m) => m + consts);
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `sh-v3-step${n}.mp4`), src, { human: P.human }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `sh-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
