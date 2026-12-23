/* 盤の部品を探した結果を覚えておく(軽量化。2026-12-12)。
 * 1号機の画面は毎フレーム、同じ部品を document 全体(4 万以上の要素)から何十回も探し直していた。
 * ここでは一度探した結果を覚えておき、DOM が変わってその結果が変わり得る時だけ探し直す。
 * - 要素が足された・消えた: その要素(と中身)が当てはまる探し方だけを忘れる。
 * - 属性が変わった: その属性を使う探し方だけを確かめ、当てはまり方が変わったら忘れる(style の変化は見ない)。
 * - 探す前に、まだ届いていない変化(takeRecords)も先に片付けるので、同じ処理の中で足した要素も見落とさない。
 * 返す配列は覚えている物そのもの。呼ぶ側は forEach・map などで読むだけにし、書き換えない。
 * :hover・:checked のような状態で変わる探し方(「:」を含む物)は覚えずに毎回探す。 */
(function(){
'use strict';
var cache=new Map();   // 探し方 → {a: 要素の配列, s: 同じ要素の Set, attrs: 使う属性名, comb: 子孫・子の組み合わせを含む}
var mo=null;
function attrsOf(sel){
  var r=[],m,re=/\[([\w-]+)/g;
  while((m=re.exec(sel)))r.push(m[1]);
  if(sel.indexOf('.')>=0)r.push('class');
  if(sel.indexOf('#')>=0)r.push('id');
  return r;
}
function touches(node,sel){return node.matches(sel)||!!node.querySelector(sel)}
function nodes(list){
  for(var i=0;i<list.length;i++){var n=list[i];if(n.nodeType!==1)continue;
    // 7 セグの絵と読み上げ用の字(js/seg.js)は値が変わるたびに作り直される。当てはまり得ない探し方は確かめない
    var c=n.getAttribute('class'),seg=c==='seg7'||c==='seg7sr'||c==='seg7layer';
    cache.forEach(function(e,sel){if(seg&&!e.seg)return;if(touches(n,sel))cache.delete(sel)});
    if(!cache.size)return;
  }
}
function handle(recs){
  for(var i=0;i<recs.length&&cache.size;i++){
    var m=recs[i];
    if(m.type==='childList'){nodes(m.addedNodes);nodes(m.removedNodes)}
    else if(m.type==='attributes'&&m.attributeName!=='style'){
      var el=m.target,an=m.attributeName;
      cache.forEach(function(e,sel){
        if(e.attrs.indexOf(an)<0)return;
        // 子孫・子の組み合わせを含む探し方は、祖先の属性が変わっても結果が変わり得るので、確かめずに忘れる
        if(e.comb||el.matches(sel)!==e.s.has(el))cache.delete(sel);
      });
    }
  }
}
function start(){
  if(mo)return true;
  if(!document.documentElement)return false;
  mo=new MutationObserver(handle);
  mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true});
  return true;
}
function all(sel){
  if(sel.indexOf(':')>=0||!start())return Array.prototype.slice.call(document.querySelectorAll(sel));
  handle(mo.takeRecords());
  var e=cache.get(sel);
  if(!e){
    var a=Array.prototype.slice.call(document.querySelectorAll(sel));
    e={a:a,s:new Set(a),attrs:attrsOf(sel),seg:!/^[^,]*[.#\[][^,]*$/.test(sel)||/seg7|\*|(^|[\s>+~,])(svg|span|g|use|path|text)\b|\[(?!data-(?!nolang)|id\b)|[\s>+~](?![.#\[])/.test(sel),comb:/[\s>+~]/.test(sel.replace(/\s*,\s*/g,','))};
    cache.set(sel,e);
  }
  return e.a;
}
function one(sel){
  if(sel.indexOf(':')>=0||!start())return document.querySelector(sel);
  var a=all(sel);return a.length?a[0]:null;
}
window.PPQ={all:all,one:one};
})();
