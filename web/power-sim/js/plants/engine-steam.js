/*
 * power-plant-sim / steam engine (汽力火力: ドラム型ボイラー + 再熱式蒸気タービン)
 * 純JavaScript・依存なし。ブラウザ (window.PowerPlantSimSteam) と Node (module.exports) 両対応。
 * 既存 engine.js の API 思想 (command* / getState / step(dtReal, timeScale) のサブステップ積分) を踏襲する。
 *
 * モデル方針 (詳細と出典は SPEC-steam.md):
 *  - 水・蒸気物性は IAPWS IF97 に基づく蒸気表 (飽和表・過熱表) の補間。基準点は test-steam.mjs で照合する。
 *  - ドラム水位は「結果を足し込む」のではなく、ドラム+ライザの質量収支・エネルギー収支・
 *    気泡体積収支の3つの収支式から導出する。シュリンク/スウェルは圧力変化に伴う
 *    気泡体積の膨張・収縮 (フラッシング/凝縮) の結果として現れる。
 *  - 過熱器・再熱器は金属熱容量を持つ熱交換器として解き、蒸気温度に遅れを持たせる。
 *  - タービンは段落の等エントロピー落差×内部効率で解き、金属温度から熱応力一次モデルで
 *    負荷変化率を制限する。寿命消費は不可視コストとして積算する。
 *  - 起動シーケンスは物理量によるインターロック条件で判定する。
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
  // 1. 水・蒸気物性 (IAPWS IF97 に基づく蒸気表の補間)
  // ================================================================
  // 飽和表: [p MPa, Tsat ℃, hf kJ/kg, hg kJ/kg, vf m3/kg, vg m3/kg]
  // 値は IAPWS IF97 / JSME蒸気表の公表値。臨界点近傍 (20 MPa超) は補間精度が落ちる (SPEC参照)。
  var SAT = [
    [0.005, 33.83, 141.86, 2561.2, 0.001005, 28.189],
    [0.010, 45.81, 191.81, 2584.7, 0.001010, 14.674],
    [0.025, 65.98, 271.93, 2618.3, 0.001020, 6.204],
    [0.050, 81.33, 340.54, 2645.2, 0.001030, 3.240],
    [0.100, 99.61, 417.44, 2675.1, 0.001043, 1.694],
    [0.250, 127.43, 535.37, 2716.9, 0.001065, 0.7187],
    [0.500, 151.83, 640.23, 2748.7, 0.001093, 0.3749],
    [1.000, 179.90, 762.79, 2778.1, 0.001128, 0.19444],
    [2.000, 212.38, 908.79, 2799.5, 0.001177, 0.099867],
    [3.000, 233.90, 1008.4, 2804.2, 0.001216, 0.06668],
    [5.000, 263.94, 1154.2, 2794.2, 0.001286, 0.03944],
    [7.500, 290.70, 1300.0, 2765.0, 0.001380, 0.02450],
    [10.00, 311.00, 1407.6, 2724.5, 0.001453, 0.01803],
    [12.50, 327.81, 1491.3, 2668.0, 0.001550, 0.01330],
    [15.00, 342.24, 1610.5, 2610.8, 0.001658, 0.01034],
    [17.50, 354.60, 1739.0, 2545.0, 0.001800, 0.00790],
    [20.00, 365.81, 1826.3, 2418.0, 0.002040, 0.00586],
    [22.064, 373.95, 2087.0, 2087.0, 0.003106, 0.003106]
  ];
  function satInterp(pMPa, col) {
    var p = clamp(pMPa, SAT[0][0], SAT[SAT.length - 1][0]);
    for (var i = 0; i < SAT.length - 1; i++) {
      if (p <= SAT[i + 1][0]) {
        var f = (Math.log(p) - Math.log(SAT[i][0])) / (Math.log(SAT[i + 1][0]) - Math.log(SAT[i][0]));
        return lerp(SAT[i][col], SAT[i + 1][col], f);
      }
    }
    return SAT[SAT.length - 1][col];
  }
  function tsatC(pMPa) { return satInterp(pMPa, 1); }
  function psatMPa(tC) { // Tsat表の逆引き (単調)
    var t = clamp(tC, SAT[0][1], SAT[SAT.length - 1][1]);
    for (var i = 0; i < SAT.length - 1; i++) {
      if (t <= SAT[i + 1][1]) {
        var f = (t - SAT[i][1]) / (SAT[i + 1][1] - SAT[i][1]);
        return Math.exp(lerp(Math.log(SAT[i][0]), Math.log(SAT[i + 1][0]), f));
      }
    }
    return SAT[SAT.length - 1][0];
  }
  function hfSat(p) { return satInterp(p, 2); }
  function hgSat(p) { return satInterp(p, 3); }
  function vfSat(p) { return satInterp(p, 4); }
  function vgSat(p) { return satInterp(p, 5); }
  function hfgSat(p) { return hgSat(p) - hfSat(p); }
  // 飽和液体エントロピー近似: sf ≈ ∫cp/T (0℃基準 cp=4.186 の一次近似 + 高圧補正)
  // 厳密な IF97 領域1の値とは数%ずれる。タービン落差は sf/sg を使うため SPEC に適用範囲を明記。
  function sfSat(p) {
    var T = tsatC(p) + 273.15;
    return 4.186 * Math.log(T / 273.15) * (1 - 0.06 * Math.max(0, (T - 373) / 300));
  }
  function sgSat(p) { return sfSat(p) + hfgSat(p) / (tsatC(p) + 273.15); }

  // 過熱表: 圧力ごとに [T ℃, h kJ/kg, v m3/kg] の列 (IAPWS IF97 / JSME蒸気表の公表値)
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
    var rows = SUPER[pKey];
    var t = clamp(tC, rows[0][0], rows[rows.length - 1][0]);
    for (var i = 0; i < rows.length - 1; i++) {
      if (t <= rows[i + 1][0]) {
        var f = (t - rows[i][0]) / (rows[i + 1][0] - rows[i][0]);
        return lerp(rows[i][col], rows[i + 1][col], f);
      }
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
  // 過熱蒸気 (p, T) -> h, v。飽和以下の温度では飽和蒸気として扱う (湿り域の入口近似)。
  function hSuper(pMPa, tC) {
    if (tC <= tsatC(pMPa) + 0.5) return hgSat(pMPa);
    return superInterp(pMPa, tC, 1);
  }
  function vSuper(pMPa, tC) {
    if (tC <= tsatC(pMPa) + 0.5) return vgSat(pMPa);
    return superInterp(pMPa, tC, 2);
  }
  // 過熱蒸気エントロピー近似: sg(Tsat) + cp過熱度積分 - R ln(p/psat相当)。
  // cp は過熱表の dh/dT から取るため表と整合する。
  function sSuper(pMPa, tC) {
    var ts = tsatC(pMPa);
    if (tC <= ts + 0.5) return sgSat(pMPa);
    var cp = (hSuper(pMPa, tC) - hgSat(pMPa)) / Math.max(tC - ts, 1); // 平均比熱
    return sgSat(pMPa) + cp * Math.log((tC + 273.15) / (ts + 273.15));
  }
  // 圧縮水 (給水) のエンタルピー: hf(T) を 0℃基準の積分で近似 (cp≈4.19, 高圧では圧力項を加える)
  function hWater(tC, pMPa) {
    var cp = 4.19 + 0.0011 * Math.max(0, tC - 100); // 高温側で比熱は増える
    return cp * tC + vfSat(Math.max(pMPa, 0.1)) * (pMPa - psatMPa(Math.max(tC, 1))) * 1000 * 0.9;
  }
  // 湿り蒸気: 乾き度 x から h
  function hWet(pMPa, x) { return hfSat(pMPa) + clamp(x, 0, 1) * hfgSat(pMPa); }
  // 等エントロピー膨張先のエンタルピー (タービン段落用)。湿り域では乾き度から求める。
  function hIsentropicTo(pFrom, hFrom, sFrom, pTo) {
    var sf = sfSat(pTo), sg = sgSat(pTo);
    if (sFrom >= sg) { // 膨張先でも過熱: s一定で T を逆引き
      var lo = tsatC(pTo) + 1, hi = 650;
      for (var i = 0; i < 40; i++) {
        var mid = (lo + hi) / 2;
        if (sSuper(pTo, mid) < sFrom) lo = mid; else hi = mid;
      }
      return hSuper(pTo, (lo + hi) / 2);
    }
    var x = (sFrom - sf) / (sg - sf);
    return hWet(pTo, x);
  }

  // ================================================================
  // 2. プラント定義 (代表的ドラム型汽力 600MW級)
  // ================================================================
  // 諸元の出典は SPEC-steam.md の対応表を参照。
  var PLANT = {
    id: 'steam600', name: '汽力火力 ドラム型 600MW級',
    ratedGrossMW: 600, ratedNetMW: 564,           // 所内率 6.0% (定格)
    ratedSpeedRpm: 3000,
    drumPressureRatedMPa: 18.6,                    // ドラム圧力 (最高使用 19.3 MPa)
    mainSteamPressureMPa: 17.2,                    // 過熱器出口
    mainSteamTempC: 538, reheatTempC: 538,
    reheatPressureMPa: 3.6,                        // 低温再熱 (概略: 主蒸気圧の約21%)
    condenserPressureRatedKPa: 4.9,                // 復水器真空 (冷却水 20℃時)
    mainSteamFlowRatedKgS: 530,                    // 主蒸気流量 定格
    fuelLHV_MJkg: 25.0,                            // 石炭低位発熱量 (6000 kcal/kg級)
    boilerEffRated: 0.905,                         // ボイラー効率 (LHV基準, 定格)
    drumWaterMassRatedKg: 42000,                   // ドラム+ライザ系の保有水量 (定格水位)
    drumAreaM2: 42.0,                              // ドラム水面面積 (内径 1.78 m × 胴長 約 25 m)
    hpBypassKgS: 212, lpBypassKgS: 240,            // 高圧・低圧タービンバイパス弁の容量 (定格蒸気量の約 40%)
    oilGunKgS: 4.5,                                // 軽油助燃の入熱 (石炭に直した量)
    riserVolumeM3: 95,                             // ライザ/水壁の二相容積
    drumLevelSpanMm: 600,                          // 水位計スパン ±300mm相当の正規化に使用
    feedTempRatedC: 275,                           // 最終給水温度 (高圧加熱器出口)
    turbineEtaHP: 0.85, turbineEtaIPLP: 0.88,      // タービン内部効率 (段落群)
    generatorEta: 0.985,
    auxRateRated: 0.060                            // 所内率
  };
  var INITIAL_CONDITIONS = {
    rated: { id: 'rated', name: '定格運転中', loadFrac: 1.0, started: true },
    load80: { id: 'load80', name: '80%負荷運転中', loadFrac: 0.8, started: true },
    cold: { id: 'cold', name: '冷態停止 (起動前)', loadFrac: 0, started: false }
  };

  // ================================================================
  // 3. シミュレータ本体
  // ================================================================
  function SteamSim(ic) {
    var L = ic.loadFrac;
    this.ic = ic; this.def = PLANT; this.t = 0;
    // --- 燃焼・ボイラー ---
    this.fuelFlowKgS = 61.0 * L;              // 燃料流量 (定格 約61 kg/s: 熱入力1525MW/LHV25)
    this.fuelCmdKgS = this.fuelFlowKgS;
    this.airFlowKgS = 690 * L;                // 燃焼空気 (過剰空気率 約1.2)
    this.excessO2Pct = 3.5;                   // 排ガスO2 (定格)
    this.flueTempC = 120 + 45 * L;            // 排ガス温度 (空気予熱器出口)
    this.fouling = 0;                         // 伝熱汚れ 0..1 (緩慢に進行, 同定不能係数を含む)
    this.millsRunning = L > 0 ? Math.max(2, Math.round(2 + 3 * L)) : 0; // ミル台数 (定格5台運転/6台)
    this.burning = L > 0;
    this.purgeDone = L > 0; this.purgeTimer = 0;
    // 送風機は FDF・IDF とも A/B 個別の台数管理 (実機どおり1台ずつ起動・停止する)
    this.fans = { fdfA: L > 0, fdfB: L > 0, idfA: L > 0, idfB: L > 0 };
    this.fanRunning = L > 0;
    this.bfpCmd = [L > 0, L > 0];   // 給水ポンプ (タービン駆動 A/B) の運転指令は1台ずつ。冷態停止時は両台停止で、予備の電動が自動起動して給水する
    // --- ドラム・蒸発部 (収支の状態変数) ---
    this.drumPressureMPa = PLANT.drumPressureRatedMPa * (L > 0 ? (0.55 + 0.45 * L) : 0.02);
    if (L > 0) this.drumPressureMPa = PLANT.drumPressureRatedMPa; // 定格/部分負荷とも滑圧でない定圧運転を既定とする
    this.bubbleVolumeM3 = 21.0 * Math.max(L, 0.001); // ライザ内気泡体積 (平衡値に一致させる)
    if (L === 0) this.bubbleVolumeM3 = 0;
    // 液相の質量在庫: 冷態停止時は冷態密度で通常水位 (指示 0 mm) まで水張りする
    if (L === 0) {
      var ratedVol = PLANT.drumWaterMassRatedKg * vfSat(PLANT.drumPressureRatedMPa);
      this.waterMassKg = clamp((ratedVol + 22.5 * 0.55) / vfSat(Math.max(this.drumPressureMPa, 0.02)), 5000, 90000);
    } else {
      this.waterMassKg = PLANT.drumWaterMassRatedKg;
    }
    // ドラム気相+主蒸気系の等価在庫は、初期圧力の飽和蒸気密度×等価容積で釣り合わせる
    this.steamMassDrumKg = (1 / vgSat(Math.max(this.drumPressureMPa, 0.05))) * 260;
    this.drumTopC = this.drumBotC = tsatC(Math.max(this.drumPressureMPa, 0.1013));   // ドラムの上と下の壁の温度
    this.circulationKgS = 4870 * Math.max(L, 0.001);        // 自然循環流量 (蒸発量の約9倍)
    // --- 過熱器・再熱器 (金属温度 = 熱容量の状態) ---
    this.mainSteamTempC = L > 0 ? PLANT.mainSteamTempC : 25;
    this.shMetalTempC = L > 0 ? 560 : 25;
    this.rhSteamTempC = L > 0 ? PLANT.reheatTempC : 25;
    this.rhMetalTempC = L > 0 ? 558 : 25;
    this.sprayFlowKgS = 12 * L;                             // 過熱低減 (アッテンペレータ) 流量
    // --- タービン・発電機 ---
    this.govValve = L > 0 ? clamp(0.88 * L, 0.05, 1) : 0;   // ガバナ弁開度 (定格 0.88 で余裕、部分負荷は負荷比)
    this.steamFlowKgS = PLANT.mainSteamFlowRatedKgS * L;
    this.speedRpm = L > 0 ? PLANT.ratedSpeedRpm : 0;
    this.synchronized = L > 0;
    this.turbineTripped = false;
    this.purging = false; this.rolling = false; this.feedTripped = false;
    this.hpMetalTempC = L > 0 ? 505 : 25;                   // 高圧タービン第1段金属温度
    this.ipMetalTempC = L > 0 ? 500 : 25;
    this.lifeConsumption = 0;                               // 寿命消費 (積算, 単位: 相当時間[h]換算)
    this.loadDemandMW = PLANT.ratedGrossMW * L;
    this.govAuto = true;
    // 主操作盤の機器 (表示だけだったボタンを実働化)
    this.o2Auto = true; this.o2Bias = 0;          // O2トリム: 自動では排ガスO2が 3.5% に保たれるよう過剰空気率を補正
    this.hpHeaterOn = true; this.lpHeaterOn = true;   // 給水加熱器 (高圧/低圧)
    this.msvOpen = true;                          // 主蒸気止め弁 (主操作盤)
    this.bpvMan = -1;                             // 高圧タービンバイパス弁: -1=自動, 0〜1=手動の開度
    this.lpbMan = -1; this.bpvPos = 0; this.lpbPos = 0;
    this.oilGunOn = false; this.oilKgS = 0; this.rhSprayKgS = L > 0 ? 17 / 3.6 : 0; this.flameT = 0; this.fcb = false; this.fuelBias = 0;
    this.drainOpen = false; this.svOpen = false; this.lvTripT = 0;
    this.mdbfpArmed = L > 0; this.mdbfpRunning = false;
    this.rampRateMWmin = 5;                       // 負荷変化率 [MW/min] (3/5/10 の選択)
    this.loadSlewMW = this.loadDemandMW;          // 変化率で制限された内部の負荷指令
    this.soakReleased = false; this.soakActive = false;   // タービン暖機 (1500rpm 保持)
    // --- 復水・給水 ---
    this.condPressureKPa = L > 0 ? PLANT.condenserPressureRatedKPa : 101.3;   // 冷態は真空破壊弁が開いていて大気圧
    this.cwTempC = 20; this.cwFlowFrac = 1.0;               // 冷却水
    this.feedFlowKgS = this.steamFlowKgS;
    this.feedValve = L > 0 ? clamp(0.69 * L, 0, 1) : 0; this.feedAuto = true; this.feedMode = '3element';
    this.feedTempC = L > 0 ? PLANT.feedTempRatedC : 30;
    this.deaeratorTempC = L > 0 ? 165 : 30;
    // --- 収支残差の監視 (テスト用に直近の残差を保持) ---
    this.massResidualKg = 0; this.energyResidualMW = 0;
    this.alarms = []; this.events = [];
    this._pvInit();   // 配管操作の盤の弁 (pipe-valves.js)
    // 定格で釣り合うよう同定した係数 (IC非依存, SPEC の「同定不能係数」参照)
    this.turbineCal = 1.0;
    var pc0 = this.condPressureKPa;
    this.condPressureKPa = PLANT.condenserPressureRatedKPa;   // 係数は定格の真空で決める (冷態の大気圧で決めると出力が大きく出すぎる)
    var pRated0 = this._turbinePowerMW(PLANT.mainSteamFlowRatedKgS, PLANT.mainSteamTempC, PLANT.reheatTempC);
    this.condPressureKPa = pc0;
    if (pRated0 > 1) this.turbineCal = PLANT.ratedGrossMW / pRated0;
    // 初期化直後の getState() が整合するよう初期出力・効率・水位を算出
    this.grossMW = this.synchronized ? this._turbinePowerMW(this.steamFlowKgS, this.mainSteamTempC, this.rhSteamTempC) : 0;
    this.boilerEff = this.fuelFlowKgS > 0.5 ? PLANT.boilerEffRated : 0;
    this.allowableLoadRateMWmin = 9.0;
    var liqVol0 = this.waterMassKg * vfSat(Math.max(this.drumPressureMPa, 0.02));
    var ratedLiqVol0 = PLANT.drumWaterMassRatedKg * vfSat(PLANT.drumPressureRatedMPa);
    this.levelTrueMm = (liqVol0 - ratedLiqVol0) / PLANT.drumAreaM2 * 1000;
    this.levelIndicatedMm = this.levelTrueMm + (this.bubbleVolumeM3 - 22.5) / PLANT.drumAreaM2 * 1000 * 0.55;
    this.bubbleRefM3 = this.bubbleVolumeM3; this.levelHoldMm = this.levelIndicatedMm;
    this.feedRefC = this.feedTempC; this.daRefC = this.deaeratorTempC;
    if (L > 0) {   // 運転中の初期条件は、その負荷で落ち着いた状態から始める
      for (var i = 0; i < 9000; i++) this._substep(0.5);
      this.t = 0; this.events = []; this.alarms = []; this.lifeConsumption = 0; this.fouling = 0;
    }
  }

  // ---- 熱交換の伝熱相関 (SPEC に採用式を明記) ----
  // 管内単相: Dittus-Boelter Nu = 0.023 Re^0.8 Pr^n。二相・輻射は集中定数に集約し係数は同定値。
  SteamSim.prototype._htcFoulingFactor = function () { return 1 - 0.25 * this.fouling; };

  // タービン出力: 段落群 (HP / IP+LP) の等エントロピー落差 × 内部効率 × 機械・発電機効率。
  // 抽気 (給水加熱用) は流量の一部が途中で抜けるため、段落流量で重み付ける。
  SteamSim.prototype._turbinePowerMW = function (msKgS, mainTC, rhTC) {
    if (msKgS <= 0.01) return 0;
    var pMain = PLANT.mainSteamPressureMPa, pRh = PLANT.reheatPressureMPa;
    var pCond = Math.max(this.condPressureKPa, 1.0) / 1000; // MPa
    var h1 = hSuper(pMain, mainTC), s1 = sSuper(pMain, mainTC);
    var h2s = hIsentropicTo(pMain, h1, s1, pRh);
    var h2 = h1 - PLANT.turbineEtaHP * (h1 - h2s);          // HP出口 = 低温再熱
    var h3 = hSuper(pRh, rhTC), s3 = sSuper(pRh, rhTC);
    var h4s = hIsentropicTo(pRh, h3, s3, pCond);
    var h4 = h3 - PLANT.turbineEtaIPLP * (h3 - h4s);         // LP出口 (湿り)
    var rhFlow = msKgS * 0.82;                               // 再熱流量 (HP抽気・漏れを差引)
    var lpFlow = rhFlow * 0.78;                              // IP/LP途中の抽気 (給水加熱) を差引いた等価流量
    var workKJkg = (h1 - h2) + (rhFlow / msKgS) * (h3 - h4) * (lpFlow / rhFlow + (1 - lpFlow / rhFlow) * 0.45);
    // 給水加熱器を切ると、抽気が最後まで膨張して出力が増える。低圧バイパスへ抜けた蒸気は中圧・低圧タービンで仕事をしない
    var lf = clamp(msKgS / PLANT.mainSteamFlowRatedKgS, 0, 1);
    var ext = 1 + 0.10 * lf * (1 - RF(this, 'hpHeaterOn')) + 0.08 * lf * (1 - RF(this, 'lpHeaterOn'));
    var steal = 1 - 0.7 * clamp((this.lpStealKgS || 0) / Math.max(msKgS, 1), 0, 1);
    return msKgS * workKJkg / 1000 * PLANT.generatorEta * this.turbineCal * ext * steal;
  };

  // ---- 操作API ----
  SteamSim.prototype._event = function (type, msg) {
    this.events.push({ t: this.t, type: type, msg: msg });
    if (this.events.length > 500) this.events.shift();
  };
  SteamSim.prototype._alarm = function (id, active, msg) {
    var has = this.alarms.some(function (a) { return a.id === id; });
    if (active && !has) { this.alarms.push({ id: id, msg: msg, since: this.t }); this._event('ALARM', msg); }
    if (!active && has) this.alarms = this.alarms.filter(function (a) { return a.id !== id; });
  };
  SteamSim.prototype.setLoadDemandMW = function (mw) { this.loadDemandMW = clamp(mw, 0, PLANT.ratedGrossMW * 1.05); };
  SteamSim.prototype.setFuelFlow = function (kgS) { if (this.govAuto) this.tfTrim = 0; this.fuelCmdKgS = clamp(kgS, 0, 75); this.govAuto = false; };
  SteamSim.prototype.setGovernorAuto = function (on) { if (on && !this.govAuto) this._bumpless(); this.govAuto = !!on; this.tfTrim = 0; if (on) this.govManual = false; };
  // 手動→自動・並列の時に、燃料の指令を今の値から続けて動かす (差は 5 分ほどで消す)
  SteamSim.prototype._fuelFF = function () { return 61 * (this.loadSlewMW / PLANT.ratedGrossMW) + (PLANT.drumPressureRatedMPa - this._fInd('pressure', this.drumPressureMPa)) * 10.0; };
  SteamSim.prototype._bumpless = function () { this.fuelBias = this.fuelCmdKgS - this._fuelFF(); };
  SteamSim.prototype.setGovValve = function (v) { this.govValveCmd = clamp(v, 0, 1); this.govManual = true; this.govAuto = false; };
  SteamSim.prototype.setFeedAuto = function (on) { this.feedAuto = !!on; };
  SteamSim.prototype.setFeedMode = function (m) {
    if (m !== '1element' && m !== '3element') return;
    if (m === '1element') this.feedBias = this.feedValve; // 切替時点の弁開度を1要素制御のバイアスとする
    this.feedMode = m;
  };
  SteamSim.prototype.setFeedValve = function (v) { this.feedValve = clamp(v, 0, 1); this.feedAuto = false; };
  SteamSim.prototype.setSprayFlow = function (kgS) { this.sprayFlowKgS = clamp(kgS, 0, 40); };
  SteamSim.prototype.setCoolingWater = function (frac, tempC) {
    if (frac !== undefined) this.cwFlowFrac = clamp(frac, 0, 1.2);
    if (tempC !== undefined) this.cwTempC = clamp(tempC, 0, 40);
  };
  SteamSim.prototype._millsEff = function () { return Math.max(this.millsRunning - this._fcount('mill.trip'), 0); };
  SteamSim.prototype.setMillsRunning = function (n) { this.millsRunning = clamp(Math.round(n), 0, 6); this.millsManual = true; };
  SteamSim.prototype.tripTurbine = function () {
    if (!this.turbineTripped) {
      this._bypassQuick();
      this.turbineTripped = true; this.synchronized = false; this.rolling = false; this._event('TURBINE_TRIP', 'タービントリップ');
      // タービントリップ → ボイラトリップ (バイパスの容量を超える燃焼中は、蒸気の行き場が無いので MFT)
      if (this.burning && this.fuelFlowKgS > 61 * 0.3 && !this.mftByp) { this._event('BOILER_TRIP', 'タービントリップによるボイラトリップ (MFT)'); this.mft(); }
    }
  };
  // タービンが止まった・解列した時は、行き場の無くなった蒸気の分だけバイパス弁を急いで開く
  SteamSim.prototype._bypassQuick = function () {
    if (this.bpvMan < 0 && this.burning && this.condPressureKPa < 30) { this.bypQ = Math.max(this.bpvPos, clamp(this.steamFlowKgS / PLANT.hpBypassKgS, 0, 1)); this.bypQT = 2; }   // 急開: 約 1 秒で開く
  };
  SteamSim.prototype.setOilGun = function (on) { on = !!on; if (this.oilGunOn === on) return false; this.oilGunOn = on; this._event(on ? 'OIL_ON' : 'OIL_OFF', '軽油助燃 ' + (on ? '入' : '切')); return true; };
  SteamSim.prototype.startMdbfp = function () { this.mdbfpArmed = true; if (this.mdbfpRunning) return false; if (this.bfpBroken && this.bfpBroken[2]) { this._event('IL_FAIL', '電動給水ポンプ 破損のため起動不可'); return false; } if (this._fhas('pump.failStart')) { this._event('IL_FAIL', '電動給水ポンプ 起動失敗'); return false; } this.mdbfpRunning = true; this._event('MDBFP_START', '電動給水ポンプ 起動'); return true; };
  // 止めた時、タービン駆動の 2 台が動いていれば予備 (自動起動) に戻る。足りないまま止めた時は、手で起動するまで動かない
  SteamSim.prototype.stopMdbfp = function () { this.mdbfpArmed = false; this.mdbfpTimer = 0; if (!this.mdbfpRunning) return false; this.mdbfpRunning = false; this._event('MDBFP_STOP', '電動給水ポンプ 停止'); return true; };
  SteamSim.prototype.setBpv = function (f) { this.bpvMan = f == null || f < 0 ? -1 : clamp(f, 0, 1); };
  SteamSim.prototype.setLpb = function (f) { this.lpbMan = f == null || f < 0 ? -1 : clamp(f, 0, 1); };
  SteamSim.prototype.mft = function () { // Master Fuel Trip
    this.burning = false; this.oilGunOn = false; this.fcb = false; this.fuelCmdKgS = 0; this.purgeDone = false; this.tripTurbine();
    this._event('MFT', 'MFT: 燃料遮断');
  };
  SteamSim.prototype.resetMFT = function () {
    if (!this.turbineTripped && this.burning) return false;
    this.turbineTripped = false; this.purgeDone = false; this.purging = false; this.rolling = false;
    this._event('MFT_RESET', 'MFT・トリップ リセット (再点火にはパージ要)');
    return true;
  };
  // 起動シーケンス (インターロックは物理量で判定)
  // 送風機の実効状態: 故障 fan.trip は FDF を B→A の順に落とす (盤の表示・空気量・台数はこの実効値でそろえる)
  SteamSim.prototype._effFans = function () {
    var f = this.fans || { fdfA: false, fdfB: false, idfA: false, idfB: false };
    var e = { fdfA: !!f.fdfA, fdfB: !!f.fdfB, idfA: !!f.idfA, idfB: !!f.idfB };
    var trip = Math.min(this._fcount('fan.trip'), (e.fdfA ? 1 : 0) + (e.fdfB ? 1 : 0));
    if (trip >= 1) { if (e.fdfB) e.fdfB = false; else e.fdfA = false; }
    if (trip >= 2) e.fdfA = false;
    e.nFdf = (e.fdfA ? 1 : 0) + (e.fdfB ? 1 : 0);
    e.nIdf = (e.idfA ? 1 : 0) + (e.idfB ? 1 : 0);
    e.flow = Math.min(Math.max(0, RF(f, 'fdfA') + RF(f, 'fdfB') - trip), RF(f, 'idfA') + RF(f, 'idfB'));   // 空気量は回転に合わせて増減する
    e.any = e.nFdf + e.nIdf > 0;
    e.path = e.nFdf >= 1 && e.nIdf >= 1;   // 空気の通り道 (押込・誘引が各1台以上)
    return e;
  };
  SteamSim.prototype._syncFan = function () { var e = this._effFans(); this.fanRunning = e.any; return e; };
  SteamSim.prototype._fname = function (id) { return { fdfA: '押込送風機 FDF-A', fdfB: '押込送風機 FDF-B', idfA: '誘引通風機 IDF-A', idfB: '誘引通風機 IDF-B' }[id] || id; };
  SteamSim.prototype.startFan = function (id) {
    if (!this.fans) this.fans = { fdfA: false, fdfB: false, idfA: false, idfB: false };
    if (!(id in this.fans)) id = 'fdfA';
    if (this.fans[id]) return false;
    if (this.fanBroken && this.fanBroken[id]) { this._event('IL_FAIL', this._fname(id) + ' は故障中'); return false; }
    // 押込送風機は誘引通風機が回っていないと起動できない (炉内を負圧に保つためのインターロック)
    if (id.indexOf('fdf') === 0 && !this.fans.idfA && !this.fans.idfB) { this._event('IL_FAIL', '押込送風機起動不可: 誘引通風機停止'); return false; }
    this.fans[id] = true; this._syncFan();
    this._event('FAN', this._fname(id) + ' 起動'); return true;
  };
  SteamSim.prototype.stopFan = function (id) {
    if (!this.fans) this.fans = { fdfA: false, fdfB: false, idfA: false, idfB: false };
    if (!(id in this.fans)) id = 'fdfA';
    if (!this.fans[id]) return false;
    this.fans[id] = false;
    var e = this._syncFan();
    // パージ中に空気の通り道が切れたらパージは中断 (最初からやり直し)
    if (this.purging && !e.path) { this.purging = false; this.purgeTimer = 0; this._event('PURGE_ABORT', 'パージ中断: 送風機停止'); }
    this._event('FAN_STOP', this._fname(id) + ' 停止'); return true;
  };
  SteamSim.prototype.startBfp = function (i) { // 給水ポンプ (タービン駆動) は A/B 個別。駆動蒸気が要る
    if (!this.bfpCmd) this.bfpCmd = [true, true];
    if (this.bfpCmd[i]) return false;
    if (this.bfpBroken && this.bfpBroken[i]) { this._event('IL_FAIL', '給水ポンプ BFP-' + 'AB'[i] + ' 破損のため起動不可'); return false; }
    if (this.drumPressureMPa < 1.0) { this._event('IL_FAIL', '給水ポンプ BFP-' + 'AB'[i] + ' 起動不可: 駆動蒸気なし (ドラム圧力 1.0MPa 未満)'); return false; }
    this.bfpCmd[i] = true; this._event('BFP', '給水ポンプ BFP-' + 'AB'[i] + ' 起動'); return true;
  };
  SteamSim.prototype.stopBfp = function (i) {
    if (!this.bfpCmd) this.bfpCmd = [true, true];
    if (!this.bfpCmd[i]) return false;
    this.bfpCmd[i] = false; this._event('BFP_STOP', '給水ポンプ BFP-' + 'AB'[i] + ' 停止'); return true;
  };
  /* 主操作盤の機器操作 (表示だけだったボタンを実働化) */
  SteamSim.prototype.setO2Auto = function (on) { on = !!on; if (this.o2Auto === on) return false; this.o2Auto = on; this._event(on ? 'O2_AUTO' : 'O2_MAN', 'O2トリム ' + (on ? 'AUTO' : 'MAN (補正量を保持)')); return true; };
  SteamSim.prototype.setHpHeater = function (on) { on = !!on; if (this.hpHeaterOn === on) return false; this.hpHeaterOn = on; this._event(on ? 'HTR_IN' : 'HTR_OUT', '高圧給水加熱器 ' + (on ? '入' : '切')); return true; };
  SteamSim.prototype.setLpHeater = function (on) { on = !!on; if (this.lpHeaterOn === on) return false; this.lpHeaterOn = on; this._event(on ? 'HTR_IN' : 'HTR_OUT', '低圧給水加熱器 ' + (on ? '入' : '切')); return true; };
  SteamSim.prototype.toggleMsv = function () { this.msvOpen = !this.msvOpen; this._event(this.msvOpen ? 'MSV_OPEN' : 'MSV_CLOSE', '主蒸気止め弁 ' + (this.msvOpen ? '開' : '閉')); return this.msvOpen; };
  SteamSim.prototype.toggleBpv = function () { this.bpvMan = this.bpvMan >= 0 ? -1 : 1; this.lpbMan = this.bpvMan; this._event(this.bpvMan >= 0 ? 'BPV_MAN' : 'BPV_AUTO', 'タービンバイパス弁 ' + (this.bpvMan >= 0 ? '手動 開' : '自動へ復帰')); return this.bpvMan; };
  SteamSim.prototype.releaseSoak = function () { if (!this.soakActive) return false; this.soakReleased = true; this._event('SOAK_RELEASE', 'タービン暖機 解除 (運転員操作)'); return true; };
  SteamSim.prototype.setRampRate = function (r) { r = +r; if (r !== 3 && r !== 5 && r !== 10) return false; if (this.rampRateMWmin === r) return false; this.rampRateMWmin = r; this._event('RAMP_RATE', '負荷変化率 ' + r + ' MW/min'); return true; };
  SteamSim.prototype.commandPurge = function () {
    if (!this._effFans().path) { this._event('IL_FAIL', 'パージ不可: 送風機停止 (FDF・IDF 各1台以上が必要)'); return false; }
    this.purging = true; this.purgeTimer = 0; this._event('PURGE', '炉内パージ開始 (空気量30%以上で5分相当を加速判定)');
    return true;
  };
  SteamSim.prototype.commandIgnite = function () {
    if (!this.purgeDone && !this.purgeByp) { this._event('IL_FAIL', '点火不可: パージ未完了'); return false; }
    if (Math.abs(this.levelIndicatedMm) > 250) { this._event('IL_FAIL', '点火不可: ドラム水位 ' + this.levelIndicatedMm.toFixed(0) + ' mm (±250 mm 以内が必要)'); return false; }
    this.burning = true; this.oilGunOn = true; this.fcb = false; this.flameT = 0; this.lvTripT = 0; if (this.millsRunning < 2) this.millsRunning = 2;
    if (this.fuelCmdKgS < 12) this.fuelCmdKgS = 12;
    this._event('IGNITE', '点火'); return true;
  };
  SteamSim.prototype.commandRollTurbine = function () {
    if (!this.msvOpen) { this._event('IL_FAIL', 'タービン起動不可: 主蒸気止め弁 閉'); return false; }
    if (this.mainSteamTempC < 420) { this._event('IL_FAIL', 'タービン起動不可: 主蒸気温度 ' + this.mainSteamTempC.toFixed(0) + '℃ < 420℃'); return false; }
    if (this.drumPressureMPa < 8.0) { this._event('IL_FAIL', 'タービン起動不可: ドラム圧力不足'); return false; }
    if (this.stOilOk === false) { this._event('IL_FAIL', 'タービン起動不可: EHC 制御油圧なし (止め弁が開かない)'); return false; }
    if (this.condPressureKPa > 12) { this._event('IL_FAIL', 'タービン起動不可: 復水器真空不良'); return false; }
    this.rolling = true; this.turbineTripped = false; this.soakReleased = false; this._event('ROLL', 'タービン起動 (昇速開始)');
    return true;
  };
  SteamSim.prototype.commandSynchronize = function () {
    if (this.speedRpm < 2970 || this.speedRpm > 3030) { this._event('IL_FAIL', '並列不可: 回転数 ' + this.speedRpm.toFixed(0) + ' rpm が定格±1%外'); return false; }
    // 並列した時の負荷: 昇速に使っていた蒸気 (約 5%) から始め、負荷設定 60 MW へ変化率どおりに上げる (前の運転の負荷は引き継がない)
    this.synchronized = true; this.fcb = false; this.govManual = false; this.loadDemandMW = 60;
    this.govValve = clamp(0.88 * 25 / PLANT.mainSteamFlowRatedKgS / clamp((this.drumPressureMPa - 1.4) / PLANT.mainSteamPressureMPa, 0.2, 1.15), 0.03, 0.2);
    this.loadSlewMW = Math.max(25, this._turbinePowerMW(Math.min(this.steamFlowKgS, 25), this.mainSteamTempC, this.rhSteamTempC));
    this._bumpless(); this.govAuto = true; this.tfTrim = 0;
    this._event('SYNC', '発電機並列');
    return true;
  };
  // 解列(発電機の遮断器を開く。2026-12-12 ピストル形の開閉器で追加)。タービンは調速機で定格回転を保ち、蒸気はバイパスへ逃がす
  SteamSim.prototype.commandOpenBreaker = function () {
    if (!this.synchronized) return false;
    this._bypassQuick(); this.synchronized = false;
    if (this.burning && this.fuelFlowKgS > 15) { this.fcb = true; this.oilGunOn = true; this.govAuto = true; this.govManual = false; this._event('FCB', '負荷遮断: 燃料を 25 % まで絞る'); }
    if (!this.turbineTripped) { this.rolling = true; this.soakReleased = true; }   // 暖機の保持はしない(すでに温まっている)
    this._event('UNSYNC', '発電機解列');
    return true;
  };

  // ---- 1サブステップ ----
  SteamSim.prototype._substep = function (dt) {
    this.t += dt;
    this._pvStep(dt);
    var P = PLANT;
    var pDrum = Math.max(this.drumPressureMPa, 0.02);
    var Tsat = tsatC(pDrum), hf = hfSat(pDrum), hg = hgSat(pDrum), hfg = Math.max(hg - hf, 50);
    var vf = vfSat(pDrum), vg = vgSat(pDrum);

    // ===== 燃焼・空気 (質量収支: 空気は燃料に対し過剰空気率で追随、O2トリム) =====
    // 協調運転や燃料増加時に必要なミル台数 (2〜5台) を自動ステージング (手動指定時は尊重)
    if (this.burning && !this.millsManual) {
      var reqMills = clamp(Math.ceil(Math.max(this.fuelCmdKgS, 1) / 15), 2, 5);
      if (reqMills > this.millsRunning) this.millsRunning = reqMills;
    }
    // ミル台数が燃料上限を決める (1台あたり定格燃料の約25%)
    // 故障: ミルの停止 (止まったミルは数に入らない。予備のミルは運転員が起動する)
    var millsEff = this._millsEff();
    var fuelMax = millsEff * 16 + (this.oilGunOn ? P.oilGunKgS : 0);
    if (this.burning && millsEff < 1) { this.mft(); this._event('BOILER_TRIP', '全ミル停止 (燃料喪失) により MFT'); }
    var fuelTarget = this.burning ? Math.min(this.fuelCmdKgS, fuelMax) : 0;
    // 燃焼制御のクロスリミット: 燃料は今の空気量で燃やせる分まで (送風機の故障の時に燃料過多にしない)
    if (this.burning) fuelTarget = Math.min(fuelTarget, this.airFlowKgS / (9.6 * 1.05));
    this.fuelFlowKgS += (fuelTarget - this.fuelFlowKgS) * (1 - Math.exp(-dt / (this.burning ? (this.fcb ? 6 : 20) : 1.5))); // ミル応答の遅れ。MFT では給炭機・ミルが止まり、燃料は数秒で切れる
    // 軽油助燃: 入熱の一部を軽油が受け持ち、その分だけ石炭が減る。炎を支えるので、低い負荷でも火が消えない
    this.oilKgS += ((this.oilGunOn && this.burning ? P.oilGunKgS : 0) - this.oilKgS) * (1 - Math.exp(-dt / (this.burning ? 8 : 1.5)));
    this.coalKgS = Math.max(0, this.fuelFlowKgS - this.oilKgS);
    // 火炎消失: 石炭だけで、動いているミルの給炭が少なすぎる (約 28% 未満) と炎が保てない
    if (this.burning && this.oilKgS < P.oilGunKgS * 0.5 && this.coalKgS < millsEff * 16 * 0.28) {
      this.flameT += dt;
      if (this.flameT > 20 && !this.flameByp) { this.mft(); this._event('BOILER_TRIP', '火炎消失 (給炭量 低・軽油助燃なし) により MFT'); }
    } else this.flameT = 0;
    var stoichAir = 9.6; // 石炭1kgあたり理論空気量 [kg/kg] (代表的瀝青炭の元素組成から)
    var lambdaTarget = 1.20 + 0.25 * Math.max(0, 0.4 - this.fuelFlowKgS / 61) + this.o2Bias; // 低負荷で過剰空気率は上がる。o2Bias は O2トリムの補正
    var ef = this._syncFan();
    var airDemand = Math.max(this.fuelFlowKgS * stoichAir * lambdaTarget, this.purging ? 260 : (this.burning ? 120 : 0));
    // 送風機の容量: FDF・IDF とも 1 台で定格空気量の約 60%。実際に流せる量は両方のうち少ない側で決まる
    var airCap = Math.min(0.6 * ef.flow, 1) * 61 * stoichAir * 1.2;
    var airTarget = Math.min(airDemand, airCap);
    if (this.burning && !ef.path) { this.mft(); this._event('BOILER_TRIP', '送風機全停止 (空気の通り道なし) により MFT'); }
    this.airFlowKgS += (airTarget - this.airFlowKgS) * (1 - Math.exp(-dt / 8));
    var lambda = this.fuelFlowKgS > 0.5 ? this.airFlowKgS / (this.fuelFlowKgS * stoichAir) : 2.0;
    this.excessO2Pct += (Math.max((lambda - 1) / lambda * 21 * 0.92, 0) - this.excessO2Pct) * (1 - Math.exp(-dt / 15));
    // O2トリム: 自動では排ガスO2が 3.5% に保たれるよう過剰空気率の補正量を積分する。手動では補正量をそのまま保持
    if (this.o2Auto && this.burning) this.o2Bias = clamp(this.o2Bias + (3.5 - this.excessO2Pct) * 0.0008 * dt, -0.18, 0.18);
    // パージ判定: 空気量が定格の25%以上で継続したら完了 (実時間は加速して判定)
    if (this.purging) {
      if (this.airFlowKgS > 200) this.purgeTimer += dt;
      if (this.purgeTimer > 30) { this.purging = false; this.purgeDone = true; this._event('PURGE_DONE', 'パージ完了'); }
    }

    // ===== ボイラー効率 (損失法の簡略: 乾き排ガス損失 + 未燃分 + 放射損失) =====
    this.flueTempC += ((120 + 45 * (this.fuelFlowKgS / 61) + 30 * this.fouling) - this.flueTempC) * (1 - Math.exp(-dt / 120));
    var flueLoss = 0.055 + 0.00016 * (this.flueTempC - 130) + 0.028 * Math.max(0, lambda - 1.2);
    var unburned = this.fuelFlowKgS > 1 ? clamp(0.012 + 0.05 * Math.pow(Math.max(0, 1.05 - lambda), 2) + 0.004 * Math.max(0, 5 - this.millsRunning) * 0, 0.008, 0.06) : 0;
    var boilerEff = clamp(1 - flueLoss - unburned - 0.006, 0.80, 0.93);
    this.boilerEff += ((this.fuelFlowKgS > 0.5 ? boilerEff : 0) - this.boilerEff) * (1 - Math.exp(-dt / 8));   // 燃やしていない間は 0 (冷えたボイラで 90 % と出ていた。2026-12-31)
    // 燃える量は空気で制限される (空気不足では燃え残りが出る)
    var fuelBurnKgS = Math.min(this.fuelFlowKgS, this.airFlowKgS / stoichAir);
    var heatInputMW = fuelBurnKgS * P.fuelLHV_MJkg; // MW (MJ/kg × kg/s)
    var heatToSteamMW = heatInputMW * boilerEff;

    // ===== 蒸発部 (水壁) の熱吸収と蒸気発生 =====
    // 熱配分 (定格熱収支から): 蒸発部 約30% / 過熱器 約35% / 再熱器 約13% / 節炭器 約22%
    // 蒸発部の30%は m_s×hfg (530kg/s×約750kJ/kg≈400MW) と対応する。
    // 給水が冷たい (加熱器を切った) 時は、同じ燃料で作れる蒸気が減る
    var coldFeed = clamp((this.feedRefC - this.feedTempC) / 110, 0, 2.2);
    var qEvapMW = heatToSteamMW * 0.265 * (1 - 0.14 * coldFeed);
    // 消火の後: 炉と配管からの放熱と、送風機が通す冷たい空気で、ゆっくり冷える
    var qLossMW = (2.0 + (ef.path ? 3.0 : 0) + 3.0 * clamp(this.airFlowKgS / 260, 0, 1)) * clamp((Tsat - 30) / 330, 0, 1);
    // 蒸気発生量: 節炭器出口水はほぼ飽和水でドラムに入るため、蒸発量 = 熱吸収 / 潜熱
    // 圧力が下がると潜熱は増えるが、節炭器で飽和水まで温める熱はその分減る。負荷運転中 (給水が十分に流れている間) は、
    // 給水から飽和蒸気までの熱の比で数える (潜熱だけで数えると、圧力の低下が自分で加速して熱が消えていた)
    var hR = P.drumPressureRatedMPa, hfwR = hWater(P.feedTempRatedC, hR), ecoW = clamp((this.steamFlowKgS / P.mainSteamFlowRatedKgS - 0.15) / 0.15, 0, 1);
    var hEvap = hfg + (hfgSat(hR) * (hgSat(pDrum) - hfwR) / (hgSat(hR) - hfwR) - hfg) * ecoW;
    var evapKgS = qEvapMW * 1000 / Math.max(hEvap, 100);
    var lossKgS = this.burning ? 0 : qLossMW * 1000 / Math.max(hfg, 100);   // 冷えて水に戻る蒸気
    // 自然循環: 循環流量は駆動力 (密度差×高さ) と圧損の釣合いで決まる。簡略に蒸発量と圧力から。
    this.circulationKgS += ((evapKgS * (9 + 3 * (1 - pDrum / 20))) - this.circulationKgS) * (1 - Math.exp(-dt / 10));

    // ===== タービン蒸気消費 (ガバナ弁: 圧力×開度×流量特性) =====
    var loadFracNow = this.steamFlowKgS / P.mainSteamFlowRatedKgS;
    // ランバック: 補機 (給水ポンプ・送風機・ミル) が止まった時、ユニットの負荷指令を残った補機で出せる所まで自動で下げる (50%/分)
    // (故障 runback.fail ではこれが働かず、運転員が手で下げる)
    var nFanRB = 2 - Math.min(ef.nFdf, ef.nIdf);
    // ミルが足りない: 燃やせる量に見合う所まで下げ終わるまで続ける (途中で止めると、圧力が下がり続ける)
    this.millRB = this._fcount('mill.trip') + (this.millTripN || 0) > 0 || millsEff * 16 + (this.oilGunOn ? P.oilGunKgS : 0) < 61 * 0.98 * this.loadSlewMW / P.ratedGrossMW || (!!this.millRB && this.loadDemandMW > this._millsEff() * 16 / 61 * 0.9 * P.ratedGrossMW + 0.5);
    var nMillRB = this.millRB ? 1 : 0, nExt = this.extCapMW != null ? 1 : 0, nEnv = this.envCapMW != null ? 1 : 0;
    if (nMillRB && this.synchronized && this.burning && millsEff <= 2) this.oilGunOn = true;   // ミルが 2 台以下になったら、助燃で炎と熱を補う
    if (nExt && this.synchronized && this.burning && this.loadDemandMW > this.extCapMW) this.oilGunOn = true;   // 25% まで下げるので、助燃を入れて炎を支える
    // 給水ポンプで送れる量 (前の 1 歩。弁を閉めた・ポンプが止まった) が定格に足りない時もランバック
    var bfpNow = this.bfpCapNow == null ? 1e9 : this.bfpCapNow, nBfpRB = bfpNow < Math.max(P.mainSteamFlowRatedKgS * 1.02, 0) ? 1 : 0;
    if (nBfpRB) { if (this.bfpLowT == null) this.bfpLowT = this.t; } else this.bfpLowT = null;   // 予備が 8 秒たっても起動しない時は、予備を数に入れない
    if ((nFanRB + nBfpRB + nMillRB + nExt + nEnv) > 0 && this.govAuto && this.synchronized && !this._fhas('runback.fail')) {
      var capMW = P.ratedGrossMW;
      if (nFanRB) capMW = Math.min(capMW, (2 - nFanRB) * 0.55 * P.ratedGrossMW);
      if (nBfpRB) capMW = Math.min(capMW, (bfpNow + (this.mdbfpRunning || !this.mdbfpDue || (this._fhas('pump.failStart') && this.t - (this.bfpLowT || this.t) > 8) ? 0 : 160)) / P.mainSteamFlowRatedKgS * 0.9 * P.ratedGrossMW);
      if (nMillRB) capMW = Math.min(capMW, this._millsEff() * 16 / 61 * 0.9 * P.ratedGrossMW);
      if (nExt) capMW = Math.min(capMW, this.extCapMW);
      if (nEnv) capMW = Math.min(capMW, this.envCapMW);   // 排ガス規制 保護 (steam-bop)
      if (this.loadDemandMW > capMW + 0.5) {
        if (!this.runbackActive) { this.runbackActive = true; this._event('RUNBACK', 'ランバック: 負荷指令を ' + capMW.toFixed(0) + ' MW へ'); }
        this.loadDemandMW = Math.max(capMW, this.loadDemandMW - P.ratedGrossMW * (nBfpRB ? 1.0 : 0.5) / 60 * dt);   // 給水ポンプは水位に余裕が無いので 2 倍の速さ
      } else this.runbackActive = false;
    } else this.runbackActive = false;
    // 負荷指令のスルー: 盤で選んだ変化率 [MW/min] で内部指令を負荷指令へ寄せる
    // ランバック中は変化率をかけず、ランバックが下げた指令 (50%/分) にそのまま従う (残った補機の能力を超えないため)
    if (this.runbackActive && this.loadSlewMW > this.loadDemandMW) this.loadSlewMW = this.loadDemandMW;
    this.loadSlewMW +=clamp(this.loadDemandMW - this.loadSlewMW, -this.rampRateMWmin / 60 * dt, this.rampRateMWmin / 60 * dt);
    if (this.govAuto && this.synchronized && this.burning) {
      // 協調制御 (ボイラーフォロー側): 燃料指令 = 負荷FF + ドラム圧力トリムで圧力を保持する
      this.fuelBias *= Math.exp(-dt / 300);
      this.fuelCmdKgS = clamp(this._fuelFF() + this.fuelBias, 12, 75);   // 16% より下げない (最低の燃焼量。余った蒸気はバイパスへ)
        // 圧力は圧力計の指示を使う
    } else if (this.fcb && this.govAuto && this.burning) {
      this.fuelCmdKgS = Math.max(15, this.fuelCmdKgS - 6 * dt);   // 負荷遮断: 燃料を 25% まで一気に絞り、残りの蒸気はバイパスで逃がす
    }
    if (this.govAuto && this.synchronized && !this.turbineTripped) {
      // 負荷制御: 目標出力へ弁を動かす (比例+上限レート)
      var grossEst = this._turbinePowerMW(this.steamFlowKgS, this.mainSteamTempC, this.rhSteamTempC);
      var err = this.loadSlewMW - grossEst;
      this.govValve = clamp(this.govValve + clamp(err * 0.0005, -0.008, 0.008) * dt, 0, 1);
    } else if (this.govManual && this.govValveCmd !== undefined) {
      this.govValve += clamp(this.govValveCmd - this.govValve, -dt / 30, dt / 30);
    } else if (this.synchronized && !this.turbineTripped && this.burning) {
      // ボイラマスタ手動 (タービン追従): ガバナ弁が主蒸気圧力を保つ。燃料を手で下げれば、圧力を保ったまま出力が下がる
      // 弁 = 燃料に見合う開度 (先行) + 圧力偏差の比例と、ゆっくりした補正 (比例が無いと、圧力と出力がいつまでも揺れる)
      this.tfTrim = clamp((this.tfTrim || 0) + (pDrum - P.drumPressureRatedMPa) * 0.0003 * dt, -0.15, 0.15);
      var tfTgt = clamp(0.88 * this.fuelCmdKgS / 61 + this.tfTrim + (pDrum - P.drumPressureRatedMPa) * 0.2, 0, 1);
      this.govValve = clamp(this.govValve + clamp(tfTgt - this.govValve, -0.008 * dt, 0.008 * dt), 0, 1);
    }
    var tvS = this._fv('valve.turbineStuck'); if (tvS != null) this.govValve = tvS;
    if (this.turbineTripped) this.govValve = Math.max(0, this.govValve - dt / 2);
    var valveFlowKgS = 0;
    if ((this.synchronized || this.rolling) && !this.turbineTripped) {
      // 弁流量: 開度 × (主蒸気圧/定格) × 定格流量 / 0.88 (定格開度で釣合うよう校正)
      valveFlowKgS = this.govValve / 0.88 * clamp((pDrum - 1.4) / P.mainSteamPressureMPa, 0, 1.15) * P.mainSteamFlowRatedKgS;
      if (this.rolling && !this.synchronized) valveFlowKgS = Math.min(valveFlowKgS, 25); // 昇速中は少量
    }
    if (!this.msvOpen) valveFlowKgS = 0;   // 主蒸気止め弁 (主操作盤) が閉じればタービンへは流れない
    // 高圧タービンバイパス弁: 自動は圧力の逃がし (並列中は 19.16 MPa から、解列中は 18.3 MPa から) と、昇圧中の過熱器の冷却・主蒸気管の暖め
    // 並列中でも負荷が低い間 (180 MW まで) は、最低の燃焼量で余る蒸気を 18.65 MPa から逃がす
    var bpvSet = lerp(18.65, P.drumPressureRatedMPa * 1.03, clamp((this.loadSlewMW - 180) / 60, 0, 1));
    var bpvTgt = this.synchronized ? clamp((pDrum - bpvSet) / 1.0, 0, 1) : clamp((pDrum - 18.3) / 0.6, 0, 1);
    if (this.burning && !this.synchronized && pDrum > 0.5) {
      var warmRamp = clamp((pDrum - 0.5) / 1.5, 0, 1);
      bpvTgt = Math.max(bpvTgt, clamp(evapKgS * 0.35 * warmRamp, 0, 55) / (P.hpBypassKgS * clamp(pDrum / P.drumPressureRatedMPa, 0.05, 1)));
    }
    if (this.bpvMan >= 0) bpvTgt = this.bpvMan;
    var lpTgt = this.lpbMan >= 0 ? this.lpbMan : bpvTgt;
    if (this.condPressureKPa > 30) { bpvTgt = 0; lpTgt = 0; }   // 復水器の真空が悪いと蒸気を受けられない
    if (this.bypQT > 0) { this.bypQT -= dt; bpvTgt = Math.max(bpvTgt, this.bypQ); lpTgt = Math.max(lpTgt, this.bypQ); }
    var bRate = this.bypQT > 0 ? 1 : 4;
    // 手動では全行程 40 秒でゆっくり動く (開きすぎて中低圧タービンの蒸気が急に無くならないように。推定)。自動の逃がしと急開は速い
    var bMan = !(this.bypQT > 0), hs = bMan && this.bpvMan >= 0 ? 40 : 0, ls = bMan && this.lpbMan >= 0 ? 40 : 0;
    this.bpvPos += clamp(clamp(bpvTgt, 0, 1) - this.bpvPos, -dt / (hs || 8), dt / (hs || bRate));
    this.lpbPos += clamp(clamp(lpTgt, 0, 1) - this.lpbPos, -dt / (ls || 8), dt / (ls || bRate));
    var bypassKgS = P.hpBypassKgS * this.bpvPos * clamp(pDrum / P.drumPressureRatedMPa, 0, 1.15);
    // 主蒸気元弁 (ボイラ出口の 2 系列、電動)。タービンとバイパスはこの下流
    var bsvF = (this.pvF('bsv1') + this.pvF('bsv2')) / 2;
    valveFlowKgS *= bsvF; bypassKgS *= bsvF;
    // ドラムの電磁逃がし弁 (ERV ×2。手で開ける、または 19.6 MPa で自動で開く。1 弁で定格蒸気量の約 6%)
    var erv = 0; for (var ek = 1; ek <= 2; ek++) erv += Math.max(this.pvPos('erv' + ek), pDrum > 19.6 ? 1 : 0);
    this.ervKgS = erv * 0.06 * P.mainSteamFlowRatedKgS * clamp(pDrum / P.drumPressureRatedMPa, 0, 1.2);
    // ドラムの安全弁 (ばね式): 19.9 MPa で吹き、19.2 MPa まで下がると閉じる
    if (pDrum > 19.9) this.svOpen = true; else if (pDrum < 19.2) this.svOpen = false;
    this.svKgS = this.svOpen ? 0.55 * P.mainSteamFlowRatedKgS * clamp(pDrum / P.drumPressureRatedMPa, 0, 1.2) : 0;
    // タービンのドレン弁: 開いている間は主蒸気の一部が復水器へ抜ける
    this.drainKgS = (this.drainF == null ? +!!this.drainOpen : this.drainF) * 10 * clamp((pDrum - 0.3) / P.drumPressureRatedMPa, 0, 1.1) * bsvF;
    // 低圧バイパス弁: 高圧バイパスを通った蒸気を再熱器から復水器へ流す。足りなければ再熱器の安全弁から大気へ出る (その分の水は戻らない)
    var lpCap = P.lpBypassKgS * this.lpbPos;
    this.rhsvKgS = this.synchronized ? 0 : Math.max(0, bypassKgS - lpCap);
    this.lpStealKgS = this.synchronized ? Math.min(Math.max(0, lpCap - bypassKgS) * clamp(this.steamFlowKgS / P.mainSteamFlowRatedKgS, 0, 1), this.steamFlowKgS * 0.7) : 0;
    this.bypassNowKgS = bypassKgS;
    this.condBypKgS = bypassKgS - this.rhsvKgS + this.drainKgS;   // 復水器に入る分
    this.pipeDrnKgS = PPV && PPV.drnFrac ? PPV.drnFrac(this, 'bsvDrn', P.mainSteamPressureMPa) * P.mainSteamFlowRatedKgS : 0;   // 開いた主蒸気管ドレン弁から抜ける蒸気 (戻らない)
    var steamOutKgS = valveFlowKgS + bypassKgS + this.ervKgS + this.svKgS + this.drainKgS + this.pipeDrnKgS;
    this.steamFlowKgS += (valveFlowKgS - this.steamFlowKgS) * (1 - Math.exp(-dt / 2));

    // ===== ドラム収支 (本モデルの核) =====
    // (1) 液相質量収支: dMw/dt = 給水 - 循環への流出(=蒸発+ブロー) ... ライザと一体で扱う:
    //     dMw/dt = feed - evapFromLiquid, ここで蒸発は液相から気相への相変化。
    // (2) 気相質量収支: dMs/dt = evap - steamOut (ドラム気相+蒸気管の等価在庫で圧力を決める)
    // (3) 気泡体積収支: dVb/dt = 気泡生成 (蒸発による体積生成) - 気泡流出 (循環による持出し)
    //                    + 圧力変化による膨張/収縮・フラッシング (エネルギー収支由来)
    // 圧力: 気相在庫と飽和関係から決まる。等価気相容積 VgEq で圧縮性を表す。
    var VgEq = 260; // ドラム気相+主蒸気管+過熱器の等価容積 [m3] (同定係数, SPEC参照)
    var dMs = (evapKgS - steamOutKgS - lossKgS);
    this.steamMassDrumKg = Math.max(50, this.steamMassDrumKg + dMs * dt);
    // 飽和蒸気密度 rho_g = 1/vg(p)。在庫と容積から圧力を陰的に更新する (陽解法の一次近似):
    var rhoG = 1 / vg;
    var pFromInventory = pDrum * (this.steamMassDrumKg / (rhoG * VgEq));
    var dpInventory = (pFromInventory - pDrum) * clamp(dt / 3, 0, 1);
    // エネルギー収支由来の圧力変化: 蒸発部熱入力と蒸気持出しエンタルピーの差が飽和系の内部エネルギーを変える
    var dU_MW = qEvapMW - evapKgS * hEvap / 1000; // 蒸発に使われた分を除く余剰/不足
    var dpEnergy = dU_MW * dt * 0.0016 * (pDrum / 18.6);
    var pNew = clamp(pDrum + dpInventory + dpEnergy, 0.02, 21.5);
    var dpdt = (pNew - pDrum) / dt;
    this.drumPressureMPa = pNew;
    // ドラムの上と下の壁の温度: 上 (蒸気に触れる) は、蒸気が凝縮する時はすぐ熱くなるが、圧力が下がる時は蒸気が過熱されて冷めにくい。
    // 下 (水に触れる) は水の温度について行く。循環が弱い点火の初めは水がよどみ、遅れる。時定数は推定。上下の差の制限は 50 ℃
    var tsW = tsatC(Math.max(pNew, 0.1013)), circ = clamp(this.circulationKgS / 1200, 0, 1);
    if (pNew > 0.12 || this.burning) {
      this.drumTopC += (tsW - this.drumTopC) * (1 - Math.exp(-dt / (tsW > this.drumTopC ? 180 : 3600)));
      this.drumBotC += (tsW - this.drumBotC) * (1 - Math.exp(-dt / (1500 - 1100 * circ)));
    } else { this.drumTopC += (30 - this.drumTopC) * dt / 90000; this.drumBotC += (30 - this.drumBotC) * dt / 90000; }

    // フラッシング/凝縮: 圧力変化で飽和温度が変わり、保有水の顕熱が蒸発/凝縮に回る
    // dTs/dp は飽和表から数値微分。発生蒸気量 = Mw * cp_l * (-dTsat/dt) / hfg (減圧で正=フラッシング)
    var dTsDp = (tsatC(Math.min(pDrum * 1.02, 22)) - tsatC(pDrum * 0.98)) / (pDrum * 0.04); // ℃/MPa
    var cpL = 5.2; // 高圧飽和水の比熱 [kJ/kgK] (温度で増える実効値)
    var flashKgS = this.waterMassKg * cpL * (-dTsDp * dpdt) / hfg;
    flashKgS = clamp(flashKgS, -evapKgS * 0.9 - 20, 300);
    // 気泡体積収支: 生成 (蒸発+フラッシュが作る気泡体積) - 流出 (循環流がドラムへ運び分離される分)
    var bubbleGenM3S = (evapKgS + flashKgS) * vg;
    // 流出: 循環による持出し + 浮力分離 (低圧時は液気密度比が大きく気泡の浮上分離が速い; 定格18.6MPaでは係数1.0)
    var lowPressSlip = clamp(Math.pow(vg / vgSat(P.drumPressureRatedMPa), 0.55), 1.0, 12.0);
    var bubbleOutM3S = this.bubbleVolumeM3 * ((this.circulationKgS / Math.max(this.waterMassKg, 1)) * 1.15 + 0.03 * lowPressSlip);
    var pressureExpansionM3S = -this.bubbleVolumeM3 * (dpdt / Math.max(pDrum, 0.1)) * 0.85; // 既存気泡の等温膨張
    this.bubbleVolumeM3 = clamp(this.bubbleVolumeM3 + (bubbleGenM3S - bubbleOutM3S + pressureExpansionM3S) * dt, 0, P.riserVolumeM3 * 0.85);
    // 液相質量収支 (真の在庫)
    // 未並列の冷態昇圧時は熱膨張・スウェルによる満水を防ぐ起動ブロー (水位逃し弁) が自動動作する
    var startupDrainKgS = (!this.synchronized && this.feedAuto && this.levelIndicatedMm > 30)
      ? clamp((this.levelIndicatedMm - 30) * 4.5, 0, 500) : 0;
    var blowKgS = 0.005 * evapKgS + startupDrainKgS; // 連続ブロー 約0.5% + 起動水位逃し
    var leakKgS = this._fsum('leak.tube'); // 故障: 水壁管の漏れ (炉内へ吹き出す)
    var dMw = this.feedFlowKgS - evapKgS - blowKgS - leakKgS + lossKgS;
    // フラッシュは液相を減らし気相を増やす内部相変化として両収支に入れる:
    dMw -= flashKgS;
    this.steamMassDrumKg += flashKgS * dt;
    var mwPrev = this.waterMassKg;
    this.waterMassKg = clamp(this.waterMassKg + dMw * dt, 5000, 90000);
    this.massResidualKg = (this.waterMassKg - mwPrev) - dMw * dt; // 陽解法なので 0 (クランプ時のみ非0)
    this.energyResidualMW = dU_MW - dpEnergy / Math.max(dt, 1e-9) / (0.0016 * (pDrum / 18.6)); // 監視用 (定義上 0 近傍)

    // 水位換算: 真水位は液相体積から、指示水位は気泡体積の定格比偏差を加える
    // (ドラム水位計はライザ側の見かけを含む)。気泡が増えれば保有水が同じでも指示は上がる。
    var liquidVolM3 = this.waterMassKg * vf;
    var ratedLiquidVol = P.drumWaterMassRatedKg * vfSat(P.drumPressureRatedMPa);
    this.levelTrueMm = (liquidVolM3 - ratedLiquidVol) / P.drumAreaM2 * 1000;
    // 指示水位: ライザ気泡が液体をドラム側へ押し上げる分、水位計は真の在庫水位より高く読む。
    // 基準は定格平衡の気泡体積 (22.5 m3)。気泡体積そのものは上の気泡体積収支で決まるため、
    // 減圧時のフラッシングと気泡膨張がそのまま指示水位の上昇 (スウェル) になる。
    this.levelIndicatedMm = this.levelTrueMm + (this.bubbleVolumeM3 - 22.5) / P.drumAreaM2 * 1000 * 0.55;
    // 保有水位: 泡の一時的な増減 (スウェル・シュリンク) を除いた水位。泡の量が落ち着けば指示と同じになる
    this.bubbleRefM3 += (this.bubbleVolumeM3 - this.bubbleRefM3) * (1 - Math.exp(-dt / 60));
    this.levelHoldMm = this.levelTrueMm + (this.bubbleRefM3 - 22.5) / P.drumAreaM2 * 1000 * 0.55;

    // ===== 給水制御 (3要素: 水位 + 蒸気流量FF + 給水流量カスケード / 1要素: 水位のみ) =====
    if (this.feedAuto) {
      var lvl = this._fInd('level', this.levelIndicatedMm); // 給水制御は水位計の指示で動く
      var trim = clamp(-lvl * 0.0012, -0.15, 0.15);
      if (this.feedMode === '3element') {
        var ff = steamOutKgS / P.mainSteamFlowRatedKgS;
        // 定格 (ff=1, 水位0) で弁開度 0.69 となり、下のポンプ特性と合わせて 530 kg/s で釣り合う
        this.feedValve = clamp(ff * 0.69 + trim, 0, 1);
      } else {
        // 1要素: 水位偏差だけで動くため、スウェル時に逆方向へ動く (補償できない)
        this.feedValve = clamp((this.feedBias !== undefined ? this.feedBias : 0.6) + trim, 0, 1);
      }
    }
    // 給水ポンプ保護: 水位異常高で給水を遮断 (ドラム満水防止のインターロック)
    if (this.levelIndicatedMm > 300) this.feedTripped = true;
    if (this.feedTripped && this.levelIndicatedMm < 50) this.feedTripped = false;
    var fvS = this._fv('valve.feedStuck'); if (fvS != null) this.feedValve = fvS;
    if (this.feedTripped) this.feedValve = 0;
    // 給水調節弁は、全閉から全開まで約 5 秒で動く
    if (this.feedVPrev != null) this.feedValve = clamp(this.feedValve, this.feedVPrev - dt / 5, this.feedVPrev + dt / 5);
    this.feedVPrev = this.feedValve;
    var feedPumpHead = 23.5; // 給水ポンプ吐出圧 [MPa] (ドラム圧+節炭器等の損失を上回る)
    // 弁流量は差圧の平方根で変わる: 定格差圧 (23.5-18.6=4.9 MPa) を 1.0 とする
    var feedCapKgS = this.feedValve * 770 * clamp(Math.sqrt(Math.max(feedPumpHead - pDrum, 0) / 4.9), 0, 1.4);
    // 故障: 給水ポンプ (2 台×約 62%) の停止・劣化・能力低下
    var nBfpTrip = this._fcount('pump.trip', 'feed');
    var bfpCmd = this.bfpCmd || [true, true];
    // タービン駆動の給水ポンプ A・B と予備の電動 (C) の吸込弁・吐出弁 (電動)。吸込閉キャビ・吐出閉締切過熱(ミニマムフロー弁で回避可)を監視
    if (!this.bfpBroken) this.bfpBroken = [false, false, false];
    this.bfpRun = [!!bfpCmd[0] && !this.bfpBroken[0] && nBfpTrip < 2, !!bfpCmd[1] && !this.bfpBroken[1] && nBfpTrip < 1];
    if (PPV && PPV.stepPumpGuard) {
      for (var bk = 1; bk <= 3; bk++) {
        (function (self, idx) {
          var isRun = idx <= 2 ? !!self.bfpRun[idx - 1] : !!self.mdbfpRunning;
          PPV.stepPumpGuard(self, 'bfp' + idx, dt, {
            run: isRun, suct: self.pvPos('bfpS' + idx), disch: self.pvPos('bfpD' + idx),
            minFlow: self.pvPos('mfv'), cavSec: 18, deadSec: 90,
            name: '給水ポンプ BFP-' + 'ABC'[idx - 1],
            onBreak: function () {
              self.bfpBroken[idx - 1] = true;
              if (idx <= 2) { self.bfpRun[idx - 1] = false; if (self.bfpCmd) self.bfpCmd[idx - 1] = false; }
              else self.mdbfpRunning = false;
            }
          });
        })(this, bk);
      }
      this._alarm('BFP_DAMAGE', this.bfpBroken[0] || this.bfpBroken[1] || this.bfpBroken[2], '給水ポンプ 破損');
    }
    // 送れる量は回転に合わせて増減する。破損・故障で止まった時も、惰性で約 5 秒かけて止まる
    if (!this.bfpCo) this.bfpCo = [1, 1];
    for (var bc = 0; bc < 2; bc++) { var bOk = !this.bfpBroken[bc] && nBfpTrip < 2 - bc; this.bfpCo[bc] = clamp(this.bfpCo[bc] + (bOk ? dt / 8 : -dt / 5), 0, 1); }
    var bfpCap = (Math.min(RF(bfpCmd, 0), this.bfpCo[0]) * this.pvF('bfpS1') * this.pvF('bfpD1') + Math.min(RF(bfpCmd, 1), this.bfpCo[1]) * this.pvF('bfpS2') * this.pvF('bfpD2')) * 330 * (1 - clamp(this._fsum('pump.degrade'), 0, 1) / 2);
    // 予備の電動給水ポンプ (約 30%): タービン駆動の給水ポンプが止まると 5 秒で自動起動する (起動失敗の故障もある)
    var tdCap = bfpCap;
    if (this.bfpRun[0] && this.bfpRun[1]) this.mdbfpArmed = true;
    this.mdbfpDue = this.mdbfpArmed && (nBfpTrip > 0 || tdCap < 2 * 330 * 0.6);
    if (this.mdbfpArmed && (nBfpTrip > 0 || tdCap < 2 * 330 * 0.6) && !this.mdbfpRunning && !this.bfpBroken[2] && !this._fhas('pump.failStart')) {
      this.mdbfpTimer = (this.mdbfpTimer || 0) + dt;
      if (this.mdbfpTimer >= 5) { this.mdbfpRunning = true; this._event('MDBFP_START', '電動給水ポンプ 自動起動'); }
    }
    bfpCap += RF(this, 'mdbfpRunning') * 160 * this.pvF('bfpS3') * this.pvF('bfpD3');
    if (PPV && PPV.revN) bfpCap = Math.max(0, bfpCap - PPV.revN(this, 'bfp') * 330) * PPV.mfvF(this, 'mfv');   // 逆流しているポンプと、ミニマムフロー弁から戻る分
    bfpCap *= this.pvF('fwStop');   // 給水元弁 (節炭器の入口)
    var fCapS = this._fv('feed.capacity'); if (fCapS != null) bfpCap = Math.min(bfpCap, fCapS * 640);
    this.bfpCapNow = bfpCap;
    this.feedFlowKgS += (clamp(Math.min(feedCapKgS, bfpCap), 0, 640) - this.feedFlowKgS) * (1 - Math.exp(-dt / 3));
    if (PPV && PPV.stepWarm) {
      var stw = PPV.stepWarm(this, 'ms', dt, {
        pUp: Math.max(0, this.drumPressureMPa - 1.4), tSteam: this.mainSteamTempC,
        byp: this.pvPos('bsvByp'), drn: this.pvPos('bsvDrn'), main: (this.pvPos('bsv1') + this.pvPos('bsv2')) / 2,
        name: '主蒸気管'
      });
      this._alarm('WATER_HAMMER', stw.hammer > 0.2, '主蒸気管 ウォーターハンマー');
    }

    // ===== 過熱器・再熱器 (金属熱容量つき熱交換, UAモデル) =====
    // ガス→金属→蒸気の直列伝熱。金属温度は両側の熱流の差で動き、定常では自動的に釣り合う。
    // 管内側の UA は Dittus-Boelter の流量依存 (流量^0.8) を入れる。UA の絶対値は定格点で同定。
    var fuelFrac = clamp(this.fuelFlowKgS / 61, 0, 1.3);
    var shFlowKgS = this.steamFlowKgS + bypassKgS; // タービンバイパス蒸気も過熱器を通過する
    var flowFracSH = clamp(shFlowKgS / P.mainSteamFlowRatedKgS, 0.03, 1.2);
    // --- 過熱器 ---
    var fireRamp = clamp(fuelFrac / 0.05, 0, 1);             // 非燃焼時 (fuelFrac=0) にガス温度 320℃ で加熱されないよう連続接続
    // 低い負荷では炎の位置が上がり、過熱器・再熱器の受ける熱の割合が増える (バーナの傾き・上段バーナの働き)
    this.tiltPos = (this.tiltPos == null ? (this.synchronized ? 1 : 0.7) : this.tiltPos) + ((this.synchronized ? 1 : 0.7) - (this.tiltPos == null ? (this.synchronized ? 1 : 0.7) : this.tiltPos)) * (1 - Math.exp(-dt / 180));   // 昇圧中は下段のバーナだけ
    var tilt = 400 * this.tiltPos * fireRamp * clamp(1 - fuelFrac, 0, 1) * clamp(fuelFrac * 2.5, 0, 1);
    var gasTempSH = 25 + 295 * fireRamp + 730 * fuelFrac + tilt;    // 定格で約1050℃、消火時は25℃
    var uaGasSH = (fuelFrac > 1e-4 ? 1.03 * Math.pow(Math.max(fuelFrac, 0.03), 0.6) : 0) * this._htcFoulingFactor();
    var uaStmSH = 4.5 * Math.pow(flowFracSH, 0.8);
    var steamAvgSH = (Tsat + this.mainSteamTempC) / 2;
    var qGasSH = uaGasSH * (gasTempSH - this.shMetalTempC);
    var qStmSH = shFlowKgS > 0.5 ? uaStmSH * (this.shMetalTempC - steamAvgSH) : 0;
    this.shMetalTempC += (qGasSH - qStmSH) / 260 * dt;       // 金属熱容量 260 MJ/K (同定値)
    if (!this.burning) this.shMetalTempC -= Math.max(0, this.shMetalTempC - 60) * dt / 28800;   // 消火の後の自然な放熱
    this.shMetalTempC = clamp(this.shMetalTempC, 25, 720);
    var mSH = Math.max(shFlowKgS, 20);
    var hOutSH = hg + qStmSH * 1000 / mSH;
    var hAfterSpray = (mSH * hOutSH + this.sprayFlowKgS * hWater(150, pDrum)) / (mSH + this.sprayFlowKgS);
    var cpEffSH = Math.max((hSuper(P.mainSteamPressureMPa, Math.max(this.mainSteamTempC, Tsat + 20)) - hg) / Math.max(this.mainSteamTempC - Tsat, 20), 2.2);
    var shTarget = shFlowKgS > 0.5 || this.burning ? (Tsat + (hAfterSpray - hg) / cpEffSH) : this.shMetalTempC;
    if (!this.burning) shTarget = Math.min(shTarget, this.shMetalTempC - 20);   // 消火の後は、管より熱い蒸気にはならない (管は一番熱い所の温度。前は燃料遮断の後に 570 ℃ まで上がっていた。2026-12-31)
    var tauSH = 25 + 55 * (1 - clamp(shFlowKgS / P.mainSteamFlowRatedKgS, 0.05, 1)); // 低流量ほど遅い
    if (shFlowKgS > 0.5) shTarget = Math.max(shTarget, Tsat);   // 流れている間は飽和温度より下がらない
    this.mainSteamTempC += (clamp(shTarget, 25, 640) - this.mainSteamTempC) * (1 - Math.exp(-dt / tauSH));
    this.mainSteamTempC = clamp(this.mainSteamTempC, 25, 640);
    // --- 再熱器 ---
    var rhStmKgS = this.steamFlowKgS * 0.82 + this.bypassNowKgS;   // 高圧バイパスを通った蒸気も再熱器を通って冷やす
    var rhFlowKgS = Math.max(rhStmKgS, 15);
    var coldRhTempC = Math.max(this.mainSteamTempC - 210, 60);             // HP排気 (低温再熱) 温度の近似
    var gasTempRH = 25 + 275 * fireRamp + 600 * fuelFrac + tilt;    // 定格で約900℃、消火時は25℃
    var uaGasRH = (fuelFrac > 1e-4 ? 0.66 * Math.pow(Math.max(fuelFrac, 0.03), 0.6) : 0) * this._htcFoulingFactor();
    var uaStmRH = 1.75 * Math.pow(clamp(rhFlowKgS / 435, 0.03, 1.2), 0.8);
    var steamAvgRH = (coldRhTempC + this.rhSteamTempC) / 2;
    var qGasRH = uaGasRH * (gasTempRH - this.rhMetalTempC);
    var qStmRH = rhStmKgS > 0.5 ? uaStmRH * (this.rhMetalTempC - steamAvgRH) : 0;
    this.rhMetalTempC += (qGasRH - qStmRH) / 200 * dt;       // 金属熱容量 200 MJ/K (同定値)
    if (!this.burning) this.rhMetalTempC -= Math.max(0, this.rhMetalTempC - 60) * dt / 28800;
    this.rhMetalTempC = clamp(this.rhMetalTempC, 25, 720);
    var hColdRh = hSuper(P.reheatPressureMPa, Math.max(coldRhTempC, tsatC(P.reheatPressureMPa) + 10));
    var hOutRH = hColdRh + qStmRH * 1000 / rhFlowKgS;
    var rhSp = Math.min(this.rhSprayKgS || 0, rhFlowKgS * 0.1); hOutRH = (rhFlowKgS * hOutRH + rhSp * hWater(150, 5)) / (rhFlowKgS + rhSp);   // 再熱器の減温水
    var cpEffRH = Math.max((hSuper(P.reheatPressureMPa, Math.max(this.rhSteamTempC, 400)) - hColdRh) / Math.max(this.rhSteamTempC - coldRhTempC, 40), 2.2);
    var rhTarget = rhStmKgS > 0.5 || this.burning ? (coldRhTempC + (hOutRH - hColdRh) / cpEffRH) : this.rhMetalTempC;
    this.rhSteamTempC += (clamp(rhTarget, 25, 640) - this.rhSteamTempC) * (1 - Math.exp(-dt / 55));
    this.rhSteamTempC = clamp(this.rhSteamTempC, 25, 640);

    // ===== タービン回転数・出力・金属温度・熱応力 =====
    var grossMW = this.synchronized ? this._turbinePowerMW(this.steamFlowKgS, this.mainSteamTempC, this.rhSteamTempC) : 0;
    this.grossMW = grossMW;
    if (this.rolling && !this.synchronized) {
      // 暖機: 主蒸気止め弁が開き、解除されておらず、高圧金属温度が 380℃ 未満で 1400rpm に達したら 1500rpm で保持する
      this.soakActive = !!(this.msvOpen && !this.soakReleased && this.hpMetalTempC < 380 && this.speedRpm >= 1400);
      if (!this.msvOpen) this.speedRpm = Math.max(0, this.speedRpm - P.ratedSpeedRpm * (0.0004 + 0.0016 * this.speedRpm / P.ratedSpeedRpm) * dt);   // 止め弁が閉じている間は蒸気が無いので惰性で下がる
      else if (this.soakActive) this.speedRpm += (1500 - this.speedRpm) * (1 - Math.exp(-dt / 10));
      else if (this.rollHoldRpm && this.rollRateRpmMin) {   // 53-01 昇速制御 (steam-bop.js) の保持回転数と昇速率に従う
        var rTgt = this.rollHoldRpm, rStep = this.rollRateRpmMin / 60 * dt;
        if (this.speedRpm < rTgt) this.speedRpm = Math.min(rTgt, this.speedRpm + rStep); else this.speedRpm = Math.max(rTgt, this.speedRpm - rStep * 1.5);
      }
      else this.speedRpm += (P.ratedSpeedRpm - this.speedRpm) * (1 - Math.exp(-dt / 90));
    } else if (this.synchronized) {
      this.soakActive = false;
      this.speedRpm = P.ratedSpeedRpm; // 系統周波数に拘束
    } else {
      // トリップ・解列で蒸気が無い時は惰性で回り下がる (風損と軸受。定格から約 17 分で止まる。2・3号機と同じ)
      this.soakActive = false;
      this.speedRpm = Math.max(0, this.speedRpm - P.ratedSpeedRpm * (0.0004 + 0.0016 * this.speedRpm / P.ratedSpeedRpm) * dt);
    }
    // 金属温度は蒸気温度へ時定数 (HP 約25分) で追随
    this.hpMetalTempC += (Math.max(this.mainSteamTempC - 35, 25) - this.hpMetalTempC) * (1 - Math.exp(-dt / 1500));
    this.ipMetalTempC += (Math.max(this.rhSteamTempC - 38, 25) - this.ipMetalTempC) * (1 - Math.exp(-dt / 1800));
    // 熱応力一次モデル: 蒸気-金属温度差に比例する応力 → 許容負荷変化率を制限し、超過分を寿命消費に積算
    var dTMetal = Math.abs(Math.max(this.mainSteamTempC - 35, 25) - this.hpMetalTempC); this.dTMetalC = dTMetal;
    this.allowableLoadRateMWmin = clamp(9 - dTMetal * 0.055, 1.0, 9.0); // 定格金属温度差小で 約9 MW/min級まで
    // 負荷の変化は 1 分のならしで見る。並列の直後 (60 MW まで) は初めの負荷なので数えない
    var rateRaw = this.prevGrossMW !== undefined && this.synchronized && grossMW > 60 ? Math.abs(grossMW - this.prevGrossMW) / Math.max(dt, 1e-9) * 60 : 0;
    this.loadRateMWmin = (this.loadRateMWmin || 0) + (rateRaw - (this.loadRateMWmin || 0)) * (1 - Math.exp(-dt / 60));
    if (this.loadRateMWmin > this.allowableLoadRateMWmin && this.synchronized) {
      this.lifeConsumption += (this.loadRateMWmin - this.allowableLoadRateMWmin) * dt / 3600 * 0.004;
    }
    this.prevGrossMW = grossMW;
    // 伝熱汚れの緩慢な進行 (負荷運転時間に比例, 水洗浄等の回復は対象外)
    if (this.burning) this.fouling = clamp(this.fouling + dt / (3600 * 24 * 30) * 0.1, 0, 1);

    // ===== 復水器 (真空: 冷却水と蒸気負荷の熱収支) =====
    // 排気蒸気の凝縮温度 = 冷却水出口温度 + 端温度差。圧力はその飽和圧。
    // 定格冷却水量 約20,000 kg/s × 4.186 kJ/kgK ≈ 83.7 MW/K (定格排熱 ~668MW で ΔTcw ≈ 8K)
    var exhaustKgS = this.steamFlowKgS * 0.60;
    // 循環水ポンプ 2 台 (各 50%) の吐出弁 (締切過熱監視: 運転中に吐出閉で破損)
    if (!this.cwBroken) this.cwBroken = [false, false];
    var cwActive = this.cwFlowFrac > 0.2 && (this.burning || this.synchronized || this.speedRpm > 500);
    if (PPV && PPV.stepPumpGuard) {
      for (var ck = 1; ck <= 2; ck++) {
        (function (self, idx) {
          PPV.stepPumpGuard(self, 'cw' + idx, dt, {
            run: cwActive && !self.cwBroken[idx - 1], suct: 1, disch: self.pvPos('cwD' + idx),
            minFlow: 0, cavSec: 25, deadSec: 120, name: '循環水ポンプ CW-' + idx,
            onBreak: function () { self.cwBroken[idx - 1] = true; }
          });
        })(this, ck);
      }
      this._alarm('CWP_DAMAGE', this.cwBroken[0] || this.cwBroken[1], '循環水ポンプ 破損');
    }
    var cwEff = Math.max(this.cwFlowFrac * ((this.cwBroken[0] ? 0 : this.pvF('cwD1')) + (this.cwBroken[1] ? 0 : this.pvF('cwD2'))) / 2, 0.02); this.cwEffFrac = cwEff;
    var cwHeatCap = 83.7 * cwEff; // MW/K
    var cwOutC = this.cwTempC + (exhaustKgS * 2100 / 1000 + (this.condBypKgS || 0) * 2.7) / Math.max(cwHeatCap, 1.0);
    var condSatC = cwOutC + 4.5 / Math.max(cwEff, 0.15);
    var condTargetKPa = psatMPa(condSatC) * 1000;
    // 溜まった空気の分 (condAirExtKPa) は steam-bop の復水器 (真空ポンプ・グランド蒸気・真空破壊弁) から来る。上限は大気圧
    this.condPressureKPa += (clamp(condTargetKPa + (this.condAirExtKPa || 0), 1.5, 101.3) - this.condPressureKPa) * (1 - Math.exp(-dt / 60));

    // ===== 給水加熱 (再生系の集約: 抽気量は負荷に比例, 給水温度は脱気器→高圧加熱器) =====
    this.deaeratorTempC += (30 + (25 + 110 * RF(this, 'lpHeaterOn')) * clamp(loadFracNow, 0, 1) - this.deaeratorTempC) * (1 - Math.exp(-dt / 300));
    var feedTargetC = this.deaeratorTempC + RF(this, 'hpHeaterOn') * 110 * clamp(loadFracNow, 0, 1) * (1 - 0.15 * this.fouling);
    this.feedTempC += (feedTargetC - this.feedTempC) * (1 - Math.exp(-dt / 420));
    // 加熱器が全部入っている時の給水温度 (蒸気の量の計算の基準)
    this.daRefC += (30 + 135 * clamp(loadFracNow, 0, 1) - this.daRefC) * (1 - Math.exp(-dt / 300));
    this.feedRefC += (this.daRefC + 110 * clamp(loadFracNow, 0, 1) * (1 - 0.15 * this.fouling) - this.feedRefC) * (1 - Math.exp(-dt / 420));

    // ===== アラーム・保護 =====
    this._alarm('LEVEL_HIGH', this.levelIndicatedMm > 200, 'ドラム水位高 (+200mm)');
    this._alarm('LEVEL_LOW', this.levelIndicatedMm < -200, 'ドラム水位低 (-200mm)');
    this._alarm('PRESS_HIGH', pDrum > 19.6, 'ドラム圧力高');
    this._alarm('MAIN_TEMP_HIGH', this.mainSteamTempC > 552, '主蒸気温度高');
    this._alarm('MAIN_TEMP_LOW', this.synchronized && this.mainSteamTempC < 500, '主蒸気温度低');
    this._alarm('COND_VAC_LOW', this.condPressureKPa > 12, '復水器真空低');
    this._alarm('O2_HIGH', this.burning && this.excessO2Pct > 6, '排ガスO2高');
    this._alarm('O2_LOW', this.burning && this.excessO2Pct < 2, '排ガスO2低');
    this.lvTripT = this.levelIndicatedMm < -280 || this.levelIndicatedMm > 280 ? this.lvTripT + dt : 0;   // 3 秒続いた時に働く
    // 逆電力: 並列したまま蒸気が無くなると、発電機が電動機になってタービンを回す。10 秒続くと遮断器を開いてトリップする
    this.revT = this.synchronized && this.grossMW < 3 ? (this.revT || 0) + dt : 0;
    if (this.revT > 10) { this.revT = 0; this._event('REVERSE_POWER', '逆電力 継電器 動作'); this.tripTurbine(); }
    if (this.lvTripT > 3) {
      if (this.burning && !this.mftByp) { this.mft(); this._event('BOILER_TRIP', 'ドラム水位異常によりボイラートリップ (MFT)'); }
    }
    if (pDrum > 20.6 && this.burning && !this.mftByp) { this.mft(); this._event('BOILER_TRIP', 'ドラム過圧によりMFT'); }
  };

  SteamSim.prototype.step = function (dtReal, timeScale) {
    var scale = (timeScale === undefined || timeScale === null) ? 1 : timeScale;
    var dtSim = Math.max(0, dtReal) * scale;
    if (dtSim === 0) return this.getState();
    var maxDt = 0.25; // 汽力系の最速時定数 (弁・流量 約2秒) に対し十分細かい
    var steps = Math.min(Math.ceil(dtSim / maxDt), 400000);
    var h = dtSim / steps;
    for (var i = 0; i < steps; i++) this._substep(h);
    return this.getState();
  };

  SteamSim.prototype.getState = function () {
    var P = PLANT;
    var gross = this.grossMW || 0;
    // 所内動力: 回っている機器が使う分。発電が止まっても、送風機・循環水・ミルが回っている間は残る (受電で動く)。割合は推定
    var aux = P.ratedGrossMW * P.auxRateRated * 0.8 * (0.10 + 0.40 * clamp(this.airFlowKgS / 703, 0, 1.2) + 0.15 * clamp(this.cwEffFrac == null ? 1 : this.cwEffFrac, 0, 1.5) + 0.25 * clamp((this.coalKgS || 0) / 61, 0, 1.2) + 0.10 * clamp(this.feedFlowKgS / 500, 0, 1.2)) + 8 * RF(this, 'mdbfpRunning');
    var net = Math.max(0, gross - aux);
    var heatInput = this.fuelFlowKgS * P.fuelLHV_MJkg;
    var efS = this._effFans();
    return {
      t: this.t, plantId: P.id, icId: this.ic.id,
      fuelFlowKgS: this.fuelFlowKgS, fuelCmdKgS: this.fuelCmdKgS, airFlowKgS: this.airFlowKgS,
      excessO2Pct: this.excessO2Pct, flueTempC: this.flueTempC,
      boilerEff: this.boilerEff == null ? P.boilerEffRated : this.boilerEff, heatInputMW: heatInput,
      millsRunning: this._millsEff(), millsCommanded: this.millsRunning, burning: this.burning,
      fansRunning: efS.nFdf + efS.nIdf, fans: { fdfA: efS.fdfA, fdfB: efS.fdfB, idfA: efS.idfA, idfB: efS.idfB }, airPath: efS.path,
      runbackActive: !!this.runbackActive, feedPumpsRunning: this.bfpRun ? (this.bfpRun[0] ? 1 : 0) + (this.bfpRun[1] ? 1 : 0) : 2, mdbfpRunning: !!this.mdbfpRunning,
      drumPressureMPa: this.drumPressureMPa, drumTopC: this.drumTopC, drumBotC: this.drumBotC, drumTsatC: tsatC(Math.max(this.drumPressureMPa, 0.02)),
      drumLevelIndicatedMm: this.levelIndicatedMm || 0, drumLevelTrueMm: this.levelHoldMm || 0,
      bubbleVolumeM3: this.bubbleVolumeM3, waterMassKg: this.waterMassKg,
      circulationKgS: this.circulationKgS, evaporationKgS: this.steamFlowKgS,
      mainSteamPressureMPa: Math.max(this.drumPressureMPa - 1.4, 0.05),
      mainSteamTempC: this.mainSteamTempC, reheatSteamTempC: this.rhSteamTempC,
      shMetalTempC: this.shMetalTempC, reheatMetalTempC: this.rhMetalTempC, sprayFlowKgS: this.sprayFlowKgS,
      steamFlowKgS: this.steamFlowKgS, govValve: this.govValve, govAuto: this.govAuto, loadDemandMW: this.loadDemandMW,
      speedRpm: this.speedRpm, rolling: !!this.rolling, synchronized: this.synchronized, turbineTripped: this.turbineTripped,
      grossMW: gross, auxMW: aux, netMW: net,
      grossEfficiency: heatInput > 1 ? gross / heatInput : 0,
      netEfficiency: heatInput > 1 ? net / heatInput : 0,
      hpMetalTempC: this.hpMetalTempC, ipMetalTempC: this.ipMetalTempC,
      allowableLoadRateMWmin: this.allowableLoadRateMWmin || 9,
      lifeConsumption: this.lifeConsumption,
      pv: this.pvSnap ? this.pvSnap() : {}, ervKgS: this.ervKgS || 0, bypassKgS: this.bypassNowKgS || 0, bfpRun: (this.bfpRun || [true, true]).slice(), bfpCo: (this.bfpCo || [1, 1]).slice(), cwEffFrac: this.cwEffFrac == null ? 1 : this.cwEffFrac,
      condPressureKPa: this.condPressureKPa, cwTempC: this.cwTempC, cwFlowFrac: this.cwFlowFrac,
      feedFlowKgS: this.feedFlowKgS, feedValve: this.feedValve, feedTempC: this.feedTempC, deaeratorTempC: this.deaeratorTempC,
      feedAuto: this.feedAuto, feedMode: this.feedMode, feedTripped: !!this.feedTripped,
      purgeDone: this.purgeDone, purging: !!this.purging, fanRunning: efS.any,
      fouling: this.fouling,
      o2Auto: this.o2Auto, hpHeaterOn: this.hpHeaterOn, lpHeaterOn: this.lpHeaterOn, msvOpen: this.msvOpen,
      bpvMan: this.bpvMan, bpvPos: this.bpvPos, lpbPos: this.lpbPos, condBypKgS: this.condBypKgS || 0, svKgS: this.svKgS || 0, rhsvKgS: this.rhsvKgS || 0,
      oilGunOn: this.oilGunOn, oilKgS: this.oilKgS || 0, coalKgS: this.coalKgS || 0, dTMetalC: this.dTMetalC || 0, loadRateMWmin: this.loadRateMWmin || 0, rampRateMWmin: this.rampRateMWmin, soakActive: !!this.soakActive,
      massResidualKg: this.massResidualKg, energyResidualMW: this.energyResidualMW,
      alarms: this.alarms.slice(), events: this.events.slice(-50)
    };
  };

  var PPV = global.PPValves || (typeof require === 'function' ? require('./pipe-valves.js') : null);
  // 配管操作の盤の弁 (亜臨界ドラムボイラ・再熱タービン 600MW 級。火力原子力発電技術協会「火力発電所の運転」・
  // US DOE/NETL Fossil plant reference にならう)。秒は全開 ⇔ 全閉の時間。冷態 IC は全難易度で主要弁を初期閉止
  var stMsDp = function () {
    var w = this._pw && this._pw.ms;
    if (w) return w.dp;
    return (this.pvPos('bsv1') < 0.05 && this.pvPos('bsv2') < 0.05) ? Math.max(0, this.drumPressureMPa - 1.4) : 0;
  };
  var stBsvLock = function (open) {
    if (open && this.drumPressureMPa > 1.0 && stMsDp.call(this) > 0.5) {
      return '主蒸気元弁: 前後差圧過大 (' + stMsDp.call(this).toFixed(2) + ' MPa > 0.50 MPa) — 暖管バイパス弁で均圧要';
    }
    return null;
  };
  PPV.install(SteamSim.prototype, {
    bsv1: { open: 60, close: 60, cold: 0, pwr: 'AC', label: '主蒸気元弁 A', dp: stMsDp, lock: stBsvLock },
    bsv2: { open: 60, close: 60, cold: 0, pwr: 'AC', label: '主蒸気元弁 B', dp: stMsDp, lock: stBsvLock },
    bsvByp: { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: '主蒸気 暖管バイパス弁', dp: stMsDp },
    bsvDrn: { open: 10, close: 10, def: 0, cold: 0, pwr: 'IA', fail: 1, label: '主蒸気管 ドレン弁' },
    erv1: { open: 2, close: 2, def: 0, cold: 0, pwr: 'DC', label: '電磁逃がし弁 ERV-1' },
    erv2: { open: 2, close: 2, def: 0, cold: 0, pwr: 'DC', label: '電磁逃がし弁 ERV-2' },
    bfpS1: { open: 30, close: 30, cold: 0, pwr: 'AC', label: 'BFP-A 吸込弁' },
    bfpS2: { open: 30, close: 30, cold: 0, pwr: 'AC', label: 'BFP-B 吸込弁' },
    bfpS3: { open: 30, close: 30, cold: 0, pwr: 'AC', label: 'BFP-C 吸込弁' },
    bfpD1: { open: 20, close: 20, cold: 0, pwr: 'AC', label: 'BFP-A 吐出弁' },
    bfpD2: { open: 20, close: 20, cold: 0, pwr: 'AC', label: 'BFP-B 吐出弁' },
    bfpD3: { open: 20, close: 20, cold: 0, pwr: 'AC', label: 'BFP-C 吐出弁' },
    fwVent: { open: 10, close: 10, def: 0, cold: 0, pwr: 'AC', label: '給水母管 ベント弁' },
    mfv: { open: 15, close: 15, def: 0, cold: 0, pwr: 'IA', fail: 1, label: 'BFP ミニマムフロー弁' },
    fwStop: { open: 40, close: 40, cold: 0, pwr: 'AC', label: '給水元弁' },
    cwD1: { open: 40, close: 40, cold: 0, pwr: 'AC', label: '循環水ポンプ CW-1 吐出弁' },
    cwD2: { open: 40, close: 40, cold: 0, pwr: 'AC', label: '循環水ポンプ CW-2 吐出弁' }
  }, {
    acLost: function () { return !!this.acLost; },
    dcLost: function () { return !!this.dcLost; },
    iaLost: function () { return !!this.iaLost; }
  });
  var PPSF = global.PPSFaults || (typeof require === 'function' ? require('./faults.js') : null);
  PPSF.install(SteamSim.prototype, {
    channels: { pressure: ['drumPressureMPa', 'mainSteamPressureMPa'], level: ['drumLevelIndicatedMm'],
      steamTemp: ['mainSteamTempC'], reheatTemp: ['reheatSteamTempC'], feedFlow: ['feedFlowKgS'],
      steamFlow: ['steamFlowKgS'], power: ['grossMW', 'netMW'], o2: ['excessO2Pct'], condVac: ['condPressureKPa'] },
    capture: {
      'valve.turbineStuck': function () { return this.govValve; },
      'valve.feedStuck': function () { return this.feedValve; }
    },
    onInject: function (e) { // ミルが止まった瞬間、そのミルの分の石炭が途切れる
      if (e.type === 'mill.trip' && this.burning && this.millsRunning > 0) {
        var before = Math.max(this.millsRunning - (this._fcount('mill.trip') - 1), 1);
        this.fuelFlowKgS *= Math.max(before - 1, 0) / before;
      }
    },
    types: ['sensor', 'runback.fail', 'pump.trip', 'pump.failStart', 'pump.degrade', 'mill.trip', 'fan.trip', 'leak.tube', 'valve.turbineStuck', 'valve.feedStuck', 'feed.capacity', 'ia.leak', 'ia.comp', 'valve.actuator', 'valve.leak', 'check.stuck', 'valve.sticky', 'valve.stuck']
  });

  function createSteamSimulator(icId) {
    var ic = INITIAL_CONDITIONS[icId || 'rated'];
    if (!ic) throw new Error('unknown ic: ' + icId);
    return new SteamSim(ic);
  }

  var props = {
    tsatC: tsatC, psatMPa: psatMPa, hfSat: hfSat, hgSat: hgSat, hfgSat: hfgSat,
    vfSat: vfSat, vgSat: vgSat, sfSat: sfSat, sgSat: sgSat,
    hSuper: hSuper, vSuper: vSuper, sSuper: sSuper, hWater: hWater, hWet: hWet
  };
  // 数でない設定値 (NaN・無限大) は受け付けない。1 度でも入ると計算の全部が NaN になり、戻せない
  Object.keys(SteamSim.prototype).forEach(function (k) {
    var f = SteamSim.prototype[k]; if (!/^set|Speed$|^feedPumps$/.test(k) || typeof f !== 'function') return;
    SteamSim.prototype[k] = function () { for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'number' && !isFinite(arguments[i])) return false; return f.apply(this, arguments); };
  });

  var api = { createSteamSimulator: createSteamSimulator, PLANT: PLANT,
              INITIAL_CONDITIONS: INITIAL_CONDITIONS, SteamSim: SteamSim, properties: props };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PowerPlantSimSteam = api;
})(typeof window !== 'undefined' ? window : globalThis);
