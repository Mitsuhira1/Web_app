// 見本用: AZ-5 の箱を、右の列から真ん中の列の「警報」の下へ移す(右の列にランプの分の高さを空けるため)。
(function () {
  var az = document.querySelector('#main-c .azbox'), al = document.getElementById('tilesC').closest('.panel');
  al.parentNode.insertBefore(az, al.nextSibling);
  az.style.flex = 'none';
  // 記録計の高さが変わるので描き直させる(本番では drawTrend の大きさの判定に高さも入れる)
  var tr = document.getElementById('trendC'); if (tr) tr.width = 1;
})();
