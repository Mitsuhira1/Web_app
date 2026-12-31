/*
 * power-plant-sim / BN-800 engine (4号機)
 * ナトリウム冷却高速増殖炉 BN-800 (ベロヤルスク 4 号機, 2100 MWt / 880 MWe) の計算エンジン。
 * 純 JavaScript・依存なし。ブラウザ (window.PowerPlantSimBN800) と Node (module.exports) の両対応。
 * API は他号機のエンジン (engine-pwr.js) と同じ考え方: createSimulator(ic) / command* / step(dt, timeScale) / getState()。
 *
 * 実機の数値 (出典: GIF webinar Pakhomov 2018 "BN-600 and BN-800 operating experience",
 *  IPPE Vasiliev 2019, NEI Magazine "Fast reactions", 詳細は docs/bn800-資料メモ に書く):
 *  - 熱出力 2100 MWt, 電気出力 880 MWe (グロス), 運転範囲 17〜100%
 *  - 1 次 Na: 炉心入口 354 ℃ / 出口 547 ℃, 流量 8600 kg/s, 1 次主循環ポンプ 3 台 (揚程 0.82 MPa), タンク型 (炉容器内 Na 1000 t),
 *    カバーガス (Ar) 0.054 MPa
 *  - 各ループ: 1 次ポンプ 1, 中間熱交換器 (IHX) 2, 2 次ポンプ 1, 膨張タンク 1。3 ループ
 *  - 2 次 Na: SG 入口 505 ℃ / 出口 309 ℃, 揚程 0.42 MPa, 2 次系ガス 0.245 MPa
 *  - SG: ループ当たり 10 セクション (蒸発器 + 過熱器, Na 再熱なし)
 *  - 主蒸気 13.7 MPa / 490 ℃ / 876 kg/s, 給水 210 ℃, タービン発電機 1 基
 *  - 炉心 565 体 (MOX + 濃縮 UO2 の混合), 高さ 0.88 m, 上部 Na プレナムでボイド反応度 ≈ 0
 *  - 受動停止: 水力浮遊式の AZ 棒 (1 次流量が下がると自重で落ちる)
 *  - 崩壊熱除去: 2 次系の空気熱交換器 (AHX) 2 系統, SG を迂回, 自然通風
 *  制御棒の本数・反応度価値・保護の設定値は公開資料に無いので BN-600 にならった推定値 (コメントに「推定」と書く)。
 *
 * モデル水準: 一点炉動特性 (6 群, 高速炉の値) + 集中定数の熱水力。教育・検討用で、実機の運転訓練には使えない。
 */
(function (global) {
  'use strict';
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)
  // 指令 g へ、上がり u 秒・下がり w 秒(0⇔1)で動く。ポンプの回り上がり・惰性と、弁の開閉に使う
  function go(x, g, u, w, h) { return x == null ? g : x + clamp(g - x, -h / w, h / u); }
  var HP = typeof module !== 'undefined' && module.exports ? require('./holdpoint.js') : global.PPSHold;   // 起動の保持点
  var PPV = global.PPValves || (typeof require === 'function' ? require('./pipe-valves.js') : null);

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smoothstep(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }

  // ---------------------------------------------------------- 炉物理
  // 遅発中性子 6 群: Pu-239 と U-238 の高速核分裂 (Keepin) を MOX 炉心の比で混ぜ、β_eff を 0.0036 にそろえた値 (推定)。
  var BETA_GROUPS = [
    { beta: 0.000086, lambda: 0.0129 },
    { beta: 0.000700, lambda: 0.0311 },
    { beta: 0.000560, lambda: 0.134 },
    { beta: 0.001300, lambda: 0.331 },
    { beta: 0.000690, lambda: 1.26 },
    { beta: 0.000264, lambda: 3.21 }
  ];
  var BETA_TOTAL = 0; for (var bi = 0; bi < 6; bi++) BETA_TOTAL += BETA_GROUPS[bi].beta; // 0.0036
  var LAMBDA_PROMPT = 4.0e-7;   // 即発中性子世代時間 [s] (高速炉の代表値。熱中性子炉の約 1/50)
  var PCM = 1e-5;

  // 反応度係数 (BN-600 の公表値の範囲にならった推定)
  var K_DOPPLER = -0.0062;      // ドップラー定数 T·dk/dT (Na 有り)。ρ = K ln(Tf/Tf0)
  var A_NA = 0.1 * PCM;         // Na 温度 (密度) 係数 [/℃]。上部 Na プレナムでほぼ 0 (わずかに正)
  var A_AXIAL = -0.3 * PCM;     // 燃料の軸方向膨張 [/℃ 燃料平均温度]
  var A_RADIAL = -1.6 * PCM;    // 炉心支持板の径方向膨張 [/℃ 入口温度]
  var VOID_PCM = 0;             // Na ボイド反応度 (炉心全体, 上部プレナムで打ち消す設計)。ボイド率 1 で ≈ +0 pcm

  // 崩壊熱: 合計 0.070。2号機と同じ、ANS-5.1 (長く運転した後) に合わせた 5 群 (2026-12-23。前の値は 1 日後で約 2 倍あった)。
  // Pu 炉心は U 炉心よりわずかに小さいが、同じ形を使う
  var DECAY_GROUPS = [
    { frac: 0.03049, lambda: 0.1274 }, { frac: 0.01896, lambda: 0.002995 }, { frac: 0.01205, lambda: 0.0001938 },
    { frac: 0.00427, lambda: 0.00001549 }, { frac: 0.00423, lambda: 0.000000806 }
  ];

  // ---------------------------------------------------------- 物性
  // ナトリウム (Fink & Leibowitz 1995, ANL/RE-95/2): 比熱 kJ/kgK, 密度 kg/m3
  function naCp(T) { var t = T + 273.15; return 1.6582 - 8.4790e-4 * t + 4.4541e-7 * t * t - 2992.6 / (t * t); }
  function naRho(T) { var t = T + 273.15, f = 1 - t / 2503.7; return 219 + 275.32 * f + 511.58 * Math.sqrt(f); }
  var NA_MELT = 97.8, NA_BOIL_ATM = 883;
  // 水・蒸気: 飽和温度 (Wagner 式) と簡単なエンタルピー
  var TC_K = 647.096, PC_MPA = 22.064;
  var WG = [-7.85951783, 1.84408259, -11.7866497, 22.6807411, -15.9618719, 1.80122502], WE = [1, 1.5, 3, 3.5, 4, 7.5];
  function psat(Tk) { if (Tk >= TC_K) return PC_MPA; var tau = 1 - Tk / TC_K, s = 0; for (var i = 0; i < 6; i++) s += WG[i] * Math.pow(tau, WE[i]); return PC_MPA * Math.exp(s * TC_K / Tk); }
  // 飽和温度 ℃: psat の逆。ln p の傾きで解く(ニュートン法。前の 60 回の二分法と同じ答え・約 10 倍速い。2026-12-23)
  function tsat(p) {
    if (p <= psat(280)) return 280 - 273.15;
    if (p >= PC_MPA) return TC_K - 273.15;
    var L = Math.log(p / PC_MPA), T = 1 / (1 / TC_K - L / 4700);
    for (var i = 0; i < 12; i++) {
      var t = 1 - T / TC_K, q = Math.sqrt(t), t2 = t * t, t3 = t2 * t;
      var s = WG[0] * t + WG[1] * t * q + WG[2] * t3 + WG[3] * t3 * q + WG[4] * t2 * t2 + WG[5] * t3 * t3 * t * q;
      var g = WG[0] + 1.5 * WG[1] * q + 3 * WG[2] * t2 + 3.5 * WG[3] * t2 * q + 4 * WG[4] * t3 + 7.5 * WG[5] * t3 * t3 * q;
      var d = (s * TC_K / T - L) / (-s * TC_K / (T * T) - g / T);
      T = Math.min(TC_K - 1e-9, Math.max(279, T - d));
      if (Math.abs(d) < 1e-10) break;
    }
    return T - 273.15;
  }

  // ---------------------------------------------------------- 定格の値
  var DEF = {
    id: 'bn800', name: 'BN-800', thermalMW: 2100, electricMW: 880, loops: 3,
    tInRated: 354, tOutRated: 547, primaryFlowRated: 8600,          // kg/s (3 台合計)
    secTHotRated: 505, secTColdRated: 309,
    steamP: 13.7, steamT: 490, steamFlowRated: 876, feedT: 210,
    pumpRpmRated: 970,                                             // 1 次主循環ポンプ (ГЦН-1) 定格回転数 (推定: BN-600 ГЦН-1 は 970 rpm)
    pump2RpmRated: 1000,                                           // 2 次主循環ポンプ (ГЦН-2) (推定)
    coverGasMPa: 0.054, sec2GasMPa: 0.245,
    rods: { ks: 16, rs: 2, az: 6, paz: 3 },                        // 本数 (推定: BN-600 の 19 KS+2 RS+6 AZ にならい、受動 3 本)
    worthKS: 5600, worthRS: 260, worthAZ: 2900, worthPAZ: 1100      // pcm (推定)
  };
  var MASS_NA_HOT = 400e3, MASS_NA_COLD = 450e3;   // 炉容器内 Na の上部 (高温) / 下部 (低温) プレナム [kg]
  var MASS_NA_CORE = 25e3;                          // 炉心部の Na [kg]
  var MCP_FUEL = 75e3 * 0.33;                       // 燃料 (MOX 約 30 t) の熱容量 [MJ/K] … kJ/K を 1e3 で割る前の値は下で使う
  var HF_RATED = 1100;                              // 燃料平均温度 - 炉心 Na 平均温度 の定格差 [℃] (燃料平均 ≈ 1550 ℃)

  // ---------------------------------------------------------- 初期状態
  var INITIAL_CONDITIONS = {
    rated: { id: 'rated', label: 'IC-01 定格運転', powerFrac: 1.0, pumps: 3, pumps2: 3, tg: true },
    hotStandby: { id: 'hotStandby', label: 'IC-02 高温待機 (零出力)', powerFrac: 1e-8, pumps: 3, pumps2: 3, tg: false },
    cold: { id: 'cold', label: 'IC-03 停止 (Na 250 ℃ 保温)', powerFrac: 0, pumps: 0, pumps2: 0, tg: false }
  };

  // ---------------------------------------------------------- 動特性 (後退オイラー)
  function solveKineticsBE(y, rho, h, source) {
    var N = 7, A = [], b = [], i, j;
    for (i = 0; i < N; i++) { A.push(new Array(N).fill(0)); b.push(y[i]); }
    if (source) b[0] += h * source;
    A[0][0] = 1 - h * (rho - BETA_TOTAL) / LAMBDA_PROMPT;
    for (j = 1; j < N; j++) A[0][j] = -h * BETA_GROUPS[j - 1].lambda;
    for (i = 1; i < N; i++) { A[i][0] = -h * BETA_GROUPS[i - 1].beta / LAMBDA_PROMPT; A[i][i] = 1 + h * BETA_GROUPS[i - 1].lambda; }
    for (var col = 0; col < N; col++) {
      var piv = col; for (i = col + 1; i < N; i++) if (Math.abs(A[i][col]) > Math.abs(A[piv][col])) piv = i;
      if (piv !== col) { var t = A[piv]; A[piv] = A[col]; A[col] = t; var tb = b[piv]; b[piv] = b[col]; b[col] = tb; }
      var d = A[col][col]; if (Math.abs(d) < 1e-300) continue;
      for (i = col + 1; i < N; i++) { var f = A[i][col] / d; if (!f) continue; for (j = col; j < N; j++) A[i][j] -= f * A[col][j]; b[i] -= f * b[col]; }
    }
    var out = new Array(N).fill(0);
    for (i = N - 1; i >= 0; i--) { var s = b[i]; for (j = i + 1; j < N; j++) s -= A[i][j] * out[j]; out[i] = s / A[i][i]; }
    return out;
  }
  function rodWorthFrac(x) { var s = smoothstep(x); return s * s * (3 - 2 * s); }   // 挿入率 0〜1 → 価値の割合 (S 字)

  // ---------------------------------------------------------- シミュレータ
  function Simulator(ic) {
    var d = DEF, n0 = ic.powerFrac, hot = ic.id !== 'cold';
    this.def = d; this.ic = ic; this.t = 0; this.events = []; this.alarms = {}; this.byp = {}; BYP_DEF.forEach(function (d) { this.byp[d[0]] = false; }, this); this.syncOn = false; this.bypDp = 0; this.excPu = 0; this.su = { ref: 0, ct: 1, cps: 0, g: 0, mu: 0, x: [], y: [] };
    HP.init(this, [0.4, 0.7], ic.id === 'rated');   // 保持する出力は推定
    this.n = n0;
    this.C = BETA_GROUPS.map(function (g) { return g.beta / (g.lambda * LAMBDA_PROMPT) * n0; });
    this.decay = DECAY_GROUPS.map(function (g) { return g.frac * n0; });
    this.source = 2e-12;                                              // 中性子源 (起動用 Cf 源 + 自発核分裂)
    // 制御棒: 0 = 全引抜, 1 = 全挿入
    this.ks = ic.id === 'rated' ? 0.42 : (ic.id === 'hotStandby' ? 0.52 : 1);
    this.ksTarget = this.ks; this.rs = 0.5; this.rsTarget = 0.5; this.rsAuto = ic.id === 'rated';
    this.az = ic.id === 'cold' ? 1 : 0; this.azActive = ic.id === 'cold'; this.azCocked = ic.id !== 'cold';
    this.paz = ic.id === 'cold' ? 1 : 0; this.pazLatched = ic.id === 'cold';                            // 水力浮遊棒 (流量が下がると落ちる)
    this.rodSpeed = 'mid';
    // 1 次系
    this.pumpRpm = [0, 0, 0]; this.pumpOn = [false, false, false]; this.pumpRpmSet = [d.pumpRpmRated, d.pumpRpmRated, d.pumpRpmRated];
    for (var i = 0; i < 3; i++) if (i < ic.pumps) { this.pumpOn[i] = true; this.pumpRpm[i] = ic.id === 'rated' ? d.pumpRpmRated : 0.6 * d.pumpRpmRated; this.pumpRpmSet[i] = this.pumpRpm[i]; }   // 高温待機は 60% 速度 (浮遊棒が浮く流量。推定)
    this.ponyOn = [!hot, !hot, !hot];                                 // 停止中はポニーモータ (低速 ≈ 25%) で回す (推定)
    this.pumpOut = [false, false, false, false, false, false];       // 止まったポンプ (0〜2: ГЦН-1, 3〜5: ГЦН-2)。警報「ГЦН 停止」は、もう一度起動するまで点いている
    this.pump2Rpm = [0, 0, 0]; this.pump2On = [false, false, false]; this.pump2RpmSet = [0, 0, 0];
    for (i = 0; i < 3; i++) if (i < ic.pumps2) { this.pump2On[i] = true; this.pump2Rpm[i] = ic.id === 'rated' ? d.pump2RpmRated : 0.3 * d.pump2RpmRated; this.pump2RpmSet[i] = this.pump2Rpm[i]; }
    var Tin = hot ? (ic.id === 'rated' ? d.tInRated : 330) : 250;
    var Tout = ic.id === 'rated' ? d.tOutRated : Tin;
    this.tCold = Tin; this.tHot = Tout; this.tCoreNa = (Tin + Tout) / 2;
    this.tFuel = this.tCoreNa + HF_RATED * n0; this.tFuel0 = d.tInRated / 2 + d.tOutRated / 2 + HF_RATED; this.tIn0 = d.tInRated;
    this.secHot = [0, 0, 0].map(function () { return ic.id === 'rated' ? d.secTHotRated : Tin; });
    this.secCold = [0, 0, 0].map(function () { return ic.id === 'rated' ? d.secTColdRated : Tin; });
    this.naLevel = 0; this.coverGas = hot ? d.coverGasMPa : 0.05; this.arMass = 1; this.arSup = false; this.arVent = false;   // 炉容器 Na 液位 (定格からの差 mm), カバーガス圧
    // SG・給水・主蒸気 (3 ループ, 1 ループ 10 セクション)
    this.sgSecOn = [10, 10, 10];
    this.feedOn = ic.id === 'rated' ? 2 : (hot ? 1 : 0);              // 主給水ポンプ (ПЭН) 運転台数 (3 台のうち 2 台で定格, 推定)
    this.feedValve = ic.id === 'rated' ? 0.915 : 0; this.feedAuto = true;
    this.steamP = ic.id === 'rated' ? d.steamP : (hot ? 5 : 0.1);
    this.steamT = ic.id === 'rated' ? d.steamT : Tin - 20;
    this.steamFlow = ic.id === 'rated' ? d.steamFlowRated : 0;
    this.feedFlow = this.steamFlow;
    this.sgWater = [1, 1, 1];                                         // 蒸発器内の水量の目安 (1 = 定格)
    this.bypass = 0; this.bypassAuto = true;                          // 復水器へのタービンバイパス (BRU-K)
    // タービン発電機
    this.tgTripped = !ic.tg; this.tv = ic.tg ? 0.984 : 0; this.tvTarget = this.tv;
    this.speedTarget = ic.tg ? 3000 : 1000; this.accel = 10; this.gov = true;   // 保持回転数・昇速率 [rpm/s]・調速の入切 (弁を手で動かすと切)
    this.rpm = ic.tg ? 3000 : 0; this.brk = !!ic.tg; this.loadSet = ic.tg ? 880 : 0; this.elec = ic.tg ? 880 : 0;
    this.vacuum = hot ? 95 : 0; this.cwOn = hot;
    // 崩壊熱除去 (空気熱交換器 AHX: 2 系統)
    this.ahx = [false, false]; this.ahxDamper = [0, 0];
    // 漏えい・故障
    this.naLeak2 = [0, 0, 0]; this.naLeaked2 = [0, 0, 0]; this.naLeakT = [0, 0, 0]; this.loop2Drain_ = [0, 0, 0]; this.loop2Fill_ = [false, false, false]; this.sgLeak = [0, 0, 0]; this.h2Sg = [0.02, 0.02, 0.02];   // 2 次系 Na 漏えい [kg/s], SG 水漏えい, 水素計 [ppm]
    this.sgIsolated = [false, false, false];
    this.rho = { rod: 0, doppler: 0, na: 0, axial: 0, radial: 0, total: 0 };
    this.rhoBias = 0;
    this.fwpBroken = [false, false, false];
    if (this._pvInit) this._pvInit();
    this._balance();
  }

  // 定格の状態で反応度ゼロになるよう、棒の基準位置を合わせる (起動時の「臨界にする」相当の初期化)
  Simulator.prototype._rodRho = function () {
    var d = DEF;
    return -(rodWorthFrac(this.ks) * d.worthKS + rodWorthFrac(this.rs) * d.worthRS + rodWorthFrac(this.az) * d.worthAZ + rodWorthFrac(this.paz) * d.worthPAZ) * PCM;
  };
  Simulator.prototype._feedbackRho = function () {
    return K_DOPPLER * Math.log((this.tFuel + 273.15) / (this.tFuel0 + 273.15))
      + A_NA * (this.tCoreNa - 450.5) + A_AXIAL * (this.tFuel - this.tFuel0) + A_RADIAL * (this.tCold - this.tIn0);
  };
  Simulator.prototype._balance = function () {
    if (this.ic.id === 'cold') { this.rhoBias = 0.0; return; }
    var base = this._rodRho() + this._feedbackRho();
    this.rhoBias = -base;                                            // 燃焼度・Pu 組成などの残り (一定) をここで持つ
    if (this.ic.id === 'hotStandby') this.rhoBias -= 120 * PCM;      // 零出力で少し未臨界 (KS を引けば臨界)
  };

  Simulator.prototype._event = function (code, msg) {
    this.events.push({ t: this.t, code: code, msg: msg });
    if (this.events.length > 200) this.events.shift();
  };

  /* インターロック(65-01): 使用/除外。除外すると保護が止めなくなり、結果は物理どおりに出る(1号機と同じ考え方。2026-12-30) */
  var BYP_DEF = [
    ['atrip', '自動 АЗ', '出力・周期・Na 温度 高'],
    ['ap', 'АП 自動降下', 'ポンプ・タービン 停止'],
    ['rodblk', '制御棒 引抜阻止', '出力 高・周期 短'],
    ['p1', 'ГЦН-1 起動阻止', '1次 Na 200℃ 未満'],
    ['p2', 'ГЦН-2 起動阻止', '2次 Na 200℃ 未満'],
    ['drain', '2次系 ドレン阻止', 'ГЦН-2 運転中'],
    ['msdp', '主蒸気元弁 開 阻止', '前後差圧 大'],
    ['cp', '復水ポンプ 保護', 'ホットウェル水位 低'],
    ['vactrip', '真空 低 トリップ', '復水器真空 低'],
    ['tgreset', 'TG 復帰 阻止', '真空・油圧 低'],
    ['sync', '同期 投入 阻止', '回転数 不一致'],
    ['lube', '潤滑油 保護', '油圧 低']
  ];
  Simulator.prototype.bypass65 = function (k, on) {
    if (!BYP_DEF.some(function (d) { return d[0] === k; }) || !!this.byp[k] === !!on) return;
    this.byp[k] = !!on; this._event('BYP', 'インターロック ' + BYP_DEF.filter(function (d) { return d[0] === k; })[0][1] + (on ? ' 除外' : ' 使用'));
  };
  Simulator.prototype.bypSetMove = function (d) { this.bypDp = Math.round(clamp(this.bypDp + d, -3, 1.2) * 100) / 100; };
  // 回転数が合わないまま遮断器を入れた時: 大きな電流と回転力の衝撃で発電機の保護が働き、遮断器が開いてタービンも止まる
  Simulator.prototype._badSync = function () { this._event('BRK', '遮断器 投入'); this._event('BRK', '非同期投入: 発電機保護 動作、遮断器 開放'); this.brk = false; this.tgTrip('発電機 保護'); };

  // ---------------------------------------------------------- 操作
  Simulator.prototype.commandKS = function (target) {
    if (this.azActive) { this._event('ROD_BLOCK', 'АЗ 作動中は КС を動かせない'); return; }
    if (!this.byp.rodblk && target < this.ks && this.n > 1.05) { this._event('ROD_BLOCK', '引抜阻止 (出力 105%)'); return; }
    if (!this.byp.rodblk && target < this.ks && this.period > 0 && this.period < 20) { this._event('ROD_BLOCK', '引抜阻止 (周期 < 20 s)'); return; }
    this.ksTarget = clamp(target, 0, 1); this._ksAt = [this.ks, target > this.ks ? 1 : -1];
  };
  // 手を離した時: 今の位置で止める。短く押しただけでも 0.2 %(推定)は動く
  Simulator.prototype.stopKS = function () {
    if (this.azActive || this.setback) return;
    var a = this._ksAt; this._ksAt = null;
    this.ksTarget = !a ? this.ks : a[1] > 0 ? Math.min(1, Math.max(this.ks, a[0] + 0.002)) : Math.max(0, Math.min(this.ks, a[0] - 0.002));
  };
  Simulator.prototype.commandRS = function (target) { if (this.azActive) return; this.rsAuto = false; this.rsTarget = clamp(target, 0, 1); this._rsAt = [this.rs, target > this.rs ? 1 : -1]; };
  Simulator.prototype.stopRS = function () { var a = this._rsAt; this._rsAt = null; if (!a || this.azActive || this.rsAuto) return; this.rsTarget = a[1] > 0 ? Math.min(1, Math.max(this.rs, a[0] + 0.002)) : Math.max(0, Math.min(this.rs, a[0] - 0.002)); };
  // АРМ の下限 17 %。自動の目標はこれより下がらない (余った蒸気は БРУ-К へ)。КС の挿入などで 16 % を切ると手動に切り替わる
  // (下限があることは出力領域の自動調整器の作り。17 % と、ばたつき防止の 1 % は推定)
  var ARM_MIN = 0.17, ARM_OUT = 0.16;
  Simulator.prototype.setRsAuto = function (on) { if (on && this.n < ARM_MIN) { this._event('RS_AUTO_BLOCK', 'АРМ は 17% 以上で入る'); return; } this.rsAuto = !!on; };
  Simulator.prototype.setRodSpeed = function (s) { this.rodSpeed = s; };
  Simulator.prototype.scram = function (reason) {
    if (this.azActive && this.az > 0.99) return;
    if (!this.azActive) this.azReason = reason || null;
    this.azActive = true; this.azCocked = false;
    this._event('AZ', 'АЗ 作動' + (reason ? ' (' + reason + ')' : ''));
    if (!this.tgTripped) this.tgTrip('АЗ');
  };
  Simulator.prototype.azReset = function () {
    if (!this.azActive) return;
    if (this.az < 0.99) { this._event('AZ_RESET_BLOCK', 'АЗ 棒が下限に着いていない'); return; }
    var minFlow = this.flowFrac;
    if (minFlow < 0.2) { this._event('AZ_RESET_BLOCK', '1 次流量 20% 未満では АЗ を復帰できない'); return; }
    if (this.ks < 0.99) { this._event('AZ_RESET_BLOCK', 'КС 全挿入で復帰'); return; }
    this.azActive = false; this.azCocked = true; this._event('AZ_RESET', 'АЗ 復帰 (棒を上限へ)');
  };
  Simulator.prototype._out = function (k, on) { if (!this.pumpOut) this.pumpOut = [false, false, false, false, false, false]; this.pumpOut[k] = on; };
  // АП: 自動の出力降下。主循環ポンプ (1 次・2 次)・給水ポンプ・タービンの停止で、残りの設備に見合う出力まで КС を速く入れる (推定)
  // 下げる速さ rate は、主循環ポンプの停止で 1 %/秒、タービン・給水ポンプの停止で 2 %/秒 (推定)。前は棒を入れ続けて 4 秒で半分に落ちていた (2026-12-28)
  Simulator.prototype._ap = function (to, why, rate) {
    if (this.byp.ap || this.azActive || this.n <= to || (this.setback && this.setback <= to)) return;
    this.apRef = this.setback && this.apRef != null ? this.apRef : this.n; this.apRate = Math.max(this.setback && this.apRate || 0, rate || 0.01); this.setback = to; this._event('AP', 'АП 作動: 出力を ' + Math.round(to * 100) + '% へ (' + why + ')');
  };
  Simulator.prototype.pumpStart = function (i) {
    if (this.pumpOn[i]) return;
    if (!this.byp.p1 && this.tCold < 200) { this._event('PUMP_BLOCK', 'ГЦН-1-' + (i + 1) + ' 起動阻止 (Na < 200 ℃)'); return; }
    this.pumpOn[i] = true; this.pumpRpmSet[i] = Math.max(this.pumpRpmSet[i], 0.25 * DEF.pumpRpmRated); this.ponyOn[i] = false; this._out(i, false);
    this._event('PUMP_ON', 'ГЦН-1-' + (i + 1) + ' 起動');
  };
  Simulator.prototype.pumpStop = function (i) {
    if (!this.pumpOn[i]) return; this.pumpOn[i] = false; this._out(i, true); this._event('PUMP_OFF', 'ГЦН-1-' + (i + 1) + ' 停止');
    // ループ 1 つが止まると、出力を 2/3 以下へ下げる (АП: 自動の出力降下, 推定)。そのループの 2 次ポンプ・給水も合わせて下げる
    this._ap(0.6, 'ГЦН-1-' + (i + 1) + ' 停止');
    if (this.pump2On[i]) this.pump2Speed(i, 0.3 * DEF.pump2RpmRated);     // そのループの 2 次ポンプは低速へ (IHX を通る 1 次 Na の熱を取り続ける)
  };
  Simulator.prototype.pumpSpeed = function (i, rpm) { this.pumpRpmSet[i] = clamp(rpm, 0.25 * DEF.pumpRpmRated, DEF.pumpRpmRated); };
  Simulator.prototype.pony = function (i, on) { this.ponyOn[i] = !!on; };
  Simulator.prototype.pump2Start = function (i) {
    if (this.pump2On[i]) return;
    if (this.loop2Drain_[i] > 0) { this._event('PUMP_BLOCK', 'ГЦН-2-' + (i + 1) + ' 起動阻止 (ループ ドレン済み)'); return; }
    if (!this.byp.p2 && this.secCold[i] < 200) { this._event('PUMP_BLOCK', 'ГЦН-2-' + (i + 1) + ' 起動阻止 (Na < 200 ℃)'); return; }
    this.pump2On[i] = true; this._out(3 + i, false); this.pump2RpmSet[i] = Math.max(this.pump2RpmSet[i], 0.3 * DEF.pump2RpmRated); this._event('PUMP_ON', 'ГЦН-2-' + (i + 1) + ' 起動');
  };
  /* 2 次系 Na 漏えい (もんじゅ 1995 型): 2 次系 C ループの温度計さやが流力振動で折れて Na が漏れた。
   * 経過 (原子力安全委員会・旧動燃の報告の要約): 温度高と火災警報 → 約 1 分後に Na 漏えい警報 → 運転員が煙を確認 →
   * 出力を下げて約 1 時間半後に手動停止 → ループの Na をタンクへ抜き取り (ドレン) して漏えいが止まった。
   * ここでは漏れる量はループに Na が残っている割合に比例し、ドレンで減る。ドレンは ГЦН-2 停止中だけ。抜き取りの時間 20 分は推定。 */
  Simulator.prototype.loop2Drain = function (i) {
    if (this.loop2Fill_ && this.loop2Fill_[i]) { this.loop2Fill_[i] = false; if (this.pv && this.pv['naDrn' + (i + 1)]) this.pv['naDrn' + (i + 1)].t = 1; this._event('NA_DRAIN', '2 次ループ ' + (i + 1) + ' Na ドレン開始 (ダンプタンクへ)'); return true; }
    if (this.loop2Drain_[i] > 0) return false;
    if (!this.byp.drain && (this.pump2On[i] || this.pump2Rpm[i] > 0.1 * DEF.pump2RpmRated)) { this._event('IL_FAIL', '2 次ループ ' + (i + 1) + ' ドレン阻止 (ГЦН-2-' + (i + 1) + ' 運転中)'); return false; }
    if (this.pv && this.pv['naDrn' + (i + 1)]) this.pv['naDrn' + (i + 1)].t = 1;
    this.loop2Drain_[i] = 1e-6; this._event('NA_DRAIN', '2 次ループ ' + (i + 1) + ' Na ドレン開始 (ダンプタンクへ)'); return true;
  };
  // 充填: ダンプタンク (約 250 ℃ に保温) の Na をループへ戻す。漏れが続いていれば、また漏れる。時間はドレンと同じ 20 分 (推定)
  Simulator.prototype.loop2Fill = function (i) {
    if (!(this.loop2Drain_[i] > 0)) return false;
    if (!this.loop2Fill_) this.loop2Fill_ = [false, false, false];
    if (this.loop2Fill_[i]) return false;
    if (this.pv && this.pv['naDrn' + (i + 1)]) this.pv['naDrn' + (i + 1)].t = 0;
    this.loop2Fill_[i] = true; this._event('NA_FILL', '2 次ループ ' + (i + 1) + ' Na 充填開始'); return true;
  };
  Simulator.prototype.pump2Stop = function (i) {
    if (!this.pump2On[i]) return; this.pump2On[i] = false; this._out(3 + i, true); this._event('PUMP_OFF', 'ГЦН-2-' + (i + 1) + ' 停止');
    this._ap([0.3, 0.3, 0.55][this.pump2On.filter(Boolean).length] || 0.3, 'ГЦН-2-' + (i + 1) + ' 停止');
  };
  Simulator.prototype.pump2Speed = function (i, rpm) { this.pump2RpmSet[i] = clamp(rpm, 0.3 * DEF.pump2RpmRated, DEF.pump2RpmRated); };
  // 主給水ポンプ 3 台。fwOn = 台ごとの指令、feedOn = 運転台数 (読み書きすると、足す時は番号の小さい方から・減らす時は大きい方から)
  Object.defineProperty(Simulator.prototype, 'feedOn', { configurable: true, get: function () { return this.fwOn ? this.fwOn.filter(Boolean).length : 0; }, set: function (k) {
    if (!this.fwOn) this.fwOn = [false, false, false]; var i, B = this.fwpBroken || [];
    for (i = 0; i < 3 && this.feedOn < k; i++) if (!this.fwOn[i] && !B[i]) this.fwOn[i] = true;
    for (i = 2; i >= 0 && this.feedOn > k; i--) this.fwOn[i] = false;
  } });
  Simulator.prototype.feedPump = function (i, on) {
    if (!(i >= 0 && i < 3) || !!on === this.fwOn[i] || on && this.fwpBroken && this.fwpBroken[i]) return;
    this.fwOn[i] = !!on; if (!on) this._fwLess();
  };
  Simulator.prototype.feedPumps = function (k) {
    var avail = 3 - (this.fwpBroken ? this.fwpBroken.filter(Boolean).length : 0);
    k = clamp(k | 0, 0, avail); var less = k < this.feedOn; this.feedOn = k; if (less) this._fwLess();
  };
  Simulator.prototype._fwLess = function () {
    var k = this.feedOn;
    if ( k < 2 && this.n > (k ? 0.55 : 0.05)) this._ap(k ? 0.5 : 0.3, '給水ポンプ 停止', 0.02);   // 1 台で送れるのは 55 % まで
  };
  Simulator.prototype.setFeedValve = function (v) { this.feedAuto = false; this.feedValve = clamp(v, 0, 1); };
  Simulator.prototype.setFeedAuto = function (on) { this.feedAuto = !!on; };
  Simulator.prototype.sgIsolate = function (i) {
    if (this.sgIsolated[i]) return; this.sgIsolated[i] = true; this.pump2Stop(i);
    if (this.pv) { ['na2Iso', 'sgSt', 'sgFw'].forEach(function (p) { if (this.pv[p + (i + 1)]) this.pv[p + (i + 1)].t = 0; }, this); }
    this._event('SG_ISO', 'ループ ' + (i + 1) + ' SG 隔離 (水・蒸気側 遮断, Na 側 排出)');
  };
  // 隔離したループを戻す: 水・蒸気側の弁を開ける。ГЦН-2 を起動すると、2 次 Na の流量に比例して給水が入る。漏れが続いていれば、水素がまた上がる
  Simulator.prototype.sgRestore = function (i) {
    if (!this.sgIsolated[i]) return;
    if (this.h2Sg[i] > 0.3) { this._event('IL_FAIL', 'ループ ' + (i + 1) + ' SG 復旧阻止 (水素 0.3 ppm 超)'); return; }
    this.sgIsolated[i] = false;
    if (this.pv) { ['na2Iso', 'sgSt', 'sgFw'].forEach(function (p) { if (this.pv[p + (i + 1)]) this.valveCmd(p + (i + 1), true); }, this); }
    this._event('SG_ISO', 'ループ ' + (i + 1) + ' SG 隔離 解除');
  };
  Simulator.prototype.ahxSet = function (i, on) { this.ahx[i] = !!on; };
  Simulator.prototype.ahxDamperSet = function (i, v) { this.ahxDamper[i] = clamp(v, 0, 1); };
  Simulator.prototype.tgTrip = function (why) {
    if (this.tgTripped) return; this.tgTripped = true; this.tvTarget = 0; this.revT = 0; if (!this.brk || this.elec < 1 || (this.fault && this.fault.sbo)) this.brk = false; this._event('TG_TRIP', 'タービントリップ' + (why ? ' (' + why + ')' : ''));
    if (this.bypassAuto) this.bypQ = 0.6;            // БРУ-К を急開 (約 1.5 秒)
    if (this.n > 0.35) this._ap(0.3, 'タービントリップ', 0.02);                     // БРУ-К の容量に合わせる (推定)
  };
  Simulator.prototype.tgReset = function () {
    if (!this.tgTripped) return;
    if (!this.byp.tgreset) { if (this.vacuum < 80) { this._event('TG_RESET_BLOCK', '真空 80 kPa 未満'); return; } if (this.oilOk === false) { this._event('TG_RESET_BLOCK', '潤滑油圧 低'); return; } if (this.ehcOk === false) { this._event('TG_RESET_BLOCK', '制御油圧 低'); return; } }
    this.tgTripped = false; this.tvTarget = 0; this.gov = true; this.rpmRef = this.rpm; this._event('TG_RESET', 'タービン復帰');
  };
  Simulator.prototype.setTV = function (v) { if (this.tgTripped) return; this.tvTarget = clamp(v, 0, 1); if (!this.brk) this.gov = false; };   // 弁を手で動かすと、調速は外れる
  // 調速: TG 復帰の後、保持回転数まで昇速率で上げ、そこで保つ。並列中は 3000 rpm のまま
  Simulator.prototype.setSpeedTarget = function (rpm) { if (this.brk) return false; this.speedTarget = clamp(rpm, 0, 3000); this.gov = true; this.rpmRef = this.rpm; };
  Simulator.prototype.setAccel = function (r) { this.accel = clamp(r, 1, 15); };
  Simulator.prototype.breaker = function (on) {
    if (on) { if (this.brk) return; if (!this.syncOn && !this.byp.sync) { this._event('BRK_BLOCK', '同期検定器が切'); return; } if (!this.tgTripped && this.byp.sync && Math.abs(this.rpm - 3000) > 15) { this._badSync(); return; } if (this.tgTripped || Math.abs(this.rpm - 3000) > 15) { this._event('BRK_BLOCK', '同期条件 外れ (3000 ±15 rpm)'); return; } this.brk = true; this.speedTarget = 3000; this._event('BRK', '遮断器 投入'); }
    else { if (this.brk) { this.speedTarget = 3000; this.gov = true; this.rpmRef = 3000; } this.brk = false; this._event('BRK', '遮断器 開放'); }   // 負荷遮断: 調速が弁を絞って 3000 rpm に戻す
  };
  Simulator.prototype.setLoad = function (mw) { this.loadSet = clamp(mw, 0, 880); };
  Simulator.prototype.setBypassAuto = function (on) { this.bypassAuto = !!on; };
  Simulator.prototype.setCW = function (on) { this.cwOn = !!on; };
  // 循環水の吐出弁の開き: 運転中のポンプの弁だけで見る。止まっているポンプの弁が閉じていても、通水は減らない (cwRun は復水器の盤が書く)
  Simulator.prototype._cwOpen = function () { var o = 0, r = 0; for (var k = 0; k < 3; k++) if (!this.cwRun || this.cwRun[k]) { r++; o += this.pvF('cwD' + (k + 1)); } return r ? o / r : 0; };

  // БРУ-К の圧力設定: 並列中 14.2 MPa、解列中 13.0 MPa。2 次ナトリウムが冷えている時は、その温度で沸かせる圧力まで設定も下げる (滑り圧力)
  Simulator.prototype._bySet = function () {
    var dp = this.bypDp || 0; if (this.brk) return 14.2 + dp;
    var T = 0; for (var i = 0; i < 3; i++) if (!this.sgIsolated[i] && this.pump2Rpm[i] > 50) T = Math.max(T, this.secHot[i]);
    return (T ? clamp(psat(T + 273.15 - 25), 0.2, 13.0) : 13.0) + dp;
  };
  Simulator.prototype._tInSet = function () { return 354 + 16 * (1 - clamp(this.n, 0, 1)); };

  // ---------------------------------------------------------- 計算
  Simulator.prototype._sub = function (h) {
    var d = DEF, i;
    if (this._pvStep) this._pvStep(h);
    // --- ポンプ (回転数は時定数で追う。停止は惰性で約 60 s)
    var flow = 0;
    for (i = 0; i < 3; i++) {
      var tgt = this.pumpOn[i] ? this.pumpRpmSet[i] : (this.ponyOn[i] ? 0.25 * d.pumpRpmRated : 0);
      var tau = this.pumpOn[i] || this.ponyOn[i] ? 20 : 45;
      this.pumpRpm[i] += (tgt - this.pumpRpm[i]) * Math.min(1, h / tau);
      flow += this.pumpRpm[i] / d.pumpRpmRated / 3;
    }
    flow *= 1 - (this._fsum ? this._fsum('pump.degrade') : 0);   // 故障: 1次ポンプの性能低下
    var natural = 0.05 * Math.sqrt(clamp(((this.tCoreNaOut || this.tHot) - this.tCold) / 193, 0, 4));   // 自然循環 (炉心の温度差 193 ℃ で約 5%, 推定)
    this.flowFrac = Math.max(flow, natural);
    var mdot = this.flowFrac * d.primaryFlowRated;
    var flow2 = [0, 0, 0];
    for (i = 0; i < 3; i++) {
      var t2 = this.pump2On[i] ? this.pump2RpmSet[i] : 0;
      this.pump2Rpm[i] += (t2 - this.pump2Rpm[i]) * Math.min(1, h / (this.pump2On[i] ? 15 : 35));
      var iso2 = this.pvF ? this.pvF('na2Iso' + (i + 1)) : 1;
      var ahxF = (i < 2 ? RF(this.ahx, i) * 0.02 * (this.pvF ? this.pvF('ahxV' + (i + 1)) : 1) : 0);
      flow2[i] = Math.max(this.pump2Rpm[i] / d.pump2RpmRated * iso2, ahxF);
      if (PPV && PPV.stepPumpGuard) {
        (function (self, idx) {
          PPV.stepPumpGuard(self, 'gcn2_' + (idx + 1), h, {
            run: !!self.pump2On[idx], suct: 1, disch: self.pvPos ? self.pvPos('na2Iso' + (idx + 1)) : 1,
            minFlow: 0, cavSec: 20, deadSec: 90, name: '2次 Na ポンプ ГЦН-2-' + (idx + 1),
            onBreak: function () { self.pump2Stop(idx); }
          });
        })(this, i);
      }
      if (this.pvPos && this.pvPos('naDrn' + (i + 1)) > 0.5 && !this.pump2On[i] && this.loop2Drain_[i] === 0) {
        this.loop2Drain_[i] = 1e-6;
        this._event('NA_DRAIN', '2 次ループ ' + (i + 1) + ' Na ドレン開始 (ドレン弁開)');
      }
      if (this.loop2Drain_ && this.loop2Drain_[i] > 0) flow2[i] *= 1 - this.loop2Drain_[i];   // 抜き取ったループは熱を運ばない
    }
    this.flow2 = flow2;
    HP.step(this, h, this.tHot);
    // --- 制御棒の動き
    var vKS = { slow: 0.0002, mid: 0.0005, fast: 0.001 }[this.rodSpeed] || 0.0005;   // 全ストローク ≈ 33 分 (中速, 推定)
    if (this.azActive) { this.ksTarget = 1; this.rsTarget = 1; this.rsAuto = false; this.az = Math.min(1, this.az + h / 1.2); this.ks = Math.min(1, this.ks + h / 40); this.rs = Math.min(1, this.rs + h / 40); }
    else {
      if (this.azCocked) this.az = Math.max(0, this.az - h / 60);
      if (this.setback) {                                       // АП: КС を速く入れて、目標以下で止める
        // 目標の出力を一定の速さで下げ、実際の出力がそれより高い分だけ КС を入れる
        if (this.apRef == null) { this.apRef = this.n; this.apRate = 0.01; }
        this.apRef = Math.max(this.setback, this.apRef - this.apRate * h); this.loadSet = Math.min(this.loadSet, 880 * this.apRef);
        vKS = clamp((this.n - this.apRef) * 0.1, 0, 0.006); this.ksTarget = vKS > 0 ? Math.min(1, this.ks + 0.01) : this.ks;
        if (this.apRef <= this.setback && this.n <= this.setback + 0.01) { this.ksTarget = this.ks; this.setback = 0; this.apRef = null; this.apRate = 0; this._event('AP_END', 'АП 終了'); }
      }
      if (this.ksTarget < this.ks && ((this.period > 0 && this.period < 20) || this.n > 1.05)) { this.ksTarget = this.ks; this._event('ROD_BLOCK', '引抜阻止 (' + (this.n > 1.05 ? '出力 105%' : '周期 < 20 s') + ')'); }
      this.ks += clamp(this.ksTarget - this.ks, -vKS * h, vKS * h);
      if (this.rsAuto && this.n < ARM_OUT) { this.rsAuto = false; this.rsTarget = this.rs; this._event('RS_AUTO_OUT', 'АРМ 切 (出力 17 % 未満)。РС 手動'); }
      if (this.rsAuto) {
        // 負荷設定に合わせ、主蒸気圧が 13.5 MPa に落ち着くまで出力をゆっくり足し引きする
        var dT = this.brk ? (13.5 - this.steamP) * 0.00005 * h : 0;
        if (dT > 0 && Math.min(this.loadSet / 880, HP.limit(this)) + (this.nTrim || 0) >= HP.limit(this)) dT = 0;   // 保持点で頭打ちの間は、足す方をためない
        this.nTrim = clamp((this.nTrim || 0) + dT, -0.1, 0.1);
        var err = this.n - clamp(this.loadSet / 880 + this.nTrim + clamp((13.5 - this.steamP) * 0.01, -0.02, 0.02), ARM_MIN, Math.min(1, HP.limit(this)));
        if (this.brk) this.rsTarget = clamp(this.rs + err * 0.02, 0, 1);
      }
      this.rs += clamp(this.rsTarget - this.rs, -0.01 * h, 0.01 * h);
    }
    // 水力浮遊棒: 1 次流量が 50% を切ると支えを失って落ち始め、約 2 s で全挿入。流量が 70% 以上に戻ると浮き上がる (推定)
    if (this.flowFrac < 0.5) { this.paz = Math.min(1, this.paz + h / 2); if (!this.pazLatched && this.paz > 0.1) { this.pazLatched = true; this._event('PAZ', '水力浮遊棒 落下 (1 次流量 低)'); } }
    else if (this.flowFrac > 0.7 && !this.azActive) { this.paz = Math.max(0, this.paz - h / 30); if (this.paz === 0) this.pazLatched = false; }
    // --- 反応度
    var rRod = this._rodRho(), fb = this._feedbackRho();
    this.rho.rod = rRod; this.rho.doppler = K_DOPPLER * Math.log((this.tFuel + 273.15) / (this.tFuel0 + 273.15));
    this.rho.na = A_NA * (this.tCoreNa - 450.5); this.rho.axial = A_AXIAL * (this.tFuel - this.tFuel0); this.rho.radial = A_RADIAL * (this.tCold - this.tIn0);
    var rho = rRod + fb + this.rhoBias;
    this.rho.total = rho;
    // --- 動特性 (Λ が小さいので内部を細かく刻む)
    var y = [this.n].concat(this.C), m = Math.max(1, Math.ceil(h / 0.02)), hh = h / m;
    for (var k = 0; k < m; k++) y = solveKineticsBE(y, rho, hh, this.source / LAMBDA_PROMPT * 1e-3);
    var nOld = this.n; this.n = Math.max(0, y[0]); this.C = y.slice(1);
    if (this.n > 1e-9 && nOld > 1e-9) { var dl = Math.log(this.n / nOld) / h; this.period = Math.abs(dl) > 1e-6 ? 1 / dl : 1e9; } else this.period = 1e9;
    var _ip = Math.abs(this.period) < 1e8 ? 1 / this.period : 0; this.ipM = (this.ipM || 0) + (_ip - (this.ipM || 0)) * (1 - Math.exp(-h / 2));   // 周期計・対数率計は時定数 2 秒のろ波を通して見せる(1 コマごとの差をそのまま出すと 0.38 ↔ 0.00 と往復する)。保護は this.period を見る
    // 崩壊熱
    var dec = 0; for (i = 0; i < 5; i++) { var g = DECAY_GROUPS[i]; this.decay[i] += (g.frac * this.n - this.decay[i]) * g.lambda * h; dec += this.decay[i]; }
    this.decayFrac = dec;
    var Pth = d.thermalMW * (this.n * (1 - 0.07) + dec);           // MW
    // --- 燃料・炉心 Na
    var Cf = 30e3 * 0.33 / 1e3;                                    // 燃料熱容量 [MJ/K]: 30 t × 0.33 kJ/kgK = 9.9 MJ/K (時定数 ≈ 5 s)
    var G = d.thermalMW / HF_RATED;                                // 燃料→Na の熱伝達 [MW/K]
    var qFN = G * (this.tFuel - this.tCoreNa);
    this.thermalMW = qFN;                                           // 盤の熱出力 = 燃料から Na へ移る熱。中性子の出力より燃料の熱容量の分 (約 5 秒) 遅れる
    this.tFuel += (Pth - qFN) / Cf * h;
    var cp = naCp(this.tCoreNa);
    var tOutCore = this.tCold + (mdot > 1 ? qFN * 1e3 / (mdot * cp) : 0);
    var CcoreNa = MASS_NA_CORE * cp / 1e3;                          // MJ/K
    var qOut = mdot * cp * (this.tCoreNa - this.tCold) * 2 / 1e3;  // 流れで運ぶ [MW] (平均温度 = (入口+出口)/2)
    this.tCoreNa += (qFN - qOut) / CcoreNa * h;
    if (mdot < 1) this.tCoreNa += (qFN) / CcoreNa * h * 0;          // 流れ無しは上の式でそのまま上がる
    var tCoreOut = 2 * this.tCoreNa - this.tCold;
    // --- 上部プレナム (高温) ← 炉心出口, 下部プレナム (低温) ← IHX 出口
    var Ch = MASS_NA_HOT * cp / 1e3, Cc = MASS_NA_COLD * cp / 1e3;
    this.tHot += mdot * cp * (tCoreOut - this.tHot) / 1e3 / Ch * h;
    // IHX: 各ループ 2 基。効率は両側の流量で決まる (ε-NTU 簡易)
    var qIHX = 0; this.qLoop = [0, 0, 0];
    for (i = 0; i < 3; i++) {
      var m1 = mdot / 3, m2 = flow2[i] * 2780;            // 2 次流量はループ当たり 2780 kg/s
      var cp2 = naCp((this.secHot[i] + this.secCold[i]) / 2), C1 = m1 * cp, C2 = m2 * cp2;
      var Cmin = Math.min(C1, C2), Cmax = Math.max(C1, C2);
      var q = 0;
      if (Cmin > 1) {
        var NTU = 4.7 * Math.pow(this.flowFrac + 0.05, -0.2) * (2780 * 1.27) / Math.max(Cmin, 1);   // UA: 定格で NTU ≈ 4.7 (効率 0.83, 1 ループ 700 MW)
        NTU = clamp(NTU, 0.2, 8);
        var cr = Cmin / Cmax, eps = (1 - Math.exp(-NTU * (1 - cr))) / (1 - cr * Math.exp(-NTU * (1 - cr)) + 1e-9);
        if (cr > 0.999) eps = NTU / (1 + NTU);
        q = clamp(eps, 0, 0.98) * Cmin * (this.tHot - this.secCold[i]) / 1e3;
      }
      this.qLoop[i] = q; qIHX += q;
      // 2 次系ホットレグ ← IHX 出口
      var C2h = 120e3 * cp2 / 1e3;
      var t2out = C2 > 1 ? this.secCold[i] + q * 1e3 / C2 : this.secHot[i];
      this.secHot[i] += (C2 > 1 ? (C2 * (t2out - this.secHot[i]) / 1e3) : -0.002 * (this.secHot[i] - 150)) / C2h * h;
    }
    var tIhxOut = mdot > 1 ? this.tHot - qIHX * 1e3 / (mdot * cp) : this.tHot;
    this.tHot -= 0;                                               // 上部プレナムからは IHX が熱を取る (流れで混ぜる)
    this.tHot += (mdot > 1 ? 0 : -0.0004 * (this.tHot - this.tCold)) * h;
    this.tCold += (mdot * cp * (tIhxOut - this.tCold) / 1e3 + 0.5 * (mdot < 1 ? (this.tHot - this.tCold) * 0.01 : 0)) / Cc * h;
    this.tCold -= 0.4 / Cc * h;                                     // 炉容器の放熱 (保温ヒータと相殺される程度)
    this.tCoreNaOut = tCoreOut;
    // --- SG (2 次 Na → 水・蒸気) と AHX
    var qSG = 0; this.qSgLoop = [0, 0, 0];
    if (!this.fwpBroken) this.fwpBroken = [false, false, false];
    var fwpEffN = 0;
    for (i = 0; i < 3; i++) {
      var fRun = this.fwOn[i] && !this.fwpBroken[i];
      if (PPV && PPV.stepPumpGuard) {
        (function (self, idx, run) {
          PPV.stepPumpGuard(self, 'fwp' + (idx + 1), h, {
            run: run, suct: self.pvPos ? self.pvPos('fwpS' + (idx + 1)) : 1,
            disch: self.pvPos ? self.pvPos('fwpD' + (idx + 1)) : 1,
            minFlow: self.pvPos ? self.pvPos('mfv') : 0, cavSec: 18, deadSec: 90,
            name: '主給水ポンプ ПЭН-' + (idx + 1),
            onBreak: function () { self.fwpBroken[idx] = true; self.fwOn[idx] = false; }
          });
        })(this, i, fRun);
      }
      // 台ごとの回転。送れる量はこれに合わせる。破損した台も惰性で止まる
      if (!this.fwF) this.fwF = [null, null, null];
      this.fwF[i] = go(this.fwF[i], this.fwpBroken[i] ? 0 : RF(this.fwOn, i), 1, 12, h);
      if (this.fwF[i] > 0) fwpEffN += this.fwF[i] * (this.pvF ? this.pvF('fwpS' + (i + 1)) * this.pvF('fwpD' + (i + 1)) : 1);
    }
    if (PPV && PPV.revN) fwpEffN = Math.max(0, fwpEffN - PPV.revN(this, 'fwp')) * PPV.mfvF(this, 'mfv');   // 逆流しているポンプと、ミニマムフロー弁から戻る分
    if (this.daLevel != null && this.daLevel < 0.3 && this.fwOn.some(Boolean) && !this.byp.fp) { this.fwOn = [false, false, false]; this._event('FEED_TRIP', '主給水ポンプ 全台トリップ (脱気器 水位 低)'); }   // 5・6号機と同じ (2026-12-31)
    var feedCapBase = fwpEffN <= 0 ? 0 : (fwpEffN <= 1 ? 0.55 * fwpEffN : (fwpEffN <= 2 ? 0.55 + 0.53 * (fwpEffN - 1) : 1.08 + 0.32 * (fwpEffN - 2)));
    var feedCap = feedCapBase * (this._fhas && this._fhas('feed.capacity') ? this._fv('feed.capacity') : 1);
    if (this.feedAuto && !(this._fhas && this._fhas('valve.feedStuck'))) {
      // 給水は炉の熱出力 (崩壊熱を含む) に合わせ、炉入口 Na をその出力の値 (定格 354 ℃、停止中 370 ℃) に、並列中は主蒸気圧を 13.5 MPa に近づける
      var want = clamp(Pth / d.thermalMW * 0.985 + clamp((this.tCold - this._tInSet()) * 0.001, -0.08, 0.08)
        + (this.brk ? clamp((13.5 - this.steamP) * 0.03, -0.05, 0.05) : 0), 0, 1.2);
      this.feedValve += clamp(want / Math.max(feedCap, 0.01) - this.feedValve, -0.05 * h, 0.05 * h);
      this.feedValve = clamp(this.feedValve, 0, 1);
    }
    this.feedFlow = feedCap * this.feedValve * d.steamFlowRated;
    this.feedTF = go(this.feedTF, this.feedOn ? 1 : 0, 120, 120, h);
    var tsatC = tsat(Math.max(this.steamP, 0.11));
    var self = this, isoD = [0, 1, 2].map(function (k) { return self.sgIsolated[k] && !(self.pvF && (self.pvF('sgSt' + (k + 1)) > 0.01 || self.pvF('sgFw' + (k + 1)) > 0.01)); });   // 隔離は、水・蒸気側の弁が閉まり切った時に済む (それまでは弁の開きで減る)
    var f2sum = 0; for (i = 0; i < 3; i++) if (!isoD[i]) f2sum += flow2[i] * (this.pvF ? this.pvF('sgFw' + (i + 1)) : 1);
    var feedShare = [0, 0, 0]; for (i = 0; i < 3; i++) feedShare[i] = (!isoD[i] && f2sum > 0.01) ? flow2[i] * (this.pvF ? this.pvF('sgFw' + (i + 1)) : 1) / f2sum : 0;   // 給水は 2 次 Na 流量×SG給水弁に比例して各ループへ
    var sgStSum = 0, qSt = 0; if (!this.qBoil) this.qBoil = [null, null, null];
    for (i = 0; i < 3; i++) {
      var m2b = flow2[i] * 2780, C2b = m2b * naCp((this.secHot[i] + this.secCold[i]) / 2);
      var sgStF = this.pvF ? this.pvF('sgSt' + (i + 1)) : 1;
      var qs = 0;
      if (!isoD[i] && C2b > 1 && this.feedFlow > 1 && sgStF > 0.01) {
        var effS = 0.672 * clamp(this.sgSecOn[i] / 10, 0, 1) * clamp(this.feedFlow * feedShare[i] / (DEF.steamFlowRated / 3 * Math.max(flow2[i], 0.05)) * 1.15, 0, 1) * clamp(this.sgWater[i], 0, 2); effS = Math.min(effS, 0.92);   // 定格で 1 ループ 700 MW。水が多いほど伝熱面が長く濡れる (貫流形。入った給水は全部蒸気になる所で落ち着く)
        qs = effS * C2b * (this.secHot[i] - this.feedT()) / 1e3 * sgStF;
        qs = Math.max(0, qs) * clamp((this.secHot[i] - tsatC) / 12, 0, 1);   // ナトリウムが飽和温度より冷たい間は蒸気にならない
      }
      var qa = i < 2 ? RF(this.ahx, i) * (0.2 + 7.8 * this.ahxDamper[i]) * clamp((this.secHot[i] - 30) / 470, 0, 1.2) * (this.pvF ? this.pvF('ahxV' + (i + 1)) : 1) : 0;   // AHX 1 系統 最大 ≈ 8 MW (推定)
      // 蒸気の量は、蒸発器の水と管の熱容量の分だけ遅れて変わる (時定数 8 秒: 推定)
      var qv = sgStF > 0.01 && !isoD[i] ? qs / sgStF : 0; this.qBoil[i] = this.qBoil[i] == null || sgStF <= 0.01 || isoD[i] ? qv : this.qBoil[i] + (qv - this.qBoil[i]) * Math.min(1, h / 8); qSt += this.qBoil[i] * (isoD[i] ? 0 : sgStF);
      this.qSgLoop[i] = qs; qSG += qs; if (!isoD[i]) sgStSum += sgStF;
      var C2c = 120e3 * naCp((this.secHot[i] + this.secCold[i]) / 2) / 1e3;
      var t2c = C2b > 1 ? this.secHot[i] - (qs + qa) * 1e3 / C2b : this.secCold[i];
      this.secCold[i] += (C2b > 1 ? C2b * (t2c - this.secCold[i]) / 1e3 : -(qa) - 0.002 * (this.secCold[i] - 150)) / C2c * h;
      // 蒸発器の水量: 給水 - 蒸気
      this.sgWater[i] = clamp(this.sgWater[i] + (this.feedFlow * feedShare[i] - qs * 1e3 / 2430) / 600 * h, 0, 1.8);
    }
    this.qSG = qSG;
    // --- 主蒸気 (主蒸気元弁 msv・暖管バイパス msByp・ドレン msDrn)
    var steamGen = qSt > 0.5 ? qSt * 1e3 / (3330 - 900) : 0;       // kg/s (給水 210 ℃ → 490 ℃ 過熱蒸気 Δh ≈ 2430 kJ/kg)
    var msvF = this.pvF ? this.pvF('msv') : 1;
    var tvFlow = this.tv * d.steamFlowRated * Math.max(this.steamP, 0) / d.steamP * msvF;
    if (this.bypassAuto) { var byT = clamp((this.steamP - this._bySet()) / 0.8, 0, 1) * clamp((this.vacuum - 40) / 20, 0, 1); this.bypass += clamp(byT - this.bypass, -0.1 * h, 0.5 * h); }
    if (this.bypQ > 0) { this.bypass = Math.min(this.bypQ, this.bypass + 0.5 * h); if (this.bypass >= this.bypQ || !this.bypassAuto) this.bypQ = 0; }   // 設定値から 0.8 MPa で全開 (比例)。復水器の真空が悪い時は閉じる
    var byFlow = this.bypass * 0.6 * d.steamFlowRated * Math.max(this.steamP, 0) / d.steamP * msvF;   // BRU-K 60% (推定)
    this.drnFlow = PPV && PPV.drnFrac ? PPV.drnFrac(this, 'msDrn', d.steamP) * d.steamFlowRated : 0;   // 開いたドレン弁から抜ける蒸気 (戻らない)
    this.steamFlow = tvFlow + byFlow + this.drnFlow;
    this.steamP = Math.max(0.1, this.steamP + (steamGen - this.steamFlow) / 120 * h);   // 蒸気系の容量 ≈ 120 kg/MPa (推定)
    this.steamT += ((qSG > 1 ? Math.min(this.secHot[0] - 15, 490 + (this.secHot[0] - 505)) : tsatC) - this.steamT) * Math.min(1, h / 30);
    if (PPV && PPV.stepWarm) {
      this._bnWarm = PPV.stepWarm(this, 'ms', h, {
        pUp: this.steamP, tSteam: this.steamT,
        byp: this.pvPos ? this.pvPos('msByp') : 0, drn: this.pvPos ? this.pvPos('msDrn') : 0,
        main: this.pvPos ? this.pvPos('msv') : 1, name: '主蒸気管'
      });
    }
    // 安全弁 (ばね式): 16.0 MPa で吹き始め、圧力に応じた開きで吹き、15.2 MPa で閉じる。容量は定格の蒸気量の 110 %。
    // 前は全開か全閉だけで、15〜16 MPa を 1 秒ごとに往復していた (2026-12-29)
    if (this.steamP > 16.0) this._safetyValve = true; else if (this.steamP < 15.2) this._safetyValve = false;
    var svT = this._safetyValve ? clamp((this.steamP - 15.2) / 0.8, 0, 1) : 0; this.svLift = (this.svLift || 0) + clamp(svT - (this.svLift || 0), -1.5 * h, 1.5 * h);
    if (this.svLift > 0) this.steamP = Math.max(Math.min(this.steamP, 15.0), this.steamP - 1.1 * d.steamFlowRated * this.svLift * this.steamP / 16 / 120 * h);
    // --- タービン発電機
    var tvGain = 0.35 * 1.0375 * d.steamFlowRated * Math.max(this.steamP, 0) / d.steamP * msvF * (1 - clamp((490 - this.steamT) * 0.0008, 0, 0.3)), rpmLoss = this.rpm > 0 ? this.rpm * 0.001 + 1 : 0;   // 弁 全開の加速・風損と軸受の減速 [rpm/s]
    if (!this.brk && !this.tgTripped && this.gov) {
      var ref0 = this.rpmRef == null ? this.rpm : this.rpmRef;
      this.rpmRef = clamp(ref0 + clamp(this.speedTarget - ref0, -this.accel * h, this.accel * h), 0, this.rpm + 60);   // 蒸気が足りない時は基準も待つ
      var aW = (this.rpmRef - ref0) / h + (this.rpmRef - this.rpm) * 0.15;
      this.tvTarget = clamp((aW + rpmLoss) / Math.max(tvGain, 1), 0, 0.15);
      if (this.rpm > this.rpmRef + 15) this.tv += clamp(this.tvTarget - this.tv, -2 * h, 0);   // 急閉 (約 0.5 秒: 推定)
    }
    this.tv += clamp(this.tvTarget - this.tv, -0.3 * h, 0.03 * h); if (this.tvTarget < this.tv - 0.001 && !this.tgTripped) this.tv += clamp(this.tvTarget - this.tv, -0.02 * h, 0);
    var Pmech = tvFlow * 1.0375 * (1 - clamp((490 - this.steamT) * 0.0008, 0, 0.3)) * clamp(1 - 0.008 * (94 - this.vacuum), 0.5, 1);   // MW (定格の熱で 863 kg/s・加減弁 ほぼ全開 → 発電端 880 MW。係数は熱収支に合わせた)
    // タービントリップ: 主蒸気止め弁は 0.25 秒で閉じ、遮断器は蒸気が切れて逆電力になってから開く (2 秒: 推定)。前は蒸気が残ったまま先に開いて 3500 rpm まで上がっていた (2026-12-30)
    if (this.tgTripped) { this.tv = Math.max(0, this.tv - 4 * h); if (this.brk) { this.revT = Pmech < 5 ? (this.revT || 0) + h : 0; if (this.revT > 2) { this.brk = false; this.revT = 0; this._event('BRK', '逆電力: 遮断器 開放'); } } }
    if (this.brk) {
      this.rpm = 3000; this.elec = Math.max(0, Pmech * 0.985);
      if (!this.tgTripped) {                                    // 出力調節。主蒸気圧が 13.2 MPa を切ると、圧力を守って弁の上限を下げる (前圧調整。12.0 MPa で全閉)
        var e = Math.min(this.loadSet, 880 * (HP.limit(this) - 0.045)) - this.elec, tvMax = clamp((this.steamP - 12.0) / 1.2, 0, 1);
        this.tvTarget = clamp(Math.min(this.tvTarget + e / 880 * 0.02 * h, tvMax), 0, 1);
      }
    }
    else { this.elec = 0; this.rpm = clamp(this.rpm + (Pmech * 0.35 - rpmLoss) * h, 0, 3600); }   // 慣性定数 約 4 秒 (推定)
    if (this.rpm >= 3300 && !this.tgTripped) this.tgTrip('過速度');   // 定格の 110 %
    var cwF = this.pvF ? this._cwOpen() : 1;
    var vbOpen = this.pvPos ? this.pvPos('vb') > 0.1 : false;
    var vacTarget = (this.cwOn && !vbOpen && cwF > 0.1) ? 95 * clamp(cwF * 1.15, 0.5, 1) : 0;
    if (this.hwLevel > 250) vacTarget = Math.max(0, vacTarget - (this.hwLevel - 250) * 0.6);   // 復水ポンプが止まってホットウェルがあふれると、細管が水に浸かって真空が下がる (5・6号機と同じ。2026-12-31)
    this.vacuum = Math.max(0, this.vacuum + (vacTarget - this.vacuum) * Math.min(1, h / (vbOpen ? 120 : 60)) - (this.steamFlow > 0 && (!this.cwOn || cwF <= 0.1) ? 0.5 * h : 0));
    if (this.vacuum < 60 && !this.tgTripped && !this.byp.vactrip) this.tgTrip('真空 低');
    if (this.oilOk === false && this.rpm > 300 && !this.tgTripped && !this.byp.lube) this.tgTrip('潤滑油圧 低');
    if (this.ehcOk === false && !this.tgTripped) this.tgTrip('制御油圧 低');
    // --- 炉容器 Na 液位 (熱膨張) とカバーガス
    var rhoAvg = naRho((this.tHot + this.tCold) / 2);
    this.naLevel = (naRho(450) / rhoAvg - 1) * 8300 - (this.naLeak || 0);  // mm (定格平均温度 450 ℃ 基準。Na 約 1000 m³ / 液面 約 120 m² として推定)
    this.naLevelProg = (naRho(450) / rhoAvg - 1) * 8300;   // 温度から決まる液位 (この差が漏えい)
    // カバーガス: Ar の量 (定格 = 1) と液位で決まる圧力。補給は供給元の 0.08 MPa まで、放出は大気圧まで。1 分で約 1.2 kPa (推定)
    if (this.arMass == null) this.arMass = 1;
    var arP0 = 0.1013 + DEF.coverGasMPa + this.naLevel * 0.00002;
    if ((this.arSup || (this.pvPos && this.pvPos('arSupV') > 0.5)) && this.coverGas < 0.08) this.arMass += 0.00002 / arP0 * h;
    if ((this.arVent || (this.pvPos && this.pvPos('arVntV') > 0.5)) && this.coverGas > 0) this.arMass -= 0.00002 / arP0 * h;
    this.coverGas = arP0 * this.arMass - 0.1013;
    // --- 2 次系 Na 漏えい・SG 水漏えい (故障で入る)
    for (i = 0; i < 3; i++) {
      if (this.sgLeak[i] > 0 && !this.sgIsolated[i]) this.h2Sg[i] += (this.sgLeak[i] * 50 - this.h2Sg[i] * 0.01) * h; else this.h2Sg[i] += (0.02 - this.h2Sg[i]) * 0.01 * h;
    }
    for (var li = 0; li < 3; li++) {   // 2 次系 Na 漏えいとドレン
      if (this.loop2Fill_ && this.loop2Fill_[li]) {
        var add = Math.min(this.loop2Drain_[li], h / 1200), was = 1 - this.loop2Drain_[li], now = was + add;
        this.loop2Drain_[li] -= add;
        this.secHot[li] = (this.secHot[li] * was + 250 * add) / now; this.secCold[li] = (this.secCold[li] * was + 250 * add) / now;   // 戻した Na と混ざる
        if (this.loop2Drain_[li] < 1e-9) { this.loop2Drain_[li] = 0; this.loop2Fill_[li] = false; this._event('NA_FILL', '2 次ループ ' + (li + 1) + ' Na 充填完了'); }
      } else if (this.loop2Drain_[li] > 0 && this.loop2Drain_[li] < 1) {
        this.loop2Drain_[li] = Math.min(1, this.loop2Drain_[li] + h / 1200);
        if (this.loop2Drain_[li] >= 1) this._event('NA_DRAIN', '2 次ループ ' + (li + 1) + ' Na ドレン完了');
      }
      var lr = this.naLeak2[li] * (1 - this.loop2Drain_[li]);
      if (lr > 0) { this.naLeaked2[li] += lr * h; this.naLeakT[li] += h; }
    }
    this._protect(h);
  };
  Simulator.prototype.feedT = function () { return 150 + 60 * (this.feedTF == null ? (this.feedOn ? 1 : 0) : this.feedTF); };   // 給水加熱器の水が入れ替わるのに合わせて変わる

  // ---------------------------------------------------------- 保護 (АЗ の条件。設定値は BN-600 の公表例にならった推定)
  Simulator.prototype._protect = function (h) {
    var a = this.alarms = {};
    a.N_HI = this.n > 1.07; a.N_HIHI = this.n > 1.10;
    a.PERIOD = this.period > 0 && this.period < 20; a.PERIOD_HIHI = this.period > 0 && this.period < 10;
    var tOutI = this._fInd ? this._fInd('tout', this.tHot) : this.tHot;   // 警報は盤の指示と同じ計器。АЗ は別の 3 つの温度計の 2 つ以上で働くので、1 つのずれでは動かない (下の trip)
    a.T_OUT_HI = tOutI > 560; a.T_OUT_HIHI = tOutI > 575;
    a.T_IN_HI = this.tCold > 375;
    a.FLOW_LO = this.flowFrac < 0.9 * Math.min(1, Math.max(this.n, 0.25)) && this.n > 0.05;
    a.PUMP_TRIP = !!this.pumpOut && this.pumpOut.some(Boolean);
    a.NA_LVL_LO = this.naLevel - (this.naLevelProg || 0) < -150; a.NA_LVL_HI = this.naLevel > 200;
    a.COVER_HI = this.coverGas > 0.09;
    a.SG_H2 = this.h2Sg.some(function (x) { return x > 0.3; });
    a.SG_H2_HIHI = this.h2Sg.some(function (x) { return x > 1.5; });
    a.STEAM_P_HI = this.steamP > 15; a.STEAM_P_LO = this.steamP < 11 && this.brk;
    a.SV = !!this._safetyValve;
    a.TG_TRIP = this.tgTripped; a.AZ = this.azActive; a.PAZ = this.paz > 0.05;
    a.VAC_LO = this.vacuum < 80 && this.steamFlow > 10;
    a.FEED_LO = this.feedFlow < Math.max(this.steamFlow * 0.8, (this.thermalMW || 0) / DEF.thermalMW * DEF.steamFlowRated * 0.85) && this.n > 0.1;   // 蒸気の量か、炉の熱出力に給水が足りない
    a.NA_FIRE = this.naLeak2.some(function (x, k) { return x * (1 - this.loop2Drain_[k]) > 0; }, this);   // 煙・火災感知器
    a.NA_LEAK2 = this.naLeakT.some(function (x, k) { return x > 60 && this.naLeak2[k] * (1 - this.loop2Drain_[k]) > 0; }, this);   // 漏えい検出器 (約 1 分後)
    a.NA_FREEZE = this.tCold < 150 || this.secCold.some(function (x) { return x < 150; });
    if (this.pvAlarmMap) this.pvAlarmMap(a);
    a.MS_THERM = !!(this._bnWarm && this._bnWarm.therm);
    a.WATER_HAMMER = !!(this._bnWarm && this._bnWarm.hammer > 0.2);
    a.FWP_DAMAGE = !!(this.fwpBroken && this.fwpBroken.some(Boolean));
    if (this.azActive) return;
    var trip = null;
    if (this.n > 1.10) trip = '出力 110%';
    else if (this.period > 0 && this.period < 10 && this.n > 1e-6) trip = '周期 < 10 s';
    else if (this.tHot > 575) trip = '炉出口 Na 575 ℃';
    else if (this.n > 0.05 && this.flowFrac < 0.6 * Math.max(this.n, 0.4)) trip = '出力/流量 比 高';
    else if (this.pumpOn.filter(Boolean).length < 2 && this.n > 0.5) trip = 'ГЦН-1 2 台停止';
    else if (this.naLevel - this.naLevelProg < -300) trip = '炉容器 Na 液位 低低';
    else if (this.h2Sg.some(function (x) { return x > 1.5; })) { trip = 'SG 水漏えい (水素 高高)'; for (var i = 0; i < 3; i++) if (this.h2Sg[i] > 1.5) this.sgIsolate(i); }
    // 主給水の全喪失: 2 次 Na から熱を取れなくなる。運転中に全台が止まって 10 秒続いたら АЗ (設定は推定)
    this.fwLossT = this.brk && this.n > 0.3 && !this.fwOn.some(Boolean) ? (this.fwLossT || 0) + h : 0;
    if (!trip && this.fwLossT > 10) trip = '主給水ポンプ 全台停止';
    if (trip && !this.byp.atrip) this.scram(trip);
  };

  Simulator.prototype.step = function (dtReal, timeScale) {
    var dt = dtReal * (timeScale == null ? 1 : timeScale);
    var m = Math.max(1, Math.ceil(dt / 0.1)), h = dt / m;
    for (var i = 0; i < m; i++) { this._sub(h); this.t += h; }
    return this.getState();
  };

  Simulator.prototype.holdRelease = function () { HP.release(this); };
  Simulator.prototype.getState = function () {
    var self = this;
    return {
      t: this.t, powerFrac: this.n, thermalMW: this.thermalMW || 0, elecMW: this.elec, decayFrac: this.decayFrac || 0,
      period: Math.abs(this.ipM || 0) > 1e-4 ? 1 / this.ipM : 1e9, rhoPcm: { rod: this.rho.rod / PCM, doppler: this.rho.doppler / PCM, na: this.rho.na / PCM, axial: this.rho.axial / PCM, radial: this.rho.radial / PCM, total: this.rho.total / PCM },
      ks: this.ks, rs: this.rs, az: this.az, paz: this.paz, rsAuto: this.rsAuto, azActive: this.azActive,
      flowFrac: this.flowFrac || 0, pumpRpm: this.pumpRpm.slice(), pumpOn: this.pumpOn.slice(), pump2Rpm: this.pump2Rpm.slice(), pump2On: this.pump2On.slice(),
      tIn: this.tCold, tOut: this.tHot, tCoreOut: this.tCoreNaOut || this.tHot, tFuel: this.tFuel,
      secHot: this.secHot.slice(), secCold: this.secCold.slice(), qLoop: (this.qLoop || [0, 0, 0]).slice(), qSgLoop: (this.qSgLoop || [0, 0, 0]).slice(),
      naLevelMm: this.naLevel, coverGasMPa: this.coverGas,
      steamP: this.steamP, steamT: this.steamT, steamFlow: this.steamFlow, feedFlow: this.feedFlow, feedT: this.feedT(), feedOn: this.feedOn, fwOn: this.fwOn.slice(), feedValve: this.feedValve,
      sgWater: this.sgWater.slice(), h2Sg: this.h2Sg.slice(), sgIsolated: this.sgIsolated.slice(),
      tv: this.tv, rpm: this.rpm, speedTarget: this.speedTarget, accel: this.accel, brk: this.brk, tgTripped: this.tgTripped, vacuum: this.vacuum, bypass: this.bypass,
      ahx: this.ahx.slice(), ahxDamper: this.ahxDamper.slice(),
      naLeaked2: this.naLeaked2.slice(), loop2Drain: this.loop2Drain_.slice(), loop2Fill: (this.loop2Fill_ || [false, false, false]).slice(),
      pv: this.pvSnap ? this.pvSnap() : {},
      alarms: Object.assign({}, this.alarms), events: this.events.slice(-30)
    };
  };

  // 配管操作の盤の弁 (4号機 BN-800: Na 凍結域 <150℃ 動作阻止・主蒸気暖管/差圧阻止・ПЭН 締切/キャビ保護・AHX 受動崩壊熱除去)
  if (PPV) {
    var bnMsDp = function () {
      var w = this._pw && this._pw.ms;
      if (w) return w.dp;
      return this.pvPos('msv') < 0.05 ? Math.max(0, this.steamP - 0.1) : 0;
    };
    var bnSpec = {
      arSupV: { open: 6, close: 6, def: 0, cold: 0, pwr: 'IA', fail: 0, label: 'Ar カバーガス補給弁' },
      arVntV: { open: 6, close: 6, def: 0, cold: 0, pwr: 'IA', fail: 0, label: 'Ar カバーガス放出弁' },
      ahxV1: { open: 25, close: 25, def: 1, cold: 1, pwr: 'DC', label: 'AHX-1 隔離弁' },
      ahxV2: { open: 25, close: 25, def: 1, cold: 1, pwr: 'DC', label: 'AHX-2 隔離弁' },
      msv: { open: 60, close: 60, cold: 0, pwr: 'AC', label: '主蒸気元弁', dp: bnMsDp, lock: function (open) {
        if (open && !this.byp.msdp && this.steamP > 1.0 && bnMsDp.call(this) > 0.5) {
          return '主蒸気元弁: 前後差圧過大 (' + bnMsDp.call(this).toFixed(2) + ' MPa > 0.50 MPa) — 暖管バイパス弁で均圧要';
        }
        return null;
      } },
      msByp: { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: '主蒸気 暖管バイパス弁', dp: bnMsDp },
      msDrn: { open: 10, close: 10, def: 0, cold: 0, pwr: 'AC', label: '主蒸気管 ドレン弁' },
      fwVent: { open: 10, close: 10, def: 0, cold: 0, pwr: 'AC', label: '給水母管 ベント弁' },
      mfv: { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: 'ПЭН ミニマムフロー弁' },
      vb: { open: 8, close: 8, def: 0, cold: 1, pwr: 'IA', fail: 1, label: '復水器 真空破壊弁' }
    };
    for (var bl = 1; bl <= 3; bl++) (function (k) {
      bnSpec['na2Iso' + k] = { open: 45, close: 30, cold: 0, pwr: 'AC', label: '2次 Na ループ' + k + ' 隔離弁', lock: function () {
        var t = Math.min(this.secCold[k - 1], this.secHot[k - 1]);
        if (t < 150) return '2次 Na ループ' + k + ' 隔離弁: Na 凍結域 (' + t.toFixed(0) + '℃ < 150℃) のため操作阻止';
        return null;
      } };
      bnSpec['naDrn' + k] = { open: 20, close: 20, def: 0, cold: 0, pwr: 'DC', label: '2次 Na ループ' + k + ' ドレン弁', lock: function (open) {
        var t = Math.min(this.secCold[k - 1], this.secHot[k - 1]);
        if (t < 150) return '2次 Na ドレン弁: Na 凍結域 (' + t.toFixed(0) + '℃ < 150℃) のため操作阻止';
        if (open && !this.byp.drain && (this.pump2On[k - 1] || this.pump2Rpm[k - 1] > 0.1 * DEF.pump2RpmRated)) return '2次 Na ドレン弁: ГЦН-2-' + k + ' 運転中のため開阻止';
        return null;
      } };
      bnSpec['sgSt' + k] = { open: 35, close: 15, cold: 0, pwr: 'AC', label: 'SG-' + k + ' 蒸気隔離弁' };
      bnSpec['sgFw' + k] = { open: 30, close: 15, cold: 0, pwr: 'AC', label: 'SG-' + k + ' 給水隔離弁' };
      bnSpec['fwpS' + k] = { open: 25, close: 25, cold: 0, pwr: 'AC', label: 'ПЭН-' + k + ' 吸込弁' };
      bnSpec['fwpD' + k] = { open: 20, close: 20, cold: 0, pwr: 'AC', label: 'ПЭН-' + k + ' 吐出弁' };
      bnSpec['cwD' + k] = { open: 35, close: 35, cold: 0, pwr: 'AC', label: '循環水 CW-' + k + ' 吐出弁' };
      bnSpec['cpD' + k] = { open: 20, close: 20, cold: 0, pwr: 'AC', label: '復水ポンプ CP-' + k + ' 吐出弁' };
    })(bl);
    PPV.install(Simulator.prototype, bnSpec, {
      maint: true,
      acLost: function () { return !!(this.acLost || (this._fhas && this._fhas('sbo'))); },
      dcLost: function () { return !!this.dcLost; },
      iaLost: function () { return !!this.iaLost; }
    });
  }

  // 故障の仕組み (js/plants/faults.js。トラブル対応の故障注入。読み込まれていない画面では何もしない)
  if (global.PPSFaults) global.PPSFaults.install(Simulator.prototype, {
    channels: { tout: ['tOut'], level: ['naLevelMm'], pressure: ['steamP'] },
    types: ['sensor', 'pump.trip', 'pump.degrade', 'feed.capacity', 'valve.feedStuck', 'sg.leak', 'na.leak', 'ia.leak', 'ia.comp', 'valve.actuator', 'valve.leak', 'check.stuck', 'valve.sticky', 'valve.stuck'],
    onInject: function (e) { if (e.type === 'na.leak') { var L = e.target || 0; this.naLeak2[L] = e.value || 0.05; this.naLeakT[L] = 0; } if (e.type === 'pump.trip') { if (e.target === 'feed') this.feedPumps(this.feedOn - 1); else this.pumpStop(e.target || 0); } if (e.type === 'sg.leak') this.sgLeak[e.target || 0] = e.value || 0; },
    onClear: function (e) { if (e.type === 'sg.leak') this.sgLeak[e.target || 0] = 0; if (e.type === 'na.leak') this.naLeak2[e.target || 0] = 0; }
  });

  function createSimulator(icId) {
    var ic = INITIAL_CONDITIONS[icId || 'rated'];
    if (!ic) throw new Error('unknown ic: ' + icId);
    return new Simulator(ic);
  }

  // 数でない設定値 (NaN・無限大) は受け付けない。1 度でも入ると計算の全部が NaN になり、戻せない
  Object.keys(Simulator.prototype).forEach(function (k) {
    var f = Simulator.prototype[k]; if (!/^set|Speed$|^feedPumps$/.test(k) || typeof f !== 'function') return;
    Simulator.prototype[k] = function () { for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'number' && !isFinite(arguments[i])) return false; return f.apply(this, arguments); };
  });

  var api = { createSimulator: createSimulator, PLANT_DEFINITION: DEF, BYP_DEF: BYP_DEF, INITIAL_CONDITIONS: INITIAL_CONDITIONS, Simulator: Simulator,
    BETA_GROUPS: BETA_GROUPS, BETA_TOTAL: BETA_TOTAL, LAMBDA_PROMPT: LAMBDA_PROMPT, naCp: naCp, naRho: naRho, tsat: tsat };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PowerPlantSimBN800 = api;
})(typeof window !== 'undefined' ? window : globalThis);
