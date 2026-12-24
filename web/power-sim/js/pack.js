/* 4〜7号機のサブタブ: 欄を割り付け表のとおりに並べる(2026-12-24。見た目は css/pack.css、2・3・8・9号機と同じ積み方)。
 * PPSPack(cls, html, layout) … html={画面: 欄を並べた HTML}、layout={画面: [列, 列, 列]}、列=[欄の番号, …](上から順)。
 * 欄は番号の札(.tagplate)で探す。表に無い欄・見つからない番号はエラーに出す(部品を落とさないため)。 */
(function () {
  "use strict";
  window.PPSPack = function (cls, html, layout) {
    var box = document.createElement('template'), P = {}, out = {};
    Object.keys(html).forEach(function (v) {
      box.innerHTML = html[v];
      [].forEach.call(box.content.querySelectorAll('.col'), function (c) {
        [].slice.call(c.children).forEach(function (e) { var t = e.querySelector('.tagplate').textContent.trim(); if (P[t]) console.error('同じ番号の欄: ' + t); P[t] = e; });
      });
    });
    Object.keys(layout).forEach(function (v) {
      out[v] = '<div class="' + cls + '"><div class="pk">' + layout[v].map(function (col) {
        return '<div class="pkc">' + col.map(function one(t) { if (Array.isArray(t)) return '<div class="pkr">' + t.map(one).join('') + '</div>'; var e = P[t]; if (!e) { console.error('欄が無い: ' + t); return ''; } delete P[t]; return e.outerHTML; }).join('') + '</div>';
      }).join('') + '</div></div>';
    });
    Object.keys(P).forEach(function (t) { console.error('割り付け表に無い欄: ' + t); });
    return out;
  };
})();
