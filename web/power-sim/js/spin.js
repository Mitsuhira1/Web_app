/* 回る機器の回転(全号機共通・表示用)。
 * 起動を押してから定格まで回り上がり、止めてから惰性で回り下がる。時間はシミュレータの時刻(st.t、秒)で進める。
 * 盤のランプは、この途中(遷移中)だけ点滅する。点灯=運転 / 点滅=回り上がり・回り下がりの途中 / 消灯=停止
 * (2026-12-06 ユーザーの指示「起動中は点滅だが、停止中も点滅として。ほかの部分も同様。遷移中は点滅のイメージ」)
 *
 * PPSpin.v(key, on, t, up, down): 回転の割合 0〜1。up / down は回り上がり・回り下がりの時定数(秒)
 * PPSpin.lamp(key, on, t, up, down): ランプの class の後ろに付ける文字。"" / " on" / " on blink" の代わりに
 *   {lit:点いているか, blink:点滅か, v:回転} を返す。時刻が戻った(読み込み・最初から)時は、その時の状態から始める */
(function(){
"use strict";
var m={};
function v(key,on,t,up,down){
  var tg=on?1:0, e=m[key];
  if(!e||!(t>=e.t)||t-e.t>600){e=m[key]={v:tg,t:t};return e.v;}
  var dt=t-e.t; e.t=t;
  if(dt>0){e.v+=(tg-e.v)*(1-Math.exp(-dt/(tg>e.v?up:down))); if(Math.abs(e.v-tg)<0.002)e.v=tg;}
  return e.v;
}
function lamp(key,on,t,up,down){
  var x=v(key,on,t,up,down), tr=on?x<0.95:x>0.05;
  return {lit:!!on||tr, blink:tr, v:x};
}
function now(key){return m[key]?m[key].v:0;}   // 今の回転を見るだけ(運転音 js/sound.js)
window.PPSpin={v:v,lamp:lamp,now:now};
})();
