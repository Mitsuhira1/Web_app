/* 4〜7号機: 建屋の排気フィルタ (HEPA) と排気の放射線 (2026-12-30)
 * 考え方は 1号機 (js/rbmk-bop.js) と同じ: 差圧は通した分だけ増え、2.3 kPa でバイパス弁が自動で開き、2.5 kPa を超えると目詰まりで取替。
 * バイパスの間はこされず、排気ダンパを閉じると建屋にたまって放射線が上がる。値は推定。
 * 元 src(sim): 建屋へ出る放射能 (0 = 平常、25 = 大きな漏えい)、dust(sim): フィルタに付く粒の増し分 [kPa/h]
 *  4号機: 2 次 Na は放射化していない。漏れた Na が燃えた煙 (酸化 Na) がフィルタを詰まらせる
 *  5号機: 1 次重水の漏えい (トリチウムを含む蒸気は HEPA ではこせないので、こす割合が小さい)
 *  6号機: 1 次冷却材の漏えい   7号機: He の漏えい (黒鉛の粉を含む)
 * sim.vent = { open, byp, dp [kPa], rad [mSv/h 相当の指示], bad, left } */
(function (global) {
  'use strict';
  function cl(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rx(v, t, h, k) { return v + (t - v) * (1 - Math.exp(-h / k)); }
  function sum(a) { return (a || []).reduce(function (x, y) { return x + (+y || 0); }, 0); }
  var U = {
    PowerPlantSimBN800: { f: 0.02, src: function () { return 0; }, dust: function (s) { return cl(sum(s.naLeak2) * 40, 0, 6); } },
    PowerPlantSimCANDU6: { f: 0.6, src: function (s) { return cl((s.leakKgS || 0) * 0.5, 0, 25); }, dust: function (s) { return cl((s.leakKgS || 0) * 0.02, 0, 1); } },
    PowerPlantSimVVER1200: { f: 0.1, src: function (s) { return cl((s.loca || 0) * 60, 0, 25); }, dust: function (s) { return cl((s.loca || 0) * 2, 0, 1); } },
    PowerPlantSimGTHTR: { f: 0.05, src: function (s) { return cl((s._fsum ? s._fsum('he.leak') : 0) * 40, 0, 25); }, dust: function (s) { return cl((s._fsum ? s._fsum('he.leak') : 0) * 10, 0, 2); } }
  };
  var REPLACE = 1200;   // 取替の時間 [s] (1号機と同じ)
  function init() { return { open: true, byp: false, dp: 0.8, rad: 0.2, bad: false, left: 0 }; }
  function hook(name) {
    var E = global[name], c = U[name]; if (!E || !E.Simulator) return;
    var p = E.Simulator.prototype; if (p.__hepa) return; Object.defineProperty(p, '__hepa', { value: true });
    var step = p.step;
    // 盤の操作: 'open' 'close' = 排気ダンパ、'bypOpen' 'bypClose' = バイパス弁、'change' = 取替。断った時は理由の文
    p.ventCmd = function (k) {
      var v = this.vent || (this.vent = init());
      if (k === 'open' || k === 'close') { if (v.left > 0 && k === 'open') return 'フィルタ取替中'; v.open = k === 'open'; }
      else if (k === 'bypOpen' || k === 'bypClose') v.byp = k === 'bypOpen';
      else if (k === 'change') { if (v.left > 0) return 'フィルタ取替中'; if (v.open && !v.byp) return '排気ダンパを閉じるか、バイパス弁を開けてから'; v.left = REPLACE; this._event('HEPA', '排気 HEPA フィルタ 取替 開始'); }
      return null;
    };
    p.step = function () {
      var v = this.vent || (this.vent = init()), t0 = this.t, r = step.apply(this, arguments), h = this.t - t0; if (!(h > 0)) return r;
      var n = cl(this.n || 0, 0, 1.2), thru = v.open && !v.byp && !(v.left > 0), src = c.src(this);
      if (v.left > 0) { v.left -= h; if (v.left <= 0) { v.left = 0; v.dp = 0.4; v.bad = false; this._event('HEPA', '排気 HEPA フィルタ 取替 完了'); } }
      if (thru) v.dp = Math.min(4, v.dp + (0.01 + 0.02 * n + c.dust(this)) * h / 3600);
      if (v.dp > 2.3 && !v.byp && v.open && !(v.left > 0)) { v.byp = true; this._event('HEPA', '排気 HEPA バイパス弁 自動 開 (差圧 高)'); }
      if (v.dp > 2.5 && !v.bad) { v.bad = true; this._event('HEPA', '排気 HEPA フィルタ 目詰まり'); }
      v.rad = rx(v.rad, 0.2 + src * (thru && !v.bad ? c.f : 1) * (v.open ? 1 : 1.6) + (!v.open && n > 0.05 ? 4 : 0) + (v.byp && n > 0.05 ? 0.6 : 0), h, 60);
      return r;
    };
  }
  Object.keys(U).forEach(hook);
  global.PPHepa = { U: U, hook: hook };
})(typeof window !== 'undefined' ? window : globalThis);
