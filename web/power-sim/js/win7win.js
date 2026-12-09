/* 保存・読込モーダルとマルチプレイのボックスを、設定・マニュアルと同じ
 * Windows 7 風ウィンドウとして扱うための小物(全号機共通に使える)。
 * - 見た目は css/setwin.css 側(#saveModal / #mpRoot .mp-box)。
 * - ここでは「タイトル帯ドラッグで動かせる」と、マルチプレイの入室・終了
 *   ボックスへの右上の閉じるボタン(実物のキャプションボタン)だけを足す。
 * - 機能そのもの(保存・読込、部屋作成・参加)は既存の js/app.js /
 *   js/multiplayer.js のまま一切触らない。 */
(function () {
  "use strict";
  var $ = function (q, r) { return (r || document).querySelector(q); };

  function effScale(el) {
    if (!el || !el.offsetWidth) return 1;
    var r = el.getBoundingClientRect();
    return r.width / el.offsetWidth || 1;
  }

  /* タイトル帯(handle)を掴んで box を動かす。box は flex で中央に置かれて
   * いるので、position:relative の left/top オフセットでずらす。 */
  function makeDraggable(box, handle, ignoreSel) {
    if (!box || !handle || handle._w7drag) return;
    handle._w7drag = true;
    handle.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      if (ignoreSel && e.target.closest && e.target.closest(ignoreSel)) return;
      var k = effScale(box);
      var sx = e.clientX, sy = e.clientY;
      var ox = parseFloat(box.style.left) || 0, oy = parseFloat(box.style.top) || 0;
      box.style.position = "relative";
      function mv(ev) {
        box.style.left = (ox + (ev.clientX - sx) / k) + "px";
        box.style.top = (oy + (ev.clientY - sy) / k) + "px";
      }
      function up() {
        window.removeEventListener("pointermove", mv);
        window.removeEventListener("pointerup", up);
      }
      window.addEventListener("pointermove", mv);
      window.addEventListener("pointerup", up);
      e.preventDefault();
    });
  }

  function enhanceSave() {
    var m = $("#saveModal");
    if (!m || m._w7done) return;
    var box = $(".box", m), ttl = $(".pttl", box);
    if (!box || !ttl) return;
    m._w7done = true;
    makeDraggable(box, ttl, "button");
  }

  function enhanceMpBox(ovId, closeBtnId) {
    var ov = document.getElementById(ovId);
    if (!ov) return;
    var box = $(".mp-box", ov);
    if (!box) return;
    var h2 = $("h2", box);
    if (h2) makeDraggable(box, h2, "button");
    if (closeBtnId && !$(".w7m-cls", box)) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "w7m-cls"; b.textContent = "×";
      b.title = "閉じる"; b.setAttribute("aria-label", "閉じる");
      b.addEventListener("click", function () {
        var c = document.getElementById(closeBtnId);
        if (c) c.click();
      });
      box.appendChild(b);
    }
  }

  function enhanceMp() {
    enhanceMpBox("mpEntry", "mpEntryClose");
    enhanceMpBox("mpLobby", null);          // ロビーは「出る/解散」が操作なので × は付けない
    enhanceMpBox("mpEnded", "mpEndedClose");
  }

  function start() {
    enhanceSave();
    enhanceMp();
    // マルチプレイの UI は js/multiplayer.js の初期化で作られるため、少し待って再試行する
    var n = 0;
    var t = setInterval(function () {
      enhanceMp();
      if (document.getElementById("mpEntry") || ++n > 20) clearInterval(t);
    }, 250);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
