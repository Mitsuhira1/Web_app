/* 見本(サンプル)専用。本番には入れない。
 * 1) 配管操作のタブ(主循環系の配管図。弁の四角をタップで開閉・流量計)
 * 2) AZ-5 のカバー(ちょうつがいで上に開く)
 * 3) Windows 7 風のウィンドウ(設定・マニュアル。ドラッグ・端で大きさ変更・最小化はタブの列の空き場所へ) */
(function(){
"use strict";
var $=function(q,r){return (r||document).querySelector(q)}, $$=function(q,r){return [].slice.call((r||document).querySelectorAll(q))};
var NS="http://www.w3.org/2000/svg";

/* ---------- 音(見本: 弁の四角=ピッ / ウィンドウの枠=マウスのクリック) ---------- */
var AC=null;
function ac(){if(!AC){try{AC=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}}return AC}
function beep(){var c=ac();if(!c)return;var o=c.createOscillator(),g=c.createGain();o.type="square";o.frequency.value=2350;
  g.gain.setValueAtTime(0,c.currentTime);g.gain.linearRampToValueAtTime(.07,c.currentTime+.004);g.gain.setValueAtTime(.07,c.currentTime+.07);g.gain.linearRampToValueAtTime(0,c.currentTime+.08);
  o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.09)}
function mouseClick(){var c=ac();if(!c)return;[0,.055].forEach(function(t0,i){var n=Math.floor(c.sampleRate*.012),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);
  for(var k=0;k<n;k++)d[k]=(Math.random()*2-1)*Math.pow(1-k/n,6);var s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();s.buffer=b;f.type="bandpass";f.frequency.value=i?3200:4200;f.Q.value=.9;g.gain.value=i?.18:.3;
  s.connect(f);f.connect(g);g.connect(c.destination);s.start(c.currentTime+t0)})}

/* ---------- panel-c.css の部品の決まりを配管操作のタブにも当てる(本番では panel-c.css のセレクタに #view-pipe を足す) ---------- */
fetch("css/panel-c.css").then(function(r){return r.text()}).then(function(t){
  var st=document.createElement("style");st.textContent=t.split("#aux-c)").join("#aux-c,#view-pipe)");document.head.appendChild(st);
});

/* =====================================================================
 * 1) 配管操作のタブ
 * ===================================================================== */
var W=980,H=630;
/* 盤の案: ?m=1 従来型の盤(鋼板にテープの配管・埋め込みランプ) / ?m=2 タイル式(モザイク盤) / ?m=3 タッチ操作の画面 */
var MS=+((location.search.match(/[?&]m=(\d)/)||[])[1]||1);
var V=(location.search.match(/[?&]v=([abc])/)||[])[1]||"a";   // 案 1 の 3 つの形(a: 灰緑・7 セグ / b: 線に縁・警報窓 / c: アイボリー・横長の指示計・赤緑のランプ)
var BG={1:(V==="c"?"#d3d0c1":"#b9c1b6"),2:"url(#mos2)",3:"#0c1722"}[MS], INK=MS===3?"#a9b7c4":"#1b1e1b", SEAM=V==="c"?"#a9a698":"#8d958a";
var EDGE=MS===1&&V==="b";
var C=MS===3?{steam:"#e0503c",mix:"#e59a3a",cool:"#3fa864",feed:"#b9d04a",eccs:"#3aa0d0"}:{steam:"#c0392b",mix:"#d6801f",cool:"#2c7a45",feed:"#7f9f1f",eccs:"#2672a0"};
var svg="", svgE="", gaps="", over="", overE="", arrows="", tiles="", ov=[];
function P(pts){return "M"+pts.map(function(p){return p[0]+" "+p[1]}).join(" L")}
var SEG=[];window.SMP_SEG=SEG;
var ARW=[];window.SMP_ARW=ARW;
function pipe(pts,c,w,top,arr){w=w||7;var d=P(pts);for(var q=1;q<pts.length;q++)SEG.push([pts[q-1][0],pts[q-1][1],pts[q][0],pts[q][1],w,SEG.length]);
  // 縁(案 b)と中身は別の層に描く: 先に全部の縁、その上に全部の中身 → 継ぎ目(T・L 字)で縁が配管を横切らない。
  // 端は square(線の幅の半分だけ延ばす)→ L 字の角・T 字の継ぎ目に段や欠けが出ない
  var e=EDGE?'<path d="'+d+'" stroke="#1b1e1b" stroke-width="'+(w+2)+'" fill="none" stroke-linejoin="miter" stroke-linecap="square"/>':'';
  var s='<path d="'+d+'" stroke="'+c+'" stroke-width="'+(MS===3?Math.max(3,w*.6):w)+'" fill="none" stroke-linejoin="miter" stroke-linecap="square"/>';
  // 流れの向き(盤に印刷した矢印)。arr = [[区間, 位置 0〜1], ...]
  if(MS===1)(arr||[]).forEach(function(a){var p0=pts[a[0]],p1=pts[a[0]+1],L=Math.hypot(p1[0]-p0[0],p1[1]-p0[1]),ux=(p1[0]-p0[0])/L,uy=(p1[1]-p0[1])/L;
    var mx=p0[0]+(p1[0]-p0[0])*a[1], my=p0[1]+(p1[1]-p0[1])*a[1], hw=w/2+3.2;
    var pt=function(f,g){return (mx+ux*f-uy*g).toFixed(1)+" "+(my+uy*f+ux*g).toFixed(1)};
    arrows+='<path d="M'+pt(5.5,0)+" L"+pt(-4.5,hw)+" L"+pt(-4.5,-hw)+' Z" fill="#1b1e1b"/>';
    ARW.push({x:mx,y:my,r:Math.max(hw,5.5)});});
  if(top){over+=s;overE+=e} else {svg+=s;svgE+=e}}
/* 配管が交わる所(つながっていない): 下の配管は切らずに通し、上を通る配管の両側に細い縁を引く(上を越えているように見せる)。
   dir = 上を通る配管の向き。
   2026-12-07 ユーザーの指示「配管の継ぎ目が途切れていたり輪郭が切れていたりする」: 前は下の配管に切れ目を入れていた */
function hop(x,y,dir,w){w=w||7;if(MS!==1)return;var h=w/2+.5, L=w/2+2.5;
  gaps+=dir==="h"?'<path d="M'+(x-L)+' '+(y-h)+' H'+(x+L)+' M'+(x-L)+' '+(y+h)+' H'+(x+L)+'" stroke="#1b1e1b" stroke-width="1"/>'
                 :'<path d="M'+(x-h)+' '+(y-L)+' V'+(y+L)+' M'+(x+h)+' '+(y-L)+' V'+(y+L)+'" stroke="#1b1e1b" stroke-width="1"/>'}
/* 弁の四角(タップで開閉)。dir = 配管の向き h/v。配管に沿った 2 つの三角 = 開(赤)、横切る 2 つ = 閉(緑) */
var VALVES={};
function valve(id,x,y,dir,st,ctl){
  VALVES[id]={id:id,pos:st==="o"?1:(st==="c"?0:st),target:null,dir:dir,ctl:!!ctl};
  var r=11, i=8.6;
  var T=[[-i,-i],[i,-i]], R=[[i,-i],[i,i]], B=[[i,i],[-i,i]], L=[[-i,i],[-i,-i]];
  function tri(a,cls){return '<path class="'+cls+'" d="M'+a[0][0]+' '+a[0][1]+' L'+a[1][0]+' '+a[1][1]+' L0 0 Z"/>'}
  var along=dir==="h"?[L,R]:[T,B], across=dir==="h"?[T,B]:[L,R];
  var act="";
  if(ctl){ // 調節弁: 配管と直角に駆動部(軸と傘)
    act=dir==="h"?'<path d="M0 -12 V-19" stroke="'+INK+'" stroke-width="1.6"/><path d="M-8 -19 A8 6 0 0 1 8 -19 Z" fill="none" stroke="'+INK+'" stroke-width="1.4"/>'
                 :'<path d="M-12 0 H-19" stroke="'+INK+'" stroke-width="1.6"/><path d="M-19 -8 A6 8 0 0 0 -19 8 Z" fill="none" stroke="'+INK+'" stroke-width="1.4"/>';
  }
  tiles+='<g class="vt" data-v="'+id+'" transform="translate('+x+' '+y+')">'+act
    +(MS===3?'<rect x="-'+r+'" y="-'+r+'" width="'+(2*r)+'" height="'+(2*r)+'" fill="'+BG+'" stroke="'+INK+'" stroke-width="1"/>'
           :'<rect x="-'+(r+1.5)+'" y="-'+(r+1.5)+'" width="'+(2*r+3)+'" height="'+(2*r+3)+'" fill="#4a4e49"/><rect x="-'+r+'" y="-'+r+'" width="'+(2*r)+'" height="'+(2*r)+'" fill="#151715"/>')   // 盤に埋め込んだランプ(枠は盤と同じ面)
    +'<g class="vt-cap">'
    +along.map(function(a){return tri(a,"lo")}).join("")+across.map(function(a){return tri(a,"lc")}).join("")
    +'<path d="M-'+i+' -'+i+' L'+i+' '+i+' M'+i+' -'+i+' L-'+i+' '+i+'" stroke="'+(MS===3?BG:"#151715")+'" stroke-width="1.6"/></g></g>';
}
function check(x,y,dir){ // 逆止弁(操作できない。記号だけ)
  var t=dir==="v"?'<path d="M-6 -5 L6 -5 L0 5 Z M-6 6 H6" fill="'+INK+'" stroke="'+INK+'" stroke-width="1.4"/>':'<path d="M-5 -6 L-5 6 L5 0 Z M6 -6 V6" fill="'+INK+'" stroke="'+INK+'" stroke-width="1.4"/>';
  over+='<g transform="translate('+x+' '+y+')"><rect x="-8" y="-8" width="16" height="16" fill="'+BG+'"/>'+t+'</g>';
}
function pump(x,y,n){
  over+='<g class="pmp" data-pn="'+n+'" transform="translate('+x+' '+y+')"><circle r="16" fill="'+BG+'" stroke="'+INK+'" stroke-width="2"/>'
   +'<path d="M-9 -6 L9 -6 L0 10 Z" fill="'+INK+'"/></g>';
}
function drum(x,y,w,h){
  over+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+(h/2)+'" fill="'+BG+'" stroke="'+INK+'" stroke-width="2"/>';
}
function tag(t,x,y,cls){ov.push('<span class="pv-tag '+(cls||"")+'" style="left:'+x+'px;top:'+y+'px">'+t+'</span>')}
function dig(key,unit,x,y,w,cells,ana){if(V==="c"&&ana){ov.push('<span class="strip pv-sm" style="left:'+x+'px;top:'+y+'px"><span class="bar"><i style="left:25%"></i><i style="left:50%"></i><i style="left:75%"></i><span class="rz" style="left:87.5%;right:0"></span><span class="mk" data-pvm="'+key+'" style="left:0%"></span></span><span class="sc"><b>0</b><b>8</b><small>×10³ '+unit+'</small></span></span>');return}if(MS===3){ov.push('<span class="pv-t" style="left:'+x+'px;top:'+y+'px"><span data-pv="'+key+'">0</span> <small>'+unit+'</small></span>');return}ov.push('<span class="dig pv-d" '+(cells?'data-cells="'+cells+'" ':'')+'style="left:'+x+'px;top:'+y+'px;width:'+w+'px"><span data-pv="'+key+'">0</span> <span class="unit">'+unit+'</span></span>')}
function stat(key,x,y){if(MS===3)return;if(V==="c"){ov.push('<span class="pv-lp" data-pvs="'+key+'" style="left:'+x+'px;top:'+(y+1)+'px"><i class="r"></i><i class="g"></i></span>');return}ov.push('<span class="stat pv-st" data-lens="am" data-pvs="'+key+'" style="left:'+x+'px;top:'+y+'px">運転</span>')}
function arrow(x,y,dir,c){ // 他の系統へ(配管の端)
  var p=dir==="l"?"M"+x+" "+y+" l9 -7 v14 Z":"M"+x+" "+y+" l-9 -7 v14 Z";
  over+='<path d="'+p+'" fill="'+c+'"/>';
}

/* ---- 主循環系(左右のループは対称) ---- */
var XF=14, XD1=32, XD2=44, XM=140;
var DR=[{x:46,n:1},{x:250,n:2},{x:584,n:3},{x:788,n:4}], DW=146, DY=86, DH=32;
var LOOP=[{s:30,e:420,pumps:[85,185,285,385],byp:42,core:484,rgk:[90,380],side:1},{s:560,e:950,pumps:[595,695,795,895],byp:938,core:496,rgk:[600,890],side:-1}];
var YSH=22, YFH=164, YSW=222, YSUC=270, YSV=298, YP=344, YCK=384, YDV=414, YPH=476, YRGK=508, YC0=528, YC1=610;
// 主蒸気の母管 → 主蒸気・タービン系へ
pipe([[DR[0].x+DW/2,YSH],[968,YSH]],C.steam,8,false,[[0,.5]]); arrow(976,YSH,"r",C.steam);
// 給水の母管 ← 復水・給水系から
pipe([[8,YFH],[DR[3].x+XF,YFH]],C.feed,6,true,[[0,(220-8)/(DR[3].x+XF-8)],[0,(520-8)/(DR[3].x+XF-8)]]); arrow(4,YFH,"l",C.feed); tag("給水から",6,YFH+8); tag("タービンへ",912,YSH+8);
DR.forEach(function(d,i){
  var cx=d.x+DW/2;
  pipe([[cx,DY],[cx,YSH]],C.steam,7);                         // 蒸気の出口
  pipe([[d.x+XF,YFH],[d.x+XF,DY+DH]],C.feed,5,true);           // 給水(給水調節弁)
  valve("RPK-"+d.n,d.x+XF,YFH-26,"v",.62,true);
  pipe([[d.x+XD1,DY+DH],[d.x+XD1,YSUC]],C.cool,6,false,[[0,.8]]);             // 降水管(各 12 本を 2 本で)
  pipe([[d.x+XD2,DY+DH],[d.x+XD2,YSUC]],C.cool,6,false,[[0,.92]]);
  if(d.x+XD2<DR[3].x+XF){hop(d.x+XD1,YFH,"h",6);hop(d.x+XD2,YFH,"h",6)}
  // 気水混合(炉心から上がってくる管)の入口(分離器の端の下)
  pipe([[d.x+XM,YSW],[d.x+XM,DY+DH]],C.mix,6,true,[[0,.21]]); if(d.x+XM<DR[3].x+XF)hop(d.x+XM,YFH,"v",6);
  drum(d.x,DY,DW,DH);
  tag("DS-"+d.n,d.x+DW/2-19,DY+8,"eq");
  tag("PI-20"+d.n,d.x+1,36); dig("p"+d.n,"MPa",d.x+0,50,64,3);
  tag("LI-20"+d.n,cx+8,36); dig("l"+d.n,"mm",cx+7,50,64,4);
  tag("FI-31"+d.n,d.x+51,YFH+8); dig("f"+d.n,"t/h",d.x+50,YFH+22,74,5,1);
});
LOOP.forEach(function(L,k){
  // 気水混合: 炉心の上 → 左右のドラムの下
  var d1=DR[k*2], d2=DR[k*2+1], x1=d1.x+XM, x2=d2.x+XM;
  pipe([[L.core,YC0],[L.core,YSW],[k?x2:x1,YSW]],C.mix,6,true,[[0,k?.62:.5],[1,k?(540-L.core)/(x2-L.core):(L.core-440)/(L.core-x1)]]);
  [d1,d2].forEach(function(d){var a=Math.min(L.core,k?x2:x1),b=Math.max(L.core,k?x2:x1);[XD1,XD2].forEach(function(o){if(d.x+o>a&&d.x+o<b)hop(d.x+o,YSW,"h",6)})});
  pipe([[L.s,YSUC],[L.e,YSUC]],C.cool,9);                     // 吸込み母管
  pipe([[L.s,YPH],[L.e,YPH]],C.cool,9);                       // 吐出し母管
  pipe([[L.byp,YSUC],[L.byp,YPH]],C.cool,5);                  // バイパス
  valve("BYP-"+(k+1),L.byp,(YSUC+YPH)/2,"v","c");
  L.pumps.forEach(function(x,j){
    var n=k*4+j+1;
    pipe([[x,YSUC],[x,YPH]],C.cool,7);
    valve("SV-"+n,x,YSV,"v",(n===4||n===8)?"o":"o");
    pump(x,YP,n);
    check(x,YCK,"v");
    valve("DV-"+n,x,YDV,"v",(n===4||n===8)?"c":"o");
    var PW=80, sd=L.side, lx=sd>0?x+21:x-21-48, wx=sd>0?x+10:x-10-PW;
    tag("MCP-"+n,lx,YP-21,"eq"); stat("m"+n,sd>0?x+21:x-55,YP-3);
    tag("FI-1"+(n<10?"0":"")+n,sd>0?wx+1:wx+PW-41,YDV+14); dig("q"+n,"t/h",wx,YDV+29,72,5,1);
  });
  // 分配母管(RGK ×22)へ
  var r0=L.rgk[0], r1=L.rgk[1];
  [r0+60,r1-60].forEach(function(x){pipe([[x,YPH],[x,YRGK]],C.cool,6);check(x,YPH+15,"v")});
  over+='<rect x="'+r0+'" y="'+YRGK+'" width="'+(r1-r0)+'" height="22" fill="'+BG+'" stroke="'+INK+'" stroke-width="2"/>';
  tag("RGK ×22",(r0+r1)/2-30,YRGK+3,"eq");
  // 分配母管 → 炉心の下(下部水連絡管)
  var xm=k?r0+40:r1-40, xc=k?566:394;
  pipe([[xm,YRGK+22],[xm,YC1-14],[xc,YC1-14]],C.cool,6,false,[[0,.5]]);
  // ECCS(急速注入)→ 分配母管
  if(k===0){pipe([[8,YRGK+11],[r0,YRGK+11]],C.eccs,5);arrow(4,YRGK+11,"l",C.eccs);tag("ECCS から",6,YRGK+26);valve("ECCS-1",30,YRGK+11,"h","c");check(56,YRGK+11,"h")}
  else{pipe([[r1,YRGK+11],[972,YRGK+11]],C.eccs,5);arrow(976,YRGK+11,"r",C.eccs);tag("ECCS から",918,YRGK+26);valve("ECCS-2",950,YRGK+11,"h","c");check(924,YRGK+11,"h")}
});
// 炉心(黒鉛の積み上げとチャンネル)
(function(){
  var x0=394,x1=566,y0=YC0,y1=YC1; var g='<g><rect x="'+x0+'" y="'+y0+'" width="'+(x1-x0)+'" height="'+(y1-y0)+'" fill="'+BG+'" stroke="'+INK+'" stroke-width="2"/>';
  for(var x=x0+12;x<x1-6;x+=9.4)g+='<line x1="'+x+'" y1="'+(y0+6)+'" x2="'+x+'" y2="'+(y1-6)+'" stroke="'+INK+'" stroke-width=".8" stroke-opacity=".55"/>';
  over+=g+'</g>';
  tag("R-401",(x0+x1)/2-21,y0+10,"eq");
  dig("nmw","MWt",(x0+x1)/2-46,y0+34,92,5);
})();

function buildPipe(){
  var v=$("#view-pipe"); if(!v)return; v.classList.add("m"+MS,"v"+V);
  v.innerHTML='<div class="pv-top"><div class="pv-pages">'
    +['主循環','主蒸気・タービン','復水・給水','非常用炉心冷却','停止時冷却・浄化'].map(function(t,i){return '<button class="'+(i?"":"sel")+'">'+t+'</button>'}).join("")
    +'</div><div class="pv-leg">'+[["steam","蒸気"],["mix","気水混合"],["cool","冷却材"],["feed","給水"],["eccs","ECCS"]].map(function(a){return '<span><i style="background:'+C[a[0]]+'"></i>'+a[1]+'</span>'}).join("")+(V==="c"?'<span><i class="lp" style="background:#ff5236"></i>運転</span><span><i class="lp" style="background:#54ec72"></i>停止</span>':"")+'</div></div>'
    +'<div class="pv-body"><div id="pvMimic" style="width:'+W+'px;height:'+H+'px">'
    +'<svg width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'"><defs>'
    +'<pattern id="mos2" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#c9cbc1"/><path d="M0 11.6 H12 M11.6 0 V12" stroke="#8f9289" stroke-width=".8"/></pattern>'
    +'<pattern id="mos" width="12" height="12" patternUnits="userSpaceOnUse"><rect width="12" height="12" fill="#6b706a"/><rect x=".5" y=".5" width="11" height="11" fill="#70756e"/><path d="M0 11.5 H12 M11.5 0 V12" stroke="#5d625c" stroke-width="1"/><path d="M.5 .5 H11 M.5 .5 V11" stroke="#7a7f78" stroke-width=".6"/></pattern>'
    +'<linearGradient id="bez" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b3d3b"/><stop offset="1" stop-color="#1a1b1a"/></linearGradient>'
    +'<linearGradient id="gls" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity=".04"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient>'
    +'<radialGradient id="pmp" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#d9dbd5"/><stop offset=".55" stop-color="#9a9d96"/><stop offset="1" stop-color="#5b5e58"/></radialGradient>'
    +'<linearGradient id="drm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9ccc4"/><stop offset=".35" stop-color="#e3e5de"/><stop offset=".6" stop-color="#a7aaa2"/><stop offset="1" stop-color="#6c6f68"/></linearGradient>'
    +'<linearGradient id="gra" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4d49"/><stop offset="1" stop-color="#363936"/></linearGradient>'
    +'</defs><rect width="'+W+'" height="'+H+'" fill="'+BG+'"/>'+(MS===1?[245,490,735].map(function(x){return '<path d="M'+x+' 0 V'+H+'" stroke="'+SEAM+'" stroke-width="1"/>'}).join("")
      +[0,245,490,735,980].map(function(x){return [x-7,x+7].filter(function(q){return q>0&&q<W}).map(function(q){return [7,H-7].map(function(y){return '<g transform="translate('+q+' '+y+')"><circle r="2.6" fill="'+SEAM+'"/><path d="M-1.8 0 H1.8" stroke="#5d625a" stroke-width=".8" transform="rotate('+((q*7+y)%180)+')"/></g>'}).join("")}).join("")}).join(""):"")+svgE+svg+overE+over+gaps+arrows+tiles+'</svg>'
    +ov.join("")+'</div>'
    +'<div class="pv-side">'
    +(MS===1&&V==="b"?'<div class="panel"><div class="pttl"><span class="mp">警報</span> <span class="tagplate">31-11</span></div><div class="pv-ann">'
      +["MCP<br>流量低","MCP<br>トリップ","分離器<br>水位低","分離器<br>水位高","分離器<br>圧力高","給水<br>流量低"].map(function(t,i){return '<div class="tile" data-tile="PV'+i+'">'+t+'</div>'}).join("")+'</div></div>':"")
    +'<div class="panel"><div class="pttl"><span class="mp">流量</span> <span class="tagplate">31-21</span></div><div class="pv-dials">'
    +[["dl","主循環 左","t/h"],["dr","主循環 右","t/h"],["df","給水","t/h"],["ds","蒸気","t/h"]].map(function(a){return '<div class="pv-dl"><span class="lab">'+a[1]+'</span><svg id="pvD_'+a[0]+'"></svg><span class="dig" data-cells="6"><span data-pv="'+a[0]+'">0</span> <span class="unit">'+a[2]+'</span></span></div>'}).join("")
    +'</div></div>'
    +'<div class="panel"><div class="pttl"><span class="mp">給水調節弁</span> <span class="tagplate">35-11</span></div>'
    +[1,2,3,4].map(function(n){return '<div class="pv-cv"><span class="pn">RPK-'+n+'</span><span class="dig" data-cells="4"><span data-pv="rpk'+n+'">62</span> <span class="unit">%</span></span><button data-cv="'+n+'" data-dir="1">開</button><button data-cv="'+n+'" data-dir="-1">閉</button></div>'}).join("")
    +'</div></div></div>';
  PPDial.fill("pvD_dl",{max:25000,major:5000,minor:5,div:1000,unit:"t/h"});
  PPDial.fill("pvD_dr",{max:25000,major:5000,minor:5,div:1000,unit:"t/h"});
  PPDial.fill("pvD_df",{max:8000,major:2000,minor:5,div:1000,unit:"t/h"});
  PPDial.fill("pvD_ds",{max:8000,major:2000,minor:5,div:1000,unit:"t/h"});
  Object.keys(VALVES).forEach(paint);
  v.addEventListener("click",function(e){
    var t=e.target.closest(".vt"); if(!t)return;
    beep(); var V=VALVES[t.dataset.v]; if(V.ctl)return;   // 調節弁は右の「開」「閉」で動かす(押している間だけ動く)
    var goal=(V.target!=null?V.target:V.pos)>=.5?0:1; V.target=goal; paint(V.id);
  });
  // 調節弁: 押している間だけ動く
  var hold=null;
  v.addEventListener("pointerdown",function(e){var b=e.target.closest("[data-cv]");if(!b)return;hold={v:VALVES["RPK-"+b.dataset.cv],d:+b.dataset.dir}});
  window.addEventListener("pointerup",function(){hold=null});
  var lt=0;(function loop(t){var dt=lt?Math.min(.1,(t-lt)/1000):0;lt=t;
    Object.keys(VALVES).forEach(function(k){var V=VALVES[k];
      if(V.target!=null){var sp=1/6;V.pos+=Math.sign(V.target-V.pos)*sp*dt;if(Math.abs(V.target-V.pos)<sp*dt){V.pos=V.target;V.target=null}paint(k)}});
    if(hold){hold.v.pos=Math.max(0,Math.min(1,hold.v.pos+hold.d*dt/20));paint(hold.v.id)}
    requestAnimationFrame(loop)})(0);
}
var lastCls={};
function paint(id){
  var V=VALVES[id], g=$('.vt[data-v="'+id+'"]'); if(!g)return;
  var o=V.pos>.98, c=V.pos<.02, cls;
  if(V.target!=null) cls=V.target?"go-o":"go-c";     // 動いている間: 行き先の色が点滅
  else cls=o?"is-o":(c?"is-c":"is-m");                 // 途中で止まっている: 両方点く
  if(lastCls[id]!==cls){g.setAttribute("class","vt "+cls);lastCls[id]=cls}
  if(V.ctl){var e=$('[data-pv="rpk'+id.slice(4)+'"]');if(e){var s=String(Math.round(V.pos*100));if(e.textContent!==s)e.textContent=s}}
}
window.SMP_trip=function(n){TRIP[n]=!TRIP[n]};var TRIP={};
function fmt(v){return Math.round(v).toLocaleString("en-US")}
function setv(k,s){$$('[data-pv="'+k+'"]').forEach(function(e){if(e.textContent!==s)e.textContent=s})}
/* 揺らぎ(js/fluct.js と同じ考え): ポンプ・ドラムごとに別の揺れ。模擬時間で進む */
var NZ={}, lastT=null, QF={};
function gauss(){var u=1-Math.random(),v=Math.random();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}
function nz(k,sd,tau,dt){var x=NZ[k]||0;if(dt>0){var a=Math.exp(-dt/tau);x=x*a+Math.sqrt(1-a*a)*gauss()}NZ[k]=x;return x*sd}
function upd(){
  var sn=window.PPSHooks&&PPSHooks.getSnapshot(); if(!sn)return; var s=sn.state, pumps=sn.ui.pumps||[];
  var dt=lastT==null?0:Math.max(0,Math.min(60,s.t-lastT)); lastT=s.t;
  var fr=s.flowFrac||0, run=pumps.filter(Boolean).length||6;
  var each=fr*37500/run, loopQ=[0,0];
  for(var n=1;n<=8;n++){
    var on=n!==4&&n!==8&&!TRIP[n];            // 見本: 各ループ 3 台運転・1 台予備(実機と同じ)
    // ポンプの流量: 止めると惰性で下がり(τ 8 秒)、起こすと数秒で上がる(τ 3 秒)。乱流の揺らぎ 0.5 %
    var tg=on?each*(1+((n*37)%7-3)*.004):0, q0=QF[n]==null?tg:QF[n], tau=tg<q0?8:3;
    var q=QF[n]=tg+(q0-tg)*Math.exp(-dt/tau); var qm=Math.max(0,q*(1+nz("q"+n,.005,1,dt)+nz("Q"+n,.003,15,dt)));
    loopQ[n<=4?0:1]+=qm;
    setv("q"+n,fmt(qm)); var st=$('[data-pvs="m'+n+'"]'); if(st)st.classList.toggle("on",on); var pg=$('.pmp[data-pn="'+n+'"]'); if(pg)pg.classList.toggle("run",on);
    var sm=$('[data-pvm="q'+n+'"]'); if(sm)sm.style.left=Math.min(100,qm/8000*100).toFixed(1)+"%";
  }
  var steam=(s.thermalMW||0)/3200*5800, feed=steam;
  for(var d=1;d<=4;d++){
    var fd=feed/4*(1+(d-2.5)*.006)*(1+nz("f"+d,.006,1,dt)+nz("F"+d,.004,10,dt));
    setv("p"+d,((s.drumPressureMPa||0)+nz("p"+d,.003,1.5,dt)).toFixed(2));
    setv("l"+d,String(Math.round((s.drumLevelIndicated||0)*100+(d-2.5)*6+nz("l"+d,1.5,1.5,dt)+nz("L"+d,2.5,10,dt))));
    setv("f"+d,fmt(fd));var fm=$('[data-pvm="f'+d+'"]');if(fm)fm.style.left=Math.min(100,fd/8000*100).toFixed(1)+"%";
  }
  setv("nmw",fmt(s.thermalMW||0));
  setv("dl",fmt(loopQ[0]));setv("dr",fmt(loopQ[1]));setv("df",fmt(feed));setv("ds",fmt(steam));
  PPDial.set("pvD_dl",loopQ[0]);PPDial.set("pvD_dr",loopQ[1]);PPDial.set("pvD_df",feed);PPDial.set("pvD_ds",steam);
}

/* =====================================================================
 * 2) AZ-5 のカバー
 * ===================================================================== */
function az(){
  var cov=$("#azCover"), g=$("#azGuard"); if(!cov)return;
  cov.addEventListener("click",function(e){e.stopPropagation();
    if(g.classList.contains("opening")||g.classList.contains("closing"))return;
    var was=g.classList.contains("open"); g.classList.remove("open"); g.classList.add(was?"closing":"opening");
    cov.addEventListener("animationend",function f(){cov.removeEventListener("animationend",f);g.classList.remove("opening","closing");if(!was)g.classList.add("open")});
    var c=ac();if(c){var o=c.createOscillator(),gg=c.createGain();o.type="triangle";o.frequency.value=180;gg.gain.setValueAtTime(.2,c.currentTime);gg.gain.exponentialRampToValueAtTime(.001,c.currentTime+.09);o.connect(gg);gg.connect(c.destination);o.start();o.stop(c.currentTime+.1)}});
  // カバーが閉じている間は AZ-5 を押せない(実物と同じ。カバーの上から押しても届かない)
  document.addEventListener("click",function(e){if(e.target.closest("#azBtnC")&&!g.classList.contains("open")){e.stopImmediatePropagation();e.preventDefault()}},true);
}

/* =====================================================================
 * 3) Windows 7 風のウィンドウ
 * ===================================================================== */
var wins=[], zTop=500, host=null;
function stageRect(){return $("#simStage").getBoundingClientRect()}
function Win(o){
  var w=document.createElement("div"); w.className="w7"; w.style.cssText="left:"+o.x+"px;top:"+o.y+"px;width:"+o.w+"px;height:"+o.h+"px";
  w.innerHTML='<div class="w7-frame"><div class="w7-tb"><span class="w7-ic">'+o.icon+'</span><span class="w7-tt">'+o.title+'</span>'
    +'<span class="w7-cap"><b class="w7-min" title="最小化"><i></i></b><b class="w7-max" title="最大化"><i></i></b><b class="w7-cls" title="閉じる"><i></i></b></span></div>'
    +'<div class="w7-client">'+o.body+'</div></div>'
    +['n','s','e','w','ne','nw','se','sw'].map(function(d){return '<div class="w7-rs w7-'+d+'" data-rs="'+d+'"></div>'}).join("");
  host.appendChild(w);
  var me={el:w,title:o.title,icon:o.icon,min:false,max:false,tab:null};
  wins.push(me); front(me);
  w.addEventListener("pointerdown",function(e){front(me); if(e.target.closest(".w7-tb,.w7-rs,.w7-cap b"))mouseClick()},true);
  // 動かす(タイトルの帯)
  $(".w7-tb",w).addEventListener("pointerdown",function(e){
    if(e.target.closest(".w7-cap")||me.max)return; e.preventDefault();
    var sx=e.clientX,sy=e.clientY,ox=w.offsetLeft,oy=w.offsetTop,k=scale();
    drag(e,function(ev){w.style.left=(ox+(ev.clientX-sx)/k)+"px";w.style.top=Math.max(0,oy+(ev.clientY-sy)/k)+"px"});
  });
  $(".w7-tb",w).addEventListener("dblclick",function(e){if(!e.target.closest(".w7-cap"))toggleMax(me)});
  // 大きさを変える(縁・角)
  $$(".w7-rs",w).forEach(function(h){h.addEventListener("pointerdown",function(e){
    if(me.max)return; e.preventDefault(); var d=h.dataset.rs,sx=e.clientX,sy=e.clientY,k=scale();
    var r={x:w.offsetLeft,y:w.offsetTop,w:w.offsetWidth,h:w.offsetHeight},MW=o.minW||260,MH=o.minH||160;
    drag(e,function(ev){var dx=(ev.clientX-sx)/k,dy=(ev.clientY-sy)/k,x=r.x,y=r.y,ww=r.w,hh=r.h;
      if(d.indexOf("e")>=0)ww=Math.max(MW,r.w+dx);
      if(d.indexOf("s")>=0)hh=Math.max(MH,r.h+dy);
      if(d.indexOf("w")>=0){ww=Math.max(MW,r.w-dx);x=r.x+r.w-ww}
      if(d.indexOf("n")>=0){hh=Math.max(MH,r.h-dy);y=r.y+r.h-hh}
      w.style.cssText="left:"+x+"px;top:"+y+"px;width:"+ww+"px;height:"+hh+"px;z-index:"+w.style.zIndex});
  })});
  $(".w7-min",w).addEventListener("click",function(){minimize(me)});
  $(".w7-max",w).addEventListener("click",function(){toggleMax(me)});
  $(".w7-cls",w).addEventListener("click",function(){close(me)});
  return me;
}
function scale(){var r=$("#app").getBoundingClientRect();return r.width/$("#app").offsetWidth||1}
function drag(e,mv){var up=function(){window.removeEventListener("pointermove",mv);window.removeEventListener("pointerup",up)};window.addEventListener("pointermove",mv);window.addEventListener("pointerup",up)}
function front(me){me.el.style.zIndex=++zTop;wins.forEach(function(x){x.el.classList.toggle("w7-act",x===me)})}
function toggleMax(me){me.max=!me.max;me.el.classList.toggle("w7-maxd",me.max)}
function close(me){me.el.remove();if(me.tab)me.tab.remove();wins=wins.filter(function(x){return x!==me})}
function minimize(me){
  me.min=true; me.el.classList.add("w7-hid");
  var t=document.createElement("button"); t.className="w7-task"; t.innerHTML='<span class="w7-ic">'+me.icon+'</span><span>'+me.title+'</span>';
  t.addEventListener("click",function(){mouseClick();me.min=false;me.el.classList.remove("w7-hid");t.remove();me.tab=null;front(me)});
  $("#w7Tasks").appendChild(t); me.tab=t;
}
var IC_SET='<svg viewBox="0 0 16 16" width="16" height="16"><circle cx="8" cy="8" r="6.2" fill="#8a96a6" stroke="#3d4654"/><circle cx="8" cy="8" r="2.4" fill="#e9eef5" stroke="#3d4654"/></svg>';
var IC_MAN='<svg viewBox="0 0 16 16" width="16" height="16"><path d="M2.5 2.5 h7 l3.5 3.5 v8 h-10.5 Z" fill="#fff" stroke="#4a5f80"/><path d="M4.5 7 h6 M4.5 9 h6 M4.5 11 h4.5" stroke="#4a78b8"/></svg>';
function settingsBody(){
  function rad(name,arr,sel){return arr.map(function(a,i){return '<label class="w7r"><input type="radio" name="'+name+'"'+(i===sel?" checked":"")+'><i></i>'+a+'</label>'}).join("")}
  function sel(arr){return '<span class="w7sel"><select>'+arr.map(function(a){return "<option>"+a+"</option>"}).join("")+'</select></span>'}
  var L=["日本語","English","Русский"];
  return '<div class="w7-pad">'
   +'<fieldset><legend>模擬</legend><div class="w7row"><span class="w7l">模擬速度</span>'+rad("spd",["停止","×1","×5","×20"],2)+'</div>'
   +'<div class="w7row"><span class="w7l">燃焼計算</span><label class="w7c"><input type="checkbox" checked><i></i>する</label></div>'
   +'<div class="w7row"><span class="w7l">故障</span><label class="w7c"><input type="checkbox" checked><i></i>起こす</label></div></fieldset>'
   +'<fieldset><legend>言語</legend><div class="w7row"><span class="w7l">操作盤の表記</span>'+sel(L)+'</div>'
   +'<div class="w7row"><span class="w7l">読み上げ音声</span>'+sel(L)+'</div></fieldset>'
   +'<fieldset><legend>音</legend><div class="w7row"><span class="w7l">音量</span><span class="w7trk"><span class="w7trk-l"></span><span class="w7trk-t" style="left:66.6%"></span><span class="w7trk-k">'+[0,1,2,3].map(function(i){return '<u style="left:'+(i*33.3)+'%"></u>'}).join("")+'</span></span></div></fieldset>'
   +'<fieldset><legend>プラント・初期条件</legend><div class="w7row"><span class="w7l">プラント</span>'+sel(["1号機 RBMK-1000","2号機 PWR","3号機 BWR","4号機 汽力","5号機 GTCC","6号機 揚水式水力"])+'</div>'
   +'<div class="w7row"><span class="w7l">初期条件</span>'+sel(["IC-01 定格","IC-02 低出力","IC-03 冷態停止"])+'<button class="w7b">この条件で始める</button></div></fieldset>'
   +'</div><div class="w7-foot"><button class="w7b">閉じる</button></div>';
}
function manualBody(){
  var html="";
  try{html=PPSManuals.renderUnitHTML("rbmk","ja")}catch(e){html="<p>—</p>"}
  return '<div class="w7-tool"><span>ファイル(<u>F</u>)</span><span>表示(<u>V</u>)</span><span>移動(<u>G</u>)</span></div>'
   +'<div class="w7-split"><div class="w7-nav"><div class="w7-tree"><b>▾ 1号機 RBMK-1000</b><i class="sel">概要・仕様</i><i>初期条件</i><i>操作の説明</i><i>起動の手順</i><i>保護・警報</i><i>緊急時の操作</i><i>運転のこつ</i></div></div>'
   +'<div class="w7-doc">'+html+'</div></div>';
}
function windows(){
  host=document.createElement("div"); host.id="w7host"; $("#app").appendChild(host);
  var tk=document.createElement("div"); tk.id="w7Tasks"; $("#tabs .sp").after(tk);
  // 上の帯の「設定」「マニュアル」: 何度押しても同じウィンドウを前に出す(同時に複数を開ける)
  var gear=$("#gearBtn"); var g2=gear.cloneNode(true); gear.replaceWith(g2);
  var setW=null, manW=null;
  g2.addEventListener("click",function(e){e.stopPropagation(); if(!setW||!setW.el.isConnected)setW=Win({title:"設定",icon:IC_SET,x:790,y:96,w:470,h:452,minW:420,minH:300,body:settingsBody()}); else {if(setW.min)setW.tab.click(); front(setW)}});
  window.SMP_openManual=function(){manW=Win({title:"運転マニュアル — 詳細説明",icon:IC_MAN,x:150,y:70,w:640,h:520,minW:420,minH:260,body:manualBody()});return manW};
  window.SMP_openQuick=function(){return Win({title:"運転マニュアル — クイックスタート",icon:IC_MAN,x:300,y:140,w:520,h:380,body:'<div class="w7-pad">…</div>'})};
  window.SMP_min=minimize; window.SMP_wins=function(){return wins};
  document.addEventListener("click",function(e){if(!e.target.closest("#manualBtn"))return;e.stopImmediatePropagation();e.preventDefault();
    if(!manW||!manW.el.isConnected)SMP_openManual(); else {if(manW.min)manW.tab.click(); front(manW)}},true);
}

function legend(){
  if(!/legend/.test(location.search))return; $("#tabPipe").click();
  var cell=function(cls,dir){var i=8.6,r=11,T=[[-i,-i],[i,-i]],Rr=[[i,-i],[i,i]],B=[[i,i],[-i,i]],L=[[-i,i],[-i,-i]];
    var tri=function(a,c){return '<path class="'+c+'" d="M'+a[0][0]+' '+a[0][1]+' L'+a[1][0]+' '+a[1][1]+' L0 0 Z"/>'};
    var al=dir==="h"?[L,Rr]:[T,B],ac=dir==="h"?[T,B]:[L,Rr];
    var pipeD=dir==="h"?"M-34 0 H34":"M0 -34 V34";
    return '<svg width="120" height="120" viewBox="-37 -37 74 74"><rect x="-37" y="-37" width="74" height="74" fill="#b9c1b6"/>'
      +'<path d="'+pipeD+'" stroke="#2c7a45" stroke-width="7" fill="none"/>'
      +'<g class="vt '+cls+'"><rect x="-11" y="-11" width="22" height="22" fill="#151715"/>'
      +al.map(function(a){return tri(a,"lo")}).join("")+ac.map(function(a){return tri(a,"lc")}).join("")
      +'<path d="M-8.6 -8.6 L8.6 8.6 M8.6 -8.6 L-8.6 8.6" stroke="#151715" stroke-width="1.6"/></g></svg>'};
  var st=[["is-o","全開"],["is-c","全閉"],["go-o","開いている途中(行き先が点滅)"],["is-m","途中で止まっている"]];
  var row=function(conv,name){return '<div class="lg-row '+conv+'"><div class="lg-h">'+name+'</div>'+st.map(function(a){return '<div class="lg-c">'+cell(a[0],"h")+'<span>'+a[1]+'</span></div>'}).join("")+'</div>'};
  var d=document.createElement("div");d.id="lgCard";
  d.innerHTML='<div id="pvMimic" class="lg"><svg width="0" height="0" style="position:absolute">'+$("#pvMimic defs").outerHTML+'</svg>'
    +row("","A 案: 開=赤・閉=緑(盤のほかの所と同じ。おすすめ)")+row("convB","B 案: 開=緑・閉=赤(ご記憶の方式)")
    +'<div class="lg-row"><div class="lg-h">縦の配管(開)</div><div class="lg-c">'+cell("is-o","v")+'<span>配管に沿った 2 つが点く</span></div></div></div>';
  document.body.appendChild(d);
}
function cursor(){
  if(!/cursor/.test(location.search))return; var c=document.createElement("div");c.id="fakeCur";
  c.innerHTML='<svg width="18" height="26" viewBox="0 0 18 26"><path d="M1 1 L1 20 L5.5 15.5 L9 24 L12 22.6 L8.6 14.4 L15 14.4 Z" fill="#fff" stroke="#000" stroke-width="1.3" stroke-linejoin="round"/></svg>';
  document.body.appendChild(c); window.addEventListener("pointermove",function(e){c.style.transform="translate("+e.clientX+"px,"+e.clientY+"px)"},true);
}
function start(){buildPipe();az();windows();legend();cursor();setInterval(upd,250);upd()}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else setTimeout(start,0);
})();
