const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
class Source extends EventTarget {stop(){this.dispatchEvent(new Event('ended'))}disconnect(){}connect(x){return x}start(){last=this.buffer}}
let last, buffers=0, timerId=0;const pending=new Map();
const ctx=new EventTarget();Object.assign(ctx,{state:'running',currentTime:0,destination:{},createBuffer:(channels,length,sampleRate)=>{buffers++;const data=Array.from({length:channels},()=>new Float32Array(length));return {length,sampleRate,duration:length/sampleRate,getChannelData:i=>data[i]}},createBufferSource:()=>new Source(),createGain:()=>({gain:{value:1,setTargetAtTime(){}},connect(){return this},disconnect(){}})});
const box={window:new EventTarget(),document:new EventTarget(),Math,S:{set:{sound:true,master:100,sfxVol:100}},sfx:{enabled:true},transientAudio:{allowed:()=>true,track:x=>x},uiCtx:()=>ctx,setTimeout:fn=>{pending.set(++timerId,fn);return timerId;},clearTimeout:id=>pending.delete(id)};vm.createContext(box);vm.runInContext(fs.readFileSync('web/pc-firebase/js/munage-audio.js','utf8'),box);
const sound=box.window.MunageAudio.create(),rows=[],pcm=new Map();
const runNext=()=>{const [id,fn]=pending.entries().next().value;pending.delete(id);fn();};
// 準備は再生予約ではない。最初の和音を事前生成し、stop/非表示/消音/停止中には続けない。
sound.prepare();assert.equal(pending.size,1);assert.equal(buffers,0);assert.equal(sound.active,0);
runNext();assert.equal(buffers,1);assert.equal(last,undefined);assert.equal(sound.active,0);
assert.equal(sound.play('shock'),true);assert.equal(buffers,1);assert.equal(pending.size,1);sound.stop();assert.equal(pending.size,0);
for(const [set,reset] of [
 [()=>{box.document.hidden=true;},()=>{box.document.hidden=false;}],
 [()=>{box.S.set.sound=false;},()=>{box.S.set.sound=true;}],
 [()=>{ctx.state='suspended';},()=>{ctx.state='running';}],
]){
 sound.prepare();assert.equal(pending.size,1);set();runNext();assert.equal(buffers,1);assert.equal(pending.size,0);assert.equal(sound.active,0);reset();assert.equal(pending.size,0);
}
sound.prepare();while(pending.size)runNext();assert.equal(buffers,12);assert.equal(sound.active,0);
const otherSound=box.window.MunageAudio.create();assert.equal(otherSound.play('launch'),true);assert.equal(buffers,12);otherSound.stop();
for(const [kind,duration] of Object.entries(box.window.MunageAudio.durations)){
 assert.equal(sound.play(kind),true);assert.equal(sound.active,1);assert.ok(Math.abs(last.duration-duration)<.00004);
 pcm.set(kind,[last.getChannelData(0),last.getChannelData(1)]);
 let peak=0,power=0;for(let c=0;c<2;c++)for(const v of last.getChannelData(c)){assert.ok(Number.isFinite(v));peak=Math.max(peak,Math.abs(v));power+=v*v;}
 assert.ok(peak>0 && peak<=.650001);rows.push({kind,duration,peak:+peak.toFixed(4),rms:+Math.sqrt(power/(last.length*2)).toFixed(4)});sound.stop();assert.equal(sound.active,0);
}
assert.equal(sound.play('invalid'),false);
assert.equal(sound.play('flight'),true);box.S.set.sound=false;box.document.dispatchEvent(new Event('click'));assert.equal(sound.active,0);
assert.equal(sound.play('safe'),false);box.S.set.sound=true;
ctx.state='suspended';assert.equal(sound.play('launch'),false);assert.equal(sound.active,0);
ctx.state='running';assert.equal(sound.active,0);
assert.equal(sound.play('landing'),true);box.S.set.master=0;box.document.dispatchEvent(new Event('input'));assert.equal(sound.active,0);
console.log('PASS: cue PCM/headroom/durations, shared preparation cache, preparation cancellation, stop/disconnect, mute, volume, suspended context, no deferred replay');

(async()=>{
 const wav=fs.readFileSync('web/pc-firebase/audio/munage-bank.wav');
 async function load(fetch){
  const scope={...box,window:new EventTarget(),document:new EventTarget(),S:{set:{sound:true,master:100,sfxVol:100}},fetch};
  vm.createContext(scope);vm.runInContext(fs.readFileSync('web/pc-firebase/js/munage-audio.js','utf8'),scope);
  await new Promise(setImmediate);
  return scope.window.MunageAudio.create();
 }
 const fromBank=await load(async()=>({ok:true,arrayBuffer:async()=>wav.buffer.slice(wav.byteOffset,wav.byteOffset+wav.byteLength)}));
 for(const [kind,original] of pcm){
  assert.equal(fromBank.play(kind),true);
  for(let c=0;c<2;c++)for(let i=0;i<last.length;i++)assert.equal(last.getChannelData(c)[i],Math.round(original[c][i]*32768)/32768 || 0,`${kind} PCM at ${c}:${i}`);
  fromBank.stop();
 }
 for(const fetch of [async()=>{throw Error('offline')},async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(44)})]){
  const fallback=await load(fetch);assert.equal(fallback.play('shock'),true);
  assert.deepEqual(last.getChannelData(0),pcm.get('shock')[0]);fallback.stop();
 }
 console.log('PASS: 16 cached WAV cues match synthesized PCM at 16-bit precision; unavailable/invalid bank falls back without deferred playback');
})().catch(e=>{console.error(e);process.exitCode=1});
