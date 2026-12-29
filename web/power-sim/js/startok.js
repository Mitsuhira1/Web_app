/* 起動成功・対処完了のウィンドウ(全号機共通。2026-12-29 ユーザーの指示)
 * - 起動成功: 出力の無い初期条件(冷態・高温待機など。START)から起動し、定格運転の出力(GOAL)に達してその状態が 60 秒(模擬時間)続いたら 1 回だけ出す。
 *   定格の初期条件で始めた時・シナリオの最中は出さない。計算(Simulator)が新しくなったら(初期条件の選び直し)数え直す。
 * - 対処完了: シナリオが成功で終わった時に js/scenwin.js から PPSStartOK.done(題) で出す。
 * - 選ぶ物は「メニューに戻る」(盤の #menuBtn と同じ)と「継続する」(閉じて運転を続ける)の 2 つ。
 * 見た目は設定と同じ Windows 7 風のウィンドウ(js/setwin.js の PPSWin)。号機の画面には手を入れない。 */
(function () {
  "use strict";
  var PLANT = (function () {
    var m = /\/(pwr|bwr|steam|gtcc|hydro|bn800|candu6|vver1200|gthtr300)\//.exec(location.pathname);
    return m ? m[1] : "rbmk";
  })();
  // 定格の電気出力 MW(メニューの号機の定格と同じ値)
  var RATED = { rbmk: 1000, pwr: 1150, bwr: 1098, steam: 600, gtcc: 840, hydro: 1932, bn800: 880, candu6: 728, vver1200: 1200, gthtr300: 275 };
  // 起動成功とみる出力 MW。起動・停止手順書(docs/html/quickstart-*.html)の「出力の上昇」の終わりの出力に合わせる
  // (手順書どおりに上げた時の終わりは、号機によって定格の 91〜100%。例: 2号機 約 1,050 MWe、10号機 1,800 MW)。tools/test_startok.js で確かめる
  var GOAL = { rbmk: 960, pwr: 1030, bwr: 1040, steam: 585, gtcc: 820, hydro: 1770, bn800: 835, candu6: 710, vver1200: 1165, gthtr300: 267 };
  var HOLD = 60, LOW = 0.05;
  // 出力の無い所から起動する初期条件(メニューの IC の「0 MW」の物)。定格・部分負荷・揚水から始めた時は出さない
  var START = { cold_shutdown: 1, cold: 1, hot_standby: 1, hotStandby: 1, hot_zero_power: 1, hot_zero: 1, hotZero: 1, standby: 1 };
  function lang() {
    var h = document.documentElement;
    if (h.dataset && h.dataset.plang === "ru") return "ru";
    return (h.lang || "").toLowerCase().indexOf("en") === 0 ? "en" : "ja";
  }
  function T3(ja, en, ru) { var k = lang(); return k === "ru" ? (ru || en) : (k === "en" ? en : ja); }

  var qs = new URLSearchParams(location.search);
  var ic = qs.get("ic") || "rated";
  // 盤の中で初期条件を選び直した時(data-ic のボタン)も、その初期条件に合わせる
  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest && e.target.closest("[data-ic]");
    if (b && b.getAttribute("data-ic")) ic = b.getAttribute("data-ic");
  }, true);

  var cur = { sim: null, armed: false, shown: false, hold: 0, acc: 0 };
  function guest() { return !!(window.PPSHooks && PPSHooks.isGuest && PPSHooks.isGuest()); }
  function scenRunning() { var r = window.PPSScenWin && PPSScenWin.current && PPSScenWin.current(); return !!(r && r.status === "running"); }
  function genMW(sim) {
    var ad = window.PPSScenario && PPSScenario.ADAPTERS && PPSScenario.ADAPTERS[PLANT];
    if (!ad) return NaN;
    try { var g = ad.signals(sim, {}); return +g["gen.mw"]; } catch (e) { return NaN; }
  }
  function onStep(sim, dt) {
    if (sim !== cur.sim) { cur = { sim: sim, armed: false, shown: false, hold: 0, acc: 0 }; }
    if (cur.shown || !(dt > 0) || guest()) return;
    cur.acc += dt;
    if (cur.acc < 1) return;   // 1 秒(模擬時間)ごとに見る
    var step = cur.acc; cur.acc = 0;
    if (!START[ic] || scenRunning()) { cur.hold = 0; return; }
    var mw = genMW(sim), r = RATED[PLANT];
    if (!isFinite(mw) || !r) return;
    // 保存した定格運転を読み込んだ時(出力が 1 回で定格の半分より大きく飛んで GOAL に入る)は、起動ではないので出さない
    if (cur.mw != null && mw >= GOAL[PLANT] && mw - cur.mw > 0.5 * r) cur.armed = false;
    cur.mw = mw;
    if (mw < LOW * r) cur.armed = true;          // 出力の無い所から始まったことを見てから数える
    if (!cur.armed) return;
    if (mw >= GOAL[PLANT]) cur.hold += step; else cur.hold = 0;
    if (cur.hold >= HOLD) { cur.shown = true; setTimeout(function () { show("start", "", mw); }, 0); }
  }
  function wrapClass(C) {
    if (!C || !C.prototype || C.prototype.__ppsOk) return;
    var P = C.prototype, step = P.step; P.__ppsOk = true;
    P.step = function (dtReal, scale) {
      var r = step.apply(this, arguments);
      try { onStep(this, Math.max(0, dtReal || 0) * (scale == null ? 1 : scale)); } catch (e) {}
      return r;
    };
  }
  function wrapAll() {
    [window.PowerPlantSim, window.PowerPlantSimPWR, window.PowerPlantSimBWR, window.PowerPlantSimSteam, window.PowerPlantSimGTCC, window.PowerPlantSimHydro,
     window.PowerPlantSimBN800, window.PowerPlantSimCANDU6, window.PowerPlantSimVVER1200, window.PowerPlantSimGTHTR]
      .forEach(function (a) { if (a) wrapClass(a.Simulator || a.SteamSim || a.HydroSim); });
  }
  wrapAll();

  /* ---------- ウィンドウ ---------- */
  var IC = '<svg viewBox="0 0 16 16" width="16" height="16"><circle cx="8" cy="8" r="6.2" fill="#fff" stroke="#4a5f80"/><path d="M5 8.2l2 2 4-4.4" stroke="#2f7d32" fill="none" stroke-width="1.5"/></svg>';
  var win = null, what = null;
  function board() { return document.querySelector("#simStage > #app, #simStage > #panel, #simStage > #board") || document.querySelector("#app,#panel,#board"); }
  function fill() {
    if (!win) return;
    var title = what.kind === "start" ? T3("起動成功", "Start-up complete", "Пуск завершён") : T3("対処完了", "Response complete", "Ликвидация завершена");
    if (win.setTitle) win.setTitle(title);
    var msg = what.kind === "start"
      ? T3("定格運転に到達しました。\n発電機出力 " + N(what.mw) + " MW(定格 " + N(RATED[PLANT]) + " MW)", "Rated operation reached.\nGenerator output " + N(what.mw) + " MW (rated " + N(RATED[PLANT]) + " MW)", "Достигнут номинальный режим.\nМощность генератора " + N(what.mw) + " МВт (номинал " + N(RATED[PLANT]) + " МВт)")
      : what.name + T3("\n対処が完了しました。", "\nCompleted.", "\nВыполнено.");
    win.client.querySelector(".sok-msg").textContent = msg;
    win.client.querySelector(".sok-menu").textContent = T3("メニューに戻る", "Back to menu", "В меню");
    win.client.querySelector(".sok-cont").textContent = T3("継続する", "Continue", "Продолжить");
  }
  function N(v) { return String(Math.round(v)).replace(/(\d)(?=(\d{3})+$)/g, "$1,"); }
  function show(kind, name, mw) {
    if (!window.PPSWin || !PPSWin.open) return;
    if (win) { var o = win; win = null; o.close(); }
    what = { kind: kind, name: name || "", mw: mw };
    var B = board(), bw = B ? B.offsetWidth : 1280, bh = B ? B.offsetHeight : 800, W = 380, H = 150;
    win = PPSWin.open({ title: kind === "start" ? T3("起動成功", "Start-up complete", "Пуск завершён") : T3("対処完了", "Response complete", "Ликвидация завершена"),
      icon: IC, x: Math.round((bw - W) / 2), y: Math.round((bh - H) / 2), w: W, h: H, minW: 300, minH: 130, onclose: function () { win = null; } });
    if (!win) return;
    win.el.classList.add("sok");
    win.client.innerHTML = '<div class="w7-pad"><p class="sok-msg" style="white-space:pre-line"></p></div>'
      + '<div class="w7-foot"><button type="button" class="w7b sok-menu"></button><button type="button" class="w7b sok-cont"></button></div>';
    fill();
    win.client.querySelector(".sok-menu").addEventListener("click", function () {
      if (win) win.close();
      var m = document.getElementById("menuBtn");
      if (m) m.click(); else location.href = PLANT === "rbmk" ? "index.html" : "../index.html";
    });
    win.client.querySelector(".sok-cont").addEventListener("click", function () { if (win) win.close(); });
    try { win.client.querySelector(".sok-cont").focus({ preventScroll: true }); } catch (e) {}
  }
  function init() {
    wrapAll();
    new MutationObserver(function () { fill(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "data-plang"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.PPSStartOK = { done: function (name) { show("done", name); }, _state: function () { return cur; }, _ic: function () { return ic; } };
})();
