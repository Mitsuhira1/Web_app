// スカルのルール動画(5 本)。使い方は incangold.cjs と同じ(局面 = skull-plan.mjs → skull-steps.json)。出力: sk-v3-step1.mp4 〜 sk-v3-step5.mp4
// 説明の文は、自分の布の右の、テーブルの空いた所に出す
const { run } = require('./nine.cjs');
const HELP = () => {
  const SEAT = [[450, 420, 204], [132, 262, 160], [450, 98, 160], [768, 262, 160]]; // renderSkull の布の場所(4 人)
  D.cloth = (s) => { const [x, y, w] = SEAT[s]; return D.box(x - w / 2 - 3, y - w / 2 - 3, w + 6, w + 6, 8); };
  D.name = (s) => document.querySelectorAll('#boardwrap .sk3-name')[s === 0 ? 3 : s - 1];
  D.hand = () => [...document.querySelectorAll('#boardwrap [data-piece^="sk-hand-"]')];
  D.top = (s) => { const a = [...document.querySelectorAll(`#boardwrap [data-piece^="sk-${s}-"]`)]; return a[a.length - 1]; };
  D.turnBtn = (s) => D.q(`[data-m="${200 + s}"]`);
  D.setup = () => { D.capAt(566, 372, 326, 180); T.avoid(['#boardwrap .sk3-disc', '#boardwrap .cy3-name', '#boardwrap .cy3-bal', '#acts button', '#strip .pl', '.stagehead']); };
};

const step1 = async () => {
  D.setup(); await T.sleep(600);
  T.ring('h', { els: D.hand(), pad: 4, rr: 30 });
  await T.cap('手札は<em>花</em>が3枚と、<em>ドクロ</em>が1枚です');
  await T.sleep(4600);
  T.clear('h');
  await T.cap('まず全員が、1枚ずつ<em>伏せて</em>置きます');
  await T.sleep(3200);
  await D.tap(() => D.q('[data-m="100"]'));
  await D.cpu(3, 700);
  await D.myTurn();
  await T.cap('何が伏せてあるかは、<em>置いた人しか</em>知りません');
  await T.sleep(4600);
  await T.cap('ドクロを避けて、<em>花だけをめくれたら</em>1点です');
  await T.sleep(4600);
  T.ring('p', { el: D.name(0), pad: 3, rr: 6 });
  await T.cap('先に<em>2点</em>取った人が勝ちです');
  await T.sleep(4600);
  await D.end();
};

const step2 = async () => {
  D.setup(); await T.sleep(500);
  await T.cap('自分の番には、札をもう1枚<em>置く</em>か…');
  await T.sleep(3000);
  await D.tap(() => D.q('[data-m="100"]'));
  await D.cpu(1, 700);
  await T.cap('花だけをめくれると思う<em>枚数を宣言</em>します');
  await T.sleep(2600);
  await D.cpu(1, 900);
  await T.sleep(1800);
  await T.cap('宣言が出たら、もっと<em>多い枚数</em>を言うか、<em>パス</em>します');
  await T.sleep(5000);
  await T.cap(null);
  await D.cpu(1, 600);
  await D.myTurn(); await T.sleep(500);
  await D.press('3枚で宣言');
  await D.cpu(2, 600);
  await D.myTurn();
  await T.cap('ほかの全員がパス。<em>あなた</em>が3枚めくります');
  await T.sleep(4800);
  await D.end();
};

const step3 = async () => {
  D.setup(); await T.sleep(500);
  await T.cap('めくるのは、必ず<em>自分の山から</em>です');
  await T.sleep(3400);
  await D.tap(() => D.turnBtn(0)); await D.calm(); await D.myTurn(); await T.sleep(700);
  await D.tap(() => D.turnBtn(0)); await D.calm(); await D.myTurn(); await T.sleep(500);
  await T.cap('どちらも花。あと<em>1枚</em>は、<em>好きな人</em>の山からめくります');
  await T.sleep(5200);
  await T.cap(null);
  await D.tap(() => D.turnBtn(1));
  await D.calm(); await T.sleep(500);
  T.ring('p', { el: D.name(0), pad: 3, rr: 6 });
  await T.cap('3枚とも花。成功して<em>1点</em>です');
  await T.sleep(4600);
  await D.end();
};

const step4 = async () => {
  D.setup(); await T.sleep(500);
  await T.cap('2枚と宣言しました。まず自分の山をめくります');
  await T.sleep(3000);
  await D.tap(() => D.turnBtn(0)); await D.calm(); await D.myTurn(); await T.sleep(500);
  await T.cap('次は、右の人の山。もし<em>ドクロ</em>だったら…');
  await T.sleep(4200);
  await T.cap(null);
  await D.tap(() => D.turnBtn(3));
  await D.calm(); await T.sleep(600);
  T.ring('h', { els: D.hand(), pad: 4, rr: 30 });
  await T.cap('失敗です。<em>札を1枚失い</em>、残り3枚で続けます');
  await T.sleep(5000);
  T.clear('h');
  await T.cap('人のドクロなら、失う札は<em>くじ引き</em>で決まります');
  await T.sleep(4600);
  await T.cap('自分のドクロなら、失う札を<em>自分で選べます</em>');
  await T.sleep(4600);
  await T.cap('札が全部なくなった人は、<em>脱落</em>です');
  await T.sleep(4400);
  await D.end();
};

const step5 = async () => {
  D.setup(); window.__holdResult = true; await T.sleep(500);
  T.ring('p', { el: D.name(0), pad: 3, rr: 6 });
  await T.cap('いま<em>1点</em>です。もう一度成功すれば勝ちです');
  await T.sleep(4400);
  T.clear('p'); await T.cap(null);
  await D.tap(() => D.turnBtn(0)); await D.calm(); await D.myTurn(); await T.sleep(500);
  await D.tap(() => D.turnBtn(0)); await D.calm(); await D.myTurn(); await T.sleep(500);
  await D.tap(() => D.turnBtn(1));
  await D.calm(); await T.sleep(500);
  T.ring('p', { el: D.name(0), pad: 3, rr: 6 });
  await T.cap('<em>2点</em>になり、あなたの勝ちです');
  await T.sleep(4400);
  T.clear('p');
  await T.cap('ほかの全員が脱落した時も、残った1人の勝ちです');
  await T.sleep(4600);
  await D.end(); await D.result();
};

run('skull', 'sk-v3', require('./skull-steps.json'), { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 }, HELP);
