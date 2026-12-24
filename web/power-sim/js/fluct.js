/* 計器が読む値の揺らぎ(全号機共通)。2026-12-07 ユーザーの指示「流量とかは理想条件じゃなくて、多少の揺らぎ(現実的な範囲で)を再現して、計器もそれに合わせて動かして」
 * - 本物の流量・圧力・水位・温度は、乱流・ポンプの脈動・沸騰・燃焼のむら・系統の周波数の揺れなどで、いつも少し揺れている。
 *   計算の中身(物理・制御)には手を入れず、各号機の getState() が返す「計器が読む値」にだけ揺らぎを足す
 *   (丸い計器・横長の指示計・7 セグはみな同じ値を読むので、そろって動く。針の動きは needle.js・dial.js の慣性で自然になる)。
 * - 揺らぎ = 速い成分(乱流など。τ 1〜4 秒)+ ゆっくりした成分(τ 10〜30 秒)。どちらも オルンシュタイン=ウーレンベック過程
 *   (前の値に引きずられながら少しずつ変わる。白い雑音のようにチラチラしない)。模擬時間で進む: 一時停止中は止まり、×20 では 20 倍の速さ。
 * - 大きさ(1σ)は実機の計器で見える程度: 流量 0.3〜0.8 %、圧力 0.005〜0.01 MPa、水位 約 3 mm(定格出力で。1 分の振れ幅 10〜15 mm)、温度 0.1〜1 ℃、出力 0.2〜0.3 %。
 *   水位は発信器(差圧計)のダンピングで速い揺れがならされるので、速い成分を小さく・ゆっくりにしている(2026-12-07「水位の揺らぎが大きいように見える」→ 1σ 8 mm から 3 mm に)。
 *   相対(r: 値に比例。止まっている物は揺れない)か絶対(a)。水位は沸騰していない時は小さく(act の値で 0.2〜1 倍)。
 * - 指令・弁の開度・制御棒の位置など、計器ではない値には足さない。読み込みは各エンジンの直後(createSimulator などを包む)。 */
(function(){
"use strict";
// [値の名前(同じ揺らぎを足す物は | で並べる), r/a, 速い σ, 速い τ, ゆっくり σ, ゆっくり τ, (a の時)沸騰・運転の度合いの値の名前]
var SPEC={
  rbmk:[["powerFrac|thermalFrac|thermalMW","r",.003,.4,.003,20],["electricMW","r",.0015,1,.002,15],["flowFrac","r",.004,.6,.003,12],
        ["feedFlowFrac","r",.006,.8,.004,10],["drumPressureMPa","a",.004,1.5,.008,20],["drumLevelIndicated","a",.015,1.5,.025,10,"powerFrac"],
        ["coolantTempC","a",.12,3,.2,25],["fuelTempC","a",.8,4,1.5,25]],
  bop:[["cpFlow","r",.006,.8,.004,12],["mkFlow","r",.01,.8,.006,12],["da.level","a",.004,1.2,.006,15],["da.press","a",.002,1.5,.003,20],
       ["hw.level","a",.004,1,.006,15],["cond.vac","a",.03,2,.05,25],["tb.rpm","r",.00033,3,.00057,30],["tb.vib","r",.04,.8,.05,15],["mcpVib","r",.04,.8,.05,15],
       ["tb.bearingT","a",.1,4,.2,30],["gridHz","r",.00021,3,.00036,30]],
  pwr:[["powerFrac|thermalFrac|thermalMW","r",.003,.4,.003,20],["electricMW","r",.0015,1,.002,15],["flowFrac","r",.004,.6,.003,12],
       ["primaryPressureMPa|drumPressureMPa","a",.006,1.5,.01,20],["pressurizerLevelFrac","a",.002,1.5,.003,15],
       ["sgPressureMPa","a",.005,1.5,.008,20],["sgLevelFrac","a",.002,1.5,.003,10,"powerFrac"],["steamFlowFrac","r",.004,.6,.003,12],
       ["feedFlowFrac","r",.006,.8,.004,10],["tHotC","a",.15,3,.2,25],["tColdC","a",.1,3,.15,25],["tAvgC|coolantTempC","a",.08,3,.15,25],["fuelTempC","a",.8,4,1.5,25]],
  pwrBop:[["gridHz","r",.00039,3,.00067,30],["tb.rpm|tb.genHz","r",.00039,3,.00067,30]],
  bwr:[["powerFrac|thermalFrac|thermalMW","r",.004,.4,.003,20],["electricMW","r",.0015,1,.002,15],["flowFrac|coreFlowKgS","r",.005,.6,.003,12],
       ["pressureMPa|drumPressureMPa","a",.005,1.5,.01,20],["waterLevelM|drumLevelIndicated","a",.0015,1.5,.0025,10,"powerFrac"],
       ["feedFlowKgS|feedFlowFrac","r",.006,.8,.004,10],["steamFlowKgS","r",.004,.6,.003,12],["coolantTempC","a",.1,3,.15,25],["fuelTempC","a",.8,4,1.5,25]],
  bwrBop:[["gridHz","r",.00039,3,.00067,30],["tb.rpm|tb.genHz","r",.00039,3,.00067,30]],
  steam:[["fuelFlowKgS","r",.01,1,.008,15],["airFlowKgS","r",.008,.8,.005,15],["excessO2Pct","a",.05,2,.08,20],["flueTempC","a",.5,4,.8,25],
         ["drumPressureMPa","a",.008,1.5,.012,20],["drumLevelIndicatedMm","a",1.5,1.5,2.5,10,"evaporationKgS"],["mainSteamPressureMPa","a",.008,1.5,.012,20],
         ["mainSteamTempC","a",.6,4,1,25],["reheatSteamTempC","a",.6,4,1,25],["steamFlowKgS","r",.004,.6,.003,12],["feedFlowKgS","r",.006,.8,.004,10],
         ["grossMW|netMW","r",.0015,1,.002,15],["speedRpm","r",.00033,3,.00057,30],["condPressureKPa","a",.015,2,.025,25]],
  steamBop:[["gridHz","r",.00033,3,.00057,30],["tb.rpm|tb.genHz","r",.00033,3,.00057,30]],
  gtcc:[["speedRpm","r",.00033,3,.00057,30],["airFlowKgS","r",.004,.6,.003,15],["fuelFlowKgS","r",.005,.8,.004,15],["compressorExitKPa","a",2,1,3,20],
        ["titC","a",1.5,2,2.5,20],["exhaustTempC","a",.8,3,1.2,20],["gtPowerMW","r",.003,1,.002,15],["hpSteamFlowKgS","r",.005,.8,.004,12],
        ["hpSteamPressureMPa","a",.008,1.5,.012,20],["hpSteamTempC","a",.6,4,1,25],["stPowerMW","r",.002,1.5,.002,15],
        ["grossMW|netMW|electricMW","r",.0015,1,.002,15],["condPressureKPa","a",.015,2,.025,25]],
  hydro:[["flowM3s","r",.004,.6,.003,12],["netHeadM","a",.15,.8,.25,15],["speedRpm","r",.0018,3,.0031,30],["grossMW|netMW","r",.004,.8,.003,15],
         ["upperLevelFrac","a",.0002,3,.0003,30],["lowerLevelFrac","a",.0002,3,.0003,30]],
  hydroBop:[["grid.gridHz","r",.00039,3,.00067,30]]
};
function gauss(){var u=1-Math.random(),v=Math.random();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}
function ou(x,s,tau,dt){var a=Math.exp(-dt/tau);return x*a+s*Math.sqrt(1-a*a)*gauss()}
function getP(o,p){p=p.split(".");for(var i=0;i<p.length;i++){if(o==null)return undefined;o=o[p[i]]}return o}
// 入れ子の値を書く時は、途中の物を写してから書く(計算の中の物を書き換えない)
function setP(o,p,v){p=p.split(".");for(var i=0;i<p.length-1;i++){var c=o[p[i]];if(!c||typeof c!=="object")return;o[p[i]]=Array.isArray(c)?c.slice():Object.assign({},c);o=o[p[i]]}o[p[p.length-1]]=v}
// 2026-12-07 ユーザーの指示「7 セグや水位計の揺らぎが激しすぎる。5 秒とかもっと長いスパンでちょっとだけ変えて」:
// 速い成分も 5 秒より速くは変えず(τ ≥ 5 秒)、大きさは 0.35 倍。ゆっくりした成分は τ ≥ 30 秒・0.5 倍。水位はさらに半分
SPEC=Object.keys(SPEC).reduce(function(o,k){o[k]=SPEC[k].map(function(d){d=d.slice();var lv=/[Ll]evel/.test(d[0])?0.5:1;
  d[2]*=0.35*lv;d[3]=Math.max(5,d[3]*2);d[4]*=0.5*lv;d[5]=Math.max(30,d[5]);return d});return o},{});
function Fl(spec){this.spec=spec;this.x=spec.map(function(){return [0,0]});this.t=null}
Fl.prototype.apply=function(s){
  if(!s||typeof s!=="object"||typeof s.t!=="number")return s;
  var dt=this.t==null?0:s.t-this.t;
  if(dt<0||dt>600){this.x.forEach(function(x){x[0]=x[1]=0});dt=0}   // 初期化・読み込み
  if(dt>0){var spec=this.spec;this.x.forEach(function(x,i){var d=spec[i];x[0]=ou(x[0],1,d[3],dt);x[1]=ou(x[1],1,d[5],dt)})}
  this.t=s.t;
  var o=Object.assign({},s),self=this;
  this.spec.forEach(function(d,i){
    var n=self.x[i][0]*d[2]+self.x[i][1]*d[4];
    if(d[1]==="a"&&d[6]){var a=getP(s,d[6]);if(typeof a==="number"){var ref=d[6]==="evaporationKgS"?530:1;n*=0.2+0.8*Math.max(0,Math.min(1,Math.abs(a)/ref))}}
    // 系統並列前は系統慣性による拘束が無くガバナ単独制御のため揺らぎをやや大きめにする (FSNL 相当)
    if(d[0]==="speedRpm"&&d[1]==="r"&&s.synchronized===false&&(s.speedRpm>2500||(s.netHeadM!=null&&s.speedRpm>300)))n*=1.6;
    if((d[0]==="tb.rpm"||d[0]==="tb.rpm|tb.genHz")&&d[1]==="r"&&s.tb&&!s.tb.brk&&s.tb.rpm>1400)n*=1.6;
    d[0].split("|").forEach(function(k){var v=getP(s,k);if(typeof v!=="number"||!isFinite(v))return;setP(o,k,d[1]==="r"?v*(1+n):v+n)});
  });
  // 系統並列中の同期発電機は系統周波数と回転数を厳密に同期させる (N = 120f/P)
  if(o.core&&o.core.synchronized&&typeof o.core.speedRpm==="number"&&o.tb){
    var rHz=o.core.speedRpm/60;
    o.tb=Object.assign({},o.tb,{rpm:o.core.speedRpm,genHz:rHz});
    if(typeof o.gridHz==="number")o.gridHz=rHz;
  }else if(o.tb&&o.tb.brk&&typeof o.gridHz==="number"){
    var pr=o.gridHz>55?30:60;
    o.tb=Object.assign({},o.tb,{rpm:o.gridHz*pr,genHz:o.gridHz});
  }
  return o;
};
function patch(obj,kind){
  if(!obj||typeof obj.getState!=="function"||obj._ppfl)return obj;
  var g=obj.getState, f=new Fl(SPEC[kind]); obj._ppfl=f;
  // BOP は自分の時刻を持たないので、炉の時刻で進める
  obj.getState=function(){var s=g.apply(this,arguments);if(kind==="bop"){var t=this.sim&&this.sim.t;if(typeof t!=="number")return s;var w=Object.assign({},s,{t:t});var r=f.apply(w);delete r.t;if("t" in s)r.t=s.t;return r}return f.apply(s)};
  return obj;
}
function wrap(apiName,kind){
  var api=window[apiName]; if(!api||api._ppfl)return; api._ppfl=1;
  Object.keys(api).forEach(function(k){
    if(typeof api[k]!=="function"||!/^(create|restore)/.test(k))return;
    var fn=api[k]; api[k]=function(){return patch(fn.apply(this,arguments),kind)};
  });
}
function wrapProto(apiName,ctorName,kind){
  var api=window[apiName], Ctor=api&&api[ctorName];
  if(!Ctor||!Ctor.prototype||typeof Ctor.prototype.getState!=="function"||Ctor.prototype._ppflProto)return;
  Ctor.prototype._ppflProto=1;
  var g=Ctor.prototype.getState;
  Ctor.prototype.getState=function(){
    var s=g.apply(this,arguments);
    if(!this._ppfl)this._ppfl=new Fl(SPEC[kind]);
    return this._ppfl.apply(s);
  };
}
wrap("PowerPlantSim","rbmk"); wrap("RbmkBOP","bop"); wrap("PowerPlantSimPWR","pwr"); wrap("PowerPlantSimBWR","bwr");
wrap("PowerPlantSimSteam","steam"); wrap("PowerPlantSimGTCC","gtcc"); wrap("PowerPlantSimHydro","hydro");
wrapProto("PwrBOP","PwrBOP","pwrBop"); wrapProto("BwrBOP","BwrBOP","bwrBop");
wrapProto("SteamBOP","SteamBOP","steamBop"); wrapProto("HydroBOP","HydroBOP","hydroBop");
window.PPFluct={SPEC:SPEC,past:function(kind){var f=new Fl(SPEC[kind]);return function(s,t){return f.apply(Object.assign({},s,{t:t}))}},   // 記録紙に始める前の線を入れる時
  wrap:wrap,wrapProto:wrapProto,patch:patch};
})();
