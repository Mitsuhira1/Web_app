/* =====================================================================
 * 7セグメント表示モジュール（SVG セグメント描画方式）
 *
 * 方式: フォント方式（旧 DSEG）は廃止。各数値を、六角形セグメントの
 * SVG ポリゴンで実描画する。単体見本（unified/index.html ほか9ファイル）
 * で検証済みのレンダラを、webapp のモジュール構成に合わせて移植したもの。
 *
 * 仕様（ユーザーの作り直し指示の要点）:
 *   - 小数点は独立セルの丸ドット（前の桁に付着させない）
 *   - コロンは独立セルの上下2ドット、カンマはドット＋尾
 *   - マイナスは中央セグメントのみ
 *   - 消灯セグメントは薄いゴースト（fill-opacity 0.09）で描く
 *   - 桁セルは固定幅で、値が変わっても桁位置は動かない
 *   - タグ等の識別子（PIC-201、AZ-5 等）は変換せずテキストのまま残す
 *
 * 動作: .num/.dig 要素を走査して数値ランを SVG に置換する。
 * 値の更新は MutationObserver で検出して再描画する。
 * 軽量化(2026-12-26): 1 つの値は「点いた所」「消えた所」の 2 本の path だけで描く(前は 1 桁ごとに 7 つの use)。
 * 一度数字にした要素は、次に textContent / innerHTML で書かれた時に作り直さず、変わった path と読み上げ用の字だけを書き換える
 * (patch。作り直すと、CSS の :has() のために値が 1 つ変わるたびに盤全体の見た目が計算し直されていた)。
 * ページごとの違いは、このファイルより先に window.PPSegCfg で渡す(8〜10号機):
 *   sel … 数字にする要素、sel2 … 警報の表の中を除いて数字にする要素、svg:false … 図の <text> は扱わない、
 *   dash:false … 数字の無い「---」はそのまま、rej … 数字にしない子、bySel … 桁数を sel の要素ごとに覚える
 * 系統図の SVG <text> はオーバーレイ層で描画し、元テキストは隠す
 * （.seg7src）。言語切替からは data-nolang で除外される。
 * window.PPSeg.apply() は互換用 API（全走査を実行する）。
 * ===================================================================== */
/* ==== SEG7: true 7-segment rendering with SVG segment polygons (replaces font-based digits) ==== */
(function(){
"use strict";
var NS="http://www.w3.org/2000/svg";
var CFG=window.PPSegCfg||{}, ALM=",table.alm td,.almhist td,#almHistBody td";
var SEL=CFG.sel||".num,.dig", MAIN=CFG.sel2?SEL:null, REJ=CFG.rej||("small,.unit,.seg7,.seg7sr,script,style"+(CFG.sel?"":ALM));
if(CFG.sel2)SEL+=","+CFG.sel2;
/* segment geometry: digit cell 10 x 18, hexagonal segments, thickness 1.9, full-height vertical bars */
function hs(yc){return [1.35,yc,2.3,yc-0.95,7.7,yc-0.95,8.65,yc,7.7,yc+0.95,2.3,yc+0.95];}
function vs(xc,y1,y2){return [xc,y1,xc+0.95,y1+0.95,xc+0.95,y2-0.95,xc,y2,xc-0.95,y2-0.95,xc-0.95,y1+0.95];}
var SEGP={A:hs(0.95),G:hs(9),D:hs(17.05),F:vs(0.95,1.45,8.55),B:vs(9.05,1.45,8.55),E:vs(0.95,9.45,16.55),C:vs(9.05,9.45,16.55),
  P:[5,5,5.95,5.95,5.95,12.05,5,13,4.05,12.05,4.05,5.95],t:[2.45,15.5,3.15,16,1.75,18,1.05,17.4]};
var CIR={o:[1.75,16.4,1.35],c:[1.75,14.8,1.25],1:[1.75,6,1.25],2:[1.75,12,1.25]};
var DIGM={"0":"ABCDEF","1":"BC","2":"ABGED","3":"ABGCD","4":"FGBC","5":"AFGCD","6":"AFGEDC","7":"ABC","8":"ABCDEFG","9":"ABCDFG"};
var ADV={ghost:11.4,d:11.4,dot:4.9,colon:4.9,comma:4.9,minus:11.4,plus:11.4,pm:11.4,space:5.6};
var GHOST="0.09";
function ensureDefs(){   /* 字の幅を測るための見えない <text>(図の <text> を数字にする時だけ使う) */
  if(document.getElementById("seg7defs"))return;
  var s=document.createElementNS(NS,"svg");
  s.setAttribute("id","seg7defs"); s.setAttribute("aria-hidden","true");
  s.style.cssText="position:absolute;width:0;height:0;overflow:hidden";
  var sc=document.createElementNS(NS,"text"); sc.setAttribute("id","seg7scratch"); sc.setAttribute("x","0"); sc.setAttribute("y","-50");
  s.appendChild(sc);
  document.body.appendChild(s);
}
/* 部品 id(SEGP・CIR)を横に x ずらした path の字。同じ物は使い回す */
var shp={};
function shape(id,x){
  var k=id+x, r=shp[k], q, i; if(r)return r;
  function n(v){return +v.toFixed(3);}
  if((q=CIR[id]))r="M"+n(q[0]-q[2]+x)+" "+q[1]+"a"+q[2]+" "+q[2]+" 0 1 1 "+2*q[2]+" 0a"+q[2]+" "+q[2]+" 0 1 1 "+-2*q[2]+" 0z";
  else{q=SEGP[id];r="";for(i=0;i<q.length;i+=2)r+=(i?"L":"M")+n(q[i]+x)+" "+n(q[i+1]);r+="z";}
  return shp[k]=r;
}
/* ---- 一番下の桁が短く往復するのを抑える(2026-12-27) ----
 * 計器の揺らぎが丸めの境目にあると 7.52 ↔ 7.53 を何度も書き替えて落ち着かない。直前の変化から HOLD 秒たたないうちに、
 * わずかに逆向きに戻る変化(一番下の桁 1 つ分・整数の窓は 3 つ分、または値の 0.8 % まで。3,419 ↔ 3,416 など)は、すぐには描かない(HOLD がたってもそのままなら描く)。
 * 4 桁の窓のわずかな変化は、同じ向きでも 0.35 秒に 1 回まで。それより大きい変化はすぐ描く。
 * 読み上げ用の字(textContent)はいつも今の値。 */
var HOLD=1200, pend=new Set(), pendT=0;
function numOf(v){   /* "1,234.5" → [12345, 小数の桁]。時刻(:)・「---」は対象外 */
  var m=/^([-\u2212+]?)([\d,]*)(?:\.(\d+))?$/.exec(v), d; if(!m)return null;
  d=(m[2]+(m[3]||"")).replace(/,/g,""); return d?[(m[1]&&m[1]!=="+"?-1:1)*+d,(m[3]||"").length]:null;
}
function show(g,v,draw){   /* g: 1 つの数字の置き場 */
  var n=numOf(v), o=g.nv, t=performance.now(), df=n&&o&&n[1]===o[1]?n[0]-o[0]:null;
  if(df===0){pend.delete(g);g.draw=null;draw();return;}
  var ad=Math.abs(df||0), av=o?Math.abs(o[0]):0;
  if(df!=null&&t>=g.at&&(g.dir*df<0?ad<=Math.max(o[1]?1:3,av*0.008)&&t-g.at<HOLD:av>=1000&&ad<=av*0.002&&t-g.at<350)){
    g.draw=function(){show(g,v,draw);}; pend.add(g);
    if(!pendT)pendT=setTimeout(flush,250);
    return;
  }
  g.dir=df==null?0:df>0?1:-1; g.at=t; g.nv=n; g.draw=null; pend.delete(g); draw();
}
function flush(){
  pendT=0; Array.from(pend).forEach(function(g){pend.delete(g); if(g.svg&&!g.svg.isConnected||g.on&&!g.on.isConnected)return; if(g.draw)g.draw();});
  if(pend.size&&!pendT)pendT=setTimeout(flush,250);
}
var LIT={minus:"G",plus:"GP",pm:"GPD",dot:"o",colon:"12",comma:"ct"};
/* 並んだ桁 → [点いた所, 消えた所] の path の字 */
function paths(cells,x0){
  var on="",off="",x=x0||0;
  cells.forEach(function(c){
    var L=c.k==="d"?DIGM[c.v]||"":c.k==="ghost"?"":LIT[c.k]||"", i, A="ABCDEFG";
    for(i=0;i<L.length;i++)on+=shape(L[i],x);
    if(c.k==="d"||c.k==="ghost"||c.k==="minus")for(i=0;i<7;i++)if(L.indexOf(A[i])<0)off+=shape(A[i],x);
    x+=ADV[c.k]||5.6;
  });
  return [on,off];
}
function pathEl(d,fill,ghost){
  var p=document.createElementNS(NS,"path");
  p.setAttribute("d",d); p.setAttribute("fill",fill); if(ghost)p.setAttribute("fill-opacity",GHOST);
  p._d=d; return p;
}
function setD(p,d){if(p._d!==d){p._d=d;p.setAttribute("d",d);}}
/* tokenizer: splits a string into text runs and segment cells */
function isD(c){return c>="0"&&c<="9";}
function tokenize(str){
  var cells=[],i=0,n=str.length;
  function pt(s){var l=cells[cells.length-1]; if(l&&l.k==="text")l.v+=s; else cells.push({k:"text",v:s});}
  while(i<n){
    var c=str[i];
    if(isD(c)){cells.push({k:"d",v:c});i++;}
    else if(c==="."){ if((i>0&&isD(str[i-1]))||(i+1<n&&isD(str[i+1]))){cells.push({k:"dot",v:"."});i++;} else {pt(c);i++;} }
    else if(c===","){ if(i>0&&isD(str[i-1])&&i+1<n&&isD(str[i+1])){cells.push({k:"comma",v:","});i++;} else {pt(c);i++;} }
    else if(c===":"){ if(i>0&&isD(str[i-1])&&i+1<n&&isD(str[i+1])){cells.push({k:"colon",v:":"});i++;} else {pt(c);i++;} }
    else if(c==="-"||c==="\u2212"||c==="\u2013"){ if(i+1<n&&isD(str[i+1])){cells.push({k:"minus",v:"-"});i++;}
      /* 「---」(値なし): 実物の 7 セグと同じく、真ん中の横棒だけが点いた桁で出す(文字にしない。幅も数字の時と同じ) */
      else if(c==="-"&&((i+1<n&&str[i+1]==="-")||(i>0&&str[i-1]==="-"))){cells.push({k:"minus",v:"-",dash:true});i++;}
      else {pt(c);i++;} }
    else if(c==="+"){ if(i+1<n&&isD(str[i+1])){cells.push({k:"plus",v:"+"});i++;} else {pt(c);i++;} }
    else if(c==="\u00B1"){ if(i+1<n&&isD(str[i+1])){cells.push({k:"pm",v:"\u00B1"});i++;} else {pt(c);i++;} }
    else if(c===" "||c==="\u00A0"){cells.push({k:"space",v:" "});i++;}
    else {pt(c);i++;}
  }
  return cells;
}
/* group cells into runs; decide per run whether it is a real value (convert) or identifier/label (keep text) */
function runsOf(str){
  var cells=tokenize(str), runs=[], cur=null;
  function flush(){ if(cur){runs.push(cur); cur=null;} }
  for(var i=0;i<cells.length;i++){
    var c=cells[i];
    if(c.k==="text"){ flush(); runs.push({seg:false,v:c.v}); }
    else { if(!cur)cur={seg:true,cells:[]}; cur.cells.push(c); }
  }
  flush();
  /* trim leading/trailing space cells of seg runs into text */
  runs.forEach(function(r){
    if(!r.seg)return;
    while(r.cells.length&&r.cells[0].k==="space"){r.cells.shift(); r.pre=(r.pre||"")+" ";}
    while(r.cells.length&&r.cells[r.cells.length-1].k==="space"){r.cells.pop(); r.post=" "+(r.post||"");}
  });
  /* split seg runs at interior spaces so each number is judged on its own
     (e.g. "PIC-201 7.00": tag stays text, the value converts) */
  var split=[];
  runs.forEach(function(r){
    if(!r.seg){ split.push(r); return; }
    if(!r.cells.length){ split.push({seg:false,v:(r.pre||"")+(r.post||"")}); return; }
    var mark=split.length, part=null;
    function flushPart(){ if(part){split.push(part); part=null;} }
    r.cells.forEach(function(c){
      if(c.k==="space"){ flushPart(); split.push({seg:false,v:" "}); }
      else { if(!part)part={seg:true,cells:[]}; part.cells.push(c); }
    });
    flushPart();
    /* re-attach trimmed boundary spaces to this run's edge parts */
    var segs=split.slice(mark).filter(function(x){return x.seg;});
    if(r.pre&&segs.length)segs[0].pre=r.pre;
    if(r.post&&segs.length)segs[segs.length-1].post=r.post;
  });
  runs=split;
  for(var j=0;j<runs.length;j++){
    var r=runs[j]; if(!r.seg)continue;
    var hasDigit=r.cells.some(function(c){return c.k==="d";});
    var allDash=r.cells.length>1&&r.cells.every(function(c){return c.dash;});
    if(allDash){ r.convert=true; r.v=r.cells.map(function(c){return c.v;}).join(""); continue; }
    var convert=hasDigit;
    if(convert){
      /* minus in the middle of a run (e.g. 81-11 tag / range) -> identifier, keep text */
      for(var m=0;m<r.cells.length;m++){ if(r.cells[m].k==="minus"&&m>0){convert=false;break;} }
    }
    if(convert){
      var prev=j>0?runs[j-1]:null;
      var pv=(prev&&!prev.seg?prev.v:"")+(r.pre||"");
      if(/[A-Za-zА-Яа-яЁё]$/.test(pv)||/[A-Za-zА-Яа-яЁё][-\.]$/.test(pv)) convert=false; /* NI-401, AZ5, No.1, O2。露語の番号 MCP-101 も(2026-12-12) */
    }
    r.convert=convert;
    r.v=r.cells.map(function(c){return c.v;}).join("");
  }
  return runs;
}
function runWidth(cells){ var w=0; for(var i=0;i<cells.length;i++)w+=ADV[cells[i].k]||5.6; return w; }
/* build an inline SVG element (HTML context) for one converted run */
/* 実物の 7 セグと同じく、表示の桁数(幅)は決めておく: 値の桁が増えても減っても幅を変えない(まわりの物が動かないように)。
 * 決め方: その表示に data-cells(数字の桁の数)があればそれ。無ければ、最初の値の桁 + 1(少なくとも 4 桁)。
 * それより長い値が来た時だけ広げ、二度と狭めない。使わない左の桁は、消えたセグメント(薄い 8)で埋める。時刻(:)は元から決まった形なので埋めない。
 * (2026-12-06 ユーザーの指示「桁が変わって動くわけ無い。絶対動かすな」) */
var capOf=new WeakMap();
function padCells(cells,host,idx){
  if(!host||cells.some(function(c){return c.k==="colon";}))return {cells:cells,extra:0};
  var rec=capOf.get(host); if(!rec){rec={};capOf.set(host,rec);}
  var w=runWidth(cells), cap=rec[idx];
  if(cap==null){
    var nd=cells.filter(function(c){return c.k==="d"||c.k==="minus"||c.k==="plus"||c.k==="pm";}).length;
    var dc=host.closest&&host.closest("[data-cells]"), want=+(dc&&dc.getAttribute("data-cells"))||Math.max(4,nd+1);
    cap=w+Math.max(0,want-nd)*ADV.d;
  }
  if(w>cap){cap=w;if(window.PPBezel&&PPBezel.soon)PPBezel.soon();}
  rec[idx]=cap;
  var out=cells.slice(), left=cap-w, lead=[];
  while(left>=ADV.d-1e-6){lead.push({k:"ghost",v:""});left-=ADV.d;}
  return {cells:lead.concat(out),extra:left};
}
function sizeSVG(svg,vbW){
  vbW=Math.round(vbW*1000)/1000;   // 足し算の端数だけの違いで書き直さない
  if(svg._w===vbW)return; svg._w=vbW;
  svg.setAttribute("viewBox","-1.6 -0.4 "+vbW+" 18.8");
  svg.style.width=(vbW/18.8*1.03)+"em";
}
function buildInlineSVG(cells,extra){
  var svg=document.createElementNS(NS,"svg"), d=paths(cells,extra);
  svg.setAttribute("class","seg7");
  svg.setAttribute("aria-hidden","true");
  sizeSVG(svg,runWidth(cells)+(extra||0)+1.9);
  svg.style.height="1.03em";
  var g=document.createElementNS(NS,"g");
  g.setAttribute("transform","skewX(-4)");
  g.appendChild(svg._off=pathEl(d[1],"currentColor",true));
  g.appendChild(svg._on=pathEl(d[0],"currentColor",false));
  svg.appendChild(g);
  return svg;
}
function langKey(){var h=document.documentElement;return h.lang+"|"+h.getAttribute("data-plang");}
function capHost(p){return CFG.bySel?p&&p.closest(SEL):p;}
function convertTextNode(node){
  var str=node.nodeValue;
  if(!str||(!/\d/.test(str)&&(CFG.dash===false||!/--/.test(str))))return;
  var runs=runsOf(str);
  if(!runs.some(function(r){return r.seg&&r.convert;}))return;
  var frag=document.createDocumentFragment();
  var par=node.parentElement, host=capHost(par), ri=0;   /* 値を書き換える要素ごとに桁数を覚える */
  var rec={runs:runs,segs:[],first:null,n:0,lang:langKey()}, head=node===par.firstChild;
  runs.forEach(function(r){
    if(r.pre)frag.appendChild(document.createTextNode(r.pre));
    if(r.seg&&r.convert){
      var sr=document.createElement("span");
      sr.className="seg7sr";
      sr.setAttribute("data-nolang","");
      var tx=sr.appendChild(document.createTextNode(r.v));
      frag.appendChild(sr);
      var pc=padCells(r.cells,host,ri++), svg=buildInlineSVG(pc.cells,pc.extra);
      frag.appendChild(svg); rec.segs.push({tx:tx,svg:svg,nv:numOf(r.v),dir:0,at:0});
    }
    else frag.appendChild(document.createTextNode(r.v));
    if(r.post)frag.appendChild(document.createTextNode(r.post));
  });
  rec.first=frag.firstChild; rec.last=frag.lastChild;
  node.parentNode.replaceChild(frag,node);
  par._sg=head?rec:null; hook(par);
}
/* ---- 作り直さない書き換え ----
 * 数字にした要素の textContent・innerHTML の書き込みを受け取り、数字だけが変わる時は path と読み上げ用の字だけを直す。
 * 形が変わる時(数字以外の字・単位・子の数・言葉が違う)は、今までどおりそのまま書いて、作り直しに任せる。 */
var DT=Object.getOwnPropertyDescriptor(Node.prototype,"textContent"), DH=Object.getOwnPropertyDescriptor(Element.prototype,"innerHTML");
function sameRuns(a,b){
  if(a.length!==b.length)return false;
  for(var i=0;i<a.length;i++){
    var p=a[i],q=b[i]; if(!p.seg!==!q.seg||(p.pre||"")!==(q.pre||"")||(p.post||"")!==(q.post||""))return false;
    if(p.seg?(!p.convert!==!q.convert||(!p.convert&&p.v!==q.v)):p.v!==q.v)return false;
  }
  return true;
}
function patch(el,str,rest){
  var rec=el._sg;
  if(CFG.dash===false&&!/\d/.test(str))return false;   // このページでは「---」は字のまま
  if(!rec||rec.first!==el.firstChild||rec.last.parentNode!==el||rec.lang!==langKey())return false;
  if(!rest){if(rec.last!==el.lastChild)return false;}
  else{
    if(el._sgRest!==rest||rec.last===el.lastChild)return false;
    if(rec.alone==null)rec.alone=el.querySelectorAll("svg.seg7").length===rec.segs.length;   // 残り(単位)の中にも数字がある時は使わない
    if(!rec.alone||(rec.n&&rec.n!==el.childNodes.length))return false;
  }
  if(!rec.n)rec.n=el.childNodes.length;
  var runs=runsOf(str); if(!sameRuns(rec.runs,runs))return false;
  var host=capHost(el), i=0;
  runs.forEach(function(r){
    if(!r.seg||!r.convert)return;
    var g=rec.segs[i], pc=padCells(r.cells,host,i++), d=paths(pc.cells,pc.extra);
    show(g,r.v,function(){
      sizeSVG(g.svg,runWidth(pc.cells)+(pc.extra||0)+1.9);
      setD(g.svg._on,d[0]); setD(g.svg._off,d[1]);
    });
    if(g.tx.data!==r.v)g.tx.data=r.v;
  });
  rec.runs=runs; return true;
}
function hook(el){
  if(el._sgHook)return; el._sgHook=true;
  Object.defineProperty(el,"textContent",{configurable:true,get:function(){return DT.get.call(this);},
    set:function(v){var s=v==null?"":String(v); if(s&&patch(this,s,""))return; this._sgRest=null; DT.set.call(this,v);}});
  Object.defineProperty(el,"innerHTML",{configurable:true,get:function(){return DH.get.call(this);},
    set:function(v){
      var s=v==null?"":String(v), i=s.indexOf("<"), t=i<0?s:s.slice(0,i), rest=i<0?"":s.slice(i);
      if(t&&t.indexOf("&")<0&&patch(this,t,rest))return;
      this._sgRest=rest; DH.set.call(this,v);
    }});
}
function convertHTML(el){
  if(el.classList&&el.classList.contains("tg"))return;
  var rej=MAIN&&!el.matches(MAIN)?REJ+ALM:REJ;
  var walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode:function(n){
    var p=n.parentElement; if(!p)return NodeFilter.FILTER_REJECT;
    if(p.closest(rej))return NodeFilter.FILTER_REJECT;
    return NodeFilter.FILTER_ACCEPT;
  }});
  var nodes=[]; while(walker.nextNode())nodes.push(walker.currentNode);
  nodes.forEach(convertTextNode);
}
/* ---- SVG <text> overlay ---- */
var svgRecs=new WeakMap(), wMemo=new Map();   /* 測った字の幅は覚えておく(測るたびに画面の配置を計算し直させて重い)。書体が読み込まれたら忘れる */
if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener("loadingdone",function(){wMemo.clear();});
function measure(txt,ff,fs,fw,ls){
  var k=[txt,ff,fs,fw,ls].join("|"), v=wMemo.get(k);
  if(v==null){v=measure1(txt,ff,fs,fw,ls); if(wMemo.size>4000)wMemo.clear(); wMemo.set(k,v);}
  return v;
}
function lookOf(el){   /* 図の <text> の置き場所・見た目を決めている物 */
  var p=el.parentNode, a=["x","y","fill","font-size","text-anchor","style","class"].map(function(k){return el.getAttribute(k);});
  return a.concat(p&&p.getAttribute?[p.getAttribute("class"),p.getAttribute("fill"),p.getAttribute("style")]:[],langKey()).join("|");
}
function measure1(txt,ff,fs,fw,ls){
  var sc=document.getElementById("seg7scratch");
  if(!sc)return txt.length*fs*0.6;
  sc.setAttribute("font-family",ff); sc.setAttribute("font-size",fs);
  if(ls&&ls!=="normal"&&ls!=="0px")sc.setAttribute("letter-spacing",ls); else sc.removeAttribute("letter-spacing");
  if(fw)sc.setAttribute("font-weight",fw); else sc.removeAttribute("font-weight");
  function W(t){ sc.textContent=t; var v=0; try{v=sc.getComputedTextLength();}catch(e){} return v; }
  /* sentinel digits: boundary spaces of an isolated SVG text measure as 0,
     so measure "0<txt>0" minus "00" to keep leading/trailing space widths */
  var w=W("0"+txt+"0")-W("00");
  return w>0?w:txt.length*fs*0.6;
}
function convertSVG(el){
  if(CFG.svg===false)return;
  var str=el.textContent||"";
  var rec=svgRecs.get(el);
  if(rec&&rec.str===str)return;
  if(!/\d/.test(str)){
    if(rec){rec.layer.remove(); svgRecs.delete(el); el.classList.remove("seg7src");}
    return;
  }
  var runs=runsOf(str);
  if(!runs.some(function(r){return r.seg&&r.convert;})){
    if(rec){rec.layer.remove(); svgRecs.delete(el); el.classList.remove("seg7src");}
    return;
  }
  /* 数字だけが変わり、幅も同じ時は path だけを直す */
  if(rec&&rec.layer.parentNode===el.parentNode&&sameRuns(rec.runs,runs)&&rec.look===lookOf(el)){
    var sg=runs.filter(function(r){return r.seg&&r.convert;});
    if(sg.every(function(r,i){return runWidth(r.cells)===rec.segs[i].w;})){
      sg.forEach(function(r,i){var d=paths(r.cells,0),q=rec.segs[i];show(q,r.v,function(){setD(q.on,d[0]);setD(q.off,d[1]);});});
      rec.str=str; rec.runs=runs; return;
    }
  }
  var cs=getComputedStyle(el);
  var fs=parseFloat(el.getAttribute("font-size")||cs.fontSize)||12;
  var fill=el.getAttribute("fill")||cs.fill||"#fff";
  var ff=cs.fontFamily, fw=cs.fontWeight, ls=cs.letterSpacing;
  var xa=el.getAttribute("x"), ya=el.getAttribute("y");
  if(xa==null||ya==null)return;
  var X=parseFloat(xa), Y=parseFloat(ya);
  var anchor=el.getAttribute("text-anchor")||cs.textAnchor||"start";
  var s=fs/18;
  /* layout */
  var items=[], total=0;
  runs.forEach(function(r){
    var w;
    if(r.seg&&r.convert){
      if(r.pre){ var wp=measure(r.pre,ff,fs,fw,ls); items.push({seg:false,v:r.pre,w:wp}); total+=wp; }
      w=runWidth(r.cells)*s; items.push({seg:true,cells:r.cells,w:w});
      if(r.post){ var wq=measure(r.post,ff,fs,fw,ls); items.push({seg:false,v:r.post,w:wq}); total+=wq; }
    }
    else { var t=(r.pre||"")+(r.v||"")+(r.post||""); if(!t)return; w=measure(t,ff,fs,fw,ls); items.push({seg:false,v:t,w:w}); }
    total+=w;
  });
  var startX=X-(anchor==="middle"?total/2:anchor==="end"?total:0);
  var layer=document.createElementNS(NS,"g");
  layer.setAttribute("class","seg7layer");
  layer.setAttribute("data-nolang","");
  layer.setAttribute("aria-hidden","true");
  layer.setAttribute("pointer-events","none");
  var cx=startX, segs=[];
  items.forEach(function(it){
    if(it.seg){
      var g=document.createElementNS(NS,"g");
      g.setAttribute("transform","translate("+cx+","+(Y-fs)+") skewX(-4) scale("+s+")");
      var d=paths(it.cells,0), q={nv:numOf(it.cells.map(function(c){return c.v;}).join("")),dir:0,at:0,w:runWidth(it.cells),off:pathEl(d[1],fill,true),on:pathEl(d[0],fill,false)};
      g.appendChild(q.off); g.appendChild(q.on); segs.push(q);
      layer.appendChild(g);
    }else{
      var t=document.createElementNS(NS,"text");
      t.setAttribute("x",cx); t.setAttribute("y",Y);
      t.setAttribute("font-size",fs); t.setAttribute("fill",fill);
      t.setAttribute("font-family",ff);
      if(ls&&ls!=="normal"&&ls!=="0px")t.setAttribute("letter-spacing",ls);
      if(fw&&fw!=="400")t.setAttribute("font-weight",fw);
      t.textContent=it.v;
      layer.appendChild(t);
    }
    cx+=it.w;
  });
  if(rec)rec.layer.remove();
  el.parentNode.insertBefore(layer,el.nextSibling);
  el.classList.add("seg7src");
  svgRecs.set(el,{str:str,layer:layer,runs:runs,segs:segs,look:lookOf(el)});
}
var busy=false;
function convertOne(el){
  if(el.namespaceURI===NS&&el.tagName==="text") convertSVG(el);
  else if(el instanceof HTMLElement) convertHTML(el);
}
function scan(){
  if(busy)return; busy=true;
  try{
    ensureDefs();
    var els=document.querySelectorAll(SEL);
    for(var i=0;i<els.length;i++) convertOne(els[i]);
    if(obs) obs.takeRecords();
  }finally{ busy=false; }
}
function onMut(records){
  if(busy)return; busy=true;
  try{
    ensureDefs();
    var targets=new Set();
    for(var i=0;i<records.length;i++){
      var rec=records[i], t=rec.target;
      if(rec.type==="characterData"&&t.parentNode&&t.parentNode.className==="seg7sr")continue;   // patch で直した字
      var el=t&&t.nodeType===1?t:(t?t.parentElement:null);
      if(el){
        if(el.matches&&el.matches(SEL)) targets.add(el);
        else if(el.closest){ var anc=el.closest(SEL); if(anc) targets.add(anc); }
      }
      if(rec.addedNodes&&rec.addedNodes.length){
        for(var j=0;j<rec.addedNodes.length;j++){
          var nd=rec.addedNodes[j];
          if(nd.nodeType===1){
            if(nd.matches&&nd.matches(SEL)) targets.add(nd);
            if(nd.querySelectorAll){
              var sub=nd.querySelectorAll(SEL);
              for(var k=0;k<sub.length;k++) targets.add(sub[k]);
            }
          }
        }
      }
    }
    targets.forEach(convertOne);
    obs.takeRecords();
  }finally{ busy=false; }
}
var obs=new MutationObserver(onMut);
obs.observe(document.body,{subtree:true,childList:true,characterData:true});
scan();
setTimeout(scan,600); setTimeout(scan,1800);
window.PPSeg={mode:"svg-segments",apply:function(root){scan();}};
})();
