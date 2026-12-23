/* 図・記録計の絵(canvas)の中に書く日本語を、英語・ロシア語の時だけ置き換える(2026-12-22)。
 * canvas の字は、ページの言葉の置き換え(_render)が届かないため。短い字だけなので、置き場所は変わらない。 */
(function () {
  'use strict';
  var EN = { '分': 'min', '比': '-', '台': '', '上%': 'UP%', '下%': 'LO%', '撃m': 'HAMm', '落差': 'HEAD', 'ラフ領域': 'ROUGH', 'ス℃': 'TH℃', 'ガ℃': 'GD℃', '揚MW': 'P.MW', '効%': 'EFF%', '脈%': 'PLS%',
    '空気': 'AIR', '排水': 'SUMP', '炭%': 'COAL', '汚%': 'FOUL', '排℃': 'EXH℃', '管℃': 'MET℃', '振動除外': 'OSC EXCL' };
  var RU = { '分': 'мин' };
  var P = window.CanvasRenderingContext2D && CanvasRenderingContext2D.prototype; if (!P) return;
  function tr(t) { var l = typeof LANG === 'undefined' ? 'ja' : LANG; if (l === 'ja') return t; return (l === 'ru' && RU[t]) || EN[t] || t; }
  ['fillText', 'strokeText', 'measureText'].forEach(function (k) { var f = P[k]; P[k] = function () { arguments[0] = tr(arguments[0]); return f.apply(this, arguments); }; });
})();
