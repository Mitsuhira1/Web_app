/* 見本: 2号機 PWR 主操作盤の下の段。余熱除去出口・安全注入の窓を、安全系の余熱除去・安全注入のボタンの下へ移す */
(function(){var rows=document.querySelectorAll('#desk .safe3 .oprow');
[['wRhr',0],['wSi',1]].forEach(function(a){var w=document.getElementById(a[0]),cell=w.parentNode;cell.classList.add('sfwin');rows[a[1]].appendChild(cell);});
document.getElementById('wRhr').previousElementSibling.textContent='出口 ℃';
document.getElementById('wSi').previousElementSibling.textContent='流量 t/h';})();
