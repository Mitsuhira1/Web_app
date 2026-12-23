'use strict';
const slideGame=(()=>{
 const scenery = {
  landscape:{name:'湖畔の村', src:'assets/slide-landscape.svg'},
  alpine:{name:'山あいの湖', src:'assets/slide-alpine.webp'},
  coast:{name:'夕暮れの岬', src:'assets/slide-coast.webp'}
 };
 const validPicture = id => id === 'numbers' || Object.hasOwn(scenery,id);
 const saved = store.get('slideSetup',{});
 let size = [3,4,5,6].includes(saved.size) ? saved.size : 4;
 let picture = validPicture(saved.picture) ? saved.picture : 'numbers';
 const shuffleSteps = {light:4, standard:40, deep:100};
 const preferences = {depth:'standard', numbers:true, guide:true, ...saved};
 let puzzle=null,matchId=null,onlineMode=false,ignoreId=null,started=0;
 const near=(i,n)=>[i%n?i-1:-1,i%n<n-1?i+1:-1,i>=n?i-n:-1,i<n*(n-1)?i+n:-1].filter(x=>x>=0);
 function walk(n,seed,steps){const tiles=Array.from({length:n*n},(_,i)=>(i+1)%(n*n));let blank=n*n-1,prev=-1;for(let k=0;k<steps;k++){const cand=near(blank,n).filter(x=>x!==prev);seed=(Math.imul(seed,1664525)+1013904223)>>>0;const next=cand[seed%cand.length];tiles[blank]=tiles[next];tiles[next]=0;prev=blank;blank=next;}return tiles;}
 const manhattan=(t,n)=>t.reduce((d,v,i)=>v?d+Math.abs((v-1)%n-i%n)+Math.abs(Math.floor((v-1)/n)-Math.floor(i/n)):d,0);
 // 3×3 は完成までの最短手数を全部の並び(18 万通り)で数えておく(初めて 3×3 を始める時に 1 回だけ。0.1 秒ほど)。大きい盤は各ピースの距離の合計(最短手数の下限)で測る
 let dist3=null;
 const enc3=t=>t.reduce((k,v)=>k*9+v,0);
 function exact3(t){if(!dist3){dist3=new Map();let q=[[1,2,3,4,5,6,7,8,0]],d=0;dist3.set(enc3(q[0]),0);while(q.length){const nq=[];d++;for(const u of q){const b=u.indexOf(0);for(const nx of near(b,3)){const w=u.slice();w[b]=w[nx];w[nx]=0;const k=enc3(w);if(!dist3.has(k)){dist3.set(k,d);nq.push(w);}}}q=nq;}}return dist3.get(enc3(t))??99;}
 // シャッフルの強さは、崩した回数ではなく、完成までの遠さで選ぶ(QA PC-SLIDE-02: 「強め」が 2 手、「軽め」が 18 手のことがあった)。
 // 同じ乱数からは同じ盤になる(みんなで遊ぶ時も全員同じ盤)
 const BANDS={3:{light:[6,12],standard:[14,20],deep:[21,31]},4:{light:[10,22],standard:[30,40],deep:[42,99]},5:{light:[20,40],standard:[60,76],deep:[78,199]},6:{light:[36,60],standard:[110,130],deep:[132,299]}};
 function make(n,seed,depth='standard'){const band=(BANDS[n]||{})[depth]||[1,999],steps=n*n*shuffleSteps[depth==='light'?'light':'standard'];let best=null,bestGap=Infinity;
  for(let a=0;a<400;a++){const sd=a?(Math.imul(seed^Math.imul(a,0x9E3779B1),2246822519)>>>0):seed;const t=walk(n,sd,steps);if(t.every((v,i)=>v===(i+1)%t.length))continue;const d=n===3?exact3(t):manhattan(t,n);const gap=d<band[0]?band[0]-d:d>band[1]?d-band[1]:0;if(gap<bestGap){best=t;bestGap=gap;}if(!gap)break;}
  return {tiles:best,moves:0,done:false};}
 const win=()=>puzzle.tiles.every((v,i)=>v===(i+1)%puzzle.tiles.length);
 function setup(on=false){onlineMode=!!on;S.screen='slideSetup';render();}
 function setupHtml() {
  const nums = Array.from({length:size*size},(_,i)=>`<span>${(i+1)%(size*size)||''}</span>`).join('');
  const preview = (id, label, art) => `<button data-slide-picture="${id}" aria-pressed="${picture===id}">${art}<b>${label}</b></button>`;
  const image = ({src}) => `<span class="slide-choice-art"><img src="${src}" alt=""></span>`;
  const previews = preview('numbers','数字',`<span class="slide-choice-art slide-nums" aria-hidden="true">${nums}</span>`) +
    Object.entries(scenery).map(([id,art]) => preview(id,art.name,image(art))).join('');
  const pictures = setupPanel('盤面を選ぶ', `<div class="slide-choices" style="--slide-n:${size}">${previews}</div>`);
  const board = setupPanel('ルール', setupRow('盤面の大きさ', seg('slide:size',[3,4,5,6].map(n=>[n,`${n}×${n}`]),size)) +
    (onlineMode ? '' : setupRow('シャッフルの強さ', seg('slide:depth',[['light','軽め'],['standard','標準'],['deep','強め']],preferences.depth))));
  const toggle = (key,label) => setupRow(label, seg('slide:'+key,[['on','表示'],['off','非表示']],preferences[key]?'on':'off'));
  const display = setupPanel('表示', (toggle('numbers','風景のピース番号')) + toggle('guide','対局中の完成図'));
  return extraSetupLayout('slide',onlineMode,extraParticipants(onlineMode)+board+display,pictures,'data-slide-start');
 }
 function setOption(key,value) {
  if (key==='size' && [3,4,5,6].includes(+value)) size=+value;
  if (key==='depth' && Object.hasOwn(shuffleSteps,value)) preferences.depth=value;
  if (key==='numbers' || key==='guide') preferences[key]=value==='on';
  save();
  render();
 }
 function start() {
  if (onlineMode && !canStartExtraMatch()) return;
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  const state = {id:`${Date.now()}-${seed}`,phase:'playing',size,picture:picture==='numbers'?'numbers':'landscape',seed};
  if (picture!=='numbers' && picture!=='landscape') state.scenery=picture;
  if (onlineMode) netApi.writeState({slide:state}).catch(e=>toast({w:'通信エラー',t:e.message}));
  enter(state);
 }
 function enter(s,on=onlineMode) {
  if (!s || ![3,4,5,6].includes(s.size) || !['landscape','numbers'].includes(s.picture) || !Number.isInteger(s.seed) || s.id===matchId) return;
  size=s.size;picture=s.picture==='landscape' && Object.hasOwn(scenery,s.scenery) ? s.scenery : s.picture;matchId=s.id;
  puzzle=make(size,s.seed,!on && Object.hasOwn(shuffleSteps,preferences.depth)?preferences.depth:'standard');
  started=performance.now();onlineMode=on;go('slidePlay');if(onlineMode)players();
 }
 function showGuide() {
  const n=size;
  const goal = picture!=='numbers'
    ? `<img src="${scenery[picture].src}" alt="${scenery[picture].name}の完成図">`
    : `<span class="slide-choice-art slide-nums" style="--slide-n:${n}">${Array.from({length:n*n},(_,i)=>`<span>${(i+1)%(n*n)||''}</span>`).join('')}</span>`;
  openSheet(`<h2>完成図</h2><div class="slide-goal">${goal}</div><div class="btns"><button class="btn" data-sheetback>閉じる</button></div>`);
 }
 function remote(s){const v=s&&s.slide;if(!v||v.phase!=='playing'){if(S.screen==='slidePlay'&&onlineMode&&netApi?.role==='guest'){puzzle=null;matchId=null;S.screen='menu';render();}return;}if(v.id!==matchId&&v.id!==ignoreId)enter(v,true);}
 const safeInt=(v,min=0,max=999999999)=>{const n=Number(v);return Number.isFinite(n)?Math.max(min,Math.min(max,Math.floor(n))):min;};
 function players(){if(S.screen!=='slidePlay'||!puzzle||!netApi)return;const own=fbState.players[netApi.uid];if(!own)return;const save=own.slide;if(save&&save.id===matchId&&Array.isArray(save.tiles)&&save.tiles.length===size*size&&new Set(save.tiles).size===size*size&&save.tiles.every(v=>Number.isInteger(v)&&v>=0&&v<size*size)&&Number.isInteger(save.moves)&&save.moves>puzzle.moves){puzzle.tiles=save.tiles.slice();puzzle.moves=save.moves;puzzle.done=win();redraw();}if(!save||save.id!==matchId)publish();side();}
 function publish(){if(!onlineMode||!netApi||!matchId)return;netApi.writeSlideProgress({id:matchId,moves:puzzle.moves,tiles:puzzle.tiles.slice(),done:puzzle.done,elapsedMs:puzzle.done?Math.round(puzzle.ms??performance.now()-started):null}).catch(e=>console.warn('[Slide]',e));}
 function move(value){if(!puzzle||puzzle.done)return;const i=puzzle.tiles.indexOf(+value),z=puzzle.tiles.indexOf(0);if(!near(z,size).includes(i))return;puzzle.tiles[z]=+value;puzzle.tiles[i]=0;puzzle.moves++;puzzle.done=win();if(puzzle.done)puzzle.ms=performance.now()-started;redraw();publish();if(!puzzle.done){side();return;}
  // 「完成！」は、最後のピースが滑り終わってから(css の .slide-tile の動きの長さ)
  const p=puzzle;setTimeout(()=>{if(puzzle===p&&S.screen==='slidePlay'){p.settled=true;redraw();side();cut({text:'完成！',tone:'felt',ms:1400});setExtraResult(resultBox(),1500);}},S.set.reduce?0:190);{if(!onlineMode){const stats=store.get('stats',{}),v=stats.solo_slide||[0];v[0]++;stats.solo_slide=v;store.set('stats',stats);}sfx.play('CARD_FLIP',{volume:.45});}}
 // ドラッグで札を空きへ滑らせる(設定「ドラッグ」「両方」の時。クリックはほかのゲームと同じくいつでも効く)。ドラッグの後のクリックは動かさない
 let dragSwallow=false;
 document.addEventListener('pointerdown',e=>{const t=e.target.closest&&e.target.closest('[data-slide-tile]');if(!t||S.screen!=='slidePlay'||!puzzle||puzzle.done||S.set.drag==='クリック')return;const x0=e.clientX,y0=e.clientY,v=+t.dataset.slideTile;
  const up=ev=>{removeEventListener('pointerup',up,true);const dx=ev.clientX-x0,dy=ev.clientY-y0;if(Math.hypot(dx,dy)<12)return;dragSwallow=true;setTimeout(()=>{dragSwallow=false;},0);const i=puzzle.tiles.indexOf(v),z=puzzle.tiles.indexOf(0),d=z-i;const want=Math.abs(dx)>Math.abs(dy)?(dx>0?1:-1):(dy>0?size:-size);if(d===want)move(v);};
  addEventListener('pointerup',up,true);},true);
 function tap(v){if(dragSwallow)return;move(v);}
 // 終わった後の画面(手数・時間、もう一度・メニュー)
 function resultBox(){const host=!onlineMode||netApi?.role==='host';return {title:'完成！',sub:`タイム ${Math.round((puzzle.ms||0)/1000)}秒・${puzzle.moves}手`,exit:'data-slide-exit',again:host?'data-slide-start':'',wait:host?'':'ホストが次を始めるのを待っています',online:onlineMode};}
 // 戻る: 途中(1 手以上動かして、まだ完成していない)なら確かめる
 function exit(){
  const leave=()=>{closeSheet();go(roomActive()?'room':'menu');};
  if(!puzzle||puzzle.done)return leave(); // 対局中は、何も動かしていなくても確かめる
  setTimeout(focusPrimary,0);
  openSheet('<h2>対局を終了しますか</h2><p>途中の対局は保存されません。</p><div class="btns"><button class="btn" data-sheetback>キャンセル</button><button class="btn gold" id="slideLeave">終了する</button></div>');
  $('#slideLeave').onclick=leave;
 }
 function key(k){if(S.screen!=='slidePlay'||!puzzle||puzzle.done)return false;const z=puzzle.tiles.indexOf(0),x=z%size,y=Math.floor(z/size),at={ArrowLeft:x<size-1?z+1:-1,ArrowRight:x?z-1:-1,ArrowUp:y<size-1?z+size:-1,ArrowDown:y?z-size:-1}[k];if(at==null)return false;if(at>=0)move(puzzle.tiles[at]);return true;}
 function redraw(){if(!puzzle)return;puzzle.tiles.forEach((v,i)=>{if(!v)return;const e=document.querySelector(`[data-slide-tile="${v}"]`);if(e){e.style.transform=`translate(${i%size*100}%,${Math.floor(i/size)*100}%)`;e.disabled=puzzle.done;}});const m=document.getElementById('slideMoves');if(m)m.textContent=puzzle.moves;const d=document.getElementById('slideDone');if(d)d.hidden=!(puzzle.done&&puzzle.settled);const status=$('#slideStatus');if(status)status.textContent=puzzle.done&&puzzle.settled?'完成！':'ピースを動かしてください';}
 function side(){const e=document.getElementById('slidePlayers')||(MOBUI.onPage()?document.getElementById('mpOpps'):null);if(!e||!puzzle)return;const list=onlineMode?Object.values(fbState.players||{}):[{name:meName(),slot:0,slide:{id:matchId,moves:puzzle.moves,done:puzzle.done,elapsedMs:puzzle.done?(puzzle.ms??performance.now()-started):0}}];list.sort((a,b)=>(Number(a.slot)||0)-(Number(b.slot)||0));
  if(e.id==='mpOpps'){const mine=onlineMode?list.indexOf(fbState.players[netApi?.uid]):0;return MOBUI.seats(list.map((p,i)=>{const v=p.slide?.id===matchId?p.slide:null;return {name:p.name||'プレイヤー',av:i===mine?meAv():null,color:SEAT_COLORS[Math.max(0,Math.min(SEAT_COLORS.length-1,Number.isInteger(p.slot)?p.slot:0))],num:v?v.done?`完成 ${Math.round(safeInt(v.elapsedMs)/1000)}秒`:`${safeInt(v.moves)}<small>手</small>`:'準備中'};}),mine);}
  e.innerHTML=list.map(p=>{const v=p.slide?.id===matchId?p.slide:null;const slot=Math.max(0,Math.min(SEAT_COLORS.length-1,Number.isInteger(p.slot)?p.slot:0));const moves=v?safeInt(v.moves):0;const sec=v?Math.round(safeInt(v.elapsedMs)/1000):0;return `<div class="seat"><i class="dot" style="background:${SEAT_COLORS[slot]}"></i><span class="nm">${esc(p.name||'プレイヤー')}</span><b>${v?v.done?`完成 ${sec}秒`:`${moves}手`:'準備中'}</b></div>`}).join('');}
 function playHtml(){if(!puzzle)return '';const n=size,tiles=Array.from({length:n*n-1},(_,j)=>j+1).map(v=>{const i=puzzle.tiles.indexOf(v),sx=(v-1)%n,sy=Math.floor((v-1)/n);const bg=picture!=='numbers'?` style="background-image:url('${scenery[picture].src}');background-position:calc(${-sx*100/n}cqw - var(--g)) calc(${-sy*100/n}cqh - var(--g))"`:'';return `<button class="slide-tile ${picture==='numbers'?'number':''}" data-slide-tile="${v}" style="width:${100/n}%;height:${100/n}%;transform:translate(${i%n*100}%,${Math.floor(i/n)*100}%)" aria-label="${v}のピース"><i class="slide-face"${bg}></i>${picture==='numbers'||preferences.numbers?`<span>${v}</span>`:''}</button>`}).join('');const actions = ruleButton('slide') + (preferences.guide ? '<button class="btn" data-slide-guide>完成図</button>' : '');
  if(MOBUI.onPage())return MOBUI.page({id:'slide',title:'スライドパズル',exit:'data-slide-exit',board:`<div class="boardwrap k-slide" id="boardwrap"><div class="slide-board" style="--slide-n:${n}">${tiles}</div></div>`,
    acts:preferences.guide?'<button class="btn" data-slide-guide>完成図</button>':'',result:extraResultLayer(puzzle.done&&puzzle.ms?resultBox():null)});
  const sidebar = playSide({seats:'<div class="seats" id="slidePlayers"></div>',
    status:`<div class="status" id="slideStatus">${puzzle.done?'完成！':'ピースを動かしてください'}</div>`,actions,on:onlineMode});
  return `<div class="screen fit"><div class="stage slide-stage">
    ${playHeader('スライドパズル',playMode(onlineMode),'data-slide-exit')}
    <div class="boardwrap" id="boardwrap"><div class="slide-board" style="--slide-n:${n}">${tiles}</div></div>
    <div class="slide-under">${n}×${n}　<span id="slideMoves">${puzzle.moves}</span>手 <strong id="slideDone" ${puzzle.done?'':'hidden'}>完成！</strong></div>
    ${playGear()}<div class="cutlayer" id="cutlayer"></div>${extraResultLayer(puzzle.done&&puzzle.ms?resultBox():null)}</div>${sidebar}</div>`;}

 function stop(){if(onlineMode&&netApi?.role==='host')netApi.writeState({slide:null}).catch(()=>{});else if(onlineMode)ignoreId=matchId;matchId=null;puzzle=null;onlineMode=false;}
 const save=()=>store.set('slideSetup',{...preferences,size,picture});return{setup,setupHtml,start,exit,remote,players,move,tap,key,side,playHtml,stop,setOption,showGuide,get size(){return size},set size(v){size=v;save()},get picture(){return picture},set picture(v){if(validPicture(v)){picture=v;save()}}};
})();
