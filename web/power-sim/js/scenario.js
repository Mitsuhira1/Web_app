/*
 * power-plant-sim / scenario runner (全 6 号機共通のシナリオの進め方)
 * 設計は docs/DESIGN-scenarios.md。シナリオは JSON(scenarios/*.json、形は scenarios/schema.json)。
 * 純 JavaScript・依存なし。ブラウザ (window.PPSScenario) と Node (module.exports) の両対応。
 *
 * 方針(DESIGN-trouble.md と同じ): シナリオは結果を演出しない。故障・環境・需要を「物理の入力」として
 * エンジンへ入れるだけで、失敗・成功は信号(計器の値)に対する条件で判定する。
 * 「残り〇分」の時計ではなく、物理の限界(水位・圧力・温度・蓄電池の残量・熱応力など)を失敗条件にする。
 *
 * 使い方:
 *   var run = PPSScenario.create(def, { plant: 'rbmk', sim: sim, extra: function () { return { bs: bop.getState() }; },
 *                                       onEvent: function (ev) { ... } });
 *   毎フレーム sim.step の後に run.tick(dtSim)。運転員の操作は run.action('act:rod-in') など。
 *   出てくる出来事(onEvent): say(運転員の計器・トラブルの読み上げ) / annunciate(警報窓) / fault / phase / objective / limit / end
 */
(function (global) {
  'use strict';
  var SCHEMA = 'pps-scenario/1';
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : (v === true ? 1 : (v === false ? 0 : NaN)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  // 声のファイルの名前。voice を書かなければ、役と日本語の文から決める(同じ文はどのシナリオでも同じファイル)
  function voiceId(say) {
    if (!say) return null;
    if (say.voice) return say.voice;
    var t = (say.text && (say.text.ja || say.text.en)) || '', h = 0x811c9dc5;
    for (var i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return (say.role || 'RO').toLowerCase() + '-' + ('0000000' + h.toString(16)).slice(-8);
  }
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  /* ================================================================ 号機ごとのつなぎ(adapter)
   * signals(sim, extra) … 共通の名前の信号(平らな {名前: 数・真偽})。名前の一覧は DESIGN-scenarios.md §4。
   * caps … このつなぎで使える物(故障の種類 'fault:<type>'、'demand'、'env:<key>' など)。
   *         シナリオの requires がそろわない時は、始めずに「未対応」と返す(足りない物を一覧で出す)。
   * 計器の値は「本当の値」(保護系・物理)を既定にし、盤の指示は ind.* に分ける(計器故障の訓練のため)。 */
  function alarmsOf(s, out) {
    var a = s && s.alarms;
    if (Array.isArray(a)) a.forEach(function (x) { if (x && x.id) out['alarm.' + x.id] = true; });
    else if (a && typeof a === 'object') Object.keys(a).forEach(function (k) { if (a[k]) out['alarm.' + k] = true; });
  }
  function rawOf(s, out) {   // 名前を決めていない値も raw.<名前> で使えるようにする(シナリオを先に書けるように)
    Object.keys(s || {}).forEach(function (k) { var v = s[k]; if (typeof v === 'number' || typeof v === 'boolean') out['raw.' + k] = v; });
  }
  var RBMK_FAULTS = ['pump.degrade', 'pump.trip', 'valve.turbineStuck', 'valve.feedStuck', 'feed.capacity', 'rod.stuck', 'rod.driveFailure', 'leak.steam', 'leak.coolant', 'power.loss', 'sensor', 'mcp.degrade', 'mcp.vib'];
  var ADAPTERS = {
    rbmk: {
      caps: RBMK_FAULTS.map(function (t) { return 'fault:' + t; }).concat(['demand']),
      signals: function (sim, x) {
        var s = sim.getState(), tv = s.trueValues || {}, bs = x && x.bs, o = {};
        o['core.power'] = num(tv.powerFrac != null ? tv.powerFrac : s.powerFrac);
        o['ind.core.power'] = s.powerFrac;
        o['core.thermalMW'] = s.thermalMW; o['core.ormRods'] = s.ormRods; o['core.xenon'] = s.xenon;
        o['core.rodInsertion'] = s.rodInsertion; o['core.voidFrac'] = s.voidFrac;
        o['core.fuelTempC'] = num(tv.fuelTempC != null ? tv.fuelTempC : s.fuelTempC);
        o['core.scram'] = !!s.azActive; o['core.damaged'] = !!(s.damaged || s.exploded);
        o['rcs.pressureMPa'] = num(tv.drumPressureMPa != null ? tv.drumPressureMPa : s.drumPressureMPa);
        o['ind.rcs.pressureMPa'] = s.drumPressureMPa;
        o['rcs.flowFrac'] = num(tv.flowFrac != null ? tv.flowFrac : s.flowFrac);
        o['rcs.coolantTempC'] = num(tv.coolantTempC != null ? tv.coolantTempC : s.coolantTempC);
        o['drum.levelMm'] = num(tv.drumLevelIndicated != null ? tv.drumLevelIndicated : s.drumLevelIndicated) * 100;
        o['ind.drum.levelMm'] = s.drumLevelIndicated * 100;
        o['feed.flowFrac'] = s.feedFlowFrac;
        o['gen.mw'] = s.electricMW; o['grid.demandMW'] = s.gridDemandMW; o['turb.tripped'] = !!s.turbineTripped;
        o['pumps.running'] = s.pumpsRunning;
        // 主循環ポンプ (1号機の盤 rbmk-bop.js): ループごとの運転台数と、流量の足りている (定格 1 台分の 0.625 以上) 台数
        var bp = sim._bop;
        if (bp && bp.mcp) {
          var good = [0, 0], runL = [0, 0], qmin = 9;
          bp.mcp.forEach(function (m, i) {
            if (!m.prev) return; runL[i >> 2]++;
            var q = m.q1 != null ? m.q1 : 1; if (m.flowArmed) qmin = Math.min(qmin, q);
            if (m.flowArmed && q >= 0.625) good[i >> 2]++;
          });
          o['mcp.loop1'] = runL[0]; o['mcp.loop2'] = runL[1]; o['mcp.goodMin'] = Math.min(good[0], good[1]); o['mcp.flowMin'] = qmin > 8 ? 1 : qmin;
          o['core.az1'] = !!sim.az1Active;
        }
        if (bs) {
          if (bs.drums) for (var k = 0; k < 4; k++) o['drum.levelMm.' + k] = o['drum.levelMm'] + bs.drums.lv[k] * 100;
          if (bs.tb) { o['turb.rpm'] = bs.tb.rpm; o['turb.vibMm'] = bs.tb.vib; o['turb.diffExpMm'] = bs.tb.dexp; }
          if (bs.cond) o['cond.vacuumKPa'] = bs.cond.vac;
          if (bs.gridHz != null) o['grid.hz'] = bs.gridHz;
          if (bs.da) { o['da.levelM'] = bs.da.level; o['da.pressMPa'] = bs.da.press; }
          if (bs.eccs) o['eccs.flowFrac'] = bs.eccs.flow;
          if (bs.broken) Object.keys(bs.broken).forEach(function (q) { if (bs.broken[q]) o['broken.' + q] = true; });
        }
        alarmsOf(s, o); rawOf(s, o);
        return o;
      },
      inject: function (sim, spec) { return sim.injectFault(spec); },
      setFault: function (sim, id, v) { sim.setFaultValue(id, v); },
      clear: function (sim, id) { sim.clearFault(id); },
      demand: function (sim, mw) { sim.setGridDemandMW(mw); }
    },
    // 2・3・8〜10 号機: 故障は js/plants/faults.js の共通の仕組み(engine.js と同じ API)。主の名前は本当の値、ind.* は盤の指示
    pwr: gen({ demand: function (sim, mw) { sim.setGridDemandMW(mw); } }, function (s, T, o) {
      o['core.power'] = T('powerFrac'); o['ind.core.power'] = s.powerFrac; o['core.thermalMW'] = s.thermalMW;
      o['core.scram'] = !!(s.scramActive || s.azActive); o['core.damaged'] = !!(s.damaged || s.exploded);
      o['core.boronPpm'] = T('boronPpm'); o['ind.core.boronPpm'] = s.boronPpm; o['core.xenon'] = s.xenon; o['core.fuelTempC'] = T('fuelTempC');
      o['rcs.pressureMPa'] = T('primaryPressureMPa'); o['ind.rcs.pressureMPa'] = s.primaryPressureMPa;
      o['rcs.tavgC'] = T('tAvgC'); o['ind.rcs.tavgC'] = s.tAvgC; o['rcs.thotC'] = s.tHotC; o['rcs.tcoldC'] = s.tColdC;
      o['rcs.flowFrac'] = T('flowFrac'); o['rcs.pumpsRunning'] = s.pumpsRunning; o['pumps.running'] = s.pumpsRunning;
      o['prz.levelPct'] = T('pressurizerLevelFrac') * 100; o['ind.prz.levelPct'] = s.pressurizerLevelFrac * 100;
      o['rcs.subcoolK'] = num(s.subcoolK); o['rv.levelPct'] = num(s.rvLevelPct); o['prz.porvKgS'] = num(s.porvKgS);
      o['sg.levelPct'] = T('sgLevelFrac') * 100; o['ind.sg.levelPct'] = s.sgLevelFrac * 100;
      o['sg.pressureMPa'] = T('sgPressureMPa'); o['feed.flowFrac'] = s.feedFlowFrac; o['feed.afw'] = !!s.afwOn;
      o['gen.mw'] = s.electricMW; o['grid.demandMW'] = s.gridDemandMW; o['turb.tripped'] = !!s.turbineTripped;
    }),
    bwr: gen({ demand: function (sim, mw) { sim.setGridDemandMW(mw); } }, function (s, T, o) {
      o['core.power'] = T('powerFrac'); o['ind.core.power'] = s.powerFrac; o['core.thermalMW'] = s.thermalMW;
      o['core.scram'] = !!s.scramActive; o['core.damaged'] = !!(s.damaged || s.exploded); o['core.rodInsertion'] = s.rodInsertion;
      o['core.xenon'] = s.xenon; o['core.voidFrac'] = s.voidFrac; o['core.fuelTempC'] = T('fuelTempC');
      o['rcs.pressureMPa'] = T('pressureMPa'); o['ind.rcs.pressureMPa'] = s.pressureMPa; o['rcs.flowFrac'] = T('flowFrac');
      o['recirc.loopsRunning'] = s.recircLoopsRunning; o['recirc.speed'] = s.recircPumpSpeed;
      o['rpv.levelM'] = s.waterLevelTrueM; o['rpv.levelIndTrueM'] = T('waterLevelM'); o['ind.rpv.levelM'] = s.waterLevelM;
      o['feed.tempC'] = s.feedTempC; o['feed.flowKgS'] = T('feedFlowKgS'); o['steam.flowKgS'] = T('steamFlowKgS'); o['msiv.openFrac'] = s.msivOpenFrac;
      o['gen.mw'] = s.electricMW; o['grid.demandMW'] = s.gridDemandMW; o['turb.tripped'] = !!s.turbineTripped;
    }),
    steam: gen({ demand: function (sim, mw) { sim.setLoadDemandMW(mw); },
                 env: { seawaterC: function (sim, v) { var s = sim.getState(); sim.setCoolingWater(s.cwFlowFrac != null ? s.cwFlowFrac : 1, v); } } }, function (s, T, o) {
      o['boiler.drumLevelMm'] = T('drumLevelIndicatedMm'); o['ind.boiler.drumLevelMm'] = s.drumLevelIndicatedMm; o['boiler.drumLevelTrueMm'] = s.drumLevelTrueMm;
      o['boiler.drumPressMPa'] = T('drumPressureMPa'); o['ind.boiler.drumPressMPa'] = s.drumPressureMPa;
      o['boiler.o2Pct'] = T('excessO2Pct'); o['boiler.millsRunning'] = s.millsRunning; o['boiler.fansRunning'] = s.fansRunning; o['boiler.flueTempC'] = s.flueTempC;
      o['boiler.burning'] = !!s.burning; o['boiler.runback'] = !!s.runbackActive;
      o['feed.flowKgS'] = T('feedFlowKgS'); o['steam.flowKgS'] = T('steamFlowKgS'); o['feed.pumpsRunning'] = s.feedPumpsRunning; o['feed.mdbfp'] = !!s.mdbfpRunning;
      o['steam.mainTempC'] = T('mainSteamTempC'); o['ind.steam.mainTempC'] = s.mainSteamTempC; o['steam.reheatTempC'] = T('reheatSteamTempC'); o['turb.rpm'] = s.speedRpm;
      o['turb.hpMetalC'] = s.hpMetalTempC; o['turb.lifeUsed'] = s.lifeConsumption; o['cond.pressKPa'] = T('condPressureKPa'); o['cw.tempC'] = s.cwTempC;
      o['gen.mw'] = T('grossMW'); o['gen.netMW'] = T('netMW'); o['grid.demandMW'] = s.loadDemandMW; o['turb.tripped'] = !!s.turbineTripped;
    }),
    gtcc: gen({ demand: function (sim, mw) { sim.setLoadDemandMW(mw); },
                env: { ambientC: function (sim, v) { var s = sim.getState(); sim.setAmbient(v, s.ambPressureKPa, s.ambRH); },
                       seawaterC: function (sim, v) { sim.setCoolingWater(1, v); } } }, function (s, T, o) {
      o['gt.titC'] = T('titC'); o['ind.gt.titC'] = s.titC; o['gt.exhaustC'] = T('exhaustTempC'); o['ind.gt.exhaustC'] = s.exhaustTempC;
      o['gt.igvFrac'] = s.igvFrac; o['gt.pressureRatio'] = s.pressureRatio; o['gt.mw'] = s.gtPowerMW; o['gt.inletDpKPa'] = s.inletDpKPa;
      o['gt.tripped'] = !!s.gtTripped; o['gt.hotOverTempS'] = s.hotSectionOverTempS; o['st.mw'] = s.stPowerMW; o['st.tripped'] = !!s.stTripped;
      o['hrsg.hpPressMPa'] = T('hpSteamPressureMPa'); o['cond.pressKPa'] = T('condPressureKPa'); o['env.ambientC'] = s.ambTempC; o['turb.rpm'] = T('speedRpm');
      o['gen.mw'] = T('grossMW'); o['gen.netMW'] = T('netMW'); o['grid.demandMW'] = s.loadDemandMW;
    }),
    hydro: gen({ demand: function (sim, mw) { sim.setPowerDemandMW(mw); },
                 // シナリオの初めの上池の水位(揚水の終わり近くから始める訓練用。上池と下池の水の合計は変えない)
                 env: { upperLevelPct: function (sim, v) { var P = sim.constructor && sim.constructor.PLANT || (global.PowerPlantSimHydro && global.PowerPlantSimHydro.PLANT);
                   var tot = sim.upperVolumeM3 + sim.lowerVolumeM3, u = (P && P.usableVolumeM3 || tot) * v / 100; sim.upperVolumeM3 = u; sim.lowerVolumeM3 = Math.max(0, tot - u); } } }, function (s, T, o) {
      o['hyd.upperLevelPct'] = T('upperLevelFrac') * 100; o['ind.hyd.upperLevelPct'] = s.upperLevelFrac * 100; o['hyd.lowerLevelPct'] = s.lowerLevelFrac * 100;
      o['hyd.netHeadM'] = T('netHeadM'); o['hyd.surgeHeadM'] = s.surgeHeadM; o['hyd.surgePeakM'] = s.surgePeakM; o['hyd.guideVane'] = T('guideVane');
      o['hyd.unitsOnline'] = s.unitsOnline; o['hyd.cavitationMargin'] = s.cavitation ? s.cavitation.margin : NaN;
      o['turb.rpm'] = T('speedRpm'); o['ind.turb.rpm'] = s.speedRpm; o['gen.mw'] = T('netMW'); o['hyd.mode'] = s.mode;
      o['hyd.pumping'] = s.mode === 'pump' && !s.isolated; o['hyd.damBreach'] = !!s.damBreach; o['hyd.overtop'] = !!(s.spillM3 > 0 || s.damBreach);
    })
    ,
    // 4〜7 号機 (単独のエンジン。故障は faults.js の共通の仕組み)
    bn800: gen({ demand: function (sim, mw) { sim.setLoad(mw); } }, function (s, T, o) {
      o['core.power'] = T('powerFrac'); o['core.thermalMW'] = s.thermalMW; o['core.scram'] = !!s.azActive;
      o['rcs.flowFrac'] = s.flowFrac; o['rcs.toutC'] = T('tOut'); o['ind.rcs.toutC'] = s.tOut; o['na.levelMm'] = T('naLevelMm');
      o['pumps.running'] = s.pumpOn.filter(Boolean).length; o['pumps2.running'] = s.pump2On.filter(Boolean).length;
      o['sg.h2Max'] = Math.max.apply(null, s.h2Sg || [0]); (s.sgIsolated || []).forEach(function (v, i) { o['sg.isolated.' + (i + 1)] = !!v; });
      o['steam.pressMPa'] = T('steamP'); o['feed.pumpsRunning'] = s.feedOn;
      o['gen.mw'] = s.elecMW; o['grid.demandMW'] = s.loadSet; o['turb.tripped'] = !!s.tgTripped;
    }),
    candu6: gen({ demand: function (sim, mw) { sim.setLoad(mw); } }, function (s, T, o) {
      o['core.power'] = T('powerFrac'); o['core.thermalMW'] = s.thermalMW; o['core.scram'] = !!(s.sds1Tripped || s.sds2Tripped);
      o['core.stepback'] = !!s.stepback; o['core.setback'] = !!s.setback;
      o['rcs.pressureMPa'] = T('htP'); o['ind.rcs.pressureMPa'] = s.htP; o['rcs.flowFrac'] = s.flowFrac; o['rcs.toutC'] = T('tOut');
      o['prz.levelPct'] = T('pzrLevel') * 100; o['pumps.running'] = s.pumpOn.filter(Boolean).length;
      o['sg.levelMinM'] = Math.min.apply(null, s.sgLevel); o['feed.pumpsRunning'] = s.feedPumps;
      o['gen.mw'] = s.elecMW; o['grid.demandMW'] = s.loadSet; o['turb.tripped'] = !!s.tgTripped;
    }),
    vver1200: gen({ demand: function (sim, mw) { sim.setLoad(mw); } }, function (s, T, o) {
      o['core.power'] = T('powerFrac'); o['core.thermalMW'] = s.thermalMW; o['core.scram'] = !!s.scram;
      o['core.boron'] = s.boron; o['core.upz'] = !!s.upz; o['core.pz1'] = !!s.pz1;
      o['rcs.pressureMPa'] = T('p1'); o['ind.rcs.pressureMPa'] = s.p1; o['rcs.flowFrac'] = s.flowFrac; o['rcs.toutC'] = T('tOut');
      o['prz.levelPct'] = T('pzrLevel') * 100; o['pumps.running'] = s.pumpOn.filter(Boolean).length;
      o['sg.levelMinM'] = Math.min.apply(null, s.sgLevel); o['feed.pumpsRunning'] = s.feedPumps;
      o['gen.mw'] = s.elecMW; o['grid.demandMW'] = s.loadSet; o['turb.tripped'] = !!s.tgTripped;
    }),
    gthtr300: gen({ demand: function (sim, mw) { sim.setLoad(mw); } }, function (s, T, o) {
      o['core.power'] = T('powerFrac'); o['core.thermalMW'] = s.thermalMW; o['core.scram'] = !!s.scram;
      o['core.toutC'] = T('tCoreOut'); o['ind.core.toutC'] = s.tCoreOut; o['core.fuelTempC'] = s.tFuel;
      o['he.inventory'] = s.inv; o['he.pressMPa'] = T('p'); o['gt.compInC'] = T('tCompIn'); o['ind.gt.compInC'] = s.tCompIn;
      o['precool.fans'] = s.precoolFans; o['gt.rpm'] = s.rpm;
      o['gen.mw'] = s.elecMW; o['grid.demandMW'] = s.loadSet; o['turb.tripped'] = !!s.tgTripped;
    })
  };
  // 2・3・8〜10 号機のつなぎを作る(故障の種類は号機の faultTypes() から、信号は fill で埋める)
  function gen(base, fill) {
    var ad = {
      caps: function (sim) {
        var c = ['demand'].concat(Object.keys(base.env || {}).map(function (k) { return 'env:' + k; }));
        if (sim && sim.faultTypes) c = c.concat(sim.faultTypes().map(function (t) { return 'fault:' + t; }));
        return c;
      },
      signals: function (sim) {
        var s = sim.getState(), tv = s.trueValues || {}, o = {};
        var T = function (k) { return num(tv[k] != null ? tv[k] : s[k]); };
        fill(s, T, o); alarmsOf(s, o); rawOf(s, o); return o;
      },
      inject: function (sim, spec) { return sim.injectFault(spec); },
      setFault: function (sim, id, v) { sim.setFaultValue(id, v); },
      clear: function (sim, id) { sim.clearFault(id); }
    };
    Object.keys(base).forEach(function (k) { ad[k] = base[k]; });
    return ad;
  }

  /* ================================================================ 条件の式(JSON)
   * { all:[…] } { any:[…] } { not:c }
   * { sig:'名前', op:'<'|'<='|'>'|'>='|'=='|'!=', value:数, for:秒 }     … for: その状態が続いた秒(模擬時間)
   * { rate:'名前', op, value:1 秒あたり, window:秒 }                      … 変化の速さ(window 秒の平均)
   * { dev:['名前A','名前B'], op, value }                                   … 2 つの信号の差の絶対値(多重化した計器の食い違い)
   * { t:'>', value:秒 } … 開始からの時刻   { since:'印', op, value:秒 } … 印(mark/段)からの時刻
   * { action:'act:rod-in', within:秒, count:回 }                           … 運転員の操作(前方一致)
   * { mark:'印' } … 印が付いたか */
  var OPS = {
    '<': function (a, b) { return a < b; }, '<=': function (a, b) { return a <= b; }, '>': function (a, b) { return a > b; },
    '>=': function (a, b) { return a >= b; }, '==': function (a, b) { return a === b; }, '!=': function (a, b) { return a !== b; }
  };
  function walk(c, fn) {
    if (!c || typeof c !== 'object') return;
    fn(c);
    (c.all || []).concat(c.any || []).forEach(function (x) { walk(x, fn); });
    if (c.not) walk(c.not, fn);
  }

  /* ================================================================ 走らせる物 */
  function Run(def, opts) {
    if (!def || def.schema !== SCHEMA) throw new Error('scenario: schema must be ' + SCHEMA);
    this.def = clone(def);
    this.plant = opts.plant;
    this.ad = ADAPTERS[opts.plant];
    if (!this.ad) throw new Error('scenario: unknown plant ' + opts.plant);
    this.sim = opts.sim; this.extra = opts.extra || function () { return {}; };
    this.onEvent = opts.onEvent || function () {};
    this.rnd = mulberry32(opts.seed != null ? opts.seed : (this.def.seed || 1));
    // 難易度(js/difficulty.js の 1〜4)。無い時(node の試験など)は、シナリオに書いたとおりに動く
    var DF = global.PPSDiff;
    this.diff = opts.diff != null ? opts.diff : (DF ? DF.level : 0);
    this.diffRandom = opts.diffRandom || (DF && DF.RANDOM ? DF.RANDOM[this.diff] : null);
    this.strict = opts.strict != null ? opts.strict : (this.diff === 4 ? 0.1 : 0);
    this.t = 0; this.status = 'running'; this.result = null;
    this.marks = {}; this.faults = {}; this.actions = []; this.log = [];
    this.timers = new Map(); this.hist = {}; this.sig = {};
    this.fired = {}; this.limitOn = {}; this.objDone = {};
    this.demandRamp = null; this.ramps = [];
    var self = this;
    // 変化の速さを見る信号は、少し前までの値を覚えておく
    this.watch = { 'core.power': 1 };
    var scan = function (c) { if (c.rate) self.watch[c.rate] = 1; };
    (this.def.timeline || []).forEach(function (e) { walk(e.when, scan); });
    (this.def.limits || []).forEach(function (e) { walk(e.when, scan); });
    (this.def.objectives || []).forEach(function (e) { walk(e.when, scan); });
    var miss = this.missing();
    if (miss.length) { this.status = 'unsupported'; this.result = { result: 'unsupported', missing: miss }; }
  }
  Run.prototype.missing = function () {
    var caps = typeof this.ad.caps === 'function' ? this.ad.caps(this.sim) : this.ad.caps, self = this;
    var need = (this.def.requires || []).filter(function (r) { return r.indexOf('fault:') === 0 || r === 'demand' || r.indexOf('env:') === 0; });
    // timeline の中で使う故障・環境も自動で数える
    (this.def.timeline || []).forEach(function (e) { (e.do || []).forEach(function (a) {
      if (a.fault) need.push('fault:' + a.fault.type);
      if (a.env) Object.keys(a.env).forEach(function (k) { need.push('env:' + k); });
      if (a.demand) need.push('demand');
    }); });
    var out = [];
    need.forEach(function (r) { if (caps.indexOf(r) < 0 && out.indexOf(r) < 0) out.push(r); });
    // signal: で書いた必要な信号は、今の値に名前が出ているかで見る
    var sigs = null;
    (this.def.requires || []).forEach(function (r) {
      if (r.indexOf('signal:') !== 0) return;
      if (!sigs) { try { sigs = self.ad.signals(self.sim, self.extra()); } catch (e) { sigs = {}; } }
      if (!(r.slice(7) in sigs) && out.indexOf(r) < 0) out.push(r);
    });
    return out;
  };
  Run.prototype._emit = function (ev) { ev.t = this.t; this.log.push(ev); try { this.onEvent(ev); } catch (e) { /* 表示側の失敗で模擬を止めない */ } };
  Run.prototype.action = function (kind) {   // 運転員の操作(PPSOpLog の kind/act を 'act:rod-in' 'pump:on:3' の形で)
    if (this.status !== 'running') return;
    this.actions.push({ t: this.t, kind: kind });
  };

  Run.prototype._val = function (name) { var v = this.sig[name]; return v === undefined ? NaN : num(v); };
  Run.prototype._rate = function (name, win) {
    var h = this.hist[name]; if (!h || h.length < 2) return 0;
    var b = h[h.length - 1], a = h[0];
    for (var i = h.length - 1; i >= 0; i--) { if (b.t - h[i].t >= win) { a = h[i]; break; } a = h[i]; }
    return b.t > a.t ? (b.v - a.v) / (b.t - a.t) : 0;
  };
  Run.prototype.eval = function (c, dt) {
    if (!c) return true;
    var self = this, r;
    if (c.all) r = c.all.map(function (x) { return self.eval(x, dt); }).every(Boolean);   // 全部を評価する(for の時計を進めるため)
    else if (c.any) r = c.any.map(function (x) { return self.eval(x, dt); }).some(Boolean);
    else if (c.not) r = !this.eval(c.not, dt);
    else if (c.sig) r = OPS[c.op || '>'](this._val(c.sig), c.value);
    else if (c.rate) r = OPS[c.op || '>'](this._rate(c.rate, c.window || 10), c.value);
    else if (c.dev) r = OPS[c.op || '>'](Math.abs(this._val(c.dev[0]) - this._val(c.dev[1])), c.value);
    else if (c.t) r = OPS[c.t](this.t, c.value);
    else if (c.since) r = this.marks[c.since] != null && OPS[c.op || '>'](this.t - this.marks[c.since], c.value);
    else if (c.mark) r = this.marks[c.mark] != null;
    else if (c.action) {
      var n = this.actions.filter(function (a) { return a.kind.indexOf(c.action) === 0 && (c.within == null || self.t - a.t <= c.within); }).length;
      r = n >= (c.count || 1);
    } else r = false;
    if (c['for']) {   // 続いた時間
      var k = this.timers.get(c) || 0;
      k = r ? k + dt : 0; this.timers.set(c, k);
      r = k >= c['for'];
    }
    return r;
  };

  Run.prototype._do = function (acts) {
    var self = this, sim = this.sim, ad = this.ad;
    (acts || []).forEach(function (a) {
      if (a.fault) {
        var spec = clone(a.fault);
        if (spec.pick) { spec[spec.pick.key] = spec.pick.from[Math.floor(self.rnd() * spec.pick.from.length)]; delete spec.pick; }
        var id = ad.inject(sim, spec);
        self.faults[a.as || id] = id;
        if (a.rampTo != null && ad.setFault) self.ramps.push({ id: id, from: spec.value || 0, to: a.rampTo, t0: self.t, sec: a.rampSec || 60 });
        self._emit({ type: 'fault', spec: spec, id: id, hidden: a.hidden !== false });   // 訓練中は盤に出さない(教官用の記録)
      }
      if (a.clear && self.faults[a.clear] != null) { ad.clear(sim, self.faults[a.clear]); delete self.faults[a.clear]; }
      if (a.env) Object.keys(a.env).forEach(function (k) { ad.env[k](sim, a.env[k]); });
      if (a.demand) {
        // frac は始めた時の出力(定格)に対する割合、rampPctMin はその割合の 1 分あたりの変化
        var cur = self._val('grid.demandMW'), mw = a.demand.frac != null ? self.mw0 * a.demand.frac : a.demand.mw;
        var rate = a.demand.rampPctMin ? self.mw0 * a.demand.rampPctMin / 100 : a.demand.rampMWmin;
        if (isFinite(mw)) {
          if (rate && isFinite(cur)) self.demandRamp = { from: cur, to: mw, rate: rate / 60, t0: self.t };
          else ad.demand(sim, mw);
        }
      }
      if (a.say) self._emit({ type: 'say', role: a.say.role || 'RO', text: a.say.text, voice: voiceId({ role: a.say.role || 'RO', text: a.say.text, voice: a.say.voice }), expect: a.say.expect || null });
      if (a.annunciate) self._emit({ type: 'annunciate', id: a.annunciate, on: a.on !== false });
      if (a.mark) { self.marks[a.mark] = self.t; self._emit({ type: 'phase', id: a.mark }); }
      if (a.end) self._end(a.end, a.reason || null);
    });
  };
  Run.prototype._end = function (res, reason) {
    if (this.status !== 'running') return;
    this.status = res; this.result = { result: res, reason: reason, t: this.t, actions: this.actions.slice(), marks: Object.assign({}, this.marks) };
    this._emit({ type: 'end', result: res, reason: reason });
  };

  Run.prototype.tick = function (dt) {
    if (this.status !== 'running') return this.status;
    this.t += dt;
    var self = this, d = this.def;
    // 需要の傾斜・故障の進み
    if (this.demandRamp) {
      var r = this.demandRamp, step = r.rate * (this.t - r.t0), v = r.to > r.from ? Math.min(r.to, r.from + step) : Math.max(r.to, r.from - step);
      this.ad.demand(this.sim, v); if (v === r.to) this.demandRamp = null;
    }
    this.ramps = this.ramps.filter(function (q) {
      var f = Math.min(1, (self.t - q.t0) / q.sec); self.ad.setFault(self.sim, q.id, q.from + (q.to - q.from) * f); return f < 1;
    });
    // 信号
    this.sig = this.ad.signals(this.sim, this.extra());
    // 始めた時の出力(定格の状態から始めるシナリオでは定格)に対する今の出力。号機によらず割合で書けるように
    if (this.mw0 == null && num(this.sig['gen.mw']) > 0) this.mw0 = num(this.sig['gen.mw']);
    if (this.mw0) this.sig['gen.frac'] = num(this.sig['gen.mw']) / this.mw0;
    Object.keys(this.watch).forEach(function (n) {
      var h = self.hist[n] || (self.hist[n] = []); h.push({ t: self.t, v: self._val(n) });
      while (h.length > 2 && self.t - h[0].t > 130) h.shift();
    });
    // 炉の周期(出力が e 倍になる秒)は、どの炉でも出力の変化から出す
    var pr = this._rate('core.power', 20), p = this._val('core.power');
    this.sig['core.periodS'] = p > 1e-6 && Math.abs(pr) > 1e-7 ? p / pr : Infinity;
    if (this.strict && !this._tightened) this._tighten();
    // 段(timeline)
    (d.timeline || []).forEach(function (e, i) {
      var key = e.id || ('#' + i);
      if (self.fired[key] && e.once !== false) return;
      var go = e.at != null ? self.t >= e.at : self.eval(e.when, dt);
      if (go && e.repeat && self.fired[key] != null && self.t - self.fired[key] < e.repeat) go = false;
      if (go) { self.fired[key] = self.t; self._do(e.do); }
    });
    if (this.status !== 'running') return this.status;
    // 物理の限界(失敗・注意)
    (d.limits || []).forEach(function (L) {
      var on = self.eval(L.when, dt);
      if (on && !self.limitOn[L.id]) {
        self.limitOn[L.id] = true;
        self._emit({ type: 'limit', id: L.id, severity: L.severity || 'fail', text: L.text });
        if (L.alarm) self._emit({ type: 'annunciate', id: L.alarm, on: true });
        if (L.say) self._emit({ type: 'say', role: L.say.role || 'RO', text: L.say.text, voice: voiceId({ role: L.say.role || 'RO', text: L.say.text, voice: L.say.voice }) });
        if ((L.severity || 'fail') === 'fail') self._end('fail', { limit: L.id, text: L.text });
      } else if (!on && self.limitOn[L.id] && (L.severity || 'fail') !== 'fail') self.limitOn[L.id] = false;
    });
    if (this.status !== 'running') return this.status;
    // 目標(必要な物が全部そろえば成功)
    var objs = d.objectives || [], need = 0, done = 0;
    objs.forEach(function (o) {
      if (!self.objDone[o.id] && self.eval(o.when, dt)) { self.objDone[o.id] = self.t; self._emit({ type: 'objective', id: o.id, text: o.text }); }
      if (o.required !== false) { need++; if (self.objDone[o.id] != null) done++; }
    });
    if (need && done === need && !(d.end && d.end.manual)) this._end('success', null);
    if (d.maxSimSec && this.t >= d.maxSimSec && this.status === 'running') this._end('timeout', null);
    return this.status;
  };
  Run.prototype.state = function () {
    return { status: this.status, t: this.t, result: this.result, objectives: Object.assign({}, this.objDone), limits: Object.assign({}, this.limitOn), faults: Object.assign({}, this.faults), signals: this.sig };
  };

  /* 審査(難易度 4): 物理の限界(limits)までの余裕を、始めた時の値から測って strict の割合だけ小さくする。
   * 限界の値そのものを「1 割」動かすと、温度・圧力のように 0 から遠い値では定格のままでも越えてしまうため、余裕の方を縮める。
   * 不等号の条件だけ(==・!= は物の有る無しなので変えない)。始めた時にもう越えている物は変えない。 */
  Run.prototype._tighten = function () {
    this._tightened = true;
    var self = this, k = this.strict, n = 0;
    (this.def.limits || []).forEach(function (L) {
      walk(L.when, function (c) {
        if (!/^[<>]=?$/.test(c.op || '>') || typeof c.value !== 'number') return;
        var x0 = c.sig ? self._val(c.sig) : c.rate ? 0 : c.dev ? 0 : NaN;
        if (c.dev) x0 = Math.abs(self._val(c.dev[0]) - self._val(c.dev[1]));
        if (!isFinite(x0)) return;
        var big = (c.op || '>').charAt(0) === '>', m = big ? c.value - x0 : x0 - c.value;
        if (!(m > 0)) return;
        c.value = big ? c.value - k * m : c.value + k * m; n++;
      });
    });
    this.tightenedCount = n;
  };

  /* ================================================================ 訓練モード(ランダム故障)
   * def.random = { everySec:[最短,最長], pool:[{ weight, plants:[…], do:[…] }], stableWhen: 条件 }(plants が無い物は全号機)
   * 安定している時だけ、決まった間隔のどこかで pool から 1 つ選んで入れる(乱数は seed で再現できる)。
   * 難易度がある時は、間隔は難易度の everySec、選ぶ物は pool の sev(重さ 1 小・2 中・3 大。無ければ 2)が難易度の範囲の物。
   * 計器の故障(fault.type が sensor)は、難易度が sensor:false なら選ばない。範囲の物が無い号機は、一番近い重さの物から選ぶ。
   * pairChance の割合で、もう 1 つ別の物を同時に入れる(複合故障)。 */
  function sevOf(p) { return p.sev || 2; }
  function isSensor(p) { return (p.do || []).some(function (a) { return a.fault && (a.fault.type === 'sensor' || a.fault.type === 'nis'); }); }   // 核計装の検出器(nis)も計器の故障
  function pickW(pool, rnd) {
    var tot = pool.reduce(function (s, p) { return s + (p.weight || 1); }, 0), x = rnd() * tot;
    for (var i = 0; i < pool.length; i++) { x -= (pool[i].weight || 1); if (x <= 0) return pool[i]; }
    return pool[pool.length - 1];
  }
  function diffPool(pool, D) {
    if (!D) return pool;
    var ok = D.sensor ? pool : pool.filter(function (p) { return !isSensor(p); });
    if (!ok.length) ok = pool;
    var dist = function (p) { var v = sevOf(p); return v < D.sev[0] ? D.sev[0] - v : v > D.sev[1] ? v - D.sev[1] : 0; };
    var best = Math.min.apply(null, ok.map(dist));
    return ok.filter(function (p) { return dist(p) === best; });
  }
  var baseTick = Run.prototype.tick;
  Run.prototype.tick = function (dt) {
    var st = baseTick.call(this, dt), R = this.def.random;
    if (st !== 'running' || !R || !R.pool || !R.pool.length) return st;
    var plant = this.plant, D = this.diffRandom, all = R.pool.filter(function (p) { return !p.plants || p.plants.indexOf(plant) >= 0; });
    var pool = diffPool(all, D);
    if (!pool.length) return st;
    var ev = D ? D.everySec : R.everySec;
    if (this._nextRandom == null) this._nextRandom = this.t + ev[0] + this.rnd() * (ev[1] - ev[0]);
    if (this.t >= this._nextRandom && this.eval(R.stableWhen, 0)) {
      var pick = pickW(pool, this.rnd);
      this._do(pick.do);
      if (D && D.pairChance && this.rnd() < D.pairChance) {
        // 2 つ目は同じ重さの別の物。無い号機は、1 段軽い物まで広げる
        var rest = diffPool(all, { sev: [D.sev[0] - 1, D.sev[1]], sensor: D.sensor }).filter(function (p) { return p !== pick; });
        if (rest.length) this._do(pickW(rest, this.rnd).do);
      }
      this._nextRandom = this.t + ev[0] + this.rnd() * (ev[1] - ev[0]);
    }
    return this.status;
  };

  var api = { SCHEMA: SCHEMA, ADAPTERS: ADAPTERS, voiceId: voiceId, create: function (def, opts) { return new Run(def, opts || {}); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.PPSScenario = api;
})(typeof window !== 'undefined' ? window : globalThis);
