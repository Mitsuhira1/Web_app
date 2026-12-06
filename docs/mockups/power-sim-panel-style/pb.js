// 見本用: ボタンの中を「枠(.kf)」と「字の書いたキャップ(.np)」に分ける。
//   window.__PBSEL … 対象のボタン
(function () {
  document.querySelectorAll(window.__PBSEL).forEach(function (b) {
    if (b.classList.contains('pbw')) return;
    b.classList.add('pbw');
    var np = document.createElement('span'); np.className = 'np';
    [].slice.call(b.childNodes).forEach(function (n) {
      if (n.nodeType === 3 ? n.textContent.trim() : !n.classList.contains('go-led')) np.appendChild(n);
    });
    var kf = document.createElement('span'); kf.className = 'kf'; kf.appendChild(np); b.appendChild(kf);
  });
})();
