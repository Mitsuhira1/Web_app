/* 見本: 1号機 主操作盤 ECCS(61-01)。見出しの右の「注入弁・注入」の窓を、ポンプの組の右に縦に並べる */
(function(){var p=document.querySelector('#main-c .ecc3').closest('.panel'),t=p.querySelector('.pttl'),body=p.querySelector('.ecc3');
var box=document.createElement('div');box.className='eccsum';
var kids=[].slice.call(t.children).slice(2);   /* 注入弁・窓・注入・窓 */
for(var i=0;i<kids.length;i+=2){var r=document.createElement('div');r.className='eccsr';kids[i].style.marginLeft='';r.appendChild(kids[i]);r.appendChild(kids[i+1]);box.appendChild(r);}
var w=document.createElement('div');w.className='eccwrap';body.parentNode.insertBefore(w,body);w.appendChild(body);w.appendChild(box);})();
