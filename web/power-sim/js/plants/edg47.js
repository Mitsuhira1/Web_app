/* 4〜7号機: 外部電源喪失と非常用ディーゼル発電機 (2026-12-30)
 * 外部電源 (故障 grid.loss) を失うと、原子炉とタービンが止まり、常用の母線につながる大きな機器 (主循環ポンプ・主給水・復水・循環水) が止まる。
 * 非常用の母線は、ディーゼルが定格の回転数に上がって遮断器が入るまで無電圧。入った後は、安全系だけが順番に起動する。
 * 1 台も入らなければ全交流電源喪失 (js/plants/sbo.js) と同じ状態になる。計器・保護は蓄電池で生きている。
 * 台数と時間:
 *  5号機 CANDU 6: Class III の 2 台。2 分以内に負荷を受けられ、1 台で停止に要る負荷を全部まかなえる (AECL CANDU 6 Technical Summary)。
 *  6号機 VVER-1200: 1 台 6.3 MW、数秒で自動起動 (NEI 2020-06、レニングラード II-2)。4 台・15 秒は推定 (安全系 4 系統に 1 台ずつ)。
 *  4号機 BN-800 の 3 台、7号機 GTHTR300 の 2 台、回転数、始動 15 秒は推定 (公表値が見つからない)。
 * sim.edg = [{ run, rpm, brk, loadPct, sp, ld }]、sim.loopLost = 外部電源なし。ld = 遮断器が入ってからの秒数 */
(function (global) {
  'use strict';
  function off(a) { for (var i = 0; i < a.length; i++) a[i] = false; }
  // n 台数、rpm 定格、up 始動の秒数、mw 1 台の容量、lim ここまで入らなければ全交流電源喪失とみなす秒数、ld 所内だけを受け持つ時の合計の負荷 [%・台]
  var U = {
    PowerPlantSimBN800: { n: 3, rpm: 1000, up: 15, lim: 40, ld: 120, norm: function (s) { off(s.pumpOn); off(s.pump2On); s.feedOn = 0; s.cwOn = false; }, safe: function (s) { for (var i = 0; i < s.ponyOn.length; i++) s.pony(i, true); } },
    PowerPlantSimCANDU6: { n: 2, rpm: 900, up: 90, lim: 180, ld: 90, norm: function (s) { off(s.pumpOn); s.feedPumps = 0; s.cwOn = false; s.pzrHeater = 0; }, safe: null },
    PowerPlantSimVVER1200: { n: 4, rpm: 1000, up: 15, lim: 40, ld: 220, norm: function (s) { off(s.pumpOn); s.feedPumps = 0; s.cwOn = false; }, safe: function (s) { s.auxFeed = true; } },
    PowerPlantSimGTHTR: { n: 2, rpm: 900, up: 15, lim: 40, ld: 80, norm: function (s) { s.precoolFans = 0; }, safe: function (s) { s.setScs(true); } }
  };
  function mk(n) { var a = []; for (var i = 0; i < n; i++) a.push({ run: false, rpm: 0, brk: false, loadPct: 0, sp: 0, ld: 0 }); return a; }
  function hook(name) {
    var E = global[name], c = U[name], S = global.PPSbo && global.PPSbo.P[name]; if (!E || !E.Simulator || !S) return;
    var p = E.Simulator.prototype; if (p.__edg) return; Object.defineProperty(p, '__edg', { value: true });
    var step = p.step, types = p.faultTypes, has = p._fhas;
    p.EDG = c;
    p.faultTypes = function () { return (types ? types.call(this) : []).concat(['grid.loss', 'edg.fail']); };
    p._fhas = function (t) { return (t === 'sbo' && !!this._acDead) || (has ? has.call(this, t) : false); };
    // 盤の操作。on = 起動 / 停止。断った時は理由の文
    p.edgCmd = function (i, on) {
      if (!this.edg) this.edg = mk(c.n); var g = this.edg[i]; if (!g || g.run === !!on) return null;
      if (on && i < this._edgBad()) return '故障中 (修理要)';
      if (!on && this.loopLost) return '外部電源が無い間は止められない';
      g.run = !!on; this._event('EDG', '非常用ディーゼル DG-' + (i + 1) + (on ? ' 起動' : ' 停止')); return null;
    };
    p.edgSet = function (i, d) { var g = this.edg && this.edg[i]; if (g) g.sp = Math.round(Math.max(-0.05, Math.min(0.05, g.sp + d * 0.005)) * 1000) / 1000; };
    p._edgBad = function () { return has && has.call(this, 'edg.fail') ? Math.max(1, Math.round(+this._fsum('edg.fail') || 1)) : 0; };
    p.step = function () {
      if (!this.edg) this.edg = mk(c.n);
      var me = this, lost = !!(has && (has.call(this, 'grid.loss') || has.call(this, 'sbo'))), sbo = !!(has && has.call(this, 'sbo')), bad = sbo ? c.n : this._edgBad(), t0 = this.t, i, on;
      if (lost && !this.loopLost) {
        this.loopLost = true; this._loopT = this._lostT = this.t; this._edgOk = false;
        if (!sbo) { this._event('GRID', '外部電源喪失'); S.hit(this, '外部電源喪失'); }
        this.edg.forEach(function (g, k) { if (k >= bad && !g.run) { g.run = true; me._event('EDG', '非常用ディーゼル DG-' + (k + 1) + ' 自動起動'); } else if (k < bad && !sbo) me._event('EDG', '非常用ディーゼル DG-' + (k + 1) + ' 起動失敗'); });
      } else if (!lost && this.loopLost) { this.loopLost = false; this._acDead = false; this.acLost = false; this._edgOk = false; this._event('GRID', '外部電源 復旧'); }
      for (i = 0; i < bad && i < c.n; i++) this.edg[i].run = false;
      if (this.loopLost) {
        on = this.edg.filter(function (g) { return g.brk; }).length;
        if (!sbo) {
          var dead = this.t - this._loopT;
          c.norm(this);
          if (!on) S.hold(this, 2, dead);
          this._acDead = !on && dead > c.lim; this.acLost = !on;
          if (on && !this._edgOk) { this._edgOk = true; this._loopT = this.t; this._event('EDG', '非常用母線 受電 (ディーゼル ' + on + ' 台)'); }
          else if (!on && this._edgOk) { this._edgOk = false; this._loopT = this.t; }
          if (this._edgOk === true && c.safe && this.t - this._loopT > 10 && !this._edgSeq) { this._edgSeq = true; c.safe(this); this._event('EDG', '安全系 順次起動 完了'); }
        }
      } else this._edgSeq = false;
      var r = step.apply(this, arguments), dt = this.t - t0, nb = Math.max(1, this.edg.filter(function (g) { return g.brk; }).length), C = global.PPBopCommon;
      if (dt > 0) this.edg.forEach(function (g) { var b = g.brk; C.edgStep(g, dt, c.rpm, c.rpm / c.up, c.rpm / 60, me.loopLost, Math.min(110, c.ld / nb), 10); g.ld = g.brk ? (b ? g.ld + dt : 0) : 0; });
      return r;
    };
  }
  Object.keys(U).forEach(hook);
  global.PPEdg = { U: U, hook: hook };
})(typeof window !== 'undefined' ? window : globalThis);
