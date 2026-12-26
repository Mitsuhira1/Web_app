/* 盤の継ぎ目をそろえる: 画面を同じ間隔の横線で区切り、各列の盤の下端をすぐ下の線までのばす。
   どの列の継ぎ目も同じ横線の上に来る。記録計(canvas)の盤はもともと伸びるので対象外。
   はみ出す場合は線の間隔を細かくしてやり直す。 */
(function(){
  'use strict';
  function vis(e){return e.offsetParent!==null&&e.getClientRects().length;}
  function cols(root){
    var m=new Map();
    [].slice.call(root.querySelectorAll('.panel,.sect')).forEach(function(p){
      if(!vis(p))return;var c=p.parentElement,st=getComputedStyle(c);
      if(st.display.indexOf('flex')<0||st.flexDirection!=='column')return;
      if(!m.has(c))m.set(c,[]);m.get(c).push(p);
    });
    return Array.from(m.entries()).filter(function(e){return e[1].length;});
  }
  function fits(cs){return cs.every(function(e){var c=e[0];return c.scrollHeight<=Math.max(c.clientHeight,c._sh0||0)+1;});}
  /* 行ごとにそろえる: 各列の i 番目の盤の下端を、全列の i 番目の下端の最大にそろえる。
     盤の少ない列は最後の盤を最終行の線まで。記録計(canvas)だけの列は対象外。 */
  function rows(cs){
    var top=Math.min.apply(null,cs.map(function(e){return e[0].getBoundingClientRect().top;}));
    var n=Math.max.apply(null,cs.map(function(e){return e[1].length;}));
    for(var i=0;i<n;i++){
      var cur=cs.filter(function(e){return e[1][i];});
      var L=Math.max.apply(null,cur.map(function(e){return e[1][i].getBoundingClientRect().bottom-top;}));
      cur.forEach(function(e){var p=e[1][i],r=p.getBoundingClientRect(),k=r.height/(p.offsetHeight||1)||1,y=r.bottom-top;
        if(L-y>0.5)p.style.minHeight=((r.height+L-y)/k)+'px';});
    }
    var last=Math.max.apply(null,cs.map(function(e){return e[1][e[1].length-1].getBoundingClientRect().bottom;}));
    cs.forEach(function(e){var p=e[1][e[1].length-1],r=p.getBoundingClientRect(),k=r.height/(p.offsetHeight||1)||1;
      if(last-r.bottom>0.5)p.style.minHeight=((r.height+last-r.bottom)/k)+'px';});
  }
  function run(){
    var roots=[].slice.call(document.querySelectorAll('[id^=view-]:not([data-noalign]),#viewMain:not([data-noalign])')).filter(vis);
    roots.forEach(function(root){
      var cs=cols(root).map(function(e){return [e[0],e[1].filter(function(p){return !p.querySelector('canvas');})];}).filter(function(e){return e[1].length;});
      cs.forEach(function(e){e[1].forEach(function(p){p.style.minHeight='';});e[0]._sh0=e[0].scrollHeight;});
      if(cs.length<2)return;
      rows(cs);
      if(!fits(cs))cs.forEach(function(e){e[1].forEach(function(p){p.style.minHeight='';});});
    });
  }

  // 65-01: 盤の右端を上の列の継ぎ目にそろえる
  function ilkFit(){
    [].slice.call(document.querySelectorAll('.ilkp:not(.b4p)')).filter(vis).forEach(function(ilk){
      ilk.style.removeProperty('width');var g=ilk.querySelector('.ilkg');if(g)g.style.removeProperty('grid-template-columns');
      var top=ilk.previousElementSibling;if(!top)return;
      var sc=ilk.getBoundingClientRect().width/ilk.offsetWidth||1;
      var r=ilk.getBoundingClientRect();
      var edges=[].slice.call(top.querySelectorAll(':scope > *')).filter(vis).map(function(c){return c.getBoundingClientRect().right;}).filter(function(x){return x>=r.right-2;}).sort(function(a,b){return a-b;});
      if(!edges.length)return;
      ilk.style.setProperty('width',((edges[0]-r.left)/sc)+'px','important');
      if(g){var n=getComputedStyle(g).gridTemplateColumns.split(' ').length;g.style.setProperty('grid-template-columns','repeat('+n+',minmax(0,1fr))','important');}
    });
  }
  var tm=0;function later(){clearTimeout(tm);tm=setTimeout(function(){ilkFit();run();},60);}
  window.addEventListener('load',later);window.addEventListener('resize',later);
  document.addEventListener('click',function(e){if(e.target.closest&&e.target.closest('.dcs-tab,button,[data-view]'))later();},true);
  window.PanelAlign={run:run};
})();
