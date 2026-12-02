// 胸毛の漫画音。木・金属・空気・短い楽器音を重ね、ひとつの合図をひとつの音源にまとめる。
// 後半の笛や小さな跳ね返りも stop() で同時に消え、タイマーから鳴り直さない。
window.MunageAudio = (() => {
  const durations = Object.freeze({press: .18, safe: .38, heart: .48, notice: .25,
    shock: .65, fuse: .8, sputter: .3, relief: .45, launch: .95, flight: 1.1, rocket: 1.7,
    fall: .6, chime: .5, landing: .5, win: .9, lose: .9});
  const banks = new WeakMap();
  const RATE = 32000, TAU = Math.PI * 2;
  const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
  const ease = x => { const v = clamp(x, 0, 1); return v * v * (3 - 2 * v); };
  let packed = null;
  const offsets = new Map();
  let totalFrames = 0;
  for (const [kind, duration] of Object.entries(durations)) {
    offsets.set(kind, totalFrames); totalFrames += Math.ceil(duration * RATE);
  }
  // 起動中に読み込むだけで、再生を予約しない。遅い端末も初回の寸劇で和音を合成しない。
  const ready = typeof fetch === 'function' ? (() => {
    const script = document.currentScript?.src;
    const url = script ? new URL('../audio/munage-bank.wav', script).href : 'audio/munage-bank.wav';
    return fetch(url).then(response => {
      if (!response.ok) throw new Error('munage audio bank unavailable');
      return response.arrayBuffer();
    }).then(bytes => {
      const data = new DataView(bytes), tag = (at, value) => [...value].every((c, i) => data.getUint8(at + i) === c.charCodeAt(0));
      // tools/build_munage_audio.cjs が作る固定形式: stereo / 16-bit PCM / 32kHz。
      if (bytes.byteLength !== 44 + totalFrames * 4 || !tag(0, 'RIFF') || !tag(8, 'WAVE') ||
          !tag(12, 'fmt ') || data.getUint32(16, true) !== 16 || data.getUint16(20, true) !== 1 ||
          data.getUint16(22, true) !== 2 || data.getUint32(24, true) !== RATE ||
          data.getUint16(32, true) !== 4 || data.getUint16(34, true) !== 16 ||
          !tag(36, 'data') || data.getUint32(40, true) !== totalFrames * 4) throw new Error('invalid munage audio bank');
      packed = data;
      return true;
    }).catch(() => false);
  })() : Promise.resolve(false);

  function cueBuffer(ctx, kind) {
    if (!packed) return makeBuffer(ctx, kind);
    const length = Math.ceil(durations[kind] * RATE), at = 44 + offsets.get(kind) * 4;
    const buffer = ctx.createBuffer(2, length, RATE);
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
    for (let i = 0; i < length; i++) {
      left[i] = packed.getInt16(at + i * 4, true) / 32768;
      right[i] = packed.getInt16(at + i * 4 + 2, true) / 32768;
    }
    return buffer;
  }

  function makeBuffer(ctx, kind) {
    const duration = durations[kind], length = Math.ceil(duration * RATE);
    const buffer = ctx.createBuffer(2, length, RATE);
    const left = buffer.getChannelData(0), right = buffer.getChannelData(1);
    let seed = 3191;
    for (const char of kind) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2147483648 - 1; };
    const envelope = (t, dur, attack, decay) => ease(t / attack) *
      ease((dur - t) / Math.min(.045, dur * .3)) * (decay ? Math.exp(-t / decay) : 1);
    function layer(at, dur, sample, pan = 0) {
      const start = Math.round(at * RATE), count = Math.min(Math.ceil(dur * RATE), length - start);
      const moving = typeof pan === 'function';
      const leftGain = moving ? 0 : Math.sqrt((1 - pan) / 2);
      const rightGain = moving ? 0 : Math.sqrt((1 + pan) / 2);
      for (let i = 0; i < count; i++) {
        const t = i / RATE, v = sample(t, i), p = moving ? pan(t / dur) : 0;
        left[start + i] += v * (moving ? Math.sqrt((1 - p) / 2) : leftGain);
        right[start + i] += v * (moving ? Math.sqrt((1 + p) / 2) : rightGain);
      }
    }
    function tone(at, dur, from, to, level, {attack = .008, decay = 0, breath = 0, vibrato = 0, pan = 0} = {}) {
      let phase = 0;
      layer(at, dur, t => {
        const u = t / dur;
        let hz = from === to ? from : from * Math.pow(to / from, ease(u));
        if (vibrato) hz *= 1 + vibrato * Math.sin(TAU * 5.3 * t) * ease(u * 3);
        phase += TAU * hz / RATE;
        return (Math.sin(phase) + (breath ? breath * Math.sin(phase * 2) : 0)) * level * envelope(t, dur, attack, decay);
      }, pan);
    }
    function air(at, dur, level, {low = 160, high = 1900, attack = .02, decay = 0, flutter = 0, pan = 0} = {}) {
      let top = 0, bottom = 0;
      const a = 1 - Math.exp(-TAU * high / RATE), b = 1 - Math.exp(-TAU * low / RATE);
      layer(at, dur, t => {
        top += a * (random() - top); bottom += b * (top - bottom);
        return (top - bottom) * level * envelope(t, dur, attack, decay) *
          (1 - flutter * (.5 + .5 * Math.sin(TAU * 23 * t) * Math.sin(TAU * 37 * t)));
      }, pan);
    }
    function wood(at, dur, hz, level, pan = 0) {
      for (const [ratio, gain, decay] of [[1, .85, .036], [2.73, .22, .018], [4.12, .065, .009]]) {
        tone(at, dur, hz * ratio, hz * ratio * .99, level * gain, {attack: .0015, decay, pan});
      }
      air(at, Math.min(dur, .025), level * .6, {low: 500, high: 2600, attack: .001, decay: .006, pan});
    }
    function whistle(at, dur, from, to, level, pan = 0) {
      tone(at, dur, from, to, level, {attack: .045, breath: .035, vibrato: .004, pan});
      air(at, dur, level * .65, {low: 650, high: 2100, attack: .07, pan});
    }

    switch (kind) {
      case 'press':
        wood(0, .11, 340, .32);
        tone(.018, .16, 190, 110, .15, {decay: .05});
        wood(.075, .09, 250, .08);
        break;
      case 'safe':
        wood(0, .23, 620, .25, -.08); wood(.11, .27, 830, .24, .08);
        tone(.11, .27, 830, 830, .065, {decay: .1});
        break;
      case 'heart':
        for (const [at, volume] of [[0, .25], [.19, .19]]) {
          tone(at, .25, 88, 56, volume, {attack: .016, decay: .07});
          air(at, .12, .1, {low: 40, high: 380, attack: .014, decay: .04});
        }
        break;
      case 'notice':
        wood(0, .15, 420, .19, -.06); wood(.08, .17, 570, .15, .06);
        air(.035, .2, .11, {low: 500, high: 1700, attack: .045});
        break;
      case 'shock':
        // 驚きの顔へ切り替える「ジャーン」。低い金管の和音と控えめなシンバル。
        // 倍音ほど早く減衰させ、尖った鋸歯音や叫び声にはしない。
        for (const [note, hz] of [110, 155.56, 220, 233.08, 329.63].entries()) {
          const pan = (note - 2) * .085;
          for (const [ratio, gain] of [[1, 1], [2, .4], [3, .19], [4, .075], [5, .025]]) {
            tone(0, .65, hz * ratio * 1.025, hz * ratio, .094 * gain,
              {attack: .007 + ratio * .001, decay: .26 / Math.sqrt(ratio), pan});
            tone(.006, .64, hz * ratio * .995, hz * ratio * .995, .032 * gain,
              {attack: .014, decay: .21 / Math.sqrt(ratio), pan: -pan});
          }
        }
        tone(0, .42, 81, 67, .14, {attack: .007, decay: .11});
        air(0, .48, .37, {low: 1000, high: 4300, attack: .004, decay: .12});
        break;
      case 'fuse':
        air(0, .8, .24, {low: 450, high: 2300, attack: .045, flutter: .3});
        air(0, .17, .16, {low: 130, high: 1200, attack: .014, decay: .055});
        for (let i = 0; i < 11; i++) {
          const at = .065 + i * .062 + random() * .013;
          air(at, .035, .14 + .035 * random(), {low: 700, high: 2900, attack: .002, decay: .009, pan: random() * .12});
        }
        break;
      case 'sputter':
        for (const [at, level] of [[0, .22], [.095, .16], [.19, .085]]) {
          air(at, .095, level, {low: 180, high: 1600, attack: .005, decay: .022});
          tone(at, .085, 235, 130, level * .4, {decay: .023});
        }
        break;
      case 'relief':
        air(0, .43, .21, {low: 240, high: 1400, attack: .06, decay: .22});
        whistle(.035, .36, 510, 345, .075);
        break;
      case 'launch':
        // 「ドーン」の低い胴鳴り、砲身の金属共鳴、砲口から広がる空気。
        // 音量を歪ませず、低域の厚みと短い立ち上がりで発射の強さを出す。
        tone(0, .88, 124, 42, .62, {attack: .004, decay: .19});
        tone(.018, .85, 73, 35, .21, {attack: .012, decay: .24});
        air(0, .65, 1.15, {low: 42, high: 1650, attack: .003, decay: .13});
        air(0, .19, .66, {low: 700, high: 3400, attack: .002, decay: .033});
        air(.04, .91, .43, {low: 70, high: 650, attack: .035, decay: .29});
        for (const [hz, level, decay, pan] of [[186, .16, .18, -.08], [347, .095, .12, .08], [563, .04, .075, 0]]) {
          tone(.011, .73, hz, hz * .965, level, {attack: .003, decay, pan});
        }
        break;
      case 'flight':
        whistle(0, 1.02, 960, 1600, .085, t => Math.sin(t * Math.PI) * .16);
        air(.015, 1.06, .19, {low: 180, high: 1500, attack: .1, pan: t => Math.sin(t * TAU) * .16});
        air(.34, .25, .16, {low: 200, high: 2000, attack: .09, pan: -.12});
        air(.72, .3, .12, {low: 200, high: 1700, attack: .1, pan: .12});
        break;
      case 'rocket': {
        // 煙を残して遠ざかる上昇音。風の帯域を上げながら、最後は細く消える。
        let top = 0, bottom = 0;
        layer(0, 1.7, t => {
          const u = ease(t / 1.7), high = 1050 + 2300 * u, low = 85 + 650 * u;
          top += (1 - Math.exp(-TAU * high / RATE)) * (random() - top);
          bottom += (1 - Math.exp(-TAU * low / RATE)) * (top - bottom);
          const swell = ease(t / .11) * Math.pow(1 - u, .65);
          return (top - bottom) * .62 * swell * (1 + .09 * Math.sin(TAU * 31 * t));
        }, t => -.06 + t * .12);
        whistle(0, 1.7, 780, 2240, .06, t => -.06 + t * .12);
        tone(0, .86, 135, 330, .075, {attack: .055, decay: .22});
        break;
      }
      case 'fall':
        whistle(0, .58, 1170, 330, .1, t => .1 - t * .15);
        air(.04, .56, .23, {low: 200, high: 1900, attack: .16});
        break;
      case 'chime':
        for (const [at, hz, level] of [[0, 1046.5, .15], [.12, 1568, .095]]) {
          tone(at, .5 - at, hz, hz, level, {attack: .004, decay: .13, pan: at ? .08 : -.08});
          tone(at, .27, hz * 2.76, hz * 2.76, level * .12, {attack: .004, decay: .05});
        }
        break;
      case 'landing':
        // 布の擦れ、丸い着地、軽い二度目の跳ね返り。
        air(0, .3, .48, {low: 90, high: 1300, attack: .012, decay: .09});
        tone(.008, .25, 120, 66, .27, {attack: .015, decay: .075});
        air(.19, .22, .2, {low: 130, high: 1800, attack: .025, decay: .065});
        tone(.2, .22, 155, 95, .1, {attack: .01, decay: .055});
        wood(.34, .16, 290, .06);
        break;
      case 'win':
        for (const [at, hz] of [[0, 523.25], [.14, 659.25], [.28, 783.99], [.44, 1046.5]]) {
          wood(at, Math.min(.32, .9 - at), hz, .22);
          tone(at, .9 - at, hz, hz, .085, {attack: .012, decay: .16});
        }
        break;
      case 'lose':
        // 小さな木管のため息。勝敗表示に重なる長いトロンボーンは使わない。
        whistle(0, .23, 392, 370, .11);
        whistle(.24, .24, 330, 311, .1);
        whistle(.49, .41, 294, 245, .105);
        wood(.61, .25, 245, .09);
        break;
    }
    // 両端を滑らかにしてクリックを防ぎ、重なった層にも十分な余裕を残す。
    let peak = 0;
    for (const data of [left, right]) {
      let dc = 0;
      const pole = 1 - Math.exp(-TAU * 28 / RATE);
      for (let i = 0; i < length; i++) {
        dc += pole * (data[i] - dc);
        data[i] = (data[i] - dc) * ease(i / 96) * ease((length - 1 - i) / 320);
        peak = Math.max(peak, Math.abs(data[i]));
      }
    }
    if (peak > .65) for (const data of [left, right]) for (let i = 0; i < length; i++) data[i] *= .65 / peak;
    return buffer;
  }

  function create() {
    const voices = new Map();
    let context = null, prepareTimer = 0;
    const allowed = () => !!(S.set.sound && sfx.enabled && transientAudio.allowed());
    const level = () => clamp(Number(S.set.master ?? 100) / 100, 0, 1) * clamp(Number(S.set.sfxVol ?? 100) / 100, 0, 1);
    const events = ['click', 'input', 'change', 'visibilitychange'];
    function unwatch() {
      if (!context) return;
      context.removeEventListener('statechange', synchronize);
      for (const event of events) document.removeEventListener(event, synchronize);
      window.removeEventListener('pagehide', stop);
      context = null;
    }
    function release(source) {
      const gain = voices.get(source);
      if (!gain) return;
      voices.delete(source);
      source.disconnect(); gain.disconnect();
      if (!voices.size) unwatch();
    }
    function cancelPrepare() {
      clearTimeout(prepareTimer); prepareTimer = 0;
    }
    function stop() {
      cancelPrepare();
      for (const source of [...voices.keys()]) {
        try { source.stop(); } catch {}
        release(source);
      }
      unwatch();
    }
    function synchronize() {
      if (!allowed() || !context || context.state !== 'running' || !(level() > 0)) return stop();
      for (const gain of voices.values()) gain.gain.setTargetAtTime(level(), context.currentTime, .012);
    }
    function watch(ctx) {
      if (context === ctx) return;
      if (context) stop();
      context = ctx;
      ctx.addEventListener('statechange', synchronize);
      for (const event of events) document.addEventListener(event, synchronize);
      window.addEventListener('pagehide', stop);
    }
    function prepare() {
      cancelPrepare();
      if (document.hidden || !allowed() || !(level() > 0)) return;
      const ctx = typeof uiCtx === 'function' ? uiCtx() : null;
      if (!ctx || ctx.state === 'closed') return;
      let bank = banks.get(ctx);
      if (!bank) { bank = new Map(); banks.set(ctx, bank); }
      // 盤が出た時に準備する。初回の顔アップで重い和音を合成しない。
      // 一度に全音を作らず、各音の間に描画・入力を処理できる時間を置く。
      const kinds = ['shock', 'launch', 'fuse', 'flight', 'rocket', 'chime',
        'lose', 'win', 'press', 'safe', 'heart', 'sputter'].filter(kind => !bank.has(kind));
      function next() {
        prepareTimer = 0;
        if (document.hidden || !allowed() || !(level() > 0) || ctx.state !== 'running') return;
        const kind = kinds.shift();
        if (!kind) return;
        try { if (!bank.has(kind)) bank.set(kind, cueBuffer(ctx, kind)); } catch { return; }
        if (kinds.length) prepareTimer = setTimeout(next, 24);
      }
      if (kinds.length) prepareTimer = setTimeout(next, 24);
    }
    function play(kind) {
      if (!Object.hasOwn(durations, kind)) return false;
      if (!allowed() || !(level() > 0)) { stop(); return false; }
      const ctx = typeof uiCtx === 'function' ? uiCtx() : null;
      // uiCtx の resume を待って過去の演出を再生しない。
      if (!ctx || ctx.state !== 'running') { stop(); return false; }
      let source;
      try {
        let bank = banks.get(ctx);
        if (!bank) { bank = new Map(); banks.set(ctx, bank); }
        if (!bank.has(kind)) bank.set(kind, cueBuffer(ctx, kind));
        watch(ctx);
        source = transientAudio.track(ctx.createBufferSource());
        source.buffer = bank.get(kind);
        const gain = ctx.createGain(); gain.gain.value = level();
        voices.set(source, gain);
        source.addEventListener('ended', () => release(source), {once: true});
        source.connect(gain).connect(ctx.destination);
        source.start(ctx.currentTime);
        return true;
      } catch {
        if (source) { try { source.stop(); } catch {} release(source); }
        if (!voices.size) unwatch();
        return false;
      }
    }
    return {play, prepare, stop, get active() { return voices.size; }};
  }
  return Object.freeze({create, durations, ready});
})();
