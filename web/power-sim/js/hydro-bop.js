/*
 * power-sim / 10号機 揚水式水力 奥多々良木型 1,932MW (6台: 定速4台×303MW + 可変速DFIM 2台×360MW)
 * 拡張 BOP・上下調整池/取水口除塵/サージタンク質量振動/入口弁均圧・定速4台/可変速2台(揚水AFC)・
 * 圧油装置OPU/圧縮空気/地下発電所排水サンプ/冷却水・500kV GIS開閉所/時間帯別揚水裁定収支 エンジン (js/hydro-bop.js)
 * 既存の js/plants/engine-hydro.js (PowerPlantSimHydro) を変更せず外側から連動させる本番バックエンド。
 *
 * 実機根拠:
 *  - 関西電力 奥多々良木発電所 (1,932MW: 1〜4号機 303MW定速フランシス + 5・6号機 360MW可変速DFIM ±8%すべり)
 *  - 3条水圧鉄管(各2分岐)・上部サージタンク質量振動・球形入口弁(IV)＋バイパス均圧弁(BYP)
 *  - 揚水始動(SFC静止形始動 / 同期始動 / DFIMサイクロコンバータ)・相回転切替断路器(DS)・水面押下げ給気
 *  - 地下発電所共通補機: 4.0MPa圧油装置(OPU)・0.7MPa圧縮空気槽・地下湧水排水サンプ・500kV GIS・ブラックスタートDG
 *
 * 依存: js/bop-common.js (PPBopCommon)
 * ブラウザ (window.HydroBOP) と Node (module.exports) 両対応。
 */
(function (global) {
  'use strict';

  var C = global.PPBopCommon || (typeof require === 'function' ? require('./bop-common.js') : null);
  if (!C) throw new Error('hydro-bop.js requires bop-common.js (PPBopCommon)');
  var clamp = C.clamp, relax = C.relax, deepClone = C.deepClone;

  var RATED_RPM = 360;
  var GRID_HZ = 60.0;
  var UNIT_SPECS = [
    { id: 1, penstock: 1, ratedMW: 303, adjustable: false },
    { id: 2, penstock: 1, ratedMW: 303, adjustable: false },
    { id: 3, penstock: 2, ratedMW: 303, adjustable: false },
    { id: 4, penstock: 2, ratedMW: 303, adjustable: false },
    { id: 5, penstock: 3, ratedMW: 360, adjustable: true },  // 可変速 DFIM (揚水入力調整・AFC対応)
    { id: 6, penstock: 3, ratedMW: 360, adjustable: true }   // 可変速 DFIM
  ];
  var TARIFF_KYEN = { peak: 24.0, mid: 13.0, offpeak: 6.5 }; // 時間帯別電力単価 [千円/MWh]

  // 修理・交換の対象設備 (10系統 — 構造に即した過不足ない構成)
  var EQUIP = {
    opu:  '圧油装置 OPU',
    cmp:  '空気圧縮機 CMP',
    sfc:  '揚水始動装置 SFC',
    dfim: '可変速励磁 DFIM',
    cw:   '軸受冷却水ポンプ',
    sump: '地下排水サンプ',
    iv:   '球形入口弁 駆動系',
    brg:  'スラスト軸受',
    avr:  '励磁装置 AVR',
    gis:  '500kV GIS 遮断器'
  };
  var REPAIR_LIST = ['opu', 'cmp', 'sfc', 'dfim', 'cw', 'sump', 'iv', 'brg', 'avr', 'gis'];
  var REPAIR_T = {
    opu: 2400, cmp: 1800, sfc: 2400, dfim: 3600, cw: 1800,
    sump: 1800, iv: 3000, brg: 4800, avr: 2400, gis: 3600
  };
  var FAULT_POOL = [
    { eq: 'opu',  msg: '圧油ポンプ 1台トリップ (OPU 圧力低下)' },
    { eq: 'cmp',  msg: '空気圧縮機 吐出弁不良 (空気槽圧低下)' },
    { eq: 'sfc',  msg: 'SFC サイリスタ異常 (定速機揚水始動不可)' },
    { eq: 'dfim', msg: '可変速サイクロコンバータ 冷却異常' },
    { eq: 'cw',   msg: '軸受冷却水ポンプ 吐出圧低下 (軸受昇温)' },
    { eq: 'sump', msg: '地下排水サンプ ポンプ 1台不調 (湧水位上昇)' },
    { eq: 'avr',  msg: '自動電圧調整器 AVR 偏差大' },
    { eq: 'brg',  msg: 'スラスト軸受 冷却コイル汚れ (温度上昇)' }
  ];

  // インターロック集約除外盤 (65-01, 10項目)
  var BYP_DEF = [
    { k: 'overspd', ja: '過速度 トリップ保護', sub: '回転数 > 135% (486rpm)', en: 'OVERSPEED TRIP',  subEn: 'RPM > 135%' },
    { k: 'surge',   ja: '水撃・サージ 保護',   sub: '異常水頭上昇制限',       en: 'WATER HAMMER',    subEn: 'SURGE HEAD HI' },
    { k: 'presseq', ja: '入口弁 均圧 インターロック', sub: 'BYP 均圧完了後 IV開', en: 'IV EQUALIZE BLK', subEn: 'BYP BEFORE IV' },
    { k: 'depress', ja: '水面押下げ 給気許諾', sub: '揚水始動前 給気完了',    en: 'TAILWATER AIR',   subEn: 'DEPRESS BEFORE PUMP' },
    { k: 'brgt',    ja: '軸受高温 保護トリップ', sub: 'スラスト軸受 > 85℃',   en: 'BEARING HI TEMP', subEn: 'THRUST > 85C' },
    { k: 'opulo',   ja: '圧油圧低 保護停止',   sub: 'OPU < 2.8 MPa',          en: 'OPU LOW PRESS',   subEn: 'OPU < 2.8 MPa' },
    { k: 'airlo',   ja: '圧縮空気圧低 始動阻止', sub: '空気槽 < 0.50 MPa',     en: 'AIR PRESS LO',    subEn: 'AIR < 0.50 MPa' },
    { k: 'sync',    ja: '同期投入・相回転 保護', sub: '回転方向・位相一致',    en: 'SYNC / PHASE DS', subEn: 'DIR & PHASE' },
    { k: 'cav',     ja: 'キャビテーション/ラフ域', sub: '低落差・部分負荷保護', en: 'CAVITATION PROT', subEn: 'SIGMA MARGIN' },
    { k: 'sump',    ja: '地下サンプ 浸水保護', sub: '排水ピット > 90% 停止',  en: 'CAVERN SUMP HI',  subEn: 'SUMP > 90%' }
  ];

  var ALARM_DEF = [
    { id: 'UP_RES_LIM', ja: '上部調整池 水位異常', en: 'UPPER RES LVL' },
    { id: 'LO_RES_LIM', ja: '下部調整池 水位異常', en: 'LOWER RES LVL' },
    { id: 'RACK_DP_HI', ja: '取水口除塵 差圧高',   en: 'TRASH RACK DP' },
    { id: 'SURGE_HI',   ja: '水撃/サージ水位 高',  en: 'SURGE / HAMMER' },
    { id: 'OVERSPD',    ja: '水車 過速度',         en: 'TURB OVERSPEED' },
    { id: 'CAV_ROUGH',  ja: 'キャビ/ラフ領域',     en: 'CAV / ROUGH ZONE' },
    { id: 'BRG_T_HI',   ja: 'スラスト軸受 温度高', en: 'THRUST BRG HI' },
    { id: 'OPU_P_LO',   ja: '圧油装置 OPU 圧低',   en: 'OPU PRESS LO' },
    { id: 'AIR_P_LO',   ja: '圧縮空気 圧力低',     en: 'AIR PRESS LO' },
    { id: 'CW_T_HI',    ja: '軸受冷却水 異常',     en: 'BRG CW ABN' },
    { id: 'SUMP_HI',    ja: '地下排水サンプ 高',   en: 'CAVERN SUMP HI' },
    { id: 'DFIM_ABN',   ja: '可変速 DFIM 異常',    en: 'DFIM CONV ABN' },
    { id: 'SFC_ABN',    ja: '揚水始動 SFC 異常',   en: 'SFC START ABN' },
    { id: 'GIS_LINE',   ja: '500kV 送電線/LOOP',   en: '500kV LINE/LOOP' },
    { id: 'UNIT_TRIP',  ja: '号機 保護トリップ',   en: 'UNIT TRIP' },
    { id: 'EMER_STOP',  ja: '全機 緊急停止',       en: 'PLANT EMER STOP' }
  ];

  function HydroBOP(sim, icId, opts) {
    opts = opts || {};
    this.sim = sim;
    this.icId = icId || (sim.ic && sim.ic.id) || 'rated';
    var standby = this.icId === 'standby';
    var pumping = this.icId === 'pumping';
    var gen = !standby && !pumping;

    this.t = 0;
    var st0 = sim.getState();

    this._maint = C.createMaint({
      equip: EQUIP, repairT: REPAIR_T, faultPool: FAULT_POOL,
      malfunctions: opts.malfunctions === true, seed: 6062026
    });
    this._money = C.createMoney({ initialBal: 50000, saleKYenPerMWh: TARIFF_KYEN.peak, fuelKYenPerMWhTh: 0 });
    this._hist = C.createHistory({ maxHist: 80, snapIntervalS: 300, maxSnaps: 12 });
    this._byp = C.createBypass(BYP_DEF, standby);

    // 1. 上下調整池・取水口除塵・3条水圧鉄管・上部サージタンク質量振動
    this.waterway = {
      inflowM3s: 4.5,             // 黒川ダム自然流入 [m3/s]
      intakeOpen: true,
      spillwayAuto: true,
      spillwayPct: 0,
      trashRackDpKPa: 1.8,        // 取水口スクリーン差圧 [kPa] (>8kPa 警報)
      rackCleanTimer: 0,
      surgeLevelM: 0,             // サージタンク水位偏差 [m] (静水位基準 ±28m)
      surgeVelMs: 0,
      prevFlowM3s: st0.flowM3s || 0,
      penstocks: [1, 2, 3].map(function (id) {
        return { id: 'PS-' + id, velMs: Math.abs(st0.flowM3s || 0) / (3 * Math.PI * 2.45 * 2.45), pressMPa: 3.74 };
      })
    };

    // 2. 6台ポンプ水車 (U1-4 定速 303MW + U5-6 可変速 DFIM 360MW)
    var initUnitMode = standby ? 'stop' : (pumping ? 'pump' : 'gen');
    this.units = UNIT_SPECS.map(function (sp) {
      return {
        id: sp.id, penstock: sp.penstock, ratedMW: sp.ratedMW, adjustable: sp.adjustable,
        mode: initUnitMode,       // 'stop' | 'gen' | 'pump' | 'condenser'
        phaseRev: pumping ? 'pump' : 'gen',
        ivOpen: !standby,
        bypOpen: false,
        equalized: !standby,
        depressAir: pumping,
        pumpT: pumping ? 600 : 0,  // 揚水運転継続時間 [s] (呼水完了の判定)
        thrustBrgC: standby ? 30 : 58,
        guideBrgC: standby ? 28 : 52,
        sealWaterLpm: standby ? 0 : 45,
        brakeOn: standby,
        dfimSlipPct: sp.adjustable && pumping ? -2.0 : 0.0, // ±8% すべり
        dfimPumpSetMW: sp.adjustable ? 310 : 0              // 可変速 揚水入力指令 [MW]
      };
    });
    this.pumpStartMethod = 'sfc'; // 'sfc' | 'b2b'

    // 3. 地下発電所 共通補機 (OPU 4.0MPa / 圧縮空気 0.70MPa / 軸受冷却水 / 地下排水サンプ / ブラックスタートDG)
    this.aux = {
      opu: { pumps: [{ run: true }, { run: !standby }], pressMPa: 4.05 },
      air: { cmp: [{ run: true }, { run: false }], pressMPa: 0.72 },
      cw:  { pumps: [{ run: true }, { run: !standby }], tempC: standby ? 20 : 26 },
      sump: { pumps: [{ run: false }, { run: false }], auto: true, levelPct: 28 },
      edg: { run: false, rpm: 0, brk: false, loadPct: 0 }
    };

    // 4. 500kV GIS 開閉所・系統 AFC・時間帯別電力単価 (揚水裁定収支)
    this.grid = {
      afcOn: gen || pumping,
      gridHz: GRID_HZ,
      line1Closed: true,
      line2Closed: true,
      loopLost: false,
      tariff: pumping ? 'offpeak' : 'peak', // 'peak' (24) | 'mid' (13) | 'offpeak' (6.5)
      arbProfitKYen: 0
    };

    this.broken = this._maint.state.broken;
    this.reports = this._maint.state.reports;
    this.money = this._money.state;
    this.byp = this._byp.map;
    this.alarmHist = this._hist.alarmHist;
    this.snapshots = this._hist.snapshots;
  }

  HydroBOP.prototype._bypFlag = function (k) { return this._byp.isBypassed(k); };

  HydroBOP.prototype.injectMalfunction = function (eq, msg) {
    var self = this;
    this._maint.reportFault(eq, msg || '機器故障', this.t, function (e) {
      if (e === 'opu') self.aux.opu.pumps[1].run = false;
      if (e === 'cw') self.aux.cw.pumps[1].run = false;
      if (e === 'sump') self.aux.sump.pumps[1].run = false;
    });
    return true;
  };

  HydroBOP.prototype.step = function (dtReal, timeScale) {
    var dt = Math.max(0, dtReal * (timeScale || 1));
    if (dt <= 0) return this.getState();

    var hr = dt / 3600;
    var sim = this.sim;
    var broken = this._maint.state.broken;
    var ww = this.waterway;
    var aux = this.aux;
    var gr = this.grid;
    var self = this;

    // 1. 運転台数・可変速 DFIM 揚水調整・自然流入/洪水吐をコアへ連動
    var genUnits = this.units.filter(function (u) { return u.mode === 'gen'; }).length;
    var pumpUnits = this.units.filter(function (u) { return u.mode === 'pump'; }).length;
    var activeUnits = genUnits + pumpUnits;
    if (activeUnits > 0 && sim.unitsOnline !== activeUnits) {
      sim.setUnitsOnline(activeUnits);
    }

    // 自然流入 & 洪水吐放流 (上部調整池収支へ加算)
    if (ww.spillwayAuto) {
      ww.spillwayPct = sim.upperVolumeM3 / 33387000 > 0.94 ? clamp((sim.upperVolumeM3 / 33387000 - 0.94) * 1500, 0, 100) : 0;
    }
    var spillM3s = ww.spillwayPct * 2.5;
    sim.upperVolumeM3 = clamp(sim.upperVolumeM3 + (ww.inflowM3s - spillM3s) * dt, 0, 33387000);

    // 2. コアエンジン step
    var st = sim.step(dtReal, timeScale);
    this.t = st.t;

    // 3. 取水口除塵・サージタンク2次質量振動・3条水圧鉄管
    if (ww.rackCleanTimer > 0) {
      ww.rackCleanTimer = Math.max(0, ww.rackCleanTimer - dt);
      ww.trashRackDpKPa = clamp(relax(ww.trashRackDpKPa, 1.4, dt, 10), 0.5, 25);
    } else if (Math.abs(st.flowM3s) > 40) {
      ww.trashRackDpKPa = clamp(ww.trashRackDpKPa + Math.abs(st.flowM3s) * 0.0012 * hr, 1.2, 25);
    }

    // 上部サージタンク質量振動 (自然周期 ~80秒, 減衰比 ~0.18)
    var dFlow = (st.flowM3s - ww.prevFlowM3s) / Math.max(dt, 1e-3);
    ww.prevFlowM3s = st.flowM3s;
    var wn = 2 * Math.PI / 80; // rad/s
    var zeta = 0.22;
    var accel = -2 * zeta * wn * ww.surgeVelMs - wn * wn * ww.surgeLevelM - clamp(dFlow * 0.035, -3.0, 3.0);
    ww.surgeVelMs = clamp(ww.surgeVelMs + accel * dt, -5, 5);
    ww.surgeLevelM = clamp(ww.surgeLevelM + ww.surgeVelMs * dt, -26, 26);

    var pipeArea = Math.PI * 2.45 * 2.45;
    ww.penstocks.forEach(function (ps, idx) {
      var uPair = self.units.filter(function (u) { return u.penstock === idx + 1 && (u.mode === 'gen' || u.mode === 'pump'); }).length;
      var qLine = activeUnits > 0 ? (st.flowM3s * (uPair / activeUnits)) : 0;
      ps.velMs = Math.abs(qLine) / pipeArea;
      ps.pressMPa = clamp((st.netHeadM + st.surgeHeadM + ww.surgeLevelM * 0.6) * 998 * 9.80665 / 1e6, 0, 7.5);
    });

    // 4. 地下発電所 共通補機 (OPU / 圧縮空気 / 冷却水 / 地下排水サンプ / EDG)
    var opuOn = aux.opu.pumps.filter(function (p) { return p.run; }).length - (broken.opu ? 1 : 0);
    opuOn = Math.max(0, opuOn);
    var opuLoad = activeUnits > 0 ? 0.12 : 0.03;
    var opuTgt = opuOn >= 2 ? 4.10 : (opuOn === 1 ? 3.92 : 1.5);
    aux.opu.pressMPa = clamp(relax(aux.opu.pressMPa, opuTgt - opuLoad * (opuOn === 0 ? 1 : 0), dt, opuOn > 0 ? 22 : 65), 1.0, 4.5);
    if (aux.opu.pressMPa < 2.8 && activeUnits > 0 && !this._bypFlag('opulo')) {
      sim.commandTrip();
      this.units.forEach(function (u) { u.mode = 'stop'; u.brakeOn = true; });
      this._maint.pushMsg('圧油装置 OPU 圧低 (<2.8 MPa): 全機保護トリップ', this.t);
    }

    var cmpOn = aux.air.cmp.filter(function (c) { return c.run; }).length - (broken.cmp ? 1 : 0);
    cmpOn = Math.max(0, cmpOn);
    // 押下げ空気を消費するのは始動中・調相運転中のみ。揚水で呼水が済むと(約30 s)給気は止まる
    var airUse = this.units.filter(function (u) {
      return u.depressAir && !(u.mode === 'pump' && (u.pumpT || 0) > 30);
    }).length * 0.04;
    aux.air.pressMPa = clamp(relax(aux.air.pressMPa, cmpOn > 0 ? (0.74 - airUse) : 0.25, dt, cmpOn > 0 ? 25 : 80), 0.15, 0.85);

    var cwOn = aux.cw.pumps.filter(function (c) { return c.run; }).length - (broken.cw ? 1 : 0);
    cwOn = Math.max(0, cwOn);
    aux.cw.tempC = clamp(relax(aux.cw.tempC, cwOn > 0 ? (19 + (activeUnits / 6) * 8 / cwOn) : 52, dt, 40), 14, 70);

    // 地下発電所 湧水排水サンプ
    var seepRate = (1.6 + activeUnits * 0.45) * hr;
    if (aux.sump.auto) {
      if (aux.sump.levelPct > 65) aux.sump.pumps[0].run = true;
      else if (aux.sump.levelPct < 25) aux.sump.pumps[0].run = false;
      if (aux.sump.levelPct > 80) aux.sump.pumps[1].run = true;
      else if (aux.sump.levelPct < 35) aux.sump.pumps[1].run = false;
    }
    var sumpOn = aux.sump.pumps.filter(function (p) { return p.run; }).length - (broken.sump ? 1 : 0);
    sumpOn = Math.max(0, sumpOn);
    aux.sump.levelPct = clamp(aux.sump.levelPct + seepRate - sumpOn * 14 * hr, 5, 100);
    if (aux.sump.levelPct > 90 && activeUnits > 0 && !this._bypFlag('sump')) {
      sim.commandTrip();
      this.units.forEach(function (u) { u.mode = 'stop'; });
      this._maint.pushMsg('地下サンプ水位高 (>90%): 浸水防止保護停止', this.t);
    }

    // ブラックスタート EDG
    if (aux.edg.run) {
      aux.edg.rpm = clamp(aux.edg.rpm + dt * 150, 0, 1200);
      aux.edg.brk = aux.edg.rpm >= 1170;
      aux.edg.loadPct = aux.edg.brk ? (gr.loopLost ? 55 : 10) : 0;
    } else {
      aux.edg.rpm = Math.max(0, aux.edg.rpm - dt * 180);
      aux.edg.brk = false; aux.edg.loadPct = 0;
    }

    // 5. 6台ユニット個別熱・軸受・DFIM 可変速計算
    var brgTrip = false;
    this.units.forEach(function (u) {
      var running = u.mode !== 'stop';
      u.pumpT = u.mode === 'pump' ? (u.pumpT || 0) + dt : 0;
      u.brakeOn = !running && st.speedRpm < 70;
      u.sealWaterLpm = running && cwOn > 0 ? 45 : 0;
      var brgTgt = running ? (aux.cw.tempC + 32 + (cwOn === 0 ? 38 : 0) + (broken.brg && u.id === 1 ? 24 : 0)) : 26;
      u.thrustBrgC = clamp(relax(u.thrustBrgC, brgTgt, dt, 35), 18, 110);
      u.guideBrgC = clamp(relax(u.guideBrgC, brgTgt - 6, dt, 35), 18, 105);
      if (u.thrustBrgC > 85 && running) brgTrip = true;
      if (u.adjustable && u.mode === 'pump' && !broken.dfim) {
        // 可変速 DFIM 揚水入力調整: ±8% の回転数すべりで 240〜360 MW 連続調整可能 (定速機は不可!)
        var slipTgt = clamp((u.dfimPumpSetMW - 310) / 50 * 8.0, -8.0, 8.0);
        u.dfimSlipPct = clamp(relax(u.dfimSlipPct, slipTgt, dt, 6), -8.0, 8.0);
      } else {
        u.dfimSlipPct = relax(u.dfimSlipPct, 0, dt, 6);
      }
    });
    if (brgTrip && !this._bypFlag('brgt')) {
      sim.commandTrip();
      this.units.forEach(function (u) { u.mode = 'stop'; });
      this._maint.pushMsg('スラスト軸受高温 (>85℃): 保護トリップ', this.t);
    }

    // 500kV 送電線両回線開放で単独/遮断
    var linesClosed = (gr.line1Closed ? 1 : 0) + (gr.line2Closed ? 1 : 0);
    if ((linesClosed === 0 || gr.loopLost) && st.synchronized) {
      sim.commandLoadRejection(4.0);
      this._maint.pushMsg('500kV 送電線全開放: 負荷遮断 (水撃注意)', this.t);
    }

    // 6. 時間帯別電力単価による揚水裁定収支 (発電=正売電 / 揚水=負買電)
    var rateKYen = TARIFF_KYEN[gr.tariff] || TARIFF_KYEN.mid;
    var netFlowMW = 0;
    if (st.synchronized && linesClosed > 0) {
      if (st.mode === 'generate') netFlowMW = st.netMW;
      else if (st.mode === 'pump') netFlowMW = -st.pumpInputMW;
    }
    this._money.step(dt, netFlowMW, 0, 12, rateKYen);
    gr.arbProfitKYen = this._money.state.sales - this._money.state.fuel;

    // 7. 保守・警報履歴・自動スナップショット
    this._maint.step(dt, this.t);
    var alms = this.collectAlarms(st);
    this._hist.recordAlarms(this.t, alms);
    this._hist.maybeSnapshot(this.t, function () { return self.serialize(); });

    return this.getState();
  };

  HydroBOP.prototype.collectAlarms = function (st) {
    var ww = this.waterway, aux = this.aux, gr = this.grid, broken = this._maint.state.broken;
    var maxBrg = 0;
    this.units.forEach(function (u) { if (u.thrustBrgC > maxBrg) maxBrg = u.thrustBrgC; });
    var linesClosed = (gr.line1Closed ? 1 : 0) + (gr.line2Closed ? 1 : 0);
    var lvs = [
      (st.upperLevelFrac < 0.08 || st.upperLevelFrac > 0.96) ? 2 : ((st.upperLevelFrac < 0.15 || st.upperLevelFrac > 0.92) ? 1 : 0),
      (st.lowerLevelFrac < 0.08 || st.lowerLevelFrac > 0.96) ? 2 : ((st.lowerLevelFrac < 0.15 || st.lowerLevelFrac > 0.92) ? 1 : 0),
      ww.trashRackDpKPa > 12 ? 2 : (ww.trashRackDpKPa > 7.5 ? 1 : 0),
      (Math.abs(st.surgeHeadM) > 90 || Math.abs(ww.surgeLevelM) > 18) ? 2 : ((Math.abs(st.surgeHeadM) > 45 || Math.abs(ww.surgeLevelM) > 10) ? 1 : 0),
      st.speedRpm > 460 ? 2 : (st.speedRpm > 410 ? 1 : 0),
      (st.cavitation && st.cavitation.margin < 1.05 && st.mode !== 'standby') ? 2 : ((st.roughZoneIndex > 0.5 && st.mode !== 'standby') ? 1 : 0),
      maxBrg > 82 ? 2 : (maxBrg > 72 ? 1 : 0),
      aux.opu.pressMPa < 3.0 ? 2 : (aux.opu.pressMPa < 3.5 ? 1 : 0),
      aux.air.pressMPa < 0.50 ? 2 : (aux.air.pressMPa < 0.60 ? 1 : 0),
      aux.cw.tempC > 42 ? 2 : (aux.cw.tempC > 34 ? 1 : 0),
      aux.sump.levelPct > 85 ? 2 : (aux.sump.levelPct > 70 ? 1 : 0),
      broken.dfim ? 1 : 0,
      broken.sfc ? 1 : 0,
      (gr.loopLost || linesClosed === 0) ? 2 : (linesClosed === 1 ? 1 : 0),
      (st.isolated && st.mode !== 'standby') ? 2 : 0,
      (st.alarms || []).some(function (a) { return a.level === 'trip'; }) ? 2 : 0
    ];
    return ALARM_DEF.map(function (d, i) { return { id: d.id, ja: d.ja, en: d.en, lv: lvs[i] }; });
  };

  HydroBOP.prototype.act = function (name) {
    var m, sim = this.sim, ww = this.waterway, aux = this.aux, gr = this.grid, broken = this._maint.state.broken;
    var self = this;
    var pushMsg = function (t) { self._maint.pushMsg(t, self.t); };

    var br = this._byp.act(name, pushMsg, this.t);
    if (br !== null) return br;

    // 調整池・取水口・除塵・洪水吐
    if (name === 'intake-open') { ww.intakeOpen = true; return true; }
    if (name === 'intake-close') { ww.intakeOpen = false; return true; }
    if (name === 'rack-clean') { ww.rackCleanTimer = 45; pushMsg('取水口 除塵機運転開始 (45s)'); return true; }
    if (name === 'spill-auto') { ww.spillwayAuto = true; return true; }
    if (name === 'spill-up') { ww.spillwayAuto = false; ww.spillwayPct = clamp(ww.spillwayPct + 10, 0, 100); return true; }
    if (name === 'spill-dn') { ww.spillwayAuto = false; ww.spillwayPct = clamp(ww.spillwayPct - 10, 0, 100); return true; }
    if ((m = /^inflow-(\d+)$/.exec(name))) { ww.inflowM3s = clamp(+m[1], 0, 80); return true; }

    // 個別ユニット操作 (均圧弁 BYP / 球形入口弁 IV / 給気 / モード / DFIM 揚水調整)
    if ((m = /^unit-(\d)-(byp-open|byp-close|iv-open|iv-close|air-on|air-off|gen|pump|condenser|stop)$/.exec(name))) {
      var u = this.units[+m[1] - 1];
      if (!u) return false;
      var op = m[2];
      if (op === 'byp-open') {
        u.bypOpen = true; u.equalized = true;
        if (sim.valveCmd) sim.valveCmd('byp' + u.id, 1);
        return true;
      }
      if (op === 'byp-close') { u.bypOpen = false; if (sim.valveCmd) sim.valveCmd('byp' + u.id, 0); return true; }
      if (op === 'iv-open') {
        if (!u.equalized && !this._bypFlag('presseq')) return 'バイパス均圧弁(BYP)で均圧完了後に入口弁を開けてください';
        if (aux.opu.pressMPa < 3.0 && !this._bypFlag('opulo')) return '圧油装置 OPU 圧力不足 (<3.0 MPa)';
        u.ivOpen = true;
        aux.opu.pressMPa = Math.max(2.5, aux.opu.pressMPa - 0.12);
        if (sim.valveCmd) sim.valveCmd('iv' + u.id, 1);
        return true;
      }
      if (op === 'iv-close') { u.ivOpen = false; u.equalized = false; if (sim.valveCmd) sim.valveCmd('iv' + u.id, 0); return true; }
      if (op === 'air-on') {
        if (aux.air.pressMPa < 0.50 && !this._bypFlag('airlo')) return '圧縮空気圧低 (<0.50 MPa)';
        u.depressAir = true; sim.setAir(u.penstock - 1, true); return true;
      }
      if (op === 'air-off') { u.depressAir = false; return true; }
      if (op === 'gen') {
        if (!u.ivOpen) return '入口弁(IV)を開けてください';
        u.phaseRev = 'gen'; u.mode = 'gen'; u.depressAir = false;
        sim.setMode('generate'); return true;
      }
      if (op === 'pump') {
        if (!u.depressAir && !this._bypFlag('depress')) return '揚水始動前に水面押下げ給気が必要です';
        if (!u.adjustable && this.pumpStartMethod === 'sfc' && broken.sfc) return 'SFC 故障中 (同期始動へ切替または修理要)';
        if (u.adjustable && broken.dfim) return 'DFIM 可変速励磁 故障中';
        u.phaseRev = 'pump'; u.mode = 'pump';
        sim.setMode('pump'); return true;
      }
      if (op === 'condenser') {
        if (!u.depressAir && !this._bypFlag('depress')) return '調相運転には水面押下げ給気が必要です';
        u.mode = 'condenser'; return true;
      }
      if (op === 'stop') { u.mode = 'stop'; u.depressAir = false; return true; }
    }
    if ((m = /^dfim-(5|6)-(up|dn)$/.exec(name))) {
      var du = this.units[+m[1] - 1];
      if (du && du.adjustable) {
        du.dfimPumpSetMW = clamp(du.dfimPumpSetMW + (m[2] === 'up' ? 15 : -15), 240, 360);
        return true;
      }
    }
    if (name === 'start-sfc') { this.pumpStartMethod = 'sfc'; return true; }
    if (name === 'start-b2b') { this.pumpStartMethod = 'b2b'; return true; }

    // プラント全体運転・負荷遮断・復帰
    if (name === 'plant-gen') {
      this.units.forEach(function (u) { u.ivOpen = true; u.equalized = true; u.phaseRev = 'gen'; u.mode = 'gen'; u.depressAir = false; });
      sim.setUnitsOnline(6); sim.setMode('generate'); return true;
    }
    if (name === 'plant-pump') {
      this.units.forEach(function (u) { u.ivOpen = true; u.equalized = true; u.phaseRev = 'pump'; u.mode = 'pump'; u.depressAir = true; });
      sim.setAirAll(true); sim.setUnitsOnline(6); sim.setMode('pump'); return true;
    }
    if (name === 'plant-standby') {
      this.units.forEach(function (u) { u.mode = 'stop'; u.depressAir = false; });
      sim.setMode('standby'); return true;
    }
    if (name === 'load-rej') { sim.commandLoadRejection(4.0); return true; }
    if (name === 'resync') { sim.commandResync(); return true; }
    if (name === 'emer-trip') { sim.commandTrip(); this.units.forEach(function (u) { u.mode = 'stop'; }); return true; }

    // 共通補機 (OPU / CMP / CW / SUMP / EDG)
    if ((m = /^opu-(start|stop)-(1|2)$/.exec(name))) { aux.opu.pumps[+m[2] - 1].run = m[1] === 'start'; return true; }
    if ((m = /^cmp-(start|stop)-(1|2)$/.exec(name))) { aux.air.cmp[+m[2] - 1].run = m[1] === 'start'; return true; }
    if ((m = /^cw-(start|stop)-(1|2)$/.exec(name))) { aux.cw.pumps[+m[2] - 1].run = m[1] === 'start'; return true; }
    if (name === 'sump-auto') { aux.sump.auto = true; return true; }
    if (name === 'sump-man') { aux.sump.auto = false; return true; }
    if ((m = /^sump-(start|stop)-(1|2)$/.exec(name))) { aux.sump.auto = false; aux.sump.pumps[+m[2] - 1].run = m[1] === 'start'; return true; }
    if (name === 'edg-start') { aux.edg.run = true; return true; }
    if (name === 'edg-stop') { aux.edg.run = false; return true; }

    // 500kV GIS・AFC・時間帯電力単価・LOOP
    if ((m = /^line-(1|2)-(close|open)$/.exec(name))) {
      if (m[1] === '1') gr.line1Closed = m[2] === 'close';
      else gr.line2Closed = m[2] === 'close';
      return true;
    }
    if (name === 'afc-on') { gr.afcOn = true; sim.setGovernorAuto(true); return true; }
    if (name === 'afc-off') { gr.afcOn = false; sim.setGovernorAuto(false); return true; }
    if ((m = /^tariff-(peak|mid|offpeak)$/.exec(name))) { gr.tariff = m[1]; return true; }
    if (name === 'loop-lost') { gr.loopLost = true; pushMsg('外部送電系統喪失 (LOOP): ブラックスタートDG起動可'); return true; }
    if (name === 'loop-ok') { gr.loopLost = false; pushMsg('500kV 外部系統 復旧'); return true; }

    // 現場報告・作業依頼・偶発故障
    if ((m = /^work-req-(\d+)$/.exec(name))) return this._maint.workReq(+m[1], this.t, this.money);
    if ((m = /^rep-open-([a-z0-9_]+)$/.exec(name))) return this._maint.repOpen(m[1], this.t);
    if (name === 'mal-toggle') { this._maint.state.malfunctions = !this._maint.state.malfunctions; return true; }

    return false;
  };

  HydroBOP.prototype.serialize = function () {
    return JSON.stringify({
      ver: 1, plant: 'hydro', icId: this.icId,
      core: C.captureSimProps(this.sim, ['def', 'ic']),
      bop: {
        waterway: deepClone(this.waterway), units: deepClone(this.units),
        pumpStartMethod: this.pumpStartMethod, aux: deepClone(this.aux), grid: deepClone(this.grid),
        byp: deepClone(this.byp), maint: this._maint.serialize(), money: this._money.serialize(),
        alarmHist: this._hist.serialize()
      }
    });
  };

  HydroBOP.prototype.restore = function (jsonStr) {
    var obj = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    if (!obj || !obj.core || !obj.bop) return false;
    C.restoreSimProps(this.sim, obj.core, ['def', 'ic']);
    var b = obj.bop;
    this.waterway = deepClone(b.waterway); this.units = deepClone(b.units);
    this.pumpStartMethod = b.pumpStartMethod; this.aux = deepClone(b.aux); this.grid = deepClone(b.grid);
    Object.assign(this.byp, deepClone(b.byp));
    this._maint.restore(b.maint);
    this._money.restore(b.money);
    this._hist.restore(b.alarmHist, this.sim.t);
    this.broken = this._maint.state.broken;
    this.reports = this._maint.state.reports;
    this.t = this.sim.t;
    return true;
  };

  HydroBOP.prototype.getState = function () {
    var st = this.sim.getState();
    var alms = this.collectAlarms(st);
    return {
      t: this.t, icId: this.icId, core: st,
      waterway: this.waterway, units: this.units, pumpStartMethod: this.pumpStartMethod,
      aux: this.aux, grid: this.grid,
      byp: this.byp, broken: this._maint.state.broken, reports: this._maint.state.reports,
      money: this._money.state, alarms: alms, alarmHist: this._hist.alarmHist,
      malfunctions: this._maint.state.malfunctions,
      snapshots: this._hist.getSnapSummaries(),
      msgs: this._maint.state.msgs.slice(-8)
    };
  };

  var api = {
    PLANT_ID: 'hydro',
    HydroBOP: HydroBOP,
    EQUIP: EQUIP,
    REPAIR_LIST: REPAIR_LIST,
    REPAIR_T: REPAIR_T,
    BYP_DEF: BYP_DEF,
    ALARM_DEF: ALARM_DEF,
    UNIT_SPECS: UNIT_SPECS,
    TARIFF_KYEN: TARIFF_KYEN,
    RATED_RPM: RATED_RPM,
    GRID_HZ: GRID_HZ
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.HydroBOP = api;
})(typeof window !== 'undefined' ? window : globalThis);
