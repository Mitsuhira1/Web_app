/* 盤に埋め込む丸い指示計(全号機共通)。RBMK のセルシン計(js/app.js の dialSVG)と同じ作り:
 * 角形のケース・四隅のねじ・金属の縁・縁の影・細かい目盛り・単位と精度の等級・先の細い針とおもり・軸の頭・0 点合わせのねじ・ガラスの映り込み。
 * 影や光は色の濃淡(グラデーション)だけで描く(CSS の filter は使わない。Edge で固まった件: CLAUDE.md)。
 *
 * PPDial.fill(svg, o): 置いてある <svg> の中身を計器にする。o = {
 *   min:0, max, major(数字を打つ間隔), minor(数字の間の刻みの数。5 か 10), red:[[from,to],...](赤帯。値で),
 *   unit:"MPa"(文字板に印刷する単位), div:1(数字を割る数。例: 1000 なら「×1000 rpm」と印刷), digits:0(数字の小数の桁) }
 * PPDial.set(svg, v): 針を値 v に回す(範囲の外は端で止まる。実物の止めピンと同じ)。
 * PPDial.syncFill(svg, needleId): 同期検定器(1 周の目盛り。針の g の id を needleId にする)。
 * 文字板の字は全号機とも盤面フォント Power Panel Maru(2026-12-22 ユーザーが決めた)。
 * 2026-12-06 ユーザーの指示「アナログメータが安っぽい。ディテールこだわって」 */
(function(){
"use strict";
var MCR=!!window.PPMCR;   // 濃い灰の盤(js/mcr.js)では丸い計器の代わりに縦の棒を描く
var seq=0, A0=-120, SPAN=240, C=50, R=36.5;
function pt(ang,r){var a=(ang-90)*Math.PI/180;return [C+Math.cos(a)*r,C+Math.sin(a)*r]}
function f(v){return Math.round(v*100)/100}
function body(o){
  if(MCR)return barBody(o);
  var k="pd"+(++seq), min=o.min||0, max=o.max, span=max-min, major=o.major, minor=o.minor||5;
  var nMaj=Math.round(span/major), N=nMaj*minor, ang=function(v){return A0+SPAN*(v-min)/span};
  var ticks="", nums="", bands="";
  (o.red||[]).forEach(function(z){
    var a=Math.max(min,z[0]), b=Math.min(max,z[1]); if(b<=a)return;
    var r=R-2.2, p1=pt(ang(a),r), p2=pt(ang(b),r), large=(ang(b)-ang(a))>180?1:0;
    bands+='<path d="M'+f(p1[0])+' '+f(p1[1])+' A'+r+' '+r+' 0 '+large+' 1 '+f(p2[0])+' '+f(p2[1])+'" fill="none" stroke="#c4321f" stroke-width="3.6"/>';
  });
  for(var t=0;t<=N;t++){
    var v=min+span*t/N, a=ang(v), mj=t%minor===0, md=!mj&&minor%2===0&&t%(minor/2)===0;
    var p1=pt(a,R), p2=pt(a,R-(mj?6.2:(md?4.4:2.6)));
    ticks+='<line x1="'+f(p1[0])+'" y1="'+f(p1[1])+'" x2="'+f(p2[0])+'" y2="'+f(p2[1])+'" stroke="#141414" stroke-width="'+(mj?1.15:(md?.8:.45))+'"/>';
    if(mj){
      var s=(v/(o.div||1)).toFixed(o.digits||0), fs=s.length<=2?8.2:(s.length===3?7:6), q=pt(a,R-11.8);
      nums+='<text x="'+f(q[0])+'" y="'+f(q[1]+fs*.36)+'" font-size="'+fs+'" font-weight="600" text-anchor="middle" fill="#141414" font-family="Power Panel Maru,Arial,sans-serif">'+s+'</text>';
    }
  }
  var e1=pt(A0,R), e2=pt(A0+SPAN,R);
  var arc='<path d="M'+f(e1[0])+' '+f(e1[1])+' A'+R+' '+R+' 0 1 1 '+f(e2[0])+' '+f(e2[1])+'" fill="none" stroke="#141414" stroke-width=".5"/>';
  function screw(x,y,rot){return '<g transform="translate('+x+' '+y+') rotate('+rot+')"><circle r="2.6" fill="url(#'+k+'s)" stroke="#0c0d0c" stroke-width=".35"/><rect x="-2" y="-.32" width="4" height=".64" fill="#1b1c1a"/></g>'}
  var unit=(o.div&&o.div!==1?"×"+o.div+" ":"")+(o.unit||"");
  return defs(k)
    +'<rect x="1.5" y="1.5" width="97" height="97" rx="3" fill="url(#'+k+'c)" stroke="#0a0b0a" stroke-width="1"/>'
    +'<rect x="2.4" y="2.4" width="95.2" height="95.2" rx="2.4" fill="none" stroke="#5a5c59" stroke-width=".5"/>'
    +screw(8,8,35)+screw(92,8,-20)+screw(8,92,70)+screw(92,92,10)
    +'<circle cx="50" cy="50" r="45.2" fill="url(#'+k+'r)"/>'
    +'<circle cx="50" cy="50" r="42.2" fill="#121312"/>'
    +'<circle cx="50" cy="50" r="41.4" fill="url(#'+k+'f)"/>'
    +bands+arc+ticks+nums
    +'<text x="50" y="66" font-size="5.2" text-anchor="middle" fill="#2a2a28" font-family="Power Panel Maru,Arial,sans-serif" letter-spacing=".3">'+unit+'</text>'
    +'<text x="38" y="80.5" font-size="4.2" text-anchor="middle" fill="#2a2a28" font-family="Power Panel Maru,Arial,sans-serif">1.5</text>'
    +'<circle cx="38" cy="79.1" r="2.9" fill="none" stroke="#2a2a28" stroke-width=".35"/>'
    +'<text x="62" y="81" font-size="5.2" text-anchor="middle" fill="#2a2a28" font-family="Power Panel Maru,Arial,sans-serif">⊥</text>'
    +'<circle cx="50" cy="50" r="41.4" fill="url(#'+k+'d)"/>'
    +'<g class="ppd-ndl" transform="rotate('+A0+' 50 50)">'
    +'<path d="M49.35 58.5 L49.55 50 L49.82 15.2 L50 14.2 L50.18 15.2 L50.45 50 L50.65 58.5 Z" fill="#111"/>'
    +'<rect x="48.1" y="57.2" width="3.8" height="6.6" rx=".9" fill="#151515"/>'
    +'</g>'
    +top(k);
}
/* 縦の棒の指示計(2〜10号機)。枠・ねじ・窓の黒・目盛の色は 7 セグの窓(css/bezel.css)・横の帯(css/mcr.css)・調節計と同じ(2026-12-26 ユーザーの指示「そこだけ配色が違うのはだめ」)。
 * 棒は LED の素子 25 個(東京電力の動画に写っている大型表示盤の棒。素子の数は推定)。赤い線=警報域 */
function barBody(o){
  var min=o.min||0,max=o.max,span=max-min,minor=o.minor||5,nM=Math.round(span/o.major),N=nM*minor,s='',Y=function(v){return 91-73*(v-min)/span},fs=nM>8?6.8:7.6,INK='#e6e4d8',FF=' font-family="Power Panel Maru,Arial,sans-serif"';
  s+='<rect x="16.5" y=".7" width="67" height="98.6" rx="1" fill="#3e413d" stroke="#060706"/><rect x="19.5" y="3.6" width="61" height="92.8" fill="#0b0e0b" stroke="#000" stroke-width=".8"/>';
  [[18.1,2.2],[81.9,2.2],[18.1,97.8],[81.9,97.8]].forEach(function(c){s+='<circle cx="'+c[0]+'" cy="'+c[1]+'" r=".9" fill="#8d908a" stroke="#1b1c1a" stroke-width=".5"/>'});
  var u=(o.div&&o.div!==1?'×'+o.div+' ':'')+(o.unit||'');
  if(u)s+='<text x="50" y="12" font-size="7" text-anchor="middle" fill="'+INK+'"'+FF+'>'+u+'</text>';
  for(var t=0;t<=N;t++){var v=min+span*t/N,mj=t%minor===0,y=Y(v);if(mj||minor<=5||nM<=5)s+='<path d="M53 '+f(y)+'h-'+(mj?5:2.6)+'" stroke="'+INK+'" stroke-width="'+(mj?1.1:.7)+'"/>';
    if(mj)s+='<text x="45.5" y="'+f(y+fs*.36)+'" font-size="'+fs+'" text-anchor="end" fill="'+INK+'"'+FF+'>'+(v/(o.div||1)).toFixed(o.digits||0)+'</text>'}
  s+='<path d="M53 18V91" stroke="'+INK+'" stroke-width=".7"/><rect x="55" y="18" width="8" height="73" fill="#1b2821"/><rect class="ppd-ndl" x="55" width="8" y="91" height="0" fill="#86ffc8"/>';
  var d='';for(var i=1;i<25;i++)d+='M55 '+f(18+i*2.92)+'h8';s+='<path d="'+d+'" stroke="#0b0e0b" stroke-width=".85"/>';
  (o.red||[]).forEach(function(z){var a=Math.max(min,z[0]),b=Math.min(max,z[1]);if(b<=a)return;s+='<rect x="65" y="'+f(Y(b))+'" width="2" height="'+f(Y(a)-Y(b))+'" fill="#ff4436"/>'});
  return s;
}
/* 同期検定器(1号機のタービン・復水器のタブ)。同じケース・縁・文字板・ガラスで、目盛りは 1 周(30° ごとに太い目盛り、上が同期)。
 * 針は 1 周回り続けるので、遅れて追う動きは付けない(位相をそのまま出す)。needleId の g を rotate(位相 50 50) で回す */
function syncBody(needleId){
  var k="pd"+(++seq), R0=36.5, ticks="";
  for(var a=0;a<360;a+=6){
    var mj=a%30===0, p1=pt(a,R0), p2=pt(a,R0-(mj?6.2:2.6));
    ticks+='<line x1="'+f(p1[0])+'" y1="'+f(p1[1])+'" x2="'+f(p2[0])+'" y2="'+f(p2[1])+'" stroke="#141414" stroke-width="'+(a===0?2:(mj?1.15:.45))+'"/>';
  }
  var z1=pt(-10,R0), z2=pt(10,R0);
  var zone='<path d="M50 50 L'+f(z1[0])+' '+f(z1[1])+' A'+R0+' '+R0+' 0 0 1 '+f(z2[0])+' '+f(z2[1])+' Z" fill="#5f9a4c" fill-opacity=".45"/>';
  function screw(x,y,rot){return '<g transform="translate('+x+' '+y+') rotate('+rot+')"><circle r="2.6" fill="url(#'+k+'s)" stroke="#0c0d0c" stroke-width=".35"/><rect x="-2" y="-.32" width="4" height=".64" fill="#1b1c1a"/></g>'}
  return defs(k)
    +'<rect x="1.5" y="1.5" width="97" height="97" rx="3" fill="url(#'+k+'c)" stroke="#0a0b0a" stroke-width="1"/>'
    +'<rect x="2.4" y="2.4" width="95.2" height="95.2" rx="2.4" fill="none" stroke="#5a5c59" stroke-width=".5"/>'
    +screw(8,8,35)+screw(92,8,-20)+screw(8,92,70)+screw(92,92,10)
    +'<circle cx="50" cy="50" r="45.2" fill="url(#'+k+'r)"/>'
    +'<circle cx="50" cy="50" r="42.2" fill="#121312"/>'
    +'<circle cx="50" cy="50" r="41.4" fill="url(#'+k+'f)"/>'
    +zone+'<circle cx="50" cy="50" r="'+R0+'" fill="none" stroke="#141414" stroke-width=".5"/>'+ticks
    +'<text x="31" y="53" font-size="6.4" text-anchor="middle" fill="#2a2a28" font-family="Power Panel Maru,Arial,sans-serif">遅</text>'
    +'<text x="69" y="53" font-size="6.4" text-anchor="middle" fill="#2a2a28" font-family="Power Panel Maru,Arial,sans-serif">速</text>'
    +'<path d="M27 59 A24 24 0 0 0 35 66" fill="none" stroke="#2a2a28" stroke-width=".6"/><path d="M27 59 l.2 2.6 l1.8 -1.4 Z" fill="#2a2a28"/>'
    +'<path d="M73 59 A24 24 0 0 1 65 66" fill="none" stroke="#2a2a28" stroke-width=".6"/><path d="M73 59 l-.2 2.6 l-1.8 -1.4 Z" fill="#2a2a28"/>'
    +'<circle cx="50" cy="50" r="41.4" fill="url(#'+k+'d)"/>'
    +'<g id="'+needleId+'" transform="rotate(0 50 50)">'
    +'<path d="M49.3 62 L49.55 50 L49.82 15.2 L50 14.2 L50.18 15.2 L50.45 50 L50.7 62 Z" fill="#111"/>'
    +'</g>'
    +top(k);
}
function defs(k){
  return '<defs>'
    +'<linearGradient id="'+k+'c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3c3a"/><stop offset="1" stop-color="#1c1d1c"/></linearGradient>'
    +'<linearGradient id="'+k+'r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d9dad5"/><stop offset=".45" stop-color="#8d8f8a"/><stop offset=".55" stop-color="#6c6e6a"/><stop offset="1" stop-color="#2e302e"/></linearGradient>'
    +'<radialGradient id="'+k+'f" cx=".5" cy=".42" r=".62"><stop offset="0" stop-color="#f4f1e4"/><stop offset=".8" stop-color="#e9e5d4"/><stop offset="1" stop-color="#d6d1bd"/></radialGradient>'
    +'<radialGradient id="'+k+'d" cx=".5" cy=".62" r=".56"><stop offset=".78" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></radialGradient>'
    +'<radialGradient id="'+k+'h" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#9a9c98"/><stop offset=".5" stop-color="#2c2d2c"/><stop offset="1" stop-color="#0a0a0a"/></radialGradient>'
    +'<radialGradient id="'+k+'s" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#c9cac5"/><stop offset=".6" stop-color="#6f716c"/><stop offset="1" stop-color="#3a3b39"/></radialGradient>'
    +'<linearGradient id="'+k+'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".30"/><stop offset=".42" stop-color="#fff" stop-opacity=".05"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>'
    +'</defs>';
}
/* 軸の頭・0 点合わせのねじ・ガラスの映り込み(針の上に重なる物) */
function top(k){
  return '<circle cx="50" cy="50" r="3.6" fill="url(#'+k+'h)" stroke="#000" stroke-width=".3"/>'
    +'<circle cx="49.2" cy="49.1" r=".9" fill="#d8d9d4" fill-opacity=".55"/>'
    +'<circle cx="50" cy="88.6" r="2" fill="url(#'+k+'s)" stroke="#0c0d0c" stroke-width=".3"/><rect x="48.6" y="88.35" width="2.8" height=".5" fill="#1b1c1a" transform="rotate(25 50 88.6)"/>'
    +'<path d="M14 44 A36 36 0 0 1 44 14 L47 22 A28 28 0 0 0 22 47 Z" fill="url(#'+k+'g)"/>'
    +'<circle cx="50" cy="50" r="41.4" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width=".6"/>';
}
var dialRo=window.ResizeObserver?new ResizeObserver(function(es){
  es.forEach(function(e){
    var svg=e.target, d=svg&&svg._ppd; if(!d)return;
    var w=e.contentRect?e.contentRect.width:svg.clientWidth;
    d.vis=svg.getClientRects().length>0;   // 見えているかはここで覚え、毎フレーム測らない(2026-12-26)
    if(w<=0){d.hid=true;d.vel=0;var ix=live.indexOf(d);if(ix>=0)live.splice(ix,1);}
  });
}):null;
function fill(svg,o){
  if(typeof svg==="string")svg=document.getElementById(svg);
  if(!svg)return null;
  svg.setAttribute("viewBox","0 0 100 100");
  svg.innerHTML=body(o);
  svg._ppd={min:o.min||0,max:o.max,last:null,cur:null,vel:0,target:A0,hid:!(svg.getClientRects().length>0),ndl:svg.querySelector(".ppd-ndl")};
  if(dialRo)dialRo.observe(svg);
  return svg;
}
/* 針の動き: 実物の可動コイル形の計器と同じ 2 次の系(針の慣性・ばね・制動)。急に値が変わると 1 割ほど行き過ぎて振れ、1.5 秒ほどで落ち着く。
 *   a'' = ωn²(行き先 − a) − 2ζωn a'   ωn = 6 rad/s、ζ = 0.55(横長の指示計の js/needle.js と同じ)
 * 目盛りの両端に止めピン(当たると少し跳ね返る)。2026-12-07 ユーザーの指示「オーバーシュートして振れる感じも物理的に自然に」 */
/* 針を角度 a へ。縦の棒では、同じ割合の長さにする */
function turn(n,a){
  if(!MCR){n.setAttribute("transform","rotate("+a+" 50 50)");return}
  var h=2.92*Math.round(25*Math.max(0,Math.min(1,(a-A0)/SPAN)));   // LED の素子 25 個。1 個ずつ点く(2026-12-26)
  n.setAttribute("y",(91-h).toFixed(2)); n.setAttribute("height",h.toFixed(2));
}
var live=[], raf=0, lastT=0, WN=6.0, ZETA=0.55, REST=0.3;
function tick(t){
  var dt=lastT?Math.min(0.05,(t-lastT)/1000):0.016; lastT=t; var n=Math.max(1,Math.ceil(dt/0.004)), h=dt/n;
  live=live.filter(function(d){
    if(d.cur==null){d.cur=d.target;d.vel=0}
    for(var i=0;i<n;i++){
      d.vel+=(WN*WN*(d.target-d.cur)-2*(MCR?1:ZETA)*WN*d.vel)*h; d.cur+=d.vel*h;
      if(d.cur<A0){d.cur=A0;d.vel=-d.vel*REST} else if(d.cur>A0+SPAN){d.cur=A0+SPAN;d.vel=-d.vel*REST}   // 止めピン
    }
    var done=Math.abs(d.target-d.cur)<0.05&&Math.abs(d.vel)<0.2;
    if(done){d.cur=d.target;d.vel=0}
    var a=Math.round(d.cur*10)/10;
    if(a!==d.last){d.last=a;turn(d.ndl,a);}
    return !done;
  });
  raf=live.length?requestAnimationFrame(tick):0; if(!raf)lastT=0;
}
/* 見えているかの確かめ(getClientRects)は、盤を書き換えた後だと画面の配置を計算し直させて重い。
 * 呼ばれた順に覚えておき、今の処理(1 フレーム分の書き換え)の終わりにまとめて確かめてから、同じ順で当てはめる(軽量化。2026-12-12) */
var pend=[];
function set(svg,v){
  if(typeof svg==="string")svg=document.getElementById(svg);
  var d=svg&&svg._ppd; if(!d)return;
  var fr=(v-d.min)/(d.max-d.min); fr=isFinite(fr)?Math.max(0,Math.min(1,fr)):0;
  if(!pend.length)queueMicrotask(flush);
  pend.push(svg,d,A0+SPAN*fr);
}
function flush(){
  var p=pend,vis=new Map(),i; pend=[];
  for(i=0;i<p.length;i+=3)if(!vis.has(p[i]))vis.set(p[i],p[i+1].vis!=null?p[i+1].vis:p[i].getClientRects().length>0);
  for(i=0;i<p.length;i+=3)apply(p[i+1],p[i+2],vis.get(p[i]));
}
function apply(d,tg,vis){
  if(tg===d.target&&d.cur!=null){d.hid=!vis;return}
  d.target=tg;
  if(d.cur==null||document.hidden||!vis||d.hid){d.cur=tg;d.vel=0;d.hid=!vis;   /* 見えていない間と、見えるようになって最初の変化は、追いかけず現在値に合わせる(系統図を開いた瞬間に初期位置から動かないように) */d.last=Math.round(tg*10)/10;turn(d.ndl,d.last);return}
  d.hid=false;   // 最初と、見えない間は追いかけない
  if(live.indexOf(d)<0)live.push(d);
  if(!raf)raf=requestAnimationFrame(tick);
}
/* タブ切替直後の同期スナップ: 保留中の PPDial.set を即座に反映し、現在角度へアニメーションなしで合わせる */
function snap(root){
  var r=root||document, i;
  if(pend.length){
    var p=pend; pend=[];
    for(i=0;i<p.length;i+=3){
      var svg=p[i], d=p[i+1], tg=p[i+2], inR=(r===document||r.contains(svg));
      if(inR){d.hid=true;apply(d,tg,svg.getClientRects().length>0);}
      else apply(d,tg,svg.getClientRects().length>0);
    }
  }
  var svgs=r.querySelectorAll("svg");
  for(i=0;i<svgs.length;i++){
    var d=svgs[i]._ppd; if(!d)continue;
    var vis=svgs[i].getClientRects().length>0;
    if(dialRo)d.vis=vis;
    if(d.cur!=null){
      d.cur=d.target; d.vel=0; d.hid=!vis;
      d.last=Math.round(d.target*10)/10;
      if(d.ndl)turn(d.ndl,d.last);
    } else { d.hid=!vis; }
    var ix=live.indexOf(d); if(ix>=0)live.splice(ix,1);
  }
}
function syncFill(svg,needleId){
  if(typeof svg==="string")svg=document.getElementById(svg);
  if(!svg)return null;
  svg.setAttribute("viewBox","0 0 100 100");
  var h=syncBody(needleId);
  if(MCR)h=h.replace(/#f4f1e4|#e9e5d4|#d6d1bd/g,"#0b0e0b").replace(/#141414|#2a2a28/g,"#e6e4d8").replace(/#111\b|#151515/g,"#86ffc8").replace(/#5f9a4c/g,"#3fd37c").replace(/#d9dad5|#8d8f8a|#6c6e6a/g,"#2e302e");   // 表示器の黒に水色の目盛・黄緑の針
  svg.innerHTML=h;
  return svg;
}
/* 同期検定器の針を動かす(全号機)。実物は小さな誘導機で、針に重さがあり、周波数の差が大きいと針は追いつけずに止まる(1.5 Hz を超えると力が弱まり、2.5 Hz で無くなる)。
 *   a'' = k·ωn²·sin(位相 − a) − 2ζωn(a' − k·位相の速さ)   k = 追える度合い(0〜1)
 * 前は位相の数字をそのまま毎コマ写していて、昇速中・停止中は 1 秒に何十回転もする計算になり、針がでたらめに飛んでいた(2026-12-28 ユーザーの指摘「暴れてる」)。
 *   id: 針の g の id、ph: 位相[度]、slip: 発電機 − 系統の周波数[Hz]、t: 模擬時間[秒]、on: 計器に電気が来ているか(切なら力は無く、針はその場で止まる) */
var syn={};
function wrap(a){return a-360*Math.round(a/360)}
function sync(id,ph,slip,t,on){
  var n=document.getElementById(id); if(!n)return;
  var s=syn[id], now=performance.now();
  if(!s||s.n!==n)s=syn[id]={n:n,a:wrap(ph)||0,v:0,ph:ph,t:t,at:now,pv:0,k:0,first:true};
  var dr=(now-s.at)/1000, ds=t-s.t; if(dr<=0)return;
  if(ds>0&&ds<120){   // 位相の速さ[度/秒(画面の時間)]。1 コマの間に何回転もした分は、周波数の差から足す
    var ex=slip*360*ds, dp=ex+wrap(ph-s.ph-ex); if(!isFinite(dp))dp=0; s.pv+=(dp/dr-s.pv)*Math.min(1,dr*8);
  }else if(ds!==0)s.pv=0;
  var f=Math.max(Math.abs(slip)||0,Math.abs(s.pv)/360*.8);
  s.k=on===false||!isFinite(ph)?0:Math.max(0,Math.min(1,2.5-f)); s.ph=ph; s.t=t; s.at=now;
  var hid=!n.getClientRects().length;
  if(s.first||hid||dr>.5){if(s.first&&s.k<1)s.a=-128;s.first=false;s.v=0;if(s.k>=1)s.a=wrap(ph)}   // 電気が来ていない時は、最後に止まった所で休む。真上(同期)には置かない(2026-12-31)
    // 見えていない間は追いかけない
  else{var m=Math.max(1,Math.ceil(dr/.004)),h=dr/m,i,p0=ph-s.pv*dr;
    for(i=1;i<=m;i++){s.v+=(s.k*WN*WN*57.3*Math.sin((p0+s.pv*h*i-s.a)*Math.PI/180)-2*.8*WN*(s.v-s.k*s.pv))*h;s.a+=s.v*h}
    s.a=wrap(s.a)}
  var x=s.a.toFixed(1); if(x!==s.x){s.x=x;n.setAttribute("transform","rotate("+x+" 50 50)")}
}
window.PPDial={fill:fill,set:set,snap:snap,syncFill:syncFill,sync:sync};
})();
