/* 原子炉の緊急停止ボタン(1号機 AZ-5・2号機 トリップ・3号機 スクラム)の赤い透明なカバー。見た目は css/azcover.css。
 * 2026-12-07 ユーザーの指示: 1号機のカバーを本物のカバーにし、2・3号機もそろえる。
 * PPCover(guard, onClick): guard = .azguard の要素。onClick を渡すと、カバーを押した時に呼ぶ(動いている途中は呼ばない)。
 * 戻り値の set(open) で、開いている/閉じているを伝える。前と変わった時だけ開く・閉じる動き(読み込みの最初・隠れたページは動かさない)。 */
(function () {
  "use strict";
  window.PPCover = function (guard, onClick) {
    var c = guard.querySelector(".azcover"), st = null;
    // 皿の形にする部品(下の壁・縁)が無いページでも足す
    ["azc-bot", "azc-rim"].forEach(function (k) { if (!c.querySelector("." + k)) { var d = document.createElement("div"); d.className = k; c.appendChild(d); } });
    function busy() { return guard.classList.contains("opening") || guard.classList.contains("closing"); }
    if (onClick) c.addEventListener("click", function () { if (!busy()) onClick(); });
    c.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); c.click(); } });
    function set(open) {
      open = !!open; if (st === open) return;
      var first = st == null; st = open;
      guard.classList.remove("opening", "closing");
      if (first || document.hidden) { guard.classList.toggle("open", open); return; }
      guard.classList.remove("open"); void c.offsetWidth; guard.classList.add(open ? "opening" : "closing");
      if (window.RbmkSound && RbmkSound.cover) RbmkSound.cover(open);
      c.addEventListener("animationend", function f() { c.removeEventListener("animationend", f); if (st !== open) return; guard.classList.remove("opening", "closing"); guard.classList.toggle("open", open); });
    }
    return { set: set, busy: busy };
  };
})();
