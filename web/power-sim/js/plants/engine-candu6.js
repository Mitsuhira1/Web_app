/*
 * power-plant-sim / CANDU 6 engine (5号機)
 * 加圧重水炉 CANDU 6 (2064 MWt / 728 MWe グロス) の計算エンジン。
 * 純 JavaScript・依存なし。ブラウザ (window.PowerPlantSimCANDU6) と Node (module.exports) の両対応。
 * API は 4号機 (engine-bn800.js) と同じ: createSimulator(ic) / command* / step(dt, timeScale) / getState()。
 *
 * 実機の数値 (出典: CANTEACH 20054402 "CANDU 6 Technical Summary" / 20054403 "Reactivity control"):
 *  - タービンへの熱 2064 MWt, 発電端 728 MWe, 燃料チャネル 380 本 × 12 バンドル (37 本燃料, 天然ウラン)
 *  - 1 次系 (重水): 出口ヘッダ 9.9 MPa(g) / 310 ℃, 流量 8.6 Mg/s, ポンプ 4 台, SG 4 基, 2 ループ (各 190 チャネル, 8 の字)
 *  - 主蒸気 4.7 MPa(g) / 268 ℃
 *  - 反応度装置: 液体ゾーン制御 (LZC) 6 本 14 区画, 調整棒 21 本, 機械式制御吸収棒 (MCA) 4 本,
 *    SDS1 停止棒 28 本 (電磁クラッチ開放で落下), SDS2 ガドリニウム硝酸 注入ノズル 6 本
 *  反応度価値・入口温度・保護の設定値は公開資料で確かめていないので推定値 (コメントに「推定」と書く)。
 *
 * モデル水準: 一点炉動特性 (6 群, U-235 熱中性子) + Xe/I + 集中定数の熱水力。教育・検討用で、実機の運転訓練には使えない。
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
  // 遅発中性子 6 群 (U-235 熱核分裂, Keepin)。重水の光中性子は小さいので省く (推定)。β ≈ 0.0058 (燃焼した天然 U 燃料の Pu 寄与で少し下げる)
  var BETA_GROUPS = [
    { beta: 0.000185, lambda: 0.0124 }, { beta: 0.001216, lambda: 0.0305 }, { beta: 0.001100, lambda: 0.111 },
    { beta: 0.002230, lambda: 0.301 }, { beta: 0.000758, lambda: 1.14 }, { beta: 0.000311, lambda: 3.01 }
  ];
  var BETA_TOTAL = 0; for (var bi = 0; bi < 6; bi++) BETA_TOTAL += BETA_GROUPS[bi].beta;
  var LAMBDA_PROMPT = 0.9e-3;   // 即発中性子世代時間 [s] (重水減速は長い)
  var MK = 1e-3;                // 反応度の単位 mk (= 100 pcm)

  // 反応度係数 (推定。CANDU は燃料温度係数が小さく負、冷却材ボイドは正)
  var A_FUEL = -0.006 * MK;     // [/℃ 燃料平均温度]
  var A_COOL = 0.005 * MK;      // 冷却材温度 [/℃]
  var VOID_FULL = 12 * MK;      // 全チャネル冷却材ボイド (正)
  var A_MOD = 0.07 * MK;        // 減速材温度 [/℃]
  // Xe-135 / I-135
  var L_I = 2.87e-5, L_XE = 2.09e-5;      // 崩壊定数 [/s]
  var Y_I = 0.0639, Y_XE = 0.00237;
  var SIG_PHI = 6.5e-5;                   // σa(Xe)×定格熱中性子束 [/s] (CANDU の束 ≈ 1e14 → 定格で Xe 燃焼が崩壊の約 3 倍, 推定)
  var XE_EQ_MK = 28;                      // 定格平衡 Xe の反応度 [mk] (推定)
  // 崩壊熱: 2号機と同じ値 (ANS 5.1 の減り方に合わせた 5 群。停止 1 時間後 約 1.3 %、1 日後 約 0.5 %。2026-12-23)
  var DECAY_GROUPS = [
    { frac: 0.03049, lambda: 0.1274 }, { frac: 0.01896, lambda: 0.002995 }, { frac: 0.01205, lambda: 0.0001938 },
    { frac: 0.00427, lambda: 0.00001549 }, { frac: 0.00423, lambda: 0.000000806 }
  ], DECAY_SUM = 0.070;

  // ---------------------------------------------------------- 水・蒸気 (Wagner 式で飽和)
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

  // ---------------------------------------------------------- 定格
  var DEF = {
    id: 'candu6', name: 'CANDU 6', thermalMW: 2064, electricMW: 728, channels: 380, bundles: 12,
    htP: 10.0, htTout: 310, htTin: 266, htFlow: 8600,            // MPa(abs), ℃, kg/s。入口 266 ℃ は推定
    steamP: 4.8, steamT: 268, steamFlowRated: 1040, feedT: 187,  // MPa(abs)。蒸気流量・給水温度は推定
    pumpRpmRated: 1790,                                          // 1 次ポンプ (推定)
    modT: 69, modMass: 260e3,                                    // 減速材出口 ℃ (推定), 重水量 kg (推定)
    devices: { lzc: 14, adj: 21, mca: 4, sds1: 28, sds2: 6 },
    worthLZC: 7, worthADJ: 15, worthMCA: 10, worthSDS1: 80, worthSDS2: 300   // mk (推定)
  };

  var INITIAL_CONDITIONS = {
    rated: { id: 'rated', label: 'IC-01 定格運転 (Xe 平衡)', powerFrac: 1.0, tg: true },
    hotStandby: { id: 'hotStandby', label: 'IC-02 高温待機 (零出力, Xe なし)', powerFrac: 1e-7, tg: false },
    cold: { id: 'cold', label: 'IC-03 停止 (GSS, 1 次系 60 ℃)', powerFrac: 0, tg: false }
  };

  function solveKineticsBE(y, rho, h, source) {
    var N = 7, A = [], b = [], i, j;
    for (i = 0; i < N; i++) { A.push(new Array(N).fill(0)); b.push(y[i]); }
    if (source) b[0] += h * source;
    A[0][0] = 1 - h * (rho - BETA_TOTAL) / LAMBDA_PROMPT;
    for (j = 1; j < N; j++) A[0][j] = -h * BETA_GROUPS[j - 1].lambda;
    for (i = 1; i < N; i++) { A[i][0] = -h * BETA_GROUPS[i - 1].beta / LAMBDA_PROMPT; A[i][i] = 1 + h * BETA_GROUPS[i - 1].lambda; }
    // 下三角以外は 0 行のみ: 0 行を消去で解く
    var a00 = A[0][0], rhs0 = b[0];
    for (i = 1; i < N; i++) { var f = A[0][i] / A[i][i]; a00 -= f * A[i][0]; rhs0 -= f * b[i]; }
    var out = new Array(N); out[0] = rhs0 / a00;
    for (i = 1; i < N; i++) out[i] = (b[i] - A[i][0] * out[0]) / A[i][i];
    return out;
  }

  function Simulator(ic) {
    var d = DEF, n0 = ic.powerFrac, hot = ic.id !== 'cold';
    this.def = d; this.ic = ic; this.t = 0; this.events = []; this.alarms = {}; this.byp = {}; BYP_DEF.forEach(function (d) { this.byp[d[0]] = false; }, this); this.syncOn = false; this.bypDp = 0; this.excPu = 0; this.su = { ref: 0, ct: 1, cps: 0, g: 0, mu: 0, x: [], y: [] };
    HP.init(this, [0.6, 0.8], ic.id === 'rated');   // 保持する出力は推定
    this.n = n0; this.period = 1e9;
    this.C = BETA_GROUPS.map(function (g) { return g.beta / (g.lambda * LAMBDA_PROMPT) * n0; });
    this.decay = DECAY_GROUPS.map(function (g) { return g.frac * n0; });
    this.source = 1e-11;                                     // 光中性子・自発核分裂 (重水の (γ,n) で停止中も束が残る)
    // Xe/I (定格を 1 として規格化)
    var xeEq = (Y_I + Y_XE) / (L_XE + SIG_PHI);
    this.xeNorm = xeEq;
    this.I = ic.id === 'rated' ? Y_I / L_I : 0; this.Xe = ic.id === 'rated' ? xeEq : 0;
    // 反応度装置: lzc 0〜1 (水位), adj/mca/sds1 0 = 全引抜 1 = 全挿入, sds2 = 毒物濃度 (0〜1)
    this.lzc = 0.4; this.lzcZone = new Array(14).fill(0.4);
    this.adjBank = [1, 1, 1, 1, 1, 1, 1];                    // 7 バンク (3 本ずつ)。通常は全挿入
    this.adjTarget = this.adjBank.slice();
    this.mca = [0, 0, 0, 0]; this.mcaTarget = [0, 0, 0, 0];
    this.sds1 = hot ? 0 : 1; this.sds1Tripped = !hot; this.sds1Armed = hot;
    this.sds2 = 0; this.sds2Tripped = false; this.sds2Armed = hot;
    this.ch1 = [!hot, !hot, !hot]; this.ch2 = [false, false, false]; this.chTest1 = -1; this.chTest2 = -1;   // チャネルの作動と、試験中のチャネル (-1 = なし)
    this.rodSel = 1; this.rodPos = 0; this.rodDrop = false;  // 部分落下の試験をする停止棒 (1〜28)
    this.gss = ic.id === 'cold';                             // 保証停止状態 (減速材にガドリニウム・ホウ素)
    this.modPoison = this.gss ? 1 : 0;
    // RRS (原子炉出力調整系)
    this._lzcI = 0; this._bpcI = 0; this.rrsAuto = true; this.powerSet = n0 > 0.001 ? n0 : 1e-6; this.powerTarget = this.powerSet; this.rampRate = 0.005;   // /s の上限 (推定: 0.5%/s)
    this.mode = ic.tg ? 'normal' : 'alternate';              // normal = 原子炉がタービンに追従 (BPC が出力目標を動かす), alternate = タービンが原子炉に追従 (未並列は代替モード)
    this.setback = null; this.stepback = false;
    // 1 次系
    this.pumpOn = hot ? [true, true, true, true] : [false, false, false, false];
    this.pumpRpm = this.pumpOn.map(function (o) { return o ? d.pumpRpmRated : 0; });
    this.sdcOn = !hot;                                       // 停止時冷却系
    this.tIn = ic.id === 'rated' ? d.htTin : (hot ? 260 : 60);
    this.tOut = ic.id === 'rated' ? d.htTout : this.tIn;
    this.tCool = (this.tIn + this.tOut) / 2; this.void = 0;   // 出口で乾き度 ≈ 3〜4 % (推定)
    this.tFuel = this.tCool + 450 * n0; this.tFuel0 = (d.htTin + d.htTout) / 2 + 450; this.tCool0 = (d.htTin + d.htTout) / 2;
    this.htP = hot ? d.htP : 0.5;                            // MPa(abs)
    this.pzrLevel = ic.id === 'rated' ? 0.62 : (hot ? 0.3 : 0.3);   // 加圧器水位 (割合)。プログラム水位は出力で変わる
    this.pzrHeater = 0; this.pzrBleed = 0; this.htPAuto = true;
    this.feedBleed = 0;                                      // 抽出・充てん (D2O 給水・ブリード)
    this.tMod = hot ? d.modT : 40; this.modPumps = 2; this.modHxOn = true;
    // SG・給水
    this.sgLevel = [0, 0, 0, 0];                             // 制御水位からの差 [m]
    this.feedPumps = hot ? 2 : 0; this.feedAuto = true; this.feedValve = [1, 1, 1, 1].map(function () { return ic.id === 'rated' ? 0.945 : 0.02; });
    this.steamP = ic.id === 'rated' ? d.steamP : (hot ? tsatPress(this.tIn - 5) : 0.1);
    this.steamFlow = ic.id === 'rated' ? d.steamFlowRated : 0; this.feedFlow = this.steamFlow;
    this.csdv = 0; this.csdvAuto = true;                     // 復水器への蒸気放出弁 (CSDV)
    this.mssvOpen = false; this.mssv = 0;                    // 急速冷却で手動で開ける主蒸気安全弁 MSSV
    this.asdv = 0;                                           // 大気放出弁 (ASDV)
    // タービン
    this.tgTripped = !ic.tg; this.gv = ic.tg ? 0.9873 : 0; this.gvTarget = this.gv;
    this.rpm = ic.tg ? 1800 : 0; this.brk = !!ic.tg; this.loadSet = ic.tg ? 728 : 0; this.loadRef = this.loadSet; this.loadRate = 2; this.elec = ic.tg ? 728 : 0;   // 4 極 60 Hz (1800 rpm) は推定
    this.vacuum = ic.id === 'rated' ? 96.3 : (hot ? 99.2 : 0); this.cwOn = hot;
    // 復水器・補機の盤 (candu6-tabs.js) から毎回入る値。盤を読み込まない所では、下の普通の状態で計算する
    this.cwN = 2; this.condAir = 0; this.oilOk = true; this.ehcOk = true; this.avrOk = true; this.daLevel = null; this.daT = hot ? 149 : 40;
    this.feedT = ic.id === 'rated' ? d.feedT : this.daT; this.condP = 5; this.condFlow = this.steamFlow;
    this.poisonOn = false; this.purifyOn = false; this.sds1Cause = null; this.sds2Cause = null; this.sbHold = {}; this.fwIso = [false, false, false, false];
    this.speedTarget = ic.tg ? 1800 : 0; this.rpmRef = this.rpm; this.accel = 3;   // 速度目標と昇速率 [rpm/s]
    // 故障
    this.loca = 0; this.sgTubeLeak = [0, 0, 0, 0];
    this.htpBroken = [false, false, false, false]; this.fwpBroken = [false, false, false];
    this.rho = {}; this.rhoBias = 0;
    if (this._pvInit) this._pvInit();
    this._balance();
  }
  function tsatPress(T) { return psat(T + 273.15); }

  Simulator.prototype._devRho = function () {
    var d = DEF, adj = 0; for (var i = 0; i < 7; i++) adj += smoothstep(this.adjBank[i]) / 7;
    var mca = 0; for (i = 0; i < 4; i++) mca += smoothstep(this.mca[i]) / 4;
    return -(this.lzc * d.worthLZC + adj * d.worthADJ + mca * d.worthMCA + (smoothstep(this.sds1) * 27 + smoothstep(Math.max(this.sds1, this.rodPos))) / 28 * d.worthSDS1 + this.sds2 * d.worthSDS2 + this.modPoison * 60) * MK;
  };
  Simulator.prototype._xeRho = function () { return -XE_EQ_MK * MK * this.Xe / this.xeNorm; };
  Simulator.prototype._fbRho = function () {
    return A_FUEL * (this.tFuel - this.tFuel0) + A_COOL * (this.tCool - this.tCool0) + VOID_FULL * this.void * 0 + VOID_FULL * Math.max(0, this.void - 0.03) / 0.97 + A_MOD * (this.tMod - DEF.modT);
  };
  Simulator.prototype._balance = function () {
    // 燃料交換で保つ余剰反応度は炉心の性質なので、どの初期条件でも定格平衡 (LZC 40%・調整棒 全挿入・Xe 平衡・係数の基準温度) で決める
    var d = DEF;
    this.rhoBias = (0.4 * d.worthLZC + d.worthADJ + XE_EQ_MK) * MK;
    if (this.ic.id === 'hotStandby') {                        // Xe がない分は減速材のホウ素で打ち消す (Xe なし定格で LZC 40%)。ゾーン水位 84% で未臨界。85% を超えると始めから「ゾーン水位 高」が点く
      this.lzc = 0.84; this.lzcZone.fill(0.84); this.modPoison = XE_EQ_MK / 60;
    }
  };
  // 出力の上限: 熱出力で 100% (崩壊熱がまだ溜まっていない起動直後は、中性子出力を少し上げて熱出力を合わせる。炉出力の熱較正)
  Simulator.prototype._nMax = function () { var dec = this.decayFrac == null ? DECAY_SUM : this.decayFrac; return clamp((1 - dec) / (1 - DECAY_SUM), 1.0, 1.03); };
  Simulator.prototype._event = function (code, msg) { this.events.push({ t: this.t, code: code, msg: msg }); if (this.events.length > 200) this.events.shift(); };

  /* インターロック(65-01): 使用/除外。除外すると保護が止めなくなり、結果は物理どおりに出る(1号機と同じ考え方。2026-12-30) */
  var BYP_DEF = [
    ['sds1', '自動 SDS1', '出力・圧力・流量 異常'],
    ['sds2', '自動 SDS2', '出力・圧力・水位 異常'],
    ['sb', '出力 自動低下', 'セットバック 他'],
    ['htp', '1次ポンプ 起動阻止', '1次圧 低'],
    ['sdc', '停止時冷却 投入阻止', '1次圧・温度 高'],
    ['msdp', 'MSIV 開 阻止', '前後差圧 大'],
    ['fp', '給水ポンプ 保護', '脱気器水位 低'],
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
  Simulator.prototype.bypSetMove = function (d) { this.bypDp = Math.round(clamp(this.bypDp + d, -1.5, 0.4) * 100) / 100; };
  // 回転数が合わないまま遮断器を入れた時: 大きな電流と回転力の衝撃で発電機の保護が働き、遮断器が開いてタービンも止まる
  Simulator.prototype._badSync = function () { this._event('BRK', '遮断器 投入'); this._event('BRK', '非同期投入: 発電機保護 動作、遮断器 開放'); this.brk = false; this.tgTrip('発電機 保護'); };

  // ---------------------------------------------------------- 操作
  Simulator.prototype.setPowerSet = function (f) {
    if (this.sds1Tripped || this.sds2Tripped) { this._event('RRS_BLOCK', '停止系作動中'); return; }
    this.powerSet = clamp(f, 1e-7, this._nMax()); this.mode = this.brk ? this.mode : 'alternate';
  };
  Simulator.prototype.setRampRate = function (r) { this.rampRate = clamp(r, 0.0001, 0.01); };
  Simulator.prototype.setMode = function (m) { if (m === 'normal' && !this.brk) { this._event('MODE_BLOCK', '通常モードは並列後'); return; }
    var hold = Object.keys(this.sbHold).filter(function (k) { return this.sbHold[k]; }, this)[0];
    if (m === 'normal' && hold) { this._event('MODE_BLOCK', '通常モードにできない: セットバックの原因が残っている (' + hold + ')'); return; }
    if (m === 'normal' && this.mode !== 'normal') { this.loadSet = this.loadRef = clamp(this.elec, 0, 728); this._bpcI = 0; }   // 今の出力から始める
    this.mode = m; this._event('MODE', m === 'normal' ? '通常モード (原子炉がタービンに追従)' : '代替モード (タービンが原子炉に追従)'); };
  Simulator.prototype.setRrsAuto = function (on) { this.rrsAuto = !!on; };
  Simulator.prototype.setLzc = function (v) { if (this.rrsAuto) return; this.lzcManual = clamp(v, 0, 1); };
  Simulator.prototype.adjust = function (bank, inOut) { if (this.rrsAuto) return; this.adjTarget[bank] = inOut ? 1 : 0; };
  Simulator.prototype.mcaMove = function (inOut) { if (this.rrsAuto && !inOut) return; this._mcaAt = [this.mca.slice(), inOut ? 1 : -1]; for (var i = 0; i < 4; i++) this.mcaTarget[i] = inOut ? 1 : 0; };
  // 手を離した時: 今の位置で止める。短く押しただけでも 1 % は動く(調整棒・MCA)
  function holdAt(tgt, pos, at) { for (var i = 0; i < pos.length; i++) { var d = at ? at[1] : 0, x = at ? at[0][i] : 0; tgt[i] = !d ? pos[i] : d > 0 ? Math.min(1, Math.max(pos[i], x + 0.01)) : Math.max(0, Math.min(pos[i], x - 0.01)); } }
  Simulator.prototype.adjAll = function (inOut) { if (this.rrsAuto) return; this._adjAt = [this.adjBank.slice(), inOut ? 1 : -1]; for (var b = 0; b < this.adjBank.length; b++) this.adjust(b, inOut); };
  Simulator.prototype.adjStop = function () { if (this.rrsAuto) return; holdAt(this.adjTarget, this.adjBank, this._adjAt); this._adjAt = null; };
  Simulator.prototype.mcaStop = function () { if (this.stepback) return; holdAt(this.mcaTarget, this.mca, this._mcaAt); this._mcaAt = null; };
  Simulator.prototype.tripSDS1 = function (why) {
    if (this.sds1Tripped) return; this.sds1Tripped = true; this.sds1Armed = false; this.sds1Cause = why || null; this.chTest1 = -1; if (why === '手動') this.ch1 = [true, true, true];
    this._event('SDS1', 'SDS1 作動: 停止棒 28 本 落下' + (why ? ' (' + why + ')' : '')); this._afterTrip();
  };
  Simulator.prototype.tripSDS2 = function (why) {
    if (this.sds2Tripped) return; this.sds2Tripped = true; this.sds2Armed = false; this.sds2Cause = why || null; this.chTest2 = -1; if (why === '手動') this.ch2 = [true, true, true];
    this._event('SDS2', 'SDS2 作動: 減速材へ毒物注入' + (why ? ' (' + why + ')' : '')); this._afterTrip();
  };
  Simulator.prototype._afterTrip = function () { this.powerSet = 1e-7; this.setback = null; this.sbHold = {}; if (!this.tgTripped) this.tgTrip('原子炉停止'); };
  Simulator.prototype.resetSDS1 = function () {
    if (!this.sds1Tripped) return;
    if (this.sds1 < 0.99) { this._event('RESET_BLOCK', '停止棒が下限に着いていない'); return; }
    var ok = this.n < 0.001 && !this.alarms.HT_P_LO && !this.alarms.LOGRATE;
    if (!ok) { this._event('RESET_BLOCK', 'SDS1 の作動条件が残っている'); return; }
    this.sds1Tripped = false; this.sds1Armed = true; this.sds1Cause = null; this._event('SDS1_RESET', 'SDS1 復帰 (停止棒 引抜)');
  };
  Simulator.prototype.resetSDS2 = function () {
    if (!this.sds2Tripped) return;
    if (this.n > 0.001) { this._event('RESET_BLOCK', '出力が下がっていない'); return; }
    this.sds2Tripped = false; this.sds2Armed = true; this.sds2Cause = null; this._event('SDS2_RESET', 'SDS2 復帰 (毒物は減速材浄化で抜く)');
  };
  Simulator.prototype.purify = function (on) { this.purifyOn = !!on; if (on) { this.poisonOn = false; this._gssIn = false; } };
  // 減速材への毒物 (ガドリニウム) の添加。Xe が減って増える反応度を打ち消す・保証停止にする時に使う
  Simulator.prototype.addPoison = function (on) { if (!on) { this.poisonOn = false; this._gssIn = false; return; } if (this.poisonOn) return; this.poisonOn = true; this.purifyOn = false; this._gssTo = null; };
  Simulator.prototype.gssApply = function () {
    if (this.gss || this._gssIn) return;
    if (this.n > 0.001) { this._event('GSS_BLOCK', '保証停止にできない: 出力が下がっていない'); return; }
    this.addPoison(true); this._gssIn = true; this._event('GSS', '保証停止 投入: 減速材へ毒物を添加する');
  };
  Simulator.prototype.gssRemove = function () { if (!this.gss) return; this.gss = false; this.poisonOn = false; this._gssIn = false; this.purifyOn = true; this._gssTo = XE_EQ_MK / 60; this._event('GSS', '保証停止 解除: 減速材の毒物を起動用の濃度まで浄化で抜く'); };
  Simulator.prototype.pumpStart = function (i) {
    if (this.pumpOn[i]) return;
    if (this.htpBroken && this.htpBroken[i]) { this._event('PUMP_BLOCK', 'HTP-' + (i + 1) + ' 破損のため起動不可'); return; }
    if (!this.byp.htp && this.htP < 2) { this._event('PUMP_BLOCK', 'HTP-' + (i + 1) + ' 起動阻止 (1 次圧 低: NPSH)'); return; }
    this.pumpOn[i] = true; this._event('PUMP_ON', 'HTP-' + (i + 1) + ' 起動');
  };
  Simulator.prototype.pumpStop = function (i) {
    if (!this.pumpOn[i]) return; this.pumpOn[i] = false; this._event('PUMP_OFF', 'HTP-' + (i + 1) + ' 停止');
    if (this.n > 0.6 && !this.sds1Tripped) this.doStepback('1 次ポンプ停止', 0.6);
  };
  Simulator.prototype.setSdc = function (on) {
    if (on && this.htP > 2.5 && !this.byp.sdc) { this._event('SDC_BLOCK', '1 次圧 2.5 MPa 以上では停止時冷却系を入れられない (推定)'); return; }
    this.sdcOn = !!on;
  };
  Simulator.prototype.setHtPAuto = function (on) { this.htPAuto = !!on; };
  Simulator.prototype.pzrHeaters = function (v) { this.htPAuto = false; this.pzrHeater = clamp(v, 0, 1); };
  Simulator.prototype.pzrBleedSet = function (v) { this.htPAuto = false; this.pzrBleed = clamp(v, 0, 1); };
  // 主給水ポンプ 3 台。fwOn = 台ごとの指令、feedPumps = 運転台数 (読み書きすると、足す時は番号の小さい方から・減らす時は大きい方から)
  Object.defineProperty(Simulator.prototype, 'feedPumps', { configurable: true, get: function () { return this.fwOn ? this.fwOn.filter(Boolean).length : 0; }, set: function (k) {
    if (!this.fwOn) this.fwOn = [false, false, false]; var i, B = this.fwpBroken || [];
    for (i = 0; i < 3 && this.feedPumps < k; i++) if (!this.fwOn[i] && !B[i]) this.fwOn[i] = true;
    for (i = 2; i >= 0 && this.feedPumps > k; i--) this.fwOn[i] = false;
  } });
  Simulator.prototype.feedPump = function (i, on) {
    if (!(i >= 0 && i < 3) || on && this.fwpBroken && this.fwpBroken[i]) return;
    if (on && !this.byp.fp && this.daLevel != null && this.daLevel < 0.4) { this._event('FEED_BLOCK', '給水ポンプ 起動阻止 (脱気器 水位 低)'); return; }
    this.fwOn[i] = !!on;
  };
  Simulator.prototype.setFeedPumps = function (k) {
    var avail = 3 - (this.fwpBroken ? this.fwpBroken.filter(Boolean).length : 0);
    k = clamp(k | 0, 0, avail);
    if (k > this.feedPumps && !this.byp.fp && this.daLevel != null && this.daLevel < 0.4) { this._event('FEED_BLOCK', '給水ポンプ 起動阻止 (脱気器 水位 低)'); return; }
    this.feedPumps = k;
  };
  Simulator.prototype.setFeedAuto = function (on) { this.feedAuto = !!on; };
  Simulator.prototype.setFeedValve = function (i, v) { this.feedAuto = false; this.feedValve[i] = clamp(v, 0, 1); };
  Simulator.prototype._bySet = function () { return DEF.steamP + (this.brk ? 0.25 : 0.1) + this.bypDp; };   // CSDV の圧力設定。bypDp = 運転員が動かした分
  Simulator.prototype.setCsdvAuto = function (on) { this.csdvAuto = !!on; };
  Simulator.prototype.setCsdv = function (v) { this.csdvAuto = false; this.csdv = clamp(v, 0, 1); };
  Simulator.prototype.setAsdv = function (v) { this.asdv = clamp(v, 0, 1); };
  // 急速冷却 (crash cooldown): 主蒸気安全弁 MSSV を手で開ける。弁は蓄圧した空気で動くので、全交流電源喪失でも開く
  Simulator.prototype.setMssv = function (on) { if (this.mssvOpen === !!on) return; this.mssvOpen = !!on; this._event('MSSV', '主蒸気安全弁 MSSV ' + (on ? '手動 開 (急速冷却)' : '手動 閉')); };
  Simulator.prototype.setCW = function (on) { this.cwOn = !!on; };
  // 循環水の吐出弁の開き: 運転中のポンプの弁だけで見る。止まっているポンプの弁が閉じていても、通水は減らない (cwRun は復水器の盤が書く)
  Simulator.prototype._cwOpen = function () { var o = 0, r = 0; for (var k = 0; k < 3; k++) if (!this.cwRun || this.cwRun[k]) { r++; o += this.pvF('cwD' + (k + 1)); } return r ? o / r : 0; };
  Simulator.prototype.tgTrip = function (why) {
    if (this.tgTripped) return; this.tgTripped = true; this.gvTarget = 0; this.brk = false;
    this._event('TG_TRIP', 'タービントリップ' + (why ? ' (' + why + ')' : ''));
    if (this.csdvAuto) this.csdvQ = 0.7;   // 急開 (約 1.5 秒)
    this.mode = 'alternate';
    if (!this.sds1Tripped && !this.sds2Tripped && this.n > 0.6) this.doSetback(0.6, 'タービントリップ', 0.01);   // CSDV で受けられる出力まで下げる (推定)
  };
  Simulator.prototype.tgReset = function () { if (!this.tgTripped) return;
    if (!this.byp.tgreset && (!this.oilOk || !this.ehcOk)) { this._event('TG_RESET_BLOCK', this.oilOk ? 'EHC 制御油圧 低' : '軸受油圧 低'); return; }
    if (!this.byp.tgreset && this.vacuum < 80) { this._event('TG_RESET_BLOCK', '真空 80 kPa 未満'); return; } this.tgTripped = false; this.gvTarget = 0; this.speedTarget = 0; this.rpmRef = this.rpm; this._event('TG_RESET', 'タービン復帰'); };
  Simulator.prototype.setSpeedTarget = function (rpm) { if (this.tgTripped || this.brk) return; this.speedTarget = clamp(rpm, 0, 1800); };
  Simulator.prototype.setAccel = function (r) { this.accel = clamp(r, 0.5, 10); };
  Simulator.prototype.setGV = function (v) { if (this.tgTripped) return; this.gvTarget = clamp(v, 0, 1); };
  Simulator.prototype.breaker = function (on) {
    if (on) { if (this.brk) return; if (!this.syncOn && !this.byp.sync) { this._event('BRK_BLOCK', '同期検定器が切'); return; } if (!this.tgTripped && this.byp.sync && Math.abs(this.rpm - 1800) > 9) { this._badSync(); return; } if (this.tgTripped || Math.abs(this.rpm - 1800) > 9) { this._event('BRK_BLOCK', '同期条件 外れ (1800 ±9 rpm)'); return; } if (!this.avrOk) { this._event('BRK_BLOCK', '励磁 AVR が入っていない'); return; } this.brk = true; this.gvTarget = Math.max(this.gvTarget, 0.05); this.loadSet = Math.max(this.elec, 36); this.loadRef = this.loadSet; this._event('BRK', '遮断器 投入 (初負荷 5%)'); }
    else { this.brk = false; this._event('BRK', '遮断器 開放'); this.mode = 'alternate'; }
  };
  Simulator.prototype.setLoad = function (mw) { this.loadSet = clamp(mw, 0, 728); };
  Simulator.prototype.setLoadRate = function (r) { this.loadRate = clamp(r, 0.2, 10); };   // MW/s
  // セットバック (目標まで一定速度で下げる) とステップバック (MCA を落として一気に下げる)
  Simulator.prototype.doSetback = function (to, why, rate) {
    if (this.byp.sb || (this.setback && this.setback.to <= to)) return;
    this.setback = { to: to, rate: rate || 0.005, why: why }; this.mode = 'alternate'; this._event('SETBACK', 'セットバック: ' + Math.round(to * 100) + '% へ (' + why + ')');
  };
  Simulator.prototype.doStepback = function (why, to) {
    if (this.byp.sb || this.stepback) return;
    if (this.mca.every(function (x) { return x > 0.99; })) { this.powerSet = Math.min(this.powerSet, to == null ? 0.6 : to); return; }   // MCA はもう全部入っている
    this.stepback = { to: to == null ? 0.6 : to }; for (var i = 0; i < 4; i++) this.mcaTarget[i] = 1; this.powerSet = Math.min(this.powerSet, this.stepback.to); this.powerTarget = Math.min(this.powerTarget, this.stepback.to);
    this.mode = 'alternate';
    this._event('STEPBACK', 'ステップバック: MCA 落下 (' + why + ')');
  };

  // ---------------------------------------------------------- 計算
  Simulator.prototype._sub = function (h) {
    var d = DEF, i;
    if (this._pvStep) this._pvStep(h);
    // --- RRS: 出力目標と液体ゾーン・調整棒
    if (this.setback) { if (this.powerSet > this.setback.to) this.powerSet = Math.max(this.setback.to, Math.min(this.powerSet, this.n) - this.setback.rate * h);   // 運転員がもっと低い目標にした時は、その値のまま
      if (this.n <= this.setback.to + 0.005) { this._event('SETBACK_END', 'セットバック 終了'); this.setback = null; } }
    if (this.mode === 'normal' && this.brk && !this.setback) {          // 通常モード: BPC が主蒸気圧を保つよう出力目標を動かす
      var pe = d.steamP - this.steamP; this._bpcI = clamp((this._bpcI || 0) + pe * 0.004 * h, -0.2, 0.2);
      this.powerSet = clamp((this.steamFlow - (this._svFlow || 0)) / d.steamFlowRated + pe * 0.3 + this._bpcI, 0.02, this._nMax());   // 蒸気流量の先行 + 主蒸気圧の PI
    }
    HP.step(this, h, this.tOut, 'loadRef');
    // 出力目標の動き: 低出力では一定周期 (約 60 s) の指数で、上では rampRate [/s] で上げる (推定)
    if (this.powerSet > this.powerTarget) this.powerTarget = Math.min(this.powerSet, this.powerTarget + Math.min(this.powerTarget * h / 60, this.rampRate * h));
    else this.powerTarget = Math.max(this.powerSet, this.powerTarget - Math.max(this.powerTarget * h / 60, 0.02 * h));
    if (!(this.mode === 'normal' && this.brk)) this.powerTarget = Math.min(this.powerTarget, HP.limit(this));   // 通常モードでは負荷の方を止める
    if (this.n < 0.05) this.powerTarget = Math.min(this.powerTarget, Math.max(this.n * 1.3, 1e-9));   // 未臨界で出力が付いてこない間は、目標を先に進めない (臨界になった時に急に上がらないように。推定)
    var lzcWant = this.lzc;
    if (this.rrsAuto && !this.sds1Tripped && !this.sds2Tripped) {
      // 誤差 = log 比 (低出力でも効く) と線形差の和
      // 誤差 = 出力の対数比 (低出力でも効く) + 出力変化率 (周期の逆数) で減衰をつける PI 制御 (推定の利得)
      var nn = Math.max(this.n, 1e-9), inv = this.period > 0 && this.period < 1e8 ? 1 / this.period : (this.period < 0 && this.period > -1e8 ? 1 / this.period : 0);
      var err = clamp(Math.log(nn / Math.max(this.powerTarget, 1e-9)), -1, 1);
      var eI = clamp(err, -0.3, 0.3); if ((this.lzc <= 0.001 && eI < 0) || (this.lzc >= 0.999 && eI > 0)) eI = 0;   // 水位が端に着いたら積分しない
      this._lzcI = clamp((this._lzcI || 0) + eI * 0.04 * h, -0.45, 0.6);   // 誤差は ±0.3 で頭打ち (ワインドアップ防止)
      lzcWant = clamp(0.4 + err * 1.5 + clamp(inv, -0.2, 0.2) * 12 + this._lzcI, 0, 1);
      // 調整棒: LZC が高すぎ (> 70%) なら挿入、低すぎ (< 20%) なら 1 バンクずつ引抜 (Xe のオーバーライド)
      if (this.lzc < 0.15 && err < 0.01 && this.n > 0.05 && this.mca.every(function (x) { return x < 0.01; }) && !this._adjBusy) { for (i = 0; i < 7; i++) if (this.adjTarget[i] > 0.5) { this.adjTarget[i] = 0; this._event('ADJ_OUT', '調整棒 バンク ' + (i + 1) + ' 引抜 (LZC 低)'); this._adjBusy = 240; break; } }
      else if (this.lzc > 0.75 && this._lzcI > 0.3 && !this._adjBusy) { for (i = 6; i >= 0; i--) if (this.adjTarget[i] < 0.5) { this.adjTarget[i] = 1; this._event('ADJ_IN', '調整棒 バンク ' + (i + 1) + ' 挿入 (LZC 高)'); this._adjBusy = 240; break; } }
      if (this._adjBusy) this._adjBusy = Math.max(0, this._adjBusy - h);
      if (!this.stepback) for (i = 0; i < 4; i++) this.mcaTarget[i] = this.lzc > 0.9 ? 1 : (this.lzc < 0.3 && err < 0 ? 0 : this.mca[i]);   // RRS は MCA をゆっくり引き抜く
    } else if (this.lzcManual != null) lzcWant = this.lzcManual;
    if (this.sds1Tripped || this.sds2Tripped) lzcWant = 1;
    this.lzc += clamp(lzcWant - this.lzc, -0.01 * h, 0.01 * h);   // 水位の変化 1%/s (推定: 全範囲 ≈ 100 s)
    for (i = 0; i < 14; i++) this.lzcZone[i] = clamp(this.lzc + 0.04 * Math.sin(i * 1.7 + this.t / 900) * (this.n > 0.05 ? 1 : 0), 0, 1);
    var ss0 = 0, ss1 = 0;
    for (i = 0; i < 7; i++) { ss0 += smoothstep(this.adjBank[i]); this.adjBank[i] += clamp(this.adjTarget[i] - this.adjBank[i], -h / 90, h / 90); ss1 += smoothstep(this.adjBank[i]); }   // 1 バンク 約 90 s (推定)
    if (this.rrsAuto && ss1 !== ss0) this._lzcI = clamp((this._lzcI || 0) - (ss1 - ss0) / 7 * this.def.worthADJ / this.def.worthLZC, -0.45, 0.6);   // 調整棒の反応度変化を同じだけ LZC で打ち消す (先行補償)
    for (i = 0; i < 4; i++) this.mca[i] += clamp(this.mcaTarget[i] - this.mca[i], -h / 400, this.stepback ? h / 2 : h / 120);   // 引抜 約 400 s, 挿入 120 s, 落下 約 2 s (推定)   // 落下 約 2 s
    if (this.stepback && (this.n <= this.stepback.to || this.mca.every(function (x) { return x > 0.99; }))) {   // 目標出力に届いたら MCA を止める (部分落下)
      for (i = 0; i < 4; i++) this.mcaTarget[i] = this.mca[i]; this._event('STEPBACK_END', 'ステップバック 終了 (MCA ' + Math.round(this.mca[0] * 100) + '%)'); this.stepback = false; this._lzcI = 0.2; }
    // 停止系
    if (this.sds1Tripped) this.sds1 = Math.min(1, this.sds1 + h / 1.5); else if (this.sds1Armed) this.sds1 = Math.max(0, this.sds1 - h / 120);
    if (this.sds1Tripped) { this.rodDrop = false; this.rodPos = 0; }
    else if (this.rodDrop) { this.rodPos = Math.min(0.1, this.rodPos + h / 1.5); if (this.rodPos >= 0.1) this.rodDrop = false; }
    else if (this.rodPos > 0) { this.rodPos = Math.max(0, this.rodPos - h / 120); if (!this.rodPos) this._event('ROD_TEST', '停止棒 ' + this.rodSel + ' 番 引抜 完了'); }
    var sds2F = this.pvF ? this.pvF('sds2Iso') : 1;
    var modPurF = this.pvF ? this.pvF('modPur') : 1;
    if (this.sds2Tripped) this.sds2 = Math.min(1, this.sds2 + h / 1.0 * sds2F); else if (this.purifyOn) this.sds2 = Math.max(0, this.sds2 - h / 3600 * modPurF);
    if (this.purifyOn && !this.gss) {                         // 減速材浄化 (イオン交換)。全量で約 2 時間 (推定)
      this.modPoison = Math.max(0, this.modPoison - h / 7200 * modPurF);
      if (this._gssTo != null && this.modPoison <= this._gssTo) { this.modPoison = this._gssTo; this._gssTo = null; this.purifyOn = false; this._event('GSS_END', '保証停止 解除 終了: 減速材の毒物を起動用の濃度まで下げた (浄化 停止)'); }
    }
    if (this.poisonOn) {                                      // 毒物の添加 約 0.75 mk/分 (推定)
      this.modPoison = Math.min(1, this.modPoison + 0.75 / 60 / 60 * h);
      if (this.modPoison >= 1) { this.poisonOn = false; if (this._gssIn) { this._gssIn = false; this.gss = true; this._event('GSS_ON', '保証停止 成立 (減速材の毒物 100 %)'); } }
    }
    // --- 反応度
    var rDev = this._devRho(), rXe = this._xeRho(), rFb = this._fbRho();
    // --- 燃焼と運転中燃料交換: 定格で約 0.4 mk/全出力日 失われ、燃料交換機が 1 日 2 チャネル (8 本ずつ) を入れ替えて取り戻す
    // (CANDU 6 の代表値。1 チャネルで約 0.2 mk、作業 約 1 時間。燃料交換機は出力 30% 以上・停止系 未作動のときだけ動かす)
    if (this.burnMk == null) { this.burnMk = 0; this.fmT = 0; this.fmLeft = 0; this.fmN = 0; }
    this.burnMk += 0.4 / 86400 * this.n * h;
    if (this.fmLeft > 0) { var fq = Math.min(this.fmLeft, h); this.burnMk -= 0.2 / 3600 * fq; this.fmLeft -= fq; if (this.fmLeft <= 0) this._event('FM_END', '燃料交換機: チャネル ' + this._fmCh + ' 燃料交換 終了 (新燃料 8 本)'); }
    else if (this.n > 0.3 && !this.sds1Tripped && !this.sds2Tripped) {
      this.fmT += h;
      if (this.fmT >= 43200) {
        this.fmT = 0; this.fmLeft = 3600;
        var rows = 'ABCDEFGHJKLMNOPQRSTUVW', k = (this.fmN++ * 151) % 380;
        this._fmCh = rows[Math.floor(k / 22) % 22] + ('0' + (1 + k % 22)).slice(-2);
        this._event('FM_START', '燃料交換機: チャネル ' + this._fmCh + ' 燃料交換 開始');
      }
    }
    var rBurn = -this.burnMk * MK;
    var rho = rDev + rXe + rFb + this.rhoBias + rBurn;
    this.rho = { device: rDev, xe: rXe, fuel: A_FUEL * (this.tFuel - this.tFuel0), cool: A_COOL * (this.tCool - this.tCool0), void: VOID_FULL * Math.max(0, this.void - 0.03) / 0.97, mod: A_MOD * (this.tMod - DEF.modT), burn: rBurn, total: rho };
    // --- 動特性
    var y = [this.n].concat(this.C), m = Math.max(1, Math.ceil(h / 0.05)), hh = h / m;
    for (var k = 0; k < m; k++) y = solveKineticsBE(y, rho, hh, this.source / LAMBDA_PROMPT * 1e-3);
    var nOld = this.n; this.n = Math.max(0, y[0]); this.C = y.slice(1);
    if (this.n > 1e-10 && nOld > 1e-10) { var dl = Math.log(this.n / nOld) / h; this.period = Math.abs(dl) > 1e-6 ? 1 / dl : 1e9; } else this.period = 1e9;
    var _ip = Math.abs(this.period) < 1e8 ? 1 / this.period : 0; this.ipM = (this.ipM || 0) + (_ip - (this.ipM || 0)) * (1 - Math.exp(-h / 2));   // 周期計・対数率計は時定数 2 秒のろ波を通して見せる(1 コマごとの差をそのまま出すと 0.38 ↔ 0.00 と往復する)。保護は this.period を見る
    this.logRate = this.period > 0 && this.period < 1e8 ? 100 / this.period : 0;   // %/s
    // Xe/I
    this.I += (Y_I * this.n - L_I * this.I) * h;
    this.Xe += (Y_XE * this.n + L_I * this.I - L_XE * this.Xe - SIG_PHI * this.n * this.Xe) * h;
    var dec = 0; for (i = 0; i < 5; i++) { var g = DECAY_GROUPS[i]; this.decay[i] += (g.frac * this.n - this.decay[i]) * g.lambda * h; dec += this.decay[i]; }
    this.decayFrac = dec;
    var Ptot = d.thermalMW / 0.95 * (this.n * (1 - DECAY_SUM) + dec);   // 炉全体 (≈ 5% は減速材へ)
    var Pfuel = Ptot * 0.95, Pmod = Ptot * 0.05;
    // --- 1 次系 (HTP 1..4 吸込・吐出弁連動・キャビ/締切保護)
    if (!this.htpBroken) this.htpBroken = [false, false, false, false];
    var flow = 0;
    for (i = 0; i < 4; i++) {
      this.pumpRpm[i] += ((this.pumpOn[i] && !this.htpBroken[i] ? d.pumpRpmRated : 0) - this.pumpRpm[i]) * Math.min(1, h / (this.pumpOn[i] ? 10 : 40));
      var hvF = this.pvF ? this.pvF('htpS' + (i + 1)) * this.pvF('htpD' + (i + 1)) : 1;
      flow += this.pumpRpm[i] / d.pumpRpmRated / 4 * hvF;
      if (PPV && PPV.stepPumpGuard) {
        (function (self, idx) {
          PPV.stepPumpGuard(self, 'htp' + (idx + 1), h, {
            run: !!self.pumpOn[idx] && !self.htpBroken[idx],
            suct: self.pvPos ? self.pvPos('htpS' + (idx + 1)) : 1,
            disch: self.pvPos ? self.pvPos('htpD' + (idx + 1)) : 1,
            minFlow: 0, cavSec: 18, deadSec: 90, name: '1次重水ポンプ HTP-' + (idx + 1),
            onBreak: function () { self.htpBroken[idx] = true; self.pumpStop(idx); }
          });
        })(this, i);
      }
    }
    flow *= 1 - (this._fsum ? this._fsum('pump.degrade') : 0);   // 故障: HTP の性能低下
    var sdcF = this.pvF ? this.pvF('sdcIn') * this.pvF('sdcOut') : 1;
    // SDC 低圧系 過圧保護: 1次圧 2.8 MPa 超で隔離弁が開いていれば強制閉止＋警報
    var sdcOpenNow = this.pvPos ? (this.pvPos('sdcIn') > 0.05 || this.pvPos('sdcOut') > 0.05) : false;
    this._sdcOver = !!(sdcOpenNow && this.htP > 2.8);
    if (this._sdcOver) {
      if (this.pv.sdcIn && this.pv.sdcIn.t !== 0) { this.pv.sdcIn.t = 0; this._event('SDC_PROTECT', 'SDC 過圧保護: 1次圧 2.8 MPa 超過により SDC 隔離弁自動閉'); }
      if (this.pv.sdcOut && this.pv.sdcOut.t !== 0) this.pv.sdcOut.t = 0;
    }
    var nat = 0.04 * Math.sqrt(clamp((this.tOut - this.tIn) / 44, 0, 4)) * (this.sgCoolable ? 1 : 1);   // 熱サイフォン (推定)
    this.flowFrac = Math.max(flow, 0.03 * RF(this, 'sdcOn') * sdcF, nat);
    var mdot = this.flowFrac * d.htFlow, cp = 5.4;           // 重水 10 MPa 290 ℃ 付近 kJ/kgK (推定)
    var G = d.thermalMW / 450;                               // 燃料→冷却材 [MW/K]
    var qFC = G * (this.tFuel - this.tCool);
    this.thermalMW = qFC;                                    // 盤の熱出力 = 燃料から冷却材へ移る熱。中性子の出力より燃料の熱容量の分 (数秒) 遅れる
    this.tFuel += (Pfuel - qFC) / 7.5 * h;                   // 燃料 UO2 約 85 t × 0.3 kJ/kgK → 時定数 ≈ 6 s
    var Ccool = 60e3 * cp / 1e3;                              // チャネル内の重水 ~60 t 相当 (推定)
    var tsatHT = tsat(this.htP);
    this.tCool += (qFC - mdot * cp * (this.tCool - this.tIn) * 2 / 1e3) / Ccool * h;
    var tOutCalc = 2 * this.tCool - this.tIn;
    // 出口の沸騰: 飽和を超えた分は乾き度になる
    if (tOutCalc > tsatHT) { this.void += ((tOutCalc - tsatHT) * cp / 1400 * 1.5 - this.void) * Math.min(1, h / 3); this.tOut = tsatHT; }
    else { this.void += (0 - this.void) * Math.min(1, h / 3); this.tOut = tOutCalc; }
    this.void = clamp(this.void, 0, 1);
    // SG: 1 次側 (出口ヘッダ) → 2 次側 (飽和)
    var tsatS = tsat(Math.max(this.steamP, 0.11));
    var UA = d.thermalMW / ((d.htTout + d.htTin) / 2 - (tsat(d.steamP) + 0)) * Math.pow(Math.max(this.flowFrac, 0.02), 0.4);   // MW/K
    var sgInv = 0, qSG = 0; this.qSg = [0, 0, 0, 0];
    for (i = 0; i < 4; i++) {
      var wet = clamp(1 + this.sgLevel[i] / 1.5, 0, 1.1);     // 水位が下がると伝熱面が乾く
      var q = UA / 4 * wet * ((this.tOut + this.tIn) / 2 + (this.void > 0.01 ? 0 : 0) - tsatS);
      q = Math.max(q, (this.tOut - tsatS) * 0.02);
      if (q < 0 && this.steamP <= 0.101) q = 0;               // 2 次側は蒸気が無くなると 1 次側と同じ温度になる (熱のやり取り無し)
      this.qSg[i] = q; qSG += q; sgInv += wet;
    }
    // 停止時冷却: 熱交換器 0.45 MW/℃ (冷却水 30 ℃)、最大 40 MW。SDC 入口/出口隔離弁が両方開で熱交換する
    var qSdc = RF(this, 'sdcOn') * Math.min(40, 0.45 * Math.max(0, this.tIn - 30)) * clamp((this.tIn - 60) / 4, 0, 1) * sdcF; this.qSdc = qSdc;
    var Chot = 120e3 * cp / 1e3;                              // 出口ヘッダ・SG 1 次側 (推定)
    this.tIn += ((mdot * cp * ((this.tOut - qSG * 1e3 / Math.max(mdot * cp, 50)) - this.tIn)) / 1e3 + -qSdc - (this.flowFrac < 0.05 ? qSG - 0 : 0) * 0) / Chot * h;
    this.tIn = Math.max(this.tIn, 20);
    // 加圧器と 1 次圧 (加圧器隔離弁 pzIso・抽出隔離弁 bldIso)
    var pzF = this.pvF ? this.pvF('pzIso') : 1;
    var bldF = this.pvF ? this.pvF('bldIso') : 1;
    var levelProg = 0.3 + 0.32 * clamp((this.tCool - 260) / 28, 0, 1);   // 0〜100% 出力で 30→62% (推定)
    var swell = (this.tCool - (this._tCoolPrev == null ? this.tCool : this._tCoolPrev)) * 0.012 + (this.void - (this._voidPrev == null ? this.void : this._voidPrev)) * 3;
    this._tCoolPrev = this.tCool; this._voidPrev = this.void;
    this.leakKgS = (this.loca + (this._fv ? this._fv('pht.leak') || 0 : 0)) * Math.sqrt(Math.max(this.htP - 0.1, 0) / 9.9);   // 1 次系の漏えい [kg/s] (定格の圧力での値から、圧力の平方根で変わる)
    var chg = clamp((levelProg - this.pzrLevel) * 0.002 * 30e3, -20 * bldF, 20);   // 充てん (最大 20 kg/s)・抽出 [kg/s]
    this.pzrLevel = clamp(this.pzrLevel + swell * pzF + (chg - this.leakKgS) / 30e3 * h, 0, 1);   // 抽出・充てんがプログラム水位へ戻す
    if (this.htPAuto) {
      var pe = this.htP - d.htP;
      this.pzrHeater = clamp(-pe * 6, 0, 1); this.pzrBleed = clamp(pe * 4, 0, 1);
    }
    if (this.pzrLevel < 0.1) this.pzrHeater = 0;             // 水位が下がるとヒータを切る (空焚き防止)
    var hot = this.tCool > 200;
    var dP = (this.pzrHeater * 0.03 * pzF - this.pzrBleed * 0.05 * bldF + swell / Math.max(h, 1e-3) * 0.6 - this.leakKgS * 0.0004) * h;
    if (!hot) {
      // 低温時: 自動なら充てん・抽出で昇温に合わせて加圧する (200 ℃ で 9.5 MPa 以上になるように。推定)
      var pCold = this.htPAuto ? Math.min(d.htP, 2.2 + Math.max(0, this.tCool - 60) * 0.06) : 0.5 + this.tCool * 0.005;
      var dpc = pCold - this.htP; this.htP += clamp(dpc, -0.02 * h, 0.02 * h);
      this.htP = clamp(this.htP, 0.1, 12.5);
    }
    else this.htP = clamp(this.htP + dP + (this.void > 0.05 ? (tsat(this.htP) < tOutCalc ? 0.001 * h : 0) : 0), 0.1, 12.5);
    if (this.htP > 11.0) { this._lrv = true; this.htP -= 1.5 * h; } else this._lrv = false;   // 液体逃し弁 (推定 11 MPa)
    // 減速材 (別系統で冷却)
    var modOut = this._fv ? this._fv('mod.cooling') || 0 : 0;   // 故障: 減速材の冷却喪失 (1 = 全部)
    var qModHx = this.modHxOn && this.modPumps >= 1 ? Math.min(Math.max(0, Pmod + (this.tMod - DEF.modT) * 4), 125 * (1 - clamp(modOut, 0, 1)) * Math.max(0, this.tMod - 30) / 39) : 0;   // 温度調節弁で 69 ℃ に保つ。冷却器の能力は 69 ℃ で 125 MW (定格の熱 109 MW に対して。推定)
    this.tMod += (Pmod - qModHx) / (DEF.modMass * 4.2 / 1e3) * h;
    // --- 給水・蒸気 (FWP 1..3 吸込・吐出弁・ミニマムフロー・SG 給水隔離弁・MSIV 1..4 暖管)
    if (this.daLevel != null && this.daLevel < 0.3 && this.feedPumps > 0) { this.feedPumps = 0; this._event('FEED_TRIP', '給水ポンプ 全台トリップ (脱気器 水位 低)'); }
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
            name: '給水ポンプ FWP-' + (idx + 1),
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
    var feedCapBase = fwpEffN <= 0 ? 0 : (fwpEffN <= 1 ? 0.55 * fwpEffN : (fwpEffN <= 2 ? 0.55 + 0.50 * (fwpEffN - 1) : 1.05 + 0.35 * (fwpEffN - 2)));
    var feedCap = feedCapBase * (this._fhas && this._fhas('feed.capacity') ? this._fv('feed.capacity') : 1);
    // 給水温度: 脱気器の温度に、抽気の給水加熱器の分が負荷に応じて加わる (推定)
    if (this.daP != null) this.daT += ((this.daP > 0.105 ? tsat(this.daP) : 40) - this.daT) * Math.min(1, h / 300);   // 脱気器の温度 (圧力の飽和温度。蒸気が無ければ冷たい)
    this.feedT += (this.daT + (d.feedT - this.daT) * Math.sqrt(clamp(this.elec / 728, 0, 1)) - this.feedT) * Math.min(1, h / 120);
    var lvlProg = 0; this.sgLevelSet = lvlProg;
    var steamGen = 0; var hfg = 1680;                         // 4.8 MPa の蒸発潜熱 kJ/kg
    for (i = 0; i < 4; i++) {
      if (this.feedAuto && !(this._fhas && this._fhas('valve.feedStuck'))) {                                    // 3 要素制御: 蒸気流量 + 水位
        var want = (this.steamFlow / 4 / (d.steamFlowRated / 4)) + (lvlProg - this.sgLevel[i]) * 0.5;
        this.feedValve[i] = clamp(this.feedValve[i] + clamp(want / Math.max(feedCap, 0.01) - this.feedValve[i], -0.1 * h, 0.1 * h), 0, 1);
      }
      if (this.sgLevel[i] > 1.2 && !this.fwIso[i]) {
        this.fwIso[i] = true; if (!this.feedAuto) { this.feedValve[i] = 0; if (this.__ma && this.__ma['c8fv' + i]) this.__ma['c8fv' + i].cmd = 0; }   // 手動の時は弁を閉じきる (開け直すのは運転員)
        this._event('SG_HI', 'SG-' + (i + 1) + ' 水位 高高 (+1.2 m): 給水 遮断'); this.tgTrip('SG 水位 高高'); }
      else if (this.sgLevel[i] < 0.2) this.fwIso[i] = false;
      var fivF = this.pvF ? this.pvF('fiv' + (i + 1)) : 1;
      if (!this.fwIsoF) this.fwIsoF = [1, 1, 1, 1];
      this.fwIsoF[i] = go(this.fwIsoF[i], this.fwIso[i] ? 0 : 1, 6, 6, h);   // 給水遮断弁 約 6 秒
      var ff = this.fwIsoF[i] * feedCap * this.feedValve[i] * d.steamFlowRated / 4 * fivF;
      var gen = this.qSg[i] * 1e3 / (hfg + (tsatS - this.feedT) * 4.6);
      // 蒸気の量は、SG の水と管の熱容量の分だけ遅れて変わる (時定数 15 秒。出力 50 % 未満では蒸気の量に比例して短い: 推定)。前は炉の出力と一緒に数秒で落ちていた (2026-12-28)
      if (!this.qGen) this.qGen = [null, null, null, null];
      gen = this.qGen[i] = this.qGen[i] == null || gen <= 0 ? gen : this.qGen[i] + (gen - this.qGen[i]) * Math.min(1, h / (15 * clamp(this.qGen[i] * 8 / d.steamFlowRated, 0.05, 1)));
      steamGen += gen; this._ff = (this._ff || [0, 0, 0, 0]); this._ff[i] = ff;
      this.sgLevel[i] = clamp(this.sgLevel[i] + (ff - Math.max(0, gen)) / 9000 * h, -3, 2);   // SG 内の水 ~9 t/m (推定)
    }
    this.feedFlow = this._ff.reduce(function (a, b) { return a + b; }, 0);
    var msivF = this.pvF ? (this.pvF('msiv1') + this.pvF('msiv2') + this.pvF('msiv3') + this.pvF('msiv4')) / 4 : 1;
    var gvFlow = this.gv * d.steamFlowRated * Math.max(this.steamP, 0) / d.steamP * msivF;
    if (this.csdvAuto) { var over = this.steamP - this._bySet(); this.csdv = clamp(this.csdv + over * 0.5 * h, 0, 1); }
    if (this.csdvQ > 0) { this.csdv = Math.min(1, Math.max(this.csdv, Math.min(this.csdvQ, this.csdv + 0.5 * h))); if (this.csdv >= this.csdvQ || !this.csdvAuto) this.csdvQ = 0; }
    var csdvFlow = this.csdv * 0.7 * d.steamFlowRated * Math.max(this.steamP, 0) / d.steamP * clamp((this.vacuum - 68) / 4, 0, 1) * msivF;   // CSDV 70% (推定)
    var asdvFlow = Math.min(1, this.asdv + (this.steamP > 5.1 ? clamp((this.steamP - 5.1) * 2, 0, 1) : 0)) * 0.1 * d.steamFlowRated * this.steamP / d.steamP * Math.sqrt(clamp((this.steamP - 0.1013) / 0.1, 0, 1));   // 流量は主蒸気圧に比例し、大気圧で 0
    var svFlow = this.steamP > 5.3 ? (this.steamP - 5.3) * 2000 : 0; this.mssv += clamp((this.mssvOpen ? 1 : 0) - this.mssv, -h / 5, h / 5);
    svFlow += this.mssv * 0.3 * d.steamFlowRated * this.steamP / d.steamP * Math.sqrt(clamp((this.steamP - 0.1013) / 0.1, 0, 1));   // 手動で開ける分は定格の 30 % (推定)
    this._sv = svFlow > 0; this._svFlow = svFlow + csdvFlow + asdvFlow;
    this.drnFlow = PPV && PPV.drnFrac ? PPV.drnFrac(this, 'msDrn', d.steamP) * d.steamFlowRated : 0;   // 開いたドレン弁から抜ける蒸気 (戻らない)
    this.steamFlow = gvFlow + csdvFlow + asdvFlow + svFlow + this.drnFlow; this.condFlow = gvFlow + csdvFlow; this.csdvFlow = csdvFlow; this.asdvFlow = asdvFlow;
    this.steamP = Math.max(0.1, this.steamP + (steamGen - this.steamFlow) / 1500 * h);   // 蒸気系 + SG 水の蓄熱 (推定。SG の水 約 160 t の減圧沸騰なら数千 kg/MPa。前は 400 で、弁が閉じると 0.1 秒で 0.2 MPa 動いた)
    this.steamT = tsat(this.steamP);
    if (PPV && PPV.stepWarm) {
      var msMain = this.pvPos ? (this.pvPos('msiv1') + this.pvPos('msiv2') + this.pvPos('msiv3') + this.pvPos('msiv4')) / 4 : 1;
      this._c6Warm = PPV.stepWarm(this, 'ms', h, {
        pUp: this.steamP, tSteam: this.steamT,
        byp: this.pvPos ? this.pvPos('msByp') : 0, drn: this.pvPos ? this.pvPos('msDrn') : 0,
        main: msMain, name: '主蒸気管'
      });
    }
    // --- タービン発電機 (代替モードは GV が主蒸気圧を保つ)
    this.gv += clamp(this.gvTarget - this.gv, -(this.tgTripped || (!this.brk && this.rpm > 1815) ? 3 : 0.3) * h, 0.02 * h);   // トリップ・負荷遮断では主蒸気止め弁・加減弁が約 0.3 秒で閉まる
    var Pmech = gvFlow * 0.7125 * clamp(1 - 0.008 * (this.condP - 5.03), 0.5, 1.004);                                 // 定格の熱で 1,023 kg/s → 728 MW (飽和蒸気タービン, 推定)
    if (this.brk) {
      this.rpm = 1800; this.elec = Math.max(0, Pmech);
      if (!this.tgTripped) {
        if (this.mode === 'alternate') this.loadSet = this.loadRef = this.elec;                           // 代替モードの間、負荷設定は今の出力に追従する
        if (this.mode === 'alternate') this.gvTarget = clamp(this.gvTarget + (this.steamP - d.steamP) * 0.2 * h, 0, 1);
        else {
          this.loadRef += HP.up(this, clamp(this.loadSet - this.loadRef, -this.loadRate * h, this.loadRate * h), h, 728, 0.002);   // 負荷変化率の制限
          var pg = this.steamP - (d.steamP - 0.35);                                                       // 主蒸気圧が 0.35 MPa 以上下がると負荷を戻す (アンロード, 推定)
          this.gvTarget = clamp(this.gvTarget + (pg < 0 ? pg * 0.05 : (this.loadRef - this.elec) / 728 * 0.02) * h, 0, 1);
          if (pg < 0) this.loadRef = Math.min(this.loadRef, this.elec);
        }
      }
    } else {
      // 並列前: ガバナが速度目標 (昇速率 rpm/s) に追従して GV を動かす。損失は回転数の 2 乗 (定格 1800 rpm で 22 MW, 推定)
      this.elec = 0;
      var loss = 22 * Math.pow(this.rpm / 1800, 2) + (this.rpm > 1 ? 1 : 0);
      this.rpm = clamp(this.rpm + (Pmech - loss) * 0.25 * h, 0, 2200);
      if (!this.tgTripped) {
        this.rpmRef += clamp(this.speedTarget - this.rpmRef, -this.accel * h, this.accel * h);
        var se = this.rpmRef - this.rpm;
        this.gvTarget = clamp(this.gvTarget + se * 0.00004 * h + (se - (this._se || 0)) * 0.0008, 0, 0.15); this._se = se;
      }
    }
    if (this.rpm > 1980 && !this.tgTripped) this.tgTrip('過速度');
    if (!this.tgTripped && !this.oilOk && this.rpm > 50 && !this.byp.lube) this.tgTrip('軸受油圧 低');
    if (!this.tgTripped && !this.ehcOk) this.tgTrip('EHC 制御油圧 低');
    // 復水器: 循環水の台数・吐出弁開度と真空破壊弁
    var cwF = this.pvF ? this._cwOpen() : 1;
    var vbOpen = this.pvPos ? this.pvPos('vb') > 0.1 : false;
    var cw = this.cwOn && !vbOpen && cwF > 0.05 ? this.cwN : 0, vT = 0;
    if (cw > 0) {
      var wf = (cw < 1 ? Math.max(0.05, 0.55 * cw) : cw < 2 ? 0.55 + 0.45 * (cw - 1) : 1 + 0.3 * (cw - 2)) * clamp(cwF, 0.2, 1), rise = 10 * this.condFlow / d.steamFlowRated / wf, ntu = 1.1 * Math.pow(wf, -0.4);
      vT = Math.max(0, 101.3 - Math.min(101.3, psat(18 + rise / (1 - Math.exp(-ntu)) + 273.15) * 1e3 + this.condAir));
    }
    this.vacuum += (vT - this.vacuum) * Math.min(1, h / (vbOpen ? 120 : (cw > 0 && this.condAir > 0.5 ? 10 : 60))); this.condP = 101.3 - this.vacuum;
    if (this.vacuum < 60 && !this.tgTripped && !this.byp.vactrip) this.tgTrip('真空 低');
    this._protect(h);
  };

  // チャネルごとの検出器のずれ (推定 ±0.3 %)。まん中のチャネルはずれ無しなので、ふだん (2 out of 3) の作動の値は設定値のまま
  var CH_OFF = [-0.003, 0, 0.003];
  Simulator.prototype._chan1 = function (f) {
    if (this.n * f > 1.22) return '中性子 過出力 (ROP)';
    if (this.logRate * f > 10 && this.n > 1e-5) return '対数率 高 (10%/s)';
    if (this.htP * f > 10.7) return '1 次圧 高';
    if (this.htP / f < 8.6 && this.tCool > 200) return '1 次圧 低';
    if (this.flowFrac / f < 0.7 && this.n > 0.1) return '1 次流量 低';
    if (this.sgLevel.some(function (x) { return x * f < -1.2; }) && this.n > 0.05) return 'SG 水位 低';
    if (this.pzrLevel / f < 0.08 && this.tCool > 200) return '加圧器 水位 低';
    if (this.tMod * f > 87) return '減速材 温度 高';
    return null;
  };
  Simulator.prototype._chan2 = function (f) {
    if (this.n * f > 1.25) return '中性子 過出力';
    if (this.logRate * f > 15 && this.n > 1e-5) return '対数率 高 (15%/s)';
    if (this.htP * f > 11.0) return '1 次圧 高';
    if (this.htP / f < 7.0 && this.tCool > 200) return '1 次圧 低';
    if (this.sgLevel.some(function (x) { return x * f < -1.6; }) && this.n > 0.05) return 'SG 水位 低低';
    return null;
  };
  // 運転中の定期試験。チャネル: 1 つを作動の状態にし、もう一度押すと戻る。2 つ目を押すと 2 out of 3 がそろい、停止系が働く
  Simulator.prototype.testChannel = function (sys, k) {
    if (this['sds' + sys + 'Tripped']) { this._event('TEST_BLOCK', '停止系作動中'); return; }
    var key = 'chTest' + sys, nm = 'SDS' + sys + ' チャネル ' + (sys === 1 ? 'DEF' : 'GHJ')[k];
    if (this[key] === k) { this[key] = -1; this._event('CH_TEST', nm + ' 試験 終了'); return; }
    this._event('CH_TEST', nm + ' 試験 開始');
    if (this[key] >= 0) { this['ch' + sys][k] = true; this[sys === 1 ? 'tripSDS1' : 'tripSDS2']('チャネル 試験'); return; }
    this[key] = k;
  };
  // 停止棒の部分落下: 選んだ 1 本のクラッチを切って約 10 % 落とし、つなぎ直して引き戻す (落とす長さは推定)
  Simulator.prototype.selectRod = function (d) { if (this.rodDrop || this.rodPos > 0) return; this.rodSel = (this.rodSel - 1 + d + 28) % 28 + 1; };
  Simulator.prototype.testRod = function () {
    if (this.rodDrop || this.rodPos > 0) return;
    if (this.sds1Tripped || this.sds1 > 0) { this._event('TEST_BLOCK', '停止棒が全引抜でない'); return; }
    this.rodDrop = true; this._event('ROD_TEST', '停止棒 ' + this.rodSel + ' 番 部分落下 試験');
  };

  // ---------------------------------------------------------- 保護 (SDS1 と SDS2 はそれぞれ独立の 3 チャネル 2 out of 3。設定値は推定)
  Simulator.prototype._protect = function (h) {
    var a = this.alarms = {};
    a.N_HI = this.n > 1.03 * this._nMax(); a.ROP = this.n > 1.15;
    a.LOGRATE = this.logRate > 10;
    a.HT_P_HI = this.htP > 10.3; a.HT_P_LO = this.htP < 9.0 && this.tCool > 200;
    a.PZR_LVL_LO = this.pzrLevel < 0.15; a.PZR_LVL_HI = this.pzrLevel > 0.85;
    a.HT_FLOW_LO = this.flowFrac < 0.8 && this.n > 0.1;
    a.SG_LVL_LO = this.sgLevel.some(function (x) { return x < -0.6; }); a.SG_LVL_HI = this.sgLevel.some(function (x) { return x > 0.8; });
    a.STEAM_P_HI = this.steamP > 5.1; a.STEAM_P_LO = this.steamP < 4.2 && this.brk;
    a.MOD_T_HI = this.tMod > 80; a.LRV = !!this._lrv; a.SV = !!this._sv;
    a.VOID = this.void > 0.1;
    a.SETBACK = !!this.setback; a.STEPBACK = !!this.stepback;
    a.LZC_HI = this.lzc > 0.85; a.LZC_LO = this.lzc < 0.15;
    a.XE_OVR = this.adjTarget.some(function (x) { return x < 0.5; });
    a.TG_TRIP = this.tgTripped; a.SDS1 = this.sds1Tripped; a.SDS2 = this.sds2Tripped; a.GSS = this.gss;
    a.VAC_LO = this.vacuum < 80 && this.steamFlow > 20;
    a.SDC_OVERPRESS = !!this._sdcOver;
    if (this.pvAlarmMap) this.pvAlarmMap(a);
    a.MS_THERM = !!(this._c6Warm && this._c6Warm.therm);
    a.WATER_HAMMER = !!(this._c6Warm && this._c6Warm.hammer > 0.2);
    a.HTP_DAMAGE = !!(this.htpBroken && this.htpBroken.some(Boolean));
    a.FWP_DAMAGE = !!(this.fwpBroken && this.fwpBroken.some(Boolean));
    // セットバックの条件 (推定)
    if (!this.sds1Tripped && !this.sds2Tripped) {
      // 同じ原因が続く間は 1 回だけ働き、その間は出力目標を 60 % より上げられない
      var me = this, sb = function (why, on, off) {
        var H = me.sbHold; if (me.byp.sb || (H[why] ? off : !on)) { H[why] = false; return; }
        if (!H[why]) { if (me.n <= 0.605) return; H[why] = true; me.doSetback(0.6, why); }
        me.powerSet = Math.min(me.powerSet, Math.max(0.6, me.setback ? me.powerSet : 0.6));
      }, zMax = Math.max.apply(null, this.lzcZone), lMin = Math.min.apply(null, this.sgLevel);
      sb('SG 水位 低', a.SG_LVL_LO, lMin > -0.4);
      sb('ゾーン水位 高', zMax > 0.95, zMax < 0.85);
      sb('減速材 温度 高', this.tMod > 75, this.tMod < 72);
      var nCal = this._nMax();                              // 熱較正した 100% に対する比で見る
      if (this.n > 1.08 * nCal) this.doStepback('中性子 過出力', 0.9); else if (this.n > 1.04 * nCal) this.doSetback(0.95, '中性子 過出力', 0.005);
    }
    // 停止系: 3 つのチャネルがそれぞれ別の検出器で見て、2 つ以上が作動した時に落とす。運転中の試験で 1 つを作動させると、残りは 1 つで落ちる
    var k, c, why, cnt;
    if (!this.sds1Tripped) {
      for (cnt = 0, why = null, k = 0; k < 3; k++) { c = this._chan1(1 + CH_OFF[k]); this.ch1[k] = !!c || this.chTest1 === k; if (this.ch1[k]) cnt++; if (c) why = c; }
      if (cnt >= 2 && !this.byp.sds1) this.tripSDS1(why || 'チャネル 試験');
    } else for (k = 0; k < 3; k++) this.ch1[k] = this.ch1[k] || !!this._chan1(1 + CH_OFF[k]);   // 作動の後は、復帰するまで点いたまま
    if (!this.sds2Tripped) {
      for (cnt = 0, why = null, k = 0; k < 3; k++) { c = this._chan2(1 + CH_OFF[k]); this.ch2[k] = !!c || this.chTest2 === k; if (this.ch2[k]) cnt++; if (c) why = c; }
      if (cnt >= 2 && !this.byp.sds2) this.tripSDS2(why || 'チャネル 試験');
    } else for (k = 0; k < 3; k++) this.ch2[k] = this.ch2[k] || !!this._chan2(1 + CH_OFF[k]);
  };

  Simulator.prototype.step = function (dtReal, timeScale) {
    var dt = dtReal * (timeScale == null ? 1 : timeScale);
    var m = Math.max(1, Math.ceil(dt / 0.1)), h = dt / m;
    for (var i = 0; i < m; i++) { this._sub(h); this.t += h; }
    return this.getState();
  };
  Simulator.prototype.holdRelease = function () { HP.release(this); };
  Simulator.prototype.getState = function () {
    var r = this.rho, mk = function (x) { return (x || 0) / MK; };
    return {
      t: this.t, powerFrac: this.n, thermalMW: this.thermalMW || 0, elecMW: this.elec, decayFrac: this.decayFrac || 0, period: Math.abs(this.ipM || 0) > 1e-4 ? 1 / this.ipM : 1e9, logRate: this.ipM > 1e-4 ? 100 * this.ipM : 0,
      rhoMk: { device: mk(r.device), xe: mk(r.xe), fuel: mk(r.fuel), cool: mk(r.cool), void: mk(r.void), mod: mk(r.mod), total: mk(r.total) },
      xeRel: this.Xe / this.xeNorm, iRel: this.I / (Y_I / L_I),
      powerSet: this.powerSet, powerTarget: this.powerTarget, mode: this.mode, rrsAuto: this.rrsAuto, setback: this.setback ? this.setback.to : null, stepback: !!this.stepback,
      lzc: this.lzc, lzcZone: this.lzcZone.slice(), adjBank: this.adjBank.slice(), mca: this.mca.slice(), sds1: this.sds1, sds2: this.sds2, ch1: this.ch1.slice(), ch2: this.ch2.slice(), chTest1: this.chTest1, chTest2: this.chTest2, rodSel: this.rodSel, rodPos: Math.max(this.sds1, this.rodPos),
      sds1Tripped: this.sds1Tripped, sds2Tripped: this.sds2Tripped, gss: this.gss, modPoison: this.modPoison, poisonOn: this.poisonOn, purifyOn: !!this.purifyOn, gssIn: !!this._gssIn, sds1Cause: this.sds1Cause, sds2Cause: this.sds2Cause, leakKgS: this.leakKgS || 0, feedT: this.feedT, csdvFlow: this.csdvFlow || 0, asdvFlow: this.asdvFlow || 0, condFlow: this.condFlow || 0, qSdc: this.qSdc || 0,
      flowFrac: this.flowFrac || 0, pumpOn: this.pumpOn.slice(), pumpRpm: this.pumpRpm.slice(), sdcOn: this.sdcOn,
      tIn: this.tIn, tOut: this.tOut, tCool: this.tCool, tFuel: this.tFuel, void: this.void, htP: this.htP, pzrLevel: this.pzrLevel, pzrHeater: this.pzrHeater, pzrBleed: this.pzrBleed, tMod: this.tMod,
      sgLevel: this.sgLevel.slice(), qSg: (this.qSg || [0, 0, 0, 0]).slice(), feedValve: this.feedValve.slice(), feedPumps: this.feedPumps, fwOn: this.fwOn.slice(), feedFlow: this.feedFlow || 0,
      steamP: this.steamP, steamT: this.steamT, steamFlow: this.steamFlow, csdv: this.csdv, asdv: this.asdv, mssvOpen: this.mssvOpen,
      gv: this.gv, rpm: this.rpm, speedTarget: this.speedTarget, rpmRef: this.rpmRef, accel: this.accel, brk: this.brk, tgTripped: this.tgTripped, vacuum: this.vacuum, loadSet: this.loadSet, loadRef: this.loadRef, loadRate: this.loadRate,
      pv: this.pvSnap ? this.pvSnap() : {},
      alarms: Object.assign({}, this.alarms), events: this.events.slice(-30)
    };
  };

  // 配管操作の盤の弁 (5号機 CANDU 6: SDC 低圧過圧阻止 >2.5MPa/177℃・HTP/FWP キャビ&締切保護・主蒸気暖管差圧阻止・SDS2 隔離保護)
  if (PPV) {
    var c6MsDp = function () {
      var w = this._pw && this._pw.ms;
      if (w) return w.dp;
      return (this.pvPos('msiv1') + this.pvPos('msiv2') + this.pvPos('msiv3') + this.pvPos('msiv4')) < 0.1 ? Math.max(0, this.steamP - 0.1) : 0;
    };
    var c6SdcLock = function (open) {
      if (open && !this.byp.sdc && (this.htP > 2.5 || this.tCool > 177)) {
        return 'SDC 隔離弁: 過圧保護阻止 (1次圧 ' + this.htP.toFixed(2) + ' MPa / ' + this.tCool.toFixed(0) + '℃ > 2.50 MPa・177℃)';
      }
      return null;
    };
    var c6MsivLock = function (open) {
      if (open && !this.byp.msdp && this.steamP > 1.0 && c6MsDp.call(this) > 0.5) {
        return 'MSIV: 前後差圧過大 (' + c6MsDp.call(this).toFixed(2) + ' MPa > 0.50 MPa) — 暖管バイパス弁で均圧要';
      }
      return null;
    };
    var c6Spec = {
      pzIso: { open: 20, close: 20, cold: 0, pwr: 'AC', label: '加圧器 隔離弁' },
      bldIso: { open: 15, close: 15, cold: 0, pwr: 'AC', label: '抽出ブリード 隔離弁' },
      sdcIn: { open: 20, close: 20, def: 0, cold: 1, pwr: 'AC', label: 'SDC 入口隔離弁', lock: c6SdcLock },
      sdcOut: { open: 20, close: 20, def: 0, cold: 1, pwr: 'AC', label: 'SDC 出口隔離弁', lock: c6SdcLock },
      modPur: { open: 15, close: 15, cold: 0, pwr: 'AC', label: '減速材浄化 隔離弁' },
      msByp: { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: '主蒸気 暖管バイパス弁', dp: c6MsDp },
      msDrn: { open: 10, close: 10, def: 0, cold: 0, pwr: 'AC', label: '主蒸気管 ドレン弁' },
      fwVent: { open: 10, close: 10, def: 0, cold: 0, pwr: 'AC', label: '給水母管 ベント弁' },
      mfv: { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: 'FWP ミニマムフロー弁' },
      vb: { open: 8, close: 8, def: 0, cold: 1, pwr: 'IA', fail: 1, label: '復水器 真空破壊弁' },
      sds2He: { open: 5, close: 5, def: 0, cold: 0, pwr: 'DC', label: 'SDS2 He 加圧弁' },
      sds2Iso: { open: 10, close: 10, def: 1, cold: 1, pwr: 'DC', label: 'SDS2 毒物注入隔離弁', lock: function (open) {
        if (!open && this.n > 0.01) return 'SDS2 隔離弁: 運転中の閉止阻止 (安全停止系保護)';
        return null;
      } }
    };
    for (var ck = 1; ck <= 4; ck++) (function (k) {
      c6Spec['htpS' + k] = { open: 25, close: 25, cold: 0, pwr: 'AC', label: 'HTP-' + k + ' 吸込弁' };
      c6Spec['htpD' + k] = { open: 25, close: 25, cold: 0, pwr: 'AC', label: 'HTP-' + k + ' 吐出弁' };
      c6Spec['msiv' + k] = { open: 30, close: 5, cold: 0, pwr: 'IA', fail: 0, label: '主蒸気隔離弁 MSIV-' + k, dp: c6MsDp, lock: c6MsivLock };
      c6Spec['fiv' + k] = { open: 25, close: 8, cold: 0, pwr: 'AC', label: 'SG-' + k + ' 給水隔離弁' };
    })(ck);
    for (var fk = 1; fk <= 3; fk++) (function (k) {
      c6Spec['fwpS' + k] = { open: 25, close: 25, cold: 0, pwr: 'AC', label: 'FWP-' + k + ' 吸込弁' };
      c6Spec['fwpD' + k] = { open: 20, close: 20, cold: 0, pwr: 'AC', label: 'FWP-' + k + ' 吐出弁' };
      c6Spec['cwD' + k] = { open: 35, close: 35, cold: 0, pwr: 'AC', label: '循環水 CW-' + k + ' 吐出弁' };
      c6Spec['cpD' + k] = { open: 20, close: 20, cold: 0, pwr: 'AC', label: '復水ポンプ CP-' + k + ' 吐出弁' };
    })(fk);
    PPV.install(Simulator.prototype, c6Spec, {
      maint: true,
      acLost: function () { return !!(this.acLost || (this._fhas && this._fhas('sbo'))); },
      dcLost: function () { return !!this.dcLost; },
      iaLost: function () { return !!this.iaLost; }
    });
  }

  // 故障の仕組み (js/plants/faults.js。トラブル対応の故障注入。読み込まれていない画面では何もしない)
  if (global.PPSFaults) global.PPSFaults.install(Simulator.prototype, {
    channels: { pressure: ['htP'], tout: ['tOut'], pzr: ['pzrLevel'] },
    types: ['sensor', 'pump.trip', 'pump.degrade', 'feed.capacity', 'valve.feedStuck', 'pht.leak', 'mod.cooling', 'ia.leak', 'ia.comp', 'valve.actuator', 'valve.leak', 'check.stuck', 'valve.sticky', 'valve.stuck'],
    onInject: function (e) { if (e.type === 'pump.trip') { if (e.target === 'feed') this.setFeedPumps(this.feedPumps - 1); else this.pumpStop(e.target || 0); } },
    onClear: function (e) {  }
  });

  function createSimulator(icId) { var ic = INITIAL_CONDITIONS[icId || 'rated']; if (!ic) throw new Error('unknown ic: ' + icId); return new Simulator(ic); }
  // 数でない設定値 (NaN・無限大) は受け付けない。1 度でも入ると計算の全部が NaN になり、戻せない
  Object.keys(Simulator.prototype).forEach(function (k) {
    var f = Simulator.prototype[k]; if (!/^set|Speed$|^feedPumps$/.test(k) || typeof f !== 'function') return;
    Simulator.prototype[k] = function () { for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'number' && !isFinite(arguments[i])) return false; return f.apply(this, arguments); };
  });

  var api = { createSimulator: createSimulator, PLANT_DEFINITION: DEF, BYP_DEF: BYP_DEF, INITIAL_CONDITIONS: INITIAL_CONDITIONS, Simulator: Simulator, BETA_TOTAL: BETA_TOTAL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.PowerPlantSimCANDU6 = api;
})(typeof window !== 'undefined' ? window : this);
