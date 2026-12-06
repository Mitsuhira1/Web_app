// 案 B の見本(メニュー): 選ぶボタンの組を、つまみの選択スイッチの絵に置き換える(見本用。操作はしない)
(function () {
  function sw(btns) {
    btns = btns.filter(Boolean); if (!btns.length) return;
    var n = btns.length, sel = Math.max(0, btns.findIndex(function (b) { return b.classList.contains('on'); }));
    var span = n === 2 ? 80 : n === 3 ? 90 : 120, ang = n === 1 ? 0 : -span / 2 + span * sel / (n - 1);
    var s = document.createElement('span'); s.className = 'rsw';
    s.innerHTML = '<span class="rl">' + btns.map(function (b, i) {
      return '<i class="sl' + (i === sel ? ' sel' : '') + (b.disabled ? ' na' : '') + '">' + b.textContent.trim() + '</i>';
    }).join('') + '</span><b class="knob"><b class="grip" style="transform:rotate(' + ang + 'deg)"></b></b>';
    btns[0].parentNode.insertBefore(s, btns[0]);
    btns.forEach(function (b) { b.classList.add('mock-hide'); });
  }
  sw([].slice.call(document.querySelectorAll('.htab')));
  sw([].slice.call(document.querySelectorAll('.hbtn')));
  document.querySelectorAll('.cfg-g').forEach(function (g) { sw([].slice.call(g.querySelectorAll('.btn'))); });
})();
