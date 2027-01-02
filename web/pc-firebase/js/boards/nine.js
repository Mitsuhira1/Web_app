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
  const core = isMob() && !mobV() && { quoridor: 540, take6: 740 }[s.dataset.game];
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
    if (!/^(coyote|skull)$/.test(b.kind)) wrap.querySelectorAll('[data-piece]').forEach((node) => {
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

// ---- 札を手で運ぶ動き(コヨーテ・スカル)。from = 場面の中の { x, y }(中心)。行き過ぎず、着く前に遅くなる。影は濃さだけ動かす
const hndEase = (t) => 1 - Math.pow(1 - t, 2.8);
function carry(node, from, to, A, { ms = 420, delay = 0, rot = 0, s0 = 1, lift = .14, fade = 0, flip = null } = {}) {
  if (!node || !from || !to || A.reduce) return 0;
  const N = 18, dx = from.x - to.x, dy = from.y - to.y, fr = [], T = { duration: ms * A.speed, delay: delay * A.speed, fill: 'backwards' };
  for (let i = 0; i <= N; i++) {
    const t = i / N, p = hndEase(t), u = Math.sin(Math.PI * Math.min(1, t * 1.12)), f = { offset: t, transform: `translate3d(${(dx * (1 - p)).toFixed(2)}px,${(dy * (1 - p)).toFixed(2)}px,0) rotate(${(rot * (1 - p)).toFixed(2)}deg) scale(${((s0 + (1 - s0) * p) * (1 + lift * Math.max(0, u))).toFixed(4)})` };
    if (fade) f.opacity = Math.min(1, t * fade); fr.push(f);
  }
  const a = node.animate(fr, T), sh = document.createElement('s'); sh.className = 'cy3-lift'; node.append(sh);
  sh.animate([0, .25, .5, .75, 1].map((t) => ({ opacity: Math.max(0, Math.sin(Math.PI * Math.min(1, t * 1.12))) })), T);
  const host = node.closest('.anchor'); if (host) host.style.zIndex = 9;
  const off = () => { sh.remove(); if (host) host.style.zIndex = ''; }; a.finished.then(off, off);
  if (flip) turnOver(node, flip, A, { ms: ms * .62, delay: delay + ms * .3, hop: 0 });
  A.anim(delay + ms); return delay + ms;
}
// その場で裏返す: 上に載せた「前の面」を半分まで回し、そこで下の面に替わる。中の絵だけを回すので、運ぶ動きと重ねてよい
function turnOver(node, was, A, { ms = 420, delay = 0, hop = 10 } = {}) {
  if (!node || A.reduce) return 0;
  const face = node.firstElementChild, cover = document.createElement('span'), T = { duration: ms * A.speed, delay: delay * A.speed, fill: 'both' };
  cover.className = 'cy3-cover'; cover.innerHTML = was; node.append(cover);
  const mv = (y, x) => ({ transform: `perspective(700px) translateY(${y}px) rotateY(${x}deg)` });
  const c = cover.animate([{ ...mv(0, 0), easing: 'cubic-bezier(.5,0,.9,.6)' }, { ...mv(-hop, 90), offset: .5 }, mv(-hop, 90)], T);
  const a = face.animate([mv(-hop, -90), { ...mv(-hop, -90), offset: .5, easing: 'cubic-bezier(.1,.5,.4,1)' }, mv(0, 0)], T);
  const off = () => { cover.remove(); a.cancel(); }; c.finished.then(off, off);
  A.anim(delay + ms); return delay + ms;
}
// 片付けで出ていく札(描き直した後の盤に、絵だけを置いて動かす)
function ghost(scene, html, d, h, from, to, A, { ms = 420, delay = 0, rot = 0, s1 = .8 } = {}) {
  const g = document.createElement('div'); g.className = 'cy3-ghost'; g.style.cssText = `left:${from.x - d / 2}px;top:${from.y - h / 2}px;width:${d}px;height:${h}px`; g.innerHTML = html; scene.append(g);
  const k = (p, o) => ({ transform: `translate3d(${((to.x - from.x) * p).toFixed(1)}px,${((to.y - from.y) * p).toFixed(1)}px,0) rotate(${(rot * p).toFixed(1)}deg) scale(${1 + (s1 - 1) * p})`, opacity: o });
  const a = g.animate([k(0, 1), { ...k(.78, 1), offset: .72 }, k(1, 0)], { duration: ms * A.speed, delay: delay * A.speed, easing: 'cubic-bezier(.45,.05,.55,1)', fill: 'both' });
  const off = () => g.remove(); a.finished.then(off, off); A.anim(delay + ms);
}
const hndScene = () => { const w = document.getElementById('boardwrap'); return w && w.querySelector('.nine-scene'); };
/** 場面の大きさを決めて描く */
const sized = (size, fn) => { nineSizeOverride = size; try { return fn(); } finally { nineSizeOverride = null; } };
// 前に描いた時のこと(ラウンドの変わり目・宣言の変わり目を見つける)
let cyWas = null, skWas = null;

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
    5: [[104, 156], [280, 156], [456, 156], [104, 328], [456, 328]],
  } : {
    1: [[400, 102]],
    2: [[206, 140], [594, 140]],
    3: [[176, 244], [400, 102], [624, 244]],
    4: [[170, 356], [246, 108], [554, 108], [630, 356]],
    5: [[162, 358], [206, 118], [400, 96], [594, 118], [638, 358]],
  })[opps.length] || [];
  const oppW = mob ? (many ? 88 : opps.length === 4 ? 100 : 116) : [0, 118, 118, 114, 110, 100][opps.length], myW = mob ? 142 : 120;
  const lives = (i) => `<span class="cy3-lives" data-lives="${i}">${Array.from({ length: b.maxLives }, (_, k) => `<i${k < b.lives[i] ? '' : ' class="off"'}></i>`).join('')}</span>`;
  const seat = (i, x, y, w) => {
    const dead = !b.alive[i], turn = i === b.turn && !b.done;
    return at(x, y, `<div class="cy3-seat${dead ? ' dead' : ''}">${cyCard(dead ? null : b.cards[i], w, 'cy-card-' + i)}</div>`) +
      at(x, y + w * .7 + (mob ? 20 : 17), `<div class="cy3-name${turn ? ' turn' : ''}${dead ? ' dead' : ''}"><b>${esc(A.name(i))}</b>${lives(i)}</div>`);
  };
  const [cx, cy] = mob ? [280, many ? 466 : 400] : [400, 272], [mx, my] = mob ? [280, 644] : [400, 436];
  let html = `<div class="cy3-rug${mob ? ' v' : ''}"></div>`;
  opps.forEach((i, k) => { html += seat(i, slotList[k][0], slotList[k][1], oppW); });
  html += at(mob ? 456 : 508, many && mob ? 506 : cy, `<div class="cy3-deck" data-deck>${[2, 1, 0].map((k) => `<span style="left:${k * 2}px;top:${k * 2}px">${cyCard({ hidden: true }, mob ? 68 : 56)}</span>`).join('')}</div>`);
  if (b.currentBid > 0) {
    const k = opps.indexOf(b.lastBidder), [tx, ty] = k < 0 ? [mx, my] : slotList[k] || [cx, 0];
    const W = mob ? 150 : 124, H = mob ? 104 : 84;
    html += at(cx, cy, `<div class="cy3-say">${CoyoteArt.balloon(W, H, tx - cx, ty - cy)}<b>${b.currentBid}</b></div>`);
    const before = b.bidHistory.slice(mob ? -5 : -4, -1).map((h) => h.bid);
    if (before.length) html += at(mob ? 98 : 270, cy, `<div class="cy3-before">${before.map((v) => `<s>${v}</s>`).join('')}</div>`);
  }
  if (b.me >= 0) html += seat(b.me, mx, my, myW);
  else html += at(mx, my, note('観戦中(全員のカードは見えません)'));
  const lr = b.lastRound; let show = '';
  if (lr && ninePrev && ninePrev.handle === A.handle && ninePrev.lr !== lr.roundNo) {
    const cards = lr.cards.map((c, i) => c ? `<div class="cy3-rcell${i === lr.loser ? ' lose' : ''}" data-rc="${i}">${cyCard(c, mob ? 72 : 84)}<span>${esc(A.name(i))}</span></div>` : '').join('');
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
  const spots = new Map(opps.map((i, k) => [i, slotList[k]])); if (b.me >= 0) spots.set(b.me, [mx, my]);
  const old = cyWas && cyWas.h === A.handle && b.me === cyWas.me ? cyWas : null;
  sized(mob ? { w: 560, h: 880 } : { w: 800, h: 560 }, () => stageReveal(A, b, html, show, tapMove(A)));
  if (ninePrev) ninePrev.lr = lr ? lr.roundNo : ninePrev.lr;
  const laid = cyMotion(A, b, { show: !!show, old, spots, deck: [mob ? 456 : 508, many && mob ? 506 : cy], bub: [cx, cy], lr });
  cyWas = { h: A.handle, me: b.me, round: show && !A.reduce ? old && old.round : b.roundNo, bid: b.currentBid, laid };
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
// 動き: 山札から 1 枚ずつ配る(自分の札は伏せたまま額へ)/ 宣言は言った人の方から出る / 公開は、みんなの札が席から真ん中へ集まり、自分の札だけ裏返る
function cyMotion(A, b, { show, old, spots, deck, bub, lr }) {
  const scene = hndScene(); if (!scene || A.reduce) return;
  const P = ([x, y]) => ({ x, y });
  if (show) {
    const box = scene.querySelector('.cy3-reveal'), Z = scene.getBoundingClientRect().width / +scene.dataset.w, o = scene.getBoundingClientRect();
    if (!box || !Z) return; scene.querySelector('.nine-was')?.classList.add('open'); const laid = [];
    [...box.querySelectorAll('[data-rc]')].forEach((cell, k) => {
      const i = +cell.dataset.rc, c = cell.firstElementChild, r = c.getBoundingClientRect(), s = spots.get(i), to = { x: (r.left + r.width / 2 - o.left) / Z, y: (r.top + r.height / 2 - o.top) / Z }; laid.push({ at: to, w: c.offsetWidth, html: c.outerHTML }); if (!s) return;
      carry(c, P(s), to, A, { ms: 430, delay: k * 35, s0: 1.3, lift: .1, flip: i === b.me ? CoyoteArt.back : null });
    });
    return laid;
  }
  if (old ? old.round !== b.roundNo : A.view.moves === 0) { // 配る
    if (old && old.laid) old.laid.forEach((c, i) => ghost(scene, c.html, c.w, c.w * 1.4, c.at, { x: -60, y: deck[1] - 20 + i * 8 }, A, { ms: 380, delay: i * 25, rot: -14, s1: .9 })); // 前のラウンドの札は左へ片付ける
    let k = old && old.laid ? 3 : 0; const first = b.turn >= 0 ? b.turn : 0;
    for (let j = 0; j < b.n; j++) { const i = (first + j) % b.n, c = scene.querySelector(`[data-piece="cy-card-${i}"]`), s = spots.get(i); if (!c || !s || !b.alive[i]) continue; carry(c, P(deck), P(s), A, { ms: 430, delay: k * 85, rot: s[0] < deck[0] ? 24 : -24, s0: .5, lift: .12, flip: i === b.me ? null : CoyoteArt.back }); if (k < 6) A.sfx('DEAL', k * 85, { volume: .6 }); k++; }
    if (old && lr && lr.loser >= 0) { const e = scene.querySelector(`[data-lives="${lr.loser}"] i.off`); if (e) e.animate([{ transform: 'scale(2.1)', background: '#D9A046', opacity: 1 }, { transform: 'none', background: 'transparent', opacity: .55 }], { duration: 620 * A.speed, easing: 'ease-in' }); }
  } else if (old && b.currentBid > 0 && old.bid !== b.currentBid) {
    const e = scene.querySelector('.cy3-say'), s = spots.get(b.lastBidder) || bub, dx = (s[0] - bub[0]) * .45, dy = (s[1] - bub[1]) * .45;
    if (e) { e.animate([{ transform: `translate(${dx}px,${dy}px) scale(.35)`, opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }], { duration: 260 * A.speed, easing: 'cubic-bezier(.2,.8,.3,1)' }); A.anim(260); }
  }
}
window.RENDER = window.RENDER || {};
window.RENDER.coyote = renderCoyote;

// ================================================================ スカル
// 木のテーブルに、席の色の布を敷いて、丸い札を伏せて置いた形(2026-12-22 作り直し。前は紺の台に金の光る枠)。
// 札の絵は js/boards/skull-cards.js、布は assets/skull/(机の木にじかに敷く)、見た目は css/twelve.css の .sk3-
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
    2: [[140, 126], [620, 126]],
    3: [[104, 196], [380, 92], [656, 196]],
    4: [[86, 224], [266, 84], [494, 84], [674, 224]],
    5: [[78, 238], [214, 78], [380, 78], [546, 78], [682, 238]],
  })[n] || [];
  const oppS = (mob ? { 2: 190, 3: 166, 4: 128, 5: 148 } : { 2: 206, 3: 176, 4: 156, 5: 142 })[n] || 150;
  const [mx, my, myS] = mob ? [280, 556, 290] : [494, 404, 218];
  const [cx, cy] = mob ? [280, n === 5 ? 286 : 318] : [380, n === 2 ? 150 : 238];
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
    const clothBg = BOARDART.FINE ? `url(assets/skull/cloth-${i % 6}${BOARDART.FINE}.webp),url(assets/skull/cloth-${i % 6}.webp)` : `url(assets/skull/cloth-${i % 6}.webp)`;
    return at(x, y, `<div class="sk3-cloth${b.alive[i] ? '' : ' dead'}" style="width:${s}px;height:${s}px;background-image:${clothBg}">${canTurn ? moveBtn(A, 200 + i, pile, `${A.name(i)} の山をめくる`, 'sk3-turnbtn') : pile}</div>`) +
      (b.passed[i] && b.phase === 'bidding' ? at(x, y - s / 2 + 6, '<span class="sk3-pass">パス</span>') : '') +
      at(x, y + s / 2 + (mob ? 18 : 15), `<div class="cy3-name sk3-name${turn ? ' turn' : ''}${b.alive[i] ? '' : ' dead'}${mine ? ' mine' : ''}"><b>${esc(A.name(i))}</b><span class="sk3-pts">${pts}</span></div>`);
  };
  let html = '';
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
    const hand = [...Array(b.myHand.flowers).fill(0), ...Array(b.myHand.skulls).fill(1)], d = dOf(myS), step = mob ? 130 : 110;
    const x0 = 280 - step * (hand.length - 1) / 2, seen = [0, 0]; // PC は布の左に 2 枚ずつ 2 段
    hand.forEach((c, k) => {
      const one = skDisc(b.me, c, d, '', `sk-hand-${c}-${seen[c]++}`);
      const [hx, hy] = mob ? [x0 + k * step, 800] : [212 + (k % 2) * step, hand.length > 2 ? 350 + (k >> 1) * step : 404];
      html += at(hx, hy, placing && A.view.toMove === b.me ? moveBtn(A, 100 + c, one, c === 0 ? '花を置く' : 'ドクロを置く', 'sk3-handbtn') : one);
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
  const prev = ninePrev && ninePrev.handle === A.handle && ninePrev.moves + 1 === A.view.moves && !A.reduce ? ninePrev : null, old = skWas && skWas.h === A.handle && skWas.me === b.me ? skWas : null;
  sized(mob ? { w: 560, h: 880 } : { w: 760, h: 560 }, () => stageReveal(A, b, html, show, tapMove(A)));
  const home = new Map(opps.map((i, k) => [i, slots[k]])); home.set(me, [mx, my]);
  let laid = null; if (prev || (old && old.round !== b.roundNo)) laid = skMotion(A, b, { prev, old, home, s: oppS, d: [dOf(oppS), dOf(myS)], c: [cx, cy], show: !!show, lr });
  if (ninePrev) ninePrev.lr = lr ? lr.roundNo : ninePrev.lr;
  skWas = show && !A.reduce ? old && { ...old, laid } : { h: A.handle, me: b.me, round: b.roundNo, bid: b.currentBid, stacks: b.stacks, hand: b.myHand, rev: b.revealedCount };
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
// 動き: 手札をつまんで布に伏せる / めくる / 宣言は言った人の方から出る / 結果は、めくった札が布から集まる / 次のラウンドは、場の札がそれぞれの手もとへ帰り、失った札は裏のまま机の外へ出る
function skMotion(A, b, { prev, old, home, s, d, c: [cx, cy], show, lr }) {
  const scene = hndScene(); if (!scene || A.reduce) return;
  // 席の外側(画面のふちの方)。相手の札はここから出て、ここへ帰る
  const rim = (i) => { const [x, y] = home.get(i), W = +scene.dataset.w, H = +scene.dataset.h, dx = x - W / 2, dy = y - H / 2, L = Math.hypot(dx, dy) || 1; return { x: x + dx / L * s * .8, y: y + dy / L * s * .8 }; };
  const size = (i) => d[i === b.me ? 1 : 0], Z = scene.getBoundingClientRect().width / +scene.dataset.w, o = scene.getBoundingClientRect();
  if (show) {
    const box = scene.querySelector('.sk3-reveal'), seq = lr.revealedSeq || [], left = {}, laid = new Map(); if (!box || !Z || !prev) return;
    [...box.querySelectorAll('.sk3-disc')].forEach((e, k) => {
      const q = seq[k], i = q.seat ?? q.player ?? q.owner; if (i == null) return; const st = (old && old.stacks[i]) || [], j = st.length - 1 - (left[i] = (left[i] ?? -1) + 1), from = prev.boxes.get(`sk-${i}-${j}`), r = e.getBoundingClientRect(); if (!from) return; const src = scene.querySelector(`.nine-was [data-piece="sk-${i}-${j}"]`); if (src) src.style.visibility = 'hidden';
      const to = { x: (r.left + r.width / 2 - o.left) / Z, y: (r.top + r.height / 2 - o.top) / Z, w: e.offsetWidth }; laid.set(`${i}-${j}`, { ...to, html: SkullArt.face[q.card] });
      carry(e, from, to, A, { ms: 430, delay: Math.min(300, k * 40), s0: size(i) / e.offsetWidth, lift: .1, flip: st[j] && !st[j].revealed ? SkullArt.back[i % 6] : null });
    });
    return laid;
  }
  if (old && old.round !== b.roundNo) { // 片付け
    let k = 0; const boxes = prev ? prev.boxes : new Map();
    old.stacks.forEach((st, i) => (st || []).forEach((c, j) => { // 結果の紙に並んだ札は、そこから帰る
      const l = old.laid && old.laid.get(`${i}-${j}`), from = l || boxes.get(`sk-${i}-${j}`), w = l ? l.w : size(i); if (!from || (i === b.me && !l)) return;
      const to = i === b.me ? { x: home.get(i)[0], y: home.get(i)[1] } : rim(i);
      ghost(scene, `<span class="sk3-disc" style="width:${w}px;height:${w}px">${l ? l.html : SkullArt.back[i % 6]}</span>`, w, w, from, to, A, { ms: 420, delay: k++ * 28, s1: size(i) / w });
    }));
    const [mx, my] = home.get(b.me >= 0 ? b.me : 0), had = [old.hand ? old.hand.flowers : 9, old.hand ? old.hand.skulls : 9]; let n = 0;
    scene.querySelectorAll('[data-piece^="sk-hand-"]').forEach((e) => { const [, , c, j] = e.dataset.piece.split('-').map(Number), to = pieceSpot(e, scene); if (to && j >= had[c]) carry(e, { x: mx, y: my }, to, A, { ms: 420, delay: 60 + n++ * 45 }); });
    if (lr && !lr.success && lr.challenger != null) { const i = lr.challenger, p = home.get(i); if (p) ghost(scene, `<span class="sk3-disc" style="width:${size(i)}px;height:${size(i)}px">${SkullArt.back[i % 6]}</span>`, size(i), size(i), { x: p[0], y: p[1] }, { x: p[0] + (cx - p[0]) * .7, y: p[1] + (cy - p[1]) * .7 }, A, { ms: 620, delay: 160, rot: 60, s1: .45 }); }
    A.sfx('CARD', 40, { volume: .6 }); return;
  }
  if (!prev) return;
  let n = 0;
  scene.querySelectorAll('[data-piece^="sk-"]').forEach((node) => {
    const key = node.dataset.piece, [, seat, j] = key.split('-'), to = pieceSpot(node, scene); if (!to) return;
    const from = prev.boxes.get(key);
    if (seat === 'hand') { if (from && Math.hypot(from.x - to.x, from.y - to.y) > 3) carry(node, from, to, A, { ms: 260, lift: .02 }); return; }
    const st = b.stacks[seat], now = st[j], was = ((old && old.stacks[seat]) || [])[j];
    if (!was) { // 今置いた札
      let at0 = null, mine = +seat === b.me; if (mine) { const c = now.card, h = old && old.hand, k = h ? (c === 0 ? h.flowers : h.skulls) - 1 : 0; at0 = prev.boxes.get(`sk-hand-${c}-${k}`); }
      carry(node, at0 || rim(+seat), to, A, { ms: 430, rot: mine ? 0 : +seat % 2 ? 50 : -50, fade: at0 ? 0 : 5, flip: mine ? SkullArt.face[now.card] : null }); A.land(330);
    } else {
      if (from && Math.hypot(from.x - to.x, from.y - to.y) > 1.5) carry(node, from, to, A, { ms: 300, lift: 0 }); // 山が広がる・寄る
      if (now.revealed && !was.revealed) { turnOver(node, SkullArt.back[seat % 6], A, { ms: 460, delay: Math.min(500, n++ * 130), hop: 14 }); }
    }
  });
  if (old && b.currentBid > 0 && old.bid !== b.currentBid) {
    const e = scene.querySelector('.cy3-say'), p = home.get(b.challenger) || [cx, cy];
    if (e) { e.animate([{ transform: `translate(${(p[0] - cx) * .45}px,${(p[1] - cy) * .45}px) scale(.35)`, opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }], { duration: 260 * A.speed, easing: 'cubic-bezier(.2,.8,.3,1)' }); A.anim(260); }
  }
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
// 名札・側板・次の宣言の欄・ボタン(平面の盤と、立体の盤 t3-liars.mjs で共通)。revealing = 直前のラウンドを見せている間
function ldUi(b, A, revealing) {
  prep(A);
  const mob = mobV();
  const me = Math.max(0, b.me);
  const legalBids = [...new Set(A.view.legal || [])].filter((m) => m >= 100);
  const minBidMove = legalBids.length ? Math.min(...legalBids) : 0;
  const selOk = A.sel && A.sel.kind === 'liarsdice' && A.sel.moves === A.view.moves;
  let qty, face;
  if (legalBids.length && !revealing) {
    qty = selOk ? A.sel.qty : Math.floor((minBidMove - 100) / 10);
    face = selOk ? A.sel.face : (minBidMove - 100) % 10;
    if (!A.legal.has(100 + qty * 10 + face)) {
      const sameFace = legalBids.filter((m) => (m - 100) % 10 === face);
      if (sameFace.length) qty = Math.floor((Math.min(...sameFace) - 100) / 10);
      else { qty = Math.floor((minBidMove - 100) / 10); face = (minBidMove - 100) % 10; }
    }
  } else {
    // 自分の番でない時も欄の形を変えないよう、今の宣言の「次」を薄く出しておく
    const cb = revealing ? b.lastRound.bid : b.currentBid;
    face = cb ? cb.face : 2;
    qty = cb ? cb.qty + 1 : 1;
  }
  // 側板: 全員同じ形(「ダイス」+残りの数の四角 5 つ)
  A.strip(A.view.seats.map((s, i) => `<div class="pl${A.view.toMove === i && !A.view.outcome ? ' turn' : ''}">${avFor(A, b, i)}<span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">${!b.alive[i] ? '脱落' : isMob() ? `ダイス <span class="snum">${b.diceCounts[i]}</span>` : `ダイス${ldSlots(b.diceCounts[i], 'ld3-sslots')}`}</span></span></div>`).join(''));
  A.round(`ラウンド ${b.roundNo}`);
  const sd = (v) => `<span class="ld3-sdie">${ldDie(v, 18, { shadow: false })}</span>`;
  const hist = (b.bidHistory || []).slice(-6).map((h, i, arr) => `<div class="${i === arr.length - 1 ? 'now' : ''}"><span>${esc(A.name(h.seat))}</span>${sd(h.face)}<b>× ${h.qty}</b></div>`).join('');
  A.side(`<div class="ld3-side"><div class="kv"><span>場のダイス</span><b class="num">${b.totalDice} 個</b></div><div class="kv"><span>1 の目</span><b>${b.wildOnes ? 'ワイルド' : '通常'}</b></div>${hist && !isMob() ? `<h4>このラウンドの宣言</h4><div class="hist">${hist}</div>` : ''}</div>`);
  // 次の宣言(目と個数を 1 本の欄に)。自分の番でない時も消さずに薄く
  const qtys = legalBids.filter((m) => (m - 100) % 10 === face).map((m) => Math.floor((m - 100) / 10));
  const canPick = A.canPlay && legalBids.length > 0 && !revealing;
  const faces = [1, 2, 3, 4, 5, 6].map((f) => {
    const ok = canPick && legalBids.some((m) => (m - 100) % 10 === f);
    return control(ldDie(f, mob ? 34 : 32, { shadow: false }), `data-ldface="${f}"`, `${f} の目を選ぶ`, ok, `ld3-face${f === face ? ' sel' : ''}${ok ? '' : ' no'}`);
  }).join('');
  const minus = control('−', 'data-a="ldq-"', '個数を減らす', canPick && qty > Math.min(...qtys), 'ld3-step');
  const plus = control('＋', 'data-a="ldq+"', '個数を増やす', canPick && qty < Math.max(...qtys), 'ld3-step');
  const inner = `<span class="lb">次の宣言</span><div class="faces">${faces}</div><span class="sep"></span><div class="qty">${minus}<b>${qty}</b><span class="u">個</span>${plus}</div>`;
  const tap = (d) => {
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
  };
  const acts = () => {
    // ボタンは消さずに常時表示し、自分の番でない時はグレーアウトする
    A.acts([
      { label: 'ダウト!', move: 0, cls: 'danger', enabled: !revealing && !!(b.canDoubt && A.legal.has(0)) },
      { label: 'ジャスト!', move: 1, enabled: !revealing && !!(b.canExact && A.legal.has(1)) },
      { label: isMob() ? '宣言' : `${face} が ${qty} 個と宣言`, move: 100 + qty * 10 + face, cls: 'gold', enabled: canPick && A.legal.has(100 + qty * 10 + face) },
    ]);
  };
  return { mob, me, canPick, inner, tap, acts };
}
window.LIARS = { ui: ldUi, cups: LD_CUPS, slots: ldSlots, die: ldDie };
// ---- 平らな盤(立体が使えない時)の動き(2027-01-02)。コップとサイコロを、盤の形に切り取った 1 枚の層に置き、1 本の時計で動かす(途中で描き直しても、その時刻から続く)
// F = { h, mob, me, n, lr, bids, shook, kind, t0, sp, end, items, keep }。items = [{ html, z, k: [[時刻, x, y, 傾き, 見える, 速さの形], …] }](時刻はふつうの速さのミリ秒、場所は盤の座標)
let ldF = null, ldFit = null; // ldFit = 盤の下の余り。初めて描く時は、まわりの欄がまだ無くて高く測れるので、描き終わってから測り直し、違えば画面に出る前に描き直す
const ldClack = (kind, k, r = 1) => { try { sfx.chinchiroImpact({ kind, strength: k, rate: r * (.97 + Math.random() * .06) }); } catch { /* 音なしでも進む */ } };
const ldOver = (F) => performance.now() - F.t0 >= F.end * F.sp;
function ldFly(F) {
  const sc = document.querySelector('#boardwrap .nine-scene'); if (!sc || !F.items || (ldOver(F) && !F.keep)) return;
  const L = document.createElement('div'), at = F.t0 - performance.now(); L.className = 'ld2-fly'; sc.classList.add('ld2-busy');
  for (const it of F.items) {
    const d = document.createElement('div'), K = it.k, f = (q, t) => ({ offset: Math.max(0, Math.min(1, t / F.end)), transform: `translate(${q[1].toFixed(1)}px,${q[2].toFixed(1)}px) translate(-50%,-50%) rotate(${q[3]}deg)`, opacity: q[4], easing: q[5] || 'linear' }), k = [];
    d.innerHTML = it.html; d.style.zIndex = it.z || 0; L.append(d);
    K.forEach((q, n) => { if (!n && q[0] > 0) k.push(f(q, 0)); if (n && K[n - 1][4] !== q[4]) k.push({ ...f(q, q[0]), opacity: K[n - 1][4] }); k.push(f(q, q[0])); }); const z = K[K.length - 1]; if (z[0] < F.end) k.push(f(z, F.end));
    d.animate(k, { duration: F.end * F.sp, delay: at, fill: 'both' });
  }
  sc.append(L);
}
/** 伏せたまま振る: 1 秒に約 4 回。k に足して、終わりの時刻を返す */
function ldShake(k, t, x, y, amp, ms, hz) { for (let u = 30; u < ms; u += 30) { const e = Math.min(1, u / 90) * Math.min(1, (ms - u) / 120), f = Math.PI * 2 * hz * u / 1000; k.push([t + u, x + Math.sin(f) * amp * e, y - Math.abs(Math.cos(f)) * amp * .05 * e, +(Math.cos(f) * 3.2 * e).toFixed(2), 1]); } k.push([t + ms, x, y, 0, 1, 'ease-out'], [t + ms + 60, x, y - amp * .16, 0, 1, 'ease-in'], [t + ms + 120, x, y, 0, 1]); return t + ms + 120; }
/** コップの中に集まったサイコロの場所(1 辺 = 1) */
const ldHeap = (n, i, r) => { const a = r * 6.3 + i / n * Math.PI * 2, R = n < 2 ? 0 : n < 4 ? .46 : .6; return [Math.cos(a) * R, Math.sin(a) * R * .62, Math.round(((r * 7919 + i * 137) % 70) - 35)]; };

function renderLiarsdice(b, A) {
  // 直前のラウンドの公開(ダウト/ジャストの直後だけ)
  const lr = b.lastRound, now = performance.now(), sp = A.speed || 1, calm = A.reduce, mob0 = mobV(), me0 = Math.max(0, b.me), bids = (b.bidHistory || []).length, gate = !!document.getElementById('passgate');
  const F0 = ldF && ldF.h === A.handle && ldF.mob === mob0 && ldF.me === me0 && ldF.n === b.n ? ldF : null, seat = window.T3D && window.T3D.away ? window.T3D.away() : 0, R0 = !F0 && ldF && ldF.h !== A.handle && ldF.seat === seat && ldF.mob === mob0 && ldF.me === me0 && ldF.n === b.n && !A.view.moves && !calm && !document.hidden ? ldF : null /* もう一度: 前の対局 */, going = !!(F0 && F0.kind === 'open' && F0.mv === A.view.moves && (now < F0.until || F0.keep)), news = !going && !!(F0 && lr && lr.roundNo !== F0.lr), revealing = going || news;
  const { mob, me, canPick, inner, tap, acts } = ldUi(b, A, revealing);
  const opps = [];
  for (let k = 1; k < b.n; k++) opps.push((me + k) % b.n);
  // 相手の席(上に横一列。スマホで 4 人以上は 2 段)
  const pos = (i, k) => {
    if (!mob) { const sp = Math.min(280, 820 / k); return [450 + (i - (k - 1) / 2) * sp, 22]; }
    if (k <= 3) { const sp = Math.min(180, 520 / k); return [280 + (i - (k - 1) / 2) * sp, 16]; }
    const top = Math.ceil(k / 2), row = i < top ? 0 : 1, j = row ? i - top : i, n2 = row ? k - top : top;
    return [280 + (j - (n2 - 1) / 2) * 170, row ? 204 : 12];
  };
  const match = (v, bid) => bid && (v === bid.face || (b.wildOnes && v === 1 && bid.face !== 1)), ROT = [-6, 4, -3, 7, -2], ROT0 = [-5, 3, -2, 4, -3];
  let html = `<div class="ld3-wood${mob ? ' mob' : ''}"></div>`;
  const cupW = mob ? (opps.length >= 4 ? 64 : 96) : 92, cupH = cupW * 1.05, ds = mob ? (opps.length >= 3 ? 27 : 32) : 34, dg = mob ? 3 : 5;
  const lost = (s) => revealing && (lr.losers || []).includes(s), SH = (ds1, own) => own ? -ds1 * .26 : ds1 * .4; // 数えた目を、前へ引き出す長さ
  opps.forEach((seat, i) => {
    const [x, y] = pos(i, opps.length);
    let body;
    if (revealing && lr.allDice[seat] && lr.allDice[seat].length) body = `<div class="ld3-shown" style="height:${cupH.toFixed(0)}px;gap:${dg}px">${lr.allDice[seat].map((v, j) => `<span${match(v, lr.bid) ? ` style="translate:0 ${SH(ds).toFixed(1)}px"` : ''}>${ldDie(v, ds, { rot: ROT[j % 5] })}</span>`).join('')}</div>`;
    else body = `<div class="ld3-cup"${b.alive[seat] ? '' : ' style="visibility:hidden"'}>${ldCup(cupW, LD_CUPS[seat % LD_CUPS.length])}</div>`;
    const turn = !revealing && seat === b.turn && !b.done;
    html += `<div class="ld2-seat${b.alive[seat] || revealing ? '' : ' out'}${turn ? ' turn' : ''}" style="left:${x.toFixed(0)}px;top:${y}px" data-public-seat="${seat}">${body}${ldSlots(revealing && !calm ? (lr.allDice[seat] || []).length : b.diceCounts[seat])}<div class="ld3-nm">${esc(A.name(seat))}</div></div>`;
    // 今の宣言は、言った人のカップの横に吹き出しで
    if (!revealing && b.currentBid && b.lastBidder === seat) {
      const right = x > (mob ? 380 : 640);
      if (mob) { html += `<div class="ld3-bubble t" style="left:${Math.min(478, Math.max(82, x)).toFixed(0)}px;--ax:${(x - Math.min(478, Math.max(82, x))).toFixed(0)}px;top:${(y + cupW * 1.05 + 62).toFixed(0)}px">${ldDie(b.currentBid.face, 30, { shadow: false })}<span class="x">×</span><span class="q">${b.currentBid.qty}</span><span class="u">個</span></div>`; return; }   // スマホは隣のカップが近いので、名前の下に出す
      html += `<div class="ld3-bubble ${right ? 'r' : 'l'}" style="${right ? `right:${((mob ? 560 : 900) - x + cupW / 2 + 12).toFixed(0)}px` : `left:${(x + cupW / 2 + 12).toFixed(0)}px`};top:${y + cupW * .28}px">${ldDie(b.currentBid.face, mob ? 30 : 34, { shadow: false })}<span class="x">×</span><span class="q">${b.currentBid.qty}</span><span class="u">個</span></div>`;
    }
  });
  // 自分: 革の受け皿に 5 個。開けたカップは左に倒しておく(スマホは場所が無いので、盤の左の外)
  const measure = () => { const w = document.getElementById('boardwrap'); return mob && w && w.clientWidth > 40 ? clamp(560 * (w.clientHeight - 10) / (w.clientWidth - 10) - (opps.length >= 4 ? 660 : 620), 0, 260) : 0; }, fk = [innerWidth, innerHeight, b.n, A.isOnline ? 1 : 0].join(), known = !!ldFit && ldFit.k === fk, room = known ? ldFit.room : measure(), F9 = ldF;
  const T = mob ? { x: 280, y: Math.round((opps.length >= 4 ? 370 : 330) + room * .5), w: 480, d: 70 } : { x: 450, y: 322, w: 440, d: 62 };
  const myDice = revealing ? (lr.allDice[me] || []) : (b.myDice || []);
  const bidNow = revealing ? lr.bid : b.currentBid, MC = { w: mob ? 176 : 146, x: mob ? -110 : T.x - T.w / 2 - 82, y: T.y + 2 }, myCup = ldCup(MC.w, LD_CUPS[me % LD_CUPS.length]);
  html += `<div class="ld3-tray" style="left:${T.x - T.w / 2}px;top:${T.y - 56}px;width:${T.w}px"></div>`;
  if (!mob && myDice.length) html += `<div class="ld3-mycup" style="left:${MC.x}px;top:${MC.y}px">${myCup}</div>`;
  html += `<div class="ld2-myseat" style="left:${T.x}px;top:${T.y}px">${myDice.map((v, k) => `<span${revealing && match(v, bidNow) ? ` style="translate:0 ${SH(T.d, 1).toFixed(1)}px"` : ''}>${ldDie(v, T.d, { rot: ROT0[k % 5], ring: !revealing && match(v, bidNow) })}</span>`).join('')}</div>`;
  if (!revealing && b.currentBid && b.lastBidder === me) html += `<div class="ld3-bubble b" style="left:${T.x - T.w / 2 + 10}px;top:${T.y - (mob ? 126 : 128)}px">${ldDie(b.currentBid.face, mob ? 30 : 34, { shadow: false })}<span class="x">×</span><span class="q">${b.currentBid.qty}</span><span class="u">個</span></div>`;
  if (revealing) {
    const who = esc(A.name(lr.caller)), act = lr.action === 'exact' ? 'ジャスト' : 'ダウト';
    html += `<div class="ld3-count${mob ? ' mob' : ''}" style="left:${T.x}px;top:${mob ? T.y - 100 : 212}px"><span class="ld3-verdict">${who} の${act}</span><div class="big">${ldDie(lr.bid.face, 40, { shadow: false })}<span class="x">×</span><b class="ld2-n">${calm ? lr.actualCount : going ? F0.count : 0}</b></div><span class="small">宣言は ${lr.bid.qty} 個</span></div>`;
    if (news) { A.land(-1); A.cut({ who: { name: A.name(lr.caller) }, text: `${act}!`, tone: 'red', font: 'mo', ms: 1250 }); }
  }
  const P = mob ? { x: 280, y: Math.round(T.y + 196 + room * .34) } : { x: 450, y: 470 };
  html += `<div class="ld3-pick${mob ? ' mob' : ''}${canPick ? '' : ' off'}" style="left:${P.x}px;top:${P.y}px">${inner}</div>`;
  if (mob) nineSizeOverride = { w: 560, h: P.y + 94 + Math.round(room * .16) };
  stage(A, b, html, tap);
  nineSizeOverride = null; acts();
  if (!known && mob) queueMicrotask(() => { if (!document.querySelector('#boardwrap .ld3-tray')) return; const r = measure(); ldFit = { k: fk, room: r }; if (Math.abs(r - room) > .5) { ldF = F9; A.redraw(); } });

  // ---- 動き
  const key = A.handle + ':' + b.roundNo, begin = !revealing && !b.done && !gate && !bids && (!F0 || F0.shook !== key), first = !F0, W = mob ? 560 : 900;
  const mySpot = (n, k, d = T.d) => [T.x + (k - (n - 1) / 2) * (d + 14), T.y], spot = (i, n, k) => { const [x, y] = pos(i, opps.length); return [x + (k - (n - 1) / 2) * (ds + dg), y + cupH / 2]; };
  const away = (i) => { const [x, y] = pos(i, opps.length); return y < 100 ? [x + 8, -cupH * .6, -14] : x < W / 2 ? [-cupW * .7, y + cupH / 2 - 40, -20] : [W + cupW * .7, y + cupH / 2 - 40, 20]; }, rnd = (k) => { const q = Math.sin((b.roundNo * 31 + k * 7 + 3) * 12.9898) * 43758.5453; return q - Math.floor(q); };
  const die = (v, s, rot, o) => ldDie(v, s, { rot, ...o }), F = { h: A.handle, seat, mine: myDice.slice(), mob, me, n: b.n, mv: A.view.moves, lr: lr ? lr.roundNo : 0, bids, shook: begin || bids ? key : F0 ? F0.shook : '', t0: now, sp, end: 0, until: 0, count: 0, items: null }, snd = (ms, kind, k, r) => A.later(ms, () => { if (ldF === F) ldClack(kind, k, r); });
  if (going) { ldFly(F0); return; }
  if (!news && !begin) { if (F0 && F0.items && !ldOver(F0) && F0.kind === 'roll' && F0.mv === A.view.moves) { ldFly(F0); return; } const was = F0 && F0.bids; F.rows = F0 && F0.rows; ldF = F; if (F0 && bids > was && !calm) say(); return; }
  ldF = F; if (calm) { if (news) { F.kind = 'open'; F.count = lr.actualCount; F.until = now + 2600; A.anim(2600 / sp); if (!b.done) A.later(2640 / sp, () => { if (ldF === F) { F.until = 0; A.redraw(); } }); else F.keep = true; } return; }
  F.items = []; const C = F.items, cupAt = (i) => { const [x, y] = pos(i, opps.length); return [x, y + cupH / 2]; }, cover = [T.x, T.y + T.d / 2 + 6 - MC.w * 1.05 * .43];
  if (news) open(); else roll();
  ldFly(F); A.anim(F.end);

  /** 始め: 前の回のサイコロを集めて、コップをかぶせ、伏せたまま振る。自分はコップを開けて、列に並べる */
  function roll() {
    F.kind = 'roll'; let old = F0 && F0.rows; const cutin = first && !A.view.moves && S.set.cutin, lead = cutin && window.T3D ? T3D.lead() / A.speed : 0, a0 = R0 ? 130 : cutin ? 1500 + lead : old ? 0 : 200, a9 = R0 ? (cutin ? 1340 + lead : 0) : 0; let end = 0;
    if (R0) { old = new Map(R0.rows || (R0.mine || []).length ? R0.rows || [[me, R0.mine.map((v, k) => { const [x, y] = mySpot(R0.mine.length, k); return { v, x, y, r: ROT0[k % 5] }; })]] : []); }
    const gone = (s) => !!(R0 && R0.rows && !(R0.rows.get(s) || []).length), lack = (s, o) => (R0 && o && o.length ? Math.max(0, b.diceCounts[s] - o.length) : 0);
    /** もう一度: 失ったぶんのサイコロを、持ち主の方から 1 個ずつもどす */
    const more = (s, o, sz, z, from, to, hx, hy, t) => { for (let j = 0, q = lack(s, o); j < q; j++) { const h = ldHeap(o.length + q, o.length + j, rnd(s + 9)); C.push({ html: die(1 + Math.floor(rnd(s * 5 + j + 40) * 6), sz, 0), z, k: [[t + j * 90, from[0] + j * 6, from[1], h[2] - 50, 1, 'cubic-bezier(.25,.5,.35,1)'], [t + j * 90 + 300, hx + h[0] * sz, hy + h[1] * sz, h[2], 1], [to, hx + h[0] * sz, hy + h[1] * sz, h[2], 0]] }); snd(t + j * 90 + 300, 'felt', .24); } };
    opps.forEach((s, i) => { if (!b.alive[s]) return; const k = [], [x, y] = cupAt(i), o = old && old.get(s), L = lack(s, o), a1 = a0 + 20 + rnd(s) * 110, a = a1 + (L ? L * 90 + 60 : 0); let t = a;
      if (gone(s)) { const [ax, ay, ar] = away(i); k.push([a, ax, ay, ar, 1, 'ease-out'], [a + 330, x, y - 13, -7, 1, 'ease-in'], [a + 420, x, y, 0, 1]); t = a + 440; if (i < 3) snd(a + 420, 'wood', .24, .9); }
      else if (o && o.length) { more(s, o, ds, 1, [away(i)[0], away(i)[1] - 20], a + 400, x, y + cupH * .22, a1); const [ax, ay, ar] = away(i); o.forEach((d, j) => { const h = ldHeap(o.length, j, rnd(s + 9)); C.push({ html: die(d.v, ds, 0), z: 1, k: [[a, d.x, d.y, d.r, 1, 'ease-in-out'], [a + 240, x + h[0] * ds, y + cupH * .22 + h[1] * ds, h[2], 1], [a + 400, x + h[0] * ds, y + cupH * .22 + h[1] * ds, h[2], 0]] }); });
        k.push([a + 60, ax, ay, ar, 1, 'ease-out'], [a + 310, x, y - 13, -7, 1, 'ease-in'], [a + 400, x, y, 0, 1]); t = a + 420; if (i < 3) snd(a + 400, 'wood', .24, .9); } else k.push([0, x, y, 0, 1]); if (t < a9) k.push([t = a9, x, y, 0, 1]);
      t = ldShake(k, t, x, y, cupW * .17, 1130 + rnd(s + 2) * 150, 3.9 + rnd(s + 4) * .5); if (i < 3) snd(t, 'wood', .24, .87);
      t += 230 + rnd(s + 5) * 190; k.push([t, x, y, 0, 1, 'ease-out'], [t + 150, x, y - 4, -5, 1], [t + 290, x, y, -5, 1, 'ease-in'], [t + 400, x, y, 0, 1]); C.push({ html: ldCup(cupW, LD_CUPS[s % LD_CUPS.length]), z: 3, k }); end = Math.max(end, t - 60); });
    if (myDice.length) {
      const k = [], o = old && old.get(me), [cx, cy] = cover, n = myDice.length, hy = T.y + 4, L = lack(me, o), a = a0 + (L ? L * 90 + 60 : 0); if (o && o.length) { more(me, o, T.d, 4, [T.x + 150, T.y + 330], a + 430, T.x, hy, a0); o.forEach((d, j) => { const h = ldHeap(o.length, j, rnd(me + 9)); C.push({ html: die(d.v, T.d, 0), z: 4, k: [[a, d.x, d.y, d.r, 1, 'ease-in-out'], [a + 260, T.x + h[0] * T.d, hy + h[1] * T.d, h[2], 1], [a + 430, T.x + h[0] * T.d, hy + h[1] * T.d, h[2], 0]] }); }); }
      if (gone(me)) { k.push([a, MC.x - 190, MC.y + 20, -60, 1, 'ease-out'], [a + 350, cx - 14, cy - 34, -14, 1, 'ease-in'], [a + 440, cx, cy, 0, 1]); snd(a + 440, 'wood', .46, .9); } else if (o && o.length) { k.push([a + 30, MC.x, MC.y, -80, 1, 'ease-in-out'], [a + 330, cx - 14, cy - 34, -16, 1, 'ease-in'], [a + 430, cx, cy, 0, 1]); snd(a + 430, 'wood', .46, .9); } else k.push([0, cx, cy, 0, 1]); const t2 = Math.max(a9, a + (gone(me) ? 460 : o && o.length ? 450 : 60)); k.push([t2, cx, cy, 0, 1]); let t = ldShake(k, t2, cx, cy, T.d * .8, 1250, 4); snd(t, 'wood', .55, .87); for (let q = t2 + 90, j = 0; q < t2 + 1210; q += 62 + rnd(j) * 50, j++) snd(q, j % 3 ? 'dice' : 'wood', .2 + rnd(j + 20) * .34);
      t += 190; k.push([t, cx, cy, 0, 1, 'ease-in'], [t + 170, cx - 20, cy - 30, -18, 1, 'ease-in-out'], [t + 480, MC.x, MC.y, -80, 1]); snd(t + 480, 'wood', .3, .95); C.push({ html: myCup, z: 6, k });
      const ord = myDice.map((_, j) => j).sort((p, q) => ldHeap(n, p, rnd(me))[0] - ldHeap(n, q, rnd(me))[0]); ord.forEach((j, q) => { const h = ldHeap(n, j, rnd(me)), [x, y] = mySpot(n, q), e = Math.min(q, n - 1 - q) * 45, r = ROT0[q % 5], r1 = r + (h[2] > 0 ? 24 : -24); C.push({ html: die(myDice[q], T.d, 0), z: 5, k: [[t, T.x + h[0] * T.d, hy + h[1] * T.d, r1, 0], [t + 60, T.x + h[0] * T.d, hy + h[1] * T.d, r1, 1], [t + 230 + e, T.x + h[0] * T.d, hy + h[1] * T.d, r1, 1, 'cubic-bezier(.2,.7,.3,1)'], [t + 430 + e, x, y, r, 1]] }); }); end = Math.max(end, t + 480 + Math.min(2, n >> 1) * 45);
    }
    F.end = end; F.until = now + end * sp; A.later(end + 30, () => { if (ldF === F) { F.items = null; document.querySelectorAll('#boardwrap .ld2-fly').forEach((e) => e.remove()); document.querySelectorAll('#boardwrap .ld2-busy').forEach((e) => e.classList.remove('ld2-busy')); } });
  }
  /** ダウト・ジャスト: 全員のコップを開け、合う目を 1 個ずつ前へ引き出して数える。失う 1 個は卓の外へ */
  function open() {
    F.kind = 'open'; F.rows = new Map(); const inn = [me, ...opps].filter((s) => (lr.allDice[s] || []).length), k0 = inn.indexOf(lr.bidder); inn.push(...inn.splice(0, Math.max(0, k0))); const T0 = S.set.cutin ? 1120 : 220, good = lr.actualCount, step = Math.max(125, Math.min(235, 2300 / Math.max(1, good))); let late = 0, no = 0; const A1 = new Map(); inn.forEach((s) => { if (s !== me) A1.set(s, T0 + late++ * 115); });
    let x0 = late ? T0 + (late - 1) * 115 + 560 : T0 + 200; const when = new Map(); for (const s of inn) { const w = lr.allDice[s].map((v) => (match(v, lr.bid) ? 0 : null)); let any = 0; w.forEach((v, k) => { if (v !== null) { w[k] = x0; x0 += step; any = 1; } }); if (any) x0 += 95; when.set(s, w); }
    const Te = x0 + 420, tick = (t) => { const c = ++no; A.later(t, () => { if (ldF !== F) return; F.count = c; ldClack('dice', .34); const e = document.querySelector('#boardwrap .ld2-n'); if (e) e.textContent = c; }); }; let tail = 0;
    for (const s of inn) {
      const own = s === me, i = opps.indexOf(s), v = lr.allDice[s], n = v.length, w = when.get(s), sz = own ? T.d : ds, a = A1.get(s), rows = [], drop = (lr.losers || []).includes(s) ? v.map((_, k) => k).sort((p, q) => (w[p] === null ? 0 : 1) - (w[q] === null ? 0 : 1) || q - p)[0] : -1, tl = Te + (lr.losers || []).indexOf(s) * 90;
      if (!own) { const [x, y] = cupAt(i), [ax, ay, ar] = away(i); C.push({ html: ldCup(cupW, LD_CUPS[s % LD_CUPS.length]), z: 3, k: [[a, x, y, 0, 1, 'ease-in'], [a + 150, x, y - 13, -8, 1, 'ease-in'], [a + 460, ax, ay, ar, 1]] }); snd(a + 20, 'wood', .2, .95); }
      v.forEach((f, k) => { const [x, y] = own ? mySpot(n, k) : spot(i, n, k), r = (own ? ROT0 : ROT)[k % 5], K = [], h = ldHeap(n, k, rnd(s)), hx = own ? 0 : cupAt(i)[0], hy = own ? 0 : cupAt(i)[1] + cupH * .22; let yy = y;
        if (own) K.push([0, x, y, r, 1]); else K.push([a, hx + h[0] * ds, hy + h[1] * ds, h[2], 0], [a + 40, hx + h[0] * ds, hy + h[1] * ds, h[2], 1], [a + 200, hx + h[0] * ds, hy + h[1] * ds, h[2], 1, 'cubic-bezier(.3,.6,.3,1)'], [a + 450, x, y, r, 1]);
        if (w[k] !== null) { yy = y + SH(sz, own); K.push([w[k], x, y, r, 1, 'cubic-bezier(.2,.7,.3,1)'], [w[k] + 200, x, yy, r, 1]); tick(w[k]); }
        if (k === drop) { const rt = own ? 700 : 430; K.push([tl, x, yy, r, 1, 'ease-out'], [tl + 130, x + (own ? 14 : 0), yy - sz * .5, r + 14, 1, 'cubic-bezier(.25,.5,.6,1)'], ...(own ? [[tl + rt, W + sz, T.y + 18, r + 640, 1]] : [[tl + rt, away(i)[0] + (x - cupAt(i)[0]) * .5, away(i)[1], r - 420, 1]])); tail = Math.max(tail, tl - Te + rt); if (own) [.3, .52, .72].forEach((u, q) => snd(tl + rt * u, 'felt', .4 - q * .1)); } else rows.push({ v: f, x, y: yy, r });
        C.push({ html: die(f, sz, 0), z: k === drop ? 7 : own ? 4 : 2, k: K }); });
      F.rows.set(s, rows); if (drop >= 0) A.later(tl, () => { if (ldF === F) { const e = document.querySelectorAll(`#boardwrap .ld2-seat[data-public-seat="${s}"] .ld3-slots i`); if (e[n - 1]) e[n - 1].classList.add('lost'); } });
      if (own && !mob) C.push({ html: myCup, z: 1, k: drop >= 0 && n === 1 ? [[tl + 380, MC.x, MC.y, -80, 1, 'ease-in'], [tl + 800, -120, MC.y + 30, -96, 1]] : [[0, MC.x, MC.y, -80, 1]] });
    }
    if (lr.gained >= 0 && lr.allDice[lr.gained]) { const s = lr.gained, own = s === me, i = opps.indexOf(s), n = lr.allDice[s].length, [x, y] = own ? [mySpot(n, n - 1)[0] + T.d + 14, T.y] : [spot(i, n, n - 1)[0] + ds + dg, spot(i, n, 0)[1]], sz = own ? T.d : ds; C.push({ html: die(4, sz, 0), z: 7, k: [[Te, own ? W + sz : x + 30, own ? T.y + 60 : -sz, 50, 1, 'cubic-bezier(.3,.5,.4,1)'], [Te + 420, x, y, 5, 1]] }); F.rows.get(s).push({ v: 4, x, y, r: 5 }); snd(Te + 420, 'felt', .34); tail = Math.max(tail, 440); }
    F.end = Te + tail + (b.done ? 640 : 170); F.until = now + F.end * sp; F.keep = b.done; A.info(Te + 60); if (!b.done) A.later(F.end, () => { if (ldF === F) { F.until = 0; A.redraw(); } });
  }
  /** 宣言: 言った人はコップを卓に軽く打ち付ける。次の人は、ふちを上げてのぞく */
  function say() { const cup = (s) => document.querySelector(`#boardwrap .ld2-seat[data-public-seat="${s}"] .ld3-cup`), q = cup(b.lastBidder), nx = b.turn === me ? null : cup(b.turn); if (q) { q.animate([{ translate: '0 0', easing: 'ease-out' }, { translate: '0 -9px', easing: 'ease-in' }, { translate: '0 0' }], { duration: 130 * sp }); A.land(125); } if (nx) nx.animate([{ transform: 'none', easing: 'ease-out' }, { transform: 'translateY(-4px) rotate(-5deg)', offset: .36 }, { transform: 'translateY(-4px) rotate(-5deg)', offset: .68, easing: 'ease-in' }, { transform: 'none' }], { duration: 380 * sp, delay: 140 * sp }); }
}
window.RENDER.liarsdice = renderLiarsdice;

// ================================================================ インカの黄金
// (2026-12-22 作り直し) タイルの絵は js/boards/inca-tiles.js、石積みの盤は tools/build_ruin.py、探検家・テント・宝石は tools/board_art/items.mjs。
// 道は左下の入り口から折れながら奥へ 21 マス(1 ラウンドで出る一番多い枚数)。探検家は次に進むマスに立つ。下(スマホも下)が野営地。
const HAZARDS = { snake: '毒蛇', spider: '毒蜘蛛', mummy: 'ミイラ', fire: '炎', rock: '落石' };
const IG_SPR = { meeple: [.62, .98, 1.54, 1.6], tent: [1.12, 1.24, 2.42, 2.02], gem: [.56, .72, 1.38, 1.34] }; // 置く点(絵の左上から)と大きさ
const igImg = (kind, k, x, y, u, attr = '') => { const [ax, ay, w, h] = IG_SPR[kind]; return `<img class="ig3-i" src="assets/board/${kind}-${k}.webp" alt="" draggable="false" style="left:${+(x - ax * u).toFixed(1)}px;top:${+(y - ay * u).toFixed(1)}px;width:${+(w * u).toFixed(1)}px;height:${+(h * u).toFixed(1)}px" ${attr}>`; };
function igGeo(n) {
  const mob = mobV(), cols = mob ? 5 : 7;
  const cell = (i) => { const k = Math.min(i, 20), r = Math.floor(k / cols), c = r % 2 ? cols - 1 - k % cols : k % cols; return mob ? [64 + c * 108, 578 - r * 128] : [102 + c * 116, 322 - r * 126]; };
  // 野営地: k 番目の人。スマホで 5・6 人の時は 2 段(横に並べる形)
  const two = mob && n > 4, per = two ? 3 : n, W = mob ? 544 : 756, x0 = mob ? 8 : 12;
  const camp = (k) => { const r = two ? Math.floor(k / 3) : 0, m = two ? Math.min(3, n - r * 3) : n; return [x0 + W * ((k - r * per) + .5 + (per - m) / 2) / per, two ? 706 + r * 108 : mob ? 752 : 468]; };
  return { mob, two, cell, camp, deck: mob ? [496, 66] : [836, 478],
    // 探検家が立つ所(m 人のうち j 番目)
    stand: (i, j, m) => { const [x, y] = cell(i), rows = m > 3 ? 2 : 1, top = Math.ceil(m / rows), r = j < top ? 0 : 1, w = r ? m - top : top; return [x + (j - r * top - (w - 1) / 2) * 35, y + (rows > 1 ? r * 46 - 6 : 22)]; } };
}
const igCampSpot = (G, k) => { const [x, y] = G.camp(k); return G.two ? { tent: [x - 48, y + 14, 38], tag: [x + 24, y + 2], pile: [x + 24, y + 36], num: [x + 70, y + 35], man: [x + 34, y + 48], card: [x + 72, y + 2], name: [x + 40, y - 26], plus: [x - 48, y + 4] }
  : { tent: [x - 22, y, 46], tag: [x + 42, y - 32], pile: [x - 24, y + 45], num: [x + 38, y + 44], man: [x + 42, y + 44], card: [x + 42, y + 4], name: [x, y + 74], plus: [x - 22, y - 8] }; };
// 手もとの宝石: 金 = 10、黒 = 5、青緑 = 1
const igPile = (v, [x, y], s) => {
  const L = [...Array(Math.floor(v / 10)).fill(10), ...Array(Math.floor(v % 10 / 5)).fill(5), ...Array(v % 5).fill(1)], per = L.length > 5 ? Math.ceil(L.length / 2) : L.length;
  return L.map((k, i) => { const r = i < per ? 0 : 1, m = r ? L.length - per : per; return igImg('gem', k, x + (i - r * per - (m - 1) / 2) * (per > 5 ? 10.5 : 14.5) + r * 3, y + (L.length > per ? r * 11 - 7 : 0) + (i % 2) * 2, 17, `data-hand="${s}"`); }).join('');
};
const igTag = (v) => `<span class="ig3-tag">${v}</span>`;
const igSpread = (i, j, m, G) => { const [x, y] = G.cell(i); return [x + (j - (m - 1) / 2) * 15, y + 38 + (j % 2) * 2]; };
// 場面。q = { me, n, path, rest(タイルごとの残りの宝石), taken(持ち帰った遺物の数), cave, hand, bank, art, decided, done }
function igScene(A, q) {
  const G = igGeo(q.n), seats = Array.from({ length: q.n }, (_, k) => (q.me + k) % q.n), W = G.mob ? 560 : 900, H = G.mob ? 880 : 560;
  let html = `<div class="ig3-board${G.mob ? ' v' : ''}"></div>`, gone = q.taken;
  q.path.forEach((c, i) => {
    const out = c.kind === 'artifact' && gone > 0 && gone-- > 0;
    html += at(...G.cell(i), `<span class="ig3-tile${out ? ' out' : ''}${q.hit && c.hazard === q.hit ? ' hit' : ''}" data-t="${i}">${IncaArt.tile(c)}</span>`);
    for (let j = 0; j < q.rest[i]; j++) html += igImg('gem', 1, ...igSpread(i, j, q.rest[i], G), 15, `data-rest="${i}"`);
  });
  if (G.mob) Object.entries(q.out).filter(([, c]) => c).forEach(([k, c], i) => { html += at(158 + i * 76, 66, `<span class="ig3-out">${IncaArt.hazard[k]}<b>残り ${3 - c}</b></span>`); });
  if (q.deck > 0) html += at(...G.deck, `<span class="ig3-tile ig3-deck" data-deck>${IncaArt.back}</span>`);
  seats.forEach((s, k) => {
    const c = igCampSpot(G, k), [tx, ty, u] = c.tent;
    html += igImg('tent', s % 6, tx, ty, u) + at(...c.tag, `<span data-bank="${s}">${igTag(q.bank[s])}</span>`);
    if (q.art[s]) html += at(tx, ty + (G.two ? 22 : 33), `<span class="ig3-idols">${IncaArt.idol.repeat(q.art[s])}</span>`);
    html += at(...c.name, `<span class="ig3-name" data-public-seat="${s}" style="max-width:${G.two ? 104 : 124}px">${esc(A.name(s))}</span>`);
    if (q.cave[s]) {
      html += igPile(q.hand[s], c.pile, s) + at(...c.num, `<b class="ig3-num" data-num="${s}">${q.hand[s] || ''}</b>`);
      if (q.decided[s]) html += at(...c.card, `<span class="ig3-vote" data-piece="ig-vote-${s}">${IncaArt.back}</span>`);
    } else html += igImg('meeple', s % 6, ...c.man, 34, `data-man="${s}" data-piece="ig-token-${s}"`);
  });
  const inn = seats.filter((s) => q.cave[s]);
  inn.forEach((s, j) => { html += igImg('meeple', s % 6, ...G.stand(q.path.length, j, inn.length), 34, `data-man="${s}" data-piece="ig-token-${s}"`); });
  return html;
}
// 道に残った宝石を、残ったタイルの上に置く。前の盤が分かる時は、その場所のまま増やす・減らす
function igRest(b, was) {
  const n = b.pathCards.length, rest = Array(n).fill(0), sum = () => rest.reduce((a, c) => a + c, 0);
  if (was && was.round === b.roundNo && was.path.length <= n) {
    was.rest.forEach((v, i) => { rest[i] = v; });
    const ret = b.lastStep && was.path.length < n ? (b.lastStep.returners || []).length : 0; let keep = ret ? was.gems % ret : Math.min(was.gems, b.pathGems);
    for (let i = 0; i < n && sum() > keep; i++) rest[i] -= Math.min(rest[i], sum() - keep);
  } else for (let i = n - 1; i >= 0; i--) if (b.pathCards[i].kind === 'gem') rest[i] = Math.min(b.pathCards[i].value, b.n - 1, b.pathGems - sum());
  if (n) rest[n - 1] += Math.max(0, b.pathGems - sum());
  return rest;
}
// 動き: 帰る人が道の宝石を分けてテントへ → 残った人が 1 マス進み、山札からタイルがめくれる → 宝石を分ける(同じ障害の 2 枚目なら、手もとの宝石を失って戻る)
function igPlay(A, b, was, s) {
  const wrap = document.getElementById('boardwrap'), scene = wrap && wrap.querySelector('.nine-was'), sp = A.speed || 1; if (!scene) return;
  const G = igGeo(b.n), q = (x) => scene.querySelector(x), all = (x) => [...scene.querySelectorAll(x)], kOf = (seat) => (seat - was.me + b.n) % b.n, spot = (seat) => igCampSpot(G, kOf(seat));
  const pos = new Map(), base = (e) => { const p = e.parentNode.classList.contains('anchor') ? e.parentNode : e, l = parseFloat(p.style.left), y = parseFloat(p.style.top); if (p !== e) return [l, y]; const [ax, ay, w] = IG_SPR[/(meeple|tent|gem)-/.exec(e.src)[1]], u = parseFloat(e.style.width) / w; return [l + ax * u, y + ay * u]; };
  const go = (e, to, t, ms, o = {}) => { // 置く点を to へ。o.fade = 着いたら消す、o.k = 大きさ
    if (!e) return; const h = base(e), p = pos.get(e) || h, k = o.k || 1, a = `translate(${p[0] - h[0]}px,${p[1] - h[1]}px)`, z = `translate(${to[0] - h[0]}px,${to[1] - h[1]}px) scale(${k})`;
    e.animate(o.fade ? [{ transform: a, opacity: 1 }, { transform: z, opacity: 1, offset: .8 }, { transform: z, opacity: 0 }] : [{ transform: a }, { transform: z }], { delay: t * sp, duration: ms * sp, fill: 'forwards', easing: 'cubic-bezier(.35,.05,.25,1)' }); pos.set(e, to);
  };
  const walk = (e, to, t, ms) => { go(e, to, t, ms); }, put = (html) => { const d = document.createElement('div'); d.innerHTML = html; const e = d.firstElementChild; scene.append(e); return e; };
  const show = (e, t, ms = 120) => e.animate([{ opacity: 0 }, { opacity: 1 }], { delay: t * sp, duration: ms * sp, fill: 'both' });
  const text = (sel, html, t) => A.later(t, () => { const e = q(sel); if (e) e.innerHTML = html; });
  const ret = s.returners || [], stay = s.stayers || [], n = was.path.length; let t = 120;
  all('.ig3-vote').forEach((e) => e.animate([{ opacity: 1 }, { opacity: 0 }], { delay: t * sp, duration: 200 * sp, fill: 'forwards' }));
  if (ret.length) {
    ret.forEach((seat) => walk(q(`[data-man="${seat}"]`), spot(seat).man, t, 720));
    all('[data-rest]').slice(0, (s.sharedPathGems || 0) * ret.length).forEach((e, i) => { const c = spot(ret[i % ret.length]); go(e, c.pile, t + 200 + i * 18, 480); });
    if (s.sharedPathGems) A.sfx('CHIP', t + 420);
    if (s.claimedArtifactPts) all('.ig3-tile').forEach((e) => { if (was.path[e.dataset.t] && was.path[e.dataset.t].kind === 'artifact' && !e.classList.contains('out')) { const [x, y] = spot(ret[0]).tent, c = e.parentNode.cloneNode(true); scene.append(c); c.firstElementChild.removeAttribute('data-t'); e.classList.add('out'); go(c.firstElementChild, [x, y], t + 260, 620, { k: .3, fade: true }); } });
    t += 200 + 480 + Math.min(30, (s.sharedPathGems || 0) * ret.length) * 18 + 160;
    ret.forEach((seat) => { // 手もとの宝石をテントの中へ
      const c = spot(seat), [x, y] = c.tent; all(`[data-hand="${seat}"]`).forEach((e) => go(e, [x, y + 18], t, 320, { fade: true, k: .6 }));
      const num = q(`[data-num="${seat}"]`); if (num) num.animate([{ opacity: 1 }, { opacity: 0 }], { delay: (t - 200) * sp, duration: 160 * sp, fill: 'forwards' });
      text(`[data-bank="${seat}"]`, igTag(b.tentGems[seat]), t + 320);
      const g = (s.bankedBySeat || {})[seat]; if (g) show(put(at(...c.plus, `<span class="ig3-plus">+${g}</span>`)), t + 300);
    });
    all('[data-rest]').slice(0, (s.sharedPathGems || 0) * ret.length).forEach((e, i) => { const [x, y] = spot(ret[i % ret.length]).tent; go(e, [x, y + 18], t, 320, { fade: true, k: .6 }); });
    A.sfx('CHIP', t + 280); t += 620;
  }
  if (s.drawnCard) {
    // 残った人は 1 マス先へ。空いたマスに、山札のタイルが来てめくれる
    const [x, y] = G.cell(n), from = G.deck, c = s.drawnCard;
    stay.forEach((seat, i) => { const o = was.order.filter((z) => stay.includes(z)); walk(q(`[data-man="${seat}"]`), G.stand(n + 1, o.indexOf(seat), stay.length), t, 420); });
    const w = put(at(x, y, `<span class="ig3-tile" data-t="${n}">${IncaArt.tile(c)}</span>`)), e = w.firstElementChild, first = q('[data-man]'); scene.insertBefore(w, first);
    const bk = document.createElement('span'); bk.className = 'ig3-turning'; bk.innerHTML = IncaArt.back; e.append(bk);
    w.animate([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: Math.max(1, t * sp) });
    e.animate([{ transform: `translate(${from[0] - x}px,${from[1] - y}px)` }, { transform: 'none' }], { delay: t * sp, duration: 420 * sp, easing: 'cubic-bezier(.3,.1,.25,1)', fill: 'backwards' }); A.sfx('CARD', t); t += 420 + 60;
    e.animate([{ transform: 'none' }, { transform: 'scaleX(0)', offset: .5 }, { transform: 'none' }], { delay: t * sp, duration: 360 * sp }); A.sfx('CARD_FLIP', t);
    bk.animate([{ opacity: 1 }, { opacity: 1, offset: .499 }, { opacity: 0, offset: .5 }, { opacity: 0 }], { delay: t * sp, duration: 360 * sp, fill: 'both' }); t += 360 + 180;
    if (c.kind === 'gem') {
      const each = Math.floor(c.value / stay.length), rem = c.value % stay.length; let k = 0;
      const fly = (to, u) => { const g = put(igImg('gem', 1, x + (k % 5 - 2) * 9, y - 22 + Math.floor(k / 5) * 7, u)); show(g, t, 60); go(g, to, t + 60 + k * 16, 460); k++; };
      for (let j = 0; j < rem; j++) fly(igSpread(n, j, rem, G), 15);
      for (let r = 0; r < each; r++) stay.forEach((seat, i) => { const p = spot(seat).pile; fly([p[0] + (r % 5 - 2) * 9, p[1] + (r % 2) * 4], 17); });
      t += 60 + k * 16 + 460; A.sfx('CHIP', t - 200);
      stay.forEach((seat) => text(`[data-num="${seat}"]`, String((was.hand[seat] || 0) + each || ''), t - 60)); t += 160;
    } else if (s.busted) {
      const two = was.path.map((z, i) => z.kind === 'hazard' && z.hazard === s.bustHazard ? i : -1).filter((i) => i >= 0).slice(0, 1).concat(n);
      A.later(t, () => two.forEach((i) => { const z = q(`[data-t="${i}"]`); if (z) { z.classList.add('hit'); z.animate([0, -3, 3, -2.4, 2.4, -1.2, 0].map((d) => ({ transform: `rotate(${d}deg)` })), { duration: 460 * sp }); } }));
      A.sfx('TAKE', t); t += 700;
      stay.forEach((seat) => { // 手もとの宝石を失い、テントへ戻る
        all(`[data-hand="${seat}"]`).forEach((z, i) => z.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${(i % 2 ? 1 : -1) * 8}px,26px)`, opacity: 0 }], { delay: (t + i * 20) * sp, duration: 380 * sp, fill: 'forwards', easing: 'ease-in' }));
        const num = q(`[data-num="${seat}"]`); if (num) num.animate([{ opacity: 1 }, { opacity: 0 }], { delay: t * sp, duration: 200 * sp, fill: 'forwards' });
        walk(q(`[data-man="${seat}"]`), spot(seat).man, t + 180, 720);
      });
      t += 1000;
    } else t += 260;
  }
  if (s.busted || !stay.length || !s.drawnCard) { // ラウンドの終わり: 道のタイルを山札へ片付ける
    t += 260;
    if (!b.done) { const L = all('.ig3-tile[data-t]'); all('[data-rest]').forEach((e) => e.animate([{ opacity: 1 }, { opacity: 0 }], { delay: t * sp, duration: 160 * sp, fill: 'forwards' })); L.reverse().forEach((e, i) => { e.parentNode.style.zIndex = 6; go(e, G.deck, t + 120 + i * 28, 340, { fade: true }); }); t += 120 + L.length * 28 + 340; A.sfx('SHUFFLE', t - 260); }
  }
  A.anim(t + 80);
}
// ラウンドの始まり: 探検家が入り口から入り、1 枚目がめくれる
function igEnter(A, b, was) {
  const scene = document.querySelector('#boardwrap .nine-scene'), G = igGeo(b.n), sp = A.speed || 1, w = scene && scene.querySelector('[data-t="0"]'); if (!w) return;
  const [x, y] = G.cell(0);
  [w.parentNode, ...scene.querySelectorAll('[data-rest]')].forEach((e) => { e.style.zIndex = 6; });
  scene.querySelectorAll('[data-man]').forEach((e) => { const seat = +e.dataset.man, to = G.stand(1, (seat - Math.max(0, b.me) + b.n) % b.n, b.n), c = igCampSpot(G, (seat - Math.max(0, b.me) + b.n) % b.n).man; e.animate([{ transform: `translate(${c[0] - to[0]}px,${c[1] - to[1]}px)` }, { transform: 'none' }], { duration: 720 * sp, easing: 'cubic-bezier(.35,.05,.25,1)' }); });
  const bk = document.createElement('span'); bk.className = 'ig3-turning'; bk.innerHTML = IncaArt.back; w.append(bk);
  w.animate([{ transform: `translate(${G.deck[0] - x}px,${G.deck[1] - y}px)` }, { transform: 'none', offset: .55 }, { transform: 'none', offset: .6 }, { transform: 'scaleX(0)', offset: .8 }, { transform: 'none' }], { duration: 900 * sp, easing: 'linear' });
  bk.animate([{ opacity: 1 }, { opacity: 1, offset: .799 }, { opacity: 0, offset: .8 }, { opacity: 0 }], { duration: 900 * sp, fill: 'forwards' });
  scene.querySelectorAll('[data-hand],[data-num],[data-rest]').forEach((e) => e.animate([{ opacity: 0 }, { opacity: 1 }], { delay: 880 * sp, duration: 180 * sp, fill: 'backwards' }));
  A.sfx('CARD', 0); A.sfx('CARD_FLIP', 560); A.anim(1080);
}
function renderIncangold(b, A) {
  prep(A);
  const me = Math.max(0, b.me), arts = b.artifactsBySeat || Array(b.n).fill(0), prev = ninePrev && ninePrev.handle === A.handle ? ninePrev : null, was = prev && prev.ig;
  strip(A, b, (i) => isMob() ? `テント ${b.tentGems[i]}\n${b.inCave[i] ? `手元 ${b.roundGems[i]}` : '帰還'}${b.useArtifacts && arts[i] ? `・遺物 ${arts[i]}` : ''}` : `テント ${b.tentGems[i]} 個 ・ ${b.inCave[i] ? `手元 ${b.roundGems[i]} 個` : '帰還済み'}${b.useArtifacts ? ` ・ 遺物 ${arts[i]} 枚` : ''}`);
  A.round(`ラウンド ${b.roundNo} / ${b.totalRounds}`);
  let side = `<div class="kv"><span>山札</span><b class="num">${b.deckCount} 枚</b></div><div class="kv"><span>道の宝石</span><b class="num">${b.pathGems} 個</b></div>`;
  if (b.pathArtifactsCount > 0) side += `<div class="kv"><span>道の遺物</span><b class="num">${isMob() ? '' : '1人で帰ると '}${b.nextArtifactValue} 点</b></div>`;
  // 失敗の原因で除いた障害(スマホの縦は、盤の上の石壁に置く)
  if (!mobV()) for (const [k, cnt] of Object.entries(b.removedHazards || {})) if (cnt) side += `<div class="kv ig3-kv"><span><i>${IncaArt.hazard[k]}</i>${isMob() ? '' : HAZARDS[k]}</span><b class="num">残り ${3 - cnt} 枚</b></div>`;
  A.side(side);
  const now = { me, n: b.n, round: b.roundNo, path: b.done && b.lastStep && b.lastStep.busted ? [...b.pathCards, b.lastStep.drawnCard] : b.pathCards, hit: b.done && b.lastStep && b.lastStep.busted ? b.lastStep.bustHazard : '', gems: b.pathGems, taken: Math.max(0, b.pathCards.filter((c) => c.kind === 'artifact').length - (b.pathArtifactsCount || 0)),
    cave: b.inCave.slice(), hand: b.roundGems.slice(), bank: b.tentGems.slice(), art: arts, out: b.removedHazards || {}, decided: b.decided, deck: b.deckCount, step: b.lastStep ? JSON.stringify(b.lastStep) : '', done: b.done };
  now.order = Array.from({ length: b.n }, (_, k) => (me + k) % b.n).filter((s) => b.inCave[s]); now.rest = igRest(b, was);
  const s = b.lastStep, fresh = s && was && was.step !== now.step;
  // ボタンは消さずに常時表示し、使えない時はグレーアウトする
  A.acts([
    { label: '進む', move: 1, cls: 'gold', enabled: A.canPlay && !!b.inCave[b.me] && A.legal.has(1) },
    { label: '帰る', move: 0, enabled: A.canPlay && !!b.inCave[b.me] && A.legal.has(0) },
  ]);
  if (fresh && !A.reduce && s.roundNo === was.round) {
    stage(A, b, `<div class="nine-was" inert>${igScene(A, was)}</div>`, () => {});
    igPlay(A, b, was, s);
    ninePrev.ig = now; ninePrev.igNew = was.round !== b.roundNo; A.after(() => A.redraw());
    return;
  }
  let show = '';
  if (fresh && A.reduce) { // 動きの省略: 出たタイル・帰った人・失敗を、文で少しの間出す
    const parts = [];
    if (s.busted) parts.push(`<b>${HAZARDS[s.bustHazard] || '障害'}が2枚目！</b>`);
    else if (s.drawnCard) parts.push(`<span class="ig3-tile">${IncaArt.tile(s.drawnCard)}</span>`);
    if (s.returners && s.returners.length) parts.push(`<span>帰還: ${s.returners.map((seat) => `${esc(A.name(seat))} +${(s.bankedBySeat || {})[seat] ?? 0}`).join('、')}</span>`);
    if (parts.length) { show = `<div class="cy-reveal cy3-reveal ig3-note">${parts.join('')}</div>`; nineStillReveal(A); }
  }
  const enter = prev && prev.igNew && !A.reduce;
  stage(A, b, igScene(A, now) + show, tapMove(A), (wrap) => {
    wrap.querySelectorAll('.ig3-vote').forEach((e) => { if (was && !was.decided[+e.dataset.piece.slice(8)]) e.animate([{ transform: 'translateY(26px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220 * A.speed }); });
  });
  if (enter) igEnter(A, b, was);
  if (ninePrev) ninePrev.ig = now;
}
window.RENDER.incangold = renderIncangold;

// ================================================================ 6ニムト
// (2026-12-22 作り直し) 札の絵は js/boards/take6-cards.js、藍の布は tools/build_denim.py。
// 左(スマホは真ん中)= 4 つの列、右(スマホは上)= みんなが 1 枚ずつ出す所、下 = 手札。札の大きさはどこでも同じ。
// 場面の大きさ。敷物は木の卓(desk.js)にじかに置くので、左右の余りを付けずに、そのぶん札を大きく出す
const T63 = { size: (mob) => (mob ? { w: 560, h: 880 } : { w: 744, h: 560 }), stage(...a) { nineSizeOverride = T63.size(mobV()); try { return stage(...a); } finally { nineSizeOverride = null; } } };
const t63Geo = (n) => {
  const mob = mobV();
  if (mob) { const p = n > 5 ? 86 : 100; return { mob, w: 76, h: 107, row: (r, i) => [100 + i * 90, 217.5 + r * 116], tray: (k) => [280 + (k - (n - 1) / 2) * p, 70], nm: 66, nw: p - 4 }; }
  const per = n <= 3 ? n : Math.ceil(n / 2), p = per > 2 ? 88 : 106;
  return { mob, w: 68, h: 96, row: (r, i) => [68 + i * 78, 72 + r * 106], tray: (k) => { const r = Math.floor(k / per), m = Math.min(per, n - r * per); return [586 + (k - r * per - (m - 1) / 2) * p, n > per ? 118 + r * 196 : 216]; }, nm: 63, nw: p - 4 };
};
const t63Card = (G, n, attr = '') => `<span class="t63-card" style="width:${G.w}px;height:${G.h}px" ${attr}>${n ? Take6Art.face(n) : Take6Art.back}</span>`;
// 場面。o = { me, rows, tray: 席ごとの { card(0 = 伏せ札) } か null, hand, pick(列を選べる), turn(列を選んでいる席), live(押せる) }
function t63Scene(A, b, o) {
  const G = t63Geo(b.n), { w, h } = G, seats = Array.from({ length: b.n }, (_, k) => (o.me + k) % b.n);
  const { w: W, h: H } = T63.size(G.mob), spots = [];
  let html = `<div class="t63-mat${G.mob ? ' v' : ''}"></div>`;
  for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) spots.push(G.row(r, i));
  seats.forEach((_, k) => spots.push(G.tray(k)));
  // 札を置く所: 布に縫い付けた糸の枠(札と同じ大きさ)
  const box = spots.map(([x, y]) => `M${x - w / 2 + 5} ${y - h / 2 + 1}H${x + w / 2 - 5}Q${x + w / 2 - 1} ${y - h / 2 + 1} ${x + w / 2 - 1} ${y - h / 2 + 5}V${y + h / 2 - 5}Q${x + w / 2 - 1} ${y + h / 2 - 1} ${x + w / 2 - 5} ${y + h / 2 - 1}H${x - w / 2 + 5}Q${x - w / 2 + 1} ${y + h / 2 - 1} ${x - w / 2 + 1} ${y + h / 2 - 5}V${y - h / 2 + 5}Q${x - w / 2 + 1} ${y - h / 2 + 1} ${x - w / 2 + 5} ${y - h / 2 + 1}Z`).join('');
  html += `<svg class="t63-slots" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path d="${box}" transform="translate(0 1.300)" stroke="#1E2A3A" stroke-opacity=".45"/><path d="${box}" stroke="#CE9658"/></svg>`;
  o.rows.forEach((row, r) => row.forEach((n, i) => { html += at(...G.row(r, i), t63Card(G, n, `data-c="${n}"`)); }));
  seats.forEach((s, k) => {
    const [x, y] = G.tray(k), t = o.tray[s];
    html += at(x, y + G.nm, `<div class="cy3-name t63-name${o.turn === s ? ' turn' : ''}" data-public-seat="${s}" style="max-width:${G.nw}px">${esc(A.name(s))}</div>`);
    if (t) html += at(x, y, t63Card(G, t.card, t.card ? `data-c="${t.card}" data-piece="t6-card-${t.card}" data-in="${s}"` : `data-piece="t6-back-${s}" data-in="${s}"`));
  });
  if (o.turn >= 0) for (let r = 0; r < 4; r++) { // 引き取る列を選ぶ
    const bar = `<span class="t63-pick" data-row="${r}" style="width:${w * 5 + (G.row(0, 1)[0] - G.row(0, 0)[0] - w) * 4 + 8}px;height:${h + 8}px"></span>`;
    html += at(...G.row(r, 2), o.live && o.pick ? moveBtn(A, r, bar, `${r + 1} 列目を引き取る`, 't63-rowbtn') : bar);
  }
  const n = o.hand.length, half = G.mob && n > 5 ? Math.ceil(n / 2) : n, pitch = G.mob ? 90 : n > 9 ? 72 : 76;
  o.hand.forEach((c, i) => {
    const r = i < half ? 0 : 1, m = r ? n - half : half, x = (G.mob ? 280 : 372) + (i - r * half - (m - 1) / 2) * pitch, y = G.mob ? (n > 5 ? 695 + r * 116 : 753) : 507;
    const card = t63Card(G, c, `data-piece="t6-card-${c}"`);
    html += at(x, y, o.live && b.phase === 'choose' ? moveBtn(A, c, card, `${c} を出す`, 't63-handbtn') : card);
  });
  return html;
}
// 前の盤から、めくった札が小さい順に置かれていく途中を組み立てる。つじつまが合わない時(途中の手を見ていない時)は null
function t63Plan(was, b, lr) {
  const same = was.key === `${lr.roundNo}-${lr.turnNo}`, from = same ? was.cnt : 0, rows = was.rows.map((r) => r.slice()), steps = [];
  for (const e of lr.placements.slice(from)) {
    const took = e.took || [];
    if (took.length) { if (String(rows[e.row]) !== String(took)) return null; rows[e.row] = [e.card]; } else rows[e.row].push(e.card);
    steps.push({ ...e, took, i: rows[e.row].length - 1 });
  }
  if (rows.some((r) => r.length > 5) || (b.roundNo === lr.roundNo && String(rows) !== String(b.rows))) return null;
  const gone = new Set(lr.placements.slice(0, from).map((e) => e.card));
  return { reveal: !same, steps, cards: lr.cards.filter((c) => !gone.has(c.card)) };
}
// 動き: 伏せ札をいっせいにめくる → 小さい順に列へ。6 枚目になる札は、先に列の 5 枚を出した人の所へ引き取ってから置く
function t63Play(A, b, plan, was, boxes) {
  const wrap = document.getElementById('boardwrap'), scene = wrap && wrap.querySelector('.nine-scene'), G = t63Geo(b.n), sp = A.speed || 1;
  if (!scene) return;
  const seatAt = (s) => G.tray((s - was.me + b.n) % b.n), el = (c) => scene.querySelector(`[data-c="${c}"]`), home = new Map(), pos = new Map();
  scene.querySelectorAll('[data-c]').forEach((e) => { const p = [parseFloat(e.parentNode.style.left), parseFloat(e.parentNode.style.top)]; home.set(+e.dataset.c, p); pos.set(+e.dataset.c, p); });
  const go = (c, to, t, ms, z) => {
    const e = el(c), h = home.get(c), p = pos.get(c); if (!e || !h) return;
    e.animate([{ transform: `translate(${p[0] - h[0]}px,${p[1] - h[1]}px)` }, { transform: `translate(${to[0] - h[0]}px,${to[1] - h[1]}px)` }], { delay: t * sp, duration: ms * sp, fill: 'forwards', easing: 'cubic-bezier(.3,.1,.25,1)' });
    e.parentNode.animate([{ zIndex: z }, { zIndex: z }], { delay: t * sp, duration: 1, fill: 'forwards' });
    pos.set(c, to);
  };
  let t = 160, late = false; const piles = [];
  if (plan.reveal) {
    // 最後の人の札は、出してからめくる
    for (const { seat, card } of plan.cards) if (!was.tray[seat]) {
      const e = el(card), to = home.get(card), h = seat === was.me && boxes && boxes.get('t6-card-' + card); if (!e) continue; late = true;
      if (h) e.animate([{ transform: `translate(${h.x - to[0]}px,${h.y - to[1]}px)` }, { transform: 'none' }], { duration: 320 * sp, easing: 'cubic-bezier(.2,.9,.3,1)' });
      else t63Enter(e, A, G);
    }
    const t0 = late ? 420 : 60;
    for (const { seat, card } of plan.cards) {
      if (seat === was.me && was.seen) continue;               // 自分の札は初めから表
      const e = el(card); if (!e) continue;
      const back = document.createElement('span'); back.className = 't63-turning'; back.innerHTML = Take6Art.back; e.append(back);
      e.animate([{ transform: 'none' }, { transform: 'scaleX(0)', offset: .5 }, { transform: 'none' }], { delay: t0 * sp, duration: 360 * sp, easing: 'linear' });
      back.animate([{ opacity: 1 }, { opacity: 1, offset: .499 }, { opacity: 0, offset: .5 }, { opacity: 0 }], { delay: t0 * sp, duration: 360 * sp, fill: 'both' });
    }
    A.sfx('CARD_FLIP', t0); t = t0 + 360 + 420;
  }
  for (const e of plan.steps) {
    const home1 = seatAt(e.seat);
    if (e.took.length) {
      e.took.forEach((c, i) => { go(c, [home1[0] + (i - 2) * 1.5, home1[1] + (2 - i) * 2], t + i * 35, 340, 4); piles.push(c); });
      A.sfx('CARD', t);
      const tag = document.createElement('div'); tag.className = 'anchor t63-lossat'; tag.style.left = home1[0] + 'px'; tag.style.top = home1[1] + 'px'; tag.innerHTML = `<span class="t63-loss">+${e.tookBulls}</span>`; scene.append(tag);
      t += 340 + e.took.length * 35 + 60;
      go(e.card, G.row(e.row, e.i), t, 320, 6); A.sfx('CARD', t);
      tag.animate([{ opacity: 0 }, { opacity: 1 }], { delay: (t + 60) * sp, duration: 160 * sp, fill: 'both' }); piles.push(tag);
      t += 320 + 260;
    } else { go(e.card, G.row(e.row, e.i), t, 320, 6); A.sfx('CARD', t); t += 320 + 50; }
  }
  if (piles.length) { // 引き取った札は、少し見せてから片付ける
    t += 320;
    piles.forEach((c) => { const e = typeof c === 'number' ? el(c) : c; if (e) e.animate([{ opacity: 1 }, { opacity: 0 }], { delay: t * sp, duration: 220 * sp, fill: 'forwards' }); });
    t += 220;
  }
  A.anim(t + 60);
}
// ほかの人が札を出した時: 卓の外から布の上へ滑り込む
const t63Enter = (e, A, G) => e.animate([{ transform: G.mob ? 'translate(0,-120px)' : 'translate(170px,0)', opacity: 0 }, { opacity: 1, offset: .5 }, { transform: 'none', opacity: 1 }], { duration: 320 * A.speed, easing: 'cubic-bezier(.2,.9,.3,1)' });
function renderTake6(b, A) {
  prep(A);
  const me = Math.max(0, b.me), lr = b.lastReveal, prev = ninePrev && ninePrev.handle === A.handle ? ninePrev : null, was = prev && prev.t6;
  strip(A, b, (i) => `失点 ${b.totalScores[i]}` + (b.endMode === 'to66' ? isMob() ? `\n今回 ${b.roundScores[i]}` : `(今回 ${b.roundScores[i]})` : ''));
  A.round(b.endMode === 'to66' ? `ラウンド ${b.roundNo} ・ ${b.turnNo} ターン目` : `${b.turnNo} ターン目`);
  const loss = new Map(lr ? lr.placements.map((e) => [e.card, e.tookBulls]) : []);
  A.side(lr && !isMob() ? `<div class="t63-log"><span class="t63-logh">${b.phase === 'rowPick' ? 'このターン' : '前のターン'}</span>${lr.cards.slice().sort((x, y) => x.card - y.card).map((c) => `<span>${esc(A.name(c.seat))}</span><b style="color:${Take6Art.INK[Take6Art.heads(c.card)]}">${c.card}</b><em>${loss.get(c.card) ? `+${loss.get(c.card)}` : ''}</em>`).join('')}</div>` : '');
  const key = lr ? `${lr.roundNo}-${lr.turnNo}` : '', cnt = lr ? lr.placements.length : 0, placed = new Set(lr ? lr.placements.map((e) => e.card) : []);
  // 今の盤: 出す所に、選び終えた人の伏せ札(自分の札は表)。列を選ぶ間は、まだ置かれていない札を表で残す
  const tray = Array(b.n).fill(null);
  if (b.phase === 'choose') b.decided.forEach((d, s) => { if (d) tray[s] = { card: s === b.me && b.myChoice > 0 ? b.myChoice : 0 }; });
  if (b.phase === 'rowPick' && lr) lr.cards.forEach((c) => { if (!placed.has(c.card)) tray[c.seat] = { card: c.card }; });
  const turn = b.phase === 'rowPick' ? b.turn : -1;
  const now = { key, cnt, rows: b.rows.map((r) => r.slice()), tray, me, seen: b.me >= 0, hand: b.myHand || [], round: b.roundNo };
  const base = () => t63Scene(A, b, { me, rows: b.rows, tray, hand: now.hand, turn, pick: turn === b.me, live: true });
  const plan = was && lr && (was.key !== key || was.cnt !== cnt) ? t63Plan(was, b, lr) : null;
  A.acts([]);
  if (plan && !A.reduce) {
    const open = Array(b.n).fill(null), out = new Set(plan.cards.map((c) => c.card));
    plan.cards.forEach((c) => { open[c.seat] = { card: c.card }; });
    const film = t63Scene(A, b, { me: was.me, rows: was.rows, tray: open, hand: was.me === me ? was.hand.filter((c) => !out.has(c)) : [], turn: -1 });
    const boxes = prev.boxes, k = { ...prev, boxes: new Map([...boxes].filter(([n]) => !out.has(+n.slice(8)))) };
    ninePrev = k; T63.stage(A, b, `<div class="nine-was" inert>${film}</div>`, () => {});
    t63Play(A, b, plan, was, boxes);
    ninePrev.t6 = now; A.after(() => A.redraw());
    return;
  }
  let html = base();
  const still = plan && A.reduce; // 動きの省略: 何を出したかと失点だけを、少しの間 出す所に残す
  if (still) {
    const G = t63Geo(b.n);
    html += `<div class="nine-was t63-still" inert>${plan.cards.filter((c) => placed.has(c.card)).map((c) => { const [x, y] = G.tray((c.seat - me + b.n) % b.n), e = lr.placements.find((q) => q.card === c.card); return at(x, y, t63Card(G, c.card)) + (e.tookBulls ? at(x, y, `<span class="t63-loss">+${e.tookBulls}</span>`) : ''); }).join('')}</div>`;
    const mv = A.view.moves, hd = A.handle;
    setTimeout(() => { if (A.view && A.view.moves === mv && A.handle === hd) document.querySelectorAll('#boardwrap .t63-still').forEach((e) => e.remove()); }, 1800);
  }
  T63.stage(A, b, html, tapMove(A), (wrap) => {
    const G = t63Geo(b.n); if (!was) return;
    wrap.querySelectorAll('[data-piece^="t6-back-"]').forEach((e) => { if (!was.tray[+e.dataset.in]) { t63Enter(e, A, G); A.anim(330); } });
  });
  // 次のラウンド: 新しい手札を下から配る
  if (was && was.round !== b.roundNo && !A.reduce && now.hand.length) {
    document.querySelectorAll('#boardwrap .t63-handbtn .t63-card').forEach((e, i) => e.animate([{ transform: 'translateY(150px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { delay: i * 35 * A.speed, duration: 320 * A.speed, fill: 'backwards', easing: 'cubic-bezier(.2,.9,.3,1)' }));
    A.anim(700);
  }
  if (ninePrev) ninePrev.t6 = now;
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
// 札・横の欄(平面の盤と、立体の盤 t3-blokus.mjs で共通)。my = 今、自分が置ける
function bkSide(b, A) {
  prep(A);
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
  return { my: A.canPlay && !b.finished && b.currentSeat === b.me };
}
// 置ける場所がなくて飛ばされた色・人の知らせ(無ければ空)
const bkNote = (b, A) => (b.lastAction && b.lastAction.skipped && b.lastAction.skipped.length && !b.finished ? `${esc(b.lastAction.skipped.map((c) => BK_NAMES[c]).join('・'))} は置ける場所がなくパス` : b.lastAction && b.lastAction.type === 'pass' ? `${esc(A.name(b.lastAction.seat))} は置ける場所がなくパス` : '');
// 自分の置けるブロックがなくなったら、対局に1回だけカットインで知らせる
let bkStuckCut = null;
function bkStuck(b, A, stuck) {
  if (!stuck || b.finished || bkStuckCut === A.handle) return; bkStuckCut = A.handle;
  A.cut({ text: '置けるブロックがありません', sub: 'この手番はパスしてください', tone: 'red', font: 'mo', ms: 1900 });
}
window.BLOK = { side: bkSide, note: bkNote, stuck: bkStuck, rot: BK_ROT_ICON };
function renderBlokus(b, A) {
  bkSide(b, A);
  const NC = window.__nineCore && window.__nineCore.blokus;
  const myTurn = !b.finished && b.currentSeat === b.me && A.view.human;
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
  { const note = bkNote(b, A); if (note) html += at(G.bcx, G.bcy + G.frame / 2 - 34, `<span class="bk-note">${note}</span>`); }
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
  bkStuck(b, A, NC && myTurn && A.canPlay && remaining.length > 0 && byPiece.size === 0);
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
// 札・選んでいる物・押した時の動き・ボタン(平面の盤と、立体の盤 t3-quoridor.mjs で共通)
function qdUi(b, A) {
  prep(A);
  // 札の絵は、その人のコマの色と形(前は名前の頭文字の丸で、盤のコマの色と違っていた)
  A.strip(A.view.seats.map((_, i) => `<div class="pl${A.view.toMove === i && !A.view.outcome ? ' turn' : ''}"><span class="dot pic"><svg viewBox="0 0 40 40"><path d="M9 36.500q0-4.500 4.500-5.500q3.500-3 3.500-10.500h6q0 7.500 3.500 10.500q4.500 1 4.500 5.500z" fill="${QD_COLORS[i]}"/><circle cx="20" cy="13" r="8.500" fill="${QD_COLORS[i]}"/><ellipse cx="17" cy="9.800" rx="3" ry="2" fill="#fff" opacity=".45" transform="rotate(-30 17 9.800)"/></svg></span><span class="who"><span class="nm">${esc(A.name(i))}</span><span class="nt">壁 ${isMob() ? '' : 'あと '}<span class="snum">${b.wallsLeft[i]}</span>${isMob() ? '' : ' '}枚</span></span></div>`).join(''));
  A.round('');
  A.side(`<div class="kv"><span>手番</span><b>${esc(A.name(b.turn))}</b></div>`);
  const mine = A.canPlay && b.turn === b.me, selOk = A.sel && A.sel.kind === 'quoridor' && A.sel.moves === A.view.moves;
  const ghost = selOk ? A.sel.wall : null, pawnSel = selOk && !!A.sel.pawn, code = (w) => 100 + (w.y * 8 + w.x) * 2 + (w.vertical ? 1 : 0), mv = ghost ? code(ghost) : -1;
  const set = (o) => { A.sel = o ? Object.assign({ kind: 'quoridor', moves: A.view.moves }, o) : null; };
  return {
    mine, ghost, pawnSel, mv, code, set, canWall: mine && b.wallsLeft[b.me] > 0,
    // d = 押した所の data-*、vertical = 立体の盤で、指した溝の向き(分からなければ横)
    tap(d, vertical = false) {
      // 自分のコマをタップ: 選んでから、行き先をタップして動かす
      if (d.qpawn != null && +d.qpawn === b.me && mine) { set(pawnSel ? null : { pawn: true }); A.sfx('TILE', 0, { volume: .35 }); A.redraw(); return; }
      if (d.qdhit && A.canPlay) {
        const [x, y] = d.qdhit.split(',').map(Number);
        // 同じ交点をもう一度タップしたら向きを変える
        const same = ghost && ghost.x === x && ghost.y === y; set({ wall: { x, y, vertical: same ? !ghost.vertical : vertical } }); A.sfx('TILE', 0, { volume: .4 }); A.redraw(); return;
      }
      // コマ選択中に何もない所をタップしたら選択を外す
      if (d.m == null && pawnSel) { set(null); A.redraw(); return; }
      tapMove(A)(d);
    },
    // ボタンは消さずに常時表示し、使えない時はグレーアウトする
    acts() { A.acts([{ label: '向きを変える', fn: () => { if (!ghost) return; set({ wall: { x: ghost.x, y: ghost.y, vertical: !ghost.vertical } }); A.redraw(); }, enabled: mine && !!ghost }, { label: '壁を置く', move: mv, cls: 'gold', enabled: mine && !!ghost && A.legal.has(mv) }]); },
  };
}
window.QUORI = { ui: qdUi, colors: QD_COLORS };
function renderQuoridor(b, A) {
  const ui = qdUi(b, A), { ghost, pawnSel } = ui;
  const me = b.me >= 0 ? b.me : 0;
  // 自分の開始辺が下に来るよう盤を回す(セル座標の変換)
  const rot = me;
  const tf = (x, y) => rot === 1 ? [8 - x, 8 - y] : rot === 2 ? [y, 8 - x] : rot === 3 ? [8 - y, x] : [x, y];
  const tfC = (x, y) => rot === 1 ? [9 - x, 9 - y] : rot === 2 ? [y, 9 - x] : rot === 3 ? [9 - y, x] : [x, y];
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
  stage(A, b, html, (d) => ui.tap(d), (wrap, prev) => {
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
  ui.acts();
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
// 盤(10×10)。o: { id, x, y, cell, labels, ships:[{index,cells,sunk}], board(状態の配列), tap, hide:Set(描かないマス), hideShip, sea(海の絵の番号) }
function bsBoardSvg(o) {
  const c = o.cell, X = (k) => (k % 10) * c, Y = (k) => Math.floor(k / 10) * c, S = c * 10;
  const lp = o.labels ? Math.round(c * 0.6) : 0;
  let s = `<svg class="bs-svg" data-id="${o.id}" style="position:absolute;left:${o.x - lp}px;top:${o.y - lp}px;overflow:visible" width="${S + lp}" height="${S + lp}" viewBox="${-lp} ${-lp} ${S + lp} ${S + lp}">`;
  const sea = o.sea || 1;
  s += `<rect width="${S}" height="${S}" fill="#A9C2C9"/><image href="assets/battleship/sea-${sea}.webp" width="${S}" height="${S}" preserveAspectRatio="none"/>` + (BOARDART.FINE ? `<image href="assets/battleship/sea-${sea}${BOARDART.FINE}.webp" width="${S}" height="${S}" preserveAspectRatio="none"/>` : '');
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
// 直前の射撃の演出(js/boards/bs-fx.js)を、盤の上の層で流す。geo: 盤 { x, y, cell }。終わるまでの時間(ms)を返す
function bsPlayShotFx(la, geo, ships, key) {
  const layer = document.querySelector('.bs-fx'); if (!layer || !window.BSFX) return 0;
  const k = la.cell, c = geo.cell, svg = (w, h, t) => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="overflow:visible;display:block">${t}</svg>`;
  const o = { x: geo.x + (k % 10 + .5) * c, y: geo.y + (Math.floor(k / 10) + .5) * c, c, seed: k * 97 + key.length * 13 + 5, hit: !!la.hit, from: k % 10 < 5 ? 1 : -1, pin: svg(c, c, bsMark(la.hit ? 'hit' : 'miss', c / 2, c / 2, c)) };
  const sh = la.hit && la.sunk ? (ships || []).find((s) => s.index === la.shipIdx && s.cells) : null;
  if (sh) { const g = bsShipGeom(sh.cells); o.sink = { px: geo.x + g.x0 * c, py: geo.y + g.y0 * c, len: g.len, horiz: g.horiz, idx: la.shipIdx, at: sh.cells.slice().sort((a, b) => a - b).indexOf(k) }; o.wreck = svg((g.horiz ? g.len : 1) * c, (g.horiz ? 1 : g.len) * c, bsWreck(g.len, la.shipIdx, c, g.horiz)); }
  return BSFX.play(layer, o);
}
// 配置 → 攻撃 のつなぎ: 並べた自分の海が、縮みながら右の「自分の海域」へ動き、その後に敵の海域などが現れる。
// 途中で描き直されても、続きから動かす(bsMove.t0)
const BS_MOVE = 1150; let bsPhase = null, bsMove = null;
function bsTransit(A, b, from, to) {
  const was = bsPhase; bsPhase = { h: A.handle, p: b.phase }; if (was && was.h === A.handle && was.p === 'place' && b.phase === 'battle' && !A.reduce) { bsMove = { h: A.handle, t0: performance.now() }; A.anim(BS_MOVE / (A.speed || 1)); }
  const e = bsMove ? performance.now() - bsMove.t0 : 1e9; if (!bsMove || bsMove.h !== A.handle || b.phase !== 'battle' || e >= BS_MOVE) { bsMove = null; return; }
  const sc = document.querySelector('#boardwrap .nine-scene'); if (!sc) return; const go = (el, kf, o) => { const a = el.animate(kf, { fill: 'both', ...o }); a.currentTime = e; }, own = sc.querySelector('.bs-svg[data-id="o"]'), plates = [...sc.querySelectorAll('.anchor.bs-left')], mine = plates[plates.length - 1];
  const lp = own.viewBox.baseVal.x, ease = 'cubic-bezier(.45,.05,.2,1)'; own.style.transformOrigin = `${-lp}px ${-lp}px`; own.style.zIndex = 4;
  go(own, [{ transform: `translate(${from.x - to.x}px,${from.y - to.y}px) scale(${from.cell / to.cell})` }, { transform: 'none' }], { duration: 780, easing: ease });
  if (mine) go(mine, [{ transform: `translate(${from.px - parseFloat(mine.style.left)}px,${from.py - parseFloat(mine.style.top)}px) translate(0,-50%)` }, { transform: 'translate(0,-50%)' }], { duration: 780, easing: ease });
  for (const el of sc.children) if (el !== own && el !== mine && !el.matches('.bs-table,.bs-fx')) { const big = el.matches('.bs-svg'); go(el, [{ opacity: 0 }, { opacity: 1 }], { duration: big ? 520 : 380, delay: big ? 430 : 700, easing: 'ease-out' }); }
}

// ================================================================ バトルシップの操作(2026-12-28 作り直し)
// 配置: 5 隻は初めから海に並んでいる。つかんで動かす・押すとその場で回る・「並べ直す」・「決定」。どう動かしても、置ける形にしかならない。
//   2 人同時(下書き)で、「決定」を押した艦は、自分の番が来た時に 1 隻ずつ送る。規則の手の順番(1 番の人の 5 隻 → 2 番の人の 5 隻)は変えない。
// 攻撃: マウスは、乗せると照準が付き、押すと撃つ。指は、なぞって狙い、「発射」(か、狙ったマスをもう一度押す)で撃つ。相手の番の間も狙える。
// 「アニメーションの省略」の時も、判定の結果(めくった札・合計・ダイスの数)は止めた絵で出し、少し後に消す(QA B2-LIAR-SHOW: 結果が見えずに次へ進んだ)
function nineStillReveal(A) {
  if (!A.reduce) return;
  const mv = A.view.moves, hd = A.handle;
  setTimeout(() => { if (A.view && A.view.moves === mv && A.handle === hd && document.querySelector('#boardwrap .cy-reveal')) A.redraw(); }, 1800);
}
let bsDraft = null, bsSendKey = '', bsP = null, bsHold = null, bsPick = -1, bsPtr = 'mouse', bsAim = { key: '', cell: -1 }, bsSlide = null;
const bsLoad = (b) => { try { const sv = JSON.parse(localStorage.getItem('asobi-bsdraft') || 'null'); return sv && sv.r === lastRecord ? sv : null; } catch (e) { return null; } };
function bsSave(A, b, draft) {
  try {
    if (A.isOnline || typeof lastRecord !== 'string') return;
    const sv = bsLoad(b), by = (sv && sv.by) || {};
    by[b.me] = draft.ships; localStorage.setItem('asobi-bsdraft', JSON.stringify({ r: lastRecord, by }));
  } catch (e) {}
}
function bsDraftFor(A, b) {
  // 通信の参加者は、相手の手が届くたびに handle が作り直されるので、対局ごとに変わる token を使う
  const key = token + ':' + b.me, adj = b.noAdjacent || 'off';
  if (!bsDraft || bsDraft.key !== key) {
    bsDraft = { key, ships: [null, null, null, null, null], ok: false };
    // 続きから・読み込み直しでも、「決定」の前に並べた艦を残す(QA B2-BS-01)。席ごとに分けて残す
    const sv = !A.isOnline && bsLoad(b), mine = sv && sv.by && sv.by[b.me];
    if (Array.isArray(mine)) mine.slice(0, 5).forEach((d, i) => { if (d && bsDraftOk(bsDraft, i, d.dir, d.cell, adj)) bsDraft.ships[i] = d; });
  }
  b.myShips.forEach((sh, i) => { if (sh.placed && sh.cells) { const g = bsShipGeom(sh.cells); bsDraft.ships[i] = { dir: g.horiz ? 0 : 1, cell: g.y0 * 10 + g.x0 }; } });
  if (bsDraft.ships.some((d) => !d)) bsFill(bsDraft, adj, (i) => !!bsDraft.ships[i]);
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
// 5 隻をでたらめに並べる。keep(i) の艦は動かさない
function bsFill(draft, adj, keep) {
  for (let t = 0; t < 300; t++) {
    const ships = draft.ships.map((d, i) => (keep(i) ? d : null)), tmp = { ships };
    for (let i = 0; i < 5; i++) {
      if (ships[i]) continue;
      const can = []; for (let dir = 0; dir < 2; dir++) for (let k = 0; k < 100; k++) if (bsDraftOk(tmp, i, dir, k, adj)) can.push({ dir, cell: k });
      if (!can.length) break;
      ships[i] = can[Math.floor(Math.random() * can.length)];
    }
    if (ships.every(Boolean)) { draft.ships = ships; return; }
  }
}
// (fx, fy) に一番近い、置ける場所。離れすぎている時は -1
function bsNear(draft, idx, dir, fx, fy, adj, max = 2.4) {
  let best = -1, bd = max * max;
  for (let k = 0; k < 100; k++) {
    const d = (k % 10 - fx) ** 2 + (Math.floor(k / 10) - fy) ** 2;
    if (d < bd && bsDraftOk(draft, idx, dir, k, adj)) { best = k; bd = d; }
  }
  return best;
}
// ---- 配置の盤の部品(描き直しても、つかんでいる艦が続くように、今の盤をその都度探す)
const bsFleetEl = () => document.querySelector('#boardwrap .bs-fleet');
const bsShipEl = (i) => document.querySelector(`#boardwrap .bs-ship[data-bsship="${i}"]`);
const bsBox = (i, dir) => { const c = bsP.geo.cell, L = BS_FLEET[i] * c; return dir ? [c, L] : [L, c]; };
const bsArt = (i, dir) => { const [w, h] = bsBox(i, dir); return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" style="overflow:visible">${bsShipAt(BS_FLEET[i], i, bsP.geo.cell, !dir)}</svg>`; };
function bsPutEl(i, dir, x, y) {   // 艦の絵を (x, y) マスの所へ置く
  const el = bsShipEl(i); if (!el) return null;
  const c = bsP.geo.cell, [w, h] = bsBox(i, dir);
  if (el.dataset.dir !== String(dir)) { el.dataset.dir = dir; el.innerHTML = bsArt(i, dir); }
  el.style.left = x * c + 'px'; el.style.top = y * c + 'px'; el.style.width = w + 'px'; el.style.height = h + 'px';
  return el;
}
const bsGo = (el, from, ms, ease = 'cubic-bezier(.22,.8,.3,1)') => { if (el && !bsP.A.reduce) el.animate([{ transform: from }, { transform: 'none' }], { duration: ms, easing: ease }); };
// 下書きの場所へ動かす。from = 今見えている場所 { dir, x, y }
function bsSettle(i, from, ms = 200) {
  const d = bsP.draft.ships[i], c = bsP.geo.cell, x = d.cell % 10, y = Math.floor(d.cell / 10), el = bsPutEl(i, d.dir, x, y);
  if (!el) return;
  el.classList.remove('up');
  const [w0, h0] = bsBox(i, from.dir), [w, h] = bsBox(i, d.dir);
  const dx = from.x * c + w0 / 2 - x * c - w / 2, dy = from.y * c + h0 / 2 - y * c - h / 2, turn = from.dir === d.dir ? 0 : d.dir ? -90 : 90;
  if (turn || Math.abs(dx) + Math.abs(dy) > 1) bsGo(el, `translate(${dx}px,${dy}px) rotate(${turn}deg)`, ms);
}
function bsLand(i, dir, k, bad) {   // 置かれる場所(艦と同じ大きさ)
  const el = document.querySelector('#boardwrap .bs-land'); if (!el) return;
  if (i == null || i < 0) { el.style.display = 'none'; return; }
  const c = bsP.geo.cell, [w, h] = bsBox(i, dir);
  el.style.cssText = `display:block;left:${(k % 10) * c}px;top:${Math.floor(k / 10) * c}px;width:${w}px;height:${h}px`; el.classList.toggle('back', !!bad);
}
const bsAt = (e) => { const r = bsFleetEl().getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 10, (e.clientY - r.top) / r.height * 10]; };
const bsFree = (i) => bsP && !bsP.draft.ok && i >= 0 && !bsP.fixed(i);
// 押した所(pivot = 艦の中の何マス目か)を軸に、その場で回す。入らない時は一番近い所へ
function bsTurn(i, pivot) {
  if (!bsFree(i)) return;
  const d = bsP.draft.ships[i], x = d.cell % 10, y = Math.floor(d.cell / 10), nd = 1 - d.dir;
  const g = pivot == null ? Math.floor((BS_FLEET[i] - 1) / 2) : Math.max(0, Math.min(BS_FLEET[i] - 1, pivot));
  const k = bsNear(bsP.draft, i, nd, nd ? x + g : x - g, nd ? y - g : y + g, bsP.adj, 20);
  const el = bsShipEl(i); if (k < 0) { if (el && !bsP.A.reduce) el.animate([{ rotate: '0deg' }, { rotate: '7deg' }, { rotate: '-7deg' }, { rotate: '0deg' }], { duration: 220 }); return; }
  bsP.draft.ships[i] = { dir: nd, cell: k };
  bsSettle(i, { dir: d.dir, x, y }, 190); bsSave(bsP.A, bsP.b, bsP.draft); bsP.A.sfx('TILE', 0, { volume: .4 });
}
// ---- つかんでいる艦。gx, gy = つかんだ所(艦の左上から何マス)
function bsLift(i, gx, gy, by) {
  const d = bsP.draft.ships[i];
  bsHold = { i, key: bsP.draft.key, by, dir: d.dir, was: { ...d }, gx, gy, x: d.cell % 10 + gx, y: Math.floor(d.cell / 10) + gy, to: d.cell, on: true };
  bsP.A.sfx('TILE', 0, { volume: .3 }); bsFollow();
}
function bsFollow() {
  const g = bsHold; if (!g || !bsP) return;
  const fx = g.x - g.gx, fy = g.y - g.gy, el = bsPutEl(g.i, g.dir, fx, fy);
  if (el) { el.classList.add('up'); }
  g.to = bsNear(bsP.draft, g.i, g.dir, fx, fy, bsP.adj);
  if (g.to >= 0) bsLand(g.i, g.dir, g.to); else bsLand(g.i, g.was.dir, g.was.cell, true);
}
function bsHoldTurn() {   // 持ったまま回す。つかんだ所を軸に
  const g = bsHold, c = bsP.geo.cell; g.dir = 1 - g.dir; [g.gx, g.gy] = [g.gy, g.gx];
  bsFollow();
  const el = bsShipEl(g.i); if (el) { el.style.transformOrigin = `${g.gx * c}px ${g.gy * c}px`; bsGo(el, `rotate(${g.dir ? -90 : 90}deg)`, 150); setTimeout(() => { el.style.transformOrigin = ''; }, 160); }
  bsP.A.sfx('TILE', 0, { volume: .3 });
}
function bsDrop(cancel) {
  const g = bsHold; bsHold = null; if (!g || !bsP || g.key !== bsP.draft.key) return;
  bsP.draft.ships[g.i] = !cancel && g.to >= 0 ? { dir: g.dir, cell: g.to } : g.was;
  bsLand(-1); bsSettle(g.i, { dir: g.dir, x: g.x - g.gx, y: g.y - g.gy }, g.to >= 0 && !cancel ? 130 : 260);
  bsSave(bsP.A, bsP.b, bsP.draft); bsP.A.sfx('TILE', 60, { volume: .8 });
}
function bsShuffle() {
  if (!bsP || bsP.draft.ok) return;
  bsHold = null; bsLand(-1);
  const was = bsP.draft.ships.map((d) => ({ dir: d.dir, x: d.cell % 10, y: Math.floor(d.cell / 10) }));
  bsFill(bsP.draft, bsP.adj, bsP.fixed);
  was.forEach((d, i) => bsSettle(i, d, 300)); bsSave(bsP.A, bsP.b, bsP.draft); bsP.A.sfx('TILE', 0, { volume: .6 });
}
const bsPivot = (i, x, y) => { const d = bsP.draft.ships[i]; return d.dir ? Math.floor(y) - Math.floor(d.cell / 10) : Math.floor(x) - d.cell % 10; };
const bsShipOn = (x, y) => { const k = Math.floor(y) * 10 + Math.floor(x); return x < 0 || y < 0 || x >= 10 || y >= 10 ? -1 : bsP.draft.ships.findIndex((d, i) => d && bsDraftCells(i, d).includes(k)); };
function bsPlaceEvents(scene) {
  const layer = scene.querySelector('.bs-fleet');
  layer.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || bsHold) return;
    const [x, y] = bsAt(e), i = bsShipOn(x, y); if (!bsFree(i)) return;
    const d = bsP.draft.ships[i];
    bsHold = { i, key: bsP.draft.key, by: 'ptr', id: e.pointerId, dir: d.dir, was: { ...d }, gx: x - d.cell % 10, gy: y - Math.floor(d.cell / 10), x, y, sx: e.clientX, sy: e.clientY, to: d.cell, on: false };
    if (e.pointerType !== 'touch') e.preventDefault();   // 指は CSS の touch-action:none で画面を動かさない
  });
  layer.addEventListener('contextmenu', (e) => { e.preventDefault(); if (bsHold) return; const [x, y] = bsAt(e), i = bsShipOn(x, y); if (i >= 0) bsTurn(i, bsPivot(i, x, y)); });
  // 本物のマウス・指は上の pointerdown で済ませる。ここはパッドのカーソル(作ったクリック)だけ: 押すと持ち上げ、もう一度押すと置く
  layer.addEventListener('click', (e) => {
    e.stopPropagation(); if (e.isTrusted || bsP.draft.ok) return;
    const [x, y] = bsAt(e);
    if (bsHold) { bsHold.x = Math.floor(x) + bsHold.gx - Math.floor(bsHold.gx); bsHold.y = Math.floor(y) + bsHold.gy - Math.floor(bsHold.gy); bsFollow(); bsDrop(false); return; }
    const i = bsShipOn(x, y); if (!bsFree(i)) return;
    const d = bsP.draft.ships[i]; bsLift(i, Math.floor(x) - d.cell % 10, Math.floor(y) - Math.floor(d.cell / 10), 'pad');
  });
}
window.addEventListener('pointerdown', (e) => { bsPtr = e.pointerType || 'mouse'; }, true);
window.addEventListener('pointermove', (e) => {
  const g = bsHold;
  if (g && g.by === 'ptr' && e.pointerId === g.id && bsP && bsFleetEl()) {
    if (e.button === 2 && (e.buttons & 2) && g.on) { bsHoldTurn(); return; }   // 持ったまま右ボタン
    if (!g.on) { if (Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < 6) return; g.on = true; bsP.A.sfx('TILE', 0, { volume: .3 }); }
    [g.x, g.y] = bsAt(e); bsFollow();
  } else if (g && g.by === 'pad' && bsP && bsFleetEl()) { [g.x, g.y] = bsAt(e); bsFollow(); }
});
const bsUp = (cancel) => (e) => {
  const g = bsHold; if (!g || g.by !== 'ptr' || e.pointerId !== g.id) return;
  if (!bsP || !bsFleetEl()) { bsHold = null; return; }
  if (g.on) return bsDrop(cancel);
  bsHold = null; if (!cancel) bsTurn(g.i, bsPivot(g.i, g.x, g.y));
};
window.addEventListener('pointerup', bsUp(false)); window.addEventListener('pointercancel', bsUp(true));
let bsWheelAt = 0;
window.addEventListener('wheel', (e) => { if (!bsHold || !bsHold.on || !bsP || !bsFleetEl()) return; e.preventDefault(); if (e.timeStamp - bsWheelAt > 220) { bsWheelAt = e.timeStamp; bsHoldTurn(); } }, { passive: false });
// キーボード: 矢印で艦を選び、Enter で持つ・置く、持っている間は矢印で動かす、R で回す
function bsPlaceKey(e) {
  if (bsP.draft.ok) return false;
  const v = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], ring = () => document.querySelectorAll('#boardwrap .bs-ship').forEach((el) => el.classList.toggle('pick', +el.dataset.bsship === bsPick));
  if (/^r$/i.test(e.key)) { if (bsHold && bsHold.on) bsHoldTurn(); else if (bsPick >= 0) bsTurn(bsPick); else return false; return true; }
  if (e.key === 'Escape') { if (!bsHold || !bsHold.on) return false; bsDrop(true); return true; }
  if (v) {
    if (bsHold && bsHold.on) {
      const g = bsHold, [w, h] = g.dir ? [1, BS_FLEET[g.i]] : [BS_FLEET[g.i], 1];
      g.x = Math.max(0, Math.min(10 - w, Math.round(g.x - g.gx) + v[0])) + g.gx; g.y = Math.max(0, Math.min(10 - h, Math.round(g.y - g.gy) + v[1])) + g.gy; bsFollow(); return true;
    }
    const free = [0, 1, 2, 3, 4].filter(bsFree); if (!free.length) return false;
    bsPick = free[(free.indexOf(bsPick) + (v[0] + v[1] > 0 || bsPick < 0 ? 1 : free.length - 1)) % free.length]; ring(); return true;
  }
  if (e.key === 'Enter' || e.key === ' ') { if (bsHold && bsHold.on) { bsDrop(false); return true; } if (!bsFree(bsPick)) return false; bsLift(bsPick, .5, .5, 'key'); return true; }
  return false;
}
// パッドの割り当て(gamepad.js から)。回す = 持っている艦か、カーソルの下の艦
window.__bsPad = (a, x, y) => {
  if (a !== 'rotate' || !bsP || !bsFleetEl() || bsP.draft.ok) return;
  if (bsHold && bsHold.on) return bsHoldTurn();
  const [cx, cy] = bsAt({ clientX: x, clientY: y }), i = bsShipOn(cx, cy); if (i >= 0) bsTurn(i, bsPivot(i, cx, cy));
};
// ---- 攻撃の照準。盤を描き直さず、上に重ねた絵だけを動かす
function bsAimPaint(geo, k) {
  const el = document.querySelector('#boardwrap .bs-aimsvg'); if (!el || el.dataset.k === String(k)) return;
  el.dataset.k = k;
  const c = geo.cell, S = c * 10, X = (k % 10) * c, Y = Math.floor(k / 10) * c, x = X + c / 2, y = Y + c / 2, r = c * .36, q = c * .62, i = c * .16, lp = Math.round(c * .6);
  el.innerHTML = k < 0 ? '' : `<path d="M0 ${Y}h${S}v${c}H0zM${X} 0h${c}v${S}h${-c}z" fill="#F4EBD3" opacity=".34"/><rect x="${X + 2}" y="${-lp - 3}" width="${c - 4}" height="${lp - 1}" rx="3" fill="${BS_RED}"/><rect x="${-lp - 3}" y="${Y + 5}" width="${lp - 1}" height="${c - 10}" rx="3" fill="${BS_RED}"/><g class="bs-coord on" text-anchor="middle" font-size="${Math.round(c * .46)}"><text x="${x}" y="${-lp * .32}">${'ABCDEFGHIJ'[k % 10]}</text><text x="${-lp * .5 - 2}" y="${Y + c * .66}">${Math.floor(k / 10) + 1}</text></g>` +
    `<g fill="none" stroke="${BS_RED}" stroke-width="${Math.max(2, c * .065)}" stroke-linecap="round"><circle cx="${x}" cy="${y}" r="${r}"/><path d="M${x - q} ${y}H${x - i}M${x + i} ${y}H${x + q}M${x} ${y - q}V${y - i}M${x} ${y + i}V${y + q}"/></g>`;
}
function bsAimEvents(scene, S) {   // S: { geo, can(k), myTurn, fire(k), set(k) }
  const sea = scene.querySelector('.bs-svg[data-id="e"]'); if (!sea) return;
  const cellAt = (e) => { const r = scene.querySelector('.bs-aimbox').getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * 10), y = Math.floor((e.clientY - r.top) / r.height * 10); return x < 0 || y < 0 || x > 9 || y > 9 ? -1 : y * 10 + x; };
  S.cellAt = cellAt;
  sea.addEventListener('pointermove', (e) => { if (e.pointerType === 'touch' || !S.myTurn) return; const k = cellAt(e); bsAimPaint(S.geo, S.can(k) ? k : bsAim.cell); });
  sea.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') bsAimPaint(S.geo, bsAim.cell); });
  sea.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    const k = cellAt(e); bsSlide = { id: e.pointerId, S, same: k === bsAim.cell, k }; bsAimPaint(S.geo, S.can(k) ? k : -1);
  });
}
window.addEventListener('pointermove', (e) => {
  const g = bsSlide; if (!g || e.pointerId !== g.id || !document.querySelector('#boardwrap .bs-aimbox')) return;
  const k = g.S.cellAt(e); if (k !== g.k) { g.same = false; g.k = k; bsAimPaint(g.S.geo, g.S.can(k) ? k : -1); }
});
const bsSlideEnd = (cancel) => (e) => {
  const g = bsSlide; if (!g || e.pointerId !== g.id) return; bsSlide = null;
  if (cancel || !document.querySelector('#boardwrap .bs-aimbox')) return bsAimPaint(g.S.geo, bsAim.cell);
  if (g.same && g.S.can(g.k)) return g.S.fire(g.k);
  g.S.set(g.S.can(g.k) ? g.k : -1);
};
window.addEventListener('pointerup', bsSlideEnd(false)); window.addEventListener('pointercancel', bsSlideEnd(true));

// ================================================================ バトルシップの盤
// 砲撃の記録(側板の「最近の砲撃」)。view には履歴が無いので、この画面で見た射撃を覚えておく
let bsLog = { handle: null, list: [] };
function renderBattleship(b, A) {
  prep(A);
  if (b.phase === 'place') { bsPhase = { h: A.handle, p: 'place' }; if (window.BSFX) BSFX.warm(); }
  BOARDART.preload([...[0, 1, 2, 3, 4].flatMap((i) => [`ship-${i}`, `ship-${i}v`]), 'pin-w', 'pin-r', '../battleship/sea-1' + BOARDART.FINE, '../battleship/sea-2' + BOARDART.FINE]);
  const me = b.me, foe = me >= 0 ? 1 - me : -1;
  const mob = mobV();
  const alive = (ships) => ships ? ships.filter((s) => !s.sunk).length : 5;
  // 側板: 両者とも同じ形(「残り 4 隻」+艦の形の印 5 つ)。数が変わっても位置が動かない
  const pips = (n) => `<span class="bs-pips">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < n ? '' : 'off'}"></i>`).join('')}</span>`;
  A.strip(A.view.seats.map((s, i) => {
    let det;
    const mine = i === me && bsDraft && bsDraft.key === token + ':' + me ? bsDraft : null;
    if (b.phase === 'place') det = b.placedCounts[i] >= 5 || (mine && mine.ok) ? '準備OK' : '配置中';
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
    const bsT = A.reduce || !window.BSFX ? 120 : BSFX.FALL;   // 弾が落ちた時
    if (la.sunk) { A.sfx('TAKE', bsT, { volume: .9 }); A.sfx('TAKE', bsT + 260, { volume: .7, rate: .8 }); }
    else if (la.hit) A.sfx('TAKE', bsT, { volume: .8 });
    else A.sfx('MARBLE', bsT, { volume: .55, rate: .55 });
  }
  const coord = (k) => `${'ABCDEFGHIJ'[k % 10]}${Math.floor(k / 10) + 1}`;
  if (!isMob() && (b.phase === 'battle' || b.phase === 'done')) {
    const rows = bsLog.list.slice(0, 4).map((e) => `<div class="bs-logrow"><span class="bs-who">${esc(A.name(e.seat))}</span><span class="bs-cd">${coord(e.cell)}</span><span class="bs-res"><i class="${e.sunk ? 'sunk' : e.hit ? 'hit' : ''}"></i>${e.sunk ? `撃沈 ${BS_NAMES[e.ship]}` : e.hit ? '命中' : '外れ'}</span></div>`).join('');
    A.side(`<div class="bs-log">${rows ? `<h4>最近の砲撃</h4>${rows}` : ''}</div>`);
  } else A.side('');
  let html = `<div class="bs-table${mob ? ' mob' : ''}"></div>`;
  const acts = [];
  const plate = (x, y, t, sub = '') => at(x, y, `<div class="bs-plate">${t}${sub ? `<span class="sub">${sub}</span>` : ''}</div>`).replace('class="anchor"', 'class="anchor bs-left"');
  // 盤の位置(PC 900×560 / スマホ 560×880)。place = 配置の海
  const G = mob
    ? { big: { x: 52, y: 68, cell: 48 }, small: { x: 40, y: 636, cell: 21 }, place: { x: 52, y: 190, cell: 48 } }
    : { big: { x: 66, y: 70, cell: 42 }, small: { x: 584, y: 74, cell: 25 }, place: { x: 229, y: 64, cell: 46 } };
  const myCtl = me >= 0 && A.view.seats && A.view.seats[me] && A.view.seats[me].human && !A.view.seats[me].remote && !A.view.outcome && !isMySeatAutoCpu();
  if (b.phase === 'place' && myCtl) {
    // ===== 配置(2 人同時。手元で並べて「決定」) =====
    const draft = bsDraftFor(A, b), adj = b.noAdjacent || 'off', geo = G.place;
    const fixed = (i) => !!b.myShips[i].placed;   // もう送った艦は動かせない
    bsP = { A, b, draft, adj, geo, fixed }; bsSave(A, b, draft);
    if (bsHold && (bsHold.key !== draft.key || draft.ok || fixed(bsHold.i))) bsHold = null;
    const c = geo.cell, foeReady = b.placedCounts[foe] >= 5;
    html += plate(mob ? 30 : 44, mob ? 23 : 35, '自分の海域');
    html += bsBoardSvg({ id: 'p', sea: 2, x: geo.x, y: geo.y, cell: c, labels: true });
    html += `<div class="bs-fleet${draft.ok ? ' lock' : ''}" style="left:${geo.x}px;top:${geo.y}px;width:${c * 10}px;height:${c * 10}px"><div class="bs-land"></div>${draft.ships.map((d, i) => {
      const [w, h] = bsBox(i, d.dir);
      return `<div class="bs-ship${bsPick === i ? ' pick' : ''}" data-bsship="${i}" data-dir="${d.dir}" style="left:${(d.cell % 10) * c}px;top:${Math.floor(d.cell / 10) * c}px;width:${w}px;height:${h}px">${bsArt(i, d.dir)}</div>`;
    }).join('')}</div>`;
    const decide = () => { if (draft.go) return; if (bsHold) bsDrop(false); if (!A.reduce && !draft.fade) { draft.go = true; bsPick = -1; A.sfx('TILE', 0, { volume: .8 }); document.querySelectorAll('#boardwrap .bs-tools,#boardwrap .bs-how,#acts button').forEach((el) => { el.style.pointerEvents = 'none'; el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-out', fill: 'forwards' }); }); setTimeout(() => { draft.go = false; if (bsDraft !== draft || draft.ok) return; draft.fade = true; decide(); draft.fade = false; }, 240); return; } draft.ok = true; bsPick = -1; A.sfx('TILE', 0, { volume: .8 }); A.redraw(); };
    const undo = () => { draft.ok = false; A.redraw(); };
    // 並べ直す・決定。PC は海のすぐ横(手を動かす距離を短く)、スマホは下のボタン
    const btns = !draft.ok ? [{ label: '並べ直す', cls: '', fn: bsShuffle }, { label: '決定', cls: 'gold', fn: decide }] : !foeReady && b.turn !== me ? [{ label: '置き直す', cls: '', fn: undo }] : [];
    if (isMob()) btns.forEach((x) => acts.push({ ...x, free: true, enabled: true }));
    else html += `<div class="bs-tools">${btns.map((x, i) => `<button class="btn ${x.cls}" data-bsbtn="${i}">${x.label}</button>`).join('')}</div>`;
    if (draft.ok) html += `<div class="bs-wait at" style="left:${mob ? 280 : geo.x + c * 5}px;top:${geo.y + c * 5}px">相手を待っています</div>`;
    else html += `<div class="bs-how${mob ? ' mob' : ''}"><div>${isMob() ? '' : bsMouse('L')}<b>ドラッグ</b>動かす</div><div>${isMob() ? '' : bsMouse('L')}<b>${isMob() ? 'タップ' : 'クリック'}</b>回す</div></div>`;
    html += `<div class="bs-fx"></div>`;
    stage(A, b, html, () => {});
    const scene = document.querySelector('#boardwrap .nine-scene');
    scene.querySelectorAll('[data-bsbtn]').forEach((el) => { el.onclick = (e) => { e.stopPropagation(); btns[+el.dataset.bsbtn].fn(); el.blur(); }; });
    if (!draft.ok) { bsPlaceEvents(scene); A.key(bsPlaceKey); if (bsHold && bsHold.on) bsFollow(); }
    // 「決定」を押した艦は、自分の番が来たら 1 隻ずつ送る(送った結果で描き直され、次の艦を送る)
    if (draft.ok && b.turn === me && A.canPlay) {
      const i = draft.ships.findIndex((d, k) => d && !fixed(k));
      if (i >= 0) {
        const m = i * 1000 + draft.ships[i].dir * 100 + draft.ships[i].cell, key = token + ':' + A.view.moves;
        if (A.legal.has(m) && bsSendKey !== key) { bsSendKey = key; setTimeout(() => A.play(m), 0); }
        else if (!A.legal.has(m)) { draft.ok = false; bsFill(draft, adj, fixed); A.redraw(); }   // 起こらないはず(規則と同じ判定)。並べ直してもらう
      }
    }
  } else if (b.phase === 'place') {
    // ===== 観戦(または CPU に任せている間) =====
    if (me >= 0) {
      const geo = G.place;
      html += plate(mob ? 30 : 44, mob ? 23 : 35, '自分の海域');
      html += bsBoardSvg({ id: 'p', sea: 2, x: geo.x, y: geo.y, cell: geo.cell, labels: true, board: b.ownBoard, ships: b.myShips });
    } else html += at(mob ? 280 : 450, mob ? 400 : 282, `<div class="bs-wait">配置中(観戦)</div>`);
    html += `<div class="bs-fx"></div>`;
    stage(A, b, html, tapMove(A));
  } else if (me >= 0) {
    // ===== 攻撃 / 終了 =====
    const myTurn = b.turn === me && A.canPlay && b.phase === 'battle';
    const canAim = me >= 0 && b.phase === 'battle' && myCtl, open = (k) => canAim && k >= 0 && b.enemyBoard[k] === 'unknown';
    const aimKey = token + ':' + me; if (bsAim.key !== aimKey || !open(bsAim.cell)) bsAim = { key: aimKey, cell: -1 };
    const fire = (k) => { if (!open(k)) return; if (!(b.turn === me && A.canPlay)) return aimAt(k); bsAim.cell = -1; A.play(k); };
    const button = () => { if (isMob()) A.acts([{ label: '発射', cls: 'gold', enabled: myTurn && bsAim.cell >= 0, fn: () => fire(bsAim.cell) }]); };
    const aimAt = (k) => { bsAim.cell = k; bsAimPaint(G.big, k); if (k >= 0) A.sfx('TILE', 0, { volume: .3 }); button(); };
    // 演出を流す射撃は、盤にはまだ印を描かない(演出の最後で同じ印になる)
    // 動きを省略する時は演出の層を作らないので、印・沈んだ船は最初から盤に描く(QA 2026-12-04 2 回目: 最後に沈めた船が盤に出なかった)
    const fxOn = fresh && !A.reduce;
    const onEnemy = fxOn && la.seat === me, onOwn = fxOn && la.seat !== me;
    const fxHide = (on) => on ? new Set([la.cell]) : null;
    const eGeo = G.big, oGeo = G.small;
    html += plate(mob ? 30 : 44, mob ? 23 : 31, '敵の海域', b.shotsLeft > 1 ? `あと ${b.shotsLeft} 発` : '');
    html += bsBoardSvg({ id: 'e', x: eGeo.x, y: eGeo.y, cell: eGeo.cell, labels: true, board: b.enemyBoard, ships: b.enemyShips, tap: myTurn ? 'unknown' : null, hide: fxHide(onEnemy), hideShip: onEnemy && la.sunk ? la.shipIdx : undefined });
    // 敵の艦隊(見つかっていない艦は点線の輪郭)
    const ec = mob ? 15 : 15;
    html += `<div class="bs-roster" style="left:${eGeo.x}px;top:${mob ? 562 : 502}px"><span class="bs-ftag foe">敵の艦隊<b>${alive(b.enemyShips)}</b></span>${b.enemyShips.map((sh, i) => `<div class="bs-rship${sh.sunk ? ' sunk' : ''}">${bsShipIcon(i, ec, sh.sunk ? 'sunk' : 'unknown')}<span>${BS_NAMES[i]}</span></div>`).join('')}</div>`;
    html += mob ? plate(30, 605, '自分の海域') : plate(560, 31, '自分の海域');
    html += bsBoardSvg({ id: 'o', sea: 2, x: oGeo.x, y: oGeo.y, cell: oGeo.cell, labels: !isMob(), board: b.ownBoard, ships: b.myShips, hide: fxHide(onOwn), hideShip: onOwn && la.sunk ? la.shipIdx : undefined });
    // 自分の艦隊(被弾したマスに赤い点、沈んだ艦は黒ずんだ絵と赤い斜線)
    const mc = mob ? 21 : 22;
    html += `<div class="bs-mylist${mob ? ' mob' : ''}" style="left:${mob ? 300 : 584}px;top:${mob ? 630 : 356}px"><span class="bs-ftag mine">自分の艦隊<b>${alive(b.myShips)}</b></span>${b.myShips.map((sh, i) => {
      const hits = sh.cells ? sh.cells.map((k, j) => (b.ownBoard && b.ownBoard[k] === 'hit' ? j : -1)).filter((j) => j >= 0) : [];
      const st = sh.sunk ? 'sunk' : hits.length ? 'dmg' : 'ok';
      return `<span class="${sh.sunk ? 'sunk' : ''}">${BS_NAMES[i]}</span>${bsShipIcon(i, mc, st, sh.sunk ? [] : hits)}`;
    }).join('')}</div>`;
    html += `<div class="bs-aimbox" style="left:${eGeo.x}px;top:${eGeo.y}px;width:${eGeo.cell * 10}px;height:${eGeo.cell * 10}px"><svg class="bs-aimsvg" width="${eGeo.cell * 10}" height="${eGeo.cell * 10}"></svg></div><div class="bs-fx"></div>`;
    stage(A, b, html, (d) => {
      if (d.bscell == null || !myTurn || bsPtr === 'touch') return;   // 指は bsAimEvents で狙ってから撃つ
      fire(Number(d.bscell));
    });
    bsTransit(A, b, { ...G.place, px: mob ? 30 : 44, py: mob ? 23 : 35 }, oGeo);
    bsAimEvents(document.querySelector('#boardwrap .nine-scene'), { geo: eGeo, can: open, myTurn, fire, set: aimAt });
    bsAimPaint(eGeo, bsAim.cell);
    if (canAim) A.key((e) => {   // 矢印で狙い、Enter で撃つ
      const v = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -10, ArrowDown: 10 }[e.key];
      if (v) { let k = bsAim.cell < 0 ? 44 - v : bsAim.cell; do { k = Math.abs(v) === 1 ? Math.floor(k / 10) * 10 + (k % 10 + v + 10) % 10 : (k + v + 100) % 100; } while (!open(k) && k !== bsAim.cell && (bsAim.cell >= 0 || k !== 44)); if (open(k)) aimAt(k); return true; }
      if ((e.key === 'Enter' || e.key === ' ') && open(bsAim.cell)) { fire(bsAim.cell); return true; }
      return false;
    });
    if (fresh && !A.reduce) {
      const geo = onEnemy ? eGeo : oGeo;
      const ms = bsPlayShotFx(la, geo, onEnemy ? b.enemyShips : b.myShips, `${A.view.moves}`);
      if (ms) {
        A.anim(ms / (A.speed || 1));
        // 演出が終わったら、確定した盤(最後の印・沈んだ船を含む)を描き直す。演出の層だけに残さない
        const mv = A.view.moves, hd = A.handle;
        setTimeout(() => { if (typeof view !== 'undefined' && view && view.moves === mv && typeof h !== 'undefined' && h === hd && document.querySelector('#boardwrap .bs-fx')) A.redraw(); }, ms + 80); // 演出の長さは速さの設定で変わらない(前は「ゆっくり」で、演出の途中で切れた)
      }
    }
    if (isMob() && b.phase === 'battle') { button(); ninePrev.bsKey = shotKey; return; }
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
// 席の札の場所(自分から順に。PC・スマホ)
const CC_POS = [{ 2: [[450, 77]], 3: [[150, 120], [750, 120]], 4: [[140, 126], [450, 77], [760, 126]], 5: [[140, 176], [252, 77], [648, 77], [760, 176]], 6: [[136, 176], [228, 77], [450, 77], [672, 77], [764, 176]] }, { 2: [[280, 86]], 3: [[110, 100], [450, 100]], 4: [[113, 116], [280, 82], [447, 116]], 5: [[106, 166], [106, 74], [454, 74], [454, 166]], 6: [[103, 166], [103, 74], [280, 74], [457, 74], [457, 166]] }];
/** 振る人の方角(0 = 手前、反時計回りに右へ) */
const ccAngle = (seat, me, n, mob) => { const k = (seat - me + n) % n; if (!k) return 0; const [x, y] = (CC_POS[mob ? 1 : 0][n] || CC_POS[mob ? 1 : 0][4])[k - 1]; return Math.atan2(x - (mob ? 280 : 450), y - (mob ? 470 : 276)); };
// ---- チンチロリンの精算(2027-01-02): 負けた人がチップを押し出して親が集め、親が勝った人へ払う。数は、出す時に減り、着いた時に増える
let ccLast = null;
/** 受け渡しの順番。at・ms = サイコロが止まってからのミリ秒(精算の札が出た後)。n = 山の枚数(賭け金 1 つぶん = 1 枚) */
function ccFlows(lr, bet) {
  const l = lr.entries.filter((e) => e.result !== 'push' && e.amount > 0 && e.from !== e.to), out = [], seen = {}; let t = 1700;
  for (const g of [l.filter((e) => e.to === lr.banker), l.filter((e) => e.to !== lr.banker)]) { for (const e of g) { seen[e.to] = (seen[e.to] ?? -1) + 1; out.push({ from: e.from, to: e.to, amount: e.amount, n: Math.max(1, Math.min(5, Math.round(e.amount / Math.max(1, bet)))), at: t, ms: 660, lane: seen[e.to] }); t += e.from === lr.banker ? 250 : 190; } if (g.length) t += 170; }
  for (const f of out) f.lanes = seen[f.to] + 1; return out;
}
/** いまの枚数 */
const ccChips = (s) => { const x = (performance.now() - s.end) / s.speed, c = s.was.chips.slice(); for (const f of s.flows) { if (x >= f.at) c[f.from] -= f.amount; if (x >= f.at + f.ms - 8) c[f.to] += f.amount; } return c; };
function ccCount(A, s) {
  if (s.counting) return; s.counting = true; const put = () => { const c = ccChips(s); document.querySelectorAll('#boardwrap .cc3-seat').forEach((e) => { const n = c[+e.dataset.seat], k = e.querySelector('.cc3-chips b'); if (k && k.textContent !== String(n)) k.textContent = n; e.classList.toggle('dead', n <= 0); }); };
  for (const x of new Set(s.flows.flatMap((f) => [f.at, f.at + f.ms]))) A.later(Math.max(0, s.end - performance.now() + x * s.speed) / (A.speed || 1) + 12, put);
}
/** 親の札: 替わる時は、前の親の席から次の親の席へ渡す */
function ccOya(seat) {
  const o = document.querySelector('#boardwrap .cc2-oya:not(.off)'), was = o && o.closest('.cc3-seat'); if (!was || +was.dataset.seat === seat || seat < 0) return null; const r = o.getBoundingClientRect(); if (!r.width) return null;
  return (A) => { const box = document.querySelector('#boardwrap'), n = box && box.querySelector(`.cc3-seat[data-seat="${seat}"] .cc2-oya`), q = n && n.getBoundingClientRect(); if (!q || !q.width) return; const c = n.cloneNode(true), B = box.getBoundingClientRect(), k = q.width / (n.offsetWidth || 24), dx = q.left - r.left, dy = q.top - r.top, ms = 460 * A.speed;
    c.style.cssText = `position:absolute;left:${r.left - B.left}px;top:${r.top - B.top}px;z-index:7;transform-origin:0 0;transform:scale(${k});pointer-events:none`; if (getComputedStyle(box).position === 'static') box.style.position = 'relative'; box.append(c); n.style.visibility = 'hidden';
    c.animate([{ transform: `translate(0,0) scale(${k})`, easing: 'cubic-bezier(.45,0,.25,1)' }, { transform: `translate(${dx}px,${dy}px) scale(${k})` }], { duration: ms, fill: 'forwards' }).finished.then(() => { c.remove(); const e = document.querySelector(`#boardwrap .cc3-seat[data-seat="${seat}"] .cc2-oya`); if (e) e.style.visibility = ''; }, () => c.remove()); };
}
/** 精算の札を下げる(次の人が振り始めたら) */
function ccFade(e) { const box = document.querySelector('#boardwrap'), a = e.closest('.anchor,.cc4-a'), v = box && box.querySelector('.t3view,.nine-scene'); if (!a || !v) return; a.style.pointerEvents = 'none'; e.classList.remove('delay'); e.style.animation = 'none'; v.append(a); a.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, fill: 'forwards' }).finished.then(() => a.remove(), () => a.remove()); }
// t3 = 立体の場面(t3-chinchiro.mjs)。あれば、茶碗とサイコロはそちらが描き、席の札・精算の札・ボタンはここの物を使う
function renderChinchiro(b, A, t3) {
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
  const session = diceShow.length === 3 ? (t3 || ChinchiroTable).prepare({
    key: rollKey, values: diceShow, seed: `${A.view.moves}:${JSON.stringify(la)}`,
    escaped: !!(la && la.shonben), by: la ? la.seat : 0, angle: la ? ccAngle(la.seat, me, b.n, mob) : 0, animate: willAnim, speed: A.speed || 1, reduce: A.reduce
  }) : null;
  const resultDelay = session ? session.resultDelay : 0;
  const settleDelay = lrJust && session ? session.settleDelay : 0;
  const holdDelay = session ? (lrJust ? session.releaseDelay : resultDelay) : 0;
  const rolling = resultDelay > 0;
  const D = mob ? 420 : 326;
  const bowlCx = mob ? 280 : 450, bowlCy = mob ? 470 : 276;
  const ownTurn = A.canPlay && b.turn === b.me && !b.reason;
  const canRoll = ownTurn && !holdDelay;
  let html = '';
  if (!t3) html = `<div class="nine-table ntable rect cc-table"><div class="feltin"></div></div>` + at(bowlCx, bowlCy, `<div class="cc-bowlwrap" role="img" aria-label="どんぶり${diceShow.length ? '、サイコロの出目 ' + diceShow.join('・') : ''}" style="width:${D}px;height:${D}px" ${canRoll ? 'data-m="0"' : ''}>${ChinchiroTable.markup()}</div>`);
  // 席のパネル(自分以外は周囲、自分は下)
  const POS = CC_POS[mob ? 1 : 0];
  // ラウンドの最後の一振り: 精算の札を見せ終えるまで、席のチップ・役・親は振る前のままにし、止まったら最後の人の役だけ足す
  // (前は、サイコロが転がっている間にチップ数と親が次のラウンドの物に変わり、勝ち負けが先に分かった 2026-12-22)
  const was = !lrJust ? null : willAnim && ninePrev.board && ninePrev.board.kind === b.kind ? ninePrev.board : session && session.releaseDelay > 0 && session.was || null; // 転がっている間・精算の間に描き直しても、前のまま
  if (session && was && !session.was) { session.was = was; session.flows = ccFlows(lr, b.bet); } // チップの受け渡し(ccChips)
  const chips = was ? ccChips(session) : b.chips;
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
    return `<div class="cc3-seat${mob ? ' mob' : ''}${seat === turnSeat && !sb.reason ? ' turn' : ''}${chips[seat] <= 0 ? ' dead' : ''}" data-seat="${seat}"><span class="cc3-av" style="background:${avBg};color:${avFg}">${esc(A.name(seat).slice(0, 1))}</span><div class="cc3-main"><div class="cc3-nm"><span class="cc3-nmt">${esc(A.name(seat))}</span><span class="cc2-oya${seat === sb.banker ? '' : ' off'}">親</span></div><div class="cc3-chips">チップ <b>${chips[seat]}</b> 枚</div></div><div class="cc3-res">${resHtml}</div></div>`;
  };
  const positions = POS[b.n] || POS[4];
  for (let k = 1; k < b.n; k++) {
    const seat = (me + k) % b.n;
    const [x, y] = positions[k - 1];
    html += at(x, y, seatPanel(seat));
  }
  html += at(bowlCx, mob ? 804 : 475, `<div class="cc-me">${seatPanel(me)}</div>`);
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
  if (holdDelay) { A.anim(holdDelay / (A.speed || 1)); const f = was && session.flows; if (f) { const l = f[f.length - 1], x = Math.max(0, session.end - performance.now() + (l ? l.at + l.ms : 1100) * session.speed) / (A.speed || 1); A.info(x); ccCount(A, session); } }
  const oya = ccOya(sb.banker), gone = !html.includes('cc-settle') && document.querySelector('#boardwrap .cc-settle');
  const tap = (d) => { if (canRoll && d.m === '0') A.play(0); };
  if (t3) { t3.draw({ b, A, html, tap, canRoll, session, hold: lrJust ? 4800 : 700, W: mob ? 560 : 900, H: mob ? 880 : 560, mob }); ninePrev = { handle: A.handle, moves: A.view.moves, boxes: new Map(), board: b }; } else stage(A, b, html, tap);
  if (!A.reduce && A.handle === ccLast) { if (gone) ccFade(gone); if (oya) oya(A); } ccLast = A.handle;
  if (!t3) ChinchiroTable.mount(document.querySelector('.cc-bowlwrap'), session, A, () => {
    if (document.querySelector('.k-chinchiro')) A.redraw();
  }, lrJust ? 4800 : 700, (S.set.cutin && !S.set.reduce ? 1180 : 260) + (window.T3D ? T3D.lead() / (A.speed || 1) : 0));
  // ボタンは消さずに常時表示し、自分の番でない時はグレーアウトする
  // 文言は「振る」で固定(前は「サイコロを振る」⇄「もう一度振る」で幅が伸び縮みしていた 2026-12-02 レビュー)
  A.acts([{ label: '振る', move: 0, cls: 'gold', enabled: canRoll }]);
}
window.RENDER.chinchiro = renderChinchiro;
window.CHINCHIRO = { main: renderChinchiro };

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
  take6: (b, mv, seat, q) => [(b.phase === 'rowPick' && q(`[data-row="${mv}"]`)) || q(`.t63-name[data-public-seat="${seat}"]`) || q(`[data-m="${mv}"]`)],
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
