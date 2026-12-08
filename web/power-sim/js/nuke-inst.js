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

  // ================================================================ 第2段階: 3 レンジ・複数チャンネルの核計装
  // 起動(SR: 計数・パルス)/中間(IR: 対数電流)/出力(PR: 線形)。値はすべて定格比 n で持ち、表示の単位に直す。
  // 状態はただのオブジェクト(保存・読込でそのまま JSON にできる)。乱数はシード付き(同じシードなら同じばらつき)。
  var NIS_RANGES = {
    SR: { lo: 1e-9, hi: 1e-3, devLog: 0.2 },   // 0.1〜1e5 cps(cpsAtFull=1e8)
    IR: { lo: 1e-8, hi: 1.25, devLog: 0.2 },   // 8 桁の対数
    PR: { lo: 0.01, hi: 1.25, devLog: 0.04 }   // 線形 0〜125 %。比べるのは 1 % から上
  };
  var NIS_USE = { SR: [0, 5e-4], IR: [0, 0.10], PR: [0.01, Infinity] };   // その範囲を運転に使う出力(定格比)。重なりで受け渡す
  var NIS_CHANNELS = [
    { id: 'SR-A', r: 'SR', gain: 1.03 }, { id: 'SR-B', r: 'SR', gain: 0.97 },
    { id: 'IR-A', r: 'IR', gain: 1.02 }, { id: 'IR-B', r: 'IR', gain: 0.985 },
    { id: 'PR-A', r: 'PR', gain: 1.004 }, { id: 'PR-B', r: 'PR', gain: 0.997 }, { id: 'PR-C', r: 'PR', gain: 1.001 }
  ];
  var NIS_COUNT_TIMES = [1, 10, 100];
  var NIS_RATE_TAU = 4;          // 周期計・起動率計の時定数 [s](信号の対数の微分を一次遅れで均す)
  var NIS_IR_GAMMA = 2e-9;       // 中間レンジのガンマ線による下限の電流(定格比)

  function rngNext(st) {         // mulberry32。st.rng(32 ビット整数)を進めて 0〜1 を返す
    var a = (st.rng = (st.rng + 0x6D2B79F5) | 0);
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function poisson(st, mu) {
    if (!(mu > 0)) return 0;
    if (mu < 30) { var L = Math.exp(-mu), k = 0, p = 1; do { k++; p *= rngNext(st); } while (p > L); return k - 1; }
    var u1 = Math.max(rngNext(st), 1e-12), u2 = rngNext(st);
    var z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    return Math.max(0, Math.round(mu + Math.sqrt(mu) * z));
  }
  // 検出器が出す信号(定格比)。故障: fail_low=信号が消える/fail_high=上限に張り付く/stuck=その時の値で止まる/gain=感度が value 倍
  function chSignal(c, n) {
    var R = NIS_RANGES[c.r];
    var v = n * c.gain * (c.mode === 'gain' ? c.value : 1);
    if (c.r === 'IR') v += NIS_IR_GAMMA;
    if (c.mode === 'fail_low') v = c.r === 'IR' ? R.lo * 0.5 : 0;
    else if (c.mode === 'fail_high') v = R.hi * 1.2;
    else if (c.mode === 'stuck') v = c.frozen;
    return v;
  }
  function nisCreate(n0, seed, opt) {
    opt = opt || {};
    var st = { rng: (seed == null ? 20261208 : seed) | 0, countTime: 10, cpsAtFull: opt.cpsAtFull || DEFAULT_CPS_AT_FULL, ch: [] };
    NIS_CHANNELS.forEach(function (d) {
      var c = { id: d.id, r: d.r, gain: d.gain, mode: 'ok', value: null, frozen: null, sig: 0, rate: 0, gate: 0, mu: 0, cps: 0 };
      c.sig = chSignal(c, n0);
      if (d.r === 'SR') c.cps = Math.min(c.sig, NIS_RANGES.SR.hi) * st.cpsAtFull;
      st.ch.push(c);
    });
    return st;
  }
  function nisSetCountTime(st, sec) { if (NIS_COUNT_TIMES.indexOf(sec) >= 0 && st.countTime !== sec) { st.countTime = sec; st.ch.forEach(function (c) { c.gate = 0; c.mu = 0; }); } }
  function nisFault(st, id, mode, value) {
    st.ch.forEach(function (c) {
      if (c.id !== id) return;
      c.mode = mode || 'ok'; c.value = value == null ? null : value;
      if (c.mode === 'stuck') c.frozen = c.sig;
    });
  }
  // dt 秒進める。n は真の中性子束(定格比)
  function nisStep(st, n, dt) {
    if (!(dt > 0)) return;
    var a = 1 - Math.exp(-dt / NIS_RATE_TAU);
    st.ch.forEach(function (c) {
      var R = NIS_RANGES[c.r];
      var prev = c.sig, sig = chSignal(c, n);
      // 計器が読めるのは自分のレンジの中だけ(上限で張り付く・下限より下は下限)
      var lo = c.r === 'PR' ? 1e-4 : R.lo;
      var dl = (Math.log(clamp(sig, lo, R.hi)) - Math.log(clamp(prev > 0 ? prev : sig, lo, R.hi))) / dt;
      c.rate += (dl - c.rate) * a;
      c.sig = sig;
      if (c.r === 'SR') {           // 計数: 計数時間ごとに数えて、その間の平均を出す(ポアソンのばらつき)
        var cpsTrue = Math.min(Math.max(sig, 0), R.hi * 2) * st.cpsAtFull;
        c.mu += cpsTrue * dt; c.gate += dt;
        if (c.gate >= st.countTime - 1e-9) { c.cps = poisson(st, c.mu) / c.gate; c.gate = 0; c.mu = 0; }
      }
    });
  }
  function median(a) { if (!a.length) return NaN; var b = a.slice().sort(function (x, y) { return x - y; }); var m = b.length >> 1; return b.length % 2 ? b[m] : 0.5 * (b[m - 1] + b[m]); }
  function onScale(c) { var R = NIS_RANGES[c.r]; return c.sig >= R.lo && c.sig <= R.hi; }
  // 表示・保護に使う読み。チャンネルごとの値・故障・偏差・レンジ超過と、レンジごとの代表値
  function nisRead(st) {
    var cpsMax = NIS_RANGES.SR.hi * st.cpsAtFull;
    var chs = st.ch.map(function (c) {
      var R = NIS_RANGES[c.r];
      var ovr = c.sig > R.hi;
      var fail = c.mode === 'fail_low' || c.mode === 'fail_high';   // 高圧電源・信号の監視で自分で分かる故障
      var nInd = clamp(c.sig, c.r === 'PR' ? 0 : R.lo, R.hi);
      return { id: c.id, range: c.r, n: nInd, ovr: ovr, fail: fail, dev: false, rate: c.rate,
               periodS: Math.abs(c.rate) > 1e-6 ? 1 / c.rate : Infinity, surDpm: c.rate * SUR_FACTOR,
               cps: c.r === 'SR' ? Math.min(c.cps, cpsMax) : null, cpsOvr: c.r === 'SR' && c.cps > cpsMax,
               ok: true, on: onScale(c) };
    });
    // 全体の参照値: 自分で分かる故障が無く、レンジの中にあるチャンネルの中央値(1 本が狂っても動かない)
    var nRef = median(chs.filter(function (c) { return !c.fail && c.on; }).map(function (c) { return c.n; }));
    if (!isFinite(nRef)) nRef = median(chs.filter(function (c) { return !c.fail; }).map(function (c) { return c.n; }));
    if (!isFinite(nRef)) nRef = 1e-9;
    var ranges = {};
    ['SR', 'IR', 'PR'].forEach(function (r) {
      var R = NIS_RANGES[r], list = chs.filter(function (c) { return c.range === r; });
      var live = list.filter(function (c) { return !c.fail && (c.on || c.ovr); });   // 上限に張り付いた物も上限の値で比べる(下限より下は比べない)
      var lg = function (c) { return Math.log10(Math.max(c.n, 1e-12)); };
      if (live.length >= 3) {
        var m = median(live.map(lg));
        live.forEach(function (c) { if (Math.abs(lg(c) - m) > R.devLog) c.dev = true; });
      } else if (live.length === 2) {
        if (Math.abs(lg(live[0]) - lg(live[1])) > R.devLog) {
          // 2 本が食い違う時は、ほかのレンジも合わせた参照値に近い方を残す(参照値からも外れていれば両方とも信用しない)
          var ref = Math.log10(Math.max(nRef, 1e-12));
          var d0 = Math.abs(lg(live[0]) - ref), d1 = Math.abs(lg(live[1]) - ref);
          var bad = d0 > d1 ? live[0] : live[1], good = bad === live[0] ? live[1] : live[0];
          bad.dev = true; if (Math.abs(lg(good) - ref) > R.devLog) good.dev = true;
        }
      }
      list.forEach(function (c) { c.ok = !c.fail && !c.dev; });
      var trust = list.filter(function (c) { return c.ok; });
      var use = list.filter(function (c) { return !c.fail; });
      var pick = trust.length ? trust : use;
      var nRep = pick.length ? median(pick.map(function (c) { return c.n; })) : (r === 'PR' ? 0 : R.lo);
      var rRep = pick.length ? median(pick.map(function (c) { return c.rate; })) : 0;
      ranges[r] = {
        inUse: nRef >= NIS_USE[r][0] && nRef < NIS_USE[r][1],
        n: nRep, rate: rRep, periodS: Math.abs(rRep) > 1e-6 ? 1 / rRep : Infinity, surDpm: rRep * SUR_FACTOR,
        nTrusted: trust.length, nFail: list.filter(function (c) { return c.fail; }).length,
        nDev: list.filter(function (c) { return c.dev; }).length,
        ovr: pick.length > 0 && pick.every(function (c) { return c.ovr || (c.cpsOvr); }),
        cps: r === 'SR' ? (pick.length ? median(pick.map(function (c) { return c.cps; })) : 0) : null
      };
    });
    var prOk = ranges.PR.inUse && ranges.PR.nTrusted > 0;
    return {
      countTime: st.countTime, channels: chs, ranges: ranges, nRef: nRef,
      cps: ranges.SR.cps, cpsOvr: ranges.SR.ovr,
      fluxN: prOk ? ranges.PR.n : ranges.IR.n,          // 中性子束 % は出力レンジ、使えない所は中間レンジ
      logFlux: Math.log10(Math.max(ranges.IR.n, 1e-12))
    };
  }
  // 引抜を止める条件(どの号機でも同じ考え方)。r = nisRead の結果、p = { ormRods, ormMin, flowFrac, flowMin }
  // 返す: { block: 真偽, why: [警報の id …], alarms: {id: 真偽} }
  var NIS_LIMITS = { surDpm: 1.0, periodS: 20, prHigh: 1.05, irHighNoPr: 0.10 };
  function nisInterlocks(r, p) {
    p = p || {};
    var R = r.ranges, al = {};
    al.SUR_HIGH = R.SR.inUse && R.SR.surDpm > NIS_LIMITS.surDpm;
    al.PERIOD_SHORT = R.IR.periodS > 0 && R.IR.periodS < NIS_LIMITS.periodS;
    al.FLUX_HIGH = (R.PR.nTrusted > 0) ? R.PR.n > NIS_LIMITS.prHigh : R.IR.n > NIS_LIMITS.irHighNoPr;
    var fail = false, dev = false, blind = false;
    ['SR', 'IR', 'PR'].forEach(function (k) {
      if (!R[k].inUse) return;
      if (R[k].nFail) fail = true;
      if (R[k].nDev) dev = true;
      if (R[k].nTrusted === 0) blind = true;   // 運転に使っているレンジで信用できるチャンネルが無い
    });
    al.DET_FAIL = fail; al.DET_DEV = dev;
    var orm = p.ormRods != null && p.ormMin != null && p.ormRods < p.ormMin;
    var flow = p.flowFrac != null && p.flowMin != null && p.flowFrac < p.flowMin;
    var why = [];
    if (al.SUR_HIGH) why.push('SUR_HIGH');
    if (al.PERIOD_SHORT) why.push('PERIOD_SHORT');
    if (al.FLUX_HIGH) why.push('FLUX_HIGH');
    if (blind) why.push(fail && !dev ? 'DET_FAIL' : 'DET_DEV');
    if (orm) why.push('ORM_LOW');
    if (flow) why.push('FLOW_LOW');
    return { block: why.length > 0, why: why, alarms: al };
  }
  function fmtLogDec(lf) {     // 中間レンジの対数(-9.99〜+0.10)
    if (!isFinite(lf)) return '-9.99';
    var v = clamp(lf, -9.99, 9.99), r = Math.round(v * 100) / 100;
    return r === 0 ? '0.00' : (r > 0 ? '+' : '-') + Math.abs(r).toFixed(2);
  }

  // ---- 第3段階: 物理起動(臨界予測棒位置 ECP・1/M・保持点)。どの号機でも使える形 ----
  // 保持点: 中性子束(定格比)の各桁と 4%。上へ越えると引抜を止め、周期(率計)が 30 s 落ち着くまで保持を求める
  var HOLD_LEVELS = [1e-7, 1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 0.04];
  var HOLD_STABLE_S = 30;
  var ECP_BAND_PCM = 500;          // 予測臨界のずれの許容(±500 pcm に当たる棒位置)
  var AUTO_PERMIT_N = 0.04;        // 制御棒の自動は中性子束 4% から
  // rhoAt(x): 全棒を同じ挿入 x(0=全引抜, 1=全挿入)にした時の総反応度 [pcm]。挿入側から引いていって target を越える位置
  function ecpCross(rhoAt, target) {
    var prev = 1, rp = rhoAt(1);
    if (rp >= target) return 1;
    for (var i = 1; i <= 400; i++) {
      var x = 1 - i / 400, r = rhoAt(x);
      if (r >= target) {
        var lo = x, hi = prev;   // lo で越え、hi で越えていない
        for (var k = 0; k < 30; k++) { var m = (lo + hi) / 2; if (rhoAt(m) >= target) lo = m; else hi = m; }
        return lo;
      }
      prev = x; rp = r;
    }
    return null;   // 全部引いても臨界にならない
  }
  function ecpSolve(rhoAt) {
    return { x: ecpCross(rhoAt, 0), xEarly: ecpCross(rhoAt, -ECP_BAND_PCM), xLate: ecpCross(rhoAt, ECP_BAND_PCM) };
  }
  // 1/M の外挿: 最後の 2 点(棒位置 x [任意の単位]、1/M)を結んで 1/M = 0 になる位置。引く向き(x が減る)で 0 に向かう時だけ
  function invMFit(points) {
    if (!points || points.length < 2) return null;
    var b = points[points.length - 1], a = null;
    for (var i = points.length - 2; i >= 0; i--) if (Math.abs(points[i].x - b.x) > 1e-9) { a = points[i]; break; }
    if (!a) return null;
    var slope = (b.invM - a.invM) / (b.x - a.x);
    if (!(slope > 0) || !(b.invM > 0)) return null;
    var xc = b.x - b.invM / slope;
    return xc < b.x ? xc : null;
  }
  function holdCreate(n) {
    var next = 0; while (next < HOLD_LEVELS.length && n >= HOLD_LEVELS[next]) next++;
    return { next: next, active: false, level: null, stableT: 0, rRef: 0 };
  }
  // n = 中性子束の指示(定格比)、rate = 率計 [1/s]
  function holdStep(h, n, rate, dt) {
    while (h.next < HOLD_LEVELS.length && n >= HOLD_LEVELS[h.next]) { h.active = true; h.level = HOLD_LEVELS[h.next]; h.next++; h.stableT = 0; h.rRef = rate; }
    while (h.next > 0 && n < HOLD_LEVELS[h.next - 1] * 0.5) h.next--;   // 下がったら、また越える時に止める
    if (h.active) {
      var tol = Math.max(0.1 * Math.abs(h.rRef), 0.0015);
      if (Math.abs(rate - h.rRef) <= tol) h.stableT += dt; else { h.rRef = rate; h.stableT = 0; }
      if (h.stableT >= HOLD_STABLE_S) h.active = false;
    }
    return h;
  }

  var api = {
    NIS_RANGES: NIS_RANGES, NIS_USE: NIS_USE, NIS_CHANNELS: NIS_CHANNELS, NIS_COUNT_TIMES: NIS_COUNT_TIMES, NIS_LIMITS: NIS_LIMITS,
    HOLD_LEVELS: HOLD_LEVELS, HOLD_STABLE_S: HOLD_STABLE_S, ECP_BAND_PCM: ECP_BAND_PCM, AUTO_PERMIT_N: AUTO_PERMIT_N,
    ecpSolve: ecpSolve, ecpCross: ecpCross, invMFit: invMFit, holdCreate: holdCreate, holdStep: holdStep,
    nisCreate: nisCreate, nisStep: nisStep, nisRead: nisRead, nisFault: nisFault, nisSetCountTime: nisSetCountTime, nisInterlocks: nisInterlocks,
    fmtLogDec: fmtLogDec,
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
