/* 盤を出す時を決める(全号機。2026-12-12 ユーザーの指摘「運転を始めた時、読み込み中に古いバージョンの画面が表示された」)。
 * 盤の HTML は、後の js(押ボタンを切替スイッチ・ピストル形に替える・上の帯を DCS の形にする・指示計を作る など)が
 * 読み込まれて動くまで、元の形のまま少しずつ見えていた。それが「古い画面」に見えた。
 * そこで <html class="pps-loading"> の間は盤を見せず(各ページの <head> の <style>)、
 * ページの js が全部動いた後(DOMContentLoaded の後の 2 フレーム目)に見せる。
 * 字の形(フォント)の読み込みも、最大 2.5 秒まで待つ(読み込まれた後に字の幅が変わって並びが動かないように)。
 * ほかの js がエラーで止まっても DOMContentLoaded は来るので見せられるよう、このファイルは各ページの <head> で読む(小さいので待ちは短い)。
 * このファイル自体が読めなかった時は、<head> の CSS が 30 秒で見せる(真っ白のまま残らない)。 */
/* メニューの裏で先読みされている間(js/play-host.js)は、模擬を進めない(2026-12-12)。
 * 先読みの枠は見えないが、ブラウザは画面の描き直し(requestAnimationFrame)も時計(setInterval)も動かすので、
 * 見せる前に模擬時間が進んでしまう。そこで、見せるまで requestAnimationFrame の呼び出しは預かり、setInterval の呼び出しは飛ばす。
 * メニューが枠を見せる時に window.__ppsRelease() を呼ぶ。各号機の模擬は「前の時刻からの差」を 0.1〜0.25 秒で切るので、
 * 見せた時に一度に進む量もそれ以下。枠の外(号機のページを直接開いた時)は何もしない。 */
(function () {
  var held = false;
  try { held = window.parent !== window && !!window.parent.PPSPlayHost && window.parent.PPSPlayHost.isHeld(window); } catch (e) {}
  if (!held) return;
  var raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
  var sIv = window.setInterval.bind(window);
  var q = [], qid = 0;
  window.__ppsRaf = raf;   // 盤を見せる時を決める下の仕組みは、止めている間も動かす(読み終わったことが、外の js/play-host.js に分かるように)
  window.requestAnimationFrame = function (cb) {
    if (!held) return raf(cb);
    qid -= 1; q.push([qid, cb]); return qid;
  };
  window.cancelAnimationFrame = function (id) {
    if (id < 0) { q = q.filter(function (e) { return e[0] !== id; }); return; }
    caf(id);
  };
  window.setInterval = function (fn, ms) {
    if (typeof fn !== 'function') return sIv(fn, ms);
    var args = Array.prototype.slice.call(arguments, 2);
    return sIv(function () { if (!held) fn.apply(window, args); }, ms);
  };
  window.__ppsRelease = function () {
    if (!held) return;
    held = false;
    var a = q; q = [];
    a.forEach(function (e) { raf(e[1]); });
  };
})();
(function () {
  'use strict';
  var root = document.documentElement, shown = false;
  // 号機のページを直接開いた時・マルチプレイでページごと移った時は、読み込みの窓をここで出す(枠の中の時は、外のメニューが出している)
  var own = false, PL = window.PPSLoad;
  try { own = !!PL && !(window.parent !== window && window.parent.PPSPlayHost); } catch (e) { own = !!PL; }
  if (own) {
    var nm = null;
    try { nm = JSON.parse(sessionStorage.getItem('pps-load') || 'null'); sessionStorage.removeItem('pps-load'); } catch (e) {}
    PL.open((nm && nm[0]) || document.title, (nm && nm[1]) || '', window, location.href);
  }
  function show() { if (shown) return; shown = true; root.classList.remove('pps-loading'); if (own) PL.close(); }
  var raf = window.__ppsRaf || window.requestAnimationFrame.bind(window);
  function afterFrames() { raf(function () { raf(show); }); }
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
