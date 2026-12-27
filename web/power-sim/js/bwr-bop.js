/*
 * power-sim / 3号機 BWR-5 Mark-II 拡張 BOP・核計装(SRM/IRM/APRM)・出力流量マップ・
 * 再循環・RWCU・オフガス(OG/HWC)・Mark-II格納容器/サプレッションプール・RHR・SGTS エンジン (js/bwr-bop.js)
 * 既存の js/plants/engine-bwr.js (PowerPlantSimBWR) を変更せず外側から連動させる本番バックエンド。
 *
 * 実機根拠:
 *  - U.S. NRC BWR/4 & BWR/5 Technology Systems Manual (R-504B):
 *    Ch.2.2 再循環・ジェットポンプ・出力流量マップ(MELLLA+/MCPR) / Ch.2.5 RWCU /
 *    Ch.3.1-3.4 NIS (SRM/IRM 10レンジ/流量バイアス APRM/運転モードスイッチ/SDV) /
 *    Ch.5-6 ECCS (HPCS専用Div-III EDG-H, LPCS, RCIC, RHR 5モード, ADS, SLC) /
 *    Ch.7 Mark-II 格納容器(D/W・S/P・N2イナーティング)・SGTS / Ch.8 復水脱塩(直接サイクル・脱気器なし)・SJAE・オフガス再結合・HWC
 *  - JAEA ATOMICA「沸騰水型軽水炉(BWR)の設備構成」(02-03-01-02)
 *
 * 依存: js/bop-common.js (PPBopCommon), 任意: js/nuke-inst.js (PPNukeInst)
 * ブラウザ (window.BwrBOP) と Node (module.exports) 両対応。
 */
(function (global) {
  'use strict';
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)
  // 指令 g へ、上がり u 秒・下がり w 秒(0⇔1)で動く。ポンプの回り上がり・惰性と、弁の開閉に使う
  function go(x, g, u, w, h) { return x == null ? g : x + clamp(g - x, -h / w, h / u); }

  var C = global.PPBopCommon || (typeof require === 'function' ? require('./bop-common.js') : null);
  if (!C) throw new Error('bwr-bop.js requires bop-common.js (PPBopCommon)');
  var clamp = C.clamp, relax = C.relax, deepClone = C.deepClone;

  var F_STEAM_TPH = 6430;  // 定格主蒸気・給水流量 [t/h] (3293 MWt, 7.07 MPa, 給水 216℃)
  var RATED_RPM = 1800;    // 4極同期機 50Hz/60Hz 系統代表 (1500/1800 のうち 1800rpm = 60Hz)
  var GRID_HZ = 60.0;
  var IRM_FULL_PCT = [0.0004, 0.00125, 0.004, 0.0125, 0.04, 0.125, 0.4, 1.25, 4.0, 12.5]; // レンジ 1..10 のフルスケール [%定格]

  // 修理・交換の対象設備 (12系統)
  var EQUIP = {
    sjae:  '蒸気エゼクタ SJAE',
    ogrec: 'オフガス再結合器',
    msr:   '湿分分離加熱器',
    rwcu:  '原子炉冷却材浄化系',
    rfp:   '給水ポンプ RFP',
    cp:    '復水ポンプ CP',
    rcw:   '原子炉補機冷却水',
    edg:   '非常用ディーゼル',
    crd:   '制御棒駆動水圧系',
    hpcsp: '高圧炉心スプレイ',
    sgts:  '非常用ガス処理系',
    gen:   '発電機'
  };
  var REPAIR_LIST = ['sjae', 'ogrec', 'msr', 'rwcu', 'rfp', 'cp', 'rcw', 'edg', 'crd', 'hpcsp', 'sgts', 'gen'];
  var REPAIR_T = {
    sjae: 1800, ogrec: 2400, msr: 2400, rwcu: 2400, rfp: 3000, cp: 1800,
    rcw: 1800, edg: 3000, crd: 3600, hpcsp: 3600, sgts: 1800, gen: 6000
  };
  var FAULT_POOL = [
    { eq: 'sjae',  msg: 'SJAE 抽気能力低下 (復水器真空緩慢低下)' },
    { eq: 'ogrec', msg: 'オフガス再結合器 触媒効率低下 (H2 上昇)' },
    { eq: 'msr',   msg: 'MSR 再熱蒸気弁 動作不良 (LP 湿り度上昇)' },
    { eq: 'rwcu',  msg: 'RWCU 循環ポンプ シール異常 (炉水導電率上昇)' },
    { eq: 'rfp',   msg: '給水ポンプ 軸受振動高 (給水能力低下)' },
    { eq: 'cp',    msg: '復水ポンプ グランド漏えい' },
    { eq: 'rcw',   msg: '補機冷却水 RCW ポンプ 吐出圧低下' },
    { eq: 'edg',   msg: '非常用ディーゼル 予熱系異常' },
    { eq: 'crd',   msg: 'CRD 水圧ポンプ 圧力変動' },
    { eq: 'sgts',  msg: 'SGTS フィルタ差圧上昇' }
  ];

  // インターロック集約除外盤 (65-01, 12項目)
  var BYP_DEF = [
    { k: 'ascram',  ja: '自動スクラム保護',   sub: '圧力・水位・APRM 異常', en: 'AUTO SCRAM',      subEn: 'P·LVL·APRM' },
    { k: 'rodblk',  ja: '制御棒 引抜阻止',    sub: 'APRM/RBM・周期短',      en: 'ROD WITHDR. BLK', subEn: 'APRM·RBM·PER' },
    { k: 'irmblk',  ja: 'IRM レンジ高 保護',  sub: '起動モード IRM 高高',   en: 'IRM HI-HI PROT',  subEn: 'STARTUP IRM' },
    { k: 'rcfast',  ja: '再循環 高速切替許諾', sub: '給水流量 >=20% 制限',  en: 'RECIRC FAST PERM', subEn: 'FW >= 20%' },
    { k: 'l8trip',  ja: '水位高 L8 保護',     sub: 'タービン・給水停止',    en: 'LVL L8 TRIP',     subEn: 'TB·RFP TRIP' },
    { k: 'msivsc',  ja: 'MSIV 閉 スクラム',   sub: '運転モード 主蒸気隔離', en: 'MSIV CLOS SCRAM', subEn: 'RUN MODE ISO' },
    { k: 'cp',      ja: '復水ポンプ 保護',    sub: 'ホットウェル水位 低',   en: 'CP LOW HW PROT',  subEn: 'HW LVL LO' },
    { k: 'vactrip', ja: '真空低 トリップ',    sub: '復水器真空 低',         en: 'LOW VAC TRIP',    subEn: 'COND VAC LO' },
    { k: 'hold',    ja: 'TG 復帰・保持 阻止', sub: '油圧・真空・暖機未完',  en: 'TG RESET/HOLD',   subEn: 'OIL·VAC·SOAK' },
    { k: 'sync',    ja: '同期投入 阻止',      sub: '回転数・位相差 過大',   en: 'SYNC CHECK BLK',  subEn: 'SPD·PHASE' },
    { k: 'lube',    ja: '潤滑油 保護',        sub: '軸受油圧 喪失',         en: 'LUBE OIL PROT',   subEn: 'BRG OIL LOSS' },
    { k: 'ogiso',   ja: 'オフガス H2 隔離',   sub: '再結合器出口 H2 > 4%',  en: 'OG H2 ISOL',      subEn: 'H2 > 4%' }
  ];

  // 16窓警報定義 (主操作盤 12-01 & 警報履歴 12-02)
  var ALARM_DEF = [
    { id: 'RPV_P_HI',  ja: '原子炉圧力 高',   en: 'RPV PRESS HI' },
    { id: 'RPV_L_LO',  ja: '原子炉水位 低',   en: 'RPV LVL LO' },
    { id: 'RPV_L_HI',  ja: '原子炉水位 高',   en: 'RPV LVL HI' },
    { id: 'APRM_HI',   ja: 'APRM 出力高',     en: 'APRM FLUX HI' },
    { id: 'ROD_BLK',   ja: '引抜阻止/IRM高',  en: 'ROD BLK / IRM' },
    { id: 'MCPR_OSC',  ja: 'MCPR/振動領域',   en: 'MCPR / STAB' },
    { id: 'RECIRC_TR', ja: '再循環 異常',     en: 'RECIRC FAULT' },
    { id: 'RWCU_COND', ja: '炉水導電率 高',   en: 'RX WATER COND' },
    { id: 'VAC_LO',    ja: '復水器真空 低',   en: 'COND VAC LO' },
    { id: 'OG_H2_RAD', ja: 'オフガス H2/線量', en: 'OFFGAS H2/RAD' },
    { id: 'SP_TEMP',   ja: 'S/P 温度高',      en: 'SUPP POOL HI' },
    { id: 'PCV_P_O2',  ja: 'PCV 圧/O2 異常',  en: 'PCV PRESS/O2' },
    { id: 'RCW_BUS',   ja: 'RCW/非常用電源',  en: 'RCW / EMER BUS' },
    { id: 'SGTS_RAD',  ja: 'SGTS/排気筒高',   en: 'SGTS / STACK' },
    { id: 'TG_TRIP',   ja: 'TG トリップ',     en: 'TURBINE TRIP' },
    { id: 'RX_SCRAM',  ja: '原子炉スクラム',  en: 'REACTOR SCRAM' }
  ];

  function makeBwrNis(n0, cold, hzp) {
    var mode = cold ? 'shutdown' : (hzp ? 'startup' : 'run');
    var pct0 = n0 * 100;
    var rng0 = 1;
    for (var r = 0; r < IRM_FULL_PCT.length; r++) {
      if (pct0 <= IRM_FULL_PCT[r] * 0.75) { rng0 = r + 1; break; }
      rng0 = 10;
    }
    var srmIn = n0 < 5e-4;
    return {
      rng: 20261213,
      mode: mode, // 'shutdown' | 'refuel' | 'startup' | 'run'
      countTime: 10,
      srmInserted: srmIn,
      srm: [0, 1, 2, 3].map(function (i) {
        var g = 0.97 + i * 0.02;
        return { id: 'SRM-' + String.fromCharCode(65 + i), gain: g, cps: srmIn ? clamp(n0 * 1e8 * g, 0.5, 1e6) : 0, rate: 0, sig: Math.max(n0, 1e-9) };
      }),
      irmRange: rng0, // 1..10
      irmAutoRange: !cold,   // 高温ゼロ出力も、OP-BWR-02 で「自動」にした後の状態 (手動のままだと、最初の引抜で IRM 高高スクラムになる)
      irm: [0, 1, 2, 3].map(function (i) {
        var g = 0.985 + i * 0.01;
        return { id: 'IRM-' + String.fromCharCode(65 + i), gain: g, pctScale: clamp(pct0 * g / IRM_FULL_PCT[rng0 - 1] * 100, 0, 125) };
      }),
      aprm: [0, 1, 2, 3].map(function (i) {
        var g = 0.994 + i * 0.004;
        return { id: 'APRM-' + String.fromCharCode(65 + i), gain: g, pct: clamp(pct0 * g, 0, 130) };
      }),
      aprmFlowClampPct: 118,
      aprmRodBlockPct: 108,
      rodBlock: false,
      rodBlockWhy: [],
      sdvLevelPct: 0,
      sdvDrainOpen: true,
      suOn: false,   // 物理起動は手順書どおり「入」を押してから(2026-12-27)
      refCps: (cold || hzp) ? Math.max(n0 * 1e8, 10) : null,
      invMPoints: [],
      predRodStep: null,
      hold: null
    };
  }

  function BwrBOP(sim, icId, opts) {
    opts = opts || {};
    this.sim = sim;
    this.icId = icId || (sim.ic && sim.ic.id) || 'rated';
    var cold = this.icId === 'cold_shutdown';
    var hzp = this.icId === 'hot_zero';
    var low = this.icId === 'low_power';
    var rated = !cold && !hzp && !low;

    this.t = 0;
    var st0 = sim.getState();

    // 共通基盤
    this._maint = C.createMaint({
      equip: EQUIP, repairT: REPAIR_T, faultPool: FAULT_POOL,
      malfunctions: opts.malfunctions === true, seed: 3032026
    });
    this._money = C.createMoney({ initialBal: 50000, saleKYenPerMWh: 11.2, fuelKYenPerMWhTh: 0.95 });
    this._hist = C.createHistory({ maxHist: 80, snapIntervalS: 300, maxSnaps: 12 });
    this._byp = C.createBypass(BYP_DEF, cold);

    // 1. 核計装 (SRM / IRM 10レンジ / 流量バイアス APRM / モードスイッチ / SDV)
    this.nis = makeBwrNis(st0.powerFrac, cold, hzp);
    var NI = global.PPNukeInst;
    if (NI && NI.holdCreate) this.nis.hold = NI.holdCreate(st0.powerFrac);

    // 2. 炉心・出力流量マップ・MCPR/MLHGR・再循環・RWCU
    this.coreMap = {
      rodLinePct: rated ? 100 : (low ? 58 : (hzp ? 15 : 0)),
      inExclusionZone: false,
      oscPhase: 0,
      oscAmpPct: 0,
      mcpr: rated ? 1.48 : (low ? 2.15 : 5.0),
      mlhgrKwM: rated ? 36.2 : (low ? 14.5 : 0.2),
      jetMRatio: rated ? 2.02 : (cold ? 0 : 1.85),
      jetDpKPa: rated ? 175 : (cold ? 0 : 45)
    };
    this.rwcu = {
      pumps: [{ run: !cold }, { run: false }],
      demin: [{ use: !cold, cap: 0.88, bw: 0 }, { use: false, cap: 1.0, bw: 0 }],
      hxOutTempC: cold ? 35 : 46,
      rxCond: 0.11,   // 炉水導電率 [µS/cm]
      silicaPpb: 120,
      flowTph: cold ? 0 : 65
    };

    // 3. 給水・復水 (直接サイクル: 脱気器なし、復水濾過脱塩 CF+CD、高低圧給水加熱器、1/3要素)
    this._fc = C.createFeedCond({
      cold: cold, hot: hzp, flowRatedTph: F_STEAM_TPH,
      cpCount: 3, cpRated: 2, cwCount: 3, cwRated: 2, hasDeaerator: false
    });
    this.lphOn = !cold;
    this.hphOn = !cold && !hzp;
    this.lvlMode = { oneElem: cold || hzp };
    this.feedTempC = st0.feedTempC;

    // 4. タービン・MSR・SJAE・オフガス(OG)・水素水化学(HWC)
    this._tb = C.createTurbineAux({
      cold: cold, hot: hzp, ratedRpm: RATED_RPM, gridHz: GRID_HZ,
      holds: [600, 1200, 1800], holdTmin: { 600: 0, 1200: 140, 1800: 180 },
      rates: [0, 60, 180, 360], metalRatedC: 278, bearingRatedC: 66, genRatedKv: 22.0
    });
    this.msr = { on: !cold && !hzp, tempC: cold ? 40 : (hzp ? 180 : 262), moisturePct: cold ? 0 : 0.9 };
    this.og = {
      sjae: [{ run: !cold }, { run: false }],
      recombOn: !cold,
      recombTempC: cold ? 35 : (hzp ? 190 : 365),
      h2Pct: cold ? 0.02 : 0.45,        // 再結合器出口 H2 [%] (>4% 爆発限界)
      charcoalDelayMin: 42,
      stackRad: cold ? 0.05 : 0.35,     // 排気筒線量 [µSv/h]
      hwcOn: rated || low,              // 水素注入 (IGSCC抑制 vs 主蒸気N-16増加)
      hwcPpm: (rated || low) ? 0.8 : 0.0,
      n16Rad: (rated || low) ? 1.85 : 0.08 // 主蒸気管 N-16 [mSv/h 相当]
    };

    // 5. Mark-II 格納容器(PCV)・サプレッションプール(S/P)・RHR・補機冷却(RCW/RSW)・電源(EDG A/B/H)・SGTS
    this.pcv = {
      dwPressKPa: cold ? 101.3 : 103.2,
      dwTempC: cold ? 32 : 52,
      spTempC: cold ? 22 : 26.5,        // S/P 水温 [℃] (>35警報, >49スクラム, >95 HCTL)
      spLevelM: 7.05,                   // S/P 水位 [m] (通常 6.8〜7.2m)
      o2Pct: cold ? 20.9 : 1.8,         // 窒素イナーティング (<3.5% で出力運転)
      h2Pct: 0.02,
      n2Makeup: false,
      ventOpen: false
    };
    this.rhr = {
      mode: cold ? 'sdc' : 'off',       // 'off' | 'sdc' | 'spc' | 'spray' | 'lpci'
      pumps: [{ run: cold }, { run: false }],
      flowTph: cold ? 420 : 0,
      hxOutTempC: cold ? 38 : 26
    };
    this.safe = {
      rcw: [{ run: true }, { run: !cold }],
      rsw: [{ run: true }, { run: !cold }],
      rcwTempC: cold ? 24 : 31.5,
      edg: [
        { id: 'EDG-A', div: 1, run: false, rpm: 0, brk: false, loadPct: 0 },
        { id: 'EDG-B', div: 2, run: false, rpm: 0, brk: false, loadPct: 0 },
        { id: 'EDG-H', div: 3, run: false, rpm: 0, brk: false, loadPct: 0 } // HPCS 専用 Div-III
      ],
      loopLost: false,
      adsActuated: false
    };
    this.sgts = {
      run: false,
      rbDpPa: -45,      // 原子炉建屋負圧 [Pa]
      hepaDpKPa: 0.42
    };

    this.effFactor = 1.0;
    this.broken = this._maint.state.broken;
    this.reports = this._maint.state.reports;
    this.money = this._money.state;
    this.byp = this._byp.map;
    this.alarmHist = this._hist.alarmHist;
    this.snapshots = this._hist.snapshots;
  }

  BwrBOP.prototype._bypFlag = function (k) { return this._byp.isBypassed(k); };

  BwrBOP.prototype.injectMalfunction = function (eq, msg) {
    var self = this;
    this._maint.reportFault(eq, msg || '機器故障', this.t, function (e) { self._applyBroken(e); });
    return true;
  };
  // 故障した機器を実際に止める・弱らせる (修理が終わるまで効き続ける)
  BwrBOP.prototype._applyBroken = function (e) {
    var sim = this.sim;
    if (e === 'rfp' && !this._rfpFault) this._rfpFault = sim.injectFault({ type: 'feed.capacity', value: 0.8 });
    if (e === 'hpcsp' && sim.hpcsOn) sim.hpcsOn = false;
    if (e === 'crd') sim.crdPumpOn[0] = false;
    if (e === 'gen' || e === 'brg') sim.tripTurbine();
  };
  BwrBOP.prototype._healBroken = function (e) {
    if (e === 'rfp' && this._rfpFault) { this.sim.clearFault(this._rfpFault); this._rfpFault = null; }
  };

  /* 外部電源喪失 (LOOP) と全交流電源喪失 (SBO)。2 号機 (pwr-bop.js) と同じ考え方:
   *  - 外部電源を失うと常用母線の電動機 (再循環ポンプ・復水・循環水など) が止まる (js/motor-bus.js)。
   *    RPS 母線も無電圧になりスクラム、MSIV が閉じる。EDG-A/B/H は母線の不足電圧で自動起動する。
   *  - EDG-A/B がどちらも並列しないと蓄電池の充電ができず、8 時間 (推定。米国 10 CFR 50.63 は 4〜8 時間の対処を求める) で尽きる。
   *    尽きると RCIC は制御できず止まる (福島第一 2011 年の教訓)。HPCS は専用の EDG-H が並列していないと使えない。 */
  BwrBOP.prototype._acPower = function (dt) {
    var sf = this.safe, sim = this.sim, self = this, say = function (t) { self._maint.pushMsg(t, self.t); };
    var gl = !!(sim._fhas && sim._fhas('grid.loss'));
    if (gl && !this._gridF) { this._gridF = true; if (!sf.loopLost) this.act('loop-lost'); }
    if (!gl && this._gridF) { this._gridF = false; if (sf.loopLost) this.act('loop-ok'); }
    var nFail = sim._fhas && sim._fhas('edg.fail') ? Math.min(3, Math.round(sim._fsum('edg.fail'))) : 0;
    sf.edg.forEach(function (g, i) { if (i < nFail && g.run) { g.run = false; say('非常用ディーゼル ' + g.id + ' 起動失敗'); } });
    sim.rpsLost = !!sf.loopLost;
    if (sf.loopLost) {
      if (!this._edgAuto) {
        this._edgAuto = true;
        sf.edg.forEach(function (g, i) { if (i >= nFail) g.run = true; });
        say('非常用ディーゼル 自動起動 (非常用母線 不足電圧)');
        if (!sim.scramActive && typeof sim.scram === 'function') { sim.scram(); say('スクラム・MSIV 閉 (RPS 母線 不足電圧)'); }
      }
    } else this._edgAuto = false;
    if (sf.loopLost && sim.feedPumpOn) {   // タービン駆動の給水ポンプは MSIV 閉で駆動蒸気を失い、復水ポンプも止まって吸込みもない
      var fwStop = false;
      for (var fi = 0; fi < 2; fi++) if (sim.feedPumpOn[fi]) { sim.stopFeedPump(fi); fwStop = true; }
      if (fwStop) say('給水ポンプ FWP-A/B 停止 (駆動蒸気・復水の喪失)');
    }
    sim.eccsBus = [!sf.loopLost || sf.edg[0].brk, !sf.loopLost || sf.edg[2].brk];   // 無電圧の間は HPCS・LPCS は回らない
    var sboNow = sf.loopLost && !sf.edg[0].brk && !sf.edg[1].brk;
    sim.acLost = sboNow;
    this._sboT = sboNow ? (this._sboT || 0) + dt : 0;   // ディーゼルの並列 (約 10 秒) を待ってから宣言
    if (sboNow && this._sboT > 30 && !this._sboMsg) { this._sboMsg = true; say('全交流電源喪失 (SBO): 直流電源 (蓄電池) で対応中。RCIC で注水を続けてください'); }
    if (!sboNow) this._sboMsg = false;
    if (sf.battPct == null) sf.battPct = 100;
    var b0 = sf.battPct;
    if (sboNow) sf.battPct = Math.max(0, sf.battPct - 100 / (8 * 3600) * dt);
    else sf.battPct = Math.min(100, sf.battPct + 100 / (4 * 3600) * dt);
    [50, 25].forEach(function (lv) { if (b0 > lv && sf.battPct <= lv) say('直流電源 (蓄電池) 残量 ' + lv + '%'); });
    if (b0 > 0 && sf.battPct <= 0) say('直流電源 枯渇: RCIC 制御不能 (停止)');
    sim.dcLost = sf.battPct <= 0;
  };

  BwrBOP.prototype.step = function (dtReal, timeScale) {
    var dt = Math.max(0, dtReal * (timeScale || 1));
    if (dt <= 0) return this.getState();

    var sim = this.sim;
    var broken = this._maint.state.broken;
    var nis = this.nis;
    var cm = this.coreMap;
    var rw = this.rwcu;
    var tb = this._tb.state;
    var fc = this._fc.state;
    var og = this.og;
    var pcv = this.pcv;
    var rhr = this.rhr;
    var sf = this.safe;
    this._acPower(dt);

    // 1. 事前インターロック・物理連動 (エンジン step 前)
    if (this._bypFlag('rcfast') && sim.pumpOn) {
      // 除外時はエンジン制約前の強制許可は act 側で処理
    }
    // 給水加熱器(LPH/HPH)喪失による給水温度低下 (BWRは給水低温でボイド減少→正の反応度)
    sim.fwLpOn = !!this.lphOn; sim.fwHpOn = !!this.hphOn;   // 給水温度は engine-bwr.js の 1 か所で計算し、炉へ入る水と指示を同じ値にする
    this.feedTempC = sim.feedTempNowC;

    // 出力流量マップ不安定領域 (MELLLA+ 高出力・低流量) の密度波振動
    var pPctPre = sim.thermalFrac * 100;
    var wPctPre = sim.flowFrac * 100;
    cm.inExclusionZone = (pPctPre > 45 && wPctPre < 42 && !sim.scramActive);
    if (cm.inExclusionZone) {
      cm.oscPhase = (cm.oscPhase + dt * (2 * Math.PI / 2.4)) % (2 * Math.PI); // 約 0.4 Hz の典型 BWR 密度波振動
      cm.oscAmpPct = clamp(relax(cm.oscAmpPct, clamp((pPctPre - 45) * 0.45 + (42 - wPctPre) * 0.55, 2, 26), dt, 18), 0, 28);
      if (sim.setTestReactivity) {
        sim.setTestReactivity(Math.sin(cm.oscPhase) * cm.oscAmpPct * 5.5);
      }
    } else {
      cm.oscAmpPct = relax(cm.oscAmpPct, 0, dt, 10);
      if (sim.setTestReactivity && Math.abs(sim.testReactivityPcm || 0) > 0.1) {
        sim.setTestReactivity(0);
      }
    }

    // 2. コアエンジン step
    var st = sim.step(dtReal, timeScale);
    this.t = st.t;

    // 3. 核計装 (SRM / IRM 10レンジ / 流量バイアス APRM / 運転モード / SDV)
    var n = Math.max(st.powerFrac, 1e-9);
    var pct = n * 100;
    var wPct = clamp(st.flowFrac * 100, 0, 115);
    var NI = global.PPNukeInst;
    var kin = NI ? NI.solveInhour((st.reactivity ? st.reactivity.totalPcm : 0) * 1e-5) : { omega: 0, periodS: Infinity, surDpm: 0 };

    // 検出器の出し入れ: 炉心の中央から下端の外まで約 60 秒。引き抜くほど届く中性子が減る (全引抜で約 1/10^5。推定)
    nis.srmPos = go(nis.srmPos, nis.srmInserted ? 1 : 0, 60, 60, dt);
    nis.srm.forEach(function (c) {
      if (nis.srmPos > 0) {
        var noise = 1 + (C.rngNext(nis) - 0.5) * (0.04 / Math.sqrt(Math.max(nis.countTime, 1)));
        c.cps = clamp(n * 1e8 * c.gain * noise * Math.pow(10, -5 * (1 - nis.srmPos)), 0, 1e6);
        c.rate = kin.omega;
      } else {
        c.cps = 0; c.rate = 0;
      }
    });
    if (nis.irmAutoRange) {
      for (var r = 0; r < IRM_FULL_PCT.length; r++) {
        if (pct <= IRM_FULL_PCT[r] * 0.72) { nis.irmRange = r + 1; break; }
        nis.irmRange = 10;
      }
    }
    var irmFs = IRM_FULL_PCT[clamp(nis.irmRange - 1, 0, 9)];
    var irmHi = false, irmHiHi = false;
    nis.irm.forEach(function (c) {
      c.pctScale = clamp(pct * c.gain / irmFs * 100, 0, 125);
      if (c.pctScale >= 85) irmHi = true;
      if (c.pctScale >= 96) irmHiHi = true;
    });
    nis.aprmFlowClampPct = clamp(0.66 * wPct + 54, 15, 118);
    nis.aprmRodBlockPct = clamp(0.66 * wPct + 42, 12, 108);
    var aprmTrip = false, aprmMax = 0;
    nis.aprm.forEach(function (c) {
      var osc = Math.sin(cm.oscPhase) * cm.oscAmpPct * 0.5;
      c.pct = clamp(pct * c.gain + osc, 0, 135);
      var lim = nis.mode === 'run' ? nis.aprmFlowClampPct : 15;
      if (c.pct >= lim) aprmTrip = true;
      if (c.pct > aprmMax) aprmMax = c.pct;
    });
    // APRM 引抜阻止には実機相当の復帰ヒステリシス(3%)と振動領域中のチャタリング防止保持(8s)を持たせる
    var blkLim = nis.mode === 'run' ? nis.aprmRodBlockPct : 12;
    if (aprmMax >= blkLim) {
      nis._aprmBlkLatched = true;
      nis._aprmBlkHold = cm.inExclusionZone ? 8.0 : 2.0;
    } else if (nis._aprmBlkLatched) {
      nis._aprmBlkHold = Math.max(0, (nis._aprmBlkHold || 0) - dt);
      if (nis._aprmBlkHold <= 0 && aprmMax < blkLim - 3.0) {
        nis._aprmBlkLatched = false;
      }
    }
    var aprmBlk = !!nis._aprmBlkLatched;

    // 制御棒引抜阻止要因 & IRM/APRM/L8 自動スクラム
    var why = [];
    if (nis.mode === 'shutdown') why.push('MODE_SD');
    if (nis.mode === 'startup' && irmHi) why.push('IRM_UPSCALE');
    if (aprmBlk) why.push('APRM_FLOW_BIAS');
    if (kin.surDpm > 2.5) why.push('SUR_HI');
    if (isFinite(kin.periodS) && kin.periodS > 0 && kin.periodS < 30) why.push('PERIOD_SHORT');
    if (nis.sdvLevelPct > 25) why.push('SDV_HI');
    nis.rodBlockWhy = why;
    nis.rodBlock = !this._bypFlag('rodblk') && why.length > 0;

    if (!sim.scramActive && !this._bypFlag('ascram')) {
      if (nis.mode === 'startup' && irmHiHi && !this._bypFlag('irmblk')) {
        sim.scram();
        this._maint.pushMsg('IRM 高高スクラム (レンジ ' + nis.irmRange + ' 超過)', this.t);
      } else if (aprmTrip) {
        sim.scram();
        this._maint.pushMsg('APRM 流量バイアス出力高スクラム', this.t);
      } else if (pcv.spTempC > 49) {
        sim.scram();
        this._maint.pushMsg('サプレッションプール温度高 (>49℃) スクラム', this.t);
      }
    }
    // APRM 1 台ごとの灯。高高はスクラムの設定値を越えた物を、スクラムの復帰まで覚えておく(出力はすぐ落ちるので、どれで止まったか残す)
    var hhLim = nis.mode === 'run' ? nis.aprmFlowClampPct : 15;
    nis.aprm.forEach(function (c) {
      c.hh = c.pct >= hhLim || (!!c.hh && !!sim.scramActive);
      c.hi = c.pct >= blkLim;
      c.dn = c.pct < 3;
    });
    // SDV 水位: スクラム時に満水化、ドレン弁開で徐々に排水
    if (sim.scramActive) {
      nis.sdvLevelPct = clamp(relax(nis.sdvLevelPct, 88, dt, 6), 0, 100);
    } else if (nis.sdvDrainOpen) {
      nis.sdvLevelPct = clamp(nis.sdvLevelPct - dt * 1.8, 0, 100);
    }
    if (NI && NI.holdStep && nis.hold) {
      NI.holdStep(nis.hold, st.powerFrac, kin.surDpm, dt);
    }

    // 4. 炉心熱的余裕 (MCPR / MLHGR / ジェットポンプ) & RWCU
    var pFrac = Math.max(st.thermalFrac, 0.001);
    var fFrac = Math.max(st.flowFrac, 0.05);
    cm.rodLinePct = clamp(pPctPre / Math.max(0.32 + 0.68 * fFrac, 0.25), 0, 130);
    var mcprTgt = pFrac < 0.05 ? 5.0 : clamp(1.48 * Math.pow(fFrac / pFrac, 0.42) - cm.oscAmpPct * 0.014, 0.92, 5.0);
    cm.mcpr = clamp(relax(cm.mcpr, mcprTgt, dt, 6), 0.90, 5.0);
    cm.mlhgrKwM = clamp(relax(cm.mlhgrKwM, pFrac * 36.2 * (1 + cm.oscAmpPct * 0.012), dt, 6), 0, 60);
    var rcRun = (st.recircPumpOn || []).filter(Boolean).length;
    cm.jetMRatio = relax(cm.jetMRatio, rcRun > 0 ? clamp(1.75 + 0.27 * fFrac, 0.5, 2.4) : 0, dt, 6);   // 駆動水が惰性で減るのに合わせて下がる
    cm.jetDpKPa = clamp(175 * fFrac * fFrac, 0, 220);

    // RWCU 運転・炉水導電率
    var rwRun = RFN(rw.pumps);
    if (broken.rwcu && rwRun > 0) rwRun = Math.max(0, rwRun - 1);
    var rwDemIn = 0;
    rw.demin.forEach(function (d) {
      if (d.bw > 0) { d.bw = Math.max(0, d.bw - dt); d.use = false; if (d.bw === 0) d.cap = 1.0; }
      else if (d.use && rwRun > 0) {
        rwDemIn++;
        d.cap = clamp(d.cap - 0.025 * (dt / 3600), 0, 1);
      }
    });
    rw.flowTph = rwRun * 65;
    rw.hxOutTempC = clamp(relax(rw.hxOutTempC, sf.rcwTempC + (rwRun > 0 ? 15 : 4), dt, 25), 20, 120);
    var condIn = fc.secCond * 0.45;
    var rxCondTgt = (rwRun > 0 && rwDemIn > 0) ? (0.09 + condIn * 0.25) : (0.45 + condIn * 1.4);
    rw.rxCond = clamp(relax(rw.rxCond, rxCondTgt, dt, 40), 0.06, 4.0);
    rw.silicaPpb = clamp(relax(rw.silicaPpb, rwRun > 0 ? 110 : 480, dt, 80), 40, 1200);

    // 5. 復水・給水・復水器真空 (直接サイクル)
    var bypassTph = (st.bypassKgS || 0) * 3.6;
    var steamTph = Math.max(0, st.condSteamKgS * 3.6 - bypassTph);   // タービンの排気。逃し安全弁・RCIC の蒸気は S/P へ行くので復水器には戻らない
    var feedTph = Math.max(0, st.feedFlowKgS - (st.rcicKgS || 0)) * 3.6;
    var sjaeRun = og.sjae.filter(function (s) { return s.run; }).length;
    if (broken.sjae && sjaeRun > 0) sjaeRun = 0;
    fc.cond.vp = sjaeRun > 0; // BWR は SJAE が復水器空気抽出を担う

    var self = this;
    var fcOut = this._fc.step(dt, {
      sim: this.sim,
      steamFlowTph: steamTph,
      feedFlowTph: feedTph,
      bypassFlowTph: bypassTph,
      auxSt: tb.auxSt || st.pressureMPa > 1.2,
      gland: !!tb.gland,
      cwBroken: false,
      cpBroken: !!broken.cp,
      vpBroken: !!broken.sjae,
      diskBroken: false,
      tubeLeak: false,
      bypCp: this._bypFlag('cp'),
      bypVac: this._bypFlag('vactrip'),
      onTripCp: function () { self._maint.pushMsg('ホットウェル水位低: 復水ポンプ保護トリップ', self.t); },
      onTripVac: function () {
        if (!st.turbineTripped) {
          sim.tripTurbine();
          self._maint.pushMsg('復水器真空低 (<65 kPa): タービントリップ', self.t);
        }
      }
    });

    sim.condAvailKgS = fcOut.cpCapTph / 3.6;   // 復水ポンプが送れる量が、給水できる量の上限になる

    // L8 水位高トリップ (+0.85m)。動作 (タービントリップ・給水ポンプ停止・RCIC/HPCS の注水停止) は engine-bwr.js の 1 か所で行う。
    // 前はここではタービンだけを止め、給水ポンプは +1.5m まで回り続けていた (2026-12-22)
    sim.scramByp = this._bypFlag('ascram'); sim.msivScByp = this._bypFlag('msivsc');
    sim.l8SetM = this._bypFlag('l8trip') ? Infinity : 0.85;
    if (sim.l8Trip && !this._l8Msg) this._maint.pushMsg('原子炉水位高 L8: タービン・給水ポンプ保護トリップ', this.t);
    this._l8Msg = !!sim.l8Trip;

    // 6. タービン・MSR・オフガス・HWC
    var msrEff = broken.msr ? 0 : RF(this.msr, 'on');   // 加熱蒸気弁の開きに従う
    this.msr.tempC = clamp(relax(this.msr.tempC, st.tsatC - 95 + 73 * msrEff, dt, 30), 35, 290);
    this.msr.moisturePct = clamp(relax(this.msr.moisturePct, st.steamFlowKgS > 50 ? 11.5 - 10.6 * msrEff : 0, dt, 20), 0, 15);
    this.effFactor = (0.92 + 0.08 * msrEff) * (0.965 + 0.035 * RF(this, 'hphOn')) * clamp(0.85 + fc.cond.vac / 640, 0.78, 1.01);

    this._tb.step(dt, {
      tripped: st.turbineTripped,
      steamTempC: st.tsatC,
      steamPressMPa: st.pressureMPa,
      loadFrac: st.thermalFrac,
      vac: fc.cond.vac,
      bypLube: this._bypFlag('lube'),
      extraVib: broken.msr ? 1.2 : 0,
      ehcTrip: true, dexpTrip: 3.0,
      onTrip: function (msg) { if (sim.turbineTripped) return; sim.tripTurbine(); self._maint.pushMsg(msg, self.t); },
      onFault: function (eq, msg) { self._maint.reportFault(eq, msg, self.t, function (e) { self._applyBroken(e); }); }
    });
    // エンジン側の回転数と並列を同期
    if (!st.turbineTripped && tb.rolling) {
      sim.tgRoll = true;
      sim.tgSpeedFrac = clamp(tb.rpm / RATED_RPM, 0, 1.2);
    } else if (st.turbineTripped) {
      // 惰行は計算の本体 (engine-bwr) の回転数に合わせる。ターニングの低速域は復水器側の値を主操作盤へ渡す
      if (sim.tgSpeedFrac * RATED_RPM > 5) tb.rpm = sim.tgSpeedFrac * RATED_RPM;
      else sim.tgSpeedFrac = tb.rpm / RATED_RPM;
    }

    // オフガス(OG) & 水素水化学(HWC)
    var radProd = st.thermalFrac * (og.hwcOn ? 1.35 : 1.0);
    var recOk = og.recombOn && !broken.ogrec && sjaeRun > 0;
    og.recombTempC = clamp(relax(og.recombTempC, recOk ? (160 + st.thermalFrac * 210) : 45, dt, 35), 25, 480);
    var h2Tgt = st.thermalFrac < 0.02 ? 0.02 : (recOk ? (0.35 + (og.hwcOn ? 0.25 : 0)) : clamp(1.5 + radProd * 4.2, 0.5, 8.0));
    og.h2Pct = clamp(relax(og.h2Pct, h2Tgt, dt, 30), 0, 10);
    if (og.h2Pct > 4.0 && !this._bypFlag('ogiso') && sjaeRun > 0) {
      og.sjae.forEach(function (s) { s.run = false; });
      this._maint.pushMsg('オフガス H2 > 4%: オフガス隔離 (SJAE 停止)', this.t);
    }
    og.hwcPpm = 0.8 * RF(og, 'hwcOn');
    og.n16Rad = clamp(relax(og.n16Rad, st.thermalFrac * (og.hwcOn ? 1.85 : 0.48), dt, 12), 0.02, 10);
    og.stackRad = clamp(relax(og.stackRad, 0.05 + st.thermalFrac * 0.30 + (st.damaged ? (pcv.failed ? 100 : 45.0) : (pcv.failed ? 3.0 : 0)) - (this.sgts.run ? 0.15 : 0), dt, 25), 0.02, 100);

    // 7. Mark-II 格納容器(PCV)・サプレッションプール(S/P)・RHR・RCW/RSW・EDG(A/B/H)・SGTS
    var rcwOn = RFN(sf.rcw), rswOn = RFN(sf.rsw);
    if (broken.rcw && rcwOn > 0) rcwOn = Math.max(0, rcwOn - 1);
    if (sf.loopLost) {
      // 外部電源喪失時は EDG-A/B が並列していない系統の補機が停止
      var busA = sf.edg[0].brk, busB = sf.edg[1].brk;
      this.busF = go(this.busF, busA || busB ? 1 : 0, 6, 8, dt);   // 無電圧になると惰性で止まり、ディーゼルの並列で回り直す
    } else this.busF = go(this.busF, 1, 6, 8, dt);
    rcwOn *= this.busF; rswOn *= this.busF;
    var rcwCool = (rcwOn > 0 && rswOn > 0) ? Math.min(rcwOn, rswOn) : 0;
    sf.rcwTempC = clamp(relax(sf.rcwTempC, rcwCool > 0.1 ? (24 + (st.thermalFrac * 8 + (st.sdcMW || 0) * 0.07) / rcwCool) : 68, dt, 45), 18, 85);

    // 非常用ディーゼル EDG-A / EDG-B / EDG-H (HPCS専用)
    sf.edg.forEach(function (e, idx) {
      if (broken.edg && idx === 0) { e.run = false; }
      if (e.run) {
        e.rpm = clamp(e.rpm + dt * 115, 0, 900);
        e.brk = e.rpm >= 880;
        e.loadPct = e.brk ? relax(e.loadPct, sf.loopLost ? (idx === 2 ? (st.hpcsOn ? 78 : 15) : 64) : 12, dt, 1.5) : 0;   // 補機が順に入って負荷が増える
      } else {
        e.rpm = Math.max(0, e.rpm - dt * 140);
        e.brk = false; e.loadPct = Math.max(0, e.loadPct - 20 * dt);
      }
    });

    // RHR 5モード運転
    var rhrRun = RFN(rhr.pumps);
    var rhrCooling = (rhrRun > 0 && rcwCool > 0.05 && rhr.mode !== 'off');
    // 停止時冷却の配管は低圧用なので、原子炉圧力が 0.95 MPa を超えると入口弁が閉じてポンプも止まる。水位低 L3 でも閉じる
    if (rhr.mode === 'sdc' && rhrRun > 0 && (st.pressureMPa > 0.95 || (st.waterLevelM < -1.0 && sim.levelProt))) {
      rhr.pumps.forEach(function (p) { p.run = false; }); rhr.mode = 'off'; rhrCooling = false;
      this._maint.pushMsg('停止時冷却 SDC 自動隔離 (' + (st.pressureMPa > 0.95 ? '原子炉圧力 0.95 MPa 超' : '原子炉水位低 L3') + ')', this.t);
    }
    // 系統の弁 (モードの切替) は約 10 秒で動く。流量は回転と弁の開きに従う
    var rv = rhr.vF || (rhr.vF = { sdc: rhr.mode === 'sdc' ? 1 : 0, lpci: rhr.mode === 'lpci' ? 1 : 0, any: rhr.mode !== 'off' ? 1 : 0 });
    rv.sdc = go(rv.sdc, rhr.mode === 'sdc' && !pcv.failed ? 1 : 0, 10, 10, dt);
    rv.lpci = go(rv.lpci, rhr.mode === 'lpci' ? 1 : 0, 10, 10, dt);
    rv.any = go(rv.any, rhr.mode !== 'off' ? 1 : 0, 10, 10, dt);
    sim.sdcPumps = rhrRun * rv.sdc;   // 炉水の除熱は engine-bwr.js の熱収支に入る
    sim.sdcSinkC = 200 + (sf.rcwTempC - 200) * Math.min(1, rcwCool);                   // 補機冷却水が止まると冷やせない
    sim.lpciPumps = rhrRun * rv.lpci;
    rhr.flowTph = rhrRun * rv.any * 420;
    rhr.hxOutTempC = clamp(relax(rhr.hxOutTempC, rhrCooling ? (sf.rcwTempC + 6) : pcv.spTempC, dt, 25), 20, 120);

    // 格納容器の限界: 最高使用圧力 310 kPa[gage] (1Pd)、限界圧力はその 2 倍 (2Pd = 620 kPa[gage]、200 ℃)。
    //   根拠: 国内 BWR の重大事故対策の審査資料 (柏崎刈羽 6/7・東海第二) が 2Pd・200 ℃ を限界とする。ここでは 2Pd を超えると漏えい口が開くとする。
    // 流れ出す量は絶対圧に比例 (臨界流)、大気圧に近づくと減る。ベントは 1Pd で定格熱出力の約 1% の蒸気 (15 kg/s)、破損口は約 0.3 m2 (推定)
    var pOut = pcv.dwPressKPa, pSub = Math.sqrt(Math.max(0, 1 - Math.pow(101.3 / Math.max(pOut, 101.3), 2)));
    var outKgS = ((pcv.ventOpen ? 0.0365 : 0) + (pcv.failed ? 0.44 : 0)) * pOut * pSub;
    var psatSp = 0.61094 * Math.exp(17.625 * pcv.spTempC / (pcv.spTempC + 243.04));   // プール水温の飽和蒸気圧 kPa
    var outSteamKgS = outKgS * clamp(psatSp / Math.max(pOut, 1), 0, 1);   // 出ていく気体のうち蒸気の分。プールが蒸発して補い、蒸発熱を奪う

    // サプレッションプール S/P 熱収支 (Mark-II: プール水 約 3,000 t、水面積 約 280 m2)
    // SRV 逃がし・RCIC 排気の蒸気が凝縮して昇温・水位上昇 (蒸気 1 kg で約 2.6 MJ)。RHR SPC は熱交 1 台あたり UA 約 0.67 MW/K
    var spHeatKgS = (st.reliefKgS || 0) + (st.rcicRun ? 14 : 0);   // reliefKgS には手動で開けた SRV の分も入っている
    var spMassKg = 3.0e6 + (pcv.spLevelM - 7.05) * 280 * 1000;
    var spInMW = spHeatKgS * (2.68 - 0.004186 * pcv.spTempC);
    var spOutMW = ((rhrCooling && rhr.mode === 'spc') ? 0.67 * rhrRun * Math.max(0, pcv.spTempC - sf.rcwTempC) : 0)
      + 0.02 * Math.max(0, pcv.spTempC - 26)   // 壁・空調への放熱
      + outSteamKgS * 2.2;                     // ベント・破損口から出る蒸気の蒸発熱
    pcv.spTempC = clamp(pcv.spTempC + (spInMW - spOutMW) * 1e6 * dt / (spMassKg * 4186), 18, 200);
    // HPCS・LPCS は S/P から吸い込む
    pcv.spLevelM = clamp(pcv.spLevelM + (spHeatKgS - outSteamKgS - (st.hpcsKgS || 0) - (st.lpcsKgS || 0) - (st.lpciKgS || 0)) * dt / (1000 * 280), 5.5, 9.99);

    // ドライウェル・ウェットウェル圧力: 窒素 (温度で膨張) + プール水温の飽和蒸気圧 + 水素
    var tK = pcv.spTempC + 273.15;
    var dwSprayCool = (rhrCooling && rhr.mode === 'spray') ? 1 : 0;
    var steamKPa = Math.max(0, psatSp - 3.5) * (dwSprayCool ? 0.3 : 1);
    var h2KPa = pcv.h2Pct * 1.2;
    if (!pcv.n2Kpa) pcv.n2Kpa = 101.8;
    // 窒素は出ていく気体と一緒に減る。圧力が高い時は空間 約 9,800 m3 が入れ替わる時間で決まる
    if (pcv.ventOpen || pcv.failed) pcv.n2Kpa = relax(pcv.n2Kpa, Math.max(0, 101.3 - steamKPa), dt, pcv.failed ? 120 : (pOut > 130 ? 1400 : 120));
    var dwPTgt = Math.max(100.5, pcv.n2Kpa * tK / 299.7 + steamKPa + h2KPa + (st.damaged && !pcv.ventOpen && !pcv.failed ? 25 : 0) - (dwSprayCool ? 4 : 0));
    pcv.dwPressKPa = clamp(relax(pcv.dwPressKPa, dwPTgt, dt, 20), 100, 990);
    if (!pcv.failed && pcv.dwPressKPa > 721) {
      pcv.failed = true;
      this._maint.pushMsg('格納容器 過圧破損 (限界圧力 620 kPa[gage] 超): 原子炉建屋へ蒸気 漏えい', this.t);
      // 減圧でプール水が沸騰し、漏れた蒸気がポンプ室に回るので、S/P から吸い込むポンプと RCIC は使えなくなる
      var lost = sim.hpcsOn || sim.lpcsOn || st.rcicRun || rhrRun > 0;
      sim.hpcsOn = false; sim.lpcsOn = false; rhr.pumps.forEach(function (p) { p.run = false; });
      if (lost) this._maint.pushMsg('ECCS ポンプ・RCIC 停止 (プール水 減圧沸騰・ポンプ室 蒸気)', this.t);
    }
    sim.pcvFailed = !!pcv.failed; sim.eccsLost = !!pcv.failed;
    var dwHeat = Math.max(0, pcv.spTempC - 35) * 0.5 + (st.damaged ? 60 : 0);
    pcv.dwTempC = clamp(relax(pcv.dwTempC, 32 + st.thermalFrac * 20 + dwHeat - (dwSprayCool ? 25 : 0), dt, 60), 25, 200);
    if (pcv.n2Makeup) pcv.o2Pct = clamp(pcv.o2Pct - dt * 0.12, 0.8, 20.9);
    else if (pcv.ventOpen) pcv.o2Pct = clamp(pcv.o2Pct + dt * 0.08, 0.8, 20.9);
    // 水素: 燃料被覆管 (ジルカロイ) と水蒸気の反応。1,000 ℃ を超えると温度とともに急に増える。窒素封入中は燃えない
    var zrH2 = st.fuelTempC > 1000 ? 0.004 * Math.exp(Math.min(6, (st.fuelTempC - 1200) / 150)) : 0;
    pcv.h2Pct = clamp(pcv.h2Pct + zrH2 * dt - (pcv.ventOpen ? pcv.h2Pct * dt / 600 : 0), 0, 30);

    // SGTS 建屋負圧・HEPA 差圧
    if (this.sgts.repS > 0) {   // フィルタの取替 (約 1 分)
      this.sgts.hepaDpKPa += (0.35 - this.sgts.hepaDpKPa) * Math.min(1, dt / this.sgts.repS);
      this.sgts.repS = Math.max(0, this.sgts.repS - dt); if (this.sgts.repS === 0) this._maint.pushMsg('SGTS フィルタ取替完了', this.t);
    }
    if (this.sgts.run && !broken.sgts) {
      this.sgts.rbDpPa = clamp(relax(this.sgts.rbDpPa, pcv.failed && outKgS > 1 ? 5 : -120, dt, 12), -200, 5);
      this.sgts.hepaDpKPa = clamp(this.sgts.hepaDpKPa + (dt / 3600) * (0.04 + (st.damaged ? 0.6 : 0)), 0.3, 3.0);
    } else {
      this.sgts.rbDpPa = clamp(relax(this.sgts.rbDpPa, pcv.failed && outKgS > 1 ? 5 : -25, dt, 20), -200, 5);
    }

    // 8. 収支・保守・警報履歴・自動スナップショット
    var netMW = st.breakerClosed && !st.turbineTripped ? st.electricMW * this.effFactor : 0;
    this._money.step(dt, netMW, st.thermalMW, (og.hwcOn ? 45 : 0) + (rwRun > 0 ? 15 : 0));
    this._maint.valves(this.sim, this.t);
    this._maint.step(dt, this.t, function (eq) {
      self._healBroken(eq);
    }, function (eq) { self._applyBroken(eq); });
    var alms = this.collectAlarms(st);
    this._hist.recordAlarms(this.t, alms);
    this._hist.maybeSnapshot(this.t, function () { return self.serialize(); });

    return this.getState();
  };

  BwrBOP.prototype.collectAlarms = function (st) {
    var nis = this.nis, cm = this.coreMap, rw = this.rwcu, fc = this._fc.state;
    var og = this.og, pcv = this.pcv, sf = this.safe, sg = this.sgts;
    var busLoss = sf.loopLost && (!sf.edg[0].brk || !sf.edg[1].brk);
    var lvs = [
      st.pressureMPa > 7.65 ? 2 : (st.pressureMPa > 7.35 ? 1 : 0),
      st.waterLevelM < -1.1 ? 2 : (st.waterLevelM < -0.45 ? 1 : 0),
      st.waterLevelM > 0.80 ? 2 : (st.waterLevelM > 0.45 ? 1 : 0),
      nis.aprm.some(function (c) { return c.pct > nis.aprmFlowClampPct; }) ? 2 : (nis.aprm.some(function (c) { return c.pct > 105; }) ? 1 : 0),
      nis.rodBlock ? 1 : 0,
      cm.mcpr < 1.12 ? 2 : ((cm.mcpr < 1.28 || cm.inExclusionZone) ? 1 : 0),
      ((st.recircLoopTripped || []).some(Boolean) || (st.recircLoopsRunning < 2 && st.thermalFrac > 0.5)) ? 1 : 0,
      rw.rxCond > 1.0 ? 2 : (rw.rxCond > 0.3 ? 1 : 0),
      fc.cond.vac < 72 ? 2 : (fc.cond.vac < 88 && st.thermalFrac > 0.1 ? 1 : 0),
      (og.h2Pct > 3.5 || og.stackRad > 10) ? 2 : ((og.h2Pct > 2.0 || og.stackRad > 2.0) ? 1 : 0),
      pcv.spTempC > 49 ? 2 : (pcv.spTempC > 35 ? 1 : 0),
      (pcv.dwPressKPa > 125 || pcv.h2Pct > 2.0) ? 2 : ((pcv.dwPressKPa > 112 || (st.thermalFrac > 0.15 && pcv.o2Pct > 3.5)) ? 1 : 0),
      busLoss ? 2 : (sf.rcwTempC > 48 ? 1 : 0),
      (sg.hepaDpKPa > 2.0 || og.stackRad > 10) ? 1 : 0,
      st.turbineTripped ? 2 : 0,
      st.scramActive ? 2 : 0
    ];
    return ALARM_DEF.map(function (d, i) { return { id: d.id, ja: d.ja, en: d.en, lv: lvs[i] }; });
  };

  BwrBOP.prototype.act = function (name) {
    var m, sim = this.sim, nis = this.nis, rw = this.rwcu, og = this.og, pcv = this.pcv, rhr = this.rhr, sf = this.safe;
    var self = this;
    var pushMsg = function (t) { self._maint.pushMsg(t, self.t); };

    // インターロック除外盤
    var br = this._byp.act(name, pushMsg, this.t);
    if (br !== null) return br;

    // 核計装 (モードスイッチ / SRM / IRM レンジ / SDV / 1/M)
    if ((m = /^mode-(shutdown|refuel|startup|run)$/.exec(name))) {
      // 「停止」の位置はスクラム信号を出す (実機の原子炉保護系と同じ)
      if (m[1] === 'shutdown' && nis.mode !== 'shutdown' && !sim.scramActive) { sim.scram(); pushMsg('原子炉モードスイッチ 停止: スクラム'); }
      nis.mode = m[1];
      if (nis.mode === 'run') nis.irmAutoRange = true;
      pushMsg('原子炉モードスイッチ: ' + nis.mode.toUpperCase());
      return true;
    }
    if (name === 'srm-in') { nis.srmInserted = true; return true; }
    if (name === 'srm-out') { nis.srmInserted = false; return true; }
    if (name === 'irm-rng-up') { nis.irmAutoRange = false; nis.irmRange = clamp(nis.irmRange + 1, 1, 10); return true; }
    if (name === 'irm-rng-dn') { nis.irmAutoRange = false; nis.irmRange = clamp(nis.irmRange - 1, 1, 10); return true; }
    if (name === 'irm-auto-on') { nis.irmAutoRange = true; return true; }
    if (name === 'irm-auto-off') { nis.irmAutoRange = false; return true; }
    if ((m = /^ctime-(1|10|100)$/.exec(name))) { nis.countTime = +m[1]; return true; }
    if (name === 'sdv-open') { nis.sdvDrainOpen = true; return true; }
    if (name === 'sdv-close') { nis.sdvDrainOpen = false; return true; }
    if (name === 'su-on') { nis.suOn = true; return true; }
    if (name === 'su-off') { nis.suOn = false; return true; }
    if (name === 'su-ref') {
      nis.refCps = Math.max(nis.srm[0].cps, 1);
      nis.invMPoints = [{ x: Math.round((1 - sim.rodX) * 100), invM: 1.0 }];
      nis.predRodStep = null;
      pushMsg('1/M 基準計数設定: ' + nis.refCps.toFixed(1) + ' cps');
      return true;
    }
    if (name === 'su-rec') {
      if (!nis.refCps) return '先に 1/M 基準を設定してください';
      var cps = Math.max(nis.srm[0].cps, 0.5);
      var xPos = Math.round((1 - sim.rodX) * 100);
      var invM = clamp(nis.refCps / cps, 0, 1.5);
      nis.invMPoints.push({ x: xPos, invM: invM });
      if (nis.invMPoints.length > 16) nis.invMPoints.shift();
      if (nis.invMPoints.length >= 2) {
        var p1 = nis.invMPoints[nis.invMPoints.length - 2], p2 = nis.invMPoints[nis.invMPoints.length - 1];
        if (p1.invM > p2.invM + 0.01 && p2.x !== p1.x) {
          nis.predRodStep = clamp(Math.round(p2.x + p2.invM * (p2.x - p1.x) / (p1.invM - p2.invM)), 0, 100);
        }
      }
      return true;
    }

    // 再循環・RWCU・給水加熱器・RFP・レベル制御
    if ((m = /^recirc-(start|stop)-(1|2)$/.exec(name))) {
      var ri = +m[2] - 1;
      if (m[1] === 'start') sim.startRecircPump(ri); else sim.stopRecircPump(ri);
      return true;
    }
    if ((m = /^recirc-(slow|fast)-(1|2)$/.exec(name))) {
      var rj = +m[2] - 1, fast = m[1] === 'fast';
      if (fast && !this._bypFlag('rcfast') && sim.getState().feedFlowFrac < 0.20) {
        return '給水流量 >= 20% 必要 (再循環高速切替許諾)';
      }
      sim.setRecircPumpFast(rj, fast);
      return true;
    }
    if ((m = /^rwcu-(start|stop)-(1|2)$/.exec(name))) { rw.pumps[+m[2] - 1].run = m[1] === 'start'; return true; }
    if ((m = /^rwcu-dem-(0|1)-(use|bw)$/.exec(name))) {
      var di = +m[1];
      if (m[2] === 'use') { if (rw.demin[di].bw > 0) return 'RWCU 脱塩塔 逆洗中'; rw.demin[di].use = !rw.demin[di].use; }
      else { rw.demin[di].use = false; rw.demin[di].bw = 180; this._money.charge('chem', 80); pushMsg('RWCU 濾過脱塩塔逆洗開始'); }
      return true;
    }
    if (name === 'lph-on') { this.lphOn = true; return true; }
    if (name === 'lph-off') { this.lphOn = false; return true; }
    if (name === 'hph-on') { this.hphOn = true; if (sim.clearFaultByType) sim.clearFaultByType('feed.heaterLoss'); return true; }
    if (name === 'hph-off') { if (!this.hphOn) return true; this.hphOn = false; if (sim.injectFault) sim.injectFault({ type: 'feed.heaterLoss', value: 55 }); return true; }
    if (name === 'lvl-1e') { this.lvlMode.oneElem = true; return true; }
    if (name === 'lvl-3e') { this.lvlMode.oneElem = false; return true; }
    if ((m = /^rfp-(start|stop)-(1|2|3)$/.exec(name))) {
      var fi = +m[2] - 1;
      if (m[1] === 'start') {
        var noSt = sim.feedPumpOn && !sim.feedPumpOn[fi] && sim.feedPumpBlock(fi);
        sim.startFeedPump(fi);
        if (noSt) return '給水ポンプ FWP-' + 'ABC'[fi] + ' 起動不可: 駆動蒸気なし (' + noSt + ')';
      } else sim.stopFeedPump(fi);
      return true;
    }

    // 復水・純水・復水器 共通操作
    var fcr = this._fc.act(name, this.money, pushMsg, this.t);
    if (fcr !== null) return fcr;

    // タービン・MSR・オフガス・HWC・EHC
    if (name === 'msr-on') { this.msr.on = true; return true; }
    if (name === 'msr-off') { this.msr.on = false; return true; }
    if ((m = /^sjae-(start|stop)-(1|2)$/.exec(name))) { og.sjae[+m[2] - 1].run = m[1] === 'start'; return true; }
    if (name === 'og-rec-on') { og.recombOn = true; return true; }
    if (name === 'og-rec-off') { og.recombOn = false; return true; }
    if (name === 'hwc-on') { og.hwcOn = true; pushMsg('水素水化学 HWC 注入開始'); return true; }
    if (name === 'hwc-off') { og.hwcOn = false; return true; }
    if (name === 'ehc-p-up') { sim.setPressureSetpoint((sim.pressureSetMPa || 7.07) + 0.05); return true; }
    if (name === 'ehc-p-dn') { sim.setPressureSetpoint((sim.pressureSetMPa || 7.07) - 0.05); return true; }
    if (name === 'bpv-up') { sim.bpvStep(1, 0.01); return true; }
    if (name === 'bpv-dn') { sim.bpvStep(-1, 0.01); return true; }

    var tbr = this._tb.act(name, {
      canReset: !sim.scramActive, resetBlockMsg: '原子炉スクラム中',
      minSteamOk: sim.pressureMPa >= 2.0, steamMsg: '原子炉圧力 >= 2.0 MPa 必要',
      vac: this._fc.state.cond.vac,
      bypHold: this._bypFlag('hold'), bypSync: this._bypFlag('sync'),
      onReset: function () { sim.resetTurbine(); },
      onTrip: function () { sim.tripTurbine(); },
      onBrkClose: function () { sim.closeBreaker(); },
      onBrkOpen: function () { sim.openBreaker(); },
      onAsyncDamage: function () { self.injectMalfunction('gen', '非同期投入による発電機損傷'); sim.tripTurbine(); },
      pushMsg: pushMsg, simT: this.t
    });
    if (tbr !== null) return tbr;

    // 安全系・Mark-II PCV・RHR 5モード・RCW/RSW・EDG A/B/H・SGTS・LOOP
    if ((m = /^rhr-mode-(off|sdc|spc|spray|lpci)$/.exec(name))) {
      var rm = m[1];
      if (rm === 'sdc' && sim.pressureMPa > 0.95) return '停止時冷却 SDC は原子炉圧力 <= 0.95 MPa で投入可';
      rhr.mode = rm;
      pushMsg('RHR 運転モード: ' + rm.toUpperCase());
      return true;
    }
    if ((m = /^rhr-(start|stop)-(1|2)$/.exec(name))) { rhr.pumps[+m[2] - 1].run = m[1] === 'start'; return true; }
    if (name === 'hpcs-toggle') { sim.toggleHpcs(); return true; }
    if (name === 'lpcs-toggle') { sim.toggleLpcs(); return true; }
    if (name === 'rcic-start') { sim.rcicStart(); return true; }
    if (name === 'slc-toggle') { sim.toggleSlc(); return true; }
    if (name === 'ads-act') {
      sf.adsActuated = true;
      ['srv1', 'srv2', 'srv3', 'srv4'].forEach(function (v) { if (sim.valveCmd) sim.valveCmd(v, 1); });
      pushMsg('ADS 自動減圧系作動 (逃がし安全弁全開 → S/P 排気)');
      return true;
    }
    if (name === 'ads-reset') {
      sf.adsActuated = false;
      ['srv1', 'srv2', 'srv3', 'srv4'].forEach(function (v) { if (sim.valveCmd) sim.valveCmd(v, 0); });
      return true;
    }
    if (name === 'n2-makeup-on') { pcv.n2Makeup = true; return true; }
    if (name === 'n2-makeup-off') { pcv.n2Makeup = false; return true; }
    if (name === 'pcv-vent-open') { pcv.ventOpen = true; pushMsg('PCV ベント弁開'); return true; }
    if (name === 'pcv-vent-close') { pcv.ventOpen = false; return true; }
    if ((m = /^rcw-(start|stop)-(1|2)$/.exec(name))) { sf.rcw[+m[2] - 1].run = m[1] === 'start'; return true; }
    if ((m = /^rsw-(start|stop)-(1|2)$/.exec(name))) { sf.rsw[+m[2] - 1].run = m[1] === 'start'; return true; }
    if ((m = /^edg-(start|stop)-(1|2|3)$/.exec(name))) { sf.edg[+m[2] - 1].run = m[1] === 'start'; return true; }
    if (name === 'sgts-start') { this.sgts.run = true; return true; }
    if (name === 'sgts-stop') { this.sgts.run = false; return true; }
    if (name === 'sgts-replace') { if (this.sgts.repS > 0) return '取替中'; this.sgts.repS = 60; this._money.charge('chem', 90); return true; }
    if (name === 'loop-lost') {
      sf.loopLost = true;
      if (this._tb.state.brk) { this._tb.state.brk = false; sim.openBreaker(); }
      pushMsg('外部電源喪失 (LOOP)');
      return true;
    }
    if (name === 'loop-ok') { sf.loopLost = false; pushMsg('外部電源 復旧'); return true; }

    // 現場報告・作業依頼・偶発故障
    if ((m = /^work-req-(\d+)$/.exec(name))) return this._maint.workReq(+m[1], this.t, this.money);
    if ((m = /^rep-open-([a-z0-9_]+)$/.exec(name))) return this._maint.repOpen(m[1], this.t);
    if (name === 'mal-toggle') { this._maint.state.malfunctions = !this._maint.state.malfunctions; return true; }

    return false;
  };

  BwrBOP.prototype.serialize = function () {
    return JSON.stringify({
      ver: 1, plant: 'bwr', icId: this.icId,
      core: C.captureSimProps(this.sim, ['def', 'ic', 'sat', '_satCache']),
      bop: {
        nis: deepClone(this.nis), coreMap: deepClone(this.coreMap), rwcu: deepClone(this.rwcu),
        fc: this._fc.serialize(), lphOn: this.lphOn, hphOn: this.hphOn, lvlMode: deepClone(this.lvlMode),
        feedTempC: this.feedTempC, rfpFault: this._rfpFault, tb: this._tb.serialize(), msr: deepClone(this.msr), og: deepClone(this.og),
        pcv: deepClone(this.pcv), rhr: deepClone(this.rhr), safe: deepClone(this.safe), sgts: deepClone(this.sgts),
        byp: deepClone(this.byp), maint: this._maint.serialize(), money: this._money.serialize(),
        alarmHist: this._hist.serialize()
      }
    });
  };

  BwrBOP.prototype.restore = function (jsonStr) {
    var obj = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    if (!obj || !obj.core || !obj.bop) return false;
    C.restoreSimProps(this.sim, obj.core, ['def', 'ic', 'sat', '_satCache']);
    var ic = global.PowerPlantSimBWR && global.PowerPlantSimBWR.INITIAL_CONDITIONS[obj.icId];
    if (ic) { this.sim.ic = ic; this.icId = obj.icId; }   // 起動用の中性子源などは初期条件で決まるので、保存した時の物に合わせる
    this.sim._satCache = null; this.sim.sat = this.sim._satAt(this.sim.pressureMPa);   // 飽和の値は圧力から作り直す (残すと読込の前の圧力の値のままになり、出力が下がる)
    var b = obj.bop;
    this.nis = deepClone(b.nis); this.coreMap = deepClone(b.coreMap); this.rwcu = deepClone(b.rwcu);
    this._fc.restore(b.fc); this.lphOn = b.lphOn; this.hphOn = b.hphOn; this.lvlMode = deepClone(b.lvlMode);
    this.feedTempC = b.feedTempC; this._rfpFault = b.rfpFault || null; this._tb.restore(b.tb); this.msr = deepClone(b.msr); this.og = deepClone(b.og);
    this.pcv = deepClone(b.pcv); this.rhr = deepClone(b.rhr); this.safe = deepClone(b.safe); this.sgts = deepClone(b.sgts);
    Object.assign(this.byp, deepClone(b.byp));
    this._maint.restore(b.maint);
    this._money.restore(b.money);
    this._hist.restore(b.alarmHist, this.sim.t);
    this.broken = this._maint.state.broken;
    this.reports = this._maint.state.reports;
    this.t = this.sim.t;
    return true;
  };

  BwrBOP.prototype.getState = function () {
    var st = this.sim.getState();
    if (st.breakerClosed && !st.turbineTripped) {
      st.electricMW = clamp(st.electricMW * this.effFactor, 0, 1180);
    }
    var alms = this.collectAlarms(st);
    var NI = global.PPNukeInst;
    var kin = NI ? NI.solveInhour((st.reactivity ? st.reactivity.totalPcm : 0) * 1e-5) : null;
    var fc = this._fc.state;
    return {
      fr: global.PPDrive ? global.PPDrive.fr(this) : {},   // 機器ごとの回転・開きの割合(画面の圧力・流量)
      t: this.t, icId: this.icId, core: st,
      nis: this.nis, kin: kin, coreMap: this.coreMap, rwcu: this.rwcu,
      dw: fc.dw, cst: fc.cst, mu: fc.mu, hw: fc.hw, cp: fc.cp, cpFlowTph: fc.cpFlowTph,
      pol: fc.pol, secCond: fc.secCond, lphOn: this.lphOn, hphOn: this.hphOn,
      lvlMode: this.lvlMode, feedTempC: this.feedTempC,
      tb: this._tb.state, gridHz: GRID_HZ, cond: fc.cond, msr: this.msr, og: this.og,
      pcv: this.pcv, rhr: this.rhr, safe: this.safe, sgts: this.sgts,
      byp: this.byp, broken: this._maint.state.broken, reports: this._maint.state.reports,
      money: this._money.state, alarms: alms, alarmHist: this._hist.alarmHist,
      malfunctions: this._maint.state.malfunctions,
      snapshots: this._hist.getSnapSummaries(),
      msgs: this._maint.state.msgs.slice(-8)
    };
  };

  var api = {
    PLANT_ID: 'bwr',
    BwrBOP: BwrBOP,
    EQUIP: EQUIP,
    REPAIR_LIST: REPAIR_LIST,
    REPAIR_T: REPAIR_T,
    BYP_DEF: BYP_DEF,
    ALARM_DEF: ALARM_DEF,
    F_STEAM_TPH: F_STEAM_TPH,
    RATED_RPM: RATED_RPM,
    GRID_HZ: GRID_HZ,
    IRM_FULL_PCT: IRM_FULL_PCT
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.BwrBOP = api;
})(typeof window !== 'undefined' ? window : globalThis);
