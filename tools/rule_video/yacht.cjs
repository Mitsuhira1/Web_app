// ヨット(3D 盤面)のルール動画(7 本)。局面 = yacht-plan.mjs → yacht-steps.json。出力: ya-v3-step1.mp4 〜 ya-v3-step7.mp4
const { run } = require('./nine.cjs');
const HELP = () => {
  D.row = (i) => document.querySelectorAll('#strip .pl')[i];
  D.die = (i) => D.q(`[data-die="${i}"]`);
  D.cell = (c, k = 0) => D.q(`[data-ycell="${k}-${c}"]`);
  D.tr = (c) => D.cell(c).closest('tr');
  D.union = (els, p, rr = 12) => { const r = els.map((e) => e.getBoundingClientRect()), x = Math.min(...r.map((q) => q.left)) - p, y = Math.min(...r.map((q) => q.top)) - p; return { page: { x, y, w: Math.max(...r.map((q) => q.right)) + p - x, h: Math.max(...r.map((q) => q.bottom)) + p - y, rr } }; };
  D.wide = (el, dx, dy) => { const r = el.getBoundingClientRect(); return { page: { x: r.left - dx, y: r.top - dy, w: r.width + 2 * dx, h: r.height + 2 * dy, rr: 6 } }; };
  D.scores = () => T.ring('s', D.union([D.row(0), D.row(1)], 3));
  D.dice = (v) => [...document.querySelectorAll('#boardwrap [data-die]')].filter((e) => view.board.dice[+e.dataset.die] === v);
  // 振る。革コップから転がり終わり、点の候補が出るまで待つ
  D.roll = async () => { await D.tap(() => D.q('.yroll')); await D.calm(); await T.until(() => document.querySelector('#boardwrap .yp')); await T.sleep(450); };
  // 残すサイコロを押す(3D では手前のくぼみへ移る)
  D.keep = async (v) => {
    const ids = D.dice(v).filter((e) => !e.classList.contains('held')).map((e) => +e.dataset.die);
    for (const i of ids) {
      await D.point(D.die(i), 620);
      await T.press(() => D.die(i));
      await T.sleep(450);
    }
    T.cursorHide();
  };
  D.setup = () => {
    const nr = document.querySelector('#sidenote').getBoundingClientRect(), kv = [...document.querySelectorAll('#sidenote .kv')].pop(), top = (kv ? kv.getBoundingClientRect().bottom : nr.top + 41) + 10;
    T.capBar = null;
    T.capBox = { left: nr.left + 2, top, width: nr.width - 4, maxH: nr.bottom - top - 4 };
    T.avoid(['#boardwrap .yd', '#boardwrap .ysheet', '#boardwrap .yroll', '#strip .pl', '#status', '.stagehead', '.side .ops button', '#sidenote .kv']);
  };
};

const step1 = async () => {
  D.setup(); await T.sleep(500);
  await T.cap('5個のサイコロで<em>役</em>を作り、点を集めるゲームです');
  await T.sleep(4200);
  T.ring('t', { el: D.q('.ysheet'), pad: 3, rr: 12 });
  await T.cap('欄は<em>12個</em>。1回の番で、1つずつ点を書きます');
  await T.sleep(4200);
  T.clear('t'); D.scores();
  await T.cap('全部の欄が埋まった時に、<em>合計</em>が多い人の勝ちです');
  await T.sleep(4200);
  await D.end();
};

const step2 = async () => {
  D.setup(); await T.sleep(500);
  await T.cap('自分の番には、まず5個<em>全部</em>を振ります');
  await T.sleep(3400);
  await T.cap(null);
  await D.roll();
  T.ring('c', (() => { const a = D.cell(0).getBoundingClientRect(), b = D.cell(11).getBoundingClientRect(); return { page: { x: a.left + 8, y: a.top + 1, w: a.width - 16, h: b.bottom - a.top - 2, rr: 6 } }; })(), { thin: 1 });
  await T.cap('今の目を書いたら<em>何点になるか</em>が、ここに出ます');
  await T.sleep(4500);
  await D.end();
};

const step3 = async () => {
  D.setup(); await T.sleep(500);
  await T.cap('<em>5</em>が2個あるので、残すサイコロを押して<em>手前のくぼみ</em>に移します');
  await T.sleep(2400);
  await D.keep(5); await T.sleep(800);
  await T.cap('残りの3個だけを、<em>振り直します</em>');
  await T.sleep(2200);
  await T.cap(null);
  await D.roll();
  await T.cap('5が3個になりました。振り直しは<em>2回まで</em>できます');
  await T.sleep(2600);
  await D.keep(5); await T.sleep(400);
  await T.cap(null);
  await D.roll();
  await T.cap('5が<em>4個</em>そろいました');
  await T.sleep(3800);
  await D.end();
};

const step4 = async () => {
  D.setup(); await T.sleep(500);
  T.ring('r', D.wide(D.tr(7), 6, 0), { thin: 1 });
  await T.cap('同じ目が4個で<em>フォーダイス</em>。5個の合計が点になります');
  await T.sleep(4400);
  T.clear('r');
  await T.cap('書く欄を押して決めます');
  await T.sleep(1800);
  await T.cap(null);
  await D.tap(() => D.cell(7)); await T.sleep(350); await D.calm(); await T.sleep(400);
  T.ring('c', D.wide(D.cell(7), -6, 0), { thin: 1 });
  await T.cap('一度書いた欄は、<em>もう使えません</em>。次は相手の番です');
  await T.sleep(4300);
  await D.end();
};

const step5 = async () => { // 6 が 3 個。小計 45 → 63
  D.setup(); await T.sleep(500);
  const bonus = () => D.q('tr.bonus');
  T.ring('b', D.wide(bonus(), 6, 0), { thin: 1 });
  await T.cap('1の目〜6の目の小計が<em>63点以上</em>になると、35点もらえます');
  await T.sleep(4500);
  T.clear('b');
  await T.cap('今は45点。<em>6の目</em>に18点を書くと、ちょうど63点です');
  await T.sleep(4000);
  await T.cap(null);
  await D.tap(() => D.cell(5)); await T.sleep(350); await D.calm(); await T.sleep(400);
  T.ring('b', D.wide(bonus(), 6, 0), { thin: 1 });
  await T.cap('<em>ボーナスの35点</em>が、合計に入りました');
  await T.sleep(4200);
  await D.end();
};

const step6 = async () => { // 残りは 1の目・2の目・ヨット。どれも 0 点
  D.setup(); await T.sleep(500);
  await T.cap('空いている欄がどれも<em>0点</em>でも、必ず<em>どこか1つ</em>に書きます');
  await T.sleep(4400);
  await T.cap('点が少ない<em>1の目</em>を0点にして、損を小さくします');
  await T.sleep(3400);
  await T.cap(null);
  await D.tap(() => D.cell(0)); await T.sleep(350); await D.calm(); await T.sleep(400);
  T.ring('c', D.wide(D.cell(0), -6, 0), { thin: 1 });
  await T.cap('一度書いた欄は、もう使えません');
  await T.sleep(3800);
  await D.end();
};

const step7 = async () => {
  D.setup(); await T.sleep(500);
  const last = +D.q('.yp[data-cat]').dataset.cat;
  await T.cap('最後の<em>1つ</em>を書きます');
  await T.sleep(2400);
  await T.cap(null);
  await D.tap(() => D.cell(last)); await T.sleep(350); await D.calm(); await T.sleep(450);
  await T.cap('相手も、最後の1つを書きます');
  await T.sleep(2000);
  await T.cap(null);
  window.__holdResult = true;
  await D.cpu(window.__cpuQ.length, 900);
  await D.calm(); await T.sleep(500);
  const n = [0, 1].map((i) => +D.row(i).querySelector('.num').textContent);
  D.scores();
  await T.cap(`<em>${n[0]}点</em>と<em>${n[1]}点</em>で、あなたの勝ちです`);
  await T.sleep(4200);
  await D.end();
  await D.result();
};
// 点の数字の字も先に読み込む: 0123456789
run('yacht', 'ya-v3', require('./yacht-steps.json'), { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6, 7: step7 }, HELP);
