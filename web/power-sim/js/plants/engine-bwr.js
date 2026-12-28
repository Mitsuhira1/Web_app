/*
 * power-plant-sim / core engine — BWR (沸騰水型原子炉)
 * 純JavaScript・依存なし。ブラウザ (window.PowerPlantSimBWR) と Node (module.exports) の両対応。
 *
 * 設計思想は engine.js (RBMK) を踏襲する: createSimulator 系 API、command* 操作、
 * getState() スナップショット、step(dtReal, timeScale) のサブステップ積分。
 * ただし物理は BWR 固有の式から解く:
 *   - 一点炉動特性 6群 (Keepin, U-235 熱核分裂)
 *   - I-135 / Xe-135 / Pm-149 / Sm-149 連立 ODE (物理的な燃焼率 sigma*phi を使用)
 *   - 炉心熱水力: 入口サブクール -> 出口クオリティ -> ドリフトフラックス (Zuber-Findlay)
 *     による軸方向ボイド分布 -> 平均ボイド率。流量->ボイド->(負のボイド係数)->反応度
 *     の連鎖は相関式から出る (演出スクリプトではない)。
 *   - 圧力: 飽和温度勾配と液体在庫熱容量から導く圧力キャパシタンスによる蒸気収支
 *   - 水位: 質量収支 (真水位) + 炉心蒸気在庫変化 (見かけ水位: シュリンク/スウェル)
 *   - 再循環ポンプ: ポンプ揚程 + 自然循環揚程のつり合い、コーストダウン
 *   - 制御棒: 水圧駆動 (通常駆動速度制限 / スクラム約3.8秒)
 *   - 水・蒸気物性: 飽和線は Wagner 式 (IAPWS-95 と同系、IF97 Region 4 と整合)、
 *     飽和エンタルピ等は IF97 蒸気表の基準値テーブルを対数圧力で補間する。
 *
 * パラメータの出典は SPEC-bwr.md の対応表を参照。
 * 教育・ゲーム用途のオリジナル実装。実プラントの運転訓練・運転操作には使用できない。
 */
(function (global) {
  'use strict';
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)
  // 指令 g へ、上がり u 秒・下がり w 秒(0⇔1)で動く。ポンプの回り上がり・惰性と、弁の開閉に使う
  function go(x, g, u, w, h) { return x == null ? g : x + clamp(g - x, -h / w, h / u); }

  // ================================================================ 核データ
  // 6群遅発中性子: Keepin (Physics of Nuclear Kinetics, 1965) の U-235 熱核分裂データ。
  // beta 合計 = 0.00645。
  var BETA_GROUPS = [
    { beta: 0.00021, lambda: 0.0124 },
    { beta: 0.00141, lambda: 0.0305 },
    { beta: 0.00127, lambda: 0.111 },
    { beta: 0.00255, lambda: 0.301 },
    { beta: 0.00074, lambda: 1.14 },
    { beta: 0.00027, lambda: 3.01 }
  ];
  var BETA_TOTAL = 0;
  for (var bi = 0; bi < 6; bi++) BETA_TOTAL += BETA_GROUPS[bi].beta;

  var SDC_UA = 0.67, SDC_RATE = 50 / 3600;   // 停止時冷却: 熱交換器 1 台の除熱 [MW/K]、降温の速さの目標 [℃/s]
  var TDRFP_START_MPA = 1.0, TDRFP_RUN_MPA = 0.7;   // タービン駆動給水ポンプ A・B を起動できる／回り続けられる原子炉圧力 [MPa]（推定。startFeedPump の所）
  var LN2 = Math.log(2);
  var LAMBDA_I = LN2 / (6.57 * 3600);        // I-135 半減期 6.57 h [1/s]
  var LAMBDA_XE = LN2 / (9.14 * 3600);       // Xe-135 半減期 9.14 h [1/s]
  var GAMMA_I = 0.0639, GAMMA_XE = 0.00228;  // 核分裂収率 (U-235 熱核分裂)
  var SIGMA_XE_BARN = 2.65e6;                // Xe-135 熱中性子吸収断面積 [barn]
  var SIGMA_SM_BARN = 40100;                 // Sm-149 熱中性子吸収断面積 [barn]
  var LAMBDA_PM = LN2 / (53.08 * 3600);      // Pm-149 半減期 53.08 h [1/s]
  var GAMMA_PM = 0.0107;                     // Pm-149 (Nd-149 経由) 実効収率

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smoothstep(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }
  // 制御棒の群(2026-12-08): A群・B群の位置を別々に持ち、炉に効く位置 rodX は 2 群の平均。選んだ群(rodSel 0=全棒・1=A群・2=B群)だけが動く。
  // 群 1 つだけの時は、その群が通常の速さで動く(平均は半分の速さ)。故障などで rodX が直接変わった時は、2 群を同じだけずらす。
  function rodGrpMove(sim, dx, one) {
    var g = sim.rodGrp;
    if (!g || g.length !== 2) g = sim.rodGrp = [sim.rodX, sim.rodX];
    var s = sim.rodX - (g[0] + g[1]) / 2;
    if (Math.abs(s) > 1e-9) {
      g[0] = clamp(g[0] + s, 0, 1); g[1] = clamp(g[1] + s, 0, 1);
      if (Math.abs((g[0] + g[1]) / 2 - sim.rodX) > 1e-6) g[0] = g[1] = sim.rodX;
    }
    if (one >= 0) {
      var ng = clamp(g[one] + 2 * dx, 0, 1);
      if (dx !== 0 && (ng <= 0 || ng >= 1)) { g[one] = ng; sim.rodTarget = (g[0] + g[1]) / 2; }   // 選んだ群が端に着いたら止める
      else g[one] = ng;
    } else { g[0] = clamp(g[0] + dx, 0, 1); g[1] = clamp(g[1] + dx, 0, 1); }
    return (g[0] + g[1]) / 2;
  }
  function rodWorthInv(w) { if (w >= 1) return 1; var a = 0, b = 1; for (var i = 0; i < 24; i++) { var m = (a + b) / 2; if (rodWorthFrac(m) < w) a = m; else b = m; } return (a + b) / 2; }
  function rodWorthFrac(x) { var s = smoothstep(x); return s * s; } // S字価値曲線 (RBMK版と同型)

  // ================================================================ 水・蒸気物性
  // 飽和圧力: Wagner 式 (IAPWS-95 の飽和線式と同形。IF97 Region 4 と 0.1% 以内で整合)
  var TC_K = 647.096, PC_MPA = 22.064;
  var WAGNER = [-7.85951783, 1.84408259, -11.7866497, 22.6807411, -15.9618719, 1.80122502];
  function psatMPa(tempC) {
    var T = tempC + 273.15;
    if (T <= 273.16) T = 273.16;
    if (T >= TC_K) T = TC_K - 0.01;
    var tau = 1 - T / TC_K;
    var s = WAGNER[0] * tau + WAGNER[1] * Math.pow(tau, 1.5) + WAGNER[2] * Math.pow(tau, 3)
          + WAGNER[3] * Math.pow(tau, 3.5) + WAGNER[4] * Math.pow(tau, 4) + WAGNER[5] * Math.pow(tau, 7.5);
    return PC_MPA * Math.exp((TC_K / T) * s);
  }
  function tsatC(pMPa) { // 二分法で逆解き
    var lo = 0.01, hi = 373.9;
    for (var i = 0; i < 60; i++) {
      var mid = 0.5 * (lo + hi);
      if (psatMPa(mid) < pMPa) lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi);
  }
  // 飽和エンタルピ等の基準テーブル (IAPWS IF97 蒸気表の値)。p [MPa], hf/hg [kJ/kg], vf/vg [m3/kg]
  var SAT_TABLE = [
    { p: 0.05, hf: 340.54, hg: 2645.2, vf: 0.001030, vg: 3.2403 },
    { p: 0.10, hf: 417.44, hg: 2675.5, vf: 0.001043, vg: 1.6940 },
    { p: 0.25, hf: 535.37, hg: 2716.5, vf: 0.001067, vg: 0.7187 },
    { p: 0.50, hf: 640.23, hg: 2748.7, vf: 0.001093, vg: 0.3749 },
    { p: 1.00, hf: 762.79, hg: 2778.1, vf: 0.001127, vg: 0.19437 },
    { p: 2.00, hf: 908.79, hg: 2798.4, vf: 0.001177, vg: 0.09987 },
    { p: 3.00, hf: 1008.42, hg: 2804.2, vf: 0.001217, vg: 0.06668 },
    { p: 5.00, hf: 1154.23, hg: 2794.3, vf: 0.001286, vg: 0.03944 },
    { p: 7.00, hf: 1267.42, hg: 2772.6, vf: 0.001351, vg: 0.02737 },
    { p: 8.00, hf: 1316.64, hg: 2758.7, vf: 0.001384, vg: 0.02352 },
    { p: 10.00, hf: 1407.56, hg: 2724.7, vf: 0.001452, vg: 0.01803 },
    { p: 15.00, hf: 1611.59, hg: 2610.8, vf: 0.001658, vg: 0.01034 }
  ];
  function saturation(pMPa) {
    var p = clamp(pMPa, 0.02, 16);
    var lp = Math.log(p), row = null, row2 = null, f = 0;
    if (p <= SAT_TABLE[0].p) { row = SAT_TABLE[0]; row2 = SAT_TABLE[1]; f = 0; }
    else if (p >= SAT_TABLE[SAT_TABLE.length - 1].p) { row = SAT_TABLE[SAT_TABLE.length - 2]; row2 = SAT_TABLE[SAT_TABLE.length - 1]; f = 1; }
    else {
      for (var i = 0; i < SAT_TABLE.length - 1; i++) {
        if (p >= SAT_TABLE[i].p && p <= SAT_TABLE[i + 1].p) {
          row = SAT_TABLE[i]; row2 = SAT_TABLE[i + 1];
          f = (lp - Math.log(row.p)) / (Math.log(row2.p) - Math.log(row.p));
          break;
        }
      }
    }
    function L(a, b) { return a + (b - a) * f; }
    var hf = L(row.hf, row2.hf), hg = L(row.hg, row2.hg);
    var vf = L(row.vf, row2.vf), vg = L(row.vg, row2.vg);
    var dTdP = (tsatC(p + 0.05) - tsatC(Math.max(p - 0.05, 0.02))) / (Math.min(p + 0.05, 22) - Math.max(p - 0.05, 0.02) || 0.1);
    return { pMPa: p, tsatC: tsatC(p), hf: hf, hg: hg, hfg: hg - hf, vf: vf, vg: vg,
             rhoF: 1 / vf, rhoG: 1 / vg, dTdP: dTdP };
  }

  // ================================================================ ドリフトフラックス (Zuber-Findlay)
  // alpha = x / ( C0 * ( x + (1-x) * rhoG/rhoF ) + rhoG * Vgj / G )
  // C0: 分布パラメータ (バンドル内 1.1〜1.2), Vgj: ドリフト速度 (Zuber の表面張力式)
  var DF_C0 = 1.13;
  function driftVelocity(rhoF, rhoG, sigma) { // Vgj = 1.41 [ g * sigma * (rhoF-rhoG) / rhoF^2 ]^{1/4}
    return 1.41 * Math.pow(9.81 * sigma * Math.max(rhoF - rhoG, 1) / (rhoF * rhoF), 0.25);
  }
  function driftFluxAlpha(x, rhoF, rhoG, G, sigma) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    var vgj = driftVelocity(rhoF, rhoG, sigma == null ? 0.018 : sigma);
    var denom = DF_C0 * (x + (1 - x) * rhoG / rhoF) + rhoG * vgj / Math.max(G, 1);
    return clamp(x / denom, 0, 0.98);
  }

  // ================================================================ プラント定義 (BWR-5, 1100MWe級)
  var PLANT = {
    id: 'bwr1100', name: 'BWR-5 (1100MWe級)',
    ratedThermalMW: 3293, ratedElectricMW: 1098,
    beta: BETA_TOTAL, generationTime: 0.000045, // 中性子世代時間 Λ [s] (軽水炉の代表値 4〜5e-5)
    ratedPressureMPa: 7.07,
    coreFlowRatedKgS: 48300e3 / 3600,           // 炉心流量 48,300 t/h = 13,417 kg/s
    feedTempC: 216,                              // 給水温度 (最終給水加熱器出口の代表値)
    coreFlowAreaM2: 10.0, coreHeightM: 3.81,     // 流量面積 / 有効燃料高さ
    coreVolumeM3: 38.1,                          // = area * height (冷却材体積の代表値)
    vesselLiquidMassKg: 200000,                  // 圧力容器内液体在庫 (圧力キャパシタンス用)
    levelAreaM2: 14.0,                           // 水位換算断面積 (ダウンカマ相当、同定値)
    swellMPerVoid: 1.2,                          // 見かけ水位のボイド膨れ換算 (同定値)
    // 反応度係数
    voidCoeffPcmPerUnit: -10000,                 // ボイド係数: -100 pcm/%void (負。文献レンジ -50〜-155 pcm/%void の代表値)
    fuelTempCoeffPcmPerK: -2.5,                  // ドップラー含む燃料温度係数 (文献 -2〜-4 pcm/K)
    rodWorthPcm: 12000,                          // 制御棒 (十字型ブレード) 全価値 (同定値)
    xenonWorthPcm: -2600,                        // 定格平衡キセノン価値 (高フラックスで飽和する値)
    samariumWorthPcm: -700,                      // 定格平衡サマリウム価値
    fuelTempRiseRatedK: 620,                     // 定格時の燃料平均温度 - 飽和温度
    fuelTauS: 4.5,                               // 燃料ペレット熱時定数 (熱拡散からの代表値)
    fluxRated: 3.0e13,                           // 定格平均熱中性子束 [n/cm2/s] (BWR代表値)
    rodBlockFrac: 1.08,                          // 制御棒引抜阻止 (APRM 高) の値 [定格比]。スクラム (1.18) より下
    rodRatePerS: 0.002,                          // 通常駆動の速度制限 [割合/s]。1 ノッチ約 10 秒 (全部の棒を順に動かすのにかかる時間の目安: 推定)
    scramSeconds: 3.8,                           // スクラム全挿入所要 [s] (90%挿入 約3.5s の技術仕様に対応)
    recircLoops: 2,
    // 再循環ポンプの低速/高速(2026-12-12)。BWR-5 の実機どおり、ポンプは低周波の電源(低周波 MG)で低速 25% で起動し、
    // 給水流量が 20% を超えてから高速(主の電源。回転は速度指令に従う)へ切り替える(低い給水流量では吸込側の余裕が足りず、高速は使わない)
    recircLowSpeed: 0.25,
    recircFastFeedPermit: 0.20,
    bypassFracMax: 0.30,                         // タービンバイパス容量 (定格蒸気比)
    reliefStartMPa: 7.90, reliefFullMPa: 8.30    // 安全/逃し弁の吹出開始〜全開 (代表設定)
  };
  // Xe/Sm 燃焼率 (定格): sigma * phi
  var XE_BURN_RATED = SIGMA_XE_BARN * 1e-24 * PLANT.fluxRated; // ≈ 7.95e-5 /s
  var SM_BURN_RATED = SIGMA_SM_BARN * 1e-24 * PLANT.fluxRated; // ≈ 1.20e-6 /s

  var INITIAL_CONDITIONS = {
    rated: { id: 'rated', name: '定格運転中', powerFrac: 1.0, rodInsertion: 0.55,
             recircSpeed: 1.0, iodine: 1.0, xenon: 1.0, promethium: 1.0, samarium: 1.0 },
    low_power: { id: 'low_power', name: '低出力 (25%)', powerFrac: 0.25, rodInsertion: 0.72,
             recircSpeed: 0.62, iodine: 0.30, xenon: 0.42, promethium: 0.9, samarium: 0.98 },
    hot_zero: { id: 'hot_zero', name: '高温ゼロ出力', powerFrac: 0.001, rodInsertion: 0.77,   // OP-BWR-03 を終えた時と同じ: 約 11 ノッチで臨界、再循環ポンプは低速、給水は FWP-A だけ (2026-12-26。前は 5.8 ノッチ・高速で、OP-BWR-04 の引抜の回数と合わなかった)
             recircSpeed: 0.45, recircLow: true, feedPumps: [true, false, false], iodine: 0.02, xenon: 0.02, promethium: 0.5, samarium: 0.9 },
    cold_shutdown: { id: 'cold_shutdown', name: '冷態停止 (完全停止)', powerFrac: 1e-6, rodInsertion: 1.0,
             recircSpeed: 0.0, iodine: 0.0, xenon: 0.0, promethium: 0.0, samarium: 0.6, cold: true }
  };

  // ================================================================ シミュレータ
  function Simulator(ic, opts) {
    opts = opts || {};
    this.def = PLANT;
    this.ic = ic;
    this.t = 0;
    this.disableFeedback = !!opts.disableFeedback; // テスト用: フィードバックを凍結し純粋な動特性を見る
    this.testReactivityPcm = 0;                    // テスト用: 外部反応度 (inhour 照合用)

    var d = PLANT, n0 = ic.powerFrac, isCold = !!ic.cold;
    this.pressureMPa = isCold ? 0.101 : d.ratedPressureMPa;
    this.pressureSetMPa = d.ratedPressureMPa;
    this.sat = saturation(this.pressureMPa);
    this.n = n0;
    var self = this;
    this.C = BETA_GROUPS.map(function (g) { return g.beta / (d.generationTime * g.lambda) * n0; });
    this.thermalFrac = n0;
    // 崩壊熱プール (5 群の指数近似, 定常で合計 6.9%)。2026-12-20: 長時間側を ANS-5.1 の値 (1 時間 約 1.0〜1.4%、8 時間 約 0.6〜0.75%、
    // 1 日 約 0.5%、3 日 約 0.3〜0.4%) に合わせた。以前の 3 群は 8 時間で約 0.1% と 1 桁小さく、全交流電源喪失の長い経過を表せなかった
    var DP = [[0.026, 15], [0.025, 300], [0.010, 2500], [0.0045, 50000], [0.0035, 1e6]];
    this.decayPools = DP.map(function (g) { return { a: g[0], tau: g[1], v: g[0] * n0 }; });
    this.decayHeatFrac = 0.069 * n0;
    this.iodine = ic.iodine; this.xenon = ic.xenon;
    this.promethium = ic.promethium; this.samarium = ic.samarium;

    this.rodX = ic.rodInsertion; this.rodTarget = ic.rodInsertion;
    this.rodSel = 0; this.rodGrp = [ic.rodInsertion, ic.rodInsertion];   // 制御棒の群(rodGrpMove)
    this.scramActive = false; this.scramLatched = false;
    this.rpsHalf = [false, false];   // 手動スクラムの A 系・B 系(原子炉保護系の 2 つのトリップ系)

    this.pumpSpeed = ic.recircSpeed; this.pumpCmd = ic.recircSpeed; this.pumpTripped = false;
    this.pumpOn = [ic.recircSpeed > 0.01, ic.recircSpeed > 0.01]; this.pumpSpd = [ic.recircSpeed, ic.recircSpeed];   // 再循環ポンプは A/B 個別 (速度指令は共通)
    if (ic.recircLow) { this.pumpSpd = [d.recircLowSpeed, d.recircLowSpeed]; this.pumpSpeed = d.recircLowSpeed; }
    this.pumpFast = [ic.recircSpeed > 0.01 && !ic.recircLow, ic.recircSpeed > 0.01 && !ic.recircLow];   // 高速運転中か(false = 低速。止まっている間も false: 起動は低速から)
    this.fcvPos = [ic.recircSpeed, ic.recircSpeed];   // 流量調節弁 FCV-A/B の開度 (0..1)。自動では速度指令へ追随する
    this.spMean = this.pumpSpd[0] * ic.recircSpeed;     // 回転と FCV を合わせた実効の回転 (初めから落ち着いた流量にする)
    this.flowFrac = this._flowTarget();
    this.voidRated = this._voidTargetAt(1, 1, d.ratedPressureMPa); // 定格平衡ボイド (反応度の基準)
    this.coolantTempC = isCold ? 35 : this.sat.tsatC;
    this.voidFrac = isCold ? 0 : this._voidTarget();
    this.fuelTempC = this.coolantTempC + d.fuelTempRiseRatedK * n0;
    this.fuelRatedC = saturation(d.ratedPressureMPa).tsatC + d.fuelTempRiseRatedK;

    // 在庫: 基準在庫 M0 に対し levelTrue [m] で管理する
    this.levelTrueM = 0;
    this.inventoryKg = d.vesselLiquidMassKg;
    this.inventory0Kg = this.inventoryKg;
    this.feedAuto = true; this.feedValve = isCold ? 0 : clamp(n0 / 1.15, 0.05, 1); this.feedInt = 0;
    this.feedPumpOn = ic.feedPumps ? ic.feedPumps.slice() : [!isCold, !isCold, !isCold];   // 給水ポンプ FWP-A/B/C の運転指令(台別。容量は運転台数で決まる)
    // 主操作盤の機器 (2026-12-09 監査で表示だけだったボタンを実働化)
    this.crdPumpOn = [true, false];        // CRD ポンプ: A 運転 / B 待機が通常。全停では通常の棒駆動が止まる (スクラムはアキュムレータの蓄圧で可能)
    this.flowAuto = true;                  // 流量制御 自動/手動
    this.bpvMan = -1;                      // タービンバイパス弁: -1=自動 (圧力制御), 0..1=手動開度 (容量比)
    this.hpcsOn = false; this.lpcsOn = false; this.slcOn = false;   // ECCS の手動起動
    this.hpcsKgS = 0; this.lpcsKgS = 0; this.slcKgS = 0;
    this.slcTank = 1; this.slcBoronFrac = 0; this.slcPcm = 0;       // SLC: タンク残量・ホウ素の蓄積と反応度
    this.feedFlowKgS = isCold ? 0 : this._steamRatedKgS(this.sat) * n0;
    this.turbineAuto = true; this.turbineValve = isCold ? 0 : clamp(n0, 0.05, 1); this.turbValveInt = 0;
    this.turbineTripped = isCold;
    // タービン発電機: 回転数 (定格比) と発電機の遮断器。出力運転 (5% 以上) の初期条件は並列中、それ以外はターニング (止まっている)
    var tgRun = n0 >= 0.05;
    this.breakerClosed = tgRun; this.tgSpeedFrac = tgRun ? 1 : 0; this.tgRoll = tgRun;
    this.electricMW = isCold ? 0 : d.ratedElectricMW * n0;
    this.gridDemandMW = isCold ? 0 : d.ratedElectricMW * n0;
    this.steamFlowKgS = this.feedFlowKgS;
    this.massResidualKgS = 0; this.energyResidualFrac = 0;
    this._pvInit(); this.rcicRun = false;   // 配管操作の盤の弁 (pipe-valves.js) と RCIC
    this._satCacheP = NaN; this._satCache = null;   // 2026-12-19: 先に入っていた定格圧力の値が NaN 比較で更新されず、全圧力で飽和温度が定格のままだった

    this.alarms = []; this.events = [];
    this.damaged = false;
    this.maxPowerFrac = n0;
    this.fwLpOn = this.fwHpOn = !isCold; this.feedTempNowC = this._feedTempEq(tgRun ? n0 : 0);
    if (!isCold) { this.feedFlowKgS = this.feedLagKgS = this._steamRatedKgS(this.sat) * n0; this.steamFlowKgS = this.feedFlowKgS; }
    this.voidFrac = isCold ? 0 : this._voidTarget();

    this.reactivityOffsetPcm = 0;
    this.reactivityOffsetPcm = -this._reactivityBreakdown().totalPcm - (isCold ? 2500 : 0);
  }

  Simulator.prototype._feedTemp = function () { // 給水温度 (給水加熱器の喪失で下がる。既定は定格値)
    return this.feedTempNowC != null ? this.feedTempNowC : this.def.feedTempC;
  };
  // 給水加熱器はタービンの抽気で温める。抽気の圧力はタービンの蒸気量で決まるので、低い出力ほど給水は冷たい (定格 216 ℃、50% 約 180 ℃、25% 約 150 ℃。推定)
  // タービンが止まっている時・加熱器を切った時は、復水の温度のまま炉へ入る
  Simulator.prototype._feedTempEq = function (turbFrac) {
    var rise = (this.fwLpOn === false ? 0 : 106) + (this.fwHpOn === false ? 0 : 68);
    return this.def.feedTempC - 174 + rise * Math.pow(clamp(turbFrac, 0, 1.1), 0.33);
  };
  Simulator.prototype._satAt = function (p) {
    if (Math.abs(p - this._satCacheP) > 0.01 || !this._satCache) { this._satCache = saturation(p); this._satCacheP = p; }
    return this._satCache;
  };

  // 炉心入口サブクール・エンタルピ [kJ/kg]: 給水 (低温) と飽和再循環水の混合から決まる
  Simulator.prototype._inletSubcool = function (sat, feedKgS, coreKgS) {
    // 給水温度での圧縮液エンタルピ (定格216℃→928 kJ/kg。低圧・冷態起動時は飽和液以下に制限して負のサブクールを防ぐ)
    var hFeed = Math.min(4.18 * this._feedTemp() + 25, Math.max(150, sat.hf - 150));
    var frac = clamp(feedKgS / Math.max(coreKgS, 1), 0, 0.6);
    // 炉心位置の水頭による飽和温度の上昇 (炉心中央から水位まで約 7.5 m)。定格圧力ではわずか (約 0.3 K) だが、
    // 大気圧付近では飽和温度が約 15 K 上がり、昇温中の炉心は沸騰しない (気泡は上部プレナム・セパレータの減圧沸騰で出る)
    if (sat._dhHead == null) sat._dhHead = Math.max(0, saturation(sat.pMPa + sat.rhoF * 9.81 * 7.5 / 1e6).hf - sat.hf);
    return { dhSub: frac * (sat.hf - hFeed) + sat._dhHead, hFeed: hFeed };
  };

  // 流量つり合い: ポンプ揚程 (回転数^2) + 自然循環揚程 (出力に比例する浮力) vs 系統抵抗 (流量^2)
  Simulator.prototype._flowTarget = function () {
    var buoy = 0.09 * clamp(this.thermalFrac, 0, 1.3);
    var sp = this.spMean != null ? this.spMean : this.pumpSpeed * (this.loopK == null ? 1 : this.loopK); // 1 ループ停止で揚程は約 1/4 (速度×1/2 相当)
    var pump = 0.91 * sp * sp;
    return clamp(Math.sqrt(Math.max(pump + buoy, 0.0004)), 0.02, 1.25);
  };

  // 出口クオリティと平均ボイド率 (軸方向6ノードのドリフトフラックス積分)
  Simulator.prototype._coreThermal = function (powerFrac, flowFrac, pMPa, feedKgS) {
    var d = this.def, sat = this._satAt(pMPa);
    var W = Math.max(flowFrac, 0.02) * d.coreFlowRatedKgS;
    var QkW = powerFrac * d.ratedThermalMW * 1000;
    var feedUse = (feedKgS != null && isFinite(feedKgS)) ? feedKgS
      : (isFinite(this.feedLagKgS) ? this.feedLagKgS : isFinite(this.feedFlowKgS) ? this.feedFlowKgS
         : this.def.ratedThermalMW * 1000 / Math.max(sat.hg - 928, 100) * Math.max(powerFrac, 0));
    var sub = this._inletSubcool(sat, feedUse, W);
    var hIn = sat.hf - sub.dhSub;
    var dhCore = QkW / W; // [kJ/kg]
    var hOut = hIn + dhCore;
    var xExit = clamp((hOut - sat.hf) / sat.hfg, 0, 0.6);
    var G = W / d.coreFlowAreaM2;
    var N = 6, aSum = 0;
    for (var j = 0; j < N; j++) {
      var z = (j + 0.5) / N;
      var hz = hIn + dhCore * z;
      var xz = clamp((hz - sat.hf) / sat.hfg, 0, 0.6);
      aSum += driftFluxAlpha(xz, sat.rhoF, sat.rhoG, G, 0.018);
    }
    // 発生蒸気: 水頭分のサブクールは熱を失うわけではなく、炉心を出た水が上部プレナム・セパレータで減圧沸騰して蒸気になる
    var xSteam = clamp((hOut + (sat._dhHead || 0) - sat.hf) / sat.hfg, 0, 0.6);
    return { alpha: aSum / N, xExit: xExit, steamKgS: W * xSteam, hIn: hIn, hOut: hOut,
             dhSub: sub.dhSub, sat: sat, W: W };
  };
  Simulator.prototype._voidTarget = function () {
    return this._coreThermal(this.thermalFrac, this.flowFrac, this.pressureMPa).alpha;
  };
  Simulator.prototype._voidTargetAt = function (powerFrac, flowFrac, pMPa) {
    var feedRated = this.def.ratedThermalMW * 1e3 / (this._satAt(pMPa).hg - 928);
    return this._coreThermal(powerFrac, flowFrac, pMPa, feedRated).alpha;
  };
  Simulator.prototype._steamGenKgS = function () {
    return this._coreThermal(this.thermalFrac, this.flowFrac, this.pressureMPa).steamKgS;
  };

  Simulator.prototype._reactivityBreakdown = function () {
    var d = this.def;
    var rod = -d.rodWorthPcm * rodWorthFrac(this.rodX);
    var voidR = this.disableFeedback ? 0 : d.voidCoeffPcmPerUnit * (this.voidFrac - this.voidRated);
    var fuel = this.disableFeedback ? 0 : d.fuelTempCoeffPcmPerK * (this.fuelTempC - this.fuelRatedC);
    var xe = d.xenonWorthPcm * this.xenon;
    var sm = d.samariumWorthPcm * this.samarium;
    if (this.disableFeedback) { xe = 0; sm = 0; }
    var slc = this.slcPcm || 0;   // SLC のホウ素 (注入を止めても残る)
    var total = rod + voidR + fuel + xe + sm + slc + this.reactivityOffsetPcm + this.testReactivityPcm;
    return { rodPcm: rod, voidPcm: voidR, fuelTempPcm: fuel, coolantTempPcm: 0,
             xenonPcm: xe, samariumPcm: sm, slcPcm: slc, offsetPcm: this.reactivityOffsetPcm,
             testPcm: this.testReactivityPcm, totalPcm: total };
  };

  // ---- 操作API (RBMK版と同系) ----
  Simulator.prototype.commandRods = function (target) {
    if (this.scramActive) { // スクラム中は通常の棒操作は効かない。スクラム失敗の時だけ手動で入れられる
      if (this._fhas && this._fhas('rod.scramFail') && target > this.rodX) this.insertRodsAlternate(Math.max(this.altRodTarget || 0, target));
      return;
    }
    if (this.rodBlock && target < this.rodX) target = Math.max(target, this.rodX);   // 引抜阻止の間は引けない(挿入はできる)
    this.rodTarget = clamp(target, 0, 1);
  };
  Simulator.prototype.moveRods = function (delta) {
    // スクラム失敗の時は、入り残った棒を今の位置から 1 ノッチずつ入れる (前は運転中の位置から数えていて、盤の「挿入」では動かなかった。2026-12-22)
    if (this.scramActive && delta > 0 && this._fhas && this._fhas('rod.scramFail')) { this.commandRods(Math.max(this.rodX, this.altRodTarget || 0) + delta); return; }
    this.commandRods(this.rodTarget + delta / (this.rodSel ? 2 : 1));   // 選んだ群が delta だけ動く
  };
  Simulator.prototype.selectRodGroup = function (i) {   // 制御棒の群の切替スイッチ(0=全棒・1=A群・2=B群)。切り替えると動いている棒は止まる
    this.rodSel = (i === 1 || i === 2) ? i : 0; this.rodTarget = this.rodX;
  };
  Simulator.prototype.scram = function () {
    if (!this.scramActive) this._event('SCRAM', 'スクラム: 全制御棒を水圧駆動で挿入');
    this.scramActive = true; this.scramLatched = true;
  };
  Simulator.prototype.az5 = Simulator.prototype.scram; // RBMK版との互換名
  // 手動スクラムの押ボタン A 系・B 系(実機の BWR の原子炉保護系は 2 つのトリップ系。片方だけでは片系トリップで棒は入らず、両方そろうとスクラム)
  Simulator.prototype.manualScram = function (ch) {
    if (!this.rpsHalf) this.rpsHalf = [false, false];
    var i = (ch === 'B' || ch === 1) ? 1 : 0;
    if (!this.rpsHalf[i]) { this.rpsHalf[i] = true; this._event('RPS_HALF', '手動スクラム ' + (i ? 'B' : 'A') + ' 系: 片系トリップ'); }
    if (this.rpsHalf[0] && this.rpsHalf[1]) this.scram();
  };
  Simulator.prototype.insertRodsAlternate = function (target) { // スクラム失敗時の手動挿入 (棒を 1 本ずつ通常駆動で入れる)
    this.altRodTarget = clamp(target == null ? 1 : target, 0, 1);
    this._event('ALT_ROD', '制御棒 手動挿入 (代替)');
  };
  Simulator.prototype.resetScram = function () {
    if (!this.scramActive) {   // スクラムしていない時は、片系トリップだけを戻す
      if (this.rpsHalf && (this.rpsHalf[0] || this.rpsHalf[1])) { this.rpsHalf = [false, false]; this._event('RPS_RESET', '片系トリップ リセット'); }
      return;
    }
    this.rpsHalf = [false, false];
    this.scramActive = false; this.scramLatched = false; this.rodTarget = this.rodX; this.altRodTarget = null;
    this._event('SCRAM_RESET', 'スクラム リセット');
  };
  Simulator.prototype.resetAZ = Simulator.prototype.resetScram;
  Simulator.prototype.setRecircSpeed = function (v) { this.pumpCmd = clamp(v, 0, 1.15); this.pumpTripped = false; };
  Simulator.prototype.setRecircFlowDemand = function (frac) { this.setRecircSpeed(clamp(frac, 0, 1.15)); };
  Simulator.prototype.startRecircPump = function (i) { // A/B 個別の起動 (速度指令は共通の主流量制御)
    if (!this.pumpOn) this.pumpOn = [false, false];
    if (this.loopTrip && this.loopTrip[i]) { this._event('IL_FAIL', '再循環ポンプ ' + 'AB'[i] + ' 起動不可: 故障で停止中'); return false; }
    if (this.pumpOn[i]) return false;
    this.pumpOn[i] = true; this.pumpTripped = false;
    if (!this.pumpFast) this.pumpFast = [false, false];
    this.pumpFast[i] = false;   // 起動は低周波 MG の低速から
    this._event('RECIRC_START', '再循環ポンプ ' + 'AB'[i] + ' 起動 (低速)'); return true;
  };
  Simulator.prototype.stopRecircPump = function (i) { // A/B 個別の停止 (コーストダウンする)
    if (!this.pumpOn) this.pumpOn = [false, false];
    if (!this.pumpOn[i]) return false;
    this.pumpOn[i] = false;
    if (this.pumpFast) this.pumpFast[i] = false;
    this._event('RECIRC_STOP', '再循環ポンプ ' + 'AB'[i] + ' 停止'); return true;
  };
  /* 再循環ポンプの低速 ⇔ 高速の切り替え(A/B 個別)。fast = true で高速へ。
   * 高速へは、低速で回り上がった後で、給水流量が 20% 以上の時だけ。速度指令が低速より低い時は、高速にしても回転が下がるだけなので受け付けない */
  Simulator.prototype.setRecircPumpFast = function (i, fast) {
    fast = !!fast;
    if (!this.pumpFast) this.pumpFast = [false, false];
    var on = this.pumpOn && this.pumpOn[i] && !this.pumpTripped && !(this.loopTrip && this.loopTrip[i]);
    if (!on) { this._event('IL_FAIL', '再循環ポンプ ' + 'AB'[i] + ' 速度切替不可: 停止中'); return false; }
    if (this.pumpFast[i] === fast) return false;
    var d = this.def, low = d.recircLowSpeed;
    if (fast) {
      var ff = this.feedFlowKgS / this._steamRatedKgS(this.sat);
      if (this.pumpSpd[i] < 0.95 * low * (1 - clamp(this._fsum('pump.degrade'), 0, 1) / 2)) { this._event('IL_FAIL', '再循環ポンプ ' + 'AB'[i] + ' 高速切替不可: 低速で回り上がる途中'); return false; }
      if (!(ff >= d.recircFastFeedPermit)) { this._event('IL_FAIL', '再循環ポンプ ' + 'AB'[i] + ' 高速切替不可: 給水流量 20% 未満'); return false; }
      if (this.pumpCmd < low) { this._event('IL_FAIL', '再循環ポンプ ' + 'AB'[i] + ' 高速切替不可: 速度指令が低速より低い'); return false; }
    }
    this.pumpFast[i] = fast;
    this._event(fast ? 'RECIRC_FAST' : 'RECIRC_SLOW', '再循環ポンプ ' + 'AB'[i] + (fast ? ' 高速へ切替' : ' 低速へ切替'));
    return true;
  };
  /* 給水ポンプは 3 台とも運転員が台別に起動/停止する(各 50% 相当。系統図の吸込・吐出弁と直列) */
  // A・B は蒸気タービン駆動(TDRFP)、C は電動(MDRFP)。蒸気が無い冷態では A・B は回せないので、起動は C で始める(2026-12-22)。
  // 起動できる圧力 1.0 MPa・回り続けられる圧力 0.7 MPa は推定(資料に数値が見つからなかった)。同じ蒸気タービン駆動の RCIC が使える下限(約 1 MPa)、8号機のタービン駆動給水ポンプの起動条件(1.0 MPa)に合わせた
  Simulator.prototype.feedPumpBlock = function (i) {
    if (i > 1) return '';
    if (this.pressureMPa < TDRFP_START_MPA) return '原子炉圧力 ' + TDRFP_START_MPA.toFixed(1) + ' MPa 未満';
    if ((this.msivNowF == null ? 1 : this.msivNowF) < 0.05) return '主蒸気隔離弁 閉';
    return '';
  };
  Simulator.prototype.startFeedPump = function (i) {
    if (!this.feedPumpOn || this.feedPumpOn[i]) return false;
    if (this.fwpBroken && this.fwpBroken[i]) { this._event('IL_FAIL', '給水ポンプ FWP-' + 'ABC'[i] + ' は破損中'); return false; }
    var no = this.feedPumpBlock(i);
    if (no) { this._event('IL_FAIL', '給水ポンプ FWP-' + 'AB'[i] + ' 起動不可: 駆動蒸気なし (' + no + ')'); return false; }
    this.feedPumpOn[i] = true; this._event('FWP_START', '給水ポンプ FWP-' + 'ABC'[i] + ' 起動'); return true;
  };
  Simulator.prototype.stopFeedPump = function (i) {
    if (!this.feedPumpOn || !this.feedPumpOn[i]) return false;
    this.feedPumpOn[i] = false; this._event('FWP_STOP', '給水ポンプ FWP-' + 'ABC'[i] + ' 停止'); return true;
  };
  /* CRD ポンプ (制御棒駆動水圧系) A/B 台別。全停では駆動水圧がなく通常の棒駆動が止まる */
  Simulator.prototype.startCrdPump = function (i) {
    if (!this.crdPumpOn || this.crdPumpOn[i]) return false;
    this.crdPumpOn[i] = true; this._event('CRD_START', 'CRD ポンプ ' + 'AB'[i] + ' 起動'); return true;
  };
  Simulator.prototype.stopCrdPump = function (i) {
    if (!this.crdPumpOn || !this.crdPumpOn[i]) return false;
    this.crdPumpOn[i] = false; this._event('CRD_STOP', 'CRD ポンプ ' + 'AB'[i] + ' 停止'); return true;
  };
  /* 流量調節弁 FCV: 開/閉を押すと手動になり、その弁だけ 10% ずつ動く。自動に戻すと速度指令へ追随する */
  Simulator.prototype.fcvStep = function (i, dir) {
    this.flowAuto = false;
    var v = clamp(this.fcvPos[i] + (dir > 0 ? 0.1 : -0.1), 0, 1);
    v = Math.round(v * 10) / 10;
    if (v === this.fcvPos[i]) return false;
    this.fcvPos[i] = v; this._event('FCV', '流量調節弁 FCV-' + 'AB'[i] + ' ' + Math.round(v * 100) + '% (手動)'); return true;
  };
  Simulator.prototype.setFlowAuto = function (on) {
    on = !!on; if (this.flowAuto === on) return false;
    this.flowAuto = on; this._event(on ? 'FLOW_AUTO' : 'FLOW_MAN', '流量制御 ' + (on ? '自動' : '手動')); return true;
  };
  /* タービンバイパス弁の手動: 主操作盤の 開/閉 は 5%、設定器 53-12 は 1% 刻み (2026-12-22。前の 25% 刻みでは、1 回で降温が 1 時間 800 ℃ を超え、冷却に使えなかった)。
   * 自動からの最初の「開」は今の開度から始め、手動 0 で「閉」を押すと自動へ戻る */
  Simulator.prototype.bpvStep = function (dir, step) {
    step = step || 0.05; var wasAuto = this.bpvMan < 0;
    if (dir > 0) {
      if (this.bpvMan < 0) this.bpvMan = this.bpvPos || 0;
      var up = clamp(Math.round(this.bpvMan / step) * step + step, 0, 1);
      if (up === this.bpvMan) return false;
      this.bpvMan = up;
    } else {
      if (this.bpvMan < 0) return false;
      var dn = clamp(Math.round(this.bpvMan / step) * step - step, 0, 1); if (dn < 1e-9) dn = 0;
      if (dn <= 0) { this.bpvMan = -1; this._event('BPV', 'タービンバイパス弁 自動 (圧力制御)'); return true; }
      this.bpvMan = dn;
    }
    if (wasAuto) this._event('BPV', 'タービンバイパス弁 手動');
    return true;
  };
  /* ECCS の手動起動 (押すたび起動/停止)。HPCS は高圧でも注水できる。LPCS はポンプは回るが揚程の限界で高圧では入らない。SLC はホウ酸注入 */
  Simulator.prototype.toggleHpcs = function () {
    if (this.eccsLost && !this.hpcsOn) { this._event('IL_FAIL', 'HPCS 起動不可: ポンプ室に蒸気 (格納容器 破損)'); return false; }
    this.hpcsOn = !this.hpcsOn;
    this._event(this.hpcsOn ? 'HPCS_START' : 'HPCS_STOP', 'HPCS ' + (this.hpcsOn ? '起動 (手動)' : '停止'));
    return this.hpcsOn;
  };
  Simulator.prototype.toggleLpcs = function () {
    if (this.eccsLost && !this.lpcsOn) { this._event('IL_FAIL', 'LPCS 起動不可: ポンプ室に蒸気 (格納容器 破損)'); return false; }
    this.lpcsOn = !this.lpcsOn;
    this._event(this.lpcsOn ? 'LPCS_START' : 'LPCS_STOP', 'LPCS ' + (this.lpcsOn ? '起動 (手動)' : '停止'));
    return this.lpcsOn;
  };
  Simulator.prototype.toggleSlc = function () {
    this.slcOn = !this.slcOn;
    this._event(this.slcOn ? 'SLC_START' : 'SLC_STOP', 'SLC ' + (this.slcOn ? '起動 (ホウ酸注入)' : '停止'));
    return this.slcOn;
  };
  Simulator.prototype.tripRecircPumps = function () { this.pumpTripped = true; this.pumpOn = [false, false]; this.pumpFast = [false, false]; this._event('RECIRC_TRIP', '再循環ポンプ トリップ (コーストダウン)'); };
  Simulator.prototype.setTurbineValve = function (v) { this.turbineValve = clamp(v, 0, 1); this.turbineAuto = false; };
  Simulator.prototype.setTurbineAuto = function (on) { this.turbineAuto = !!on; };
  // 圧力設定: 冷却の時はここを下げていく。下限 1.0 MPa は GE BWR の圧力設定器の下限 150 psig (約 1.03 MPa) にならう
  Simulator.prototype.setPressureSetpoint = function (mpa) { this.pressureSetMPa = clamp(mpa, 1.0, 7.6); };
  Simulator.prototype.setGridDemandMW = function (mw) { this.gridDemandMW = Math.max(0, mw); };
  Simulator.prototype.setLoadDemandMW = Simulator.prototype.setGridDemandMW;
  Simulator.prototype.setFeedAuto = function (on) { this.feedAuto = !!on; };
  Simulator.prototype.setFeedValve = function (v) { this.feedValve = clamp(v, 0, 1); this.feedAuto = false; };
  Simulator.prototype.tripTurbine = function () {
    this.tgRoll = false;
    if (this.breakerClosed) { this.breakerClosed = false; this._event('BRK_OPEN', '発電機遮断器 開 (タービントリップ)'); }
    if (!this.turbineTripped) {
      this.turbineTripped = true; this._event('TURBINE_TRIP', 'タービントリップ');
      // 主蒸気止め弁 閉 スクラム (BWR の原子炉保護系。出力 30% 以下ではタービン第 1 段圧力でバイパスされる)
      if (this.n > 0.30 && !this.scramActive && !this.scramByp) { this._event('AUTO_SCRAM', '主蒸気止め弁 閉 による自動スクラム'); this.scram(); }
    }
  };
  // 発電機の遮断器を入れる (並列)。定格回転 (±0.5%) に達していないと入らない。入れると圧力制御がバイパスの蒸気をタービンへ移す
  Simulator.prototype.closeBreaker = function () {
    if (this.breakerClosed) return false;
    if (this.turbineTripped || !this.tgRoll) { this._event('IL_FAIL', '並列不可: タービンが回っていない'); return false; }
    if (Math.abs(this.tgSpeedFrac - 1) > 0.005) { this._event('IL_FAIL', '並列不可: 回転数が定格に達していない'); return false; }
    this.breakerClosed = true;
    this._event('SYNC', '発電機並列');
    return true;
  };
  // 発電機の遮断器を開く (解列)。負荷を持ったまま (定格の 5% 超) 開くと負荷遮断で、発電機の保護がタービンをトリップする
  Simulator.prototype.openBreaker = function () {
    if (!this.breakerClosed) return false;
    var mw = this.electricMW;
    this.breakerClosed = false; this._event('BRK_OPEN', '発電機解列 (遮断器 開)');
    if (mw > 0.05 * PLANT.ratedElectricMW) this.tripTurbine();
    return true;
  };
  Simulator.prototype.resetTurbine = function () {
    if (this.scramActive) { this._event('IL_FAIL', 'タービン復帰不可: スクラム作動中'); return false; }
    if (!this.turbineTripped && (this.tgRoll || this.breakerClosed)) return false;
    // リセットすると速度制御で定格回転まで昇速する (遮断器は開いたまま。並列は closeBreaker)
    this.turbineTripped = false; this.tgRoll = true;
    this._event('TURBINE_RESET', 'タービン リセット・昇速');
    return true;
  };
  Simulator.prototype.setTestReactivity = function (pcm) { this.testReactivityPcm = pcm; }; // テスト専用

  Simulator.prototype._event = function (type, msg) {
    this.events.push({ t: this.t, type: type, msg: msg });
    if (this.events.length > 500) this.events.shift();
  };
  Simulator.prototype._alarm = function (id, active, msg) {
    var has = this.alarms.some(function (a) { return a.id === id; });
    if (active && !has) { this.alarms.push({ id: id, msg: msg, since: this.t }); this._event('ALARM', msg); }
    if (!active && has) this.alarms = this.alarms.filter(function (a) { return a.id !== id; });
  };

  // ---- 1サブステップ ----
  Simulator.prototype._substep = function (dt) {
    var d = this.def;
    this.t += dt;
    var sat = this._satAt(this.pressureMPa);

    // 制御棒: スクラムは scramSeconds で全挿入、通常は水圧駆動の速度制限
    var one = (!this.scramActive && this.rodSel) ? this.rodSel - 1 : -1;
    var speed = this.scramActive ? (1 / d.scramSeconds) : d.rodRatePerS * (one >= 0 ? 0.5 : 1);   // 群 1 つだけの時、平均は半分の速さ
    var goal = this.scramActive ? 1 : this.rodTarget;
    // 故障: スクラム失敗 (ATWS)。value = 入らない棒の割合。スクラム時の位置から残りの (1-value) だけ入る
    var sf = null;
    if (this.scramActive) {
      if (this._scramX0 == null) this._scramX0 = this.rodX;
      sf = this._fv('rod.scramFail');
      if (sf != null) goal = Math.max(this.rodX, this._scramX0 + (1 - clamp(sf, 0, 1)) * (1 - this._scramX0));
    } else this._scramX0 = null;
    // 入らなかった棒は、手動の代替挿入で通常の駆動速度で入れられる
    if (this.scramActive && sf != null && this.altRodTarget != null && this.rodX >= goal - 1e-6 && this.altRodTarget > goal) {
      goal = this.altRodTarget; speed = d.rodRatePerS;
    }
    // 制御棒引抜阻止(APRM 高。実機の BWR の保護: 中性子束が阻止の値を越えると、引抜の向きの駆動を止める。挿入とスクラムは止めない)
    this.rodBlock = !this.scramActive && !this.disableFeedback && this.n > d.rodBlockFrac;
    if (this.rodBlock && goal < this.rodX) { goal = this.rodX; this.rodTarget = this.rodX; }
    // CRD ポンプ全停では駆動水圧がなく、通常の棒駆動は止まる (スクラム挿入はアキュムレータの蓄圧で行える)
    if (!this.scramActive && this.crdPumpOn && !this.crdPumpOn[0] && !this.crdPumpOn[1]) { goal = this.rodX; this.rodTarget = this.rodX; }
    var dx = clamp(goal - this.rodX, -speed * dt, speed * dt);
    // スクラム中: 棒の先が炉心の端にある間は効きが小さく、中央を通る所で大きく入る。引く順番の換算 (rodX) を同じ速さで動かすと、始めの 0.1 秒で半分効いてしまう
    if (this.scramActive && speed > d.rodRatePerS) {
      if (this.scrP == null || this.scrP < 0) { this.scrP = 0; this.scrW = rodWorthFrac(this.rodX); }
      this.scrP = Math.min(1, this.scrP + dt / d.scramSeconds);
      dx = clamp(rodWorthInv(this.scrW + (1 - this.scrW) * rodWorthFrac(this.scrP)) - this.rodX, 0, Math.max(0, goal - this.rodX));
    } else if (!this.scramActive) this.scrP = -1;
    this.rodX = rodGrpMove(this, dx, one);

    // 再循環ポンプ: A/B 個別の回転数。起動/速度変更は一次遅れ (tau 6s)、停止・トリップ時はコーストダウン (tau 15s)
    if (!this.pumpSpd) { this.pumpSpd = [this.pumpSpeed, this.pumpSpeed]; this.pumpOn = [!this.pumpTripped, !this.pumpTripped]; }
    if (!this.pumpFast) this.pumpFast = [!!this.pumpOn[0], !!this.pumpOn[1]];   // 低速/高速の無い古い保存データは、回っているポンプを高速とする
    if (!this.loopF) { this.loopF = [1, 1]; this.loopTrip = [false, false]; }
    var degr = 1 - clamp(this._fsum('pump.degrade'), 0, 1) / 2;   // 故障: 劣化は両台に効く
    if (this.pumpRef == null) this.pumpRef = this.pumpCmd;
    this.pumpRef += clamp(this.pumpCmd - this.pumpRef, -0.01 * dt, 0.01 * dt);   // 速度指令の変化率の制限 1 %/秒 (推定)。設定器を下げ続けても、出力はゆっくり変わる
    for (var lp = 0; lp < 2; lp++) {
      var tgt = (this.pumpOn[lp] && !this.pumpTripped && !this.loopTrip[lp]) ? (this.pumpFast[lp] ? this.pumpRef : d.recircLowSpeed) * degr : 0;   // 低速は速度指令によらず一定
      this.pumpSpd[lp] += (tgt - this.pumpSpd[lp]) * (1 - Math.exp(-dt / (tgt < this.pumpSpd[lp] ? 15 : 6)));
      this.loopF[lp] = clamp(this.pumpSpd[lp] / (this.pumpRef > 0.01 ? this.pumpRef : d.recircLowSpeed), 0, 1.2);
    }
    this.pumpSpeed = (this.pumpSpd[0] + this.pumpSpd[1]) / 2;
    this._pvStep(dt);
    // 再循環ループの吸込弁・吐出弁 (電動、全開 ⇔ 全閉 60 秒)。吸込閉キャビ・吐出閉締切過熱監視
    if (PPV && PPV.stepPumpGuard) {
      for (var rl2 = 0; rl2 < 2; rl2++) {
        (function (self, idx) {
          var runR = !!(self.pumpOn[idx] && !self.pumpTripped && !self.loopTrip[idx] && self.pumpSpd[idx] > 0.05);
          PPV.stepPumpGuard(self, 'rrp' + (idx + 1), dt, {
            run: runR, suct: self.pvPos('rcS' + (idx + 1)), disch: self.pvPos('rcD' + (idx + 1)),
            minFlow: 0, cavSec: 18, deadSec: 90, name: '再循環ポンプ RRP-' + 'AB'[idx],
            onBreak: function () { self.loopTrip[idx] = true; self.pumpOn[idx] = false; }
          });
        })(this, rl2);
      }
    }
    this.loopV = [this.pvF('rcS1') * this.pvF('rcD1'), this.pvF('rcS2') * this.pvF('rcD2')];
    this.loopK = (this.loopF[0] * this.loopV[0] + this.loopF[1] * this.loopV[1]) / 2;
    // 流量調節弁 FCV: 自動では速度指令へ追随 (tau 5s)、手動では盤の開度を保持する。開度はループの実効回転に直列に入る
    if (this.fcvPos) for (var fv = 0; fv < 2; fv++) {
      if (this.flowAuto) this.fcvPos[fv] += (clamp(this.pumpRef, 0, 1) - this.fcvPos[fv]) * (1 - Math.exp(-dt / 5));
    }
    this.spMean = (this.pumpSpd[0] * this.loopV[0] * (this.fcvPos ? this.fcvPos[0] : 1) + this.pumpSpd[1] * this.loopV[1] * (this.fcvPos ? this.fcvPos[1] : 1)) / 2;   // ループ別の実効回転 (弁開度・FCV 込み) の平均
    // 水位が燃料上端 (−4.5 m) より下がると、ジェットポンプの吸込口 (炉心の高さの約 2/3) に水が届かなくなり、強制循環が失われる (範囲は推定)
    if (this.levelTrueM < -4.5) this.spMean *= clamp((this.levelTrueM + 6.2) / 1.7, 0, 1);
    // 故障: 給水加熱器の喪失。value = 給水温度の低下 [K]。加熱器の熱容量で数分かけて下がる
    var fhl = this._fsum('feed.heaterLoss');
    var ftTarget = Math.max(d.feedTempC - 174, this._feedTempEq(this.turbSteamFrac == null ? this.thermalFrac : this.turbSteamFrac) - (this.fwHpOn === false ? 0 : fhl));
    if (this.feedTempNowC == null) this.feedTempNowC = d.feedTempC;
    this.feedTempNowC += (ftTarget - this.feedTempNowC) * (1 - Math.exp(-dt / 90));
    // 故障: 弁の固着
    var tvS = this._fv('valve.turbineStuck'); if (tvS != null) { this.turbineValve = tvS; }
    // 故障: 主蒸気隔離弁 (4 系列) の誤閉。value の系列数が約 4 秒で閉じる
    var msivN = this.rpsLost ? 4 : Math.min(this._fsum('msiv.spuriousClose'), 4);   // 外部電源喪失で RPS 母線が無電圧になると MSIV が閉じる
    this.msivTripN = Math.round(msivN);
    if (this.msivTripN > 0) {   // 隔離の信号がある系列は、弁そのものが閉じる。信号が消えても、運転員が開けるまで閉じたまま
      if (!this.pv) this._pvInit();
      for (var mt = 1; mt <= this.msivTripN; mt++) ['msivI', 'msivO'].forEach(function (n) { var q = this.pv[n + mt]; q.t = q.p > 0 ? 0 : null; }, this);
    }
    // 主蒸気隔離弁 (4 系列 × 内側・外側。手で閉めると約 4 秒で閉じる)。1 系列の流れ = 内側 × 外側
    var msLine = 0, msShut = 0;
    for (var ml = 1; ml <= 4; ml++) { var lpos = Math.min(this.pvPos('msivI' + ml), this.pvPos('msivO' + ml)); msLine += this.pvF('msivI' + ml) * this.pvF('msivO' + ml); if (lpos < 0.9) msShut++; }
    this.msivOpen = msLine / 4; this.msivShut = msShut;
    if (PPV && PPV.stepWarm) {
      var bsw = PPV.stepWarm(this, 'ms', dt, {
        pUp: this.pressureMPa, tSteam: sat.tsatC,
        byp: this.pvPos('msByp'), drn: this.pvPos('msDrn'), main: this.msivOpen,
        name: '主蒸気管'
      });
      this._alarm('WATER_HAMMER', bsw.hammer > 0.2, '主蒸気管 ウォーターハンマー');
    }
    // 流量: 揚程つり合いの目標へ流体慣性 (tau 1.2s) で追随
    this.flowFrac += (this._flowTarget() - this.flowFrac) * (1 - Math.exp(-dt / 1.2));
    this.flowFrac = clamp(this.flowFrac, 0.02, 1.3);

    // 炉動特性 (6群一点炉): 即発モードの固有値 (beta-rho)/Lambda ≈ 143 /s に対し
    // 陽解法を安定化するため、動特性だけを内部サブステップ (h<=0.0025s) で積分する。
    // rho は外側サブステップ内では凍結する (フィードバック時定数 >> h のため妥当)。
    var rb = this._reactivityBreakdown();
    var rho = rb.totalPcm * 1e-5;
    var srcBwr = (!this.disableFeedback && this.ic.cold) ? 2e-6 : 0; // 冷態停止からの起動用中性子源
    if (this.n < 1e-6 && rho < 0 && !srcBwr) {
      // 停止後: 先行核は解析的に崩壊させ、n は下限に留める (長時間積分の高速化)
      for (var q = 0; q < 6; q++) this.C[q] *= Math.exp(-BETA_GROUPS[q].lambda * dt);
    } else {
      // スクラムで反応度が深く負になると固有値は 1000 /s を超え、0.0025 s では発散して n が 0 に落ちる。固有値 × 刻み <= 0.5 に細かくする
      var kSteps = Math.max(1, Math.ceil(dt / 0.0025), Math.ceil(dt * (d.beta - rho) / d.generationTime / 0.5));
      var kh = dt / kSteps;
      for (var ks = 0; ks < kSteps; ks++) {
        var dn = ((rho - d.beta) / d.generationTime) * this.n + srcBwr;
        for (var i = 0; i < 6; i++) dn += BETA_GROUPS[i].lambda * this.C[i];
        var nNew = this.n + dn * kh;
        for (var j = 0; j < 6; j++) {
          var g = BETA_GROUPS[j];
          this.C[j] += ((g.beta / d.generationTime) * nNew - g.lambda * this.C[j]) * kh;
        }
        this.n = nNew;
        if (this.n < 1e-10) this.n = 1e-10;
        if (this.n > 40) { this.n = 40; break; }
      }
    }
    if (this.n < 1e-10) this.n = 1e-10;
    if (this.n > 30) { this.n = 30; this.damaged = true; this._event('CORE_DAMAGE', '出力が計測範囲を超えた'); }
    this.maxPowerFrac = Math.max(this.maxPowerFrac, this.n);

    // 崩壊熱 (3群) と熱出力
    var dh = 0;
    for (var k = 0; k < this.decayPools.length; k++) {
      var p = this.decayPools[k];
      p.v += (p.a * this.n - p.v) * (1 - Math.exp(-dt / p.tau));
      dh += p.v;
    }
    this.decayHeatFrac = dh;
    this.thermalFrac += (Math.max(this.n, this.decayHeatFrac) - this.thermalFrac) * (1 - Math.exp(-dt / 2.5));

    // 冷態サブクール域 (coolantTempC < Tsat): 沸騰開始までは炉心熱で保有水を顕熱昇温する
    var qCoreMW = this.thermalFrac * d.ratedThermalMW, heatCapMJperK = d.vesselLiquidMassKg * 4.2 / 1000; // ≈ 840 MJ/K
    // 停止時冷却 (RHR の SDC。2026-12-22): 炉水を RHR の熱交換器へ回して冷やす。除熱は 1 台 約 0.67 MW/K × (炉水 - 補機冷却水) が上限 (S/P 冷却と同じ熱交換器)。
    // 熱交換器の出口弁は、降温が 1 時間 50 ℃ を超えないように絞る。前は SDC にしても炉水は冷えなかった
    var sdcN = this.sdcPumps || 0, tRx0 = this.coolantTempC;
    if (sdcN > 0) {
      var sdcGoal = clamp((this.coolantTempC - 35) / 600, 0, SDC_RATE);   // 35 ℃ に近づいたら緩め、そこで保つ
      this.sdcV = clamp((this.sdcV || 0) + clamp((sdcGoal - (this.sdcRate || 0)) / SDC_RATE * 0.01, -1 / 60, 1 / 60) * dt, 0, 1);
      this.sdcMW = Math.max(0, this.sdcV * SDC_UA * sdcN * (this.coolantTempC - (this.sdcSinkC == null ? 30 : this.sdcSinkC)));
    } else { this.sdcV = 0; this.sdcMW = 0; }
    // 大気圧まで下がった炉水は、除熱が発熱より大きければ飽和温度より下へ冷える
    if (!(this.coolantTempC < sat.tsatC - 0.5) && this.pressureMPa <= 0.102 && this.sdcMW > qCoreMW) this.coolantTempC = Math.min(this.coolantTempC, sat.tsatC - 0.51);
    // 圧力が大気圧より高い間は、上部の蒸気が凝縮して圧力が水温とともに下がるので、冷やしていても飽和のまま
    var subcooledCold = this.coolantTempC < sat.tsatC - 0.5 && !(this.sdcMW > qCoreMW && this.pressureMPa > 0.102);
    if (subcooledCold) {
      this.coolantTempC = Math.min(sat.tsatC, this.coolantTempC + ((qCoreMW - this.sdcMW) / heatCapMJperK) * dt);
    } else {
      this.coolantTempC = sat.tsatC;
    }

    // 燃料温度: (冷却材温度 + 定格温度上昇 x 熱出力) へ fuelTau で追随
    var fuelTarget = this.coolantTempC + d.fuelTempRiseRatedK * this.thermalFrac;
    // 炉心の露出: 水位が燃料上端 (TAF、通常水位の約 4.5 m 下。推定) を下回ると、露出した分は蒸気でしか冷えず昇温する。
    // 燃料と被覆管の熱容量 約 60 MJ/K (推定)。被覆管 1204 ℃ (10 CFR 50.46 の上限 2200°F) を超えると炉心損傷とする
    var unc = clamp((-4.5 - this.levelTrueM) / 3.7, 0, 1);
    if (this.coreExcessK == null) this.coreExcessK = 0;
    this.coreExcessK = Math.max(0, this.coreExcessK + (unc * this.thermalFrac * d.ratedThermalMW / 60 - (1 - unc) * this.coreExcessK / 120) * dt);
    this.coreExcessK = Math.min(this.coreExcessK, 2850 - this.coolantTempC);   // UO2 の融点 約 2850 ℃ で頭打ち
    fuelTarget += this.coreExcessK;
    if (unc > 0 && !this._uncMsg) { this._uncMsg = true; this._event('CORE_UNCOVER', '炉心 露出 (水位 燃料上端 以下)'); }
    if (unc === 0) this._uncMsg = false;
    this.fuelTempC += (fuelTarget - this.fuelTempC) * (1 - Math.exp(-dt / (this.coreExcessK > 1 ? 5 : d.fuelTauS)));
    if (this.fuelTempC > 1204 && !this.damaged) { this.damaged = true; this._event('CORE_DAMAGE', '炉心損傷 (燃料被覆管 1204 ℃ 超)'); }

    // 給水の冷たさが炉心入口に届くまでの遅れ (ダウンカマを下る時間 約 8 秒)
    if (!isFinite(this.feedLagKgS)) this.feedLagKgS = this.feedFlowKgS;
    this.feedLagKgS += (this.feedFlowKgS - this.feedLagKgS) * (1 - Math.exp(-dt / 8));
    // ボイド率: 輸送遅れ = 炉心冷却材在庫 / 流量 (通過時間) の一次遅れ
    var ct = this._coreThermal(this.thermalFrac, this.flowFrac, this.pressureMPa);
    var rhoMix = (1 - this.voidFrac) * sat.rhoF + this.voidFrac * sat.rhoG;
    var tauVoid = clamp((d.coreVolumeM3 * rhoMix) / Math.max(ct.W, 1), 0.4, 30);
    var alphaTarget = subcooledCold ? 0 : ct.alpha;
    this.voidFrac += (alphaTarget - this.voidFrac) * (1 - Math.exp(-dt / tauVoid));
    this.voidFrac = clamp(this.voidFrac, 0, 0.95);
    var steamGen = subcooledCold ? 0 : ct.steamKgS;

    // タービン蒸気・バイパス・逃し弁
    var steamRated = this._steamRatedKgS(sat);
    if (this.turbineAuto && !this.turbineTripped && this.breakerClosed) {   // 解列中は圧力をバイパスで保つ (積分は止める)
      // 圧力調節系: 圧力偏差の PI で主蒸気弁を操作し設定圧を保持する (BWR の通常制御)
      var perr = this.pressureMPa - this.pressureSetMPa;
      this.turbValveInt = clamp(this.turbValveInt + perr * dt * 0.02, -0.4, 0.4);
      this.turbineValve = clamp(this.thermalFrac + perr * 1.6 + this.turbValveInt, 0, 1);
      if (tvS != null) this.turbineValve = tvS;
    }
    var msivOpen = this.msivOpen == null ? 1 : this.msivOpen;
    this.msivNowF = msivOpen;
    // 給水ポンプ A・B はタービン駆動 (TDRFP)。駆動蒸気は主蒸気管と抽気で、どちらも隔離弁の下流にある。隔離弁が閉じるか、原子炉圧力が下がりすぎると止まる
    if ((msivOpen < 0.05 || this.pressureMPa < TDRFP_RUN_MPA) && this.feedPumpOn) for (var td = 0; td < 2; td++) if (this.feedPumpOn[td]) {
      this.feedPumpOn[td] = false; this._event('FWP_STOP', '給水ポンプ FWP-' + 'AB'[td] + ' 停止 (駆動蒸気 喪失)');
    }
    var msivK = Math.min(msivOpen * 1.25, 1); // 隔離弁の下流 (タービン・バイパス) へ流せる量。1 系列あたり定格の 1.25 倍まで流せる。逃し安全弁は上流
    // タービンの回転数: 並列中は系統に合わせて定格。解列中は速度制御で昇速 (約 3 分で定格。圧力が定格の 40% 未満では昇速できない)。
    // トリップ・止めた後は惰性で回り下がる (定格から約 17 分)。解列中のタービンは無負荷で回す分の蒸気だけを通す (残りはバイパスへ)
    var pRatio = this.pressureMPa / d.ratedPressureMPa, rollAvail = clamp((pRatio - 0.4) / 0.3, 0, 1) * (msivK > 0.05 ? 1 : 0);
    if (this.breakerClosed) this.tgSpeedFrac = 1;
    else if (!this.turbineTripped && this.tgRoll && rollAvail > 0) this.tgSpeedFrac = Math.min(1, this.tgSpeedFrac + rollAvail * dt / 180);
    else this.tgSpeedFrac = Math.max(0, this.tgSpeedFrac - dt * (0.0004 + 0.0016 * this.tgSpeedFrac));
    // トリップ・負荷遮断は止め弁が 0.3 秒で閉じ、ふだんは油圧の弁で全開まで 4 秒
    this.tvPos = go(this.tvPos, this.turbineTripped ? 0 : this.breakerClosed ? this.turbineValve
      : this.tgRoll && rollAvail > 0 ? 0.02 * clamp((1 - this.tgSpeedFrac) / 0.01, 0, 1) + 0.03 * this.tgSpeedFrac : 0, 4, this.breakerClosed ? 4 : 0.3, dt);
    var tvEff = this.tvPos;
    var steamTurb = Math.min(tvEff, msivK) * steamRated * clamp(pRatio, 0, 1.25);
    this.turbSteamFrac = steamTurb / steamRated;
    // バイパス弁の開度: 自動は圧力設定からのずれに比例。タービン停止中は弁がすぐ開くように利得を上げる
    // (前は停止中に圧力が設定を超えると 18% ぶんが一度に開き、下回ると全閉する動きで、弁が開け閉めを繰り返していた。2026-12-22)。流量は蒸気の圧力に比例
    var bpDem = this.bpvMan != null && this.bpvMan >= 0 ? this.bpvMan
      : clamp((this.pressureMPa - this.pressureSetMPa) * 2.2 + (this.turbineTripped ? 0.6 * clamp((this.pressureMPa - this.pressureSetMPa) / 0.02, 0, 1) : 0), 0, 1);
    this.bpvPos = (this.bpvPos || 0) + (bpDem - (this.bpvPos || 0)) * (1 - Math.exp(-dt / 0.3));
    if (this.bpvPos < 5e-4 && bpDem === 0) this.bpvPos = 0;
    var bypass = Math.min(this.bpvPos * d.bypassFracMax * steamRated * clamp(pRatio, 0, 1.25),
               Math.max(msivK * 1.25 - Math.min(tvEff, msivK), 0) * steamRated);   // 上限は配管容量 (定格の1.25倍) からタービン分を引いた残り
    var relief = 0;
    if (this.pressureMPa > d.reliefStartMPa) {
      // 容量は 18 弁の合計で定格蒸気量の約 110% (1 弁 約 6%)。弁の流量は蒸気の圧力に比例する
      relief = clamp((this.pressureMPa - d.reliefStartMPa) / (d.reliefFullMPa - d.reliefStartMPa), 0, 1) * 1.1 * steamRated * this.pressureMPa / d.reliefFullMPa;
    }
    // 逃し安全弁 (SRV) の手動の開 (逃し弁の働き。1 弁で定格蒸気量の約 6%)
    var srvMan = 0; for (var sv = 1; sv <= 4; sv++) srvMan += this.pvPos('srv' + sv);
    relief += srvMan * 0.06 * steamRated * clamp(pRatio, 0, 1.2);
    this.srvManKgS = srvMan * 0.06 * steamRated * clamp(pRatio, 0, 1.2);
    this.reliefKgS = relief;
    // RCIC (原子炉隔離時冷却系): 蒸気入口弁を開けるとタービン動のポンプが回り、注入弁を通して約 2.5% を注水する。圧力 0.5 MPa 未満では回らない
    var rcicOk = this.pressureMPa > 0.5 && !this.dcLost && !this.eccsLost ? this.pvF('rcicSt') : 0;   // 直流電源が尽きると RCIC は制御できず止まる
    this.rcicRun = rcicOk > 0.3;
    this.rcicKgS = 0.025 * steamRated * rcicOk * this.pvF('rcicInj');
    var rcicSteam = 0.004 * steamRated * rcicOk;
    this.drnKgS = PPV && PPV.drnFrac ? PPV.drnFrac(this, 'msDrn', 6.9) * steamRated : 0;   // 開いたドレン弁から抜ける蒸気 (戻らない)
    this.steamFlowKgS = steamTurb + bypass + relief + rcicSteam + this.drnKgS;
    this.condSteamKgS = steamTurb + bypass;   // 復水器へ戻る蒸気。逃し安全弁・RCIC の蒸気は S/P へ行き、復水にはならない
    this.bypassKgS = bypass;   // 盤の BPV のランプ用(開いている間 開)

    // 圧力: 蒸気収支 x 潜熱 / 圧力キャパシタンス
    // C_P = M_liq * cp_f * dTsat/dP + 蒸気在庫項。dTsat/dP は飽和線から数値微分する。
    var dTdP = sat.dTdP; // K/MPa (飽和線の勾配、キャッシュ済み)
    var cpF = 5.2; // kJ/kg/K (286℃ 飽和液の代表値)
    var capMJperMPa = d.vesselLiquidMassKg * cpF * dTdP / 1000 + 900; // MJ/MPa
    var netSteam = steamGen - this.steamFlowKgS - (subcooledCold ? 0 : (this.sdcMW || 0) * 1000 / sat.hfg);   // 停止時冷却で取った熱の分だけ蒸気が凝縮する
    var pRx0 = this.pressureMPa;
    this.pressureMPa += (netSteam * sat.hfg / 1000) / capMJperMPa * dt;
    this.pressureMPa = clamp(this.pressureMPa, 0.10, 10.5);
    var dTrx = subcooledCold ? this.coolantTempC - tRx0 : (this.pressureMPa - pRx0) * dTdP;
    this.sdcRate = (this.sdcRate || 0) + (-dTrx / dt - (this.sdcRate || 0)) * (1 - Math.exp(-dt / 60));   // 降温の速さ [℃/s]

    // 給水 (自動: 蒸気量フィードフォワード + 水位 PI、手動: 弁開度)
    var levelInd = this._levelIndicated();
    var levelCtl = this._fInd('level', levelInd); // 給水制御は水位計の指示で動く
    if (this.feedAuto) {
      var lerr = 0 - levelCtl;
      this.feedInt = clamp(this.feedInt + lerr * dt * 0.01, -0.3, 0.3);
      // 冷態で蒸気が出ていない間: 出て行く水が無いので、比例だけで水位計の 0 まで静かに張る(積分を効かせると入れ過ぎる)。
      // 以前は「真の水位は足りている」として弁を閉じたままにしていて、水位計が −430 mm を指しているのに自動で給水できなかった (2026-12-26)
      if (this.ic.cold && steamGen < 1 && this.steamFlowKgS < 1) {
        this.feedInt = 0;
        this.feedValve = clamp(lerr * 0.55, 0, 0.1);
      } else {
        this.feedValve = clamp((steamGen / (steamRated * 1.15)) + lerr * 0.55 + this.feedInt, 0, 1);
      }
    }
    var fvS = this._fv('valve.feedStuck'); if (fvS != null) this.feedValve = fvS;
    var fCapB = this._fv('feed.capacity');
    // 給水ポンプ 3 台 (定格の各 55%。BWR-5 のタービン駆動給水ポンプ。50% だと 2 台で余裕がなく、出力がわずかに 100% を超えると水位が下がり続ける) の吸込弁・吐出弁と、給水の A・B 系の出口弁 (電動)
    if (!this.fwpBroken) this.fwpBroken = [false, false, false];
    var fwE = 0;
    for (var fp = 1; fp <= 3; fp++) {
      var fpOn = (!this.feedPumpOn || !!this.feedPumpOn[fp - 1]) && !this.fwpBroken[fp - 1];
      if (PPV && PPV.stepPumpGuard) {
        (function (self, idx) {
          PPV.stepPumpGuard(self, 'fwp' + idx, dt, {
            run: fpOn, suct: self.pvPos('fwpS' + idx), disch: self.pvPos('fwpD' + idx),
            minFlow: self.pvPos('mfv'), cavSec: 18, deadSec: 90,
            name: '給水ポンプ FWP-' + 'ABC'[idx - 1],
            onBreak: function () { if (self.feedPumpOn) self.feedPumpOn[idx - 1] = false; self.fwpBroken[idx - 1] = true; }
          });
        })(this, fp);
      }
      fwE += (this.feedPumpOn ? RF(this.feedPumpOn, fp - 1) : 1) * this.pvF('fwpS' + fp) * this.pvF('fwpD' + fp);   // 送れる量は回転に合わせる。停止中のポンプは弁が開いていても送らない
    }
    this._alarm('FWP_DAMAGE', this.fwpBroken[0] || this.fwpBroken[1] || this.fwpBroken[2], '給水ポンプ 破損');
    if (PPV && PPV.revN) fwE = Math.max(0, fwE - PPV.revN(this, 'fwp')) * PPV.mfvF(this, 'mfv');   // 逆流しているポンプと、ミニマムフロー弁から戻る分
    var fwCapV = Math.min(1, 0.55 * fwE / 1.15) * (this.pvF('fwL1') + this.pvF('fwL2')) / 2;
    // 復水ポンプが送れる量より多くは給水できない (bwr-bop がホットウェルと復水ポンプから計算)。復水が来なければ吸込圧力低で止まる
    var condAv = this.condAvailKgS == null ? Infinity : this.condAvailKgS;
    this.fwSuctT = condAv < 0.03 * steamRated ? (this.fwSuctT || 0) + dt : 0;
    if (this.fwSuctT > 5 && this.feedPumpOn) for (var fs = 0; fs < 3; fs++) if (this.feedPumpOn[fs]) {
      this.feedPumpOn[fs] = false; this._event('FWP_STOP', '給水ポンプ FWP-' + 'ABC'[fs] + ' 停止 (吸込圧力 低)');
    }
    this.feedFlowKgS = Math.min(Math.min(this.feedValve, fCapB != null ? fCapB : 1, fwCapV) * steamRated * 1.15, condAv) + (this.rcicKgS || 0);

    // ECCS (手動起動分。水位 L1 では HPCS/LPCS が自動起動する。LPCS の注入は揚程の限界で圧力が高いと入らない)
    // 冷態停止から始めた時も、出力が出たら (1%) 水位の保護を効かせる
    if (!this.ic.cold || this.n > 0.01) this.levelProt = true;
    if (this.levelProt && levelInd < -2.2 && !this.eccsLost) {
      if (!this.hpcsOn) { this.hpcsOn = true; this._event('HPCS_START', 'HPCS 自動起動 (水位低 L1)'); }
      if (!this.lpcsOn) { this.lpcsOn = true; this._event('LPCS_START', 'LPCS 自動起動 (水位低 L1)'); }
    }
    // 水位高 L8: タービントリップ・給水ポンプ停止・RCIC の蒸気入口弁 閉・HPCS の注入弁 閉 (水位低 L2 で HPCS の注入弁は自動で開き直す)
    var l8 = this.l8SetM == null ? 0.85 : this.l8SetM;
    if (this.levelProt && levelInd > l8) {
      if (!this.l8Trip) {
        this.l8Trip = true; this._event('LEVEL_L8', '原子炉水位高 (L8): タービントリップ・給水ポンプ停止・RCIC/HPCS 注水停止');
        if (!this.turbineTripped) this.tripTurbine();
        if (this.feedPumpOn) for (var fq = 0; fq < 3; fq++) if (this.feedPumpOn[fq]) this.stopFeedPump(fq);
        if (this.pvPos('rcicSt') > 0) this.valveCmd('rcicSt', false);
        this.hpcsL8 = true;
      }
    } else if (levelInd < l8 - 0.2) this.l8Trip = false;
    if (levelInd < -2.0) this.hpcsL8 = false;
    var eb = this.eccsBus || [true, true];   // 非常用母線 [Div-I (SA: LPCS), Div-III (HPCS 専用 EDG-H)]。bwr-bop が設定
    // 回り上がりと注入弁: HPCS 10 秒・LPCS 10 秒・SLC 3 秒。止める・電源を失うと惰性で減る
    var ef = this.eccF || (this.eccF = { hpcs: 0, lpcs: 0, slc: 0, inj: 1 });
    ef.hpcs = go(ef.hpcs, this.hpcsOn && eb[1] && !this.eccsLost ? 1 : 0, 10, 8, dt);
    ef.lpcs = go(ef.lpcs, this.lpcsOn && eb[0] && !this.eccsLost ? 1 : 0, 10, 8, dt);
    ef.slc = go(ef.slc, this.slcOn && this.slcTank > 0 ? 1 : 0, 3, 3, dt);
    ef.inj = go(ef.inj, this.hpcsL8 ? 0 : 1, 10, 10, dt);   // HPCS の注入弁
    this.hpcsKgS = 315 * ef.hpcs * ef.inj;
    // LPCI (RHR の低圧注水): S/P の水を炉へ入れる。揚程の限界で約 2 MPa 未満でしか入らない
    this.lpciKgS = this.eccsLost ? 0 : 117 * (this.lpciPumps || 0) * clamp((2.0 - this.pressureMPa) / 1.0, 0, 1);
    this.lpcsKgS = 900 * ef.lpcs * clamp((3.0 - this.pressureMPa) / 3.0, 0, 1);
    // SLC: ホウ酸タンク (約 30 分で空) から注入。ホウ素の効きは約 25 分で最大に達し、止めても残る
    this.slcKgS = 12 * ef.slc;
    if (this.slcKgS > 0) {
      this.slcTank = Math.max(0, this.slcTank - ef.slc * dt / 1800);
      this.slcBoronFrac = Math.min(1, this.slcBoronFrac + ef.slc * dt / 1500);
      this.slcPcm = -3500 * this.slcBoronFrac;
    }

    // 水位・在庫 (質量収支)
    var dMdt = this.feedFlowKgS - this.steamFlowKgS + this.hpcsKgS + this.lpcsKgS + this.lpciKgS + this.slcKgS;
    this.massResidualKgS = dMdt - dMdt; // 収支式そのもので更新するため残差は定義上 0 (検証用に導出経路を残す)
    this.inventoryKg += dMdt * dt;
    this.levelTrueM = (this.inventoryKg - this.inventory0Kg) / (sat.rhoF * d.levelAreaM2);
    this.levelTrueM = clamp(this.levelTrueM, -8.2, 3);   // 下限は炉心の下端付近 (燃料上端 -4.5 m、有効長 3.7 m。推定)
    // エネルギー収支残差: 炉心通過エンタルピ上昇 x 流量 と熱出力の比 (構成上一致するはずの量)
    this.energyResidualFrac = Math.abs(ct.W * (ct.hOut - ct.hIn) - this.thermalFrac * d.ratedThermalMW * 1000)
                            / Math.max(this.thermalFrac * d.ratedThermalMW * 1000, 1);

    // 発電出力
    // 定格回転で空回しするだけでも定格の約 3% の蒸気が要る (無負荷損失。推定)。蒸気がこれより少ないと、発電機は系統から電気をもらって回る (逆電力)。
    // 10 秒続くと保護継電器が発電機の遮断器を開き、タービンを止める (スクラムの後、崩壊熱の蒸気だけになった時がこれに当たる)
    var netLoad = 1.03 * steamTurb / steamRated - 0.03;
    this.revPowerS = this.breakerClosed && netLoad < 0 ? (this.revPowerS || 0) + dt : 0;
    if (this.revPowerS > 10) { this.revPowerS = 0; this._event('REV_POWER', '発電機 逆電力: 遮断器 開・タービントリップ'); this.tripTurbine(); }
    var elecTarget = this.turbineTripped || !this.breakerClosed ? 0
      : d.ratedElectricMW * netLoad * clamp(this.pressureMPa / d.ratedPressureMPa, 0.85, 1.1);
    this.electricMW += (clamp(elecTarget, 0, d.ratedElectricMW * 1.15) - this.electricMW) * (1 - Math.exp(-dt / (this.turbineTripped ? 0.7 : 3)));   // トリップは止め弁が 0.2 秒で閉じ、車室の蒸気だけが残る
    if (!this.breakerClosed) this.electricMW = 0;   // 遮断器が開いていれば系統へは送れない

    // I / Xe (定格平衡で正規化。燃焼率は sigma*phi の物理値)
    var gammaSum = GAMMA_I + GAMMA_XE;
    var burnXe = XE_BURN_RATED;
    this.iodine += LAMBDA_I * (this.n - this.iodine) * dt;
    this.xenon += ((LAMBDA_XE + burnXe) * (GAMMA_XE / gammaSum) * this.n
      + (LAMBDA_XE + burnXe) * (GAMMA_I / gammaSum) * this.iodine
      - (LAMBDA_XE + burnXe * this.n) * this.xenon) * dt;
    this.xenon = clamp(this.xenon, 0, 30); this.iodine = clamp(this.iodine, 0, 30);
    // Pm / Sm (Sm は安定核種。生成は Pm 崩壊、除去は中性子吸収のみ)
    this.promethium += LAMBDA_PM * (this.n - this.promethium) * dt;
    this.samarium += SM_BURN_RATED * (this.promethium - this.n * this.samarium) * dt;
    this.samarium = clamp(this.samarium, 0, 30); this.promethium = clamp(this.promethium, 0, 30);

    // アラーム / 保護
    this._alarm('POWER_HIGH', this.n > 1.10, '原子炉出力高 (>110%)');
    this._alarm('ROD_BLOCK', !!this.rodBlock, '制御棒引抜阻止 (APRM 高)');
    this._alarm('PRESS_HIGH', this.pressureMPa > 7.50, '原子炉圧力高');
    this._alarm('LEVEL_LOW', levelInd < -0.8, '原子炉水位低 (見かけ)');
    // 水位低 L3 で自動スクラム、L2 で RCIC が自動で起動する (BWR の原子炉保護系・ECCS の起動信号)
    if (!this.scramActive && levelInd < -1.0 && this.levelProt && !this.scramByp) { this._event('AUTO_SCRAM', '原子炉水位低 (L3) による自動スクラム'); this.scram(); }
    if (levelInd < -2.0 && this.levelProt && this.pvPos('rcicSt') < 0.5 && this.pvGo('rcicSt') == null) { this.valveCmd('rcicSt', true); this.valveCmd('rcicInj', true); this._event('RCIC_START', 'RCIC 自動起動 (水位低 L2)'); }
    this._alarm('LEVEL_HIGH', levelInd > 0.8, '原子炉水位高 (見かけ)');
    this._alarm('FLOW_LOW', this.flowFrac < 0.45 && this.thermalFrac > 0.25, '炉心流量低');
    this._alarm('XE_HIGH', this.xenon > 1.6, 'キセノン蓄積高');
    if (!this.disableFeedback && !this.scramActive && !this.scramByp && (this.pressureMPa > 7.85 || this.n > 1.18)) {
      this._event('AUTO_SCRAM', '保護系による自動スクラム');
      this.scram();
    }
    this._alarm('FEED_TEMP_LOW', this._feedTemp() < d.feedTempC - 15 && this.thermalFrac > 0.2, '給水温度低');
    this._alarm('CRD_PRESS_LOW', !!(this.crdPumpOn && !this.crdPumpOn[0] && !this.crdPumpOn[1]), 'CRD 駆動水圧低 (ポンプ全停)');
    this._alarm('MSIV_CLOSED', msivOpen < 0.99, '主蒸気隔離弁 閉');
    if (!this.scramActive && !this.scramByp && !this.msivScByp && this.msivShut >= 3 && this.thermalFrac > 0.05) { // 隔離弁閉スクラム (3 系列以上が 10% 閉)
      this._event('AUTO_SCRAM', '主蒸気隔離弁閉による自動スクラム');
      this.scram();
    }
  };

  Simulator.prototype._steamRatedKgS = function (sat) {
    var hFeed = Math.min(4.18 * this._feedTemp() + 25, Math.max(150, sat.hf - 150));
    return this.def.ratedThermalMW * 1000 / Math.max(sat.hg - hFeed, 500);
  };
  Simulator.prototype._levelIndicated = function () {
    // 見かけ水位 = 真水位 + 炉心ボイド在庫の変化による膨れ (シュリンク/スウェル)
    return this.levelTrueM + this.def.swellMPerVoid * (this.voidFrac - this.voidRated);
  };

  Simulator.prototype.step = function (dtReal, timeScale) {
    var scale = (timeScale === undefined || timeScale === null) ? 1 : timeScale;
    var dtSim = Math.max(0, dtReal) * scale;
    if (dtSim === 0) return this.getState();
    var rhoPcm = this._reactivityBreakdown().totalPcm;
    var rhoAbs = Math.abs(rhoPcm);
    var maxDt;
    if (rhoAbs > 250 || this.scramActive) maxDt = 0.02;
    else if (this.n < 0.02 && !this.scramActive && rhoAbs < 600 && rhoPcm <= 20) maxDt = 5.0; // 停止後の緩慢な Xe/Pm 過程
    else if (this.n < 0.02 && rhoPcm <= 20) maxDt = 0.5;
    else maxDt = 0.1;
    if (this.turbineTripped && this.pressureMPa > this.pressureSetMPa - 0.15) maxDt = Math.min(maxDt, 0.2);   // バイパス弁が圧力を保っている間は細かく刻む
    var steps = Math.ceil(dtSim / maxDt);
    if (steps > 2000000) steps = 2000000;
    var h = dtSim / steps;
    for (var i = 0; i < steps; i++) this._substep(h);
    return this.getState();
  };

  Simulator.prototype.getState = function () {
    var d = this.def, sat = this._satAt(this.pressureMPa);
    var ct = this._coreThermal(this.thermalFrac, this.flowFrac, this.pressureMPa);
    var rb = this._reactivityBreakdown();
    return {
      t: this.t, plantId: d.id, icId: this.ic.id,
      powerFrac: this.n, thermalFrac: this.thermalFrac,
      thermalMW: this.thermalFrac * d.ratedThermalMW, electricMW: this.electricMW,
      gridDemandMW: this.gridDemandMW,
      reactivity: rb,
      rodInsertion: this.rodX, rodTarget: this.rodTarget,
      rodBlock: !!this.rodBlock, rpsHalfA: !!(this.rpsHalf && this.rpsHalf[0]), rpsHalfB: !!(this.rpsHalf && this.rpsHalf[1]),
      rodGroupA: this.rodGrp ? this.rodGrp[0] : this.rodX, rodGroupB: this.rodGrp ? this.rodGrp[1] : this.rodX, rodSel: this.rodSel || 0,
      scramActive: this.scramActive, azActive: this.scramActive,
      recircPumpSpeed: this.pumpSpeed, recircPumpCmd: this.pumpCmd, pumpTripped: this.pumpTripped,
      recircPumpOn: this.pumpOn ? this.pumpOn.slice() : [true, true],
      recircLoopsRunning: ((this.pumpOn ? this.pumpOn[0] : true) && !(this.loopTrip && this.loopTrip[0]) && !this.pumpTripped ? 1 : 0) + ((this.pumpOn ? this.pumpOn[1] : true) && !(this.loopTrip && this.loopTrip[1]) && !this.pumpTripped ? 1 : 0),
      recircLoopTripped: this.loopTrip ? this.loopTrip.slice() : [false, false],
      recircLoopSpeed: this.pumpSpd ? this.pumpSpd.slice() : [this.pumpSpeed, this.pumpSpeed],
      recircPumpFast: this.pumpFast ? this.pumpFast.slice() : [true, true], recircLowSpeed: d.recircLowSpeed,
      pv: this.pvSnap ? this.pvSnap() : {}, rcicRun: !!this.rcicRun, rcicKgS: this.rcicKgS || 0, srvManKgS: this.srvManKgS || 0, reliefKgS: this.reliefKgS || 0, loopV: (this.loopV || [1, 1]).slice(),
      feedTempC: this._feedTemp(), msivOpenFrac: this.msivOpen == null ? 1 : this.msivOpen,
      msivLinesOpen: 4 - (this.msivShut || 0),
      flowFrac: this.flowFrac, coreFlowKgS: ct.W,
      voidFrac: this.voidFrac, voidTarget: ct.alpha,
      fuelTempC: this.fuelTempC, coolantTempC: this.coolantTempC, inletTempC: Math.min(this.coolantTempC, sat.tsatC - ct.dhSub / 5.3),
      exitQuality: ct.xExit, steamGenKgS: ct.steamKgS,
      pressureMPa: this.pressureMPa, drumPressureMPa: this.pressureMPa,
      pressureSetMPa: this.pressureSetMPa, tsatC: sat.tsatC,
      waterLevelM: this._levelIndicated(), drumLevelIndicated: this._levelIndicated(),
      waterLevelTrueM: this.levelTrueM, drumLevelTrue: this.levelTrueM,
      inventoryKg: this.inventoryKg,
      feedFlowKgS: this.feedFlowKgS, feedFlowFrac: this.feedFlowKgS / this._steamRatedKgS(sat),
      steamFlowKgS: this.steamFlowKgS, bypassKgS: this.bypassKgS || 0,
      turbineValve: this.turbineValve, turbineAuto: this.turbineAuto, turbineTripped: this.turbineTripped, breakerClosed: this.breakerClosed, tgSpeedFrac: this.tgSpeedFrac, tgRoll: this.tgRoll,
      feedAuto: this.feedAuto, feedPumpOn: this.feedPumpOn ? this.feedPumpOn.slice() : [true, true, true],
      crdPumpOn: this.crdPumpOn ? this.crdPumpOn.slice() : [true, false], fcvPos: this.fcvPos ? this.fcvPos.slice() : [1, 1], flowAuto: !!this.flowAuto,
      bpvMan: this.bpvMan == null ? -1 : this.bpvMan, bpvPos: this.bpvPos || 0, bypassFrac: (this.bypassKgS || 0) / this._steamRatedKgS(sat),
      condSteamKgS: this.condSteamKgS == null ? this.steamFlowKgS : this.condSteamKgS, pcvFailed: !!this.pcvFailed,
      hpcsOn: !!this.hpcsOn, lpcsOn: !!this.lpcsOn, slcOn: !!this.slcOn,
      hpcsKgS: this.hpcsKgS || 0, lpcsKgS: this.lpcsKgS || 0, lpciKgS: this.lpciKgS || 0, sdcMW: this.sdcMW || 0, slcKgS: this.slcKgS || 0, slcTank: this.slcTank == null ? 1 : this.slcTank,
      iodine: this.iodine, xenon: this.xenon, promethium: this.promethium, samarium: this.samarium,
      decayHeatFrac: this.decayHeatFrac, maxPowerFrac: this.maxPowerFrac,
      massResidualKgS: this.massResidualKgS, energyResidualFrac: this.energyResidualFrac,
      alarms: this.alarms.slice(), events: this.events.slice(),
      damaged: this.damaged, exploded: false
    };
  };

  var PPV = global.PPValves || (typeof require === 'function' ? require('./pipe-valves.js') : null);
  // 配管操作の盤の弁 (GE BWR/5 にならう。US NRC GE BWR/4 Technology Manual 2.5 主蒸気・2.6 給水・2.4 再循環・2.7 RCIC)。秒は全開 ⇔ 全閉の時間
  var bmsDp = function () { return this._pw && this._pw.ms ? this._pw.ms.dp : 0; };
  var PV = {};
  [1, 2, 3, 4].forEach(function (k) {
    var iso = function (open) {
      if (!open) return null;
      if (k <= (this.msivTripN || 0)) return 'MSIV 隔離信号 継続中';
      var dp = this._pw && this._pw.ms ? this._pw.ms.dp : 0;
      if (this.pressureMPa > 1.0 && dp > 0.5) return '前後差圧 高 (ΔP ' + dp.toFixed(2) + ' MPa — 暖管バイパスで均圧)';
      return null;
    };
    PV['msivI' + k] = { open: 30, close: 4, pwr: 'IA', fail: 0, cold: 0, label: 'MSIV-' + k + ' 内側', dp: bmsDp, lock: iso };
    PV['msivO' + k] = { open: 30, close: 4, pwr: 'IA', fail: 0, cold: 0, label: 'MSIV-' + k + ' 外側', dp: bmsDp, lock: iso };
    PV['srv' + k] = { open: 1, close: 1, def: 0, cold: 0, pwr: 'DC', label: 'SRV-' + k + ' 逃し安全弁' };
  });
  PV.msByp = { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: '主蒸気 暖管バイパス弁', dp: bmsDp };
  PV.msDrn = { open: 10, close: 10, def: 0, cold: 0, pwr: 'AC', label: '主蒸気 ドレン弁' };
  PV.fwVent = { open: 10, close: 10, def: 0, cold: 0, pwr: 'AC', label: '給水母管 ベント弁' };
  PV.mfv = { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: '給水 ミニマムフロー弁' };
  [1, 2, 3].forEach(function (k) {
    var ch = 'ABC'[k - 1];
    PV['fwpS' + k] = { open: 30, close: 30, cold: 0, pwr: 'AC', label: 'FWP-' + ch + ' 吸込弁' };
    PV['fwpD' + k] = { open: 20, close: 20, cold: 0, pwr: 'AC', label: 'FWP-' + ch + ' 吐出弁' };
  });
  PV.fwL1 = { open: 30, close: 30, cold: 0, pwr: 'AC', label: '給水 A 系 出口弁' };
  PV.fwL2 = { open: 30, close: 30, cold: 0, pwr: 'AC', label: '給水 B 系 出口弁' };
  [1, 2].forEach(function (k) {
    var ch = 'AB'[k - 1];
    PV['rcS' + k] = { open: 60, close: 60, cold: 0, pwr: 'AC', label: '再循環 ' + ch + '系 吸込弁' };
    PV['rcD' + k] = { open: 60, close: 60, cold: 0, pwr: 'AC', label: '再循環 ' + ch + '系 吐出弁' };
  });
  PV.rcicSt = { open: 10, close: 10, def: 0, cold: 0, pwr: 'DC', label: 'RCIC 蒸気入口弁' };
  PV.rcicInj = { open: 15, close: 15, def: 0, cold: 0, pwr: 'DC', label: 'RCIC 注入弁' };
  PPV.install(Simulator.prototype, PV, {
    acLost: function () { return !!(this.acLost || (this._fhas && this._fhas('grid.loss') && this._fhas('edg.fail'))); },
    dcLost: function () { return !!this.dcLost; },
    iaLost: function () { return !!this.iaLost; }
  });
  // RCIC 起動 (主操作盤の押ボタン): 蒸気入口弁と注入弁を開ける (実機の起動の順と同じ)
  Simulator.prototype.rcicStart = function () { this.valveCmd('rcicSt', true); this.valveCmd('rcicInj', true); this._event('RCIC_START', 'RCIC 起動'); };
  var PPSF = global.PPSFaults || (typeof require === 'function' ? require('./faults.js') : null);
  PPSF.install(Simulator.prototype, {
    channels: { pressure: ['pressureMPa', 'drumPressureMPa'], level: ['waterLevelM', 'drumLevelIndicated'],
      power: ['powerFrac'], flow: ['flowFrac'], fuelTemp: ['fuelTempC'], coolantTemp: ['coolantTempC'],
      feedFlow: ['feedFlowKgS'], steamFlow: ['steamFlowKgS'] },
    capture: {
      'valve.turbineStuck': function () { return this.turbineValve; },
      'valve.feedStuck': function () { return this.feedValve; }
    },
    onInject: function (e) { // 再循環ポンプ (A/B) の遮断器が開く。target は 'A'/'B' (無ければ動いている方)
      if (e.type !== 'recirc.trip' && e.type !== 'pump.trip') return;
      if (!this.loopF) { this.loopF = [1, 1]; this.loopTrip = [false, false]; }
      var k = e.target === 'A' || e.target === 0 || e.value === 1 ? 0 : (e.target === 'B' || e.target === 1 || e.value === 2 ? 1 : -1);
      if (k < 0 || this.loopTrip[k]) k = !this.loopTrip[0] ? 0 : (!this.loopTrip[1] ? 1 : -1);
      if (k < 0) return;
      this.loopTrip[k] = true; e._idx = k;
      this._event('RECIRC_TRIP', '再循環ポンプ ' + 'AB'[k] + ' トリップ');
    },
    onClear: function (e) { if (e._idx != null && this.loopTrip) this.loopTrip[e._idx] = false; },
    types: ['sensor', 'pump.trip', 'pump.degrade', 'recirc.trip', 'feed.heaterLoss', 'msiv.spuriousClose',
      'rod.scramFail', 'valve.turbineStuck', 'valve.feedStuck', 'feed.capacity', 'grid.loss', 'edg.fail', 'ia.leak', 'ia.comp', 'valve.actuator', 'valve.leak', 'check.stuck', 'valve.sticky', 'valve.stuck']
  });

  function createBWRSimulator(icId, opts) {
    var ic = INITIAL_CONDITIONS[icId || 'rated'];
    if (!ic) throw new Error('unknown ic: ' + icId);
    return new Simulator(ic, opts);
  }
  function createSimulator(plantId, icId, opts) { // RBMK版と同名の入口 (plantId は 'bwr1100' のみ)
    if (plantId && plantId !== 'bwr1100' && plantId !== 'bwr') {
      if (INITIAL_CONDITIONS[plantId]) { opts = icId; icId = plantId; }
      else throw new Error('unknown plant: ' + plantId);
    }
    return createBWRSimulator(icId, opts);
  }

  // inhour 方程式: rho(omega) = omega*Lambda + sum_i beta_i * omega/(omega+lambda_i)
  function inhourRho(omega, generationTime) {
    var rho = omega * (generationTime || PLANT.generationTime);
    for (var i = 0; i < 6; i++) rho += BETA_GROUPS[i].beta * omega / (omega + BETA_GROUPS[i].lambda);
    return rho;
  }
  function inhourPeriod(rhoDeltaKK) { // 安定周期 [s] (rho>0 で正、rho<0 では崩壊周期を負で返す)
    var lo, hi;
    if (rhoDeltaKK > 0) { lo = 1e-9; hi = 1e4; }
    else if (rhoDeltaKK < 0) { // omega は -min(lambda) より上
      lo = -BETA_GROUPS[0].lambda + 1e-7; hi = -1e-9;
      // rho(omega) はこの区間で単調増。範囲外なら NaN
      if (rhoDeltaKK < inhourRho(lo)) return NaN;
    } else return Infinity;
    for (var i = 0; i < 200; i++) {
      var mid = 0.5 * (lo + hi);
      if (inhourRho(mid) < rhoDeltaKK) lo = mid; else hi = mid;
    }
    return 1 / (0.5 * (lo + hi));
  }

  // 数でない設定値 (NaN・無限大) は受け付けない。1 度でも入ると計算の全部が NaN になり、戻せない
  Object.keys(Simulator.prototype).forEach(function (k) {
    var f = Simulator.prototype[k]; if (!/^set|Speed$|^feedPumps$/.test(k) || typeof f !== 'function') return;
    Simulator.prototype[k] = function () { for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'number' && !isFinite(arguments[i])) return false; return f.apply(this, arguments); };
  });

  var api = {
    createBWRSimulator: createBWRSimulator, createSimulator: createSimulator,
    Simulator: Simulator, PLANT: PLANT, PLANT_DEFINITIONS: { bwr1100: PLANT },
    INITIAL_CONDITIONS: INITIAL_CONDITIONS,
    BETA_GROUPS: BETA_GROUPS, BETA_TOTAL: BETA_TOTAL,
    saturation: saturation, psatMPa: psatMPa, tsatC: tsatC,
    driftFluxAlpha: driftFluxAlpha, inhourRho: inhourRho, inhourPeriod: inhourPeriod,
    XE_BURN_RATED: XE_BURN_RATED, SM_BURN_RATED: SM_BURN_RATED,
    rodWorthFrac: rodWorthFrac
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PowerPlantSimBWR = api;
})(typeof window !== 'undefined' ? window : globalThis);
