import {Vector3} from '../../../../web/pc-firebase/js/vendor/three.module.js';

const tau = Math.PI * 2;
const clamp = t => Math.max(0, Math.min(1, t));
const ease = t => t * t * (3 - 2 * t);
const start = [6,4,0,0,3,7,3,6,0,0,0,8,8,3];
const store = i => i === 6 || i === 13;
const wells = start.map((_, i) => ({
  x: store(i) ? (i === 6 ? 5.30 : -5.30) : ((i < 6 ? i : 12-i)-2.5)*1.47,
  z: store(i) ? 0 : i < 6 ? 1.42 : -1.42,
  rx: store(i) ? .69 : .65, rz: store(i) ? 2.65 : 1.12
}));

// Sample from a legal game, moves 9 and 10. Keep an identity for every stone in flight.
function slot(i,k) {
  const w=wells[i];
  let dx,dz,level;
  if(store(i)) {
    const ix=[6,9,4,7,8,5,10,3,2,11,0,13,12,1][k%14];
    dx=((ix%2)-.5)*.36; dz=(Math.floor(ix/2)-3)*.60+Math.sin(ix*3.7)*.05; level=Math.floor(k/14);
  } else {
    const ix=k%7, a=ix*tau/6+i*1.24+Math.floor(k/7)*.47+Math.sin(i*3+k)*.12;
    dx=ix===6?0:.34*Math.cos(a); dz=(ix===6?0:.62*Math.sin(a))+.10*Math.sin(i*3+.2)+.06*Math.cos(k*6.91); level=Math.floor(k/7);
  }
  const r2=(dx/w.rx)**2+(dz/w.rz)**2;
  return new Vector3(w.x+dx,.68-.47*Math.sqrt(Math.max(0,1-r2))+.118+level*.17,w.z+dz);
}

function choreography() {
  const ids=[], changes=[], status=[];
  const pits=start.map((n,i)=>Array.from({length:n},(_,k)=>{const id=ids.length;ids.push({origin:slot(i,k),path:[]});return id;}));
  function leg(id,t,len,a,b,arc,roll=1) {
    ids[id].path.push({t,len,a,b,arc,roll});
  }
  function state(t,msg) { status.push({t,msg}); }
  function sprinkle(source,t) {
    let current=source;
    const handful=pits[source].splice(0);
    const carried=handful.map((id,k)=>{
      const p=slot(source,k);
      const above=new Vector3(p.x+(k%3-1)*.07,1.43+.035*k,p.z-.02);
      leg(id,t+.018*k,.35,p,above,.05,.24);
      return above;
    });
    changes.push({t:t+.20,i:source,n:0});
    let travel=t+.52;
    for(let k=0;k<handful.length;k++) {
      current=(current+1)%14;
      if(current===13) current=0;
      const w=wells[current];
      for(let j=k;j<handful.length;j++){
        const hover=new Vector3(w.x+.17*Math.cos(j*2.4),1.41+(j-k)*.045,w.z-.14+.19*Math.sin(j*2.4));
        leg(handful[j],travel,.25,carried[j],hover,.13,.16);carried[j]=hover;
      }
      const id=handful[k],land=slot(current,pits[current].length);
      leg(id,travel+.25,.34,carried[k],land,.03,.8);
      pits[current].push(id); changes.push({t:travel+.57,i:current,n:pits[current].length});
      travel+=.43;
    }
    return {last:current, end:travel+.27};
  }
  state(0,'あなたの番です');
  let first=sprinkle(0,.9);
  state(first.end,'倉に入りました。もう1回まけます');
  let second=sprinkle(5,first.end+1.2);
  state(first.end+1.2,'石を配っています');
  const opp=12-second.last;
  const pile=[second.last,opp].flatMap(i=>pits[i].splice(0).map((id,k)=>({id,i,k})));
  state(second.end+.28,'10個の石を横取り');
  pile.forEach(({id,i,k},j)=>{
    const t=second.end+.45+j*.065, land=slot(6,pits[6].length);
    leg(id,t,.8,slot(i,k),land,1.42+j*.021,1.8);
    pits[6].push(id); changes.push({t:t+.06,i,n:pile.filter(p=>p.i===i).length-k-1},{t:t+.8,i:6,n:pits[6].length});
  });
  const end=second.end+2.5; state(end-.08,'相手の番です');
  return {ids,changes:changes.sort((a,b)=>a.t-b.t),status,end:end+1.1};
}

// Orthographic table, in hundredths of a board unit. Bake the timber and the depth
// of the routed pockets once. The optical and moving layers use the same plane.
const W=1250,H=674, cx=W/2,cy=H/2;
const pos=(x,z)=>[cx+x*100,cy+z*100];
const ink=['#48bada','#f78240','#76d442','#c27fe0','#f7cb32','#f075bc'];
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function round(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
const mix=(a,b,t)=>a+(b-a)*t;
function hash(x,y){let n=Math.imul(x,374761393)+Math.imul(y,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y),a=ease(x-i),b=ease(y-j);
  return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b);
}
function makeBoard(){
  const board=canvas(W,H),ctx=board.getContext('2d'), picture=ctx.createImageData(W,H);
  const cavities=wells.map((w,i)=>({x:cx+w.x*100,y:cy+w.z*100,rx:w.rx*100,ry:w.rz*100,r:store(i)?47:44}));
  for(let y=0;y<H;y++){
    for(let x=0;x<W;x++){
      const n=(x+y*W)*4;
      const edge=Math.min(x,W-1-x,y,H-1-y);
      const corner=18-Math.hypot(Math.max(18-Math.min(x,W-1-x),0),Math.max(18-Math.min(y,H-1-y),0));
      if(corner<0)continue;
      const wave=13*noise(x*.003,y*.009)+7*Math.sin(x*.0033+y*.015);
      const yy=y+wave;
      let light=.95+.11*(1-x/W)-.035*y/H;
      let grain=11*(noise(x*.007,yy*.037)-.5)+6*(noise(x*.018,yy*.39)-.5)
        +2.6*Math.sin(yy*.75+x*.007)+2.1*(hash(x,y)-.5);
      // A narrow rounded lip at the edge catches the window light.
      const lip=Math.min(edge,corner);
      light+=.15*Math.exp(-Math.pow((lip-4)/2.3,2))-.25*Math.exp(-lip/2.4);
      const grainColor=[224,186,121];
      if(edge<9)grainColor.splice(0,3,160,107,60);
      const nearest=(Math.abs(x-cx)>454 ? (x>cx?6:13) :
        (y<cy?12-Math.max(0,Math.min(5,Math.round((x-cx)/147+2.5))):Math.max(0,Math.min(5,Math.round((x-cx)/147+2.5)))));
      const w=cavities[nearest],dx=x-w.x,dy=y-w.y;
      const qx=Math.abs(dx)-w.rx+w.r,qy=Math.abs(dy)-w.ry+w.r;
      const ax=Math.max(qx,0),ay=Math.max(qy,0),l=Math.hypot(ax,ay);
      const sd=l+Math.min(Math.max(qx,qy),0)-w.r;
      if(sd<4){
        const nx=(l?ax/l:qx>qy?1:0)*Math.sign(dx),ny=(l?ay/l:qy>=qx?1:0)*Math.sign(dy);
        const facing=(nx*.58+ny*.82);
        if(sd>=-3){
          light*=.92+.22*facing+.15*Math.exp(-((sd-.5)**2)/2);
          grainColor.splice(0,3,226,179,99);
        }else{
          const depth=-sd-3;
          const curve=Math.exp(-depth/8), occlusion=Math.exp(-depth/(10+8*Math.max(0,-facing)));
          light*=.95-.19*curve+.34*facing*curve-.26*occlusion;
          grain+=3*Math.sin((yy+7*facing*curve)*.37+x*.005);
        }
      }
      for(let ch=0;ch<3;ch++)picture.data[n+ch]=grainColor[ch]*light+grain;
      picture.data[n+3]=255*clamp(corner+.5);
    }
  }
  ctx.putImageData(picture,0,0);
  // Two continuous slim inlay strips frame the long edges of the board.
  for(const y of [25,H-25]){
    ctx.save();ctx.translate(0,y);
    ctx.strokeStyle='#89613e';ctx.lineWidth=1.4;
    for(const d of [-8,8]){ctx.beginPath();ctx.moveTo(26,d);ctx.lineTo(W-26,d);ctx.stroke();}
    for(let x=29;x<W-40;x+=27){
      ctx.fillStyle=y>H/2?'#6b7374':'#a97043';ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+9,-5);
      ctx.lineTo(x+18,0);ctx.lineTo(x+9,5);ctx.closePath();ctx.fill();
      ctx.fillStyle='#eacd95';ctx.fillRect(x+8,-1,3,2);
    }
    ctx.restore();
  }
  return board;
}

// Transparent glass uses the actual pocket colour underneath each stone, tinted
// by its optical thickness. Add the window highlights and reflected lower rim
// separately so the wood is still visible through the body.
function glass(color,seed){
  const size=96, c=canvas(size,size), g=c.getContext('2d'), image=g.createImageData(size,size);
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=(x+.5-size/2)/(size/2-1), v=(y+.5-size/2)/(size/2-1);
    const rr=u*u+v*v;if(rr>=1)continue;
    const z=Math.sqrt(1-rr),r=Math.sqrt(rr),n=4*(y*size+x);
    const a=Math.atan2(v,u), frost=.96+.025*Math.sin(a*3+seed);
    const rim=Math.exp(-(((r-.86)/.09)**2));
    const crescent=rim*Math.max(0,.35+.65*Math.cos(a-.85));
    const inner=Math.exp(-(((r-.74)/.12)**2))*(.5+.5*Math.cos(a+.9));
    const gleam=Math.exp(-(((u+.34)/.16)**2+((v+.45)/.096)**2)*1.8);
    const glint=Math.exp(-(((u+.14)/.063)**2+((v+.51)/.057)**2));
    const reflected=Math.exp(-(((u-.46)/.065)**2+((v-.29)/.16)**2));
    const shine=clamp(1.3*gleam+glint+.68*reflected+.56*crescent);
    const alpha=clamp(.40+.32*z+.20*rim+.35*shine);
    for(let k=0;k<3;k++){
      const body=rgb[k]*(.70+.30*z-.52*inner-.20*rim)*frost;
      image.data[n+k]=mix(body,255,shine)+25*crescent;
    }
    image.data[n+3]=255*alpha*clamp((1-r)*46);
  }
  g.putImageData(image,0,0);
  // Small air inclusions are inside the body, not painted on its outline.
  for(let i=0;i<3;i++){
    const x=29+hash(seed,i)*36,y=27+hash(i,seed)*40;
    g.strokeStyle='rgba(255,255,250,.40)';g.lineWidth=.8;
    g.beginPath();g.arc(x,y,.8+hash(seed+i,i)*1.25,.2,4.8);g.stroke();
  }
  return c;
}

export function mount(host,onState){
  const surface=canvas(1,1),ctx=surface.getContext('2d');
  host.append(surface);
  const board=makeBoard(),layer=canvas(W+100,H+100),g=layer.getContext('2d');
  const lens=canvas(64,64),lg=lens.getContext('2d');
  const plan=choreography(), pebbles=plan.ids.map((_,i)=>glass(ink[(i*17+Math.floor(i/3))%ink.length],i));
  let portrait=false,scale=1,width,height;
  function resize(){
    const rect=host.getBoundingClientRect();width=rect.width;height=rect.height;
    const dpr=Math.min(devicePixelRatio||1,2);
    surface.width=Math.round(width*dpr);surface.height=Math.round(height*dpr);
    portrait=width<650&&height>width*1.12;
    scale=Math.min(width/((portrait?H:W)+54),height/((portrait?W:H)+52));
    ctx.setTransform(dpr,0,0,dpr,0,0);
  }
  function paintStone(g,s){
    const {x,y,id,lift,angle}=s;
    const r=19.8*(1+.06*Math.sin(id*3.41))*(1+.075*lift);
    // The displaced shadow and change of apparent size reveal height even in plan view.
    const sx=x+1.9+lift*16,sy=y+3.4+lift*24,blur=1.23+lift*.46;
    g.save();g.translate(sx,sy);g.scale(r*blur,r*.93*blur);
    const shadow=g.createRadialGradient(0,0,.12,0,0,1.13);
    shadow.addColorStop(0,'rgba(75,42,15,'+(.46/(1+lift)) +')');shadow.addColorStop(.65,'rgba(68,40,14,.19)');shadow.addColorStop(1,'rgba(71,43,17,0)');
    g.fillStyle=shadow;g.fillRect(-1.13,-1.13,2.26,2.26);g.restore();
    // Sample the drawn substrate (including lower stones) before drawing this lens.
    const sample=r*.85;
    lg.drawImage(layer,x+50-sample,y+50-sample,sample*2,sample*2,0,0,64,64);
    g.save();g.translate(x,y);g.rotate(.11*Math.sin(angle));g.scale(1,.95);
    g.beginPath();g.arc(0,0,r*.96,0,tau);g.clip();
    g.drawImage(lens,-r,-r,2*r,2*r);
    const reflection=g.createLinearGradient(-r,-r,r,r);
    reflection.addColorStop(0,'rgba(255,255,239,.48)');reflection.addColorStop(.45,'rgba(255,255,255,.07)');reflection.addColorStop(.72,'rgba(67,46,55,.13)');reflection.addColorStop(1,'rgba(255,250,225,.52)');
    g.fillStyle=reflection;g.fillRect(-r,-r,2*r,2*r);
    g.drawImage(pebbles[id],-r,-r,r*2,r*2);g.restore();
  }
  function frame(t){
    if(!width)return;
    const pits=start.slice();
    for(const c of plan.changes){if(t<c.t)break;pits[c.i]=c.n;}
    g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,layer.width,layer.height);g.translate(50,50);
    g.save();g.shadowColor='rgba(74,45,19,.27)';g.shadowBlur=13;g.shadowOffsetY=9;
    round(g,0,3,W,H,18);g.fillStyle='#835b32';g.fill();g.restore();
    g.drawImage(board,0,0);
    const drawn=plan.ids.map(({origin,path},id)=>{
      let p=origin.clone(),spin=id*1.73;
      for(const f of path){
        if(t<f.t)break;
        const u=clamp((t-f.t)/f.len),v=ease(u);
        p.lerpVectors(f.a,f.b,v);p.y+=4*u*(1-u)*f.arc;spin+=v*f.roll;
        if(u<1)break;
        const dt=t-f.t-f.len;
        if(f.b.y<1&&dt<.20)p.y+=.077*Math.sin(Math.PI*dt/.20)*(1-dt/.20);
      }
      const lift=Math.max(0,p.y-.34),[x,y]=pos(p.x,p.z);
      return {id,x,y:y-3*lift,lift,angle:spin,altitude:p.y};
    }).sort((a,b)=>a.altitude-b.altitude||a.y-b.y);
    for(const stone of drawn)paintStone(g,stone);
    g.font='600 21px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';
    wells.forEach((w,i)=>{
      if(!pits[i])return;
      const [x,y]=pos(w.x,store(i)?2.87:w.z+Math.sign(w.z)*1.36);
      g.save();g.translate(x,y);if(portrait)g.rotate(-Math.PI/2);
      g.fillStyle='#684827';g.fillText(pits[i],0,0);g.restore();
    });
    ctx.clearRect(0,0,width,height);ctx.save();ctx.translate(width/2,height/2);if(portrait)ctx.rotate(Math.PI/2);
    ctx.scale(scale,scale);ctx.drawImage(layer,-cx-50,-cy-50);ctx.restore();
    onState?.(plan.status.filter(s=>s.t<=t).at(-1).msg,pits,t);
  }
  resize();return {frame,resize,duration:plan.end};
}
