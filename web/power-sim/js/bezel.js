/* 7 セグの表示窓のベゼル(css/bezel.css と組・全号機共通)。
 * 窓に .bz を付け、単位(small / .unit)がある窓は、数字の右端から窓の右端までを枠の右の面にする(--bz-r)。
 * 枠は数字にかぶらない(数字と単位の間は各号機の CSS で 3px 以上あける)。 */
(function(){
"use strict";
var SEL=".sim-page :is(.win,.dwin,.hwin,.dig,#hdr .hval,#clock,.kpi .k .kv)";
var G=3.5;   // 数字の絵とガラス(枠の内側)の左右のすき間。これより狭いと数字が切れて見える(2026-12-07 ユーザーの指示「7セグの表示が見切れている」)
function one(w){
  if(!w.getClientRects().length)return;
  if(!w.classList.contains("bz"))w.classList.add("bz");
  var u=w.querySelector(":scope>small,:scope>.unit"), r=3;
  // 単位の字の大きさ・ずれは窓の変数(--bz-uf / --bz-ux)で付ける(値が変わるたびに単位の要素が作り直される窓があるため)
  w.classList.remove("bz-fit"); ["--bz-ux","--bz-dx","--bz-dy"].forEach(function(k){w.style.setProperty(k,"0px")}); w.style.removeProperty("--bz-s");   // 外してから測る
  var q=w.getBoundingClientRect(), k=w.offsetWidth?q.width/w.offsetWidth:1;   // 画面の拡大・縮小(viewport.js)を戻して CSS の px にする
  var px=function(v){return Math.round(v/k*2)/2};
  if(u){ // 右の面 = 単位の左 1px から窓の右端まで(単位はこの面に印刷する。値が「---」の時も同じ幅で、動かない)
    r=Math.max(3,px(q.right-u.getBoundingClientRect().left+k));
  }
  // 数字の絵の外形
  var sl=1e9, sr=-1e9, st=1e9, sb=-1e9;
  w.querySelectorAll("svg.seg7").forEach(function(s){var b=s.getBoundingClientRect();if(b.width){sl=Math.min(sl,b.left);sr=Math.max(sr,b.right);st=Math.min(st,b.top);sb=Math.max(sb,b.bottom)}});
  if(sr>-1e9){
    // 窓が狭くて(盤の横幅が狭い画面など)数字が左右 3.5px ずつあけて入らない時は、数字をさらに小さくする(0.6 倍まで)
    var room=(q.right-q.left)/k-r-3-2*G, wd=(sr-sl)/k;
    if(wd>room&&wd>0){
      w.style.setProperty("--bz-s",Math.max(.6,Math.floor(.85*room/wd*100)/100));
      sl=1e9;st=1e9;sb=-1e9;   // 測り直す
      w.querySelectorAll("svg.seg7").forEach(function(s){var b=s.getBoundingClientRect();if(b.width){sl=Math.min(sl,b.left);st=Math.min(st,b.top);sb=Math.max(sb,b.bottom)}});
    }
    // ガラス(枠の内側)の右の縁に近すぎる時: 左があいていれば数字を左へずらし(見た目だけ)、足りない分は右の面を細くする
    var need=G-((q.right-q.width*0)-r*k-sr)/k;
    if(need>0){
      var dx=Math.min(need,Math.max(0,(sl-q.left)/k-3-G)); need-=dx;
      if(dx>0)w.style.setProperty("--bz-dx",(-Math.ceil(dx*2)/2)+"px");
      if(need>0&&u)r=Math.max(3,r-Math.ceil(need*2)/2);
    }
    // 上下はガラスのまん中に
    var dy=((q.bottom-sb)-(st-q.top))/2/k;
    if(Math.abs(dy)>=.25)w.style.setProperty("--bz-dy",Math.round(dy*2)/2+"px");
  }
  if(u){
    var rg=document.createRange(); rg.selectNodeContents(u);
    var tw=rg.getBoundingClientRect().width/k, av=r-4, fs=parseFloat(getComputedStyle(u).fontSize);
    // 長い単位(MWd/kg・µS/cm など)は、面に入る大きさまで字を小さくして印刷する(面からはみ出さない)
    if(tw>av&&tw>0){w.style.setProperty("--bz-uf",Math.max(6.5,Math.floor(fs*av/tw*2)/2)+"px");w.classList.add("bz-fit");}
    // 字を面のまん中に置く(見た目だけずらす。窓の中の並びは変えない)
    var t=rg.getBoundingClientRect();
    if(t.width)w.style.setProperty("--bz-ux",px((q.right-r*k+q.right)/2-(t.left+t.right)/2)+"px");
  }
  var v=r+"px"; if(w._bz!==v){w._bz=v;w.style.setProperty("--bz-r",v)}
}
function all(){document.querySelectorAll(SEL).forEach(one)}
var t=0;function soon(){if(!t)t=setTimeout(function(){t=0;all()},120)}
function start(){
  all(); setTimeout(all,600); setTimeout(all,2000);
  addEventListener("resize",soon);
  new MutationObserver(soon).observe(document.documentElement,{attributes:true,attributeFilter:["lang","class"]});
  // タブ・画面の切り替えで見えるようになった窓も測る
  document.addEventListener("click",function(){setTimeout(all,60)},true);
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
// root を渡すと、その中の窓だけを今すぐ測る(区画の切り替えで作り直した窓を、描く前に合わせる。60ms 後だと数字がずれて一瞬写る)
window.PPBezel={run:function(root){if(root&&root.querySelectorAll)root.querySelectorAll(SEL).forEach(one);else all()}};
})();
