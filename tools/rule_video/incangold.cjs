// インカの黄金のルール動画(6 本)。使い方:
//   python3 -m http.server -d web 8400 &   (リポジトリの一番上で)
//   node tools/rule_video/incangold-plan.mjs         (局面を変えた時だけ。incangold-steps.json を作り直す)
//   node tools/rule_video/incangold.cjs [出力フォルダ] [ステップ番号...]
// 出力: ig-v3-step1.mp4 〜 ig-v3-step6.mp4(既定は web/pc-firebase/assets/rule-steps/)。説明の文は、テーブルの空いた 3 段目に出す
const { run } = require('./nine.cjs');
const HELP = () => {
  D.card = (i) => D.q(`[data-ig="${i}"]`);
  D.man = (s) => D.piece('ig-token-' + s);
  // 席 s の、テント・手元の宝石・名前をまとめて囲む形
  D.area = (s, part) => { const x = 450 + (s - 1.5) * 190, q = { all: [x - 74, 398, 162, 142], tent: [x - 72, 398, 90, 112], held: [x + 14, 478, 58, 32] }[part || 'all']; return D.box(...q); };
  D.setup = () => { D.capAt(116, 266, 768, 128); T.avoid(['#boardwrap .ig3-card', '#boardwrap .ig3-tent', '#boardwrap .cy3-name', '#boardwrap .ig3-num', '#acts button', '#strip .pl', '.stagehead']); };
};

// ---- 1. 何をするゲーム?
const step1 = async () => {
  D.setup(); await T.sleep(600);
  T.ring('me', D.area(0)); T.ring('man', { el: D.man(0), pad: 3, rr: 20 });
  await T.cap('みんなで遺跡を探検し、<em>宝石</em>を集めるゲームです');
  await T.sleep(4600);
  T.clear('me', 'man'); T.ring('t', D.area(0, 'tent'));
  await T.cap('<em>自分のテント</em>に、いちばん多く持ち帰った人が勝ちです');
  await T.sleep(5000);
  T.clear('t');
  await T.cap('奥へ<em>進む</em>か、テントに<em>帰る</em>か。全員が同時に選びます');
  await T.sleep(4600);
  await D.press('進む');
  await D.cpu(2);
  await T.cap(null);
  await D.cpu(1);
  await D.calm(); await D.myTurn(); await T.sleep(500);
  T.ring('new', { el: D.card(1), pad: 3, rr: 8 });
  await T.cap('誰かが進むと、<em>札を1枚めくって</em>道につなげます');
  await T.sleep(5000);
  await T.cap(null); T.clearAll(); await T.sleep(500);
};

// ---- 2. 宝石を分け合う(15 → 3 個ずつ、3 個余る)
const step2 = async () => {
  D.setup(); await T.sleep(500);
  await T.cap('全員が「進む」を選ぶと…');
  await T.sleep(2600);
  await D.press('進む');
  await D.cpu(2); await T.cap(null); await D.cpu(1);
  await D.calm(); await D.myTurn(); await T.sleep(400);
  T.ring('c', { el: D.card(1), pad: 3, rr: 8 });
  await T.cap('宝石が<em>15個</em>出ました。遺跡にいる4人で、同じ数ずつ分けます');
  await T.sleep(5400);
  T.clear('c');
  for (let s = 0; s < 4; s++) T.ring('h' + s, D.area(s, 'held'));
  await T.cap('1人<em>3個</em>ずつ。前の1個と合わせて、手元は<em>4個</em>です');
  await T.sleep(5400);
  T.clearPrefix('h');
  { const r = D.card(1).querySelector('.ig3-left').getBoundingClientRect(); T.ring('l', { page: { x: r.left - 4, y: r.top - 5, w: r.width + 8, h: r.height + 10, rr: 16 } }); }
  await T.cap('分けきれない<em>3個</em>は、札の上に残ります');
  await T.sleep(4800);
  await T.cap(null); T.clearAll(); await T.sleep(500);
};

// ---- 3. 「帰る」で確保する
const step3 = async () => {
  D.setup(); await T.sleep(500);
  T.ring('h', D.area(0, 'held'));
  await T.cap('手元の宝石は、<em>テントに帰るまで</em>自分の物になりません');
  await T.sleep(5000);
  T.clear('h');
  await T.cap('ほかの3人は進み、<em>あなただけ</em>が帰ると…');
  await T.sleep(3400);
  await D.press('帰る');
  await D.cpu(2); await T.cap(null); await D.cpu(1);
  await D.calm(); await T.sleep(500);
  T.ring('t', D.area(0, 'tent'));
  await T.cap('手元の<em>6個</em>と、道に残っていた<em>5個</em>が、テントに入りました');
  await T.sleep(5600);
  T.clear('t');
  await T.cap('2人以上で帰った時は、道に残った宝石を<em>同じ数ずつ</em>分けます');
  await T.sleep(5200);
  await T.cap('帰った人は、このラウンドが終わるまで<em>お休み</em>です');
  await T.sleep(4600);
  await T.cap(null); T.clearAll(); await T.sleep(500);
};

// ---- 4. 同じ障害が 2 枚でバースト(炎)
const step4 = async () => {
  D.setup(); await T.sleep(500);
  const fire = [...document.querySelectorAll('#boardwrap [data-ig]')].find((e) => /炎/.test(e.textContent));
  T.ring('f', { el: fire, pad: 3, rr: 8 });
  await T.cap('赤いふちの札は<em>障害</em>です。1枚目は、出ても何も起きません');
  await T.sleep(5200);
  T.clear('f');
  await T.cap('ところが、<em>同じ障害がもう1枚</em>出ると…');
  await T.sleep(3200);
  await D.press('進む');
  await D.cpu(2); await T.cap(null); await D.cpu(1);
  await D.calm(); await D.myTurn(); await T.sleep(500);
  await T.cap('<em>バースト</em>です。遺跡にいた人は、手元の宝石を全部なくします');
  await T.sleep(5400);
  T.ring('t', D.area(0, 'tent'));
  await T.cap('先にテントへ入れた宝石は、なくなりません');
  await T.sleep(4600);
  T.clear('t');
  await T.cap('バーストで出た障害は<em>1枚だけ</em>山札から外れ、次のラウンドが始まります');
  await T.sleep(5400);
  await T.cap(null); T.clearAll(); await T.sleep(500);
};

// ---- 5. 遺物は 1 人で帰った時だけ
const step5 = async () => {
  D.setup(); await T.sleep(500);
  const i = view.board.pathCards.findIndex((c) => c.kind === 'artifact');
  T.ring('a', { el: D.card(i), pad: 3, rr: 8 });
  await T.cap('宝物の絵の札は<em>遺物</em>です。出ても、分け合いません');
  await T.sleep(5000);
  await T.cap('<em>1人だけで帰った人</em>が、持ち帰れます');
  await T.sleep(4400);
  T.clear('a');
  await D.press('帰る');
  await D.cpu(2); await T.cap(null); await D.cpu(1);
  await D.calm(); await T.sleep(500);
  T.ring('t', D.area(0, 'tent'));
  await T.cap('宝石 5＋4個に、遺物の<em>5点</em>を足して、テントは<em>14</em>です');
  await T.sleep(5600);
  T.clear('t');
  await T.cap('遺物は、3つ目までが<em>5点</em>、4つ目と5つ目は<em>10点</em>です');
  await T.sleep(5200);
  await T.cap(null); T.clearAll(); await T.sleep(500);
};

// ---- 6. 5 ラウンドで終わり
const step6 = async () => {
  D.setup(); window.__holdResult = true; await T.sleep(500);
  { const r = document.querySelector('#roundtag, .roundtag') || [...document.querySelectorAll('.stagehead *')].find((e) => /^ラウンド/.test(e.textContent.trim()) && !e.children.length); if (r) T.ring('r', { el: r, pad: 4, rr: 20 }); }
  await T.cap('全員が帰るか、バーストすると、1ラウンドが終わります');
  await T.sleep(4800);
  await T.cap('これを<em>5ラウンド</em>くり返します。いまは最後のラウンドです');
  await T.sleep(5000);
  T.clear('r');
  await T.cap('残っているのは<em>あなただけ</em>。欲ばらずに帰ると…');
  await T.sleep(3600);
  await D.press('帰る');
  await T.cap(null);
  await D.calm(); await T.sleep(500);
  T.ring('t', D.area(0, 'tent'));
  await T.cap('テントの宝石がいちばん多い<em>あなたの勝ち</em>です');
  await T.sleep(4800);
  await T.cap(null); T.clearAll(); await T.sleep(400);
  window.__holdResult = false; if (window.__resultPending) window.__resultPending();
  await T.sleep(4200);
};

run('incangold', 'ig-v3', require('./incangold-steps.json'), { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6 }, HELP);
