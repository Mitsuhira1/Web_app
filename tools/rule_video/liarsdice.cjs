// ライアーズダイス(3D 盤面)のルール動画(5 本)。局面 = liarsdice-steps.json。出力: ld-v3-step1.mp4 〜 ld-v3-step5.mp4
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./liarsdice-steps.json').steps;
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const S = (window.LDX = {});
  const T3 = window.T3D.core;
  const viewRect = () => document.querySelector('#boardwrap .t3view').getBoundingClientRect();
  S.pt3 = (x, y, z) => {
    const r = viewRect();
    const [u, v] = T3.toRegion(T3.V(x, y, z));
    return [r.left + u * r.width, r.top + v * r.height];
  };
  S.trayBox = () => {
    const pts = [S.pt3(-4.5, 0.2, 3.15), S.pt3(4.5, 0.2, 3.15), S.pt3(-4.5, 0.2, 5.85), S.pt3(4.5, 0.2, 5.85)];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const l = Math.min(...xs) - 4, t = Math.min(...ys) - 4;
    return { page: { x: l, y: t, w: Math.max(...xs) - l + 4, h: Math.max(...ys) - t + 4, rr: 14 } };
  };
  S.myDieBox = (i) => {
    const x = (i - 2) * 1.55, z = 4.5;
    const pts = [S.pt3(x - 0.72, 0.5, z - 0.72), S.pt3(x + 0.72, 0.5, z - 0.72), S.pt3(x - 0.72, 0.5, z + 0.72), S.pt3(x + 0.72, 0.5, z + 0.72)];
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const l = Math.min(...xs) - 3, t = Math.min(...ys) - 3;
    return { page: { x: l, y: t, w: Math.max(...xs) - l + 3, h: Math.max(...ys) - t + 3, rr: 10 } };
  };
  S.faceBtn = (f) => document.querySelector(`#boardwrap [data-ldface="${f}"]`);
  S.qtyBtn = (op) => document.querySelector(`#boardwrap [data-a="ldq${op}"]`);
  S.actBtn = (txt) => [...document.querySelectorAll('#acts button')].find((b) => b.textContent.includes(txt));
  S.ringEl = (id, el, o) => T.ring(id, { el, pad: 4, rr: 10 }, o);
  const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  S.tap = async (el, ms = 640) => { T.cursorOn(); await T.cursorTo({ page: mid(el) }, ms); await T.sleep(160); await T.press(el); };
  S.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  S.bid = async (face, qty) => {
    await S.tap(S.faceBtn(face), 620);
    await T.sleep(220);
    for (let k = 0; k < 20; k++) {
      const cur = Number(document.querySelector('#boardwrap .ld4-pick .qty b').textContent.trim());
      if (cur === qty) break;
      await S.tap(S.qtyBtn(cur < qty ? '+' : '-'), 320);
      await T.sleep(140);
    }
    await T.sleep(260);
    const n = view.moves;
    await S.tap(S.actBtn('と宣言'), 660);
    await T.until(() => view.moves > n);
    T.cursorHide();
    await S.calm();
  };
  S.doubt = async () => {
    const n = view.moves;
    await S.tap(S.actBtn('ダウト'), 680);
    await T.until(() => view.moves > n);
    T.cursorHide();
    await T.until(() => document.querySelector('#cutlayer .cutin'));
    await T.until(() => !document.querySelector('#cutlayer .cutin'));
  };
  S.cpu = async () => { const n = view.moves; window.__one = true; window.__hold = false; await T.until(() => view.moves > n); await S.calm(); };
  S.setup = (onTable = false) => {
    const side = document.querySelector('.side').getBoundingClientRect();
    T.capBar = null;
    if (onTable) {
      const pick = document.querySelector('#boardwrap .ld4-pick').getBoundingClientRect();
      const left = 664;
      const width = Math.round(side.left - left - 8);
      const top = 372;
      const maxH = Math.round(pick.top - top - 6);
      T.capBox = { left, top, width, maxH };
    } else {
      const note = document.querySelector('#sidenote'), nr = note.getBoundingClientRect();
      const last = [...note.children].reduce((b, e) => Math.max(b, e.getBoundingClientRect().bottom), nr.top);
      T.capBox = { left: side.left + 12, top: last + 14, width: side.width - 24, maxH: side.bottom - last - 22 };
    }
    T.avoid(['#strip .pl', '#status', '.stagehead', '.side .ops button', '#acts button', '#sheet', '#boardwrap .ld4-seat', '#boardwrap .ld4-bub', '#boardwrap .ld4-count', '#boardwrap .ld4-pick']);
  };
  S.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(400); };
};

// ---- 1. 何をするゲーム？
const step1 = async () => {
  LDX.setup(false);
  await T.sleep(450);
  T.ring('my', LDX.trayBox());
  await T.cap('全員が<em>5個ずつ</em>振ります（見えるのは自分の分だけ）');
  await T.sleep(3500);
  T.clear('my');
  const oppSeats = [...document.querySelectorAll('#boardwrap .ld4-seat')];
  if (oppSeats.length) {
    const rs = oppSeats.map((e) => e.getBoundingClientRect());
    const l = Math.min(...rs.map((r) => r.left)) - 22;
    const r = Math.max(...rs.map((r) => r.right)) + 22;
    const b = Math.max(...rs.map((r) => r.bottom)) + 6;
    const t = Math.max(48, Math.min(...rs.map((r) => r.top)) - 186);
    T.ring('op', { page: { x: l, y: t, w: r - l, h: b - t, rr: 16 } });
  }
  await T.cap('場全体の<em>目の個数</em>を言い合い、うそを見抜きます');
  await T.sleep(3800);
  T.clear('op');
  T.ring('st', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('最後までダイスが残った<em>1人</em>の勝ちです');
  await T.sleep(3200);
  await LDX.end();
};

// ---- 2. 宣言する (あなた「3が4個」→ CPU1「3が5個」→ CPU2「5が5個」)
const step2 = async ({ live }) => {
  LDX.setup(false);
  await T.sleep(450);
  const [m0] = live;
  LDX.ringEl('pk', document.querySelector('#boardwrap .ld4-pick'));
  await T.cap('下の欄で<em>目と個数</em>を選び、場全体の個数を宣言します');
  await T.sleep(2800);
  T.clear('pk');
  await T.cap(null);
  await LDX.bid(m0.face, m0.qty);
  await T.sleep(400);
  LDX.setup(true);
  await T.cap('<em>個数を増やす</em>か同じ数で<em>大きい目</em>です');
  await T.sleep(1500);
  await LDX.cpu();
  await T.sleep(700);
  await LDX.cpu();
  await T.sleep(1800);
  await LDX.end();
};

// ---- 3. ダウトで判定する (ダウト成功! CPU3「4が8個」→ 実際は6個 → CPU3が1個失う)
const step3 = async () => {
  LDX.setup(true);
  await T.sleep(450);
  const bub = document.querySelector('#boardwrap .ld4-bub');
  if (bub) LDX.ringEl('bb', bub);
  await T.cap('うそだと思ったら<em>「ダウト!」</em>を押します');
  await T.sleep(2800);
  T.clear('bb');
  LDX.ringEl('db', LDX.actBtn('ダウト'));
  await T.sleep(900);
  T.clear('db');
  await T.cap(null);
  await LDX.doubt();
  await T.until(() => {
    const n = document.querySelector('#boardwrap .ld4-n');
    return n && Number(n.textContent.trim()) >= 6;
  }, 20000);
  await T.cap('6個で<em>足りません</em>！宣言した相手が1個失います');
  await LDX.calm();
  await T.sleep(1600);
  await LDX.end();
};

// ---- 4. ダウトが外れると (ダウト失敗! CPU3「5が7個」→ 実際は8個 → あなたが1個失う)
const step4 = async () => {
  LDX.setup(true);
  await T.sleep(450);
  const bub = document.querySelector('#boardwrap .ld4-bub');
  if (bub) LDX.ringEl('bb', bub);
  await T.cap('宣言が<em>本当</em>の時にダウトすると…');
  await T.sleep(2600);
  T.clear('bb');
  await T.cap(null);
  await LDX.doubt();
  await T.until(() => {
    const n = document.querySelector('#boardwrap .ld4-n');
    return n && Number(n.textContent.trim()) >= 8;
  }, 20000);
  await T.cap('8個あり<em>宣言以上</em>！あなたが1個失います');
  await LDX.calm();
  await T.sleep(1600);
  await LDX.end();
};

// ---- 5. 「1」はどの目の代わりにもなる (CPU3「4が6個」→ 純4は2個＋「1」が4個＝計6個!)
const step5 = async () => {
  LDX.setup(true);
  await T.sleep(450);
  T.ring('one', LDX.myDieBox(0));
  await T.cap('<em>「1」</em>はどの目にもなれます');
  await T.sleep(3000);
  T.clear('one');
  await T.cap(null);
  await LDX.doubt();
  await T.until(() => {
    const n = document.querySelector('#boardwrap .ld4-n');
    return n && Number(n.textContent.trim()) >= 6;
  }, 20000);
  await T.cap('4と<em>「1」</em>が光り、合計6個と数えます');
  await LDX.calm();
  await T.sleep(1600);
  await LDX.end();
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 };

async function openLiarsAt(env, rec, cpuQ) {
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
  await page.evaluate((r) => resume({ id: 'liarsdice', rec: r, cfg: cfg('liarsdice'), mode: 'cpu' }), rec);
  await page.waitForFunction(() => S.screen === 'play' && view && document.querySelector('#boardwrap .t3view') && document.querySelector('#boardwrap .ld4-pick'), null, { timeout: 60000 });
  await page.evaluate(() => { window.__calm = 0; });
  await page.waitForFunction(() => {
    const t = performance.now();
    if (!view || document.querySelector('#cutlayer .cutin') || t < turnPending || t < animUntil) window.__calm = t;
    else if (!window.__calm) window.__calm = t;
    return window.__calm && t - window.__calm > 1400;
  }, null, { timeout: 60000 });
}

(async () => {
  for (const n of Object.keys(RUN).map(Number)) {
    if (ONLY.length && !ONLY.includes(n)) continue;
    const P = PLAN[n];
    const cpuQ = P.live.filter((x) => x.seat !== 0).map((x) => x.m);
    const env = await launch();
    try {
      await openLiarsAt(env, P.rec, cpuQ);
      await env.page.evaluate(`(${HELP})()`);
      const src = RUN[n].toString();
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(src)].join(''));
      await record(env, path.join(OUT, `ld-v3-step${n}.mp4`), src, { live: P.live }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `ld-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
