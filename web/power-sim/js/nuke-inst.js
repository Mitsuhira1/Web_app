/*
 * power-sim / common nuclear instrumentation core (js/nuke-inst.js)
 * 6群遅発中性子 inhour 式による安定周期・倍加時間・起動率(SUR)計算、
 * および起動チャンネル計数率(cps)・中性子束(%)・対数出力(LOG FLUX)の共通算出モジュール。
 * 1号機 RBMK-1000 を基準に、2号機 PWR・3号機 BWR へ展開可能な依存なし構造。
 * ブラウザ (window.PPNukeInst) と Node (module.exports) の両対応。
 */
(function (global) {
  'use strict';

  var LN2 = Math.LN2;
  var LN10 = Math.LN10;
  var SUR_FACTOR = 60 / LN10; // ≈ 26.057666 [dec/min per 1/s]

  // デフォルト 6 群遅発中性子定数 (U-235 熱中性子核分裂・engine.js と一致)
  var DEFAULT_GROUPS = [
    { beta: 0.00021, lambda: 0.0124 },
    { beta: 0.00141, lambda: 0.0305 },
    { beta: 0.00127, lambda: 0.111 },
    { beta: 0.00255, lambda: 0.301 },
    { beta: 0.00074, lambda: 1.14 },
    { beta: 0.00027, lambda: 3.01 }
  ];

  // 対数アナログ計器の表示範囲 (-7 .. +1 decades = 10^-7 .. 10^+1 定格比)
  var LOG_MIN = -7;
  var LOG_MAX = 1;
  // 起動チャンネル計数率の校正 (定格比 1e-8 で 1 cps, 1e-6 で 100 cps, 上限 999999 cps)
  var DEFAULT_CPS_AT_FULL = 1e8;
  var DEFAULT_CPS_MAX = 999999;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  function inhourRho(omega, groups, genTime) {
    var s = omega * genTime;
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i];
      s += (omega * g.beta) / (omega + g.lambda);
    }
    return s;
  }

  /**
   * 6群遅発中性子 inhour 式:
   *   rho = omega * Lambda + sum_i (omega * beta_i) / (omega + lambda_i)
   * の主根(安定逆周期 omega_0 [1/s])を解き、安定周期 T [s]・倍加時間 T2 [s]・起動率 SUR [decade/min] を返す。
   * rho > 0 では (0, +∞) に一意の正根、rho < 0 では (-lambda_min, 0) に一意の負根を持つ。
   * 冷態停止初期 (n = 1e-6, rho = -3200 pcm 等) でも常に有効な有限値を返す。
   */
  function solveInhour(rho, groups, genTime) {
    var gs = (groups && groups.length) ? groups : DEFAULT_GROUPS;
    var L = (genTime > 0) ? genTime : 0.001;
    if (!isFinite(rho) || Math.abs(rho) < 1e-9) {
      return { omega: 0, periodS: Infinity, doublingTimeS: Infinity, surDpm: 0 };
    }

    var omega = 0;
    if (rho > 0) {
      // f(omega) は (0, +∞) で狭義単調増加 (0 → +∞)
      var betaSum = 0;
      for (var i = 0; i < gs.length; i++) betaSum += gs[i].beta;
      var lo = 0;
      var hi = Math.max(1e-4, (rho > betaSum ? (rho - betaSum) / L : rho / Math.max(betaSum, 1e-6)) * 2 + 0.1);
      var guard = 0;
      while (inhourRho(hi, gs, L) < rho && guard < 80) {
        lo = hi;
        hi *= 2;
        guard++;
      }
      for (var k = 0; k < 64; k++) {
        var mid = 0.5 * (lo + hi);
        if (inhourRho(mid, gs, L) < rho) lo = mid; else hi = mid;
      }
      omega = 0.5 * (lo + hi);
    } else {
      // f(omega) は (-lambda_min, 0) で狭義単調増加 (-∞ → 0)
      var lamMin = gs[0].lambda;
      for (var j = 1; j < gs.length; j++) if (gs[j].lambda < lamMin) lamMin = gs[j].lambda;
      // eps = omega + lamMin > 0 で変数変換すると、深い未臨界でも桁落ちせずに安定収束する
      var epsHi = lamMin;
      var epsLo = lamMin * 1e-12;
      var g2 = 0;
      while (inhourRho(-lamMin + epsLo, gs, L) > rho && epsLo > 1e-15 && g2 < 40) {
        epsHi = epsLo;
        epsLo *= 0.1;
        g2++;
      }
      for (var m = 0; m < 64; m++) {
        var epsMid = 0.5 * (epsLo + epsHi);
        if (inhourRho(-lamMin + epsMid, gs, L) < rho) epsLo = epsMid; else epsHi = epsMid;
      }
      omega = -lamMin + 0.5 * (epsLo + epsHi);
    }

    var periodS = Math.abs(omega) > 1e-7 ? (1 / omega) : Infinity;
    var doublingTimeS = isFinite(periodS) ? (periodS * LN2) : Infinity;
    var surDpm = omega * SUR_FACTOR;
    return {
      omega: omega,
      periodS: periodS,
      doublingTimeS: doublingTimeS,
      surDpm: surDpm
    };
  }

  /**
   * 現在の相対中性子出力 n (定格=1) と反応度 rhoPcm [pcm] から、
   * 核計装ブロックが必要とする全指標を一括算出する。
   */
  function computeMetrics(n, rhoPcm, opt) {
    opt = opt || {};
    var nSafe = Math.max(Number(n) || 0, 1e-9);
    var cpsAtFull = opt.cpsAtFull || DEFAULT_CPS_AT_FULL;
    var cpsMax = opt.cpsMax || DEFAULT_CPS_MAX;
    var logMin = opt.logMin != null ? opt.logMin : LOG_MIN;
    var logMax = opt.logMax != null ? opt.logMax : LOG_MAX;

    var kin = solveInhour((Number(rhoPcm) || 0) * 1e-5, opt.betaGroups, opt.generationTime);
    var logFlux = Math.log10(nSafe);
    var cps = clamp(nSafe * cpsAtFull, 0, cpsMax);
    var logMeterPct = clamp((logFlux - logMin) / (logMax - logMin) * 100, 0, 100);

    return {
      cps: cps,
      fluxPct: nSafe * 100,
      logFlux: logFlux,
      logMeterPct: logMeterPct,
      omega: kin.omega,
      periodS: kin.periodS,
      doublingTimeS: kin.doublingTimeS,
      surDpm: kin.surDpm
    };
  }

  // ---- 固定幅 7 セグ向けフォーマッタ (カンマなし・桁跳ね防止) ----
  function fmtCps(cps) {
    if (!isFinite(cps) || cps < 0) return '0.0';
    if (cps < 100) return cps.toFixed(1);
    return String(Math.min(DEFAULT_CPS_MAX, Math.round(cps)));
  }

  function fmtFluxPct(pct) {
    if (!isFinite(pct) || pct <= 0) return '0.0000';
    if (pct < 0.01) return pct.toFixed(4);
    if (pct < 1) return pct.toFixed(3);
    if (pct < 10) return pct.toFixed(2);
    return Math.min(9999.9, pct).toFixed(1);
  }

  function fmtLogFlux(lf) {
    if (!isFinite(lf)) return '-7.00';
    var v = clamp(lf, -9.99, 9.99);
    var r = Math.round(v * 100) / 100;
    if (r === 0) return '0.00';
    return (r > 0 ? '+' : '-') + Math.abs(r).toFixed(2);
  }

  function fmtPeriod(T) {
    if (!isFinite(T) || Math.abs(T) > 9999) return '----';
    var a = Math.abs(T);
    var s = T > 0 ? '+' : '-';
    if (a < 100) return s + a.toFixed(1);
    return s + String(Math.round(a));
  }

  function fmtSur(sur) {
    if (!isFinite(sur)) return '0.00';
    var v = clamp(sur, -99.9, 99.9);
    var a = Math.abs(v);
    if (a < 0.005) return '0.00';
    var s = v > 0 ? '+' : '-';
    return a >= 10 ? (s + a.toFixed(1)) : (s + a.toFixed(2));
  }

  function fmtPcm(pcm) {
    if (!isFinite(pcm)) return '0';
    var r = Math.round(clamp(pcm, -9999, 9999));
    if (r === 0) return '0';
    return (r > 0 ? '+' : '-') + String(Math.abs(r));
  }

  function fmtWorth(w) {
    if (!isFinite(w)) return '0.00';
    var v = clamp(w, -99.9, 99.9);
    var a = Math.abs(v);
    if (a < 0.005) return '0.00';
    var s = v > 0 ? '+' : '-';
    return a >= 10 ? (s + a.toFixed(1)) : (s + a.toFixed(2));
  }

  var api = {
    DEFAULT_GROUPS: DEFAULT_GROUPS,
    LOG_MIN: LOG_MIN,
    LOG_MAX: LOG_MAX,
    SUR_FACTOR: SUR_FACTOR,
    inhourRho: inhourRho,
    solveInhour: solveInhour,
    computeMetrics: computeMetrics,
    fmtCps: fmtCps,
    fmtFluxPct: fmtFluxPct,
    fmtLogFlux: fmtLogFlux,
    fmtPeriod: fmtPeriod,
    fmtSur: fmtSur,
    fmtPcm: fmtPcm,
    fmtWorth: fmtWorth
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PPNukeInst = api;
})(typeof window !== 'undefined' ? window : globalThis);
