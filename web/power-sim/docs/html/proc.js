/* 手順書の窓の中での表示: 窓の幅に合わせて頁を縮める・ほかの綴りの頁は別の窓で開く・見ていた所を覚えておく */
(function () {
  // 見ていた所 = 何枚目の頁の、上から何割の所か。窓を閉じて開き直す・最小化・大きさや言語の変更・画面の読み直しの後も同じ所を出す(2026-12-26 ユーザーの指示)
  var KEY = "pps-man-spot:" + location.pathname.split("/").pop().replace(/(-en)?\.html$/, ""), at = null, timer = 0;
  function seen() { return document.body && document.documentElement.clientWidth > 0 && document.documentElement.clientHeight > 0; }   // 窓を最小化している間は幅が 0
  function pages() { return [].slice.call(document.querySelectorAll(".page")); }
  function look() {
    if (!seen()) return;
    var P = pages(), i = 0, r;
    P.forEach(function (p, n) { if (p.getBoundingClientRect().top <= 1) i = n; });
    if (!P[i] || !(r = P[i].getBoundingClientRect()).height) return;
    at = { i: i, f: +((-r.top) / r.height).toFixed(4) };
  }
  function keep() { clearTimeout(timer); timer = 0; if (at) try { localStorage.setItem(KEY, JSON.stringify(at)); } catch (e) {} }
  function go() {
    var P = pages(), p = at && P[Math.min(at.i, P.length - 1)]; if (!p || !seen()) return;
    var r = p.getBoundingClientRect(); scrollBy({ top: r.top + at.f * r.height, behavior: "instant" });
  }
  function fit() { if (!seen()) return; document.body.style.zoom = Math.min(1.4, document.documentElement.clientWidth / (793.7 + 24)); go(); }
  addEventListener("DOMContentLoaded", function () {
    if (location.hash.length > 1) { fit(); return; }   // 頁を指して開いた時は、その頁
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && s.i >= 0 && isFinite(s.f)) at = { i: s.i | 0, f: +s.f }; } catch (e) {}
    fit();
  });
  addEventListener("load", function () { if (location.hash.length > 1) look(); else go(); });
  addEventListener("resize", fit);
  addEventListener("scroll", function () { look(); if (!timer) timer = setTimeout(keep, 200); }, { passive: true });
  addEventListener("pagehide", keep);
  // 「確認」の欄: 押すとチェックが付き、もう一度押すと消える。覚えるのは盤のページ(js/manwin.js の PPSManChk)
  var DOC = location.pathname.split("/").pop().replace(/(-en)?\.html$/, ""), CKS = [];
  function store() { try { return parent !== window && parent.PPSManChk; } catch (e) { return null; } }
  function drawChk() {
    var S = store(); if (!S) return; var L = S.list(DOC);
    CKS.forEach(function (b, i) { var on = L.indexOf(i) >= 0; if (b._on === on) return; b._on = on; b.classList.toggle("on", on); b.setAttribute("aria-checked", on ? "true" : "false"); });
    CLR.forEach(function (c) { c.b.hidden = !c.i.some(function (i) { return L.indexOf(i) >= 0; }); });
  }
  // チェックが付いている文書だけ、頁の右上に「チェックを消す」を出す。2 回押すと、その文書の分を全部消す
  var CLR = [];
  function clr(pg) {
    var c = { b: document.createElement("button"), i: [] }, en = document.documentElement.lang === "en", t = 0, sure = false;
    function name(s) { clearTimeout(t); sure = s; c.b.textContent = s ? (en ? "Click again to clear all" : "もう一度押すと全部消す") : (en ? "Clear checks" : "チェックを消す"); if (s) t = setTimeout(name, 4000, false); }
    c.b.type = "button"; c.b.className = "ckx"; c.b.hidden = true; name(false); pg.querySelector(".hd").parentNode.appendChild(c.b); CLR.push(c);
    c.b.addEventListener("click", function () { if (!sure) { name(true); return; } name(false); var S = store(); if (S) S.press(DOC, c.i.join("."), false); });
    return c;
  }
  function press(b) { var i = CKS.indexOf(b), S = store(); if (i >= 0 && S) S.press(DOC, i); }
  window.PPSChkDraw = drawChk;
  addEventListener("DOMContentLoaded", function () {
    if (!store()) return;
    CKS = [].slice.call(document.querySelectorAll("i.ck"));
    CKS.forEach(function (b) { b.setAttribute("role", "checkbox"); b.tabIndex = 0; b.parentNode.classList.add("ckc"); });
    var cur = null, n = 0; pages().forEach(function (p) { if (p.id) cur = null; [].forEach.call(p.querySelectorAll("i.ck"), function () { if (!cur) cur = clr(p); cur.i.push(n++); }); });
    drawChk();
  });
  document.addEventListener("keydown", function (e) { if (e.key === " " && e.target.matches && e.target.matches("i.ck")) { e.preventDefault(); press(e.target); } });
  document.addEventListener("click", function (e) {
    var c = e.target.closest && e.target.closest(".ckc"); if (c) { press(c.querySelector("i.ck")); return; }
    var a = e.target.closest && e.target.closest("a[data-book]"); if (!a) return;
    var W; try { W = parent !== window && parent.PPSManWin; } catch (x) {}
    if (!W || !W.openAt) return;
    e.preventDefault(); W.openAt(a.dataset.book, a.getAttribute("href").split("#")[1] || "");
  });
})();
