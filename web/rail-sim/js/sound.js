/* 音。録音は使わず計算で作る。列車無線のほかは全部「ピッ」(ユーザーの指示 2026-12-26)。
 * 列車無線 = 三菱デジタル列車無線の標準喚起音(2400 Hz 1 秒 → 切れ目なく 1960 Hz 1 秒、倍音の無い音。ユーザーの録音を tools/tone.py で測った値)
 * 操作 = ピッ、駅・現地などからの連絡 = ピピッ、警報 = 確認か鳴動停止まで ピッ をくり返す */
(function (root) {
  'use strict';
  var RS = root.RS, ctx, bz = 0, rd = 0;
  function ac() { if (!ctx) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  function vol() { return [0, 0.4, 1, 2][RS.conf.vol] * 0.09; }
  function pi(t0) { if (!RS.conf.vol || !ac()) return; var o = ctx.createOscillator(), k = ctx.createGain(), t = ctx.currentTime + (t0 || 0); o.type = 'sine'; o.frequency.value = 2000; k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(vol(), t + 0.003); k.gain.setValueAtTime(vol(), t + 0.06); k.gain.linearRampToValueAtTime(0, t + 0.07); o.connect(k).connect(ctx.destination); o.start(t); o.stop(t + 0.08); }
  function radio() {   // 鳴っている間に次が来ても重ねない
    if (!RS.conf.vol || !RS.conf.radio || !ac() || ctx.currentTime < rd) return; var o = ctx.createOscillator(), k = ctx.createGain(), t = ctx.currentTime + 0.05; rd = t + 2;
    o.type = 'sine'; o.frequency.setValueAtTime(2400, t); o.frequency.setValueAtTime(1960, t + 1); k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(vol(), t + 0.003); k.gain.setValueAtTime(vol(), t + 1.997); k.gain.linearRampToValueAtTime(0, t + 2);
    o.connect(k).connect(ctx.destination); o.start(t); o.stop(t + 2.01);
  }
  RS.sound = {
    unlock: ac,
    click: function () { if (RS.conf.click) pi(); }, deny: function () { if (RS.conf.click) pi(); },
    radio: radio, phone: function () { pi(0.15); pi(0.27); },
    buzzer: function (v) { if (!v || !RS.conf.alarm || !ac() || ctx.currentTime < bz) return; bz = ctx.currentTime + 0.6; pi(); }
  };
})(window);
