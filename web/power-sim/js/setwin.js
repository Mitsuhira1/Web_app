/* Windows 7 風のウィンドウと、設定のウィンドウ(全号機共通)。2026-12-07 ユーザーの指示:
 * - 時間倍率(模擬速度)・故障・言語などは、すべて設定のウィンドウの中だけに出す(上の帯の模擬速度は外す)。
 * - 設定・マニュアルは Windows 7 のような浮いたウィンドウ。タイトルの帯で動かし、縁・角のドラッグで大きさを変える。
 *   枠を押した時はボタンの音ではなくマウスのクリック音。最小化したウィンドウはタブの列の右の空き場所に並ぶ。同時に複数開ける。
 * 作り: 各号機の今の設定のボタン(上の帯の模擬速度、RBMK の #settings、2〜6号機の #setPop)は消さずに隠して残し、
 *   ウィンドウのラジオボタン・選択欄を押すと、その元のボタンを押す(各号機の処理はそのまま動く)。元のボタンの on/sel を見て表示をそろえる。 */
(function () {
  "use strict";
  var $ = function (q, r) { return (r || document).querySelector(q); };
  var $$ = function (q, r) { return [].slice.call((r || document).querySelectorAll(q)); };
  var en = function () { return (document.documentElement.lang || "").toLowerCase().indexOf("en") === 0; };
  var T = function (ja, e) { return en() ? e : ja; };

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

  /* ---------- ウィンドウ ---------- */
  var wins = [], zTop = 500, host = null, tasks = null;
  function board() { return $("#simStage > #app, #simStage > #panel, #simStage > #board") || $("#app,#panel,#board"); }
  function scale() { var b = board(); if (!b || !b.offsetWidth) return 1; return b.getBoundingClientRect().width / b.offsetWidth || 1; }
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
  function drag(mv) {
    var up = function () { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
  }
  function front(me) { me.el.style.zIndex = ++zTop; wins.forEach(function (x) { x.el.classList.toggle("w7-act", x === me); }); }
  function toggleMax(me) { me.max = !me.max; me.el.classList.toggle("w7-maxd", me.max); }
  function close(me) { me.el.remove(); if (me.tab) me.tab.remove(); wins = wins.filter(function (x) { return x !== me; }); if (me.onclose) me.onclose(); }
  function restore(me) { if (!me.min) return; me.min = false; me.el.classList.remove("w7-hid"); if (me.tab) me.tab.remove(); me.tab = null; front(me); }
  function minimize(me) {
    if (me.min) return;
    me.min = true; me.el.classList.add("w7-hid");
    var t = document.createElement("button"); t.type = "button"; t.className = "w7-task";
    t.innerHTML = '<span class="w7-ic">' + me.icon + '</span><span class="w7-tn"></span>';
    $(".w7-tn", t).textContent = me.title;
    t.title = me.title;
    t.addEventListener("click", function () { mouseClick(); restore(me); });
    tasks.appendChild(t); me.tab = t;
  }
  function Win(o) {
    if (!ensureHost()) return null;
    var w = document.createElement("div"); w.className = "w7"; w.setAttribute("role", "dialog"); w.setAttribute("aria-label", o.title);
    w.innerHTML = '<div class="w7-frame"><div class="w7-tb"><span class="w7-ic">' + o.icon + '</span><span class="w7-tt"></span>'
      + '<span class="w7-cap"><b class="w7-min"><i></i></b><b class="w7-max"><i></i></b><b class="w7-cls"><i></i></b></span></div>'
      + '<div class="w7-client"></div></div>'
      + ["n", "s", "e", "w", "ne", "nw", "se", "sw"].map(function (d) { return '<div class="w7-rs w7-' + d + '" data-rs="' + d + '"></div>'; }).join("");
    $(".w7-tt", w).textContent = o.title;
    var B = board(), bw = B.offsetWidth, bh = B.offsetHeight;
    var W = Math.min(o.w, bw - 20), H = Math.min(o.h, bh - 20);
    var x = Math.max(0, Math.min(o.x, bw - W)), y = Math.max(0, Math.min(o.y, bh - H));
    w.style.cssText = "left:" + x + "px;top:" + y + "px;width:" + W + "px;height:" + H + "px";
    host.appendChild(w);
    var me = { el: w, title: o.title, icon: o.icon, min: false, max: false, tab: null, client: $(".w7-client", w), onclose: o.onclose };
    wins.push(me); front(me);
    w.addEventListener("pointerdown", function (e) { front(me); if (e.target.closest(".w7-tb,.w7-rs,.w7-cap b")) mouseClick(); }, true);
    // 動かす(タイトルの帯)。タイトルの帯が盤の外へ出ないようにする
    $(".w7-tb", w).addEventListener("pointerdown", function (e) {
      if (e.target.closest(".w7-cap") || me.max) return; e.preventDefault();
      var sx = e.clientX, sy = e.clientY, ox = w.offsetLeft, oy = w.offsetTop, k = scale(), bw2 = B.offsetWidth, bh2 = B.offsetHeight;
      drag(function (ev) {
        var nx = ox + (ev.clientX - sx) / k, ny = oy + (ev.clientY - sy) / k;
        w.style.left = Math.max(80 - w.offsetWidth, Math.min(bw2 - 80, nx)) + "px";
        w.style.top = Math.max(0, Math.min(bh2 - 30, ny)) + "px";
      });
    });
    $(".w7-tb", w).addEventListener("dblclick", function (e) { if (!e.target.closest(".w7-cap")) toggleMax(me); });
    // 大きさを変える(縁・角)
    $$(".w7-rs", w).forEach(function (h) {
      h.addEventListener("pointerdown", function (e) {
        if (me.max) return; e.preventDefault();
        var d = h.dataset.rs, sx = e.clientX, sy = e.clientY, k = scale();
        var r = { x: w.offsetLeft, y: w.offsetTop, w: w.offsetWidth, h: w.offsetHeight }, MW = o.minW || 260, MH = o.minH || 160;
        drag(function (ev) {
          var dx = (ev.clientX - sx) / k, dy = (ev.clientY - sy) / k, X = r.x, Y = r.y, ww = r.w, hh = r.h;
          if (d.indexOf("e") >= 0) ww = Math.max(MW, r.w + dx);
          if (d.indexOf("s") >= 0) hh = Math.max(MH, r.h + dy);
          if (d.indexOf("w") >= 0) { ww = Math.max(MW, r.w - dx); X = r.x + r.w - ww; }
          if (d.indexOf("n") >= 0) { hh = Math.max(MH, r.h - dy); Y = Math.max(0, r.y + r.h - hh); hh = r.y + r.h - Y; }
          w.style.left = X + "px"; w.style.top = Y + "px"; w.style.width = ww + "px"; w.style.height = hh + "px";
        });
      });
    });
    $(".w7-min", w).addEventListener("click", function () { minimize(me); });
    $(".w7-max", w).addEventListener("click", function () { toggleMax(me); });
    $(".w7-cls", w).addEventListener("click", function () { close(me); });
    me.setTitle = function (t) { me.title = t; $(".w7-tt", w).textContent = t; w.setAttribute("aria-label", t); if (me.tab) { $(".w7-tn", me.tab).textContent = t; me.tab.title = t; } };
    me.close = function () { close(me); };
    me.show = function () { if (me.min) restore(me); front(me); };
    capTitles(me);
    return me;
  }
  function capTitles(me) {
    $(".w7-min", me.el).title = T("最小化", "Minimize");
    $(".w7-max", me.el).title = T("最大化", "Maximize");
    $(".w7-cls", me.el).title = T("閉じる", "Close");
  }

  var IC_SET = '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M8 1.3l1.2.2.4 1.6 1.1.5 1.4-.9 1 .8.8 1-.9 1.4.5 1.1 1.6.4.2 1.2-.2 1.2-1.6.4-.5 1.1.9 1.4-.8 1-1 .8-1.4-.9-1.1.5-.4 1.6-1.2.2-1.2-.2-.4-1.6-1.1-.5-1.4.9-1-.8-.8-1 .9-1.4-.5-1.1-1.6-.4L1.3 8l.2-1.2 1.6-.4.5-1.1-.9-1.4.8-1 1-.8 1.4.9 1.1-.5.4-1.6z" fill="#8a96a6" stroke="#3d4654" stroke-width=".8"/><circle cx="8" cy="8" r="2.4" fill="#e9eef5" stroke="#3d4654"/></svg>';
  var IC_MAN = '<svg viewBox="0 0 16 16" width="16" height="16"><path d="M2.5 2.5 h7 l3.5 3.5 v8 h-10.5 Z" fill="#fff" stroke="#4a5f80"/><path d="M4.5 7 h6 M4.5 9 h6 M4.5 11 h4.5" stroke="#4a78b8"/></svg>';

  /* ---------- 設定のウィンドウ: 各号機の今の設定のボタンを集める ---------- */
  function isOn(b) { return b.classList.contains("on") || b.classList.contains("sel") || b.getAttribute("aria-pressed") === "true" || b.getAttribute("aria-checked") === "true"; }
  function txt(b) { return (b.textContent || "").replace(/\s+/g, " ").trim(); }
  // 元の行の名前(日本語)から、ウィンドウの中の置き場と名前を決める
  var KIND = {
    "模擬速度": { g: "sim", ja: "模擬速度", en: "Sim speed" },
    "燃焼計算": { g: "sim", ja: "燃焼計算", en: "Burnup" },
    "故障模擬": { g: "sim", ja: "故障", en: "Failures" },
    "表示言語": { g: "lang", ja: "操作盤の表記", en: "Panel labels", sel: true },
    "音": { g: "snd", ja: "音量", en: "Volume" },
    "プラント": { g: "plant", ja: "号機", en: "Unit", sel: true, go: ["開く", "Open"] },
    "初期条件": { g: "plant", ja: "初期条件", en: "Initial cond.", sel: true, go: ["この条件で始める", "Start with this"] }
  };
  var GROUP = [["sim", "模擬", "Simulation"], ["train", "訓練", "Training"], ["lang", "言語", "Language"], ["snd", "音", "Sound"], ["plant", "号機・初期条件", "Unit / initial conditions"], ["etc", "その他", "Other"]];
  var EXT = [];   // ほかの部品が足す行(js/scenwin.js の訓練シナリオなど)。fn(T) が { g: 置き場, el: 行 } を返す
  function jaName(el) {
    // 言葉の置き換え(i18n)の前の日本語を使う。英語表示中は I18N_REV で戻す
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
    var pop = $("#setPop");   // 2〜6号機
    if (pop) {
      $$(".setrow", pop).forEach(function (r) {
        var l = $(".setlab", r); if (!l) return;
        rows.push({ key: jaName(l), btns: $$("button", r) });
      });
    }
    return rows.filter(function (r) { return r.btns.length; });
  }

  // 号機の選択欄は、号機の名前(もとにした型)で出す
  var UNIT = { rbmk: ["1号機 RBMK-1000", "Unit 1 RBMK-1000"], pwr: ["2号機 PWR 412型", "Unit 2 PWR Model 412"], bwr: ["3号機 BWR-5", "Unit 3 BWR-5"],
    steam: ["4号機 N600-16.7/538/538", "Unit 4 N600-16.7/538/538"], gtcc: ["5号機 M701JAC", "Unit 5 M701JAC"], hydro: ["6号機 奥多々良木型", "Unit 6 Okutataragi Type"] };
  function optName(b) { var m = /(rbmk|pwr|bwr|steam|gtcc|hydro)/.exec((b.dataset && (b.dataset.plant || b.dataset.href)) || ""), u = m && UNIT[m[1]]; return u ? T(u[0], u[1]) : txt(b); }
  var setW = null, rows = [], sync = null;
  function settingsBody() {
    rows = collect();
    var pad = document.createElement("div"); pad.className = "w7-pad";
    var groups = {};
    GROUP.forEach(function (g) {
      var fs = document.createElement("fieldset"); fs.innerHTML = "<legend></legend>"; fs.firstChild.textContent = T(g[1], g[2]);
      groups[g[0]] = fs;
    });
    var syncers = [];
    rows.forEach(function (r, ri) {
      var k = KIND[r.key] || { g: "etc", ja: r.key, en: r.key };
      var row = document.createElement("div"); row.className = "w7row";
      var lab = document.createElement("span"); lab.className = "w7l"; lab.textContent = T(k.ja, k.en); row.appendChild(lab);
      if (k.sel) {
        var wrap = document.createElement("span"); wrap.className = "w7sel";
        var s = document.createElement("select");
        r.btns.forEach(function (b, i) { var op = document.createElement("option"); op.value = i; op.textContent = optName(b); s.appendChild(op); });
        wrap.appendChild(s); row.appendChild(wrap);
        if (k.go) {
          var go = document.createElement("button"); go.type = "button"; go.className = "w7b"; go.textContent = T(k.go[0], k.go[1]);
          go.addEventListener("click", function () { var b = r.btns[+s.value]; if (b) b.click(); });
          row.appendChild(go);
          // 選んだだけでは変えない。今の物を選び直した時は、ボタンを押すまでそのまま
          syncers.push(function () { if (document.activeElement === s) return; var i = r.btns.findIndex(isOn); if (i >= 0 && !s.dataset.touched) s.value = i; });
          s.addEventListener("change", function () { s.dataset.touched = "1"; });
        } else {
          s.addEventListener("change", function () { var b = r.btns[+s.value]; if (b) b.click(); });
          syncers.push(function () { if (document.activeElement === s) return; var i = r.btns.findIndex(isOn); if (i >= 0) s.value = i; });
        }
      } else {
        var grp = document.createElement("span"); grp.className = "w7grp"; grp.setAttribute("role", "radiogroup"); grp.setAttribute("aria-label", T(k.ja, k.en));
        r.btns.forEach(function (b) {
          var l = document.createElement("label"); l.className = "w7r";
          var inp = document.createElement("input"); inp.type = "radio"; inp.name = "w7r" + ri;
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
    var cl = document.createElement("button"); cl.type = "button"; cl.className = "w7b"; cl.textContent = T("閉じる", "Close");
    cl.addEventListener("click", function () { if (setW) setW.close(); });
    foot.appendChild(cl);
    function syncAll() { syncers.forEach(function (f) { f(); }); }
    sync = syncAll; syncAll();
    return [pad, foot];
  }
  function fill(me) {
    me.client.innerHTML = "";
    settingsBody().forEach(function (n) { me.client.appendChild(n); });
  }
  function openSettings(btn) {
    if (setW && setW.el.isConnected) { setW.show(); return; }
    var B = board(); if (!B) return;
    var bw = B.offsetWidth;
    setW = Win({ title: T("設定", "Settings"), icon: IC_SET, x: bw - 500, y: 56, w: 480, h: 420, minW: 400, minH: 220, onclose: function () { setW = null; if (btn && btn.isConnected) btn.focus(); } });
    if (!setW) return;
    fill(setW);
    // 高さを中身に合わせる(盤からはみ出さない範囲で)
    setW.el.style.height = "auto";
    var need = setW.el.offsetHeight + 2;
    setW.el.style.height = Math.min(B.offsetHeight - 70, Math.max(220, need)) + "px";
    var f = $("input,select,button", setW.client); if (f) f.focus({ preventScroll: true });
  }

  /* ---------- つなぐ ---------- */
  function start() {
    document.documentElement.classList.add("pps-setwin");
    // 上の帯の「設定」: 元の引き出し(#settings)・ポップアップ(#setPop)の代わりにウィンドウを開く
    document.addEventListener("click", function (e) {
      var g = e.target.closest && e.target.closest("#gearBtn, #setBtn");
      if (!g) return;
      e.stopImmediatePropagation(); e.preventDefault();
      openSettings(g);
    }, true);
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || !setW || setW.min) return;
      if (!setW.el.contains(document.activeElement)) return;
      e.preventDefault(); setW.close();
    });
    // 元のボタンの状態(on/sel)が変わったら、ウィンドウの表示もそろえる
    var t = 0;
    new MutationObserver(function () { if (!sync || t) return; t = setTimeout(function () { t = 0; if (sync && setW) sync(); }, 50); })
      .observe(document.body, { attributes: true, subtree: true, attributeFilter: ["class", "aria-pressed", "aria-checked", "disabled", "aria-disabled"] });
    // 言語を変えたら、ウィンドウの文字を作り直す
    new MutationObserver(function () {
      wins.forEach(capTitles);
      if (setW) { setW.setTitle(T("設定", "Settings")); fill(setW); }
    }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.PPSWin = { open: Win, openSettings: openSettings, icons: { set: IC_SET, man: IC_MAN }, click: mouseClick, list: function () { return wins; },
    addSettingsRow: function (fn) { EXT.push(fn); if (setW) fill(setW); }, refreshSettings: function () { if (setW) fill(setW); } };
})();
