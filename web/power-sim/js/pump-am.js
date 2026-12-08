/* 回る機器(ポンプ・送風機・ターニングなど)の「運転」の窓をやめ、押ボタンと電動機の電流計で状態を示す(全号機。2026-12-08 ユーザーが B案に決めた)。
 * 実際の発電所の盤(日本の中央操作盤)は照光式の押ボタンが状態も示す: 運転中は「起動」、停止中は「停止」が光り、遷移中はその押ボタンが点滅する。
 * 空いた所には各機器の電流計を置く(実際の盤でもポンプの操作器のそばに電動機の電流計がある)。
 * - 各号機のコードは今までどおり .stat(運転の窓)を点け消しする。ここではその窓を隠し(data-am)、点き方を写す:
 *     消灯 = 止まっている → 0 A / 点滅で起動が光っている = 回り上がり中 → 始動電流(定格の数倍)で針は止めピンまで振れる /
 *     点滅で停止が光っている = 遮断器を切って惰性で回っている → 0 A / 点灯 = 運転 → 定格の電流(少し揺れる)。
 *   各号機が data-amv(0〜100、目盛りの %)を付けた窓は、その値を使う(例: 1号機の主循環ポンプは出口弁を開けるまで締切運転で電流が低い)。
 * - 針は needle.js(慣性のある 2 次の動き)が動かす。揺らぎは模擬が進んでいる間だけ(盤の数字が書き換わっている間)。 */
(function(){
"use strict";
var ITEMS=[], alive=0;
function isStart(b){var t=(b.dataset.lens||"")+" "+(b.textContent||"");return /gn|起動|入|START|ON|ПУСК|ВКЛ/i.test(t)}
function find(){
  document.querySelectorAll(".stat:not([data-am])").forEach(function(st){
    var row=st.parentElement; if(!row)return;
    var bs=[].filter.call(row.querySelectorAll("button"),function(b){return !b.closest(".pps-am")});
    if(bs.length<2||!isStart(bs[0])){st.dataset.am="0";return}
    st.dataset.am="1";
    var nd=null;
    if(!row.closest("[data-noam]")){   // 電動機でない物(タービン発電機など)は電流計を付けない(押ボタンの点滅だけ)
      var am=document.createElement("div"); am.className="pps-am"; am.setAttribute("aria-hidden","true");
      am.innerHTML='<i class="amtr"><i class="amsc"></i><i class="amrl"></i><b class="needle" style="left:0%"></b></i><s>A</s>';
      st.after(am); nd=am.querySelector(".needle");
    }
    var k=ITEMS.length, it={st:st,b0:bs[0],b1:bs[1],nd:nd,rated:60+((k*37)%9),n:0};
    ITEMS.push(it); upd(it);
    new MutationObserver(function(){upd(it)}).observe(st,{attributes:true,attributeFilter:["class","data-amv"]});
    new MutationObserver(function(){upd(it)}).observe(bs[0],{attributes:true,attributeFilter:["class"]});
  });
}
function upd(it){
  var c=it.st.classList, on=c.contains("on"), bl=c.contains("blink"), up=it.b0.classList.contains("on");
  // 遷移中は光っている方の押ボタンが点滅
  var b0b=bl&&up, b1b=bl&&!up&&it.b1.classList.contains("on");
  if(it.b0.classList.contains("blink")!==b0b)it.b0.classList.toggle("blink",b0b);
  if(it.b1.classList.contains("blink")!==b1b)it.b1.classList.toggle("blink",b1b);
  if(!it.nd)return;
  var v, a=it.st.dataset.amv;
  if(a!=null&&a!=="")v=+a;
  else if(!on)v=0; else if(bl)v=up?100:0; else v=it.rated+it.n;
  v=Math.max(0,Math.min(100,v));
  var l=v.toFixed(1)+"%"; if(it.nd.style.left!==l)it.nd.style.left=l;
}
// 揺らぎ(オルンシュタイン=ウーレンベック過程。1σ 0.6 %・τ 2 秒)。模擬が止まっている間は進めない
function gauss(){var u=1-Math.random(),v=Math.random();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}
setInterval(function(){
  if(Date.now()-alive>1500)return;
  var a=Math.exp(-0.5/2);
  ITEMS.forEach(function(it){if(!it.st.isConnected)return;it.n=it.n*a+0.6*Math.sqrt(1-a*a)*gauss();upd(it)});
},500);
function start(){
  find(); var q=0;
  new MutationObserver(function(list){
    for(var i=0;i<list.length;i++){var m=list[i];if(m.type==="characterData"||m.type==="childList"&&m.target.closest&&m.target.closest(".num,.dig,[data-v],.seg,.dwin")){alive=Date.now();break}}
    if(!q)q=setTimeout(function(){q=0;find()},150);
  }).observe(document.body,{childList:true,subtree:true,characterData:true});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
window.PPAm={find:find};
})();
