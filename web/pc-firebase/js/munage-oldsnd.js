'use strict';
// 胸毛絶体絶命の効果音(前の版。2026-12-03 ユーザー指示「音は前に戻して」)。
// 演出(munage-scene.js)と盤(munage.js)はストラ(Codex)の新しい物のまま、音だけ 2026-12-02 までの Web Audio の音に戻した。
// 新しい演出の合図の名前(press・safe・heart・shock・fuse・launch・flight・chime・win・lose など)を、前の音に当てる。
// MunageAudio.create() と同じ形(play・prepare・stop・active)。stop() で鳴っている音をまとめて止める。
window.MunageOldSound = (() => {
  function create() {
    let bus = null, busCtx = null, active = 0;
    const busOf = (c) => {
      if (!bus || busCtx !== c) { bus = c.createGain(); bus.gain.value = 1; bus.connect(c.destination); busCtx = c; }
      return bus;
    };
    let noiseBuf = null;
      const ctx = () => { if (!S.set.sound || !sfx.enabled || !transientAudio.allowed()) return null; const c = typeof uiCtx === 'function' ? uiCtx() : null; return c && c.state !== 'closed' ? c : null; };
      const level = () => Math.max(0, (S.set.master ?? 100) / 100 * (S.set.sfxVol ?? 100) / 100);
      const out = (c, v = 1) => { const g = c.createGain(); g.gain.value = v * level(); g.connect(busOf(c)); return g; };
      const noise = c => {
        if (!noiseBuf || noiseBuf.sampleRate !== c.sampleRate) {
          noiseBuf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
          const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        }
        const s = transientAudio.track(c.createBufferSource()); s.buffer = noiseBuf; s.loop = true; return s;
      };
      const osc = (c, type, f) => { const o = transientAudio.track(c.createOscillator()); o.type = type; o.frequency.value = f; return o; };
      const env = (g, t, a, peak, dec, end = .0001) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + dec); };
      // ボタンを押した「カチッ」+ ばねの「コトン」
      function press() {
        const c = ctx(); if (!c) return; const t = c.currentTime + .005, o = out(c, .5);
        const n = noise(c), hp = c.createBiquadFilter(), g = c.createGain(); hp.type = 'highpass'; hp.frequency.value = 2400;
        n.connect(hp).connect(g).connect(o); env(g, t, .002, .7, .03); n.start(t); n.stop(t + .05);
        const s = osc(c, 'sine', 210), g2 = c.createGain(); s.frequency.exponentialRampToValueAtTime(85, t + .09);
        s.connect(g2).connect(o); env(g2, t + .01, .004, .8, .12); s.start(t); s.stop(t + .2);
      }
      // セーフ: 木琴の 2 音(上がる)
      function safe() {
        const c = ctx(); if (!c) return; const t = c.currentTime + .02, o = out(c, .5);
        [[659.3, 0], [987.8, .1]].forEach(([f, d]) => {
          for (const [k, v] of [[1, 1], [3.9, .25], [9.2, .08]]) { const s = osc(c, 'sine', f * k), g = c.createGain(); s.connect(g).connect(o); env(g, t + d, .004, v, .32 / k + .05); s.start(t + d); s.stop(t + d + .5); }
        });
      }
      // 心臓の音(残りが少ない時)
      function heart(times = 2) {
        const c = ctx(); if (!c) return; const o = out(c, .9);
        for (let i = 0; i < times; i++) for (const [d, v] of [[0, 1], [.2, .7]]) {
          const t = c.currentTime + .02 + i * .62 + d, s = osc(c, 'sine', 62), g = c.createGain();
          s.frequency.exponentialRampToValueAtTime(42, t + .14); s.connect(g).connect(o); env(g, t, .01, v, .2); s.start(t); s.stop(t + .3);
        }
      }
      // 導火線: 点く「シュボッ」と、パチパチ燃える音
      function fuse(dur) {
        const c = ctx(); if (!c) return; const t = c.currentTime + .01, o = out(c, .85);
        const n = noise(c), bp = c.createBiquadFilter(), g = c.createGain(); bp.type = 'bandpass'; bp.Q.value = 1.2;
        bp.frequency.setValueAtTime(700, t); bp.frequency.exponentialRampToValueAtTime(3800, t + .16);
        n.connect(bp).connect(g).connect(o); env(g, t, .02, .9, .2, .25); g.gain.setValueAtTime(.25, t + .22); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
        n.start(t); n.stop(t + dur + .05);
        for (let k = 0; k < dur * 34; k++) {
          const at = t + .12 + Math.random() * (dur - .1), s = noise(c), hp = c.createBiquadFilter(), gg = c.createGain();
          hp.type = 'highpass'; hp.frequency.value = 3000 + Math.random() * 3000; s.connect(hp).connect(gg).connect(o);
          env(gg, at, .001, .25 + Math.random() * .6, .012 + Math.random() * .02); s.start(at); s.stop(at + .05);
        }
      }
      // 驚く顔: アニメの「ジャーン!」(不協和の和音+シンバル)
      function shock() {
        const c = ctx(); if (!c) return; const t = c.currentTime + .01, o = out(c, .5);
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(5200, t); lp.frequency.exponentialRampToValueAtTime(900, t + .9); lp.connect(o);
        for (const f of [110, 155.6, 220, 233.1, 329.6]) {
          for (const det of [-6, 6]) { const s = osc(c, 'sawtooth', f), g = c.createGain(); s.detune.value = det; s.frequency.setValueAtTime(f * 1.03, t); s.frequency.exponentialRampToValueAtTime(f, t + .08);
            s.connect(g).connect(lp); env(g, t, .008, .22, .95); s.start(t); s.stop(t + 1.1); }
        }
        const n = noise(c), hp = c.createBiquadFilter(), g = c.createGain(); hp.type = 'highpass'; hp.frequency.value = 5500;
        n.connect(hp).connect(g).connect(o); env(g, t, .004, .9, 1.1); n.start(t); n.stop(t + 1.2);
      }
      // ドーン: 低い爆発音(落ちる低音+こもった雑音+歪み)
      function boom() {
        const c = ctx(); if (!c) return; const t = c.currentTime + .01, o = out(c, .62);
        const sh = c.createWaveShaper(), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 3.2); } sh.curve = curve; sh.connect(o);
        const s = osc(c, 'sine', 120), g = c.createGain(); s.frequency.setValueAtTime(140, t); s.frequency.exponentialRampToValueAtTime(32, t + .9);
        s.connect(g).connect(sh); env(g, t, .006, .95, 1.5); s.start(t); s.stop(t + 1.7);
        const n = noise(c), lp = c.createBiquadFilter(), g2 = c.createGain(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2600, t); lp.frequency.exponentialRampToValueAtTime(180, t + 1.2);
        n.connect(lp).connect(g2).connect(sh); env(g2, t, .004, .9, 1.4); n.start(t); n.stop(t + 1.6);
        const n2 = noise(c), hp = c.createBiquadFilter(), g3 = c.createGain(); hp.type = 'highpass'; hp.frequency.value = 1800;
        n2.connect(hp).connect(g3).connect(o); env(g3, t, .002, .5, .18); n2.start(t); n2.stop(t + .25);
      }
      // 打ち上げ: 上がっていく笛(スライドホイッスル)と風
      function whoosh(dur) {
        const c = ctx(); if (!c) return; const t = c.currentTime + .01, o = out(c, .34);
        const s = osc(c, 'sine', 420), g = c.createGain(), vib = osc(c, 'sine', 7), vg = c.createGain(); vg.gain.value = 14;
        vib.connect(vg).connect(s.frequency);
        s.frequency.setValueAtTime(420, t); s.frequency.exponentialRampToValueAtTime(1900, t + dur * .62); s.frequency.exponentialRampToValueAtTime(2600, t + dur);
        s.connect(g).connect(o); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.55, t + .08); g.gain.setValueAtTime(.55, t + dur * .55); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
        s.start(t); vib.start(t); s.stop(t + dur + .05); vib.stop(t + dur + .05);
        const n = noise(c), bp = c.createBiquadFilter(), g2 = c.createGain(); bp.type = 'bandpass'; bp.Q.value = .8;
        bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(2400, t + dur);
        n.connect(bp).connect(g2).connect(o); env(g2, t, .15, .8, dur); n.start(t); n.stop(t + dur + .2);
      }
      // キラーン: 鈴の音を上へ
      function twinkle() {
        const c = ctx(); if (!c) return; const t = c.currentTime + .01, o = out(c, .32);
        [2093, 2637, 3136, 4186, 5274].forEach((f, i) => { for (const [k, v] of [[1, 1], [2.76, .3]]) {
          const s = osc(c, 'sine', f * k), g = c.createGain(); s.connect(g).connect(o); env(g, t + i * .055, .003, v, .9); s.start(t + i * .055); s.stop(t + i * .055 + 1); } });
      }
      // ゲームオーバー: しょんぼりトロンボーン「ワッ ワッ ワッ ワ〜〜」/ 勝ちの時はファンファーレ
      function ending(win) {
        const c = ctx(); if (!c) return; const t = c.currentTime + .02, o = out(c, win ? .5 : 1);
        const notes = win ? [[523.3, 0, .14], [659.3, .15, .14], [784, .3, .14], [1046.5, .45, .8]] : [[196, 0, .36], [185, .4, .36], [174.6, .8, .36], [164.8, 1.2, 1.25]];
        notes.forEach(([f, d, len], i) => {
          const s = osc(c, win ? 'square' : 'sawtooth', f), lp = c.createBiquadFilter(), g = c.createGain(); lp.type = 'lowpass'; lp.Q.value = 6;
          lp.frequency.setValueAtTime(350, t + d); lp.frequency.exponentialRampToValueAtTime(win ? 3200 : 1500, t + d + .07); lp.frequency.exponentialRampToValueAtTime(win ? 1800 : 420, t + d + len);
          if (!win && i === notes.length - 1) { const v = osc(c, 'sine', 5.5), vg = c.createGain(); vg.gain.value = 7; v.connect(vg).connect(s.frequency); v.start(t + d + .2); v.stop(t + d + len); }
          s.connect(lp).connect(g).connect(o); g.gain.setValueAtTime(.0001, t + d); g.gain.exponentialRampToValueAtTime(.5, t + d + .03); g.gain.setValueAtTime(.5, t + d + len * .7); g.gain.exponentialRampToValueAtTime(.0001, t + d + len);
          s.start(t + d); s.stop(t + d + len + .05);
        });
      }
  
    // 新しい演出の合図 → 前の音。前の演出の順(驚き→導火線→ドーン→打ち上げ→キラン→結果)と同じ並び
    const MAP = {
      press: () => press(), safe: () => safe(), heart: () => heart(2), notice: () => press(),
      sputter: () => fuse(.45), shock: () => shock(), fuse: () => fuse(.65), launch: () => boom(),
      flight: () => whoosh(2.3), chime: () => twinkle(), win: () => ending(true), lose: () => ending(false),
    };
    function play(kind) {
      const f = MAP[kind];
      if (!f) return false;
      try { f(); active++; setTimeout(() => { active = Math.max(0, active - 1); }, 2500); return true; } catch { return false; }
    }
    function stop() {
      // まとめの音量ごと外す。次に鳴らす時は新しく作る
      if (bus) { try { bus.disconnect(); } catch {} bus = null; busCtx = null; }
      active = 0;
    }
    return {play, prepare() {}, stop, get active() { return active; }};
  }
  return Object.freeze({create});
})();
