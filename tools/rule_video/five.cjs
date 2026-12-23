// コヨーテ・スカル・バトルシップ・6ニムト・インカの黄金のルール動画(26 本。2026-12-22 に作り直した見た目)。使い方:
//   python3 -m http.server -d web 8400 &            (リポジトリの一番上で)
//   node tools/rule_video/five-plan.mjs             (手順を変えた時だけ。five-steps.json を作り直す)
//   RV_DRY=1 node tools/rule_video/five.cjs         (録らずに速く流して、かぶり・文の入り・手順の誤りを見つける)
//   node tools/rule_video/five.cjs [出力フォルダ] coyote:1 skull:2 …   (何も書かなければ 6ニムト・インカの黄金の 11 本)
// コヨーテ・スカル・バトルシップは、公開用の動画(cy-v3・sk-v3・bs-v4)を coyote.cjs・skull.cjs・battleship.cjs で録った。ここの台本は予備で、
// 録ると同じ名前で上書きするので、名前を書いた時だけ録る(出力フォルダを別にする)
// 出力の名前は下の FILE(既定は web/pc-firebase/assets/rule-steps/)。CPU の手は台本どおり(規則・盤の描き方はアプリのまま)。
const path = require('path');
const { launch, openGame, replay, record } = require('./engine.cjs');
const PLAN = require('./five-steps.json');
const argv = process.argv.slice(2).filter((a) => a !== 'all');
const OUT = path.resolve(argv[0] && !/:/.test(argv[0]) ? argv.shift() : path.join(__dirname, '../../web/pc-firebase/assets/rule-steps'));
const K = 0.8;
// 録り直した物は新しい名前にする(端末のキャッシュで古い版が見え続けるため)
const FILE = (id, n) => `${{ coyote: 'cy-v3', skull: 'sk-v3', battleship: 'bs-v4', take6: 't6-v3', incangold: 'ig-v3' }[id]}-step${n}.mp4`;

// ページの中で使う小道具(T は overlay.js)
const HELP = () => {
  const D = (window.D = {});
  const q = (s) => document.querySelector(s), all = (s) => [...document.querySelectorAll(s)];
  D.q = (s) => { const e = q('#boardwrap ' + s); if (!e) throw new Error('盤に無い: ' + s); return e; };
  D.all = (s) => all('#boardwrap ' + s);
  D.center = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  D.btn = (label) => { const b = all('#acts button').find((e) => e.textContent.trim() === label); if (!b) throw new Error('ボタンなし: ' + label); return b; };
  D.go = async (el, ms = 900) => { T.cursorOn(); await T.cursorTo({ page: D.center(el) }, ms); await T.sleep(220); };
  // 押すだけ(選ぶ・数を変えるなど)
  D.press = async (get, ms) => { await D.go(get(), ms); await T.press(get); };
  // 押して手を打つ
  D.play = async (get, ms) => { const n = view.moves; await D.press(get, ms); await T.until(() => view.moves > n); T.cursorHide(); };
  D.act = (label, ms) => D.play(() => D.btn(label), ms);
  D.tap = (sel, ms) => D.play(() => D.q(sel), ms);
  // 盤の動き・判定の札・カットインが終わるまで待つ
  D.calm = async () => { await T.sleep(120); await T.until(() => !document.querySelector('#cutlayer .cutin') && performance.now() > animUntil && !document.querySelector('#boardwrap .nine-was, #boardwrap .cy-reveal')); await T.sleep(200); };
  // 自分の番になり、「あなたの番です」が出終わるまで待つ
  D.myTurn = async () => { await T.until(() => view && view.human && !busy && !document.querySelector('#cutlayer .cutin') && performance.now() > turnPending && performance.now() > animUntil); await D.calm(); };
  // CPU を n 手だけ進める
  D.cpu = async (n = 1, gap = 500) => { for (let i = 0; i < n; i++) { const m = view.moves; window.__cpuAllow = 1; await T.until(() => view.moves > m); if (i < n - 1) { await T.until(() => performance.now() > animUntil); await T.sleep(gap); } } };
  // 横の欄の、自分(0)・CPU の行
  D.row = (i) => all('#strip .pl')[i];
  // 盤の中の座標(900×560) → 画面
  D.sc = (x, y) => { const s = q('#boardwrap .nine-scene').getBoundingClientRect(), k = s.width / 900; return [s.left + x * k, s.top + y * k, k]; };
  D.rect = (x, y, w, h, rr = 10) => { const [l, t, k] = D.sc(x, y); return { page: { x: l, y: t, w: w * k, h: h * k, rr } }; };
  // インカ: 物をまとめて囲む。下の線が名札(.ig3-name)にかからないよう、名札の手前で止める
  D.igRing = (els, pad, rr) => { const rs = els.map((e) => e.getBoundingClientRect()), l = Math.min(...rs.map((r) => r.left)) - pad, t = Math.min(...rs.map((r) => r.top)) - pad, r2 = Math.max(...rs.map((r) => r.right)) + pad; const b = Math.min(Math.max(...rs.map((r) => r.bottom)) + pad, D.q('.ig3-name').getBoundingClientRect().top - 4); return { page: { x: l, y: t, w: r2 - l, h: b - t, rr } }; };
  // 説明の文の場所: 横の欄の、数の行(rows 行ぶん)の下。盤の下にボタンが無い 6ニムトは、盤のすぐ下に 1 行で
  D.setup = (rows, sel) => {
    const nr = q('#sidenote').getBoundingClientRect(), top = nr.top + 11 + rows * 30 + 12;
    T.capBox = { left: nr.left + 2, top, width: nr.width - 4, maxH: nr.bottom - top - 4 };
    T.blockSel = '#boardwrap .cy-reveal';
    T.avoid([...sel.map((s) => '#boardwrap ' + s), '#acts button', '#strip .pl', '#status', '.stagehead', '.side .ops button', '#sidenote .kv', '#sidenote .bs-logrow']);
  };
  D.setupBar = (sel) => {
    const w = q('#boardwrap').getBoundingClientRect(); T.capBox = null; T.capBar = { x: w.left + w.width / 2, top: w.bottom + 1, maxW: 890, maxH: 60 };
    T.blockSel = '#boardwrap .cy-reveal';
    T.avoid([...sel.map((s) => '#boardwrap ' + s), '#strip .pl', '#status', '.stagehead']);
  };
  D.end = async () => { await T.cap(null); T.clearAll(); await T.sleep(600); };
  // 勝ち負けの画面を出す(説明の後)
  D.result = async () => { await T.cap(null); T.clearAll(); await T.sleep(500); window.__holdResult = false; window.__resultPending && window.__resultPending(); await T.until(() => !document.querySelector('#result').hidden); await T.sleep(3600); };
  D.CY = ['.cy3-card', '.cy3-name', '.cy3-say']; D.SK = ['.sk3-cloth', '.sk3-name', '.sk3-disc', '.cy3-say']; D.IG = ['.ig3-tile', '.ig3-i', '.ig3-tag', '.ig3-name']; D.T6 = ['.t63-card', '.t63-name']; D.BS = ['.bs-svg', '.bs-plate', '.bs-roster', '.bs-mylist', '.bs-dock'];
  // バトルシップ: マスを囲む・ねらって撃つ・ふねをドラッグして置く
  D.cells = (ks, small) => { const g = small ? [584, 74, 25] : [66, 74, 38], xs = ks.map((k) => k % 10), ys = ks.map((k) => k / 10 | 0), x = Math.min(...xs), y = Math.min(...ys); return D.rect(g[0] + x * g[2] - 3, g[1] + y * g[2] - 3, (Math.max(...xs) - x + 1) * g[2] + 6, (Math.max(...ys) - y + 1) * g[2] + 6, 8); };
  D.fire = async (k) => { await D.press(() => D.q(`[data-bscell="${k}"]`)); await T.sleep(500); await D.act('発射'); await T.until(() => performance.now() > animUntil); await T.sleep(300); };
  D.drag = async (ship, dir, cell, ms = 1300) => {
    const len = [5, 4, 3, 3, 2][ship], grab = len >> 1, row = () => D.q(`.bs-dockrow[data-bsship="${ship}"]`);
    const ir = row().querySelector('.bs-shipicon').getBoundingClientRect(), from = [ir.left + (grab + .5) * ir.width / len, ir.top + ir.height / 2];
    T.cursorOn(); await T.cursorTo({ page: from }, Math.min(900, ms)); await T.sleep(180);
    const cur = document.querySelector('.tut-cur'), at = () => { const r = cur.getBoundingClientRect(); return { clientX: r.left + 6, clientY: r.top + 4 }; };
    const fire = (el, type, p, o = {}) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, button: 0, ...p, ...o }));
    fire(row(), 'pointerdown', { clientX: from[0], clientY: from[1] }); cur.classList.add('down');
    let on = true; const follow = () => { if (!on) return; fire(window, 'pointermove', at()); requestAnimationFrame(follow); }; requestAnimationFrame(follow);
    const gx = cell % 10 + (dir ? 0 : grab), gy = (cell / 10 | 0) + (dir ? grab : 0), to = D.sc(66 + (gx + .5) * 38, 74 + (gy + .5) * 38).slice(0, 2);
    await T.cursorTo({ page: to }, ms); await T.sleep(250);
    if (dir) { // 右クリックで縦に
      const r = document.createElement('div'); r.className = 'tut-rip'; r.style.left = to[0] + 'px'; r.style.top = to[1] + 'px'; document.querySelector('#tut').appendChild(r); setTimeout(() => r.remove(), 700 * T.K);
      D.q('.nine-scene').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: to[0], clientY: to[1] })); await T.sleep(ms > 1000 ? 900 : 350);
    }
    on = false; fire(window, 'pointermove', { clientX: to[0], clientY: to[1] }); fire(window, 'pointerup', { clientX: to[0], clientY: to[1] }); cur.classList.remove('down'); await T.sleep(420);
  };
};

const RUN = {
  // ================================================================ コヨーテ
  coyote: {
    1: async () => {
      D.setup(2, D.CY); await T.sleep(700);
      await T.cap('コヨーテは、全員のカードの<em>合計</em>を当て合うゲームです'); await T.sleep(5000);
      T.ring('me', { el: D.q('[data-piece="cy-card-0"]'), pad: 0, rr: 6 });
      await T.cap('自分のカードだけ、<em>自分には見えません</em>'); await T.sleep(4600);
      T.clear('me'); await T.sleep(200);
      [1, 2, 3].forEach((i) => T.ring('c' + i, { el: D.q(`[data-piece="cy-card-${i}"]`), pad: 0, rr: 6 }));
      await T.cap('見えているカードから、合計を<em>予想</em>します'); await T.sleep(4600);
      T.clear('c1', 'c2', 'c3'); await T.sleep(200);
      T.ring('life', { el: D.row(0), pad: 3, rr: 12 });
      await T.cap('負けると<em>ライフ</em>が1つ減ります'); await T.sleep(4400);
      T.clear('life');
      await T.cap('最後まで残った<em>1人</em>の勝ちです'); await T.sleep(4400);
      await D.end();
    },
    2: async () => {
      D.setup(2, D.CY); await T.sleep(700);
      await T.cap('自分の番では、合計だと思う<em>数字を宣言</em>します'); await T.sleep(4800);
      await T.cap('合計を<em>超えない</em>数字にします'); await T.sleep(1600);
      await D.press(() => D.btn('＋')); await T.sleep(350); await D.press(() => D.btn('＋'), 200); await T.sleep(600);
      await D.act('3 と宣言'); await D.calm(); await T.sleep(900);
      await T.cap('次の人は、もっと<em>大きい数字</em>を宣言します'); await T.sleep(1600);
      await D.cpu(1); await T.sleep(1500); await D.cpu(1); await T.sleep(1500); await T.cap(null); await D.cpu(1);
      await D.myTurn(); await T.sleep(500);
      await T.cap('また番が来たら、<em>12より大きい</em>数字を宣言します'); await T.sleep(3000);
      await D.act('13 と宣言'); await D.calm(); await T.sleep(2400);
      await D.end();
    },
    3: async () => {
      D.setup(2, D.CY); await T.sleep(700);
      await T.cap('前の人の宣言が、合計を<em>超えた</em>と思ったら…'); await T.sleep(3800);
      await T.cap(null); await D.cpu(1); await D.myTurn(); await T.sleep(400);
      T.ring('bid', { el: D.q('.cy3-say'), pad: 3, rr: 10 });
      await T.cap('20は、大きすぎると<em>思います</em>'); await T.sleep(4200);
      T.clear('bid');
      await T.cap('<em>「コヨーテ!」</em>を押すと、全員のカードを公開します'); await T.sleep(4200);
      await T.cap(null); await D.act('コヨーテ!', 1000); await D.calm(); await T.sleep(500);
      T.ring('r', { el: D.row(3), pad: 3, rr: 12 });
      await T.cap('宣言が合計を超えていたら、<em>宣言した人</em>の負けです'); await T.sleep(5200);
      await T.cap('負けた人は、<em>ライフ</em>が1つ減ります'); await T.sleep(4400);
      await D.end();
    },
    4: async () => {
      D.setup(2, D.CY); await T.sleep(700);
      await D.cpu(1); await D.myTurn(); await T.sleep(400);
      T.ring('bid', { el: D.q('.cy3-say'), pad: 3, rr: 10 });
      await T.cap('今度は、13で<em>「コヨーテ!」</em>と言ってみます'); await T.sleep(4600);
      T.clear('bid'); await T.cap(null); await D.act('コヨーテ!', 1000); await D.myTurn(); await T.sleep(500);
      T.ring('r', { el: D.row(0), pad: 3, rr: 12 });
      await T.cap('宣言が合計以内なら、<em>コヨーテと言った人</em>の負けです'); await T.sleep(5200);
      await T.cap('ライフが<em>0</em>になった人は、脱落です'); await T.sleep(4400);
      await D.end();
    },
    5: async () => {
      D.setup(2, D.CY); await T.sleep(700);
      T.ring('x', { el: D.q('[data-piece="cy-card-1"]'), pad: 0, rr: 6 });
      await T.cap('「×2」のカードがあると、合計が<em>2倍</em>になります'); await T.sleep(5000);
      T.clear('x'); await T.cap(null); await D.cpu(1); await D.myTurn(); await T.sleep(400);
      T.ring('bid', { el: D.q('.cy3-say'), pad: 3, rr: 10 });
      await T.cap('2倍にしても、24は<em>大きすぎる</em>と思います'); await T.sleep(4600);
      T.clear('bid'); await T.cap(null); await D.act('コヨーテ!', 1000); await D.calm(); await T.sleep(500);
      T.ring('r', { el: D.row(3), pad: 3, rr: 12 });
      await T.cap('全員の数を足して<em>2倍</em>にした数と、宣言を比べます'); await T.sleep(5200);
      T.clear('r');
      await T.cap('自分のカードが<em>特殊カード</em>のこともあります'); await T.sleep(4600);
      await D.end();
    },
  },
  // ================================================================ スカル
  skull: {
    1: async () => {
      D.setup(2, D.SK); await T.sleep(700);
      T.ring('h', { els: D.all('[data-piece^="sk-hand-"]'), pad: 4, rr: 44 });
      await T.cap('スカルは、<em>花</em>と<em>ドクロ</em>のカードで読み合うゲームです'); await T.sleep(5000);
      await T.cap('1人4枚です。花が3枚、<em>ドクロが1枚</em>'); await T.sleep(4600);
      T.clear('h');
      await T.cap('まず、全員が1枚ずつ<em>伏せて</em>置きます'); await T.sleep(2600);
      await D.tap('[data-m="100"]'); await D.calm(); await T.sleep(400); await D.cpu(2, 400); await T.sleep(600);
      await T.cap(null); await D.cpu(1); await D.myTurn(); await T.sleep(400);
      [1, 2, 3].forEach((i) => T.ring('c' + i, { el: D.q(`[data-piece="sk-${i}-0"]`), pad: 3, rr: 60 }));
      await T.cap('ほかの人のカードは、花か<em>ドクロか</em>分かりません'); await T.sleep(4800);
      T.clear('c1', 'c2', 'c3');
      T.ring('p', { el: D.row(0), pad: 3, rr: 12 });
      await T.cap('宣言した枚数を全部<em>花</em>でめくると、1ポイントです'); await T.sleep(5200);
      await T.cap('先に<em>2ポイント</em>取った人の勝ちです'); await T.sleep(4400);
      await D.end();
    },
    2: async () => {
      D.setup(4, D.SK); await T.sleep(700);
      await T.cap('番が来たら、1枚<em>置く</em>か<em>宣言</em>します'); await T.sleep(4600);
      await D.tap('[data-m="100"]'); await D.calm(); await T.sleep(300); await T.cap(null); await D.cpu(3, 500); await D.myTurn(); await T.sleep(400);
      await T.cap('めくれると思う<em>枚数</em>を宣言します'); await T.sleep(2600);
      await D.press(() => D.btn('＋')); await T.sleep(350); await D.press(() => D.btn('＋'), 200); await T.sleep(600);
      await D.act('3枚で宣言'); await D.calm(); await T.sleep(600);
      await T.cap('次の人は、枚数を増やすか<em>パス</em>します'); await T.sleep(3600);
      await D.cpu(2, 900); await T.sleep(900); await T.cap(null); await D.cpu(1); await D.myTurn(); await T.sleep(500);
      await T.cap('全員パスで、宣言した人が<em>めくります</em>'); await T.sleep(4600);
      await D.end();
    },
    3: async () => {
      D.setup(4, D.SK); await T.sleep(700);
      T.ring('m', { els: D.all('[data-piece^="sk-0-"]'), pad: 4, rr: 50 });
      await T.cap('まず、<em>自分の場</em>を全部めくります'); await T.sleep(4200);
      T.clear('m'); await D.tap('[data-m="200"] .sk3-at:last-child'); await D.calm(); await T.sleep(500);
      await D.tap('[data-m="200"] .sk3-at:first-child'); await D.calm(); await T.sleep(600);
      await T.cap('残りは、<em>ほかの人</em>の場を選びます'); await T.sleep(3800);
      await T.cap(null); await D.tap('[data-m="201"] .sk3-at:last-child'); await D.myTurn(); await T.sleep(500);
      T.ring('p', { el: D.row(0), pad: 3, rr: 12 });
      await T.cap('全部<em>花</em>なら、1ポイントです'); await T.sleep(4600);
      await D.end();
    },
    4: async () => {
      D.setup(4, D.SK); await T.sleep(700);
      T.ring('m', { els: D.all('[data-piece^="sk-0-"]'), pad: 4, rr: 50 });
      await T.cap('自分の場に、<em>ドクロ</em>もあります'); await T.sleep(4200);
      T.clear('m'); await T.cap(null); await D.tap('[data-m="200"] .sk3-at:last-child'); await D.calm(); await T.sleep(500);
      await D.tap('[data-m="200"] .sk3-at:first-child'); await D.myTurn(); await T.sleep(500);
      await T.cap('ドクロをめくったら<em>失敗</em>です'); await T.sleep(4200);
      await T.cap('持ちカードを1枚<em>失います</em>'); await T.sleep(3000);
      await T.cap(null); await D.act('花を捨てる'); await D.myTurn(); await T.sleep(500);
      T.ring('h', { els: D.all('[data-piece^="sk-hand-"]'), pad: 4, rr: 44 });
      await T.cap('カードが<em>なくなる</em>と脱落です'); await T.sleep(4600);
      await D.end();
    },
    5: async () => {
      D.setup(4, D.SK); await T.sleep(700); window.__holdResult = true;
      T.ring('p', { el: D.row(0), pad: 3, rr: 12 });
      await T.cap('あと<em>1ポイント</em>で勝ちです'); await T.sleep(4200);
      T.clear('p'); await T.cap(null);
      await D.tap('[data-m="200"] .sk3-at:last-child'); await D.calm(); await T.sleep(400);
      await D.tap('[data-m="200"] .sk3-at:first-child'); await D.calm(); await T.sleep(500);
      await D.tap('[data-m="203"] .sk3-at:last-child'); await D.calm(); await T.sleep(500);
      T.ring('p', { el: D.row(0), pad: 3, rr: 12 });
      await T.cap('2ポイント目で、<em>勝ち</em>です'); await T.sleep(4400);
      await D.result();
    },
  },
  // ================================================================ 6ニムト
  take6: {
    1: async () => {
      D.setupBar(D.T6); await T.sleep(700);
      T.ring('rows', D.rect(107, 19, 390, 424, 10));
      await T.cap('6ニムトは、カードを<em>4つの列</em>に並べていくゲームです'); await T.sleep(5000);
      T.clear('rows'); await T.sleep(200);
      T.ring('c', { el: D.q('[data-piece="t6-card-33"]'), pad: 3, rr: 8 });
      await T.cap('上の<em>小さい牛の数</em>が、そのカードの失点です'); await T.sleep(4800);
      T.clear('c');
      await T.cap('列のカードを<em>引き取る</em>と、その分だけ失点が増えます'); await T.sleep(4800);
      T.ring('s', { el: '#strip', pad: 3, rr: 14 });
      await T.cap('10ターンで、失点が<em>いちばん少ない人</em>の勝ちです'); await T.sleep(4800);
      await D.end();
    },
    2: async () => {
      D.setupBar(D.T6); await T.sleep(700);
      await T.cap('手札から<em>1枚</em>出します。ほかの人には見えません'); await T.sleep(3000);
      await D.tap('[data-m="49"]'); await D.calm(); await T.sleep(600);
      await T.cap('ほかの人も、<em>同時に</em>1枚ずつ選びます'); await T.sleep(1800);
      await D.cpu(2, 500); await T.sleep(1500);
      await T.cap('そろったら公開して、<em>小さい数から順に</em>列へ置きます'); await T.sleep(4600);
      await T.cap(null); await D.cpu(1); await D.myTurn(); await T.sleep(600);
      [23, 49, 81, 90].forEach((c) => T.ring('c' + c, { el: D.q(`[data-c="${c}"]`), pad: 3, rr: 8 })); await T.sleep(3200);
      await D.end();
    },
    3: async () => {
      D.setupBar(D.T6); await T.sleep(700);
      [16, 23, 64, 90].forEach((c) => T.ring('c' + c, { el: D.q(`[data-c="${c}"]`), pad: 3, rr: 8 }));
      await T.cap('置く列は、それぞれの列の<em>最後のカード</em>で決まります'); await T.sleep(5000);
      T.clear('c16', 'c23', 'c64', 'c90'); await T.sleep(200);
      T.ring('h', { el: D.q('[data-piece="t6-card-68"]'), pad: 3, rr: 8 }); T.ring('c64', { el: D.q('[data-c="64"]'), pad: 3, rr: 8 });
      await T.cap('68は、68より小さくて<em>いちばん近い</em>、64の列に入ります'); await T.sleep(5400);
      T.clear('h', 'c64'); await T.cap(null);
      await D.tap('[data-m="68"]'); await D.calm(); await T.sleep(300); await D.cpu(3, 300); await D.myTurn(); await T.sleep(400);
      T.ring('c', { el: D.q('[data-c="68"]'), pad: 3, rr: 8 }); await T.sleep(3400);
      await D.end();
    },
    4: async () => {
      D.setupBar(D.T6); await T.sleep(700);
      T.ring('r', D.rect(107, 231, 390, 106, 10));
      await T.cap('1列に置けるのは<em>5枚まで</em>です'); await T.sleep(4200);
      T.ring('h', { el: D.q('[data-piece="t6-card-75"]'), pad: 3, rr: 8 });
      await T.cap('<em>75</em>を出すと、この列に入りそうです'); await T.sleep(3800);
      T.clear('r', 'h'); await T.cap(null); await D.tap('[data-m="75"]'); await D.calm(); await T.sleep(300); await D.cpu(3, 300); await D.myTurn(); await T.sleep(400);
      T.ring('c', { el: D.q('[data-c="75"]'), pad: 3, rr: 8 });
      await T.cap('<em>6枚目</em>を置いた人は、前の5枚を引き取ります'); await T.sleep(5000);
      T.ring('s', { el: D.row(0), pad: 3, rr: 12 });
      await T.cap('引き取った牛は<em>5頭</em>。5点の失点です'); await T.sleep(4600);
      await D.end();
    },
    5: async () => {
      D.setupBar(D.T6); await T.sleep(700);
      [70, 98, 99, 102].forEach((c) => T.ring('c' + c, { el: D.q(`[data-c="${c}"]`), pad: 3, rr: 8 }));
      await T.cap('1は、どの列の<em>最後のカード</em>よりも小さい数です'); await T.sleep(5000);
      T.clear('c70', 'c98', 'c99', 'c102'); await T.cap(null);
      await D.tap('[data-m="1"]'); await D.calm(); await T.sleep(300); await D.cpu(3, 300); await D.myTurn(); await T.sleep(400);
      await T.cap('置ける列が無い時は、<em>好きな列</em>を1つ引き取ります'); await T.sleep(4800);
      T.ring('r', D.rect(107, 125, 390, 106, 10));
      await T.cap('牛が<em>いちばん少ない列</em>を選ぶと、失点が少なくなります'); await T.sleep(4600);
      T.clear('r'); await T.cap(null); await D.play(() => D.q('.t63-pick[data-row="1"]')); await D.myTurn(); await T.sleep(400);
      T.ring('c', { el: D.q('[data-c="1"]'), pad: 3, rr: 8 });
      await T.cap('出したカードは、その列の<em>1枚目</em>になります'); await T.sleep(4600);
      await D.end();
    },
    6: async () => {
      D.setupBar(D.T6); await T.sleep(700); window.__holdResult = true;
      T.ring('h', { el: D.q('[data-piece="t6-card-63"]'), pad: 3, rr: 8 });
      await T.cap('<em>10ターン目</em>です。最後の1枚を出します'); await T.sleep(4200);
      T.clear('h'); await T.cap(null); await D.tap('[data-m="63"]'); await D.calm(); await T.sleep(300); await D.cpu(3, 300); await D.calm(); await T.sleep(600);
      T.ring('s', { el: '#strip', pad: 3, rr: 14 });
      await T.cap('失点が<em>いちばん少ない人</em>の勝ちです'); await T.sleep(4600);
      await D.result();
    },
  },
  // ================================================================ インカの黄金
  incangold: {
    1: async () => {
      D.setup(3, D.IG); await T.sleep(700);
      T.ring('t', { el: D.q('[data-t="0"]'), pad: 3, rr: 8 });
      await T.cap('インカの黄金は、遺跡で<em>宝石</em>を集めるゲームです'); await T.sleep(5000);
      T.clear('t');
      await T.cap('<em>「進む」</em>と、カードが1枚めくれます'); await T.sleep(2400);
      await D.act('進む'); await D.calm(); await T.cap(null); await D.cpu(3, 300); await D.myTurn(); await T.sleep(400);
      [0, 1, 2, 3].forEach((k) => T.ring('h' + k, D.igRing(D.all(`[data-hand="${k}"],[data-num="${k}"]`), 5, 11)));
      await T.cap('宝石は、探検中の全員で<em>分けます</em>'); await T.sleep(4600);
      T.clear('h0', 'h1', 'h2', 'h3'); await T.sleep(200);
      [0, 1, 2, 3].forEach((k) => T.ring('n' + k, { el: D.all('.ig3-tag')[k], pad: 2, rr: 8 }));
      await T.cap('<em>テント</em>に持ち帰った宝石が、点数になります'); await T.sleep(4800);
      T.clear('n0', 'n1', 'n2', 'n3');
      await T.cap('5ラウンドで、点数が<em>いちばん多い人</em>の勝ちです'); await T.sleep(4800);
      await D.end();
    },
    2: async () => {
      D.setup(3, D.IG); await T.sleep(700);
      await T.cap('4人で<em>進みます</em>'); await T.sleep(1800);
      await D.act('進む'); await D.calm(); await T.cap(null); await D.cpu(3, 300); await D.myTurn(); await T.sleep(400);
      T.ring('t', { el: D.q('[data-t="3"]'), pad: 3, rr: 8 });
      await T.cap('15個を4人で分けると、1人<em>3個</em>ずつです'); await T.sleep(5000);
      T.clear('t'); await T.sleep(200);
      T.ring('r', D.rect(450 - 34, 322 + 26, 68, 23, 9), { thin: 1 });
      await T.cap('あまった<em>3個</em>は、道に残ります'); await T.sleep(4600);
      await T.cap('道の宝石は、<em>帰る人</em>がもらえます'); await T.sleep(4600);
      await D.end();
    },
    3: async () => {
      D.setup(3, D.IG); await T.sleep(700);
      T.ring('h', D.igRing(D.all('[data-hand="0"],[data-num="0"]'), 5, 11));
      await T.cap('手元の宝石は、<em>まだ点数ではありません</em>'); await T.sleep(4800);
      T.clear('h');
      await T.cap('<em>「帰る」</em>と、テントに持ち帰れます'); await T.sleep(3000);
      await D.act('帰る'); await D.calm(); await T.cap(null); await D.cpu(3, 300); await D.calm(); await T.sleep(400);
      T.ring('n', D.igRing([D.all('.ig3-i[src*="tent-"]')[0], D.all('.ig3-tag')[0], D.q('[data-man="0"]')], 3, 10));
      await T.cap('1人だけで帰ると、<em>道の宝石</em>も全部もらえます'); await T.sleep(5000);
      T.clear('n');
      await T.cap('帰った人は、次のラウンドまで<em>休み</em>です'); await T.sleep(4600);
      await D.end();
    },
    4: async () => {
      D.setup(3, D.IG); await T.sleep(700);
      T.ring('f', { el: D.q('[data-t="5"]'), pad: 3, rr: 8 }); T.ring('g', { el: D.q('[data-t="6"]'), pad: 3, rr: 8 });
      await T.cap('炎や落石は<em>障害</em>です。1枚目は何も起きません'); await T.sleep(5200);
      T.clear('g');
      await T.cap('同じ障害の<em>2枚目</em>が出ると…'); await T.sleep(3000);
      T.clear('f'); await D.act('進む'); await D.calm(); await T.cap(null); await D.cpu(3, 300); await D.myTurn(); await T.sleep(400);
      await T.cap('探検は<em>失敗</em>です。手元の宝石を<em>全部失います</em>'); await T.sleep(5600);
      T.ring('n', { els: D.all('.ig3-i[src*="tent-"],.ig3-tag'), pad: 4, rr: 12 });
      await T.cap('先に<em>テント</em>へ帰った人の宝石は、なくなりません'); await T.sleep(5000);
      await D.end();
    },
    5: async () => {
      D.setup(3, D.IG); await T.sleep(700);
      T.ring('a', { el: D.q('[data-t="2"]'), pad: 3, rr: 8 });
      await T.cap('<em>遺物</em>は、分け合えない宝物です'); await T.sleep(4400);
      await T.cap('<em>1人だけ</em>で帰った時に、もらえます'); await T.sleep(4400);
      T.clear('a'); await D.act('帰る'); await D.calm(); await T.cap(null); await D.cpu(3, 300); await D.calm(); await T.sleep(400);
      T.ring('n', D.igRing([D.all('.ig3-i[src*="tent-"]')[0], D.all('.ig3-tag')[0], D.q('[data-man="0"]')], 3, 10));
      await T.cap('遺物の<em>5点</em>と宝石3個で、8点になりました'); await T.sleep(5000);
      await T.cap('2人以上で帰ると、遺物は<em>もらえません</em>'); await T.sleep(4600);
      await D.end();
    },
  },
  // ================================================================ バトルシップ
  battleship: {
    1: async () => {
      D.setup(5, D.BS); await T.sleep(700);
      T.ring('e', D.rect(73, 81, 366, 366, 6));
      await T.cap('バトルシップは、<em>かくれたふね</em>をしずめるゲームです'); await T.sleep(5200);
      T.clear('e'); await T.sleep(200);
      T.ring('o', D.rect(590, 80, 238, 238, 6));
      await T.cap('<em>自分のふね</em>の場所は、相手には見えません'); await T.sleep(4800);
      T.clear('o'); await T.sleep(200);
      await T.cap('交代で<em>1発ずつ</em>うちます'); await T.sleep(4200);
      T.ring('r', { els: D.all('.bs-roster, .bs-roster *'), pad: 5, rr: 10 });
      await T.cap('先に、相手の<em>5つのふね</em>を全部しずめた人の勝ちです'); await T.sleep(5200);
      await D.end();
    },
    2: async () => {
      D.setup(0, D.BS); await T.sleep(700);
      await T.cap('まず、自分の海に<em>5つのふね</em>を置きます'); await T.sleep(4200);
      await T.cap('ふねを<em>ドラッグ</em>して、好きな所に置きます'); await T.sleep(1600);
      await D.drag(0, 0, 11, 1500); T.cursorHide(); await T.sleep(1500);
      await T.cap('<em>右クリック</em>で、縦と横が変わります'); await T.sleep(1600);
      await D.drag(1, 1, 27, 1500); T.cursorHide(); await T.sleep(700);
      T.ring('b', { el: D.btn('向きを変える'), pad: 3, rr: 12 });
      await T.cap('スマホでは<em>「向きを変える」</em>で縦と横を変えます'); await T.sleep(4600);
      T.clear('b');
      await T.cap('残りも、<em>重ならない</em>ように置きます'); await T.sleep(900);
      await D.drag(2, 0, 52, 750); await D.drag(3, 1, 61, 750); await D.drag(4, 0, 85, 750); T.cursorHide(); await T.sleep(500);
      await T.cap('置き終わったら<em>「OK」</em>を押します'); await T.sleep(2800);
      await D.press(() => D.btn('OK')); T.cursorHide(); await T.cap(null);
      window.__hold = false; await T.until(() => view.board.phase === 'battle'); window.__hold = true; await D.myTurn(); await T.sleep(1500);
      await D.end();
    },
    3: async () => {
      D.setup(5, D.BS); await T.sleep(700);
      await T.cap('敵の海のマスを押して<em>ねらい</em>をつけ、「発射」でうちます'); await T.sleep(4200);
      await D.fire(55); await T.cap(null);
      T.ring('m', D.cells([55]));
      await T.cap('<em>白いピン</em>は、ハズレです'); await T.sleep(4200);
      T.clear('m');
      await T.cap('次は、<em>相手</em>がうつ番です'); await T.sleep(2600);
      await T.cap(null); await D.cpu(1); await D.myTurn(); await T.sleep(500);
      await D.fire(68);
      T.ring('m', D.cells([68]));
      await T.cap('<em>赤いピン</em>は、命中です'); await T.sleep(4200);
      T.clear('m');
      await T.cap('命中しても、<em>続けてはうてません</em>'); await T.sleep(4400);
      await D.end();
    },
    4: async () => {
      D.setup(5, D.BS); await T.sleep(700);
      T.ring('m', D.cells([68]));
      await T.cap('命中したマスの<em>となり</em>に、ふねが続いています'); await T.sleep(5000);
      T.clear('m');
      await T.cap('ふねの<em>全部のマス</em>に当てると、しずみます'); await T.sleep(3600);
      await T.cap(null); await D.fire(69); await T.sleep(400);
      T.ring('m', D.cells([68, 69]));
      await T.cap('しずんだふねは、<em>見える</em>ようになります'); await T.sleep(4600);
      T.clear('m'); await T.sleep(200);
      T.ring('r', { els: D.all('.bs-roster, .bs-roster *'), pad: 5, rr: 10 });
      await T.cap('相手の<em>残りのふね</em>は、ここで分かります'); await T.sleep(4800);
      await D.end();
    },
    5: async () => {
      D.setup(5, D.BS); await T.sleep(700); window.__holdResult = true;
      T.ring('r', { els: D.all('.bs-roster, .bs-roster *'), pad: 5, rr: 10 });
      await T.cap('相手のふねは、<em>残り1つ</em>です'); await T.sleep(4200);
      T.clear('r'); await T.sleep(200);
      T.ring('m', D.cells([25, 35]));
      await T.cap('縦に2つ命中。<em>上か下</em>に続いています'); await T.sleep(4800);
      T.clear('m'); await T.cap(null); await D.fire(45); await T.sleep(400);
      T.ring('r', { els: D.all('.bs-roster, .bs-roster *'), pad: 5, rr: 10 });
      await T.cap('相手のふねを<em>全部</em>しずめたので、勝ちです'); await T.sleep(4600);
      await D.result();
    },
  },
};

(async () => {
  const jobs = argv.length ? argv.map((a) => a.split(':')) : Object.entries(RUN).filter(([id]) => /^(take6|incangold)$/.test(id)).flatMap(([id, L]) => Object.keys(L).map((n) => [id, n]));
  for (const [id, n] of jobs) {
    const P = PLAN[id][n], env = await launch();
    try {
      // CPU の手は、始める前に全部入れておく(CPU が自分で考えた手を打たないように)
      const cpuQ = [...P.prefix.filter((_, k) => !P.who[k]), ...P.cpu];
      await openGame(env, id, null, { seed: P.seed, cpuQ, hold: true, set: { cursor: '表示しない' } });
      await env.page.waitForFunction(() => view && !document.querySelector('#cutlayer .cutin'), null, { timeout: 60000 });
      if (P.prefix.length) await replay(env, P.prefix, P.who, { queued: true });
      const got = await env.page.evaluate(() => ({ b: JSON.stringify(view.board), q: window.__cpuQ.length }));
      if (got.b !== P.at || got.q !== P.cpu.length) throw new Error(`盤が台本と違う 残りの CPU の手 ${got.q}/${P.cpu.length}\n${got.b.slice(0, 600)}\n${P.at.slice(0, 600)}`);
      if (!P.prefix.length) { await env.wait(1200); await env.page.waitForFunction(() => !document.querySelector('#cutlayer .cutin') && performance.now() > turnPending && performance.now() > animUntil); } // 始めの「あなたの番です」が出終わってから
      // 説明の文の字を先に読み込む(足りない字は別ファイルなので、出た瞬間だけ別の書体になる)
      await env.page.evaluate((t) => Promise.all([700, 900].map((w) => document.fonts.load(`${w} 28px "Zen Maru Gothic"`, t))), [...new Set(RUN[id][n].toString())].join(''));
      await env.page.evaluate(`(${HELP})()`);
      await record(env, path.join(OUT, FILE(id, n)), RUN[id][n].toString(), {}, K);
      const end = await env.page.evaluate(() => window.__cpuQ.length); if (end) throw new Error('台本の CPU の手が残った ' + end);
    } catch (e) { console.log(`${id}:${n} 失敗: ${String(e.message).split('\n').slice(0, 3).join(' / ').slice(0, 900)}`); process.exitCode = 1; } finally { await env.browser.close(); }
  }
})().catch((e) => { console.error(e); process.exit(1); });
