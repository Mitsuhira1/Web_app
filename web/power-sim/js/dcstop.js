/* 盤面上部(全号機共通・css/dcstop.css と組): メッセージ欄の時刻と、表示中の画面名(メッセージ欄・青い帯)を更新する。
 * 時刻は data-dcs-clock に書いた id の窓の文字を写す(1号機は data-bind で直接)。画面名は選択中(.sel / .on)の .dcs-tab から取る。 */
(function(){
"use strict";
function put(sel,txt){document.querySelectorAll(sel).forEach(function(e){if(e.textContent!==txt)e.textContent=txt})}
function upd(){
  document.querySelectorAll("[data-dcs-clock]").forEach(function(t){
    var s=document.getElementById(t.getAttribute("data-dcs-clock"));
    if(s){var v=s.textContent.trim();if(t.textContent!==v)t.textContent=v}
  });
  var b=document.querySelector(".dcs-tab.sel,.dcs-tab.on");
  if(b){var n=b.textContent.trim();put(".dcs-view",n);put(".dcs-vname",n);put(".dcs-ven",b.getAttribute("data-dcs-en")||"")}
}
document.addEventListener("click",function(){setTimeout(upd,0)},true);
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",upd);else upd();
setInterval(upd,250);
})();
