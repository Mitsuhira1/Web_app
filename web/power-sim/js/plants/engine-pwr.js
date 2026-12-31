/*
 * power-plant-sim / PWR engine
 * 加圧水型軽水炉 (PWR, 4ループ・1000MWe級) の本格計算エンジン。
 * 純JavaScript・依存なし。ブラウザ (window.PowerPlantSimPWR) と Node (module.exports) の両対応。
 * 既存 RBMK エンジン (engine.js) の API 思想 (createSimulator系 / command* / getState /
 * step(dt, timeScale) でサブステップ積分) を踏襲するが、熱水力は PWR 一次系
 * (加圧器・蒸気発生器・ホウ素) を独立に実装した別モジュールである。
 *
 * モデル水準: 一点炉動特性 (6群) + 集中定数熱水力。3次元炉心・CFD は対象外 (SPEC-pwr.md)。
 * パラメータの出典は SPEC-pwr.md の対応表を参照。本コードは教育・検討用途であり、
 * 実プラントの運転訓練・運転操作には使用できない。
 */
(function (global) {
  'use strict';
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)
  // 指令 g へ、上がり u 秒・下がり w 秒(0⇔1)で動く。ポンプの回り上がり・惰性と、弁の開閉に使う
  function go(x, g, u, w, h) { return x == null ? g : x + clamp(g - x, -h / w, h / u); }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smoothstep(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  var LN2 = Math.log(2);

  // ---------------------------------------------------------- 炉物理定数
  // 遅発中性子6群: Keepin (1957) の U-235 熱中性子核分裂データ。SPEC-pwr.md §1。
  var BETA_GROUPS = [
    { beta: 0.00021, lambda: 0.0124 },
    { beta: 0.00141, lambda: 0.0305 },
    { beta: 0.00127, lambda: 0.111 },
    { beta: 0.00255, lambda: 0.301 },
    { beta: 0.00074, lambda: 1.14 },
    { beta: 0.00027, lambda: 3.01 }
  ];
  var BETA_TOTAL = 0; for (var bi = 0; bi < 6; bi++) BETA_TOTAL += BETA_GROUPS[bi].beta; // 0.00645
  var LAMBDA_PROMPT = 2.0e-5; // 即発中性子世代時間 Λ [s] (PWR代表値, SPEC §1)

  // 核分裂生成物
  var LAMBDA_I = LN2 / (6.57 * 3600);    // I-135 半減期 6.57 h
  var LAMBDA_XE = LN2 / (9.14 * 3600);   // Xe-135 半減期 9.14 h (ENSDF 9.14h)
  var GAMMA_I = 0.0639, GAMMA_XE = 0.00228; // U-235熱核分裂の累積/直接収率
  var SIGMA_XE_CM2 = 2.65e6 * 1e-24;     // Xe-135 熱中性子吸収断面積 2.65e6 barn
  var PHI_RATED = 6.2e13;                // 定格時 実効熱中性子束 [n/cm2/s] (核分裂率重み付き実効値。
                                         // 炉心体積平均は約3.1e13だが、核分裂生成物の燃焼は核分裂率で
                                         // 重み付けされるため実効値は高くなる。同定不能係数として SPEC §5 に明記)
  var XE_BURN_RATED = SIGMA_XE_CM2 * PHI_RATED; // 定格時 Xe 燃焼率 [1/s] ≈ 8.2e-5
  var LAMBDA_PM = LN2 / (53.08 * 3600);  // Pm-149 半減期 53.08 h
  var SIGMA_SM_CM2 = 4.08e4 * 1e-24;     // Sm-149 熱中性子吸収断面積 4.08e4 barn
  var SM_BURN_RATED = SIGMA_SM_CM2 * PHI_RATED; // ≈ 1.26e-6 /s

  // 崩壊熱: ANS-5.1 曲線を3指数で近似した群 (定格長時間運転後の停止直後 合計≈7%)
  // 崩壊熱: 合計 0.070。ANS-5.1 (長く運転した後の公称値) に、10 秒後〜10 日後で ±4 % に合わせた 5 群 (2026-12-22)。
  // 前の値は遅い群が大きく、停止の 1 時間後で 1.5 倍、1 日後で 2 倍あって、余熱除去で低温停止まで冷えなかった
  var DECAY_GROUPS = [
    { frac: 0.03049, lambda: 0.1274 },
    { frac: 0.01896, lambda: 0.002995 },
    { frac: 0.01205, lambda: 0.0001938 },
    { frac: 0.00427, lambda: 0.00001549 },
    { frac: 0.00423, lambda: 0.000000806 }
  ];

  // ---------------------------------------------------------- IAPWS IF97 飽和物性
  // 飽和圧力: Wagner 式 (IAPWSが採用する飽和圧力式と同形, 係数は Wagner & Pruss 2002)。
  var TC_K = 647.096, PC_MPA = 22.064;
  var WAGNER = [-7.85951783, 1.84408259, -11.7866497, 22.6807411, -15.9618719, 1.80122502];
  var WAGNER_EXP = [1.0, 1.5, 3.0, 3.5, 4.0, 7.5];
  function saturationPressureMPa(Tk) {
    if (Tk <= 273.16) Tk = 273.16; if (Tk >= TC_K) return PC_MPA;
    var tau = 1 - Tk / TC_K, s = 0;
    for (var i = 0; i < 6; i++) s += WAGNER[i] * Math.pow(tau, WAGNER_EXP[i]);
    return PC_MPA * Math.exp(s * TC_K / Tk);
  }
  function saturationTempC(pMPa) { // 二分法で Wagner 式を逆解きする
    var lo = 273.16, hi = TC_K - 1e-6;
    if (pMPa <= saturationPressureMPa(lo)) return lo - 273.15;
    if (pMPa >= PC_MPA) return TC_K - 273.15;
    for (var i = 0; i < 80; i++) {
      var mid = 0.5 * (lo + hi);
      if (saturationPressureMPa(mid) < pMPa) lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi) - 273.15;
  }
  // 飽和水/蒸気エンタルピー: IF97/蒸気表の公表値 (SPEC §2 の表) を節点とする線形補間。
  // 節点値は IF97 基準値と一致させてあり、test-pwr.mjs で基準点照合する。
  var SAT_T = [0, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 325, 344.8, 350, 360, 370];
  var SAT_HF = [0.0, 104.9, 209.3, 313.9, 419.2, 525.1, 632.2, 741.1, 852.4, 966.8, 1085.4, 1210.7, 1344.0, 1493.7, 1610.5, 1670.9, 1760.5, 1893.4]; // kJ/kg
  var SAT_HG = [2501.4, 2547.2, 2592.1, 2634.6, 2675.5, 2713.1, 2746.4, 2773.2, 2793.7, 2801.9, 2799.5, 2779.0, 2749.0, 2680.0, 2595.0, 2563.6, 2442.0, 2257.0]; // kJ/kg
  function interpSat(table, tC) {
    if (tC <= SAT_T[0]) return table[0];
    for (var i = 1; i < SAT_T.length; i++) {
      if (tC <= SAT_T[i]) {
        var f = (tC - SAT_T[i - 1]) / (SAT_T[i] - SAT_T[i - 1]);
        return table[i - 1] + f * (table[i] - table[i - 1]);
      }
    }
    return table[table.length - 1];
  }
  function hfSatKJkg(tC) { return interpSat(SAT_HF, tC); }
  function hgSatKJkg(tC) { return interpSat(SAT_HG, tC); }
  // 一次冷却材 (圧縮水, 15.5MPa級) の物性: IF97 Region 1 の公表値に基づく節点表の補間 (SPEC §2)。
  var COOL_T = [20, 100, 200, 250, 280, 290, 300, 310, 320, 330];
  var COOL_RHO = [1003, 965, 870, 805, 750, 733, 712, 690, 667, 640]; // kg/m3 @15.5MPa級
  var COOL_CP = [4.18, 4.22, 4.50, 4.85, 5.20, 5.35, 5.50, 5.75, 6.10, 6.60]; // kJ/kgK
  function interpCool(table, tC) {
    if (tC <= COOL_T[0]) return table[0];
    for (var i = 1; i < COOL_T.length; i++) if (tC <= COOL_T[i]) {
      var f = (tC - COOL_T[i - 1]) / (COOL_T[i] - COOL_T[i - 1]);
      return table[i - 1] + f * (table[i] - table[i - 1]);
    }
    return table[table.length - 1];
  }
  function coolantDensityKgM3(tC) { return interpCool(COOL_RHO, tC); }
  function coolantCpKJkgK(tC) { return interpCool(COOL_CP, tC); }

  // ---------------------------------------------------------- プラント定義
  var DEF = {
    id: 'pwr4loop', name: 'PWR 412型 (4ループ, 1150MWe級)',
    ratedThermalMW: 3411, ratedElectricMW: 1150, // Westinghouse型4ループ代表値 (SPEC §3)
    etaRated: 1150 / 3411,
    beta: BETA_TOTAL, generationTime: LAMBDA_PROMPT,
    // 温度・圧力定格 (SPEC §3)
    tHotRatedC: 321.0, tColdRatedC: 288.0,
    primaryPressureRatedMPa: 15.51, // 2250 psia
    pressurizerVolumeM3: 51.0, pressurizerSteamFracRated: 0.45,
    sgPressureRatedMPa: 6.89, feedTempC: 227.0,
    // 反応度係数 (SPEC §1)
    rodWorthTotalPcm: 7000,          // 制御バンク全価値 (挿引差)
    fuelTempCoeffPcmPerK: -2.5,      // ドップラー含む燃料温度係数
    moderatorTempCoeffPcmPerK: -20,  // 減速材温度係数 (中サイクル, ホウ素1000ppm級)
    boronWorthPcmPerPpm: -10,        // ホウ素価値
    boronRatedPpm: 1000,
    xenonWorthPcm: -2600, samariumWorthPcm: -650,
    scramSeconds: 2.5,               // 制御棒落下挿入 (重力落下, ガイド管到達まで約2〜3秒)
    rodSpeedPerSec: 1 / 240,         // 手動駆動 (約 72 step/min 相当を全行程換算)
    shutdownBankWorthPcm: 3000,      // 停止群 (シャットダウンバンク) の全価値。運転中は全引抜、停止時・トリップで全挿入 (2026-12-08)
    pumpsTotal: 4,
    // 熱容量・伝達 (SPEC §4 で形状/物性からの算定根拠を示す)
    fuelHeatCapMJperK: 36,           // UO2 約103t × cp≈330J/kgK + 被覆 (前は 50 で、トリップの 9 秒後にも定格の 48% の熱が出ていた。2026-12-31)
    coolantMassKg: 2.3e5,            // 一次冷却材インベントリ (RCS容積 約330m3 × 約700kg/m3)
    rcsVolumeM3: 330,
    sgMetalHeatCapMJperK: 900
  };
  DEF.tAvgRatedC = 0.5 * (DEF.tHotRatedC + DEF.tColdRatedC); // 304.5℃
  DEF.fuelRatedC = 880; // 定格時 体積平均燃料温度 (代表値)
  // 燃料→冷却材 UA: 定格温度差から一意に決まる
  DEF.uaFuelCoolantMWperK = DEF.ratedThermalMW / (DEF.fuelRatedC - DEF.tAvgRatedC);
  // SG UA: 対数平均温度差 (一次 321→288, 二次飽和 285.9℃@6.89MPa) から
  (function () {
    var ts = saturationTempC(DEF.sgPressureRatedMPa);
    var d1 = DEF.tHotRatedC - ts, d2 = DEF.tColdRatedC - ts;
    var lmtd = (d1 - d2) / Math.log(d1 / d2);
    DEF.sgTsRatedC = ts; DEF.sgLmtdRatedK = lmtd;
    DEF.uaSGMWperK = DEF.ratedThermalMW / lmtd;
  })();
  DEF.mdotPrimaryRatedKgS = DEF.ratedThermalMW * 1000 / (coolantCpKJkgK(DEF.tAvgRatedC) * (DEF.tHotRatedC - DEF.tColdRatedC));
  DEF.hgSG = hgSatKJkg(DEF.sgTsRatedC); DEF.hfSG = hfSatKJkg(DEF.sgTsRatedC);
  DEF.hFeed = 4.25 * DEF.feedTempC; // 給水エンタルピー近似 (圧縮水, 227℃で ≈ 970 kJ/kg)
  DEF.mdotSteamRatedKgS = DEF.ratedThermalMW * 1000 / (DEF.hgSG - DEF.hFeed);
  DEF.sgInventoryRatedKg = 1.9e5;   // 4基合計の二次側水インベントリ代表値
  DEF.sgEnergyCapMJperMPa = 1.2e4;  // 二次側 dU/dP (水+金属の蓄熱, SPEC §4)。定格の圧力での値
  function satSlopeMPaPerK(tC) { return saturationPressureMPa(tC + 273.65) - saturationPressureMPa(tC + 272.65); }   // 飽和曲線の傾き dP/dT
  // 二次側の熱容量 (水と金属、約 1,200 MJ/K)。温度あたりでは圧力によらずほぼ一定なので、dU/dP は低い圧力ほど大きい (2026-12-22)
  DEF.sgHeatCapMJperK = DEF.sgEnergyCapMJperMPa * satSlopeMPaPerK(DEF.sgTsRatedC);
  var SG_P_MIN = 0.2;               // SG の圧力の下限 [MPa]。蒸気が無くなると窒素で保つ。その先は二次側の水が飽和温度より冷える
  // 余熱除去 (2 系統分): 冷却器の除熱は一次系と補機冷却水の温度差に比例する。
  // Westinghouse 4 ループの冷却器は 1 基 約 10.3 MW (一次系 60 ℃・補機冷却水 40.6 ℃) なので 0.53 MW/K × 2。流量は 1 系統 約 3,000 gpm
  var RHR_UA = 1.06, RHR_WCP = 1.63, RHR_RATE = 50 / 3600, RHR_PMAX = 2.8;

  var INITIAL_CONDITIONS = {
    rated: { id: 'rated', name: '定格運転中', powerFrac: 1.0, rodInsertion: 0.55, boronPpm: 1000, pumpsRunning: 4, turbineValve: 1.0, gridDemandMW: 1150 },
    hot_zero_power: { id: 'hot_zero_power', name: '高温零出力 (臨界・加圧済)', powerFrac: 1e-4, rodInsertion: 0.35, boronPpm: 1300, pumpsRunning: 4, turbineValve: 0.0, gridDemandMW: 0 },
    cold_shutdown: { id: 'cold_shutdown', name: '低温停止', powerFrac: 1e-6, rodInsertion: 1.0, boronPpm: 2000, pumpsRunning: 1, turbineValve: 0.0, gridDemandMW: 0 }
  };

  // ---------------------------------------------------------- 6群動特性の陰的積分
  // ρ一定のサブステップでは動特性は線形系 dy/dt = A y (y=[n, C1..C6])。
  // 後退オイラー (I - hA) y' = y を 7x7 ガウス消去で解く。L安定なので
  // 即発モード (Λ=2e-5s) が stiff でも大きな h で発散しない。
  function solveKineticsBE(y, rho, h, Lambda, source) {
    var N = 7, A = [], b = [], i, j;
    for (i = 0; i < N; i++) { A.push(new Array(N).fill(0)); b.push(y[i]); }
    if (source) b[0] += h * source;
    A[0][0] = 1 - h * (rho - BETA_TOTAL) / Lambda;
    for (j = 1; j < N; j++) A[0][j] = -h * BETA_GROUPS[j - 1].lambda;
    for (i = 1; i < N; i++) {
      A[i][0] = -h * BETA_GROUPS[i - 1].beta / Lambda;
      A[i][i] = 1 + h * BETA_GROUPS[i - 1].lambda;
    }
    // 部分ピボット付きガウス消去
    for (var col = 0; col < N; col++) {
      var piv = col; for (i = col + 1; i < N; i++) if (Math.abs(A[i][col]) > Math.abs(A[piv][col])) piv = i;
      if (piv !== col) { var tmp = A[piv]; A[piv] = A[col]; A[col] = tmp; var tb = b[piv]; b[piv] = b[col]; b[col] = tb; }
      var d = A[col][col]; if (Math.abs(d) < 1e-300) continue;
      for (i = col + 1; i < N; i++) {
        var f = A[i][col] / d; if (f === 0) continue;
        for (j = col; j < N; j++) A[i][j] -= f * A[col][j];
        b[i] -= f * b[col];
      }
    }
    var out = new Array(N).fill(0);
    for (i = N - 1; i >= 0; i--) {
      var s = b[i]; for (j = i + 1; j < N; j++) s -= A[i][j] * out[j];
      out[i] = s / A[i][i];
    }
    return out;
  }

  function rodWorthFrac(x) { var s = smoothstep(x); return s * s; }
  function rodWorthInv(w) { if (w >= 1) return 1; var a = 0, b = 1; for (var i = 0; i < 24; i++) { var m = (a + b) / 2; if (rodWorthFrac(m) < w) a = m; else b = m; } return (a + b) / 2; }

  // 制御群 A〜D の位置 [step] (0=全挿入, 228=全引抜) と、反応度の計算に使う挿入の割合 rodX (0〜1) の対応 (2026-12-23)。
  //   引き抜きは A→B→C→D の順。前の群が 128 step を過ぎると次の群が一緒に動く (重なり 100 step)。挿入はその逆。
  //   rodX は 4 群の合計で決まる。運転する付近 (基準の位置) では D 群 1 step = 1/228 で、深く入れるほど 1 step の効きが小さくなる
  var RSTEP = 228, RBK = ['A', 'B', 'C', 'D'];
  var ROD_REF = { rated: { x: 0.55, s: 855 }, hot_zero_power: { x: 0.35, s: 855 }, cold_shutdown: { x: 0.342, s: 834 } };
  function rodXOf(icId, s) {
    var r = ROD_REF[icId] || ROD_REF.rated, L = 1 - r.x;
    if (s >= r.s) return r.x - (s - r.s) / RSTEP;
    return clamp(r.x + L * (1 - Math.exp(-(r.s - s) / RSTEP / L)) / (1 - Math.exp(-r.s / RSTEP / L)), 0, 1);
  }
  function rodSOf(icId, x) {   // rodX → 4 群の合計 step
    var r = ROD_REF[icId] || ROD_REF.rated, L = 1 - r.x;
    if (x <= r.x) return clamp(r.s + (r.x - x) * RSTEP, 0, 4 * RSTEP);
    return clamp(r.s + L * RSTEP * Math.log(Math.max(1 - (x - r.x) / L * (1 - Math.exp(-r.s / RSTEP / L)), 1e-9)), 0, 4 * RSTEP);
  }
  function progBanks(p) { var b = {}; RBK.forEach(function (k, i) { b[k] = clamp(p - 128 * i, 0, RSTEP); }); return b; }   // 重なり運転で p step 引いた時
  function banksOf(s) {   // 重なり運転で、合計が s step になる 4 群の位置
    var lo = 0, hi = 612, b, q;
    for (q = 0; q < 45; q++) { var md = (lo + hi) / 2; b = progBanks(md); if (b.A + b.B + b.C + b.D < s) lo = md; else hi = md; }
    return progBanks(hi);
  }

  // ---------------------------------------------------------- シミュレータ
  function Simulator(ic) {
    this.def = DEF; this.ic = ic; this.t = 0;
    var n0 = ic.powerFrac, d = DEF;
    this.n = n0;
    this.C = BETA_GROUPS.map(function (g) { return g.beta / (d.generationTime * g.lambda) * n0; });
    this.decay = DECAY_GROUPS.map(function (g) { return g.frac * n0; });
    this.iodine = n0 > 0.01 ? 1.0 : 0.0; this.xenon = n0 > 0.01 ? 1.0 : 0.0;
    this.promethium = n0 > 0.01 ? 1.0 : 0.0; this.samarium = n0 > 0.01 ? 1.0 : 0.0;
    if (ic.id === 'cold_shutdown') { this.samarium = 1.0; }
    this.rodX = ic.rodInsertion; this.rodTarget = ic.rodInsertion; this.banks = banksOf(rodSOf(ic.id, ic.rodInsertion));
    // 停止群: 低温停止では全挿入、ほかの初期条件では全引抜。群の切替スイッチ(rodSel)で選んだ群だけを動かす
    this.sbX = ic.id === 'cold_shutdown' ? 1 : 0; this.sbTarget = this.sbX; this.sbX0 = this.sbX; this.rodSel = 'D';
    this.scramActive = false; this.scramLatched = false;
    this.boronPpm = ic.boronPpm; this.boronMode = 'none'; this.boronRatePpmPerMin = 10;
    this.externalPcm = 0; this.feedbackEnabled = true;
    this.pumpsCommanded = ic.pumpsRunning;
    this.flowFrac = ic.pumpsRunning / 4;
    // 熱水力初期値: IC出力に対する定常平衡に置く
    var heatFrac = this._heatFrac();
    this.tAvgC = ic.id === 'cold_shutdown' ? 60 : d.tAvgRatedC - (1 - heatFrac) * 12;
    if (ic.id === 'hot_zero_power') this.tAvgC = 291.7; // 零出力時ノーロード温度代表値
    this.fuelTempC = this.tAvgC + (d.fuelRatedC - d.tAvgRatedC) * heatFrac;
    this.primaryPressureMPa = ic.id === 'cold_shutdown' ? 2.5 : d.primaryPressureRatedMPa;
    this.primaryPressureSetMPa = this.primaryPressureMPa; // 加圧器圧力制御の設定値 (cold_shutdown では 2.5 MPa 保持)
    this.pressurizerLevelFrac = 0.55; // 水位 (全容積比, 定格代表値)
    this.pzrHeaterFrac = 0; this.pzrSprayFrac = 0;
    // 主操作盤の機器 (2026-12-09 監査: 表示だけだったボタンを実働化)
    this.mfwCmd = [ic.id !== 'cold_shutdown', ic.id !== 'cold_shutdown']; // 主給水ポンプ MFP-A/B の運転員指令
    this.mfwBroken = [false, false];       // キャビテーション/締切過熱破損
    this.afwCmd = [false, false];          // 補助給水 (電動) AFW-A/B の手動指令
    this.afwLatch = [true, true];          // 自動起動ラッチ (手動停止した台は同じ自動要求では再起動しない)
    this.chgPumpOn = true;                 // 充てんポンプ
    this.ltdOpen = true;                   // 抽出 (レッドダウン) 弁
    this.htrMan = -1;                      // 加圧器ヒータ手動: -1=自動, 0=切, 1=入
    this.sprMan = -1;                      // 加圧器スプレイ手動: -1=自動, 0=閉, 1=開
    this.rodAuto = false;                  // 制御棒自動 (平均温度を基準温度 Tref に合わせる)
    this.msvOpen = true;                   // 主蒸気弁 (主操作盤)
    this.bpvMan = -1;                      // 蒸気ダンプ弁手動: -1=自動, 0..1=手動開度 (容量比)
    this.rcsVoidM3 = 0; this.rvLevelPct = 100; this.fuelDryC = null; this.coreCover = 1; this.subcoolK = null; this.porvKgS = 0; this.porvSteamKgS = 0;   // 一次系の沸騰
    this.siCmd = false; this.rhrCmd = false; this.cvsCmd = false;   // 安全系の手動起動指令
    this.cvTempC = ic.id === 'cold_shutdown' ? 35 : 44;   // 格納容器雰囲気温度 [℃] (質量・エネルギー収支モデル)。高温の初期条件では構造物まで暖まっている
    this.cvPressureKPa = 101.3;            // 格納容器圧力 [kPa] (空気分圧+蒸気分圧)
    this.cvSteamKg = 0;                    // 格納容器雰囲気中の蒸気質量 [kg]
    this.cvWallC = ic.id === 'cold_shutdown' ? 35 : 44;   // 格納容器構造物 (壁) 温度 [℃]
    this.siFlowTh = 0;                     // 安全注入流量 [t/h]
    this.rhrOutletC = null;                // 余熱除去出口温度 (停止時は無効)
    this.rhrV = 0; this.rhrMW = 0; this.rhrRate = 0;   // 余熱除去の冷却器を通す割合・除熱 [MW]・一次系の降温の速さ [℃/s]
    this.sgSubK = 0;                       // SG 二次側の水が、下限の圧力の飽和温度より冷えている分 [K]
    this.sgLinked = ic.id !== 'cold_shutdown';   // 低温停止から始めた時は、一次系が SG の飽和温度を超えるまで SG と熱をやり取りしない
    // SG圧力初期値: 定格は定格値、高温零出力では二次側飽和温度がノーロードTavgと一致する圧力
    // (そうでないと零出力でもSGが一次系から大量の熱を奪い、見かけの正反応度になる)
    this.sgPressureMPa = ic.id === 'hot_zero_power' ? saturationPressureMPa(291.7 + 273.15)
      : ic.id === 'cold_shutdown' ? 0.5 : d.sgPressureRatedMPa;
    // 低温停止からの起動時は定格SG圧力を目標圧力とし、昇温に伴って自然昇圧できるようにする
    this.sgSetMPa = ic.id === 'cold_shutdown' ? 7.4 : this.sgPressureMPa;   // 冷態からの起動も無負荷の圧力 (高温零出力と同じ約 7.4 MPa) で保つ。定格圧力のままだと 287 ℃ で昇温が止まり、臨界の最低温度 288 ℃ に届かない
    this.sgMassKg = d.sgInventoryRatedKg;
    this.steamFlowFrac = heatFrac; this.feedFlowFrac = heatFrac; this.feedAuto = true;
    this.turbineValve = ic.turbineValve; this.turbineTripped = false;
    // タービン発電機: 回転数 (定格比) と発電機の遮断器。負荷運転の初期条件は並列中、それ以外はターニング (止まっている)
    var tgRun = ic.turbineValve > 0;
    this.breakerClosed = tgRun; this.tgSpeedFrac = tgRun ? 1 : 0; this.tgRoll = tgRun;
    this.electricMW = d.ratedElectricMW * heatFrac * (ic.turbineValve > 0 ? 1 : 0);
    this.gridDemandMW = ic.gridDemandMW;
    this.alarms = []; this.events = []; this.damaged = false;
    this.maxPowerFrac = n0;
    this._prevTAvg = this.tAvgC;
    this.massEnergyResidual = 0; // 直近ステップの収支残差 (検証用に保持)
    // 配管操作の盤の弁 (pipe-valves.js) と主蒸気逃がし弁 (ARV、調節計)
    this._pvInit(); this.arvAuto = true; this.arvPos = 0; this.porvAutoOpen = false; this.siBlock = false;
    var p0 = this.sgPressureMPa; this.sgP4 = [p0, p0, p0, p0]; this.arvP4 = [0, 0, 0, 0];
    // 初期状態で総反応度 = 0 となるよう未モデル化分 (燃焼度等) を相殺
    // ただし低温停止 (cold_shutdown) では未臨界余裕 (-5150 pcm) を持たせ、棒引抜+ホウ素希釈で臨界→定格到達できるようにする
    this.reactivityOffsetPcm = 0;
    this.reactivityOffsetPcm = -this._reactivityBreakdown().totalPcm - (ic.id === 'cold_shutdown' ? 5150 : 0);
  }

  Simulator.prototype._heatFrac = function () {
    var dec = 0; for (var i = 0; i < DECAY_GROUPS.length; i++) dec += this.decay[i];
    return 0.93 * this.n + dec; // 定常定格で 0.93+0.07 = 1.0
  };

  Simulator.prototype._reactivityBreakdown = function () {
    var d = this.def;
    var rod = -d.rodWorthTotalPcm * (rodWorthFrac(this.rodX) - rodWorthFrac(this.ic.rodInsertion))
      - d.shutdownBankWorthPcm * (rodWorthFrac(this.sbX || 0) - rodWorthFrac(this.sbX0 || 0));
    // 注: 棒価値は IC 位置を基準とした「変化分」で表し、絶対分はオフセットに含める
    var fuel = this.feedbackEnabled ? d.fuelTempCoeffPcmPerK * (this.fuelTempC - d.fuelRatedC * Math.max(this.ic.powerFrac, 0) - (this.ic.id === 'rated' ? 0 : 0)) : 0;
    // 燃料温度項は「定格平衡からの偏差」で評価するため下で再計算する (rated基準)
    fuel = this.feedbackEnabled ? d.fuelTempCoeffPcmPerK * (this.fuelTempC - this._fuelRefC()) : 0;
    var mod = this.feedbackEnabled ? d.moderatorTempCoeffPcmPerK * (this.tAvgC - this._tAvgRefC()) : 0;
    var boron = d.boronWorthPcmPerPpm * (this.boronPpm - this.ic.boronPpm);
    var xe = d.xenonWorthPcm * this.xenon;
    var sm = d.samariumWorthPcm * this.samarium;
    var total = rod + fuel + mod + boron + xe + sm + this.externalPcm + this.reactivityOffsetPcm;
    return { rodPcm: rod, fuelTempPcm: fuel, moderatorTempPcm: mod, boronPcm: boron,
             xenonPcm: xe, samariumPcm: sm, externalPcm: this.externalPcm,
             offsetPcm: this.reactivityOffsetPcm, totalPcm: total };
  };
  Simulator.prototype._fuelRefC = function () {
    // IC の定常燃料温度 (オフセット校正と同点)
    if (this._fuelRefCache === undefined) {
      var d = this.def, hf = this.ic.powerFrac >= 0.99 ? 1.0 : 0.93 * this.ic.powerFrac + 0.07 * this.ic.powerFrac;
      var tAvg = this.ic.id === 'cold_shutdown' ? 60 : (this.ic.id === 'hot_zero_power' ? 291.7 : d.tAvgRatedC);
      this._fuelRefCache = tAvg + (d.fuelRatedC - d.tAvgRatedC) * hf;
    }
    return this._fuelRefCache;
  };
  Simulator.prototype._tAvgRefC = function () {
    if (this.ic.id === 'cold_shutdown') return 60;
    if (this.ic.id === 'hot_zero_power') return 291.7;
    return this.def.tAvgRatedC;
  };

  // ---- 操作API (RBMK版と同名を基本とする) ----
  // 棒の操作は、群の切替スイッチで選んだ群(D=制御群 D・S=停止群)に効く
  Simulator.prototype.commandRods = function (target) { if (this.scramActive) return; if (this.n >= 1.03 && this.rodSel !== 'S' && target < this.rodX) { this._event('ROD_BLOCK', '制御棒引抜阻止 (中性子束 高 C-2)'); return; } if (this.rodAuto) { this.rodAuto = false; this._event('ROD_MAN', '制御棒 手動操作 (自動を解除)'); } if (this.rodSel === 'S') this.sbTarget = clamp(target, 0, 1); else this.rodTarget = clamp(target, 0, 1); };
  // delta は step / 228。引抜が負
  Simulator.prototype.moveRods = function (delta) { this.commandRods(this.rodSel === 'S' ? this.sbTarget + delta : this._rodStep(this.rodTarget, delta)); };
  // 今の位置から delta×228 step だけ動かした時の rodX (選んだ群だけ、または重なり運転で動く 1〜2 群の分)
  Simulator.prototype._rodStep = function (x, delta) { var id = this.ic.id; return rodXOf(id, clamp(rodSOf(id, x) - delta * RSTEP * Math.max(1, this._rodMovers(delta > 0).length), 0, 4 * RSTEP)); };
  // 動く群。D 群 (= 制御群) を選んだ時と自動の時は重なり運転、A・B・C を選んだ時はその群だけ
  Simulator.prototype._rodMovers = function (ins) {
    var b = this.banks, one = !this.rodAuto && /^[ABC]$/.test(this.rodSel) ? this.rodSel : null, r = [], i;
    if (one) return (ins ? b[one] > 0 : b[one] < RSTEP) ? [one] : [];
    if (ins) { for (i = 3; i >= 0; i--) { if (i < 3 && b[RBK[i + 1]] > 100) break; if (b[RBK[i]] > 0) r.push(RBK[i]); } }
    else for (i = 0; i < 4; i++) { if (i > 0 && b[RBK[i - 1]] < 128) break; if (b[RBK[i]] < RSTEP) r.push(RBK[i]); }
    return r;
  };
  Simulator.prototype._rodMove = function (h) {
    var d = this.def, b = this.banks, id = this.ic.id;
    if (this.scramActive) {
      RBK.forEach(function (k) { b[k] = Math.max(0, b[k] - RSTEP / d.scramSeconds * h); });
      // 落下中の価値: 棒の先が炉心の上の端にある間は小さく、中央を通る所で大きく入る (棒の順番に引く時の換算を使うと、落ち始めの 0.1 秒で半分効いてしまう)
      if (this.scrP == null || this.scrP < 0) { this.scrP = 0; this.scrW = rodWorthFrac(this.rodX); }
      this.scrP = Math.min(1, this.scrP + h / d.scramSeconds);
      this.rodX = rodWorthInv(this.scrW + (1 - this.scrW) * rodWorthFrac(this.scrP)); return;
    } else {
      this.scrP = -1;
      var ds = rodSOf(id, this.rodTarget) - (b.A + b.B + b.C + b.D);   // 残り [step]。正 = 引抜
      if (Math.abs(ds) < 1e-3) { this.rodX = rodXOf(id, b.A + b.B + b.C + b.D); return; }
      var mv = this._rodMovers(ds < 0); if (!mv.length) { this.rodTarget = this.rodX; return; }
      var st = Math.min(Math.abs(ds) / mv.length, d.rodSpeedPerSec * RSTEP * h) * (ds > 0 ? 1 : -1);
      mv.forEach(function (k) { b[k] = clamp(b[k] + st, 0, RSTEP); });
    }
    this.rodX = rodXOf(id, b.A + b.B + b.C + b.D);
  };
  Simulator.prototype.stopRods = function () { this.rodTarget = this.rodX; this.sbTarget = this.sbX; };
  Simulator.prototype.selectRodGroup = function (g) { this.rodSel = /^[SABC]$/.test(g) ? g : 'D'; this.stopRods(); };   // 切り替えると動いている棒は止まる
  Simulator.prototype.az5 = function () { // PWRではスクラム (制御棒重力落下)
    if (!this.scramActive) this._event('SCRAM', 'スクラム: 全制御棒落下挿入');
    this.scramActive = true; this.scramLatched = true;
    // 原子炉トリップ→タービントリップのインターロック (実機PWRの標準連動)
    if (!this.turbineTripped) { this.turbineTripped = true; this._event('TURBINE_TRIP', '原子炉トリップに伴うタービントリップ'); }
  };
  Simulator.prototype.resetAZ = function () { this.scramActive = false; this.scramLatched = false; this.rodTarget = this.rodX; this.sbTarget = this.sbX; this._event('SCRAM_RESET', 'スクラム リセット'); };
  Simulator.prototype.setPumpsRunning = function (count) { // 故障で止まった RCP は、故障が直るまで起動できない
    this.pumpsCommanded = clamp(Math.round(count), 0, 4 - this._rcpTripCount());
  };
  Simulator.prototype._rcpTripCount = function () { var n = 0; if (this.rcpTrip) for (var i = 0; i < 4; i++) if (this.rcpTrip[i]) n++; return n; };
  Simulator.prototype._rcpRunning = function () { return clamp(this.pumpsCommanded, 0, 4); };
  Simulator.prototype.setTurbineValve = function (v) { this.turbineValve = clamp(v, 0, 1); };
  Simulator.prototype.tripTurbine = function () {
    this.tgRoll = false;
    if (this.breakerClosed) { this.breakerClosed = false; this._event('BRK_OPEN', '発電機遮断器 開 (タービントリップ)'); }
    if (!this.turbineTripped) {
      this.turbineTripped = true; this._event('TURBINE_TRIP', 'タービントリップ');
      // 実機PWRでは定格の約10%超でのタービントリップは原子炉トリップを伴う
      if (this.n > 0.10 && !this.scramActive) { this._event('REACTOR_TRIP_ON_TURBINE_TRIP', 'タービントリップに伴う原子炉トリップ'); this.az5(); }
    }
  };
  Simulator.prototype.resetTurbine = function () {
    if (this.scramActive) { this._event('IL_FAIL', 'タービン復帰不可: 原子炉トリップ中'); return false; }
    if (!this.turbineTripped && (this.tgRoll || this.breakerClosed)) return false;
    // リセットすると速度制御で定格回転まで昇速する (遮断器は開いたまま。並列は closeBreaker)。負荷の基準は 0 から
    this.turbineTripped = false; this.tgRoll = true; this.turbineValve = 0;
    this._event('TURBINE_RESET', 'タービン リセット・昇速');
    return true;
  };
  // 発電機の遮断器を入れる (並列)。定格回転 (±0.5%) に達していないと入らない。並列した後、運転員がガバナ弁を開けて負荷を取る
  Simulator.prototype.closeBreaker = function () {
    if (this.breakerClosed) return false;
    if (this.turbineTripped || !this.tgRoll) { this._event('IL_FAIL', '並列不可: タービンが回っていない'); return false; }
    if (Math.abs(this.tgSpeedFrac - 1) > 0.005) { this._event('IL_FAIL', '並列不可: 回転数が定格に達していない'); return false; }
    this.breakerClosed = true;
    this._event('SYNC', '発電機並列');
    return true;
  };
  // 発電機の遮断器を開く (解列)。負荷を持ったまま (定格の 5% 超) 開くと負荷遮断で、発電機の保護がタービンをトリップする。
  // 負荷を下げてから開けば、タービンは速度制御で定格回転のまま回り続ける
  Simulator.prototype.openBreaker = function () {
    if (!this.breakerClosed) return false;
    var mw = this.electricMW;
    this.breakerClosed = false; this._event('BRK_OPEN', '発電機解列 (遮断器 開)');
    if (mw > 0.05 * this.def.ratedElectricMW) this.tripTurbine();
    return true;
  };
  Simulator.prototype.setGridDemandMW = function (mw) { this.gridDemandMW = Math.max(0, mw); };
  /* SG の満水 (2026-12-22)。水位計の上の端 (定格保有水量の 150%) まで来ると、水は湿分分離器を越えて主蒸気管へ入る。
     主蒸気管 (隔離弁まで 4 本、内径 約 0.7 m × 約 60 m) に入る水は約 70 t (推定)。それも一杯になると、入れた分だけ逃がし弁・安全弁から水のまま吹き出す。
     主蒸気管に水があると、そこから蒸気を取るタービン動補助給水ポンプは止まる。水位が下がれば水は SG へ戻る。前は 150% で水が消えていた */
  var MSL_WATER_MAX = 70000;
  Simulator.prototype._sgOverfill = function (h, mdotSteam) {
    var cap = 1.5 * this.def.sgInventoryRatedKg, w0 = this.mslWaterKg || 0, w = w0, over = this.sgMassKg - cap;
    this.sgSpillKgS = 0;
    if (over > 0) { w += over; this.sgMassKg = cap; }
    else if (w > 0) { var back = Math.min(w, -over); w -= back; this.sgMassKg += back; }
    if (w > MSL_WATER_MAX) { this.sgSpillKgS = (w - MSL_WATER_MAX) / h; this.sgSpillKg = (this.sgSpillKg || 0) + w - MSL_WATER_MAX; w = MSL_WATER_MAX; }
    this.sgMassKg = Math.max(0, this.sgMassKg); this.mslWaterKg = w;
    if (w > 500 && !this._mslMsg) { this._mslMsg = true; this._event('SG_OVERFILL', 'SG 満水: 主蒸気管に水が流入'); }
    if (this.sgSpillKgS > 0 && !this._spillMsg) { this._spillMsg = true; this._event('SG_SPILL', '主蒸気管 満水: 主蒸気逃がし弁・安全弁から水が噴出'); }
    if (w === 0) { this._mslMsg = false; this._spillMsg = false; }
    if (w > 0.2 * MSL_WATER_MAX && !this.afwTsWet && this.pvF('afwTs') > 0.05) { this.afwTsWet = true; this._event('AFW_TD_WET', 'タービン動補助給水ポンプ 停止 (駆動蒸気に水が混入)'); }
    if (this.afwTsWet && w === 0 && this.pvF('afwTs') < 0.05) this.afwTsWet = false;   // 水が抜けて、蒸気入口弁を閉めて掛け直すと使える
  };
  Simulator.prototype.setFeedAuto = function (on) { if (this.feedAuto && !on) this.mfwSetFrac = this.mfwFlowFrac != null ? this.mfwFlowFrac : this.feedFlowFrac; this.feedAuto = !!on; };
  Simulator.prototype.setFeedFlow = function (frac) { this.mfwSetFrac = this.feedFlowFrac = clamp(frac, 0, 1.3); this.feedAuto = false; };
  /* 主操作盤の機器操作 (2026-12-09 監査で表示だけだったボタンを実働化) */
  Simulator.prototype.startMfw = function (i) { if (this.mfwCmd[i]) return false; if (this.mfwBroken && this.mfwBroken[i]) { this._event('IL_FAIL', '主給水ポンプ MFP-' + 'AB'[i] + ' は破損中'); return false; } if (this.p14) { this._event('IL_FAIL', '主給水ポンプ 起動不可: SG 水位異常高 (P-14)'); return false; } this.mfwCmd[i] = true; this._event('MFW_START', '主給水ポンプ MFP-' + 'AB'[i] + ' 起動'); return true; };
  Simulator.prototype.stopMfw = function (i) { if (!this.mfwCmd[i]) return false; this.mfwCmd[i] = false; this._event('MFW_STOP', '主給水ポンプ MFP-' + 'AB'[i] + ' 停止'); return true; };
  Simulator.prototype.startAfw = function (i) { this.afwLatch[i] = true; if (this.afwCmd[i]) return false; this.afwCmd[i] = true; this._event('AFW_MAN_START', '補助給水ポンプ AFW-' + 'AB'[i] + ' 手動起動'); return true; };
  Simulator.prototype.stopAfw = function (i) { this.afwLatch[i] = false; if (!this.afwCmd[i]) return false; this.afwCmd[i] = false; this._event('AFW_MAN_STOP', '補助給水ポンプ AFW-' + 'AB'[i] + ' 手動停止'); return true; };
  Simulator.prototype.setChgPump = function (on) { on = !!on; if (this.chgPumpOn === on) return false; this.chgPumpOn = on; this._event(on ? 'CHG_ON' : 'CHG_OFF', '充てんポンプ ' + (on ? '起動' : '停止')); return true; };
  Simulator.prototype.setLtdOpen = function (open) { open = !!open; if (this.ltdOpen === open) return false; this.ltdOpen = open; this._event(open ? 'LTD_OPEN' : 'LTD_CLOSE', '抽出弁 ' + (open ? '開' : '閉')); return true; };
  Simulator.prototype.setHeaterMan = function (v) { this.htrMan = v; this._event('HTR_MAN', '加圧器ヒータ 手動 ' + (v < 0 ? '自動' : v ? '入' : '切')); return true; };
  Simulator.prototype.setSprayMan = function (v) { this.sprMan = v; this._event('SPR_MAN', '加圧器スプレイ 手動 ' + (v < 0 ? '自動' : v ? '開' : '閉')); return true; };
  Simulator.prototype.setRodAuto = function (on) { on = !!on; if (this.rodAuto === on) return false; this.rodAuto = on; this._event(on ? 'ROD_AUTO' : 'ROD_MAN', '制御棒 ' + (on ? '自動' : '手動')); return true; };
  Simulator.prototype.setMsvOpen = function (open) { open = !!open; if (this.msvOpen === open) return false; this.msvOpen = open; this._event(open ? 'MSV_OPEN' : 'MSV_CLOSE', '主蒸気弁 ' + (open ? '開' : '閉')); return true; };
  Simulator.prototype.setBpvMan = function (v) { this.bpvMan = v; this._event('BPV_MAN', '蒸気ダンプ弁 手動 ' + (v < 0 ? '自動' : Math.round(v * 100) + '%')); return true; };
  Simulator.prototype.startSafety = function (sys) {
    if (sys === 'si') { if (this.siCmd) return false; this.siCmd = true; this._event('SI_START', '安全注入ポンプ 手動起動'); return true; }
    if (sys === 'rhr') {
      if (this.rhrCmd) return false;
      if (this.tAvgC > 200) { this._event('IL_FAIL', '余熱除去起動不可: 一次系温度高 (切替条件は 200℃ 以下)'); return false; }
      if (this.primaryPressureMPa > RHR_PMAX) { this._event('IL_FAIL', '余熱除去起動不可: 一次系圧力高 (入口弁の条件は 2.8 MPa 以下)'); return false; }   // 実機の入口弁のインターロック 425 psig
      this.rhrCmd = true; this._event('RHR_START', '余熱除去ポンプ 手動起動'); return true;
    }
    if (sys === 'cvs') { if (this.cvsCmd) return false; this.cvsCmd = true; this._event('CVS_START', '格納容器スプレイポンプ 手動起動'); return true; }
    return false;
  };
  Simulator.prototype.setSiBlock = function (on) {
    if (on && this.primaryPressureMPa > 13.8) return false;
    if (this.siBlock !== !!on) { this.siBlock = !!on; this._event(on ? 'SI_BLOCK' : 'SI_UNBLOCK', '圧力低 安全注入 ' + (on ? '阻止' : '阻止 解除')); }
    return true;
  };
  Simulator.prototype.stopSafety = function (sys) {
    if (sys === 'si') { if (!this.siCmd) return false; this.siCmd = false; this._event('SI_STOP', '安全注入ポンプ 停止'); return true; }
    if (sys === 'rhr') { if (!this.rhrCmd) return false; this.rhrCmd = false; this._event('RHR_STOP', '余熱除去ポンプ 停止'); return true; }
    if (sys === 'cvs') { if (!this.cvsCmd) return false; this.cvsCmd = false; this._event('CVS_STOP', '格納容器スプレイポンプ 停止'); return true; }
    return false;
  };
  Simulator.prototype.setBoronMode = function (mode, ratePpmPerMin) { // 'none'|'dilute'|'borate'
    this.boronMode = mode; if (ratePpmPerMin) this.boronRatePpmPerMin = Math.abs(ratePpmPerMin);
  };
  Simulator.prototype.setExternalReactivityPcm = function (pcm) { this.externalPcm = pcm; };
  Simulator.prototype.setFeedbackEnabled = function (on) { this.feedbackEnabled = !!on; };
  Simulator.prototype._event = function (type, msg) { this.events.push({ t: this.t, type: type, msg: msg }); if (this.events.length > 500) this.events.shift(); };
  Simulator.prototype._alarm = function (id, active, msg) {
    var has = this.alarms.some(function (a) { return a.id === id; });
    if (active && !has) { this.alarms.push({ id: id, msg: msg, since: this.t }); this._event('ALARM', msg); }
    if (!active && has) this.alarms = this.alarms.filter(function (a) { return a.id !== id; });
  };

  // ---- SG ごとの圧力 [MPa] ----
  //   主蒸気隔離弁 MSIV が開いている SG は、母管でつながっていて同じ圧力。閉じた SG は、一次系に温められて上がり (時定数 5 分)、
  //   一次系を冷やしても保有水が多いのでゆっくりしか下がらない (時定数 3 時間)。逃がし弁が開いていれば、出た蒸気の分だけ下がる。
  Simulator.prototype._sgP4Step = function (h, brk) {
    var d = this.def, P = this.sgP4, s = this, op = 0, k, pHead = this.sgPressureMPa;
    if (!P) P = this.sgP4 = [pHead, pHead, pHead, pHead];
    for (k = 1; k <= 4; k++) if (this.pvF('msiv' + k) >= 0.1) op++;
    var pSat = saturationPressureMPa(this.tAvgC + 273.15);
    for (k = 0; k < 4; k++) {
      var iso = s.pvF('msiv' + (k + 1)) < 0.1 && (op > 0 || brk === k + 1);
      if (!iso) { P[k] = pHead; continue; }
      var dR = Math.max(pSat, pHead) - P[k];
      P[k] += dR * (1 - Math.exp(-h / (dR > 0 ? 300 : 10800))) + (brk === k + 1 ? (this._sgtrPrev || 0) * 1.5e-5 * h : 0);
      var a = (this.arvAuto ? clamp((P[k] - 7.6) / 0.3, 0, 1) : this.arvPos) * this.pvF('arvB' + (k + 1)), ts = saturationTempC(Math.max(P[k], 0.1));
      P[k] -= a * 0.10 * d.mdotSteamRatedKgS * clamp(P[k] / d.sgPressureRatedMPa, 0, 1.4) * (hgSatKJkg(ts) - hfSatKJkg(ts)) / 1000 / (d.sgHeatCapMJperK / 4) * satSlopeMPaPerK(ts) * h;
      P[k] = clamp(P[k], 0.1, 8.5);
    }
  };

  // ---- 1サブステップ ----
  Simulator.prototype._substep = function (h) {
    var d = this.def;
    this.t += h;
    this._pvStep(h);
    // 制御棒移動
    var speed = this.scramActive ? (1 / d.scramSeconds) : d.rodSpeedPerSec;
    this._rodMove(h);
    var sg = this.scramActive ? 1 : this.sbTarget;   // 停止群もトリップで落ちる
    this.sbX = clamp(this.sbX + clamp(sg - this.sbX, -speed * h, speed * h), 0, 1);
    // 故障: 弁の固着 (指令は効かず、その開度のまま)
    var tvStuck = this._fv('valve.turbineStuck');
    if (tvStuck != null && !this.turbineTripped) this.turbineValve = tvStuck;
    // ポンプ流量 (一次遅れ, 停止側コーストダウンを長く)。故障で止まった RCP は指令に関係なく止まる
    this.pumpsRunningEff = this._rcpRunning();
    var pumpTarget = Math.max(this.pumpsRunningEff - this._fsumT('pump.degrade', null) - this._fsumT('pump.degrade', 'rcp'), 0) / 4;
    // 止める側は、はずみ車付きの RCP の惰性(流量 ≒ 1/(1+t/12s)。約 12 秒で半分、30 秒で約 3 割)
    if (pumpTarget < this.flowFrac) this.flowFrac -= (this.flowFrac - pumpTarget) * Math.min(1, this.flowFrac / 12 * h);
    else this.flowFrac += (pumpTarget - this.flowFrac) * (1 - Math.exp(-h / 4));
    this.flowFrac = Math.max(this.flowFrac, 0.03); // 自然循環残留
    // ホウ素: 質量収支 dC/dt = (W/M)(Cin - C)。希釈 Cin=0 / 濃縮 Cin=4000ppm。
    // 指定レートは「その濃度変化率を生む makeup 流量」に換算して解く (遅い応答)。
    var chgR = RF(this, 'chgPumpOn'), cvF = this.pvF('chg') * this.pvF('ltd') * chgR * (this.ltdOpen ? 1 : 0);   // 補給は充てん、抜き出しは抽出の配管を通る: どちらかを隔離すると濃度は変えられない。主操作盤の充てんポンプ・抽出弁も直列に入る
    if (this.boronMode === 'dilute') {
      var wOverM = (this.boronRatePpmPerMin / 60) / Math.max(this.boronPpm, 1);
      this.boronPpm += wOverM * (0 - this.boronPpm) * h * cvF;
    } else if (this.boronMode === 'borate') {
      var w2 = (this.boronRatePpmPerMin / 60) / Math.max(4000 - this.boronPpm, 1);
      this.boronPpm += w2 * (4000 - this.boronPpm) * h * cvF;
    }
    // 故障: 意図しない希釈 (補給水の弁の漏れ等)。value = 1000ppm の時の希釈の速さ [ppm/min]。濃度に比例して効く
    var bDil = this._fsum('boron.dilution');
    if (bDil > 0) this.boronPpm -= bDil / 60 / 1000 * this.boronPpm * h;
    this.boronPpm = clamp(this.boronPpm, 0, 4000);
    // 炉動特性 (陰的積分)
    var rb = this._reactivityBreakdown();
    var rho = rb.totalPcm * 1e-5;
    var y = [this.n, this.C[0], this.C[1], this.C[2], this.C[3], this.C[4], this.C[5]];
    var srcN = (this.ic.id === 'cold_shutdown') ? 2e-6 : 0; // 低温停止時の起動用中性子源
    var out = solveKineticsBE(y, rho, h, d.generationTime, srcN);
    this.n = clamp(out[0], 1e-12, 50);
    for (var i = 0; i < 6; i++) this.C[i] = Math.max(out[i + 1], 0);
    this.maxPowerFrac = Math.max(this.maxPowerFrac, this.n);
    // 崩壊熱群
    for (var k = 0; k < DECAY_GROUPS.length; k++) {
      var g = DECAY_GROUPS[k];
      this.decay[k] += (g.frac * this.n - this.decay[k]) * (1 - Math.exp(-g.lambda * h)) / 1; // 厳密解 (線形)
      // 注: 上式は (目標-現在)*(1-exp) の一次遅れ厳密積分
    }
    var heatFrac = this._heatFrac();
    var powerMW = heatFrac * d.ratedThermalMW;
    // 燃料温度: MC dTf/dt = P - UA(Tf - Tavg)
    var qFC = d.uaFuelCoolantMWperK * (this.fuelTempC - this.tAvgC);
    this.fuelTempC += (powerMW - qFC) / d.fuelHeatCapMJperK * h;
    // 炉心が露出した所の燃料 (coreCover は下の沸騰の計算で決める。ふだんは 1): 崩壊熱で温まり、蒸気でわずかに冷える (水の 0.3%。推定)。
    // 水に浸かれば約 1 分で元の温度へ冷える
    if (this.coreCover < 1) this.fuelDryC = Math.max(this.fuelDryC || 0, this.fuelTempC) + (powerMW - 0.003 * d.uaFuelCoolantMWperK * Math.max((this.fuelDryC || this.fuelTempC) - this.tAvgC, 0)) / d.fuelHeatCapMJperK * h;
    else if (this.fuelDryC != null) { this.fuelDryC += (this.fuelTempC - this.fuelDryC) * (1 - Math.exp(-h / 60)); if (this.fuelDryC - this.fuelTempC < 1) this.fuelDryC = null; }
    // SG伝熱: Q = UA × 対数平均温度差 (一次入口/出口は現在の発熱と流量から推定)
    var tSatSG = saturationTempC(this.sgPressureMPa), tSecSG = tSatSG - this.sgSubK;
    // 高温側と低温側の差は、燃料から冷却材へ移る熱で決まる (中性子束が落ちても、燃料に残った熱の分だけ遅れて縮む)
    var dTcore = (d.tHotRatedC - d.tColdRatedC) * Math.max(qFC, 0) / d.ratedThermalMW / Math.max(this.flowFrac, 0.15);
    var thotSG = this.tAvgC + dTcore / 2, tcoldSG = this.tAvgC - dTcore / 2;
    var dd1 = thotSG - tSecSG, dd2 = tcoldSG - tSecSG, lmtdSG;
    if (dd1 > 0.5 && dd2 > 0.5) lmtdSG = (dd1 - dd2) / Math.log(dd1 / dd2);
    else lmtdSG = this.tAvgC - tSecSG;
    if (lmtdSG > 0) this.sgLinked = true;
    // 低温停止中 (一次温度 <= SG飽和温度) のみ逆伝熱を遮断し、昇温して tAvg > tSatSG になれば自然にSGを加熱・昇圧する
    // SG の 2 次側の水が尽きると伝熱管が乾き、除熱できなくなる (水量が定格の 15% 未満で比例して下げる。推定)
    var sgWet = clamp(this.sgMassKg / (0.15 * d.sgInventoryRatedKg), 0, 1);
    var qSG = !this.sgLinked ? 0 : d.uaSGMWperK * lmtdSG * (lmtdSG > 0 ? sgWet : 1);
    // 一次冷却材: MC dTavg/dt = Qfc - Qsg
    var cpC = coolantCpKJkgK(this.tAvgC);
    var mcCoolMJperK = d.coolantMassKg * cpC / 1000;
    var tAvgPrev = this.tAvgC;
    // 1 次冷却材ポンプの発熱 (2026-12-19)。NRC Westinghouse Technology Manual 19 章: 冷態からの昇温は崩壊熱と RCP の熱で行い、
    // RCP 4 台で「約 50°F/h」(60→292 ℃ で約 8 時間)。この計算は 1 次系の金属の熱容量を持たず、SG 2 次側の熱容量は高温ほど大きいので、
    // 一定の値では速さが揃わない。60→288 ℃ の所要時間が実機に近い約 10 時間になる実効値 3.5 MW/台 とした
    // (このため昇温の初めは約 49 ℃/h と資料の値より速い。上限の 100°F/h = 55.6 ℃/h 以内)。
    var qPump = 3.5 * (this.pumpsRunningEff || 0);
    // 余熱除去 (2026-12-22 直した)。前は一次系の温度を 45 ℃ へ直接引き下げていて、熱の収支にも加圧器の水位にも入っていなかった。
    // 冷却器の出口弁は、降温が 1 時間 50 ℃ を超えないように絞る。温度が下がると弁は全開になり、降温は除熱の限りで遅くなる
    this.rhrMW = 0;
    var rhrF = RF(this, 'rhrCmd');
    if (rhrF > 0) {
      this.rhrV = clamp(this.rhrV + clamp((RHR_RATE - this.rhrRate) / RHR_RATE * 0.01, -1 / 60, 1 / 60) * h, 0.02, 1);
      this.rhrMW = Math.max(0, rhrF * this.rhrV * RHR_UA * (this.tAvgC - (this.rhrSinkC == null ? 35 : this.rhrSinkC)));
    } else this.rhrV = Math.max(0, this.rhrV - h / 10);
    this.rhrOutletC = this.rhrCmd ? this.tAvgC - this.rhrMW / RHR_WCP : null;
    // 一次系が沸騰している間: 逃がし弁から出る蒸気が持ち去る熱と、冷たい安全注入の水を温める熱
    this.boilMW = 0;
    if (this.rcsVoidM3 > 0) {
      var hfR = hfSatKJkg(this.tAvgC);
      this.boilMW = ((this.porvSteamKgS || 0) * Math.max(hgSatKJkg(this.tAvgC) - hfR, 0) + (this.siKgS || 0) * Math.max(hfR - 150, 0)) / 1000;
    }
    var dTavg = (qFC + qPump - qSG - this.rhrMW - this.boilMW) / mcCoolMJperK * h;
    this.tAvgC += dTavg;
    this.rhrRate += (-dTavg / h - this.rhrRate) * (1 - Math.exp(-h / 60));
    // 低温停止からの昇温時: 一次温度に応じた P-T 曲線に沿って加圧器設定圧を 2.5 → 15.51 MPa へ昇圧する
    // (60℃のまま待機する cold_shutdown 時は tAvg <= 70℃ なので 2.5 MPa 保持が維持される)
    if (this.ic.id === 'cold_shutdown' && this.tAvgC > 70) {
      var ptFrac = smoothstep((this.tAvgC - 70) / 210);
      var pTargetPT = 2.5 + (d.primaryPressureRatedMPa - 2.5) * ptFrac;
      if (pTargetPT > this.primaryPressureSetMPa) this.primaryPressureSetMPa = pTargetPT;
    }
    // ---- 加圧器: 質量・エネルギー収支 (サージ + ヒータ蒸発 - スプレイ凝縮)
    var alphaEff = 0.00075; // 実効体膨張率 (水の圧縮性で割り引いた値, SPEC §4 同定不能係数)
    var surgeM3 = d.rcsVolumeM3 * alphaEff * (this.tAvgC - tAvgPrev); // このステップの流入体積
    // 低温停止からの昇温時は CVCS 抽出系が熱膨張分を抜き出して加圧器水位をプログラム値 (55%) 付近に維持する
    var cvcsLetdownM3 = 0;
    if (this.ic.id === 'cold_shutdown' && this.tAvgC > 70 && this.ltdOpen) {
      cvcsLetdownM3 = (this.pressurizerLevelFrac - 0.55) * d.pressurizerVolumeM3 * (1 - Math.exp(-h / 45));
    }
    var netSurgeM3 = surgeM3 - cvcsLetdownM3;
    // 加圧器の水位制御 (2026-12-22): 水位が 55% より低いと充てん流量を増やす。冷却で一次系の水が縮んだ分は、ここから補われる。
    // 充てんポンプ 1 台 約 150 gpm から、ふだんの充てんとシール注入を引いた余り 約 4 L/s まで
    this.chgExtraLps = chgR * this.pvF('chg') * clamp((0.55 - this.pressurizerLevelFrac) / 0.05, 0, 1) * 4;
    netSurgeM3 += this.chgExtraLps / 1000 * h;
    // SG 伝熱管破断 (SGTR, 故障 sgtr: 値 = 定格の差圧での漏えい量 kg/s。既定 SG-1)。
    //   細管 1 本の両端破断で定格差圧 8.6 MPa のとき約 40 kg/s (NUREG-0909 ギネイ 1982: 約 630 gpm、NUREG/CR-6365)。
    //   漏えいは一次系圧力と破損 SG の圧力の差の平方根に比例。破損 SG を主蒸気隔離弁 MSIV で隔離すると、その SG の圧力は
    //   一次系の温度の飽和圧力へ向かって上がり (主蒸気逃がし弁 7.6〜7.9 MPa で頭打ち)、一次系を減圧すると漏えいが止まる。
    var tubeV = this._fsum ? this._fsum('sgtr') : 0;
    this._sgP4Step(h, tubeV > 0 ? (this.sgtrSG || 1) : 0);
    // 安全注入 (高圧注入ポンプ): 締切圧力 約 17.6 MPa、低圧ほど多く入る (最大 約 45 kg/s)。注入した水は加圧器の蒸気を圧縮する
    var siF = RF(this, 'siCmd');
    this.siKgS = siF * 45 * Math.sqrt(clamp((17.6 - this.primaryPressureMPa) / 17.6, 0, 1));
    netSurgeM3 += this.siKgS / coolantDensityKgM3(this.tAvgC - 10) * h;
    this.sgtrKgS = 0;
    if (tubeV > 0) {
      var rIdx = this.sgtrSG || 1;
      var isoR = this.pvF('msiv' + rIdx) < 0.1;
      this.sgtrPsg = this.sgP4[rIdx - 1];
      this.sgtrKgS = tubeV * Math.sqrt(Math.max(0, this.primaryPressureMPa - this.sgtrPsg) / 8.62);
      this._sgtrPrev = this.sgtrKgS;
      netSurgeM3 -= this.sgtrKgS / coolantDensityKgM3(this.tAvgC) * h;
      this.sgMassKg += this.sgtrKgS * h;
      this.sgtrKg = (this.sgtrKg || 0) + this.sgtrKgS * h;
      // 破損 SG の水位の上がり分 (他の SG との差)。隔離していなければ給水制御が絞って少しずつ戻る
      var isoF = isoR && this.pvF('fiv' + rIdx) < 0.1;
      this.sgtrBias = (this.sgtrBias || 0) + this.sgtrKgS * 0.75 * h / (d.sgInventoryRatedKg / 4);
      if (!isoF) this.sgtrBias *= Math.exp(-h / 900);
      this.sgtrBias = clamp(this.sgtrBias, 0, 0.6);
    } else { this.sgtrPsg = null; this._sgtrPrev = 0; this.sgtrBias = (this.sgtrBias || 0) * Math.exp(-h / 900); }
    var vSteam = d.pressurizerVolumeM3 * (1 - this.pressurizerLevelFrac);
    var pSet = this.primaryPressureSetMPa;
    var pCtl = this._fInd('pressure', this.primaryPressureMPa); // 圧力制御は制御用の圧力計の指示で動く
    this.pzrHeaterFrac = clamp((pSet - pCtl) * 2.0, 0, 1);
    this.pzrSprayFrac = clamp((pCtl - (pSet + 0.07)) * 3.0, 0, 1);
    if (this.htrMan >= 0) this.pzrHeaterFrac = this.htrMan;   // 主操作盤の手動指定が自動制御に優先する
    // 手動の時もスプレイ弁は 5 秒で全開⇔全閉(押した瞬間に開ききらない)
    if (this.sprMan >= 0) { var spP = this.sprPos == null ? 0 : this.sprPos; this.pzrSprayFrac = spP + clamp(this.sprMan - spP, -h / 5, h / 5); }
    this.sprPos = this.pzrSprayFrac;
    if (this.pressurizerLevelFrac < 0.17) this.pzrHeaterFrac = 0;   // 加圧器水位低 17%: ヒータ遮断 (ヒータの露出・焼損防止。Westinghouse 標準)
    var hfgPzr = Math.max(hgSatKJkg(saturationTempC(this.primaryPressureMPa)) - hfSatKJkg(saturationTempC(this.primaryPressureMPa)), 800);
    // ヒータ (最大1.8MW) による蒸発で生じる蒸気体積 [m3]: mdot=Q/hfg, 蒸気密度は約65kg/m3 (15.5MPa飽和)
    var evapM3 = (this.pzrHeaterFrac * 1800 / hfgPzr) / 65 * h;
    var sprayCondM3 = this.pzrSprayFrac * 0.004 * h; // スプレイ凝縮による蒸気体積減少 [m3]
    var dVSteam = -netSurgeM3 - evapM3 + sprayCondM3;
    // 蒸気を多方圧縮とみなし dP/P = -1.25 dV/V
    this.primaryPressureMPa += -1.25 * this.primaryPressureMPa * (dVSteam / Math.max(vSteam, 5)) ;
    // 圧力の緩和項: 安全弁/漏えい等の未モデル化分の弱い復帰 (定格近傍のみ, 係数はSPEC明記)
    var relaxRate = (this.ic.id === 'cold_shutdown' && this.tAvgC > 70) ? (1 - Math.exp(-h / 180)) : (1 - Math.exp(-h / 3600)) * 0.15;
    this.primaryPressureMPa += (pSet - this.primaryPressureMPa) * relaxRate * (this.scramActive ? 0 : 1);
    // 加圧器逃がし弁 (PORV ×2): 16.1 MPa で自動で開き 15.9 MPa で閉じる。手で開けることもできる。元弁 (電動) を閉じると流れない。
    // 1 弁 (元弁 全開) で約 0.06 MPa/s 下げる。流れ出た分 (逃がしタンクへ) だけ加圧器の水位も下がる
    if (this.primaryPressureMPa > 16.1) this.porvAutoOpen = true; else if (this.primaryPressureMPa < 15.9) this.porvAutoOpen = false;
    var porvFlow = 0;
    for (var pk = 1; pk <= 2; pk++) porvFlow += Math.max(this.porvAutoOpen ? 1 : 0, this.pvPos('porv' + pk), this._porvStuck(pk) ? 1 : 0) * this.pvF('porvB' + pk);
    this.porvFlow = porvFlow;
    if (porvFlow > 0) this.primaryPressureMPa -= 0.06 * porvFlow * clamp(this.primaryPressureMPa / 15.5, 0, 1.2) * h;
    this.primaryPressureMPa = clamp(this.primaryPressureMPa, 0.1, 19.0);
    // 一次系の沸騰 (TMI 型の小破断。2026-12-23)。圧力が高温側の飽和圧力まで下がると、ループの中で水が蒸気になり、圧力はそこで止まる。
    // 蒸気が押しのけた水は加圧器へ入るので、一次系の水が減っているのに加圧器の水位は上がる (NUREG-0600・Kemeny 報告の TMI-2 と同じ動き)。
    // 圧力が飽和より高くなろうとする間は、逆に蒸気がつぶれて加圧器の水位が下がる。
    //   逃がし弁 1 弁 全開: 蒸気 210,000 lb/h = 26.5 kg/s (15.5 MPa。NRC Westinghouse Technology Manual)、圧力に比例。
    //   加圧器が満水になると水が出る。その質量流量は蒸気の 1.8 倍とした (推定)
    var pSatHot = saturationPressureMPa(this.tAvgC + dTcore / 2 + 273.15), solid = this.pressurizerLevelFrac >= 0.949;
    var porvKgS = porvFlow * 26.5 * this.primaryPressureMPa / 15.5 * (solid ? 1.8 : 1), rhoL = coolantDensityKgM3(this.tAvgC), dVoid = 0;
    this.porvKgS = porvKgS; this.porvSteamKgS = solid ? 0 : porvKgS;
    if (this.rcsVoidM3 > 0 || (this.primaryPressureMPa < pSatHot && this.tAvgC > 100)) {
      if (solid) dVoid = porvKgS / rhoL * h - netSurgeM3;   // 満水: 出た水と入った水の差が、そのまま蒸気の量になる
      else dVoid = (pSatHot - this.primaryPressureMPa) / (1.25 * pSatHot) * Math.max(vSteam, 5);
      dVoid = clamp(dVoid, -this.rcsVoidM3, 0.5 * h);
      this.rcsVoidM3 = Math.min(this.rcsVoidM3 + dVoid, d.rcsVolumeM3);
      if (this.rcsVoidM3 > 0) this.primaryPressureMPa = pSatHot;
    }
    // 原子炉容器の水位: 蒸気は高い所 (SG の伝熱管・上部ヘッド) から順にたまる。蒸気の割合と水位の対応は推定。炉心の上端 60%・下端 25%
    var vf = this.rcsVoidM3 / d.rcsVolumeM3;
    this.rvLevelPct = vf < 0.05 ? 100 : vf < 0.45 ? 100 - (vf - 0.05) / 0.40 * 25 : vf < 0.55 ? 75 - (vf - 0.45) / 0.10 * 15 : Math.max(0, 60 - (vf - 0.55) / 0.25 * 35);
    // 冷却材ポンプが回っている間は蒸気と水が混ざって流れるので、炉心は冷える (TMI-2 は、ポンプを全部止めた後に露出した)
    this.coreCover = (this.pumpsRunningEff || 0) > 0 && vf < 0.7 ? 1 : clamp((this.rvLevelPct - 25) / 35 * 1.3, 0, 1);
    this.subcoolK = saturationTempC(this.primaryPressureMPa) - (this.tAvgC + dTcore / 2);
    if (this.sgtrKgS > 0 && this.pressurizerLevelFrac <= 0.06) this.primaryPressureMPa = Math.max(this.primaryPressureMPa, saturationPressureMPa(this.tAvgC + 8 + 273.15));   // 加圧器が空になると高温側の飽和圧力で止まる (減圧沸騰)
    // 充てん・抽出の釣り合い (片方を隔離すると、加圧器の水位が少しずつ動く。どちらも全開なら水位制御で釣り合う)
    var cvImb = (chgR * this.pvF('chg') - (this.ltdOpen ? this.pvF('ltd') : 0)) * 3e-5 - porvKgS / rhoL / d.pressurizerVolumeM3;
    this.pressurizerLevelFrac = clamp(this.pressurizerLevelFrac + (netSurgeM3 + dVoid) / d.pressurizerVolumeM3 + cvImb * h, 0.05, 0.95);
    // ---- SG二次側: 質量・エネルギー収支
    // タービンの回転数: 並列中は系統に合わせて定格。解列中は速度制御で昇速 (約 3 分で定格。蒸気圧が定格の 40% 未満では昇速できない)。
    // トリップ・止めた後は惰性で回り下がる (定格から約 17 分)
    var pRatio = this.sgPressureMPa / d.sgPressureRatedMPa, rollAvail = clamp((pRatio - 0.4) / 0.3, 0, 1);
    if (this.breakerClosed) this.tgSpeedFrac = 1;
    else if (!this.turbineTripped && this.tgRoll && rollAvail > 0) this.tgSpeedFrac = Math.min(1, this.tgSpeedFrac + rollAvail * h / 180);
    else this.tgSpeedFrac = Math.max(0, this.tgSpeedFrac - h * (0.0004 + 0.0016 * this.tgSpeedFrac));
    // タービンへの弁の開き: トリップ・負荷遮断は止め弁が 0.3 秒で閉じ、ふだんは油圧の弁で全開まで 4 秒
    var tvDem = this.turbineTripped ? 0.002   // 閉じた弁からの漏れ (圧力に比例。2026-12-19: 低圧で一定量抜けて昇温が止まっていた)
      : this.breakerClosed ? this.turbineValve
      : this.tgRoll && rollAvail > 0 ? 0.02 * clamp((1 - this.tgSpeedFrac) / 0.01, 0, 1) + 0.03 * this.tgSpeedFrac : 0;   // 無負荷で回す蒸気
    this.tvPos = go(this.tvPos, tvDem, 4, this.breakerClosed ? 4 : 0.3, h);
    var mdotTurbine = this.tvPos * d.mdotSteamRatedKgS * clamp(pRatio, 0, 1.25);
    // 蒸気ダンプ: 運転圧力 (IC依存) の+3%で開, 容量は定格蒸気量の60% (タービンを通らない)
    // 無負荷 (7.4 MPa 付近) では逃がし弁 (ARV 7.6 MPa) より先に開かせる。先に ARV が開くと、蒸気が大気へ逃げて復水が減り続ける
    // タービンが止まっている間は無負荷の圧力で保つ (平均温度が無負荷の約 292 ℃ に落ち着く)
    var dumpSet = this.turbineTripped ? 7.48 : Math.min(this.sgSetMPa * 1.03, 7.48);
    var dump = this.sgPressureMPa > dumpSet
      ? Math.min((this.sgPressureMPa - dumpSet) * (dumpSet < 7.48 ? 1500 : 3000), 0.60 * d.mdotSteamRatedKgS) : 0;
    dump = Math.max(dump, (this.dumpTavg || 0) * 0.60 * d.mdotSteamRatedKgS);
    if (this.bpvMan >= 0) dump = this.bpvMan * 0.60 * d.mdotSteamRatedKgS;   // 主操作盤の手動開度 (ダンプ容量比) が自動に優先する
    this.dumpPos = go(this.dumpPos, dump / (0.60 * d.mdotSteamRatedKgS), 3, 5, h); dump = this.dumpPos * 0.60 * d.mdotSteamRatedKgS;   // 弁は全開まで 3 秒 (トリップの時の急開)・全閉まで 5 秒
    // 主蒸気隔離弁 (MSIV、SG ごとに 1 つ)。タービンと復水器ダンプは MSIV の下流、逃がし弁 (ARV) は上流
    var msOpenAvg = (this.pvPos('msiv1') + this.pvPos('msiv2') + this.pvPos('msiv3') + this.pvPos('msiv4')) / 4;
    if (PPV && PPV.stepWarm) {
      var msw = PPV.stepWarm(this, 'ms', h, {
        pUp: this.sgPressureMPa, tSteam: tSatSG,
        byp: this.pvPos('msByp'), drn: this.pvPos('msDrn'), main: msOpenAvg,
        name: '主蒸気管'
      });
      this._alarm('WATER_HAMMER', msw.hammer > 0.2, '主蒸気管 ウォーターハンマー');
    }
    var msF = (this.pvF('msiv1') + this.pvF('msiv2') + this.pvF('msiv3') + this.pvF('msiv4')) / 4 * (this.msvOpen ? 1 : 0);   // 主操作盤の主蒸気弁も直列に入る
    msF *= clamp(1 - this.sgSubK / 0.5, 0, 1);   // 二次側が飽和温度より冷えていれば蒸気は出ない
    mdotTurbine *= msF; dump *= msF;
    // 主蒸気逃がし弁 (ARV ×4。1 台の調節計でまとめて動かす。容量は 1 弁で定格蒸気量の 10%)。自動は 7.6 MPa から 0.3 MPa で全開
    if (this.arvAuto) this.arvPos = clamp((this.sgPressureMPa - 7.6) / 0.3, 0, 1);
    //   元弁 (SG ごと、電動) を閉じると、その SG の逃がし弁からは出ない。主蒸気安全弁 (SG ごと) は 8.4 MPa から開く
    var arv = 0; this.arvP4 = [0, 0, 0, 0];
    for (var ak = 0; ak < 4; ak++) {
      var pk4 = this.sgP4[ak], aPos = this.arvAuto ? clamp((pk4 - 7.6) / 0.3, 0, 1) : this.arvPos;
      this.arvP4[ak] = aPos;
      arv += (this.sgSubK > 0 ? 0 : aPos) * this.pvF('arvB' + (ak + 1)) * 0.10 * d.mdotSteamRatedKgS * clamp(pk4 / d.sgPressureRatedMPa, 0, 1.4);
    }
    if (this.sgPressureMPa > 8.4) arv += clamp((this.sgPressureMPa - 8.4) / 0.4, 0, 1) * d.mdotSteamRatedKgS;
    this.arvFlowFrac = arv / d.mdotSteamRatedKgS;
    var drnM = PPV && PPV.drnFrac && !(this.sgSubK > 0) ? PPV.drnFrac(this, 'msDrn', d.sgPressureRatedMPa) * d.mdotSteamRatedKgS : 0;   // 開いたドレン弁から抜ける蒸気 (戻らない)
    this.drnFlowFrac = drnM / d.mdotSteamRatedKgS;
    var mdotSteam = mdotTurbine + dump + arv + drnM; // SGから出る全蒸気 (収支はこちら)
    this.dumpFrac = dump / d.mdotSteamRatedKgS;
    var mdotFeed;
    if (this.feedAuto) {
      var lvlErr = 1 - this._fInd('sgLevel', this.sgMassKg / d.sgInventoryRatedKg); // 給水制御は SG 水位計の指示で動く
      mdotFeed = clamp(mdotSteam + lvlErr * 0.25 * d.mdotSteamRatedKgS, 0, 1.3 * d.mdotSteamRatedKgS);
    } else mdotFeed = (this.mfwSetFrac != null ? this.mfwSetFrac : this.feedFlowFrac) * d.mdotSteamRatedKgS;   // 手動の弁の位置 (補助給水の分は入れない)
    // 故障: 給水弁の固着 (流量比で固定)・主給水ポンプ停止 (2台×55%)・能力低下
    var fvStuck = this._fv('valve.feedStuck');
    if (fvStuck != null) mdotFeed = fvStuck * d.mdotSteamRatedKgS;
    // 主給水ポンプ 2 台 (各 55%)。吸込弁・吐出弁 (電動) の開き具合で流せる量が決まる。吸込閉キャビ・吐出閉締切(ミニマムフロー弁で回避可)を監視
    if (!this.mfwBroken) this.mfwBroken = [false, false];
    var nTrip = this._fcount('pump.trip', 'feed'), mfwCap = 0;
    if (!this.mfwF) this.mfwF = [null, null];
    this.mfwRun = [this.mfwCmd[0] && !this.mfwBroken[0] && nTrip < 2, this.mfwCmd[1] && !this.mfwBroken[1] && nTrip < 1];
    for (var fk = 1; fk <= 2; fk++) {
      if (PPV && PPV.stepPumpGuard) {
        (function (self, idx) {
          PPV.stepPumpGuard(self, 'mfw' + idx, h, {
            run: self.mfwRun[idx - 1], suct: self.pvPos('fwpS' + idx), disch: self.pvPos('fwpD' + idx),
            minFlow: self.pvPos('mfv' + idx), cavSec: 18, deadSec: 90,
            name: '主給水ポンプ MFP-' + 'AB'[idx - 1],
            onBreak: function () { self.mfwCmd[idx - 1] = false; self.mfwBroken[idx - 1] = true; self.mfwRun[idx - 1] = false; }
          });
        })(this, fk);
      }
      // 送れる量は回転に合わせる。故障・破損で止まった時も、惰性で回り下がる間に減る
      this.mfwF[fk - 1] = go(this.mfwF[fk - 1], this.mfwBroken[fk - 1] || nTrip > 2 - fk ? 0 : RF(this.mfwCmd, fk - 1), 1, 25, h);
      if (this.mfwF[fk - 1] > 0) mfwCap += this.mfwF[fk - 1] * 0.55 * d.mdotSteamRatedKgS * this.pvF('fwpS' + fk) * this.pvF('fwpD' + fk) * (PPV && PPV.mfvF ? PPV.mfvF(this, 'mfv' + fk) : 1);   // ミニマムフロー弁が開いている分は脱気器へ戻る
    }
    if (PPV && PPV.revN) mfwCap = Math.max(0, mfwCap - PPV.revN(this, 'mfw') * 0.55 * d.mdotSteamRatedKgS);
    this._alarm('MFP_DAMAGE', this.mfwBroken[0] || this.mfwBroken[1], '主給水ポンプ 破損');
    // 主給水隔離弁 (SG ごと)
    mfwCap *= (this.pvF('fiv1') + this.pvF('fiv2') + this.pvF('fiv3') + this.pvF('fiv4')) / 4;
    var fCap = this._fv('feed.capacity');
    if (fCap != null) mfwCap = Math.min(mfwCap, fCap * 1.1 * d.mdotSteamRatedKgS);
    mdotFeed = Math.min(mdotFeed, mfwCap);
    var mMfw = mdotFeed; this.mfwFlowFrac = mMfw / d.mdotSteamRatedKgS;
    // 補助給水 (SG 水位異常低で自動起動。定格蒸気量の約 6%)
    // 電動 2 台 (各 25%) とタービン動 1 台 (50%。蒸気入口弁が開いている間だけ回る)。SG ごとの出口弁 (電動) を通る
    // 電動 AFW は手動指令、または自動要求が立っていてラッチが残っている台が回る。タービン動は自動要求に連動
    var afwBus = this.afwBus || [true, true];   // 電動 AFW-A/B は非常用母線 SA/SB から受電 (pwr-bop が設定)
    var afwElecRun = [!!(afwBus[0] && (this.afwCmd[0] || (this.afwOn && this.afwLatch[0]))), !!(afwBus[1] && (this.afwCmd[1] || (this.afwOn && this.afwLatch[1])))];
    this.afwElecRun = afwElecRun;
    // 回り上がり: 電動 5 秒 (止めると惰性で約 8 秒)、タービン動 12 秒
    if (!this.afwF) this.afwF = [null, null, null];
    for (var aj = 0; aj < 2; aj++) this.afwF[aj] = go(this.afwF[aj], afwElecRun[aj] ? 1 : 0, 5, 8.3, h);
    this.afwF[2] = go(this.afwF[2], this.afwOn && !this.dcLost && !this.afwTsWet ? this.pvF('afwTs') * clamp(this.sgPressureMPa / 1.0, 0, 1) : 0, 12, 20, h);
    var afwP = 0.25 * (this.afwF[0] + this.afwF[1]) + 0.5 * this.afwF[2];   // タービン動は直流電源が尽きると制御できない。駆動蒸気に水が混じると止まる
    this.cstF = go(this.cstF, this.cstEmpty ? 0 : 1, 3, 3, h); afwP *= this.cstF;   // 復水貯蔵タンクが空 (pwr-bop が設定)
    if (afwP > 0) {
      // 故障 afw.valveStuck: 補助給水 出口弁 A・C が今の開度より開かない (美浜 3号 2004: 3 台中 2 台が開かなかった)
      var stuckAfw = this._fhas && this._fhas('afw.valveStuck');
      if (stuckAfw && !this._afwStuckPos) this._afwStuckPos = [this.pvF('afwD1'), this.pvF('afwD3')];
      if (!stuckAfw) this._afwStuckPos = null;
      var aD1 = this.pvF('afwD1'), aD3 = this.pvF('afwD3');
      if (this._afwStuckPos) { aD1 = Math.min(aD1, this._afwStuckPos[0]); aD3 = Math.min(aD3, this._afwStuckPos[1]); }
      mdotFeed += 0.06 * d.mdotSteamRatedKgS * afwP * (aD1 + this.pvF('afwD2') + aD3 + this.pvF('afwD4')) / 4;
    }
    var mAfw = mdotFeed - mMfw; this.afwFlowFrac = mAfw / d.mdotSteamRatedKgS;
    this.sgMassKg += (mdotFeed - mdotSteam) * h;
    this._sgOverfill(h, mdotSteam);
    // 圧力変化: (入熱 - 蒸気が持ち出す正味エンタルピー) / (二次側 dU/dP)
    // 収支残差は定義上この式の分子そのものであり、検証では別途インベントリ変化と照合する
    this.massEnergyResidual = 0; // _substep内では収支式をそのまま積分するため残差は数値誤差のみ (testで外部照合)
    // 出ていく蒸気は蒸発熱 (hg − hf) を、入ってくる給水は飽和水になるまでの熱 (hf − 給水のエンタルピー) を奪う。
    // 補助給水は復水貯蔵タンクの冷たい水 (約 30 ℃) なので、入れすぎると一次系まで冷える (2026-12-22。前は補助給水で冷えなかった)
    var hfS = hfSatKJkg(tSatSG);
    var dTsg = (qSG - (mdotSteam * (hgSatKJkg(tSatSG) - hfS) + mMfw * Math.max(0, hfS - d.hFeed) + mAfw * Math.max(0, hfS - 126)) / 1000) / d.sgHeatCapMJperK * h;   // 二次側の温度の変わり分 [K]
    if (this.sgSubK > 0) { this.sgSubK -= dTsg; dTsg = 0; if (this.sgSubK < 0) { dTsg = -this.sgSubK; this.sgSubK = 0; } }
    this.sgPressureMPa += dTsg * satSlopeMPaPerK(tSatSG);
    if (this.sgPressureMPa < SG_P_MIN) { this.sgSubK += (SG_P_MIN - this.sgPressureMPa) / satSlopeMPaPerK(tSatSG); this.sgPressureMPa = SG_P_MIN; }
    this.sgPressureMPa = Math.min(this.sgPressureMPa, 12.0);
    this.steamFlowFrac = mdotTurbine / d.mdotSteamRatedKgS; // タービンへ行く蒸気 (表示・発電用)
    this.feedFlowFrac = mdotFeed / d.mdotSteamRatedKgS;
    // タービン: 電気出力 = タービン蒸気流量比 × 定格 × 部分負荷効率補正 (定格で補正=1, 低負荷で最大-10%)
    var elecTarget = this.turbineTripped || !this.breakerClosed ? 0 : d.ratedElectricMW * clamp(this.steamFlowFrac, 0, 1.1) * (0.90 + 0.10 * clamp(this.steamFlowFrac, 0, 1));
    elecTarget = clamp(elecTarget, 0, d.ratedElectricMW * 1.1);
    this.electricMW += (elecTarget - this.electricMW) * (1 - Math.exp(-h / (this.turbineTripped ? 0.7 : 3)));   // トリップは止め弁が 0.2 秒で閉じ、車室の蒸気だけが残る
    if (!this.breakerClosed) this.electricMW = 0;   // 遮断器が開いていれば系統へは送れない
    // タービンがトリップして遮断器が入ったまま (原子炉トリップから) は、逆電力継電器で 10 秒後に遮断器が開く
    if (this.turbineTripped && this.breakerClosed) { this.revPowerS = (this.revPowerS || 0) + h; if (this.revPowerS > 10) { this.breakerClosed = false; this.electricMW = 0; this._event('BRK_OPEN', '発電機遮断器 開 (逆電力)'); } }
    else this.revPowerS = 0;
    // ---- I/Xe (正規化, 定格平衡=1)
    this.iodine += LAMBDA_I * (this.n - this.iodine) * h;
    var wI = GAMMA_I / (GAMMA_I + GAMMA_XE), wX = GAMMA_XE / (GAMMA_I + GAMMA_XE);
    this.xenon += ((LAMBDA_XE + XE_BURN_RATED) * (wX * this.n + wI * this.iodine) - (LAMBDA_XE + XE_BURN_RATED * this.n) * this.xenon) * h;
    this.iodine = clamp(this.iodine, 0, 30); this.xenon = clamp(this.xenon, 0, 30);
    // ---- Pm/Sm (正規化)
    this.promethium += LAMBDA_PM * (this.n - this.promethium) * h;
    this.samarium += SM_BURN_RATED * (this.promethium - this.n * this.samarium) * h;
    this.promethium = clamp(this.promethium, 0, 30); this.samarium = clamp(this.samarium, 0, 30);
    // ---- アラーム/保護
    this._alarm('PRESS_HIGH', this.primaryPressureMPa > 16.0, '一次系圧力高 (>16.0MPa)');   // 逃がし弁 (16.1 MPa) が開く前に知らせる
    this._alarm('PRESS_LOW', this.primaryPressureMPa < 14.8 && (this.ic.id !== 'cold_shutdown' || this.tAvgC > 270), '一次系圧力低 (<14.8MPa)');
    this._alarm('SG_PRESS_HIGH', this.sgPressureMPa > Math.max(7.6, this.sgSetMPa + 0.25), '蒸気発生器圧力高');
    this._alarm('SG_LEVEL_LOW', this.sgMassKg < 0.75 * d.sgInventoryRatedKg, '蒸気発生器水位低');
    // SG 水位高 (120%) の警報と、水位異常高 P-14 (135%): タービントリップ・主給水ポンプ停止・主給水隔離。タービンへ水を送らないため。
    // Westinghouse 標準は狭域水位 78% で、3 チャンネル中 2 (NRC Westinghouse Technology Manual)。狭域 50% を定格 (100%)、
    // 水位異常低 (狭域 約 17%) を 62% とした目盛りに直して 135% (推定)。補助給水は止めない
    var lvMax = this.sgMassKg / d.sgInventoryRatedKg + (this.sgtrKgS > 0 ? this.sgtrBias || 0 : 0);
    this.sgLevelMaxFrac = lvMax;
    this._alarm('SG_LEVEL_HIGH', lvMax > 1.20, '蒸気発生器水位高');
    if (lvMax > 1.35 && !this.p14 && !this.p14Byp) {
      this.p14 = true;
      this._event('P14', 'SG 水位異常高 (P-14): タービントリップ・主給水隔離');
      if (!this.turbineTripped) this.tripTurbine();
      this.mfwCmd = [false, false];
      for (var fi = 1; fi <= 4; fi++) this.valveCmd('fiv' + fi, false);
    } else if (this.p14 && lvMax < 1.30) this.p14 = false;
    this._alarm('POWER_HIGH', this.n > 1.10, '原子炉出力高 (>110%)');
    this._alarm('FUEL_TEMP_HIGH', this.fuelTempC > 1100, '燃料温度高');
    this._alarm('XE_HIGH', this.xenon > 1.6, 'キセノン蓄積高');
    if (!this.scramActive && (this.primaryPressureMPa > 16.9 || this.n > 1.18 || this.sgPressureMPa > 8.3)) {
      this._event('AUTO_SCRAM', '保護系による自動スクラム');
      this.az5();
    }
    // 加圧器圧力低 (P-7 以上): 原子炉トリップ 13.2 MPa (1,865 psig)。安全注入: 12.6 MPa 以下で自動起動 (1,807 psig 相当)。
    //   手で止めた安全注入は P-11 (13.8 MPa) を超えて戻るまで自動では入り直さない (Westinghouse 標準の設定値、推定を含む)
    if (!this.scramActive && this.n > 0.10 && this.primaryPressureMPa < 13.2) { this._event('AUTO_SCRAM', '加圧器圧力低による自動スクラム (<13.2 MPa)'); this.az5(); }
    var siArmed = this.ic.id !== 'cold_shutdown' || this.tAvgC > 280;
    // 圧力低の安全注入の阻止 (P-11: 13.8 MPa 以下で、計画した減圧の前に手で阻止できる。13.8 MPa を超えると自動で解除)
    if (this.primaryPressureMPa > 13.8) { this.siAutoDone = false; if (this.siBlock) { this.siBlock = false; this._event('SI_UNBLOCK', '圧力低 安全注入の阻止 自動解除 (P-11)'); } }
    if (siArmed && !this.siBlock && this.primaryPressureMPa < 12.6 && !this.siAutoDone) {
      this.siAutoDone = true;
      if (!this.scramActive) { this._event('AUTO_SCRAM', '安全注入信号による自動スクラム'); this.az5(); }
      if (!this.siCmd) { this.siCmd = true; this._event('SI_START', '安全注入 自動起動 (加圧器圧力低 <12.6 MPa)'); }
      if (!this.afwOn) { this.afwOn = true; this.valveCmd('afwTs', true); this._event('AFW_START', '補助給水ポンプ 自動起動 (安全注入信号)'); }
      if (this.mfwCmd[0] || this.mfwCmd[1]) { this.mfwCmd = [false, false]; this._event('FW_ISOL', '主給水隔離 (安全注入信号): 主給水ポンプ 停止'); }
    }
    // 一次冷却材流量低 (P-8 以上は 1 ループ、P-7 以上は 2 ループの流量低でトリップ)
    this._alarm('RCS_FLOW_LOW', this.flowFrac < 0.90 && this.n > 0.10, '一次冷却材流量低');
    if (!this.scramActive && !this.flowByp && ((this.flowFrac < 0.90 && this.n > 0.48) || (this.flowFrac < 0.65 && this.n > 0.10))) {
      this._event('AUTO_SCRAM', '一次冷却材流量低による自動スクラム');
      this.az5();
    }
    // SG 給水<蒸気流量 不一致 + SG 水位低: 自動スクラム (美浜 3号 2004 年はこの信号で原子炉が自動停止。設定値は推定)
    if (!this.scramActive && this.n > 0.10 && this.steamFlowFrac - this.feedFlowFrac > 0.25 && this.sgMassKg < 0.75 * d.sgInventoryRatedKg) {
      this._event('AUTO_SCRAM', 'SG 給水<蒸気流量 不一致 + SG 水位低による自動スクラム'); this.az5();
      // 美浜 3号でもこの停止と同時に電動補助給水ポンプが自動起動した
      if (!this.afwOn) { this.afwOn = true; this.valveCmd('afwTs', true); this._event('AFW_START', '補助給水ポンプ 自動起動'); }
    }
    // SG 水位異常低: 自動スクラムと補助給水の起動
    if (this.ic.id !== 'cold_shutdown' || this.n > 1e-3) this.sgLevelProt = true;   // 冷態停止から始めた時は、出力が 0.1% を超えたら効かせる
    if (this.sgMassKg < 0.62 * d.sgInventoryRatedKg && this.sgLevelProt) {
      if (!this.scramActive) { this._event('AUTO_SCRAM', 'SG 水位異常低による自動スクラム'); this.az5(); }
      if (!this.afwOn) { this.afwOn = true; this.valveCmd('afwTs', true); this._event('AFW_START', '補助給水ポンプ 自動起動'); }
    }
    if (Math.max(this.fuelTempC, this.fuelDryC || 0) > 1600) this.damaged = true;
    // 制御棒自動 (ウェスチングハウス型の Tavg 制御): 平均温度を、タービン負荷で決まる基準温度 Tref に合わせる。
    // Tref = 無負荷 291.7℃ + (定格 304.5 − 291.7) × タービン負荷 (第 1 段圧力の代わりに発電機出力。解列中は 0)。
    // 不感帯 ±0.8℃、速度は温度差に比例して 8〜72 ステップ/分 (228 ステップ = 全ストローク)。系統の需要 (gridDemandMW) は使わない
    var tLoad = this.breakerClosed ? clamp(this.electricMW / d.ratedElectricMW, 0, 1.1) : 0;
    this.tLoadF = this.tLoadF == null ? tLoad : this.tLoadF + (tLoad - this.tLoadF) * (1 - Math.exp(-h / 10));
    this.tRefC = 291.7 + (d.tAvgRatedC - 291.7) * this.tLoadF;
    if (this.rodAuto && !this.scramActive) {
      var eT = this.tAvgC - this.tRefC;
      // 引抜阻止: C-2 (中性子束 103% 以上) と C-5 (タービン負荷 15% 未満) の間は自動では引かない (挿入はする)
      if (eT < 0 && (this.n >= 1.03 || this.tLoadF < 0.15)) eT = 0;
      if (Math.abs(eT) > 0.8) {
        var stepsMin = 8 + 64 * clamp((Math.abs(eT) - 0.8) / 2.5, 0, 1);
        this.rodTarget = this._rodStep(this.rodTarget, (eT > 0 ? 1 : -1) * stepsMin / RSTEP / 60 * h);
      } else this.rodTarget = this.rodX;
    }
    // 安全注入 (手動起動): 加圧器水位を押し上げ、ホウ素濃度を上げる
    this.siFlowTh = 900 * siF;
    if (siF > 0) this.boronPpm = Math.max(this.boronPpm, Math.min(2600, this.boronPpm + 6 * siF * h));
    // 格納容器 (質量・エネルギー収支モデル): 大型ドライ格納容器, 自由体積 V=51000 m3, 空気質量は一定 58400 kg
    // 雰囲気の熱収支 [MW]: 発熱 (機器・配管からの放熱) - ファンクーラ除熱 - スプレイ除熱 - 壁への放熱
    var cvQin = 2.5 + 8.0 * heatFrac;                                    // 発熱 [MW]
    var cvQfc = 0.30 * Math.max(this.cvTempC - 12, 0);                   // ファンクーラ除熱 (常時励磁) [MW]
    var cvsF = RF(this, 'cvsCmd'), cvQsp = cvsF * 1.1 * Math.max(this.cvTempC - 22, 0);  // スプレイ除熱 [MW]
    var cvQw = 0.9 * (this.cvTempC - this.cvWallC);                      // 壁への放熱 [MW] (UA=0.9 MW/K)
    this.cvTempC += (cvQin - cvQfc - cvQsp - cvQw) * h / 95;             // 雰囲気熱容量 C=95 MJ/K
    this.cvWallC += cvQw * h / 60000;                                    // 構造物熱容量 C=60000 MJ/K
    // 蒸気収支 [kg]: 格納容器へ蒸気が入る故障 (LOCA・配管破断・漏えい系) は現行の故障種別
    //   (faults の types) に存在しないため流入は 0。スプレイ中は蒸気が凝縮してサンプへ落ちる (時定数 90 s)
    if (cvsF > 0) this.cvSteamKg *= Math.exp(-h * cvsF / 90);
    // 圧力 [kPa] = 空気分圧 (質量一定・理想気体) + 蒸気分圧 (飽和圧力で頭打ち)
    var cvTk = this.cvTempC + 273.15;                                    // 雰囲気絶対温度 [K]
    var cvPsat = saturationPressureMPa(cvTk) * 1000;                     // 飽和圧力 [kPa] (既存の Wagner 式ヘルパー)
    var cvMSat = cvPsat * 1000 * 51000 / (461.5 * cvTk);                 // 気相にいられる蒸気質量の上限 [kg]
    if (this.cvSteamKg > cvMSat) this.cvSteamKg = cvMSat;                // 余剰は凝縮してサンプへ
    var cvPSteam = this.cvSteamKg * 461.5 * cvTk / 51000 / 1000;         // 蒸気分圧 [kPa] (蒸気の気体定数 R=461.5 J/(kg・K))
    if (cvPSteam > cvPsat) cvPSteam = cvPsat;
    this.cvPressureKPa = 101.3 * (cvTk / 308.15) + cvPSteam;             // 空気分圧 + 蒸気分圧 [kPa]
    this._prevTAvg = this.tAvgC;
  };

  Simulator.prototype.step = function (dtReal, timeScale) {
    var scale = (timeScale === undefined || timeScale === null) ? 1 : timeScale;
    var dtSim = Math.max(0, dtReal) * scale;
    if (dtSim === 0) return this.getState();
    var remaining = dtSim, guard = 0;
    while (remaining > 1e-12 && guard++ < 2000000) {
      var rbPcm = this._reactivityBreakdown().totalPcm;
      var rb = Math.abs(rbPcm);
      var hMax;
      if (rbPcm > 20) {
        hMax = (this.n < 0.005 && rbPcm < 150) ? 0.2 : 0.05;
        if (rbPcm > 400) hMax = 0.005;
        var rhoNow = rbPcm * 1e-5;
        if (rhoNow > this.def.beta) hMax = Math.min(hMax, 0.4 * this.def.generationTime / (rhoNow - this.def.beta));
      } else {
        hMax = this.n < 0.02 ? 1.0 : (rb > 250 || this.scramActive ? 0.05 : 0.2);
      }
      var h = Math.min(hMax, remaining);
      this._substep(h);
      remaining -= h;
    }
    return this.getState();
  };

  Simulator.prototype.getState = function () {
    var d = this.def, rb = this._reactivityBreakdown();
    var heatFrac = this._heatFrac();
    var dT = (d.tHotRatedC - d.tColdRatedC) * Math.max(d.uaFuelCoolantMWperK * (this.fuelTempC - this.tAvgC), 0) / d.ratedThermalMW / Math.max(this.flowFrac, 0.1);
    var tHot = this.tAvgC + dT / 2, tCold = this.tAvgC - dT / 2;
    return {
      t: this.t, plantId: d.id, icId: this.ic.id,
      powerFrac: this.n, coreHeatFrac: Math.max(d.uaFuelCoolantMWperK * (this.fuelTempC - this.tAvgC), 0) / d.ratedThermalMW, thermalFrac: heatFrac, thermalMW: Math.max(d.uaFuelCoolantMWperK * (this.fuelTempC - this.tAvgC), 0),
      electricMW: this.electricMW, gridDemandMW: this.gridDemandMW,
      reactivity: rb,
      rodBanks: { A: this.banks.A, B: this.banks.B, C: this.banks.C, D: this.banks.D },
      rodInsertion: this.rodX, rodTarget: this.rodTarget, shutdownBankInsertion: this.sbX, shutdownBankTarget: this.sbTarget, rodSel: this.rodSel || 'D', azActive: this.scramActive, scramActive: this.scramActive,
      pumpsRunning: this._rcpRunning(), pumpsCommanded: this.pumpsCommanded, rcpTripped: (this.rcpTrip || [false, false, false, false]).slice(), flowFrac: this.flowFrac, afwOn: !!this.afwOn,
      fuelTempC: Math.max(this.fuelTempC, this.fuelDryC || 0), coolantTempC: this.tAvgC, tAvgC: this.tAvgC, tHotC: tHot, tColdC: tCold,
      primaryPressureMPa: this.primaryPressureMPa, drumPressureMPa: this.primaryPressureMPa,
      pressurizerLevelFrac: this.pressurizerLevelFrac, pressurizerHeaterFrac: this.pzrHeaterFrac, pressurizerSprayFrac: this.pzrSprayFrac,
      sgPressureMPa: this.sgPressureMPa, sgTempC: saturationTempC(this.sgPressureMPa),
      sgLevelFrac: this.sgMassKg / d.sgInventoryRatedKg,
      pv: this.pvSnap ? this.pvSnap() : {}, arvAuto: this.arvAuto, arvPos: this.arvPos, arvFlowFrac: this.arvFlowFrac || 0, porvFlow: this.porvFlow || 0, porvAutoOpen: !!this.porvAutoOpen, mfwRun: (this.mfwRun || this.mfwCmd).slice(),
      steamFlowFrac: this.steamFlowFrac, feedFlowFrac: this.feedFlowFrac, mfwF: (this.mfwF || [0, 0]).map(function (x) { return x || 0; }), afwFlowFrac: this.afwFlowFrac || 0, feedAuto: this.feedAuto,
      sgLevelMaxFrac: this.sgLevelMaxFrac != null ? this.sgLevelMaxFrac : this.sgMassKg / d.sgInventoryRatedKg, p14: !!this.p14, mslWaterKg: this.mslWaterKg || 0, sgSpillKgS: this.sgSpillKgS || 0, afwTsWet: !!this.afwTsWet,
      turbineValve: this.turbineValve, turbineTripped: this.turbineTripped, breakerClosed: this.breakerClosed, tgSpeedFrac: this.tgSpeedFrac, tgRoll: this.tgRoll, steamDumpFrac: this.dumpFrac || 0,
      mfwCmd: this.mfwCmd.slice(), afwCmd: this.afwCmd.slice(), afwElecRun: (this.afwElecRun || [false, false]).slice(),
      chgPumpOn: this.chgPumpOn, ltdOpen: this.ltdOpen, htrMan: this.htrMan, sprMan: this.sprMan, rodAuto: this.rodAuto, tRefC: this.tRefC,
      msvOpen: this.msvOpen, bpvMan: this.bpvMan,
      rcsVoidM3: this.rcsVoidM3, rvLevelPct: this.rvLevelPct, coreCover: this.coreCover, subcoolK: this.subcoolK, porvKgS: this.porvKgS, porvStuck: this._porvStuck(1) || this._porvStuck(2),
      siCmd: this.siCmd, rhrCmd: this.rhrCmd, cvsCmd: this.cvsCmd,
      sgtrKgS: this.sgtrKgS || 0, sgtrKg: this.sgtrKg || 0, sgtrSG: this.sgtrSG || 1, sgtrBias: this.sgtrBias || 0, sgtrPsg: this.sgtrPsg == null ? this.sgPressureMPa : this.sgtrPsg, sgP4: this.sgP4.slice(), arvP4: this.arvP4.slice(), siBlock: !!this.siBlock,
      cvTempC: this.cvTempC, cvPressureKPa: this.cvPressureKPa, siFlowTh: this.siFlowTh, rhrOutletC: this.rhrOutletC, rhrMW: this.rhrMW, sgWaterC: saturationTempC(this.sgPressureMPa) - this.sgSubK,
      boronPpm: this.boronPpm, boronMode: this.boronMode,
      iodine: this.iodine, xenon: this.xenon, promethium: this.promethium, samarium: this.samarium,
      decayHeatFrac: heatFrac - 0.93 * this.n, maxPowerFrac: this.maxPowerFrac,
      massEnergyResidualMW: this.massEnergyResidual,
      alarms: this.alarms.slice(), damaged: this.damaged, exploded: false
    };
  };

  Simulator.prototype.syncBanks = function () { this.banks = banksOf(rodSOf(this.ic.id, this.rodX)); };   // 群の位置が入っていない古い保存に使う

  function createSimulator(icId) {
    var ic = INITIAL_CONDITIONS[icId || 'rated'];
    if (!ic) throw new Error('unknown ic: ' + icId);
    return new Simulator(ic);
  }
  // RBMK版と同名の入口も用意する (第1引数に 'pwr' 等が来ても受け付ける)
  var PPV = global.PPValves || (typeof require === 'function' ? require('./pipe-valves.js') : null);
  // 配管操作の盤の弁 (Westinghouse 4 ループ型にならう。NRC Westinghouse Technology Manual 3.2・7.1・7.2・5.8)。秒は全開 ⇔ 全閉の時間
  var msDp = function () { return this._pw && this._pw.ms ? this._pw.ms.dp : 0; };
  var msLock = function (open) {
    if (!open) return null;
    var dp = this._pw && this._pw.ms ? this._pw.ms.dp : 0;
    if (this.sgPressureMPa > 1.0 && dp > 0.5) return '前後差圧 高 (ΔP ' + dp.toFixed(2) + ' MPa — 暖管バイパスで均圧)';
    return null;
  };
  var fivLock = function (open) { return open && this.p14 ? 'P-14 SG 水位異常高 隔離信号中' : null; };
  var PV = {};
  [1, 2, 3, 4].forEach(function (k) {
    PV['arvB' + k] = { open: 20, close: 20, pwr: 'AC', cold: 0, label: 'ARV-' + k + ' 元弁' };
    PV['msiv' + k] = { open: 40, close: 5, pwr: 'IA', fail: 0, cold: 0, label: 'MSIV-' + k, dp: msDp, lock: msLock };
    PV['fiv' + k] = { open: 20, close: 8, pwr: 'IA', fail: 0, cold: 0, label: 'FIV-' + k + ' 主給水隔離弁', lock: fivLock };
    PV['afwD' + k] = { open: 15, close: 15, pwr: 'DC', cold: 0, label: 'AFW-D' + k + ' 出口弁' };
  });
  Object.assign(PV, {
    msByp: { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: '主蒸気 暖管バイパス弁', dp: msDp },
    msDrn: { open: 10, close: 10, def: 0, cold: 0, pwr: 'AC', label: '主蒸気 ドレン弁' },
    fwpS1: { open: 30, close: 30, cold: 0, pwr: 'AC', label: 'MFP-1 吸込弁' },
    fwpS2: { open: 30, close: 30, cold: 0, pwr: 'AC', label: 'MFP-2 吸込弁' },
    fwpD1: { open: 20, close: 20, cold: 0, pwr: 'AC', label: 'MFP-1 吐出弁' },
    fwpD2: { open: 20, close: 20, cold: 0, pwr: 'AC', label: 'MFP-2 吐出弁' },
    fwVent: { open: 10, close: 10, def: 0, cold: 0, pwr: 'AC', label: '給水母管 ベント弁' },
    mfv1: { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: 'MFP-1 ミニマムフロー弁' },
    mfv2: { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: 'MFP-2 ミニマムフロー弁' },
    afwTs: { open: 10, close: 10, def: 0, cold: 0, pwr: 'DC', label: 'TDAFP 蒸気入口弁' },
    porvB1: { open: 10, close: 10, cold: 0, pwr: 'AC', label: 'PORV-1 元弁' },
    porvB2: { open: 10, close: 10, cold: 0, pwr: 'AC', label: 'PORV-2 元弁' },
    porv1: { open: 2, close: 2, def: 0, cold: 0, pwr: 'IA', fail: 0, label: 'PORV-1 加圧器逃がし弁' },
    porv2: { open: 2, close: 2, def: 0, cold: 0, pwr: 'IA', fail: 0, label: 'PORV-2 加圧器逃がし弁' },
    chg: { open: 10, close: 10, cold: 0, pwr: 'AC', label: '充てん隔離弁' },
    ltd: { open: 10, close: 10, cold: 0, pwr: 'AC', label: '抽出隔離弁' }
  });
  PPV.install(Simulator.prototype, PV, {
    acLost: function () { return !!(this.acLost || (this._fhas && this._fhas('grid.loss') && this._fhas('edg.fail'))); },
    dcLost: function () { return !!this.dcLost; },
    iaLost: function () { return !!this.iaLost; }
  });
  // 加圧器逃がし弁の開固着: 弁は開いたままだが、盤の灯・開度は指令 (電磁弁の励磁) で点くので「閉」を示す (TMI-2 と同じ食い違い)
  Simulator.prototype._porvStuck = function (k) { var v = this._fv ? this._fv('valve.porvStuck') : null; return v != null && (+v || 1) === k; };
  Simulator.prototype.setArvAuto = function (on) { this.arvAuto = !!on; };
  Simulator.prototype.setArv = function (v) { this.arvPos = clamp(v, 0, 1); };
  var PPSF = global.PPSFaults || (typeof require === 'function' ? require('./faults.js') : null);
  PPSF.install(Simulator.prototype, {
    channels: { pressure: ['primaryPressureMPa', 'drumPressureMPa'], pzrLevel: ['pressurizerLevelFrac'],
      sgLevel: ['sgLevelFrac'], sgPressure: ['sgPressureMPa'], power: ['powerFrac'], flow: ['flowFrac'],
      coolantTemp: ['tAvgC', 'coolantTempC'], fuelTemp: ['fuelTempC'], boron: ['boronPpm'] },
    capture: {
      'valve.turbineStuck': function () { return this.turbineValve; },
      'valve.feedStuck': function () { return this.feedFlowFrac; }
    },
    onInject: function (e) { // RCP の遮断器が開く: その台が止まり (運転台数が 1 減る)、故障が直るまで起動できない
      var isRcp = e.type === 'rcp.trip' || (e.type === 'pump.trip' && (e.target == null || e.target === 'rcp'));
      if (!isRcp) return;
      if (!this.rcpTrip) this.rcpTrip = [false, false, false, false];
      var k = (+e.value >= 1 && +e.value <= 4) ? +e.value - 1 : (+e.target >= 1 && +e.target <= 4 ? +e.target - 1 : -1);
      if (k < 0 || this.rcpTrip[k]) { k = -1; for (var i = 3; i >= 0; i--) if (!this.rcpTrip[i]) { k = i; break; } }
      if (k < 0) return;
      this.rcpTrip[k] = true; e._idx = k;
      this.pumpsCommanded = Math.max(0, this.pumpsCommanded - 1);
      this._event('RCP_TRIP', 'RCP-' + (k + 1) + ' トリップ');
    },
    onClear: function (e) { if (e._idx != null && this.rcpTrip) this.rcpTrip[e._idx] = false; },
    types: ['sensor', 'pump.trip', 'pump.degrade', 'rcp.trip', 'boron.dilution', 'valve.turbineStuck', 'valve.feedStuck', 'feed.capacity', 'cond.rupture', 'afw.valveStuck', 'grid.loss', 'edg.fail', 'sgtr', 'valve.porvStuck', 'ia.leak', 'ia.comp', 'valve.actuator', 'valve.leak', 'check.stuck', 'valve.sticky', 'valve.stuck']
  });

  function createPWRSimulator(a, b) {
    if (typeof a === 'string' && INITIAL_CONDITIONS[a]) return createSimulator(a);
    if (typeof b === 'string' && INITIAL_CONDITIONS[b]) return createSimulator(b);
    return createSimulator('rated');
  }

  // 数でない設定値 (NaN・無限大) は受け付けない。1 度でも入ると計算の全部が NaN になり、戻せない
  Object.keys(Simulator.prototype).forEach(function (k) {
    var f = Simulator.prototype[k]; if (!/^set|Speed$|^feedPumps$/.test(k) || typeof f !== 'function') return;
    Simulator.prototype[k] = function () { for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'number' && !isFinite(arguments[i])) return false; return f.apply(this, arguments); };
  });

  var api = { createSimulator: createPWRSimulator, createPWRSimulator: createPWRSimulator,
    PLANT_DEFINITION: DEF, INITIAL_CONDITIONS: INITIAL_CONDITIONS, Simulator: Simulator,
    BETA_GROUPS: BETA_GROUPS, BETA_TOTAL: BETA_TOTAL,
    saturationPressureMPa: saturationPressureMPa, saturationTempC: saturationTempC,
    hfSatKJkg: hfSatKJkg, hgSatKJkg: hgSatKJkg,
    coolantDensityKgM3: coolantDensityKgM3, coolantCpKJkgK: coolantCpKJkgK };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PowerPlantSimPWR = api;
})(typeof window !== 'undefined' ? window : globalThis);
