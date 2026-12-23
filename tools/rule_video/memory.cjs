// 神経衰弱のルール動画(6 本)。使い方は coyote.cjs と同じ(局面 = memory-plan.mjs → memory-steps.json)。出力: mm-v3-step1.mp4 〜 mm-v3-step6.mp4
// アプリの動き: そろった 2 枚は約 1 秒後に盤から消える。外れた 2 枚は約 1.2 秒後に裏へ戻る。囲みは、その前に消す(もう無い札を囲まない)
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
    T.capBox = { left: nr.left + 2, top, width: nr.width - 4, maxH: nr.bottom - top - 4 };
    T.avoid(['#boardwrap .pc', '#strip .pl', '#status', '.stagehead', '.side .ops button', '#sidenote .kv']);
  };
};

const step1 = async () => {
  D.setup(); await T.sleep(700);
  await T.cap('裏返した札から、<em>同じ数字の2枚</em>を見つけるゲームです');
  await T.sleep(5200);
  T.ring('s', D.union([D.row(0), D.row(1)], 3));
  await T.cap('取った<em>組の数</em>は、ここに出ます');
  await T.sleep(4600);
  T.clear('s');
  await T.cap('札がなくなった時に、<em>組が多い人</em>の勝ちです');
  await T.sleep(5000);
  await D.end();
};

const step2 = async () => { // 札 3 と 8
  D.setup(); await T.sleep(700);
  await T.cap('自分の番では、札を<em>2枚</em>めくります');
  await T.sleep(4200);
  await D.flip(9); await T.sleep(700);
  D.ringCard('a', 9);
  await T.cap('1枚目は<em>3</em>。数字と場所を、覚えておきましょう');
  await T.sleep(5000);
  T.clear('a'); await T.cap(null);
  await D.flip(12);
  await T.cap('2枚目は<em>8</em>。数字がちがうので、ペアになりません');
  await T.sleep(5400);
  await D.end();
};

const step3 = async () => { // 8 / 相手は 7 と 6
  D.setup(); await T.sleep(700);
  await T.cap('ちがう数字だと、2枚は<em>裏にもどります</em>');
  await T.sleep(3400);
  await D.flip(12);
  await T.until(() => D.open() === 2); await T.until(() => D.open() === 0); await T.sleep(1500);
  await T.cap('次は<em>相手の番</em>です。めくった札を、よく見ておきましょう');
  await T.sleep(4600);
  await D.cpu(1, 1800); await D.cpu(1, 300);
  await T.until(() => D.open() === 0); await D.calm(); await T.sleep(500);
  await T.cap('相手の札は<em>7</em>と<em>6</em>。これも、覚えておくと役に立ちます');
  await T.sleep(5200);
  await D.end();
};

const step4 = async () => { // 7 と 7
  D.setup(); await T.sleep(700);
  await D.flip(11); await T.sleep(700);
  D.ringCard('a', 11);
  await T.cap('1枚目は<em>7</em>でした');
  await T.sleep(4000);
  T.clear('a');
  D.ringCard('b', 17);
  await T.cap('相手がさっき、<em>ここで7</em>をめくっていました');
  await T.sleep(4800);
  T.clear('b'); await T.cap(null);
  await D.flip(17);
  await T.until(() => D.gone(17)); await D.calm(); await T.sleep(500);
  await T.cap('同じ数字なら、マークがちがっても<em>ペア</em>です');
  await T.sleep(5000);
  T.ring('s', { el: D.row(0), pad: 3, rr: 12 });
  await T.cap('取った2枚は盤から消えて、<em>1組</em>になります');
  await T.sleep(5000);
  await D.end();
};

const step5 = async () => { // 5 と 2
  D.setup(); await T.sleep(700);
  await T.cap('ペアを取った人は、<em>続けて</em>2枚めくれます');
  await T.sleep(4600);
  await T.cap(null);
  await D.flip(1); await T.sleep(1300);
  await D.flip(20);
  await T.until(() => D.open() === 2); await T.until(() => D.open() === 0); await T.sleep(700);
  await T.cap('今度は<em>5</em>と<em>2</em>で、ちがう数字でした');
  await T.sleep(4400);
  await T.cap('ちがえば、そこで番は終わり。<em>相手の番</em>になります');
  await T.sleep(5000);
  await D.end();
};

const step6 = async () => {
  D.setup(); await T.sleep(700);
  const last = [...document.querySelectorAll('#boardwrap .mgrid [data-k]')].map((e) => +e.dataset.pos);
  if (last.length !== 2) throw new Error('残りの札 ' + last);
  last.forEach((i) => D.ringCard('c' + i, i));
  await T.cap('残りは、あと<em>1組</em>です');
  await T.sleep(4200);
  T.clearPrefix('c');
  T.ring('s', D.union([D.row(0), D.row(1)], 3));
  await T.cap('今は、あなたが<em>7組</em>、相手が<em>5組</em>です');
  await T.sleep(4800);
  T.clear('s'); await T.cap(null);
  window.__holdResult = true;
  await D.flip(last[0]); await T.sleep(900);
  await D.flip(last[1]);
  await T.until(() => last.every(D.gone)); await D.calm(); await T.sleep(500);
  await T.cap('札がなくなったら、<em>おしまい</em>です');
  await T.sleep(4400);
  T.ring('s', D.union([D.row(0), D.row(1)], 3));
  await T.cap('8組と5組で、<em>あなたの勝ち</em>です');
  await T.sleep(4600);
  await D.end();
  await D.result();
};

run('memory', 'mm-v3', require('./memory-steps.json'), { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6 }, HELP, { setup: (page) => page.click('[data-seg$="cards"] button[data-v="26"]') });
