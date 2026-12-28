/* ===== 2・3・8〜10号機のトラブル (メニューの「トラブル」からの URL 起動専用・盤面 UI なし) =====
 * ?trouble=random … js/trouble.js のその号機の故障を、安定した運転中にランダムで入れる (1号機の trouble-ui.js と同じ決まり)。
 * ?trouble=scenario … 設定のウィンドウを開き、訓練シナリオを選べるようにする (シナリオは js/scenwin.js)。
 * 号機の画面には手を入れない: 号機の計算 (Simulator) の step を包んで、step の後に故障を進める。
 * マルチプレイのゲストは何もしない (ホストの状態が届く)。 */
(function () {
  'use strict';
  if (!window.TroubleSys) return;
  var m = /\/(pwr|bwr|steam|gtcc|hydro|bn800|candu6|vver1200|gthtr300)\//.exec(location.pathname);
  if (!m) return;
  var PLANT = m[1];
  var qs = new URLSearchParams(location.search);
  var mode = (qs.get('trouble') || 'off').toLowerCase();
  if (mode !== 'random' && mode !== 'scenario') return;
  var rawDiff = parseInt(qs.get('tdiff'), 10);
  var diff = (rawDiff >= 1 && rawDiff <= 4) ? rawDiff : (window.PPSDiff ? PPSDiff.level : 2);
  var rawSeed = parseInt(qs.get('tseed'), 10);
  var seed = isFinite(rawSeed) ? rawSeed : ((Date.now() & 0xfffffff) || 20261211);
  var mgr = null, curSim = null;

  function guest() { return !!(window.PPSHooks && PPSHooks.isGuest && PPSHooks.isGuest()); }
  function onStep(sim, dtSim) {
    if (guest() || !(dtSim > 0)) return;
    if (!mgr) {
      mgr = TroubleSys.createManager(sim, { plant: PLANT, mode: 'random', difficulty: diff, seed: seed });
      curSim = sim;
      if (window.PPSDiff) PPSDiff.onChange(function (lv) { if (mgr) mgr.difficulty = lv; });   // 設定で難易度を変えたら次の故障から従う
    } else if (sim !== curSim) {   // 初期条件を選び直した時は、計算が新しくなる
      curSim = sim; mgr.setSim(sim); mgr.setMode('random', mgr.difficulty);
    }
    mgr.tick(dtSim);
  }
  function wrapClass(C) {
    if (!C || !C.prototype || C.prototype.__ppsTrb) return;
    var P = C.prototype, step = P.step; P.__ppsTrb = true;
    P.step = function (dtReal, scale) {
      var r = step.apply(this, arguments);
      try { onStep(this, Math.max(0, dtReal || 0) * (scale == null ? 1 : scale)); } catch (e) { if (window.console) console.error('[trouble]', e); }
      return r;
    };
  }

  if (mode === 'random') {
    [window.PowerPlantSimPWR, window.PowerPlantSimBWR, window.PowerPlantSimSteam, window.PowerPlantSimGTCC, window.PowerPlantSimHydro,
     window.PowerPlantSimBN800, window.PowerPlantSimCANDU6, window.PowerPlantSimVVER1200, window.PowerPlantSimGTHTR]
      .forEach(function (a) { if (a) wrapClass(a.Simulator || a.SteamSim || a.HydroSim); });
  } else {
    // シナリオ: 盤ができてから設定のウィンドウを開き、シナリオの欄へ
    window.addEventListener('load', function () {
      if (qs.get('scen')) return;   // メニューでシナリオを選んだ時は js/scenwin.js がすぐ始める
      setTimeout(function () {
        if (guest() || !window.PPSWin || !PPSWin.openSettings) return;
        PPSWin.openSettings(document.querySelector('#gearBtn, #setBtn'));
        var sel = document.getElementById('w7sel-scen');
        if (sel) { sel.scrollIntoView({ block: 'nearest' }); sel.focus({ preventScroll: true }); }
      }, 800);
    });
  }

  window.PPSPlantTrouble = {
    plant: PLANT, mode: mode,
    getReport: function () { return mgr ? mgr.getReport() : null; }
  };
})();
