/* 画面の様子を印(クラス)にして付ける部品。CSS の :has() の代わり(2026-12-29、「アニメーションが重すぎ」の直し)。
   `.stage:has(…)` や `.play-screen:has(…)` のように大きい入れ物に :has() を付けると、盤の中の札 1 枚・絵の線 1 本が変わるたびに、
   画面全体の見た目を計算し直し、机と布まで塗り直していた。大きい入れ物の様子は、ここに 1 行足して印で見分ける。
   h-… の印は、html(画面全体)・.play-screen(対局画面)・.tw(札の卓)に付く。盤を書いた直後に MARKS() を呼ぶ(ほかの所で変わった時は、描く前に自分で気づいて付け直す) */
window.MARKS = (() => {
  const H = document.documentElement;
  const ROOT = [['h-play', '.play-screen'], ['h-fit', '.screen.fit'], ['h-mph', '.mp-h'], ['h-bgs', '#bgs:not([hidden])'], ['h-result', '.resultlayer:not([hidden])']];
  const PLAY = [['h-rq', '.rq-layout'], ['h-spin', '.rq-layout.is-spinning'], ['h-note', '.sidenote:not(.custom)'], ['h-flat', '.tw.nohand,.felt-table,.rq-layout'], ['h-pk', '.tw.pk'], ['h-nohand', '.mp-scene.nohand'], ['h-mine', '.mine-stage,.mine-duel'], ['h-review', '.resultlayer.review'], ['h-ship', '#boardwrap.k-battleship'], ['h-blokus', '#boardwrap.k-blokus'], ['h-lf', '.side .lf-side']];
  const TW = [['h-tl', '.ms-tl'], ['h-t', '.ms-t'], ['h-comm', '.comm']];
  const put = (e, list) => { for (const [k, q] of list) { const v = !!e.querySelector(q); if (e.classList.contains(k) !== v) e.classList.toggle(k, v); } };
  function run() { put(H, ROOT); const p = document.querySelector('.play-screen'); if (!p) return; put(p, PLAY); p.querySelectorAll('.tw').forEach((e) => put(e, TW)); }
  // 絵の中(SVG)だけが変わった時は、見なくてよい
  new MutationObserver((l) => { if (l.some((m) => !(m.target instanceof SVGElement))) run(); }).observe(H, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  return run;
})();
