/* 手順書の窓の中での表示: 窓の幅に合わせて頁を縮める・ほかの綴りの頁は別の窓で開く */
(function () {
  function fit() { if (!document.body || !document.documentElement.clientWidth) return;   /* 窓を最小化した時(幅 0)は触らない */ document.body.style.zoom = Math.min(1.4, document.documentElement.clientWidth / (793.7 + 24)); }
  addEventListener("DOMContentLoaded", fit); addEventListener("resize", fit);
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-book]"); if (!a) return;
    var W; try { W = parent !== window && parent.PPSManWin; } catch (x) {}
    if (!W || !W.openAt) return;
    e.preventDefault(); W.openAt(a.dataset.book, a.getAttribute("href").split("#")[1] || "");
  });
})();
