/*
 * power-plant-sim / CANDU 6 engine (8号機)
 * 加圧重水炉 CANDU 6 (2064 MWt / 728 MWe グロス) の計算エンジン。
 * 純 JavaScript・依存なし。ブラウザ (window.PowerPlantSimCANDU6) と Node (module.exports) の両対応。
 * API は 7号機 (engine-bn800.js) と同じ: createSimulator(ic) / command* / step(dt, timeScale) / getState()。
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
  var DECAY_GROUPS = [
    { frac: 0.025, lambda: 0.1 }, { frac: 0.020, lambda: 0.005 }, { frac: 0.010, lambda: 0.0003 },
    { frac: 0.008, lambda: 0.00001 }, { frac: 0.006, lambda: 0.000001 }
  ];

  // ---------------------------------------------------------- 水・蒸気 (Wagner 式で飽和)
  var TC_K = 647.096, PC_MPA = 22.064;
  var WG = [-7.85951783, 1.84408259, -11.7866497, 22.6807411, -15.9618719, 1.80122502], WE = [1, 1.5, 3, 3.5, 4, 7.5];
  function psat(Tk) { if (Tk >= TC_K) return PC_MPA; var tau = 1 - Tk / TC_K, s = 0; for (var i = 0; i < 6; i++) s += WG[i] * Math.pow(tau, WE[i]); return PC_MPA * Math.exp(s * TC_K / Tk); }
  function tsat(p) { var lo = 280, hi = TC_K - 1e-6; if (p <= psat(lo)) return lo - 273.15; for (var i = 0; i < 60; i++) { var m = (lo + hi) / 2; if (psat(m) < p) lo = m; else hi = m; } return (lo + hi) / 2 - 273.15; }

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
    this.def = d; this.ic = ic; this.t = 0; this.events = []; this.alarms = {};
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
    this.gss = ic.id === 'cold';                             // 保証停止状態 (減速材にガドリニウム・ホウ素)
    this.modPoison = this.gss ? 1 : 0;
    // RRS (原子炉出力調整系)
    this._lzcI = 0; this._bpcI = 0; this.rrsAuto = true; this.powerSet = n0 > 0.001 ? n0 : 1e-6; this.powerTarget = this.powerSet; this.rampRate = 0.005;   // /s の上限 (推定: 0.5%/s)
    this.mode = 'normal';                                    // normal = 原子炉がタービンに追従 (BPC が出力目標を動かす), alternate = タービンが原子炉に追従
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
    this.feedPumps = hot ? 2 : 0; this.feedAuto = true; this.feedValve = [1, 1, 1, 1].map(function () { return ic.id === 'rated' ? 1 : 0.02; });
    this.steamP = ic.id === 'rated' ? d.steamP : (hot ? tsatPress(this.tIn - 5) : 0.1);
    this.steamFlow = ic.id === 'rated' ? d.steamFlowRated : 0; this.feedFlow = this.steamFlow;
    this.csdv = 0; this.csdvAuto = true;                     // 復水器への蒸気放出弁 (CSDV)
    this.asdv = 0;                                           // 大気放出弁 (ASDV)
    // タービン
    this.tgTripped = !ic.tg; this.gv = ic.tg ? 1 : 0; this.gvTarget = this.gv;
    this.rpm = ic.tg ? 1800 : 0; this.brk = !!ic.tg; this.loadSet = ic.tg ? 728 : 0; this.loadRef = this.loadSet; this.loadRate = 2; this.elec = ic.tg ? 728 : 0;   // 4 極 60 Hz (1800 rpm) は推定
    this.vacuum = hot ? 95 : 0; this.cwOn = hot;
    this.speedTarget = ic.tg ? 1800 : 0; this.rpmRef = this.rpm; this.accel = 3;   // 速度目標と昇速率 [rpm/s]
    // 故障
    this.loca = 0; this.sgTubeLeak = [0, 0, 0, 0];
    this.rho = {}; this.rhoBias = 0; this._balance();
  }
  function tsatPress(T) { return psat(T + 273.15); }

  Simulator.prototype._devRho = function () {
    var d = DEF, adj = 0; for (var i = 0; i < 7; i++) adj += smoothstep(this.adjBank[i]) / 7;
    var mca = 0; for (i = 0; i < 4; i++) mca += smoothstep(this.mca[i]) / 4;
    return -(this.lzc * d.worthLZC + adj * d.worthADJ + mca * d.worthMCA + smoothstep(this.sds1) * d.worthSDS1 + this.sds2 * d.worthSDS2 + this.modPoison * 60) * MK;
  };
  Simulator.prototype._xeRho = function () { return -XE_EQ_MK * MK * this.Xe / this.xeNorm; };
  Simulator.prototype._fbRho = function () {
    return A_FUEL * (this.tFuel - this.tFuel0) + A_COOL * (this.tCool - this.tCool0) + VOID_FULL * this.void * 0 + VOID_FULL * Math.max(0, this.void - 0.03) / 0.97 + A_MOD * (this.tMod - DEF.modT);
  };
  Simulator.prototype._balance = function () {
    // 燃料交換で保つ余剰反応度は炉心の性質なので、どの初期条件でも定格平衡 (LZC 40%・調整棒 全挿入・Xe 平衡・係数の基準温度) で決める
    var d = DEF;
    this.rhoBias = (0.4 * d.worthLZC + d.worthADJ + XE_EQ_MK) * MK;
    if (this.ic.id === 'hotStandby') {                        // Xe がない分は減速材のホウ素で打ち消す (Xe なし定格で LZC 40%)。ゾーン水位 90% で未臨界
      this.lzc = 0.9; this.lzcZone.fill(0.9); this.modPoison = XE_EQ_MK / 60;
    }
  };
  // 出力の上限: 熱出力で 100% (崩壊熱がまだ溜まっていない起動直後は、中性子出力を少し上げて熱出力を合わせる。炉出力の熱較正)
  Simulator.prototype._nMax = function () { var dec = this.decayFrac == null ? 0.069 : this.decayFrac; return clamp((1 - dec) / (1 - 0.069), 1.0, 1.03); };
  Simulator.prototype._event = function (code, msg) { this.events.push({ t: this.t, code: code, msg: msg }); if (this.events.length > 200) this.events.shift(); };

  // ---------------------------------------------------------- 操作
  Simulator.prototype.setPowerSet = function (f) {
    if (this.sds1Tripped || this.sds2Tripped) { this._event('RRS_BLOCK', '停止系作動中'); return; }
    this.powerSet = clamp(f, 1e-7, this._nMax()); this.mode = this.brk ? this.mode : 'alternate';
  };
  Simulator.prototype.setRampRate = function (r) { this.rampRate = clamp(r, 0.0001, 0.01); };
  Simulator.prototype.setMode = function (m) { if (m === 'normal' && !this.brk) { this._event('MODE_BLOCK', '通常モードは並列後'); return; } this.mode = m; this._event('MODE', m === 'normal' ? '通常モード (原子炉がタービンに追従)' : '代替モード (タービンが原子炉に追従)'); };
  Simulator.prototype.setRrsAuto = function (on) { this.rrsAuto = !!on; };
  Simulator.prototype.setLzc = function (v) { if (this.rrsAuto) return; this.lzcManual = clamp(v, 0, 1); };
  Simulator.prototype.adjust = function (bank, inOut) { if (this.rrsAuto) return; this.adjTarget[bank] = inOut ? 1 : 0; };
  Simulator.prototype.mcaMove = function (inOut) { if (this.rrsAuto && !inOut) return; for (var i = 0; i < 4; i++) this.mcaTarget[i] = inOut ? 1 : 0; };
  Simulator.prototype.tripSDS1 = function (why) {
    if (this.sds1Tripped) return; this.sds1Tripped = true; this.sds1Armed = false;
    this._event('SDS1', 'SDS1 作動: 停止棒 28 本 落下' + (why ? ' (' + why + ')' : '')); this._afterTrip();
  };
  Simulator.prototype.tripSDS2 = function (why) {
    if (this.sds2Tripped) return; this.sds2Tripped = true; this.sds2Armed = false;
    this._event('SDS2', 'SDS2 作動: 減速材へ毒物注入' + (why ? ' (' + why + ')' : '')); this._afterTrip();
  };
  Simulator.prototype._afterTrip = function () { this.powerSet = 1e-7; this.setback = null; if (!this.tgTripped) this.tgTrip('原子炉停止'); };
  Simulator.prototype.resetSDS1 = function () {
    if (!this.sds1Tripped) return;
    if (this.sds1 < 0.99) { this._event('RESET_BLOCK', '停止棒が下限に着いていない'); return; }
    var ok = this.n < 0.001 && !this.alarms.HT_P_LO && !this.alarms.LOGRATE;
    if (!ok) { this._event('RESET_BLOCK', 'SDS1 の作動条件が残っている'); return; }
    this.sds1Tripped = false; this.sds1Armed = true; this._event('SDS1_RESET', 'SDS1 復帰 (停止棒 引抜)');
  };
  Simulator.prototype.resetSDS2 = function () {
    if (!this.sds2Tripped) return;
    if (this.n > 0.001) { this._event('RESET_BLOCK', '出力が下がっていない'); return; }
    this.sds2Tripped = false; this.sds2Armed = true; this._event('SDS2_RESET', 'SDS2 復帰 (毒物は減速材浄化で抜く)');
  };
  Simulator.prototype.purify = function (on) { this.purifyOn = !!on; };
  Simulator.prototype.gssRemove = function () { if (!this.gss) return; this.gss = false; this.purifyOn = true; this._gssTo = XE_EQ_MK / 60; this._event('GSS', '保証停止 解除: 減速材の毒物を起動用の濃度まで浄化で抜く'); };
  Simulator.prototype.pumpStart = function (i) {
    if (this.pumpOn[i]) return; if (this.htP < 2) { this._event('PUMP_BLOCK', 'HTP-' + (i + 1) + ' 起動阻止 (1 次圧 低: NPSH)'); return; }
    this.pumpOn[i] = true; this._event('PUMP_ON', 'HTP-' + (i + 1) + ' 起動');
  };
  Simulator.prototype.pumpStop = function (i) {
    if (!this.pumpOn[i]) return; this.pumpOn[i] = false; this._event('PUMP_OFF', 'HTP-' + (i + 1) + ' 停止');
    if (this.n > 0.6 && !this.sds1Tripped) this.doStepback('1 次ポンプ停止', 0.6);
  };
  Simulator.prototype.setSdc = function (on) {
    if (on && this.htP > 2.5) { this._event('SDC_BLOCK', '1 次圧 2.5 MPa 以上では停止時冷却系を入れられない (推定)'); return; }
    this.sdcOn = !!on;
  };
  Simulator.prototype.setHtPAuto = function (on) { this.htPAuto = !!on; };
  Simulator.prototype.pzrHeaters = function (v) { this.htPAuto = false; this.pzrHeater = clamp(v, 0, 1); };
  Simulator.prototype.pzrBleedSet = function (v) { this.htPAuto = false; this.pzrBleed = clamp(v, 0, 1); };
  Simulator.prototype.setFeedPumps = function (k) { this.feedPumps = clamp(k | 0, 0, 3); };
  Simulator.prototype.setFeedAuto = function (on) { this.feedAuto = !!on; };
  Simulator.prototype.setFeedValve = function (i, v) { this.feedAuto = false; this.feedValve[i] = clamp(v, 0, 1); };
  Simulator.prototype.setCsdvAuto = function (on) { this.csdvAuto = !!on; };
  Simulator.prototype.setCsdv = function (v) { this.csdvAuto = false; this.csdv = clamp(v, 0, 1); };
  Simulator.prototype.setAsdv = function (v) { this.asdv = clamp(v, 0, 1); };
  Simulator.prototype.setCW = function (on) { this.cwOn = !!on; };
  Simulator.prototype.tgTrip = function (why) {
    if (this.tgTripped) return; this.tgTripped = true; this.gvTarget = 0; this.brk = false;
    this._event('TG_TRIP', 'タービントリップ' + (why ? ' (' + why + ')' : ''));
    if (this.csdvAuto) this.csdv = Math.max(this.csdv, 0.7);
    this.mode = 'alternate';
    if (!this.sds1Tripped && !this.sds2Tripped && this.n > 0.6) this.doSetback(0.6, 'タービントリップ', 0.01);   // CSDV で受けられる出力まで下げる (推定)
  };
  Simulator.prototype.tgReset = function () { if (!this.tgTripped) return; if (this.vacuum < 80) { this._event('TG_RESET_BLOCK', '真空 80 kPa 未満'); return; } this.tgTripped = false; this.gvTarget = 0; this.speedTarget = 0; this.rpmRef = this.rpm; this._event('TG_RESET', 'タービン復帰'); };
  Simulator.prototype.setSpeedTarget = function (rpm) { if (this.tgTripped || this.brk) return; this.speedTarget = clamp(rpm, 0, 1800); };
  Simulator.prototype.setAccel = function (r) { this.accel = clamp(r, 0.5, 10); };
  Simulator.prototype.setGV = function (v) { if (this.tgTripped) return; this.gvTarget = clamp(v, 0, 1); };
  Simulator.prototype.breaker = function (on) {
    if (on) { if (this.brk) return; if (this.tgTripped || Math.abs(this.rpm - 1800) > 9) { this._event('BRK_BLOCK', '同期条件 外れ (1800 ±9 rpm)'); return; } this.brk = true; this.gvTarget = Math.max(this.gvTarget, 0.05); this.loadSet = Math.max(this.elec, 36); this.loadRef = this.loadSet; this._event('BRK', '遮断器 投入 (初負荷 5%)'); }
    else { this.brk = false; this._event('BRK', '遮断器 開放'); this.mode = 'alternate'; }
  };
  Simulator.prototype.setLoad = function (mw) { this.loadSet = clamp(mw, 0, 728); };
  Simulator.prototype.setLoadRate = function (r) { this.loadRate = clamp(r, 0.2, 10); };   // MW/s
  // セットバック (目標まで一定速度で下げる) とステップバック (MCA を落として一気に下げる)
  Simulator.prototype.doSetback = function (to, why, rate) {
    if (this.setback && this.setback.to <= to) return;
    this.setback = { to: to, rate: rate || 0.005 }; this.mode = 'alternate'; this._event('SETBACK', 'セットバック: ' + Math.round(to * 100) + '% へ (' + why + ')');
  };
  Simulator.prototype.doStepback = function (why, to) {
    if (this.stepback) return;
    this.stepback = { to: to == null ? 0.6 : to }; for (var i = 0; i < 4; i++) this.mcaTarget[i] = 1; this.powerSet = Math.min(this.powerSet, this.stepback.to); this.powerTarget = Math.min(this.powerTarget, this.stepback.to);
    this.mode = 'alternate';
    this._event('STEPBACK', 'ステップバック: MCA 落下 (' + why + ')');
  };

  // ---------------------------------------------------------- 計算
  Simulator.prototype._sub = function (h) {
    var d = DEF, i;
    // --- RRS: 出力目標と液体ゾーン・調整棒
    if (this.setback) { this.powerSet = Math.max(this.setback.to, Math.min(this.powerSet, this.n) - this.setback.rate * h); if (this.n <= this.setback.to + 0.005) { this._event('SETBACK_END', 'セットバック 終了'); this.setback = null; } }
    if (this.mode === 'normal' && this.brk && !this.setback) {          // 通常モード: BPC が主蒸気圧を保つよう出力目標を動かす
      var pe = d.steamP - this.steamP; this._bpcI = clamp((this._bpcI || 0) + pe * 0.004 * h, -0.2, 0.2);
      this.powerSet = clamp((this.steamFlow - (this._svFlow || 0)) / d.steamFlowRated + pe * 0.3 + this._bpcI, 0.02, this._nMax());   // 蒸気流量の先行 + 主蒸気圧の PI
    }
    // 出力目標の動き: 低出力では一定周期 (約 60 s) の指数で、上では rampRate [/s] で上げる (推定)
    if (this.powerSet > this.powerTarget) this.powerTarget = Math.min(this.powerSet, this.powerTarget + Math.min(this.powerTarget * h / 60, this.rampRate * h));
    else this.powerTarget = Math.max(this.powerSet, this.powerTarget - Math.max(this.powerTarget * h / 60, 0.02 * h));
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
    if (this.sds2Tripped) this.sds2 = Math.min(1, this.sds2 + h / 1.0); else if (this.purifyOn) this.sds2 = Math.max(0, this.sds2 - h / 3600);
    if (this.purifyOn && !this.gss) {                         // 減速材浄化 (イオン交換)。全量で約 2 時間 (推定)
      this.modPoison = Math.max(0, this.modPoison - h / 7200);
      if (this._gssTo != null && this.modPoison <= this._gssTo) { this.modPoison = this._gssTo; this._gssTo = null; this.purifyOn = false; this._event('GSS_END', '保証停止 解除 終了: 減速材の毒物を起動用の濃度まで下げた (浄化 停止)'); }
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
    this.logRate = this.period > 0 && this.period < 1e8 ? 100 / this.period : 0;   // %/s
    // Xe/I
    this.I += (Y_I * this.n - L_I * this.I) * h;
    this.Xe += (Y_XE * this.n + L_I * this.I - L_XE * this.Xe - SIG_PHI * this.n * this.Xe) * h;
    var dec = 0; for (i = 0; i < 5; i++) { var g = DECAY_GROUPS[i]; this.decay[i] += (g.frac * this.n - this.decay[i]) * g.lambda * h; dec += this.decay[i]; }
    this.decayFrac = dec;
    var Ptot = d.thermalMW / 0.95 * (this.n * (1 - 0.069) + dec);   // 炉全体 (≈ 5% は減速材へ)
    var Pfuel = Ptot * 0.95, Pmod = Ptot * 0.05;
    this.thermalMW = Pfuel;
    // --- 1 次系
    var flow = 0;
    for (i = 0; i < 4; i++) { this.pumpRpm[i] += ((this.pumpOn[i] ? d.pumpRpmRated : 0) - this.pumpRpm[i]) * Math.min(1, h / (this.pumpOn[i] ? 10 : 40)); flow += this.pumpRpm[i] / d.pumpRpmRated / 4; }
    flow *= 1 - (this._fsum ? this._fsum('pump.degrade') : 0);   // 故障: HTP の性能低下
    var nat = 0.04 * Math.sqrt(clamp((this.tOut - this.tIn) / 44, 0, 4)) * (this.sgCoolable ? 1 : 1);   // 熱サイフォン (推定)
    this.flowFrac = Math.max(flow, this.sdcOn ? 0.03 : 0, nat);
    var mdot = this.flowFrac * d.htFlow, cp = 5.4;           // 重水 10 MPa 290 ℃ 付近 kJ/kgK (推定)
    var G = d.thermalMW / 450;                               // 燃料→冷却材 [MW/K]
    var qFC = G * (this.tFuel - this.tCool);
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
      this.qSg[i] = q; qSG += q; sgInv += wet;
    }
    var Chot = 120e3 * cp / 1e3;                              // 出口ヘッダ・SG 1 次側 (推定)
    this.tIn += ((mdot * cp * ((this.tOut - qSG * 1e3 / Math.max(mdot * cp, 50)) - this.tIn)) / 1e3 + (this.sdcOn ? -6 * clamp((this.tIn - 35) / 200, 0, 1) : 0) - (this.flowFrac < 0.05 ? qSG - 0 : 0) * 0) / Chot * h;
    this.tIn = Math.max(this.tIn, 20);
    // 加圧器と 1 次圧
    var levelProg = 0.3 + 0.32 * clamp((this.tCool - 260) / 28, 0, 1);   // 0〜100% 出力で 30→62% (推定)
    var swell = (this.tCool - (this._tCoolPrev == null ? this.tCool : this._tCoolPrev)) * 0.012 + (this.void - (this._voidPrev == null ? this.void : this._voidPrev)) * 3;
    this._tCoolPrev = this.tCool; this._voidPrev = this.void;
    this.pzrLevel = clamp(this.pzrLevel + swell - (this.loca || 0) * 0.002 * h + (levelProg - this.pzrLevel) * 0.002 * h, 0, 1);   // 抽出・充てんがプログラム水位へ戻す
    if (this.htPAuto) {
      var pe = this.htP - d.htP;
      this.pzrHeater = clamp(-pe * 6, 0, 1); this.pzrBleed = clamp(pe * 4, 0, 1);
    }
    var hot = this.tCool > 200;
    var pTarget = hot ? (this.pumpOn.some(Boolean) ? 0 : 0) : 0;
    var dP = (this.pzrHeater * 0.03 - this.pzrBleed * 0.05 + swell / Math.max(h, 1e-3) * 0.6 - (this.loca || 0) * 0.3) * h;
    if (!hot) {
      // 低温時: 自動なら充てん・抽出で昇温に合わせて加圧する (200 ℃ で 9.5 MPa 以上になるように。推定)
      var pCold = this.htPAuto ? Math.min(d.htP, 2.2 + Math.max(0, this.tCool - 60) * 0.06) : 0.5 + this.tCool * 0.005;
      var dpc = pCold - this.htP; this.htP += clamp(dpc, -0.02 * h, 0.02 * h) - (this.loca || 0) * 0.3 * h;
      this.htP = clamp(this.htP, 0.1, 12.5);
    }
    else this.htP = clamp(this.htP + dP + (this.void > 0.05 ? (tsat(this.htP) < tOutCalc ? 0.001 * h : 0) : 0), 0.1, 12.5);
    if (this.htP > 11.0) { this._lrv = true; this.htP -= 1.5 * h; } else this._lrv = false;   // 液体逃し弁 (推定 11 MPa)
    // 減速材 (別系統で冷却)
    var qModHx = this.modHxOn && this.modPumps >= 1 ? Math.max(0, Pmod + (this.tMod - DEF.modT) * 4) : 0;   // 温度調節弁で 69 ℃ に保つ
    this.tMod += (Pmod - qModHx) / (DEF.modMass * 4.2 / 1e3) * h;
    // --- 給水・蒸気
    var feedCap = [0, 0.55, 1.05, 1.4][this.feedPumps] * (this._fhas && this._fhas('feed.capacity') ? this._fv('feed.capacity') : 1);
    var lvlProg = 0; this.sgLevelSet = lvlProg;
    var steamGen = 0; var hfg = 1680;                         // 4.8 MPa の蒸発潜熱 kJ/kg
    for (i = 0; i < 4; i++) {
      if (this.feedAuto && !(this._fhas && this._fhas('valve.feedStuck'))) {                                    // 3 要素制御: 蒸気流量 + 水位
        var want = (this.steamFlow / 4 / (d.steamFlowRated / 4)) + (lvlProg - this.sgLevel[i]) * 0.5;
        this.feedValve[i] = clamp(this.feedValve[i] + clamp(want / Math.max(feedCap, 0.01) - this.feedValve[i], -0.1 * h, 0.1 * h), 0, 1);
      }
      var ff = feedCap * this.feedValve[i] * d.steamFlowRated / 4;
      var gen = Math.max(0, this.qSg[i]) * 1e3 / (hfg + (tsatS - d.feedT) * 4.6);
      steamGen += gen; this._ff = (this._ff || [0, 0, 0, 0]); this._ff[i] = ff;
      this.sgLevel[i] = clamp(this.sgLevel[i] + (ff - gen) / 9000 * h, -3, 2);   // SG 内の水 ~9 t/m (推定)
    }
    this.feedFlow = this._ff.reduce(function (a, b) { return a + b; }, 0);
    var gvFlow = this.gv * d.steamFlowRated * Math.max(this.steamP, 0) / d.steamP;
    if (this.csdvAuto) { var over = this.steamP - (this.brk ? d.steamP + 0.25 : d.steamP + 0.1); this.csdv = clamp(this.csdv + over * 0.5 * h, 0, 1); }
    var csdvFlow = this.csdv * 0.7 * d.steamFlowRated * Math.max(this.steamP, 0) / d.steamP * (this.vacuum > 70 ? 1 : 0);   // CSDV 70% (推定)
    var asdvFlow = (this.asdv + (this.steamP > 5.1 ? clamp((this.steamP - 5.1) * 2, 0, 1) : 0)) * 0.1 * d.steamFlowRated;
    var svFlow = this.steamP > 5.3 ? (this.steamP - 5.3) * 2000 : 0; this._sv = svFlow > 0; this._svFlow = svFlow + csdvFlow + asdvFlow;
    this.steamFlow = gvFlow + csdvFlow + asdvFlow + svFlow;
    this.steamP = Math.max(0.1, this.steamP + (steamGen - this.steamFlow) / 400 * h);   // 蒸気系 + SG 水の蓄熱 (推定)
    this.steamT = tsat(this.steamP);
    // --- タービン発電機 (代替モードは GV が主蒸気圧を保つ)
    this.gv += clamp(this.gvTarget - this.gv, -0.3 * h, 0.02 * h);
    var Pmech = gvFlow * 0.71;                                 // 定格 1040 kg/s → 728 MW (飽和蒸気タービン, 推定)
    if (this.brk) {
      this.rpm = 1800; this.elec = Math.max(0, Pmech);
      if (!this.tgTripped) {
        if (this.mode === 'alternate') this.gvTarget = clamp(this.gvTarget + (this.steamP - d.steamP) * 0.2 * h, 0, 1);
        else {
          this.loadRef += clamp(this.loadSet - this.loadRef, -this.loadRate * h, this.loadRate * h);   // 負荷変化率の制限
          var pg = this.steamP - (d.steamP - 0.35);                                                       // 主蒸気圧が 0.35 MPa 以上下がると負荷を戻す (アンロード, 推定)
          this.gvTarget = clamp(this.gvTarget + (pg < 0 ? pg * 0.05 : (this.loadRef - this.elec) / 728 * 0.02) * h, 0, 1);
          if (pg < 0) this.loadRef = Math.min(this.loadRef, this.elec);
        }
      }
    } else {
      // 並列前: ガバナが速度目標 (昇速率 rpm/s) に追従して GV を動かす。損失は回転数の 2 乗 (定格 1800 rpm で 22 MW, 推定)
      this.elec = 0;
      var loss = 22 * Math.pow(this.rpm / 1800, 2) + (this.rpm > 1 ? 1 : 0);
      this.rpm = clamp(this.rpm + (Pmech - loss) * 1.2 * h - (Pmech < 0.5 && this.rpm > 0 ? 0.5 * h : 0), 0, 2100);
      if (!this.tgTripped) {
        this.rpmRef += clamp(this.speedTarget - this.rpmRef, -this.accel * h, this.accel * h);
        var se = this.rpmRef - this.rpm;
        this.gvTarget = clamp(this.gvTarget + se * 0.00004 * h + (se - (this._se || 0)) * 0.0008, 0, 0.15); this._se = se;
      }
    }
    if (this.rpm > 1980 && !this.tgTripped) this.tgTrip('過速度');
    this.vacuum += ((this.cwOn ? 95 : 0) - this.vacuum) * Math.min(1, h / 60);
    if (this.vacuum < 60 && !this.tgTripped) this.tgTrip('真空 低');
    this._protect(h);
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
    // セットバックの条件 (推定)
    if (!this.sds1Tripped && !this.sds2Tripped) {
      if (a.SG_LVL_LO && this.n > 0.6) this.doSetback(0.6, 'SG 水位 低');
      if (this.lzcZone.some(function (z) { return z > 0.95; }) && this.n > 0.6) this.doSetback(0.6, 'ゾーン水位 高');
      if (this.tMod > 75 && this.n > 0.6) this.doSetback(0.6, '減速材 温度 高');
      var nCal = this._nMax();                              // 熱較正した 100% に対する比で見る
      if (this.n > 1.08 * nCal) this.doStepback('中性子 過出力', 0.9); else if (this.n > 1.04 * nCal) this.doSetback(0.95, '中性子 過出力', 0.005);
    }
    if (!this.sds1Tripped) {
      var t1 = null;
      if (this.n > 1.22) t1 = '中性子 過出力 (ROP)';
      else if (this.logRate > 10 && this.n > 1e-5) t1 = '対数率 高 (10%/s)';
      else if (this.htP > 10.7) t1 = '1 次圧 高';
      else if (this.htP < 8.6 && this.tCool > 200) t1 = '1 次圧 低';
      else if (this.flowFrac < 0.7 && this.n > 0.1) t1 = '1 次流量 低';
      else if (this.sgLevel.some(function (x) { return x < -1.2; }) && this.n > 0.05) t1 = 'SG 水位 低';
      else if (this.pzrLevel < 0.08 && this.tCool > 200) t1 = '加圧器 水位 低';
      if (t1) this.tripSDS1(t1);
    }
    if (!this.sds2Tripped) {
      var t2 = null;
      if (this.n > 1.25) t2 = '中性子 過出力';
      else if (this.logRate > 15 && this.n > 1e-5) t2 = '対数率 高 (15%/s)';
      else if (this.htP > 11.0) t2 = '1 次圧 高';
      else if (this.htP < 7.0 && this.tCool > 200) t2 = '1 次圧 低';
      else if (this.sgLevel.some(function (x) { return x < -1.6; }) && this.n > 0.05) t2 = 'SG 水位 低低';
      if (t2) this.tripSDS2(t2);
    }
  };

  Simulator.prototype.step = function (dtReal, timeScale) {
    var dt = dtReal * (timeScale == null ? 1 : timeScale);
    var m = Math.max(1, Math.ceil(dt / 0.1)), h = dt / m;
    for (var i = 0; i < m; i++) { this._sub(h); this.t += h; }
    return this.getState();
  };
  Simulator.prototype.getState = function () {
    var r = this.rho, mk = function (x) { return (x || 0) / MK; };
    return {
      t: this.t, powerFrac: this.n, thermalMW: this.thermalMW || 0, elecMW: this.elec, decayFrac: this.decayFrac || 0, period: this.period, logRate: this.logRate || 0,
      rhoMk: { device: mk(r.device), xe: mk(r.xe), fuel: mk(r.fuel), cool: mk(r.cool), void: mk(r.void), mod: mk(r.mod), total: mk(r.total) },
      xeRel: this.Xe / this.xeNorm, iRel: this.I / (Y_I / L_I),
      powerSet: this.powerSet, powerTarget: this.powerTarget, mode: this.mode, rrsAuto: this.rrsAuto, setback: this.setback ? this.setback.to : null, stepback: !!this.stepback,
      lzc: this.lzc, lzcZone: this.lzcZone.slice(), adjBank: this.adjBank.slice(), mca: this.mca.slice(), sds1: this.sds1, sds2: this.sds2,
      sds1Tripped: this.sds1Tripped, sds2Tripped: this.sds2Tripped, gss: this.gss, modPoison: this.modPoison,
      flowFrac: this.flowFrac || 0, pumpOn: this.pumpOn.slice(), pumpRpm: this.pumpRpm.slice(), sdcOn: this.sdcOn,
      tIn: this.tIn, tOut: this.tOut, tCool: this.tCool, tFuel: this.tFuel, void: this.void, htP: this.htP, pzrLevel: this.pzrLevel, pzrHeater: this.pzrHeater, pzrBleed: this.pzrBleed, tMod: this.tMod,
      sgLevel: this.sgLevel.slice(), qSg: (this.qSg || [0, 0, 0, 0]).slice(), feedValve: this.feedValve.slice(), feedPumps: this.feedPumps, feedFlow: this.feedFlow || 0,
      steamP: this.steamP, steamT: this.steamT, steamFlow: this.steamFlow, csdv: this.csdv, asdv: this.asdv,
      gv: this.gv, rpm: this.rpm, speedTarget: this.speedTarget, rpmRef: this.rpmRef, accel: this.accel, brk: this.brk, tgTripped: this.tgTripped, vacuum: this.vacuum, loadSet: this.loadSet, loadRef: this.loadRef, loadRate: this.loadRate,
      alarms: Object.assign({}, this.alarms), events: this.events.slice(-30)
    };
  };
  // 故障の仕組み (js/plants/faults.js。トラブル対応の故障注入。読み込まれていない画面では何もしない)
  if (global.PPSFaults) global.PPSFaults.install(Simulator.prototype, {
    channels: { pressure: ['htP'], tout: ['tOut'], pzr: ['pzrLevel'] },
    types: ['sensor', 'pump.trip', 'pump.degrade', 'feed.capacity', 'valve.feedStuck'],
    onInject: function (e) { if (e.type === 'pump.trip') { if (e.target === 'feed') this.setFeedPumps(this.feedPumps - 1); else this.pumpStop(e.target || 0); } },
    onClear: function (e) {  }
  });

  function createSimulator(icId) { var ic = INITIAL_CONDITIONS[icId || 'rated']; if (!ic) throw new Error('unknown ic: ' + icId); return new Simulator(ic); }
  var api = { createSimulator: createSimulator, PLANT_DEFINITION: DEF, INITIAL_CONDITIONS: INITIAL_CONDITIONS, Simulator: Simulator, BETA_TOTAL: BETA_TOTAL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.PowerPlantSimCANDU6 = api;
})(typeof window !== 'undefined' ? window : this);
