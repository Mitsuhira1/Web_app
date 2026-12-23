/* 出力領域の計器 1 台ごとの灯(高高・高・ダウンスケール)。1・2・4〜7号機の核計装のタブで使う(3号機は APRM の灯として bwr/ にある)。
 * 計算には触れず、計器の指示(%)と設定値を比べて点けるだけ。設定値は各号機の保護・引抜阻止と同じ値を渡す。
 * 高高は、スクラムしたら復帰するまで点いたまま(実機の記憶形の灯と同じ)。ダウンスケールは 3 % 未満(3号機と同じ)。 */
(function () {
  "use strict";
  var DN = 3, held = [];
  function lamp(k, lens, t, cls) { return '<span class="ind sq' + (cls || '') + '" data-lens="' + lens + '" data-bo="' + k + '">' + t + '</span>'; }
  window.PPPrLamps = {
    // 計器の名前の並び → 灯の組(4〜7号機の作り方)
    html: function (ids) {
      return '<div class="pps-cells prl prl' + ids.length + '">' + ids.map(function (id, i) {
        return '<div><span class="lab">' + id + '</span><span class="grow">' + lamp('pl' + i + 'h', 'rd', '高高') + lamp('pl' + i + 'b', 'am', '高') + lamp('pl' + i + 'd', 'wh', 'ダウン スケール', ' ds') + '</span></div>';
      }).join('') + '</div>';
    },
    // O=点灯の表、pct=各計器の指示 %、hi・hh=設定値 %、scram=スクラム中
    // byPwr=出力 高 が原因のスクラム(早送りでは、画面を描く前に出力が落ちて設定値を超えた瞬間を見逃すので、原因でも点ける)
    set: function (O, pct, hi, hh, scram, byPwr) {
      pct.forEach(function (p, i) {
        held[i] = p >= hh || (!!scram && (!!held[i] || !!byPwr));
        O['pl' + i + 'h'] = held[i]; O['pl' + i + 'b'] = p >= hi; O['pl' + i + 'd'] = p < DN;
      });
    }
  };
})();
