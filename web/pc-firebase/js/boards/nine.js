(() => {
'use strict';
// 新規9ゲーム(コヨーテ〜チンチロリン)の盤面。ルールと合法手はコア(core/games/*.mjs)が担当し、
// ここは view の描画と操作だけを行う。画面は場面(シーン)方式: PC は 900×560、スマホは 560×880 の
// 座標で描き、#boardwrap に収まるよう一様に縮める(盤だけが縮み、操作部は共通部品のまま)。
const at = (x, y, html) => `<div class="anchor" style="left:${x}px;top:${y}px">${html}</div>`;
const lab = (s) => `<span class="board-label">${s}</span>`;
const note = (s) => `<span class="board-note">${s}</span>`;
const SEAT_COLORS = ['#c96a1e', '#3a6bc5', '#7a4cc2', '#b03a5b', '#2e8b6e', '#8a6d1f'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// プレイヤーのアイコン: 自分は A.face()、オンラインの相手は部屋のアイコン、それ以外は色つき頭文字。
function avFor(A, b, i) {
  if (i < 0) return '';
  if (i === b.me) return A.face();
  if (A.isOnline && typeof slotAvHtml === 'function' && typeof seatToSlot === 'function') {
    const s = seatToSlot(i);
    if (s >= 0) return slotAvHtml(s, A.name(i), i);
  }
  return `<span class="dot face" style="background:${SEAT_COLORS[i % 6]};color:#fff">${esc(A.name(i)[0] || '?')}</span>`;
}
// 側板のプレイヤー一覧(アイコン+名前+詳細)。detail は席ごとの短い文字列を返す関数。
function strip(A, b, detail) {
  A.strip(A.view.seats.map((s, i) =>
    `<div class="pl${A.view.toMove === i && !A.view.outcome ? ' turn' : ''}">${avFor(A, b, i)}<span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">${esc(detail(i)).replace(/\d[\d,]*/g, '<span class="snum">$&</span>')}</span></span></div>`
  ).join(''));
}
// 盤の中の名前札(アイコンつき)
const seatChip = (A, b, i, extra = '') =>
  `<div class="seat-name" data-public-seat="${i}">${avFor(A, b, i)}${esc(A.name(i))}${extra}</div>`;

// ---------------------------------------------------------------- 場面の縮小と FLIP アニメーション
let nineObserved = null, ninePrev = null, nineScale = null, nineSizeOverride = null, nineFitKey = null;
function fitNine(wrap) {
  const s = wrap && wrap.querySelector('.nine-scene');
  if (!s || !wrap.clientWidth || !wrap.clientHeight) return;
  // 横向きのスマホ: 左右がただの余白の場面(コリドール・6 ニムト)は、余白を画面の外へ出して盤を大きくする
  const core = isMob() && !mobV() && { quoridor: 540, take6: 640 }[s.dataset.game];
  const r = Math.max(.1, Math.min((wrap.clientWidth - 10) / (core || +s.dataset.w || 900), (wrap.clientHeight - 10) / (+s.dataset.h || 560)));
  // 操作ボタン欄の出入りで高さだけが増えた場合は盤の大きさを変えない(ボタン欄が出ると高さが減る=縮小方向だけ合わせる)。
  // 幅や場面サイズやゲームが変わった時は合わせ直す。
  const key = `${wrap.clientWidth}|${s.dataset.w}|${s.dataset.h}|${s.dataset.game}`;
  if (nineScale && nineFitKey === key && r > nineScale) return;
  nineScale = r; nineFitKey = key;
  s.style.setProperty('--ns', r);
}
const nineObserver = new ResizeObserver((es) => { for (const e of es) fitNine(e.target); });
// 札・駒の場所(中心)を、場面の中の座標で覚える。画面の座標で覚えると、縮める割合が変わった時(最初の 1 手・画面の回転)に、
// 動いていない札まで外から滑ってきた。測るのは動きを始める前(始めた後に測ると、動く前の場所を覚えて、次の手でもまた同じ動きをした 2026-12-22)
function pieceSpot(node, scene) {
  const s = scene.getBoundingClientRect(), k = s.width / (+scene.dataset.w || 900), r = node.getBoundingClientRect();
  return k ? { x: (r.left + r.width / 2 - s.left) / k, y: (r.top + r.height / 2 - s.top) / k, w: r.width, h: r.height } : null;
}
function readBoxes(wrap) {
  const m = new Map(), scene = wrap.querySelector('.nine-scene');
  if (scene) wrap.querySelectorAll('[data-piece]').forEach((n) => { const at = pieceSpot(n, scene); if (at) m.set(n.dataset.piece, at); });
  return m;
}
// スマホの縦向きだけ、縦長の場面(560×880)で描く。横向きは PC と同じ横長の場面(縦長の場面では盤が小さすぎる)
const mobV = () => isMob() && innerWidth <= innerHeight * 1.1;
function animateFrom(node, from, to, A, flip = false) {
  if (!to || !to.w || !to.h) return;
  const dx = from.x - to.x, dy = from.y - to.y;
  if (!flip && Math.abs(dx) + Math.abs(dy) < 3) return;
  if (flip) A.flipCard(node, 380, node.dataset.flipcls || 'pc');
  node.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }],
    { duration: 380 * A.speed, easing: 'cubic-bezier(.2,.9,.3,1)' });
  A.land(150);
  A.anim(400);
}
// 描画前に呼ぶ: 操作可否と合法手の集合を用意する(stage でも同じことをするが、盤の組み立て中にも使うため)
function prep(A) {
  A.canPlay = A.view.human && !A.view.outcome && !busy && !isMySeatAutoCpu();
  A.legal = new Set(A.canPlay ? A.view.legal : []);
}
// 描画の共通処理。inner は場面の中身、onTap は A.board のクリック処理、anim は (wrap, prev) => {} の追加演出。
// 結果の札(公開・バーストなど)を見せている間は、後ろの盤を動く前のままにし、見せ終えてから新しい盤にする
// (前は、札の後ろに次のラウンドの札や、片付いた盤が先に見えた 2026-12-22)。show = 結果の札の HTML(無ければ普通に描く)
function stageReveal(A, b, base, show, onTap, keep = true) {
  const mob = mobV(), old = show && keep && ninePrev && ninePrev.handle === A.handle && ninePrev.base && ninePrev.mob === mob && ninePrev.baseMe === b.me ? ninePrev.base : null;
  const r = stage(A, b, (old != null ? `<div class="nine-was" inert>${old}</div>` : base) + (show || ''), onTap);
  if (ninePrev) {
    ninePrev.base = base; ninePrev.mob = mob; ninePrev.baseMe = b.me; // 交代で遊ぶ時に、前の人の手札が入った盤を見せない
    // moves を 1 つ戻しておくと、描き直した時に、前の盤の札の場所から新しい場所へ動く
    if (old != null) { ninePrev.moves -= 1; A.after(() => A.redraw()); }
    // 結果の札は、速さの設定に合わせた動きの長さだけ見せる(速い時に途中で切れない・ゆっくりの時に先に消えない)
    const el = show && !A.reduce && document.querySelector('#boardwrap .cy-reveal'), len = animUntil - performance.now();
    if (el && len > 300) { const late = el.classList.contains('late') ? 450 * (A.speed || 1) : 0; el.style.animationDelay = late + 'ms'; el.style.animationDuration = (len - late) + 'ms'; }
  }
  return r;
}
function stage(A, b, inner, onTap, anim) {
  prep(A);
  const mob = mobV();
  const W = nineSizeOverride ? nineSizeOverride.w : (mob ? 560 : 900), H = nineSizeOverride ? nineSizeOverride.h : (mob ? 880 : 560);
  // 前回の拡縮率を引き継ぎ、確定は次のフレーム(レイアウトが落ち着いてから)に行う。
  // 再描画の最中に測ると一瞬だけ大きい値が固定され、タップのたびに盤が拡大して見えるため。
  A.board(`<div class="nine-scene${mob ? ' mob' : ''}" data-game="${b.kind}" data-ready="${A.canPlay}" data-w="${W}" data-h="${H}" style="width:${W}px;height:${H}px${nineScale ? `;--ns:${nineScale}` : ''}">${inner}</div>`, onTap);
  const wrap = document.getElementById('boardwrap');
  if (nineObserved !== wrap) {
    if (nineObserved) nineObserver.unobserve(nineObserved);
    if (wrap) nineObserver.observe(wrap);
    nineObserved = wrap;
  }
  requestAnimationFrame(() => fitNine(wrap));
  const prev = ninePrev, boxes = readBoxes(wrap);
  if (prev && prev.handle === A.handle && prev.moves + 1 === A.view.moves && !A.reduce) {
    // 前の画面と同じ data-piece が新しい場所にあれば、そこから滑らかに動かす
    wrap.querySelectorAll('[data-piece]').forEach((node) => {
      const from = prev.boxes.get(node.dataset.piece);
      if (from) animateFrom(node, from, boxes.get(node.dataset.piece), A, node.dataset.flip === '1');
    });
    if (anim) anim(wrap, prev);
  }
  ninePrev = { handle: A.handle, moves: A.view.moves, boxes, board: b };
  return { mob, W, H };
}
// スマホ/PC の切り替わりで描き直す
let lastMob = null;
window.addEventListener('resize', () => {
  // isMob は app.js(最後に読み込まれる)で定義されるため、読み込み途中の resize では未定義になり得る。その場合は何もしない
  let m;
  try { m = mobV() ? 'v' : isMob() ? 'h' : ''; } catch { return; }
  if (lastMob !== null && m !== lastMob && document.querySelector('.nine-scene') && typeof drawPlay === 'function') drawPlay(true);
  lastMob = m;
});
// 操作できる時だけ押せる盤内ボタン(twelve.js の control と同じ考え方)
const control = (html, attr, label, enabled, cls = '') => enabled
  ? `<button type="button" class="nine-control ${cls}" ${attr} aria-label="${esc(label)}">${html}</button>`
  : `<span class="nine-static ${cls}" ${attr}>${html}</span>`;
const moveBtn = (A, m, html, label, cls = '') => control(html, `data-m="${m}"`, label, A.canPlay && A.legal.has(m), cls);
// カードや駒を押した時の共通処理(data-m の手を実行、data-src はゲーム側で処理)
const tapMove = (A) => (d) => { if (d.m != null && A.legal.has(Number(d.m))) A.play(Number(d.m)); };

// ================================================================ コヨーテ
// 織物の上に、印刷した札を並べた形(2026-12-22 作り直し。前は緑の楕円の台・黒い板に金の縁・♥で、「AI 臭い」と言われた)。
// 札・吹き出しの絵は js/boards/coyote-cards.js、見た目は css/twelve.css の .cy3-。盤の中の名前は、横の欄と同じ字を使う
const cyCard = (c, w, key = '') => `<span class="cy3-card" style="--cw:${w}px"${key ? ` data-piece="${key}"` : ''}>${!c ? '' : c.hidden ? CoyoteArt.back : CoyoteArt.face(c)}</span>`;
function renderCoyote(b, A) {
  const mob = mobV();
  const me = Math.max(0, b.me);
  const selOk = A.sel && A.sel.kind === 'coyote' && A.sel.moves === A.view.moves;
  const bid = clamp(selOk ? A.sel.bid : b.minBid, b.minBid, b.maxBid);
  strip(A, b, (i) => b.alive[i] ? `ライフ ${b.lives[i]}` : '脱落');
  A.round(`ラウンド ${b.roundNo}`);
  A.side(`<div class="kv"><span>山札</span><b class="num">${b.deckCount} 枚</b></div><div class="kv"><span>ラウンド</span><b class="num">${b.roundNo}</b></div>`);
  const opps = [];
  for (let k = 1; k < b.n; k++) opps.push((me + k) % b.n);
  const many = opps.length >= 5;
  // 札の真ん中の場所
  const slotList = (mob ? {
    1: [[280, 150]],
    2: [[150, 160], [410, 160]],
    3: [[104, 160], [280, 160], [456, 160]],
    4: [[82, 160], [214, 160], [346, 160], [478, 160]],
    5: [[104, 156], [280, 156], [456, 156], [104, 342], [456, 342]],
  } : {
    1: [[450, 98]],
    2: [[240, 120], [660, 120]],
    3: [[166, 250], [450, 98], [734, 250]],
    4: [[160, 320], [262, 108], [638, 108], [740, 320]],
    5: [[160, 340], [190, 120], [450, 98], [710, 120], [740, 340]],
  })[opps.length] || [];
  const oppW = mob ? (many ? 78 : opps.length === 4 ? 88 : 96) : 88, myW = mob ? 122 : 104;
  const lives = (i) => `<span class="cy3-lives">${Array.from({ length: b.maxLives }, (_, k) => `<i${k < b.lives[i] ? '' : ' class="off"'}></i>`).join('')}</span>`;
  const seat = (i, x, y, w) => {
    const dead = !b.alive[i], turn = i === b.turn && !b.done;
    return at(x, y, `<div class="cy3-seat${dead ? ' dead' : ''}">${cyCard(dead ? null : b.cards[i], w, 'cy-card-' + i)}</div>`) +
      at(x, y + w * .7 + (mob ? 20 : 17), `<div class="cy3-name${turn ? ' turn' : ''}${dead ? ' dead' : ''}"><b>${esc(A.name(i))}</b>${lives(i)}</div>`);
  };
  const [cx, cy] = mob ? [280, many ? 492 : 410] : [450, 268], [mx, my] = mob ? [280, 664] : [450, 432];
  let html = `<div class="cy3-rug${mob ? ' v' : ''}"></div>`;
  opps.forEach((i, k) => { html += seat(i, slotList[k][0], slotList[k][1], oppW); });
  html += at(mob ? 440 : 588, cy, `<div class="cy3-deck">${[2, 1, 0].map((k) => `<span style="left:${k * 2}px;top:${k * 2}px">${cyCard({ hidden: true }, mob ? 62 : 52)}</span>`).join('')}</div>`);
  if (b.currentBid > 0) {
    const k = opps.indexOf(b.lastBidder), [tx, ty] = k < 0 ? [mx, my] : slotList[k] || [cx, 0];
    const W = mob ? 150 : 124, H = mob ? 104 : 84;
    html += at(cx, cy, `<div class="cy3-say">${CoyoteArt.balloon(W, H, tx - cx, ty - cy)}<b>${b.currentBid}</b></div>`);
    const before = b.bidHistory.slice(-5, -1).map((h) => h.bid);
    if (before.length) html += at(mob ? 98 : 292, cy, `<div class="cy3-before">${before.map((v) => `<s>${v}</s>`).join('')}</div>`);
  }
  if (b.me >= 0) html += seat(b.me, mx, my, myW);
  else html += at(mx, my, note('観戦中(全員のカードは見えません)'));
  const lr = b.lastRound; let show = '';
  if (lr && ninePrev && ninePrev.handle === A.handle && ninePrev.lr !== lr.roundNo) {
    const cards = lr.cards.map((c, i) => c ? `<div class="cy3-rcell${i === lr.loser ? ' lose' : ''}">${cyCard(c, mob ? 72 : 76)}<span>${esc(A.name(i))}</span></div>` : '').join('');
    const calc = [];
    if (lr.mysteryCard) calc.push(`「?」で ${esc(lr.mysteryCard.short)} を追加`);
    if (lr.maxZeroedId != null) calc.push(`最大の ${lr.maxZeroedValue} を 0 に`);
    calc.push(lr.doubled ? `合計 ${lr.baseSum} → ×2` : '合計');
    show = `<div class="cy-reveal cy3-reveal"><div class="cy3-rcards">${cards}</div>` +
      `<div class="cy3-calc"><span>${calc.join(' → ')}</span><b>${lr.finalTotal}</b></div>` +
      `<div class="cy3-verdict">宣言 ${lr.bid} は${lr.over ? 'オーバー' : '以内'}。<b>${esc(A.name(lr.loser))}</b> の負け${lr.eliminated ? '(脱落)' : ''}</div></div>`;
    A.anim(1750); nineStillReveal(A);
    A.sfx('CARD_FLIP', 60);
    if (lr.reshuffled) A.sfx('SHUFFLE', 500);
  }
  stageReveal(A, b, html, show, tapMove(A));
  if (ninePrev) ninePrev.lr = lr ? lr.roundNo : ninePrev.lr;
  // ボタンは消さずに常時表示し、自分の番でない時はグレーアウトする
  const setBid = (v) => { A.sel = { kind: 'coyote', moves: A.view.moves, bid: clamp(v, b.minBid, b.maxBid) }; A.redraw(); };
  A.acts([
    { label: '−', cls: 'step', fn: () => setBid(bid - 1), enabled: A.canPlay && bid > b.minBid },
    // 上限(160)まで宣言された後は、上限を超える数を出さない(QA B2-COYOTE-161)
    { label: b.minBid > b.maxBid ? '宣言' : `${bid} と宣言`, move: bid, cls: 'gold', enabled: b.minBid <= b.maxBid && A.legal.has(bid) },
    { label: '＋', cls: 'step', fn: () => setBid(bid + 1), enabled: A.canPlay && bid < b.maxBid },
    { label: 'コヨーテ!', move: 0, cls: 'danger', enabled: !!(b.canCoyote && A.legal.has(0)) },
  ]);
}
window.RENDER = window.RENDER || {};
window.RENDER.coyote = renderCoyote;

// ================================================================ スカル
// 木のテーブルに、席の色の布を敷いて、丸い札を伏せて置いた形(2026-12-22 作り直し。前は紺の台に金の光る枠)。
// 札の絵は js/boards/skull-cards.js、布は assets/skull/、テーブルは assets/board/table.webp、見た目は css/twelve.css の .sk3-
// PC 900×560・スマホ縦 560×880。札の大きさは 1 枚でも 4 枚でも同じ(枚数で変えると、置くたびに大きさが変わって不自然)
const skDisc = (seat, face, d, cls = '', key = '', extra = '') => `<span class="sk3-disc ${cls}" style="width:${d}px;height:${d}px"${key ? ` data-piece="${key}"` : ''}>${face == null ? SkullArt.back[seat % 6] : SkullArt.face[face]}${extra}</span>`;
function renderSkull(b, A) {
  prep(A);
  const mob = mobV(), me = Math.max(0, b.me);
  const placing = b.phase === 'initial_place' || b.phase === 'play_or_bid';
  const minBid = b.phase === 'bidding' ? b.currentBid + 1 : 1;
  const selOk = A.sel && A.sel.kind === 'skull' && A.sel.moves === A.view.moves;
  const bid = clamp(selOk ? A.sel.bid : minBid, minBid, Math.max(minBid, b.totalPlaced));
  strip(A, b, (i) => !b.alive[i] ? '脱落' : isMob() ? `${b.points[i]}点・${b.totalCards[i]}枚` : `${b.points[i]} 点 ・ 持ち札 ${b.totalCards[i]} 枚`);
  A.round(`ラウンド ${b.roundNo}`);
  const revealing = b.phase === 'reveal' || b.phase === 'discard_own';
  let side = `<div class="kv"><span>場の札</span><b class="num">${b.totalPlaced} 枚</b></div>`;
  if (b.currentBid > 0) side += `<div class="kv"><span>宣言</span><b class="num">${b.currentBid} 枚</b></div>`;
  if (revealing) side += `<div class="kv"><span>めくった数</span><b class="num">${b.revealedSeq ? b.revealedSeq.length : b.revealedCount} 枚</b></div>`;
  side += `<div class="kv"><span>目標</span><b class="num">${b.targetPoints} 点</b></div>`;
  A.side(side);
  const opps = [];
  for (let k = 1; k < b.n; k++) opps.push((me + k) % b.n);
  const n = opps.length;
  // 布の真ん中の場所と大きさ
  const slots = (mob ? {
    2: [[150, 122], [410, 122]],
    3: [[98, 112], [280, 112], [462, 112]],
    4: [[74, 104], [211, 104], [349, 104], [486, 104]],
    5: [[98, 96], [280, 96], [462, 96], [98, 286], [462, 286]],
  } : {
    2: [[222, 140], [678, 140]],
    3: [[132, 262], [450, 98], [768, 262]],
    4: [[122, 326], [248, 104], [652, 104], [778, 326]],
    5: [[112, 336], [186, 104], [450, 92], [714, 104], [788, 336]],
  })[n] || [];
  const oppS = (mob ? { 2: 190, 3: 166, 4: 128, 5: 148 } : { 2: 176, 3: 160, 4: 150, 5: 138 })[n] || 150;
  const [mx, my, myS] = mob ? [280, 556, 290] : [450, 420, 204];
  const [cx, cy] = mob ? [280, n === 5 ? 286 : 318] : [450, 254];
  const dOf = (s) => Math.round(s * .46);
  const seatHtml = (i, x, y, s) => {
    const st = b.stacks[i] || [], len = st.length, d = dOf(s), step = [0, 0, .4, .22, .147][len] * s || 0, mine = i === b.me;
    const canTurn = b.phase === 'reveal' && A.legal.has(200 + i);
    const cards = st.map((c, j) => {
      const known = mine && !c.revealed && !c.hidden, key = `sk-${i}-${j}`;
      return `<span class="sk3-at" style="left:${j * step}px">${skDisc(i, c.revealed ? c.card : null, d, (canTurn && j === len - 1 ? 'next' : '') + (c.revealed ? ' up' : ''), key, known ? `<i class="sk3-peek">${SkullArt.face[c.card]}</i>` : '')}</span>`;
    }).join('');
    const pile = len ? `<span class="sk3-pile" style="width:${d + step * (len - 1)}px;height:${d}px">${cards}</span>` : '';
    const pts = Array.from({ length: b.targetPoints }, (_, k) => `<i${k < b.points[i] ? '' : ' class="off"'}>${k < b.points[i] ? SkullArt.face[0] : ''}</i>`).join('');
    const turn = A.view.toMove === i && !b.done;
    return at(x, y, `<div class="sk3-cloth${b.alive[i] ? '' : ' dead'}" style="width:${s}px;height:${s}px;background-image:url(assets/skull/cloth-${i % 6}.webp)">${canTurn ? moveBtn(A, 200 + i, pile, `${A.name(i)} の山をめくる`, 'sk3-turnbtn') : pile}</div>`) +
      (b.passed[i] && b.phase === 'bidding' ? at(x, y - s / 2 + 6, '<span class="sk3-pass">パス</span>') : '') +
      at(x, y + s / 2 + (mob ? 18 : 15), `<div class="cy3-name sk3-name${turn ? ' turn' : ''}${b.alive[i] ? '' : ' dead'}${mine ? ' mine' : ''}"><b>${esc(A.name(i))}</b><span class="sk3-pts">${pts}</span></div>`);
  };
  let html = `<div class="sk3-table${mob ? ' v' : ''}"></div>`;
  opps.forEach((i, k) => { html += seatHtml(i, slots[k][0], slots[k][1], oppS); });
  html += seatHtml(me, mx, my, myS);
  // 宣言: 言った人の方を向いた吹き出し。めくっている間は、めくれた花の数だけ花が並ぶ
  if (b.currentBid > 0) {
    const k = opps.indexOf(b.challenger), [tx, ty] = k < 0 ? [mx, my] : slots[k] || [cx, 0], c = b.currentBid;
    const big = mob ? 1.3 : 1, cols = c <= 6 ? c : c <= 16 ? 8 : 12, ps = (c <= 6 ? 21 : c <= 16 ? 15 : 12) * big, rows = Math.ceil(c / cols);
    const W = Math.max(116 * big, revealing ? cols * (ps + 3) + 22 * big : 0), H = (mob ? 104 : 80) + (revealing ? Math.max(0, rows - 1) * (ps + 3) : 0);
    const pips = revealing ? `<span class="sk3-pips" style="grid-template-columns:repeat(${cols},${ps}px)">${Array.from({ length: c }, (_, i) => `<i style="height:${ps}px"${i < b.revealedCount ? '' : ' class="off"'}>${i < b.revealedCount ? SkullArt.face[0] : ''}</i>`).join('')}</span>` : '';
    html += at(cx, cy, `<div class="cy3-say sk3-say${revealing ? ' small' : ''}">${CoyoteArt.balloon(W, H, tx - cx, ty - cy)}<span><b>${c}<u>枚</u></b>${pips}</span></div>`);
  }
  // 手札
  if (b.me >= 0 && b.myHand) {
    const hand = [...Array(b.myHand.flowers).fill(0), ...Array(b.myHand.skulls).fill(1)], d = dOf(myS), step = mob ? 126 : 67, hy = mob ? 804 : 495;
    const x0 = mob ? 280 - step * (hand.length - 1) / 2 : 26 + d / 2, seen = [0, 0];
    hand.forEach((c, k) => {
      const one = skDisc(b.me, c, d, '', `sk-hand-${c}-${seen[c]++}`);
      html += at(x0 + k * step, hy, placing && A.view.toMove === b.me ? moveBtn(A, 100 + c, one, c === 0 ? '花を置く' : 'ドクロを置く', 'sk3-handbtn') : one);
    });
  }
  const lr = b.lastRound; let show = '';
  if (lr && ninePrev && ninePrev.handle === A.handle && ninePrev.lr !== lr.roundNo) {
    const seq = lr.revealedSeq || [], d = seq.length <= 6 ? 78 : seq.length <= 12 ? 62 : 44;
    show = `<div class="cy-reveal cy3-reveal sk3-reveal"><div class="cy3-rcards sk3-rcards">${seq.map((r) => skDisc(0, r.card, d)).join('')}</div>` +
      `<div class="cy3-verdict">${lr.success ? `<b>${esc(A.name(lr.challenger))}</b> +1点`
        : `<b>${esc(A.name(lr.skullOwner))}</b> のドクロ。${esc(A.name(lr.challenger))} は${lr.lostCard == null ? '' : lr.lostCard === 1 ? 'ドクロを' : '花を'}1枚失いました${lr.eliminated ? '(脱落)' : ''}`}</div></div>`;
    A.anim(1750); nineStillReveal(A);
    A.sfx(lr.success ? 'TAKE' : 'CARD_FLIP', 60);
  }
  const prev = ninePrev && ninePrev.handle === A.handle && ninePrev.moves + 1 === A.view.moves && !A.reduce && !show ? ninePrev : null;
  stageReveal(A, b, html, show, tapMove(A));
  if (prev) skMotion(A, b, prev, [cx, cy]);
  if (ninePrev) ninePrev.lr = lr ? lr.roundNo : ninePrev.lr;
  // ボタンは消さずに常時表示し、自分の番でない時はグレーアウトする
  const acts = [];
  if ((b.phase === 'play_or_bid' || b.phase === 'bidding') && b.totalPlaced > 0) {
    const setBid = (v) => { A.sel = { kind: 'skull', moves: A.view.moves, bid: clamp(v, minBid, b.totalPlaced) }; A.redraw(); };
    acts.push({ label: '−', fn: () => setBid(bid - 1), enabled: A.canPlay && bid > minBid });
    acts.push({ label: `${bid}枚で宣言`, move: bid, cls: 'gold', enabled: A.legal.has(bid) });
    acts.push({ label: '＋', fn: () => setBid(bid + 1), enabled: A.canPlay && bid < b.totalPlaced });
    acts.push({ label: 'パス', move: 0, enabled: b.phase === 'bidding' && A.legal.has(0) });
  }
  if (b.phase === 'discard_own') {
    acts.push({ label: '花を捨てる', move: 300, cls: 'gold', enabled: A.legal.has(300) });
    acts.push({ label: 'ドクロを捨てる', move: 301, cls: 'danger', enabled: A.legal.has(301) });
  }
  A.acts(acts);
}
// 置いた札は手もとから滑ってきて、めくった札は裏から表へ返る
function skMotion(A, b, prev, [cx, cy]) {
  const wrap = document.getElementById('boardwrap'), scene = wrap && wrap.querySelector('.nine-scene');
  if (!scene) return;
  wrap.querySelectorAll('[data-piece^="sk-"]').forEach((node) => {
    const [, seat, j] = node.dataset.piece.split('-');
    if (seat === 'hand') return;
    const was = prev.board.stacks[seat] || [], now = b.stacks[seat][j];
    if (!was[j]) { // 今置いた札
      const to = pieceSpot(node, scene); if (!to) return;
      let from = null;
      if (+seat === b.me) { const c = now.card, k = prev.board.myHand ? (c === 0 ? prev.board.myHand.flowers : prev.board.myHand.skulls) - 1 : 0; from = prev.boxes.get(`sk-hand-${c}-${k}`); }
      if (!from) { const L = Math.hypot(to.x - cx, to.y - cy) || 1; from = { x: to.x + (to.x - cx) / L * 130, y: to.y + (to.y - cy) / L * 130 }; node.animate([{ opacity: 0 }, { opacity: 1, offset: .5 }, { opacity: 1 }], { duration: 380 * A.speed }); }
      animateFrom(node, from, to, A);
    } else if (now.revealed && !was[j].revealed) { // 今めくった札
      const back = document.createElement('span'); back.className = 'sk3-turning'; back.innerHTML = SkullArt.back[seat % 6]; node.append(back);
      const ms = 420 * A.speed;
      node.animate([{ transform: 'none' }, { transform: 'translateY(-10px) scaleX(0)', offset: .5 }, { transform: 'none' }], { duration: ms, easing: 'linear' });
      const a = back.animate([{ opacity: 1 }, { opacity: 1, offset: .499 }, { opacity: 0, offset: .5 }, { opacity: 0 }], { duration: ms, fill: 'forwards' });
      a.finished.then(() => back.remove(), () => back.remove());
      A.anim(440);
    }
  });
}
window.RENDER.skull = renderSkull;

// ================================================================ ライアーズダイス
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const dieFace = (v, size, cls = '') => {
  const pips = Array.from({ length: 9 }, (_, i) => `<i class="${PIPS[v].includes(i) ? 'on' : ''}"></i>`).join('');
  return `<span class="die ${v === 1 ? 'one' : ''} ${cls}" style="--ds:${size}px" data-die="${v}">${pips}</span>`;
};
// ---- ライアーズダイス(木のテーブル。上に相手、真ん中に自分のダイス、下に次の宣言。見本: docs/mockups/liarsdice-v2/)
const LD_PIPS = { 1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.27, .27], [.5, .5], [.73, .73]], 4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]], 5: [[.27, .27], [.73, .27], [.5, .5], [.27, .73], [.73, .73]], 6: [[.27, .25], [.73, .25], [.27, .5], [.73, .5], [.27, .75], [.73, .75]] };
// サイコロ(真上から。象牙色・1 の目は赤)。o: { rot, ring(金の枠), dim(暗く), shadow }
const ldDie = (v, s, o = {}) => {
  const r = s * 0.16;
  const pips = LD_PIPS[v].map(([x, y]) => `<circle cx="${(x * s).toFixed(1)}" cy="${(y * s).toFixed(1)}" r="${(v === 1 ? s * .12 : s * .085).toFixed(1)}" fill="${v === 1 ? '#c22a22' : '#2b2119'}"/>`).join('');
  return `<svg class="ld3-die" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}" style="overflow:visible;transform:rotate(${o.rot || 0}deg)${o.dim ? ';opacity:.42' : ''}" data-die="${v}">` +
    (o.shadow === false ? '' : `<rect x="${s * .06}" y="${s * .1}" width="${s}" height="${s}" rx="${r}" fill="#000" opacity=".35"/>`) +
    `<rect width="${s}" height="${s}" rx="${r}" fill="#fbf5e6"/><rect width="${s}" height="${s}" rx="${r}" fill="none" stroke="#c9b893" stroke-width="${Math.max(1, s * .035).toFixed(1)}"/>` +
    `<rect x="${s * .08}" y="${s * .06}" width="${s * .84}" height="${s * .4}" rx="${r * .6}" fill="#fff" opacity=".45"/>${pips}` +
    (o.ring ? `<rect x="${-s * .1}" y="${-s * .1}" width="${s * 1.2}" height="${s * 1.2}" rx="${r * 1.4}" fill="none" stroke="#f3c95a" stroke-width="${(s * .07).toFixed(1)}"/>` : '') + `</svg>`;
};
// 伏せた革のカップ(少し斜め上から)
const LD_CUPS = ['#6b4123', '#3f4d5e', '#6a2d2a', '#4d5a33', '#5a3f63', '#6b5a2a'];
const ldCup = (w, tone) => `<svg width="${w}" height="${(w * 1.05).toFixed(1)}" viewBox="0 0 100 105" style="overflow:visible" aria-hidden="true">
  <ellipse cx="50" cy="98" rx="42" ry="7" fill="#000" opacity=".45"/>
  <path d="M14 92 L22 18 Q24 8 36 7 L64 7 Q76 8 78 18 L86 92 Q86 99 76 99 L24 99 Q14 99 14 92Z" fill="${tone}"/>
  <path d="M14 92 L22 18 Q24 8 36 7 L48 7 L44 99 L24 99 Q14 99 14 92Z" fill="#fff" opacity=".07"/>
  <path d="M66 7 Q76 8 78 18 L86 92 Q86 99 76 99 L64 99Z" fill="#000" opacity=".22"/>
  <path d="M15.5 80 L84.5 80" stroke="#000" stroke-opacity=".25" stroke-width="2"/>
  <path d="M17 84 L83 84" stroke="#e7c98d" stroke-opacity=".55" stroke-width="1.4" stroke-dasharray="3 3"/>
  <path d="M22.5 22 L77.5 22" stroke="#e7c98d" stroke-opacity=".45" stroke-width="1.4" stroke-dasharray="3 3"/>
  <ellipse cx="50" cy="9" rx="20" ry="3" fill="#fff" opacity=".12"/></svg>`;
const ldSlots = (n, cls = 'ld3-slots') => `<span class="${cls}">${Array.from({ length: 5 }, (_, k) => `<i class="${k < n ? '' : 'lost'}"></i>`).join('')}</span>`;
let ldRevealTimer = 0;
function renderLiarsdice(b, A) {
  prep(A);
  const mob = mobV();
  const me = Math.max(0, b.me);
  const legalBids = [...new Set(A.view.legal || [])].filter((m) => m >= 100);
  const minBidMove = legalBids.length ? Math.min(...legalBids) : 0;
  const selOk = A.sel && A.sel.kind === 'liarsdice' && A.sel.moves === A.view.moves;
  let qty, face;
  if (legalBids.length) {
    qty = selOk ? A.sel.qty : Math.floor((minBidMove - 100) / 10);
    face = selOk ? A.sel.face : (minBidMove - 100) % 10;
    if (!A.legal.has(100 + qty * 10 + face)) {
      const sameFace = legalBids.filter((m) => (m - 100) % 10 === face);
      if (sameFace.length) qty = Math.floor((Math.min(...sameFace) - 100) / 10);
      else { qty = Math.floor((minBidMove - 100) / 10); face = (minBidMove - 100) % 10; }
    }
  } else {
    // 自分の番でない時も欄の形を変えないよう、今の宣言の「次」を薄く出しておく
    face = b.currentBid ? b.currentBid.face : 2;
    qty = b.currentBid ? b.currentBid.qty + 1 : 1;
  }
  // 側板: 全員同じ形(「ダイス」+残りの数の四角 5 つ)
  A.strip(A.view.seats.map((s, i) => `<div class="pl${A.view.toMove === i && !A.view.outcome ? ' turn' : ''}">${avFor(A, b, i)}<span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">${!b.alive[i] ? '脱落' : isMob() ? `ダイス <span class="snum">${b.diceCounts[i]}</span>` : `ダイス${ldSlots(b.diceCounts[i], 'ld3-sslots')}`}</span></span></div>`).join(''));
  A.round(`ラウンド ${b.roundNo}`);
  const sd = (v) => `<span class="ld3-sdie">${ldDie(v, 18, { shadow: false })}</span>`;
  const hist = (b.bidHistory || []).slice(-6).map((h, i, arr) => `<div class="${i === arr.length - 1 ? 'now' : ''}"><span>${esc(A.name(h.seat))}</span>${sd(h.face)}<b>× ${h.qty}</b></div>`).join('');
  A.side(`<div class="ld3-side"><div class="kv"><span>場のダイス</span><b class="num">${b.totalDice} 個</b></div><div class="kv"><span>1 の目</span><b>${b.wildOnes ? 'ワイルド' : '通常'}</b></div>${hist && !isMob() ? `<h4>このラウンドの宣言</h4><div class="hist">${hist}</div>` : ''}</div>`);
  // 直前のラウンドの公開(ダウト/ジャストの直後だけ、約 4 秒)
  const lr = b.lastRound;
  const revealing = !!(lr && ninePrev && ninePrev.handle === A.handle && ninePrev.lr !== lr.roundNo);
  const opps = [];
  for (let k = 1; k < b.n; k++) opps.push((me + k) % b.n);
  // 相手の席(上に横一列。スマホで 4 人以上は 2 段)
  const pos = (i, k) => {
    if (!mob) { const sp = Math.min(280, 820 / k); return [450 + (i - (k - 1) / 2) * sp, 22]; }
    if (k <= 3) { const sp = Math.min(180, 520 / k); return [280 + (i - (k - 1) / 2) * sp, 16]; }
    const top = Math.ceil(k / 2), row = i < top ? 0 : 1, j = row ? i - top : i, n2 = row ? k - top : top;
    return [280 + (j - (n2 - 1) / 2) * 170, row ? 150 : 12];
  };
  const match = (v, bid) => bid && (v === bid.face || (b.wildOnes && v === 1 && bid.face !== 1));
  let html = `<div class="ld3-wood${mob ? ' mob' : ''}"></div>`;
  const cupW = mob ? (opps.length >= 4 ? 64 : 96) : 92;
  opps.forEach((seat, i) => {
    const [x, y] = pos(i, opps.length);
    let body;
    if (revealing && lr.allDice[seat] && lr.allDice[seat].length) {
      const ds = mob ? (opps.length >= 3 ? 27 : 32) : 34;
      body = `<div class="ld3-shown" style="height:${(cupW * 1.05).toFixed(0)}px${mob ? ';gap:3px' : ''}">${lr.allDice[seat].map((v, j) => ldDie(v, ds, { rot: [-6, 4, -3, 7, -2][j % 5], ring: match(v, lr.bid), dim: !match(v, lr.bid) })).join('')}</div>`;
    } else body = `<div class="ld3-cup">${ldCup(cupW, LD_CUPS[seat % LD_CUPS.length])}</div>`;
    const turn = !revealing && seat === b.turn && !b.done;
    html += `<div class="ld2-seat${b.alive[seat] ? '' : ' out'}${turn ? ' turn' : ''}" style="left:${x.toFixed(0)}px;top:${y}px" data-public-seat="${seat}">${body}${ldSlots(b.diceCounts[seat])}<div class="ld3-nm">${esc(A.name(seat))}</div></div>`;
    // 今の宣言は、言った人のカップの横に吹き出しで
    if (!revealing && b.currentBid && b.lastBidder === seat) {
      const right = x > (mob ? 380 : 640);
      html += `<div class="ld3-bubble ${right ? 'r' : 'l'}" style="${right ? `right:${((mob ? 560 : 900) - x + cupW / 2 + 12).toFixed(0)}px` : `left:${(x + cupW / 2 + 12).toFixed(0)}px`};top:${y + cupW * .28}px">${ldDie(b.currentBid.face, mob ? 30 : 34, { shadow: false })}<span class="x">×</span><span class="q">${b.currentBid.qty}</span><span class="u">個</span></div>`;
    }
  });
  // 自分: 革の受け皿に 5 個。開けたカップは左に倒しておく
  const wrapEl = document.getElementById('boardwrap'), room = mob && wrapEl && wrapEl.clientWidth > 40 ? clamp(560 * (wrapEl.clientHeight - 10) / (wrapEl.clientWidth - 10) - (opps.length >= 4 ? 660 : 620), 0, 260) : 0;
  const T = mob ? { x: 280, y: Math.round((opps.length >= 4 ? 370 : 330) + room * .5), w: 480, d: 70 } : { x: 450, y: 322, w: 440, d: 62 };
  const myDice = revealing ? (lr.allDice[me] || []) : (b.myDice || []);
  const bidNow = revealing ? lr.bid : b.currentBid;
  html += `<div class="ld3-tray" style="left:${T.x - T.w / 2}px;top:${T.y - 56}px;width:${T.w}px"></div>`;
  if (!mob) html += `<div class="ld3-mycup" style="left:${T.x - T.w / 2 - 96}px;top:${T.y - 36}px">${ldCup(66, LD_CUPS[me % LD_CUPS.length])}</div>`;
  const newRound = !revealing && ninePrev && ninePrev.handle === A.handle && ninePrev.round !== b.roundNo && !A.reduce;
  html += `<div class="ld2-myseat${newRound ? ' roll' : ''}" style="left:${T.x}px;top:${T.y}px">${myDice.map((v, k) => ldDie(v, T.d, { rot: [-5, 3, -2, 4, -3][k % 5], ring: !revealing && match(v, bidNow), dim: revealing && !match(v, bidNow) })).join('')}</div>`;
  if (!revealing && b.currentBid && b.lastBidder === me) html += `<div class="ld3-bubble b" style="left:${T.x - T.w / 2 + 10}px;top:${T.y - (mob ? 126 : 128)}px">${ldDie(b.currentBid.face, mob ? 30 : 34, { shadow: false })}<span class="x">×</span><span class="q">${b.currentBid.qty}</span><span class="u">個</span></div>`;
  if (newRound) A.sfx('DICE', 30);
  if (revealing) {
    const who = esc(A.name(lr.caller)), act = lr.action === 'exact' ? 'ジャスト' : 'ダウト';
    html += `<div class="ld3-count${mob ? ' mob' : ''}" style="left:${T.x}px;top:${mob ? T.y - 100 : 212}px"><span class="ld3-verdict">${who} の${act}</span><div class="big">${ldDie(lr.bid.face, 40, { shadow: false })}<span class="x">×</span>${lr.actualCount}</div><span class="small">宣言は ${lr.bid.qty} 個</span></div>`;
    A.cut({ who: { name: A.name(lr.caller) }, text: `${act}!`, tone: 'red', font: 'mo', ms: 1700 });
    A.anim(4200);
    A.sfx('CARD_FLIP', 60);
    const mv = A.view.moves, hd = A.handle;
    clearTimeout(ldRevealTimer);
    ldRevealTimer = setTimeout(() => { if (A.view && A.view.moves === mv && A.handle === hd && document.querySelector('.ld3-count')) A.redraw(); }, 4300 * (A.speed || 1));
  }
  // 次の宣言(目と個数を 1 本の欄に)。自分の番でない時も消さずに薄く
  const qtys = legalBids.filter((m) => (m - 100) % 10 === face).map((m) => Math.floor((m - 100) / 10));
  const canPick = A.canPlay && legalBids.length > 0 && !revealing;
  const faces = [1, 2, 3, 4, 5, 6].map((f) => {
    const ok = canPick && legalBids.some((m) => (m - 100) % 10 === f);
    return control(ldDie(f, mob ? 34 : 32, { shadow: false }), `data-ldface="${f}"`, `${f} の目を選ぶ`, ok, `ld3-face${f === face ? ' sel' : ''}${ok ? '' : ' no'}`);
  }).join('');
  const minus = control('−', 'data-a="ldq-"', '個数を減らす', canPick && qty > Math.min(...qtys), 'ld3-step');
  const plus = control('＋', 'data-a="ldq+"', '個数を増やす', canPick && qty < Math.max(...qtys), 'ld3-step');
  const P = mob ? { x: 280, y: Math.round(T.y + 196 + room * .34) } : { x: 450, y: 470 };
  html += `<div class="ld3-pick${mob ? ' mob' : ''}${canPick ? '' : ' off'}" style="left:${P.x}px;top:${P.y}px"><span class="lb">次の宣言</span><div class="faces">${faces}</div><span class="sep"></span><div class="qty">${minus}<b>${qty}</b><span class="u">個</span>${plus}</div></div>`;
  if (mob) nineSizeOverride = { w: 560, h: P.y + 94 + Math.round(room * .16) };
  stage(A, b, html, (d) => {
    if (!canPick) return;
    if (d.ldface != null) {
      const f = Number(d.ldface), sameFace = legalBids.filter((m) => (m - 100) % 10 === f);
      if (sameFace.length) {
        const keepQty = sameFace.some((m) => Math.floor((m - 100) / 10) === qty);
        A.sel = { kind: 'liarsdice', moves: A.view.moves, face: f, qty: keepQty ? qty : Math.floor((Math.min(...sameFace) - 100) / 10) };
        A.sfx('TILE', 0, { volume: .3 });
        A.redraw();
      }
      return;
    }
    if (d.a === 'ldq-' || d.a === 'ldq+') {
      const v = d.a === 'ldq+' ? Math.min(Math.max(...qtys), qty + 1) : Math.max(Math.min(...qtys), qty - 1);
      A.sel = { kind: 'liarsdice', moves: A.view.moves, face, qty: v };
      A.redraw();
      return;
    }
    tapMove(A)(d);
  });
  nineSizeOverride = null;
  if (ninePrev) { ninePrev.lr = lr ? lr.roundNo : ninePrev.lr; ninePrev.round = b.roundNo; }
  // ボタンは消さずに常時表示し、自分の番でない時はグレーアウトする
  A.acts([
    { label: 'ダウト!', move: 0, cls: 'danger', enabled: !revealing && !!(b.canDoubt && A.legal.has(0)) },
    { label: 'ジャスト!', move: 1, enabled: !revealing && !!(b.canExact && A.legal.has(1)) },
    { label: isMob() ? '宣言' : `${face} が ${qty} 個と宣言`, move: 100 + qty * 10 + face, cls: 'gold', enabled: canPick && A.legal.has(100 + qty * 10 + face) },
  ]);
}
window.RENDER.liarsdice = renderLiarsdice;

// ================================================================ インカの黄金
// 木のテーブルに、版木で刷った札を入口から順に並べ、木の駒の探検家が進む形(2026-12-22 作り直し。前は暗い緑の道に、重なったタイルと丸いバッジ)。
// 札の絵は js/boards/incan-cards.js、駒と石は assets/board/explorer-*・stone-*(tools/board_art/items.mjs)、見た目は css/twelve.css の .ig3-
// 札の大きさと場所は、何枚になっても同じ(前は枚数で小さくなり、めくるたびに道の全部が動いた)。道は折り返して続く
const HAZARDS = { snake: '毒蛇', spider: '毒蜘蛛', mummy: 'ミイラ', fire: '炎', rock: '落石' };
const igFace = (c) => c.kind === 'gem' ? IncanArt.gem(c.value) : c.kind === 'hazard' ? IncanArt.haz(c.hazard) : IncanArt.art(c.artifactNo);
const igCard = (svg, w, cls = '', attr = '') => `<span class="ig3-card ${cls}" style="--cw:${w}px" ${attr}>${svg}</span>`;
// 3D の絵は、駒の半径 .4 に対して 1.3 四方・まん中が .6 の所(board-art.js の SPR.top)。d = 駒の大きさ
const igSpr = (name, d, cls = '', attr = '') => `<i class="ig3-spr ${cls}" style="--d:${d}px;--im:url(../assets/board/${name}.webp)" ${attr}></i>`;
// 持っている宝石を、石の数(金 = 10・黒 = 5・青緑 = 1)に直す
const igStones = (v) => [...Array(Math.floor(v / 10)).fill('stone-10'), ...Array(Math.floor(v % 10 / 5)).fill('stone-5'), ...Array.from({ length: v % 5 }, (_, i) => i % 2 ? 'stone-1b' : 'stone-1')];
function renderIncangold(b, A) {
  prep(A);
  const mob = mobV(), me = Math.max(0, b.me), n = b.pathCards.length;
  strip(A, b, (i) => isMob() ? `テント ${b.tentGems[i]}\n${b.inCave[i] ? `手元 ${b.roundGems[i]}` : '帰還'}${b.useArtifacts && (b.artifactsBySeat || [])[i] ? `・遺物 ${b.artifactsBySeat[i]}` : ''}` : `テント ${b.tentGems[i]} 個 ・ ${b.inCave[i] ? `保持 ${b.roundGems[i]} 個` : '帰還済み'}${b.useArtifacts ? ` ・ 遺物 ${(b.artifactsBySeat || [])[i] || 0} 枚` : ''}`);
  A.round(`ラウンド ${b.roundNo} / ${b.totalRounds}`);
  let side = `<div class="kv"><span>山札</span><b class="num">${b.deckCount} 枚</b></div><div class="kv"><span>道の宝石</span><b class="num">${b.pathGems} 個</b></div>`;
  if (b.pathArtifactsCount > 0) side += `<div class="kv"><span>道の遺物</span><b class="num">${b.pathArtifactsCount} 個</b></div>${mob ? '' : `<div class="kv"><span>遺物の点数</span><b class="num">1人帰還で ${b.nextArtifactValue} 点</b></div>`}`;
  for (const [k, cnt] of Object.entries(b.hazardCounts || {})) if (cnt) side += `<div class="kv"><span>${HAZARDS[k] || k}${(b.removedHazards || {})[k] ? `（${b.removedHazards[k]}枚は除外）` : ''}</span><b class="num">× ${cnt}</b></div>`;
  A.side(side);
  // 道のマス: 0 = 遺跡の入口、1〜21 = 札、その次 = 探検家のいる所
  const P = mob ? { cols: 5, cw: 88, x: 64, y: 72, dx: 108, dy: 128 } : { cols: 8, cw: 87, x: 177, y: 70, dx: 95.5, dy: 128 };
  const cell = (k) => { const r = Math.floor(k / P.cols), c = k % P.cols; return [P.x + (r % 2 ? P.cols - 1 - c : c) * P.dx, P.y + r * P.dy]; };
  const [dkx, dky] = mob ? cell(24) : [58, P.y + P.dy * 2], put = ([x, y], h) => at(x, y, h);
  let html = `<div class="sk3-table${mob ? ' v' : ''}"></div>` + put(cell(0), igCard(IncanArt.gate, P.cw)) +
    at(dkx, dky, `<span class="ig3-deck" style="--cw:${P.cw}px">${Array.from({ length: Math.min(4, Math.ceil(b.deckCount / 8)) }, (_, k) => `<span style="left:${k * -1.5}px;top:${k * -2}px">${igCard(IncanArt.back, P.cw)}</span>`).join('')}</span>`);
  // 1 人で帰った人が持ち帰った遺物は薄くする(QA B2-INCA-ART)。持ち帰りはその時に道にあった遺物を全部取るので、前から順に数える
  let artTaken = Math.max(0, b.pathCards.filter((c) => c.kind === 'artifact').length - (b.pathArtifactsCount || 0));
  // 分けられずに残った宝石は、新しい札から順に石で置く(合計 = 道の宝石)
  const left = Array(n).fill(0); let rest = b.pathGems;
  for (const cap of [b.n - 1, 99]) for (let i = n - 1; i >= 0 && rest > 0; i--) if (b.pathCards[i].kind === 'gem') { const t = Math.min(rest, Math.min(cap, b.pathCards[i].value) - left[i]); if (t > 0) { left[i] += t; rest -= t; } }
  b.pathCards.forEach((c, i) => {
    const taken = c.kind === 'artifact' && artTaken > 0 && artTaken-- > 0, st = igStones(left[i]);
    html += put(cell(i + 1), igCard(igFace(c) + (st.length ? `<span class="ig3-left">${st.map((s) => igSpr(s, P.cw * .235)).join('')}</span>` : ''), P.cw, taken ? 'taken' : '', `data-ig="${i}"`));
  });
  // 探検家: 遺跡の中の人は道の先頭、帰った人は自分のテントの横
  const inCave = [], [fx, fy] = cell(n + 1);
  b.inCave.forEach((v, i) => { if (v) inCave.push(i); });
  const cols = inCave.length <= 1 ? 1 : 2, rows = Math.ceil(inCave.length / cols), ed = inCave.length <= 2 ? 46 : inCave.length <= 4 ? 44 : 38, man = (i, d) => igSpr('explorer-' + i % 6, d, '', `data-piece="ig-token-${i}"`);
  let men = '';
  inCave.forEach((i, j) => { const r = Math.floor(j / cols), c = j % cols, last = r === rows - 1 && inCave.length % cols ? 1 : cols; men += at(fx + (c - (last - 1) / 2) * (ed - 2), fy + (r - (rows - 1) / 2) * (ed + 2), man(i, ed)); });
  // 席: テントと貯めた宝石・手元の宝石・選んだ札
  const [ty, ny, ly, tw] = mob ? [-20, 0, 32, 80] : [-36, 16, 44, 84];
  const area = (i, x, y) => {
    const mine = i === b.me, arts = (b.artifactsBySeat || [])[i] || 0;
    if (!b.inCave[i]) men += at(x + 40, y + ty + 2, man(i, mob ? 46 : 50));
    else if (b.decided[i]) html += at(x + 40, y + ty, igCard(mine && b.myChoice === 1 ? IncanArt.go : mine && b.myChoice === 0 ? IncanArt.home : IncanArt.back, mob ? 38 : 42));
    html += at(x - 27, y + ty, `<span class="ig3-tent" style="width:${tw}px">${IncanArt.tent[i % 6]}</span>`) +
      (arts ? at(x - 27, y + ty - 2, `<span class="ig3-arts">${igCard(IncanArt.relic, 18).repeat(arts)}</span>`) : '') +
      // 数は、スマホの縦では上の欄にあるので出さない(縮めた盤では字が重なる)
      (mob ? '' : at(x - 27, y + ny, `<b class="ig3-num">${b.tentGems[i]}</b>`)) +
      (b.inCave[i] && !mob ? at(x + 40, y + ny, `<span class="ig3-held">${igSpr('stone-1', 17)}<b>${b.roundGems[i]}</b></span>`) : '') +
      at(x, y + ly, `<div class="cy3-name sk3-name"><b>${esc(A.name(i))}</b></div>`);
  };
  const top = mob && b.n > 3 ? Math.ceil(b.n / 2) : b.n;
  for (let k = 0; k < b.n; k++) {
    const r = k < top ? 0 : 1, m = r ? b.n - top : top, c = (r ? k - top : k) - (m - 1) / 2;
    area((me + k) % b.n, (mob ? 280 : 450) + c * (mob ? 180 : Math.min(190, 880 / b.n)), mob ? (top === b.n ? 768 : 710 + r * 116) : 478);
  }
  html += men;
  // 知らせる紙は、帰った人がいた時とバーストだけ。めくった札は、道に置かれるので見れば分かる
  let show = '', clear = false;
  const was = ninePrev && ninePrev.handle === A.handle ? ninePrev : null, stepKey = b.lastStep ? JSON.stringify(b.lastStep) : '', fresh = was && was.pathLen != null && n > was.pathLen;
  if (b.lastStep && was && was.stepKey !== undefined && was.stepKey !== stepKey) {
    const s = b.lastStep, back = s.returners || [], draw = !s.busted && !!s.drawnCard;
    // 道が片付く時(バースト・全員が帰った時)は、見せ終えるまで前の道のまま。札が出た時は、札がめくれてから知らせる
    clear = s.busted || n < (was.pathLen || 0);
    if (s.busted || back.length) {
      const two = s.busted ? `<div class="cy3-rcards">${igCard(IncanArt.haz(s.bustHazard), 84).repeat(2)}</div><div class="cy3-verdict"><b>${HAZARDS[s.bustHazard] || '障害'}</b>が2枚目<br>${(s.stayers || []).map((q) => esc(A.name(q))).join('、')} の手元の宝石はなくなりました</div>` : '';
      const home = back.length ? `<div class="ig3-home">${back.map((q) => `<span>${igSpr('explorer-' + q % 6, 34)}${esc(A.name(q))} が帰還<b>+${(s.bankedBySeat || {})[q] ?? 0}</b></span>`).join('')}</div>${s.claimedArtifactPts ? `<div class="cy3-verdict">うち <b>${s.claimedArtifactPts}</b> 点は遺物</div>` : ''}` : '';
      show = `<div class="cy-reveal cy3-reveal ig3-reveal${!clear && draw ? ' late' : ''}">${home}${two}</div>`;
      A.anim(!clear && draw ? 2200 : 1750); nineStillReveal(A);
    } else if (draw) A.anim(620);
    if (s.busted) A.sfx('TAKE', 60); else if (s.drawnCard) A.sfx('CARD_FLIP', 60);
  }
  stageReveal(A, b, html, show, tapMove(A), clear);
  if (fresh && !A.reduce && !clear) igDraw(A, n - 1, [dkx, dky]);
  if (ninePrev) { ninePrev.pathLen = n; ninePrev.stepKey = stepKey; }
  // ボタンは消さずに常時表示し、使えない時はグレーアウトする
  A.acts([
    { label: '進む', move: 1, cls: 'gold', enabled: A.canPlay && !!b.inCave[b.me] && A.legal.has(1) },
    { label: '帰る', move: 0, enabled: A.canPlay && !!b.inCave[b.me] && A.legal.has(0) },
  ]);
}
// めくった札: 山札から滑ってきて、途中で表へ返る。残った石は、返った後に置く
function igDraw(A, i, [dx, dy]) {
  const wrap = document.getElementById('boardwrap'), scene = wrap && wrap.querySelector('.nine-scene'), node = scene && scene.querySelector(`[data-ig="${i}"]`), to = node && pieceSpot(node, scene);
  if (!to) return;
  const ms = 560 * A.speed, back = document.createElement('span'), x = dx - to.x, y = dy - to.y; back.className = 'ig3-turning'; back.innerHTML = IncanArt.back; node.append(back);
  node.style.zIndex = 5;
  node.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: `translate(${x * .4}px,${y * .4}px) scaleX(0)`, offset: .5 }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.3,.6,.4,1)' });
  const a = back.animate([{ opacity: 1 }, { opacity: 1, offset: .499 }, { opacity: 0, offset: .5 }, { opacity: 0 }], { duration: ms, easing: 'cubic-bezier(.3,.6,.4,1)', fill: 'forwards' });
  a.finished.then(() => back.remove(), () => back.remove());
  const st = node.querySelector('.ig3-left'); if (st) st.animate([{ opacity: 0 }, { opacity: 0, offset: .7 }, { opacity: 1 }], { duration: ms * 1.4 });
  A.land(ms / (A.speed || 1) - 40);
}
window.RENDER.incangold = renderIncangold;

// ================================================================ 6ニムト
const bullHeads = (n) => n === 55 ? 7 : n % 11 === 0 ? 5 : n % 10 === 0 ? 3 : n % 10 === 5 ? 2 : 1;
const BULL = `<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M12 22 Q26 6 40 16 M88 22 Q74 6 60 16" stroke="#7A4A21" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M28 30 Q28 14 50 14 Q72 14 72 30 L76 58 Q76 84 50 86 Q24 84 24 58Z" fill="#A9743F"/><circle cx="40" cy="44" r="4.5" fill="#2A1A0C"/><circle cx="60" cy="44" r="4.5" fill="#2A1A0C"/><ellipse cx="50" cy="68" rx="11" ry="8" fill="#C99A63"/><circle cx="45" cy="68" r="2.2" fill="#2A1A0C"/><circle cx="55" cy="68" r="2.2" fill="#2A1A0C"/></svg>`;
const t6card = (n, w, cls = '', key = '') => {
  if (n == null) return `<span class="t6-card back" style="--cw:${w}px"${key ? ` data-piece="${key}"` : ''}><span class="t6-back-bull">${BULL}</span></span>`;
  const bulls = Array.from({ length: bullHeads(n) }, () => `<span class="t6-bull">${BULL}</span>`).join('');
  return `<span class="t6-card ${cls}" style="--cw:${w}px"${key ? ` data-piece="${key}"` : ''}><span class="t6-bulls">${bulls}</span><b>${n}</b></span>`;
};
// ---- 6ニムト(見本の茶色い盤面・レーン・扇形の手札で描く) ----
const t62bull = (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.2 8.5C3.8 7 3.2 4.4 4.4 2.8c1.6.4 2.8 1.8 3.2 3.6z" fill="#eadfc6"/><path d="M17.8 8.5c2.4-1.5 3-4.1 1.8-5.7-1.6.4-2.8 1.8-3.2 3.6z" fill="#eadfc6"/><ellipse cx="4.6" cy="11" rx="2.2" ry="1.5" fill="#9c6636" transform="rotate(24 4.6 11)"/><ellipse cx="19.4" cy="11" rx="2.2" ry="1.5" fill="#9c6636" transform="rotate(-24 19.4 11)"/><ellipse cx="12" cy="13.2" rx="7.4" ry="8" fill="#b57e46"/><ellipse cx="12" cy="18.2" rx="4.4" ry="3" fill="#e8c491"/><circle cx="10.3" cy="18.2" r=".95" fill="#7a4a22"/><circle cx="13.7" cy="18.2" r=".95" fill="#7a4a22"/><circle cx="8.9" cy="11.6" r="1.15" fill="#2e1c10"/><circle cx="15.1" cy="11.6" r="1.15" fill="#2e1c10"/></svg>`;
const t62card = (n, w, cls = '', key = '') => {
  const heads = Array.from({ length: bullHeads(n) }, () => t62bull(Math.round(w * .18))).join('');
  return `<span class="t62-card ${cls}" style="width:${w}px;height:${Math.round(w * 1.41)}px"${key ? ` data-piece="${key}"` : ''}><span class="t62-heads">${heads}</span><span class="t62-numwrap"><b class="t62-num" style="font-size:${Math.round(w * .56)}px">${n}</b></span></span>`;
};
function renderTake6(b, A) {
  if (mobV()) return t6MobileRender(b, A);
  prep(A);
  const me = Math.max(0, b.me);
  strip(A, b, (i) => isMob() ? `失点 ${b.totalScores[i]}\n今回 ${b.roundScores[i]}` : `失点 ${b.totalScores[i]}(今回 ${b.roundScores[i]})`);
  A.round(b.endMode === 'to66' ? `ラウンド ${b.roundNo} ・ ${b.turnNo} ターン目` : `${b.turnNo} ターン目`);
  A.side(`<div class="kv"><span>失点</span><b class="num">${b.me >= 0 ? b.totalScores[b.me] : 0}</b></div>`);
  let html = `<div class="t62-bg"></div>`;
  b.rows.forEach((row, r) => {
    const danger = row.length >= 5 || row.includes(55);
    let cells = '';
    for (let i = 0; i < 5; i++) {
      cells += i < row.length
        ? t62card(row[i], 68, `${i === row.length - 1 ? 'tail' : ''}${row[i] === 55 ? ' hot' : ''}`, 't6-card-' + row[i])
        : `<span class="t62-slot${row.length === 4 && i === 4 ? ' next' : ''}"></span>`;
    }
    const inner = `<div class="t62-lane${danger ? ' danger' : ''}">${cells}</div>`;
    html += at(328, 61 + r * 113, b.phase === 'rowPick' && A.legal.has(r)
      ? moveBtn(A, r, inner, `${r + 1} 列目を引き取る`, 't6-row-btn') : inner);
  });
  // 右上: 相手の伏せ札(色の点が側板のアバターと対応)と山札の束
  const backs = [];
  for (let k = 1; k < b.n; k++) {
    const seat = (me + k) % b.n;
    if (b.handCounts[seat] > 0 || b.decided[seat]) {
      backs.push(`<span class="t62-back" data-piece="t6-back-${seat}">${t62bull(25)}<span class="t62-dotp" style="background:${SEAT_COLORS[seat % SEAT_COLORS.length]}"></span>${b.decided[seat] ? '<span class="t62-dec">✓</span>' : ''}</span>`);
    }
  }
  if (backs.length) {
    const deck = `<span class="t62-deck"><span class="t62-back d3"></span><span class="t62-back d2"></span><span class="t62-back d1">${t62bull(25)}</span></span>`;
    html += at(652, 84, `<div class="t62-picks${backs.length > 4 ? ' many' : ''}">${backs.join('')}${deck}</div>`);
  }
  // 手札(扇形)
  const hand = b.myHand || [];
  if (hand.length) {
    const items = hand.map((n, i) => {
      const chosen = b.myChoice === n;
      const d = i - (hand.length - 1) / 2;
      const t = chosen ? 'rotate(0deg) translateY(-16px)' : `rotate(${(d * 1.9).toFixed(1)}deg) translateY(${(Math.abs(d) * 1.7).toFixed(1)}px)`;
      const card = `<span class="t62-card hand${chosen ? ' sel' : ''}" style="width:68px;height:96px;transform:${t}" data-piece="t6-card-${n}"><span class="t62-heads">${Array.from({ length: bullHeads(n) }, () => t62bull(12)).join('')}</span><span class="t62-numwrap"><b class="t62-num" style="font-size:39px">${n}</b></span></span>`;
      return b.phase === 'choose' ? moveBtn(A, n, card, `${n} を出す`, 't62-hand-btn') : card;
    }).join('');
    html += at(450, 506, `<div class="t62-hand">${items}</div>`);
  }
  if (b.phase === 'rowPick' && A.view.toMove === b.me) html += at(450, 24, `<div class="board-label">どの列も置けません。引き取る列を選んでください</div>`);
  const lr = b.lastReveal;
  // 列を選んで引き取った時も、その失点を同じ公開の絵で出す(QA B2-NIM-LOSS: 1 と 100 の公開だけで、列選びの牛 2 頭が出なかった)
  const rpN = lr && lr.placements ? lr.placements.filter((p) => p.rowPick).length : 0;
  const lrBase = lr ? `${lr.roundNo}-${lr.turnNo}` : '', lrKey = lr ? `${lrBase}-${rpN}` : '';
  let show = '';
  if (lr && lr.placements && ninePrev && ninePrev.handle === A.handle && ninePrev.lrKey !== undefined && ninePrev.lrKey !== lrKey) {
    const onlyPick = rpN > 0 && String(ninePrev.lrKey).startsWith(lrBase + '-');
    const shown = onlyPick ? lr.placements.filter((p) => p.rowPick).slice(-1).map((p) => ({ seat: p.seat, card: p.card })) : lr.cards.slice().sort((a, z) => a.card - z.card);
    const cards = shown.map(({ seat, card }) => {
      const pl = lr.placements.find((p) => p.seat === seat);
      return `<div class="t6-rev-cell">${t62card(card, 50)}<span>${esc(A.name(seat))}</span><em>${pl && pl.tookBulls ? `+${pl.tookBulls} 失点` : ''}</em></div>`;
    }).join('');
    show = `<div class="cy-reveal t6-reveal"><div class="cy-rev-cards">${cards}</div></div>`;
    A.anim(1500); nineStillReveal(A);
    A.sfx('CARD', 60);
  }
  stageReveal(A, b, html, show, tapMove(A));
  if (ninePrev) ninePrev.lrKey = lrKey;
  A.acts([]);
}
function t6LegacyRender(b, A) {
  prep(A);
  const me = Math.max(0, b.me);
  strip(A, b, (i) => isMob() ? `失点 ${b.totalScores[i]}\n今回 ${b.roundScores[i]}` : `失点 ${b.totalScores[i]}(今回 ${b.roundScores[i]})`);
  A.round(b.endMode === 'to66' ? `ラウンド ${b.roundNo} ・ ${b.turnNo} ターン目` : `${b.turnNo} ターン目`);
  A.side(`<div class="kv"><span>失点</span><b class="num">${b.me >= 0 ? b.totalScores[b.me] : 0}</b></div>`);
  const mob = mobV();
  const cw = mob ? 56 : 58, ch = cw * 1.42;
  const rowY = (r) => mob ? 116 + r * 112 : 48 + r * 98;
  const rowX = mob ? 26 : 42;
  let html = `<div class="nine-table ntable rect"><div class="feltin"></div></div>`;
  // 4つの列
  b.rows.forEach((row, r) => {
    const y = rowY(r);
    const danger = row.length >= 5;
    let cells = '';
    for (let i = 0; i < 5; i++) {
      cells += i < row.length ? t6card(row[i], cw, '', 't6-card-' + row[i]) : `<span class="t6-card slot" style="--cw:${cw}px"></span>`;
    }
    cells += `<span class="t6-card next" style="--cw:${cw}px"></span>`;
    const inner = `<div class="t6-row${danger ? ' danger' : ''}">${cells}<span class="t6-rowbull">${BULL}<b>${b.rowBulls[r]}</b></span></div>`;
    html += at(rowX + (mob ? 248 : 318), y + ch / 2, b.phase === 'rowPick' && A.legal.has(r)
      ? moveBtn(A, r, inner, `${r + 1} 列目を引き取る`, 't6-row-btn') : inner);
  });
  // 右側: 相手の伏せ札(PC は右の列、スマホは上部に横並び)
  const backs = [];
  for (let k = 1; k < b.n; k++) {
    const seat = (me + k) % b.n;
    if (b.handCounts[seat] > 0 || b.decided[seat]) backs.push(`<div class="t6-opp">${t6card(null, mob ? 36 : 46, '', 't6-back-' + seat)}<span>${esc(A.name(seat))}</span><em class="t6-dec${b.decided[seat] ? '' : ' wait'}">選択済み</em></div>`);
  }
  if (backs.length) html += at(mob ? 280 : 806, mob ? 40 : 148, `<div class="t6-opps${mob ? ' row' : ''}">${backs.join('')}</div>`);
  // 手札(扇形)
  const hand = b.myHand || [];
  const handCardW = mob ? 58 : 70;
  const pitch = mob ? Math.min(48, 480 / Math.max(1, hand.length)) : Math.min(66, 720 / Math.max(1, hand.length));
  const handW = hand.length ? (hand.length - 1) * pitch + handCardW : 0;
  const handHtml = hand.map((n, i) => {
    const chosen = b.myChoice === n;
    const x = -handW / 2 + handCardW / 2 + i * pitch;
    const inner = t6card(n, handCardW, chosen ? 'chosen' : '', 't6-card-' + n);
    const btn = b.phase === 'choose' ? moveBtn(A, n, inner, `${n} を出す`, 't6-hand-btn') : inner;
    return `<span class="t6-hand-card${chosen ? ' chosen' : ''}" style="left:${x}px">${btn}</span>`;
  }).join('');
  html += at(mob ? 280 : 450, mob ? 800 : 550, `<div class="t6-hand">${handHtml}</div>`);
  if (b.phase === 'rowPick' && A.view.toMove === b.me) html += at(mob ? 280 : 450, mob ? 596 : 24, `<div class="board-label">どの列も置けません。引き取る列を選んでください</div>`);
  // 直前の公開フラッシュ
  const lr = b.lastReveal;
  const lrKey = lr ? `${lr.roundNo}-${lr.turnNo}` : '';
  let show = '';
  if (lr && lr.placements && ninePrev && ninePrev.handle === A.handle && ninePrev.lrKey !== undefined && ninePrev.lrKey !== lrKey && !A.reduce) {
    const cards = lr.cards.slice().sort((a, z) => a.card - z.card).map(({ seat, card }) => {
      const pl = lr.placements.find((p) => p.seat === seat);
      return `<div class="t6-rev-cell">${t6card(card, mob ? 44 : 50)}<span>${esc(A.name(seat))}</span>${pl && pl.tookBulls ? `<em>+${pl.tookBulls} 失点</em>` : ''}</div>`;
    }).join('');
    show = `<div class="cy-reveal t6-reveal"><div class="cy-rev-cards">${cards}</div></div>`;
    A.anim(1500);
    A.sfx('CARD', 60);
  }
  stageReveal(A, b, html, show, tapMove(A));
  if (ninePrev) ninePrev.lrKey = lrKey;
  A.acts([]);
}
function t6MobileRender(b, A) {
  prep(A);
  const me = Math.max(0, b.me);
  strip(A, b, (i) => isMob() ? `失点 ${b.totalScores[i]}\n今回 ${b.roundScores[i]}` : `失点 ${b.totalScores[i]}(今回 ${b.roundScores[i]})`);
  A.round(b.endMode === 'to66' ? `ラウンド ${b.roundNo} ・ ${b.turnNo} ターン目` : `${b.turnNo} ターン目`);
  A.side(`<div class="kv"><span>失点</span><b class="num">${b.me >= 0 ? b.totalScores[b.me] : 0}</b></div>`);
  let html = `<div class="t62-bg"></div>`;
  b.rows.forEach((row, r) => {
    const danger = row.length >= 5 || row.includes(55);
    let cells = '';
    for (let i = 0; i < 5; i++) {
      cells += i < row.length
        ? t62card(row[i], 68, `${i === row.length - 1 ? 'tail' : ''}${row[i] === 55 ? ' hot' : ''}`, 't6-card-' + row[i])
        : `<span class="t62-slot${row.length === 4 && i === 4 ? ' next' : ''}"></span>`;
    }
    const inner = `<div class="t62-lane${danger ? ' danger' : ''}">${cells}</div>`;
    html += at(280, 196 + r * 116, b.phase === 'rowPick' && A.legal.has(r)
      ? moveBtn(A, r, inner, `${r + 1} 列目を引き取る`, 't6-row-btn') : inner);
  });
  const backs = [];
  for (let k = 1; k < b.n; k++) {
    const seat = (me + k) % b.n;
    if (b.handCounts[seat] > 0 || b.decided[seat]) {
      backs.push(`<span class="t62-back" data-piece="t6-back-${seat}">${t62bull(25)}<span class="t62-dotp" style="background:${SEAT_COLORS[seat % SEAT_COLORS.length]}"></span>${b.decided[seat] ? '<span class="t62-dec">✓</span>' : ''}</span>`);
    }
  }
  if (backs.length) {
    const deck = `<span class="t62-deck"><span class="t62-back d3"></span><span class="t62-back d2"></span><span class="t62-back d1">${t62bull(25)}</span></span>`;
    html += at(446, 62, `<div class="t62-picks${backs.length > 4 ? ' many' : ''}">${backs.join('')}${deck}</div>`);
  }
  const hand = b.myHand || [];
  if (hand.length) {
    const items = hand.map((n, i) => {
      const chosen = b.myChoice === n;
      const t = chosen ? 'translateY(-10px)' : 'none';
      const card = `<span class="t62-card hand${chosen ? ' sel' : ''}" style="width:78px;height:106px;transform:${t}" data-piece="t6-card-${n}"><span class="t62-heads">${Array.from({ length: bullHeads(n) }, () => t62bull(12)).join('')}</span><span class="t62-numwrap"><b class="t62-num" style="font-size:39px">${n}</b></span></span>`;
      return b.phase === 'choose' ? moveBtn(A, n, card, `${n} を出す`, 't62-hand-btn') : card;
    });
    const half = items.length > 5 ? Math.ceil(items.length / 2) : items.length;
    html += at(280, 750, `<div class="t62-hands">${[items.slice(0, half), items.slice(half)].filter((v) => v.length).map((v) => `<div class="t62-hand mob">${v.join('')}</div>`).join('')}</div>`);
  }
  if (b.phase === 'rowPick' && A.view.toMove === b.me) html += at(280, 116, `<div class="board-label">どの列も置けません。引き取る列を選んでください</div>`);
  const lr = b.lastReveal;
  const lrKey = lr ? `${lr.roundNo}-${lr.turnNo}` : '';
  let show = '';
  if (lr && lr.placements && ninePrev && ninePrev.handle === A.handle && ninePrev.lrKey !== undefined && ninePrev.lrKey !== lrKey && !A.reduce) {
    const cards = lr.cards.slice().sort((a, z) => a.card - z.card).map(({ seat, card }) => {
      const pl = lr.placements.find((p) => p.seat === seat);
      return `<div class="t6-rev-cell">${t62card(card, 50)}<span>${esc(A.name(seat))}</span><em>${pl && pl.tookBulls ? `+${pl.tookBulls} 失点` : ''}</em></div>`;
    }).join('');
    show = `<div class="cy-reveal t6-reveal"><div class="cy-rev-cards">${cards}</div></div>`;
    A.anim(1500);
    A.sfx('CARD', 60);
  }
  stageReveal(A, b, html, show, tapMove(A));
  if (ninePrev) ninePrev.lrKey = lrKey;
  A.acts([]);
}
window.RENDER.take6 = renderTake6;

// ================================================================ ブロックス
// 色は CSS の変数(--bk-c0〜3)で塗る。ライト/ダークはアプリの設定(テーマ)に合わせて CSS が切り替える。
const BK_NAMES = ['青', '黄', '赤', '緑'];
// 場面の中の位置(PC は 900×560、スマホは 560×780)。手元の 21 個の枠は PC が 3 列×7 段、スマホが 7 列×3 段
const BK_GEO = {
  pc: { W: 900, H: 560, frame: 480, pad: 9, bcx: 274, bcy: 280, colX: 542, colY: 40, cols: 3, slotW: 104, slotH: 58, gap: 6, icon: 11 },
  mob: { W: 560, H: 780, frame: 528, pad: 8, bcx: 280, bcy: 278, colX: 16, colY: 556, colW: 528, cols: 7, slotW: 70, slotH: 56, gap: 6, icon: 9 },
};
let bkZoom = { z: 1, x: 0, y: 0, handle: null }, bkDraggedAt = 0;
// スマホ: 盤の下の空きが無駄にならないよう、置ける場所(#boardwrap)の縦横比に合わせて場面を縦に伸ばし、
// 手元の枠を大きくする。縦に余裕がある時は 6 列×4 段(正方形に近い枠)、ない時は 7 列×3 段
function bkMobGeo() {
  const G = Object.assign({}, BK_GEO.mob);
  const wrap = document.getElementById('boardwrap');
  if (wrap && wrap.clientWidth > 40 && wrap.clientHeight > 40) G.H = clamp(Math.round(G.W * (wrap.clientHeight - 10) / (wrap.clientWidth - 10)), 780, 1000);
  const top = G.colY + 36, avail = G.H - top - 14; // 見出しの下から、卓の下の余白まで
  const plan = (cols) => {
    const rows = Math.ceil(21 / cols), w = Math.floor((G.colW - G.gap * (cols - 1)) / cols);
    const h = Math.min(Math.floor(w * 1.05), Math.floor((avail - G.gap * (rows - 1)) / rows));
    return { cols, w, h, size: Math.min(w, h) };
  };
  const best = [plan(7), plan(6)].sort((a, z) => z.size - a.size)[0];
  G.cols = best.cols; G.slotW = best.w; G.slotH = best.h;
  G.icon = clamp(Math.floor((best.size - 10) / 5), 8, 13);
  // 枠が場面の下まで届かない時は、場面をその分だけ縮める(下に空きを作らない)
  const rows = Math.ceil(21 / G.cols);
  G.H = Math.min(G.H, top + rows * G.slotH + (rows - 1) * G.gap + 14);
  return G;
}
// 1 マス(駒の色・上の光)。k は色の番号
const bkCell = (x, y, s, k, gloss = true) => {
  const r = Math.max(2, s * .17);
  return `<rect class="k${k}" x="${(x + .9).toFixed(1)}" y="${(y + .9).toFixed(1)}" width="${(s - 1.8).toFixed(1)}" height="${(s - 1.8).toFixed(1)}" rx="${r.toFixed(1)}"/>` +
    (gloss ? `<rect class="bk-gloss" x="${(x + s * .2).toFixed(1)}" y="${(y + s * .16).toFixed(1)}" width="${(s * .36).toFixed(1)}" height="${(s * .13).toFixed(1)}" rx="${(s * .065).toFixed(1)}"/>` : '');
};
// ピースの絵(bw×bh の中に、cs の大きさのマスで中央に置く。入らない時はマスを小さくする)
const bkShapeSvg = (shape, cs, bw, bh, k) => {
  const w = Math.max(...shape.map((c) => c[0])) + 1, h = Math.max(...shape.map((c) => c[1])) + 1;
  cs = Math.min(cs, bw / w, bh / h);
  const ox = (bw - w * cs) / 2, oy = (bh - h * cs) / 2;
  return `<svg class="bk-shape" viewBox="0 0 ${bw} ${bh}" width="${bw}" height="${bh}" aria-hidden="true">${shape.map(([x, y]) => bkCell(ox + x * cs, oy + y * cs, cs, k, cs >= 10)).join('')}</svg>`;
};
// 選んだピースの枠の角に出す「もう一度押すと回る」の印
const BK_ROT_ICON = `<svg class="bk-rot" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M20.5 3.5v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function renderBlokus(b, A) {
  prep(A);
  const NC = window.__nineCore && window.__nineCore.blokus;
  const myTurn = !b.finished && b.currentSeat === b.me && A.view.human;
  // 共通のプレイヤー一覧に、色の印と残りマス(大きな数字)をまとめて出す(色は見て分かるので名前は書かない。盤の中には別の札を作らない)
  A.strip(A.view.seats.map((_, i) => {
    const cols = b.seatOfColor.map((s, c) => s === i ? c : -1).filter((c) => c >= 0);
    const left = cols.reduce((t, c) => t + b.remainingCells[c], 0);
    const tag = cols.map((c) => `<i class="bk-plsw k${c}" aria-label="${BK_NAMES[c]}"></i>`).join('');
    return `<div class="pl${A.view.toMove === i && !A.view.outcome ? ' turn' : ''}">${avFor(A, b, i)}<span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">${tag}</span></span><b class="num">${left}<small>マス</small></b></div>`;
  }).join(''));
  A.round('');
  // 手番は上のプレイヤーの札と盤の中の残りマスの札で分かるので、側板の下には何も出さない(空の枠も CSS で隠す)
  A.side('');
  const mob = mobV();
  const G = mob ? bkMobGeo() : BK_GEO.pc;
  const size = b.boardSize;
  if (bkZoom.handle !== A.handle) bkZoom = { z: 1, x: 0, y: 0, handle: A.handle };
  // 合法手をピース・向きごとに整理
  const byPiece = new Map();
  if (NC && A.canPlay) {
    for (const m of A.legal) {
      if (m === NC.BLOKUS_MOVE_PASS) continue;
      const d = NC.decodeBlokusMove(m, size);
      if (!byPiece.has(d.pieceIdx)) byPiece.set(d.pieceIdx, new Map());
      const byOri = byPiece.get(d.pieceIdx);
      if (!byOri.has(d.oriIdx)) byOri.set(d.oriIdx, []);
      byOri.get(d.oriIdx).push({ move: m, x: d.x, y: d.y });
    }
  }
  const myColor = b.currentColor;
  // 手元のピースは「自分の色」(自分の番なら今の色、それ以外は自分の最初の色)
  const trayColor = b.me >= 0 ? (myTurn ? myColor : (b.seatOfColor[myColor] === b.me ? myColor : b.seatOfColor.indexOf(b.me))) : -1;
  const remaining = trayColor >= 0 ? (b.remaining[trayColor] || []) : [];
  const selOk = A.sel && A.sel.kind === 'blokus' && A.sel.moves === A.view.moves;
  let selPiece = selOk && remaining.includes(A.sel.piece) ? A.sel.piece : remaining.find((p) => byPiece.has(p));
  if (selPiece == null) selPiece = remaining[0];
  let selOri = selOk && A.sel.piece === selPiece ? A.sel.ori : (byPiece.get(selPiece) ? Math.min(...byPiece.get(selPiece).keys()) : 0);
  if (byPiece.get(selPiece) && !byPiece.get(selPiece).has(selOri)) selOri = Math.min(...byPiece.get(selPiece).keys());
  const canRotate = myTurn && selPiece != null && byPiece.get(selPiece) && byPiece.get(selPiece).size > 1;
  const rotate = () => {
    if (!canRotate) return;
    const oris = [...byPiece.get(selPiece).keys()].sort((a, z) => a - z);
    A.sel = { kind: 'blokus', moves: A.view.moves, piece: selPiece, ori: oris[(oris.indexOf(selOri) + 1) % oris.length] };
    A.redraw();
  };
  const boardPx = G.frame - G.pad * 2;
  const cell = boardPx / size;
  const sq = (x, y, extra = '') => `<rect x="${(x * cell + .9).toFixed(1)}" y="${(y * cell + .9).toFixed(1)}" width="${(cell - 1.8).toFixed(1)}" height="${(cell - 1.8).toFixed(1)}" rx="${Math.max(2, cell * .17).toFixed(1)}"${extra}/>`;
  // 置かれたマス
  let cellsSvg = '';
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = b.board[y * size + x];
    if (v >= 0) cellsSvg += bkCell(x * cell, y * cell, cell, v);
  }
  // 開始の角(まだ置いていない色だけ)
  const corners = [[0, 0], [size - 1, 0], [size - 1, size - 1], [0, size - 1]];
  let cornerSvg = '';
  corners.forEach(([x, y], c) => {
    if (c < b.colorCount && b.board[y * size + x] < 0) cornerSvg += `<rect class="bk-corner k${c}" x="${(x * cell + cell * .24).toFixed(1)}" y="${(y * cell + cell * .24).toFixed(1)}" width="${(cell * .52).toFixed(1)}" height="${(cell * .52).toFixed(1)}" rx="${(cell * .12).toFixed(1)}"/>`;
  });
  // 直前に置かれたピースの光(ほかの人が置いた時は、集中線も添える)
  let lastSvg = '';
  if (b.lastAction && b.lastAction.type === 'place') {
    lastSvg = b.lastAction.cells.map((idx) => sq(idx % size, Math.floor(idx / size), ' class="bk-last"')).join('');
    if (b.lastAction.seat !== b.me && b.lastAction.cells.length) {
      const xs = b.lastAction.cells.map((idx) => idx % size), ys = b.lastAction.cells.map((idx) => Math.floor(idx / size));
      const x0 = Math.min(...xs) * cell, y0 = Math.min(...ys) * cell, x1 = (Math.max(...xs) + 1) * cell, y1 = (Math.max(...ys) + 1) * cell;
      const g = cell * 0.16, L = cell * 0.5, dg = L * 0.7, mx = (x0 + x1) / 2, my2 = (y0 + y1) / 2;
      const ln = (a, b2, c, d2) => `<line x1="${a.toFixed(1)}" y1="${b2.toFixed(1)}" x2="${c.toFixed(1)}" y2="${d2.toFixed(1)}"/>`;
      lastSvg += `<g class="bk-focus" stroke-width="${Math.max(2, cell * 0.09).toFixed(1)}" stroke-linecap="round">` +
        ln(x0 - g, y0 - g, x0 - g - dg, y0 - g - dg) + ln(x1 + g, y0 - g, x1 + g + dg, y0 - g - dg) +
        ln(x1 + g, y1 + g, x1 + g + dg, y1 + g + dg) + ln(x0 - g, y1 + g, x0 - g - dg, y1 + g + dg) +
        ln(mx, y0 - g, mx, y0 - g - L) + ln(mx, y1 + g, mx, y1 + g + L) +
        ln(x0 - g, my2, x0 - g - L, my2) + ln(x1 + g, my2, x1 + g + L, my2) + '</g>';
    }
  }
  // 選んだピースの置ける場所。見える印は「どこかの置き方で埋まるマス」を同じ濃さで 1 回だけ描き
  // (置き方ごとに重ねると、重なった所だけ濃くなるため)、押す・乗せるための透明な置き方を上に重ねる
  let ghostSvg = '';
  if (NC && myTurn && selPiece != null && byPiece.get(selPiece) && byPiece.get(selPiece).get(selOri)) {
    const shape = NC.orientationsFor(selPiece)[selOri] || NC.orientationsFor(selPiece)[0];
    const marked = new Set();
    let hits = '';
    for (const pl of byPiece.get(selPiece).get(selOri)) {
      shape.forEach(([dx, dy]) => marked.add((pl.y + dy) * size + pl.x + dx));
      hits += `<g data-m="${pl.move}" class="bk-ghost k${myColor}" tabindex="-1">${shape.map(([dx, dy]) => sq(pl.x + dx, pl.y + dy)).join('')}</g>`;
    }
    ghostSvg = `<g class="bk-cand k${myColor}">${[...marked].map((i) => sq(i % size, Math.floor(i / size))).join('')}</g>${hits}`;
  }
  const gridLines = `<path class="bk-gridlines" d="${Array.from({ length: size + 1 }, (_, i) => `M${(i * cell).toFixed(1)} 0V${boardPx}M0 ${(i * cell).toFixed(1)}H${boardPx}`).join('')}"/>`;
  // 相手の手番: CPU のカーソルが「置く先」だけを指せるよう、合法手の置き場所に透明な目印を置く(ピース選びは見せない)
  let aimSvg = '';
  if (NC && !myTurn && !b.finished && A.view.legal) {
    for (const m of A.view.legal) {
      if (m === NC.BLOKUS_MOVE_PASS) continue;
      const d = NC.decodeBlokusMove(m, size);
      const oris = NC.orientationsFor(d.pieceIdx);
      const shape = oris[d.oriIdx] || oris[0];
      aimSvg += `<g data-m="${m}" class="bk-aim">${shape.map(([dx, dy]) => sq(d.x + dx, d.y + dy)).join('')}</g>`;
    }
  }
  const boardSvg = `<svg class="bk-svg" viewBox="0 0 ${boardPx} ${boardPx}" width="${boardPx}" height="${boardPx}"><rect class="bk-bgrect" width="${boardPx}" height="${boardPx}"/>${gridLines}${cornerSvg}${cellsSvg}${lastSvg}${ghostSvg}${aimSvg}</svg>`;
  let html = `<div class="bk-table${mob ? ' mob' : ''}"></div>`;
  html += `<div class="bk-clip">${at(G.bcx, G.bcy, `<div class="bk-board" style="width:${G.frame}px;height:${G.frame}px;padding:${G.pad}px;transform:translate(${bkZoom.x}px,${bkZoom.y}px) scale(${bkZoom.z})">${boardSvg}</div>`)}</div>`;
  // 手元のピース: 21 個の枠は常に同じ場所・同じ大きさ(置いたピースの枠は薄い影だけ残す)
  if (NC && trayColor >= 0) {
    const bw = G.slotW - 8, bh = G.slotH - 8;
    const rest = new Set(remaining);
    const stuck = myTurn && A.canPlay && A.legal.has(NC.BLOKUS_MOVE_PASS);
    const slots = Array.from({ length: 21 }, (_, p) => {
      if (!rest.has(p)) return `<span class="bk-slot used">${bkShapeSvg(NC.orientationsFor(p)[0], G.icon, bw, bh, trayColor)}</span>`;
      const can = byPiece.has(p), sel = p === selPiece && myTurn && !stuck;
      // 選んだピースは今の向きで見せる(もう一度押すと回る)
      const shape = NC.orientationsFor(p)[sel ? selOri : 0] || NC.orientationsFor(p)[0];
      const cls = `bk-slot${sel ? ' sel' : ''}${myTurn && !can ? ' cannot' : ''}`;
      const inner = bkShapeSvg(shape, G.icon, bw, bh, trayColor) + (sel && canRotate ? BK_ROT_ICON : '');
      return myTurn ? control(inner, `data-bkpiece="${p}"`, `ピース ${p + 1}${can ? '' : '(置けません)'}${sel && canRotate ? '・押すと向きが変わります' : ''}`, true, cls) : `<span class="${cls}">${inner}</span>`;
    }).join('');
    const rows = Math.ceil(21 / G.cols);
    const gridW = G.slotW * G.cols + G.gap * (G.cols - 1), gridH = G.slotH * rows + G.gap * (rows - 1);
    const head = `<div class="bk-head" style="width:${gridW}px"><span>残りピース</span><b class="bk-count">${remaining.length}<small>/21</small></b></div>`;
    // 置ける所がない時だけ、枠の上にパスのボタンを重ねる
    const over = stuck ? `<div class="bk-stuck">${moveBtn(A, NC.BLOKUS_MOVE_PASS, 'パス', 'パス', 'bk-pass')}</div>` : '';
    const grid = `<div class="bk-slots" style="width:${gridW}px;height:${gridH}px;grid-template-columns:repeat(${G.cols},${G.slotW}px);grid-auto-rows:${G.slotH}px;gap:${G.gap}px">${slots}${over}</div>`;
    html += `<div class="bk-col" style="left:${G.colX}px;top:${G.colY}px">${head}${grid}</div>`;
  }
  if (b.lastAction && b.lastAction.skipped && b.lastAction.skipped.length && !b.finished) html += at(G.bcx, G.bcy + G.frame / 2 - 34, `<span class="bk-note">${esc(b.lastAction.skipped.map((c) => BK_NAMES[c]).join('・'))} は置ける場所がなくパス</span>`);
  else if (b.lastAction && b.lastAction.type === 'pass') html += at(G.bcx, G.bcy + G.frame / 2 - 34, `<span class="bk-note">${esc(A.name(b.lastAction.seat))} は置ける場所がなくパス</span>`);
  if (!NC) setTimeout(() => { if (document.querySelector('.nine-scene[data-game="blokus"]')) drawPlay(true); }, 350);
  nineSizeOverride = { w: G.W, h: G.H };
  stage(A, b, html, (d) => {
    if (Date.now() - bkDraggedAt < 300) return;
    if (d.bkpiece != null && myTurn) {
      const p = Number(d.bkpiece);
      if (p === selPiece && byPiece.get(p)) { rotate(); return; }
      A.sel = { kind: 'blokus', moves: A.view.moves, piece: p, ori: byPiece.get(p) ? Math.min(...byPiece.get(p).keys()) : 0 };
      A.redraw();
      return;
    }
    tapMove(A)(d);
  });
  nineSizeOverride = null;
  const boardEl = document.querySelector('.bk-board');
  // PC: 盤の上で右クリックすると、選んだピースの向きを変える
  if (boardEl && !mob) boardEl.addEventListener('contextmenu', (e) => { e.preventDefault(); rotate(); });
  // スマホ: 盤の中身だけをピンチで拡縮し、拡大中はドラッグで移動する(タップと区別するため、動いた場合はクリックを無効化)
  if (mob) {
    const sceneEl = document.querySelector('.nine-scene');
    if (boardEl && sceneEl) {
      boardEl.style.touchAction = 'none';
      const SW2 = +sceneEl.dataset.w || G.W, SH2 = +sceneEl.dataset.h || G.H;
      const O = { x: G.bcx, y: G.bcy }; // 盤の中心(場面座標)
      const half = G.frame / 2;
      const toScene = (cx, cy) => {
        const r = sceneEl.getBoundingClientRect();
        return { x: (cx - r.left) / r.width * SW2, y: (cy - r.top) / r.height * SH2 };
      };
      const apply = (z, tx, ty) => { boardEl.style.transform = `translate(${tx}px,${ty}px) scale(${z})`; };
      const clampT = (z, tx, ty) => {
        const lim = G.frame * (z - 1) / 2 + 60;
        return [clamp(tx, -lim, lim), clamp(ty, -lim, lim)];
      };
      const ptrs = new Map();
      let pan = null, pinch = null;
      boardEl.addEventListener('pointerdown', (e) => {
        try { boardEl.setPointerCapture(e.pointerId); } catch (err) { /* 対応環境のみ */ }
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (ptrs.size === 1) {
          pan = { sx: e.clientX, sy: e.clientY, ox: bkZoom.x, oy: bkZoom.y, moved: false };
          pinch = null;
        } else if (ptrs.size === 2) {
          const [p1, p2] = [...ptrs.values()];
          const mid = toScene((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
          const z0 = bkZoom.z;
          const lp = { x: half + (mid.x - O.x - bkZoom.x) / z0, y: half + (mid.y - O.y - bkZoom.y) / z0 };
          pinch = { d0: Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1, z0, lp };
          pan = null;
          bkDraggedAt = Date.now();
        }
      });
      boardEl.addEventListener('pointermove', (e) => {
        if (!ptrs.has(e.pointerId)) return;
        ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch && ptrs.size === 2) {
          const [p1, p2] = [...ptrs.values()];
          const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
          const z = clamp(pinch.z0 * d / pinch.d0, 1, 2.6);
          const mid = toScene((p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
          let tx = mid.x - O.x - z * (pinch.lp.x - half);
          let ty = mid.y - O.y - z * (pinch.lp.y - half);
          if (z <= 1.001) { tx = 0; ty = 0; }
          [tx, ty] = clampT(z, tx, ty);
          bkZoom = { z, x: tx, y: ty, handle: A.handle };
          apply(z, tx, ty);
          bkDraggedAt = Date.now();
        } else if (pan && bkZoom.z > 1) {
          const r = sceneEl.getBoundingClientRect();
          const dx = (e.clientX - pan.sx) / r.width * SW2;
          const dy = (e.clientY - pan.sy) / r.height * SH2;
          if (Math.abs(e.clientX - pan.sx) + Math.abs(e.clientY - pan.sy) > 7) pan.moved = true;
          if (pan.moved) {
            let tx = pan.ox + dx, ty = pan.oy + dy;
            [tx, ty] = clampT(bkZoom.z, tx, ty);
            bkZoom = { z: bkZoom.z, x: tx, y: ty, handle: A.handle };
            apply(bkZoom.z, tx, ty);
          }
        }
      });
      const endPtr = (e) => {
        const wasPinch = !!pinch;
        ptrs.delete(e.pointerId);
        if (pan && pan.moved) bkDraggedAt = Date.now();
        if (ptrs.size < 2) pinch = null;
        if (ptrs.size === 1) {
          const [p1] = [...ptrs.values()];
          pan = { sx: p1.x, sy: p1.y, ox: bkZoom.x, oy: bkZoom.y, moved: wasPinch };
        }
        if (ptrs.size === 0) pan = null;
      };
      boardEl.addEventListener('pointerup', endPtr);
      boardEl.addEventListener('pointercancel', endPtr);
    }
  }
  // 自分の置けるブロックがなくなったら、対局に1回だけカットインで知らせる
  if (NC && myTurn && A.canPlay && remaining.length > 0 && byPiece.size === 0 && !b.finished) {
    if (ninePrev && ninePrev.bkStuckCut !== A.handle) {
      ninePrev.bkStuckCut = A.handle;
      A.cut({ text: '置けるブロックがありません', sub: 'この手番はパスしてください', tone: 'red', font: 'mo', ms: 1900 });
    }
  }
  // ゲームパッド(キーの割り当て)用: 回転と反転(左右の鏡の向きへ切り替える)
  window.__bkPadRotate = canRotate ? rotate : null;
  if (NC && myTurn && selPiece != null && byPiece.get(selPiece)) {
    window.__bkPadFlip = () => {
      const oris = NC.orientationsFor(selPiece);
      const curShape = oris[selOri];
      if (!curShape) return;
      const norm = (sh) => { const mx = Math.min(...sh.map((c) => c[0])), my = Math.min(...sh.map((c) => c[1])); return sh.map(([x, y]) => (x - mx) + ',' + (y - my)).sort().join('|'); };
      const mir = norm(curShape.map(([x, y]) => [-x, y]));
      const target = [...byPiece.get(selPiece).keys()].find((o) => norm(oris[o]) === mir);
      if (target != null && target !== selOri) { A.sel = { kind: 'blokus', moves: A.view.moves, piece: selPiece, ori: target }; A.redraw(); }
    };
  } else window.__bkPadFlip = null;
  // 盤の下のボタンは置かない(向きは手元のピースをもう一度押す・盤の右クリックで、パスは置けない時だけ枠の上に出る)
  A.acts([]);
}
window.RENDER.blokus = renderBlokus;

// ================================================================ コリドール
const QD_COLORS = ['#D8402E', '#2E6BD8', '#2FA84F', '#E8A90C'];
function renderQuoridor(b, A) {
  prep(A);
  const me = b.me >= 0 ? b.me : 0;
  // 自分の開始辺が下に来るよう盤を回す(セル座標の変換)
  const rot = me;
  const tf = (x, y) => rot === 1 ? [8 - x, 8 - y] : rot === 2 ? [y, 8 - x] : rot === 3 ? [8 - y, x] : [x, y];
  const tfC = (x, y) => rot === 1 ? [9 - x, 9 - y] : rot === 2 ? [y, 9 - x] : rot === 3 ? [9 - y, x] : [x, y];
  strip(A, b, (i) => isMob() ? `壁 ${b.wallsLeft[i]}枚` : `壁 あと ${b.wallsLeft[i]} 枚`);
  A.round('');
  A.side(`<div class="kv"><span>手番</span><b>${esc(A.name(b.turn))}</b></div>`);
  const mob = mobV();
  const cell = mob ? 46 : 42, groove = mob ? 11 : 10;
  const step = cell + groove;
  const boardPx = 9 * cell + 8 * groove;
  const bx = mob ? 280 - boardPx / 2 : 450 - boardPx / 2, by = mob ? 420 - boardPx / 2 : 282 - boardPx / 2;
  const px = (dx) => bx + dx * step, py = (dy) => by + dy * step;
  let svg = `<defs><linearGradient id="qdframe" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#96682F"/><stop offset=".7" stop-color="#74491D"/><stop offset="1" stop-color="#654017"/></linearGradient></defs><rect x="${bx - 13}" y="${by - 13}" width="${boardPx + 26}" height="${boardPx + 26}" rx="16" fill="url(#qdframe)"/><rect x="${bx - 3}" y="${by - 3}" width="${boardPx + 6}" height="${boardPx + 6}" rx="6" fill="#9C6B32"/>`;
  // ゴール辺(角座標→ピクセル変換つき)
  const cPx = (c) => c * step - (c === 9 ? groove : 0);
  const goalEdges = [[[0, 0], [9, 0]], [[0, 9], [9, 9]], [[9, 0], [9, 9]], [[0, 0], [0, 9]]];
  goalEdges.forEach(([c1, c2], s) => {
    if (s >= b.n) return;
    const [ax, ay] = tfC(c1[0], c1[1]), [cx2, cy2] = tfC(c2[0], c2[1]);
    const horiz = ay === cy2;
    const off = horiz ? [0, ay === 0 ? -5 : 5] : [ax === 0 ? -5 : 5, 0];
    svg += `<line x1="${bx + cPx(ax) + off[0]}" y1="${by + cPx(ay) + off[1]}" x2="${bx + cPx(cx2) + off[0]}" y2="${by + cPx(cy2) + off[1]}" stroke="${QD_COLORS[s]}" stroke-width="7" stroke-linecap="round"/>`;
  });
  // マス
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) {
    const [dx, dy] = tf(x, y);
    svg += `<rect x="${px(dx)}" y="${py(dy)}" width="${cell}" height="${cell}" rx="7" fill="${(dx + dy) % 2 ? '#E0BA74' : '#ECCF97'}"/>`;
  }
  // 壁
  const wallRect = (x, y, vertical, cls, extra = '') => {
    // 壁は角座標の線分として変換する
    const c1 = vertical ? [x + 1, y] : [x, y + 1];
    const c2 = vertical ? [x + 1, y + 2] : [x + 2, y + 1];
    const [ax, ay] = tfC(c1[0], c1[1]), [bx2, by2] = tfC(c2[0], c2[1]);
    const horiz = ay === by2;
    const len = 2 * cell + groove;
    return `<rect x="${horiz ? bx + Math.min(ax, bx2) * step : bx + ax * step - groove / 2 - 1}" y="${horiz ? by + ay * step - groove / 2 - 1 : by + Math.min(ay, by2) * step}" width="${horiz ? len : groove + 2}" height="${horiz ? groove + 2 : len}" rx="5" class="${cls}" ${extra}/>`;
  };
  for (const w of b.hWalls) svg += wallRect(w.x, w.y, false, 'qd-wall');
  for (const w of b.vWalls) svg += wallRect(w.x, w.y, true, 'qd-wall');
  if (b.lastAction && b.lastAction.type === 'wall') {
    svg += wallRect(b.lastAction.x, b.lastAction.y, b.lastAction.vertical, 'qd-wall last');
  }
  // 壁の置き場(当たり判定): 溝の交点に目印を出し、広めの判定で押せるようにする
  let hitSvg = '';
  if (A.canPlay && b.turn === b.me && b.wallsLeft[b.me] > 0) {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const [dx, dy] = tf(x, y);
      hitSvg += `<circle cx="${px(dx) + cell + groove / 2}" cy="${py(dy) + cell + groove / 2}" r="3" class="qd-hitdot"/>`;
      hitSvg += `<rect x="${px(dx) + cell - 9}" y="${py(dy) + cell - 9}" width="${groove + 18}" height="${groove + 18}" fill="transparent" data-qdhit="${x},${y}" class="qd-hit"/>`;
    }
  }
  // ゴースト壁
  const selOk = A.sel && A.sel.kind === 'quoridor' && A.sel.moves === A.view.moves;
  const ghost = selOk ? A.sel.wall : null;
  const pawnSel = selOk && !!A.sel.pawn;
  let ghostSvg = '';
  if (ghost) {
    const mv = 100 + (ghost.y * 8 + ghost.x) * 2 + (ghost.vertical ? 1 : 0);
    ghostSvg = wallRect(ghost.x, ghost.y, ghost.vertical, `qd-ghost${A.legal.has(mv) ? '' : ' ng'}`, `data-qdhit="${ghost.x},${ghost.y}"`);
  }
  // 移動候補(自分のコマを選んだ時だけ出す。当たり判定はマス全体)
  let destSvg = '';
  if (A.canPlay && b.turn === b.me && pawnSel) {
    for (const m of A.legal) {
      if (m >= 100) continue;
      const [dx, dy] = tf(m % 9, Math.floor(m / 9));
      const isJump = Math.abs(dx - tf(b.pawns[b.me].x, b.pawns[b.me].y)[0]) + Math.abs(dy - tf(b.pawns[b.me].x, b.pawns[b.me].y)[1]) > 1;
      destSvg += `<rect x="${px(dx)}" y="${py(dy)}" width="${cell}" height="${cell}" fill="transparent" data-m="${m}" class="qd-desthit"/>`;
      destSvg += isJump
        ? `<circle cx="${px(dx) + cell / 2}" cy="${py(dy) + cell / 2}" r="${cell * .30}" fill="none" stroke="#7A4A12" stroke-width="3.4" class="qd-dest"/>`
        : `<circle cx="${px(dx) + cell / 2}" cy="${py(dy) + cell / 2}" r="${cell * .17}" fill="#7A4A12" fill-opacity=".55" class="qd-dest"/>`;
    }
  }
  // 相手の手番: CPUカーソルが「コマ→行き先」を指せるよう、合法手の行き先に透明な目印を置く
  let aimSvg = '';
  if (!A.view.outcome && b.turn !== b.me && A.view.legal) {
    for (const m of A.view.legal) {
      if (m < 100) {
        const [dx, dy] = tf(m % 9, Math.floor(m / 9));
        aimSvg += `<circle cx="${px(dx) + cell / 2}" cy="${py(dy) + cell / 2}" r="${cell * .3}" class="qd-aim" data-m="${m}"/>`;
      } else {
        const wv = m - 100, vi = wv % 2, wi = (wv - vi) / 2;
        aimSvg += wallRect(wi % 8, Math.floor(wi / 8), vi === 1, 'qd-aim', `data-m="${m}"`);
      }
    }
  }
  // コマ(移動アニメーションは前回の盤面状態から計算する)
  let pawnsHtml = '';
  b.pawns.forEach((p, s) => {
    const [dx, dy] = tf(p.x, p.y);
    const mine = s === b.me && A.canPlay && b.turn === b.me;
    pawnsHtml += at(px(dx) + cell / 2, py(dy) + cell / 2, `<span class="qd-pawn${mine ? ' me' : ''}${pawnSel && s === b.me ? ' sel' : ''}" data-qpawn="${s}" style="--pc:${QD_COLORS[s]};--ps:${cell * .78}px"></span>`);
  });
  // 壁の残数帯(上=相手、下=自分)
  const stock = (seat, horizontal) => {
    const bars = Array.from({ length: b.wallsLeft[seat] }, () => `<span class="qd-stock-bar${horizontal ? '' : ' v'}"></span>`).join('');
    return `<div class="qd-stock"><span class="qd-stock-dot" style="background:${QD_COLORS[seat]}"></span>${bars}</div>`;
  };
  let html = `<div class="nine-table qd-table"></div>`;
  const SW = mob ? 560 : 900, SH = mob ? 880 : 560;
  html += at(SW / 2, SH / 2, `<svg class="qd-svg" viewBox="0 0 ${SW} ${SH}" width="${SW}" height="${SH}">${svg}${hitSvg}${ghostSvg}${destSvg}${aimSvg}</svg>`);
  html += pawnsHtml;
  html += at(mob ? 280 : 450, (mob ? 420 : 282) - boardPx / 2 - 24, stock((me + 1) % b.n, true));
  html += at(mob ? 280 : 450, (mob ? 420 : 282) + boardPx / 2 + 24, stock(me, true));
  if (b.n >= 3) html += at((mob ? 280 : 450) - boardPx / 2 - 30, mob ? 420 : 282, `<div class="qd-vstock">${stock((me + 2) % b.n, false)}</div>`);
  if (b.n >= 4) html += at((mob ? 280 : 450) + boardPx / 2 + 30, mob ? 420 : 282, `<div class="qd-vstock">${stock((me + 3) % b.n, false)}</div>`);
  stage(A, b, html, (d) => {
    // 自分のコマをタップ: 黄色い枠で選んでから、行き先をタップして動かす
    if (d.qpawn != null && +d.qpawn === b.me && A.canPlay && b.turn === b.me) {
      A.sel = pawnSel ? null : { kind: 'quoridor', moves: A.view.moves, pawn: true };
      A.sfx('TILE', 0, { volume: .35 });
      A.redraw();
      return;
    }
    if (d.qdhit && A.canPlay) {
      const [x, y] = d.qdhit.split(',').map(Number);
      const cur = selOk && A.sel.wall;
      // 同じ交点をもう一度タップしたら向きを変える
      const vertical = cur && cur.x === x && cur.y === y ? !cur.vertical : false;
      A.sel = { kind: 'quoridor', moves: A.view.moves, wall: { x, y, vertical } };
      A.sfx('TILE', 0, { volume: .4 });
      A.redraw();
      return;
    }
    // コマ選択中に何もない所をタップしたら選択を外す
    if (d.m == null && pawnSel) { A.sel = null; A.redraw(); return; }
    tapMove(A)(d);
  }, (wrap, prev) => {
    // コマの移動は、前回の盤面での位置から滑らかに動かす(自分の手もCPUの手も同じ)
    if (!prev.board || !prev.board.pawns) return;
    b.pawns.forEach((p, s) => {
      const q0 = prev.board.pawns[s];
      if (!q0 || (q0.x === p.x && q0.y === p.y)) return;
      const el = wrap.querySelector(`[data-qpawn="${s}"]`);
      if (!el) return;
      const [ax, ay] = tf(q0.x, q0.y), [cx3, cy3] = tf(p.x, p.y);
      const dx = (ax - cx3) * step, dy = (ay - cy3) * step;
      if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
      el.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 380 * (A.speed || 1), easing: 'cubic-bezier(.2,.9,.3,1)' });
      A.land(150); A.anim(400);
    });
  });
  // ボタンは消さずに常時表示し、使えない時はグレーアウトする
  const acts = [];
  const qMyTurn = A.canPlay && b.turn === b.me;
  const mv = ghost ? 100 + (ghost.y * 8 + ghost.x) * 2 + (ghost.vertical ? 1 : 0) : -1;
  acts.push({ label: '向きを変える', fn: () => { if (!ghost) return; A.sel = { kind: 'quoridor', moves: A.view.moves, wall: { x: ghost.x, y: ghost.y, vertical: !ghost.vertical } }; A.redraw(); }, enabled: qMyTurn && !!ghost });
  acts.push({ label: '壁を置く', move: mv, cls: 'gold', enabled: qMyTurn && !!ghost && A.legal.has(mv) });
  A.acts(acts);
}
window.RENDER.quoridor = renderQuoridor;

// ================================================================ バトルシップ
const BS_NAMES = ['戦艦', '巡洋艦', '駆逐艦', '駆逐艦', '潜水艦'];
const BS_FLEET = [5, 4, 3, 3, 2];
function bsCellsLocal(shipIdx, dir, x, y) {
  const len = BS_FLEET[shipIdx], cells = [];
  for (let i = 0; i < len; i++) {
    const cx = dir === 0 ? x + i : x, cy = dir === 0 ? y : y + i;
    if (cx < 0 || cx > 9 || cy < 0 || cy > 9) return [];
    cells.push(cy * 10 + cx);
  }
  return cells;
}
// ---- 艦の絵(真上から見た模型。2026-12-22 作り直し)。画像は assets/board/ship-<番号>(v = 縦向き).webp。
// 形・材質は tools/board_art/items.mjs、船体の形(bsHullPath)は画像と同じ式。ローカル座標: x=0..len*cell(艦尾→艦首), y=0..cell
const BS_BEAM = [.33, .30, .265, .265, .18], BS_INK = '#34485A', BS_RED = '#B23A2E';
const bsHullPath = (len, idx, c) => {
  const f = (x, y) => `${+(x * c).toFixed(2)} ${+((.5 + y) * c).toFixed(2)}`, b = BS_BEAM[idx], L = len;
  if (idx === 4) return `M${f(.08, 0)}C${f(.1, -b * .9)} ${f(L * .3, -b)} ${f(L / 2, -b)}S${f(L - .1, -b * .8)} ${f(L - .05, 0)}C${f(L - .1, b * .8)} ${f(L * .7, b)} ${f(L / 2, b)}S${f(.1, b * .9)} ${f(.08, 0)}Z`;
  return `M${f(.06, 0)}Q${f(.06, -b * .8)} ${f(.3, -b * .93)}L${f(L * .35, -b)} ${f(L - 1.25, -b * .98)}Q${f(L - .46, -b * .84)} ${f(L - .05, 0)}Q${f(L - .46, b * .84)} ${f(L - 1.25, b * .98)}L${f(L * .35, b)} ${f(.3, b * .93)}Q${f(.06, b * .8)} ${f(.06, 0)}Z`;
};
const bsShipImg = (len, idx, c, v, attr = '') => `<image href="assets/board/ship-${idx}${v ? 'v' : ''}.webp" x="${-.12 * c}" y="${-.12 * c}" width="${((v ? 1 : len) + .42) * c}" height="${((v ? len : 1) + .42) * c}" ${attr}/>`;
// 盤の向きで描く(影の向きを変えないため、縦の艦は縦の画像を使う)。tint = 船体に重ねる色
const bsShipAt = (len, idx, c, horiz, tint = '', attr = '') => bsShipImg(len, idx, c, !horiz, attr) + (tint ? `<path d="${bsHullPath(len, idx, c)}" fill="${tint}"${horiz ? '' : ` transform="translate(${c} 0) rotate(90)"`}/>` : '');
// 印: 外れ=白いピン、命中=赤いピン
const bsMark = (st, cx, cy, c) => BOARDART.top(st === 'miss' ? 'pin-w' : 'pin-r', cx, cy, c * .4);
// 沈んだ艦: 海の色の下に沈んだ姿を、海図の「沈没船」の印(点線の囲み)で囲む(演出の最後と同じ姿)
function bsWreck(len, idx, c, horiz) {
  const w = horiz ? len * c : c, h = horiz ? c : len * c, m = c * .07;
  return bsShipAt(len, idx, c, horiz, '#3E5E6E', 'opacity=".9"').replace('<path ', '<path opacity=".66" ') +
    `<rect x="${m}" y="${m}" width="${w - 2 * m}" height="${h - 2 * m}" rx="${c * .43}" fill="none" stroke="${BS_RED}" stroke-width="${Math.max(1.4, c * .06)}" stroke-linecap="round" stroke-dasharray="${c * .001} ${c * .16}"/>`;
}
const bsShipGeom = (cells) => {
  const xs = cells.map((k) => k % 10), ys = cells.map((k) => Math.floor(k / 10));
  return { horiz: ys[0] === ys[ys.length - 1], x0: Math.min(...xs), y0: Math.min(...ys), len: cells.length };
};
// 盤(10×10)。o: { id, x, y, cell, labels, ships:[{index,cells,sunk}], board(状態の配列), target, ghost, tap, hide:Set(描かないマス), hideShip, sea(海の絵の番号) }
function bsBoardSvg(o) {
  const c = o.cell, X = (k) => (k % 10) * c, Y = (k) => Math.floor(k / 10) * c, S = c * 10;
  const lp = o.labels ? Math.round(c * 0.6) : 0;
  let s = `<svg class="bs-svg" style="position:absolute;left:${o.x - lp}px;top:${o.y - lp}px;overflow:visible" width="${S + lp}" height="${S + lp}" viewBox="${-lp} ${-lp} ${S + lp} ${S + lp}">`;
  s += `<rect width="${S}" height="${S}" fill="#A9C2C9"/><image href="assets/battleship/sea-${o.sea || 1}.webp" width="${S}" height="${S}" preserveAspectRatio="none"/>`;
  if (o.labels) {
    const fs = Math.round(c * 0.42);
    for (let i = 0; i < 10; i++) {
      s += `<text class="bs-coord" x="${i * c + c / 2}" y="${-lp * 0.36}" text-anchor="middle" font-size="${fs}">${'ABCDEFGHIJ'[i]}</text>`;
      s += `<text class="bs-coord" x="${-lp * 0.5}" y="${i * c + c * 0.66}" text-anchor="middle" font-size="${fs}">${i + 1}</text>`;
    }
  }
  let gl = '';
  for (let i = 1; i < 10; i++) gl += `M${i * c} 0V${S}M0 ${i * c}H${S}`;
  s += `<path d="${gl}" stroke="${BS_INK}" stroke-opacity=".34" stroke-width="1"/><rect x="-.75" y="-.75" width="${S + 1.5}" height="${S + 1.5}" fill="none" stroke="${BS_INK}" stroke-width="1.5"/>`;
  if (o.target != null && o.target >= 0) s += `<path d="M0 ${Y(o.target)}h${S}v${c}H0zM${X(o.target)} 0h${c}v${S}h${-c}z" fill="#F4EBD3" opacity=".34"/>`;
  const sunkCells = new Set(), hide = new Set(o.hide || []);
  for (const sh of o.ships || []) {
    if (!sh.cells || !sh.cells.length) continue;
    if (sh.index === o.hideShip) { sh.cells.forEach((k) => hide.add(k)); continue; }
    const g = bsShipGeom(sh.cells);
    const idx = (typeof sh.index === 'number') ? sh.index : Math.max(0, BS_FLEET.indexOf(g.len));
    if (sh.sunk) sh.cells.forEach((k) => sunkCells.add(k));
    s += `<g ${sh.revealed && !sh.sunk ? 'opacity=".6" ' : ''}transform="translate(${g.x0 * c} ${g.y0 * c})">${sh.sunk ? bsWreck(g.len, idx, c, g.horiz) : bsShipAt(g.len, idx, c, g.horiz)}</g>`;
  }
  for (let k = 0; k < 100; k++) {
    const st = o.board ? o.board[k] : 'unknown';
    if ((st !== 'miss' && st !== 'hit') || hide.has(k) || sunkCells.has(k)) continue;
    s += bsMark(st, X(k) + c / 2, Y(k) + c / 2, c);
  }
  if (o.ghost) {
    const col = o.ghost.ok ? '#2F6B4F' : BS_RED;
    const g = bsShipGeom(o.ghost.cells.length ? o.ghost.cells : [o.ghost.anchor]);
    const len = BS_FLEET[o.ghost.ship], horiz = o.ghost.dir === 0;
    const w = horiz ? len * c : c, h = horiz ? c : len * c;
    s += `<g class="bs-ghostg"><rect x="${g.x0 * c + 1.5}" y="${g.y0 * c + 1.5}" width="${w - 3}" height="${h - 3}" fill="${col}" fill-opacity=".14" stroke="${col}" stroke-width="2" stroke-dasharray="6 4"/>`;
    s += `<g opacity=".8" transform="translate(${g.x0 * c} ${g.y0 * c})">${bsShipAt(len, o.ghost.ship, c, horiz, o.ghost.ok ? '' : '#B23A2E77')}</g></g>`;
  }
  if (o.target != null && o.target >= 0) { // 照準: 赤鉛筆の丸と十字
    const x = X(o.target) + c / 2, y = Y(o.target) + c / 2, r = c * .36, q = c * .62, i = c * .16;
    s += `<g class="bs-aim" fill="none" stroke="${BS_RED}" stroke-width="${Math.max(2, c * .065)}" stroke-linecap="round"><circle cx="${x}" cy="${y}" r="${r}"/><path d="M${x - q} ${y}H${x - i}M${x + i} ${y}H${x + q}M${x} ${y - q}V${y - i}M${x} ${y + i}V${y + q}"/></g>`;
  }
  if (o.tap) {
    for (let k = 0; k < 100; k++) {
      if (o.tap === 'unknown' && o.board && o.board[k] !== 'unknown') continue;
      s += `<rect x="${X(k)}" y="${Y(k)}" width="${c}" height="${c}" fill="transparent" data-bscell="${k}" class="bs-cell"/>`;
    }
  }
  return s + '</svg>';
}
// 艦隊の小さな絵(状態を形で見せる): unknown=輪郭だけ / ok / dmg(被弾したマスに赤いピン) / sunk(海の色に沈み、赤鉛筆で消した線)
function bsShipIcon(i, c, state, hits = [], cls = '') {
  const len = BS_FLEET[i], w = len * c;
  let s = `<svg class="bs-shipicon ${cls}" width="${w}" height="${c}" viewBox="0 0 ${w} ${c}" style="overflow:visible">`;
  if (state === 'unknown') s += `<path d="${bsHullPath(len, i, c)}" fill="none" stroke="${BS_INK}" stroke-width="1.3"/>`;
  else {
    s += state === 'sunk' ? `<g opacity=".55">${bsShipAt(len, i, c, true, '#3E5E6E99')}</g>` : bsShipAt(len, i, c, true);
    for (const h of hits) s += bsMark('hit', h * c + c / 2, c / 2, c * 1.25);
    if (state === 'sunk') s += `<path d="M${c * 0.1} ${c * .78}C${w * .3} ${c * .5} ${w * .6} ${c * .62} ${w - c * 0.1} ${c * .2}" fill="none" stroke="${BS_RED}" stroke-width="2.4" stroke-linecap="round"/>`;
  }
  return s + '</svg>';
}
const bsMouse = (btn) => `<svg width="16" height="22" viewBox="0 0 16 22"><rect x="1" y="1" width="14" height="20" rx="7" fill="none" stroke="#34485A" stroke-width="1.5"/><path d="M8 1V9" stroke="#34485A" stroke-width="1.5"/>${btn === 'L' ? '<path d="M1.8 8 V7 A6.2 6.2 0 0 1 7.3 1.8 V9 H1.8Z" fill="#B23A2E"/>' : '<path d="M14.2 8 V7 A6.2 6.2 0 0 0 8.7 1.8 V9 H14.2Z" fill="#B23A2E"/>'}</svg>`;

// ================================================================ バトルシップの演出(手描き風のコマ送り)
// 手描きエフェクトの定石に合わせる: 単純な形+平らな 2〜3 色、1 秒 12 コマのコマ送り、水は「上と外へ」、
// 消える時は薄くせず小さな塊に割れて消える、着水した所に平らな泡が残る。(見本: docs/mockups/battleship-v2/)
// 演出はすべて「1 マス 38px」で描き、盤のマスの大きさに合わせて入れ物ごと縮める。
const BS_FPS = 12, BS_FR = 1000 / BS_FPS, BSC = 38;
const BW1 = '#ffffff', BW2 = '#d6effc', BW3 = '#86c3e6', BWL = '#1d5f8a';
const BF1 = '#fff6d8', BF2 = '#ffd23f', BF3 = '#ff8a1e', BF4 = '#d9431a', BSM1 = '#4a4440', BSM2 = '#6e6762', BSM3 = '#8f8882';
const bsRng = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
function bsBlob(cx, cy, rx, ry, jag, n, rnd) {
  const pts = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, k = 1 - jag / 2 + rnd() * jag; pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
  let d = '';
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], r = pts[(i + 1) % n], s2 = pts[(i + 2) % n];
    if (i === 0) d += `M${((p[0] + q[0]) / 2).toFixed(1)} ${((p[1] + q[1]) / 2).toFixed(1)}`;
    d += ` Q${r[0].toFixed(1)} ${r[1].toFixed(1)} ${((r[0] + s2[0]) / 2).toFixed(1)} ${((r[1] + s2[1]) / 2).toFixed(1)}`;
  }
  return d + 'Z';
}
function bsDrop(x, y, r, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  const tip = [x + c * r * 1.6, y + s * r * 1.6], l = [x - s * r, y + c * r], rr = [x + s * r, y - c * r], back = [x - c * r, y - s * r];
  return `<path d="M${tip[0].toFixed(1)} ${tip[1].toFixed(1)} Q${rr[0].toFixed(1)} ${rr[1].toFixed(1)} ${back[0].toFixed(1)} ${back[1].toFixed(1)} Q${l[0].toFixed(1)} ${l[1].toFixed(1)} ${tip[0].toFixed(1)} ${tip[1].toFixed(1)}Z" fill="${BW1}" stroke="${BWL}" stroke-width=".9" stroke-opacity=".55"/>`;
}
// 演出の入れ物(場面の座標 x,y を原点に、1 マス 38px の大きさで描けるよう縮める)
function bsFxBox(layer, x, y, c) {
  const d = document.createElement('div');
  d.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:0;height:0;transform:scale(${c / BSC});pointer-events:none`;
  layer.appendChild(d);
  return d;
}
function bsEl(parent, style, html = '') { const d = document.createElement('div'); d.style.cssText = 'position:absolute;opacity:0;' + style; d.innerHTML = html; parent.appendChild(d); return d; }
// コマ送り: frames(SVG の中身)を delay から 1 コマずつ出す(原点 0,0)
function bsFlip(box, frames, delay = 0, hold = 1, size = 300) {
  const n = frames.length, D = n * hold * BS_FR;
  frames.forEach((f, i) => {
    const d = bsEl(box, `left:${-size / 2}px;top:${-size / 2}px;width:${size}px;height:${size}px`, `<svg width="${size}" height="${size}" viewBox="${-size / 2} ${-size / 2} ${size} ${size}" style="overflow:visible;display:block">${f}</svg>`);
    const a = i / n, b = (i + 1) / n;
    const ks = a > 0 ? [{ opacity: 0, offset: 0, easing: 'step-end' }, { opacity: 1, offset: a, easing: 'step-end' }] : [{ opacity: 1, offset: 0, easing: 'step-end' }];
    ks.push({ opacity: 0, offset: b, easing: 'step-end' });
    if (b < 1) ks.push({ opacity: 0, offset: 1 });
    d.animate(ks, { duration: D, delay, fill: 'forwards' });
  });
  return D;
}
function bsStepMove(d, pts, delay) {
  const n = pts.length;
  d.animate(pts.map((p, i) => ({ transform: `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)${p.r != null ? ` rotate(${p.r}deg)` : ''}`, offset: i / (n - 1), easing: 'step-end' })), { duration: (n - 1) * BS_FR, delay, fill: 'forwards' });
  d.animate([{ opacity: 0, offset: 0, easing: 'step-end' }, { opacity: 1, offset: .001, easing: 'step-end' }, { opacity: 1, offset: .999 }, { opacity: 0, offset: 1 }], { duration: (n - 1) * BS_FR, delay, fill: 'forwards' });
}
// 砲弾が落ちてくる影(3 コマ)
function bsIncoming(box) {
  return bsFlip(box, [26, 17, 10].map((r) => `<ellipse cx="0" cy="0" rx="${r}" ry="${r * .8}" fill="#04131f" opacity="${(.25 + (26 - r) / 40).toFixed(2)}"/>`), 0, 1, 80);
}
// ---- 水柱(外れ): ひとかたまりの白い水が、根元は細く上へ広がりながら伸び、てっぺんがちぎれて外へ、
//      両肩が垂れて崩れ、平らな泡が割れて小さくなり、波紋が外へ。最後に白いピン。
function bsColumnFrames(seed) {
  const fr = [], r = bsRng(seed);
  let clipN = 0;
  const LUMPS = Array.from({ length: 7 }, (_, i) => ({ h: .55 + r() * .6 + (i === 3 ? .5 : i === 2 || i === 4 ? .25 : 0), w: .8 + r() * .5 }));
  const outline = (H, Wb, Wt, lump, droop) => {
    const tw = Wt / 2, bw = Wb / 2;
    const shL = [-tw - droop * 10, -H * .78 + droop * 22], shR = [tw + droop * 10, -H * .78 + droop * 22];
    let d = `M${-bw} 3 C${-bw - 2} ${-H * .3} ${-tw * .7} ${-H * .55} ${shL[0].toFixed(1)} ${shL[1].toFixed(1)}`;
    const sum = LUMPS.reduce((s, l) => s + l.w, 0);
    let x = shL[0], y = shL[1];
    LUMPS.forEach((l, i) => {
      const w = (shR[0] - shL[0]) * l.w / sum, t = (i + 1) / LUMPS.length;
      const nx = x + w, ny = shL[1] + (shR[1] - shL[1]) * t - Math.sin(t * Math.PI) * H * .22, hh = w * .55 * l.h * lump + 2;
      d += ` C${(x - w * .05).toFixed(1)} ${(y - hh).toFixed(1)} ${(nx + w * .05).toFixed(1)} ${(ny - hh).toFixed(1)} ${nx.toFixed(1)} ${ny.toFixed(1)}`;
      x = nx; y = ny;
    });
    return d + ` C${(tw * .7).toFixed(1)} ${(-H * .55).toFixed(1)} ${(bw + 2).toFixed(1)} ${(-H * .3).toFixed(1)} ${bw} 3Z`;
  };
  const mass = (H, Wb, Wt, lump, droop) => {
    const d = outline(H, Wb, Wt, lump, droop), hi = outline(H * .9, Wb * .6, Wt * .78, lump * .9, droop);
    let s = `<path d="${d}" fill="${BW2}" stroke="${BWL}" stroke-width="1.2" stroke-linejoin="round"/><g transform="translate(${-Wt * .07} ${-H * .06})"><path d="${hi}" fill="${BW1}"/></g>`;
    const cid = `bswc${seed}_${clipN++}`;
    s += `<clipPath id="${cid}"><path d="${d}"/></clipPath><g clip-path="url(#${cid})">`;
    for (let i = 0; i < 3; i++) {
      const side = i === 1 ? .2 : i === 0 ? -1 : 1;
      const sx = side * Wb * (.1 + r() * .18), sy = -H * (.08 + r() * .25), ex = side * Wt * (.2 + r() * .2), ey = -H * (.55 + r() * .25);
      s += `<path d="M${sx.toFixed(1)} ${sy.toFixed(1)} Q${(sx + (ex - sx) * .2).toFixed(1)} ${((sy + ey) / 2).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="${BW3}" stroke-width="${(1.4 + r() * 1.2).toFixed(1)}" stroke-linecap="round" opacity=".7"/>`;
    }
    return s + '</g>';
  };
  const chunks = (H, Wt, spread, fall, n = 6) => { let s = ''; for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), x = side * (Wt * .3 + k * spread * .45 + r() * 6), y = -H - 4 + k * 8 + fall * (.5 + k * .4), rr = 5.5 - k * 1.2 + r(); s += `<path d="${bsBlob(x, y, rr, rr * .9, .3, 8, r)}" fill="${BW1}" stroke="${BWL}" stroke-width=".9" stroke-opacity=".6"/>`; } return s; };
  const foam = (rx, ry, jag, k = 1) => `<path d="${bsBlob(0, 0, rx, ry, jag, 14, r)}" fill="${BW1}" stroke="${BWL}" stroke-width="1" stroke-opacity=".45" opacity="${k}"/><path d="${bsBlob(0, 1, rx * .55, ry * .5, jag, 10, r)}" fill="${BW2}"/>`;
  const ring = (rad, w, o) => `<ellipse cx="0" cy="0" rx="${rad}" ry="${rad * .92}" fill="none" stroke="${BW1}" stroke-width="${w}" opacity="${o}"/>`;
  const bits = (n, R, size) => { let s = ''; for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, d = R * (.5 + r() * .5); s += `<path d="${bsBlob(Math.cos(a) * d, Math.sin(a) * d * .8, size * (.6 + r() * .6), size * (.5 + r() * .5), .5, 7, r)}" fill="${BW1}" stroke="${BWL}" stroke-width=".8" stroke-opacity=".4"/>`; } return s; };
  fr.push(`<ellipse cx="0" cy="0" rx="15" ry="11" fill="#0a2b45" opacity=".5"/>` + (() => { let s = ''; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + r() * .3; s += `<circle cx="${(Math.cos(a) * 9).toFixed(1)}" cy="${(Math.sin(a) * 7).toFixed(1)}" r="${(2 + r() * 1.5).toFixed(1)}" fill="${BW1}" stroke="${BWL}" stroke-width=".8"/>`; } return s; })());
  fr.push(foam(19, 9, .4) + mass(34, 22, 30, .8, 0));
  fr.push(foam(22, 10, .4) + mass(74, 24, 46, 1, 0));
  fr.push(foam(25, 11, .4) + mass(100, 26, 58, 1.1, 0));
  fr.push(foam(27, 12, .4) + mass(110, 28, 64, 1.1, .1) + chunks(110, 64, 18, 0, 4));
  fr.push(foam(30, 13, .4) + mass(94, 32, 66, .9, .5) + chunks(98, 66, 24, 10));
  fr.push(foam(33, 14, .45) + mass(64, 38, 64, .8, .9) + chunks(70, 62, 30, 24));
  fr.push(foam(36, 15, .5) + mass(32, 46, 56, .6, 1) + chunks(40, 54, 34, 30, 4));
  fr.push(foam(35, 15, .55) + `<path d="${bsBlob(0, -5, 20, 9, .5, 10, r)}" fill="${BW1}" stroke="${BWL}" stroke-width="1" stroke-opacity=".5"/>` + ring(30, 2.2, .8));
  fr.push(foam(30, 14, .6, .95) + bits(5, 32, 5) + ring(36, 2, .7));
  fr.push(bits(9, 28, 5.5) + `<path d="${bsBlob(0, 0, 14, 8, .7, 9, r)}" fill="${BW1}" opacity=".9"/>` + ring(42, 1.6, .55));
  fr.push(bits(7, 31, 3.5) + ring(47, 1.2, .4));
  fr.push(bits(4, 34, 2.5) + ring(51, 1, .25));
  return fr;
}
function bsWater(box, seed, delay, pegId) {
  const T = bsFlip(box, bsColumnFrames(seed), delay, 1, 320);
  const r = bsRng(seed * 31 + 7);
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    const vx = side * (40 + r() * 60), vy = -(10 + r() * 45), g = 950, t0 = 5 + Math.floor(r() * 2);
    const sx = side * (6 + r() * 26), sy = -60 - r() * 40, sz = 1.6 + r() * 2;
    const n = 5 + Math.floor(r() * 2), pts = [];
    for (let f = 0; f <= n; f++) { const t = f / BS_FPS; pts.push({ x: sx + vx * t, y: Math.min(sy + vy * t + g * t * t / 2, 6 + r() * 4) }); }
    const d = bsEl(box, 'left:0;top:0;width:0;height:0;opacity:1', `<svg width="1" height="1" style="overflow:visible;position:absolute">${bsDrop(0, 0, sz, Math.atan2(vy, vx) + Math.PI)}</svg>`);
    d.style.opacity = '0';
    bsStepMove(d, pts, delay + t0 * BS_FR);
  }
  const peg = bsEl(box, 'left:-19px;top:-19px;width:38px;height:38px', `<svg width="38" height="38" viewBox="0 0 38 38" style="overflow:visible">${bsMark('miss', 19, 19, 38)}</svg>`);
  peg.animate([{ opacity: 0, offset: 0, easing: 'step-end' }, { opacity: 1, offset: 1 }], { duration: 10, delay: delay + T - 3 * BS_FR, fill: 'forwards' });
  return delay + T;
}
// ---- 爆発(平らな色のコマ送り): 閃光 → 火の玉 → 黒い煙 → 灰色に薄れて割れる。破片が飛ぶ
function bsBoomFrames(seed, s = 1) {
  const r = bsRng(seed), fr = [];
  const ball = (R, cols, jag, dy = 0) => cols.map((c, i) => `<path d="${bsBlob((r() - .5) * 3 * s, dy - i * 1.5 * s, R * (1 - i * .27) * s, R * (1 - i * .27) * .92 * s, jag, 11, r)}" fill="${c}"/>`).join('');
  const spikes = (R, n) => { let d = ''; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + r() * .3, L = R * (1.4 + r() * .7); d += `<path d="M${Math.cos(a - .18) * R * .6 * s} ${Math.sin(a - .18) * R * .6 * s} L${Math.cos(a) * L * s} ${Math.sin(a) * L * s} L${Math.cos(a + .18) * R * .6 * s} ${Math.sin(a + .18) * R * .6 * s}Z" fill="${BF2}"/>`; } return d; };
  const smoke = (n, R, cols, dy, spread) => { let d = ''; for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, rr = spread * (.3 + r() * .7); d += `<path d="${bsBlob(Math.cos(a) * rr * s, (Math.sin(a) * rr * .7 + dy) * s, R * (.6 + r() * .5) * s, R * (.55 + r() * .45) * s, .4, 9, r)}" fill="${cols[i % cols.length]}" stroke="#2a2420" stroke-width="1" stroke-opacity=".35"/>`; } return d; };
  fr.push(spikes(10, 8) + `<circle r="${11 * s}" fill="${BF1}"/>`);
  fr.push(ball(19, [BF4, BF3, BF2, BF1], .35));
  fr.push(ball(24, [BF4, BF3, BF2, BF1], .45, -2));
  fr.push(smoke(4, 11, [BSM1], -6, 14) + ball(22, [BF4, BF3, BF2], .55, -4));
  fr.push(smoke(6, 12, [BSM1, BSM2], -10, 16) + ball(14, [BF3, BF2], .6, -6));
  fr.push(smoke(6, 13, [BSM2, BSM1], -15, 19) + ball(7, [BF3, BF2], .6, -8));
  fr.push(smoke(5, 12, [BSM2, BSM3], -20, 22));
  fr.push(smoke(5, 9, [BSM3, BSM2], -25, 25));
  fr.push(smoke(4, 6, [BSM3], -30, 27));
  fr.push(smoke(3, 3.5, [BSM3], -34, 29));
  return fr;
}
function bsBoom(box, x, y, delay, seed, s = 1) {
  const sub = document.createElement('div');
  sub.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:0;height:0`;
  box.appendChild(sub);
  const D = bsFlip(sub, bsBoomFrames(seed, s), delay, 1, 200);
  const r = bsRng(seed + 5);
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2, v = 60 + r() * 60, pts = [];
    for (let f = 0; f <= 5; f++) { const t = f / BS_FPS; pts.push({ x: Math.cos(a) * v * t, y: Math.sin(a) * v * t + 120 * t * t, r: Math.round(a * 57 + f * 40) }); }
    const d = bsEl(sub, 'left:0;top:0;width:0;height:0', `<div style="position:absolute;width:6px;height:2.5px;margin:-1px -3px;background:#2a1d14;border-radius:1px"></div>`);
    bsStepMove(d, pts, delay + BS_FR);
  }
  return delay + D;
}
// 燃え続ける火(3 コマを繰り返す)
function bsFireLoop(box, x, y, from, until, seed) {
  const r = bsRng(seed), frames = [];
  for (let f = 0; f < 3; f++) {
    const fl = (w, h, c, dx) => { const t = -h, l = -w / 2, rr = w / 2; return `<path d="M${l + dx} 2 Q${l - 2 + dx} ${t * .45} ${dx + (r() - .5) * 4} ${t} Q${rr * .3 + dx} ${t * .55} ${rr * .55 + dx} ${t * .6} Q${rr + 2 + dx} ${t * .3} ${rr + dx} 2Z" fill="${c}"/>`; };
    frames.push(`<ellipse cx="0" cy="3" rx="11" ry="5" fill="#1a0f0a" opacity=".55"/>` + fl(18, 22 + r() * 6, BF4, 0) + fl(13, 16 + r() * 5, BF3, (r() - .5) * 2) + fl(7, 9 + r() * 4, BF2, (r() - .5) * 2) + `<path d="${bsBlob(4 + f * 2, -28 - f * 3, 6, 4.5, .4, 8, r)}" fill="${BSM1}" opacity=".85"/>`);
  }
  const sub = document.createElement('div');
  sub.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:0;height:0`;
  box.appendChild(sub);
  const loops = Math.max(1, Math.ceil((until - from) / (3 * BS_FR)));
  frames.forEach((f, i) => {
    const d = bsEl(sub, 'left:-30px;top:-40px;width:60px;height:60px', `<svg width="60" height="60" viewBox="-30 -40 60 60" style="overflow:visible">${f}</svg>`);
    const ks = [];
    for (let L = 0; L < loops; L++) for (let j = 0; j < 3; j++) ks.push({ opacity: j === i ? 1 : 0, offset: (L * 3 + j) / (loops * 3), easing: 'step-end' });
    ks.push({ opacity: 0, offset: 1 });
    d.animate(ks, { duration: loops * 3 * BS_FR, delay: from, fill: 'forwards' });
  });
}
// 命中: 影 → 爆発 → 残る火(盤の印と同じ)
function bsHitFx(box, seed, delay, id) {
  const t = bsBoom(box, 0, 0, delay, seed, 1);
  const f = bsEl(box, 'left:-19px;top:-19px;width:38px;height:38px', `<svg width="38" height="38" viewBox="0 0 38 38" style="overflow:visible">${bsMark('hit', 19, 19, 38)}</svg>`);
  f.animate([{ opacity: 0, offset: 0, easing: 'step-end' }, { opacity: 1, offset: 1 }], { duration: 10, delay: delay + 5 * BS_FR, fill: 'forwards' });
  return t;
}
// ---- 撃沈: 爆発が艦の上を走る → 船体が現れて燃える → 傾き、艦尾から沈む(境目に白い泡の帯)
//      → 火は湯気になって消え、泡のかけらが割れて小さくなり、木片と薄い油 → 盤の「沈んだ艦」の姿
// box は艦の中心。艦の向きの座標: 艦尾 x=0 → 艦首 x=L(L = 長さ×38)、y=0..38。
function bsSinkFx(box, cells, idx, lastK, delay, id) {
  const g = bsShipGeom(cells), horiz = g.horiz, len = g.len, L = len * BSC;
  const ww = horiz ? L : BSC, wh = horiz ? BSC : L;
  const order = cells.slice().sort((a, b) => a - b);
  const at = (i) => horiz ? [-L / 2 + (i + .5) * BSC, 0] : [0, -L / 2 + (i + .5) * BSC];
  const P = (lx, ly) => horiz ? [-L / 2 + lx, -BSC / 2 + ly] : [BSC / 2 - ly, -L / 2 + lx];
  const li = Math.max(0, order.indexOf(lastK));
  order.forEach((k, i) => { const [x, y] = at(i); bsBoom(box, x, y, delay + Math.abs(i - li) * 2 * BS_FR, k * 13 + i, i === li ? 1.15 : .9); });
  const tReveal = delay + 3 * BS_FR, tSink = delay + (len * 2 + 10) * BS_FR, sinkFrames = len * 5 + 6, tUnder = tSink + sinkFrames * BS_FR;
  const hullPath = bsHullPath(len, idx, BSC);
  const art = bsShipImg(len, idx, BSC, false);
  const r = bsRng(idx * 71 + cells[0]);
  const frames = [];
  for (let f = 0; f <= sinkFrames; f++) {
    const p = Math.min(1, f / (sinkFrames - 2)), w = L * Math.pow(p, 1.25) - 6;
    const lift = p > .55 ? Math.min(1, (p - .55) / .35) : 0, beam = f === 0 ? 1 : .8;
    let gg = `<g transform="translate(0 ${BSC / 2}) scale(1 ${beam}) translate(0 ${-BSC / 2})"><path d="${hullPath}" fill="#3E5E6E" opacity="${(.5 * (1 - p * .4)).toFixed(2)}"/>`;
    gg += `<clipPath id="bscl${id}_${f}"><rect x="${Math.max(0, w).toFixed(1)}" y="-20" width="${L + 40}" height="${BSC + 40}"/></clipPath>`;
    gg += `<g clip-path="url(#bscl${id}_${f})" transform="translate(${L} ${BSC / 2}) scale(${1 + lift * .1}) translate(${-L} ${-BSC / 2})">${art}<path d="${hullPath}" fill="#24353F" opacity="${(.12 + p * .3).toFixed(2)}"/></g>`;
    if (f > 0 && w < L - 4) {
      const bx = Math.max(4, w + 2);
      gg += `<path d="${bsBlob(bx, BSC / 2, 8 + r() * 3, BSC * .62, .55, 12, r)}" fill="${BW1}" stroke="${BWL}" stroke-width="1" stroke-opacity=".5"/><path d="${bsBlob(bx - 6, BSC / 2 + (r() - .5) * 8, 5, BSC * .3, .5, 9, r)}" fill="${BW2}"/>`;
      for (let b = 0; b < 4; b++) gg += `<circle cx="${(bx - 8 - r() * 22).toFixed(1)}" cy="${(BSC * (.15 + r() * .7)).toFixed(1)}" r="${(1.8 + r() * 2.6).toFixed(1)}" fill="${BW1}" stroke="${BWL}" stroke-width=".8" stroke-opacity=".5"/>`;
    }
    frames.push(`<g transform="translate(${-ww / 2} ${-wh / 2})${horiz ? '' : ` translate(${BSC} 0) rotate(90)`}">${gg}</g></g>`);
  }
  const S = Math.max(ww, wh) + 80;
  [frames[0], ...frames].forEach((f, i) => {
    const d = bsEl(box, `left:${-S / 2}px;top:${-S / 2}px;width:${S}px;height:${S}px`, `<svg width="${S}" height="${S}" viewBox="${-S / 2} ${-S / 2} ${S} ${S}" style="overflow:visible">${f}</svg>`);
    const a = i === 0 ? tReveal : tSink + (i - 1) * BS_FR, b = i === 0 ? tSink : tSink + i * BS_FR;
    d.animate([{ opacity: 0, offset: 0, easing: 'step-end' }, { opacity: 1, offset: a / b, easing: 'step-end' }, { opacity: 0, offset: 1 }], { duration: b, fill: 'forwards' });
  });
  order.forEach((k, i) => {
    const [x, y] = at(i), pos = (i + .5) / len;
    const tOff = tSink + Math.ceil(Math.pow(pos, 1 / 1.25) * (sinkFrames - 2)) * BS_FR;
    bsFireLoop(box, x, y, tReveal + i * BS_FR, tOff, k * 7);
    const rs = bsRng(k * 3 + 1), sub = document.createElement('div');
    sub.style.cssText = `position:absolute;left:${x}px;top:${y - 8}px;width:0;height:0`;
    box.appendChild(sub);
    bsFlip(sub, [0, 1, 2].map((j) => `<path d="${bsBlob(0, -j * 7, 9 + j * 4, 7 + j * 3, .5, 9, rs)}" fill="${BW1}" stroke="${BWL}" stroke-width="1" stroke-opacity=".35" opacity="${1 - j * .25}"/>`), tOff, 1, 80);
  });
  const fr2 = [], rr = bsRng(cells[0] * 5 + 3);
  for (let f = 0; f < 12; f++) {
    let gg = '';
    const k = f / 11, pieces = 5 + Math.floor(k * 9);
    for (let i = 0; i < pieces; i++) {
      const lx = (i + .5) / pieces * L + (rr() - .5) * 12, ly = BSC / 2 + (rr() - .5) * BSC * .55, sz = BSC * .3 * (1 - k * .7) * (.6 + rr() * .6);
      gg += `<path d="${bsBlob(lx, ly, sz * 1.2, sz, .55, 9, rr)}" fill="${BW2}" stroke="${BWL}" stroke-width=".9" stroke-opacity=".4"/><path d="${bsBlob(lx - sz * .2, ly - sz * .2, sz * .5, sz * .4, .5, 7, rr)}" fill="${BW1}"/>`;
    }
    if (f < 6) for (let i = 0; i < 5; i++) gg += `<circle cx="${(rr() * L).toFixed(1)}" cy="${(BSC * (.15 + rr() * .7)).toFixed(1)}" r="${(2 + rr() * 3.5 * (1 - f / 6)).toFixed(1)}" fill="none" stroke="${BW1}" stroke-width="1.4"/>`;
    gg += `<path d="${bsBlob(L / 2, BSC / 2, L / 2 + 8 + f * 3, BSC / 2 + 6 + f * 3, .1, 20, rr)}" fill="none" stroke="${BW1}" stroke-width="${(1.8 - k * 1.2).toFixed(1)}" opacity="${(.7 - k * .6).toFixed(2)}"/>`;
    fr2.push(`<g transform="translate(${-ww / 2} ${-wh / 2})${horiz ? '' : ` translate(${BSC} 0) rotate(90)`}">${gg}</g>`);
  }
  bsFlip(box, fr2, tUnder - BS_FR, 2, S + 80);
  const ro = bsRng(cells[0] * 11 + 1);
  const oil = bsEl(box, `left:${-(ww + 50) / 2}px;top:${-(wh + 50) / 2}px;width:${ww + 50}px;height:${wh + 50}px`, `<svg width="${ww + 50}" height="${wh + 50}" viewBox="${-(ww + 50) / 2} ${-(wh + 50) / 2} ${ww + 50} ${wh + 50}"><path d="${bsBlob(0, 0, ww / 2 + 16, wh / 2 + 16, .25, 16, ro)}" fill="#071722" opacity=".28"/><path d="${bsBlob(ww * .1, -wh * .05, ww / 3, wh / 3, .3, 12, ro)}" fill="#071722" opacity=".18"/></svg>`);
  oil.animate([{ opacity: 0, offset: 0, easing: 'step-end' }, { opacity: .6, offset: .5, easing: 'step-end' }, { opacity: 1, offset: 1 }], { duration: 6 * BS_FR, delay: tUnder, fill: 'forwards' });
  for (let i = 0; i < 6; i++) {
    const [px, py] = P(ro() * L, BSC * (.2 + ro() * .6)), w = 5 + ro() * 6, rot = ro() * 180, vx = (ro() - .5) * 10, vy = (ro() - .5) * 10, dir = ro() < .5 ? 2 : -2, pts = [];
    for (let f = 0; f <= 18; f++) pts.push({ x: px + vx * f / 18, y: py + vy * f / 18, r: Math.round(rot + f * dir) });
    const d = bsEl(box, 'left:0;top:0;width:0;height:0', `<div style="position:absolute;width:${w}px;height:3px;margin:-1.5px ${-w / 2}px;background:#6b4a2e;box-shadow:inset 0 -1px 0 #3b2716;border-radius:1px"></div>`);
    d.animate(pts.map((p, j) => ({ transform: `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) rotate(${p.r}deg)`, offset: j / 18, easing: 'step-end' })), { duration: 18 * BS_FR, delay: tUnder + 2 * BS_FR, fill: 'forwards' });
    d.animate([{ opacity: 0, offset: 0, easing: 'step-end' }, { opacity: 1, offset: 1 }], { duration: 10, delay: tUnder + 2 * BS_FR, fill: 'forwards' });
  }
  const tEnd = tUnder + 22 * BS_FR;
  const wreckEl = bsEl(box, `left:${-ww / 2}px;top:${-wh / 2}px;width:${ww}px;height:${wh}px`, `<svg width="${ww}" height="${wh}" viewBox="0 0 ${ww} ${wh}" style="overflow:visible">${bsWreck(len, idx, BSC, horiz)}</svg>`);
  wreckEl.animate([{ opacity: 0, offset: 0, easing: 'step-end' }, { opacity: .5, offset: .5, easing: 'step-end' }, { opacity: 1, offset: 1 }], { duration: 2 * BS_FR, delay: tEnd - 6 * BS_FR, fill: 'forwards' });
  return tEnd;
}
// 直前の射撃の演出を、盤の上の演出の層で流す。geo: 盤 { x, y, cell }。終わるまでの時間(ms)を返す
function bsPlayShotFx(la, geo, ships, key) {
  const layer = document.querySelector('.bs-fx');
  if (!layer) return 0;
  const k = la.cell, c = geo.cell;
  const cx = geo.x + (k % 10 + .5) * c, cy = geo.y + (Math.floor(k / 10) + .5) * c;
  const box = bsFxBox(layer, cx, cy, c);
  const t0 = bsIncoming(box);
  const id = 'fx' + key.replace(/[^0-9a-z]/gi, '');
  if (!la.hit) return bsWater(box, k * 97 + 13, t0, id);
  if (la.sunk) {
    const sh = (ships || []).find((s) => s.index === la.shipIdx && s.cells);
    if (sh) {
      const g = bsShipGeom(sh.cells);
      const sx = geo.x + (g.x0 + (g.horiz ? g.len / 2 : .5)) * c, sy = geo.y + (g.y0 + (g.horiz ? .5 : g.len / 2)) * c;
      return bsSinkFx(bsFxBox(layer, sx, sy, c), sh.cells, la.shipIdx, k, t0, id);
    }
  }
  return bsHitFx(box, k * 13 + 5, t0, id);
}

// ================================================================ バトルシップの配置(ドックからのドラッグ・右クリックで向き)
let bsDrag = null;
// ---- 配置は 2 人同時: 各自が手元で 5 隻を並べ(下書き)、「OK」で決める。決めた艦は、自分の番が来た時に 1 隻ずつ送る。
// 規則の手の順番(1 番の人の 5 隻 → 2 番の人の 5 隻)は変えないので、ほかの版・通信の仕組みはそのまま。両者の OK がそろうと攻撃が始まる。
// 「アニメーションの省略」の時も、判定の結果(めくった札・合計・ダイスの数)は止めた絵で出し、少し後に消す(QA B2-LIAR-SHOW: 結果が見えずに次へ進んだ)
function nineStillReveal(A) {
  if (!A.reduce) return;
  const mv = A.view.moves, hd = A.handle;
  setTimeout(() => { if (A.view && A.view.moves === mv && A.handle === hd && document.querySelector('#boardwrap .cy-reveal')) A.redraw(); }, 1800);
}
let bsDraft = null, bsSendKey = '', bsRot = null;
function bsDraftFor(A, b) {
  // 通信の参加者は、相手の手が届くたびに handle が作り直されるので、対局ごとに変わる token を使う
  const key = token + ':' + b.me;
  if (!bsDraft || bsDraft.key !== key) {
    bsDraft = { key, ships: [null, null, null, null, null], ok: false };
    // 続きから・読み込み直しでも、OK を押す前に並べた艦を残す(QA B2-BS-01: 後手が置いた艦が消えた)
    // 席ごとに分けて残す(読み込み直した直後は、もう一方の席の盤が先に描かれるため)
    try { const sv = JSON.parse(localStorage.getItem('asobi-bsdraft') || 'null'); const mine = sv && sv.by && sv.by[b.me]; if (sv && !A.isOnline && sv.r === lastRecord && Array.isArray(mine)) bsDraft.ships = mine.slice(0, 5); } catch (e) {}
  }
  b.myShips.forEach((sh, i) => { if (sh.placed && sh.cells) { const g = bsShipGeom(sh.cells); bsDraft.ships[i] = { dir: g.horiz ? 0 : 1, cell: g.y0 * 10 + g.x0 }; } });
  if (b.myShips.every((sh) => sh.placed)) bsDraft.ok = true;
  return bsDraft;
}
const bsDraftCells = (i, d) => bsCellsLocal(i, d.dir, d.cell % 10, Math.floor(d.cell / 10));
// 手元で置けるか(盤の中・重ならない・隣接禁止のローカルルール)。規則の placementOk と同じ判定
function bsDraftOk(draft, idx, dir, cell, adj) {
  const cells = bsCellsLocal(idx, dir, cell % 10, Math.floor(cell / 10)); if (!cells.length) return false;
  const occ = new Set(); draft.ships.forEach((d, i) => { if (d && i !== idx) bsDraftCells(i, d).forEach((k) => occ.add(k)); });
  const nb = adj === 'all' ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] : adj === 'ortho' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [];
  for (const k of cells) {
    if (occ.has(k)) return false;
    const x = k % 10, y = Math.floor(k / 10);
    for (const [dx, dy] of nb) { const nx = x + dx, ny = y + dy; if (nx >= 0 && nx < 10 && ny >= 0 && ny < 10 && occ.has(ny * 10 + nx)) return false; }
  }
  return true;
}
// 向きを変えた時の動き: 押さえている所(pivot)を中心に 90 度回る。el は回す物、ox・oy は回す中心
function bsRotateFx(el, toDir, ox, oy) {
  if (!el || !el.animate) return;
  el.style.transformOrigin = `${ox}px ${oy}px`;
  el.animate([{ transform: `rotate(${toDir === 1 ? -90 : 90}deg)` }, { transform: 'rotate(0deg)' }], { duration: 150, easing: 'cubic-bezier(.2,.8,.3,1)' });
}
function bsAttachPlaceTools(A, b, sel0, geo, P) {
  const wrap = document.getElementById('boardwrap');
  if (!wrap) return;
  const scene = wrap.querySelector('.nine-scene');
  if (!scene) return;
  const SW = +scene.dataset.w, SH = +scene.dataset.h, c = geo.cell;
  const toScene = (e2) => { const sr = scene.getBoundingClientRect(); return [(e2.clientX - sr.left) / sr.width * SW, (e2.clientY - sr.top) / sr.height * SH]; };
  const cellFromEvent = (e2) => {
    const [sx, sy] = toScene(e2);
    const gx = Math.floor((sx - geo.x) / c), gy = Math.floor((sy - geo.y) / c);
    return gx < 0 || gx > 9 || gy < 0 || gy > 9 ? null : { gx, gy };
  };
  scene.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    if (bsDrag) { bsDrag.dir = 1 - bsDrag.dir; bsDrag.place(); bsDrag.paint(true); A.sfx('TILE', 0, { volume: .3 }); return; }
    const sel = (A.sel && A.sel.kind === 'battleship') ? A.sel : sel0;
    if (sel && sel.ship >= 0) { bsRot = { at: performance.now() }; A.sel = { ...sel, kind: 'battleship', moves: A.view.moves, dir: 1 - sel.dir }; A.sfx('TILE', 0, { volume: .3 }); A.redraw(); }
  });
  // 置いた艦をつかんで動かす時と、ドックからつかむ時の共通のドラッグ
  const startDrag = (ev, idx, dir, grab) => {
    const d = bsDrag = { ship: idx, dir, grab, sx: ev.clientX, sy: ev.clientY, x: ev.clientX, y: ev.clientY, active: false, cell: null, ok: false, el: null, paint: null, place: null };
    // 今のマウスの位置から、置く場所(左上のマス)を決める。つかんだ所がマウスの下に来るようにする
    d.place = () => {
      const pos = cellFromEvent({ clientX: d.x, clientY: d.y });
      if (!pos) { d.cell = null; d.ok = false; return; }
      const len = BS_FLEET[d.ship];
      let ox = d.dir === 0 ? pos.gx - d.grab : pos.gx, oy = d.dir === 0 ? pos.gy : pos.gy - d.grab;
      ox = Math.max(0, Math.min(10 - (d.dir === 0 ? len : 1), ox));
      oy = Math.max(0, Math.min(10 - (d.dir === 0 ? 1 : len), oy));
      d.cell = oy * 10 + ox;
      d.ok = P.ok(d.ship, d.dir, d.cell);
    };
    d.paint = (rot) => {
      if (!d.el) { d.el = document.createElement('div'); d.el.className = 'bs-dragghost'; scene.appendChild(d.el); }
      const len = BS_FLEET[d.ship];
      const w = (d.dir === 0 ? len : 1) * c, h = (d.dir === 0 ? 1 : len) * c;
      d.el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="overflow:visible">${bsShipAt(len, d.ship, c, d.dir === 0, d.cell == null || d.ok ? '' : '#B23A2E77')}</svg>`;
      if (d.cell != null) {
        d.el.style.left = (geo.x + (d.cell % 10) * c) + 'px';
        d.el.style.top = (geo.y + Math.floor(d.cell / 10) * c) + 'px';
        d.el.style.transform = 'none';
        if (rot) {
          // 回す中心は、マウスの下のマス(艦の中に収める)
          const [sx, sy] = toScene({ clientX: d.x, clientY: d.y });
          const px = Math.max(0, Math.min(w - 1, sx - (geo.x + (d.cell % 10) * c))), py = Math.max(0, Math.min(h - 1, sy - (geo.y + Math.floor(d.cell / 10) * c)));
          bsRotateFx(d.el, d.dir, Math.floor(px / c) * c + c / 2, Math.floor(py / c) * c + c / 2);
        }
      } else {
        const [sx, sy] = toScene({ clientX: d.x, clientY: d.y });
        d.el.style.left = sx + 'px'; d.el.style.top = sy + 'px'; d.el.style.transform = 'translate(-50%,-50%)';
      }
    };
    const onMove = (e2) => {
      if (bsDrag !== d) return;
      d.x = e2.clientX; d.y = e2.clientY;
      if (!d.active && Math.hypot(e2.clientX - d.sx, e2.clientY - d.sy) > 7) { d.active = true; if (P.lift) P.lift(d.ship); }
      if (!d.active) return;
      d.place(); d.paint();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      if (bsDrag === d) bsDrag = null;
      if (d.el) d.el.remove();
      if (!d.active) return;
      // ドラッグの終わりのクリックを、盤のタップとして扱わない(盤の外のボタンは押せるようにする)
      const stop = (ev2) => { if (!ev2.target.closest || !ev2.target.closest('.nine-scene')) return; ev2.stopPropagation(); ev2.preventDefault(); window.removeEventListener('click', stop, { capture: true }); };
      window.addEventListener('click', stop, { capture: true });
      setTimeout(() => window.removeEventListener('click', stop, { capture: true }), 400);
      if (d.cell != null && d.ok) P.put(d.ship, d.dir, d.cell);
      else P.drop(d.ship, d.dir, d.cell);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  };
  wrap.querySelectorAll('.bs-dockrow').forEach((row) => {
    const idx = Number(row.dataset.bsship);
    if (P.fixed(idx)) return;
    row.addEventListener('pointerdown', (ev) => {
      if (ev.button != null && ev.button !== 0) return;
      const icon = row.querySelector('.bs-shipicon');
      const ir = icon ? icon.getBoundingClientRect() : row.getBoundingClientRect();
      const per = ir.width / BS_FLEET[idx];
      const grab = Math.max(0, Math.min(BS_FLEET[idx] - 1, Math.floor((ev.clientX - ir.left) / per)));
      startDrag(ev, idx, (sel0 && sel0.ship === idx) ? sel0.dir : (P.dirOf(idx) ?? 0), grab);
    });
  });
  // 盤に置いた(まだ決めていない)艦も、つかんで動かせる
  const svg = wrap.querySelector('.bs-svg');
  if (svg) svg.addEventListener('pointerdown', (ev) => {
    if (ev.button != null && ev.button !== 0) return;
    const pos = cellFromEvent(ev); if (!pos) return;
    const k = pos.gy * 10 + pos.gx, hit = P.shipAt(k); if (hit == null) return;
    const dd = P.dirOf(hit), anchor = P.cellOf(hit);
    startDrag(ev, hit, dd, dd === 0 ? pos.gx - anchor % 10 : pos.gy - Math.floor(anchor / 10));
  });
}

// ================================================================ バトルシップの盤
// 砲撃の記録(側板の「最近の砲撃」)。view には履歴が無いので、この画面で見た射撃を覚えておく
let bsLog = { handle: null, list: [] };
function renderBattleship(b, A) {
  prep(A);
  BOARDART.preload([...[0, 1, 2, 3, 4].flatMap((i) => [`ship-${i}`, `ship-${i}v`]), 'pin-w', 'pin-r', '../battleship/sea-1', '../battleship/sea-2']);
  const me = b.me, foe = me >= 0 ? 1 - me : -1;
  const mob = mobV();
  const alive = (ships) => ships ? ships.filter((s) => !s.sunk).length : 5;
  // 側板: 両者とも同じ形(「残り 4 隻」+艦の形の印 5 つ)。数が変わっても位置が動かない
  const pips = (n) => `<span class="bs-pips">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < n ? '' : 'off'}"></i>`).join('')}</span>`;
  A.strip(A.view.seats.map((s, i) => {
    let det;
    const mine = i === me && bsDraft && bsDraft.key === token + ':' + me ? bsDraft : null;
    if (b.phase === 'place') det = b.placedCounts[i] >= 5 || (mine && mine.ok) ? '準備OK' : mine ? `配置 <span class="snum">${mine.ships.filter(Boolean).length}</span> / 5` : '配置中';
    else {
      const n = me >= 0 ? (i === me ? alive(b.myShips) : alive(b.enemyShips)) : alive(b.publicShips && b.publicShips[i]);
      det = `残り <span class="snum">${n}</span> 隻${pips(n)}`;
    }
    return `<div class="pl${A.view.toMove === i && !A.view.outcome && b.phase !== 'place' ? ' turn' : ''}">${avFor(A, b, i)}<span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">${det}</span></span></div>`;
  }).join(''));
  A.round(b.phase === 'place' ? '配置' : b.phase === 'done' ? '対戦終了' : '攻撃');
  // 直前の射撃
  const la = b.lastAction;
  const shotKey = la && la.type === 'shot' ? `${la.seat}:${la.cell}:${b.phase}` : '';
  const fresh = !!shotKey && ninePrev && ninePrev.handle === A.handle && ninePrev.bsKey !== shotKey;
  if (bsLog.handle !== A.handle) {
    bsLog = { handle: A.handle, list: [] };
    // 続きから・読み込み直しでも、最近の砲撃を残す(QA B2-BS-02: 1 件に減った)。記録ごとに覚えておく
    try { const sv = JSON.parse(localStorage.getItem('asobi-bslog') || 'null'); if (sv && !A.isOnline && sv.r === lastRecord && Array.isArray(sv.list)) bsLog.list = sv.list.slice(0, 5); } catch (e) {}
  }
  if (shotKey && (!bsLog.list.length || bsLog.list[0].key !== shotKey)) {
    bsLog.list.unshift({ key: shotKey, seat: la.seat, cell: la.cell, hit: la.hit, sunk: la.sunk, ship: la.shipIdx });
    bsLog.list.length = Math.min(bsLog.list.length, 5);
  }
  try { if (!A.isOnline && typeof lastRecord === 'string' && bsLog.list.length) localStorage.setItem('asobi-bslog', JSON.stringify({ r: lastRecord, list: bsLog.list })); } catch (e) {}
  if (fresh) {
    if (la.sunk) { A.sfx('TAKE', 120, { volume: .9 }); A.sfx('TAKE', 380, { volume: .7, rate: .8 }); }
    else if (la.hit) A.sfx('TAKE', 120, { volume: .8 });
    else A.sfx('MARBLE', 120, { volume: .55, rate: .55 });
  }
  const coord = (k) => `${'ABCDEFGHIJ'[k % 10]}${Math.floor(k / 10) + 1}`;
  if (!isMob() && (b.phase === 'battle' || b.phase === 'done')) {
    const rows = bsLog.list.slice(0, 4).map((e) => `<div class="bs-logrow"><span class="bs-who">${esc(A.name(e.seat))}</span><span class="bs-cd">${coord(e.cell)}</span><span class="bs-res"><i class="${e.sunk ? 'sunk' : e.hit ? 'hit' : ''}"></i>${e.sunk ? `撃沈 ${BS_NAMES[e.ship]}` : e.hit ? '命中' : '外れ'}</span></div>`).join('');
    A.side(`${b.shotsLeft > 1 ? `<div class="kv"><span>この手番</span><b>あと ${b.shotsLeft} 発</b></div>` : ''}<div class="bs-log">${rows ? `<h4>最近の砲撃</h4>${rows}` : ''}</div>`);
  } else A.side('');
  const selOk = A.sel && A.sel.kind === 'battleship' && A.sel.moves === A.view.moves;
  let html = `<div class="bs-table${mob ? ' mob' : ''}"></div>`;
  const acts = [];
  const plate = (x, y, t, sub = '') => at(x, y, `<div class="bs-plate">${t}${sub ? `<span class="sub">${sub}</span>` : ''}</div>`).replace('class="anchor"', 'class="anchor bs-left"');
  // 盤の位置(PC 900×560 / スマホ 560×880)
  const G = mob
    ? { big: { x: 52, y: 66, cell: 44 }, small: { x: 40, y: 606, cell: 23 } }
    : { big: { x: 66, y: 74, cell: 38 }, small: { x: 584, y: 74, cell: 25 } };
  const myCtl = me >= 0 && A.view.seats && A.view.seats[me] && A.view.seats[me].human && !A.view.seats[me].remote && !A.view.outcome && !isMySeatAutoCpu();
  if (b.phase === 'place' && myCtl) {
    // ===== 配置(2 人同時。手元で並べて OK) =====
    const draft = bsDraftFor(A, b), adj = b.noAdjacent || 'off';
    try {
      if (!A.isOnline && typeof lastRecord === 'string') {
        const sv = JSON.parse(localStorage.getItem('asobi-bsdraft') || 'null'), by = sv && sv.r === lastRecord && sv.by ? sv.by : {};
        by[b.me] = draft.ships; localStorage.setItem('asobi-bsdraft', JSON.stringify({ r: lastRecord, by }));
      }
    } catch (e) {}
    const fixed = (i) => !!b.myShips[i].placed;   // もう送った艦は動かせない
    const unplaced = [0, 1, 2, 3, 4].filter((i) => !draft.ships[i]);
    let sel = A.sel && A.sel.kind === 'battleship' && A.sel.ship != null ? A.sel : null;   // 配置中は相手の手(CPU の配置)が進んでも選んだ艦を残す
    if (!draft.ok && unplaced.length && (!sel || !unplaced.includes(sel.ship))) sel = { kind: 'battleship', moves: A.view.moves, ship: unplaced[0], dir: 0, cell: null };
    if (draft.ok || !unplaced.length) sel = null;
    let ghost = null, ghostCell = null;
    if (sel && sel.cell != null) {
      const len = BS_FLEET[sel.ship];
      let gx = sel.cell % 10, gy = Math.floor(sel.cell / 10);
      if (sel.dir === 0) gx = Math.min(gx, 10 - len); else gy = Math.min(gy, 10 - len);
      ghostCell = gy * 10 + gx;
      ghost = { cells: bsCellsLocal(sel.ship, sel.dir, gx, gy), anchor: ghostCell, ship: sel.ship, dir: sel.dir, ok: bsDraftOk(draft, sel.ship, sel.dir, ghostCell, adj) };
    }
    const shipAt = (k) => { for (let i = 0; i < 5; i++) if (draft.ships[i] && !fixed(i) && bsDraftCells(i, draft.ships[i]).includes(k)) return i; return null; };
    const next = () => { const u = [0, 1, 2, 3, 4].filter((i) => !draft.ships[i]); return u.length ? { kind: 'battleship', moves: A.view.moves, ship: u[0], dir: 0, cell: null } : null; };
    const P = {
      ok: (i, d, k) => bsDraftOk(draft, i, d, k, adj),
      fixed, shipAt,
      dirOf: (i) => (draft.ships[i] ? draft.ships[i].dir : null),
      cellOf: (i) => (draft.ships[i] ? draft.ships[i].cell : null),
      lift: (i) => { if (!fixed(i)) draft.ships[i] = null; },
      put: (i, d, k) => { draft.ships[i] = { dir: d, cell: k }; A.sel = next(); A.sfx('TILE', 0, { volume: .8 }); A.redraw(); },
      drop: (i, d, k) => { A.sel = { kind: 'battleship', moves: A.view.moves, ship: i, dir: d, cell: k }; A.redraw(); },
    };
    const geo = G.big;
    const dShips = draft.ships.map((d, i) => (d ? { index: i, cells: bsDraftCells(i, d), sunk: false } : null)).filter(Boolean);
    html += plate(mob ? 30 : 44, mob ? 23 : 35, '自分の海域');
    html += bsBoardSvg({ id: 'p', sea: 2, x: geo.x, y: geo.y, cell: geo.cell, labels: true, board: b.ownBoard, ships: dShips, tap: draft.ok ? null : 'all', ghost });
    // ドック: 艦を盤と同じ縮尺で並べる。置いた艦を押すと、盤から取り上げて置き直せる
    const dc = mob ? 30 : 34;
    const rows = b.myShips.map((sh) => {
      const placed = !!draft.ships[sh.index];
      const cls = placed ? 'placed' : sel && sel.ship === sh.index ? 'sel' : '';
      return `<div class="bs-dockrow ${cls}" data-bsship="${sh.index}">${bsShipIcon(sh.index, dc, 'ok', [], 'dock')}<span class="nm">${BS_NAMES[sh.index]}</span></div>`;
    }).join('');
    const foeReady = b.placedCounts[foe] >= 5;
    const wait = draft.ok && !foeReady ? `<div class="bs-dockwait"><div class="bs-wait">相手を待っています</div></div>` : '';
    if (mob) {
      html += `<div class="bs-dock mob${draft.ok ? ' done' : ''}" style="left:40px;top:560px;width:480px">${rows}${wait}</div>`;
    } else {
      html += plate(520, 35, 'ドック', unplaced.length ? `残り ${unplaced.length} 隻` : '');
      html += `<div class="bs-dock${draft.ok ? ' done' : ''}" style="left:520px;top:74px;width:340px">${rows}${wait}</div>`;
      if (!draft.ok) html += `<div class="bs-hints" style="left:522px;top:432px"><div>${bsMouse('L')}ドラッグして海域に置く</div><div>${bsMouse('R')}右クリックで縦・横を変える</div></div>`;
    }
    html += `<div class="bs-fx"></div>`;
    stage(A, b, html, (d) => {
      if (draft.ok) return;
      if (d.bscell != null) {
        const tapped = Number(d.bscell), on = shipAt(tapped);
        if (on != null && !(sel && sel.cell != null && ghost && ghost.cells.includes(tapped))) {
          // 置いた艦を押した: 取り上げて、同じ場所に影で出す(動かす・回すができる)
          const was = draft.ships[on]; draft.ships[on] = null;
          A.sel = { kind: 'battleship', moves: A.view.moves, ship: on, dir: was.dir, cell: was.cell };
        } else if (!sel) return;
        else if (sel.cell != null && (tapped === sel.cell || tapped === ghostCell)) { bsRot = { at: performance.now() }; A.sel = { ...sel, moves: A.view.moves, dir: 1 - sel.dir }; }
        else A.sel = { ...sel, moves: A.view.moves, cell: tapped };
        A.sfx('TILE', 0, { volume: .35 });
        A.redraw();
        return;
      }
      if (d.bsship != null) {
        const idx = Number(d.bsship);
        if (fixed(idx)) return;
        if (draft.ships[idx]) { const was = draft.ships[idx]; draft.ships[idx] = null; A.sel = { kind: 'battleship', moves: A.view.moves, ship: idx, dir: was.dir, cell: was.cell }; }
        else A.sel = { kind: 'battleship', moves: A.view.moves, ship: idx, dir: sel && idx === sel.ship ? 1 - sel.dir : sel ? sel.dir : 0, cell: sel && idx !== sel.ship ? null : sel ? sel.cell : null };
        A.redraw();
        return;
      }
      tapMove(A)(d);
    });
    if (!draft.ok) bsAttachPlaceTools(A, b, sel, geo, P);
    // 向きを変えた直後は、影を押さえた所を中心に回して見せる
    if (bsRot && performance.now() - bsRot.at < 400 && ghost) {
      const g = document.querySelector('#boardwrap .bs-ghostg');
      const c = geo.cell;
      if (g) bsRotateFx(g, ghost.dir, (ghostCell % 10) * c + c / 2, Math.floor(ghostCell / 10) * c + c / 2);
    }
    bsRot = null;
    if (!draft.ok) {
      if (unplaced.length) {
        acts.push({ label: '向きを変える', free: true, enabled: !!sel, fn: () => { bsRot = { at: performance.now() }; A.sel = { ...sel, moves: A.view.moves, dir: 1 - sel.dir }; A.redraw(); } });
        acts.push({ label: 'ここに置く', free: true, cls: 'gold', enabled: !!(ghost && ghost.ok), fn: () => P.put(sel.ship, sel.dir, ghostCell) });
      } else acts.push({ label: 'OK', free: true, cls: 'gold', enabled: true, fn: () => { draft.ok = true; A.sel = null; A.sfx('TILE', 0, { volume: .8 }); A.redraw(); } });
    }
    // OK を押した艦は、自分の番が来たら 1 隻ずつ送る(送った結果で描き直され、次の艦を送る)
    if (draft.ok && b.turn === me && A.canPlay) {
      const i = draft.ships.findIndex((d, k) => d && !fixed(k));
      if (i >= 0) {
        const m = i * 1000 + draft.ships[i].dir * 100 + draft.ships[i].cell, key = token + ':' + A.view.moves;
        if (A.legal.has(m) && bsSendKey !== key) { bsSendKey = key; setTimeout(() => A.play(m), 0); }
        else if (!A.legal.has(m)) { draft.ok = false; draft.ships[i] = null; }   // 起こらないはず(規則と同じ判定)。置き直してもらう
      }
    }
  } else if (b.phase === 'place') {
    // ===== 観戦(または CPU に任せている間) =====
    if (me >= 0) {
      const geo = G.big;
      html += plate(mob ? 30 : 44, mob ? 23 : 35, '自分の海域');
      html += bsBoardSvg({ id: 'p', sea: 2, x: geo.x, y: geo.y, cell: geo.cell, labels: true, board: b.ownBoard, ships: b.myShips });
    } else html += at(mob ? 280 : 450, mob ? 400 : 282, `<div class="bs-wait">配置中(観戦)</div>`);
    html += `<div class="bs-fx"></div>`;
    stage(A, b, html, tapMove(A));
  } else if (me >= 0) {
    // ===== 攻撃 / 終了 =====
    const myTurn = b.turn === me && A.canPlay && b.phase === 'battle';
    const target = myTurn && selOk && A.sel.target != null ? A.sel.target : -1;
    // 演出を流す射撃は、盤にはまだ印を描かない(演出の最後で同じ印になる)
    // 動きを省略する時は演出の層を作らないので、印・沈んだ船は最初から盤に描く(QA 2026-12-04 2 回目: 最後に沈めた船が盤に出なかった)
    const fxOn = fresh && !A.reduce;
    const onEnemy = fxOn && la.seat === me, onOwn = fxOn && la.seat !== me;
    const fxHide = (on) => on ? new Set([la.cell]) : null;
    const eGeo = G.big, oGeo = G.small;
    html += plate(mob ? 30 : 44, mob ? 23 : 35, '敵の海域');
    html += bsBoardSvg({ id: 'e', x: eGeo.x, y: eGeo.y, cell: eGeo.cell, labels: true, board: b.enemyBoard, ships: b.enemyShips, tap: myTurn ? 'unknown' : null, target, hide: fxHide(onEnemy), hideShip: onEnemy && la.sunk ? la.shipIdx : undefined });
    // 敵の艦隊(見つかっていない艦は点線の輪郭)
    const ec = mob ? 15 : 15;
    html += `<div class="bs-roster" style="left:${eGeo.x}px;top:${mob ? 528 : 478}px"><span class="bs-ftag foe">敵の艦隊<b>${alive(b.enemyShips)}</b></span>${b.enemyShips.map((sh, i) => `<div class="bs-rship${sh.sunk ? ' sunk' : ''}">${bsShipIcon(i, ec, sh.sunk ? 'sunk' : 'unknown')}<span>${BS_NAMES[i]}</span></div>`).join('')}</div>`;
    html += mob ? plate(30, 574, '自分の海域') : plate(560, 35, '自分の海域');
    html += bsBoardSvg({ id: 'o', sea: 2, x: oGeo.x, y: oGeo.y, cell: oGeo.cell, labels: !isMob(), board: b.ownBoard, ships: b.myShips, hide: fxHide(onOwn), hideShip: onOwn && la.sunk ? la.shipIdx : undefined });
    // 自分の艦隊(被弾したマスに赤い点、沈んだ艦は黒ずんだ絵と赤い斜線)
    const mc = mob ? 18 : 22;
    html += `<div class="bs-mylist${mob ? ' mob' : ''}" style="left:${mob ? 316 : 584}px;top:${mob ? 600 : 356}px"><span class="bs-ftag mine">自分の艦隊<b>${alive(b.myShips)}</b></span>${b.myShips.map((sh, i) => {
      const hits = sh.cells ? sh.cells.map((k, j) => (b.ownBoard && b.ownBoard[k] === 'hit' ? j : -1)).filter((j) => j >= 0) : [];
      const st = sh.sunk ? 'sunk' : hits.length ? 'dmg' : 'ok';
      return `<span class="${sh.sunk ? 'sunk' : ''}">${BS_NAMES[i]}</span>${bsShipIcon(i, mc, st, sh.sunk ? [] : hits)}`;
    }).join('')}</div>`;
    html += `<div class="bs-fx"></div>`;
    stage(A, b, html, (d) => {
      if (d.bscell != null && myTurn) {
        if (Number(d.bscell) === target) { A.sel = null; return A.play(target); }   // 同じマスをもう一度押す(ダブルクリック)で発射
        A.sel = { kind: 'battleship', moves: A.view.moves, target: Number(d.bscell) };
        A.sfx('TILE', 0, { volume: .35 });
        A.redraw();
        return;
      }
      tapMove(A)(d);
    });
    if (fresh && !A.reduce) {
      const geo = onEnemy ? eGeo : oGeo;
      const ms = bsPlayShotFx(la, geo, onEnemy ? b.enemyShips : b.myShips, `${A.view.moves}`);
      if (ms) {
        A.anim(ms / (A.speed || 1));
        // 演出が終わったら、確定した盤(最後の印・沈んだ船を含む)を描き直す。演出の層だけに残さない
        const mv = A.view.moves, hd = A.handle;
        setTimeout(() => { if (typeof view !== 'undefined' && view && view.moves === mv && typeof h !== 'undefined' && h === hd && document.querySelector('#boardwrap .bs-fx')) A.redraw(); }, ms / (A.speed || 1) + 80);
      }
    }
    acts.push(target >= 0 ? { label: '発射', move: target, cls: 'gold', enabled: true } : { label: '発射', cls: 'gold', enabled: false, fn: () => {} });
  } else {
    // 観戦: 両海域に撃沈艦のみ
    const cell = mob ? 24 : 30;
    html += bsBoardSvg({ id: 's0', x: mob ? 40 : 66, y: mob ? 80 : 90, cell, labels: true, board: null, ships: b.publicShips ? b.publicShips[0] : [] });
    html += bsBoardSvg({ id: 's1', sea: 2, x: mob ? 300 : 500, y: mob ? 80 : 90, cell, labels: true, board: null, ships: b.publicShips ? b.publicShips[1] : [] });
    html += at(mob ? 280 : 450, mob ? 420 : 470, `<div class="bs-wait">観戦中（撃沈した艦だけが見えます）</div>`);
    stage(A, b, html, tapMove(A));
  }
  A.acts(acts);
  ninePrev.bsKey = shotKey;
}
window.RENDER.battleship = renderBattleship;

// ================================================================ チンチロリン
function renderChinchiro(b, A) {
  prep(A);
  const me = Math.max(0, b.me);
  const mob = mobV();
  strip(A, b, (i) => isMob() ? `${b.chips[i]}枚${i === b.banker ? '・親' : ''}` : `チップ ${b.chips[i]} 枚${i === b.banker ? ' ・ 親' : ''}`);
  A.round(`第 ${b.roundNo} / ${b.totalRounds} ラウンド`);
  A.side(`<div class="kv"><span>親</span><b>${esc(A.name(b.banker))}</b></div><div class="kv"><span>賭け金</span><b>${b.bet} 枚</b></div><div class="kv"><span>手番</span><b>${b.turn >= 0 ? esc(A.name(b.turn)) : '―'}</b></div>`);
  const la = b.lastAction && b.lastAction.type === 'roll' ? b.lastAction : null;
  const lr = b.lastRound;
  const lrJust = !!lr && (!b.dice.length || !!b.reason);
  const willAnim = !!(la && ninePrev && ninePrev.handle === A.handle && ninePrev.moves + 1 === A.view.moves && !A.reduce && !document.hidden);
  // The last throw belongs to the completed round even when the core has already
  // cleared b.dice for the next round. A repaint or spectator join retains it.
  const diceShow = b.dice.length ? b.dice : (la ? la.dice : []);
  const rollKey = `${A.handle}:${A.view.moves}:${JSON.stringify(la)}`;
  const session = diceShow.length === 3 ? ChinchiroTable.prepare({
    key: rollKey, values: diceShow, seed: `${A.view.moves}:${JSON.stringify(la)}`,
    escaped: !!(la && la.shonben), animate: willAnim, speed: A.speed || 1, reduce: A.reduce
  }) : null;
  const resultDelay = session ? session.resultDelay : 0;
  const settleDelay = lrJust && session ? session.settleDelay : 0;
  const holdDelay = session ? (lrJust ? session.releaseDelay : resultDelay) : 0;
  const rolling = resultDelay > 0;
  const D = mob ? 420 : 360;
  const bowlCx = mob ? 280 : 450, bowlCy = mob ? 470 : 276;
  const ownTurn = A.canPlay && b.turn === b.me && !b.reason;
  const canRoll = ownTurn && !holdDelay;
  let html = `<div class="nine-table ntable rect cc-table"><div class="feltin"></div></div>`;
  html += at(bowlCx, bowlCy, `<div class="cc-bowlwrap" role="img" aria-label="どんぶり${diceShow.length ? '、サイコロの出目 ' + diceShow.join('・') : ''}" style="width:${D}px;height:${D}px" ${canRoll ? 'data-m="0"' : ''}>${ChinchiroTable.markup()}</div>`);
  // 席のパネル(自分以外は周囲、自分は下)
  const POS = mob
    ? { 2: [[280, 86]], 3: [[110, 100], [450, 100]], 4: [[106, 116], [280, 80], [454, 116]], 5: [[106, 166], [106, 74], [454, 74], [454, 166]], 6: [[103, 166], [103, 74], [280, 74], [457, 74], [457, 166]] }
    : { 2: [[450, 64]], 3: [[150, 110], [750, 110]], 4: [[140, 120], [450, 64], [760, 120]], 5: [[140, 130], [252, 64], [648, 64], [760, 130]], 6: [[136, 140], [228, 64], [450, 64], [672, 64], [764, 140]] };
  // ラウンドの最後の一振り: 精算の札を見せ終えるまで、席のチップ・役・親は振る前のままにし、止まったら最後の人の役だけ足す
  // (前は、サイコロが転がっている間にチップ数と親が次のラウンドの物に変わり、勝ち負けが先に分かった 2026-12-22)
  const was = lrJust && willAnim && ninePrev.board && ninePrev.board.kind === b.kind ? ninePrev.board : null;
  const sb = was ? { ...was, results: was.results.map((r, i) => i === la.seat ? lr.results[i] : r) } : b;
  // 席の光る枠も、サイコロが止まるまでは振っている人のまま(先に次の人へ移ると、役が決まったと分かってしまう)
  const turnSeat = rolling && la ? la.seat : sb.turn;
  const seatPanel = (seat) => {
    const res = sb.results[seat];
    const resDelay = rolling && la && seat === la.seat;
    // 結果ラベルはサイコロが完全に止まってから1拍置いて出す(目を見る間を取る)
    const resHtml = `<div class="cc-seat-res${resDelay ? ' delay' : ''}"${resDelay ? ` style="animation-delay:${Math.round(resultDelay)}ms"` : ''}>${res ? `${res.dice.map((v) => dieFace(v, mob ? 21 : 23)).join('')}<b class="cc-res-lab ${res.kind}">${esc(res.label)}</b>` : ''}</div>`;
    const avBg = seat === b.me ? '#FFC65C' : SEAT_COLORS[seat % SEAT_COLORS.length];
    const avFg = seat === b.me ? '#3A2616' : '#fff';
    return `<div class="cc3-seat${mob ? ' mob' : ''}${seat === turnSeat && !sb.reason ? ' turn' : ''}${sb.chips[seat] <= 0 ? ' dead' : ''}"><span class="cc3-av" style="background:${avBg};color:${avFg}">${esc(A.name(seat).slice(0, 1))}</span><div class="cc3-main"><div class="cc3-nm"><span class="cc3-nmt">${esc(A.name(seat))}</span><span class="cc2-oya${seat === sb.banker ? '' : ' off'}">親</span></div><div class="cc3-chips">チップ <b>${sb.chips[seat]}</b> 枚</div></div><div class="cc3-res">${resHtml}</div></div>`;
  };
  const positions = POS[b.n] || POS[4];
  for (let k = 1; k < b.n; k++) {
    const seat = (me + k) % b.n;
    const [x, y] = positions[k - 1];
    html += at(x, y, seatPanel(seat));
  }
  html += at(bowlCx, mob ? 806 : 490, `<div class="cc-me">${seatPanel(me)}</div>`);
  // ラウンド精算のパネル(最後の振りの目と全員の結果をゆっくり見せてから、間を置いてふわりと出す)
  if (lrJust && lr) {
    const bk = lr.results[lr.banker];
    const rows = lr.entries.map((e) => {
      const cr = lr.results[e.child];
      const flow = e.result === 'push' ? '<span class="cc-flow">精算なし</span>'
        : `<span class="cc-flow">${esc(A.name(e.from))} → ${esc(A.name(e.to))} <b>${e.amount} 枚</b></span>`;
      return `<div class="cc-entry"><span class="cc-entry-nm">${esc(A.name(e.child))}</span><span class="cc-entry-res ${cr ? cr.kind : ''}">${cr ? esc(cr.label) : '―'}</span>${flow}</div>`;
    }).join('');
    const instant = lr.instant === 'win' ? '<div class="cc-instant">親の即勝ち！</div>' : lr.instant === 'lose' ? '<div class="cc-instant">親の即負け</div>' : '';
    html += at(bowlCx, bowlCy, `<div class="cc-settle${settleDelay ? ' delay' : ''}"${settleDelay ? ` style="animation-delay:${Math.round(settleDelay)}ms"` : ''}><div class="cc-settle-t">第 ${lr.roundNo} ラウンド 精算</div>${instant}<div class="cc-entry banker"><span class="cc-entry-nm">親 ${esc(A.name(lr.banker))}</span><span class="cc-entry-res ${bk ? bk.kind : ''}">${bk ? esc(bk.label) : '―'}</span></div>${rows}</div>`);
  }
  if (holdDelay) A.anim(holdDelay / (A.speed || 1));
  stage(A, b, html, (d) => { if (canRoll && d.m === '0') A.play(0); });
  if (session) ChinchiroTable.mount(document.querySelector('.cc-bowlwrap'), session, () => {
    if (document.querySelector('.k-chinchiro')) A.redraw();
  }, lrJust ? 4800 : 700);
  // ボタンは消さずに常時表示し、自分の番でない時はグレーアウトする
  // 文言は「振る」で固定(前は「サイコロを振る」⇄「もう一度振る」で幅が伸び縮みしていた 2026-12-02 レビュー)
  A.acts([{ label: '振る', move: 0, cls: 'gold', enabled: canRoll }]);
}
window.RENDER.chinchiro = renderChinchiro;

// ================================================================ 共通フック(app.js / twelve.js から呼ばれる)
const NINE_STATUS = {
  coyote: (b) => b.done ? '' : b.currentBid > 0 ? '宣言するか「コヨーテ」か選んでください' : '宣言する数字を選んでください',
  liarsdice: (b) => b.done ? '' : b.currentBid ? '宣言を上げるか、ダウトしてください' : '最初の宣言をしてください',
  incangold: (b) => b.done ? '' : b.me >= 0 && !b.inCave[b.me] ? 'あなたは帰還済みです' : b.me >= 0 && b.decided[b.me] ? 'ほかの人の選択を待っています' : '進むか帰るか選んでください',
  take6: (b) => b.done ? '' : b.phase === 'rowPick' ? '引き取る列を選んでください' : b.me >= 0 && b.decided[b.me] ? 'ほかの人の選択を待っています' : '出すカードを1枚選んでください',
  blokus: (b) => b.finished ? '' : b.currentSeat === b.me ? '置くピースと場所を選んでください' : '',
  quoridor: (b) => b.me >= 0 && b.turn === b.me ? 'コマを進めるか、壁を置いてください' : '',
  chinchiro: (b) => b.reason ? '' : b.me >= 0 && b.turn === b.me ? (b.attempts > 0 ? `目なし… あと ${3 - b.attempts} 回振れます` : 'サイコロを振ってください') : '',
  battleship: (b) => {
    return '';   // 配置・攻撃とも、画面(盤・ドック・側板の札)で分かるので文は出さない
  },
  skull: (b) => b.done ? '' : {
    initial_place: '花かドクロを1枚伏せて置いてください',
    play_or_bid: '札を置くか、枚数を宣言してください',
    bidding: '宣言を上げるか、パスしてください',
    reveal: b.mustRevealOwn ? 'まず自分の山からめくってください' : 'めくる山を選んでください',
    discard_own: '失う札を選んでください',
  }[b.phase] || '',
};
const nineAimNth = (sel, i) => document.querySelectorAll(sel)[i] || null;
const NINE_AIM = {
  coyote: (b, mv, seat, q, button) => [button(mv === 0 ? /コヨーテ/ : /と宣言/) || q(`[data-piece="cy-card-${seat}"]`)],
  liarsdice: (b, mv, seat, q, button) => {
    const btn = mv === 0 ? button(/ダウト/) : mv === 1 ? button(/ジャスト/) : button(/と宣言/);
    if (btn) return [btn];
    const k = (seat - b.me + b.n) % b.n;
    return [k > 0 ? nineAimNth('.ld2-seat', k - 1) : q('.ld2-myseat')];
  },
  incangold: (b, mv, seat, q, button) => [button(mv === 1 ? /^進む$/ : /^帰る$/) || q(`[data-piece="ig-token-${seat}"]`)],
  take6: (b, mv, seat, q, button) => [q(`[data-piece="t6-back-${seat}"]`) || q(`[data-m="${mv}"]`)],
  blokus: (b, mv, seat, q) => [q(`[data-m="${mv}"]`)],
  quoridor: (b, mv, seat, q, button) => mv < 100 ? [q(`[data-qpawn="${seat}"]`), q(`[data-m="${mv}"]`)] : [q(`[data-m="${mv}"]`)],
  skull: (b, mv, seat, q, button) => {
    const topOf = (s) => q(`[data-piece="sk-${s}-${Math.max(0, (b.stacks[s] || []).length - 1)}"]`);
    if (mv === 100 || mv === 101) return [q(`[data-m="${mv}"]`) || topOf(seat)];
    if (mv >= 200) return [q(`[data-m="${mv}"]`) || topOf(mv - 200)];
    if (mv === 0) return [button(/パス/) || topOf(seat)];
    if (mv === 300 || mv === 301) return [button(/を捨てる/) || topOf(seat)];
    return [button(/枚で宣言/) || topOf(seat)];
  },
};
const NINE_IDS = new Set(['coyote', 'skull', 'liarsdice', 'incangold', 'take6', 'blokus', 'quoridor', 'battleship', 'chinchiro']);
window.NINE_HAS = (id) => NINE_IDS.has(id);
window.NINE_STATUS = (b) => (NINE_STATUS[b.kind] ? NINE_STATUS[b.kind](b) : '');
window.NINE_AIM = (b, mv, seat, q, button) => (NINE_AIM[b.kind] ? NINE_AIM[b.kind](b, mv, seat, q, button) : []);
})();
