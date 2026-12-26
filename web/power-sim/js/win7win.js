/* 保存・読込とマルチプレイの箱を、設定・マニュアルと同じ Windows 7 風の窓に組み直す(全号機)。
 * - 見た目は css/win7frame.css(枠・題名・右上のボタン)と css/setwin.css(中身)。
 * - ここでは、箱を「題名の帯 .w7m-tb」と「中身 .w7m-cl」に分け、帯で動かせるようにし、右上に閉じるボタンを付ける。
 * - 部品の id と動き(保存・読込、部屋の作成・参加)は、各号機の js と js/multiplayer.js のまま。 */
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
        // ガラスの光の筋は画面に固定(窓だけが滑る)
        box.style.setProperty("--gx", -parseFloat(box.style.left) + "px"); box.style.setProperty("--gy", -parseFloat(box.style.top) + "px");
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

  function closeName() {
    var l = (document.documentElement.getAttribute("data-plang") || document.documentElement.lang || "ja").toLowerCase();
    return l.indexOf("ja") === 0 ? "閉じる" : l.indexOf("ru") === 0 ? "Закрыть" : "Close";
  }
  function capName(btn) { btn.title = closeName(); btn.setAttribute("aria-label", btn.title); }

  /* box の最初の子(題名)を帯にし、残りを中身の箱へ移す。cls は閉じるボタン(無ければ付けない) */
  function frame(box, bar, cls) {
    var cl = document.createElement("div"); cl.className = "w7m-cl";
    while (bar.nextSibling) cl.appendChild(bar.nextSibling);
    box.appendChild(cl);
    for (var i = 0; i < 4; i++) { var g = document.createElement("i"); g.className = "w7-g"; box.insertBefore(g, bar); }   // すりガラスの 4 辺
    box.classList.add("w7m"); bar.classList.add("w7m-tb"); bar.removeAttribute("style");
    if (bar.firstElementChild) bar.firstElementChild.classList.add("w7m-tt");
    if (cls) {
      var cap = document.createElement("span"); cap.className = "w7-cap";
      cls.className = "w7-cls nosq"; cls.type = "button"; cls.innerHTML = "<i></i>"; cls.setAttribute("data-nolang", ""); capName(cls);
      cap.appendChild(cls); bar.appendChild(cap);
    }
    makeDraggable(box, bar, "button");
    return cl;
  }

  function enhanceSave() {
    var m = $("#saveModal"), box = m && $(".box, .sbox", m);
    if (!box || box.classList.contains("w7m")) return;
    var bar = $(".pttl, .shd", box); if (!bar) return;
    frame(box, bar, $("#saveClose, #saveCloseBtn", bar));
  }

  function enhanceMpBox(ovId, closeBtnId) {
    var ov = document.getElementById(ovId), box = ov && $(".mp-box", ov), bar = box && $("h2", box);
    if (!bar || box.classList.contains("w7m")) return;
    if (!bar.firstElementChild || bar.firstChild.nodeType === 3) {   // 題名が裸の文字の時は span に包む
      var t = document.createElement("span"); t.appendChild(bar.firstChild); bar.insertBefore(t, bar.firstChild);
    }
    var tag = $(".tagplate", bar); if (tag) tag.remove();   // 盤の番号札は窓の題名には付けない
    var b = null;
    if (closeBtnId) {
      b = document.createElement("button");
      b.addEventListener("click", function () { var c = document.getElementById(closeBtnId); if (c) c.click(); });
    }
    var cl = frame(box, bar, b);
    if (ovId === "mpLobby") {   // ルームコード・人数は中身の一番上へ
      var hd = document.createElement("div"); hd.className = "w7m-hd";
      while (bar.children.length > 1) hd.appendChild(bar.children[1]);
      cl.insertBefore(hd, cl.firstChild);
    }
  }

  function enhanceMp() {
    enhanceMpBox("mpEntry", "mpEntryClose");
    enhanceMpBox("mpLobby", null);          // ロビーは「出る/解散」が操作なので × は付けない
    enhanceMpBox("mpAway", "mpAwayCancel");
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
  new MutationObserver(function () { [].forEach.call(document.querySelectorAll(".w7m .w7-cls"), capName); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "data-plang"] });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
