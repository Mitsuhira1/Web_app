/* 回る機器(ポンプ・送風機・ターニングなど)の状態を照光式の押ボタンで示す(全号機。2026-12-08 B案。電流計は 2026-12-12 ユーザーの指示で廃止)。
 * 実際の発電所の盤(日本の中央操作盤)は照光式の押ボタンが状態も示す: 運転中は「起動」、停止中は「停止」が光り、遷移中はその押ボタンが点滅する。
 * 各号機のコードは今までどおり .stat(運転の窓)を点け消しする。ここではその窓を隠し(data-am)、遷移中(点滅)を光っている方の押ボタンに写す。 */
(function(){
"use strict";
function isStart(b){var t=(b.dataset.lens||"")+" "+(b.textContent||"");return /gn|起動|入|START|ON|ПУСК|ВКЛ/i.test(t)}
function find(){
  document.querySelectorAll(".stat:not([data-am])").forEach(function(st){
    var row=st.parentElement; if(!row)return;
    var bs=row.querySelectorAll("button");
    if(bs.length<2||!isStart(bs[0])){st.dataset.am="0";return}
    st.dataset.am="1";
    var it={st:st,b0:bs[0],b1:bs[1]};
    upd(it);
    new MutationObserver(function(){upd(it)}).observe(st,{attributes:true,attributeFilter:["class"]});
    new MutationObserver(function(){upd(it)}).observe(bs[0],{attributes:true,attributeFilter:["class"]});
  });
}
function upd(it){
  var c=it.st.classList, bl=c.contains("blink"), up=it.b0.classList.contains("on");
  // 遷移中は光っている方の押ボタンが点滅
  var b0b=bl&&up, b1b=bl&&!up&&it.b1.classList.contains("on");
  if(it.b0.classList.contains("blink")!==b0b)it.b0.classList.toggle("blink",b0b);
  if(it.b1.classList.contains("blink")!==b1b)it.b1.classList.toggle("blink",b1b);
}
function start(){
  find(); var q=0;
  new MutationObserver(function(){if(!q)q=setTimeout(function(){q=0;find()},150)}).observe(document.body,{childList:true,subtree:true});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
window.PPAm={find:find};
})();
