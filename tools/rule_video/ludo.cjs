// ルドーのルール動画(6 本)。使い方は yacht.cjs と同じ(局面 = ludo-plan.mjs → ludo-steps.json)。出力: lu-v2-step1.mp4 〜 lu-v2-step6.mp4
const { run } = require('./nine.cjs');
const HELP = () => {
  D.row = (i) => document.querySelectorAll('#strip .pl')[i];
  D.tok = (k, t) => D.q(`[data-tok="${k}-${t}"]`);
  // 盤のマス(列・行・幅・高さ。1 マス = 10)の囲み
  D.sq = (x, y, w, h, p = 0, rr = 10) => { const m = D.q('svg').getScreenCTM(), a = 10 * m.a; return { page: { x: m.e + x * a - p, y: m.f + y * a - p, w: w * a + 2 * p, h: h * a + 2 * p, rr } }; };
  D.around = (el, p = 5) => { const r = el.querySelectorAll('circle')[1].getBoundingClientRect(); return { page: { x: r.left - p, y: r.top - p, w: r.width + 2 * p, h: r.height + 2 * p, rr: 99 } }; };
  // 赤の駒が通る道を、出発のマスから線でなぞる(from〜to = 出発からのマスの数。51〜56 は自分の色の道とゴール)
  const R = []; for (let c = 1; c <= 5; c++) R.push([c, 6]); for (let y = 5; y >= 0; y--) R.push([6, y]); R.push([7, 0], [8, 0]); for (let y = 1; y <= 5; y++) R.push([8, y]); for (let c = 9; c <= 14; c++) R.push([c, 6]); R.push([14, 7], [14, 8]); for (let c = 13; c >= 9; c--) R.push([c, 8]); for (let y = 9; y <= 14; y++) R.push([8, y]); R.push([7, 14], [6, 14]); for (let y = 13; y >= 9; y--) R.push([6, y]); for (let c = 5; c >= 0; c--) R.push([c, 8]); R.push([0, 7]); for (let c = 1; c <= 5; c++) R.push([c, 7]);
  D.trace = async (from, to, ms) => {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); g.setAttribute('class', 'lu-trace'); D.q('svg').append(g);
    const P = R.slice(from, to + 1).map(([x, y]) => [x * 10 + 5, y * 10 + 5]), d = 'M' + P.map((p) => p.join(' ')).join('L');
    g.innerHTML = `<path d="${d}" fill="none" stroke="#fff" stroke-width="3.6" stroke-linejoin="round" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#1E96F5" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/><path d="M-3.4 -4L4 0L-3.4 4Z" fill="#1E96F5" stroke="#fff" stroke-width=".8" stroke-linejoin="round"/>`;
    const [a, b, h] = g.children, L = a.getTotalLength(); for (const e of [a, b]) e.setAttribute('stroke-dasharray', `${L} ${L}`);
    const t0 = performance.now(), T1 = ms * window.__TUT_K;
    await new Promise((ok) => { const f = () => { const k = Math.min(1, (performance.now() - t0) / T1), q = a.getPointAtLength(L * k), r = a.getPointAtLength(Math.max(0, L * k - 1)); for (const e of [a, b]) e.setAttribute('stroke-dashoffset', L * (1 - k)); h.setAttribute('transform', `translate(${q.x} ${q.y}) rotate(${k ? Math.atan2(q.y - r.y, q.x - r.x) * 57.2958 : 0})`); k < 1 ? requestAnimationFrame(f) : ok(); }; f(); });
  };
  D.untrace = () => document.querySelectorAll('.lu-trace').forEach((e) => e.remove());
  D.roll = async () => { await D.tap(() => D.q('[data-roll]')); await D.calm(); await T.sleep(900); };
  D.move = async (t) => { await D.tap(() => D.q(`[data-t="${t + 1}"]`)); await D.calm(); await T.sleep(500); };
  D.setup = () => {
    const nr = document.querySelector('#sidenote').getBoundingClientRect(), kv = [...document.querySelectorAll('#sidenote .kv')].pop(), top = (kv ? kv.getBoundingClientRect().bottom : nr.top + 41) + 10;
    T.capBox = { left: nr.left + 2, top, width: nr.width - 4, maxH: nr.bottom - top - 4 };
    T.avoid(['#boardwrap svg', '#strip .pl', '#status', '.stagehead', '.side .ops button', '#sidenote .kv']);
  };
};

const step1 = async () => {
  D.setup(); await T.sleep(700);
  T.ring('h', D.sq(0, 0, 6, 6, -2, 12));
  await T.cap('家にいる4つの駒を、全部<em>ゴール</em>に入れるゲームです');
  await T.sleep(5200);
  T.clear('h');
  await T.cap('サイコロの目だけ、外側の道を<em>時計回り</em>に進みます');
  await T.sleep(900); await D.trace(0, 50, 5200); await T.sleep(900);
  await T.cap('1周したら、<em>自分の色の道</em>から真ん中のゴールへ入ります');
  await T.sleep(700); D.untrace(); await D.trace(48, 55, 2000); await T.sleep(2900);
  D.untrace();
  await T.cap('先に<em>4つとも</em>入れた人の勝ちです');
  await T.sleep(4600);
  await D.end();
};

const step2 = async () => {
  D.setup(); await T.sleep(700);
  await T.cap('真ん中のサイコロを押して振ります');
  await T.sleep(3000);
  await D.roll();
  await T.cap('家の駒は、<em>6</em>が出た時だけ外に出せます');
  await T.sleep(4600);
  await D.move(1);
  T.ring('s', D.sq(1, 6, 1, 1, 4, 8));
  await T.cap('ここが、あなたの<em>出発のマス</em>です');
  await T.sleep(4200);
  T.clear('s');
  await T.cap('6が出たら、<em>もう1回</em>振れます');
  await T.sleep(2800);
  await D.roll();
  await T.cap('2が出たので、2マス進めます');
  await T.sleep(2400);
  await D.move(1); await T.sleep(1200);
  await D.end();
};

const step3 = async () => { // 4 が出て、相手の駒のマスにぴったり止まる
  D.setup(); await T.sleep(700);
  await D.roll();
  await T.cap('4が出ました。外の駒から<em>1つ選んで</em>進めます');
  await T.sleep(4600);
  T.ring('f', D.around(D.tok(2, 2))); // 盤は手ごとに描き直されるので、差す直前に取り直す
  await T.cap('4つ先に、<em>相手の駒</em>がいます');
  await T.sleep(4200);
  T.clear('f');
  await D.move(2);
  await T.cap('ぴったり止まると、相手の駒は<em>家に戻ります</em>');
  await T.sleep(1200);
  T.ring('f', D.around(D.tok(2, 2)));
  await T.sleep(4400);
  await D.end();
};

const step4 = async () => { // 星のマスに止まる → 相手も同じマスに来るが、取られない
  D.setup(); await T.sleep(700);
  await D.roll();
  T.ring('s', D.sq(6, 2, 1, 1, 4, 8));
  await T.cap('1つ先は、<em>星のマス</em>です');
  await T.sleep(4200);
  T.clear('s');
  await D.move(2);
  await T.cap('相手の番です');
  await T.sleep(1600);
  await D.cpu(2, 900); await D.calm();
  await T.cap('相手も、<em>同じマス</em>に来ました');
  await T.sleep(4200);
  T.ring('s', D.sq(6, 2, 1, 1, 8, 10));
  await T.cap('星と出発のマスにいる駒は、<em>取られません</em>');
  await T.sleep(5200);
  await D.end();
};

const step5 = async () => { // 6 で自分の色の道へ → もう 1 回振って 1 でゴール
  D.setup(); await T.sleep(700);
  T.ring('p', D.around(D.tok(0, 1)));
  await T.cap('この駒は、もうすぐ<em>1周</em>です');
  await T.sleep(4200);
  T.clear('p');
  await D.roll();
  await D.move(1);
  T.ring('g', D.sq(1, 7, 5, 1, 2, 8));
  await T.cap('自分の色の道に入りました。ここでは<em>取られません</em>');
  await T.sleep(5000);
  T.clear('g');
  await T.cap('ゴールまで、あと1マス。<em>ぴったりの目</em>でだけ入れます');
  await T.sleep(4800);
  await D.roll();
  await D.move(1); await T.sleep(600);
  T.ring('r', { el: D.row(0), pad: 3, rr: 12 });
  await T.cap('1が出て、<em>ゴール</em>しました');
  await T.sleep(4200);
  await D.end();
};

const step6 = async () => {
  D.setup(); await T.sleep(700);
  T.ring('p', D.around(D.tok(0, 3)));
  await T.cap('3つはゴール済みで、残りは<em>この1つ</em>です');
  await T.sleep(4600);
  await T.cap('あと4マスなので、<em>4</em>が出れば入れます');
  await T.sleep(4200);
  T.clear('p');
  window.__holdResult = true;
  await D.roll();
  await D.move(3); await T.sleep(500);
  await T.cap('4つとも入れたので、<em>あなたの勝ち</em>です');
  await T.sleep(4600);
  await D.end();
  await D.result();
};
run('ludo', 'lu-v2', require('./ludo-steps.json'), { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6 }, HELP);
