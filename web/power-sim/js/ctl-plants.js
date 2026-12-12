/* 号機ごとの、案B の操作部品の置き場所(js/ctlsw.js)。2026-12-08 ユーザーが採用。
 * sel = 回す切替スイッチ(位置の順に、隠す元のボタン。{b:[…], span:角度} の形で回す角度も決められる)、guard = 透明のカバー付きの角形押ボタン、mate = guard の相方(銘板+同じ土台、カバー無し)、pistol = 遮断器の開閉器 [開放, 投入]。
 * ここに書かないボタンは正方形の押ボタンのまま(css/ctlsw.css)。 */
(function () {
  "use strict";
  if (!window.PPCtl) return;
  var m = /\/(pwr|bwr|steam|gtcc|hydro)\//.exec(location.pathname), PLANT = m ? m[1] : "rbmk";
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
        // インターロック 65-01(局所出力タブ): 正常/除外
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
    // 4号機 汽力: 遮断器の開閉器で並列・解列(解列は 2026-12-12 に追加)
    steam: { guard: [["#tripbtn", { face: "MFT", npl: false }]],
      pistol: [["#bUnsync", "#bSync", { isOn: function () { var b = document.querySelector("#bSync"); return !!b && b.classList.contains("on"); } }]] },
    gtcc: {
      sel: [['[data-amb="5"]', '[data-amb="15"]', '[data-amb="25"]', '[data-amb="35"]'], { b: ["#btnDem420", "#btnDem588", "#btnDem840"], span: 160 }],
      guard: [["#tripBtn", { label: "手動トリップ" }]],
      riser: ["#tripBtn"],   // トリップ箱の他の部品(TRIPランプ・復帰・ブザー止・記録計送り・盤照明)を guard の押ボタンの高さにそろえる
      pistol: [["#btnBrkOpen", "#btnBrkClose", { isOn: function () { return lampOn("#lampBrk"); } }]]
    },
    // 6号機 水力: 遮断器の開閉器。右(投入) = 再並列、左(開放) = 負荷遮断(2026-12-12)。再並列の押ボタンが押せない(nogo) = 並列中
    hydro: { sel: [{ b: ['[data-rate="8.333"]', '[data-rate="16.667"]', '[data-rate="28"]'], span: 160 }],
      pistol: [["#rejBtn", "#resyncBtn", { offLabel: "開放", onLabel: "投入", isOn: function () { var b = document.querySelector("#resyncBtn"); return !!b && b.classList.contains("nogo"); } }]] }
  };
  // ランプが点いているか(号機の lamp の className に g/on/r などが付く)
  function lampOn(s) { var e = document.querySelector(s); return !!e && e.className.split(/\s+/).some(function (c) { return c && c !== "lamp"; }); }
  // 正方形の押ボタンの字: 元の日本語に空白がある名前(「パージ 開始」など)は、空白の所でだけ折り返す(単語の途中で折れない)。空白の無い名前は今までどおり
  [].forEach.call(document.querySelectorAll("button"), function (b) { if (/\S \S/.test(PPCtl.src(b))) b.setAttribute("data-kw", ""); });
  var C = CFG[PLANT]; if (!C) return;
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
  // 回る機器(ポンプ・送風機)の起動・停止も同じ開閉器にする(2026-12-12 ユーザーの指示)。「起動」の押ボタンのすぐ後ろが「停止」の組。
  // 右 = 起動、左 = 停止。赤のランプ = 運転、緑 = 停止(遷移中は点滅)。タービン・GT の起動、純水の製造、グランド蒸気、非常用ディーゼルは除く
  var NOPUMP = { rbmk: [A("dw-start"), A("gland-start"), A("eccs-start-d")], pwr: ["#tgOn"], bwr: ["#tgStart"], gtcc: ["#btnStart"] }[PLANT] || [];
  function pumps() { q("button").forEach(function (b) {
    if (PPCtl.src(b).trim() !== "起動" || b.hidden) return;
    var n = b.nextElementSibling;
    if (!n || n.tagName !== "BUTTON" || PPCtl.src(n).trim() !== "停止") return;
    if (NOPUMP.some(function (s) { return b.matches(s); })) return;
    var row = b.closest(".prow,.row,.oprow,.eqrow,.drow") || b.parentElement;
    [].forEach.call(row.querySelectorAll(":scope>.lamp,:scope>.stat"), function (l) { l.setAttribute("data-ctl-hidden", ""); });
    PPCtl.pistol(n, b, { pump: true, cls: "pmp" });
  }); }
  // 号機によっては行が後から作られる(1号機の給水ポンプなど)ので、盤が変わったらもう一度探す
  pumps();
  var pt = 0; new MutationObserver(function () { if (!pt) pt = setTimeout(function () { pt = 0; pumps(); }, 100); }).observe(document.body, { childList: true, subtree: true });
  (C.pistol || []).forEach(function (g) {
    var a = q(g[0]), b = q(g[1]), o = g[2] || {};
    for (var i = 0; i < Math.min(a.length, b.length); i++) {
      // 開閉器の上に緑・赤のランプがあるので、号機の別のランプは隠す(状態を読むのには使う)
      if (o.lamp) { var l = document.querySelector(o.lamp); if (l) l.setAttribute("data-ctl-hidden", ""); }
      PPCtl.pistol(a[i], b[i], { isOn: o.isOn, poll: !!o.isOn, offLabel: o.offLabel, onLabel: o.onLabel });
    }
  });
})();
