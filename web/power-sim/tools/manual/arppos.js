/* 警報窓の位置の図・場所の文・窓と文書の一覧。盤の窓は左から右、上から下に並び、段の数は画面の大きさで変わるので、場所は「何番目の窓」で書く(2026-12-30)。
 * 図の列の数は、横 1920 の画面での並び: 1 段に 16〜18 枚か、2 段 */
"use strict";
const COLS = { RBMK: 18, PWR: 12, BWR: 16, BN800: 18, CANDU6: 18, VVER1200: 20, GTHTR300: 14, GTCC: 16, STEAM: 16, HYDRO: 16 };
const wg = (u, i, n) => { const c = COLS[u]; let g = ""; for (let r = 0; r * c < n; r++) g += "<tr>" + Array.from({ length: Math.min(c, n - r * c) }, (_, k) => `<td${r * c + k === i ? ' class="on"' : ""}></td>`).join("") + "</tr>"; return `<table class="wg">${g}</table>`; };
const at = (panel, i) => `主操作盤 ${panel}　${i + 1} 番目の窓`;
// names = [[文書の番号, 窓の字], …](窓の並びの順)
const map = names => { const R = Math.ceil(names.length / 2), td = i => names[i] ? `<td class="m">${i + 1}</td><td>${names[i][1]}</td><td class="m">${names[i][0]}</td>` : "<td></td><td></td><td></td>";
  return '<table class="t am2"><tr>' + "<th>番目</th><th>窓</th><th>文書</th>".repeat(2) + "</tr>" + Array.from({ length: R }, (_, r) => "<tr>" + td(r) + td(r + R) + "</tr>").join("") + "</table>"; };
const HOW = "窓は、左から右、上から下の順に数える。段の数は、画面の大きさで変わる。";
module.exports = { wg, at, map, HOW };
