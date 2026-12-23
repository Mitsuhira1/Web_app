/* 難易度(全号機共通)。2026-12-07 ユーザーが決めた 4 段: 見習い / 運転員 / 当直長 / 審査。
 * 物理の計算はどの段でも同じ。変えるのは、故障の出方(大きさ・間隔・重なり・計器の故障)、手助け、判定の厳しさだけ。
 *   1 見習い: 小さい故障が 1 つずつ、15〜30 分おき。計器は正しい。警報の窓を押すと緊急マニュアルの該当の行(2号機は警報処置手順書の該当の頁)を開く。最初に出た警報を示す。
 *   2 運転員: 小〜中、10〜20 分おき。計器は正しい。最初に出た警報を示す。
 *   3 当直長: 中〜大、5〜15 分おき、2 つ重なることがある。指示がずれる計器の故障が混ざる。手助けなし。
 *   4 審査  : 大きく、2 つ同時(複合)。計器の故障も混ざる。手助けなし。判定も厳しい(限界までの余裕を小さく)。
 * 段の決め方: URL の diff(または tdiff)→ 保存した値(pps-diff)→ 2。設定のウィンドウの「難易度」で変えられる。
 * 使う所: js/scenario.js(訓練のランダム故障・判定)、js/trouble.js(1号機の故障ランダム)、この中(手助け)。 */
(function () {
  "use strict";
  var NAMES = {
    1: { ja: "見習い", en: "Trainee", ru: "Стажёр" },
    2: { ja: "運転員", en: "Operator", ru: "Оператор" },
    3: { ja: "当直長", en: "Chief", ru: "Начальник смены" },
    4: { ja: "審査", en: "Exam", ru: "Экзамен" }
  };
  // 訓練のランダム故障の出し方(js/scenario.js が使う)。sev: 故障の重さ(1 小・2 中・3 大)
  var RANDOM = {
    1: { everySec: [900, 1800], sev: [1, 1], sensor: false, pairChance: 0 },
    2: { everySec: [600, 1200], sev: [1, 2], sensor: false, pairChance: 0 },
    3: { everySec: [300, 900], sev: [2, 3], sensor: true, pairChance: 0.3 },
    4: { everySec: [300, 600], sev: [3, 3], sensor: true, pairChance: 1 }
  };
  function clampLv(v) { v = parseInt(v, 10); return v >= 1 && v <= 4 ? v : 0; }
  var level = 0;
  try {
    var qs = new URLSearchParams(location.search);
    level = clampLv(qs.get("diff")) || clampLv(qs.get("tdiff"));
    if (level) localStorage.setItem("pps-diff", String(level));
    else level = clampLv(localStorage.getItem("pps-diff"));
  } catch (e) {}
  if (!level) level = 2;

  function lang() {
    var h = document.documentElement;
    if (h.getAttribute("data-plang") === "ru") return "ru";
    return (h.lang || "").toLowerCase().indexOf("en") === 0 ? "en" : "ja";
  }
  var listeners = [];
  var api = {
    NAMES: NAMES, RANDOM: RANDOM,
    get level() { return level; },
    name: function (lv, lg) { var n = NAMES[lv || level]; return n[lg || lang()] || n.ja; },
    set: function (lv) {
      lv = clampLv(lv); if (!lv || lv === level) return;
      level = lv;
      try { localStorage.setItem("pps-diff", String(lv)); } catch (e) {}
      listeners.forEach(function (f) { try { f(lv); } catch (e) {} });
    },
    onChange: function (f) { listeners.push(f); },
    firstOut: function () { return level <= 2; },
    manualLink: function () { return level === 1; },
    strict: function () { return level === 4 ? 0.1 : 0; }   // 判定の余裕を 1 割小さく
  };
  window.PPSDiff = api;

  /* ================================================================ 手助け
   * 警報の窓: 1号機は .tile[data-tile]、2・3・8〜10号機は #alarms・#annunGrid・#almGrid の子。
   * 号機の画面は毎回 className を書き直すので、印は data-fo(属性)で付ける。 */
  var LIT = /(^|\s)(act|r|y|trip|caution|warn|on-amber|on-red)(\s|$)/, UNACK = /(^|\s)(blink|unack)(\s|$)/;
  // 窓は作り直されないので、探した結果を 1 秒だけ覚えておく(0.12 秒ごとに盤全体を探し直さない。軽量化)
  var tileMemo = null, tileAt = -1e9;
  function tiles() {
    var now = performance.now();
    if (!tileMemo || !tileMemo.length || now - tileAt > 1000 || !tileMemo[0].isConnected) { tileMemo = [].slice.call(document.querySelectorAll(".tile[data-tile], #alarms > *, #annunGrid > *, #almGrid > *")); tileAt = now; }
    return tileMemo;
  }
  function keyOf(el, i) { return el.dataset.tile || el.id || ("t" + i); }

  /* ---- 最初に出た警報(ファーストアウト) ----
   * 鳴っている(未確認の)警報が 1 つも無い所から、最初に点いた窓を「最初」とする。
   * 最初の窓は、未確認の間は速く点滅し、確認した後もゆっくり点滅して、ほかの窓と見分けられる。消えたら印も消える。 */
  var foKey = null, wasQuiet = true;
  function firstOutTick() {
    var T = tiles(), on = {}, unack = false;
    T.forEach(function (el, i) { var k = keyOf(el, i), c = el.className; if (LIT.test(c)) { on[k] = UNACK.test(c) ? "u" : "a"; if (on[k] === "u") unack = true; } });
    if (!api.firstOut()) foKey = null;
    else {
      if (foKey && !on[foKey]) foKey = null;
      if (wasQuiet && unack) {
        // 静かな所から新しく鳴り始めた: 鳴っている窓のうち最初の物(同じ時に点いた時は盤の並びの先)
        var first = null;
        T.forEach(function (el, i) { var k = keyOf(el, i); if (!first && on[k] === "u") first = k; });
        foKey = first;
      }
    }
    wasQuiet = !unack;
    T.forEach(function (el, i) {
      var k = keyOf(el, i), want = foKey && k === foKey ? on[k] : null;
      if (want) { if (el.getAttribute("data-fo") !== want) el.setAttribute("data-fo", want); }
      else if (el.hasAttribute("data-fo")) el.removeAttribute("data-fo");
      var help = api.manualLink() && !!on[k];
      if (help !== el.hasAttribute("data-mhelp")) { if (help) el.setAttribute("data-mhelp", ""); else el.removeAttribute("data-mhelp"); }
    });
  }
  // 点滅は盤のふつうの点滅と同じ形(消えた窓の色との行き来)で、速さだけ変える: 最初の窓は未確認の間 0.3 秒(ふつうは 0.6 秒)、確認の後は 1.6 秒
  var STD = "body.ppstd :is(#alarms,#annunGrid,#almGrid)>", RB = ":is(#main-c,#view-fuel,#view-nis,#view-lfd,#view-feed,#view-turb,#view-pipe,#aux-c) .tile";
  var CSS = STD + "[data-fo=u][data-fo][data-fo]{animation:ppsAnn .3s steps(1,end) infinite !important}" +
    STD + "[data-fo=a][data-fo][data-fo]{animation:ppsAnn 1.6s steps(1,end) infinite !important}" +
    RB + "[data-fo=u][data-fo][data-fo]{animation:annFlash .3s steps(1,end) infinite !important}" +
    RB + "[data-fo=a][data-fo][data-fo]{animation:annFlash 1.6s steps(1,end) infinite !important}" +
    "[data-mhelp]{cursor:help}" +
    ".mw-hit td{background:#fff1a8 !important}";

  /* ---- 警報の窓から緊急マニュアルへ(見習いだけ) ----
   * 点いている窓を押すと、緊急マニュアルを開き、その警報の行を目立たせる(窓の字と行の名前を比べて一番近い物)。 */
  /* 行の名前(括弧の前)を「/」で分けた呼び名ごとに比べる。「圧力 高 / 高高」は「圧力 高」「圧力 高高」、「GT / ST トリップ」は「GT トリップ」「ST トリップ」。
   * 合うのは、同じ呼び名・行の呼び名が窓の字で終わる(窓は略して「出力 高」、行は「原子炉出力高」)・行の呼び名が窓の字で始まる(「タービントリップ連動」)。
   * 見つからない時は、窓の「高高・低低」を「高・低」にしてもう一度。それでも無ければ、マニュアルを開くだけ(違う行を示すよりよい)。 */
  var QUAL = /(?:\s|^)?(高高|低低|高|低|HI-HI|LO-LO|HH|LL|HI|LO)$/i, QONLY = /^(高高|低低|高|低|HI-HI|LO-LO|HH|LL|HI|LO)$/i;
  function norm(s) { return String(s || "").toLowerCase().replace(/\s+/g, ""); }
  function altsOf(name) {
    var parts = name.split(/\s*\/\s*/).filter(Boolean); if (!parts.length) return [];
    var first = parts[0], subj = first.replace(QUAL, "").trim(), last = parts[parts.length - 1];
    var head = first.indexOf(" ") > 0 ? first.split(" ")[0] : "";
    var out = parts.map(function (pt, i) {
      if (i > 0 && QONLY.test(pt.trim())) return subj + " " + pt;
      if (i > 0 && head && pt.indexOf(" ") < 0) return head + " " + pt;   // 「上池 低水位 / 高水位」の後ろは「上池 高水位」
      return pt;
    });
    // 前が主語だけ(「GT / ST トリップ」)なら、後ろの物の 2 語目からを付ける
    if (parts.length > 1 && !QUAL.test(first) && !QONLY.test(last.trim())) {
      var m = last.trim().match(/^(\S+)\s+(.+)$/); if (m) out[0] = first + " " + m[2];
    }
    return out.map(norm);
  }
  function matchLevel(tile, alts) {
    var lv = 0;
    alts.forEach(function (a) {
      if (a === tile) lv = Math.max(lv, 3);
      else if (tile.length >= 3 && (a.slice(-tile.length) === tile || a.indexOf(tile) === 0)) lv = Math.max(lv, 2);
    });
    return lv;
  }
  // 窓の略した呼び名を、マニュアルの行の呼び名に直す
  var ALIAS = [[/^tg(?=トリップ|停止|trip|stop)/, function () { return lang() === "ja" ? "タービン" : "turbine"; }],
    [/^(タービン|turbine)(停止|stop)$/, function (m, a) { return a + (a === "turbine" ? "trip" : "トリップ"); }],
    [/^xe蓄積/, function () { return "キセノン蓄積"; }], [/^ドラム圧(?!力)/, function () { return "ドラム圧力"; }], [/^過熱器管温/, function () { return "過熱器管壁温"; }]];
  var TILE_ROW = { PUMP_LOW: ["再循環流量低", "flow lo"] };   // 1号機の「ポンプ 停止」は主循環ポンプ(行は再循環流量低)
  function openManualFor(el) {
    if (!window.PPSManWin) return;
    // 警報処置手順書(ARP-<号機>-NN)がある号機は、その窓の頁を開く。NN は盤の窓の並び順(style.order があればその順、無ければ置いた順)
    if (PPSManWin.proc) {
      var no = (el.style.order !== "" ? +el.style.order : tiles().indexOf(el)) + 1;
      PPSManWin.openAt("alarm", "ARP-" + PPSManWin.code + "-" + (no < 10 ? "0" : "") + no); return;
    }
    var me = PPSManWin.open("emerg"); if (!me) return;
    // 緊急マニュアルは改訂版の手順書(docs/html)をウィンドウ内に表示している。読み込み後に表の行を探す
    var fr = me.client.querySelector("iframe");
    if (!fr) return;
    var go = function () { try { hitRows(el, fr.contentDocument); } catch (e) {} };
    if (fr.contentDocument && fr.contentDocument.readyState === "complete" && fr.contentDocument.querySelector("tr")) go();
    else fr.addEventListener("load", go, { once: true });
  }
  function hitRows(el, d) {
    if (!d) return;
    if (!d.getElementById("mwHitCss")) { var st = d.createElement("style"); st.id = "mwHitCss"; st.textContent = ".mw-hit td{background:#fff1a8 !important}"; d.head.appendChild(st); }
    var rows = [].slice.call(d.querySelectorAll("table tbody tr, table tr")).filter(function (r) { return r.querySelector("td"); });
    rows.forEach(function (r) { r.classList.remove("mw-hit"); });
    var tile = norm(el.dataset.tile && TILE_ROW[el.dataset.tile] ? TILE_ROW[el.dataset.tile][lang() === "ja" ? 0 : 1] : el.textContent);
    ALIAS.forEach(function (a) { tile = tile.replace(a[0], a[1]); });
    var alts = rows.map(function (r) { var c = r.querySelector("td"); return c ? altsOf(c.textContent.split(/[（(]/)[0].trim()) : []; });
    var best = null;
    [tile, tile.replace(/(高|低)\1$/, "$1").replace(/(hi|lo)-\1$/, "$1").replace(/(h|l)\1$/, "$1i").replace(/li$/, "lo")].some(function (t) {
      var bl = 0; rows.forEach(function (r, i) { var l = matchLevel(t, alts[i]); if (l > bl) { bl = l; best = r; } });
      return !!best;
    });
    if (best) { best.classList.add("mw-hit"); best.scrollIntoView({ block: "center" }); }
  }
  function start() {
    var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    setInterval(firstOutTick, 120);
    document.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-mhelp]");
      if (t && api.manualLink()) openManualFor(t);
    });
    // 設定のウィンドウに「難易度」の欄
    if (window.PPSWin && PPSWin.addSettingsRow) PPSWin.addSettingsRow(function (T) {
      var row = document.createElement("div"); row.className = "w7row";
      var lab = document.createElement("span"); lab.className = "w7l"; lab.textContent = T("難易度", "Difficulty"); row.appendChild(lab);
      var wrap = document.createElement("span"); wrap.className = "w7sel";
      var s = document.createElement("select");
      [1, 2, 3, 4].forEach(function (lv) { var o = document.createElement("option"); o.value = lv; o.textContent = api.name(lv); s.appendChild(o); });
      s.value = level; wrap.appendChild(s); row.appendChild(wrap);
      s.addEventListener("change", function () { api.set(+s.value); });
      return { g: "train", el: row, sync: function () { if (document.activeElement !== s) s.value = level; } };
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
