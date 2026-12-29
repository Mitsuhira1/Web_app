// 大富豪(新トランプ机)のルール動画(8 本)。局面 = daifugo-steps.json。出力: df-v4-step1.mp4 〜 df-v4-step8.mp4
const path = require('path');
const { launch, openGame, replay, record } = require('./engine.cjs');
const PLAN = require('./daifugo-steps.json');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8;

const HELP = () => {
  const D = (window.DFX = {});
  const card = (id) => document.querySelector(`#boardwrap .hand2 [data-card="${id}"]`);
  const btn = (label) => [...document.querySelectorAll('#acts button')].find((b) => b.textContent.trim().startsWith(label));
  const cardPt = (id) => { const r = card(id).getBoundingClientRect(); return [r.left + 26, r.top + 46]; };
  D.card = card; D.cards = (ids) => ids.map(card);
  D.seat = (s) => document.querySelector(`#boardwrap .tseat[data-seat="${s}"]`);
  D.pick = async (ids) => {
    for (const id of ids) {
      T.cursorOn(); await T.cursorTo({ page: cardPt(id) }, 650); await T.sleep(200);
      await T.press(card(id)); await T.sleep(420);
    }
  };
  D.press = async (label) => {
    const b = btn(label); if (!b) throw new Error('ボタンなし ' + label);
    const r = b.getBoundingClientRect(); T.cursorOn(); await T.cursorTo({ page: [r.left + r.width / 2, r.top + r.height / 2] }, 700); await T.sleep(200);
    const n = view.moves; await T.press(btn(label)); await T.until(() => view.moves > n);
  };
  D.myTurn = () => T.until(() => view && view.human && !busy && !document.querySelector('#cutlayer .cutin') && performance.now() > turnPending && performance.now() > animUntil);
  D.cpu = async () => { const n = view.moves; window.__one = true; window.__hold = false; await T.until(() => view.moves > n); await D.calm(); };
  D.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil);
  D.above = (el, dy = 20) => { const r = el.getBoundingClientRect(); return { page: [r.left + r.width / 2, r.top - dy] }; };
  D.setup = () => {
    const side = document.querySelector('.side').getBoundingClientRect();
    const note = document.querySelector('#sidenote'), nr = note.getBoundingClientRect();
    const last = [...note.children].reduce((b, e) => Math.max(b, e.getBoundingClientRect().bottom), nr.top);
    T.capBar = null;
    T.capBox = { left: side.left + 12, top: last + 18, width: side.width - 24, maxH: side.bottom - last - 28 };
    T.avoid(['#boardwrap .pc', '#boardwrap .tseat', '#boardwrap .pinfo', '#boardwrap .pile2 .none', '#acts button', '#strip .pl', '#status', '.stagehead', '.side .ops button']);
  };
  D.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(450); };
};

// ---- 1. 何をするゲーム?
const step1 = async () => {
  DFX.setup();
  await T.sleep(500);
  T.ring('hand', { el: '#boardwrap .hand2', pad: 2, rr: 14 });
  await T.cap('手札を<em>早く全部出した人</em>が勝ちのゲームです');
  await T.sleep(4200);
  T.clear('hand');
  await T.sleep(220);
  { const r = document.querySelector('#boardwrap .pile2').getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    T.ring('ba', { page: { x: cx - 120, y: cy - 58, w: 240, h: 116, rr: 18 } }); }
  await T.cap('4人で順番に、まん中の<em>「場」</em>へ札を出していきます');
  await T.sleep(4200);
  T.clear('ba');
  await T.sleep(220);
  const hand = [...document.querySelectorAll('#boardwrap .hand2 [data-card]')];
  const first = hand[0], lastTwo = hand.slice(-2);
  T.ring('c3', { el: first, pad: 3, rr: 10 }); T.ring('c2', { els: lastTwo, pad: 3, rr: 10 });
  await T.cap('<em>3</em>が最弱、<em>2</em>が最強。<em>ジョーカー</em>はさらに強い札です');
  await T.sleep(4800);
  await DFX.end();
};

// ---- 2. 札の出し方(1 枚)
const step2 = async ({ human }) => {
  DFX.setup();
  await T.sleep(500);
  await T.cap('前の人の札より<em>強い札</em>を、順番に出していきます');
  await T.sleep(2200);
  await DFX.cpu();
  await T.sleep(450);
  T.ring('f', { els: '#boardwrap .pile2 .pc', pad: 5, rr: 10 });
  await DFX.myTurn();
  await T.cap('場の<em>3</em>より強い札を選んで、<em>「出す」</em>を押します');
  await T.sleep(3000);
  T.clear('f');
  await T.cap(null);
  await DFX.pick(human[0].cards);
  await T.sleep(300);
  await DFX.press('出す');
  T.cursorHide();
  await DFX.calm();
  await T.sleep(600);
  await T.cap('次の人も、さらに強い札を出していきます');
  await T.sleep(900);
  for (let k = 0; k < 3; k++) { await DFX.cpu(); await T.sleep(600); }
  await DFX.myTurn();
  await T.sleep(500);
  await DFX.end();
};

// ---- 3. 同じ数をまとめて出す・パス
const step3 = async ({ human }) => {
  DFX.setup();
  await T.sleep(500);
  await DFX.cpu();
  await DFX.myTurn();
  await T.sleep(350);
  T.ring('f', { els: '#boardwrap .pile2 .pc', pad: 5, rr: 10 });
  await T.cap('同じ数の札は、<em>2枚・3枚</em>まとめて出せます');
  await T.sleep(3400);
  T.clear('f');
  T.ring('h', { els: DFX.cards(human[0].cards), pad: 4, rr: 10 });
  await T.cap('場が2枚なら、こちらも<em>2枚</em>で強い数を出します');
  await T.sleep(3200);
  T.clear('h');
  await T.cap(null);
  await DFX.pick(human[0].cards);
  await T.sleep(300);
  await DFX.press('出す');
  T.cursorHide();
  await DFX.calm();
  await T.sleep(500);
  await DFX.cpu(); await T.sleep(650);
  await DFX.cpu(); await T.sleep(450);
  await DFX.cpu();
  await DFX.myTurn();
  await T.sleep(400);
  T.ring('p2', { el: DFX.seat(2).querySelector('.tnote') || DFX.seat(2), pad: 4, rr: 10 });
  T.ring('p3', { el: DFX.seat(3).querySelector('.tnote') || DFX.seat(3), pad: 4, rr: 10 });
  await T.cap('出せない時や出したくない時は、<em>「パス」</em>します');
  await T.sleep(4200);
  await DFX.end();
};

// ---- 4. 場が流れる・親
const step4 = async ({ human }) => {
  DFX.setup();
  await T.sleep(500);
  await DFX.cpu();
  await DFX.myTurn();
  await T.sleep(400);
  T.ring('h', { el: DFX.card(human[0].cards[0]), pad: 3, rr: 10 });
  await T.cap('強い<em>2</em>を出します。ほかの人が<em>全員パス</em>すると…');
  await T.sleep(2800);
  T.clear('h');
  await T.cap(null);
  await DFX.pick(human[0].cards);
  await DFX.press('出す');
  T.cursorHide();
  await DFX.calm();
  await T.sleep(500);
  for (let k = 0; k < 3; k++) { await DFX.cpu(); await T.sleep(550); }
  await DFX.myTurn();
  await T.sleep(700);
  T.ring('me', { el: '#boardwrap .myseat', pad: 4, rr: 20 });
  await T.cap('<em>「場が流れる」</em>と札が片づき、最後に出した人が<em>「親」</em>になります');
  await T.sleep(4400);
  T.clear('me');
  await T.cap('親は、好きな札を好きな枚数で出せます');
  await T.sleep(1400);
  await T.cap(null);
  await DFX.pick(human[1].cards);
  await DFX.press('出す');
  T.cursorHide();
  await DFX.calm();
  await T.sleep(1600);
  await DFX.end();
};

// ---- 5. 階段
const step5 = async ({ human }) => {
  DFX.setup();
  await T.sleep(500);
  await DFX.myTurn();
  T.ring('h', { els: DFX.cards(human[0].cards), pad: 4, rr: 10 });
  await T.cap('同じマークで<em>3枚以上続いた数</em>を<em>「階段」</em>と言い、まとめて出せます');
  await T.sleep(4400);
  T.clear('h');
  await T.cap(null);
  await DFX.pick(human[0].cards);
  await DFX.press('出す');
  T.cursorHide();
  await DFX.calm();
  await T.sleep(500);
  await T.cap('階段には、同じ枚数の<em>もっと強い階段</em>しか出せません');
  await T.sleep(1400);
  for (let k = 0; k < 3; k++) { await DFX.cpu(); await T.sleep(550); }
  await DFX.myTurn();
  await T.sleep(600);
  await DFX.end();
};

// ---- 6. 革命
const step6 = async ({ human }) => {
  DFX.setup();
  await T.sleep(500);
  await DFX.myTurn();
  T.ring('h', { els: DFX.cards(human[0].cards), pad: 4, rr: 10 });
  await T.cap('同じ数の札を<em>4枚</em>まとめて出すと…');
  await T.sleep(3400);
  T.clear('h');
  await T.cap(null);
  await DFX.pick(human[0].cards);
  await DFX.press('出す');
  T.cursorHide();
  await T.until(() => document.querySelector('#cutlayer .cutin'));
  await DFX.calm();
  await T.sleep(500);
  T.ring('tag', { el: '#boardwrap .tag2.red', pad: 4, rr: 10 });
  await T.cap('<em>「革命」</em>！強さが逆になり、<em>3が最強・2が最弱</em>になります');
  await T.sleep(4400);
  T.clear('tag');
  for (let k = 0; k < 3; k++) { await DFX.cpu(); await T.sleep(500); }
  await T.cap(null);
  await DFX.myTurn();
  await T.sleep(450);
  await DFX.pick(human[1].cards);
  await DFX.press('出す');
  T.cursorHide();
  await DFX.calm();
  await T.sleep(450);
  await DFX.cpu();
  await T.sleep(600);
  T.ring('f', { els: '#boardwrap .pile2 .pc', pad: 5, rr: 10 });
  await T.cap('革命の間は<em>小さい数</em>の方が強いので、Jに5を出せます');
  await T.sleep(4400);
  await DFX.end();
};

// ---- 7. 上がり
const step7 = async ({ human }) => {
  DFX.setup();
  await T.sleep(500);
  await DFX.myTurn();
  T.ring('h', { el: DFX.card(human[0].cards[0]), pad: 3, rr: 10 });
  await T.cap('最後の札を出して手札がなくなったら<em>「上がり」</em>です');
  await T.sleep(3600);
  T.clear('h');
  await T.cap(null);
  await DFX.pick(human[0].cards);
  await DFX.press('出す');
  T.cursorHide();
  await DFX.calm();
  await T.sleep(700);
  { const me = document.querySelector('#boardwrap .myseat'); T.ring('me', { els: [me, ...me.querySelectorAll('.tnote')], pad: 4, rr: 16 }); }
  T.ring('row', { el: document.querySelector('#strip .pl'), pad: 3, rr: 12 });
  await T.cap('上がった順に<em>順位</em>が決まり、全員決まったらその回はおしまいです');
  await T.sleep(4600);
  await DFX.end();
};

// ---- 8. 身分と札の交換
const step8 = async ({ human }) => {
  DFX.setup();
  await T.sleep(500);
  await DFX.myTurn();
  T.ring('st', { el: '#strip', pad: 4, rr: 14 });
  await T.cap('前の順位で<em>「身分」</em>が決まり、2回目からは札を交換します');
  await T.sleep(4800);
  T.clear('st');
  T.ring('h', { els: DFX.cards(human[0].cards), pad: 4, rr: 10 });
  await T.cap('大貧民の強い札2枚が来ています。かわりにいらない札を<em>2枚</em>渡します');
  await T.sleep(4400);
  T.clear('h');
  await T.cap(null);
  await DFX.pick(human[0].cards);
  await DFX.press('渡す');
  T.cursorHide();
  await DFX.calm();
  await T.sleep(500);
  await T.cap('富豪と貧民も1枚ずつ交換します');
  await T.sleep(1600);
  await T.cap(null);
  await DFX.cpu();
  await T.until(() => document.querySelector('#dfExOk'));
  await T.sleep(1800);
  { const ok = document.querySelector('#dfExOk'), r = ok.getBoundingClientRect();
    T.cursorOn(); await T.cursorTo({ page: [r.left + r.width / 2, r.top + r.height / 2] }, 650); await T.sleep(200);
    await T.press(ok); T.cursorHide(); }
  await T.until(() => !document.querySelector('#dfExOk'));
  await DFX.calm();
  await T.sleep(450);
  T.ring('s3', { el: DFX.seat(3), pad: 4, rr: 20 });
  await T.cap('交換が終わったら、<em>大貧民</em>から始めます');
  await T.sleep(4200);
  await DFX.end();
};

const RUN = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6, 7: step7, 8: step8 };

(async () => {
  for (const n of Object.keys(RUN).map(Number)) {
    if (ONLY.length && !ONLY.includes(n)) continue;
    const P = PLAN[n];
    const env = await launch();
    try {
      const cpuQ = [...P.prefix.filter((_, k) => !P.who[k]), ...P.cpu];
      await openGame(env, 'daifugo', null, { seed: '5095', cpuQ, hold: true });
      await env.page.waitForFunction(() => view && !document.querySelector('#cutlayer .cutin'), null, { timeout: 60000 });
      if (P.prefix.length) await replay(env, P.prefix, P.who, { queued: true });
      const got = await env.page.evaluate(() => ({ moves: view.moves, q: window.__cpuQ.length, field: view.board.zones[0].cards.map((c) => c.t) }));
      if (got.moves !== P.prefix.length || got.q !== P.cpu.length || got.field.join() !== P.start.field.join()) throw new Error(`step${n}: 局面が台本と違う ${JSON.stringify(got)}`);
      await env.page.evaluate(() => { window.__calm = 0; });
      await env.page.waitForFunction(() => { const t = performance.now(); if (!view || document.querySelector('#cutlayer .cutin') || t < turnPending || t < animUntil) window.__calm = t; else if (!window.__calm) window.__calm = t; return window.__calm && t - window.__calm > 1200; }, null, { timeout: 60000 });
      await env.page.evaluate(`(${HELP})()`);
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(RUN[n].toString())].join(''));
      await record(env, path.join(OUT, `df-v4-step${n}.mp4`), RUN[n].toString(), { human: P.human }, K);
    } catch (e) {
      console.log(`step${n} 失敗: ${String(e.message).split('\n')[0]}`);
      try { await env.page.screenshot({ path: path.join(OUT, `df-v4-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
