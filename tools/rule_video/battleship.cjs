// バトルシップのルール動画(5 本)。使い方は incangold.cjs と同じ(局面 = battleship-plan.mjs → battleship-steps.json)。出力: bs-v4-step1.mp4 〜 bs-v4-step5.mp4
// 海図が画面いっぱいなので、説明の文は右の側板の空いた所(「最近の砲撃」の下)に出す
const { run } = require('./nine.cjs');
const HELP = () => {
  const E = [66, 74, 38], O = [584, 74, 25]; // renderBattleship の盤の場所(PC): 敵の海(配置中は自分の海)・自分の海
  D.cells = (ks, own) => { const [x, y, c] = own ? O : E, cs = ks.map((k) => k % 10), rs = ks.map((k) => Math.floor(k / 10)), a = Math.min(...cs), b = Math.min(...rs), p = own ? 1 : 0; return D.box(x + a * c - p, y + b * c - p, (Math.max(...cs) - a + 1) * c + p * 2, (Math.max(...rs) - b + 1) * c + p * 2, 6); };
  D.sea = (own) => { const [x, y, c] = own ? O : E; return D.box(x - 3, y - 3, c * 10 + 6, c * 10 + 6, 4); };
  D.cell = (k) => D.q(`[data-bscell="${k}"]`);
  // マスを押す(手はまだ進まない) → 発射
  D.aim = async (k, ms = 1100) => { await D.point(D.cell(k), ms); await T.press(D.cell(k)); await T.sleep(700); };
  D.fire = async () => { await T.cap(null); await D.press('発射'); await D.calm(); await T.sleep(500); };
  D.put = async (k, turn, ms = 900) => { await D.aim(k, ms); if (turn) { await D.nudge(() => D.btn('向きを変える'), 1); await T.sleep(500); } await D.point(D.btn('ここに置く'), ms); await T.press(D.btn('ここに置く')); await T.sleep(500); };
  D.setup = (top = 478) => { const r = document.querySelector('#strip .pl').getBoundingClientRect(); T.capBox = { left: r.left + 8, top, width: r.width - 16, maxH: 704 - top }; T.avoid(['.bs-logrow', '#acts button', '#strip .pl', '.stagehead', '#boardwrap .bs-svg', '#boardwrap .bs-mylist', '#boardwrap .bs-roster']); };
};

// ---- 1. 何をするゲーム?
const step1 = async () => {
  D.setup(); await T.sleep(600);
  await T.cap('おたがいに船をかくして、<em>撃ち合う</em>ゲームです');
  await T.sleep(4600);
  T.ring('e', D.sea());
  await T.cap('左は<em>敵の海</em>。船がどこにいるかは、見えません');
  await T.sleep(4800);
  T.clear('e'); T.ring('o', D.sea(true));
  await T.cap('右は<em>自分の海</em>。自分の船が5隻います');
  await T.sleep(4600);
  T.clear('o'); T.ring('r', { el: '#boardwrap .bs-roster', pad: 6, rr: 10 });
  await T.cap('敵の船<em>5隻</em>を、先に<em>全部沈めた</em>人が勝ちです');
  await T.sleep(5000);
  await D.end();
};

// ---- 2. 船を置く
const step2 = async () => {
  D.setup(330); await T.sleep(500);
  await T.cap('まず、自分の海に船を<em>5隻</em>置きます。相手には見えません');
  await T.sleep(5000);
  await T.cap('置きたい<em>マスを押す</em>と、船の影が出ます。「ここに置く」で決めます');
  await T.sleep(4600);
  await D.put(11);
  await T.cap('「向きを変える」を押すと、<em>縦</em>にも置けます');
  await T.sleep(4200);
  await D.put(28, true);
  await T.cap(null);
  await D.put(82, false, 700); await D.put(40, true, 700); await D.put(65, false, 700);
  T.cursorHide(); await T.sleep(400);
  await T.cap('船の<em>重なり</em>と、海からの<em>はみ出し</em>はできません');
  await T.sleep(4800);
  await T.cap('5隻とも置いたら「<em>OK</em>」を押します');
  await T.sleep(4200);
  await T.cap(null);
  await D.point(D.btn('OK')); await T.press(D.btn('OK')); await T.sleep(300); T.cursorHide();
  await T.until(() => view.moves >= 5); await D.cpu(5, 60);
  await D.calm(); await D.myTurn(); await T.sleep(500);
  D.setup();
  await T.cap('相手も置き終わると、<em>攻撃</em>が始まります');
  await T.sleep(4600);
  await D.end();
};

// ---- 3. 撃つ(外れ → 相手の弾が命中 → 命中)
const step3 = async () => {
  D.setup(); await T.sleep(500);
  await T.cap('敵の海の、<em>撃ちたいマス</em>を押してから、「発射」を押します');
  await T.sleep(4600);
  await D.aim(45); await D.fire();
  T.ring('m', D.cells([45]));
  await T.cap('<em>白いピン</em>は外れです。1発撃ったら、相手の番になります');
  await T.sleep(5200);
  await T.cap(null); T.clear('m');
  await D.cpu(1); await D.calm(); await D.myTurn(); await T.sleep(500);
  T.ring('h', D.cells([12], true));
  await T.cap('相手の弾が、自分の船に<em>命中</em>しました。船は、まだ沈みません');
  await T.sleep(5200);
  T.clear('h');
  await T.cap(null);
  await D.aim(21); await D.fire();
  T.ring('m', D.cells([21]));
  await T.cap('<em>赤いピン</em>は命中です。このマスに、敵の船があります');
  await T.sleep(5000);
  await D.end();
};

// ---- 4. 沈める
const step4 = async () => {
  D.setup(); await T.sleep(500);
  T.ring('m', D.cells([21]));
  await T.cap('命中したマスの、上下左右の<em>どこか</em>に、船の続きがあります');
  await T.sleep(5200);
  T.clear('m');
  await D.aim(22); await D.fire();
  T.ring('m', D.cells([21, 22]));
  await T.cap('また命中。この船は、<em>横向き</em>に置いてあるようです');
  await T.sleep(5000);
  await T.cap(null); T.clear('m');
  await D.cpu(1); await D.calm(); await D.myTurn(); await T.sleep(400);
  await D.aim(23); await D.fire();
  T.ring('m', D.cells([21, 22, 23]));
  await T.cap('船の<em>全部のマス</em>に当たると、沈みます。沈んだ船は、姿が見えます');
  await T.sleep(5600);
  T.clear('m'); T.ring('r', { el: '#boardwrap .bs-roster', pad: 6, rr: 10 });
  await T.cap('沈めた船には、ここに<em>赤い線</em>が付きます');
  await T.sleep(4800);
  await D.end();
};

// ---- 5. 勝ち方
const step5 = async () => {
  D.setup(); window.__holdResult = true; await T.sleep(500);
  T.ring('r', { el: '#boardwrap .bs-roster', pad: 6, rr: 10 });
  await T.cap('敵の船は、あと<em>1隻</em>。2マスの<em>潜水艦</em>です');
  await T.sleep(4800);
  T.clear('r'); T.ring('m', D.cells([53]));
  await T.cap('1マスは、もう命中しています。残りの1マスに当てると…');
  await T.sleep(4800);
  T.clear('m');
  await D.aim(54); await D.fire();
  T.ring('r', { el: '#boardwrap .bs-roster', pad: 6, rr: 10 });
  await T.cap('5隻とも沈めました。<em>あなたの勝ち</em>です');
  await T.sleep(4800);
  await D.end(); await D.result();
};

run('battleship', 'bs-v4', require('./battleship-steps.json'), { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 }, HELP, { looseQ: true });
