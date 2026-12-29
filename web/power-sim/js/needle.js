/* 横長の指示計の針の動き(全号機共通)。2026-12-07 ユーザーの指示「急に動いた時、オーバーシュートして振れる感じも物理的に自然に再現して」
 * 実物の可動コイル形の計器と同じ 2 次の系: 針(慣性)・ばね(戻す力)・制動(空気・渦電流)。
 *   x'' = ωn²(行き先 − x) − 2ζωn x'   ωn = 6 rad/s、ζ = 0.55(急に変わると 1 割ほど行き過ぎ、1.5 秒ほどで落ち着く)
 * 目盛りの両端には止めピンがあり、当たると少し跳ね返る(端を越えては動かない)。
 * 各号機のコードは今までどおり針の style.left を書くだけ。ここでその値を「行き先」として受け取り、
 * 表示は CSS の translate で行き先からずらす(left・transform は各号機の物なので触らない)。
 * 2〜10号機の横の帯は針でなく LED の棒なので、行き過ぎて振れず(ζ = 1)、素子 1 個ずつ点く(2026-12-26)。
 * 丸い計器の針は js/dial.js(同じ式)。 */
(function(){
"use strict";
var SEL=".strip .mk,.logstrip .mk,.bandbar .mk,.ptr,.needle";
var WN=6.0, ZETA=0.55, REST=0.3;
var live=[], raf=0, lastT=0;
var ro=window.ResizeObserver?new ResizeObserver(function(es){
  es.forEach(function(e){
    var p=e.target, w=p.clientWidth; p._pw=w;   // 幅はここで覚え、針を動かすたびに測らない(測ると画面の配置を計算し直させて重い。2026-12-26)
    var els=p.querySelectorAll?p.querySelectorAll(SEL):[];
    if(w>0){for(var j=0;j<els.length;j++)if(els[j]._pn&&els[j]._pn.x!=null&&els[j].parentElement===p)show(els[j],w);return}
    for(var i=0;i<els.length;i++){
      var el=els[i], st=el._pn; if(!st)continue;
      st.hid=true; st.v=0;
      var ix=live.indexOf(el); if(ix>=0)live.splice(ix,1);
    }
  });
}):null;
var obsP=new WeakSet();
function widthOf(p){if(!p)return 0;if(p._pw==null||!ro)p._pw=p.clientWidth;return p._pw}
function pctOf(s){var m=/(-?[\d.]+)%/.exec(s||"");return m?parseFloat(m[1]):null}
function read(el,vis,w){
  var st=el._pn, p=pctOf(el.style.left); if(p==null)return;
  if(vis==null)vis=el.getClientRects().length>0;   /* 系統図など隠れたタブの中では描画されない */
  if(st.t===p){st.hid=!vis;return}
  st.t=p;
  if(st.x==null||document.hidden||!vis||st.hid){st.x=p;st.v=0;st.hid=!vis;show(el,w);return}   /* 見えていない間と、見えるようになって最初の変化は、追いかけず現在値に合わせる。開いた瞬間に初期位置から動かないように(2026-12-09 ユーザー指摘) */
  st.hid=false;
  if(live.indexOf(el)<0)live.push(el);
  if(!raf)raf=requestAnimationFrame(tick);
}
function pxOff(s){var m=/calc\([^)]*%\s*([+-])\s*([\d.]+)px\)/.exec(s||"");return m?(m[1]==="-"?-1:1)*parseFloat(m[2]):0}
function isLed(el){return !!(window.PPMCR&&el.parentElement&&el.parentElement.classList.contains("em"))}
function show(el,w){
  var st=el._pn; if(w==null)w=widthOf(el.parentElement);
  var led=st.led=isLed(el), x=st.x;
  if(led&&w>0){var sgp=el.parentElement._sgp||(300/w);x=Math.min(100,Math.max(0,Math.round(x/sgp)*sgp))}   // 2〜10号機の LED の棒: 素子 1 個ずつ点く
  var adj=led?pxOff(el.style.left):0;
  var off=Math.round(((x-st.t)/100*w-adj)*100)/100, s=off?off+"px 0":"";
  if(el.style.translate!==s)el.style.translate=s;
}
function tick(t){
  var dt=lastT?Math.min(0.05,(t-lastT)/1000):0.016; lastT=t;
  var n=Math.max(1,Math.ceil(dt/0.004)), h=dt/n;
  live=live.filter(function(el){
    var st=el._pn; if(!el.isConnected)return false;
    for(var i=0;i<n;i++){
      st.v+=(WN*WN*(st.t-st.x)-2*(st.led?1:ZETA)*WN*st.v)*h; st.x+=st.v*h;
      if(st.x<0){st.x=0;st.v=-st.v*REST} else if(st.x>100){st.x=100;st.v=-st.v*REST}   // 止めピン
    }
    var done=Math.abs(st.t-st.x)<0.02&&Math.abs(st.v)<0.05;
    if(done){st.x=st.t;st.v=0}
    show(el); return !done;
  });
  raf=live.length?requestAnimationFrame(tick):0; if(!raf)lastT=0;
}
/* 針の位置が書き換わった時: 先に全部の針の「見えているか」と枠の幅を読んでから、まとめて当てはめる。
 * 読む・書くを交互にすると、そのたびに画面の配置を計算し直させて重い(軽量化。2026-12-12。読む値は同じ) */
var mo=new MutationObserver(function(list){
  var els=[],seen=new Set(),i,el;
  for(i=0;i<list.length;i++){el=list[i].target;if(el._pn&&!seen.has(el)){seen.add(el);els.push(el)}}
  var w=els.map(function(e){return widthOf(e.parentElement)});
  for(i=0;i<els.length;i++)read(els[i],w[i]>0,w[i]);
});
function scan(root){
  (root||document).querySelectorAll(SEL).forEach(function(el){
    if(el._pn)return;
    var vis=el.getClientRects().length>0;
    el._pn={x:null,v:0,t:null,hid:!vis};
    el.style.transition="none";   // 各号機の「left を 0.15 秒で直線に動かす」は使わない(この式で動かす)
    mo.observe(el,{attributes:true,attributeFilter:["style"]});
    if(ro&&el.parentElement&&!obsP.has(el.parentElement)){obsP.add(el.parentElement);ro.observe(el.parentElement)}
    read(el,vis);
  });
}
/* タブ切替直後の同期スナップ: 描画した現在値へ即座に針を置き、0や前回値からの飛び出しを防ぐ */
function snap(root){
  var r=root||document;
  scan(r);
  var recs=mo.takeRecords(),other=[],seen=new Set(),i,el;
  for(i=0;i<recs.length;i++){
    el=recs[i].target;
    if(el._pn&&!seen.has(el)&&!(r!==document&&r.contains(el))){seen.add(el);other.push(el)}
  }
  if(other.length){
    var ovis=other.map(function(e){return e.getClientRects().length>0}),
        ow=other.map(function(e){return widthOf(e.parentElement)});
    for(i=0;i<other.length;i++)read(other[i],ovis[i],ow[i]);
  }
  var list=r.querySelectorAll(SEL);
  for(i=0;i<list.length;i++){
    el=list[i]; var st=el._pn; if(!st)continue;
    var p=pctOf(el.style.left), vis=el.getClientRects().length>0;
    if(el.parentElement)el.parentElement._pw=el.parentElement.clientWidth;   // 開いた直後は測り直す
    if(p!=null){st.t=p;st.x=p}
    st.v=0; st.hid=!vis;
    if(st.x!=null)show(el,vis?null:0);
    var ix=live.indexOf(el); if(ix>=0)live.splice(ix,1);
  }
}
function start(){
  scan(); PPPut.watch(SEL,120,function(){scan()});
  document.addEventListener("visibilitychange",function(){if(document.hidden)return;live.forEach(function(el){var s=el._pn;s.x=s.t;s.v=0;show(el)});live=[]});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
/* 初期条件を選んだ・部屋の運転に加わった・読み込んだ時: 針を前の状態から動かさず、はじめから今の値を指させる(2026-12-26 ユーザーの指示「冷態停止からスタートしてるのに、メーターが動いているところが見えるのはおかしい」) */
var settleT=0;
window.PPSettle=function(){
  settleT=performance.now()+700;
  (function f(){
    [window.PPNeedle,window.PPDial,window.PPSMA].forEach(function(k){try{if(k&&k.snap)k.snap(document)}catch(e){}});
    if(performance.now()<settleT)requestAnimationFrame(f);
  })();
};
document.addEventListener("click",function(e){if(e.target.closest&&e.target.closest("[data-ic]"))setTimeout(window.PPSettle,0)});
window.PPNeedle={scan:scan,snap:snap,WN:WN,ZETA:ZETA};
})();
