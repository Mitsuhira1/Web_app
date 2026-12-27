/* 設定。このブラウザに残す(指令所の中では変えない) */
(function (root) {
  'use strict';
  var RS = root.RS, KEY = 'rail-sim.conf', DEF = { vol: 2, click: 1, radio: 1, alarm: 1, m1: 'yard', m2: 'dia', full: 0, off: {} }, c = RS.conf = {}, s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
  Object.keys(DEF).forEach(function (k) { c[k] = typeof s[k] === typeof DEF[k] && s[k] !== null ? s[k] : DEF[k]; });
  RS.saveConf = function () { try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} };
  /* 画面に出す項目 [見出し, [名前, 種類, 選ぶ物]] */
  var on = [[1, '入'], [0, '切']], tab = [['yard', '在線・進路'], ['dia', 'ダイヤ'], ['ops', '運転整理'], ['call', '通告'], ['equip', '設備状態'], ['help', '取扱']];
  RS.confItems = [
    ['音', [['音量', 'vol', [[0, '切'], [1, '小'], [2, '中'], [3, '大']]], ['操作音', 'click', on], ['列車無線の呼出音', 'radio', on], ['警報音', 'alarm', on]]],
    ['画面', [['着任した時の左の画面', 'm1', tab], ['着任した時の右の画面', 'm2', tab], ['全画面で着任する', 'full', on]]],
    ['起きる障害', [['信号・転てつ器・伝送の故障', 'off.equip', on], ['車両故障', 'off.train', on], ['急病のお客さま', 'off.sick', on], ['線路内立入り', 'off.intrude', on], ['人身事故', 'off.body', on], ['強風', 'off.wind', on], ['地震（新幹線）', 'off.quake', on]]]
  ];
  RS.getConf = function (k) { return k.slice(0, 4) === 'off.' ? (c.off[k.slice(4)] ? 0 : 1) : c[k]; };
  RS.setConf = function (k, v) { if (k.slice(0, 4) === 'off.') { if (v) delete c.off[k.slice(4)]; else c.off[k.slice(4)] = 1; } else c[k] = v; RS.saveConf(); };
})(window);
