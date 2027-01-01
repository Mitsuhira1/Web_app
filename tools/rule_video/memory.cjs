// 神経衰弱(新トランプ机)のルール動画(6 本)。局面 = memory-plan.mjs → memory-steps.json。出力: mm-v4-step1.mp4 〜 mm-v4-step6.mp4
const { run } = require('./nine.cjs');
const HELP = () => {
  D.card = (i) => D.q(`[data-pos="${i}"]`);
  D.row = (i) => document.querySelectorAll('#strip .pl')[i];
  D.union = (els, p) => { const r = els.map((e) => e.getBoundingClientRect()), x = Math.min(...r.map((q) => q.left)) - p, y = Math.min(...r.map((q) => q.top)) - p; return { page: { x, y, w: Math.max(...r.map((q) => q.right)) + p - x, h: Math.max(...r.map((q) => q.bottom)) + p - y, rr: 14 } }; };
  D.ringCard = (id, i) => T.ring(id, { el: D.card(i), pad: 1, rr: 7 }, { thin: 1 });
  D.flip = (i) => D.tap(() => D.card(i));
  D.open = () => [...document.querySelectorAll('#boardwrap .mgrid .miss')].length;
  D.gone = (i) => D.card(i).classList.contains('mem-empty');
  D.setup = () => {
    const nr = document.querySelector('#sidenote').getBoundingClientRect(), top = nr.top + 53;
    T.capBar = null;
    T.capBox = { left: nr.left + 2, top, width: nr.width - 4, maxH: nr.bottom - top - 4 };
    T.avoid(['#boardwrap .pc', '#strip .pl', '#status', '.stagehead', '.side .ops button', '#sidenote .kv']);
  };
};

const step1 = async () => {
  D.setup(); await T.sleep(500);
  await T.cap('裏返した札から、<em>同じ数字の2枚</em>を見つけるゲームです');
  await T.sleep(4300);
  T.ring('s', D.union([D.row(0), D.row(1)], 3));
  await T.cap('取った<em>組の数</em>はここに出ます。札がなくなった時に多い人の勝ちです');
  await T.sleep(4600);
  await D.end();
};

const step2 = async () => { // 札 3 と 8
  D.setup(); await T.sleep(500);
  await T.cap('自分の番では、札を<em>2枚</em>めくります');
  await T.sleep(3400);
  await T.cap(null);
  await D.flip(9); await T.sleep(500);
  D.ringCard('a', 9);
  await T.cap('1枚目は<em>3</em>。数字と場所を覚えておきましょう');
  await T.sleep(4000);
  T.clear('a'); await T.cap(null);
  await D.flip(12);
  await T.cap('2枚目は<em>8</em>。数字がちがうので、ペアになりません');
  await T.sleep(4200);
  await D.end();
};

const step3 = async () => { // 8 / 相手は 7 と 6
  D.setup(); await T.sleep(500);
  await T.cap('ちがう数字だと、2枚は<em>裏にもどります</em>');
  await T.sleep(2800);
  await T.cap(null);
  await D.flip(12);
  await T.until(() => D.open() === 2); await T.until(() => D.open() === 0); await T.sleep(900);
  await T.cap('次は<em>相手の番</em>です。めくった札をよく見ておきましょう');
  await T.sleep(3200);
  await D.cpu(1, 1200); await D.cpu(1, 300);
  await T.until(() => D.open() === 0); await D.calm(); await T.sleep(400);
  await T.cap('相手の札は<em>7</em>と<em>6</em>。これも覚えておくと役に立ちます');
  await T.sleep(4200);
  await D.end();
};

const step4 = async () => { // 7 と 7
  D.setup(); await T.sleep(500);
  await D.flip(11); await T.sleep(500);
  D.ringCard('a', 11);
  await T.cap('1枚目は<em>7</em>でした');
  await T.sleep(3200);
  T.clear('a');
  D.ringCard('b', 17);
  await T.cap('相手がさっき、<em>ここで7</em>をめくっていました');
  await T.sleep(3800);
  T.clear('b'); await T.cap(null);
  await D.flip(17);
  await T.until(() => D.gone(17)); await D.calm(); await T.sleep(400);
  T.ring('s', { el: D.row(0), pad: 3, rr: 12 });
  await T.cap('同じ数字ならマークがちがっても<em>ペア</em>。盤から消えて1組になります');
  await T.sleep(4600);
  await D.end();
};

const step5 = async () => { // 5 と 2
  D.setup(); await T.sleep(500);
  await T.cap('ペアを取った人は、<em>続けて</em>2枚めくれます');
  await T.sleep(3600);
  await T.cap(null);
  await D.flip(1); await T.sleep(1000);
  await D.flip(20);
  await T.until(() => D.open() === 2); await T.until(() => D.open() === 0); await T.sleep(500);
  await T.cap('ちがう数字が出たら、そこで番は終わり。<em>相手の番</em>になります');
  await T.sleep(4400);
  await D.end();
};

const step6 = async () => {
  D.setup(); await T.sleep(500);
  const last = [...document.querySelectorAll('#boardwrap .mgrid [data-k]')].map((e) => +e.dataset.pos);
  if (last.length !== 2) throw new Error('残りの札 ' + last);
  last.forEach((i) => D.ringCard('c' + i, i));
  await T.cap('残りはあと<em>1組</em>。今はあなたが7組、相手が5組です');
  await T.sleep(4200);
  T.clearPrefix('c'); await T.cap(null);
  window.__holdResult = true;
  await D.flip(last[0]); await T.sleep(700);
  await D.flip(last[1]);
  await T.until(() => last.every(D.gone)); await D.calm(); await T.sleep(400);
  T.ring('s', D.union([D.row(0), D.row(1)], 3));
  await T.cap('札がなくなったらおしまい。8組と5組で<em>あなたの勝ち</em>です');
  await T.sleep(4400);
  await D.end();
  await D.result();
};

run('memory', 'mm-v4', require('./memory-steps.json'), { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6 }, HELP, { setup: (page) => page.click('[data-seg$="cards"] button[data-v="26"]') });
