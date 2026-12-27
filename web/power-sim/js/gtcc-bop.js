/*
 * power-sim / 9号機 GTCC M701JAC 1650℃級 1×1 一軸型コンバインドサイクル (840MW級)
 * 拡張 BOP・吸気フィルタ/フォギング/着氷防止/圧縮機洗浄・燃料ガス加熱/DLN予混合燃焼/TCA動翼冷却/EOH・
 * 3圧再熱HRSG(HP/IP/LP)/SCR脱硝/煙突ダンパ・SSSクラッチ/ST/復水器・SFC/CCW/ブラックスタートDG エンジン (js/gtcc-bop.js)
 * 既存の js/plants/engine-gtcc.js (PowerPlantSimGTCC) を変更せず外側から連動させる本番バックエンド。
 *
 * 実機根拠:
 *  - 三菱重工 M701JAC 1650℃級ガスタービン (圧力比25, 空冷燃焼器+TCA動翼冷却空気冷却器, DLN予混合低NOx)
 *  - 3圧再熱式排熱回収ボイラ (HRSG: HP 16.1MPa / IP 3.1MPa / LP 0.51MPa, SCR脱硝 NOx<=10ppm, 煙突保温ダンパ)
 *  - 一軸構成 SSS (Synchro-Self-Shifting) クラッチ, SFC 静止形起動装置, 復水脱気型復水器
 *
 * 依存: js/bop-common.js (PPBopCommon)
 * ブラウザ (window.GtccBOP) と Node (module.exports) 両対応。
 */
(function (global) {
  'use strict';
  /* 起動・停止の途中の割合 0〜1 (js/drive.js)。流量・熱は「運転 ? 量 : 0」でなく、これを掛ける (一瞬で変わらない) */
  function RF(o, k) { var D = globalThis.PPDrive; return D && D.f ? D.f(o, k) : +(o[k] || 0); }
  function RFN(a, w) { return a.reduce(function (n, x, i) { return n + RF(x, 'run') * (w ? w(x, i) : 1); }, 0); }   // 台数の代わり。w は 1 台ごとの重み (弁の開度など)

  var C = global.PPBopCommon || (typeof require === 'function' ? require('./bop-common.js') : null);
  if (!C) throw new Error('gtcc-bop.js requires bop-common.js (PPBopCommon)');
  var clamp = C.clamp, relax = C.relax, deepClone = C.deepClone;

  var F_STEAM_TPH = 615;  // 3圧合計定格蒸気流量 [t/h] (HP ~465 + IP ~95 + LP ~55 t/h)
  var RATED_RPM = 3000;   // 2極同期機 50 Hz
  var GRID_HZ = 50.0;

  var EQUIP = {
    inletf: '吸気フィルタ装置',
    tca:    '冷却空気冷却器 TCA',
    fgh:    '燃料ガス加熱器',
    dln:    'DLN 燃焼器ノズル',
    sfc:    '静止形起動装置 SFC',
    bfp:    'HRSG 給水ポンプ',
    cep:    '復水ポンプ CEP',
    scr:    'HRSG 脱硝 SCR',
    sss:    'SSS クラッチ',
    vp:     '復水器 真空ポンプ',
    ccw:    '閉回路冷却水 CCW',
    gen:    '発電機',
    brg:    '蒸気タービン 軸受・低圧翼'
  };
  var REPAIR_LIST = ['inletf', 'tca', 'fgh', 'dln', 'sfc', 'bfp', 'cep', 'scr', 'sss', 'vp', 'ccw', 'gen', 'brg'];
  var REPAIR_T = {
    inletf: 1800, tca: 3000, fgh: 2400, dln: 4200, sfc: 2400, bfp: 2400,
    cep: 1800, scr: 2400, sss: 3600, vp: 1800, ccw: 1800, gen: 6000, brg: 7200
  };
  var FAULT_POOL = [
    { eq: 'inletf', msg: '吸気フィルタ パルス清掃弁不良 (差圧上昇)' },
    { eq: 'tca',    msg: 'TCA 冷却空気冷却器 伝熱低下 (動翼温度上昇)' },
    { eq: 'fgh',    msg: '燃料ガス性能加熱器 温水弁不調' },
    { eq: 'dln',    msg: 'DLN 燃焼振動上昇 (パイロット比偏り)' },
    { eq: 'bfp',    msg: 'HRSG 給水ポンプ 吐出圧低下' },
    { eq: 'cep',    msg: '復水ポンプ シール水異常' },
    { eq: 'scr',    msg: 'HRSG 脱硝 NH3 気化器不調' },
    { eq: 'vp',     msg: '真空ポンプ 抽気低下' },
    { eq: 'ccw',    msg: '閉回路冷却水 CCW ポンプ トリップ' }
  ];

  var BYP_DEF = [
    { k: 'gttrip',  ja: 'GT 自動保護トリップ', sub: 'TIT/排気温度・過速度', en: 'GT AUTO TRIP',   subEn: 'TIT·EXH·OVERSPD' },
    { k: 'sttrip',  ja: 'ST 自動保護トリップ', sub: '真空低・振動・油圧',   en: 'ST AUTO TRIP',   subEn: 'VAC·VIB·OIL' },
    { k: 'purge',   ja: 'HRSG パージ 許諾',    sub: '点火前 煙道換気完了',  en: 'HRSG PURGE',     subEn: 'PRE-IGN PURGE' },
    { k: 'titlim',  ja: 'TIT/動翼温度 保護',   sub: '1段動翼 > 945℃',      en: 'BLADE HI TEMP',  subEn: 'METAL > 945C' },
    { k: 'surge',   ja: '圧縮機サージ 保護',   sub: '低速抽気弁・サージ余裕', en: 'COMP SURGE',     subEn: 'BLEED·MARGIN' },
    { k: 'dln',     ja: 'DLN 燃焼振動/LBO',    sub: '低負荷予混合 失火保護', en: 'DLN DYN / LBO',  subEn: 'COMBUSTION STAB' },
    { k: 'hrsglvl', ja: 'HRSG ドラム水位保護', sub: 'HP/IP/LP 水位異常',    en: 'HRSG LVL PROT',  subEn: 'HP·IP·LP DRUM' },
    { k: 'vactrip', ja: '真空低 トリップ',     sub: '復水器真空 低',        en: 'LOW VAC TRIP',   subEn: 'COND VAC LO' },
    { k: 'sss',     ja: 'SSS クラッチ 保護',   sub: '速度不一致 結合阻止',  en: 'SSS CLUTCH BLK', subEn: 'SPD MATCH' },
    { k: 'sync',    ja: '同期投入 阻止',       sub: '回転数・位相差 過大',  en: 'SYNC CHECK BLK', subEn: 'SPD·PHASE' },
    { k: 'lube',    ja: '潤滑油・リフト油保護', sub: '軸受油圧 喪失',       en: 'LUBE/LIFT OIL',  subEn: 'OIL PRESS LO' },
    { k: 'scr',     ja: '排ガス NOx 保護',     sub: '煙突 NOx > 10 ppm',   en: 'SCR NOX LIMIT',  subEn: 'STACK > 10PPM' }
  ];

  var ALARM_DEF = [
    { id: 'TIT_BLD_HI', ja: 'TIT/1段動翼 高温',   en: 'TIT / BLADE HI' },
    { id: 'EXH_T_HI',   ja: 'GT 排気温度 高',     en: 'GT EXH TEMP HI' },
    { id: 'INLET_DP',   ja: '吸気フィルタ 差圧高', en: 'INLET DP HI' },
    { id: 'SURGE_WARN', ja: '圧縮機 サージ接近',  en: 'COMP SURGE WARN' },
    { id: 'DLN_DYN',    ja: 'DLN 燃焼振動/LBO',   en: 'DLN DYNAMICS' },
    { id: 'TCA_HI',     ja: 'TCA 冷却空気 高温',  en: 'TCA AIR HI' },
    { id: 'HP_LVL_ABN', ja: 'HRSG HP水位 異常',   en: 'HRSG HP LVL' },
    { id: 'IPLP_LVL',   ja: 'HRSG IP/LP水位 異常', en: 'HRSG IP/LP LVL' },
    { id: 'SCR_NOX_CO', ja: '煙突 NOx / CO 高',   en: 'STACK NOX / CO' },
    { id: 'SSS_ST_ABN', ja: 'SSSクラッチ/ST 異常', en: 'SSS / ST ABN' },
    { id: 'VAC_LO',     ja: '復水器真空 低',      en: 'COND VAC LO' },
    { id: 'FW_CEP_LO',  ja: '給復水・水質 異常',  en: 'FW / COND CHEM' },
    { id: 'CCW_OIL',    ja: 'CCW / 潤滑油 異常',  en: 'CCW / OIL ABN' },
    { id: 'BUS_LOOP',   ja: '非常用電源 / LOOP',  en: 'AUX BUS / LOOP' },
    { id: 'ST_TRIP',    ja: 'ST トリップ',        en: 'ST TRIP' },
    { id: 'GT_TRIP',    ja: 'GT トリップ',        en: 'GT TRIP' }
  ];

  function GtccBOP(sim, icId, opts) {
    opts = opts || {};
    this.sim = sim;
    this.icId = icId || (sim.ic && sim.ic.id) || 'rated';
    var cold = this.icId === 'cold';
    var rated = this.icId === 'rated';

    this.t = 0;
    var st0 = sim.getState();

    this._maint = C.createMaint({
      equip: EQUIP, repairT: REPAIR_T, faultPool: FAULT_POOL,
      malfunctions: opts.malfunctions === true, seed: 5052026
    });
    // LNG 燃料費 (高効率62%級なので売電マージン厚め)
    this._money = C.createMoney({ initialBal: 50000, saleKYenPerMWh: 13.8, fuelKYenPerMWhTh: 2.35 });
    this._hist = C.createHistory({ maxHist: 80, snapIntervalS: 300, maxSnaps: 12 });
    this._byp = C.createBypass(BYP_DEF, cold);

    // 1. 吸気系・圧縮機・燃料ガス・DLN 燃焼器・TCA 冷却空気 (M701JAC 固有)
    this.gt = {
      baseAmbTempC: st0.ambTempC != null ? st0.ambTempC : 15,
      baseAmbRH: st0.ambRH != null ? st0.ambRH : 0.60,
      inletDpKPa: cold ? 0.05 : 0.45,
      filterFouling: 0.05,
      foggingOn: false,
      antiIceOn: false,
      compFoulingPct: 1.5,
      onlineWashTimer: 0,
      bleedMode: 'auto',      // 'auto' | 'open' | 'closed'
      bleedOpen: cold,
      surgeMarginPct: cold ? 35 : 18.5,
      fuelPressMPa: cold ? 4.4 : 4.55,
      fghOn: !cold,           // 燃料ガス性能加熱器
      fuelTempC: cold ? 18 : 198,
      dlnAuto: true,
      dlnMode: cold ? 'diffusion' : ((st0.grossMW > 400) ? 'premix' : 'pilot_main'),
      combDynKPa: cold ? 0 : 1.2, // 燃焼振動 rms [kPa] (>6 警報, >12 失火)
      tcaOn: !cold,               // TCA 冷却空気冷却器
      tcaOutTempC: cold ? 25 : 205,
      bladeTempC: cold ? 25 : 380 + (st0.titC - 800) * 0.56, // 1段動翼メタル温度 [℃] (>945℃ トリップ)
      eohHours: 12400             // 等価運転時間 (EOH)
    };

    // 2. 3圧再熱 HRSG (HP/IP/LP) & SCR 脱硝 & 煙突ダンパ
    this.hrsg = {
      ipLevelMm: 0,
      lpLevelMm: 0,
      hpTempC: st0.hpSteamTempC || (cold ? 25 : 600),
      rhTempC: cold ? 25 : 598,
      cbdOpen: !cold,
      stackDamperOpen: !cold,
      scr: {
        nh3Auto: true,
        nh3ValvePct: cold ? 0 : (rated ? 55 : 42),
        noxInPpm: cold ? 0 : (rated ? 22 : 34),
        noxOutPpm: cold ? 0 : 4.2, // 規制値 <= 10 ppm
        coPpm: cold ? 0 : 5.5,
        nh3SlipPpm: cold ? 0 : 1.2
      }
    };

    // 3. 復水・給水・復水器 (復水脱気型: 独立脱気器なし)
    this._fc = C.createFeedCond({
      cold: cold, hot: false, flowRatedTph: F_STEAM_TPH,
      cpCount: 2, cpRated: 1, cwCount: 2, cwRated: 2, hasDeaerator: false
    });
    this.bfp = [{ run: !cold }, { run: !cold && rated }];

    // 4. 一軸蒸気タービン (ST) & SSS クラッチ & SFC / CCW / 非常用DG
    this._tb = C.createTurbineAux({
      cold: cold, hot: false, ratedRpm: RATED_RPM, gridHz: GRID_HZ,
      holds: [1000, 2100, 3000], holdTmin: { 1000: 0, 2100: 150, 3000: 240 },
      rates: [0, 150, 350, 600], metalRatedC: 540, bearingRatedC: 66, genRatedKv: 22.0
    });
    this.sss = {
      auto: true,
      engaged: !cold && !st0.stTripped && st0.synchronized,
      stRpm: cold ? 0 : RATED_RPM
    };
    this.aux = {
      sfcOn: false,               // 静止形起動装置 LCI
      ccw: [{ run: true }, { run: !cold }],
      ccwTempC: cold ? 24 : 32,
      edg: { run: false, rpm: 0, brk: false, loadPct: 0 },
      loopLost: false
    };

    this.effFactor = 1.0;
    this.broken = this._maint.state.broken;
    this.reports = this._maint.state.reports;
    this.money = this._money.state;
    this.byp = this._byp.map;
    this.alarmHist = this._hist.alarmHist;
    this.snapshots = this._hist.snapshots;
  }

  GtccBOP.prototype._bypFlag = function (k) { return this._byp.isBypassed(k); };

  GtccBOP.prototype.injectMalfunction = function (eq, msg) {
    this._maint.reportFault(eq, msg || '機器故障', this.t, null);
    return true;
  };

  GtccBOP.prototype.step = function (dtReal, timeScale) {
    var dt = Math.max(0, dtReal * (timeScale || 1));
    if (dt <= 0) return this.getState();

    var hr = dt / 3600;
    var sim = this.sim;
    var broken = this._maint.state.broken;
    var gt = this.gt;
    var hrS = this.hrsg;
    var sss = this.sss;
    var aux = this.aux;
    var fc = this._fc.state;
    var tb = this._tb.state;
    var self = this;

    // 1. 吸気フォギング / 着氷防止 → コアエンジン setAmbient へ実温度を反映!
    var effAmbT = gt.baseAmbTempC;
    var effRH = gt.baseAmbRH;
    var fogF = RF(gt, 'foggingOn'), iceF = RF(gt, 'antiIceOn'), tcaF = RF(gt, 'tcaOn');
    if (fogF > 0 && effAmbT > 12) {
      // 湿球温度差の約70%だけ冷却 (例: 30℃ RH60% → 約24℃, 15℃ → 約12.5℃)
      var wetDrop = Math.max(0, (1 - effRH) * 18) * 0.72;
      effAmbT = Math.max(10, effAmbT - wetDrop * fogF);
      effRH = Math.min(0.95, effRH + 0.25 * fogF);
    }
    effAmbT += 6.5 * iceF; // 圧縮機抽気加熱による着氷防止
    sim.setAmbient(effAmbT, 101.325, effRH);

    // オンライン水洗浄タイマー
    if (gt.onlineWashTimer > 0) {
      gt.onlineWashTimer = Math.max(0, gt.onlineWashTimer - dt);
      gt.compFoulingPct = Math.max(Math.min(0.5, gt.compFoulingPct), gt.compFoulingPct - 0.04 * dt);
    } else if (sim.ignited) {
      gt.compFoulingPct = clamp(gt.compFoulingPct + 0.08 * hr, 0.2, 12);
    }

    // 2. コアエンジン step (昇速の設定・クラッチの切替・煙突のダンパを渡す)
    sim.stExtCoast = true; sim.stHoldRpm = tb.hold; sim.stRateRpmMin = this._tb.rates[tb.rate] || 350;
    sim.sssBlock = !!broken.sss || (!sss.auto && !sss.engaged); sim.stackOpen = hrS.stackDamperOpen;
    // エンジンの側の保護・許諾にも、つまみの「除外」を渡す
    sim.purgeByp = this._bypFlag('purge'); sim.gtProtByp = this._bypFlag('gttrip'); sim.oilByp = this._bypFlag('lube') || sim.gtProtByp;
    var st = sim.step(dtReal, timeScale);
    this.t = st.t;

    var loadF = clamp(st.grossMW / 840, 0, 1.15);
    var spdF = clamp(st.speedRpm / RATED_RPM, 0, 1.15);

    // 3. 吸気差圧・着氷・サージ余裕・DLN 燃焼器・TCA 冷却・1段動翼温度/EOH
    var icingRisk = (gt.baseAmbTempC < 5 && gt.baseAmbRH > 0.65 && !gt.antiIceOn && st.airFlowKgS > 100);
    if (gt.pulseS > 0) {   // 1 列ずつ順に空気を吹き、ほこりを落としていく
      gt.filterFouling = Math.max(Math.min(gt.filterFouling, 0.03), gt.filterFouling - Math.max(0.005, gt.filterFouling / Math.max(gt.pulseS, 1)) * Math.min(dt, gt.pulseS));
      gt.pulseS = Math.max(0, gt.pulseS - dt); if (gt.pulseS === 0) this._maint.pushMsg('吸気フィルタ パルス逆洗清掃完了', this.t);
    }
    gt.filterFouling = clamp(gt.filterFouling + (st.airFlowKgS > 50 ? (0.015 + (icingRisk ? 0.8 : 0)) : 0) * hr, 0.02, 1.0);
    gt.inletDpKPa = clamp(0.05 + (st.airFlowKgS / 975) * (0.40 + gt.filterFouling * 2.2) + (broken.inletf ? 1.8 : 0) + (st.inletDpKPa || 0), 0.02, 4.5);   // st.inletDpKPa は故障 (目詰まり) の分
    sim.filterDpKPa = Math.max(0, st.airFlowKgS / 975 * (gt.filterFouling - 0.05) * 2.2) + (broken.inletf ? 1.8 : 0);   // きれいなフィルタより増えた分は、圧縮機の入口の圧力を下げる

    // 圧縮機抽気弁 & サージ余裕
    if (gt.bleedMode === 'auto') gt.bleedOpen = spdF < 0.88;
    else gt.bleedOpen = gt.bleedMode === 'open';
    var bleedPenalty = (!gt.bleedOpen && spdF > 0.25 && spdF < 0.85) ? 16 : 0;
    var surgeTgt = spdF < 0.05 ? 35 : clamp(22 - (st.pressureRatio / 25) * 4.5 - bleedPenalty - gt.compFoulingPct * 0.6, 0, 35);
    gt.surgeMarginPct = clamp(relax(gt.surgeMarginPct, surgeTgt, dt, 4), 0, 35);
    if (st.ignited && gt.surgeMarginPct < 3.5 && !this._bypFlag('surge') && !this._bypFlag('gttrip')) {
      sim.tripGT();
      this._maint.pushMsg('圧縮機サージ検出 (余裕 < 3.5%): GT 保護トリップ', this.t);
    }

    // 燃料ガス加熱器 FGH
    var fghOk = gt.fghOn && !broken.fgh && st.ignited;
    gt.fuelTempC = clamp(relax(gt.fuelTempC, fghOk ? (180 + loadF * 25) : 18, dt, 25), 10, 230);

    // DLN 燃焼モード遷移 & 燃焼振動 / LBO (希薄失火)。切替は GT の出力で決まる (ST の出力は燃焼器に関係しない)
    var gtF = st.gtPowerMW / 574;
    if (gt.dlnAuto) {
      if (!st.ignited) gt.dlnMode = 'diffusion';
      else if (gtF >= 0.42) gt.dlnMode = 'premix';
      else if (gtF >= 0.20) gt.dlnMode = 'pilot_main';
      else gt.dlnMode = 'diffusion';
    }
    // 燃焼器の故障の振動は、燃焼の温度 (発熱の密度) が高いほど大きい。負荷を下げると小さくなる
    var dynHeat = Math.pow(clamp((st.titC - 1000) / 618, 0.1, 1.1), 1.5);
    var lboRisk = st.ignited && gt.dlnMode === 'premix' && gtF < 0.29;
    var dynTgt = !st.ignited ? 0 : (1.1 + (lboRisk ? 10.5 : 0) + (broken.dln ? 6.5 * dynHeat : 0) + (gt.dlnMode === 'pilot_main' ? 0.6 : 0));
    gt.combDynKPa = clamp(relax(gt.combDynKPa, dynTgt, dt, 5), 0, 20);
    if (st.ignited && gt.combDynKPa > 9.5 && !this._bypFlag('dln') && !this._bypFlag('gttrip')) {
      sim.tripGT();
      this._maint.pushMsg('DLN 希薄失火 / 燃焼振動高 (>9.5 kPa): GT トリップ', this.t);
    }

    // TCA 冷却空気冷却器 & 1段動翼メタル温度・EOH
    var ccwOn = RFN(aux.ccw) - (broken.ccw ? 1 : 0);
    ccwOn = Math.max(0, ccwOn);
    aux.ccwTempC = clamp(relax(aux.ccwTempC, ccwOn > 0.02 ? Math.min(65, 24 + loadF * 9 / ccwOn) : 65, dt, 40), 18, 85);
    if (broken.tca) tcaF = 0; tcaF *= Math.min(1, ccwOn);
    gt.tcaOutTempC = clamp(relax(gt.tcaOutTempC, st.ignited ? (445 - 240 * tcaF) : 25, dt, 22), 20, 520);
    var bldTgt = st.ignited ? clamp(380 + (st.titC - 800) * 0.56 + (gt.tcaOutTempC - 205) * 0.54 + (gt.dlnMode === 'diffusion' ? 28 : 0), 25, 1120) : 25;
    gt.bladeTempC = clamp(relax(gt.bladeTempC, bldTgt, dt, 14), 25, 1120);
    if (st.ignited) {
      var tempFactor = gt.bladeTempC > 910 ? (1 + (gt.bladeTempC - 910) * 0.08) : 1.0;
      gt.eohHours += hr * tempFactor;
    }
    if (st.ignited && gt.bladeTempC > 945 && !this._bypFlag('titlim') && !this._bypFlag('gttrip')) {
      sim.tripGT();
      this._maint.pushMsg('1段動翼メタル高温 (>945℃): GT 保護トリップ', this.t);
    }

    // 4. 3圧 HRSG (HP/IP/LP ドラム水位・蒸気温度) & SCR 脱硝
    hrS.hpTempC = st.hpSteamTempC;
    hrS.rhTempC = clamp(relax(hrS.rhTempC, st.ignited ? Math.min(600, st.exhaustTempC - 48) : (hrS.stackDamperOpen ? 25 : Math.max(120, hrS.rhTempC * 0.999)), dt, 35), 25, 620);
    var bfpOn = clamp(RFN(this.bfp) - (broken.bfp ? 1 : 0), 0, 1);   // 1 台で全量を送れる
    hrS.ipLevelMm = clamp(relax(hrS.ipLevelMm, -220 * (1 - bfpOn), dt, 25), -350, 350);
    hrS.lpLevelMm = clamp(relax(hrS.lpLevelMm, -180 * (1 - bfpOn), dt, 25), -350, 350);

    // HRSG SCR 脱硝 (ガスタービン低NOx規制 <= 10 ppm)
    var noxBase = !st.ignited ? 0 : (gt.dlnMode === 'premix' ? 22 : (gt.dlnMode === 'pilot_main' ? 42 : 75));
    hrS.scr.noxInPpm = clamp(relax(hrS.scr.noxInPpm, noxBase * (0.6 + 0.4 * loadF), dt, 4), 0, 120);   // 燃料の系統の切替は数秒かかる
    if (hrS.scr.nh3Auto) {
      hrS.scr.nh3ValvePct = clamp(relax(hrS.scr.nh3ValvePct, st.ignited && st.exhaustTempC > 260 ? clamp(hrS.scr.noxInPpm * 2.4, 0, 100) : 0, dt, 3), 0, 100);
    }
    var scrEff = (!broken.scr && st.exhaustTempC > 260) ? clamp(Math.min(hrS.scr.nh3ValvePct / Math.max(hrS.scr.noxInPpm * 2.4, 1), 1.05) * 0.85, 0, 0.92) : 0.05;
    hrS.scr.noxOutPpm = clamp(relax(hrS.scr.noxOutPpm, hrS.scr.noxInPpm * (1 - scrEff), dt, 10), 0, 120);
    var coTgt = !st.ignited ? 0 : (loadF < 0.45 ? (5 + (0.45 - loadF) * 65) : 5.2);
    hrS.scr.coPpm = clamp(relax(hrS.scr.coPpm, coTgt, dt, 12), 0, 150);
    hrS.scr.nh3SlipPpm = clamp(relax(hrS.scr.nh3SlipPpm || 0, st.airFlowKgS > 50 ? clamp(Math.max(0, hrS.scr.nh3ValvePct - hrS.scr.noxInPpm * 2.3) * 0.25, 0, 20) : 0, dt, 5), 0, 20);

    // 5. 復水・復水器真空 (コアエンジン setCoolingWater へ連動)
    var stmTph = (st.hpSteamFlowKgS + st.ipSteamFlowKgS + st.lpSteamFlowKgS) * 3.6;
    var bypF = tb.ehc ? 1 - st.stAdmitF : 1;   // ST に入らない蒸気は全部バイパスで復水器へ
    var cwRun = fc.cond.cw.some(function (c) { return c.run; });
    // 復水器の圧力は 1 つだけ: 蒸気の分はコア、空気の分は createFeedCond が計算し、足した物を両方の計器が読む
    fc.cond.vac = this._airVac != null ? this._airVac : fc.cond.vac;
    var fcOut = this._fc.step(dt, {
      sim: this.sim,
      airOnly: true,
      steamFlowTph: Math.max(0, stmTph * (1 - bypF) - (this.sim.drnKgS || 0) * 3.6),
      feedFlowTph: stmTph,
      bypassFlowTph: stmTph * bypF,
      condFrac: cwRun ? 1 : 0,   // 冷却水が無いと凝縮せず、大気放出板から逃げて復水に戻らない
      gland: !!tb.gland,
      auxSt: tb.auxSt || st.lpSteamPressureMPa > 0.25,
      cpBroken: !!broken.cep,
      vpBroken: !!broken.vp,
      bypCp: false,
      bypVac: true
    });
    sim.setCoolingWater(fcOut.cwFrac, st.cwTempC || 20);
    sim.condAirExtKPa = fcOut.airKPa;
    this._airVac = fc.cond.vac;
    fc.cond.vac = clamp(101.325 - sim.condPressureKPa, 0, 98.5);   // 真空計 (ST 55-02) と復水器圧力 (64-18) は同じ圧力を読む
    if (fc.cond.vac < 65 && !this._bypFlag('vactrip') && !this._bypFlag('sttrip') && !st.stTripped) {
      sim.tripST();
      this._maint.pushMsg('復水器真空低 (<65 kPa): ST 保護トリップ', this.t);
    }
    sim.hrsgFeedCapKgS = bfpOn * fcOut.cpCapTph / 3.6;   // 給水ポンプは 1 台で全量を送れる (100% × 2 台)。復水ポンプが送れる量より多くは送れない

    // 蒸気タービンの制御油・低真空の運転・ドラムの空焚き
    sim.stOilOk = !!tb.ehc;
    if (!tb.ehc && st.synchronized && !st.stTripped) {
      sim.tripST(); sss.engaged = false;
      this._maint.pushMsg('EHC 制御油圧 なし: ST トリップ', this.t);
    }
    // 真空が低いまま負荷を持つと、低圧最終段の翼が過熱・振動で傷む (65 kPa 未満で 5 分。推定)
    this.lowVacS = !st.stTripped && st.stPowerMW > 30 && fc.cond.vac < 65 ? (this.lowVacS || 0) + dt : Math.max(0, (this.lowVacS || 0) - dt / 10);
    if (this.lowVacS > 300 && !broken.brg) this._maint.reportFault('brg', '低圧最終段 翼 損傷 (真空低のまま運転)', this.t);
    if (broken.brg && !st.stTripped) { sim.tripST(); sss.engaged = false; }
    if (sim.hrsgDry && !this._dryMsg) { this._dryMsg = true; this._maint.pushMsg('HRSG HP ドラム 空焚き (給水なし)', this.t); }
    if (!sim.hrsgDry) this._dryMsg = false;
    // ドラム水位の保護は、盤の指示と同じ水位計で働く (どちらも 2 秒続いたら)
    this.lvlLoS = st.hpLevelMm <= -450 ? (this.lvlLoS || 0) + dt : 0;
    this.lvlHiS = st.hpLevelMm >= 350 ? (this.lvlHiS || 0) + dt : 0;
    if (st.ignited && this.lvlLoS >= 2 && !this._bypFlag('hrsglvl') && !this._bypFlag('gttrip')) {
      sim.tripGT();
      this._maint.pushMsg('HRSG HP ドラム水位 低低: GT 保護トリップ', this.t);
    }
    // 高高: 水が蒸気管を通って ST へ入る前に、ST を止めて給水を閉める。+200 mm まで下がれば給水を戻す
    if (this.lvlHiS >= 2 && !this._bypFlag('hrsglvl')) {
      if (!sim.fwStop && st.ignited) { sim.fwStop = true; this._maint.pushMsg('HRSG HP ドラム水位 高高: 給水遮断', this.t); }
      if (!st.stTripped && !this._bypFlag('sttrip') && (st.stCoupled || st.stRolling)) { sim.tripST(); this._maint.pushMsg('HRSG HP ドラム水位 高高: ST 保護トリップ', this.t); }
    }
    if (sim.fwStop && st.hpLevelMm < 200) sim.fwStop = false;
    // 保護を除外したまま満水にすると、水が蒸気と一緒に ST へ入り、翼と軸受が傷む
    this.carryS = st.hpLevelMm >= 450 && st.stAdmitF > 0.05 ? (this.carryS || 0) + dt : 0;
    if (this.carryS > 60 && !broken.brg) this._maint.reportFault('brg', 'HP ドラムの水が蒸気タービンに入り、翼・軸受 損傷', this.t);
    // 排ガス NOx 保護: 煙突 NOx が 10 ppm を超えたまま 5 分続くと、10 ppm 以下に戻るまで負荷を下げる (下限は定格の 50 %。時間と速さは推定)
    this.noxS = st.seq === 'loaded' && hrS.scr.noxOutPpm > 10 && !this._bypFlag('scr') && (sim.envOver || st.grossMW > 420) ? (this.noxS || 0) + dt : 0;
    if (this.noxS > 300 && !sim.envOver) this._maint.pushMsg('煙突 NOx 高 5 分継続: 負荷 降下 (排ガス NOx 保護)', this.t);
    sim.envOver = this.noxS > 300;
    // 油圧が無いまま保護を除外して回し続けると、GT の軸受が焼ける
    if (sim.oilLowTimer > 60 && !broken.brg) this._maint.reportFault('brg', 'GT 軸受 焼損 (潤滑油なしで運転)', this.t);
    if (sim.runback && !this._rbMsg) this._maint.pushMsg('温度制限で出力不足 90 秒: ランバック (負荷 降下)', this.t);
    this._rbMsg = !!sim.runback;

    // 6. 一軸 ST & SSS クラッチ & 非常用ブラックスタート DG
    // ST の軸 (昇速・クラッチ・車室温度) はコアが計算する
    var stOn = sim.stRolling || sim.stCoupled;
    sss.engaged = !!sim.stCoupled;
    tb.rpm = sim.stRpm; tb.rolling = stOn; tb.brk = false;
    this._tb.step(dt, {
      tripped: !stOn,
      steamTempC: st.hpSteamTempC,
      steamPressMPa: st.hpSteamPressureMPa,
      loadFrac: loadF,
      vac: fc.cond.vac,
      bypLube: this._bypFlag('lube') || (this._bypFlag('gttrip') && this._bypFlag('sttrip')),
      onTrip: function (msg) { if (!self._bypFlag('gttrip')) sim.tripGT(); if (!self._bypFlag('sttrip')) sim.tripST(); self._maint.pushMsg(msg, self.t); },
      onFault: function (eq, msg) { if (sss.engaged && !broken.brg) self._maint.reportFault(eq, msg, self.t); }
    });
    if (stOn) { tb.rpm = sim.stRpm; tb.rpmRef = sim.stCoupled ? RATED_RPM : tb.hold; }
    else { sim.stRpm = tb.rpm; tb.rpmRef = 0; }   // 蒸気が入っていない間は惰行して止まる (ターニングは 20 rpm 以下で投入)
    sss.stRpm = tb.rpm; tb.brk = !!sim.synchronized;
    var metRate = (sim.stMetalC - (this._metPrev == null ? sim.stMetalC : this._metPrev)) / dt; this._metPrev = sim.stMetalC;
    tb.metalT = sim.stMetalC;
    this._dexp = this._dexp == null ? tb.dexp : relax(this._dexp, clamp(0.45 * tb.rpm / RATED_RPM + metRate * 5, -3.8, 3.8), dt, 60); tb.dexp = this._dexp;
    if (!stOn && tb.rpm < 30 && tb.metalT < 150) tb.hold = 1000;   // 冷えた軸は、次も 1,000 rpm の暖機から
    tb.genHz = sim.speedFrac * GRID_HZ; tb.genKv = tb.avrOn ? clamp(sim.speedFrac * 22, 0, 24.2) : 0;   // 発電機は GT の側の軸

    // ブラックスタート EDG
    if (aux.edg.run) {
      aux.edg.rpm = clamp(aux.edg.rpm + dt * 150, 0, 1500);
      aux.edg.brk = aux.edg.rpm >= 1470;
      aux.edg.loadPct = aux.edg.brk ? relax(aux.edg.loadPct, aux.loopLost ? 65 : 10, dt, 1.5) : 0;
    } else {
      aux.edg.rpm = Math.max(0, aux.edg.rpm - dt * 180);
      aux.edg.brk = false; aux.edg.loadPct = Math.max(0, aux.edg.loadPct - 20 * dt);
    }
    sim.acLost = !!(aux.loopLost && !aux.edg.brk);

    // 総合効率補正 (FGH・圧縮機汚れ・SSS未結合)
    this.effFactor = (fghOk ? 1.004 : 0.996) * clamp(1 - gt.compFoulingPct * 0.004, 0.92, 1.0);

    // 7. 収支・保守・警報履歴・スナップショット
    var envPen = (st.ignited && hrS.scr.noxOutPpm > 10) ? 350 : 0;
    this._money.step(dt, st.synchronized ? st.netMW * this.effFactor : 0, st.fuelInputMW || 0, hrS.scr.nh3ValvePct * 0.6 + envPen);
    this._maint.valves(this.sim, this.t);
    this._maint.step(dt, this.t, function (eq) {
      if (eq === 'inletf') { sim.clearFaultByType('inlet.clog'); gt.filterFouling = 0.04; }
    });
    var alms = this.collectAlarms(st);
    this._hist.recordAlarms(this.t, alms);
    this._hist.maybeSnapshot(this.t, function () { return self.serialize(); });

    return this.getState();
  };

  GtccBOP.prototype.collectAlarms = function (st) {
    var gt = this.gt, hrS = this.hrsg, sss = this.sss, aux = this.aux, fc = this._fc.state, sim = this.sim;
    var lvs = [
      (gt.bladeTempC > 930 || st.titLimitActive) ? 2 : (gt.bladeTempC > 905 ? 1 : 0),
      st.exhaustLimitActive ? 2 : (st.exhaustTempC > 670 ? 1 : 0),
      gt.inletDpKPa > 2.2 ? 2 : (gt.inletDpKPa > 1.3 ? 1 : 0),
      gt.surgeMarginPct < 5 ? 2 : (gt.surgeMarginPct < 9 ? 1 : 0),
      gt.combDynKPa > 8 ? 2 : (gt.combDynKPa > 4.5 ? 1 : 0),
      (gt.tcaOutTempC > 320 && st.ignited) ? 2 : ((gt.tcaOutTempC > 250 && st.ignited) ? 1 : 0),
      (Math.abs(st.hpLevelMm) > 220 && st.ignited) ? 2 : ((Math.abs(st.hpLevelMm) > 140 && st.ignited) ? 1 : 0),
      (Math.abs(hrS.ipLevelMm) > 150 || Math.abs(hrS.lpLevelMm) > 150) ? 1 : 0,
      hrS.scr.noxOutPpm > 15 ? 2 : ((hrS.scr.noxOutPpm > 10 || hrS.scr.coPpm > 30) ? 1 : 0),
      (!sss.engaged && st.synchronized && st.hpSteamPressureMPa > 8 && (!st.stRolling || sim.sssBlock)) ? 1 : 0,
      fc.cond.vac < 72 ? 2 : (fc.cond.vac < 88 && st.ignited ? 1 : 0),
      fc.secCond > 0.45 ? 1 : 0,
      (aux.ccwTempC > 50 || !this._tb.state.lube) ? 1 : 0,
      (aux.loopLost && !aux.edg.brk) ? 2 : (aux.loopLost ? 1 : 0),
      st.stTripped ? 2 : 0,
      st.gtTripped ? 2 : 0
    ];
    return ALARM_DEF.map(function (d, i) { return { id: d.id, ja: d.ja, en: d.en, lv: lvs[i] }; });
  };

  GtccBOP.prototype.act = function (name) {
    var m, sim = this.sim, gt = this.gt, hrS = this.hrsg, sss = this.sss, aux = this.aux;
    var self = this;
    var pushMsg = function (t) { self._maint.pushMsg(t, self.t); };

    var br = this._byp.act(name, pushMsg, this.t);
    if (br !== null) return br;

    // 吸気・圧縮機・燃料ガス・DLN・TCA
    if (name === 'fog-on') { gt.foggingOn = true; pushMsg('吸気フォギング冷却 入'); return true; }
    if (name === 'fog-off') { gt.foggingOn = false; return true; }
    if (name === 'anti-ice-on') { gt.antiIceOn = true; return true; }
    if (name === 'anti-ice-off') { gt.antiIceOn = false; return true; }
    if (name === 'pulse-clean') { gt.pulseS = 60; return true; }   // 約 1 分で終わると知らせが出る
    if (name === 'comp-wash-on') { gt.onlineWashTimer = 120; pushMsg('圧縮機オンライン水洗浄開始 (120s)'); return true; }
    if (name === 'comp-wash-off') {
      if (sim.ignited || sim.speedFrac > 0.1) return 'オフライン洗浄は停止中のみ実施可';
      gt.compFoulingPct = 0.2;
      pushMsg('圧縮機オフライン洗浄完了 (効率完全回復)');
      return true;
    }
    if ((m = /^bleed-(auto|open|closed)$/.exec(name))) { gt.bleedMode = m[1]; return true; }
    if (name === 'fgh-on') { gt.fghOn = true; return true; }
    if (name === 'fgh-off') { gt.fghOn = false; return true; }
    if (name === 'tca-on') { gt.tcaOn = true; return true; }
    if (name === 'tca-off') { gt.tcaOn = false; return true; }
    if (name === 'dln-auto') { gt.dlnAuto = true; return true; }
    if ((m = /^dln-(diffusion|pilot_main|premix)$/.exec(name))) { gt.dlnAuto = false; gt.dlnMode = m[1]; return true; }
    if (name === 'igv-auto') { sim.setIGVAuto(); return true; }
    if (name === 'igv-up') { sim.igvStep(0.05); return true; }
    if (name === 'igv-dn') { sim.igvStep(-0.05); return true; }
    if ((m = /^amb-temp-(-?\d+)$/.exec(name))) { gt.baseAmbTempC = clamp(+m[1], -10, 45); return true; }

    // GT/ST コア操作
    if (name === 'sfc-on') { aux.sfcOn = true; sim.startFan(); return true; }
    if (name === 'sfc-off') { aux.sfcOn = false; return true; }
    if (name === 'purge') { sim.commandPurge(); return true; }
    if (name === 'ignite') { sim.commandIgnite(); return true; }
    if (name === 'gt-trip') { sim.tripGT(); return true; }
    if (name === 'gt-reset') { sim.resetGT(); return true; }
    if (name === 'st-trip') { sim.tripST(); sss.engaged = false; return true; }
    if (name === 'st-reset') { sim.resetST(); return true; }
    if (name === 'sync') { sim.commandSynchronize(); return true; }
    if (name === 'brk-open') { sim.openBreaker(); this._tb.state.brk = false; return true; }
    if (name === 'brk-close' && this._bypFlag('sync') && !sim.synchronized && sim.speedFrac > 0.3 && Math.abs(sim.speedFrac - 1) > 0.045) {   // 阻止を除外して、回転数が合わないまま投入した
      this.injectMalfunction('gen', '非同期投入による発電機損傷'); sim.tripGT(); return '非同期投入: 発電機損傷トリップ';
    }
    if (name === 'brk-close') { sim.commandSynchronize(); this._tb.state.brk = !!sim.synchronized; return true; }

    // HRSG / SCR / 煙突ダンパ / 給水ポンプ / SSS クラッチ
    if (name === 'stack-open') { hrS.stackDamperOpen = true; return true; }
    if (name === 'stack-close') { if (sim.ignited) return 'GT 燃焼中は煙突ダンパ閉不可'; hrS.stackDamperOpen = false; return true; }
    if (name === 'cbd-open') { hrS.cbdOpen = true; return true; }
    if (name === 'cbd-close') { hrS.cbdOpen = false; return true; }
    if (name === 'scr-auto') { hrS.scr.nh3Auto = true; return true; }
    if (name === 'scr-man') { hrS.scr.nh3Auto = false; return true; }
    if (name === 'scr-nh3-up') { hrS.scr.nh3Auto = false; hrS.scr.nh3ValvePct = clamp(hrS.scr.nh3ValvePct + 5, 0, 100); return true; }
    if (name === 'scr-nh3-dn') { hrS.scr.nh3Auto = false; hrS.scr.nh3ValvePct = clamp(hrS.scr.nh3ValvePct - 5, 0, 100); return true; }
    if ((m = /^bfp-(start|stop)-(1|2)$/.exec(name))) { this.bfp[+m[2] - 1].run = m[1] === 'start'; return true; }
    if (name === 'sss-auto') { sss.auto = true; return true; }
    if (name === 'sss-engage') {
      if (!this._bypFlag('sss') && Math.abs(sim.stRpm - sim.speedFrac * RATED_RPM) > 60) return 'GT/ST 回転数不一致 (SSS クラッチ結合不可)';
      if (!sim.stRolling && !sim.stCoupled) return 'ST 停止中 (SSS クラッチ結合不可)';
      sss.auto = false; sss.engaged = true; sim.sssBlock = false; if (!sim.stCoupled) { sim.stCoupled = true; sim.stRolling = false; sim.stAdm = 0.05; } return true;
    }
    if (name === 'sss-disengage') { sss.auto = false; sss.engaged = false; sim.sssBlock = true; return true; }

    // 補機冷却・非常用ブラックスタート DG・LOOP
    if ((m = /^ccw-(start|stop)-(1|2)$/.exec(name))) { aux.ccw[+m[2] - 1].run = m[1] === 'start'; return true; }
    if (name === 'edg-start') { aux.edg.run = true; return true; }
    if (name === 'edg-stop') { aux.edg.run = false; return true; }
    if (name === 'loop-lost') {
      aux.loopLost = true;
      if (sim.synchronized) sim.openBreaker();
      pushMsg('外部電源喪失 (LOOP): ブラックスタート非常用DGを起動してください');
      return true;
    }
    if (name === 'loop-ok') { aux.loopLost = false; pushMsg('外部電源 復旧'); return true; }

    // 復水・純水・復水器 共通操作
    var fcr = this._fc.act(name, this.money, pushMsg, this.t);
    if (fcr !== null) return fcr;

    // 現場報告・作業依頼・偶発故障
    if ((m = /^work-req-(\d+)$/.exec(name))) return this._maint.workReq(+m[1], this.t, this.money);
    if ((m = /^rep-open-([a-z0-9_]+)$/.exec(name))) return this._maint.repOpen(m[1], this.t);
    if (name === 'mal-toggle') { this._maint.state.malfunctions = !this._maint.state.malfunctions; return true; }

    // ST 補機 (潤滑油・EHC・ドレン・補助蒸気・グランド・ターニング・保持回転数・昇速率・励磁)
    if (name !== 'tg-reset' && name !== 'tg-trip') {
      var tbr = this._tb.act(name, {
        stFree: !this.sim.stCoupled,   // ST は SSS クラッチがつながるまで発電機と別に回るので、GT の並列中でも保持回転数を選べる
        bypHold: this._bypFlag('hold'), bypSync: this._bypFlag('sync'),
        pushMsg: pushMsg, simT: this.t
      });
      if (tbr !== null) return tbr;
    }

    return false;
  };

  GtccBOP.prototype.serialize = function () {
    return JSON.stringify({
      ver: 1, plant: 'gtcc', icId: this.icId,
      core: C.captureSimProps(this.sim, ['def', 'ic', 'cycle', 'hrsg']),
      bop: {
        gt: deepClone(this.gt), hrsg: deepClone(this.hrsg), fc: this._fc.serialize(),
        bfp: deepClone(this.bfp), tb: this._tb.serialize(), sss: deepClone(this.sss), aux: deepClone(this.aux),
        airVac: this._airVac, byp: deepClone(this.byp), maint: this._maint.serialize(), money: this._money.serialize(),
        alarmHist: this._hist.serialize()
      }
    });
  };

  GtccBOP.prototype.restore = function (jsonStr) {
    var obj = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr;
    if (!obj || !obj.core || !obj.bop) return false;
    C.restoreSimProps(this.sim, obj.core, ['def', 'ic', 'cycle', 'hrsg']);
    var b = obj.bop;
    this.gt = deepClone(b.gt); this.hrsg = deepClone(b.hrsg); this._fc.restore(b.fc);
    this.bfp = deepClone(b.bfp); this._tb.restore(b.tb); this.sss = deepClone(b.sss); this.aux = deepClone(b.aux);
    Object.assign(this.byp, deepClone(b.byp));
    this._maint.restore(b.maint);
    this._money.restore(b.money);
    this._hist.restore(b.alarmHist, this.sim.t);
    this.broken = this._maint.state.broken;
    this.reports = this._maint.state.reports;
    this.t = this.sim.t;
    this._airVac = b.airVac != null ? b.airVac : null; this._metPrev = null; this._dexp = null;
    if (obj.core.stRpm == null) {   // 2026-12-23 より前の保存: ST の軸の状態が無いので、並列中なら暖まってつながっていた物とする
      var s = this.sim, on = s.synchronized && !s.stTripped; s.stCoupled = !!on; s.stRolling = false; s.stAdm = on ? 1 : 0; s.stRpm = on ? RATED_RPM : (this._tb.state.rpm || 0);
      s.stMetalC = on ? 540 : (this._tb.state.metalT || 42); if (on) this._tb.state.hold = RATED_RPM; s.hpVoidRef = s.hpVoid; s.condSteamKPa = null;
    }
    return true;
  };

  GtccBOP.prototype.getState = function () {
    var st = this.sim.getState();
    var alms = this.collectAlarms(st);
    var fc = this._fc.state;
    return {
      fr: global.PPDrive ? global.PPDrive.fr(this) : {},   // 機器ごとの回転・開きの割合(画面の圧力・流量)
      t: this.t, icId: this.icId, core: st,
      gt: this.gt, hrsg: this.hrsg,
      dw: fc.dw, cst: fc.cst, mu: fc.mu, hw: fc.hw, cp: fc.cp, cpFlowTph: fc.cpFlowTph,
      pol: fc.pol, secCond: fc.secCond, bfp: this.bfp,
      tb: this._tb.state, cond: fc.cond,
      sss: this.sss, aux: this.aux,
      byp: this.byp, broken: this._maint.state.broken, reports: this._maint.state.reports,
      money: this._money.state, alarms: alms, alarmHist: this._hist.alarmHist,
      malfunctions: this._maint.state.malfunctions,
      snapshots: this._hist.getSnapSummaries(),
      msgs: this._maint.state.msgs.slice(-8)
    };
  };

  var api = {
    PLANT_ID: 'gtcc',
    GtccBOP: GtccBOP,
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
  global.GtccBOP = api;
})(typeof window !== 'undefined' ? window : globalThis);
