/* ほかのタブ・アプリを見ている間も模擬を進める(2〜10号機。各ページのほかの script より先に読む。1号機は js/app.js に同じ仕組みがある)。
 * 2026-12-26 ユーザーの報告「別タブを開いているとき、環境音だけなる。他の音が鳴らない」: 各号機の計算は requestAnimationFrame で進めていて、
 * 裏のタブではこれが呼ばれない。計算と盤が止まり、回し続けている音(環境音)だけが残り、警報・遮断器・ポンプなどの音が鳴らなかった。
 * 裏にいる間だけ、待っている描き直しを時計で呼ぶ。間があいた分は STEP 秒ずつに分けて渡す(各号機の 1 回の上限 0.05〜0.5 秒より細かく)。 */
(function () {
  "use strict";
  var raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window), wait = new Map(), STEP = 50, t = 0;
  window.requestAnimationFrame = function (f) {
    var id = raf(function (now) { if (wait.delete(id)) f(now); });
    wait.set(id, f); return id;
  };
  window.cancelAnimationFrame = function (id) { wait.delete(id); caf(id); };
  function run(now) {
    var L = Array.from(wait.values()); wait.clear();
    L.forEach(function (f) { try { f(now); } catch (e) { setTimeout(function () { throw e; }, 0); } });
  }
  document.addEventListener("visibilitychange", function () { t = performance.now(); });
  setInterval(function () {
    if (!document.hidden) return;
    var end = performance.now(), stop = end + 400;   // 長くあいた時も、1 回の処理は 0.4 秒まで(残りは捨てる)
    if (!t) t = end;
    while (t + STEP <= end && performance.now() < stop) { t += STEP; run(t); }
    if (end - t > STEP) t = end;
  }, 100);
})();
