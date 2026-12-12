/* 盤を出す時を決める(全号機。2026-12-12 ユーザーの指摘「運転を始めた時、読み込み中に古いバージョンの画面が表示された」)。
 * 盤の HTML は、後の js(押ボタンを切替スイッチ・ピストル形に替える・上の帯を DCS の形にする・指示計を作る など)が
 * 読み込まれて動くまで、元の形のまま少しずつ見えていた。それが「古い画面」に見えた。
 * そこで <html class="pps-loading"> の間は盤を見せず(各ページの <head> の <style>)、
 * ページの js が全部動いた後(DOMContentLoaded の後の 2 フレーム目)に見せる。
 * 字の形(フォント)の読み込みも、最大 2.5 秒まで待つ(読み込まれた後に字の幅が変わって並びが動かないように)。
 * ほかの js がエラーで止まっても DOMContentLoaded は来るので見せられるよう、このファイルは各ページの <head> で読む(小さいので待ちは短い)。
 * このファイル自体が読めなかった時は、<head> の CSS が 30 秒で見せる(真っ白のまま残らない)。 */
(function () {
  'use strict';
  var root = document.documentElement, shown = false;
  function show() { if (shown) return; shown = true; root.classList.remove('pps-loading'); }
  function afterFrames() { requestAnimationFrame(function () { requestAnimationFrame(show); }); }
  function ready() {
    var fonts = document.fonts && document.fonts.ready;
    if (!fonts) { afterFrames(); return; }
    var t = setTimeout(afterFrames, 2500);
    fonts.then(function () { clearTimeout(t); afterFrames(); }, function () { clearTimeout(t); afterFrames(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
  // 前のページへ戻って、また来た時(ブラウザが覚えていたページを出す時)は、すぐ見せる
  window.addEventListener('pageshow', function (e) { if (e.persisted) show(); });
})();
