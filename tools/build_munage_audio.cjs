'use strict';
// 同じ合成関数をビルド時に実行し、初回の寸劇中に重い和音を作らない。
// node tools/build_munage_audio.cjs [--check]
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const target = path.join(root, 'web/pc-firebase/audio/munage-bank.wav');

function buildBank() {
  const cues = [];
  class Source extends EventTarget {
    connect(node) { return node; }
    disconnect() {}
    start() { cues.push(this.buffer); }
    stop() { this.dispatchEvent(new Event('ended')); }
  }
  const context = new EventTarget();
  Object.assign(context, {
    state: 'running', currentTime: 0, destination: {},
    createBuffer(channels, length, sampleRate) {
      const data = Array.from({length: channels}, () => new Float32Array(length));
      return {length, sampleRate, getChannelData: channel => data[channel]};
    },
    createBufferSource: () => new Source(),
    createGain: () => ({gain: {value: 1}, connect() { return this; }, disconnect() {}}),
  });
  const sandbox = {
    window: new EventTarget(), document: new EventTarget(), Math,
    S: {set: {sound: true, master: 100, sfxVol: 100}}, sfx: {enabled: true},
    transientAudio: {allowed: () => true, track: source => source},
    uiCtx: () => context, clearTimeout() {},
  };
  vm.createContext(sandbox);
  // fetchを渡さないので、生成済みWAVを再利用せず必ず合成する。
  vm.runInContext(fs.readFileSync(path.join(root, 'web/pc-firebase/js/munage-audio.js'), 'utf8'), sandbox);
  const audio = sandbox.window.MunageAudio, sound = audio.create();
  for (const kind of Object.keys(audio.durations)) {
    if (!sound.play(kind)) throw new Error(`Cannot synthesize ${kind}`);
    sound.stop();
  }
  const frames = cues.reduce((sum, cue) => sum + cue.length, 0), rate = 32000;
  const wav = Buffer.alloc(44 + frames * 4);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 4, 28);
  wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(frames * 4, 40);
  let at = 44;
  for (const cue of cues) {
    if (cue.sampleRate !== rate) throw new Error('Unexpected sample rate');
    const left = cue.getChannelData(0), right = cue.getChannelData(1);
    for (let i = 0; i < cue.length; i++) {
      wav.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(left[i] * 32768))), at);
      wav.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(right[i] * 32768))), at + 2);
      at += 4;
    }
  }
  return wav;
}

if (require.main === module) {
  const wav = buildBank();
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(target) || !wav.equals(fs.readFileSync(target))) {
      throw new Error('munage-bank.wav is stale; run node tools/build_munage_audio.cjs');
    }
    console.log(`PASS: reproducible munage audio bank (${wav.length} bytes)`);
  } else {
    fs.writeFileSync(target, wav);
    console.log(`Wrote ${path.relative(root, target)} (${wav.length} bytes)`);
  }
}
module.exports = {buildBank};
