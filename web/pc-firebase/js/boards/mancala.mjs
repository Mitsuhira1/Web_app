import {wells,deal,restPositions,planMove,pose,restoreLayout} from './mancala-motion.mjs';

const W=1250,H=674,margin=50;
let table=null, assets=null, loading=null;
const fallback=window.RENDER.mancala;

function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
async function loadArt(){
  const images=await Promise.all(['board','stones'].map(async name=>{
    const image=new Image();
    image.src=new URL('../../assets/mancala/'+name+'.webp',import.meta.url).href;
    await image.decode();
    return image;
  }));
  assets={board:images[0],stones:images[1]};
}

function paintStone(ctx,layer,lens,pen,id,p){
  const lift=Math.max(0,p.y-.34),x=W/2+p.x*100,y=H/2+p.z*100-3*lift;
  const r=19.8*(1+.06*Math.sin(id*3.41))*(1+.075*lift),blur=1.23+lift*.46;
  ctx.save();
  ctx.translate(x+1.9+lift*16,y+3.4+lift*24);ctx.scale(r*blur,r*.93*blur);
  const shadow=ctx.createRadialGradient(0,0,.12,0,0,1.13);
  shadow.addColorStop(0,'rgba(75,42,15,'+(.46/(1+lift))+')');
  shadow.addColorStop(.65,'rgba(68,40,14,.19)');shadow.addColorStop(1,'rgba(71,43,17,0)');
  ctx.fillStyle=shadow;ctx.fillRect(-1.13,-1.13,2.26,2.26);ctx.restore();
  const sample=r*.85;
  pen.drawImage(layer,x+margin-sample,y+margin-sample,sample*2,sample*2,0,0,64,64);
  ctx.save();ctx.translate(x,y);ctx.rotate(.11*Math.sin(id*1.73+(p.angle||0)));ctx.scale(1,.95);
  ctx.beginPath();ctx.arc(0,0,r*.96,0,2*Math.PI);ctx.clip();
  ctx.drawImage(lens,-r,-r,2*r,2*r);
  const glow=ctx.createLinearGradient(-r,-r,r,r);
  glow.addColorStop(0,'rgba(255,255,239,.48)');glow.addColorStop(.45,'rgba(255,255,255,.07)');
  glow.addColorStop(.72,'rgba(67,46,55,.13)');glow.addColorStop(1,'rgba(255,250,225,.52)');
  ctx.fillStyle=glow;ctx.fillRect(-r,-r,2*r,2*r);
  ctx.drawImage(assets.stones,id%12*96,Math.floor(id/12)*96,96,96,-r,-r,r*2,r*2);
  ctx.restore();
}

function createTable(key){
  const root=document.createElement('div');root.className='mancala-live';
  root.setAttribute('role','group');root.setAttribute('aria-label','マンカラの盤');
  const output=canvas(1,1);output.setAttribute('aria-hidden','true');root.append(output);
  const buttons=wells.map((w,i)=>{
    if(w.store)return null;
    const b=document.createElement('button');
    b.type='button';b.className='mancala-pocket';b.dataset.pit=i;root.append(b);return b;
  });
  const layer=canvas(W+2*margin,H+2*margin),base=canvas(layer.width,layer.height),lens=canvas(64,64);
  const pen=lens.getContext('2d',{willReadFrequently:true});
  const g=layer.getContext('2d',{willReadFrequently:true}),still=base.getContext('2d',{willReadFrequently:true}),screen=output.getContext('2d');
  const observer=new ResizeObserver(resize);
  let api,board,layout,rest,animation,angle=0,scale=1,width=0,height=0,dpr=1,frameId=0,started=0,msPerMs=1,soundIndex=0;
  let flip=false,targetFlip=false,turn=-1,move=-1,legal=new Set(),canPlay=false;

  function resize(){
    width=root.clientWidth;height=root.clientHeight;
    if(!width||!height)return;
    dpr=Math.min(devicePixelRatio||1,2)*(root.getBoundingClientRect().width/root.offsetWidth||1);
    const w=Math.round(width*dpr),h=Math.round(height*dpr);
    if(output.width!==w||output.height!==h){output.width=w;output.height=h;}
    const portrait=width<650&&height>width*1.12;
    angle=(portrait?Math.PI/2:0)+(flip?Math.PI:0);
    scale=Math.min(width/((portrait?H:W)+54),height/((portrait?W:H)+52));
    buttons.forEach((b,i)=>{
      if(!b)return;
      const {x,z,rx,rz}=wells[i],c=Math.cos(angle),s=Math.sin(angle);
      b.style.left=(width/2+100*scale*(c*x-s*z))+'px';
      b.style.top=(height/2+100*scale*(s*x+c*z))+'px';
      b.style.width=200*scale*(portrait?rz:rx)+'px';b.style.height=200*scale*(portrait?rx:rz)+'px';
      b.style.borderRadius=44*scale+'px';
    });
    draw();
  }

  function controls(){
    root.dataset.ready=String(canPlay);
    root.classList.toggle('show-hints',!!api.hints);
    buttons.forEach((b,i)=>{
      if(!b)return;
      b.disabled=!!animation||!canPlay||!legal.has(i);
      b.classList.toggle('last',i===board.last&&!animation);
      b.setAttribute('aria-label',(i<6?'先手':'後手')+'の穴'+(i%7+1)+'、石'+board.pits[i]+'個');
    });
  }
  function prepareBase(){
    still.setTransform(1,0,0,1,0,0);still.clearRect(0,0,base.width,base.height);still.drawImage(assets.board,0,0);
    still.translate(margin,margin);
    const ids=rest.map((_,id)=>id).filter(id=>!animation?.paths[id].length);
    ids.sort((a,b)=>rest[a].y-rest[b].y||rest[a].z-rest[b].z);
    for(const id of ids)paintStone(still,base,lens,pen,id,rest[id]);
  }
  function draw(){
    if(!layout||!width||!height)return;
    let counts=board.pits;
    if(animation){
      const elapsed=(performance.now()-started)/msPerMs;
      if(elapsed>=animation.duration||document.hidden){
        animation=null;rest=restPositions(layout);flip=targetFlip;
        prepareBase();controls();resize();return;
      }
      g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,layer.width,layer.height);g.drawImage(base,0,0);g.translate(margin,margin);
      const moving=[];
      animation.paths.forEach((path,id)=>{
        if(path.length)moving.push({id,p:pose(animation.origins[id],path,elapsed)});
      });
      moving.sort((a,b)=>a.p.y-b.p.y||a.p.z-b.p.z);
      for(const {id,p} of moving)paintStone(g,layer,lens,pen,id,p);
      counts=animation.initial.slice();
      for(const e of animation.events){if(e.t>elapsed)break;counts[e.i]=e.n;}
      // A late frame may cross multiple impacts. Only play a recent landing once.
      let last=null;
      while(soundIndex<animation.sounds.length&&animation.sounds[soundIndex].t<=elapsed)last=animation.sounds[soundIndex++];
      if(last && (elapsed-last.t)*msPerMs<90)api.sfx(last.name);
      if(!frameId)frameId=requestAnimationFrame(()=>{frameId=0;draw();});
    }
    screen.setTransform(dpr,0,0,dpr,0,0);screen.clearRect(0,0,width,height);
    screen.translate(width/2,height/2);screen.rotate(angle);screen.scale(scale,scale);
    screen.drawImage(animation?layer:base,-W/2-margin,-H/2-margin);
    screen.font='600 21px system-ui,sans-serif';screen.textAlign='center';screen.textBaseline='middle';screen.fillStyle='#684827';
    wells.forEach((w,i)=>{
      if(!counts[i])return;
      screen.save();screen.translate(w.x*100,(w.store?2.87:w.z+Math.sign(w.z)*1.36)*100);
      screen.rotate(-angle);screen.fillText(counts[i],0,0);screen.restore();
    });
    const scores=document.querySelectorAll('#strip .pl .num');
    if(scores.length===2){
      scores.forEach((el,i)=>{const value=String(counts[i?13:6]);if(el.textContent!==value)el.textContent=value;});
    }
  }

  function update(next,A){
    api=A;
    const wrap=document.getElementById('boardwrap');
    if(root.parentNode!==wrap){
      A.board('',d=>{
        const i=Number(d.pit);
        if(!animation&&canPlay&&legal.has(i))api.play(i);
      });
      wrap.append(root);observer.observe(root);
    }
    legal=new Set(A.view.legal);
    canPlay=!!(A.view.human&&!A.view.outcome&&!busy&&!A.remoteTurn);
    targetFlip=A.mySeat===1;
    const reduced=A.reduce||matchMedia('(prefers-reduced-motion: reduce)').matches;
    const changed=!board||move!==A.view.moves||!board.pits.every((n,i)=>n===next.pits[i]);
    const wasAnimating=!!animation;
    let recover=false;
    if(changed){
      const consecutive=layout && move+1===A.view.moves && turn===(next.last<6?0:1);
      const plan=consecutive?planMove(layout,next):null;
      recover=!plan && A.view.moves>0;
      layout=plan?.pits||deal(next.pits);
      animation=plan&&!reduced&&!document.hidden?plan:null;
      if(animation){
        started=performance.now();msPerMs=A.speed;soundIndex=0;
        A.anim(plan.duration);
      }
    }else if(reduced||document.hidden){animation=null;}
    board=next;turn=next.turn;move=A.view.moves;
    if(!animation)flip=targetFlip;
    if(changed||(wasAnimating&&!animation)){
      rest=animation?animation.origins:restPositions(layout);
      prepareBase();
    }
    // The renderer emits the individual landings. Reduced motion keeps one short cue.
    if(!reduced)A.land(-1);
    controls();resize();
    if(recover)recoverColours(move,A,next);
  }
  async function recoverColours(expected,A,expectedBoard){
    const history=A.isOnline ? mainCore.onlineMovesFrom(A.handle,0) : await A.call('onlineMovesFrom',A.handle,0);
    await coreReady;
    if(table?.key!==key || move!==expected || board!==expectedBoard || !history)return;
    const restored=restoreLayout(mainCore,expectedBoard,history.split(',').map(Number));
    if(restored){
      layout=restored;rest=restPositions(layout);prepareBase();draw();
    }
  }
  function quiet(){if(document.hidden&&animation)draw();}
  document.addEventListener('visibilitychange',quiet);
  return {key,update,dispose(){
    cancelAnimationFrame(frameId);observer.disconnect();document.removeEventListener('visibilitychange',quiet);
    root.remove();
  }};
}

function leave(){table?.dispose();table=null;}
// 立体(t3-mancala.mjs)が使えない時の、絵の盤
const flat=function(board,A){
  if(!assets){
    if(!loading){
      loading=loadArt().then(()=>{
        if(S.screen==='play'&&cur?.id==='mancala')drawPlay(true);
      }).catch(()=>{loading=null;});
    }
    fallback(board,A);return;
  }
  if(table?.key!==token){leave();table=createTable(token);}
  window.BOARDKIT.pair(A,'先手','#7B5233','後手','#B98F4C',[board.pits[6],board.pits[13]]);
  table.update(board,A);
};
window.RENDER.mancala=window.T3D?T3D.wrap('mancala',flat):flat;
window.RENDER.mancala.leave=leave;
