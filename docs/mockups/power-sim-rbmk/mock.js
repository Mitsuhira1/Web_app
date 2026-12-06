/* 見本だけの動き: 増やすタブの切替・絵 */
(function(){
var $=function(q){return document.querySelector(q)},$$=function(q){return Array.prototype.slice.call(document.querySelectorAll(q))};
function showMk(id){
  $$('.view').forEach(function(v){v.classList.remove('act')});
  $$('#tabs button').forEach(function(b){b.classList.remove('sel')});
  $('#'+id).classList.add('act'); $('[data-mk="'+id+'"]').classList.add('sel');
}
document.addEventListener('click',function(e){
  var b=e.target.closest('[data-mk]'); if(b){e.stopPropagation();showMk(b.dataset.mk);return}
  var v=e.target.closest('#tabs [data-view]'); if(v){$$('.view.mk').forEach(function(x){x.classList.remove('act')});$$('[data-mk]').forEach(function(x){x.classList.remove('sel')})}
},true);
$('#mkSaveBtn').addEventListener('click',function(){$('#mkSave').classList.add('act')});
$('#mkSaveClose').addEventListener('click',function(){$('#mkSave').classList.remove('act')});
// 炉心の燃料チャンネル
var c=$('#mkCore'),g=c.getContext('2d'),N=28,cs=c.width/N,R=N/2;
function rnd(i){var x=Math.sin(i*12.9898)*43758.5453;return x-Math.floor(x)}
function col(b){var t=Math.min(1,b/20);var a=[207,224,168],m=[217,181,80],z=[138,106,58];var p=t<.5?a:m,q=t<.5?m:z,u=t<.5?t*2:(t-.5)*2;return 'rgb('+[0,1,2].map(function(k){return Math.round(p[k]+(q[k]-p[k])*u)}).join(',')+')'}
for(var y=0;y<N;y++)for(var x=0;x<N;x++){var dx=x+.5-R,dy=y+.5-R;if(dx*dx+dy*dy>R*R)continue;
  var rod=(x%4===1&&y%4===1)||(x%4===3&&y%4===3);
  g.fillStyle=rod?'#3c403a':col(rnd(x*97+y)*20);g.fillRect(x*cs+1,y*cs+1,cs-2,cs-2)}
g.strokeStyle='#ffffff';g.lineWidth=3;g.strokeRect(16*cs,12*cs,cs,cs);
// 同期検定器
var sv='<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#e8e6da" stroke="#333" stroke-width="2"/>';
for(var a=0;a<12;a++){var r=(a*30-90)*Math.PI/180;sv+='<line x1="'+(50+Math.cos(r)*36)+'" y1="'+(50+Math.sin(r)*36)+'" x2="'+(50+Math.cos(r)*42)+'" y2="'+(50+Math.sin(r)*42)+'" stroke="#222" stroke-width="'+(a===0?3:1.5)+'"/>'}
sv+='<text x="22" y="56" font-size="8" fill="#222">遅</text><text x="70" y="56" font-size="8" fill="#222">速</text><line x1="50" y1="50" x2="50" y2="14" stroke="#141414" stroke-width="2.5"/><circle cx="50" cy="50" r="4" fill="#141414"/></svg><div class="lab" style="text-align:center">同期検定器</div>';
$('#mkSync').innerHTML=sv;
// トレンド
var t=$('#mkTrend'),tg=t.getContext('2d');var W=t.width,H=t.height;
tg.strokeStyle='#c9c6b6';for(var i=1;i<5;i++){tg.beginPath();tg.moveTo(0,H*i/5);tg.lineTo(W,H*i/5);tg.stroke()}
[['#a0271c',.35],['#27407e',.5],['#4a7d3a',.62]].forEach(function(l,k){tg.strokeStyle=l[0];tg.lineWidth=2;tg.beginPath();for(var x=0;x<W;x+=4){var yv=H*(l[1]+Math.sin(x/60+k)*.03+(x<200?(200-x)/200*.15*(k===0?1:0):0));x?tg.lineTo(x,yv):tg.moveTo(x,yv)}tg.stroke()});
var q=new URLSearchParams(location.search);
if(q.get('tab'))setTimeout(function(){showMk(q.get('tab'))},300);
if(q.get('save'))setTimeout(function(){$('#mkSave').classList.add('act')},300);
})();
