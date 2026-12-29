/* power-sim webapp — 画面制御（スキン切替・系統図・倍率・初期条件） */
(function(){
'use strict';
// 盤全体から探す時は js/domq.js(PPQ)が覚えた結果を使う(毎フレーム探し直さない。返す配列は読むだけ)
var $=function(s,r){return r?r.querySelector(s):(window.PPQ?PPQ.one(s):document.querySelector(s))};
var $$=function(s,r){return r?Array.prototype.slice.call(r.querySelectorAll(s)):(window.PPQ?PPQ.all(s):Array.prototype.slice.call(document.querySelectorAll(s)))};
function clamp(v,a,b){return v<a?a:(v>b?b:v)}
// toLocaleString(…, 桁の指定) は呼ぶたびに書式の物を作り直して重いので、同じ書式の物を桁数ごとに使い回す(結果の文字は同じ)
var NF={};function nf(d){return NF[d]||(NF[d]=new Intl.NumberFormat('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}))}
function fmt(n,d){var fac=Math.pow(10,d||0);var v=Math.round(Number(n)*fac)/fac;if(v===0)v=0;return nf(d||0).format(v)}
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
var VIEWS=['main','nis','lfd','fuel','feed','turb','diagram','pipe','sys','aux'];
var view=params.view||'main'; if(VIEWS.indexOf(view)<0)view='main';
// 盤は幅の狭い面を 4 面並べる(js/board4.js。2026-12-24)。どの欄をどの面に置くかは js/rbmk-board.js の表
var B4=window.PPBoard4&&PPBoard4.on()?PPBoard4:null;
function seen(v){return view===v||!!(B4&&B4.has(view,v))}   // 元の画面 v の欄が、今のタブに出ているか
/* 系統盤(1号機): 全体監視/配管操作 と 区画。配管操作に切り替えると一番上の区画を選んで詳細(view-pipe)を出す */
var HAS_SYS=!!document.getElementById('tabSys'), sysMode='mon', sysSec=0;
if(HAS_SYS&&(view==='diagram'||view==='pipe'))view='sys';
if(!HAS_SYS&&view==='sys')view='diagram';
function effView(){return view==='sys'?(sysMode==='op'?'pipe':'diagram'):view}
function syncSysBar(){
  var bar=document.getElementById('sysBar'); if(!bar)return;
  bar.hidden=view!=='sys';
  bar.querySelectorAll('[data-sysmode]').forEach(function(b){var on=b.dataset.sysmode===sysMode;b.classList.toggle('sel',on);b.setAttribute('aria-pressed',on?'true':'false')});
  bar.querySelectorAll('[data-sec]').forEach(function(b){var on=sysMode==='op'&&+b.dataset.sec===sysSec;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false')});
  var sel=document.getElementById('sysSec'); sel.disabled=false; sel.value=String(sysSec);
}
function setSysMode(m){
  if(m===sysMode)return;            // 同じボタンの押し直しは表示を変えない
  sysMode=m; if(m==='op'&&window.RbmkPipe)RbmkPipe.show(sysSec); applyView();   // 区画の選択は全体監視に戻っても消さない(最初から一番上が選ばれた状態を保つ)
}
function setSysSec(i){
  sysSec=i; sysMode='op'; if(i>=0&&window.RbmkPipe)RbmkPipe.show(i); applyView();
}
(function(){var bar=document.getElementById('sysBar'); if(!bar)return;
  bar.addEventListener('click',function(e){
    var sb=e.target.closest('[data-sec]'); if(sb){setSysSec(+sb.dataset.sec);return}
    var b=e.target.closest('[data-sysmode]'); if(b)setSysMode(b.dataset.sysmode);
  });
  document.getElementById('sysSec').addEventListener('change',function(e){setSysSec(+e.target.value)});
})();
var currentIc=(params.ic&&PowerPlantSim.INITIAL_CONDITIONS&&PowerPlantSim.INITIAL_CONDITIONS[params.ic])?params.ic:'cold_shutdown';   // 既定は止まっている状態(2026-12-07)
function icPumps(id){return id==='cold_shutdown'?[0,0,0,0,0,0,0,0]:(id==='hot_standby'?[1,1,0,0,1,1,0,0]:(id==='rated'?[1,1,1,0,1,1,1,0]:[1,1,1,1,1,1,1,1]))}
function icDemand(id){return id==='cold_shutdown'||id==='hot_standby'?0:(id==='rated'?1000:200)}
var sim=PowerPlantSim.createSimulator('rbmk1000',currentIc);
var timeScale=(params.scale!==undefined&&!isNaN(parseFloat(params.scale)))?parseFloat(params.scale):1;
var pumps=icPumps(currentIc);
var rodAuto=false, rodGroup='ALL', rodSpeed='med', msivOpen=(currentIc!=='cold_shutdown'), savedValve=1.0;
// 発電所の残りの系統 (rbmk-bop.js)。立場(?role=)はメニューから選ばなくなった(2026-12-06 ユーザーの指示。いつも運転員)。古い URL のために受け付けだけ残す
var ROLE_IDS=['op','shift','chief','manager'];
var role=ROLE_IDS.indexOf(params.role)>=0?params.role:'op';
var fuelOn=true, malfOn=false;   // 故障模擬は、ほかの号機と同じく初めは切。手順どおりに運転しても機器が勝手に壊れていた(2026-12-26)
try{fuelOn=localStorage.getItem('pps-rbmk-fuel')!=='off';malfOn=localStorage.getItem('pps-rbmk-malf')==='on'}catch(e){}
var bop=null, guestBs=null;
function newBop(){bop=RbmkBOP.create(sim,currentIc,{role:role,malfunctions:malfOn});bop.fuelFreeze=!fuelOn;if(window.RbmkUI)RbmkUI.reset()}
window.__rbmkBop=function(){return bop};
function curBs(){return mpGuest?guestBs:(bop?bop.getState():null)}
function flash(m){
  // 画面の上に浮かぶ文は出さない(2026-12-24 ユーザーの指示「実物の盤にない物はいらない」)。理由は 記録・保守 の事象記録に残し、盤では注意音だけ
  if(m&&bop&&bop._event&&!mpGuest)bop._event(m);
  if(window.RbmkSound)RbmkSound.caution();
}
var almLat=PPPut.latch('main');   // 確認するまで残す警報(js/put.js)
function almAll(){var a=alarmsNow(sim.getState()),on={};a.forEach(function(x){on[x.id]=1});return a.concat(Object.keys(almLat.list()).filter(function(id){return !on[id]}).map(function(id){return {id:id}}))}
var coverOpen=false, acked={}, buzzerOff=false, almLog=[], lastAlmIds='', almTestUntil=0;
var recMainC=null, recAuxC=null, recTurbC=null;
var TREND_SPAN=1200;   // 記録紙の幅(秒)
(window.PPRecs=window.PPRecs||{}).aux=function(){return hist}; var hist=[]; // {t,power,press,xe,logFlux,period,rodCm,...}
var demandMW=icDemand(currentIc);
var MAIN_TRENDS=[
  {k:'power',label:'熱出力',color:'#a0271c',get:function(p){return p.power*100},lo:0,hi:120,unit:'%'},
  {k:'press',label:'圧力',color:'#27407e',get:function(p){return p.press},lo:0,hi:8,unit:'MPa'},
  {k:'logFlux',label:'LOG FLUX',color:'#1e6b52',get:function(p){return p.logFlux!=null?p.logFlux:Math.log10(Math.max(p.power||1e-9,1e-9))},lo:-7,hi:1,dec:0,unit:'dec'},
  {k:'period',label:'周期',color:'#b85d19',inv:true,get:function(p){return p.period!=null&&isFinite(p.period)&&p.period?p.period:Infinity},lo:-20,hi:20,dec:0,unit:'s'},
  {k:'rodPos',label:'棒位置',color:'#5b4b8a',get:function(p){return p.rodCm!=null?p.rodCm:0},lo:0,hi:700,dec:0,unit:'cm'}
];
function defaultMainTrend(icId){
  return icId==='cold_shutdown'||icId==='hot_standby'
    ? {power:false,press:false,logFlux:true,period:true,rodPos:true}
    : {power:true,press:true,logFlux:false,period:false,rodPos:false};
}
var mainTrendOn=defaultMainTrend(currentIc);
function syncMainTrendPick(){
  var el=$('#mainTrendPick'); if(!el)return;
  $$('input[data-mtrend]',el).forEach(function(cb){cb.checked=!!mainTrendOn[cb.dataset.mtrend]});
}
function mainTrendSeries(){return MAIN_TRENDS.filter(function(t){return mainTrendOn[t.k]})}
var histPast=false;
function seedHist(){
  hist=[];histPast=false;if(!window.RbmkUI)return;
  var st=sim.getState();hist.push(RbmkUI.histPoint(st,curBs()));histPast=currentIc==='rated'&&st.t<5&&!!(window.PPFluct&&PPFluct.past);
}
// 定格の初期条件は、定格で運転を続けていた状態。記録紙には、始める前の 20 分ぶんの線も入っている(計器の揺らぎは js/fluct.js と同じ物。2026-12-24)
function seedPast(){
  histPast=false;if(hist.length&&hist[0].t<0)return;   // マルチのホストの記録をもう受け取っている
  var st=sim.getState(),bs=curBs(),f=PPFluct.past('rbmk'),g=PPFluct.past('bop'),o=[];
  for(var t=-TREND_SPAN;t<0;t+=10)o.push(RbmkUI.histPoint(f(st,t),g(bs,t)));
  hist=o.concat(hist.slice(1));
}
function histLive(){return hist.filter(function(p){return p.t>=0})}   // 始めてからの記録(データの表)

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
syncPumps(); sim.setGridDemandMW(demandMW);
if(sim.setRodGroup)sim.setRodGroup(rodGroup);
if(sim.setRodSpeed)sim.setRodSpeed(rodSpeed);
newBop(); seedHist();

// ---------- static construction ----------
// C alarm tiles
var TILEDEF=[['ORM_LOW','ORM 低'],['POWER_HIGH','出力 高'],['PRESS_HIGH','圧力 高'],['LEVEL_LOW','水位 低低'],['FLOW_LOW','流量 低'],['FUEL_TEMP_HIGH','温度 高'],['XE_HIGH','Xe 蓄積'],['AZ5','AZ-5 作動'],['TG_TRIP','TG 停止'],['PUMP_LOW','ポンプ 停止'],['CORE_DAMAGE','炉心 損傷'],['VOID_HIGH','ボイド 高'],['PERIOD_SHORT','周期 短'],['SUR_HIGH','起動率 高'],['FLUX_HIGH','中性子束 高'],['DET_FAIL','検出器 故障'],['DET_DEV','検出器 偏差'],['ROD_BLOCK','引抜 阻止'],['LOCAL_HIGH','局所出力 高'],['MCP_VIB','ポンプ振動 高'],['AC_LOSS','所内電源 喪失'],
// 系統ごとにまとめた窓(2026-12-26 ユーザーの指示「警報音が鳴っても、警告灯が反応しないからどこか分からん」)。鳴る警報は、必ずどれかの窓が光る
['G_LVL','分離器 水位'],['G_FW','給水 脱気器'],['G_COND','復水器 異常'],['G_WQ','水質 純水'],['G_MS','主蒸気管 異常'],['G_TB','タービン 異常'],['G_GEN','発電機 励磁'],
['G_ECCS','ECCS 作動'],['G_RAD','放射線 高'],['G_GAS','黒鉛 ガス'],['G_HEPA','排気 HEPA'],['G_FUEL','燃料 監視'],['G_VLV','弁 故障'],['G_EQ','機器 故障']];
var TILE_GRP=[[/^LVL_/,'G_LVL'],[/^(AIR_BIND|DA_)/,'G_FW'],[/^(HW_|VAC_)/,'G_COND'],[/^(COND_HI|PH_LO|DW_|MU_|CST_)/,'G_WQ'],[/^(MS_THERM|WATER_HAMMER)/,'G_MS'],[/^TB_/,'G_TB'],[/^GEN_/,'G_GEN'],[/^(ECCS_|DG_)/,'G_ECCS'],[/^RAD_/,'G_RAD'],[/^(GR_|CG_)/,'G_GAS'],[/^HEPA_/,'G_HEPA'],[/^(FUEL_PEAK|BURN_LIM|ECP_)/,'G_FUEL'],[/^(VTQ|VSTK|VACT)_/,'G_VLV']],TILE_OWN={};
TILEDEF.forEach(function(d){TILE_OWN[d[0]]=1});
function tileOf(id){if(TILE_OWN[id])return id;for(var i=0;i<TILE_GRP.length;i++)if(TILE_GRP[i][0].test(id))return TILE_GRP[i][1];return 'G_EQ'}
function tileHTML(){return TILEDEF.map(function(d){return '<div class="tile" data-tile="'+d[0]+'">'+d[1]+'</div>'}).join('')}
$('#tilesC').innerHTML=tileHTML();
// C strips
var STRIPS=[['21-03','熱出力',0,3200,function(s){return s.thermalMW},'MWt',2640],['21-05','電気出力',0,1200,function(s){return s.electricMW},'MWe',1000],['23-11','分離器圧力',0,10,function(s){return s.drumPressureMPa},'MPa',7.6],['23-14','分離器水位',-150,150,function(s){return s.drumLevelIndicated*100},'mm',120],['25-02','循環流量',0,130,function(s){return s.flowFrac*100},'%',null],['27-08','燃料温度',0,1400,function(s){return s.fuelTempC},'℃',1150]];
$('#stripsC').innerHTML=STRIPS.map(function(st,i){
  var rz=''; if(st[6]!=null){var p=(st[6]-st[2])/(st[3]-st[2])*100;rz='<div class="rz" style="left:'+p+'%;right:0"></div>'}
  if(st[0]==='23-14'){rz='<div class="rz lft" style="left:0;width:10%"></div><div class="rz" style="left:90%;right:0"></div>'}
  if(st[0]==='25-02'){rz='<div class="rz lft" style="left:0;width:34%"></div>'}
  return '<div class="strip"><span class="nm"><span class="tno">'+st[0]+'</span>'+st[1]+'</span><div class="bar" data-range="'+st[2]+','+st[3]+'">'+rz+'<div class="mk" id="stripMk'+i+'"></div></div><span class="dig val" id="stripVal'+i+'">0</span></div>'}).join('');
// 帯の飾り付け: 制限域の位置を CSS 変数へ写す。目盛と数字は js/edgemeter.js が描く(2026-12-11 アナログの縦形計器に作り直し。前の LED 風の 0/25/50/75/100 は使わない)
function decorateBars(){document.querySelectorAll('.strip:not(.mm-sm) .bar,.logbar-wrap .bar').forEach(function(bar){if(bar.dataset.bd)return;bar.dataset.bd='1';
  bar.querySelectorAll('.rz').forEach(function(rz){if(rz.classList.contains('lft')){var w=parseFloat(rz.style.width);if(!isNaN(w))bar.style.setProperty('--ze1',w+'%')}else{var l=parseFloat(rz.style.left);if(!isNaN(l))bar.style.setProperty('--z2',l+'%')}});
})}
decorateBars(); document.addEventListener('DOMContentLoaded',decorateBars);
// 主操作盤 記録計チャンネル切替
var mtp=$('#mainTrendPick');
if(mtp){
  mtp.innerHTML=MAIN_TRENDS.map(function(t){return '<label><input type="checkbox" data-mtrend="'+t.k+'"'+(mainTrendOn[t.k]?' checked':'')+'><i style="background:'+t.color+'"></i>'+t.label+'</label>'}).join('');
  mtp.addEventListener('change',function(e){var cb=e.target;if(cb&&cb.dataset&&cb.dataset.mtrend){mainTrendOn[cb.dataset.mtrend]=cb.checked;render()}});
}
// selsyn dials
// 制御棒の位置の指示計(セルシン): 盤に埋め込んだ角形の計器。0〜7(×100 cm)を 240° に。中心・A群・B群・全棒の 4 連。
// 丸い計器は全号機で js/dial.js(PPDial)だけで描く(2026-12-06 ユーザーの指示。ケース・ねじ・縁・目盛り・針・ガラスの細かさは dial.js)
function dialSVG(id,label,tag){
  return '<div class="sy" data-u="4"><span class="lab pps-npl"><span class="tno">'+tag+'</span>'+label+'</span><svg id="'+id+'" role="img" aria-label="'+label+'"></svg></div>'}
$('#selsynC').innerHTML=dialSVG('syNeedleC','中心','34-60')+dialSVG('syNeedleA','A群','34-61')+dialSVG('syNeedleB','B群','34-63')+dialSVG('syNeedleAll','全棒','34-65');
['syNeedleC','syNeedleA','syNeedleB','syNeedleAll'].forEach(function(id){PPDial.fill(id,{max:7,major:1,minor:10,unit:'×100 cm'})});
// pumps rows
function pumpRowC(i){return '<div class="prow"><span class="pn">P-'+(i+1)+'</span><span class="stat" data-st="mcp'+i+'" data-lens="am">運転</span><button data-pump="'+i+'" data-pumact="on" data-lens="gn">起動</button><button data-pump="'+i+'" data-pumact="off" data-lens="rd">停止</button></div>'}
$('#pumpsC').innerHTML=[0,1,2,3,4,5,6,7].map(pumpRowC).join('');
// E tag list
// reactivity lists
var RGDEF=[['ROD-501','rodPcm'],['XE-402','xenonPcm'],['QI-404','voidPcm'],['TI-301','fuelTempPcm'],['AZ5-TIP','graphiteTipPcm']];
function rgHTML(){return RGDEF.map(function(r){return '<div class="kv"><span class="lab num">'+r[0]+'</span><span class="dig" data-rg="'+r[1]+'">0</span></div>'}).join('')}
var rgl=$('#rgListC'); if(rgl)rgl.innerHTML=rgHTML();

// ---------- bindings ----------
var NI=window.PPNukeInst;
function nucOf(s){return s.nuclear||(NI?NI.computeMetrics(s.powerFrac,s.reactivity.totalPcm):{cps:0,fluxPct:s.powerFrac*100,logFlux:-6,logMeterPct:12.5,periodS:Infinity,doublingTimeS:Infinity,surDpm:0})}
function fmtPcmFixed(v){return NI?NI.fmtPcm(v):sgn(v)}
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
  rhoTotal:function(s){return fmtPcmFixed(s.reactivity.totalPcm)}, decayPct:function(s){return (s.decayHeatFrac*100).toFixed(1)},
  logFlux:function(s){var n=nucOf(s);return NI?NI.fmtLogFlux(n.logFlux):sgnDec(n.logFlux,2)},
  nucCps:function(s){var n=nucOf(s);return NI?NI.fmtCps(n.cps):fmt(n.cps)},
  nucFlux:function(s){var n=nucOf(s);return NI?NI.fmtFluxPct(n.fluxPct):n.fluxPct.toFixed(2)},
  period:function(s){var n=nucOf(s);return NI?NI.fmtPeriod(n.periodS):'----'},
  nucSur:function(s){var n=nucOf(s);return NI?NI.fmtSur(n.surDpm):sgnDec(n.surDpm,2)},
  nucT2:function(s){var n=nucOf(s);return NI?NI.fmtPeriod(n.doublingTimeS):'----'},
  diffWorth:function(s){var w=s.rodWorth?s.rodWorth.diffWorthPcmPerCm:0;return NI?NI.fmtWorth(w):sgnDec(w,2)},
  predRho:function(s){var w=s.rodWorth?s.rodWorth.predWithdrawPcm:0;return fmtPcmFixed(w)},
  pumpsOn:function(){return String(pumps.reduce(function(a,b){return a+b},0))}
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
/* 記録計(全タブ)。2026-12-08 ユーザーの指示「記録計は具体的な値が読めないと意味がない」で、目盛の数字と時間の目盛を付けた。
 * 実物の多ペン記録計にならう: 記録紙は 10 目(太い線は 50%)、左の端にペンごとの目盛(ペンの色で 0・25・50・75・100% の所の値、上に単位)、
 * 紙は一定の速さで送る(右の端が今。20 分ぶん。時間の目盛は 1 分おき、5 分おきに数字)。右の端の三角がペンの今の位置。
 * series: {get(p)→値, lo, hi(目盛の範囲), unit, color, dec(目盛の数字の小数の桁)}。古い書き方 {max} は lo=0, hi=max。 */
/* 1/M の図(核計装タブ 11-72): 横 = 全棒の挿入 [cm](左が挿入側)、縦 = 1/M。点 = 記録、破線 = 最後の 2 点の外挿、
 * 縦の線 = 基準の時の ECP(臨界予測棒位置)と ±500 pcm の帯、細い縦線 = 今の棒位置。紙と目盛は記録計と同じ作り */
function drawInvM(cv,su){
  if(!cv)return;var ctx=cv.getContext('2d'),k=2,W=cv.clientWidth*k,H=cv.clientHeight*k;if(W<=0||H<=0)return;
  if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
  ctx.setTransform(k,0,0,k,0,0);var w=W/k,h=H/k;ctx.clearRect(0,0,w,h);
  var L=34,R=14,T=8,B=18,pw=w-L-R,ph=h-T-B,X0=700,X1=300;
  var xs=function(cm){return L+(X0-cm)/(X0-X1)*pw},ys=function(m){return T+(1-m/1.2)*ph};
  ctx.fillStyle='#f3efdf';ctx.fillRect(L,T,pw,ph);
  ctx.font='10px "SF Mono",Consolas,Menlo,monospace';ctx.textBaseline='middle';
  for(var c=700;c>=300;c-=50){var x=xs(c);ctx.strokeStyle=c%100===0?'#b9b29a':'#dcd5bd';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,T);ctx.lineTo(x,T+ph);ctx.stroke();
    if(c%100===0){ctx.fillStyle='#141614';ctx.textAlign='center';ctx.fillText(String(c),x,T+ph+10)}}
  for(var m=0;m<=1.2001;m+=0.2){var y=ys(m);ctx.strokeStyle=Math.abs(m-1)<1e-6||m<1e-6?'#b9b29a':'#dcd5bd';ctx.beginPath();ctx.moveTo(L,y);ctx.lineTo(L+pw,y);ctx.stroke();
    ctx.fillStyle='#141614';ctx.textAlign='right';ctx.fillText(m.toFixed(1),L-4,y)}
  ctx.textAlign='left';ctx.fillText('cm',3,T+ph+10);
  ctx.strokeStyle='#4a4c46';ctx.strokeRect(L+.5,T+.5,pw-1,ph-1);
  if(!su)return;
  ctx.save();ctx.beginPath();ctx.rect(L,T,pw,ph);ctx.clip();
  if(su.bandCm&&su.bandCm[0]!=null&&su.bandCm[1]!=null){ctx.fillStyle='rgba(39,64,126,.12)';var a=xs(su.bandCm[0]),b=xs(su.bandCm[1]);ctx.fillRect(Math.min(a,b),T,Math.abs(b-a),ph)}
  if(su.ecpRefCm!=null){ctx.strokeStyle='#27407e';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(xs(su.ecpRefCm),T);ctx.lineTo(xs(su.ecpRefCm),T+ph);ctx.stroke()}
  if(su.rodCm!=null){ctx.strokeStyle='#4a4c46';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(xs(su.rodCm)+.5,T);ctx.lineTo(xs(su.rodCm)+.5,T+ph);ctx.stroke()}
  var pts=su.points||[];
  if(pts.length&&su.predCm!=null){var p=pts[pts.length-1];ctx.strokeStyle='#6b6b18';ctx.lineWidth=1.5;ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo(xs(p.xCm),ys(p.invM));ctx.lineTo(xs(su.predCm),ys(0));ctx.stroke();ctx.setLineDash([])}
  if(pts.length>1){ctx.strokeStyle='#6b6b18';ctx.lineWidth=1.5;ctx.beginPath();pts.forEach(function(p,i){var x=xs(p.xCm),y=ys(Math.min(p.invM,1.2));i?ctx.lineTo(x,y):ctx.moveTo(x,y)});ctx.stroke()}
  ctx.fillStyle='#6b6b18';pts.forEach(function(p){ctx.beginPath();ctx.arc(xs(p.xCm),ys(Math.min(p.invM,1.2)),3,0,Math.PI*2);ctx.fill()});
  ctx.restore();
}
/* 局所出力の図(12-10): 左 = 上部、右 = 下部。円を 4 象限(I 右上・II 左上・III 左下・IV 右下)に分け、炉の平均を 100 として色を塗る
 * (低い = 青、平均 = 紙の色、高い = 赤)。検出器に信号が無い時は塗らない */
function drawLfMap(cv,lf){
  if(!cv)return;var ctx=cv.getContext('2d'),k=2,W=cv.clientWidth*k,H=cv.clientHeight*k;if(W<=0||H<=0)return;
  if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
  ctx.setTransform(k,0,0,k,0,0);var w=W/k,h=H/k;ctx.clearRect(0,0,w,h);ctx.fillStyle='#f3efdf';ctx.fillRect(0,0,w,h);
  var r=Math.min(w/4.6,h/2.5),cy=h/2+4,cx=[w/4,3*w/4],lg=document.documentElement.getAttribute('data-plang')||'ja',tit=lg==='en'?['UPPER','LOWER']:lg==='ru'?['ВЕРХ','НИЗ']:['上部','下部'];
  ctx.font='12px "Power Panel Maru",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  var col=function(v){if(v==null)return '#d9d3bd';var d=Math.max(-1,Math.min(1,(v-100)/20));return d>=0?'rgb('+Math.round(243-d*60)+','+Math.round(239-d*150)+','+Math.round(223-d*170)+')':'rgb('+Math.round(243+d*170)+','+Math.round(239+d*110)+','+Math.round(223+d*40)+')'};
  var ang=[[-Math.PI/2,0],[Math.PI,1.5*Math.PI],[Math.PI/2,Math.PI],[0,Math.PI/2]],lab=['I','II','III','IV'];
  for(var L=0;L<2;L++){
    for(var q=0;q<4;q++){ctx.beginPath();ctx.moveTo(cx[L],cy);ctx.arc(cx[L],cy,r,ang[q][0],ang[q][1]);ctx.closePath();ctx.fillStyle=col(lf&&lf.ok?lf.rel[L*4+q]:null);ctx.fill();ctx.strokeStyle='#4a4c46';ctx.lineWidth=1;ctx.stroke();
      var a=(ang[q][0]+ang[q][1])/2;ctx.fillStyle='#141614';ctx.fillText(lab[q],cx[L]+Math.cos(a)*r*.55,cy+Math.sin(a)*r*.55)}
    ctx.fillText(tit[L],cx[L],cy-r-10)}
}
function trendLabel(v,dec){var a=Math.abs(v),t=a>=1000?Math.round(a).toLocaleString('en-US'):a.toFixed(dec||0);return (v<0?'−':'')+t}
// 紙の上の高さ(0〜1)。inv は周期計の目盛(1/T): まん中が ∞、上へ +20 s、下へ −20 s
function trendU(se,lo,hi,v){return se.inv?0.5+0.5*clamp(hi/v,-1,1):(v-lo)/(hi-lo)}
function drawTrend(cv,series){
    if (window.PPMimic && PPMimic.trend && !document.body.classList.contains("sim-mobile")) return PPMimic.trend(cv, hist, series, TREND_SPAN);
  var ctx=cv.getContext('2d'),k=2,W=cv.clientWidth*k,H=cv.clientHeight*k;if(W<=0||H<=0)return;
  if(cv.width!==W||cv.height!==H){cv.width=W;cv.height=H}
  if(PPPut.sameTrend(cv,hist,series))return;   // 記録が増えた時・大きさや言葉が変わった時だけ描き直す(軽量化)
  ctx.clearRect(0,0,W,H);
  var FONT="'Power Panel Meiban','Power Panel Maru',sans-serif", fs=10*k;
  ctx.font=fs+'px '+FONT;
  var S=series.map(function(se){var lo=se.lo!=null?se.lo:0,hi=se.hi!=null?se.hi:se.max;return {se:se,lo:lo,hi:hi,dec:se.dec||0}});
  var five=H/k>=150, fr=five?[0,.25,.5,.75,1]:[0,.5,1];
  function tick(q,f){return q.se.inv?(f===.5?'∞':trendLabel(q.hi/(2*f-1),q.dec)):trendLabel(q.lo+(q.hi-q.lo)*f,q.dec)}
  S.forEach(function(q){var w=ctx.measureText(q.se.unit||'').width;fr.forEach(function(f){w=Math.max(w,ctx.measureText(tick(q,f)).width)});q.w=w+6*k});
  var top=14*k,bot=15*k,x0=4*k,x1=W-9*k;S.forEach(function(q){x0+=q.w});
  var y0=top,y1=H-bot;
  // 記録紙
  ctx.fillStyle='#f1ecd9';ctx.fillRect(x0,y0,x1-x0,y1-y0);
  for(var i=0;i<=10;i++){var y=Math.round(y1-(y1-y0)*i/10)+.5;ctx.strokeStyle=i%5===0?'#a8997a':'#d3c8aa';ctx.lineWidth=i%5===0?1.6*k/2:k/2;ctx.beginPath();ctx.moveTo(x0,y);ctx.lineTo(x1,y);ctx.stroke()}
  var lang=document.documentElement.getAttribute('data-plang')||'ja',MIN=lang==='ja'?'分':lang==='ru'?'мин':'min';
  ctx.textBaseline='alphabetic';ctx.textAlign='center';ctx.fillStyle='#2a2b27';
  for(var m=0;m<=TREND_SPAN/60;m++){var x=Math.round(x1-(x1-x0)*m*60/TREND_SPAN)+.5,maj=m%5===0;
    ctx.strokeStyle=maj?'#a8997a':'#dcd2b6';ctx.lineWidth=maj?1.6*k/2:k/2;ctx.beginPath();ctx.moveTo(x,y0);ctx.lineTo(x,y1);ctx.stroke();
    if(maj)ctx.fillText(m===0?'0':'−'+m,x,H-4*k)}
  ctx.textAlign='left';ctx.fillText(MIN,4*k,H-4*k);
  ctx.strokeStyle='#5d574a';ctx.lineWidth=k;ctx.strokeRect(x0,y0,x1-x0,y1-y0);
  // ペンごとの目盛(左の端)
  var xs=4*k;
  S.forEach(function(q){
    var xr=xs+q.w-3*k;ctx.fillStyle=q.se.color;ctx.textAlign='right';
    ctx.font='bold '+fs+'px '+FONT;ctx.fillText(q.se.unit||'',xr,top-4*k);
    ctx.font=fs+'px '+FONT;
    fr.forEach(function(f){var y=y1-(y1-y0)*f;ctx.textBaseline=f===1?'top':f===0?'alphabetic':'middle';ctx.fillText(tick(q,f),xr,f===1?y+1*k:f===0?y-1*k:y)});
    ctx.textBaseline='alphabetic';
    ctx.fillRect(xs,top-2*k,q.w-4*k,1.4*k);
    xs+=q.w;
  });
  if(hist.length<1)return;
  var t1=hist[hist.length-1].t,t0=t1-TREND_SPAN;
  ctx.save();ctx.beginPath();ctx.rect(x0,y0,x1-x0,y1-y0);ctx.clip();
  S.forEach(function(q){
    ctx.strokeStyle=q.se.color;ctx.lineWidth=1.3*k;ctx.lineJoin='round';ctx.beginPath();var on=false;
    hist.forEach(function(p){
      if(p.t<t0)return;
      var v=q.se.get(p);
      if(v==null||(!isFinite(v)&&!q.se.inv)){on=false;return}
      var x=x1-(t1-p.t)/TREND_SPAN*(x1-x0),y=y1-clamp(trendU(q.se,q.lo,q.hi,v),-0.02,1.02)*(y1-y0);
      if(!on){ctx.moveTo(x,y);on=true}else ctx.lineTo(x,y);
    });
    ctx.stroke();
  });
  ctx.restore();
  // ペンの今の位置(右の端の三角)
  S.forEach(function(q){
    var lv=q.se.get(hist[hist.length-1]);
    if(lv==null||(!isFinite(lv)&&!q.se.inv))return;
    var y=y1-clamp(trendU(q.se,q.lo,q.hi,lv),0,1)*(y1-y0);
    ctx.fillStyle=q.se.color;ctx.beginPath();ctx.moveTo(x1+.5*k,y);ctx.lineTo(x1+7*k,y-4*k);ctx.lineTo(x1+7*k,y+4*k);ctx.closePath();ctx.fill();
  });
}
var lastCoreDraw=0;
// ---------- 主操作盤の照光押ボタンと状態の窓 ----------
// 押した時ではなく、シミュレータの状態から毎回決める(起動を押しても、実際に回るまで「運転」は点かない)。
// 状態の窓は実物のランプと同じ: 文字(「運転」)もレンズの色も変えない。点灯=運転 / ゆっくり点滅=遷移中(回り上がり・惰性で回り下がり) / 消灯=停止。
// 故障した機器は止まっているので消灯。故障は警報(設備の故障)で知らせる(2026-12-06 ユーザーの指示「物理的にあり得ない挙動はすべてダメ」)
function setStat(el,st){
  if(st==='fault')st='stop';
  if(!el||el._st===st)return; el._st=st; el.dataset.state=st;
  el.classList.toggle('on',st!=='stop'); el.classList.toggle('blink',st==='start'||st==='stopping');
}
function setNogo(el,d){if(el&&el.classList.contains('nogo')!==d){el.classList.toggle('nogo',d);el.setAttribute('aria-disabled',d?'true':'false')}}
function setLit(el,on){if(el&&el.classList.contains('on')!==on)el.classList.toggle('on',on)}
function panelLamps(s,bs,als){
  var mc=document.getElementById('main-c'); if(!mc||view!=='main')return;
  var br=(bs&&bs.broken)||{}, sp=(bs&&bs.spd)||{};
  // 回転(rbmk-bop.js の _spin)が定格の 95% に届くまでは始動中、止めてから 5% を切るまでは停止中(惰性で回っている)
  function tr(id,run){var v=sp[id];if(v==null)return run?'run':'stop';return run?(v<0.95?'start':'run'):(v>0.05?'stopping':'stop')}
  for(var i=0;i<8;i++){
    var m=bs&&bs.mcp?bs.mcp[i]:null, run=m&&m.run!=null?!!m.run:!!pumps[i], st=tr('mcp'+(i+1),run);
    if(st==='run'&&m&&!m.out)st='start';   // 出口弁を開ける前は始動中
    setStat(mc.querySelector('[data-st="mcp'+i+'"]'),st);
    setLit(mc.querySelector('[data-pump="'+i+'"][data-pumact="on"]'),st==='run'||st==='start');
    setLit(mc.querySelector('[data-pump="'+i+'"][data-pumact="off"]'),st==='stop'||st==='stopping');
  }
  var e=bs&&bs.eccs;
  if(e){
    var d=e.d||{}, ds=d.set||1500, sts=[tr('eccsP1',e.p[0]),tr('eccsP2',e.p[1]),d.run?(!(d.brk||d.brk===undefined&&d.rpm>=0.95*ds)?'start':'run'):(d.rpm>0.05*ds?'stopping':'stop')];
    ['1','2','d'].forEach(function(k,j){
      setStat(mc.querySelector('[data-st="'+['eccsP1','eccsP2','eccsD'][j]+'"]'),sts[j]);
      setLit(mc.querySelector('[data-act="eccs-start-'+k+'"]'),sts[j]==='run'||sts[j]==='start');
      setLit(mc.querySelector('[data-act="eccs-stop-'+k+'"]'),sts[j]==='stop'||sts[j]==='stopping');
    });
  }
  $$('[data-act="tg-trip"]').forEach(function(b){setLit(b,!!s.turbineTripped)});   // タービン・復水器のタブのキノコ形も
  var mvP=bs&&bs.msivP!=null?bs.msivP:(msivOpen?1:0),mvG=msivOpen?mvP<1:mvP>0;   // 動いている間は、どちらの灯も消えて、押した方が点滅する
  setLit(mc.querySelector('[data-ind="msivO"]'),mvP>=1); setLit(mc.querySelector('[data-ind="msivC"]'),mvP<=0);
  [['open',mvP>=1,msivOpen],['close',mvP<=0,!msivOpen]].forEach(function(q){var b=mc.querySelector('[data-act="msiv-'+q[0]+'"]');if(!b)return;setLit(b,q[1]);if(b.classList.contains('mv')!==(mvG&&q[2]))b.classList.toggle('mv',mvG&&q[2])});
  setLit(document.getElementById('azBtnC'),!!s.azActive);
  azCoverShow();
  setLit(mc.querySelector('[data-act="ack"]'),almLat.any());
}
function render(){
  var s=sim.getState();
  var bs=curBs(); if(window.RbmkUI&&bs)RbmkUI.render(s,bs,view,pumps);
  Object.keys(BINDS).forEach(function(k){var val=BINDS[k](s);$$('[data-bind="'+k+'"]').forEach(function(el){setTxt(el,val)})});
  $$('[data-rg]').forEach(function(el){setTxt(el,fmtPcmFixed(s.reactivity[el.dataset.rg]))});
  // LOG FLUX アナログ指示計の針
  var lmk=$('#logFluxMk'); if(lmk){var lp=clamp(nucOf(s).logMeterPct,0,100);lp=lp.toFixed(1);if(lmk._l!==lp){lmk._l=lp;lmk.style.left=lp+'%';if(lmk.parentNode)lmk.parentNode.style.setProperty('--v',lp)}}
  // strips C
  STRIPS.forEach(function(st,i){var v=st[4](s);var mk=$('#stripMk'+i),val=$('#stripVal'+i);if(mk){var pc=clamp((v-st[2])/(st[3]-st[2]),0,1)*100;pc=pc.toFixed(1);if(mk._l!==pc){mk._l=pc;mk.style.left=pc+'%';if(mk.parentNode)mk.parentNode.style.setProperty('--v',pc)}}if(val){var sv=(st[0]==='23-14')?sgn(v):fmt(v,st[0]==='23-11'?2:0);var h=sv+' <span class="unit">'+st[5]+'</span>';if(val._h!==h){val._h=h;val.innerHTML=h}}});
  // E tags
  // lamps & pump buttons
  // 制御棒の「引抜」「挿入」は、その向きに棒が動いている間だけ光る(全号機同じ。2026-12-08)
  (function(){var tg=s.rodTarget,mo=!s.azActive&&tg!=null&&tg<s.rodInsertion-1e-4,mi=!s.azActive&&tg!=null&&tg>s.rodInsertion+1e-4;
    $$('[data-act="rod-out"]').forEach(function(b){b.classList.toggle('on',mo)});$$('[data-act="rod-in"]').forEach(function(b){b.classList.toggle('on',mi)});$$('[data-act="rod-hold"]').forEach(function(b){setLit(b,!s.azActive&&!mo&&!mi)});})();   // 止まっている間は「保持」が点く(2026-12-27)
  // セルシン: 挿入 0..1 → 0..7(×100 cm)。中心・A群・B群・全棒それぞれ実位置を表示
  var rg=s.rodGroups||{C:s.rodInsertion,A:s.rodInsertion,B:s.rodInsertion};
  PPDial.set('syNeedleC',rg.C*7); PPDial.set('syNeedleA',rg.A*7); PPDial.set('syNeedleB',rg.B*7); PPDial.set('syNeedleAll',s.rodInsertion*7);
  // alarms (A05: buzzerOff は音声消音のみで、未確認タイル .unack の点滅表示は維持する)
  var als=alarmsNow(s);var ids=als.map(function(a){return a.id}).join(',');
  // 停止・待機・低出力の状態で始めた時に、もう出ている警報は確認済みから始める(点灯だけで、点滅せず鳴らない。2026-12-23 ユーザーの指示)
  if(s.t<2&&/^(cold|hot|low)/.test(currentIc))als.forEach(function(a){acked[a.id]=1});
  if(ids!==lastAlmIds){
    var was=lastAlmIds.split(',');
    als.forEach(function(a){if(was.indexOf(a.id)<0&&a.id){almLog.push({t:s.t,id:a.id,tag:a.tag||a.id,st:'ACT'});if(almLog.length>14)almLog.shift()}});
    // 消えた警報は「確認済み」を外す(また出た時は、新しい警報として点滅し、鳴る)
    lastAlmIds.split(',').forEach(function(id){if(id&&!als.some(function(a){return a.id===id})){almLat.step(id,0);if(acked[id])almLat.ack(id);delete acked[id];delete mpAckedBy[id]}});
    lastAlmIds=ids;
  }
  var testOn=performance.now()<almTestUntil;
  als.forEach(function(a){almLat.step(a.id,1,!!acked[a.id]);if(acked[a.id])almLat.ack(a.id)});
  Object.keys(almLat.list()).forEach(function(id){if(acked[id]&&!als.some(function(a){return a.id===id})){almLat.ack(id);delete acked[id]}});   // 元へ戻った後に確認した物
  if(almLat.fresh())buzzerOff=false;
  var tOn={},tNew={};als.forEach(function(a){tOn[tileOf(a.id)]=1});Object.keys(almLat.list()).forEach(function(id){var k=tileOf(id);tOn[k]=1;tNew[k]=1});
  $$('.tile').forEach(function(t){var k=t.dataset.tile;PPPut.C(t,'tile'+((tOn[k]||testOn)?' act':'')+(tNew[k]&&!testOn?' unack':''))});
  $$('[data-act="buzzer"]').forEach(function(b){b.classList.toggle('on',buzzerOff);b.setAttribute('aria-pressed',buzzerOff?'true':'false')});
  $$('[data-act="alm-test"]').forEach(function(b){b.classList.toggle('on',testOn);b.setAttribute('aria-pressed',testOn?'true':'false')});
  panelLamps(s,bs,als);
  if(window.RbmkSound)RbmkSound.update(s,bs,{view:view,turb:seen('turb'),buzzer:!buzzerOff,unackIds:Object.keys(almLat.list()),msiv:msivOpen,fire:!!(bs&&bs.broken&&bs.broken.fire)});
  // 警報履歴の状態: 発生中は未確認=ACT / 確認済み=ACK、消えた警報は RTN(復帰)で確定する(ACKしても ACT のまま残さない)
  var curAlm={}; als.forEach(function(a){curAlm[a.id]=1});
  almLog.forEach(function(l){if(l.st!=='RTN'){if(curAlm[l.id])l.st=acked[l.id]?'ACK':'ACT';else if(l.st)l.st='RTN'}});
  var almHTML=als.length?als.map(function(a){return '<tr class="'+(acked[a.id]?'':'unack')+'"><td class="num">'+BINDS.time(s)+'</td><td>'+a.pri+'</td><td class="num">'+(a.tag||a.id)+'</td><td class="num">'+(a.value||'')+'</td><td>'+(acked[a.id]?'ACK':a.state)+'</td><td>'+(acked[a.id]?'ACK':'UNACK')+'</td><td><button data-ackone="'+a.id+'">ACK</button></td></tr>'}).join(''):'<tr><td colspan="7">―</td></tr>';
  $$('.almBody').forEach(function(tb){
    var nextH=view==='aux'&&document.body.dataset.style==='c'
      ? (almLog.length?almLog.slice().reverse().map(function(l){return '<tr><td class="num">'+BINDS.time({t:l.t})+'</td><td class="num">'+l.tag+'</td><td>'+(l.st||'ACT')+'</td></tr>'}).join(''):'<tr><td colspan="3">―</td></tr>')
      : almHTML;
    if(tb._h!==nextH){tb._h=nextH;tb.innerHTML=nextH}
  });
  // 運転の状態: 文字を変えず、決まった窓のどれかを点ける(AZ-5・炉心損傷は警報窓に出る)
  // 冷態停止では崩壊熱で thermalFrac が約 1.1% 残るため、核出力 powerFrac・圧力・冷却材温度で判定する
  var mode=(s.powerFrac<0.005&&s.drumPressureMPa<0.5&&(s.coolantTempC==null||s.coolantTempC<120))?'cold':((s.turbineTripped||s.azActive||s.damaged)?'startup':'power');
  $$('#modeVal [data-mode]').forEach(function(m){setLit(m,m.dataset.mode===mode)});
  // button states
  // 押しても効かない時(インターロック): 見た目は変えない(実物のボタンは薄くならない)。押せば沈んで音もするが、何も起きない
  $$('.azResetBtn,#azResetBtnC').forEach(function(b){setNogo(b,!(s.azActive&&s.powerFrac<0.02&&!s.damaged))});
  $$('.azBtnB,.azBtnE,#azBtnC').forEach(function(b){setNogo(b,s.azActive||s.damaged)});
  $$('.tgResetBtn,#tgResetBtn').forEach(function(b){setNogo(b,!s.turbineTripped)});
  // MCP ポンプ: 運転中ポンプへの起動・停止中ポンプへの停止は nogo(押せば音と注意ビープ、操作はしない)
  $$('[data-pump]').forEach(function(b){setNogo(b,pumps[+b.dataset.pump]===(b.dataset.pumact==='on'?1:0))});
  // 系統図(js/rbmk-sysdiag.js)は開いている時だけ値を入れる
  if(effView()==='diagram'&&window.RbmkSysDiag&&bs)RbmkSysDiag.update(s,bs,{pumps:pumps,msivOpen:msivOpen,feedValve:sim.feedValve});
  if(seen('turb')&&window.RbmkTurbMimic)RbmkTurbMimic.update(s);
  if(window.RbmkPipe&&bs)RbmkPipe.update(s,bs,{pumps:pumps,msivOpen:msivOpen});
  // trends (only visible canvases cheap)
  if(view==='main'&&style==='c'){drawTrend($('#trendC'),mainTrendSeries());if(recMainC)recMainC.update()}
  if(view==='aux'&&style==='c'){if($('#trend9'))RbmkUI.drawT9(drawTrend,hist[hist.length-1]);else drawTrend($('#trendAuxC'),RbmkUI.trendSeries());if(recAuxC)recAuxC.update()}
  // 給水・復水タブの記録計: 分離器水位(−1.5〜+1.5 m)・脱気器 水位(0〜3.2 m)・ホットウェル 水位(−400〜+400 mm)・給水流量(0〜130 %)
  if(seen('feed')&&style==='c')drawTrend($('#trendFeedC'),[{get:function(p){return (p.level||0)*100},lo:-150,hi:150,unit:'mm',color:'#b8321f'},{get:function(p){return p.da||0},lo:0,hi:3.2,dec:1,unit:'m',color:'#27407e'},
    {get:function(p){return p.hw||0},lo:-400,hi:400,unit:'mm',color:'#3a7d3a'},{get:function(p){return (p.feed||0)*100},lo:0,hi:120,unit:'%',color:'#8a5a14'}]);
  if(seen('turb')&&style==='c'){drawTrend($('#trendTurbC'),[{get:function(p){return p.rpm||0},lo:0,hi:4000,unit:'rpm',color:'#b8321f'},{get:function(p){return p.vac||0},lo:0,hi:100,unit:'kPa',color:'#27407e'},
    {get:function(p){return p.vib||0},lo:0,hi:10,dec:1,unit:'mm/s',color:'#3a7d3a'},{get:function(p){return p.mw||0},lo:0,hi:1200,unit:'MW',color:'#8a5a14'}]);if(recTurbC)recTurbC.update()}
  // 核計装タブの記録計: 中間レンジ LOG N(10⁻⁸〜1 → −8〜0 dec)・起動レンジ 計数率(1〜10⁵ cps → 0〜5 dec)・出力レンジ(0〜125 %)
  if(seen('nis')&&style==='c')drawTrend($('#trendNisC'),[{get:function(p){return p.nisIr==null?-8:p.nisIr},lo:-8,hi:0,unit:'dec',color:'#b8321f'},{get:function(p){return p.nisSr==null?0:p.nisSr},lo:0,hi:5,unit:'log cps',color:'#27407e'},
    {get:function(p){return p.nisPr||0},lo:0,hi:120,unit:'%',color:'#3a7d3a'}]);
  if(seen('nis')&&style==='c')drawInvM($('#invMC'),s.startup);
  if(seen('lfd')&&style==='c'){drawTrend($('#trendLfdC'),[{get:function(p){return p.lfRad==null?0:p.lfRad},lo:0,hi:20,unit:'%',color:'#b8321f'},{get:function(p){return p.lfAo==null?0:p.lfAo},lo:-50,hi:50,unit:'%',color:'#27407e'},
    {get:function(p){return p.lfMax||0},lo:0,hi:125,unit:'%',color:'#3a7d3a'}]);drawLfMap($('#lfMapC'),s.local)}
  var now=performance.now(); if(now-lastCoreDraw>600){lastCoreDraw=now;var c1=$('#coreMapC');if(c1&&view==='main'&&style==='c')drawCore(c1,s)}
}

// ---------- actions ----------
function syncRodBtns(){
  $$('.grpBtn').forEach(function(b){b.classList.toggle('on',
    (rodGroup==='ALL'&&b.dataset.act==='rod-grp-all')||(rodGroup==='C'&&b.dataset.act==='rod-grp-c')||
    (rodGroup==='A'&&b.dataset.act==='rod-grp-a')||(rodGroup==='B'&&b.dataset.act==='rod-grp-b'))});
  $$('.spdBtn').forEach(function(b){b.classList.toggle('on',
    (rodSpeed==='slow'&&b.dataset.act==='rod-spd-slow')||(rodSpeed==='med'&&b.dataset.act==='rod-spd-med')||
    (rodSpeed==='fast'&&b.dataset.act==='rod-spd-fast'))});
}
function doAct(act,el){
  var s=sim.getState();
  // タービン弁: 「開」「閉」を押している間だけ動く(全開 ⇔ 全閉 30 秒。advance で動かす)。押すと昇速・圧力の自動制御は手動に替わる
  var mtv=/^cv-tv-(open|close)$/.exec(act);
  if(mtv){if(!mpGuest){tvHold=mtv[1]==='open'?1:-1;if(bop)bop.tb.auto=false;if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'act',act:act})}render();return}
  if(act==='cv-stop')tvHold=0;
  if(bop&&!mpGuest){
    if(act==='tg-reset'){var why=bop.tgResetBlock();if(why){flash(why);render();return}}
    var r=bop.act(act);
    if(r!==false){if(typeof r==='string')flash(r);if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'act',act:act});render();return}
    if(act==='tv-plus'||act==='tv-minus')bop.tb.auto=false;
    if(act.indexOf('demand-')===0)bop.rx.pset=+act.split('-')[1]/10;
  }
  switch(act){
    case 'rod-out': if(sim.stepRods)sim.stepRods(-1,rodGroup,rodSpeed); else sim.commandRods(s.rodInsertion-0.05); if(!sim.autoPermit||sim.autoPermit())rodAuto=false; break;
    case 'rod-in': if(sim.stepRods)sim.stepRods(1,rodGroup,rodSpeed); else sim.commandRods(s.rodInsertion+0.05); if(!sim.autoPermit||sim.autoPermit())rodAuto=false; break;
    case 'rod-hold': if(sim.holdRods)sim.holdRods(); else sim.commandRods(s.rodInsertion); if(!sim.autoPermit||sim.autoPermit())rodAuto=false; break;
    case 'rod-run-out': sim.commandRods(0,rodGroup); if(!sim.autoPermit||sim.autoPermit())rodAuto=false; break;   // 押し続けている間(離すと rod-hold)
    case 'rod-run-in': sim.commandRods(1,rodGroup); if(!sim.autoPermit||sim.autoPermit())rodAuto=false; break;
    case 'rod-auto': rodAuto=!rodAuto; break;   // 自動は臨界前から入れておける。棒を動かすのは中性子束 4% から (原作。bop.rodAuto)
    case 'rod-man': rodAuto=false; break;
    case 'rod-grp-all': rodGroup='ALL'; if(sim.setRodGroup)sim.setRodGroup(rodGroup); break;
    case 'rod-grp-c': rodGroup='C'; if(sim.setRodGroup)sim.setRodGroup(rodGroup); break;
    case 'rod-grp-a': rodGroup='A'; if(sim.setRodGroup)sim.setRodGroup(rodGroup); break;
    case 'rod-grp-b': rodGroup='B'; if(sim.setRodGroup)sim.setRodGroup(rodGroup); break;
    case 'rod-spd-slow': rodSpeed='slow'; if(sim.setRodSpeed)sim.setRodSpeed(rodSpeed); break;
    case 'rod-spd-med': rodSpeed='med'; if(sim.setRodSpeed)sim.setRodSpeed(rodSpeed); break;
    case 'rod-spd-fast': rodSpeed='fast'; if(sim.setRodSpeed)sim.setRodSpeed(rodSpeed); break;
    case 'lar-on': if(sim.setLar)sim.setLar(true); break;   // 局所自動制御(局所出力タブ 12-11)
    case 'lar-off': if(sim.setLar)sim.setLar(false); break;
    case 'su-on': if(sim.setStartupMode)sim.setStartupMode(true); break;   // 物理起動(核計装タブ 11-71)
    case 'su-off': if(sim.setStartupMode)sim.setStartupMode(false); break;
    case 'su-ref': if(sim.startupRef)sim.startupRef(); break;
    case 'su-rec': if(sim.startupRecord)sim.startupRecord(); break;
    case 'ctime-1': case 'ctime-10': case 'ctime-100': if(sim.setCountTime)sim.setCountTime(+act.split('-')[1]); break;   // 起動レンジの計数時間(核計装タブ)
    case 'feed-auto': sim.setFeedAuto(true); break;
    case 'feed-man': sim.setFeedAuto(false); break;
    case 'feed-plus': if(!sim.feedAuto)sim.feedValve=clamp(sim.feedValve+0.05,0,1); break;
    case 'feed-minus': if(!sim.feedAuto)sim.feedValve=clamp(sim.feedValve-0.05,0,1); break;
    case 'az5': if(coverOpen){sim.az5()} break;   // カバーが閉じている間は指が届かない(css/azcover.css)
    case 'az-cover': coverOpen=!coverOpen; break;   // 盤のカバーを押すと開く・閉じる(動きは azCoverShow)
    case 'az-reset': sim.resetAZ(); break;
    case 'tg-trip': sim.tripTurbine(); break;
    case 'tg-reset': if(sim.resetTurbine)sim.resetTurbine(); else {sim.turbineTripped=false; sim._event&&sim._event('TG_RESET','TG復帰');} break;
    case 'msiv-close': if(msivOpen){var mk=bop&&bop.msivLock&&bop.msivLock(false);if(mk){flash(mk);break}if(msFull())savedValve=s.turbineValve;msivOpen=false;if(bop){bop.msivTv=savedValve;bop.msivOpen=false}} break;
    case 'msiv-open': if(!msivOpen){var ml=bop&&bop.msivLock&&bop.msivLock(true);if(ml){flash(ml);break}msivOpen=true;if(bop){bop.msivTv=savedValve;bop.msivOpen=true}else sim.setTurbineValve(savedValve)} break;
    case 'tv-plus': tvBump(0.05); break;
    case 'tv-minus': tvBump(-0.05); break;
    case 'demand-500': case 'demand-750': case 'demand-1000': demandMW=+act.split('-')[1]; sim.setGridDemandMW(demandMW); break;
    case 'ack': almAll().forEach(function(a){acked[a.id]=1}); buzzerOff=true; break;
    case 'ack-all': almAll().forEach(function(a){acked[a.id]=1}); buzzerOff=true; break;
    case 'alm-test': almTestUntil=performance.now()+3000; if(window.RbmkSound)RbmkSound.test(); break;
    case 'buzzer': buzzerOff=true; break;   // 押すたびに入り切りすると、二人で押した時に鳴り直す。新しい警報が出るまで止める(2026-12-26)
  }

  $$('.rodAutoBtn').forEach(function(b){b.textContent=rodAuto?'AUTO':'AUTO: OFF'; b.classList.toggle('on',rodAuto)});
  $$('.feedAutoBtn').forEach(function(b){b.classList.toggle('on',sim.feedAuto)}); $$('.feedManBtn').forEach(function(b){b.classList.toggle('on',!sim.feedAuto)});
  $$('.demBtn').forEach(function(b){b.classList.toggle('on',+b.textContent===demandMW)});
  var ra=$('#rodAutoBtnC'),rm=$('#rodManBtnC'); if(ra){ra.classList.toggle('on',rodAuto);rm.classList.toggle('on',!rodAuto)}
  var fa=$('#feedAutoBtnC'),fm=$('#feedManBtnC'); if(fa){fa.classList.toggle('on',sim.feedAuto);fm.classList.toggle('on',!sim.feedAuto)}
  syncRodBtns();
  if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'act',act:act});
  render();
}
// AZ-5 のカバー(js/azcover.js): coverOpen が変わった時に開く・閉じる動きと音。押すと az-cover(マルチでも同じ操作として届く)
var azCover=null;
function azCoverShow(){var g=document.getElementById('azGuard');if(!g)return;if(!azCover)azCover=PPCover(g);azCover.set(coverOpen)}
// 動いている途中のカバーは押せない(手で持ち上げている途中と同じ)
document.addEventListener('click',function(e){var c=e.target.closest&&e.target.closest('#azCover');if(c&&azCover&&azCover.busy()){e.stopImmediatePropagation();e.preventDefault()}},true);
document.addEventListener('click',function(e){
  var t=e.target;
  var pb=t.closest('[data-pump]'); if(pb){if(pb.classList.contains('nogo'))return;var i=+pb.dataset.pump;pumps[i]=pb.dataset.pumact==='on'?1:0;syncPumps();if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'pump',idx:i,on:pumps[i]===1});render();return}
  var ab=t.closest('[data-act]'); if(ab&&!ab.disabled){if(!ab.classList.contains('nogo'))doAct(ab.dataset.act,ab);return}
  var ao=t.closest('[data-ackone]'); if(ao){acked[ao.dataset.ackone]=1;if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'ack',id:ao.dataset.ackone});render();return}
  var vb=t.closest('#tabs [data-view]'); if(vb){setView(vb.dataset.view);return}
  var sc=t.closest('[data-scale]'); if(sc){timeScale=parseFloat(sc.dataset.scale);$$('[data-scale]').forEach(function(b){b.classList.toggle('sel',b===sc)});syncUrlState();if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'scale',value:timeScale});return}
  var ic=t.closest('[data-ic]'); if(ic){btClear();currentIc=ic.dataset.ic;msivOpen=(currentIc!=='cold_shutdown');sim=PowerPlantSim.createSimulator('rbmk1000',currentIc);pumps=icPumps(currentIc);demandMW=icDemand(currentIc);syncPumps();sim.setGridDemandMW(demandMW);if(sim.setRodGroup)sim.setRodGroup(rodGroup);if(sim.setRodSpeed)sim.setRodSpeed(rodSpeed);newBop();mainTrendOn=defaultMainTrend(currentIc);syncMainTrendPick();seedHist();almLog=[];acked={};almLat.reset();buzzerOff=false;mpAckedBy={};syncUrlState();if(window.PPSOpLog&&!window.__PPS_SUPPRESS_LOG)window.PPSOpLog({kind:'ic',ic:currentIc});render();return}
});
// 調節弁の「＋」「－」(「開」「閉」)は、押している間だけ弁が動く(全開 ⇔ 全閉 30 秒・rbmk-bop.js)。
// 2026-12-07 ユーザーの指示「調節弁は押している間だけ動く」。押した時に cv-<弁>-open/close、離した時に cv-stop を送る(マルチでも同じ操作として届く)
var CV_HOLD={'feed-plus':'cv-fv-open','feed-minus':'cv-fv-close','tv-plus':'cv-tv-open','tv-minus':'cv-tv-close','hw-plus':'cv-hw-open','hw-minus':'cv-hw-close','da-lv-plus':'cv-dalv-open','da-lv-minus':'cv-dalv-close',
  'da-st-plus':'cv-dast-open','da-st-minus':'cv-dast-close','dump-plus':'cv-dump-open','dump-minus':'cv-dump-close'};
(function(){var held=null;
  function holdAct(b){return b.dataset.hold||CV_HOLD[b.dataset.act]||null}
  function release(){if(!held)return;held=null;RbmkAct('cv-stop',1)}   // 参加者(マルチ)の時は、ホストへ送る
  document.addEventListener('pointerdown',function(e){if(e.button!==0)return;var b=e.target.closest('[data-hold],[data-act]');if(!b||b.disabled||b.classList.contains('nogo'))return;
    var a=holdAct(b);if(!a)return;release();held=b;RbmkAct(a);
    try{b.setPointerCapture(e.pointerId)}catch(x){}},true);
  ['pointerup','pointercancel','lostpointercapture'].forEach(function(t){document.addEventListener(t,release,true)});
  document.addEventListener('keydown',function(e){if(e.repeat||(e.key!=='Enter'&&e.key!==' '))return;var b=e.target.closest&&e.target.closest('[data-hold],[data-act]');if(!b||!holdAct(b)||b.disabled||b.classList.contains('nogo'))return;release();held=b;RbmkAct(holdAct(b));e.preventDefault()},true);
  document.addEventListener('keyup',function(e){if(e.key==='Enter'||e.key===' ')release()},true);
  addEventListener('blur',release); document.addEventListener('visibilitychange',function(){if(document.hidden)release()});
  // 押し続ける操作なので、クリック(離した時)では何もしない
  document.addEventListener('click',function(e){var b=e.target.closest('[data-hold],[data-act]');if(b&&holdAct(b)){e.stopPropagation();e.preventDefault()}},true);
})();
// 制御棒の「引抜」「挿入」: 1 回押すと 5%、押し続けると離すまで続けて動く(2026-12-07 ユーザーの指示)
(function(){var t=null,run=false,skip=false,SEL='[data-act="rod-in"],[data-act="rod-out"]';
  function stop(){clearTimeout(t);t=null;if(run){run=false;skip=true;RbmkAct('rod-hold',1)}}
  document.addEventListener('pointerdown',function(e){if(e.button!==0)return;var b=e.target.closest(SEL);if(!b||b.disabled)return;skip=false;clearTimeout(t);
    try{b.setPointerCapture(e.pointerId)}catch(x){}
    var a=b.dataset.act;t=setTimeout(function(){t=null;run=true;RbmkAct(a==='rod-in'?'rod-run-in':'rod-run-out')},240)},true);
  ['pointerup','pointercancel','lostpointercapture'].forEach(function(ev){document.addEventListener(ev,stop,true)});
  addEventListener('blur',stop);
  document.addEventListener('click',function(e){if(skip&&e.target.closest(SEL)){skip=false;e.stopPropagation();e.preventDefault()}},true);
})();
window.RbmkAct=function(a,q){if(mpGuest&&window.PPSMP&&PPSMP.sendAct&&PPSMP.sendAct(a,q))return;doAct(a)};
// 主操作盤の調節計(js/mastation.js): 給水調節弁・タービン弁。ボタンは今の data-act(長押しは CV_HOLD)をそのまま使う
if(window.PPSMA){
  PPSMA.sim(function(){return mpGuest?mpFake():sim}); PPSMA.opt({dig:'dig'});
  PPSMA.add({id:'fw',name:'給水調節弁',tag:'РПК-1',auto:true,acts:{a:'feed-auto',m:'feed-man',c:'feed-minus',o:'feed-plus'},
    get:function(x){return x.feedValve},isAuto:function(x){return !!x.feedAuto}});
  PPSMA.add({id:'tv',name:'タービン弁',tag:'РК ТГ-1',auto:true,acts:{a:'sc-auto',m:'sc-man',c:'tv-minus',o:'tv-plus'},
    get:function(x){return x.getState().turbineValve},
    isAuto:function(){var t=mpGuest?(guestBs&&guestBs.tb):(bop&&bop.tb);return !!(t&&t.auto)}});
  // 給水・復水タブ・タービン復水器タブ・配管操作タブの調節弁(rbmk-bop.js が動かす。押している間は cv-<弁>-open/close)
  var B=function(){return mpGuest?guestBs:bop};
  var cvDef=function(id,name,tag,a,m,c,o,get,auto,demand){PPSMA.add({id:id,name:name,tag:tag,auto:true,acts:{a:a,m:m,c:c,o:o},
    get:function(){var b=B();return b?get(b):0},isAuto:function(){var b=B();return !!(b&&auto(b))},demand:demand&&function(){var b=B();return b?demand(b):0}})};
  cvDef('hw','補給弁','42-05','hw-auto','hw-man','hw-minus','hw-plus',function(b){return b.hw.valve},function(b){return b.hw.auto});
  cvDef('dalv','水位調整弁','44-10','da-lv-auto','da-lv-man','da-lv-minus','da-lv-plus',function(b){return b.da.lvValve},function(b){return b.da.lvAuto});
  cvDef('dast','加熱蒸気弁','44-06','da-st-auto','da-st-man','da-st-minus','da-st-plus',function(b){return b.da.stValve},function(b){return b.da.stAuto});
  // ダンプ弁: 赤い針 = 実際の開度(ダンプ流量から)、黒い三角 = 手動の時の指令
  cvDef('dump','ダンプ弁','БРУ-К','dump-auto','dump-man','dump-minus','dump-plus',function(b){return (mpGuest?b.dumpFrac:sim.dumpFrac||0)/0.3},function(b){return b.dump.auto},
    function(b){return b.dump.auto?(mpGuest?b.dumpFrac:sim.dumpFrac||0)/0.3:b.dump.man});
  // 設定器(前の －/＋。2026-12-08 ユーザーの指示で調節計と同じ形に): 赤い針 = 今の値、黒い三角 = 設定値。下げ・上げ は前の －/＋ の data-act のまま
  var S=function(){var x=mpGuest?mpFake():sim;return x&&x.getState?x.getState():x};
  var spDef=function(o){var g=o.sp;o.kind='sp';o.sp=function(){var b=B();return b?g(b):0};PPSMA.add(o)};
  spDef({id:'pset',name:'出力設定',tag:'33-01',lo:0,hi:120,labels:[0,60,120],unit:'%',dec:1,cells:4,acts:{dn:'pset-minus',up:'pset-plus'},btn:['下げ','上げ'],
    sp:function(b){return b.rx.pset},pv:function(){var s=S();return s?s.powerFrac*100:NaN}});
  spDef({id:'lvlset',name:'水位設定',tag:'35-02',lo:-200,hi:200,unit:'mm',dec:0,sgn:true,cells:4,acts:{dn:'lvlset-minus',up:'lvlset-plus'},
    sp:function(b){return b.lvl.set},pv:function(){var s=S();return s?s.drumLevelIndicated*100:NaN}});
  spDef({id:'tpset',name:'圧力設定',tag:'53-02',lo:6,hi:8,unit:'MPa',dec:2,cells:3,acts:{dn:'tpset-minus',up:'tpset-plus'},
    sp:function(b){return b.tb.pset},pv:function(){var s=S();return s?s.drumPressureMPa:NaN}});
  // カバーガスの He 割合(前の －/＋。2026-12-11 設定器に): 設定がそのまま割合になるので針と三角は同じ所
  spDef({id:'cghe',name:'He 割合',tag:'63-04',lo:30,hi:90,labels:[30,60,90],unit:'%',dec:0,cells:3,acts:{dn:'cg-he-minus',up:'cg-he-plus'},
    sp:function(b){return b.cg?b.cg.he*100:NaN},pv:function(){var b=B();return b&&b.cg?b.cg.he*100:NaN}});
  // 配管操作の設定器(2026-12-15 原作の部品): 炉ドレン・復水器 水位・脱気器 水位・脱気器 圧力。脱気器 ベント弁は手動だけの弁
  spDef({id:'drset',name:'炉ドレン設定',tag:'23-21',lo:-100,hi:100,unit:'mm',dec:0,sgn:true,cells:4,acts:{dn:'drset-minus',up:'drset-plus'},
    sp:function(b){return b.drain.set==null?50:b.drain.set},pv:function(){var b=B();return b?b.lvlInd*100:NaN}});
  spDef({id:'hwset',name:'復水器 水位設定',tag:'42-04',lo:-200,hi:200,unit:'mm',dec:0,sgn:true,cells:4,acts:{dn:'hwset-minus',up:'hwset-plus'},
    sp:function(b){return b.hw.set||0},pv:function(){var b=B();return b?b.hw.level:NaN}});
  spDef({id:'daset',name:'脱気器 水位設定',tag:'44-08',lo:1.5,hi:2.7,unit:'m',dec:2,cells:3,acts:{dn:'daset-minus',up:'daset-plus'},
    sp:function(b){return b.da.set==null?2.1:b.da.set},pv:function(){var b=B();return b?b.da.level:NaN}});
  spDef({id:'dapset',name:'脱気器 圧力設定',tag:'44-09',lo:0.4,hi:0.9,unit:'MPa',dec:2,cells:3,acts:{dn:'dapset-minus',up:'dapset-plus'},
    sp:function(b){return b.da.pset==null?0.69:b.da.pset},pv:function(){var b=B();return b?b.da.press:NaN}});
  PPSMA.add({id:'davent',name:'脱気器 ベント弁',tag:'44-07',acts:{c:'davent-minus',o:'davent-plus'},get:function(){var b=B();return b?(b.da.vent||0):0}});
  spDef({id:'dumpset',name:'ダンプ圧力設定',tag:'55-14',lo:2,hi:8,unit:'MPa',dec:2,cells:3,acts:{dn:'dumpset-minus',up:'dumpset-plus'},
    sp:function(b){return b.dump.set},pv:function(){var s=S();return s?s.drumPressureMPa:NaN}});
}
var menuBtn=$('#menuBtn'); if(menuBtn)menuBtn.addEventListener('click',function(){location.href='./'});
$('#gearBtn').addEventListener('click',function(){$('#settings').classList.toggle('act')});
$('#setClose').addEventListener('click',function(){$('#settings').classList.remove('act');$('#gearBtn').focus()});
// 設定の外を押すと閉じる。その押した操作は盤に伝えない(閉じるつもりで押した所の操作が動かないように)
(function(){var swallow=false;
  document.addEventListener('pointerdown',function(e){swallow=false;var st=$('#settings');if(!st||!st.classList.contains('act'))return;
    if(st.contains(e.target)||e.target.closest('#gearBtn'))return;st.classList.remove('act');swallow=true;e.preventDefault();e.stopPropagation()},true);
  document.addEventListener('click',function(e){if(swallow){swallow=false;e.preventDefault();e.stopPropagation()}},true);
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&$('#settings').classList.contains('act')){$('#settings').classList.remove('act');$('#gearBtn').focus()}});
})();
/* プラント選択 (B01: 現在の模擬速度・停止状態を維持したまま別プラントへ移動) */
document.querySelectorAll('[data-plant]').forEach(function(b){b.addEventListener('click',function(){var p=b.getAttribute('data-plant');if(p!=='rbmk')location.href=(window.PPSShell?window.PPSShell.plantHref(p+'/',timeScale):(p+'/'));})});

// ---------- view / style ----------
var STYLEMETA={c:{title:'БЩУ-4\u00A0 RBMK-1000',sub:'11-01',main:'主操作盤',diagram:'系統図',aux:'記録・保守'}};
function viewId(v){if(v==='sys')return sysMode==='op'?'view-pipe':'view-diagram';return v==='main'?('main-'+style):(v==='aux'?'aux-'+style:'view-'+v)}
function applyView(){
  $$('.view').forEach(function(v){v.classList.remove('act')});
  var id=viewId(view);
  var el=document.getElementById(id); if(el)el.classList.add('act');
  if(B4)B4.show(view);
  var tabBtns=$$('#tabs [data-view]');
  tabBtns.forEach(function(b){b.classList.toggle('sel',b.dataset.view===view)});
  if(window.PPSShell&&window.PPSShell.syncTabs){
    window.PPSShell.syncTabs(tabBtns.map(function(b){
      var v=b.dataset.view;
      var pid=viewId(v);
      return {btn:b,active:v===view,panelId:pid};
    }));
  }
  syncSysBar();
  syncUrlState();
  render();
  if(el&&B4&&B4.has(view,view))el=el.parentNode;   // 2 つの画面の欄が並ぶタブでは、盤の全部の計器を今の値に
  if(el){
    if(window.PPEdgeMeter)PPEdgeMeter.scan(el);
    if(window.PPNeedle&&PPNeedle.snap)PPNeedle.snap(el);
    if(window.PPDial&&PPDial.snap)PPDial.snap(el);
    if(window.PPSMA&&PPSMA.snap)PPSMA.snap(el);
  }
}
function setView(v){view=B4?B4.tabFor(v):v;applyView()}
function setStyle(s2){
  style=s2; document.body.dataset.style=s2;
  var m=STYLEMETA[s2]; $('#hdrTitle').innerHTML=m.title; $('#hdrSub').textContent=m.sub;
  $('#tabMain').textContent=m.main; if($('#tabDiagram'))$('#tabDiagram').textContent=m.diagram; $('#tabAux').textContent=m.aux;
  applyView();
}
setStyle(style); setView(view); syncRodBtns();
$$('[data-scale]').forEach(function(b){b.classList.toggle('sel',parseFloat(b.dataset.scale)===timeScale)});

// ---------- 保存・読込 (5 枠 + ファイル) / 燃料の減り・故障の設定 ----------
var SAVE_KEY='pps-rbmk-save-';
/* 巻き戻し(原作のバックトラック): 模擬時間 5 分ごとに状態を自動で取り、直近 1 時間(12 点)をメモリに持つ。
   戻ると、その点より後の点は捨てる。号機の初期条件を選び直した時・保存や ファイルから読んだ時は空にする(2026-12-11) */
var BT_EVERY=300,BT_MAX=12,backtrack=[],btAcc=0;
function btRecord(){try{backtrack.push(JSON.parse(JSON.stringify(saveData())));if(backtrack.length>BT_MAX)backtrack.shift()}catch(e){}}
function btClear(){backtrack=[];btAcc=0}
function saveData(){return {v:1,plant:'rbmk',savedAt:Date.now(),sim:sim.serialize(),bop:bop.serialize(),app:{pumps:pumps.slice(),rodAuto:rodAuto,rodGroup:rodGroup,rodSpeed:rodSpeed,msivOpen:msivOpen,savedValve:savedValve,demandMW:demandMW,currentIc:currentIc}}}
function loadData(d){
  if(!d||d.plant!=='rbmk'||!d.sim||!d.bop||(d.v!=null&&d.v!==1)||typeof d.sim!=='object'||typeof d.bop!=='object')throw new Error('bad');
  // 読み込みは全部そろってから入れ替える(途中で失敗したら今の運転はそのまま。2026-12-15)
  var nSim=PowerPlantSim.restoreSimulator(d.sim), nBop=RbmkBOP.restore(nSim,d.bop);
  var a=d.app||{}, nPumps=(Array.isArray(a.pumps)&&a.pumps.length===8?a.pumps:icPumps('rated')).map(function(x){return x?1:0});
  // 型の検査: 主な値が数であること、1 秒進めても数のままであること(写しで確かめる)
  var chk=function(st){return st&&['t','powerFrac','thermalFrac','drumPressureMPa','coolantTempC','fuelTempC','electricMW','rodInsertion'].every(function(k){return typeof st[k]==='number'&&isFinite(st[k])})};
  if(!chk(nSim.getState()))throw new Error('bad');
  var tSim=PowerPlantSim.restoreSimulator(d.sim), tBop=RbmkBOP.restore(tSim,d.bop); tBop.step(1,nPumps); tSim.step(1,1);
  if(!chk(tSim.getState()))throw new Error('bad');
  sim=nSim; bop=nBop; role=bop.role; fuelOn=!bop.fuelFreeze; malfOn=bop.malfunctions!==false;
  pumps=nPumps.slice(); rodAuto=!!a.rodAuto; rodGroup=a.rodGroup||'ALL'; rodSpeed=a.rodSpeed||'med'; msivOpen=a.msivOpen!==false; savedValve=a.savedValve||1; demandMW=a.demandMW||0; currentIc=a.currentIc||'rated';
  if(sim.setRodGroup)sim.setRodGroup(rodGroup);
  if(sim.setRodSpeed)sim.setRodSpeed(rodSpeed);
  mainTrendOn=defaultMainTrend(currentIc); syncMainTrendPick();
  seedHist();almLog=[];acked={};almLat.reset();buzzerOff=false;mpAckedBy={};if(window.RbmkUI)RbmkUI.reset();
  mpSyncToggleLabels();syncSettingBtns();syncUrlState();render();
}
function slotRead(i){try{return JSON.parse(localStorage.getItem(SAVE_KEY+i)||'null')}catch(e){return null}}
function two(n){return String(n).padStart(2,'0')}
function saveSummary(d){
  if(!d||!d.sim)return null;
  var ss=(d.sim.s&&typeof d.sim.s==='object')?d.sim.s:d.sim;
  var t=(typeof ss.t==='number'&&isFinite(ss.t))?ss.t:null;
  var mw=(typeof ss.electricMW==='number'&&isFinite(ss.electricMW))?ss.electricMW:null;
  return {t:t,mw:mw};
}
function renderSaves(){
  var h='';
  for(var i=1;i<=5;i++){
    var d=slotRead(i),dt=d?new Date(d.savedAt):null,sm=saveSummary(d);
    var tTxt=sm?(sm.t!==null?BINDS.time({t:sm.t}):'---'):'';
    var mwTxt=sm?(sm.mw!==null?fmt(sm.mw)+' MWe':'---'):'';
    h+='<tr><td class="num">'+i+'</td><td>'+(d?'<span class="num">'+two(dt.getMonth()+1)+'/'+two(dt.getDate())+' '+two(dt.getHours())+':'+two(dt.getMinutes())+'</span>':'<span style="opacity:.5">空き</span>')+'</td><td class="num">'+tTxt+'</td><td class="num">'+mwTxt+'</td>'
      +'<td><button data-slot-save="'+i+'">保存</button> <button data-slot-load="'+i+'"'+(d?'':' disabled')+'>読込</button> <button data-slot-del="'+i+'"'+(d?'':' disabled')+'>消す</button></td></tr>';
  }
  $('#saveBody').innerHTML=h;
  var g='';
  for(var j=backtrack.length-1;j>=0;j--){var bm=saveSummary(backtrack[j]);
    g+='<tr><td class="num">'+(bm&&bm.t!==null?BINDS.time({t:bm.t}):'---')+'</td><td class="num">'+(bm&&bm.mw!==null?fmt(bm.mw)+' MWe':'---')+'</td><td><button data-bt-load="'+j+'">戻る</button></td></tr>'}
  if(!g)g='<tr><td class="num">---</td><td class="num">---</td><td><button disabled>戻る</button></td></tr>';
  $('#btBody').innerHTML=g;
}
var saveOpener=null;
function saveModalFocusables(){
  return [].slice.call($('#saveModal').querySelectorAll('button:not([disabled]), [href], input:not([disabled]):not([hidden]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'))
    .filter(function(el){return !el.hidden&&el.offsetParent!==null});
}
/* 保存・読込の失敗は、保存・読込の窓の中に 1 行で出す(画面下の帯は撤去済み) */
function saveErr(m){var e=$('#saveMsg');if(!e)return;e.textContent=m;if(m&&window.RbmkSound)RbmkSound.caution()}
function openSave(){
  if(mpGuest)return;   // nogo(押した音と注意ビープは sound.js)
  saveErr('');
  saveOpener=document.activeElement||$('#saveBtn');
  renderSaves();
  $('#saveModal').classList.add('act');
  $('#saveClose').focus();
}
function closeSave(){
  if(!$('#saveModal').classList.contains('act'))return;
  $('#saveModal').classList.remove('act');
  var back=(saveOpener&&saveOpener.isConnected)?saveOpener:$('#saveBtn');
  saveOpener=null;
  if(back&&back.focus)back.focus();
}
$('#saveBtn').addEventListener('click',openSave);
$('#saveClose').addEventListener('click',closeSave);
$('#saveModal').addEventListener('click',function(e){
  var t=e.target;
  if(t===$('#saveModal')){closeSave();return}
  var b=t.closest('[data-slot-save]');if(b){try{localStorage.setItem(SAVE_KEY+b.dataset.slotSave,JSON.stringify(saveData()))}catch(err){saveErr('保存できなかった')}renderSaves();var nb=$('#saveModal [data-slot-save="'+b.dataset.slotSave+'"]');if(nb)nb.focus();return}
  b=t.closest('[data-slot-load]');if(b){try{loadData(slotRead(b.dataset.slotLoad));btClear();closeSave()}catch(err){saveErr('読み込めなかった')}return}
  b=t.closest('[data-bt-load]');if(b){var k=+b.dataset.btLoad;try{loadData(JSON.parse(JSON.stringify(backtrack[k])));backtrack=backtrack.slice(0,k+1);btAcc=0;closeSave()}catch(err){saveErr('読み込めなかった')}return}
  b=t.closest('[data-slot-del]');if(b){try{localStorage.removeItem(SAVE_KEY+b.dataset.slotDel)}catch(err){}renderSaves();var ns=$('#saveModal [data-slot-save="'+b.dataset.slotDel+'"]');if(ns)ns.focus();return}
});
$('#saveExport').addEventListener('click',function(){
  var blob=new Blob([JSON.stringify(saveData())],{type:'application/json'});
  var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='rbmk-'+BINDS.time(sim.getState()).replace(/:/g,'')+'.json';document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);document.body.removeChild(a)},500);
});
$('#saveImport').addEventListener('click',function(){$('#saveFile').click()});
$('#saveFile').addEventListener('change',function(e){
  var f=e.target.files&&e.target.files[0];if(!f)return;
  var rd=new FileReader();rd.onload=function(){try{loadData(JSON.parse(rd.result));btClear();closeSave()}catch(err){saveErr('読み込めなかった')}e.target.value=''};rd.readAsText(f);
});
document.addEventListener('keydown',function(ev){
  var m=$('#saveModal');
  if(!m||!m.classList.contains('act'))return;
  if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();closeSave();return}
  if(ev.key==='Tab'){
    var list=saveModalFocusables();
    if(!list.length)return;
    var first=list[0],last=list[list.length-1];
    if(ev.shiftKey){
      if(document.activeElement===first||!m.contains(document.activeElement)){ev.preventDefault();last.focus()}
    }else{
      if(document.activeElement===last||!m.contains(document.activeElement)){ev.preventDefault();first.focus()}
    }
    return;
  }
  // モーダル表示中は背景へのショートカットを通さない
  if(!m.contains(ev.target)){ev.preventDefault();ev.stopImmediatePropagation()}
},true);
function syncSettingBtns(){
  $$('[data-fuel]').forEach(function(b){b.classList.toggle('on',(b.dataset.fuel==='on')===fuelOn)});
  $$('[data-malf]').forEach(function(b){b.classList.toggle('on',(b.dataset.malf==='on')===malfOn)});
  $$('[data-snd]').forEach(function(b){b.classList.toggle('on',!!window.RbmkSound&&+b.dataset.snd===RbmkSound.level())});
}
$$('[data-fuel]').forEach(function(b){b.addEventListener('click',function(){fuelOn=b.dataset.fuel==='on';if(bop)bop.fuelFreeze=!fuelOn;try{localStorage.setItem('pps-rbmk-fuel',fuelOn?'on':'off')}catch(e){}syncSettingBtns()})});
$$('[data-snd]').forEach(function(b){b.addEventListener('click',function(){if(window.RbmkSound)RbmkSound.setLevel(+b.dataset.snd);syncSettingBtns()})});
$$('[data-malf]').forEach(function(b){b.addEventListener('click',function(){malfOn=b.dataset.malf==='on';if(bop)bop.malfunctions=malfOn;try{localStorage.setItem('pps-rbmk-malf',malfOn?'on':'off')}catch(e){}syncSettingBtns()})});
syncSettingBtns();

// R1-08: RBMK の記録計(主操作盤 21-11・記録保守 66-11・タービン 55-21)にも「データ」表を付ける
if(window.PPSShell&&PPSShell.attachRecData){
  var fmtRecVal=function(v,dec){if(v==null||!isFinite(v))return ''; return v.toFixed(dec!=null?dec:1);};
  var trendHdr=function(id){var cv=$('#'+id);var p=cv&&cv.closest('.panel');return p?p.querySelector('.pttl'):null};
  recMainC=PPSShell.attachRecData({
    canvasId:'trendC', headerEl:trendHdr('trendC'),
    titleJa:'1号機 RBMK 主操作盤 記録計 21-11', titleEn:'UNIT 1 RBMK MAIN RECORDER 21-11', titleRu:'БЛОК 1 РБМК РЕГИСТРАТОР 21-11',
    getCols:function(){return mainTrendSeries().map(function(s){return {labelJa:s.label,labelEn:s.k.toUpperCase(),unit:s.unit||''}})},
    getRows:function(){
      var sers=mainTrendSeries();
      return histLive().map(function(p){
        var r=[p.t];
        sers.forEach(function(s){r.push(fmtRecVal(s.get(p),s.dec!=null?s.dec:1))});
        return r;
      });
    }
  });
  recAuxC=PPSShell.attachRecData({
    canvasId:'trendAuxC', headerEl:trendHdr('trendAuxC'),
    titleJa:'1号機 RBMK 記録・保守 記録計 66-11', titleEn:'UNIT 1 RBMK AUX RECORDER 66-11', titleRu:'БЛОК 1 РБМК РЕГИСТРАТОР 66-11',
    getCols:function(){var sers=(window.RbmkUI&&RbmkUI.trendSeries)?RbmkUI.trendSeries():[];return sers.map(function(s){return {labelJa:s.label||s.k||'',labelEn:(s.label||s.k||'').toUpperCase(),unit:s.unit||''}})},
    getRows:function(){
      var sers=(window.RbmkUI&&RbmkUI.trendSeries)?RbmkUI.trendSeries():[];
      return histLive().map(function(p){
        var r=[p.t];
        sers.forEach(function(s){r.push(fmtRecVal(s.get(p),s.dec!=null?s.dec:1))});
        return r;
      });
    }
  });
  recTurbC=PPSShell.attachRecData({
    canvasId:'trendTurbC', headerEl:trendHdr('trendTurbC'),
    titleJa:'1号機 RBMK タービン・復水器 記録計 55-21', titleEn:'UNIT 1 RBMK TURBINE RECORDER 55-21', titleRu:'БЛОК 1 РБМК РЕГИСТРАТОР 55-21',
    cols:[
      {labelJa:'回転数',labelEn:'RPM',unit:'rpm'},
      {labelJa:'復水器真空',labelEn:'VACUUM',unit:'kPa'},
      {labelJa:'軸振動',labelEn:'VIB',unit:'mm/s'},
      {labelJa:'電気出力',labelEn:'OUTPUT',unit:'MW'}
    ],
    getRows:function(){
      return histLive().map(function(p){return [p.t,fmtRecVal(p.rpm||0,0),fmtRecVal(p.vac||0,1),fmtRecVal(p.vib||0,1),fmtRecVal(p.mw||0,0)]});
    }
  });
}

// ---------- main loop ----------
/* 計装空気が切れて閉まった主蒸気隔離弁 (rbmk-bop.js の _airStep) を、画面の側の開閉に写す */
function msFull(){return bop&&bop.msivP!=null?bop.msivP>=1:msivOpen}   // 主蒸気隔離弁が開き切っている
function tvBump(d){if(msFull())sim.setTurbineValve(clamp(sim.turbineValve+d,0,1));else{savedValve=clamp(savedValve+d,0,1);if(bop)bop.msivTv=savedValve}}
function airMsiv(){if(bop.msivAir==null)return;if(msivOpen){msivOpen=false;savedValve=bop.msivAir}bop.msivAir=null}
if(params.simsec){var remain=+params.simsec;while(remain>0){var chunk=Math.min(remain,5);bop.step(chunk,pumps);airMsiv();if(sim.autoReq){sim.autoReq=false;rodAuto=true}if(rodAuto)bop.rodAuto(chunk);sim.step(chunk/Math.max(timeScale,1),Math.max(timeScale,1));var st0=sim.getState();hist.push(RbmkUI.histPoint(st0,bop.getState()));remain-=chunk}}
if(params.pump){params.pump.split(',').forEach(function(p){var kv=p.split(':');pumps[+kv[0]]=+kv[1]});syncPumps()}
if(params.rod){sim.commandRods(parseFloat(params.rod));sim.step(2,timeScale)}
var lastTs=performance.now(),histAcc=0,tvHold=0;
function advance(dt){
  if(tvHold&&timeScale>0&&!mpGuest){var dv=tvHold*dt*timeScale/30;   // タービン弁を押している間(主蒸気弁が閉まっている間は、開ける時の開度を動かす)
    tvBump(dv)}
  if(timeScale>0){
    if(bop&&!mpGuest){bop.step(dt*timeScale,pumps);airMsiv();if(bop.lastReject){flash(bop.lastReject);bop.lastReject=''}if(sim.autoReq){sim.autoReq=false;rodAuto=true}if(rodAuto)bop.rodAuto(dt*timeScale)}
    sim.step(dt,timeScale);
    if(window.TroubleUI)TroubleUI._tick(sim,dt*timeScale);
    if(!mpGuest){btAcc+=dt*timeScale;if(btAcc>=BT_EVERY){btAcc=0;btRecord()}}
    if(histPast)seedPast();
    histAcc+=dt*timeScale;
    if(histAcc>2){histAcc=0;var st=sim.getState();hist.push(RbmkUI.histPoint(st,curBs()));if(hist.length>600)hist.shift()}
  }
}
function loop(ts){
  var now=performance.now(),dt=Math.min(0.12,(now-lastTs)/1000); lastTs=now;
  for(var k=Math.max(1,Math.ceil(timeScale/20)),i=0;i<k;i++)advance(dt/k);   // ×100 は 1 こまを 5 つに分け、計算の刻みを ×20 と同じにする
  if(PPPut.due(now))render();
  requestAnimationFrame(loop);
}
// ほかのタブ・アプリを見ている間は画面の描き直しが止まるので、時計で模擬を進め続ける(警報の音なども鳴り続ける)。
// 裏では時計が 1 秒(長く裏にあると 1 分)ごとにしか来ないことがあるので、間の時間を 0.12 秒ずつに分けて進める
setInterval(function(){
  if(!document.hidden)return;
  var now=performance.now(),left=Math.min(70,(now-lastTs)/1000); lastTs=now;
  while(left>1e-6){var d=Math.min(0.12,left);advance(d);left-=d}
  render();
},250);
$$('.demBtn').forEach(function(b){b.classList.toggle('on',+b.textContent===demandMW)});   // 開いた時の送電指令 (冷態・高温待機は 0 でどれも点かない)
render();
requestAnimationFrame(loop);

// ---------- multiplayer hooks (PPSHooks) ----------
var mpAckedBy={}, mpGuest=false, mpFakeSim=null;
function mpSyncToggleLabels(){

  $$('.feedAutoBtn').forEach(function(b){b.classList.toggle('on',sim.feedAuto)}); $$('.feedManBtn').forEach(function(b){b.classList.toggle('on',!sim.feedAuto)});
  $$('.demBtn').forEach(function(b){b.classList.toggle('on',+b.textContent===demandMW)});
  var ra=$('#rodAutoBtnC'),rm=$('#rodManBtnC'); if(ra){ra.classList.toggle('on',rodAuto);rm.classList.toggle('on',!rodAuto)}
  var fa=$('#feedAutoBtnC'),fm=$('#feedManBtnC'); if(fa){fa.classList.toggle('on',sim.feedAuto);fm.classList.toggle('on',!sim.feedAuto)}
  syncRodBtns();
  $$('[data-scale]').forEach(function(b){b.classList.toggle('sel',parseFloat(b.dataset.scale)===timeScale)});
}
function mpFake(){
  if(mpFakeSim)return mpFakeSim;
  var tmp=PowerPlantSim.createSimulator('rbmk1000','rated');
  mpFakeSim={_state:tmp.getState(),events:[],feedAuto:true,feedValve:1,azActive:false,turbineTripped:false,
    getState:function(){return this._state},step:function(){return this._state},
    commandRods:function(){},moveRods:function(){},stepRods:function(){},holdRods:function(){},setRodGroup:function(){},setRodSpeed:function(){},
    setPumpsRunning:function(){},setTurbineValve:function(){},setGridDemandMW:function(){},setFeedAuto:function(){},az5:function(){},resetAZ:function(){},tripTurbine:function(){},resetTurbine:function(){},_event:function(){}};
  return mpFakeSim;
}
window.PPSHooks={
  getSnapshot:function(){return {state:sim.getState(),ui:{un:almLat.pack(),pumps:pumps.slice(),rodAuto:rodAuto,rodGroup:rodGroup,rodSpeed:rodSpeed,msivOpen:msivOpen,coverOpen:coverOpen,demandMW:demandMW,timeScale:timeScale,drv:!mpGuest&&window.PPDrive?PPDrive.pack():'',feedAuto:!!sim.feedAuto,feedValve:sim.feedValve,azActive:!!sim.azActive,turbineTripped:!!sim.turbineTripped},bop:bop?bop.getState():null,events:(sim.events||[]).slice(-12),almLog:almLog.slice(-14),acked:Object.assign({},acked),ackedBy:JSON.parse(JSON.stringify(mpAckedBy))}},
  applySnapshot:function(snap){
    if(!snap||!snap.state)return;
    var ui=snap.ui||{};
    pumps=(ui.pumps||pumps).slice(); rodAuto=!!ui.rodAuto; rodGroup=ui.rodGroup||'ALL'; rodSpeed=ui.rodSpeed||'med'; msivOpen=ui.msivOpen!==false; coverOpen=!!ui.coverOpen;
    demandMW=ui.demandMW==null?1000:ui.demandMW; if(typeof ui.timeScale==='number')timeScale=ui.timeScale;
    almLog=(snap.almLog||[]).slice(); acked=Object.assign({},snap.acked||{});if(mpGuest&&snap.ui&&snap.ui.un){PPPut.remoteUn(true);almLat.load(snap.ui.un)} mpAckedBy=JSON.parse(JSON.stringify(snap.ackedBy||{}));
    if(mpGuest){if(window.PPDrive&&ui.drv)PPDrive.remote(ui.drv,snap.state.t||0);guestBs=snap.bop||null;var f=mpFake(); f._state=snap.state; f.events=(snap.events||[]).slice(); f.feedAuto=!!ui.feedAuto; f.feedValve=(typeof ui.feedValve==='number')?ui.feedValve:1; f.azActive=!!ui.azActive; f.turbineTripped=!!ui.turbineTripped;}
    mpSyncToggleLabels(); render();
  },
  execCommand:function(cmd,meta){
    if(!cmd)return null; var name=(meta&&meta.name)||'ゲスト'; var desc=null;
    window.__PPS_SUPPRESS_LOG=true;
    try{
      // ゲストの操作も、ホストの盤で押せない状態(nogo)なら通さない(2026-12-15。押した時と同じ関門)
      if(cmd.kind==='act'&&cmd.act!=='ack'&&cmd.act!=='ack-all'){var nb=[].slice.call(document.querySelectorAll('[data-act]')).filter(function(b){return b.dataset.act===cmd.act});
        if(nb.length&&nb.every(function(b){return b.classList.contains('nogo')||b.disabled})){window.__PPS_SUPPRESS_LOG=false;return null}}
      if(cmd.kind==='pump'){var pb2=[].slice.call(document.querySelectorAll('[data-pump]')).filter(function(b){return +b.dataset.pump===cmd.idx&&b.dataset.pumact===(cmd.on?'on':'off')});
        if(pb2.length&&pb2.every(function(b){return b.classList.contains('nogo')})){window.__PPS_SUPPRESS_LOG=false;return null}}
      if(cmd.kind==='act'){
        if(cmd.act==='ack'||cmd.act==='ack-all'){almAll().forEach(function(a){acked[a.id]=1;mpAckedBy[a.id]={name:name,t:sim.getState().t}});desc='ackall';}
        else{doAct(cmd.act,document.createElement('button'));desc='act';}
      }else if(cmd.kind==='pump'){pumps[cmd.idx]=cmd.on?1:0;syncPumps();desc='pump';}
      else if(cmd.kind==='scale'){timeScale=cmd.value;desc='scale';}
      else if(cmd.kind==='ic'){btClear();currentIc=cmd.ic;sim=PowerPlantSim.createSimulator('rbmk1000',cmd.ic);pumps=icPumps(cmd.ic);demandMW=icDemand(cmd.ic);syncPumps();sim.setGridDemandMW(demandMW);if(sim.setRodGroup)sim.setRodGroup(rodGroup);if(sim.setRodSpeed)sim.setRodSpeed(rodSpeed);newBop();mainTrendOn=defaultMainTrend(currentIc);syncMainTrendPick();seedHist();almLog=[];acked={};almLat.reset();mpAckedBy={};desc='ic';}
      else if(cmd.kind==='slider'){sim.commandRods(1-(+cmd.value)/100);rodAuto=false;desc='slider';}
      else if(cmd.kind==='ack'){acked[cmd.id]=1;mpAckedBy[cmd.id]={name:name,t:sim.getState().t};desc='ack';}
      else if(cmd.kind==='ackall'){almAll().forEach(function(a){acked[a.id]=1;mpAckedBy[a.id]={name:name,t:sim.getState().t}});desc='ackall';}
      mpSyncToggleLabels(); render();
    }catch(e){}
    window.__PPS_SUPPRESS_LOG=false;
    return desc;
  },
  noteAck:function(id,name){acked[id]=1;mpAckedBy[id]={name:name,t:sim.getState().t};render();},
  noteAckAll:function(name){almAll().forEach(function(a){acked[a.id]=1;mpAckedBy[a.id]={name:name,t:sim.getState().t}});render();},
  setGuestMode:function(on){
    mpGuest=!!on; PPPut.remoteUn(false); if(window.PPDrive)PPDrive.remote(null);
    setNogo($('#saveBtn'),mpGuest);   // ゲストは保存・読込できない: 押せば音と注意ビープだけ(nogo)
    if(on){sim=mpFake();}
    else{btClear();sim=PowerPlantSim.createSimulator('rbmk1000',currentIc);pumps=icPumps(currentIc);demandMW=icDemand(currentIc);syncPumps();sim.setGridDemandMW(demandMW);if(sim.setRodGroup)sim.setRodGroup(rodGroup);if(sim.setRodSpeed)sim.setRodSpeed(rodSpeed);newBop();guestBs=null;mainTrendOn=defaultMainTrend(currentIc);syncMainTrendPick();seedHist();almLog=[];acked={};almLat.reset();mpAckedBy={};render();}
  },
  isGuest:function(){return mpGuest},
  // ルームのホストが替わった時・ホストが画面を開き直した時に、運転の続きから始める(js/multiplayer.js。ゲストは盤の値だけを持つので、ホストがこれを部屋に書いておく)
  saveState:function(){return saveData()}, loadState:function(d){loadData(d);btClear()}, needsSave:true
};
})();

