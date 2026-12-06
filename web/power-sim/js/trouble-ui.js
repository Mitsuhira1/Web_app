/* ===== トラブル対応システム (core/trouble.js の統合) ===== */
(function(){
'use strict';
if(!window.TroubleSys)return;
var $=function(s,r){return (r||document).querySelector(s)};
var $$=function(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s))};
var mgr=null, curSim=null, showDebrief=false;
function fmtT(t){t=Math.max(0,Math.round(t));var h=Math.floor(t/3600),m=Math.floor(t%3600/60),s=t%60;return (h<10?'0':'')+h+':'+(m<10?'0':'')+m+':'+(s<10?'0':'')+s}
function ensureMgr(sim){
  if(!mgr){mgr=TroubleSys.createManager(sim,{mode:'off',difficulty:2,seed:20251205});}
  if(curSim!==sim){curSim=sim;mgr.setSim(sim);}
}
// 注入ボタン一覧を構築
var LV={small:'小',medium:'中',large:'大'};
var list=$('#trInjectList');
if(list){
  list.innerHTML=TroubleSys.TROUBLES.map(function(t){
    return '<div class="brow" style="align-items:center"><button data-tinject="'+t.id+'" style="flex:none;width:92px">'+t.id+' 注入</button><span class="lab" style="flex:1">【'+LV[t.level]+'】'+t.name+' — '+t.summary+'</span></div>';
  }).join('');
}
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-tinject]');
  if(b&&curSim){ensureMgr(curSim);mgr.setMode(mgr.mode==='off'?'manual':mgr.mode);mgr.injectNow(b.dataset.tinject,{immediate:$('#trImmediate').checked});refresh();return}
  var m=e.target.closest('[data-tmode]');
  if(m&&curSim){ensureMgr(curSim);mgr.setMode(m.dataset.tmode);$$('#trModeRow [data-tmode]').forEach(function(x){x.classList.toggle('sel',x===m)});refresh();return}
  var d=e.target.closest('[data-tdiff]');
  if(d&&curSim){ensureMgr(curSim);mgr.difficulty=+d.dataset.tdiff;$$('#trModeRow [data-tdiff]').forEach(function(x){x.classList.toggle('sel',x===d)});return}
  var c=e.target.closest('[data-tclear]');
  if(c&&mgr){var inst=mgr.instances[+c.dataset.tclear];if(inst&&inst.status==='active')mgr.clearInstance(inst,'教官解除');refresh();return}
});
var scBtn=$('#trScenarioBtn');
if(scBtn)scBtn.addEventListener('click',function(){
  if(!curSim)return; ensureMgr(curSim);
  var now=curSim.getState().t;
  mgr.schedule([{at:now+600,id:'M1'},{at:now+1500,id:'S2'}]);
  $$('#trModeRow [data-tmode]').forEach(function(x){x.classList.toggle('sel',x.dataset.tmode==='scenario')});
  refresh();
});
var caBtn=$('#trClearAll');
if(caBtn)caBtn.addEventListener('click',function(){if(mgr){mgr.clearAll();refresh()}});
var dbBtn=$('#trDebriefBtn');
if(dbBtn)dbBtn.addEventListener('click',function(){showDebrief=!showDebrief;refresh()});
function refresh(){
  if(!mgr)return;
  var rep=mgr.getReport();
  var act=$('#trActiveList');
  if(act){
    var rows=[];
    rep.instances.forEach(function(it,idx){
      if(it.status!=='active')return;
      rows.push(it.id+' '+it.name+' ['+(it.phase==='precursor'?'前兆':'本フェーズ')+'] <button data-tclear="'+idx+'">解除</button>');
    });
    act.innerHTML=rows.length?rows.join('<br>'):'なし';
  }
  var vib=$('#trVib'); if(vib)vib.textContent=rep.aux.pumpVibrationMmS.toFixed(1);
  var log=$('#trLog');
  if(log){
    var lines=rep.log.map(function(l){return fmtT(l.t)+'  '+l.msg});
    if(showDebrief){
      lines.push('','===== 評価 (答え合わせ) =====');
      if(!rep.instances.length)lines.push('トラブルはまだ発生していません');
      rep.instances.forEach(function(it){
        lines.push('【'+it.id+' '+it.name+'】 状態: '+it.status
          +' / 検知: '+(it.detectSec!=null?it.detectSec+'s':'—')
          +' / 緩和: '+(it.mitigateSec!=null?it.mitigateSec+'s':'未')
          +(it.escalated?' / 放置により進展':'')
          +(it.unnecessaryTrip?' / 過剰反応 (小トラブルでのAZ)':''));
        lines.push('  前兆・検知: '+it.detection);
        lines.push('  答え合わせ: '+it.debrief);
        it.actions.forEach(function(a){lines.push('  操作 '+fmtT(a.t)+'  '+a.detail)});
      });
    }
    log.textContent=lines.join('\n');
  }
}
setInterval(refresh,700);
window.TroubleUI={
  _tick:function(sim,dtSim){
    ensureMgr(sim);
    mgr.tick(dtSim);
  }
};
})();
