/* power-sim webapp — 画面制御（スキン切替・系統図・倍率・初期条件） */
(function(){
'use strict';
var $=function(s,r){return (r||document).querySelector(s)};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
function clamp(v,a,b){return v<a?a:(v>b?b:v)}
function fmt(n,d){var fac=Math.pow(10,d||0);var v=Math.round(Number(n)*fac)/fac;if(v===0)v=0;return v.toLocaleString('en-US',{minimumFractionDigits:d||0,maximumFractionDigits:d||0})}
function sgn(n){var r=Math.round(Number(n));if(r===0)return '0';return (r>0?'+':'-')+fmt(Math.abs(r))}
function sgnDec(n,d){var fac=Math.pow(10,d);var r=Math.round(Number(n)*fac)/fac;if(r===0)return (0).toFixed(d);return (r>0?'+':'-')+Math.abs(r).toFixed(d)}
function setTxt(el,v){if(el&&el._b!==v){el._b=v;el.textContent=v}}

// ---------- state ----------
var params={};
try{
  var qs=new URLSearchParams(location.search);
  qs.forEach(function(v,k){params[k]=v});
  var h=location.hash.slice(1);
  h.split('&').forEach(function(p){var kv=p.split('=');if(kv[0])params[kv[0]]=kv[1]});
}catch(e){}
try{localStorage.setItem('pps-last-plant','rbmk')}catch(e){}
var style='c';
var VIEWS=['main','fuel','feed','turb','diagram','aux'];
var view=params.view||'main'; if(VIEWS.indexOf(view)<0)view='main';
var currentIc=(params.ic&&PowerPlantSim.INITIAL_CONDITIONS&&PowerPlantSim.INITIAL_CONDITIONS[params.ic])?params.ic:'rated';
function icPumps(id){return id==='cold_shutdown'?[0,0,0,0,0,0,0,0]:(id==='rated'?[1,1,1,1,1,1,0,0]:[1,1,1,1,1,1,1,1])}
function icDemand(id){return id==='cold_shutdown'?0:(id==='rated'?750:200)}
var sim=PowerPlantSim.createSimulator('rbmk1000',currentIc);
var timeScale=(params.scale!==undefined&&!isNaN(parseFloat(params.scale)))?parseFloat(params.scale):5;
var pumps=icPumps(currentIc);
var rodAuto=false, rodGroup='ALL', msivOpen=true, savedValve=1.0;
// 発電所の残りの系統 (rbmk-bop.js)。立場はメニューから ?role= で来る
var ROLE_IDS=['op','shift','chief','manager'];
var role=ROLE_IDS.indexOf(params.role)>=0?params.role:'op';
var fuelOn=true, malfOn=true;
try{fuelOn=localStorage.getItem('pps-rbmk-fuel')!=='off';malfOn=localStorage.getItem('pps-rbmk-malf')!=='off'}catch(e){}
var bop=null, guestBs=null, flashMsg='', flashUntil=0;
function newBop(){bop=RbmkBOP.create(sim,currentIc,{role:role,malfunctions:malfOn});bop.fuelFreeze=!fuelOn;if(window.RbmkUI)RbmkUI.reset()}
function curBs(){return mpGuest?guestBs:(bop?bop.getState():null)}
function flash(m){flashMsg=m;flashUntil=performance.now()+4000}
var coverOpen=false, acked={}, buzzerOff=false, almLog=[], lastAlmIds='';
var hist=[]; // {t,power,press,xe}
var demandMW=icDemand(currentIc);

function syncUrlState(){
  if(window.PPSShell&&window.PPSShell.replaceURL){
    window.PPSShell.replaceURL({
      ic: currentIc,
      scale: timeScale,
      style: style,
      view: view==='main'?null:view
    });
  }
}
function syncPumps(){var n=pumps.reduce(function(a,b){return a+b},0);sim.setPumpsRunning(n);return n}
syncPumps(); sim.setGridDemandMW(demandMW); newBop();

// ---------- static construction ----------
// C alarm tiles
var TILEDEF=[['ORM_LOW','ORM 低'],['POWER_HIGH','出力 高'],['PRESS_HIGH','圧力 高'],['LEVEL_LOW','水位 低低'],['FLOW_LOW','流量 低'],['FUEL_TEMP_HIGH','温度 高'],['XE_HIGH','Xe 蓄積'],['AZ5','AZ-5 作動'],['TG_TRIP','TG 停止'],['PUMP_LOW','ポンプ 停止'],['CORE_DAMAGE','炉心 損傷'],['VOID_HIGH','ボイド 高']];
function tileHTML(){return TILEDEF.map(function(d){return '<div class="tile" data-tile="'+d[0]+'">'+d[1]+'</div>'}).join('')}
$('#tilesC').innerHTML=tileHTML();
// C strips
var STRIPS=[['21-03','熱出力',0,3200,function(s){return s.thermalMW},'MWt',2640],['21-05','電気出力',0,1200,function(s){return s.electricMW},'MWe',1000],['23-11','分離器圧力',0,10,function(s){return s.drumPressureMPa},'MPa',7.6],['23-14','分離器水位',-150,150,function(s){return s.drumLevelIndicated*100},'mm',120],['25-02','循環流量',0,130,function(s){return s.flowFrac*100},'%',null],['27-08','燃料温度',0,1400,function(s){return s.fuelTempC},'℃',1150]];
$('#stripsC').innerHTML=STRIPS.map(function(st,i){
  var rz=''; if(st[6]!=null){var p=(st[6]-st[2])/(st[3]-st[2])*100;rz='<div class="rz" style="left:'+p+'%;right:0"></div>'}
  if(st[0]==='23-14'){rz='<div class="rz lft" style="left:0;width:10%"></div><div class="rz" style="left:90%;right:0"></div>'}
  if(st[0]==='25-02'){rz='<div class="rz lft" style="left:0;width:34%"></div>'}
  return '<div class="strip"><span class="nm">'+st[0]+' '+st[1]+'</span><div class="bar">'+rz+'<div class="mk" id="stripMk'+i+'"></div></div><span class="dig val" id="stripVal'+i+'">0</span></div>'}).join('');
// selsyn dials
function dialSVG(id,label,tag){
  var ticks=''; for(var a=0;a<=7;a++){var ang=-120+a*(240/7);var rad=(ang-90)*Math.PI/180;var x1=50+Math.cos(rad)*34,y1=50+Math.sin(rad)*34,x2=50+Math.cos(rad)*40,y2=50+Math.sin(rad)*40;
    ticks+='<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="#222" stroke-width="1.5"/><text x="'+(50+Math.cos(rad)*27)+'" y="'+(54+Math.sin(rad)*27)+'" font-size="9" text-anchor="middle" fill="#222">'+a+'</text>'}
  return '<div class="sy"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#e8e6da" stroke="#333" stroke-width="2"/>'+ticks+'<line id="'+id+'" x1="50" y1="50" x2="50" y2="18" stroke="#141414" stroke-width="2.5"/><circle cx="50" cy="50" r="4" fill="#141414"/></svg><div class="lab">'+label+'</div><div><span class="tagplate" style="background:var(--tag);padding:0 6px;font-size:10px;font-weight:700">'+tag+'</span></div></div>'}
$('#selsynC').innerHTML=dialSVG('syNeedleA','A群','34-61')+dialSVG('syNeedleB','B群','34-63')+dialSVG('syNeedleAll','全棒 平均','34-65');
// pumps rows
function pumpRowC(i){return '<div class="prow"><span class="pn">P-'+(i+1)+'</span><span class="stat" data-st="mcp'+i+'" data-lens="am" data-nolang>停止</span><button data-pump="'+i+'" data-pumact="on" data-lens="gn">起動</button><button data-pump="'+i+'" data-pumact="off" data-lens="rd">停止</button></div>'}
$('#pumpsC').innerHTML=[0,1,2,3,4,5,6,7].map(pumpRowC).join('');
// E tag list
// reactivity lists
var RGDEF=[['ROD-501','rodPcm'],['XE-402','xenonPcm'],['QI-404','voidPcm'],['TI-301','fuelTempPcm'],['AZ5-TIP','graphiteTipPcm']];
function rgHTML(){return RGDEF.map(function(r){return '<div class="kv"><span class="lab num">'+r[0]+'</span><span class="dig" data-rg="'+r[1]+'">0</span></div>'}).join('')}
var rgl=$('#rgListC'); if(rgl)rgl.innerHTML=rgHTML();

// ---------- bindings ----------
function periodEst(){if(hist.length<3)return '∞';var a=hist[Math.max(0,hist.length-8)],b=hist[hist.length-1];var dt=b.t-a.t;if(dt<=0||a.power<=0.001)return '∞';var r=(b.power-a.power)/dt/a.power;if(Math.abs(r)<0.0004)return '∞';var T=1/r;return sgn(T)+' s'}
var BINDS={
  time:function(s){var t=Math.floor(s.t);var hh=String(Math.floor(t/3600)).padStart(2,'0'),mm=String(Math.floor(t/60)%60).padStart(2,'0'),ss=String(t%60).padStart(2,'0');return hh+':'+mm+':'+ss},
  elecMW:function(s){return fmt(s.electricMW)}, powerMWt:function(s){return fmt(s.thermalMW)},
  powerPct:function(s){return (s.powerFrac*100).toFixed(1)},
  press:function(s){return s.drumPressureMPa.toFixed(2)}, pressKpa:function(s){return fmt(s.drumPressureMPa*1000)},
  fuelT:function(s){return fmt(s.fuelTempC)}, coolOut:function(s){return fmt(s.coolantTempC+14)},
  xe:function(s){return s.xenon.toFixed(2)}, xePct:function(s){return fmt(s.xenon*84)}, iodine:function(s){return s.iodine.toFixed(2)}, iodinePct:function(s){return fmt(s.iodine*95)},
  orm:function(s){return s.ormRods.toFixed(1)}, rodCm:function(s){return fmt(s.rodInsertion*700)}, rodPct:function(s){return fmt(s.rodInsertion*100)},
  flowPct:function(s){return fmt(s.flowFrac*100)}, voidPct:function(s){return fmt(s.voidFrac*100)},
  levelMM:function(s){return sgn(s.drumLevelIndicated*100)},
  levelCm:function(s){return sgnDec(s.drumLevelIndicated*10,1)},
  feedPct:function(s){return fmt(s.feedFlowFrac*100)}, feedKgs:function(s){return fmt(s.feedFlowFrac*892)}, steamKgs:function(s){return fmt(s.thermalFrac*892)},
  tvPct:function(s){return fmt(s.turbineValve*100)}, demand:function(){return fmt(demandMW)},
  rhoTotal:function(s){return sgn(s.reactivity.totalPcm)}, decayPct:function(s){return (s.decayHeatFrac*100).toFixed(1)},
  period:function(){return periodEst()}, pumpsOn:function(){return String(pumps.reduce(function(a,b){return a+b},0))}
};
function alarmsNow(s){
  var a=s.alarms.map(function(x){return {id:x.id,pri:x.id==='ORM_LOW'||x.id==='PRESS_HIGH'?'P1':'P2',tag:x.id,value:'',state:'ACT'}});
  if(s.azActive)a.push({id:'AZ5',pri:'P1',tag:'AZ5-501',value:sgn(s.reactivity.graphiteTipPcm)+' pcm',state:'ACT'});
  if(s.turbineTripped)a.push({id:'TG_TRIP',pri:'P2',tag:'TG-601',value:'0 MWe',state:'ACT'});
  if(s.damaged)a.push({id:'CORE_DAMAGE',pri:'P1',tag:'CORE',value:'',state:'ACT'});
  if(pumps.reduce(function(x,y){return x+y},0)<6)a.push({id:'PUMP_LOW',pri:'P2',tag:'MCP-101',value:String(pumps.reduce(function(x,y){return x+y},0))+' RUN',state:'ACT'});
  if(s.voidFrac>0.55)a.push({id:'VOID_HIGH',pri:'P2',tag:'QI-404',value:fmt(s.voidFrac*100)+' %',state:'ACT'});
  var bs=curBs(); if(bs)RbmkBOP.alarmsOf(bs).forEach(function(x){a.push({id:x.id,pri:'P2',tag:x.tag,value:x.value,state:'ACT'})});
  return a;
}

// ---------- render ----------
function drawCore(cv,s){
  var ctx=cv.getContext('2d');var W=cv.width,H=cv.height;ctx.clearRect(0,0,W,H);
  var cx=W/2,cy=H/2,R=Math.min(W,H)/2-6;var cell=R/7.5;
  for(var gy=-7;gy<=7;gy++)for(var gx=-7;gx<=7;gx++){
    var d=Math.sqrt(gx*gx+gy*gy); if(d>7.4)continue;
    var heat=clamp(s.thermalFrac*(1.15-d*0.09),0,1.6);
    var rC,gC,bC;
    if(s.fuelTempC>1150&&d<3){rC=176;gC=48;bC=36}
    else{var t=clamp(heat,0,1);rC=Math.round(112+t*130);gC=Math.round(122+t*40);bC=Math.round(96-t*50)}
    ctx.fillStyle='rgb('+rC+','+gC+','+bC+')';
    ctx.fillRect(cx+gx*cell-cell/2+1,cy+gy*cell-cell/2+1,cell-2,cell-2);
  }
  ctx.strokeStyle='rgba(20,20,20,.5)';ctx.strokeRect(cx-R,cy-R,0,0);
}
function drawTrend(cv,series){
  var ctx=cv.getContext('2d');var W=cv.clientWidth*2,H=cv.clientHeight*2;if((cv.width!==W||cv.height!==H)&&W>0){cv.width=W;cv.height=H}
  ctx.clearRect(0,0,W,H);ctx.lineWidth=2;
  ctx.strokeStyle='#c6c2ae';ctx.lineWidth=1;
  for(var i=1;i<4;i++){ctx.beginPath();ctx.moveTo(0,H*i/4);ctx.lineTo(W,H*i/4);ctx.stroke()}
  if(hist.length<2)return;
  var t1=hist[hist.length-1].t,t0=t1-Math.max(60,(t1-hist[0].t));
  series.forEach(function(se){
    ctx.strokeStyle=se.color;ctx.lineWidth=2.4;ctx.beginPath();
    hist.forEach(function(p,idx){var x=(p.t-t0)/(t1-t0||1)*W;var y=H-(clamp(se.get(p)/se.max,0,1))*(H-16)-4;if(idx===0)ctx.moveTo(x,y);else ctx.lineTo(x,y)});
    ctx.stroke();
  });
}
var lastCoreDraw=0;
// ---------- 主盤面の照光押ボタンと状態の窓 ----------
// 押した時ではなく、シミュレータの状態から毎回決める(起動を押しても、実際に回るまで「運転」は点かない)。
var ST_TXT={ja:{run:'運転',start:'始動中',stop:'停止',fault:'故障'},en:{run:'RUNNING',start:'STARTING',stop:'STOPPED',fault:'FAULT'}};
function setStat(el,st){
  if(!el)return; var lang=document.documentElement.lang==='en'?'en':'ja', key=st+lang;
  if(el._st===key)return; el._st=key; el.textContent=ST_TXT[lang][st]; el.dataset.state=st;
  el.dataset.lens=st==='fault'?'ye':'am';
  el.classList.toggle('on',st!=='stop'); el.classList.toggle('blink',st==='start');
}
function setLit(el,on){if(el&&el.classList.contains('on')!==on)el.classList.toggle('on',on)}
function panelLamps(s,bs,als){
  var mc=document.getElementById('main-c'); if(!mc||view!=='main')return;
  var br=(bs&&bs.broken)||{};
  for(var i=0;i<8;i++){
    var m=bs&&bs.mcp?bs.mcp[i]:null, run=m&&m.run!=null?!!m.run:!!pumps[i], st;
    if(br['mcp'+(i+1)])st='fault'; else if(!run)st='stop'; else st=(m&&!m.out)?'start':'run';   // 出口弁を開ける前は始動中
    setStat(mc.querySelector('[data-st="mcp'+i+'"]'),st);
    setLit(mc.querySelector('[data-pump="'+i+'"][data-pumact="on"]'),st==='run'||st==='start');
    setLit(mc.querySelector('[data-pump="'+i+'"][data-pumact="off"]'),st==='stop'||st==='fault');
  }
  var e=bs&&bs.eccs;
  if(e){
    var d=e.d||{}, sts=[e.p[0]?'run':'stop',e.p[1]?'run':'stop',br.eccsd?'fault':(d.run?(d.rpm<0.95*(d.set||1500)?'start':'run'):'stop')];
    ['1','2','d'].forEach(function(k,j){
      setStat(mc.querySelector('[data-st="'+['eccsP1','eccsP2','eccsD'][j]+'"]'),sts[j]);
      setLit(mc.querySelector('[data-act="eccs-start-'+k+'"]'),sts[j]==='run'||sts[j]==='start');
      setLit(mc.querySelector('[data-act="eccs-stop-'+k+'"]'),sts[j]==='stop'||sts[j]==='fault');
    });
  }
  setLit(mc.querySelector('[data-act="tg-trip"]'),!!s.turbineTripped);
  setLit(mc.querySelector('[data-act="msiv-open"]'),msivOpen); setLit(mc.querySelector('[data-act="msiv-close"]'),!msivOpen);
  setLit(document.getElementById('azBtnC'),!!s.azActive);
  setLit(document.getElementById('azCoverBtn'),coverOpen);
  setLit(mc.querySelector('[data-act="ack"]'),als.some(function(a){return !acked[a.id]}));
}
function render(){
  var s=sim.getState();
  var bs=curBs(); if(window.RbmkUI&&bs)RbmkUI.render(s,bs,view,pumps);
  Object.keys(BINDS).forEach(function(k){var val=BINDS[k](s);$$('[data-bind="'+k+'"]').forEach(function(el){setTxt(el,val)})});
  $$('[data-rg]').forEach(function(el){setTxt(el,sgn(s.reactivity[el.dataset.rg]))});
  // strips C
  STRIPS.forEach(function(st,i){var v=st[4](s);var mk=$('#stripMk'+i),val=$('#stripVal'+i);if(mk)mk.style.left=(clamp((v-st[2])/(st[3]-st[2]),0,1)*100)+'%';if(val){var sv=(st[0]==='23-14')?sgn(v):fmt(v,st[0]==='23-11'?2:0);var h=sv+' <span class="unit">'+st[5]+'</span>';if(val._h!==h){val._h=h;val.innerHTML=h}}});
  // E tags
  // lamps & pump buttons
  // selsyn needles: rod insertion 0..1 -> cm 0..700 -> angle -120..120
  var ang=-120+s.rodInsertion*240;
  ['syNeedleA','syNeedleB','syNeedleAll'].forEach(function(id){var n=document.getElementById(id);if(n)n.setAttribute('transform','rotate('+ang+' 50 50)')});
  // alarms (A05: buzzerOff は音声消音のみで、未確認タイル .unack の点滅表示は維持する)
  var als=alarmsNow(s);var ids=als.map(function(a){return a.id}).join(',');
  if(ids!==lastAlmIds){
    var added=false;
    als.forEach(function(a){if(lastAlmIds.indexOf(a.id)<0&&a.id){added=true;almLog.push({t:s.t,id:a.id,tag:a.tag||a.id});if(almLog.length>14)almLog.shift()}});
    if(added)buzzerOff=false;
    lastAlmIds=ids;
  }
  $$('.tile').forEach(function(t){var on=als.some(function(a){return a.id===t.dataset.tile});t.className='tile'+(on?' act':'')+(on&&!acked[t.dataset.tile]?' unack':'')});
  $$('[data-act="buzzer"]').forEach(function(b){b.classList.toggle('on',buzzerOff);b.setAttribute('aria-pressed',buzzerOff?'true':'false')});
  panelLamps(s,bs,als);
  var almHTML=als.length?als.map(function(a){return '<tr class="'+(acked[a.id]?'':'unack')+'"><td class="num">'+BINDS.time(s)+'</td><td>'+a.pri+'</td><td class="num">'+(a.tag||a.id)+'</td><td class="num">'+(a.value||'')+'</td><td>'+a.state+'</td><td>'+(acked[a.id]?'ACK':'UNACK')+'</td><td><button data-ackone="'+a.id+'">ACK</button></td></tr>'}).join(''):'<tr><td colspan="7">―</td></tr>';
  $$('.almBody').forEach(function(tb){
    var nextH=view==='aux'&&document.body.dataset.style==='c'
      ? (almLog.length?almLog.slice().reverse().map(function(l){return '<tr><td class="num">'+BINDS.time({t:l.t})+'</td><td class="num">'+l.tag+'</td><td>ACT</td></tr>'}).join(''):'<tr><td colspan="3">―</td></tr>')
      : almHTML;
    if(tb._h!==nextH){tb._h=nextH;tb.innerHTML=nextH}
  });
  var ast=$('#almStripTxt'); var astH=performance.now()<flashUntil?'<span class="a1">'+flashMsg.replace(/[<>&]/g,'')+'</span>':als.length?als.map(function(a){return '<span class="a1">'+(a.tag||a.id)+'</span>'}).join('　'):'NO ALARM'; if(ast._h!==astH){ast._h=astH;ast.innerHTML=astH}
  setTxt($('#modeVal'),s.damaged?'CORE DAMAGE':(s.azActive?'AZ-5 ACT':(s.icId==='cold_shutdown'&&s.thermalFrac<0.01&&s.drumPressureMPa<0.5?'COLD SD':(s.turbineTripped?'STARTUP':'POWER OP'))));
  // button states
  $$('.azResetBtn').forEach(function(b){b.disabled=!(s.azActive&&s.powerFrac<0.02&&!s.damaged)});
  var azr=$('#azResetBtnC'); if(azr)azr.disabled=!(s.azActive&&s.powerFrac<0.02&&!s.damaged);
  $$('.azBtnB,.azBtnE,#azBtnC').forEach(function(b){b.disabled=s.azActive||s.damaged});
  $$('.tgResetBtn,#tgResetBtn').forEach(function(b){b.disabled=!s.turbineTripped});
  // D01: 開いている設備詳細の値欄だけを同一フレームの現在値で更新（ボタン再生成・フォーカス喪失なし）
  updateFP(s);
  // trends (only visible canvases cheap)
  if(view==='main'&&style==='c')drawTrend($('#trendC'),[{get:function(p){return p.power},max:1.3,color:'#a0271c'},{get:function(p){return p.press},max:10,color:'#27407e'}]);
  if(view==='aux'&&style==='c')drawTrend($('#trendAuxC'),RbmkUI.trendSeries());
  var now=performance.now(); if(now-lastCoreDraw>600){lastCoreDraw=now;var c1=$('#coreMapC');if(c1&&view==='main'&&style==='c')drawCore(c1,s)}
}

// ---------- actions ----------
function doAct(act,el){
  var s=sim.getState();
  if(bop&&!mpGuest){
    if(act==='tg-reset'){var why=bop.tgResetBlock();if(why){flash(why);render();return}}
    var r=bop.act(act);
    if(r!==false){if(typeof r==='string')flash(r);if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'act',act:act});render();return}
    if(act==='tv-plus'||act==='tv-minus')bop.tb.auto=false;
    if(act.indexOf('demand-')===0)bop.rx.pset=+act.split('-')[1]/10;
  }
  switch(act){
    case 'rod-out': sim.commandRods(s.rodInsertion-0.05); rodAuto=false; break;
    case 'rod-in': sim.commandRods(s.rodInsertion+0.05); rodAuto=false; break;
    case 'rod-hold': sim.commandRods(s.rodInsertion); rodAuto=false; break;
    case 'rod-auto': rodAuto=!rodAuto; break;
    case 'rod-man': rodAuto=false; break;
    case 'rod-grp-all': rodGroup='ALL'; break;
    case 'rod-grp-a': rodGroup='A'; break;
    case 'rod-grp-b': rodGroup='B'; break;
    case 'feed-auto': sim.setFeedAuto(true); break;
    case 'feed-man': sim.setFeedAuto(false); break;
    case 'feed-plus': if(!sim.feedAuto)sim.feedValve=clamp(sim.feedValve+0.05,0,1); break;
    case 'feed-minus': if(!sim.feedAuto)sim.feedValve=clamp(sim.feedValve-0.05,0,1); break;
    case 'az5': if(coverOpen||style!=='c'||true){sim.az5()} break;
    case 'az-cover': coverOpen=!coverOpen; el.textContent=coverOpen?'カバー 閉':'カバー 開'; break;
    case 'az-reset': sim.resetAZ(); break;
    case 'tg-trip': sim.tripTurbine(); break;
    case 'tg-reset': if(sim.resetTurbine)sim.resetTurbine(); else {sim.turbineTripped=false; sim._event&&sim._event('TG_RESET','TG復帰');} break;
    case 'msiv-close': if(msivOpen){msivOpen=false;savedValve=s.turbineValve;sim.setTurbineValve(0)} break;
    case 'msiv-open': if(!msivOpen){msivOpen=true;sim.setTurbineValve(savedValve)} break;
    case 'tv-plus': sim.setTurbineValve(s.turbineValve+0.05); if(!msivOpen){savedValve=sim.turbineValve} break;
    case 'tv-minus': sim.setTurbineValve(Math.max(0,s.turbineValve-0.05)); if(!msivOpen){savedValve=sim.turbineValve} break;
    case 'demand-500': case 'demand-750': case 'demand-1000': demandMW=+act.split('-')[1]; sim.setGridDemandMW(demandMW); break;
    case 'ack': alarmsNow(sim.getState()).forEach(function(a){acked[a.id]=1}); buzzerOff=true; break;
    case 'ack-all': alarmsNow(sim.getState()).forEach(function(a){acked[a.id]=1}); buzzerOff=true; break;
    case 'alm-test': break;
    case 'buzzer': buzzerOff=!buzzerOff; break;
  }
  var mv=$('#msivVal'); if(mv)mv.textContent=msivOpen?'開':'閉';
  $$('.rodAutoBtn').forEach(function(b){b.textContent=rodAuto?'AUTO':'AUTO: OFF'; b.classList.toggle('on',rodAuto)});
  $$('.feedAutoBtn').forEach(function(b){b.classList.toggle('on',sim.feedAuto)}); $$('.feedManBtn').forEach(function(b){b.classList.toggle('on',!sim.feedAuto)});
  $$('.demBtn').forEach(function(b){b.classList.toggle('on',+b.textContent===demandMW)});
  var ra=$('#rodAutoBtnC'),rm=$('#rodManBtnC'); if(ra){ra.classList.toggle('on',rodAuto);rm.classList.toggle('on',!rodAuto)}
  var fa=$('#feedAutoBtnC'),fm=$('#feedManBtnC'); if(fa){fa.classList.toggle('on',sim.feedAuto);fm.classList.toggle('on',!sim.feedAuto)}
  $$('.grpBtn').forEach(function(b){b.classList.toggle('on',(rodGroup==='ALL'&&b.dataset.act==='rod-grp-all')||(rodGroup==='A'&&b.dataset.act==='rod-grp-a')||(rodGroup==='B'&&b.dataset.act==='rod-grp-b'))});
  if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'act',act:act});
  render();
}
document.addEventListener('click',function(e){
  var t=e.target;
  var pb=t.closest('[data-pump]'); if(pb){var i=+pb.dataset.pump;pumps[i]=pb.dataset.pumact==='on'?1:0;syncPumps();if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'pump',idx:i,on:pumps[i]===1});render();return}
  var ab=t.closest('[data-act]'); if(ab&&!ab.disabled){doAct(ab.dataset.act,ab);return}
  var ao=t.closest('[data-ackone]'); if(ao){acked[ao.dataset.ackone]=1;if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'ack',id:ao.dataset.ackone});render();return}
  var vb=t.closest('#tabs [data-view]'); if(vb){setView(vb.dataset.view);return}
  var sc=t.closest('[data-scale]'); if(sc){timeScale=parseFloat(sc.dataset.scale);$$('[data-scale]').forEach(function(b){b.classList.toggle('sel',b===sc)});syncUrlState();if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'scale',value:timeScale});return}
  var eq=t.closest('[data-eq]'); if(eq){openFP(eq.dataset.eq,eq.dataset.eqLabel||'',eq);return}
  var ic=t.closest('[data-ic]'); if(ic){currentIc=ic.dataset.ic;sim=PowerPlantSim.createSimulator('rbmk1000',currentIc);pumps=icPumps(currentIc);demandMW=icDemand(currentIc);syncPumps();sim.setGridDemandMW(demandMW);newBop();hist=[];almLog=[];acked={};buzzerOff=false;mpAckedBy={};syncUrlState();if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'ic',ic:currentIc});render();return}
});
var menuBtn=$('#menuBtn'); if(menuBtn)menuBtn.addEventListener('click',function(){location.href='./'});
$('#gearBtn').addEventListener('click',function(){$('#settings').classList.add('act')});
$('#setClose').addEventListener('click',function(){$('#settings').classList.remove('act');$('#gearBtn').focus()});
$('#setGoDiagram').addEventListener('click',function(){$('#settings').classList.remove('act');setView('diagram')});
/* プラント選択 (B01: 現在の模擬速度・停止状態を維持したまま別プラントへ移動) */
document.querySelectorAll('[data-plant]').forEach(function(b){b.addEventListener('click',function(){var p=b.getAttribute('data-plant');if(p!=='rbmk')location.href=(window.PPSShell?window.PPSShell.plantHref(p+'/',timeScale):(p+'/'));})});
$('#fpClose').addEventListener('click',function(){closeFP(true)});

// ---------- faceplate (diagram: D01 ライブ更新 / C01 キーボード操作 / C02 DS共通明示 / C03 蒸気流量) ----------
var FPDEF={
  core:{t:'R-401 CORE',rows:function(s){return [['NI-401',BINDS.powerMWt(s)+' MWt'],['ORM',BINDS.orm(s)+' 本'],['TI-401',BINDS.fuelT(s)+' °C'],['RHO',BINDS.rhoTotal(s)+' pcm']]},acts:[['rod-out','PULL'],['rod-in','INSERT'],['az5','AZ-5']]},
  drum:{t:'DS-1〜4 共通値',rows:function(s){return [['PIC-201',BINDS.press(s)+' MPa'],['LIC',BINDS.levelMM(s)+' mm'],['蒸気流量',BINDS.steamKgs(s)+' kg/s']]},acts:[['tv-plus','TV ＋'],['tv-minus','TV －']]},
  tg:{t:'TG-1 TURBINE',rows:function(s){return [['VALVE',BINDS.tvPct(s)+' %'],['SPEED',s.turbineTripped?'0 rpm':'3,000 rpm'],['GEN',BINDS.elecMW(s)+' MWe']]},acts:[['tv-plus','VALVE ＋'],['tv-minus','VALVE －'],['tg-trip','TRIP'],['tg-reset','RESET']]},
  gen:{t:'GEN-1',rows:function(s){return [['JI-501',BINDS.elecMW(s)+' MWe'],['DEMAND',BINDS.demand(s)+' MWe']]},acts:[['demand-500','500'],['demand-750','750'],['demand-1000','1000']]},
  cond:{t:'CND-1 CONDENSER',rows:function(){var b=curBs();return [['55-02 真空',b?fmt(b.cond.vac)+' kPa':'—'],['42-02 水位',b?sgn(b.hw.level)+' mm':'—']]},acts:[['vp-start','真空ポンプ 起動'],['vp-stop','停止']]},
  feed:{t:'FWP FEEDWATER',rows:function(s){return [['FI-210',BINDS.feedKgs(s)+' kg/s'],['MV',BINDS.feedPct(s)+' %'],['MODE',sim.feedAuto?'AUT':'MAN']]},acts:[['feed-auto','AUT'],['feed-man','MAN'],['feed-minus','－'],['feed-plus','＋']]},
  eccs:{t:'ECCS-601',rows:function(){var b=curBs();return [['注入',b?fmt(b.eccs.flow*5800)+' t/h':'—'],['注入弁',b?fmt(b.eccs.vPos*100)+' %':'—']]},acts:[['eccs-v-auto','自動'],['eccs-v-open','開'],['eccs-v-close','閉']]}
};
var activeFP=null, fpReturnEl=null;
function updateFP(s){
  if(!activeFP||!$('#fpPanel').classList.contains('act'))return;
  var rows=activeFP.def.rows(s);
  for(var i=0;i<rows.length;i++){
    var cell=$('#fpVal'+i);
    if(cell)setTxt(cell,rows[i][1]);
  }
}
function closeFP(restoreFocus){
  var p=$('#fpPanel');
  if(!p||!p.classList.contains('act'))return;
  p.classList.remove('act');
  activeFP=null;
  if(restoreFocus&&fpReturnEl&&typeof fpReturnEl.focus==='function'){
    fpReturnEl.focus();
  }
  fpReturnEl=null;
}
function openFP(eq,eqLabel,triggerEl){
  var def,pumpIdx=null;
  if(eq.indexOf('pump')===0){pumpIdx=+eq.slice(4);def={t:'MCP-'+(pumpIdx+1),rows:function(s){return [['STATE',pumps[pumpIdx]?'RUN':'STOP'],['FLOW',pumps[pumpIdx]?fmt(s.flowFrac*16.7)+' %':'0 %'],['LOOP',pumpIdx<4?'1':'2']]},acts:[['__pon','START'],['__poff','STOP']]}}
  else def=FPDEF[eq]; if(!def)return;
  var title=(eq==='drum'&&eqLabel)?(eqLabel+'（DS-1〜4 共通値）'):def.t;
  fpReturnEl=triggerEl||document.activeElement;
  activeFP={eq:eq,def:def,pumpIdx:pumpIdx};
  var s=sim.getState();
  var rows=def.rows(s);
  $('#fpTitle').textContent=title;
  $('#fpBody').innerHTML=rows.map(function(r,idx){return '<div class="kv"><span class="lab">'+r[0]+'</span><span class="dig" id="fpVal'+idx+'">'+r[1]+'</span></div>'}).join('')
    +(def.acts.length?'<div class="brow">'+def.acts.map(function(a){return '<button data-fpact="'+a[0]+'">'+a[1]+'</button>'}).join('')+'</div>':'');
  $$('#fpBody [data-fpact]').forEach(function(b){b.addEventListener('click',function(){
    var a=b.dataset.fpact;
    if(a==='__pon'){pumps[pumpIdx]=1;syncPumps();render()} else if(a==='__poff'){pumps[pumpIdx]=0;syncPumps();render()}
    else doAct(a,b);
    updateFP(sim.getState());
  })});
  $('#fpPanel').classList.add('act');
  // C01: 開いた直後に詳細内へフォーカス移動（閉じるボタンへ）
  $('#fpClose').focus();
}
// C01: Escapeで閉じて元の設備ボタンへ戻す・Tabは詳細内に留める
document.addEventListener('keydown',function(ev){
  var p=$('#fpPanel');
  if(!p||!p.classList.contains('act'))return;
  if(ev.key==='Escape'){
    ev.preventDefault();
    ev.stopPropagation();
    closeFP(true);
    return;
  }
  if(ev.key==='Tab'){
    var focusables=$$('button:not(:disabled),[tabindex]:not([tabindex="-1"])',p);
    if(!focusables.length)return;
    var first=focusables[0], last=focusables[focusables.length-1];
    if(ev.shiftKey){
      if(document.activeElement===first||!p.contains(document.activeElement)){ev.preventDefault();last.focus()}
    }else{
      if(document.activeElement===last||!p.contains(document.activeElement)){ev.preventDefault();first.focus()}
    }
  }
});

// ---------- view / style ----------
var STYLEMETA={c:{title:'БЩУ-4\u00A0 RBMK-1000',sub:'11-01',main:'主盤面',diagram:'系統図',aux:'記録・保守'}};
function viewId(v){return v==='main'?('main-'+style):(v==='aux'?'aux-'+style:'view-'+v)}
function applyView(){
  if(view!=='diagram')closeFP(false);
  $$('.view').forEach(function(v){v.classList.remove('act')});
  var id=viewId(view);
  var el=document.getElementById(id); if(el)el.classList.add('act');
  var tabBtns=$$('#tabs [data-view]');
  tabBtns.forEach(function(b){b.classList.toggle('sel',b.dataset.view===view)});
  if(window.PPSShell&&window.PPSShell.syncTabs){
    window.PPSShell.syncTabs(tabBtns.map(function(b){
      var v=b.dataset.view;
      var pid=viewId(v);
      return {btn:b,active:v===view,panelId:pid};
    }));
  }
  syncUrlState();
  render();
}
function setView(v){view=v;applyView()}
function setStyle(s2){
  style=s2; document.body.dataset.style=s2;
  var m=STYLEMETA[s2]; $('#hdrTitle').innerHTML=m.title; $('#hdrSub').textContent=m.sub;
  $('#tabMain').textContent=m.main; $('#tabDiagram').textContent=m.diagram; $('#tabAux').textContent=m.aux;
  applyView();
}
setStyle(style); setView(view);
$$('[data-scale]').forEach(function(b){b.classList.toggle('sel',parseFloat(b.dataset.scale)===timeScale)});

// ---------- 保存・読込 (5 枠 + ファイル) / 燃料の減り・故障の設定 ----------
var SAVE_KEY='pps-rbmk-save-';
function saveData(){return {v:1,plant:'rbmk',savedAt:Date.now(),sim:sim.serialize(),bop:bop.serialize(),app:{pumps:pumps.slice(),rodAuto:rodAuto,rodGroup:rodGroup,msivOpen:msivOpen,savedValve:savedValve,demandMW:demandMW,currentIc:currentIc}}}
function loadData(d){
  if(!d||d.plant!=='rbmk'||!d.sim||!d.bop)throw new Error('bad');
  sim=PowerPlantSim.restoreSimulator(d.sim); bop=RbmkBOP.restore(sim,d.bop); role=bop.role; fuelOn=!bop.fuelFreeze; malfOn=bop.malfunctions!==false;
  var a=d.app||{}; pumps=(a.pumps||icPumps('rated')).slice(); rodAuto=!!a.rodAuto; rodGroup=a.rodGroup||'ALL'; msivOpen=a.msivOpen!==false; savedValve=a.savedValve||1; demandMW=a.demandMW||0; currentIc=a.currentIc||'rated';
  hist=[];almLog=[];acked={};buzzerOff=false;mpAckedBy={};if(window.RbmkUI)RbmkUI.reset();
  mpSyncToggleLabels();syncSettingBtns();syncUrlState();render();
}
function slotRead(i){try{return JSON.parse(localStorage.getItem(SAVE_KEY+i)||'null')}catch(e){return null}}
function two(n){return String(n).padStart(2,'0')}
function renderSaves(){
  var h='';
  for(var i=1;i<=5;i++){
    var d=slotRead(i),dt=d?new Date(d.savedAt):null;
    h+='<tr><td class="num">'+i+'</td><td>'+(d?'<span class="num">'+two(dt.getMonth()+1)+'/'+two(dt.getDate())+' '+two(dt.getHours())+':'+two(dt.getMinutes())+'</span>':'<span style="opacity:.5">空き</span>')+'</td><td class="num">'+(d?BINDS.time({t:d.sim.t||0}):'')+'</td><td class="num">'+(d?fmt(d.sim.electricMW||0)+' MWe':'')+'</td>'
      +'<td><button data-slot-save="'+i+'">保存</button> <button data-slot-load="'+i+'"'+(d?'':' disabled')+'>読込</button> <button data-slot-del="'+i+'"'+(d?'':' disabled')+'>消す</button></td></tr>';
  }
  $('#saveBody').innerHTML=h;
}
function openSave(){if(mpGuest){flash('ゲストは保存・読込できない');return}renderSaves();$('#saveModal').classList.add('act');$('#saveClose').focus()}
function closeSave(){$('#saveModal').classList.remove('act')}
$('#saveBtn').addEventListener('click',openSave);
$('#saveClose').addEventListener('click',closeSave);
$('#saveModal').addEventListener('click',function(e){
  var t=e.target;
  if(t===$('#saveModal')){closeSave();return}
  var b=t.closest('[data-slot-save]');if(b){try{localStorage.setItem(SAVE_KEY+b.dataset.slotSave,JSON.stringify(saveData()))}catch(err){flash('保存できなかった')}renderSaves();return}
  b=t.closest('[data-slot-load]');if(b){try{loadData(slotRead(b.dataset.slotLoad));closeSave()}catch(err){flash('読み込めなかった')}return}
  b=t.closest('[data-slot-del]');if(b){try{localStorage.removeItem(SAVE_KEY+b.dataset.slotDel)}catch(err){}renderSaves();return}
});
$('#saveExport').addEventListener('click',function(){
  var blob=new Blob([JSON.stringify(saveData())],{type:'application/json'});
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='rbmk-'+BINDS.time(sim.getState()).replace(/:/g,'')+'.json';document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);document.body.removeChild(a)},500);
});
$('#saveImport').addEventListener('click',function(){$('#saveFile').click()});
$('#saveFile').addEventListener('change',function(e){
  var f=e.target.files&&e.target.files[0];if(!f)return;
  var rd=new FileReader();rd.onload=function(){try{loadData(JSON.parse(rd.result));closeSave()}catch(err){flash('読み込めなかった')}e.target.value=''};rd.readAsText(f);
});
document.addEventListener('keydown',function(ev){if(ev.key==='Escape'&&$('#saveModal').classList.contains('act'))closeSave()});
function syncSettingBtns(){
  $$('[data-fuel]').forEach(function(b){b.classList.toggle('on',(b.dataset.fuel==='on')===fuelOn)});
  $$('[data-malf]').forEach(function(b){b.classList.toggle('on',(b.dataset.malf==='on')===malfOn)});
}
$$('[data-fuel]').forEach(function(b){b.addEventListener('click',function(){fuelOn=b.dataset.fuel==='on';if(bop)bop.fuelFreeze=!fuelOn;try{localStorage.setItem('pps-rbmk-fuel',fuelOn?'on':'off')}catch(e){}syncSettingBtns()})});
$$('[data-malf]').forEach(function(b){b.addEventListener('click',function(){malfOn=b.dataset.malf==='on';if(bop)bop.malfunctions=malfOn;try{localStorage.setItem('pps-rbmk-malf',malfOn?'on':'off')}catch(e){}syncSettingBtns()})});
syncSettingBtns();

// ---------- main loop ----------
if(params.simsec){var remain=+params.simsec;while(remain>0){var chunk=Math.min(remain,5);bop.step(chunk,pumps);if(rodAuto)bop.rodAuto(chunk);sim.step(chunk/Math.max(timeScale,1),Math.max(timeScale,1));var st0=sim.getState();hist.push(RbmkUI.histPoint(st0,bop.getState()));remain-=chunk}}
if(params.pump){params.pump.split(',').forEach(function(p){var kv=p.split(':');pumps[+kv[0]]=+kv[1]});syncPumps()}
if(params.rod){sim.commandRods(parseFloat(params.rod));sim.step(2,timeScale)}
var lastTs=performance.now(),histAcc=0;
function loop(ts){
  var dt=Math.min(0.12,(ts-lastTs)/1000); lastTs=ts;
  if(timeScale>0){
    if(bop&&!mpGuest){bop.step(dt*timeScale,pumps);if(rodAuto)bop.rodAuto(dt*timeScale)}
    sim.step(dt,timeScale);
    if(window.TroubleUI)TroubleUI._tick(sim,dt*timeScale);
    histAcc+=dt*timeScale;
    if(histAcc>2){histAcc=0;var st=sim.getState();hist.push(RbmkUI.histPoint(st,curBs()));if(hist.length>600)hist.shift()}
  }
  render();
  requestAnimationFrame(loop);
}
render();
requestAnimationFrame(loop);

// ---------- multiplayer hooks (PPSHooks) ----------
var mpAckedBy={}, mpGuest=false, mpFakeSim=null;
function mpSyncToggleLabels(){
  var mv=$('#msivVal'); if(mv)mv.textContent=msivOpen?'開':'閉';
  var cv=$('#azCoverBtn'); if(cv)cv.textContent=coverOpen?'カバー 閉':'カバー 開';
  $$('.feedAutoBtn').forEach(function(b){b.classList.toggle('on',sim.feedAuto)}); $$('.feedManBtn').forEach(function(b){b.classList.toggle('on',!sim.feedAuto)});
  $$('.demBtn').forEach(function(b){b.classList.toggle('on',+b.textContent===demandMW)});
  var ra=$('#rodAutoBtnC'),rm=$('#rodManBtnC'); if(ra){ra.classList.toggle('on',rodAuto);rm.classList.toggle('on',!rodAuto)}
  var fa=$('#feedAutoBtnC'),fm=$('#feedManBtnC'); if(fa){fa.classList.toggle('on',sim.feedAuto);fm.classList.toggle('on',!sim.feedAuto)}
  $$('.grpBtn').forEach(function(b){b.classList.toggle('on',(rodGroup==='ALL'&&b.dataset.act==='rod-grp-all')||(rodGroup==='A'&&b.dataset.act==='rod-grp-a')||(rodGroup==='B'&&b.dataset.act==='rod-grp-b'))});
  $$('[data-scale]').forEach(function(b){b.classList.toggle('sel',parseFloat(b.dataset.scale)===timeScale)});
}
function mpFake(){
  if(mpFakeSim)return mpFakeSim;
  var tmp=PowerPlantSim.createSimulator('rbmk1000','rated');
  mpFakeSim={_state:tmp.getState(),events:[],feedAuto:true,feedValve:1,azActive:false,turbineTripped:false,
    getState:function(){return this._state},step:function(){return this._state},
    commandRods:function(){},moveRods:function(){},setPumpsRunning:function(){},setTurbineValve:function(){},setGridDemandMW:function(){},setFeedAuto:function(){},az5:function(){},resetAZ:function(){},tripTurbine:function(){},resetTurbine:function(){},_event:function(){}};
  return mpFakeSim;
}
window.PPSHooks={
  getSnapshot:function(){return {state:sim.getState(),ui:{pumps:pumps.slice(),rodAuto:rodAuto,rodGroup:rodGroup,msivOpen:msivOpen,coverOpen:coverOpen,demandMW:demandMW,timeScale:timeScale,feedAuto:!!sim.feedAuto,feedValve:sim.feedValve,azActive:!!sim.azActive,turbineTripped:!!sim.turbineTripped},bop:bop?bop.getState():null,events:(sim.events||[]).slice(-12),almLog:almLog.slice(-14),acked:Object.assign({},acked),ackedBy:JSON.parse(JSON.stringify(mpAckedBy))}},
  applySnapshot:function(snap){
    if(!snap||!snap.state)return;
    var ui=snap.ui||{};
    pumps=(ui.pumps||pumps).slice(); rodAuto=!!ui.rodAuto; rodGroup=ui.rodGroup||'ALL'; msivOpen=ui.msivOpen!==false; coverOpen=!!ui.coverOpen;
    demandMW=ui.demandMW||750; if(typeof ui.timeScale==='number')timeScale=ui.timeScale;
    almLog=(snap.almLog||[]).slice(); acked=Object.assign({},snap.acked||{}); mpAckedBy=JSON.parse(JSON.stringify(snap.ackedBy||{}));
    if(mpGuest){guestBs=snap.bop||null;var f=mpFake(); f._state=snap.state; f.events=(snap.events||[]).slice(); f.feedAuto=!!ui.feedAuto; f.feedValve=(typeof ui.feedValve==='number')?ui.feedValve:1; f.azActive=!!ui.azActive; f.turbineTripped=!!ui.turbineTripped;}
    mpSyncToggleLabels(); render();
  },
  execCommand:function(cmd,meta){
    if(!cmd)return null; var name=(meta&&meta.name)||'ゲスト'; var desc=null;
    window.__PPS_SUPPRESS_LOG=true;
    try{
      if(cmd.kind==='act'){
        if(cmd.act==='ack'||cmd.act==='ack-all'){alarmsNow(sim.getState()).forEach(function(a){acked[a.id]=1;mpAckedBy[a.id]={name:name,t:sim.getState().t}});desc='ackall';}
        else{doAct(cmd.act,document.createElement('button'));desc='act';}
      }else if(cmd.kind==='pump'){pumps[cmd.idx]=cmd.on?1:0;syncPumps();desc='pump';}
      else if(cmd.kind==='scale'){timeScale=cmd.value;desc='scale';}
      else if(cmd.kind==='ic'){currentIc=cmd.ic;sim=PowerPlantSim.createSimulator('rbmk1000',cmd.ic);pumps=icPumps(cmd.ic);demandMW=icDemand(cmd.ic);syncPumps();sim.setGridDemandMW(demandMW);newBop();hist=[];almLog=[];acked={};mpAckedBy={};desc='ic';}
      else if(cmd.kind==='slider'){sim.commandRods(1-(+cmd.value)/100);rodAuto=false;desc='slider';}
      else if(cmd.kind==='ack'){acked[cmd.id]=1;mpAckedBy[cmd.id]={name:name,t:sim.getState().t};desc='ack';}
      else if(cmd.kind==='ackall'){alarmsNow(sim.getState()).forEach(function(a){acked[a.id]=1;mpAckedBy[a.id]={name:name,t:sim.getState().t}});desc='ackall';}
      mpSyncToggleLabels(); render();
    }catch(e){}
    window.__PPS_SUPPRESS_LOG=false;
    return desc;
  },
  noteAck:function(id,name){acked[id]=1;mpAckedBy[id]={name:name,t:sim.getState().t};render();},
  noteAckAll:function(name){alarmsNow(sim.getState()).forEach(function(a){acked[a.id]=1;mpAckedBy[a.id]={name:name,t:sim.getState().t}});render();},
  setGuestMode:function(on){
    mpGuest=!!on;
    if(on){sim=mpFake();}
    else{currentIc='rated';sim=PowerPlantSim.createSimulator('rbmk1000','rated');pumps=[1,1,1,1,1,1,0,0];syncPumps();sim.setGridDemandMW(demandMW);newBop();guestBs=null;hist=[];almLog=[];acked={};mpAckedBy={};render();}
  },
  isGuest:function(){return mpGuest}
};
})();

