/* 運転上の制限の監視 (2号機 PWR・3号機 BWR、8〜10号機は負荷変化率の目安)
 *
 * 2026-12-19 ユーザーの指示「速く・雑に動かしても失敗にならない」の対策の第 1 段。
 * 画面には何も足さない。逸脱は 2号機のメッセージ欄 (BOP の _msg) に出し、回数と量を記録する。
 *
 * 根拠 (どちらも中身を確かめた資料):
 *  [W]  Westinghouse PWR 安全解析書 第 15 章 15.0.2.1 (NRC ML20094D351):
 *       通常運転の負荷変化は「ランプ 5%/分まで」「ステップ ±10% まで」。
 *  [WM] NRC Westinghouse Technology Manual 19 章 (NRC ML11223A342): 冷態からの昇温は崩壊熱と RCP の熱で、4 台で約 50°F/h。
 *       昇温・降温とも 100°F/h を超えない。臨界は無負荷温度 557°F で行い、技術仕様は臨界に 551°F 以上を求める。
 *  [WF] Waterford 3 技術仕様 3/4.4.8 (NRC ML020100298): 昇温・降温率は「どの 1 時間をとっても」の値。
 *       逸脱したら 30 分以内に制限内へ戻す。戻らなければ 6 時間以内に高温待機。
 *  [STS] NUREG-1431 Rev.4 (Westinghouse 標準技術仕様) LCO 3.4.13 1次系の漏えい: 1次系から2次系への漏えいは 1 SG あたり 150 gpd 以下。
 *       超えたら 6 時間以内にモード 3 (高温待機: 未臨界・177 ℃ 以上)、36 時間以内にモード 5 (冷態停止: 93 ℃ 以下)。
 *  [PB] Point Beach 技術仕様 LCO 3.4.2 (NRC ML993490424): 臨界の最低温度を割ったら 30 分以内に未臨界にする。
 *  [GE] GE 運転手順書 LOP-2「昇温・昇圧」(NRC ML20066C809): BWR の昇温率は「どの 1 時間をとっても 55 ℃/h 以下」。
 *       昇温中は加熱出力で、圧力調整器 (バイパス弁) で圧力を段階的に上げ、モードスイッチを運転へ移すのは主蒸気圧 60 kg/cm² 超・APRM 5〜12%。
 *       3号機は負荷変化率・臨界の最低温度 (PWR の制限) は見ない。昇温・降温率だけを炉水温度で見る。
 *  [B88] NRC Bulletin 88-07 Supplement 1 (LaSalle 2号 1988 の出力振動を受けて): 自動スクラムで領域振動を防げない炉では、
 *       運転モードで再循環ポンプが 2 台とも止まったら手動スクラム。3号機は運転モードで 2 台停止を見張り、メッセージと回数を残す。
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
  // 2号機は Westinghouse 型 4 ループ。NRC Westinghouse Technology Manual 19 章の注意 (付録 19-1):
  // 「加圧器・1 次系とも 100°F/h を超えない」。温度帯で値を分けているのは Waterford 3 (CE 型) の技術仕様なので使わない。
  function heatLimC(tC) { return 100 * F2C; }   // 昇温率の許容量 [℃/h]
  function coolLimC(tC) { return 100 * F2C; }   // 降温率の許容量 [℃/h]

  function fresh() {
    return { bucket: 10, lastPct: null, hold: 0, ldOver: false, ldExcess: 0, ldCount: 0,
      tq: [], acc: 0, rateOver: false, rateSince: 0, rateCount: 0, rate6h: false,
      critLo: false, critSince: 0, critCount: 0, crit30: false,
      p2s: false, p2sSince: 0, p2sCount: 0, p2s6: false, p2s36: false };
  }

  function msg(bop, txt) {
    if (typeof bop._msg === 'function') bop._msg(txt);
    else if (bop._maint && bop._maint.pushMsg) bop._maint.pushMsg(txt, bop.t);
  }

  // 3号機 BWR: 炉水温度の昇温・降温率 [GE] 55 ℃/h (どの 1 時間でも)
  function updateBwr(bop, dt) {
    var sim = bop.sim; if (!sim || !(dt > 0)) return;
    var st = bop._ol || (bop._ol = fresh());
    var s = sim.getState ? sim.getState() : sim, t = sim.t || 0;
    // ---- 運転モードで再循環ポンプ 2 台停止 → 手動スクラム [B88] ----
    var on = s.recircPumpOn || [true, true];
    var bothOff = !s.scramActive && bop.nis && bop.nis.mode === 'run' && (sim.pumpTripped || (!on[0] && !on[1]));
    if (bothOff && !st.rcOff) {
      st.rcOff = true; st.rcSince = t; st.rcCount = (st.rcCount || 0) + 1; st.rcLate = false;
      msg(bop, '再循環ポンプ 2 台停止 (運転モード): 直ちに手動スクラム');
    } else if (bothOff && !st.rcLate && t - st.rcSince > 60) {
      st.rcLate = true; st.rcLateCount = (st.rcLateCount || 0) + 1;
      msg(bop, '再循環ポンプ 2 台停止のまま 1 分: 手動スクラムをしていない');
    } else if (!bothOff && st.rcOff) {
      st.rcOff = false;
    }

    st.acc += dt;
    if (st.acc < 10 || typeof s.coolantTempC !== 'number') return;
    st.acc = 0;
    var T = s.coolantTempC;
    st.tq.push({ t: t, T: T });
    while (st.tq.length && t - st.tq[0].t > 3600) st.tq.shift();
    var over = null;
    for (var i = 0; i < st.tq.length - 1; i++) {
      var dT = T - st.tq[i].T;
      if (dT > BWR_LIM_C) { over = '昇温'; break; }
      if (-dT > BWR_LIM_C) { over = '降温'; break; }
    }
    if (over && !st.rateOver) {
      st.rateOver = true; st.rateSince = t; st.rateCount++;
      msg(bop, '原子炉 ' + over + '率 制限 (55 ℃/h) 逸脱 (炉水 ' + T.toFixed(0) + ' ℃)');
    } else if (!over && st.rateOver) {
      st.rateOver = false;
      msg(bop, '原子炉 昇温・降温率 制限内に復帰');
    }
  }
  var BWR_LIM_C = 55;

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
          msg(bop, '負荷変化率 超過: 通常運転の限度 (ランプ 5%/分・ステップ 10%) を超えて出力を変えています');
        }
      } else if (st.ldOver && st.bucket >= 9.5) {
        st.ldOver = false;
        msg(bop, '負荷変化率 制限内に復帰 (超過の積算 ' + st.ldExcess.toFixed(1) + '%)');
      }
    }

    // ---- 臨界の最低温度 [WM][PB]: 551°F (288.3 ℃) 未満で臨界にしない。割ったら 30 分以内に未臨界 ----
    var crit = !s.scramActive && s.reactivity && s.reactivity.totalPcm > -30 && s.powerFrac > 1e-7;
    var lowT = crit && typeof s.tAvgC === 'number' && s.tAvgC < 288.3;
    if (lowT && !st.critLo) {
      st.critLo = true; st.critSince = t; st.critCount++; st.crit30 = false;
      msg(bop, '臨界の最低温度 (288 ℃) 未満で臨界 (平均温度 ' + s.tAvgC.toFixed(0) + ' ℃): 30 分以内に未臨界へ');
    } else if (!lowT && st.critLo) {
      st.critLo = false;
      msg(bop, '臨界の最低温度の制限 解除' + (crit ? ' (平均温度 ' + s.tAvgC.toFixed(0) + ' ℃)' : ' (未臨界)'));
    } else if (lowT && !st.crit30 && t - st.critSince > 1800) {
      st.crit30 = true;
      msg(bop, '臨界の最低温度 未満が 30 分継続: 保安規定の完了時間を超過');
    }

    // ---- 1次系から2次系への漏えい [STS] 3.4.13: 150 gpd (約 0.0066 kg/s) / SG ----
    var p2s = (s.sgtrKgS || 0) > 0.0066;
    if (p2s && !st.p2s) {
      st.p2s = true; st.p2sSince = t; st.p2sCount++; st.p2s6 = false; st.p2s36 = false;
      msg(bop, '1次系から2次系への漏えい 制限 (1 SG 150 gpd) 超過: 6 時間以内に高温待機、36 時間以内に冷態停止');
    } else if (st.p2s) {
      var hsb = !crit && typeof s.tAvgC === 'number', csd = hsb && s.tAvgC <= 93.3;
      if (!st.p2s6 && t - st.p2sSince > 6 * 3600 && !hsb) { st.p2s6 = true; msg(bop, '1次系から2次系への漏えい: 6 時間以内に高温待機にしていない (保安規定の完了時間を超過)'); }
      if (!st.p2s36 && t - st.p2sSince > 36 * 3600 && !csd) { st.p2s36 = true; msg(bop, '1次系から2次系への漏えい: 36 時間以内に冷態停止にしていない (保安規定の完了時間を超過)'); }
      if (!p2s || csd) { st.p2s = false; msg(bop, '1次系から2次系への漏えい 制限 解除' + (csd ? ' (冷態停止 ' + s.tAvgC.toFixed(0) + ' ℃)' : ' (漏えい 制限内)')); }
    }

    // ---- 1 次系 昇温・降温率 [WM][WF] ----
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
        msg(bop, '1次系 ' + over + '率 制限逸脱 (低温側 ' + s.tColdC.toFixed(0) + ' ℃): 30 分以内に制限内へ戻す');
      } else if (!over && st.rateOver) {
        st.rateOver = false;
        msg(bop, '1次系 昇温・降温率 制限内に復帰');
      } else if (over && st.rateOver && !st.rate6h && t - st.rateSince > 1800) {
        st.rate6h = true;
        msg(bop, '1次系 昇温・降温率 逸脱が 30 分継続: 6 時間以内に高温待機へ');
      }
    }
  }

  // ---- 8〜10号機: 負荷変化率の目安 [NREL] ----
  // [NREL] NREL/USAID「Ramping Up the Ramping Capability: India's Power System Transition」(2020) 4.1 節:
  //   石炭火力の負荷変化率は世界で 1〜4%/分、コンバインドサイクルは 2〜4%/分 (最新鋭で 8〜10%/分)、水力は 10〜30%/分。
  //   規則の値ではなく設備の能力の範囲なので、その上限 (8号機 4%/分、9号機 最新鋭の 8%/分、10号機 30%/分) を超えた時だけ
  //   「機器に無理な変化」としてメッセージと回数を残す。数秒の揺れで出ないよう、2% 分の余裕を持たせる (推定)。
  var RATE_CFG = {
    steam: { rated: 600, pctMin: 4, what: '石炭火力の能力の上限 (4%/分)' },
    gtcc: { rated: 840, pctMin: 8, what: 'コンバインドサイクルの能力の上限 (最新鋭で 8%/分)' },
    hydro: { rated: 1950, pctMin: 30, what: '水力の能力の上限 (30%/分)' }
  };
  function updateRate(kind) {
    var c = RATE_CFG[kind];
    return function (bop, dt) {
      var sim = bop.sim; if (!sim || !(dt > 0)) return;
      var st = bop._olr || (bop._olr = { bucket: 2, lastPct: null, hold: 0, over: false, excess: 0, count: 0 });
      var s = sim.getState ? sim.getState() : sim;
      var gross = typeof s.grossMW === 'number' ? s.grossMW : 0;
      var online = gross > 0.05 * c.rated && s.synchronized !== false && !s.turbineTripped && !s.gtTripped && !s.stTripped && s.burning !== false
        && (s.mode == null || s.mode === 'generate');
      // トリップ・負荷遮断・ランバックなど保護の動作 (1 秒で 15% を超える変化) と、水力の並列台数の変化は運転員の操作ではないので数えない
      var unitsChanged = s.unitsOnline != null && st.units != null && s.unitsOnline !== st.units; st.units = s.unitsOnline;
      var pct = gross / c.rated * 100;
      var jump = st.lastPct != null && Math.abs(pct - st.lastPct) > 15 * Math.max(dt, 1);
      if (!online || unitsChanged || jump) { st.hold = 60; st.lastPct = online ? pct : null; st.bucket = 2; return; }
      if (st.hold > 0) { st.hold -= dt; st.lastPct = pct; return; }
      if (st.lastPct == null) st.lastPct = pct;
      var d = Math.abs(pct - st.lastPct); st.lastPct = pct;
      st.bucket = Math.min(2, st.bucket + c.pctMin * dt / 60) - d;
      if (st.bucket < 0) {
        st.excess += -st.bucket; st.bucket = 0;
        if (!st.over) { st.over = true; st.count++; msg(bop, '負荷変化率 超過: ' + c.what + ' を超えて出力を変えています'); }
      } else if (st.over && st.bucket >= 1.9) {
        st.over = false;
        msg(bop, '負荷変化率 目安内に復帰 (超過の積算 ' + st.excess.toFixed(1) + '%)');
      }
    };
  }

  function hookProto(proto, fn) {
    if (!proto || proto.__olHooked) return;
    var orig = proto.step; if (typeof orig !== 'function') return;
    Object.defineProperty(proto, '__olHooked', { value: true });
    proto.step = function () {
      var t0 = this.sim ? this.sim.t || 0 : 0;
      var r = orig.apply(this, arguments);
      var dt = (this.sim ? this.sim.t || 0 : 0) - t0;
      try { fn(this, dt); } catch (e) { if (global.console) console.warn('op-limits', e); }
      return r;
    };
  }

  function install() {
    var P = global.PwrBOP;
    if (P && P.PwrBOP) hookProto(P.PwrBOP.prototype, update);
    var Q = global.BwrBOP;
    if (Q && Q.BwrBOP) hookProto(Q.BwrBOP.prototype, updateBwr);
    [['SteamBOP', 'steam'], ['GtccBOP', 'gtcc'], ['HydroBOP', 'hydro']].forEach(function (p) {
      var A = global[p[0]]; if (A && A[p[0]]) hookProto(A[p[0]].prototype, updateRate(p[1]));
    });
  }
  install();

  var api = { install: install, state: function (bop) { return bop && (bop._ol || bop._olr); }, RATE_CFG: RATE_CFG, heatLimC: heatLimC, coolLimC: coolLimC };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PPOpLimits = api;
})(typeof window !== 'undefined' ? window : globalThis);
