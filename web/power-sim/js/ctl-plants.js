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
    steam: { guard: [["#tripbtn", { face: "MFT", npl: false }]] },
    gtcc: {
      sel: [['[data-amb="5"]', '[data-amb="15"]', '[data-amb="25"]', '[data-amb="35"]'], { b: ["#btnDem420", "#btnDem588", "#btnDem840"], span: 160 }],
      guard: [["#tripBtn", { label: "手動トリップ" }]],
      riser: ["#tripBtn"],   // トリップ箱の他の部品(TRIPランプ・復帰・ブザー止・記録計送り・盤照明)を guard の押ボタンの高さにそろえる
      pistol: [["#btnBrkOpen", "#btnBrkClose", { isOn: function () { return lampOn("#lampBrk"); } }]]
    },
    hydro: { sel: [{ b: ['[data-rate="8.333"]', '[data-rate="16.667"]', '[data-rate="28"]'], span: 160 }] }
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
  (C.pistol || []).forEach(function (g) {
    var a = q(g[0]), b = q(g[1]), o = g[2] || {};
    for (var i = 0; i < Math.min(a.length, b.length); i++) {
      // 開閉器の上に緑・赤のランプがあるので、号機の別のランプは隠す(状態を読むのには使う)
      if (o.lamp) { var l = document.querySelector(o.lamp); if (l) l.setAttribute("data-ctl-hidden", ""); }
      PPCtl.pistol(a[i], b[i], { isOn: o.isOn, poll: !!o.isOn });
    }
  });
})();
