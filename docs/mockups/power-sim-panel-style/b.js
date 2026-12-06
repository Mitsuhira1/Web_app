// 案 B の見本: 主盤面の起動/停止ボタンと選ぶボタンを、つまみのスイッチの絵に置き換える(見本用。操作はしない)
(function () {
  var mc = document.getElementById('main-c');
  function q(s) { return mc.querySelector(s); }
  function sw(btns, sel, kind) {
    btns = btns.filter(Boolean); if (!btns.length) return;
    var labels = btns.map(function (b) { return b.textContent.trim(); });
    var n = labels.length, ang;
    if (kind === 'pistol') ang = sel ? 35 : -35;
    else ang = n === 2 ? (sel ? 40 : -40) : [-45, 0, 45][sel];
    var s = document.createElement('span');
    s.className = 'rsw ' + (kind === 'pistol' ? 'pistol' : 'sel' + n);
    var knob = '<b class="knob"><b class="grip" style="transform:rotate(' + ang + 'deg)"></b></b>';
    var lab = function (i) { return '<i class="sl' + (i === sel ? ' sel' : '') + '">' + labels[i] + '</i>'; };
    s.innerHTML = '<span class="rl">' + labels.map(function (l, i) { return lab(i); }).join('') + '</span>' + knob;   // 位置の字は上、つまみは下
    btns[0].parentNode.insertBefore(s, btns[0]);
    btns.forEach(function (b) { b.classList.add('mock-hide'); });
  }
  var on = function (b) { return b && b.classList.contains('on') ? 1 : 0; };
  for (var i = 0; i < 8; i++) {
    var st = q('[data-st="mcp' + i + '"]').dataset.state;
    sw([q('[data-pump="' + i + '"][data-pumact="off"]'), q('[data-pump="' + i + '"][data-pumact="on"]')], st === 'run' || st === 'start' ? 1 : 0, 'pistol');
  }
  ['1', '2', 'd'].forEach(function (k, j) {
    var st = q('[data-st="' + ['eccsP1', 'eccsP2', 'eccsD'][j] + '"]').dataset.state;
    sw([q('[data-act="eccs-stop-' + k + '"]'), q('[data-act="eccs-start-' + k + '"]')], st === 'run' || st === 'start' ? 1 : 0, 'pistol');
  });
  sw([q('#rodManBtnC'), q('#rodAutoBtnC')], on(q('#rodAutoBtnC')));
  var g = [].slice.call(mc.querySelectorAll('.grpBtn')); sw(g, Math.max(0, g.findIndex(on)));
  sw([q('#feedManBtnC'), q('#feedAutoBtnC')], on(q('#feedAutoBtnC')));
  var d = [].slice.call(mc.querySelectorAll('.demBtn')); sw(d, Math.max(0, d.findIndex(on)));
  sw([q('[data-act="msiv-close"]'), q('[data-act="msiv-open"]')], on(q('[data-act="msiv-open"]')), 'pistol');
  var v = [q('[data-act="eccs-v-auto"]'), q('[data-act="eccs-v-open"]'), q('[data-act="eccs-v-close"]')]; sw(v, Math.max(0, v.findIndex(on)));
  // 熱出力補正: 1 つの切り替えボタン → 切/入 の選択スイッチ
  var tc = q('[data-act="tcorr-toggle"]');
  if (tc) {
    var s = document.createElement('span'); s.className = 'rsw sel2'; s.style.flex = 'none';
    var lit = on(tc);
    s.innerHTML = '<span class="rl"><i class="sl' + (lit ? '' : ' sel') + '">切</i><i class="sl' + (lit ? ' sel' : '') + '">入</i></span><b class="knob"><b class="grip" style="transform:rotate(' + (lit ? 40 : -40) + 'deg)"></b></b>';
    tc.parentNode.insertBefore(s, tc); tc.classList.add('mock-hide');
  }
})();
