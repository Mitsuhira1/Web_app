/* 発電機の欄(54-01)の計器をそろえる(1〜9号機共通。2026-12-28)。
 * 実物の発電機盤にある、固定子電流・無効電力・力率の窓を足す。値は次の式で計算する。
 *   P: 発電機の出力、V: 端子電圧、X = 0.15 pu: 主変圧器の漏れリアクタンス、Vg = 0.97 pu: 主変圧器の二次側から見た系統の電圧(一般的な値で、この号機の公表値ではない)
 *   sinδ = P·X/(V·Vg)、Q = (V² - V·Vg·cosδ)/X、S = √(P²+Q²)、I = S/(√3·V)、力率 = P/S
 * 1 つの画面に同じ遮断器のスイッチを 2 つ置かない。主操作盤に遮断器がある号機では、この欄の方を外す */
(function () {
  'use strict';
  var U = (/\/(pwr|bwr|steam|gtcc|bn800|candu6|vver1200|gthtr300)\//.exec(location.pathname) || [])[1] || 'rbmk';
  // [定格の出力 MW, 定格の電圧 kV]
  var R = { rbmk: [500, 20], pwr: [1150, 22], bwr: [1100, 22], steam: [600, 20], gtcc: [840, 22], bn800: [885, 24], candu6: [728, 24], vver1200: [1200, 24], gthtr300: [275, 21] }[U];
  var X = 0.15, VG = 0.97, W = [['固定子電流', 'gpI', 'kA'], ['無効電力', 'gpQ', 'Mvar'], ['力率', 'gpF', 'cosφ']], kv = 0;
  function calc(mw, v) {
    var p = mw / R[0], u = v / R[1]; if (!(p > 0.001) || !(u > 0.1)) return [0, 0, null];
    var s = Math.min(1, p * X / (u * VG)), q = (u * u - u * VG * Math.sqrt(1 - s * s)) / X, a = Math.sqrt(p * p + q * q);
    return [a * R[0] / (Math.sqrt(3) * v), q * R[0], p / a];
  }
  // 励磁 上げ/下げ: AVR の電圧設定を 1 回に 0.5 %、±5 % まで動かす。電圧と、上の式の無効電力・力率・電流が付いて変わる(1号機は前からある)。
  // 同期検定 入/切(8・9号機。4〜7号機は js/ops47.js): 切の間は検定器の針が止まり、遮断器を入れられない。状態は計算の側に置く(保存・マルチがそのまま運ぶ)
  function sim() {
    var f = { bn800: 'bn800Sim', candu6: 'candu6Sim', vver1200: 'vverSim', gthtr300: 'gthtrSim' }[U], s = null;
    try { s = f ? window[f]() : window['__' + U + 'Bop'].sim; } catch (e) {}
    if (s && s.excPu == null) s.excPu = 0; if (s && s.syncOn == null) s.syncOn = false; return s;
  }
  var SY = U === 'steam' || U === 'gtcc';
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-gp]'), s = b && sim(); if (!s || b.classList.contains('nogo')) return;
    var k = b.dataset.gp; if (k === 'sy1' || k === 'sy0') s.syncOn = k === 'sy1'; else s.excPu = Math.round(Math.max(-0.05, Math.min(0.05, s.excPu + (k === 'up' ? 0.005 : -0.005))) * 1000) / 1000;
    lamps(s);
  });
  function lamps(s) { if (!SY) return; [].forEach.call(document.querySelectorAll('[data-gp^="sy"]'), function (b) { b.classList.toggle('on', (b.dataset.gp === 'sy1') === !!s.syncOn); }); }
  function cell(n, a, b, k) { var d = document.createElement('div'); d.innerHTML = '<span class="lab">' + n + '</span><span class="brow b2"><button data-gp="' + k[0] + '">' + a + '</button><button data-gp="' + k[1] + '">' + b + '</button></span>'; return d; }
  function txt(id, t) { var e = document.getElementById(id); if (e && e.textContent !== t) e.textContent = t; }
  function mount() {
    var tag = [].filter.call(document.querySelectorAll('.tagplate'), function (e) { return e.textContent.trim() === '54-01'; })[0], P = tag && tag.closest('.panel');
    if (!P || P.__gp) return; P.__gp = 1;
    var box = P.querySelector('.gsw .kvc');
    W.forEach(function (w) {
      var d = document.createElement('div'); d.className = 'kv';
      d.innerHTML = '<span class="lab">' + w[0] + '</span><span class="dig w104"><span id="' + w[1] + '">0</span><span class="unit">' + w[2] + '</span></span>'; box.appendChild(d);
    });
    if (U !== 'rbmk') { var b = P.querySelector('[data-bact="brk-open"],[data-act="brk-open"]'), c = b && b.closest('.pps-cells>div'); if (c) c.remove(); }
    if (U !== 'rbmk') { var av = P.querySelector('[data-bact="avr-off"]'), cs = P.querySelector('.gsw .pps-cells'), at = av && av.closest('.pps-cells>div'); if (cs) { var ex = cell('励磁', '下げ', '上げ', ['dn', 'up']); if (at) at.parentNode.insertBefore(ex, at.nextSibling); else cs.insertBefore(ex, cs.firstChild); if (SY) cs.insertBefore(cell('同期検定', '切', '入', ['sy0', 'sy1']), ex.nextSibling); if (SY && window.PPCtl) PPCtl.sel([cs.querySelector('[data-gp="sy0"]'), cs.querySelector('[data-gp="sy1"]')]); } }
    var D = window.PPDial, f = D && D.set; if (!f) return;
    if (SY && D.sync) { var fs = D.sync; D.sync = function (id, ph, sl, t) { var s = sim(); return fs.call(this, id, ph, sl, t, !s || s.syncOn || !!ph === false && !sl); }; }
    D.set = function (id, v) {
      if (/^(dGen|b7d|c8d)Kv$/.test(id)) { var s0 = sim(); if (s0) { v = (+v || 0) * (1 + (s0.excPu || 0)); lamps(s0); } kv = +v || 0; return f.call(this, id, v); }
      if (/^(dGen|b7d|c8d)MW$/.test(id)) { var r = calc(+v || 0, kv); txt('gpI', r[0].toFixed(1)); txt('gpQ', r[1].toFixed(0)); txt('gpF', r[2] === null ? '---' : r[2].toFixed(2)); }
      return f.apply(this, arguments);
    };
  }
  window.PPGen = { mount: mount, calc: calc };
})();
