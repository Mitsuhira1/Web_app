/* 2・3・8〜10号機 共通の故障の仕組み (1号機 engine.js と同じ API・同じ意味)
 * - 故障は「式に入る量」を変えるだけ。結果は各号機の式から出る (演出しない)。
 * - 計器故障 (sensor) は getState() の値を指示値に置き換え、真値は trueValues に分ける。
 *   保護系 (自動スクラム・MFT など) は真値で動く。制御 (給水自動など) は号機側が _fInd() で指示値を使う。
 * 使い方: PPSFaults.install(Simulator.prototype, { channels: { pressure: ['primaryPressureMPa'], ... },
 *                                                  capture: { 'valve.turbineStuck': function(){ return this.turbineValve; } },
 *                                                  onInject: function(entry){...}, onClear: function(entry){...} });
 * 号機の _substep からは this._fv(type) (最後に入れた同じ種類の値、無ければ null)、
 * this._fsum(type) (値の合計)、this._fInd(channel, trueValue) (指示値) を読む。
 */
(function (global) {
  'use strict';
  function list(sim) { if (!sim._fl) { sim._fl = []; sim._fseq = 0; sim._fsens = {}; } return sim._fl; }
  function noiseOf(s, t) { return s.amp * (Math.sin(t * 7.3 + s.phase) * 0.6 + Math.sin(t * 13.7 + s.phase * 2.7) * 0.4); }

  function install(Proto, opt) {
    opt = opt || {};
    var CH = opt.channels || {};
    var CAP = opt.capture || {};
    var origGet = Proto.getState;

    Proto._fTrue = function (ch) { // 計器のチャンネルの真値 (状態の最初のキー)
      var keys = CH[ch]; if (!keys) return 0;
      var st = origGet.call(this); return st[keys[0]];
    };
    Proto._fTrueAll = function (ch) { // そのチャンネルの全キーの真値 (固着の記録用)
      var keys = CH[ch] || [], st = origGet.call(this), o = {};
      for (var i = 0; i < keys.length; i++) o[keys[i]] = st[keys[i]];
      return o;
    };
    Proto._fInd = function (ch, v) { // 指示値 (計器故障の上乗せ)
      var s = this._fsens && this._fsens[ch];
      if (!s) return v;
      if (s.mode === 'freeze') return s.frozen;
      if (s.mode === 'noise') return v + noiseOf(s, this.t);
      return v + s.base + s.rate * (this.t - s.tRef); // bias (rate=0) / drift
    };
    Proto._fv = function (type) {
      var l = list(this), v = null;
      for (var i = 0; i < l.length; i++) if (l[i].type === type) v = l[i].value;
      return v;
    };
    Proto._fhas = function (type) {
      var l = list(this);
      for (var i = 0; i < l.length; i++) if (l[i].type === type) return true;
      return false;
    };
    Proto._fcount = function (type, target) { // 同じ種類の数 (target を渡すとその対象だけ)
      var l = list(this), n = 0;
      for (var i = 0; i < l.length; i++) if (l[i].type === type && (target == null || l[i].target == null || l[i].target === target)) n++;
      return n;
    };
    Proto._fsumT = function (type, target) { // 対象ごとの値の合計 (target 無しの故障は既定の対象 dflt 扱い)
      var l = list(this), s = 0;
      for (var i = 0; i < l.length; i++) if (l[i].type === type && (l[i].target || null) === (target || null)) s += (+l[i].value || 0);
      return s;
    };
    Proto._fsum = function (type) {
      var l = list(this), s = 0;
      for (var i = 0; i < l.length; i++) if (l[i].type === type) s += (+l[i].value || 0);
      return s;
    };
    Proto.injectFault = function (spec) {
      if (!spec || !spec.type) throw new Error('injectFault: type required');
      var l = list(this);
      var id = spec.id || ('F' + (++this._fseq));
      var value = spec.value != null ? spec.value : null;
      if (value == null && CAP[spec.type]) value = CAP[spec.type].call(this, spec);
      var e = { id: id, type: spec.type, value: value, channel: spec.channel || null, mode: spec.mode || null,
                target: spec.target != null ? spec.target : null, tInjected: this.t };
      l.push(e);
      if (spec.type === 'sensor') {
        if (!CH[spec.channel]) throw new Error('injectFault: unknown channel ' + spec.channel);
        var tv = this._fTrue(spec.channel), m = spec.mode || 'bias';
        this._fsens[spec.channel] = { mode: m, base: m === 'bias' ? (value || 0) : 0, rate: m === 'drift' ? (value || 0) : 0,
          tRef: this.t, frozen: tv, frozenKeys: this._fTrueAll(spec.channel), amp: m === 'noise' ? (value || 0) : 0, phase: (this._fseq * 1.37) % 6.28 };
      }
      if (opt.onInject) opt.onInject.call(this, e);
      if (this._event) this._event('FAULT_INJECT', '故障注入: ' + spec.type + ' (' + id + ')');
      return id;
    };
    Proto.setFaultValue = function (id, value) {
      var l = list(this);
      for (var i = 0; i < l.length; i++) {
        var e = l[i];
        if (e.id !== id) continue;
        e.value = value;
        var s = e.type === 'sensor' && this._fsens[e.channel];
        if (s) {
          if (s.mode === 'drift') { s.base += s.rate * (this.t - s.tRef); s.tRef = this.t; s.rate = value; }
          else if (s.mode === 'bias') s.base = value;
          else if (s.mode === 'noise') s.amp = value;
        }
        if (opt.onChange) opt.onChange.call(this, e);
        return true;
      }
      return false;
    };
    Proto.clearFault = function (id) {
      var l = list(this), removed = null;
      this._fl = l.filter(function (e) { if (e.id === id) { removed = e; return false; } return true; });
      if (removed) {
        if (removed.type === 'sensor') delete this._fsens[removed.channel];
        if (opt.onClear) opt.onClear.call(this, removed);
        if (this._event) this._event('FAULT_CLEAR', '故障解除: ' + removed.type + ' (' + id + ')');
      }
      return !!removed;
    };
    Proto.clearFaultByType = function (type) {
      var self = this, ids = list(this).filter(function (e) { return e.type === type; }).map(function (e) { return e.id; });
      ids.forEach(function (id) { self.clearFault(id); });
      return ids.length;
    };
    Proto.clearAllFaults = function () {
      var self = this; list(this).slice().forEach(function (e) { self.clearFault(e.id); });
    };
    Proto.getFaults = function () { // 教官・振り返り用 (訓練中の盤には出さない)
      return list(this).map(function (e) {
        return { id: e.id, type: e.type, value: e.value, channel: e.channel, mode: e.mode, target: e.target, tInjected: e.tInjected };
      });
    };
    Proto.faultTypes = function () { return (opt.types || []).slice(); };
    Proto.faultChannels = function () { return Object.keys(CH); };

    Proto.getState = function () {
      var st = origGet.call(this);
      var sens = this._fsens || {}, tv = {}, inst = {};
      for (var ch in CH) {
        var keys = CH[ch], s = sens[ch];
        inst[ch] = s ? s.mode : 'ok';
        for (var k = 0; k < keys.length; k++) {
          var key = keys[k];
          if (typeof st[key] !== 'number') continue;
          tv[key] = st[key];
          if (s) st[key] = (s.mode === 'freeze' && s.frozenKeys && typeof s.frozenKeys[key] === 'number') ? s.frozenKeys[key] : this._fInd(ch, st[key]);
        }
      }
      // 盤の事象記録には故障の種明かしを出さない (教官用の記録 this.events には残る)
      if (Array.isArray(st.events)) st.events = st.events.filter(function (ev) { return ev.code !== 'FAULT_INJECT' && ev.code !== 'FAULT_CLEAR'; });
      st.trueValues = tv; st.instruments = inst; st.faults = this.getFaults();
      if (opt.post) opt.post.call(this, st);   // 号機ごとの計算値 (計器から計算して出す表示) のやり直し
      return st;
    };
  }

  var api = { install: install };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PPSFaults = api;
})(typeof window !== 'undefined' ? window : globalThis);
