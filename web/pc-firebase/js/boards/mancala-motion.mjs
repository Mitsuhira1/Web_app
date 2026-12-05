// Visual positions and timing only. The match view supplies the authoritative result.
export const wells = Array.from({length:14}, (_, i) => {
  const store = i === 6 || i === 13;
  return {
    x: store ? (i === 6 ? 5.30 : -5.30) : ((i < 6 ? i : 12-i)-2.5)*1.47,
    z: store ? 0 : i < 6 ? 1.42 : -1.42,
    rx: store ? .69 : .65, rz: store ? 2.65 : 1.12, store
  };
});

function slot(i,k) {
  const w=wells[i];
  let dx,dz,level;
  if(w.store) {
    const ix=[6,9,4,7,8,5,10,3,2,11,0,13,12,1][k%14];
    dx=((ix%2)-.5)*.36;
    dz=(Math.floor(ix/2)-3)*.60+Math.sin(ix*3.7)*.05;
    level=Math.floor(k/14);
  } else {
    const ix=k%7, a=ix*Math.PI/3+i*1.24+Math.floor(k/7)*.47+Math.sin(i*3+k)*.12;
    dx=ix===6?0:.34*Math.cos(a);
    dz=(ix===6?0:.62*Math.sin(a))+.10*Math.sin(i*3+.2)+.06*Math.cos(k*6.91);
    level=Math.floor(k/7);
  }
  const r2=(dx/w.rx)**2+(dz/w.rz)**2;
  return {x:w.x+dx,y:.798-.47*Math.sqrt(Math.max(0,1-r2))+level*.17,z:w.z+dz};
}

export function deal(pits) {
  let id=0;
  return pits.map(n=>Array.from({length:n},()=>id++));
}

export function restPositions(layout) {
  const positions=[];
  layout.forEach((ids,i)=>ids.forEach((id,k)=>{positions[id]=slot(i,k);}));
  return positions;
}

export function planMove(layout, board) {
  const source=board.last;
  if (!layout[source]?.length || wells[source].store) return null;
  const pits=layout.map(ids=>ids.slice()), own=source<6?6:13, other=19-own;
  const origins=restPositions(layout), paths=origins.map(()=>[]), events=[], sounds=[];
  const hand=pits[source].splice(0);
  function leg(id,t,ms,to,arc,roll){
    const path=paths[id], from=path.at(-1)?.to || origins[id];
    path.push({t,ms,from,to,arc,roll});
  }
  function count(t,i,n){events.push({t,i,n});}
  hand.forEach((id,k)=>{
    const p=origins[id];
    leg(id,Math.min(k*18,125),350,{x:p.x+(k%3-1)*.07,y:1.43+.035*(k%12),z:p.z-.02},.05,.24);
  });
  count(200,source,0);
  let t=520, pit=source;
  const beat=Math.min(430,Math.max(190,4300/hand.length));
  hand.forEach((id,k)=>{
    do {pit=(pit+1)%14;} while(pit===other);
    const w=wells[pit], travel=beat*.58, drop=beat*.79;
    for(let j=k;j<hand.length;j++){
      leg(hand[j],t,travel,{x:w.x+.17*Math.cos(j*2.4),y:1.41+.045*((j-k)%12),z:w.z-.14+.19*Math.sin(j*2.4)},.13,.16);
    }
    leg(id,t+travel,drop,slot(pit,pits[pit].length),.03,.8);
    pits[pit].push(id);
    count(t+travel+drop,pit,pits[pit].length);
    sounds.push({t:t+travel+drop,name:"MANCALA_DROP"});
    t+=beat;
  });
  t+=320;
  function collect(from,store,capture=false){
    const ids=pits[from].splice(0);
    ids.forEach((id,k)=>{
      leg(id,t,790,slot(store,pits[store].length),1.42+k*.018,1.8);
      pits[store].push(id);
      count(t+60,from,ids.length-k-1);
      count(t+790,store,pits[store].length);
      if(!capture) sounds.push({t:t+790,name:"MANCALA_DROP"});
      t+=62;
    });
  }
  if(board.captured>0){
    if(wells[pit].store || pits[pit].length+pits[12-pit].length!==board.captured) return null;
    sounds.push({t:t+790,name:"MANCALA_CAPTURE"});
    collect(pit,own,true);collect(12-pit,own,true);t+=850;
  }
  if(board.pits.every((n,i)=>wells[i].store || n===0)){
    for(let i=0;i<14;i++) if(!wells[i].store) collect(i,i<6?6:13);
  }
  if(!pits.every((ids,i)=>ids.length===board.pits[i]))return null;
  events.sort((a,b)=>a.t-b.t);
  return {pits, origins, paths, events, sounds, initial:layout.map(ids=>ids.length), duration:events.at(-1).t+200};
}

export function pose(origin,path,t) {
  let x=origin.x,y=origin.y,z=origin.z,angle=0;
  for(const f of path){
    if(t<f.t)break;
    const u=Math.min(1,(t-f.t)/f.ms),v=u*u*(3-2*u);
    x=f.from.x+(f.to.x-f.from.x)*v;
    y=f.from.y+(f.to.y-f.from.y)*v+4*u*(1-u)*f.arc;
    z=f.from.z+(f.to.z-f.from.z)*v;
    angle+=f.roll*v;
    if(u<1)break;
    const dt=t-f.t-f.ms;
    if(f.to.y<1&&dt<200)y+=.077*Math.sin(Math.PI*dt/200)*(1-dt/200);
  }
  return {x,y,z,angle};
}

// Restore the colours (not just counts) after undo, resume or a spectator joining.
// Replay public moves through the same rules engine; the displayed match is untouched.
export function restoreLayout(core, board, moves){
  const seeds=board.pits.reduce((sum,n)=>sum+n,0)/12;
  const handle=core.newMatch('mancala','seeds='+seeds,'1','0,1','normal');
  try{
    let layout=deal(JSON.parse(core.viewJson(handle,0)).board.pits);
    for(const mv of moves){
      if(!core.playMove(handle,mv))return null;
      const step=planMove(layout,JSON.parse(core.viewJson(handle,0)).board);
      if(!step)return null;
      layout=step.pits;
    }
    return layout.every((ids,i)=>ids.length===board.pits[i])?layout:null;
  }finally{core.dropMatch(handle);}
}
