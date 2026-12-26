/* 指令卓の「取扱」の中での表示: 欄の幅に合わせて頁を縮める・ほかの綴りの頁は親に頼んで開く */
(function () {
  function fit() { if (!document.body) return; document.body.style.zoom = Math.min(1.4, document.documentElement.clientWidth / (793.7 + 24)); }
  addEventListener("DOMContentLoaded", fit); addEventListener("resize", fit);
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]"); if (!a) return; var id = a.getAttribute("href").split("#")[1] || "";
    if (a.dataset.book && parent !== window) { e.preventDefault(); parent.postMessage({ rsDoc: a.dataset.book, id: id }, "*"); return; }
    var t = !a.dataset.book && id && document.getElementById(id); if (t) { e.preventDefault(); t.scrollIntoView(); }
  });
  addEventListener("message", function (e) { var t = e.source === parent && e.data && e.data.rsGo && document.getElementById(e.data.rsGo); if (t) t.scrollIntoView(); });
})();
