/* 日本アソビ大辞典30 PC版 の画面と対局の進め方。
 * 画面の形は見本(docs/ui-sample-pc.html)のまま。規則・CPU・通信は Android 版と同じ Kotlin のコード(core/*.mjs)を使う。 */
'use strict';

// ---------------------------------------------------------------- 規則と CPU(別スレッド)
// 別スレッドが使えない所(見本のページなど)では、画面と同じスレッドで動かす
let worker = null, noWorker = false;
let wseq = 1; const wpend = new Map(); let wReady; const wReadyP = new Promise((r) => (wReady = r));
const workerFail = () => { if (noWorker) return; noWorker = true; wReady(); for (const [id, p] of wpend) { wpend.delete(id); coreReady.then(() => { const t0 = performance.now(); try { p.resolve({ r: mainCore[p.fn](...p.args), ms: performance.now() - t0 }); } catch (e) { p.reject(e); } }); } };
try {
  worker = new Worker('worker.js', { type: 'module' });
  worker.onmessage = (e) => {
    if (e.data.ready) return wReady();
    const p = wpend.get(e.data.id); if (!p) return; wpend.delete(e.data.id);
    e.data.error ? p.reject(new Error(e.data.error)) : p.resolve({ r: e.data.r, ms: e.data.ms });
  };
  worker.onerror = workerFail;
  let wOk = false; wReadyP.then(() => (wOk = true)); setTimeout(() => { if (!wOk) workerFail(); }, 6000);
} catch (e) { setTimeout(workerFail, 0); }
const callT = async (fn, ...args) => {
  if (window.__DEMO__ && fn === 'cpuChoose' && window.__demoCpuChoose) return { r: await window.__demoCpuChoose(...args), ms: 1 };
  await wReadyP;
  if (noWorker) { await coreReady; const t0 = performance.now(); return { r: mainCore[fn](...args), ms: performance.now() - t0 }; }
  return new Promise((resolve, reject) => { const id = wseq++; wpend.set(id, { resolve, reject, fn, args }); worker.postMessage({ id, fn, args }); });
};
const callW = async (fn, ...args) => (await callT(fn, ...args)).r;
let mainCore = null; // 通信対戦の部屋は画面と同じスレッドで動かす
// 開いた直後は別スレッドの規則だけで足りるので、画面側の読み込み(1.7MB)は、要る時(await coreReady)か、画面が出て落ち着いてから(2026-12-28 軽量化)
let coreLoad = null;
const coreReady = { then: (ok, ng) => (coreLoad || (coreLoad = import('../core/asobi-pc-core.mjs').then((m) => { mainCore = m; }, (e) => { coreLoad = null; throw e; }))).then(() => ok && ok(mainCore), ng) };
// 画面が出て手が空いてから行う準備(書体の先読み・通信の用意など)。開く時の読み込みと取り合わない
const whenIdle = (fn, ms) => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(() => fn(), { timeout: 2000 }) : fn()), ms);
// ルールの文(330KB)は、開いた時に読む(手が空いた時に先に読んでおく)
let ruleStepsLoad = null;
const loadRuleSteps = () => ruleStepsLoad || (ruleStepsLoad = new Promise((ok) => { const s = document.createElement('script'); s.src = 'js/rules-steps.js'; s.onload = () => ok(); s.onerror = () => { ruleStepsLoad = null; s.remove(); ok(); }; document.head.appendChild(s); }));
// ライブ描画ルール説明。該当ゲームのルールを開いた時だけ読む
const RULE_DEMO_GAMES = new Set([
  'reversi', 'hearts', 'dots', 'connect4', 'hare', 'geister', 'ludo', 'pegsolitaire',
  'chinchiro', 'blokus', 'goita', 'rummikub', 'skull', 'coyote', 'roulette', 'mahjong',
  'gomoku', 'go', 'hex', 'mancala', 'morris', 'checkers', 'chess', 'shogi', 'gogo',
  'chinese', 'quarto', 'quoridor', 'hitblow', 'battleship', 'backgammon', 'yacht', 'liarsdice', 'life',
]);
let ruleDemoHostLoad = null;
const loadRuleDemoHost = () => ruleDemoHostLoad || (ruleDemoHostLoad = new Promise((ok) => { const s = document.createElement('script'); s.src = 'js/rule-demo-host.js'; s.onload = () => ok(true); s.onerror = () => { ruleDemoHostLoad = null; s.remove(); ok(false); }; document.head.appendChild(s); }));
let online = false;
// 通信対戦の対局は画面と同じスレッド(mainCore)にあるので、対局の番号を使う関数はここに入れる(1 つ入れ忘れて、通信対戦だけ盤が出なかったことがある 2026-12-02)
const ONLINE_FNS = new Set(['viewJson', 'matchRecord', 'isConcurrent', 'cpuSeats', 'cpuChooseSeat']);
const call = async (fn, ...args) => (online && ONLINE_FNS.has(fn) ? mainCore[fn](...args) : callW(fn, ...args));
const sfx = (() => { try { return createSfx(call); } catch (e) { return { init: async () => {}, play() {}, enabled: true }; } })();

// ---------------------------------------------------------------- ゲームの一覧
const ORDER = ['shogi', 'gogo', 'reversi', 'connect4', 'gomoku', 'hex', 'mancala', 'morris', 'checkers', 'chess', 'dots', 'hitblow', 'hare', 'chinese', 'ludo', 'backgammon', 'go', 'yacht', 'mahjong', 'life',
  'hanafuda', 'sevens', 'memory', 'speed', 'poker', 'holdem', 'blackjack', 'daifugo', 'uno', 'solitaire', 'slide', 'bunyo', 'pakuris', 'mine', 'bozu', 'wolf', 'roulette',
  'war', 'takoyaki', 'butanoshippo', 'oldmaid', 'hearts', 'ginrummy', 'vulture',
  'goita', 'quarto', 'geister', 'rummikub', 'pegsolitaire', 'munage',
  'coyote', 'skull', 'liarsdice', 'incangold', 'take6', 'blokus', 'quoridor', 'battleship', 'chinchiro'];
const APP_NAME = `あそび箱${ORDER.length}`;
const ART_ID = { gogo: 'minishogi' };
const BREAK = { morris: 'ナインメンズ<wbr>モリス', chinese: 'チャイニーズ<wbr>チェッカー', dots: 'ドット＆<wbr>ボックス', holdem: 'テキサス<wbr>ポーカー', yacht: 'ヨット', blackjack: 'ブラック<wbr>ジャック', backgammon: 'バック<wbr>ギャモン', hitblow: 'ヒット＆<wbr>ブロー', life: '人生<wbr>すごろく' };
let CAT = [];
/** 盤の色に合わせた手番の名前。規則の側(core の Catalog.kt)は「青(後手)」のまま */
const catFix = (l) => { const g = l.find((g) => g.id === 'connect4'); if (g) g.seatNames = ['赤(先手)', '黄(後手)']; return l; };
const gInfo = (id) => CAT.find((g) => g.id === id);
const artOf = (id) => art(ART_ID[id] || id) || '';
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const dispName = (g) => BREAK[g.id] || esc(g.name);
const range = (p) => { const m = String(p).match(/\d+/g).map(Number); return [m[0], m[m.length - 1]]; };
const PLAYABLE = new Set(ORDER);
const newGameSetup = {
  slide:on=>slideGame.setup(on), bunyo:on=>bunyoGame.setup(on), pakuris:on=>pakurisGame.setup(on),
  mine:on=>minesGame.setup(on), wolf:on=>wolfGame.setup(on),
  bozu:on=>poetCards.setup('bozu',on), munage:on=>munageGame.setup('munage',on)
};
const playable = (id) => Object.hasOwn(newGameSetup,id) || (PLAYABLE.has(id) && (window.RENDER[id] || window.RENDER[KIND_OF[id] || id] || (gInfo(id)?.category !== 'BOARD' && window.RENDER.cards)));
const KIND_OF = { gogo: 'shogi', connect4: 'c4', chinese: 'chinese' };
const LV = ['初級', '中級', '上級'];
const lvIndex = (t) => Math.max(0, LV.indexOf(t));

const app = $('#app');
const meName = () => S.set.name || 'あなた';
// 規則の側に渡す名前。半角の , | : ; = は名前の区切り・対局の記録の区切りに使われているので、同じ形の全角にする
// (QA PC-NAME-01: 「赤,青」の「青」が 2 人目の名前になった / PC-NAME-02: 「赤|青」が続きから開くと「赤青」になった)
const engName = (t) => String(t).replace(/[,|:;=]/g, (c) => ({ ',': '，', '|': '｜', ':': '：', ';': '；', '=': '＝' }[c])).replace(/[\r\n\t]/g, ' ');
// 窓の大きさ。スマホの innerWidth は、読むたびに画面全体の並べ直しを待つので、ひと続きの処理の間だけ覚えておく(盤を描く途中で何度も読むと、1 手ごとに止まる)
let winNow = null;
const winSize = () => { if (!winNow) { winNow = { w: window.innerWidth, h: window.innerHeight }; queueMicrotask(() => { winNow = null; }); } return winNow; };
const isMob = () => { const { w, h } = winSize(); return w <= 680 || (w <= 960 && h <= 540); };
const isTouchDevice = () => {
  if (typeof window === 'undefined') return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(hover: none) and (pointer: coarse)').matches) return true;
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  if (/iPad|Android|Tablet|PlayBook|Silk/i.test(ua)) return true;
  if (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true;
  return false;
};

// ---------------------------------------------------------------- 共通の部品
const seg = (key, opts, val, cls = '') => `<div class="seg ${cls}" data-seg="${key}">${opts.map((o) => { const [v, l, disabled] = Array.isArray(o) ? o : [o, o]; return `<button data-v="${esc(v)}" aria-pressed="${String(v) === String(val)}" ${disabled ? 'disabled' : ''}>${esc(l)}</button>`; }).join('')}</div>`;
const sw = (key, on) => `<button class="switch" role="switch" aria-checked="${!!on}" data-sw="${key}" aria-label="${esc(key)}"></button>`;
const QUIT_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v9"/><path d="M6.3 6.3a8 8 0 1 0 11.4 0"/></svg>';
function rail(cur) {
  const t = [['menu', 'games', 'ゲーム'], ['room', 'room', 'みんなで遊ぶ'], ['records', 'rec', '成績'], ['settings', 'set', '設定']];
  const onMenu = cur === 'menu';
  const showQuit = !isMob() && !isTouchDevice();
  return `<nav class="rail">
    <div class="brand"><strong>あそび箱 <i>${ORDER.length}</i></strong></div>
    <div class="tabs">${t.map(([s, i, n]) => `<button data-go="${s}" ${cur === s ? 'aria-current="page"' : ''}>${ic(i)}${n}</button>`).join('')}</div>
    <div class="rail-filter${onMenu ? '' : ' is-hidden'}"${onMenu ? '' : ' aria-hidden="true" inert'}><h4>人数</h4>${seg('filter', ['すべて', '1人', '2人', '3人以上'], S.filter, 'col')}</div>
    ${roomSummary()}
    ${showQuit ? `<button class="quitbtn" data-quitapp>${QUIT_IC}終了する</button>` : ''}
    <button class="me" data-goprof aria-label="プロフィールの設定">${meAv()}<b>${esc(meName())}</b></button>
  </nav>`;
}
function fits(p) {
  if (S.filter === 'すべて') return true;
  const [lo, hi] = range(p);
  return S.filter === '1人' ? lo === 1 : S.filter === '2人' ? lo <= 2 && hi >= 2 : hi >= 3;
}
const PLAY_SCREENS = /^(play|slidePlay|minePlay|extraPlay|wolfPlay|bunyoPlay|pakurisPlay)$/;
function go(screen) {
  // 対局の画面から「部屋に戻る」時は、ロビー(部屋の画面)ではなく、部屋の中のゲームを選ぶ画面へ(2026-12-03 ユーザーの指示)
  if (screen === 'room' && typeof roomActive === 'function' && roomActive() && /^(play|slidePlay|minePlay|extraPlay|wolfPlay|bunyoPlay|pakurisPlay)$/.test(S.screen)) screen = 'menu';
  const m = $('.main'); if (m) (S.scrollMem = S.scrollMem || {})[S.screen] = m.scrollTop;
  if (screen !== S.screen) SOFT.hold(); // 前の画面を、薄れさせながら替える(1 コマで替わらないように)
  // 前の画面で出す予定だった結果は出さない(QA PC-SLIDE-01: 完成の直後に出て同じパズルを始めると、新しい盤に前の「完成！」が出た)
  if (screen !== S.screen) clearTimeout(setExtraResult.t);
  if (S.screen === 'play' && screen !== 'play') leavePlay();
  if (S.screen === 'slidePlay' && screen !== 'slidePlay') slideGame.stop();
  if (S.screen === 'minePlay' && screen !== 'minePlay') minesGame.stop();
  if (S.screen === 'extraPlay' && screen !== 'extraPlay') { if (!boardMatch.active()) boardMatch.reset(); }
  if (S.screen === 'wolfPlay' && screen !== 'wolfPlay') wolfGame.stop();
  if ((S.screen === 'bunyoPlay' || S.screen === 'pakurisPlay') && screen !== S.screen) fallingMatch.leave();
  S.screen = screen; S.stOpen = false; S.modal = null; S.mobDetail = false; S.chatOpen = false; S.chatUnread = 0; ddOpen = null;
  bgCtx(); render();
}
function bgmGenreFor() {
  if (['slidePlay','bunyoPlay','pakurisPlay','minePlay','wolfPlay','extraPlay'].includes(S.screen)) return 'yo';
  if (S.screen === 'play' && cur) return gameGenre(ART_ID[cur.id] || cur.id);
  return { first: 'mn', menu: 'mn', setup: 'mn', settings: 'mn', room: 'mn', records: 'mn' }[S.screen];
}

// ---------------------------------------------------------------- メニュー
const savedList = () => store.get('saved', []).filter((s) => s.moves > 0 && gInfo(s.id)).slice(0, SAVE_MAX);
function menuMainHtml() {
  const tiles = (c) => ORDER.map((id) => gInfo(id)).filter((g) => g && (g.category === 'BOARD') === (c === 'b') && fits(g.players))
    .map((g) => `<button class="tile ${playable(g.id) ? '' : 'soon'}" data-tile="${g.id}" aria-pressed="${S.sel === g.id}"><span class="art">${artOf(g.id)}</span>${gameWishes(g.id)}<span class="cap"><b>${dispName(g)}</b><small>${esc(g.players)}${playable(g.id) ? '' : '・準備中'}</small></span></button>`).join('');
  const nb = ORDER.filter((id) => gInfo(id) && gInfo(id).category === 'BOARD' && fits(gInfo(id).players)).length;
  const nc = ORDER.filter((id) => gInfo(id) && gInfo(id).category !== 'BOARD' && fits(gInfo(id).players)).length;
  const sv = roomActive() ? [] : savedList();
  const svShow = S.allSaves ? sv : sv.slice(0, 3), svMore = sv.length - svShow.length;
  const cont = sv.length ? `<div class="conts"><h3>続きから</h3>${svShow.map((s, k) => `<button class="resume" data-resume="${k}"><span class="th">${artOf(s.id)}</span><b>${esc(gInfo(s.id).name)}</b><span class="mv">${s.moves}手目</span><span class="go">${ic('play')}</span></button>`).join('')}${svMore > 0 ? `<button class="btn conts-more" data-allsaves>ほか ${svMore} 件</button>` : S.allSaves && sv.length > 3 ? `<button class="btn conts-more" data-allsaves>閉じる</button>` : ''}</div>` : '';
  const roomBar = roomActive() ? `<div class="mob-roombar"><button type="button" class="btn gold" data-detailopen>${S.sel && gInfo(S.sel) ? `${esc(gInfo(S.sel).name)}・` : ''}ルーム詳細・チャットを開く</button></div>` : '';
  return `${roomBar}${cont}
    ${nb ? `<h3 class="shelfhead">ボードゲーム <i>${nb}</i></h3><div class="shelf">${tiles('b')}</div>` : ''}
    ${nc ? `<h3 class="shelfhead">カードゲーム <i>${nc}</i></h3><div class="shelf">${tiles('c')}</div>` : ''}`;
}
function menu() {
  const backdrop = S.mobDetail ? `<button type="button" class="detail-backdrop" data-detailclose aria-label="詳細を閉じる"></button>` : '';
  return `<div class="screen">${rail('menu')}
   <div class="main">${menuMainHtml()}</div>${backdrop}${detail()}</div>`;
}
function switchPlayerFilter(v) {
  if (S.filter === v) return;
  S.filter = v;
  // 選んでいたゲームが一覧から消えたら、右の詳しい欄も選ぶ前に戻す(QA PC-MENU-01: 消えたゲームの「進む」が押せた)
  if (S.sel) { const g = gInfo(S.sel === 'mineVersus' ? 'mine' : S.sel); if (g && !fits(g.players)) { S.sel = null; const dt = $('.detail'); if (dt) dt.outerHTML = detail(); } }
  const main = $('.main');
  if (S.screen !== 'menu' || !main || S.set.reduce || typeof main.animate !== 'function') {
    S.filterChanged = true;
    return render();
  }
  S.filterChanged = false;
  document.querySelectorAll('.rail-filter [data-seg="filter"] button').forEach((btn) => {
    const active = btn.dataset.v === v;
    btn.setAttribute('aria-pressed', String(active));
    btn.classList.remove('filter-pop');
    if (active) { void btn.offsetWidth; btn.classList.add('filter-pop'); }
  });
  main.querySelectorAll('.tile-ghost-out').forEach((g) => g.remove());
  const before = new Map();
  main.querySelectorAll('[data-tile]').forEach((el) => {
    before.set(el.dataset.tile, { rect: el.getBoundingClientRect(), clone: el.cloneNode(true) });
  });
  main.classList.remove('filter-enter', 'filter-anim');
  main.innerHTML = menuMainHtml();
  main.scrollTop = 0;
  void main.offsetWidth;
  main.classList.add('filter-enter', 'filter-anim');

  const afterIds = new Set([...main.querySelectorAll('[data-tile]')].map((el) => el.dataset.tile));
  const afterMainRect = main.getBoundingClientRect();
  const sTop = main.scrollTop, sLeft = main.scrollLeft;

  for (const [id, info] of before) {
    if (afterIds.has(id)) continue;
    const g = info.clone;
    g.classList.add('tile-ghost-out');
    g.removeAttribute('data-tile');
    g.tabIndex = -1;
    g.disabled = true;
    g.setAttribute('aria-hidden', 'true');
    Object.assign(g.style, {
      left: `${info.rect.left - afterMainRect.left + sLeft}px`,
      top: `${info.rect.top - afterMainRect.top + sTop}px`,
      width: `${info.rect.width}px`,
      height: `${info.rect.height}px`,
    });
    main.appendChild(g);
    const anim = g.animate([
      { opacity: 1, transform: 'scale(1)' },
      { opacity: 0, transform: 'scale(.78) translateY(8px)' }
    ], { duration: 190, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
    const clean = () => { if (g.isConnected) g.remove(); };
    anim.onfinish = clean;
    setTimeout(clean, 240);
  }

  let enterIdx = 0;
  main.querySelectorAll('[data-tile]').forEach((el) => {
    const prev = before.get(el.dataset.tile);
    if (prev) {
      const r = el.getBoundingClientRect();
      const dx = prev.rect.left - r.left, dy = prev.rect.top - r.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        el.animate([
          { transform: `translate(${dx}px,${dy}px)` },
          { transform: 'none' }
        ], { duration: 320, easing: 'cubic-bezier(.22,.85,.32,1)' });
      }
    } else {
      const delay = Math.min(enterIdx++, 18) * 16;
      el.animate([
        { opacity: 0, transform: 'translateY(14px) scale(.88)' },
        { opacity: 1, transform: 'none' }
      ], { duration: 280, delay, easing: 'cubic-bezier(.22,.85,.32,1)', fill: 'backwards' });
    }
  });

  main.querySelectorAll('.shelfhead, .conts').forEach((hd, i) => {
    hd.animate([
      { opacity: 0, transform: 'translateY(8px)' },
      { opacity: 1, transform: 'none' }
    ], { duration: 240, delay: i * 35, easing: 'cubic-bezier(.22,.85,.32,1)', fill: 'backwards' });
  });
}
function detail() {
  if (roomActive()) return onlineMenuDetail();
  const g = S.sel && gInfo(S.sel==='mineVersus'?'mine':S.sel);
  const mobHd = `<div class="detail-mobhd"><span class="detail-handle" aria-hidden="true"></span><button type="button" class="btn" data-detailclose aria-label="閉じる">✕ 閉じる</button></div>`;
  const openCls = S.mobDetail ? ' open' : '';
  if (!g) return `<aside class="detail${openCls}">${mobHd}<div class="empty">ゲームを選んでください</div></aside>`;
  // 人狼は「みんなで遊ぶ」専用(CPU なし。2026-12-03 ユーザー決定): 進むの代わりに部屋の画面へ
  const roomOnly = ONLINE_ONLY.has(g.id);
  if (Object.hasOwn(newGameSetup,g.id)) return `<aside class="detail${openCls}">${mobHd}<div class="scroll"><div class="hero"><span class="art">${artOf(g.id)}</span><div><h2>${esc(g.name)}</h2><p>${esc(g.intro)}</p><span class="tag">${esc(g.players)}</span>${roomOnly ? '<span class="tag">みんなで遊ぶ</span>' : ''}</div></div></div>
    <div class="foot">${ruleButton(g.id)}${padButton(g.id)}${roomOnly ? '<button class="btn primary" data-go="room">みんなで遊ぶ</button>' : '<button class="btn primary" data-next>進む</button>'}</div></aside>`;
  const c = cfg(g.id);
  const ok = playable(g.id);
  return `<aside class="detail${openCls}">${mobHd}<div class="scroll">
    <div class="hero"><span class="art">${artOf(g.id)}</span><div><h2>${esc(g.name)}</h2><p>${esc(g.intro)}</p><span class="tag">${esc(g.players)}</span><span class="tag">${g.category === 'BOARD' ? 'ボード' : 'カード'}</span></div></div>
    <div class="panel"><h3>前回の設定</h3>
      <div class="row"><span>遊び方</span><b>${c.mode === 'pass' ? '手番ごとに交代' : 'CPUと対戦'}</b></div>
      <div class="row"><span>CPUの強さ</span><b>${LV[c.level]}</b></div>
      <div class="row"><span>1手の制限時間</span><b>${c.limit ? c.limit + '秒' : 'なし'}</b></div></div>
    ${ok ? '' : '<div class="panel"><div class="row"><span>このゲームは準備中です</span></div></div>'}
   </div><div class="foot"><button class="btn" data-rule="${g.id}">${ic('book')}ルール</button>${padButton(g.id)}<button class="btn primary" data-next ${ok ? '' : 'disabled'}>進む</button></div></aside>`;
}

// ---------------------------------------------------------------- ゲームごとの設定(記憶する)
function cfg(id) {
  const all = store.get('cfg', {});
  const g = gInfo(id);
  // 保存した物の写しを返す(前は opts・names が保存した物と同じ物で、新しい対局の設定を触ると、続きの対局や再戦の条件まで変わっていた。QA PC-SAVE-03)
  const c = Object.assign({ mode: 'cpu', level: lvIndex(S.set.cpuLv), seat: 0, limit: 0, tout: 'random', humans: 2, names: ['', '', '', '', '', ''], rotate: false, opts: {} }, JSON.parse(JSON.stringify(all[id] || {})));
  if (g) for (const o of g.options) if (c.opts[o.key] == null || !o.values.some(([v]) => v === c.opts[o.key])) c.opts[o.key] = o.default;
  return c;
}
function saveCfg(id, c) { const all = store.get('cfg', {}); all[id] = c; store.set('cfg', all); }
const engineOpts = (g, c, withOnline) => g.options.filter((o) => withOnline || o.group !== 'online').map((o) => `${o.key}=${c.opts[o.key] ?? o.default}`).sort().join(';');
const isBool = (o) => o.values.length === 2 && o.values.every(([v]) => v === 'true' || v === 'false');
const ruleButton = id => `<button class="btn" data-rule="${id}">${ic('book')}ルール</button>`;
const PAD_ICON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8h10a5 5 0 0 1 5 5.2c0 2.9-2.3 4.8-4.7 4.3-1.5-.3-2.6-1.3-3.6-2.5H10.3c-1 1.2-2.1 2.2-3.6 2.5C4.3 18 2 16.1 2 13.2A5 5 0 0 1 7 8Z"/><path d="M7.5 11v4M5.5 13h4"/><circle cx="16.4" cy="11.6" r=".4" fill="currentColor"/><circle cx="18.2" cy="13.8" r=".4" fill="currentColor"/></svg>';
const padButton = id => `<button class="btn padentry" data-padsetup="${id}" aria-label="キーコンフィグ（ゲームパッド）" title="キーコンフィグ（ゲームパッド）">${PAD_ICON}</button>`;
const setupRow = (label, control, hint = '') => `<div class="row"><span>${esc(label)}${hint ? `<small class="sub">${esc(hint)}</small>` : ''}</span>${control}</div>`;
const setupPanel = (title, body) => `<section class="panel"><h3>${esc(title)}</h3>${body}</section>`;
function setupLayout(id, label, back, left, right, action) {
  const g = gInfo(id);
  return `<div class="screen col">
    <div class="setuphead"><button class="btn" data-go="${back}" aria-label="戻る">${ic('back')}</button><span class="art">${artOf(id)}</span>
    <div class="txt"><h2>${esc(g.name)}</h2><p>${esc(g.intro)}</p></div><span class="tagl">${esc(g.players)}</span><span class="tagl">${esc(label)}</span></div>
    <div class="setupbody"><div class="cols2"><div class="stack">${left}</div><div class="stack">${right}</div></div></div>
    <div class="setupfoot">${ruleButton(id)}${padButton(id)}${action}</div></div>`;
}
function canStartExtraMatch() {
  return isHostRoom() && roomChoosing() && activeMembers().length >= 2;
}
function extraSetupLayout(id, on, left, right, start, options = {}) {
  const label = options.modeLabel ?? (on ? 'みんなで遊ぶ' : roomActive() ? '1人プレイ(待機中)' : 'ひとりで遊ぶ');
  const enabled = options.enabled ?? (!on || canStartExtraMatch());
  const action = `<button class="btn primary" ${start} ${enabled ? '' : 'disabled'}>${esc(options.label ?? 'スタート')}</button>`;
  return setupLayout(id, label, roomActive() ? 'room' : 'menu', left, right, action);
}
function extraParticipants(on) {
  if (!on) return setupPanel('人数と相手', setupRow('対局','<b>1人</b>'));
  const members = activeMembers();
  return setupPanel('人数と相手', setupRow('対局', `<b>${members.length}人</b>`, members.map(p => p.name).join('・')) +
    (members.length < 2 ? '<p class="dimtxt">開始するには対局者が2人以上必要です。</p>' : ''));
}
let seatsCache = {};
function setup() {
  const g = gInfo(S.setup.id), id = g.id, c = cfg(id), on = S.setup.online, soloOn = on && isSoloInRoom();
  const key = id + '|' + engineOpts(g, c);
  const total = seatsCache[key] || range(g.players)[0];
  if (!seatsCache[key]) callW('seatCount', id, engineOpts(g, c)).then((n) => { seatsCache[key] = n; if (S.screen === 'setup') render(); });
  const solo = total === 1;
  // 合計の人数を減らしたら、交代する人もそれに合わせる(QA PC-SEAT-01: 合計 2 人で交代 4 人と出て、3・4 人目の名前を入れられた)
  if (seatsCache[key] && c.humans > total && total >= 2) { c.humans = total; saveCfg(id, c); }
  const canPass = range(g.players)[1] >= 2 && !['speed', 'solitaire'].includes(id) && !rouletteSolo(id, c);
  const pass = c.mode === 'pass' && canPass;
  const ps = g.options.find((o) => o.key === 'players');
  const rowOpt = (o) => {
    const v = c.opts[o.key] ?? o.default;
    const hint = EXTRA_SETUP_HINTS[id]?.[o.key] || o.hint;
    if (isBool(o)) return setupRow(o.label, sw('o:' + o.key, v === 'true'), hint);
    const short = o.values.length <= 4 && o.values.map((x) => x[1]).join('').length <= 14;
    return short ? setupRow(o.label, seg('o:' + o.key, o.values, v), hint)
      : setupRow(o.label, '', hint) + `<div class="row below">${seg('o:' + o.key, o.values, v, 'wide')}</div>`;
  };
  const time = g.options.filter(o => o.key==='moveSeconds' || o.group==='online');
  // 種類で使わない設定は出さない(ソリティア: クロンダイクはめくる枚数・周回、スパイダーはマークの数)
  const spiderOn = id === 'solitaire' && (c.opts.variant ?? 'klondike') === 'spider';
  const optShown = (o) => id !== 'solitaire' || (['draw', 'passes'].includes(o.key) ? !spiderOn : o.key === 'suits' ? spiderOn : true);
  const rule = g.options.filter((o) => o.key !== 'players' && o.group === 'rule' && optShown(o));
  const local = g.options.filter((o) => o.group === 'local');
  const seatNames = g.seatNames && g.seatNames.length >= 2 ? g.seatNames : ['先手', '後手'];
  let pidx = 0; if (ps) pidx = Math.max(0, ps.values.findIndex(([v]) => v === c.opts.players));
  const actCount = on && !soloOn ? activeMembers().length : 1;
  const specCount = on && !soloOn && ost ? Math.max(0, ost.members.length - actCount) : 0;
  const cpus = Math.max(0, total - (pass && !on ? c.humans : actCount));
  const subParts = [];
  if (on && !soloOn) {
    subParts.push(`対局 ${actCount}人`);
    if (specCount) subParts.push(`観戦 ${specCount}人`);
    if (cpus) subParts.push(`CPU ${cpus}人`);
  } else if (cpus) {
    subParts.push(`CPU ${cpus}人`);
  }
  const left = `
     ${soloOn ? `<div class="panel"><h3>参加者待ちの1人プレイ</h3><p class="dimtxt" style="margin:4px 0">他の人が入室するまで、シングルプレイと同じ設定で遊べます。参加者が来たらゲームを続けるか選べます。</p></div>` : ''}
     ${on || !canPass ? '' : `<div class="panel"><h3>遊び方</h3><div class="row">${seg('c:mode', [['cpu', 'CPUと対戦'], ['pass', '手番ごとに交代']], pass ? 'pass' : 'cpu', 'wide')}</div></div>`}
     <div class="panel"><h3>人数と相手</h3>
      <div class="row"><span>合計の人数${subParts.length ? `<small class="sub">${esc(subParts.join('・'))}</small>` : ''}</span>${ps ? `<span class="stepper"><button data-pstep="-1" aria-label="減らす" ${pidx > 0 ? '' : 'disabled'}>−</button><b class="num">${esc(ps.values[pidx][1])}</b><button data-pstep="1" aria-label="増やす" ${pidx < ps.values.length - 1 ? '' : 'disabled'}>＋</button></span>` : `<b>${total}人</b>`}</div>
      ${(on && !soloOn) || cpus===0 ? '' :
        setupRow('CPUの強さ',seg('c:level',LV.map((l,i)=>[i,l]),c.level)) +
        (usesExtraCpuPace(id)?setupRow('CPUの手番の長さ',seg('c:cpuLen',CPU_PACE_CHOICES,c.cpuLen||'inherit')):'')}
      ${(!on || soloOn) && !pass && total===2 ? setupRow('手番',seg('c:seat',[[0,seatNames[0]],[1,seatNames[1]],[-1,'ランダム']],c.seat)) : ''}</div>
     ${on || !pass ? '' : `<div class="panel"><h3>手番ごとに交代</h3>
      <div class="row"><span>交代する人</span><span class="stepper"><button data-hstep="-1" aria-label="減らす" ${c.humans > 2 ? '' : 'disabled'}>−</button><b class="num">${c.humans}人</b><button data-hstep="1" aria-label="増やす" ${c.humans < total ? '' : 'disabled'}>＋</button></span></div>
      <div class="row"><span>1人目</span><b>${esc(meName())}</b></div>
      ${Array.from({ length: Math.max(1, c.humans - 1) }, (_, k) => `<div class="row"><span>${k + 2}人目</span><span class="field"><input data-pname="${k + 1}" value="${esc(c.names[k + 1] || '')}" placeholder="プレイヤー${k + 2}" maxlength="12" aria-label="${k + 2}人目の名前"></span></div>`).join('')}
      ${ROTATE_GAMES.has(id) ? `<div class="row"><span>上下反対に表示</span>${sw('c:rotate', c.rotate)}</div>` : ''}</div>`}`;
  const right = `
     ${rule.length ? `<div class="panel"><h3>ルール</h3>${rule.map(rowOpt).join('')}</div>` : ''}
     ${local.length ? `<div class="panel"><h3>ローカルルール</h3>${local.map(rowOpt).join('')}</div>` : ''}
     ${id === 'dots' ? `<div class="panel"><h3>表示</h3><div class="row"><span>紙の色</span>${seg('c:paper', [['light', 'ライト'], ['auto', '設定に合わせる'], ['dark', 'ダーク']], c.paper || 'light')}</div></div>` : ''}
     ${on && !soloOn ? setupPanel(time.some(o=>o.key==='onlineUndo')?'時間と待った':'時間',time.map(rowOpt).join('') +
       '<p class="dimtxt">時間切れになると、代わりに一手進みます。</p>')
     : `<div class="panel"><h3>時間</h3>
      <div class="row"><span>1手の制限時間</span>${seg('c:limit', [[0, 'なし'], [15, '15秒'], [30, '30秒'], [60, '60秒']], c.limit)}</div>
      ${soloOn ? '<p class="dimtxt" style="margin:6px 0 0">待機中の1人プレイは「待った」が自由に使えます。</p>' : `<div class="row ${c.limit ? '' : 'dim'}"><span>時間切れ</span>${seg('c:tout', [['random', 'ランダムな一手'], ['lose', '負け', total !== 2]], total !== 2 ? 'random' : c.tout)}</div>${total !== 2 ? '<p class="dimtxt" style="margin:4px 0 0">「負け」は 2 人の時だけ選べます。</p>' : ''}`}</div>`}`;
  const label = soloOn ? '1人プレイ(待機中)' : on ? 'みんなで遊ぶ' : g.category === 'BOARD' ? 'ボードゲーム' : 'カードゲーム';
  return setupLayout(id, label, on ? 'room' : 'menu', left, right, '<button class="btn primary" data-start>スタート</button>');
}

// ---------------------------------------------------------------- 対局
let concurrent = false, concTimer = null;
let cur = null, h = -1, token = 0, view = null, mySeat = 0, sel = null, busy = false, clock = null, lastSeat = 0, mode = 'cpu', pcfg = null, lastRecord = '', prevView = null;
const THINK = [300, 800, 1500];
const PACE = { 短い: 250, ふつう: 450, 長い: 800 };
// ルーレットは1人につき最大4操作＋確定。待ち時間は手番全体に分配する。
const ROULETTE_CPU_BEAT = { 短い:340, ふつう:500, 長い:650 };
// CPU が手を考え始めてから動き出すまでの待ち(ふつう 0.5 秒。2026-11-30 ユーザーの指示で 2.7 秒から短く)
const EXTRA_CPU_PACE = { 短い: 250, ふつう: 500, 長い: 900 };
// 人狼は会話を読む間が要るので、前の長さのまま
const WOLF_CPU_PACE = { 短い: 1000, ふつう: 2700, 長い: 3700 };
const CPU_PACE_CHOICES = [['inherit','共通設定'],...Object.keys(PACE).map(label=>[label,label])];
const cpuPaceSetting = choice => Object.hasOwn(PACE,choice) ? choice : S.set.cpuLen;
const extraCpuDelay = choice => EXTRA_CPU_PACE[cpuPaceSetting(choice)] ?? EXTRA_CPU_PACE['ふつう'];
const wolfCpuDelay = choice => WOLF_CPU_PACE[cpuPaceSetting(choice)] ?? WOLF_CPU_PACE['ふつう'];
// クアルト: 自分が駒を決めてから CPU が置き始めるまで 0.5 秒、CPU が置いてから駒を選び始めるまで 0.5 秒(ふつう。短い・長いはその比率)。
// 置いた駒が落ちる動き(約 0.4 秒)の終わりを待ってから数え始めるので、pick 側の待ちはその分を引いた短い値にしている
const QUARTO_CPU_PACE = { place: { 短い: 250, ふつう: 500, 長い: 900 }, pick: { 短い: 60, ふつう: 130, 長い: 330 } };
const quartoCpuDelay = (choice, phase) => (QUARTO_CPU_PACE[phase === 'pick' ? 'pick' : 'place'][cpuPaceSetting(choice)]) ?? 500;
const usesExtraCpuPace = id => id === 'roulette' || window.TWELVE_HAS(id);
const rouletteSolo = (id, c) => id === 'roulette' && c?.opts.players === '1';
/** CPU がいない対局か(神経衰弱・ヨットなどの 1 人) */
const noCpu = () => !!view && Array.isArray(view.seats) && view.seats.length === 1;
const cpuPaceChoice = () => cpuPaceSetting(!online || isSoloIdleMatch() ? pcfg?.cpuLen : null);
const SPEED = () => ({ ゆっくり: 1.5, ふつう: 1, 速い: 0.6 }[S.set.speed] || 1) * (S.set.reduce ? 0.01 : 1);
const PASS_MOVES = { reversi: 64, ludo: 99, backgammon: 999 };
// 手番ごとに交代で「上下反対に表示」が効くゲーム(2 人目の番は盤を 180° 回す)。将棋・チェス・チェッカーはいつも手番の人の向きに回るので出さない。
// 重さで落ちる盤(コネクトフォー)・向きのある盤は回さない(QA PC-VIEW-02: スイッチがどのゲームにも効いていなかった)
const ROTATE_GAMES = new Set(['reversi', 'go', 'gomoku', 'hex', 'dots', 'morris']);
// 手前の厚みまで見える立体の盤は、盤の絵ごと回すと上下が逆さになるので、駒の並べ方だけを反対にする(盤の描画が A.turned を見る)
const SOLID_BOARDS = new Set(['go', 'gomoku', 'morris']);
const turnedBoard = () => mode === 'pass' && !!(pcfg && pcfg.rotate) && ROTATE_GAMES.has(cur.id) && mySeat % 2 === 1;
// again: 「もう一度」。終えた対局と同じ条件で始める(新しい対局の設定で選んだだけの物は使わない。QA PC-SAVE-03)
async function startMatch(forceSeat, again = false) {
  if (S.screen !== 'play') LD.start();
  passResume = false;
  const prevCfg = again && pcfg && cur && cur.id === S.setup.id ? JSON.parse(JSON.stringify(pcfg)) : null;
  pendingClock = null; if (!window.__DEMO__) try { sessionStorage.removeItem('asobi-clock'); } catch (e) {}
  online = false; token++; passWait = false; sel = null; prevView = null; view = null; drawnView = null; resultShown = -1; stopClock();
  { const p = $('#result'); if (p) { if (SOFT.on()) p.inert = true; else p.hidden = true; } } // 結果の画面は、次の画面と一緒に薄れさせる(enterPlay の SOFT.hold)
  const g = cur = gInfo(S.setup.id); const c = pcfg = prevCfg || cfg(g.id);
  const single = rouletteSolo(g.id, c);
  mode = !single && c.mode === 'pass' && range(g.players)[1] >= 2 ? 'pass' : 'cpu';
  let seat = forceSeat != null ? forceSeat : c.seat === -1 ? (Math.random() < 0.5 ? 0 : 1) : c.seat;
  if (single || (range(g.players)[0] === 1 && range(g.players)[1] === 1)) seat = 0;
  const seed = String(Math.floor(Math.random() * 2 ** 40) + 1);
  if (mode === 'pass') {
    const n = Math.max(2, Math.min(c.humans, (await callW('seatCount', g.id, engineOpts(g, c))) || c.humans)); const names = [meName(), ...c.names.slice(1, n).map((x, i) => x || `プレイヤー${i + 2}`)].map(engName);
    h = await callW('newMatchNamed', g.id, engineOpts(g, c), seed, Array.from({ length: n }, (_, i) => i).join(','), c.level, names.join(','));
    seat = 0;
  } else h = await callW('newMatchNamed', g.id, engineOpts(g, c), seed, String(seat), c.level, engName(meName()));
  mySeat = lastSeat = seat;
  enterPlay();
}
async function resume(s) {
  cur = gInfo(s.id); if (!cur) return;
  if (S.screen !== 'play') LD.start();
  pendingClock = s.clock || null;
  if (!window.__DEMO__) try { const c = JSON.parse(sessionStorage.getItem('asobi-clock') || 'null'); if (c && c.id === s.id && c.moves >= s.moves) pendingClock = c; } catch (e) {}
  S.setup = { id: s.id, online: false }; pcfg = Object.assign(cfg(s.id), s.cfg || {});
  online = false; token++; passWait = false; sel = null; prevView = null; view = null; drawnView = null; resultShown = -1; mode = s.mode || 'cpu';
  passResume = mode === 'pass';
  if (!window.__DEMO__) try { const sv = JSON.parse(localStorage.getItem('asobi-sel') || 'null'); selRestore = sv && sv.id === s.id ? sv : null; } catch (e) { selRestore = null; } else selRestore = null;
  h = await callW('restoreMatch', s.rec);
  if (h < 0) { // 規則を作り直したゲーム(人生すごろくなど)の前の記録は、もう続けられない。一覧に残すと何度押しても開けないので、外す
    store.set('saved', store.get('saved', []).filter((x) => x.id !== s.id)); if (S.screen === 'menu') render();
    LD.end(); return toast({ w: 'お知らせ', t: 'ゲームの規則が新しくなったので、前の続きは開けません' });
  }
  const v0 = JSON.parse(await call('viewJson', h, 0));
  mySeat = lastSeat = v0.mine >= 0 ? v0.mine : 0;
  enterPlay(true);
}
// resumed: 途中から再開した時は、配る・対局開始などの「盤を組み立てる演出」を出さず、すぐ途中の盤を見せる
async function enterPlay(resumed = false) {
  busy = false; animUntil = 0; cutBusy = 0; yachtCutJust = false; stopConcurrent();
  clearTimeout(cut._t); document.documentElement.classList.remove('cutting'); cut._soft = null;
  S.chatOpen = false; S.chatUnread = 0;
  // 同時進行のゲームは通信対戦では止める。ただしルーレットは、みんなで同時に賭ける
  concurrent = (online && !isSoloIdleMatch() && cur.id !== 'roulette') ? false : await call('isConcurrent', h); S.screen = 'play'; S.modal = null;
  // リロードした時に、この対局へ戻れるように覚えておく(通信対戦は部屋に入り直して戻る)
  if (!window.__DEMO__) try { if (!online) sessionStorage.setItem('asobi-play', cur.id); else sessionStorage.removeItem('asobi-play'); } catch (e) {}
  if (!window.__DEMO__) bgCtx(); SOFT.hold(); render();
  const fresh = !resumed && (!view || !view.moves);
  dealPending = SHUFFLE_GAMES.has(cur.id) && fresh && (!online || isSoloIdleMatch()) ? 1 : 0;
  if (SHUFFLE_GAMES.has(cur.id) && fresh) transientAudio.later(sfxShuffle, 250);
  const myTok = token;
  // 「対局開始」は、読み込み画面が消えて盤が見えてから、一拍おいて出す。ひとりで遊ぶ時(席が 1 つ)は対局ではないので出さない
  if (fresh) LD.after(() => SOFT.then(() => {
    if (myTok !== token || (view && view.seats.length < 2)) return;
    const c = { text: '対局開始', tone: 'gold', ms: 1200, soft: true, _tok: myTok }, t0 = performance.now();
    cutQ.push(c); cutBusy = Math.max(cutBusy, t0 + 400); // 待つ間も列に入れておく(CPU が先に打たないように)
    const show = () => {
      if (!cutQ.includes(c)) return;
      if (!view && myTok === token && performance.now() - t0 < 8000) return setTimeout(show, 50); // 「もう一度」で、盤がまだ届いていない
      if (myTok !== token || !view || view.seats.length < 2) return cutQ.splice(cutQ.indexOf(c), 1);
      cut(c);
    };
    setTimeout(show, 400);
  }));
  refresh();
}
function leavePlay() {
  // やめる時の残り時間を、続きの記録に入れておく(QA TIME-01)
  if (!window.__DEMO__) try { const c = clockSave(); if (c) { store.fresh(); const l = store.get('saved', []), e = l.find((x) => x.id === cur.id); if (e && e.moves === c.moves) { e.clock = c; store.set('saved', l); } } sessionStorage.removeItem('asobi-clock'); } catch (e) {}
  window.RENDER.life?.leave?.(); animUntil = 0; cutBusy = 0;
  clearTimeout(cut._t); document.documentElement.classList.remove('cutting'); cut._soft = null;
  const cl = $('#cutlayer'); if (cl && !(window.SOFT && SOFT.held())) cl.innerHTML = ''; // 画面ごと薄れて消える時は、帯だけ先に 1 コマで消さない
  sheetReturn = null; cutQ.length = 0; resultGate = null; passGateClear(); transientAudio.clear(); /* 対局を出た後に、予約していた駒の音などが鳴らないように(クアルトで QA) */ if (!window.__DEMO__) try { sessionStorage.removeItem('asobi-play'); } catch (e) {} token++; passWait = false; passAhead = false; busy = false; cpuTurnKey = ''; S.chatOpen = false; S.chatUnread = 0; stopClock(); stopConcurrent(); closeSheet(); if (online) leaveOnlinePlay(); h = -1; view = null; }
const subText = () => online ? (view && view.mine < 0 ? 'みんなで遊ぶ・観戦中' : isSoloIdleMatch() ? '1人プレイ(待機中)' : 'みんなで遊ぶ') : mode === 'pass' ? '手番ごとに交代' : pcfg?.opts?.players === '1' || pcfg?.opts?.mode === 'solo' || noCpu() || (cur && range(cur.players)[1] === 1) ? 'ひとりで遊ぶ' : 'CPU ' + LV[pcfg ? pcfg.level : 1];
function playChatPopHtml() {
  return `<button type="button" class="chatpop-back" data-chatclose aria-label="チャットを閉じる"></button>
    <div class="chatpop" id="chatpop" role="dialog" aria-label="チャット">
      <div class="chatpop-hd"><b>チャット</b><button type="button" class="btn chatpop-close" data-chatclose aria-label="閉じる">✕</button></div>
      ${chatBox()}
    </div>`;
}
function syncChatFab() {
  if (window.MOBUI?.sheetOn()) MOBUI.syncBadge();
  const fab = document.querySelector('[data-chatfab]');
  if (!fab) return;
  const chatOn = online && typeof isChatEnabled === 'function' ? isChatEnabled() : true;
  if (!chatOn || S.chatOpen) S.chatUnread = 0;
  const cnt = chatOn ? (S.chatUnread || 0) : 0;
  fab.setAttribute('aria-expanded', String(!!S.chatOpen));
  fab.setAttribute('aria-label', S.chatOpen ? 'チャットを閉じる' : 'チャットを開く');
  fab.classList.toggle('is-open', !!S.chatOpen);
  fab.classList.toggle('is-off', !chatOn);
  fab.classList.toggle('has-unread', cnt > 0);
  let badge = fab.querySelector('.chatfab-badge');
  if (cnt > 0) {
    if (!badge) { badge = document.createElement('span'); badge.className = 'chatfab-badge'; fab.appendChild(badge); }
    badge.textContent = cnt > 99 ? '99+' : String(cnt);
  } else if (badge) {
    badge.remove();
  }
}
function togglePlayChat(open) {
  if (!(S.screen === 'play' ? online : MOBUI.onPage() && roomActive())) return;
  const next = open != null ? !!open : !S.chatOpen;
  S.chatOpen = next;
  if (!next) {
    S.stOpen = false;
    document.querySelectorAll('.chatpop-back, #chatpop').forEach((el) => el.remove());
  } else {
    S.chatUnread = 0;
    document.querySelectorAll('.chatpop-back, #chatpop').forEach((el) => el.remove());
    const scr = $('.play-screen');
    if (scr) {
      scr.insertAdjacentHTML('beforeend', playChatPopHtml());
      const log = $('#log'); if (log) log.scrollTop = log.scrollHeight;
      if (typeof keepStampScroll === 'function') keepStampScroll();
    }
  }
  syncChatFab();
  syncAppHistory();
}
const matchTitle = (g,b) => g.id==='oldmaid' && b?.variant==='jiji' ? 'ジジ抜き' : g.name;
const playHeader = (title, label, back, extra = '', tail = '') => `<div class="stagehead"><button class="btn" ${back} aria-label="戻る">${ic('back')}</button><h2>${esc(title)}</h2><span>${esc(label)}${extra}</span>${tail}</div>`;
// マインスイーパー(ひとり・協力・対戦)のスマホ: 下の側板を出さないので、ルール(と通信中はチャット)を上に置く(2026-11-30 ユーザー指示)
const mineTopButtons = (rule, on) => `<span class="mine-topbtns"><button class="btn" data-rule="${rule}" aria-label="ルール">${ic('book')}</button>${on ? `<button class="btn" data-minechat aria-label="チャット" aria-pressed="${!!S.mineChat}">${ic('chat')}</button>` : ''}</span>`;
// 同じ物の、スマホの新しい見出し(js/mob-play.js)に入れる形
const mineTops=(on) => `<button type="button" class="btn mp-ib" data-rule="mine" aria-label="ルール">${ic('book')}</button>${on?`<button type="button" class="btn mp-ib" data-chatfab aria-label="チャット">${ic('chat')}</button>`:''}`;
const playGear = () => `<button class="btn play-settings" data-playsettings aria-label="設定">${ic('set')}</button>`;
const playMembers = () => `<button class="btn" data-oomembers>メンバー (${ost?.members?.length || 0})</button>`;
const playMode = (on, cpu = false) => on ? 'みんなで遊ぶ' : cpu ? 'CPU と対戦' : 'ひとりで遊ぶ';
const playSide = ({seats = '', status, actions, on = false, content = '', extraClass = 'extra-side',
    onlineActions = '', showChat = on}) => `<aside class="side ${extraClass}">
  ${seats}${status}<div class="ops">${actions}</div>
  ${on ? `<div class="online-ops">${onlineActions}${playMembers()}</div>` : ''}${content}${showChat ? chatBox() : ''}</aside>`;
// 独自に描くゲーム(マインスイーパー・スライド・ぶにょぶにょ・パクリス・坊主めくりなど)の結果の画面。ほかのゲームと同じ形(#result の .rbox)。
// o: {title, sub, rank(HTML), exit(戻るボタンの属性), again(もう一度の属性。無ければ出さない), undo(待ったの属性), wait(待つ人への文), online}
const extraResultBox = (o) => `<div class="rbox"><h3>${esc(o.title)}</h3>${o.sub ? `<p>${esc(o.sub)}</p>` : ''}${o.rank || ''}${o.wait ? `<p class="dimtxt">${esc(o.wait)}</p>` : ''}<div class="rbtns">${o.undo ? `<button class="btn" ${o.undo}>${ic('undo')}待った</button>` : ''}<button class="btn" ${o.exit}>${o.online ? '部屋に戻る' : 'メニュー'}</button>${o.again ? `<button class="btn primary" ${o.again}>もう一度</button>` : ''}</div></div>`;
// 描いた画面に入れる(o が無い時は隠したまま)
const extraResultLayer = (o) => `<div class="resultlayer" id="result" ${o ? '' : 'hidden'}>${o ? extraResultBox(o) : ''}</div>`;
// 今の画面の結果の欄を出す/隠す。delay ミリ秒の後に出す(カットインの後など)
function setExtraResult(o, delay = 0) {
  clearTimeout(setExtraResult.t);
  const p = $('#result');
  if (!o) { if (p) { p.hidden = true; p.innerHTML = ''; } return; }
  const scr = S.screen;
  // 待つ間に描き直されても出せるよう、出す時に探し直す
  const show = () => { const q = $('#result'); if (!q || S.screen !== scr) return; q.innerHTML = extraResultBox(o); q.hidden = false; };
  if (delay > 0) setExtraResult.t = setTimeout(show, delay); else show();
}
function play() {
  const g = cur;
  const soloMatch = online && isSoloIdleMatch();
  const autoMe = online && isMySeatAutoCpu();
  const canUndo = view && (online ? !!(ost && ost.undoOk) && !busy && !autoMe && view.moves > 0 && !(ost && ost.undoAsk) && endUndoOk() : view.undoAllowed !== false && !busy && view.moves > 0 && (view.board?.kind==='pegsolitaire' || view.seats.some((s) => !s.human)) && endUndoOk());
  const listLabel = /shogi|gogo|chess/.test(g.id) ? '駒の一覧' : '役の一覧';
  const mob = isMob();
  if (!mob && S.chatOpen) S.chatOpen = false;
  const chatOn = online && typeof isChatEnabled === 'function' ? isChatEnabled() : true;
  const chatCnt = chatOn ? (S.chatUnread || 0) : 0;
  const chatBtn = online && mob ? `<button type="button" class="btn chatfab${chatOn ? '' : ' is-off'}${S.chatOpen ? ' is-open' : ''}${chatCnt ? ' has-unread' : ''}" data-chatfab aria-label="${S.chatOpen ? 'チャットを閉じる' : 'チャットを開く'}" aria-expanded="${!!S.chatOpen}" title="チャット">${ic('chat')}${chatCnt ? `<span class="chatfab-badge">${chatCnt > 99 ? '99+' : chatCnt}</span>` : ''}</button>` : '';
  const chatPop = online && mob && S.chatOpen ? playChatPopHtml() : '';
  if (MOBUI.on()) return MOBUI.html({ canUndo, chatPop }); // スマホの新しい形(js/mob-play.js)のゲーム
  const actions = `<button class="btn" data-undo ${canUndo ? '' : 'disabled'}>${ic('undo')}待った</button>${ruleButton(g.id)}
    <button class="btn ${hasList(g.id) ? 'listbtn' : ''}" data-list ${hasList(g.id) ? '' : 'disabled'}>${ic('list')}${listLabel}</button><button class="btn" data-resign ${view && (view.canResign && view.human || solQuitMove() != null) && !view.outcome && !busy && !autoMe ? '' : 'disabled'}>${ic('flag')}降参</button>`;
  const cpuButton = online && !soloMatch && view?.mine >= 0 ? `<button class="btn ${myAutoCpuOn() ? 'gold' : ''}" data-autocpu ${view.outcome ? 'disabled' : ''}>${myAutoCpuOn() ? 'CPU操作を解除' : 'CPUに操作を任せる'}</button>` : '';
  const side = playSide({seats:'<div class="seats" id="strip"></div>', status:'<div class="status" id="status"></div>',
    actions,on:online,extraClass:'',onlineActions:cpuButton,showChat:online&&!mob,
    content:online?'':'<div class="sidenote" id="sidenote"></div>'});
  return `<div class="screen play-screen${online ? ' is-online' : ''}"><div class="stage">
    ${playHeader(matchTitle(g,view?.board), subText(), online ? 'data-go="room"' : 'data-go="menu"', '<b id="hround"></b>', '<em class="myturn" id="myturn" hidden>あなたの番</em>')}
    <div class="boardwrap" id="boardwrap"></div>
    <div class="acts" id="acts"></div>
    <div class="countbar" id="countbar"></div><div class="countline"><i id="cline" style="width:0"></i></div>
    ${playGear()}
    <div class="cutlayer" id="cutlayer"></div>
    <div class="resultlayer" id="result" hidden></div>
   </div>${side}${chatBtn}${chatPop}</div>`;
}
const hasList = (id) => /shogi|gogo|chess|poker|holdem|hanafuda|yacht|daifugo|mahjong/.test(id);
let refreshRevision = 0, cpuTurnKey = '';
async function refresh() {
  const revision = ++refreshRevision;
  if (h < 0) return;
  const my = token;
  const v = JSON.parse(await call('viewJson', h, mySeat));
  if (my !== token || revision !== refreshRevision) return;
  const previous = prevView;
  if (online) prevView = v;
  view = v;
  if (!online) {
    const record = await call('matchRecord', h);
    if (my !== token || revision !== refreshRevision) return;
    lastRecord = record;
  }
  let passNext = -1;
  passAhead = false;
  // 秘密(手札・秘密の数・船の位置など)があるゲームは、前の人の手の動きを前の人の目で見せ終えてから交代の画面で覆い、その後で次の人の盤を作る(QA 2026-12-04: 交代の前に次の人の手札が見えていた・バトルシップの着弾が見えなかった)
  if (mode === 'pass' && view.human && view.toMove >= 0 && (view.toMove !== mySeat || passResume) && PASS_GATE.has(cur.id)) { passNext = view.toMove; passAhead = true; }
  else if (mode === 'pass' && view.human && view.toMove >= 0 && view.toMove !== mySeat) {
    const nextSeat = view.toMove;
    const nextView = JSON.parse(await call('viewJson', h, nextSeat));
    if (my !== token || revision !== refreshRevision) return;
    mySeat = nextSeat;
    view = nextView;
  }
  // 通信対戦: ほかの人の手(サイコロ・札など)も、自分の手と同じように音を鳴らす
  if (online && previous && view.moves > previous.moves && pendSnd == null) {
    let ms = [];
    try { ms = mainCore.onlineMovesFrom(h, previous.moves).split(',').filter((x) => x !== '').map(Number); if (ms.length) { pendSnd = ms[ms.length - 1]; lastPlayed = pendSnd; } } catch (e) {}
    // 相手(通信の人)の手も、CPU と同じカーソルの動きで見せる(前の盤の上で動かしてから、新しい盤を描く)
    // (PC 版どうしで、相手のカーソルがいつも見えている時は、この動きは出さない)
    if (cur.id === 'roulette' && concurrent && !isHostRoom()) {
      for (const m of ms) { const seat = Math.floor(m / 1000000), sv = view.seats[seat]; if (sv && !sv.human && seatToSlot(seat) < 0) { /* 部屋の人がいない席 = ホストが動かす CPU */ rouletteSeatCursor(seat, m, my, false); if (m % 1000000 === 2004) seatCursorHide(seat, 900); } }
    }
    const rouletteCpu = cur.id === 'roulette' && !concurrent && previous.toMove >= 0 &&
      ((!previous.human && !previous.remote) || isSeatAutoCpu(previous.toMove));
    const replayCursor = rouletteCpu
      ? !isHostRoom() && S.set.cursor !== '表示しない'
      : !previous.human && cursorOn() && !liveCursorOf(previous.toMove);
    if (replayCursor && ms.length === 1 && previous.toMove >= 0 && !NO_CURSOR.has(cur.id) && S.screen === 'play') {
      const nv = view; view = previous;
      try { await runCursor(ms[0], my); } catch (e) {}
      if (my !== token || revision !== refreshRevision) return;
      hideCursor();
      view = nv;
    }
  }
  if (!view.outcome) { const rp = $('#result'); if (rp && !rp.hidden) { SOFT.ghost(rp); rp.hidden = true; resultShown = -1; } }
  detectEvents(previous, view);
  turnCut(previous, view);
  prevView = view;
  if (S.screen !== 'play') return;
  drawPlay();
  saveProgress();
  if (view.outcome) { stopClock(); stopConcurrent(); return showResult(); }
  if (concurrent) { busy = false; runConcurrent(my); drawPlay(); return; }
  const curTurnKey = `${my}:${view.moves}:${view.toMove}`;
  if (passNext >= 0) {
    stopClock(); passWait = true;
    const t0 = performance.now();
    const wait = () => {
      if (my !== token || S.screen !== 'play') { passWait = false; return; }
      if (revision !== refreshRevision) return;
      const now = performance.now();
      if (!passResume && (now < animUntil || now < cutBusy || cutQ.length || now - t0 < 700)) return setTimeout(wait, 80);
      passResume = false; mySeat = passNext; passWait = false; passGate(view.seats[passNext] ? view.seats[passNext].name : ''); refresh();
    };
    return wait();
  }
  if (view.human) {
    if (online && isMySeatAutoCpu()) {
      stopClock();
      if (isHostRoom() && isSeatAutoCpu(view.toMove)) {
        if (busy && cpuTurnKey === curTurnKey) return;
        cpuTurnKey = curTurnKey;
        return cpuTurn(my, { autoCpu: true, forSeat: view.toMove });
      }
      busy = false; drawPlay(); startClock(my); return;
    }
    const pm = PASS_MOVES[cur.id];
    if (pm != null && view.legal.length === 1 && view.legal[0] === pm) {
      // サイコロなどの動きが終わってから知らせる(前は、目が出る前に「パスします」と出た)
      while (my === token && revision === refreshRevision && performance.now() < animUntil) await new Promise((r) => setTimeout(r, 60));
      if (my !== token || revision !== refreshRevision) return;
      setStatus('動かせないので、パスします');
      await new Promise((r) => setTimeout(r, 1100));
      if (my !== token || revision !== refreshRevision) return;
      while (modalPause() && my === token) await new Promise((r) => setTimeout(r, 200));
      if (my !== token || revision !== refreshRevision) return;
      if (online) mainCore.onlinePlay(h, pm); else await call('playMove', h, pm);
      if (!online) pendSnd = pm;
      return refresh();
    }
    startClock(my); return;
  }
  stopClock();
  if (online && view.remote) {
    if (isHostRoom() && isSeatAutoCpu(view.toMove)) {
      if (busy && cpuTurnKey === curTurnKey) return;
      cpuTurnKey = curTurnKey;
      return cpuTurn(my, { autoCpu: true, forSeat: view.toMove });
    }
    busy = false; drawPlay(); startClock(my); return;
  }
  if (busy && cpuTurnKey === curTurnKey) return;
  cpuTurnKey = curTurnKey;
  cpuTurn(my);
}
async function cpuTurn(my, opts = {}) {
  const auto = !!(opts && opts.autoCpu);
  const forSeat = opts && opts.forSeat != null ? opts.forSeat : (view ? view.toMove : -1);
  if (auto && (!online || !view || view.outcome || view.toMove !== forSeat || !isSeatAutoCpu(forSeat))) {
    busy = false; cpuTurnKey = ''; drawPlay(); return;
  }
  busy = true; drawPlay();
  for (let k = 0; k < 600; k++) {
    if (modalPause()) { k--; await new Promise((r) => setTimeout(r, 200)); if (my !== token) return; continue; }
    const lag = Math.max(animUntil, cutBusy) - performance.now();
    if (lag <= 0 && !cutQ.length) break;
    await new Promise((r) => setTimeout(r, Math.min(Math.max(lag, 60), 200)));
    if (my !== token) return;
  }
  if (my !== token) return;
  if (auto && (!online || !view || view.outcome || view.toMove !== forSeat || !isSeatAutoCpu(forSeat))) {
    busy = false; cpuTurnKey = ''; drawPlay(); return refresh();
  }
  const t0 = performance.now();
  const lvl = auto ? 1 : (view.seats[view.toMove] ? view.seats[view.toMove].level : 1);
  let mv;
  try {
    if (online) { const hw = await callW('restoreMatch', mainCore.matchRecord(h)); mv = await callW('cpuChoose', hw, THINK[lvl], auto ? 1 : null); await callW('dropMatch', hw); }
    else mv = await callW('cpuChoose', h, THINK[lvl]);
  } catch (e) {
    console.warn('[cpuTurn]', e);
    if (my === token && view && !view.outcome && view.legal && view.legal.length) mv = view.legal[0];
    else { busy = false; cpuTurnKey = ''; drawPlay(); return; }
  }
  if (my !== token) return;
  const choice = cpuPaceChoice();
  const bsPlacing = cur.id === 'battleship' && view.board && view.board.phase === 'place';
  const delay = bsPlacing ? 0 : cur.id === 'roulette' ? 90 : cur.id === 'quarto' ? quartoCpuDelay(choice, view.board && view.board.phase) : usesExtraCpuPace(cur.id) ? extraCpuDelay(choice) : (PACE[choice] || 450) * Math.max(0.3, SPEED());
  const wait = delay - (performance.now() - t0);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  if (my !== token) return;
  /* 設定・確認を開いている間は、CPU は手を出さずに待つ(シングルプレイのみ。modalPause が判定) */
  while (modalPause() && my === token) await new Promise((r) => setTimeout(r, 200));
  if (my !== token) return;
  if (auto && (!online || !view || view.outcome || view.toMove !== forSeat || !isSeatAutoCpu(forSeat))) {
    busy = false; cpuTurnKey = ''; hideCursor(); drawPlay(); return refresh();
  }
  await runCursor(mv, my);
  if (my !== token) return;
  while (modalPause() && my === token) await new Promise((r) => setTimeout(r, 100));
  if (my !== token) return;
  if (auto && (!online || !view || view.outcome || view.toMove !== forSeat || !isSeatAutoCpu(forSeat))) {
    busy = false; cpuTurnKey = ''; hideCursor(); drawPlay(); return refresh();
  }
  busy = false;
  cpuTurnKey = '';
  const quiet = view.board && view.board.kind === 'hitblow' && view.board.setting;
  if (online) mainCore.onlineCpuPlay(h, mv); else await call('playMove', h, mv);
  if (my !== token) return;
  if (!online) pendSnd = quiet ? null : mv; lastPlayed = mv; hideCursor();
  await refresh();
}
let turnPending = 0; // 「あなたの番です」を出す予定の間(出たら 0)
// 操作を止めるのは、普通のカットインが出ている間だけ。「○○の番です」(soft)は盤を覆わず、出ている間も打てる(QA5: 対局の最初や毎手、押せない間があった)
const cutOn = () => !!document.querySelector('#cutlayer .cutin:not(.out):not(.soft)');
// 札が重なって並ぶ時(ぶたのしっぽの輪・6ニムトの手札など)は、押した点を含む札のうち、中心がいちばん近い札を選ぶ。
// 前は上に重なった隣の札が選ばれ、19番の中央を押すと 20番をめくっていた(QA 2026-12-04 スマホ)。キーボード(Enter)では選んだ札のまま
function pickOverlap(t, e) {
  if (!t || !t.dataset || e.detail === 0 || !(t.dataset.m != null || t.dataset.src != null)) return t;
  // 縦に重ねて見えている所を押す列(ソリティア・スパイダー)と、ブロックスの置き場所の候補は、押した物そのものを使う
  // (QA SOL-01: 2♣ を押すと上の 3 枚が選ばれた / BLK-01: 押した候補と別の候補が確定した)
  if (t.closest('.spile, .slot, .bk-svg')) return t;
  const key = t.dataset.m != null ? 'm' : 'src', x = e.clientX, y = e.clientY;
  let best = t, bd = Infinity;
  for (const el of document.querySelectorAll(`#boardwrap [data-${key}]`)) {
    if (el.disabled || el.getAttribute('aria-disabled') === 'true' || el.classList.contains('twelve-static')) continue;
    const r = el.getBoundingClientRect(); if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
    const d = Math.hypot(x - (r.left + r.right) / 2, y - (r.top + r.bottom) / 2); if (d < bd) { bd = d; best = el; }
  }
  return best;
}
// 手番が次の人に移ってから交代の画面が出るまでの間(前の人の手の動きを見せている間)は、どの手も受け付けない(QA 2026-12-04: ごいたで前の人が次の人のパスを押せた)
let passWait = false;
// 続きから・読み込み直しの時は、だれの番でも、まず交代の幕を出す(QA PASS-01: 1 人目に戻す幕が読み込み直しで消え、受け取る前に手札が見えた)
let passResume = false;
// この盤を描いた後に交代の幕が出る(盤の側で、受け取る前に出す窓を待たせるのに使う。QA MJ-01 再発: 描いた後に passWait が立つので、先に出た「試合結果へ」が効かなかった)
let passAhead = false;
async function humanMove(m) {
  if (passWait) return;
  if (boardResult && boardResult.tok === token) return; // 局の結果の窓がこれから出る所(窓のボタンで進む)
  if (cut._soft) { const f = cut._soft; cut._soft = null; f(); }
  // カットイン中の盤のクリックは捨てる。ただし、ダイアログのボタン(押すと閉じてから手を打つ)の手は、
  // カットインが終わるのを待って打つ(捨てるとダイアログだけ消えて進まなくなった。麻雀の流局の「次の局」2026-12-04 QA)
  if (cutOn()) {
    if (performance.now() - sheetClosedAt > 80) return;
    const my0 = token;
    while (cutOn()) { await new Promise((r) => setTimeout(r, 120)); if (my0 !== token) return; }
  }
  if (online && isMySeatAutoCpu()) return;
  if (!view || (!view.human && !concurrent) || busy || m == null || m < 0) return;
  // 前の手を打っている途中と、前の人の手の動き(石の落下など)が終わるまでは、次の人の手にしない
  // (QA PC-C4-01: 4 列目を続けて 2 回押すと、赤の石が落ちる前に青の石も入った)
  if (!concurrent && (humanMoving || (humanLast.h === h && humanLast.seat !== view.toMove && performance.now() < animUntil))) return;
  sel = null; stopClock();
  const my = token, seat0 = view.toMove;
  humanMoving = true;
  let ok;
  try {
    ok = online ? mainCore.onlinePlay(h, m) : await call('playMove', h, m);
    if (ok) { if (!online) pendSnd = m; lastPlayed = m; humanLast = { h, seat: seat0 }; }
    if (my === token) await refresh();
  } finally { humanMoving = false; }
}
let humanMoving = false, humanLast = { h: null, seat: -1 };
function playMoveSound(m) {
  // ソリティアは各自の盤を同時に進めるので、見えていない盤(CPU・ほかの人)の手では鳴らさない
  if (cur.id === 'solitaire' && Math.floor(m / 1000000) !== (view && view.board ? view.board.me : mySeat)) return;
  const r = moveSound(cur.id === 'solitaire' && view?.board?.variant === 'spider' ? 'spider' : cur.id, m); if (r) sfx.play(r[0], r[1] || {});
}
const setStatus = (t) => { const e = $('#status'); if (e) e.textContent = t || ''; else if (MOBUI.on()) MOBUI.note(t); };
// 自分の手の動き(ルーレット・コマの移動など)が終わる前に「○○ が考えています」に変えない(人生すごろくで結果が先に見えた 2026-12-03)
let statusTimer = 0;
function updateStatus() {
  clearTimeout(statusTimer);
  if (infoHold) return; // 盤の動きが終わってから出す
  const st = statusText(), wait = animUntil - performance.now();
  if (wait > 0 && /考えています$/.test(st)) { const my = token; statusTimer = setTimeout(() => { if (my === token && S.screen === 'play' && view) setStatus(statusText()); }, wait); }
  else setStatus(st);
}
function statusText() {
  const b = view.board;
  if (b?.kind === 'roulette' && $('.rq-layout.is-spinning')) return 'スピン中…';
  if (view.outcome) return '終了';
  // 局の結果の窓が出ている間(次の局へ進むまで)は、後ろで「CPU が考えています」と出さない
  if (b?.tbl?.phase === 3 && b.tbl.result && cur?.id === 'hanafuda') return `${b.tbl.round + 1}局目の結果`;
  // ルーレットはみんなで同時に賭けるので「〇〇の番」は出さない
  if (b?.kind === 'roulette') { const me = b.me; if (me < 0) return '観戦中'; if (b.confirmed[me]) return 'ほかの人の確定を待っています'; return b.canRebuy ? 'チップを補充できます' : 'チップを選んで、賭け枠に置いてください'; }
  // バトルシップの配置は 2 人同時なので「〇〇の番」は出さない(待っている時はドックの上に出す)
  if (b?.kind === 'battleship' && b.phase === 'place') return '';
  if (online && view.toMove >= 0 && isSeatAutoCpu(view.toMove)) return isMySeatAutoCpu() && view.toMove === view.mine ? 'CPUが操作中…（解除ボタンで戻れます）' : 'CPUが操作中…';
  if (online && view.remote) return `${view.seats[view.toMove].name} の番です`;
  // スピード: 自分は出せず相手だけが出せる間は、台札を替えられない理由を出す(QA PC-SPD-02: 状態の欄が空のままだった)
  if (b?.kind === 'speed' && b.me >= 0 && view.legal && !view.legal.length) return '出せる札がありません。相手が出せる間は、台札を替えられません';
  if (!view.human) return busy && !(b && b.kind === 'hitblow' && b.setting) ? `${seatName(view.toMove)} が考えています` : '';
  if (!b) return '';
  const extraStatus = window.TWELVE_STATUS?.(b);
  if (extraStatus) return extraStatus;
  switch (b.kind) {
    case 'roulette': return b.canRebuy ? 'チップを補充できます' : 'チップを選んで、賭け枠に置いてください';
    case 'mancala': return b.extra ? '倉に入りました。もう1回まけます' : b.captured ? b.captured+'個横取り。'+turnText() : turnText();
    case 'morris': return b.removing ? '取る相手のコマを選んでください' : b.inHand[b.turn] > 0 ? `コマを置いてください(あと${b.inHand[b.turn]}個)` : '動かすコマを選び、行き先を選んでください';
    case 'hex': return b.turn === 0 ? '赤の番: 上と下をつなぎます' : '青の番: 左と右をつなぎます';
    case 'backgammon': return b.dice.length && b.bar && b.bar[b.turn ?? view.toMove] > 0 ? 'バー(真ん中)の駒を、先に盤へ戻してください' : b.dice.length ? '動かす駒を選び、行き先を選んでください' : 'サイコロを振ってください';
    case 'ludo': return b.die ? `${b.die}が出ました。動かす駒を選んでください` : 'サイコロを振ってください';
    case 'shogi': return b.check ? '王手です' : turnText();
    case 'chess': return b.check ? 'チェックされています' : turnText();
    // スパイダーで山札も動かせる札も無い時(QA PC-SPI-03。カットインを切っていても分かるように)
    case 'solitaire': return b.variant === 'spider' && view.legal && ![...view.legal].some((m) => Math.floor(m / 1000000) === b.me && m % 1000000 !== 1) ? '動かせる札がありません' : turnText();
    default: return turnText();
  }
}
// 同じ PC で交代する時に、次の人の秘密(手札・秘密の数・船・伏せた駒・同時に選ぶ札)が見えるゲーム
const PASS_GATE = new Set(['hitblow', 'battleship', 'mahjong', 'hanafuda', 'daifugo', 'sevens', 'holdem', 'poker', 'uno', 'takoyaki', 'oldmaid', 'hearts', 'ginrummy', 'vulture', 'goita', 'geister', 'rummikub', 'coyote', 'skull', 'liarsdice', 'incangold', 'take6']);
// 交代の幕: 盤の上を不透明に覆い、「受け取った」を押すまで消えない(Esc・背景・戻るでは閉じない)。
// 覆っている間は盤を display:none にして、読み上げにも出さない(QA 2026-12-04 2 回目: Esc で閉じると次の人の秘密が見えた)
function passGate(name) {
  passGateClear();
  SOFT.board($('#boardwrap'), 200); // 前の人の盤は、幕と入れ替わりに薄れさせる
  document.body.classList.add('passhold');
  app.setAttribute('inert', '');
  document.body.insertAdjacentHTML('beforeend', `<div class="passgate" id="passgate" role="dialog" aria-modal="true" aria-labelledby="pgTitle"><div class="pgbox"><h2 id="pgTitle">${esc(name)} に交代</h2><p>画面を渡してから押してください。</p><button class="btn gold" id="passOk">受け取った</button></div></div>`);
  const ok = $('#passOk'); ok.onclick = () => { passGateClear(); if (S.screen === 'play') drawPlay(); };
  setTimeout(() => ok.focus(), 0);
  const w = $('#boardwrap'); if (w) { w.innerHTML = ''; }
}
function passGateClear() {
  const g = document.getElementById('passgate'); if (g) SOFT.bye(g, 200);
  document.body.classList.remove('passhold'); app.removeAttribute('inert');
}
const passGateOn = () => !!document.getElementById('passgate');
const turnText = () => mode === 'pass' ? `${view.seats[view.toMove].name} の番です` : 'あなたの番です';
const seatName = (seat) => seat === mySeat && mode !== 'pass' && (!online || (view && view.mine === seat)) ? meName() : view.seats[seat] && (view.seats[seat].human || view.seats[seat].remote) ? (online && typeof liveSlotName === 'function' ? liveSlotName(seatToSlot(seat), view.seats[seat].name) : view.seats[seat].name) : (view.seats.filter((s) => !s.human && !s.remote).length > 1 ? 'CPU ' + (seat + 1) : 'CPU');
function flipCard(node, duration, cardClass, delay = 0) {
  const faces = document.createElement('span');
  faces.className = 'card-turn';
  faces.setAttribute('aria-hidden', 'true');
  const front = node.cloneNode(true);
  for (const attribute of [...front.attributes]) {
    if (attribute.name.startsWith('data-')) front.removeAttribute(attribute.name);
  }
  front.classList.remove('tap', 'on');
  // 浮かせて動かしている札(position:fixed など)を返す時も、表と裏は札の中に重ねる
  for (const k of ['position', 'left', 'top', 'right', 'bottom', 'zIndex', 'transform', 'margin', 'visibility']) front.style[k] = '';
  let back = document.createElement('span');
  // 裏の絵が違う札(Oh, No! など)は、裏の札の HTML をそのまま渡す
  if (cardClass[0] === '<') { back.innerHTML = cardClass; back = back.firstElementChild; back.classList.add('back-face'); } else back.className = cardClass + ' back';
  faces.append(front, back);
  node.append(faces);
  node.classList.add('turning-card');
  const turn = faces.animate([{transform:'rotateY(-180deg)'}, {transform:'rotateY(0deg)'}],
    {duration, delay, easing:'ease-in-out', fill:'backwards'});
  const finish = () => {
    faces.remove();
    node.classList.remove('turning-card');
  };
  turn.addEventListener('finish', finish, {once:true});
  turn.addEventListener('cancel', finish, {once:true});
}
function api() {
  return {
    mySeat, view, handle: h, turned: turnedBoard(), speed: SPEED(), game: cur ? cur.id : '',
    name: (seat) => seatName(seat),
    note: (seat) => { const s = view.seats[seat]; if (!s) return ''; if (online && isSeatAutoCpu(seat)) return 'CPUが操作中…'; if (seat === view.toMove && busy) return '考えています'; if (!s.human && !s.remote) return LV[s.level] || ''; return (cur.seatNames && cur.seatNames[seat]) || ''; },
    strip: (html) => { const e = $('#strip'); if (e) e.innerHTML = html; else if (MOBUI.on()) MOBUI.strip(html); },
    board: (html, onTap) => {
      const wrap = $('#boardwrap'); if (!wrap) return;
      if (passGateOn()) { wrap.innerHTML = ''; const ac = $('#acts'); if (ac) ac.innerHTML = ''; return; } // 交代の幕の間は盤を作らない(次の人の秘密を残さない)
      if (dragHold) { const f = dragHold; dragHold = null; f(); }
      wrap.className = 'boardwrap k-' + (view.board ? view.board.kind : '') + (turnedBoard() && !SOLID_BOARDS.has(cur.id) && !(window.T3D && view.board && T3D.on(view.board.kind)) ? ' rot180' : '');
      wrap.onpointerdown = wrap.oncontextmenu = wrap.ondblclick = null;
      if (window.DESK) DESK.before(wrap, h, DESK.CLOTH[cur.id]);
      const soft = SOFT.before(wrap); wrap.innerHTML = html.startsWith('<svg') ? `<div class="plate">${html}</div>` : html; SOFT.after(soft); MARKS();
      if (MOBUI.on()) MOBUI.place();
      if (window.DESK) DESK.mount(wrap, cur.id);   // カードゲームの机(木の卓・敷物)と、本物の絵柄の札
      // 表になった札(.flipin)は、裏から表へ本当にめくる(前は表の札を裏返しのまま回していたので、字・マークが左右反対に見えた)
      wrap.querySelectorAll('.pc.flipin').forEach((e) => { e.classList.remove('flipin'); if (!S.set.reduce) flipCard(e, 420 * SPEED(), 'pc'); });
      // キーボード・パッドで盤の部品を選んでいたら、描き直した盤でも同じ部品に枠を戻す(QA B2-KEY-01)
      if (window.PADACT && window.PADACT.refocus) setTimeout(() => window.PADACT.refocus(), 0);
      wrap.onclick = (e) => { if (busy || cutOn() || dragJust || (online && isMySeatAutoCpu())) return; const t = e.target.closest('[data-sq],[data-roll],[data-spin],[data-off],[data-tok],[data-i],[data-col],[data-hand],[data-m],[data-z],[data-k],[data-e],[data-p],[data-pt],[data-d],[data-c],[data-a],[data-s],[data-t],[data-tgt],[data-card],[data-src],[data-dest],[data-draw],[data-lm],[data-guess],[data-bet],[data-pass],[data-pit],[data-die],[data-cat],[data-seat],[data-bscell],[data-bsship],[data-bkpiece],[data-qdhit],[data-qpawn],[data-ldface]') || e.target; onTap(pickOverlap(t, e).dataset || {}, pickOverlap(t, e)); };
    },
    acts: (list) => {
      const box = $('#acts'); if (!box) return;
      const autoMe = online && isMySeatAutoCpu();
      const waitT = online && ((!view.human && view.remote) || autoMe), dimT = (!view.human && !concurrent && !waitT) || busy || autoMe;
      // free: 相手の番でも押せるボタン(バトルシップの同時配置など)
      box.innerHTML = list.map((a, i) => `<button class="btn ${a.cls != null ? a.cls : i === list.length - 1 ? 'gold' : ''} ${waitT && !a.free ? 'waiting' : ''}" data-act="${i}" ${a.free ? (!a.enabled || busy || autoMe ? 'disabled' : '') : waitT ? 'tabindex="-1"' : !a.enabled || dimT ? 'disabled' : ''}>${esc(a.label)}</button>`).join('');
      box.onclick = (e) => { const b = e.target.closest('[data-act]'); if (!b || b.disabled || b.classList.contains('waiting') || cutOn() || (online && isMySeatAutoCpu())) return; const a = list[+b.dataset.act]; if (a.fn) a.fn(); else humanMove(a.move); };
      MOBUI.dock();
    },
    play: humanMove,
    // カットインや演出の途中で押された時も捨てずに、受け付けられるまで待って送る(麻雀の「次の局」が、押しても進まず止まっていた 2026-12-03)。
    // それでも進まなければ描き直して、結果の画面などを出し直す
    playSoon: (m) => { const t0 = performance.now(), mv0 = view && view.moves, h0 = h; const tryIt = async () => { if (h !== h0) return; if ((cutOn() || busy) && performance.now() - t0 < 8000) return setTimeout(tryIt, 120); await humanMove(m); if (h === h0 && view && view.moves === mv0) drawPlay(true); }; tryIt(); },
    redraw: () => drawPlay(true), anim: (ms) => { animUntil = Math.max(animUntil, performance.now() + ms * SPEED()); },
    land: (ms) => { landMs = ms; }, sfx: (name, ms = 0, o) => transientAudio.later(() => sfx.play(name, o || {}), ms * SPEED()),
    key: (fn) => { boardKey = fn; }, round: (t) => { const e = $('#hround'); if (e) e.innerHTML = t ? String(t).split('・').map((x) => `<span class="hchip">${esc(x)}</span>`).join('') : ''; },
    side: (html, onTap) => { const n = $('#sidenote'); if (!n) return; sideCustom = true; n.classList.add('custom'); n.innerHTML = html; if (MOBUI.on()) MOBUI.side(n); n.onclick = (e) => { const t = e.target.closest('[data-lm],[data-spin],[data-repay],[data-act]'); if (!t || t.disabled || t.classList.contains('waiting') || cutOn()) return; onTap(t.dataset, t); }; },
    get isOnline() { return online; }, mob: MOBUI.api(),
    get remoteTurn() { return online && view && ((!view.human && view.remote) || isMySeatAutoCpu()); }, cut: (c) => cut(Object.assign({ _tok: token }, c)), animClear: () => { animUntil = performance.now(); },
    // info: まわりの名札・横の欄は、動き全体が終わる前のこの時刻に替える(結果を見せてから片付けるゲーム用)
    info: (ms) => { infoAt = performance.now() + ms * SPEED(); },
    later: (ms, fn) => laterClock(ms * SPEED(), fn),
    // after: 今の手の動きが全部終わったら呼ぶ(次の手が来ていたら呼ばない)
    after: (fn) => { const mv = view && view.moves; const t = () => { if (!view || view.moves !== mv) return; const w = animUntil - performance.now(); if (w > 4) laterClock(w, t); else fn(); }; laterClock(0, t); },
    // swap: 盤の中の物(合計・勝ち負けの札など)を、ms の間だけ前の物(html)にしておく
    swap: (el, html, ms) => { if (!el || S.set.reduce) return; const o = document.createElement('div'); o.innerHTML = html; const n = o.firstElementChild; if (!n || n.outerHTML === el.outerHTML) return; el.replaceWith(n); laterClock(ms * SPEED(), () => { if (n.isConnected) n.replaceWith(el); }); },
    drag: (o) => setupDrag(o),
    takeDrop: () => { const d = dragDrop; dragDrop = null; return d && performance.now() - d.at < 1500 ? d : null; },
    get cfg() { return pcfg || {}; }, get lastMove() { return lastPlayed; }, get reduce() { return !!S.set.reduce; },
    // 局の結果などの窓。遅れて出す時も、その対局の中だけで出す。設定・確認・ルールを開いている間は、閉じてから出す
    // (QA PC-LAYER-01: ジンラミーの採点が設定を上書きした・別のゲームに出た)
    sheet: (() => { const tok = token; const show = (html, init) => {
      if (tok !== token || S.screen !== 'play') return;
      const cur0 = $('#sheetwrap');
      // 交代の幕の前後(次の人に渡す間)も待つ。受け取った人がその窓のボタンで進められるように(QA PC-ROUND-02・MJ-01)
      if (S.modal || passWait || passAhead || passGateOn() || (cur0 && !cur0.dataset.board)) return setTimeout(() => show(html, init), 150);
      openSheet(html); const w = $('#sheetwrap'); if (w) w.dataset.board = '1'; if (init) init($('#sheet'));
    }; return show; })(), closeSheet,
    result: (html, init) => { const show = api().sheet; resultSheet(show, html, init); },
    get sel() { return sel; }, set sel(v) { sel = v; },
    get hints() { return S.set.hints; }, get caps() { return S.set.caps; }, get pre() { return S.set.pre; },
    flipCard: (node, ms, cardClass, delay = 0) => { if (!S.set.reduce) flipCard(node, ms * SPEED(), cardClass, delay * SPEED()); },
    face: () => (online && view && view.mine < 0 ? `<span class="dot face">${esc((seatName(mySeat) || '?')[0])}</span>` : meAv()),
    call: (fn, ...a) => call(fn, ...a), sheetOpen: () => !!$('#sheetwrap'),
  };
}
let sideCustom = false, lastPlayed = -1, drawnView = null, animUntil = 0, pendSnd = null, landMs = 0, boardKey = null, dealPending = 0;
// 確定前の選び(ドローポーカーの替える札・ジンラミーの捨てる札・ソリティアの選んだ札)は、続きから・読み込み直しでも残す(QA B2-DRAFT-01)
const DRAFT_SEL = new Set(['poker', 'ginrummy', 'solitaire']);
let selRestore = null;
// ---- 盤の動き(サイコロ・札・弾など)が終わるまで、まわりの札・横の欄・見出し・案内・ボタンを、動く前のまま見せる
// (前は、サイコロが止まる前に「目なし」「6が出ました」、弾が着く前に「命中」と出て、結果が先に分かった 2026-12-22)
// 盤の描き方の方で、点や所持金を動きに合わせて少しずつ変えるゲームは、名札(OWN_STRIP)か全部(OWN_INFO)を任せる
const OWN_INFO = new Set(['life', 'roulette', 'solitaire', 'speed']), OWN_STRIP = new Set(['reversi', 'mancala']);
let infoHold = null, infoAt = 0, infoMoves = { t: null, m: -1 };
const infoParts = () => ['#strip', '#sidenote', '#hround', '#acts'];
function infoSnap() {
  const o = { parts: {}, plates: new Map() };
  for (const s of infoParts()) { const e = $(s); if (e) o.parts[s] = { cls: e.className, nodes: [...e.childNodes].map((n) => n.cloneNode(true)) }; }
  document.querySelectorAll('.stage .mp-pl[data-mpseat]').forEach((e) => o.plates.set(e.dataset.mpseat, e.cloneNode(true)));
  const d = $('#mpDock'); if (d) o.dock = { acts: d.dataset.acts, n: d.dataset.n };
  return o;
}
// 動きが終わった・次の手が来た: 新しい中身に替える
function infoRelease(show = true) {
  const g = infoHold; if (!g) return;
  infoHold = null; clearTimeout(g.timer);
  infoShow(g); const sa = show && g.acts.length ? SOFT.before($('#acts')) : null; const ds = show && $('#mpDock') ? SOFT.spots([...$('#mpDock').querySelectorAll(':scope>button:not(.sgone)')], $('#mpDock')) : null; g.acts.forEach((f) => f()); SOFT.after(sa);
  if (!show || S.screen !== 'play' || !view) return;
  setStatus(statusText()); drawClock(); MOBUI.dock(); if (ds) ds();
}
function infoShow(g) { const p = SOFT.plates(); g.shown = true; g.back.splice(0).forEach((f) => f()); if (p) p(); }
// 盤を描いた直後に呼ぶ。old = 動く前の中身
function infoWait(old) {
  const wait = animUntil - performance.now();
  if (!old || wait < 120 || S.set.reduce) return false;
  const g = infoHold = { old, tok: token, back: [], acts: [], timer: 0, at: infoAt, shown: false };
  for (const s of infoParts()) {
    const e = $(s), o = old.parts[s]; if (!e || !o) continue;
    if (s === '#strip' && OWN_STRIP.has(cur.id)) continue;
    // 短い動き(札 1 枚など)の間は、ボタンはすぐ使えるようにしておく
    if (s === '#acts' && wait < 600) continue;
    const now = [...e.childNodes], cls = e.className, tap = e.onclick, nodes = o.nodes.map((n) => n.cloneNode(true));
    if (nodes.length === now.length && nodes.every((n, i) => n.isEqualNode(now[i]))) continue;
    e.replaceChildren(...nodes); e.className = o.cls; e.onclick = null;
    const undo = s === '#acts' ? g.acts : g.back;
    if (s === '#acts') { e.querySelectorAll('button').forEach((x) => { x.disabled = true; }); const d = $('#mpDock'); if (d && old.dock) { const { acts, n } = d.dataset; d.dataset.acts = old.dock.acts; d.dataset.n = old.dock.n; undo.push(() => { d.dataset.acts = acts; d.dataset.n = n; }); } }
    undo.push(() => { e.replaceChildren(...now); e.className = cls; e.onclick = tap; });
  }
  if (!OWN_STRIP.has(cur.id)) document.querySelectorAll('.stage .mp-pl[data-mpseat]').forEach((e) => {
    const o = old.plates.get(e.dataset.mpseat); if (!o || o.isEqualNode(e)) return;
    const c = o.cloneNode(true); e.replaceWith(c); g.back.push(() => { if (c.isConnected) c.replaceWith(e); });
  });
  const tick = () => {
    if (infoHold !== g) return;
    const t = performance.now(), w = animUntil - t;
    if (w <= 8 || token !== g.tok) return infoRelease(token === g.tok);
    if (g.at && !g.shown && t >= g.at - 4) infoShow(g);
    g.timer = setTimeout(tick, Math.min(g.at && !g.shown ? Math.max(4, g.at - t) : w, w, 200));
  };
  g.timer = setTimeout(tick, Math.min(wait, g.at ? Math.max(4, g.at - performance.now()) : wait, 200));
  return true;
}
// 設定などを開いて動きを止めている間は進まない時計で待つ(ms は速さを掛けた後)。その対局の中だけで動く
function laterClock(ms, fn) {
  const my = token, at = performance.now() + ms;
  const t = () => { if (my !== token || S.screen !== 'play') return; const w = at - performance.now(); if (w > 4) setTimeout(t, Math.min(w, 200)); else fn(); };
  setTimeout(t, Math.max(0, Math.min(ms, 200)));
}
// 局・回の結果の窓: 最後の札などの動きとカットインが終わってから出す
let boardResult = null;
function resultSheet(show, html, init) {
  if (boardResult && boardResult.html === html && boardResult.tok === token) return;
  const g = boardResult = { html, tok: token };
  const t = () => {
    if (boardResult !== g) return;
    if (g.tok !== token || S.screen !== 'play') { boardResult = null; return; }
    if (performance.now() < Math.max(animUntil, cutBusy) || cutQ.length || cutOn()) return setTimeout(t, 40);
    boardResult = null; show(html, init);
  };
  setTimeout(t, 0);
}
function drawPlay(force) {
  if (S.screen !== 'play' || !view) return;
  winSize(); // 画面を書き換える前に測っておく
  if (!$('#boardwrap')) render();
  if (typeof kickCursorLoop === 'function') kickCursorLoop();
  const keep = !force && drawnView === view && $('#boardwrap').firstChild;
  const b = view.board;
  const title = b?.kind==='oldmaid' && $('.stagehead h2');
  if (title && title.textContent!==matchTitle(cur,b)) title.textContent=matchTitle(cur,b);
  // 通信対戦: 自分の番かどうか(ほかの人の番は、操作のボタンを灰色に)
  const autoMe = online && isMySeatAutoCpu();
  { const mine = !!(view.human && !view.outcome && !autoMe), st = $('.stage'), mt = $('#myturn');
    if (st) st.classList.toggle('notmine', online && !mine);
    if (mt) mt.hidden = !(online && mine); }
  const ops = $('.side .ops, .mp-dock');
  if (ops) {
    const canUndo = online ? !!(ost && ost.undoOk) && !busy && !autoMe && view.moves > 0 && !(ost && ost.undoAsk) && endUndoOk() : view.undoAllowed !== false && !busy && view.moves > 0 && (view.board?.kind==='pegsolitaire' || view.seats.some((s) => !s.human)) && endUndoOk();
    ops.querySelector('[data-undo]').disabled = !canUndo;
    const rs = ops.querySelector('[data-resign]'); // スマホの新しい形では、降参は「•••」の一覧の中
    if (rs) rs.disabled = !((view.canResign && view.human || solQuitMove() != null) && !view.outcome && !busy && !autoMe);
  }
  const acBtn = $('.side [data-autocpu]');
  if (acBtn) {
    const on = myAutoCpuOn();
    acBtn.classList.toggle('gold', on);
    acBtn.disabled = !!view.outcome;
    acBtn.textContent = on ? 'CPU操作を解除' : 'CPUに操作を任せる';
  }
  const omBtn = $('.side [data-oomembers]');
  if (omBtn && ost && ost.members) omBtn.textContent = `メンバー (${ost.members.length})`;
  const manualReady = $('#boardwrap .twelve-scene, #boardwrap .mp-lay[data-ready], #boardwrap .rq-layout, #boardwrap .mancala-live')?.dataset.ready;
  if (keep && (manualReady == null || manualReady === String(view.human && !view.outcome && !busy && !autoMe))) { updateStatus(); drawClock(); if (!infoHold) MOBUI.dock(); return; }
  drawnView = view;
  // 同じ手の描き直しなら待たせたまま、新しい手なら前の手の分を出してから覚える
  let old = null; const plates = SOFT.plates(); // 今 画面に見えている札の色。待たせた分を出す前に読む(後で読むと、色が一度跳んで戻る)
  let again = false; // 同じ手の描き直しで、ボタンも前の姿のまま待たせる時は、ボタンの見比べをしない(待たせた分が一瞬見える)
  if (infoMoves.t === token && infoMoves.m === view.moves) { if (infoHold) { old = infoHold.old; again = animUntil - performance.now() > 200; infoRelease(false); } }
  else { infoRelease(false); if (infoMoves.t === token && infoMoves.s === mySeat && view.moves > infoMoves.m && !OWN_INFO.has(cur.id) && !concurrent && !dealPending) old = infoSnap(); infoMoves = { t: token, m: view.moves, s: mySeat }; infoAt = 0; }
  // 描き直す間に、ボタンの欄が一度つぶれて盤の大きさが変わらないように、高さを保つ(札の動きの出る所がずれた)
  const actBox = $('#acts'), lockBox = $('#mpDock') || actBox, dockSoft = $('#mpDock') && SOFT.spots([...$('#mpDock').querySelectorAll(':scope>button:not(.sgone)')], $('#mpDock')); const lockH = lockBox.offsetHeight + 'px';// スマホはボタンの欄が下の列(#mpDock)の中で溶けているので、列の方の高さを保つ
  const softActs = again ? null : SOFT.before(actBox); lockBox.style.minHeight = lockH; actBox.dataset.g = cur.id; actBox.innerHTML = ''; { const st = $('#strip'); if (st) st.innerHTML = ''; }
  landMs = 0; boardKey = null; sideCustom = false; { const n = $('#sidenote'); if (n) { n.classList.remove('custom'); n.onclick = null; } }
  if (selRestore && typeof lastRecord === 'string' && lastRecord) { if (selRestore.r === lastRecord && selRestore.seat === mySeat && view.human && sel == null) sel = selRestore.sel; selRestore = null; }
  if (b) {
    const r = window.RENDER[b.kind] || (b.kind === 'cards' ? window.RENDER.cards : null);
    if (r) r(b, api());
    else $('#boardwrap').innerHTML = '<div class="empty">この盤はまだ描けません</div>';
  }
  lockBox.style.minHeight = '';
  if (!window.__DEMO__ && !online && cur && DRAFT_SEL.has(cur.id) && typeof lastRecord === 'string' && lastRecord) { try { localStorage.setItem('asobi-sel', JSON.stringify({ id: cur.id, r: lastRecord, seat: mySeat, sel: sel ?? null })); } catch (e) {} }
  if (pendSnd != null) { const m = pendSnd; pendSnd = null; if (landMs >= 0) { if (landMs > 0) transientAudio.later(() => playMoveSound(m), landMs * SPEED()); else playMoveSound(m); } }
  if (dealPending) { dealPending = 0; dealIntro(); }
  drawClock();
  MOBUI.dock(); SOFT.after(softActs); if (dockSoft) dockSoft(); if (!$('#boardwrap .t3view.wait')) SOFT.ready(); /* 立体の盤の用意ができるまでは、前の画面を見せておく(空の画面から 1 コマで盤が出た) */
  const n = $('#sidenote'); if (n && !sideCustom) n.innerHTML = MOBUI.on() ? '' : `<div class="kv"><span>手数</span><b class="num">${view.moves - (view.outcome && /降参しました$|の時間切れ$/.test(view.outcome.reason || '') && view.moves > 0 ? 1 : 0)}</b></div>`; // 本体は降参・時間切れも 1 手に数えるので、表示だけ引く
  if (!infoWait(old)) updateStatus();
  else if (cur.id === 'chinchiro') setStatus(''); // 振っている間は空に(1 回目の「目なし…」が残ると、2 回目の結果が先に出たように見える)
  if (plates) plates(); // 待たせる物を前の姿に戻した後で。今 見えている色から、この後に見える色へ
}

// 札をドラッグで出す(設定「駒の動かし方」がクリックの時は使わない)
// o.getStack(src): まとめてドラッグする要素配列を返す。
// 当たり判定はドラッグ中のカード矩形と移動先候補の重なり面積で判定し、カードの上端・下端のどこを掴んでも同じ感覚で置けるようにする。
let dragJust = false, dragDrop = null, dragHold = null;
// SVG の盤の駒を、押したまま行き先へ動かして放すと指せる(チェスと同じ作り。設定「駒の動かし方」がクリックの時は使わない)
// o.movable: 動かせるマスの集合、o.piece(i): その駒の要素、o.tryMove(from, to): 指せたら true
function svgPieceDrag(svgEl, o) {
  if (!svgEl || S.set.drag === 'クリック') return;
  svgEl.onpointerdown = (e) => {
    if (e.button !== 0 || busy || cutOn() || !view || !view.human) return;
    // 駒の絵が当たり判定の上にあっても、押した所のマスを探す
    const t = (e.target.closest && e.target.closest('[data-i]')) || document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.dataset && x.dataset.i != null && svgEl.contains(x)); if (!t) return;
    const from = +t.dataset.i; if (!o.movable.has(from)) return;
    const pc = o.piece(from), ctm = svgEl.getScreenCTM(); if (!pc || !ctm) return;
    const sx = e.clientX, sy = e.clientY; let moved = false;
    const mv = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true; pc.setAttribute('transform', `translate(${dx / ctm.a},${dy / ctm.d})`); pc.style.pointerEvents = 'none';
    };
    const up = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      if (!moved) return;
      dragJust = true; setTimeout(() => { dragJust = false; }, 0);
      pc.removeAttribute('transform'); pc.style.pointerEvents = '';
      if (ev.type === 'pointercancel') return;
      const hit = document.elementsFromPoint(ev.clientX, ev.clientY).find((x) => x.dataset && x.dataset.i != null && svgEl.contains(x));
      if (!hit || !o.tryMove(from, +hit.dataset.i)) { sel = null; drawPlay(true); }
    };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };
}
function setupDrag(o) {
  const wrap = $('#boardwrap'); if (!wrap || S.set.drag === 'クリック') return;
  wrap.classList.add('drag-enabled');
  wrap.onpointerdown = (e) => {
    if (e.button !== 0 || busy || cutOn() || (online && isMySeatAutoCpu()) || (!view.human && !concurrent)) return;
    const src = e.target.closest(o.src); if (!src || !wrap.contains(src)) return;
    const sx = e.clientX, sy = e.clientY, r = src.getBoundingClientRect();
    const rawStack = typeof o.getStack === 'function' ? o.getStack(src) : null;
    const stackEls = Array.isArray(rawStack) && rawStack.length ? rawStack : [src];
    const stackRects = stackEls.map((el) => el.getBoundingClientRect());
    let sL = r.left, sT = r.top, sR = r.right, sB = r.bottom;
    for (const sr of stackRects) {
      if (sr.left < sL) sL = sr.left;
      if (sr.top < sT) sT = sr.top;
      if (sr.right > sR) sR = sr.right;
      if (sr.bottom > sB) sB = sr.bottom;
    }
    let ghost = null, over = null, lastDx = 0, lastDy = 0;
    const findBestTarget = (dx, dy) => {
      // 先頭カードおよびスタック全体の現在位置矩形（掴んだ位置に依存しない）
      const gL = r.left + dx, gT = r.top + dy, gR = r.right + dx, gB = r.bottom + dy;
      const gCx = (gL + gR) * 0.5, gCy = (gT + gB) * 0.5;
      const cands = wrap.querySelectorAll(o.dst);
      let best = null, bestArea = 0, bestDist = Infinity, blockArea = 0;
      for (const cand of cands) {
        // 置けない置き場(元の列・ルールで置けない列)も重なりは測る。いちばん重なっているのが置けない所なら、隣の列に入れずに戻す
        // (QA PC-SPI-01: 空いた 3 列目の真ん中で離すと、少しかすった 2 列目に入った)
        const blocked = cand === src || stackEls.includes(cand) || (src.parentElement && cand === src.parentElement && cand.hasAttribute('data-dest')) || (typeof o.canDrop === 'function' && !o.canDrop(src, cand));
        if (blocked && (cand === src || stackEls.includes(cand))) continue;
        const cr = cand.getBoundingClientRect();
        if (cr.width <= 0 || cr.height <= 0) continue;
        let cTop = cr.top, cBottom = cr.bottom, cLeft = cr.left, cRight = cr.right;
        if (cand.matches && cand.matches('.spile[data-dest]')) {
          const cards = cand.querySelectorAll('.pcard');
          const last = cards.length ? cards[cards.length - 1] : null;
          if (last) {
            const lr = last.getBoundingClientRect();
            cBottom = Math.max(cBottom, lr.bottom + 18);
          }
          cLeft -= 6; cRight += 6; cTop -= 6;
        }
        const iw = Math.max(0, Math.min(gR, cRight) - Math.max(gL, cLeft));
        const ih = Math.max(0, Math.min(gB, cBottom) - Math.max(gT, cTop));
        const area = iw * ih;
        if (area <= 0) continue;
        if (blocked) { blockArea = Math.max(blockArea, area); continue; }
        const cx = (cLeft + cRight) * 0.5, cy = (cTop + cBottom) * 0.5;
        const dist = (gCx - cx) * (gCx - cx) + (gCy - cy) * (gCy - cy);
        if (area > bestArea + 1 || (Math.abs(area - bestArea) <= 1 && dist < bestDist)) {
          bestArea = area;
          bestDist = dist;
          best = cand;
        }
      }
      return blockArea > bestArea ? null : best;
    };
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      const z = (document.body.style && parseFloat(document.body.style.zoom)) || 1;
      if (!ghost) {
        if (Math.hypot(dx, dy) < 6) return;
        sfx.play('CARD_FLIP', { volume: .5 });
        if (stackEls.length > 1) {
          ghost = document.createElement('div');
          ghost.className = 'dragghost dragstack';
          Object.assign(ghost.style, {
            position: 'fixed',
            left: (r.left / z) + 'px',
            top: (r.top / z) + 'px',
            width: ((sR - r.left) / z) + 'px',
            height: ((sB - r.top) / z) + 'px',
            pointerEvents: 'none',
          });
          stackEls.forEach((el, idx) => {
            const cr = stackRects[idx];
            const cl = el.cloneNode(true);
            cl.classList.remove('on', 'tap');
            cl.classList.add('dragstack-item');
            const fs = getComputedStyle(el).fontSize;
            Object.assign(cl.style, {
              position: 'absolute',
              left: ((cr.left - r.left) / z) + 'px',
              top: ((cr.top - r.top) / z) + 'px',
              width: (cr.width / z) + 'px',
              height: (cr.height / z) + 'px',
              margin: '0',
              fontSize: fs,
              zIndex: String(idx + 1),
            });
            cl.style.setProperty('--cw', (cr.width / z) + 'px');
            cl.style.setProperty('--w', (cr.width / z) + 'px');
            ghost.appendChild(cl);
          });
        } else {
          ghost = src.cloneNode(true);
          ghost.classList.add('dragghost');
          Object.assign(ghost.style, {
            width: (r.width / z) + 'px',
            height: (r.height / z) + 'px',
            left: (r.left / z) + 'px',
            top: (r.top / z) + 'px',
          });
          ghost.style.setProperty('--cw', (r.width / z) + 'px');
          ghost.style.setProperty('--w', (r.width / z) + 'px');
          ghost.style.fontSize = getComputedStyle(src).fontSize;
        }
        document.body.appendChild(ghost);
        stackEls.forEach((el) => el.classList.add('dragsrc'));
      }
      lastDx = dx; lastDy = dy;
      ghost.style.transform = `translate(${dx / z}px,${dy / z}px) rotate(3.5deg)`;
      const d = findBestTarget(dx, dy);
      if (over !== d) {
        if (over) over.classList.remove('dropover');
        over = d && wrap.contains(d) ? d : null;
        if (over) over.classList.add('dropover');
      }
    };
    const up = (ev) => {
      if (ev.type !== 'blur' && ev.pointerId !== e.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('blur', up);
      if (!ghost) return;
      if (over) over.classList.remove('dropover');
      dragJust = true; setTimeout(() => (dragJust = false), 0);
      const restore = () => { ghost.remove(); stackEls.forEach((el) => el.classList.remove('dragsrc')); };
      if (ev.type === 'pointerup' && over) {
        // 置いた札は、離した所から行き先へ動かす(元の場所に一度戻さない)。
        // 見本(ゴースト)は次に盤を描くまで残し、盤の描き方は takeDrop() で離した位置を受け取る。
        dragDrop = { at: performance.now(), rot: 3.5, items: stackEls.map((el, i) => ({ el, cid: el.dataset.cid, rect: { left: stackRects[i].left + lastDx, top: stackRects[i].top + lastDy, width: stackRects[i].width, height: stackRects[i].height } })) };
        dragHold = restore;
        setTimeout(() => { if (dragHold === restore) { dragHold = null; restore(); } }, 800);
        o.drop(src, over);
      } else { restore(); sfx.play('CARD', { volume: .35, rate: .9 }); }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', up);
  };
}

// 同時に指せるゲーム(スピード・ソリティア): CPU は人の操作を待たずに、少し間をあけて指す
function stopConcurrent() { if (concTimer) { clearTimeout(concTimer); concTimer = null; } stopRouletteCpus(); }
let concSeat = 0;
// ---- ルーレット: CPU は席ごとに自分のペースで賭ける(みんなで同時に)。カーソルも席ごと ----
const rlCpu = { timers: new Map(), busy: new Set() };
function stopRouletteCpus() {
  for (const t of rlCpu.timers.values()) clearTimeout(t);
  rlCpu.timers.clear(); rlCpu.busy.clear();
  document.querySelectorAll('.rcur.seatcur').forEach((e) => e.remove());
}
async function runRouletteCpus(my) {
  if (h < 0 || (online && !isHostRoom())) return; // 通信対戦の CPU はホストが動かす
  const seats = JSON.parse(await call('cpuSeats', h)); if (my !== token) return;
  for (const seat of seats) if (!rlCpu.busy.has(seat)) rouletteCpuLoop(seat, my);
}
function rouletteCpuLoop(seat, my) {
  rlCpu.busy.add(seat);
  const beat = ROULETTE_CPU_BEAT[cpuPaceChoice()] || 500;
  const next = (ms) => rlCpu.timers.set(seat, setTimeout(step, ms));
  const end = () => { rlCpu.timers.delete(seat); rlCpu.busy.delete(seat); };
  async function step() {
    if (my !== token || !view || view.outcome || S.screen !== 'play') return end();
    if (modalPause()) return next(300); // 設定・確認を開いている間は打たない
    // 回転盤の表示・カットインの間は打たない
    const lag = Math.max(animUntil, cutBusy) - performance.now();
    if (lag > 0) return next(lag + 80);
    const m = await call('cpuChooseSeat', h, seat, 80);
    if (my !== token) return end();
    if (m < 0) { seatCursorHide(seat, 600); return end(); } // 確定した(この回はもう打たない)
    await rouletteSeatCursor(seat, m, my, true);
    if (my !== token || !view || view.outcome) return end();
    const ok = online ? mainCore.onlineCpuPlay(h, m) : await call('playMove', h, m);
    if (ok) { pendSnd = m; refresh(); }
    if (m % 1000000 === 2004) { seatCursorHide(seat, 700); return end(); }
    next(beat * (0.7 + Math.random() * 0.9));
  }
  next(beat * (0.8 + Math.random() * 1.2));
}
// 席ごとのカーソル: 目当ての枠へ動かす。hesitate の時は、先にほかの枠へ寄って迷う
function rouletteSeatTargets(m) {
  const mv = m % 1000000, W = $('#boardwrap'), q = (sel) => W?.querySelector(sel) || $(sel);
  if (mv < 1000) return [q(`[data-roulette-spot="${mv % 200}"]`)];
  if (mv < 2000) return [q(`[data-roulette-spot="${mv - 1000}"]`)];
  return [q(`[data-roulette-action="${mv}"]`)];
}
async function rouletteSeatCursor(seat, m, my, hesitate) {
  const [target] = rouletteSeatTargets(m);
  if (!target || S.set.cursor === '表示しない') return new Promise((r) => setTimeout(r, 200));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const spots = [...document.querySelectorAll('#boardwrap [data-roulette-spot]')];
  const path = hesitate && Math.random() < 0.55 && spots.length ? [spots[Math.floor(Math.random() * spots.length)], target] : [target];
  for (let k = 0; k < path.length; k++) {
    if (my !== token) return;
    const el = path[k];
    if (cursorOn()) seatCursorTo(seat, el);
    if (k === path.length - 1) el.classList.add('rq-cpu-target');
    await wait(k === path.length - 1 ? 520 : 380 + Math.random() * 260);
    el.classList.remove('rq-cpu-target');
  }
  const c = document.getElementById('seatCur' + seat);
  if (c) { c.classList.remove('click'); void c.offsetWidth; c.classList.add('click'); }
}
function seatCursorTo(seat, el) {
  const stage = $('.stage'); if (!stage || !el?.isConnected) return;
  const r0 = stage.getBoundingClientRect(), zoom = r0.width / stage.offsetWidth || 1, r = el.getBoundingClientRect();
  let c = document.getElementById('seatCur' + seat);
  if (!c) {
    const col = pieceCursorColor(seat) || SEAT_COLORS[seat % SEAT_COLORS.length];
    stage.insertAdjacentHTML('beforeend', rcurHtml('seatCur' + seat, seatName(seat), col, true));
    c = document.getElementById('seatCur' + seat); c.classList.add('seatcur'); c.classList.toggle('light', cursorColorIsLight(col));
    c.style.transform = `translate(${r0.width / 2 / zoom}px,${(r0.height + 20) / zoom}px)`; c.getBoundingClientRect();
  }
  clearTimeout(c._hide); c.style.opacity = '';
  c.style.transitionDuration = '380ms';
  c.style.transform = `translate(${(r.left - r0.left + r.width * 0.5) / zoom}px,${(r.top - r0.top + r.height * 0.5) / zoom}px)`;
}
function seatCursorHide(seat, ms) {
  const c = document.getElementById('seatCur' + seat); if (!c) return;
  clearTimeout(c._hide); c._hide = setTimeout(() => c.remove(), ms);
}

async function runConcurrent(my) {
  if (window.__DEMO__) return;
  if (cur.id === 'roulette') return runRouletteCpus(my);
  if (concTimer || h < 0) return;
  const seats = JSON.parse(await call('cpuSeats', h)); if (!seats.length || my !== token) return;
  const seat = seats[concSeat++ % seats.length];
  const lvl = view.seats[seat] ? view.seats[seat].level : 1;
  const wait = (cur.id === 'speed' ? [1700, 1200, 800][lvl] : 600) / Math.max(0.5, 1 / SPEED()) + Math.max(0, Math.max(animUntil, cutBusy) - performance.now());
  concTimer = setTimeout(async () => {
    concTimer = null; if (my !== token || !view || view.outcome) return;
    if (modalPause()) return runConcurrent(my); // 設定・確認を開いている間は進めない
    const m = await call('cpuChooseSeat', h, seat, 80);
    if (my !== token) return;
    if (m >= 0) {
      if (online && isSoloIdleMatch()) {
        if (mainCore.onlineCpuPlay(h, m)) { pendSnd = m; return refresh(); }
      } else if (await call('playMove', h, m)) {
        pendSnd = m; return refresh();
      }
    }
    runConcurrent(my);
  }, wait);
}

// 制限時間(残り 5 秒から赤。0 で「ランダムな一手」か「負け」)
function startOnlineClock(my) {
  const total = mainCore ? mainCore.onlineMoveSeconds() : 0;
  if (!total || !view || view.outcome) { stopClock(); return; }
  const index = view.moves;
  // 同じ手の時計がもう動いていれば、そのまま(描き直しのたびに数え直さない)
  if (clock && clock.online && clock.index === index) return drawClock();
  stopClock();
  clock = { left: total, total, t: null, online: true, index };
  drawClock();
  const host = isHostRoom(), deadline = performance.now() + total * 1000;
  let last = total;
  clock.t = setInterval(() => {
    if (!online || !clock || !view || view.moves !== index || view.outcome) return stopClock();
    // ホストは自分で数えて配る。参加者はホストから届いた残り秒を出す(Android 版と同じ)
    const left = host ? Math.max(0, Math.ceil((deadline - performance.now()) / 1000)) : mainCore.onlineClockLeft();
    if (left < 0 || left === last) return;
    last = left; clock.left = left;
    if (host) try { mainCore.onlineShareClock(index, left); } catch (e) {}
    if (view.human && left > 0 && left <= 5) sfx.play(left <= 3 ? 'COUNT_LAST' : 'COUNT');
    drawClock();
    if (left <= 0) {
      if (view.human) { sfx.play('TIMEUP'); toast({ w: 'お知らせ', t: '時間切れなので、かわりに一手進めます' }); }
      if (host) { stopClock(); if (mainCore.onlineTimeoutPlay(h, index)) refresh(); }
    }
  }, 250);
}
function stopClock() { if (clock) { clearInterval(clock.t); clock = null; } drawClock(); }
let pendingClock = null;
const clockSave = () => (clock && view && !view.outcome && !online ? { moves: view.moves, ms: Math.max(0, Math.round(clock.ms)) } : null);
function startClock(my) {
  if (online) return startOnlineClock(my);
  stopClock();
  const total = +(pcfg && pcfg.limit) || 0;
  if (!total) return drawClock();
  clock = { left: total, total, t: null, ms: total * 1000, at: performance.now() };
  // 読み込み直し・続きからで、同じ手番の残り時間を満タンに戻さない(QA TIME-01)
  if (pendingClock && view && pendingClock.moves === view.moves && pendingClock.ms >= 0) { clock.ms = Math.min(clock.ms, pendingClock.ms); clock.left = Math.max(0, Math.ceil(clock.ms / 1000 - 1e-6)); }
  pendingClock = null;
  drawClock();
  // 持ち時間は、実際に盤を操作できる間だけ減らす(QA 2026-12-04 2 回目: 開始・手番のカットインの間も減り、15 秒の制限で押せた時は残り 13 秒だった)。
  // 設定・確認・交代の幕・カットイン・盤の動きの間は数えない
  clock.t = setInterval(async () => {
    if (my !== token || !clock) return stopClock();
    const now = performance.now(), dt = now - clock.at; clock.at = now;
    if (modalPause() || cutOn() || passGateOn() || busy || now < animUntil) return;
    clock.ms -= dt;
    const left = Math.max(0, Math.ceil(clock.ms / 1000 - 1e-6));
    if (left === clock.left) return;
    clock.left = left;
    if (!window.__DEMO__) try { sessionStorage.setItem('asobi-clock', JSON.stringify(Object.assign({ id: cur.id }, clockSave()))); } catch (e) {}
    if (clock.left > 0 && clock.left <= 5) sfx.play(clock.left <= 3 ? 'COUNT_LAST' : 'COUNT');
    drawClock();
    if (clock.left <= 0) {
      stopClock(); sfx.play('TIMEUP');
      const lose = pcfg.tout === 'lose' && view.seats.length === 2;
      toast({ w: 'お知らせ', t: lose ? '時間切れです' : '時間切れなので、かわりに一手進めます' });
      await call('timeoutPlay', h, lose);
      // 選びかけの駒・札は、時間切れの手で無効になる(QA B2-CHK-01: 別の駒が動いても前の選択枠が残った)
      if (my === token) { sel = null; refresh(); }
    }
  }, 100);
}
// 残り 5 秒から、自分の番なら画面の真ん中に大きな数字(1 秒ごとに縮みながら薄くなる)と、ふちの赤い光(Android 版と同じ)。盤の操作はじゃましない
let countBigShown = 0;
function countBig(n) {
  const mine = view && view.human && !view.outcome && n >= 1 && n <= 5;
  if (!mine) { countBigShown = 0; return; }
  if (countBigShown === n) return;
  countBigShown = n;
  document.querySelectorAll('.cdbig').forEach((e) => e.remove());
  const el = document.createElement('div');
  el.className = 'cdbig' + (n <= 3 ? ' last' : '');
  el.innerHTML = `<b>${n}</b>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 950);
}
function drawClock() {
  if (infoHold && MOBUI.on()) return; // 名札は動く前の物を見せているので、終わってから書く
  if (MOBUI.on()) { countBig(clock ? clock.left : 0); return MOBUI.clock(clock); }
  const bar = $('#countbar'), line = $('#cline'), track = line && line.parentElement; if (!bar) return;
  bar.classList.toggle('no-limit', !clock);
  if (track) track.classList.toggle('no-limit', !clock);
  // 制限時間があっても、自分の番でない間は時計を動かさない。その間も「なし」とは出さず、1 手の時間を出す(QA 第2ラウンド: 相手の番に「制限時間なし」と出た)
  const lim = !online && +(pcfg && pcfg.limit) || 0;
  if (!clock) { bar.innerHTML = `<span class="dimtxt">${lim ? `1手 ${lim}秒` : '制限時間なし'}</span>`; line.style.width = '0'; return; }
  const hot = clock.left <= 5;
  countBig(clock.left);
  bar.innerHTML = `残り <b class="num ${hot ? 'hot' : ''}">${clock.left}</b> 秒`;
  line.style.width = (clock.left / clock.total * 100) + '%'; line.classList.toggle('hot', hot);
}

// 途中の対局と成績。中断データは 10 件まで残す(前は 3 件で、新しく始めると古い中断データが押し出されて消えていた 2026-12-02 レビュー)。
// メニューの「続きから」は新しい 3 件を出し、残りは「ほか N 件」で開く
const SAVE_MAX = 10;
let savedTok = -1;
function saveProgress() {
  if (online || !cur || h < 0 || !view || !lastRecord) return;
  // まだ 1 手も指していない時は、前の続きを残す(QA SAVE-02)。この対局で保存した後に待ったで 0 手に戻した時だけ消す
  if (!view.outcome && !(view.moves > 0) && savedTok !== token) return;
  store.fresh();
  const list = store.get('saved', []).filter((s) => s.id !== cur.id);
  if (!view.outcome && view.moves > 0) { list.unshift({ id: cur.id, rec: lastRecord, moves: view.moves, mode, cfg: pcfg, clock: clockSave() }); savedTok = token; }
  store.set('saved', list.slice(0, SAVE_MAX));
}
function recordStat(won, lost) {
  if (online || mode !== 'cpu' || !view) return;
  const st = store.get('stats', {});
  const solo = view.seats.length === 1;
  const k = (solo ? 'solo_' : 'vs_') + cur.id;
  const a = st[k] || [0, 0, 0];
  // 同じ対局は 1 回だけ数える(待ったで結果を取り消して勝ち直しても 1 勝。QA 2026-12-04: 同じ勝ちが 3 勝になっていた)
  if (statRec && statRec.tok === token && statRec.k === k && a[statRec.i] > 0) a[statRec.i]--;
  const i = solo || won ? 0 : lost ? 1 : 2;
  a[i]++; statRec = { tok: token, k, i };
  st[k] = a; store.set('stats', st);
}
let statRec = null;
// 終局の後の「待った」で結果が取り消された時は、戦績からも外す
function unrecordStat() {
  if (!statRec || statRec.tok !== token) return;
  const st = store.get('stats', {}), a = st[statRec.k];
  if (a && a[statRec.i] > 0) { a[statRec.i]--; store.set('stats', st); }
  statRec = null;
}

// 結果
let resultShown = -1, yachtCutJust = false;
function showResult() {
  if (window.__DEMO__ && window.__demoHoldResult) { window.__demoResultPending = () => showResult(); return; }
  const o = view.outcome;
  const pass = mode === 'pass' && view.seats.filter((s) => s.human).length >= 2;
  const solo = view.seats.length === 1;
  const win = o.winner === mySeat || (solo && o.winner === 0);
  const key = `${online ? 'o' : 'l'}${h}:${view.moves}:${o.winner}`; // 対局ごとに 1 回だけ(次の対局が始まった後に、前の勝利を出し直さない)
  if (resultShown !== key) {
    resultShown = key;
    { const rp = $('#result'); if (rp) rp.classList.remove('review'); reviewKey = null; }
    // 勝ち負けの音は、カットインが実際に出た時に鳴らす(ルーレットの回転など、盤の動きが終わるのを待ってから出るため)。カットインを出さない設定の時はすぐ鳴らす
    const endSound = () => sfx.play(pass ? (o.winner < 0 ? 'DRAW' : 'WIN') : win ? 'WIN' : o.winner < 0 && !solo ? 'DRAW' : 'LOSE');
    if (!S.set.cutin || S.set.reduce) endSound();
    recordStat(win, !win && o.winner >= 0);
    const winnerName = o.winner >= 0 ? (solo ? meName() : cur.id === 'goita' && view.seats.length === 4 ? `${seatName(o.winner % 2)}・${seatName(o.winner % 2 + 2)}` : seatName(o.winner)) : '';
    // 降参で終わった時は、勝ち負けの前に「○○ 降参」のカットインを全員に出す(降参した本人の画面には出さない)
    if (/が降参しました$/.test(o.reason || '')) {
      const rs = o.winner >= 0 && view.seats.length === 2 ? 1 - o.winner : -1;
      const self = rs >= 0 && rs === mySeat && mode !== 'pass' && (!online || view.mine === rs);
      if (!self) cut({ who: { name: rs >= 0 ? seatName(rs) : o.reason.replace(/が降参しました$/, '') }, text: '降参', tone: 'dark', ms: 1500, _tok: token });
    }
    const mate = /詰み|チェックメイト|checkmate/i.test(o.reason || '');
    if (cur.id === 'chess' && mate) cut({ text: 'Checkmate', tone: 'noir', font: 'yo', ms: 1600, afterAnim: true, _tok: token });
    const delayWinCut = (cur.id === 'chess' && mate) || (cur.id === 'yacht' && yachtCutJust);
    yachtCutJust = false;
    // ブロックスは、最後のピースが置かれた余韻を見せてから 0.5 秒空けてカットインを出す
    const winCutDelay = delayWinCut ? 1700 : cur.id === 'blokus' ? 500 : 0;
    resultGate = { key, at: performance.now() + winCutDelay + 150, done: false, cutPending: true };
    // ラウンドの結果の窓(ジンラミーの最後のノックなど)を開いている間は、勝ち負けのカットインを待たせる
    const winCut = () => {
      if (key !== resultShown || !view || !view.outcome) return;
      if (boardResult || document.getElementById('sheetwrap') || performance.now() < animUntil + 150) return setTimeout(winCut, 120);
      const onShow = S.set.cutin && !S.set.reduce ? endSound : undefined;
      if (resultGate && resultGate.key === key) resultGate.cutPending = false;
      if (o.winner < 0) cut({ text: solo ? '終了' : '引き分け', tone: 'dark', ms: 1800, _tok: token, afterAnim: true, onShow });
      else cut({ who: null, text: solo ? 'クリア' : `${winnerName} の勝利`, /* ひとりで遊ぶゲーム(ペグなど)は「あなた の勝利」でなく「クリア」(QA5) */ tone: o.winner === mySeat || pass ? 'gold' : 'dark', ms: 2000, _tok: token, afterAnim: true, onShow });
    };
    setTimeout(winCut, winCutDelay);
  }
  // 結果の文の「2番」などは、その席の名前にする(ハーツ・ハゲタカなどで「2番が…」と出ていた 2026-12-02 レビュー)
  const reasonNames = (t) => String(t).replace(/手札(\d+)枚で最少勝利/, '手札が$1枚でいちばん少なく、勝ち').replace(/(\d+)番(?=[がのにを])/g, (m, k) => (view.seats[+k - 1] ? seatName(+k - 1) : m));
  // 3 人以上で勝者が決まらない時は、同点 1 位の人を出す(前は自分が 3 位でも「引き分け」と出ていた 2026-12-02 レビュー・大富豪)
  const tieTop = (() => {
    if (o.winner >= 0 || solo || !view.scores || view.seats.length < 3) return null;
    const sc = view.seats.map((_, i) => +view.scores[i] || 0), lw = LOW_SCORE_WINS.has(cur.id) || cur.id === 'quoridor';
    const best = lw ? Math.min(...sc) : Math.max(...sc);
    let top = sc.map((v, i) => (v === best ? i : -1)).filter((i) => i >= 0);
    // インカの黄金は、順位表と同じく遺物の枚数で分けた後の 1 位だけにする(QA PC-INCA-01: 遺物で 3 位の人も「同点1位」に入った)
    const arts = cur.id === 'incangold' && view.board && view.board.useArtifacts && Array.isArray(view.board.artifactsBySeat) ? view.board.artifactsBySeat : null;
    if (arts) { const ma = Math.max(...top.map((i) => arts[i] || 0)); top = top.filter((i) => (arts[i] || 0) === ma); }
    if (top.length === 1) return top;
    return top.length >= 2 && top.length < sc.length ? top : null;
  })();
  const title = solo ? (o.winner === 0 ? '成功' : '終了') : cur.id === 'goita' && view.seats.length === 4 && o.winner >= 0 ? `${seatName(o.winner % 2)}・${seatName(o.winner % 2 + 2)} の勝利` : tieTop ? (tieTop.length === 1 ? `${seatName(tieTop[0])} の勝利` : `${tieTop.map((i) => seatName(i)).join('・')} が同点1位`) : o.winner < 0 ? '引き分け' : `${seatName(o.winner)} の勝利`;
  // コリドールの scores は点数ではなくゴールまでの最短手数(0=到着)なので、その意味が伝わる表記にする
  const artCnt = (i) => cur.id === 'incangold' && view.board && Array.isArray(view.board.artifactsBySeat) ? (view.board.artifactsBySeat[i] || 0) : 0;
  // 脱落するゲーム(ライアーズダイス・コヨーテ)は、残りの数ではなく「脱落」だけを出す(数字だけでは何か分からない 2026-12-02 レビュー)
  const outRd = view.board && Array.isArray(view.board.outRound) ? view.board.outRound : null;
  // 大富豪は合計点を「点」付きで出す(前は順位だけで、誰が何点か分からなかった 2026-12-02 レビュー)
  const scText = (i) => outRd ? (outRd[i] ? '脱落' : '') : cur.id === 'daifugo' ? `${view.scores[i]}点` : cur.id === 'quoridor' ? (view.scores[i] >= 99 ? '到達不能' : view.scores[i] === 0 ? 'ゴール' : `あと${view.scores[i]}手`) : cur.id === 'incangold' && view.board && view.board.useArtifacts ? `${view.scores[i]}（遺物${artCnt(i)}枚）` : cur.id === 'sevens' && view.board && view.board.tbl ? (view.board.tbl.out && view.board.tbl.out[i] ? `パス${(view.board.tbl.max || 3) + 1}回で失格` : `残り${view.scores[i]}枚`) /* QA PC-SEV-01: 失格の理由が結果に残らなかった */ : cur.id === 'speed' ? `残り${-view.scores[i]}枚` /* スピードの点は「残りの札の枚数のマイナス」(QA PC-SPD-01) */ : view.scores[i];
  // 碁: 数字だけだと取った石の数なのに点に見えた(勝った白が 0、負けた黒が 1 QA5)。地・アゲハマ・コミの内訳を出す
  const goSc = (() => {
    const g = view.board; if (cur.id !== 'go' || !g || !Array.isArray(g.captures)) return null;
    if (!Array.isArray(g.owner)) return `<div class="rscore num">${[0, 1].map((i) => `<span>${esc(seatName(i))}(${i === 0 ? '黒' : '白'}) <b>アゲハマ ${+g.captures[i] || 0}</b></span>`).join('')}</div>`; // 投了など、地を数えずに終わった時
    const terr = [0, 0], pris = [+g.captures[0] || 0, +g.captures[1] || 0];
    g.owner.forEach((o, i) => { if (o === 1) terr[0]++; else if (o === 2) terr[1]++; if (g.dead && g.dead[i]) { if (g.board[i] === 2) pris[0]++; else if (g.board[i] === 1) pris[1]++; } });
    const line = (i) => `地 ${terr[i]} + アゲハマ ${pris[i]}${i === 1 ? ' + コミ 6.5' : ''} = ${terr[i] + pris[i] + (i === 1 ? 6.5 : 0)}`;
    return `<div class="rscore num">${[0, 1].map((i) => `<span>${esc(seatName(i))}(${i === 0 ? '黒' : '白'}) <b>${line(i)}</b></span>`).join('')}</div>`;
  })();
  const sc = goSc ? goSc : cur.id !== 'uno' && view.scores && view.scores.length >= 2 ? `<div class="rscore num">${view.scores.map((s, i) => `<span>${esc(seatName(i))} <b>${scText(i)}</b></span>`).join('')}</div>` : '';
  // 3 人以上: 順位で出す(勝った人が 1 位。あとは点の多い順。大富豪は上がった順)。同点は同順位にし、引き分けの時は上がり順で差を付けない
  let rankHtml = '';
  if (view.seats.length >= 3 && view.scores) {
    const tb = view.board && view.board.tbl, place = tb && Array.isArray(tb.place) ? tb.place : null;
    // インカの黄金は公式ルールどおり、同点なら遺物カードの枚数で順位を分ける(枚数も同じなら同順位)
    // 点が少ない方が良いゲーム(失点・引き取り枚数・残りマス)。前は「多い方が上」に並べていて、2 位以下が逆順になっていた(2026-12-02 レビュー)
    const lowWins = LOW_SCORE_WINS.has(cur.id);
    // 脱落するゲーム(ライアーズダイス・コヨーテ): 後から脱落した人ほど上。前は脱落した人が全員 0 で同じ順位だった
    const outR = view.board && Array.isArray(view.board.outRound) ? view.board.outRound : null;
    const key = (i) => cur.id === 'incangold'
      ? (i === o.winner ? -1e9 : 0) - (+view.scores[i] || 0) * 100 - artCnt(i)
      : outR ? (i === o.winner ? -1e9 : 0) - (outR[i] ? outR[i] : 1e6) * 1000 - (+view.scores[i] || 0)
      : (i === o.winner ? -1e9 : 0) + (o.winner >= 0 && place && place[i] >= 0 ? place[i] * 1000 - 1e6 : 0) + (cur.id === 'quoridor' || lowWins ? 1 : -1) * (+view.scores[i] || 0);
    // 麻雀は同点を起家順(席の順)で分ける。ルールの説明と同じにする(QA 2026-12-04: 全員 25000 点で 1・2・2・2 位と出ていた)
    const key2 = cur.id === 'mahjong' ? (i) => key(i) + i * 1e-3 : key;
    const order = view.seats.map((_, i) => i).sort((x, y) => key2(x) - key2(y));
    let prevKey = null, prevRank = 0;
    rankHtml = `<ol class="rrank">${order.map((i, k) => { const r = prevKey !== null && key2(i) === prevKey ? prevRank : k + 1; prevKey = key2(i); prevRank = r; return `<li class="${i === mySeat && (!online || (view && view.mine === i)) ? 'mine' : ''}"><b><span class="rnum">${r}</span>位</b><span>${esc(seatName(i))}</span>${cur.id !== 'uno' ? `<em class="num">${scText(i)}</em>` : ''}</li>`; }).join('')}</ol>`;
  }
  // ごいたはチーム戦なので、個人の順位ではなくチームの点を出す(QA 2026-12-04: 同じチームの 2 人が 1 位・2 位になっていた)
  if (cur.id === 'goita' && view.seats.length === 4 && view.scores) {
    const team = (t) => [t, t + 2];
    const wt = o.winner >= 0 ? o.winner % 2 : -1;
    rankHtml = `<ol class="rrank">${[0, 1].sort((a, b) => (a === wt ? -1 : b === wt ? 1 : 0)).map((t) => `<li class="${team(t).includes(mySeat) && mode !== 'pass' ? 'mine' : ''}"><b>${t === wt ? '勝ち' : wt >= 0 ? '負け' : ''}</b><span>${team(t).map((i) => esc(seatName(i))).join('・')}</span><em class="num">${view.scores[t]}</em></li>`).join('')}</ol>`;
  }
  const two = view.seats.length === 2 && !pass && !online;
  const p = $('#result'); if (!p) return;
  if (online) {
    const ready = ost ? ost.ready.length : 0, total = ost ? ost.members.length : 0;
    const mineReady = ost && ost.ready.includes(ost.mySlot);
    const isSpec = view && view.mine < 0;
    p.innerHTML = `<div class="rbox"><h3>${esc(title)}</h3>${o.reason ? `<p>${esc(reasonNames(o.reason))}</p>` : ''}${rankHtml || sc}<p class="dimtxt">再戦の準備 ${ready}/${total}人</p><div class="rbtns">${ost && ost.undoOk && !isSpec && endUndoOk() ? `<button class="btn" data-undo>${ic('undo')}待った</button>` : ''}<button class="btn" data-review>盤面を見返す</button>${isSpec ? `<button class="btn" data-go="room">部屋に戻る</button>` : `<button class="btn" data-olobby>同じ部屋でほかのゲーム</button>`}<button class="btn primary" data-oagain ${!isHostRoom() && mineReady ? 'disabled' : ''}>${isHostRoom() ? 'もう一度' : mineReady ? '準備できました' : isSpec ? '次の対局に参加する' : 'もう一度'}</button></div></div><button class="btn rback" data-rback>結果に戻る</button>`;
  } else {
    p.innerHTML = `<div class="rbox"><h3>${esc(title)}</h3>${o.reason ? `<p>${esc(reasonNames(o.reason))}</p>` : ''}${rankHtml || sc}<div class="rbtns">${view.undoAllowed !== false && view.moves > 0 && (view.board?.kind==='pegsolitaire' || view.seats.some((s) => !s.human)) && endUndoOk() ? `<button class="btn" data-undo>${ic('undo')}待った</button>` : ''}<button class="btn" data-review>盤面を見返す</button><button class="btn" data-go="menu">メニュー</button>${two ? `<button class="btn" data-again="${1 - lastSeat}">${mySeat === 0 ? '後手' : '先手'}でもう一度</button>` : ''}<button class="btn primary" data-again="${lastSeat}">もう一度</button></div></div><button class="btn rback" data-rback>結果に戻る</button>`;
  }
  // 結果の欄は、最後の手の動き → 勝ち負けのカットイン → 結果の欄 の順に出す(2026-12-04 QA: カットインの途中で欄が重なっていた・速い設定では間が空いていた)
  if (resultGate && resultGate.key === key) { if (resultGate.done) p.hidden = false; else if (!resultGate.ticking) revealResult(key); }
  if (reviewKey && reviewKey === key) p.classList.add('review');
}
let resultGate = null;
function revealResult(key) {
  resultGate.ticking = true;
  const tick = () => {
    if (!resultGate || resultGate.key !== key || key !== resultShown || !view || !view.outcome) return;
    const now = performance.now();
    // 勝ち負けのカットインが出る前に結果の欄を出さない(QA5: 欄が一瞬出てから帯に覆われた)
    if (boardResult || resultGate.cutPending || now < resultGate.at || now < animUntil || now < cutBusy || cutQ.length || passGateOn() || document.getElementById('sheetwrap')) return setTimeout(tick, 80);
    resultGate.done = true; const p = $('#result'); if (p) p.hidden = false;
  };
  tick();
}
// 終わった後に盤を見返す(結果の欄を隠し、「結果に戻る」だけ出す)
// 見返しの間に描き直しても(テーマを変えた時など)、見返しのままにする(QA B2-REVIEW-THEME)
let reviewKey = null;
function resultReview(on) { reviewKey = on ? resultShown : null; const p = $('#result'); if (p) { if (on) SOFT.ghost(p); p.classList.toggle('review', on); } const b = on ? $('#result [data-rback]') : $('#result [data-review]'); if (b) b.focus(); }

// 盤の上の出来事(カットイン)
function detectEvents(a, b) {
  if (!a || !b || !b.board || !a.board) return;
  const k = b.board.kind;
  if ((k === 'shogi') && b.board.check && !a.board.check && !b.outcome) cut({ afterAnim: true, late: true, text: '王手', tone: 'red', font: 'wa', ms: 1200 });
  if (k === 'chess' && b.board.check && !a.board.check && !b.outcome) cut({ afterAnim: true, late: true, text: 'Check', tone: 'noir', font: 'yo', ms: 1200 });
  const info = (x) => (x.board && (x.board.info || '')) + '';
  // 革命: 卓の「革命中」の札と同じ印(tbl.rev)を見る。core は「革命」の字を info ではなく場の名前に入れるので、info では出なかった(2026-11-28 修正)
  if (cur.id === 'daifugo' && b.board.tbl && a.board.tbl && b.board.tbl.rev && !a.board.tbl.rev) cut({ afterAnim: true, late: true, text: '革命', tone: 'red', font: 'dela', ms: 1600 });
  if (cur.id === 'hanafuda' && /こいこい/.test(info(b)) && !/こいこい/.test(info(a))) cut({ afterAnim: true, late: true, text: 'こいこい', tone: 'felt', font: 'wa', ms: 1400 });
  if (k === 'yacht' && Array.isArray(b.board.sheets) && Array.isArray(a.board.sheets)) {
    for (let p = 0; p < b.board.sheets.length; p++) {
      const prevY = a.board.sheets[p] ? a.board.sheets[p][11] : -1;
      const nextY = b.board.sheets[p] ? b.board.sheets[p][11] : -1;
      if (prevY < 0 && nextY === 50) {
        yachtCutJust = true;
        cut({ text: `${seatName(p)} ヨット`, tone: 'gold', font: 'yo', ms: 1600, afterAnim: true, _tok: token });
      }
      // 数の目(1〜6)の合計が 63 に届いた時のボーナス(+35)
      const upper = (s) => Array.isArray(s) ? s.slice(0, 6).reduce((x, c) => x + Math.max(c, 0), 0) : 0;
      if (upper(a.board.sheets[p]) < 63 && upper(b.board.sheets[p]) >= 63) {
        yachtCutJust = true;
        cut({ text: `${seatName(p)} ボーナス +35`, tone: 'gold', font: 'yo', ms: 1600, afterAnim: true, _tok: token });
      }
    }
  }
  if (k === 'mahjong') {
    const nameOf = (p) => ({ name: seatName(p), av: p === mySeat ? meAv() : '' });
    for (let p = 0; p < 4; p++) if (b.board.riichi[p] != null && a.board.riichi[p] == null) cut({ who: nameOf(p), text: 'リーチ', tone: 'china', font: 'china', ms: 1300 });
    if (b.board.result && !a.board.result) { const r = b.board.result; const w = r.winners[0]; if (/ロン/.test(r.label)) cut({ who: nameOf(w), text: 'ロン', tone: 'china', font: 'china', ms: 1500 }); else if (/ツモ/.test(r.label)) cut({ who: nameOf(w), text: 'ツモ', tone: 'china', font: 'china', ms: 1500 }); }
  }
  if (cur.id === 'uno' && b.board.tbl && a.board.tbl) {
    const topId = (x) => { const z = x.board.zones && x.board.zones[0]; return z && z.cards[0] ? z.cards[0].id : -1; };
    const ta = topId(a), tb = topId(b);
    const mb = b.moves !== a.moves ? /^(\d+)枚出し/.exec(b.board.tbl.last || '') : null;
    const bundleCnt = mb ? +mb[1] : 1;
    if (tb >= 0 && (mb || (tb !== ta && Math.floor(tb / 10) !== Math.floor(ta / 10)))) {
      const card = Math.floor(tb / 10), k = card % 25, v = card >= 100 ? (card < 104 ? 13 : 14) : k === 0 ? 0 : (k + 1) >> 1;
      const COL = ['赤', '黄', '緑', '青'], chosen = tb % 10;
      const lm = b.board.tbl.lastMover, who = lm >= 0 ? { name: seatName(lm), av: lm === mySeat ? meAv() : '' } : null;
      const txt = { 10: 'スキップ', 11: 'リバース', 12: '+2', 13: 'ワイルド', 14: '+4' }[v];
      const tone = 'uno' + (v >= 13 && chosen < 4 ? chosen : Math.floor(card / 25));
      if (txt) {
        const label = bundleCnt > 1 ? `${txt} ×${bundleCnt}` : txt;
        cut({ afterAnim: true, _tok: token, who, text: label, sub: v >= 13 && chosen < 4 ? COL[chosen] : (bundleCnt > 1 ? `${bundleCnt}枚まとめ出し` : ''), tone, font: 'mo', ms: 1300 });
      } else if (bundleCnt > 1) {
        cut({ afterAnim: true, _tok: token, who, text: `${bundleCnt}枚まとめ出し`, tone, font: 'mo', ms: 1150 });
      }
      // +2・+4: 引くのは「次の人」(出した人の次)。重ね出しが無い時は、引いた人は 1 回休み
      if ((v === 12 || v === 14) && lm >= 0) {
        const tb2 = b.board.tbl, total = tb2.n.length, victim = (lm + tb2.dir + total) % total, n = (v === 12 ? 2 : 4) * bundleCnt;
        if (tb2.pending > 0) cut({ afterAnim: true, _tok: token, who: { name: seatName(victim), av: victim === mySeat ? meAv() : '' }, text: `${tb2.pending}枚引くか重ねる`, tone: 'red', font: 'mo', ms: 1300 });
        else cut({ afterAnim: true, _tok: token, who: { name: seatName(victim), av: victim === mySeat ? meAv() : '' }, text: `${n}枚引いて1回休み`, tone: 'red', font: 'mo', ms: 1400 });
      }
    }
  }
  // 最後の 1 枚が記号の札(ワイルドなど)で上がれない時は、引く理由を出す
  if (cur.id === 'uno' && b.human && b.board.zones && b.board.zones[1]) {
    const hand = b.board.zones[1].cards, c = hand[0];
    const isAct = (id) => { const card = Math.floor(id / 10), k = card % 25; return card >= 100 || (k !== 0 && ((k + 1) >> 1) >= 10); };
    if (hand.length === 1 && c && isAct(c.id) && c.m == null && !(c.opts && c.opts.length) && !(a.human && a.board.zones && a.board.zones[1] && a.board.zones[1].cards.length === 1))
      cut({ afterAnim: true, _tok: token, text: '記号の札では上がれません', sub: '山札から引いてください', tone: 'red', font: 'mo', ms: 2200 });
  }
  if (cur.id === 'uno' && b.board.tbl && a.board.tbl) {
    const ta = a.board.tbl, tb = b.board.tbl;
    // だれかが Oh, No! と言った
    if (tb.decl >= 0 && tb.decl !== ta.decl) cut({ afterAnim: true, _tok: token, who: { name: seatName(tb.decl), av: tb.decl === mySeat ? meAv() : '' }, text: 'Oh, No!', tone: 'red', font: 'mo', ms: 1300 });
    // 言い忘れ(通信対戦でも、札の情報から出す)
    if (tb.forgot >= 0 && (tb.forgot !== ta.forgot || b.moves !== a.moves)) cut({ afterAnim: true, _tok: token, who: { name: seatName(tb.forgot), av: tb.forgot === mySeat ? meAv() : '' }, text: 'Oh, No! って言ってない', sub: 'ペナルティ', tone: 'red', font: 'mo', ms: 3000 });
  }
}
const FONT_OF = (id) => (['shogi', 'gogo', 'go', 'gomoku', 'hanafuda'].includes(id) ? 'wa' : id === 'mahjong' ? 'china' : ['uno', 'sevens', 'memory', 'speed', 'daifugo', 'solitaire'].includes(id) ? 'mo' : 'yo');
let cutBusy = 0; const cutQ = [];
function cut(c) {
  if (c._tok == null) c._tok = token; // 出す前に別の対局に移ったら出さない
  if (LD.on) { LD.after(() => setTimeout(() => cut(c), 420)); return; } // 読み込み画面の裏では出さない(「対局開始」の次に出す)
  if (c.onShow && !c._soundGuarded) { c.onShow = transientAudio.guard(c.onShow); c._soundGuarded = true; }
  // 出さない時は、待ちの列からも外す(QA FX-01: 待っている間にカットインを切ると列に残り、結果の欄がずっと出なかった)
  const drop = () => { const i = cutQ.indexOf(c); if (i >= 0) cutQ.splice(i, 1); };
  if (!S.set.cutin || S.set.reduce) { drop(); if (c.onEnd) c.onEnd(); return; }
  const o = $('#cutlayer'); if (!o) { drop(); return; }
  if (c._tok != null && c._tok !== token) { drop(); if (c.onEnd) c.onEnd(); return; }
  // late: 盤を描く前に決まる物(王手など)。駒の動きが始まるのを待ってから、その終わりを待つ
  if (c.late) { c.late = false; cutQ.push(c); setTimeout(() => { if (cutQ.includes(c)) cut(c); }, 40); return; }
  // 前のカットインや、駒・札の動きが終わってから出す
  const wait = Math.max(cutBusy - performance.now(), c.afterAnim ? animUntil - performance.now() + 60 : 0);
  if (wait > 0 || (cutQ.length && cutQ[0] !== c)) { if (!cutQ.includes(c)) cutQ.push(c); setTimeout(() => { if (cutQ.includes(c)) cut(c); }, Math.max(40, Math.min(wait, 120))); return; }
  { const i = cutQ.indexOf(c); if (i >= 0) cutQ.splice(i, 1); }
  if (c._tok != null && c._tok !== token) { if (c.onEnd) c.onEnd(); return; }
  cutBusy = performance.now() + c.ms * SPEED() + 300;
  if (c.onShow) try { c.onShow(); } catch (e) {}
  // 「○○の番です」(soft)は出ている間も打てるので、盤を止めない(QA PC-C4-01 の追試: 帯が出ている約 1 秒、盤が押せなかった)
  if (!c.soft) { document.documentElement.classList.add('cutting'); clearTimeout(cut._t); cut._t = setTimeout(() => document.documentElement.classList.remove('cutting'), c.ms * SPEED() + 200); }
  const font = c.font || (cur ? FONT_OF(cur.id) : 'mo');
  const len = [...c.text].reduce((n, ch) => n + (ch.charCodeAt(0) < 128 ? 0.58 : 1), 0);
  const who = c.who;
  o.innerHTML = `<button class="cutin ${c.tone} f-${font} ${who && c.sub ? 'tall' : ''} ${c.soft ? 'soft' : ''}" aria-label="閉じる" tabindex="-1"><span class="veil"></span><span class="band"></span><span class="txt">${who ? `<span class="who">${who.av || ''}${esc(who.name)}</span>` : ''}<span class="mainl" style="font-size:min(${who || c.sub ? 12 : 17}cqh,${(82 / len).toFixed(1)}cqw)">${esc(c.text)}</span>${c.sub ? `<small>${esc(c.sub)}</small>` : ''}</span></button>`;
  const el = o.firstChild; let done = false;
  const end = () => { if (done) return; done = true; clearTimeout(cut._t); document.documentElement.classList.remove('cutting'); el.classList.add('out'); setTimeout(() => el.remove(), 280); if (c.onEnd) try { c.onEnd(); } catch (e) {} };
  const timer = setTimeout(end, c.ms * SPEED());
  // 押したら閉じる(「閉じる」のボタンなのに閉じなかった QA5)。後ろの盤へは渡さない
  el.addEventListener('click', (e) => { e.stopPropagation(); if (done) return; clearTimeout(timer); cutBusy = Math.min(cutBusy, performance.now() + 300); clearTimeout(cut._t); document.documentElement.classList.remove('cutting'); end(); });
  if (c.soft) cut._soft = end;
}

// CPU のカーソル(打つ場所へ動かしてから打つ)
const cursorOn = () => S.set.cursor !== '表示しない' && !S.set.reduce && !isMob() && !isTouchDevice();
// 「あなたの番です」: 3 人以上の対局・手番ごとに交代・通信対戦で出す
// 「あなたの番です」の音: 自分の番になった時だけ鳴らし、他の人の手番開始時は鳴らさない
function sfxYourTurn() {
  if (!S.set.sound) return;
  const ax = uiCtx(); if (!ax) return;
  const v = Math.max(0, Math.min(1, (S.set.master / 100) * (S.set.sfxVol / 100)));
  [[784, 0], [1175, 0.13], [1568, 0.26]].forEach(([f, d]) => {
    const t = ax.currentTime + 0.02 + d, o = transientAudio.track(ax.createOscillator()), g = ax.createGain();
    o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.55 * v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    o.connect(g); g.connect(ax.destination); o.start(t); o.stop(t + 0.35);
  });
}
function turnCut(a, b) {
  if (!b || b.outcome || concurrent || !b.human || b.toMove < 0) return;
  if (b.board && b.board.kind === 'battleship' && b.board.phase === 'place') return;   // 配置は 2 人同時なので「番」のカットインを出さない
  if (online && isSeatAutoCpu(b.toMove)) return;
  // 同じ人の番が続いて見える時も、通信対戦で間に相手の手が入っていれば(手数が 2 以上進んだ)出す
  if (a && a.toMove === b.toMove && !(online && b.moves - a.moves >= 2)) return;
  const multi = online || mode === 'pass' || b.seats.length >= 3;
  if (!multi) return;
  const isSelfTurn = online
    ? (b.mine >= 0 && b.toMove === b.mine && !b.remote && !isSeatAutoCpu(b.toMove))
    : (mode === 'pass' ? b.toMove === 0 : (!!b.human && b.toMove === mySeat));
  if (!S.set.cutin || S.set.reduce) {
    if (isSelfTurn) transientAudio.later(() => { if (view && view.toMove === b.toMove && view.human && !view.outcome) sfxYourTurn(); }, a ? 800 : 1450);
    return;
  }
  // 手番ごとに交代で、交代の画面が出るゲームは、その画面が「○○に交代」を出すので帯は出さない(毎手、盤の真ん中に出ていた)
  if (mode === 'pass' && PASS_GATE.has(cur.id)) { if (isSelfTurn) transientAudio.later(() => { if (view && view.toMove === b.toMove && view.human && !view.outcome) sfxYourTurn(); }, a ? 800 : 1450); return; }
  const text = mode === 'pass' ? `${b.seats[b.toMove].name} の番です` : 'あなたの番です';
  turnPending = performance.now() + 6000;
  // 局の結果の窓が出る時は、窓を閉じてから出す。「次の局へ」を押すだけの番(麻雀・花札・テキサスポーカー)では出さない
  const bd = b.board || {}, nextOnly = (bd.kind === 'mahjong' && bd.phase === 2) || !!(bd.tbl && ((bd.tbl.g === 'holdem' && bd.tbl.street >= 4) || (bd.tbl.g === 'hana' && bd.tbl.phase === 3)));
  const later = () => {
    if (!nextOnly && view && view.moves === b.moves && !view.outcome && S.screen === 'play' && (boardResult || document.getElementById('sheetwrap'))) { turnPending = performance.now() + 6000; return void transientAudio.later(later, 150); }
    if (!nextOnly && view && view.toMove === b.toMove && view.moves === b.moves && view.human && !view.outcome) {
      cut({ text, tone: 'gold', ms: 900, soft: true, afterAnim: true, _tok: token, onShow: isSelfTurn ? sfxYourTurn : undefined, onEnd: () => { turnPending = 0; } });
    } else turnPending = 0;
  };
  transientAudio.later(later, a ? 800 : 1450);
}
// カードを切る音のあとに、札を配る(卓の真ん中から順に)
function dealIntro() {
  const wrap = $('#boardwrap'); if (!wrap || S.set.reduce) return;
  if (window.DESK && DESK.CLOTH[cur.id] && wrap.querySelector('.pc,.pcard')) return void DESK.deal(wrap, api(), cur.id, (n, v) => sfx.play(n, { volume: v }));
  const list = [...wrap.querySelectorAll('.pc, .pcard, .cd, .mjt')].filter((e) => !e.closest('.pinfo') && !e.matches('.slot, .empty'));
  if (!list.length) return;
  const r0 = wrap.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height * 0.42;
  // 神経衰弱は札が多いので、配る間を少し空け、音は横 1 列で 1 回・小さめに
  const mem = cur.id === 'memory', start = 950, step = mem ? 22.5 : Math.max(18, Math.min(55, 1600 / list.length));
  let rowTop = null;
  list.forEach((e, i) => {
    const r = e.getBoundingClientRect();
    const scene = e.closest('.twelve-scene, .mp-scene');
    const scale = scene ? scene.getBoundingClientRect().width / (parseFloat(getComputedStyle(scene).width) || 900) : 1;
    const dx = (cx - (r.left + r.width / 2)) / scale, dy = (cy - (r.top + r.height / 2)) / scale;
    e.animate([{ transform: `translate(${dx}px,${dy}px) rotate(${(i % 2 ? 1 : -1) * 25}deg) scale(.7)`, opacity: 0 }, { transform: `translate(${dx}px,${dy}px) scale(.7)`, opacity: 1, offset: 0.05 }, { transform: 'none', opacity: 1 }],
      { duration: 300, delay: start + i * step, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' });
    // 神経衰弱は横 1 列で 1 回だけ鳴らす
    const newRow = mem && (rowTop == null || Math.abs(r.top - rowTop) > r.height / 2); if (newRow) rowTop = r.top;
    const firstInPile = cur.id === 'solitaire' ? e.parentElement && e.parentElement.firstElementChild === e : mem ? newRow : i % 3 === 0;
    if (firstInPile) transientAudio.later(() => sfx.play('DEAL', { volume: mem ? 0.4 : 0.55 }), start + i * step);
  });
  animUntil = Math.max(animUntil, performance.now() + start + list.length * step + 300);
}
// CPU の手を、人と同じ操作に見せる(動かす駒をクリック → 行き先をクリック)。見せようのないゲームでは出さない
// 相手のカーソルを出さないゲーム。手札や秘密の選択が見える物・見せる意味が無い物(2026-11-30 ユーザー決定。スピードは出す。ババ抜き・ルーレットも出す)
// 結果の順位で、点(view.scores)が少ない方が上のゲーム
const LOW_SCORE_WINS = new Set(['hearts', 'take6', 'butanoshippo', 'blokus']);
const NO_CURSOR = new Set(['uno', 'daifugo', 'sevens', 'poker', 'holdem', 'blackjack', 'hanafuda', 'mahjong', 'solitaire', 'hitblow', 'liarsdice',
  'skull', 'vulture', 'take6', 'incangold', 'coyote', 'chinchiro', 'goita', 'hearts', 'ginrummy', 'rummikub', 'battleship']);
function aimSteps(mv) {
  const b = view && view.board; if (!b || NO_CURSOR.has(cur.id)) return [];
  const W = $('#boardwrap'), q = (sel) => (sel ? W?.querySelector(sel) || $(sel) : null), seat = view.toMove;
  const btn = (re) => [...document.querySelectorAll('#acts button, #boardwrap [data-roll]')].find((x) => re.test(x.textContent) || (x.dataset.roll != null && re.test('roll')));
  { const e = window.T3D && T3D.aim(b.kind, mv); if (e) return e; } // 立体の盤で、置き場所が多すぎてボタンを全部は置かないゲーム(ブロックス)
  if (window.TWELVE_HAS(b.kind)) return window.TWELVE_AIM(b,mv,seat,q,btn);
  switch (b.kind) {
    case 'shogi': { const N = b.w * b.w, f = (mv >> 1) >> 7, t = (mv >> 1) & 127; return [f >= N ? q(`.komadai.top [data-hand="${f - N}"]`) : q(`[data-i="${f}"]`), q(`[data-i="${t}"]`)]; }
    case 'c4': return [q(`.c4slot[data-col="${mv}"]`)];
    case 'reversi': case 'gomoku': case 'hex': return [q(`[data-i="${mv}"]`)];
    case 'go': return mv >= b.n * b.n ? [btn(mv === b.n * b.n ? /パス/ : /降参/)] : [q(`[data-i="${mv}"]`)];
    case 'mancala': return [q(`[data-pit="${mv}"]`)];
    case 'morris': return mv >= 1000 ? [q(`[data-i="${mv - 1000}"]`)] : mv >= 100 ? [q(`[data-i="${Math.floor((mv - 100) / 24)}"]`), q(`[data-i="${(mv - 100) % 24}"]`)] : [q(`[data-i="${mv}"]`)];
    case 'checkers': return (b.paths[mv] || []).map((i) => q(`[data-i="${i}"]`));
    case 'chess': return [q(`[data-i="${mv & 63}"]`), q(`[data-i="${(mv >> 6) & 63}"]`)];
    case 'dots': return [q(`[data-edge="${mv}"]`)];
    case 'hare': return [q(`[data-i="${Math.floor(mv / 11)}"]`), q(`[data-i="${mv % 11}"]`)];
    case 'chinese': return [q(`[data-i="${Math.floor(mv / 128)}"]`), q(`[data-i="${mv % 128}"]`)];
    case 'ludo': return mv === 0 ? [q('[data-roll]')] : [q(`[data-tok="${seat}-${mv - 1}"]`)];
    case 'backgammon': {
      if (mv === 0) return [q('[data-roll]')];
      if (mv < 1000) return [];
      const from = Math.floor((mv - 1000) / 10), die = (mv - 1000) % 10, white = seat === 0;
      const t = white ? (from === 24 ? 24 - die : from - die) : (from === 24 ? die - 1 : from + die);
      return [q(`[data-p="${from}"]`), t < 0 || t > 23 ? q('[data-off]') : q(`[data-p="${t}"]`)];
    }
    case 'yacht': if (mv >= 100) { const c = q(`[data-ycell="${seat}-${mv - 100}"]`); return [c, c]; }
      { const held = new Set([...W.querySelectorAll('.yd.held')].map((e) => +e.dataset.die)); return [...[0, 1, 2, 3, 4].filter((i) => b.rollsLeft < 3 && !!((mv >> i) & 1) !== held.has(i)).map((i) => q(`[data-die="${i}"]`)), q('[data-roll]')]; }
    case 'cards': return b.tbl && b.tbl.g === 'memory' ? [q(`[data-pos="${mv}"]`)] : [];
    case 'roulette': {
      if (mv < 1000) return [q(`[data-roulette-spot="${mv % 200}"]`)];
      if (mv < 2000) return [q(`[data-roulette-spot="${mv - 1000}"]`)];
      return [q(`[data-roulette-action="${mv}"]`)];
    }
    case 'life': return [q(mv === 0 ? '[data-spin]' : mv === 3 ? '[data-repay]' : `[data-lm="${mv}"]`)].filter(Boolean);
    default: return [];
  }
}
async function runCursor(mv, my) {
  if (!view) return;
  if (view.board?.kind === 'roulette') {
    const beat = ROULETTE_CPU_BEAT[cpuPaceChoice()] || 500;
    const [target] = aimSteps(mv);
    const chip = mv < 1000 ? $(`[data-roulette-chip="${Math.floor(mv/200)}"]`) : null;
    const show = S.set.cursor !== '表示しない' && target;
    if (show) {
      target.classList.add('rq-cpu-target');
      chip?.classList.add('rq-cpu-denom');
      const area = target.closest('.k-roulette');
      if (area) {
        const a = area.getBoundingClientRect(), t = target.getBoundingClientRect();
        if (t.top < a.top || t.bottom > a.bottom) area.scrollTop += (t.top+t.bottom-a.top-a.bottom)/2;
      }
    }
    try {
      if (show && cursorOn()) await moveCpuCursor(seatName(view.toMove),[target],()=>my===token,beat/630,chip);
      else await new Promise(resolve=>setTimeout(resolve,beat));
    } finally {
      target?.classList.remove('rq-cpu-target');
      chip?.classList.remove('rq-cpu-denom');
    }
    return;
  }
  if (!cursorOn()) return;
  const choice = cpuPaceChoice();
  const f = usesExtraCpuPace(cur.id)
    ? ({短い:.75,ふつう:1,長い:1.25}[choice] || 1)
    : (PACE[choice] || 450) / 450 * Math.max(0.4, SPEED());
  await moveCpuCursor(seatName(view.toMove),aimSteps(mv),()=>my===token,f);
}
async function moveCpuCursor(name, targets, current, f = 1, origin = null) {
  if (!cursorOn() || !current()) return;
  const steps = targets.filter(Boolean).filter((e, i, l) => i === 0 || e !== l[i - 1]); if (!steps.length) return;
  const stage = $('.stage'); if (!stage) return;
  const r0 = stage.getBoundingClientRect();
  let c = $('#cpuCur');
  const zoom = r0.width / stage.offsetWidth || 1;
  const pcol = (S.screen === 'play' && view && pieceCursorColor(view.toMove)) || '#C8463C';
  if (!c) {
    stage.insertAdjacentHTML('beforeend', rcurHtml('cpuCur', name, pcol, true));
    c = $('#cpuCur');
    const start = origin?.getBoundingClientRect();
    const x = start ? start.left + start.width/2 - r0.left : r0.width/2;
    const y = start ? start.top + start.height/2 - r0.top : r0.height+20;
    c.style.transform = `translate(${x/zoom}px,${y/zoom}px)`;
    c.getBoundingClientRect();
  }
  c.style.setProperty('--cc', pcol); c.querySelector('svg path')?.setAttribute('fill', pcol); c.classList.toggle('light', cursorColorIsLight(pcol));
  c.style.transitionDuration = Math.round(420 * f) + 'ms';
  // 設定・確認を開いている間(シングルプレイ)は、カーソルの動きも止まる(アニメーションは modal-pause.js が止める)
  const wait = async (ms) => { await new Promise((r) => setTimeout(r, ms)); while (modalPause() && current()) await new Promise((r) => setTimeout(r, 100)); };
  for (let k = 0; k < steps.length; k++) {
    const el = steps[k]; if (!el.isConnected) continue;
    const r = el.getBoundingClientRect();
    const quick = el.matches('.yd') ? 0.4 : 1; c.style.transitionDuration = Math.round(420 * f * quick) + 'ms';
    c.style.transform = `translate(${(r.left - r0.left + r.width * 0.5)/zoom}px,${(r.top - r0.top + r.height * 0.5)/zoom}px)`;
    await wait(470 * f * quick); if (!current() || !c.isConnected) return;
    c.classList.remove('click'); void c.offsetWidth; c.classList.add('click');
    sfxClick();
    // 動かす駒を選んだ印
    if (el.matches('.yd')) el.classList.toggle('held');
    // クアルトは、置き場の駒をつかむ時の赤い枠を出さない(2026-12-05 ユーザーの指示: 不要)
    else if (k < steps.length - 1 && steps[k + 1] !== el && cur?.id !== 'quarto') { const ring = document.createElement('div'); ring.className = 'aimring'; Object.assign(ring.style, { left: r.left - r0.left + 'px', top: r.top - r0.top + 'px', width: r.width + 'px', height: r.height + 'px' }); stage.appendChild(ring); }
    await wait((k === steps.length - 1 ? 160 : el.matches('.yd') ? 90 : 230) * f); if (!current() || !c.isConnected) return;
  }
}
function sfxClick() { if (!S.set.sound || !S.set.hover || !AX || !transientAudio.allowed() || !(S.set.master > 0 && S.set.sfxVol > 0)) return; try { const t = AX.currentTime, o = transientAudio.track(AX.createOscillator()), g = AX.createGain(); o.type = 'square'; o.frequency.setValueAtTime(2200, t); o.frequency.exponentialRampToValueAtTime(1400, t + 0.012); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.035 * S.set.master / 100 * S.set.sfxVol / 100 + 0.0002, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.03); o.connect(g); g.connect(AX.destination); o.start(t); o.stop(t + 0.04); } catch (e) {} }
const hideCursor = () => { const c = $('#cpuCur'); if (c) c.remove(); document.querySelectorAll('.aimring').forEach((e) => e.remove()); };
const SAFE_RCUR_COLOR_RE = /^(?:#[0-9A-Fa-f]{3,8}|(?:rgb|rgba|hsl|hsla)\([0-9.,%\s/]+\)|var\(--[A-Za-z0-9_-]+\)|[A-Za-z]+)$/;
const rcurHtml = (id, name, color, turn) => {
  const col = SAFE_RCUR_COLOR_RE.test(String(color || '')) ? color : '#3F78C4';
  const nm = String(name || 'プレイヤー');
  return `<div class="rcur ${turn ? 'turn' : ''}" id="${esc(id)}" style="--cc:${col}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3l15 8.500-6.500 1.800L9.500 20z" fill="${col}" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg><span class="tag"><i>${esc([...nm][0] || '?')}</i>${esc(nm)}</span></div>`;
};

// ---------------------------------------------------------------- 成績
function records() {
  const stats = store.get('stats', {});
  const games = ORDER.map(id => ({g:gInfo(id), vs:stats['vs_'+id] || [0,0,0], solo:stats['solo_'+id] || [0]})).filter(row=>row.g);
  const played = row => row.vs.reduce((a,b)=>a+b,0) + row.solo[0] > 0;
  const rows = list => list.map(({g,vs,solo})=>{
    const total=vs[0]+vs[1]+vs[2], count=total+solo[0];
    return `<tr data-record-game="${g.id}"><th scope="row"><div class="record-game"><span class="record-art" aria-hidden="true">${artOf(g.id)}</span><span>${esc(g.name)}${solo[0]?`<small>ひとりで ${solo[0]}回</small>`:''}</span></div></th>${count?`<td class="num">${vs[0]}</td><td class="num">${vs[1]}</td><td class="num">${vs[2]}</td><td class="num">${total?Math.round(vs[0]/total*100)+'%':'—'}</td>`:'<td colspan="4" class="unplayed-label">未プレイ</td>'}</tr>`;
  }).join('');
  const done=games.filter(played),fresh=games.filter(row=>!played(row));
  return `<div class="screen">${rail('records')}<div class="main"><h2 class="pagehead">成績</h2><p class="rec-note">手番ごとに交代して遊んだ対局は数えません。</p><div class="panel tablescroll record-list"><table class="rec"><thead><tr><th>ゲーム</th><th>勝ち</th><th>負け</th><th>引き分け</th><th>勝率</th></tr></thead>${done.length?`<tbody>${rows(done)}</tbody>`:''}${fresh.length?`<tbody class="unplayed-games"><tr class="record-group"><th colspan="5" scope="colgroup">未プレイ (${fresh.length})</th></tr>${rows(fresh)}</tbody>`:''}</table></div></div></div>`;
}

// ---------------------------------------------------------------- 設定
const SCAT = [['game', '対局'], ['view', '表示'], ['sound', 'サウンド'], ['ctrl', '操作'], ['prof', 'プロフィール'], ['data', 'データ'], ['about', 'アプリについて']];
// 消音のキーは BGM だけを消す(下の BGM の欄の消音ボタンと同じ。QA PC-AUDIO-03: 「消音」なのに効果音は消えなかった)
const KEYNAME = { back: '戻る', full: '全画面', undo: '待った', chat: 'チャットを送る', bgm: 'BGM 再生/一時停止', mute: 'BGM の消音' };
const SDEF = {
  game: [['置ける場所の表示', 'sw', 'hints'], ['取れる駒の表示', 'sw', 'caps'], ['仮置きする', 'sw', 'pre'], ['CPUの強さ', 'seg', 'cpuLv', LV], ['CPUの手番の長さ', 'seg', 'cpuLen', ['短い', 'ふつう', '長い']], ['相手のカーソル', 'seg', 'cursor', ['表示しない', '手番のみ', '全員']], ['カットイン', 'sw', 'cutin'], ['アニメーションの速度', 'seg', 'speed', ['ゆっくり', 'ふつう', '速い']]],
  view: [['テーマ', 'theme'], ['画面', 'seg', 'win', ['ウィンドウ', '全画面']], ['ウィンドウの大きさ', 'sel', 'res', ['1280×720', '1366×768', '1600×900', '1920×1080', '2560×1440']], ['文字と部品の大きさ', 'seg', 'scale', ['100%', '125%', '150%']], ['盤の質感', 'seg', 'look', ['軽量', '標準']], ['アニメーションの省略', 'sw', 'reduce'], ['チャットの通知', 'sw', 'notify']],
  sound: [['全体の音量', 'rng', 'master'], ['効果音', 'sw', 'sound'], ['効果音の音量', 'rng', 'sfxVol'], ['カーソル音', 'sw', 'hover'], ['チャットの通知音', 'sw', 'chatSnd'], ['BGM', 'sw', 'bgm'], ['BGMの音量', 'vol'], ['無効のBGM', 'btn', '選ぶ', 'data-modal="bgmoff"'], ['バックグラウンドでも音を鳴らす', 'sw', 'bgSound']],
  ctrl: Object.keys(KEYNAME).map((k) => [KEYNAME[k], 'key', k]).concat([['駒の動かし方', 'seg', 'drag', ['クリック', 'ドラッグ', '両方']], ['キーコンフィグ（ゲームパッド）', 'padcfg']]),
  prof: [['表示名', 'name'], ['アイコン', 'icon']],
  data: [['途中の対局', 'btn', 'すべて消す', 'data-clear="saved"'], ['成績', 'btn', '消す', 'data-clear="stats"'], ['保存の場所', 'btn', 'フォルダを開く', 'data-openfolder'], ['設定', 'btn', '初期設定に戻す', 'data-clear="set"']],
  about: [['版', 'txt', APP_VERSION], ['ライセンス', 'btn', '開く', 'data-modal="license"']],
};
const appWindow = () => !!window.__TAURI__ || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches;
function setRow([l, t, k, x]) {
  const th = { auto: '端末に合わせる', light: 'ライト', dark: 'ダーク' }; let c = '';
  if (t === 'sw') c = sw(k, S.set[k]);
  else if (t === 'seg') c = seg(k, x, S.set[k]);
  // ウィンドウの大きさは、ブラウザのタブでは変えられないので、選べるようにしない(QA PC-VIEW-03: 変わらないのに選んだ大きさが残った)
  else if (t === 'sel' && k === 'res' && !appWindow()) c = `<span class="ctl"><button class="ddbtn" disabled aria-label="${l}"><span>${innerWidth}×${innerHeight}</span></button></span>`;
  else if (t === 'sel') { const op = ddOpen === k, v = String(S.set[k]);
    c = `<span class="ctl dd${op ? ' open' : ''}"><button class="ddbtn" data-dd="${k}" aria-haspopup="listbox" aria-expanded="${op}" aria-label="${l}"><span>${esc(v)}</span><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button>${op ? `<div class="ddlist" role="listbox">${x.map((o) => `<button class="ddopt${o === v ? ' on' : ''}" role="option" aria-selected="${o === v}" data-ddk="${k}" data-ddv="${o}">${o}${o === v ? '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : ''}</button>`).join('')}</div>` : ''}</span>`; }
  else if (t === 'theme') c = seg('theme', Object.entries(th), S.theme);
  else if (t === 'rng') c = `<span class="ctl"><input type="range" data-rng="${k}" min="0" max="100" value="${S.set[k]}" style="flex:1" aria-label="${l}"></span>`;
  else if (t === 'vol') c = `<span class="ctl"><input type="range" id="volIn" min="0" max="100" value="${Math.round(S.vol * 100)}" style="flex:1" ${S.set.bgm ? '' : 'disabled'} aria-label="${l}"></span>`;
  else if (t === 'btn') c = `<span class="ctl"><button class="btn" style="height:38px;flex:1" ${x || ''} ${k === 'フォルダを開く' && !window.__TAURI__ ? 'disabled' : ''}>${k}</button></span>`;
  else if (t === 'key') c = `<span class="ctl"><kbd>${esc(keyLabel(S.keys[k]))}</kbd><button class="btn" style="height:38px;margin-left:auto" data-rekey="${k}">${S.rekey === k ? 'キーを押す…' : '変える'}</button></span>`;
  else if (t === 'padcfg') c = `<span class="ctl"><button class="btn" style="height:38px;flex:1" data-padcfg>開く</button></span>`;
  else if (t === 'img') c = `<span class="ctl"><img src="${k}" alt="" width="72" height="72" style="margin:6px auto"></span>`;
  else if (t === 'txt') c = `<span class="ctl"><b class="num" style="flex:1;text-align:center">${k}</b></span>`;
  else if (t === 'name') c = `<span class="field"><input id="nameIn" value="${esc(S.set.name)}" maxlength="12" placeholder="あなた" aria-label="表示名"></span>`;
  else if (t === 'icon') c = `<span class="ctl">${meAv()}<button class="btn" style="height:38px;flex:1" data-modal="avatar">選ぶ</button></span>`;
  // 仮置きを使うゲームは一部だけ(QA PC-PRE-01: オンにしても、ほかのゲームは 1 回で打たれた)
  const preSub = () => `<small class="sub">${['connect4', 'uno', 'hanafuda'].map((id) => { const g = gInfo(id); return g ? g.name : ''; }).filter(Boolean).join('・')}で使います</small>`;
  const sub = k === 'pre' && t === 'sw' ? preSub() : l === 'ウィンドウの大きさ' && !appWindow() ? '<small class="sub">アプリとしてインストールした時に変えられます</small>' : l === '保存の場所' ? `<small class="sub path">${esc(S.dataPath || (window.__TAURI__ ? '' : 'このブラウザの中(localStorage)'))}</small>` : '';
  return `<div class="row"><span>${l}${sub}</span>${c}</div>`;
}
if (window.__TAURI__) window.__TAURI__.core.invoke('data_folder_path').then((p) => { S.dataPath = p; if (S.screen === 'settings') render(); }).catch(() => {});
const keyLabel = (k) => String(k).replace('Escape', 'Esc');
function playSettingsPanel() {
  return `<h3>${SCAT.find(([key]) => key === S.scat)[1]}</h3>${SDEF[S.scat].map(setRow).join('')}`;
}
function switchPlaySettingsTab(tab) {
  if (S.scat === tab) return;
  S.scat = tab;
  S.rekey = null;
  ddClose();
  const settings = $('#playsettings');
  for (const button of settings.querySelectorAll('[data-scat]')) {
    if (button.dataset.scat === tab) button.setAttribute('aria-current', 'true');
    else button.removeAttribute('aria-current');
  }
  const panel = settings.querySelector('.setpanel');
  panel.innerHTML = playSettingsPanel();
  panel.scrollTop = 0;
}
function openPlaySettings() {
  if (!['play','slidePlay','bunyoPlay','pakurisPlay','minePlay','wolfPlay','extraPlay'].includes(S.screen)) return;
  openSheet(`<div id="playsettings"><div class="mhd"><h3>設定</h3><button class="btn" data-playsettingsclose aria-label="設定を閉じる">閉じる</button></div><div class="setwrap"><div class="setcats">${SCAT.map(([k,n])=>`<button data-scat="${k}" ${S.scat===k?'aria-current="true"':''}>${n}</button>`).join('')}</div><div class="panel setpanel">${playSettingsPanel()}</div></div></div>`);
  $('#sheet').classList.add('play-settings-dialog');
  $('#sheet').setAttribute('aria-label','設定');
  setTimeout(() => { const c = $('[data-playsettingsclose]'); if (c && !S.modal && !c.closest('.mbox').contains(document.activeElement)) c.focus({ preventScroll: true }); }, 0);
}
function settings() {
  return `<div class="screen">${rail('settings')}<div class="main"><div class="pagehead2"><button class="btn" data-go="menu" aria-label="戻る">${ic('back')}</button><h2 class="pagehead">設定</h2></div><div class="setwrap">
   <div class="setcats">${SCAT.map(([k, n]) => `<button data-scat="${k}" ${S.scat === k ? 'aria-current="true"' : ''}>${n}</button>`).join('')}</div>
   <div class="panel setpanel"><h3>${SCAT.find((c) => c[0] === S.scat)[1]}</h3>${SDEF[S.scat].map(setRow).join('')}</div>
  </div></div></div>`;
}
function bgmOffModal() {
  return `<div class="modal"><button class="mback" data-mback aria-label="閉じる"></button><div class="mbox" role="dialog" aria-label="無効のBGM"><div class="mhd"><h3>無効のBGM</h3><button class="btn gold" data-mclose style="height:38px;width:110px">完了</button></div>
  <div class="mbody">${['mn', 'wa', 'yo', 'ch', 'kai'].map((g) => `<h4>${GEN[g]}</h4><div class="offl">${Object.keys(TR).filter((k) => TR[k].g === g).map((k) => `<div class="offr ${S.off.includes(k) ? 'x' : ''}"><button class="pv ${PV === k ? 'on' : ''}" data-pv="${k}" title="試聴" aria-label="試聴">${ic(PV === k ? 'pause' : 'play')}</button><span>${TR[k].name}</span>${sw('off:' + k, !S.off.includes(k))}</div>`).join('')}</div>`).join('')}</div></div></div>`;
}
function licenseModal() {
  return `<div class="modal"><button class="mback" data-mback aria-label="閉じる"></button><div class="mbox" role="dialog" aria-label="ライセンス"><div class="mhd"><h3>ライセンス</h3><button class="btn gold" data-mclose style="height:38px;width:110px">完了</button></div><div class="mbody lic" id="licbody">読み込んでいます…</div></div></div>`;
}
async function fillLicenses() {
  const b = $('#licbody'); if (!b) return;
  try { const t = await (await fetch('licenses.html')).text(); b.innerHTML = t; } catch (e) { b.textContent = 'ライセンスを読み込めませんでした'; }
}
function rulesModal() {
  if (MOBUI.sheetOn()) return MOBUI.drawer(gInfo(S.rulesId).name + 'のルール', 'rulesbody');
  return `<div class="modal"><button class="mback" data-mback aria-label="閉じる"></button><div class="mbox wide" role="dialog" aria-label="ルール"><div class="mhd"><h3>${esc(gInfo(S.rulesId).name)}のルール</h3><button class="btn gold" data-mclose style="height:38px;width:110px">完了</button></div><div class="mbody rules" id="rulesbody">読み込んでいます…</div></div></div>`;
}
async function fillRules() {
  window.RULE_DEMO_HOST?.destroy?.();
  const b = $('#rulesbody'); if (!b) return;
  const id = S.rulesId;
  // 1 つのゲームに 2 種類の説明がある物(ソリティア=クロンダイク/スパイダー、マインスイーパー=ふつう/対戦)は、上の切り替えで選ぶ
  const tabs = RULE_VARIANTS[id];
  // 最初は、今の遊び方の説明(対局中はその対局、始める前は選んでいる種類)。上で切り替えた物は、この窓を開いている間だけ(QA PC-RULE-01)
  const ctxVar = id === 'solitaire'
    ? ((S.screen === 'play' && cur?.id === 'solitaire' ? view?.board?.variant : S.screen === 'setup' && S.setup.id === 'solitaire' ? cfg('solitaire').opts.variant : null) === 'spider' ? 'spider' : 'solitaire')
    : id === 'mine' ? ((S.screen === 'extraPlay' && S.sel === 'mineVersus') || (S.screen === 'mineSetup' && store.get('minePlayType', 'coop') === 'versus') || (S.screen === 'menu' && S.sel === 'mineVersus') ? 'mineVersus' : 'mine') : null;
  const vkey = tabs ? ((S.ruleVar || {})[id] || ctxVar || tabs[0][0]) : id;
  if (!window.RULE_STEPS) { await loadRuleSteps(); if (!b.isConnected || S.rulesId !== id) return; }
  const vs = window.RULE_STEPS && window.RULE_STEPS[vkey];
  if (vs) return fillRuleSteps(b, vs, tabs && `<div class="seg rs-tabs">${tabs.map(([k, n]) => `<button type="button" data-rvar="${k}" aria-pressed="${k === vkey}">${n}</button>`).join('')}</div>`, id, vkey);
  const secs = EXTRA_GAME_RULES[id] || JSON.parse(await callW('rulesJson', id));
  b.innerHTML = secs.length ? RULES.html(id, secs) : '<p>ルールの説明はまだありません</p>';
  RULES.start(b);
}
// 動画つきのルール(上段: 左にステップ・右に動画またはライブ描画。終わったら次のステップへ。下に 補足 → ローカルルール → コツ)。文面は js/rules-steps.js
const RULE_VARIANTS = { solitaire: [['solitaire', 'クロンダイク'], ['spider', 'スパイダー']], mine: [['mine', 'ふつう'], ['mineVersus', '対戦']] };
function fillRuleSteps(b, vs, tabsHtml = '', gid = '', vkey = '') {
  const reduce = document.documentElement.classList.contains('reduce');
  const demoKey = vkey || gid;
  const useLive = !window.__DEMO__ && RULE_DEMO_GAMES.has(demoKey) && !/[?&]novideo-demo\b/.test(location.search);
  b.innerHTML = `${tabsHtml}<div class="rs-top"><div class="rs-steps">${vs.steps.map((s, i) => `<button type="button" class="rs-step" data-rstep="${i}" aria-pressed="${i === 0}"><b>${esc(s.t)}</b><span>${esc(MOBUI.say(gid, s.d))}</span></button>`).join('')}</div>
    <div class="rs-stage">${useLive ? '' : '<video class="rs-vid" muted playsinline controls preload="auto"></video>'}</div></div>
    ${vs.secs.map((c) => `<section class="rs-sec${c.h === 'コツ' ? ' tip' : ''}"><h4>${esc(c.h)}</h4><div class="rs-body">${MOBUI.say(gid, c.html)}</div></section>`).join('')}`;
  const btns = [...b.querySelectorAll('[data-rstep]')];
  b.querySelectorAll('[data-rvar]').forEach((x) => { x.onclick = () => { (S.ruleVar = S.ruleVar || {})[gid] = x.dataset.rvar; fillRules(); }; });
  const mountVideo = () => {
    if (!b.isConnected) return;
    const stage = b.querySelector('.rs-stage'); if (!stage) return;
    stage.classList.remove('rs-extcap');
    if (!stage.querySelector('.rs-vid')) stage.innerHTML = '<video class="rs-vid" muted playsinline controls preload="auto"></video>';
    const v = stage.querySelector('.rs-vid');
    const play = (i, auto = true) => {
      btns.forEach((x, k) => x.setAttribute('aria-pressed', String(k === i)));
      v.dataset.i = i; v.src = 'assets/rule-steps/' + vs.steps[i].src;
      b.querySelector('.rs-top').classList.remove('rs-novid'); // 前の動画が読めなかった後も、次の動画は試す(QA PC-VIDEO-01)
      if (auto && !reduce) { const p = v.play(); if (p && p.catch) p.catch(() => {}); }
    };
    btns.forEach((x, i) => { x.onclick = () => play(i); });
    v.addEventListener('ended', () => { const n = +v.dataset.i + 1; if (n < vs.steps.length) play(n); });
    // 動画を読み込めない時(オフラインなど)は、動画の欄を消して、ステップの文だけの説明にする
    v.addEventListener('error', () => { b.querySelector('.rs-top').classList.add('rs-novid'); });
    v.addEventListener('loadeddata', () => { b.querySelector('.rs-top').classList.remove('rs-novid'); });
    play(0);
  };
  if (useLive) {
    loadRuleDemoHost().then((ok) => {
      if (!b.isConnected || S.modal !== 'rules' || S.rulesId !== gid) return;
      const stage = b.querySelector('.rs-stage');
      if (ok && window.RULE_DEMO_HOST && stage) {
        window.RULE_DEMO_HOST.mount(stage, { gameId: demoKey, steps: vs.steps, btns, reduce, onFallback: mountVideo });
      } else {
        mountVideo();
      }
    });
    return;
  }
  mountVideo();
}
function listModal() {
  if (MOBUI.on()) return MOBUI.drawer(/shogi|gogo|chess/.test(cur.id) ? '駒の一覧' : '役の一覧', 'listbody');
  return `<div class="modal"><button class="mback" data-mback aria-label="閉じる"></button><div class="mbox" role="dialog"><div class="mhd"><h3>${/shogi|gogo|chess/.test(cur.id) ? '駒の一覧' : '役の一覧'}</h3><button class="btn gold" data-mclose style="height:38px;width:110px">完了</button></div><div class="mbody rules" id="listbody">読み込んでいます…</div></div></div>`;
}
async function fillList() {
  const b = $('#listbody'); if (!b) return;
  const ml = MOBUI.on() && MOBUI.list(cur.id); if (ml) { b.innerHTML = ml; return; }
  const secs = JSON.parse(await callW('rulesJson', cur.id));
  b.innerHTML = RULES.list(cur.id, secs); RULES.start(b);
}

// ---------------------------------------------------------------- 画面を描く
let lastScreen = null, lastScreenFocus = null;
// カットインなどの書体を先に読む。画面が出てから、1 つずつ(前は開いた瞬間に全部を読み、最初の表示と取り合っていた)
const warmFonts = async () => { for (const f of ['Yuji Boku', 'Zen Maru Gothic', 'Kaisei Tokumin', 'Dela Gothic One', 'Zen Antique', 'Cinzel', 'Shippori Mincho B1']) try { await document.fonts.load(`900 40px "${f}"`, 'あ王手A'); } catch (e) {} };
let lastModal = null, mpKey = '';
// 自作のプルダウン(角の丸い選択肢)。開いている項目の名前
let ddOpen = null;
function ddClose(focusBtn) { const k = ddOpen; if (!k) return; ddOpen = null; const w = $(`.dd.open`); if (w) { w.classList.remove('open'); const l = w.querySelector('.ddlist'); if (l) l.remove(); const b = w.querySelector('.ddbtn'); b.setAttribute('aria-expanded', 'false'); if (focusBtn) b.focus({ preventScroll: true }); } }
function render() {
  window.RULE_DEMO_HOST?.destroy?.();
  if (lastScreen && lastScreen !== S.screen) SOFT.hold();
  if (lastScreen === 'play' && (S.screen !== 'play' || cur?.id !== 'mancala')) window.RENDER.mancala?.leave?.();
  if (typeof clearMatchFlagsAtEnd === 'function') clearMatchFlagsAtEnd();
  if (PLAY_SCREENS.test(S.screen) && lastScreen && !PLAY_SCREENS.test(lastScreen)) LD.start(); // 始める時は、盤が描けるまで読み込み画面を出す
  if (S.screen !== 'play') window.T3D?.leave();
  if (lastScreen === 'play' && S.screen !== 'play') {
    if (cur?.id === 'roulette') window.RENDER.roulette?.leave?.();
    if (cur?.id === 'life') window.RENDER.life?.leave?.();
    animUntil = 0;
  }
  if (!['play','slidePlay','bunyoPlay','pakurisPlay','minePlay','wolfPlay','extraPlay'].includes(S.screen)) document.querySelectorAll('.rcur.live').forEach(e=>e.remove());
  const keepPlaySettings = ['play','slidePlay','bunyoPlay','pakurisPlay','minePlay','wolfPlay','extraPlay'].includes(S.screen) && !!$('#playsettings') && { scroll: ($('#playsettings .setpanel') || {}).scrollTop || 0 };
  document.documentElement.classList.toggle('lite', S.set.look === '軽量');
  document.documentElement.classList.toggle('reduce', !!S.set.reduce);
  { const z = (S.set.scale === '100%' ? 1 : parseInt(S.set.scale, 10) / 100) * MOBUI.fit(); document.body.style.zoom = z === 1 ? '' : z; document.documentElement.classList.toggle('zoomed', z > 1); document.documentElement.style.setProperty('--dvh', z === 1 ? '1dvh' : `calc(1dvh / ${z})`); document.documentElement.style.setProperty('--dvw', z === 1 ? '1vw' : `calc(1vw / ${z})`);
    // 拡大した時も、画面からはみ出さないように(モバイル幅ではスクロールを妨げない)
    const mob = isMob();
    document.body.style.height = (z === 1 || mob) ? '' : (100 / z) + 'vh'; document.body.style.width = (z === 1 || mob) ? '' : (100 / z) + 'vw';
    uiTight(); }
  if (S.theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = S.theme;
  const screens = { first, menu, setup, play, settings, records, room, slideSetup:slideGame.setupHtml, slidePlay:slideGame.playHtml, bunyoSetup:bunyoGame.setupHtml, bunyoPlay:bunyoGame.playHtml, pakurisSetup:pakurisGame.setupHtml, pakurisPlay:pakurisGame.playHtml, mineSetup:minesGame.setupHtml, minePlay:minesGame.playHtml, wolfSetup:wolfGame.setupHtml, wolfPlay:wolfGame.playHtml, poetSetup:poetCards.setupHtml, munageSetup:munageGame.setupHtml, extraPlay:boardMatch.playHtml };
  if (S.screen === 'setup' && !gInfo(S.setup.id)) S.screen = 'menu';
  if (S.screen === 'setup' && window.DESK) setTimeout(() => S.screen === 'setup' && DESK.warm(S.setup.id), 200);   // カードの卓の絵を先に読む
  if (S.screen === 'setup' && window.T3D) { const k = S.setup.id === 'gogo' ? 'shogi' : S.setup.id; setTimeout(() => S.screen === 'setup' && T3D.warm(k), 250); } // 立体の盤は、始める前の画面で読んでおく(始めた時に待たない)
  const fa = document.activeElement, fKey = fa && fa !== document.body && app.contains(fa) ? Object.entries(fa.dataset).slice(0, 2).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}="${CSS.escape(v)}"]`).join('') : '';
  // 上に重ねた窓(アイコン選びなど)の中を押した時は、描き直した後もその窓の中を選ぶ(QA PC-KEY-12 再発: 後ろの設定の同じボタンへ移った)
  const faTop = fa && fa.closest && fa.closest('.modal:not(#sheetwrap)') ? 1 : 0;
  const oldMain = $('.main'), keepTop = oldMain && lastScreen === S.screen ? oldMain.scrollTop : null;
  const oldBody = $('.setupbody'), keepBody = oldBody && lastScreen === S.screen ? oldBody.scrollTop : null;
  // 出ているカットインは、描き直しで消さない(クリックで飛ばされないように)
  const keepCut = ['play','slidePlay','bunyoPlay','pakurisPlay','minePlay','wolfPlay','extraPlay'].includes(S.screen) && $('#cutlayer') && $('#cutlayer').firstChild && !$('#cutlayer').firstChild.classList?.contains('out') ? $('#cutlayer').firstChild : null;
  const mpSnap = MOBUI.snap();
  const shut = lastModal && !S.modal && !SOFT.held() ? app.querySelector(':scope > .modal:not(#sheetwrap)') : null; // 閉じた窓は、薄れさせて消す
  SOFT.leave(app, S.screen === 'play', !!keepCut);
  app.innerHTML = (screens[S.screen] || menu)(); MARKS();
  if (shut) SOFT.bye(shut);
  if (keepCut && $('#cutlayer')) $('#cutlayer').appendChild(keepCut);
  if (typeof keepStampScroll === 'function') keepStampScroll();
  const newMain = $('.main'); if (newMain) newMain.scrollTop = keepTop != null ? keepTop : ((S.scrollMem || {})[S.screen] || 0);
  const newBody = $('.setupbody'); if (newBody && keepBody != null) newBody.scrollTop = keepBody;
  if (lastScreen !== S.screen && isMob()) window.scrollTo(0, 0);
  if (lastScreen !== S.screen && S.screen === 'menu' && S.sel && !isMob()) { const t = $(`[data-tile="${S.sel}"]`); if (t) t.scrollIntoView({ block: 'nearest' }); }
  if (lastScreen !== S.screen) { const sc = app.querySelector('.screen.col'); if (sc) sc.classList.add('enter'); }
  if (lastScreen !== S.screen && /^(menu|room|records|settings)$/.test(S.screen) && lastScreen && lastScreen !== 'first') { const m = $('.main'); if (m) m.classList.add('enter'); }
  if (S.filterChanged && S.screen === 'menu') { S.filterChanged = false; const m = $('.main'); if (m) m.classList.add('filter-enter'); const fb = $('.rail-filter .seg button[aria-pressed="true"]'); if (fb) fb.classList.add('filter-pop'); }
  lastScreen = S.screen;
  if (S.focusSel) { const f = $(S.focusSel); S.focusSel = null; if (f) f.focus({ preventScroll: true }); }
  else if (fKey && lastScreenFocus === S.screen) { const f = $(fKey); if (f) f.focus({ preventScroll: true }); }
  lastScreenFocus = S.screen;
  if (keepPlaySettings) {
    const ps = keepPlaySettings.scroll, ok0 = sheetOpenerKey; openPlaySettings(); if (!sheetOpener && ok0) sheetOpenerKey = ok0;
    // スイッチなどを押した後も、押した所を選んだままにする(QA PC-KEY-13: 次の Space で設定が閉じた)
    const sp = $('#playsettings .setpanel'); if (sp && ps) sp.scrollTop = ps;
    if (fKey) { const f = $('#playsettings ' + fKey); if (f) f.focus({ preventScroll: true }); }
  }
  if (S.modal === 'bgmoff') app.insertAdjacentHTML('beforeend', bgmOffModal());
  if (S.modal === 'avatar') app.insertAdjacentHTML('beforeend', avatarModal());
  if (S.modal === 'crop' && S.crop) { app.insertAdjacentHTML('beforeend', cropModal()); mountCrop(); }
  if (S.modal === 'license') { app.insertAdjacentHTML('beforeend', licenseModal()); fillLicenses(); }
  if (S.modal === 'rules') { app.insertAdjacentHTML('beforeend', rulesModal()); fillRules(); }
  if (S.modal === 'list') { app.insertAdjacentHTML('beforeend', listModal()); fillList(); }
  if (S.modal === 'padcfg') { app.insertAdjacentHTML('beforeend', PADCFG.modalHtml()); PADCFG.paintPad(); }
  if (faTop && fKey && S.modal) { const top = app.querySelector(':scope > .modal:last-of-type'), f = top && top.querySelector(fKey); if (f) f.focus({ preventScroll: true }); }
  // 窓を開いた時だけ、ふわっと出す(中身の描き直しでは出し直さない)
  if (S.modal && S.modal !== lastModal) { const m = app.querySelector(':scope > .modal:last-of-type'); if (m) m.classList.add('pop', ...(lastModal ? ['swap'] : [])); }
  // ルールを閉じたら、開いた「ルール」ボタンを選んだ状態に戻す(QA PC-RULE-02: 次の Enter で対局の設定へ進んだ)
  if (!S.modal && lastModal === 'rules' && S.ruleOpener) { const f = $(S.ruleOpener); S.ruleOpener = null; if (f) f.focus({ preventScroll: true }); }
  lastModal = S.modal;
  if (S.screen === 'play') { if (view) drawPlay(true); if (view && view.outcome) showResult(); }
  MOBUI.settle(mpSnap); mpKey = MOBUI.key();
  if (MOBUI.onPage()) MOBUI.dock();
  if (S.screen === 'slidePlay') slideGame.side();
  if (S.screen === 'minePlay') minesGame.mounted();
  if (S.screen === 'wolfPlay') wolfGame.update();
  if (S.screen === 'extraPlay') boardMatch.draw();
  if (S.screen === 'room') afterRoom();
  if (typeof syncPublicRoomsWatch === 'function') syncPublicRoomsWatch();
  const log = $('#log'); if (log) log.scrollTop = log.scrollHeight;
  bgmSync();
  syncAppHistory();
}

// ---------------------------------------------------------------- シート(小さな確認の窓)
// アプリを終了する前の確認(メニューの「終了する」と、ウィンドウ・タスクバーの ×)
function askQuitApp() {
  if ($('#qaYes')) return; // もう出ている
  setTimeout(focusPrimary, 0); openSheet('<h2>アプリを終了しますか</h2><div class="btns"><button class="btn" data-sheetback>キャンセル</button><button class="btn danger" id="qaYes">終了する</button></div>'); $('#qaYes').onclick = () => { closeSheet(); if (window.__TAURI__) window.__TAURI__.core.invoke('quit_app').catch(() => window.close()); else { window.close(); setTimeout(() => toast({ w: 'お知らせ', t: '閉じられませんでした。ウィンドウの × で閉じてください' }), 300); } };
}
let sheetOpener = null, sheetReturn = null, sheetOpenerKey = '';
function openSheet(html) {
  const prev = $('#sheetwrap'); if (prev) SOFT.bye(prev);
  else { const a = document.activeElement; sheetOpener = a && a !== document.body && !a.closest('.modal') ? a : null; sheetOpenerKey = sheetOpener ? Object.entries(sheetOpener.dataset).slice(0, 2).map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}="${CSS.escape(v)}"]`).join('') : ''; }
  app.insertAdjacentHTML('beforeend', `<div class="modal pop ${prev ? 'swap' : ''}" id="sheetwrap"><button class="mback" data-sheetback aria-label="閉じる"></button><div class="mbox sheet" id="sheet" role="dialog">${html}</div></div>`);
  syncAppHistory();
}
let sheetClosedAt = 0;
function closeSheet() {
  const s = $('#sheetwrap'); sheetClosedAt = performance.now();
  const back = sheetReturn; sheetReturn = null;
  if (s) { SOFT.bye(s); syncAppHistory(); }
  // 対局の設定の中から開いた確認は、閉じたら設定に戻る(QA PC-DATA-01: キャンセルで設定まで閉じて時計が動き出した)
  if (s && back) { back(); return; }
  // 閉じたら、開いたボタン(歯車など)へ戻す。前はページ本体に落ちていた
  // 設定を変えて画面を描き直した時は、開いたボタンが作り直されているので、同じ印のボタンへ戻す(QA B2-FOCUS-GEAR)
  let o = sheetOpener; sheetOpener = null;
  if ((!o || !o.isConnected) && sheetOpenerKey) o = $(sheetOpenerKey);
  sheetOpenerKey = '';
  if (s && o && o.isConnected && (!document.activeElement || document.activeElement === document.body)) o.focus({ preventScroll: true });
}
// 確認のシートで最初に選ばれているボタン。取り消せない側(赤い .danger: 終了する・解散する など)には当てず、キャンセル・戻るの方にする
// (Enter で即解散・即終了にならないように 2026-12-02 レビュー)
// 確認(キャンセルがある窓)は、いつもキャンセルを選んでおく。降参・全部消す・終了などを Enter 1 回で決めない(QA KEY-01)
function focusPrimary() { setTimeout(() => { const cancel = $('#sheet .btns [data-sheetback]'); const last = $('#sheet .btns .btn:last-child'); const b = cancel || (last && last.classList.contains('danger') ? $('#sheet .btns .btn:not(.danger)') : last || $('#sheet .btn.gold')); if (b) b.focus({ preventScroll: true }); }, 0); }
/* シングルプレイ中だけ、シート(設定・終了確認など)やモーダルを開いている間は対局を一時停止する。
   通信対戦(online)では止めない。各ゲームの進行側(時計・CPU・落下・タイマー)がこれを見て待つ */
// 使える高さ(文字と部品の大きさで割った分)が少ない時は、盤の下の操作の説明などをたたむ(QA 2026-12-04: 1024×620・150% でマインスイーパーの盤がとても小さくなった)
function uiTight() { const z = parseFloat(document.body.style.zoom) || 1; document.documentElement.classList.toggle('uitight', !isMob() && innerHeight / z < 520); }
addEventListener('resize', () => uiTight());
function modalPause() { return !online && (LD.on || !!S.modal || !!$('#sheetwrap')); }

// ---------------------------------------------------------------- 操作
// 部屋の参加者だけで遊ぶゲーム(ひとりで遊ぶ・CPU なし)
const ONLINE_ONLY = new Set(['wolf']);
function openLocalSetup(id, clickCount) {
  if (ONLINE_ONLY.has(id)) return go('room');
  if (newGameSetup[id]) return newGameSetup[id](false);
  if (clickCount === 0) S.focusSel = '[data-start]';
  S.setup = { id, online: false };
  return go('setup');
}
// 新しく始める前に、消える途中の対局を知らせる(QA SAVE-02: 同じゲームの続きが黙って消えた / PC-SAVE-04: 11 本目で一番古い続きが黙って消えた)。
// 消えるのは新しい対局で最初の 1 手を指した時(0 手のまま戻れば、前の続きは残る)
function startGame() {
  if (S.setup.online) return onlineChooseAndStart();
  // 途中の対局があっても、確認の窓は出さない(2026-12-29 ユーザーの指示)。続きはメニューの「続きから」で開く。
  // 1 手指した時に、同じゲームの前の続き(無ければ SAVE_MAX 件をこえた、いちばん古い続き)が消える
  startMatch(null);
}
app.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const d = b.dataset;
  clickSound(b, d);
  const mineSwapped = (d.extraMine != null || d.mineCell != null) && minesGame.personal.swapButtons &&
    e.detail > 0 && e.pointerType !== 'touch' && e.pointerType !== 'pen';
  if (mineSwapped && d.extraMine != null) return boardMatch.send('flag',{cell:+d.extraMine});
  if (d.extraExit != null) return boardMatch.exit();
  if (Object.keys(d).some(key=>key.startsWith('extra'))) return boardMatch.button(d);
  if (d.poetStart != null) return poetCards.start();
  if (d.munageStart != null) return munageGame.start();
  if (d.mineVsStart != null) return mineVersus.start();
  if (d.mineVsReset != null) return mineVersus.reset();
  if (d.wolfStart != null) return wolfGame.start();
  if (d.wolfExit != null) return wolfGame.exit();
  if (d.wolfAct != null) return wolfGame.act();
  if (d.wolfTarget != null && S.screen==='wolfPlay') return wolfGame.chooseTarget(d.wolfTarget);
  if (d.wolfHelp && S.screen==='wolfPlay') return wolfGame.help();
  if (d.wolfStamp != null && S.screen==='wolfPlay') return wolfGame.stamp(+d.wolfStamp);
  if (d.slideTile != null) return slideGame.tap(d.slideTile);
  if (d.slideExit != null) return slideGame.exit();
  if (d.slideGuide != null) return slideGame.showGuide();
  if (d.slideStart != null) return slideGame.start();
  if (d.slidePicture != null) {slideGame.picture=d.slidePicture;return render();}
  if (d.fallingAgain != null) return fallingMatch.again();
  if (d.bunyoStart != null) return bunyoGame.start();
  if (d.bunyoExit != null) return fallingMatch.exit('bunyo');
  if (d.bunyo != null) return bunyoGame.action(d.bunyo);
  if(d.pakurisStart!=null)return pakurisGame.start();
  if(d.pakurisExit!=null)return fallingMatch.exit('pakuris');
  if(d.pakuris!=null)return pakurisGame.action(d.pakuris);
  if(d.mineStart!=null)return minesGame.start();
  if(d.mineExit!=null)return minesGame.exit();
  if(d.mineUndo!=null)return minesGame.requestUndo();
  if(d.mineAgain!=null)return minesGame.start();
  if(d.mineZoomreset!=null)return minesGame.resetZoom();
  if(d.mineCell!=null)return minesGame.move(+d.mineCell, mineSwapped || minesGame.flagMode);
  if (d.padsetup != null) return PADCFG.open(d.padsetup);
  if (d.padcfg != null) return PADCFG.open(PADCFG.currentGame());
  if (d.playsettings != null) return openPlaySettings();
  if (d.mpmenu != null) return MOBUI.menu();
  if (d.playsettingsclose != null) { closeSheet(); return; }
  if (d.chatfab != null) return togglePlayChat();
  if (d.minechat != null) { S.mineChat = !S.mineChat; const sc = document.querySelector('.screen.fit'); if (sc) sc.classList.toggle('mine-chat-open', S.mineChat); b.setAttribute('aria-pressed', String(S.mineChat)); return; }
  if (d.chatclose != null) return togglePlayChat(false);
  if (d.sheetback != null) return closeSheet();
  if (d.detailopen != null) { S.mobDetail = true; return render(); }
  if (d.detailclose != null) { S.mobDetail = false; return render(); }
  if (d.dd) { if (ddOpen === d.dd) return ddClose(true); ddOpen = d.dd; S.focusSel = `.ddopt.on`; return render(); }
  if (d.ddv != null) { const k = d.ddk; S.set[k] = d.ddv; saveSet(); if (k === 'res') setWinSize(d.ddv); ddOpen = null; S.focusSel = `[data-dd="${k}"]`; return render(); }
  if (d.go && S.screen === 'play' && !b.closest('.rbox')) return goBack();
  if (d.go) { if (d.go === 'room' && S.screen === 'play' && online) { leavePlay(); S.screen = 'room'; S.mobDetail = false; return render(); } return go(d.go); }
  if (d.quitapp != null) return askQuitApp();
  if (d.goprof != null) { S.scat = 'prof'; return go('settings'); }
  if (d.tile && (wolfGame.active() || boardMatch.active())) { S.sel=d.tile; return render(); }
  // スマホ: 1回目のタップは枠のハイライトだけ(希望はほかの人にも見える)。同じゲームをもう1回タップで説明を出す
  if (d.tile && roomChoosing()) { const again = S.sel === d.tile; S.sel = d.tile; chooseWish(d.tile); if (isMob()) S.mobDetail = again; return render(); }
  if (d.tile) {
    const id = d.tile;
    if (isMob()) {
      if (S.sel === id && S.mobDetail && playable(id)) { return openLocalSetup(id, e.detail); }
      S.sel = id; S.mobDetail = true; return render();
    }
    if ((S.sel === id || e.detail === 0) && playable(id)) { return openLocalSetup(id, e.detail); }
    S.sel = id; S.focusSel = `[data-tile="${id}"]`; return render();
  }
  if (d.next != null && roomChoosing()) { if (isHostRoom() && (ost.members.length >= 2 || isSoloInRoom())) chooseOnline(S.sel); return; }
  if (d.next != null) { return openLocalSetup(S.sel, e.detail); }
  if (d.resume != null) return resume(savedList()[+d.resume]);
  if (d.allsaves != null) { S.allSaves = !S.allSaves; return render(); }
  if (d.start != null) return startGame();
  if (d.again != null) { return startMatch(+d.again, true); }
  if (d.piece != null) { RULES.setPiece(+d.piece); if (S.modal === 'rules') fillRules(); else fillList(); return; }
  if (d.rule) { S.rulesId = d.rule; if (S.ruleVar) delete S.ruleVar[d.rule]; S.ruleOpener = `[data-rule="${d.rule}"]`; S.modal = 'rules'; return render(); }
  if (d.list != null) { S.modal = 'list'; return render(); }
  if (d.review != null) return resultReview(true);
  if (d.rback != null) return resultReview(false);
  if (d.undo != null) return doUndo();
  if (d.resign != null) return askResign();
  if (d.pstep) { const g = gInfo(S.setup.id), c = cfg(g.id), ps = g.options.find((o) => o.key === 'players'); const i = Math.max(0, ps.values.findIndex(([v]) => v === c.opts.players)) + +d.pstep; if (ps.values[i]) { c.opts.players = ps.values[i][0]; saveCfg(g.id, c); syncOnlineOptions(); } return render(); }
  if (d.hstep) { const c = cfg(S.setup.id); c.humans = Math.max(2, c.humans + +d.hstep); saveCfg(S.setup.id, c); return render(); }
  if (d.modal) { S.modal = d.modal; return render(); }
  if (d.mclose != null || d.mback != null) { S.modal = null; if (PV) { PV = null; bgmStop(); if (S.set.bgm) bgmPick(); } return render(); }
  if (d.pv) { if (PV === d.pv) { PV = null; bgmStop(); if (S.set.bgm) bgmPick(); } else { PV = d.pv; bgmPlay(d.pv, 0, true); } return render(); }
  if (d.scat && $('#playsettings')) return switchPlaySettingsTab(d.scat);
  if (d.scat) { const ch = S.scat !== d.scat; S.scat = d.scat; S.rekey = null; render(); if (ch) { const p = $('.setpanel'); if (p) p.classList.add('enter'); } return; }
  if (d.av != null) { S.set.av = d.av === 'photo' ? 'photo' : +d.av < 0 ? null : +d.av; saveSet(); if (typeof pushMyProfile === 'function') pushMyProfile(); return render(); }
  if (d.rekey) { S.rekey = S.rekey === d.rekey ? null : d.rekey; return render(); }
  if (d.clear) return askClear(d.clear);
  if (d.openfolder != null) return openDataFolder();
  if (d.firstdone != null) { S.set.name = ($('#nameIn') && $('#nameIn').value.trim()) || S.set.name; saveSet(); store.set('firstDone', true); return go('menu'); }
  if (d.photo != null) return pickPhoto();
  if (d.photoedit != null) { if (S.set.photoSrc) openCrop(S.set.photoSrc, S.set.photoPos || {}); return; }
  if (d.cropok != null) return cropSave();
  if (d.cropno != null) { S.modal = (S.crop && S.crop.back) || null; S.crop = null; return render(); }
  if (d.stopen != null) { S.stOpen = !S.stOpen; if ($('.side #chatf, #chatpop #chatf')) return refreshChat(); return render(); }
  if (d.stamp != null) { S.stOpen = false; return sendChat(null, +d.stamp); }
  if (d.sw) {
    if (d.sw.startsWith('mine:')) {
      const key = d.sw.slice(5);
      minesGame.setPersonal(key,!minesGame.personal[key]);
      return render();
    }
    if (d.sw.startsWith('mineVs:')) return mineVersus.togglePref(d.sw.slice(7));
    if (d.sw.startsWith('o:')) { const id = S.setup.id, c = cfg(id), k = d.sw.slice(2); c.opts[k] = c.opts[k] === 'true' ? 'false' : 'true'; saveCfg(id, c); syncOnlineOptions(); return render(); }
    if (d.sw === 'c:rotate') { const c = cfg(S.setup.id); c.rotate = !c.rotate; saveCfg(S.setup.id, c); return render(); }
    if (d.sw.startsWith('off:')) { const k = d.sw.slice(4), i = S.off.indexOf(k); if (i < 0) S.off.push(k); else S.off.splice(i, 1); saveSet(); if (i < 0 && BG && PL.id === k && !PV) bgmNext(1); bgmSync(); return render(); }
    if (d.sw in S.set) {
      S.set[d.sw] = !S.set[d.sw]; saveSet();
      if (d.sw === 'bgm') { if (!S.set.bgm) bgmStop(); else { PL.paused = false; bgCtx(true); if (!BG) bgmPick(); } }
      if (d.sw === 'sound') sfx.enabled = S.set.sound;
      return render();
    }
    return;
  }
  if (onlineClick(d, b)) return;
  const sg = b.closest('[data-seg]');
  if (sg) {
    const k = sg.dataset.seg, v = d.v;
    if(k==='mine-versus:level')return mineVersus.setLevel(v);
    if(k.startsWith('wolf:'))return wolfGame.setOption(k.slice(5),v);
    if(k.startsWith('slide:'))return slideGame.setOption(k.slice(6),v);
    if(k.startsWith('bozu:'))return poetCards.setOption(k.slice(5),v);
    if(k.startsWith('munage:'))return munageGame.setOption(k.slice(7),v);
    if(k.startsWith('bunyo:')||k.startsWith('pakuris:'))return fallingMatch.setOption(...k.split(':'),v);
    if(k==='mine:mode')return minesGame.setMode(v);
    if(k==='mine:level'){minesGame.level=v;return render();}
    if(k==='mine:tap'){minesGame.flagMode=v==='flag';return render();}
    if (k === 'filter') return switchPlayerFilter(v);
    else if (k === 'theme') { S.theme = v; saveSet(); }
    else if (k.startsWith('c:')) { const c = cfg(S.setup.id), f = k.slice(2); c[f] = /^(level|seat|limit)$/.test(f) ? +v : v; saveCfg(S.setup.id, c); }
    else if (k.startsWith('o:')) { const c = cfg(S.setup.id); c.opts[k.slice(2)] = v; saveCfg(S.setup.id, c); syncOnlineOptions(); }
    else if (k in S.set || k === 'res') { S.set[k] = v; saveSet(); if (k === 'win') setFullscreen(v === '全画面'); if (k === 'res') setWinSize(v); }
    return render();
  }
});
app.addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id==='wolfForm') {
    const input = $('#wolfInput');
    if (input.value.trim()) wolfGame.send('chat',{text:input.value.trim()});
    input.value = '';
  } else if (e.target.id==='chatf') {
    const input = $('#chatin');
    if (input.value.trim()) { sendChat(input.value.trim()); input.value = ''; }
  }
});
app.addEventListener('change', e=>{
  if(e.target.dataset.mineVsPref)mineVersus.pref(e.target);
  if(e.target.hasAttribute('data-mine-vs-target'))mineVersus.setTarget(e.target.value);
});
app.addEventListener('contextmenu', e => {
  const duel = e.target.closest('[data-extra-mine]');
  const cell = e.target.closest('[data-mine-cell]');
  if (!duel && !cell) return;
  e.preventDefault();
  const flag = !minesGame.personal.swapButtons;
  if (duel) boardMatch.send(flag?'flag':'open',{cell:+duel.dataset.extraMine});
  else minesGame.move(+cell.dataset.mineCell,flag);
});
app.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'nameIn') { S.set.name = t.value.trim().slice(0, 12); saveSet(); if (typeof pushMyProfile === 'function') pushMyProfile(); return; }
  if (t.dataset.pname) { const c = cfg(S.setup.id); c.names[+t.dataset.pname] = t.value; saveCfg(S.setup.id, c); return; }
  if (t.dataset.mnname) return munageGame.setName(+t.dataset.mnname, t.value);
  if (t.id === 'volIn') return setVol(+t.value);
  if (t.dataset.rng) { S.set[t.dataset.rng] = +t.value; saveSet(); if (t.dataset.rng === 'master' && BG && !PL.paused) BG.g.gain.value = gv(); }
});
app.addEventListener('change', (e) => {
  if (e.target.dataset && e.target.dataset.sel) { const k = e.target.dataset.sel; S.set[k] = e.target.value; saveSet(); if (k === 'res') setWinSize(e.target.value); return; } if (e.target.id === 'nameIn' && S.screen === 'settings') render(); if (e.target.id === 'volIn') saveSet(); });

// 終局後の「待った」: 降参・時間切れで終わった対局は戻せない(結果を取り消せてしまっていた 2026-12-04 QA)。
// 同じ PC で交代して遊ぶ対局は、対局中も待ったが無いので、終わった後も出さない
function endUndoOk() {
  const o = view && view.outcome; if (!o) return true;
  return !/降参|時間切れ/.test(o.reason || '');
}
async function doUndo() {
  if (!endUndoOk()) return;
  if (online) { mainCore.onlineRequestUndo(); return; }
  if (busy || !view) return;
  if (view.outcome) unrecordStat();
  token++; passWait = false; busy = false; stopClock();
  await call('undoMove', h);
  sel = null; prevView = null; resultShown = -1;
  const p = $('#result'); if (p) p.hidden = true;
  await refresh();
}
function quitSound() { if (!cur || (view && view.outcome)) return; (cur.category === 'BOARD' && cur.id !== 'mahjong' ? sfxCrumble : sfxCardsFall)(); }
function askQuit() {
  const isSpec = online && view && view.mine < 0;
  setTimeout(focusPrimary, 0);
  if (online && isHostRoom() && isSoloIdleMatch()) {
    openSheet('<h2>1人プレイを終了しますか</h2><p>部屋に戻ります（部屋は開いたままです）。</p><div class="btns"><button class="btn" data-sheetback>キャンセル</button><button class="btn gold" id="qtYes">部屋に戻る</button></div>');
    $('#qtYes').onclick = () => { closeSheet(); quitSound(); go('room'); };
    return;
  }
  if (online && isHostRoom() && !(view && view.outcome) && ost && ost.members && ost.members.length >= 2) {
    openSheet('<h2>対局を終了しますか</h2><p>全員で部屋に戻るか、他のプレイヤーにホストを引き継いで自分だけ部屋を抜けるか選べます。</p><div class="btns" style="flex-wrap:wrap"><button class="btn" data-sheetback>キャンセル</button><button class="btn gold" id="qtYes">全員で部屋に戻る</button><button class="btn danger" id="qtHandoff">ホストを引き継いで抜ける</button></div>');
    $('#qtYes').onclick = () => { closeSheet(); quitSound(); go('room'); };
    $('#qtHandoff').onclick = async () => { closeSheet(); quitSound(); await handoffHostAndLeave(); token++; busy = false; cpuTurnKey = ''; stopClock(); stopConcurrent(); h = -1; view = null; go('menu'); };
    return;
  }
  openSheet(`<h2>${isSpec ? '観戦を終了しますか' : '対局を終了しますか'}</h2><p>${!online ? (view && view.moves > 0 && !view.outcome ? '途中の対局は「続きから」で再開できます。' : '') /* 0 手なら途中の記録は残らない(QA B2-QUIT-00) */ : view && view.outcome || isSpec ? '部屋に戻ります(部屋からは抜けません)。' : isHostRoom() ? '対局を終えて、全員で部屋に戻ります。' : '降参して、部屋に戻ります(部屋からは抜けません)。'}</p><div class="btns"><button class="btn" data-sheetback>キャンセル</button><button class="btn gold" id="qtYes">${isSpec ? '部屋に戻る' : '終了する'}</button></div>`);
  $('#qtYes').onclick = () => { closeSheet(); if (!isSpec) quitSound(); go(online ? 'room' : 'menu'); };
}
// ソリティアは同時に進めるので「降参」が使えない。代わりに「この配札をやめる」手(seat*1000000+1)を指す(盤の下の「やめる」ボタンの代わり)
function solQuitMove() {
  if (!cur || cur.id !== 'solitaire' || !view || !view.legal) return null;
  const m = mySeat * 1000000 + 1;
  return view.legal.includes(m) ? m : null;
}
function askResign() {
  const quit = solQuitMove();
  if (quit != null) {
    setTimeout(focusPrimary, 0); openSheet('<h2>この配札をやめますか</h2><p>ここで終了します。</p><div class="btns"><button class="btn" data-sheetback>キャンセル</button><button class="btn gold" id="rgYes">やめる</button></div>');
    $('#rgYes').onclick = () => { closeSheet(); humanMove(quit); };
    return;
  }
  setTimeout(focusPrimary, 0); openSheet('<h2>降参しますか</h2><p>この対局はあなたの負けになります。</p><div class="btns"><button class="btn" data-sheetback>キャンセル</button><button class="btn gold" id="rgYes">降参する</button></div>');
  $('#rgYes').onclick = async () => { closeSheet(); stopClock(); if (online) mainCore.onlineResign(); else await call('resignMatch', h, mySeat); refresh(); };
}
const clearGameBests = () => store.del('mineBest');
function askClear(what) {
  const t = { saved: '途中の対局をすべて消しますか', stats: '成績を消しますか', set: '設定を初期設定に戻しますか' }[what];
  // 何が消える・残るかを書く(QA PC-STATS-01・PC-RESET-01)
  const sub = { stats: 'マインスイーパーの自己ベストも消します。途中の対局は消えません。', set: 'キーコンフィグ（ゲームパッド）も初期設定に戻ります。名前とアイコンは残ります。' }[what];
  const fromPlay = !!$('#playsettings');
  setTimeout(focusPrimary, 0); openSheet(`<h2>${t}</h2>${sub ? `<p>${sub}</p>` : ''}<div class="btns"><button class="btn" data-sheetback>キャンセル</button><button class="btn gold" id="clYes">${what === 'set' ? '戻す' : '消す'}</button></div>`);
  if (fromPlay) sheetReturn = () => { openPlaySettings(); const b = $(`#playsettings [data-clear="${what}"]`); if (b) b.focus({ preventScroll: true }); };
  $('#clYes').onclick = () => {
    closeSheet();
    if (what === 'set') { const keep = { name: S.set.name, av: S.set.av, photo: S.set.photo, photoSrc: S.set.photoSrc, photoPos: S.set.photoPos, photoNet: S.set.photoNet }; S.set = Object.assign({}, DEFAULT_SET, keep); S.theme = 'auto'; S.vol = 0.6; S.off = []; S.keys = { back: 'Escape', full: 'F11', undo: 'Ctrl+Z', chat: 'Enter', bgm: 'Ctrl+M', mute: 'Ctrl+Shift+M' }; saveSet(); bgmStop(); try { PADCFG.cfg = padDefaults(); PADCFG.waiting = null; PADCFG.save(); } catch (er) {} }
    else if (what === 'stats') { store.set('stats', {}); clearGameBests(); }
    else store.set(what, what === 'saved' ? [] : {});
    toast({ w: 'お知らせ', t: what === 'set' ? '初期設定に戻しました' : '消しました' });
    render();
  };
}
async function openDataFolder() { try { await window.__TAURI__.core.invoke('open_data_folder'); } catch (e) { toast({ w: 'お知らせ', t: 'フォルダを開けませんでした' }); } }
function pickPhoto() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) cropPhoto(f); };
  inp.click();
}
// アイコンの写真: 選んだ後に、大きさと位置を決める(ドラッグで移動・ホイール/2 本指/つまみで拡大縮小)。
// 元の写真(長い辺 720px まで)と位置を S.set.photoSrc・S.set.photoPos に残し、あとから直せるようにする。アイコンは 160px の四角(表示は丸)。
function cropPhoto(file) {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    URL.revokeObjectURL(url);
    const m = Math.min(1, 720 / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.width * m)); c.height = Math.max(1, Math.round(img.height * m));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    openCrop({ src: c.toDataURL('image/jpeg', 0.88), w: c.width, h: c.height }, { z: 1, x: 0, y: 0 });
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast({ w: 'お知らせ', t: '画像を読み込めませんでした' }); };
  img.src = url;
}
function openCrop(src, pos) {
  S.crop = { src: src.src, w: src.w, h: src.h, z: pos.z || 1, x: pos.x || 0, y: pos.y || 0, back: S.modal === 'avatar' ? 'avatar' : null };
  S.modal = 'crop'; render();
}
function cropModal() {
  const C = S.crop, ic = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const safeSrc = typeof C?.src === 'string' && C.src.length < 2000000 && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(C.src) ? C.src : '';
  const safeZ = Number.isFinite(Number(C?.z)) ? Math.max(1, Math.min(5, Number(C.z))) : 1;
  return `<div class="modal"><button class="mback" data-cropno aria-label="閉じる"></button><div class="mbox cropbox" role="dialog" aria-label="写真の大きさと位置">
    <div class="mhd"><h3>写真の大きさと位置</h3></div>
    <div class="cropbody"><div class="cropstage" id="cropStage"><img id="cropImg" src="${safeSrc}" alt="" draggable="false"><i class="cropring"></i></div>
      <div class="cropzoom">${ic('<circle cx="11" cy="11" r="7"/><path d="M8 11h6M16.5 16.5L21 21"/>')}<input type="range" id="cropZoom" min="1" max="5" step="0.01" value="${safeZ}" aria-label="大きさ">${ic('<circle cx="11" cy="11" r="7"/><path d="M8 11h6M11 8v6M16.5 16.5L21 21"/>')}</div></div>
    <div class="cropops"><button class="btn" data-cropno>やめる</button><button class="btn gold" data-cropok>決める</button></div></div></div>`;
}
function cropApply() {
  const st = $('#cropStage'), im = $('#cropImg'), C = S.crop; if (!st || !im || !C) return;
  const s = st.clientWidth, k = s / Math.min(C.w, C.h) * C.z, iw = C.w * k, ih = C.h * k;
  const mx = (iw - s) / 2 / s, my = (ih - s) / 2 / s;   // 丸の外に余白が出ない範囲で動かす
  C.x = Math.max(-mx, Math.min(mx, C.x)); C.y = Math.max(-my, Math.min(my, C.y));
  im.style.width = iw + 'px'; im.style.height = ih + 'px';
  im.style.transform = `translate(${(s - iw) / 2 + C.x * s}px,${(s - ih) / 2 + C.y * s}px)`;
  const zr = $('#cropZoom'); if (zr && +zr.value !== C.z) zr.value = C.z;
}
// 大きさを z に変える。(px, py) は動かさない点(丸の中心からの位置、丸の幅を 1 とした割合)
function cropZoomTo(z, px = 0, py = 0) {
  const C = S.crop; if (!C) return; z = Math.max(1, Math.min(5, z));
  C.x = px - (px - C.x) * (z / C.z); C.y = py - (py - C.y) * (z / C.z); C.z = z; cropApply();
}
function mountCrop() {
  const st = $('#cropStage'); if (!st) return;
  const im = $('#cropImg'); if (im.complete) cropApply(); else im.onload = cropApply;
  const pts = new Map(); let last = null;
  const rel = (cx, cy) => { const r = st.getBoundingClientRect(); return [(cx - r.left) / r.width - .5, (cy - r.top) / r.height - .5]; };
  const snap = () => { const a = [...pts.values()]; if (!a.length) return null; const mx = a.reduce((v, p) => v + p[0], 0) / a.length, my = a.reduce((v, p) => v + p[1], 0) / a.length;
    return { mx, my, d: a.length > 1 ? Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) : 0 }; };
  st.onpointerdown = (e) => { e.preventDefault(); st.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = snap(); };
  st.onpointermove = (e) => {
    if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]);
    const now = snap(), C = S.crop; if (!now || !last || !C) return;
    const w = st.getBoundingClientRect().width;
    C.x += (now.mx - last.mx) / w; C.y += (now.my - last.my) / w;
    if (now.d && last.d) { const [px, py] = rel(now.mx, now.my); cropZoomTo(C.z * now.d / last.d, px, py); } else cropApply();
    last = now;
  };
  st.onpointerup = st.onpointercancel = (e) => { pts.delete(e.pointerId); last = snap(); };
  st.onwheel = (e) => { e.preventDefault(); const [px, py] = rel(e.clientX, e.clientY); cropZoomTo(S.crop.z * Math.exp(-e.deltaY * .0015), px, py); };
  const zr = $('#cropZoom'); if (zr) zr.oninput = () => cropZoomTo(+zr.value);
}
// 部屋でほかの人に送る写真(64px。小さくして、すぐ届くようにする)
function smallPhoto(src) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, 64, 64);
  return c.toDataURL('image/jpeg', 0.8);
}
// 前に選んだ写真(小さい版が無い物)は、起動の時に作っておく
function ensurePhotoNet() {
  if (!S.set.photo || S.set.photoNet) return;
  const img = new Image();
  img.onload = () => { S.set.photoNet = smallPhoto(img); saveSet(); if (S.set.av === 'photo' && typeof pushMyProfile === 'function') pushMyProfile(); };
  img.src = S.set.photo;
}
setTimeout(ensurePhotoNet, 0);
function cropSave() {
  const C = S.crop; if (!C) return;
  const img = new Image();
  img.onload = () => {
    const N = 160, c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d'), k = N / Math.min(C.w, C.h) * C.z;
    g.translate(N / 2 + C.x * N, N / 2 + C.y * N); g.scale(k, k); g.drawImage(img, -C.w / 2, -C.h / 2);
    S.set.photo = c.toDataURL('image/jpeg', 0.85); S.set.photoSrc = { src: C.src, w: C.w, h: C.h }; S.set.photoPos = { z: C.z, x: C.x, y: C.y };
    S.set.photoNet = smallPhoto(c);
    S.set.av = 'photo'; saveSet(); if (typeof pushMyProfile === 'function') pushMyProfile();
    S.modal = C.back; S.crop = null; render();
  };
  img.src = C.src;
}
async function setWinSize(v) {
  const [w, hgt] = String(v).split('×').map(Number); if (!w) return;
  try { if (window.__TAURI__) { const W = window.__TAURI__.window, win = W.getCurrentWindow(); if (S.set.win === '全画面') { S.set.win = 'ウィンドウ'; saveSet(); await win.setFullscreen(false); } await win.setSize(new (window.__TAURI__.dpi ? window.__TAURI__.dpi.LogicalSize : W.LogicalSize)(w, hgt)); await win.center(); } else toast({ w: 'お知らせ', t: 'ブラウザのタブでは、ウィンドウの大きさは変えられません' }); } catch (e) { toast({ w: 'お知らせ', t: '大きさを変えられませんでした' }); }
}
async function setFullscreen(on) {
  try {
    if (window.__TAURI__) { await window.__TAURI__.window.getCurrentWindow().setFullscreen(on); return; }
    if (on && !document.fullscreenElement) await document.documentElement.requestFullscreen();
    if (!on && document.fullscreenElement) await document.exitFullscreen();
  } catch (e) {}
}

// キー
// 戻る(Esc・マウスの戻るボタン・ブラウザ/Android の戻るボタン)
// 保存しない独自の画面のゲームを遊んでいる途中か(結果が出ていなければ途中。閉じる・読み込み直す前の確認に使う)
function unsavedPlay() {
  if (online || !['minePlay', 'slidePlay', 'bunyoPlay', 'pakurisPlay', 'extraPlay', 'wolfPlay'].includes(S.screen)) return false;
  const r = $('#result'); return !(r && !r.hidden && r.textContent.trim());
}
let pendingGuardPop = 0;
function canGoBackInApp() {
  if ($('#sheetwrap')) return true;
  if (S.stOpen) return true;
  if ((S.screen === 'play' || MOBUI.onPage()) && S.chatOpen) return true;
  if (S.modal) return true;
  if (S.screen === 'menu' && S.mobDetail) return true;
  return !!(S.screen && S.screen !== 'menu' && S.screen !== 'first');
}
function syncAppHistory() {
  if (!window.history || typeof history.pushState !== 'function') return;
  if (pendingGuardPop > 0) return;
  const need = canGoBackInApp();
  const has = !!(history.state && history.state.asobiGuard);
  if (need && !has) {
    try { history.pushState({ asobiGuard: 1 }, ''); } catch (e) {}
  } else if (!need && has) {
    pendingGuardPop++;
    try { history.back(); } catch (e) { pendingGuardPop = Math.max(0, pendingGuardPop - 1); }
  }
}
function goBack() {
  if (passGateOn()) return; // 交代の幕は「受け取った」でしか閉じない
  const snd = () => sfx.play('BACK');
  // 窓が重なっている時は、いちばん上の窓から閉じる(QA PC-KEY-12: 設定の上のアイコン選びで Esc を押すと、後ろの設定が閉じた)
  const topWin = [...document.querySelectorAll('.modal')].pop();
  if ($('#sheetwrap') && !(S.modal && topWin && topWin.id !== 'sheetwrap')) { snd(); return closeSheet(); }
  if (S.stOpen) { snd(); S.stOpen = false; if ($('.side #chatf, #chatpop #chatf')) return refreshChat(); return render(); }
  if ((S.screen === 'play' || MOBUI.onPage()) && S.chatOpen) { snd(); return togglePlayChat(false); }
  if (S.modal === 'crop') { snd(); S.modal = (S.crop && S.crop.back) || null; S.crop = null; return render(); }
  if (S.modal) { snd(); S.modal = null; if (PV) { PV = null; bgmStop(); if (S.set.bgm) bgmPick(); } return render(); }
  if (S.screen === 'menu' && S.mobDetail) { snd(); S.mobDetail = false; return render(); }
  if (S.screen !== 'menu' && S.screen !== 'first') snd();
  if (S.screen==='extraPlay') return boardMatch.exit();
  if (S.screen==='minePlay') return minesGame.exit();

  if (S.screen==='wolfPlay') return wolfGame.exit();
  if (S.screen==='slidePlay') return slideGame.exit();
  if (S.screen==='bunyoPlay') return fallingMatch.exit('bunyo');
  if (S.screen==='pakurisPlay') return fallingMatch.exit('pakuris');
  if (['slideSetup','bunyoSetup','pakurisSetup','mineSetup','poetSetup','munageSetup','wolfSetup'].includes(S.screen)) return go(roomActive()?'room':'menu');
  if (S.screen === 'play') {
    // 終わった後に盤を見返している時は、結果の欄へ戻る(QA B2-REVIEW-ESC: Esc・ブラウザの戻るでメニューへ飛んだ)
    if (view && view.outcome && $('#result.review')) return resultReview(false);
    if (online && view && view.mine < 0) return go('room');
    // 対局中は、まだ何も操作していない時も確かめてから終わる(途中から再開した対局も同じ)。終わった後(結果が出ている)はそのまま戻る
    if (online || (view && !view.outcome)) return askQuit();
    quitSound(); return go(online ? 'room' : 'menu');
  }
  if (S.screen === 'setup') return go(S.setup.online ? 'room' : 'menu');
  if (S.screen === 'settings' || S.screen === 'records' || S.screen === 'room') return go('menu');
}
window.addEventListener('popstate', (e) => {
  if (pendingGuardPop > 0) {
    pendingGuardPop--;
    if (e.state && e.state.asobiGuard && !canGoBackInApp()) {
      pendingGuardPop++;
      try { history.back(); } catch (err) { pendingGuardPop = Math.max(0, pendingGuardPop - 1); }
      return;
    }
    syncAppHistory();
    return;
  }
  if (e.state && e.state.asobiGuard) {
    syncAppHistory();
    return;
  }
  if (canGoBackInApp()) {
    goBack();
    syncAppHistory();
  }
});
const ensureGuardOnGesture = () => {
  if (!pendingGuardPop && canGoBackInApp() && !(history.state && history.state.asobiGuard)) syncAppHistory();
};
document.addEventListener('pointerdown', ensureGuardOnGesture, { capture: true, passive: true });
document.addEventListener('keydown', ensureGuardOnGesture, { capture: true, passive: true });
let lastResizeMob = isMob();
window.addEventListener('resize', () => {
  const z = S.set.scale === '100%' ? 1 : parseInt(S.set.scale, 10) / 100;
  const mob = isMob();
  document.body.style.height = (z === 1 || mob) ? '' : (100 / z) + 'vh';
  document.body.style.width = (z === 1 || mob) ? '' : (100 / z) + 'vw';
  if (mob) { hideCursor(); document.querySelectorAll('.rcur.live').forEach((e) => e.remove()); }
  if (!mob && S.chatOpen) S.chatOpen = false;
  if (!mob && S.mobDetail) { S.mobDetail = false; if (S.screen === 'menu') return render(); }
  // スマホの新しい形のゲームは、縦と横で置き方が違うので、向きが変わったら描き直す(文字を打っている間は待つ)
  if (mpKey !== MOBUI.key() && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '')) { lastResizeMob = mob; return render(); }
  if (mob !== lastResizeMob) { lastResizeMob = mob; if (S.screen !== 'play' || online) render(); }
}, { passive: true });
window.addEventListener('mousedown', (e) => { if (e.button === 3 || e.button === 4) e.preventDefault(); });
window.addEventListener('mouseup', (e) => { if (e.button === 3) { e.preventDefault(); goBack(); } else if (e.button === 4) e.preventDefault(); });
// スワイプ・ピンチでの拡大縮小を無効にする(1 本指の操作・スクロールはそのまま残す)
['gesturestart', 'gesturechange', 'gestureend'].forEach((t) => document.addEventListener(t, (e) => e.preventDefault(), { passive: false }));
['touchstart', 'touchmove'].forEach((t) => document.addEventListener(t, (e) => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false }));
// 矢印キーで、押せる所を移る(Enter で押す)
function navMove(key) {
  const scope = [...document.querySelectorAll('.modal')].pop() || app; // いちばん上の窓の中だけ(QA PC-KEY-12)
  // 対局中は、盤のマス・線・札にも枠を移す(ゲームパッドの選択枠と同じ候補。Enter で押す。QA B2-KEY-01: ドット＆ボックス・ヘックスなどがキーボードだけでは打てなかった)
  if (scope === app && S.screen === 'play' && window.PADACT && $('#boardwrap')) return window.PADACT.commonAction({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[key]);
  const all = [...scope.querySelectorAll('button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([type=hidden])')].filter((x) => { const r = x.getBoundingClientRect(); return r.width > 2 && r.height > 2 && !x.closest('[hidden],[inert],.is-hidden') && !x.matches('.mback,.cutin,.switch[aria-hidden]'); });
  if (!all.length) return;
  let curEl = document.activeElement;
  if (!curEl || !all.includes(curEl)) { const pick = (S.sel && scope.querySelector(`[data-tile="${S.sel}"]`)) || scope.querySelector('[aria-pressed="true"][data-tile]') || all[0]; return focusNav(pick); }
  const a = curEl.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  const dir = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[key];
  // まず「その方向の帯の中(直交軸で重なる要素)」だけから一番近いものを探し、
  // 無い時だけ方向のコーン(横ずれが縦距離の1.5倍+24px以内)にあるものを探す。
  // これで、グリッドの上移動の途中で横のサイドバーへ飛ぶような幾何的におかしい移動を防ぐ。
  const horiz = dir[0] !== 0;
  let band = null, bandMain = Infinity, bandSide = Infinity, cone = null, coneScore = Infinity;
  for (const x of all) { if (x === curEl) continue; const r = x.getBoundingClientRect(), dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay;
    const main = dx * dir[0] + dy * dir[1]; if (main <= 4) continue; const side = Math.abs(dx * dir[1] + dy * dir[0]);
    const overlap = horiz ? (Math.max(a.top, r.top) <= Math.min(a.bottom, r.bottom) + 6) : (Math.max(a.left, r.left) <= Math.min(a.right, r.right) + 6);
    if (overlap) { if (main < bandMain || (main === bandMain && side < bandSide)) { band = x; bandMain = main; bandSide = side; } }
    else if (side <= main * 1.5 + 24) { const sc = main + side * 2.2; if (sc < coneScore) { coneScore = sc; cone = x; } } }
  const best = band || cone;
  if (best) focusNav(best);
}
function focusNav(el) {
  document.body.classList.add('gpnav');
  /* パッド側の選択枠(.gp-focus)が別の要素に残っていたら消す(枠が2つにならないように) */
  document.querySelectorAll('.gp-focus').forEach((e) => { if (e !== el) e.classList.remove('gp-focus'); });
  if (el.dataset.tile && S.screen === 'menu' && S.sel !== el.dataset.tile) { S.sel = el.dataset.tile; document.querySelectorAll('[data-tile]').forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.tile === S.sel))); const dt = $('.detail'); if (dt) dt.outerHTML = detail(); sfxHover(); }
  el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
// キーの名前。Alt・Shift+文字も名前に残す(QA PC-KEY-10: Alt+J・Shift+J を登録すると J だけで動いた)。
// Shift で打つ記号(! など)は配列で変わるので Shift を付けない
const keyOf = (e) => (e.ctrlKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.metaKey ? 'Meta+' : '') + (e.shiftKey && (e.key.length > 1 || e.ctrlKey || e.altKey || e.metaKey || /^[a-z]$/i.test(e.key)) ? 'Shift+' : '') + (e.key.length === 1 ? e.key.toUpperCase() : e.key);
// 同じキーをほかの操作で使っていたら、その操作の名前(QA PC-IN-03: 戻ると BGM に同じキーを登録できた)
function keyConflict(k, except) {
  for (const a in S.keys) if (a !== except && S.keys[a] === k) return KEYNAME[a] || a;
  try {
    if (typeof PADCFG !== 'undefined') for (const scope in PADCFG.cfg.kb) for (const a in PADCFG.cfg.kb[scope]) if (PADCFG.cfg.kb[scope][a] === k && `${scope}:${a}` !== except) {
      const rows = scope === 'common' ? PAD_COMMON : (PAD_GAMES[scope] || {}).rows || [];
      const r = rows.find((x) => x[0] === a);
      return `キーコンフィグ（ゲームパッド）の${scope === 'common' ? '' : (PAD_GAMES[scope] ? PAD_GAMES[scope].name + 'の' : '')}「${r ? r[1] : a}」`;
    }
  } catch (er) {}
  return '';
}
// 割り当てられないキー: 方向キー(選ぶ所の移動・盤の操作)・Space(ボタンを押す)・Tab(次へ)。Enter はチャットを送る時だけ
const keyReserved = (k, action) => /^(Shift\+)?(Arrow(Up|Down|Left|Right)|Tab| )$/.test(k) || (k === 'Enter' && action !== 'chat');
const textInput = (t) => !!(t && t.matches && t.matches('textarea, [contenteditable=""], [contenteditable="true"], input:not([type]), input[type=text], input[type=search], input[type=email], input[type=number], input[type=password], input[type=url], input[type=tel]'));
document.addEventListener('keydown', (e) => {
  if (e.isComposing || e.keyCode === 229) return; // 日本語の変換中は何もしない
  // Enter・Space を押したままにした時の繰り返しで、開いたばかりの確認のボタンまで押さない(QA KEY-01: 長押しで降参・全消去まで確定した)
  if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest && e.target.closest('button,[role=button],[role=switch]')) { e.preventDefault(); return; }
  if (passGateOn()) { if (e.key === 'Tab') { e.preventDefault(); const o = $('#passOk'); if (o) o.focus(); } else if (e.key !== 'Enter' && e.key !== ' ') e.preventDefault(); return; }
  if (S.rekey) {
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
    e.preventDefault();
    const a = S.rekey;
    // Esc・Tab は待つのをやめる(元のキーのまま。QA PC-KEY-11)
    if (e.key === 'Escape' || e.key === 'Tab') { S.rekey = null; render(); const b = $(`[data-rekey="${a}"]`); if (b) b.focus({ preventScroll: true }); return; }
    const nk = keyOf(e);
    if (keyReserved(nk, a)) return toast({ w: 'お知らせ', t: `${keyLabel(nk) === ' ' ? 'Space' : keyLabel(nk)} は割り当てられません` });
    const used = keyConflict(nk, a);
    if (used) return toast({ w: 'お知らせ', t: `${keyLabel(nk)} は${used}で使っています。ほかのキーを押してください` });
    S.keys[a] = nk; S.rekey = null; saveSet(); render(); const b = $(`[data-rekey="${a}"]`); if (b) b.focus({ preventScroll: true }); return;
  }
  if (ddOpen) {
    if (e.key === 'Escape') { e.preventDefault(); return ddClose(true); }
    if (/^Arrow(Up|Down)$/.test(e.key) || e.key === 'Home' || e.key === 'End') { e.preventDefault(); const o = [...document.querySelectorAll('.ddopt')]; let i = o.indexOf(document.activeElement); i = e.key === 'Home' ? 0 : e.key === 'End' ? o.length - 1 : i < 0 ? o.findIndex((x) => x.classList.contains('on')) : Math.max(0, Math.min(o.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))); if (o[i]) o[i].focus({ preventScroll: true }); return; }
    if (e.key === 'Tab') ddClose(false);
  }
  const k = keyOf(e), inInput = /INPUT|TEXTAREA/.test(e.target.tagName), textIn = textInput(e.target);
  // 名前などを打っている間は、文字のキーを近道に使わない(QA PC-KEY-09: 戻るを R にすると、名前に r が打てず画面が戻った)
  const typing = textIn && !e.ctrlKey && !e.altKey && !e.metaKey && e.key !== 'Escape' && !/^F\d+$/.test(e.key);
  const anyModal = !!(S.modal || $('#sheetwrap') || document.querySelector('.modal'));
  // ゲームパッドのキーコンフィグでこのゲームの操作に割り当てたキーは、ゲームの決まったキーより先(QA PC-KEY-07: ↑ をハードドロップにしても回転した)
  const padGameKey = !inInput && !anyModal && typeof PADCFG !== 'undefined' && (() => { try { const g = PADCFG.mapGame(PADCFG.currentGame()); const a = g && PADCFG.kbActionFor(g, k); return !!(a && !(PAD_KB_DEFAULTS[g] && PAD_KB_DEFAULTS[g][a] === k)); } catch (er) { return false; } })();
  if (padGameKey && k !== S.keys.back) return;
  // ルール・設定などの窓を開いている間は、盤を動かさない(QA PC-IN-01: ルールを開いたままスライドパズルが解けた)
  if(!inInput&&S.screen==='slidePlay'&&!anyModal&&slideGame.key(e.key)){e.preventDefault();return;}
  // 設定・ルール・確認の窓を開いている間は、Tab をその窓の中で回し、盤(落ち物・スライドなど)へキーを渡さない(QA 2026-12-04: 設定から Tab→Enter で後ろの「降参」が押せた・ルールを読む間に落ち物が動いた)
  const topBox = [...document.querySelectorAll('.modal .mbox')].pop();
  if (topBox && e.key === 'Tab') {
    const f = [...topBox.querySelectorAll('button:not([disabled]),[href],input:not([disabled]),select:not([disabled]),textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent && x.tabIndex >= 0);
    const i = f.indexOf(document.activeElement);
    if (!f.length) e.preventDefault();
    else if (i < 0 || (e.shiftKey ? i === 0 : i === f.length - 1)) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    return;
  }
  if(!inInput&&!topBox&&!S.modal&&bunyoGame.key(e.key)){e.preventDefault();return;}
  if(!inInput&&!topBox&&!S.modal&&pakurisGame.key(e.key)){e.preventDefault();return;}
  if (!typing && k === S.keys.back) { e.preventDefault(); return goBack(); }
  if (!typing && k === S.keys.full) { e.preventDefault(); S.set.win = S.set.win === '全画面' ? 'ウィンドウ' : '全画面'; saveSet(); setFullscreen(S.set.win === '全画面'); if (S.screen === 'settings') render(); return; }
  if (textIn) return;
  if (inInput && !/^Arrow(Up|Down)$/.test(e.key)) return;
  // ボタン(盤の外)を選んでいる時の Enter・Space はそのボタンを押す。Ctrl・Alt 付きの数字などは盤に渡さない(QA PC-IN-02: 「取り消し」「ルール」を選んで Enter で、入れた数が確定した)
  const onBtn = (e.key === 'Enter' || e.key === ' ') && document.activeElement && document.activeElement.matches && document.activeElement.matches('button,[role=button],[role=switch],a[href],input,select') && !document.activeElement.closest('#boardwrap');
  if (S.screen === 'play' && boardKey && !onBtn && !e.ctrlKey && !e.altKey && !e.metaKey && !anyModal && !cutOn() && boardKey(e)) { e.preventDefault(); return; }
  // 設定・確認の窓を開いている間は、待った(Ctrl+Z)などの対局のショートカットを効かせない(QA 2026-12-04)
  if (k === S.keys.undo && S.screen === 'play' && !topBox && !S.modal) { e.preventDefault(); const u = $('[data-undo]'); if (u && !u.disabled) doUndo(); return; }
  if (k === S.keys.bgm) { e.preventDefault(); return bgAct('toggle'); }
  if (k === S.keys.mute) { e.preventDefault(); return bgAct('mute'); }
  if (/^Arrow(Up|Down|Left|Right)$/.test(e.key) && !e.ctrlKey && !e.altKey && !(e.target.type === 'range')) { e.preventDefault(); return navMove(e.key); }
  if (k === S.keys.chat && $('#chatin') && (document.activeElement === document.body || !document.activeElement)) { e.preventDefault(); $('#chatin').focus(); }
});
document.addEventListener('fullscreenchange', () => { S.set.win = document.fullscreenElement ? '全画面' : 'ウィンドウ'; saveSet(); });
document.addEventListener('visibilitychange', () => {
  if (S.set.bgSound) return;
  const hide = document.hidden;
  try { if (AX) hide ? AX.suspend() : AX.resume(); if (window.SFXCTX) hide ? window.SFXCTX.suspend() : window.SFXCTX.resume(); } catch (e) {}
});

// ---------------------------------------------------------------- 音(カーソル音・チャットの音)
let hvT = 0, hvEl = null;
function sfxHover() {
  if (!S.set.sound || !S.set.hover || !AX || !transientAudio.allowed() || !(uiGain() > 0)) return; const now = performance.now(); if (now - hvT < 45) return; hvT = now;
  const t = AX.currentTime, o = transientAudio.track(AX.createOscillator()), g = AX.createGain(), f = AX.createBiquadFilter(); o.type = 'triangle'; o.frequency.setValueAtTime(1320, t); o.frequency.exponentialRampToValueAtTime(990, t + 0.035);
  f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 2; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * S.set.master / 100 * S.set.sfxVol / 100 + 0.0002, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
  o.connect(f); f.connect(g); g.connect(AX.destination); o.start(t); o.stop(t + 0.08);
}
document.addEventListener('pointerdown', (e) => { if (ddOpen && !e.target.closest('.dd')) ddClose(false); });
document.addEventListener('pointerdown', () => { try { AX = AX || new (window.AudioContext || window.webkitAudioContext)(); AX.resume(); } catch (e) {} }, { once: true });
// キーを押した時も、止まっている音を動かす(クリックの代わり)
document.addEventListener('keydown', () => { try { if (AX && AX.state === 'suspended') AX.resume(); if (window.SFXCTX && window.SFXCTX.state === 'suspended') window.SFXCTX.resume(); } catch (e) {} });
document.addEventListener('mouseover', (e) => { const b = e.target.closest && e.target.closest('button'); if (b === hvEl) return; hvEl = b; if (b && !b.disabled && !b.matches('.cell,.scell,.c4cell,.card,.cutin,.toast,.cd,.hk,.mine-cell')) sfxHover(); });
// 画面のボタンの音。ゲームを決めて設定へ進む時と、スタートの時だけ特別な音
const uiGain = () => S.set.master / 100 * S.set.sfxVol / 100;
// 全体か効果音の音量が 0 の時は、ごく小さい音も作らない(QA PC-AUDIO-04)
function uiCtx() { if (!S.set.sound || !transientAudio.allowed() || !(uiGain() > 0)) return null; try { AX = AX || new (window.AudioContext || window.webkitAudioContext)(); AX.resume(); return AX; } catch (e) { return null; } }
function note(ax, f, t, dur, vol, type = 'sine', to) {
  const o = transientAudio.track(ax.createOscillator()), g = ax.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * uiGain() + 0.0002, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ax.destination); o.start(t); o.stop(t + dur + 0.02);
}
function noise(ax, t, dur, vol, freq, q = 1.2) {
  const n = Math.max(1, Math.floor(ax.sampleRate * dur)), b = ax.createBuffer(1, n, ax.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = transientAudio.track(ax.createBufferSource()), f = ax.createBiquadFilter(), g = ax.createGain(); src.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * uiGain() + 0.0002, t + Math.min(0.004, dur / 3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(ax.destination); src.start(t); src.stop(t + dur + 0.01);
}
// 設定へ進む: 木の拍子木のあとに、上がる 2 音
function sfxGo() { const ax = uiCtx(); if (!ax) return; const t = ax.currentTime + 0.01; note(ax, 1400, t, 0.05, 0.18, 'triangle', 700); note(ax, 659, t + 0.03, 0.22, 0.2); note(ax, 988, t + 0.12, 0.34, 0.22); note(ax, 1976, t + 0.12, 0.3, 0.05); }
// スタート: 拍子木「カン」と、明るい和音が上がっていく
function sfxStart() { const ax = uiCtx(); if (!ax) return; const t = ax.currentTime + 0.01; noise(ax, t, 0.05, 0.5, 2400, 3); note(ax, 1175, t, 0.09, 0.22, 'triangle', 880); [523, 659, 784, 1047].forEach((f, i) => { note(ax, f, t + 0.08 + i * 0.075, 0.5 - i * 0.05, 0.17); note(ax, f * 2, t + 0.08 + i * 0.075, 0.3, 0.035); }); }
// カードを切る: 2 つの束をパラパラと噛み合わせて、最後にそろえる
// 駒が崩れる「ガラガラ」
function sfxCrumble() { const ax = uiCtx(); if (!ax) return; let t = ax.currentTime + 0.02; for (let i = 0; i < 9; i++) { noise(ax, t, 0.03, 0.22 + Math.random() * 0.15, 900 + Math.random() * 1600, 4); note(ax, 700 + Math.random() * 900, t, 0.05, 0.05, 'triangle'); t += 0.022 + Math.random() * 0.03; } noise(ax, t, 0.09, 0.1, 500, 0.8); }
// 札が落ちる「パラパラ」
function sfxCardsFall() { const ax = uiCtx(); if (!ax) return; let t = ax.currentTime + 0.02; for (let i = 0; i < 18; i++) { noise(ax, t, 0.02, 0.12 + Math.random() * 0.1, 3000 + Math.random() * 2500, 1.5); t += 0.025 + Math.random() * 0.03; } noise(ax, t, 0.08, 0.1, 1200, 0.8); }
function sfxShuffle() {
  const ax = uiCtx(); if (!ax) return; let t = ax.currentTime + 0.02;
  for (let k = 0; k < 1; k++) { for (let i = 0; i < 26; i++) { noise(ax, t, 0.016, 0.16 + Math.random() * 0.1, 2600 + Math.random() * 2200, 1.5); t += 0.021 - i * 0.0004 + Math.random() * 0.005; } noise(ax, t + 0.03, 0.14, 0.14, 1500, 0.7); t += 0.12; }
  noise(ax, t, 0.05, 0.3, 900, 1.2); noise(ax, t + 0.11, 0.05, 0.26, 800, 1.2);
}
function clickSound(b, d) {
  if (b.closest('#boardwrap') || b.closest('#acts') || b.matches('.cutin') || b.classList.contains('off')) return;
  // スタートの音: 共通の data-start と、独自の画面のゲームのスタート(data-munage-start・data-mine-start・data-slide-start など)。
  // 前は data-start だけで、胸毛などのスタートで鳴っていなかった(2026-12-02 ユーザーの指摘)
  if (d.start != null || Object.keys(d).some((k) => /^[a-z][a-zA-Z]*Start$/.test(k))) return sfxStart();
  if (d.next != null || (d.tile && S.sel === d.tile && (!isMob() || S.mobDetail))) return sfxGo();
  if (d.again != null || d.resume != null) return sfxStart();
  sfx.play(b.getAttribute('aria-label') === '戻る' || d.mclose != null || d.mback != null || d.sheetback != null ? 'BACK' : 'TAP');
}
function sfxPop(up) {
  if (!S.set.sound || !S.set.chatSnd || !transientAudio.allowed()) return;
  try {
    AX = AX || new (window.AudioContext || window.webkitAudioContext)(); AX.resume(); const t = AX.currentTime + 0.01, o = transientAudio.track(AX.createOscillator()), g = AX.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(up ? 420 : 980, t); o.frequency.exponentialRampToValueAtTime(up ? 1250 : 520, t + 0.075); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35 * S.set.master / 100 * S.set.sfxVol / 100 + 0.0002, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
    o.connect(g); g.connect(AX.destination); o.start(t); o.stop(t + 0.16);
  } catch (e) {}
}

// ---------------------------------------------------------------- 通知(右上。クリックで消える・払うと飛んでいく)
let tt; const toastEl = $('#toast');
function toast(m) {
  if (m.chat && !S.set.notify) return;
  toastEl.style.transition = 'none'; toastEl.style.transform = '';
  toastEl.classList.toggle('chat-toast', !!m.chat);
  toastEl.classList.remove('chat-pop');
  const badge = m.chat ? '<span class="chat-toast-badge">💬 チャット</span>' : '';
  toastEl.innerHTML = `<small>${badge}${esc(m.w)}</small><div class="toast-body">${m.s != null ? stamp(m.s) : esc(m.t)}</div>`;
  toastEl.hidden = false;
  if (m.chat) { void toastEl.offsetWidth; toastEl.classList.add('chat-pop'); }
  clearTimeout(tt); tt = setTimeout(toastHide, m.chat ? 5200 : 3000);
}
let drag = null; const toastHide = () => { toastEl.hidden = true; toastEl.style.transition = 'none'; toastEl.style.transform = ''; };
toastEl.addEventListener('pointerdown', (e) => { toastEl.setPointerCapture(e.pointerId); clearTimeout(tt); toastEl.style.transition = 'none'; drag = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, vx: 0, vy: 0, t: performance.now(), moved: false }; });
toastEl.addEventListener('pointermove', (e) => {
  if (!drag) return; const now = performance.now(), nx = e.clientX - drag.x, ny = e.clientY - drag.y, dt = Math.max(1, now - drag.t);
  drag.vx = 0.6 * drag.vx + 0.4 * (nx - drag.dx) / dt; drag.vy = 0.6 * drag.vy + 0.4 * (ny - drag.dy) / dt; drag.dx = nx; drag.dy = ny; drag.t = now; if (Math.hypot(nx, ny) > 5) drag.moved = true;
  toastEl.style.transform = `translate(${nx}px,${ny}px) rotate(${nx * 0.05}deg)`;
});
toastEl.addEventListener('pointerup', () => {
  const d = drag; drag = null; if (!d) return; if (!d.moved) return toastHide();
  const sp = Math.hypot(d.vx, d.vy), far = Math.hypot(d.dx, d.dy);
  if (sp < 0.45 && far < 140) { toastEl.style.transition = 'transform .38s cubic-bezier(.3,1.6,.5,1)'; toastEl.style.transform = ''; tt = setTimeout(toastHide, 2000); return; }
  let x = d.dx, y = d.dy, vx = d.vx * 16, vy = d.vy * 16, r = d.dx * 0.05; if (sp < 0.45) { vx = d.dx / far * 14; vy = d.dy / far * 14; } const vr = vx * 0.7;
  const step = () => { vy += 1.1; x += vx; y += vy; r += vr; toastEl.style.transform = `translate(${x}px,${y}px) rotate(${r}deg)`; if (Math.abs(x) > innerWidth || y > innerHeight || y < -innerHeight) toastHide(); else requestAnimationFrame(step); };
  requestAnimationFrame(step);
});
toastEl.addEventListener('pointercancel', () => { drag = null; toastHide(); });

// ---------------------------------------------------------------- 起動
(async () => {
  try {
    if (window.history && history.state && history.state.asobiGuard) {
      try { history.replaceState(null, ''); } catch (e) {}
    }
    // 一覧は、前もって書き出した js/catalog.js でメニューをすぐ出す。規則の側が読めたら比べて、違えばそちらに差し替える
    const real = callW('catalogJson'), quick = window.__CATALOG;
    if (quick) real.then((r) => { if (r === quick) return; const now = JSON.parse(r), ids = new Set(JSON.parse(quick).map((g) => g.id)); CAT = catFix(now).concat(CAT.filter((g) => !ids.has(g.id))); if (/^(menu|records)$/.test(S.screen) && !S.modal && !$('#sheetwrap')) render(); },
      (e) => { app.innerHTML = `<div class="empty">読み込みに失敗しました: ${esc(e.message)}</div>`; LD.end(); });
    const [catalog] = await Promise.all([quick || real, window.rouletteReady]);
    CAT = catFix(JSON.parse(catalog));
    document.title = APP_NAME;
    CAT.push({id:'slide',name:'スライドパズル',intro:'1枚の絵をそろえよう。',players:'1〜6人',category:'BOARD',options:[]});
    CAT.push({id:'bunyo',name:'ぶにょぶにょ',intro:'同じ色を4個つなげて消そう。',players:'1〜4人',category:'BOARD',options:[]});
    CAT.push({id:'pakuris',name:'パクリス',intro:'ブロックをそろえて消そう。',players:'1〜4人',category:'BOARD',options:[]});
    CAT.push({id:'mine',name:'マインスイーパー',intro:'協力して地雷を避けるか、同じ配置でクリアを競おう。',players:'1〜6人',category:'BOARD',options:[]});
    CAT.push({id:'mineVersus',name:'マインスイーパー（対戦）',intro:'同じ配置で競い、ポイントを使って相手を妨害しよう。',players:'2〜6人',category:'BOARD',options:[]});
    CAT.push({id:'bozu',name:'坊主めくり',intro:'4つの山から札を引き、持ち札の数を競おう。',players:'1〜6人',category:'CARD',options:[]});
    CAT.push({id:'munage',name:'胸毛絶体絶命',intro:'大砲の中の胸毛のおっさん。順にボタンを押し、点火スイッチを押した人が飛ばしてしまう。',players:'2〜6人',category:'BOARD',options:[]});
    CAT.push({id:'wolf',name:'人狼',intro:'話し合いと投票で、村に潜む人狼を探そう。',players:'3〜6人',category:'BOARD',options:[]});
    sfx.enabled = S.set.sound;
    if (window.__DEMO__) {
      if (S.theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.dataset.theme = S.theme;
      const loadScript = (src) => new Promise((ok, ng) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = ng; document.head.appendChild(s); });
      await loadScript('js/rule-demo-data.js');
      await loadScript('js/rule-demo-runner.js');
      return;
    }
    S.screen = store.get('firstDone', false) ? 'menu' : 'first';
    render();
    // プレイ中にリロードした時は、元の画面に戻る
    {
      let room = null, playId = null;
      try { room = sessionStorage.getItem('asobi-fb-room'); playId = sessionStorage.getItem('asobi-play'); } catch (e) {}
      if (room && typeof tryRejoinRoom === 'function') tryRejoinRoom();
      else if (playId) { const s = store.get('saved', []).find((x) => x.id === playId); if (s) await resume(s).catch(() => {}); }
    }
    LD.booted();
    whenIdle(warmFonts, 100); whenIdle(loadRuleSteps, 2500);
    sfx.init();
    // 起動してすぐ BGM を流す(exe はクリックを待たずに鳴る。ブラウザでは最初のクリックで鳴り始める)
    try { bgCtx(true); } catch (e) {}
    // exe: ウィンドウ・タスクバーの × では、確認を出してから終わる(受け取ったことを先に知らせる。知らせが無ければ exe 側で閉じる)
    if (window.__TAURI__ && window.__TAURI__.event) window.__TAURI__.event.listen('asobi-close', () => { window.__TAURI__.core.invoke('close_ack').catch(() => {}); sfx.play('TAP'); askQuitApp(); });
    if (S.set.win === '全画面') setFullscreen(true);
  } catch (e) { app.innerHTML = `<div class="empty">読み込みに失敗しました: ${esc(e.message)}</div>`; LD.end(); }
})();

// ---- スマホの下から出る詳細(ゲーム説明)シート: 中を動かしても後ろのメニューを動かさない／横棒を下へ引くと閉じる
(() => {
  let t0 = null; // { y, drag, sheet, last, lastT, v }
  const openSheet = () => { const d = document.querySelector('.detail.open'); return d && getComputedStyle(d).position === 'fixed' ? d : null; };
  const scrollerOf = (el, sheet) => {
    for (let n = el; n && n !== sheet.parentNode; n = n.parentElement) {
      if (n.nodeType !== 1) continue;
      const oy = getComputedStyle(n).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight + 1) return n;
      if (n === sheet) break;
    }
    return null;
  };
  document.addEventListener('touchstart', (e) => {
    const sheet = openSheet(); if (!sheet || e.touches.length !== 1) { t0 = null; return; }
    const tgt = e.target;
    if (!sheet.contains(tgt) && !tgt.closest('.detail-backdrop')) { t0 = null; return; }
    const drag = sheet.contains(tgt) && !!tgt.closest('.detail-mobhd') && !tgt.closest('button');
    t0 = { y: e.touches[0].clientY, drag, sheet, moved: 0, last: e.touches[0].clientY, lastT: performance.now(), v: 0 };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!t0) return;
    const y = e.touches[0].clientY, dy = y - t0.y;
    if (t0.drag) {
      e.preventDefault();
      const now = performance.now(); t0.v = (y - t0.last) / Math.max(1, now - t0.lastT); t0.last = y; t0.lastT = now;
      t0.moved = Math.max(0, dy);
      t0.sheet.style.transition = 'none';
      t0.sheet.style.transform = `translateY(${t0.moved}px)`;
      return;
    }
    // シートの中で動かせる所が端まで来た・動かせない所・背景の暗い所 → 後ろへ伝えない
    const sc = t0.sheet.contains(e.target) ? scrollerOf(e.target, t0.sheet) : null;
    const step = y - (t0.prevY == null ? t0.y : t0.prevY); t0.prevY = y;
    if (!sc || (step > 0 && sc.scrollTop <= 0) || (step < 0 && sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 1)) e.preventDefault();
  }, { passive: false });
  const end = () => {
    if (!t0) return;
    const { sheet, drag, moved, v } = t0; t0 = null;
    if (!drag) return;
    const close = moved > Math.min(120, sheet.offsetHeight * 0.25) || (v > 0.6 && moved > 20);
    sheet.style.transition = 'transform .2s cubic-bezier(.22,.85,.32,1)';
    if (close) {
      sheet.style.transform = 'translateY(105%)';
      const bd = document.querySelector('.detail-backdrop'); if (bd) { bd.style.transition = 'opacity .2s'; bd.style.opacity = '0'; }
      setTimeout(() => { sheet.style.transition = ''; sheet.style.transform = ''; if (S.mobDetail) { S.mobDetail = false; render(); } }, 200);
    } else {
      sheet.style.transform = '';
      setTimeout(() => { sheet.style.transition = ''; }, 220);
    }
  };
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', end, { passive: true });
})();
