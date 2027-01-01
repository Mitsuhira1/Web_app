// 人生すごろくのルール動画(7 本)。使い方:
//   python3 -m http.server -d web 8400 &         (リポジトリの一番上で)
//   node tools/rule_video/life-plan.mjs          (局面を変えた時だけ。life-steps.json を作り直す)
//   node tools/rule_video/life.cjs [出力フォルダ] [ステップ番号...]
// 出力: lf-v3-step1.mp4 〜 lf-v3-step7.mp4(既定は web/pc-firebase/assets/rule-steps/)
// 下見: RV_DRY=1 RV_SHOT=/tmp/life_dry node tools/rule_video/life.cjs /tmp/life_dry
const fs = require('fs');
const path = require('path');
const { launch, record, DRY } = require('./engine.cjs');
const PLAN = require('./life-steps.json');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const ONLY = process.argv.slice(3).map(Number);
const K = 0.8; // 動画では、アプリの「ゆっくり」をさらに 1.25 倍ゆっくりに見せる

// ページの中で使う、人生すごろく(3D 盤面)用の小道具
const HELP = async () => {
  const LM = await import('/pc-firebase/js/boards/life-map.mjs');
  const T3 = window.T3D.core;
  const L = (window.L = {});
  const viewRect = () => document.querySelector('#boardwrap .t3view').getBoundingClientRect();
  // 3D の世界座標 (x, y, z) → 画面のピクセル座標 [px, py]
  L.pt3 = (x, y, z) => {
    const r = viewRect();
    const [u, v] = T3.toRegion(T3.V(x, y, z));
    return [r.left + u * r.width, r.top + v * r.height];
  };
  // マス id の囲み形(3D の 4 隅を投影した外接矩形)
  L.tile = (id, pad = 4) => {
    const pts = LM.shapeOf(id).map(([x, z]) => L.pt3(x, 0.08, z));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const l = Math.min(...xs) - pad, t = Math.min(...ys) - pad;
    return { page: { x: l, y: t, w: Math.max(...xs) - l + pad, h: Math.max(...ys) - t + pad, rr: 10 } };
  };
  // ルーレットの囲み形(だ円)
  L.wheel = (pad = 8) => {
    const [wx, wz] = LM.WHEEL, R = LM.WR + 0.32;
    const c = L.pt3(wx, 0.18, wz);
    const l = L.pt3(wx - R, 0.18, wz), r = L.pt3(wx + R, 0.18, wz);
    const u = L.pt3(wx, 0.18, wz - R), d = L.pt3(wx, 0.18, wz + R);
    return { page: { cx: c[0], cy: c[1], rx: (r[0] - l[0]) / 2 + pad, ry: (d[1] - u[1]) / 2 + pad } };
  };
  // 家が建つ土地 h の囲み形
  L.lot = (h, pad = 8) => {
    const [x, z] = LM.LOTS[h];
    const pts = [[-0.75, -0.65], [0.75, -0.65], [0.75, 0.65], [-0.75, 0.65]].map(([dx, dz]) => L.pt3(x + dx, 0.25, z + dz));
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const l = Math.min(...xs) - pad, t = Math.min(...ys) - pad - 12;
    return { page: { x: l, y: t, w: Math.max(...xs) - l + pad, h: Math.max(...ys) - t + pad, rr: 12 } };
  };
  // 説明の文は右の側板の空いた欄(.ops の下 〜 .lf-go の上)に出す。カードが多い時(Step 6)は盤の下の木の余白に 1 行の帯で出す
  L.setup = (o = {}) => {
    const side = document.querySelector('.side').getBoundingClientRect();
    const ops = document.querySelector('.side .ops').getBoundingClientRect();
    const go = document.querySelector('.lf-go')?.getBoundingClientRect();
    const handCards = [...document.querySelectorAll('.lf-hcard')];
    const topBase = handCards.length
      ? Math.max(...handCards.map((e) => e.getBoundingClientRect().bottom)) + 10
      : ops.bottom + 14;
    const bottomLim = go ? go.top - 10 : side.bottom - 14;
    if (o.bar) {
      const bw = document.querySelector('#boardwrap').getBoundingClientRect();
      T.capBox = null;
      T.capBar = { x: bw.left + bw.width / 2, top: 646, maxW: bw.width - 140, maxH: 60 };
    } else {
      T.capBar = null;
      T.capBox = { left: side.left + 12, top: topBase, width: side.width - 24, maxH: Math.max(90, bottomLim - topBase) };
    }
    T.avoid(['#strip .pl', '#status', '.stagehead', '.side .ops button', '.lf-go button', '.lf-hcard', '.lf-panel', '.lf-card', '.lf-final', '.lf-band']);
  };
  L.point = async (el, ms = 750) => {
    const e = typeof el === 'string' ? document.querySelector(el) : el;
    if (!e) throw new Error('要素なし: ' + el);
    const r = e.getBoundingClientRect();
    T.cursorOn();
    await T.cursorTo({ page: [r.left + r.width / 2, r.top + r.height / 2] }, ms);
    await T.sleep(220);
    return e;
  };
  L.click = async (sel, ms = 750) => {
    const e = await L.point(sel, ms);
    const n = view.moves;
    await T.press(() => (typeof sel === 'string' ? document.querySelector(sel) : e));
    await T.until(() => view.moves > n);
    await T.sleep(180);
    T.cursorHide();
  };
  L.spin = () => L.click('.lf-spin');
  // 次の番が CPU の時は __hold 中ずっと busy === true のため、!busy は見ない
  L.calm = () => T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil && !document.querySelector('.lf-card,.lf-play'));
  L.cpu = async (k = 1) => {
    for (let i = 0; i < k; i++) {
      const n = view.moves;
      window.__one = true;
      window.__hold = false;
      await T.until(() => view.moves > n);
      await L.calm();
    }
  };
  L.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(450); };
};

// ---- 1. 何をするゲーム? (約24秒)
const step1 = async () => {
  L.setup();
  await T.sleep(500);
  const st = L.tile(0), gl = L.tile(66);
  T.ring('st', st); T.label('stl', 'スタート', { page: [st.page.x + st.page.w / 2, st.page.y + st.page.h + 20] }, { for: 'st' });
  T.ring('gl', gl); T.label('gll', 'ゴール', { page: [gl.page.x + gl.page.w / 2, gl.page.y - 22] }, { for: 'gl' });
  await T.cap('車のコマに乗って、<em>スタート</em>から<em>ゴール</em>まで進むゲームです');
  await T.sleep(4200);
  T.clear('st', 'stl', 'gl', 'gll');
  await T.sleep(260);
  T.ring('wh', L.wheel());
  await T.cap('<em>ルーレット</em>を回して、出た数だけ進みます');
  await T.sleep(4000);
  T.clear('wh');
  await T.cap(null);
  await L.spin();
  await L.calm();
  await T.sleep(350);
  T.ring('me', { el: '.lf-pl[data-seat="0"]', pad: 4, rr: 12 });
  await T.cap('止まったマスで、<em>お金</em>や仕事・家族・家が変わります');
  await T.sleep(4200);
  T.clear('me');
  T.ring('all', { el: '#strip', pad: 4, rr: 12 });
  await T.cap('全員がゴールしたあと、<em>財産</em>がいちばん多い人の勝ちです');
  await T.sleep(4400);
  await L.end();
};

// ---- 2. 最初の分かれ道と仕事 (約28秒)
const step2 = async () => {
  L.setup();
  await T.sleep(500);
  T.ring('r0', { el: '.lf-panel .lf-road:nth-child(1)', pad: 4, rr: 12 });
  await T.cap('はじめに、<em>すぐ働く道</em>か<em>大学の道</em>を選びます');
  await T.sleep(4100);
  T.clear('r0');
  T.ring('r1', { el: '.lf-panel .lf-road:nth-child(2)', pad: 4, rr: 12 });
  await T.cap('大学は学費がかかりますが、<em>給料の高い職業</em>に就けます');
  await T.sleep(4300);
  T.clear('r1');
  await T.cap(null);
  await L.click('.lf-panel [data-lm="100"]');
  await L.calm();
  await T.sleep(300);
  await L.spin();
  await L.calm();
  await T.until(() => document.querySelector('.lf-panel.jobs'));
  await T.sleep(600);
  T.ring('jobs', { el: '.lf-panel .lf-opts', pad: 4, rr: 12 });
  await T.cap('「就職」マスでは、3つの職業から<em>1つ</em>選びます');
  await T.sleep(4100);
  T.clear('jobs');
  T.ring('j0', { el: '.lf-panel [data-lm="100"]', pad: 4, rr: 12 });
  await T.cap('職業には給料のほかに、便利な<em>「特技」</em>があります');
  await T.sleep(4200);
  T.clear('j0');
  await T.cap(null);
  await L.click('.lf-panel [data-lm="100"]');
  await L.calm();
  await T.sleep(350);
  T.ring('me', { el: '.lf-pl[data-seat="0"]', pad: 4, rr: 12 });
  await T.cap('選んだ職業がここに付き、同じ職業には<em>1人しか</em>就けません');
  await T.sleep(4400);
  await L.end();
};

// ---- 3. 給料日と、必ず止まるマス (約24秒)
const step3 = async () => {
  L.setup();
  await T.sleep(500);
  const pay = L.tile(15), wed = L.tile(21);
  T.ring('pay', pay); T.label('payl', '給料日', { page: [pay.page.x + pay.page.w / 2, pay.page.y + pay.page.h + 22] }, { for: 'pay' });
  await T.cap('<em>赤い給料日</em>のマスは、通り過ぎるだけでも給料が入ります');
  await T.sleep(4300);
  T.clear('pay', 'payl');
  await T.sleep(260);
  T.ring('wed', wed); T.label('wedl', '必ず止まる', { page: [wed.page.x + wed.page.w / 2 - 12, wed.page.y + wed.page.h + 22] }, { for: 'wed' });
  await T.cap('<em>紺色のマス</em>は、出た数が余っても<em>必ず止まります</em>');
  await T.sleep(4300);
  T.clear('wed', 'wedl');
  await T.cap(null);
  await L.spin();
  await L.calm();
  await T.until(() => document.querySelector('.lf-panel'));
  await T.sleep(350);
  T.ring('me', { el: '.lf-pl[data-seat="0"]', pad: 4, rr: 12 });
  await T.cap('給料日を通過して<em>給料</em>が入り、数が余っても紺色マスで止まりました');
  await T.sleep(4800);
  await L.end();
};

// ---- 4. 結婚と子ども (約28秒)
const step4 = async () => {
  L.setup();
  await T.sleep(500);
  T.ring('w0', { el: '.lf-panel [data-lm="100"]', pad: 4, rr: 12 });
  await T.cap('結婚すると全員から<em>ご祝儀</em>をもらい、給料日ごとに100万円増えます');
  await T.sleep(4600);
  T.clear('w0');
  await T.cap(null);
  await L.click('.lf-panel [data-lm="100"]');
  await L.calm();
  await T.sleep(350);
  T.ring('me', { el: '.lf-pl[data-seat="0"]', pad: 4, rr: 12 });
  await T.cap('結婚するとハート印が付きます。しない時は<em>ねこ</em>と暮らせます');
  await T.sleep(4400);
  T.clear('me');
  await T.cap(null);
  await L.cpu(1);
  await T.sleep(350);
  T.ring('c1', { el: '.lf-pl[data-seat="1"]', pad: 4, rr: 12 });
  await T.cap('<em>子ども</em>が生まれると全員からお祝いをもらい、決算で1人300万円になります');
  await T.sleep(4800);
  await L.end();
};

// ---- 5. 家を買う (約26秒)
const step5 = async () => {
  L.setup();
  await T.sleep(600);
  T.ring('sold', { el: '.lf-panel .lf-home.sold', pad: 4, rr: 12 });
  await T.cap('家は<em>早い者勝ち</em>です。売れた家には持ち主の名が付きます');
  await T.sleep(4400);
  T.clear('sold');
  T.ring('buy', { el: '.lf-panel [data-lm="104"]', pad: 4, rr: 12 });
  await T.cap('お金が足りない時は、自動で<em>借用書</em>を書いて500万円ずつ借りられます');
  await T.sleep(4600);
  T.clear('buy');
  await T.cap(null);
  await L.click('.lf-panel [data-lm="104"]');
  await L.calm();
  await T.sleep(400);
  L.setup(); // 借用書を返すボタンが出たので空き欄を測り直す
  T.ring('lot', L.lot(4));
  await T.cap('買った家は、決算で<em style="white-space:nowrap">1〜1.8倍</em>で売れます');
  await T.sleep(4100);
  T.clear('lot');
  T.ring('me', { el: '.lf-pl[data-seat="0"]', pad: 4, rr: 12 });
  await T.cap('借用書は給料日ごとに<em>利子50万円</em>がかかり、お金があれば返せます');
  await T.sleep(4600);
  await L.end();
};

// ---- 6. おたすけカード (約25秒)
const step6 = async () => {
  L.setup({ bar: true });
  await T.sleep(500);
  T.ring('hc', { els: '.lf-hand .lf-hcard', pad: 4, rr: 12 });
  await T.cap('ルーレットを回す前に、<em>おたすけカード</em>を1枚使えます');
  await T.sleep(4100);
  T.clear('hc');
  const t61 = L.tile(61);
  T.ring('t61', t61); T.label('t61l', '2マス先', { page: [t61.page.x + t61.page.w / 2, t61.page.y + t61.page.h + 22] }, { for: 't61' });
  await T.cap('<em>「好きな数」</em>で、2マス先の+700万円をねらいます');
  await T.sleep(4200);
  T.clear('t61', 't61l');
  await T.cap(null);
  await L.click('.lf-hand [data-lm="10"]');
  await L.calm();
  await T.until(() => document.querySelector('.lf-panel.pick'));
  await T.sleep(350);
  L.setup(); // カードを 1 枚使ったので右の側板に戻す
  T.ring('p2', { el: '.lf-panel [data-lm="22"]', pad: 4, rr: 12 });
  await T.cap('行き先を見ながら、<em>進む数</em>を決められます');
  await T.sleep(4200);
  T.clear('p2');
  await T.cap(null);
  await L.click('.lf-panel [data-lm="22"]');
  await L.calm();
  await T.sleep(400);
  await T.cap('ほかにも<em>ボーナス</em>や<em>お守り</em>などがあります');
  await T.sleep(4300);
  await L.end();
};

// ---- 7. ゴールと決算 (約26秒)
const step7 = async () => {
  L.setup();
  window.__holdResult = true;
  await T.sleep(500);
  const gl = L.tile(66);
  T.ring('gl', gl); T.label('gll', 'ゴール', { page: [gl.page.x + gl.page.w / 2, gl.page.y - 22] }, { for: 'gl' });
  await T.cap('全員がゴールすると、財産を数える<em>「決算」</em>になります');
  await T.sleep(4200);
  T.clear('gl', 'gll');
  await T.cap(null);
  await L.spin();
  await T.until(() => document.querySelector('.lf-final'));
  await T.sleep(500);
  await T.cap('現金に、<em>家・子ども・思い出カード</em>を足し、<em>借用書</em>を引きます');
  await T.until(() => document.querySelector('.lf-final.ranked'));
  await T.sleep(500);
  await T.cap('全部を合わせた<em>財産</em>がいちばん多い人の勝ちです');
  await T.sleep(4400);
  await L.end();
  window.__holdResult = false;
  if (window.__resultPending) window.__resultPending();
  await T.sleep(3600);
};

const STEPS = { 1: step1, 2: step2, 3: step3, 4: step4, 5: step5, 6: step6, 7: step7 };

async function openLifeAt(env, P) {
  const { page, wait } = env;
  if (await page.getByText('スキップ').count()) await page.getByText('スキップ').click();
  await wait(300);
  await page.evaluate(({ dry, q }) => {
    window.__t3fix = 1;
    Object.assign(S.set, { speed: dry ? '速い' : 'ゆっくり', cutin: true, reduce: false, cursor: '手番のみ', cpuLen: 'ふつう', sound: false, bgm: false });
    window.__cpuQ = q.slice(); window.__hold = true; window.__one = false; window.__holdResult = false; window.__resultPending = null;
    if (!worker) throw new Error('worker なし');
    const pm = worker.postMessage.bind(worker);
    worker.postMessage = (msg) => {
      if (msg && msg.fn === 'cpuChoose') {
        const give = () => {
          if (window.__hold) { setTimeout(give, 40); return; }
          if (window.__one) { window.__one = false; window.__hold = true; }
          if (window.__cpuQ.length) worker.onmessage({ data: { id: msg.id, r: window.__cpuQ.shift(), ms: 1 } });
          else pm(msg);
        };
        setTimeout(give, 0);
        return;
      }
      pm(msg);
    };
    const sr = showResult;
    window.showResult = function () {
      if (window.__holdResult) { window.__resultPending = () => sr(); return; }
      return sr();
    };
  }, { dry: DRY, q: P.show.filter(([s]) => s !== 0).map(([, m]) => m) });
  await page.evaluate((rec) => resume({ id: 'life', rec, cfg: cfg('life'), mode: 'cpu' }), P.rec);
  await page.waitForFunction(() => S.screen === 'play' && view && window.T3D && T3D.on('life') && T3D.core && T3D.core.current() && document.querySelector('#boardwrap .t3view'), null, { timeout: 60000 });
  // 始まりのカットインと動きが全部終わってから 1.2 秒落ち着くのを待つ
  await page.evaluate(() => { window.__calm = 0; });
  await page.waitForFunction(() => {
    const t = performance.now();
    if (!view || busy || document.querySelector('#cutlayer .cutin') || t < turnPending || t < animUntil) window.__calm = t;
    else if (!window.__calm) window.__calm = t;
    return window.__calm && t - window.__calm > 1200;
  }, null, { timeout: 120000 });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const n of Object.keys(STEPS).map(Number)) {
    if (ONLY.length && !ONLY.includes(n)) continue;
    const P = PLAN[n], env = await launch();
    try {
      await openLifeAt(env, P);
      await env.page.evaluate(`(${HELP})()`);
      // 説明の文の字を、先に読み込んでおく
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(STEPS[n].toString())].join(''));
      await record(env, path.join(OUT, `lf-v3-step${n}.mp4`), STEPS[n].toString(), {}, K);
    } catch (e) {
      console.log(`step${n} 失敗:`, String(e.message).split('\n').slice(0, 3).join(' '));
      try { await env.page.screenshot({ path: path.join(OUT, `lf-v3-step${n}-fail.png`) }); } catch {}
      process.exitCode = 1;
    } finally {
      await env.browser.close();
    }
  }
})();
