/* 2・3・8〜10号機の主操作盤を 1号機の主操作盤と同じ仕様にする(css/panel-std.css と組。2026-12-06 ユーザーの指示)。
 * 1) ボタンのキャップの色(data-lens)を、ボタンの元の日本語の字から決める(英語の時も I18N_REV で元の字に戻して決める)。
 *    〜起動 = 緑 / 〜停止・トリップ・スクラム・MFT・負荷遮断 = 赤 / カバー = 橙 / 確認 = 黄 / ほか = 白(1号機と同じ)。
 * 2) 「名前・小さいランプ・ボタン 2 つ」の行(ポンプ・弁・遮断器など)は、ランプを見せず、1号機と同じ出し方にする:
 *    - 1 つ目のボタンが「起動」の行(回る機器): ランプの所に「運転」の窓を置く(点灯=運転・点滅=遷移中・消灯=停止)。
 *      起動のボタンは運転中(回り上がりを含む)に、停止のボタンは止まっている間(惰性で回り下がりを含む)に光る。
 *    - ほかの行(開/閉・入/切): 開・入のボタンは開いている(入っている)間、閉・切のボタンは閉じている(切れている)間に光る。
 *    ランプは各号機の今のコードがそのまま点け消しする(見えないだけ)。その点き方を写して光らせる。
 *    ランプの class: 点灯 = g・w・r・y・on など / 点滅 = blink / 惰性で回り下がり中 = dn(回り上がりと分けるため)。 */
(function(){
"use strict";
var ROOT=".pps-scope";   // 各号機のページで盤の所に付ける
function ja(t){t=(t||"").replace(/\s+/g," ").trim();try{if(window.PPS_RU_REV&&PPS_RU_REV[t])t=PPS_RU_REV[t];if(typeof I18N_REV!=="undefined"&&I18N_REV[t])return I18N_REV[t]}catch(e){}return t}   // ロシア語の時は英語を経て日本語に
function lensOf(t){
  if(/カバー|COVER/i.test(t))return "am";
  if(/確認$|ACK$/i.test(t))return "ye";
  if(/トリップ|TRIP|スクラム|SCRAM|MFT|負荷遮断|非常停止|停止$|^STOP$/i.test(t)&&!/復帰|リセット|RESET/i.test(t))return "rd";
  if(/起動$|^START(UP)?$/i.test(t))return "gn";
  return "";
}
// ボタンの元の日本語の字(置き換える前の字が i18n.js の _orig に残っていればそれを使う。ロシア語の訳は英語より重なりが多いので)
function jaOf(b){var o="",w=document.createTreeWalker(b,NodeFilter.SHOW_TEXT),any=false;
  while(w.nextNode()){var n=w.currentNode;try{if(typeof _orig!=="undefined"&&_orig.has(n)){o+=_orig.get(n);any=true;continue}}catch(e){}o+=n.nodeValue}
  return any?o.replace(/\s+/g," ").trim():ja(b.textContent)}
var LIT=/(^|\s)(on|g|grn|green|r|red|w|wh|wht|white|y|yel|a|am|amb)(\s|$)/;
// 4〜7号機のランプは 赤 = 入・運転、緑 = 切・停止(ほかの号機は 緑 = 運転)
if(/\/(bn800|candu6|vver1200|gthtr300)\//.test(location.pathname))LIT=/(^|\s)(on|r|red|w|y|a|am)(\s|$)/;
function rows(root){
  root.querySelectorAll(".lamp[id]").forEach(function(lp){
    var row=lp.parentElement; if(!row||row.closest("button")||lp._pps)return;
    var isB=function(c){return c.tagName==="BUTTON"}, nx=lp.nextElementSibling, box=row, bs;
    // ボタンがランプのすぐ次の入れ物(BWR の .grow など)の中にある行
    if(nx&&!isB(nx)&&[].filter.call(nx.children,isB).length===2){box=nx;bs=[].filter.call(nx.children,isB)}
    else bs=[].filter.call(row.children,isB);
    if(bs.length!==2||(box===row&&lp.nextElementSibling!==bs[0]))return;
    lp._pps=1; row.classList.add("pps-row",box===row?"pps-flat":"pps-nest"); if(box!==row)box.classList.add("pps-box");
    var pump=/起動$|^START(UP)?$/i.test(jaOf(bs[0])), st=null;
    if(pump){st=document.createElement("span");st.className="stat";st.dataset.lens="am";st.textContent="運転";lp.after(st);row.classList.add("pps-pump");}
    function sync(){
      var c=lp.className, lit=LIT.test(c), bl=/(^|\s)blink(\s|$)/.test(c), dn=/(^|\s)dn(\s|$)/.test(c);
      var on=pump?(lit&&!dn):lit;
      if(bs[0].classList.contains("on")!==on)bs[0].classList.toggle("on",on);
      if(bs[1].classList.contains("on")===on)bs[1].classList.toggle("on",!on);
      if(st){if(st.classList.contains("on")!==lit)st.classList.toggle("on",lit);if(st.classList.contains("blink")!==bl)st.classList.toggle("blink",bl);}
    }
    sync(); new MutationObserver(sync).observe(lp,{attributes:true,attributeFilter:["class"]});
    // 名前を変えない(ボタンの .on は状態から決める。各号機の .grn / .drk の色は使わない)
    bs.forEach(function(b){b.classList.remove("grn","drk")});
  });
}
/* 起動(中にランプ)・停止の 2 つ並びのボタン(BWR・GTCC の .pbtn): 停止のボタンは止まっている間(惰性で回り下がりを含む)に光る */
function pairs(root){
  root.querySelectorAll("button>.lamp[id]").forEach(function(lp){
    if(lp._ppp)return; var b0=lp.parentElement, b1=b0.nextElementSibling;
    if(!b1||b1.tagName!=="BUTTON"||b1.querySelector(".lamp")||!/停止$|^閉$|^切$|^OUT$/.test(jaOf(b1)))return;   // 相手が止める側のボタンの時だけ
    lp._ppp=1;
    // 回る機器は、見えない運転の窓を置く(js/pump-am.js がそれを見て押ボタンの点滅に写す)
    var st=null; if(/起動$|^START$/i.test(jaOf(b0))){st=document.createElement("span");st.className="stat";st.dataset.lens="am";st.textContent="運転";b0.before(st)}
    function sync(){var c=lp.className, lit=LIT.test(c), dn=/(^|\s)dn(\s|$)/.test(c), on=lit&&!dn;
      if(st){var bl0=/(^|\s)blink(\s|$)/.test(c);if(st.classList.contains("on")!==lit)st.classList.toggle("on",lit);if(st.classList.contains("blink")!==bl0)st.classList.toggle("blink",bl0)}
      if(b0.classList.contains("on")!==on)b0.classList.toggle("on",on);
      if(b1.classList.contains("on")===on)b1.classList.toggle("on",!on);
      // 「運転」の窓が無いので、遷移中は光っている方のボタンが点滅(回り上がり=起動、惰性で回り下がり=停止)
      var bl=/(^|\s)blink(\s|$)/.test(c), b0b=on&&bl, b1b=!on&&bl&&dn;
      if(b0.classList.contains("blink")!==b0b)b0.classList.toggle("blink",b0b);
      if(b1.classList.contains("blink")!==b1b)b1.classList.toggle("blink",b1b);}
    sync(); new MutationObserver(sync).observe(lp,{attributes:true,attributeFilter:["class"]});
  });
}
function lens(root){
  root.querySelectorAll("button:not([data-lens])").forEach(function(b){var l=lensOf(jaOf(b));b.dataset.lens=l||"wh"});
}
function lows(root){ // 下限側の帯(目盛りの最小から始まる帯)は 1号機と同じ斜線にする
  root.querySelectorAll(".rz,.rzone,.redz,.rzl").forEach(function(z){
    if(z.classList.contains("rzl")||parseFloat(z.style.left)<=0.01&&z.style.left!=="")z.classList.add("pps-lo");
  });
}
function run(){
  if(!document.body.classList.contains("ppstd"))return;
  document.querySelectorAll(ROOT).forEach(function(r){rows(r);pairs(r);lens(r);lows(r)});
}
function start(){
  run();
  var t=0; new MutationObserver(function(){if(!t)t=setTimeout(function(){t=0;run()},50)})
    .observe(document.body,{childList:true,subtree:true});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
window.PPStd={run:run};
})();
