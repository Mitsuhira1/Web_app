/* 号機ごとの、案B の操作部品の置き場所(js/ctlsw.js)。2026-12-08 ユーザーが採用。
 * sel = 回す切替スイッチ(位置の順に、隠す元のボタン。{b:[…], span:角度} の形で回す角度も決められる)、guard = 透明のカバー付きの角形押ボタン、mate = guard の相方(銘板+同じ土台、カバー無し)、pistol = 遮断器の開閉器 [開放, 投入]。
 * ここに書かないボタンは正方形の押ボタンのまま(css/ctlsw.css)。 */
(function () {
  "use strict";
  if (!window.PPCtl) return;
  var m = /\/(pwr|bwr|steam|gtcc|hydro|bn800|candu6|vver1200|gthtr300)\//.exec(location.pathname), PLANT = m ? m[1] : "rbmk";
  var A = function (a) { return '[data-act="' + a + '"]'; };
  var CFG = {
    rbmk: {
      sel: [{ b: [A("rod-grp-all"), A("rod-grp-c"), A("rod-grp-a"), A("rod-grp-b")], span: 150 },
        [A("rod-spd-slow"), A("rod-spd-med"), A("rod-spd-fast")],
        [A("demand-500"), A("demand-750"), A("demand-1000")],
        [A("hold-750"), A("hold-1500"), A("hold-2250"), A("hold-3000")],
        [A("rate-1"), A("rate-2"), A("rate-3")],
        [A("tvsel-startup"), A("tvsel-main")],
        [A("lvl-1e"), A("lvl-3e")],
        [A("fv-startup"), A("fv-main")],
        [A("drain-close"), A("drain-auto"), A("drain-open")],
        [A("ctime-1"), A("ctime-10"), A("ctime-100")]].concat(
        // インターロック 65-01(局所出力タブ): 使用/除外(保護継電器の切替と同じ呼び方。2026-12-12「正常/除外」から改名)
        ["ascram", "rodblk", "mcp", "fp", "cp", "vactrip", "tgreset", "hold", "dump", "tgear", "sync", "lube"].map(function (k) { return [A("byp-" + k + "-off"), A("byp-" + k + "-on")]; })),
      guard: [A("tg-trip")],
      mate: [[A("tg-reset"), { face: "復帰" }]],
      pistol: [[A("brk-open"), A("brk-close")]]
    },
    // 2号機 PWR: 原子炉トリップは覆いの箱(azcover)のまま
    pwr: {
      sel: [["#rodGrpS", "#rodGrpD"], ["#cvBor", "#cvOff", "#cvDil"]],
      pistol: [["#cbOff", "#cbOn", { lamp: "#cbLamp", isOn: function () { return lampOn("#cbLamp"); } }]]
    },
    // 3号機 BWR: スクラムは覆いの箱のまま
    bwr: {
      sel: [['[data-grp="0"]', '[data-grp="1"]', '[data-grp="2"]']],
      pistol: [["#brOut", "#brIn", { lamp: "#brLamp", isOn: function () { return lampOn("#brLamp"); } }]]
    },
    // 8号機 汽力: 遮断器の開閉器で並列・解列(解列は 2026-12-12 に追加)。板の字は実物の遮断器の開閉器と同じ「開放/投入」(解列/並列では英露の字が重なった)
    steam: { guard: [["#tripbtn", { face: "MFT", npl: false }]],
      pistol: [["#bUnsync", "#bSync", { offLabel: "開放", onLabel: "投入", isOn: function () { var b = document.querySelector("#bSync"); return !!b && b.classList.contains("on"); } }]] },
    gtcc: {
      sel: [['[data-amb="5"]', '[data-amb="15"]', '[data-amb="25"]', '[data-amb="35"]'], { b: ["#btnDem420", "#btnDem588", "#btnDem840"], span: 160 }],
      guard: [["#tripBtn", { label: "手動トリップ" }]],
      riser: ["#tripBtn"],   // トリップ箱の他の部品(TRIPランプ・復帰・ブザー止・記録計送り・盤照明)を guard の押ボタンの高さにそろえる
      pistol: [["#btnBrkOpen", "#btnBrkClose", { isOn: function () { return lampOn("#lampBrk"); } }]]
    },
    // 10号機 水力: 遮断器の開閉器。右(投入) = 再並列、左(開放) = 負荷遮断(2026-12-12)。再並列の押ボタンが押せない(nogo) = 並列中
    // 4号機 BN-800: TG トリップはカバー付き、遮断器は開閉器
    bn800: { guard: [["#tgTrip", { label: "TG トリップ" }], ['[data-bact="tg-trip"]', { label: "TG トリップ" }]], mate: [["#tgReset", { face: "復帰" }], ['[data-bact="tg-reset"]', { face: "復帰" }]],
      sel: [['[data-bact="hold-1000"]', '[data-bact="hold-2000"]', '[data-bact="hold-3000"]'], ['[data-bact="rate-1"]', '[data-bact="rate-2"]', '[data-bact="rate-3"]'],
        ['[data-bact="by-man"]', '[data-bact="by-auto"]']],
      pistol: [["#cbOff", "#cbOn", { lamp: "#cbLamp", isOn: function () { return lampR("#cbLamp"); } }],
        ['[data-bact="brk-open"]', '[data-bact="brk-close"]', { isOn: function () { var b = document.querySelector('[data-bact="brk-close"]'); return !!b && b.classList.contains("on"); } }]] },
    // 5号機 CANDU 6: TG トリップ・SDS2 手動はカバー付き、運転モード・RRS・変化率・昇速は切替スイッチ、遮断器は開閉器
    candu6: { guard: [["#tgTrip", { label: "TG トリップ" }], ['[data-bact="tg-trip"]', { label: "TG トリップ" }], ["#sds2Btn", { label: "SDS2 手動" }], ['[data-bact="sds2"]', { npl: false }]],
      mate: [["#tgReset", { face: "復帰" }], ['[data-bact="tg-reset"]', { face: "復帰" }]],
      sel: [{ b: ["#bModeA", "#bModeN"], grip: true }, ["#bRrsM", "#bRrsA"], ['#mainTab [data-a="rr"][data-v="0.001"]', '#mainTab [data-a="rr"][data-v="0.005"]', '#mainTab [data-a="rr"][data-v="0.01"]'],
        ["#bSpd0", "#bSpd900", "#bSpd1800"], ['[data-bact="spd-0"]', '[data-bact="spd-900"]', '[data-bact="spd-1800"]'], ['[data-bact="acc-1"]', '[data-bact="acc-3"]', '[data-bact="acc-6"]'],
        { b: ['[data-bact="mode-a"]', '[data-bact="mode-n"]'], grip: true }, ['[data-bact="rrs-m"]', '[data-bact="rrs-a"]']],
      pistol: [["#cbOff", "#cbOn", { lamp: "#cbLamp", isOn: function () { return lampR("#cbLamp"); } }],
        ['[data-bact="brk-open"]', '[data-bact="brk-close"]', { isOn: function () { var b = document.querySelector('[data-bact="brk-close"]'); return !!b && b.classList.contains("on"); } }]] },
    // 6号機 VVER-1200: TG トリップ・APP はカバー付き、APC・モード・変化率・昇速は切替スイッチ、遮断器は開閉器
    vver1200: { guard: [["#tgTrip", { label: "TG トリップ" }], ['[data-bact="tg-trip"]', { label: "TG トリップ" }], ["#upzBtn", { label: "APP 手動" }], ['[data-bact="upz"]', { npl: false }]],
      mate: [["#tgReset", { face: "復帰" }], ['[data-bact="tg-reset"]', { face: "復帰" }]],
      sel: [["#bArmOff", "#bArmOn"], { b: ["#bArmN", "#bArmT"], grip: true }, { b: ['[data-bact="arm-n"]', '[data-bact="arm-t"]'], grip: true }, ['#mainTab [data-a="rr"][data-v="0.0002"]', '#mainTab [data-a="rr"][data-v="0.0005"]', '#mainTab [data-a="rr"][data-v="0.001"]'],
        ["#bSpd0", "#bSpd1500", "#bSpd3000"], ['[data-bact="spd-0"]', '[data-bact="spd-1500"]', '[data-bact="spd-3000"]'], ['[data-bact="acc-2"]', '[data-bact="acc-5"]', '[data-bact="acc-10"]'],
        ['[data-bact="arm-off"]', '[data-bact="arm-on"]']],
      pistol: [["#cbOff", "#cbOn", { lamp: "#cbLamp", isOn: function () { return lampR("#cbLamp"); } }],
        ['[data-bact="brk-open"]', '[data-bact="brk-close"]', { isOn: function () { var b = document.querySelector('[data-bact="brk-close"]'); return !!b && b.classList.contains("on"); } }]] },
    // 7号機 GTHTR300: GT トリップ・RSS はカバー付き、在庫量・バイパス弁の手動/自動は切替スイッチ、遮断器・SCS・SFC は開閉器
    gthtr300: { guard: [["#tgTrip", { label: "GT トリップ" }], ['[data-bact="tg-trip"]', { label: "GT トリップ" }], ["#rssBtn", { label: "RSS 手動" }], ['[data-bact="rss"]', { npl: false }]],
      mate: [["#tgReset", { face: "復帰" }], ['[data-bact="tg-reset"]', { face: "復帰" }]],
      pistol: [["#cbOff", "#cbOn", { lamp: "#cbLamp", isOn: function () { return lampR("#cbLamp"); } }], ["#scsOff", "#scsOn", { lamp: "#scsLamp", isOn: function () { return lampR("#scsLamp"); } }], ["#sfcOff", "#sfcOn", { lamp: "#sfcLamp", isOn: function () { return lampR("#sfcLamp"); } }],
        ['[data-bact="brk-open"]', '[data-bact="brk-close"]', { isOn: function () { var b = document.querySelector('[data-bact="brk-close"]'); return !!b && b.classList.contains("on"); } }]] },
    hydro: { sel: [{ b: ['[data-rate="8.333"]', '[data-rate="16.667"]', '[data-rate="28"]'], span: 160 }],
      pistol: [["#rejBtn", "#resyncBtn", { offLabel: "開放", onLabel: "投入", isOn: function () { var b = document.querySelector("#resyncBtn"); return !!b && b.classList.contains("nogo"); } }]] }
  };
  function lampR(s) { var e = document.querySelector(s); return !!e && e.classList.contains("r"); }   // 4〜7号機: 入 = 赤ランプ(切 = 緑なので lampOn では読めない)
  // ランプが点いているか(号機の lamp の className に g/on/r などが付く)
  function lampOn(s) { var e = document.querySelector(s); return !!e && e.className.split(/\s+/).some(function (c) { return c && c !== "lamp"; }); }
  // 正方形の押ボタンの字: 元の日本語に空白がある名前(「パージ 開始」など)は、空白の所でだけ折り返す(単語の途中で折れない)。空白の無い名前は今までどおり
  [].forEach.call(document.querySelectorAll("button"), function (b) { if (/\S \S/.test(PPCtl.src(b))) b.setAttribute("data-kw", ""); });
  // 制御棒の挿入・保持・引抜: 取っ手つきの切替スイッチ。手を離すとばねで真ん中の「保持」へ戻り、棒は止まる(2026-12-30 ユーザーの指示「すべての号機で制御棒をひねりスイッチに」)。
  // [挿入, 保持(無い号機は null), 引抜, 部品の決まり]。元のボタンは隠して残す(マルチ・試験・手順から今までどおり押せる)
  // no(向き): 計算が何も知らせずに断る状態なら true(向き -1=挿入・1=引抜)。スイッチは回って「ガチッ」と入り、注意音が鳴る。ここに無い号機は、計算の側が断った時に注意音を鳴らす(2027-01-01)
  function MCA(d) { return d > 0 && candu6Sim().rrsAuto; }
  var ROD = {
    rbmk: [[A("rod-in"), A("rod-hold"), A("rod-out"), { no: function (d) { var s = window.PPSHooks.getSnapshot().state; return s.azActive || (d > 0 && s.rodBlock); } }]],
    pwr: [["#rodIn", null, "#rodOut"], ['[data-bact="rod-step-in"]', null, '[data-bact="rod-step-out"]', { fwd: ["#rodIn", "#rodOut"] }]],   // 炉心のタブの手動操作も、主操作盤と同じ棒を動かす
    bwr: [["#rodInBtn", "#rodHoldBtn", "#rodOutBtn", { mode: "click", no: function (d) { return sim.scramActive ? !(d < 0 && sim._fhas && sim._fhas("rod.scramFail")) : d > 0 && sim.rodBlock; } }]],   // 1 回回す = 1 ノッチ(2026-12-08 の決まり)
    bn800: [["#ksIn", null, "#ksOut"], ["#rsIn", null, "#rsOut", { no: function () { return bn800Sim().azActive; } }]],
    candu6: [['[data-a="mcaIn"]', null, '[data-a="mcaOut"]', { no: MCA }], ['[data-bact="mca-in"]', null, '[data-bact="mca-out"]', { no: MCA }], ['[data-bact="adj-in"]', null, '[data-bact="adj-out"]', { no: function () { return candu6Sim().rrsAuto; } }]],
    vver1200: [['[data-a="g10In"]', null, '[data-a="g10Out"]'], ['[data-bact="g10-in"]', null, '[data-bact="g10-out"]'], ['[data-bact="seq-in"]', null, '[data-bact="seq-out"]']],
    gthtr300: [['[data-a="riIn"]', null, '[data-a="riOut"]'], ['[data-a="roIn"]', null, '[data-a="roOut"]']]
  };
  (ROD[PLANT] || []).forEach(function (g) {
    var a = q(g[0]), z = q(g[2]), hd = g[1] ? q(g[1]) : [], o = g[3] || {};
    for (var i = 0; i < Math.min(a.length, z.length); i++) {
      var h = hd[i];
      if (!h) { h = document.createElement("button"); h.type = "button"; h.textContent = "保持"; h.setAttribute("data-rod-hold", ""); a[i].parentNode.insertBefore(h, a[i]); }   // 真ん中の位置(押しても何もしない)
      PPCtl.sel([a[i], h, z[i]], { grip: true, spring: { mode: o.mode || "ptr", no: o.no, fwd: o.fwd && o.fwd.map(function (s) { return document.querySelector(s); }) } });
    }
  });
  var C = CFG[PLANT]; if (!C) return;
  // 4〜7号機: 65-01 の使用/除外・計数時間・同期検定(js/ops47.js)は、1号機と同じ切替スイッチ
  if (window.PPOps47) { var B = function (k) { return '[data-bact="' + k + '"]'; };
    C.sel = (C.sel || []).concat(PPOps47.keys().map(function (k) { return [B("byp-" + k + "-off"), B("byp-" + k + "-on")]; }), [[B("ctime-1"), B("ctime-10"), B("ctime-100")], [B("sync-off"), B("sync-on")]]); }
  // 計数音(js/instr-sound.js。原子力の号機だけ): 聞くチャンネルと分周
  if (document.querySelector("[data-cntch]")) C.sel = (C.sel || []).concat([
    { b: [].map.call(document.querySelectorAll("[data-cntch]"), function (e) { return '[data-cntch="' + e.dataset.cntch + '"]'; }), step: true },
    { b: [0, 1, 2, 3, 4].map(function (i) { return '[data-cntdiv="' + i + '"]'; }), step: true }]);
  function q(s) { return [].slice.call(document.querySelectorAll(s)); }
  (C.sel || []).forEach(function (g) {
    // 同じ組が盤に何か所かある時は、それぞれに
    var o = {}; if (!Array.isArray(g)) { o = g; g = g.b; }
    var lists = g.map(q), k = Math.min.apply(null, lists.map(function (l) { return l.length; }));
    for (var i = 0; i < k; i++) PPCtl.sel(lists.map(function (l) { return l[i]; }), o);
  });
  (C.guard || []).forEach(function (s) { var o = {}; if (Array.isArray(s)) { o = s[1]; s = s[0]; } q(s).forEach(function (b) { PPCtl.guard(b, o); }); });
  (C.riser || []).forEach(function (s) { q(s).forEach(function (b) { var h = b.parentElement && b.parentElement.querySelector(":scope > .pps-guard"); if (h) PPCtl.riser(h); }); });
  (C.mate || []).forEach(function (s) { var o = {}; if (Array.isArray(s)) { o = s[1]; s = s[0]; } q(s).forEach(function (b) { PPCtl.mate(b, o); }); });
  // 回る機器(ポンプ・送風機)の起動・停止は押ボタンのまま(2026-12-12 ユーザーの指示「ポンプ系のスイッチはピストル型から以前のボタン式に戻して」)。
  // 状態は「起動」「停止」の押ボタンが光る・点滅で示す(B案。js/pump-am.js の電流計つき)
  (C.pistol || []).forEach(function (g) {
    var a = q(g[0]), b = q(g[1]), o = g[2] || {};
    for (var i = 0; i < Math.min(a.length, b.length); i++) {
      // 開閉器の上に緑・赤のランプがあるので、号機の別のランプは隠す(状態を読むのには使う)
      if (o.lamp) { var l = document.querySelector(o.lamp); if (l) l.setAttribute("data-ctl-hidden", ""); }
      PPCtl.pistol(a[i], b[i], { isOn: o.isOn, poll: !!o.isOn, offLabel: o.offLabel, onLabel: o.onLabel });
    }
  });
})();
