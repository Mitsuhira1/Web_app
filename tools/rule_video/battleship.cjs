// バトルシップのルール動画(5 本)。局面 = battleship-plan.mjs → battleship-steps.json。出力: bs-v5-step1.mp4 〜 bs-v5-step5.mp4
// 2026-12-28 の新操作(配置は 5 隻並んだ状態からドラッグ移動・クリック回転・「並べ直す」「決定」、攻撃はマウス 1 回クリックで発射)に対応。
const { run } = require('./nine.cjs');
const HELP = () => {
  const E = [66, 70, 42], O = [584, 74, 25], P = [229, 64, 46]; // renderBattleship の盤の場所(PC)
  D.cells = (ks, own) => {
    const [x, y, c] = own ? O : E, cs = ks.map((k) => k % 10), rs = ks.map((k) => Math.floor(k / 10));
    const a = Math.min(...cs), b = Math.min(...rs), p = own ? 1 : 0;
    return D.box(x + a * c - p, y + b * c - p, (Math.max(...cs) - a + 1) * c + p * 2, (Math.max(...rs) - b + 1) * c + p * 2, 6);
  };
  D.sea = (mode) => { const [x, y, c] = mode === 'own' ? O : mode === 'place' ? P : E; return D.box(x, y, c * 10, c * 10, 4); };
  D.cell = (k) => D.q(`[data-bscell="${k}"]`);
  // 敵の海のマスへ照準を合わせて 1 回クリックで発射
  D.shoot = async (k, ms = 850) => {
    const el = D.cell(k);
    if (!el) throw new Error('マスなし ' + k);
    const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    T.cursorOn();
    await T.cursorTo({ page: [cx, cy] }, ms);
    const sea = D.q('.bs-svg[data-id="e"]');
    if (sea) sea.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: cx, clientY: cy, pointerType: 'mouse', pointerId: 1 }));
    await T.sleep(420);
    const n = view.moves;
    await T.press(D.cell(k));
    await T.until(() => view.moves > n);
    await T.sleep(200);
    T.cursorHide();
    await D.calm();
    await T.sleep(400);
  };
  // 配置画面: 船をつかんで(pointerdown)ドラッグ移動(pointermove)して離す(pointerup)
  D.dragShip = async (shipIdx, dCol, dRow) => {
    const sh = D.q(`.bs-ship[data-bsship="${shipIdx}"]`), fl = D.q('.bs-fleet');
    if (!sh || !fl) throw new Error('船なし ' + shipIdx);
    const fr = fl.getBoundingClientRect(), sr = sh.getBoundingClientRect();
    const cellW = fr.width / 10, cellH = fr.height / 10;
    const x0 = sr.left + sr.width / 2, y0 = sr.top + sr.height / 2;
    const x1 = x0 + dCol * cellW, y1 = y0 + dRow * cellH;
    T.cursorOn();
    await T.cursorTo({ page: [x0, y0] }, 750);
    await T.sleep(220);
    fl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x0, clientY: y0, button: 0, buttons: 1, pointerType: 'mouse', pointerId: 1 }));
    const steps = 16;
    for (let i = 1; i <= steps; i++) {
      const u = i / steps, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u;
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x, clientY: y, button: 0, buttons: 1, pointerType: 'mouse', pointerId: 1 }));
      await T.cursorTo({ page: [x, y] }, 45);
    }
    await T.sleep(150);
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x1, clientY: y1, button: 0, buttons: 0, pointerType: 'mouse', pointerId: 1 }));
    await T.sleep(450);
  };
  // 配置画面: 船をクリックしてその場で回転
  D.turnShip = async (shipIdx) => {
    const sh = D.q(`.bs-ship[data-bsship="${shipIdx}"]`), fl = D.q('.bs-fleet');
    const sr = sh.getBoundingClientRect(), x = sr.left + sr.width / 2, y = sr.top + sr.height / 2;
    T.cursorOn();
    await T.cursorTo({ page: [x, y] }, 700);
    await T.sleep(220);
    fl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, buttons: 1, pointerType: 'mouse', pointerId: 2 }));
    await T.sleep(120);
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x, clientY: y, button: 0, buttons: 0, pointerType: 'mouse', pointerId: 2 }));
    await T.sleep(500);
  };
  // 配置画面のボタン(0=並べ直す, 1=決定)
  D.bsBtn = async (idx) => {
    const b = D.q(`[data-bsbtn="${idx}"]`);
    if (!b) throw new Error('bsbtnなし ' + idx);
    await D.point(b, 750);
    await T.press(D.q(`[data-bsbtn="${idx}"]`));
    await T.sleep(450);
  };
  D.setup = (top = 478) => {
    const r = document.querySelector('#strip .pl').getBoundingClientRect();
    T.capBox = { left: r.left + 8, top, width: r.width - 16, maxH: 704 - top };
    T.avoid(['.bs-logrow', '#acts button', '#strip .pl', '.stagehead', '#boardwrap .bs-svg', '#boardwrap .bs-mylist', '#boardwrap .bs-roster', '#boardwrap .bs-tools']);
  };
};

// ---- 1. 何をするゲーム?
const step1 = async () => {
  D.setup(); await T.sleep(500);
  await T.cap('おたがいに船をかくして、<em>撃ち合う</em>ゲームです');
  await T.sleep(4100);
  T.ring('e', D.sea('enemy'));
  await T.cap('左は<em>敵の海</em>。船の位置は、沈めるまで見えません');
  await T.sleep(4200);
  T.clear('e'); T.ring('o', D.sea('own'));
  await T.cap('右は<em>自分の海</em>。自分の船が5隻います');
  await T.sleep(4100);
  T.clear('o'); T.ring('r', { el: '#boardwrap .bs-roster', pad: 6, rr: 10 });
  await T.cap('敵の船<em>5隻</em>を、先に全部沈めた人が勝ちです');
  await T.sleep(4400);
  await D.end();
};

// ---- 2. 船を置く(新操作: ドラッグ移動・クリック回転・「並べ直す」「決定」)
const step2 = async () => {
  D.setup(316); await T.sleep(500);
  T.ring('p', D.sea('place'));
  await T.cap('自分の海に、船が<em>5隻</em>並んでいます。相手には見えません');
  await T.sleep(4300);
  T.clear('p');
  await T.cap('船をつかんで<em>動かし</em>、押すと<em>向き</em>が変わります');
  await T.sleep(1000);
  // 空きスペースのある方向を探して 1 隻ドラッグ → 1 隻クリック回転
  const dragTarget = (() => {
    const ships = [...document.querySelectorAll('#boardwrap .bs-ship')];
    for (const sh of ships) {
      const i = +sh.dataset.bsship;
      const fl = document.querySelector('#boardwrap .bs-fleet').getBoundingClientRect();
      const sr = sh.getBoundingClientRect();
      const c = Math.round((sr.left - fl.left) / (fl.width / 10)), r = Math.round((sr.top - fl.top) / (fl.height / 10));
      const dc = c < 5 ? 2 : -2, dr = r < 5 ? 2 : -2;
      return { i, dc, dr };
    }
    return { i: 0, dc: 1, dr: 1 };
  })();
  await D.dragShip(dragTarget.i, dragTarget.dc, dragTarget.dr);
  await D.turnShip(dragTarget.i === 4 ? 3 : 4);
  T.cursorHide();
  await T.sleep(500);
  T.ring('sh', { el: '#boardwrap [data-bsbtn="0"]', pad: 5, rr: 10 });
  await T.cap('<em>「並べ直す」</em>で、5隻まとめて並べかえもできます');
  await T.sleep(3600);
  T.clear('sh');
  await T.cap(null);
  await D.bsBtn(0);
  T.cursorHide();
  await T.sleep(500);
  T.ring('ok', { el: '#boardwrap [data-bsbtn="1"]', pad: 5, rr: 10 });
  await T.cap('よければ<em>「決定」</em>を押します');
  await T.sleep(3600);
  T.clear('ok');
  await T.cap(null);
  await D.bsBtn(1);
  T.cursorHide();
  await T.until(() => view.moves >= 5);
  await D.cpu(5, 40);
  await D.calm(); await D.myTurn(); await T.sleep(400);
  D.setup();
  await T.cap('相手も置き終わると、<em>攻撃</em>が始まります');
  await T.sleep(4100);
  await D.end();
};

// ---- 3. 撃つ(新操作: 1 回クリックで即発射)
const step3 = async () => {
  D.setup(); await T.sleep(500);
  await T.cap('敵の海の<em>撃ちたいマス</em>を押すと、撃ちます');
  await T.sleep(3600);
  await T.cap(null);
  await D.shoot(45);
  T.ring('m', D.cells([45]));
  await T.cap('<em>白いピン</em>は外れです。1発撃ったら、相手の番になります');
  await T.sleep(4400);
  await T.cap(null); T.clear('m');
  await D.cpu(1); await D.calm(); await D.myTurn(); await T.sleep(400);
  T.ring('h', D.cells([12], true));
  await T.cap('相手の弾が、自分の船に<em>命中</em>しました。まだ沈みません');
  await T.sleep(4300);
  T.clear('h');
  await T.cap(null);
  await D.shoot(21);
  T.ring('m', D.cells([21]));
  await T.cap('<em>赤いピン</em>は命中です。このマスに敵の船があります');
  await T.sleep(4300);
  await D.end();
};

// ---- 4. 沈める
const step4 = async () => {
  D.setup(); await T.sleep(500);
  T.ring('m', D.cells([21]));
  await T.cap('命中したマスの、上下左右の<em>どこか</em>に船の続きがあります');
  await T.sleep(4400);
  T.clear('m');
  await T.cap(null);
  await D.shoot(22);
  T.ring('m', D.cells([21, 22]));
  await T.cap('また命中。この船は<em>横向き</em>に置いてあるようです');
  await T.sleep(4300);
  await T.cap(null); T.clear('m');
  await D.cpu(1); await D.calm(); await D.myTurn(); await T.sleep(350);
  await D.shoot(23);
  T.ring('m', D.cells([21, 22, 23]));
  await T.cap('船の<em>全部のマス</em>に当たると沈み、姿が見えます');
  await T.sleep(4500);
  T.clear('m'); T.ring('r', { el: '#boardwrap .bs-roster', pad: 6, rr: 10 });
  await T.cap('沈めた船には、ここに<em>赤い線</em>が付きます');
  await T.sleep(4100);
  await D.end();
};

// ---- 5. 勝ち方
const step5 = async () => {
  D.setup(); window.__holdResult = true; await T.sleep(500);
  T.ring('r', { el: '#boardwrap .bs-roster', pad: 6, rr: 10 });
  await T.cap('敵の船は、あと<em>1隻</em>。2マスの潜水艦です');
  await T.sleep(4100);
  T.clear('r'); T.ring('m', D.cells([53]));
  await T.cap('1マスは命中済み。残りの1マスに当てると…');
  await T.sleep(4100);
  T.clear('m');
  await T.cap(null);
  await D.shoot(54);
  T.ring('r', { el: '#boardwrap .bs-roster', pad: 6, rr: 10 });
  await T.cap('5隻とも沈めました。<em>あなたの勝ち</em>です');
  await T.sleep(4200);
  await D.end(); await D.result();
};

run('battleship', 'bs-v5', require('./battleship-steps.json'), { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5 }, HELP, { looseQ: true });
