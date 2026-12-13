/* メニューのページが、号機の画面の枠(js/play-host.js)の中で開かれた時は、枠の中にメニューを出さず、外のメニューへ戻す。
 * (号機の画面のマルチプレイから、メニューのページへ移ろうとした時など) メニューの <head> で最初に読む。
 * マルチプレイが絡む時(?tab=mp・部屋に入っている)は、外のメニューごと読み直す(メニューの部屋の接続を作り直すため。前と同じ動き)。 */
(function () {
  if (window.parent === window) return;
  try {
    var P = window.parent.PPSPlayHost;
    if (!P) return;
    document.documentElement.style.display = 'none';
    var mp = /[?&]tab=mp\b/.test(location.search);
    try { if (sessionStorage.getItem('pps-mp-sess')) mp = true; } catch (e) {}
    if (mp) { window.parent.location.replace(location.href); return; }
    window.parent.setTimeout(function () { P.back(); }, 0);
  } catch (e) {}
})();
