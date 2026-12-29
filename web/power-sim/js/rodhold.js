/* 制御棒の「挿入」「引抜」は、押している間だけ動く(2026-12-28 ユーザーの指示「押したら0/100でずっと動くことなんてあるの？ 制御棒 ないなら直して」。4〜7号機)。
 * 前は 1 回押すと端(0 % か 100 %)まで動き続け、「停止」を押すまで止まらなかった。手を離すと止まるので「停止」の押ボタンは無い。
 * 短く押した時も、駆動の 1 段(STEP)だけは動く(engine の *Stop が、動き始めた所から 1 段ぶん先を目標にする)。
 * PPRodHold.add(ボタンの CSS, 押した時, 離した時)。マルチの参加者の押す・離すは、ホストの画面で同じ事として起きる(js/mp-plant.js の pd / pu / pl / pc) */
(function () {
  'use strict';
  var L = [], held = [];
  function find(e) {
    var t = e.target; if (!t || !t.closest) return null;
    for (var i = 0; i < L.length; i++) { var b = t.closest(L[i].sel); if (b) return { b: b, d: L[i] }; }
    return null;
  }
  function start(e, key) {
    var f = find(e); if (!f || f.b.disabled || f.b.classList.contains('nogo')) return false;
    stop(function (h) { return h.b === f.b || h.d === f.d; });
    held.push({ b: f.b, d: f.d, own: e.isTrusted, key: !!key }); f.d.on(f.b); return true;
  }
  function stop(q) { held = held.filter(function (h) { if (!q(h)) return true; h.d.off(h.b); return false; }); }
  // 参加者の画面では js/multiplayer.js が先に受けてホストへ送り、ここへは届かない(下りの段階で止まる)ので、上りの段階で受ける
  document.addEventListener('pointerdown', function (e) {
    if (e.button > 0 || !start(e)) return;
    if (e.isTrusted) try { e.target.setPointerCapture(e.pointerId); } catch (x) {}
  });
  ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave'].forEach(function (t) {
    document.addEventListener(t, function (e) {
      if (!held.length) return;
      if (e.isTrusted) { if (t !== 'pointerleave') stop(function (h) { return h.own && !h.key; }); } else stop(function (h) { return !h.own && h.b.contains(e.target); });
    }, true);
  });
  document.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && start(e, true)) e.preventDefault(); });
  document.addEventListener('keyup', function (e) { if (e.key === 'Enter' || e.key === ' ') stop(function (h) { return h.key; }); }, true);
  function mine() { stop(function (h) { return h.own; }); }
  window.addEventListener('blur', mine); document.addEventListener('visibilitychange', function () { if (document.hidden) mine(); });
  // 「挿入」「引抜」の灯: 棒が今 動いている向き(1=値が増えている・-1=減っている・0=止まっている)。自動で動いている時も同じ
  var mv = {};
  function dir(id, v) {
    var o = mv[id] || (mv[id] = { v: v, d: 0, at: -1e9 }), n = performance.now();
    if (Math.abs(v - o.v) > 2e-5) { o.d = v > o.v ? 1 : -1; o.at = n; o.v = v; }
    return n - o.at < 400 ? o.d : 0;
  }
  function lamp(id, v, up, dn) { var d = dir(id, v); [[up, d > 0], [dn, d < 0]].forEach(function (x) { [].forEach.call(document.querySelectorAll(x[0]), function (b) { if (b.classList.contains('on') !== x[1]) b.classList.toggle('on', x[1]); }); }); }
  window.PPRodHold = { dir: dir, lamp: lamp, add: function (sel, on, off) { L.push({ sel: sel, on: on, off: off }); }, drop: function () { stop(function (h) { return !h.own; }); }, held: function () { return held.length; } };
})();
