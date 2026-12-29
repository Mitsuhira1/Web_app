/*
 * power-sim / 2号機 PWR 412型 拡張 BOP・核計装(NIS)・炉心AFD・二次系・タービン・安全系エンジン (js/pwr-bop.js)
 * 既存の js/plants/engine-pwr.js (PowerPlantSimPWR) を変更せず外側から連動させる本番バックエンド構成。
 *
 * 実機根拠:
 *  - U.S. NRC Westinghouse Technology Systems Manual (R-304P):
 *    Ch.3.2 RCS / Ch.4.1 CVCS / Ch.5-6 ECCS(RWST・ACC・サンプ再循環) / Ch.7 制御棒バンク重なり・AFD /
 *    Ch.11-12 Excore NIS (SR N-31/32, IR N-35/36, PR N-41~44 上下部電離箱, P-6/P-10/P-7) /
 *    加圧器逃がしタンク(PRT/PORV)・二次系(復水・脱気器・高低圧加熱器・SGBD・MSR・蒸気ダンプ Tavg/圧力モード・タービン暖機/同期) /
 *    アニュラス排気(HEPA)・主蒸気N-16放射線・水素再結合・外部電源喪失(LOOP)・6.9kV非常用母線
 *  - JAEA ATOMICA「原子炉機器(PWR)の原理と構造」(02-04-01-02)
 *
 * ブラウザ (window.PwrBOP) と Node (module.exports) 両対応。
 */
(function (global) {
  'use strict';
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)
  // 指令 g へ、上がり u 秒・下がり w 秒(0⇔1)で動く。ポンプの回り上がり・惰性と、弁の開閉に使う
  function go(x, g, u, w, h) { return x == null ? g : x + clamp(g - x, -h / w, h / u); }

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function relax(v, tgt, dt, tau) { return v + (tgt - v) * (1 - Math.exp(-dt / Math.max(tau, 1e-6))); }

  function captureSim(sim) {   // 炉心の側の値を全部写す (設計値・初期条件・関数は除く。bop-common.js の captureSimProps と同じ)
    var o = {};
    Object.keys(sim).forEach(function (k) { if (k !== 'def' && k !== 'ic' && typeof sim[k] !== 'function') o[k] = sim[k]; });
    return JSON.parse(JSON.stringify(o));
  }

  var F_STEAM_TPH = 6812; // 定格蒸気・給水流量 [t/h] (3411 MWt, 6.89 MPa, 給水227℃)
  var MAX_STEP = 228;     // Westinghouse 4ループ 制御棒全行程 [step]
  var RATED_RPM = 1800;   // 4極同期機 60 Hz 定格回転数 [rpm]
  var GRID_HZ = 60.0;
  var HOLDS = [600, 1200, 1800];
  var HOLD_TMIN = { 600: 0, 1200: 140, 1800: 180 }; // 保持点昇速許可の車室メタル温度 [℃]
  var HOLD_DEXP_MAX = 2.0;
  var RATES = [0, 60, 180, 360]; // 昇速率 [rpm/分]

  // 修理・交換の監視対象設備 (12系統)
  var EQUIP = {
    seal:  'RCP シール',
    tube:  'SG 伝熱管',
    disk:  '復水器 破裂板',
    vp:    '空気抽出器',
    msr:   '湿分分離加熱器',
    mfw:   '主給水ポンプ',
    cp:    '復水ポンプ',
    ccw:   '補機冷却水ポンプ',
    edg:   '非常用ディーゼル',
    demin: 'CVCS 脱塩塔',
    sgbd:  'SG ブローダウン',
    gen:   '発電機'
  };
  var REPAIR_LIST = ['seal', 'tube', 'disk', 'vp', 'msr', 'mfw', 'cp', 'ccw', 'edg', 'demin', 'sgbd', 'gen'];
  var REPAIR_T = {
    seal: 4800, tube: 5400, disk: 2400, vp: 1800, msr: 2400, mfw: 2400,
    cp: 1800, ccw: 1800, edg: 3000, demin: 1800, sgbd: 1800, gen: 6000
  };

  // 非常用ディーゼルの回転と速度設定(js/bop-common.js の edgStep と同じ式。このファイルは単独でも動かすので写しを持つ)
  function edgStep(g, dt, rated, up, down, isl, loadIsl, loadPar) {
    if (g.run) {
      var sp = g.sp || 0, tgt = rated * (1 + (g.brk && !isl ? 0 : sp)), d = tgt - g.rpm;
      g.rpm = Math.max(0, g.rpm + Math.max(-down * dt, Math.min(up * dt, d * (1 - Math.exp(-dt / 0.8)))));
      g.brk = g.brk ? g.rpm > rated * 0.9 : g.rpm >= rated * 0.978;
      g.loadPct = g.brk ? relax(g.loadPct, isl ? loadIsl : clamp(loadPar + sp / 0.04 * 100, 0, 110), dt, 1.5) : 0;
    } else { g.rpm = Math.max(0, g.rpm - down * dt); g.brk = false; g.loadPct = Math.max(0, g.loadPct - 20 * dt); }
  }
  function edgAct(name, list) {
    var m = /^edg-sp-(up|dn)(?:-(\d))?$/.exec(name), g = m && list[m[2] ? +m[2] - 1 : 0]; if (!g) return null;
    g.sp = Math.round(clamp((g.sp || 0) + (m[1] === 'up' ? 0.005 : -0.005), -0.05, 0.05) * 1000) / 1000; return true;
  }

  // インターロック集約・除外盤 (65-01, 12項目: true = 除外, false = 使用)
  var BYP_DEF = [
    { k: 'atrip',   ja: '自動 原子炉トリップ', sub: '圧力・出力・SG 異常',  en: 'AUTO RX TRIP',     subEn: 'P·N·SG ABNORMAL' },
    { k: 'p6',      ja: 'P-6 SR高圧 保護',     sub: 'SR 未阻止 超過トリップ', en: 'P-6 SR TRIP',      subEn: 'SR UNBLOCKED HI' },
    { k: 'p10',     ja: 'P-10 低設定 保護',    sub: 'IR/PR 25% 未阻止',     en: 'P-10 LOW TRIP',    subEn: 'IR/PR 25% UNBLK' },
    { k: 'rodblk',  ja: '制御棒 引抜阻止',     sub: 'C-1/C-2/C-5',          en: 'ROD WITHDR. BLK',  subEn: 'C-1/C-2/C-5' },
    { k: 'flow',    ja: '一次流量低 トリップ', sub: 'P-7/P-8 ループ流量',    en: 'RCS FLOW LO TRIP', subEn: 'P-7/P-8 LOOP FLOW' },
    { k: 'cp',      ja: '復水ポンプ 保護',     sub: 'ホットウェル水位 低',   en: 'COND PUMP PROT',   subEn: 'HOTWELL LVL LO' },
    { k: 'fp',      ja: '主給水ポンプ 保護',   sub: '脱気器水位・圧力 低',   en: 'MFP PROT',         subEn: 'DA LVL/P LO' },
    { k: 'vactrip', ja: '真空低 トリップ',     sub: '復水器真空 低',         en: 'LOW VAC TRIP',     subEn: 'COND VAC LO' },
    { k: 'hold',    ja: 'TG 復帰・保持 阻止',  sub: '油圧・真空・暖機未完',  en: 'TG RESET/HOLD',    subEn: 'OIL·VAC·SOAK' },
    { k: 'dump',    ja: '蒸気ダンプ 開 阻止',  sub: '復水器真空 低',         en: 'DUMP OPEN BLK',    subEn: 'COND VAC LO' },
    { k: 'sync',    ja: '同期投入 阻止',       sub: '回転数・位相差 過大',   en: 'SYNC CHECK BLK',   subEn: 'SPD·PHASE DIFF' },
    { k: 'seal',    ja: 'RCP シール・油 保護', sub: 'シール水・潤滑油 喪失', en: 'SEAL/LUBE PROT',   subEn: 'SEAL·OIL LOSS' }
  ];

  // PR 4ch + IR 2ch + SR 2ch の Westinghouse Excore NIS 生成
  function makePwrNis(n0) {
    var sr = [
      { id: 'N-31', gain: 1.02, hv: n0 < 5e-5, mode: 'ok', cps: 0, rate: 0, sig: Math.max(n0, 1e-9), gate: 0, mu: 0 },
      { id: 'N-32', gain: 0.98, hv: n0 < 5e-5, mode: 'ok', cps: 0, rate: 0, sig: Math.max(n0, 1e-9), gate: 0, mu: 0 }
    ];
    sr.forEach(function (c) { c.cps = c.hv ? clamp(n0 * 1e8 * c.gain, 0.5, 1e6) : 0; });
    var ir = [
      { id: 'N-35', gain: 1.015, mode: 'ok', amp: clamp(n0 * 1e-3, 1e-11, 2e-3), rate: 0, sig: Math.max(n0, 1e-9) },
      { id: 'N-36', gain: 0.985, mode: 'ok', amp: clamp(n0 * 1e-3, 1e-11, 2e-3), rate: 0, sig: Math.max(n0, 1e-9) }
    ];
    var pr = [
      { id: 'N-41', gain: 1.004, mode: 'ok', top: n0 * 50, bot: n0 * 50, pct: n0 * 100 },
      { id: 'N-42', gain: 0.996, mode: 'ok', top: n0 * 50, bot: n0 * 50, pct: n0 * 100 },
      { id: 'N-43', gain: 1.002, mode: 'ok', top: n0 * 50, bot: n0 * 50, pct: n0 * 100 },
      { id: 'N-44', gain: 0.998, mode: 'ok', top: n0 * 50, bot: n0 * 50, pct: n0 * 100 }
    ];
    return {
      rng: 20261213,
      countTime: 10,
      sr: sr, ir: ir, pr: pr,
      p6: n0 >= 1e-5,
      p10: n0 >= 0.10,
      p7: n0 >= 0.10,
      srBlocked: n0 >= 5e-5,
      irPrLowBlocked: n0 >= 0.12,
      rodBlock: false,
      rodBlockWhy: [],
      // 物理起動 1/M
      suOn: false,   // 物理起動は手順書どおり「入」を押してから(2026-12-27)
      refCps: n0 < 0.01 ? Math.max(n0 * 1e8, 10) : null,
      invMPoints: [], // { x: boronOrStep, invM }
      ecpBoron: null,
      predBoron: null,
      hold: null
    };
  }

  function rngNext(nis) {
    var a = (nis.rng = (nis.rng + 0x6D2B79F5) | 0);
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function PwrBOP(sim, icId, opts) {
    opts = opts || {};
    this.sim = sim;
    this.icId = icId || (sim.ic && sim.ic.id) || 'rated';
    var cold = this.icId === 'cold_shutdown';
    var hzp = this.icId === 'hot_zero_power';
    var rated = !cold && !hzp;

    this.malfunctions = opts.malfunctions === true; // 見本では初期オフ(設定または手動試験でオン可)
    this.t = 0;

    // ---- 1. 核計装 NIS ----
    var st0 = sim.getState();
    this.nis = makePwrNis(st0.powerFrac);
    var NI = global.PPNukeInst;
    if (NI && NI.holdCreate) this.nis.hold = NI.holdCreate(st0.powerFrac);

    // ---- 2. 炉心・制御棒多群バンク・AFD(ΔI)・4ループ ----
    this.banks = st0.rodBanks;   // 制御群 A〜D の位置 [step]。計算は engine-pwr.js
    this.rodX0 = st0.rodInsertion;
    this.selBank = 'D'; // 'S' | 'A' | 'B' | 'C' | 'D'
    // 軸方向出力分布 (ΔI = P_top - P_bot [%定格]) と上部/下部 Xe
    this.afdTarget = rated ? -2.0 : 0.0; // 定格の目標 ΔI (やや下膨れ -2%)
    this.afdPct = rated ? -1.8 : 0.0;
    this.xeTop = rated ? 1.0 : 0.0;
    this.xeBot = rated ? 1.0 : 0.0;
    this.dnbr = rated ? 2.15 : 5.0; // 限界熱流束比 (設計基準 > 1.30)
    this.loopRcpOn = [0, 1, 2, 3].map(function (i) { return i < st0.pumpsRunning; });
    this.loops = [0, 1, 2, 3].map(function (i) {
      return {
        flowFrac: i < st0.pumpsRunning ? 1.0 : 0.03,
        tHotC: st0.tHotC, tColdC: st0.tColdC, dT: st0.tHotC - st0.tColdC,
        sgLevelPct: st0.sgLevelFrac * 100,
        sgFouling: 0.0
      };
    });

    // ---- 3. CVCS 詳細 (VCT・BAT・RMWST・抽出オリフィス・脱塩塔・RCPシール) ----
    this.cvcs = {
      vctLevel: 52.0,     // 体積制御タンク水位 [%] (通常 30〜70%)
      vctH2KPa: 210.0,    // 水素カバーガス圧 [kPaG] (通常 150〜280)
      batLevel: 78.0,     // ホウ酸タンク残量 [%] (7,000 ppm 相当)
      rmwstLevel: 82.0,   // 一次純水タンク残量 [%]
      orifice: 75,        // 抽出オリフィス [gpm]: 45 | 75 | 120
      letdownTempC: cold ? 38 : 48, // 非再生熱交換器出口温度 [℃] (CCW で冷却。>60℃で脱塩樹脂保護隔離)
      demin: [
        { use: true, cap: 0.88, regen: 0 },
        { use: false, cap: 1.0, regen: 0 }
      ],
      rcsCond: 0.12,      // 一次水導電率 [µS/cm]
      sealFlowLpm: (st0.chgPumpOn ? 30.0 : 0) * (st0.pumpsRunning > 0 ? 1 : 0.25), // 1台あたり L/min
      sealTempC: cold ? 35 : 52, // RCP 1号シール温度 [℃] (>95℃警報, >125℃シール破損→一次漏えい)
      sealLeakKgS: 0.0    // シール破損による一次冷却材漏えい [kg/s]
    };

    // ---- 4. 二次系 給水・復水・SGブローダウン ----
    this.dw = { run: false, tank: 0.76, cap: 0.90, regen: 0, cond: 0.08, flow: 0 };
    this.cst = [0.78, 0.74]; // 復水貯蔵タンク A/B
    this.mu = [{ run: false }, { run: false }]; // 補給ポンプ
    this.hw = { level: cold ? -320 : 0, auto: true, valve: cold ? 0 : 0.30 }; // ホットウェル [mm]
    this.cp = [
      { run: !cold },
      { run: rated },
      { run: false }
    ]; // 復水ポンプ CP-1〜3
    this.pol = [
      { use: true, cap: 0.85, regen: 0 },
      { use: false, cap: 1.0, regen: 0 }
    ]; // 復水脱塩器
    this.secCond = 0.10; // 二次系導電率 [µS/cm]
    this.lphOn = !cold;  // 低圧給水加熱器
    this.hphOn = rated;  // 高圧給水加熱器
    this.da = {
      level: cold ? 0.5 : 2.1,   // 脱気器水位 [m] (定格 2.1m, トリップ <0.5m)
      press: cold ? 0.10 : 0.72, // 脱気器圧力 [MPa]
      lvAuto: true, lvValve: cold ? 0 : 0.48,
      stAuto: true, stValve: cold ? 0 : 0.50
    };
    this.mfwStartPump = hzp; // 起動用電動主給水ポンプ (S-MFP)
    this.lvlMode = { oneElem: cold || hzp, mainValve: rated };
    this.sgbd = { open: rated, flowPct: rated ? 50 : 0 }; // SG ブローダウン (0..100%)
    this.feedTempC = cold ? 35 : (rated ? 227 : 165);

    // ---- 5. タービン・MSR・復水器・発電機 ----
    this.tb = {
      lube: !cold,
      ehc: !cold,
      drainOpen: cold || hzp,
      auxSt: !cold,
      gland: !cold,
      tgear: hzp,
      msrOn: rated,        // 湿分分離加熱器 (MSR)
      msrTempC: rated ? 266 : (hzp ? 140 : 40),
      moisturePct: rated ? 0.8 : 0.0,
      rpm: rated ? RATED_RPM : (hzp ? 4 : 0),
      rpmRef: rated ? RATED_RPM : 0,
      hold: rated ? 1800 : 600,
      rate: 2,             // 1=遅 2=中 3=速
      autoRoll: rated,
      rolling: rated,
      metalT: cold ? 40 : (hzp ? 175 : 272),
      bearingT: cold ? 30 : (hzp ? 42 : 66),
      vib: cold ? 0 : (hzp ? 0.7 : 1.4),
      dexp: cold ? 0 : (hzp ? 0.1 : 0.5),
      turned: cold ? 0 : 600,
      bowed: 0,
      brk: rated,
      phase: 0,            // 同期検定器位相 [-180..180 deg]
      genHz: rated ? GRID_HZ : 0,
      genKv: rated ? 22.0 : 0,
      avrOn: !cold,
      avrKvSet: 22.0,
      h2PressMPa: 0.40,    // 発電機水素圧 [MPa]
      h2PurityPct: 98.5
    };
    this.cond = {
      vac: cold ? 0 : (hzp ? 94.0 : 96.2), // 真空度 [kPa] (101.3 - 背圧kPa, 定格 ~96 kPa = 背圧 5 kPa)
      cw: [{ run: !cold }, { run: rated }, { run: false }],
      vp: !cold,           // 空気抽出器/真空ポンプ
      vbOpen: cold         // 真空破壊弁
    };
    this.dump = {
      mode: rated ? 'tavg' : 'press', // 'tavg' | 'press' | 'man'
      pSetMPa: rated ? 7.15 : 7.5,   // 無負荷では 1 次系を約 291 ℃ に保つ圧力 (7.15 MPa だと 288 ℃ まで冷え、零出力が 5% まで上がる)
      manFrac: 0
    };

    // ---- 6. 安全系・補機冷却・電源・インターロック ----
    this.safe = {
      rwstPct: 95.0,        // 燃料取替用水タンク残量 [%] (1500 m3)
      sumpPct: 4.0,         // 格納容器サンプ水位 [%]
      recircMode: false,    // false = RWST 吸込, true = 格納容器サンプ再循環
      accPressMPa: 4.25,    // 蓄圧注入タンク窒素圧 [MPa]
      accLevelPct: 68.0,    // 蓄圧注入タンク水位 [%]
      accIsoOpen: !cold,    // 蓄圧注入タンク電動隔離弁 (低温停止時は誤注入防止で閉)
      accFlowTh: 0,
      ccw: [{ run: true }, { run: rated }], // 原子炉補機冷却水ポンプ A/B
      sw:  [{ run: true }, { run: rated }], // 海水ポンプ A/B
      ccwTempC: cold ? 24 : 32,
      edg: [
        { run: false, rpm: 0, brk: false, loadPct: 0 },
        { run: false, rpm: 0, brk: false, loadPct: 0 }
      ],
      loopLost: false,      // 外部電源喪失フラグ (テスト/トラブル用)
      battPct: 100          // 直流電源 (蓄電池) 残量 [%]。充電器は非常用母線から受電
    };
    // 加圧器逃がしタンク PRT・逃がし弁 PORV (Westinghouse R-304P Ch.3.2)
    this.prt = {
      levelPct: 72.0,       // 通常 70〜75%
      tempC: cold ? 32 : 39,
      pressKPa: 120.0       // 窒素カバー圧 (破裂板 ~700 kPa)
    };
    // アニュラス排気フィルタ・主蒸気管 N-16 放射線・水素再結合器 (PWR 格納容器換気監視)
    this.vent = {
      damperOpen: true,
      hepaDpKPa: 0.45,      // フィルタ差圧 [kPa] (>2.0 で目詰まり・取替推奨)
      n16Rad: 0.12,         // 主蒸気管 N-16 放射線 [µSv/h] (SG伝熱管異常で急上昇)
      h2Recomb: false
    };

    // インターロック除外状態 (冷態停止は安全側=すべて使用で開始、任意に除外可能)
    this.byp = {};
    BYP_DEF.forEach(function (d) { this.byp[d.k] = false; }, this);

    // 補機配管弁 (5区画目: 復水・MSR・SGBD・安全系・CCW/SW 用、0..1・電動時間ストローク対応)
    this.xv = {
      cw1: !cold ? 1 : 0, cw2: rated ? 1 : 0, cw3: 0,
      cp1: !cold ? 1 : 0, cp2: rated ? 1 : 0, cp3: 0,
      vb: cold ? 1 : 0,
      msrV: rated ? 1 : 0,
      sgbdV: rated ? 1 : 0,
      rwstV: !cold ? 1 : 0, sumpV: 0,
      accV: !cold ? 1 : 0,
      ccwV: 1, swV: 1
    };
    this.xvT = {};
    this._xvDead = { siDry: 0 };

    // ---- 7. 記録・保守・故障・収支 ----
    this.broken = {};
    this.reports = [];
    this.repSeq = 0;
    this.tSinceFault = 0;
    this.alarmHist = []; // { t, tag, msg, lv }
    this._prevAlarms = {};
    this.money = {
      bal: 50000,   // 千円単位 (表示は ×1000 で ¥)
      sales: 0,
      fuel: 0,
      chem: 0,
      repair: 0
    };
    this.msgs = [];
    this.snapshots = []; // 自動巻き戻し (模擬 5分ごと、最大12件)
    this._lastAutoSnapT = 0;

    // エンジン側の初期整合 (cold_shutdown で MFW は停止開始)
    if (cold) {
      sim.mfwCmd = [false, false];
      sim.turbineTripped = true;
      sim.tgRoll = false;
      sim.breakerClosed = false;
      sim.tgSpeedFrac = 0;
    } else if (hzp) {
      sim.mfwCmd = [false, false];
      sim.turbineTripped = false;
      sim.tgRoll = false;
      sim.breakerClosed = false;
      sim.tgSpeedFrac = 0;
    }
  }

  PwrBOP.prototype._byp = function (k) { return !!(this.byp && this.byp[k]); };
  PwrBOP.prototype._msg = function (txt) {
    this.msgs.push({ t: this.sim ? this.sim.t : this.t, msg: txt });
    if (this.msgs.length > 50) this.msgs.shift();
    if (this.sim && this.sim._event) this.sim._event('BOP', txt);
  };
  PwrBOP.prototype._reportFault = function (eq, what, name, dur) {
    this.broken[eq] = true;
    var existing = this.reports.some(function (r) { return r.eq === eq && r.st !== 'done'; });
    if (!existing) {
      this.repSeq++;
      this.reports.unshift({
        id: this.repSeq, t: this.sim.t, eq: eq,
        name: name || EQUIP[eq] || eq, what: what || '機器異常', st: 'new', left: 0, dur: dur || 0
      });
      if (this.reports.length > 12) this.reports.pop();
    }
    this._msg((name || EQUIP[eq] || eq) + ': ' + (what || '故障'));
  };

  // ---- 外部ラッパー step: sim.step の前後で物理とインターロックを完全統合 ----
  /* 外部電源喪失 (LOOP) と全交流電源喪失 (SBO)。根拠と推定:
   *  - 外部電源を失うと常用母線 (A/B) の電動機 (RCP・復水・循環水など) が止まり、非常用ディーゼルが母線の不足電圧で自動起動して
   *    非常用母線 (SA/SB) に約 10 秒で並列する。母線の電動機の停止は js/motor-bus.js が受け持つ。
   *  - 非常用ディーゼルも起動しないと全交流電源喪失。米国の SBO 規則 (10 CFR 50.63) は 4 時間または 8 時間の対処能力を求めており、
   *    ここでは蓄電池を 8 時間で使い切るとした (推定)。蓄電池が尽きるとタービン動補助給水ポンプの制御ができなくなる (福島第一 2006 年以降の教訓)。
   *  - 電動の補助給水ポンプ A/B はそれぞれ非常用母線 SA/SB、充てんポンプはどちらかの非常用母線から受電する。 */
  PwrBOP.prototype._acPower = function (h) {
    var sf = this.safe, sim = this.sim, self = this;
    var gl = !!(sim._fhas && sim._fhas('grid.loss'));
    if (gl && !this._gridF) { this._gridF = true; if (!sf.loopLost) this.act('loop-lost'); }
    if (!gl && this._gridF) { this._gridF = false; if (sf.loopLost) this.act('loop-ok'); }
    var nFail = sim._fhas && sim._fhas('edg.fail') ? Math.min(2, Math.round(sim._fsum('edg.fail'))) : 0;
    sf.edg.forEach(function (g, i) {
      if (i < nFail && g.run) { g.run = false; self._msg('非常用ディーゼル EDG-' + 'AB'[i] + ' 起動失敗'); }
    });
    if (sf.loopLost) {
      if (!this._edgAuto) {
        this._edgAuto = true;
        sf.edg.forEach(function (g, i) { if (i >= nFail && !g.run) g.run = true; });
        this._msg('非常用ディーゼル 自動起動 (非常用母線 不足電圧)');
        // 負荷投入の順序 (シーケンサ): 喪失時に回っていた非常用母線の補機を、ディーゼルが並列したら入れ直す
        this._seq = { ccw: sf.ccw.map(function (p) { return !!p.run; }), sw: sf.sw.map(function (p) { return !!p.run; }), chg: !!sim.chgPumpOn, done: [false, false] };
        if (!sim.scramActive && typeof sim.az5 === 'function') { sim.az5(); this._msg('原子炉トリップ (RCP 母線 不足電圧)'); }
        // 補助給水は外部電源喪失 (母線 不足電圧) でも自動起動する (Westinghouse 4 ループの標準)
        if (!sim.afwOn) { sim.afwOn = true; if (typeof sim.valveCmd === 'function') sim.valveCmd('afwTs', true); sim._event('AFW_START', '補助給水ポンプ 自動起動 (母線 不足電圧)'); }
      }
    } else this._edgAuto = false;
    var sa = !sf.loopLost || sf.edg[0].brk, sb = !sf.loopLost || sf.edg[1].brk;
    if (sf.loopLost && this._seq) [sa, sb].forEach(function (on, i) {
      var q = self._seq; if (!on || q.done[i]) return; q.done[i] = true;
      if (q.ccw[i]) sf.ccw[i].run = true; if (q.sw[i]) sf.sw[i].run = true;
      if (q.chg && !sim.chgPumpOn) sim.setChgPump(true);
      self._msg('非常用母線 S' + 'AB'[i] + ' 負荷投入 (EDG-' + 'AB'[i] + ')');
    });
    if (!sf.loopLost) this._seq = null;
    this.busSA = sa; this.busSB = sb;
    sim.afwBus = [sa, sb];
    if (!sa && !sb && sim.chgPumpOn) { sim.setChgPump(false); this._msg('充てんポンプ 停止 (非常用母線 無電圧)'); }
    var sboNow = sf.loopLost && !sa && !sb;
    sim.acLost = sboNow;
    this._sboT = sboNow ? (this._sboT || 0) + h : 0;   // ディーゼルの並列 (約 10 秒) を待ってから宣言
    if (sboNow && this._sboT > 30 && !this._sboMsg) { this._sboMsg = true; this._msg('全交流電源喪失 (SBO): 直流電源 (蓄電池) で対応中。タービン動補助給水で SG から除熱してください'); }
    if (!sboNow) this._sboMsg = false;
    if (sf.battPct == null) sf.battPct = 100;
    var b0 = sf.battPct;
    if (sboNow) sf.battPct = Math.max(0, sf.battPct - 100 / (8 * 3600) * h);
    else sf.battPct = Math.min(100, sf.battPct + 100 / (4 * 3600) * h);
    [50, 25].forEach(function (lv) { if (b0 > lv && sf.battPct <= lv) self._msg('直流電源 (蓄電池) 残量 ' + lv + '%'); });
    if (b0 > 0 && sf.battPct <= 0) this._msg('直流電源 枯渇: タービン動補助給水ポンプの制御不能 (停止)');
    sim.dcLost = sf.battPct <= 0;
    var sgF = sim.sgMassKg / sim.def.sgInventoryRatedKg;
    if (sgF < 0.05 && !this._sgDryMsg) { this._sgDryMsg = true; this._msg('SG ドライアウト: 2次側からの除熱 喪失 (1次系 昇温)'); }
    if (sgF > 0.2) this._sgDryMsg = false;
  };

  var XV_META = {
    vb: { sec: 10, pwr: 'DC', label: '真空破壊弁' },
    cp1: { sec: 15, pwr: 'AC', label: 'CP-1 出口弁' }, cp2: { sec: 15, pwr: 'AC', label: 'CP-2 出口弁' }, cp3: { sec: 15, pwr: 'AC', label: 'CP-3 出口弁' },
    cw1: { sec: 20, pwr: 'AC', label: 'CWP-1 吐出弁' }, cw2: { sec: 20, pwr: 'AC', label: 'CWP-2 吐出弁' }, cw3: { sec: 20, pwr: 'AC', label: 'CWP-3 吐出弁' },
    msrV: { sec: 15, pwr: 'AC', label: 'MSR 加熱蒸気弁' }, sgbdV: { sec: 12, pwr: 'AC', label: 'SG ブローダウン弁' },
    rwstV: { sec: 18, pwr: 'DC', label: 'RWST 吸込弁' }, sumpV: { sec: 18, pwr: 'DC', label: 'サンプ再循環弁' },
    accV: { sec: 20, pwr: 'AC', label: 'ACC 隔離弁' }, ccwV: { sec: 15, pwr: 'AC', label: 'CCW 隔離弁' }, swV: { sec: 15, pwr: 'AC', label: 'SW 海水弁' }
  };
  PwrBOP.prototype._xvPowerLost = function (id) {
    var m = XV_META[id] || { pwr: 'AC' };
    if (m.pwr === 'DC') return this.sim.dcLost ? 'DC 電源喪失 (操作不能)' : null;
    return this.sim.acLost ? 'AC 電源喪失 (操作不能)' : null;
  };
  PwrBOP.prototype._xvLock = function (id, open) {
    if (open && id === 'sumpV' && (this.xv.rwstV || 0) > 0.1) return 'RWST 吸込弁を閉めてから開く (逆流防止)';
    if (open && id === 'rwstV' && (this.xv.sumpV || 0) > 0.1) return 'サンプ再循環弁を閉めてから開く (逆流防止)';
    if (open && id === 'sumpV' && this.safe.sumpPct < 10) return 'CV サンプ水位低 (<10%)';
    return null;
  };
  PwrBOP.prototype.xvInfo = function (id) {
    if (!(id in this.xv)) return null;
    var m = XV_META[id] || { pwr: 'AC', label: id };
    var t = this.xvT && this.xvT[id] != null ? this.xvT[id] : null;
    return {
      id: id, label: m.label, pos: this.xv[id] || 0, go: t, pwr: m.pwr, fail: null, dp: null,
      lockOpen: this._xvLock(id, true), lockClose: this._xvLock(id, false),
      powerLost: this._xvPowerLost(id), stuck: false
    };
  };
  // 弁へ指令を出す。開度は _stepXv が時間をかけて動かす
  PwrBOP.prototype._xvGo = function (id, to) { if (!this.xvT) this.xvT = {}; this.xvT[id] = this.xv[id] === to ? null : to; };
  PwrBOP.prototype._pumpBad = function (key) { var g = this.sim._pg; return !!(g && g[key] && g[key].broken); };
  PwrBOP.prototype._stepXv = function (h) {
    if (!this.xvT) this.xvT = {};
    if (!this._xvDead) this._xvDead = { siDry: 0 };
    var self = this, cd = this.cond, tb = this.tb, sf = this.safe;
    Object.keys(this.xvT).forEach(function (k) {
      var to = self.xvT[k]; if (to == null) return;
      if (self._xvPowerLost(k)) { self.xvT[k] = null; return; }
      var sec = (XV_META[k] && XV_META[k].sec) || 15;
      var d = h / sec, p = self.xv[k] || 0;
      if (Math.abs(to - p) <= d) { self.xv[k] = to; self.xvT[k] = null; }
      else self.xv[k] = p + (to > p ? d : -d);
      // 灯・指令は行き先で決める (動いている間に点いたり消えたりしない)。流れは開度 xv に従う
      if (k === 'vb') cd.vbOpen = to > 0.5;
      if (k === 'msrV') tb.msrOn = to > 0.5;
      if (k === 'sgbdV') self.sgbd.open = to > 0.5;
      if (k === 'accV') sf.accIsoOpen = to > 0.5;
    });
    // CP / CWP: 吐出弁を閉じたまま回すと締切運転の過熱、ホットウェルが極端に低いまま回すとキャビテーションで壊れる (計算は pipe-valves.js の stepPumpGuard)
    var PVG = global.PPValves || (typeof require === 'function' ? require('./plants/pipe-valves.js') : null);
    var pg = function (c, key, xv, nm, low) {
      PVG.stepPumpGuard(self.sim, key, h, { run: c.run, disch: self.xv[xv] || 0, headOk: !low, cavSec: 20, deadSec: 120, name: nm, onBreak: function () { c.run = false; } });
      if (c.run && self._pumpBad(key)) c.run = false;
    };
    if (PVG) {
      this.cp.forEach(function (c, k) { pg(c, 'cp' + (k + 1), 'cp' + (k + 1), '復水ポンプ CP-' + (k + 1), self.hw.level < -370); });
      cd.cw.forEach(function (c, k) { pg(c, 'cw' + (k + 1), 'cw' + (k + 1), '循環水ポンプ CWP-' + (k + 1), false); });
    }
    // 安全注入(SI)運転中に RWST/サンプ両方閉 → 空運転キャビテーション警報・停止
    if (this.sim.siCmd && (this.xv.rwstV || 0) < 0.08 && (this.xv.sumpV || 0) < 0.08) {
      this._xvDead.siDry += h;
      if (this._xvDead.siDry >= 15) { this.sim.siCmd = false; this._xvDead.siDry = 0; this._msg('安全注入ポンプ キャビテーション停止 (RWST/サンプ吸込弁 双方閉)'); }
    } else this._xvDead.siDry = Math.max(0, this._xvDead.siDry - h * 2);
  };

  PwrBOP.prototype.step = function (dtReal, timeScale) {
    var scale = (timeScale == null) ? 1 : timeScale;
    var dt = Math.max(0, dtReal) * scale;
    if (dt <= 0) return this.getState();

    // サブステップは最大 2 秒刻みで BOP 物理を積分しつつ sim.step を呼ぶ
    var rem = dt, guard = 0;
    while (rem > 1e-9 && guard++ < 5000) {
      var h = Math.min(rem, 1.0);
      this._stepOnce(h);
      rem -= h;
    }
    return this.getState();
  };

  PwrBOP.prototype._stepOnce = function (h) {
    var sim = this.sim;
    var d = sim.def;
    this._acPower(h);
    this._stepXv(h);

    // 1) インターロック「自動トリップ除外」時、sim 内部トリップを抑止するための退避
    var prevScram = sim.scramActive;
    var prevTgt = sim.rodTarget;
    var prevSbTgt = sim.sbTarget;

    // 2) 給水系・復水系からの実給水能力制約を sim に反映
    var cpRun = this.cp.filter(function (c) { return c.run; }).length;
    var daOk = this.da.level >= 0.45 && this.da.press >= 0.08;
    // 電動起動給水ポンプ + 主給水ポンプ A/B
    var steamAvailForMfp = sim.sgPressureMPa >= 1.2;
    if (!this._byp('fp')) {
      if (!daOk) {
        if (sim.mfwCmd[0] || sim.mfwCmd[1]) { sim.mfwCmd[0] = false; sim.mfwCmd[1] = false; this._msg('主給水ポンプ トリップ (脱気器水位/圧力低)'); }
        if (this.mfwStartPump) { this.mfwStartPump = false; this._msg('起動給水ポンプ トリップ (脱気器水位低)'); }
      }
      if (!steamAvailForMfp && (sim.mfwCmd[0] || sim.mfwCmd[1])) {
        // タービン駆動 MFP は駆動蒸気圧 1.2 MPa 未満では回せない
        sim.mfwCmd[0] = false; sim.mfwCmd[1] = false;
        this._msg('主給水ポンプ停止 (駆動蒸気圧不足 <1.2 MPa)');
      }
    }
    if (!this._byp('cp') && this.hw.level < -300 && cpRun > 0) {
      this.cp.forEach(function (c) { c.run = false; });
      cpRun = 0;
      this._msg('復水ポンプ トリップ (ホットウェル水位低)');
    }

    // 給水温度 (LPH / HPH 連動)
    var tFeedTarget = 35;
    if (cpRun > 0) tFeedTarget = 42 + (this.lphOn ? 85 : 0) + (this.da.press > 0.25 ? 38 : 0) + (this.hphOn && sim.n > 0.08 ? 62 : 0);
    this.feedTempC = relax(this.feedTempC, tFeedTarget, h, 45);
    d.hFeed = 4.25 * this.feedTempC;

    // 蒸気ダンプモード (Tavg / 蒸気圧 / 手動) と真空阻止
    var vacOkForDump = this.cond.vac >= 60 && !this.broken.disk;
    sim.dumpTavg = 0;
    if (!vacOkForDump && !this._byp('dump')) {
      sim.bpvMan = 0; // 復水器真空低でダンプ閉止
    } else if (this.dump.mode === 'man') {
      sim.bpvMan = clamp(this.dump.manFrac, 0, 1);
    } else if (this.dump.mode === 'press') {
      var errP = sim.sgPressureMPa - this.dump.pSetMPa;
      sim.bpvMan = clamp(errP / 0.35, 0, 1);
    } else {
      // Tavg モード (負荷喪失・過温度時に Tavg > Tref + 3℃ で自動開)
      var tRef = sim.tRefC != null ? sim.tRefC : sim.tAvgC;   // 始めの 1 刻みは基準の温度がまだ無いので、ダンプを開けない
      var errT = sim.tAvgC - (tRef + 3.0);
      sim.dumpTavg = clamp(errT / 10.0, 0, 1); sim.bpvMan = -1;   // 圧力の制御と、開きの大きい方が効く (前は切り替わる時に弁が一度閉じて、また開いていた)
    }

    // 起動用電動給水ポンプ (S-MFP) が動いていれば低出力時の最低給水 (25%容量) を確保
    var savedMfw0 = sim.mfwCmd[0];
    var usedStartPumpHack = false;
    if (this.mfwStartPump && !sim.mfwCmd[0] && !sim.mfwCmd[1] && daOk) {
      sim.mfwCmd[0] = true;
      usedStartPumpHack = true;
    }

    sim.p14Byp = this._byp('atrip'); sim.flowByp = this._byp('flow');
    sim.cstEmpty = this.cst[0] + this.cst[1] < 0.04;
    // ---- 3) コア物理ステップ実行 (engine-pwr.js) ----
    sim.step(h, 1);

    if (usedStartPumpHack) {
      sim.mfwCmd[0] = savedMfw0;
      sim.feedFlowFrac = Math.min(sim.feedFlowFrac, 0.28);
    }

    // 自動トリップ除外の反映 (engine-pwr 内部の自動スクラムを打ち消す。手動 az5 は this._manualScram で通す)
    if (this._byp('atrip') && !prevScram && sim.scramActive && !this._manualScram) {
      sim.scramActive = false;
      sim.scramLatched = false;
      sim.rodTarget = prevTgt;
      sim.sbTarget = prevSbTgt;
      sim.turbineTripped = false;
    }
    this._manualScram = false;

    this.t = sim.t;
    var st = sim.getState();

    // ---- 4) 制御棒 4 群の位置 (engine-pwr.js の計算を写す) ----
    this.banks = st.rodBanks;

    // ---- 5) 軸方向出力偏差 (AFD / ΔI) & Xe 軸方向振動 ----
    // D群挿入は上部出力を押し下げる (ΔI を負へ)。温度差は上部が高温で負の MTC によりわずかに下部偏り。
    var dFrac = this.banks.D / MAX_STEP; // 1=全引抜, 0=全挿入
    var rodTilt = (dFrac - 0.75) * 28.0; // D群挿入で負、引抜で正 (定格 D≈171step で中立)
    var tempTilt = -2.0 * st.thermalFrac;
    var xeTilt = -18.0 * (this.xeTop - this.xeBot); // 上部 Xe が多いと下部出力が上がる
    var afdEq = clamp((rodTilt + tempTilt + xeTilt) * Math.min(1, st.powerFrac * 4 + 0.15), -35, 35);
    this.afdPct = relax(this.afdPct, afdEq, h, 25);
    // 上部/下部 Xe の簡易 2ノード方程式 (PWR の軸方向 Xe 振動を再現)
    var pTop = clamp(st.powerFrac * (1 + this.afdPct / 100), 0, 2);
    var pBot = clamp(st.powerFrac * (1 - this.afdPct / 100), 0, 2);
    var lamXe = Math.LN2 / (9.14 * 3600), burn = 8.2e-5;
    this.xeTop = clamp(this.xeTop + ((lamXe + burn) * st.iodine * (1 + this.afdPct / 220) - (lamXe + burn * pTop) * this.xeTop) * h, 0, 5);
    this.xeBot = clamp(this.xeBot + ((lamXe + burn) * st.iodine * (1 - this.afdPct / 220) - (lamXe + burn * pBot) * this.xeBot) * h, 0, 5);
    // 定常運転の目標 AFD 帯域 (±5% 幅) と DNBR (限界熱流束比)
    this.afdTarget = -2.0 * st.thermalFrac;
    var afdDev = Math.abs(this.afdPct - this.afdTarget);
    // AFD の時間制限 (Westinghouse の許認可文書の技術仕様書 3/4.2.1。目標帯域 ±5 %):
    //   帯の外にいる時間を、出力 50 % 以上は 1 分につき 1 分、15〜50 % は 0.5 分と数え、24 時間の合計が 1 時間を超えたら 50 % 未満へ下げる。
    //   90 % 以上では 15 分以内に帯へ戻すか、90 % 未満へ下げる。10 分ごとの箱 144 個で 24 時間を数える
    var bin = Math.floor(sim.t / 600), pf = st.powerFrac;
    this.afdPen = (this.afdPen || []).filter(function (x) { return x[0] > bin - 144; });
    if (afdDev > 5 && pf >= 0.15) {
      var lastPen = this.afdPen[this.afdPen.length - 1];
      if (!lastPen || lastPen[0] !== bin) this.afdPen.push(lastPen = [bin, 0]);
      lastPen[1] += (pf >= 0.5 ? 1 : 0.5) * h / 60;
    }
    this.afdPenMin = this.afdPen.reduce(function (a, x) { return a + x[1]; }, 0);
    this.afdOutMin = afdDev > 5 && pf >= 0.9 ? (this.afdOutMin || 0) + h / 60 : 0;   // 90 % 以上で続けて外れている時間
    var dnbrRaw = 2.25 / Math.max(st.coreHeatFrac, 0.15) * clamp(st.flowFrac, 0.25, 1.1) * (1 - clamp(afdDev / 55, 0, 0.45)) * clamp(st.primaryPressureMPa / 15.51, 0.5, 1.15);
    this.dnbr = clamp(dnbrRaw, 0.8, 9.99);

    // ---- 6) 核計装 (NIS: SR 2ch / IR 2ch / PR 4ch + P-6/P-10/P-7) ----
    this._stepNis(st, h);

    // ---- 7) 4ループ個別温度・流量・SG 細管 ----
    var tr = st.rcpTripped || [false, false, false, false];
    var tubePenalty = this.broken.tube ? 0.12 : 0;
    for (var li = 0; li < 4; li++) {
      var lp = this.loops[li];
      var on = this.loopRcpOn[li] && !tr[li];
      var tgtF = on ? 1.0 : 0.04;
      lp.flowFrac = relax(lp.flowFrac, tgtF, h, on ? 4 : 12);
      var fiv = sim.pvF('fiv' + (li + 1)), msiv = sim.pvF('msiv' + (li + 1));
      var loopDt = (d.tHotRatedC - d.tColdRatedC) * st.coreHeatFrac / Math.max(lp.flowFrac, 0.18) * (1 + (li - 1.5) * 0.008);
      lp.tHotC = st.tAvgC + loopDt * 0.5;
      lp.tColdC = st.tAvgC - loopDt * 0.5;
      lp.dT = loopDt;
      var sgBias = (fiv - msiv) * 6.0 + (li - 1.5) * 0.6;
      if (li === (st.sgtrSG || 1) - 1) sgBias += (st.sgtrBias || 0) * 100;   // SG 伝熱管破断: 破損 SG の水位が上がる
      lp.sgLevelPct = clamp(st.sgLevelFrac * 100 + sgBias, 10, 150);
      // 二次系導電率が高いと SG 汚れ進行
      if (this.secCond > 0.5 && st.thermalFrac > 0.1) lp.sgFouling = clamp(lp.sgFouling + (this.secCond - 0.5) * 2e-5 * h, 0, 0.3);
      else if (this.sgbd.open && this.sgbd.flowPct > 30) lp.sgFouling = Math.max(0, lp.sgFouling - 1e-5 * h);
    }

    // ---- 8) 補機冷却水 CCW / 海水 SW / 非常用ディーゼル EDG ----
    var swRun = RFN(this.safe.sw) * Math.min(1, this.xv.swV / 0.3);
    var ccwRun = RFN(this.safe.ccw) * Math.min(1, this.xv.ccwV / 0.3) * (this.broken.ccw ? 0.5 : 1);
    if (sim.rhrCmd && sim.primaryPressureMPa > 4.7) { sim.stopSafety('rhr'); this._msg('余熱除去 自動停止 (一次圧力 4.7 MPa 超: 入口弁 閉)'); }   // 実機の入口弁の自動閉 (約 680 psig)。余熱除去の配管は低圧用
    var ccwHeat = 1.0 + st.thermalFrac * 2.5 + (st.rhrMW || 0) * 0.07;   // 余熱除去 50 MW で 3.5
    sim.rhrSinkC = 200 + (this.safe.ccwTempC - 200) * Math.min(1, ccwRun);   // 補機冷却水が止まると余熱除去の冷却器は冷やせない
    var ccwCool = swRun * 2.4 * Math.max(0, this.safe.ccwTempC - 20) / 14;
    var ccwTgt = swRun > 0.1 && ccwRun > 0.1 ? (22 + ccwHeat * 3.0 / Math.max(swRun * 0.7, 0.5)) : 75;
    this.safe.ccwTempC = clamp(relax(this.safe.ccwTempC, ccwTgt, h, swRun > 0 ? 40 : 120), 18, 90);
    // EDG 昇速 (起動後 10 秒で定格 900 rpm・遮断器投入)
    this.safe.edg.forEach(function (g, idx) {
      if (idx === 0 && this.broken.edg) { var k0 = g.run; g.run = false; edgStep(g, h, 900, 90, 60, false, 0, 0); g.run = k0; }
      else edgStep(g, h, 900, 90, 60, this.safe.loopLost, 62, 12);   // 補機が順に入って負荷が増える
    }, this);

    // ---- 9) CVCS 詳細・RCP シール注入水・シール破損物理 ----
    var cv = this.cvcs;
    var chgActive = st.chgPumpOn && sim.pvF('chg') > 0.1;
    var ltdActive = st.ltdOpen && sim.pvF('ltd') > 0.1;
    // 抽出温度は CCW で冷却
    cv.orifF = go(cv.orifF, cv.orifice / 75, 8, 8, h);   // 抽出オリフィスの弁 (選んだ組へ数秒で切り替わる)
    var ltdTgt = ltdActive ? (ccwRun > 0.1 ? (this.safe.ccwTempC + 14 + (cv.orifF - 1) * 9) : 135) : 35;
    cv.letdownTempC = relax(cv.letdownTempC, ltdTgt, h, 30);
    // 抽出温度高 (>65℃) で脱塩塔保護のため自動バイパス・導電率悪化
    var deminOk = !this.broken.demin && cv.letdownTempC < 65 && cv.demin.some(function (x) { return x.use && x.cap > 0.05 && x.regen <= 0; });
    cv.demin.forEach(function (x) {
      if (x.regen > 0) { x.regen = Math.max(0, x.regen - h); if (x.regen === 0) x.cap = 1.0; }
      else if (x.use && ltdActive) x.cap = Math.max(0, x.cap - 1.5e-6 * h);
    });
    cv.rcsCond = clamp(relax(cv.rcsCond, deminOk ? 0.12 : 1.8, h, 180), 0.05, 5.0);
    // VCT・BAT・RMWST 水位収支
    if (st.boronMode === 'borate' && chgActive) {
      // 一次系 約 230 t を 7,000 ppm のほう酸水で濃くする。タンクは 180 m³ (満水)
      cv.batLevel = Math.max(0, cv.batLevel - sim.boronRatePpmPerMin / 60 * 230 / (7000 - st.boronPpm) / 180 * 100 * h);
      if (cv.batLevel <= 0.1) { sim.setBoronMode('none'); this._msg('ホウ酸タンク空 (濃縮停止)'); }
    } else if (st.boronMode === 'dilute' && chgActive) {
      cv.rmwstLevel = Math.max(0, cv.rmwstLevel - sim.boronRatePpmPerMin / 60 * 230 / Math.max(st.boronPpm, 200) / 750 * 100 * h);   // 一次純水タンク 750 m³
      if (cv.rmwstLevel <= 0.1) { sim.setBoronMode('none'); this._msg('一次純水タンク空 (希釈停止)'); }
    }
    var vctDelta = ((ltdActive ? cv.orifF : 0) - RF(sim, 'chgPumpOn') * Math.min(1, sim.pvF('chg'))) * 0.06;
    cv.vctLevel = clamp(cv.vctLevel + vctDelta * h + (52 - cv.vctLevel) * (chgActive && ltdActive ? 0.01 * h : 0), 5, 95);
    // RCP シール注入水とサーマルバリア冷却 (CCW)
    var sealInj = chgActive ? 30.0 : 0.0;
    cv.sealFlowLpm = relax(cv.sealFlowLpm, sealInj, h, 5);
    var sealTgt = (sealInj > 10) ? (this.safe.ccwTempC + 18) : (ccwRun > 0.1 ? 78 : Math.min(260, st.tColdC * 0.85));
    cv.sealTempC = relax(cv.sealTempC, sealTgt, h, 35);
    // シール冷却完全喪失 (充てん停止 かつ CCW 停止、かつ一次圧高温) → シール破損・一次系漏えい
    if (cv.sealTempC > 125 && st.primaryPressureMPa > 5.0 && !this.broken.seal) {
      if (!this._byp('seal') && st.pumpsRunning > 0) {
        // 保護有効時は RCP 自動停止で破損遅延
        this.loopRcpOn = [false, false, false, false];
        sim.setPumpsRunning(0);
        this._msg('RCP トリップ (シール温度異常高 >125℃)');
      } else {
        this._reportFault('seal', 'RCP 1号シール破損 (一次冷却材漏えい)');
      }
    }
    cv.sealLeakKgS = this.broken.seal ? (1.8 * clamp(st.primaryPressureMPa / 15.5, 0.1, 1.2)) : 0;
    if (cv.sealLeakKgS > 0) {
      // 一次系漏えい → 加圧器水位低下 & 格納容器へ蒸気流入・サンプ水位上昇
      sim.pressurizerLevelFrac = clamp(sim.pressurizerLevelFrac - cv.sealLeakKgS * 1.2e-4 * h, 0.05, 0.95);
      sim.cvSteamKg = (sim.cvSteamKg || 0) + cv.sealLeakKgS * 0.35 * h;
      this.safe.sumpPct = clamp(this.safe.sumpPct + cv.sealLeakKgS * 0.008 * h, 0, 100);
    }

    // ---- 10) 安全系: RWST 残量・サンプ再循環・蓄圧注入タンク ACC ----
    var sf = this.safe;
    var rwstDrawTh = 0;
    if (!sf.recircMode) {
      rwstDrawTh = 900 * RF(sim, 'siCmd') + 650 * RF(sim, 'cvsCmd');
      if (rwstDrawTh > 0) {
        var drawPct = (rwstDrawTh / 3600) / 1500 * 100 * h * 6; // 体感のため時間圧縮 ×6
        sf.rwstPct = Math.max(0, sf.rwstPct - drawPct);
        sf.sumpPct = Math.min(100, sf.sumpPct + drawPct * 0.85);
        if (sf.rwstPct < 2) {
          if (st.siCmd) { sim.stopSafety('si'); this._msg('安全注入停止: RWST 枯渇 (サンプ再循環へ切替必要)'); }
          if (st.cvsCmd) { sim.stopSafety('cvs'); this._msg('CVスプレイ停止: RWST 枯渇'); }
        }
      }
    } else {
      // サンプ再循環モード: サンプ水位 >= 15% かつ CCW 稼働で除熱維持
      if (sf.sumpPct < 10 && (st.siCmd || st.cvsCmd)) {
        if (st.siCmd) { sim.stopSafety('si'); this._msg('安全注入停止: サンプ水位不足'); }
      }
    }
    // 蓄圧注入タンク ACC ×4 (隔離弁開 & 一次圧 < 4.2 MPa でパッシブ自動注入)
    if (sf.accIsoOpen && this.xv.accV > 0.2 && st.primaryPressureMPa < sf.accPressMPa && sf.accLevelPct > 5) {
      var dp = sf.accPressMPa - st.primaryPressureMPa;
      sf.accFlowTh = clamp(dp * 420, 0, 1800) * clamp((this.xv.accV - 0.2) / 0.3, 0, 1);
      sf.accLevelPct = Math.max(5, sf.accLevelPct - sf.accFlowTh * 0.0004 * h);
      sf.accPressMPa = Math.max(st.primaryPressureMPa, 4.25 * (sf.accLevelPct / 68.0));
      sim.pressurizerLevelFrac = clamp(sim.pressurizerLevelFrac + sf.accFlowTh * 1.5e-6 * h, 0.05, 0.95);
      sim.boronPpm = Math.min(2600, sim.boronPpm + sf.accFlowTh * 0.005 * h);
    } else {
      sf.accFlowTh = 0;
    }

    // ---- 10b) 加圧器逃がしタンク PRT・PORV & アニュラス排気/N-16 放射線 ----
    var prt = this.prt;
    var porvFlow = (st.porvFlow || 0) * clamp(st.primaryPressureMPa / 15.5, 0, 1.2);   // 逃がし弁と元弁 (配管操作の盤) を通った流れ。1 弁全開 = 1
    if (porvFlow > 0.001) {
      prt.levelPct = clamp(prt.levelPct + 0.08 * porvFlow * h, 0, 100);
      prt.tempC = clamp(prt.tempC + 0.45 * porvFlow * h, 25, 160);
      prt.pressKPa = clamp(prt.pressKPa + 5.5 * porvFlow * h, 101, 780);
      if (prt.pressKPa > 700) {
        sim.cvSteamKg = (sim.cvSteamKg || 0) + 1.2 * porvFlow * h;
        prt.pressKPa = 520;
      }
    } else {
      prt.tempC = relax(prt.tempC, 38, h, 360);
      prt.pressKPa = relax(prt.pressKPa, 120, h, 420);
    }
    var vt = this.vent;
    if (vt.repS > 0) {   // フィルタの取替 (約 1 分)
      vt.hepaDpKPa += (0.35 - vt.hepaDpKPa) * Math.min(1, h / vt.repS);
      vt.repS = Math.max(0, vt.repS - h); if (vt.repS === 0) this._msg('アニュラス HEPA フィルタ取替完了');
    } else if (vt.damperOpen) {
      var dust = 2.5e-5 + (st.cvPressureKPa > 115 ? 4e-4 : 0) + (this.cvcs.sealLeakKgS > 0 ? 3e-4 : 0);
      vt.hepaDpKPa = clamp(vt.hepaDpKPa + dust * h, 0.25, 2.5);
    }
    // SG 伝熱管破断: 一次冷却材の N-16 (半減期 7 秒) が主蒸気に乗る。出力運転中だけ見え、トリップや破損 SG の MSIV 閉で消える
    var n16Tube = (st.sgtrKgS || 0) * 0.065 * Math.min(1, st.thermalFrac / 0.3) * sim.pvF('msiv' + (st.sgtrSG || 1));
    var radTgt = 0.08 + st.thermalFrac * 0.14 + (this.broken.tube ? 2.6 : 0) + n16Tube + (this.cvcs.sealLeakKgS > 0 ? 0.8 : 0) + (vt.damperOpen ? 0 : 0.35);
    vt.n16Rad = clamp(relax(vt.n16Rad, radTgt, h, 25), 0.05, 4.0);

    // ---- 11) 二次系 (純水・補給・ホットウェル・復水・脱塩・脱気器・SGBD) ----
    this._stepSecondary(st, h);

    // ---- 12) タービン補機・MSR・復水器・昇速・暖機・シンクロスコープ ----
    this._stepTurbineAndCondenser(st, h);

    // ---- 13) 修理進行・ランダム故障・収支・警報履歴・自動巻き戻し ----
    this._stepMaintenanceAndFinance(st, h);
  };

  // ---- 核計装ステップ ----
  PwrBOP.prototype._stepNis = function (st, h) {
    var nis = this.nis, sim = this.sim, n = Math.max(st.powerFrac, 1e-9);
    var NI = global.PPNukeInst;
    var aRate = 1 - Math.exp(-h / 4.0);
    // SR (N-31, N-32)
    nis.sr.forEach(function (c) {
      var prev = Math.max(c.sig, 1e-10);
      c.sig = c.hv ? n * c.gain : 0;
      if (c.hv) {
        var dl = (Math.log(clamp(c.sig, 1e-9, 1e-2)) - Math.log(clamp(prev, 1e-9, 1e-2))) / h;
        c.rate += (dl - c.rate) * aRate;
        var cpsTrue = clamp(c.sig * 1e8, 0.5, 1e6);
        // 統計ゆらぎ (小さい計数率ほど揺れる)
        var jitter = 1 + (rngNext(nis) - 0.5) * 0.12 / Math.sqrt(Math.max(cpsTrue * nis.countTime / 10, 1));
        c.cps = clamp(relax(c.cps, cpsTrue * jitter, h, Math.max(1, nis.countTime * 0.25)), 0.1, 1e6);
      } else {
        c.cps = 0; c.rate = 0;
      }
    });
    // IR (N-35, N-36): 10^-11 .. 10^-3 A (定格 n=1 で 10^-3 A 相当)
    nis.ir.forEach(function (c) {
      var prev = Math.max(c.sig, 1e-9);
      c.sig = n * c.gain + 2e-9;
      var dl = (Math.log(clamp(c.sig, 1e-8, 1.25)) - Math.log(clamp(prev, 1e-8, 1.25))) / h;
      c.rate += (dl - c.rate) * aRate;
      c.amp = clamp(c.sig * 1e-3, 1e-11, 1.5e-3);
    });
    // PR (N-41..44): 上下部電離箱で AFD (ΔI) を測定
    var topFrac = 0.5 + this.afdPct / 200;
    var botFrac = 0.5 - this.afdPct / 200;
    nis.pr.forEach(function (c, i) {
      var p = clamp(n * 100 * c.gain * (1 + (i - 1.5) * 0.002), 0, 125);
      c.pct = p;
      c.top = p * topFrac;
      c.bot = p * botFrac;
      c.hh = p >= (nis.irPrLowBlocked ? 118 : 25) || (!!c.hh && !!sim.scramActive);   // 出力領域 高中性子束(P-10 で低設定を阻止するまでは 25 %)。トリップしたら復帰まで残す
    });

    // Westinghouse 許諾 P-6 / P-10 / P-7
    var irAboveP6 = nis.ir.filter(function (c) { return c.amp >= 1e-10; }).length >= 1;
    nis.p6 = irAboveP6;
    if (!nis.p6 && nis.srBlocked) {
      // 出力低下で P-6 未満に下がると自動的に SR 高圧再投入・阻止解除
      nis.srBlocked = false;
      nis.sr.forEach(function (c) { c.hv = true; });
    }
    var prAboveP10 = nis.pr.filter(function (c) { return c.pct >= 10.0; }).length >= 2;
    nis.p10 = prAboveP10;
    if (!nis.p10 && nis.irPrLowBlocked) nis.irPrLowBlocked = false;
    nis.p7 = nis.p10 || (this.tb.brk && st.electricMW / sim.def.ratedElectricMW > 0.10);

    // 未阻止トリップ保護 (実機 Westinghouse RPS)
    if (!sim.scramActive) {
      // SR 高中性子束トリップ (> 10^5 cps, P-6 阻止していない場合)
      if (!this._byp('p6') && !this._byp('atrip') && !nis.srBlocked && nis.sr.some(function (c) { return c.hv && c.cps >= 1e5; })) {
        this._msg('原子炉トリップ: SR 高中性子束 (P-6 未阻止)');
        sim.az5();
      }
      // IR / PR 低設定トリップ (> 25%, P-10 阻止していない場合)
      if (!this._byp('p10') && !this._byp('atrip') && !nis.irPrLowBlocked && st.powerFrac >= 0.25) {
        this._msg('原子炉トリップ: PR 低設定 / IR 高中性子束 (P-10 未阻止)');
        sim.az5();
      }
    }

    // 引抜阻止 (C-1 / C-2 / C-5 / SUR 高 / 周期短)
    var why = [];
    var surMax = Math.max(nis.sr[0].rate, nis.sr[1].rate, nis.ir[0].rate, nis.ir[1].rate) * (60 / Math.LN10);
    var perMin = Math.min.apply(null, nis.ir.map(function (c) { return c.rate > 1e-4 ? 1 / c.rate : Infinity; }));
    if (st.powerFrac > 0.001 && !nis.irPrLowBlocked && st.powerFrac >= 0.20) why.push('C-1_IR_HI');
    if (st.powerFrac >= 1.03) why.push('C-2_PR_HI');
    if (st.rodAuto && (!this.tb.brk || st.electricMW / sim.def.ratedElectricMW < 0.15)) why.push('C-5_TURB_LO');
    if (surMax > 2.5 && st.powerFrac < 0.05) why.push('SUR_HI');
    if (perMin < 15 && st.powerFrac < 0.10) why.push('PERIOD_SHORT');
    nis.rodBlockWhy = why;
    nis.rodBlock = !this._byp('rodblk') && why.length > 0;

    // 物理起動 保持点・予測臨界ホウ素濃度 ECP
    if (NI && nis.hold) {
      var irRate = 0.5 * (nis.ir[0].rate + nis.ir[1].rate);
      NI.holdStep(nis.hold, st.powerFrac, irRate, h);
    }
  };

  // ---- 二次系 復水・給水・純水・SGBD ----
  PwrBOP.prototype._stepSecondary = function (st, h) {
    var dw = this.dw;
    if (dw.regen > 0) { dw.regen = Math.max(0, dw.regen - h); if (dw.regen === 0) dw.cap = 1.0; }
    if (dw.run && (dw.regen > 0 || dw.tank >= 0.99)) dw.run = false;   // 満水・再生中は止める
    var dwF = dw.regen > 0 ? 0 : RF(dw, 'run');
    dw.flow = 100 * dwF; // t/h
    if (dwF > 0) {
      dw.tank = Math.min(1, dw.tank + (dw.flow / 3600) / 2000 * h * 15);
      dw.cap = Math.max(0, dw.cap - (dw.flow / 3600) / 30000 * h * 15);
      dw.cond = dw.cap < 0.1 ? 0.8 : 0.08;
      if (dw.run && dw.cap <= 0.01) { dw.run = false; this._msg('純水製造停止: 樹脂容量低下 (再生が必要)'); }
    }
    // 補給ポンプ: 純水タンク → CST → ホットウェル / RMWST
    var muRun = RFN(this.mu);
    if (muRun > 0 && dw.tank > 0.02) {
      var muFlow = muRun * 60 / 3600 * h * 12;
      dw.tank = Math.max(0, dw.tank - muFlow / 2000);
      this.cst[0] = Math.min(1, this.cst[0] + muFlow / 1800);
      this.cst[1] = Math.min(1, this.cst[1] + muFlow / 1800);
      if (this.cvcs.rmwstLevel < 95) this.cvcs.rmwstLevel = Math.min(98, this.cvcs.rmwstLevel + muFlow * 0.03);
    }
    // 復水配管 破断 (美浜 3号 2004 型: 第4低圧給水加熱器 → 脱気器の A 系復水配管、外径 558.8 mm、約 140 ℃・0.93 MPa・約 1,700 m3/h)
    // 破口から約 1,700 t/h が出て蒸気になり建屋に充満する。補給 (最大 450 t/h) では追いつかずホットウェル水位が下がる。
    // 復水ポンプを止めるか、脱気器水位調節弁を閉めるまで続く。
    var rupt = this.sim._fhas && this.sim._fhas('cond.rupture');
    var xv = this.xv, cpRun = RFN(this.cp, function (c, i) { return Math.min(1, xv['cp' + (i + 1)] / 0.3); });   // 送れる量 (台)。回転と出口弁の開きに従う
    var leakTph = rupt ? Math.min(1, cpRun) * 1700 * clamp(this.da.lvValve / 0.45, 0, 1) : 0;
    if (rupt && !this._ruptSeen) { this._ruptSeen = true; this.condLeakT = 0; this._msg('火災報知器 動作 (タービン建屋 2 階: 蒸気 充満)'); }
    if (leakTph > 1) this.condLeakT = (this.condLeakT || 0) + leakTph * h / 3600;
    this.condLeakTph = leakTph;
    // ホットウェル水位制御 (補給弁 + 復水還流 - 復水ポンプ吸込)
    var steamTph = (st.steamFlowFrac + (st.steamDumpFrac || 0)) * F_STEAM_TPH;
    var feedTph = (st.feedFlowFrac - st.afwFlowFrac) * F_STEAM_TPH;   // 補助給水は復水器でなく復水貯蔵タンクから (A・B 各 約 900 m³)
    if (st.afwFlowFrac > 0) for (var ci = 0; ci < 2; ci++) this.cst[ci] = Math.max(0, this.cst[ci] - st.afwFlowFrac * F_STEAM_TPH / 3600 * h / 1800);
    if (this.cst[0] + this.cst[1] < 0.04 && !this._cstMsg) { this._cstMsg = true; this._msg('復水貯蔵タンク 空: 補助給水 停止'); }
    if (this.cst[0] + this.cst[1] > 0.1) this._cstMsg = false;
    var drnTph = (this.sim.drnFlowFrac || 0) * F_STEAM_TPH;   // 主蒸気管のドレンから抜けた分は、復水貯蔵タンクから補う
    if (drnTph > 0) for (ci = 0; ci < 2; ci++) this.cst[ci] = Math.max(0, this.cst[ci] - drnTph / 3600 * h / 1800);
    if (this.hw.auto) this.hw.valve = clamp((-this.hw.level) / 300 + 0.15 + drnTph / 450, 0, 1);
    var makeupTph = (this.cst[0] + this.cst[1] > 0.08) ? this.hw.valve * 450 : 0;
    var cpFlowTph = Math.min(cpRun * 3600, Math.max(feedTph, 300) * (this.da.level < 2.6 ? 1.05 : 0.7)) * clamp((this.hw.level + 370) / 20, 0, 1);
    var hwRateMmS = (steamTph + makeupTph - cpFlowTph - leakTph) / 3600 * 1.8;
    // 定常域は自然なレベル制御平衡
    if (cpRun > 0.5 && Math.abs(steamTph - feedTph) < 200 && this.hw.auto && !rupt) {
      this.hw.level = relax(this.hw.level, 0, h, 35);
    } else {
      this.hw.level = clamp(this.hw.level + hwRateMmS * h, -400, 400);
    }
    if (makeupTph > 20) {
      var draw = (makeupTph / 3600) / 3000 * h * 4;
      this.cst[0] = Math.max(0, this.cst[0] - draw * 0.5);
      this.cst[1] = Math.max(0, this.cst[1] - draw * 0.5);
    }
    this.cpFlowTph = cpFlowTph;

    // 脱気器 (水位・圧力)
    if (this.da.lvAuto) this.da.lvValve = clamp((2.1 - this.da.level) * 0.9 + 0.45, 0, 1);
    // 脱気器 水位 高 (2.9 m) で水位調整弁を自動で閉める。2.85 m まで下がれば戻す (2026-12-16)
    if (this.da.level >= 2.9) this.da._hiClose = true; else if (this.da.level < 2.85) this.da._hiClose = false;
    if (this.da._hiClose) this.da.lvValve = 0;
    var daInTph = cpFlowTph * this.da.lvValve * 1.4;
    daInTph -= this.condLeakTph || 0;
    var daRateMS = (daInTph - feedTph) / 3600 * 0.015;
    if (cpRun > 0.5 && this.da.lvAuto && !rupt) this.da.level = clamp(relax(this.da.level, 2.1, h, 50), 0.1, 3.1);
    else this.da.level = clamp(this.da.level + daRateMS * h, 0.1, 3.1);
    if (this.da.stAuto) this.da.stValve = clamp((0.72 - this.da.press) * 2.5 + 0.45, 0, 1);
    var daPTarget = (this.tb.auxSt || st.sgPressureMPa > 1.0) ? (0.10 + 0.62 * this.da.stValve) : 0.10;
    this.da.press = clamp(relax(this.da.press, daPTarget, h, 40), 0.10, 1.0);

    // 復水脱塩器 & SG ブローダウン → 二次系導電率
    var polOk = this.pol.some(function (p) { return p.use && p.cap > 0.05 && p.regen <= 0; });
    this.pol.forEach(function (p) {
      if (p.regen > 0) { p.regen = Math.max(0, p.regen - h); if (p.regen === 0) p.cap = 1.0; }
      else if (p.use && cpFlowTph > 100) p.cap = Math.max(0, p.cap - 1.2e-6 * h);
    });
    var sgbdEff = this.broken.sgbd ? 0 : this.xv.sgbdV * this.sgbd.flowPct / 100;
    var condTgt = 0.08 + (polOk ? 0 : 0.75) + (1 - sgbdEff) * (st.thermalFrac > 0.1 ? 0.55 : 0.05) + (this.broken.tube ? 1.5 : 0);
    this.secCond = clamp(relax(this.secCond, condTgt, h, 90), 0.05, 5.0);
  };

  // ---- タービン補機・MSR・復水器・昇速・暖機・シンクロスコープ ----
  PwrBOP.prototype._stepTurbineAndCondenser = function (st, h) {
    var sim = this.sim, tb = this.tb, cd = this.cond;

    // 復水器: 循環水ポンプ + 空気抽出器(補助蒸気 & 復水冷却が必要) + 真空破壊弁
    var xv = this.xv, cwRun = RFN(cd.cw, function (c, i) { return Math.min(1, xv['cw' + (i + 1)] / 0.3); });
    var vpEffective = cd.vp && !this.broken.vp && tb.auxSt && RFN(this.cp) > 0.3 && !cd.vbOpen && this.xv.vb < 0.2;
    var steamToCond = (st.steamFlowFrac + (st.steamDumpFrac || 0)) * F_STEAM_TPH;

    // 循環水なしで蒸気が大量に入ると破裂板破損
    if (steamToCond > 400 && cwRun < 0.05 && !this.broken.disk) {
      this._reportFault('disk', '復水器 破裂板破損 (循環水なしで蒸気流入)');
    }
    var vacTarget = 0;
    if (this.broken.disk || cd.vbOpen || this.xv.vb > 0.5) {
      vacTarget = 0;
    } else if (cwRun > 0.05 && vpEffective) {
      var vacBase = 96.2 + 1.4 * clamp(cwRun - 1, 0, 1);
      var loadDrop = (steamToCond / F_STEAM_TPH) * (cwRun >= 1 ? 22 - 20.2 * clamp(cwRun - 1, 0, 1) : 22 / Math.max(cwRun, 0.1));
      vacTarget = clamp(vacBase - loadDrop + (tb.gland ? 0 : -18), 0, 98.0);
      // ホットウェル水位が高すぎると細管が水に浸かり、真空が下がる (2026-12-16)
      if (this.hw.level > 250) vacTarget = Math.max(0, vacTarget - (this.hw.level - 250) * 0.25);
    } else if (cwRun > 0.05 && !vpEffective) {
      vacTarget = Math.max(0, cd.vac - 0.04 * h); // 真空ポンプ停止で緩やかに低下
    }
    cd.vac = clamp(relax(cd.vac, vacTarget, h, this.broken.disk ? 8 : cd.vbOpen ? 120 : (vpEffective ? 45 : 150)), 0, 98.5);
    if (cd.vac < 60 && tb.rpm > 300 && !sim.turbineTripped && !this._byp('vactrip')) {
      this._msg('タービントリップ: 復水器真空低 (<60 kPa)');
      sim.tripTurbine();
    }

    // タービン補機 (潤滑油・EHC制御油・ターニング・車室温度・伸び差・振動)
    if (tb.tgear && tb.rpm < 20) tb.turned += h;
    if (tb.rpm > 50 && tb.tgear) tb.tgear = false; // 蒸気昇速開始でターニング自動解除
    if (!tb.lube && tb.rpm > 60 && !sim.turbineTripped && !this._byp('seal')) {
      this._msg('タービントリップ: 潤滑油圧喪失');
      sim.tripTurbine();
    }
    if (!tb.ehc && !sim.turbineTripped && (tb.rolling || tb.brk)) {
      this._msg('タービントリップ: EHC 制御油圧喪失');
      sim.tripTurbine();
    }

    // タービン昇速・保持点管理 (engine-pwr の単純な 3分昇速を、暖機保持点付きのリアル制御へ上書き)
    var steamOk = st.sgPressureMPa >= 2.0 && st.msvOpen;
    if (sim.turbineTripped) {
      tb.rolling = false;
      tb.brk = false;
      tb.rpmRef = 0;
      if (tb.tgear && tb.lube && tb.rpm <= 20) { tb.rpmRef = 4; tb.rpm = tb.rpm < 4 ? Math.min(4, tb.rpm + 0.1 * h) : relax(tb.rpm, 4, h, 8); }   // トリップ中でもターニングは軸を回す (0→4 rpm に約 40 秒)
      else tb.rpm = Math.max(0, tb.rpm - (1.2 + 0.0022 * tb.rpm) * h);
      sim.tgRoll = false;
      sim.breakerClosed = false;
    } else if (tb.brk) {
      tb.rolling = true;
      tb.rpm = RATED_RPM;
      tb.rpmRef = RATED_RPM;
      sim.breakerClosed = true;
      sim.tgRoll = true;
    } else if (tb.rolling && steamOk) {
      tb.rpmRef = tb.hold;
      var rateRpmS = (RATES[tb.rate] || 180) / 60;
      if (tb.rpm < tb.rpmRef) tb.rpm = Math.min(tb.rpmRef, tb.rpm + rateRpmS * h);
      else if (tb.rpm > tb.rpmRef) tb.rpm = Math.max(tb.rpmRef, tb.rpm - rateRpmS * 0.7 * h);
      // 軸曲がりペナルティ (冷態でターニング不足のまま回した場合)
      if (tb.turned < 180 && tb.metalT < 120) tb.bowed = Math.min(4.0, tb.bowed + 0.02 * h);
      sim.tgRoll = true;
      sim.breakerClosed = false;
    } else {
      tb.rpmRef = tb.tgear ? 4 : 0;
      tb.rpm = tb.tgear && tb.lube ? (tb.rpm < 4 ? Math.min(4, tb.rpm + 0.1 * h) : relax(tb.rpm, 4, h, 8)) : Math.max(0, tb.rpm - (0.8 + 0.0018 * tb.rpm) * h);
      sim.tgRoll = false;
      sim.breakerClosed = false;
    }
    sim.tgSpeedFrac = clamp(tb.rpm / RATED_RPM, 0, 1.25);

    // 車室メタル温度・伸び差・軸受温度・振動
    var steamTemp = st.sgTempC || 100;
    var heatInTurb = (tb.rpm > 100 && !sim.turbineTripped && steamOk) ? (0.3 + 0.7 * st.steamFlowFrac) : 0;
    var metalTgt = heatInTurb > 0 ? (110 + (steamTemp - 110) * clamp(0.45 + 0.55 * st.steamFlowFrac, 0.45, 1)) : 40;
    var prevMetal = tb.metalT;
    tb.metalT = relax(tb.metalT, metalTgt, h, heatInTurb > 0 ? 480 : 3600);
    var dMetalRate = (tb.metalT - prevMetal) / h * 60; // ℃/min
    tb.dexp = clamp(relax(tb.dexp, 0.4 * st.steamFlowFrac + clamp(dMetalRate * 0.14, -2.5, 3.2), h, 40), -3.8, 3.8);
    var brgTgt = tb.lube ? (34 + 34 * (tb.rpm / RATED_RPM) + (this.safe.ccwTempC - 32) * 0.5) : (34 + 100 * (tb.rpm / RATED_RPM));
    tb.bearingT = clamp(relax(tb.bearingT, brgTgt, h, 35), 25, 130);
    // MSR (湿分分離加熱器)
    var msrF = this.broken.msr ? 0 : this.xv.msrV * clamp((st.sgPressureMPa - 1.5) / 0.5, 0, 1), dryT = Math.min(steamTemp - 75, 160);   // 加熱蒸気弁の開きに従う
    tb.msrTempC = relax(tb.msrTempC, dryT + msrF * (steamTemp - 15 - dryT), h, 45);
    tb.moisturePct = relax(tb.moisturePct, st.steamFlowFrac > 0.05 ? 0.8 * msrF + (1 - msrF) * 8.5 * clamp(st.steamFlowFrac, 0.2, 1) : 0, h, 4);
    var vibTgt = (tb.rpm < 20) ? 0.1 : (0.9 + 0.6 * (tb.rpm / RATED_RPM) + tb.bowed + (tb.moisturePct > 4 ? 1.8 : 0) + (Math.abs(tb.dexp) > 2.2 ? 1.5 : 0));
    if (st.mslWaterKg > 500 && !sim.turbineTripped && st.steamFlowFrac > 0.02 && tb.rpm > 300) vibTgt += 6.5;   // 主蒸気管の水がタービンへ入る (P-14 を除外した時)
    tb.vib = clamp(relax(tb.vib, vibTgt, h, 15), 0, 10);

    // 振動・伸び差・軸受温度トリップ保護
    if (!sim.turbineTripped && tb.rpm > 300) {
      if (tb.vib > 7.1 || Math.abs(tb.dexp) > 3.0 || (tb.bearingT > 110 && !this._byp('seal'))) {
        this._msg('タービントリップ: 振動/伸び差/軸受温度 高');
        sim.tripTurbine();
      }
    }

    // 電気出力への二次系効率補正 (復水器真空 + MSR + 給水加熱器。複利にならぬよう係数として保持し getState で適用)
    var vacFactor = clamp(0.85 + 0.15 * (cd.vac / 96.2), 0.72, 1.01);
    var msrFactor = 0.945 + 0.055 * msrF;
    var htrFactor = (0.97 + 0.03 * RF(this, 'lphOn')) * (0.975 + 0.025 * RF(this, 'hphOn'));
    this.effFactor = (tb.brk && !sim.turbineTripped) ? clamp(vacFactor * msrFactor * htrFactor, 0.65, 1.02) : 1.0;

    // 発電機周波数・電圧・同期検定器位相
    tb.genHz = tb.brk ? GRID_HZ : (tb.rpm / RATED_RPM) * GRID_HZ;
    tb.genKv = tb.avrOn && tb.rpm > 600 ? (tb.avrKvSet * clamp(tb.rpm / RATED_RPM, 0.2, 1.05)) : 0;
    if (tb.brk) {
      tb.phase = 0; tb.slipHz = 0;
    } else {
      // 定格付近ではわずかに周波数差を持たせて針がゆっくり回る (約 7 秒で 1 周)。差が縮むにつれて滑らかに移る
      var slipHz = tb.genHz - GRID_HZ; slipHz += 0.14 * Math.exp(-Math.pow(slipHz / 0.07, 2)); tb.slipHz = slipHz;
      tb.phase = ((tb.phase + slipHz * 360 * h + 180) % 360 + 360) % 360 - 180;
    }
  };

  // ---- 保守・修理・収支・警報履歴・自動巻き戻し ----
  PwrBOP.prototype._stepMaintenanceAndFinance = function (st, h) {
    // 弁の故障を現場報告へ (js/plants/pipe-valves.js)
    var PVM = global.PPValves || (typeof require === 'function' ? require('./plants/pipe-valves.js') : null), self = this;
    if (PVM && this.sim.pvFaults) {
      this.sim.pvMalf = !!this.malfunctions;
      PVM.linkMaint(this.sim, { broken: this.broken, reports: this.reports, report: function (eq, nm, msg, dur) { self._reportFault(eq, msg, nm, dur); } });
    }
    // 修理タイマー進行
    this.reports.forEach(function (r) {
      if (r.st === 'fixing') {
        r.left = Math.max(0, r.left - h);
        if (r.left <= 0) {
          r.st = 'done';
          delete this.broken[r.eq];
          this._msg((r.name || EQUIP[r.eq] || r.eq) + ': 復旧完了');
        }
      }
    }, this);

    // ランダム故障 (設定が ON かつ 出力運転中のみ、模擬時間 ~2.5時間に1回)
    if (this.malfunctions && st.thermalFrac > 0.1) {
      this.tSinceFault += h;
      if (this.tSinceFault > 9000) {
        this.tSinceFault = 0;
        var cands = ['vp', 'msr', 'sgbd', 'demin', 'ccw', 'edg'].filter(function (k) { return !this.broken[k]; }, this);
        if (cands.length) {
          var pick = cands[Math.floor(rngNext(this.nis) * cands.length)];
          this._reportFault(pick, '運転中 機器異常検知');
        }
      }
    }

    // 収支 (千円単位: 1000 MWe で 1時間 = 10,000 千円 = 1,000万円 相当)
    var hrs = h / 3600;
    var rev = st.electricMW * 10 * hrs;
    var fuelCost = st.thermalMW * 0.75 * hrs;
    var chemCost = (this.dw.flow * 0.04 + (st.boronMode !== 'none' ? 12 : 0)) * hrs;
    this.money.sales += rev;
    this.money.fuel += fuelCost;
    this.money.chem += chemCost;
    this.money.bal += rev - fuelCost - chemCost;

    // 警報履歴記録
    var alms = this.collectAlarms(st);
    var curMap = {};
    alms.forEach(function (a) {
      if (a.lv > 0) {
        curMap[a.id] = a.lv;
        if (!this._prevAlarms[a.id]) {
          this.alarmHist.unshift({ t: this.t, tag: a.tag, msg: a.ja, lv: a.lv });
          if (this.alarmHist.length > 40) this.alarmHist.pop();
        }
      }
    }, this);
    this._prevAlarms = curMap;

    // 5分(300s)ごとに自動巻き戻しスナップショット
    if (this.t - this._lastAutoSnapT >= 300) {
      this._lastAutoSnapT = this.t;
      this.snapshots.unshift({ t: this.t, data: this.serialize() });
      if (this.snapshots.length > 12) this.snapshots.pop();
    }
  };

  // ---- 拡張警報リスト (主操作盤の警報窓＋履歴用) ----
  PwrBOP.prototype.collectAlarms = function (st) {
    var s = st || this.sim.getState();
    var nis = this.nis, tb = this.tb, cd = this.cond, sf = this.safe, cv = this.cvcs;
    var has = function (id) { return s.alarms.some(function (a) { return a.id === id; }); };
    var afdDev = Math.abs(this.afdPct - this.afdTarget);
    var list = [
      { id: 'PRESS_HI',    tag: '23-11', ja: '一次圧力 高',     lv: s.primaryPressureMPa > 16.9 ? 2 : (has('PRESS_HIGH') ? 1 : 0) },
      { id: 'PRESS_LO',    tag: '23-11', ja: '一次圧力 低',     lv: has('PRESS_LOW') ? 1 : 0 },
      { id: 'PZR_HI',      tag: '23-14', ja: '加圧器水位 高',   lv: s.pressurizerLevelFrac > 0.72 ? 1 : 0 },
      { id: 'PZR_LO',      tag: '23-14', ja: '加圧器水位 低',   lv: s.pressurizerLevelFrac < 0.25 ? 2 : (s.pressurizerLevelFrac < 0.32 ? 1 : 0) },
      { id: 'SG_LVL_LO',   tag: '28-03', ja: 'SG水位 低',       lv: s.sgLevelFrac < 0.62 ? 2 : (has('SG_LEVEL_LOW') ? 1 : 0) },
      { id: 'SG_P_HI',     tag: '28-01', ja: 'SG圧力 高',       lv: s.sgPressureMPa > 8.3 ? 2 : (has('SG_PRESS_HIGH') ? 1 : 0) },
      { id: 'RCS_FLOW_LO', tag: '27-08', ja: '一次流量 低',     lv: (s.flowFrac < 0.80 && s.powerFrac > 0.05) ? 1 : 0 },
      { id: 'PWR_HI',      tag: '21-03', ja: '出力 高',         lv: s.powerFrac > 1.18 ? 2 : (has('POWER_HIGH') ? 1 : 0) },
      { id: 'AFD_DEV',     tag: '12-12', ja: 'AFD 逸脱',       lv: (this.afdOutMin > 15 || (this.afdPenMin > 60 && s.powerFrac >= 0.5)) ? 2 : (s.powerFrac > 0.20 && afdDev > 5) ? 1 : 0 },
      { id: 'NIS_BLK',     tag: '11-51', ja: '引抜阻止/許諾',  lv: (nis.rodBlock || (nis.p6 && !nis.srBlocked && s.powerFrac > 3e-4) || (nis.p10 && !nis.irPrLowBlocked && s.powerFrac > 0.16)) ? 1 : 0 },
      { id: 'SEAL_HI',     tag: '35-21', ja: 'RCPシール 異常', lv: this.broken.seal ? 2 : (cv.sealTempC > 90 ? 1 : 0) },
      { id: 'VAC_LO',      tag: '55-02', ja: '復水器真空 低',  lv: (this.broken.disk || (cd.vac < 60 && tb.rpm > 300)) ? 2 : (cd.vac < 85 && tb.rpm > 300 ? 1 : 0) },
      { id: 'MSR_MOIST',   tag: '52-15', ja: 'MSR・振動高',    lv: tb.vib > 6.5 ? 2 : ((tb.moisturePct > 4 && s.powerFrac > 0.25) || tb.vib > 4.0 ? 1 : 0) },
      { id: 'RWST_CCW',    tag: '62-11', ja: 'RWST/CCW 異常',  lv: sf.rwstPct < 25 || sf.ccwTempC > 50 ? 1 : 0 },
      { id: 'TG_TRIP',     tag: '51-01', ja: 'TG トリップ',    lv: s.turbineTripped && (s.powerFrac > 0.05 || tb.rpm > 100) ? 2 : 0 },
      { id: 'RX_TRIP',     tag: 'A3-1',  ja: '原子炉トリップ', lv: s.scramActive ? 2 : 0 },
      { id: 'SG_LVL_HI',   tag: '28-03', ja: 'SG水位 高',       lv: s.p14 ? 2 : (has('SG_LEVEL_HIGH') ? 1 : 0) },
      { id: 'CST_LO',      tag: '41-02', ja: 'CST水位 低',      lv: Math.min(this.cst[0], this.cst[1]) < 0.20 ? 1 : 0 },
      { id: 'BUS_LO',         tag: '63-05', ja: '母線電圧 低',     lv: sf.loopLost ? 1 : 0 },
      { id: 'SI_ACT',         tag: '62-01', ja: '安全注入 作動',   lv: s.siCmd ? 2 : 0 },
      { id: 'FUEL_TEMP_HIGH', tag: '21-08', ja: '燃料温度 高',     lv: has('FUEL_TEMP_HIGH') ? 2 : 0 },
      { id: 'MFP_DAMAGE',     tag: '41-10', ja: '給水ポンプ 破損', lv: has('MFP_DAMAGE') ? 2 : 0 },
      { id: 'WATER_HAMMER',   tag: '28-09', ja: '主蒸気管 水撃',   lv: has('WATER_HAMMER') ? 2 : 0 },
      { id: 'XE_HIGH',        tag: '12-08', ja: 'Xe 蓄積高',       lv: has('XE_HIGH') ? 1 : 0 }
    ];
    return list;
  };

  // ---- 操作ディスパッチャ (全8タブの data-act を一元処理) ----
  PwrBOP.prototype.act = function (name) {
    var sim = this.sim, tb = this.tb, cd = this.cond, sf = this.safe, cv = this.cvcs, nis = this.nis;
    var m;

    // --- 核計装 NIS ---
    if (name === 'nis-p6-blk') {
      if (!nis.p6) return 'P-6 未到達 (IR < 10⁻¹⁰ A)';
      nis.srBlocked = true; nis.sr.forEach(function (c) { c.hv = false; });
      this._msg('P-6 SR 高圧遮断・トリップ阻止 投入'); return true;
    }
    if (name === 'nis-p6-unblk') {
      nis.srBlocked = false; nis.sr.forEach(function (c) { c.hv = true; });
      this._msg('SR 高圧電源 再投入'); return true;
    }
    if (name === 'nis-p10-blk') {
      if (!nis.p10) return 'P-10 未到達 (PR < 10%)';
      nis.irPrLowBlocked = true;
      this._msg('P-10 IR/PR低設定トリップ阻止 投入'); return true;
    }
    if (name === 'nis-p10-unblk') {
      nis.irPrLowBlocked = false;
      this._msg('P-10 低設定トリップ阻止 解除'); return true;
    }
    if ((m = /^ctime-(1|10|100)$/.exec(name))) { nis.countTime = +m[1]; return true; }
    if (name === 'su-on') { nis.suOn = true; return true; }
    if (name === 'su-off') { nis.suOn = false; return true; }
    if (name === 'su-ref') {
      var cps = Math.max(0.5 * (nis.sr[0].cps + nis.sr[1].cps), 1);
      nis.refCps = cps; nis.invMPoints = [{ x: sim.boronPpm, invM: 1.0 }]; nis.predBoron = null;
      // 推定臨界点 ECP: 基準を取った時の温度・棒の位置・キセノンで臨界になるホウ素濃度。ここで控え、後は動かさない。
      // 実際の臨界との差が ±500 pcm (= ±50 ppm) を超えたら、手順書で希釈を止めて原因を調べる
      nis.ecpBoron = clamp(sim.boronPpm + sim.getState().reactivity.totalPcm / (-sim.def.boronWorthPcmPerPpm), 0, 3000);
      this._msg('1/M 基準計数率設定: ' + cps.toFixed(1) + ' cps'); return true;
    }
    if (name === 'su-rec') {
      if (!nis.refCps) return '先に 1/M 基準を設定';
      var cpsNow = Math.max(0.5 * (nis.sr[0].cps + nis.sr[1].cps), 0.5);
      var invM = clamp(nis.refCps / cpsNow, 0, 1.5);
      nis.invMPoints.push({ x: sim.boronPpm, invM: invM });
      if (nis.invMPoints.length > 20) nis.invMPoints.shift();
      var NI = global.PPNukeInst;
      if (NI && NI.invMFit) nis.predBoron = NI.invMFit(nis.invMPoints);
      return true;
    }

    // --- 炉心・バンク選択・CVCS 詳細 ---
    if ((m = /^bank-([SABCD])$/.exec(name))) {
      this.selBank = m[1];
      sim.selectRodGroup(m[1]);
      return true;
    }
    if ((m = /^orif-(45|75|120)$/.exec(name))) { cv.orifice = +m[1]; return true; }
    if ((m = /^demin-(0|1)-use$/.exec(name))) {
      var di = +m[1];
      if (cv.demin[di].regen > 0) return '再生中';
      cv.demin[0].use = (di === 0); cv.demin[1].use = (di === 1); return true;
    }
    if ((m = /^demin-(0|1)-regen$/.exec(name))) {
      var dr = +m[1];
      if (cv.demin[dr].use) return '通水中の塔は再生不可 (先に他塔へ切替)';
      cv.demin[dr].regen = 1800; this.money.chem += 120; this.money.bal -= 120;
      this._msg('CVCS 脱塩塔 ' + 'AB'[dr] + ' 再生開始'); return true;
    }

    // --- 給水・復水・純水・SGBD ---
    if (name === 'dw-start') { if (this.dw.regen > 0) return '再生中'; this.dw.run = true; return true; }
    if (name === 'dw-stop') { this.dw.run = false; return true; }
    if (name === 'dw-regen') { this.dw.run = false; this.dw.regen = 1800; this.money.chem += 100; this.money.bal -= 100; return true; }
    if ((m = /^mu-(start|stop)-(1|2)$/.exec(name))) { if (m[1] === 'start' && this.dw.tank < 0.05) return '純水タンクの水位が低い'; this.mu[+m[2] - 1].run = m[1] === 'start'; return true; }
    if (name === 'hw-auto') { this.hw.auto = true; return true; }
    if (name === 'hw-man') { this.hw.auto = false; return true; }
    if (name === 'hw-v-up') { this.hw.auto = false; this.hw.valve = clamp(this.hw.valve + 0.1, 0, 1); return true; }
    if (name === 'hw-v-dn') { this.hw.auto = false; this.hw.valve = clamp(this.hw.valve - 0.1, 0, 1); return true; }
    if ((m = /^cp-(start|stop)-(1|2|3)$/.exec(name))) {
      var ci = +m[2] - 1;
      if (m[1] === 'start' && !this._byp('cp') && this.hw.level < -280) return 'ホットウェル水位低 (>-280mm 必要)';
      if (m[1] === 'start' && this._pumpBad('cp' + m[2])) return '故障中 (修理要)';
      this.cp[ci].run = m[1] === 'start';
      if (this.cp[ci].run) this._xvGo('cp' + (ci + 1), 1);
      return true;
    }
    if ((m = /^pol-(0|1)-use$/.exec(name))) {
      var pi = +m[1];
      if (this.pol[pi].regen > 0) return '再生中';
      this.pol[0].use = (pi === 0); this.pol[1].use = (pi === 1); return true;
    }
    if ((m = /^pol-(0|1)-regen$/.exec(name))) {
      var pr = +m[1];
      if (this.pol[pr].use) return '使用中は再生不可';
      this.pol[pr].regen = 1800; this.money.chem += 120; this.money.bal -= 120; return true;
    }
    if (name === 'lph-on') { this.lphOn = true; return true; }
    if (name === 'lph-off') { this.lphOn = false; return true; }
    if (name === 'hph-on') { this.hphOn = true; return true; }
    if (name === 'hph-off') { this.hphOn = false; return true; }
    if (name === 'da-lv-auto') { this.da.lvAuto = true; return true; }
    if (name === 'da-lv-man') { this.da.lvAuto = false; return true; }
    if (name === 'da-st-auto') { this.da.stAuto = true; return true; }
    if (name === 'da-st-man') { this.da.stAuto = false; return true; }
    if (name === 'smfp-start') {
      if (!this._byp('fp') && this.da.level < 0.8) return '脱気器水位低 (>=0.8m 必要)';
      this.mfwStartPump = true; return true;
    }
    if (name === 'smfp-stop') { this.mfwStartPump = false; return true; }
    if (name === 'lvl-1e') { this.lvlMode.oneElem = true; return true; }
    if (name === 'lvl-3e') { this.lvlMode.oneElem = false; return true; }
    if (name === 'fv-startup') { this.lvlMode.mainValve = false; return true; }
    if (name === 'fv-main') { this.lvlMode.mainValve = true; return true; }
    if (name === 'sgbd-open') { this.sgbd.open = true; this._xvGo('sgbdV', 1); if (this.sgbd.flowPct < 10) this.sgbd.flowPct = 50; return true; }
    if (name === 'sgbd-close') { this.sgbd.open = false; this._xvGo('sgbdV', 0); return true; }
    if (name === 'sgbd-up') { this.sgbd.flowPct = clamp(this.sgbd.flowPct + 10, 0, 100); return true; }
    if (name === 'sgbd-dn') { this.sgbd.flowPct = clamp(this.sgbd.flowPct - 10, 0, 100); return true; }

    // --- タービン・MSR・復水器・同期並列 ---
    if (name === 'lube-start') { tb.lube = true; return true; }
    if (name === 'lube-stop') { if (tb.rpm > 50 && !this._byp('seal')) return '回転中は潤滑油停止不可'; tb.lube = false; return true; }
    if (name === 'ehc-start') { tb.ehc = true; return true; }
    if (name === 'ehc-stop') { tb.ehc = false; return true; }
    if (name === 'tdrain-open') { tb.drainOpen = true; return true; }
    if (name === 'tdrain-close') { tb.drainOpen = false; return true; }
    if (name === 'auxst-open') { tb.auxSt = true; return true; }
    if (name === 'auxst-close') { tb.auxSt = false; return true; }
    if (name === 'gland-start') { if (!tb.auxSt) return '補助蒸気 開 が必要'; if (!tb.tgear && tb.rpm < 30) return 'ターニングが止まっている'; tb.gland = true; return true; }   // 止まった軸にグランド蒸気を当てると軸が曲がる (2026-12-16)
    if (name === 'gland-stop') { tb.gland = false; return true; }
    if (name === 'tgear-on') { if (tb.rpm > 20) return '回転中はターニング投入不可'; if (!tb.lube) return '潤滑油が必要'; tb.tgear = true; return true; }
    if (name === 'tgear-off') { tb.tgear = false; return true; }
    if (name === 'msr-on') { tb.msrOn = true; this._xvGo('msrV', 1); return true; }
    if (name === 'msr-off') { tb.msrOn = false; this._xvGo('msrV', 0); return true; }
    if ((m = /^cw-(start|stop)-(1|2|3)$/.exec(name))) {
      var wi = +m[2] - 1; if (m[1] === 'start' && this._pumpBad('cw' + m[2])) return '故障中 (修理要)'; cd.cw[wi].run = m[1] === 'start';
      if (cd.cw[wi].run) this._xvGo('cw' + (wi + 1), 1);
      return true;
    }
    if (name === 'vp-start') {
      if (!tb.auxSt) return '補助蒸気 開 が必要';
      if (this.cp.every(function (c) { return !c.run; })) return '復水ポンプ運転が必要';
      cd.vp = true; return true;
    }
    if (name === 'vp-stop') { cd.vp = false; return true; }
    if (name === 'vb-open') { cd.vbOpen = true; this._xvGo('vb', 1); return true; }
    if (name === 'vb-close') { cd.vbOpen = false; this._xvGo('vb', 0); return true; }
    if ((m = /^hold-(600|1200|1800)$/.exec(name))) {
      var hRpm = +m[1];
      if (hRpm > tb.hold && !this._byp('hold')) {
        if (tb.metalT < HOLD_TMIN[hRpm]) return '車室暖機未完 (' + HOLD_TMIN[hRpm] + '℃以上必要)';
        if (Math.abs(tb.dexp) > HOLD_DEXP_MAX) return '伸び差過大 (|Δ| <= 2.0mm 必要)';
      }
      tb.hold = hRpm; return true;
    }
    if ((m = /^rate-(1|2|3)$/.exec(name))) { tb.rate = +m[1]; return true; }
    if (name === 'tg-reset') {
      if (tb.brk && !sim.turbineTripped) return '並列運転中';   // 前は並列中に押すと加減弁が全閉になった
      if (sim.scramActive) return '原子炉トリップ中';
      if (!this._byp('hold')) {
        if (!tb.lube || !tb.ehc) return '潤滑油・EHC制御油 運転が必要';
        if (cd.vac < 70) return '復水器真空 >= 70 kPa 必要';
        if (!tb.gland) return 'グランド蒸気が入っていない';
        if (sim.sgPressureMPa < 2.0) return 'SG 圧力 >= 2.0 MPa 必要';
      }
      sim.turbineTripped = false; tb.rolling = true; sim.tgRoll = true; sim.turbineValve = 0;
      this._msg('タービン復帰・昇速開始 (保持 ' + tb.hold + ' rpm)'); return true;
    }
    if (name === 'tg-trip') { sim.tripTurbine(); tb.rolling = false; tb.brk = false; return true; }
    if (name === 'avr-on') { tb.avrOn = true; return true; }
    if (name === 'avr-off') { if (tb.brk) return '並列中は励磁切不可'; tb.avrOn = false; return true; }
    if (name === 'brk-close') {
      if (tb.brk) return true;
      if (!tb.rolling || sim.turbineTripped) return 'タービン未昇速';
      if (!tb.avrOn) return '励磁 AVR 入 が必要';
      if (!this._byp('sync')) {
        if (Math.abs(tb.rpm - RATED_RPM) > 25) return '回転数が定格 1800 rpm に未達';
        if (Math.abs(tb.phase) > 15) return '同期位相ずれ過大 (±15° 以内で投入)';
      } else if (Math.abs(tb.phase) > 25 || Math.abs(tb.rpm - RATED_RPM) > 80) {
        // インターロック除外時に非同期投入 → 発電機破損・トリップ！
        this._reportFault('gen', '非同期投入による発電機損傷');
        sim.tripTurbine(); tb.rolling = false; tb.brk = false;
        return '非同期投入: 発電機損傷トリップ';
      }
      tb.brk = true; sim.breakerClosed = true; tb.phase = 0;
      this._msg('発電機 同期並列完了'); return true;
    }
    if (name === 'brk-open') {
      if (!tb.brk) return true;
      tb.brk = false; sim.openBreaker();
      return true;
    }
    if (name === 'dump-tavg') { this.dump.mode = 'tavg'; return true; }
    if (name === 'dump-press') { this.dump.mode = 'press'; return true; }
    if (name === 'dump-man') { this.dump.mode = 'man'; return true; }
    if (name === 'dump-p-up') { this.dump.pSetMPa = clamp(Math.round((this.dump.pSetMPa + 0.1) * 10) / 10, 4.0, 8.0); return true; }
    if (name === 'dump-p-dn') { this.dump.pSetMPa = clamp(Math.round((this.dump.pSetMPa - 0.1) * 10) / 10, 4.0, 8.0); return true; }
    if (name === 'dump-m-up') { this.dump.mode = 'man'; this.dump.manFrac = clamp(this.dump.manFrac + 0.1, 0, 1); return true; }
    if (name === 'dump-m-dn') { this.dump.mode = 'man'; this.dump.manFrac = clamp(this.dump.manFrac - 0.1, 0, 1); return true; }

    // --- 安全系・補機冷却・電源・インターロック ---
    if (name === 'safe-rwst') { sf.recircMode = false; this._xvGo('rwstV', 1); this._xvGo('sumpV', 0); this._msg('ECCS 吸込: RWST 選択'); return true; }
    if (name === 'safe-sump') {
      if (sf.sumpPct < 12) return '格納容器サンプ水位不足 (>=12% 必要)';
      sf.recircMode = true; this._xvGo('rwstV', 0); this._xvGo('sumpV', 1); this._msg('ECCS 吸込: 格納容器サンプ再循環へ切替'); return true;
    }
    if (name === 'acc-open') { sf.accIsoOpen = true; this._xvGo('accV', 1); return true; }
    if (name === 'acc-close') { sf.accIsoOpen = false; this._xvGo('accV', 0); return true; }
    if ((m = /^ccw-(start|stop)-(1|2)$/.exec(name))) { sf.ccw[+m[2] - 1].run = m[1] === 'start'; return true; }
    if ((m = /^sw-(start|stop)-(1|2)$/.exec(name))) { sf.sw[+m[2] - 1].run = m[1] === 'start'; return true; }
    if (/^edg-sp-/.test(name)) return edgAct(name, sf.edg);
    if ((m = /^edg-(start|stop)-(1|2)$/.exec(name))) { sf.edg[+m[2] - 1].run = m[1] === 'start'; return true; }
    if ((m = /^(si|rhr|cvs)-(start|stop)$/.exec(name))) {
      var ok = m[2] === 'start' ? sim.startSafety(m[1]) : sim.stopSafety(m[1]);
      if (!ok && m[1] === 'rhr' && m[2] === 'start' && !sim.rhrCmd) return sim.tAvgC > 200 ? '余熱除去起動不可: 一次系平均温度 <= 200℃ 必要' : '余熱除去起動不可: 一次圧力 <= 2.8 MPa 必要';
      return true;
    }
    if ((m = /^mfw-(start|stop)-(1|2)$/.exec(name))) {
      var mi = +m[2] - 1;
      if (m[1] === 'start') sim.startMfw(mi); else sim.stopMfw(mi);
      return true;
    }
    if (name === 'si-blk') { if (!sim.setSiBlock(true)) return '一次圧力 <= 13.8 MPa 必要 (P-11)'; return true; }
    if (name === 'si-unblk') { sim.setSiBlock(false); return true; }
    if (name === 'hepa-open') { this.vent.damperOpen = true; return true; }
    if (name === 'hepa-close') { this.vent.damperOpen = false; return true; }
    if (name === 'hepa-replace') { if (this.vent.repS > 0) return '取替中'; this.vent.repS = 60; this.money.chem += 80; this.money.bal -= 80; return true; }
    if (name === 'h2rec-on') { this.vent.h2Recomb = true; return true; }
    if (name === 'h2rec-off') { this.vent.h2Recomb = false; return true; }
    if (name === 'loop-lost') {
      this.safe.loopLost = true;
      if (this.tb.brk) { this.tb.brk = false; sim.openBreaker(); }
      this._msg('外部電源喪失 (LOOP)');
      return true;
    }
    if (name === 'loop-ok') { this.safe.loopLost = false; this._msg('外部電源 復旧'); return true; }
    if ((m = /^byp-([a-z0-9]+)-(on|off)$/.exec(name))) {
      var bk = m[1], val = m[2] === 'on';
      if (bk in this.byp) { this.byp[bk] = val; this._msg('インターロック ' + bk + ': ' + (val ? '除外' : '使用')); return true; }
    }

    // --- 現場報告・作業依頼 ---
    if ((m = /^work-req-(\d+)$/.exec(name))) {
      var rid = +m[1], rep = null;
      this.reports.forEach(function (r) { if (r.id === rid && r.st === 'new') rep = r; });
      if (!rep) this.reports.forEach(function (r) { if (r.st === 'new' && !rep) rep = r; });
      if (!rep) return '未対応報告なし';
      rep.st = 'fixing'; rep.left = rep.dur || REPAIR_T[rep.eq] || 2400;
      this.money.repair += 450; this.money.bal -= 450;
      this._msg('作業依頼発行: ' + rep.name); return true;
    }
    if ((m = /^rep-open-([a-z0-9]+)$/.exec(name))) {
      var eq = m[1];
      if (!this.broken[eq]) return true;
      var found = this.reports.some(function (r) { return r.eq === eq && r.st !== 'done'; });
      if (!found) this._reportFault(eq, '機器故障 (再起票)');
      return true;
    }
    // テスト用: 故障トグル
    if (name === 'mal-toggle') { this.malfunctions = !this.malfunctions; return true; }

    // --- 補機配管弁 (開/閉/停止・互換トグル) ---
    if ((m = /^xv-([a-zA-Z0-9]+)(?:-(open|close|stop))?$/.exec(name))) {
      var xk = m[1], xop = m[2];
      if (xk in this.xv) {
        if (!this.xvT) this.xvT = {};
        if (xop === 'stop') { this.xvT[xk] = null; return true; }
        var toOpen = xop ? (xop === 'open') : ((this.xvT[xk] != null ? this.xvT[xk] : this.xv[xk]) < 0.5);
        var pl = this._xvPowerLost(xk);
        if (pl) { this._msg(xk + ': ' + pl); return pl; }
        var lk = this._xvLock(xk, toOpen);
        if (lk) { this._msg(xk + ': ' + lk); return lk; }
        var tgt = toOpen ? 1 : 0;
        this.xvT[xk] = Math.abs((this.xv[xk] || 0) - tgt) < 1e-4 ? null : tgt;
        if (this.xvT[xk] == null) this.xv[xk] = tgt;
        if (xk === 'vb' && this.xvT[xk] == null) cd.vbOpen = this.xv.vb > 0.5;
        if (xk === 'msrV' && this.xvT[xk] == null) tb.msrOn = this.xv.msrV > 0.5;
        if (xk === 'sgbdV' && this.xvT[xk] == null) this.sgbd.open = this.xv.sgbdV > 0.5;
        if (xk === 'accV' && this.xvT[xk] == null) sf.accIsoOpen = this.xv.accV > 0.5;
        return true;
      }
    }

    return false;
  };

  // ---- 保存 / 読込 (JSON シリアライズ) ----
  // 炉心の側はほかの号機と同じく全部保存する (前は値を 1 つずつ書いた一覧で、制御棒の基準位置・充てん/給水の状態などが抜けていた)
  PwrBOP.prototype.serialize = function () {
    var core = captureSim(this.sim); core.icId = this.icId;
    return JSON.stringify({
      ver: 1, core: core,
      bop: {
        nis: this.nis, banks: this.banks, selBank: this.selBank, rodX0: this.rodX0, condLeakTph: this.condLeakTph,
        afdPen: this.afdPen, afdPenMin: this.afdPenMin, afdOutMin: this.afdOutMin,
        afdPct: this.afdPct, afdTarget: this.afdTarget, xeTop: this.xeTop, xeBot: this.xeBot, dnbr: this.dnbr,
        loopRcpOn: this.loopRcpOn, loops: this.loops,
        cvcs: this.cvcs, dw: this.dw, cst: this.cst, mu: this.mu, hw: this.hw, cp: this.cp, pol: this.pol,
        secCond: this.secCond, lphOn: this.lphOn, hphOn: this.hphOn, da: this.da,
        mfwStartPump: this.mfwStartPump, lvlMode: this.lvlMode, sgbd: this.sgbd, feedTempC: this.feedTempC,
        tb: this.tb, cond: this.cond, dump: this.dump, safe: this.safe, prt: this.prt, vent: this.vent, byp: this.byp, xv: this.xv, xvT: this.xvT,
        broken: this.broken, reports: this.reports, repSeq: this.repSeq, money: this.money, alarmHist: this.alarmHist
      }
    });
  };

  PwrBOP.prototype.restore = function (jsonStr) {
    var obj = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    if (!obj || !obj.core || !obj.bop) return false;
    var sim = this.sim, c = obj.core; if (globalThis.PPBopCommon) globalThis.PPBopCommon.dropLate(sim, c);
    Object.keys(c).forEach(function (k) {
      if (k === 'icId') return;
      sim[k] = Array.isArray(c[k]) ? c[k].slice() : (c[k] && typeof c[k] === 'object' ? JSON.parse(JSON.stringify(c[k])) : c[k]);
    });
    var b = obj.bop;
    Object.keys(b).forEach(function (k) { this[k] = JSON.parse(JSON.stringify(b[k])); }, this);
    // 反応度・中性子源・平均温度の基準は初期条件にあるので、保存した時の初期条件に合わせる (開いた時の物のままだと、出力が跳ねてトリップする)
    var ic = global.PowerPlantSimPWR && global.PowerPlantSimPWR.INITIAL_CONDITIONS[c.icId];
    if (ic) { sim.ic = ic; this.icId = c.icId; }
    if (!('sgLinked' in c)) {   // 余熱除去・SG の低温・崩壊熱の計算を直す前 (2026-12-22) の保存
      sim.sgLinked = c.icId !== 'cold_shutdown'; sim.sgSubK = 0; sim.rhrV = 0; sim.rhrRate = 0;
      var oldFrac = [0.022, 0.020, 0.010, 0.010, 0.008], nowFrac = [0.03049, 0.01896, 0.01205, 0.00427, 0.00423];   // 崩壊熱の群の割合を今の値に合わせる
      if (sim.decay && sim.decay.length === 5) sim.decay = sim.decay.map(function (v, i) { return v * nowFrac[i] / oldFrac[i]; });
    }
    if (b.rodX0 == null) {   // 2026-12-22 より前の保存: 無い値は、保存した時の初期条件の値で補う
      var ref = new PwrBOP(global.PowerPlantSimPWR.createSimulator(c.icId), c.icId), rc = captureSim(ref.sim);
      Object.keys(rc).forEach(function (k) { if (!(k in c)) sim[k] = rc[k]; });
      this.rodX0 = ref.rodX0;
    }
    // 2026-12-23 より前の保存: 制御群の位置・SG ごとの圧力・足した弁を補う
    if (!c.banks) sim.syncBanks();
    if (!b.afdPen) { this.afdPen = []; this.afdPenMin = 0; this.afdOutMin = 0; }
    if (!c.sgP4) { var sp = sim.sgPressureMPa; sim.sgP4 = [sp, sp, sp, sp]; sim.siBlock = false; }
    if (sim.pv && sim.PV_SPEC) Object.keys(sim.PV_SPEC).forEach(function (k) { if (!sim.pv[k]) sim.pv[k] = { p: sim.PV_SPEC[k].def != null ? sim.PV_SPEC[k].def : 1, t: null }; });
    this.banks = sim.getState().rodBanks;
    this.t = sim.t;
    return true;
  };

  PwrBOP.prototype.getState = function () {
    var st = this.sim.getState();
    if (this.effFactor != null && st.breakerClosed && !st.turbineTripped) {
      st.electricMW = clamp(st.electricMW * this.effFactor, 0, this.sim.def.ratedElectricMW * 1.08);
    }
    var alms = this.collectAlarms(st);
    var NI = global.PPNukeInst;
    var kin = NI ? NI.solveInhour((st.reactivity ? st.reactivity.totalPcm : 0) * 1e-5, this.sim.def.betaGroups, this.sim.def.generationTime) : null;
    return {
      fr: global.PPDrive ? global.PPDrive.fr(this) : {},   // 機器ごとの回転・開きの割合(画面の圧力・流量)
      t: this.t,
      core: st,
      nis: this.nis,
      kin: kin,
      banks: this.banks,
      selBank: this.selBank,
      afdPct: this.afdPct, afdPenMin: this.afdPenMin || 0, afdOutMin: this.afdOutMin || 0,
      afdTarget: this.afdTarget,
      xeTop: this.xeTop,
      xeBot: this.xeBot,
      dnbr: this.dnbr,
      loopRcpOn: this.loopRcpOn,
      loops: this.loops,
      cvcs: this.cvcs,
      dw: this.dw,
      cst: this.cst,
      mu: this.mu,
      hw: this.hw,
      cp: this.cp,
      cpFlowTph: this.cpFlowTph || 0,
      pol: this.pol,
      secCond: this.secCond,
      lphOn: this.lphOn,
      hphOn: this.hphOn,
      da: this.da,
      mfwStartPump: this.mfwStartPump,
      lvlMode: this.lvlMode,
      sgbd: this.sgbd,
      feedTempC: this.feedTempC,
      tb: this.tb,
      gridHz: GRID_HZ,
      cond: this.cond,
      dump: this.dump,
      safe: this.safe,
      prt: this.prt,
      vent: this.vent,
      byp: this.byp,
      xv: this.xv,
      xvT: this.xvT || {},
      broken: this.broken,
      reports: this.reports,
      money: this.money,
      alarms: alms,
      alarmHist: this.alarmHist,
      malfunctions: this.malfunctions,
      snapshots: this.snapshots.map(function (x, i) { return { idx: i, t: x.t }; }),
      condLeakTph: this.condLeakTph || 0, condLeakT: this.condLeakT || 0,
      msgs: this.msgs.slice(-8)
    };
  };

  PwrBOP.prototype.injectMalfunction = function (eq, msg) {
    this._reportFault(eq, msg || '機器故障');
    return true;
  };

  var api = {
    PLANT_ID: 'pwr',
    PwrBOP: PwrBOP,
    EQUIP: EQUIP,
    REPAIR_LIST: REPAIR_LIST,
    REPAIR_T: REPAIR_T,
    BYP_DEF: BYP_DEF,
    F_STEAM_TPH: F_STEAM_TPH,
    MAX_STEP: MAX_STEP,
    RATED_RPM: RATED_RPM,
    GRID_HZ: GRID_HZ
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PwrBOP = api;
})(typeof window !== 'undefined' ? window : globalThis);
