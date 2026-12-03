// 新規9ゲームの盤面が、ピースの形や役の評価などコアの定義をそのまま使うための読み込み(CSP のため index.html から外出し)
try {
  const [blokus, quoridor, battleship, chinchiro] = await Promise.all([
    import('../core/games/blokus.mjs'),
    import('../core/games/quoridor.mjs'),
    import('../core/games/battleship.mjs'),
    import('../core/games/chinchiro.mjs'),
  ]);
  window.__nineCore = { blokus, quoridor, battleship, chinchiro };
} catch (e) {
  console.warn('[nine] core helpers', e);
}
