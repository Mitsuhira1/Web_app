/* 4〜7号機の盤に足した操作(2026-12-30)。1号機にあって 4〜7号機に無かった物を、同じ形で置く。
 *   65-01 インターロック(使用/除外 12 項目)… 計算の側(js/plants/engine-*.js の byp と BYP_DEF)が見る
 *   物理起動・1/M … 基準・記録と外挿、計数時間(1・10・100 秒)。計数の窓は、選んだ時間だけ数えた平均を出す
 *   同期検定器 入/切 … 切の間は遮断器を入れられない(sim.syncOn)
 * 状態は全部 sim に置く(保存・巻き戻し・マルチがそのまま運ぶ)。 */
(function () {
  'use strict';
  function api() { return window.PowerPlantSimBN800 || window.PowerPlantSimCANDU6 || window.PowerPlantSimVVER1200 || window.PowerPlantSimGTHTR; }
  function defs() { return api().BYP_DEF; }
  function pois(mu) { if (mu > 60) { var u = Math.random() || 1e-9, v = Math.random(); return Math.max(0, Math.round(mu + Math.sqrt(mu) * Math.sqrt(-2 * Math.log(u)) * Math.cos(6.2832 * v))); } var L = Math.exp(-mu), k = 0, p = 1; do { k++; p *= Math.random(); } while (p > L); return k - 1; }
  window.PPOps47 = {
    keys: function () { return defs().map(function (d) { return d[0]; }); },
    ilk: function (ttl) {
      return '<div class="panel ilkp">' + ttl('インターロック', '65-01') + '<div class="ilkg ilk47">' + defs().map(function (d) {
        return '<div><span class="pps-npl">' + d[1] + '<small>' + d[2] + '</small></span><span class="brow b2"><button data-bact="byp-' + d[0] + '-off" data-bo="byp_' + d[0] + '_off">使用</button><button data-bact="byp-' + d[0] + '-on" data-bo="byp_' + d[0] + '_on">除外</button></span></div>';
      }).join('') + '</div></div>';
    },
    su: function (ttl, tag, unit) {
      function w(n, k, u) { return '<div class="kv"><span class="lab">' + n + '</span><span class="dig w104"><span data-bv="' + k + '">0</span><span class="unit">' + u + '</span></span></div>'; }
      return '<div class="panel fix">' + ttl('物理起動・1/M', tag) + '<div class="fz">' + w('1/M 現在値', 'suInv', '比') + w('臨界 予測', 'suPred', unit) + '</div>' +
        '<div class="pps-cells"><div><span class="lab">1/M</span><span class="brow b2"><button data-bact="su-ref">基準</button><button data-bact="su-rec">記録</button></span></div>' +
        '<div><span class="lab">計数時間</span><span class="brow b3"><button data-bact="ctime-1" data-bo="ct_1">1 s</button><button data-bact="ctime-10" data-bo="ct_10">10 s</button><button data-bact="ctime-100" data-bo="ct_100">100 s</button></span></div></div></div>';
    },
    // 非常用ディーゼル(61-21)と排気 HEPA(61-31)。計算は js/plants/edg47.js・hepa47.js (2026-12-30)
    dg: function (ttl) {
      var n = api().Simulator.prototype.EDG.n, h = '', i;
      function d(k, u) { return '<span class="dig w92"><span data-bv="' + k + '">0</span><span class="unit">' + u + '</span></span>'; }
      for (i = 1; i <= n; i++) h += '<span class="lab">DG-' + i + '</span><span class="brow b2"><button data-bact="dg-start-' + i + '" data-lens="rd" data-bo="dg' + i + 'On">起動</button><button data-bact="dg-stop-' + i + '" data-lens="gn" data-bo="dg' + i + 'Off">停止</button></span>' +
        '<span class="ind sq" data-lens="rd" data-bo="dg' + i + 'Brk">受電</span>' + d('dg' + i + 'R', 'rpm') + d('dg' + i + 'L', '%') + '<span class="brow b2"><button data-bact="dg-dn-' + i + '">下げ</button><button data-bact="dg-up-' + i + '">上げ</button></span>';
      return '<div class="panel fix">' + ttl('非常用ディーゼル', '61-21') + '<div class="dg47" data-u="23"><span></span><span class="lab">運転</span><span class="lab">遮断器</span><span class="lab">回転数</span><span class="lab">負荷</span><span class="lab">速度設定</span>' + h + '</div></div>';
    },
    vent: function (ttl) {
      function b(n, x, y) { return '<div><span class="lab">' + n + '</span><span class="brow b2"><button data-bact="vent-' + x[0] + '" data-lens="rd" data-bo="' + x[1] + '">開</button><button data-bact="vent-' + y[0] + '" data-lens="gn" data-bo="' + y[1] + '">閉</button></span></div>'; }
      function w(n, k, u) { return '<div class="kv"><span class="lab">' + n + '</span><span class="dig w104"><span data-bv="' + k + '">0</span><span class="unit">' + u + '</span></span></div>'; }
      return '<div class="panel fix">' + ttl('排気 HEPA', '61-31') + '<div class="fz">' + w('差圧', 'veDp', 'kPa') + w('放射線', 'veRad', 'mSv/h') + '</div><div class="pps-cells">' +
        b('排気ダンパ', ['open', 'veO'], ['close', 'veC']) + b('バイパス弁', ['bypOpen', 'veBO'], ['bypClose', 'veBC']) + '<div><span class="lab">フィルタ</span><button data-bact="vent-change" data-lens="am" data-bo="veCh">取替</button></div></div></div>';
    },
    sync: '<div><span class="lab">同期検定</span><span class="brow b2"><button data-bact="sync-off" data-bo="syOff">切</button><button data-bact="sync-on" data-bo="syOn">入</button></span></div>',
    act: function (sim, a, x) {
      var m, s = sim.su;
      if ((m = /^dg-(start|stop|up|dn)-(\d)$/.exec(a))) { if (m[1] === 'up' || m[1] === 'dn') { sim.edgSet(+m[2] - 1, m[1] === 'up' ? 1 : -1); return true; } return sim.edgCmd(+m[2] - 1, m[1] === 'start') || true; }
      if ((m = /^vent-(open|close|bypOpen|bypClose|change)$/.exec(a))) return sim.ventCmd(m[1]) || true;
      if ((m = /^byp-([a-z0-9]+)-(on|off)$/.exec(a))) { sim.bypass65(m[1], m[2] === 'on'); return true; }
      if (a === 'sync-on' || a === 'sync-off') { sim.syncOn = a === 'sync-on'; return true; }
      if ((m = /^ctime-(1|10|100)$/.exec(a))) { s.ct = +m[1]; s.g = 0; s.mu = 0; return true; }
      if (a === 'su-ref') { if (!(s.cps > 0)) return '計数率が範囲外'; s.ref = s.cps; s.x = [x]; s.y = [1]; return true; }
      if (a === 'su-rec') { if (!(s.ref > 0)) return '先に基準を押す'; if (!(s.cps > 0)) return '計数率が範囲外'; s.x.push(x); s.y.push(s.ref / s.cps); if (s.x.length > 12) { s.x.splice(1, 1); s.y.splice(1, 1); } return true; }
      return null;
    },
    // 配管操作「復水・循環水」の設定器(4〜6号機。2026-12-30): 復水器 水位・脱気器 水位・脱気器 圧力。設定は復水の計算 (js/bop-common.js の fc) に置く
    condSp: function (px, bopOf, pRated, tag) {
      if (!window.PPSMA) return;
      function F() { var b = bopOf(), f = b && b.fc; return f ? f.state || f : null; }
      function mk(id, name, no, lo, hi, unit, dec, cells, sgn, get, put, pv, st) {
        function go(d) { var f = F(); if (f) put(f, Math.max(lo, Math.min(hi, Math.round((get(f) + d * st) * 100) / 100))); }
        PPSMA.add({ id: px + id, kind: 'sp', name: name, tag: tag + no, lo: lo, hi: hi, unit: unit, dec: dec, sgn: sgn, cells: cells,
          sp: function () { var f = F(); return f ? get(f) : 0; }, pv: function () { var f = F(); return f ? pv(f) : NaN; }, dn: function () { go(-1); }, up: function () { go(1); } });
      }
      mk('hws', '復水器 水位設定', '1', -200, 200, 'mm', 0, 4, true, function (f) { return f.hw.set || 0; }, function (f, v) { f.hw.set = v; }, function (f) { return f.hw.level; }, 10);
      mk('das', '脱気器 水位設定', '2', 1.5, 2.7, 'm', 2, 3, false, function (f) { return f.da.set == null ? 2.1 : f.da.set; }, function (f, v) { f.da.set = v; }, function (f) { return f.da.level; }, 0.05);
      mk('dps', '脱気器 圧力設定', '3', 0.3, 0.9, 'MPa', 2, 3, false, function (f) { return f.da.pset == null ? pRated : f.da.pset; }, function (f, v) { f.da.pset = v; }, function (f) { return f.da.press; }, 0.01);
    },
    // cps: 今の計数率(検出器の範囲の外は 0)。選んだ計数時間ごとに、数えた個数から出し直す
    step: function (sim, dt, cps) {
      var s = sim.su; if (!s || !(dt > 0)) return;
      if (!(cps > 0)) { s.cps = 0; s.g = 0; s.mu = 0; return; }
      if (!s.cps) { s.cps = pois(cps * s.ct) / s.ct; s.g = 0; s.mu = 0; }
      s.g += dt; s.mu += cps * dt; if (s.g >= s.ct) { s.cps = pois(s.mu) / s.g; s.g = 0; s.mu = 0; }
    },
    fill: function (sim, V, O, key, dec) {
      var s = sim.su, n = s.x.length, fm = function (v, d) { return v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); };
      if (s.cps > 0) V[key] = fm(s.cps, s.cps < 10 ? 1 : 0);
      V.suInv = s.ref > 0 && s.cps > 0 ? fm(Math.min(9.999, s.ref / s.cps), 3) : '----';
      var p = null; if (n > 1) { var a = n - 1, b = n - 2, dy = s.y[b] - s.y[a]; if (dy > 1e-4) p = s.x[a] + s.y[a] * (s.x[a] - s.x[b]) / dy; }
      V.suPred = p !== null && Math.abs(p) < 9999 ? fm(p, dec) : '----';
      (sim.edg || []).forEach(function (g, i) { var k = 'dg' + (i + 1); V[k + 'R'] = g.rpm.toFixed(0); V[k + 'L'] = g.loadPct.toFixed(0); if (O) { O[k + 'On'] = g.run; O[k + 'Off'] = !g.run; O[k + 'Brk'] = g.brk; } });
      var q = sim.vent; if (q) { V.veDp = q.dp.toFixed(2); V.veRad = q.rad.toFixed(1); if (O) { O.veO = q.open; O.veC = !q.open; O.veBO = q.byp; O.veBC = !q.byp; O.veCh = q.left > 0 || q.bad; } }
      if (!O) return;
      defs().forEach(function (d) { O['byp_' + d[0] + '_on'] = !!sim.byp[d[0]]; O['byp_' + d[0] + '_off'] = !sim.byp[d[0]]; });
      [1, 10, 100].forEach(function (c) { O['ct_' + c] = s.ct === c; }); O.syOn = !!sim.syncOn; O.syOff = !sim.syncOn;
    }
  };
  [['BN800', 'b7', '__b7bop', 0.69], ['CANDU6', 'c8', '__c8bop', 0.46], ['VVER1200', 'v9', '__v9bop', 0.69]].forEach(function (a) {
    if (window['PowerPlantSim' + a[0]]) PPOps47.condSp(a[1], function () { return window[a[2]]; }, a[3], '53-3');
  });
})();
