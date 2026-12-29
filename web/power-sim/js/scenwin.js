/* 訓練シナリオの画面(全号機共通)。DESIGN-scenarios.md P0-3。
 * - 選ぶ: 設定のウィンドウの「訓練」の欄(js/setwin.js の addSettingsRow)。
 * - 進み具合: Windows 7 風のウィンドウ。中央制御室の報告(声の字幕)・目標・経過時間。故障の中身は出さない。
 * - 振り返り: 終わった時に、入った故障(ここで初めて見せる)・報告・運転員の操作・目標・限界を時刻順に出す。
 * 号機の画面には手を入れない: 号機の計算(Simulator)の step と操作の関数を包んで、
 *   step の後にシナリオを進め(模擬時間で)、step の外で呼ばれた操作を「運転員の操作」として記録する。
 * 声: say に voice があれば sound/voice/<言語>/<voice>.mp3 を鳴らす(Google AI Studio で作った物を置く)。無ければ字幕だけ。 */
(function () {
  "use strict";
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var SCRIPT = document.currentScript && document.currentScript.src;
  var ROOT = SCRIPT ? SCRIPT.replace(/js\/scenwin\.js.*$/, "") : "./";   // power-sim/ の URL
  var PLANT = (function () {
    var m = /\/(pwr|bwr|steam|gtcc|hydro|bn800|candu6|vver1200|gthtr300)\//.exec(location.pathname);
    return m ? m[1] : "rbmk";
  })();
  function lang() {
    var h = document.documentElement;
    if (h.dataset && h.dataset.plang === "ru") return "ru";
    return (h.lang || "").toLowerCase().indexOf("en") === 0 ? "en" : "ja";
  }
  function L(o) { if (o == null) return ""; if (typeof o === "string") return o; var k = lang(); return o[k] || o.en || o.ja || ""; }
  function T3(ja, en, ru) { var k = lang(); return k === "ru" ? (ru || en) : (k === "en" ? en : ja); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function mmss(t) { t = Math.max(0, Math.floor(t)); var h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (s < 10 ? "0" : "") + s; }

  /* ---------- 号機の計算を包む ---------- */
  var cur = { sim: null, run: null, inStep: 0, lastCall: {}, waitNew: null };
  var SKIP = /^(step|getState|get[A-Z]|inject|setFault|clearFault|clearAll|fault|serialize|save|load|restore|orm|toJSON|_|setPumpFlowEquiv|setFeedbackEnabled|setTestReactivity|setExternalReactivity)/;   // 画面の中の同期・試験用は操作に数えない
  function wrapClass(C) {
    if (!C || !C.prototype || C.prototype.__ppsScen) return;
    var P = C.prototype; P.__ppsScen = true;
    var step = P.step;
    P.step = function (dtReal, scale) {
      cur.inStep++;
      var r;
      try { r = step.apply(this, arguments); } finally { cur.inStep--; }
      onStep(this, Math.max(0, dtReal || 0) * (scale == null ? 1 : scale));
      return r;
    };
    Object.getOwnPropertyNames(P).forEach(function (k) {
      if (SKIP.test(k) || typeof P[k] !== "function" || k === "constructor") return;
      var f = P[k];
      P[k] = function () {
        if (!cur.inStep && cur.run && this === cur.sim && Date.now() - cur.t0 > 2000) logCall(k, [].slice.call(arguments));   // 始めた直後は画面が値をそろえる呼び出しなので数えない
        return f.apply(this, arguments);
      };
    });
  }
  function wrapAll() {
    var A = [window.PowerPlantSim, window.PowerPlantSimPWR, window.PowerPlantSimBWR, window.PowerPlantSimSteam, window.PowerPlantSimGTCC, window.PowerPlantSimHydro, window.PowerPlantSimBN800, window.PowerPlantSimCANDU6, window.PowerPlantSimVVER1200, window.PowerPlantSimGTHTR];
    A.forEach(function (a) { if (a) wrapClass(a.Simulator || a.SteamSim || a.HydroSim); });
    // 補機側の計算 (bop.step など) が自動で主機の設定を動かすのは、運転員の操作ではない (2026-12-25)
    ["RbmkBOP", "PwrBOP", "BwrBOP", "SteamBOP", "GtccBOP", "HydroBOP"].forEach(function (n) {
      var o = window[n], C = o && (o[n] || o.BOP), P = C && C.prototype; if (!P || P.__ppsScen) return; P.__ppsScen = true;
      ["step", "rodAuto"].forEach(function (k) {
        var f = P[k]; if (typeof f !== "function") return;
        P[k] = function () { cur.inStep++; try { return f.apply(this, arguments); } finally { cur.inStep--; } };
      });
    });
  }
  wrapAll();
  function logCall(name, args) {
    // 同じ操作を同じ値で毎回呼ぶ画面もあるので、値が変わった時だけ記録する
    var key = JSON.stringify(args.map(function (a) { return typeof a === "number" ? +a.toFixed(4) : a; }));
    if (cur.lastCall[name] === key) return;
    cur.lastCall[name] = key;
    var kind = "call:" + name + (args.length ? ":" + args.map(function (a) { return typeof a === "number" ? +a.toFixed(3) : String(a); }).join(",") : "");
    cur.run.action(kind);
  }
  function onStep(sim, dtSim) {
    if (cur.waitNew && sim !== cur.waitNew.old) { var w = cur.waitNew; cur.waitNew = null; begin(w.def, sim); return; }
    if (!cur.run) { cur.sim = sim; return; }
    if (sim !== cur.sim) { abort(T3("初期条件が変わったので中止", "Stopped: initial condition changed", "Остановлено: изменены начальные условия")); cur.sim = sim; return; }
    if (cur.run.status !== "running" || dtSim <= 0) return;
    cur.run.tick(dtSim);
    paintProgress();
  }

  /* ---------- 1号機の操作の記録(PPSOpLog)もシナリオへ ---------- */
  function hookOpLog() {
    var prev = window.PPSOpLog;
    if (prev && prev.__ppsScen) return;
    var f = function (cmd) {
      try {
        if (cur.run && cmd) {
          if (cmd.kind === "act") cur.run.action("act:" + cmd.act);
          else if (cmd.kind === "pump") cur.run.action("pump:" + (cmd.on ? "on" : "off") + ":" + cmd.idx);
          else if (cmd.kind === "ack") cur.run.action("ack:" + cmd.id);
        }
      } catch (e) {}
      if (prev) return prev.apply(this, arguments);
    };
    f.__ppsScen = true; window.PPSOpLog = f;
  }

  /* ---------- シナリオの一覧 ---------- */
  var LIST = null, loading = null;
  function loadList() {
    if (LIST) return Promise.resolve(LIST);
    if (loading) return loading;
    loading = fetch(ROOT + "scenarios/index.json").then(function (r) { return r.json(); }).then(function (idx) {
      return Promise.all(idx.files.map(function (f) {
        return fetch(ROOT + "scenarios/" + f).then(function (r) { return r.json(); }).catch(function () { return null; });
      }));
    }).then(function (defs) {
      LIST = defs.filter(function (d) {
        return d && d.plants && d.plants.indexOf(PLANT) >= 0 && /^ready/.test(d.status || "") && (d.status === "ready" || d.status === "ready-" + PLANT);
      });
      LIST.sort(function (a, b) { return (a.difficulty || 0) - (b.difficulty || 0); });
      return LIST;
    }).catch(function () { LIST = []; return LIST; });
    return loading;
  }

  /* ---------- 始める・やめる ---------- */
  function start(def, same) {
    hookOpLog();
    if (cur.run) abort(null, true);
    closeWins();
    var ic = def.initial && def.initial.ic;
    if (same && cur.sim) { begin(def, cur.sim); return; }   // もうその初期条件で動いている(メニューから始めた時)
    var btn = ic && document.querySelector('[data-ic="' + ic + '"]');
    if (btn) {
      // 初期条件のボタンを押して号機の画面に新しい計算を作らせ、次に動いた計算でシナリオを始める
      cur.waitNew = { def: def, old: cur.sim };
      btn.click();
      setTimeout(function () { if (cur.waitNew && cur.sim) { var w = cur.waitNew; cur.waitNew = null; begin(w.def, cur.sim); } }, 1500);
    } else if (cur.sim) begin(def, cur.sim);
  }
  function begin(def, sim) {
    cur.sim = sim; cur.lastCall = {}; cur.t0 = Date.now();
    var run = window.PPSScenario.create(def, { plant: PLANT, sim: sim, seed: (Date.now() & 0x7fffffff), onEvent: onEvent });
    if (run.status === "unsupported") { showUnsupported(def, run.result.missing); return; }
    cur.run = run; cur.comms = []; cur.def = def;
    if (def.initial && def.initial.demandMW != null && run.ad.demand) run.ad.demand(sim, def.initial.demandMW);
    openProgress();
    if (window.PPSWin && PPSWin.refreshSettings) PPSWin.refreshSettings();
  }
  function abort(reason, quiet) {
    var run = cur.run; if (!run) return;
    if (run.status === "running") run._end("abort", reason ? { text: reason } : null);
    if (quiet) { cur.run = null; closeWins(); }
  }

  /* ---------- 出来事 ---------- */
  function onEvent(ev) {
    if (ev.type === "say") { cur.comms.push({ t: ev.t, role: ev.role, text: L(ev.text) }); speak(ev); paintComms(); }
    else if (ev.type === "end") setTimeout(function () {
      var ok = cur.run && cur.run.result && cur.run.result.result === "success", name = cur.def ? L(cur.def.title) : "";
      openDebrief();
      if (ok && window.PPSStartOK) PPSStartOK.done(name);   // 対処完了のウィンドウ(js/startok.js)。振り返りの上に出す
    }, 0);
  }
  var audio = null;
  // 声: sound/voice/index.json にある物だけ鳴らす(無い言葉・無い文は字幕だけ)。台本は tools/export_voice_script.js
  var VOICES = null;
  fetch(ROOT + "sound/voice/index.json").then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { VOICES = j || {}; }).catch(function () { VOICES = {}; });
  function speak(ev) {
    var id = ev.voice, lg = lang(), files = VOICES && VOICES[lg];
    if (!id || !files || !files[id]) return;
    try {
      if (audio) audio.pause();
      audio = new Audio(ROOT + "sound/voice/" + lg + "/" + files[id]);
      audio.play().catch(function () {});
    } catch (e) {}
  }

  /* ---------- ウィンドウ ---------- */
  var IC = '<svg viewBox="0 0 16 16" width="16" height="16"><rect x="2" y="2.5" width="12" height="11" rx="1" fill="#fff" stroke="#4a5f80"/><path d="M4.5 6.2l1.2 1.2 2-2.4M4.5 10.2l1.2 1.2 2-2.4M9 6.5h3M9 10.5h3" stroke="#2f7d32" fill="none" stroke-width="1.1"/></svg>';
  var progW = null, debW = null;
  function closeWins() { if (progW) { progW.close(); progW = null; } if (debW) { debW.close(); debW = null; } }
  function boardW() { var b = $("#simStage > #app, #simStage > #panel, #simStage > #board") || $("#app,#panel,#board"); return b ? b.offsetWidth : 1280; }
  function boardH() { var b = $("#simStage > #app, #simStage > #panel, #simStage > #board") || $("#app,#panel,#board"); return b ? b.offsetHeight : 800; }
  function openProgress() {
    if (!window.PPSWin) return;
    var def = cur.def;
    progW = PPSWin.open({ title: L(def.title), icon: IC, x: 12, y: boardH() - 330, w: 400, h: 310, minW: 300, minH: 180,
      onclose: function () { progW = null; if (cur.run && cur.run.status === "running") abort(T3("運転員が中止", "Stopped by operator", "Остановлено оператором")); } });
    if (!progW) return;
    progW.el.classList.add("scw");
    progW.client.innerHTML = '<div class="w7-pad scw-pad"><p class="scw-brief"></p><div class="scw-st"><span class="scw-t"></span></div>'
      + '<ul class="scw-obj"></ul><div class="scw-comms" aria-live="polite"></div></div>'
      + '<div class="w7-foot"><button type="button" class="w7b scw-stop"></button></div>';
    $(".scw-brief", progW.client).textContent = L(def.brief);
    $(".scw-stop", progW.client).textContent = T3("やめる", "Stop", "Стоп");
    $(".scw-stop", progW.client).addEventListener("click", function () { abort(T3("運転員が中止", "Stopped by operator", "Остановлено оператором")); });
    paintProgress(); paintComms();
  }
  function paintProgress() {
    if (!progW || !cur.run) return;
    var r = cur.run, st = $(".scw-t", progW.client);
    if (st) st.textContent = T3("経過 ", "Elapsed ", "Прошло ") + mmss(r.t);
    var ul = $(".scw-obj", progW.client); if (!ul) return;
    var objs = (cur.def.objectives || []).filter(function (o) { return o.required !== false; });
    var key = objs.map(function (o) { return r.objDone[o.id] != null ? 1 : 0; }).join("") + lang();
    if (ul.dataset.k === key) return;
    ul.dataset.k = key;
    ul.innerHTML = objs.map(function (o) { return '<li class="' + (r.objDone[o.id] != null ? "done" : "") + '">' + esc(L(o.text)) + "</li>"; }).join("");
  }
  function paintComms() {
    if (!progW) return;
    var box = $(".scw-comms", progW.client); if (!box) return;
    box.innerHTML = cur.comms.slice(-30).map(function (c) {
      return '<div class="scw-c"><span class="scw-ct">' + mmss(c.t) + '</span><b>' + esc(c.role) + "</b> " + esc(c.text) + "</div>";
    }).join("");
    box.scrollTop = box.scrollHeight;
  }
  function showUnsupported(def, miss) {
    if (!window.PPSWin) return;
    debW = PPSWin.open({ title: L(def.title), icon: IC, x: 40, y: 60, w: 420, h: 220, minW: 300, minH: 160, onclose: function () { debW = null; } });
    if (!debW) return;
    debW.client.innerHTML = '<div class="w7-pad"><p></p><ul class="scw-miss"></ul></div><div class="w7-foot"><button type="button" class="w7b"></button></div>';
    $("p", debW.client).textContent = T3("この号機では、まだ次の物が足りないので始められない:", "This unit is missing:", "Не хватает:");
    $(".scw-miss", debW.client).innerHTML = miss.map(function (m) { return "<li>" + esc(m) + "</li>"; }).join("");
    $(".w7b", debW.client).textContent = T3("閉じる", "Close", "Закрыть");
    $(".w7b", debW.client).addEventListener("click", function () { debW.close(); });
  }

  /* ---------- 振り返り ---------- */
  var FN = { // 故障の名前(振り返りで答え合わせに使う)
    "sensor": ["計器の故障", "Instrument failure", "Отказ прибора"], "pump.trip": ["ポンプ停止", "Pump trip", "Отключение насоса"],
    "pump.degrade": ["ポンプの性能低下", "Pump degradation", "Деградация насоса"], "pump.failStart": ["予備ポンプの起動失敗", "Standby pump fails to start", "Отказ пуска резервного насоса"],
    "valve.turbineStuck": ["タービン弁の固着", "Turbine valve stuck", "Заедание клапана турбины"], "valve.feedStuck": ["給水弁の固着", "Feed valve stuck", "Заедание питательного клапана"],
    "feed.capacity": ["給水の能力低下", "Feed capacity loss", "Снижение подачи питательной воды"], "rod.stuck": ["制御棒の固着", "Rod stuck", "Заедание стержня"],
    "rod.driveFailure": ["制御棒駆動の故障", "Rod drive failure", "Отказ привода СУЗ"], "leak.steam": ["蒸気の漏れ", "Steam leak", "Течь пара"],
    "leak.coolant": ["冷却材の漏れ", "Coolant leak", "Течь теплоносителя"], "mcp.vib": ["主循環ポンプの振動", "MCP vibration", "Вибрация ГЦН"], "power.loss": ["全交流電源喪失", "Station blackout", "Потеря электропитания"],
    "rcp.trip": ["一次冷却材ポンプ停止", "RCP trip", "Отключение ГЦН"], "boron.dilution": ["意図しない希釈", "Inadvertent dilution", "Непреднамеренное разбавление"],
    "recirc.trip": ["再循環ポンプ停止", "Recirculation pump trip", "Отключение ГЦН рециркуляции"], "feed.heaterLoss": ["給水加熱の喪失", "Loss of feedwater heating", "Потеря подогрева питательной воды"],
    "msiv.spuriousClose": ["主蒸気隔離弁の誤閉", "Spurious MSIV closure", "Ложное закрытие БЗОК"], "rod.scramFail": ["スクラム失敗", "Scram failure (ATWS)", "Отказ АЗ"],
    "mill.trip": ["ミル停止", "Coal mill trip", "Отключение мельницы"], "fan.trip": ["押込送風機停止", "FD fan trip", "Отключение дутьевого вентилятора"],
    "sgtr": ["SG 伝熱管破断", "SG tube rupture", "Разрыв трубки ПГ"], "leak.tube": ["水壁管の漏れ", "Boiler tube leak", "Течь экранной трубы"], "runback.fail": ["ランバック不作動", "Runback failure", "Отказ разгрузки"],
    "st.trip": ["蒸気タービントリップ", "Steam turbine trip", "Отключение паровой турбины"], "gt.trip": ["ガスタービントリップ", "Gas turbine trip", "Отключение ГТ"],
    "fuel.press": ["燃料ガスの供給圧力の低下", "Fuel gas supply pressure drop", "Падение давления топл. газа"], "ign.fail": ["点火の失敗", "Ignition failure", "Отказ зажигания"],
    "igv.stuck": ["IGV の固着", "IGV stuck", "Заедание ВНА"], "inlet.clog": ["吸気フィルタの詰まり", "Inlet filter clogging", "Засорение входного фильтра"],
    "unit.trip": ["号機のトリップ", "Unit trip", "Отключение агрегата"], "gv.stuck": ["ガイドベーンの固着", "Guide vane stuck", "Заедание НА"]
  };
  var MODE = { drift: ["ずれ続ける", "drift", "дрейф"], bias: ["一定のずれ", "bias", "смещение"], freeze: ["固まる", "frozen", "залип"], noise: ["振れる", "noisy", "шум"] };
  function faultText(spec) {
    var n = FN[spec.type] ? T3.apply(null, FN[spec.type]) : spec.type;
    if (spec.type === "sensor") n += " (" + spec.channel + ", " + (MODE[spec.mode] ? T3.apply(null, MODE[spec.mode]) : spec.mode) + (spec.value != null ? " " + spec.value : "") + ")";
    else if (spec.target != null) n += " (" + spec.target + ")";
    else if (spec.value != null && typeof spec.value === "number" && spec.type !== "pump.trip") n += " (" + spec.value + ")";
    return n;
  }
  // 運転員の操作の名前(振り返り用)。'call:<関数>:<値>' と 1号機の 'act:'・'pump:'
  var ACT = {
    setPumpsRunning: ["ポンプ運転台数", "Pumps running", "Насосов в работе"], selectRodGroup: ["制御棒 群の切替", "Rod group select", "Выбор группы стержней"], stopRods: ["制御棒 停止", "Rods stop", "Стоп стержней"], commandRods: ["制御棒 位置指令", "Rod position demand", "Задание положения стержней"],
    moveRods: ["制御棒 移動", "Rod move", "Перемещение стержней"], az5: ["スクラム", "Scram", "АЗ"], scram: ["スクラム", "Scram", "АЗ"], manualScram: ["手動スクラム(片系)", "Manual scram (one channel)", "Ручная АЗ (один канал)"],
    insertRodsAlternate: ["制御棒 手動挿入", "Manual rod insertion", "Ручной ввод стержней"], resetScram: ["スクラム リセット", "Scram reset", "Сброс АЗ"],
    setTurbineValve: ["タービン弁", "Turbine valve", "Клапан турбины"], tripTurbine: ["タービントリップ", "Turbine trip", "Отключение турбины"],
    resetTurbine: ["タービン リセット・昇速", "Turbine reset / roll", "Сброс и разворот турбины"], closeBreaker: ["遮断器 入 (並列)", "Breaker close (sync)", "Включение выключателя"],
    openBreaker: ["遮断器 切 (解列)", "Breaker open", "Отключение выключателя"], commandSynchronize: ["遮断器 入 (並列)", "Breaker close (sync)", "Включение выключателя"],
    setGridDemandMW: ["出力指令 MW", "Load demand MW", "Задание нагрузки МВт"], setLoadDemandMW: ["出力指令 MW", "Load demand MW", "Задание нагрузки МВт"],
    setPowerDemandMW: ["出力指令 MW", "Load demand MW", "Задание нагрузки МВт"], setLoadFrac: ["出力指令", "Load demand", "Задание нагрузки"],
    setFeedAuto: ["給水 自動", "Feed auto", "Питание авт."], setFeedValve: ["給水弁", "Feed valve", "Питательный клапан"], setFeedFlow: ["給水流量", "Feed flow", "Расход питания"],
    setFeedMode: ["給水制御", "Feed control mode", "Режим питания"], setBoronMode: ["ホウ素", "Boron", "Бор"],
    setRecircSpeed: ["再循環ポンプ速度", "Recirc pump speed", "Скорость ГЦН"], tripRecircPumps: ["再循環ポンプ停止", "Recirc pumps stop", "Останов ГЦН"],
    setRecircPumpFast: ["再循環ポンプ 低速/高速", "Recirc pump slow/fast", "ГЦН малые/большие обороты"],
    setPressureSetpoint: ["圧力設定", "Pressure setpoint", "Уставка давления"], setTurbineAuto: ["圧力制御 自動", "Pressure control auto", "Регулятор давления авт."],
    setMillsRunning: ["ミル運転台数", "Mills in service", "Мельниц в работе"], setFuelFlow: ["燃料流量", "Fuel flow", "Расход топлива"],
    setGovernorAuto: ["ガバナ 自動", "Governor auto", "Регулятор авт."], setGovValve: ["ガバナ弁", "Governor valve", "Регулирующий клапан"],
    mft: ["MFT", "MFT", "Останов котла"], stopFan: ["送風機 停止", "Fan stop", "Останов вентилятора"], startFan: ["送風機 起動", "Fan start", "Пуск вентилятора"],
    tripGT: ["GT トリップ", "GT trip", "Отключение ГТ"], tripST: ["ST トリップ", "ST trip", "Отключение ПТ"], resetST: ["ST リセット", "ST reset", "Сброс ПТ"],
    setIGV: ["IGV 開度", "IGV position", "Положение ВНА"], setIGVAuto: ["IGV 自動", "IGV auto", "ВНА авт."],
    setUnitsOnline: ["運転台数", "Units online", "Агрегатов в работе"], setGuideVane: ["ガイドベーン", "Guide vane", "Направляющий аппарат"],
    commandTrip: ["トリップ", "Trip", "Отключение"], commandLoadRejection: ["負荷遮断", "Load rejection", "Сброс нагрузки"], setMode: ["運転モード", "Mode", "Режим"]
  };
  // 振り返りに出すのは運転員の操作だけ(画面が値を読むための呼び出し・内部の名前は出さない。評価用の記録 run.actions はそのまま)
  function isOp(kind) {
    var m = /^call:([^:]+)/.exec(kind);
    if (m) return !!ACT[m[1]];
    return /^(act|pump|ack):/.test(kind);
  }
  function actText(kind) {
    var m = /^call:([^:]+)(?::(.*))?$/.exec(kind);
    if (m) { var n = ACT[m[1]]; return (n ? T3.apply(null, n) : m[1]) + (m[2] != null && m[2] !== "" ? " " + m[2] : ""); }
    m = /^act:(.+)$/.exec(kind);
    if (m) {
      // 盤のボタンの名前(画面の言語のまま)で出す
      var el = null; try { el = document.querySelector('[data-act="' + (window.CSS && CSS.escape ? CSS.escape(m[1]) : m[1]) + '"]'); } catch (e) {}
      var t = el && ((el.getAttribute("aria-label") || el.getAttribute("title") || el.textContent || "").replace(/\s+/g, " ").trim());
      return t || m[1];
    }
    m = /^pump:(on|off):(\d+)$/.exec(kind);
    if (m) return (m[1] === "on" ? T3("ポンプ 起動", "Pump start", "Пуск насоса") : T3("ポンプ 停止", "Pump stop", "Останов насоса")) + " " + (+m[2] + 1);
    if (/^ack:/.test(kind)) return T3("警報 確認", "Alarm acknowledge", "Квитирование сигнализации");
    return kind;
  }
  var RES = { success: ["成功", "Success", "Успех"], fail: ["失敗", "Failed", "Неудача"], timeout: ["時間切れ", "Time limit", "Время вышло"], abort: ["中止", "Stopped", "Прервано"], manual: ["終了", "Ended", "Завершено"] };
  function openDebrief() {
    var run = cur.run; if (!run || !window.PPSWin) return;
    var def = cur.def, res = run.result || {};
    if (progW) { var p = progW; progW = null; p.onclose = null; p.close(); }
    if (debW) debW.close();
    debW = PPSWin.open({ title: T3("振り返り", "Debrief", "Разбор") + " — " + L(def.title), icon: IC, x: Math.max(20, boardW() / 2 - 300), y: 50, w: 600, h: Math.min(560, boardH() - 80), minW: 380, minH: 240,
      onclose: function () { debW = null; } });
    if (!debW) return;
    // 時刻順の記録: 故障(ここで初めて見せる)・報告・操作・目標・限界
    var rows = [];
    run.log.forEach(function (e) {
      if (e.type === "fault") rows.push({ t: e.t, k: "flt", s: T3("故障", "Fault", "Отказ"), x: faultText(e.spec) });
      else if (e.type === "say") rows.push({ t: e.t, k: "say", s: e.role, x: L(e.text) });
      else if (e.type === "objective") rows.push({ t: e.t, k: "obj", s: T3("目標", "Goal", "Цель"), x: L(e.text) });
      else if (e.type === "limit") rows.push({ t: e.t, k: e.severity === "fail" ? "lim" : "warn", s: e.severity === "fail" ? T3("限界", "Limit", "Предел") : T3("注意", "Note", "Внимание"), x: L(e.text) });
    });
    run.actions.forEach(function (a) { if (isOp(a.kind)) rows.push({ t: a.t, k: "act", s: T3("操作", "Action", "Действие"), x: actText(a.kind) }); });
    rows.sort(function (a, b) { return a.t - b.t; });
    // 最初の故障から最初の操作までの時間
    var f0 = run.log.filter(function (e) { return e.type === "fault"; })[0];
    var a0 = f0 && run.actions.filter(function (a) { return a.t >= f0.t && isOp(a.kind); })[0];
    var head = (RES[res.result] ? T3.apply(null, RES[res.result]) : res.result) + " · " + mmss(res.t != null ? res.t : run.t);
    var why = res.reason && (res.reason.text ? L(res.reason.text) : "");
    debW.client.innerHTML = '<div class="w7-pad scw-pad"><div class="scw-res scw-' + esc(res.result) + '"></div><p class="scw-why"></p><p class="scw-resp"></p>'
      + '<table class="scw-tl"><tbody></tbody></table><p class="scw-deb"></p></div>'
      + '<div class="w7-foot"><button type="button" class="w7b scw-again"></button><button type="button" class="w7b scw-close"></button></div>';
    $(".scw-res", debW.client).textContent = head;
    $(".scw-why", debW.client).textContent = why || "";
    $(".scw-resp", debW.client).textContent = f0 ? (a0 ? T3("最初の故障から最初の操作まで ", "First action after first fault: ", "От отказа до первого действия: ") + mmss(a0.t - f0.t)
      : T3("故障の後の操作なし", "No action after the fault", "Нет действий после отказа")) : "";
    $(".scw-tl tbody", debW.client).innerHTML = rows.map(function (r) {
      return '<tr class="k-' + r.k + '"><td>' + mmss(r.t) + "</td><td>" + esc(r.s) + "</td><td>" + esc(r.x) + "</td></tr>";
    }).join("");
    $(".scw-deb", debW.client).textContent = L(def.debrief);
    $(".scw-again", debW.client).textContent = T3("もう一度", "Retry", "Повторить");
    $(".scw-close", debW.client).textContent = T3("閉じる", "Close", "Закрыть");
    $(".scw-again", debW.client).addEventListener("click", function () { var d = cur.def; cur.run = null; start(d); });
    // 高さを中身に合わせる(盤からはみ出さない範囲で)
    debW.el.style.height = "auto";
    debW.el.style.height = Math.min(boardH() - 70, Math.max(240, debW.el.offsetHeight + 2)) + "px";
    $(".scw-close", debW.client).addEventListener("click", function () { debW.close(); });
    cur.run = null;
    if (PPSWin.refreshSettings) PPSWin.refreshSettings();
  }

  /* ---------- 設定のウィンドウの「訓練」の欄 ---------- */
  function settingsRow(T) {
    var row = document.createElement("div"); row.className = "w7row";
    var labText = T("シナリオ", "Scenario", "Сценарий");
    var sid = "w7sel-scen";
    var lab = document.createElement("label"); lab.className = "w7l"; lab.setAttribute("for", sid); lab.textContent = labText; row.appendChild(lab);
    var wrap = document.createElement("span"); wrap.className = "w7sel";
    var s = document.createElement("select"); s.id = sid; s.setAttribute("aria-label", labText); s.setAttribute("data-w7key", "sel:scen");
    wrap.appendChild(s); row.appendChild(wrap);
    var go = document.createElement("button"); go.type = "button"; go.className = "w7b"; go.textContent = T("始める", "Start", "Начать"); go.setAttribute("data-w7key", "go:scen");
    row.appendChild(go);
    s.disabled = true; go.disabled = true;
    var syncTitle = function () { var op = s.options[s.selectedIndex]; s.title = op ? op.textContent : ""; };
    s.addEventListener("change", syncTitle);
    loadList().then(function (list) {
      s.innerHTML = "";
      list.forEach(function (d, i) { var o = document.createElement("option"); o.value = i; o.textContent = L(d.title); s.appendChild(o); });
      s.disabled = !list.length; go.disabled = !list.length || !!cur.run;
      syncTitle();
    });
    function mpGuest() { return !!(window.PPSHooks && PPSHooks.isGuest && PPSHooks.isGuest()); }   // マルチプレイのゲストは、ホストが始めた訓練を見る
    go.addEventListener("click", function () {
      if (mpGuest()) return;
      var d = LIST && LIST[+s.value]; if (!d) return;
      if (window.PPSWin && PPSWin.list) PPSWin.list().forEach(function (w) { if (w.el.querySelector(".w7-pad fieldset")) w.close(); });   // 設定のウィンドウは閉じて盤を見せる
      start(d);
    });
    return { g: "train", el: row, sync: function () { go.disabled = !LIST || !LIST.length || !!cur.run || mpGuest(); syncTitle(); } };
  }
  // メニューで選んだシナリオ(?trouble=scenario&scen=<id>)は、盤ができたらすぐ始める(定格運転の状態から)
  function autoStart() {
    var q = new URLSearchParams(location.search), id = q.get("scen");
    if (!id || (q.get("trouble") || "").toLowerCase() !== "scenario") return;
    window.addEventListener("load", function () {
      setTimeout(function () {
        if (window.PPSHooks && PPSHooks.isGuest && PPSHooks.isGuest()) return;   // マルチプレイのゲストは、ホストが始めた訓練を見る
        loadList().then(function (list) {
          var d = list.filter(function (x) { return x.id === id; })[0], n = 0;
          if (!d) return;
          var same = (q.get("ic") || "rated") === ((d.initial && d.initial.ic) || "rated");
          (function go() {   // 盤の計算が 1 回動いてから始める
            if (cur.run) return;
            if (!cur.sim && n++ < 40) { setTimeout(go, 250); return; }
            start(d, same);
          })();
        });
      }, 800);
    });
  }
  autoStart();
  function init() {
    wrapAll();
    if (window.PPSWin && PPSWin.addSettingsRow) PPSWin.addSettingsRow(settingsRow);
    new MutationObserver(function () {
      if (progW && cur.def) { progW.setTitle(L(cur.def.title)); openProgressText(); }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "data-plang"] });
  }
  function openProgressText() {
    if (!progW) return;
    var b = $(".scw-brief", progW.client); if (b) b.textContent = L(cur.def.brief);
    var st = $(".scw-stop", progW.client); if (st) st.textContent = T3("やめる", "Stop", "Стоп");
    var ul = $(".scw-obj", progW.client); if (ul) ul.dataset.k = "";
    paintProgress();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.PPSScenWin = { start: start, abort: abort, current: function () { return cur.run; }, list: loadList, plant: PLANT };
})();
