/*
 * power-plant-sim / GTCC engine (ガスタービンコンバインドサイクル)
 * 三菱重工 M701JAC 級 (1650℃級, 圧力比25, 1x1シングルシャフト構成) を代表プラントとする
 * 本格計算エンジン。純JavaScript・依存なし。ブラウザ (window.PowerPlantSimGTCC) と
 * Node (module.exports) の両対応。既存エンジン (engine-pwr.js / engine-steam.js) の
 * API思想 (createSimulator系 / command* / getState / step(dt, timeScale) の
 * サブステップ積分) を踏襲する独立モジュール。
 *
 * モデル方針 (詳細と出典は SPEC-gtcc.md):
 *  - GT は Brayton サイクルを式から解く。空気・燃焼ガスの cp は温度依存多項式
 *    (Cengel の理想気体空気 cp 多項式) を解析積分し、等エントロピー変化は
 *    エントロピー関数 φ(T)=∫cp/T dT と R ln(PR) の釣合いを二分法で解く。
 *  - 圧縮機/タービンは断熱効率で実変化を求める。燃焼器は燃料 LHV と燃焼効率から
 *    エネルギー収支で TIT を解き、制御は TIT 上限と排ガス温度上限で燃料を制限する。
 *  - 吸気条件 (温度・圧力・湿度) は湿り空気密度の式から質量流量に効く。
 *  - HRSG は3圧再熱式を圧力レベル別の熱収支で解く。HP蒸気量はピンチポイント
 *    温度差で決まるガス側上限から求め、IP/LP も同様。煙道ガス温度プロファイルを
 *    区間ごとに追い、スタック温度は節炭器収支の結果として出る。
 *  - 蒸気タービンは圧力レベル別の等エントロピー落差×内部効率 (物性は IF97 準拠の
 *    飽和表+過熱近似、汽力エンジンと同水準の扱い) で解く。HRSG の遅れは
 *    水・金属の熱容量から算定した時定数の一次遅れで表す。
 *  - 起動シーケンス (パージ→点火→昇速→同期→負荷) は回転数・温度・圧力の
 *    物理量で判定する。
 * 教育・ゲーム用途のオリジナル実装。実プラントの運転訓練・運転操作には使用できない。
 */
(function (global) {
  'use strict';
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, f) { return a + (b - a) * f; }

  // ================================================================
  // 1. 空気・燃焼ガスの物性 (温度依存 cp, 解析積分)
  // ================================================================
  // cp_air(T) [kJ/kgK], T [K]: Cengel "Thermodynamics: An Engineering Approach" の
  // 理想気体空気 cp 多項式 (250〜1200K)。1200K 超は 1200K の値から緩い傾きで延長する
  // (高温側は燃焼ガス係数で別途補正する。SPEC-gtcc.md §5 の不確かさ参照)。
  var CP_A = [1.048, -3.83e-4, 9.45e-7, -5.49e-10, 7.93e-14];
  var CP_T_MAX = 1200, CP_SLOPE_HI = 7.0e-5; // kJ/kgK^2
  function cpPolyAt(T) {
    return CP_A[0] + CP_A[1] * T + CP_A[2] * T * T + CP_A[3] * T * T * T + CP_A[4] * T * T * T * T;
  }
  var CP_AT_1200 = cpPolyAt(CP_T_MAX);
  function cpAirKJkgK(T) {
    T = clamp(T, 200, 2400);
    if (T <= CP_T_MAX) return cpPolyAt(T);
    return CP_AT_1200 + CP_SLOPE_HI * (T - CP_T_MAX);
  }
  // h(T)-h(Tref) [kJ/kg] (Tref=273.15K)。多項式の解析積分。
  function hAirKJkg(T, Tref) {
    Tref = Tref === undefined ? 273.15 : Tref;
    function F(T) {
      if (T <= CP_T_MAX) return CP_A[0] * T + CP_A[1] * T * T / 2 + CP_A[2] * T * T * T / 3 + CP_A[3] * Math.pow(T, 4) / 4 + CP_A[4] * Math.pow(T, 5) / 5;
      var f1200 = CP_A[0] * CP_T_MAX + CP_A[1] * CP_T_MAX * CP_T_MAX / 2 + CP_A[2] * Math.pow(CP_T_MAX, 3) / 3 + CP_A[3] * Math.pow(CP_T_MAX, 4) / 4 + CP_A[4] * Math.pow(CP_T_MAX, 5) / 5;
      var d = T - CP_T_MAX;
      return f1200 + CP_AT_1200 * d + CP_SLOPE_HI * d * d / 2;
    }
    return F(T) - F(Tref);
  }
  // φ(T)-φ(Tref) = ∫ cp/T dT [kJ/kgK]
  function phiAirKJkgK(T, Tref) {
    Tref = Tref === undefined ? 273.15 : Tref;
    function G(T) {
      if (T <= CP_T_MAX) return CP_A[0] * Math.log(T) + CP_A[1] * T + CP_A[2] * T * T / 2 + CP_A[3] * T * T * T / 3 + CP_A[4] * Math.pow(T, 4) / 4;
      var g1200 = CP_A[0] * Math.log(CP_T_MAX) + CP_A[1] * CP_T_MAX + CP_A[2] * CP_T_MAX * CP_T_MAX / 2 + CP_A[3] * Math.pow(CP_T_MAX, 3) / 3 + CP_A[4] * Math.pow(CP_T_MAX, 4) / 4;
      var c0 = CP_AT_1200 - CP_SLOPE_HI * CP_T_MAX;
      return g1200 + c0 * Math.log(T / CP_T_MAX) + CP_SLOPE_HI * (T - CP_T_MAX);
    }
    return G(T) - G(Tref);
  }
  // 燃焼ガス (天然ガスの希薄燃焼生成物): 組成の大半は空気だが CO2/H2O 分で cp が上がる。
  // cp_gas = 1.04*cp_air + 0.020 [kJ/kgK] とする近似 (SPEC §5)。R_gas は組成からの値。
  var GAS_CP_FACTOR = 1.04, GAS_CP_ADD = 0.020;
  var R_AIR = 0.287, R_GAS = 0.290; // kJ/kgK
  function cpGasKJkgK(T) { return GAS_CP_FACTOR * cpAirKJkgK(T) + GAS_CP_ADD; }
  function hGasKJkg(T, Tref) { Tref = Tref === undefined ? 273.15 : Tref; return GAS_CP_FACTOR * hAirKJkg(T, Tref) + GAS_CP_ADD * (T - Tref); }
  function phiGasKJkgK(T, Tref) { Tref = Tref === undefined ? 273.15 : Tref; return GAS_CP_FACTOR * phiAirKJkgK(T, Tref) + GAS_CP_ADD * Math.log(T / Tref); }
  // 等エントロピー温度の二分法ソルバ: phi(T2)-phi(T1) = dPhi となる T2
  function isentropicT(T1, dPhi, isGas) {
    var phi = isGas ? phiGasKJkgK : phiAirKJkgK;
    var target = phi(T1) + dPhi;
    var lo = 200, hi = 2600;
    if (target <= phi(lo)) return lo;
    if (target >= phi(hi)) return hi;
    for (var i = 0; i < 40; i++) {
      var mid = 0.5 * (lo + hi);
      if (phi(mid) < target) lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi);
  }
  // h から T を逆引き
  function tempFromH(hTarget, isGas, guess) {
    var hF = isGas ? hGasKJkg : hAirKJkg;
    var lo = 200, hi = 2600;
    if (hTarget <= hF(lo)) return lo;
    if (hTarget >= hF(hi)) return hi;
    for (var i = 0; i < 40; i++) {
      var mid = 0.5 * (lo + hi);
      if (hF(mid) < hTarget) lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi);
  }
  // 理想 Brayton 効率 (照合用に公開): η = 1 - rp^(-(κ-1)/κ)
  function idealBraytonEta(rp, kappa) { return 1 - Math.pow(rp, -(kappa - 1) / kappa); }

  // ================================================================
  // 2. 水・蒸気物性 (IAPWS IF97 準拠の表補間。汽力エンジンと同水準)
  // ================================================================
  var TC_K = 647.096, PC_MPA = 22.064;
  var WAGNER = [-7.85951783, 1.84408259, -11.7866497, 22.6807411, -15.9618719, 1.80122502];
  var WAGNER_EXP = [1.0, 1.5, 3.0, 3.5, 4.0, 7.5];
  function saturationPressureMPa(Tk) {
    if (Tk <= 273.16) Tk = 273.16; if (Tk >= TC_K) return PC_MPA;
    var tau = 1 - Tk / TC_K, s = 0;
    for (var i = 0; i < 6; i++) s += WAGNER[i] * Math.pow(tau, WAGNER_EXP[i]);
    return PC_MPA * Math.exp(s * TC_K / Tk);
  }
  var _tsatCache = {};
  function saturationTempC(pMPa) {
    var key = Math.round(pMPa * 2000);
    if (_tsatCache[key] !== undefined) return _tsatCache[key];
    var lo = 273.16, hi = TC_K - 1e-6;
    if (pMPa <= saturationPressureMPa(lo)) return lo - 273.15;
    if (pMPa >= PC_MPA) return TC_K - 273.15;
    for (var i = 0; i < 40; i++) {
      var mid = 0.5 * (lo + hi);
      if (saturationPressureMPa(mid) < pMPa) lo = mid; else hi = mid;
    }
    var _r = 0.5 * (lo + hi) - 273.15;
    _tsatCache[key] = _r;
    return _r;
  }
  var SAT_T = [0, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 325, 344.8, 350, 360, 370];
  var SAT_HF = [0.0, 104.9, 209.3, 313.9, 419.2, 525.1, 632.2, 741.1, 852.4, 966.8, 1085.4, 1210.7, 1344.0, 1493.7, 1610.5, 1670.9, 1760.5, 1893.4];
  var SAT_HG = [2501.4, 2547.2, 2592.1, 2634.6, 2675.5, 2713.1, 2746.4, 2773.2, 2793.7, 2801.9, 2799.5, 2779.0, 2749.0, 2680.0, 2595.0, 2563.6, 2442.0, 2257.0];
  function interpSat(table, tC) {
    if (tC <= SAT_T[0]) return table[0];
    for (var i = 1; i < SAT_T.length; i++) {
      if (tC <= SAT_T[i]) { var f = (tC - SAT_T[i - 1]) / (SAT_T[i] - SAT_T[i - 1]); return table[i - 1] + f * (table[i] - table[i - 1]); }
    }
    return table[table.length - 1];
  }
  function hfSatKJkg(tC) { return interpSat(SAT_HF, tC); }
  function hgSatKJkg(tC) { return interpSat(SAT_HG, tC); }
  // 過熱蒸気表 (IF97/JSME 公表値, 汽力エンジンと同一の節点): 圧力ごとに [T, h, v]
  var SUPER = {
    0.5: [[200, 2855.4, 0.4249], [300, 3064.6, 0.5226], [400, 3271.9, 0.6173], [500, 3483.9, 0.7109], [600, 3697.9, 0.8041]],
    1.0: [[200, 2827.9, 0.2059], [300, 3051.2, 0.2580], [400, 3263.5, 0.3066], [500, 3478.4, 0.3541], [600, 3690.3, 0.4011]],
    3.0: [[300, 2993.6, 0.08114], [400, 3230.9, 0.09936], [500, 3456.5, 0.11619], [600, 3682.3, 0.13243]],
    5.0: [[300, 2924.5, 0.04532], [400, 3195.7, 0.05781], [500, 3434.7, 0.06858], [600, 3666.5, 0.07869]],
    10.0: [[400, 3241.7, 0.02641], [500, 3375.1, 0.03279], [600, 3625.8, 0.03837]],
    15.0: [[400, 3159.2, 0.01565], [500, 3310.8, 0.02002], [600, 3583.3, 0.02367]],
    20.0: [[400, 2977.0, 0.00994], [500, 3239.8, 0.01477], [600, 3529.1, 0.01818]]
  };
  var SUPER_P = Object.keys(SUPER).map(Number).sort(function (a, b) { return a - b; });
  function superAtP(pKey, tC, col) {
    var rows = SUPER[pKey]; var t = clamp(tC, rows[0][0], rows[rows.length - 1][0]);
    for (var i = 0; i < rows.length - 1; i++) {
      if (t <= rows[i + 1][0]) { var f = (t - rows[i][0]) / (rows[i + 1][0] - rows[i][0]); return lerp(rows[i][col], rows[i + 1][col], f); }
    }
    return rows[rows.length - 1][col];
  }
  function superInterp(pMPa, tC, col) {
    var p = clamp(pMPa, SUPER_P[0], SUPER_P[SUPER_P.length - 1]);
    for (var i = 0; i < SUPER_P.length - 1; i++) {
      if (p <= SUPER_P[i + 1]) {
        var f = (Math.log(p) - Math.log(SUPER_P[i])) / (Math.log(SUPER_P[i + 1]) - Math.log(SUPER_P[i]));
        return lerp(superAtP(SUPER_P[i], tC, col), superAtP(SUPER_P[i + 1], tC, col), f);
      }
    }
    return superAtP(SUPER_P[SUPER_P.length - 1], tC, col);
  }
  function hSuperKJkg(pMPa, tC) {
    var ts = saturationTempC(pMPa);
    if (tC <= ts + 0.5) return hgSatKJkg(ts);
    return superInterp(pMPa, tC, 1);
  }
  function sfSatKJkgK(pMPa) {
    var T = saturationTempC(pMPa) + 273.15;
    return 4.186 * Math.log(T / 273.15) * (1 - 0.06 * Math.max(0, (T - 373) / 300));
  }
  function sgSatKJkgK(pMPa) {
    var ts = saturationTempC(pMPa);
    return sfSatKJkgK(pMPa) + (hgSatKJkg(ts) - hfSatKJkg(ts)) / (ts + 273.15);
  }
  function sSuperKJkgK(pMPa, tC) {
    var ts = saturationTempC(pMPa);
    if (tC <= ts + 0.5) return sgSatKJkgK(pMPa);
    var cp = (hSuperKJkg(pMPa, tC) - hgSatKJkg(ts)) / Math.max(tC - ts, 1);
    return sgSatKJkgK(pMPa) + cp * Math.log((tC + 273.15) / (ts + 273.15));
  }
  function hIsentropicToKJkg(pFrom, hFrom, sFrom, pTo) {
    var sf = sfSatKJkgK(pTo), sg = sgSatKJkgK(pTo);
    if (sFrom >= sg) {
      var lo = saturationTempC(pTo) + 1, hi = 650;
      for (var i = 0; i < 30; i++) { var mid = (lo + hi) / 2; if (sSuperKJkgK(pTo, mid) < sFrom) lo = mid; else hi = mid; }
      return hSuperKJkg(pTo, (lo + hi) / 2);
    }
    var x = clamp((sFrom - sf) / (sg - sf), 0, 1);
    var ts = saturationTempC(pTo);
    return hfSatKJkg(ts) + x * (hgSatKJkg(ts) - hfSatKJkg(ts));
  }
  function hWaterKJkg(tC) { return (4.19 + 0.0011 * Math.max(0, tC - 100)) * tC; }

  // ================================================================
  // 3. プラント定義 (M701JAC級, 1x1)
  //    出典は SPEC-gtcc.md §1 の対応表を参照。
  // ================================================================
  var DEF = {
    id: 'gtcc701jac', name: 'GTCC (M701JAC級, 1x1, 三圧再熱)',
    ratedSpeedRpm: 3000,
    pressureRatioRated: 25.0,          // MHI公表値 25:1
    titRatedC: 1650,                   // タービン入口温度 1650℃級 (MHI公表)
    gtRatedMW: 574,                    // GT単機 ISO定格 (MHI公表, 2015年型)
    gtEtaRated: 0.434,                 // GT単機効率 LHV (同上)
    exhaustFlowRatedKgS: 1024,         // 排ガス流量 (同上, 参考値)
    exhaustTempRatedC: 646,            // 排ガス温度 (同上, 参考値)
    ccRatedMW: 840,                    // コンバインド出力 1x1 (同上)
    ccEtaRated: 0.64,                  // コンバインド効率 LHV >64% (同上)
    fuelLHV_MJkg: 50.0,                // 天然ガス LHV (メタン 50.0 MJ/kg 級)
    etaCombustor: 0.99,                // 燃焼効率 (大型DLN燃焼器の代表値)
    etaCompressor: 0.91,               // 圧縮機断熱効率 (公表レンジ 0.88〜0.91 から選定)
    etaTurbine: 0.92,                  // タービン段落効率 (コア流, 公表レンジ 0.88〜0.92 から選定)
    etaCoolingExpansion: 0.70,         // 冷却空気の部分膨張効率 (同定不能係数, SPEC §5)
    etaGenerator: 0.985, etaMechanical: 0.99,
    combustorPressureLossFrac: 0.03,   // 燃焼器圧損 (入口圧の3%, 標準値)
    exhaustBackpressureKPa: 4.0,       // HRSG+煙道の背圧
    coolingAirFrac: 0.12,              // 冷却空気割合 (1650℃級の公表レンジ 0.10〜0.25, SPEC §5)
    // 定格空気流量は「定格点で GT 出力 574MW と釣り合う」よう同定した値 (SPEC §3)。
    airFlowRatedKgS: 975,
    // HRSG (三圧再熱, MHI技報のタイGTCC実機諸元に基づく)
    hpPressureRatedMPa: 16.1, hpTempC: 600,   // HP主蒸気 (16.1MPaG x 600℃)
    ipPressureRatedMPa: 3.1, ipTempC: 600,    // IP再熱 (3.1MPaG x 600℃, 再熱出口)
    lpPressureRatedMPa: 0.51, lpTempC: 306,   // LP蒸気 (0.51MPaG x 306℃)
    pinchHP_K: 10, pinchIP_K: 12, pinchLP_K: 12, // ピンチポイント温度差 (設計標準 8〜15K)
    approachHP_K: 6,                        // 節炭器アプローチ (標準 3〜8K)
    hrsgLossFrac: 0.01,                     // HRSG 放熱損失
    feedTempC: 110,                         // HRSG入口給水 (復水+LP節炭器出口の集約値)
    condenserPressureRatedKPa: 4.9,         // 冷却水20℃時 (汽力と同条件)
    etaST_HP: 0.85, etaST_IP: 0.87, etaST_LP: 0.88, // 蒸気タービン段落群内部効率
    auxRate: 0.022,                         // 所内率 (GTCC代表値 約2%)
    titLimitC: 1650, exhaustTempLimitC: 800, // 制御上限 (排ガス上限は金属保護の余裕値)
    rampMWPerMin: 66,                       // MHI公表 ランプレート 66 MW/min
    turndownFrac: 0.50                      // MHI公表 ターンダウン 50%
  };
  // HRSG 熱容量からの時定数算定 (SPEC §3): 水インベントリ+金属の熱容量 C [MJ/K] を
  // 定格ガス熱容量率 m*cp [MW/K] で割ると応答の時定数になる。
  (function () {
    var mCp = DEF.airFlowRatedKgS * 1.10 / 1000; // MW/K (排ガス側, 約 0.94 MW/K)
    DEF.tauHRSG_HP = 260e3 / (mCp * 1000) * 1000 / 1000; // 下で秒単位に直す
    // C_HP: ドラム水 25t*5.0 + 金属 180t*0.5 = 215 MJ/K → tau = C/(m cp) [s]
    DEF.tauHRSG_HP = 215000 / (DEF.airFlowRatedKgS * 1.10); // ≈ 228 s
    DEF.tauHRSG_IP = 160000 / (DEF.airFlowRatedKgS * 1.10); // ≈ 170 s
    DEF.tauHRSG_LP = 120000 / (DEF.airFlowRatedKgS * 1.10); // ≈ 128 s
    DEF.tauSteamChest = 45; // 蒸気室+主蒸気管の遅れ (金属・蒸気在庫からの見積り)
    DEF.tauExhaustMetal = 20; // 排ガスダクト金属の遅れ
    // ロータ慣性: 回転体質量・半径からの見積り (SPEC §3)。定格回転の運動エネルギー
    DEF.rotorKE_GJ = 8.4; // 0.5*J*ω^2, J≈1.7e5 kg m2, ω=314 rad/s
  })();

  var INITIAL_CONDITIONS = {
    rated: { id: 'rated', name: '定格運転中', loadFrac: 1.0, started: true },
    load70: { id: 'load70', name: '70%負荷運転中', loadFrac: 0.7, started: true },
    load50: { id: 'load50', name: '50%負荷運転中', loadFrac: 0.5, started: true },
    cold: { id: 'cold', name: '停止中 (起動前)', loadFrac: 0, started: false }
  };

  // ================================================================
  // 4. GT サイクル計算 (式から解く中核)
  //    入力: 空気質量流量, 燃料質量流量, 吸気条件, 圧力比
  //    出力: 各部温度・圧力, 圧縮機/タービン仕事, 正味出力, 効率, 排ガス状態
  // ================================================================
  function solveGTCycle(opt) {
    var T1 = opt.ambTempC + 273.15;
    var p1 = opt.ambPressureKPa; // kPa
    var rp = Math.max(opt.pressureRatio, 1.01);
    var mAir = opt.airFlowKgS, mFuel = opt.fuelFlowKgS;
    // --- 圧縮機: 等エントロピー出口を φ の釣合いから解き、効率で実出口を求める
    var T2s = isentropicT(T1, R_AIR * Math.log(rp), false);
    var h1 = hAirKJkg(T1), h2s = hAirKJkg(T2s);
    var etaC = opt.etaCompressor !== undefined ? opt.etaCompressor : DEF.etaCompressor;
    var h2 = h1 + (h2s - h1) / etaC;
    var T2 = tempFromH(h2, false);
    var p2 = p1 * rp;
    var wComp = mAir * (h2 - h1) / 1000; // MW
    // --- 冷却空気の分離 (冷却タービンの教科書モデル):
    // 圧縮機吐出空気のうち coolingAirFrac は燃焼器を通らず翼冷却へ回る。
    // コア流だけが TIT まで加熱され、冷却空気は圧縮機出口温度のまま
    // タービン内で部分膨張して仕事の一部を担い、排ガスに合流する。
    var mCool = DEF.coolingAirFrac * mAir;
    var mCoreAir = mAir - mCool;
    // --- 燃焼器: エネルギー収支 (コア空気+燃料+燃焼熱 = コア生成ガス)
    // (mCoreAir+mFuel)*h3 = mCoreAir*h2 + mFuel*LHV*eta_b。燃料顕熱は小さいため 0 と置く (SPEC §5)。
    var mCoreGas = mCoreAir + mFuel;
    var h3 = mFuel > 1e-9
      ? (mCoreAir * h2 + mFuel * DEF.fuelLHV_MJkg * 1000 * DEF.etaCombustor) / mCoreGas
      : h2;
    var T3 = tempFromH(h3, true);
    var p3 = p2 * (1 - DEF.combustorPressureLossFrac);
    // --- タービン: 膨張比は HRSG 背圧まで。コア流と冷却流を別々に膨張させ合流させる
    var p4 = p1 + DEF.exhaustBackpressureKPa;
    var prT = Math.max(p3 / p4, 1.01);
    var T4s = isentropicT(T3, -R_GAS * Math.log(prT), true);
    var h3g = hGasKJkg(T3), h4s = hGasKJkg(T4s);
    var etaT = opt.etaTurbine !== undefined ? opt.etaTurbine : DEF.etaTurbine;
    var h4core = h3g - etaT * (h3g - h4s);
    // 冷却空気: 圧縮機出口 (T2, p2) から排圧まで部分膨張 (効率 etaCoolingExpansion)
    var Tcs = isentropicT(T2, -R_AIR * Math.log(Math.max(p2 / p4, 1.01)), false);
    var hCs = hAirKJkg(Tcs);
    var hCoolOut = h2 - DEF.etaCoolingExpansion * (h2 - hCs);
    var mGas = mAir + mFuel;
    var wTurb = (mCoreGas * (h3g - h4core) + mCool * (h2 - hCoolOut)) / 1000; // MW
    // 合流後の排ガスエンタルピーは両流のエネルギー収支から
    var h4 = (mCoreGas * h4core + mCool * hCoolOut) / mGas;
    var T4 = tempFromH(h4, true);
    var wNetShaft = (wTurb - wComp) * DEF.etaMechanical;
    var gtMW = Math.max(wNetShaft, 0) * DEF.etaGenerator;
    var fuelMW = mFuel * DEF.fuelLHV_MJkg;
    return {
      T1K: T1, T2K: T2, T2sK: T2s, T3K: T3, T4K: T4, T4sK: T4s,
      compressorExitC: T2 - 273.15, titC: T3 - 273.15, exhaustTempC: T4 - 273.15,
      p2KPa: p2, p3KPa: p3, p4KPa: p4, turbinePR: prT,
      compressorMW: wComp, turbineMW: wTurb, netShaftMW: wNetShaft,
      gtMW: gtMW, fuelMW: fuelMW, gtEta: fuelMW > 0.1 ? gtMW / fuelMW : 0,
      mAir: mAir, mFuel: mFuel, mGas: mGas,
      hExhaustKJkg: hGasKJkg(T4), hAmbientKJkg: hGasKJkg(T1)
    };
  }
  // TIT から必要燃料流量を逆解く (定格点の同定・制御FF用)。
  // h3(TIT) が与えられれば燃焼器収支は燃料について線形。
  function fuelForTIT(mAir, T2K, titK) {
    var h2 = hAirKJkg(T2K), h3 = hGasKJkg(titK);
    // 燃料が加熱するのはコア空気 (冷却空気を除く) のみ:
    // (mCore+mF)*h3 = mCore*h2 + mF*LHV*eta_b → mF = mCore*(h3-h2)/(LHV*eta_b - h3)
    var mCore = mAir * (1 - DEF.coolingAirFrac);
    var denom = DEF.fuelLHV_MJkg * 1000 * DEF.etaCombustor - h3;
    if (denom <= 0) return 0;
    return Math.max(mCore * (h3 - h2) / denom, 0);
  }
  // 湿り空気密度 [kg/m3]: 乾燥空気分圧と水蒸気分圧の和 (理想気体)。
  // psat は Wagner 式 (IAPWS)。適用範囲は SPEC §5 (気温 -20〜50℃, RH 0〜100%)。
  function moistAirDensityKgM3(tempC, pressureKPa, rhFrac) {
    var T = tempC + 273.15;
    var psat = saturationPressureMPa(T) * 1000; // kPa
    var pv = clamp(rhFrac, 0, 1) * psat;
    var pd = Math.max(pressureKPa - pv, 1);
    return pd / (0.287 * T) + pv / (0.4615 * T);
  }

  // ================================================================
  // 5. HRSG + 蒸気タービン (熱収支から解く)
  //    ガス温度プロファイルを HP過熱+蒸発 / HP節炭器+再熱 / IP / LP の
  //    区間に分け、各蒸発区間はピンチでガス出口温度が決まる。
  // ================================================================
  function solveHRSG(exh) {
    // exh: { mGas, exhaustTempC, cpGasAvg }
    var d = DEF;
    var mG = exh.mGas, Tg = exh.exhaustTempC;
    var cpG = 1.13; // 排ガス平均 cp [kJ/kgK] (300〜750℃域の燃焼ガス代表値, SPEC §5)
    var loss = 1 - d.hrsgLossFrac;
    function gasHeatMW(fromC, toC) { return mG * cpG * Math.max(fromC - toC, 0) / 1000 * loss; }
    // 圧力は滑圧: 流量比で HP/IP/LP とも下がる (下限あり)
    var fr = clamp(exh.loadFrac !== undefined ? exh.loadFrac : 1, 0, 1.1);
    var pSlide = d.hpPressureRatedMPa * clamp(0.45 + 0.55 * fr, 0.45, 1.0);
    var pHP = Math.max(pSlide, Math.min(exh.pDrumMPa || 0, 17));   // 停止の後などドラムに圧力が残っている間は、その圧力で沸く
    var tSH = Math.min(d.hpTempC, Math.max(Tg - 25, 0)), tRH = Math.min(d.ipTempC, Math.max(Tg - 25, 0)), tLP = Math.min(d.lpTempC, Math.max(Tg - 25, 0));   // 過熱器の出口は排ガスの入口より熱くならない (差 25 ℃)。600 ℃ を超える分は減温器で抑える
    var pIP = d.ipPressureRatedMPa * clamp(0.45 + 0.55 * fr, 0.45, 1.0);
    var pLP = d.lpPressureRatedMPa * clamp(0.5 + 0.5 * fr, 0.5, 1.0);
    var tsHP = saturationTempC(pHP), tsIP = saturationTempC(pIP), tsLP = saturationTempC(pLP);
    var result = { pSlide: pSlide, pHP: pHP, pIP: pIP, pLP: pLP, tsHP: tsHP, tsIP: tsIP, tsLP: tsLP,
      hpFlow: 0, ipFlow: 0, lpFlow: 0, hpTempC: Math.max(Tg, 0), stackTempC: Tg, pinchHP: Tg - tsHP, pinchIP: 0, pinchLP: 0,
      qRecoveredMW: 0, residualMW: 0, stMW: 0, condKPa: d.condenserPressureRatedKPa };
    if (mG < 1 || Tg < 120) {
      result.pSlide = 0.101; result.pHP = 0.101; result.pIP = 0.101; result.pLP = 0.101;
      result.tsHP = saturationTempC(0.101); result.tsIP = result.tsHP; result.tsLP = result.tsHP;
      result.pinchHP = 0; result.stackTempC = Tg;
      return result;
    }
    result.hpTempC = tSH;
    // --- HP: 過熱器+再熱器+蒸発器の高温区間。ガス出口 = Tsat(HP)+ピンチ。
    // この区間のガス熱は HP蒸気生成と再熱に使われる。再熱量は HP タービン出口
    // エンタルピーに依存するため、HP流量と再熱量を2回反復して解く。
    var hHP = hSuperKJkg(pHP, tSH);
    var hEcoOutHP = hfSatKJkg(tsHP) - 4.19 * d.approachHP_K; // アプローチ分だけ飽和水未満
    var TgAfterHPevap = tsHP + d.pinchHP_K;
    var hpFlow = 0, reheatDutyMW = 0, hHPexit = 0;
    if (Tg > TgAfterHPevap + 5) {
      var qHot = gasHeatMW(Tg, TgAfterHPevap);
      for (var it = 0; it < 5; it++) {
        hpFlow = Math.max((qHot - reheatDutyMW) * 1000 / Math.max(hHP - hEcoOutHP, 100), 0);
        // HP タービン出口 (低温再熱) を求め、再熱量を更新する
        var sHP = sSuperKJkgK(pHP, tSH);
        var h2sHP = hIsentropicToKJkg(pHP, hHP, sHP, pIP);
        hHPexit = hHP - d.etaST_HP * (hHP - h2sHP);
        reheatDutyMW = hpFlow * (hSuperKJkg(pIP, tRH) - hHPexit) / 1000;
      }
      // 最後に再熱量を固定して HP 流量を解き直し、ピンチ条件と厳密に一致させる
      hpFlow = Math.max((qHot - reheatDutyMW) * 1000 / Math.max(hHP - hEcoOutHP, 100), 0);
    }
    // --- IP: 蒸発器区間 (ガス入口は高温区間出口)
    var TgAfterIPevap = tsIP + d.pinchIP_K;
    var hIP = hSuperKJkg(pIP, tRH);
    var hEcoOutIP = hfSatKJkg(tsIP) - 4.19 * d.approachHP_K;
    var ipFlow = 0;
    if (TgAfterHPevap > TgAfterIPevap + 5 && Tg > TgAfterHPevap + 5) {
      var qIP = gasHeatMW(TgAfterHPevap, TgAfterIPevap);
      ipFlow = qIP * 1000 / Math.max(hIP - hEcoOutIP, 100);
    }
    // --- LP: 同様
    var TgAfterLPevap = tsLP + d.pinchLP_K;
    var hLP = hSuperKJkg(pLP, tLP);
    var hEcoOutLP = hfSatKJkg(tsLP) - 4.19 * d.approachHP_K;
    var lpFlow = 0;
    if (TgAfterIPevap > TgAfterLPevap + 5 && Tg > TgAfterHPevap + 5) {
      var qLP = gasHeatMW(TgAfterIPevap, TgAfterLPevap);
      lpFlow = qLP * 1000 / Math.max(hLP - hEcoOutLP, 100);
    }
    // --- 全体熱収支による流量の確定:
    // ピンチで決まる流量 (上限) のままでは、給水加熱まで含めた蒸気側の総受熱が
    // 「ガスをスタック下限 85℃ まで冷やして得られる熱」を超える場合がある
    // (節炭器がガス流路全体に分散する実機でも同じ総量制約がある)。
    // その場合は IP/LP (低圧側) から比例配分で流量を絞り、総収支を閉じる。
    // HP は高温区間のピンチで決まる流量を優先的に維持する。
    var hFeedLPin = hWaterKJkg(d.feedTempC);
    var dutyHP = hpFlow * (hHP - hFeedLPin) / 1000, dutyIP = ipFlow * (hIP - hFeedLPin) / 1000, dutyLP = lpFlow * (hLP - hFeedLPin) / 1000;
    var qAvail = gasHeatMW(Tg, 85); // スタック下限 85℃ (結露・腐食回避) までの利用可能熱
    var dTotal = dutyHP + dutyIP + dutyLP + reheatDutyMW;
    if (dTotal > qAvail && dTotal > 0) {
      var excess = dTotal - qAvail;
      var lowDuty = dutyIP + dutyLP;
      if (lowDuty > 0) {
        var sLow = clamp(1 - excess / lowDuty, 0, 1);
        ipFlow *= sLow; lpFlow *= sLow;
        dutyIP *= sLow; dutyLP *= sLow; dTotal = dutyHP + dutyIP + dutyLP + reheatDutyMW;
      }
      if (dTotal > qAvail && dutyHP > 0) { // それでも超える場合は HP も絞る
        var sHP = clamp((qAvail - reheatDutyMW) / Math.max(dutyHP, 0.01), 0, 1);
        hpFlow *= sHP; dutyHP *= sHP;
        reheatDutyMW *= sHP; dTotal = dutyHP + dutyIP + dutyLP + reheatDutyMW;
      }
    }
    // --- ガス温度カスケード (実流量の duty から各区間出口温度と実ピンチを求める)
    // 物理的な並び: [HP過熱+再熱+HP蒸発] → [IP蒸発] → [LP蒸発] → [節炭器群 (集約)]
    var mCpLoss = mG * cpG * loss / 1000; // MW/K
    var tg1 = Tg - (hpFlow * (hHP - hEcoOutHP) / 1000 + reheatDutyMW) / mCpLoss;
    var tg2 = tg1 - (ipFlow * (hIP - hEcoOutIP) / 1000) / mCpLoss;
    var tg3 = tg2 - (lpFlow * (hLP - hEcoOutLP) / 1000) / mCpLoss;
    var ecoDuty = (hpFlow * (hEcoOutHP - hFeedLPin) + ipFlow * (hEcoOutIP - hFeedLPin) + lpFlow * (hEcoOutLP - hFeedLPin)) / 1000;
    var stack = tg3 - ecoDuty / mCpLoss;
    if (stack < 80) stack = 80; // 集約モデルの下限 (SPEC §5)
    result.hpFlow = hpFlow; result.ipFlow = ipFlow; result.lpFlow = lpFlow;
    result.stackTempC = stack;
    result.pinchHP = tg1 - tsHP;
    result.pinchIP = tg2 - tsIP;
    result.pinchLP = tg3 - tsLP;
    result.qRecoveredMW = mG * cpG * (Tg - stack) / 1000 * loss;
    // 蒸気側が受け取る熱: 各蒸気流の (入口給水→出口蒸気) エンタルピー増 + 再熱分 (後段で加算)
    var qSteamSide = (hpFlow * (hHP - hFeedLPin) + ipFlow * (hIP - hFeedLPin) + lpFlow * (hLP - hFeedLPin)) / 1000;
    result.qSteamNoReheatMW = qSteamSide;
    // --- 蒸気タービン: HP (主蒸気→再熱圧) / IP (再熱+IP蒸気→LP圧) / LP (→復水器)
    var pCond = clamp(exh.condKPa || d.condenserPressureRatedKPa, 1.5, 101.3) / 1000;   // 真空が悪いと低圧段の落差が減り、出力が下がる
    var h1 = hHP, s1 = sSuperKJkgK(pHP, tSH);
    var h2s = hIsentropicToKJkg(pHP, h1, s1, pIP);
    var h2 = h1 - d.etaST_HP * (h1 - h2s); // HP出口 = 低温再熱
    var tColdRH = (function () { // 低温再熱温度を h2 から概算 (表示用)
      var lo = tsIP + 1, hi = 640;
      for (var i = 0; i < 25; i++) { var mid = (lo + hi) / 2; if (hSuperKJkg(pIP, mid) < h2) lo = mid; else hi = mid; }
      return (lo + hi) / 2;
    })();
    var h3 = hSuperKJkg(pIP, tRH), s3 = sSuperKJkgK(pIP, tRH);
    var h4s = hIsentropicToKJkg(pIP, h3, s3, pLP);
    var h4 = h3 - d.etaST_IP * (h3 - h4s);
    var h5s = hIsentropicToKJkg(pLP, hSuperKJkg(pLP, tLP), sSuperKJkgK(pLP, tLP), pCond);
    var hLPin = hSuperKJkg(pLP, tLP);
    var h5lp = hLPin - d.etaST_LP * (hLPin - h5s);
    // IP/LP 段: IP出口 (h4) の流量は (再熱流量+IP蒸気)、LP入口で LP蒸気が合流する
    var rhFlow = hpFlow; // 再熱流量 = HP流量 (抽気は集約モデルでは無視, SPEC §5)
    var wHP = hpFlow * (h1 - h2) / 1000;
    var wIP = (rhFlow + ipFlow) * (h3 - h4) / 1000;
    // LP段は IP排気と LP蒸気の混合エンタルピーから復水器まで
    var mixFlow = rhFlow + ipFlow + lpFlow;
    var hMix = mixFlow > 0 ? ((rhFlow + ipFlow) * h4 + lpFlow * hLPin) / mixFlow : hLPin;
    var sMixApprox = sSuperKJkgK(pLP, tLP); // 混合後の代表エントロピー (近似, SPEC §5)
    var hExhaustS = hIsentropicToKJkg(pLP, hMix, sMixApprox, pCond);
    var wLP = mixFlow * (hMix - (hMix - d.etaST_LP * (hMix - hExhaustS))) / 1000;
    var stShaft = wHP + wIP + wLP;
    result.stMW = Math.max(stShaft, 0) * d.etaGenerator;
    result.coldReheatTempC = tColdRH;
    result.reheatDutyMW = rhFlow * (h3 - h2) / 1000;
    // 収支残差: ガス側回収熱 - (蒸気側受熱 + 再熱分)。再熱は HP 排気への再加熱であり
    // 蒸気側受熱に含めて照合する。
    result.residualMW = result.qRecoveredMW - (qSteamSide + result.reheatDutyMW);
    return result;
  }

  // ================================================================
  // 6. シミュレータ本体
  // ================================================================
  var IGV_MIN = 0.25;      // IGV の最小開度 (起動・無負荷・低負荷)
  var EXH_SET_C = 645;     // IGV の自動: 部分負荷でも排ガスをこの温度に保つように開度を変える (HRSG の蒸気を熱く保つため)
  function GTCCSim(ic) {
    var d = DEF, L = ic.loadFrac;
    this.def = d; this.ic = ic; this.t = 0;
    // 吸気条件 (ISO条件を既定: 15℃, 101.325kPa, RH60%)
    this.ambTempC = 15; this.ambPressureKPa = 101.325; this.ambRH = 0.60;
    // GT 状態
    this.seq = ic.started ? 'loaded' : 'stopped'; // stopped|purge|accel|fsnl|loaded|tripped
    this.speedFrac = ic.started ? 1 : 0;
    this.purgeDone = !!ic.started; this.purging = false; this.purgeTimer = 0; this.fanRunning = !!ic.started;
    this.ignited = !!ic.started;
    this.synchronized = !!ic.started;
    this.igvFrac = ic.started ? 1 : IGV_MIN;
    this.airFlowKgS = ic.started ? this._airFlowTarget(L) : 0;
    this.fuelFlowKgS = 0; this.fuelCmdKgS = 0;
    this.loadDemandMW = d.ccRatedMW * L;
    this.govAuto = true;
    this.titLimitActive = false; this.exhaustLimitActive = false;
    // サイクル計算の現在値 (初期は定常解で置く)
    this.cycle = null; this.exhaustTempStateC = 25;
    // HRSG/ST 状態 (一次遅れの状態変数)
    this.hpFlow = 0; this.ipFlow = 0; this.lpFlow = 0; this.stPowerMW = 0;
    this.hrsg = null;
    this.cwTempC = 20; this.cwFlowFrac = 1.0;
    this.condPressureKPa = ic.started ? d.condenserPressureRatedKPa : 101.3;   // 起動前は真空破壊弁が開いていて大気圧
    this.gtTripped = false; this.stTripped = false;
    // 蒸気タービンの軸 (SSS クラッチの先)。暖機をしてから 3,000 rpm でつながり、車室の温度に合わせて蒸気を増やす
    this.stRpm = ic.started ? d.ratedSpeedRpm : 0; this.stCoupled = !!ic.started; this.stRolling = false;
    this.stAdm = ic.started ? 1 : 0; this.stMetalC = ic.started ? 540 : 42;
    this.stHoldRpm = d.ratedSpeedRpm; this.stRateRpmMin = 350; this.sssBlock = false;
    this.limitS = 0; this.runback = false; this.rbCapMW = null; this.fwStop = false; this.stackOpen = true;
    // 主操作盤の機器 (2026-12-09 監査: 未実装 (unimpl) だったボタンを全て実働化)
    this.coolIn = false;               // 吸気冷却 (蒸発式): 入口温度が下がり出力が上がる
    this.oilPumpOn = [true, false];    // 潤滑油ポンプ A/B: A 運転 / B 待機が通常。全停が続くと軸受保護でトリップ
    this.oilLowTimer = 0;
    this.fuelValveOpen = true;         // 燃料弁 (主操作盤)。閉じれば燃料遮断
    this.fwAuto = true; this.fwValveFrac = L; this.hpLevelMm = 0;   // HRSG 給水制御と HP ドラム見かけ水位 [mm]
    this.hpInvKg = 0;         // HP ドラム＋循環回路の水在庫の定格平衡からの偏差 [kg]
    this.hpVoid = ic.started ? 0.18 + 0.5 * clamp(L, 0, 1) : 0.18;   // ライザボイド率の状態
    this.hpVoidRef = this.hpVoid;   // 水位設定が追いついた後のボイド率 (ゆっくり追う)
    this.hpPrevP = null;      // 前回サブステップの HP 蒸気圧力 [MPa] (圧力微分用, 初回は現在値で初期化)
    this.stBypFrac = 0;                // 蒸気バイパス弁開度 (ST 蒸気を復水器へ逃がす)
    this.vacIn = true; this.condAirKPa = 0;   // 真空エゼクタ: 切ると空気漏入で真空が悪化
    this.alarms = []; this.events = [];
    this._pvInit(); // 配管操作の盤の電動弁 (js/plants/pipe-valves.js)
    if (ic.started) {
      // 定常解へ初期化: 目標負荷に合う燃料を TIT/出力の反復で求める
      this._initLoaded(L);
    } else {
      this.cycle = solveGTCycle({ ambTempC: 15, ambPressureKPa: 101.325, airFlowKgS: 0.001, fuelFlowKgS: 0, pressureRatio: 1.01 });
      this.exhaustTempStateC = 15;
      this.hrsg = solveHRSG({ mGas: 0, exhaustTempC: 15, loadFrac: 0 });
    }
    this.massEnergyResidualMW = this.hrsg ? this.hrsg.residualMW : 0;
    this.hpPMPa = this.hrsg ? this.hrsg.pHP : 0.101;
    if (ic.started) { this.hpVoid = this.hpVoidRef = 0.18 + 0.5 * clamp(this.hpFlow / 128, 0, 1.3); this.fwValveFrac = this.hpFlow * 1.01 / 160; }
  }
  // 吸気条件と IGV から決まる空気質量流量 (定格体積流量×密度比×IGV特性)
  GTCCSim.prototype._pIn = function () { // 圧縮機入口の圧力 = 大気圧 - 吸気フィルタの差圧 (故障 inlet.clog の value [kPa])
    return this.ambPressureKPa - (this._fsum ? clamp(this._fsum('inlet.clog'), 0, 10) : 0) - (this.filterDpKPa || 0);
  };
  GTCCSim.prototype._airFlowTarget = function (loadFracHint) {
    var d = DEF;
    var rho = moistAirDensityKgM3(this.ambTempC, this._pIn(), this.ambRH); // 吸気フィルタの差圧を引いた圧縮機入口の圧力
    var rhoISO = moistAirDensityKgM3(15, 101.325, 0.60);
    var igv = this.igvFrac;
    // 定格回転では体積流量は IGV 開度で決まり、質量流量は密度に比例する
    return d.airFlowRatedKgS * (rho / rhoISO) * (0.35 + 0.65 * igv) / 1.0 * (loadFracHint === undefined ? 1 : 1);
  };
  GTCCSim.prototype._pressureRatioNow = function () {
    var d = DEF;
    // 圧縮機マップの簡略: 定格回転で圧力比は補正流量の 1.5 乗に概ね比例する
    var rho = moistAirDensityKgM3(this.ambTempC, this._pIn(), this.ambRH); // 吸気フィルタの差圧を引いた圧縮機入口の圧力
    var rhoISO = moistAirDensityKgM3(15, 101.325, 0.60);
    var volFrac = (0.35 + 0.65 * this.igvFrac) * this.speedFrac;
    var pr = 1 + (d.pressureRatioRated - 1) * Math.pow(clamp(volFrac, 0, 1.1), 1.5) * clamp(this.speedFrac * this.speedFrac, 0, 1);
    // 吸気温度が高いと補正回転数が下がり圧力比が落ちる (補正回転数 N/sqrt(T) の効果)
    pr = 1 + (pr - 1) * Math.pow(288.15 / (this.ambTempC + 273.15), 0.5);
    return Math.max(pr, 1.01);
  };
  // 低い負荷・低い回転数での成績: 燃料が少ない (タービン入口が冷たい) か回転数が低いと、圧縮機もタービンも設計点から離れて
  // 効率が落ち、タービンが飲み込める量に合わせて圧力比も下がる (300 MW 以上では 0。無負荷の排ガスが 350 ℃ 前後になるよう合わせた推定)
  GTCCSim.prototype._offDesign = function (air, fuel) {
    var x = fuel / Math.max(air, 1) / 0.02656;   // 定格を 1 とした燃料と空気の比
    return Math.max(clamp((0.65 - x) / 0.35, 0, 1), clamp((1 - this.speedFrac) / 0.15, 0, 1));
  };
  GTCCSim.prototype._cyc = function (air, fuel, pr) {
    var g = this._offDesign(air, fuel);
    return solveGTCycle({ ambTempC: this._tIn(), ambPressureKPa: this._pIn(), airFlowKgS: Math.max(air, 0.001), fuelFlowKgS: Math.max(fuel, 0),
      pressureRatio: 1 + (pr - 1) * (1 - 0.28 * g), etaCompressor: DEF.etaCompressor - 0.18 * g, etaTurbine: DEF.etaTurbine - 0.15 * g });
  };
  // 無負荷の定格回転を保つ燃料: 軸の正味の動力が、風損・発電機の空回しの損失 (約 5 MW) と釣り合う量
  GTCCSim.prototype._fsnlFuel = function () {
    var air = this._airFlowTarget(), key = Math.round(air) + '/' + Math.round(this._tIn());
    if (this._fsKey === key) return this._fsFuel;
    var lo = 1, hi = 14, pr = this._pressureRatioNow();
    for (var i = 0; i < 24; i++) { var m = (lo + hi) / 2; if (this._cyc(air, m, pr).turbineMW - this._cyc(air, m, pr).compressorMW > 5) hi = m; else lo = m; }
    this._fsKey = key; this._fsFuel = hi; return hi;
  };
  GTCCSim.prototype._initLoaded = function (L) {
    var d = DEF;
    this.igvFrac = 1;
    // 合計出力が目標に、排ガスが IGV の設定温度に落ち着く所を反復で求める
    var targetTotal = d.ccRatedMW * L, fuel = 26 * L, cyc, hr, pr;
    for (var iter = 0; iter < 260; iter++) {
      this.airFlowKgS = this._airFlowTarget(); pr = this._pressureRatioNow();
      cyc = this._cyc(this.airFlowKgS, fuel, pr);
      hr = solveHRSG({ mGas: cyc.mGas, exhaustTempC: cyc.exhaustTempC, loadFrac: L, condKPa: d.condenserPressureRatedKPa });
      fuel = clamp(fuel + (targetTotal - cyc.gtMW - hr.stMW) * 0.01, 0, 60);
      this.igvFrac = clamp(this.igvFrac + (cyc.exhaustTempC - EXH_SET_C) * 0.0006, IGV_MIN, 1);
    }
    this.fuelFlowKgS = fuel; this.fuelCmdKgS = fuel;
    this.cycle = this._cyc(this.airFlowKgS, fuel, pr);
    this.exhaustTempStateC = this.cycle.exhaustTempC;
    this.hrsg = solveHRSG({ mGas: this.cycle.mGas, exhaustTempC: this.cycle.exhaustTempC, loadFrac: L });
    this.hpFlow = this.hrsg.hpFlow; this.ipFlow = this.hrsg.ipFlow; this.lpFlow = this.hrsg.lpFlow;
    this.stPowerMW = this.hrsg.stMW;
  };

  // ---- 操作API ----
  GTCCSim.prototype._event = function (type, msg) { this.events.push({ t: this.t, type: type, msg: msg }); if (this.events.length > 500) this.events.shift(); };
  GTCCSim.prototype._alarm = function (id, active, msg) {
    var has = this.alarms.some(function (a) { return a.id === id; });
    if (active && !has) { this.alarms.push({ id: id, msg: msg, since: this.t }); this._event('ALARM', msg); }
    if (!active && has) this.alarms = this.alarms.filter(function (a) { return a.id !== id; });
  };
  GTCCSim.prototype.setAmbient = function (tempC, pressureKPa, rhFrac) {
    if (tempC !== undefined) this.ambTempC = clamp(tempC, -20, 50);
    if (pressureKPa !== undefined) this.ambPressureKPa = clamp(pressureKPa, 70, 110);
    if (rhFrac !== undefined) this.ambRH = clamp(rhFrac, 0, 1);
  };
  GTCCSim.prototype.setLoadDemandMW = function (mw) { this.loadDemandMW = clamp(mw, 0, DEF.ccRatedMW * 1.05); this.govAuto = true; };
  GTCCSim.prototype.setLoadFrac = function (f) { this.setLoadDemandMW(DEF.ccRatedMW * clamp(f, 0, 1.05)); };
  GTCCSim.prototype.setFuelFlow = function (kgS) { this.fuelCmdKgS = clamp(kgS, 0, 60); this.govAuto = false; };
  GTCCSim.prototype.setGovernorAuto = function (on) { this.govAuto = !!on; };
  GTCCSim.prototype.setIGV = function (f) { this.igvSet = clamp(f, IGV_MIN, 1); this.igvManual = true; };   // 翼は油圧で動く (1 秒に 3 %)。押しても飛ばない
  GTCCSim.prototype.igvStep = function (d) { this.setIGV((this.igvManual && this.igvSet != null ? this.igvSet : this.igvFrac) + d); };
  GTCCSim.prototype.setCoolingWater = function (frac, tempC) {
    if (frac !== undefined) this.cwFlowFrac = clamp(frac, 0, 1.2);
    if (tempC !== undefined) this.cwTempC = clamp(tempC, 0, 40);
  };
  GTCCSim.prototype._tIn = function () {   // 吸気冷却が入ると入口温度が下がる (湿球温度差の約 45%)
    return this.ambTempC - clamp((this.ambTempC - 8) * 0.45, 0, 9) * (this.coolF == null ? +!!this.coolIn : this.coolF);
  };
  GTCCSim.prototype.startFan = function () {
    if (!this.oilPumpOn[0] && !this.oilPumpOn[1]) { this._event('IL_FAIL', '起動不可: 潤滑油ポンプ全停 (油圧なし)'); return false; }
    this.fanRunning = true; this._event('FAN', '補機起動: 吸気系ファン/スタータ準備'); return true;
  };
  /* 主操作盤の機器操作 (2026-12-09 監査で未実装だったボタンを実働化) */
  GTCCSim.prototype.setCoolIn = function (on) { on = !!on; if (this.coolIn === on) return false; this.coolIn = on; this._event(on ? 'COOL_IN' : 'COOL_OUT', '吸気冷却 ' + (on ? 'IN' : 'OUT')); return true; };
  GTCCSim.prototype.startOilPump = function (i) { if (this.oilPumpOn[i]) return false; this.oilPumpOn[i] = true; this._event('OIL_PUMP', '潤滑油ポンプ ' + 'AB'[i] + ' 起動'); return true; };
  GTCCSim.prototype.stopOilPump = function (i) { if (!this.oilPumpOn[i]) return false; this.oilPumpOn[i] = false; this._event('OIL_PUMP', '潤滑油ポンプ ' + 'AB'[i] + ' 停止'); return true; };
  GTCCSim.prototype.setFuelValve = function (open) { open = !!open; if (this.fuelValveOpen === open) return false; this.fuelValveOpen = open; this._event(open ? 'FUEL_VLV_OPEN' : 'FUEL_VLV_CLOSE', '燃料弁 (主操作盤) ' + (open ? '開' : '閉')); return true; };
  GTCCSim.prototype.setFwAuto = function (on) { on = !!on; if (this.fwAuto === on) return false; this.fwAuto = on; this._event(on ? 'FW_AUTO' : 'FW_MAN', 'HRSG給水制御 ' + (on ? 'AUTO' : 'MAN (弁開度保持)')); return true; };
  GTCCSim.prototype.bypStep = function (dir) { var v = clamp(this.stBypFrac + 0.25 * (dir > 0 ? 1 : -1), 0, 1); if (v === this.stBypFrac) return false; this.stBypFrac = v; this._event('ST_BYPASS', '蒸気バイパス弁 ' + Math.round(v * 100) + '%'); return true; };
  GTCCSim.prototype.setVacIn = function (on) { on = !!on; if (this.vacIn === on) return false; this.vacIn = on; this._event(on ? 'VAC_IN' : 'VAC_OUT', '真空エゼクタ ' + (on ? 'IN' : 'OUT')); return true; };
  GTCCSim.prototype.commandPurge = function () {
    if (this.seq !== 'stopped' && this.seq !== 'tripped' && this.seq !== 'crank') { this._event('IL_FAIL', 'パージ不可: 状態 ' + this.seq); return false; }
    if (!this.fanRunning) { this._event('IL_FAIL', 'パージ不可: スタータ/ファン未起動'); return false; }
    if (!this.oilPumpOn[0] && !this.oilPumpOn[1]) { this._event('IL_FAIL', 'パージ不可: 潤滑油ポンプ全停 (油圧なし)'); return false; }
    this.seq = 'purge'; this.purging = true; this.purgeTimer = 0; this.purgeDone = false;
    this._event('PURGE', '炉内パージ開始 (クランク回転で吸気量を確保)');
    return true;
  };
  GTCCSim.prototype.commandIgnite = function () {
    if (!this.fuelValveOpen) { this._event('IL_FAIL', '点火不可: 燃料弁 (主操作盤) 閉'); return false; }
    if (this.pvF('fgIso') < 0.95) { this._event('IL_FAIL', '点火不可: 燃料ガス元弁が全開でない'); return false; }
    if (this.pvPos('fgVent') > 0.05) { this._event('IL_FAIL', '点火不可: 燃料ベント弁が開いている (DBB 閉止要)'); return false; }
    if (!this.purgeDone && !this.purgeByp) { this._event('IL_FAIL', '点火不可: パージ未完了'); return false; }
    if (this.speedFrac < 0.12 || this.speedFrac > 0.35) { this._event('IL_FAIL', '点火不可: 回転数 ' + (this.speedFrac * 100).toFixed(0) + '% が点火帯 (12〜35%) 外'); return false; }
    if (this.ignT != null) return true;   // もう点火の途中
    this.ignT = 0; this.gtTripped = false; this.shuttingDown = false;
    this._event('IGN_START', '点火器 入・点火の燃料 投入');
    return true;
  };
  // 点火: 点火器で火花を飛ばし、少量の燃料を入れる。炎が見えるまで約 3 秒。10 秒で火炎を検出しなければ燃料を止めてトリップし、
  // 燃えなかった燃料が GT と HRSG に残るので、パージからやり直す (秒数と点火の燃料 2 kg/s は推定。やり直しは NFPA 85 の考え方)
  GTCCSim.prototype._stepIgnite = function (h) {
    if (this.ignT == null) return;
    if (this.seq !== 'crank' || !this.fuelValveOpen) { this.ignT = null; this.purgeDone = false; return; }
    this.ignT += h;
    var gas = this._fgCap() >= 1.2, bad = this._fsum && this._fsum('ign.fail') > (this.ignFails || 0);
    if (gas && !bad && this.ignT >= 3) { this.ignT = null; this.ignited = true; this.seq = 'accel'; this._event('IGNITE', '火炎検出 (昇速開始)'); }
    else if (this.ignT >= 10) { this.ignT = null; this.ignFails = (this.ignFails || 0) + 1; this._event('IGN_FAIL', '点火失敗: 10 秒で火炎を検出しない'); this.tripGT(); }
  };
  // 燃料ガスの供給で流せる燃料の上限 [kg/s] (元弁の開度・DBB ベント弁のブリード・供給圧の低下の故障)
  GTCCSim.prototype._fgCap = function () { return 40 * this.pvF('fgIso') * Math.max(0, 1 - 0.8 * this.pvF('fgVent')) * Math.max(0, 1 - (this._fsum ? this._fsum('fuel.press') : 0)); };
  GTCCSim.prototype.commandSynchronize = function () {
    if (this.seq !== 'fsnl') { this._event('IL_FAIL', '並列不可: 無負荷定格回転に未到達 (状態 ' + this.seq + ')'); return false; }
    if (this.speedFrac < 0.99 || this.speedFrac > 1.01) { this._event('IL_FAIL', '並列不可: 回転数が定格±1%外'); return false; }
    this.synchronized = true; this.seq = 'loaded'; this.govAuto = true; this.shuttingDown = false;
    if (this.loadDemandMW < DEF.ccRatedMW * DEF.turndownFrac * 0.4) this.loadDemandMW = DEF.ccRatedMW * 0.25;
    this._event('SYNC', '発電機並列');
    return true;
  };
  // 発電機の遮断器を開く(解列)。負荷を持ったまま開くと負荷遮断: GT は無負荷定格回転 (FSNL) の燃料へ戻し、
  // 同じ軸の ST は蒸気を止める (ST トリップ。蒸気はバイパスへ)。もう一度並列するには FSNL で遮断器を入れる
  GTCCSim.prototype.openBreaker = function () {
    if (!this.synchronized) return false;
    this.synchronized = false; this.shuttingDown = false;
    if (this.seq === 'loaded') {
      // 負荷遮断: 調速機が燃料調節弁を一気に無負荷まで絞る (0.3 秒)。それでも軸は一時的に行き過ぎて回る (定格 840 MW から約 +7%)
      var mwNow = this.cycle ? this.cycle.gtMW + this.stPowerMW : 0;
      this.ovs = { t: 0, peak: 0.07 * clamp(mwNow / DEF.ccRatedMW, 0, 1.1) };
      this.seq = 'fsnl'; this.fuelCmdKgS = this._fsnlFuel(); this.fuelFast = 1;
    }
    this._event('BRK_OPEN', '発電機解列 (遮断器 開)');
    this.tripST();
    return true;
  };
  GTCCSim.prototype.tripGT = function () {
    if (!this.gtTripped) { this.gtTripped = true; this.ignited = false; this.purgeDone = false; this.ignT = null; this.synchronized = false; this.purging = false; this.shuttingDown = false; this.seq = 'tripped'; this.fuelCmdKgS = 0; this.fuelFlowKgS = 0; this._event('GT_TRIP', 'ガスタービントリップ: 燃料遮断'); this.tripST(); }   // 一軸形: 発電機が解列し軸が減速するので ST もトリップ
  };
  GTCCSim.prototype.tripTurbine = function () { this.tripGT(); }; // 互換名
  GTCCSim.prototype.resetGT = function () {
    if (!this.gtTripped) return false;
    this.gtTripped = false; this.purgeDone = false; this.seq = 'stopped';
    this._event('GT_RESET', 'GTトリップ リセット');
    return true;
  };
  GTCCSim.prototype.tripST = function () { if (!this.stTripped) { this.stTripped = true; this._event('ST_TRIP', '蒸気タービントリップ'); } };
  GTCCSim.prototype.resetST = function () {
    if (this._fhas && this._fhas('st.trip')) return false;
    if (!this.stTripped) return false;
    this.stTripped = false;
    this._event('ST_RESET', '蒸気タービントリップ リセット');
    return true;
  };
  GTCCSim.prototype.setIGVAuto = function () { this.igvManual = false; };
  GTCCSim.prototype.shutdown = function () {
    this.loadDemandMW = 0; this.govAuto = true;
    if (this.seq !== 'loaded') {
      this.ignited = false; this.synchronized = false; this.purging = false; this.shuttingDown = false; this.purgeDone = false; this.ignT = null;
      this.fuelCmdKgS = 0; this.seq = 'stopped';
      this._event('SHUTDOWN_COMPLETE', '通常停止: 燃料遮断');
      return;
    }
    this._event('SHUTDOWN', '通常停止: 解列後に燃料遮断する');
    // 解列・燃料遮断は _substep 側で負荷が下がってから行う。即時の状態遷移はしない。
    this.shuttingDown = true;
  };

  // ---- 蒸気タービンの軸 (SSS クラッチの先) ----
  // 並列し、HP 蒸気が 4 MPa を超えて過熱していれば、保持回転数まで昇速する。3,000 rpm でクラッチがつながり、蒸気加減弁が開く。
  // 開く速さは、蒸気と車室の温度の差で決まる (差が大きいと軸に無理がかかる): 50 ℃ 以下 10 %/分、250 ℃ 以上 2 %/分 (推定)
  GTCCSim.prototype.stAdmitF = function () {   // HRSG の蒸気のうち ST に入る割合
    return this.admV != null ? this.admV : this._admTgt();
  };
  GTCCSim.prototype._admTgt = function () {
    return !this.stTripped && this.stOilOk !== false && this.synchronized && this.stCoupled ? this.stAdm * (1 - 0.6 * (this.stBypPos == null ? this.stBypFrac : this.stBypPos)) : 0;
  };
  GTCCSim.prototype._stStep = function (h) {
    var d = DEF, rated = d.ratedSpeedRpm, tSt = this.tHpC != null ? this.tHpC : 25;
    var ok = !this.stTripped && this.stOilOk !== false && this.synchronized;
    if (!ok) { this.stRolling = false; this.stCoupled = false; this.stAdm = 0; }
    else if (!this.stRolling && !this.stCoupled && this.hpPMPa > 4 && tSt > saturationTempC(this.hpPMPa) + 20 && this.hpFlow > 5) {
      this.stRolling = true; this._event('ST_ROLL', '蒸気タービン 昇速開始');
    }
    if (this.stCoupled && this.sssBlock) { this.stCoupled = false; this.stRolling = true; this.stAdm = 0; }
    if (this.stCoupled) this.stRpm = this.speedFrac * rated;
    else if (this.stRolling) {
      var r = this.stRateRpmMin / 60 * h, hold = Math.min(this.stHoldRpm, rated);
      this.stRpm = this.stRpm < hold ? Math.min(hold, this.stRpm + r) : Math.max(hold, this.stRpm - r);
      if (this.stRpm >= rated - 10 && !this.sssBlock) { this.stCoupled = true; this.stRolling = false; this.stAdm = 0.05; this._event('SSS_IN', 'SSS クラッチ 結合'); }
    } else if (!this.stExtCoast) this.stRpm = Math.max(0, this.stRpm - (this.stRpm > 200 ? 18 : (this.stRpm > 30 ? 6 : 0.07)) * h);
    var dTm = Math.max(0, 0.9 * tSt - this.stMetalC);
    if (this.stCoupled) this.stAdm = Math.min(1, this.stAdm + lerp(0.10, 0.02, clamp((dTm - 50) / 200, 0, 1)) / 60 * h);
    // 車室の温度: 昇速中は絞った蒸気 (約 350 ℃) で、つながった後は流れる量に応じて速く温まる。止まると 10 時間ほどで冷える
    if (this.stCoupled) this.stMetalC += (0.9 * tSt - this.stMetalC) * (1 - Math.exp(-h / lerp(1000, 400, this.stAdm)));
    else if (this.stRolling && this.stRpm > 300) { var tw = Math.min(350, tSt); if (tw > this.stMetalC) this.stMetalC += (tw - this.stMetalC) * (1 - Math.exp(-h / 1000)); }
    else this.stMetalC += (35 - this.stMetalC) * (1 - Math.exp(-h / 36000));
  };

  // ---- 1サブステップ ----
  GTCCSim.prototype._substep = function (h) {
    var d = DEF;
    this.t += h;
    this._pvStep(h);
    // 押した機器の動き (冷却水の弁 10 秒、蒸気バイパス弁は全閉⇔全開 10 秒)
    if (this.coolF == null) this.coolF = +!!this.coolIn;
    this.coolF += clamp(+!!this.coolIn - this.coolF, -h / 10, h / 10);
    if (this.stBypPos == null) this.stBypPos = this.stBypFrac;
    this.stBypPos += clamp(this.stBypFrac - this.stBypPos, -h / 10, h / 10);
    // ===== シーケンスと回転数 =====
    // 回転エネルギーの収支: d(KE)/dt = 加速に回る正味軸動力 (スタータ+GT軸出力-負荷)
    // KE = KE_rated * speedFrac^2。スタータは 60% 回転まで補助する (実機の起動装置)。
    var starterMW = 0;
    if (this.seq === 'purge') {
      starterMW = 6; // クランク回転を維持・加速するスタータ動力 (MW級モータ)
      var ke = d.rotorKE_GJ * 1000 * this.speedFrac * this.speedFrac; // MJ
      var pNet = starterMW - 1.2 * this.speedFrac * this.speedFrac; // 風損・摩擦 (回転の2乗)
      ke += pNet * h; ke = Math.max(ke, 0);
      this.speedFrac = Math.sqrt(ke / (d.rotorKE_GJ * 1000));
      if (this.speedFrac > 0.22) this.speedFrac = 0.22; // クランク回転で保持
      // パージ判定: 吸気量が定格の15%以上で継続 (実機の数分を加速判定, SPEC §4)
      var airNow = this._airFlowTarget() * this.speedFrac / 0.22 * 0.22; // クランク時の体積流量比は回転比
      var volFrac = this.speedFrac; // 体積流量は回転数に比例
      if (volFrac > 0.15) this.purgeTimer += h;
      if (this.purgeTimer > 60) { this.purging = false; this.purgeDone = true; this.seq = 'crank'; this._event('PURGE_DONE', 'パージ完了 (点火待機クランク保持)'); }
    } else if (this.seq === 'crank') {
      this._stepIgnite(h);
      // パージ完了後は点火操作までスタータでクランク回転 (22% = 660rpm) を保持する
      starterMW = 6;
      var keC = d.rotorKE_GJ * 1000 * this.speedFrac * this.speedFrac;
      var pNetC = starterMW - 1.2 * this.speedFrac * this.speedFrac;
      keC = Math.max(keC + pNetC * h, 0);
      this.speedFrac = Math.min(Math.sqrt(keC / (d.rotorKE_GJ * 1000)), 0.22);
    } else if (this.seq === 'accel') {
      // 燃料スケジュール: タービン入口の温度を回転とともに 650 → 800 ℃ へ上げる (排ガスは点火の直後が約 580 ℃ で一番高い)
      var sA = this.speedFrac, airA = Math.max(this.airFlowKgS, 1), titA = lerp(650, 800, clamp((sA - 0.22) / 0.6, 0, 1));
      this.fuelCmdKgS = fuelForTIT(airA, this.cycle ? this.cycle.T2K : 300, titA + 273.15);
      starterMW = sA < 0.6 ? 10 : 0;   // 静止形起動装置 (約 10 MW) が 1,800 rpm まで助ける
      var keA = d.rotorKE_GJ * 1000 * sA * sA;
      var shaft = this.cycle ? this.cycle.netShaftMW : 0;
      var pAcc = starterMW + shaft - 1.2 * sA * sA - 2.0;
      keA += clamp(pAcc, -5, 30) * h; keA = Math.max(keA, d.rotorKE_GJ * 1000 * 0.04);
      this.speedFrac = clamp(Math.sqrt(keA / (d.rotorKE_GJ * 1000)), 0.1, 1.0);
      if (this.speedFrac >= 0.995) { this.seq = 'fsnl'; this.speedFrac = 1.0; this.fuelCmdKgS = this._fsnlFuel(); this._event('FSNL', '無負荷定格回転 (FSNL) 到達'); }
    } else if (this.seq === 'fsnl') {
      this.speedFrac = 1.0;
      if (this.ovs) { this.ovs.t += h; var ot = this.ovs.t / 1.5; this.speedFrac = 1 + this.ovs.peak * ot * Math.exp(1 - ot); if (this.ovs.t > 30) this.ovs = null; }   // 負荷遮断の行き過ぎ (約 1.5 秒で最大、調速機で戻る)
      this.fuelCmdKgS = this._fsnlFuel();   // 調速機が無負荷の燃料に保つ
    } else if (this.seq === 'tripped' || this.seq === 'stopped') {
      if (!this.ignited) {
        // コーストダウン: 風損で減速
        var keT = d.rotorKE_GJ * 1000 * this.speedFrac * this.speedFrac;
        keT -= (1.2 * this.speedFrac * this.speedFrac + 0.3) * h * 8;
        this.speedFrac = Math.sqrt(Math.max(keT, 0) / (d.rotorKE_GJ * 1000));
        if (this.speedFrac < 0.01) { this.speedFrac = 0; if (this.seq === 'tripped') this.seq = 'stopped'; }
      }
    }
    if (this.shuttingDown && this.seq === 'loaded') {
      if (this.loadDemandMW <= 1) { /* 下で負荷が下がり切ったら遮断 */ }
    }
    // ===== 空気流量 (IGV+回転+密度) =====
    if (!this.igvManual && this.synchronized) {
      var tEx = this.cycle ? this._fInd('exhaustTemp', this.cycle.exhaustTempC) : EXH_SET_C;
      this.igvFrac = clamp(this.igvFrac + clamp((tEx - EXH_SET_C) * 0.0004, -0.01, 0.02) * h, IGV_MIN, 1);
    } else if (!this.igvManual) this.igvFrac += (IGV_MIN - this.igvFrac) * (1 - Math.exp(-h / 8));
    else if (this.igvSet != null) this.igvFrac += clamp(this.igvSet - this.igvFrac, -0.03 * h, 0.03 * h);
    // 故障: IGV の固着 (その開度のまま)
    var igvS = this._fv('igv.stuck'); if (igvS != null) this.igvFrac = igvS;
    var airTarget = 0;
    if (this.seq === 'purge' || this.seq === 'crank' || this.seq === 'accel' || this.seq === 'fsnl' || this.seq === 'loaded') {
      airTarget = this._airFlowTarget() * clamp(this.speedFrac / Math.max(this.speedFrac, 1), 0, 1);
      // 体積流量は回転数に比例: 定格回転で _airFlowTarget、クランクでは回転比
      airTarget = this._airFlowTarget() * (this.seq === 'loaded' || this.seq === 'fsnl' ? 1 : clamp(this.speedFrac, 0, 1) / 1) * (this.speedFrac >= 0.99 ? 1 : clamp(this.speedFrac * 4, 0, 1));
      if (this.seq === 'loaded' || this.seq === 'fsnl') airTarget = this._airFlowTarget();
    }
    // トリップ・停止の後も、圧縮機は回っている間は回転数に比例して空気を流す (IGV は最小へ閉じる)
    if (this.seq === 'stopped' || this.seq === 'tripped') {
      airTarget = this._airFlowTarget() * clamp(this.speedFrac, 0, 1);
    }
    this.airFlowKgS += (airTarget - this.airFlowKgS) * (1 - Math.exp(-h / 4));
    // ===== 燃料制御 (負荷運転時) =====
    if (this.seq === 'loaded' && this.govAuto) {
      // 協調: GT が (全体目標 - 現在の ST 出力) を担う。ST は遅れて追随する。
      // 通常停止 (shuttingDown) 中は解列・消火に向けて下限 0 MW まで降下を許す
      var gtMin = this.shuttingDown ? 0 : d.gtRatedMW * 0.15;
      // 実際に追う負荷: 運転員の負荷設定と、ランバックの上限 (rbCapMW) の低い方
      var dem = this.rbCapMW == null ? this.loadDemandMW : Math.min(this.loadDemandMW, this.rbCapMW);
      var gtTarget = clamp(dem - this.stPowerMW, gtMin, d.gtRatedMW * 1.02);
      var gtErr = gtTarget - (this.cycle ? this.cycle.gtMW : 0);
      var dFuel = clamp(gtErr * 0.004, -0.05, 0.05) * h * 10;
      // ランプレート制限 (66 MW/min 相当の燃料変化率)
      var maxDFuel = (d.rampMWPerMin / 60) / (d.gtRatedMW / 27) * h; // 概算: 定格燃料27kg/s ↔ 574MW
      this.fuelCmdKgS = clamp(this.fuelCmdKgS + clamp(dFuel, -maxDFuel * 3, maxDFuel * 3), 0, 40);
      // ランバック: 温度制限で負荷設定に 42 MW (定格の 5 %) 以上届かない状態が 90 秒続くと、制限が外れるまで追う負荷を 1 分に 60 MW で下げる。
      // 運転員の負荷設定は書き換えない。制限が外れたら 1 分に 20 MW で負荷設定まで戻す (戻す速さは推定)。
      // envOver: 排ガス NOx 保護 (gtcc-bop)。定格の 50 % まで下げる
      this.limitS = (this.titLimitActive || this.exhaustLimitActive) && dem - this.cycle.gtMW - this.stPowerMW > 42 ? this.limitS + h : Math.max(0, this.limitS - 2 * h);
      if (!this.runback && this.limitS > 90 && !this.shuttingDown) { this.runback = true; this.rbCapMW = Math.min(dem, this.cycle.gtMW + this.stPowerMW); this._event('RUNBACK', 'ランバック: 温度制限が続くため負荷を下げる'); }
      if (this.runback) {
        if (this.shuttingDown || (!this.titLimitActive && !this.exhaustLimitActive && this.cycle.titC < d.titLimitC - 8 && this.cycle.exhaustTempC < d.exhaustTempLimitC - 35)) { this.runback = false; this.limitS = 0; }
        else this.rbCapMW = Math.max(this.rbCapMW - h, d.gtRatedMW * 0.15);
      } else if (this.envOver && !this.shuttingDown) {
        if (this.rbCapMW == null) this.rbCapMW = Math.min(dem, this.cycle.gtMW + this.stPowerMW);
        if (this.rbCapMW > d.ccRatedMW * 0.5) this.rbCapMW = Math.max(this.rbCapMW - h / 6, d.ccRatedMW * 0.5);
      } else if (this.rbCapMW != null) {
        if (!this.titLimitActive && !this.exhaustLimitActive) this.rbCapMW += h / 3;
        if (this.rbCapMW >= this.loadDemandMW) this.rbCapMW = null;
      }
      if (this.shuttingDown && this.loadDemandMW <= 0 && (this.cycle.gtMW < 30 || (this.cycle.gtMW + this.stPowerMW) < 60)) {
        this.ignited = false; this.synchronized = false; this.seq = 'stopped'; this.purgeDone = false;
        this.fuelCmdKgS = 0; this.shuttingDown = false;
        this._event('SHUTDOWN_COMPLETE', '通常停止完了: 解列・燃料遮断');
      }
    }
    if (this.seq !== 'loaded' || !this.govAuto) { this.runback = false; this.limitS = 0; this.rbCapMW = null; }
    if (this.gtTripped || this.seq === 'stopped' || this.seq === 'purge' || this.seq === 'crank') this.fuelCmdKgS = 0;
    // TIT/排ガス制限: サイクルを仮計算し、上限超過なら燃料を比例で絞る
    var pr = this._pressureRatioNow();
    var fuelTrial = this.fuelFlowKgS + clamp(this.fuelCmdKgS - this.fuelFlowKgS, this.fuelFast > 0 ? -80 * h : -h / 1.5, h / 1.5);   // 負荷遮断の時は、調速機が 0.3 秒で絞る
    if (this.fuelFast > 0) this.fuelFast -= h;
    var shut = Math.max(0, this.fuelFlowKgS - 50 * h);   // 燃料遮断弁は約 0.5 秒で閉じる
    // 燃料ガス元弁: 絞るとガスの供給圧が下がり、流せる燃料に上限がつく (定格 約 27 kg/s の 1.5 倍まで)。
    // 燃焼が保てない量 (1.2 kg/s) まで下がると失火 → 火炎検出でトリップ
    if (this.gtTripped || this.seq === 'stopped') fuelTrial = shut;
    var fgCap = this._fgCap();
    fuelTrial = Math.min(fuelTrial, fgCap);
    if (!this.fuelValveOpen) { // 主操作盤の燃料弁 閉: 燃料は流れない (点火中なら燃料遮断でトリップ)
      if (this.ignited) this.tripGT();
      fuelTrial = shut;
    }
    if (this.ignited && (this.seq === 'accel' || this.seq === 'fsnl' || this.seq === 'loaded') && fgCap < 1.2) {
      this._event('FLAME_OUT', '燃料ガス圧力低: 失火 (火炎喪失)'); this.tripGT(); fuelTrial = shut;
    }
    var trial = this._cyc(this.airFlowKgS, fuelTrial, pr);
    this.titLimitActive = false; this.exhaustLimitActive = false;
    // 温度制御は排気温度の熱電対の指示で動く (TIT は排気温度と圧力比からの計算値)。熱電対が低く読むと燃やしすぎる
    var exhErr = this._fInd('exhaustTemp', trial.exhaustTempC) - trial.exhaustTempC;
    var titMeas = trial.titC + 1.6 * exhErr;
    if (this.ignited && titMeas > d.titLimitC && fuelTrial > 0.1) {
      // TIT を上限に保つ燃料へ補正 (燃焼器収支は燃料に単調)
      var fLim = fuelForTIT(Math.max(this.airFlowKgS, 0.001), trial.T2K, d.titLimitC - 1.6 * exhErr + 273.15);
      fuelTrial = Math.min(fuelTrial, fLim);
      this.titLimitActive = true;
    }
    if (this.ignited && trial.exhaustTempC + exhErr > d.exhaustTempLimitC && fuelTrial > 0.1) {
      fuelTrial *= 1 - 0.002 * Math.min(trial.exhaustTempC + exhErr - d.exhaustTempLimitC, 10); this.exhaustLimitActive = true;
    } else if (this.ignited && trial.exhaustTempC + exhErr > d.exhaustTempLimitC - 4) this.exhaustLimitActive = true;
    if (this.titLimitActive || this.exhaustLimitActive) this.fuelCmdKgS = Math.min(this.fuelCmdKgS, Math.max(fuelTrial, 0) + 0.3);   // 制限の間は指令をため込まない
    this.fuelFlowKgS = Math.max(fuelTrial, 0);
    this.cycle = this._cyc(this.airFlowKgS, this.fuelFlowKgS, pr);
    if (!this.synchronized) { /* 未並列時は発電しない (軸動力は昇速に回る) */ }
    // 温度計の遅れ: 保護管の中の熱電対は、ガスの温度に約 4 秒遅れて動く (盤の TIT は、排気温度の指示と圧力比からの計算値)
    var kT = 1 - Math.exp(-h / 4);
    if (this.exhIndC == null) { this.exhIndC = this.cycle.exhaustTempC; this.titIndC = this.cycle.titC; }
    this.exhIndC += (this.cycle.exhaustTempC - this.exhIndC) * kT; this.titIndC += (this.cycle.titC - this.titIndC) * kT;
    // ===== 排ガス温度の遅れ (ダクト金属) と HRSG =====
    this.exhaustTempStateC += (this.cycle.exhaustTempC - this.exhaustTempStateC) * (1 - Math.exp(-h / d.tauExhaustMetal));
    var loadFracNow = clamp(((this.synchronized ? this.cycle.gtMW : 0) + this.stPowerMW) / d.ccRatedMW, 0, 1.1);
    // HRSG の準定常解は排ガス状態の変化 (時定数20秒) に対してゆっくり変わるため
    // 2秒ごとに解き直す (積分精度への影響は一次遅れの時定数 128〜228秒 に対して無視できる)
    this._hrsgAge = (this._hrsgAge || 0) + h;
    var hrTarget = this._hrsgTarget;
    if (!hrTarget || this._hrsgAge >= 2.0) {
      hrTarget = solveHRSG({ mGas: this.cycle.mGas, exhaustTempC: this.exhaustTempStateC, loadFrac: loadFracNow, condKPa: this.condPressureKPa, pDrumMPa: this.hpPMPa });
      this._hrsgTarget = hrTarget; this._hrsgAge = 0;
    }
    this.hrsg = hrTarget;
    // 蒸気流量は熱容量から算定した時定数で遅れる
    // 給水が来ないと、ドラムと蒸発管に残った水 (ドラムの水位計の下端より下に約 15 t。推定) を使い切った所で蒸気が出なくなる
    var fwCapHP = this.hrsgFeedCapKgS == null ? Infinity : this.hrsgFeedCapKgS * 0.72;   // HP の分 (HP 129 / IP 29 / LP 24 kg/s)。gtcc-bop が給水ポンプ・復水から計算
    var dryKg = -(450 * 14 + 15000), wet = clamp((this.hpInvKg - dryKg) / 1500, 0, 1);
    // ドラムと蒸発管の水・鉄は約 700 MJ/K の熱をためる (推定)。温まる途中は排ガスの熱がそちらへ取られ、蒸気が少ない
    var C_DRUM = 700, tsD = this.tDrumC == null ? saturationTempC(Math.max(this.hpPMPa || 0.101, 0.101)) : this.tDrumC, steaming = this.ignited && hrTarget.hpFlow > 1;
    var qGas = steaming ? this.cycle.mGas * 1.13 * Math.max(this.exhaustTempStateC - tsD - 10, 0) / 1000 : 0;   // MW
    var heatF = clamp(1 - (this._qDrum || 0) / Math.max(qGas, 1), 0, 1);
    var tauF = steaming ? 1 : 0.2;   // 排ガスの熱が沸かすのに足りなくなると、圧力を保つためにバイパス弁が閉じるので早く止まる
    var hpTgt = heatF * hrTarget.hpFlow * wet + Math.min(this.fwValveFrac * 160, fwCapHP, hrTarget.hpFlow) * (1 - wet);
    this.hpFlow += (hpTgt - this.hpFlow) * (1 - Math.exp(-h / (wet < 1 ? 20 : d.tauHRSG_HP * tauF)));
    // HRSG HP ドラム水位 (在庫＋ライザボイド＋三要素制御のモデル)
    var hpRatedKgS = 128; // HP 蒸気の定格流量 [kg/s]
    // 在庫収支: 給水流量 fwKgS [kg/s] = 弁開度 × 160 (弁全開時の容量)。連続ブローダウンは HP 流量の 1%
    var fwKgS = this.fwStop ? 0 : Math.min(this.fwValveFrac * 160, fwCapHP);   // fwStop: 水位 高高で給水止め弁が閉じる (gtcc-bop)
    this.hpInvKg = Math.max(dryKg, this.hpInvKg + (fwKgS - this.hpFlow - 0.01 * this.hpFlow - (this.blowOpen ? 8 : 0)) * h);
    this.hrsgDry = this.hpInvKg <= dryKg + 750 && this.ignited;   // dInv/dt = 給水 − 蒸気 − ブローダウン
    // 水位が +100 mm を超えると緊急ブロー弁 (8 kg/s) が自動で開き、+20 mm で閉じる。止めた後や起動の膨張で上がった分を抜く
    if (this.hpLevelMm > 100) this.blowOpen = true; else if (this.hpLevelMm < 20) this.blowOpen = false;
    // 真水位 [mm]: 在庫偏差 [kg] をドラム断面の換算 (14 kg/mm) で水位に直したもの
    var trueLevelMm = clamp(this.hpInvKg / 14, -600, 600);
    // ライザボイド率: 定常値は HP 流量比で決まる。圧力が下がると飽和水のフラッシングで
    // 一時的に増え (スウェル), 上がると潰れる (シュリンク)。状態は時定数 18 秒で追随する
    var voidSteady = 0.18 + 0.5 * clamp(this.hpFlow / hpRatedKgS, 0, 1.3);
    // HP 蒸気圧力 [MPa]: 蒸気が出ている間は、ST に入る量で決まる圧力 (滑圧) へ寄る。ST に入れていない間はバイパス弁が圧力を保つ。
    // 蒸気が出ていない間は弁が閉じ、ドラムの水と鉄に残った熱の分だけ圧力が残る。冷えるのは、惰性で回る GT の空気と煙突の自然通風の分
    if (this.hpPMPa == null) this.hpPMPa = this.hrsg ? this.hrsg.pHP : 0.101;
    this._qDrum = 0;
    if (steaming) {
      var pTo = hrTarget.pSlide, pNew = this.hpPMPa;
      if (pTo > pNew) {
        pNew += (pTo - pNew) * (1 - Math.exp(-h / 60));
        var dT = saturationTempC(pNew) - tsD, dTmax = 0.75 * qGas / C_DRUM * h;
        if (dT > dTmax && tsD < 300) pNew = saturationPressureMPa(tsD + dTmax + 273.15);
        this._qDrum = Math.max(0, Math.min(dT, dTmax)) * C_DRUM / h;
      } else if (this.stAdm > 0.2 && !this.stTripped && this.synchronized) pNew += (pTo - pNew) * (1 - Math.exp(-h / 120));
      this.hpPMPa = pNew;
    } else if (tsD > this._tIn() + 5) {
      var tG = this.ignited ? this.exhaustTempStateC : this._tIn(), draft = this.speedFrac < 0.02 ? (this.stackOpen ? 8 : 0) : 0;
      var qCool = (0.12 * this.airFlowKgS + draft) * 1.02 * Math.max(tsD - tG, 0) / 1000 + 0.4;   // MW (過熱器の鉄が先に空気を温めるので、蒸発管に効くのは一部)
      tsD -= qCool * h / C_DRUM;
      this.hpPMPa = Math.max(0.101, saturationPressureMPa(tsD + 273.15));
    }
    // 主蒸気の温度: 蒸気が出ている間は過熱器の出口の温度。止まると、管に残った蒸気がドラムの温度へゆっくり近づく
    var tTo = steaming ? hrTarget.hpTempC : tsD;
    if (this.tHpC == null) this.tHpC = hrTarget.hpTempC;
    this.tHpC += (tTo - this.tHpC) * (1 - Math.exp(-h / (steaming ? 40 : 900)));
    var crh = steaming && hrTarget.coldReheatTempC ? hrTarget.coldReheatTempC : this._tIn();
    if (this.tCrhC == null) this.tCrhC = crh;
    this.tCrhC += (crh - this.tCrhC) * (1 - Math.exp(-h / (steaming ? 40 : 1800)));   // 低温再熱管の鉄の分だけ遅れる
    this.tDrumC = steaming ? saturationTempC(this.hpPMPa) : tsD;   // 飽和温度の表は粗いので、ゆっくり冷える間は温度の方を覚えておく
    var pNow = this.hpPMPa;
    if (this.hpPrevP == null) this.hpPrevP = pNow;
    var dpdt = (pNow - this.hpPrevP) / h; this.hpPrevP = pNow;   // 圧力変化率 [MPa/s]
    var flash = clamp(-dpdt * 2.0, -0.08, 0.30);                 // 減圧で正 (ボイド増)
    var voidTarget = clamp(voidSteady + flash, 0, 0.85);
    this.hpVoid += (voidTarget - this.hpVoid) * (1 - Math.exp(-h / 18));
    // 泡が増えるとドラムの水位は上がり、減ると下がる。設定が負荷に合わせて直っていく分は 150 秒で追う
    this.hpVoidRef += (this.hpVoid - this.hpVoidRef) * (1 - Math.exp(-h / 150));
    var swellMm = (this.hpVoid - this.hpVoidRef) * 900;           // [mm]
    // 給水サブクールによるシュリンク: 給水が蒸気より多いほど見かけ水位が下がる [mm]
    var scTgt = clamp(-120 * (fwKgS - this.hpFlow) / hpRatedKgS, -120, 120);
    this.subcoolMm = this.subcoolMm == null ? scTgt : this.subcoolMm + (scTgt - this.subcoolMm) * (1 - Math.exp(-h / 20));   // 冷たい給水で泡がつぶれる・戻るには 20 秒ほどかかる
    // 見かけ水位 [mm] = 真水位 + スウェル + シュリンク (指示計が見るのはこちら)
    this.hpLevelMm = clamp(trueLevelMm + swellMm + this.subcoolMm, -600, 600);
    // 三要素制御 (AUTO): 給水需要 [kg/s] = 蒸気流量フィードフォワード + 水位トリム。
    // 弁開度は内部の流量ループを時定数 6 秒の一次遅れで近似して需要/160 へ追随する。MAN では開度固定
    if (this.fwAuto && !this.fwStop) {
      var fwDemand = this.hpFlow + clamp(-this.hpLevelMm * 0.35, -35, 35);
      var fwTgt = clamp(fwDemand / 160, 0, 1.2);
      this.fwValveFrac += (fwTgt - this.fwValveFrac) * (1 - Math.exp(-h / 6));
    }
    // IP・LP のドラムの圧力: 蒸気が出ている間は約 1 分で追い、止まった後は残った水と鉄の熱でゆっくり下がる
    if (this.ipP == null) { this.ipP = hrTarget.pIP; this.lpP = hrTarget.pLP; }
    var kP = 1 - Math.exp(-h / (steaming ? 60 : 3600));
    this.ipP += (hrTarget.pIP - this.ipP) * kP; this.lpP += (hrTarget.pLP - this.lpP) * kP;
    this._alarm('HRSG_LVL_HIGH', this.hpLevelMm > 250, 'HRSG HPドラム水位高');
    this._alarm('HRSG_LVL_LOW', this.hpLevelMm < -250, 'HRSG HPドラム水位低');
    var lowWet = hrTarget.hpFlow > 1 ? clamp(hpTgt / hrTarget.hpFlow, 0, 1) : 1;   // IP・LP も同じ給水ポンプから給水する
    this.ipFlow += (hrTarget.ipFlow * lowWet - this.ipFlow) * (1 - Math.exp(-h / (d.tauHRSG_IP * tauF)));
    this.lpFlow += (hrTarget.lpFlow * lowWet - this.lpFlow) * (1 - Math.exp(-h / (d.tauHRSG_LP * tauF)));
    // ST 出力: 遅れた流量でタービン計算をやり直す (流量だけ差し替えた近似計算)
    if (this._fhas('st.trip') && !this.stTripped) this.tripST(); // 故障: 蒸気タービンのトリップ (故障中は戻せない)
    if (this._fhas('gt.trip') && !this.gtTripped) this.tripGT();
    this._stStep(h);
    if (this.admV == null) this.admV = this._admTgt();
    this.admV += clamp(this._admTgt() - this.admV, -h / 0.5, h / 3);   // 止め弁は 0.5 秒で閉じる。開くのは 3 秒
    var stTarget = 0;
    // 蒸気タービンの止め弁・加減弁は制御油 (EHC) の圧力で開く。油圧が無いと蒸気は入らず、すべてバイパスへ流れる
    if (!this.stTripped && this.stOilOk !== false && (this.hpFlow + this.ipFlow + this.lpFlow) > 0.5) {
      // 遅れた実流量と目標流量の比で ST 目標出力を補正する (段落計算自体は hrTarget の解を使う)
      stTarget = hrTarget.stMW * clamp((this.hpFlow + this.ipFlow + this.lpFlow) / Math.max(hrTarget.hpFlow + hrTarget.ipFlow + hrTarget.lpFlow, 0.01), 0, 1.3);
      stTarget = Math.min(stTarget, hrTarget.stMW * 1.05 + 5);
      // HRSG 出口の主蒸気止め弁 (高圧・中圧・低圧): 閉めた分の蒸気はバイパスで復水器へ逃がす (ST には入らない)
      var sAll = this.hpFlow * 1.0 + this.ipFlow * 0.55 + this.lpFlow * 0.25; // 段落の仕事の重み (概略)
      var sIn = this.hpFlow * 1.0 * this.pvF('hpSV') + this.ipFlow * 0.55 * this.pvF('ipSV') * this.pvF('hpSV') + this.lpFlow * 0.25 * this.pvF('lpSV');
      if (sAll > 0.01) stTarget *= clamp(sIn / sAll, 0, 1);
      if (PPV && PPV.drnFrac && this.hpFlow > 0.5) { this.drnKgS = PPV.drnFrac(this, 'stDrn', 16.1) * 128; stTarget *= 1 - clamp(this.drnKgS / this.hpFlow, 0, 1) * 0.7; } else this.drnKgS = 0;   // 開いたドレン弁から抜ける高圧蒸気
      stTarget *= (1 - 0.6 * this.stBypPos); // 蒸気バイパス弁: 開けた分は ST に入らず復水器へ逃がす
      // 並列前 (無負荷定格回転など) は ST へ蒸気を入れない。HRSG の蒸気はすべてバイパスで復水器へ (並列してから ST へ通気する)
      if (!this.synchronized) stTarget = 0;
      stTarget *= this.stCoupled ? this.stAdm : 0;   // クラッチがつながるまでは空回し。つながった後は加減弁の開きの分
    }
    this.stPowerMW += (stTarget - this.stPowerMW) * (1 - Math.exp(-h / d.tauSteamChest));
    if (this.stTripped) this.stPowerMW += (0 - this.stPowerMW) * (1 - Math.exp(-h / 0.7));   // 止め弁が閉じると、車室に残った蒸気の分だけ 1〜2 秒で 0
    if (PPV && PPV.stepWarm) {
      var gtw = PPV.stepWarm(this, 'ms', h, {
        pUp: this.hpPMPa || 0, tSteam: this.tHpC || 500,
        byp: this.pvPos('hpBypW'), drn: this.pvPos('stDrn'), main: this.pvPos('hpSV'),
        name: 'HRSG 高圧主蒸気管'
      });
      this._alarm('WATER_HAMMER', gtw.hammer > 0.2, 'HRSG 主蒸気管 ウォーターハンマー');
    }
    this.massEnergyResidualMW = hrTarget.residualMW;
    // ===== 復水器 (冷却水との熱収支, 汽力と同形式) =====
    // 冷却水熱容量率: 定格冷却水量 約6,250 kg/s × 4.186 kJ/kgK ≈ 26.2 MW/K (定格排熱 ~210MW で ΔTcw ≈ 8K, 復水圧 ~4.9kPa)
    var exhaustSteamKgS = (this.hpFlow + this.ipFlow + this.lpFlow) * (1 - 0.45 * this.stAdmitF()) + (this.synchronized ? this.stBypPos * this.hpFlow : 0); // ST に入らない蒸気はバイパスで復水器へ入る (仕事をしない分だけ熱い)
    if (!this.cwBroken) this.cwBroken = [false, false];
    var cwActive = this.cwFlowFrac > 0.2 && (this.ignited || this.speedFrac > 0.2);
    if (PPV && PPV.stepPumpGuard) {
      for (var ck = 1; ck <= 2; ck++) {
        (function (self, idx) {
          PPV.stepPumpGuard(self, 'cw' + idx, h, {
            run: cwActive && !self.cwBroken[idx - 1], suct: 1, disch: self.pvPos('cwD' + idx),
            minFlow: 0, cavSec: 25, deadSec: 120, name: '循環水ポンプ CW-' + idx,
            onBreak: function () { self.cwBroken[idx - 1] = true; }
          });
        })(this, ck);
      }
      this._alarm('CWP_DAMAGE', this.cwBroken[0] || this.cwBroken[1], '循環水ポンプ 破損');
    }
    var cwEff = this.cwFlowFrac * ((this.cwBroken[0] ? 0 : this.pvF('cwD1')) + (this.cwBroken[1] ? 0 : this.pvF('cwD2'))) / 2; // 循環水ポンプ 2 台 (各 50%) の吐出弁
    this.cwEffFrac = cwEff;
    var cwCap = 26.2 * cwEff; // MW/K
    var cwOut = this.cwTempC + (exhaustSteamKgS * 2100 / 1000) / Math.max(cwCap, 0.5);
    var condSatC = cwOut + 4.5 / Math.max(cwEff, 0.15);
    var condTarget = saturationPressureMPa(condSatC + 273.15) * 1000;
    var airTgtKPa = this.vacIn ? 0 : 5; // 真空エゼクタ 切: 空気漏入で真空が悪化する
    this.condAirKPa += (airTgtKPa - this.condAirKPa) * (1 - Math.exp(-h / 300));
    // 溜まった空気の分 (condAirExtKPa) は gtcc-bop の復水器 (真空ポンプ・グランド蒸気・真空破壊弁) から来る。上限は大気圧 (大気放出板が開く)
    // 蒸気の分は冷却水と管の熱で遅れる (60 秒)。空気の分は溜まる側 (gtcc-bop) がすでに遅れを持つので、そのまま足す
    if (this.condSteamKPa == null) this.condSteamKPa = Math.min(condTarget, 101.3);
    this.condSteamKPa += (Math.min(condTarget, 101.3) - this.condSteamKPa) * (1 - Math.exp(-h / 60));
    this.condPressureKPa = clamp(this.condSteamKPa + this.condAirKPa + (this.condAirExtKPa || 0), 1.5, 101.3);
    // 潤滑油ポンプ全停: 回転中・点火中に油圧なしが 10 秒続けば軸受保護でトリップ
    var oilNone = !this.oilPumpOn[0] && !this.oilPumpOn[1];
    if (oilNone && (this.ignited || this.speedFrac > 0.2)) {
      this.oilLowTimer += h;
      if (this.oilLowTimer > 10 && !this.gtTripped && !this.oilByp) this.tripGT();
    } else this.oilLowTimer = 0;
    // ===== アラーム =====
    this._alarm('TIT_HIGH', this.cycle.titC > d.titLimitC - 5 && this.ignited, 'タービン入口温度高 (制限動作中)');
    this._alarm('EXH_HIGH', this.cycle.exhaustTempC > 780, '排ガス温度高');
    this._alarm('COND_VAC_LOW', this.condPressureKPa > 12, '復水器真空低');
    this._alarm('OIL_PRESS_LOW', oilNone && (this.ignited || this.speedFrac > 0.05), '潤滑油圧力低');
    this._alarm('OVERSPEED', this.speedFrac > 1.1, '過速度');
    this._alarm('INLET_DP_HIGH', this._pIn() < this.ambPressureKPa - 1.5, '吸気フィルタ差圧高');
    if (this.cycle.titC > d.titLimitC + 15 && this.ignited) this.hotSectionOverTempS = (this.hotSectionOverTempS || 0) + h; // 高温部の過熱 (振り返り用)
    if (this.speedFrac > 1.12 && !this.gtTripped && !this.gtProtByp) this.tripGT();
  };

  GTCCSim.prototype.step = function (dtReal, timeScale) {
    var scale = (timeScale === undefined || timeScale === null) ? 1 : timeScale;
    var dtSim = Math.max(0, dtReal) * scale;
    if (dtSim === 0) return this.getState();
    var maxDt = 0.5; // 最速の時定数 (燃料弁 約1.5秒, 排ガス金属 20秒) に対し十分細かい
    var steps = Math.min(Math.ceil(dtSim / maxDt), 400000);
    var h = dtSim / steps;
    for (var i = 0; i < steps; i++) this._substep(h);
    return this.getState();
  };

  GTCCSim.prototype.getState = function () {
    var d = DEF, c = this.cycle, hr = this.hrsg;
    var gtMW = this.synchronized ? c.gtMW : 0;
    var grossMW = this.synchronized ? gtMW + this.stPowerMW : 0;   // 遮断器が切の間、発電機は電力を送らない
    var auxMW = grossMW * d.auxRate;
    var netMW = Math.max(grossMW - auxMW, 0);
    var fuelMW = c.fuelMW;
    return {
      t: this.t, plantId: d.id, icId: this.ic.id, seq: this.seq,
      ambTempC: this.ambTempC, ambPressureKPa: this.ambPressureKPa, ambRH: this.ambRH,
      speedRpm: this.speedFrac * d.ratedSpeedRpm, speedFrac: this.speedFrac,
      purgeDone: this.purgeDone, ignited: this.ignited, synchronized: this.synchronized,
      igvFrac: this.igvFrac, igvManual: !!this.igvManual, airFlowKgS: this.airFlowKgS,
      fuelFlowKgS: this.ignT != null ? Math.min(2, this._fgCap()) : this.fuelFlowKgS, fuelInputMW: fuelMW,
      pressureRatio: this._pressureRatioNow(),
      compressorExitC: c.compressorExitC, compressorExitKPa: c.p2KPa,
      titC: this.titIndC != null ? this.titIndC : c.titC, exhaustTempC: this.exhIndC != null ? this.exhIndC : c.exhaustTempC, exhaustFlowKgS: c.mGas,
      gtPowerMW: gtMW, gtEta: c.gtEta, compressorMW: c.compressorMW, turbineMW: c.turbineMW,
      titLimitActive: this.titLimitActive, exhaustLimitActive: this.exhaustLimitActive,
      hpSteamFlowKgS: this.hpFlow, ipSteamFlowKgS: this.ipFlow, lpSteamFlowKgS: this.lpFlow,
      hpSteamPressureMPa: this.hpPMPa != null ? this.hpPMPa : (hr ? hr.pHP : 0.101), hpSteamTempC: this.tHpC != null ? this.tHpC : (hr && hr.hpTempC !== undefined ? hr.hpTempC : this.ambTempC),
      ipSteamPressureMPa: this.ipP != null ? this.ipP : hr ? hr.pIP : 0.101, lpSteamPressureMPa: this.lpP != null ? this.lpP : hr ? hr.pLP : 0.101,
      coldReheatTempC: this.tCrhC != null ? this.tCrhC : hr && hr.coldReheatTempC ? hr.coldReheatTempC : 0,
      stackTempC: hr ? hr.stackTempC : this.ambTempC,
      pinchHP_K: hr ? hr.pinchHP : 0, pinchIP_K: hr ? hr.pinchIP : 0, pinchLP_K: hr ? hr.pinchLP : 0,
      hrsgRecoveredMW: hr ? hr.qRecoveredMW : 0,
      stPowerMW: this.stPowerMW, grossMW: grossMW, auxMW: auxMW, netMW: netMW, electricMW: netMW,
      ccEta: fuelMW > 1 ? grossMW / fuelMW : 0, ccEtaNet: fuelMW > 1 ? netMW / fuelMW : 0,
      loadDemandMW: this.loadDemandMW,
      condPressureKPa: this.condPressureKPa, cwTempC: this.cwTempC, cwFlowFrac: this.cwFlowFrac,
      cwEffFrac: this.cwEffFrac == null ? this.cwFlowFrac : this.cwEffFrac, fuelCapKgS: this._fgCap(),
      pv: this.pvSnap ? this.pvSnap() : {},
      massEnergyResidualMW: this.massEnergyResidualMW,
      gtTripped: this.gtTripped, stTripped: this.stTripped,
      coolIn: this.coolIn, tInC: this._tIn(),
      oilPumpOn: this.oilPumpOn.slice(), fuelValveOpen: this.fuelValveOpen,
      fwAuto: this.fwAuto, fwValveFrac: this.fwValveFrac, hpLevelMm: this.hpLevelMm,
      stBypFrac: this.stBypPos != null ? this.stBypPos : this.stBypFrac, vacIn: this.vacIn,
      stRpm: this.stRpm, stCoupled: this.stCoupled, stRolling: this.stRolling, stAdm: this.stAdm, stAdmitF: this.stAdmitF(), stMetalC: this.stMetalC,
      runback: this.runback, fwStop: this.fwStop,
      inletDpKPa: this._fsum ? clamp(this._fsum('inlet.clog'), 0, 10) : 0, hotSectionOverTempS: this.hotSectionOverTempS || 0,
      alarms: this.alarms.slice(), events: this.events.slice(-50)
    };
  };

  // 配管操作の盤の電動弁・空気弁 (M701JAC 1 軸型の CC にならう。燃料ガス DBB・HRSG 出口の主蒸気止め弁/暖管バイパス/ドレン・循環水ポンプ吐出弁)
  var PPV = global.PPValves || (typeof require === 'function' ? require('./pipe-valves.js') : null);
  var gtMsDp = function () {
    var w = this._pw && this._pw.ms;
    if (w) return w.dp;
    return this.pvPos('hpSV') < 0.05 ? Math.max(0, this.hpPMPa || 0) : 0;
  };
  PPV.install(GTCCSim.prototype, {
    fgIso: { open: 20, close: 3, cold: 0, pwr: 'IA', fail: 0, label: '燃料ガス元弁' },
    fgVent: { open: 5, close: 5, def: 0, cold: 0, pwr: 'IA', fail: 1, label: '燃料ベント弁 (DBB)', lock: function (open) {
      if (open && this.ignited && this.pvPos('fgIso') > 0.05) return '燃料ベント弁: 燃焼中かつ元弁開のため開阻止 (DBB 保護)';
      return null;
    } },
    hpSV: { open: 60, close: 30, cold: 0, pwr: 'AC', label: 'HP 主蒸気止め弁', dp: gtMsDp, lock: function (open) {
      if (open && (this.hpPMPa || 0) > 1.0 && gtMsDp.call(this) > 0.5) {
        return 'HP 主蒸気止め弁: 前後差圧過大 (' + gtMsDp.call(this).toFixed(2) + ' MPa > 0.50 MPa) — 暖管バイパス弁で均圧要';
      }
      return null;
    } },
    hpBypW: { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: 'HP 暖管バイパス弁', dp: gtMsDp },
    stDrn: { open: 10, close: 10, def: 0, cold: 0, pwr: 'AC', label: '主蒸気管 ドレン弁' },
    ipSV: { open: 60, close: 30, cold: 0, pwr: 'AC', label: 'IP 主蒸気止め弁' },
    lpSV: { open: 45, close: 25, cold: 0, pwr: 'AC', label: 'LP 主蒸気止め弁' },
    cwD1: { open: 40, close: 40, cold: 0, pwr: 'AC', label: '循環水ポンプ CW-1 吐出弁' },
    cwD2: { open: 40, close: 40, cold: 0, pwr: 'AC', label: '循環水ポンプ CW-2 吐出弁' }
  }, {
    acLost: function () { return !!this.acLost; },
    dcLost: function () { return !!this.dcLost; },
    iaLost: function () { return !!this.iaLost; }
  });
  var PPSF = global.PPSFaults || (typeof require === 'function' ? require('./faults.js') : null);
  PPSF.install(GTCCSim.prototype, {
    channels: { power: ['grossMW', 'netMW', 'electricMW'], exhaustTemp: ['exhaustTempC'], tit: ['titC'],
      speed: ['speedRpm'], condVac: ['condPressureKPa'], hpPressure: ['hpSteamPressureMPa'], fuelFlow: ['fuelFlowKgS'],
      airFlow: ['airFlowKgS'] },
    capture: { 'igv.stuck': function () { return this.igvFrac; } },
    post: function (st) { // 盤の TIT は排気温度と圧力比からの計算値なので、排気温度計の誤差がそのまま乗る
      var e = st.trueValues.exhaustTempC != null ? st.exhaustTempC - st.trueValues.exhaustTempC : 0;
      if (e) { if (st.trueValues.titC == null) st.trueValues.titC = st.titC; st.titC += 1.6 * e; }
    },
    types: ['sensor', 'st.trip', 'gt.trip', 'igv.stuck', 'inlet.clog', 'fuel.press', 'ign.fail', 'ia.leak', 'ia.comp', 'valve.actuator', 'valve.leak', 'valve.sticky', 'valve.stuck']   // fuel.press 0〜1 = 供給圧の低下、ign.fail = 点火に失敗する回数
  });

  function createSimulator(icId) {
    var ic = INITIAL_CONDITIONS[icId || 'rated'];
    if (!ic) throw new Error('unknown ic: ' + icId);
    return new GTCCSim(ic);
  }
  function createGTCCSimulator(a, b) {
    if (typeof a === 'string' && INITIAL_CONDITIONS[a]) return createSimulator(a);
    if (typeof b === 'string' && INITIAL_CONDITIONS[b]) return createSimulator(b);
    return createSimulator('rated');
  }

  // 数でない設定値 (NaN・無限大) は受け付けない。1 度でも入ると計算の全部が NaN になり、戻せない
  Object.keys(GTCCSim.prototype).forEach(function (k) {
    var f = GTCCSim.prototype[k]; if (!/^set|Speed$|^feedPumps$/.test(k) || typeof f !== 'function') return;
    GTCCSim.prototype[k] = function () { for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'number' && !isFinite(arguments[i])) return false; return f.apply(this, arguments); };
  });

  var api = { createSimulator: createGTCCSimulator, createGTCCSimulator: createGTCCSimulator,
    PLANT_DEFINITION: DEF, INITIAL_CONDITIONS: INITIAL_CONDITIONS, Simulator: GTCCSim,
    solveGTCycle: solveGTCycle, solveHRSG: solveHRSG, fuelForTIT: fuelForTIT,
    idealBraytonEta: idealBraytonEta, moistAirDensityKgM3: moistAirDensityKgM3,
    properties: { cpAirKJkgK: cpAirKJkgK, hAirKJkg: hAirKJkg, cpGasKJkgK: cpGasKJkgK, hGasKJkg: hGasKJkg,
      saturationTempC: saturationTempC, saturationPressureMPa: saturationPressureMPa,
      hfSatKJkg: hfSatKJkg, hgSatKJkg: hgSatKJkg, hSuperKJkg: hSuperKJkg, sSuperKJkgK: sSuperKJkgK } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PowerPlantSimGTCC = api;
})(typeof window !== 'undefined' ? window : globalThis);
