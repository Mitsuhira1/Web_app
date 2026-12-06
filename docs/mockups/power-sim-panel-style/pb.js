// 見本用: ボタンの中を「名札(.np)」と「押す物(.pb)」に分ける。window.__PBSEL のボタンが対象。
(function () {
  document.querySelectorAll(window.__PBSEL).forEach(function (b) {
    if (b.classList.contains('pbw')) return;
    b.classList.add('pbw');
    var np = document.createElement('span'); np.className = 'np';
    [].slice.call(b.childNodes).forEach(function (n) {
      if (n.nodeType === 3 ? n.textContent.trim() : !n.classList.contains('go-led')) np.appendChild(n);
    });
    var pb = document.createElement('i'); pb.className = 'pb';
    b.appendChild(np); b.appendChild(pb);
  });
})();
