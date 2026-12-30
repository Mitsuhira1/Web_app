'use strict';
// マインスイーパー(ひとり・協力)。盤面の見た目・動き・設定は MineLink(ユーザーの別アプリ)に合わせた(2026-11-22)。
// 対戦は mine-versus.js。盤の描き方(paint)と拡大(zoom)は対戦でも使う。
const minesGame=(()=>{
 const LEVELS={easy:{label:'簡単',w:10,h:8,mines:10},normal:{label:'普通',w:18,h:14,mines:40},hard:{label:'難しい',w:24,h:20,mines:99},huge:{label:'超広域',w:32,h:28,mines:180},widest:{label:'最広域',w:56,h:32,mines:360}};
 const personal={confirm:true,show:true,share:true,firstFlag:false,swapButtons:false,noGuess:true,...store.get('minePersonal',{})};
 let playType=store.get('minePlayType','coop')==='versus'?'versus':'coop';
 const fmtTime=ms=>{const t=Math.max(0,ms|0);return `${Math.floor(t/60000)}:${String(Math.floor(t/1000)%60).padStart(2,'0')}`;};
 const fmtBest=ms=>`${fmtTime(ms)}.${Math.floor(ms/100)%10}`;
 const bests=()=>store.get('mineBest',{});
 function personalOptions(coop,on) {
  const rows = [['confirm','退出前に確認'],['firstFlag','最初から旗モード'],['swapButtons','左右クリックを入れ替える']];
  const cursorRows = [['show','相手のカーソルを表示'],['share','自分のカーソルを共有']];
  const rowFor = ([key,label]) => setupRow(label,sw('mine:'+key,personal[key]));
  const cursor = `<fieldset class="setup-availability" ${coop && on ? '' : 'disabled'}>${cursorRows.map(rowFor).join('')}</fieldset>`;
  return setupPanel('操作と表示', rows.map(rowFor).join('') + cursor);
 }
 function setPersonal(key,value){if(Object.hasOwn(personal,key)){personal[key]=value;store.set('minePersonal',personal);}}
 function exit(){
  if(!personal.confirm||board?.status!=='playing')return go(roomActive()?'room':'menu');
  openSheet('<h2>試合を抜けますか</h2><div class="btns"><button class="btn" data-sheetback>戻る</button><button class="btn danger" id="mineExitConfirm">抜ける</button></div>');
  $('#mineExitConfirm').onclick=()=>{closeSheet();go(roomActive()?'room':'menu');};
 }
 let res=null,resAt=0,shownStatus='playing',newBest=false;
 let level=Object.hasOwn(LEVELS,store.get('mineCoopLevel'))?store.get('mineCoopLevel'):'easy',board=null,flagMode=false,started=0,elapsed=0,onlineMode=false,matchId=null,ignoreId=null,history=[],lastVersion=-1,generating=0,lastTap={cell:-1,at:0};
 const around=(i,w,h)=>{const x=i%w,y=Math.floor(i/w),out=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if((dx||dy)&&x+dx>=0&&x+dx<w&&y+dy>=0&&y+dy<h)out.push((y+dy)*w+x+dx);return out;};
 // flags[i]: 0=なし、1〜6=旗を立てた人(席の番号+1。旗の色になる)
 class Board{
  constructor(level,seed){this.level=level;this.seed=seed>>>0;Object.assign(this,LEVELS[level]);this.mine=Array(this.w*this.h).fill(false);this.opened=Array(this.mine.length).fill(false);this.flags=Array(this.mine.length).fill(0);this.adj=Array(this.mine.length).fill(0);this.placed=false;this.safeCell=-1;this.openedSafe=0;this.status='playing';}
  place(safe){if(this.placed)return;this.safeCell=safe;const excluded=new Set([safe,...around(safe,this.w,this.h)]),cand=this.mine.map((_,i)=>i).filter(i=>!excluded.has(i));let seed=this.seed;for(let i=cand.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);[cand[i],cand[j]]=[cand[j],cand[i]];}for(let i=0;i<this.mines;i++)this.mine[cand[i]]=true;this.fillAdj();this.placed=true;}
  setLayout(layout,safe){this.safeCell=safe;this.mine=Array.from(layout,v=>!!v);this.mines=this.mine.filter(Boolean).length;this.fillAdj();this.placed=true;}
  fillAdj(){for(let i=0;i<this.mine.length;i++)this.adj[i]=around(i,this.w,this.h).filter(j=>this.mine[j]).length;}
  flag(i,owner=1){if(this.status!=='playing'||i<0||i>=this.mine.length||this.opened[i])return;this.flags[i]=this.flags[i]?0:owner;}
  open(i){if(this.status!=='playing'||i<0||i>=this.mine.length||this.opened[i]||this.flags[i])return;if(!this.placed)this.place(i);if(this.mine[i]){this.opened[i]=true;this.status='lost';return;}const todo=[i];this.opened[i]=true;while(todo.length){const at=todo.pop();this.openedSafe++;if(this.adj[at]===0)for(const j of around(at,this.w,this.h))if(!this.opened[j]&&!this.mine[j]&&!this.flags[j]){this.opened[j]=true;todo.push(j);}}if(this.openedSafe===this.mine.length-this.mines)this.status='won';}
  chord(i){if(!this.opened[i]||this.mine[i]||!this.adj[i])return;const n=around(i,this.w,this.h);if(n.filter(j=>this.flags[j]).length!==this.adj[i])return;for(const j of n)if(!this.opened[j]&&!this.flags[j])this.open(j);}
  // 9=閉じた 0〜8=数字 11=地雷(負けた時に見せる) 12=踏んだ地雷 20〜25=旗(20+席の番号)
  code(i){if(this.opened[i])return this.mine[i]?12:this.adj[i];if(this.flags[i])return 19+this.flags[i];return this.status==='lost'&&this.mine[i]?11:9;}
  get percent(){return Math.floor(this.openedSafe/(this.mine.length-this.mines)*100)}
  snapshot(){return{level:this.level,seed:this.seed,safeCell:this.safeCell,mines:this.mines,layout:this.placed?MineNoGuess.encode(this.mine):'',opened:this.opened.slice(),flags:this.flags.slice(),status:this.status,openedSafe:this.openedSafe};}
  restore(s){if(!s||s.level!==this.level||s.seed!==this.seed||s.opened?.length!==this.mine.length||s.flags?.length!==this.mine.length)throw Error('snapshot');const lay=s.layout&&MineNoGuess.decode(s.layout,this.mine.length,s.mines??this.mines);if(lay)this.setLayout(lay,s.safeCell);else if(s.safeCell>=0)this.place(s.safeCell);this.opened=s.opened.slice();this.flags=s.flags.map(v=>v===true?1:+v||0);this.status=s.status;this.openedSafe=s.openedSafe;}
 }

 // ---------------------------------------------------------------- 効果音(原作 MineLink の録音 assets/sfx/minelink/。2026-12-02 ユーザーが渡した ZIP の res/raw)
 // 音量・速さの揺れは原作の SoundFx.kt と同じ。音の設定(音を出す・全体と効果音の音量)に従う
 const ML_FX={REVEAL:['fx_reveal',.85],CASCADE:['fx_cascade',.9],FLAG_ON:['fx_flag_on',.7],FLAG_OFF:['fx_flag_off',.6],BOOM:['fx_boom',1],WIN:['fx_win',.8]};
 const mlBufs={};let mlLoading=null;
 function mlLoad(){
  if(mlLoading)return mlLoading;const ax=typeof uiCtx==='function'?uiCtx():null;if(!ax)return null;
  // 読めなかった音は、少し置いてから読み直す(QA PC-AUDIO-02: 1 回失敗すると、ページを開き直すまで旗の音が鳴らなかった)
  mlLoading=Promise.all(Object.entries(ML_FX).filter(([k])=>!mlBufs[k]).map(async([k,[f]])=>{try{const res=await fetch('assets/sfx/minelink/'+f+'.wav');if(!res.ok)throw new Error(res.status);mlBufs[k]=await ax.decodeAudioData(await res.arrayBuffer());}catch(e){}})).then(()=>{if(Object.keys(ML_FX).some(k=>!mlBufs[k]))setTimeout(()=>{mlLoading=null;},2000);});
  return mlLoading;
 }
 const jitter=r=>1-r+Math.random()*r*2;
 function mlPlay(k,o={}){
  const ax=typeof uiCtx==='function'?uiCtx():null;if(!ax)return;
  const b=mlBufs[k];if(!b){mlLoad();return;}
  const src=transientAudio.track(ax.createBufferSource()),g=ax.createGain();
  src.buffer=b;src.playbackRate.value=o.rate||1;g.gain.value=(o.volume??ML_FX[k][1])*uiGain();
  src.connect(g);g.connect(ax.destination);src.start();
 }

 // ---------------------------------------------------------------- 盤の描き方(対戦でも使う)
 const FLAG_SVG=c=>`<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M32 18L76 36L32 54Z" style="fill:${c}"/><rect x="30" y="18" width="6" height="58" style="fill:var(--ml-pole,#14212b)"/><rect x="22" y="74" width="42" height="7" style="fill:var(--ml-pole,#14212b)"/></svg>`;
 const MINE_SVG=c=>`<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="20" fill="${c}"/>${[0,1,2,3,4,5,6,7].map(k=>{const a=k*Math.PI/4,x=Math.cos(a),y=Math.sin(a);return `<line x1="${(50+x*22).toFixed(1)}" y1="${(50+y*22).toFixed(1)}" x2="${(50+x*34).toFixed(1)}" y2="${(50+y*34).toFixed(1)}" stroke="${c}" stroke-width="6" stroke-linecap="round"/>`}).join('')}</svg>`;
 const flagColor=code=>code===20&&!onlineMode&&S.screen==='minePlay'?'var(--ml-teal,#C8463C)':SEAT_COLORS[Math.min(SEAT_COLORS.length-1,Math.max(0,code-20))];
 const kindOf=code=>code===9?'hidden':code>=20?'flag':code===11||code===12?'mine':'open';
 const safeCode=v=>{const n=Number(v);return Number.isInteger(n)&&((n>=0&&n<=12)||(n>=20&&n<=25))?n:9;};
 // anim: [種類, 遅れ(ms), 外した旗の色]
 function cellHtml(code,i,o,anim){
  code=safeCode(code);
  const idx=Math.max(0,Math.floor(Number(i)||0));
  const fog=o.fog&&code>0&&code<9;
  let inner=code>=20?FLAG_SVG(flagColor(code)):code===11?MINE_SVG('#14212b'):code===12?MINE_SVG('#fff'):code>0&&code<9&&!fog?code:'';
  let cls='mine-cell '+kindOf(code),style='';
  if(anim){
   const [k,d,old]=anim;cls+=' ml-'+k;style=` style="--d:${Math.round(Number(d)||0)}ms"`;
   if(k==='rev'||k==='show')inner+='<i class="ml-peel"></i>';
   if(k==='unflag')inner+=`<i class="ml-flagout">${FLAG_SVG(flagColor(safeCode(old)))}</i>`;
   if(k==='boom')inner+='<i class="ml-burst"></i>';
  }
  return `<button class="${cls}" ${o.attr}="${idx}" data-code="${code}"${style} aria-label="${idx+1}番のマス" ${o.disabled?'disabled':''}>${inner}</button>`;
 }
 // el の子(マス)を codes に合わせる。変わったマスだけ作り直し、MineLink と同じ動き(剥がれる・旗が立つ・爆発)を付ける。
 function paint(el,rawCodes,o){
  if(!el||!Array.isArray(rawCodes))return;
  const codes=rawCodes.map(safeCode);
  const cols=o.cols,dist=(a,b)=>Math.hypot(a%cols-b%cols,Math.floor(a/cols)-Math.floor(b/cols));
  const prev=el._codes,fog=!!o.fog,dis=!!o.disabled;
  if(!prev||prev.length!==codes.length||el.children.length!==codes.length){
   el.innerHTML=codes.map((c,i)=>cellHtml(c,i,o)).join('');el._codes=codes.slice();el._fog=fog;el._dis=dis;return;
  }
  const changed=[];for(let i=0;i<codes.length;i++)if(prev[i]!==codes[i]||(el._fog!==fog&&codes[i]>0&&codes[i]<9))changed.push(i);
  if(el._dis!==dis){for(const b of el.children)b.disabled=dis;el._dis=dis;}
  el._fog=fog;
  if(!changed.length)return;
  const origin=o.origin>=0&&o.origin<codes.length?o.origin:changed[0];
  const boom=changed.find(i=>codes[i]===12&&prev[i]!==12);
  const center=boom??origin;let revealed=0,flagOn=0,flagOff=0;
  for(const i of changed){
   const a=prev[i],c=codes[i];let anim=null;
   // アニメーションの省略の時は、順に開く待ちも無くす(QA PC-MINE-05)
   if(c>=0&&c<9&&(a===9||a>=20)){anim=['rev',S.set.reduce?0:Math.min(dist(i,origin)*22,420)];revealed++;}
   else if(c>=20&&a===9){anim=['flag',0];flagOn++;}
   else if(c===9&&a>=20){anim=['unflag',0,a];flagOff++;}
   else if(c===12&&a!==12)anim=['boom',0];
   else if(c===11&&a!==11)anim=['show',S.set.reduce?0:250+Math.min(dist(i,center)*55,1000)];
   const child=el.children[i];if(child)child.outerHTML=cellHtml(c,i,o,anim);
  }
  el._codes=codes.slice();
  if(boom!=null){el.classList.remove('ml-shake');void el.offsetWidth;el.classList.add('ml-shake');}
  if(o.sound!==false){
   // 原作(BoardAnimator.sync)と同じ: 爆発 > 1 マス開いた > 何マスも開いた の順に 1 つ。旗は別に鳴らす
   if(boom!=null)mlPlay('BOOM');
   else if(revealed===1)mlPlay('REVEAL',{rate:jitter(.06)});
   else if(revealed>1)mlPlay('CASCADE',{volume:.9*(.8+.2*Math.min(revealed,24)/24),rate:jitter(.04)});
   if(flagOn)mlPlay('FLAG_ON',{rate:jitter(.05)});
   if(flagOff)mlPlay('FLAG_OFF',{rate:jitter(.05)});
  }
 }

 // ---------------------------------------------------------------- 盤だけの拡大・移動(2 本指・Ctrl+ホイール・トラックパッド)
 // Z.s: 今の倍率 / Z.c: マスの大きさ(--zs)に反映済みの倍率
 const Z={s:1,x:0,y:0,c:null};let lastLong=0,suppressUntil=0,commitTimer=0;
 const MAX_SCALE=6;
 // live: 指で広げている途中。マスを並べ直さず、盤ごと transform で拡大する(軽い。前は動かすたびに全部のマスを並べ直していて重かった)
 // 指を離した時(live でない時)に、マスの大きさ(--zs)を変えて並べ直す(すき間・字がにじまない)
 function applyZoom(live=false){
  const wrap=$('.mine-boardwrap'),bd=wrap&&wrap.querySelector('.mine-board');if(!bd)return;
  // 並べ直すとマスの幅が整数の px に丸められ、盤の大きさが少し変わる。ホイールを回した所のマスが動かないように、並べ直しの前後で位置を合わせる(QA PC-MINE-03)
  let anc=null;if(!live&&Z.anchor){const r0=bd.getBoundingClientRect();if(r0.width&&r0.height)anc=[Z.anchor[0],Z.anchor[1],(Z.anchor[0]-r0.left)/r0.width,(Z.anchor[1]-r0.top)/r0.height];}
  if(!live)Z.anchor=null;
  if(!live||Z.c==null||bd.style.getPropertyValue('--zs')===''){bd.style.setProperty('--zs',Z.s);Z.c=Z.s;bd.style.willChange='';crisp(wrap,bd);}
  // will-change:transform にすると、拡大の途中は前の大きさの絵を引き伸ばすため一瞬ぼやける。付けずに、毎回その大きさで描かせる
  else bd.style.willChange='';
  const k=Z.s/Z.c,bw=bd.offsetWidth,bh=bd.offsetHeight;
  // 動かせる幅: 盤が枠より大きい時ははみ出した分(+8px)、小さい時は枠の中に収まる分(前は 0 で真ん中に戻され、ホイールを回した所のマスが横にずれた。QA PC-MINE-03)
  const lim=(a,b)=>a>b?(a-b)/2+8:(b-a)/2;
  const mx=lim(bw*k,wrap.clientWidth),my=lim(bh*k,wrap.clientHeight);
  const place=()=>{
   Z.x=Math.max(-mx,Math.min(mx,Z.x));Z.y=Math.max(-my,Math.min(my,Z.y));
   // 位置は整数の px に置く(前は translate(-50%,-50%) で半端な位置になり、字とマスの縁がにじんでいた)
   bd.style.left=Math.round((wrap.clientWidth-bw)/2)+'px';bd.style.top=Math.round((wrap.clientHeight-bh)/2)+'px';
   const tx=live?Z.x:Math.round(Z.x),ty=live?Z.y:Math.round(Z.y);
   bd.style.transform=`translate(${tx}px,${ty}px)${Math.abs(k-1)>.001?` scale(${k.toFixed(4)})`:''}`;
  };
  place();
  if(anc&&Z.s>1){const r1=bd.getBoundingClientRect(),uz=parseFloat(getComputedStyle(document.body).zoom)||1;Z.x+=(anc[0]-(r1.left+anc[2]*r1.width))/uz;Z.y+=(anc[1]-(r1.top+anc[3]*r1.height))/uz;place();}
  const lab=wrap.querySelector('.mine-zoom');if(lab)lab.hidden=Z.s<=1.01;
 }
 // くっきり描く: マスの幅・すき間を整数の px にする(CSS の計算のままだと 37.62px のような半端な幅になり、ぼやけて見えた)。
 // 置ける広さ・拡大が変わった時だけ測り直す
 function crisp(wrap,bd){
  const key=`${wrap.clientWidth}x${wrap.clientHeight}:${Z.s}:${bd.children.length}:${innerWidth}`;
  if(bd._crisp===key&&bd.classList.contains('px'))return;
  bd.classList.remove('px');
  const c=bd.firstElementChild;if(!c)return;
  // getBoundingClientRect は「文字と部品の大きさ」(body の zoom)を掛けた後の大きさなので、zoom で割って CSS の px に戻す(QA 2026-12-04: 150% でマスが 1.5 倍になり、盤の上下が切れていた)
  const uz=parseFloat(getComputedStyle(document.body).zoom)||1;
  const w=c.getBoundingClientRect().width/uz/((new DOMMatrixReadOnly(getComputedStyle(bd).transform)).a||1);
  const cw=Math.max(3,Math.round(w)),cg=Math.max(1,Math.round(cw/19));
  bd.style.setProperty('--cw',cw+'px');bd.style.setProperty('--cg',cg+'px');bd.classList.add('px');bd._crisp=key;
 }
 // ホイール(トラックパッド)は止まってから並べ直す
 let zGoal=null,zRaf=0,zLast=0,zPending=false;
 function stopZoomAnim(){if(zRaf){cancelAnimationFrame(zRaf);zRaf=0;}zGoal=null;zLast=0;zPending=false;}
 function commitSoon(){clearTimeout(commitTimer);commitTimer=setTimeout(()=>applyZoom(false),110);}
 function resetZoom(){stopZoomAnim();Z.s=1;Z.x=0;Z.y=0;applyZoom();}
 function stepZoom(now){
  zRaf=0;
  if(zPending){zPending=false;applyZoom(true);}
  if(!zGoal)return;
  const dt=zLast?Math.min(.05,Math.max(.004,(now-zLast)/1000)):1/60;zLast=now;
  const a=1-Math.exp(-dt*18);
  Z.s+=(zGoal.s-Z.s)*a;Z.x+=(zGoal.x-Z.x)*a;Z.y+=(zGoal.y-Z.y)*a;
  if(Math.abs(Z.s-zGoal.s)<.002&&Math.abs(Z.x-zGoal.x)<.3&&Math.abs(Z.y-zGoal.y)<.3){
   Z.s=zGoal.s;Z.x=zGoal.x;Z.y=zGoal.y;if(Z.s<=1.005){Z.s=1;Z.x=0;Z.y=0;}
   zGoal=null;zLast=0;applyZoom(true);commitSoon();return;
  }
  applyZoom(true);zRaf=requestAnimationFrame(stepZoom);
 }
 function zoomAt(s1,px,py,anchor,instant=false){ // px,py: 盤の枠の中心からの位置(CSS の px) / anchor: 画面の座標(並べ直しの後もこの点のマスを動かさない)
  Z.anchor=anchor||null;
  const base=zGoal||Z;
  s1=Math.max(1,Math.min(MAX_SCALE,s1));const k=s1/base.s;
  const gx=s1<=1.01?0:px-(px-base.x)*k,gy=s1<=1.01?0:py-(py-base.y)*k,gs=s1<=1.01?1:s1;
  if(instant||(typeof S!=='undefined'&&S.set?.reduce)){
   zGoal=null;zLast=0;Z.s=gs;Z.x=gx;Z.y=gy;zPending=true;if(!zRaf)zRaf=requestAnimationFrame(stepZoom);commitSoon();return;
  }
  clearTimeout(commitTimer);zGoal={s:gs,x:gx,y:gy};if(!zRaf){zLast=0;zRaf=requestAnimationFrame(stepZoom);}
 }
 // 盤の枠に操作を付ける。onLong(マスの要素) は長押し(旗)。
 function mountZoom(onLong,onChord){
  const wrap=$('.mine-boardwrap');if(!wrap)return;
  applyZoom();
  if(wrap._zoom)return;wrap._zoom=true;
  // 画面の座標 → 盤の枠の中心からの位置。「文字と部品の大きさ」(body の zoom)の分を割って、transform と同じ CSS の px にする(QA PC-MINE-03: 125%・150% でずれた)
  const rel=(x,y)=>{const r=wrap.getBoundingClientRect(),uz=parseFloat(getComputedStyle(document.body).zoom)||1;return [(x-r.left-r.width/2)/uz,(y-r.top-r.height/2)/uz];};
  // マスとマスのすき間を押した時は、いちばん近いマス(MineLink と同じく、押した位置のマス)
  const cellAt=(x,y,target)=>{
   const hit=target?.closest?.('[data-mine-cell],[data-extra-mine]');if(hit)return hit;
   const bd=wrap.querySelector('.mine-board'),cells=bd?.children;if(!cells?.length)return null;
   const r=bd.getBoundingClientRect(),cols=+getComputedStyle(wrap).getPropertyValue('--mine-cols')||1,rows=Math.ceil(cells.length/cols);
   const cx=Math.floor((x-r.left)/r.width*cols),cy=Math.floor((y-r.top)/r.height*rows);
   return cx>=0&&cx<cols&&cy>=0&&cy<rows?cells[cy*cols+cx]:null;
  };
  wrap.addEventListener('wheel',e=>{
   // ホイール(ctrl+ホイール・トラックパッドのつまみも同じ)で拡大・縮小。動かす時はドラッグ
   e.preventDefault();const [px,py]=rel(e.clientX,e.clientY);
   let dy=e.deltaY;if(e.deltaMode===1)dy*=24;else if(e.deltaMode===2)dy*=240;
   const baseS=(zGoal||Z).s;
   zoomAt(baseS*Math.exp(-Math.max(-180,Math.min(180,dy))*(e.ctrlKey?.008:.0018)),px,py,[e.clientX,e.clientY],e.ctrlKey);
  },{passive:false});
  wrap.addEventListener('gesturestart',e=>e.preventDefault());
  // まとめて開く: 数字を中クリック / 左右のボタンを同時に押す(押している間に出る「開く」「旗」は打ち消す)
  if(onChord){
   let hold=0,holdTimer=0;
   const chordCell=e=>{const c=cellAt(e.clientX,e.clientY,e.target);if(c&&!c.disabled&&/^[1-8]$/.test(c.dataset.code||''))onChord(c);};
   // 2 つ目のボタンは pointerdown が来ない(同じマウスのまま押すボタンが増えるだけ)ので、mousedown で見る(QA PC-MINE-01: 右→左の順だと開かなかった)
   wrap.addEventListener('mousedown',e=>{
    if(e.button===1){e.preventDefault();chordCell(e);return;}
    if((e.buttons&3)===3&&!hold){hold=1;clearTimeout(holdTimer);chordCell(e);}
   });
   wrap.addEventListener('auxclick',e=>{if(e.button===1)e.preventDefault();});
   addEventListener('mouseup',e=>{if(hold&&!(e.buttons&3)){clearTimeout(holdTimer);holdTimer=setTimeout(()=>{hold=0;},80);}});
   const cancel=e=>{if(hold){e.stopPropagation();e.preventDefault();}};
   wrap.addEventListener('click',cancel,true);wrap.addEventListener('contextmenu',cancel,true);
  }
  const pts=new Map();let pinch=null,drag=null,timer=0;
  const clearLong=()=>{clearTimeout(timer);timer=0;};
  const move=e=>{
   if(!pts.has(e.pointerId))return;pts.set(e.pointerId,[e.clientX,e.clientY]);
   if(pinch&&pts.size>=2){
    const [a,b]=[...pts.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),[mx,my]=rel((a[0]+b[0])/2,(a[1]+b[1])/2);
    const s1=Math.max(1,Math.min(MAX_SCALE,pinch.s*d/pinch.d)),k=s1/pinch.s;
    Z.s=s1;Z.x=mx-(pinch.mx-pinch.x)*k;Z.y=my-(pinch.my-pinch.y)*k;if(s1===1){Z.x=0;Z.y=0;}zPending=true;if(!zRaf)zRaf=requestAnimationFrame(stepZoom);
   }else if(drag){
    const dx=e.clientX-drag.cx,dy=e.clientY-drag.cy;
    if(!drag.moved&&Math.hypot(dx,dy)>8){drag.moved=true;clearLong();}
    if(drag.moved&&Z.s>1){Z.x=drag.x+dx;Z.y=drag.y+dy;zPending=true;if(!zRaf)zRaf=requestAnimationFrame(stepZoom);}
   }
  };
  const up=e=>{
   if(!pts.delete(e.pointerId))return;clearLong();
   if(pinch||drag?.moved)suppressUntil=performance.now()+200;
   if(pts.size<2&&pinch){pinch=null;stopZoomAnim();applyZoom(false);}else if(!pts.size&&drag?.moved){stopZoomAnim();applyZoom(false);}if(!pts.size){drag=null;removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);}
  };
  wrap.addEventListener('pointerdown',e=>{
   if(e.button>0)return;
   stopZoomAnim();
   // 長押し・ドラッグの後に止めるのは「その指を離した時のクリック」だけ。新しく触れたら止めない(QA5: 長押しの直後に別のマスを押しても開かなかった)
   if(!pts.size)suppressUntil=0;
   pts.set(e.pointerId,[e.clientX,e.clientY]);
   if(pts.size===1){addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',up);}
   if(pts.size===2){
    clearLong();const [a,b]=[...pts.values()],[mx,my]=rel((a[0]+b[0])/2,(a[1]+b[1])/2);
    pinch={d:Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1])),s:Z.s,x:Z.x,y:Z.y,mx,my};drag=null;
   }else if(pts.size===1){
    drag={cx:e.clientX,cy:e.clientY,x:Z.x,y:Z.y,moved:false};
    if(e.pointerType!=='mouse'){
     const cell=cellAt(e.clientX,e.clientY,e.target);
     if(cell&&!cell.disabled)timer=setTimeout(()=>{timer=0;lastLong=performance.now();suppressUntil=lastLong+600;navigator.vibrate?.(15);onLong(cell);},450);
    }
   }
  });
  wrap.addEventListener('click',e=>{
   if(performance.now()<suppressUntil&&!e.target.closest('.mine-zoom')){e.stopPropagation();e.preventDefault();return;}
   if(e.target.classList.contains('mine-board')){const c=cellAt(e.clientX,e.clientY);if(c&&!c.disabled)c.click();}
  },true);
  wrap.addEventListener('contextmenu',e=>{if(performance.now()-lastLong<900){e.stopPropagation();e.preventDefault();}},true);
 }
 addEventListener('resize',()=>{if(S.screen==='minePlay'||S.screen==='extraPlay')applyZoom();});

 // ---------------------------------------------------------------- 準備画面
 function setup(on=false){onlineMode=on;go('mineSetup');}
 function setMode(value) {
  if (value!=='coop' && value!=='versus') return;
  playType=value;
  store.set('minePlayType',value);
  render();
 }
 function levelCards(key,active){
  const best=bests();
  return `<div class="mine-levels" data-seg="${key}">${Object.entries(LEVELS).map(([id,v])=>{
   const k=1.25;
   return `<button data-v="${id}" aria-pressed="${id===active}"><span class="mine-shape"><i style="width:${Math.round(v.w*k)}px;height:${Math.round(v.h*k)}px"></i></span><b>${v.label}</b><small>${v.w} × ${v.h} ・ 地雷 ${v.mines}</small>${best[id]?`<small class="best">自己ベスト ${fmtBest(best[id])}</small>`:''}</button>`;}).join('')}</div>`;
 }
 function setupHtml() {
  const versus = playType==='versus';
  const room = roomActive();
  const on = versus ? room : (onlineMode || canStartExtraMatch()) && room;
  const mode = setupPanel('遊び方', setupRow('プレイモード',seg('mine:mode', [['coop','協力'],['versus','対戦']], playType)));
  const activeLevel = versus ? mineVersus.selectedLevel : level;
  const details = mineVersus.setupPanels();
  const onlyVersus = html => `<fieldset class="setup-availability" ${versus ? '' : 'disabled'}>${html}</fieldset>`;
  const rules = setupPanel('ルール', `<div class="mine-levels-label">広さ</div>` + levelCards(versus ? 'mine-versus:level' : 'mine:level', activeLevel) +
    setupRow('運任せのない盤面',sw('mine:noGuess',personal.noGuess),'推測しなくても論理だけで解ける配置にします。') + onlyVersus(details.finish));
  const action = versus ? (room ? 'data-mine-vs-start' : 'data-go="room"') : 'data-mine-start';
  const participants = versus && !room
    ? setupPanel('人数と相手', setupRow('対局', '<b>ルームで募集</b>'))
    : extraParticipants(on);
  return extraSetupLayout('mine', on, mode + rules + participants, onlyVersus(details.rules) + personalOptions(!versus,on),
    action, {label:versus && !room?'ルームへ':'スタート',modeLabel:versus?'みんなで遊ぶ':undefined});
 }

 // ---------------------------------------------------------------- 対局
 function start() {
  if (canStartExtraMatch()) onlineMode=true;
  if (onlineMode && !canStartExtraMatch()) return;
  const seed=crypto.getRandomValues(new Uint32Array(1))[0];
  board=new Board(level,seed);started=0;elapsed=0;flagMode=personal.firstFlag;history=[];lastVersion=0;matchId=`${Date.now()}-${seed}`;generating=0;res=null;shownStatus='playing';newBest=false;setExtraResult(null);
  Z.s=1;Z.x=0;Z.y=0;
  go('minePlay');if(onlineMode)publish();
 }
 function publish(){if(!onlineMode||!board||netApi?.role!=='host')return;netApi.writeState({mine:{id:matchId,phase:'playing',level,seed:board.seed,version:lastVersion,board:board.snapshot()}}).catch(e=>console.warn('[Mine]',e));}
 function remote(state){const s=state?.mine;if(!s||s.phase!=='playing'){if(onlineMode&&S.screen==='minePlay'&&netApi?.role==='guest')go('menu');return;}if(netApi?.role==='host'||s.id===ignoreId)return;if(!LEVELS[s.level]||!Number.isInteger(s.seed)||!Number.isInteger(s.version))return;if(s.id!==matchId){onlineMode=true;matchId=s.id;level=s.level;board=new Board(level,s.seed);lastVersion=-1;started=performance.now();elapsed=0;res=null;shownStatus='playing';newBest=false;setExtraResult(null);flagMode=personal.firstFlag;Z.s=1;Z.x=0;Z.y=0;S.screen='minePlay';render();}if(s.version<=lastVersion)return;try{board.restore(s.board);lastVersion=s.version;redraw();}catch(e){console.warn('[Mine] invalid shared board',e);}}
 const slotOf=uid=>{const p=uid&&fbState?.players?.[uid];return Number.isInteger(p?.slot)?p.slot:0;};
 function actionFromGuest(act){if(netApi?.role!=='host'||!onlineMode||!board||act.id!==matchId)return;if(!['open','flag','undo'].includes(act.move)||!Number.isInteger(act.cell))return;if(act.move==='undo')undo();else move(act.cell,act.move==='flag',slotOf(act.uid));}
 function undo(){if((onlineMode&&netApi?.role!=='host')||!history.length||board?.status!=='lost')return;const snap=history.pop();board=new Board(level,board.seed);board.restore(snap);lastVersion++;publish();redraw();}
 function requestUndo(){if(!onlineMode||netApi?.role==='host')undo();else netApi?.sendAction({type:'MINE',id:matchId,move:'undo',cell:0}).catch(e=>console.warn('[Mine]',e));}
 function stop(){if(onlineMode&&netApi?.role==='host')netApi.writeState({mine:null}).catch(()=>{});else if(onlineMode)ignoreId=matchId;board=null;matchId=null;onlineMode=false;history=[];generating=0;}
 const codes=()=>board.opened.map((_,i)=>board.code(i));
 const paintOpts=()=>({attr:'data-mine-cell',cols:board.w,origin:performance.now()-lastTap.at<800?lastTap.cell:-1});
 const ZOOM_RESET_SVG='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
 // 下の操作の案内(PC のみ。スマホは CSS で隠す)。左右の入れ替えの設定に合わせる
 function legendHtml(){
  const sw=personal.swapButtons,k=t=>`<kbd>${t}</kbd>`;
  return `<div class="mine-legend" aria-hidden="true"><span>${k(sw?'右クリック':'左クリック')}開く</span><span>${k(sw?'左クリック':'右クリック')}旗</span><span>${k('数字を中クリック / 左右同時')}まとめて開く</span><span>${k('ホイール')}拡大・縮小(6倍まで)</span><span>${k('ドラッグ')}移動</span></div>`;
 }
 function playHtml() {
  if (!board) return '';
  const members = onlineMode ? activeMembers() : [{slot:0,name:meName()}];
  const seats = `<div class="seats">${members.map(p=>`<div class="seat"><i class="dot" style="background:${SEAT_COLORS[p.slot]}"></i><span class="nm">${esc(p.name)}</span></div>`).join('')}</div>`;
  const tap = seg('mine:tap',[['open','開く'],['flag','旗']],flagMode?'flag':'open');
  // 側板の案内の文(安全なマスを…/地雷を踏みました/クリア！)と、地雷の数・進捗は出さない。画面(上の枠・盤・カットイン・結果)で分かる(2026-11-30 ユーザー指示)
  const content = setupPanel('操作',setupRow('マスの操作',tap));
  const actions = ruleButton('mine')+`<button class="btn" data-mine-undo ${board.status==='lost'?'':'hidden'}>${ic('undo')}待った</button>`;
  if (MOBUI.onPage()) return MOBUI.page({id:'mine',title:'マインスイーパー',exit:'data-mine-exit',tops:mineTops(onlineMode),dock:false,stage:'mine-stage',
    raw:`<div class="mp-mine"><div class="mine-foot"><span>${FLAG_SVG('var(--ml-teal,'+SEAT_COLORS[0]+')').replace('<svg','<svg class="mine-foot-flag"')} <b id="mineFlags">${board.mines-board.flags.filter(Boolean).length}</b></span><span id="mineTime"></span></div>
      ${onlineMode?`<div class="mine-chips">${members.map(p=>`<span><i style="background:${SEAT_COLORS[p.slot]}"></i>${esc(p.name)}</span>`).join('')}</div>`:''}
      <div class="mine-boardwrap" style="--mine-cols:${board.w};--mine-rows:${board.h}"><div id="boardwrap" class="mine-board">${codes().map((c,i)=>cellHtml(c,i,paintOpts())).join('')}</div><button class="mine-zoom" data-mine-zoomreset hidden aria-label="拡大を戻す">${ZOOM_RESET_SVG}</button><div class="mine-gen" id="mineGen" hidden>運任せのない盤面を作っています…</div></div>
      <div class="mine-tapseg">${tap}</div></div>`,
    result:extraResultLayer(res&&performance.now()>=resAt?res:null)});
  const side = playSide({seats,status:'',actions,on:onlineMode,content});
  return `<div class="screen fit${S.mineChat?' mine-chat-open':''}"><div class="stage mine-stage">
    ${playHeader('マインスイーパー',onlineMode?'みんなで遊ぶ・協力':'ひとりで遊ぶ','data-mine-exit','',mineTopButtons('mine',onlineMode))}
    <div class="mine-boardwrap" style="--mine-cols:${board.w};--mine-rows:${board.h}"><div id="boardwrap" class="mine-board">${codes().map((c,i)=>cellHtml(c,i,paintOpts())).join('')}</div><button class="mine-zoom" data-mine-zoomreset hidden aria-label="拡大を戻す">${ZOOM_RESET_SVG}</button><div class="mine-gen" id="mineGen" hidden>運任せのない盤面を作っています…</div></div>
    <div class="mine-foot"><span class="mf-flags">${FLAG_SVG('var(--ml-teal,'+SEAT_COLORS[0]+')').replace('<svg','<svg class="mine-foot-flag"')} <b id="mineFlags">${board.mines-board.flags.filter(Boolean).length}</b><b class="mfp" id="mineFlagsPc">${board.flags.filter(Boolean).length}/${board.mines}</b><i class="mfp sep"></i><span class="mfp" id="minePercentPc">${board.percent}%</span></span><span id="mineTime">${fmtTime(board.status==='playing'&&started?performance.now()-started:elapsed)}</span><span id="minePercent">${board.percent}%</span></div>
    ${onlineMode?`<div class="mine-chips">${members.map(p=>`<span><i style="background:${SEAT_COLORS[p.slot]}"></i>${esc(p.name)}</span>`).join('')}</div>`:''}
    <div class="mine-tapseg">${tap}</div>
    ${legendHtml()}
    ${playGear()}<div class="cutlayer" id="cutlayer"></div>${extraResultLayer(res&&performance.now()>=resAt?res:null)}</div>${side}</div>`;
 }
 function mounted(){if(S.screen!=='minePlay'||!board)return;tick();mlLoad();const el=$('#boardwrap.mine-board');if(el){el._codes=codes();el._fog=false;el._dis=false;}mountZoom(cell=>move(+cell.dataset.mineCell,true),cell=>move(+cell.dataset.mineCell,false));}
 function redraw(){
  if(S.screen!=='minePlay'||!board)return;
  paint($('#boardwrap.mine-board'),codes(),paintOpts());
  const undoButton=$('[data-mine-undo]');if(undoButton)undoButton.hidden=board.status!=='lost';
  const f=document.getElementById('mineFlags');if(f)f.textContent=board.mines-board.flags.filter(Boolean).length;
  const fp=document.getElementById('mineFlagsPc');if(fp)fp.textContent=board.flags.filter(Boolean).length+'/'+board.mines;
  const pp=document.getElementById('minePercentPc');if(pp)pp.textContent=board.percent+'%';
  const p=document.getElementById('minePercent');if(p)p.textContent=board.percent+'%';
  tick();
  if(board.status!==shownStatus){
   shownStatus=board.status;
   if(board.status==='playing'){res=null;setExtraResult(null);}
   else{
    if(!elapsed&&started)elapsed=performance.now()-started;
    // 原作(MineLink)と同じ: カットインは出さない。勝ちは勝ちの音のあと 1.1 秒、負けは爆発と残りの地雷を見せて 1.8 秒で結果の画面
    const hold=board.status==='won'?1100:1800;
    if(board.status==='won')mlPlay('WIN');
    res=resultBox();resAt=performance.now()+hold;setExtraResult(res,hold);
   }
  }
 }
 // 終わった後の画面(MineLink の結果の画面と同じ中身: 勝ち負け・広さ・タイム・自己ベスト、もう一度・メニュー)
 function resultBox(){
  const won=board.status==='won',host=!onlineMode||netApi?.role==='host';
  return {title:won?(onlineMode?'成功！':'クリア！'):(onlineMode?'失敗…':'ゲームオーバー'),
   sub:`${LEVELS[level].label}　${fmtBest(elapsed)}`+(newBest?'　自己ベスト更新':''),
   exit:'data-mine-exit',again:host?'data-mine-again':'',undo:won?'':'data-mine-undo',
   wait:host?'':'ホストが次を始めるのを待っています',online:onlineMode};
 }
 function tick(){const t=document.getElementById('mineTime');if(t&&board)t.textContent=fmtTime(board.status==='playing'&&started?performance.now()-started:elapsed);}
 // 最初に開いたマスから、論理だけで解ける配置を作る(ホストだけ。作っている間は操作を受け付けない)
 function generate(i){
  const b=board,id=matchId,token=++generating;
  // 「作っています」は、すぐ終わる時は出さない(一瞬だけ出て消えるのが見にくい 2026-12-02 ユーザー指示)。1.2 秒以上かかる時だけ出し、出したら 0.8 秒は残す
  let shownAt=0;const show=setTimeout(()=>{const g=$('#mineGen');if(g&&generating===token){g.hidden=false;shownAt=performance.now();}},1200);
  MineNoGuess.generateAsync(b.w,b.h,b.mines,i,b.seed).then(r=>{
   clearTimeout(show);const hide=()=>{const g=$('#mineGen');if(g)g.hidden=true;};if(shownAt)setTimeout(hide,Math.max(0,800-(performance.now()-shownAt)));else hide();
   if(generating!==token||board!==b||matchId!==id)return;
   generating=0;
   if(r?.layout)b.setLayout(r.layout,i);
   move(i,false);
  });
 }
 function move(i,flag=flagMode,slot=null){
  if(!board||board.status!=='playing'||!Number.isInteger(i)||i<0||i>=board.mine.length||generating)return;
  if(slot==null){lastTap={cell:i,at:performance.now()};slot=onlineMode?slotOf(netApi?.uid):0;}
  if(onlineMode&&netApi?.role==='guest'){netApi.sendAction({type:'MINE',id:matchId,move:flag?'flag':'open',cell:i}).catch(e=>console.warn('[Mine]',e));return;}
  if(!flag&&!board.placed&&!board.flags[i]&&personal.noGuess){generate(i);return;}
  const before=board.status,snap=board.snapshot();
  if(flag)board.flag(i,slot+1);
  // 時計は、実際にマスが開いた時から(旗の立ったマスを押しただけでは動かさない。QA PC-MINE-02)
  else{if(board.opened[i])board.chord(i);else if(!board.flags[i]){if(!started)started=performance.now();board.open(i);}}
  history.push(snap);if(history.length>30)history.shift();
  if(onlineMode){lastVersion++;publish();}
  if(before!==board.status){
   elapsed=performance.now()-started;
   if(board.status==='won'&&!onlineMode){
    const stats=store.get('stats',{}),v=stats.solo_mine||[0];v[0]++;stats.solo_mine=v;store.set('stats',stats);
    const best=bests();if(!best[level]||elapsed<best[level]){best[level]=Math.round(elapsed);store.set('mineBest',best);newBest=true;}
   }
  }
  redraw();
 }
 /* シングルプレイで設定・確認を開いている間は、タイマーを止める(開いていた時間を started に足して差し引く)。
    協力プレイ(onlineMode)では止めない */
 let pauseMark=0;
 setInterval(()=>{
  if(S.screen!=='minePlay'||!board){pauseMark=0;return;}
  const pz=!onlineMode&&typeof modalPause==='function'&&modalPause();
  if(pz){if(started&&!pauseMark)pauseMark=performance.now();return;}
  if(pauseMark){if(started)started+=performance.now()-pauseMark;pauseMark=0;}
  if(board.status==='playing'&&started)tick();
 },250);
 return{chord:i=>move(i,false),ZOOM_RESET_SVG,mlLoad,mlPlay,setup,setupHtml,setMode,start,playHtml,mounted,move,exit,personal,personalOptions,setPersonal,remote,actionFromGuest,requestUndo,stop,Board,LEVELS,paint,cellHtml,mountZoom,resetZoom,resetZoomState:()=>{Z.s=1;Z.x=0;Z.y=0;},longPressedRecently:()=>performance.now()-lastLong<900,get level(){return level},set level(v){if(Object.hasOwn(LEVELS,v)){level=v;store.set('mineCoopLevel',v);}},get flagMode(){return flagMode},set flagMode(v){flagMode=!!v},get board(){return board}};
})();
