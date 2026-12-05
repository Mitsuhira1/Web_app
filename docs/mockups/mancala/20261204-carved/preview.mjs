import {mount} from './scene.mjs';
const host=document.querySelector('#mancala-model');
const status=document.querySelector('#status'), seats=[...document.querySelectorAll('#strip .pl')];
const count=document.querySelector('#sidenote .num');
const model=mount(host,(msg,pits,t)=>{
  status.textContent=msg;
  seats[0].querySelector('.num').textContent=pits[6];
  seats[1].querySelector('.num').textContent=pits[13];
  const second=msg==='相手の番です';
  seats.forEach((el,i)=>el.classList.toggle('turn',i===Number(second)));
  count.textContent=8+(t>=.9?1:0)+(t>=5.47?1:0);
});
let clock=performance.now(), pos=0, raf;
function seek(t){cancelAnimationFrame(raf);pos=t;model.frame(t);}
function tick(now){pos=(now-clock)/1000;model.frame(Math.min(pos,model.duration));if(pos<model.duration)raf=requestAnimationFrame(tick);}
function replay(){cancelAnimationFrame(raf);clock=performance.now();tick(clock);}
host.setAttribute('role','button');host.setAttribute('aria-label','石を配る見本をもう一度再生');host.tabIndex=0;
const audio=new Audio('./stone-sound.m4a');
audio.preload='none';
function replayWithSound(){audio.currentTime=0;audio.play().catch(()=>{});replay();}
host.addEventListener('click', replayWithSound);
document.addEventListener('visibilitychange',()=>{if(document.hidden){audio.pause();cancelAnimationFrame(raf);}});
host.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();replayWithSound();}});
new ResizeObserver(()=>{model.resize();model.frame(Math.min(pos,model.duration));}).observe(host);
window.mancalaSample={seek,replay,duration:model.duration};
if(matchMedia('(prefers-reduced-motion: reduce)').matches)seek(0);else replay();
