/*
 * power-sim / 8号機 汽力火力 N600-16.7/538/538 (600MW級 ドラム型石炭火力)
 * 拡張 BOP・微粉炭ミル5基/通風/GAH・過熱/再熱減温/スートブロワ/水質・給復水/脱気器・
 * タービン/高低圧バイパス・排煙処理 AQCS (脱硝SCR/電気集塵ESP/湿式脱硫FGD/CEMS) エンジン (js/steam-bop.js)
 * 既存の js/plants/engine-steam.js (PowerPlantSimSteam) を変更せず外側から連動させる本番バックエンド。
 *
 * 実機根拠:
 *  - 電気事業連合会・火力原子力発電技術協会「火力発電所運転保守標準(600MW級亜臨界ドラムボイラ)」
 *  - バランスドラフト(-50Pa)・5ミル構成(PAF/FDF/IDF)・ユングストローム空気予熱器(GAH)
 *  - 乾式アンモニア接触還元脱硝(SCR: NOx<=45ppm, NH3スリップによるGAH酸性硫安閉塞)
 *  - 乾式電気集塵機(ESP 4区画: ばいじん<=10mg/m3)・湿式石灰石-石膏脱硫(FGD: SOx<=25ppm, pH 5.2-5.6)
 *
 * 依存: js/bop-common.js (PPBopCommon)
 * ブラウザ (window.SteamBOP) と Node (module.exports) 両対応。
 */
(function (global) {
  'use strict';

  var C = global.PPBopCommon || (typeof require === 'function' ? require('./bop-common.js') : null);
  if (!C) throw new Error('steam-bop.js requires bop-common.js (PPBopCommon)');
  var clamp = C.clamp, relax = C.relax, deepClone = C.deepClone;

  var F_STEAM_TPH = 1908; // 定格主蒸気流量 [t/h] (530 kg/s)
  var RATED_RPM = 3000;   // 2極同期機 50 Hz
  var GRID_HZ = 50.0;

  var EQUIP = {
    mill: '微粉炭機 ミル',
    gah:  '空気予熱器 GAH',
    idf:  '誘引通風機 IDF',
    fdf:  '押込通風機 FDF',
    bfp:  'ボイラ給水ポンプ',
    cp:   '復水ポンプ CEP',
    scr:  '脱硝装置 SCR',
    esp:  '電気集塵機 ESP',
    fgd:  '脱硫循環ポンプ',
    soot: 'スートブロワ',
    vp:   '復水器 真空ポンプ',
    gen:  '発電機'
  };
  var REPAIR_LIST = ['mill', 'gah', 'idf', 'fdf', 'bfp', 'cp', 'scr', 'esp', 'fgd', 'soot', 'vp', 'gen'];
  var REPAIR_T = {
    mill: 2400, gah: 3000, idf: 3000, fdf: 2400, bfp: 3000, cp: 1800,
    scr: 2400, esp: 2400, fgd: 2400, soot: 1800, vp: 1800, gen: 6000
  };
  var FAULT_POOL = [
    { eq: 'mill', msg: '微粉炭機 ローラ摩耗・過電流トリップ' },
    { eq: 'gah',  msg: '空気予熱器 GAH 閉塞・差圧上昇' },
    { eq: 'idf',  msg: '誘引通風機 IDF 軸受温度高' },
    { eq: 'fdf',  msg: '押込通風機 FDF ダンパ固着' },
    { eq: 'bfp',  msg: '給水ポンプ 軸封漏えい (給水能力低下)' },
    { eq: 'cp',   msg: '復水ポンプ 吐出圧低下' },
    { eq: 'scr',  msg: '脱硝 NH3 注入制御弁 不調' },
    { eq: 'esp',  msg: '電気集塵機 高圧変圧器 1区画トリップ' },
    { eq: 'fgd',  msg: '脱硫吸収塔 循環ポンプ 1台トリップ' },
    { eq: 'vp',   msg: '真空ポンプ 封水異常' }
  ];

  var BYP_DEF = [
    { k: 'mft',     ja: '主燃料遮断 MFT',     sub: '火炎・水位・通風異常', en: 'AUTO MFT',        subEn: 'FLAME·LVL·DRAFT' },
    { k: 'purge',   ja: '炉内パージ 許諾',    sub: '点火前 300秒換気',     en: 'FURNACE PURGE',   subEn: 'PRE-IGN 300S' },
    { k: 'flame',   ja: '火炎消失 保護',      sub: '全バーナ火炎検出器',   en: 'FLAME LOSS',      subEn: 'BURNER SCANNER' },
    { k: 'draft',   ja: '炉内圧 異常保護',    sub: '正圧パフ/負圧インプロ', en: 'FURNACE DRAFT',   subEn: 'HI/LO DRAFT' },
    { k: 'bfp',     ja: '給水ポンプ 保護',    sub: '脱気器水位・圧力 低',  en: 'BFP PROT',        subEn: 'DA LVL/P LO' },
    { k: 'cp',      ja: '復水ポンプ 保護',    sub: 'ホットウェル水位 低',  en: 'CEP PROT',        subEn: 'HW LVL LO' },
    { k: 'vactrip', ja: '真空低 トリップ',    sub: '復水器真空 低',        en: 'LOW VAC TRIP',    subEn: 'COND VAC LO' },
    { k: 'hold',    ja: 'TG 復帰・保持 阻止', sub: '油圧・真空・暖機未完', en: 'TG RESET/HOLD',   subEn: 'OIL·VAC·SOAK' },
    { k: 'sync',    ja: '同期投入 阻止',      sub: '回転数・位相差 過大',  en: 'SYNC CHECK BLK',  subEn: 'SPD·PHASE' },
    { k: 'lube',    ja: '潤滑油 保護',        sub: '軸受油圧 喪失',        en: 'LUBE OIL PROT',   subEn: 'BRG OIL LOSS' },
    { k: 'millt',   ja: 'ミル出口高温 保護',  sub: '炭じん発火防止 (>85℃)', en: 'MILL HI TEMP',    subEn: 'OUTLET > 85C' },
    { k: 'aqcs',    ja: '排ガス規制 保護',    sub: 'NOx/SOx/煤塵 超過',    en: 'AQCS LIMIT',      subEn: 'NOX·SOX·DUST' }
  ];

  var ALARM_DEF = [
    { id: 'DRUM_L_HI', ja: 'ドラム水位 高',     en: 'DRUM LVL HI' },
    { id: 'DRUM_L_LO', ja: 'ドラム水位 低',     en: 'DRUM LVL LO' },
    { id: 'DRUM_P_HI', ja: 'ドラム圧力 高',     en: 'DRUM PRESS HI' },
    { id: 'MS_T_HI',   ja: '主蒸気/再熱 温度高', en: 'SH/RH TEMP HI' },
    { id: 'DRAFT_ABN', ja: '炉内圧 異常',       en: 'FURNACE DRAFT' },
    { id: 'MILL_ABN',  ja: 'ミル/バンカ 異常',  en: 'MILL / BUNKER' },
    { id: 'GAH_DP',    ja: 'GAH 差圧・汚れ高',  en: 'GAH DP / FOUL' },
    { id: 'CHEM_ABN',  ja: 'ボイラ水質 異常',   en: 'BOILER CHEM' },
    { id: 'DA_FW_LO',  ja: '脱気器/給水 異常',  en: 'DA / BFP ABN' },
    { id: 'VAC_LO',    ja: '復水器真空 低',     en: 'COND VAC LO' },
    { id: 'NOX_HI',    ja: '出口 NOx 高',       en: 'STACK NOX HI' },
    { id: 'SOX_HI',    ja: '出口 SOx 高',       en: 'STACK SOX HI' },
    { id: 'DUST_HI',   ja: 'ばいじん/灰ホッパ高', en: 'DUST / ASH HI' },
    { id: 'ROTOR_STR', ja: 'ロータ熱応力 高',   en: 'ROTOR STRESS' },
    { id: 'TG_TRIP',   ja: 'タービントリップ',  en: 'TURBINE TRIP' },
    { id: 'MFT_TRIP',  ja: 'MFT 主燃料遮断',    en: 'BOILER MFT' }
  ];

  function SteamBOP(sim, icId, opts) {
    opts = opts || {};
    this.sim = sim;
    this.icId = icId || (sim.ic && sim.ic.id) || 'rated';
    var cold = this.icId === 'cold';
    var load80 = this.icId === 'load80';
    var rated = !cold && !load80;

    this.t = 0;
    var st0 = sim.getState();

    this._maint = C.createMaint({
      equip: EQUIP, repairT: REPAIR_T, faultPool: FAULT_POOL,
      malfunctions: opts.malfunctions === true, seed: 4042026
    });
    // 火力は燃料費比重が高い (石炭 61 kg/s ≒ 220 t/h × ~14千円/t ≒ 3,080千円/h ≒ 2.0 千円/MWht)
    this._money = C.createMoney({ initialBal: 50000, saleKYenPerMWh: 13.5, fuelKYenPerMWhTh: 2.0 });
    this._hist = C.createHistory({ maxHist: 80, snapIntervalS: 300, maxSnaps: 12 });
    this._byp = C.createBypass(BYP_DEF, cold);

    // 1. 運炭・微粉炭ミル5基・通風(PAF/FDF/IDF)・空気予熱器(GAH)・BMS
    var nMills0 = st0.millsRunning || 0;
    this.coal = {
      conveyorOn: !cold,
      mills: ['A', 'B', 'C', 'D', 'E'].map(function (id, idx) {
        var on = idx < nMills0;
        return {
          id: 'Mill-' + id, run: on, bunkerPct: 78 - idx * 3,
          feederPct: on ? (rated ? 88 : 74) : 0,
          outTempC: on ? 68 : 28,
          flamePct: on ? 92 : 0
        };
      }),
      paf: [{ run: !cold }, { run: !cold }],
      oilGunOn: false,
      furnaceDraftPa: cold ? 0 : -50,
      coPpm: cold ? 0 : 28,
      gah: {
        run: [!cold, !cold],
        dpKPa: cold ? 0.2 : 1.15,
        foulingPct: 6.0,
        airOutTempC: cold ? 28 : 308
      }
    };

    // 2. ボイラ減温・スートブロワ・ボイラ水質/連続ブロー(CBD)
    this.boiler = {
      sprayAuto: true,
      shSprayTph: cold ? 0 : 42,
      rhSprayTph: cold ? 0 : 12,
      sootWallTimer: 0,
      sootConvTimer: 0,
      po4PumpOn: !cold,
      avtPumpOn: !cold,
      po4MgL: 4.0,
      ph: 9.4,
      cbdOpen: !cold,
      cbdPct: cold ? 0 : 30
    };

    // 3. 給水・復水・脱気器・M-BFP C
    this._fc = C.createFeedCond({
      cold: cold, hot: false, flowRatedTph: F_STEAM_TPH,
      cpCount: 3, cpRated: 2, cwCount: 3, cwRated: 2, hasDeaerator: true, daRatedP: 0.78
    });
    this.mbfpRun = false; // 起動用電動給水ポンプ M-BFP C

    // 4. タービン・高低圧バイパス・発電機
    this._tb = C.createTurbineAux({
      cold: cold, hot: false, ratedRpm: RATED_RPM, gridHz: GRID_HZ,
      holds: [600, 1500, 2400, 3000], holdTmin: { 600: 0, 1500: 160, 2400: 210, 3000: 260 },
      rates: [0, 100, 300, 600], metalRatedC: 510, bearingRatedC: 68, genRatedKv: 20.0
    });
    this.bypass = { auto: true, hpbPct: 0, lpbPct: 0 };
    this.statorCoolOn = !cold;

    // 5. 排煙環境対策 AQCS (SCR 脱硝 / ESP 電気集塵 / FGD 湿式脱硫 / CEMS)
    this.aqcs = {
      scr: {
        nh3Auto: true,
        nh3ValvePct: cold ? 0 : (rated ? 68 : 56),
        catTempC: cold ? 30 : 362,
        noxInPpm: cold ? 0 : 235,
        noxOutPpm: cold ? 0 : 22,       // 規制値 <= 45 ppm
        nh3SlipPpm: cold ? 0 : 1.6      // > 5 ppm で GAH 酸性硫安閉塞
      },
      esp: {
        fields: [!cold, !cold, !cold, !cold], // 4区画荷電
        kv: [!cold ? 58 : 0, !cold ? 56 : 0, !cold ? 55 : 0, !cold ? 54 : 0],
        dustOutMgM3: cold ? 0 : 4.2,    // 規制値 <= 10 mg/m3
        hopperPct: 24,
        ashEvacOn: false
      },
      fgd: {
        circPumps: [{ run: !cold }, { run: !cold }, { run: false }],
        limeAuto: true,
        limeFeedPct: cold ? 0 : (rated ? 65 : 52),
        oxBlowerOn: !cold,
        slurryPh: 5.4,                  // 最適 5.2 - 5.6
        soxInPpm: cold ? 0 : 620,
        soxOutPpm: cold ? 0 : 14,       // 規制値 <= 25 ppm
        gypsumTph: cold ? 0 : 11.5
      },
      envPenaltyActive: false
    };

    this.effFactor = 1.0;
    this.broken = this._maint.state.broken;
    this.reports = this._maint.state.reports;
    this.money = this._money.state;
    this.byp = this._byp.map;
    this.alarmHist = this._hist.alarmHist;
    this.snapshots = this._hist.snapshots;
  }

  SteamBOP.prototype._bypFlag = function (k) { return this._byp.isBypassed(k); };

  SteamBOP.prototype.injectMalfunction = function (eq, msg) {
    var self = this;
    this._maint.reportFault(eq, msg || '機器故障', this.t, function (e) {
      if (e === 'mill') {
        var onM = self.coal.mills.find(function (m) { return m.run; });
        if (onM) onM.run = false;
      }
      if (e === 'esp') self.aqcs.esp.fields[3] = false;
      if (e === 'fgd') self.aqcs.fgd.circPumps[1].run = false;
      if (e === 'bfp' && self.sim.injectFault) self.sim.injectFault('feed.capacity', { scale: 0.72 });
    });
    return true;
  };

  SteamBOP.prototype.step = function (dtReal, timeScale) {
    var dt = Math.max(0, dtReal * (timeScale || 1));
    if (dt <= 0) return this.getState();

    var hr = dt / 3600;
    var sim = this.sim;
    var broken = this._maint.state.broken;
    var coal = this.coal;
    var blr = this.boiler;
    var aq = this.aqcs;
    var fc = this._fc.state;
    var tb = this._tb.state;
    var self = this;

    // 1. ミル台数・バンカ残量・給炭連動 (コアエンジンへ同期)
    // MFT/消火時は全ミル停止、再点火時は2ミル自動同期 (実機MFT保護と画面表示の整合)
    if (!sim.burning) {
      coal.mills.forEach(function (ml) { ml.run = false; ml.feederPct = 0; ml.flamePct = 0; });
      this._wasBurning = false;
    } else if (!this._wasBurning) {
      this._wasBurning = true;
      var curOn = coal.mills.filter(function (ml) { return ml.run; }).length;
      if (curOn === 0) {
        var tgtN = Math.max(2, sim.millsRunning || 2);
        for (var k = 0; k < Math.min(tgtN, coal.mills.length); k++) coal.mills[k].run = true;
      }
    }
    var pafOn = coal.paf.filter(function (p) { return p.run; }).length;
    var activeMills = 0;
    coal.mills.forEach(function (ml) {
      if (coal.conveyorOn) ml.bunkerPct = clamp(ml.bunkerPct + 14 * hr, 0, 100);
      if (ml.run && ml.bunkerPct <= 0.5) { ml.run = false; self._maint.pushMsg(ml.id + ' 石炭バンカ空トリップ', self.t); }
      if (ml.run && pafOn === 0 && !self._bypFlag('mft')) { ml.run = false; }
      if (ml.run) activeMills++;
    });
    if (broken.mill && activeMills > 0) activeMills = Math.max(0, activeMills - 1);
    if (sim.burning && sim.millsRunning !== activeMills) {
      sim.setMillsRunning(activeMills);
    }

    // 減温スプレイ自動制御 (主蒸気 538℃ 目標)
    if (blr.sprayAuto && sim.burning) {
      var shErr = (sim.mainSteamTempC || 538) - 538;
      var rhErr = (sim.rhSteamTempC || 538) - 538;
      blr.shSprayTph = clamp(relax(blr.shSprayTph, clamp(42 + shErr * 4.5, 0, 140), dt, 10), 0, 140);
      blr.rhSprayTph = clamp(relax(blr.rhSprayTph, clamp(12 + rhErr * 2.5, 0, 60), dt, 12), 0, 60);
    }
    sim.setSprayFlow(blr.shSprayTph / 3.6);

    // スートブロワ運転による炉壁/過熱器汚れ除去 (engine-steam.js の sim.fouling を直接低減!)
    var sootSteamTph = 0;
    if (blr.sootWallTimer > 0) {
      blr.sootWallTimer = Math.max(0, blr.sootWallTimer - dt);
      sootSteamTph += 18;
      sim.fouling = Math.max(0, (sim.fouling || 0) - 0.0022 * dt);
    }
    if (blr.sootConvTimer > 0) {
      blr.sootConvTimer = Math.max(0, blr.sootConvTimer - dt);
      sootSteamTph += 16;
      sim.fouling = Math.max(0, (sim.fouling || 0) - 0.0018 * dt);
    }

    // 2. コアエンジン step
    var st = sim.step(dtReal, timeScale);
    this.t = st.t;

    // 3. 燃焼・ミル出口温・バランスドラフト(-50Pa)・GAH・CO
    var loadF = clamp(st.fuelFlowKgS / 61, 0, 1.2);
    coal.mills.forEach(function (ml) {
      if (ml.run) {
        var burnTph = (st.fuelFlowKgS * 3.6) / Math.max(activeMills, 1);
        ml.bunkerPct = clamp(ml.bunkerPct - burnTph * hr / 12, 0, 100);
        ml.feederPct = clamp(burnTph / 50 * 100, 0, 100);
        var mTempTgt = 66 + (pafOn < 2 ? 12 : 0) + (coal.gah.airOutTempC - 300) * 0.15 + (broken.mill ? 18 : 0);
        ml.outTempC = clamp(relax(ml.outTempC, mTempTgt, dt, 25), 25, 110);
        ml.flamePct = st.burning ? clamp(85 + loadF * 12, 30, 100) : 0;
        if (ml.outTempC > 85 && !self._bypFlag('millt')) {
          ml.run = false;
          self._maint.pushMsg(ml.id + ' 出口高温 (>85℃): 炭じん発火防止トリップ', self.t);
        }
      } else {
        ml.feederPct = 0; ml.flamePct = 0;
        ml.outTempC = clamp(relax(ml.outTempC, 28, dt, 40), 20, 110);
      }
    });

    // バランスドラフト炉内圧 (FDF vs IDF)
    var fdfN = (st.fans.fdfA ? 1 : 0) + (st.fans.fdfB ? 1 : 0) - (broken.fdf ? 1 : 0);
    var idfN = (st.fans.idfA ? 1 : 0) + (st.fans.idfB ? 1 : 0) - (broken.idf ? 1 : 0);
    fdfN = Math.max(0, fdfN); idfN = Math.max(0, idfN);
    var draftTgt = 0;
    if (fdfN === 0 && idfN === 0) draftTgt = 0;
    else if (idfN === 0 && fdfN > 0) draftTgt = 280 * fdfN;
    else if (fdfN === 0 && idfN > 0) draftTgt = -340 * idfN;
    else draftTgt = -50 + (fdfN - idfN) * 140 + (coal.gah.foulingPct > 35 ? 35 : 0);
    coal.furnaceDraftPa = clamp(relax(coal.furnaceDraftPa, draftTgt, dt, 6), -500, 500);
    if (st.burning && !this._bypFlag('mft') && !this._bypFlag('draft') && (coal.furnaceDraftPa > 220 || coal.furnaceDraftPa < -280)) {
      sim.mft();
      this._maint.pushMsg('炉内圧異常 (' + Math.round(coal.furnaceDraftPa) + ' Pa): MFT 主燃料遮断', this.t);
    }

    // GAH 空気予熱器 (NH3 スリップ過多で酸性硫安閉塞が進行!)
    var gahOn = coal.gah.run.filter(Boolean).length;
    var slipFoulRate = Math.max(0, aq.scr.nh3SlipPpm - 3.0) * 1.4;
    var gahFoulRate = (st.burning ? (0.4 + slipFoulRate + (broken.gah ? 4.5 : 0)) : 0) * hr;
    coal.gah.foulingPct = clamp(coal.gah.foulingPct + gahFoulRate, 2, 80);
    coal.gah.dpKPa = clamp(0.2 + loadF * (0.95 + coal.gah.foulingPct * 0.04) * (gahOn === 1 ? 1.55 : 1.0), 0.1, 6.0);
    coal.gah.airOutTempC = clamp(relax(coal.gah.airOutTempC, st.burning && gahOn > 0 ? (290 + loadF * 28 - coal.gah.foulingPct * 0.7) : 28, dt, 45), 25, 360);
    coal.coPpm = st.burning ? clamp(relax(coal.coPpm, st.excessO2Pct < 2.0 ? (28 + (2.0 - st.excessO2Pct) * 260) : 25, dt, 10), 0, 1200) : 0;

    // ボイラ水質 (リン酸塩 PO4・ヒドラジン AVT・pH・連続ブロー CBD)
    var po4Tgt = blr.po4PumpOn ? (4.2 - (blr.cbdOpen ? blr.cbdPct * 0.015 : -2.0)) : 0.4;
    blr.po4MgL = clamp(relax(blr.po4MgL, po4Tgt, dt, 90), 0, 15);
    var phTgt = 8.4 + clamp(blr.po4MgL * 0.22, 0, 1.1) + (blr.avtPumpOn ? 0.2 : -0.4);
    blr.ph = clamp(relax(blr.ph, phTgt, dt, 60), 7.5, 10.8);
    if (st.burning && (blr.ph < 8.8 || blr.ph > 10.0 || fc.secCond > 0.4)) {
      sim.fouling = clamp((sim.fouling || 0) + 0.00018 * dt, 0, 0.25);
    }

    // 4. 復水・給水・脱気器・復水器真空 (コアエンジン cwFlowFrac へ反映)
    var steamTph = st.steamFlowKgS * 3.6;
    var feedTph = st.feedFlowKgS * 3.6;
    var bypTph = (st.bypassKgS || 0) * 3.6 + (this.bypass.hpbPct + this.bypass.lpbPct) * 3.5;
    var fcOut = this._fc.step(dt, {
      steamFlowTph: steamTph,
      feedFlowTph: feedTph + sootSteamTph,
      bypassFlowTph: bypTph,
      auxSt: tb.auxSt || st.drumPressureMPa > 1.0,
      gland: !!tb.gland,
      cpBroken: !!broken.cp,
      vpBroken: !!broken.vp,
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
    sim.setCoolingWater(fcOut.cwFrac, st.cwTempC || 20);
    sim.condAirExtKPa = fcOut.airKPa;
    sim.stOilOk = !!tb.ehc;
    if (!tb.ehc && (st.synchronized || st.rolling) && !st.turbineTripped) {   // 止め弁・加減弁は制御油の圧力で開いている
      sim.tripTurbine();
      this._maint.pushMsg('EHC 制御油圧 なし: タービントリップ', this.t);
    }
    // 脱気器水位/圧力低による BFP 保護
    if (fc.da && (fc.da.level < 0.35 || fc.da.press < 0.14) && !this._bypFlag('bfp') && st.feedPumpsRunning > 0) {
      sim.stopBfp(0); sim.stopBfp(1); this.mbfpRun = false;
      this._maint.pushMsg('脱気器水位/圧力低: 給水ポンプ保護トリップ', this.t);
    }

    // 5. タービン・高低圧バイパス・発電機
    if (this.bypass.auto) {
      var bpTgt = (st.burning && !st.synchronized) ? clamp((st.drumPressureMPa - 4.0) * 12, 0, 80) : (st.turbineTripped && st.burning ? 65 : 0);
      this.bypass.hpbPct = clamp(relax(this.bypass.hpbPct, bpTgt, dt, 6), 0, 100);
      this.bypass.lpbPct = clamp(relax(this.bypass.lpbPct, bpTgt * 0.9, dt, 6), 0, 100);
    }
    // 主操作盤の「昇速」から始めた時は、保持を定格にして追従させる (タービン画面の TG 復帰から始めた時は 53-01 の保持の設定のまま)
    if (sim.rolling && !st.synchronized && !st.turbineTripped && !tb.rolling) { tb.rolling = true; tb.hold = RATED_RPM; }
    else if (!sim.rolling && !st.synchronized) { tb.rolling = false; tb.brk = false; }
    this._tb.step(dt, {
      tripped: st.turbineTripped,
      steamTempC: st.mainSteamTempC,
      steamPressMPa: st.mainSteamPressureMPa,
      loadFrac: st.grossMW / 600,
      vac: fc.cond.vac,
      bypLube: this._bypFlag('lube'),
      onTrip: function (msg) { sim.tripTurbine(); self._maint.pushMsg(msg, self.t); },
      onFault: function (eq, msg) { self._maint.reportFault(eq, msg, self.t); }
    });
    if (st.synchronized) { tb.brk = true; tb.rolling = true; tb.rpm = RATED_RPM; tb.hold = RATED_RPM; }
    else {
      // 回転数は 1 本の軸として 1 つだけ: 計算の本体 (engine-steam) の回転数に合わせる。ターニングの低速域だけこちらで計算する
      sim.rollHoldRpm = tb.hold; sim.rollRateRpmMin = this._tb.rates[tb.rate] || this._tb.rates[2];
      tb.brk = false;
      if (sim.rolling || sim.speedRpm > 5) { tb.rpm = sim.speedRpm; tb.rpmRef = sim.soakActive ? Math.min(1500, tb.hold) : (sim.rolling ? tb.hold : 0); }
    }

    // 6. 排煙環境対策 AQCS (SCR / ESP / FGD / CEMS)
    // 6a. SCR 脱硝 (触媒活性温度域 310..420℃)
    aq.scr.catTempC = clamp(relax(aq.scr.catTempC, st.burning ? (320 + loadF * 50) : 30, dt, 35), 25, 450);
    aq.scr.noxInPpm = st.burning ? clamp(140 + loadF * 95 + Math.max(0, st.excessO2Pct - 3.0) * 24, 0, 420) : 0;
    if (aq.scr.nh3Auto) {
      aq.scr.nh3ValvePct = st.burning && aq.scr.catTempC > 290 ? clamp(aq.scr.noxInPpm / 3.45, 0, 100) : 0;
    }
    var scrEffBase = (aq.scr.catTempC >= 300 && aq.scr.catTempC <= 425 && !broken.scr) ? 0.92 : (aq.scr.catTempC >= 250 ? 0.45 : 0.05);
    var nh3Ratio = aq.scr.noxInPpm > 1 ? (aq.scr.nh3ValvePct * 3.45 / aq.scr.noxInPpm) : 0;
    var deNoxFrac = clamp(Math.min(nh3Ratio, 1.05) * scrEffBase, 0, 0.96);
    aq.scr.noxOutPpm = clamp(relax(aq.scr.noxOutPpm, aq.scr.noxInPpm * (1 - deNoxFrac), dt, 10), 0, 450);
    var slipTgt = st.burning ? clamp(Math.max(0, nh3Ratio - 0.92) * 18 + (aq.scr.catTempC < 290 && aq.scr.nh3ValvePct > 10 ? 12 : 0), 0, 30) : 0;
    aq.scr.nh3SlipPpm = clamp(relax(aq.scr.nh3SlipPpm, slipTgt, dt, 15), 0, 30);

    // 6b. ESP 電気集塵機 (4区画)
    var espOn = 0;
    for (var fi = 0; fi < 4; fi++) {
      var on = aq.esp.fields[fi] && !(broken.esp && fi === 3);
      if (on) espOn++;
      aq.esp.kv[fi] = on ? (58 - fi * 1.5 - (aq.esp.hopperPct > 85 ? 12 : 0)) : 0;
    }
    var dustIn = st.burning ? (12000 * loadF) : 0; // 石炭ボイラ入口ばいじん ~12,000 mg/m3
    var espEff = espOn === 4 ? 0.99965 : (espOn === 3 ? 0.9991 : (espOn === 2 ? 0.996 : (espOn === 1 ? 0.96 : 0.2)));
    if (aq.esp.hopperPct > 90) espEff *= 0.95;
    aq.esp.dustOutMgM3 = clamp(relax(aq.esp.dustOutMgM3, dustIn * (1 - espEff), dt, 10), 0, 2000);
    var ashIn = st.burning ? (loadF * 6.5 * hr) : 0;
    var ashOut = aq.esp.ashEvacOn ? (18.0 * hr) : 0;
    aq.esp.hopperPct = clamp(aq.esp.hopperPct + ashIn - ashOut, 5, 100);

    // 6c. 湿式石灰石-石膏 FGD 脱硫
    var fgdPumps = aq.fgd.circPumps.filter(function (p) { return p.run; }).length;
    if (broken.fgd && fgdPumps > 0) fgdPumps = Math.max(0, fgdPumps - 1);
    aq.fgd.soxInPpm = st.burning ? clamp(180 + loadF * 440, 0, 900) : 0;
    if (aq.fgd.limeAuto) {
      aq.fgd.limeFeedPct = st.burning ? clamp(70 + (5.45 - aq.fgd.slurryPh) * 55, 0, 100) : 0;
    }
    var phTgtFgd = st.burning ? clamp(4.2 + (aq.fgd.limeFeedPct / 100) * 2.15 - loadF * 0.25, 3.8, 6.8) : 5.45;
    aq.fgd.slurryPh = clamp(relax(aq.fgd.slurryPh, phTgtFgd, dt, 35), 3.5, 7.2);
    var pHFactor = clamp(1 - Math.abs(aq.fgd.slurryPh - 5.45) * 0.20, 0.35, 1.0);
    var fgdEff = fgdPumps >= 2 ? (0.982 * pHFactor) : (fgdPumps === 1 ? (0.88 * pHFactor) : 0.05);
    if (!aq.fgd.oxBlowerOn) fgdEff *= 0.85;
    aq.fgd.soxOutPpm = clamp(relax(aq.fgd.soxOutPpm, aq.fgd.soxInPpm * (1 - fgdEff), dt, 15), 0, 900);
    aq.fgd.gypsumTph = st.burning ? (aq.fgd.soxInPpm * fgdEff * loadF * 0.019) : 0;

    aq.envPenaltyActive = st.burning && (aq.scr.noxOutPpm > 45 || aq.fgd.soxOutPpm > 25 || aq.esp.dustOutMgM3 > 10);

    // 7. 収支・保守・警報履歴・スナップショット
    var chemRate = (aq.scr.nh3ValvePct * 0.8) + (aq.fgd.limeFeedPct * 0.9) + (aq.envPenaltyActive ? 450 : 0);
    this._money.step(dt, st.synchronized ? st.netMW : 0, st.heatInputMW, chemRate);
    this._maint.step(dt, this.t, function (eq) {
      if (eq === 'bfp' && sim.clearFaultByType) sim.clearFaultByType('feed.capacity');
      if (eq === 'gah') coal.gah.foulingPct = Math.min(coal.gah.foulingPct, 8);
    });
    var alms = this.collectAlarms(st);
    this._hist.recordAlarms(this.t, alms);
    this._hist.maybeSnapshot(this.t, function () { return self.serialize(); });

    return this.getState();
  };

  SteamBOP.prototype.collectAlarms = function (st) {
    var coal = this.coal, blr = this.boiler, aq = this.aqcs, fc = this._fc.state;
    var millWarn = coal.mills.some(function (m) { return m.bunkerPct < 15 || m.outTempC > 80; });
    var lvs = [
      st.drumLevelIndicatedMm > 200 ? 2 : (st.drumLevelIndicatedMm > 120 ? 1 : 0),
      st.drumLevelIndicatedMm < -220 ? 2 : (st.drumLevelIndicatedMm < -130 ? 1 : 0),
      st.drumPressureMPa > 19.8 ? 2 : (st.drumPressureMPa > 19.2 ? 1 : 0),
      (st.mainSteamTempC > 558 || st.reheatSteamTempC > 558) ? 2 : ((st.mainSteamTempC > 548 || st.reheatSteamTempC > 548) ? 1 : 0),
      (coal.furnaceDraftPa > 180 || coal.furnaceDraftPa < -220) ? 2 : ((coal.furnaceDraftPa > 60 || coal.furnaceDraftPa < -140) ? 1 : 0),
      millWarn ? 1 : 0,
      (coal.gah.dpKPa > 2.8 || (st.fouling || 0) > 0.12) ? 1 : 0,
      (blr.ph < 8.8 || blr.ph > 10.0 || fc.secCond > 0.45) ? 1 : 0,
      (fc.da && (fc.da.level < 0.7 || fc.da.press < 0.20) && st.burning) ? 1 : 0,
      fc.cond.vac < 72 ? 2 : (fc.cond.vac < 88 && st.burning ? 1 : 0),
      aq.scr.noxOutPpm > 65 ? 2 : (aq.scr.noxOutPpm > 45 ? 1 : 0),
      aq.fgd.soxOutPpm > 45 ? 2 : (aq.fgd.soxOutPpm > 25 ? 1 : 0),
      (aq.esp.dustOutMgM3 > 15 || aq.esp.hopperPct > 88) ? 2 : ((aq.esp.dustOutMgM3 > 10 || aq.esp.hopperPct > 75) ? 1 : 0),
      st.lifeConsumption > 0.05 ? 1 : 0,
      st.turbineTripped ? 2 : 0,
      (!st.burning && st.drumPressureMPa > 3.0) ? 2 : 0
    ];
    return ALARM_DEF.map(function (d, i) { return { id: d.id, ja: d.ja, en: d.en, lv: lvs[i] }; });
  };

  SteamBOP.prototype.act = function (name) {
    var m, sim = this.sim, coal = this.coal, blr = this.boiler, aq = this.aqcs;
    var self = this;
    var pushMsg = function (t) { self._maint.pushMsg(t, self.t); };
    var callEng = function (fn) {
      var n0 = (sim.events && sim.events.length) || 0;
      var ok = fn();
      if (ok === false && sim.events && sim.events.length > n0) {
        for (var ei = sim.events.length - 1; ei >= n0; ei--) {
          if (sim.events[ei] && sim.events[ei].type === 'IL_FAIL' && sim.events[ei].msg) return sim.events[ei].msg;
        }
      }
      return true;
    };

    var br = this._byp.act(name, pushMsg, this.t);
    if (br !== null) return br;

    // 運炭・ミル・通風・GAH・BMS
    if (name === 'conv-on') { coal.conveyorOn = true; return true; }
    if (name === 'conv-off') { coal.conveyorOn = false; return true; }
    if ((m = /^mill-(start|stop)-(1|2|3|4|5)$/.exec(name))) {
      var mi = +m[2] - 1, on = m[1] === 'start';
      if (on && !sim.burning) return 'MFT 作動中／未点火 (パージ・点火が必要)';
      if (on && coal.mills[mi].bunkerPct < 5) return 'バンカ残量不足';
      if (on && !coal.paf.some(function (p) { return p.run; })) return '一次通風機 PAF 運転が必要';
      coal.mills[mi].run = on;
      return true;
    }
    if ((m = /^paf-(start|stop)-(1|2)$/.exec(name))) { coal.paf[+m[2] - 1].run = m[1] === 'start'; return true; }
    if ((m = /^(fdf|idf)-(start|stop)-(A|B)$/.exec(name))) {
      var fid = m[1] + m[3];
      if (m[2] === 'start') return callEng(function () { return sim.startFan(fid); });
      sim.stopFan(fid);
      return true;
    }
    if (name === 'oil-on') { coal.oilGunOn = true; return true; }
    if (name === 'oil-off') { coal.oilGunOn = false; return true; }
    if ((m = /^gah-(start|stop)-(1|2)$/.exec(name))) { coal.gah.run[+m[2] - 1] = m[1] === 'start'; return true; }
    if (name === 'gah-soot') {
      coal.gah.foulingPct = clamp(coal.gah.foulingPct - 18, 2, 80);
      pushMsg('GAH スートブロワ完了 (差圧回復)');
      return true;
    }
    if (name === 'purge') return callEng(function () { return sim.commandPurge(); });
    if (name === 'ignite') return callEng(function () { return sim.commandIgnite(); });
    if (name === 'mft') { sim.mft(); return true; }
    if (name === 'mft-reset') { sim.resetMFT(); return true; }

    // ボイラ減温・スートブロワ・水質・CBD
    if (name === 'spray-auto') { blr.sprayAuto = true; return true; }
    if (name === 'spray-man') { blr.sprayAuto = false; return true; }
    if (name === 'sh-spray-up') { blr.sprayAuto = false; blr.shSprayTph = clamp(blr.shSprayTph + 8, 0, 140); return true; }
    if (name === 'sh-spray-dn') { blr.sprayAuto = false; blr.shSprayTph = clamp(blr.shSprayTph - 8, 0, 140); return true; }
    if (name === 'rh-spray-up') { blr.sprayAuto = false; blr.rhSprayTph = clamp(blr.rhSprayTph + 5, 0, 60); return true; }
    if (name === 'rh-spray-dn') { blr.sprayAuto = false; blr.rhSprayTph = clamp(blr.rhSprayTph - 5, 0, 60); return true; }
    if (name === 'soot-wall') { if (this._maint.state.broken.soot) return 'スートブロワ故障中'; blr.sootWallTimer = 60; pushMsg('炉壁スートブロワ作動 (60s)'); return true; }
    if (name === 'soot-conv') { if (this._maint.state.broken.soot) return 'スートブロワ故障中'; blr.sootConvTimer = 60; pushMsg('過熱器スートブロワ作動 (60s)'); return true; }
    if (name === 'po4-on') { blr.po4PumpOn = true; return true; }
    if (name === 'po4-off') { blr.po4PumpOn = false; return true; }
    if (name === 'avt-on') { blr.avtPumpOn = true; return true; }
    if (name === 'avt-off') { blr.avtPumpOn = false; return true; }
    if (name === 'cbd-open') { blr.cbdOpen = true; return true; }
    if (name === 'cbd-close') { blr.cbdOpen = false; return true; }
    if (name === 'cbd-up') { blr.cbdPct = clamp(blr.cbdPct + 10, 0, 100); return true; }
    if (name === 'cbd-dn') { blr.cbdPct = clamp(blr.cbdPct - 10, 0, 100); return true; }

    // 給水・復水・加熱器・BFP
    if ((m = /^bfp-(start|stop)-(1|2)$/.exec(name))) {
      var bi = +m[2] - 1;
      if (m[1] === 'start') return callEng(function () { return sim.startBfp(bi); });
      sim.stopBfp(bi);
      return true;
    }
    if (name === 'mbfp-start') { this.mbfpRun = true; return true; }
    if (name === 'mbfp-stop') { this.mbfpRun = false; return true; }
    if (name === 'lph-on') { sim.setLpHeater(true); return true; }
    if (name === 'lph-off') { sim.setLpHeater(false); return true; }
    if (name === 'hph-on') { sim.setHpHeater(true); return true; }
    if (name === 'hph-off') { sim.setHpHeater(false); return true; }
    if (name === 'lvl-1e') { sim.setFeedMode('1element'); sim.setFeedAuto(true); return true; }
    if (name === 'lvl-3e') { sim.setFeedMode('3element'); sim.setFeedAuto(true); return true; }

    var fcr = this._fc.act(name, this.money, pushMsg, this.t);
    if (fcr !== null) return fcr;

    // タービン・バイパス・発電機
    if (name === 'byp-auto') { this.bypass.auto = true; return true; }
    if (name === 'byp-man') { this.bypass.auto = false; return true; }
    if (name === 'hpb-up') { this.bypass.auto = false; this.bypass.hpbPct = clamp(this.bypass.hpbPct + 10, 0, 100); return true; }
    if (name === 'hpb-dn') { this.bypass.auto = false; this.bypass.hpbPct = clamp(this.bypass.hpbPct - 10, 0, 100); return true; }
    if (name === 'lpb-up') { this.bypass.auto = false; this.bypass.lpbPct = clamp(this.bypass.lpbPct + 10, 0, 100); return true; }
    if (name === 'lpb-dn') { this.bypass.auto = false; this.bypass.lpbPct = clamp(this.bypass.lpbPct - 10, 0, 100); return true; }
    if (name === 'stator-on') { this.statorCoolOn = true; return true; }
    if (name === 'stator-off') { this.statorCoolOn = false; return true; }
    if (name === 'soak-release') { sim.releaseSoak(); return true; }

    if (name === 'brk-close' && !sim.synchronized && !this._bypFlag('sync') && Math.abs(sim.speedRpm - RATED_RPM) > 30) return '回転数が定格 ' + RATED_RPM + ' rpm ±1% に未達';
    var tbr = this._tb.act(name, {
      canReset: sim.burning, resetBlockMsg: 'ボイラ点火・昇圧が必要',
      minSteamOk: sim.drumPressureMPa >= 3.0, steamMsg: 'ドラム圧力 >= 3.0 MPa 必要',
      vac: this._fc.state.cond.vac,
      bypHold: this._bypFlag('hold'), bypSync: this._bypFlag('sync'),
      onReset: function () { sim.commandRollTurbine(); },
      onTrip: function () { sim.tripTurbine(); },
      onBrkClose: function () { sim.commandSynchronize(); },
      onBrkOpen: function () { sim.commandOpenBreaker(); },
      onAsyncDamage: function () { self.injectMalfunction('gen', '非同期投入による発電機損傷'); sim.tripTurbine(); },
      pushMsg: pushMsg, simT: this.t
    });
    if (tbr === true && name === 'tg-reset' && !sim.rolling) { this._tb.state.rolling = false; return callEng(function () { return sim.commandRollTurbine(); }); }   // 蒸気の条件がそろわず昇速できない
    if (tbr === true && name === 'brk-close' && !sim.synchronized) { this._tb.state.brk = false; return '回転数が定格 ±1% に入っていない'; }
    if (tbr !== null) return tbr;

    // 排煙環境対策 AQCS (SCR / ESP / FGD)
    if (name === 'scr-auto') { aq.scr.nh3Auto = true; return true; }
    if (name === 'scr-man') { aq.scr.nh3Auto = false; return true; }
    if (name === 'scr-nh3-up') { aq.scr.nh3Auto = false; aq.scr.nh3ValvePct = clamp(aq.scr.nh3ValvePct + 5, 0, 100); return true; }
    if (name === 'scr-nh3-dn') { aq.scr.nh3Auto = false; aq.scr.nh3ValvePct = clamp(aq.scr.nh3ValvePct - 5, 0, 100); return true; }
    if ((m = /^esp-field-(1|2|3|4)-(on|off)$/.exec(name))) { aq.esp.fields[+m[1] - 1] = m[2] === 'on'; return true; }
    if (name === 'ash-evac-on') { aq.esp.ashEvacOn = true; return true; }
    if (name === 'ash-evac-off') { aq.esp.ashEvacOn = false; return true; }
    if ((m = /^fgd-cp-(start|stop)-(1|2|3)$/.exec(name))) { aq.fgd.circPumps[+m[2] - 1].run = m[1] === 'start'; return true; }
    if (name === 'fgd-lime-auto') { aq.fgd.limeAuto = true; return true; }
    if (name === 'fgd-lime-man') { aq.fgd.limeAuto = false; return true; }
    if (name === 'fgd-lime-up') { aq.fgd.limeAuto = false; aq.fgd.limeFeedPct = clamp(aq.fgd.limeFeedPct + 5, 0, 100); return true; }
    if (name === 'fgd-lime-dn') { aq.fgd.limeAuto = false; aq.fgd.limeFeedPct = clamp(aq.fgd.limeFeedPct - 5, 0, 100); return true; }
    if (name === 'fgd-ox-on') { aq.fgd.oxBlowerOn = true; return true; }
    if (name === 'fgd-ox-off') { aq.fgd.oxBlowerOn = false; return true; }

    // 現場報告・作業依頼・偶発故障
    if ((m = /^work-req-(\d+)$/.exec(name))) return this._maint.workReq(+m[1], this.t, this.money);
    if ((m = /^rep-open-([a-z0-9_]+)$/.exec(name))) return this._maint.repOpen(m[1], this.t);
    if (name === 'mal-toggle') { this._maint.state.malfunctions = !this._maint.state.malfunctions; return true; }

    return false;
  };

  SteamBOP.prototype.serialize = function () {
    return JSON.stringify({
      ver: 1, plant: 'steam', icId: this.icId,
      core: C.captureSimProps(this.sim, ['def', 'ic']),
      bop: {
        coal: deepClone(this.coal), boiler: deepClone(this.boiler),
        fc: this._fc.serialize(), mbfpRun: this.mbfpRun,
        tb: this._tb.serialize(), bypass: deepClone(this.bypass), statorCoolOn: this.statorCoolOn,
        aqcs: deepClone(this.aqcs), byp: deepClone(this.byp),
        maint: this._maint.serialize(), money: this._money.serialize(),
        alarmHist: this._hist.serialize()
      }
    });
  };

  SteamBOP.prototype.restore = function (jsonStr) {
    var obj = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    if (!obj || !obj.core || !obj.bop) return false;
    C.restoreSimProps(this.sim, obj.core, ['def', 'ic']);
    var b = obj.bop;
    this.coal = deepClone(b.coal); this.boiler = deepClone(b.boiler);
    this._fc.restore(b.fc); this.mbfpRun = b.mbfpRun;
    this._tb.restore(b.tb); this.bypass = deepClone(b.bypass); this.statorCoolOn = b.statorCoolOn;
    this.aqcs = deepClone(b.aqcs);
    Object.assign(this.byp, deepClone(b.byp));
    this._maint.restore(b.maint);
    this._money.restore(b.money);
    this._hist.restore(b.alarmHist, this.sim.t);
    this.broken = this._maint.state.broken;
    this.reports = this._maint.state.reports;
    this.t = this.sim.t;
    return true;
  };

  SteamBOP.prototype.getState = function () {
    var st = this.sim.getState();
    var alms = this.collectAlarms(st);
    var fc = this._fc.state;
    return {
      t: this.t, icId: this.icId, core: st,
      coal: this.coal, boiler: this.boiler,
      dw: fc.dw, cst: fc.cst, mu: fc.mu, hw: fc.hw, cp: fc.cp, cpFlowTph: fc.cpFlowTph,
      pol: fc.pol, secCond: fc.secCond, da: fc.da, mbfpRun: this.mbfpRun,
      tb: this._tb.state, gridHz: GRID_HZ, cond: fc.cond, bypass: this.bypass, statorCoolOn: this.statorCoolOn,
      aqcs: this.aqcs,
      byp: this.byp, broken: this._maint.state.broken, reports: this._maint.state.reports,
      money: this._money.state, alarms: alms, alarmHist: this._hist.alarmHist,
      malfunctions: this._maint.state.malfunctions,
      snapshots: this._hist.getSnapSummaries(),
      msgs: this._maint.state.msgs.slice(-8)
    };
  };

  var api = {
    PLANT_ID: 'steam',
    SteamBOP: SteamBOP,
    EQUIP: EQUIP,
    REPAIR_LIST: REPAIR_LIST,
    REPAIR_T: REPAIR_T,
    BYP_DEF: BYP_DEF,
    ALARM_DEF: ALARM_DEF,
    F_STEAM_TPH: F_STEAM_TPH,
    RATED_RPM: RATED_RPM,
    GRID_HZ: GRID_HZ
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.SteamBOP = api;
})(typeof window !== 'undefined' ? window : globalThis);
