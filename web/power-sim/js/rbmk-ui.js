/* power-sim / 1号機 RBMK — 増やした画面(炉心・燃料 / 給水・復水 / タービン・復水器 / 記録・保守)の表示
 * 値は rbmk-bop.js の getState()(マルチプレイのゲストはホストから届いた同じ形の値)と sim.getState() から出す。
 * 盤の部品には data-v(数値の文字)・data-l(ランプ)・data-o(押されたボタン)・data-m(帯の針 %)・data-dis(押せない)を付ける。
 * 操作は data-act のまま app.js の doAct に渡る。ここが出すのは燃料の格子のクリック(チャンネル選び)だけ。 */
(function(){
'use strict';
var $=function(s,r){return (r||document).querySelector(s)};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
function clamp(v,a,b){return v<a?a:(v>b?b:v)}
function fmt(n,d){var f=Math.pow(10,d||0);var v=Math.round(Number(n)*f)/f;if(v===0)v=0;return v.toLocaleString('en-US',{minimumFractionDigits:d||0,maximumFractionDigits:d||0})}
function sgn(n,d){var f=Math.pow(10,d||0);var r=Math.round(Number(n)*f)/f;if(r===0)return fmt(0,d);return (r>0?'+':'-')+fmt(Math.abs(r),d)}
function setTxt(el,v){if(el._b!==v){el._b=v;el.textContent=v}}
var B=window.RbmkBOP||{GRID_N:20,B_LIMIT:22,REPAIR_LIST:[],EQUIP:{},F:5800};
var N=B.GRID_N, F=B.F;

var sel=-1;          // 選んだ燃料チャンネル(cells の番号)
var selRep=null;     // 現場報告で選んだ行(報告の id)。選んでいない時は、まだ手を付けていない一番新しい報告が相手
var onAct=null;
var prevN=null, nRate=0, curPumps=null;

// ---- 作るだけの部品 ----
function vbtn(act,o,txt){return '<button data-act="'+act+'" data-o="'+o+'">'+txt+'</button>'}
function build(){
  var fw=$('#fwRows'); if(fw)fw.innerHTML=[1,2,3,4,5].map(function(i){
    return '<div class="vrow fw"><span class="pn">ПЭН-'+i+'</span><span>'+vbtn('fw-in-open-'+i,'fw'+i+'inO','開')+vbtn('fw-in-close-'+i,'fw'+i+'inC','閉')+'</span><span>'+vbtn('fw-out-open-'+i,'fw'+i+'outO','開')+vbtn('fw-out-close-'+i,'fw'+i+'outC','閉')+'</span><span><span class="stat" data-s="fw'+i+'" data-lens="am">運転</span><button data-act="fw-start-'+i+'" data-lens="gn" data-sl="fw'+i+':on">起動</button><button data-act="fw-stop-'+i+'" data-lens="rd" data-sl="fw'+i+':off">停止</button></span><span class="dig"><span data-v="fw'+i+'f">0</span> <span class="unit">t/h</span></span></div>'}).join('');
  var mc=$('#mcpRows'); if(mc)mc.innerHTML=[1,2,3,4,5,6,7,8].map(function(i){
    return '<div class="vrow mc"><span class="pn">P-'+i+'</span><span>'+vbtn('mcp-in-open-'+i,'mcp'+i+'inO','開')+vbtn('mcp-in-close-'+i,'mcp'+i+'inC','閉')+'</span><span>'+vbtn('mcp-out-open-'+i,'mcp'+i+'outO','開')+vbtn('mcp-out-close-'+i,'mcp'+i+'outC','閉')+'</span><span class="dig"><span data-v="mcp'+i+'f">0</span> <span class="unit">m³/h</span></span></div>'}).join('');
  var rbd=$('#repBody'); if(rbd)rbd.addEventListener('click',function(ev){
    var tr=ev.target.closest&&ev.target.closest('tr[data-rep]'); if(!tr)return;
    selRep=+tr.dataset.rep; rbd._h=null; if(lastS&&lastBs)paint(lastS,lastBs);
  });
  var rl=$('#repList'); if(rl)rl.innerHTML=B.REPAIR_LIST.map(function(id){return '<button data-act="repair-'+id+'" data-dis="rep_'+id+'">'+B.EQUIP[id]+'</button>'}).join('');
  var tp=$('#trendPick'); if(tp)tp.innerHTML=TRENDS.map(function(t){return '<label><input type="checkbox" data-trend="'+t.k+'"'+(trendOn[t.k]?' checked':'')+'><i style="background:'+t.color+'"></i>'+t.label+'</label>'}).join('');
  var sv=$('#syncSvg'); if(sv){
    var ticks='';for(var a=0;a<360;a+=30){var r=(a-90)*Math.PI/180;ticks+='<line x1="'+(50+Math.cos(r)*38)+'" y1="'+(50+Math.sin(r)*38)+'" x2="'+(50+Math.cos(r)*44)+'" y2="'+(50+Math.sin(r)*44)+'" stroke="#222" stroke-width="'+(a===0?3:1.2)+'"/>'}
    sv.innerHTML='<circle cx="50" cy="50" r="46" fill="#e8e6da" stroke="#333" stroke-width="2"/><path d="M50 50 L42 8 A42 42 0 0 1 58 8 Z" fill="#9fc08a" opacity=".6"/>'+ticks+'<text x="22" y="56" font-size="8" fill="#222">遅</text><text x="70" y="56" font-size="8" fill="#222">速</text><line id="syncNeedle" x1="50" y1="50" x2="50" y2="12" stroke="#141414" stroke-width="3"/><circle cx="50" cy="50" r="4" fill="#141414"/>';
  }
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
  {k:'power',label:'熱出力',color:'#a0271c',get:function(p){return p.power},max:1.3},
  {k:'press',label:'分離器圧力',color:'#27407e',get:function(p){return p.press},max:10},
  {k:'level',label:'分離器水位',color:'#4a7d3a',get:function(p){return (p.level||0)+1.5},max:3},
  {k:'xe',label:'Xe-135',color:'#7a4a8c',get:function(p){return p.xe},max:2.2},
  {k:'rpm',label:'回転数',color:'#8a6a3a',get:function(p){return p.rpm||0},max:3300},
  {k:'vac',label:'復水器 真空',color:'#3a7a7a',get:function(p){return p.vac||0},max:100},
  {k:'da',label:'脱気器 水位',color:'#555',get:function(p){return p.da||0},max:3.2},
  {k:'feed',label:'給水流量',color:'#9a7a20',get:function(p){return p.feed||0},max:1.3}
];
var trendOn={power:true,press:true,level:true};
try{var tj=JSON.parse(localStorage.getItem('pps-rbmk-trend')||'null');if(tj&&typeof tj==='object')trendOn=tj}catch(e){}
function histPoint(s,bs){
  return {t:s.t,power:s.powerFrac,press:s.drumPressureMPa,xe:s.xenon,level:s.drumLevelIndicated,feed:s.feedFlowFrac,
    rpm:bs?bs.tb.rpm:0,vac:bs?bs.cond.vac:0,da:bs?bs.da.level:0};
}
function trendSeries(){return TRENDS.filter(function(t){return trendOn[t.k]})}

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
  V.flux=fmt(s.powerFrac*100,1); V.logn=sgn(Math.log10(Math.max(s.powerFrac,1e-9)),2); V.nrate=sgn(nRate,2);
  [0,1].forEach(function(k){var q=bs.sdc[k],n=k+1;L['sdc'+n]=rl('sdc'+n,q.run);O['sdc'+n+'inO']=q.inl;O['sdc'+n+'inC']=!q.inl;O['sdc'+n+'outO']=q.out;O['sdc'+n+'outC']=!q.out;V['sdc'+n+'f']=fmt(bs.sdcFlow[k])});
  V.coolT=fmt(s.coolantTempC); V.fuelMax=fmt(s.fuelTempC);
  O.drainAuto=bs.drain.mode==='auto';O.drainOpen=bs.drain.mode==='open';O.drainClose=bs.drain.mode==='close';V.drainPos=fmt(bs.drain.pos*100);
  // ECCS
  V.eccsFlow=fmt(e.flow*F); V.eccsP1f=fmt(e.p[0]?0.06*F*e.vPos:0); V.eccsP2f=fmt(e.p[1]?0.06*F*e.vPos:0); V.eccsDrpm=fmt(e.d.rpm);
  L.eccsP1=rl('eccsP1',e.p[0]); L.eccsP2=rl('eccsP2',e.p[1]);
  var dset=e.d.set||1500, dtr=e.d.run?e.d.rpm<0.95*dset:e.d.rpm>0.05*dset; L.eccsD=e.d.run||dtr?'gn'+(dtr?' blink':''):'';
  O.eccsVauto=e.vMode==='auto';O.eccsVopen=e.vMode==='open';O.eccsVclose=e.vMode==='close';V.eccsV=fmt(e.vPos*100);
  // 給水・復水
  V.cstA=fmt(bs.cst[0]*100);V.cstB=fmt(bs.cst[1]*100);M.cstA=bs.cst[0]*100;M.cstB=bs.cst[1]*100;
  bs.mu.forEach(function(r,k){L['mu'+(k+1)]=rl('mu'+(k+1),r)});
  V.hwLevel=sgn(bs.hw.level);M.hwLevel=(bs.hw.level+400)/8;O.hwAuto=bs.hw.auto;O.hwMan=!bs.hw.auto;V.hwValve=fmt(bs.hw.valve*100);
  var cpN=0;bs.cp.forEach(function(r,k){if(r)cpN++;L['cp'+(k+1)]=rl('cp'+(k+1),r)});V.cpN=String(cpN);V.cpFlow=fmt(bs.cpFlow);
  ['A','B'].forEach(function(n,k){var q=bs.pol[k];L['pol'+n]=q.regen>0?'gn blink':(q.use?'gn':'');O['pol'+n+'use']=q.use;O['pol'+n+'regen']=q.regen>0;V['pol'+n+'cap']=fmt(q.cap*100)});
  V.cond=fmt(bs.conductivity,2);
  V.daLevel=fmt(bs.da.level,2);M.daLevel=bs.da.level/3.2*100;V.daPress=fmt(bs.da.press,2);M.daPress=bs.da.press*100;
  O.daLvAuto=bs.da.lvAuto;O.daLvMan=!bs.da.lvAuto;V.daLv=fmt(bs.da.lvValve*100);O.daStAuto=bs.da.stAuto;O.daStMan=!bs.da.stAuto;V.daSt=fmt(bs.da.stValve*100);
  var fwRun=0;bs.fw.forEach(function(f){if(f.run&&f.inl&&f.out)fwRun++});
  V.fwN=String(bs.fw.filter(function(f){return f.run}).length);
  bs.fw.forEach(function(f,k){var n=k+1;O['fw'+n+'inO']=f.inl;O['fw'+n+'inC']=!f.inl;O['fw'+n+'outO']=f.out;O['fw'+n+'outC']=!f.out;
    L['fw'+n]=rl('fw'+n,f.run);V['fw'+n+'f']=fmt(f.run&&f.inl&&f.out?s.feedFlowFrac*F/Math.max(fwRun,1):0)});
  O.lvl1e=bs.lvl.oneElem;O.lvl3e=!bs.lvl.oneElem;O.fvStartup=!bs.lvl.main;O.fvMain=bs.lvl.main;V.lvlSet=sgn(bs.lvl.set);V.feedTh=fmt(s.feedFlowFrac*F);
  var eff=Math.max(bs.mcpEff||0,1),l1=0,l2=0;
  bs.mcp.forEach(function(q,k){var n=k+1,on=curPumps?!!curPumps[k]:true;O['mcp'+n+'inO']=q.inl;O['mcp'+n+'inC']=!q.inl;O['mcp'+n+'outO']=q.out;O['mcp'+n+'outC']=!q.out;
    var fl=(on&&q.inl&&q.out&&!bs.broken['mcp'+n])?s.flowFrac*48000/eff:0;V['mcp'+n+'f']=fmt(fl);if(k<4)l1+=fl;else l2+=fl});
  V.loop1=fmt(l1);V.loop2=fmt(l2);
  // タービン
  L.lube=rl('lube',tb.lube);L.hyd=rl('hyd',tb.hyd);L.tdrain=tb.drainOpen?'wh':'';L.gland=rl('gland',tb.gland);L.tgear=rl('tgear',tb.tgear);
  V.lubeP=fmt(0.12*spd('lube',tb.lube),2);V.hydP=fmt(1.8*spd('hyd',tb.hyd),2);V.glandP=fmt(0.03*spd('gland',tb.gland),2);V.tgRpm=fmt(tb.tgear?tb.rpm:0);
  O.tdrainO=tb.drainOpen;O.tdrainC=!tb.drainOpen;O.tgearOn=tb.tgear;O.tgearOff=!tb.tgear;
  V.vib=fmt(tb.vib,1);M.vib=tb.vib*10;V.dexp=sgn(tb.dexp,1);M.dexp=(tb.dexp+4)/8*100;V.brgT=fmt(tb.bearingT);M.brgT=tb.bearingT/120*100;V.metalT=fmt(tb.metalT);M.metalT=tb.metalT/400*100;
  V.rpm=fmt(tb.rpm);V.rpmRef=fmt(tb.rpmRef);
  [750,1500,2250,3000].forEach(function(h){O['hold'+h]=tb.hold===h});[1,2,3].forEach(function(r){O['rate'+r]=tb.rate===r});
  O.scAuto=tb.auto;O.scMan=!tb.auto;O.tvStartup=!tb.main;O.tvMain=tb.main;V.tpset=fmt(tb.pset,2);
  V.genHz=fmt(tb.rpm/60,2);V.gridHz=fmt(bs.gridHz,2);V.genKv=fmt(20*Math.min(tb.rpm/3000,1.05),1);
  L.brk=tb.brk?'gn':'';O.brkOn=tb.brk;O.brkOff=!tb.brk;
  V.vac=fmt(cd.vac);M.vac=cd.vac;
  bs.cw.forEach(function(r,k){L['cw'+(k+1)]=rl('cw'+(k+1),r);V['cw'+(k+1)+'f']=fmt(40*spd('cw'+(k+1),r))});
  L.vp=rl('vp',cd.vp);L.vb=cd.vbOpen?'wh':'';O.vbO=cd.vbOpen;O.vbC=!cd.vbOpen;
  O.dumpAuto=bs.dump.auto;O.dumpMan=!bs.dump.auto;V.dumpSet=fmt(bs.dump.set,2);
  V.dumpPos=fmt(bs.dump.auto?bs.dumpFrac/0.6*100:bs.dump.man*100);V.dumpFlow=fmt(bs.dumpFrac*F);M.dumpFlow=bs.dumpFrac/0.6*100;
  // 収支・HEPA
  V.mSales=sgn(m.sales);V.mFuel=sgn(-m.fuel);V.mStorage=sgn(-m.storage);V.mRepair=sgn(-m.repair);V.mRegen=sgn(-(m.regen+m.water));V.mBal=fmt(m.bal);
  V.hepaDp=fmt(bs.hepa.dp,2);M.hepaDp=bs.hepa.dp/2.5*100;V.hepaRad=fmt(bs.hepa.rad,1);M.hepaRad=bs.hepa.rad/4*100;O.hepaO=bs.hepa.open;O.hepaC=!bs.hepa.open;
  var fixing={};bs.reports.forEach(function(r){if(r.st==='fixing')fixing[r.eq]=1});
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
  $$('[data-m]').forEach(function(el){var v=vm.M[el.dataset.m];if(v!=null){var l=clamp(v,0,100).toFixed(1)+'%';if(el.style.left!==l)el.style.left=l}});
  $$('[data-dis]').forEach(function(el){var d=!!vm.D[el.dataset.dis];if(el.classList.contains('nogo')!==d){el.classList.toggle('nogo',d);el.setAttribute('aria-disabled',d?'true':'false')}});   // 効かない時も見た目は変えない
  var cb=$('#rzmConnect'); if(cb){var a='rzm-connect-'+Math.max(sel,0);if(cb.dataset.act!==a)cb.dataset.act=a}
  var nd=$('#syncNeedle'); if(nd){var ph=bs.tb.brk?0:bs.tb.phase;nd.setAttribute('transform','rotate('+ph.toFixed(1)+' 50 50)')}
  // 現場報告: 行は報告の一覧(表示)。「自分で直す」「業者に頼む」は表の上にいつもある 2 つのボタンで、選んだ行(選んでいなければ一番新しい未対応の報告)に効く。
  // 押すとボタンが出てくる・消えることはない(2026-12-06 ユーザーの指示)。相手が無い時は押せない
  var rb=$('#repBody'); if(rb){
    var tgt=null;
    bs.reports.forEach(function(r){if(r.st==='new'&&r.id===selRep)tgt=r});
    if(!tgt)bs.reports.forEach(function(r){if(r.st==='new'&&!tgt)tgt=r});
    var h=bs.reports.length?bs.reports.map(function(r){
      var st=r.st==='new'?r.what:(r.st==='fixing'?'<span>修理中</span> <span class="num">'+tm(r.left)+'</span>':'直した');
      return '<tr data-rep="'+r.id+'" class="'+(r.st==='new'?'unack':'')+(tgt&&r===tgt?' sel':'')+'"><td class="num">'+tm(r.t)+'</td><td>'+r.name+'</td><td>'+st+'</td></tr>'}).join(''):'<tr><td colspan="3">―</td></tr>';
    if(rb._h!==h){rb._h=h;rb.innerHTML=h}
    [['#repSelf','fix-self-'],['#repCon','fix-con-']].forEach(function(x){
      var b=$(x[0]); if(!b)return;
      var a=x[1]+(tgt?tgt.id:0); if(b.dataset.act!==a)b.dataset.act=a;
      if(b.classList.contains('nogo')!==!tgt){b.classList.toggle('nogo',!tgt);b.setAttribute('aria-disabled',!tgt?'true':'false')}
    });
  }
}
function render(s,bs,view,pumps){
  if(!s||!bs)return;
  lastS=s;lastBs=bs;curPumps=pumps||null;
  if(prevN&&s.t>prevN.t+0.5){var r=(s.powerFrac-prevN.n)/(s.t-prevN.t)/Math.max(prevN.n,1e-9)*100;nRate=nRate*0.7+r*0.3;prevN={t:s.t,n:s.powerFrac}}
  else if(!prevN||s.t<prevN.t){prevN={t:s.t,n:s.powerFrac};nRate=0}
  paint(s,bs);
  if(view==='fuel')drawFuel(bs,false);
}
function reset(){sel=-1;prevN=null;nRate=0}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',build);else build();
window.RbmkUI={render:render,histPoint:histPoint,trendSeries:trendSeries,reset:reset,drawFuel:function(){if(lastBs)drawFuel(lastBs,true)}};
})();
