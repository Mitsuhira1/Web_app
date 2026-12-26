/* 運転マニュアルを Windows 7 風のウィンドウで開く(全号機共通。js/setwin.js の PPSWin と js/manuals.js の中身を使う)。
 * 2026-12-07 ユーザーの指示: マニュアルは設定と同じ見た目の浮いたウィンドウ。同時に複数開ける。最小化はタブの列の右の空き場所へ。
 * マニュアルは 3 種類: 詳細説明(号機と章を左の木で選ぶ)・クイックスタート(まず読む所)・緊急マニュアル(緊急時の操作と警報の基準)。
 * 上の帯の「マニュアル」を押すと、この 3 つを選ぶメニューが出る。同じ種類は 1 つだけ(もう一度選ぶと前に出す)。
 * 2026-12-22 新しい書式の手順書(tools/manual/ で作る)がある号機は、下の PROC の 6 つ(概要と手順書 5 冊。概要は overview.html)になる。文書番号を押すとその文書の窓が開く。 */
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

  var KINDS = {
    detail: { ja: "詳細説明", en: "Full Manual", ru: "Полное руководство", w: 820, h: 560, x: 90, y: 46 },
    quick: { ja: "クイックスタート", en: "Quick Start", ru: "Быстрый старт", w: 520, h: 440, x: 260, y: 90 },
    emerg: { ja: "緊急マニュアル", en: "Emergency Manual", ru: "Аварийная инструкция", w: 540, h: 460, x: 420, y: 70 }
  };
  // 新しい書式の手順書(A4 の紙面なので縦に長い窓)
  var PROC = {
    over: { ja: "概要", en: "Overview", ru: "Обзор", w: 760, h: 600, x: 120, y: 56 },
    emerg: { ja: "非常時運転手順書", en: "Emergency Operating Procedures", ru: "Аварийные инструкции", w: 700, h: 620, x: 420, y: 70 },
    alarm: { ja: "警報処置手順書", en: "Alarm Response Procedures", ru: "Действия по сигнализации", w: 700, h: 620, x: 360, y: 60 },
    quick: { ja: "起動・停止手順書", en: "Startup and Shutdown Procedures", ru: "Пуск и останов", w: 700, h: 620, x: 260, y: 90 },
    detail: { ja: "運転技術規程", en: "Operating Standards", ru: "Регламент эксплуатации", w: 700, h: 620, x: 90, y: 46 },
    guide: { ja: "シミュレータの操作説明", en: "Simulator Guide", ru: "Описание тренажёра", w: 700, h: 620, x: 160, y: 60 }
  };
  var PROC_UNITS = ["pwr", "bwr", "rbmk", "vver1200", "gthtr300", "candu6", "bn800", "steam", "gtcc", "hydro"], isProc = PROC_UNITS.indexOf(plantId()) >= 0;
  if (isProc) KINDS = PROC;
  var open = {};   // 種類 → ウィンドウ

  function title(k) { if (isProc) return kname(k); return ((document.documentElement.getAttribute("data-plang") || document.documentElement.lang) === "ru" ? "Справка — " : T("運転マニュアル — ", "Manual — ")) + kname(k); }

  /* ---------- 中身 ---------- */
  // 改訂版マニュアル(docs/html/*.html)を、PDF を開かずにウィンドウの中で表示する
  var DOCF = { detail: "manual", quick: "quickstart", emerg: "emergency", alarm: "alarm", guide: "guide" };
  function pfx() { return (window.PPS_BASE_PREFIX != null) ? window.PPS_BASE_PREFIX : (/\/(pwr|bwr|steam|gtcc|hydro|bn800|candu6|vver1200|gthtr300)\//.test(location.pathname) ? "../" : ""); }
  function bodyDoc(k) {
    return function (me, no) {
      if (k === "over") { me.client.innerHTML = '<iframe class="mw-frame" src="' + pfx() + "overview.html?u=" + plantId() + "&l=" + (en() ? "en" : "ja") + "#" + (no || 0) + '" title="' + esc(kname(k)) + '"></iframe>'; return; }
      var base = pfx();
      me.client.innerHTML = '<iframe class="mw-frame" src="' + base + PPSManuals.docFile(plantId(), DOCF[k], en() ? "en" : "ja") + (no ? "#" + no : "") + '" title="' + esc(kname(k)) + '"></iframe>';
    };
  }
  var BODY = {}; Object.keys(KINDS).forEach(function (k) { BODY[k] = bodyDoc(k); });

  // 文書番号(EOP-PWR-03 など)の頁を開く。もう開いている窓なら、その頁へ送る
  function openAt(k, no) {
    if (!KINDS[k] || !/^[A-Z]+-[A-Z0-9]+-\d\d$/.test(no || "")) return KINDS[k] ? openKind(k) : null;
    var was = open[k] && open[k].el.isConnected, me = openKind(k, no); if (!me || !was) return me;
    var fr = $("iframe", me.client), d = null; try { d = fr.contentDocument; } catch (e) {}
    var pg = d && d.getElementById(no); if (pg) fr.contentWindow.scrollBy({ top: pg.getBoundingClientRect().top, behavior: "instant" }); else BODY[k](me, no);
    return me;
  }
  /* 手順書の「確認」の欄のチェック(2026-12-26 ユーザーの指示)。押す・描くのは docs/html/proc.js。
   * 綴りごとに、付いている欄の番号(その綴りの何番目の欄か)を持つ。日英で同じ。マルチプレイの間はホストの物を部屋の全員で見る(js/multiplayer.js) */
  var CK = "pps-man-chk", chk = {}, chkRun = 0;
  function chkClean(o) {
    var r = {};
    if (o && typeof o === "object") Object.keys(o).forEach(function (d) { if (/^[a-z]+-[a-z0-9]+$/.test(d) && /^\d{1,3}(\.\d{1,3})*$/.test(o[d]) && o[d].length < 2000) r[d] = o[d]; });
    return r;
  }
  function chkShow() {
    try { sessionStorage.setItem(CK, JSON.stringify({ run: chkRun, c: chk })); } catch (e) {}
    $$("iframe").forEach(function (f) { try { if (f.contentWindow.PPSChkDraw) f.contentWindow.PPSChkDraw(); } catch (e) {} });
  }
  try { var ck0 = JSON.parse(sessionStorage.getItem(CK)) || {}; chk = chkClean(ck0.c); chkRun = +ck0.run || 0; } catch (e) {}
  window.PPSManChk = {
    list: function (d) { return chk[d] ? chk[d].split(".").map(Number) : []; },
    press: function (d, i, on) {   // 盤の人が押した。参加者の分はホストへ送り、ホストから戻った物を描く
      if (on === undefined) on = this.list(d).indexOf(i) < 0;
      if (window.PPSMP && PPSMP.sendCheck && PPSMP.sendCheck(d, i, on)) return;
      this.set(d, i, on);
    },
    set: function (d, i, on) {   // i は番号、または「0.3.5」のように並べた物(文書のチェックをまとめて消す時)
      if (!/^[a-z]+-[a-z0-9]+$/.test(d) || !/^\d{1,3}(\.\d{1,3})*$/.test(i)) return;
      var I = String(i).split(".").map(Number), L = this.list(d).filter(function (x) { return I.indexOf(x) < 0; }), n = {}; if (on) L = L.concat(I);
      n[d] = L.sort(function (a, b) { return a - b; }).join(".");
      chk = chkClean(Object.assign({}, chk, n));   // 空になった綴りは chkClean が落とす
      chkShow();
    },
    all: function () { return chk; },
    load: function (o) { o = chkClean(o); if (JSON.stringify(o) === JSON.stringify(chk)) return; chk = o; chkShow(); },
    run: function (id) { if (!id || id === chkRun) return; chkRun = id; chk = {}; chkShow(); }   // 部屋で運転を始め直した時は、まっさらから
  };
  // 窓を置いた場所・大きさ・最大化。閉じて開き直しても、画面を読み直しても、同じ所に出す(2026-12-26 ユーザーの指示)
  var PL = "pps-man-win";
  function places() { try { return JSON.parse(localStorage.getItem(PL)) || {}; } catch (e) { return {}; } }
  function placeOf(k) { var p = places()[k]; return p && [p.x, p.y, p.w, p.h].every(isFinite) && p.w > 0 && p.h > 0 ? p : null; }
  function keepPlace(k, me) {
    if (me.min || !me.el.isConnected) return;
    var o = places(), p = o[k] || {}, s = me.el.style;
    if (!me.max) p = { x: parseFloat(s.left), y: parseFloat(s.top), w: parseFloat(s.width), h: parseFloat(s.height) };
    p.max = me.max ? 1 : 0; o[k] = p;
    try { localStorage.setItem(PL, JSON.stringify(o)); } catch (e) {}
  }
  function openKind(k, no) {
    var me = open[k];
    if (me && me.el.isConnected) { me.show(); return me; }
    var K = KINDS[k], P = placeOf(k) || K;
    var opener = $("#manualBtn");
    me = PPSWin.open({
      title: title(k), icon: PPSWin.icons.man, x: P.x, y: P.y, w: P.w, h: P.h, minW: 360, minH: 220, opener: opener,
      onclose: function () {
        if (open[k] === me) delete open[k];
        if (opener && opener.isConnected) opener.focus();
      }
    });
    if (!me) return null;
    me.el.classList.add("mw-" + k);
    // 画面が低い時(スマホの横向きなど)は、窓の下が画面の外へ出ない高さにする
    var R = me.el.getBoundingClientRect(), over = R.bottom - (window.innerHeight - 6);
    if (P !== K) {   // 開く時の寄せ(窓の全部を盤に入れる)でずれないよう、置いてあった所へ戻す。題名の帯は盤の中に残す
      var B = me.el.offsetParent || board();
      me.el.style.width = Math.min(P.w, B.offsetWidth) + "px"; me.el.style.height = Math.min(P.h, B.offsetHeight) + "px";
      me.el.style.left = Math.max(0, Math.min(P.x, B.offsetWidth - me.el.offsetWidth)) + "px"; me.el.style.top = Math.max(0, Math.min(P.y, B.offsetHeight - 34)) + "px";
    } else if (over > 0 && R.height > 0) me.el.style.height = Math.max(220, Math.floor((R.height - over) * me.el.offsetHeight / R.height)) + "px";
    if (P.max) $(".w7-max", me.el).click();
    new MutationObserver(function () { keepPlace(k, me); }).observe(me.el, { attributes: true, attributeFilter: ["style", "class"] });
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
      Object.keys(open).forEach(function (k) { var me = open[k]; if (!me || !me.el.isConnected) return; me.setTitle(title(k)); 
        var fr = $("iframe", me.client), at = ""; try { if (k === "over") at = fr.contentWindow.PPSpot(); } catch (e) {}   // 概要は送った位置をそのまま残す
        BODY[k](me, k === "over" ? at : ""); });   // 手順書は docs/html/proc.js が見ていた所を覚えている
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "data-plang"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.PPSManWin = { open: function (k) { return openKind(k); }, openAt: openAt, proc: isProc, unit: plantId(), code: String(plantId() || "").toUpperCase(), menu: function () { var b = $("#manualBtn"); if (b) showMenu(b); } };
})();
