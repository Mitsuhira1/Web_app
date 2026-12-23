/* 運転マニュアルを Windows 7 風のウィンドウで開く(全号機共通。js/setwin.js の PPSWin と js/manuals.js の中身を使う)。
 * 2026-12-07 ユーザーの指示: マニュアルは設定と同じ見た目の浮いたウィンドウ。同時に複数開ける。最小化はタブの列の右の空き場所へ。
 * マニュアルは 3 種類: 詳細説明(号機と章を左の木で選ぶ)・クイックスタート(まず読む所)・緊急マニュアル(緊急時の操作と警報の基準)。
 * 上の帯の「マニュアル」を押すと、この 3 つを選ぶメニューが出る。同じ種類は 1 つだけ(もう一度選ぶと前に出す)。
 * 2026-12-22 新しい書式の手順書(tools/manual/ で作る)がある号機は、下の PROC の 5 冊になる。文書番号を押すとその文書の窓が開く。 */
(function () {
  "use strict";
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var $$ = function (q, r) { return [].slice.call((r || document).querySelectorAll(q)); };
  var en = function () { return (document.documentElement.getAttribute("data-plang") || document.documentElement.lang || "ja").toLowerCase().indexOf("ja") !== 0; };
  var T = function (ja, e) { return en() ? e : ja; };
  // ロシア語(操作盤の表記だけロシア語。マニュアルの本文は英語のまま)の時は、メニューの名前だけロシア語
  var kname = function (k) { return (document.documentElement.getAttribute("data-plang") || document.documentElement.lang) === "ru" ? KINDS[k].ru : KINDS[k][en() ? "en" : "ja"]; };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function board() { return $("#simStage > #app, #simStage > #panel, #simStage > #board") || $("#app,#panel,#board"); }
  function scale() { var V = window.PPSViewport; if (V && V.uiScale) return V.uiScale(); var b = board(); if (!b || !b.offsetWidth) return 1; return b.getBoundingClientRect().width / b.offsetWidth || 1; }   // ウィンドウ・メニューは盤の拡大に付いていかない(viewport.js)
  function plantId() {
    var p = (location.pathname || "").toLowerCase(), m = /\/(pwr|bwr|steam|gtcc|hydro|bn800|candu6|vver1200|gthtr300)\//.exec(p);
    return m ? m[1] : "rbmk";
  }
  function M() { return window.PPSManuals; }
  function unitData(id) { var u = M().findUnit(id); return { u: u, d: u[en() ? "en" : "ja"] }; }

  var KINDS = {
    detail: { ja: "詳細説明", en: "Full Manual", ru: "Полное руководство", w: 820, h: 560, x: 90, y: 46 },
    quick: { ja: "クイックスタート", en: "Quick Start", ru: "Быстрый старт", w: 520, h: 440, x: 260, y: 90 },
    emerg: { ja: "緊急マニュアル", en: "Emergency Manual", ru: "Аварийная инструкция", w: 540, h: 460, x: 420, y: 70 }
  };
  // 新しい書式の手順書(A4 の紙面なので縦に長い窓)
  var PROC = {
    emerg: { ja: "非常時運転手順書", en: "Emergency Operating Procedures", ru: "Аварийные инструкции", w: 700, h: 620, x: 420, y: 70 },
    alarm: { ja: "警報処置手順書", en: "Alarm Response Procedures", ru: "Действия по сигнализации", w: 700, h: 620, x: 360, y: 60 },
    quick: { ja: "起動・停止手順書", en: "Startup and Shutdown Procedures", ru: "Пуск и останов", w: 700, h: 620, x: 260, y: 90 },
    detail: { ja: "運転技術規程", en: "Operating Standards", ru: "Регламент эксплуатации", w: 700, h: 620, x: 90, y: 46 },
    guide: { ja: "シミュレータの操作説明", en: "Simulator Guide", ru: "Описание тренажёра", w: 700, h: 620, x: 160, y: 60 }
  };
  var PROC_UNITS = ["pwr", "bwr", "rbmk", "vver1200", "gthtr300", "candu6", "bn800", "steam", "gtcc", "hydro"], isProc = PROC_UNITS.indexOf(plantId()) >= 0;
  if (isProc) KINDS = PROC;
  var open = {};   // 種類 → ウィンドウ
  var detailUnit = null;

  function title(k) { if (isProc) return kname(k); return ((document.documentElement.getAttribute("data-plang") || document.documentElement.lang) === "ru" ? "Справка — " : T("運転マニュアル — ", "Manual — ")) + kname(k); }

  /* ---------- 中身 ---------- */
  function bodyDetail(me) {
    var id = detailUnit || plantId(), c = me.client;
    c.innerHTML = '<div class="w7-split"><div class="w7-nav"><div class="w7-tree"></div></div><div class="w7-doc mw-doc" tabindex="0"></div></div>';
    var tree = $(".w7-tree", c), doc = $(".w7-doc", c);
    doc.innerHTML = M().renderUnitHTML(id, en() ? "en" : "ja", { showLaunch: false });
    var secs = $$(".man-sec", doc);
    tree.innerHTML = M().LIST.map(function (u) {
      var on = u.id === id;
      return '<b class="mw-unit' + (on ? " open" : "") + '" role="button" tabindex="0" data-mw-unit="' + esc(u.id) + '">' + (on ? "▾ " : "▸ ") + esc(M().unitLabel(u, en() ? "en" : "ja")) + "</b>"
        + (on ? secs.map(function (s, i) { var h = $("h3", s); return '<i role="button" tabindex="0" data-mw-sec="' + i + '">' + esc(h ? h.textContent.replace(/^\d+\.\s*/, "") : "") + "</i>"; }).join("") : "");
    }).join("");
    function activateTree(target) {
      var u = target.closest("[data-mw-unit]"), s = target.closest("[data-mw-sec]");
      if (u && u.dataset.mwUnit !== id) { detailUnit = u.dataset.mwUnit; bodyDetail(me); var nu = $('[data-mw-unit="' + detailUnit + '"]', me.client); if (nu) nu.focus(); return; }
      if (s) {
        $$("i.sel", tree).forEach(function (x) { x.classList.remove("sel"); }); s.classList.add("sel");
        var sec = secs[+s.dataset.mwSec]; if (sec) doc.scrollTop = sec.offsetTop - 8;
      }
    }
    tree.addEventListener("click", function (e) { activateTree(e.target); });
    tree.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); activateTree(e.target); } });
  }
  function bodyQuick(me) {
    var x = unitData(plantId()), u = x.u, d = x.d;
    me.client.innerHTML = '<div class="w7-doc mw-doc" tabindex="0"><div class="man-doc">'
      + '<h2 class="mw-h">' + esc(M().unitLabel(u, en() ? "en" : "ja")) + "</h2>"
      + '<p class="man-lead">' + esc(d.overview) + "</p>"
      + "<h3>" + T("主な操作", "Main Controls") + '</h3><table class="man-tbl"><tbody>'
      + d.controls.slice(0, 5).map(function (r) { return '<tr><td class="man-k">' + esc(r[0]) + "</td><td>" + esc(r[1]) + "</td></tr>"; }).join("")
      + "</tbody></table>"
      + "<h3>" + T("立ち上げの手順", "Startup Steps") + '</h3><ol class="man-steps">'
      + d.startup.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol>"
      + '<p class="mw-more">' + T("ほかの操作・警報の基準は「詳細説明」に、緊急時の操作は「緊急マニュアル」にあります。", "See the Full Manual for every control and alarm setpoint, and the Emergency Manual for emergency actions.") + "</p>"
      + "</div></div>";
  }
  function bodyEmerg(me) {
    var x = unitData(plantId()), u = x.u, d = x.d;
    me.client.innerHTML = '<div class="w7-doc mw-doc mw-emerg" tabindex="0"><div class="man-doc">'
      + '<h2 class="mw-h">' + esc(M().unitLabel(u, en() ? "en" : "ja")) + "</h2>"
      + "<h3>" + T("緊急時の操作", "Emergency Actions") + '</h3><ol class="man-steps">'
      + d.emergency.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol>"
      + "<h3>" + T("警報・自動トリップの基準", "Alarms & Automatic Trips") + '</h3><table class="man-tbl"><thead><tr><th>'
      + T("警報 / 保護", "Alarm / Protection") + "</th><th>" + T("作動基準", "Threshold") + "</th><th>" + T("挙動・対処", "Action") + "</th></tr></thead><tbody>"
      + d.protections.map(function (r) { return '<tr><td class="man-k">' + esc(r[0]) + '</td><td class="man-mono">' + esc(r[1]) + "</td><td>" + esc(r[2]) + "</td></tr>"; }).join("")
      + "</tbody></table></div></div>";
  }
  // 改訂版マニュアル(docs/html/*.html)を、PDF を開かずにウィンドウの中で表示する
  var DOCF = { detail: "manual", quick: "quickstart", emerg: "emergency", alarm: "alarm", guide: "guide" };
  function bodyDoc(k) {
    return function (me, no) {
      var base = (window.PPS_BASE_PREFIX != null) ? window.PPS_BASE_PREFIX : (/\/(pwr|bwr|steam|gtcc|hydro|bn800|candu6|vver1200|gthtr300)\//.test(location.pathname) ? "../" : "");
      me.client.innerHTML = '<iframe class="mw-frame" src="' + base + "docs/html/" + DOCF[k] + "-" + plantId() + '.html' + (no ? "#" + no : "") + '" title="' + esc(kname(k)) + '"></iframe>';
    };
  }
  var BODY = {}; Object.keys(KINDS).forEach(function (k) { BODY[k] = bodyDoc(k); });

  // 文書番号(EOP-PWR-03 など)の頁を開く。もう開いている窓なら、その頁へ送る
  function openAt(k, no) {
    if (!KINDS[k] || !/^[A-Z]+-[A-Z0-9]+-\d\d$/.test(no || "")) return KINDS[k] ? openKind(k) : null;
    var was = open[k] && open[k].el.isConnected, me = openKind(k, no); if (!me || !was) return me;
    var fr = $("iframe", me.client), d = null; try { d = fr.contentDocument; } catch (e) {}
    var pg = d && d.getElementById(no); if (pg) pg.scrollIntoView(); else BODY[k](me, no);
    return me;
  }
  function openKind(k, no) {
    var me = open[k];
    if (me && me.el.isConnected) { me.show(); return me; }
    var K = KINDS[k];
    var opener = $("#manualBtn");
    me = PPSWin.open({
      title: title(k), icon: PPSWin.icons.man, x: K.x, y: K.y, w: K.w, h: K.h, minW: 360, minH: 220, opener: opener,
      onclose: function () {
        if (open[k] === me) delete open[k];
        if (opener && opener.isConnected) opener.focus();
      }
    });
    if (!me) return null;
    me.el.classList.add("mw-" + k);
    // 画面が低い時(スマホの横向きなど)は、窓の下が画面の外へ出ない高さにする
    var R = me.el.getBoundingClientRect(), over = R.bottom - (window.innerHeight - 6);
    if (over > 0 && R.height > 0) me.el.style.height = Math.max(220, Math.floor((R.height - over) * me.el.offsetHeight / R.height)) + "px";
    open[k] = me; BODY[k](me, no);
    if (me.focus) me.focus();
    return me;
  }

  /* ---------- 「マニュアル」のメニュー ---------- */
  var menu = null;
  function closeMenu() {
    if (menu) { menu.remove(); menu = null; }
    var b = $("#manualBtn"); if (b) b.setAttribute("aria-expanded", "false");
  }
  function showMenu(btn) {
    if (menu) { closeMenu(); return; }
    var B = board(); if (!B) return;
    var k = scale(), rb = btn.getBoundingClientRect(), bb = (window.PPSViewport && PPSViewport.uiRect) ? PPSViewport.uiRect() : B.getBoundingClientRect();
    menu = document.createElement("div"); menu.className = "w7menu"; menu.setAttribute("role", "menu"); menu.setAttribute("data-nolang", "");
    menu.innerHTML = Object.keys(KINDS).map(function (kk) {
      return '<button type="button" role="menuitem" data-mw-open="' + kk + '"><span class="w7-ic">' + PPSWin.icons.man + "</span>" + esc(kname(kk)) + "</button>";
    }).join("");
    if (getComputedStyle(B).position === "static") B.style.position = "relative";
    B.appendChild(menu);
    var x = (rb.left - bb.left) / k, y = (rb.bottom - bb.top) / k + 2;
    menu.style.left = Math.max(2, Math.min(x, B.offsetWidth - menu.offsetWidth - 2)) + "px";
    menu.style.top = Math.max(0, y) + "px";
    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "true");
    menu.addEventListener("click", function (e) {
      var b = e.target.closest("[data-mw-open]"); if (!b) return;
      PPSWin.click(); closeMenu(); openKind(b.dataset.mwOpen);
    });
    var f = $("button", menu); if (f) f.focus({ preventScroll: true });
  }

  function start() {
    if (!window.PPSWin || !window.PPSManuals) return;
    var mb = $("#manualBtn");
    if (mb) { mb.setAttribute("aria-haspopup", "menu"); mb.setAttribute("aria-expanded", "false"); }
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("#manualBtn");
      if (!b) return;
      e.stopImmediatePropagation(); e.preventDefault();
      showMenu(b);
    }, true);
    document.addEventListener("pointerdown", function (e) { if (menu && !menu.contains(e.target) && !(e.target.closest && e.target.closest("#manualBtn"))) closeMenu(); }, true);
    document.addEventListener("keydown", function (e) {
      if (!menu) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); closeMenu(); var b = $("#manualBtn"); if (b) b.focus(); return; }
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        var it = $$("button", menu), i = it.indexOf(document.activeElement);
        e.preventDefault(); it[(i + (e.key === "ArrowDown" ? 1 : it.length - 1)) % it.length].focus();
      }
    }, true);
    // 言語を変えたら、開いているマニュアルの文字を作り直す
    new MutationObserver(function () {
      closeMenu();
      Object.keys(open).forEach(function (k) { var me = open[k]; if (!me || !me.el.isConnected) return; me.setTitle(title(k)); BODY[k](me); });
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "data-plang"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.PPSManWin = { open: function (k) { return openKind(k); }, openAt: openAt, proc: isProc, unit: plantId(), code: String(plantId() || "").toUpperCase(), menu: function () { var b = $("#manualBtn"); if (b) showMenu(b); } };
})();
