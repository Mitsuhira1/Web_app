/* 帯指示計の目盛(大中小の刻みと数字)を描く。css/edgemeter.css と組。全号機共通(2026-12-11 ユーザーが見本 v7 を選んだ)。
 * 目盛の範囲: data-range="最小,最大" があればそれ。無ければ各号機が帯の中に置いている最小・最大の数字(.tk/.sc/.scl/.tv)から読む。
 * 刻みの間は幅に合わせて 1・2・2.5・5×10ⁿ から選ぶ(数字が重ならない範囲で細かく)。単位は刻まない(単位は 7 セグの窓だけ)。
 * 対数の帯(1号機の LOG FLUX・核計装)の数字は、HTML に書いてある目盛の数字(.logsc・.nsc)を読んで、帯の中の大目盛の上に描く(2026-12-27。帯の下に別に並べると、目盛とずれて見えた)。
 * 針・警報域・数値の窓は各号機のコードが今までどおり動かす(ここでは触らない)。 */
(function(){
"use strict";
var SEL='body.ppstd .scale,body.ppstd .track,body.ppstd .strip .gauge,.strip:not(.mm-sm) .bar,.logbar-wrap .bar';
var NS='http://www.w3.org/2000/svg';
function num(t){t=(t||'').replace(/[−‒–]/g,'-').replace(/[^\d.+\-eE]/g,'');var v=parseFloat(t);return isFinite(v)?v:null}
function rangeOf(el){
  if(el.dataset.range){var p=el.dataset.range.split(',').map(Number);if(p.length===2&&isFinite(p[0])&&isFinite(p[1])&&p[1]>p[0])return p}
  var vs=[];el.querySelectorAll('.tk,.sc,.scl,.tv').forEach(function(s){var v=num(s.textContent);if(v!=null)vs.push(v)});
  if(vs.length<2)return null;
  var lo=Math.min.apply(null,vs),hi=Math.max.apply(null,vs);return hi>lo?[lo,hi]:null;
}
// 対数の帯: 下の目盛板の数字の数から大目盛の数を決める
function logDivs(el){
  var w=el.closest('.logbar-wrap'); if(w){var s=w.querySelector('.logsc');if(s&&s.children.length>1)return s.children.length-1}
  var n=nsc(el);if(n&&n.children.length>1)return n.children.length-1;
  return 0;
}
// 核計装の帯: 目盛板(.nsc)は組の最後の 1 台の下にだけ書いてある。同じ欄の帯は、どれも同じ目盛
function nsc(el){
  if(!el.closest('#view-nis'))return null;
  var g=el.closest('.ngrp')||(document.body.classList.contains('ppstd')&&el.closest('.panel'));return g?g.querySelector('.nsc'):null;
}
function near(a,b){return Math.abs(a-b)<1e-6*Math.max(1,Math.abs(b))}
function dec(s){var d=0;while(d<4&&!near(Math.round(s*Math.pow(10,d)),s*Math.pow(10,d)))d++;return d}
// 大目盛の間と、その間の小目盛の数を選ぶ。まず端から端を割り切れる 1・2・2.5・5×10ⁿ、次に 4・8×10ⁿ、
// それでも無ければ割り切れない間(最後の大目盛から最大までは小目盛だけ。最大の所に刻みを置く)
function pick(lo,hi,px,text){
  var span=hi-lo,K=Math.floor(Math.log10(span)),SETS=[[1,2,2.5,5],[4,8],[1,2,2.5,5]];
  var first=null;
  for(var q=0;q<3;q++){
    var best=null,exact=q<2;
    for(var k=K-3;k<=K+1;k++)SETS[q].forEach(function(m){
      var s=m*Math.pow(10,k),r=span/s,n=Math.floor(r+1e-9);
      if(exact!==near(Math.round(r),r)||n<(exact?2:3)||n>10||!near(Math.round(lo/s),lo/s))return;
      var d=dec(s),cw=0;
      if(text)for(var j=0;j<=n;j++)cw=Math.max(cw,lbl(lo+s*j,d).length);
      if(px*s/span<(text?cw*4.9+(window.PPMCR?5:4.6):16))return;
      if(!best||n>best.n)best={s:s,n:n,m:m,d:d,end:!exact};
    });
    if(q===0)first=best;
    if(best&&(q>0||best.n>=4))break;
  }
  if(!best)best=first;
  // lo が刻みの倍数でない場合(例: -11〜-3 を 2 刻み)や 2 分割(例: 400〜950 を 200 刻み)を救済
  if(!best){
    for(var k0=K-2;k0<=K+1;k0++)[1,2,2.5,5].forEach(function(m){
      var s=m*Math.pow(10,k0),r=span/s,n=Math.floor(r+1e-9);
      if(n<2||n>8)return;
      var exact2=near(Math.round(r),r);
      if(!exact2&&!near(Math.round(lo/s),lo/s))return;
      var d=dec(s),cw=0;
      if(text)for(var j=0;j<=n;j++)cw=Math.max(cw,lbl(lo+s*j,d).length);
      if(px*s/span<(text?cw*4.9+(window.PPMCR?5:4.6):16))return;
      if(!best||n>best.n)best={s:s,n:n,m:m,d:d,end:!exact2};
    });
  }
  // どの間でも数字が入らない狭い帯: 両端(と 0 が中にあれば 0)だけに数字と大目盛
  if(!best){var L=[lo];if(lo<0&&hi>0)L.push(0);L.push(hi);
    var ms=null;for(var k2=K-3;k2<=K&&!ms;k2++)[1,2,5].forEach(function(m){var t=m*Math.pow(10,k2);if(!ms&&px*t/span>=4)ms=t});
    return {list:L,d:Math.max(dec(lo),dec(hi)),minor:1,ms:ms}}
  var seg=px*best.s/span,minor=best.m===2||best.m===4||best.m===8?4:5;
  if(seg/minor<3.2)minor=seg/2>=3.2?2:1;
  best.minor=minor; return best;
}
function lbl(v,d){if(Math.abs(v)<1e-9)return '0';var t=v.toFixed(d);if(d&&near(Math.round(v),v))t=String(Math.round(v));return t}
function el(tag,a){var e=document.createElementNS(NS,tag);for(var k in a)e.setAttribute(k,a[k]);return e}
function draw(t){
  var px=t.clientWidth; if(px<20)return;
  var key=Math.round(px/8); if(t._emKey===key)return; t._emKey=key;
  var rg=rangeOf(t),ld=rg?0:logDivs(t),ns=nsc(t),pp=document.body.classList.contains('ppstd'),text=!!rg&&(!t.closest('#view-nis')||!pp||!ns);
  if(!pp){var lw=t.closest('.logbar-wrap');if(lw)ns=lw.querySelector('.logsc')||ns}
  var svg=t.querySelector(':scope>.em-sc'); if(!svg){svg=el('svg',{'class':'em-sc','aria-hidden':'true'});t.insertBefore(svg,t.firstChild)}
  while(svg.firstChild)svg.removeChild(svg.firstChild);
  var led=!!window.PPMCR,B=led?9.8:Math.min(13,(t.clientHeight||15)-2),maj=[],minr=[],lab=[];
  function tick(x,a){a.push(x)}
  if(rg){var p=pick(rg[0],rg[1],px,text),sp=rg[1]-rg[0];
    if(p.list){p.list.forEach(function(v){maj.push((v-rg[0])/sp*100);if(text)lab.push(lbl(v,p.d))});
      if(p.ms)for(var u=Math.ceil(rg[0]/p.ms);u*p.ms<rg[1]-1e-9*sp;u++){var w=u*p.ms;if(!p.list.some(function(L){return near(L,w)}))minr.push([(w-rg[0])/sp*100,u%5===0])}}
    else{var st=p.s/p.minor;
    for(var j=0;j<=p.n;j++){var v=rg[0]+p.s*j;maj.push((v-rg[0])/sp*100);if(text)lab.push(lbl(v,p.d))}
    for(var m=1;rg[0]+st*m<rg[1]-1e-9*sp;m++)if(m%p.minor)minr.push([(st*m)/sp*100,p.minor%2===0&&m%p.minor===p.minor/2]);
    if(p.end)maj.push(100);}
  }else{var n=ld||4,mi=px/n/5>=3.2?5:(px/n/2>=3.2?2:1);
    var nl=ns&&ld?[].map.call(ns.children,function(e){return e.textContent}):null,cw=nl?Math.max.apply(null,nl.map(function(s){return s.length})):0,sk=nl&&px/n<cw*4.9+3?2:1;   // 2・3号機: 数字は帯の中に(狭い時は 1 つおき)
    for(var i=0;i<=n;i++){maj.push(i/n*100);if(nl)lab.push(i%sk?null:nl[i]);if(i<n)for(var k=1;k<mi;k++)minr.push([(i+k/mi)/n*100,mi%2===0&&k===mi/2])}}
  if(led){   // LED の素子の区切り: 目盛の刻みを等分した所に置き、棒と目盛の線をそろえる(2026-12-28)。右端に切れ端が出ないよう整数個で割る
    var X=maj.concat(minr.map(function(a){return a[0]})).sort(function(a,b){return a-b}),gp=100;
    for(var z=1;z<X.length;z++)if(X[z]-X[z-1]>.01)gp=Math.min(gp,X[z]-X[z-1]);
    var sgp=gp/Math.max(1,Math.round(gp/100*px/3.1));
    var nSeg=Math.max(1,Math.round(100/sgp)); sgp=100/nSeg; t._sgp=sgp; t._seg=sgp/100*px;
    for(var gi=0;gi<=nSeg;gi++){var g0=(gi*100/nSeg)+'%';svg.appendChild(el('line',{'class':'sg',x1:g0,x2:g0,y1:11.6,y2:17.2,'stroke-width':'1'}));}
  }
  svg.appendChild(el('line',{x1:'0%',x2:'100%',y1:B,y2:B,'stroke-width':'.7'}));
  maj.forEach(function(x,i){
    svg.appendChild(el('line',{x1:x+'%',x2:x+'%',y1:B-(led?2.8:4.6),y2:B,'stroke-width':'.9'}));
    if(lab[i]!=null){var tx=el('text',{x:x+'%',y:led?6.2:7.4});tx.textContent=lab[i];
      var hw=lab[i].length*2.5,xp=x/100*px,dx=Math.max(hw-8-xp,0)-Math.max(xp+hw-px-8,0);if(dx)tx.setAttribute('dx',dx.toFixed(1));   // 端の長い数字(-2200 など)は枠に切られない所まで内へ
      svg.appendChild(tx)}
  });
  minr.forEach(function(a){svg.appendChild(el('line',{x1:a[0]+'%',x2:a[0]+'%',y1:B-(led?(a[1]?1.9:1.3):(a[1]?2.8:1.8)),y2:B,'stroke-width':'.55'}))});
  if(led&&window.PPNeedle&&PPNeedle.snap)PPNeedle.snap(t);
}
var ro=window.ResizeObserver?new ResizeObserver(function(es){es.forEach(function(e){draw(e.target)})}):null;
function scan(root){
  (root||document).querySelectorAll(SEL).forEach(function(t){
    if(t._em){draw(t);return;} t._em=1; t.classList.add('em');
    draw(t); if(ro)ro.observe(t);
  });
}
function start(){
  scan(); PPPut.watch(SEL,120,function(){scan()});
  if(!ro)window.addEventListener('resize',function(){document.querySelectorAll('.em').forEach(draw)});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
window.PPEdgeMeter={scan:scan,pick:pick};
})();
