/* 立体の盤(js/boards/table3d.mjs と t3-*.mjs)のつなぎ。window.RENDER の 2D の描き方を包み、立体が使える時はそちらで描く。
 * 使えない時(WebGL が無い・読み込めない)は、今までの 2D の盤のまま。?no3d を付けて開くと、いつも 2D。 */
(() => {
  const SCENES = { shogi: 'shogi', chess: 'chess', checkers: 'chess', reversi: 'stones', go: 'stones', gomoku: 'stones', morris: 'stones', backgammon: 'backgammon', quarto: 'quarto', mancala: 'mancala', life: 'life', yacht: 'yacht', ludo: 'ludo', liarsdice: 'liars', hitblow: 'hit', c4: 'connect', hex: 'hex', chinese: 'chinese', hare: 'hare', quoridor: 'quoridor', geister: 'geister', dots: 'dots', pegsolitaire: 'peg', mahjong: 'mahjong', chinchiro: 'chinchiro', blokus: 'blokus' };
  const mods = {}, state = {}, off = /[?&]no3d\b/.test(location.search); let away = 0, core = null, bad = off;
  const load = (k) => state[k] || (state[k] = Promise.all([import('./table3d.mjs'), import(`./t3-${SCENES[k]}.mjs`)]).then(async ([t, m]) => { core = t; const v = typeof view !== 'undefined' && view && view.board; await Promise.all((m.defs ? m.defs(k, v) : [m.defOf((v && v.w) || 9)]).map((d) => t.ready(d))); if (t.failed()) throw new Error('3D'); mods[k] = m; }).catch((e) => { console.warn('[t3]', k, e && e.message); state[k] = null; mods[k] = null; bad = true; }));
  const wrap = (k, flat) => (b, A) => {
    if (bad || (core && core.failed())) return flat(b, A);
    if (mods[k]) { try { if (mods[k].render(b, A) !== false) return; } catch (e) { console.warn('[t3]', k, e); bad = true; core.leave(); } return flat(b, A); }
    load(k).then(() => { if (S.screen === 'play' && view && view.board && view.board.kind === k) drawPlay(true); }); A.board('<div class="t3view wait"></div>', () => {});
  };
  for (const k of Object.keys(SCENES)) if (window.RENDER[k]) window.RENDER[k] = wrap(k, window.RENDER[k]);
  // wrap = 後から読まれる 2D の描き方(mancala.mjs)を包む時に使う
  window.T3D = { wrap, leave: () => { away++; if (core) core.leave(); }, away: () => away /* 対局の画面を離れた回数。同じ間の次の対局は「もう一度」(平らな盤が、前の対局の駒を片づける所から始めるのに使う) */, lead: () => (typeof S !== 'undefined' && S.set.cutin && !S.set.reduce ? 400 : 0) + (typeof LD !== 'undefined' && LD.on && typeof online !== 'undefined' && online ? 780 : 0) /* 「対局開始」の帯が出るまでの間(app.js の enterPlay。盤が見えてから 400ms)。始めの動きは、これに帯の長さを足して始める。通信対戦は、読み込み画面が出ている間も時計が進むので、その分も待つ */, warm: (kind) => { if (!bad && SCENES[kind]) load(kind); }, on: (kind) => !!mods[kind] && !bad, aim: (kind, mv) => (mods[kind] && !bad && mods[kind].aim ? mods[kind].aim(mv) : null), get core() { return core; } };
})();
