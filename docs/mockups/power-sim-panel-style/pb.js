// 見本用: ボタンの中を「表示ランプ(.lp)」「名札(.np)」「押す物(.pb)」に分ける。
//   window.__PBSEL   … 対象のボタン
//   window.__LAMPSEL … そのうち、上に表示ランプを付けるボタン(状態のある物。ボタンが .on の時にランプが点く)
//   window.__PBMODE  … 'square' なら字はキーの上(.kf の中の .np)、それ以外は丸いボタン(名札 + .pb)
(function () {
  var sq = window.__PBMODE === 'square';
  document.querySelectorAll(window.__PBSEL).forEach(function (b) {
    if (b.classList.contains('pbw')) return;
    b.classList.add('pbw');
    var np = document.createElement('span'); np.className = 'np';
    [].slice.call(b.childNodes).forEach(function (n) {
      if (n.nodeType === 3 ? n.textContent.trim() : !n.classList.contains('go-led')) np.appendChild(n);
    });
    if (window.__LAMPSEL && b.matches(window.__LAMPSEL)) {
      var lp = document.createElement('i'); lp.className = 'lp'; b.appendChild(lp); b.classList.add('haslp');
    }
    if (sq) { var kf = document.createElement('span'); kf.className = 'kf'; kf.appendChild(np); b.appendChild(kf); }
    else { var pb = document.createElement('i'); pb.className = 'pb'; b.appendChild(np); b.appendChild(pb); }
  });
})();
