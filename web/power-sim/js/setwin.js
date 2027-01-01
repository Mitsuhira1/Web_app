/* Windows 7 風のウィンドウと、設定のウィンドウ(全号機共通)。2026-12-07 ユーザーの指示:
 * - 時間倍率(模擬速度)・故障・言語などは、すべて設定のウィンドウの中だけに出す(上の帯の模擬速度は外す)。
 * - 設定・マニュアルは Windows 7 のような浮いたウィンドウ。タイトルの帯で動かし、縁・角のドラッグで大きさを変える。
 *   枠を押した時はボタンの音ではなくマウスのクリック音。最小化したウィンドウはタブの列の右の空き場所に並ぶ。同時に複数開ける。
 * 作り: 各号機の今の設定のボタン(上の帯の模擬速度、RBMK の #settings、2・3・8〜10号機の #setPop)は消さずに隠して残し、
 *   ウィンドウのラジオボタン・選択欄を押すと、その元のボタンを押す(各号機の処理はそのまま動く)。元のボタンの on/sel を見て表示をそろえる。 */
(function () {
  "use strict";
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var $$ = function (q, r) { return [].slice.call((r || document).querySelectorAll(q)); };
  var isJa = function () { return (document.documentElement.getAttribute("data-plang") || document.documentElement.lang || "ja").toLowerCase().indexOf("ja") === 0; };
  var isRu = function () { return (document.documentElement.getAttribute("data-plang") || document.documentElement.lang || "").toLowerCase().indexOf("ru") === 0; };
  var en = function () { return !isJa(); };
  var T = function (ja, e, ru) { return isJa() ? ja : (isRu() && ru ? ru : e); };

  /* ---------- 音: ウィンドウの枠を押した時のマウスのクリック音(合成。2 回のカチッ) ---------- */
  var AC = null;
  function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } return AC; }
  function mouseClick() {
    if (window.PPSSound) return;   // 全号機の音(js/sound.js)が、押した所に合わせてクリック音を鳴らす
    var c = ac(); if (!c) return;
    if (c.state === "suspended") c.resume();
    [0, 0.055].forEach(function (t0, i) {
      var n = Math.floor(c.sampleRate * 0.012), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      for (var k = 0; k < n; k++) d[k] = (Math.random() * 2 - 1) * Math.pow(1 - k / n, 6);
      var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = b; f.type = "bandpass"; f.frequency.value = i ? 3200 : 4200; f.Q.value = 0.9; g.gain.value = i ? 0.18 : 0.3;
      s.connect(f); f.connect(g); g.connect(c.destination); s.start(c.currentTime + t0);
    });
  }

  /* ---------- ウィンドウ & 統一レイヤー管理 (前面・Esc・フォーカス) ---------- */
  var wins = [], layers = [], zTop = 500, host = null, tasks = null;
  function board() { return $("#simStage > #app, #simStage > #panel, #simStage > #board") || $("#app,#panel,#board"); }
  function scale() { var V = window.PPSViewport; if (V && V.uiScale) return V.uiScale(); var b = board(); if (!b || !b.offsetWidth) return 1; return b.getBoundingClientRect().width / b.offsetWidth || 1; }   // ウィンドウ・メニューは盤の拡大に付いていかない(viewport.js)
  function focusables(root) {
    return $$('button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', root)
      .filter(function (el) { return !el.hidden && el.offsetParent !== null; });
  }
  function focusInside(el, prefer) {
    var f = prefer || focusables(el)[0];
    if (f && f.focus) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
  }
  function raiseLayer(layer) {
    var idx = layers.indexOf(layer);
    if (idx >= 0) layers.splice(idx, 1);
    layers.push(layer);
    if (layer.el) layer.el.style.zIndex = ++zTop;
  }
  function removeLayer(layer) {
    var idx = layers.indexOf(layer);
    if (idx >= 0) layers.splice(idx, 1);
  }
  function topVisibleLayer() {
    for (var i = layers.length - 1; i >= 0; i--) {
      var L = layers[i];
      if (L && L.isOpen && L.isOpen()) return L;
    }
    return null;
  }
  function ensureHost() {
    if (host && host.isConnected) return host;
    var b = board(); if (!b) return null;
    if (getComputedStyle(b).position === "static") b.style.position = "relative";
    host = document.createElement("div"); host.id = "w7host"; host.setAttribute("data-nolang", "");
    b.appendChild(host);
    // 最小化したウィンドウの置き場: タブの列の右
    var tab = $("#tabMain, #tabMainBtn");
    var row = tab ? tab.parentElement : $("#tabs");
    tasks = document.createElement("div"); tasks.id = "w7Tasks"; tasks.setAttribute("data-nolang", "");
    if (row) { var sp = $(":scope > .sp", row); if (sp && row.id === "tabs") sp.after(tasks); else row.appendChild(tasks); }
    else b.appendChild(tasks);
    return host;
  }
  function drag(mv, onend) {
    var up = function () { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); if (onend) onend(); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
  }
  // ガラスの光の筋は画面に固定(窓を動かすと、筋の上を窓が滑る。css/win7frame.css の --gx/--gy)
  function glass(w) { w.style.setProperty("--gx", -w.offsetLeft + "px"); w.style.setProperty("--gy", -w.offsetTop + "px"); }
  function clampWin(me) {
    if (!me || !me.el || !me.el.isConnected || me.max || me.min) return;
    var B = board(); if (!B) return;
    var bw = B.offsetWidth, bh = B.offsetHeight;
    if (!bw || !bh) return;
    var w = me.el;
    var curW = w.offsetWidth || parseFloat(w.style.width) || 320;
    var curH = w.offsetHeight || parseFloat(w.style.height) || 220;
    var W = Math.min(curW, Math.max(200, bw - 8));
    var H = Math.min(curH, Math.max(140, bh - 8));
    if (Math.abs(W - curW) > 1) w.style.width = W + "px";
    if (Math.abs(H - curH) > 1) w.style.height = H + "px";
    var ox = isFinite(parseFloat(w.style.left)) ? parseFloat(w.style.left) : w.offsetLeft;
    var oy = isFinite(parseFloat(w.style.top)) ? parseFloat(w.style.top) : w.offsetTop;
    // タイトル帯と右上の最小化/最大化/×ボタンが必ず盤の内側に収まるよう座標を補正する
    var maxX = Math.max(0, bw - W);
    var maxY = Math.max(0, bh - 34);
    var nx = Math.max(0, Math.min(maxX, ox));
    var ny = Math.max(0, Math.min(maxY, oy));
    w.style.left = nx + "px";
    w.style.top = ny + "px";
    glass(w);
  }
  // 濃い(アクティブ)のは、最後に触ったウィンドウ 1 つだけ。盤(デスクトップにあたる)や上の帯を触ると、どれも薄くなる。
  // 閉じた・最小化した時は、残りの一番上のウィンドウが濃くなる(Windows 7 と同じ。2026-12-12 ユーザー「暗くなる基準がわからない」)
  function front(me) {
    raiseLayer(me._layer);
    wins.forEach(function (x) { x.el.classList.toggle("w7-act", x === me); });
  }
  function deactivate() { wins.forEach(function (x) { x.el.classList.remove("w7-act"); }); }
  function frontTop() {
    var top = null, z = -1;
    wins.forEach(function (x) { var zi = +x.el.style.zIndex || 0; if (!x.min && x.el.isConnected && zi > z) { z = zi; top = x; } });
    if (top) front(top); else deactivate();
  }
  document.addEventListener("pointerdown", function (e) {
    if (!wins.length || !e.target.closest) return;
    if (e.target.closest(".w7,.w7-task,#w7Tasks")) return;
    deactivate();
  }, true);
  function toggleMax(me) {
    me.max = !me.max;
    me.el.classList.toggle("w7-maxd", me.max);
    capTitles(me); glass(me.el);
    if (!me.max) clampWin(me);
  }
  function close(me) {
    removeLayer(me._layer);
    me.el.remove();
    if (me.tab) me.tab.remove();
    wins = wins.filter(function (x) { return x !== me; });
    frontTop();
    if (me.onclose) me.onclose();
    else if (me.opener && me.opener.isConnected) { try { me.opener.focus(); } catch (e) {} }
  }
  function restore(me) {
    if (!me.min) return;
    me.min = false;
    me.el.classList.remove("w7-hid");
    if (me.tab) me.tab.remove();
    me.tab = null;
    front(me);
    clampWin(me);
    focusInside(me.el, focusables(me.client)[0] || $(".w7-cls", me.el));
    if (me.onstate) me.onstate();
  }
  function minimize(me) {
    if (me.min) return;
    me.min = true; me.el.classList.add("w7-hid"); me.el.classList.remove("w7-act"); frontTop();
    var t = document.createElement("button"); t.type = "button"; t.className = "w7-task";
    t.innerHTML = '<span class="w7-ic">' + me.icon + '</span><span class="w7-tn"></span>';
    $(".w7-tn", t).textContent = me.title;
    t.title = me.title;
    t.setAttribute("aria-label", T("復元: ", "Restore: ", "Восстановить: ") + me.title);
    t.addEventListener("click", function () { mouseClick(); restore(me); });
    tasks.appendChild(t); me.tab = t;
    t.focus();
    if (me.onstate) me.onstate();
  }
  function Win(o) {
    if (!ensureHost()) return null;
    var w = document.createElement("div"); w.className = "w7"; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "false"); w.setAttribute("aria-label", o.title);
    w.innerHTML = '<i class="w7-g"></i><i class="w7-g"></i><i class="w7-g"></i><i class="w7-g"></i><div class="w7-frame"><div class="w7-tb"><span class="w7-ic" aria-hidden="true">' + o.icon + '</span><span class="w7-tt"></span>'
      + '<span class="w7-cap"><button type="button" class="w7-min"><i></i></button><button type="button" class="w7-max"><i></i></button><button type="button" class="w7-cls"><i></i></button></span></div>'
      + '<div class="w7-client"></div></div>'
      + ["n", "s", "e", "w", "ne", "nw", "se", "sw"].map(function (d) { return '<div class="w7-rs w7-' + d + '" data-rs="' + d + '"></div>'; }).join("");
    $(".w7-tt", w).textContent = o.title;
    var B = board(), bw = B.offsetWidth, bh = B.offsetHeight;
    var W = Math.min(o.w, Math.max(200, bw - 20)), H = Math.min(o.h, Math.max(140, bh - 20));
    var x = Math.max(0, Math.min(o.x, Math.max(0, bw - W))), y = Math.max(0, Math.min(o.y, Math.max(0, bh - H)));
    w.style.cssText = "left:" + x + "px;top:" + y + "px;width:" + W + "px;height:" + H + "px";
    host.appendChild(w); glass(w);
    var me = { el: w, title: o.title, icon: o.icon, min: false, max: false, tab: null, client: $(".w7-client", w), onclose: o.onclose, onstate: o.onstate, opener: o.opener || null };
    me._layer = { el: w, isOpen: function () { return me.el.isConnected && !me.min; }, close: function () { close(me); } };
    wins.push(me); front(me);
    w.addEventListener("pointerdown", function (e) { front(me); if (e.target.closest(".w7-tb,.w7-rs,.w7-cap button")) mouseClick(); }, true);
    w.addEventListener("focusin", function () { front(me); });
    // Tab / Shift+Tab はこのウィンドウ内で循環させ、背面の操作盤へ誤入力が漏れないようにする
    w.addEventListener("keydown", function (e) {
      if (e.key !== "Tab" || me.min) return;
      var list = focusables(w);
      if (!list.length) return;
      var first = list[0], last = list[list.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !w.contains(document.activeElement)) { e.preventDefault(); last.focus(); }
      } else {
        if (document.activeElement === last || !w.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      }
    });
    // 動かす(タイトルの帯)。タイトル帯と×ボタンが盤の外へ出ないようにする
    $(".w7-tb", w).addEventListener("pointerdown", function (e) {
      if (e.target.closest(".w7-cap") || me.max) return; e.preventDefault();
      var sx = e.clientX, sy = e.clientY, ox = w.offsetLeft, oy = w.offsetTop, k = scale(), bw2 = B.offsetWidth, bh2 = B.offsetHeight;
      var maxX = Math.max(0, bw2 - w.offsetWidth), maxY = Math.max(0, bh2 - 34);
      drag(function (ev) {
        var nx = ox + (ev.clientX - sx) / k, ny = oy + (ev.clientY - sy) / k;
        w.style.left = Math.max(0, Math.min(maxX, nx)) + "px";
        w.style.top = Math.max(0, Math.min(maxY, ny)) + "px";
        glass(w);
      }, function () { clampWin(me); });
    });
    $(".w7-tb", w).addEventListener("dblclick", function (e) { if (!e.target.closest(".w7-cap")) toggleMax(me); });
    // 大きさを変える(縁・角)
    $$(".w7-rs", w).forEach(function (h) {
      h.addEventListener("pointerdown", function (e) {
        if (me.max) return; e.preventDefault();
        var d = h.dataset.rs, sx = e.clientX, sy = e.clientY, k = scale(), bw2 = B.offsetWidth, bh2 = B.offsetHeight;
        var r = { x: w.offsetLeft, y: w.offsetTop, w: w.offsetWidth, h: w.offsetHeight }, MW = o.minW || 260, MH = o.minH || 160;
        drag(function (ev) {
          var dx = (ev.clientX - sx) / k, dy = (ev.clientY - sy) / k, X = r.x, Y = r.y, ww = r.w, hh = r.h;
          if (d.indexOf("e") >= 0) ww = Math.max(MW, Math.min(bw2 - X, r.w + dx));
          if (d.indexOf("s") >= 0) hh = Math.max(MH, Math.min(bh2 - Y, r.h + dy));
          if (d.indexOf("w") >= 0) { ww = Math.max(MW, Math.min(r.x + r.w, r.w - dx)); X = r.x + r.w - ww; }
          if (d.indexOf("n") >= 0) { hh = Math.max(MH, r.h - dy); Y = Math.max(0, r.y + r.h - hh); hh = r.y + r.h - Y; }
          w.style.left = X + "px"; w.style.top = Y + "px"; w.style.width = ww + "px"; w.style.height = hh + "px";
          glass(w);
        }, function () { clampWin(me); });
      });
    });
    $(".w7-min", w).addEventListener("click", function () { minimize(me); });
    $(".w7-max", w).addEventListener("click", function () { toggleMax(me); });
    $(".w7-cls", w).addEventListener("click", function () { close(me); });
    me.setTitle = function (t) { me.title = t; $(".w7-tt", w).textContent = t; w.setAttribute("aria-label", t); if (me.tab) { $(".w7-tn", me.tab).textContent = t; me.tab.title = t; } };
    me.close = function () { close(me); };
    me.show = function () { if (me.min) restore(me); else { front(me); clampWin(me); focusInside(me.el, focusables(me.client)[0] || $(".w7-cls", me.el)); } };
    me.focus = function () { focusInside(me.el, focusables(me.client)[0] || $(".w7-cls", me.el)); };
    me.clamp = function () { clampWin(me); };
    capTitles(me);
    return me;
  }
  function capTitles(me) {
    var bMin = $(".w7-min", me.el), bMax = $(".w7-max", me.el), bCls = $(".w7-cls", me.el);
    var tMin = T("最小化", "Minimize", "Свернуть");
    var tMax = me.max ? T("元に戻す", "Restore", "Восстановить") : T("最大化", "Maximize", "Развернуть");
    var tCls = T("閉じる", "Close", "Закрыть");
    bMin.title = tMin; bMin.setAttribute("aria-label", tMin);
    bMax.title = tMax; bMax.setAttribute("aria-label", tMax);
    bCls.title = tCls; bCls.setAttribute("aria-label", tCls);
  }

  var IC_SET = '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M8 1.3l1.2.2.4 1.6 1.1.5 1.4-.9 1 .8.8 1-.9 1.4.5 1.1 1.6.4.2 1.2-.2 1.2-1.6.4-.5 1.1.9 1.4-.8 1-1 .8-1.4-.9-1.1.5-.4 1.6-1.2.2-1.2-.2-.4-1.6-1.1-.5-1.4.9-1-.8-.8-1 .9-1.4-.5-1.1-1.6-.4L1.3 8l.2-1.2 1.6-.4.5-1.1-.9-1.4.8-1 1-.8 1.4.9 1.1-.5.4-1.6z" fill="#8a96a6" stroke="#3d4654" stroke-width=".8"/><circle cx="8" cy="8" r="2.4" fill="#e9eef5" stroke="#3d4654"/></svg>';
  var IC_MAN = '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M2.5 2.5 h7 l3.5 3.5 v8 h-10.5 Z" fill="#fff" stroke="#4a5f80"/><path d="M4.5 7 h6 M4.5 9 h6 M4.5 11 h4.5" stroke="#4a78b8"/></svg>';

  /* ---------- 設定のウィンドウ: 各号機の今の設定のボタンを集める ---------- */
  function isOn(b) { return b.classList.contains("on") || b.classList.contains("sel") || b.getAttribute("aria-pressed") === "true" || b.getAttribute("aria-checked") === "true"; }
  function txt(b) { return (b.textContent || "").replace(/\s+/g, " ").trim(); }
  // 元の行の名前(日本語)から、ウィンドウの中の置き場と名前を決める
  var KIND = {
    "模擬速度": { g: "sim", ja: "模擬速度", en: "Sim speed", ru: "Скорость" },
    "燃焼計算": { g: "sim", ja: "燃焼計算", en: "Burnup", ru: "Выгорание" },
    "故障模擬": { g: "sim", ja: "故障", en: "Failures", ru: "Неисправн." },
    "表示言語": { g: "lang", ja: "操作盤の表記", en: "Panel labels", ru: "Язык панели", sel: true },
    "音": { g: "snd", ja: "音量", en: "Volume", ru: "Громкость" },
    "プラント": { g: "plant", ja: "号機", en: "Unit", ru: "Энергоблок", sel: true, go: ["開く", "Open", "Открыть"] },
    "初期条件": { g: "plant", ja: "初期条件", en: "Initial cond.", ru: "Нач. режим", sel: true, go: ["この条件で始める", "Start with this", "Запустить"] }
  };
  var GROUP = [
    ["prof", "プロフィール", "Profile", "Профиль"],
    ["sim", "模擬", "Simulation", "Моделирование"],
    ["train", "訓練", "Training", "Тренировка"],
    ["lang", "言語", "Language", "Язык"],
    ["snd", "音", "Sound", "Звук"],
    ["plant", "号機・初期条件", "Unit / initial conditions", "Блок / начальный режим"],
    ["etc", "その他", "Other", "Прочее"]
  ];
  var EXT = [];   // ほかの部品が足す行(js/scenwin.js の訓練シナリオなど)。fn(T) が { g: 置き場, el: 行 } を返す
  function jaName(el) {
    // 言葉の置き換え(i18n)の前の日本語を使う。英語・露語表示中は I18N_REV で戻す
    var t = txt(el);
    try { var tn = el.firstChild; if (tn && tn.nodeType === 3 && typeof _orig !== "undefined" && _orig.has(tn)) return String(_orig.get(tn)).trim(); } catch (e) {}
    if (typeof I18N_REV !== "undefined" && I18N_REV[t]) return I18N_REV[t];
    var REV = { "SIM RATE": "模擬速度", "SIM SPEED": "模擬速度", "PLANT": "プラント", "INITIAL CONDITION": "初期条件", "INIT COND": "初期条件", "LANGUAGE": "表示言語", "DISPLAY LANGUAGE": "表示言語", "SOUND": "音", "BURNUP": "燃焼計算", "MALFUNCTION": "故障模擬", "FAILURES": "故障模擬" };
    return REV[t.toUpperCase()] || t;
  }
  function collect() {
    var rows = [];
    var rates = $("#simbar .sb-rates");
    if (rates) rows.push({ key: "模擬速度", btns: $$("button", rates) });
    var st = $("#settings");   // 1号機
    if (st) {
      $$(".secT", st).forEach(function (h) {
        var r = h.nextElementSibling; if (!r || !r.classList.contains("styRow")) return;
        rows.push({ key: jaName(h), btns: $$("button", r) });
      });
    }
    var pop = $("#setPop");   // 2・3・8〜10号機
    if (pop) {
      $$(".setrow", pop).forEach(function (r) {
        var l = $(".setlab", r); if (!l) return;
        rows.push({ key: jaName(l), btns: $$("button", r) });
      });
    }
    return withUnits(rows.filter(function (r) { return r.btns.length; }));
  }
  // 号機の行: どの号機のページでも 10 基を並べる。ページに切替のボタンが無い号機の分は、ここで作る
  var ORDER = ["rbmk", "pwr", "bwr", "bn800", "candu6", "vver1200", "gthtr300", "steam", "gtcc", "hydro"];
  function unitOf(b) { var v = (b.dataset && (b.dataset.plant || b.dataset.href)) || ""; return ORDER.filter(function (u) { return v.indexOf(u) >= 0; })[0]; }
  function withUnits(rows) {
    var p = location.pathname, me = ORDER.filter(function (u) { return p.indexOf("/" + u + (u === "rbmk" ? ".html" : "/")) >= 0; })[0];
    if (!me) return rows;
    var row = rows.filter(function (r) { return r.key === "プラント"; })[0], had = {};
    if (!row) { row = { key: "プラント", btns: [] }; var at = rows.findIndex(function (r) { return r.key === "初期条件"; }); rows.splice(at < 0 ? rows.length : at, 0, row); }
    row.btns.forEach(function (b) { had[unitOf(b)] = b; });
    row.btns = ORDER.map(function (u) {
      if (had[u]) return had[u];
      var b = document.createElement("button"); b.dataset.plant = u; if (u === me) b.className = "on";
      b.addEventListener("click", function () {
        if (u === me) return;
        var dest = (me === "rbmk" ? "" : "../") + (u === "rbmk" ? "rbmk.html" : u + "/"), sc = new URLSearchParams(location.search).get("scale");
        location.href = window.PPSShell && window.PPSShell.plantHref ? window.PPSShell.plantHref(dest, sc) : dest;
      });
      return b;
    });
    return rows;
  }

  // 号機の選択欄は、号機の名前(もとにした型)で出す
  var UNIT = { rbmk: ["1号機 RBMK-1000", "Unit 1 RBMK-1000"], pwr: ["2号機 PWR 412型", "Unit 2 PWR Model 412"], bwr: ["3号機 BWR-5", "Unit 3 BWR-5"],
    bn800: ["4号機 BN-800", "Unit 4 BN-800"], candu6: ["5号機 CANDU 6", "Unit 5 CANDU 6"], vver1200: ["6号機 VVER-1200", "Unit 6 VVER-1200"], gthtr300: ["7号機 GTHTR300", "Unit 7 GTHTR300"],
    steam: ["8号機 N600-16.7/538/538", "Unit 8 N600-16.7/538/538"], gtcc: ["9号機 M701JAC", "Unit 9 M701JAC"], hydro: ["10号機 奥多々良木型", "Unit 10 Okutataragi Type"] };
  function optName(b) { var u = UNIT[unitOf(b)]; return u ? T(u[0], u[1]) : txt(b); }
  var setW = null, rows = [], sync = null;
  function syncSetBtnAria() {
    var expanded = !!(setW && setW.el.isConnected && !setW.min);
    $$("#gearBtn, #setBtn").forEach(function (b) {
      b.setAttribute("aria-haspopup", "dialog");
      b.setAttribute("aria-expanded", expanded ? "true" : "false");
    });
  }
  function settingsBody() {
    rows = collect();
    var pad = document.createElement("div"); pad.className = "w7-pad";
    var groups = {};
    GROUP.forEach(function (g) {
      var fs = document.createElement("fieldset"); fs.innerHTML = "<legend></legend>"; fs.firstChild.textContent = T(g[1], g[2], g[3]);
      groups[g[0]] = fs;
    });
    var syncers = [];
    rows.forEach(function (r, ri) {
      var k = KIND[r.key] || { g: "etc", ja: r.key, en: r.key };
      var row = document.createElement("div"); row.className = "w7row";
      var labelText = T(k.ja, k.en, k.ru);
      if (k.sel) {
        var sid = "w7sel-" + ri;
        var lab = document.createElement("label"); lab.className = "w7l"; lab.setAttribute("for", sid); lab.textContent = labelText; row.appendChild(lab);
        var wrap = document.createElement("span"); wrap.className = "w7sel";
        var s = document.createElement("select"); s.id = sid; s.setAttribute("data-w7key", "sel:" + r.key); s.setAttribute("aria-label", labelText);
        r.btns.forEach(function (b, i) { var op = document.createElement("option"); op.value = i; op.textContent = optName(b); s.appendChild(op); });
        var syncTitle = function () { var op = s.options[s.selectedIndex]; s.title = op ? op.textContent : ""; };
        wrap.appendChild(s); row.appendChild(wrap);
        if (k.go) {
          var go = document.createElement("button"); go.type = "button"; go.className = "w7b"; go.textContent = T(k.go[0], k.go[1], k.go[2]);
          go.setAttribute("data-w7key", "go:" + r.key);
          go.addEventListener("click", function () { var b = r.btns[+s.value]; if (!b) return; b.click(); var w = go.closest(".w7") || go.closest("[role=dialog]"), x = w && w.querySelector(".w7-cls"); if (x && r.key === "初期条件") x.click(); });   // 始めたら設定の窓は閉じる(盤の上に残っていた。2026-12-31)
          row.appendChild(go);
          // 選んだだけでは変えない。今の物を選び直した時は、ボタンを押すまでそのまま
          syncers.push(function () { if (document.activeElement === s) return; var i = r.btns.findIndex(isOn); if (i >= 0 && !s.dataset.touched) s.value = i; syncTitle(); });
          s.addEventListener("change", function () { s.dataset.touched = "1"; syncTitle(); });
        } else {
          s.addEventListener("change", function () { syncTitle(); var b = r.btns[+s.value]; if (b) b.click(); });
          syncers.push(function () { if (document.activeElement === s) return; var i = r.btns.findIndex(isOn); if (i >= 0) s.value = i; syncTitle(); });
        }
      } else {
        var lab2 = document.createElement("span"); lab2.className = "w7l"; lab2.textContent = labelText; row.appendChild(lab2);
        var grp = document.createElement("span"); grp.className = "w7grp"; grp.setAttribute("role", "radiogroup"); grp.setAttribute("aria-label", labelText);
        r.btns.forEach(function (b, bi) {
          var l = document.createElement("label"); l.className = "w7r";
          var inp = document.createElement("input"); inp.type = "radio"; inp.name = "w7r" + ri; inp.setAttribute("data-w7key", "rad:" + r.key + ":" + bi);
          var i = document.createElement("i"), t = document.createElement("span"); t.textContent = txt(b);
          l.appendChild(inp); l.appendChild(i); l.appendChild(t); grp.appendChild(l);
          inp.addEventListener("change", function () { if (inp.checked && !isOn(b)) b.click(); setTimeout(syncAll, 30); });
          syncers.push(function () { inp.checked = isOn(b); inp.disabled = b.disabled || b.getAttribute("aria-disabled") === "true"; });
        });
        row.appendChild(grp);
      }
      groups[k.g].appendChild(row);
    });
    EXT.forEach(function (fn) { try { var r = fn(T); if (r && r.el) { groups[r.g] ? groups[r.g].appendChild(r.el) : groups.etc.appendChild(r.el); if (r.sync) syncers.push(r.sync); } } catch (e) {} });
    GROUP.forEach(function (g) { if (groups[g[0]].children.length > 1) pad.appendChild(groups[g[0]]); });
    var foot = document.createElement("div"); foot.className = "w7-foot";
    var cl = document.createElement("button"); cl.type = "button"; cl.className = "w7b"; cl.textContent = T("閉じる", "Close", "Закрыть");
    cl.setAttribute("data-w7key", "__close");
    cl.addEventListener("click", function () { if (setW) setW.close(); });
    foot.appendChild(cl);
    function syncAll() { syncers.forEach(function (f) { f(); }); }
    sync = syncAll; syncAll();
    return [pad, foot];
  }
  function fill(me) {
    var hadFocus = me.el.contains(document.activeElement);
    var activeKey = hadFocus && document.activeElement ? document.activeElement.getAttribute("data-w7key") : null;
    me.client.innerHTML = "";
    settingsBody().forEach(function (n) { me.client.appendChild(n); });
    if (hadFocus) {
      var target = activeKey ? $('[data-w7key="' + activeKey.replace(/"/g, '\\"') + '"]', me.client) : null;
      focusInside(me.el, target || focusables(me.client)[0]);
    }
    clampWin(me);
  }
  function openSettings(btn) {
    if (setW && setW.el.isConnected) { setW.show(); syncSetBtnAria(); return; }
    var B = board(); if (!B) return;
    var bw = B.offsetWidth;
    setW = Win({
      title: T("設定", "Settings", "Настройки"), icon: IC_SET, x: bw - 500, y: 56, w: 480, h: 420, minW: 360, minH: 220, opener: btn,
      onstate: syncSetBtnAria,
      onclose: function () { setW = null; syncSetBtnAria(); if (btn && btn.isConnected) btn.focus(); }
    });
    if (!setW) return;
    fill(setW);
    // 高さを中身に合わせる(盤からはみ出さない範囲で)
    setW.el.style.height = "auto";
    var need = setW.el.offsetHeight + 2;
    setW.el.style.height = Math.min(B.offsetHeight - 70, Math.max(220, need)) + "px";
    clampWin(setW);
    syncSetBtnAria();
    var f = focusables(setW.client)[0]; if (f) f.focus({ preventScroll: true });
  }

  /* ---------- つなぐ ---------- */
  function start() {
    document.documentElement.classList.add("pps-setwin");
    syncSetBtnAria();
    // 上の帯の「設定」: 元の引き出し(#settings)・ポップアップ(#setPop)の代わりにウィンドウを開く
    document.addEventListener("click", function (e) {
      var g = e.target.closest && e.target.closest("#gearBtn, #setBtn");
      if (!g) return;
      e.stopImmediatePropagation(); e.preventDefault();
      openSettings(g);
    }, true);
    // 統一 Escape ハンドラ(capture): 最前面の 1 窓だけ閉じ、背後へ伝播させない
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      // 1. RBMK の保存・読込モーダルが最優先
      var sm = $("#saveModal");
      if (sm && sm.classList.contains("act")) return;   // app.js の専用モーダルハンドラに任せる
      // 2. マニュアルのポップアップメニュー
      var mm = $(".w7menu");
      if (mm && mm.isConnected) return;   // manwin.js のメニューハンドラに任せる
      // 3. 最前面のウィンドウまたは記録データ窓
      var top = topVisibleLayer();
      if (top) {
        e.preventDefault();
        e.stopImmediatePropagation();
        top.close();
      }
    }, true);
    window.addEventListener("resize", function () { wins.forEach(clampWin); });
    if (typeof ResizeObserver !== "undefined") {
      var bd = board();
      if (bd) new ResizeObserver(function () { wins.forEach(clampWin); }).observe(bd);
    }
    // 元のボタンの状態(on/sel)が変わったら、ウィンドウの表示もそろえる
    var t = 0;
    new MutationObserver(function () { if (!sync || t) return; t = setTimeout(function () { t = 0; if (sync && setW) sync(); }, 50); })
      .observe(document.body, { attributes: true, subtree: true, attributeFilter: ["class", "aria-pressed", "aria-checked", "disabled", "aria-disabled"] });
    // 言語を変えたら、ウィンドウの文字を作り直す(lang / data-plang の両方を監視)
    new MutationObserver(function () {
      wins.forEach(capTitles);
      if (setW) { setW.setTitle(T("設定", "Settings", "Настройки")); fill(setW); }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "data-plang"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.PPSWin = {
    open: Win, openSettings: openSettings, icons: { set: IC_SET, man: IC_MAN }, click: mouseClick,
    list: function () { return wins; },
    raiseLayer: raiseLayer, removeLayer: removeLayer,
    addSettingsRow: function (fn) { EXT.push(fn); if (setW) fill(setW); },
    refreshSettings: function () { if (setW) fill(setW); }
  };
})();
