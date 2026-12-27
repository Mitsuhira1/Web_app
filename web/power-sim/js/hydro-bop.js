/*
 * power-sim / 10号機 揚水式水力 奥多々良木型 1,932MW (6台: 定速4台×303MW + 可変速DFIM 2台×360MW)
 * 拡張 BOP・上下調整池/取水口除塵/サージタンク質量振動/入口弁均圧・定速4台/可変速2台(揚水AFC)・
 * 圧油装置OPU/圧縮空気/地下発電所排水サンプ/冷却水・500kV GIS開閉所/時間帯別揚水裁定収支 エンジン (js/hydro-bop.js)
 * どの台が運転中か・弁の位置・保護停止は js/plants/engine-hydro.js が持ち、ここの units はそれを写す(2026-12-23)。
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
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)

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
    { k: 'surge',   ja: '水撃・サージ 保護',   sub: 'サージ ±15 m 超 起動阻止', en: 'WATER HAMMER',    subEn: 'SURGE > 15m BLK' },
    { k: 'presseq', ja: '入口弁 均圧 保護', sub: 'BYP 均圧完了後 IV開', en: 'IV EQUALIZE BLK', subEn: 'BYP BEFORE IV' },
    { k: 'depress', ja: '水面押下げ 給気許諾', sub: '揚水始動前 給気完了',    en: 'TAILWATER AIR',   subEn: 'DEPRESS BEFORE PUMP' },
    { k: 'brgt',    ja: '軸受高温 保護トリップ', sub: 'スラスト軸受 > 85℃',   en: 'BEARING HI TEMP', subEn: 'THRUST > 85C' },
    { k: 'opulo',   ja: '圧油圧低 保護停止',   sub: 'OPU < 2.8 MPa',          en: 'OPU LOW PRESS',   subEn: 'OPU < 2.8 MPa' },
    { k: 'airlo',   ja: '圧縮空気圧低 始動阻止', sub: '空気槽 < 0.50 MPa',     en: 'AIR PRESS LO',    subEn: 'AIR < 0.50 MPa' },
    { k: 'sync',    ja: '同期投入・相回転 保護', sub: '回転方向・位相一致',    en: 'SYNC / PHASE DS', subEn: 'DIR & PHASE' },
    { k: 'cav',     ja: 'キャビテーション/ラフ域', sub: '振動 規定値超過 停止', en: 'CAVITATION PROT', subEn: 'VIBRATION HI' },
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
        ivOpen: true, ivMove: false,
        bypOpen: false, bypMove: false,
        equalized: true,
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
    this.syncUnits();
  }

  HydroBOP.prototype._bypFlag = function (k) { return this._byp.isBypassed(k); };

  // 補機の故障: 2 台のうち運転中の 1 台(両方 運転中なら 2 号)が止まり、直るまで起動できない。残りの 1 台は普通に働く
  HydroBOP.prototype._auxList = function (eq) { var a = this.aux; return { opu: a.opu.pumps, cmp: a.air.cmp, cw: a.cw.pumps, sump: a.sump.pumps }[eq] || null; };
  HydroBOP.prototype._auxBad = function () {
    var broken = this._maint.state.broken, self = this;
    ['opu', 'cmp', 'cw', 'sump'].forEach(function (eq) {
      var L = self._auxList(eq), any = L.some(function (p) { return p.bad; });
      if (broken[eq] && !any) { var i = L[1].run || !L[0].run ? 1 : 0; L[i].bad = true; L[i].run = false; }
      if (!broken[eq] && any) L.forEach(function (p) { p.bad = false; });
      L.forEach(function (p) { if (p.bad) p.run = false; });
    });
  };
  // 補機の電気: 500kV 系統(1 回線以上)か、非常用 EDG
  HydroBOP.prototype.auxPower = function () { var g = this.grid; return ((g.line1Closed || g.line2Closed) && !g.loopLost) || this.aux.edg.brk; };
  // 実際に回っている台数(電気が無ければ 0。電気が戻ると、運転にしてあった物が自動で回り出す)
  HydroBOP.prototype._auxOn = function (L) { var f = this._auxP == null ? +this.auxPower() : this._auxP; return L.reduce(function (n, p) { return n + (p.bad ? 0 : RF(p, 'run')); }, 0) * f; };   // _auxP: 停電・復電で回転が落ちる・上がる途中 (0〜1)
  // 台の状態を計算の中(sim)から写す: 運転中の台・入口弁とバイパス弁の位置
  HydroBOP.prototype.syncUnits = function () {
    var sim = this.sim, on = sim.mode !== 'standby' || sim.synchronized, m = sim.mode === 'pump' ? 'pump' : 'gen';
    this.units.forEach(function (u, i) {
      var was = u.mode, run = on && !!sim.uRun[i];
      u.mode = run ? m : (was === 'condenser' ? 'condenser' : 'stop');
      if (run) u.phaseRev = m;
      if (run && was !== m && m === 'pump') u.depressAir = true;          // 揚水の起動: 水面を押し下げる
      if (!run && (was === 'gen' || was === 'pump')) u.depressAir = false; // 止まった台の給気は切る
      if (run && m === 'gen') u.depressAir = false;
      ['iv', 'byp'].forEach(function (v) {
        var g = sim.pvGo(v + u.id), pos = sim.pvPos(v + u.id);
        u[v + 'Open'] = (g != null ? g : pos) > 0.5; u[v + 'Move'] = g != null;
      });
      u.equalized = sim.pvPos('byp' + u.id) >= 0.99 || sim.pvPos('iv' + u.id) > 0.5;
    });
  };
  // 揚水を起動できない理由(無ければ null)。主操作盤の「揚水 起動」も 6台機の「揚」も同じ条件
  HydroBOP.prototype.pumpBlock = function (ks) {
    var broken = this._maint.state.broken, self = this, need = ks || this.sim.uRun.map(function (b, i) { return b ? i : -1; }).filter(function (i) { return i >= 0; });
    if (this.pumpStartMethod === 'sfc' && broken.sfc && need.some(function (i) { return !self.units[i].adjustable; })) return 'SFC 故障中 (同期始動へ切替または修理要)';
    if (broken.dfim && need.some(function (i) { return self.units[i].adjustable; })) return 'DFIM 可変速励磁 故障中';
    if (this.aux.air.pressMPa < 0.50 && !this._bypFlag('airlo')) return '圧縮空気圧低 (<0.50 MPa)';
    return null;
  };

  HydroBOP.prototype.injectMalfunction = function (eq, msg) {
    this._maint.reportFault(eq, msg || '機器故障', this.t);
    this._auxBad();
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

    // 1. 保護の使用・除外、サージの阻止、可変速の指令、取水ゲート、自然流入/洪水吐をコアへ
    this._auxBad();
    var pw = +this.auxPower(); this._auxP = this._auxP == null ? pw : clamp(this._auxP + clamp(pw - this._auxP, -dt / 6, dt / 4), 0, 1);
    sim.prot = { overspd: !this._bypFlag('overspd'), sync: !this._bypFlag('sync'), cav: !this._bypFlag('cav') };
    sim.loadHold = Math.abs(ww.surgeLevelM) > 15 && !this._bypFlag('surge');
    sim.gateCmd = ww.intakeOpen ? 1 : 0;
    this.units.forEach(function (u) { if (u.adjustable) sim.dfimSet[u.id - 5] = broken.dfim ? 310 : u.dfimPumpSetMW; });   // DFIM が故障すると定速と同じ(すべり 0)

    // 自然流入 & 洪水吐放流 (上部調整池の収支へ。発電所の外から入る・外へ出る水なので合計も変わる)
    var USABLE = sim.def.usableVolumeM3, upF = sim.upperVolumeM3 / USABLE;
    if (ww.spillwayAuto) ww.spillwayPct = clamp((upF - 1.0) * 100 / 0.015, 0, 100);   // 満水を超えると開き始め、101.5 % で全開
    // 流入と洪水吐のゲートは、決めた値へ少しずつ動く (ゲートは 1 秒に 1 %)
    if (ww.inflowSet != null) ww.inflowM3s += clamp(ww.inflowSet - ww.inflowM3s, -0.5 * dt, 0.5 * dt);
    if (ww.spillwayAuto) ww.spillSet = null;
    if (!ww.spillwayAuto && ww.spillSet != null) ww.spillwayPct += clamp(ww.spillSet - ww.spillwayPct, -dt, dt);
    var spillM3s = ww.spillwayPct * 2.5 * clamp(upF / 0.02, 0, 1);
    var dUp = Math.max((ww.inflowM3s - spillM3s) * dt, -sim.upperVolumeM3);
    sim.upperVolumeM3 += dUp; sim.totalVolumeM3 += dUp;

    // 2. コアエンジン step
    var st = sim.step(dtReal, timeScale);
    this.t = st.t;
    this.syncUnits();
    this._coreEvents();
    var activeUnits = st.mode !== 'standby' ? st.unitsOnline : 0;

    // 3. 取水口除塵・サージタンク2次質量振動・3条水圧鉄管
    if (ww.rackCleanTimer > 0) {
      ww.rackCleanTimer = Math.max(0, ww.rackCleanTimer - dt);
      ww.trashRackDpKPa = clamp(relax(ww.trashRackDpKPa, 1.4, dt, 10), 0.5, 25);
    } else if (Math.abs(st.flowM3s) > 40) {
      ww.trashRackDpKPa = clamp(ww.trashRackDpKPa + Math.abs(st.flowM3s) * 0.0012 * hr, 1.2, 25);
    }

    // 上部サージタンク質量振動 (自然周期 ~80秒, 減衰比 ~0.18)
    // 流量の変わった分だけ水面が動く。定格の全流量(594 m³/s)を遮断した時に約 ±20 m
    var dFlow = (st.flowM3s - ww.prevFlowM3s) / Math.max(dt, 1e-3);
    ww.prevFlowM3s = st.flowM3s;
    var wn = 2 * Math.PI / 80; // rad/s
    var zeta = 0.22;
    var accel = -2 * zeta * wn * ww.surgeVelMs - wn * wn * ww.surgeLevelM - dFlow * 0.0037;
    ww.surgeVelMs = clamp(ww.surgeVelMs + accel * dt, -5, 5);
    ww.surgeLevelM = clamp(ww.surgeLevelM + ww.surgeVelMs * dt, -26, 26);

    var pipeArea = Math.PI * 2.45 * 2.45;
    ww.penstocks.forEach(function (ps, idx) {
      var qLine = st.flowM3s * ((st.unitShare[idx * 2] || 0) + (st.unitShare[idx * 2 + 1] || 0));
      ps.velMs = Math.abs(qLine) / pipeArea;
      ps.pressMPa = clamp((st.netHeadM + st.surgeHeadM + ww.surgeLevelM * 0.6) * 998 * 9.80665 / 1e6, 0, 7.5);
    });

    // 4. 地下発電所 共通補機 (OPU / 圧縮空気 / 冷却水 / 地下排水サンプ / EDG)
    var opuOn = this._auxOn(aux.opu.pumps);
    var opuLoad = activeUnits > 0 ? 0.12 : 0.03;
    var opuTgt = opuOn >= 1 ? 3.92 + 0.18 * Math.min(1, opuOn - 1) : 1.5 + 2.42 * opuOn;
    aux.opu.pressMPa = clamp(relax(aux.opu.pressMPa, opuTgt - opuLoad * Math.max(0, 1 - opuOn), dt, opuOn > 0.5 ? 22 : 65), 1.0, 4.5);
    if (aux.opu.pressMPa < 2.8 && activeUnits > 0 && !st.stopping && !this._bypFlag('opulo')) {
      sim.commandTrip('圧油圧 低'); this.syncUnits();
      this._maint.pushMsg('圧油装置 OPU 圧低 (<2.8 MPa): 全機保護トリップ', this.t);
    }

    var cmpOn = this._auxOn(aux.air.cmp);
    // 押下げ空気を消費するのは始動中・調相運転中のみ。揚水で呼水が済むと(約30 s)給気は止まる
    var airUse = this.units.filter(function (u) {
      return u.depressAir && !(u.mode === 'pump' && (u.pumpT || 0) > 30);
    }).length * 0.04;
    aux.air.pressMPa = clamp(relax(aux.air.pressMPa, 0.25 + (0.49 - airUse) * Math.min(1, cmpOn), dt, cmpOn > 0.5 ? 25 : 80), 0.15, 0.85);

    var cwOn = this._auxOn(aux.cw.pumps);
    aux.cw.tempC = clamp(relax(aux.cw.tempC, cwOn > 0.02 ? Math.min(52, 19 + (activeUnits / 6) * 8 / cwOn) : 52, dt, 40), 14, 70);

    // 地下発電所 湧水排水サンプ
    var seepRate = (1.6 + activeUnits * 0.45) * hr;
    if (aux.sump.auto) {
      if (aux.sump.levelPct > 65) aux.sump.pumps[0].run = true;
      else if (aux.sump.levelPct < 25) aux.sump.pumps[0].run = false;
      if (aux.sump.levelPct > 80) aux.sump.pumps[1].run = true;
      else if (aux.sump.levelPct < 35) aux.sump.pumps[1].run = false;
    }
    var sumpOn = this._auxOn(aux.sump.pumps);
    aux.sump.levelPct = clamp(aux.sump.levelPct + seepRate - sumpOn * 14 * hr, 5, 100);
    if (aux.sump.levelPct > 90 && activeUnits > 0 && !st.stopping && !this._bypFlag('sump')) {
      sim.commandTrip('地下サンプ 浸水', true); this.syncUnits();
      this._maint.pushMsg('地下サンプ水位高 (>90%): 浸水防止保護停止', this.t);
    }

    // ブラックスタート EDG
    if (aux.edg.run) {
      aux.edg.rpm = clamp(aux.edg.rpm + dt * 150, 0, 1200);
      aux.edg.brk = aux.edg.rpm >= 1170;
      aux.edg.loadPct = aux.edg.brk ? relax(aux.edg.loadPct, gr.loopLost ? 55 : 10, dt, 1.5) : 0;
    } else {
      aux.edg.rpm = Math.max(0, aux.edg.rpm - dt * 180);
      aux.edg.brk = false; aux.edg.loadPct = Math.max(0, aux.edg.loadPct - 20 * dt);
    }

    // 5. 6台ユニット個別熱・軸受・DFIM 可変速計算
    var brgTrip = false;
    this.units.forEach(function (u) {
      var running = u.mode !== 'stop';
      u.pumpT = u.mode === 'pump' ? (u.pumpT || 0) + dt : 0;
      u.brakeOn = !running && st.speedRpm < 90;
      u.sealWaterLpm = clamp(relax(u.sealWaterLpm, running ? 45 * Math.min(1, cwOn) : 0, dt, 2), 0, 45);
      var brgTgt = running ? (aux.cw.tempC + 32 + 38 * Math.max(0, 1 - cwOn) + (broken.brg && u.id === 1 ? 24 : 0)) : 26;
      u.thrustBrgC = clamp(relax(u.thrustBrgC, brgTgt, dt, 35), 18, 110);
      u.guideBrgC = clamp(relax(u.guideBrgC, brgTgt - 6, dt, 35), 18, 105);
      if (u.thrustBrgC > 85 && running) brgTrip = true;
      if (u.adjustable && u.mode === 'pump' && !broken.dfim) {
        // 可変速 DFIM 揚水入力調整: 回転のすべりで 240〜360 MW を連続に調整 (入力・流量は engine-hydro.js の dfimMW)
        var slipTgt = clamp((Math.pow(u.dfimPumpSetMW / 310, 1 / 3) - 1) * 100, -8.0, 8.0);   // 入力は回転の約 3 乗
        u.dfimSlipPct = clamp(relax(u.dfimSlipPct, slipTgt, dt, 6), -8.0, 8.0);
      } else {
        u.dfimSlipPct = relax(u.dfimSlipPct, 0, dt, 6);
      }
    });
    if (brgTrip && !st.stopping && !this._bypFlag('brgt')) {
      sim.commandTrip('軸受 高温'); this.syncUnits();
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
    this._maint.valves(this.sim, this.t);
    this._maint.step(dt, this.t);
    var alms = this.collectAlarms(st);
    this._hist.recordAlarms(this.t, alms);
    this._hist.maybeSnapshot(this.t, function () { return self.serialize(); });

    return this.getState();
  };

  // 計算の中の出来事のうち、運転員に知らせる物をメッセージへ(振動の増大・保護停止・水が来ない・越流など)
  var EV_MSG = { VIB: 1, COVER_FAIL: 2, UPPER_HH: 2, UPPER_LL: 2, LOWER_LL: 2, NO_WATER: 1, OVERSPD_TRIP: 2, VIB_TRIP: 2, SYNC_NG: 2, AIR_TRIP: 1, UNIT_TRIP: 2, OVERTOP: 2, DAM_BREACH: 2 };
  HydroBOP.prototype._coreEvents = function () {
    var ev = this.sim.events, self = this, from = this._evT == null ? -1 : this._evT, last = from;
    ev.forEach(function (e) { if (e.t > from && EV_MSG[e.type]) { self._maint.pushMsg(e.msg, e.t); self._hist.alarmHist.unshift({ t: e.t, tag: e.type, msg: e.msg, lv: EV_MSG[e.type] }); } if (e.t > last) last = e.t; });
    this._evT = last;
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
      st.tripCause ? 2 : 0   // 保護停止・緊急停止。次に起動するまで
    ];
    return ALARM_DEF.map(function (d, i) { return { id: d.id, ja: d.ja, en: d.en, lv: lvs[i] }; });
  };

  HydroBOP.prototype._auxCmd = function (eq, i, on) {
    var p = this._auxList(eq)[i];
    if (on && p.bad) return EQUIP[eq] + ' ' + (i + 1) + '号 故障中 (修理要)';
    p.run = on; return true;
  };
  HydroBOP.prototype._why = function () { var e = this.sim.events[this.sim.events.length - 1]; return e && e.type === 'IL_FAIL' ? e.msg : '起動できません'; };
  // 待機中なら その台だけを選んで起動、運転中なら その台を足す
  HydroBOP.prototype._startUnits = function (ks, mode) {
    var sim = this.sim, k;
    if (sim.mode === 'standby') {
      var keep = sim.uRun.slice(); for (k = 0; k < 6; k++) sim.uRun[k] = ks.indexOf(k) >= 0; sim._uCount();
      if (!sim.setMode(mode)) { sim.uRun = keep; sim._uCount(); return this._why(); }
    } else {
      if (sim.mode !== mode) return mode === 'pump' ? '発電中です。停止してから揚水にしてください' : '揚水中です。停止してから発電にしてください';
      ks.forEach(function (i) { sim.setUnit(i, true); });
    }
    this.syncUnits(); return true;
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
    if (name === 'spill-up') { ww.spillSet = clamp((ww.spillwayAuto || ww.spillSet == null ? ww.spillwayPct : ww.spillSet) + 10, 0, 100); ww.spillwayAuto = false; return true; }
    if (name === 'spill-dn') { ww.spillSet = clamp((ww.spillwayAuto || ww.spillSet == null ? ww.spillwayPct : ww.spillSet) - 10, 0, 100); ww.spillwayAuto = false; return true; }
    if ((m = /^inflow-(\d+)$/.exec(name))) { ww.inflowSet = clamp(+m[1], 0, 80); return true; }

    // 個別ユニット操作 (均圧弁 BYP / 球形入口弁 IV / 給気 / モード / DFIM 揚水調整)
    if ((m = /^unit-(\d)-(byp-open|byp-close|iv-open|iv-close|air-on|air-off|gen|pump|condenser|stop)$/.exec(name))) {
      var u = this.units[+m[1] - 1];
      if (!u) return false;
      var op = m[2];
      var kI = u.id - 1, vres = function (w) { self.syncUnits(); return typeof w === 'string' ? w : true; };
      if (op === 'byp-open') return vres(sim.valveCmd('byp' + u.id, true));
      if (op === 'byp-close') return vres(sim.valveCmd('byp' + u.id, false));
      if (op === 'iv-open') {
        if (aux.opu.pressMPa < 3.0 && !this._bypFlag('opulo')) return '圧油装置 OPU 圧力不足 (<3.0 MPa)';
        if (sim.pvPos('iv' + u.id) < 0.5 && sim.pvPos('byp' + u.id) < 0.99 && !this._bypFlag('presseq')) return 'バイパス均圧弁(BYP)で均圧完了後に入口弁を開けてください';
        var why = sim.valveCmd('iv' + u.id, true);
        if (typeof why === 'string' && this._bypFlag('presseq') && sim.pvPos('dg' + u.id) >= 0.99) { sim.pv['iv' + u.id].t = 1; why = null; }   // 均圧のインターロックを除外
        if (typeof why !== 'string') aux.opu.pressMPa = Math.max(2.5, aux.opu.pressMPa - 0.12);
        return vres(why);
      }
      if (op === 'iv-close') { sim.ivSeq[kI] = ''; return vres(sim.valveCmd('iv' + u.id, false)); }
      if (op === 'air-on') {
        if (aux.air.pressMPa < 0.50 && !this._bypFlag('airlo')) return '圧縮空気圧低 (<0.50 MPa)';
        u.depressAir = true; sim.setAir(u.penstock - 1, true); return true;
      }
      if (op === 'air-off') { u.depressAir = false; return true; }
      if (op === 'gen' || op === 'pump') {
        var md = op === 'gen' ? 'generate' : 'pump';
        if (!u.ivOpen || u.ivMove) return '入口弁(IV)を開けてください';
        if (op === 'pump') {
          if (!u.depressAir && !this._bypFlag('depress')) return '揚水始動前に水面押下げ給気が必要です';
          var pb = this.pumpBlock([kI]); if (pb) return pb;
        }
        if (sim._uBad(kI)) return u.id + '号 保護トリップ中';
        return this._startUnits([kI], md);
      }
      if (op === 'condenser') {
        if (u.mode === 'gen' || u.mode === 'pump') return '停止してから調相にしてください';
        if (!u.depressAir && !this._bypFlag('depress')) return '調相運転には水面押下げ給気が必要です';
        u.mode = 'condenser'; return true;
      }
      if (op === 'stop') {
        if (u.mode === 'condenser') { u.mode = 'stop'; u.depressAir = false; return true; }
        if (u.mode === 'stop') { u.depressAir = false; return true; }
        if (sim.isolated) sim.setMode('standby'); else sim.setUnit(kI, false);
        this.syncUnits(); return true;
      }
    }
    // 主操作盤の 1 系統(2 台)ごとの操作
    if ((m = /^grp-([123])-(gen|pump|stop|air-on|air-off|iv-open|iv-close)$/.exec(name))) {
      var gi = +m[1] - 1, ga = gi * 2, gb = ga + 1, go = m[2];
      if (go === 'iv-open' || go === 'iv-close') {
        if (go === 'iv-open' && aux.opu.pressMPa < 3.0 && !this._bypFlag('opulo')) return '圧油装置 OPU 圧力不足 (<3.0 MPa)';
        sim.sysValve(gi, go === 'iv-open'); this.syncUnits(); return true;
      }
      if (go === 'air-on') {
        if (aux.air.pressMPa < 0.50 && !this._bypFlag('airlo')) return '圧縮空気圧低 (<0.50 MPa)';
        sim.setAir(gi, true); return true;
      }
      if (go === 'air-off') { sim.setAir(gi, false); return true; }
      if (go === 'stop') {
        if (sim.mode === 'standby') return true;
        if (sim.isolated) sim.setMode('standby');
        else if (sim.uRun[gb]) sim.setUnit(gb, false); else if (sim.uRun[ga]) sim.setUnit(ga, false);
        this.syncUnits(); return true;
      }
      if (sim.isolated || !sim.airOn[gi]) return true;
      if (!(sim.pvPos('iv' + (ga + 1)) > 0.99 && sim.pvPos('iv' + (gb + 1)) > 0.99)) return '入口弁(IV)を開けてください';
      var gm = go === 'gen' ? 'generate' : 'pump', add = !sim.uRun[ga] && !sim._uBad(ga) ? [ga] : (!sim.uRun[gb] && !sim._uBad(gb) ? [gb] : []);
      if (go === 'pump') { var why2 = this.pumpBlock(sim.mode === 'pump' ? add : null); if (why2) return why2; }
      if (sim.mode === 'standby') { // 運転台数(22-02)で選んである台が起動する
        if (!sim.unitsOnline) sim.setUnit(ga, true);
        if (!sim.setMode(gm)) return this._why();
        this.syncUnits(); return true;
      }
      if (sim.mode !== gm) return true;
      if (add.length) sim.setUnit(add[0], true);
      this.syncUnits(); return true;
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
    if (name === 'plant-gen' || name === 'plant-pump') {
      var pm = name === 'plant-gen' ? 'generate' : 'pump', all = [0, 1, 2, 3, 4, 5].filter(function (i) { return !sim._uBad(i); });
      if (this.units.some(function (u, i) { return all.indexOf(i) >= 0 && (!u.ivOpen || u.ivMove); })) return '入口弁(IV)を開けてください';
      if (pm === 'pump') { sim.setAirAll(true); var pw = this.pumpBlock(all); if (pw) return pw; }
      return this._startUnits(all, pm);
    }
    if (name === 'plant-standby') { sim.setMode('standby'); this.units.forEach(function (u) { if (u.mode === 'condenser') u.mode = 'stop'; u.depressAir = false; }); this.syncUnits(); return true; }
    if (name === 'load-rej') { sim.commandLoadRejection(4.0); return true; }
    if (name === 'resync') { return sim.commandResync() || this._why(); }
    if (name === 'emer-trip') { sim.commandTrip('全機 緊急停止', true); this.syncUnits(); pushMsg('全機 緊急停止'); return true; }

    // 共通補機 (OPU / CMP / CW / SUMP / EDG)
    if ((m = /^opu-(start|stop)-(1|2)$/.exec(name))) { return this._auxCmd('opu', +m[2] - 1, m[1] === 'start'); }
    if ((m = /^cmp-(start|stop)-(1|2)$/.exec(name))) { return this._auxCmd('cmp', +m[2] - 1, m[1] === 'start'); }
    if ((m = /^cw-(start|stop)-(1|2)$/.exec(name))) { return this._auxCmd('cw', +m[2] - 1, m[1] === 'start'); }
    if (name === 'sump-auto') { aux.sump.auto = true; return true; }
    if (name === 'sump-man') { aux.sump.auto = false; return true; }
    if ((m = /^sump-(start|stop)-(1|2)$/.exec(name))) { aux.sump.auto = false; return this._auxCmd('sump', +m[2] - 1, m[1] === 'start'); }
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
    this.t = this.sim.t; this._evT = this.t;
    if (!obj.core.uRun) { for (var i = 0; i < 6; i++) this.sim.uRun[i] = i < this.sim.unitsOnline; }   // 2026-12-23 より前の保存
    this.syncUnits();
    return true;
  };

  HydroBOP.prototype.getState = function () {
    var st = this.sim.getState();
    var alms = this.collectAlarms(st);
    return {
      t: this.t, icId: this.icId, core: st,
      waterway: this.waterway, units: this.units, pumpStartMethod: this.pumpStartMethod,
      aux: this.aux, auxPower: this.auxPower(), grid: this.grid,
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
