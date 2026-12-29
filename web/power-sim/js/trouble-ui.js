/* ===== トラブル対応システム ドライバ (初期ゲームモード選択からのURL起動専用・盤面UIなし) ===== */
(function(){
'use strict';
if(!window.TroubleSys)return;

function readParams(){
  var p={};
  try{
    var qs=new URLSearchParams(location.search);
    qs.forEach(function(v,k){p[k]=v;});
    var h=location.hash.slice(1);
    h.split('&').forEach(function(pair){
      var kv=pair.split('=');
      if(kv[0]&&p[kv[0]]==null)p[kv[0]]=kv[1];
    });
  }catch(e){}
  return p;
}

var params=readParams();
var rawMode=(params.trouble||'off').toLowerCase();
var initMode=(rawMode==='random'||(rawMode==='scenario'&&!params.scen))?rawMode:'off'; // メニューでシナリオを選んだ時は js/scenwin.js が進める
var rawDiff=parseInt(params.tdiff,10);
var initDiff=(rawDiff>=1&&rawDiff<=4)?rawDiff:(window.PPSDiff?PPSDiff.level:2); // 1〜4(js/difficulty.js)
var rawSeed=parseInt(params.tseed,10);
var initSeed=isFinite(rawSeed)?rawSeed:((Date.now()&0xfffffff)||20251205);

var mgr=null, curSim=null;

function setupScenario(m,sim){
  m.scheduled=[];
  var now=sim.getState().t;
  m.schedule([{at:now+600,id:'M1'},{at:now+1500,id:'S2'}]);
}

function ensureMgr(sim){
  if(!mgr){
    mgr=TroubleSys.createManager(sim,{
      mode:initMode,
      difficulty:initDiff,
      seed:initSeed
    });
    curSim=sim;
    // 設定のウィンドウで難易度を変えたら、次の故障から従う
    if(window.PPSDiff)PPSDiff.onChange(function(lv){if(mgr)mgr.difficulty=lv;});
    if(initMode==='scenario')setupScenario(mgr,sim);
    return;
  }
  if(curSim!==sim){
    curSim=sim;
    mgr.setSim(sim);
    if(initMode==='random'){
      mgr.setMode('random',initDiff);
    }else if(initMode==='scenario'){
      setupScenario(mgr,sim);
    }else{
      mgr.setMode('off',initDiff);
    }
  }
}

window.TroubleUI={
  _tick:function(sim,dtSim){
    ensureMgr(sim);
    if(mgr&&mgr.mode!=='off')mgr.tick(dtSim);
  },
  getMode:function(){return mgr?mgr.mode:initMode;},
  getDifficulty:function(){return mgr?mgr.difficulty:initDiff;},
  getReport:function(){return mgr?mgr.getReport():null;}
};
})();
