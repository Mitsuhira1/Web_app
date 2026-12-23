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
      precursor: { leadSec: 180, note: '振動が流量低下より先に上昇する', faults: [{ type: 'mcp.vib', value: 4 }] },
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
      precursor: { leadSec: 120, note: '振動高が先行する', faults: [{ type: 'mcp.vib', value: 5 }, { type: 'pump.degrade', value: 0.10 }] },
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
      debrief: '配管破断でした。AZ-5 とタービントリップで発熱と蒸気消費を止め、減圧して ECCS で水位を戻すのが対処です。減圧が終わると漏えいも止まるので、作業依頼で配管を直します。'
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

  // ---------------------------------------------------------------- 2・3・8〜10号機 (2026-12-11)
  // 各号機の計算に入っている故障 (js/plants/faults.js の faultTypes) だけで組む。値は tools/test_faults.js とシナリオに合わせた。
  // 固着 (valve.*Stuck・igv.stuck・gv.stuck) は value を書かない: 号機の計算が入れた時点の開度で固める。
  function notTripped(s) { return !s.scramActive && !s.turbineTripped && !s.gtTripped && s.burning !== false; }
  function quietFor(sec) { return function (s, ctx) { return ctx.tSinceMain > sec && notTripped(s); }; }
  TROUBLES.push(
    // ---- 2号機 PWR
    { id: 'P-S1', name: '加圧器圧力計ドリフト', level: 'small', plants: ['pwr'],
      faults: [{ type: 'sensor', channel: 'pressure', mode: 'drift', value: 0.002 }],
      detection: '圧力の指示だけが上がり続け、スプレイが動いて本当の圧力は下がる。加圧器の水位・温度と合わない。',
      mitigateWhen: quietFor(600),
      debrief: '加圧器圧力計のドリフトでした。圧力制御が指示に従うので、本当の圧力は逆に下がります。手動の制御に切り替えて関連量で保つのが正解です。' },
    { id: 'P-S2', name: 'SG水位計ドリフト', level: 'small', plants: ['pwr'],
      faults: [{ type: 'sensor', channel: 'sgLevel', mode: 'drift', value: 0.0003 }],
      detection: 'SG水位の指示が上がり、給水制御が給水を絞る。給水流量と蒸気流量が合わない。',
      mitigateWhen: quietFor(600),
      debrief: 'SG水位計のドリフトでした。給水制御が指示に従うので本当の水位が下がります。給水を手動にして、給水流量と蒸気流量を合わせるのが正解です。' },
    { id: 'P-S3', name: '一次冷却材ポンプ性能低下', level: 'small', plants: ['pwr'],
      faults: [{ type: 'pump.degrade', target: 'rcp', value: 0.3, rampSec: 600 }],
      detection: '一次冷却材流量がゆっくり下がり、炉心の出入口の温度差が広がる。',
      mitigateWhen: function (s, ctx) { return notTripped(s) && (s.powerFrac < 0.93 || ctx.tSinceMain > 1200); },
      debrief: '一次冷却材ポンプの性能低下でした。流量に見合う出力まで下げて運転を続けるのが正解です。' },
    { id: 'P-S4', name: '給水弁固着', level: 'small', plants: ['pwr'],
      faults: [{ type: 'valve.feedStuck' }],
      detection: '給水の指令を変えても給水流量が変わらない。出力を変えるとSG水位がずれていく。',
      mitigateWhen: quietFor(600),
      debrief: '給水弁の固着でした。固まった給水量に見合う出力で運転するのが正解です。' },
    { id: 'P-S5', name: 'タービン弁固着', level: 'small', plants: ['pwr'],
      faults: [{ type: 'valve.turbineStuck' }],
      detection: '電気出力が指令の変更に応じない。',
      mitigateWhen: quietFor(600),
      debrief: 'タービン弁の固着でした。出力を変えずに保つか、必要ならタービンを止めるのが正解です。' },
    { id: 'P-M1', name: '主給水ポンプ能力低下', level: 'medium', plants: ['pwr'],
      faults: [{ type: 'feed.capacity', value: 0.7 }],
      detection: '給水流量が蒸気流量に追いつかず、SG水位が下がり続ける。',
      mitigateWhen: function (s) { return notTripped(s) && s.powerFrac < 0.78; },
      debrief: '主給水ポンプの能力低下 (定格の約77%まで) でした。給水が追いつく所まで出力を下げるのが正解です。' },
    { id: 'P-M3', name: '復水配管 破断', level: 'medium', plants: ['pwr'],
      faults: [{ type: 'cond.rupture' }],
      detection: '火災報知器が動作し、脱気器の水位が下がり続ける。復水の流量に対して脱気器に入る水が少ない。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 300 && !!s.scramActive; },
      debrief: '低圧給水加熱器から脱気器への復水配管の破断でした (美浜 3号 2004 年と同じ箇所)。脱気器水位が下がって給水が続かなくなる前に緊急負荷降下し、復水ポンプを止めて流出を止めるのが正解です。美浜 3号では約 6 分後に「給水<蒸気流量不一致」で原子炉が自動停止しました。' },
    { id: 'P-M4', name: '復水配管 破断 + 補助給水 出口弁 開かず', level: 'large', plants: ['pwr'],
      faults: [{ type: 'cond.rupture' }, { type: 'afw.valveStuck' }],
      detection: '火災報知器が動作し、脱気器の水位が下がる。原子炉停止後、補助給水 出口弁 A・C の開指令に開度が追従しない。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 600 && !!s.scramActive && s.sgLevelFrac > 0.62; },
      debrief: '美浜 3号 2004 年と同じ、復水配管の破断に補助給水の出口弁 2 台が開かない故障が重なった事象でした。開く B・D 系とタービン動補助給水で SG 水位を保つのが正解です。' },
    { id: 'P-M2', name: 'ほう素の希釈', level: 'medium', plants: ['pwr'],
      faults: [{ type: 'boron.dilution', value: 3 }],
      detection: 'ほう素濃度が下がり、出力と平均温度がゆっくり上がる。',
      mitigateWhen: quietFor(600),
      debrief: '一次冷却材へ純水が入るほう素の希釈でした。補給の系統を止め、必要ならほう酸を入れて出力を戻すのが正解です。' },
    { id: 'P-L1', name: '一次冷却材ポンプ1台トリップ', level: 'large', plants: ['pwr'],
      faults: [{ type: 'rcp.trip', value: 1 }],
      detection: '一次冷却材流量が急に下がる。定格近くでは流量低で原子炉がトリップする。',
      mitigateWhen: function (s) { return !!s.scramActive; },
      debrief: '一次冷却材ポンプ1台のトリップでした。定格運転中は原子炉トリップになります。トリップ後の手順で冷却を確かめるのが正解です。' },
    { id: 'P-M5', name: '外部電源喪失', level: 'medium', plants: ['pwr'],
      faults: [{ type: 'grid.loss' }],
      detection: '発電機の遮断器が開き、一次冷却材ポンプ・復水ポンプ・循環水ポンプが止まって原子炉がトリップする。非常用ディーゼル A・B が自動起動して非常用母線に並列する。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 300 && !!s.scramActive && s.sgLevelFrac > 0.5; },
      debrief: '外部電源の喪失でした。原子炉トリップと非常用ディーゼルの並列・負荷投入を確かめ、補助給水で SG 水位を保って自然循環で除熱するのが正解です。' },
    { id: 'P-L2', name: '全交流電源喪失 (SBO)', level: 'large', plants: ['pwr'],
      faults: [{ type: 'grid.loss' }, { type: 'edg.fail', value: 2 }],
      detection: '外部電源を失ったうえ、非常用ディーゼル A・B が起動しない。電動の補助給水・充てん・補機冷却水が止まり、RCP シールから漏えいが始まる。蓄電池の残量が減っていく。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 3600 && s.sgLevelFrac > 0.5; },
      debrief: '全交流電源喪失でした。蓄電池が残っているあいだに、タービン動補助給水で SG 水位を保って除熱を続けるのが正解です。蓄電池が尽きるとタービン動補助給水も制御できなくなり、SG が乾くと 1 次系の温度が上がり始めます (福島第一 2011 年の教訓。米国の規則 10 CFR 50.63 は 4〜8 時間の対処能力を求める)。' },
    { id: 'P-L3', name: 'SG 伝熱管破断 (SGTR)', level: 'large', plants: ['pwr'],
      faults: [{ type: 'sgtr', value: 40 }],
      detection: '加圧器の水位と圧力が下がり続け、充てんでは追いつかない。SG-1 の水位だけが上がる。加圧器圧力低で原子炉トリップと安全注入が入る。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 1200 && (s.sgtrKgS || 0) < 3 && s.fuelTempC < 1100; },
      debrief: 'SG 伝熱管の破断でした。水位の上がる SG-1 を破損 SG と見極め、主蒸気隔離弁と給水・補助給水を閉じて隔離し、健全な SG で一次系を冷やしてから加圧器の逃がし弁やスプレイで一次系を破損 SG の圧力より下げると漏えいが止まります (美浜 2号 1991 年、ギネイ 1982 年)。破損 SG を満水にすると蒸気配管に水が入り、主蒸気逃がし弁から放射性物質が出ます。' },
    { id: 'P-L4', name: '加圧器逃がし弁 開固着', level: 'large', plants: ['pwr'],
      faults: [{ type: 'valve.porvStuck', value: 1 }],
      detection: '一次圧力が下がり続け、原子炉トリップと安全注入が入る。逃がし弁の灯は「閉」のままだが、逃がしタンク PRT の圧力・温度・水位が上がる。圧力が飽和まで下がると、一次系の水が減っているのに加圧器の水位は上がる。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 600 && (s.porvKgS || 0) < 0.5 && (s.subcoolK || 0) > 20 && s.fuelTempC < 1100; },
      debrief: '加圧器逃がし弁の開固着でした。灯は弁の位置でなく指令で点くので「閉」を示します。逃がしタンクの圧力・温度で漏れを見抜き、元弁を閉じ、安全注入を続けるのが正解です。加圧器の水位が上がったことだけを見て安全注入を止めると、一次系が沸騰し、炉心の水が減ります (スリーマイル島 2号 1979 年)。' },
    // ---- 3号機 BWR
    { id: 'B-S1', name: '原子炉圧力計ドリフト', level: 'small', plants: ['bwr'],
      faults: [{ type: 'sensor', channel: 'pressure', mode: 'drift', value: 0.001 }],
      detection: '圧力の指示だけが動き、圧力制御がタービン弁を動かす。発電機出力と蒸気流量が合わない。',
      mitigateWhen: quietFor(600),
      debrief: '原子炉圧力計のドリフトでした。圧力制御が指示に従って弁を動かします。関連量との食い違いで見抜くのが正解です。' },
    { id: 'B-S2', name: '原子炉水位計ドリフト', level: 'small', plants: ['bwr'],
      faults: [{ type: 'sensor', channel: 'level', mode: 'drift', value: 0.001 }],
      detection: '水位の指示は保たれているのに、給水流量が蒸気流量より少ない状態が続く。',
      mitigateWhen: quietFor(600),
      debrief: '原子炉水位計のドリフトでした。給水制御が指示に従うので本当の水位が下がります。給水を手動にして流量を合わせるのが正解です。' },
    { id: 'B-S3', name: '再循環ポンプ性能低下', level: 'small', plants: ['bwr'],
      faults: [{ type: 'pump.degrade', value: 0.3, rampSec: 600 }],
      detection: '炉心流量がゆっくり下がり、出力もそれに連れて下がる。',
      mitigateWhen: quietFor(900),
      debrief: '再循環ポンプの性能低下でした。流量に見合う出力で運転を続けるのが正解です。' },
    { id: 'B-S4', name: '給水弁固着', level: 'small', plants: ['bwr'],
      faults: [{ type: 'valve.feedStuck' }],
      detection: '給水の指令を変えても給水流量が変わらない。出力を変えると水位がずれていく。',
      mitigateWhen: quietFor(600),
      debrief: '給水弁の固着でした。固まった給水量に見合う出力で運転するのが正解です。' },
    { id: 'B-M1', name: '給水加熱器の喪失', level: 'medium', plants: ['bwr'],
      faults: [{ type: 'feed.heaterLoss', value: 30 }],
      detection: '給水温度が下がり、炉心入口が冷えて出力が上がる。',
      mitigateWhen: function (s) { return notTripped(s) && s.powerFrac < 1.02; },
      debrief: '給水加熱器の喪失でした。冷たい給水で出力が上がるので、制御棒を入れて出力を戻し、加熱器を入れ直すのが正解です。' },
    { id: 'B-M2', name: '主蒸気隔離弁1系列の誤閉', level: 'medium', plants: ['bwr'],
      faults: [{ type: 'msiv.spuriousClose', value: 1 }],
      detection: '主蒸気の1系列が閉じ、原子炉圧力が上がる。',
      mitigateWhen: quietFor(300),
      debrief: '主蒸気隔離弁1系列の誤閉でした。残り3系列で流せる所まで出力を下げるのが正解です。' },
    { id: 'B-M3', name: '再循環ポンプ1台トリップ', level: 'medium', plants: ['bwr'],
      faults: [{ type: 'recirc.trip' }],
      detection: '炉心流量と出力が急に下がる。',
      mitigateWhen: quietFor(300),
      debrief: '再循環ポンプ1台のトリップでした。スクラムはしません。残り1台で運転できる範囲を守り、出力と流量の関係を確かめるのが正解です。' },
    { id: 'B-L1', name: '主蒸気隔離弁の全閉とスクラム不動作', level: 'large', plants: ['bwr'],
      faults: [{ type: 'rod.scramFail', value: 0.9 }, { type: 'msiv.spuriousClose', value: 4 }],
      detection: '主蒸気隔離弁が全て閉じてスクラムが出るが、制御棒が入り切らず出力が残る。',
      mitigateWhen: function (s) { return s.rodInsertion > 0.99 && s.powerFrac < 0.05; },
      debrief: '主蒸気隔離弁の全閉で、スクラムが不動作になる事故 (ATWS) でした。再循環ポンプを止めて出力を下げ、制御棒を手で入れるのが正解です。' },
    { id: 'B-M4', name: '外部電源喪失', level: 'medium', plants: ['bwr'],
      faults: [{ type: 'grid.loss' }],
      detection: '再循環ポンプ・給水ポンプ・復水ポンプが止まり、RPS 母線の無電圧でスクラムと主蒸気隔離弁の閉止が起きる。非常用ディーゼル A・B・H が自動起動する。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 300 && !!s.scramActive && s.waterLevelTrueM > -2; },
      debrief: '外部電源の喪失でした。スクラムと MSIV 閉を確かめ、逃し安全弁で圧力を保ちながら RCIC や HPCS で水位を保つのが正解です。' },
    { id: 'B-L2', name: '全交流電源喪失 (SBO)', level: 'large', plants: ['bwr'],
      faults: [{ type: 'grid.loss' }, { type: 'edg.fail', value: 3 }],
      detection: '外部電源を失ったうえ、非常用ディーゼル A・B・H が起動しない。HPCS・LPCS・RHR は使えず、注水できるのはタービン駆動の RCIC だけ。蓄電池の残量が減っていく。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 3600 && s.waterLevelTrueM > -2; },
      debrief: '全交流電源喪失でした。蓄電池が残っているあいだに RCIC で水位を保つのが正解です。蓄電池が尽きると RCIC も止まり、注水がなくなって約 1 時間で炉心が露出し始めます (福島第一 2011 年の教訓)。' },
    // ---- 8号機 汽力
    { id: 'T-S1', name: 'ドラム水位計ドリフト', level: 'small', plants: ['steam'],
      faults: [{ type: 'sensor', channel: 'level', mode: 'drift', value: 0.3 }],
      detection: 'ドラム水位の指示は保たれているのに、給水流量が蒸気流量より少ない状態が続く。',
      mitigateWhen: quietFor(600),
      debrief: 'ドラム水位計のドリフトでした。給水制御が指示に従うので本当の水位がずれます。給水を手動にして流量を合わせるのが正解です。' },
    { id: 'T-S2', name: '主蒸気圧力計ドリフト', level: 'small', plants: ['steam'],
      faults: [{ type: 'sensor', channel: 'pressure', mode: 'drift', value: 0.001 }],
      detection: '圧力の指示だけが動き、ボイラマスタが燃料を動かす。出力や蒸気温度と合わない。',
      mitigateWhen: quietFor(600),
      debrief: '主蒸気圧力計のドリフトでした。ボイラマスタが指示に従って燃料を動かします。手動にして関連量で保つのが正解です。' },
    { id: 'T-S3', name: '給水ポンプ性能低下', level: 'small', plants: ['steam'],
      faults: [{ type: 'pump.degrade', value: 0.5, rampSec: 600 }],   // 0.3 では定格でも余裕の中に収まり、何も起きなかった
      detection: '送れる量が定格に足りなくなり、機器は止まっていないのにランバックが動く。',
      mitigateWhen: quietFor(900),
      debrief: '給水ポンプの性能低下でした。給水が追いつく出力で運転を続けるのが正解です。' },
    { id: 'T-S4', name: '給水弁固着', level: 'medium', plants: ['steam'],   // 汽力は放っておくと数分でドラム水位の異常で止まるので中
      faults: [{ type: 'valve.feedStuck' }],
      detection: '給水の指令を変えても給水流量が変わらない。出力を変えるとドラム水位がずれていく。',
      mitigateWhen: quietFor(600),
      debrief: '給水弁の固着でした。固まった給水量に見合う出力で運転するのが正解です。' },
    { id: 'T-S5', name: 'ガバナ弁固着', level: 'small', plants: ['steam'],
      faults: [{ type: 'valve.turbineStuck' }],
      detection: '発電機出力が負荷設定の変更に応じない。',
      mitigateWhen: quietFor(600),
      debrief: 'ガバナ弁の固着でした。出力を変えずに保つか、必要ならタービンを止めるのが正解です。' },
    { id: 'T-M1', name: '微粉炭機トリップ', level: 'medium', plants: ['steam'],
      faults: [{ type: 'mill.trip' }],
      detection: '微粉炭機が1台止まり、燃料が減ってランバックが動く。',
      mitigateWhen: quietFor(300),
      debrief: '微粉炭機1台のトリップでした。残りの台数で出せる所まで下げて運転を続けるのが正解です。' },
    { id: 'T-M2', name: '送風機トリップ', level: 'medium', plants: ['steam'],
      faults: [{ type: 'fan.trip' }],
      detection: '送風機が1台止まり、空気が減って燃料が絞られ、ランバックが動く。',
      mitigateWhen: function (s, ctx) { return notTripped(s) && ctx.tSinceMain > 300 && s.excessO2Pct > 2; },
      debrief: '送風機1台のトリップでした。空気に見合う燃料まで下げ、O2 を保つのが正解です。' },
    { id: 'T-M3', name: '水壁管の漏れ', level: 'medium', plants: ['steam'],
      faults: [{ type: 'leak.tube', value: 20, rampSec: 300 }],
      escalation: { afterSec: 1200, faults: [{ type: 'leak.tube', value: 45, rampSec: 300 }], note: '漏れが広がった' },
      detection: '給水流量が蒸気流量より多くなる (漏れの分)。',
      mitigateWhen: function (s) { return !s.burning || s.grossMW < 300; },
      debrief: '水壁管の漏れでした。放っておくと漏れが広がります。出力を下げ、計画して止めるのが正解です。' },
    { id: 'T-M4', name: '給水ポンプトリップ', level: 'medium', plants: ['steam'],
      faults: [{ type: 'pump.trip', target: 'feed' }],
      detection: '給水ポンプが1台止まり、予備の電動給水ポンプが自動で起動し、ランバックが動く。',
      mitigateWhen: quietFor(300),
      debrief: '給水ポンプ1台のトリップでした。予備ポンプとランバックで運転を続けられます。水位と出力を見守るのが正解です。' },
    { id: 'T-L1', name: '給水ポンプトリップと予備ポンプの起動失敗', level: 'large', plants: ['steam'],
      faults: [{ type: 'pump.failStart' }, { type: 'pump.trip', target: 'feed' }],
      detection: '給水ポンプが1台止まり、予備の電動給水ポンプが起動しない。ドラム水位が急に下がる。',
      mitigateWhen: quietFor(300),
      debrief: '給水ポンプのトリップに、予備ポンプの起動失敗が重なりました。残った 1 台では定格の約 6 割の給水しか送れません。ランバックの行き先 (約 340 MW) に付いて行き、ドラム水位が戻るまで負荷を上げないのが正解です。' },
    { id: 'T-L2', name: '給水ポンプトリップとランバック不動作', level: 'large', plants: ['steam'],
      faults: [{ type: 'runback.fail' }, { type: 'pump.trip', target: 'feed' }],
      detection: '給水ポンプが1台止まったのに、出力が下がらない。ドラム水位が下がる。',
      mitigateWhen: quietFor(300),
      debrief: '給水ポンプのトリップに、ランバックの不動作が重なりました。ボイラマスタを手動にして燃料を下げるのが正解です。' },
    // ---- 9号機 GTCC
    { id: 'G-S1', name: '排気温度計の低め指示', level: 'small', plants: ['gtcc'],
      faults: [{ type: 'sensor', channel: 'exhaustTemp', mode: 'drift', value: -0.07 }],
      detection: '排気温度の指示がゆっくり下がり、温度制御が燃料を増やす。出力が上がり、熱電対の間で食い違いが出る。',
      mitigateWhen: quietFor(600),
      debrief: '排気温度計が低めに読むずれでした。温度制御が燃やしすぎ、本当のタービン入口温度が上限を超えます。負荷を下げるのが正解です。' },
    { id: 'G-S2', name: '吸気フィルタの詰まり', level: 'small', plants: ['gtcc'],
      faults: [{ type: 'inlet.clog', value: 3, rampSec: 900 }],
      detection: '吸気フィルタの差圧が上がり、同じ出力に燃料と入口温度が上がる。',
      mitigateWhen: quietFor(900),
      debrief: '吸気フィルタの詰まりでした。差圧を見て、必要なら負荷を下げて計画してフィルタを替えるのが正解です。' },
    { id: 'G-M1', name: 'IGV固着', level: 'medium', plants: ['gtcc'],
      faults: [{ type: 'igv.stuck' }],
      detection: '負荷を変えても IGV の開度が変わらない。部分負荷で排気温度が下がる。',
      mitigateWhen: quietFor(600),
      debrief: 'IGV の固着でした。負荷を大きく変えずに運転するのが正解です。' },
    { id: 'G-L1', name: '蒸気タービントリップ', level: 'large', plants: ['gtcc'],
      faults: [{ type: 'st.trip' }],
      detection: '蒸気タービンが止まり、出力がガスタービンの分だけになる。',
      mitigateWhen: function (s) { return !s.gtTripped && s.stTripped; },
      debrief: '蒸気タービンのトリップでした。ガスタービンだけで運転を続け、排熱回収ボイラの圧力を逃がすのが正解です。' },
    { id: 'G-L2', name: 'ガスタービントリップ', level: 'large', plants: ['gtcc'],
      faults: [{ type: 'gt.trip' }],
      detection: 'ガスタービンが止まり、出力が急になくなる。',
      mitigateWhen: function (s) { return !!s.gtTripped; },
      debrief: 'ガスタービンのトリップでした。トリップ後の手順でユニットを安全に止めるのが正解です。' },
    { id: 'G-L3', name: '燃料ガスの供給圧力の低下', level: 'large', plants: ['gtcc'],
      faults: [{ type: 'fuel.press', value: 0.98, rampSec: 240 }],
      detection: '燃料ガスの供給圧力が下がり続け、出力が負荷設定に届かなくなる。圧力が足りなくなると火炎が消え、GT トリップになる。',
      mitigateWhen: function (s) { return !!s.gtTripped || (!s.ignited && s.seq === 'stopped'); },
      debrief: '燃料ガスの供給圧力の低下でした。圧力が下がり切る前に負荷を下げ、解列して止めるのが正解です。失火した後は、燃料弁を閉じ、パージからやり直さないと点火できません。' },
    // ---- 10号機 揚水
    { id: 'H-S1', name: '上池水位計ドリフト', level: 'small', plants: ['hydro'],
      faults: [{ type: 'sensor', channel: 'upperLevel', mode: 'drift', value: 0.00005 }],
      detection: '上池の水位の指示だけが動き、落差や出力と合わない。',
      mitigateWhen: quietFor(600),
      debrief: '上池水位計のドリフトでした。落差・出力との食い違いで見抜くのが正解です。' },
    { id: 'H-S2', name: '回転数計の振れ', level: 'small', plants: ['hydro'],
      faults: [{ type: 'sensor', channel: 'speed', mode: 'noise', value: 6 }],
      detection: '回転数の指示が振れるが、周波数と出力は落ち着いている。',
      mitigateWhen: quietFor(600),
      debrief: '回転数計の不具合でした。周波数と出力が落ち着いていれば、運転を続けてよい状態です。' },
    { id: 'H-S3', name: 'ガイドベーン固着', level: 'small', plants: ['hydro'],
      faults: [{ type: 'gv.stuck' }],
      detection: '出力の指令を変えても出力が変わらない。',
      mitigateWhen: quietFor(600),
      debrief: 'ガイドベーンの固着でした。出力を変えずに保ち、必要なら台数で調整するのが正解です。' },
    { id: 'H-M1', name: '水車発電機1台トリップ', level: 'medium', plants: ['hydro'],
      faults: [{ type: 'unit.trip', target: 3 }],
      detection: '1台が止まり、出力が下がって水圧管に水撃が出る。',
      mitigateWhen: quietFor(300),
      debrief: '水車発電機1台のトリップでした。水撃が収まるのを見て、残りの台数で運転を続けるのが正解です。' },
    // タウムソーク 2005: 水位計の指示が実際より低く出て揚水が止まらず、上池が越流して決壊した
    { id: 'H-M2', name: '上池水位計 低め指示', level: 'medium', plants: ['hydro'],
      faults: [{ type: 'sensor', channel: 'upperLevel', mode: 'bias', value: -0.08 }],
      detection: '上池の水位の指示が実際より 8% 低い。落差・揚水量の積算と合わない。満水近くまで揚水すると、高高の自動停止が働かない。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 600 && !s.damBreach && notTripped(s); },
      debrief: '上池水位計の低め指示でした。落差や揚水量の積算との食い違いで見抜き、満水の手前で手動で揚水を止めるのが正解です。止めずに越流させると約 6 分で堤体が崩れます (タウムソーク 2005 年の事故と同じ経過)。' }
  );
  // ---- 4〜7号機 (計算の状態の名前が 1〜3・8〜10号機と違うので、停止の判定は号機ごとに見る)
  function up710(s) { var a = s.alarms || {}; return !s.tgTripped && !a.AZ && !a.SCRAM && !a.RSS && !a.SDS1 && !a.SDS2 && !s.sds1Tripped && !s.sds2Tripped && !s.scram && !s.rssTripped; }
  function quiet710(sec) { return function (s, ctx) { return ctx.tSinceMain > sec && up710(s); }; }
  TROUBLES.push(
    // ---- 4号機 BN-800
    { id: 'N4-S1', name: '炉出口 Na 温度計ドリフト', level: 'small', plants: ['bn800'],
      faults: [{ type: 'sensor', channel: 'tout', mode: 'drift', value: 0.01 }],
      detection: '炉出口 Na の指示だけが上がり続け、出力・1次流量・炉入口 Na・主蒸気は変わらない。',
      mitigateWhen: quiet710(600),
      debrief: '炉出口 Na 温度計のドリフトでした。プラントは正常です。出力と流量、2次側の温度との食い違いで見抜き、運転を続けるのが正解です。' },
    { id: 'N4-S2', name: '1次主循環ポンプ性能低下', level: 'small', plants: ['bn800'],
      faults: [{ type: 'pump.degrade', value: 0.12, rampSec: 600 }],
      detection: '1次流量がゆっくり下がり、炉出口 Na と出力／流量比が上がっていく。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 600 && up710(s) && s.powerFrac < 0.92; },
      debrief: '1次主循環ポンプの性能低下でした。流量に見合う所まで出力を下げ、炉出口 Na を保つのが正解です。' },
    { id: 'N4-S3', name: '給水弁固着', level: 'small', plants: ['bn800'],
      faults: [{ type: 'valve.feedStuck' }],
      detection: '給水を自動にしても給水流量が変わらず、負荷を変えると主蒸気の圧力・温度がずれていく。',
      mitigateWhen: quiet710(600),
      debrief: '給水弁の固着でした。弁が動かないので、給水量に見合う出力・負荷で運転するのが正解です。' },
    { id: 'N4-M1', name: '給水ポンプ能力低下', level: 'medium', plants: ['bn800'],
      faults: [{ type: 'feed.capacity', value: 0.75 }],
      detection: '給水流量が蒸気流量に追いつかず、主蒸気の圧力と温度が崩れる。',
      mitigateWhen: function (s) { return up710(s) && s.powerFrac < 0.8; },
      debrief: '給水ポンプの能力低下でした。予備の給水ポンプを足すか、給水が追いつく所まで出力を下げるのが正解です。' },
    { id: 'N4-M2', name: 'SG 伝熱管の水漏えい', level: 'medium', plants: ['bn800'],
      precursor: { leadSec: 240, note: '1 ループの SG 水素計だけが少しずつ上がる', faults: [{ type: 'sg.leak', target: 1, value: 0.00004 }] },
      faults: [{ type: 'sg.leak', target: 1, value: 0.00012 }],
      escalation: { afterSec: 900, note: '漏えいが広がる', faults: [{ type: 'sg.leak', target: 1, value: 0.0004 }] },
      detection: 'SG-2 の水素計だけが上がり、ほかの 2 ループは変わらない。',
      mitigateWhen: function (s) { return s.sgIsolated && s.sgIsolated[1]; },
      debrief: 'SG-2 の伝熱管からの水漏えいでした。水素計の上昇で見抜き、そのループの SG を隔離して出力を 2/3 以下にするのが正解です。放置すると水素 高高で АЗ になります。' },
    // もんじゅ 1995: 2 次系 C ループの温度計さやが折れて Na が漏れた (火災警報 → 約 1 分後に漏えい警報 → 手動停止 → ループの Na を抜き取り)
    { id: 'N4-M3', name: '2次系 Na 漏えい', level: 'medium', plants: ['bn800'],
      faults: [{ type: 'na.leak', target: 2, value: 0.05 }],
      detection: '「Na 火災」が鳴り、約 1 分後に「2次Na 漏えい」。ループ 3 の Na が漏れて燃えている。',
      mitigateWhen: function (s) { return s.loop2Drain && s.loop2Drain[2] > 0; },
      debrief: '2 次系ループ 3 の Na 漏えいでした (もんじゅ 1995 年と同じ型)。出力を下げて原子炉を止め、ГЦН-2-3 を止めてから 32-61 でループ 3 の Na をドレンし、漏れを止めるのが正解です。もんじゅでは手動停止まで約 1 時間半かかり、その間も漏れ続けました。' },
    { id: 'N4-L1', name: '1次主循環ポンプ 1 台トリップ', level: 'large', plants: ['bn800'],
      faults: [{ type: 'pump.trip', target: 0, value: 1 }],
      detection: '1次流量が急に下がり、АП で出力が 60% へ自動で下がる。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 300 && !s.tgTripped; },
      debrief: '1次主循環ポンプ 1 台のトリップでした。АП の動作を確かめ、残り 2 台で負荷を合わせるのが正解です。' },
    { id: 'N4-L2', name: '全交流電源喪失 (SBO)', level: 'large', plants: ['bn800'],
      faults: [{ type: 'sbo', value: 1 }],
      detection: '1 次・2 次の Na ポンプ、給水、循環水が一度に止まり、АЗ とタービントリップになる。炉の Na 温度が上がり続ける。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 3600 && s.ahx[0] && s.ahx[1] && s.ahxDamper[0] > 0.8 && s.ahxDamper[1] > 0.8; },
      debrief: '全交流電源喪失でした。空気冷却器 AHX は自然通風で働くので、AHX-1・2 を入れてダンパを全開にし、Na の自然循環で崩壊熱を逃がすのが正解です。遅れるほど Na の温度が高くなります。' },
    // ---- 5号機 CANDU 6
    { id: 'N5-S1', name: '1次系圧力計ドリフト', level: 'small', plants: ['candu6'],
      faults: [{ type: 'sensor', channel: 'pressure', mode: 'drift', value: 0.0004 }],
      detection: '1次系圧力の指示だけが動き、加圧器水位・ヒータ・ブリードの動きと合わない。',
      mitigateWhen: quiet710(600),
      debrief: '1次系圧力計のドリフトでした。プラントは正常です。加圧器の状態との食い違いで見抜き、運転を続けるのが正解です。' },
    { id: 'N5-S2', name: '1次冷却材ポンプ性能低下', level: 'small', plants: ['candu6'],
      faults: [{ type: 'pump.degrade', value: 0.15, rampSec: 600 }],
      detection: '1次流量がゆっくり下がり、出口ヘッダ温度が上がる。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 600 && up710(s) && s.powerFrac < 0.9; },
      debrief: '1次冷却材ポンプの性能低下でした。流量に見合う出力へ下げるのが正解です。' },
    { id: 'N5-S3', name: '給水弁固着', level: 'small', plants: ['candu6'],
      faults: [{ type: 'valve.feedStuck' }],
      detection: 'SG 水位の制御が効かず、負荷を変えると SG 水位がずれていく。',
      mitigateWhen: quiet710(600),
      debrief: '給水弁の固着でした。弁が動かないので、給水量に見合う出力で運転するのが正解です。' },
    { id: 'N5-M1', name: '給水ポンプ能力低下', level: 'medium', plants: ['candu6'],
      faults: [{ type: 'feed.capacity', value: 0.75 }],
      detection: '給水流量が蒸気流量に追いつかず、4 基の SG 水位がそろって下がる。',
      mitigateWhen: function (s) { return up710(s) && s.powerFrac < 0.8; },
      debrief: '給水ポンプの能力低下でした。予備の給水ポンプを足すか、出力目標を下げるのが正解です。SG 水位 −1.2 m で SDS1 が働きます。' },
    { id: 'N5-M2', name: '1次系 重水の漏えい', level: 'medium', plants: ['candu6'],
      precursor: { leadSec: 300, note: '加圧器水位が、温度が変わらないのに少しずつ下がる', faults: [{ type: 'pht.leak', value: 8 }] },
      faults: [{ type: 'pht.leak', value: 26 }],
      detection: '1次系の温度と出力は変わらないのに、加圧器水位が下がり続ける。',
      mitigateWhen: function (s) { return s.powerFrac < 0.02 && (s.sds1Tripped || s.sds2Tripped) && s.htP < 5; },
      debrief: '1次系の重水の漏えいでした。加圧器水位だけが下がることで見抜き、原子炉を止め、1次系を冷やして圧力を下げ、漏れる量を減らすのが正解です。放置すると加圧器のヒータが切れ、1次圧 低で SDS1 と SDS2 が働きます。' },
    { id: 'N5-M3', name: '減速材の冷却喪失', level: 'medium', plants: ['candu6'],
      faults: [{ type: 'mod.cooling', value: 0.6 }],
      detection: '減速材の温度が上がり、75 ℃ で 60% へのセットバックが働く。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 600 && s.powerFrac < 0.62 && s.tMod < 75 && !s.sds1Tripped; },
      debrief: '減速材の冷却器の能力低下でした。減速材で出る熱は出力に比例するので、残った冷却で足りる所まで出力を下げるのが正解です。87 ℃ で SDS1 が働きます。' },
    { id: 'N5-L1', name: '1次冷却材ポンプ 1 台トリップ', level: 'large', plants: ['candu6'],
      faults: [{ type: 'pump.trip', target: 0, value: 1 }],
      detection: '1次流量が急に下がり、ステップバックで出力が下がる。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 300; },
      debrief: '1次冷却材ポンプ 1 台のトリップでした。ステップバックの動作と、SDS が必要な状態かを確かめるのが正解です。' },
    { id: 'N5-L2', name: '全交流電源喪失 (SBO)', level: 'large', plants: ['candu6'],
      faults: [{ type: 'sbo', value: 1 }],
      detection: 'HTP・給水・循環水が一度に止まり、SDS1 とタービントリップになる。SG 水位が下がり続ける。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 1800 && s.steamP < 0.35 && s.tOut < 260; },
      debrief: '全交流電源喪失でした。SG の水が残っているうちに主蒸気安全弁 MSSV を開けて主蒸気圧を下げ(急速冷却)、ダウジングタンクの水を落差で SG に入れて冷やすのが正解です。遅れると SG の伝熱が落ちて 1 次系の温度が上がります。' },
    // ---- 6号機 VVER-1200
    { id: 'N6-S1', name: '1次系圧力計ドリフト', level: 'small', plants: ['vver1200'],
      faults: [{ type: 'sensor', channel: 'pressure', mode: 'drift', value: 0.0005 }],
      detection: '1次系圧力の指示だけが動き、加圧器水位・ヒータ・スプレイの動きと合わない。',
      mitigateWhen: quiet710(600),
      debrief: '1次系圧力計のドリフトでした。プラントは正常です。加圧器の状態との食い違いで見抜き、運転を続けるのが正解です。' },
    { id: 'N6-S2', name: 'ГЦН 性能低下', level: 'small', plants: ['vver1200'],
      faults: [{ type: 'pump.degrade', value: 0.15, rampSec: 600 }],
      detection: '1次流量がゆっくり下がり、炉出口温度とサブクールの減りが進む。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 600 && up710(s) && s.powerFrac < 0.9; },
      debrief: 'ГЦН の性能低下でした。流量に見合う出力へ下げ、サブクールを保つのが正解です。' },
    { id: 'N6-S3', name: '給水弁固着', level: 'small', plants: ['vver1200'],
      faults: [{ type: 'valve.feedStuck' }],
      detection: 'SG 水位の制御が効かず、負荷を変えると SG 水位がずれていく。',
      mitigateWhen: quiet710(600),
      debrief: '給水弁の固着でした。弁が動かないので、給水量に見合う出力で運転するのが正解です。' },
    { id: 'N6-M1', name: '給水ポンプ能力低下', level: 'medium', plants: ['vver1200'],
      faults: [{ type: 'feed.capacity', value: 0.75 }],
      detection: '給水流量が蒸気流量に追いつかず、4 基の SG 水位がそろって下がる。',
      mitigateWhen: function (s) { return up710(s) && s.powerFrac < 0.8; },
      debrief: '給水ポンプの能力低下でした。予備の給水ポンプを足すか、出力を下げるのが正解です。SG 水位 −0.8 m で АЗ になります。' },
    { id: 'N6-M2', name: 'ほう酸の希釈', level: 'medium', plants: ['vver1200'],
      faults: [{ type: 'boron.dilution', value: 0.4 }],
      detection: 'ホウ酸濃度が下がり、АРМ が第 10 群を挿入していく。手動なら出力と炉出口温度が上がる。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 60 && up710(s) && s.mkIso; },
      debrief: '補給系の弁の漏れによる希釈でした。第 10 群の位置とホウ酸濃度の変化で見抜き、補給 ТК の「停止」で隔離弁を閉じて希釈を止め、減った分のホウ酸を注入して戻すのが正解です。' },
    { id: 'N6-L1', name: 'ГЦН 1 台トリップ', level: 'large', plants: ['vver1200'],
      faults: [{ type: 'pump.trip', target: 0, value: 1 }],
      detection: '1次流量が急に下がり、УПЗ で第 7 群が落ちて出力が約 50% になる。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 300; },
      debrief: 'ГЦН 1 台のトリップでした。УПЗ の動作を確かめ、負荷を残りの ГЦН に見合う所まで下げるのが正解です。' },
    { id: 'N6-M3', name: 'SG 伝熱管 1 本の破断', level: 'medium', plants: ['vver1200'],
      faults: [{ type: 'sgtr', target: 2, value: 10 }],
      detection: '事象記録に ПГ-3 主蒸気 放射能 高 が出て、加圧器の水位が数 % 下がる。補給が追いつくので АЗ にはならない。',
      mitigateWhen: function (s) { return s.powerFrac < 0.02 && !s.msiv[2]; },
      debrief: '伝熱管 1 本の破断でした。補給で水位は保てますが、1 次冷却材が蒸気へ出続けます。計画的に出力を下げて停止し、破損した ПГ-3 の БЗОК を閉じて隔離するのが正解です。' },
    { id: 'N6-L2', name: 'SG 1 次側コレクタの漏えい', level: 'large', plants: ['vver1200'],
      faults: [{ type: 'sgtr', target: 1, value: 40 }],
      detection: '加圧器の水位が下がり続け、補給では追いつかない。事象記録に ПГ-2 主蒸気 放射能 高 が出る。加圧器 水位 低で АЗ になり、その後 ПГ-2 の水位だけが上がる。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 1200 && s.sgtrKgS < 1 && s.sgLevel[1] < 1.9 && s.subcool > 5; },
      debrief: 'SG の 1 次側から 2 次側への大きな漏えいでした。ПГ-2 の БЗОК を閉じて隔離し、残りの 3 基と БРУ-К で 1 次系を 260 ℃ 前後まで冷やしてから、加圧器スプレイで 1 次圧を ПГ-2 の圧力より下げると漏えいが止まります。隔離だけで 1 次圧を下げないと ПГ-2 が満水になり、主蒸気管に水が入って放射能を含む蒸気が大気へ出ます。' },
    { id: 'N6-L4', name: '1 次冷却材の小破断漏えい', level: 'large', plants: ['vver1200'],
      faults: [{ type: 'loca', value: 60 }],
      detection: '事象記録に 格納容器 放射線・湿度 高 が出て、加圧器の水位と 1 次圧が下がる。SG の水位と放射能は変わらない。加圧器 水位 低で АЗ、サブクールが 10 ℃ を切ると高圧注入が始まる。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 1200 && s.scram && s.hpi && s.tCool < 260 && s.subcool > 5; },
      debrief: '1 次冷却材の小破断漏えいでした。SG の放射能が上がらないことで SG の漏えいと見分けます。高圧注入を止めず、БРУ-К で 1 次系を冷やしてサブクールを保つのが正解です。' },
    { id: 'N6-L3', name: '全交流電源喪失と СПОТ の不作動', level: 'large', plants: ['vver1200'],
      faults: [{ type: 'sbo', value: 2 }],
      detection: 'ГЦН・給水・循環水が一度に止まり АЗ になる。自動で開くはずの СПОТ が開かず、БРУ-А から蒸気が出続けて SG 水位が下がる。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 1800 && s.spot && s.subcool > 5; },
      debrief: '全交流電源喪失で、СПОТ の弁が自動で開きませんでした。СПОТ を手動で入れ、SG の水を大気へ捨てずに空冷で凝縮させて戻すのが正解です。' },
    // ---- 7号機 GTHTR300
    { id: 'N7-S1', name: '炉出口温度計ドリフト', level: 'small', plants: ['gthtr300'],
      faults: [{ type: 'sensor', channel: 'tout', mode: 'drift', value: 0.01 }],
      detection: '炉出口の指示だけが上がり、出力・He 流量・タービン出口温度は変わらない。',
      mitigateWhen: quiet710(600),
      debrief: '炉出口温度計のドリフトでした。プラントは正常です。ほかの温度との食い違いで見抜くのが正解です。' },
    { id: 'N7-S2', name: '前置冷却器 送風機 2 台停止', level: 'small', plants: ['gthtr300'],
      faults: [{ type: 'fan.loss', value: 2 }],
      detection: '送風機の運転台数が 4 台から 2 台になり、圧縮機入口温度が約 28 ℃ から 36 ℃ へ上がり、電気出力が少し下がる。',
      mitigateWhen: quiet710(600),
      debrief: '前置冷却器の送風機 2 台の停止でした。運転台数と圧縮機入口温度で見抜き、負荷を下げて圧縮機入口温度を抑えるのが正解です。' },
    { id: 'N7-S3', name: '外気温度の上昇', level: 'small', plants: ['gthtr300'],
      faults: [{ type: 'amb.hot', value: 14, rampSec: 1800 }],
      detection: '外気温度 (再生器・前置冷却器 24-01) が 20 ℃ から 34 ℃ へ上がり、送風機は 4 台とも運転中なのに圧縮機入口温度が約 42 ℃ になる。',
      mitigateWhen: quiet710(1800),
      debrief: '外気温度の上昇でした。乾式空冷の前置冷却器は外気より冷やせないので、圧縮機の仕事が増えて出力が下がります。送風機の故障と見分け、負荷を下げるのが正解です。' },
    { id: 'N7-M2', name: '系統電圧の低下と発電機の同期外れ', level: 'medium', plants: ['gthtr300'],
      faults: [{ type: 'grid.sag', value: 0.55 }],
      detection: '系統電圧が大きく下がり、「同期外れ」で遮断器が開く。原子炉はセットバックで約 30 % まで下がり、バイパス弁が回転数を保つ。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 600 && !s.scram && !s.tgTripped && !s.brk; },
      debrief: '系統の電圧低下で、発電機が系統に引き込まれなくなり、同期外れになりました。遮断器が開いた後の回転数と炉出口温度を確かめ、所内単独で待つのが正解です。' },
    { id: 'N7-M1', name: 'ヘリウムの小漏えい', level: 'medium', plants: ['gthtr300'],
      faults: [{ type: 'he.leak', value: 0.08 }],
      escalation: { afterSec: 1200, note: '漏えいが広がる', faults: [{ type: 'he.leak', value: 0.2 }] },
      detection: '在庫量が少しずつ下がり、自動の在庫量調整が貯蔵タンクからヘリウムを足し続ける。タンクが減っていく。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 600 && up710(s) && s.powerFrac < 0.7; },
      debrief: '1次系からのヘリウムの小漏えいでした。タンクの減り方で見抜き、タンクが空になる前に負荷を下げて計画停止へ向かうのが正解です。' },
    { id: 'N7-L1', name: 'ヘリウムの大漏えい', level: 'large', plants: ['gthtr300'],
      faults: [{ type: 'he.leak', value: 6.0 }],
      detection: '在庫量と He 圧力が急に下がり、「He 圧力 急減」ですぐにスクラムになる。約 20 分で大気圧まで抜け、在庫量の自動調整が貯蔵タンクから He を送り続ける。タンクが空になると下部から空気が入り、黒鉛の酸化が始まる。',
      mitigateWhen: function (s) { return !!s.scram; },
      debrief: '1次系の破断による減圧事故でした。スクラムを確かめ、炉容器冷却系の受動的な除熱で燃料温度が上がりすぎないかを見ます。在庫量調整のヘリウム注入は空気の侵入を遅らせますが、タンクが空になると空気が入り、格納容器内の酸素がなくなるまで黒鉛が酸化します。' },
    { id: 'N7-L2', name: '全交流電源喪失 (SBO)', level: 'large', plants: ['gthtr300'],
      faults: [{ type: 'sbo', value: 1 }],
      detection: 'スクラムとガスタービントリップになり、送風機が全部止まる。炉心の温度がゆっくり上がる。',
      mitigateWhen: function (s, ctx) { return ctx.tSinceMain > 3600 && s.scram && s.tFuel < 1400; },
      debrief: '全交流電源喪失でした。高温ガス炉は受動の炉容器冷却 VCS だけで崩壊熱を逃がせます。温度の上がりが遅いことと燃料温度の余裕を確かめ、電源の復旧を待つのが正解です。' }
  );
  // 号機ごとの「安定している」(ランダムの故障は安定した運転中だけ入れる)
  var STABLE = {
    rbmk1000: function (s) {
      if (s.damaged || s.azActive || s.alarms.length > 0) return false;
      var target = s.gridDemandMW / 1000;
      return Math.abs(s.trueValues.powerFrac - target) < 0.08 && s.trueValues.powerFrac > 0.2;
    },
    pwr: function (s) { return !s.damaged && notTripped(s) && !s.alarms.length && s.powerFrac > 0.2 && Math.abs(s.electricMW - s.gridDemandMW) < 0.08 * 1150; },
    bwr: function (s) { return !s.damaged && notTripped(s) && !s.alarms.length && s.powerFrac > 0.2 && Math.abs(s.electricMW - s.gridDemandMW) < 0.08 * 1100; },
    steam: function (s) { return notTripped(s) && !s.alarms.length && s.grossMW > 120 && Math.abs(s.grossMW - s.loadDemandMW) < 0.08 * 600; },
    gtcc: function (s) { return notTripped(s) && !s.stTripped && !s.alarms.length && s.grossMW > 170 && Math.abs(s.grossMW - s.loadDemandMW) < 0.08 * 840; },
    bn800: function (s) { return up710(s) && s.powerFrac > 0.3 && Math.abs(s.elecMW - (s.loadSet != null ? s.loadSet : s.elecMW)) < 0.08 * 880; },
    candu6: function (s) { return up710(s) && s.powerFrac > 0.3; },
    vver1200: function (s) { return up710(s) && s.powerFrac > 0.3; },
    gthtr300: function (s) { return up710(s) && s.powerFrac > 0.3 && s.brk; },
    hydro: function (s, sim) { return s.mode === 'generate' && s.unitsOnline > 0 && !s.alarms.length && s.grossMW > 300 && (sim.powerDemandMW == null || Math.abs(s.grossMW - sim.powerDemandMW) < 0.08 * 1950); }
  };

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
    this.plant = opts.plant || 'rbmk1000';             // 'rbmk1000' | 'pwr' | 'bwr' | 'steam' | 'gtcc' | 'hydro'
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
      if (t.plants && t.plants.indexOf(this.plant) < 0) return;   // ほかの号機の故障は出さない
      var w = 0;
      // 見習い: 小さい物だけ。運転員: 小〜中。この 2 つは計器の故障(S1 ドリフト)を出さない。当直長: 中〜大と計器。審査: 大が中心
      var d = this.difficulty, sensor = t.faults.some(function (f) { return f.type === 'sensor'; }) && t.level === 'small';
      if (t.level === 'small') w = d === 1 ? (sensor ? 0 : 10) : d === 2 ? (sensor ? 0 : 6) : d === 3 ? 2 : (sensor ? 1 : 0);
      else if (t.level === 'medium') w = d === 1 ? 0 : d === 2 ? 4 : d === 3 ? 5 : 3;
      else w = d === 3 ? 1.5 : d >= 4 ? 4 : 0;
      for (var i = 0; i < w * 2; i++) pool.push(t.id);
    }, this);
    return pool.length ? pool[Math.floor(this.rng() * pool.length)] : null;
  };
  TroubleManager.prototype._isStable = function (s) {
    var f = STABLE[this.plant] || STABLE.rbmk1000;
    return !!f(s, this.sim);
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
      var faultId = self.sim.injectFault({ type: spec.type, value: startVal, channel: spec.channel, mode: spec.mode, target: spec.target });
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
      if (!prev.scramActive && s.scramActive) newActions.push({ kind: 'SCRAM', detail: 'スクラム' });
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
      // 4〜7号機の alarms は { 名前: true/false } の形なので、点いている名前の並びにそろえる
      var almL = function (x) { return Array.isArray(x) ? x : Object.keys(x || {}).filter(function (k) { return x[k]; }).map(function (k) { return { id: k }; }); };
      var prevIds = {}; almL(prev.alarms).forEach(function (a) { prevIds[a.id] = 1; });
      almL(s.alarms).forEach(function (a) { if (!prevIds[a.id]) newAlarm = true; });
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
        while (id && busy[id] && n++ < 20) id = this._randomTroubleId();
        if (id && !busy[id]) { this.injectNow(id); nActive++; }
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
