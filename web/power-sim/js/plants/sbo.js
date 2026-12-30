/* 4〜7号機: 全交流電源喪失 (SBO)。故障 sbo を入れると、交流で動く機器が全部止まる (2026-12-23)
 * 外部電源と非常用ディーゼルを両方失った状態。計器・保護・弁は蓄電池で生きているとする。画面には何も足さない。
 *  4号機 BN-800: 1 次・2 次の Na ポンプ、給水、循環水が停止。残るのは空気冷却器 AHX の自然通風と Na の自然循環 (AHX と ダンパは運転員が開く)。
 *  5号機 CANDU 6: HTP・給水・循環水・停止時冷却が停止。SG の残り水が蒸発して冷やす。主蒸気安全弁 MSSV を手で開けて主蒸気圧を 0.35 MPa より下げると、
 *    ダウジングタンクの水が落差で SG に入る (EWS。圧力と流量 4 基で 40 kg/s は推定)。
 *  6号機 VVER-1200: ГЦН・給水・補給・高圧注入・余熱除去が停止。電源喪失から 30 秒で СПОТ の弁が自然に開く (30 秒は推定)。値 2 = 弁が開かず手動で開ける。
 *  7号機 GTHTR300: スクラムと GT トリップ。送風機・停止時冷却系が止まり、崩壊熱は受動の炉容器冷却 VCS だけで逃がす。
 */
(function (global) {
  'use strict';
  function off(a) { for (var i = 0; i < a.length; i++) a[i] = false; }
  var P = {
    PowerPlantSimBN800: {
      hit: function (s, y) { s.scram(y || '全交流電源喪失'); s.tgTrip && s.tgTrip(y || '全交流電源喪失'); },
      hold: function (s) { off(s.pumpOn); off(s.pump2On); if (s.ponyOn) off(s.ponyOn); s.feedOn = 0; s.cwOn = false; }
    },
    PowerPlantSimCANDU6: {
      hit: function (s, y) { s.tripSDS1(y || '全交流電源喪失'); s.tgTrip(y || '全交流電源喪失'); },
      hold: function (s) { off(s.pumpOn); s.feedPumps = 0; s.cwOn = false; s.sdcOn = false; s.pzrHeater = 0; },
      after: function (s, dt) {
        if (s.steamP > 0.35) return;
        if (!s._ewsMsg) { s._ewsMsg = true; s._event('EWS', 'ダウジングタンクから SG へ落差で給水'); }
        for (var i = 0; i < 4; i++) if (s.sgLevel[i] < 0) s.sgLevel[i] = Math.min(0, s.sgLevel[i] + 10 / 9000 * dt);
      }
    },
    PowerPlantSimVVER1200: {
      hit: function (s, y) { s.tripAZ(y || '全交流電源喪失'); s.tgTrip(y || '全交流電源喪失'); },
      hold: function (s, v, t) {
        off(s.pumpOn); s.feedPumps = 0; s.auxFeed = false; s.cwOn = false; s.rhrOn = false; s.makeup = 'off'; s.boronRate = 0;
        s.pzrLvlAuto = false; s.charging = 0.5; s.pzrAuto = false; s.pzrHeater = 0; s.pzrSpray = 0;
        if (v !== 2 && t > 30 && !s.spot && !s._spotAuto) { s._spotAuto = true; s.setSpot(true); }
      }
    },
    PowerPlantSimGTHTR: {
      hit: function (s, y) { s.scramTrip(y || '全交流電源喪失'); s.tgTrip(y || '全交流電源喪失'); },
      hold: function (s) { s.precoolFans = 0; s.scs = false; s.sfc = false; }
    }
  };
  function hook(name) {
    var E = global[name], c = P[name]; if (!E || !E.Simulator) return;
    var p = E.Simulator.prototype; if (p.__sbo) return; Object.defineProperty(p, '__sbo', { value: true });
    var step = p.step, types = p.faultTypes;
    p.faultTypes = function () { return (types ? types.call(this) : []).concat(['sbo']); };
    p.step = function () {
      var on = this._fhas && this._fhas('sbo');
      if (!on) { if (this._sboT != null) { this._sboT = null; this._spotAuto = false; this._ewsMsg = false; } return step.apply(this, arguments); }
      if (this._sboT == null) { this._sboT = this.t; this._event('SBO', '全交流電源喪失 (外部電源・非常用ディーゼル)'); c.hit(this); }
      c.hold(this, this._fv('sbo'), this.t - this._sboT);
      var t0 = this.t, r = step.apply(this, arguments);
      if (c.after) { c.after(this, this.t - t0); }
      return r;
    };
  }
  Object.keys(P).forEach(hook);
  global.PPSbo = { hook: hook, P: P };
})(typeof window !== 'undefined' ? window : globalThis);
