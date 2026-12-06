/* 1号機の主操作盤(#main-c)の押ボタンを押した時の音。
 * 鳴らすのは、実物の押ボタンを録った短い機械のクリック音のファイルだけ(合成した音は使わない)。
 * ファイルは #main-c の data-click-src に書く(例: data-click-src="audio/panel-click.mp3")。
 * 空の間は何も鳴らさない(読み込みもしない)。警報ブザーは鳴らさない。
 * マウス・指は押した瞬間(pointerdown)、キーボードは Enter / Space を押した瞬間に鳴らす。 */
(function () {
  'use strict';
  var main = document.getElementById('main-c');
  if (!main) return;
  var src = main.getAttribute('data-click-src');
  if (!src) return;
  var AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  var ctx = null, buf = null, loading = false, last = 0;
  function load() {
    if (loading) return;
    loading = true;
    try { ctx = new AC(); } catch (e) { return; }
    fetch(src).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(function (a) { return new Promise(function (ok, ng) { ctx.decodeAudioData(a, ok, ng); }); })
      .then(function (b) { buf = b; })
      .catch(function () { buf = null; });   // 無い・読めない時は鳴らさないだけ
  }
  function play() {
    if (!buf || !ctx) return;
    var now = performance.now();
    if (now - last < 40) return;                 // 同じ押下で 2 回鳴らさない
    last = now;
    if (ctx.state === 'suspended') ctx.resume();
    var s = ctx.createBufferSource(), g = ctx.createGain();
    g.gain.value = 0.7;
    s.buffer = buf; s.connect(g); g.connect(ctx.destination); s.start();
  }
  function target(e) {
    var b = e.target && e.target.closest ? e.target.closest('button') : null;
    return b && main.contains(b) && !b.disabled ? b : null;   // 効かない(.nogo)ボタンも、押せば沈む
  }
  load();   // 音の準備は先に済ませる(鳴らすのは押した時だけ。止まっている AudioContext は押した時に動かす)
  main.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || !target(e)) return;
    play();
  }, true);
  main.addEventListener('keydown', function (e) {
    if (e.repeat || (e.key !== 'Enter' && e.key !== ' ') || !target(e)) return;
    play();
  }, true);
})();
