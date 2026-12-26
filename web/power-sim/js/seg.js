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
 * 値の更新は MutationObserver で検出して再描画する（rAF スロットル）。
 * 系統図の SVG <text> はオーバーレイ層で描画し、元テキストは隠す
 * （.seg7src）。言語切替からは data-nolang で除外される。
 * window.PPSeg.apply() は互換用 API（全走査を実行する）。
 * ===================================================================== */
/* ==== SEG7: true 7-segment rendering with SVG segment polygons (replaces font-based digits) ==== */
(function(){
"use strict";
var NS="http://www.w3.org/2000/svg";
var SEL=".num,.dig";
var SVG_ID_ONLY=false;
/* segment geometry: digit cell 10 x 18, hexagonal segments, thickness 1.9, full-height vertical bars */
function hs(yc){return "1.35,"+yc+" 2.3,"+(yc-0.95)+" 7.7,"+(yc-0.95)+" 8.65,"+yc+" 7.7,"+(yc+0.95)+" 2.3,"+(yc+0.95);}
function vs(xc,y1,y2){return xc+","+y1+" "+(xc+0.95)+","+(y1+0.95)+" "+(xc+0.95)+","+(y2-0.95)+" "+xc+","+y2+" "+(xc-0.95)+","+(y2-0.95)+" "+(xc-0.95)+","+(y1+0.95);}
var SEGP={A:hs(0.95),G:hs(9),D:hs(17.05),F:vs(0.95,1.45,8.55),B:vs(9.05,1.45,8.55),E:vs(0.95,9.45,16.55),C:vs(9.05,9.45,16.55)};
var DIGM={"0":"ABCDEF","1":"BC","2":"ABGED","3":"ABGCD","4":"FGBC","5":"AFGCD","6":"AFGEDC","7":"ABC","8":"ABCDEFG","9":"ABCDFG"};
var ADV={ghost:11.4,d:11.4,dot:4.9,colon:4.9,comma:4.9,minus:11.4,plus:11.4,pm:11.4,space:5.6};
var GHOST="0.09";
function ensureDefs(){
  if(document.getElementById("seg7defs"))return;
  var s=document.createElementNS(NS,"svg");
  s.setAttribute("id","seg7defs"); s.setAttribute("aria-hidden","true");
  s.style.cssText="position:absolute;width:0;height:0;overflow:hidden";
  var defs=document.createElementNS(NS,"defs");
  function pol(id,pts){var p=document.createElementNS(NS,"polygon");p.setAttribute("id",id);p.setAttribute("points",pts);defs.appendChild(p);}
  function cir(id,cx,cy,r){var c=document.createElementNS(NS,"circle");c.setAttribute("id",id);c.setAttribute("cx",cx);c.setAttribute("cy",cy);c.setAttribute("r",r);defs.appendChild(c);}
  for(var k in SEGP) pol("seg7"+k,SEGP[k]);
  pol("seg7P","5,5.0 5.95,5.95 5.95,12.05 5,13.0 4.05,12.05 4.05,5.95");
  cir("seg7dot",1.75,16.4,1.35);
  cir("seg7cdot",1.75,14.8,1.25);
  pol("seg7ct","2.45,15.5 3.15,16.0 1.75,18.0 1.05,17.4");
  cir("seg7c1",1.75,6.0,1.25);
  cir("seg7c2",1.75,12.0,1.25);
  s.appendChild(defs);
  var sc=document.createElementNS(NS,"text"); sc.setAttribute("id","seg7scratch"); sc.setAttribute("x","0"); sc.setAttribute("y","-50");
  s.appendChild(sc);
  document.body.appendChild(s);
}
function use(id,fill,ghost){
  var u=document.createElementNS(NS,"use");
  u.setAttribute("href","#"+id);
  u.setAttribute("fill",fill);
  if(ghost)u.setAttribute("fill-opacity",GHOST);
  return u;
}
function digitGroup(ch,fill){
  var g=document.createElementNS(NS,"g");
  var on=DIGM[ch]||"";
  var letters="ABCDEFG";
  for(var i=0;i<7;i++){
    var L=letters[i];
    g.appendChild(use("seg7"+L,fill,on.indexOf(L)<0));
  }
  return g;
}
function cellGroup(cell,fill){
  var g=document.createElementNS(NS,"g");
  if(cell.k==="d") return digitGroup(cell.v,fill);
  if(cell.k==="ghost") return digitGroup("",fill);   /* 使っていない桁: 全部消えたセグメント */
  if(cell.k==="minus"){ g.appendChild(use("seg7G",fill,false)); 
    var letters="ABCDEF"; for(var i=0;i<6;i++) g.appendChild(use("seg7"+letters[i],fill,true));
    return g; }
  if(cell.k==="plus"){ g.appendChild(use("seg7G",fill,false)); g.appendChild(use("seg7P",fill,false)); return g; }
  if(cell.k==="pm"){ g.appendChild(use("seg7G",fill,false)); g.appendChild(use("seg7P",fill,false)); g.appendChild(use("seg7D",fill,false)); return g; }
  if(cell.k==="dot"){ g.appendChild(use("seg7dot",fill,false)); return g; }
  if(cell.k==="colon"){ g.appendChild(use("seg7c1",fill,false)); g.appendChild(use("seg7c2",fill,false)); return g; }
  if(cell.k==="comma"){ g.appendChild(use("seg7cdot",fill,false)); g.appendChild(use("seg7ct",fill,false)); return g; }
  return g; /* space: empty */
}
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
      if(/[A-Za-zА-Яа-яЁё]$/.test(pv)||/[A-Za-zА-Яа-яЁё][-\.]$/.test(pv)) convert=false; /* NI-401, AZ5, No.1, O2。露語の番号 ГЦН-101 も(2026-12-12) */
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
function buildInlineSVG(cells,extra){
  var total=runWidth(cells)+(extra||0);
  var vbW=total+1.9, vbH=18.8;
  var svg=document.createElementNS(NS,"svg");
  svg.setAttribute("class","seg7");
  svg.setAttribute("viewBox","-1.6 -0.4 "+vbW+" "+vbH);
  svg.setAttribute("aria-hidden","true");
  svg.style.width=(vbW/vbH*1.03)+"em";
  svg.style.height="1.03em";
  var g=document.createElementNS(NS,"g");
  g.setAttribute("transform","skewX(-4)");
  var x=extra||0;
  cells.forEach(function(c){
    if(c.k!=="space"){
      var cg=cellGroup(c,"currentColor");
      cg.setAttribute("transform","translate("+x+",0)");
      g.appendChild(cg);
    }
    x+=ADV[c.k]||5.6;
  });
  svg.appendChild(g);
  return svg;
}
function convertTextNode(node){
  var str=node.nodeValue;
  if(!str||(!/\d/.test(str)&&!/--/.test(str)))return;
  var runs=runsOf(str);
  if(!runs.some(function(r){return r.seg&&r.convert;}))return;
  var frag=document.createDocumentFragment();
  var host=node.parentElement, ri=0;   /* 値を書き換える要素ごとに桁数を覚える */
  runs.forEach(function(r){
    if(r.pre)frag.appendChild(document.createTextNode(r.pre));
    if(r.seg&&r.convert){
      var sr=document.createElement("span");
      sr.className="seg7sr";
      sr.setAttribute("data-nolang","");
      sr.textContent=r.v;
      frag.appendChild(sr);
      var pc=padCells(r.cells,host,ri++);
      frag.appendChild(buildInlineSVG(pc.cells,pc.extra));
    }
    else if(r.seg) frag.appendChild(document.createTextNode(r.v));
    else frag.appendChild(document.createTextNode(r.v));
    if(r.post)frag.appendChild(document.createTextNode(r.post));
  });
  node.parentNode.replaceChild(frag,node);
}
function convertHTML(el){
  if(el.classList&&el.classList.contains("tg"))return;
  var walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT,{acceptNode:function(n){
    var p=n.parentElement; if(!p)return NodeFilter.FILTER_REJECT;
    if(p.closest("small,.unit,.seg7,.seg7sr,script,style,table.alm td,.almhist td,#almHistBody td"))return NodeFilter.FILTER_REJECT;
    return NodeFilter.FILTER_ACCEPT;
  }});
  var nodes=[]; while(walker.nextNode())nodes.push(walker.currentNode);
  nodes.forEach(convertTextNode);
}
/* ---- SVG <text> overlay ---- */
var svgRecs=new WeakMap();
function measure(txt,ff,fs,fw,ls){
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
  if(SVG_ID_ONLY&&!el.getAttribute("id"))return;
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
  var cx=startX;
  items.forEach(function(it){
    if(it.seg){
      var g=document.createElementNS(NS,"g");
      g.setAttribute("transform","translate("+cx+","+(Y-fs)+") skewX(-4) scale("+s+")");
      var x=0;
      it.cells.forEach(function(c){
        if(c.k!=="space"){
          var cg=cellGroup(c,fill);
          cg.setAttribute("transform","translate("+x+",0)");
          g.appendChild(cg);
        }
        x+=ADV[c.k]||5.6;
      });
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
  svgRecs.set(el,{str:str,layer:layer});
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
