/* 運転上の制限の監視 (2号機 PWR)
 *
 * 2026-12-19 ユーザーの指示「速く・雑に動かしても失敗にならない」の対策の第 1 段。
 * 画面には何も足さない。逸脱は 2号機のメッセージ欄 (BOP の _msg) に出し、回数と量を記録する。
 *
 * 根拠 (どちらも中身を確かめた資料):
 *  [W]  Westinghouse PWR 安全解析書 第 15 章 15.0.2.1 (NRC ML20094D351):
 *       通常運転の負荷変化は「ランプ 5%/分まで」「ステップ ±10% まで」。
 *  [WF] Waterford 3 技術仕様 3/4.4.8 (NRC ML020100298):
 *       1 次系 (低温側) の昇温率 30°F/h (200°F 未満)・50°F/h (200〜345°F)・60°F/h (345°F 超)、
 *       降温率 100°F/h (110°F 以上)・30°F/h (110°F 未満)。どの 1 時間をとってもこの値以内。
 *       逸脱したら 30 分以内に制限内へ戻す。戻らなければ 6 時間以内に高温待機。
 *
 * 負荷変化: 「ステップ 10% + ランプ 5%/分」をそのまま枠にする (枠は 5%/分で増え、10% で頭打ち。
 *   出力が変わった分だけ枠を使う)。枠を使い切っても変えた分を「超過」として積算する。
 *   発電機が並列していない時、タービン・原子炉トリップの直後は数えない (保護動作は運転員の操作ではない)。
 * 昇温・降温: 10 秒ごとの低温側温度を 1 時間分ためて、どの区間でも 1 時間分の許容量を超えたら逸脱。
 *   許容量は区間の低い方の温度で決める (保守側)。P-T 制限曲線は資料の図が読めなかったので入れていない。
 */
(function (global) {
  'use strict';

  var F2C = 5 / 9;
  function heatLimC(tC) {              // 昇温率の許容量 [℃/h]
    var tF = tC * 9 / 5 + 32;
    return (tF < 200 ? 30 : tF <= 345 ? 50 : 60) * F2C;
  }
  function coolLimC(tC) {              // 降温率の許容量 [℃/h]
    var tF = tC * 9 / 5 + 32;
    return (tF >= 110 ? 100 : 30) * F2C;
  }

  function fresh() {
    return { bucket: 10, lastPct: null, hold: 0, ldOver: false, ldExcess: 0, ldCount: 0,
      tq: [], acc: 0, rateOver: false, rateSince: 0, rateCount: 0, rate6h: false };
  }

  function update(bop, dt) {
    var sim = bop.sim; if (!sim || !(dt > 0)) return;
    var st = bop._ol || (bop._ol = fresh());
    var s = sim.getState ? sim.getState() : sim;
    var rated = (sim.def && sim.def.ratedElectricMW) || 1150;
    var t = sim.t || 0;

    // ---- 負荷変化率 [W] ----
    var online = !!s.breakerClosed && !s.turbineTripped && !s.scramActive;
    if (!online) { st.hold = 60; st.lastPct = null; st.bucket = 10; }
    else if (st.hold > 0) { st.hold -= dt; st.lastPct = s.electricMW / rated * 100; }
    else {
      var pct = s.electricMW / rated * 100;
      if (st.lastPct == null) st.lastPct = pct;
      var d = Math.abs(pct - st.lastPct); st.lastPct = pct;
      st.bucket = Math.min(10, st.bucket + 5 * dt / 60) - d;
      if (st.bucket < 0) {
        st.ldExcess += -st.bucket; st.bucket = 0;
        if (!st.ldOver) {
          st.ldOver = true; st.ldCount++;
          bop._msg('負荷変化率 超過: 通常運転の限度 (ランプ 5%/分・ステップ 10%) を超えて出力を変えています');
        }
      } else if (st.ldOver && st.bucket >= 9.5) {
        st.ldOver = false;
        bop._msg('負荷変化率 制限内に復帰 (超過の積算 ' + st.ldExcess.toFixed(1) + '%)');
      }
    }

    // ---- 1 次系 昇温・降温率 [WF] ----
    st.acc += dt;
    if (st.acc >= 10 && typeof s.tColdC === 'number') {
      st.acc = 0;
      st.tq.push({ t: t, T: s.tColdC });
      while (st.tq.length && t - st.tq[0].t > 3600) st.tq.shift();
      var over = null, i, q;
      for (i = 0; i < st.tq.length - 1; i++) {
        q = st.tq[i];
        var dT = s.tColdC - q.T, lo = Math.min(s.tColdC, q.T);
        if (dT > heatLimC(lo)) { over = '昇温'; break; }
        if (-dT > coolLimC(lo)) { over = '降温'; break; }
      }
      if (over && !st.rateOver) {
        st.rateOver = true; st.rateSince = t; st.rateCount++; st.rate6h = false;
        bop._msg('1次系 ' + over + '率 制限逸脱 (低温側 ' + s.tColdC.toFixed(0) + ' ℃): 30 分以内に制限内へ戻す');
      } else if (!over && st.rateOver) {
        st.rateOver = false;
        bop._msg('1次系 昇温・降温率 制限内に復帰');
      } else if (over && st.rateOver && !st.rate6h && t - st.rateSince > 1800) {
        st.rate6h = true;
        bop._msg('1次系 昇温・降温率 逸脱が 30 分継続: 6 時間以内に高温待機へ');
      }
    }
  }

  function hookProto(proto) {
    if (!proto || proto.__olHooked) return;
    var orig = proto.step; if (typeof orig !== 'function') return;
    Object.defineProperty(proto, '__olHooked', { value: true });
    proto.step = function () {
      var t0 = this.sim ? this.sim.t || 0 : 0;
      var r = orig.apply(this, arguments);
      var dt = (this.sim ? this.sim.t || 0 : 0) - t0;
      try { update(this, dt); } catch (e) { if (global.console) console.warn('op-limits', e); }
      return r;
    };
  }

  function install() {
    var P = global.PwrBOP;
    if (P && P.PwrBOP) hookProto(P.PwrBOP.prototype);
  }
  install();

  var api = { install: install, state: function (bop) { return bop && bop._ol; }, heatLimC: heatLimC, coolLimC: coolLimC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PPOpLimits = api;
})(typeof window !== 'undefined' ? window : globalThis);
