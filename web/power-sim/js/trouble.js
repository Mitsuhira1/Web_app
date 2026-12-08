/*
 * power-plant-sim / trouble system
 * トラブル対応システム: 故障注入の定義ライブラリと発生・評価マネージャ。
 * 設計は DESIGN-trouble.md。純JavaScript・依存なし (ブラウザ window.TroubleSys / Node 両対応)。
 * トラブルは演出ではなく、エンジン (engine.js) の注入APIを通した故障パラメータであり、
 * 現象はエンジンの式から出る。本モジュールは「いつ・何を・どれだけ注入するか」と
 * 「運転員がどう対処したかの記録・評価」だけを担う。
 */
(function (global) {
  'use strict';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

  // ---------------------------------------------------------------- トラブル定義
  // faults の value は「目標値」。rampSec>0 のものは管理側が徐々にランプさせる。
  // valueFrom: 'turbineValve' | 'feedValve' は注入時点の現在開度で固着させる。
  var TROUBLES = [
    // ---------- 小トラブル ----------
    {
      id: 'S1', name: '分離器圧力計ドリフト', level: 'small', plants: ['rbmk1000'],
      summary: '圧力計 (計装チャンネル) が一定率でずれ続ける。プラント自体は正常。',
      precursor: null,
      faults: [{ type: 'sensor', channel: 'pressure', mode: 'drift', value: 0.0006 }],
      escalation: null,
      detection: '圧力指示だけが上がり続け、水位・温度・出力・バイパス動作が伴わない。飽和温度と圧力の対応も合わない。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 600 && !s.azActive && !s.turbineTripped; },
      unnecessaryTripIfAz: true,
      debrief: '故障は圧力計のドリフトのみで、プラントは正常でした。関連量との矛盾で見抜き、運転を継続するのが正解です。'
    },
    {
      id: 'S2', name: '主循環ポンプ性能劣化', level: 'small', plants: ['rbmk1000'],
      summary: '運転中ポンプ1台分の性能が徐々に低下する (羽根車劣化/キャビテーション気味)。',
      precursor: { leadSec: 180, note: '振動が流量低下より先に上昇する', faults: [] },
      faults: [{ type: 'pump.degrade', value: 0.22, rampSec: 600 }],
      escalation: { afterSec: 900, note: '劣化が進行する', faults: [{ type: 'pump.degrade', value: 0.45, rampSec: 300 }] },
      detection: '振動の上昇が先行し、やがて循環流量が指令台数の割に合わなくなる。',
      mitigateWhen: function (s, ctx) { return ctx.hasAction('PUMP_START') || s.trueValues.powerFrac < 0.85; },
      unnecessaryTripIfAz: true,
      vib: function (inst) { return inst.phase === 'precursor' ? 8 : 2 + inst.currentValue('pump.degrade') * 45; },
      debrief: 'ポンプ性能劣化でした。予備ポンプの起動か出力低下で流量余裕を回復するのが対処です。放置すると劣化が進みます。'
    },
    {
      id: 'S3', name: '給水弁固着', level: 'small', plants: ['rbmk1000'],
      summary: '給水調節弁が現在開度で固着し、自動も手動も効かなくなる。',
      precursor: { leadSec: 120, note: '水位偏差が徐々に広がる', faults: [] },
      faults: [{ type: 'valve.feedStuck', valueFrom: 'feedValve' }],
      escalation: null,
      detection: '給水流量が指令に追随せず、分離器水位の偏差が時間とともに広がる。',
      mitigateWhen: function (s) { return Math.abs(s.feedFlowFrac - s.thermalFrac) < 0.08 && Math.abs(s.drumLevelTrue) < 0.45; },
      unnecessaryTripIfAz: true,
      debrief: '給水弁の固着でした。弁が動かない以上、蒸気量 (出力) を給水量に合わせて釣り合い点を作るのが対処です。'
    },
    {
      id: 'S4', name: 'タービン弁スティック', level: 'small', plants: ['rbmk1000'],
      summary: 'タービン加減弁が現在開度で固着する。',
      precursor: { leadSec: 60, note: '電気出力が負荷設定の変更に応答しなくなる', faults: [] },
      faults: [{ type: 'valve.turbineStuck', valueFrom: 'turbineValve' }],
      escalation: null,
      detection: '負荷設定を変えても電気出力と蒸気流量が動かない。圧力は棒操作にだけ応答する。',
      mitigateWhen: function (s, ctx) { return s.turbineTripped || (s.trueValues.drumPressureMPa < 7.45 && ctx.tSinceMain > 120); },
      unnecessaryTripIfAz: true,
      debrief: 'タービン弁のスティックでした。圧力を棒で保持して継続するか、タービンを止めて切り離すのが対処です。'
    },
    {
      id: 'S5', name: '出力レンジ検出器の感度低下', level: 'small', plants: ['rbmk1000'],
      summary: '核計装の出力レンジ 3 チャンネルのうち 1 本 (PR-B) の感度が下がる。プラント自体は正常。',
      precursor: null,
      faults: [{ type: 'nis', channel: 'PR-B', mode: 'gain', value: 0.8 }],
      escalation: null,
      detection: '核計装の偏差大の警報。PR-B だけが低く、PR-A・PR-C・中間レンジ・熱出力は合っている。中性子束の指示は残り 2 本の中央値で続く。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 300 && !s.azActive; },
      unnecessaryTripIfAz: true,
      debrief: '出力レンジの検出器 1 本の感度低下でした。残りのチャンネルと熱出力で正しいと確かめ、出力はそのまま続けるのが正解です。'
    },
    // ---------- 中トラブル ----------
    {
      id: 'M1', name: '主循環ポンプ1台トリップ', level: 'medium', plants: ['rbmk1000'],
      summary: '振動高の前兆の後、運転中ポンプが1台トリップする。',
      precursor: { leadSec: 120, note: '振動高が先行する', faults: [{ type: 'pump.degrade', value: 0.10 }] },
      mainReplacesPrecursor: true,
      faults: [{ type: 'pump.trip', value: 1 }],
      escalation: { afterSec: 600, note: '流量低・高出力が続くと2台目がトリップする', faults: [{ type: 'pump.trip', value: 2 }] },
      detection: '振動の上昇が前兆。その後に流量が段差状に落ちる。',
      mitigateWhen: function (s, ctx) { return ctx.hasAction('PUMP_START') || s.trueValues.powerFrac < 0.78; },
      vib: function (inst) { return inst.phase === 'precursor' ? 16 : 5; },
      debrief: 'ポンプ1台トリップでした。予備ポンプを起動するか、残りの流量に見合う出力まで下げるのが対処です。高出力のまま放置すると2台目も失います。'
    },
    {
      id: 'M2', name: '主蒸気小漏れ', level: 'medium', plants: ['rbmk1000'],
      summary: '主蒸気系の小漏れ。圧力が徐々に抜け、給水が追いつこうとする。',
      precursor: { leadSec: 90, note: '圧力の緩やかな低下と給水流量の増加', faults: [{ type: 'leak.steam', value: 0.03, rampSec: 90 }] },
      faults: [{ type: 'leak.steam', value: 0.10, rampSec: 120 }],
      escalation: { afterSec: 900, note: '漏れが拡大する', faults: [{ type: 'leak.steam', value: 0.22, rampSec: 300 }] },
      detection: '出力が同じなのに分離器圧力が下がり続け、給水流量が蒸気量より多い状態が続く。',
      mitigateWhen: function (s) { return s.trueValues.powerFrac < 0.72 || s.turbineTripped; },
      debrief: '主蒸気の小漏れでした。漏れ量と釣り合う出力まで下げるのが対処で、拡大する場合はトリップして切り離します。'
    },
    {
      id: 'M3', name: '制御棒1群固着', level: 'medium', plants: ['rbmk1000'],
      summary: '制御棒の一部が挿入上限 0.72 で固着し、AZ-5 でも全挿入にならない。',
      precursor: { leadSec: 60, note: '棒位置が指令に対して上限に張り付く', faults: [] },
      faults: [{ type: 'rod.stuck', value: 0.72 }],
      escalation: null,
      detection: '棒を動かしても位置が 0.72 で止まる。ORM の読みと実際の余裕がずれる。',
      mitigateWhen: function (s) { return s.trueValues.powerFrac < 0.60; },
      debrief: '制御棒の固着でした。スクラムの効きが浅くなる前提で、出力を抑えて余裕を確保するのが対処です。低出力・低ORM条件では特に危険です。'
    },
    {
      id: 'M4', name: '電源1系統喪失', level: 'medium', plants: ['rbmk1000'],
      summary: '所内電源1系統を喪失し、その系統のポンプ2台と給水能力の一部を失う。',
      precursor: null,
      faults: [{ type: 'pump.trip', value: 2 }, { type: 'feed.capacity', value: 0.55 }],
      escalation: null,
      detection: 'ポンプ2台が同時に止まり、給水流量の上限が下がる。電気系の異常が起点。',
      mitigateWhen: function (s, ctx) { return (ctx.hasAction('PUMP_START') && s.trueValues.powerFrac < 0.85) || s.trueValues.powerFrac < 0.70; },
      debrief: '電源1系統喪失でした。健全な系統の予備ポンプを起動し、給水能力に見合う出力まで下げるのが対処です。'
    },
    // ---------- 大トラブル ----------
    {
      id: 'L1', name: '主循環ポンプ複数台停止', level: 'large', plants: ['rbmk1000'],
      summary: '運転中ポンプのうち4台が同時に停止する。RBMKでは流量低下が正の反応度になる。',
      precursor: null,
      faults: [{ type: 'pump.trip', value: 4 }],
      escalation: null,
      detection: '流量の急落。ボイド率上昇に伴い出力が上がり始める。',
      mitigateWhen: function (s) { return s.azActive; },
      debrief: 'ポンプ複数台停止でした。正のボイド係数があるため、ためらわず AZ-5 で止めるのが唯一の正解です。'
    },
    {
      id: 'L2', name: '配管破断 (LOCA相当)', level: 'large', plants: ['rbmk1000'],
      summary: '小漏れの前兆の後に配管が破断し、冷却材と蒸気が同時に失われる。',
      precursor: { leadSec: 180, note: '小漏れ: 圧力・水位の緩やかな低下', faults: [{ type: 'leak.coolant', value: 0.002 }, { type: 'leak.steam', value: 0.03 }] },
      faults: [{ type: 'leak.coolant', value: 0.02, rampSec: 30 }, { type: 'leak.steam', value: 0.15, rampSec: 30 }],
      escalation: null,
      detection: '前兆期は圧力と水位の緩やかな低下。破断後は水位が急落する。',
      mitigateWhen: function (s) { return s.azActive && s.turbineTripped; },
      debrief: '配管破断でした。AZ-5 とタービントリップで発熱と蒸気消費を止め、水位の喪失を最小にするのが対処です (ECCS応答は本エンジン未実装)。'
    },
    {
      id: 'L3', name: '全交流電源喪失', level: 'large', plants: ['rbmk1000'],
      summary: '所内交流電源を全て失い、ポンプ全停・給水停止・タービントリップが同時に起きる。',
      precursor: null,
      faults: [{ type: 'power.loss' }],
      escalation: null,
      detection: '全ポンプ停止と給水喪失が同時。残るのは崩壊熱と自然循環のみ。',
      mitigateWhen: function (s) { return s.azActive; },
      debrief: '全交流電源喪失でした。AZ-5 で核分裂を止め、限られた水位の余裕の中で電源復旧を待つ局面です。'
    },
    {
      id: 'L4', name: '地震 (複合故障)', level: 'large', plants: ['rbmk1000'],
      summary: 'ポンプ2台トリップ、主蒸気漏れ、全計装チャンネルのノイズが同時に発生する。',
      precursor: null,
      faults: [
        { type: 'pump.trip', value: 2 },
        { type: 'leak.steam', value: 0.06 },
        { type: 'sensor', channel: 'pressure', mode: 'noise', value: 0.15 },
        { type: 'sensor', channel: 'level', mode: 'noise', value: 0.08 },
        { type: 'sensor', channel: 'flow', mode: 'noise', value: 0.05 },
        { type: 'sensor', channel: 'power', mode: 'noise', value: 0.03 }
      ],
      escalation: null,
      detection: '複数系統の異常が同時に出る。計器の指示が振れて読みにくい。',
      mitigateWhen: function (s) { return s.azActive; },
      debrief: '地震による複合故障でした。計器が信用できない状況でも、プラントを止める判断が先です。'
    }
  ];

  var TROUBLE_BY_ID = {};
  TROUBLES.forEach(function (t) { TROUBLE_BY_ID[t.id] = t; });

  // ---------------------------------------------------------------- マネージャ
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function TroubleManager(sim, opts) {
    opts = opts || {};
    this.sim = sim;
    this.mode = opts.mode || 'off';               // 'off' | 'scenario' | 'random' | 'manual'
    this.difficulty = opts.difficulty || 2;        // 1..4(js/difficulty.js の 見習い/運転員/当直長/審査)
    this.maxActive = 1;                            // 同時に起きていてよい故障の数(当直長は時々 2、審査はいつも 2)
    this.rng = mulberry32(opts.seed != null ? opts.seed : 12345);
    this.instances = [];                           // 全履歴 (active含む)
    this.log = [];                                 // {t, kind, msg}
    this.actions = [];                             // {t, kind, detail}
    this.scheduled = [];                           // {at, id, fired}
    this.cooldownUntil = 0;
    this.nextRandomAt = Infinity;
    this.prevState = null;
    this.vibration = 2.0;                          // 補助チャンネル: ポンプ振動 [mm/s 相当]
    if (this.mode === 'random') this._planRandom(0);
  }

  TroubleManager.prototype._log = function (kind, msg) {
    var t = this.sim.getState().t;
    this.log.push({ t: t, kind: kind, msg: msg });
    if (this.log.length > 1000) this.log.shift();
  };
  TroubleManager.prototype.setSim = function (sim) { // ICリセット等で sim が差し替わった時
    this.sim = sim; this.prevState = null;
    this.instances.forEach(function (i) { if (i.status === 'active') i.status = 'abandoned'; });
  };
  TroubleManager.prototype.schedule = function (entries) {
    var self = this;
    entries.forEach(function (e) { self.scheduled.push({ at: e.at, id: e.id, fired: false }); });
    this.mode = 'scenario';
  };
  TroubleManager.prototype.setMode = function (mode, difficulty) {
    this.mode = mode;
    if (difficulty) this.difficulty = difficulty;
    if (mode === 'random') this._planRandom(this.sim.getState().t);
  };
  TroubleManager.prototype._planRandom = function (now) {
    var d = this.difficulty, base = [1350, 900, 600, 450][d - 1] || 900;
    this.nextRandomAt = now + base * (0.7 + this.rng() * 0.6);
    this.maxActive = d >= 4 ? 2 : (d === 3 && this.rng() < 0.3 ? 2 : 1);
  };
  TroubleManager.prototype._randomTroubleId = function () {
    var pool = [];
    TROUBLES.forEach(function (t) {
      var w = 0;
      // 見習い: 小さい物だけ。運転員: 小〜中。この 2 つは計器の故障(S1 ドリフト)を出さない。当直長: 中〜大と計器。審査: 大が中心
      var d = this.difficulty, sensor = t.faults.some(function (f) { return f.type === 'sensor'; }) && t.level === 'small';
      if (t.level === 'small') w = d === 1 ? (sensor ? 0 : 10) : d === 2 ? (sensor ? 0 : 6) : d === 3 ? 2 : (sensor ? 1 : 0);
      else if (t.level === 'medium') w = d === 1 ? 0 : d === 2 ? 4 : d === 3 ? 5 : 3;
      else w = d === 3 ? 1.5 : d >= 4 ? 4 : 0;
      for (var i = 0; i < w * 2; i++) pool.push(t.id);
    }, this);
    return pool[Math.floor(this.rng() * pool.length)];
  };
  TroubleManager.prototype._isStable = function (s) {
    if (s.damaged || s.azActive || s.alarms.length > 0) return false;
    var target = s.gridDemandMW / 1000;
    return Math.abs(s.trueValues.powerFrac - target) < 0.08 && s.trueValues.powerFrac > 0.2;
  };

  // ---- 注入 ----
  TroubleManager.prototype.injectNow = function (id, opts) {
    opts = opts || {};
    var def = TROUBLE_BY_ID[id];
    if (!def) throw new Error('unknown trouble: ' + id);
    var now = this.sim.getState().t;
    var inst = { def: def, id: id, status: 'active',
      phase: (def.precursor && !opts.immediate) ? 'precursor' : 'main',
      tStart: now, tPrecursor: (def.precursor && !opts.immediate) ? now : null,
      tMain: (def.precursor && !opts.immediate) ? null : now,
      phaseEndsAt: (def.precursor && !opts.immediate) ? now + def.precursor.leadSec : null,
      applied: [],          // {faultId, spec, cur}
      tDetected: null, tMitigated: null, escalated: false, tEscalated: null,
      unnecessaryTrip: false, actionsDuring: [],
      currentValue: function (type) {
        var v = 0;
        this.applied.forEach(function (a) { if (a.spec.type === type) v = (a.cur != null ? a.cur : a.spec.value) || 0; });
        return v;
      } };
    this.instances.push(inst);
    if (inst.phase === 'precursor') {
      this._applyFaults(inst, def.precursor.faults || []);
      this._log('PRECURSOR', def.name + ': 前兆フェーズ開始');
    } else {
      this._applyFaults(inst, def.faults);
      this._log('INJECT', def.name + ' を注入');
    }
    return inst;
  };
  TroubleManager.prototype._applyFaults = function (inst, specs) {
    var self = this;
    specs.forEach(function (spec) {
      // 同種の故障が既にあれば値の更新 (進展・拡大) として扱う
      var existing = null;
      inst.applied.forEach(function (a) {
        if (a.spec.type === spec.type && (a.spec.channel || null) === (spec.channel || null)) existing = a;
      });
      var target = (spec.value != null) ? spec.value : null;
      if (spec.valueFrom === 'turbineValve') target = self.sim.turbineValve;
      if (spec.valueFrom === 'feedValve') target = self.sim.feedValve;
      if (existing) {
        existing.ramp = { from: existing.cur, to: target, rampSec: spec.rampSec || 0, elapsed: 0 };
        existing.spec = spec;
        if (!spec.rampSec) { self.sim.setFaultValue(existing.faultId, target); existing.cur = target; existing.ramp = null; }
        return;
      }
      var startVal = (spec.rampSec && target != null && spec.type !== 'sensor' && spec.type !== 'nis') ? 0 : target;   // 計器(感度・ずれ)は 0 から始めない
      var faultId = self.sim.injectFault({ type: spec.type, value: startVal, channel: spec.channel, mode: spec.mode });
      var entry = { faultId: faultId, spec: spec, cur: startVal, ramp: null };
      if (spec.rampSec && target != null && spec.type !== 'sensor' && spec.type !== 'nis')
        entry.ramp = { from: 0, to: target, rampSec: spec.rampSec, elapsed: 0 };
      inst.applied.push(entry);
    });
  };
  TroubleManager.prototype.clearInstance = function (inst, reason) {
    var self = this;
    inst.applied.forEach(function (a) { self.sim.clearFault(a.faultId); });
    inst.applied = [];
    inst.status = 'cleared';
    inst.tCleared = this.sim.getState().t;
    this._log('CLEAR', inst.def.name + ' を解除' + (reason ? ' (' + reason + ')' : ''));
    this.cooldownUntil = inst.tCleared + ([900, 600, 300, 180][this.difficulty - 1] || 600);
  };
  TroubleManager.prototype.clearAll = function () {
    var self = this;
    this.instances.forEach(function (i) { if (i.status === 'active') self.clearInstance(i); });
  };

  // ---- 毎ステップ処理 ----
  TroubleManager.prototype.tick = function (dtSim) {
    var s = this.sim.getState();
    var prev = this.prevState;
    var self = this;

    // 運転員操作の検出 (状態差分)
    var newActions = [];
    if (prev) {
      if (s.pumpsRunning > prev.pumpsRunning) newActions.push({ kind: 'PUMP_START', detail: prev.pumpsRunning + '→' + s.pumpsRunning + '台' });
      if (s.pumpsRunning < prev.pumpsRunning) newActions.push({ kind: 'PUMP_STOP', detail: prev.pumpsRunning + '→' + s.pumpsRunning + '台' });
      if (!prev.azActive && s.azActive) newActions.push({ kind: 'AZ5', detail: 'AZ-5' });
      if (!prev.turbineTripped && s.turbineTripped) newActions.push({ kind: 'TG_TRIP', detail: 'タービントリップ' });
      if (prev.feedAuto !== s.feedAuto) newActions.push({ kind: 'FEED_MODE', detail: s.feedAuto ? '給水 自動' : '給水 手動' });
      if (Math.abs(s.turbineValve - prev.turbineValve) > 0.03) newActions.push({ kind: 'TV_MOVE', detail: 'タービン弁 ' + Math.round(s.turbineValve * 100) + '%' });
      if (Math.abs(s.rodInsertion - prev.rodInsertion) > 0.03) newActions.push({ kind: 'ROD_MOVE', detail: '棒位置 ' + Math.round(s.rodInsertion * 100) + '%' });
    }
    newActions.forEach(function (a) {
      a.t = s.t;
      self.actions.push(a);
      self.instances.forEach(function (inst) {
        if (inst.status === 'active') {
          inst.actionsDuring.push(a);
          if (inst.def.unnecessaryTripIfAz && a.kind === 'AZ5') inst.unnecessaryTrip = true;
        }
      });
    });

    // 新規警報の検出 (検知時刻の材料)
    var newAlarm = false;
    if (prev) {
      var prevIds = {}; prev.alarms.forEach(function (a) { prevIds[a.id] = 1; });
      s.alarms.forEach(function (a) { if (!prevIds[a.id]) newAlarm = true; });
    }

    // シナリオ
    if (this.mode === 'scenario') {
      this.scheduled.forEach(function (e) {
        if (!e.fired && s.t >= e.at) { e.fired = true; self.injectNow(e.id); }
      });
    }
    // ランダム (運用制約つき)
    if (this.mode === 'random' && s.t >= this.nextRandomAt) {
      var nActive = this.instances.filter(function (i) { return i.status === 'active'; }).length;
      // 1 つ目は安定している時だけ。重ねる 2 つ目(当直長・審査)は、1 つ目の対応中に入る
      var go = nActive === 0 ? (s.t >= this.cooldownUntil && this._isStable(s)) : (nActive < this.maxActive && !s.damaged);
      if (go) {
        var busy = {}; this.instances.forEach(function (i) { if (i.status === 'active') busy[i.id] = 1; });
        var id = this._randomTroubleId(), n = 0;
        while (busy[id] && n++ < 20) id = this._randomTroubleId();
        if (!busy[id]) { this.injectNow(id); nActive++; }
        // 重ねる時は、1 つ目の 30〜180 秒後に 2 つ目(複合故障)。そろったら次の間隔を決め直す
        if (nActive < this.maxActive) this.nextRandomAt = s.t + 30 + this.rng() * 150;
        else this._planRandom(s.t);
      } else {
        this.nextRandomAt = s.t + 60; // 安定するまで見送る
      }
    }

    // 各インスタンスの進行
    var vibTarget = 2.0;
    this.instances.forEach(function (inst) {
      if (inst.status !== 'active') return;
      // フェーズ遷移
      if (inst.phase === 'precursor' && s.t >= inst.phaseEndsAt) {
        if (inst.def.mainReplacesPrecursor) {
          inst.applied.slice().forEach(function (a) { self.sim.clearFault(a.faultId); });
          inst.applied = [];
        }
        inst.phase = 'main'; inst.tMain = s.t;
        self._applyFaults(inst, inst.def.faults);
        self._log('MAIN', inst.def.name + ': 本フェーズ開始');
      }
      // ランプ進行
      inst.applied.forEach(function (a) {
        if (a.ramp) {
          a.ramp.elapsed += dtSim;
          var k = clamp(a.ramp.elapsed / a.ramp.rampSec, 0, 1);
          a.cur = a.ramp.from + (a.ramp.to - a.ramp.from) * k;
          self.sim.setFaultValue(a.faultId, a.cur);
          if (k >= 1) a.ramp = null;
        }
      });
      // 検知
      if (inst.tDetected == null && inst.phase === 'main' && (newAlarm || newActions.length > 0)) {
        inst.tDetected = s.t;
        self._log('DETECT', inst.def.name + ': 検知 (注入から ' + Math.round(s.t - inst.tMain) + 's)');
      }
      // 緩和と進展
      if (inst.phase === 'main') {
        var ctx = { tSinceMain: s.t - inst.tMain,
          hasAction: function (kind) { return inst.actionsDuring.some(function (a) { return a.kind === kind; }); } };
        if (inst.tMitigated == null && inst.def.mitigateWhen && inst.def.mitigateWhen(s, ctx)) {
          inst.tMitigated = s.t;
          self._log('MITIGATE', inst.def.name + ': 対処が効いた状態になった (注入から ' + Math.round(s.t - inst.tMain) + 's)');
        }
        if (!inst.escalated && inst.def.escalation && inst.tMitigated == null && (s.t - inst.tMain) > inst.def.escalation.afterSec) {
          inst.escalated = true; inst.tEscalated = s.t;
          self._applyFaults(inst, inst.def.escalation.faults);
          self._log('ESCALATE', inst.def.name + ': 放置により進展 — ' + inst.def.escalation.note);
        }
      }
      if (inst.def.vib) vibTarget = Math.max(vibTarget, inst.def.vib(inst));
    });
    this.vibration += (vibTarget - this.vibration) * (1 - Math.exp(-dtSim / 5));

    this.prevState = s;
    return s;
  };

  // ---- 報告 ----
  TroubleManager.prototype.getAuxChannels = function () {
    return { pumpVibrationMmS: Math.round(this.vibration * 10) / 10 };
  };
  TroubleManager.prototype.getReport = function () {
    return {
      mode: this.mode, difficulty: this.difficulty,
      log: this.log.slice(),
      actions: this.actions.slice(),
      aux: this.getAuxChannels(),
      instances: this.instances.map(function (i) {
        return { id: i.id, name: i.def.name, level: i.def.level, status: i.status, phase: i.phase,
          tStart: i.tStart, tPrecursor: i.tPrecursor, tMain: i.tMain,
          detectSec: (i.tDetected != null && i.tMain != null) ? Math.round(i.tDetected - i.tMain) : null,
          mitigateSec: (i.tMitigated != null && i.tMain != null) ? Math.round(i.tMitigated - i.tMain) : null,
          escalated: i.escalated, unnecessaryTrip: i.unnecessaryTrip,
          actions: i.actionsDuring.map(function (a) { return { t: a.t, kind: a.kind, detail: a.detail }; }),
          detection: i.def.detection, debrief: i.def.debrief };
      })
    };
  };

  var api = { TROUBLES: TROUBLES, TROUBLE_BY_ID: TROUBLE_BY_ID, TroubleManager: TroubleManager,
              createManager: function (sim, opts) { return new TroubleManager(sim, opts); } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.TroubleSys = api;
})(typeof window !== 'undefined' ? window : globalThis);
