// コヨーテのルール動画(5 本)。使い方は incangold.cjs と同じ(局面 = coyote-plan.mjs → coyote-steps.json)。出力: cy-v3-step1.mp4 〜 cy-v3-step5.mp4
const { run } = require('./nine.cjs');
const HELP = () => {
  D.card = (i) => D.piece('cy-card-' + i);
  D.name = (s) => document.querySelectorAll('#boardwrap .cy3-name')[s === 0 ? 3 : s - 1];
  D.over = (el, dy = 20) => { const r = el.getBoundingClientRect(); return { page: [r.left + r.width / 2, r.top - dy] }; };
  D.setup = () => { D.capAt(552, 362, 330, 180); T.avoid(['#boardwrap .cy3-card', '#boardwrap .cy3-name', '#boardwrap .cy3-bal', '#acts button', '#strip .pl', '.stagehead']); };
};

const step1 = async () => {
  D.setup(); await T.sleep(600);
  T.ring('o', { el: D.card(0), pad: 5, rr: 8 });
  await T.cap('札は1人1枚。<em>自分の札だけ</em>、自分には見えません');
  await T.sleep(4800);
  T.clear('o');
  for (const i of [1, 2, 3]) T.ring('c' + i, { el: D.card(i), pad: 4, rr: 8 });
  await T.cap('ほかの人の札は、全部見えます');
  await T.sleep(4200);
  T.clearPrefix('c');
  for (const i of [0, 1, 2, 3]) T.ring('c' + i, { el: D.card(i), pad: 4, rr: 8 });
  await T.cap('全員の札の<em>合計</em>がいくつかを、読み合うゲームです');
  await T.sleep(4800);
  T.clearPrefix('c');
  T.ring('l', { el: D.name(0), pad: 4, rr: 8 });
  await T.cap('負けるたびに<em>ライフ</em>が1つ減ります。最後まで残った人が勝ちです');
  await T.sleep(5400);
  await D.end();
};

const step2 = async () => {
  D.setup(); await T.sleep(500);
  await T.cap('自分の番には、合計を<em>超えないと思う数</em>を言います');
  await T.sleep(4400);
  await T.cap('見えている札は 4＋1＋3 で8。5なら、まず超えません');
  await T.sleep(3400);
  await D.nudge(() => D.btn('＋'), 4); await T.sleep(500);
  await D.press('5 と宣言');
  await D.calm(); await T.sleep(400);
  await T.cap('次の人は、必ず<em>前より大きい数</em>を言います');
  await T.sleep(2800);
  await D.cpu(1, 1600);
  await D.cpu(1, 1000);
  await T.cap('数は、だんだん<em>合計に近づき</em>ます');
  await T.sleep(4800);
  await D.end();
};

const step3 = async () => {
  D.setup(); await T.sleep(500);
  T.ring('b', { el: D.q('.cy3-bal'), pad: 2, rr: 14 });
  await T.cap('前の人が<em>18</em>と言いました。見えている札は、合わせて10です');
  await T.sleep(5000);
  T.clear('b');
  await T.cap('合計を<em>超えている</em>と思ったら、「コヨーテ！」と言います');
  await T.sleep(4200);
  await T.cap(null);
  await D.press('コヨーテ!');
  await D.calm(); await T.sleep(500);
  T.ring('l', { el: D.name(3), pad: 4, rr: 8 });
  await T.cap('合計は14。超えたので、<em>言いすぎた人</em>のライフが減ります');
  await T.sleep(5800);
  await D.end();
};

const step4 = async () => {
  D.setup(); await T.sleep(500);
  T.ring('b', { el: D.q('.cy3-bal'), pad: 2, rr: 14 });
  await T.cap('今度は<em>15</em>。見えている札は、合わせて8です');
  await T.sleep(4600);
  T.clear('b');
  await T.cap('「コヨーテ！」と言ってみますが…');
  await T.sleep(4100);
  await T.cap(null);
  await D.press('コヨーテ!');
  await D.calm(); await T.sleep(500);
  T.ring('l', { el: D.name(0), pad: 4, rr: 8 });
  await T.cap('自分の札が<em>10</em>で、合計は18でした。15は超えていません');
  await T.sleep(5000);
  await T.cap('この時は、<em>コヨーテと言った人</em>のライフが減ります');
  await T.sleep(4800);
  await D.end();
};

const step5 = async () => {
  D.setup(); await T.sleep(500);
  const i = [1, 2, 3].find((s) => view.board.cards[s].kind === 'double');
  T.ring('d', { el: D.card(i), pad: 4, rr: 8 });
  await T.cap('特別な札もあります。<em>×2</em>は、合計を2倍にします');
  await T.sleep(5000);
  T.clear('d');
  await T.cap('コヨーテと言って、確かめてみます');
  await T.sleep(4100);
  await T.cap(null);
  await D.press('コヨーテ!');
  await D.calm(); await T.sleep(500);
  await T.cap('11の2倍で<em>22</em>。25は、合計を超えていました');
  await T.sleep(4400);
  await T.cap('<em>MAX→0</em>は、いちばん大きい札を0にします');
  await T.sleep(4800);
  await T.cap('<em>?</em>は、最後に山札から1枚めくって足します');
  await T.sleep(4800);
  await D.end();
};

run('coyote', 'cy-v3', require('./coyote-steps.json'), { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 }, HELP);
