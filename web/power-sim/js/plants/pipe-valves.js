/* 2・3・8〜10号機の電動弁(配管操作の盤で動かす弁)の計算。2026-12-09 ユーザーの指示「RBMK と同様の雰囲気(操作方法)で実装」。
 * 1号機(rbmk-bop.js)と同じ決まり:
 * - 弁は一瞬では動かず、決まった時間(全開 ⇔ 全閉)をかけて動く。動いている途中で押すと逆へ動く。
 * - 流れる量は開度で決まる(仕切弁は少し開くと大きく流れる: VF = 1 − (1 − 開度)³)。
 * - 状態は号機の計算の中(sim.pv)に持つので、保存・マルチプレイの同期・訓練の記録にそのまま乗る。
 * 使い方(号機の engine):
 *   PPValves.install(Simulator.prototype, { msiv1: { open: 30, close: 5, init: function (ic) { return 1; }, lock: function (open) { return null|"理由"; } }, ... });
 *   コンストラクタで this._pvInit()、_substep の初めに this._pvStep(h)。流量の係数は this.pvF("msiv1")。
 * 画面からは sim.valveToggle(id) / sim.valveCmd(id, open)。 */
(function (global) {
  "use strict";
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function VF(p) { p = clamp(p, 0, 1); return 1 - Math.pow(1 - p, 3); }
  function install(proto, spec) {
    proto.PV_SPEC = spec;
    proto._pvInit = function () {
      var ic = this.ic, pv = {}, self = this;
      Object.keys(spec).forEach(function (id) { var o = spec[id].init ? spec[id].init.call(self, ic) : (spec[id].def != null ? spec[id].def : 1); pv[id] = { p: o ? 1 : 0, t: null }; });
      this.pv = pv;
    };
    proto._pvStep = function (h) {
      var pv = this.pv; if (!pv) return;
      Object.keys(spec).forEach(function (id) {
        var q = pv[id]; if (!q || q.t == null) return;
        var sp = spec[id], tr = q.t > q.p ? (sp.open || 20) : (sp.close || sp.open || 20), d = h / tr;
        if (Math.abs(q.t - q.p) <= d) { q.p = q.t; q.t = null; } else q.p += q.t > q.p ? d : -d;
      });
    };
    proto.pvPos = function (id) { var q = this.pv && this.pv[id]; return q ? q.p : (spec[id] && spec[id].def != null ? spec[id].def : 1); };   // 古い保存(弁の無い頃)は通常の開閉
    proto.pvF = function (id) { return VF(this.pvPos(id)); };
    proto.pvGo = function (id) { var q = this.pv && this.pv[id]; return q ? q.t : null; };
    // 開く(open=true)/閉じる。インターロックで止められたら理由の文を返す
    proto.valveCmd = function (id, open) {
      if (!this.pv) this._pvInit();
      var q = this.pv[id], sp = spec[id]; if (!q || !sp) return "no valve";
      var why = sp.lock ? sp.lock.call(this, open) : null;
      if (why) { if (this._event) this._event("VALVE_BLOCK", why); return why; }
      var to = open ? 1 : 0;
      q.t = q.p === to ? null : to;
      return null;
    };
    proto.valveToggle = function (id) {
      if (!this.pv) this._pvInit();
      var q = this.pv[id]; if (!q) return "no valve";
      var cur = q.t != null ? q.t : q.p;
      return this.valveCmd(id, cur < 0.5);
    };
  }
  var api = { install: install, VF: VF };
  global.PPValves = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
