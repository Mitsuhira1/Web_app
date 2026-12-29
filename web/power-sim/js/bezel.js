/* 7 セグの表示窓のベゼル(css/bezel.css と組・全号機共通)。
 * 窓に .bz を付け、単位(small / .unit)がある窓は、数字の右端から窓の右端までを枠の右の面にする(--bz-r)。
 * 枠は数字にかぶらない(数字と単位の間は各号機の CSS で 3px 以上あける)。 */
(function(){
"use strict";
var SEL=".sim-page :is(.win,.dwin,.hwin,.dig,#hdr .hval,#clock,.kpi .k .kv)";
var G=3.5, GMIN=2.5;   // 数字の絵とガラス(枠の内側)の左右のすき間(ふつう・狭い窓)。これより狭いと数字が切れて見える(2026-12-07 ユーザーの指示「7セグの表示が見切れている」)
var S0=.85;   // 数字の絵の倍率(css/bezel.css の --bz-s の初めの値)
/* 数字(セグメント)の大きさは、どの窓も同じにする(2026-12-26 ユーザーの指示「表示部のセグメントの大きさが違う」)。
 *  - 窓が狭くて入らない時は、数字を縮めずに、左右のすき間(2.5px まで)→ 単位の面の余白、の順に詰める。
 *  - 図(.mm)の中の窓は図ごとに倍率が違うので、その分を打ち消して盤の窓と同じ大きさにする:
 *    図が拡大されている時は窓ごと戻し、縮小されている時は数字だけ大きくする(窓の高さに入る .97 まで)。スマホは図を動かして見るのでしない。
 * 確かめる試験: tools/test_seg_size_browser.js */
function mimicK(w){
  var m=w.classList.contains("mm-d")&&w.closest(".mm");
  if(!m||!m.offsetWidth||document.body.classList.contains("sim-mobile"))return 1;
  var b=parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--board-scale"))||1;
  return m.getBoundingClientRect().width/m.offsetWidth/b||1;
}
function box(w){   // 数字の絵(無ければ ∞ などの文字)の外形
  var o={l:1e9,r:-1e9,t:1e9,b:-1e9};
  w.querySelectorAll("svg.seg7").forEach(function(s){var b=s.getBoundingClientRect();if(b.width){o.l=Math.min(o.l,b.left);o.r=Math.max(o.r,b.right);o.t=Math.min(o.t,b.top);o.b=Math.max(o.b,b.bottom)}});
  if(o.r>-1e9)return o;
  var rg=document.createRange();
  for(var n=w.firstChild;n;n=n.nextSibling){
    if(n.nodeType===1&&(n.matches("small,.unit,.seg7sr")||!n.getClientRects().length))continue;
    if(n.nodeType===3&&!/\S/.test(n.nodeValue))continue;
    rg.selectNodeContents(n);
    var b=rg.getBoundingClientRect();
    if(b.width){o.l=Math.min(o.l,b.left);o.r=Math.max(o.r,b.right);o.t=Math.min(o.t,b.top);o.b=Math.max(o.b,b.bottom)}
  }
  return o.r>-1e9?(o.txt=true,o):null;
}
// 数字の無い窓(∞ など)と数字が入れ替わったら測り直す(∞ が右の枠に見切れないように)
function watchSwitch(w){
  if(w._wd||!window.MutationObserver)return;
  w._wd=new MutationObserver(function(){
    var has=!!w.querySelector("svg.seg7");
    if(has===w._hasSeg)return;
    one(w);
  });
  w._wd.observe(w,{childList:true,subtree:true});
}
function one(w){
  if(!w.getClientRects().length)return;
  if(!w.classList.contains("bz"))w.classList.add("bz");
  var u=w.querySelector(":scope>small,:scope>.unit"), r=3, rg=null, tw=0;
  if(u&&!u.getClientRects().length)u=null;   // 単位を出さない窓
  // 単位の字の大きさ・ずれは窓の変数(--bz-uf / --bz-ux)で付ける(値が変わるたびに単位の要素が作り直される窓があるため)
  w.classList.remove("bz-fit","bz-txt"); ["--bz-ux","--bz-dx","--bz-dy"].forEach(function(k){w.style.setProperty(k,"0px")}); w.style.removeProperty("--bz-s");   // 外してから測る
  var mk=mimicK(w), sc=mk<1?Math.min(.97,S0/mk):S0;
  if(w.classList.contains("mm-d")){w.style.transformOrigin="0 50%";w.style.scale=mk>1.005?(1/mk).toFixed(4):""}
  if(sc!==S0)w.style.setProperty("--bz-s",sc.toFixed(3));
  var q=w.getBoundingClientRect(), k=w.offsetWidth?q.width/w.offsetWidth:1;   // 画面の拡大・縮小(viewport.js)を戻して CSS の px にする
  var px=function(v){return Math.round(v/k*2)/2};
  if(u){ // 右の面 = 単位の左 1px から窓の右端まで(単位はこの面に印刷する。値が「---」の時も同じ幅で、動かない)
    r=Math.max(3,px(q.right-u.getBoundingClientRect().left+k));
    rg=document.createRange(); rg.selectNodeContents(u); tw=rg.getBoundingClientRect().width/k;
  }
  var d=box(w);
  w._hasSeg=!!(d&&!d.txt);
  if(!d||d.txt)watchSwitch(w);
  if(d){
    if(d.txt)w.classList.add("bz-txt");
    var W=q.width/k, wd=(d.r-d.l)/k, over=function(g){return wd+2*g+3+r-W}, g=G;
    if(over(g)>0)g=Math.max(GMIN,g-over(g)/2);
    if(over(g)>0&&u)r=Math.max(3,Math.min(r,tw+4),r-Math.ceil(over(g)*2)/2);
    if(!d.txt&&over(g)>.5){   // それでも入らない(窓の幅が足りない。CSS の方を直す): はみ出さないように縮める
      w.style.setProperty("--bz-s",Math.max(.6,Math.floor(sc*(W-r-3-2*g)/wd*100)/100)); d=box(w);
    }
    // ガラス(枠の内側)の縁に近すぎる側から離す(見た目だけ)
    var L=(d.l-q.left)/k-3, R=(q.right-d.r)/k-r, dx=0;
    if(R<g)dx=-Math.min(Math.ceil((g-R)*2)/2,Math.max(0,L-GMIN)); else if(L<g)dx=Math.min(g-L,R-g);
    if(dx)w.style.setProperty("--bz-dx",dx.toFixed(2)+"px");
    // 上下はガラスのまん中に
    var dy=((q.bottom-d.b)-(d.t-q.top))/2/k;
    if(Math.abs(dy)>=.25)w.style.setProperty("--bz-dy",Math.round(dy*2)/2+"px");
  }
  if(u){
    var av=r-4, fs=parseFloat(getComputedStyle(u).fontSize);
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
  document.addEventListener("click",function(){setTimeout(all,60);setTimeout(all,400)},true);   // 2 回目は、中身が少し遅れて書かれた窓のため
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
window.PPBezel={run:all,soon:soon};   // soon は、桁が増えて数字の幅が変わった時に js/seg.js が呼ぶ
})();
