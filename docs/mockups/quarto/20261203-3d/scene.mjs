import * as THREE from './vendor/three.module.js';

// Preview only. All sixteen pieces retain the core's bit encoding.
export function mount(host) {
 const scene=new THREE.Scene();
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,powerPreference:'high-performance'});
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
 renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.VSMShadowMap;
 renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.15;
 host.append(renderer.domElement); renderer.domElement.style.cssText='display:block;width:100%;height:100%;touch-action:none;cursor:grab';
 const camera=new THREE.PerspectiveCamera(36,1,.1,100);
 const target=new THREE.Vector3(.25,.25,.2);
 const key=new THREE.DirectionalLight(0xffedcf,3.6);key.position.set(-4,10,5); key.castShadow=true;
 Object.assign(key.shadow.camera,{left:-9,right:9,top:8,bottom:-8,near:1,far:30});key.shadow.mapSize.set(1024,1024);key.shadow.normalBias=.025;key.shadow.bias=-.00015;key.shadow.radius=4;key.shadow.blurSamples=8;scene.add(key);
 scene.add(new THREE.HemisphereLight(0xe0ecff,0x654329,1.5));
 const fill=new THREE.DirectionalLight(0xc0d8ff,.65);fill.position.set(6,4,-5);scene.add(fill);
 // Broad reflected studio windows give satin wood a restrained moving highlight.
 const envScene=new THREE.Scene();envScene.background=new THREE.Color('#bba58a');
 for(const [p,s,c,k] of [[[-4,5,2],[5,5,1],0xffedd0,3],[[5,4,-3],[3,4,1],0xc9dfff,1.2]]){
  const a=new THREE.Mesh(new THREE.PlaneGeometry(s[0],s[1]),new THREE.MeshBasicMaterial({color:c}));a.material.color.multiplyScalar(k);a.position.set(...p);a.lookAt(0,0,0);envScene.add(a);
 }
 const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(envScene,.1).texture;pmrem.dispose();
 function wood(color,vertical=false) {
  const mat=new THREE.MeshPhysicalMaterial({color,roughness:.39,metalness:0,clearcoat:.22,clearcoatRoughness:.42,envMapIntensity:.32});
  mat.onBeforeCompile=shader=>{
   shader.vertexShader='varying vec3 woodP;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nwoodP = position;');
   shader.fragmentShader='varying vec3 woodP;\n'+shader.fragmentShader;
   const coords=vertical?'vec2(woodP.x+woodP.y*.63,woodP.z)':'vec2(woodP.y,woodP.x)';
   shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec2 wp=${coords};
    float flow=wp.x*68.0+sin(wp.y*1.6+wp.x*2.1)*1.3+sin(wp.y*4.1)*.25;
    float g=sin(flow)*.028+sin(flow*2.17+wp.y*.7)*.018+sin(flow*5.3)*.009;
    float pores=pow(max(0.0,sin(flow*1.3)),18.0)*.022;
    diffuseColor.rgb *= 1.0+g-pores;
   `);
  };
  mat.customProgramCacheKey=()=>String(vertical)+color;
  return mat;
 }
 const maple=wood('#e6ba7b',true),walnut=wood('#603923',true),boardMat=wood('#bb884e'),edgeMat=wood('#51301f'),bottomMat=wood('#775135');
 function outline(w,d,r=.25){let s=new THREE.Shape(),x=-w/2,y=-d/2;
  s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+d-r);s.quadraticCurveTo(x+w,y+d,x+w-r,y+d);s.lineTo(x+r,y+d);s.quadraticCurveTo(x,y+d,x,y+d-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s;}
 function extrude(shape,depth,bevel=.035){return new THREE.ExtrudeGeometry(shape,{depth,steps:1,bevelEnabled:true,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3,curveSegments:48});}
 function slab(w,d,h,y,mat,x=0,z=0,r=.25,holes=[]){const shape=outline(w,d,r);for(const [a,b,rad] of holes){const path=new THREE.Path();path.absarc(a,b,rad,0,Math.PI*2,true);shape.holes.push(path);}
  const m=new THREE.Mesh(extrude(shape,h),mat);m.rotation.x=-Math.PI/2;m.position.set(x,y,z);m.receiveShadow=true;m.castShadow=true;scene.add(m);return m;}
 // The top is genuinely perforated: pocket walls, bevels and recessed floors occlude pieces.
 const BX=-1.65, by=.35, spacing=1.4;
 const cells=Array.from({length:16},(_,i)=>new THREE.Vector3(BX+(i%4-1.5)*spacing,.37,(Math.floor(i/4)-1.5)*spacing));
 slab(6.8,6.8,.27,.02,edgeMat,BX,0,.35);
 slab(6.66,6.66,.07,.28,boardMat,BX,0,.32);
 slab(6.50,6.50,.18,.35,boardMat,BX,0,.29,cells.map(p=>[p.x-BX,-p.z,.51]));
 // Thin walnut inlay follows the physical board perimeter.
 const trimShape=outline(6.38,6.38,.28),trimHole=outline(6.34,6.34,.26);trimShape.holes.push(new THREE.Path(trimHole.getPoints(48)));
 const trim=new THREE.Mesh(new THREE.ShapeGeometry(trimShape),new THREE.MeshStandardMaterial({color:0x70462a,roughness:.5}));trim.rotation.x=-Math.PI/2;trim.position.set(BX,.568,0);scene.add(trim);
 const ringMat=new THREE.MeshStandardMaterial({color:0x957147,roughness:.55});
 cells.forEach(p=>{const disk=new THREE.Mesh(new THREE.CylinderGeometry(.505,.505,.025,64),bottomMat);disk.position.set(p.x,.35,p.z);disk.receiveShadow=true;scene.add(disk);});
 // A lower matching rack, not a collection of flat thumbnail pictures.
 const RX=3.8;slab(3.35,4.65,.14,.025,edgeMat,RX,-.3,.23);slab(3.23,4.53,.08,.17,boardMat,RX,-.3,.2);
 const rack=Array.from({length:16},(_,i)=>new THREE.Vector3(RX+(i%4-1.5)*.78,.29,(Math.floor(i/4)-1.5)*1.03-.3));
 rack.forEach(p=>{const m=new THREE.Mesh(new THREE.RingGeometry(.32,.335,48),ringMat);m.rotation.x=-Math.PI/2;m.position.set(p.x,.291,p.z);scene.add(m);});
 const chosen=new THREE.Vector3(RX,.31,3.5);
 slab(1.6,1.6,.12,.035,edgeMat,chosen.x,chosen.z,.23);slab(1.48,1.48,.08,.16,boardMat,chosen.x,chosen.z,.2);
 const selectedRing=new THREE.Mesh(new THREE.RingGeometry(.56,.58,64),new THREE.MeshBasicMaterial({color:0xeac181,transparent:true,opacity:.7,side:THREE.DoubleSide}));selectedRing.rotation.x=-Math.PI/2;selectedRing.position.set(chosen.x,.284,chosen.z);scene.add(selectedRing);
 function piece(id){const square=!!(id&4),hole=!!(id&8),h=id&2?1.28:.76,mat=id&1?walnut:maple;
  const s=square?outline(.62,.62,.055):new THREE.Shape();if(!square)s.absarc(0,0,.335,0,Math.PI*2,false);
  if(hole){const p=new THREE.Path();p.absarc(0,0,.148,0,Math.PI*2,true);s.holes.push(p);}
  const m=new THREE.Mesh(extrude(s,h-.06,.028),mat);m.rotation.x=-Math.PI/2;m.position.y=.03;m.castShadow=true;m.receiveShadow=true;
  const g=new THREE.Group();g.add(m);
  if(hole){const floor=new THREE.Mesh(new THREE.CylinderGeometry(.15,.15,.04,48),id&1?wood('#291b14',true):wood('#987344',true));floor.position.y=h-.29;floor.receiveShadow=true;g.add(floor);}
  // Small foot bevel catches a sliver of reflected light at the contact point.
  g.userData={id,height:h};scene.add(g);return g;
 }
 const pieces=Array.from({length:16},(_,i)=>piece(i));
 const init=new Map([[0,0],[9,2],[6,5],[3,8],[12,10],[5,13]]);
 const positions=pieces.map((p,i)=>init.has(i)?cells[init.get(i)].clone():rack[i].clone());
 // A soft contact shadow remains under a lifted piece and spreads with its height.
 const shadowC=document.createElement('canvas');shadowC.width=shadowC.height=64;const sc=shadowC.getContext('2d');const grad=sc.createRadialGradient(32,32,2,32,32,31);grad.addColorStop(0,'rgba(24,12,4,.5)');grad.addColorStop(.4,'rgba(24,12,4,.24)');grad.addColorStop(1,'rgba(24,12,4,0)');sc.fillStyle=grad;sc.fillRect(0,0,64,64);const shadowTex=new THREE.CanvasTexture(shadowC);
 const shadows=pieces.map(()=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(1.2,1.2),new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,depthWrite:false,opacity:.65}));m.rotation.x=-Math.PI/2;scene.add(m);return m;});
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(200,200),new THREE.ShadowMaterial({color:0x120904,opacity:.28}));floor.rotation.x=-Math.PI/2;floor.position.y=-.04;floor.receiveShadow=true;scene.add(floor);
 let dirty=true; let time=0,playing=true,last=performance.now(),yaw=.24,pitch=.71,drag=false,px=0,py=0;
 const duration=16;
 const ease=t=>{t=THREE.MathUtils.clamp(t,0,1);return t*t*t*(t*(t*6-15)+10);};
 function travel(g,a,b,t){const v=ease(t);g.position.lerpVectors(a,b,v);g.position.y+=Math.pow(Math.sin(Math.PI*v),.8)*1.10;g.rotation.set(Math.sin(Math.PI*v)*.035,Math.sin(Math.PI*v)*.12,-Math.sin(Math.PI*v)*.035);}
 function setTime(t){time=Math.max(0,Math.min(duration,t));pieces.forEach((p,i)=>{p.position.copy(positions[i]);p.rotation.set(0,0,0);});
  // 1. deliberation, lift out of rack, hand over, pause, descend into a carved pocket.
  const p=pieces[14],dest=cells[7];
  if(time>=1.3&&time<3.5)travel(p,rack[14],chosen,(time-1.3)/2.2);
  else if(time>=3.5&&time<5.1)p.position.copy(chosen);
  else if(time>=5.1&&time<7.7)travel(p,chosen,dest,(time-5.1)/2.6);
  else if(time>=7.7){p.position.copy(dest);if(time<8.05)p.rotation.z=Math.sin((time-7.7)*28)*.018*Math.exp(-(time-7.7)*12);}
  // 2. next player passes a low, dark, solid circular piece: all four attributes read clearly.
  const p2=pieces[1],dst2=cells[15];
  if(time>=8.8&&time<10.8)travel(p2,rack[1],chosen,(time-8.8)/2);
  else if(time>=10.8&&time<12.0)p2.position.copy(chosen);
  else if(time>=12&&time<14.5)travel(p2,chosen,dst2,(time-12)/2.5);
  else if(time>=14.5)p2.position.copy(dst2);
  selectedRing.material.opacity=(time>3.5&&time<5.1||time>10.8&&time<12)?.7:.22;
  shadows.forEach((s,i)=>{const p=pieces[i],board=p.position.x<1.8,base=board?.565:.295,lift=Math.max(0,p.position.y-base);s.position.set(p.position.x,base+.003,p.position.z);s.scale.setScalar(1+lift*.35);s.material.opacity=.45/(1+lift*1.4);});
  const phase=time<1.3?'相手に渡す駒を選んでください':time<3.5?'駒を渡しています':time<5.1?'渡された駒を置いてください':time<7.7?'駒を置いています':time<8.8?'相手に渡す駒を選んでください':time<10.8?'駒を渡しています':time<12?'渡された駒を置いてください':time<14.5?'駒を置いています':'相手に渡す駒を選んでください';
  const label=document.querySelector('[data-sample-phase]');if(label)label.textContent=phase;
  const first=time<7.7, placing=(time>=3.5&&time<7.7)||(time>=10.8&&time<14.5);
  document.querySelectorAll('#strip .pl').forEach((el,i)=>{const active=placing?(first?1:0):(first?0:1);el.classList.toggle('turn',i===active);const nt=el.querySelector('.nt');if(nt)nt.textContent=i===active?(placing?'駒を置く':'駒を渡す'):(placing?'駒を渡す':'駒を置く');});
  const steps=document.querySelector('#sidenote .num');if(steps)steps.textContent=12+(time>=3.5?1:0)+(time>=7.7?1:0)+(time>=10.8?1:0)+(time>=14.5?1:0);

 }
 function resize(){const w=host.clientWidth,h=host.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();dirty=true;}
 new ResizeObserver(resize).observe(host);resize();
 function view(){const aspect=camera.aspect;const d=aspect<1.3?22:16.4;camera.position.set(target.x+Math.sin(yaw)*Math.cos(pitch)*d,target.y+Math.sin(pitch)*d,target.z+Math.cos(yaw)*Math.cos(pitch)*d);camera.lookAt(target);}
 renderer.domElement.addEventListener('pointerdown',e=>{drag=true;px=e.clientX;py=e.clientY;renderer.domElement.setPointerCapture(e.pointerId);renderer.domElement.style.cursor='grabbing';});
 renderer.domElement.addEventListener('pointermove',e=>{if(!drag)return;yaw=THREE.MathUtils.clamp(yaw+(px-e.clientX)*.004,-.65,.65);pitch=THREE.MathUtils.clamp(pitch+(e.clientY-py)*.003,.55,1.18);px=e.clientX;py=e.clientY;dirty=true;});
 renderer.domElement.addEventListener('pointerup',()=>{drag=false;renderer.domElement.style.cursor='grab';});
 document.addEventListener('visibilitychange',()=>{last=performance.now();});
 const api={ready:true,duration,play(){playing=true;last=performance.now();if(time>=duration)time=0;},pause(){playing=false;},seek(t){playing=false;setTime(t);view();renderer.render(scene,camera);},resetView(){yaw=.24;pitch=.71;dirty=true;},get time(){return time;},get playing(){return playing;},renderer,scene,camera,pieces};
 window.quartoSample=api;
 function tick(now){const dt=(now-last)/1000;last=now;if(playing&&!document.hidden){time+=dt;if(time>duration){time=duration;playing=false;}setTime(time);dirty=true;}if(dirty&&!document.hidden){view();renderer.render(scene,camera);dirty=false;}requestAnimationFrame(tick);}
 setTime(0);requestAnimationFrame(tick);return api;
}

