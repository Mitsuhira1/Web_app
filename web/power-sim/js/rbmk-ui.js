/* power-sim / 1号機 RBMK — 増やした画面(炉心・燃料 / 給水・復水 / タービン・復水器 / 記録・保守)の表示
 * 値は rbmk-bop.js の getState()(マルチプレイのゲストはホストから届いた同じ形の値)と sim.getState() から出す。
 * 盤の部品には data-v(数値の文字)・data-l(ランプ)・data-o(押されたボタン)・data-m(帯の針 %)・data-dis(押せない)を付ける。
 * 操作は data-act のまま app.js の doAct に渡る。ここが出すのは燃料の格子のクリック(チャンネル選び)だけ。 */
(function(){
'use strict';
// 盤全体から探す時は js/domq.js(PPQ)が覚えた結果を使う(毎フレーム探し直さない。返す配列は読むだけ)
var $=function(s,r){return r?r.querySelector(s):(window.PPQ?PPQ.one(s):document.querySelector(s))};
var $$=function(s,r){return r?Array.prototype.slice.call(r.querySelectorAll(s)):(window.PPQ?PPQ.all(s):Array.prototype.slice.call(document.querySelectorAll(s)))};
function clamp(v,a,b){return v<a?a:(v>b?b:v)}
// toLocaleString(…, 桁の指定) は呼ぶたびに書式の物を作り直して重いので、同じ書式の物を桁数ごとに使い回す(結果の文字は同じ)
var NF={};function nf(d){return NF[d]||(NF[d]=new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}))}
function fmt(n,d){var f=Math.pow(10,d||0);var v=Math.round(Number(n)*f)/f;if(v===0)v=0;return nf(d||0).format(v)}
function sgn(n,d){var f=Math.pow(10,d||0);var r=Math.round(Number(n)*f)/f;if(r===0)return fmt(0,d);return (r>0?'+':'-')+fmt(Math.abs(r),d)}
function setTxt(el,v){if(el._b!==v){el._b=v;el.textContent=v}}
var B=window.RbmkBOP||{GRID_N:20,B_LIMIT:22,REPAIR_LIST:[],EQUIP:{},F:5800,VF:function(p){return p}};
var N=B.GRID_N, F=B.F;

var sel=-1;          // 選んだ燃料チャンネル(cells の番号)
var selRep=null, selEq=null;     // 現場報告で選んだ行(報告の id)。選んでいない時は、まだ手を付けていない一番新しい報告が相手
var repRows=null, repWins={};   // 現場報告の固定12行と、修理・交換の状態窓(作り直さず文字と色だけ差し替える)
var onAct=null;
var prevN=null, nRate=0, curPumps=null;

// ---- 作るだけの部品 ----
function vbtn(act,o,txt){return '<button data-act="'+act+'" data-o="'+o+'">'+txt+'</button>'}
function build(){
  var fw=$('#fwRows'); if(fw)fw.outerHTML='<div class="pps-cells winb" id="fwRows">'+[1,2,3,4,5].map(function(i){
    return '<div class="prow"><span class="pn mw2">ПЭН-'+i+'</span><span class="stat" data-s="fw'+i+'" data-lens="am">運転</span><button data-act="fw-start-'+i+'" data-lens="gn" data-sl="fw'+i+':on">起動</button><button data-act="fw-stop-'+i+'" data-lens="rd" data-sl="fw'+i+':off">停止</button><span class="dig"><span data-v="fw'+i+'f">0</span> <span class="unit">t/h</span></span></div>'}).join('')+'</div>';
  var rbd=$('#repBody'); if(rbd){
    var rh='';
    for(var i=0;i<12;i++)rh+='<div class="logrow"><span class="c-no">'+String(i+1).padStart(2,'0')+'</span><span class="c-tm"></span><span class="c-eq"></span><span class="c-st"><span class="stx"></span><span class="rem"></span></span><span class="c-se"><i class="stamp"></i></span></div>';
    rbd.innerHTML=rh;
    repRows=$$('.logrow',rbd).map(function(row){return {row:row,tm:row.querySelector('.c-tm'),eq:row.querySelector('.c-eq'),stx:row.querySelector('.stx'),rem:row.querySelector('.rem'),stamp:row.querySelector('.stamp')}});
    rbd.addEventListener('click',function(ev){
      var tr=ev.target.closest&&ev.target.closest('[data-rep]'); if(!tr)return;
      selRep=+tr.dataset.rep; selEq=null; if(lastS&&lastBs)paint(lastS,lastBs);
    });
    // キーボードでも報告を選べるように(Enter・Space)
    rbd.addEventListener('keydown',function(ev){
      if(ev.key!=='Enter'&&ev.key!==' ')return;var tr=ev.target.closest&&ev.target.closest('[data-rep]');if(!tr)return;
      ev.preventDefault();selRep=+tr.dataset.rep;selEq=null;if(lastS&&lastBs)paint(lastS,lastBs);
    });
  }
  var rl=$('#repList'); if(rl){
    rl.innerHTML=B.REPAIR_LIST.map(function(id){
      // 機器の状態の一覧(ボタンは置かない。2026-12-12 ユーザーの指示)。窓を押すと連絡票でその機器の報告を選ぶ(報告が消えていれば作り直す)
      return '<div class="repunit" data-act="rep-open-'+id+'" data-repeq="'+id+'"><div class="repplate">'+B.EQUIP[id]+'</div><div class="repctrl"><span class="repwin"><span class="wl"><span class="wlt">正常</span><span class="wt"></span></span></span></div></div>'}).join('');
    rl.addEventListener('click',function(ev){var u=ev.target.closest&&ev.target.closest('[data-repeq]');if(!u)return;selEq=u.dataset.repeq;selRep=-1;if(lastS&&lastBs)paint(lastS,lastBs)});
    repWins={};$$('.repunit',rl).forEach(function(u,i){repWins[B.REPAIR_LIST[i]]={win:u.querySelector('.repwin'),wlt:u.querySelector('.wlt'),wt:u.querySelector('.wt')}});
  }
  var t9=$('#trend9'); if(t9){
var t9n=function(k){return TRENDS.filter(function(t){return t.k===k})[0].label};
    t9.innerHTML=T9.map(function(k,i){return '<div class="t9c"><div class="t9h"><span class="t9n">'+(i+1)+'</span><span class="t9l">'+t9n(k)+'</span><span class="dig" data-cells="5"><span class="t9v">----</span><span class="unit"></span></span><button class="nosq" data-t9="'+i+'"><b>'+(i+1)+'</b><span>選択</span></button></div><canvas></canvas></div>'}).join('')+'<div class="t9one"><canvas></canvas></div>';
    // 「選択」を押すたびに、ほかの記録計が使っていない次の量へ切り替わる
    t9.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-t9]');if(!b)return;var i=+b.dataset.t9,n=TRENDS.findIndex(function(t){return t.k===T9[i]});
      do{n=(n+1)%TRENDS.length}while(T9.indexOf(TRENDS[n].k)>=0);
      T9[i]=TRENDS[n].k;b.parentNode.querySelector('.t9l').textContent=TRENDS[n].label;if(window.PPLangApply)PPLangApply(b.parentNode);try{localStorage.setItem('pps-rbmk-trend9',JSON.stringify(T9))}catch(x){}});
  }
  var tp=$('#trendPick'); if(tp)tp.innerHTML=TRENDS.map(function(t){return '<label><input type="checkbox" data-trend="'+t.k+'"'+(trendOn[t.k]?' checked':'')+'><i style="background:'+t.color+'"></i>'+t.label+'</label>'}).join('');
  // 同期検定器: 丸い計器は js/dial.js(PPDial)だけで描く
  if($('#syncSvg'))PPDial.syncFill('syncSvg','syncNeedle');
  // 発電機の丸い計器(2026-12-08 案C)
  if($('#dGenHz')){PPDial.fill('dGenHz',{min:46,max:54,major:2,minor:4,unit:'Hz',digits:0});PPDial.fill('dGenKv',{min:0,max:25,major:5,minor:5,unit:'kV'});PPDial.fill('dGenMW',{min:0,max:1200,major:300,minor:5,unit:'MW'});}

  // 燃料の格子: クリック・測定子のドラッグでチャンネルを選ぶ
  var cv=$('#fuelCore');
  function pick(cx,cy){
    var r=cv.getBoundingClientRect(); if(!r.width)return;
    var x=Math.floor((cx-r.left)/r.width*N), y=Math.floor((cy-r.top)/r.height*N);
    var st=lastBs; if(!st)return;
    var i=st.xy.indexOf(y*N+x); if(i>=0){sel=i;drawFuel(st,true);paint(lastS,st)}
  }
  if(cv)cv.addEventListener('click',function(e){pick(e.clientX,e.clientY)});
  var pr=$('#fuelProbe');
  if(pr){
    var drag=false;
    pr.addEventListener('pointerdown',function(e){drag=true;pr.setPointerCapture(e.pointerId);pr.style.cursor='grabbing';e.preventDefault()});
    pr.addEventListener('pointerup',function(e){if(!drag)return;drag=false;pr.style.cursor='';var el=document.elementFromPoint(e.clientX,e.clientY);if(el&&el.id==='fuelCore')pick(e.clientX,e.clientY)});
    pr.addEventListener('pointercancel',function(){drag=false;pr.style.cursor=''});
  }
  document.addEventListener('change',function(e){var t=e.target;if(t&&t.dataset&&t.dataset.trend){trendOn[t.dataset.trend]=t.checked;try{localStorage.setItem('pps-rbmk-trend',JSON.stringify(trendOn))}catch(_){}}});
}

// ---- 記録計で選べる値 ----
var TRENDS=[
  {k:'power',label:'熱出力',color:'#a0271c',get:function(p){return p.power*100},lo:0,hi:120,unit:'%'},
  {k:'press',label:'分離器圧力',color:'#27407e',get:function(p){return p.press},lo:0,hi:8,unit:'MPa'},
  {k:'level',label:'分離器水位',color:'#4a7d3a',get:function(p){return (p.level||0)*100},lo:-150,hi:150,unit:'mm'},
  {k:'logFlux',label:'LOG FLUX',color:'#1e6b52',get:function(p){return p.logFlux!=null?p.logFlux:Math.log10(Math.max(p.power||1e-9,1e-9))},lo:-7,hi:1,dec:0,unit:'dec'},
  {k:'period',label:'周期 T',color:'#b85d19',inv:true,get:function(p){return p.period!=null&&isFinite(p.period)&&p.period?p.period:Infinity},lo:-20,hi:20,dec:0,unit:'s'},
  {k:'rodPos',label:'棒位置',color:'#5b4b8a',get:function(p){return p.rodCm!=null?p.rodCm:0},lo:0,hi:700,dec:0,unit:'cm'},
  {k:'xe',label:'Xe-135',color:'#7a4a8c',get:function(p){return p.xe},lo:0,hi:2,dec:1,unit:'p.u.'},
  {k:'rpm',label:'回転数',color:'#8a6a3a',get:function(p){return p.rpm||0},lo:0,hi:3600,unit:'rpm'},
  {k:'vac',label:'復水器 真空',color:'#3a7a7a',get:function(p){return p.vac||0},lo:0,hi:100,unit:'kPa'},
  {k:'da',label:'脱気器 水位',color:'#555',get:function(p){return p.da||0},lo:0,hi:3.2,dec:1,unit:'m'},
  {k:'feed',label:'給水流量',color:'#9a7a20',get:function(p){return (p.feed||0)*100},lo:0,hi:120,unit:'%'}
];
var trendOn={power:true,press:true,level:true};
try{var tj=JSON.parse(localStorage.getItem('pps-rbmk-trend')||'null');if(tj&&typeof tj==='object')trendOn=tj}catch(e){}
function histPoint(s,bs){
  var nuc=s.nuclear||{};
  return {t:s.t,power:s.powerFrac,press:s.drumPressureMPa,xe:s.xenon,level:s.drumLevelIndicated,feed:s.feedFlowFrac,
    logFlux:nuc.logFlux!=null?nuc.logFlux:Math.log10(Math.max(s.powerFrac||1e-9,1e-9)),
    period:nuc.periodS!=null?nuc.periodS:Infinity,
    rodCm:(s.rodInsertion||0)*700,
    lfRad:s.local&&s.local.ok?s.local.radDev:null,lfAo:s.local&&s.local.ok?s.local.ao:null,lfMax:s.local?s.local.maxPct:null,
    nisIr:nuc.nis?Math.log10(Math.max(nuc.nis.ranges.IR.n,1e-12)):null,nisSr:nuc.nis?Math.log10(Math.max(nuc.nis.ranges.SR.cps||0,1)):null,nisPr:nuc.nis?nuc.nis.ranges.PR.n*100:null,
    rpm:bs?bs.tb.rpm:0,vac:bs?bs.cond.vac:0,da:bs?bs.da.level:0,hw:bs?bs.hw.level:0,vib:bs?bs.tb.vib:0,mw:s.electricMW||0};
}
function trendSeries(){return TRENDS.filter(function(t){return trendOn[t.k]})}
// 9 点の記録計: 点ごとに記録する量(既定は 熱出力・圧力・水位・給水・回転数・真空・脱気器・棒位置・Xe)
var T9=['power','press','level','feed','rpm','vac','da','rodPos','xe'];
try{var t9j=JSON.parse(localStorage.getItem('pps-rbmk-trend9')||'null');if(Array.isArray(t9j)&&t9j.length===9)T9=t9j.map(function(k,i){return TRENDS.some(function(t){return t.k===k})?k:T9[i]});
  T9.forEach(function(k,i){if(T9.indexOf(k)<i)T9[i]=TRENDS.filter(function(t){return T9.indexOf(t.k)<0})[0].k})   // 同じ量を 2 台で記録しない
}catch(e){}
// 9 点の記録計の量を読む・入れる(マルチで全員同じにする。js/multiplayer.js)
function t9io(v){
  if(v&&v.length===9&&v.every(function(k,i){return v.indexOf(k)===i&&TRENDS.some(function(t){return t.k===k})}))document.querySelectorAll('#trend9 .t9c').forEach(function(c,i){
    if(T9[i]===v[i])return;T9[i]=v[i];c.querySelector('.t9l').textContent=TRENDS.filter(function(t){return t.k===v[i]})[0].label;if(window.PPLangApply)PPLangApply(c.querySelector('.t9h'))});
  return document.getElementById('trend9')?T9.slice():null;
}
function drawT9(draw,last){
  var cs=document.querySelectorAll('#trend9 .t9c');
  // 盤では 1 台の画面に 9 点を出し、下の 1〜9 のボタンで点ごとの量を切り替える(スマホは 1 点ずつ)
  if(!document.body.classList.contains('sim-mobile'))return draw(document.querySelector('#trend9 .t9one canvas'),T9.map(function(k){return TRENDS.filter(function(t){return t.k===k})[0]}));
  for(var i=0;i<cs.length;i++){var se=TRENDS.filter(function(t){return t.k===T9[i]})[0];if(!se)continue;
    draw(cs[i].querySelector('canvas'),[se]);
    var v=last?se.get(last):NaN,el=cs[i].querySelector('.t9v'),u=cs[i].querySelector('.t9h .unit'),t=isFinite(v)?v.toFixed(se.dec!=null?se.dec:(Math.abs(v)<10?2:0)):'----';
    if(el.textContent!==t)el.textContent=t;if(u.textContent!==(se.unit||''))u.textContent=se.unit||''}
}

// ---- 燃料の格子の絵 ----
function col(b){
  if(b<0)return '#2c302b';
  var t=Math.min(1,b/20),a=[207,224,168],m=[217,181,80],z=[138,106,58];
  var p=t<.5?a:m,q=t<.5?m:z,u=t<.5?t*2:(t-.5)*2;
  return 'rgb('+[0,1,2].map(function(k){return Math.round(p[k]+(q[k]-p[k])*u)}).join(',')+')';
}
var lastFuelDraw=0;
function drawFuel(bs,force){
  var cv=$('#fuelCore'); if(!cv)return;
  var now=performance.now(); if(!force&&now-lastFuelDraw<400)return; lastFuelDraw=now;
  var ctx=cv.getContext('2d'),W=cv.width,c=W/N;
  ctx.fillStyle='#585d55';ctx.fillRect(0,0,W,W);
  var used={};
  bs.xy.forEach(function(xy,i){
    used[xy]=1;
    var x=xy%N,y=Math.floor(xy/N),b=bs.cells[i];
    ctx.fillStyle=col(b);ctx.fillRect(x*c+1,y*c+1,c-2,c-2);
    if(b>B.B_LIMIT){ctx.strokeStyle='#b03024';ctx.lineWidth=3;ctx.strokeRect(x*c+2.5,y*c+2.5,c-5,c-5)}
  });
  // 制御棒の位置(燃料の無い穴)
  var R=N/2;
  for(var y=0;y<N;y++)for(var x=0;x<N;x++){
    if(used[y*N+x])continue;
    var dx=x+.5-R,dy=y+.5-R; if(Math.sqrt(dx*dx+dy*dy)>R)continue;
    ctx.fillStyle='#3a3f38';ctx.fillRect(x*c+1,y*c+1,c-2,c-2);
    ctx.fillStyle='#c6c2ae';ctx.beginPath();ctx.arc(x*c+c/2,y*c+c/2,c*0.18,0,Math.PI*2);ctx.fill();
  }
  function ring(i,color,w){if(i<0||bs.xy[i]==null)return;var xy=bs.xy[i];ctx.strokeStyle=color;ctx.lineWidth=w;ctx.strokeRect(xy%N*c+w/2,Math.floor(xy/N)*c+w/2,c-w,c-w)}
  ring(bs.rzm.ch,'#27407e',4);
  ring(sel,'#141614',3);
}
function chName(bs,i){if(i<0||bs.xy[i]==null)return '--';var xy=bs.xy[i];return (Math.floor(xy/N)+10)+'-'+(xy%N+30)}

// ---- 1 回分の値 ----
var lastS=null,lastBs=null;
function viewMap(s,bs){
  var V={},L={},O={},M={},D={},S={};
  var tb=bs.tb,cd=bs.cond,e=bs.eccs,m=bs.money,sp=bs.spd||{};
  // 運転のランプ: 色は機器ごとに決まった 1 色(変えない)。点灯=運転 / 点滅=回り上がり・惰性で回り下がりの途中 / 消灯=停止。
  // 故障した機器は止まるので、惰性で止まった後は消える(故障は警報で知らせる)
  // S: 回る機器の状態('run' 運転 / 'start' 回り上がり / 'stopping' 惰性で回り下がり / 'stop' 停止)。「運転」の窓と、起動・停止のボタンの光り方に使う(主操作盤と同じ)
  function rl(id,on){var v=sp[id],tr=v!=null&&(on?v<0.95:v>0.05);S[id]=on?(tr?'start':'run'):(tr?'stopping':'stop');return on||tr?'gn'+(tr?' blink':''):''}
  // 弁の「開」「閉」の灯: 全開=開だけ、全閉=閉だけ、途中(動いている間・止まっている間)=両方点く(弁は一瞬では動かない。rbmk-bop.js)
  function vo(id,q){var a=q.inP==null?(q.inl?1:0):q.inP,b=q.outP==null?(q.out?1:0):q.outP;O[id+'inO']=a>0.02;O[id+'inC']=a<0.98;O[id+'outO']=b>0.02;O[id+'outC']=b<0.98}
  function vf(q){return B.VF(q.inP==null?(q.inl?1:0):q.inP)*B.VF(q.outP==null?(q.out?1:0):q.outP)}
  function spd(id,on){var v=sp[id];return v==null?(on?1:0):v}
  // 燃料
  V.newStock=fmt(bs.newStock);V.spent=fmt(bs.spent);V.avgBurn=fmt(bs.avgBurn,1);V.margin=fmt(bs.margin*100);
  V.burnPcm=sgn(bs.burnPcm);V.refuelToday=fmt(bs.refuelToday);V.peak=fmt(bs.peaking,2);M.peak=(bs.peaking-0.8)/1.0*100;
  var ok=sel>=0&&bs.cells[sel]!=null, b=ok?bs.cells[sel]:0, rel=ok?bs.rel[sel]:0;
  V.selCh=ok?chName(bs,sel):'--';
  V.selBurn=ok?(b<0?'—':fmt(b,1)):'—'; V.selLeft=ok?(b<0?'—':fmt(clamp(1-b/B.B_LIMIT,0,1)*100)):'—';
  V.selPow=ok?fmt(rel*s.thermalMW/1661,2):'—'; V.selTemp=ok?fmt(s.coolantTempC+14*rel*s.thermalFrac):'—'; V.selFlow=ok?fmt(s.flowFrac*28*(b<0?0:1),1):'—';
  var z=bs.rzm;
  V.rzmCh=z.ch>=0?chName(bs,z.ch):'--'; O.rzmSpent=z.hold==='spent';O.rzmNew=z.hold==='new';O.rzmEmpty=z.hold!=='spent'&&z.hold!=='new';
  L.rzmIdle=z.st==='idle'?'gn':''; L.rzmConn=z.st==='connected'?'gn':(z.st==='connecting'||z.st==='detaching'?'gn blink':'');
  L.rzmExt=z.st==='extracting'?'wh blink':''; L.rzmLoad=z.st==='loading'?'wh blink':'';
  D.rzmConnect=!ok||z.st!=='idle'; D.rzmExtract=z.st!=='connected'||bs.cells[z.ch]<0; D.rzmLoad=z.st!=='connected'||bs.cells[z.ch]>=0; D.rzmDetach=z.st!=='connected';
  // 出力調整・停止時冷却・ドレン
  V.pset=fmt(bs.rx.pset,1); O.tcorrOn=bs.rx.tcorr;V.tcorrTxt=bs.rx.tcorr?'入':'切'; O.tcorrOff=!bs.rx.tcorr; O.ascramOn=bs.rx.ascram; O.ascramOff=!bs.rx.ascram;
  // インターロック 65-01: 使用/除外(自動 AZ は rx.ascram)
  O.byp_ascram_off=bs.rx.ascram; O.byp_ascram_on=!bs.rx.ascram;
  if(bs.byp)Object.keys(bs.byp).forEach(function(k){O['byp_'+k+'_on']=!!bs.byp[k]; O['byp_'+k+'_off']=!bs.byp[k]});
  var ni=window.PPNukeInst, nuc=s.nuclear;
  V.flux=(ni&&nuc)?ni.fmtFluxPct(nuc.fluxPct):fmt(s.powerFrac*100,1);
  V.logn=(ni&&nuc)?ni.fmtLogFlux(nuc.logFlux):sgn(Math.log10(Math.max(s.powerFrac,1e-9)),2);
  V.nrate=sgn(nRate,2);
  // 核計装タブ(起動・中間・出力レンジの各チャンネル、計数時間、引抜阻止の条件)
  var nis=nuc&&nuc.nis;
  if(ni&&nis){
    nis.channels.forEach(function(c){var k='nis'+c.id.replace('-','');
      O[k+'f']=c.fail; O[k+'d']=c.dev; O[k+'o']=c.ovr||!!c.cpsOvr;
      if(c.range==='SR'){var cps=c.cps||0;V[k]=ni.fmtCps(cps);M[k]=Math.log10(Math.max(cps,1))/5*100;V[k+'sur']=ni.fmtSur(c.surDpm)}
      else if(c.range==='IR'){var lg=Math.log10(Math.max(c.n,1e-12));V[k]=ni.fmtLogDec(lg);M[k]=(lg+8)/8*100;V[k+'per']=ni.fmtPeriod(c.periodS==null?Infinity:c.periodS)}   // 通信で Infinity は null になる
      else{V[k]=fmt(Math.min(c.n*100,999.9),1);M[k]=c.n*100/125*100}
    });
    // 出力レンジの灯: 高=引抜阻止の「中性子束 高」(105 %)、高高=警報「原子炉出力 高」(110 %)
    if(window.PPPrLamps)PPPrLamps.set(O,nis.channels.filter(function(c){return c.range==='PR'}).map(function(c){return c.n*100}),105,110,s.azActive);
    [1,10,100].forEach(function(t){O['ct'+t]=nis.countTime===t});
    O.useSR=nis.ranges.SR.inUse; O.useIR=nis.ranges.IR.inUse; O.usePR=nis.ranges.PR.inUse;
    var why=s.rodBlockWhy||[];
    O.ilPer=why.indexOf('PERIOD_SHORT')>=0; O.ilSur=why.indexOf('SUR_HIGH')>=0; O.ilFlux=why.indexOf('FLUX_HIGH')>=0;
    O.ilDet=why.indexOf('DET_FAIL')>=0||why.indexOf('DET_DEV')>=0; O.ilOrm=why.indexOf('ORM_LOW')>=0; O.ilFlow=why.indexOf('FLOW_LOW')>=0;
    V.nisOrm=(s.ormRods||0).toFixed(1); V.nisFlow=fmt((s.flowFrac||0)*100); V.nisFluxPct=ni.fmtFluxPct(nuc.fluxPct);
  }
  O.rodBlk=!!s.rodBlock;
  // 物理起動(核計装タブ 11-71)
  var su=s.startup;
  if(su){
    O.suOn=su.on;O.suOff=!su.on;O.suHold=!!(su.hold&&su.hold.active);O.suDev=!!su.dev;O.suAuto=!!su.autoOk;
    var cmv=function(v){return v==null?'----':fmt(v,0)};
    V.suEcpRef=cmv(su.ecpRefCm);V.suEcpNow=cmv(su.ecpNowCm);V.suPred=cmv(su.predCm);
    V.suInvM=su.invM==null?'----':Math.min(su.invM,9.999).toFixed(3);
    V.suHoldT=su.hold&&su.hold.active?fmt(Math.min(su.hold.stableT,su.hold.need),0):'--';
  }
  O.ilHold=(s.rodBlockWhy||[]).indexOf('HOLD')>=0;
  // 局所出力タブ(12-10・12-11): 検出器に信号が無い低い出力では窓は「---」
  var lf=s.local;
  if(lf){
    O.larOn=lf.lar;O.larOff=!lf.lar;O.larAct=lf.act;O.larLim=lf.lim;O.lfHigh=(s.alarms||[]).some(function(a){return a.id==='LOCAL_HIGH'});
    for(var li=0;li<8;li++)V['lf'+li]=lf.ok?fmt(lf.rel[li],1):'---.-';
    V.lfRad=lf.ok?fmt(lf.radDev,1):'--.-';V.lfAo=lf.ok?fmt(lf.ao,1):'--.-';V.lfMax=fmt(lf.maxPct,1);
    for(li=0;li<4;li++)V['lfT'+li]=fmt(lf.trim[li],1);
    V.lfXeU=lf.xeU==null?'---':fmt(lf.xeU*100,0);V.lfXeL=lf.xeL==null?'---':fmt(lf.xeL*100,0);   // 定格の釣り合いの Xe = 100
  }
  [0,1].forEach(function(k){var q=bs.sdc[k],n=k+1;L['sdc'+n]=rl('sdc'+n,q.run);vo('sdc'+n,q);V['sdc'+n+'f']=fmt(bs.sdcFlow[k])});
  V.coolT=fmt(s.coolantTempC);V.mcpVib=fmt(bs.mcpVib||0,1);O.acOn=!bs.acOff; V.fuelMax=fmt(s.fuelTempC);
  O.drainAuto=bs.drain.mode==='auto';O.drainOpen=bs.drain.mode==='open';O.drainClose=bs.drain.mode==='close';V.drainPos=fmt(bs.drain.pos*100);
  // ECCS
  V.eccsFlow=fmt(e.flow*F); V.eccsP1f=fmt(e.p[0]?0.06*F*e.vPos:0); V.eccsP2f=fmt(e.p[1]?0.06*F*e.vPos:0); V.eccsDrpm=fmt(e.d.rpm);V.eccsDset=fmt(e.d.set);
  L.eccsP1=rl('eccsP1',e.p[0]); L.eccsP2=rl('eccsP2',e.p[1]);
  var dset=e.d.set||1500, dtr=e.d.run?!(e.d.brk||e.d.brk===undefined&&e.d.rpm>=0.95*dset):e.d.rpm>0.05*dset; L.eccsD=e.d.run||dtr?'gn'+(dtr?' blink':''):'';
  O.eccsVauto=e.vMode==='auto';O.eccsVopen=e.vMode==='open';O.eccsVclose=e.vMode==='close';V.eccsV=fmt(e.vPos*100);
  // 給水・復水
  V.cstA=fmt(bs.cst[0]*100);V.cstB=fmt(bs.cst[1]*100);M.cstA=bs.cst[0]*100;M.cstB=bs.cst[1]*100;
  bs.mu.forEach(function(r,k){L['mu'+(k+1)]=rl('mu'+(k+1),r)});
  var dw=bs.dw||{run:false,tank:0,cap:0,regen:0,cond:0,flow:0};L.dw=rl('dw',dw.run);V.dwFlow=fmt(dw.flow);V.dwTank=fmt(dw.tank*100);M.dwTank=dw.tank*100;V.dwCap=fmt(dw.cap*100);M.dwCap=dw.cap*100;V.dwCond=fmt(dw.cond,2);M.dwCond=dw.cond/2*100;D.dwRegen=dw.regen>0;
  V.hwLevel=sgn(bs.hw.level);M.hwLevel=(bs.hw.level+400)/8;O.hwAuto=bs.hw.auto;O.hwMan=!bs.hw.auto;V.hwValve=fmt(bs.hw.valve*100);M.hwValve=bs.hw.valve*100;
  var cpN=0;bs.cp.forEach(function(r,k){if(r)cpN++;L['cp'+(k+1)]=rl('cp'+(k+1),r)});V.cpN=String(cpN);V.cpFlow=fmt(bs.cpFlow);
  ['A','B'].forEach(function(n,k){var q=bs.pol[k];L['pol'+n]=q.regen>0?'gn blink':(q.use?'gn':'');O['pol'+n+'use']=q.use;O['pol'+n+'regen']=q.regen>0;V['pol'+n+'cap']=fmt(q.cap*100)});
  V.cond=fmt(bs.conductivity,2);V.ph=fmt(Math.max(6.5,Math.min(9.5,9.3-0.8*Math.max(0,bs.conductivity-0.2))),1);
  V.fvPos=fmt((s.feedValve||0)*100);O.fvAuto=!!s.feedAuto;O.fvMan=!s.feedAuto;   // 給水調節弁(配管操作のタブ)
  V.daLevel=fmt(bs.da.level,2);M.daLevel=bs.da.level/3.2*100;V.daPress=fmt(bs.da.press,2);M.daPress=bs.da.press*100;
  O.daLvAuto=bs.da.lvAuto;O.daLvMan=!bs.da.lvAuto;V.daLv=fmt(bs.da.lvValve*100);M.daLv=bs.da.lvValve*100;O.daStAuto=bs.da.stAuto;O.daStMan=!bs.da.stAuto;V.daSt=fmt(bs.da.stValve*100);M.daSt=bs.da.stValve*100;
  var fwRun=0;bs.fw.forEach(function(f,k){if(f.run&&f.inl&&f.out)fwRun+=spd('fw'+(k+1),true)*vf(f)});
  V.fwN=String(bs.fw.filter(function(f){return f.run}).length);
  bs.fw.forEach(function(f,k){var n=k+1;vo('fw'+n,f);
    L['fw'+n]=rl('fw'+n,f.run);V['fw'+n+'f']=fmt(f.run&&f.inl&&f.out&&fwRun>0?s.feedFlowFrac*F*spd('fw'+n,true)*vf(f)/fwRun+(f.rec||0):0)});
  O.lvl1e=bs.lvl.oneElem;O.lvl3e=!bs.lvl.oneElem;O.fvStartup=!bs.lvl.main;O.fvMain=bs.lvl.main;V.lvlSet=sgn(bs.lvl.set);V.feedTh=fmt(s.feedFlowFrac*F);
  var eff=1e-3,l1=0,l2=0;
  bs.mcp.forEach(function(q,k){var on=curPumps?!!curPumps[k]:true;if(on&&q.inl&&q.out&&!bs.broken['mcp'+(k+1)])eff+=spd('mcp'+(k+1),true)*vf(q)});
  bs.mcp.forEach(function(q,k){var n=k+1,on=curPumps?!!curPumps[k]:true;vo('mcp'+n,q);
    var fl=(on&&q.inl&&q.out&&!bs.broken['mcp'+n])?s.flowFrac*48000*spd('mcp'+n,true)*vf(q)/eff:0;V['mcp'+n+'f']=fmt(fl);if(k<4)l1+=fl;else l2+=fl});
  V.loop1=fmt(l1);V.loop2=fmt(l2);
  // タービン
  L.lube=rl('lube',tb.lube);L.hyd=rl('hyd',tb.hyd);L.tdrain=tb.drainOpen?'wh':'';L.gland=rl('gland',tb.gland);L.tgear=rl('tgear',tb.tgear);
  V.lubeP=fmt(0.12*spd('lube',tb.lube),2);V.hydP=fmt(1.8*spd('hyd',tb.hyd),2);V.glandP=fmt(0.03*spd('gland',tb.gland)*(tb.auxSt!==false?1:0),2);V.auxStP=fmt(tb.auxSt!==false?1.3:0,2);V.tgRpm=fmt(tb.tgear||tb.rpm<30?tb.rpm:0);
  O.tdrainO=tb.drainOpen;O.tdrainC=!tb.drainOpen;O.auxStO=tb.auxSt!==false;O.auxStC=tb.auxSt===false;O.tgearOn=tb.tgear;O.tgearOff=!tb.tgear;
  V.vib=fmt(tb.vib,1);M.vib=tb.vib*10;V.dexp=sgn(tb.dexp,1);M.dexp=(tb.dexp+4)/8*100;V.brgT=fmt(tb.bearingT);M.brgT=tb.bearingT/120*100;V.metalT=fmt(tb.metalT);M.metalT=tb.metalT/400*100;
  V.rpm=fmt(tb.rpm);V.rpmRef=fmt(tb.rpmRef);
  [750,1500,2250,3000].forEach(function(h){O['hold'+h]=tb.hold===h});[1,2,3].forEach(function(r){O['rate'+r]=tb.rate===r});
  O.scAuto=tb.auto;O.scMan=!tb.auto;O.tvStartup=!tb.main;O.tvMain=tb.main;V.tpset=fmt(tb.pset,2);
  var kv=tb.kv!=null?tb.kv:20*Math.min(tb.rpm/3000,1.05);
  V.genHz=fmt(tb.rpm/60,2);V.gridHz=fmt(bs.gridHz,2);V.genKv=fmt(kv,1);
  if($('#dGenHz')){PPDial.set('dGenHz',tb.rpm/60);PPDial.set('dGenKv',kv);PPDial.set('dGenMW',s.electricMW||0);}
  V.excA=fmt(tb.exc||0);M.excA=(tb.exc||0)/6000*100;V.h2P=fmt(tb.h2!=null?tb.h2:0.4,2);M.h2P=(tb.h2!=null?tb.h2:0.4)/0.6*100;V.statT=fmt(tb.statT!=null?tb.statT:30);
  O.avrAuto=tb.avr!==false;O.avrMan=tb.avr===false;O.syncOn=!!tb.syncOn;O.syncOff=!tb.syncOn;
  L.brk=tb.brk?'gn':'';O.brkOn=tb.brk;O.brkOff=!tb.brk;
  V.vac=fmt(cd.vac);M.vac=cd.vac;
  (bs.cw||[]).forEach(function(r,k){L['cw'+(k+1)]=rl('cw'+(k+1),r);V['cw'+(k+1)+'f']=fmt(40*spd('cw'+(k+1),r))});
  L.vp=rl('vp',cd.vp);L.vb=cd.vbOpen?'wh':'';var vbP=cd.vbP==null?(cd.vbOpen?1:0):cd.vbP;O.vbO=vbP>0.02;O.vbC=vbP<0.98;
  O.dumpAuto=bs.dump.auto;O.dumpMan=!bs.dump.auto;V.dumpSet=fmt(bs.dump.set,2);
  V.dumpPos=fmt(bs.dump.auto?bs.dumpFrac/0.3*100:bs.dump.man*100);M.dumpPos=bs.dump.auto?bs.dumpFrac/0.3*100:bs.dump.man*100;V.dumpFlow=fmt(bs.dumpFrac*F);M.dumpFlow=bs.dumpFrac/0.3*100;
  // 収支・HEPA
  V.mSales=sgn(m.sales*1000);V.mFuel=sgn(-m.fuel*1000);V.mStorage=sgn(-m.storage*1000);V.mRepair=sgn(-m.repair*1000);V.mRegen=sgn(-(m.regen+m.water)*1000);V.mBal=fmt(m.bal*1000);   // 円(内部の金額は千円単位。2026-12-12 ユーザーの指示「エンマークにして」)
  V.hepaDp=fmt(bs.hepa.dp,2);M.hepaDp=bs.hepa.dp/2.5*100;V.hepaRad=fmt(bs.hepa.rad,1);M.hepaRad=bs.hepa.rad/4*100;O.hepaO=bs.hepa.open;O.hepaC=!bs.hepa.open;O.hepaBypO=!!bs.hepa.byp;O.hepaBypC=!bs.hepa.byp;V.hepaT=fmt(bs.hepa.T!=null?bs.hepa.T:30);M.hepaT=(bs.hepa.T!=null?bs.hepa.T:30)/120*100;
  var cg=bs.cg||{tgr:0,moist:0,he:0.6,run:true};V.cgTgr=fmt(cg.tgr);M.cgTgr=cg.tgr/800*100;V.cgMoist=fmt(cg.moist,2);M.cgMoist=cg.moist/3*100;V.cgHe=fmt(cg.he*100);O.cgOn=cg.run;O.cgOff=!cg.run;
  var fixing={};(bs.reports||[]).forEach(function(r){if(r.st==='fixing')fixing[r.eq]=1});
  B.REPAIR_LIST.forEach(function(id){D['rep_'+id]=!!fixing[id]||!(bs.broken[id]||id==='hepa')});
  return {V:V,L:L,O:O,M:M,D:D,S:S};
}
function tm(t){t=Math.max(0,Math.floor(t));return String(Math.floor(t/3600)).padStart(2,'0')+':'+String(Math.floor(t/60)%60).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}
function paint(s,bs){
  if(!s||!bs)return;
  var vm=viewMap(s,bs);
  $$('[data-v]').forEach(function(el){var v=vm.V[el.dataset.v];if(v!=null)setTxt(el,v)});
  $$('.lamp[data-l]').forEach(function(el){var c='lamp '+(vm.L[el.dataset.l]||'');if(el.className!==c)el.className=c});
  // 状態の窓(押せない。文字は変えない): 点灯=運転 / ゆっくり点滅=遷移中 / 消灯=停止
  function lit(el,on,bl){if(el.classList.contains('on')!==on)el.classList.toggle('on',on);if(el.classList.contains('blink')!==bl)el.classList.toggle('blink',bl)}
  $$('.stat[data-l]').forEach(function(el){var v=vm.L[el.dataset.l]||'';lit(el,!!v,v.indexOf('blink')>=0)});
  $$('.stat[data-s]').forEach(function(el){var v=vm.S[el.dataset.s]||'stop';lit(el,v!=='stop',v==='start'||v==='stopping')});
  // 起動・停止のボタン: 起動は運転中(回り上がりを含む)、停止は止まっている間(惰性で回り下がりを含む)に光る
  $$('[data-sl]').forEach(function(el){var q=el.dataset.sl.split(':'),v=vm.S[q[0]]||'stop',on=q[1]==='on'?(v==='run'||v==='start'):(v==='stop'||v==='stopping');if(el.classList.contains('on')!==on)el.classList.toggle('on',on)});
  $$('[data-o]').forEach(function(el){var on=!!vm.O[el.dataset.o];if(el.classList.contains('on')!==on)el.classList.toggle('on',on)});
  $$('[data-m]').forEach(function(el){var v=vm.M[el.dataset.m];if(v!=null){var c=clamp(v,0,100);var l=c.toFixed(1)+'%';if(el._l!==l){el._l=l;el.style.left=l;if(el.parentNode)el.parentNode.style.setProperty('--v',c.toFixed(1))}}});
  $$('[data-dis]').forEach(function(el){var d=!!vm.D[el.dataset.dis];if(el.classList.contains('nogo')!==d){el.classList.toggle('nogo',d);el.setAttribute('aria-disabled',d?'true':'false')}});   // 効かない時も見た目は変えない
  // 状態に対して無効な操作は nogo(消さず、押せばボタンの音+注意ビープ。data-dis と同じ付け方)
  function setNg(el,ng){if(el.classList.contains('nogo')!==ng){el.classList.toggle('nogo',ng);el.setAttribute('aria-disabled',ng?'true':'false')}}
  // 起動・停止のペア: 起動は運転中(回り上がりを含む)、停止は停止中(惰性で回り下がりを含む)の間 nogo
  $$('[data-sl]').forEach(function(el){var q=el.dataset.sl.split(':'),v=vm.S[q[0]]||'stop';setNg(el,q[1]==='on'?(v==='run'||v==='start'):(v==='stop'||v==='stopping'))});
  // モード選択のボタン(入/切・開/閉・遮断器の投入/開放など): 既にその状態にある側は nogo
  $$('button[data-o]').forEach(function(el){setNg(el,!!vm.O[el.dataset.o])});
  // ECCS ポンプ・ディーゼル: 現在の状態と同じ側の操作は nogo
  $$('button[data-act]').forEach(function(el){var a=el.dataset.act,m=/^eccs-(start|stop)-(\d|d)$/.exec(a);if(!m)return;
    var run=m[2]==='d'?(bs.eccs&&bs.eccs.d.run):(bs.eccs&&bs.eccs.p[+m[2]-1]===true);
    setNg(el,m[1]==='start'?!!run:!run)});
  var cb=$('#rzmConnect'); if(cb){var a='rzm-connect-'+Math.max(sel,0);if(cb.dataset.act!==a)cb.dataset.act=a}
  var nd=$('#syncNeedle'); if(nd){var ph=(bs.tb.brk||!bs.tb.syncOn)?0:bs.tb.phase;var nt='rotate('+ph.toFixed(1)+' 50 50)';if(nd._t!==nt){nd._t=nt;nd.setAttribute('transform',nt)}}
  // 現場報告: 行は報告の一覧(表示)。「作業依頼」は表の上にいつもあるボタンで、選んだ行(選んでいなければ一番新しい未対応の報告)に効く。
  // 押すとボタンが出てくる・消えることはない(2026-12-06 ユーザーの指示)。相手が無い時は押せない
  var rb=$('#repBody'); if(rb&&repRows){
    var tgt=null;
    bs.reports.forEach(function(r){if(r.st==='new'&&r.id===selRep)tgt=r});
    if(!tgt&&selEq)bs.reports.forEach(function(r){if(r.st==='new'&&r.eq===selEq&&!tgt){tgt=r;selRep=r.id}});
    if(!tgt)bs.reports.forEach(function(r){if(r.st==='new'&&!tgt)tgt=r});
    for(var i=0;i<12;i++){
      var r=bs.reports[i], R=repRows[i];
      if(!r){
        if(R.row._rid){R.row._rid=null;R.row.removeAttribute('data-rep');R.row.removeAttribute('role');R.row.removeAttribute('tabindex');R.row.className='logrow';setTxt(R.tm,'');setTxt(R.eq,'');setTxt(R.stx,'');setTxt(R.rem,'');R.stamp.className='stamp'}
        continue;
      }
      R.row._rid=r.id;
      if(R.row.dataset.rep!==String(r.id)){R.row.dataset.rep=r.id;R.row.setAttribute('role','button');R.row.tabIndex=0}
      var cls='logrow has st-'+r.st+(tgt&&r===tgt?' sel':'');
      if(R.row.className!==cls)R.row.className=cls;
      setTxt(R.tm,tm(r.t)); setTxt(R.eq,r.name);
      setTxt(R.stx,r.st==='new'?r.what:(r.st==='fixing'?'修理中':'復旧'));
      setTxt(R.rem,r.st==='fixing'?tm(r.left):'');
      var sc=r.st==='fixing'?'stamp wip':(r.st==='done'?'stamp done':'stamp');
      if(R.stamp.className!==sc)R.stamp.className=sc;
    }
    var tno=$('#repTgtNo'), tnm=$('#repTgtNm');
    if(tno)setTxt(tno,tgt?('No.'+String(bs.reports.indexOf(tgt)+1).padStart(2,'0')):'');
    if(tnm)setTxt(tnm,tgt?tgt.name:'未対応報告なし');
    var rc=$('#repCnt'); if(rc)setTxt(rc,bs.reports.length+'/12');
    [['#repReq','work-req-']].forEach(function(x){
      var b=$(x[0]); if(!b)return;
      var a=x[1]+(tgt?tgt.id:0); if(b.dataset.act!==a)b.dataset.act=a;
      if(b.classList.contains('nogo')!==!tgt){b.classList.toggle('nogo',!tgt);b.setAttribute('aria-disabled',!tgt?'true':'false')}
    });
    // 修理・交換の状態窓: 故障(赤) / 修理中(橙・残り時間) / 正常(灰)。窓は作り直さず、文字と色だけ差し替える
    var fx={};bs.reports.forEach(function(r){if(r.st==='fixing')fx[r.eq]=r});
    B.REPAIR_LIST.forEach(function(id){
      var W=repWins[id]; if(!W)return;
      var st=fx[id]?'fixing':(bs.broken[id]?'fault':'norm');
      var wc='repwin '+st; if(W.win.className!==wc)W.win.className=wc;
      setTxt(W.wlt,st==='fixing'?'修理':(st==='fault'?'故障':'正常'));
      setTxt(W.wt,st==='fixing'?(String(Math.floor(fx[id].left/60)).padStart(2,'0')+':'+String(Math.floor(fx[id].left%60)).padStart(2,'0')):'');
    });
  }
}
function render(s,bs,view,pumps){
  if(!s||!bs)return;
  lastS=s;lastBs=bs;curPumps=pumps||null;
  if(prevN&&s.t>prevN.t+0.5){var r=(s.powerFrac-prevN.n)/(s.t-prevN.t)/Math.max(prevN.n,1e-9)*100;nRate=nRate*0.7+r*0.3;prevN={t:s.t,n:s.powerFrac}}
  else if(!prevN||s.t<prevN.t){prevN={t:s.t,n:s.powerFrac};nRate=0}
  paint(s,bs);
  if(PPPut.seen($('#fuelCore')))drawFuel(bs,false);   // 炉心の図は、出ている時だけ描く
}
function reset(){sel=-1;prevN=null;nRate=0;selRep=null;selEq=null}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
window.RbmkUI={render:render,histPoint:histPoint,trendSeries:trendSeries,drawT9:drawT9,t9:t9io,reset:reset,drawFuel:function(){if(lastBs)drawFuel(lastBs,true)}};
})();
