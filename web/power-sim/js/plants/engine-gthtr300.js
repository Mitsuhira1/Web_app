/*
 * power-plant-sim / GTHTR300 engine (7号機)
 * 高温ガス炉ガスタービン発電 GTHTR300 (600 MWt, 原子炉出口 850 ℃ 型, 約 275 MWe) の計算エンジン。
 * 純 JavaScript・依存なし。ブラウザ (window.PowerPlantSimGTHTR) と Node (module.exports) の両対応。
 * API は 4〜6号機と同じ: createSimulator(ic) / command* / step(dt, timeScale) / getState()。
 *
 * 実機の数値 (出典: Yan, MIT 講演資料 "HTGR Brayton Cycle"; JAEA ガスタービン発電システム):
 *  - 600 MWt, 冷却材ヘリウム 7 MPa, 原子炉出口 850〜950 ℃ (本機は 850 ℃ 型)
 *  - 単軸ガスタービン (タービン 6 段・圧縮機 20 段, 非中間冷却) 3600 rpm, 圧力比 約 2
 *  - 再生熱交換器 温度効率 95%, 前置冷却器 (乾式空冷), 圧縮機入口 28 ℃
 *  - 制御: 制御棒 = 原子炉出口温度, インベントリ = 負荷追従, バイパス = 再生器温度・過速度
 * ヘリウム流量・反応度係数・保護設定値などは推定 (コメントに「推定」と書く)。資料メモ: power-sim/gthtr300/資料メモ.md
 *
 * モデル水準: 一点炉動特性 (6 群) + Xe/I + 黒鉛炉心の集中熱容量 + ブレイトンサイクルの準定常計算。教育・検討用。
 */
(function (global) {
  'use strict';
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)
  var HP = typeof module !== 'undefined' && module.exports ? require('./holdpoint.js') : global.PPSHold;   // 起動の保持点
  var PPV = typeof module !== 'undefined' && module.exports ? require('./pipe-valves.js') : global.PPValves;
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smoothstep(x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }

  // ---------------------------------------------------------- 炉物理
  var BETA_GROUPS = [
    { beta: 0.000215, lambda: 0.0124 }, { beta: 0.001424, lambda: 0.0305 }, { beta: 0.001274, lambda: 0.111 },
    { beta: 0.002568, lambda: 0.301 }, { beta: 0.000748, lambda: 1.14 }, { beta: 0.000273, lambda: 3.01 }
  ];
  var BETA_TOTAL = 0; for (var bi = 0; bi < 6; bi++) BETA_TOTAL += BETA_GROUPS[bi].beta;
  var LAMBDA_PROMPT = 0.8e-3;   // 黒鉛減速は長い (推定)
  var PCM = 1e-5;
  var A_FUEL = -3.5 * PCM;      // 燃料 (ドップラー) [/℃]
  var A_MOD = -2.5 * PCM;       // 黒鉛 [/℃] (推定)
  var L_I = 2.87e-5, L_XE = 2.09e-5, Y_I = 0.0639, Y_XE = 0.00237;
  var SIG_PHI = 2.0e-5;         // 出力密度が低いので Xe 燃焼は小さい (推定)
  var XE_EQ_PCM = 2200;
  // 崩壊熱: 合計 0.070。2・4号機と同じ、ANS-5.1 に合わせた 5 群 (2026-12-23。前の値は 1 日後で約 2 倍あった)
  var DECAY_GROUPS = [
    { frac: 0.03049, lambda: 0.1274 }, { frac: 0.01896, lambda: 0.002995 }, { frac: 0.01205, lambda: 0.0001938 },
    { frac: 0.00427, lambda: 0.00001549 }, { frac: 0.00423, lambda: 0.000000806 }
  ];
  var CP = 5.193;               // ヘリウム kJ/kgK
  var KAP = 0.4;                // (γ-1)/γ

  var DEF = {
    id: 'gthtr300', name: 'GTHTR300', thermalMW: 600, electricMW: 275,
    p: 7.0, tOut: 850, tIn: 589.6, flow: 443.7,                       // MPa, ℃, kg/s (流量は熱収支から推定)
    pr: 1.9, etaT: 0.928, etaC: 0.905, recup: 0.95, tCompIn: 28, rpmRated: 3600,
    rods: 30, worthRods: 18000, worthIn: 0.65, worthRSS: 6000      // 制御棒対数・反応度 pcm (推定: 冷態 Xe なしの全挿入で約 7,500 pcm の停止余裕。反射体側を抜き切っても、炉心側だけで未臨界)
  };
  var INITIAL_CONDITIONS = {
    rated: { id: 'rated', label: 'IC-01 定格運転 (Xe 平衡)', powerFrac: 1.0, tg: true },
    hotStandby: { id: 'hotStandby', label: 'IC-02 高温待機 (ガスタービン 停止, 未臨界)', powerFrac: 1e-8, tg: false },
    cold: { id: 'cold', label: 'IC-03 冷態停止 (停止時冷却系)', powerFrac: 0, tg: false }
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
    this.def = d; this.ic = ic; this.t = 0; this.events = []; this.alarms = {}; this.byp = {}; BYP_DEF.forEach(function (d) { this.byp[d[0]] = false; }, this); this.syncOn = false; this.excPu = 0; this.su = { ref: 0, ct: 1, cps: 0, g: 0, mu: 0, x: [], y: [] };
    HP.init(this, [0.5, 0.75], ic.id === 'rated');   // 保持する出力は推定
    this.n = n0; this.period = 1e9; this.logRate = 0;
    this.C = BETA_GROUPS.map(function (g) { return g.beta / (g.lambda * LAMBDA_PROMPT) * n0; });
    this.decay = DECAY_GROUPS.map(function (g) { return g.frac * n0; });
    this.source = 5e-7;   // 中性子源: 全挿入の未臨界で定格の約 10^-8 (起動領域の計数率 約 10 cps。推定)
    var xeEq = (Y_I + Y_XE) / (L_XE + SIG_PHI); this.xeNorm = xeEq;
    this.I = rated ? Y_I / L_I : 0; this.Xe = rated ? xeEq : 0;
    // 制御棒 (挿入率 0〜1)。炉心側 (内側) と反射体側 (外側) の 2 群 + 後備停止系 RSS
    this.rodIn = rated ? 0.30 : 1; this.rodOut = rated ? 0 : 1; this.rodTarget = [this.rodIn, this.rodOut];
    this.rodAuto = rated; this.scram = !rated; this.scramReason = rated ? null : '停止中'; this.rss = 0; this.rssTripped = false;
    this.tOutSet = d.tOut;
    // 炉心 (黒鉛ブロック) と燃料
    this.tGraph = rated ? 950 : (hot ? 450 : 50);
    this.tFuel = rated ? 1050 : this.tGraph;
    this.tFuel0 = 1050; this.tGraph0 = 950;
    this.tCoreIn = rated ? d.tIn : this.tGraph; this.tCoreOut = rated ? d.tOut : this.tGraph;
    // ヘリウム インベントリ (定格を 1)。貯蔵タンクと出し入れ
    this.inv = hot ? 1 : 0.15; this.invTarget = rated ? 1 : (hot ? 0.4 : 0.15); this.tank = 1.5 - this.inv; this.invAuto = true;
    if (ic.id === 'hotStandby') { this.inv = 0.4; this.tank = 1.1; }
    this.bypass = rated ? 0.0097 : 0; this.bypassAuto = true;          // 圧縮機出口 → 前置冷却器入口
    this.fanOn = [hot, hot, hot, hot]; this.tAmb = 20; this.tCompIn = hot ? d.tCompIn : 30;
    this.scs = !hot; this.vcs = true;                 // 停止時冷却系, 炉容器冷却系 (受動, 常時)
    // ガスタービン発電機
    this.rpm = rated ? d.rpmRated : 0; this.sfc = false; this.tgTripped = !rated && ic.id !== 'hotStandby'; this.brk = rated;   // 高温待機はガスタービンを止めて炉心の熱を保つ (回すと冷えるため)
    this.loadSet = rated ? 275 : 0; this.loadRef = this.loadSet; this.loadRate = 1.0; this.elec = rated ? 275 : 0;
    this.flow = rated ? d.flow : 0; this.wT = 0; this.wC = 0; this.nDem = n0; this.nDemI = 0;
    this.invProg = this.inv; this.tRecF = this.tCoreIn; this.sfcLim = 1; this.trips = []; this.tripLatch = [];
    this.p = 7.0 * this.inv; this.rho = {}; this.rhoBias = 0; this._balance();
    if (!rated) {   // 未臨界増倍のつり合いから始める
      var r0 = this._rodRho() + this._xeRho() + this._fbRho() + this.rhoBias; this.n = this.source * 1e-3 / -r0; n0 = this.n;
      this.C = BETA_GROUPS.map(function (g) { return g.beta / (g.lambda * LAMBDA_PROMPT) * n0; }); this.decay = DECAY_GROUPS.map(function (g) { return g.frac * n0; });
    }
    this._scsRev = false;
    if (this._pvInit) this._pvInit();
  }
  Simulator.prototype._pT = function () { return this.thermalMW != null ? this.thermalMW / DEF.thermalMW : this.n; };
  Simulator.prototype._nFF = function () { var m = this.flowCore != null ? this.flowCore : this.flow; return clamp(m * CP * (this.tOutSet - this.tCoreIn) / 1e3 / DEF.thermalMW, 0, 1); };
  Simulator.prototype._rodRho = function () { return -(DEF.worthRods * (DEF.worthIn * smoothstep(this.rodIn) + (1 - DEF.worthIn) * smoothstep(this.rodOut)) + DEF.worthRSS * this.rss) * PCM; };
  Simulator.prototype._xeRho = function () { return -XE_EQ_PCM * PCM * this.Xe / this.xeNorm; };
  Simulator.prototype._fbRho = function () { return A_FUEL * (this.tFuel - this.tFuel0) + A_MOD * (this.tGraph - this.tGraph0); };
  Simulator.prototype._balance = function () {
    var s = [this.rodIn, this.rodOut, this.Xe, this.tFuel, this.tGraph, this.rss];
    this.rodIn = 0.30; this.rodOut = 0; this.Xe = this.xeNorm; this.tFuel = this.tFuel0; this.tGraph = this.tGraph0; this.rss = 0;
    this.rhoBias = -(this._rodRho() + this._xeRho() + this._fbRho());
    this.rodIn = s[0]; this.rodOut = s[1]; this.Xe = s[2]; this.tFuel = s[3]; this.tGraph = s[4]; this.rss = s[5];
  };
  Simulator.prototype._event = function (code, msg) { this.events.push({ t: this.t, code: code, msg: msg }); if (this.events.length > 200) this.events.shift(); };

  /* インターロック(65-01): 使用/除外。除外すると保護が止めなくなり、結果は物理どおりに出る(1号機と同じ考え方。2026-12-30) */
  var BYP_DEF = [
    ['atrip', '自動 スクラム', '出力・温度・圧力'],
    ['rodblk', '制御棒 引抜阻止', '出力 高・周期 短'],
    ['sb', '出力 自動低下', '負荷遮断時'],
    ['rst', 'スクラム 復帰 阻止', '出口温度 高・圧力 低'],
    ['scs', '停止時冷却 投入阻止', 'GT 運転中'],
    ['sfc', 'SFC 起動阻止', '在庫量 20% 未満'],
    ['bypv', 'バイパス弁 全開保持', 'GT トリップ中'],
    ['comp', '圧縮機入口 保護', '入口温度 高 60℃'],
    ['plo', '1次系圧力 低 トリップ', '在庫量 10% 未満'],
    ['tgreset', 'GT 復帰 阻止', '在庫量 10% 未満'],
    ['sync', '同期 投入 阻止', '回転数 不一致'],
    ['ttrip', 'GT トリップ 連動', '原子炉 スクラム']
  ];
  Simulator.prototype.bypass65 = function (k, on) {
    if (!BYP_DEF.some(function (d) { return d[0] === k; }) || !!this.byp[k] === !!on) return;
    this.byp[k] = !!on; this._event('BYP', 'インターロック ' + BYP_DEF.filter(function (d) { return d[0] === k; })[0][1] + (on ? ' 除外' : ' 使用'));
  };
  // 回転数が合わないまま遮断器を入れた時: 大きな電流と回転力の衝撃で発電機の保護が働き、遮断器が開いてタービンも止まる
  Simulator.prototype._badSync = function () { this._event('BRK', '遮断器 投入'); this._event('BRK', '非同期投入: 発電機保護 動作、遮断器 開放'); this.brk = false; this.tgTrip('発電機 保護'); };

  // ---------------------------------------------------------- 操作
  Simulator.prototype.rodMove = function (g, dir) {   // g: 0 = 炉心側, 1 = 反射体側, 'both'
    if (this.scram) { this._event('ROD_BLOCK', '停止中 (スクラム復帰が先)'); return; }
    if (dir < 0 && this.rodWithdrawBlock && !this.byp.rodblk) { this._event('ROD_BLOCK', '引抜阻止中'); return; }
    var gs = g === 'both' ? [0, 1] : [g];
    this.rodAuto = false;
    for (var i = 0; i < gs.length; i++) { var k = gs[i], x = k ? this.rodOut : this.rodIn; if (dir) this._rodAt = [k, x, dir]; this.rodTarget[k] = dir < 0 ? 0 : (dir > 0 ? 1 : x); }
  };
  // 手を離した時: 短く押しただけでも、駆動の 1 段(0.5 %。推定)は動く
  Simulator.prototype.rodStop = function (g) {
    if (this.scram || this.rodAuto) return;
    var x = g ? this.rodOut : this.rodIn, a = this._rodAt; if (!a || a[0] !== g) { this.rodTarget[g] = x; return; }
    this.rodTarget[g] = a[2] > 0 ? Math.min(1, Math.max(x, a[1] + 0.005)) : Math.max(0, Math.min(x, a[1] - 0.005)); this._rodAt = null;
  };
  Simulator.prototype.setRodAuto = function (on) { if (on && (this.scram || this.n < 0.05)) { this._event('ROD_BLOCK', '自動は出力 5% 以上'); return; } if (on && !this.rodAuto) { this.nDem = clamp(this._pT(), 0.02, 1); this.nDemI = clamp(this._pT() - this._nFF(), -0.1, 0.1); } this.rodAuto = !!on; this._event('ROD_AUTO', '制御棒 ' + (on ? '自動 (出口温度)' : '手動')); };
  Simulator.prototype.setTOutSet = function (t) { this.tOutSet = clamp(t, 400, 860); };
  Simulator.prototype.scramTrip = function (why) {
    if (this.scram) return; this.scram = true; this.scramReason = why || '手動'; this.tripLatch = (this.trips || []).slice(); if (why === 'タービントリップ') this.tripLatch[7] = true; this.rodAuto = false; this.rodTarget = [1, 1];
    this._event('SCRAM', 'スクラム: 制御棒 30 対 挿入' + (why ? ' (' + why + ')' : ''));
    if (!this.tgTripped) this.tgTrip('原子炉停止');
  };
  Simulator.prototype.rssTrip = function () { if (this.rssTripped && !this.rssLift) return; this.rssTripped = true; this.rssLift = false; this._event('RSS', '後備停止系 作動: B4C ペレット落下'); if (!this.scram) this.scramTrip('後備停止系'); };
  // 後備停止系の復旧: 炉心へ落とした B4C ペレットを吸い上げて貯蔵ホッパへ戻す (約 2 時間: 推定)。制御棒が全挿入の間だけできる
  Simulator.prototype.rssReset = function () {
    if (!this.rssTripped || this.rssLift) return;
    if (!this.scram || this.rodIn < 0.99 || this.rodOut < 0.99) { this._event('RSS_BLOCK', '後備停止系 復旧できない (スクラム・制御棒 全挿入が条件)'); return; }
    this.rssLift = true; this._event('RSS_LIFT', '後備停止系 復旧: ペレット 吸い上げ 開始');
  };
  Simulator.prototype.resetScram = function () {
    if (!this.scram) return;
    if (this.rodIn < 0.99 || this.rodOut < 0.99) { this._event('RESET_BLOCK', '制御棒が全挿入でない'); return; }
    if (this.rss > 0) { this._event('RESET_BLOCK', '後備停止系が復旧していない'); return; }
    if (!this.byp.rst) if (this.tCoreOut > 870 || this.alarms.P_LO && this.inv > 0.3) { this._event('RESET_BLOCK', 'スクラムの条件が残っている'); return; }
    this.scram = false; this.scramReason = null; this.tripLatch = []; this._event('SCRAM_RESET', 'スクラム 復帰');
  };
  Simulator.prototype.setInvAuto = function (on) { this.invAuto = !!on; };
  Simulator.prototype.setInv = function (v) { this.invAuto = false; this.invTarget = clamp(v, 0.1, 1.05); };
  Simulator.prototype.setBypassAuto = function (on) { this.bypassAuto = !!on; };
  // ガスタービン トリップの信号がある間は、バイパス弁を全開に保つ (炉心の熱で再び加速しないように)。GT 復帰の後に動かせる
  Simulator.prototype.setBypass = function (v) { this.bypassAuto = false; if (this.tgTripped && !this.byp.bypv) { if (v < this.bypass - 0.001 && this.t - (this._byMsg || -99) > 5) { this._byMsg = this.t; this._event('BYP_BLOCK', 'バイパス弁 全開保持中 (GT トリップ)'); } return; } this.bypass = clamp(v, 0, 1); };
  // 前置冷却器の送風機 4 台。precoolFans は運転台数。故障 (fan.loss) の台数だけ番号の大きい方から止まり、直るまで起動できない
  Object.defineProperty(Simulator.prototype, 'precoolFans', { configurable: true, get: function () { return this.fanOn ? this.fanOn.filter(Boolean).length : 0; }, set: function (k) { this.setFans(k); } });
  Simulator.prototype._fanBad = function (i) { return !!this._fsum && i >= 4 - this._fsum('fan.loss'); };
  Simulator.prototype.setFan = function (i, on) { if (on && this._fanBad(i)) { this._event('FAN_BLOCK', '送風機 ' + (i + 1) + ' 起動できない'); return; } this.fanOn[i] = !!on; };
  Simulator.prototype.setFans = function (k) {
    if (!this.fanOn) this.fanOn = [false, false, false, false]; this.fanReq = null; k = clamp(k | 0, 0, 4); var i;
    for (i = 0; i < 4 && this.precoolFans < k; i++) if (!this.fanOn[i] && !this._fanBad(i)) this.fanOn[i] = true;
    for (i = 3; i >= 0 && this.precoolFans > k; i--) this.fanOn[i] = false;
  };
  // 起動の順番待ち (fanReq): 起動電流が重ならないよう、前の台が回り上がってから次の 1 台を入れる。主操作盤の「起動」は 4 台をこの順で起動する
  Simulator.prototype.fanStart = function (i) {
    if (!(i >= 0 && i < 4) || this.fanOn[i]) return;
    if (this._fanBad(i)) { this._event('FAN_BLOCK', '送風機 ' + (i + 1) + ' 起動できない'); return; }
    if (!this.fanReq) this.fanReq = [false, false, false, false]; this.fanReq[i] = true;
  };
  Simulator.prototype.fanStop = function (i) { if (!(i >= 0 && i < 4)) return; if (this.fanReq) this.fanReq[i] = false; this.fanOn[i] = false; };
  Simulator.prototype.fansStart = function () { for (var i = 0; i < 4; i++) if (!this._fanBad(i)) this.fanStart(i); };
  Simulator.prototype.fansStop = function () { for (var i = 0; i < 4; i++) this.fanStop(i); };
  Simulator.prototype._fanSeq = function () {
    var i, q = this.fanReq; if (!q) return;
    for (i = 0; i < 4; i++) if (q[i] && (this.fanOn[i] || this._fanBad(i))) q[i] = false;
    if (q.indexOf(true) < 0) { this.fanReq = null; return; }
    var L = this.fanLast; if (L && this.t - L[1] < 60 && this.t >= L[1] && RF(this.fanOn, L[0]) < 0.95) return;   // step の中では、回り上がりの途中の台は「停止」に見える(js/drive.js)ので、最後に入れた台の回転で見る
    i = q.indexOf(true); q[i] = false; this.fanOn[i] = true; this.fanLast = [i, this.t];
  };
  Simulator.prototype.setScs = function (on) { if (on && this.brk && !this.byp.scs) { this._event('SCS_BLOCK', '発電中は停止時冷却系を入れない'); return; } this.scs = !!on; this._event('SCS', '停止時冷却系 ' + (on ? '起動' : '停止')); };
  Simulator.prototype.setSfc = function (on) {
    if (on && this.brk) return; if (on && this.tgTripped) { this._event('SFC_BLOCK', 'GT 復帰が先'); return; } if (on && this.inv < 0.2 && !this.byp.sfc) { this._event('SFC_BLOCK', 'インベントリ 20% 未満では回さない'); return; }
    this.sfc = !!on; this._event('SFC', '起動装置 (SFC) ' + (on ? '入: 発電機を電動機として回す' : '切'));
  };
  Simulator.prototype.tgReset = function () { if (!this.tgTripped) return; if (this.rpm > 3700) return; if (this.inv < 0.1 && !this.byp.tgreset) { this._event('TG_BLOCK', '1次系 圧力 低 (在庫量 10% 未満)'); return; } this.tgTripped = false; this._event('TG_RESET', 'ガスタービン 復帰'); };
  Simulator.prototype.tgTrip = function (why) {
    if (this.tgTripped) return; this.tgTripped = true; this.sfc = false;   // 遮断器は、バイパスで出力が抜けて逆電力になってから開く (4〜6号機と同じ。先に開くと 3,700 rpm まで上がる。2026-12-31)
    this.bypass = 1;
    this._event('TG_TRIP', 'ガスタービン トリップ (バイパス弁 全開)' + (why ? ' (' + why + ')' : ''));
    if (!this.scram && this.n > 0.3 && !this.byp.ttrip) this.scramTrip('タービントリップ');
  };
  // 負荷遮断: 原子炉出力 セットバック (炉心側制御棒を 高速挿入して 約 30% へ) (推定)
  Simulator.prototype._setback = function () { if (!this.byp.sb && !this.scram && this.n > 0.4) { this.setback = true; this._event('SETBACK', '原子炉出力 セットバック (負荷遮断)'); } };
  Simulator.prototype.breaker = function (on) {
    var R = DEF.rpmRated;
    if (on) { if (this.brk) return; if (this._gridV() < 0.9) { this._event('BRK_BLOCK', '系統電圧 低 (90% 未満)'); return; } if (!this.syncOn && !this.byp.sync) { this._event('BRK_BLOCK', '同期検定器が切'); return; } if (!this.tgTripped && this.byp.sync && Math.abs(this.rpm - R) > 18) { this._badSync(); return; } if (this.tgTripped || Math.abs(this.rpm - R) > 18) { this._event('BRK_BLOCK', '同期条件 外れ (' + R + ' ±18 rpm)'); return; } if (this.netW < 0) { this._event('BRK_BLOCK', '自立運転前 (正味出力が負)'); return; } this.brk = true; this.sfc = false; this.stepOut = false; this.loadRef = Math.max(this.netW, 10); this.loadSet = Math.max(this.loadSet, 10); this._event('BRK', '遮断器 投入'); }
    else { this.brk = false; this._event('BRK', '遮断器 開放'); if (this.bypassAuto) this.bypass = Math.max(this.bypass, 0.5); this._setback(); }
  };
  // 系統電圧 (定格比)。故障 grid.sag で下がる。同期機の脱出電力は電圧に比例し、定格出力の 1.8 倍 (推定)
  Simulator.prototype._gridV = function () { return 1 - clamp(this._fsum ? this._fsum('grid.sag') : 0, 0, 1); };
  Simulator.prototype.setLoad = function (mw) { this.loadSet = clamp(mw, 0, 285); };
  Simulator.prototype.setLoadRate = function (r) { this.loadRate = clamp(r, 0.1, 10); };

  // ---------------------------------------------------------- 計算
  Simulator.prototype._sub = function (h) {
    var d = DEF, i;
    if (this._pvStep) this._pvStep(h);
    HP.step(this, h, this.tCoreOut, 'loadRef');
    // --- 制御棒: 自動は原子炉出口温度を保つ (推定の利得)
    if (this.rodAuto && !this.scram) {
      // 外側: 出口温度を保つ熱出力の要求 = 先行 (炉心流量 × 設定温度までの昇温) + 偏差の比例・積分。0.5%/s で変化を制限
      // 内側: 熱出力 (崩壊熱を含む) を要求に合わせる。周期で減衰させる
      var eT = this.tOutSet - this.tCoreOut, pT = this._pT(), nFF = this._nFF();
      this.nDemI = clamp(this.nDemI + eT * h / 150000, -0.1, 0.1);
      var dem = clamp(nFF + this.nDemI + eT * 0.002, 0.02, Math.min(1.01, HP.limit(this) + 0.1));   // 1.01: 制御棒の不感帯 1% の分 (1.00 だと 99% で止まり、起動の後 272 MW から上がらない)。   // 保持点では負荷(在庫量)の方を止める。ここは設定を合わせ損ねた時の上限
      this.nDem += clamp(dem - this.nDem, -0.005 * h, 0.005 * h);
      var ip = this.period > -1e8 && this.period < 1e8 ? 1 / this.period : 0;
      this.ipF = (this.ipF || 0) + (ip - (this.ipF || 0)) * Math.min(1, h / 5);   // 周期はろ過して使う (制御棒の刻みで出る即発跳躍を拾わない)
      var u = (pT - this.nDem) / Math.max(this.nDem, 0.05) + this.ipF * 60;
      if (this.n > 1.03) u = Math.max(u, (this.n - 1.03) * 20);   // 中性子出力の制限 (自動は 103% を超えると挿入: 推定)
      if (Math.abs(u) < 0.01) u = 0;
      var kR = this.rodOut > 0.01 ? 1 : 0, cur = kR ? this.rodOut : this.rodIn;   // 反射体側が残っていればそれを先に動かす
      this.rodTarget[kR] = clamp(cur + clamp(u * 3, -1, 1) * h / 600, kR ? 0 : 0.05, 0.95);
      if (!kR) this.rodTarget[1] = this.rodOut;
    }
    this.rodWithdrawBlock = !this.scram && (this.n > 1.05 || (this.logRate > 3 && this.n < 0.1) || this.tCoreOut > 870);
    if (this.rodWithdrawBlock && !this.byp.rodblk) { if (this.rodTarget[0] < this.rodIn) this.rodTarget[0] = this.rodIn; if (this.rodTarget[1] < this.rodOut) this.rodTarget[1] = this.rodOut; }
    if (this.setback) { if (this.scram || this.n < 0.3) { this.setback = false; this.rodTarget[0] = this.rodIn; if (this.rodAuto) { this.nDem = clamp(this._pT(), 0.02, 1); this.nDemI = clamp(this._pT() - this._nFF(), -0.1, 0.1); } } else this.rodTarget[0] = 0.95; }
    var spd = 1 / 600;                                  // 全ストローク 約 10 分 (推定)
    if (this.scram) { this.rodIn = Math.min(1, this.rodIn + h / 8); this.rodOut = Math.min(1, this.rodOut + h / 8); }   // 自重落下 約 8 s (推定)
    else { var sp0 = this.setback ? spd * 8 : spd; this.rodIn += clamp(this.rodTarget[0] - this.rodIn, -sp0 * h, sp0 * h); this.rodOut += clamp(this.rodTarget[1] - this.rodOut, -spd * h, spd * h); }
    if (this.rssTripped) {
      if (this.rssLift) { this.rss = Math.max(0, this.rss - h / 7200); if (this.rss === 0) { this.rssTripped = this.rssLift = false; this._event('RSS_RESET', '後備停止系 復旧: 待機'); } }
      else this.rss = Math.min(1, this.rss + h / 60);
    }
    // --- 反応度・動特性
    var rR = this._rodRho(), rX = this._xeRho(), rF = A_FUEL * (this.tFuel - this.tFuel0), rM = A_MOD * (this.tGraph - this.tGraph0);
    var rho = rR + rX + rF + rM + this.rhoBias;
    this.rho = { rods: rR, xe: rX, fuel: rF, mod: rM, total: rho };
    var y = [this.n].concat(this.C), m = Math.max(1, Math.ceil(h / 0.05)), hh = h / m;
    for (var k = 0; k < m; k++) y = solveKineticsBE(y, rho, hh, this.source / LAMBDA_PROMPT * 1e-3);
    var nOld = this.n; this.n = Math.max(0, y[0]); this.C = y.slice(1);
    if (this.n > 1e-11 && nOld > 1e-11) { var dl = Math.log(this.n / nOld) / h; this.period = Math.abs(dl) > 1e-6 ? 1 / dl : 1e9; } else this.period = 1e9;
    // 周期計: 時定数 3 s でろ過 (制御棒の刻みで出る即発跳躍で警報・引抜阻止・スクラムが出ないように)
    var ipRaw = this.period > -1e8 && this.period < 1e8 ? 1 / this.period : 0;
    this.ipM = (this.ipM || 0) + (ipRaw - (this.ipM || 0)) * Math.min(1, h / 3);
    this.period = Math.abs(this.ipM) > 1e-8 ? 1 / this.ipM : 1e9;
    this.logRate = this.ipM > 0 ? 100 * this.ipM : 0;
    this.I += (Y_I * this.n - L_I * this.I) * h;
    this.Xe += (Y_XE * this.n + L_I * this.I - L_XE * this.Xe - SIG_PHI * this.n * this.Xe) * h;
    var dec = 0; for (i = 0; i < 5; i++) { var g = DECAY_GROUPS[i]; this.decay[i] += (g.frac * this.n - this.decay[i]) * g.lambda * h; dec += this.decay[i]; }
    this.decayFrac = dec;
    var P = d.thermalMW * (this.n * (1 - 0.070) + dec); this.thermalMW = P;
    // --- インベントリ (ヘリウム貯蔵タンクとの出し入れ, 約 1%/分: 推定)。充抜弁・タンク弁で流量制限
    if (this.invAuto && this.brk) this.invTarget = clamp(0.12 + 0.88 * this.loadRef / d.electricMW, 0.3, 1.0);
    if (this.invProg == null) this.invProg = this.inv;
    this.invProg += clamp(this.invTarget - this.invProg, -h / 6000, h / 6000);   // 圧力 低の設定は、漏えいが無ければこうなるはずの在庫量に合わせて動かす (可変設定)
    var chgF = this.pvF ? this.pvF('heChg') * this.pvF('tkHi') : 1;
    var disF = this.pvF ? this.pvF('heDis') * this.pvF('tkLo') : 1;
    var dInv = clamp(this.invTarget - this.inv, -h / 6000, h / 6000);
    if (dInv > 0) dInv = Math.min(dInv, this.tank * h / 600) * chgF;
    else if (dInv < 0) dInv *= disF;
    this.inv += dInv; this.tank -= dInv;
    // 故障: 1次系からのヘリウム漏えい [在庫量/h]。破断口の流量は内外の圧力差に比例し、最後は大気圧 (在庫量 0.0145) まで抜ける
    var INV_ATM = 0.1013 / 7.0, leak = this._fhas && this._fhas('he.leak') ? this._fsum('he.leak') : 0;
    if (leak > 0) this.inv = Math.max(INV_ATM, this.inv - leak / 3600 * h * Math.min(1, (this.inv - INV_ATM) / 0.05 + 0.02));
    // 在庫量の減り方 (時定数 10 s でろ過, 定格在庫量に対する割合/分)。調整系の抜き取りは最大 1%/分
    var dInvMin = (this.inv - (this._invPrev != null ? this._invPrev : this.inv)) / h * 60; this._invPrev = this.inv;
    this.invRate = (this.invRate || 0) + (dInvMin - (this.invRate || 0)) * Math.min(1, h / 10);
    this._airIngress(h, leak > 0, dInv > 0 && this.tank > 0.001, INV_ATM);
    // --- 流量: 回転数と圧力 (インベントリ) に比例 + 主He隔離弁・バイパス隔離弁
    var spdFrac = this.rpm / d.rpmRated;
    var heIsoF = this.pvF ? this.pvF('heIso') : 1;
    var bypIsoF = this.pvF ? this.pvF('bypIso') : 1;
    // 弁の実際の開きは、指令(bypass)へ 開 1 秒・閉 2 秒で動く
    this.byF = this.byF == null ? this.bypass : this.byF + clamp(this.bypass - this.byF, -h / 2, h);
    var effBypass = this.byF * bypIsoF;
    var mdot = Math.max(d.flow * this.inv * spdFrac * (0.01 + 0.99 * heIsoF), 0.5);
    var mT = mdot * (1 - 0.6 * effBypass);                          // バイパス分は炉心とタービンを通らない
    // 停止時冷却系 SCS: 隔離弁 scsIn/scsOut。主GT運転中(並列中または非トリップ高回転 >600 rpm)で開いていれば自動閉鎖して逆流・過圧防止
    var gtDrive = this.brk || (!this.tgTripped && this.rpm > 600);
    if (this.pvPos && (this.pvPos('scsIn') > 0.05 || this.pvPos('scsOut') > 0.05) && gtDrive) {
      if (this.pv.scsIn && this.pv.scsIn.p > 0) this.pv.scsIn.t = 0;
      if (this.pv.scsOut && this.pv.scsOut.p > 0) this.pv.scsOut.t = 0;
      if (!this._scsRev) { this._scsRev = true; this._event('SCS_REVFLOW', '停止時冷却系 SCS 隔離弁 自動閉鎖 (高回転逆流保護)'); }
    } else if (!this.pvPos || (this.pvPos('scsIn') <= 0.05 && this.pvPos('scsOut') <= 0.05)) { this._scsRev = false; }   // 閉じ終われば逆流は止まるので、警報も消える
    var scsF = this.pvF ? this.pvF('scsIn') * this.pvF('scsOut') : 1;
    // 停止時冷却系: 主系統と別の循環機と冷却器。回転数一定の循環機なので、流量はヘリウムの密度 (圧力) に比例 (7 MPa で 15 kg/s: 推定)
    var mS = RF(this, 'scs') * 15 * this.p / 7.0 * scsF;
    this.scsFlow = mS; this.flow = d.flow * this.inv * spdFrac * heIsoF + mS;
    var mCore = mT + mS; this.flowCore = mCore;
    // --- 炉心: 燃料 → 黒鉛 → ヘリウム (黒鉛の熱容量が大きい)
    var G = d.thermalMW / (this.tFuel0 - this.tGraph0);           // MW/K
    var qFG = G * (this.tFuel - this.tGraph); this.heatMW = qFG;   // 盤の熱出力 = 燃料から出る熱。中性子の出力より燃料の熱容量の分 (十数秒) 遅れる
    this.tFuel += (P - qFG) / 25 * h;                                // 燃料コンパクト (推定)
    // 黒鉛 → ヘリウム: 有効度-NTU (定格で出口 850 ℃ になる NTU, 冷却孔の中は乱流なので熱伝達は流量の 0.8 乗、NTU は -0.2 乗。前は -0.4 乗で、トリップの後に炉出口が 893 ℃ まで上がりすぎていた。2026-12-31)
    var ntu0 = -Math.log((this.tGraph0 - d.tOut) / (this.tGraph0 - d.tIn));
    var ntu = ntu0 * Math.pow(mCore / d.flow, -0.2);
    var tOutCalc = this.tGraph - (this.tGraph - this.tCoreIn) * Math.exp(-ntu);
    var qGH = mCore * CP * (tOutCalc - this.tCoreIn) / 1e3;
    // 炉容器冷却系 (受動): 炉容器から冷却パネルへのふく射 ∝ T⁴ (推定: 1500 ℃ で 5 MW。ダンパ vcsD1..2 で自然通風)
    var vcsF = this.pvF ? (this.pvF('vcsD1') + this.pvF('vcsD2')) / 2 : 1;
    var tk = this.tGraph + 273.15, vcs = this.qVcs = 5.0 * (Math.pow(tk, 4) - Math.pow(313, 4)) / (Math.pow(1773, 4) - Math.pow(313, 4)) * (0.15 + 0.85 * vcsF);
    this.tGraph += (qFG - qGH - vcs + (this.qOx || 0)) / 900 * h;          // 空気侵入時は黒鉛の酸化熱が加わる                      // 黒鉛 約 1500 t × 0.6 kJ/kgK ≈ 900 MJ/K (推定)
    // 停止時冷却系の冷却器: 温度効率 90% (推定)。外気で冷やす
    var tScs = this.tCoreOut - 0.9 * Math.max(0, this.tCoreOut - this.tAmb); this.qScs = mS * CP * (this.tCoreOut - tScs) / 1e3;
    this.tCoreOut += (tOutCalc - this.tCoreOut) * Math.min(1, h / 5);
    // --- ブレイトンサイクル (準定常)
    var pr = 1 + (d.pr - 1) * spdFrac * spdFrac;                     // 圧力比は回転数の 2 乗 (推定)
    var tTin = this.tCoreOut + 273.15;
    // 圧力が低いとレイノルズ数が小さく、翼の損失が増える (損失 ∝ Re^-0.2。在庫量 30% より上は一定: 推定)
    var kRe = Math.max(1, Math.pow(0.3 / Math.max(this.inv, 0.01), 0.2)), etaT = 1 - (1 - d.etaT) * kRe, etaC = 1 - (1 - d.etaC) * kRe;
    var tTout = tTin * (1 - etaT * (1 - Math.pow(pr, -KAP)));
    var tCi = this.tCompIn + 273.15, tCo = tCi * (1 + (Math.pow(pr, KAP) - 1) / etaC);
    this.wT = mT * CP * (tTin - tTout) / 1e3; this.wC = mdot * CP * (tCo - tCi) / 1e3;
    var tHotIn = tTout - 273.15;                                       // 再生器 高温側入口 = タービン出口 (バイパスは前置冷却器の入口へ戻る)
    var tRecOut = (tCo - 273.15) + d.recup * (tHotIn - (tCo - 273.15));
    var tRecLpOut = tHotIn - d.recup * (tHotIn - (tCo - 273.15));
    var tPcIn = (mT * tRecLpOut + (mdot - mT) * (tCo - 273.15)) / mdot;   // 前置冷却器 入口 (バイパスと合流)
    this.tTurbOut = tTout - 273.15; this.tCompOut = tCo - 273.15; this.tRecHotIn = tHotIn;
    this.tRecOut = tRecLpOut;                                          // 再生器 高温側 (低圧側) 出口
    if (this.tRecF == null) this.tRecF = this.tCoreIn;
    this.tRecF += (tRecOut - this.tRecF) * Math.min(1, h / 20);        // 再生器の金属で遅れる (推定)
    this.tCoreIn = (mT * this.tRecF + mS * tScs) / mCore;              // 主系統と停止時冷却系が炉心の入口で混ざる
    // 前置冷却器 (乾式空冷): 送風機台数 × 各入口ダンパ fanD1..4 × (1 - 0.5*pcByp)
    var qPc = mdot * CP * (tPcIn - this.tCompIn) / 1e3;
    if (this._fsum && this._fsum('fan.loss') > 0) for (i = 0; i < 4; i++) if (this.fanOn[i] && this._fanBad(i)) { this.fanOn[i] = false; this._event('FAN_TRIP', '送風機 ' + (i + 1) + ' 停止'); }
    this._fanSeq();
    this.tAmb = 20 + (this._fsum ? this._fsum('amb.hot') : 0);         // 外気温度 (amb.hot = 上がった分)
    var effFans = 0;
    for (i = 0; i < 4; i++) effFans += RF(this.fanOn, i) * (this.pvF ? this.pvF('fanD' + (i + 1)) : 1);
    effFans *= (1 - 0.5 * (this.pvF ? this.pvF('pcByp') : 0));
    var dPc = Math.max(1, tPcIn - this.tAmb), app = 8 * 4 / Math.max(effFans, 0.1) * Math.max(0.05, mdot / d.flow);
    var tCiTarget = this.tAmb + app / Math.pow(1 + Math.pow(app / dPc, 3), 1 / 3);
    this.tCompIn += (tCiTarget - this.tCompIn) * Math.min(1, h / 30);
    this.qPrecool = Math.max(0, qPc);
    this.netW = (this.wT - this.wC) * 0.882 - 4 * spdFrac * spdFrac;     // 機械・発電機損失 (推定, 定格 ≈ 275 MWe)
    this.p = 7.0 * this.inv * (0.55 + 0.45 * spdFrac);
    // --- 回転数・発電機
    var R = d.rpmRated;
    if (this.brk) {
      this.rpm = R; this.elec = Math.max(0, this.netW);
      if (!this.tgTripped) {
        var dnR = this.loadRate * clamp((880 - this.tCoreOut) / 15, 0, 1);   // 負荷を速く下げるとバイパスで炉心流量が減り炉出口温度が上がる。865〜880 ℃ で下げる速さを絞る (推定)
        this.loadRef += HP.up(this, clamp(this.loadSet - this.loadRef, -dnR * h, this.loadRate * h), h, 275, 0.001);
        if (this.bypassAuto) this.bypass = clamp(this.bypass + clamp((this.elec - this.loadRef) / 275 * 0.5, -0.02, 0.02) * h, 0, 1);   // 速い負荷変化はバイパスで受け、インベントリが追う
      }
      if (this.elec > 1.8 * d.electricMW * this._gridV()) { this.stepOut = true; this._event('STEP_OUT', '発電機 同期外れ (系統電圧 ' + Math.round(this._gridV() * 100) + '%)'); this.breaker(false); }
      if (this.brk && this.netW < -5) { this.brk = false; this._event('BRK', '逆電力: 遮断器 開放'); }
    } else {
      this.elec = 0;
      // SFC 20 MW (推定)。冷えた炉心で回し続けるとタービンの膨張でヘリウムが 0 ℃ より冷えるので、タービン出口 5 ℃ を下回らないように回転数の指令を下げる (推定)
      if (this.sfc && this.inv < 0.15) this.setSfc(false);
      this.sfcLim = this.sfc ? clamp((this.sfcLim == null ? 1 : this.sfcLim) + clamp((this.tTurbOut - 8) * 0.002, -0.02, 0.02) * h, 0.05, 1) : 1;
      var motor = this.sfc ? clamp((R * this.sfcLim - this.rpm) * 0.05, 0, 20) : 0;
      if (this.tgTripped && !this.byp.bypv) this.bypass = 1;
      else if (this.bypassAuto) {   // 並列前は回転数をバイパス弁で保つ (推定の利得)
        var eR = (this.rpm - R) / R * 100 + (this.netW > 0 ? this.netW / 20 : 0);
        this.bypass = clamp(this.bypass + clamp(eR * 0.2, -0.05, 0.5) * h, 0, 1);
      }
      var Pnet = this.netW + motor;
      this.rpm = clamp(this.rpm + Pnet * 0.9 * h - (this.rpm > 1 ? 0.3 * h : 0), 0, 4300);
    }
    if (this.rpm > R * 1.1 && !this.tgTripped) this.tgTrip('過速度');
    // 圧縮機入口温度 高高: 圧縮機出口のヘリウム (定格 約 140 ℃) は炉容器などの圧力バウンダリも冷やすので、熱くなる前に止める (設定 60 ℃ は推定)
    if (this.tCompIn > 60 && !this.byp.comp && !this.tgTripped && this.rpm > R * 0.2) this.tgTrip('圧縮機入口温度 高 60 ℃');
    if (this.inv < 0.1 && !this.byp.plo && !this.tgTripped && this.rpm > R * 0.2) this.tgTrip('1次系 圧力 低 (在庫量 10% 未満)');
    this._protect(h);
  };

  // ---------------------------------------------------------- 減圧事故後の空気侵入と黒鉛の酸化
  // 根拠: INL/EXT-08-14840 (Oh ほか 2008, VHTR 空気侵入): 減圧後の空気は密度差の成層流で入り、自然循環の開始は約 160 s
  //       (分子拡散だけの見積もりでは約 150 時間)。入れる空気の量は格納容器内の空気で決まる。ヘリウム注入による抑制も検討されている。
  //       JAEA (GTHTR300): 減圧事故では受動的な炉容器冷却で燃料温度を 1600 ℃ 以下に保つ設計。
  //       反応熱は C+O2→CO2 393.5 kJ/mol、2C+O2→2CO 221 kJ/mol (O2 1 mol あたり)。
  //       以下の流量・酸素量・温度の依存は推定: 自然循環の空気 0.26 kg/s (O2 0.06 kg/s) が上限、格納容器の O2 8,000 kg、
  //       下部反射体の黒鉛 50 t (減肉率の分母)。
  Simulator.prototype._airIngress = function (h, broken, purging, invAtm) {
    var depress = broken && this.inv < invAtm * 1.3;
    if (this.o2Left == null) { this.o2Left = 8000; this.cOx = 0; this.airFrac = 0; this.depT = 0; this.qOx = 0; this._oxMsg = 0; }
    if (!depress) { this.depT = 0; this.airFrac = Math.max(0, this.airFrac - h / 600); this.qOx = 0; return; }
    if (this.depT === 0) this._event('DEPRESS', '1次系 減圧 (大気圧まで低下)');
    this.depT += h;
    var tgt = purging ? 0 : (this.depT > 160 ? 1 : 0);                   // 成層流で約 160 s 後から空気が入る。He を注入している間は押し出す
    if (tgt > 0 && this.airFrac === 0) this._event('AIR_IN', '炉内へ空気 侵入 (下部プレナム)');
    this.airFrac = clamp(this.airFrac + (tgt - this.airFrac) * Math.min(1, h / 600), 0, 1);
    var tg = this.tGraph, circ = clamp((tg - 150) / 400, 0, 1);         // 炉心が熱いほど自然循環が強い
    var kin = clamp((tg - 400) / 300, 0, 1);                             // 400 ℃ 未満はほとんど反応しない (推定)
    var o2 = Math.min(this.o2Left, 0.06 * this.airFrac * circ * kin * h);
    var coFrac = clamp((tg - 600) / 500, 0, 0.8);                        // 高温ほど CO が多い
    var cKg = o2 * (12 / 32) * (1 + coFrac);                              // CO2: 12/32, CO: 24/32 kg C / kg O2
    var eMJ = o2 / 0.032 * (393.5 * (1 - coFrac) + 221 * coFrac) / 1000; // MJ
    this.o2Left -= o2; this.cOx += cKg; this.qOx = eMJ / h;              // MW
    var burn = this.cOx / 50000;
    if (this.qOx > 0.02 && !(this._oxMsg & 1)) { this._oxMsg |= 1; this._event('GRAPH_OX', '黒鉛 酸化 (空気侵入)'); }
    if (burn > 0.1 && !(this._oxMsg & 2)) { this._oxMsg |= 2; this._event('GRAPH_OX', '下部反射体 黒鉛 減肉 10%'); }
    if (burn > 0.2 && !(this._oxMsg & 4)) { this._oxMsg |= 4; this._event('GRAPH_OX', '下部反射体 黒鉛 減肉 20%'); }
    if (this.o2Left <= 0 && !(this._oxMsg & 8)) { this._oxMsg |= 8; this._event('GRAPH_OX', '格納容器内の酸素 消費 終わり (酸化 停止)'); }
  };

  // ---------------------------------------------------------- 保護 (設定値は推定)
  Simulator.prototype._protect = function () {
    var a = this.alarms = {}, ind = this._fInd ? this._fInd.bind(this) : function (c, v) { return v; };
    var tOutI = ind('tout', this.tCoreOut), pI = ind('pressure', this.p), tCiI = ind('tcomp', this.tCompIn);   // 警報は盤の指示と同じ計器。スクラムは別の 3 つの検出器の 2 つ以上で働くので、1 つのずれでは動かない
    var prog = Math.max(this.inv, this.invProg);
    a.N_HI = this.n > 1.05; a.PERIOD = this.logRate > 3 && this.n < 0.1;
    a.T_OUT_HI = tOutI > 870; a.T_OUT_LO = tOutI < 800 && this.brk;
    a.P_HI = pI > 7.3; a.P_LO = (pI < 0.86 * 7.0 * prog && this.brk) || (this.invRate || 0) < -0.015 || this.inv < 0.05;   // 在庫量に合わせた設定 (定格 6.0 MPa)
    a.FLOW_LO = this.flow < 0.6 * DEF.flow * this.inv && this.n > 0.1;
    a.FUEL_HI = this.tFuel > 1250; a.GRAPH_HI = this.tGraph > 1000;
    a.COMP_IN_HI = tCiI > 40; a.REC_HI = this.tRecHotIn > 640;
    a.OVSP = this.rpm > DEF.rpmRated * 1.05; a.BYPASS = this.bypass > 0.05;
    a.INV_MOVE = Math.abs(this.invTarget - this.inv) > 0.01; a.TANK_LO = this.tank < 0.15; a.STEP_OUT = !!this.stepOut; a.AMB_HI = this.tAmb > 30;
    a.ROD_BLOCK = !!this.rodWithdrawBlock; a.SCS = this.scs;
    a.TG_TRIP = this.tgTripped; a.SCRAM = this.scram; a.RSS = this.rssTripped;
    a.SCS_REVFLOW = !!this._scsRev;
    if (this.pvAlarmMap) this.pvAlarmMap(a);
    a.VCS_CLOSED = this.pvPos ? (this.pvPos('vcsD1') < 0.8 || this.pvPos('vcsD2') < 0.8) : false;
    // スクラムの信号 (停止系 63-11 の並び)。最初に働いた信号は tripLatch に残り、スクラム復帰で消える
    var T = [
      [this.n > 1.10, '中性子出力 高 (110%)'],
      [this.logRate > 10 && this.n > 1e-6 && this.n < 0.1, '周期 短 (10 s)'],
      [this.tCoreOut > 900, '原子炉出口温度 高 (900 ℃)'],
      [this.tFuel > 1400, '燃料温度 高'],
      [this.p > 7.6, 'He 圧力 高 (7.6 MPa)'],
      [this.p < 0.65 * 7.0 * prog * (0.55 + 0.45 * this.rpm / DEF.rpmRated) && this.n > 0.05, 'He 圧力 低 (在庫量比 65%)'],
      [this.flow < 0.3 * DEF.flow * Math.max(this.inv, 0.3) && this.n > 0.05, 'He 流量 低'],
      [false, ''],
      [(this.invRate || 0) < -0.03 && this.n > 0.05, 'He 圧力 急減 (在庫量 3%/分 超)']   // 調整系の抜き取りは最大 1%/分 (推定の設定)
    ];
    this.trips = T.map(function (x) { return !!x[0]; }); this.trips[5] = this.trips[5] || this.trips[8]; this.trips[7] = this.tgTripped;
    if (this.scram) return;
    var t = null; [0, 1, 2, 5, 4, 8, 6, 3].some(function (k) { if (T[k][0]) { t = T[k][1]; return true; } return false; });
    if (t && !this.byp.atrip) this.scramTrip(t);
  };

  Simulator.prototype.step = function (dtReal, timeScale) {
    var dt = dtReal * (timeScale == null ? 1 : timeScale);
    if (!(dt > 0)) return this.getState();   // 0 秒の計算は進めない(速さを 0 で割って NaN になる。2026-12-26)
    var m = Math.max(1, Math.ceil(dt / 0.1)), h = dt / m;
    for (var i = 0; i < m; i++) { this._sub(h); this.t += h; }
    return this.getState();
  };
  Simulator.prototype.holdRelease = function () { HP.release(this); };
  Simulator.prototype.getState = function () {
    var r = this.rho, pc = function (x) { return (x || 0) / PCM; };
    return {
      t: this.t, powerFrac: this.n, thermalMW: this.heatMW != null ? this.heatMW : this.thermalMW || 0, elecMW: this.elec, decayFrac: this.decayFrac || 0, period: this.period, logRate: this.logRate || 0,
      rhoPcm: { rods: pc(r.rods), xe: pc(r.xe), fuel: pc(r.fuel), mod: pc(r.mod), total: pc(r.total) }, xeRel: this.Xe / this.xeNorm, iRel: this.I / (Y_I / L_I),
      rodIn: this.rodIn, rodOut: this.rodOut, rodAuto: this.rodAuto, nDem: this.nDem, rodBlock: !!this.rodWithdrawBlock, rss: this.rss, rssTripped: this.rssTripped, scram: this.scram, scramReason: this.scramReason, tOutSet: this.tOutSet,
      tFuel: this.tFuel, tGraph: this.tGraph, tCoreIn: this.tCoreIn, tCoreOut: this.tCoreOut, flow: this.flow, flowCore: this.flowCore || 0, p: this.p,
      inv: this.inv, invTarget: this.invTarget, invAuto: this.invAuto, tank: this.tank, bypass: this.byF == null ? this.bypass : this.byF, bypassAuto: this.bypassAuto,
      invRate: this.invRate || 0, airFrac: this.airFrac || 0, qOx: this.qOx || 0, cOxKg: this.cOx || 0, o2Left: this.o2Left == null ? 8000 : this.o2Left, depressT: this.depT || 0,
      tTurbOut: this.tTurbOut || 0, tCompOut: this.tCompOut || 0, tCompIn: this.tCompIn, tRecHotIn: this.tRecHotIn || 0, qPrecool: this.qPrecool || 0, precoolFans: this.precoolFans, fanOn: this.fanOn.slice(), fanWait: this.fanReq ? this.fanReq.slice() : [false, false, false, false], tAmb: this.tAmb, gridV: this._gridV(), tRecOut: this.tRecOut != null ? this.tRecOut : this.tCompIn, tRecHp: this.tRecF != null ? this.tRecF : this.tCoreIn, flowMain: Math.max(0, this.flow - (this.scsFlow || 0)),
      wT: this.wT, wC: this.wC, netW: this.netW || 0, scs: this.scs, scsFlow: this.scsFlow || 0, qScs: this.qScs || 0, rssLift: !!this.rssLift, trips: (this.scram ? this.tripLatch || [] : this.trips || []).slice(0, 8), vcs: this.vcs, vcsMW: this.qVcs || 0,
      rpm: this.rpm, sfc: this.sfc, brk: this.brk, tgTripped: this.tgTripped, loadSet: this.loadSet, loadRef: this.loadRef, loadRate: this.loadRate,
      pv: this.pvSnap ? this.pvSnap() : {},
      alarms: Object.assign({}, this.alarms), events: this.events.slice(-30)
    };
  };

  // 配管操作の盤の弁 (7号機 GTHTR300: SCS 逆流・過圧阻止 >300rpm/4.5MPa・He インベントリ充抜弁・空冷ダンパ・受動 VCS ダンパ)
  if (PPV) {
    var scsLock = function (open) {
      if (open && !this.byp.scs && (this.brk || (!this.tgTripped && this.rpm > 600))) {
        return 'SCS 隔離弁: 逆流・過圧阻止 (主GT運転中 ' + Math.round(this.rpm) + ' rpm > 600 rpm)';
      }
      return null;
    };
    var gtSpec = {
      heIso: { open: 30, close: 30, cold: 0, pwr: 'AC', label: '主 He 隔離弁' },
      bypIso: { open: 15, close: 10, cold: 0, pwr: 'AC', label: 'バイパス隔離弁' },
      heChg: { open: 10, close: 6, cold: 0, pwr: 'IA', fail: 0, label: 'He 充填弁' },
      heDis: { open: 10, close: 6, cold: 0, pwr: 'IA', fail: 0, label: 'He 抜出弁' },
      tkHi: { open: 15, close: 15, cold: 0, pwr: 'AC', label: '高圧タンク隔離弁' },
      tkLo: { open: 15, close: 15, cold: 0, pwr: 'AC', label: '低圧タンク隔離弁' },
      purIn: { open: 15, close: 15, cold: 0, pwr: 'AC', label: 'He 精製入口弁' },
      purOut: { open: 15, close: 15, cold: 0, pwr: 'AC', label: 'He 精製出口弁' },
      scsIn: { open: 20, close: 10, def: 0, cold: 1, pwr: 'DC', label: 'SCS 入口隔離弁', lock: scsLock },
      scsOut: { open: 20, close: 10, def: 0, cold: 1, pwr: 'DC', label: 'SCS 出口隔離弁', lock: scsLock },
      pcByp: { open: 15, close: 15, def: 0, cold: 0, pwr: 'AC', label: '前置冷却器バイパス弁' },
      vcsD1: { open: 15, close: 15, def: 1, cold: 1, pwr: 'DC', label: 'VCS 吸気ダンパ A' },
      vcsD2: { open: 15, close: 15, def: 1, cold: 1, pwr: 'DC', label: 'VCS 排気ダンパ B' }
    };
    for (var fk = 1; fk <= 4; fk++) (function (k) {
      gtSpec['fanD' + k] = { open: 15, close: 15, cold: 0, pwr: 'AC', label: '空冷送風機-' + k + ' 入口ダンパ' };
    })(fk);
    PPV.install(Simulator.prototype, gtSpec, {
      maint: true,
      acLost: function () { return !!(this.acLost || (this._fhas && this._fhas('sbo'))); },
      dcLost: function () { return !!this.dcLost; },
      iaLost: function () { return !!this.iaLost; }
    });
  }

  // 故障の仕組み (js/plants/faults.js。トラブル対応の故障注入。読み込まれていない画面では何もしない)
  if (global.PPSFaults) global.PPSFaults.install(Simulator.prototype, {
    channels: { tout: ['tCoreOut'], pressure: ['p'], tcomp: ['tCompIn'] },
    types: ['sensor', 'he.leak', 'fan.loss', 'grid.sag', 'amb.hot', 'ia.leak', 'ia.comp', 'valve.actuator', 'valve.leak', 'valve.sticky', 'valve.stuck'],
    onInject: function (e) {  },
    onClear: function (e) {  }
  });

  function createSimulator(icId) { var ic = INITIAL_CONDITIONS[icId || 'rated']; if (!ic) throw new Error('unknown ic: ' + icId); return new Simulator(ic); }
  // 数でない設定値 (NaN・無限大) は受け付けない。1 度でも入ると計算の全部が NaN になり、戻せない
  Object.keys(Simulator.prototype).forEach(function (k) {
    var f = Simulator.prototype[k]; if (!/^set|Speed$|^feedPumps$/.test(k) || typeof f !== 'function') return;
    Simulator.prototype[k] = function () { for (var i = 0; i < arguments.length; i++) if (typeof arguments[i] === 'number' && !isFinite(arguments[i])) return false; return f.apply(this, arguments); };
  });

  var api = { createSimulator: createSimulator, PLANT_DEFINITION: DEF, BYP_DEF: BYP_DEF, INITIAL_CONDITIONS: INITIAL_CONDITIONS, Simulator: Simulator, BETA_TOTAL: BETA_TOTAL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else global.PowerPlantSimGTHTR = api;
})(typeof window !== 'undefined' ? window : globalThis);
