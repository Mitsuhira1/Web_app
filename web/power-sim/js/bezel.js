/* 7 セグの表示窓のベゼル(css/bezel.css と組・全号機共通)。
 * 窓に .bz を付け、単位(small / .unit)がある窓は、数字の右端から窓の右端までを枠の右の面にする(--bz-r)。
 * 枠は数字にかぶらない(数字と単位の間は各号機の CSS で 3px 以上あける)。 */
(function(){
"use strict";
var SEL=".sim-page :is(.win,.dwin,.hwin,.dig,#hdr .hval,#clock,.kpi .k .kv)";
function one(w){
  if(!w.getClientRects().length)return;
  if(!w.classList.contains("bz"))w.classList.add("bz");
  var u=w.querySelector(":scope>small,:scope>.unit"), r=3;
  // 単位の字の大きさ・ずれは窓の変数(--bz-uf / --bz-ux)で付ける(値が変わるたびに単位の要素が作り直される窓があるため)
  w.classList.remove("bz-fit"); w.style.setProperty("--bz-ux","0px");   // 外してから測る
  if(u){ // 右の面 = 単位の左 1px から窓の右端まで(単位はこの面に印刷する。値が「---」の時も同じ幅で、動かない)
    var q=w.getBoundingClientRect(), ul=u.getBoundingClientRect().left;
    r=Math.max(3,Math.round((q.right-ul+1)*2)/2);
    var rg=document.createRange(); rg.selectNodeContents(u);
    var tw=rg.getBoundingClientRect().width, av=r-4, fs=parseFloat(getComputedStyle(u).fontSize);
    // 長い単位(MWd/kg・µS/cm など)は、面に入る大きさまで字を小さくして印刷する(面からはみ出さない)
    if(tw>av&&tw>0){w.style.setProperty("--bz-uf",Math.max(6.5,Math.floor(fs*av/tw*2)/2)+"px");w.classList.add("bz-fit");}
    // 字を面のまん中に置く(見た目だけずらす。窓の中の並びは変えない)
    var t=rg.getBoundingClientRect();
    if(t.width)w.style.setProperty("--bz-ux",Math.round(((q.right-r+q.right)/2-(t.left+t.right)/2)*2)/2+"px");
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
window.PPBezel={run:all};
})();
