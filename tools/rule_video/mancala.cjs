// マンカラ(3D 盤面)のルール動画(6 本)。使い方:
//   python3 -m http.server -d web 8400 &   (リポジトリの一番上で)
//   node tools/rule_video/mancala.cjs [出力フォルダ] [ステップ番号...]
// 出力: mc-v4-step1.mp4 〜 mc-v4-step6.mp4(既定は web/pc-firebase/assets/rule-steps/)
const path = require('path');
const { launch, openGame, replay, record } = require('./engine.cjs');
const sim = require('./mancala-sim.cjs');
const whoOf = (moves) => { let s = sim.init(); return moves.map((m) => { const h = s.turn === 0; s = sim.play(s, m); return h; }); };
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

// ページの中で使う、マンカラ(3D)用の小道具(T は overlay.js)
const HELP = () => {
  const M = (window.MX = {});
  const T3 = window.T3D.core;
  const viewRect = () => document.querySelector('#boardwrap .t3view').getBoundingClientRect();
  M.pt3 = (x, y, z) => {
    const r = viewRect();
    const [u, v] = T3.toRegion(T3.V(x, y, z));
    return [r.left + u * r.width, r.top + v * r.height];
  };
  const box3 = (x, z, hw, hd, pad = 4, rr = 16) => {
    const pts = [M.pt3(x - hw, 0, z - hd), M.pt3(x + hw, 0, z - hd), M.pt3(x - hw, 0, z + hd), M.pt3(x + hw, 0, z + hd)];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const l = Math.min(...xs) - pad, t = Math.min(...ys) - pad;
    return { page: { x: l, y: t, w: Math.max(...xs) - l + pad, h: Math.max(...ys) - t + pad, rr } };
  };
  const PITCH = 1.194, RP = 0.515, LP = 0.24, ZP = 0.99, RS = 0.57, LS = 1.1, XS = 2.5 * PITCH + RP + 0.22 + RS;
  const pitXZ = (i) => {
    if (i === 6) return [XS, 0];
    if (i === 13) return [-XS, 0];
    const c = i < 6 ? i : 12 - i;
    return [(c - 2.5) * PITCH, i < 6 ? ZP : -ZP];
  };
  M.pitEl = (i) => document.querySelector(`#boardwrap [data-pit="${i}"]`);
  M.pitBox = (i) => {
    if (i === 6 || i === 13) return box3(i === 6 ? XS : -XS, 0, RS + 0.04, LS + RS + 0.04, 4, 24);
    const [x, z] = pitXZ(i);
    return box3(x, z, RP + 0.04, LP + RP + 0.04, 4, 18);
  };
  M.rowBox = (side) => {
    const z = side === 0 ? ZP : -ZP;
    return box3(0, z, 2.5 * PITCH + RP + 0.08, LP + RP + 0.08, 6, 18);
  };
  M.pitPt = (i) => { const [x, z] = pitXZ(i); return M.pt3(x, 0, z); };
  M.setup = () => {
    const side = document.querySelector('.side').getBoundingClientRect();
    const note = document.querySelector('#sidenote');
    const nr = note.getBoundingClientRect();
    const last = [...note.children].reduce((b, e) => Math.max(b, e.getBoundingClientRect().bottom), nr.top);
    T.capBar = null;
    T.capBox = { left: side.left + 12, top: last + 18, width: side.width - 24, maxH: side.bottom - last - 28 };
    T.avoid(['#strip .pl', '#status', '.stagehead', '.side .ops button']);
  };
  M.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  M.click = async (i, ms = 760) => {
    const el = M.pitEl(i);
    if (!el) throw new Error('穴なし ' + i);
    const r = el.getBoundingClientRect();
    T.cursorOn();
    await T.cursorTo({ page: [r.left + r.width / 2, r.top + r.height / 2] }, ms);
    await T.sleep(200);
    const n = view.moves;
    await T.press(() => M.pitEl(i));
    await T.until(() => view.moves > n);
    T.cursorHide();
  };
  M.cpu = async () => {
    const n = view.moves;
    window.__hold = false;
    await T.until(() => view.moves > n);
    window.__hold = true;
    await M.calm();
  };
  M.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(450); };
};

// ---- 1. 何をするゲーム?(盤の見方と、勝ち方)
const step1 = async () => {
  MX.setup();
  await T.sleep(500);
  T.ring('row0', MX.rowBox(0));
  T.ring('st6', MX.pitBox(6));
  await T.cap('石を自分の<em>「倉（くら）」</em>に集めるゲームです。下の列の6つの穴と右の倉があなたのものです');
  await T.sleep(4800);
  T.clear('row0', 'st6');
  await T.sleep(220);
  T.ring('row1', MX.rowBox(1));
  T.ring('st13', MX.pitBox(13));
  await T.cap('上の列と左はしの倉は、<em>相手</em>のものです');
  await T.sleep(4000);
  T.clear('row1', 'st13');
  await T.sleep(220);
  T.ring('st6', MX.pitBox(6));
  T.ring('st13', MX.pitBox(13));
  T.ring('pts', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('倉に入った石の数がそのまま点数。最後に<em>多い方</em>の勝ちです');
  await T.sleep(4400);
  await MX.end();
};

// ---- 2. 石のまき方(種まき)。自分 1(4 個)→ CPU 8(4 個)
const step2 = async () => {
  MX.setup();
  await T.sleep(500);
  T.ring('p', MX.pitBox(1));
  await T.cap('自分の穴を1つ選ぶと、石を全部取って右どなりから<em>1個ずつ</em>まきます');
  await T.sleep(3800);
  T.clear('p');
  await T.cap(null);
  await MX.click(1);
  await MX.calm();
  await T.sleep(400);
  await T.cap('まき終わったら、<em>相手の番</em>です');
  await T.sleep(1500);
  await MX.cpu();
  await T.sleep(500);
  const p0 = MX.pitPt(0), p5 = MX.pitPt(5), p6 = MX.pitPt(6), p7 = MX.pitPt(7), p12 = MX.pitPt(12), p13 = MX.pitPt(13);
  const pathStr = `M ${p0[0]} ${p0[1]} L ${p5[0]} ${p5[1]} Q ${p6[0]} ${p5[1]} ${p6[0]} ${p6[1]} Q ${p6[0]} ${p7[1]} ${p7[0]} ${p7[1]} L ${p12[0]} ${p12[1]} Q ${p13[0]} ${p12[1]} ${p13[0]} ${p13[1]} Q ${p13[0]} ${p0[1]} ${p0[0] - 12} ${p0[1]}`;
  T.arrow('loop', pathStr, { page: true, w: 7 });
  await T.cap('石はいつも<em>反時計回り</em>に、ぐるっと回っていきます');
  await T.sleep(4200);
  await MX.end();
};

// ---- 3. ぴったり倉で止まると、もう1回。自分 2(4 個 → 倉)→ 自分 0
const step3 = async () => {
  MX.setup();
  await T.sleep(500);
  T.ring('p', MX.pitBox(2));
  await T.cap('まいた<em>最後の1個</em>が、ちょうど自分の倉に入ると…');
  await T.sleep(3600);
  T.clear('p');
  await T.cap(null);
  await MX.click(2);
  await MX.calm();
  await T.sleep(400);
  T.ring('st', MX.pitBox(6));
  T.ring('msg', { el: '#status', pad: 4, rr: 12 });
  await T.cap('<em>もう1回</em>、続けてまけます！');
  await T.sleep(3800);
  T.clear('st', 'msg');
  await T.cap(null);
  await MX.click(0);
  await MX.calm();
  await T.sleep(400);
  await T.cap('今度は倉で止まらなかったので、<em>相手の番</em>になります');
  await T.sleep(4000);
  await MX.end();
};

// ---- 4. 倉を通りすぎる・相手の倉はとばす。自分 5(8 個 → 倉・相手の列・自分の列)
const step4 = async () => {
  MX.setup();
  await T.sleep(500);
  T.ring('p', MX.pitBox(5));
  await T.cap('石が多い時は、自分の倉にも1個入れて<em>相手の列</em>へ進みます');
  await T.sleep(3800);
  T.clear('p');
  await T.cap(null);
  await MX.click(5);
  await MX.calm();
  await T.sleep(500);
  T.ring('st13', MX.pitBox(13), { ng: true, dash: true });
  await T.cap('ただし<em>相手の倉</em>には入れません。とばして自分の列にもどります');
  await T.sleep(4400);
  await MX.end();
};

// ---- 5. 横取り。自分 1(4 個)→ 空の穴 5 に着いて、向かい(相手 7)の 5 個と合わせて 6 個
const step5 = async () => {
  MX.setup();
  await T.sleep(500);
  T.ring('e', MX.pitBox(5));
  T.ring('o', MX.pitBox(7));
  await T.cap('最後の1個が<em>空っぽの自分の穴</em>に入ると、向かいの穴の石ももらえます');
  await T.sleep(4400);
  T.clear('e', 'o');
  await T.cap(null);
  await MX.click(1);
  await MX.calm();
  await T.sleep(500);
  T.ring('st', MX.pitBox(6));
  await T.cap('向かいの石と最後の1個がまとめて倉に入りました。これが<em>「横取り」</em>です');
  await T.sleep(4600);
  await MX.end();
};

// ---- 6. 終わり方と勝ち負け。自分 5(最後の 1 個)→ 自分の列が空 → 相手の残り 7 個は相手の倉へ
const step6 = async () => {
  MX.setup();
  window.__holdResult = true;
  await T.sleep(500);
  T.ring('p', MX.pitBox(5));
  await T.cap('どちらかの列が<em>全部空っぽ</em>になったらおしまいです');
  await T.sleep(3800);
  T.clear('p');
  T.ring('row1', MX.rowBox(1));
  await T.cap('反対の列に残っている石は、<em>その列の人の倉</em>に入ります');
  await T.sleep(4200);
  T.clear('row1');
  await T.cap(null);
  await MX.click(5);
  await MX.calm();
  await T.sleep(600);
  T.ring('st13', MX.pitBox(13));
  T.ring('st6', MX.pitBox(6));
  await T.cap('倉の石が<em>多い方</em>の勝ちです');
  await T.sleep(3800);
  await MX.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3600);
};

const STEPS = [
  { n: 1, run: step1, prefix: [] },
  { n: 2, run: step2, prefix: [], cpu: [8] },
  { n: 3, run: step3, prefix: [] },
  { n: 4, run: step4, prefix: [4, 12, 3, 11, 4, 10, 2, 12] },
  { n: 5, run: step5, prefix: [5, 10] },
  { n: 6, run: step6, prefix: [3, 10, 2, 0, 9, 10, 1, 5, 7, 10, 2, 8, 0, 10, 3, 7] },
];

(async () => {
  for (const st of STEPS) {
    if (ONLY.length && !ONLY.includes(st.n)) continue;
    const env = await launch();
    try {
      await openGame(env, 'mancala', null, { hold: true });
      await env.page.waitForFunction(() => view && window.T3D && T3D.on('mancala') && document.querySelector('#boardwrap [data-pit="0"]') && !document.querySelector('#cutlayer .cutin'), null, { timeout: 60000 });
      if (st.prefix.length) await replay(env, st.prefix, whoOf(st.prefix));
      if (st.cpu) await env.page.evaluate((q) => { window.__cpuQ.push(...q); }, st.cpu);
      await env.page.evaluate(() => { window.__calm = 0; });
      await env.page.waitForFunction(() => { const t = performance.now(); if (!view || busy || document.querySelector('#cutlayer .cutin') || t < turnPending || t < animUntil) window.__calm = t; else if (!window.__calm) window.__calm = t; return window.__calm && t - window.__calm > 1200; }, null, { timeout: 60000 });
      await env.page.evaluate(`(${HELP})()`);
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(st.run.toString())].join(''));
      await record(env, path.join(OUT, `mc-v4-step${st.n}.mp4`), st.run.toString(), {}, K);
    } catch (e) {
      console.log(`step${st.n} 失敗:`, String(e.message).split('\n')[0]);
      try { await env.page.screenshot({ path: path.join(OUT, `mc-v4-step${st.n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally {
      await env.browser.close();
    }
  }
})().catch((e) => { console.error(e); process.exit(1); });
