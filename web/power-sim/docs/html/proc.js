/* 手順書の窓の中での表示: 窓の幅に合わせて頁を縮める・ほかの綴りの頁は別の窓で開く・確認の欄のチェック */
(function () {
  function fit() { if (!document.body || !document.documentElement.clientWidth) return;   /* 窓を最小化した時(幅 0)は触らない */ document.body.style.zoom = Math.min(1.4, document.documentElement.clientWidth / (793.7 + 24)); }
  addEventListener("DOMContentLoaded", fit); addEventListener("resize", fit);
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-book]"); if (!a) return;
    var W; try { W = parent !== window && parent.PPSManWin; } catch (x) {}
    if (!W || !W.openAt) return;
    e.preventDefault(); W.openAt(a.dataset.book, a.getAttribute("href").split("#")[1] || "");
  });

  /* 確認の欄。印の番号は「手順の id-その手順の中の何番目」(日本語版・英語版・スマホの manual/ で同じ)。覚える所は開いた画面の PPSChecks(js/manuals.js) */
  addEventListener("DOMContentLoaded", function () {
    var C = null, P = null, unit = (/-([a-z0-9]+?)(?:-en)?\.html$/.exec(location.pathname) || [])[1], box = [], step = "", n = 0;
    try { P = parent !== window ? parent : null; C = P && P.PPSChecks; } catch (x) {}
    if (!C || !unit) return;
    document.querySelectorAll("tr.s[id],i.ck").forEach(function (e) {
      if (e.tagName === "TR") { step = e.id; n = 0; return; }
      var td = e.parentNode; e.dataset.k = step + "-" + ++n; box.push(e);
      td.className = "ckc"; td.tabIndex = 0; td.setAttribute("role", "checkbox");
    });
    if (!box.length) return;
    function draw() { var m = C.get(unit); box.forEach(function (e) { var on = !!m[e.dataset.k]; e.classList.toggle("on", on); e.parentNode.setAttribute("aria-checked", on); }); Object.keys(cl).forEach(function (id) { cl[id].hidden = !cl[id]._k.some(function (k) { return m[k]; }); }); }
    function tap(td) { var e = td.querySelector(".ck"); C.set(unit, [e.dataset.k], !e.classList.contains("on")); }
    document.addEventListener("click", function (e) { var td = e.target.closest(".ckc"); if (td) tap(td); });
    document.addEventListener("keydown", function (e) { if (e.key === " " && e.target.classList.contains("ckc")) { e.preventDefault(); tap(e.target); } });
    // 付いている文書だけ、頁の右上に「チェックを消す」を出す(文書ごと)
    var en = document.documentElement.lang === "en", cl = {};
    box.forEach(function (e) {
      var id = e.dataset.k.replace(/-\d+-\d+$/, ""), pg = document.getElementById(id), h = pg && pg.querySelector(".hd"), b = cl[id]; if (!h) return;
      if (!b) { b = cl[id] = document.createElement("button"); b.type = "button"; b.className = "ckx"; h.parentNode.appendChild(b); b._k = []; }
      b._k.push(e.dataset.k);
    });
    function name(b, sure) { clearTimeout(b._t); b._s = sure; b.textContent = sure ? (en ? "Click again to clear all" : "もう一度押すと全部消す") : (en ? "Clear checks" : "チェックを消す"); if (sure) b._t = setTimeout(name, 4000, b, false); }
    Object.keys(cl).forEach(function (id) { var b = cl[id]; name(b, false); b.addEventListener("click", function () { if (!b._s) { name(b, true); return; } name(b, false); C.set(unit, b._k, false); }); });
    P.addEventListener("pps-checks", draw); addEventListener("pagehide", function () { P.removeEventListener("pps-checks", draw); });
    draw();
  });
})();
