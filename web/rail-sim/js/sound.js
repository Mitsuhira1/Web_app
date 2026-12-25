/* 音。ボタンは録音、ブザー・電話・受け付けない時の音は計算で作る。 */
(function (root) {
  'use strict';
  var RS = root.RS, ctx, on = true, buf = {}, BASE = 'sound/';
  function ac() { if (!ctx) { var A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ctx = new A(); ['switch_06'].forEach(function (n) { fetch((window.RS_FILES && window.RS_FILES[n]) || BASE + n + '.flac').then(function (r) { return r.arrayBuffer(); }).then(function (a) { return ctx.decodeAudioData(a); }).then(function (b) { buf[n] = b; }).catch(function () {}); }); } if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  function play(n, v) { if (!on || !ac() || !buf[n]) return; var s = ctx.createBufferSource(), k = ctx.createGain(); s.buffer = buf[n]; k.gain.value = v; s.connect(k).connect(ctx.destination); s.start(); }
  function tone(f, t0, len, v, type) { var o = ctx.createOscillator(), k = ctx.createGain(), t = ctx.currentTime + t0; o.type = type || 'sine'; o.frequency.value = f; k.gain.setValueAtTime(0, t); k.gain.linearRampToValueAtTime(v, t + 0.005); k.gain.setValueAtTime(v, t + len * 0.8); k.gain.linearRampToValueAtTime(0, t + len); o.connect(k).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02); }
  var bz = 0;
  RS.sound = {
    unlock: ac, set: function (v) { on = v; }, get: function () { return on; },
    click: function () { play('switch_06', 0.7); },
    deny: function () { if (on && ac()) tone(220, 0, 0.16, 0.06, 'square'); },
    phone: function () { if (on && ac()) for (var i = 0; i < 8; i++) { tone(i % 2 ? 1250 : 1000, i * 0.06, 0.06, 0.05, 'triangle'); } },
    buzzer: function (v) { if (!v || !on || !ac() || ctx.currentTime < bz) return; bz = ctx.currentTime + 0.5; tone(395, 0, 0.32, 0.05, 'square'); }
  };
})(window);
