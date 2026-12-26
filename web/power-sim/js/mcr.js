/* 2〜10号機の盤の仕上げ(css/mcr.css と組。1号機は読み込まない)。2026-12-25 ユーザーが見本で決めた(「それでよい」)。
 * 手本: 東京電力 柏崎刈羽6・7号機の中央制御室(つや消しの濃い灰の盤・黒い銘板に白い彫り文字・黄緑の7セグ・黒い警報窓・
 * 平面表示器の棒グラフ「パラメータ表示画面」)。盤の並び・配管図の中身・押ボタンは変えず、色と指示計だけを替える。
 * - この読み込みが先にあると、js/mimic.js(配管図)・js/dial.js(丸い計器→縦の棒)・js/mastation.js(調節計)が暗い盤の色で描く。
 * - 各号機の図(運転帯域図・炉心図など)は明るい紙の色で描いているので、canvas に渡す色をここの表で読み替える(表に無い色はそのまま)。 */
(function () {
  "use strict";
  var MAP = {
    // 紙・盤の地 → 表示器の黒
    "#f1ecd9": "#050706", "#ddd6bd": "#050706", "#f3efdf": "#050706", "#e9e4d0": "#050706", "#f0ead2": "#050706", "#e8e2cc": "#050706", "#565b54": "#050706",
    // 目盛の線
    "#a8997a": "#3f7a57", "#8a7f63": "#4fd0e0", "#6e6650": "#4fd0e0", "#d3c8aa": "#1c3a29", "#dcd2b6": "#1c3a29", "#d2c7a9": "#1c3a29", "#c8be9f": "#1c3a29", "#b9b29a": "#1c3a29", "#c9c2a8": "#1c3a29", "#c6c2ae": "#1c3a29", "#b9b096": "#1c3a29",
    "rgba(120,110,80,.35)": "rgba(80,190,130,.35)", "rgba(90,82,58,.5)": "rgba(80,190,130,.5)", "rgba(20,20,20,.5)": "rgba(230,240,230,.5)",
    // 字・枠
    "#2a2b27": "#8fd9ab", "#5d574a": "#9fe0b5", "#333": "#9fe0b5", "#222": "#9fe0b5", "#141614": "#f3f2ec", "#4a4c46": "#9fe0b5", "#3a3f38": "#9fe0b5", "#585d55": "#9fe0b5", "#1b1d1b": "#050706",
    // 図の線(同じ色相で明るく)
    "#b8321f": "#ff6a58", "#8f1812": "#ff5546", "#9c2b1a": "#ff6a58", "#b03024": "#ff5546", "#c22e1f": "#ff6a58", "#d42a1e": "#ff5546", "#c22e14": "#ff5546", "#27407e": "#5fb0ff", "#274b8f": "#5fb0ff", "#2456a8": "#5fb0ff", "#2e6fb8": "#5fb0ff",
    "#3c6e35": "#4fd37c", "#2d7a36": "#4fd37c", "#2e7d32": "#4fd37c", "#a66d0c": "#ffb13d", "#7a4d04": "#ffcf7a", "#6b6b18": "#d6d84a",
    "rgba(72, 130, 62, 0.16)": "rgba(63, 211, 124, 0.16)", "rgba(72, 130, 62, 0.17)": "rgba(63, 211, 124, 0.17)", "rgba(36, 86, 168, 0.17)": "rgba(95, 176, 255, 0.2)", "rgba(36, 86, 168, 0.45)": "rgba(95, 176, 255, 0.6)", "rgba(39,64,126,.12)": "rgba(95,176,255,.16)",
    "rgba(184, 50, 31, 0.24)": "rgba(255, 90, 70, 0.26)", "rgba(184, 50, 31, 0.72)": "rgba(255, 106, 88, 0.85)", "rgba(180, 46, 31, 0.65)": "rgba(255, 106, 88, 0.8)", "rgba(205, 130, 18, 0.24)": "rgba(255, 177, 61, 0.24)",
    // 炉心図(出力の高い順に 橙・黄緑・緑)
    "#c25e1e": "#f0a22f", "#cf8433": "#c7d63c", "#c9b458": "#58b844", "#8b957f": "#2f8a55", "#6d7a86": "#2b4a44", "#8a9096": "#8d8f8a"
  };
  // 配管図に直に書いてある色(器の地・枠の線など)
  var SVG = { "#c8c5b5": "#4a4946", "#9b988b": "#8d8b82", "#767a70": "#a8a69c", "#858376": "#a8a69c", "#bebba9": "#2b2a28", "#d9d6c6": "#2b2a28", "#d8d4c4": "#2b2a28", "#d5d1c0": "#2b2a28", "#d3d0c1": "#2b2a28", "#e8e4d4": "#2b2a28",
    "#b7c2c4": "#26343a", "#cfd8d6": "#26343a", "#d9b36a": "#7a4a1c", "#e9e8e0": "#141414" };
  var RX = new RegExp(Object.keys(SVG).join("|"), "g");
  window.PPMCR = {
    C: { steam: "#d8434a", mix: "#e58a2a", cool: "#35a56c", feed: "#a4bf2c", cond: "#4a86d8", cw: "#35aaa4", eccs: "#3f9fdc", oil: "#b08546", hot: "#e06a35", boron: "#9b74cf", reheat: "#e5793a", fuel: "#e0ab30", air: "#7fb9d6", flue: "#a08b74", water: "#4595d6" },
    BG: "#3a3937", INK: "#e4e2d8", SEAM: "#1d1c1b", TURB: "#5d6a72",
    svg: function (t) { return t.replace(RX, function (c) { return SVG[c]; }); }
  };
  document.documentElement.classList.add("mcr");
  var P = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype;
  if (P) ["fillStyle", "strokeStyle"].forEach(function (k) {
    var d = Object.getOwnPropertyDescriptor(P, k); if (!d || !d.set) return;
    Object.defineProperty(P, k, { configurable: true, enumerable: d.enumerable, get: d.get, set: function (v) { d.set.call(this, typeof v === "string" && MAP[v] || v); } });
  });
})();
