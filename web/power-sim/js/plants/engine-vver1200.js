/*
 * power-plant-sim / VVER-1200 engine (6号機)
 * 加圧水型炉 VVER-1200 (AES-2006, V-392M) 3212 MWt / 1200 MWe グロスの計算エンジン。
 * 純 JavaScript・依存なし。ブラウザ (window.PowerPlantSimVVER1200) と Node (module.exports) の両対応。
 * API は 4・5号機と同じ: createSimulator(ic) / command* / step(dt, timeScale) / getState()。
 *
 * 実機の数値 (出典: aemtech.ru WWER-1200, Wikipedia "VVER" V-392M 欄):
 *  - 熱出力 3212 MWt, 1200 MWe, 燃料集合体 163 体, 4 ループ, 横置き SG (PGV)
 *  - 1 次圧 16.2 MPa, 炉入口 298.2 ℃ / 出口 328.6 ℃, 主蒸気 7.0 MPa
 *  - 受動系: ハイドロアキュムレータ (HA), 受動熱除去 (PHRS)
 * 流量・制御棒群・ホウ酸価値・保護設定値は推定 (コメントに「推定」と書く)。資料メモ: power-sim/vver1200/資料メモ.md
 *
 * モデル水準: 一点炉動特性 (6 群) + Xe/I + 集中定数の熱水力。教育・検討用で、実機の運転訓練には使えない。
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
  // 遅発中性子 6 群 (U-235 熱核分裂, Keepin)。燃焼中期の Pu 寄与で β ≈ 0.0062 (推定)
  var BETA_GROUPS = [
    { beta: 0.000200, lambda: 0.0124 }, { beta: 0.001350, lambda: 0.0305 }, { beta: 0.001220, lambda: 0.111 },
    { beta: 0.002450, lambda: 0.301 }, { beta: 0.000710, lambda: 1.14 }, { beta: 0.000270, lambda: 3.01 }
  ];
  var BETA_TOTAL = 0; for (var bi = 0; bi < 6; bi++) BETA_TOTAL += BETA_GROUPS[bi].beta;
  var LAMBDA_PROMPT = 2.2e-5;   // 即発中性子世代時間 [s] (軽水炉の代表値)
  var PCM = 1e-5;
  // 反応度係数 (推定, 燃焼中期)
  var A_FUEL = -2.8 * PCM;      // ドップラー [/℃ 燃料平均]
  var A_MODT = -40 * PCM;       // 減速材温度 [/℃] (ホウ素濃度で変わる: 濃いほど浅い)
  var BORON_WORTH = 1600 * PCM; // 1 g/kg H3BO3 あたり (推定)
  // Xe-135 / I-135
  var L_I = 2.87e-5, L_XE = 2.09e-5, Y_I = 0.0639, Y_XE = 0.00237;
  var SIG_PHI = 6.0e-5;         // σa(Xe)×定格熱中性子束 [/s] (推定)
  var XE_EQ_PCM = 2700;         // 定格平衡 Xe [pcm] (推定)
  var DECAY_GROUPS = [   // 1〜3・7号機と同じ 5 群 (ANS 標準の曲線に合わせた値)
    { frac: 0.03049, lambda: 0.1274 }, { frac: 0.01896, lambda: 0.002995 }, { frac: 0.01205, lambda: 0.0001938 },
    { frac: 0.00427, lambda: 0.00001549 }, { frac: 0.00423, lambda: 0.000000806 }
  ];
  var DECAY_SUM = DECAY_GROUPS.reduce(function (s, g) { return s + g.frac; }, 0);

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

  function tsatPress(T) { return psat(T + 273.15); }

  // ---------------------------------------------------------- 定格
  var DEF = {
    id: 'vver1200', name: 'VVER-1200', thermalMW: 3212, electricMW: 1200, assemblies: 163, loops: 4,
    p1: 16.2, tIn: 298.2, tOut: 328.6, flow: 17600,                // MPa(abs), ℃, kg/s (流量は推定 86,000 m3/h)
    steamP: 7.0, steamFlowRated: 1790, feedT: 225,                 // 主蒸気流量・給水温度は推定
    pumpRpmRated: 1000,                                            // MCP-1391 (推定)
    rpmRated: 3000,                                                // K-1200-6.8/50 (推定)
    groups: 12, workGroup: 10, rodsPerGroup: [6, 6, 6, 6, 6, 12, 12, 12, 12, 12, 12, 19],   // 121 本 (群の内訳は推定)
    worthRods: 7500, worthGroup10: 600, boronRated: 4.0              // pcm, pcm, g/kg (推定)
  };
  var GROUP_WORTH = (function () { var w = [], i; for (i = 0; i < 12; i++) w.push(i === 9 ? DEF.worthGroup10 : (DEF.worthRods - DEF.worthGroup10) / 11); return w; })();

  var INITIAL_CONDITIONS = {
    rated: { id: 'rated', label: 'IC-01 定格運転 (Xe 平衡)', powerFrac: 1.0, tg: true },
    hotZero: { id: 'hotZero', label: 'IC-02 高温零出力 (Xe なし, 未臨界)', powerFrac: 1e-8, tg: false },
    cold: { id: 'cold', label: 'IC-03 冷態停止 (1 次系 60 ℃)', powerFrac: 0, tg: false }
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
    var d = DEF, n0 = ic.powerFrac, hot = ic.id !== 'cold', rated = ic.id === 'rated';
    this.def = d; this.ic = ic; this.t = 0; this.events = []; this.alarms = {}; this.byp = {}; BYP_DEF.forEach(function (d) { this.byp[d[0]] = false; }, this); this.syncOn = false; this.bypDp = 0; this.excPu = 0; this.su = { ref: 0, ct: 1, cps: 0, g: 0, mu: 0, x: [], y: [] };
    HP.init(this, [0.4, 0.75], ic.id === 'rated');   // 保持する出力は推定
    this.n = n0; this.period = 1e9; this.logRate = 0;
    this.C = BETA_GROUPS.map(function (g) { return g.beta / (g.lambda * LAMBDA_PROMPT) * n0; });
    this.decay = DECAY_GROUPS.map(function (g) { return g.frac * n0; });
    this.source = 1e-8;                                     // 中性子源: 定格の 1e-3 を掛けて使う。冷態の未臨界で約 1e-10 (計数率 約 10 cps。推定)
    var xeEq = (Y_I + Y_XE) / (L_XE + SIG_PHI); this.xeNorm = xeEq;
    this.I = rated ? Y_I / L_I : 0; this.Xe = rated ? xeEq : 0;
    // 制御棒: 位置 0 = 全挿入, 1 = 全引抜 (表示は % 引抜)
    this.rod = new Array(12).fill(rated ? 1 : 0); if (rated) this.rod[9] = 0.65;
    this.rodTarget = this.rod.slice(); this.rodSpeed = 0.02 * 100 / 350;   // 2 cm/s, 炉心高 3.5 m → 0.57%/s (推定)
    this.rodsUp = !hot ? false : rated; this.scram = !hot; this.azReason = hot ? null : '冷態';
    // ホウ素
    this.boron = rated ? 4.0 : (hot ? 7.5 : 16.0); this.boronTarget = this.boron; this.boronRate = 0;   // g/kg
    this.makeup = 'off';                                    // off / dilute / borate
    // APC (出力自動調整器) と PLC (出力制限)
    this.armOn = rated; this.armMode = 'T';                 // N = 中性子出力保持, T = 主蒸気圧保持
    this.powerSet = rated ? 1.0 : 1e-6; this.powerTarget = this.powerSet; this.rampRate = 0.0005;   // /s (3%/min, 推定)
    this.romLimit = 1.04; this.pz1 = false; this.pz2 = false; this.upz = false;
    // 1 次系
    this.pumpOn = hot ? [true, true, true, true] : [false, false, false, false];
    this.pumpRpm = this.pumpOn.map(function (o) { return o ? d.pumpRpmRated : 0; });
    this.rhrOn = !hot;                                      // 余熱除去 (PHRS とは別の能動系)
    this.tIn = rated ? d.tIn : (hot ? 291 : 60); this.tOut = rated ? d.tOut : this.tIn;
    this.tCool = (this.tIn + this.tOut) / 2; this.tCool0 = (d.tIn + d.tOut) / 2;
    this.tFuel = this.tCool + 620 * n0; this.tFuel0 = this.tCool0 + 620;
    this.p1 = hot ? d.p1 : 2.0;
    this.pzrLevel = rated ? 0.56 : (hot ? 0.45 : 0.45);     // 加圧器水位 (割合, 8.17 m 相当 ≈ 56%: 推定)
    this.pzrHeater = 0; this.pzrSpray = 0; this.pzrAuto = true; this.charging = 0; this.letdown = 0; this.pzrLvlAuto = true;
    this.ge = [1, 1, 1, 1];                                 // HA-1 ハイドロアキュムレータ 水量 (割合)
    this.geIso = !hot;                                      // 低圧では隔離
    // SG (横置き)・給水
    this.sgLevel = [0, 0, 0, 0];                            // 公称水位からの差 [m]
    this.feedPumps = hot ? 2 : 0; this.auxFeed = false; this.feedAuto = true;
    this.feedValve = [1, 1, 1, 1].map(function () { return rated ? 0.957 : 0.02; });
    this.steamP = rated ? d.steamP : (hot ? tsatPress(this.tIn - 6) : 0.1);
    this.steamFlow = rated ? d.steamFlowRated : 0; this.feedFlow = this.steamFlow;
    this.bruK = 0; this.bruKAuto = true; this.bruA = [0, 0, 0, 0]; this.bruAAuto = true;
    this.spot = false; this.spotFlow = 0;                   // 受動熱除去系 PHRS
    this.msiv = hot ? [true, true, true, true] : [false, false, false, false];  // MSIV (主蒸気隔離弁)。冷態は初期閉止
    // タービン発電機
    this.tgTripped = !ic.tg; this.gv = ic.tg ? 0.9911 : 0; this.gvTarget = this.gv;
    this.rpm = ic.tg ? d.rpmRated : 0; this.brk = !!ic.tg;
    this.loadSet = ic.tg ? 1200 : 0; this.loadRef = this.loadSet; this.loadRate = 3; this.elec = ic.tg ? 1200 : 0;
    this.speedTarget = ic.tg ? d.rpmRated : 0; this.rpmRef = this.rpm; this.accel = 5;
    this.vacuum = hot ? 96 : 0; this.cwOn = hot;
    this.loca = 0; this.rho = {}; this.rhoBias = 0;
    this.gcnBroken = [false, false, false, false]; this.fwpBroken = [false, false, false];
    if (this._pvInit) this._pvInit();
    this._balance();
    // 主蒸気: SG ごとの圧力 (隔離した SG は自分の圧力で動く)。steamP は主蒸気母管の圧力
    this.sgP = [this.steamP, this.steamP, this.steamP, this.steamP];
    this.spArm = hot;                                       // 主蒸気圧 低 EP: 5.5 MPa を超えると働く状態になり、停止中に下がると外れる (起動・冷却のための阻止。推定)
    this.feedT = hot && rated ? d.feedT : (hot ? 164 : 40); this.mkIso = false; this.trips = [];
    if (!rated) {                                           // 未臨界増倍のつり合いから始める
      var r0 = this._rodRho() + this._boronRho() + this._xeRho() + this._fbRho() + this.rhoBias; this.n = n0 = this.source * 1e-3 / -r0;
      this.C = BETA_GROUPS.map(function (g) { return g.beta / (g.lambda * LAMBDA_PROMPT) * n0; }); this.decay = DECAY_GROUPS.map(function (g) { return g.frac * n0; });
      this.powerTarget = this.powerSet;
    }
  }
  Simulator.prototype._rodRho = function () {
    var s = 0; for (var i = 0; i < 12; i++) s += GROUP_WORTH[i] * (1 - smoothstep(this.rod[i]));
    return -s * PCM;
  };
  Simulator.prototype._boronRho = function () { return -BORON_WORTH * this.boron; };
  Simulator.prototype._xeRho = function () { return -XE_EQ_PCM * PCM * this.Xe / this.xeNorm; };
  Simulator.prototype._fbRho = function () {
    var aMod = A_MODT * clamp(1 - this.boron / 14, 0.05, 1);   // ホウ素が濃いと減速材温度係数は浅くなる
    return A_FUEL * (this.tFuel - this.tFuel0) + aMod * (this.tCool - this.tCool0);
  };
  Simulator.prototype._balance = function () {
    // 余剰反応度: 定格でちょうど臨界になるように決める (燃焼度で決まる一定値)
    var saveB = this.boron, saveR = this.rod.slice(), sx = this.Xe, tf = this.tFuel, tc = this.tCool;
    this.boron = 4.0; this.rod = new Array(12).fill(1); this.rod[9] = 0.65; this.Xe = this.xeNorm; this.tFuel = this.tFuel0; this.tCool = this.tCool0;
    this.rhoBias = -(this._rodRho() + this._boronRho() + this._xeRho() + this._fbRho());
    this.boron = saveB; this.rod = saveR; this.Xe = sx; this.tFuel = tf; this.tCool = tc;
  };
  Simulator.prototype._event = function (code, msg) { this.events.push({ t: this.t, code: code, msg: msg }); if (this.events.length > 200) this.events.shift(); };

  /* インターロック(65-01): 使用/除外。除外すると保護が止めなくなり、結果は物理どおりに出る(1号機と同じ考え方。2026-12-30) */
  var BYP_DEF = [
    ['atrip', '自動 EP', '出力・圧力・水位 異常'],
    ['pz', '出力 自動低下', 'PP-1・APP'],
    ['rodblk', '制御棒 引抜阻止', 'PP-2・群の重なり'],
    ['gcn', 'MCP 起動阻止', '1次圧 低・出力運転中'],
    ['rhr', '余熱除去 投入阻止', '1次圧・温度 高'],
    ['msdp', 'MSIV 開 阻止', '前後差圧 大'],
    ['fp', '給水ポンプ 保護', '脱気器水位 低'],
    ['cp', '復水ポンプ 保護', 'ホットウェル水位 低'],
    ['vactrip', '真空 低 トリップ', '復水器真空 低'],
    ['tgreset', 'TG 復帰 阻止', '真空・油圧・SG 水位'],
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
  Simulator.prototype.rodMove = function (g, dir) {             // g: 0..11, dir: +1 引抜 / -1 挿入 / 0 停止
    if (this.scram) { this._event('ROD_BLOCK', 'EP 中は制御棒を動かせない'); return; }
    if (dir > 0 && this.pz2 && !this.byp.rodblk) { this._event('ROD_BLOCK', 'PP-2: 引抜阻止'); return; }
    if (dir > 0 && !this.byp.rodblk && g > 0 && g !== 9 && this.rod[g === 10 ? 8 : g - 1] < 0.5) { this._event('ROD_BLOCK', '第 ' + (g + 1) + ' 群: 前の群が 50% 未満 (重なり運転)'); return; }
    this.armOn = this.armOn && g !== 9 ? this.armOn : false;
    if (dir) this._rodAt = [g, this.rod[g], dir];
    this.rodTarget[g] = dir > 0 ? 1 : (dir < 0 ? 0 : this.rod[g]);
  };
  // 手を離した時: 短く押しただけでも、駆動の 1 段(2 cm)は動く
  Simulator.prototype.rodStop = function (g) {
    if (this.scram || (this.armOn && g === 9)) return;
    var x = this.rod[g], a = this._rodAt; if (!a || a[0] !== g) { this.rodTarget[g] = x; return; }
    this.rodTarget[g] = a[2] > 0 ? Math.min(1, Math.max(x, a[1] + 2 / 350)) : Math.max(0, Math.min(x, a[1] - 2 / 350)); this._rodAt = null;
  };
  Simulator.prototype.rodSeq = function (dir) {                 // 第 10 群以外を順に引抜 (起動手順)。0 で今の位置に止める
    if (!dir) { this._seq = 0; for (var k = 0; k < 12; k++) if (k !== 9 && !this.scram) this.rodTarget[k] = this.rod[k]; return; }
    if (this.scram) { this._event('ROD_BLOCK', 'EP 中は制御棒を動かせない'); return; }
    if (dir > 0 && this.pz2 && !this.byp.rodblk) { this._event('ROD_BLOCK', 'PP-2: 引抜阻止'); return; }
    this._seq = dir;
  };
  Simulator.prototype.setArm = function (on) { if (on && (this.scram || !this.rod.every(function (x, k) { return k === 9 || x > 0.99; }))) { this._event('ARM_BLOCK', 'APC は第 10 群以外の全群 引抜後'); return; } if (this.armOn && !on && !this.scram) this.rodTarget[9] = this.rod[9]; this.armOn = !!on; this._armI = 0; this._event('ARM', 'APC ' + (on ? '入 (' + this.armMode + ')' : '切')); };
  Simulator.prototype.setArmMode = function (m) { if (m === 'T' && !this.brk) { this._event('ARM_BLOCK', 'T モード (主蒸気圧保持) は並列後'); return; } this.armMode = m; this._armI = 0; if (m === 'T') this.loadRef = this.loadSet = clamp(this.elec, 0, 1200); this._event('ARM', 'APC モード ' + m); };
  Simulator.prototype.setPowerSet = function (f) { this.powerSet = clamp(f, 1e-7, 1.04); };
  Simulator.prototype.setRampRate = function (r) { this.rampRate = clamp(r, 0.00005, 0.003); };
  Simulator.prototype.setMakeup = function (m, rate) {           // 補給水系 (MU): 希釈 / ホウ酸注入
    this.mkIso = m === 'off';                                 // 停止を押すと補給の隔離弁も閉じる (弁の漏れによる希釈もここで止まる)
    this.makeup = m; this.boronRate = m === 'off' ? 0 : clamp(rate == null ? 0.0003 : rate, 0.00005, 0.002);   // g/kg/s (推定)
    this._event('MAKEUP', m === 'dilute' ? '希釈 開始' : (m === 'borate' ? 'ホウ酸注入 開始' : '補給 停止'));
  };
  Simulator.prototype.tripAZ = function (why) {
    if (this.scram) return; this.scram = true; this.azReason = why || '手動';
    for (var i = 0; i < 12; i++) this.rodTarget[i] = 0; this.armOn = false; this._seq = 0;
    this._event('AZ', 'EP (緊急停止): 制御棒 121 本 落下' + (why ? ' (' + why + ')' : ''));
    if (!this.tgTripped) this.tgTrip('原子炉停止');
  };
  Simulator.prototype.resetAZ = function () {
    if (!this.scram) return;
    if (this.rod.some(function (x) { return x > 0.01; })) { this._event('RESET_BLOCK', '制御棒が下限に着いていない'); return; }
    var c = this._azCause(); if (c || this.n > 1.04) { this._event('RESET_BLOCK', 'EP の条件が残っている' + (c ? ' (' + c.why + ')' : '')); return; }
    this.scram = false; this.azReason = null; this.trips = []; this.pz1 = false; this._event('AZ_RESET', 'EP 復帰');
  };
  Simulator.prototype.doUPZ = function (why) {                  // APP: 第 7 群を落として一気に約 50% へ (推定)
    if (this.upz || this.scram || (this.byp.pz && why !== '手動')) return; this.upz = true; this.upzDrop = true; this.rodTarget[6] = 0;   // 第 7 群が自重で落ちる
    this.powerSet = Math.min(this.powerSet, 0.5); this.powerTarget = Math.min(this.powerTarget, 0.5); if (this.armMode === 'T') this.armMode = 'N';
    this._event('UPZ', 'APP 作動: 第 7 群 落下 (' + why + ')');
  };
  Simulator.prototype.resetUPZ = function () { if (!this.upz) return; this.upz = false; this._event('UPZ_RESET', 'APP 復帰 (第 7 群は手動で引抜)'); };
  Simulator.prototype.pumpStart = function (i) {
    if (this.pumpOn[i]) return;
    if (this.gcnBroken && this.gcnBroken[i]) { this._event('PUMP_BLOCK', 'MCP-' + (i + 1) + ' 破損のため起動不可'); return; }
    if (!this.byp.gcn && this.p1 < 3.0) { this._event('PUMP_BLOCK', 'MCP-' + (i + 1) + ' 起動阻止 (1 次圧 低)'); return; }
    if (!this.byp.gcn && this.n > 0.05) { this._event('PUMP_BLOCK', 'MCP-' + (i + 1) + ' 出力運転中は起動できない'); return; }
    this.pumpOn[i] = true; this._event('PUMP_ON', 'MCP-' + (i + 1) + ' 起動');
  };
  Simulator.prototype.pumpStop = function (i) {
    if (!this.pumpOn[i]) return; this.pumpOn[i] = false; this._event('PUMP_OFF', 'MCP-' + (i + 1) + ' 停止');
    if (this.scram) return;
    if (this.pumpOn.filter(Boolean).length < 3 && (this.n > 0.75 || (this._gcnT != null && this.t - this._gcnT < 70))) { if (!this.byp.atrip) this._azWhy7(); return; }   // 75% 超からの 2 台停止 (70 秒以内) は EP (推定)
    if (this.n > 0.75) { this._gcnT = this.t; this.doUPZ('MCP 停止'); }
  };
  Simulator.prototype._azWhy7 = function () { this.tripAZ('MCP 2 台以上停止'); this.trips = [7]; };
  Simulator.prototype.setRhr = function (on) { if (on && this.p1 > 2.5 && !this.byp.rhr) { this._event('RHR_BLOCK', '1 次圧 2.5 MPa 以上では余熱除去系を入れられない (推定)'); return; } this.rhrOn = !!on; };
  Simulator.prototype.setPzrAuto = function (on) { this.pzrAuto = !!on; };
  Simulator.prototype.setPzrHeater = function (v) { this.pzrAuto = false; this.pzrHeater = clamp(v, 0, 1); };
  Simulator.prototype.setPzrSpray = function (v) { this.pzrAuto = false; this.pzrSpray = clamp(v, 0, 1); };
  Simulator.prototype.setPzrLvlAuto = function (on) { this.pzrLvlAuto = !!on; };
  Simulator.prototype.setCharging = function (v) { this.pzrLvlAuto = false; this.charging = clamp(v, 0, 1); };
  Simulator.prototype.setGeIso = function (on) {
    this.geIso = !!on;
    if (this.pv) for (var k = 1; k <= 4; k++) if (this.pv['ge' + k]) this.valveCmd('ge' + k, !on);   // 電動弁なので 15 秒かけて動く
  };
  // 主給水ポンプ 3 台。fwOn = 台ごとの指令、feedPumps = 運転台数 (読み書きすると、足す時は番号の小さい方から・減らす時は大きい方から)
  Object.defineProperty(Simulator.prototype, 'feedPumps', { configurable: true, get: function () { return this.fwOn ? this.fwOn.filter(Boolean).length : 0; }, set: function (k) {
    if (!this.fwOn) this.fwOn = [false, false, false]; var i, B = this.fwpBroken || [];
    for (i = 0; i < 3 && this.feedPumps < k; i++) if (!this.fwOn[i] && !B[i]) this.fwOn[i] = true;
    for (i = 2; i >= 0 && this.feedPumps > k; i--) this.fwOn[i] = false;
  } });
  Simulator.prototype.feedPump = function (i, on) {
    if (!(i >= 0 && i < 3) || on && this.fwpBroken && this.fwpBroken[i]) return;
    if (on && !this.byp.fp && this.aux && this.aux.daLevel < 0.5) { this._event('FW_BLOCK', '給水ポンプ 起動阻止 (脱気器 水位 低)'); return; }
    this.fwOn[i] = !!on;
  };
  Simulator.prototype.setFeedPumps = function (k) {
    var avail = 3 - (this.fwpBroken ? this.fwpBroken.filter(Boolean).length : 0);
    k = clamp(k | 0, 0, avail);
    if (k > this.feedPumps && !this.byp.fp && this.aux && this.aux.daLevel < 0.5) { this._event('FW_BLOCK', '給水ポンプ 起動阻止 (脱気器 水位 低)'); return; }
    this.feedPumps = k;
  };
  Simulator.prototype.setAuxFeed = function (on) { this.auxFeed = !!on; };
  Simulator.prototype.setFeedAuto = function (on) { this.feedAuto = !!on; };
  Simulator.prototype.setFeedValve = function (i, v) { this.feedAuto = false; this.feedValve[i] = clamp(v, 0, 1); };
  Simulator.prototype._bySet = function () { return DEF.steamP + (this.brk ? 0.3 : 0.1) + this.bypDp; };   // TBV の圧力設定。bypDp = 運転員が動かした分
  Simulator.prototype.setBruKAuto = function (on) { this.bruKAuto = !!on; };
  Simulator.prototype.setBruK = function (v) { this.bruKAuto = false; this.bruK = clamp(v, 0, 1); };
  Simulator.prototype.setBruAAuto = function (on) { this.bruAAuto = !!on; };
  Simulator.prototype.setBruA = function (i, v) { this.bruAAuto = false; this.bruA[i] = clamp(v, 0, 1); };
  Simulator.prototype.setSpot = function (on) { this.spot = !!on; this._event('SPOT', 'PHRS ' + (on ? '作動 (空冷熱交換器の弁 開)' : '停止')); };
  Simulator.prototype.setMsiv = function (i, open) {
    // 配管操作の弁と同じ 1 つ: 前後差圧などの阻止と動く時間も同じ (2026-12-25)
    if (this.pv && this.pv['bzok' + (i + 1)]) { var ng = this.valveCmd('bzok' + (i + 1), !!open); if (typeof ng === 'string') return ng; }
    else this.msiv[i] = !!open;
    this._event('MSIV', 'MSIV-' + (i + 1) + (open ? ' 開' : ' 閉'));
  };
  Simulator.prototype.setCW = function (on) { this.cwOn = !!on; };
  // 循環水の吐出弁の開き: 運転中のポンプの弁だけで見る。止まっているポンプの弁が閉じていても、通水は減らない (cwRun は復水器の盤が書く)
  Simulator.prototype._cwOpen = function () { var o = 0, r = 0; for (var k = 0; k < 4; k++) if (!this.cwRun || this.cwRun[k]) { r++; o += this.pvF('cwD' + (k + 1)); } return r ? o / r : 0; };
  Simulator.prototype.tgTrip = function (why) {
    if (this.tgTripped) return; this.tgTripped = true; this.gvTarget = 0; this.revT = 0; if (this.elec < 1) this.brk = false;
    this._event('TG_TRIP', 'タービントリップ' + (why ? ' (' + why + ')' : ''));
    if (this.bruKAuto && this.vacuum > 75) this.bruKQ = 0.5;   // 急開 (約 1 秒)
    if (!this.scram && this.n > 0.5) this.doUPZ('タービントリップ');
    if (this.armMode === 'T') this.armMode = 'N';
  };
  Simulator.prototype.tgReset = function () { if (!this.tgTripped) return; if (!this.byp.tgreset) { if (this.vacuum < 85) { this._event('TG_RESET_BLOCK', '真空 85 kPa 未満'); return; }
    if (this.aux && !this.aux.oilOk) { this._event('TG_RESET_BLOCK', '潤滑油圧 低'); return; } if (this.aux && !this.aux.ehcOk) { this._event('TG_RESET_BLOCK', '制御油圧 低'); return; }
    if (this.sgLevel.some(function (x) { return x > 0.7; })) { this._event('TG_RESET_BLOCK', 'SG 水位 高'); return; } }
    this.tgTripped = false; this.gvTarget = 0; this.speedTarget = 0; this.rpmRef = this.rpm; this._event('TG_RESET', 'タービン復帰'); };
  Simulator.prototype.setSpeedTarget = function (rpm) { if (this.tgTripped || this.brk) return; this.speedTarget = clamp(rpm, 0, DEF.rpmRated); };
  Simulator.prototype.setAccel = function (r) { this.accel = clamp(r, 0.5, 15); };
  Simulator.prototype.breaker = function (on) {
    var R = DEF.rpmRated;
    if (on) { if (this.brk) return; if (!this.syncOn && !this.byp.sync) { this._event('BRK_BLOCK', '同期検定器が切'); return; } if (!this.tgTripped && this.byp.sync && Math.abs(this.rpm - R) > 15) { this._badSync(); return; } if (this.tgTripped || Math.abs(this.rpm - R) > 15) { this._event('BRK_BLOCK', '同期条件 外れ (' + R + ' ±15 rpm)'); return; } this.brk = true; this.gvTarget = Math.max(this.gvTarget, 0.05); if (this.aux && !this.aux.avrOk) { this.brk = false; this._event('BRK_BLOCK', '励磁が入っていない'); return; } this.loadSet = Math.max(this.elec, 60); this.loadRef = this.loadSet; this._event('BRK', '遮断器 投入 (初負荷 5%)'); }
    else { if (this.brk) { this.rpmRef = this.speedTarget = R; this._se = 0; this.gvTarget = 0.013; if (this.bruKAuto && this.vacuum > 75) this.bruKQ = 0.5; if (!this.scram && this.n > 0.5) this.doUPZ('負荷遮断'); } this.brk = false; this._event('BRK', '遮断器 開放'); if (this.armMode === 'T') this.armMode = 'N'; }
  };
  Simulator.prototype.setLoad = function (mw) { this.loadSet = clamp(mw, 0, 1200); };
  Simulator.prototype.setLoadRate = function (r) { this.loadRate = clamp(r, 0.2, 20); };
  Simulator.prototype.setLoca = function (v) { this.loca = clamp(v, 0, 1); };

  // ---------------------------------------------------------- 計算
  Simulator.prototype._sub = function (h) {
    var d = DEF, i;
    if (this._pvStep) this._pvStep(h);
    // --- 出力目標
    if (this.powerSet > this.powerTarget) this.powerTarget = Math.min(this.powerSet, this.powerTarget + Math.min(Math.max(this.powerTarget, 1e-7) * h / 60, this.rampRate * h));
    else this.powerTarget = Math.max(this.powerSet, this.powerTarget - Math.max(this.powerTarget * h / 60, 0.003 * h));
    this.powerTarget = Math.min(this.powerTarget, this.romLimit); HP.step(this, h, this.tOut, 'loadRef'); if (this.armMode !== 'T') this.powerTarget = Math.min(this.powerTarget, HP.limit(this));
    // --- 制御棒: 起動の順送り (1〜9 群, 前の群 50% で次の群が動き出す)
    if (this._seq && !this.scram) {
      var SEQ = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11];          // 第 10 群 (作動群) 以外を順に (推定)
      for (var q = 0; q < SEQ.length; q++) {
        i = SEQ[q]; var prevOk = q === 0 || this.rod[SEQ[q - 1]] > 0.5;
        if (this._seq > 0) this.rodTarget[i] = prevOk ? 1 : this.rod[i];
        else if (q === SEQ.length - 1 || this.rod[SEQ[q + 1]] < 0.5) this.rodTarget[i] = 0;
      }
      if (this._seq > 0 && this.rod[11] > 0.999) { this._seq = 0; this._event('SEQ_END', '第 10 群以外 全引抜'); }
    }
    // APC: 第 10 群で出力 (N) か主蒸気圧 (T) を保つ (不感帯つき, 推定)
    if (this.armOn && !this.scram) {
      var e;
      if (this.armMode === 'T') e = (d.steamP - this.steamP) / d.steamP * 4;
      else e = clamp(Math.log(Math.max(this.n, 1e-9) / Math.max(this.powerTarget, 1e-9)), -1, 1) * -1;
      var inv = this.period > 0 && this.period < 1e8 ? 1 / this.period : (this.period < 0 && this.period > -1e8 ? 1 / this.period : 0);
      // 不感帯と戻り(外れたら動かし、近くまで戻ったら止める)。周期はろ過して使う。前は棒の刻みで出る即発跳躍を拾い、定格のままでも 1 秒ごとに出し入れし続けていた(2026-12-28)
      this._armP = (this._armP || 0) + (inv - (this._armP || 0)) * Math.min(1, h / 4);
      var u = e * 3 - this._armP * 25, dr = this._armD || 0;
      if (dr && u * dr < 0.015) dr = 0;
      if (!dr && Math.abs(u) > 0.05) dr = u > 0 ? 1 : -1;
      this._armD = dr; this.rodTarget[9] = clamp(this.rod[9] + dr * 0.05, 0.05, 1);
    } else this._armD = 0;
    // PP-1 (出力を下げる: 第 10 群挿入) / PP-2 (引抜阻止)  (推定)
    this.pz1 = !this.scram && !this.byp.pz && (this.n > 1.04 || this.p1 > 17.2 || (this.pumpOn.filter(Boolean).length < 4 && this.n > 0.67) || Math.max.apply(null, this.sgP) > 7.6);
    this._pz2T = this.n > 1.02 ? (this._pz2T || 0) + h : 0;   // 出力の揺れで点かないよう 5 秒続いた時だけ (推定)
    this._pz2L = this._pz2T > 5 || (this._pz2L && this.n > 1.01);   // 一度働いたら 101% を下回るまで続ける
    this.pz2 = !this.scram && (this.pz1 || this._pz2L || this.n > 1.035 || (this.logRate > 5 && this.n < 0.1));
    if (this.pz1) { this.rodTarget[9] = Math.min(this.rodTarget[9], Math.max(0, this.rod[9] - 0.05)); for (i = 0; i < 12; i++) if (this.rodTarget[i] > this.rod[i]) this.rodTarget[i] = this.rod[i]; }
    if (this.pz2 && !this.byp.rodblk) for (i = 0; i < 12; i++) if (this.rodTarget[i] > this.rod[i]) this.rodTarget[i] = this.rod[i];
    for (i = 0; i < 12; i++) {
      if (this.scram) { this.rod[i] = Math.max(0, this.rod[i] - h / 3.5); continue; }   // 落下 約 3.5 s (推定)
      if (i === 6 && this.upzDrop) { this.rod[6] = Math.max(0, this.rod[6] - h / 3.5); if (this.rod[6] === 0) this.upzDrop = false; continue; }
      this.rod[i] += clamp(this.rodTarget[i] - this.rod[i], -this.rodSpeed * h, this.rodSpeed * h);
    }
    // --- ホウ素 (補給水系 MU: ホウ酸注入弁 borV・純水希釈弁 dilV 連動)
    var dilF = this.pvF ? this.pvF('dilV') : 1;
    var borF = this.pvF ? this.pvF('borV') : 1;
    if (this.makeup === 'dilute') this.boron = Math.max(0, this.boron - this.boronRate * h * clamp(this.boron / 2, 0.05, 1) * dilF);
    else if (this.makeup === 'borate') this.boron = Math.min(40, this.boron + this.boronRate * h * borF);
    if (this._fhas && this._fhas('boron.dilution') && !this.mkIso && dilF > 0.05) this.boron = Math.max(0, this.boron - this._fsum('boron.dilution') / 3600 * h * dilF);   // 故障: 補給系からの希釈 [g/kg/h]
    if (this.geInj) this.boron += (16 - this.boron) * this.geInj * 0.02 * h;            // HA の水は 16 g/kg
    // --- 反応度
    var rR = this._rodRho(), rB = this._boronRho(), rX = this._xeRho(), rF = this._fbRho();
    var rho = rR + rB + rX + rF + this.rhoBias;
    this.rho = { rods: rR, boron: rB, xe: rX, fuel: A_FUEL * (this.tFuel - this.tFuel0), mod: rF - A_FUEL * (this.tFuel - this.tFuel0), bias: this.rhoBias, total: rho };
    var y = [this.n].concat(this.C), m = Math.max(1, Math.ceil(h / 0.02)), hh = h / m;
    for (var k = 0; k < m; k++) y = solveKineticsBE(y, rho, hh, this.source / LAMBDA_PROMPT * 1e-3);
    var nOld = this.n; this.n = Math.max(0, y[0]); this.C = y.slice(1);
    if (this.n > 1e-11 && nOld > 1e-11) { var dl = Math.log(this.n / nOld) / h; this.period = Math.abs(dl) > 1e-6 ? 1 / dl : 1e9; } else this.period = 1e9;
    var _ip = Math.abs(this.period) < 1e8 ? 1 / this.period : 0; this.ipM = (this.ipM || 0) + (_ip - (this.ipM || 0)) * (1 - Math.exp(-h / 2));   // 周期計・対数率計は時定数 2 秒のろ波を通して見せる(1 コマごとの差をそのまま出すと 0.38 ↔ 0.00 と往復する)。保護は this.period を見る
    this.logRate = this.period > 0 && this.period < 1e8 ? 100 / this.period : 0;
    this.I += (Y_I * this.n - L_I * this.I) * h;
    this.Xe += (Y_XE * this.n + L_I * this.I - L_XE * this.Xe - SIG_PHI * this.n * this.Xe) * h;
    var dec = 0; for (i = 0; i < 5; i++) { var g = DECAY_GROUPS[i]; this.decay[i] += (g.frac * this.n - this.decay[i]) * g.lambda * h; dec += this.decay[i]; }
    this.decayFrac = dec;
    var P = d.thermalMW * (this.n * (1 - DECAY_SUM) + dec);
    // --- 1 次系 (主ループ隔離弁 gzz1..4・MCP 締切保護・RHR 低圧過圧保護)
    if (!this.gcnBroken) this.gcnBroken = [false, false, false, false];
    var flow = 0, nOn = 0;
    for (i = 0; i < 4; i++) {
      this.pumpRpm[i] += ((this.pumpOn[i] && !this.gcnBroken[i] ? d.pumpRpmRated : 0) - this.pumpRpm[i]) * Math.min(1, h / (this.pumpOn[i] ? 8 : 25));
      var gzzF = this.pvF ? this.pvF('gzz' + (i + 1)) : 1;
      flow += this.pumpRpm[i] / d.pumpRpmRated / 4 * gzzF;
      if (this.pumpOn[i] && gzzF > 0.05) nOn++;
      if (PPV && PPV.stepPumpGuard) {
        (function (self, idx) {
          PPV.stepPumpGuard(self, 'gcn' + (idx + 1), h, {
            run: !!self.pumpOn[idx] && !self.gcnBroken[idx], suct: 1,
            disch: self.pvPos ? self.pvPos('gzz' + (idx + 1)) : 1,
            minFlow: 0, cavSec: 20, deadSec: 90, name: '1次主循環ポンプ MCP-' + (idx + 1),
            onBreak: function () { self.gcnBroken[idx] = true; self.pumpStop(idx); }
          });
        })(this, i);
      }
    }
    // 1 台止めた時も、流量は止めたポンプの回り下がりといっしょに 75 % まで減る(前はここで一瞬に 78 % へ切っていた。2026-12-29)
    flow *= 1 - (this._fsum ? this._fsum('pump.degrade') : 0);   // 故障: MCP の性能低下
    var rhrF = this.pvF ? this.pvF('rhrIn') * this.pvF('rhrOut') : 1;
    var rhrOpenNow = this.pvPos ? (this.pvPos('rhrIn') > 0.05 || this.pvPos('rhrOut') > 0.05) : false;
    this._rhrOver = !!(rhrOpenNow && this.p1 > 3.2);
    if (this._rhrOver) {
      if (this.pv.rhrIn && this.pv.rhrIn.t !== 0) { this.pv.rhrIn.t = 0; this._event('RHR_PROTECT', 'RHR 過圧保護: 1次圧 3.2 MPa 超過により RHR 隔離弁自動閉'); }
      if (this.pv.rhrOut && this.pv.rhrOut.t !== 0) this.pv.rhrOut.t = 0;
    }
    var nat = 0.05 * Math.sqrt(clamp((this.tOut - this.tIn) / 30, 0, 4));
    this.flowFrac = Math.max(flow, 0.03 * RF(this, 'rhrOn') * rhrF, nat);
    var cp = 5.7, mdot = this.flowFrac * d.flow;                                         // 15.7 MPa 310 ℃ 付近 kJ/kgK
    var G = d.thermalMW / 620;
    var qFC = G * (this.tFuel - this.tCool);
    this.thermalMW = qFC;                                    // 盤の熱出力 = 燃料から冷却材へ移る熱。中性子の出力より燃料の熱容量の分 (数秒) 遅れる
    this.tFuel += (P - qFC) / 18 * h;                                                    // UO2 約 87 t (時定数 ≈ 3.5 s)
    var Ccore = 25e3 * cp / 1e3;
    this.tCool += (qFC - mdot * cp * (this.tCool - this.tIn) * 2 / 1e3) / Ccore * h;
    var tsat1 = tsat(this.p1);
    this.tOut = Math.min(2 * this.tCool - this.tIn, tsat1);
    this.subcool = tsat1 - this.tOut;
    // MSIV 弁開度と msiv フラグを同期
    if (this.pv) for (i = 0; i < 4; i++) this.msiv[i] = this.pvPos('bzok' + (i + 1)) > 0.05;
    var tsS = this.sgP.map(function (p) { return tsat(Math.max(p, 0.11)); });
    var UA = d.thermalMW / ((d.tOut + d.tIn) / 2 - tsat(d.steamP)) * Math.pow(Math.max(this.flowFrac, 0.03), 0.35);
    var qSG = 0; this.qSg = [0, 0, 0, 0];
    for (i = 0; i < 4; i++) {
      var wet = clamp(1 + this.sgLevel[i] / 1.2, 0, 1.1);
      var q = Math.max(0, UA / 4 * wet * ((this.tOut + this.tIn) / 2 - tsS[i]));
      if (i === (this.sgtrSG || 0) && this.sgtrP != null && !this.msiv[i]) q = 0;     // 隔離した破損 SG は除熱しない (圧力は下の sgtrP で計算する)
      this.qSg[i] = q; qSG += q;
    }
    var Cloop = 230e3 * cp / 1e3;
    // 余熱除去: RHR 入口/出口弁開で熱交換する
    var rhrQ = RF(this, 'rhrOn') * Math.max(0, Math.min(1.5 * (this.tIn - 50), P + 11)) * rhrF;
    var qPump = 0; for (i = 0; i < 4; i++) qPump += 5 * Math.pow(this.pumpRpm[i] / d.pumpRpmRated, 3);   // MCP の入熱 1 台 約 5 MW (推定)。冷態からの昇温はこの熱で行う
    this.qPump = qPump;
    this.tIn += ((mdot * cp * (this.tOut - this.tIn)) / 1e3 - qSG - rhrQ + qPump + (this.n < 0.001 && nOn === 0 ? 0 : 0)) / Cloop * h + (qFC - (qFC)) * 0;
    // 冷却材の熱は SG と RHR で抜き、コアからの熱は tOut 経由で入る
    this.tIn = Math.max(this.tIn, 20);
    // 加圧器: 冷却材の膨張・収縮で水位が動き、ヒータ・スプレイ (元弁 pzrSpB) で圧力を保つ
    var tAvg = (this.tIn + this.tOut) / 2;
    var levelProg = 0.45 + 0.11 * clamp((tAvg - 291) / (this.tCool0 - 291), 0, 1);   // 零出力 45% → 定格 56% (推定)
    var dT = tAvg - (this._tAvgPrev == null ? tAvg : this._tAvgPrev); this._tAvgPrev = tAvg;
    var swell = dT * 0.01;
    if (this.pzrLvlAuto) this.charging = clamp(0.5 + (levelProg - this.pzrLevel) * 8, 0, 1);
    var inj = 0;
    var tubeV = this._fsum ? this._fsum('sgtr') : 0, bk = this.sgtrSG || 0, lkLvl = 0;
    this.sgtrKgS = 0;
    if (tubeV > 0) {
      if (this.sgtrP == null) this.sgtrP = this.steamP;
      if (this.msiv[bk]) this.sgtrP = this.steamP;
      else {
        var tgP = Math.max(tsatPress(tAvg), Math.min(this.steamP, tsatPress(tAvg))), dPk = tgP - this.sgtrP;
        this.sgtrP = Math.min(7.85, this.sgtrP + dPk * (1 - Math.exp(-h / (dPk > 0 ? 300 : 10800))));   // 保有水が多いので下がる側はゆっくり (3 時間, 推定)
      }
      this.sgtrKgS = tubeV * Math.sqrt(Math.max(0, this.p1 - this.sgtrP) / 9.2);
      this.sgtrKg = (this.sgtrKg || 0) + this.sgtrKgS * h;
      lkLvl = this.sgtrKgS / 47000 * h;                       // 加圧器 79 m3 × 約 600 kg/m3 = 47 t で水位 100% (推定)
      if (!this._sgtrMsg && this.sgtrKg > 300) { this._sgtrMsg = true; this._event('SG_RAD', 'SG-' + (bk + 1) + ' 主蒸気 放射能 高'); }
      if (!this._sgtrAtm && ((this.msiv[bk] ? this.steamP : this.sgtrP) > 7.8 || this.bruA[bk] > 0.01)) { this._sgtrAtm = true; this._event('SG_REL', 'SG-' + (bk + 1) + ' の蒸気を大気へ放出 (放射能を含む)'); }
      if (!this._sgtrFull && this.sgLevel[bk] > 1.9) { this._sgtrFull = true; this._event('SG_FULL', 'SG-' + (bk + 1) + ' 満水: 主蒸気管に水が入る'); }
    } else this.sgtrP = null;
    this.geInj = 0;
    if (this.p1 < 5.9) for (i = 0; i < 4; i++) {
      if (this.geIso && !(this.pv && this.pv['ge' + (i + 1)] && this.pv['ge' + (i + 1)].t != null)) continue;   // 閉まり切るまでは開きの分だけ入る
      var geF = this.pvF ? this.pvF('ge' + (i + 1)) : 1;
      if (this.ge[i] > 0 && geF > 0.05) { var gi = Math.min(this.ge[i], 0.01 * h * geF); this.ge[i] -= gi; inj += gi * 0.6; this.geInj += 0.25 * geF; }
    }
    if (this.pzrLevel > 0.5 && (this.subcool || 0) > 20) this._hpiHold = true;      // 水位とサブクールが戻ったら高圧注入を止め、どちらかが下がれば入れ直す (推定)
    else if (this.pzrLevel < 0.25 || (this.subcool || 0) < 10) this._hpiHold = false;
    var brk1 = this._fsum ? this._fsum('loca') : 0; this.locaKgS = brk1 > 0 ? brk1 * Math.sqrt(Math.max(0, this.p1 - 0.1) / 16.1) : 0;
    if (brk1 > 0) { this._locaOn = true; lkLvl += this.locaKgS / 47000 * h; }
    var hpiF = this.pvF ? this.pvF('hpiV') : 1;
    if (this.tCool > 150 && ((this.subcool || 0) < 10 && this.p1 < 10 || this.pzrLevel < 0.25)) this._hpiSig = true; else if (this._hpiHold || this.tCool < 140) this._hpiSig = false;
    this.hpi = !!this._hpiSig && this.p1 < 10 && this.tCool > 150 && !this._hpiHold && hpiF > 0.05 && !(this._fhas && this._fhas('sbo'));
    if (this.hpi) inj += 0.0015 * h * hpiF * Math.sqrt(clamp((7.9 - this.p1) / 3, 0, 1));
    this.pzrLevel = clamp(this.pzrLevel + swell + (this.charging - 0.5) * 0.0006 * h - this.loca * 0.02 * h + inj - lkLvl, 0, 1);
    if (this.pzrAuto) {
      var pe = this.p1 - d.p1;
      this.pzrHeater = clamp(-pe * 5 + 0.15, 0, 1); this.pzrSpray = clamp((pe - 0.1) * 3, 0, 1);
    }
    if (this.pzrLevel < 0.12) this.pzrHeater = 0;
    var spF = this.pvF ? this.pvF('pzrSpB') : 1;
    var hot = this.tCool > 200;
    if (!hot && this.pzrAuto) {
      var pCold = Math.min(d.p1, 3.5 + Math.max(0, this.tCool - 60) * 0.08);
      this.p1 = clamp(this.p1 + clamp(pCold - this.p1, -0.02 * h, 0.02 * h) - this.loca * 1.5 * h, 0.1, 19);
    }
    else {
      var dP = (this.pzrHeater * 0.012 - this.pzrSpray * 0.03 * spF - (this._fhas && this._fhas('sbo') ? 0.0002 : 0.002) + swell * 9 / Math.max(h, 1e-3) * h - this.loca * 1.5) * h;
      this.p1 = clamp(this.p1 + dP + (this.pzrLevel > 0.98 ? swell * 40 : 0), 0.1, 19);
      if (this.sgtrKgS > 0 || this._sgtrMsg || this._locaOn) { this.p1 = Math.max(0.1, this.p1 + (inj - lkLvl) * 9); if (this.pzrLevel < 0.02) this.p1 = Math.max(this.p1, tsatPress(this.tOut) * 0.98); }
      if (!hot) this.p1 = Math.max(this.p1, tsatPress(this.tOut + 25), 0.6);
      if (this.loca > 0 || (this._fhas && this._fhas('sbo'))) this.p1 = Math.max(this.p1, tsatPress(this.tOut) * 0.98);
    }
    var porvF = this.pvF ? this.pvF('porvB') : 1;
    this._prv = this.p1 > 18.0 && porvF > 0.05; if (this._prv) this.p1 -= 1.0 * porvF * h;                     // 加圧器 安全弁 (PSV PRZ) 18.0 MPa
    // --- 給水・蒸気 (FWP 1..3 吸込・吐出弁 + mfv + SG 給水隔離弁 fiv1..4 + MSIV 1..4 + PHRS 弁)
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
            name: '主給水ポンプ FWP-' + (idx + 1),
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
    var feedCap = feedCapBase * (this._fhas && this._fhas('feed.capacity') ? this._fv('feed.capacity') : 1) + 0.06 * RF(this, 'auxFeed');
    var hfg = 1505, steamGen = 0;
    this._ff = this._ff || [0, 0, 0, 0];
    for (i = 0; i < 4; i++) {
      if (this.feedAuto && !(this._fhas && this._fhas('valve.feedStuck'))) {
        var want = (this.steamFlow / d.steamFlowRated) - this.sgLevel[i] * 0.6;
        this.feedValve[i] = clamp(this.feedValve[i] + clamp(want / Math.max(feedCap, 0.01) - this.feedValve[i], -0.1 * h, 0.1 * h), 0, 1);
      }
      var fivF = this.pvF ? this.pvF('fiv' + (i + 1)) : 1;
      var ff = feedCap * this.feedValve[i] * d.steamFlowRated / 4 * fivF;
      var gen = this.qSg[i] * 1e3 / (hfg + (tsS[i] - this.feedT) * 4.9);
      this._ff[i] = ff; steamGen += gen; this._gen = this._gen || [0, 0, 0, 0]; this._gen[i] = gen;
      this.sgLevel[i] = clamp(this.sgLevel[i] + (ff - gen) / 22000 * h, -3, 2);        // 横置き SG は水量が多い (≈ 22 t/m, 推定)
    }
    if (this.sgtrKgS > 0) this.sgLevel[bk] = clamp(this.sgLevel[bk] + this.sgtrKgS / 22000 * h, -3, 2);   // 破損 SG に 1 次冷却材が入る
    this.feedFlow = this._ff[0] + this._ff[1] + this._ff[2] + this._ff[3];
    var msOpen = this.pvF ? (this.pvF('bzok1') + this.pvF('bzok2') + this.pvF('bzok3') + this.pvF('bzok4')) / 4 : (this.msiv.filter(Boolean).length / 4);
    var gvFlow = this.gv * d.steamFlowRated * Math.max(this.steamP, 0) / d.steamP * msOpen;
    if (this.bruKAuto) { var over = this.vacuum > 75 ? this.steamP - this._bySet() : -2;
      this.bruK = clamp(this.bruK + over * 0.5 * h, 0, 1); }
    if (this.bruKQ > 0) { this.bruK = Math.max(this.bruK, Math.min(this.bruKQ, this.bruK + 0.5 * h)); if (this.bruK >= this.bruKQ || !this.bruKAuto) this.bruKQ = 0; }
    var bruKFlow = this.bruK * 0.6 * d.steamFlowRated * Math.max(this.steamP, 0) / d.steamP * clamp((this.vacuum - 68) / 4, 0, 1) * msOpen;
    var nOpen = this.msiv.filter(Boolean).length, bruAFlow = 0, svFlow = 0, outI = [0, 0, 0, 0];
    var spotF = this.pvF ? this.pvF('spotV') : 1;
    this.spotFlow += ((this.spot ? 0.02 * d.steamFlowRated * clamp(this.steamP / 3, 0, 1) * spotF : 0) - this.spotFlow) * Math.min(1, h / 120);   // PHRS: 自然循環で約 2% (推定)
    for (i = 0; i < 4; i++) {
      if (this.bruAAuto) this.bruA[i] = clamp((this.sgP[i] - 7.35) * 2, 0, 1);
      var fa = this.bruA[i] * 0.03 * d.steamFlowRated * clamp(this.sgP[i] / 7.35, 0, 1.1), fs = this.sgP[i] > 7.85 ? (this.sgP[i] - 7.85) * 625 : 0;
      bruAFlow += fa; svFlow += fs; outI[i] = fa + fs + this.spotFlow / 4 * 0.3;
    }
    this._sv = svFlow > 0;
    this.condFlow = gvFlow + bruKFlow;
    this.drnFlow = PPV && PPV.drnFrac ? PPV.drnFrac(this, 'msDrn', d.steamP) * d.steamFlowRated : 0;   // 開いたドレン弁から抜ける蒸気 (戻らない)
    this.steamFlow = gvFlow + bruKFlow + bruAFlow + svFlow + this.spotFlow + this.drnFlow;
    this._dumpFlow = bruKFlow + bruAFlow + svFlow + this.spotFlow;
    var net = -gvFlow - bruKFlow - this.drnFlow, pSum = 0;
    for (i = 0; i < 4; i++) {
      if (this.msiv[i]) { net += this._gen[i] - outI[i]; pSum += this.sgP[i]; }
      else if (i === (this.sgtrSG || 0) && this.sgtrP != null) this.sgP[i] = this.sgtrP;
      else this.sgP[i] = Math.max(0.1, this.sgP[i] + (this._gen[i] - outI[i]) / 1400 * h);
    }
    if (nOpen) {
      var pa = pSum / nOpen, pm = Math.max(0.1, pa + net / (175 * nOpen) * h);
      for (i = 0; i < 4; i++) if (this.msiv[i]) this.sgP[i] = Math.max(0.1, pm + (this.sgP[i] - pa) * (1 - Math.min(1, h / 3)));
      this.steamP = pm;
    } else this.steamP += (0.1 - this.steamP) * Math.min(1, h / 600);
    if (this.spot) for (i = 0; i < 4; i++) this.sgLevel[i] = clamp(this.sgLevel[i] + this.spotFlow / 4 * 0.7 / 22000 * h, -3, 2);
    var tDA = this.aux ? (this.aux.daP > 0.12 ? tsat(this.aux.daP) : 60) : 164;
    this.feedT += (tDA + 61 * Math.pow(clamp(gvFlow / d.steamFlowRated, 0, 1), 0.6) - this.feedT) * Math.min(1, h / 90);
    this.steamT = tsat(this.steamP);
    if (PPV && PPV.stepWarm) {
      var pUp = Math.max(this.steamP, Math.max.apply(null, this.sgP));
      var msMain = this.pvPos ? (this.pvPos('bzok1') + this.pvPos('bzok2') + this.pvPos('bzok3') + this.pvPos('bzok4')) / 4 : 1;
      this._vvWarm = PPV.stepWarm(this, 'ms', h, {
        pUp: pUp, tSteam: tsat(Math.max(pUp, 0.11)),
        byp: this.pvPos ? this.pvPos('msByp') : 0, drn: this.pvPos ? this.pvPos('msDrn') : 0,
        main: msMain, name: '主蒸気母管'
      });
    }
    // --- タービン発電機
    this.gv += clamp(this.gvTarget - this.gv, -0.4 * h, 0.03 * h);
    var Pmech = gvFlow * 1206 / d.steamFlowRated * clamp(1 - 0.008 * (94 - this.vacuum), 0.5, 1), R = d.rpmRated;
    // タービントリップ: 主蒸気止め弁は 0.25 秒で閉じ、遮断器は蒸気が切れて逆電力になってから開く (2 秒: 推定。4号機と同じ。2026-12-30)
    if (this.tgTripped) { this.gv = Math.max(0, this.gv - 4 * h); if (this.brk) { this.revT = Pmech < 5 ? (this.revT || 0) + h : 0; if (this.revT > 2) { this.brk = false; this.revT = 0; this._event('BRK', '逆電力: 遮断器 開放'); } } }
    if (this.brk) {
      this.rpm = R; this.elec = Math.max(0, Pmech);
      if (!this.tgTripped) {
        if (this.armOn && this.armMode === 'T') {
          this.loadRef += HP.up(this, clamp(this.loadSet - this.loadRef, -this.loadRate * h, this.loadRate * h), h, 1200, 0.002);
          var pg = this.steamP - (d.steamP - 0.4);
          this.gvTarget = clamp(this.gvTarget + (pg < 0 ? pg * 0.05 : (this.loadRef - this.elec) / 1200 * 0.03) * h, 0, 1);
          if (pg < 0) this.loadRef = Math.min(this.loadRef, this.elec);
        } else { this.gvTarget = clamp(this.gvTarget + (this.steamP - d.steamP) * 0.15 * h, 0, 1); this.loadSet = this.loadRef = clamp(this.elec, 0, 1200); }
      }
    } else {
      this.elec = 0;
      // 慣性定数 約 5 秒 (全負荷で 300 rpm/s)、風損と軸受で 3000 rpm から止まるまで約 25 分 (4号機と同じ形: 推定)。前は慣性が小さすぎ、負荷遮断で 3500 rpm まで上がり、5 分で止まっていた (2026-12-30)
      this.rpm = clamp(this.rpm + (Pmech * 0.25 - (this.rpm > 0 ? this.rpm * 0.001 + 1 : 0)) * h, 0, 3500);
      if (!this.tgTripped) {
        this.rpmRef += clamp(this.speedTarget - this.rpmRef, -this.accel * h, this.accel * h);
        var se = this.rpmRef - this.rpm;
        this.gvTarget = clamp(this.gvTarget + se * 0.00008 * h + (se - (this._se || 0)) * 0.003, 0, 0.12); this._se = se;
        if (this.rpm > this.rpmRef + 15) this.gv = Math.max(this.gvTarget, this.gv - 4 * h);   // 負荷遮断の時の急閉 (4号機と同じ。2026-12-30)
      }
    }
    if (this.rpm > R * 1.11 && !this.tgTripped) this.tgTrip('過速度');
    // 復水器真空: 循環水吐出弁 cwD1..4 と真空破壊弁 vb
    var ax = this.aux, vT = 0;
    var cwF = this.pvF ? this._cwOpen() : 1;
    var vbOpen = this.pvPos ? this.pvPos('vb') > 0.1 : false;
    if (this.cwOn && !vbOpen && cwF > 0.05) {
      var cwEff = (ax ? (ax.cwN == null ? 4 : ax.cwN) / 4 : 1) * cwF;
      vT = ax ? clamp(97.2 - clamp(this.condFlow / d.steamFlowRated, 0, 1.3) * 2.2 / Math.max(cwEff, 0.35), 72, 97.5) - ax.airKPa : 96 * clamp(cwF * 1.1, 0.5, 1);
    }
    this.vacuum = clamp(this.vacuum + (vT - this.vacuum) * Math.min(1, h / (vbOpen ? 120 : (vT < this.vacuum && ax && ax.airKPa > 20 ? 15 : 60))), 0, 98);
    if (ax) {
      if (ax.daLevel < 0.3 && this.feedPumps > 0 && !this.byp.fp) { this.feedPumps = 0; this._event('FW_TRIP', '給水ポンプ 停止 (脱気器 水位 低)'); }
      if (!ax.oilOk && this.rpm > 300 && !this.tgTripped && !this.byp.lube) this.tgTrip('潤滑油圧 低');
      if (!ax.ehcOk && !this.tgTripped) this.tgTrip('制御油圧 低');
    }
    for (i = 0; i < 4; i++) if (this.sgLevel[i] > 0.7) {
      if (!this.tgTripped) this.tgTrip('SG 水位 高');
      if (this.feedAuto) this.feedValve[i] = Math.max(0, this.feedValve[i] - 0.1 * h);
    }
    if (this.vacuum < 70 && !this.tgTripped && !this.byp.vactrip) this.tgTrip('真空 低');
    this._protect(h);
  };

  // ---------------------------------------------------------- 保護 (EP: 2 out of 3, 設定値は推定)
  // EP の条件。k は 63-11 の信号の並び
  Simulator.prototype._azCause = function () {
    var nP = this.pumpOn.filter(Boolean).length, hi = Math.max.apply(null, this.sgP), t = [];
    if (this.n > 1.07) t.push([0, '中性子出力 高 (107%)']);
    if (this.logRate > 10 && this.n > 1e-6 && this.n < 0.1) t.push([1, '周期 短 (10 s)']);   // 周期保護は起動領域 (10% 未満) だけ (推定)
    if (this.p1 > 17.7) t.push([2, '1 次圧 高 (17.7 MPa)']);
    if (this.p1 < 14.7 && this.tCool > 260 && this.n > 0.75) t.push([3, '1 次圧 低 (14.7 MPa)']);
    if (this.p1 < 13.7 && this.tCool > 260) t.push([4, '1 次圧 低低 (13.7 MPa)']);
    if (this.pzrLevel < 0.2 && this.tCool > 200) t.push([5, '加圧器 水位 低']);
    if (this.subcool < 5 && this.tCool > 200) t.push([6, '炉出口 サブクール 低']);
    if ((nP < 3 && this.n > 0.75) || (nP < 2 && this.n > 0.05)) t.push([7, 'MCP 2 台以上停止']);   // 75% 超は 2 台停止、それ以下は残り 1 台以下 (推定)
    if (this.sgLevel.some(function (x) { return x < -0.8; }) && this.n > 0.02) t.push([8, 'SG 水位 低 (-0.8 m)']);
    if (this.steamP < 5.0 && this.tCool > 260 && this.spArm) t.push([9, '主蒸気圧 低 (5.0 MPa)']);
    if (hi > 8.0) t.push([10, '主蒸気圧 高 (8.0 MPa)']);
    return t.length ? { why: t[0][1], keys: t.map(function (x) { return x[0]; }) } : null;
  };
  Simulator.prototype._protect = function (h) {
    var self = this, ind = function (c, v) { return self._fsens && self._fsens[c] && self._fInd ? self._fInd(c, v) : v; };
    var a = this.alarms = {}, p1i = ind('pressure', this.p1), lvi = ind('pzr', this.pzrLevel), hi = Math.max.apply(null, this.sgP);
    a.N_HI = this.n > 1.04; a.PERIOD = this.logRate > 5 && this.n < 0.1;
    a.P1_HI = p1i > 16.8; a.P1_LO = p1i < 15.2 && this.tCool > 260;
    a.PZR_LVL_HI = lvi > 0.8; a.PZR_LVL_LO = lvi < 0.3 && this.tCool > 200;
    a.SUBCOOL_LO = this.subcool < 10 && this.tCool > 200;
    a.FLOW_LO = this.flowFrac < 0.9 && this.n > 0.1;
    a.SG_LVL_LO = this.sgLevel.some(function (x) { return x < -0.4; }); a.SG_LVL_HI = this.sgLevel.some(function (x) { return x > 0.5; });
    a.STEAM_P_HI = hi > 7.3; a.STEAM_P_LO = this.steamP < 6.3 && this.brk;
    a.PRV = !!this._prv; a.SV = !!this._sv; a.BRU_A = this.bruA.some(function (x) { return x > 0.01; }); a.BRU_K = this.bruK > 0.01;
    a.PZ1 = this.pz1; a.PZ2 = this.pz2; a.UPZ = this.upz; a.AZ = this.scram;
    a.TG_TRIP = this.tgTripped; a.VAC_LO = this.vacuum < 85 && (this.rpm > 100 || this.condFlow > 50);
    a.BORON_LO = this.boron < 0.5 && this.n > 0.01; a.HPI = !!this.hpi; a.GE = this.ge.some(function (x) { return x < 0.99; }); a.SPOT = this.spot;
    a.GR10_LO = this.rod[9] < 0.15 && this.armOn;
    a.RHR_OVERPRESS = !!this._rhrOver;
    if (this.pvAlarmMap) this.pvAlarmMap(a);
    a.MS_THERM = !!(this._vvWarm && this._vvWarm.therm);
    a.WATER_HAMMER = !!(this._vvWarm && this._vvWarm.hammer > 0.2);
    a.GCN_DAMAGE = !!(this.gcnBroken && this.gcnBroken.some(Boolean));
    a.FWP_DAMAGE = !!(this.fwpBroken && this.fwpBroken.some(Boolean));
    if (this.steamP > 5.5) this.spArm = true; else if (this.scram && this.steamP < 4.9) this.spArm = false;
    if (this.scram) return;
    var c = this._azCause();
    if (c && !this.byp.atrip) { this.tripAZ(c.why); this.trips = c.keys; }
    if (!this.upz && this.n > 0.75 && this.feedPumps < 2 && this.brk) this.doUPZ('給水ポンプ 停止');
  };

  Simulator.prototype.step = function (dtReal, timeScale) {
    var dt = dtReal * (timeScale == null ? 1 : timeScale);
    var m = Math.max(1, Math.ceil(dt / 0.1)), h = dt / m;
    for (var i = 0; i < m; i++) { this._sub(h); this.t += h; }
    return this.getState();
  };
  Simulator.prototype.holdRelease = function () { HP.release(this); };
  Simulator.prototype.getState = function () {
    var r = this.rho, pc = function (x) { return (x || 0) / PCM; };
    return {
      t: this.t, powerFrac: this.n, thermalMW: this.thermalMW || 0, elecMW: this.elec, decayFrac: this.decayFrac || 0, period: Math.abs(this.ipM || 0) > 1e-4 ? 1 / this.ipM : 1e9, logRate: this.ipM > 1e-4 ? 100 * this.ipM : 0,
      rhoPcm: { rods: pc(r.rods), boron: pc(r.boron), xe: pc(r.xe), fuel: pc(r.fuel), mod: pc(r.mod), total: pc(r.total) },
      xeRel: this.Xe / this.xeNorm, iRel: this.I / (Y_I / L_I),
      rod: this.rod.slice(), rodTarget: this.rodTarget.slice(), scram: this.scram, azReason: this.azReason, pz1: this.pz1, pz2: this.pz2, upz: this.upz,
      boron: this.boron, makeup: this.makeup, boronRate: this.boronRate,
      armOn: this.armOn, armMode: this.armMode, powerSet: this.powerSet, powerTarget: this.powerTarget, rampRate: this.rampRate,
      flowFrac: this.flowFrac || 0, pumpOn: this.pumpOn.slice(), pumpRpm: this.pumpRpm.slice(), rhrOn: this.rhrOn,
      tIn: this.tIn, tOut: this.tOut, tCool: this.tCool, tFuel: this.tFuel, subcool: this.subcool || 0, p1: this.p1,
      pzrLevel: this.pzrLevel, pzrHeater: this.pzrHeater, pzrSpray: this.pzrSpray, pzrAuto: this.pzrAuto, charging: this.charging, pzrLvlAuto: this.pzrLvlAuto,
      locaKgS: this.locaKgS || 0, trips: this.trips.slice(), sgP: this.sgP.slice(), spArm: this.spArm, mkIso: this.mkIso, feedT: this.feedT, condFlow: this.condFlow || 0,
      ge: this.ge.slice(), geIso: this.geIso, hpi: !!this.hpi, loca: this.loca, sgtrKgS: this.sgtrKgS || 0, sgtrKg: this.sgtrKg || 0, sgtrSG: this.sgtrSG || 0, sgtrP: this.sgtrP == null ? this.steamP : this.sgtrP, sgtrRel: !!this._sgtrAtm,
      sgLevel: this.sgLevel.slice(), qSg: (this.qSg || [0, 0, 0, 0]).slice(), feedValve: this.feedValve.slice(), feedPumps: this.feedPumps, fwOn: this.fwOn.slice(), auxFeed: this.auxFeed, feedAuto: this.feedAuto, feedFlow: this.feedFlow || 0,
      steamP: this.steamP, steamT: this.steamT, steamFlow: this.steamFlow, bruK: this.bruK, bruKAuto: this.bruKAuto, bruA: this.bruA.slice(), bruAAuto: this.bruAAuto, spot: this.spot, spotFlow: this.spotFlow, msiv: this.msiv.slice(),
      gv: this.gv, rpm: this.rpm, speedTarget: this.speedTarget, rpmRef: this.rpmRef, accel: this.accel, brk: this.brk, tgTripped: this.tgTripped, vacuum: this.vacuum, cwOn: this.cwOn,
      loadSet: this.loadSet, loadRef: this.loadRef, loadRate: this.loadRate,
      pv: this.pvSnap ? this.pvSnap() : {},
      alarms: Object.assign({}, this.alarms), events: this.events.slice(-30)
    };
  };

  // 配管操作の盤の弁 (6号機 VVER-1200: RHR 過圧阻止 >3.0MPa/180℃・MSIV 主蒸気暖管差圧阻止・MCP/FWP 保護・PHRS 受動熱除去)
  if (PPV) {
    var vvMsDp = function () {
      var w = this._pw && this._pw.ms;
      if (w) return w.dp;
      var pUp = this.sgP ? Math.max.apply(null, this.sgP) : this.steamP;
      return (this.pvPos('bzok1') + this.pvPos('bzok2') + this.pvPos('bzok3') + this.pvPos('bzok4')) < 0.1 ? Math.max(0, pUp - 0.1) : 0;
    };
    var vvRhrLock = function (open) {
      if (open && !this.byp.rhr && (this.p1 > 3.0 || this.tOut > 180)) {
        return 'RHR 隔離弁: 過圧保護阻止 (1次圧 ' + this.p1.toFixed(2) + ' MPa / ' + this.tOut.toFixed(0) + '℃ > 3.00 MPa・180℃)';
      }
      return null;
    };
    var vvBzokLock = function (open) {
      var pUp = this.sgP ? Math.max.apply(null, this.sgP) : this.steamP;
      if (open && !this.byp.msdp && pUp > 1.0 && vvMsDp.call(this) > 0.5) {
        return 'MSIV: 前後差圧過大 (' + vvMsDp.call(this).toFixed(2) + ' MPa > 0.50 MPa) — 暖管バイパス弁で均圧要';
      }
      return null;
    };
    var vvSpec = {
      pzrSpB: { open: 15, close: 15, cold: 0, pwr: 'AC', label: '加圧器スプレイ 元弁' },
      porvB: { open: 15, close: 15, def: 1, cold: 1, pwr: 'DC', label: 'PSV PRZ 逃し元弁' },
      borV: { open: 10, close: 10, cold: 0, pwr: 'AC', label: 'ホウ酸注入弁' },
      dilV: { open: 10, close: 10, cold: 0, pwr: 'AC', label: '純水希釈弁' },
      rhrIn: { open: 20, close: 20, def: 0, cold: 1, pwr: 'AC', label: 'RHR 入口隔離弁', lock: vvRhrLock },
      rhrOut: { open: 20, close: 20, def: 0, cold: 1, pwr: 'AC', label: 'RHR 出口隔離弁', lock: vvRhrLock },
      hpiV: { open: 10, close: 10, def: 1, cold: 1, pwr: 'DC', label: '高圧注入 HPI 隔離弁' },
      spotV: { open: 15, close: 15, def: 1, cold: 1, pwr: 'DC', label: 'PHRS 受動熱除去弁' },
      msByp: { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: '主蒸気 暖管バイパス弁', dp: vvMsDp },
      msDrn: { open: 10, close: 10, def: 0, cold: 0, pwr: 'AC', label: '主蒸気管 ドレン弁' },
      fwVent: { open: 10, close: 10, def: 0, cold: 0, pwr: 'AC', label: '給水母管 ベント弁' },
      mfv: { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: 'FWP ミニマムフロー弁' },
      vb: { open: 8, close: 8, def: 0, cold: 1, pwr: 'IA', fail: 1, label: '復水器 真空破壊弁' }
    };
    for (var vk = 1; vk <= 4; vk++) (function (k) {
      vvSpec['gzz' + k] = { open: 45, close: 30, cold: 0, pwr: 'AC', label: '主ループ ' + k + ' 隔離弁 MGV' };
      vvSpec['ge' + k] = { open: 15, close: 15, cold: 0, pwr: 'DC', label: '蓄圧注入 HA-' + k + ' 隔離弁' };
      vvSpec['bzok' + k] = { open: 30, close: 5, cold: 0, pwr: 'IA', fail: 0, label: '主蒸気隔離弁 MSIV-' + k, dp: vvMsDp, lock: vvBzokLock };
      vvSpec['fiv' + k] = { open: 25, close: 8, cold: 0, pwr: 'AC', label: 'SG-' + k + ' 給水隔離弁' };
      vvSpec['cwD' + k] = { open: 35, close: 35, cold: 0, pwr: 'AC', label: '循環水 CW-' + k + ' 吐出弁' };
    })(vk);
    for (var fk = 1; fk <= 3; fk++) (function (k) {
      vvSpec['fwpS' + k] = { open: 25, close: 25, cold: 0, pwr: 'AC', label: 'FWP-' + k + ' 吸込弁' };
      vvSpec['fwpD' + k] = { open: 20, close: 20, cold: 0, pwr: 'AC', label: 'FWP-' + k + ' 吐出弁' };
      vvSpec['cpD' + k] = { open: 20, close: 20, cold: 0, pwr: 'AC', label: '復水ポンプ CP-' + k + ' 吐出弁' };
    })(fk);
    PPV.install(Simulator.prototype, vvSpec, {
      maint: true,
      acLost: function () { return !!(this.acLost || (this._fhas && this._fhas('sbo'))); },
      dcLost: function () { return !!this.dcLost; },
      iaLost: function () { return !!this.iaLost; }
    });
  }

  // 故障の仕組み (js/plants/faults.js。トラブル対応の故障注入。読み込まれていない画面では何もしない)
  if (global.PPSFaults) global.PPSFaults.install(Simulator.prototype, {
    channels: { pressure: ['p1'], tout: ['tOut'], pzr: ['pzrLevel'] },
    types: ['sensor', 'pump.trip', 'pump.degrade', 'feed.capacity', 'valve.feedStuck', 'boron.dilution', 'sgtr', 'loca', 'ia.leak', 'ia.comp', 'valve.actuator', 'valve.leak', 'check.stuck', 'valve.sticky', 'valve.stuck'],
    onInject: function (e) { if (e.type === 'sgtr') { this.sgtrSG = clamp(e.target | 0, 0, 3); this.sgtrP = null; this.sgtrKg = 0; this._sgtrMsg = this._sgtrAtm = this._sgtrFull = false; } if (e.type === 'loca') { this._locaOn = false; this._event('LOCA', '1 次冷却材 漏えい: 格納容器 放射線・湿度 高'); } if (e.type === 'pump.trip') { if (e.target === 'feed') this.setFeedPumps(this.feedPumps - 1); else this.pumpStop(e.target || 0); } },
    onClear: function (e) {  }
  });

  function createSimulator(icId) { var ic = INITIAL_CONDITIONS[icId || 'rated']; if (!ic) throw new Error('unknown ic: ' + icId); return new Simulator(ic); }
  // 数でない設定値 (NaN・無限大) は受け付けない。1 度でも入ると計算の全部が NaN になり、戻せない
  Object.keys(Simulator.prototype).forEach(function (k) {
    var f = Simulator.prototype[k]; if (!/^set|Speed$|^feedPumps$/.test(k) || typeof f !== 'function') return;
    Simulator.prototype[k] = function () { for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'number' && !isFinite(arguments[i])) return false; return f.apply(this, arguments); };
  });

  var api = { createSimulator: createSimulator, PLANT_DEFINITION: DEF, BYP_DEF: BYP_DEF, INITIAL_CONDITIONS: INITIAL_CONDITIONS, Simulator: Simulator, BETA_TOTAL: BETA_TOTAL, GROUP_WORTH: GROUP_WORTH };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.PowerPlantSimVVER1200 = api;
})(typeof window !== 'undefined' ? window : this);
