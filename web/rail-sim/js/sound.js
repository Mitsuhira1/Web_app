/* 音。全部「ピッ」(ユーザーの指示 2026-12-26)。録音は使わず計算で作る。
 * 操作 = ピッ、通告が来た = ピピッ、警報 = 確認か鳴動停止まで ピッ をくり返す */
(function (root) {
  'use strict';
  var RS = root.RS, ctx, on = true, bz = 0;
  function ac() { if (!ctx) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  function pi(t0) { if (!on || !ac()) return; var o = ctx.createOscillator(), k = ctx.createGain(), t = ctx.currentTime + (t0 || 0); o.type = 'sine'; o.frequency.value = 2000; k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(0.09, t + 0.003); k.gain.setValueAtTime(0.09, t + 0.06); k.gain.linearRampToValueAtTime(0, t + 0.07); o.connect(k).connect(ctx.destination); o.start(t); o.stop(t + 0.08); }
  RS.sound = {
    unlock: ac, set: function (v) { on = v; }, get: function () { return on; },
    click: function () { pi(); }, deny: function () { pi(); },
    phone: function () { pi(0.15); pi(0.27); },
    buzzer: function (v) { if (!v || !on || !ac() || ctx.currentTime < bz) return; bz = ctx.currentTime + 0.6; pi(); }
  };
})(window);
