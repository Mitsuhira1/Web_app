/* 設定。このブラウザに残す(時計の速さだけは残さない)。実物の盤に無い操作は、盤に置かず全部ここに入れる(ユーザーの指示 2026-12-27) */
(function (root) {
  'use strict';
  var RS = root.RS, KEY = 'rail-sim.conf', DEF = { vol: 2, click: 1, radio: 1, phone: 1, voice: 1, alarm: 1, room: 1, m1: 'yard', m2: 'dia', full: 0, off: {} }, c = RS.conf = {}, s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { s = {}; }
  Object.keys(DEF).forEach(function (k) { c[k] = typeof s[k] === typeof DEF[k] && s[k] !== null ? s[k] : DEF[k]; });
  c.speed = 1;
  RS.saveConf = function () { try { localStorage.setItem(KEY, JSON.stringify(c, function (k, v) { return k === 'speed' ? undefined : v; })); } catch (e) {} };
  /* 画面に出す項目 [見出し, [名前, 種類, 選ぶ物]] */
  var on = [[1, '入'], [0, '切']], tab = [['yard', '在線・進路'], ['dia', 'ダイヤ'], ['ops', '運転整理'], ['call', '通告'], ['equip', '設備状態'], ['help', '取扱']];
  RS.confItems = [
    ['時計', [['時計の速さ', 'speed', [[0, '停止'], [1, '1倍'], [2, '2倍'], [5, '5倍'], [10, '10倍']]]]],
    ['音', [['音量', 'vol', [[0, '切'], [1, '小'], [2, '中'], [3, '大']]], ['操作音', 'click', on], ['列車無線の呼出音', 'radio', on], ['指令電話の呼出音', 'phone', on], ['無線・電話の読み上げ', 'voice', on], ['警報音', 'alarm', on], ['室内の音', 'room', on]]],
    ['マルチ', [['名前', 'name', null]]],
    ['画面', [['着任した時の左の画面', 'm1', tab], ['着任した時の右の画面', 'm2', tab], ['全画面で着任する', 'full', on]]],
    ['起きる障害', [['信号・転てつ器・伝送の故障', 'off.equip', on], ['車両故障', 'off.train', on], ['急病のお客さま', 'off.sick', on], ['線路内立入り', 'off.intrude', on], ['人身事故', 'off.body', on], ['強風', 'off.wind', on], ['地震（新幹線）', 'off.quake', on]]]
  ];
  /* 設定の欄。始めの画面と、着任中の「設定」の両方で使う */
  RS.confPanel = function (host, click) {
    var H = RS.draw.html, U = []; RS.confItems.forEach(function (g) {
      H(host, 'h2', '', g[0]); g[1].forEach(function (q) {
        var r = H(host, 'div', 'cf'); H(r, 'span', '', q[0]); if (!q[2]) { var n = H(r, 'input', 'free'); n.maxLength = 16; n.placeholder = '指令員'; n.setAttribute('aria-label', q[0]); n.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); n.blur(); } }; n.onchange = function () { RS.mp.rename(n.value); all(); }; U.push(function () { if (document.activeElement !== n) n.value = RS.mp ? RS.mp.name() : ''; }); return; } if (q[2].length > 5) { var s = H(r, 'select'); s.setAttribute('aria-label', q[0]); q[2].forEach(function (o) { var e = H(s, 'option', '', o[1]); e.value = o[0]; }); s.onchange = function () { RS.setConf(q[1], s.value); click(); }; U.push(function () { s.value = RS.getConf(q[1]); }); return; }
        var lk = q[1] === 'speed' || q[1].slice(0, 4) === 'off.', w = H(r, 'div', 'seg'), bs = q[2].map(function (o) { var b = H(w, 'button', '', o[1]); b.type = 'button'; b.setAttribute('aria-label', q[0] + ' ' + o[1]); b.onclick = function () { RS.setConf(q[1], o[0]); upd(); click(); }; return b; }), upd = function () { bs.forEach(function (b, i) { b.classList.toggle('on', RS.getConf(q[1]) === q[2][i][0]); b.disabled = lk && live() && !RS.mp.host(); }); }; U.push(upd);
      });
    }); var all = function () { U.forEach(function (f) { f(); }); }; all(); return all;
  };
  /* マルチプレイの運転中は、時計の速さと起きる障害は部屋の物(ホストだけが変えられる) */
  function live() { return !!RS.mp && RS.mp.live(); }
  RS.getConf = function (k) { if (live()) { if (k === 'speed') { var v = RS.mp.room().set.speed; return v === undefined ? 1 : v; } if (k.slice(0, 4) === 'off.') return RS.w && RS.w.opt.off[k.slice(4)] ? 0 : 1; } return k.slice(0, 4) === 'off.' ? (c.off[k.slice(4)] ? 0 : 1) : c[k]; };
  RS.setConf = function (k, v) { if (live() && k === 'speed') { RS.mp.room().set.speed = v; RS.mp.set({ speed: v }); return; } if (live() && k.slice(0, 4) === 'off.') { RS.mp.send('off', [k.slice(4), !v], function () {}); return; } if (k.slice(0, 4) === 'off.') { if (v) delete c.off[k.slice(4)]; else c.off[k.slice(4)] = 1; } else c[k] = v; RS.saveConf(); if (RS.sound) RS.sound.conf(k, v); };
})(window);
