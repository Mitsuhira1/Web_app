// ヨットのルール動画(7 本)。使い方は coyote.cjs と同じ(局面 = yacht-plan.mjs → yacht-steps.json)。出力: ya-v2-step1.mp4 〜 ya-v2-step7.mp4
const { run } = require('./nine.cjs');
const HELP = () => {
  D.row = (i) => document.querySelectorAll('#strip .pl')[i];
  D.die = (i) => D.q(`[data-die="${i}"]`);
  D.cell = (c, k = 0) => D.q(`[data-ycell="${k}-${c}"]`);
  D.tr = (c) => D.cell(c).closest('tr');
  D.union = (els, p, rr = 12) => { const r = els.map((e) => e.getBoundingClientRect()), x = Math.min(...r.map((q) => q.left)) - p, y = Math.min(...r.map((q) => q.top)) - p; return { page: { x, y, w: Math.max(...r.map((q) => q.right)) + p - x, h: Math.max(...r.map((q) => q.bottom)) + p - y, rr } }; };
  // 表の行・マスの囲み。左の名前や「5個の合計」の字にかからないよう、行は横へ広げ、マスは内側へ寄せる
  D.wide = (el, dx, dy) => { const r = el.getBoundingClientRect(); return { page: { x: r.left - dx, y: r.top - dy, w: r.width + 2 * dx, h: r.height + 2 * dy, rr: 6 } }; };
  D.scores = () => T.ring('s', D.union([D.row(0), D.row(1)], 3));
  D.dice = (v) => [...document.querySelectorAll('#boardwrap [data-die]')].filter((e) => +e.dataset.v === v);
  // 振る。サイコロが止まって、点の候補が出るまで待つ
  D.roll = async () => { await D.tap(() => D.q('.yroll')); await T.until(() => document.querySelector('#boardwrap .yp')); await T.sleep(500); };
  // 残すサイコロを押す
  D.keep = async (v) => { for (const i of D.dice(v).filter((e) => !e.classList.contains('held')).map((e) => +e.dataset.die)) { await D.point(D.die(i), 700); await T.press(D.die(i)); await T.sleep(350); } T.cursorHide(); };
  D.setup = () => {
    const nr = document.querySelector('#sidenote').getBoundingClientRect(), kv = [...document.querySelectorAll('#sidenote .kv')].pop(), top = (kv ? kv.getBoundingClientRect().bottom : nr.top + 41) + 10;
    T.capBox = { left: nr.left + 2, top, width: nr.width - 4, maxH: nr.bottom - top - 4 };
    T.avoid(['#boardwrap .yd', '#boardwrap .ysheet', '#boardwrap .yroll', '#strip .pl', '#status', '.stagehead', '.side .ops button', '#sidenote .kv']);
  };
};

const step1 = async () => {
  D.setup(); await T.sleep(700);
  await T.cap('5個のサイコロで<em>役</em>を作り、点を集めるゲームです');
  await T.sleep(5000);
  T.ring('t', { el: D.q('.ysheet'), pad: 3, rr: 12 });
  await T.cap('欄は<em>12個</em>。1回の番で、1つずつ点を書きます');
  await T.sleep(5000);
  T.clear('t'); D.scores();
  await T.cap('全部の欄が埋まった時に、<em>合計</em>が多い人の勝ちです');
  await T.sleep(5000);
  await D.end();
};

const step2 = async () => {
  D.setup(); await T.sleep(700);
  await T.cap('自分の番には、まず5個<em>全部</em>を振ります');
  await T.sleep(4000);
  await D.roll();
  T.ring('c', (() => { const a = D.cell(0).getBoundingClientRect(), b = D.cell(11).getBoundingClientRect(); return { page: { x: a.left + 8, y: a.top + 1, w: a.width - 16, h: b.bottom - a.top - 2, rr: 6 } }; })(), { thin: 1 });
  await T.cap('今の目を書いたら<em>何点になるか</em>が、ここに出ます');
  await T.sleep(5400);
  await D.end();
};

const step3 = async () => {
  D.setup(); await T.sleep(700);
  await T.cap('<em>5</em>が2個あるので、5を集めます');
  await T.sleep(3800);
  await T.cap('残すサイコロを押すと、<em>黄色い枠</em>が付きます');
  await T.sleep(1800);
  await D.keep(5); await T.sleep(1600);
  await T.cap('残りの3個だけを、<em>振り直します</em>');
  await T.sleep(2800);
  await D.roll(); await T.sleep(700);
  await T.cap('5が3個になりました。振り直しは<em>2回まで</em>できます');
  await T.sleep(3000);
  await D.keep(5); await T.sleep(500);
  await D.roll();
  await T.cap('5が<em>4個</em>そろいました');
  await T.sleep(4200);
  await D.end();
};

const step4 = async () => {
  D.setup(); await T.sleep(700);
  T.ring('r', D.wide(D.tr(7), 6, 0), { thin: 1 });
  await T.cap('同じ目が4個で<em>フォーダイス</em>。5個の合計が点になります');
  await T.sleep(5200);
  T.clear('r');
  await T.cap('書く欄を押して決めます');
  await T.sleep(2400);
  await D.tap(() => D.cell(7)); await T.sleep(500); await D.calm(); await T.sleep(600);
  T.ring('c', D.wide(D.cell(7), -6, 0), { thin: 1 });
  await T.cap('一度書いた欄は、<em>もう使えません</em>。次は相手の番です');
  await T.sleep(5200);
  await D.end();
};

const step5 = async () => { // 6 が 3 個。小計 45 → 63
  D.setup(); await T.sleep(700);
  const bonus = () => D.q('tr.bonus');
  T.ring('b', D.wide(bonus(), 6, 0), { thin: 1 });
  await T.cap('1の目〜6の目の小計が<em>63点以上</em>になると、35点もらえます');
  await T.sleep(5400);
  T.clear('b');
  await T.cap('今は45点。<em>6の目</em>に18点を書くと、ちょうど63点です');
  await T.sleep(5000);
  await D.tap(() => D.cell(5)); await T.sleep(500); await D.calm(); await T.sleep(600);
  T.ring('b', D.wide(bonus(), 6, 0), { thin: 1 });
  await T.cap('<em>ボーナスの35点</em>が、合計に入りました');
  await T.sleep(5000);
  await D.end();
};

const step6 = async () => { // 残りは 1の目・2の目・ヨット。どれも 0 点
  D.setup(); await T.sleep(700);
  await T.cap('空いている欄が、どれも<em>0点</em>の時もあります');
  await T.sleep(4600);
  await T.cap('それでも、必ず<em>どこか1つ</em>に書きます');
  await T.sleep(4200);
  await T.cap('とれても点が少ない<em>1の目</em>を、0点にします');
  await T.sleep(3600);
  await D.tap(() => D.cell(0)); await T.sleep(500); await D.calm(); await T.sleep(600);
  T.ring('c', D.wide(D.cell(0), -6, 0), { thin: 1 });
  await T.cap('この欄も、もう使えません');
  await T.sleep(4200);
  await D.end();
};

const step7 = async () => {
  D.setup(); await T.sleep(700);
  const last = +D.q('.yp[data-cat]').dataset.cat;
  await T.cap('最後の<em>1つ</em>を書きます');
  await T.sleep(3200);
  await D.tap(() => D.cell(last)); await T.sleep(500); await D.calm(); await T.sleep(600);
  await T.cap('相手も、最後の1つを書きます');
  await T.sleep(2600);
  window.__holdResult = true;
  await D.cpu(window.__cpuQ.length, 1700);
  await D.calm(); await T.sleep(700);
  const n = [0, 1].map((i) => +D.row(i).querySelector('.num').textContent);
  D.scores();
  await T.cap(`<em>${n[0]}点</em>と<em>${n[1]}点</em>で、あなたの勝ちです`);
  await T.sleep(5000);
  await D.end();
  await D.result();
};
// 点の数字の字も先に読み込む: 0123456789
run('yacht', 'ya-v2', require('./yacht-steps.json'), { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6, 7: step7 }, HELP);
